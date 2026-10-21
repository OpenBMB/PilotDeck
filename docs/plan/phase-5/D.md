# 阶段5 D组

职责：权限/MCP/执行资源、scope绑定、资源释放与能力边界。

状态：get_goal 实查 null，已创建无预算有界目标“完成阶段5本组协议/实体/解耦唯一实现/AGENTS规范复核，具体缺口修复及最小验证交付”。未创建组级重复心跳；每10分钟心跳由协调唯一维护。

先读主计划和README，登记精确写集、实际目标状态；逐项写原条款、实际符号/caller/owner、现有证据及有效性、发现/修复、最小验证与剩余。不以本组完成代整体通过。

## 精确写集与方法

阶段5恢复基线实查 `cb71a0b68642c0c0ea2e7c532b96e83f03cfb8d3`（F2–F4 已提交/推送）；原 lock dirty 保留，后续不自动提交。V0 源/包总清单归 E。应用 execution-discipline；已读根 AGENTS.md，读取 Google TypeScript 与 Clean Code TypeScript 当前文档相关章节。

本轮仅写本表与以下 D 原文件（有具体反例才改）：`src/permission/A2AServerScope.ts`、`src/permission/A2AServerPermissionBridge.ts`、`src/gateway/permission/GatewaySessionPermissionRuleSetRegistry.ts`、`src/mcp/runtime/SessionMcpRuntimeRegistry.ts`、`src/sandbox/SessionExecutionLease.ts`、`src/sandbox/SessionExecutionTracking.ts`。本组测试写集：`tests/permission/D-feature-server-{scope,permission}.spec.ts`、`tests/gateway/D-feature-load-permission.spec.ts`、`tests/mcp/D-feature-recovery-lifecycle.spec.ts`、`tests/cli/D-feature-acp-load-resources.spec.ts`、`tests/adapters/a2a/D-feature-server-resources.spec.ts`。不新增平行 store/registry/retry/history。

只读追踪对应 E `A2AServer`、`ProjectRuntimeRegistry`、`createLocalGateway`、`ProjectSessionRuntimeBundle` 与 A/B 原事实/运行入口；跨文件问题直接交原 writer。复用 `/tmp/pilotdeck-D-feature-20261021` 与原阶段收口的有效工件；先查依赖变化，再跑必要增量 strict/反例，不全仓扫描或全量重测。Windows/旧sidecar 用户暂缓，F1/UI/模型remote Provider 不纳入；真实 provider 仍仅 E 维护累计15 POST未知费用，本轮D零live。

增量登记：原 D `tests/tool/D-phase2-execution-tracking.spec.ts` 仅追加共享 store 中通用合法、执行领域形状不完整的记录反例；若确证，仅修原 `SessionExecutionTracking.query` 领域投影，不改 E store/schema。来源 P0-20/21、TRACK-04、UNI-06、V4/V5：通用信封不保证 identity/operationId/action 属于执行协议，现有断言不能建立该保证。最小验证只跑新反例及该入口 strict；旧有效 producer、gap/conflict/overflow 绿项不重复。

## 条款、真实入口与责任归属

版本/profile：执行 Provider `contractVersion:1`、Module Protocol API v2；F2 ACP stable protocol 1、F4 A2A native 1.0 JSONRPC。SDK 包版本不代协议版本。权限与执行资源行只签原宿主装配；Node world、Linux/nsjail、确定性 loop、实际 provider 分开。原条款索引见 [P0-13](../phase-0-work-items.md#p0-13)、[P0-14](../phase-0-work-items.md#p0-14)、[P0-20/21](../phase-0-work-items.md#p0-20)、[UNI-01–08](../../architecture/module-entity-contract.zh.md#authority-reuse)、[ACP §2–6](../../architecture/acp-integration-contract.zh.md#2-模块内维护卡与身份)。旧源矩阵的失败是原输入状态，当前结论按后续修复/交付覆盖，不能重开已核销旧门禁。

| 原来源 / V包 | 实际 caller → Port / 唯一 owner与写出口 | 当前证据、结论与准确限制 |
| --- | --- | --- |
| P0-10/13，D83/158，SEP-01/08；V1/V3 | `ProjectRuntimeResourcesBundle` 在 lease acquire 前用 `executionModuleAssemblyRecords` / `validateModuleAssembly` 核方法、版本、宿主 required safety capabilities；ProviderHost 绑定旧 provider，Lease 合并 acquire/release，OS effects只由原 provider/world完成 | **符合**已选声明/绑定/拒新排空范围；`SessionExecutionModule`描述原Port，不是完整装配器。缺可选fork/delete明确拒绝，无安全能力不fallback。原阶段1声明/生命周期、阶段2R1与F234 release证据复用，不把任意custom provider认证为强隔离。 |
| P0-13，D51/72/85/160，D-WORLD-01；V1/V6 | 原Host pending/handles等原创建完成；原world 43公开方法门禁及35异步drain；release只dispose原handle，新generation等旧owner结束后acquire | **符合**已选生命周期范围。阶段1公开Port矩阵2 distinct、R1 1/1、原创建中release 1/1；43方法矩阵为生产组合器+受控provider，非43真实OS效果。实际Linux晚到import/LIFE及M1资源另有原件，不以本地对象存在替代。 |
| P0-14/23，D57/92/161，M15/X06；V1/V2 | `A2AServer` → D bridge `decide` → `InProcessGateway.permissionDecide` → 原 `GatewayInteractionCoordinator` → `GatewayPermissionBus.consume`；requestId/session/binding由原owner消费，remember固定false | **符合**shape/scope/live/replay与一次交付范围。Bridge原2/2、HTTP原allow/deny/cancel/SSE/stop1/1；`delivered`只表示交付，非工具已执行/持久确认。SSE detach保留原等待，由原timeout/cancel/close裁决，不将所有断连当取消。阶段5E先写facts缺陷及修后范围见下节。 |
| P0-26/F2，ACP §3/4/5；V1/V3/V6 | Registry `loadAcpSession` 先原load校验→close旧session→清SDK内存绑定→prepare当前MCP/权限；D rule registry配置副本与live grant共享数组分离；SessionMcpRuntimeBundle经原resources持具体registration | **符合**所选load当前配置/旧grant隔离与stdio生命周期。原load1/1，permission reload3/3，MCP7/7；旧stop持门期间replacement零acquire、发现失败rollback后可retry。HTTP/SSE编辑器MCP与旧配置凭据跨重启恢复不由这些stdio证据认证。 |
| P0-27/F4，scope/宿主授权；V1/V4 | `createA2AServerScope`固定token/project realpath/skill快照；每请求先authorize；`prepareA2AServerSession`用同scope skills装配实际read_skill | **符合**固定host配置授权；Card仅发现，不赋权。原scope2/2及最终skill-scope HTTP1/1：hidden已装于项目但实际工具读不到，错scope在资源acquire前拒绝。token不入Card/错误正文。 |
| P0-20/21，D68/86/114/122/124/146/162，TRACK-03/04/UNI-02/04/06；V2/V3/V4 | createLocalGateway唯一`entityStore`→Tracking注入；Registry按trustedProjectRoot注入每handle root。`observe`只从原provider方法返回记confirmed、拒绝记result_unknown并原错抛出；generic/compat同store，query不emit | **符合**已选进程内来源/身份/完整性。原阶段2 Tracking12/12、C+D同sink2/2、SDK同turn3/3复用；本轮发现并修领域投影坏形状，见下节。memory/process_local或incomplete始终不是durable receipt，未接入实体空集不证明不存在。 |
| P0-07/08/29，D52/53/73/93/97/139–145，X07/X12；V2/V6 | 原ToolRuntime只产raw结果；B原commitToolBatch/Loop投影→A原Transcript/CommitLedger收据；D不保存第二结果、不从日志补成功、不重发未知effect | **符合**原限定交接。阶段2原prepareResults1/1与deny override1/1、B effects4/4、默认stdio自然工具→两次localhost真实HTTP/audit/trace2/2已按原closeout核销；不是分别green拼同案。原Linux LIFE单case对应两ID、完整旧run失败记录保留，不重算全套总数。 |
| P0-22/24/32，MC-03/05、SEP-08；V1/V3 | 原Forks reservation只管source/target transaction；Host按source owner查能力；Nsjail当前workspace/home/spill/artifact复制→原commit/rollback；ToolContext四入口透传父deadline，实际子资源仍原OneShot/SubAgentSession owner释放 | **符合**已选current-copy/组合/释放范围。阶段2R2 2/2、阶段3fork两distinct分批通过、deadline新2+旧3=5/5、owner-drain1/1。**明确不支持**历史文件checkpoint/执行状态恢复；不复制lease/iterator/process、不从相对timeout生成父绝对期限。MC-05 readFileState/writeSnapshots是原turn/context缓存，实际file tool成功写后更新/失效，原session/file-history持久owner不变。 |
| P0-28/29，D71/159、SEP-07/ENV-01；V6 | 原Nsjail provider在jinan40专用delegated root实际memory/pids/CPU rlimit、stop进程树、失败group回收；E同次SDK/stdio/model→jailed read原结果进入下一request | **符合**M1调整范围D/Linux子义。M1原delegated1/1与原S-D四项分批复用；E同案第二attempt429，整体run失败且没有最终文本成功证据，不能包装全run PASS。Windows/旧sidecar **用户暂缓**；F1/UI/模型remote Provider **不纳入**，本轮D零live。 |

## 本地状态与唯一实现

| 容器 / 真实写者与读者 | 来源、scope、寿命/失效与判定 |
| --- | --- |
| Bridge `binding/decisions/closed/closing`，create/decide/close写，原Gateway消费 | 每task连接及串行Promise屏障，无pending Map。拒绝仍交原caller；close等待已开始decide后deny原live请求并disconnect。没有另一份授权/历史或自动retry。 |
| `GatewaySessionPermissionRuleSetRegistry.entries`，acquire/grant/release/close写，PermissionContext/hook读 | 唯一live session rules；配置逐rule复制，dirty recreate exact retain共享数组；grantPinned仅原RPC先授予情形，close解除pin，最后retain清除，旧release身份守卫。不是持久权限账。 |
| `SessionMcpRuntimeRegistry.entriesBySession`，register/release/dispose写，原resource lease持registration | 同session不同具体runtime各有Entry；stop/release共享Promise，成功才删、失败保留并向重复/global调用传播，draining拒新。并非session身份或MCP历史第二store。 |
| Lease acquire/release Promise；Host active/pending/handles/providers/owners；Forks keys/pending | 都是原provider绑定与生命周期状态；旧owner留给旧handle/fork，replace只改未来lease。Fork settlement失败保reservation防重复effects；不形成另一业务调度/提交owner。 |
| Tracking `observation/store`与query局部records/reasons | store由root注入，无隐式new；每create固定可信root、entityId，独立operationId与parent关联。query本次局部投影不写store，无缓存/重放/第二历史；坏shape不能变成typed确认。 |
| MC-05 readFileState/writeSnapshots | Host checkpoint/context seed来源，sidecar消费同turn快照；子context复制，不跨子共享可变Map。read成功seed，write/edit成功失效旧读状态并记snapshot；由原context寿命释放，不替代A FileHistory/Transcript。 |

未发现上表两处真实写点同时拥有同一业务事实或各自重试同一副作用。此结论限已列D边及有效证据；不宣称全仓任意模块无冲突。E新增eventGate/decisionPending同样只属于短期交付屏障，原permission bus仍唯一消费owner。

## 发现、修复与最小验证

1. **TRACK-04 / V4/V5领域断言缺口，已修复。** 共享store只验证通用EntityChange，旧query用`as`/`operationId!`即生成ExecutionEntityRecord，missing identity记录仍`process_local`。只改D `SessionExecutionTracking.ts`：逐字段narrowing执行身份、session/entity关联、owner、operationId及action/phase；坏record不投影，添加`invalid_execution_record`并incomplete，有效记录继续保留，generic源不修改。原test追加1 distinct案覆盖缺identity、缺operationId、非法action、错session以及坏/好混合。不是增加记录store或编造domain成功。
2. **P0-27权限followup先污染事实，E已修复并有限复签。** 原server先message/WORKING/reset interrupted再Bridge.decide，E真实反例red。E原writer在decide前安装eventGate/decisionPending，delivered后才原facts提交及重置等待；terminal也等gate，finally释放；commit失败projectionFailure→原cancel/drain→unknown。D指出`await released`拒绝会丢taskId/原聚合，E已改分序allSettled后统一AggregateError。D已实读坏choice/缺live ID、message/status提交失败+close失败源码及实际`/tmp/E-phase5-permission-host-final.log`4/4，wire/query unknown、Bridge/session尝试关闭、retry零重送。并发busy新增断言源码已读，最终增量出口由E落表；此处不冒D自测。缺live ID不是实际timer expiry专案，原timeout/close语义沿原bus证据，不冒更强认证。
3. **AGENTS理由注释，零行为变化。** Scope两处catch明确配置/path错误收敛为固定public code的理由；Bridge双分支then仅屏障，原pending错误仍交caller；D HTTP测试唯一`as any`保留为多RPC结果夹具并说明下游逐分支断言，partial Gateway双断言说明只实现server所用方法；finally共享shutdown拒绝已在主断言捕获，继续清storage的理由明确。没有重构/改工具链或全仓格式化。

| 本轮实际命令 / 原工具出口 | 结果 |
| --- | --- |
| Node22清NODE_OPTIONS，`node --import tsx --test --test-name-pattern='compatibility query reports incomplete execution' tests/tool/D-phase2-execution-tracking.spec.ts`；33a325 | 首轮0/1、exit1，明确process_local与incomplete反例，非fixture编译错误。 |
| 同前缀，pattern扩为`compatibility query reports incomplete execution\|execution lifecycle queries share identities`；最终ca8e42 | 修后新案+受影响原有效投影共2/2、exit0；最后增加混合保留/身份关联后此最终结果覆盖先前f604fa，不累计distinct。 |
| 同前缀，`node node_modules/typescript/bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck --types node tests/tool/D-phase2-execution-tracking.spec.ts`；cb721c | exit0、无诊断，仅入口递归依赖。未写shared dist。 |
| a334bb：只读文本比对F234隔离source与cb71/current六个D路径；六份旧JSON解析 | Lease/MCP/permission registry当前与隔离source相同；Scope/Bridge/Tracking基线与该source相同，本轮前两者仅注释、Tracking仅上述query增量。R1/R2、fork、deadline、owner-drain、M1 limits/post-run原件可解析。未做文件校验值。 |

本轮新测试没有独立raw日志文件，准确失败/成功出口以上述实际工具chunk为准，不倒造TAP。已有F234日志本轮实读：`/tmp/pilotdeck-D-feature-20261021/{D-server-skill-scope.log,D-server-unknown-commit.log,D-acp-load-resources-final.log}`各1/1；`mcp-lifecycle.log`7/7、`execution-release.log`1/1，原`focused-types.log`空且旧执行者记exit0。scope/bridge/reload无独立raw仅原[交付记录](../feature-completion/D.md)，不假称有日志。

旧工件引用：阶段2[R1/R2 validation](../../architecture/runtime-review-20261016/D/artifacts/phase2-R1-R2-20261020/validation.json)、阶段3[fork validation](../../architecture/runtime-review-20261016/D/artifacts/phase3-fork-recovery-20261020/validation.json)、[deadline validation](../../architecture/runtime-review-20261016/D/artifacts/phase3-subagent-deadline-20261021/validation.json)、[owner-drain](../../architecture/runtime-review-20261016/D/artifacts/phase3-agent-resource-owner-20261021/owner-drain.json)、阶段1[owner修复](../../architecture/runtime-review-20261016/D/artifacts/phase1-gateway-owner-repair-20261020/validation.json)/[active ask替换](../../architecture/runtime-review-20261016/D/artifacts/phase1-active-ask-runtime-replacement-20261020/validation.json)。历史D表D74/146与B effects待验收文字已由[phase2 closeout](../phase-2/closeout.md)、[当前M1矩阵](../m1-completion/matrix.md)及E原交付覆盖，不沿旧段误报当前缺口。

## AGENTS 与交接边界

已读上级`/Users/a1/.codex/AGENTS.md`、本仓AGENTS；相关src/tests/docs未发现嵌套AGENTS。实际Google章节为[unknown/any](https://google.github.io/styleguide/tsguide.html#any)、[assertions](https://google.github.io/styleguide/tsguide.html#type-and-non-nullability-assertions)、[empty catch](https://google.github.io/styleguide/tsguide.html#empty-catch-blocks)、[catch/rethrow](https://google.github.io/styleguide/tsguide.html#catching-and-rethrowing)；Clean Code核单一职责、Promise/caught error不得忽略。原文已在`/tmp/pilotdeck-D-google-tsguide.html`、`/tmp/pilotdeck-D-clean-code-typescript.md`，没有重复下载。

源码实查Scope输入narrowing/固定配置、Bridge严格两字段/原scope/原bus消费、MCP shared rejected Promise与allSettled cause、Lease迟到cleanup、Tracking可信root/原cause与领域投影。返回注解不一概强制；测试用断言与partial fixture例外列理由，不为美化移除兼容。D这次仅Tracking新增纯投影helper，无catch/Promise.catch增量；Scope/Bridge注释不改变handler，原阶段4 D-catch-delta清单不冒此次全域重新认证。

D已完成本领域V1–V5映射、具体query修复及最小验证；E权限修复已有限复签，独立包重建及V0/V6由E归并，D不凭旧安装认证新query。**当前源是cb71a0b68加列明阶段5dirty，未再次提交/推送/发布/部署；后续最终结论仅适用于列明profile与证据。** 通用持久执行生命周期历史、所有实体自动接入、任意provider强隔离/任意热插拔、历史world恢复不作本次通过承诺；外部peer/provider/Windows/旧sidecar边界按原owner及用户范围保留。

最终增量签收：E `/tmp/E-phase5-permission-helper-final.log`实读4/4、exit0（e28d5b），已含原坏答复案内并发busy门及三个其余helper/commit案，不与前一批4/4累计。D `414226` scoped whitespace exit0，`c7471b` exit0核14个本地文档链接无缺失，三个D生产dirty与E新隔离`/tmp/pilotdeck-phase5-E-raCurj/source`逐字相同；E可据该稳定输入构建，不把后续包结果预填通过。D无运行中test/build命令，所有原owner交接已发送。

协调追加cold等待最小判定：实读`readServerTask`、Registry prepare、原bus注册及Bridge创建后，确认cold `INPUT_REQUIRED/AUTH_REQUIRED`没有真实pending重建/原run关联。`execution:known`仅投影分类，prepare只重配skills/装配；新Bridge还拒绝预存pending，不能以持久status冒等待已恢复。因此无Active时必须在prepare/append/new run前拒绝这两状态、零执行/零facts；只有warm原Active+原Bridge的exact live requestId/session/binding允许permissionDecision继续原execution，不是新turn。AUTH_REQUIRED没有本server认证等待消费Port，Bearer仅请求scope。无旧taskId的新SendMessage可走独立新task完整准入，不称原task恢复。该只读结论已直接交E及协调，E负责原server修复/反例与最终包，不改D Bridge、不代填动态结果或扩大状态审查。

最终协调裁决覆盖D先前从B夹具推导的普通cold续接结论：B最终追踪确认`B-feature-server-runtime.spec.ts:88`只admit并append裸INPUT_REQUIRED；原run没有执行，也没有terminal/drain/release或普通waiting consumer，因此只证明夹具身份期待，不构成生产续接合同。A/E独立确认生产INPUT_REQUIRED唯一来源为live permission，AUTH_REQUIRED没有producer；D未提供其他安全新turn生产来源或释放事实。**所有cold无Active的旧task非终态续接均拒绝**，须在prepare/submit/append前拒绝且不改变原facts；query保留last-known，warm原Active+Bridge的exact live决定继续原execution。是否含permission notice不构成cold恢复资格，冷等待恢复明确不支持。E报告已删除旧cold new-run分支，7案通过，日志`/tmp/E-phase5-permission-cold-final.log`；该结果归E执行，D本次未代跑/复验，原4/4不覆盖这条新准入缺口。D保持goal complete，无新增动态验证或生产改动。

E最终V0/V6有限签收：D只读实查`/tmp/pilotdeck-phase5-E-raCurj/evidence/source-package-correspondence.json`，基线cb71a0b68+所列README/8TS，mismatched/packageMismatched均空，含D Scope/Bridge/Tracking；当前三D源码与该source再比对相同。`installed-complete.log`实读1/1、0fail/cancel/skip；原`E-F234-installed.json`的root为`/private/tmp/E-F234-installed-duh5U7`，四bin均exit0、localhost21请求，ACP cold load/continue/deny/cancel/EOF与A2A五方法/warm permission/scope/cold query有原结构化结果。另实读`/tmp/E-phase5-permission-cold-final.log`7/7，冷四状态拒绝与warm正例是独立专项，不冒安装driver已支持cold续接。D据此接受列明权限/资源接缝在该稳定源码及安装入口的限定证据；Tracking坏领域shape行为仍由本组2/2专案证明，包源码对应不冒该反例已在安装driver执行。E所报SDK/memory/CLI/包外types strict0归原执行者记录，D不代称自测。无新增动态、live、提交或目标重开，不升级真实provider/部署/Windows/旧sidecar或全仓保证。
