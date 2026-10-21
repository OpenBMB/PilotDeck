# 阶段3验收表

当前：首批P0-22执行，未验收。来源为阶段0 P0-22–25及module-entity-contract权威条款，各组追加精确附录锚点。

| 子项 | 当前门禁 | owner |
|---|---|---|
|22|版本/失败保留/历史点分层恢复，A/B合同后双端验证|A/B，D能力，E入口|
|23|22对应子义具证后，wait/request/代次及消费ack恢复|E，A/B/D|
|24|22/23依赖具证后组合；C独立只读预算准备可先做|A/B/C/D/E|
|25|22对应子义具证后生效/发现/renderer；独立接口准备先做|E，A/B/C/D|

阶段2部分验收及外部缺证见其closeout.md，不提升为通过。首批无新测试结论。后续协议冲突由协调记录理由、兼容性、唯一writer与复验条件。阶段3收口再按授权进入4，不进入5。

## P0-22首批限定验收及第二批进入

协调实读A最终记录、E原最终8/8日志及A/D交叉复签：存储独立格式/未来整份拒绝/显式锁内升级、插件相邻迁移与失败保留、独立fresh candidate、真实TurnRunner保存及中段cut冷恢复已完成本地限定子义。A格式最终6/6（旧联合12/12不称新全跑）；插件六身份为此前5/6及最终受影响1/1，不改写为一次最终6/6；B17/17及候选增量4/4、最终strict0；E8/8/strict0、D两案/strict0分别采用，不相加成联合全集。

P0-22本地前置可供23/25使用，整体部分验收：真实旧发行未验，历史files/world无法恢复已明确能力拒绝，D当前复制不当历史恢复；Linux/provider/远端限制继续保留。缺这些能力的后续分支仍阻断，不阻断本地等待身份与扩展生效工作。22首批无遗留必须先修的已知本地失败；后续暴露具体接缝按原owner定向修复。

第二批：E牵头23实际消费后ack失败/重复冲突/迟答/重启恢复，先从原GatewayUserDialog与InteractionCoordinator原持久合同锁wait/request/generation及确认边界；A负责原持久事实/receipt，B Steer消费，D权限等待。E兼25先列installed/enabled/bound/effective原来源和准确owner，只推进不依赖未完成23的部分。24组合继续等待23对应子义；C预算usage独立准备结果可交，不提前认证父子整体。

各组编辑前在本组表锁原附录锚点与精确生产/测试路径，跨域接口具体签名交协调；既有owner文件可直接反例/修复。无第二store/registry/history/retry；不把持久wait记录等同复活Promise，不把accepted或delivered当consumed/ack；缺原恢复能力明确拒绝。原dirty/失败/catch/环境限制不变。

### E13 live消费后ack失败最小修复裁决

协调实读InProcessGateway：consumeForResponse已remove后先await acknowledgeRecoveredUserDialog再resolve，ack拒绝使原owner Promise悬空。批准E原文件将成功consume得到的原entry.resolve置于ack await之前；不吞ack错误、不称持久确认、不重建已消费entry。最小验证四kind/原工具：ack拒绝仍resolve一次且业务仅一次；再次答复不得沿recovery把同已消费请求重执行，若原recovery存在此路径则列具体后续身份/确认缺口，不凭bus删除宣布跨重启exactly-once。此修复仅闭合live悬空，统一同答/冲突/代次/持久恢复合同继续单独推进，原hosted lease优先路径保持。

## 2026-10-21 00:00 心跳

A/E active推进23原等待事实与E13；不重复派发其在途工作。B已定位唯一额外Steer反例：ack抛异常及remove后抛异常，已有false返回重试证据不替代，现定向继续该最小反例/必要原owner修复，不能只停在计划。D既有权限取消/迟答复签无新独占缺陷。C独立预算口径准备已接收：单请求reservedOutputTokens不是树级预留，usage不可二次stats.observe，24仍依23门禁，不新账。

C指出旧memory staging状态过时，协调实读阶段1/B.md Memory修复/隔离包证据后追加阶段2closeout纠正：保留原失败但不再列为当前未修；不扩为旧lib/全memory认证。五组旧goal限制仍如实记录，无需用户动作。

### E25 activation可选回执裁决

批准E在原GatewayRuntimeRefreshBundle/ProjectRuntimeRegistry、gateway protocol types.ts、reloadConfigResult.ts及E原reload测试内实现可选activation：status published|deferred|restart-required|unchanged，generations为{projectKey,generationId}[]，restartRequired:boolean，deferredUntil可选next-turn|next-runtime。generationId绑定原runtime实例创建一次，查询只投影原map，不新registry/history。旧缺字段保持unknown/未认证，不推断published。

published必须等待本次事件对应刷新Promise成功且相关runtime实际发布/接受；配置保存、event emit、UUID创建或无关联其他刷新完成均不够。部分项目失败不能把整批标published；保留真实已发布/未发布边界，不承诺跨项目原子回滚。stage失败原旧绑定应保持，publish后失败不能谎称全部旧代仍在，应如实传播原错误和事实。extension仅invalidate报deferred；restart-required不冒即时生效；unchanged仅实际无变更且不造新generation。deferredUntil只在已有生命周期确能兑现时填写，不虚构next-turn保证。最小验证刷新阻塞前不返回published、失败原错/旧绑定、实际代次对应、延期/restart及旧缺字段兼容；不扩状态全集。

E23 Registry5/5动态结果按交付接收，最终strict尚待SDK测试具体instance类型收窄后收取；不由此关闭23整体。

## 23/25第二批回收与剩余实现边界

协调实读E最终原日志23为12/12、25为7/7，原回归6/6、五入口strict0及SDK typecheck0按已收退出记录；B ack throw2/2及定向strict0、A窄复签保留confirmation-only限制。E13、next_turn_context原receipt冷确认、project publication回执子义限定完成，不认证23统一等待或25全部effective。

按权威挂起合同454–473，23下一项是稳定等待身份/owner scope/原operation/有效代次/恢复能力/确认等级及同答原确认、异答拒绝。这属于已授权本地能力缺口，不是外部环境阻塞。原owner现有pending/Journal/Store上扩最小可选数据与状态，不能另造通用wait registry；缺持久恢复时明确process-local/unavailable，不要求复活旧Promise。E先以generic dialog原owner形成准确接口和一条最小路径，再交A/B/D适用映射；permission授权和Steer消费仍原owner，禁止由Gateway伪造consumed。

25下一项仅原来源空过滤、项目覆盖、相对路径与renderer实际降级：E先读现成实现/测试合并唯一缺格，沿原discovery/renderer路径有界补齐；冻结旧minor/远端版本外部缺证单列，不新增全版本矩阵或无需求renderer注册中心。24仍只阻断依赖未具备等待身份/消费边界的组合，不把23所有外部缺证当永久全局门禁。

### 23 recovered/hosted实际项目scope缺口

A只读发现Registry仅在input.projectKey存在时比较wait.project；省略selector可能绕过原scope。交E原writer对宿主实际resolved projectRoot校验，沿原canonical规则，不由wire selector决定授权。定向省略projectKey/实际项目A/wait项目B拒绝且零receipt追加/resolve/hosted提交，同项目正例保持；旧缺字段unknown不伪造归属。A复签前该子义未通过，既有27/27不覆盖此新增反例。

## P0-23/25最小合同回收及24进入裁决

协调实读E最新交付及原日志31/31、owner/store11/11、相关agents五项5/5，最终定向strict/SDK typecheck退出0按E工具收取记录；A实际projectRoot源码复签与E cold/hosted动态一致。23最小generic等待身份、窗口内同答原确认/冲突拒绝、取消迟答、next-turn-context原receipt与旧peer未知子义限定收口。25publication回执、空skills/manifest、相对路径/项目覆盖及原renderer具体降级子义限定收口。原各批重叠不累计。

仍不认证业务consumed、跨重启旧Promise、终态窗口外exactly-once、冻结旧minor/真实远端/任意renderer全集；这些能力按原声明不可恢复或unknown，不冒通过。上述边界不阻断现有支持能力的本地父子组合。批准启动P0-24原ME479–494有限合同：A/B委派身份/原子历史与借用资源，C预算usage原owner，D工具执行与取消drain，E SDK/Remote能力及传输。先以各组既有证据确定唯一未完实际格与精确整文件writer，缺能力明确拒绝；不创建第二scheduler/预算ledger/history，不把单请求预留当树级预留。

首个联合输入由A/B提供现有本地子执行启动/续接的真实链，E消费原入口并核能力。重复启动、输入副本、父子身份、取消并发drain、usage不重复各归原事实owner；只有新缺口补最小案，已验单子取消不重复全套。远端/workflow按实际支持能力分别核，不以本地冒称远端。跨域公共签名先给协调具体提案；独占已定位缺陷可继续修。阶段3尚未收口，不启动4。

### P0-24 E未支持执行方式拒绝范围

实读PilotDeckAgentDefinition现有字段无remote/workflow provider选择。批准E原client.ts/InProcessGateway.ts验证及类型能力注释、新E-phase3-composition-capability专项，SDK错误unsupported_capability、Gateway UNSUPPORTED_SDK_AGENT_CAPABILITY。拒绝用户显式要求但当前不支持的执行provider/workflow选择，不允许静默降本地。先冻结实际反例携带的确切字段和值并两端一致处理（provider/独立workflow执行声明）；不借此改为所有未知AgentDefinition字段一律拒绝，未声明普通扩展字段兼容策略不属此缺陷。已有model:'provider/model'不是执行provider选择，不能误拒，mcpServers等合法字段全部保持。新执行选择字段不能作为已支持公共API宣传。

门禁：SDK及直连WS实际unsupported请求在任何model/world创建前拒绝；普通本地one-shot能力与父子身份/原结果引用保持。未知字段全allowlist若另有权威明确要求，须先指出条款和兼容影响再裁决；本批不批准泛化validator收紧。缺continuation已有capability+method拒绝证据只读复用，不重跑全集或新增remote provider。

### D24双并发资源归属最小案

批准D独占新增tests/tool/D-phase3-agent-resource-owner.spec.ts：实际原ToolRuntime/ConcurrentScheduler/builtin agent/OneShot/SubAgentSession结合受控provider handle与Node fs，一个子完成、另一个取消后cleanup持门；核已完成结果不丢、排空门前scheduler不结束、文件效果一次、借用world不被子dispose。A/B生产不跨写，缺陷按原owner交接。父agent allow不能代子工具allow，仅真实走原child权限边才作证；子等待身份由A/E对应链验证。明确非真实模型/sidecar/Linux，不重复已有单子dispose与22/R1/R2。

### A24 Context与配置隔离反例

批准A原SubagentRuntimeComposition/AgentRuntimeDependencies及新增A-phase3-subagent-composition.spec.ts：先复现缺createContext/返回undefined时继承父Context、permission规则与嵌套数据alias。需要Context的子执行缺独立factory须在效果前明确拒绝，不继承父可变对象或以Null冒充隔离；原明确无Context模式仅按既有合同保留。只复制配置数据值，service/callback/Port仍按owned/borrowed原契约，禁止clone整份运行依赖。最小child变更不污染parent、缺能力零执行、正常独立child门禁。Manager重复启动身份由其原owner处理，不新建registry。

### 24 continuation引用持久闭环补证

A/E已只读复签B实际admission→dispose→原Host.inspect唯一同turn terminal→私有ref→父followup metadata源码链。B19项受控Host专项不能代替native子JSONL与父inbox真实持久回读。批准A独占新增tests/agent/sub/A-phase3-continuation-reference.spec.ts及A.md：复用实际Manager/Host/native child persistence和父AgentTurnInbox/Recorder，一个正常终态引用保存及cold只读回读最小案，核真实锚点、父只保存引用、子历史不改、读不新增效果。B保有Manager生产writer；不重跑其unknown负例全集，不将ref认证为receipt、父消费ack、cleanup成功或跨重启通知重试。

## 2026-10-21 01:00 心跳与预算剩余门禁

B最终20/20及定向strict0、A/E源码复签已回收，早19项不累计；A native continuation→父inbox冷读仍active，不重复派工。C父→子→父真实默认stdio/native adapter固定响应专项1/1与strict0已交，三attempt/三结算/三stats写入、父0.375子0.5总0.875只按本地注入输入，不是实际provider花费。ME490累计预算仍未实现，不能由不重账测试代签。

批准C提出的最小约束语义方向：现有父明确grant与子请求/模型capacity取更严格值，maxTurns仅子run轮数、deadline绝对时间、每请求output上限；无父总额度不造余额。A/B先核现有字段/实际消费能否直接承载并给唯一真实放宽反例，未确认必要性前不增DelegationGrant公共类型。显式选模型不得扩大父已经明确授予的约束，但父模型本身的capacity不自动等于父授权上限。累计tokens/cost缺预留能力应明确unavailable，不能用reservedOutputTokens/估费伪造树级预留或退款，不新增独立budget ledger。根据原条款和可执行能力锁定缺能力拒绝边界后再决定最小实现，非无条件扩建树调度系统。

### 24 native续接反例阻断

A新增正常持久闭环首次0/1在真实子admission前暴露B snapshotStartRequest向submitOptions填入undefined observation/invocationLogSink，原Inbox严格JSON拒绝。引用终态阶段尚未执行，不能用B受控Host20/20代签。交B原helper修可选字段省略/原运行时与持久数据边界，不放宽Inbox或改fixture绕过；A在收到修复后仅复验该实际链。此为当前本地可修阻断，不需用户输入。

### ME490显式output上限来源定位

A确认CLI合并模型caps与SDK/agent/env/org限制，B ModelState子模型路径又跳过父top-level maxOutput；因此不批准直接继承该混合值为grant。交E原SessionAgentConfigBundle列实际显式配置来源及优先级，提出一个可选只读数据字段表示已解析的显式maxOutput上限（不含纯模型capacity），A composition透传/取父子更严，B ModelState在模型选择与fallback各路径最后min该明确上限。无显式来源字段保持原capacity行为，不生成默认授权余额；显式无效值沿原配置校验，不用0/Infinity表示未知。这是每请求输出约束，不是累计树token/cost保证。E公布准确字段/原类型writer后协调锁签名，未锁前不跨写；deadline/maxTurns另按原真实语义核，禁止顺带造预算ledger。

## 2026-10-21 01:30 心跳

A native continuation→父inbox冷读1/1/strict0、B undefined省略修复及双方原结果引用复签已交，前述native阻断已关闭。ME490每run maxTurns三态及显式requestMaxOutputTokens从CLI→child→官方stdio→最终发送已获A/B/E双端复签，E5/5/strict0及各组增量分开采用。旧失败/旧descriptor缺能力拒绝保持，不宣称旧peer或累计预算已通过。

剩余deadline不只记限制：交B牵头精确现有operationDeadline→工具→one-shot/continuation缺失链，D工具字段、E sidecar白名单各原owner，形成最小可选绝对deadline数据合同。父已有deadline不得在子重新计时扩大，取原父期限与已支持timeout更早者；过期零新启动、已启动正常取消排空。无父期限保旧行为，不自动制造全树deadline。先锁真实来源/路径/字段，不以Hook身份不含deadline为由停止原已授权缺口处理。累计tokens/cost仍需按原支持能力明确不可用，禁止另起预算ledger或泛化全树功能。

## 2026-10-21 01:30 心跳续检：deadline交接

D工具Context/ForkApi及start/followup条件透传交付5/5、定向strict0；E原sidecarToolContext两处可信来源透传交付4/4、strict0，包含官方默认stdio子进程的原deadline到工具Context/fork绑定，模型和fork仍受控，不等于真实child执行取消。E修前1/4失败保留。两者按各组交付限定收取，不累计为整链通过。

A/B当前仍实施Session/descriptor与实际执行consumer；协调已在README锁定B Provider/helper写权以及warm入队事实→cold最早期限合同并发送，消除重复等待裁定。剩余门禁是初始过期零效果、排队不延期、warm收紧持久冷读、活跃取消真实排空及非法值拒绝。E指出server既有非法Date过滤不作为拒绝证据，须由原consumer验证。阶段3仍部分验收，阶段4未启动；无新外部输入要求。

### deadline最终交付与双端复签回收

B最终新专项13/13（chunk6e4b4d）、递归strict0（815399），相邻keyed/maxTurns/cold6/6、原timeout/parent_abort3/3及capability1/1按各自范围接收，不合并计数。原unref导致提前退出及parent abort reason回归保留，已按B最终记录修复复验。D/E已分别只读复签B consumer与原字段/可信来源一致，B亦复签E；A原Session/descriptor及native Inbox冷读证据补原持久边。受控Host的真实Manager warm与native冷读是组合证据，不认证native warm完整端到端、真实provider/Linux或旧peer。

deadline本轮分配的本地实现和定向门禁已交付；不因尚无全环境证据重复整个测试集。阶段3收口前最后核对ME490累计tokens/cost的实际公开能力与拒绝边界，已定向交C只读定位：有显式字段被静默接受才交原owner修，无对应公开能力则明确unavailable，不新建预算账。阶段3尚未正式收口，阶段4未派工。

## 02:00 限定收口
C公共能力核对完成，旧成本字段已有拒绝，无新增修复门禁。按closeout.md收口本轮已分配本地工作，整体部分验收；启动阶段4版本/合同及原Port准备，不认证ME490全量或里程碑。
