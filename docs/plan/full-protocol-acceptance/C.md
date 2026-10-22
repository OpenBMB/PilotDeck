# C 固定候选全协议验收

当前结论：固定候选09，目录`/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/E/candidate-09`，HEAD仍c2ce6d275加原dirty。本轮五项有限必需义务已具名关闭，C有界R5可交付；不是全项目或全部适用条款PASS。08的B-FPA05 Host重复启动漏排空与E-FPA04 AlwaysOn实际Gateway abort runId错配，均保留C独立actual1首红；09原writer修复已获C Host/SOP四案4/4、workspace partial 1/1、phase映射1/1、consumer09实际安装生产Gateway/Runtime取消1/1，均actual0。D09真实Linux资源链1/1 actual0/0skip已由C实读原记录与JSONL签收，执行者为D。E最终09直接对应04:26:03.980Z actual0已实读。C核心23/23、strict0及其他具名08结果只按未变源码对应复用，不改称09重跑。外部provider、17渠道账号/发送授权、真实cgroup quota仍缺证；下文旧版及早先有限签收保留实际时点，最终R5以文末为准。

2026-10-22。本轮新无预算有界 goal；上一轮结果仅作索引，不继承 PASS。R0/R1 生产零修改。工作树 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，HEAD `c2ce6d275164bc1224d0b53df6acb64ddaf0f1c3` 加既有 dirty。初始 E 冻结 ID `full-protocol-20261022-E-candidate-01`；当前为 `full-protocol-20261022-E-candidate-09`，目录 `/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/E/candidate-09`。E初始通报3637文件逐字节differences=0，后续逐版changes见version JSON；C实际执行仍逐命令登记。共享依赖只读，不写共享dist/lock。

## R0 边界、方法、实体与 owner

以下是验收边界，非全仓模块数。嵌套 Port 不重复计算业务 owner。路径均相对 `src/`；local host contract 1 与 provider wire/config/持久格式分开。

| ID | 实际公开边界与源码 | 方法、scope、消费者 | 原 owner / 状态 / entity / 本地副本 |
| --- | --- | --- | --- |
| C01 | ProjectModelRuntimeBundle；cli/ProjectModelRuntimeBundle.ts | compose/acquire/dispose；project；ProjectRuntimeResources/SessionFactory | 装配 owner；model/provider/router factories，borrowed modelFactory 与 owned provider registry 分开；assembly record 非业务实体 |
| C02 | ModelInvocationProviderRegistry；model/providers/ModelInvocationProviderRegistry.ts | register/replace/unregister/acquire/stream/complete/getCapabilities/getMultimodal/getProviderProtocol/getProviderBaseUrl/getProviderGeneration/getSupportedUsageModes/dispose；project registry/operation lease | registry generation/retired lease owner；native 与 selected injected provider 同核心合同；lease 非持久业务历史 |
| C03 | ModelRuntime / streamModel；model/streaming/streamModel.ts、model/index.ts | stream/complete 与 metadata；operation/stream；Router/adapter | native OpenAI chat/Responses、Anthropic、Google adapter；transport attempt、iterator/controller；model.attempt，效果在 provider，绝不因断连推断未发送 |
| C04 | RouterRuntime；router/RouterRuntime.ts | decide/execute/observeModelAttempt/shutdown 及公开路由元数据；project/session/operation | 路由决定、judge 与 usage delegate；不得取得 Transcript/Context owner；model.invocation 关联、attempt 统计不等于 durable settlement |
| C05 | ModelInvokerPort / router adapter；agent/modules/llm/routerModelInvokerAdapter.ts、accountingModelInvokerPort.ts | prepare/materializePreparedRequest/stream/settleInvocation/getMetadata/queryInvocationAccounting；run/operation/prepared generation | prepared snapshot/capability 与结算缓存；stream finalizer，权威 settlement 委派 C06；协议 stream_next/close_stream 由原 host 生命周期映射，非另外业务 owner |
| C06 | ModelInvocationSettlementPort；session/events/ModelInvocationSettlement.ts | record/query；session+turn+run+operation+invocation；Session recorder/Loop/summary | A Transcript 唯一持久写者；C 核 accounting identity/attempt/completeness；model.invocation settled fact，内存快照不能替持久确认 |
| C07 | RouterUsageObserver / TokenStatsCollector / ModelStatsEntitySource；router/usage、router/stats | observeRequest/observeSessionUsage/getSessionUsage/dispose；query/readEntityJournal；project/session | 原 stats owner；journal 是统计来源，非完整 invocation 历史；model.attempt→共享 sink；缓存/分页锚点有失效与 incomplete 原因 |
| C08 | ModelBudgetPort / TokenAccountingRuntime；agent/modules/budget/hostModelBudgetPort.ts、context/budget/TokenAccountingRuntime.ts | estimateRequestInput/evaluateRequestBudget/estimateUsageCost；query parallel；Context/subagent/model adapter | 原预算策略/token counter；local/calibrated/provider-count 显式来源；cache 仅估算副本；无业务实体/提交收据，provider count 的 HTTP 仍须预算/取消与真实来源 |

支持 profile：当前 native Node、上述四种实际 adapter 的本地 HTTP wire 路径、已声明 host/provider 方法、E 当前 Gateway/SDK/CLI/query 组合。真实外部 provider 行仍适用但缺证；E 唯一发送，已知 15 POST 费用 unknown，余款未保证，零新增 live。Windows、旧 sidecar、F1 由用户暂缓，不把当前 host model Port 与新 sidecar wire 混为支持声明。

## R1 稳定条款键与分母

权威为 `module-entity-contract.zh.md` 唯一主题索引及专项 runtime 合同。下列键只标识验收义务，不改合同、不创造 wire。各组可保留本地键，必须映射到原条款及下面的子义务。**每个格的聚合状态等于最差子项；族 PASS 必须附所有适用方法/实现/子义务的证据。** 测试数量不作分母。

| 稳定键 | 权威 anchor / 必须逐项证明 |
| --- | --- |
| UNI-01..08 | authority-reuse：逐条保持原八项，尤其真实装配、唯一 writer、同来源 query、两个实际来源同 sink，不能合并为一个 UNI PASS |
| MAN-1 | authority-manifest：领域/实现身份、contract/config/wire/version 分开、scope/instancePolicy、全部 Port 方法 |
| MAN-2 | authority-manifest：provides/requires/能力版本/环/重复 owner，创建前拒绝；可选能力明确降级与安全不 fallback |
| LIFE-1 | authority-replacement：ready 前拒接、初始化中失败、逆序回滚、主失败与 cleanup 失败分别保留 |
| LIFE-2 | authority-replacement：stop-admission→实际 drain→dispose，父子/owned/borrowed，重复并发 dispose 同结果、释放失败 |
| LIFE-3 | authority-replacement：缺失/断连/卸载/替换分别，旧 operation/generation 绑定、迟到隔离 |
| CALL-1 | authority-communication：方法主语义/输入只读/输出所有权/前后置/并发重入/排序/短路/错误传播 |
| CALL-2 | authority-communication：原 deadline/跨进程剩余预算，前置取消不派发，派发后 drain/unknown，唯一 retry owner/attempt/幂等范围 |
| STATE-1 | 状态提交311：全部写点/权威与缓存分类/来源失效，执行/持久/settled/drained 收据分别核对 |
| STATE-2 | 状态提交311：提交前失败/写后断连/保存后投影失败/多个子操作部分成功，保留事实不重复效果 |
| TYPE-1 | authority-types：领域唯一来源、wire/DTO 映射，未知可选字段/透传、未知枚举/缺必需/旧新 peer/版本冲突明确结果 |
| PERSIST-1 | authority-persistence：旧/当前/未来格式、独占升级/失败重开/不发布半成品/只读不修复 |
| PERSIST-2 | authority-persistence：投影定义/来源/水位版本失效、重复重放稳定、fork 新身份与确定来源 cut |
| PERSIST-3 | authority-persistence：真实独立进程 restart，恢复范围显式，不复制运行资源、不重放外部效果 |
| QUERY-1 | authority-entity-query：entity/revision/operation/parent/attempt/producer sequence，原 owner→producer→共享 sink→授权公共 query，sink 故障隔离 |
| QUERY-2 | authority-entity-query：actor/project/session 正反例、memory/durable/complete/incomplete/reasons、retention/重启/重复乱序冲突/溢出/重复页/过期 cursor；SDK/CLI 同源无写 |
| REQUEST-1 | authority-request-reconstruction：Context revision/canonical/路由/媒体/压缩/provider transform/实际发送/每次 attempt 输入来源与顺序；缺内容明确不可重建，重复读取零发送 |
| CONF-1 | authority-conformance：相同 Port 不同已选实现及可选能力拒绝分支、真实公开生产组合、取消竞争/副作用后断连/资源后置，固定候选/保首红/两端复验 |

共 25 个义务键（UNI 八项加 17 项），8 个边界，200 个潜在格。下表只登记确定 N/A；其余均适用/待证，不能把 incomplete 或外部环境缺证变成 N/A。边内方法/实现子行必须随证据展开，未展开格不可 PASS。

| 边界 | 有据 N/A 键 | 说明 |
| --- | --- | --- |
| C01 | PERSIST-1,PERSIST-2,PERSIST-3,REQUEST-1 | factory 记录无独立持久格式/重建请求；实际生命周期与 provider 冷启动仍 C02/C03/C05 |
| C02 | PERSIST-1,PERSIST-2,REQUEST-1 | registry 为 generation/lease，不拥有持久业务历史/请求变换；冷启动不恢复旧 lease 仍 PERSIST-3 |
| C03 | PERSIST-1,PERSIST-2 | adapter 不拥有持久格式/投影，恢复不重发与 request 内容仍适用 |
| C04 | PERSIST-1,PERSIST-2 | Router 不拥有 Transcript/统计 journal 格式；真实路由/judge/restart/query 不豁免 |
| C05 | PERSIST-1,PERSIST-2 | wrapper 无独立格式/投影；C06 owner 的持久失败、重复/冷查询仍适用 |
| C06 | MAN-1,MAN-2,LIFE-1,LIFE-2,LIFE-3,REQUEST-1 | 原 writer 的结构性 settlement Port，无独立可替换 module/resource；writer admission/drain/format 与 A 共同验证，不能豁免跨边 |
| C07 | REQUEST-1 | stats 不保存精确请求内容；查询必须显式不能从统计重建，不得冒充完整 |
| C08 | PERSIST-1,PERSIST-2,PERSIST-3,STATE-2 | 无持久业务 owner/receipt；只读 cache 重建与 provider-count 取消/HTTP 失败仍适用 CALL/LIFE/QUERY，不造业务 entity |

N/A 24 格，适用 176 格；已用 Node 解析本表8行复核 200-24=176，2026-10-22 02:48 UTC。这里只是索引分母，不作原子通过率。除本表外，方法级 N/A 必须单独记录具体理由，不自动再减分母。外部 provider live 与 E 公共组合缺证均留在适用格。

## 跨 owner 边

| ID | 真实端点及独立断言 | 联合 owner |
| --- | --- | --- |
| CX1 | ProjectModelRuntimeBundle→registry/native runtime→Router→session factory；声明与实际方法、owned/borrowed、创建前失败、drain | C/E |
| CX2 | B Context/Loop→prepare/materialize→Router/native adapter；快照/取消/重建/真实发送内容及精确 attempts | B/C |
| CX3 | adapter finalizer→accounting wrapper→A settlement/Transcript→cold accounting query；一次 durable fact/unknown、不重发 | A/C |
| CX4 | native attempt→RouterUsageObserver→stats journal→E shared sink/public query；同 scope/授权/因果/完整性、零 query 写 | C/E |
| CX5 | B Context/subagent→host budget→TokenAccountingRuntime；所有声明策略/预算/取消/明确估算来源/无业务 mutation | B/C |
| CX6 | Router judge→model registry/adapter→original settlement owner；judge 独立 call/attempt，停止/失败同 drain | B/C/A |
| CX7 | runtime usage/provider metadata→Gateway/installed SDK/CLI/backend Web；同源/compatibility/reasons/只读 | C/E |
| CX8 | provider adapter→D network helper/HTTP body；唯一 retry、POST 发送后断连未知、原 deadline 取消释放 | C/D |

## 新测试登记与证据计划

先登记再创建：

- `tests/full-protocol-acceptance/C-native.spec.ts`：实际 native local HTTP adapter/Router/registry、原统计与共享公开 query；已发送断连、unknown、取消、generation、预算只读；不连接外部 provider。
- `tests/full-protocol-acceptance/C-cold-worker.ts` 与 `C-cold.spec.ts`：原 durable settlement/stats 在不同 Node 进程重开和授权 query，精确发送数及字节不变；重启后旧 cursor 显式失效。
- `tests/full-protocol-acceptance/C-existing.spec.ts`：具名导入既有相关测试，在同冻结 candidate 重新执行；映射到具体格与断言，不继承旧日志。

复制到 E candidate 同名路径并记录时点。命令：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test --test-concurrency=1 --test-timeout=60000 tests/full-protocol-acceptance/C-*.spec.ts`。实际使用 E 的只追加 `run.mjs` 保存日志/exit，工件根为 `/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/E/`，名称全部 `C-*`；不是计划中的 C 子目录。runner 显式 `E_CANDIDATE=candidate-NN`，避免其默认 candidate01。

## 全局独立复核

A/D 首版已读。A 21 键可映射到上表，但 M2 必须拆清 LIFE-1 的回滚失败；L1/L2、T1、Q2 必须显式展开每方法/实现/缺口子义务。D 15 族是索引，195 格只能称族格，不是所有原子义务已覆盖；C11 必须逐列 UNI-02/04/06/08，C10 同时验 UNI-05，不合并删掉原八项。REQUEST-1 对参与 request/context/tool/media 变换的真实边必须登记；无精确重建能力应明确缺证或返回不可重建，而非全族 N/A。

机器复核 A 更新后16行适用计数 `[20,20,21,21,15,20,21,20,20,21,20,21,19,17,17,17]`，合310/26；B17行148/22，相符。D195、E53仍为族/证据索引，不代表原子覆盖，均已接受补子义务。B OneShot归B07、不凑独立模块；B03纯Context及B06 registry无持久owner N/A合理但cold不重放与caller预算仍适用；B04 memory按authority-memory单独补。E默认 durable SessionEntitySource 与 runtime-live 不具有同 eventId，必须按指定 source 验证：旧 `E-phase2-host-commit-entity` 四红的 live 假设不能驱动生产回退。C 未对任何组全域签收。

## R4 反例登记（生产修改前）

- C-FPA01：candidate02 `C-existing-02.log` test61，审计 stage 回调取消后，OpenAI stream 在 request_started 后的 abort 检查直接退出，没有匹配 terminal。零发送/空 billed attempts 是正确行为，但已接纳 audit staging 未闭合。writer C，`src/model/streaming/streamModel.ts`。拟只在原 accounting scope 最终退出点关闭已成功 stage 且未结束的原 attempt，保原 ID/错误/取消；stage 抛错不能制造成功 staging。条款 CALL-2/QUERY-1/REQUEST-1，新增 C-native 同名独立反例先跑再修。
- C-FPA02：candidate02 `C-existing-02.log` test235，同一 delegate prepared 再次 prepare 时 `Cannot redefine property: Symbol(pilotdeck.accountingPreparedUsage)`；wrapper 对 delegate 返回对象直接 defineProperty，冻结对象也失败。writer C，`src/agent/modules/llm/accountingModelInvokerPort.ts`。拟只复制 wrapper 自己绑定的 prepared envelope，保原 request 与枚举 capability，禁止改 delegate 对象；条款 CALL-1/STATE-1。新增 C-native 冻结+重复快照反例先跑再修。

candidate02 三个 A/D 修复独立复验 `E/C-independent-AD-02.log`：9/9 exit0，包含 checkpoint concurrent drain、future search/exact reader 一致拒绝、elicitation preabort/接收方取消/真实 drain/late-answer；仅关闭对应反例，不授全域签收。B Cron clock 后在04独立1/1通过，见下表。

C-FPA01/02已按上述最小范围修复：成功stage才登记auditStaged，原accounting scope退出时补原attempt terminal，不改sent/billed判据；prepared由wrapper复制外壳，保枚举string/symbol能力与原request，不再改delegate对象。E独立反签 `C-review04-two.log` 实际2/2 exit0；此前错误pattern只执行1项的 `C-review04.log` 不作为两项签收。05 E再次执行 `C-review05-audit.log` 1/1 exit0，只复签audit项，prepared仍引用04两项结果及05对应源码未变，不能写05两项均重跑。

## R2/R4 已执行证据与缺口

所有下列日志/同名前缀 `-exit.json` 位于上述 E 工件根。首红不覆盖、不删。复制批次：02 约02:40 UTC首次复制 C-native/C-cold/C-cold-worker/C-existing 四文件；02追加两独立反例约02:45；03 约02:49复制 native/cold/worker；04 约02:54复制扩展 native，02:55修正只读raw store非授权边界的fixture，公开query actor负例保持。确切命令起止时点见 exit JSON。没有复制或改写他组测试。

| 证据ID / candidate | 命令目标和实际断言 | 结果 / 使用边界 |
| --- | --- | --- |
| C-native-02 / 01默认错误 | 首次 runner 未设 E_CANDIDATE，文件未找到 | exit1，运行配置错误，不是产品反例；随后显式02 |
| C-native-02-corrected / 02 | 新 native6+childcold1 | 6PASS/1FAIL exit1；冷fixture原假定usage但Router会估价，改为无usage来验unknown，不改生产 |
| C-cold-02-fixture-corrected / 02 | 两独立子进程、2真实POST、原settlement exactly2、重复record不加写、五身份错operation unknown、stats durable分页/old cursor拒、read无send/字节不变 | 1/1 exit0；含原Router/adapter/observer/Transcript/source/query，非私有fact数组 |
| C-existing-02 / 02 | 22具名原测试文件，全部从candidate src导入 | 235项226PASS/9FAIL exit1，逐项见下文；不能写全绿 |
| C-R4-first-red-02 / 02 | 新native两精确反例：stage取消无terminal、frozen/reused prepared | 0PASS/2FAIL exit1，产品反例保留 |
| C-native-03 / 03 | 四actual native adapter/Google真实SDK访问localhost HTTP：POST1、canonical input不变、内容与usage5、cost unknown；已送断连1POST/1callback不retry；preabort0；local budget并发无变更；两修复与跨child cold | 9/9 exit0，C-FPA01/02修复后；不替真实外部provider |
| C-R4-related-03 / 03 | transport-retry、stream-lifecycle、transport-accounting、A-model-settlement、native-usage-bridge五相关文件 | 91项90PASS/1FAIL exit1；唯一旧OpenAI terminal0断言与本次正确terminal1相反，新独立反例已验；A原复用prepared红已转PASS |
| C-budget-multisource-04 / 04 | 原provider-count真HTTP exact/cache/503→显式local fallback；两个原producer共享sink | 1PASS/1FAIL exit1，provider-count已PASS；失败为错误用raw store.query当actor授权API |
| C-multisource-04-corrected / 04 | ContextStore+RouterUsageObserver同store，经createEntityQuery校验外actor记录拒绝/foreign session拒绝，重复query无新stats/context事实 | 1/1 exit0；raw store只记录，授权属于公开query，未改生产 |
| C-budget-source-04 / 04 | token-accounting-runtime原8case：provider/local/calibration/additive/cache/cache usage | 8/8 exit0，来源声明和预算策略 |
| C-host-negotiation-04 / 04 | default factory精确name-pattern：preparation identity、advertised budget/invalid response/optional absence | 4/4 exit0，当前host Port能力，不宣旧sidecar全profile |
| C-independent-AD-02 / 02 | A-contract4+D-state5 | 9/9 exit0；对应A-FPA01/02、D-FPA01 |
| C-independent-BDE-03 / 03 | Bclock、D原deadline、Webhook drain | 2PASS/1FAIL exit1，D/E真实反例PASS；Bhelper硬编码02，非产品失败 |
| C-independent-B-clock-04 / 04 | Bhelper原writer修后，bound business clock 2030 runTaskNow | 1/1 exit0，B-FPA01独立闭合 |
| C-independent-A-io-04 / 04 | search/catalog/title/global ENOTDIR拒绝、ENOENT允许空 | 2/2 exit0，A-FPA03独立闭合 |
| C-independent-D-body-04 / 04 | POST partial body超时不重发、preabort0 | 1/1 exit0；D原deadline在03独立已PASS |
| C-four-streams-05 / 05 | 四actual adapter/Google原SDK通过localhost SSE，各normal及consumer-cancel：每次POST1/attempt1/callback1，正常message_end，取消原body关闭 | 4/4 exit0；共8POST均localhost，不证明各protocol所有故障排列 |
| C-settlement-failures-05 / 05 | 模型效果POST1后，原settlement写前失败query unknown/持久0；原writer写后subscriber ack-loss query settled/持久1；两者reopen后查询结果不变/字节不变/零重发 | 2/2 exit0；CX3 STATE-2精确关闭，非凭in-memory快照判提交 |
| C-independent-D-installed-05 / 05 | built原projectMcpSpec从nested installed ancestor解析Playwright并实际CLI --help、原FunASR installer | 1/1 exit0；仅包外resolver反例，不替全部installed ACP |
| C-independent-A-admission-05 / 05 | A17缺Fs/blob拒绝、A18主失败和cleanup独立、A19真实owned handle释放失败保持dispose_failed/owned1/同Promise/拒接 | 3/3 exit0，对应A-FPA04/05；不授全部factory字段PASS |
| C-independent-A-structural-05 / 05 | A20真实structural Fs/blob原snapshot/restore | 1/1 exit0；与缺Port拒绝为不同分支 |
| C-latest-types-05 / 05 | C-native/cold/worker闭包strict focused noEmit | exit0；随后新增health需在下一候选重验类型 |
| C-health-consumer-05 / 05 | 三候选actual Gateway Router health | exit1，fixture少算最后候选也调用shouldSkip（虽不跳过）；实际发送顺序正确，不是生产反例 |
| C-health-consumer-05-fixture-corrected / 05 | 原registry→Router→注入原health Port，401明确拒绝后跳过中间候选、最终执行；两project generation，各原身份/输入不变/释放一次 | 1/1 exit0；替代旧单fallback不可能触发中间skip的fixture，不改旧测试 |
| C-native-complete-05 / 05 | 当前C-native与C-cold聚合，含四complete/四stream、unknown/preabort、budget/counter/multisource、两R4、两settlement故障、实际Gatewayhealth与cold双进程 | 18/18 exit0；这些测试不是176义务格的通过分母 |
| C-health-types-05 / 05 | 新增health后的C-native/cold/worker闭包strict focused noEmit | exit0；更新此前types记录的时点边界 |
| C-native-world-05 / 05 | 四项actual native world替代原fake world缺Port覆盖 | 2PASS/2FAIL exit1；finally未断言预期清理失败遮蔽主断言；原日志保留 |
| C-native-world-05-fixture-corrected / 05 | 修finally后，两清理场景继续红 | 2PASS/2FAIL exit1；fixture错误注入borrowed state再期待宿主清空；源码明确ownsSharedSessionState仅清owned，非生产bug |
| C-native-world-05-owner-corrected / 05 | 原createNodeExecutionWorldBundle+原ProjectRuntimeRegistry owned state：失败装配回滚释放第二world；Router清理失败仍释放model/world；world清理失败仍清owned Router状态；sandboxMode实际选择 | 4/4 exit0；释放原失败再次从local.dispose返回，borrowed state不得被宿主清除，原测试不改 |
| C-independent-E-SOP-read-05 / 05+consumer05 | 原Python SOP runtime→原Gateway→installed SDK→原同sink query/重复request不重发；原GatewayWS+installed transport closed admission0、timeout/close后晚resolve隔离/receiver真正drain | 2/2 exit0；read接收端是门控Gateway fixture，证明公共transport profile，非A磁盘IO强取消 |
| C-independent-AB-fixes-06 / 06 | A09/12/21 good/ENOENT/损坏mixed/duplicate，A22/23legacy/23broken/24原recovery多PID/原scope+transaction/gap/失败unknown；B16真实crash双进程和三原store invalidJSON/future6例 | 9/9 exit0；精确关闭A-FPA06/07、B-FPA02/03，不授全域 |
| C-independent-A-consumer-06 / 06 | A-R3-04合法session与corrupt并存，实际CLI/AlwaysOn/Web传播错误且读取不写 | 1/1 exit0；不把helper过滤与corruption合并 |
| C-independent-D-Gateway-06 / 06 | real createLocalGateway→Loop→write_file/localHTTP1/MCPstdio/LSPstdio→原同sink→GatewayWS→sourceSDK四sources，scope与重复读无效果，LSP原PID ESRCH | 1/1 exit0；实际组合，不是installedSDK证明 |
| C-native-final-06 / 06 | 当前C-native+C-cold全部原断言，含native world四项 | 22/22 exit0，含真实localhost HTTP及双进程cold；不含外部live |
| C-types-final-06 / 06 | 新world finally直接传local.dispose的void或Promise类型 | exit2，仅test类型；包装async后C-types-final-06-corrected strict noEmit exit0，生产未改 |
| C-parent-child-06 / 06 | 原native model/实际Gateway parent→child→parent，原provider fetch注入Response/零网络，3attempt父2子1、原writer/collectoridentity一致、child report不重复billing | 1/1 exit0；真实默认stdio子agent，非真实外部provider或累计预算验收 |
| C-aux-judge-native-06 / 06 | 原bundle auxiliary与judge→native adapter/原collector/各原writer→cold storage query/foreignunknown；每两scope2sends | 2/2 exit0；fetch注入确定性wire response，不替title/summary全部实际入口 |
| C-title-composition-06 / 06 | 原title drain完整文件+实际bundle bound title project-root main/subagent/legacy映射；非合作receiver/原body cleanup失败/metadata写失败，selected plain model settle后消费 | 12/12 exit0；部分native body用fetch注入，bound title identity用原bundle+门控Router，未声称installed title全链 |
| C-native-summary-title-06 / 06 | 新actual native title+summary首轮 | exit1，fixture缺原RuntimeObservation delivery consumer被正确拒绝；测试失败后server未自动关，已终止该测试PID并补t.after，原首红保留 |
| C-native-summary-title-06-consumer-corrected / 06 | 实际native title+原CompactionEngine summary→原session binding/Router→localhost HTTP2→原writer settlement2，各原operation/独立invocation/attempt1，原collector2，summary原delivery1；storage reopen原query相同、零重发 | 1/1 exit0，补真实summary模型发生链；不是installed SDK调用入口，也不是跨独立进程（独立process由C-cold另验） |
| C-summary-title-types-06 / 06 | 最新title/summary新增后C-native/cold/worker闭包 | strict focused noEmit exit0 |
| C-independent-A-sidecar-06 / 06 built | 当前官方stdio child+原default factory：AS05正常/append后ack-loss，单model fixture stream/单persist_message/单原append/receipt与原durable query/不重发；AS06取消blocked host pull→Handle drain→新scope新PID/绑定 | 3/3 exit0；model是确定性Port，非native HTTP或旧sidecar；只签这三个方法场景 |
| C-independent-B-final-07 / 07 | B16原两control并发同cycle单effect、真实store效果后kill重启不重发、三原store格式拒绝 | 3/3 exit0；B-FPA04/02/03精确反例独立签，不升全域 |
| C-independent-B-lock-release-07 / 07 | B16 native apply success/failed/unknown/truncated/disconnect原status；五场景原discovery lock释放、unknown二次apply不派发、observer失败不覆盖业务 | 5/5 exit0；原DiscoveryFire acquire→重读原cycle→原effect→finally释放已实读 |
| C-types-final-07 / 07 | 当前C-native（含summary/title）/cold/worker闭包 | strict focused noEmit exit0 |
| C-independent-B-stdio-07 / 07 built | 当前default stdio persist_message正常/ackloss与cancel等待原tool/receipt/result drain | 3/3 exit0；确定性model Port，无native外部provider |
| C-independent-D-cold-lsp-07 / 07 | 双PID原question/permission transcript→原source授权query，原IDs/call/turn/receipt/分页、foreign拒绝/bytes不变、coldliveunavailable；四LSP真实wire/params/results，normal5与stall/malformed各1PID均ESRCH | 2/2 exit0；各指定方法/profile，非D195整体签收 |
| C-independent-A-observation-cache-06 / 06 | A25原format/writer/definition/cache事实经同authorized source保原eventId；secondary sink抛错不改业务并报incomplete/downstream_failed；A26四PID真实checkpoint+tail和mismatched anchor重建，原transcript字节不变 | 2/2 actual0；25/26仅复制06，07只DiscoveryFire变化且不在此闭包，不伪称07实际执行 |
| C-independent-AB-bounded-07 / 07 built | A AS05正常/ackloss后不同host进程+新built child只hello/capabilities，不再execute/model/persist；B Goal六actions/Todo四mutations写前拒绝不改原projection、后续原queue成功/只读不写 | 3/3 actual0；原terminal恢复与unknown保持分别验证，不授所有sidecar方法或Goal全部格式PASS |
| C-independent-E-installed-07 / 07+consumer07 | 原Gateway/native localhost model+Tool/stdio child、原replacement恢复、原Python SOP、read transport五公开组合；同installed SDK查原sink/settlement，原两PID冷读不重发及scope/reasons | 5/5 actual0；独立重跑E最终五项，不继承其日志，不含官方ACP/A2A（E自跑1/1）或全部sidecar host方法 |
| C-independent-B-SOP-failures-07 / 07 | B14真实原Python Runtime/SQLite+原Host：submit已commit后丢响应，以相同原body/requestId/lease重传，无第二leaf/claim；dispose取消原executor且等gate排空，再确认原result_unknown，共享重复dispose | 2/2 actual0；仅两个不同确认点，不把执行次数1误称全局exactly-once |
| C-independent-B-hook-wrapper-07 / 07 | 原Lifecycle wrapper→真HookRuntime/CallbackExecutor/AsyncRegistry；complete→collect→remove、cancel后late false、subscription dispose后无新事件、dispose等pending并同Promise/拒新dispatch | 1/1 actual0；仅此wrapper七方法，不替五种executor全认证 |

旧235项九红分类：1 audit stage取消 terminal缺失=C-FPA01已修；1同prepared redefine=C-FPA02已修；1 old duplicate_provider错误码期待但现manifest创建前reject且全部返回对象释放（E-phase1-model-assembly有等价断言已PASS）；4 fake world缺fs.readFile被当前生产guard拒绝（不代表泄漏，真实world交D/E）；1 provider-health fixture用显式request，原fallback.plan(explicit)无fallback，不能期待shouldSkip；1 host capability跨port错误文案 `/not bound/` vs当前 `does not match its original host capability`，拒绝行为正确。保全部原红，未弱化旧测试。03相关唯一残红源码位置 `tests/model/streaming/C-phase1-stream-lifecycle.spec.ts:423` 显式注释OpenAI terminal0，本次新反例改正其要求；不再重复全套。

### 方法/义务证据映射（子义务最差状态，不聚合冒全域PASS）

| 边界/方法与实现 | 已验义务、断言来源 | 仍缺证的适用部分 |
| --- | --- | --- |
| C01 native / borrowed modelFactory / providerFactory stage/dispose | MAN1/2、LIFE1/2/3、UNI01/03/04/07：原model-assembly实际三branch metadata/创建前冲突/无能力、rollback逆序/cleanup聚合、精确lease drain、借用不dispose，02已执行PASS；08 installed六组合C独立6/6，最终source/build/install直接对应 | 任意外部factory内部在认证范围外，不因该限制制造泛M |
| C02 registry register/acquire/stream/complete/replace/unregister/dispose、metadata | 原model-provider-runtime-lifecycle有效fixture与assembly lease；generation新旧绑定/stop/drain/abort-before-iteration/return、usage modes、metadata；05实际Gateway三候选health消费/两代释放；05原native world四项替代缺Port旧fixture，06再次聚合及strict类型通过 | 这些断言不认证任意provider内部或全部装配故障排列 |
| C03 complete/stream四protocol | CALL1/2、STATE1/2、REQUEST1、UNI05：C-native03四真实wire/SDK；05四protocol streaming normal/cancel关闭实际HTTPbody；per-send retry仅proven unsent/未知禁重发；request-body/provider-transform02精确canonical/body/order/ID，缺media/GoogleSDKwire显式reason | 真实外部provider E-X07；四protocol所有故障排列未全验，强制精确持久重建profile未声明，不能宣全请求可重建 |
| C04 decide/execute/judge、C05 prepare/stream/settle/materialize/query | 原judge-owner/lifecycle/native-usage/accounting tests02及03related；06父子真实Gateway3attempt不重计、bundle原aux/judge2scope native accounting/cold、12项title composition；新增真实title+CompactionEngine summary本地HTTP2/原settlement2/cold query；07 installed main/child/SOP同五组合C独立通过 | 已选入口共用原invoker finalizer/settlement，通用取消/故障证据按同路径复用；精确请求持久重建缺口按不可重建profile保留，不要求无限入口故障叉积 |
| C06 record/query及A原writer | C-cold跨真实2process/2POST/重复record exactly2/五字段身份unknown/字节不变；A-settlement03含冲突/非有限/duplicate attempts/replacement保留；05效果后写前失败/写后ack-loss/reopen不变；06父子/aux/judge/title+summary实际原settlement各精确映射；08核心23项与installed6组合再次实际通过 | 相同原record路径故障可复用，不以每调用方全故障叉积保持泛M；不把settled当delivery drained |
| C07 observeRequest/dispose/read/source/query | 原model-entity-producer/model-stats-source02 PASS：missing identity gap/sink与stats失败隔离、dispose flush、505超cache、malformed/wrongproject/actor/cursor/retention；cold真实process；04两原source同sink公共query；08 installedSDK及独立cold同源C独立通过；CLI三selectors具名独验 | CLI trace原TraceStore/invocation与ModelStats分别登记；stats不完整/operation mapping不可用是已验诚实缺口，不是完整历史PASS |
| C08三预算query/TokenAccountingRuntime | C-native03本地并发无变更、04真实counter exact/cache/failure source、原8case与host4case；subagent-budget02 PASS开关/profile/超预算；08核心实际重验 | 已选host subagent profile共用原预算路径；纯只读本地query无取消接收方，不强造signal或无限profile叉积 |

最终08方法表收口：C01的root/source对应已由08 direct parity及installed6/6关闭；C03有限四protocol complete/stream正常+取消、共用transport未知/前置取消、provider count与retry原路径已验，不要求四protocol全部故障叉积。外部live保留单行缺证，任意外部provider内部不在认证范围。C07实际CLI只有trace query，其原TraceStore/invocation来源与stats来源分别登记，CLI08三selectors同源/无写已独签，不再挂“每个CLI命令”泛M。C08实际三query+host能力协商/缺失拒绝/预算开关与边界、provider-count/cache/fallback来源均有具名证据，纯只读本地方法无取消接收方不强造signal；跨B预算消费者按已声明subagent profile复用，不以“所有profile”保持泛M。精确持久请求内容未声明必需，缺口诚实返回不可重建不等于支持完整重建。

### 候选等价与当前边界

最新增补：当前已实际执行08；实读candidate-08-version.json唯一生产变化为ToolRegistry.ts，candidate08-build-exit.json actual0。C-independent-D-clone-08实际4/4（clone+实际MCP消费、原MCP反向teardown、bound LSP、cleanup聚合），R4-D04精确独签；C-independent-B-hook-wrapper-08最小1/1。最终08 installed/source对应已关闭，见文末最终时点。下面07段仅保留其真实运行时点，不把07历史绿灯冒充08实际执行。

历史07执行时点（`full-protocol-20261022-E-candidate-07`）：实读06→07仅DiscoveryFire一生产文件。07独立B并发/crash/format3项、原status/锁释放5项、B currentstdio3项、D cold/LSP2项及C当时strict类型均通过。06 C22聚合+后加title/summary单项、A修复/consumer/sidecar、D Gateway不经过AlwaysOn apply，源/依赖/断言相同可精确复用；没有“07 C23聚合日志”，不伪造总数。E candidate07-build-exit.json实际0；该时点installed最终绑定尚未收取，后来08实际运行及对应另列。05→06八生产文件为A replacement原Port/Node实现/DataPlane/SessionList四项，B DiscoveryFire及三store四项，相关反例均06/07真跑。03→04与04→05变化各有对应重验。02→03 model/accounting/network改变已03重验91+native/cold；02manifest/registry纯lease/generation/metadata部分按精确依赖复用。Linux built含变化时须E重emit/D真跑，不口头排除。

### A-G01..05独立合同裁定与最小交接

已实读原Port及实现并发送A/E/协调方。权威均为 `module-entity-contract.zh.md`，不修改合同或增设wire。

| 缺口 | 合同适用性与原方法 | 最小验收/owner |
| --- | --- | --- |
| A-G01 catalog完整性 | communication query快照或明确不完整、entity-query及UNI06、类型段错误不空成功；SessionList三list遇corrupt/mixed/duplicate info=null后普通[]是生产缺陷 | A-FPA06原三caller显式throw，不强制schema；valid+corrupt/onlycorrupt不空成功，ENOENT及合法空允许，legacy good可读，字节不变，E实际consumer传播 |
| A-G02 replacement恢复身份 | UNI02/05/06及统一实体接入卡要求原recover事实的真实transaction/session因果；aggregate不是pertransaction证据。合同允许memory/process_local/incomplete/unavailable，并未要求新增durableledger或typed public恢复API | A原recover可选outcomes仅取可靠原journal，DataPlane映射原RuntimeObservation共享sink；两事务原ID/结果，坏journal gap不造ID，重复恢复无二次效果。冷历史无source须诚实unavailable/incomplete；E唯一公共query writer |
| A-G03 async取消 | communication要求声明取消接收方，生命周期原deadline不重置/超时不证明停止。Port缺signal本身不充分证明必须新增取消API；当前SDK catalog/search/read无signal/deadline承诺 | E实际public pending read→SDK close→late resolve不成功/不污染新连接；不能宣IO已停。若声明receiver cancellation则验同signal/剩余预算；A仅按已声明profile扩可选参数，不以timer race代替停止 |
| A-G04实体字段 | 统一接入卡未接sink标tracking=incomplete；通用字段仅实际存在才携带，revision或状态转换，不伪造run/attempt | 先逐方法owner/source/创建失效释放；声明producer实际两source→同sink→授权query、失败隔离、只读不写。仅证据缺失不自动生产bug，不为内部cache强造持久实体 |
| A-G05生命周期/兼容 | authority-replacement/CONF要求实际native+当前已支持sidecar分验接纳/断连/卸载drain/替换新scope旧generation/重复dispose；当前wire拟可选manifest/lifecycle不强制旧peer支持 | A/B/E精确复用已过子义务，当前sidecar真实persist_message单writer、ack-loss原receipt/不重发、取消原owner drain、替换未来binding最小路径。旧sidecar/Windows/F1用户暂缓单列deferred，任意外部structural实现内部不认证 |

D方法级适用性补裁定：四个已声明LspOperation（definition/references/implementation/hover）都要真实method/wire正例，不能两种替四种，后两种D补各一条即可，不要求故障笛卡尔积。纯同步InteractionPolicy/Deadline没有peer/wire，不强造协议版本；真实profile resolver的非法枚举/预算与consumer仍适用。raw networkFetch可按Response handoff声明headers阶段完成/body归caller；Json helper承诺整body原deadline。KM如仅支持v1，无历史格式承诺时未知old/future明确拒绝、bytes不变/重开supported1即可，不强造迁移；若已发布旧格式/兼容承诺则迁移及失败不半发布仍必需。memory tool.execution等冷读可如实unavailable/incomplete，不强制新增durableledger；A question/permission原有durable事实应沿原SessionEntitySource冷读，不另建库。

### R5 有限方法分母与新增独立裁定

方法分母固定为实际公开方法、已选支持实现和适用子义务。相同原enqueueWrite/SessionRuntime/persistence、validator、drain路径可复用原实现的写前失败、ackloss、释放失败证据；各方法仍单验其特有payload映射、必需字段、合法转换和不同wire dispatcher。无需无限payload与全部故障的笛卡尔积；任意注入实现内部不是认证范围，selected memory/JSONL与当前官方sidecar实际边不能因此排除。缺证须给出一个具体可执行剩余断言或声明范围，不能以“所有变体”永久保持泛M。

G04有界独签：原规范通用字段允许revision或领域状态转换；projection definition版本/source水位/cache版本由原cache owner登记并用于失效，不强制全部私有anchor/version成为public entity DTO。A25/26独立通过原type/id/action/phase/scope/producerSequence、同eventId query、sink隔离与真实冷重建；未发现原身份被丢弃，不据未公开私有字段启动R4。动态register/unregister及driver释放若声明支持，应沿原Registry事件验证，不补造公共durable cache ledger。公开memory历史不承诺cold complete。

B R5复核已对照实际Loop、ContextRuntime、SubagentProviderRegistry、BackgroundSubagentRuntime、WorkflowRun入口：17边界148适用/22 N/A仍仅主题索引，有据N/A未发现新增整体豁免。SubagentRegistry实际方法名为subscribeLifecycle，返回registration.stop/whenDrained/dispose及subscription.dispose须纳入原lease方法表。E installed07-B-producers原断言已读：context与host.unit.invocation两真B来源同runtime-live sink经同installed SDK授权query，重复records相同、foreign隔离及cold gap；闭合该最小BX13，不推至每producer全部行为。

CLI实际范围已查pilotdeck.ts/sdkCli.ts/traceCli.ts：没有entities/stats/usage子命令。C相关公开读入口仅`pilotdeck trace query --session S (--turn T | --model-call CALL | --message MSG) [--workspace W] [--format text|json]`，调用原queryRuntimeTrace与原trace/invocation storage；它不查询ModelStatsEntitySource。既有E-observation-review的runTraceCli参数/两格式断言可定向复验；真实相同seed经helper和CLI返回相同records/reasons且零写的最小闭环交E补，不新增命令。SDK stats来源与CLI trace来源分别登记。

E最终07已实读installed07-final5/5 actual0、installed07-protocols1/1 actual0及consumer07实际安装0；C独立同五组合C-independent-E-installed-07已5/5 actual0，CX7上述实际entry/installed最小闭环关闭。Web07报告passed/exit0与focused六新测试strict0仅对应原范围。root07与transport07仍有红由E诊断，不能整体签E。

D新增R4已精确关闭：07 ToolRegistry.clone遍历list()遗漏hidden deferred definition/alias，随后复制hidden set不能恢复定义。D原writer仅改listAll，08只此生产路径；C已实际独验clone及SessionMcpRuntimeBundle消费，4/4 actual0，不是SessionToolCompositionBundle直接clone。原MCP文件只有一主test，不按子断言凑七项。07不作最终全通过，08最终对应已由文末parity关闭。

E先前通报的疑似SDK skills.list缺陷已撤销：原列表已有items且默认limit10，fixture缺scope/query；第二处把事件名skill.operation误作entity type，真实类型为skill。只修测试，未改SDK/SkillManager生产，不登记E R4；08仍唯一ToolRegistry生产变化。首红由E保留，consumer08技能八方法已在C独立installed6/6中实际复验。

A当前sidecar压缩最小独验：C-independent-A-sidecar-compact-07 actual3/3。实际built CLI/default child的commit_compaction经原TurnRunner保存一次完整boundary snapshot并返回原receipt，save先于model；原append后ack-loss保unknown/零model/零completed/不重发而durable仍1；显式删可选capability后legacy persist_compaction沿原writer相同snapshot但不冒typed receipt。共享原writer故障可复用，不由此授所有wire方法。

### 08 最终本组运行与具体待收项

当前实际候选为08。`C-native-final-08.log`实际23/23、`C-types-final-08.log`strict noEmit actual0、`C-independent-E-installed-08.log`实际6/6，均有独立-exit.json。23项包含最新title/summary，本次确实在08完整执行；六安装组合为native main/child、replacement、真实Python SOP、read transport和技能八方法，consumer08实际包外安装。上述旧installed pending在此关闭，SDK技能无生产缺陷且已实际consumer08复验。`C-independent-D-clone-08.log`4/4与`C-independent-B-hook-wrapper-08.log`1/1同为实际08；不拼07日志冒08总数。

`C-independent-A-bundle-07.log`最小AP27/28实际2/2：原RuntimeBundle/ToolRegistry的owned Context/subagent释放一次、borrowed scope保留；继承parent配置的child重绑定到child原recorder，context/model/permission原scope保留，parent不承受child事实。不是任意注入实现内部认证。

`C-independent-E-trace-steer-08.log`实际3/3 actual0：installed consumer08真实CLI无source loader，三selector与原helper返回完整JSON/records/providerLogs/reasons相同，foreign unavailable、非法selector exit1、text保不可重建原因，原文件不写；实时persist_steer正常保存1/apply1/claim1/无discard，ackloss保存1/stream1/无apply或completed，均原receipt原writer。CX7 CLI最小同源义务和A/E特殊Steer host写回关闭。

已实读`final08-parity.json`首版：production source2891、installed dist/src3301、SDK57、bundledSDK57、prepared3629全部differences=[]；原build/sdk/prepare/两pack/install六命令actual0。registered acceptance66中A-composition/A-sidecar/D-evidence三个测试文件仍有时点差异，E请原owner同步后重出，不称全测试parity已通过。E08官方ACP/A2A首跑因缺E_OFFICIAL_TOOLS_ROOT在peer启动前actual1，已向E要求实际修正环境重跑，07pass不能假充08结果。

最新实读官方protocol修正环境后的installed08-protocols-env-corrected.log 1/1 actual0，原首红保留；web-km08-final actual0/report passed。final08-parity第二版A两个测试已同步，仅D-evidence.mjs方法索引生成脚本晚更新待原owner同步；production/build/installed均仍零差异。`C-independent-A-bundle-compact-08.log`具名五项实际5/5，AP27/28及AS07三分支不再只依07复用。

该时点待收为最终D测试索引对应与各组有限方法ledger同步，现已分别在下文更新。尚未给176索引格整体PASS，不再要求无限方法故障叉积。强制精确持久请求重建未声明，内容不足按已验不可重建profile处理。无真实provider新增请求，原feature-completion/E.md只证明15POST/费用unknown，100元剩余额无法保证，**C域仅live行缺证**。其他域外部平台及环境缺证分别保留。无commit/push/deploy/shared install/lock/dist写。

新增E05有界独验：`C-independent-E-hook-selected-08.log`1/1 actual0，原HookRuntime command真实shell stdin、localhost HTTP精确body/header、callback各一次；prompt/agent当前默认无executor，明确non_blocking_error而非假执行。原共享sink10records/5operation/2failed、重复query无新effects、foreign拒绝；与B原wrapper七方法分别签，不宣支持未配置原生LLM hook。A AX3实际installed fork不在六组合中，已交E最小补真实公开入口后独签；A本地fork源cut/新身份/cold evidence不能代installed endpoint。

B具名最后方法独验：`C-independent-B-final-methods-08.log`实际2/2 actual0，Workflow真实pause→public resume执行一次/原run_resumed1/completed1；三类坏JSONL（JSON/type/sequence）拒绝且原bytes不变，恢复原completed文件后resume零execute。原SubagentRegistry重复subscription.dispose后replace/unregister/register/dispose零新events且原三owner释放；原LoopPlugin unit unsubscribe后dispatch/finish零events。只关闭这两个有限断言组，不授全B主题索引PASS。

AX3公开fork已最小独签：`C-independent-E-fork-08.log`1/1 actual0，consumer08 installed SDK实际sessions.fork/queryForkOperation沿原native source cut创建新session、排除future、目标独立写且原source bytes不变；原operation completed/result身份一致、foreign session not_found、Gateway重开后同query及源目标均不写。此案是同PID Gateway重开，真实不同PID冷事实由A AN03另外证明，不能混写成同案跨PID。关闭此前六安装组合未含fork的具体缺口，不据此声明所有fork故障矩阵通过。

A原Handle有界方法独验：`C-independent-A-queue-08.log`AP29实际1/1 actual0，maintenance reservation阻direct submit，followup FIFO、第二项discard经原durable记录，首项running gate阻whenIdle早返，maintenance收到原abort reason，close后拒绝新followup。host-turn inventory/subscribe/unsubscribe/queued cancel的B64具名证据与AgentSession/TurnRunner04→08 direct source等价由A登记，不重复全套。

### R5 最终有限复核与交接状态

最终parity实读时点为2026-10-22 03:55:13Z：`final08-source-installed-parity.log`及其`-exit.json` actual0；production source2891、rootConfiguration4、packageBuild3301、SDK57、bundledSDK57、prepared3629、acceptance68全部differences=[]，原build/sdk/prepare/两pack/offline install六命令actual0。03:52:59版本曾有晚增B-state一个测试差异，保留其时点，不能将更早零差异代替最终结果。测试新增不倒算到历史命令的分母。

| 新增08独立命令 | actual结果与有限断言 |
| --- | --- |
| C-independent-A-writer-payload-08 | 1/1 actual0；AC30 memory/JSONL原八entry、recordEntry原envelope、metadata null清除、subagent preview截断/usage、同session.entry原ID/scope、child路径/seq独立且parent不写 |
| C-independent-B-cleanup-validation-08 | 2/2 actual0；LoopPlugin observe/finish错误隔离、逆序cleanup各一次；Registry一个dispose失败仍释放其他owner并AggregateError；Goal空objective/非法rounds/duplicate无写，Todo空turn拒绝/9→10提醒/merge保content并reset |
| C-independent-B-task-loop-methods-08 | 2/2 actual0；Task原DetachedShellPort fixture的killForAgent只终止own、unsubscribe零event、三坏snapshot拒绝且bytes不变（非OS证明）；实际Loop两run退订后零events，TurnRunner借用seed参数/结果与snapshot/缺能力明确拒绝 |
| C-independent-E-hook-typed-08 | 1/1 actual0；typed input使用原hookEventName，原shell/HTTP/callback与默认未配置prompt/agent五分支、HTTP完整body/header、共享query原断言通过。替代旧extra event字段fixture版本 |

A最终G04/G05、distinctive writer payload/source map、16边界有限账本已实读。336潜在格/310适用/26 N/A保持主题索引；AC30独签关闭最后A-local可执行差异。任意provider内部、private anchor强制public、未声明物理取消不是新增M。当前官方sidecar仍适用，不能借旧peer暂缓排除；07空registry精确复用与08实际Gateway/clone消费者分开。A本域有限R5认可，不将其跨B请求/恢复边授全或判全310格PASS。

D最终13 methodLedger、16跨边、195族索引与原writer R4闭环已实读，未发现新增遗漏或误映射；有限R5认可。source-profile-mapped与独立PASS分开；真实cgroup quota环境M、真实diskfull未注入边界保留。HTTP/SSE、Linux Gateway/nsjail与四wire LSP、cold durable source有具名证据，不以macOS或fixture代替真实资源后置。

E最终有限ledger、CLI source/method表、Final08已实读，有限R5认可。G-E01依原合同339：必要内容缺失返回不可重建及原因，未选强制持久重建profile，因此不另造必需功能M；实际请求变换仍按原B/C/D/E断言分别核。G-E03原`E-phase2-entity-query.spec.ts:150`的legacy entities_query能力发前拒绝零request及未知response completeness枚举拒绝，在final05-regression TAP12实际通过；entities源/emit/installed08直接对应可复用这两个guard，不冒称真实installed旧Gateway wire执行，也不混同assembly validator。E17外部渠道缺账号/发送授权、C真实provider缺明确费用余量仍是适用缺证。

B上述有限方法与原反例均已独签；当前仍收SOP v3/v4控制的特殊transition/lease与AlwaysOn真实rerun等精确原证据映射。共享已有failure路径可复用，不要求无限叉积；不同dispatcher或真实effect不可由stub fire代签。因此总体R5仍进行中，不据A/D/E有限收口将本goal或全项目标complete。

B SOP最后有限补证：`C-independent-B-sop-composite-08.log`1/1 actual0、零skip。原portable-sop-runtime综合body完整移入已登记B-sop，仅三处不完整registry补真实ToolRegistry并将单案timeout调至30s；原真实uvicorn/HTTP、native三capability成功/缺失/失败、子flow model、host_conformance各项及wait/scoped/approval-receipt恢复断言实际执行。原`B/sop-methods-08-first.log`27/28 actual1保留，不能将后来的单案绿写成原28/28。

`C-independent-B-sop-controls-08.log`原Python unittest三案actual0：lease过期无自动重放、错token/foreign scope拒绝与late原结果；nested cancel保持running直至原call完成/重复cancel及retry request幂等；TestClient重建同SQLite后审批权限/resume重复/events last-event-id。该TestClient重建是同PID原app重开，真实两PID沿原BP另证，不混写。SOP这四具名补证已独签，待B最终逐方法归并与AlwaysOn实际rerun有限案。

E后继`final08-source-installed-parity-late-A.log`actual0实读回执03:57:52.960Z保留了A晚同步测试后的全部零差异；随后B-sop新增综合body还需原owner同步和E新test-parity时点，不回写旧68文件时点。

E `test-parity08-late-sop.json`实读04:01:20.705Z，双向union68 registered tests differences=[]，原生产/build/install仍以上述独立日志为准。B SOP composite已同步；不将新body加入历史执行。

`C-independent-B-automation-methods-08.log`2/2 actual0：真实AlwaysOnRuntime→DiscoveryFire→native plan/cycle/state及既有workspace，经gated GatewayPort的execute receiver；abort返回后rerun仍pending，原receiver release unknown后close，原plan变result_unknown且再次rerun零派发。这里Gateway是Port fixture，不冒称实际Gateway/OS资源释放。Cron案为非法schedule拒绝不写、未运行delay task delete(stopRunning)只close一次/重复delete false；尚未run，不可据此关闭running task删除等待终态。typed recoverable:false只补测试必需字段，业务断言未变，不另重跑旧绿。原stopTask实现await abortTurn及fire.waitFor，running delete具体边界待B最小映射/补验。

活跃Cron最后补证`C-independent-B-cron-active-delete-08.log`1/1 actual0：真实Runtime/Scheduler/Fire/native store，runTaskNow创建once后tick，delete(stopRunning)在abort返回后仍pending且close0；原GatewayPort receiver release后原run stopped一条、close1、task不存在。once在settlement先自删，所以delete返回deleted:false但stoppedRunId仍等原run，重复delete false不再close。关闭上一段running delete精确缺口，仍非OS资源证明。

B03/04/07原证据映射已独立实读：`state-existing-04.log`TAP4/5证明explicit source identity/split/merge与invalid source拒绝不改revision/receipt，70/71证明opaque reorder保内容并诚实mapping unavailable、确定性normalization原ordered source groups。TAP82原Registry prepareContinuable换代仍保preparation lease直至返回；TAP87原manager已接管child，provider释放后仍能followup、manager最终只dispose一次。因此“followup全过程持provider lease”并非该实现承诺，不作为假M。TAP162/163原native memory取消/timeout等待late resolver并丢弃context，BQ immutable request另保已发快照；authority-memory521/535的flush/capture持久性仍是未提供能力/草案边界，不升为必需turn receipt。

B最终方法/BX/五M表的范围与证据诚实性已有限签收；`test-parity08-final-B-confirmed.json/.log/-exit.json`04:07:25.322Z actual0、双向union68文件differences=[]已实读。尚未完成的本地可执行义务为M-B14-1 TS SOP events/wait/resume/成功retry真实HTTP dispatcher、M-B14-2 Host failedpreflight/重复start、M-B15-X installed SDK Cron六control、M-B16-1 workspace部分准备失败、M-B16-X 实际Gateway rerun/abort接纳/结算及D world资源边。这五项不是外部环境条件；协调已派B/E、D必要接缝继续同goal。报告有限签收不替这些执行证据，保持active，不授全域PASS。新增测试后E刷新parity，若出现生产反例由原writer R4后新候选复验。

### 新有限批 B-FPA05 首红

08 `B/sop-next-methods-08-first.log`2PASS/1FAIL actual1：TS真实HTTP四dispatcher与failedpreflight两案PASS，重复Host.start漏排空FAIL。C另独立`C-independent-B-host-repeated-red-08.log`单案actual1，确证两次start接纳两条blocked claim后只释放第二条，dispose即早返、第一条仍pending；原首红完整保留。原Host.start每次覆盖this.loop，drain只等待最后loop，违反其已声明poll/active原工作排空边界，不是fixture或任意provider要求。

B原writer拟仅修SopExecutionHost共享原startup、一个poll与初始化中dispose等待/拒迟到activation；E需后继候选、最小反例及真实SOP消费者再验。08原C核心与其他未受影响具名绿只保其精确断言，不掩盖本红，不将goal或全协议标complete。

### 新有限批 workspace、installed Cron 与 AlwaysOn 首红

`C-independent-B-workspace-partial-08.log`1/1 actual0：真实Runtime/DiscoveryFire/native SnapshotCopyProvider及原cycle/state/report stores，原setActiveWorkCycleId已写后丢确认报result_unknown。原workspace字节/active cycle保留、state/history unknown、plan仍ready，未派execute/report，原workspace session close一次、runContext/override清空；不伪删已确认部分事实。

`C-independent-E-Cron-installed-08.log`1/1 actual0：consumer08实际SDK六controls经WS→原Automation/CronManager→实际Gateway/native HTTP；create/list/update保原identity/revision/CAS，runNow/stop/not_found及active stop/delete-stop/delete-continue三路径实际model共3POST/3连接关闭，原run分别stopped/stopped/aborted各一次，once自删与stoppedRunId/重复deletefalse按原结果映射。关闭M-B15-X具名跨边，非任意故障叉积。

`C-independent-E-AlwaysOn-abort-red-08.log`单案actual1，与E `automation08-first.log`1PASS/1FAIL的第二案相同：consumer08实际alwaysOn.rerunPlan/abort→原Runtime/DiscoveryFire→实际Gateway/native model SSE；abort:true后原HTTP连接/rerun不结束。finally用原实际`actual-rerun.execute`才正确取消并完成清理。原AlwaysOnRuntime.abortRun取父context.runId，而DiscoveryFire执行实际phase runId为`${runId}.execute`；该真实跨端门禁不可由早先gated Port绿代签。E登记E-FPA04并交B原writer，修复须对应workspace/execute/report/apply实际phase，进入后继候选；08不授最终PASS。C全部上述exec已退出，无运行中测试。

### 09 两原 writer 修复独验

`candidate-09-version.json`实读08→09仅`src/sop/execution/SopExecutionHost.ts`与`src/always-on/runtime/AlwaysOnRuntime.ts`。Host原startup覆盖preflight/health且只启动一个poll，drain先stop、等待原startup再原poll/leaf；失败start保原error、不自动再试，初始化中stop后不迟到poll。AlwaysOn仅原Runtime映射当前phase给Gateway，公共结果保父runId、Gateway精确guard不放宽。

`C-independent-B-SOP-next-09.log`4/4 actual0：TypeScript events/wait/resume/成功retry经真实Python HTTP各dispatcher；failedpreflight零request/effect且共享dispose；重复start共享同startup/只一claim、dispose等原pending claim；初始化中dispose等原preflight完成且零late请求/leaf。B-FPA05精确关闭，08独立首红不改。`C-independent-B-workspace-partial-09.log`1/1 actual0在后继Runtime再验原partial确认边。

`C-independent-E-AlwaysOn-source09-SDK08.log`1/1 actual0：未变consumer08 installed SDK→09原Runtime/DiscoveryFire/actualGateway/native HTTP，公共abort后原连接关闭/rerun结算、原model_invocation_settled一次/override清空，原E-FPA04 execute反例关闭。该案不称protocols09 installed执行；consumer09、09构建/安装直接对应、phase apply/其他mapping与D真实Linux资源边仍待具名工件，goal保持active。

### 09 phase 与实际安装生产消费

`C-independent-B-phase-abort-09.log`1/1 actual0（04:21:05.429Z）：原native cycle store与applyCycle实际控制流程中runContexts为空，activeControlRun派发`apply-run.apply`；abort向原gated GatewayPort精确发送该ID，public返回父`apply-run`，原apply结束后重复abort为false且零新dispatch。其余discovery/workspace/execution/report四个原context输入分别映射`.discovery/.workspace/.execute/.report`。这是原phase映射与apply控制证明，不宣称这四个phase均经过实际Gateway执行。

`C-independent-E-AlwaysOn-installed-production-09.log`1/1 actual0（04:21:15.698Z）：`E_F234_CONSUMER=consumer09`、`E_AUTOMATION_INSTALLED_PRODUCTION=1`，日志`installedProduction:true`。SDK从consumer09安装包导入，Gateway/AlwaysOnRuntime/native storage/SessionConfigOverrides/GatewayServer从该消费者`@pilotdeck/protocols/dist/src`导入；实际WS→原rerun/abort→实际Gateway/native model HTTP。原`actual-rerun.execute`连接关闭、rerun返回`aborted_streaming`、原model_invocation_settled仅一条、override清空且只一次POST。此案关闭E-FPA04实际安装生产消费反例，不复跑Cron或无关旧绿。

构建与安装结构化exit已实读：`candidate09-build-exit.json`、`protocol09-prepare-sdk-reused-exit.json`、`protocols09-pack-exit.json`、`consumer09-install-exit.json`均code0；SDK源未变，实际install复用08 SDK tarball，protocols使用09新包。首轮`protocol09-prepare`缺SDK dist的失败保留，后续复制原SDK57产物到新ready目录成功；不改称SDK09重新编译。最终source/emit/SDK57/prepare/install与晚增测试直接对应仍待E最后回执。

B原writer受Host改动影响回归`B/host-affected-09-first.log`已实读3/3：真实Python Host submit-ack-loss、cancel-drain与stop后原lateclaim；B回执actual0。`types-next-methods-09-first.log`为B-sop/B-existing strict noEmit空日志，B回执actual0，不冒称C执行。

| 有限义务 | 当前具名结论 |
| --- | --- |
| M-B14-1 TS SOP四dispatcher | C09 Host/SOP4案中的真实Python HTTP events/wait/resume/成功retry通过 |
| M-B14-2 Host启动/排空 | 08首红保留，09 C4/4精确关闭B-FPA05；B受影响3/3通过 |
| M-B15-X Cron installed六controls | C08 installed1/1实际WS/native Gateway/HTTP通过，09未变路径按对应复用 |
| M-B16-1 workspace部分准备失败 | C08与C09各1/1通过，保原partial事实及unknown |
| M-B16-X AlwaysOn实际Gateway/资源 | C09 source与consumer09 installed各1/1通过原取消反例；D09 Linux资源单案1/1 actual0/0skip，C实读原记录签收，详见最终R5 |

以上为有限证据进度，不是全原子义务通过率。08/09生产只差Host与AlwaysOnRuntime，C核心闭包未变的既有23/23与strict0仅按最终对应复用；最终R5归并等待D资源工件及E最终09对应，goal不提前complete。

### 09 最终对应及 Linux 首跑分类

E `final09-parity-complete.json/.log/-exit.json`已实读，04:26:03.980Z actual0：工作树→candidate source2891/rootConfiguration4、candidate emit→consumer09 installed生产3301、原08 SDK→09复用SDK57、09→installed SDK57与bundled SDK57、prepared→installed3629、双向registered acceptance tests70均differences=[]。build/prepare/pack/offlineinstall四结构化exit均code0。09新Host/AlwaysOn及晚增phase/installed/resource测试均纳入此时点，不把新增body回填历史执行。Linux独立emit及资源结果另列，不由本对应代签。

C完整读冻结`E-always-on-resources.spec.ts`：原AlwaysOn→仅记录并委派的GatewayPort→actualGateway→真实stdio/Tool/nsjail，按唯一workspace mount找原nsjail及递归sleep120，记录PID+starttime，公开abort/结算后逐一核原身份消失；独立B先进入bash等待，A验证完成后才release。原store/transcript receipts与shell效果分开，失败后的exact-phase fallback不能使公开断言变绿，未强制普通aborted为unknown。

D `always-on-resources09-first-result.json`及`-first.log`已实读：新remoteRoot`/tmp/pd-D-always09-20261022-xdNvPM`，actual1，缺`src/composition/knowledgeCoreOperations.mjs`导致import前ERR_MODULE_NOT_FOUND；body未进入，不能计OS通过或判原Runtime生产缺陷。首红保留，E补同09非TS assets闭包后由D新root执行唯一案。最终本地有限必需项仅此真实资源跨边回执，外部provider/账号/quota仍按各profile限制列明。

## 最终 R5：09 有界交付

D `always-on-resources09-result.json`及`always-on-resources09.log`已实读：2026-10-22T04:31:49.125Z实际exit0，1PASS/0FAIL/0skip，remoteRoot`/tmp/pd-D-always09-assets-20261022-D0FmOa`。同09独立Linux emit加同09原非TS/plugin/UI资产，未混08产物。执行者为D；C独立读冻结测试、实际日志、`always-on-resources09-evidence/always-on-resources.json`和`native-transcript/after-dispose/chat`原JSONL，不冒称C再次远端执行。

实际原AlwaysOn rerunPlan/abortRun→透明委派原Gateway→当前真实stdio→Tool/bash/nsjail，submit/abort均精确`resource-rerun.execute`各一次，public父runId仍`resource-rerun`，原session close一次。真实原身份为nsjail PID3658787/start1927412230、sh3658808/start1927412249、sleep120 PID3658833/start1927412277；afterCancel三者current均缺失、exited:true，A matching mount进程零。ordering为capture04:31:40.035Z→原receiver drain/abort return43.708Z→close43.731Z→rerun settle43.739Z→三身份已退出43.740Z→独立B完成48.588Z。B真实bash在A取消期间一直待release，A验证后放行并成功完成；A counter仍1，无自动重放；无failure-only fallback，cleanupErrors=[]。

原Gateway只有一条aborted/aborted_streaming终态，AlwaysOn原plan/state/history为failed且原cycle仍active、plan/cycle关联保留。原JSONL同execute turn的accepted_input、assistant_message、tool_result_message、turn_result、model_invocation_settled各一条；前四类原runtimeCommit的owner均transcript且receiptId/operationId保留。这只确认原持久保存，不把shell效果升为原子提交。此案unknown分支未触发，不签unknown重跑拦截；相应独特unknown fence仍由C08真实Runtime/gated receiver原案与C09 workspace partial分别证明。

C最终有限复核：A16、B17、C8、D13、E15个公开边界各按原报告的方法/所选实现/不同适用义务及共同owner证据归并，25键等主题表是索引，测试数不合成原子PASS率。A/B/D/E有限ledger与具名跨边已读；本批五M均按上表具名关闭，两处新增生产反例在09由原writer修复并获C独验，首红完整保留。C原两处accounting/audit最小修复仍为已获E独立反签的原写集；本段无新增生产修改。E最终09对应全部零差异、实际安装消费与Linux真实资源执行分别签收，不拼成同一虚构suite。

最后交接`E/final09-test-handoff.json`已实读，2026-10-22T04:35:03.769Z：registered acceptance双向union70、differences=[]，直接引用D原资源result的exit0/完成时点/cgroupConfigured:false；源码/构建/包/安装对应仍明确引用04:26:03.980Z的`final09-parity-complete.json`，不把test-only交接冒称重新构建或重跑。此回执不新增生产/测试写集，C有界goal维持complete。

当前所选本地profile无剩余未执行的具体必需M，可交协调作最终有界结论。未获全域验收的适用证据仍明确保留：真实外部provider此前15POST费用unknown，未新增live；17渠道缺真实账号/发送授权；真实cgroup quota无delegated root。D本案cgroupConfigured:false，可选browser-use MCP缺playwright CLI的启动失败保留，不升级browser/MCP/quota签收。memory capture/advisory、不可重建加原因、同PID重开与独立PID恢复、local read不承诺物理取消等仍按已选profile如实限制；Windows/旧sidecar/F1维持用户暂缓。无commit/push/deploy，无共享安装/dist/lock修改，不宣全部模块可任意替换、完整全生命周期历史或全协议全绿。

## 用户续包：指定 env_test 的真实 provider

2026-10-22用户新裁决为渠道先不测、provider使用`/Users/a1/Desktop/.env_test`。渠道移为用户暂缓/未验收，不改PASS；上节本地R5及complete为此前有界目标的准确历史时点。C实际get_goal返回null后建立新的无预算有界目标，仅做配置/最小包/实际结果独立审核，E唯一发送，不重开全部验收。

C使用Node标准`parseEnv`在内存解析指定文件，仅输出变量名和存在性/相等布尔，不输出凭据或完整配置。文件没有service/protocol/model/endpoint字段；实际既有`/Users/a1/.pilotdeck/pilotdeck.yaml`显式provider2配置将对应凭据绑定`https://llm-center.modelbest.co/v1`、`anthropic`，默认agent model为`provider2/CLAUDE_5boy00`。协调明确该实际配置结合用户既有LLMCenter授权足够作为本次依据，无需重复服务/价格/官方身份询问。其他provider凭据不同，不扩展请求；Google本次无配置，不猜协议或遍历模型。历史m1 README及C/E报告中的旧Google/Claude成功属于旧来源/旧候选，不代替本次实际发送。

最小包限定consumer09实际安装生产adapter、默认模型CLAUDE_5boy00、一次短文本stream、最多一次实际POST、输出256、整体45秒signal、request/stream retry均0；不发额外availability/count/模型目录探针，不自动换模型。C已读candidate09原parseModelConfig/resolveCredentials、streamModel/sendProviderRequest、providerEndpoint及Anthropic request：本URL生成`/v1/messages`，原x-api-key/anthropic-version header，maxOutputTokens映射max_tokens；整体signal必须覆盖响应读取，不能把连接或idle timeout当全程deadline。凭据仅内存使用，不入仓库/日志/工件，实际结果待E原件后登记。

累计100元授权及用户接受未知费率仍有效；既有15POST=14generation+1count且总费用unknown，本次实际数另行累加，不把unknown写0、不将内置估价冒账单。C本续包零网络provider请求，E是唯一发送者；旧本地fixture/安装包绿不替真实provider成功。

### 指定默认模型唯一 live 结果

E唯一入口为`/Users/a1/.codex/artifacts/pilotdeck-provider-recheck-20261022/E/provider-recheck.mjs`，直接import consumer09已安装的原parseModelConfig与streamModel，不修改生产/共享依赖，不加入原70测试的历史执行。C实读runner，fetch前锁定POST、`https://llm-center.modelbest.co/v1/messages`、`CLAUDE_5boy00`、max_tokens256、stream:true、body最多65536工程字节、最多1次实际发送；原config request/stream retry0，原signal整体45秒，finally清timer。fetch wrapper仅计数/断言并委派真实fetch，不更改真实Response。dry-run内存SSE零网络，仅说明runner能消费fixture，不算live成功。

C直接读E原工具执行`exec-8664c9dd-08de-4284-babd-b3d5bfced5ac`的实际输出：命令`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node .../provider-recheck.mjs --live`，exit1，elapsed111ms，dispatchCalls1/actualPosts1、HTTP200；原events仅request_started/error，没有非空text、没有message_end，errorCategory=RESULT_UNKNOWN。原attemptId=`4e55c516-11db-4705-a504-c0fab3a127ff`、status=failed、usage=null、usage/cost来源unknown。原Response body锁已释放(readerReleased=true)，不推socket关闭或服务端计算停止；responseComplete=false是runner按无terminal派生，非原invocation sink记录。

因此该默认模型本次未测通，不因HTTP200或reader释放计PASS。`live-result.json`由E依据上述工具输出抄录，是派生摘要，不能冒称原runner自动保存的完整响应工件；原错误message/details、response content-type/body没有保存，当前无法区分服务错误事件、响应内容不合协议或其他流失败，不能凭RESULT_UNKNOWN定生产缺陷或模型不可用。C只读原streamModel的HTTP200解析/normalize/error/无sentinel路径核对其可能来源，没有重发去补历史正文。

本包按默认模型单次授权停止，不自动换模型、改endpoint、重试或额外探针。实际累计为原15POST加新generation1=16POST（15generation+1count），新增usage/费用unknown，历史已知usage只是部分消费，不补0。当前真实provider成功缺证保留，渠道用户暂缓仍不计PASS；C此goal完成的是配置/最小包/真实结果审核交付，不代表provider测通或全项目验收完成。

### 后续授权诊断与定向备选：C 独立签收

用户后续明确提供LLMCenter四类路由，并授权默认模型一次诊断、按确切失败有限修复或选择同服务已支持模型；此前单次停止记录只描述其历史授权边界。C本续包仍零provider发送，E唯一发送；不重跑旧绿、不改冻结candidate09。C实际调用consumer09原endpoint builder核base origin、`/v1`及完整`/v1/messages`均得到正确首选`https://llm-center.modelbest.co/v1/messages`，没有重复v1。C另用标准YAML解析实际配置，仅输出provider2的protocol/url/model键，确认同源anthropic显式配置`claude-sonnet-5`；已配置本身不预判服务当前可用。

工件根为`/Users/a1/.codex/artifacts/pilotdeck-provider-recheck-20261022/E/diagnostic-02/`。C完整实读`run.mjs`、默认快照对应实现、manifest、两次live各自自动`result.json`/`diagnostics.jsonl`/`transcript.jsonl`及原工具输出`live-tool.log`、`alternate-tool.log`。runner仅导入consumer09原createModelRuntime→createRouterRuntime→createRouterModelInvokerPort，结算委派原AgentSessionEventRecorder/JsonlTranscriptWriter；context.abortSignal覆盖整体45秒，明确modelOverride避免judge/fallback，输出256、request/stream retry0。fetch仅断言单POST/正确URL/模型/max_tokens/stream并委派原fetch，原Response不替换、不另建reader；原invocation sink仅保存脱敏错误及响应结构、status/content-type，不保存完整headers/凭据。独立live目录防重复，凭据仅内存解析指定env文件。

前两次零网络fixture首红如实保留：查询误传带abortSignal的完整context，随后直接对象比较受序列化undefined省略影响；E分别改为五字段identity及原sameModelInvocationAccounting后dry通过。这是runner修正，无生产变更；fixture不计真实provider通过。

默认诊断`live/`于2026-10-22T06:05:56Z实际1POST、exit1、131ms：HTTP200、`text/event-stream;charset=UTF-8`、原响应94字节，唯一SSE `event:error`、JSON `type:error/error.type:api_error/error.message:模型不存在`。原canonical仅request_started/error，code=RESULT_UNKNOWN、retryable=false，无text/terminal；原audit outcome=incomplete/responseComplete=false。原attempt `4ca03a7f-e803-47b0-8a15-8336beaad078`为failed，usageSource/costSource均unknown。该证据定位本次指定模型被服务拒绝，不将其改为生产adapter缺陷，不重发默认、不倒填上一轮丢失的正文。历史累计17POST=16generation+1count。

确切失败后，E按后续授权仅显式选择现有同provider2候选`claude-sonnet-5`，独立`live-alternate/`，无自动fallback链。于2026-10-22T06:09:13Z实际1POST、exit0、2652ms：同一Anthropic `/v1/messages`、HTTP200及相同content-type，原响应1006字节，SSE包含message_start、content_block_delta、message_delta、message_stop；canonical text_delta为49字符、message_end.finishReason=stop，原audit success/responseComplete=true。原attempt `0993b3e8-32f6-4754-a05b-74ef51d0f0bb`为completed，provider usage为input21/output13/total34。原账目costSource实际为`built_in_estimate`、0.000258USD，只是内置估价，不是服务账单；不误写为fallback_estimate或实际费用。

两次真实调用各自原JSONL均仅一条model_invocation_settled，attemptId与原staged/audit requestId一致；C另以零网络Node结构化断言直接比较原transcript accounting、bill及query，全部一致。原query.state=settled、重复查询相等且字节不变、wrong operation为unknown、settlementRows=1；失败与成功各按真实status保存，不把settled当生成成功。两次ownersClosed=true、readerReleased=true，仅签原owner关闭及body解锁，不额外推断服务端停止。C独立工件一致性检查exit0，不冒称C重发或公共SDK query验收。

最终有限provider结论：consumer09实际安装生产链对指定LLMCenter、Anthropic、`claude-sonnet-5`短文本stream及原结算查询已测通；默认`CLAUDE_5boy00`仍明确失败，未改用户默认配置。历史18POST=17generation+1count，本诊断新2generation，累计实际费用unknown，不以knownCostUsd=0或内置估价补全账单。E已停止发送，禁止第三请求；不扩为Google/OpenAI/Responses、所有模型或全协议通过。渠道仍用户暂缓，D后续cgroup quota预登记不等于实际结果，本段不代签。无commit/push/deploy、共享安装/dist/lock或生产代码修改。

### 后续 Cgroup 补验：有限 R5 独立签收

D后续完成真实限额续包，关闭此前“无delegated root、未验quota”的具名环境缺口；此前AlwaysOn资源案cgroupConfigured:false及上段待证描述保留其历史时点。C完整实读test-only `tests/full-protocol-acceptance/D-cgroup09.mjs`、冻结candidate09原NsjailCgroupLease及NsjailProvider对应限额/装配入口，未改生产、不emit/install、不远端重跑。最终脚本动态导入既有`/tmp/pd-D-always09-assets-20261022-D0FmOa/built`，不是新生产构建；当前脚本与最终远端归档原脚本cmp实际0。

工件根`/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/D/`。C实读`cgroup09-final/cgroup09.json`及六轮`cgroup09-runs/{D0bQR3,9cHFQ9,s6XwOg,XizsAK,rULUEF,cxcVEE}/`的结构化结果、unit metadata，最终原journal及实际工具命令输出；各轮原脚本/结果/meta/journal均归档。C零网络Node结构化断言exit0，确认前五FAIL保留、最终PASS、final JSON与归档完全一致、cleanupErrors均空。首五红分别为原codeRuntime fork超时、父组pids.events观察位置错误、live采样轮exit143、独立组轮memory超时、direct lease将进程迁入启用controllers的internal父组EBUSY；不把它们改成历史通过。最终采用原shell+独立pids session、捕获实际NSJAIL叶组事件、direct lease workload叶组装配；这些是测试入口/观察/装配修正，未确证需改生产。

最终D原`systemd-run --user --wait --pipe`工具执行`exec-277fa6cb-57a5-4d67-b81b-8e8f51808951` actual0，专用`pd-d-cgroup09-cxcVEE.service`，脚本执行为北京时间2026-10-22 14:19:27至14:20:17。命令显式Delegate=yes、MemoryMax768M、TasksMax128、RuntimeMaxSec120；原JSON运行时beforeDelegation确认为memory.max805306368/pids.max128，仅在本unit内把supervisor迁到子组、启用memory/pids。最终只有一次脚本运行的五条具名checks，不是五项独立TAP或无限profile覆盖。

memory：原policy/max100663296字节，尝试分配268435456字节，exit137/timedOut:false，原memory.events oom_kill由0增1。pids：原独立session下`NSJAIL.425488`于北京时间14:19:40.106快照为max6/current6/events.max1，cgroup.procs实际六host PID；同原shell fork20打印PIDS_LIMIT errno11/已生4children，exit0/timedOut:false。父session收尾events仍0，不以该父值覆盖实际触限叶组证据。CPU：原codeRuntime输出RLIMIT_CPU(1,1)，exit137/timedOut:false/cancelled:false；原生产映射`--rlimit_cpu`，仅签原maxCpuSeconds合同，不签cpu.max带宽。B_ALIVE及B_STILL_ALIVE各exit0，是触限后及A停止后的两次独立探针，不声称B工作在触限全过程持续pending。

provider stop：原长命令ready后A组populated1/pids.current1，调用原a.stop后原subprocess receiver拒绝aborted，组变populated0/current0；原a.dispose两次后组不存在。direct原lease：workload叶中sleep宿主PID431939/starttime1928064226，原lease.kill后exit.signal=SIGKILL、原identity current=null、populated1→0/current0；release两次为同一Promise，原父/叶去除。原provider.dispose后仅剩supervisor，finally目录仍仅supervisor/cleanupErrors=[]。这证明具体原kill/release与stop/dispose，不扩为任意取消故障叉积。

C实读实际后续show的Result=success、ExecMainStatus=0、ActiveState=inactive、ControlGroup空及原journal；`cgroup09-postcleanup.json`北京时间14:23:28的六专用路径remaining=[]，共享app.slice controllers/subtree仍memory pids。最终成功transient unit晚采metadata已显示Delegate=no/MemoryMax=infinity等默认值，不将该退出后show当运行时限制；运行时依据是原命令与原JSON快照。归档收齐后仅reset本轮五个failed transient状态，原meta/journal/结果保留；C未另改父层权限。

有限R5：D本次09真实memory/pids限额、CPU RLIMIT、provider stop/dispose、原lease kill/release五具名checks及专用unit回收获C独立证据签收；该具体quota缺口可关闭。E后续若刷新registered tests对应，应如实记录新增D test-only脚本，不把它回填旧70文件/旧执行时点。本段不宣全协议全绿，不改用户暂缓的渠道/Windows/旧sidecar/F1或其他未验证边界；provider仍以上段唯一Anthropic有限成功及默认失败为准，无新增live请求。

E后续`final09-test-cgroup-supplement.json`已由C直接实读，时间为北京时间2026-10-22 14:26:35.342，仅同步新增D-cgroup09.mjs。C另零网络结构化检查actual0：工作树与candidate09测试目录双向union71路径与回执完全一致，逐文件直接bytes比较differences=[]，新脚本与D最终cxcVEE远端归档亦完全一致。旧`final09-test-handoff.json`的04:35:03.769Z/70文件历史时点保留；原生产对应仍引用04:26:03.980Z回执，不冒称本补件重新emit/build/install或测试执行。provider累计18POST不变。
