# 阶段5 B组

职责：Loop/运行/等待/finite消费、取消异常与释放屏障、单次副作用与重试归属。

状态：2026-10-21实查get_goal=null后创建本组无预算active目标。提交冻结期间停止全部写入；已收到协调明确恢复通知，当前基线为`cb71a0b68`，F2–F4及本表启动登记已包含在该提交并由协调推送。原lock与他组dirty保留，本轮不再自动提交推送。

先读主计划和README，登记精确写集、实际目标状态；逐项写原条款、实际符号/caller/owner、现有证据及有效性、发现/修复、最小验证与剩余。不以本组完成代整体通过。

## 唯一写集与复核入口

只写本文；如新增具体生产反例，唯一B可修`src/agent/runtime/GatewayTurnExecution.ts`与原`tests/agent/runtime/B-feature-gateway-turn-execution.spec.ts`，须先在本文补登记具体断言。原B Loop/Context/Continuation/finite仅沿下表直接caller定向只读，未见缺口不改文件。E server/adapter/SDK、A facts/Factory、D权限文件只读交原writer，不跨写。协调随后明确追加原B测试写集`tests/adapters/a2a/B-feature-server-runtime.spec.ts`：将第三例人工seed waiting后fresh run改为cold无active旧task的SUBMITTED/WORKING/INPUT_REQUIRED/AUTH_REQUIRED全部拒绝，断言prepare/append/submit均0、原entries/binding不变；只收紧支持声明，不改B生产，最小动态仅该例及同入口strict。

V1–V4入口：新`createGatewayTurnExecution`→原Gateway.submitTurn/abortTurnWithConfirmation→E A2AServer；原`OneShotSubagentPort.consumeA2AObservation`→A load/consume事实；原`AgentContinuationManager`→原continuation port/Handle等待释放；原`AgentLoop`/`LoopPluginRuntime`→B Context commit/原hostToolPort。按module-entity-contract主题索引查准确条款，旧M1及feature B证据逐项注明适用性，不用本地fixture代安装协议验收。

V5：实读本仓库AGENTS.md与用户Global Execution Discipline，Google TS相关类型/接口/断言/Promise/异常及Clean Code函数职责/重复/错误处理章节。既有执行纪律技能已使用；memory检索无本任务可用事实，未从旧SOP记忆推本轮结论。禁止重跑全suite、风格化、checksum或更动安装/shared dist。

## 2026-10-21 当前源码与证据适用性

本轮初次只读检查时，`git diff cb71a0b68 -- src/agent src/context src/tool/execution/ToolContextBuilder.ts`及三个B-feature专项无差异；RuntimeObservation能力方法、其B专项和A bundle亦无基线后差异。后续按协调对cold准入的明确裁决，仅修改下述原B server专项第三案及计数fixture，B生产仍无修改。旧结果按对应源码和限定profile复用，不称本轮新跑或一次全量通过。A/E原writer修复Observation/ClientAdapter validator依赖环，其受影响验证由原owner交付；不据B无diff推其他文件无变化。

本轮实读的权威为`module-entity-contract.zh.md`的UNI01–08（118–151）、A2A（433–451）、等待（454–473）、组合（475–496）、内部实现/跨模块完成边界（584–619）及类型源（621起）；沿`phase-0-work-items.md`原P0-05/06/07/08/11/15/18/19/20/22/23/24及B十行承接，旧逐来源解释见`m1-completion/B.md`。不是新建一套替代来源矩阵。

| 包/原条款与profile | 实际caller、原owner与写入/查询出口 | 当前证据与结论 |
| --- | --- | --- |
| V1/V2，ME A2A及完成边界；F4本地Gateway运行 | E `A2AServer.start`→B `createGatewayTurnExecution`→原`Gateway.submitTurn/abortTurnWithConfirmation`；E `onEvent`保存A server facts，B不分配task、不写Transcript、不closeSession。输入副本固定session/run，事件严格同run，terminal暂存到原iterator EOF与已请求cancel完成后才交事实sink | `feature-completion/B.md`三专项仍在：helper11 distinct按8+2+真实Gateway1分批，最终strict935b50=0；server旧2+1分批中的前两案保留，原第三案的cold准入结论已由本轮四state拒绝1/1及strict0取代（详后），不沿旧第三案称cold续接支持。符合此本地单run边界，不把helper unknown当远端取消成功 |
| V1/V6，取消/异常/断连/卸载 | B cancel/dispose分别缓存同Promise；消费者失败/错身份/重复终态请求原exact abort并继续排空，不重发。E subscriber断连只摘除连接；server stop先关闭subscriber解除背压，再等原run、bridge及session close，借用Gateway由E原装配释放 | 真实InProcessGateway/SessionRouter/Handle双gate定向1/1及strict0；B server bridge失败反例最终abort1/close1、AggregateError保cause。E即时cancel可能早于真实Gateway提交，原unknown负例保留，不能用WORKING投影证明已运行。符合已列profile；不认证任意非协作自定义Promise终止 |
| V2，P0-08/F2冷恢复 | A `resumeAgentSession(requireExisting)`→原Handle/TurnRunner；A读取历史与未决门禁，B不把旧accepted/观察恢复成旧发送资格 | `B-feature-loaded-run.spec.ts`三distinct按2+1分批、strict446aa7=0；实际native重开只执行新输入、旧新各一terminal，cancel/dispose持原cleanup gate，未决拒绝且loop0/原entries不变。符合；loop为test-only runner，完整安装ACP入口另归E |
| V1/V2/V4，ME A2A有限消费 | `OneShotSubagentPort.consumeA2AObservation`→A `loadA2AObservationFacts`→纯`readA2ATaskContent`→A `consumeA2ATerminal`。绑定/consumer/source副本先核，持久unknown先返，remote内容与localRelease分层；终态消费由A再读原source并提交一次 | `phase-4/B.md`T3最终首4/4、受影响fixture1/1、strict19c3e7=0；A七distinct分批、E三distinct分批及C原P2最终有限签已收。当前函数无diff。符合非流式saved view/状态消费；already_consumed不等于内容已交付，usage仍unavailable，零report/hook/provider/HTTP副作用 |
| V1/V2，P0-23等待/消费 | 原`SteerMailbox`持消息状态；`TurnSteerDelivery`与`HostSteerCommit`绑定原receipt，Loop内部steer unit经`commitLoopSteer`提交。A保存/恢复原事实，B仅验证最终Context的原entry映射 | `phase-3/B.md`ack2/2、strict0；`phase-1/B.md:599–615`present gate5/5与最终strict0、A/E实际cold/default stdio组合。符合进程内单消费与已保存投影；confirmation-only夹具不证明native持久ack，cold不恢复旧apply/ack/Promise |
| V1/V2，P0-24/S-STATE/S-CANCEL/S-CAP | D builtin→B continuation Port→原Manager→A Host/Handle。Manager按exact parent与turn/run/operation/requestId复用原admission；失败也复用原拒绝，无键保持独立启动。子dispose后从Host.inspect原turn_result唯一坐标取引用，经父Handle.followup/Inbox保存；不改子历史 | B原composition20/20、strict3ef61b=0及undefined transient修前0/1→修后1/1/strict643d93=0。A原native引用工件本轮存在并实读：1/1、strict0、官方stdio+本地Router两轮，父Inbox冷重建同引用、反复读bytes/model不增。符合本地原身份/引用；引用非父消费ack、完整receipt或cleanup证书，无跨冷start幂等承诺 |
| V1/V2，P0-24绝对deadline及资源树 | 原父execution→Builder/sidecar宿主绑定→D四入口→OneShot/Manager。B earliest/min、入口冻结相对timeout、queue/warm/cold再核；Manager等子树/Handle实际dispose后通知和释放，OneShot finally等原provider/sidechain并清timer/listener | B deadline最终13/13、strict815399=0；A native同child enqueue/cold拒更严过期，D四入口5/5与owner-drain原工件仍在，E官方stdio透传4/4，均各原范围复用。D阶段5直接复签无B新接口缺口，D本轮query narrowing不改此链。符合本地已选profile；累计树tokens/cost F1不纳入，remote/Linux不由此认证 |
| V1/V2，P0-05/06/07/11/22，Context及插件 | 原`AgentLoop.runObserved`→`createLoopComposition`→`LoopPluginRuntime`稳定串行dispatch；effects经`loopContext`→原ContextStore与A host.persistence提交。commit先保存后投影，unknown不补成功，late compaction核revision；插件不得造commit/terminal或改工具权限/lifecycle结果。fresh pluginStateCandidate由A持久owner确认历史anchor | `m1-completion/B.md`原五Context边界与saved/unknown/工具恢复证据复用；phase3 plugin17项及四改变分支、最终strict2ee5b3=0。当前B无diff。符合候选/原提交归属；state cache不冒fresh receipt，旧peer无candidate保持unavailable |
| V1/V3，工具授权/执行 | `sidecarPorts.createSidecarExecutionPorts`把raw `createHostCapabilityToolPort`和原`ToolAuthorizationPort`组合；raw只调用原capability module，授权仍D permission.decide。旧combined options仅外层适配，批次/结果位置和toolCall身份保持；transport unknown不降级为可重发失败 | M1 B115/220原single operation缺口已修、实际consumer→默认dispatcher5/5及strict0，D原results/drain分列。当前无diff，符合本次调用边；不同协议DTO不因此变为第二执行owner |
| V1/V3，P0-18 strict consumer能力 | B `RuntimeObservation.hasDeliveryConsumer`仅查询原sink.deliver是否函数；A `AgentSessionRuntimeBundle`213–215及249–253捕获本次observation，实际deliver仍await，原recorder/settlement仍A owner | 原`B-phase1-delivery-consumer.spec.ts`仍在；phase1/B380–382实际1/1、strict0，phase2/B93及M1复签。当前源码/测试无diff，本轮已直接回A原owner有限确认。符合能力查询；true不保证投递成功/持久化，不新造sink或试投递 |

### V3 状态容器与唯一职责

| 容器/写入者 | 来源、scope、寿命和失效/释放 | 与原权威的关系 |
| --- | --- | --- |
| GatewayTurnExecution闭包的started/ended/stopRequested、cancel与dispose Promise、problem/terminal | 每次create一份；输入是调用方原session/run快照；cancel/dispose同次结果复用，finished等原流EOF，外部不持久恢复 | 原执行内控制/排空候选，无task Map、history、retry或业务收据；onEvent委托唯一E事实sink。不是第二Gateway/RunRegistry |
| OneShot有限消费的captured/base/contentView | 每次调用副本；原A确认source/exact refs加载，返回已保存只读视图；不接caller正文，不保跨调用独立历史 | 观测消费视图；terminal_consumed由A原writer唯一确认，usage unavailable。查询新refs可变内容不触发旧业务重发 |
| Manager.activations/transactions/locks/starts | 原Manager实例拥有live child handle；starts是exact parent WeakMap与scope键，parent dispose删、manager dispose清；transactions跟随原Promise，locks按同tail移除；deadline timer取消后仍等原handle drain | 活跃归属/串行屏障及进程内去重，不是持久registry；A descriptor/Inbox/turn_result为恢复及结果事实。不能从snapshot idle推完成 |
| LoopPluginRuntime.entries/units/boundInput/retries/state候选 | 原createLoopComposition每run创建；绑定input/turn/execution，禁止重入与跨input；候选仅允许stage生效。finish/dispose逆序调用且共享1s窗口 | 原Loop模型恢复策略，不是Gateway/A2A逻辑重发。`agent-loop-plugins.zh.md:84`明确超时仅诊断；此profile不证明任意插件私有资源停止，不把通用目标文字静默替换为无限清理承诺 |
| loopContext四个WeakMap及ContextStore引用 | key为exact AgentLoopInput；保存原store绑定、pending原receipt/释放函数、已确认但待投影操作、unknown原receipt；同revision保提交/投影顺序，引用随input回收 | ContextStore仍唯一Context可变owner，Transcript仍A；Map记录协调状态而非另一消息历史。recover只补已确认投影，不重执行save/tool |
| hostToolPort.tools/临时toolsByName/resultSlots | catalog来自原显式tools或advertised list_tools响应，refresh替换；slots仅本次批次，长度和每call身份验证后返回 | 能力描述缓存/结果归位，不拥有permission规则、ToolRuntime/world、业务retry或结果账本 |
| RuntimeObservation.producer与sink引用 | child/remote共享原producer及sink；retain/release控制共同结束；能力query无emit/deliver/flush | 原共享追踪链，业务receipt不从遥测生成。M1 B126真实kill缺end降级与B198共享producer证据维持原范围 |

### V4/V5 类型与AGENTS实际复核

`GatewayTurnExecution`从原GatewayEvent用Extract取terminal，从原可选abort方法ReturnType取确认；输入Pick仅最小命令能力。它不定义A2A wire或第二task DTO。finite的A2AFiniteInput不变，saved content view从A原类型导入；Module v2/Gateway/SDK转换仍按ME类型权威分别归E/C，未为去重复制validator。

本轮实际阅读Google官方指南`#type-and-non-nullability-assertions`、`#type-assertions-and-object-literals`、`#prefer-interfaces`、`#any`、`#exception-handling`及Promise rejection/重新抛错规则；Clean Code的Functions should do one thing、Remove duplicate code、Async/Await、Don't ignore caught errors/rejected promises。读取到的官方HTML/README为`/tmp/E-tsguide.html`与`/tmp/E-cleancode.md`，不是仅凭tsc签规范。

具体检查结果：新helper无any/双重强转，类型别名遵循相邻原协议的Readonly/union约定；terminal!前已有缺terminal→problem与problem早返的支配分支，不是外部坏输入绕校验。finite的confirmed断言同样由前面的unknown早返/非confirmed拒绝支配。测试中的不完整Gateway/AgentSession与router as never明确只供受控fixture，不能拿这些强转认证完整公共接口或provider；其依赖闭包已有原strict出口。Promise取消拒绝立即有cancellationSettled处理，所有catch保原cause/unknown分类及safe logger；dispose取消链的空catch只避免重复抛，最终仍用hasCancelFailure重抛同一原cause。保留第三方原抛值是原错误身份合同，不新抛字符串。未为风格重构原协议或工具链，没有据此全仓规范保证。

### V0/V6 工件存在性与剩余

本轮直接读取A `docs/architecture/runtime-review-20261016/A/artifacts/phase3-continuation-reference-20261021/validation.json`，D `.../phase3-subagent-deadline-20261021/validation.json`及`.../phase3-agent-resource-owner-20261021/owner-drain.json`，均仍存在；它们属于本地ignored工件，不冒已提交产物。D owner-drain保fast成功/slow错误、cleanupGateBlockedBatch=true、各handle/sidechain一次及借用provider/world由原装配释放。B旧命令chunk只有组表记录，未虚构新的原始TAP文件。

E `/tmp/pilotdeck-F234-e109-E/evidence/E-F234-installed.json`及final.log仍存在。本轮只抽取结构：四bin记录、ACP coldLoad/continued/denied/cancelled/eof、A2A coldQuery/permissionFollowup/scopeRejection和五官方方法，boundary为安装bin/官方SDK/localhost确定性模型；没有把其requests数组21项冒作外部POST预算。具体退出及包源码对应由E V0/V6唯一登记，本B不安装/重构包、不复跑。

### 已发现的E冷进度准入边

A/E指出`A2AServer.sendMessage`在原task无active但保存状态为SUBMITTED/WORKING时，仅拒terminal/result_unknown，随后仍prepare→append message→execute fresh run。B直接核当前两端并回签这是真缺口：ME等待/恢复及UNI03/05要求原未决操作不从进度观察获取新发送资格。已交E原writer在prepare/append/submit前拒这两state，保原last-known query及原bytes，不伪造终态；最小新负例核三出口0。B不跨写、不凭旧green关闭。

本段保留判断修正历史：B初判可保原第三案的INPUT_REQUIRED受控新turn；随后按协调要求追真实producer，确认该案只是直接admit+append裸status，原run从未执行，无terminal/drain/release事实。生产唯一INPUT_REQUIRED来自A2AServer.permission_request通知，pending在live Bridge/Gateway；AUTH_REQUIRED仅枚举，没有普通输入waiting producer/consumer或恢复Port。因此**原fixture不形成生产cold等待续接合同，先前“可保”判断已由此取代**。协调最终裁决无active旧task全部拒，warm仅live exact permissionDecision继续原run；query保last-known，不宣称恢复成功。

B作为原测试writer已把第三案改为`cold nonterminal task facts cannot admit a followup without a live waiting consumer`，参数化四非终态，明确prepare/adapter append/run均0、原entries/binding不变、GetTask仍可读同状态。fixture仅增加prepare/append计数，前两案原abort/close计数及逻辑不变。实际命令Node22清NODE_OPTIONS：`node --import tsx --test --test-timeout=20000 --test-name-pattern='cold nonterminal' tests/adapters/a2a/B-feature-server-runtime.spec.ts`，**1/1 exit0**（session81998/chunkc018e7，总1555.270333ms）；同入口`tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node` **exit0**（session19642/chunk8bfcf2）。没有重跑未受影响前两案，也不把四state算四顶层。E同边七项出口与新安装由其原表独立登记，不合并成B全三重跑。全部B进程已收退出。

当前B本地源码/原证据未发现新必需实现缺口。A已直接回有限签：原loader仅queryCommitEntries，followup/cancel补原target source；consume再读exact源、限定四known终态并沿原commit幂等，prepareFresh仅本次fresh确认后createLive，cold拒复原资格。本轮A仅改validator runtime import到纯mapper，未改load/read/consume/prepare算法。D直接确认deadline四入口及owner-drain无B新缺口，本轮D只改execution query narrowing。E V0确认旧24生产与原包源对应仍有效；新修复含D Tracking需隔离新source/package/consumer的一轮安装联合出口，尚在执行，不提前记成功。

B另外实读E当前`A2AServer.ts`权限答复增量及`E-phase5-permission-facts.spec.ts`：decisionPending拒并发，bridge拒绝前不写message/WORKING；成功delivery后eventGate持住原onEvent，先保存事实再放行，避免迟到WORKING覆盖terminal。delivery已发生但message/status commit失败时保projectionFailure，先解gate才exact cancel，并等原released及bridge/session释放；AggregateError保原cause/taskId，后续原task unknown拒重发。E已回四Part/坏答复/两个提交失败并cleanup失败共4/4 exit0；B在等待/单效果/unknown/释放范围有限源码复签通过，未代跑。C SDK18/18+strict0及A cycle18/18分别归原owner，A/E最终类型与新安装V0/V6仍待准确出口，不将该四案当整体安装验收。

### 最终有限签与本组收口

上述在途由本节最终出口取代。A `phase-5/A.md`及实际快照`/tmp/pilotdeck-phase5-A-YTSzZ6`给出当前准入/server **18/18 exit0**、最终strict0、TypeScript emit后runtime import图检查0：Observation无Client runtime import，Mapper无Client/Observation runtime import，两旧validator export与纯mapper同函数。Client原response exact恢复后由E Host四Part实际出口覆盖。A/D两端签与B finite/RuntimeObservation原owner签齐，不再保留旧类型待回状态。

E最终V0/V6快照为`/tmp/pilotdeck-phase5-E-raCurj/source`，来源`cb71a0b68642c0c0ea2e7c532b96e83f03cfb8d3` archive加`snapshot.json`列明README与8个当前TS（含D Tracking）。B本轮实读`evidence/source-package-correspondence.json`：`mismatched=[]`、`packageMismatched=[]`，不是从旧包推新源码。新`protocols-complete/pilotdeck-protocols-0.1.0.tgz`及根SDK包由E实际offline安装到独立consumer；SDK/memory/CLI含动态sidecar/default-factory的strict build与包外C-F3-types.mts strict均据E原运行回交exit0。

B直接读`evidence/installed-complete.log`：原`E-F234-installed.spec.ts` **1/1 exit0**，总10142.226042ms；结构化读取`evidence/E-F234-installed.json`，安装root=`/private/tmp/E-F234-installed-duh5U7`，四bin各exit.code0/signal=null，官方ACP cold load/continue/deny/cancel/EOF、官方A2A五method/permission followup/scope拒绝/cold query满足其所选链。请求21项仅localhost确定性provider，不新增外部模型请求。先前漏动态入口导致首ACP prompt unknown的构建失败独存missing-sidecar，E补实际构建入口后重打包；不抹失败、不冒生产逻辑缺陷，也不将最终安装视为cold续接支持。

E cold/warm及权限失败专项`/tmp/E-phase5-permission-cold-final.log`本轮直接读最终 **7/7、0fail/cancel/skip**；最终strict0按原owner回交。B自己的cold四state单顶层1/1及strict0独立，不与E安装或七案相加。B在原运行、等待、finite、单副作用/重试归属及释放屏障范围给最终有限签：本次发现的cold错误准入已由E拒绝门+原B测试收紧闭环，未发现仍需B生产修复的必需缺口；列明profile外能力与unsupported保持原边界。整体阶段5由协调V7归并，不给全仓无冲突或任意插件资源终止保证。

本轮B最终写集仅本文和原server专项，生产零改动；scoped diff-check0，所有B动态/strict进程已收退出。没有新安装/shared dist/lock修改、提交、推送、发布或部署。F1不纳入，Windows/旧sidecar暂缓，UI/模型remote Provider不纳入，原真实provider累计15POST/未知费用不变。goal工具已实际返回complete，tokensUsed463529、timeUsed1293秒（约22分钟），无预算；不以组内完成代整体V7。
