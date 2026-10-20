# E 阶段1执行记录

状态：2026-10-19 启动；实现与定向验证进行中，未验收。唯一 writer：E（01a1450c-94d8-74e0-a64f-03503cfec769）。

2026-10-19 07:42 UTC 交接消费（修改前登记）：依总表新节，E唯一writer新增 `src/agent/runtime/AgentRuntimeDependencies.ts`，仅在其中 `AgentRouterRuntime` 声明可选只读 `getProviderGeneration?(providerId: string): number | undefined`；`AgentRuntimeDependencies.router` 沿原类型消费，不在顶层复制第二能力。C唯一写 `RouterRuntime.ts` 与其adapter，委托现有registry能力并在prepared代次变化/消失时明确拒绝。旧无能力实现仍兼容、replacement未认证；不新增wire字段、不把本地token送wire，不伪造静态provider代次。

该公共声明已交付，准确位置为 `src/agent/runtime/AgentRuntimeDependencies.ts` 的 `AgentRouterRuntime`；命令 `tsc --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --esModuleInterop --skipLibCheck --types node --jsx react-jsx --noEmit src/agent/runtime/AgentRuntimeDependencies.ts` 在Node22/pnpm10下exit0。C可直接消费内部委托；本项声明编译不代表generation回归已通过，行为复验仍由C记录。

### 07:42 权限语义纠偏与D交接

下方较早“建议permission一律disconnect取消/需修改P0-14”的判断现纠正；不修改历史审核文档、P0-14原文或D文件。给D和协调者的两端权威原文如下：

| 权威位置 | 原文 | 本次适用边界 |
|---|---|---|
| `docs/architecture/module-entity-contract.zh.md:458` | “等待记录归原执行 owner；interaction 负责收发和关联答复，permission 负责授权决定，session 负责应持久化的事实。” | UI连接不是permission执行owner，Gateway交付绑定不是执行provider generation |
| 同文件`:460` | “错误 scope、旧代次、到期或终态后的答复不改变状态。答复与取消竞争由原 owner 串行判定” | 旧交付binding应拒绝；取消/到期后不因重连复活；已经消费的结果不撤销 |
| 同文件`:467` | “command 停止接纳、失效未消费等待、排空已开始操作” | 原operation取消、执行owner卸载/失效由原signal传播并失效等待，D最后检查禁止新工具启动 |
| 同文件`:469` | “断连只影响答复交付，等待是否继续由 owner 的期限规则决定”；“替换仅绑定新 scope，旧等待要有显式迁移与持久确认能力才可交接。未声明期限时不隐式到期。” | UI掉线保留同进程原等待，由owner期限处理；执行owner换代/跨重启交接需显式迁移与持久确认，现有内存重绑不证明该能力 |
| `docs/architecture/module-responsibilities-review.zh.md:144` | permission/interaction 运行断连：“等待/取消按 host 规则” | 与ME469一致；不存在WebSocket必取消的专项权威原文 |
| `docs/plan/phase-0-work-items.md:145`（P0-14摘要完成条件） | “原request/session/binding/generation断连失效” | 必须依上述权威细分何种binding/owner，不能将摘要解释为UI断线取消所有turn |

现有 `GatewayInteractionCoordinator.disconnect` 只使当前交付binding失效；`InteractionReconnect.reconnect` 要求previous binding精确匹配、next generation递增，再重新附着同进程同owner原pending request。这不是重建旧Promise或将旧执行移交新provider。`GatewayWsConnection.permission_decide` 有意支持与运行turn socket分离的SDK permission resource；未提供binding的可信host/resource调用不能一律解释为旧UI答复。旧binding拒绝仍由 `GatewayPermissionBus.consume → InteractionReconnect.isCurrent` 执行。

当前未发现两份权威原文的真实矛盾，不提交新裁决，也不采用UI disconnect一律取消。D.md现有联合表“真实connection disconnect”应在联合验证前区分：(1) UI交付断线：旧binding拒绝、新binding只重附着仍有效的同owner等待；(2) 执行owner取消/退出/代次失效：原signal取消、pending失效、迟到allow不得启动执行；(3) 跨owner/跨进程持久交接：现有内存重连不认证，明确未实现/不可恢复。E通过本文件向协调者/D交付，不跨聊、不改D测试。真实WebSocket重连2项、coordinator2项、permission hook/bus9项合跑 **13/13**，未改既有重连断言；先前TCP pending permission/capability重连选择 **3/3**。这些不替代D真实工具/文件零副作用和持久交接联合证据。

P0-08断连期限接线登记：已登记 `AgentLoopSidecarOptions` 仅加本地可选 `disconnectGraceMs?: number`（正整数，默认不设置）；支持resume的原operation断连后仍按原operationDeadline/显式owner取消/close处理，只有宿主显式配置才增加断连grace期限。非resume EOF取消原controller，不新增请求或重执。撤去开发中临时硬编码30秒grace，不将terminal replay TTL误当active permission owner期限；无新wire字段。

P0-08 E23实施前兼容登记：同一已登记server/moduleRuntime/test，增加本地可选 `terminalRetentionMs`（默认30000）与 `maxOperations`（默认4096）。终态实际退出后固定TTL，不由ack/resume延长；到期清request映射、stream connection/delivery/replay/observation，原 `ModuleOperationHost` 将原记录压缩为最小过期身份（run/operation/request IDs），不是新registry/历史/业务事实。过期execute=`OPERATION_EXPIRED`、status=`REQUEST_EXPIRED`、resume=`CURSOR_EXPIRED`，均不得重做；原owner仍为业务核对来源。最小身份在当前server实例全生命期有界保留，到maxOperations拒绝新身份=`OPERATION_CAPACITY_EXCEEDED`，需显式更换server进程并由宿主ledger先核对旧业务；不能为腾空间忘记身份后重执。该明确接纳上限是有界防重的代价，不声称无限期服务或跨进程防重。close排空后清全部本地记录和计时器；未退出active operation不得按terminal TTL释放。`streamReplayStore`只增加被动clear以供其原server owner关闭，不改wire/schema。不修改A ledger，不把本地状态当持久收据。

P0-03 A恢复交付已读（不是继续等待A）：A.md现已交付validated restore/排他writer及170项+后续16项证据。E登记已分配的 `ProjectSessionFactory.ts`、`tests/cli/project-session-factory.spec.ts` 删除旧 `transcriptWriterState` 覆盖，改为完全消费 `storage.restore()` 的validated cursor。剩余准确公共边请求：`GatewaySessionRecreator` 在 `src/gateway/SessionRouter.ts` 当前只传 `previousSession`，`AgentFactoryProvider.replace` 在新factory完成后才dispose旧Handle；Session.dispose只关闭TurnRunner而不释放storage锁。需协调指定 `SessionRouter.ts` 与 `src/cli/createLocalGateway.ts` 的可选第三参旧Handle（或本地await oldHandle.dispose回调）唯一writer，由E factory先snapshot，再await原Handle完整drain/dispose，最后建新storage。旧Handle失效后新建失败必须显式失败，不复用disposed实例。不能只调用previousSession.dispose冒充已释放storage、不能从内部字段偷取storage/另建session→handle索引。此请求只阻断完整native reload交接，E先独立消除旧snapshot覆盖；未改这两个待协调公共签名。

收到随后协调者明确“消费旧Session/storage实际排空close后再建新owner；replacement/fork/delete入口由E消费”授权，前述接线开始执行。准确新增E writer `src/gateway/SessionRouter.ts`、`tests/gateway/session-router-lifecycle.spec.ts`，并消费已登记 `ProjectRuntimeRegistry.ts`、`createLocalGateway.ts`、`ProjectSessionFactory.ts`。兼容签名为 `GatewaySessionRecreator(context, previousSession, releasePrevious?: () => Promise<void>)`；旧双参factory仍兼容。原router提供原Handle.dispose的精确回调，由native factory在snapshot之后、任何新storage创建之前await；无回调的直接recreate明确拒绝，不能假报锁已释放。失败后若旧Handle已失效，router删除该旧cache/registry，不重新提供disposed handle。其他自有双参recreator保持其原热替换语义。此本地回调不进入wire，也不改变AgentFactoryProvider/AgentHandle公共合同。

replacement/fork/delete消费实施前登记：E新增 `src/cli/GatewaySessionHistoryBundle.ts`、`src/web/server/replaceLastTurn.ts`、`src/web/server/forkSession.ts`、`src/gateway/client/GatewayTurnReplacementCoordinator.ts`、`GatewayTurnReplacementCoordinatorPort.ts`、`tests/gateway/gateway-turn-replacement-coordinator.spec.ts`、`tests/cli/gateway-session-history-bundle.spec.ts`、新 `tests/cli/E-phase1-native-session-admission.spec.ts`。仅临时storage restore后在文件事务前释放writer、source/target finally释放、Gateway delete先关闭原Handle再validated restore且finally dispose；fork/read消费A的原身份/坏历史验证。replacement accepted_input期间不能关闭正在运行的自身Handle：native coordinator保留已accepted标记，新增本地可选 `completeSubmit?(sessionKey,runId): Promise<void>` 在原pump实际退出后关闭原Handle再finalize；旧自定义coordinator无此能力保持兼容，不改wire。当前prepare原入口已close old session；post-finalize下一次创建仍显式storage.restore，绝不继续旧writer。不能把锁冲突警告后丢弃pending当成功。本地全链测试不继承A验证。

## 基线与实际 goal

目录 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`；branch `standalone_alpha1_clean_1009`；HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`。启动时生产/测试/规范有既存 staged 改动，`pnpm-lock.yaml` 有 unstaged 改动，审核及计划目录 untracked，全部保留。适用根 AGENTS 和 `/Users/a1/.codex/AGENTS.md` 已读，按 execution-discipline 执行。

首次 get_goal 返回旧审核 objective：完成 E 组 M09/M17/M19–21 及 X10/11/12/13/15 的逐模块/类/函数/行审核与契约验收，只读生产及测试、审核文档限定 E 目录；status=`paused`。依据用户已批准的修订完成标准及 E 审核 README/coverage/issues/evidence 的实质处置，审核完成允许最终结论为不满足或证据不足，旧审核实际工作已完成，故调用 update_goal(complete) 成功；不是实现通过。返回累计 tokensUsed=19715016、timeUsedSeconds=45786（约12小时43分钟）。历史审核文件不改。

随后 create_goal 成功，status=`active`，无预算、无模型改动。新 objective：保留本目录 dirty，完成 E 分配 P0-08–10/12 及 P0-11 Hook 侧的有界实现与适用定向验证，先10；仅授权 P0-01–18 的 E 分工及28准备/30相关裁决。登记唯一 writer/兼容/依赖/交付；公共类型先协调、跨域未分配不写；保留 unknown、Host Transcript/ContextStore owner、真实排空、单次终态、API v2，不建第二权威 store/registry/retry/history。分配子项实现和适用验证完成才 complete；关键缺证不算通过。完成后停止，不启动19–21/32、阶段2、里程碑联合验收，不开放搜bug、不改历史台账/协议、不提交推送部署、不写共享 dist。

## 分配与来源

| 子项 | 精确来源 | 当前行动/依赖与交付 |
| --- | --- | --- |
| P0-10 MF-01–11 | [阶段0 P0-10](../phase-0-work-items.md#p0-10)、[ME模块声明](../../architecture/module-entity-contract.zh.md#模块声明)、[E逐字段及七装配边](../../architecture/runtime-review-20261016/E/coverage.md#协调复核目标与运行行为分开)；附录src-e-coverage-19/77–87等原行 | 首批。实际替换边的身份/版本/scope/owner/能力/依赖/生命周期/观测及创建前校验/逆序回滚。已有HTTP局部检查保留；各领域声明不得由 E 猜测。公共记录方案待协调；现有 binding 静态校验可独立推进。 |
| P0-08 | [阶段0 P0-08](../phase-0-work-items.md#p0-08)，E-01/03/07/18/23、C P22/P26、MP第7项/X12 | 等 A P0-02 提交边界；先准备原operation/重复TCP/EOF/retention用例，不提前改领域结果。需原owner查询、unknown传播、重发不重做、资源有界。 |
| P0-09 | [阶段0 P0-09](../phase-0-work-items.md#p0-09)，A-GATEWAY-001、E-05/06/12、SDK/X11/X15 | 等04/07/08；保留projectKey、显式gap、已知终态不被尾错覆盖，同业务事实。不得启动通用实体目标 P0-21。 |
| P0-11 Hook侧 | [阶段0 P0-11](../phase-0-work-items.md#p0-11)及L329分工，E-02/08/09/22、LU/EXT | 消费适用P0-10装配边；AsyncHookRegistry旧代、serial取消、共享bus原owner、实际async drain；bail/全scope一次性先补证。LoopPluginRuntime归B。 |
| P0-12 | [阶段0 P0-12](../phase-0-work-items.md#p0-12)及L330分工，E-04/11/14/15/16/17/24/26、A-DISPOSE/HOST | 消费10。E Handle/Gateway/资源/SDK侧 stop→cancel→真实drain→dispose、逆序rollback及迟到初始化。A的TurnRunner/AgentSessionRuntimeBundle不写。 |
| P0-28准备/30适用项 | [阶段0 P0-28](../phase-0-work-items.md#p0-28)、[P0-30](../phase-0-work-items.md#p0-30)、[总表](README.md)、[里程碑裁决表](../milestone-1-reliable-and-traceable.md#p0-30逐项裁决与阻断对象) | 只准备Node/pnpm、独立构建、旧SDK/peer/真实传输可用条件。MC-03/05、安全规范缺原件只阻断相关声明，不泛化阻塞。无真实provider/部署验收。 |

保留63单元/126检查点、X01–15、UNI01–08及四场景的历史责任与结果；本文件记录阶段1实际增量，不改原失败或宣称整组通过。

## 已登记可执行文件

以下在 E 已明确分配域内，具体修改前读取既存变化；不写整目录、不抢占其他组测试文件。

| 文件 | P0/用途 | 状态 |
| --- | --- | --- |
| `docs/plan/phase-1/E.md` | 全部分配、goal、来源、兼容/交接与验证 | 已创建 |
| `src/composition/runtimePorts.ts` | 10：现有HTTP binding在任何适配器构造之前按已有slot契约校验；不改公开签名 | 已登记，可执行 |
| `tests/composition/runtime-ports.spec.ts` | 10：非法contract/transport/method和合法兼容测试；保留原测试 | 已登记，可执行 |
| `tests/composition/http-module-runtime.spec.ts` | 10：两条stream故障用例提供契约必需prepare方法，故障仍仅注入stream；不改unknown断言 | 已登记，可执行 |
| `src/composition/domainPorts.ts` | 10：skill/knowledge既有契约的创建前校验，无新类型/签名 | 已登记，可执行 |
| `src/agent/modules/transport/AgentLoopDeploymentProfile.ts` | 10：agentLoop选中binding创建前校验，保留legacy env选择 | 已登记，可执行 |
| `tests/cli/agent-loop-deployment-profile.spec.ts` | 10：binding非法声明提前拒绝及旧形状兼容 | 已登记，可执行 |
| `tests/extension/E-phase1-hook-lifecycle.spec.ts` | 11：E-02/08/09/22确证回归准备，消费装配前不实施Hook修复 | 已登记，仅准备/执行原失败回归 |
| `src/extension/hooks/execution/AsyncHookRegistry.ts` | 11 E-02：旧句柄释放仅删除本代注册，无公开签名改变 | 域内无依赖修复，可执行 |
| `src/extension/hooks/execution/HookRuntime.ts` | 11 E-09/22：串行边界停止准入、已接纳run先排空再释放registry，不改执行器语义/公共签名 | 域内无依赖修复，可执行；共享bus归属接线另核对 |
| `tests/cli/model-provider-runtime-lifecycle.spec.ts` | 12：E-14合法同步disposer失败仍调用其余owner的回归准备 | 已登记，仅准备/执行原失败回归 |
| `src/cli/ProjectRuntimeResourcesBundle.ts` | 12 E-14：隔离每个已登记disposer的同步/异步失败，继续并等待所有owner；无Port/格式变化 | 域内无依赖修复，可执行；全树装配认证待10 |
| `src/cli/ProjectRuntimeResourcesBundle.ts`、`tests/cli/model-provider-runtime-lifecycle.spec.ts` | 12 E-15：acquire至release交付之间marker mkdir/write失败释放原lease；保留主错及清理错误。测试刚在已登记文件补入，本行补明确子项 | 域内创建失败回滚，可执行；不改D provider/Lease |
| `src/cli/ProjectSessionFactory.ts`、`tests/cli/project-session-factory.spec.ts` | 12 E-17：admission阶段storage回滚所有权，移交resume后由原owner清理；聚合prepared/storage清理失败 | E的Gateway session assembly域内修复，可执行；不改A storage/Transcript/收据接口 |
| `src/gateway/client/InProcessGateway.ts`、`tests/gateway/gateway-turn-completion-fence.spec.ts` | 12 E-04：非必需post-turn回调同步/异步异常隔离，必须release/producer ended；保留已知终态 | E Gateway域内修复，可执行；不改公开Port/wire签名，不消费未定提交新边 |
| `src/cli/SessionInteractionBundle.ts`、`tests/extension/E-phase1-hook-lifecycle.spec.ts` | 11 E-08：现有构造参数不变，注入bus视为借用；composition在三个runtime都drain后释放它，runtime自有订阅独立释放；新建默认bus仍runtime拥有 | E既有装配所有权修复，可执行，无新增公共字段/签名；不同于待协调完整manifest |
| `tests/cli/session-interaction-bundle.spec.ts` | 11 E-08：实际SessionInteractionBundle/AgentRuntimeScope验证三runtime共享bus排空、child先释放、attach失败回滚；消费既有生命周期接口 | E唯一writer，修改前登记；不改scope公开接口 |
| `packages/sdk/src/client.ts`、`packages/sdk/src/hook-server.ts`、`packages/sdk/src/mcp-server.ts`、`packages/sdk/test/E-phase1-initialization.test.ts` | 12 E-26：初始化各await续体受timeout/abort/close停止约束；late Hook/MCP发布回滚；start/close同代排空，不改变公开签名/wire/unknown | E SDK域内唯一writer，修改前登记；真实localhost listener及注入transport切点验证，不冒充正式Gateway联合验收 |
| `packages/sdk/test/transport.test.ts` | 12 E-26：原“未开始query先abort却创建并submit”断言与已批准停止语义冲突；改验未开始不启动，另保留已开始abort/delete行为 | E测试唯一writer，修改前登记；不弱化已提交turn取消/SessionEnd验证 |
| `tests/composition/E-phase1-public-host-lifecycle.spec.ts` | 12 E-24：C registry修复后的实际active model Port→public runtime adapter→真实HTTP断连/未消费/在途排空验证 | E consumer测试唯一writer，修改前登记；不写C registry或模型协议 |

后续08/09/11/12只在实际定位对应子项后追加准确文件清单，再写实现/测试；不能以本表包名授权任意文件。

## 公共边界协调请求（等待分配/确认）

2026-10-19 07:10 UTC 总表及协调者本会话指令已确认下列moduleAssembly/index/测试方案；ProjectRuntimeRegistry/LocalGatewayLifecycleBundle/createLocalGateway归E，E16 stop/cancel/drain本地接线获批；protocol/AgentTurnCapabilities/dispatcher模型context与terminal-close归E，先公布准确可选签名供C消费。A唯一writer SessionRuntimeBundle/createAgentSession，A02仅解锁、尚未交付。不再将这些已获批边当等待原因。

新增准确文件登记（修改前）：`src/cli/ProjectRuntimeRegistry.ts`、`src/cli/LocalGatewayLifecycleBundle.ts`、`src/cli/LocalGatewayBootResources.ts`（实际生命周期接线在此，createLocalGateway已传同registry实例，无需为改而改）、`src/agent/sub/BackgroundSubagentRuntime.ts`（原后台owner的shutdown停止准入并返回真实drain）、`tests/cli/local-gateway-lifecycle-bundle.spec.ts`、`tests/cli/model-provider-runtime-lifecycle.spec.ts`；P0-12 E16，覆盖background/observer及retired generation，不提前释放project/provider。

P0-15准确可选签名交付给C/B：`src/agent/loop/AgentTurnCapabilities.ts` 的 `ModelRequestMaterializationPort.materializePreparedRequest(prepared: PreparedModelInvocation, request: CanonicalModelRequest, context?: ModelExecutionContext): CanonicalModelRequest | Promise<CanonicalModelRequest>`。第三参数仅host本地，沿既有context.abortSignal/operationDeadline；旧双参实现/调用兼容、API v2/wire无新增字段。C在其hostModelModule/router适配消费与转传，不能用第三参数覆盖原prepared的scope/generation身份；E dispatcher在既有call execution恢复context后传第三参数。`protocol.ts`已有ModelExecutionContext足够，无需为签名新增wire类型。登记E唯一writer `AgentTurnCapabilities.ts`、`sidecarDefaultModuleDispatcher.ts`及将新增的 `tests/agent/modules/E-phase1-model-dispatcher.spec.ts`（P0-15/16：context、terminal/close幂等和实际return失败）。

P0-10的完整记录需要共同消费的结构。请求协调者确认下列方案及各owner交付记录后，E才写公共新类型/导出或修改共同调用边：

- 拟新增 `src/composition/moduleAssembly.ts`，通过 `src/composition/index.ts` 导出 host 内部装配记录/校验/事务入口；对应 `tests/composition/module-assembly.spec.ts` 由 E 唯一写入。无wire/config/持久格式变化；原CoreModuleBinding、HTTP manifest、v2 peer不增加必填字段。旧peer沿用原契约/方法握手，不能据此认证未声明安全能力。
- 记录由可信host选中：moduleId、contract+contractVersion、implementationId、scope+instancePolicy、provides/requires（Port/能力及精确版本、provider绑定）、required/optional（含缺失默认）、safetyCapabilities/alternatives、owner/state（领域字段与持久owner/投影来源）、lifecycle（activate/ready/stop/drain/dispose/rollback）、observation（producer/实体/查询scope/gap）。属于domain声明，不能接收SDK/模型覆盖host绑定。
- 校验纯函数先于任何create：记录完整性、唯一实例/owner、依赖版本/所选provider、必需/安全能力、无环及显式可选默认；安全缺失拒绝，不选择宿主fallback。实例按拓扑创建，失败按逆序await清理已创建项、保留主错并聚合清理错。不形成运行中第二registry/store；返回记录/实例仅是装配scope所有者持有的快照。
- 领域owner交付其真实替换边的contract/version、能力/owner/state/生命周期声明与消费位置；E不替B/C/D编造声明。A的 `AgentSessionRuntimeBundle.ts`、`createAgentSession.ts` 等共同创建入口需协调唯一writer/调用点后才能接入。D的execution world/SessionExecutionProvider内部及MC-03字段暂不改。
- 该请求只阻断公共记录及跨域接线；现有binding创建前校验、28准备、现有行为测试定位继续。不要求新增协议字段，不将每个M插件化；不以公共类型单测替代真实入口接线。

P0-12剩余边交接：E-11的Session/Loop/Transcript释放树由A的SessionRuntimeBundle与createAgentSession接线消费，待A02及唯一writer确认，不由E直接写A文件。E-16需要LocalGatewayLifecycleBundle在provider drain前调用ProjectRuntimeRegistry原owner的“停止新后台绑定并取消/排空background+observer”，不能提前dispose整个project。拟在registry与bundle的本地options增加该生命周期方法并在createLocalGateway唯一writer接线；这涉及共同创建边，待协调确认上述三文件writer/兼容后实施。E-24 provider未启动stream lease已由C修改registry，E继续验证public-host真实HTTP窗口，不把C局部测试继承为E通过。

## 验证与交接

计划使用Node22/pnpm10.32.1，先核对顶层和`pnpm exec node`；源码定向`tsx --test`，编译到E独立目录（不写共享dist）。每项记录实际命令/退出结果、fixture与真实传输界限；缺少旧peer原件或独立证据如实列缺，不用旧728/旧审核PASS当本次通过。

### 第一批实际结果

- 工具链：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --version` 与 `corepack pnpm exec node --version` 均v22.23.3；`corepack pnpm --version` 10.32.1。本轮无安装/锁文件修改。
- 已实现：runtime三slot在任何Port构造前校验所有选中HTTP binding；skills/management/knowledge与AgentLoop binding工厂沿既有slot契约检查contract/transport/required+unknown methods及空implementationId。API/wire/config不变，native/disabled/legacy env形状保留。这仅补已知创建前门禁，不等MF完整记录/依赖图/rollback已交付。
- 首轮`runtime-ports.spec.ts` 5 pass/1 fail：校验参数spread读取tools getter，新测试捕获提前读取描述符；改为只读取contract/transport/methods后通过。未丢弃首失败。
- 联跑两个composition文件首轮20 pass/5 fail：三条工具unknown用例分别期待旧结果或旧取消文本，当前dirty `hostToolPort`抛RESULT_UNKNOWN；未修改其断言或跨域实现，交B/D P0-07与E P0-08适用时核对。另两条stream用例只有stream无契约必需prepare，已补合法prepare握手/响应，仍只在stream断连/取消；补fixture时初次误读body.operation导致2 fail，改为既有payload.operation后通过。
- 最新定向命令：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsx --test --test-name-pattern='runtime module assembly|composed ToolPorts|unknown model, tool|manifest mismatch|external Model stream|domain module factories|agent loop binding|unknown skill and knowledge|complete management|management and citation' tests/composition/runtime-ports.spec.ts tests/composition/http-module-runtime.spec.ts tests/cli/agent-loop-deployment-profile.spec.ts`：exit0，15/15 pass。包含真实localhost HTTP与fixture模型/工具，不是官方provider或完整旧peer认证。
- 独立编译：`corepack pnpm exec tsc -p tsconfig.json --outDir /tmp/pilotdeck-phase1-E-build --incremental --tsBuildInfoFile /tmp/pilotdeck-phase1-E-build.tsbuildinfo` exit2，D-sidecar测试ModuleRequest/回调返回/events类型、既有E-observation readonly写入和SDK entities缺文件等阻断（未改这些文件）。缩小到本批三测试入口、相同target/module/strict/skipLibCheck等选项输出 `/tmp/pilotdeck-phase1-E-focused` 仍exit2：`src/model/providers/ModelInvocationProviderRegistry.ts:161` AsyncIterable不接受next属性（C当前域）；不代改。输出独立、未写共享dist。不得报告TS通过。
- P0-28：当前SDK/peer源码存在，SDK旧冻结发行版未指定/未定位，不以HEAD工件或旧dist冒充旧版；stdio自动选源码tsx，真实TCP/stdio已有专用test入口但当前尚未本轮运行。上述独立编译失败阻断built新旧兼容认证；不启动29。
- Hook准备：新增 `E-phase1-hook-lifecycle.spec.ts` 对E-02/08/09/22四个原问题的预期合同回归；`tsx --test tests/extension/E-phase1-hook-lifecycle.spec.ts` exit1，0 pass/4 fail，分别实测旧句柄删新代、borrowed bus关闭后无事件、第二callback仍启动、late async run rejected。没有todo/skip或弱化断言；修复未实施，待10的对应装配前置。`tsc --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --esModuleInterop --skipLibCheck --types node --outDir /tmp/pilotdeck-phase1-E-hook-prep tests/extension/E-phase1-hook-lifecycle.spec.ts` exit0；仅Hook准备入口编译通过，不覆盖全组。
- 12准备：`tsx --test --test-name-pattern='E-14 synchronous' tests/cli/model-provider-runtime-lifecycle.spec.ts` exit1，0 pass/1 fail；custom-router合法同步dispose抛错后world调用0（期望1），真实Gateway/Registry资源装配，model/world为无网络fixture。未实施12修复；该原失败回归与Hook四失败均保持显式失败，不是当前通过。

### 当前精确交接

本轮依赖纠正：此前将11/12所有域内修复都等待10过宽。按总表“适用装配边”及B/D当前推进方式，Hook内部identity guard、串行admission和真实run排空不依赖未确定公共manifest结构，可先修并定向验证；不能据此认证10或11全包/真实consumer集成。共享bus所有权须核对实际composition释放后再改。

1. 协调者确认P0-10公共记录结构/兼容方案及 `moduleAssembly.ts`/index导出唯一writer；分配 `createAgentSession.ts`、A的 `AgentSessionRuntimeBundle.ts` 等创建前接线责任。确认后E实现完整校验与逆序事务，不能只保留既有slot门禁就交付10。
2. A/B/C/D按真实替换边提供领域contract/version、scope/owner、必需/可选/安全能力及生命周期/观测声明；尤其D安全能力不依据缺失sandbox规范猜测，C模型prepared/attempt与B输入边不由E替代。C的materialize可选context和dispatcher terminal/close请求已从C.md读到，待共同签名协调，不自行写公共协议。
3. A P0-02/04与B07交付未确认，故08/09尚未进入实现；11/12消费适用10边界，当前只准备5个原失败回归。需恢复这些子项时先登记准确实现文件与消费的已验证前置。
4. 编译阻断、三条工具unknown用例及旧peer原件缺失分别处理，不能合并为环境skip或产品通过。当前没有新语义冲突需用户裁决；缺实现继续按P0-10实施，公共方案协调只约束其相关接线。

### 第二批实际结果与当前状态

- 依赖已纠正：11/12域内无公共接口修复已实施，不再仅为准备。历史首失败保留在上节，不表示当前测试仍失败。P0-10公共装配方案及E16/模型context writer在07:10 UTC已获协调确认，开始实现；A02解锁不等已交付，08/09提交consumer仍等实质交接。
- P0-11 E02/09/22：AsyncHookRegistry以存入的独立snapshot比较旧句柄（同输入对象再次注册也隔离）；HookRuntime每个serial hook前检查取消/停机，等待callback与实际inFlight run后释放async registry。E08：借用bus由composition拥有，订阅仍由caller scope/bus拥有，主runtime drain结束不提前移除共享订阅；SessionInteractionBundle单scope清理先撤销handlers/permission registration，三个runtime都settled后释放bus，attach失败也执行该回滚。新增实际composition两测首次0/2（子runtime response丢失、attach失败bus仍活），修复后通过；中间旧attachment测试曾因draining与disposed时点文本失败，最终验证停止准入而非同步完成。
- Hook/composition最终三文件 `tsx --test tests/cli/session-interaction-bundle.spec.ts tests/extension/E-phase1-hook-lifecycle.spec.ts tests/extension/callback-hook-executor.spec.ts` 21/21，exit0。后续连同command-hook、Gateway hook projection/permission及下述资源测试10文件69项全部通过（dot输出69个），exit0。Gateway hook projection会尝试不可用localhost标题provider并日志跳过，不是官方provider成功。
- P0-12 E14：每个disposer包为callback并allSettled隔离同步/异步错误；E15：lease.acquire后marker mkdir/write失败await原lease.release，清理失败保留原错cause和AggregateError。E17：admission前storage仍由factory拥有，失败分别清理storage/prepared；构造resume参数后才转移，避免重复dispose。E04：必须workspace/observation release完成，post-turn非必需维护尾错sync/async只诊断，不覆盖已确认terminal。资源首轮E14/E15/E17及E04失败已实测并保留，当前资源全文件和Gateway fence通过，不等A Session/Loop释放树交付。
- E26：Query初始化每个connect/session/prompt/model等await后检查停止；未开始或初始化中abort不再先submit；保留timeout=result_unknown。HostedHookServer/MCP close等待同代pending start并关闭，再允许显式新start；late hook发布及Query本次新启动MCP失败补偿回收，已有caller-running MCP不误关。6新增测试首次0/6，修复后扩大22/22；中间MCP GET fixture预期405而实际406修正，started abort fixture需包含实际runId。原未开始abort却期待submit的测试拆为未开始零startup与已开始abort/delete两个行为，未弱化后者。新增17项时与既有transport完整文件合跑139/139；最后只新增5个测试（无生产变化）后E26 22/22，exit0。真实localhost listener，Gateway为注入transport/既有fake WS；正常SessionEnd正式组合仍待适用验证，不能宣称任意caller callback已drain。
- E24：C已修复registry未开始stream取消/return释放；E新增actual active model ports→public runtime adapter→真实localhost HTTP两测，before-response disconnect和active-stream disconnect均确认原signal取消/provider释放一次，2/2。测试provider为fixture，无外部模型。未消费无signal discard和HTTP invalid-response等剩余边不据此关闭。
- 编译：本批7入口（public-host、interaction、project factory、resource lifecycle、Gateway fence、Hook回归、SDK初始化）按strict NodeNext/ES2022/JSX设置输出 `/tmp/pilotdeck-phase1-E-current` exit0；SDK新增22项前编译 `/tmp/pilotdeck-phase1-E-sdk` exit0。编译初次捕获新测试readonly facade和catalog字段缺失，修正测试形状后通过。此前全仓编译失败仍为历史结果，未复跑全仓，也未写共享dist。
- E16刚开始：实际LocalGateway registry后台background/observer回归首失败显示provider在两run尾部drain前已释放；改为原background owner shutdown拒绝新start且返回真实done，registry含retired generation owner，LocalGateway provider drain前启动并await后台取消排空。该定向1/1通过，尚需停机组合/retired/pending/失败等适用验证。

当前：P0-10及全组未完成。正实现已批准装配事务；模型materialize可选context已公布给C，E dispatcher已转传，不继承C测试为联合通过。E16继续验证；A02/04及B07完整交付未确认，08/09依赖仍未满足。E11由A正式Session/Loop资源树接线，E按实际consumer复验；不启动19–21/32或联合里程碑，不提交推送部署。无需跨会话发消息，协调者轮询本文件。

### 第三批接口交付及继续实施登记

P0-10 D声明消费登记：已登记 `ProjectRuntimeResourcesBundle.ts`、`tests/cli/model-provider-runtime-lifecycle.spec.ts`，在任何project资源创建前调用D的 `validateSessionExecutionModule` 验证已选provider；每次真实session lease获取前用原session/generation记录选中provider/lease及probe如实报告的capabilities。optional fork/delete缺失显式provider_unavailable，不赋予未报告隔离能力。未定义安全profile不猜requirements；安全规范/实际Linux缺证仍保留，不能把host装配版本1当隔离认证。

P0-12 E24准确新增生产文件 `src/composition/publicHostHttpTransport.ts`（E composition transport owner），测试仍 `tests/composition/E-phase1-public-host-lifecycle.spec.ts`。仅补provider已返回stream、HTTP status/header校验失败且尚未移交pipeline的原body回收，真实HTTP 502验证原lease释放；不改provider记账或响应分类。consumer未消费且无signal场景用显式return验证，不承诺丢弃任意对象可被GC自动drain。

P0-10 M17生产消费：已登记 `src/agent/modules/transport/AgentLoopDeploymentProfile.ts`、`tests/cli/agent-loop-deployment-profile.spec.ts`，添加host选中deployment factory记录并在构造connection/runner factory前纯校验。scope是process内可并行的factory选择，runner仍session实例/每turn连接；不将factory的scope误报为全局session单例。未知自定义command只标记host-selected入口，不冒充已验证远端实现或API握手。

P0-10 M19/M20新增准确登记：`src/agent/runtime/observation/TraceStore.ts`、`tests/composition/E-phase1-trace-assembly.spec.ts`（E唯一writer）。只为实际选中JSONL sink/RuntimeObservation和trace/query来源建立host内部声明及IO/构造前校验；版本为host装配版本，原数据schema/持久记录/查询输出不变。现有scope混合/producer水位/loss等19–21/32问题明确为观测gap，不在本次声明中虚报修复或启动后续阶段。

P0-10生产消费登记：已登记E唯一writer `src/cli/SessionInteractionBundle.ts` 与 `tests/cli/session-interaction-bundle.spec.ts`，在任何bus/executor/runtime构造前校验本scope真实选中的shared bus/main/config/file runtime记录。记录只描述E自己的Hook实现和现有ownership，不替A/B/C/D声明；同步构造使用纯校验，原scope effect仍负责真实排空和释放，不创建第二生命周期树。完整Session入口由A继续接入。

P0-14取消/关闭的准确新增登记：`src/gateway/permission/GatewayPermissionBus.ts`、`src/gateway/permission/createGatewayPermissionHook.ts`、`tests/gateway/permission-hook-lifecycle.spec.ts`，E唯一writer。仅修allow消费至续体之间原signal取消后不得remember/allow，以及bus dispose后停止新register；不改变待裁的disconnect/reconnect策略、wire或ToolRuntime。原registration仍按原request exact handle清理，不建第二registry。

P0-10 公共入口已交付：`src/composition/moduleAssembly.ts`，从 `src/composition/index.ts` 导出 `ModuleAssemblyRecord/Definition/Instance`、`validateModuleAssembly(records)`、`assembleModules<T>(definitions)`。前者纯校验返回拓扑记录，后者返回 Promise<{records, instances: ReadonlyMap<string,T>, dispose(): Promise<void>}>。Definition 为 `{record, create(dependencies): Instance | Promise<Instance>}`；Instance 为 `{value, activate, ready, stopAccepting, drain, dispose}`，各生命周期返回void或Promise<void>。factory返回前的部分获取由factory自己回滚，成功返回立即进入装配回滚树；activate/ready失败也释放该实例。A可在其唯一writer入口消费，不要求公共同步factory整体改异步；同步入口可先纯校验、实际异步资源由原scope接管。领域记录由原owner填真实值，缺声明不猜测。

已实现创建前完整记录/依赖版本方法/重复authority/能力/环校验及逆序rollback；装配13项与public-host两项合跑15/15，strict独立编译 `/tmp/pilotdeck-phase1-E-assembly` exit0。尚无生产入口消费，不能关闭P0-10。继续在已登记assembly及测试文件固定记录快照、限制factory依赖为声明项、先全体stop再逆序drain/dispose；E16在已登记resource lifecycle测试补真实provider lease、旧代/多project与pending覆盖。模型dispatcher完成terminal/repeated close/failure传播，新3项与D drain及model-port合跑19/19；尚待本次strict编译及在途pull/failed terminal补证。

P0-14具体语义需协调：`GatewayInteractionCoordinator.disconnect` 在permission/elicitation pending时preserveTurn，`GatewayWsConnection.handleClose`依此保留turn；`InteractionReconnect` 将原pending request重新绑定新connection generation。`gateway-interaction-coordinator.spec.ts` 和 `bridge-interaction-reconnect.spec.ts` 明确验证permission重连后可由新binding答复。P0-14要求“原request/session/binding/generation断连失效”，D.md联合表也要求真实disconnect立即原signal取消、execute=0。建议仅permission在disconnect失效并取消原turn，elicitation沿既有reconnect；备选保留permission重连则必须协调修改P0-14完成条件。此为现存行为与目标冲突，暂不改断连策略，不新增pending registry；只阻断disconnect子义，原operation取消及stop/drain仍可独立接线。

### 第三批实际结果

最终8入口strict独立编译 `/tmp/pilotdeck-phase1-E-final` exit0（A并行修复泛型转换后），未写共享dist。进入P0-08登记E唯一writer：`src/agent/modules/transport/agentLoopSidecarClient.ts`、`agentLoopSidecarServer.ts`、`moduleRuntime.ts`、`streamReplayStore.ts`、`tcpAgentLoopSidecarServer.ts`、新增 `tests/agent/modules/E-phase1-transport-operation.spec.ts`。先E01消费A typed unknown边界，再E03/07/18/23准入/释放；沿既有v2字段，不改wire/Transcript格式、不新增业务registry/retry。`sessionOperationLedger.ts`恢复冲突A已提出writer请求，E不同时写；已知终态查询保持原owner。D-sidecar-unknown-failures只消费、不改其测试。

- assembly从13扩大14项：声明structuredClone深冻结，factory只获声明依赖；dispose先全部stop再逆拓扑drain/dispose，错误继续聚合。原snapshot可在factory中改变但不影响已校验记录。生产消费现有SessionInteractionBundle（shared bus及实际选择main/config/file）、TraceStore sink/observation/query来源、AgentLoopDeployment factory及SessionExecutionLease边，均构造/IO/acquire之前校验。A已实际消费接口并在其SessionRuntimeBundle/createAgentSession接入自己的记录和Loop释放树。完整七装配边仍有缺项，不宣布P0-10完成。
- E16三项通过，新增真实provider registry acquire/release持有、retired generation、两个project当前代、pending未启动、failed task和重复shutdown。local dispose在原任务尾部排空前不释放provider；未使用外部模型，未冒称真实后台AgentLoop全链已验。
- dispatcher首次3/3失败后修复terminal重拉/close并发等待/cleanup失败；扩大失败terminal、在途pull及cleanup yield、legacy whole-stream同终态、pending prepare关闭后迟到发布。pending prepare先实测失败，再等待已接纳model calls且拒迟到prepare/materialize发布。新7项与D drain/旧model-port/C facts合跑58项（执行时C facts增长，dot输出58）exit0；保留原accounting wrapper、usage/retry/settlement语义。
- P0-14取消子义两项首轮0/2：allow已consume、signal取消续体仍allow+remember；bus disposed仍可register。补原signal续体检查及bus admission封闭后，权限/roundtrip/resource/lifecycle五文件41项exit0。disconnect重连语义仍按上节待裁，不混报通过。
- E24扩展真实HTTP invalid-status/content-type，首轮2取消（失败后fixture finally等待未释放lease）修正fixture显式return后准确0/2，provider dispose=0。HTTP transport在移交pipeline前记录原body，校验拒绝时return/cancel并排空，四窗口4/4。无外部provider；无signal且caller纯丢弃body没有可承诺自动释放。
- TraceStore声明与原trace测试6/6；deployment全文件9/9包含真实stdio子进程source入口和missing入口无fallback；Hook assembly/回归/事务28项通过。D provider校验新增测试初版错误认为resolve时拒绝，实际tracking wrap在createLocalGateway更早拒绝，已按实际边修正。只报告probe实际true能力，false不升格；fork/delete方法缺失有明确default，未定义安全profile仍保留缺口。
- 最终源码11文件：model-provider-runtime-lifecycle、local-gateway-lifecycle-bundle、session-interaction-bundle、module-assembly、E-phase1-trace-assembly、E-phase1-public-host-lifecycle、permission-hook-lifecycle、permission-roundtrip、agent-loop-deployment-profile、E-phase1-model-dispatcher、E-phase1-hook-lifecycle，统一Node22 `corepack pnpm exec tsx --test --test-reporter=dot ...`：91项，exit0。重复组合不累计为总独立验收。
- strict编译先捕获E新增fixture dispose联合类型、可选provider方法动态索引与一处括号错误，已修正；中间一次被并发A SessionRuntime泛型转换阻断，后续A修复后继续检查。独立public-host/trace入口 `/tmp/pilotdeck-phase1-E-public-host` exit0。最终8入口编译 `/tmp/pilotdeck-phase1-E-final` 结果随下一条追加；全仓/共享dist未动。`git diff --check` exit0。
- 最新A.md已交付02完整有序batch/live-cold确认/unknown-query传播，155项合跑及新增1项定向通过；03公共恢复writer仍待协调。E不继承为传输验收，开始核对P0-08可消费的准确原owner边，09的A04/B07依赖分别保留。

### 当前交接纠偏（追加，保留以上历史记录）

当前consumer测试实施前补准确登记：`tests/web/replace-last-turn.spec.ts`、`tests/web/replace-last-turn-storage-provider.spec.ts`、`tests/web/fork-session-storage-provider.spec.ts`。仅更新原生writer生命周期夹具与selected provider显式可替换存储夹具，保留原业务断言，补cleanup/已accepted重试和实际native Gateway准入测试，不修改A持久化类。

协调者本次通知与当前D.md已核对：D五文件联合复核 **26/26**，其中unknown **8/8** 为重叠子集，不能相加。真实localhost WebSocket bridge证明旧binding答复拒绝、新binding重新附着同owner原pending并只resolve一次；等待由原owner期限决定，未声明期限不隐式到期。ME458/460/467/469与SDK权限专项、职责卡无权威冲突。以上历史“disconnect待裁”“建议掉线取消permission/修改P0-14”均已被本节和前述07:42纠偏取代，不再作为当前阻塞；不修改旧记录。原owner取消/到期/卸载/执行generation失效仍须传播原signal并禁止迟到allow启动执行。该26项是D交付证据，fixture turn/事件不代表同一次产品工具副作用、持久收据或跨进程迁移已联合验收。

A03不再记为未交付或等待writer：A已交付validated native restore/排他writer，以及新分配的SessionList catalog原durable身份和ProjectSessionTranscriptReader full/digest坏历史只读准入；A.md新增四文件 **12/12**，此前170/170及16/16分别保留，不累计也不继承为E验收。A两文件由A唯一写，E只消费，Gateway/Factory未完成项归E继续执行。

E当前消费状态：Factory已移除旧transcriptWriterState覆盖，使用restore后的validated cursor；Router将原Handle.dispose回调传至Factory，先snapshot，再await旧owner实际drain/close，最后创建新storage，旧owner已失效的新建失败不回填disposed handle。此前Factory/Router定向组合 **20/20**；不外推真实local Gateway reload通过。fork/delete/replacement已接入部分临时storage finally释放、delete先关闭原Handle并validated restore；accepted replacement改为原pump排空后关闭writer再finalize，仍在实现和验证中。当前真实未完：fork活跃source writer关闭接线、native Gateway reload/fork/delete/replacement全链、replacement失败可恢复/迟到drain及cleanup主错保留；上一轮相关五文件出现 **9项失败、exit1**，包含旧fixture未释放native writer及provider replacement前缀不符，未据此宣称修复通过。

P0-08此前本地验证补记：E transport7、D unknown8、既有sidecar18/replay4、dispatcher7合跑 **46/46**，TCP重连选择 **3/3**，transport/client/deps strict noEmit exit0。均为原记录的本地定向结果，非本节重新运行；D后续独立复核已如上单列。E23固定terminal TTL与有界retired identity设计仍待适用审阅，不宣称整项关闭；P0-09/10/11/12其他真实未完和全组active/incomplete状态继续保留。

### C unknown公共兼容最小方案与retry裁决消费

已读当前总表“用户裁决：模型重试归属”：M12负责传输attempt、M06负责新step恢复，各用自身已有明确配置额度；仅可证明未执行或明确幂等依据允许传输重试，unknown先原owner核对，不能换requestId/新step绕过。E撤销旧retry owner待裁阻塞，仅提供必要兼容类型/信号，不增加第三重试owner或额度。usage累计/增量、冷settlement格式没有随本裁决获批。

对照C.md:142及当前未完表，以下是交协调者可直接审阅的最小方案，尚非实现交付，未写C文件：

| 准确位置/字段 | 最小兼容方案 | 唯一writer/消费边 |
| --- | --- | --- |
| `src/model/protocol/accounting.ts` 的`ModelAttemptAccounting.usageSource/usage/costUsd/costSource` | 原`usageSource: provider \| estimated \| unknown`保留；当前无证据的usage/cost字段保持缺省，不调用估价器填0；`costSource`已有string可直接写`unknown`，不需新必填或重命名 | 该文件当前未列C登记表，建议协调明确E公共类型writer；C继续唯一写accounting wrapper/Router/adapter行为 |
| 同文件`ModelInvocationAccounting`及Router aggregate | 新增可选`completeness?: { unknownUsageCount: number; unknownCostCount: number; legacyUnknownCount: number }`。前两项仅计当前显式unknown/缺金额记录，最后一项计无法证明来源的旧记录；计数按现有原记录集合计算，不新建账本。`knownCostUsd`和既有`totalCost`保持已知金额小计，0仅表示已知小计为空，不能解释为未知attempt成本为0。完整总额必须同时有completeness且三计数为0；invocation仍须原coverage=attempts，single_attempt_estimate不能认证完整attempt覆盖 | E声明公共可选形状；C在原M13 owner负责产生/冷读重建/聚合，不改变usage事件累计增量 |
| `src/router/stats/TokenStatsCollector.ts` 的`RouterCostSource/RouterStatsRecord/RouterStatsAggregate/RouterModelUsageRoleAggregate` | `RouterCostSource`追加`unknown`；显式当前unknown保留无cost，不能observe时无条件计价。`legacy_unknown`仅表示旧记录来源未知；旧金额可保留历史小计但完整性不能宣称已知。aggregate加上述可选completeness，live/cold按同一记录算法，未知token不能变成已知零token | C唯一writer整文件（含类型），E不并发写；协调通过后C直接消费本方案 |
| `src/gateway/protocol/types.ts` 的`GatewayUsageSnapshotResult`与`GatewayModelUsageRole`；`packages/sdk/src/types.ts`的`PilotDeckInvocationAccounting/PilotDeckUsage/PilotDeckModelUsageRole` | 原可选cost/usageSource透传，costSource联合追加unknown；对应aggregate/accounting新增同形可选completeness，无API版本/新必填字段；必要Gateway/SDK映射原样透传，绝不由缺字段生成完整性 | E公共Gateway/SDK writer；需协调明确上述准确类型文件后实施，C不代写 |

旧reader行为：现有JSON/SDK宽松reader会忽略新增可选字段，能继续读取旧numeric小计；旧reader不能因此认证完整金额，未消费completeness的旧展示仍是兼容但未认证完整性。新reader遇到缺completeness必须视为完整性未知，不能默认全0；旧持久记录不补伪造来源，按legacyUnknownCount暴露。若外部旧peer使用严格枚举/拒额外字段，须用指定冻结peer验证，当前无该原件，不能宣称其认证。现有Gateway请求摘要尚未声明usageSource时补可选透传，不要求旧caller新增字段。无需改变raw sink/pending JSONL格式或重写历史记录。

实施顺序建议：协调确认公共形状及E accounting/Gateway/SDK准确writer，C先实现当前unknown不估价及原stats冷/live完整性；E同步类型/透传，双方用真实0与当前unknown、legacy缺字段、mixed known/unknown、cold/live同义及旧形状回归验证。数值不累加跨轮证据，不将本方案扩为usage增量/冷logicalCall格式批准。辅助CompactionEngine仍等C列统一调用准确签名、构造点和所需writer，由协调分配；不无限等待抽象公共方案。

### Native consumer本轮实际交付

已消费A catalog/reader/native恢复，不再等待A03。Factory/Router原Handle回调已接通，validated restore后不再覆盖旧cursor；reload失败若旧Handle已失效，cache/原registry删除而不发布disposed实例。fork在原Gateway transcript reservation内拒绝active turn，await原router.close后再读取/创建目标；临时source/target全部finally dispose，同步清理抛错仍不跳过另一owner，主错和rollback/cleanup错误保留。History bundle不再额外分配一个未释放source，也不在入口隐式recover；read/subagent/finalize临时storage由bundle释放。delete在原Handle关闭后validated restore，坏身份/坏历史不删除，finally释放并保留主错。replacement prepare/finalize释放native writer，accepted后在原pump真实排空再关闭Handle/finalize；清理失败保留accepted pending，禁止timeout rollback，原显式finalize(commit)可重试，无自动重做业务。

Provider replacement失败已定位：测试直接splice `InMemorySessionPersistence.entries`，A的新getter返回隔离副本；只改测试的显式可替换persistence夹具，不回退A实现或改业务断言。旧native七测试writer未close已按真实生命周期改为close原writer、新对象restore后继续，不手动restoreState。替换两文件 **19/19** exit0；Factory/Router/coordinator/history/provider/fork-provider/native4/Gateway fence九文件合跑 **58/58** exit0。新增accepted commit失败显式重试测试也在该58项内，不累计重复。

新增真实local Gateway/native JSONL四流程首次3/4：reload测试误选bootstrap临时storage，fixture after先删除目录导致关停错误；改选实际restore对象、先dispose Gateway再rm目录，title注入本地null provider后 **4/4**，无外部模型请求。覆盖实际reload old lock释放→new restore、fork alias/坏历史字节与目录不变、delete alias/坏历史保留及正确删除、replacement prepare→accepted→drain→writer close→finalize→再次validated restore。此为fixture Loop/本地磁盘Gateway全链，不是外部provider或跨进程migration验收。

新增timeout native replacement首轮失败：真实RunRegistry异步append尚未回到live queue就close，实时流仅started/accepted、丢timeout错误。已在原Gateway timeout分支await已接纳registry写入后close，保持原owner事实；原测试再跑 **1/1** exit0：hold住原Loop时timeout实时交付、writer lock与replacement备份仍在，释放gate后原session/泵排空才清备份及锁。未以timeout提前释放native资源。native/Coordinator/current入口strict noEmit exit0（最初新fixture四处可选Gateway方法缺non-null断言已修正）；最新diff-check exit0。新增第五项后的最终组合另记，不以旧58推算已运行59。全组仍未完成，C公共方案等待准确writer确认，P0-09/10/11/12其他未完保留。

最新九文件最终合跑实际 **59/59** exit0（dot为20+20+19）；native/coordinator/createLocalGateway/history/fork/provider/replacement测试入口strict noEmit exit0。所有本轮exec进程已退出。get_goal实际仍active，无complete/blocked/paused操作。

P0-09继续实施前准确登记：已登记`packages/sdk/src/client.ts`、新增`packages/sdk/test/E-phase1-run-recovery.test.ts`、已登记`src/gateway/client/InProcessGateway.ts`、新增`tests/gateway/E-phase1-run-history.spec.ts`。先E05保留原projectKey至run_events；E06现有gap字段消费与逐条seq/分页cursor校验，失败返回result_unknown及原session/run recovery，不补完整输出；Gateway只在原Registry返回视图上检查连续性，不新增history/registry/重试。E12先在SDK保留已收到终态不被后续iterator尾错覆盖，仍消费SessionEnd尾部，不提前停止流。完整host错误/取消分类需要原projector/registry精确writer另登记协调，不从finishReason猜已提交结果，不改公共wire字段。

### P0-09 durable读取与SDK尾错增量

E05 default/explicit projectKey现贯穿run_get与全部run_events页。E06 SDK消费gap，验证正整数连续seq、页内顺序、游标只推进至已覆盖位置；精确重复页项按完整JSON结构核对后去重，冲突或缺页返回原session/run的result_unknown。无效/缺失/零lastSeq不能认证完成输出，非法event项也不能当完整页。Gateway在原Registry视图验证连续性并显式gap，不修写Registry或重建历史；本页limit限制在已观察lastSeq内，避免并发append越过本页水位被误报损坏，下一页正常读取新增事实。known业务终态仍保留在Registry，SDK恢复状态仅表示无法证明完整输出，不以局部文本补齐。

新SDK回归首次12项全部失败，修复后12/12；扩大非法lastSeq/event与真实FileRunRegistry缺首/中/尾/全部事件测试后首组合13 pass/10 fail，捕获Gateway未标gap、null项抛错、lastSeq非法仍completed，已修复。最终三文件`E-phase1-run-recovery.test.ts`（18项）、`E-phase1-initialization.test.ts`（22项）、`E-phase1-run-history.spec.ts`（6项）合跑 **46/46** exit0；含同名跨project、两个独立cursor、分页边界及append竞争。SDK E12只修已观察终态后iterator尾部transport_error：iterator继续暴露原错、result保持已知终态，不提前结束SessionEnd。

strict noEmit上述新增两个恢复测试入口初次因fixture input_accepted缺必填runId失败，补齐后exit0；最后append竞争增量后同命令exit0。既有回归初次pattern误匹配non-terminal跨进程restart，13 pass/1 fail，worker `.js`未构建，非产品结果；改用准确pattern后durable 501项分页、原Gateway双reader、late aborted fence **3/3** exit0。该环境前置失败保留，不冒充跨进程通过。`git diff --check` exit0。真实WS/native SessionEnd既有两项正在独立复验，不继承本地transport fixture通过。

E12后续公共兼容请求（仅方案，未改）：准确文件拟为E唯一writer `src/gateway/client/GatewayAgentEventProjector.ts`、`src/gateway/run/RunRegistry.ts`、`src/gateway/protocol/types.ts`、`packages/sdk/src/client.ts`及E新测试。建议在原turn_completed事件加可选原host分类`resultType?: "success" | "error" | "aborted"`与可选原error副本；projector只映射AgentTurnResult原字段，Registry与SDK据显式分类保持同一业务结果；缺字段保留旧兼容行为但不认证新分类，未知分类fail-closed。原事件名、usage、finishReason和API v2保持，旧宽松reader可忽略字段，但旧SDK仍可能把失败兼容事件当成功，需在能力/版本支持边界明示，不能据此宣布旧peer语义通过。需协调确认公开形状与RunRegistry准确writer后实施，不从stopReason猜错误类型，不由Gateway另写业务终态或创建新store。

P0-09真实传输增量：已登记Gateway恢复测试增加实际`startGatewayServer`/原WebSocket SDK两个client，同session/run不同project返回各自文本；同reader重读cursor一致，磁盘删去project-a首条后observe.gap=true、runs.result=result_unknown，project-b仍completed。该文件最终 **7/7** exit0，strict noEmit含新增WS测试exit0；不能把前46与本7直接相加，重叠6项。另既有`tests/sdk/agents-e2e.spec.ts`准确选择native SessionEnd与支持的生命周期sequence两项，**2/2** exit0；真实localhost WS/Hook HTTP/native Session/Loop，模型fixture，非外部provider。sequence测试的title fixture产生invalid_json诊断但该项通过，未修改测试或title策略。

P0-12 E11生产consumer补证修改前登记：只在已登记`tests/cli/E-phase1-native-session-admission.spec.ts`补真实local Gateway reload/delete/shutdown三路径，原Loop disposer受gate约束、native writer lock/旧owner释放顺序和title原signal/迟到结果屏障。Factory/Router/Handle复用既有生产入口，不写A的TurnRunner/SessionRuntimeBundle。此补证不能认证非合作title远端资源已释放（A当前只abort并禁止迟到保存）；需分别报告本地写屏障和外部实际drain。

E11三路径首轮超时：fixture误将reloadExtensions标记dirty当立即替换，未触发下一次submit；已按真实入口reload→下一submit触发替换，且新旧同path下新writer合法持锁，改核对旧storage.closed及在gate释放前原锁仍在。再次准确选择 **3/3** exit0；title原signal取消、旧Loop.dispose一次、在途gate阻止关闭完成，释放后旧storage.closed，late旧title不能改写字节/重建已删除文件。新测试入口strict noEmit exit0（后续fixture修正需最终复验）。不把title本地写屏障当远端网络drain，不关闭continuable父子及全E11验收。

P0-11 CM-08补证修改前登记：复用已登记`tests/extension/E-phase1-hook-lifecycle.spec.ts`与`src/extension/hooks/execution/HookRuntime.ts`，只核对既有明确block（exit2、continue=false、decision=block）映射后的后续handler次数与非阻断错误继续顺序；若实测后续仍运行，域内修复为首个block后停止准入，已开始handler原await完成。此为ME191 bail决定结果子义，不改permission allow/ask/deny优先级、once配置、invocation公共身份或A/B触发器；这些其余子义仍需各原调用方交接。

CM-08首轮1 pass/2 fail，continue=false与decision=block均明确产生block但第二handler仍调用。HookRuntime现保留已执行handler完整effects/响应，在outcome=blocking或输出block后停止后续准入；非阻断错误继续原顺序。四文件Hook/command/callback/interaction组合 **26/26** exit0；再补command exit2及取消交错两项，Hook与native Gateway最终两文件 **20/20** exit0（Hook12/native8，包含此前重叠用例，不累加为46）。相关四新增测试入口strict noEmit exit0，diff-check exit0。全scope触发一次性仍未完成：原HookRuntime.run输入没有host operation/invocation身份，HTTP当前不自动重试，不能按文本或事件名称补造去重；A/B触发方须提供原scope/operation来源与丢回复复验入口，E再消费，不能用这里本地callback次数认证全产品exactly-once。

E12原SDK终态保留追加（同已登记client/recovery测试，无公共字段）：已知终态后abort首轮1/1失败，返回aborted覆盖completed。现abort入口/初始化续体/ack返回后复核terminalSeen，已知结果不再被本地停止或迟到abort确认覆盖；原迭代继续消费SessionEnd尾部，不要求abort重新消费generator。新增终态先到与abort等待ack间到两项通过；SDK恢复20项+初始化22项实际合跑 **42/42** exit0，既有transport准确选择abort/interrupt/durable **7/7** exit0，相关四入口strict noEmit exit0。最后补初始化续体相同guard后的定向复验另记。未改变pre-submit abort、已开始abort/delete、unknown或服务端取消owner。

E12方案字段精确纠正：AgentTurnResult原type还包含`max_turns`，因此建议`resultType?: AgentTurnResult["type"]`即success/error/aborted/max_turns，错误副本为`errors?: Array<{code:string;message:string;details?:unknown;userHint?:string}>`，不丢原errors列表。max_turns保留其已知有界停止语义，不推为success/error；SDK公开终态映射需协调明确，不能以本段方案当实现。旧无字段reader行为及唯一writer待确认保持如上。

### 本轮未完的准确交接

| 子项 | 当前交付 | 下一条实际边/约束 |
| --- | --- | --- |
| P0-09 E05/E06 | scoped durable读取、gap/seq/cursor、真实WS FileRegistry缺口已验证 | E12原host error/aborted/max_turns → projector/Registry/SDK同分类；上节可选公共形状与RunRegistry准确writer待协调。不得据局部尾错修复关闭09 |
| P0-10 | assembly事务及Hook、transport factory、trace/query、execution-provider边，A已接其录制声明 | M21.c Registry/SDK准确选中实现记录仍缺；M19 createLocalGateway entityStore也未接声明，不借此启动19–21行为修复；模型领域声明消费准确ProjectModelRuntimeBundle构造点writer待分配。E准备在createLocalGateway已有writer登记内部记录，不替C声明模型能力 |
| P0-11 | registration、serial cancel、shared bus、实际run drain、明确block bail已修 | 全scope invocation身份/丢回复与原A/B触发方双端补证；不增加按文本去重表，不改permission裁决优先级 |
| P0-12 | native reload/fork/delete/replacement与timeout实际drain、本轮三条旧Loop/title写屏障 | continuable父子正式释放树及非合作title实际资源排空仍缺；title本地取消防迟写不能冒充外部drain。相关A owner交接后E消费，不并发写TurnRunner |
| C unknown公共兼容 | 上节已给准确字段、旧reader行为及E/C唯一writer建议 | accounting/Gateway/SDK字段形状与准确writer尚待协调，原stats整文件仍C；retry owner已裁并已消费，不再列为待裁阻塞；usage delta/冷settlement并未获批 |

当前goal实测active，尚有已授权子项未交付，不调用complete/paused/blocked。无跨会话消息、subagent、提交/推送/部署、共享dist或历史审核修改。所有已结束测试进程均已回收，后续只推进上述准确未完边，不开放相邻搜bug。

P0-10 local Gateway生产门禁修改前登记：既有E唯一writer `src/cli/createLocalGateway.ts`与新增`tests/cli/E-phase1-gateway-assembly.spec.ts`，消费已批准ModuleAssemblyRecord/validateModuleAssembly，无新增公共Port/配置/wire/结果字段。在RuntimeEntityStore/默认FileRunRegistry及任何boot资源之前，记录当前factory scope、原观察store、选中默认或注入RunRegistryPort与Gateway投影依赖；注入未命名实现只标host-selected anonymous，不伪造原实现身份/持久能力。校验实际必需方法存在，缺失拒绝且不构造下游资源；state明确观察/外部run投影，原业务权威仍Host Transcript。此子项不改M19 scope查询/水位或Registry存储格式，不代替独立SDK包声明及C模型生产边分配。

该local factory门禁已实施：纯boot config解析后先以实际projectRoot/pilotHome scope调用`localGatewayAssemblyRecords`/validate，再new entityStore或任何下游资源；默认FileRunRegistry与注入RunRegistryPort不混报，缺accept/append/get/events/markOrphansInterrupted方法在资源读取前拒绝，校验不调用这些方法。assembly3项+native8项两文件实际 **11/11** exit0，新增assembly入口strict noEmit exit0、diff-check exit0。最后将scope从未解析options改为实际bootConfig后的准确选择复验另记。它补M19 local sink及M21 Registry/Gateway声明子边，不关闭七边全包；观察scope/水位/业务查询语义未改。

SDK P0-10准确方案供协调：SDK是可独立发布的`packages/sdk`，不得从其client反向运行时import仓库`src/composition/moduleAssembly.ts`导致rootDir越界/发布包缺依赖；拟由E在SDK包内新增仅内部的声明/纯校验入口（不从index公开、不建运行中registry），为实际transport/control/query及HostedHook/MCP选择记录契约/能力、拥有/借用、stop/drain和缺口。结构复用已批准字段语义；若要求公共结构必须单一源码，需协调明确其可发布公共包归属后再引用。准确拟writer为`packages/sdk/src/module-assembly.ts`、已登记client/hook-server/mcp-server与新增SDK测试；尚未新增或写入此文件，不以方案当SDK声明已交付。C模型生产边仍需协调`ProjectModelRuntimeBundle.ts`准确writer，E不写未分配文件。

最终SDK初始化续体terminal guard后E12准确选择 **3/3** exit0，diff-check exit0；相关strict已通过，随后只增加同类型terminalSeen guard。所有本轮exec session均已退出；goal仍active，E阶段1未完成，不调用complete。

最终bootConfig准确scope调整后assembly选择 **3/3** exit0，assembly与SDK recovery入口strict noEmit exit0，最后diff-check exit0。所有运行进程已退出。本轮有生产实现与适用测试进展，当前不满足blocked连续无进展条件；公共方案仍仅阻断其关联文件/子项，不等同全组完成。

### A metadata native交接继续实施登记

已消费A.md末尾准确交接：rename/tag fresh storage未restore/dispose及reload排空前metadata seed风险。本轮修改前登记E唯一writer：`src/cli/createLocalGateway.ts`、`src/gateway/client/InProcessGateway.ts`、`src/cli/ProjectSessionFactory.ts`、`tests/cli/E-phase1-native-session-admission.spec.ts`；必要Factory旧单测复验但不预先修改未需改测试。使用原turnReplacementCoordinator reservation、原Handle.close、validated storage.restore与SessionMetadataStore串行写入/close，临时storage finally释放；不加公共Port/wire或新权威store，不写A文件。reload不再用drain前metadata覆盖恢复投影。先补live/cold rename/tag、alias/坏历史/owner释放和受控原metadata确认gate+非零nativeCost回归，保留首次失败。原query repair/残锁自动接管未批准，C unknown/E12/SDK公共方案仍仅方案。

上述metadata两条已实施。首轮两个新测试0/2：rename fixture因runner新增可选cost参数被factory传入runtime options而structuredClone失败（夹具错误，改默认`() => runner()`）；准确再跑rename实测原native writer busy。reload受控原persistence.append已落盘后hold确认，snapshot仍旧、原close等待metadata写入，此时旧实现确实再次调用标题provider（2而非1），反例已实测。Factory删除旧initialMetadata seed，消费新storage validated投影；rename/tag通过原reservation、close旧Handle、restore、原SessionMetadataStore记录user标题/标签，finally按metadata.close→storage.dispose且保留主错/清理错。没有改空值清除既有语义。

首修后rename通过，reload仅因live对象含undefined而冷JSON缺省的deepEqual失败，改为JSON持久值比较，金额/原title/调用次数不弱化。实际三文件`E-phase1-native-session-admission.spec.ts`、`project-session-factory.spec.ts`、`gateway-turn-replacement-coordinator.spec.ts`合跑 **25/25** exit0；包含原8 native+新4、Factory8、coordinator5。新增live/cold和空历史metadata、alias/坏history字节/目录保留、无残留writer；rename/tag两条受控写失败验证reservation持续拒绝submit/fork/replacement/另一个metadata更新，主错同一，finally释放后显式重试成功。受控metadata ack reload保留原provider title，调用1次，nativeCost0.25+0.5 live/cold同为0.75，JSON投影一致。此为实际local Gateway/native JSONL/fixture Loop，无真实模型计费、web latest usage/M13或跨进程验收。

三入口strict noEmit exit0，git diff-check exit0；Node22.23.3/pnpm10.32.1实测。之后只新增active turn/pending replacement拒绝新metadata writer门禁，准确选择 **1/1** exit0；未将其加算为已合跑26。该子项不关闭A整P0-03/04或E全12，continuuable父子及非合作title外部资源drain仍未认证。所有上述exec session均已退出，goal仍active。

P0-12父子consumer补证前登记：只继续写已登记`tests/cli/E-phase1-native-session-admission.spec.ts`，使用实际createLocalGateway/原subagent工具scheduler/SessionSubagentContinuationBundle/manager/Host/Handle/native JSONL，close与shutdown两路径，受控最深child Loop disposer gate、原signal取消、父资源释放顺序和writer锁释放；不写未分配manager/Host或A Handle。消费原实现若失败先记录准确owner，不扩实现范围。既有`tests/gateway/subagent-continuation.spec.ts`只读参考/定向复验，不改。

P0-12本地父子正式consumer补证：初始close/shutdown两项 **2/2**；扩成两层嵌套（root→child→grandchild）首轮2 pass/2 fail，仅fixture把grandchild路径错误推为递归目录，实际native按直接parent durable ID选择`chatDir/<parent>/subagents/<child>.jsonl`。按原路径修正后四项 **4/4** exit0。最深Loop收到原signal取消后在dispose gate内保持未完成，全部ancestor尚未dispose、各原writer锁仍在；释放gate后exact disposer严格最深→中间→root各一次，全部锁释放，最深child仅一个aborted turn_result。无manager/Host/Handle生产修改，也无伪造清理成功；实际工具scheduler、continuation manager、native storage、local Gateway，Loop仍fixture，不能认证任意外部provider实际资源drain。

最终准确验证：修改后的native完整文件 **17/17**、exit0/无skip（包含原8与新增9，不与前25/4相加）；Factory8/coordinator5在生产变更后前次25合跑已通过，之后未再改生产。三入口strict NodeNext/ES2022/noEmit **exit0**，git diff-check **exit0**。branch仍`standalone_alpha1_clean_1009`、HEAD仍`44440c9fd23eacc73d0826e662f746bd28da5aa1`，没有提交/推送/部署/共享dist/跨会话消息/subagent。所有测试及类型exec session已结束。最新get_goal真实active，未complete/blocked/paused；本轮有实施与适用验证进展。

当前剩余精确边：E12原host error/aborted/max_turns公共分类及RunRegistry writer确认；SDK包内P0-10声明准确形状/单一发布源与C模型生产声明writer；Hook全scope operation身份和丢回复双端证据；非合作title外部真实drain由A原TurnRunner owner给出释放合同/证据后消费。上述公共/跨域依赖没有因本轮局部测试自动批准。P0-12父子本地正式释放树缺证已被本轮实际四项取代，不再笼统列作完全未验证；真实provider/跨进程/生产验收仍独立未完成。

继续P0-12/E-24实际pipeline失败释放验证前登记：已登记`tests/composition/E-phase1-public-host-lifecycle.spec.ts`、`src/composition/publicHostHttpTransport.ts`，新增准确E composition writer `src/composition/publicHostWire.ts`（仅encodeHostCapabilityStream原iterator的return/cleanup排空，无公开签名/wire帧变化）。消费C registry的原generation lease和finally yield合同，验证HTTP编码/交付失败不使generator finally未结束就宣布transport handled；原错及cleanup失败均须保留。先实际回归再有据修复，不写C registry、不新建stream registry/重试、不扩模型usage合同。前轮实施与验证为实质进展，本轮goal实测active，无新公共授权。

收到协调17:13明确SDK私有module-assembly批准并核对README同节。实施前新增准确E writer：`packages/sdk/src/module-assembly.ts`、`packages/sdk/test/E-phase1-module-assembly.test.ts`、`tests/composition/E-phase1-sdk-assembly-parity.spec.ts`；既有client/hook-server/mcp-server在准确构造/启动点消费。仅包私有记录与纯校验，不反向import src、不从index/embedded公开、不建运行registry，不修改C独占decision.ts。SDK私有字段和纯校验逻辑须与host同语义，root测试只读导入双方做结构/拒绝行为一致性，SDK test不依赖host。包构建输出独立/tmp目录（不运行build prebuild清理共享dist），检查编译包import和exports边界。E12/unknown公共批准仍未发生。

E24首轮新增HTTP编码失败两项实际0/2，HTTP handled已返回但原provider finally在首个usage yield后未走到结束；fixture finally显式排空防止测试遗留lease。framer现显式持有原iterator，return后持续next至done，保留primary+cleanup AggregateError。完整E24 **6/6** exit0，新入口strict noEmit exit0，无外部provider。后续正常/提前return与旧wire回归仍按准确增量验证。

### 17:13 SDK私有装配实际交付

已新增包私有`module-assembly.ts`，纯记录/校验沿已批准host字段语义，无factory/运行registry；SDK无仓库src反向import，index/embedded/package exports未增加API。记录实际query/control/warm dedicated transport（原生GatewayTransport与host-selected注入区分）、HostedHookServer/PilotDeckMcpServerImpl监听owner，state仅projection/ephemeral。各原创建/启动点在connect/listen前消费纯校验，注入缺connect/request/stream/close在任何方法调用前拒绝。记录不宣称void close等待远端执行，或忽略signal的callback已经drain；原MCP caller所有权和原rollback实现保持。结构复制只为独立包私有build，非第二公共协议来源；host映射测试双向TypeScript结构兼容、同记录排序/冻结及十种无效字段/版本/方法/能力/环/重复authority/single冲突拒绝消息完全一致。

源码三文件实际合跑SDK assembly4+host parity2+初始化22 **28/28** exit0。独立包`tsc -p packages/sdk/tsconfig.json --outDir /tmp/pilotdeck-E-sdk-assembly-20261019` **exit0**，没有运行build/prebuild或写共享dist。SDK test config另输出同/tmp/test-package，**exit0**；直接Node运行编译包assembly4/初始化22/recovery20 **46/46** exit0（与源码28重叠，不累计）。编译index/embedded独立import成功、namespace无assembly导出；临时runtime使用已安装SDK dependencies symlink，未安装/改lock。生产/测试两新入口strict noEmit exit0。全SDK test config完成不等于全SDK测试运行，未声称全部peer/外部provider兼容。

E24最后补public model无signal三种caller消费：未启动显式return不执行provider即释放旧lease；normal及early-return在原finally gate前不释放旧generation，gate后持续排空usage尾项到done才dispose一次。E24九项+既有selected model回归一项实际 **10/10** exit0，strict入口最新exit0。这些是实际active model ports→public host adapter→framer/native registry及六条localhost HTTP夹具证据；纯丢弃body无return/signal不承诺自动回收，外部模型资源未验收。HTTP编码失败原两失败保留，修复未改C registry/usage合同。

当前P0-10 SDK包私有声明子边已交付，不再列为等待批准；C模型生产构造点`ProjectModelRuntimeBundle.ts`准确writer/领域声明仍需协调。E12终态分类、unknown公共方案、Hook全scope原operation来源/丢回复及非合作title真实外部drain仍分别未完成。C decision.ts与新accounting回调由C独占，本轮未写。上一轮native17/17受控metadata/非零nativeCost与父子释放交接继续有效，未重跑。所有本轮exec session已退出，diff-check通过；goal仍active，本轮有生产实现和独立包验证进展，未complete/blocked/paused，无跨聊/agent/提交推送部署/共享dist。

上述E24最后三项strict结果纠正：追加交付记录时最后类型进程刚返回exit2，新的selected fixture.complete.finishReason被推断string，两处register/replace诊断；此前六项入口strict确已通过。已将测试literal收窄为`"stop" as const`，不改生产/断言；最终重跑结果下一条追加，不将该类型失败报作环境问题或通过。

最终上述两个root入口strict noEmit实测 **exit0**，最后git diff-check **exit0**；全部exec已退出。独立SDK包编译/46项运行、root parity2项及E24九项+旧selected一项10/10结果保持，未把重叠运行累计。当前全E仍active/incomplete，准确未完依赖按17:13交付末段，不触发blocked连续无进展条件。

### A timeout清理屏障补交接

修改前登记：仅继续写已登记E测试`tests/cli/E-phase1-native-session-admission.spec.ts`，消费A独立30项29通过/1失败及准确pattern复跑1/1的结果。原replacement finalize先清理backup/journal，finally再close writer，当前测试只等artifacts消失就断言lock不存在，确有有效异步窗口。本轮改为在原有界期限内同时等待artifacts与writer.lock消失，保留gate前backup/lock持续占有断言；不改生产清理顺序，不将该观测推定为产品锁泄漏，不删除A失败记录。仅准确timeout pattern复验。

修后准确pattern `timed-out native replacement finalizes`实际 **1/1通过**、exit0，Node22.23.3，相关两文件diff-check exit0。没有重跑或改写A的30项结果，未修改生产。

### P0-08保留与P0-11重入补证登记

修改前登记：继续使用已分配`tests/agent/modules/E-phase1-transport-operation.spec.ts`，仅补active执行超过terminal TTL仍保留原owner，以及terminal后ack/resume不延长固定TTL；不改public协议/retention上限或持久ledger。P0-11使用已登记`tests/extension/E-phase1-hook-lifecycle.spec.ts`及`src/extension/hooks/execution/HookRuntime.ts`，按阶段0 P0-11“补handler重入”与module-entity-contract“同实例默认串行且不可重入”补精确反例。若失败，仅HookRuntime域内串行原run、同实例handler回入明确拒绝，异实例仍独立；排队操作在draining后拒绝，已开始handler实际排空。使用内部异步调用上下文区分外部并发与handler回入，不增加公共身份/API/去重registry；全scope一次性仍须原A/B operation来源，不能由本地重入门禁替代。

Hook新增两反例首轮 **0/2**：同实例handler回入未拒绝；原first handler受gate阻塞时cancelled/second外部run仍立即执行。域内修复以原run FIFO tail串行，AsyncLocalStorage保存该次run的活跃标记，同实例回入明确拒绝；run完成关闭标记，不把其后异步后代永久认作活跃run。handler内dispose同样明确拒绝以免等待自身，外部dispose仍共享原drain Promise并等待active及排队run退出，排队在draining后拒绝、不调用handler。新增三项及既有callback/runtime组合实际 **22/22** exit0，包含异实例正常调用、取消排队不启动及dispose不提前返回。

retention/interaction/command首次合跑 **16/17**：新增active duplicate断言误期待终态`OPERATION_ALREADY_EXISTS`，实际既有正确值`OPERATION_ALREADY_ACTIVE`；这是测试错误，非生产故障。按既有运行态合同纠正后新增准确pattern **1/1** exit0。新测试mock terminalRetentionMs20，active经过100仍running且不重执行；实际结束后15时ack/resume成功，再过6固定期限到期，status/cursor/execute分别REQUEST_EXPIRED/CURSOR_EXPIRED/OPERATION_EXPIRED，执行次数仍1；没有改retention生产代码。三项E测试入口strict noEmit实测exit0，后续仅纠正该字符串断言。

本轮最终定向合跑：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec tests/extension/E-phase1-hook-lifecycle.spec.ts tests/extension/callback-hook-executor.spec.ts tests/extension/command-hook-executor.spec.ts tests/cli/session-interaction-bundle.spec.ts tests/cli/E-phase1-native-session-admission.spec.ts tests/agent/modules/E-phase1-transport-operation.spec.ts`，实际 **56/56通过**、exit0/无skip。包含Hook15、callback7、command2、interaction7、native17、transport8，不与前轮22/17或单pattern累计。三个E测试入口strict ES2022/NodeNext/noEmit exit0；五个本轮写入文件diff-check exit0。HEAD仍`44440c9fd23eacc73d0826e662f746bd28da5aa1`，未提交/推送/部署/共享dist/跨聊/agent，全部exec已退出。

供协调/A消费：timeout测试同步屏障已补且在本轮native17项通过；Hook本地同实例重入/串行缺证由反例与域内实现取代。全scope一次性与丢回复仍依赖原A/B operation身份，不能由FIFO门禁宣称完成；C模型生产装配准确writer、E12公共终态分类/RunRegistry writer、unknown公共字段及非合作title外部真实drain仍分别未批准或缺证。P0-08本轮仅补固定TTL适用边，本地mock时间/TCP/fixture Loop不外推跨进程或真实provider。最后get_goal实测active，本轮有生产修复与适用验证进展，未complete/blocked/paused，E全组仍未完成。

### A validated历史经Gateway入口补证登记

上一goal turn有Hook生产修复及56项验证进展。本轮已核对总表仍无新增公共批准，消费C新逐发送回调交付但不擅改usage/unknown/compaction公共方案。修改前登记：仅继续写E已登记`tests/cli/E-phase1-native-session-admission.spec.ts`，补A交接A-RESTORE-002中duplicate entryId、sequence冲突、parent cycle经实际local Gateway submit/read/export archive、fork/delete/replacement入口的准入与原文件保留。使用原native storage/restore验证，不改A的validation/持久owner，不写未分配readSessionMessages实现；若有失败先定位原consumer及准确writer依赖，不开放相邻搜bug。exportSessionTranscript本身是archive生成入口，无另一个archive命令，不将同一入口重复计数。

源码进一步核对纠正上句：createLocalGateway另有既存`nativeArchiveManifest/nativeArchiveEntries`，与portable export不同，原Gateway API已有对应方法；本轮一并验证这两条入口，不修改或扩展archive能力。

历史矩阵初跑3/3通过，但duplicate-id夹具同时使第二entry自指parent，先被self_parent挡住；已将该entry parent置null以隔离duplicate_entry_id，不能将首轮当准确duplicate证据。首轮strict exit2为fixture调用可选Gateway方法未收窄及rename误传title，已明确assert方法存在并按既有value字段修正，不改生产。继续修改前登记同一native测试文件，补prepared replacement的malformed journal、missing backup rollback、journal指定replacementTurnId与当前durable accepted不匹配commit三条：失败原文件/事务保留、reservation继续拒新submit；夹具显式恢复原artifacts后rollback成功并消费原history。不改A replacement Port或public形状，不做自动repair/残锁抢占，跨进程startup另按原证据范围。

上述准确六项当前合跑6/6、strict入口exit0；unrelated场景进一步恢复原durable accepted turn，确认存在一个真实但与journal目标不同的accepted仍拒commit，而非仅空history拒绝。修改前继续登记同一native测试文件，补A-RESTORE-003失败generation rollback的实际Gateway入口：reload后新storage restore受控失败，原旧Handle已close、新storage及prepared资源退出、无Loop重执行/假accepted；显式后续submit能从同一native历史恢复并继续。不修改Factory生产或新增恢复政策。

本轮最终准确增量命令：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec --test-name-pattern='native Gateway rejects|native replacement preserves|native reload rolls back' tests/cli/E-phase1-native-session-admission.spec.ts`，实际 **7/7通过**、exit0/无skip。三种损坏分别精确要求duplicate entryId/sequence/parent cycle错误，覆盖read、portable export、native manifest/entries、fork、replacement、rename、delete八入口；每次原bytes、checkpoint bytes及目录相同，无writer锁/新Loop。submit返回error且无accepted/turn_completed；其失败status落盘也因原validation明确拒绝，日志警告属预期，原文件仍相同。

replacement三项实际local Gateway→Coordinator→history bundle→native Port，失败后原journal/backup/current transcript保留（missing backup保持缺失），另一个run无accepted/Loop；夹具显式恢复原journal/backup后原rollback成功、artifacts及锁清理、下一submit原accepted列表为original/next。unrelated场景当前文件包含原original accepted，目标never-accepted仍拒commit。failed reload在原restore已成功取得writer后受控抛错，旧storage先close、新storage恰一次close、无假accepted/新Loop，显式retry成功且原accepted历史继续。该用例证明失败新storage回滚和后续native可用，不单独认证所有project lease内部释放/开放domain bracket重建。

最终native入口strict ES2022/NodeNext/noEmit实测exit0，后续只把assert.rejects加强为对应validation错误；没有生产代码修改或全套重跑。当前native文件24项中本轮仅新增7项实际合跑，上一轮17项结果保留但不伪报本轮24合跑。只写上述E测试和本文件；全部exec已退出，get_goal实测active，本轮为新增适用证据进展，未complete/blocked/paused。A-RESTORE-002三类损坏本地Gateway入口缺证由此取代；真正独立Gateway进程restart、开放domain bracket、旧冻结peer及原公共/跨域待批事项仍未由本轮认证，无提交推送部署/共享dist/跨聊/agent。

### 独立Gateway进程replacement恢复补证登记

前轮七项是实际证据进展，当前get_goal仍active。修改前新增E唯一writer测试`tests/cli/E-phase1-gateway-process-recovery.spec.ts`与专属夹具`tests/cli/fixtures/E-phase1-gateway-recovery-worker.ts`，仅P0-12/P0-08原native replacement consumer/P0-28构建准备。使用独立Node22子进程各自createLocalGateway和native storage，第一进程实际prepare或accepted后受控finalize失败，正式dispose释放writer后退出；后继进程启动原recover并核对rollback/commit及后续submit。另用第二进程在第一owner仍活时启动，验证skip且原文件/artifacts未动。不SIGKILL后自动抢残锁、不改A recovery/Port或生产代码、不构建共享dist。child exit/error监听在spawn后立即附着，IPC按消息请求顺序管理，夹具Loop与外部provider明确分开。

两条独立Gateway正常退出/restart首次2/2通过，typed入口编译进行中。继续修改前登记同两测试文件：增加prepared/accepted的SIGKILL退出组合，但仅在actual prepare/accepted turn已drain且原writer锁已释放的就绪点kill；先断言无writer锁，不删除残锁或改owner PID。后继Gateway仍由真实process liveness与原journal恢复。活跃writer被kill后的残锁busy由A原独立测试负责，不能把无锁恢复推为任意崩溃自动接管。

四组合首次4/4通过；初次strict exit2为fixture `local.dispose(): void | Promise<void>`直接.catch，已改Promise.resolve().then保持同步/异步错误捕获，最终strict exit0。继续仅同夹具/测试补直接回传原Port.recover结果断言，区分observer真正skipped1与successor committed/rolledBack1，不靠文件最终形状推断恢复执行；纯fixture包装委托原native Port，不增加生产API。

最终命令`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec tests/cli/E-phase1-gateway-process-recovery.spec.ts`实际 **4/4通过**、exit0/无skip：prepared/accepted ×正常close/SIGKILL；每项独立启动三个真实Node进程。observer原recover准确skipped1、committed/rolledBack/cleaned0且transcript/journal/backup bytes及目录完全相同。第一owner journal.pid等于实际child.pid；退出前及退出后均无writer锁。后继真实createLocalGateway启动原recover准确rollback1或commit1、cleaned1/无failures，再仅执行一次next，accepted历史为original/next或replacement/next，无重复sequence/replace artifacts/writer锁。accepted侧只受控阻止cleanup finalize，不伪造accepted事实或修改journal owner PID。

两个新增入口strict ES2022/NodeNext/noEmit实测exit0，scoped diff-check exit0；全部child/test/type exec已退出。只新增上述E测试/夹具及追加本文件，未改生产/A文件、shared dist、依赖/lock或历史审核，没有提交推送部署/跨聊/agent。此为实际native JSONL/独立Gateway进程启动恢复，Loop仍fixture、provider无请求；SIGKILL发生在writer已释放后的prepared/accepted等待点，不认证活跃writer崩溃残锁接管/断电/fsync。此前“真正独立Gateway restart未验”现被这四条准确子范围取代，坏journal/backup矩阵仍按前轮同进程Gateway六项及A原结果分别保留，不宣称完整跨进程故障矩阵。

当前仍需协调的准确边未变：P0-10 C模型生产装配ProjectModelRuntimeBundle准确writer及领域声明；E12 host分类/RunRegistry准确writer与公共字段；unknown完整性公共方案；P0-11原A/B operation身份/丢回复双端；A原非合作title外部实际drain。开放domain bracket完整Gateway恢复仍未由本轮证明。get_goal当前active，本轮有独立进程新证据进展，未complete/blocked/paused；全E未完成，不将正常恢复四项作为完整验收。

### 开放domain bracket实际reload补证登记

前轮独立进程四项为证据进展；当前总表未新增公共批准、get_goal仍active。修改前登记：仅写E原`tests/cli/E-phase1-native-session-admission.spec.ts`，消费A-RESTORE-003开放domain交接。在原native owner通过events正式append turn_started/step_started，实际Gateway reload/Factory recreate/新turn后，核对新storage仍拒原turn重复开始及未闭合step之上另开step；之后仅测试原operation显式append闭合，正式cold restore验证。不是恢复旧Promise/业务副作用重放，不增加自动repair或改A domain规则，无生产/公共类型修改。

新增用例初次0/1，因fixture按路径取首个storage而非原已restore活跃owner，直接append触发真实writer busy；第二次仅修step outcome/ES2022 findLast但未修owner，仍0/1，同一fixture错误保留。现按原fixture restore/closed记录选择实际活跃storage，不绕锁；旧owner正式append开放turn/step后，Gateway reload确实close旧owner再restore新owner。新turn运行后原开放turn重复开始/另开step仍分别明确拒绝，原bytes不变；原operation显式step aborted/turn_result后close、cold restore继续拒closed turn追加，bytes不变/sequence唯一/accepted仅before和after。

最终准确选择`--test-name-pattern='preserves an open original|native reload rolls back' tests/cli/E-phase1-native-session-admission.spec.ts` **2/2通过**、exit0，包含本轮新开放bracket一项及前轮失败generation rollback一项，不累计前轮结果。native入口strict ES2022/NodeNext/noEmit最终exit0，全部exec已退出。未改生产、未重跑native其余23项；当前文件25项，不能报25合跑。此证据取代A-RESTORE-003开放turn/step本地Gateway reload缺证，其他compaction/question/permission/inbox开放状态与全跨进程不外推。

P0-10模型声明阻塞精确核对：`ProjectRuntimeResourcesBundle.stage`当前在new `ProjectModelRuntimeBundle`后调用stage；后者字段初始化即创建C provider registry，stage按provider factory/modelFactory/native三分支选中实例，目前无ModuleAssemblyRecord/validate调用。该文件仍未分配E writer；provider声明须C领域owner提供，不能在父bundle仅标一个概括模型record就冒称所有选中provider创建前已校验。准确请求保持：协调分配`src/cli/ProjectModelRuntimeBundle.ts`及对应定向测试唯一writer，并由C确认三个实际选中分支的contract/version/provides/requires/state/生命周期能力。已批准的host装配结构足够承载，不能因无字段方案另造公共protocol或运行registry。其余E12/unknown/Hook原operation/title外部drain待批或跨域依赖保持，整组未完成；本轮有新证据进展，get_goal active，无complete/blocked/paused。

### 17:43 unknown完整性公共类型实施登记

已收到用户协调交接并核对总表17:43批准原四行方案。修改前登记E唯一writer：`src/model/protocol/accounting.ts`、`src/gateway/protocol/types.ts`、`packages/sdk/src/types.ts`及已登记`src/cli/ProjectRuntimeRegistry.ts`映射；新增E定向`tests/cli/E-phase1-accounting-completeness.spec.ts`。先交三类型文件同形可选completeness三计数，Gateway/SDK costSource联合增加unknown、request usageSource可选原样透传；原数字仅已知小计、缺字段完整性未知，无新必填。C独占TokenStatsCollector/Router/adapter行为及原记录集合live/cold重建，不并发写。E不改变invocationAccounting计算合同/usage帧/冷logicalCall格式，不猜旧来源或生成全0完整性。timeout屏障已在E.md:303后交付，原A失败保留；本轮无需sleep/放宽断言或生产改动。

准确类型现已落盘供C直接消费：`ModelInvocationAccounting.completeness?`、`GatewayUsageSnapshotResult.aggregate.completeness?`、`GatewayModelUsageRole.completeness?`、`PilotDeckInvocationAccounting/PilotDeckUsage/PilotDeckModelUsageRole.completeness?`均为批准三计数。Gateway request新增可选usageSource，所有相关Gateway/SDK costSource联合追加unknown。没有修改invocationAccounting函数或C文件；该函数当前未产生completeness，缺省仍未知，C需沿原settlement返回对象计算并提供可选字段，不能据类型落盘宣称行为通过。E继续原映射与定向验证，类型验证结果另记。

本轮映射已在ProjectRuntimeRegistry透传request原可选usageSource及aggregate/model/role可选completeness，nested三计数独立复制，不从缺字段生成0。C stats类型尚未落盘，因此私有映射helper用已批准Gateway可选形状读取原对象，不改C文件或产生计数。SDK usage原aggregate spread、modelUsage原返回路径已保留该字段，无需改client生产。新增定向首跑6项1通过5失败，均为夹具把SDK正常初始化创建submit_turn事件流误判为错误；Gateway映射断言本身已过，修正夹具提供空事件流，不修改SDK行为。首轮root严格入口与独立SDK noEmit均exit0；修后结果另记。保留所有旧数字小计/未知金额缺省，不将fixture映射证据当live/cold算法通过。

timeout同步条件再次实读：现有:699–702虽同时等artifacts和writer lock，但仍含setTimeout轮询；用户明确不用sleep，本轮修改前登记继续唯一写`tests/cli/E-phase1-native-session-admission.spec.ts`。利用现有可注入sessionReplacementPort包裹原node port，等待其原finalize Promise返回（withReplacementWriter finally已await owner.close）作为精确屏障；gate前锁/backup占有及gate后全部清理断言保留，增加测试本身有界timeout，不改任何生产/公共接口或A文件。

精确屏障首跑metadata1通过、timeout1被5秒测试期限取消：native Gateway使用selected storage.finalizeTranscriptReplacement，顶层sessionReplacementPort在此路径不被选择，夹具Promise未收到完成；这是选择了未执行的观察点，不能推定生产锁泄漏。去掉未生效的fixture顶层注入参数，直接在既有configureStorage回调包裹实际selected storage.finalizeTranscriptReplacement、await原方法返回；仍由原node port finally完成writer.close，且不使用sleep/轮询、不改断言。复跑结果另记。

上条“使用selected storage.finalizeTranscriptReplacement”判断随即被源码和第二次运行纠正：native storage该旧可选方法实际不存在，第二轮metadata1通过/timeout1失败于夹具bind(undefined)，未进入测试turn；实际resolveReplacementPort在storage缺旧能力时创建原node port。最终改用t.mock.method仅包裹既有GatewaySessionHistoryBundle.finalizeLastTurnReplacement，await原完整方法返回（包含node port原finalize及temporary storage disposal）后通知测试；不改选择路径/生产/公共接口，不注入替代执行，也不使用sleep/轮询。前两次夹具失败保留，不能作为生产结论。

### 17:43公共类型/映射最终交付与A屏障复验

准确交付位置：`src/model/protocol/accounting.ts:20`、`src/gateway/protocol/types.ts:419/427/446`、`packages/sdk/src/types.ts:699/1282/1296`；原映射`src/cli/ProjectRuntimeRegistry.ts:1292/1314/1339/1343`。C可直接消费批准三计数和unknown枚举；本轮未改C文件、invocationAccounting求和或任何usage帧/冷logicalCall格式。helper仅复制已存在字段；缺字段不补0，旧数字仍已知小计，三计数0也不覆盖single_attempt_estimate的范围缺口。新测试通过原Registry两映射→JSON序列化→真实SDK usage/modelUsage路径验证real zero、当前unknown、mixed0.75小计、旧缺字段、legacyUnknownCount、model/role独立复制与旧invocation类型兼容；这是fixture数据边界验证，不是C统计/冷恢复认证。

最终定向命令 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec --test-name-pattern='E accounting|timed-out native replacement finalizes' tests/cli/E-phase1-accounting-completeness.spec.ts tests/cli/E-phase1-native-session-admission.spec.ts` **8/8通过**、exit0/无skip/todo（7d025c/27d793）。包含新映射7及原timeout1，不与前轮7/7或metadata+timeout2/2重复累计。timeout最终保留原2秒有界期限、gate前原lock/backup占有断言及gate后全部清理断言，等待原history finalize完整settled；无sleep/轮询，无生产改动。A.md:219–221原30项29通过1失败与单独1/1记录保持。

两测试入口严格ES2022/NodeNext noEmit最终exit0（9f2717/584410），独立SDK `tsc -p packages/sdk/tsconfig.json --noEmit` exit0（bca714/a439ec），本轮七文件diff-check exit0。Node22.23.3，branch仍standalone_alpha1_clean_1009、HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。全部exec已退出，无shared dist/commit/push/deploy/跨聊/agent。

最新实读C stats尚无completeness生成/聚合；C后续按原记录集合实现并交live/cold、重复callback联合证据，E再消费原边；此依赖已从“公共形状待批准”更新为“E类型与映射已交、C行为待交”。E12 result分类/max_turns、P0-10 ProjectModelRuntimeBundle准确writer/领域声明、Hook全scope原operation来源/丢回复及非合作title外部实际drain仍未完成。全E目标保持active/incomplete，本轮有实际交付进展，不complete/blocked/paused，不将字段/8项PASS提升为里程碑验收。

### P0-08原owner冷核对经真实TCP消费登记

上一goal turn为实际交付进展；当前总表尚无P0-10模型构造点/E12等新writer或分类批准。修改前登记仅继续写E已有`tests/agent/modules/E-phase1-transport-operation.spec.ts`，消费A SessionAgentLoopOperationLedger/原native JSONL，补真实TCP新connection握手后、发送execute之前按原durable run/operation/session/turn核对：已知终态返回原结果，result_unknown/incomplete不得重发；新requestId/binding不得改变业务身份。观察原ledger recover输入、TCP真实send方法与sidecar factory次数，独立copy/原文件字节不变；不写A ledger/会话/持久文件或新建权威账，不改协议或E12分类。使用受控原owner记录与fixture Loop，明确不认证远端provider/业务副作用持久重启；若失败按准确consumer定位。

新增3项首轮0/3：terminal由fixture after hooks先删除root后关闭cold writer导致ENOENT；unknown/incomplete原生产正确抛AGENT_LOOP_RESULT_UNKNOWN，fixture误等普通error事件。失败后仍有测试worker句柄，实读PID50663并SIGTERM终止该专属worker，原session退出结果已获取；无业务进程操作。统一fixture cleanup为server.close→cold.dispose→rm，未知断言改为精确reject code且无turn_completed。root strict首轮4诊断为fixture literal/隐式any/不存在error事件类型；修后3/3通过（b9c042/8334de），strict仍2条为closure收集events未标AgentEvent[]，已按原事件类型补齐，未改生产或放宽分类断言，最终验证另记。

最终本文件准确命令 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec tests/agent/modules/E-phase1-transport-operation.spec.ts` **11/11通过**、exit0/无skip/todo（eec3cd/4adbf7）；含新增cold owner3及原TCP/EOF/close/TTL8，不与3/3或历史8累计。三种原native JSONL状态真实close/重新restore后，每种两次新requestId及新binding握手，实际发送只有hello/capabilities各两次，execute为0、ledger.start为0、sidecar factory execution为0；known返回原完整result，unknown/incomplete精确AGENT_LOOP_RESULT_UNKNOWN且无成功/其他turn_completed。原durable session/turn/run/operation均保持，JSONL字节不变。受控原ledger记录+真实localhost TCP+原Session/client，不能外推独立远端provider业务副作用或跨进程崩溃接管。

新测试入口strict ES2022/NodeNext noEmit **exit0**（a9b110/34d427），scoped diff-check exit0；仅该E测试与本记录修改，无生产/公共协议/其他组写入。所有exec已结束。最新get_goal仍active，本轮新增适用证据构成进展；P0-10模型构造点writer/领域声明、E12分类/RunRegistry准确writer、Hook原operation/丢回复、title外部drain及C completeness行为待交保持具体未完，不complete/blocked/paused，不重复已通过探针或启动阶段2。

### 剩余依赖复核：连续无进展第1轮

上一goal turn为新增原owner冷核对3项及整文件11/11实际证据进展。本轮get_goal返回active，当前README最新仍17:43 unknown类型批准；本轮只实读关联总表/A/B/C交接及准确源码，没有新的writer/公共语义批准或owner行为交付，没有已确认live process/job可等待，不以文档或意向称verified wait。

当前不可独立推进的准确边：

- P0-10：ProjectModelRuntimeBundle字段初始化registry，stage仍按provider factory/modelFactory/native三分支直接选择，未消费assembly记录；该准确文件未分配writer、C领域声明未交，E不能在父bundle虚报其已创建前验证。原请求见本文件:359。
- P0-09 E12：GatewayAgentEventProjector仍只投影usage/finishReason；RunRegistry.append仍按aborted_streaming推state。原host resultType/errors可选方案与max_turns公开映射尚未批准，RunRegistry准确writer未分配，不能直接实施或从stopReason补猜。
- P0-11：HookRuntimeRunInput仍无host原operation/invocation身份，A/B未给全scope触发身份与丢回复双端入口；已有本地串行/重入/bail不替代该证据，不能用文本/事件名建去重账。
- P0-12：TurnRunner.dispose当前明确“不等待忽略取消的network request”，只abort+迟写guard；A原title owner尚未交实际drain合同/实现，E不能将既有late-title写屏障认证为外部释放或绕过owner另做资源树。
- 17:43 accounting：E类型/原映射已交；TokenStatsCollector当前RouterCostSource仍无unknown、aggregate无completeness。C原记录集合live/cold实现及联合证据尚未交，E不并发修改其整文件，也不对fixture计数追加无新意义的通过测试。严格旧冻结peer原件仍未提供，不拿HEAD或旧dist冒充。

上述公共/跨域条件约束相关未完项；当前授权内其他已知修复和适用定向证据已交，不扩相邻用例或阶段2以制造进展。此轮分类为no progress第1轮（不计前轮进展），保持active/incomplete，未到blocked三轮阈值。不complete/paused/blocked，无生产/测试修改或重跑，仅本记录追加；无shared dist/提交推送部署/跨聊/agent。

### 同一依赖复核：连续无进展第2轮

本轮get_goal仍active；上轮只有依赖核对与记录，无实现/新适用证据，按no progress第1轮计。再次实读README最新17:43批准、A/B/C末段及准确生产符号：ProjectModelRuntimeBundle无assembly消费，GatewayAgentEventProjector/RunRegistry无resultType映射，TokenStatsCollector仍无unknown枚举/completeness；未出现模型准确writer/领域声明、E12公开分类批准、Hook原身份丢回复或A title实际drain新交付。五条原阻塞与前节相同，未因重述改名。已交E字段/映射及11/11 TCP证据不重复运行；无已确认live handle，不能称verified wait。

没有可独立推进的剩余已授权动作，本轮no progress第2轮，保持active/incomplete，尚未达到blocked三轮阈值。仅追加本记录，不改源码/测试/其他组或重新提新方案；不complete/paused/blocked，无shared dist/提交推送部署/跨聊/agent。

### 同一依赖第3轮核对与实际blocked

本轮再次实读README、A/B/C交接与ProjectModelRuntimeBundle/projector/RunRegistry/stats/title准确符号：最新授权仍17:43；无原五条依赖的新writer/语义批准或owner行为交付。前两轮均为同一条件下no progress，本轮亦无独立可推进动作或已确认live handle，不把文件核对/文档追加算进展或verified wait。满足连续三轮真实阻塞阈值后，已实际调用update_goal(status=blocked)，返回status=blocked、updatedAt=1792404123；不是complete/paused，也未重建或缩小objective。

恢复所需原交接：协调分配ProjectModelRuntimeBundle准确writer并取得C三分支领域声明；批准E12 resultType/errors兼容与max_turns映射、RunRegistry准确writer；A/B提供Hook原operation身份和丢回复双端入口；A title owner提供实际drain合同/实现；C消费已交completeness类型并交原记录live/cold计数行为。原E类型/映射8项、TCP11项及其他交付保持，不能代替这些未完边。blocked后停止goal工作；仅本记录追记真实返回，无源码/测试/重复验证/共享dist/提交推送部署/跨聊/agent。

### 18:14模型装配接续登记

已核对README18:14新增分配，E唯一writer `src/cli/ProjectModelRuntimeBundle.ts`及新增`tests/cli/E-phase1-model-assembly.spec.ts`。继续execution-discipline，实际get_goal仍blocked(updatedAt1792404123)，工具无resume，不虚报恢复/重建。新授权解除该子项writer依赖，立即执行，不受其余四条依赖阻断。来源P0-10 MF01–11、C.md:75模型声明及实际ModelRuntime/ModelInvocationProviderRegistry。

方案沿既有ModuleAssemblyRecord/validate：三分支选中入口在registry/factory/native provider创建前校验；模型contract/version没有既有数字版本，明确标unversioned，不用wire v2或host版本代替。project-generation scope用本bundle原实例身份，provider route/lease由原Registry拥有；modelFactory返回runtime仍借用，bundle从不dispose它。factory返回provider实际方法/route身份在register前整体校验，重复route在任何注册前拒绝；返回前内部部分资源仍属factory清理责任，不能凭事后反射认证其内部创建前能力。返回对象已交bundle但验证/注册失败时，未注册资源进入本bundle临时rollback列表，dispose逆序等待并保留所有错误；已注册资源只由原Registry释放，不新建运行registry。未知模型安全能力/逐attempt完整观测不填假声明，缺能力显式incomplete。先落准确实现和专属测试，C追加领域声明后再核对差异。

C.md现18:14三分支已实读补齐（:77–87）：确认unversioned仅未声明标记、factory内部创建前实例声明缺省、借用runtime不释放及原Registry权威。E据此将host选择factory记录与实际返回provider记录分开，factory只声明call，不把它当已创建provider六方法；另声明原registry route/generation/lease唯一authority，provider依赖原registry，借用分支不接管内部state。没有数字version认证或wire变动。首轮专属9/9通过、原reload三项3/3通过；strict首轮fixture缺完整PilotConfig而TS2352，补agent/extension和结构化fixture时一轮括号语法失败，纠正后运行9/9、strict仅缺ProviderConfig.headers。已补全部真实必填字段，增选中非法factory早拒及部分注册失败双类清理测试，最终结果另记；前述类型/语法失败不归环境或生产。

本次接续已收取专属最终结果：`tests/cli/E-phase1-model-assembly.spec.ts` **11/11通过**（d0cd91），该入口strict ES2022/NodeNext/noEmit exit0（5a94b0）；最新生产源码后复跑原`model-provider-runtime-lifecycle.spec.ts`准确三项`staged project runtime reload|failed staging disposes|concurrent reload calls`，**3/3通过**（c78df7），无skip/todo，不累计此前重复运行。scoped diff-check exit0。覆盖三分支纯声明、缺方法/重复route注册前拒绝、借用runtime不释放、原Registry lease实际排空、部分注册失败的pending逆序清理及所有清理错误保留。factory返回前内部资源缺预创建声明/rollback句柄仍未认证；unversioned仅未声明标记，不能认证严格模型版本或外部provider。

### 18:14交付消费接续登记

已实读C.md:358交付：原collector已生成live/cold完整性、Router/adapter沿原发送事实计数，C报告68/68及strict；不再列“C尚未实现”为当前阻塞。修改前登记仅E原`tests/cli/E-phase1-accounting-completeness.spec.ts`，新增真实TokenStatsCollector原JSONL重建→ProjectRuntimeRegistry原映射→SDK JSON读取的本地连接测试，覆盖真实零/current unknown/旧缺来源/known混合及model/role计数；不写C生产/测试，不造第二统计账，不称实际Gateway进程/外部provider或冷logicalCall结算。

B.md:123已交可信原身份来源及同实例TCP丢回复双端测试，A.md末段已交TurnRunner原title调用await和native body清理gate。E正在直接复跑这两个准确入口；Hook全scope身份仍待A原触发scope与公共兼容字段批准，不能把原reply cache当Hook持久收据。title原“不等待网络请求”结论已被A实现取代；adapter吞清理错误、SDK/custom隐藏网络资源及有界关闭仍未认证。实际get_goal仍blocked，继续已授权具体消费，不虚报resume或整组完成。

上述B/A两个入口合跑 **7/7通过**（2a16b4）：Hook1、title6，0skip/todo。确认可信原module call重连后callback仅一次，以及非合作title实际等待/错误保留与已测native body cleanup gate；保留A已测native adapter吞清理错误限制。新增collector连接测试与C unknown三项首跑11/11通过（166299），strict暴露新测试局部对象直接断言完整ProjectRuntime的TS2352（17d3ab）；改用本文件既有fixture接收真实collector snapshot/session requestLog/modelUsageSnapshot，继续验证，不在生产添加断言或伪造完整runtime。

最终 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec tests/cli/E-phase1-accounting-completeness.spec.ts` **8/8通过**（499f9a），同入口`tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck --jsx react-jsx` exit0（7ac0bb）。真实collector读入原legacy行后observe实际零/unknown/paid，live与独立cold各自snapshot/requestLog/model-role结果经过原Gateway映射与SDK JSON transport，已知小计1、计数1/1/1相同，legacy原行/整个JSONL不变，unknown无cost，真实零cost保留0；修改映射副本不影响原stats。fixture仅替换ProjectRuntimeRegistry.resolve返回值，不启动真实Gateway进程或外部provider，不认证冷logicalCall结算或严格旧peer。最终四个本轮限定文件diff-check exit0（31756d）；模型专属11、reload3、B/A7及accounting8各按上述准确执行记录，重跑不累加为新用例。

本次只改E已登记模型生产、两专属测试及本记录；C/A/B生产与测试仅只读消费，未写其他组、shared dist、依赖/lock，无跨聊/agent/提交推送部署。branch仍standalone_alpha1_clean_1009、HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1，Node22.23.3；所有本轮test/type exec均已收取退出。goal工具仍blocked(updatedAt1792404123)，本轮有实际模型实现与新连接证据，不把旧工具标签当停止新授权依据，也未虚报resume/complete或重建goal。

当前准确未完交接：①E12 `resultType/errors`公共兼容、`max_turns`具体SDK/RunRegistry映射及`src/gateway/run/RunRegistry.ts`唯一writer仍需协调批准，不把有界停止推success；②Hook现已具备B原可信call来源/同实例丢回复证据，但A host input/session触发scope与恢复owner合同、LifecycleDispatchInput/HookRuntimeRunInput兼容字段仍未交批，全scope一次性未认证；③A title host await及已测body cleanup已交且复验，native SessionTitleGenerator吞cleanup原错与SDK/custom实际网络释放仍需原provider域处理；④模型factory返回前内部声明/rollback及严格旧冻结peer原件仍有明确限制。C原completeness行为已交并消费，不再重复列为未实现阻塞。全E保持未完成，不启动阶段2或里程碑验收。

### 18:44 Hook最小身份传播方案（待公共批准，尚未实施）

消费总表18:44及本次明确指令，只追加本文件；只读B.md:123–140、Lifecycle/Hook公开输入、原sidecar call/cache/handshake及HTTP executor。A三处scope交接当前尚未落盘。实际get_goal仍blocked(updatedAt1792404123)，无resume/complete/recreate。模型11/11、collector映射8/8、C计数68/68均保留已交，不重复当阻塞；title `src/session/title/SessionTitleGenerator.ts`已分配A，E不写或重复网络夹具。

拟公共最小形状（仅提案，需协调批准及A来源确认）：共享类型拟放低层`src/extension/hooks/protocol/input.ts`，避免HookRuntime反向依赖Lifecycle实现；`src/lifecycle/protocol/payloads.ts`和`src/extension/hooks/execution/HookRuntime.ts`引用同一类型，各只增加`execution?: HookExecutionIdentity`。名字是字段方案，不是已存在接口。

```ts
export type HookExecutionIdentity = Readonly<{
  sessionId: string;
  turnId?: string;
  runId: string;
  operationId: string;
  requestId?: string;
  messageId?: string;
  idempotencyKey?: string;
}>;
// LifecycleDispatchInput / HookRuntimeRunInput:
// execution?: HookExecutionIdentity;
```

字段的精确含义与来源：

| 字段 | sidecar现成可信来源 | 本地/缺失行为 |
| --- | --- | --- |
| sessionId、turnId | `sidecarDefaultModuleDispatcher.dispatchLifecycle`的`options.input.turn`，不用call.payload自报值 | sessionId须与宿主原baseInput.sessionId一致；turnId仅该触发确有原turn时提供，session级触发不猜turn。A交真实scope后接入 |
| runId、operationId | 原`call.runId/operationId`，已由`SidecarTurnProtocol.assertModuleCallIdentity`核对当前执行 | 是parent业务operation，不能冒充每个Hook副作用的独立操作。A若无真实run/operation，不从observation fallback UUID或event拼造，整个execution缺省，明确无身份保证 |
| requestId、messageId | 原`call.requestId/messageId`，是该次module dispatch/消息身份 | 本地原调用尚无对应身份则缺省，不新分配UUID。缺requestId不能据parent认定同一次dispatch；messageId仅原传输消息可用，无跨owner/重启唯一性保证 |
| idempotencyKey | 原`call.idempotencyKey`，当前为parent execute传播值 | 保留缺省；不是每个Hook的副作用幂等键，不按该值合并多iteration/多个hook |

此次最小形状不增加attempt、provider generation、recovery能力或持久确认等级，不从没有的来源填值。现有signal独立保留；`ModuleCallRequest`和`HostLifecycleModuleBinding`没有deadline字段，本提案不新增wire期限，不因身份传播重算期限。若后续需要absolute deadline，须由A/B给原值和接收方后另列可选接线；现有父操作signal/期限控制不因本提案改变。

拟实施边与兼容行为（仍待批）：E拟writer `src/extension/hooks/protocol/input.ts`、`src/lifecycle/protocol/payloads.ts`、`src/lifecycle/runtime/LifecycleRuntime.ts`、`src/extension/hooks/execution/HookRuntime.ts`、已分配`src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts`及新增E专属测试。跨域`HostLifecycleRuntime`/B hostAdapters、本地A触发由原owner消费，未分配文件不抢写；准确writer需协调确认。LifecycleRuntime在调用HookRuntime时独立转发宿主execution，不从`payload.execution`或`hookInput.execution`提取；入队时复制并冻结信封，防调用方排队期间改身份。存在信封但必需ID为空/类型错误或session/已知turn不匹配时，在任何hook开始前拒绝，沿现有异常传播，不新造公共业务错误码或补确定失败收据。不得把信封缺省当实现错误而拒旧caller。

旧caller完全缺省execution时，原匹配、FIFO、bail、signal、返回形状和best-effort错误行为保持；不生成身份、不宣称once-only/可冷恢复。旧自定义LifecycleRuntime忽略可选字段仍可运行，但标身份透传未认证。直接HookRuntime.run caller也必须由可信宿主提供顶层execution；任意业务payload带同名字段只算普通payload，不能提升为权威身份。新字段仅host内传递，API v2、持久格式及HTTP/command/callback现有payload不在此最小提案中扩展；`PilotDeckHookInput`保留原输出。若要让外部HTTP/command/callback消费身份，必须单列保留字段覆盖顺序、legacy snake转换、严格reader兼容和每个匹配hook的稳定原身份来源，不能仅在JSON加parent字段就宣称外部幂等。当前callback/http只取hookInput，这个外部消费缺口明确保留。

现成不同scope/重投风险依已有条款界定（ME `module-entity-contract.zh.md`:48、193、301、307–308、392、610；不新增政策）：

| 实际边 | 当前保证/风险 | 允许的处理边界 |
| --- | --- | --- |
| 同一活跃SidecarTurnProtocol丢回复 | 原cache以messageId查找，并核对run/operation/request/idempotency/module/payload；缓存发生在回复发送前，B双端已证明callback只一次 | 原resume只重送同一response，不能再次调用dispatch；本提案不加第二cache |
| 重连到另一moduleInstance | 原hello核对moduleId/moduleInstanceId，变更抛SidecarInstanceRestartedError，不继续原stream；connectionGeneration正常变化不是新业务operation | 保持原unknown/原owner核对，不将新实例当有旧Hook确认 |
| 同parent再次调用HostLifecycleRuntime.dispatch | 每次新requestId/messageId，旧response cache不会命中；可能是合法下一iteration，也可能是调用者错误地以新dispatch代回复重投 | 不能按event/run/parent key去重，不能把新request当证明未执行；若意图恢复原副作用，须原dispatch身份及原owner确认，缺失则unknown且不自动重执 |
| 新protocol/session/HookRuntime/进程重启 | cache是原protocol实例局部；HookRuntime FIFO/AsyncHookRegistry没有整个dispatch副作用收据。相同裸parent ID在新scope不会被此cache识别 | 必须核对原session/turn/run与scope绑定；原外层turn ledger只证明turn状态，不证明逐Hook副作用。没有持久原Hook owner查询，不能认证跨scope一次性或自动重试 |
| HTTP已发送后读回复失败 | 当前HttpHookExecutor返回non_blocking_error且不重试；错误结果本身不能证明服务未执行 | 不因该outcome或新request/换scope自动重发；原服务副作用确认能力缺失时保留未知限制。传播parent身份本身不解除该限制 |
| 一次dispatch匹配多个Hook或async回复 | 同一信封覆盖整个dispatch；hookName可能重复，async output.invocationId是外部异步任务身份 | 不能用event/hookName/async任务ID代当前Hook业务身份，不把AsyncHookRegistry变成dispatch ledger |

没有证据显示当前正常resume跨scope执行；上述是源码可见保证范围及误用风险，不新报已复现bug。后续最小验证仅随获批改动覆盖：原call精确传播、payload伪装无效、信封冲突在副作用前拒绝、旧caller保持、多iteration同event照常分别执行、原丢回复cache不重复dispatch。已有7项与外部网络夹具不为本方案重复运行；不启动未批生产修改。A仍需交hostInputHooks、SessionStart/Setup/SessionEnd原scope/顺序及逐Hook恢复查询合同，协调据此批准字段/writer及外部传播子边后继续。

### 19:14 Hook身份实施登记

已读总表19:14及A.md“18:44 title adapter及Hook宿主身份准确交接”，get_goal实返blocked(updatedAt1792404123)，不resume/complete/recreate。公共最小方案及五准确生产writer已批准：`src/extension/hooks/protocol/input.ts`、`src/lifecycle/protocol/payloads.ts`、`src/lifecycle/runtime/LifecycleRuntime.ts`、`src/extension/hooks/execution/HookRuntime.ts`、`src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts`。修改前登记新增E专属`tests/extension/E-phase1-hook-identity.spec.ts`，仅身份/伪装/冲突/冻结/旧caller/合法同event多iteration，不复跑原丢回复或外部网络夹具。

实现沿共享HookExecutionIdentity及可选execution，校验并白名单复制冻结后入队；session与宿主base/HookInput一致，已携带turn字段时核对同值（不从payload生成缺失身份），sidecar身份仅原call与host turn。A确认SessionStart/Setup每submit、SessionEnd该submit收尾，缺原run/operation则execution缺省，不替A造ID。没有逐Hook持久owner/收据，不增ledger/cache、不向HTTP/command/callback外部payload注入execution；后续A/B各在已登记原入口消费本轮实际签名。

实际签名现已落地，供A/B按原入口消费：`HookExecutionIdentity`及纯校验复制函数`copyHookExecutionIdentity(execution: HookExecutionIdentity | undefined, scope: { sessionId: string; turnId?: unknown }): HookExecutionIdentity | undefined`从`src/extension/hooks/protocol/input.ts`导出；`LifecycleDispatchInput.execution?: HookExecutionIdentity`与`HookRuntimeRunInput.execution?: HookExecutionIdentity`引用该唯一类型。必需sessionId/runId/operationId、可选turnId/requestId/messageId/idempotencyKey均为非空字符串；仅缺省undefined兼容，提供null/非法值拒绝。白名单复制冻结，不透传额外字段，不生成ID。Lifecycle先核对base session，再由HookRuntime在入队前核对实际hookInput的session/已携带turn，始终不从payload提取身份。sidecar在原dispatch点从call和host turn构造同型信封并冻结，HTTP等executor仍只接收原hookInput。

专属首次5/5通过（b550e1），strict首轮仅测试mock参数隐式any（662ab1），已标注HookRuntimeRunInput，不修改生产类型规避诊断。最终结果另记；未重跑B原丢回复/外部网络夹具。

最终命令`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec tests/extension/E-phase1-hook-identity.spec.ts` **5/5通过**（2f7ff3），无skip/todo；同入口strict ES2022/NodeNext/noEmit **exit0**（73fb7d），上述五生产+专属测试+本记录scoped diff-check exit0（0476c1）。五项准确覆盖白名单/非法字段/session-turn冲突、Lifecycle复制冻结与payload伪装不提权、旧caller及冲突副作用前拒绝、原Hook队列接纳后源对象/字段替换不改变信封、同event同parent key不同dispatch照常两次执行、sidecar原call+host scope传播和无外部payload注入。最后一项是直接原dispatcher+Lifecycle/Hook实际callback，本轮没有重复真实TCP丢回复或HTTP网络夹具，不扩为跨进程/跨重启Hook确认。

供协调/A/B消费：公共声明/验证复制/sidecar传播已可用，A按原submit options闭包、B按原可信binding/dispatch来源接入；缺run/operation就省略整个execution，禁止新造ID或按parent key合并handler。五文件writer本轮按批准写入，保留其既有dirty修改；没有修改A/B/C文件、公共wire/持久格式或外部payload，无shared dist/commit/push/deploy/跨聊/agent。所有exec均已退出；最终get_goal仍blocked(updatedAt1792404123)，未resume/complete/recreate。此交付仅解除身份透传子边，逐Hook持久确认owner仍不存在，整个P0-11/阶段1 E未完成。

### 全项目catch日志：E盘点与实施登记

已读`catch-logging.md`及用户新增整个项目生产范围授权，继续execution-discipline。实际goal仍blocked(updatedAt1792404123)，不虚报resume/complete/recreate。此为新增横向日志工作，不扩其他功能。目录writer沿表，精确文件级交接优先：`src/agent/modules/transport/sessionOperationLedger.ts`归A不写；B原`src/lifecycle/runtime/LifecycleDispatcher.ts`及`src/agent/modules/lifecycle/hostLifecycleRuntime.ts`接线文件仍归B（当前无catch）。C尚未取得CLI summary装配文件writer，原`ProjectSessionRuntimeBundle.ts`/`SessionContextRuntimeBundle.ts`仍E，本轮仅日志。Gateway RunRegistry本次目录授权仅日志，不实施待批E12分类。

AST首轮盘点生产catch及同等Promise.catch：adapters262、cli131、composition20、extension63、lifecycle0、gateway116、web24、SDK75、原E transport43，共734候选路径。包括第三方库的`.catch(handler)`注册候选，须按实际语义核对，不能把候选总数当漏日志数。无catch目录lifecycle已明确；其余目录无catch文件由AST完整遍历覆盖。既有logger主要console.warn/error与channel注入ChannelLogger，未发现统一logger模块；复用原输出，stdio仅stderr（console.debug在Node走stdout，不直接用于stdio）。预期取消/可选探测debug/info过滤，真实异常/清理warn；不dump请求、凭据、业务payload，保持原Error对象/返回/fallback。日志底层自身失败必须防递归且不影响原路径。

实施前准确文件/位置清单（行号为本轮盘点时；只登记日志写入，不改变原文件级领域owner）：

| 文件 | catch/Promise.catch原位置 | 状态 |
| --- | --- | --- |
file:///Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/[eval1]:3
const rows=[];for(const root of roots){let total=0;const walk=p=>{for(const e of fs.readdirSync(p,{withFileTypes:true})){const f=path.join(p,e.name);if(e.isDirectory())walk(f);else if(/\.(ts|tsx|js|mjs)$/.test(f)){const sf=ts.createSourceFile(f,fs.readFileSync(f,'utf8'),ts.ScriptTarget.Latest,true);const lines=[];const visit=n=>{if(ts.isCatchClause(n)||(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==='catch'))lines.push(sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1);ts.forEachChild(n,visit)};visit(sf);if(lines.length){total+=lines.length;rows.push(`| \`${f}\` | ${lines.join(', ')} | 待逐路径核对/补齐 |`)}}};walk(root);if(total===0)rows.push(`| \`${root}\` | 无catch | 已盘点 |`)}console.log(rows.join('\n'));
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           ^^^^^^^

SyntaxError: Unexpected identifier 'console'
    at compileSourceTextModule (node:internal/modules/esm/utils:346:16)
    at ModuleLoader.createModuleWrap (node:internal/modules/esm/loader:266:12)
    at ModuleLoader.eval (node:internal/modules/esm/loader:306:23)
    at node:internal/process/execution:73:24
    at asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:117:11)
    at Object.runEntryPointWithESMLoader (node:internal/modules/run_main:139:19)
    at evalModuleEntryPoint (node:internal/process/execution:72:47)
    at node:internal/main/eval_stdin:36:5
    at ReadStream.<anonymous> (node:internal/process/execution:201:5)
    at ReadStream.emit (node:events:519:28)

Node.js v22.23.3

另登记需协调明确的两个内部兼容helper路径：拟`src/composition/catchLogging.ts`与独立SDK包`packages/sdk/src/catch-logging.ts`，只包装现有console与规范错误摘要，不加后端/配置/公共API。已提交选择问题，批准前不依赖新helper修改生产。运行时插件mjs属于本次已盘点生产入口（browser安装脚本用途另列），不默默排除；其日志不污染stdio。专属验证拟`tests/composition/E-catch-logging.spec.ts`及SDK专属`packages/sdk/test/E-catch-logging.test.ts`，不改lock/shared dist。

用户现已明确回复“批准两个内部 helper”。原清单误写入失败盘点脚本输出，以下为重新执行AST成功所得准确位置，取代上方无效清单；原错误保留为执行历史。排除A的sessionOperationLedger及两个helper自身防递归catch。helper复用RuntimeObservation/stderr，SDK保持包内独立；不自动按ENOENT/AbortError全局降级，级别由实际路径选择。两个专属helper测试已写入，结果待验。

Composition原20条catch已补，另补assembly allSettled拒绝日志；Hook原9条已补，保留输出/取消/observer隔离。首批helper+assembly+public-host lifecycle实际28/28通过。后续按下表原位置实施AST定点插入（保留原格式/异步返回/throw），已有直接logger调用复用批准helper而不追加同层双日志；可选channel logger通过同一helper保留注入logger且补缺省stderr，logger抛错亦隔离。等级按每条实际探测/取消/失败分支选择，不能以关键字存在替代路径验证。浏览器GatewayBrowserClient使用独立SDK helper以免引入Node RuntimeObservation；standalone插件mjs不能依赖宿主TS，使用同格式的本地stderr诊断函数并明确防递归限制，不新增后端。

补盘点等价then第二拒绝回调（原catch清单未计）：`GatewayRuntimeRefreshBundle.ts:149`、`ProjectRuntimeRegistry.ts:448/639`、`pilotdeckServer.ts:196/197`、`SessionRouter.ts:118/517`、`InProcessGateway.ts:513`、`GatewayElicitationChannel.ts:212`、SDK `client.ts:2775/3165/4003`、`embedded.ts:244`、`hook-server.ts:100/354`、`mcp-server.ts:99/233`、`session-store.ts:158/440`、`transport.ts:80`、`agentLoopSidecarServer.ts:187`。纯复用业务operation/cleanup的两处需保持调用签名，其他17处已补。GatewayRuntimeRefreshBundle仅此日志路径新增writer登记；既有warn/onDiagnostic保留原回调并在helper内隔离失败。当前第二批实际187/187通过，独立SDK noEmit通过；宿主严格入口检查报D所属LspService:63、SessionExecutionProvider:134、grep:391缺logCatch名字，不抢写。

补盘点allSettled等价吞错位置（实施前行号）：ProjectRuntimeResourcesBundle:444、ProjectRuntimeRegistry:501/1398、SessionInteractionBundle:308、pilotdeckServer:244；SessionRouter:222/454/458/462、GatewayElicitationChannel:221；PluginRegistry:107/131/190；SDK client:1084/1775/2727/3703、mcp-server:124；agentLoopSidecarServer:247、sidecarDefaultModuleDispatcher:279/280。保持原Promise结果/聚合/cleanup语义，仅结果拒绝逐项日志；composition/moduleAssembly已有逐项stopAccepting日志不重复补。另将153处当前可用的真实关联补入诊断，选级/关联读取均在helper保护范围内；QQ原sessionId可null，helper过滤未定义/null而不制造ID。初次加强关联的宿主strict仅QQ三处nullable报错，已按真实可空形状修helper；未把初次exit2报通过。

| 文件 | 原catch位置 | 状态 |
| --- | --- | --- |
| `src/adapters/channel/api-server/ApiServerChannel.ts` | 73, 119, 188, 202, 312, 334, 346, 349, 388 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/bluebubbles/BlueBubblesChannel.ts` | 127, 148, 174, 224, 259, 265 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/dingtalk/DingTalkChannel.ts` | 15, 73, 81, 90, 110, 139, 165, 241, 285 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/discord/DiscordChannel.ts` | 14, 76, 86, 95, 122, 148, 200, 218, 231, 246 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/email/EmailChannel.ts` | 15, 21, 103, 122, 149, 159, 183, 191, 194, 223, 249, 299, 323 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/feishu/FeishuChannel.ts` | 33, 230, 251, 272, 343, 354, 364, 405, 429, 451, 460, 473, 573, 576, 626, 727, 746, 771, 807, 829, 857, 870, 906, 915, 942, 955, 981, 990, 1014, 1022, 1036, 1077, 1085, 1206, 1221 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/homeassistant/HomeAssistantChannel.ts` | 15, 154, 167, 177, 226, 292, 318, 368 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/loadEnabledChannels.ts` | 134 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/matrix/MatrixChannel.ts` | 16, 82, 89, 95, 102, 111, 143, 169, 219, 243 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/mattermost/MattermostChannel.ts` | 13, 71, 92, 125, 134, 146, 169, 195, 253, 281, 305 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/protocol/ChannelCommandRegistry.ts` | 155, 194, 293 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/protocol/ChannelRuntimeStatus.ts` | 57 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/protocol/ChannelStatePersistence.ts` | 34, 47, 97, 98 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/protocol/ImAttachmentDelivery.ts` | 32 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/protocol/ImLiveReplyController.ts` | 289, 535, 564, 587, 682, 724, 749, 767, 790, 804, 827, 853, 885, 950 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/protocol/ImPermissionHelper.ts` | 257, 302 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/qq/QQChannel.ts` | 103, 135, 160, 205, 230, 280, 298, 355, 373 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/qq/qqbot-gateway.ts` | 80, 274, 302 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/signal/SignalChannel.ts` | 112, 135, 154, 159, 176, 191, 217, 267, 304, 308 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/slack/SlackChannel.ts` | 12, 72, 85, 94, 127, 153, 210, 239 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/sms/SmsChannel.ts` | 16, 83, 103, 138, 152, 181, 201, 211, 237, 287, 310 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/telegram/TelegramChannel.ts` | 14, 62, 77, 86, 106, 132, 184, 204, 216 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/tui/TuiChannel.ts` | 48 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/tui/app/TuiApp.tsx` | 67, 106, 166, 183, 247, 280 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/webhook/WebhookChannel.ts` | 96, 166, 197, 230, 285, 337 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/wecom/WeComChannel.ts` | 254, 295, 337, 417, 551, 605, 630, 860, 870, 880, 950, 1008, 1035, 1095, 1177, 1312, 1566, 1573, 1657 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/wecom-callback/WeComCallbackChannel.ts` | 129, 198, 202, 220, 246, 296, 326, 337 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/weixin/WeixinChannel.ts` | 179, 180, 326, 390, 424, 440, 474, 620, 687, 697, 753, 816, 886, 985, 995, 1097, 1215, 1260 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/channel/whatsapp/WhatsAppChannel.ts` | 105, 130, 147, 170, 205, 231, 281, 304, 310, 326, 336 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/web/httpRouter.ts` | 52, 98, 140 | 已补齐/复用；集成验证边界见下文 |
| `src/adapters/web/projectFiles.ts` | 106, 134, 229 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/ExtensionWatchManager.ts` | 60, 143 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/GatewayCommandCatalogBundle.ts` | 65 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/GatewaySessionHistoryBundle.ts` | 226, 231, 252, 258 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/GatewaySessionResourceLeaseBundle.ts` | 36 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/GatewaySubagentRuntimeBundle.ts` | 82, 87, 92 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/GatewayTelemetryBundle.ts` | 53, 59 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/GatewayUploadedAttachmentBundle.ts` | 44, 77 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/LocalGatewayBootstrapBundle.ts` | 59 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/LocalGatewayLifecycleBundle.ts` | 91 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/PilotDeckServerBootstrapBundle.ts` | 24, 34, 61 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/PilotDeckServerShutdownBundle.ts` | 50 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/ProjectAutomationBundle.ts` | 177, 233, 241, 342, 349 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/ProjectMemoryMaintenanceController.ts` | 86 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/ProjectModelRuntimeBundle.ts` | 81, 83 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/ProjectRouterEventBusProvider.ts` | 35, 39, 46, 52 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/ProjectRuntimeRegistry.ts` | 377, 387, 437, 478, 496, 633, 643, 958, 1040, 1147, 1385, 1493, 1498, 1630, 1646, 1839, 1932 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/ProjectRuntimeResourcesBundle.ts` | 307, 335, 338, 425, 445 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/ProjectSessionFactory.ts` | 164, 169, 175, 221, 225, 230, 327 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/ProjectSessionRuntimeBundle.ts` | 478, 486, 494, 716, 717 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/SessionAgentConfigBundle.ts` | 68, 78, 100, 109 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/SessionContextRuntimeBundle.ts` | 193 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/SessionInteractionBundle.ts` | 204, 248, 293, 301, 322, 336, 350, 351 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/SessionMcpRuntimeBundle.ts` | 55, 56, 122, 123, 145 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/SessionSubagentContinuationBundle.ts` | 77 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/SessionToolCompositionBundle.ts` | 65 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/commands/gatewaySetup.ts` | 184, 211, 242, 414, 432, 536, 577, 590, 620 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/createLocalGateway.ts` | 999, 1032, 1038, 1132, 1136, 1158, 1171, 1177, 1248, 1349, 1384, 1385, 1498, 1576, 1577, 1683, 1909, 1971, 1976 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/pilotdeck.ts` | 93, 158, 169, 340, 360, 630 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/pilotdeckServer.ts` | 131, 165, 176, 245, 276, 324 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/proxy.ts` | 116, 140 | 已补齐/复用；集成验证边界见下文 |
| `src/cli/sdkCli.ts` | 170, 188 | 已补齐/复用；集成验证边界见下文 |
| `src/composition/HttpModuleClient.ts` | 64, 116, 122 | 已补齐/复用；集成验证边界见下文 |
| `src/composition/activeRuntimeTextParsing.ts` | 51, 58 | 已补齐/复用；集成验证边界见下文 |
| `src/composition/moduleAssembly.ts` | 223, 249, 250 | 已补齐/复用；集成验证边界见下文 |
| `src/composition/nativeApprovalSessionResolver.ts` | 31, 111 | 已补齐/复用；集成验证边界见下文 |
| `src/composition/nativeHostCapabilityProvider.ts` | 267 | 已补齐/复用；集成验证边界见下文 |
| `src/composition/nativeSopAuthority.ts` | 27 | 已补齐/复用；集成验证边界见下文 |
| `src/composition/publicApprovalHttpTransport.ts` | 24, 38 | 已补齐/复用；集成验证边界见下文 |
| `src/composition/publicHostHttpTransport.ts` | 30, 68 | 已补齐/复用；集成验证边界见下文 |
| `src/composition/publicHostRuntimeAdapter.ts` | 157 | 已补齐/复用；集成验证边界见下文 |
| `src/composition/publicHostWire.ts` | 23, 30, 39 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/hooks/config/matchHook.ts` | 17 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/hooks/events/HookExecutionEventBus.ts` | 61, 64 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/hooks/execution/AgentHookExecutor.ts` | 44 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/hooks/execution/CallbackHookExecutor.ts` | 111 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/hooks/execution/CommandHookExecutor.ts` | 59 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/hooks/execution/HttpHookExecutor.ts` | 35 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/hooks/execution/PromptHookExecutor.ts` | 44 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/hooks/execution/parseHookOutput.ts` | 45 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/plugins/builtin/browser-use/scripts/install-browser.mjs` | 60 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/plugins/builtin/funasr/funasr-local-mcp.mjs` | 61, 85, 91, 115, 156, 175 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/plugins/builtin/loadBuiltinPlugins.ts` | 22, 35 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/plugins/discovery/discoverLocalPlugins.ts` | 18, 28, 48, 59 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/plugins/loading/PluginCommandLoader.ts` | 84, 93 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/plugins/loading/PluginLoader.ts` | 80, 93 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/plugins/runtime/PluginRegistry.ts` | 156, 157 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/plugins/runtime/PluginRuntime.ts` | 268, 416, 511, 564, 596, 608 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/skills/SkillManager.ts` | 242, 272, 307, 339, 356, 385, 441, 458, 586, 634, 642, 670, 686, 690, 710, 724, 805, 817, 849, 881, 935 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/skills/migrateLegacyBundledSkills.ts` | 110, 127, 144 | 已补齐/复用；集成验证边界见下文 |
| `src/extension/skills/migrateSkills.ts` | 171, 246, 253, 265, 348 | 已补齐/复用；集成验证边界见下文 |
| `src/lifecycle` | 无catch | 已盘点 |
| `src/gateway/GatewaySessionLiveProjectionBundle.ts` | 111, 114, 157 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/SessionRouter.ts` | 163, 167, 492, 549 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/client/GatewayAgentEventProjector.ts` | 574, 631 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/client/GatewayManualCompactionCoordinator.ts` | 52 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/client/GatewayToolResultArtifactStore.ts` | 56 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/client/GatewayTurnReplacementCoordinator.ts` | 118, 121, 185, 228, 305 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/client/GatewayWsClient.ts` | 78, 103, 189 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/client/InProcessGateway.ts` | 634, 869, 907, 931, 1018, 1089, 1112, 1134, 1163, 1253, 1282, 1317, 1343, 1362, 1379, 1615, 1640, 1711, 1716, 1777, 1782, 1805, 1808, 2038, 2232, 2235, 2237, 2576, 3456 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/client/probeServer.ts` | 26, 42 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/dialog/GatewayAttachmentTurnComposer.ts` | 187 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/dialog/UploadStore.ts` | 63, 116, 144, 183, 232, 271, 309, 355, 358, 361, 364, 365, 390, 394, 416, 419, 426, 435 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/dialog/commands.ts` | 105, 111, 125, 130, 138, 149 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/dialog/projectFiles.ts` | 31, 83, 85, 177 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/elicitation/GatewayElicitationChannel.ts` | 146, 155, 160, 165, 172 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/memoryDiagnostics.ts` | 127 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/permission/createGatewayPermissionHook.ts` | 158 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/run/RunRegistry.ts` | 78, 87, 103, 118, 123, 130, 135, 139, 153, 154, 177, 302 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/server/GatewayWsConnection.ts` | 58, 78, 188 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/user-dialog/FileGatewayUserDialogStore.ts` | 321, 341, 351 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/user-dialog/GatewayUserDialogBus.ts` | 204, 247 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/user-dialog/GatewayUserDialogChannel.ts` | 174, 218, 243, 255 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/user-dialog/GatewayUserDialogJournal.ts` | 103 | 已补齐/复用；集成验证边界见下文 |
| `src/gateway/user-dialog/HttpGatewayUserDialogStore.ts` | 154, 204, 211, 479, 533 | 已补齐/复用；集成验证边界见下文 |
| `src/web/client/GatewayBrowserClient.ts` | 366 | 已补齐/复用；集成验证边界见下文 |
| `src/web/server/forkSession.ts` | 434, 437, 450, 498, 523, 524, 525 | 已补齐/复用；集成验证边界见下文 |
| `src/web/server/listProjects.ts` | 32, 42, 70, 88, 99, 135, 140, 147, 157, 176, 186, 210, 248 | 已补齐/复用；集成验证边界见下文 |
| `src/web/server/readSessionMessages.ts` | 428 | 已补齐/复用；集成验证边界见下文 |
| `src/web/server/replaceLastTurn.ts` | 188, 194 | 已补齐/复用；集成验证边界见下文 |
| `packages/sdk/src/browser-dialog.ts` | 92, 225 | 已补齐/复用；集成验证边界见下文 |
| `packages/sdk/src/browser-dom-dialog.ts` | 177, 218, 914 | 已补齐/复用；集成验证边界见下文 |
| `packages/sdk/src/client.ts` | 190, 948, 1054, 1277, 1297, 1763, 1814, 1845, 1872, 1928, 2030, 2032, 2048, 2097, 2712, 2842, 2865, 3345, 3682, 3751, 3865, 4056, 4061, 4100 | 已补齐/复用；集成验证边界见下文 |
| `packages/sdk/src/embedded.ts` | 261, 277, 292, 327, 358 | 已补齐/复用；集成验证边界见下文 |
| `packages/sdk/src/hook-server.ts` | 77, 88, 130, 173, 370, 384, 416 | 已补齐/复用；集成验证边界见下文 |
| `packages/sdk/src/manual-dialog-renderer.ts` | 89, 139, 148, 184 | 已补齐/复用；集成验证边界见下文 |
| `packages/sdk/src/mcp-server.ts` | 76, 87, 123, 143, 191, 244 | 已补齐/复用；集成验证边界见下文 |
| `packages/sdk/src/session-store.ts` | 142, 155, 183, 198, 224, 238, 326, 380, 387, 403, 404, 429, 584, 594 | 已补齐/复用；集成验证边界见下文 |
| `packages/sdk/src/terminal-dialog.ts` | 97, 112, 252, 521, 558 | 已补齐/复用；集成验证边界见下文 |
| `packages/sdk/src/transport.ts` | 98, 176, 186, 248, 289 | 已补齐/复用；集成验证边界见下文 |
| `src/agent/modules/transport/agentLoopExtensions.ts` | 63, 74, 87, 88 | 已补齐/复用；集成验证边界见下文 |
| `src/agent/modules/transport/agentLoopSidecarClient.ts` | 557, 706, 729, 948, 980, 993, 1120, 1138, 1167, 1168 | 已补齐/复用；集成验证边界见下文 |
| `src/agent/modules/transport/agentLoopSidecarServer.ts` | 143, 359, 447, 603, 606, 735, 754, 846 | 已补齐/复用；集成验证边界见下文 |
| `src/agent/modules/transport/moduleRuntime.ts` | 264, 340, 356 | 已补齐/复用；集成验证边界见下文 |
| `src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts` | 86, 92, 185, 187, 210, 634, 712 | 已补齐/复用；集成验证边界见下文 |
| `src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts` | 94, 106, 110, 207 | 已补齐/复用；集成验证边界见下文 |
| `src/agent/modules/transport/tcpAgentLoopSidecarConnection.ts` | 76, 84, 99, 103, 182 | 已补齐/复用；集成验证边界见下文 |
| `src/agent/modules/transport/tcpAgentLoopSidecarServer.ts` | 57, 83 | 已补齐/复用；集成验证边界见下文 |

#### E日志实施与验证收尾（2026-10-19）

上述表为实施前文件/位置清单，状态更新为已补齐或复用。原路径包含空catch、返回undefined/false/null/空集合的fallback、重抛、错误包装、observer隔离、清理/rollback、重试队列及取消；只加入诊断，保留原异常对象或原有cause包装、返回值、排空和聚合行为。默认warn，原明确错误路径保留error，预期取消/探测按debug/info；并非所有异常统一error。已有console/channel日志经helper复用，既有warn/onDiagnostic回调仍收到原参数且其失败被隔离。操作名中的行号是实施前定位标识，不表示修改后的当前行号。

两个已获批准的内部helper由E唯一维护：`src/composition/catchLogging.ts`、`packages/sdk/src/catch-logging.ts`。前者复用注入ChannelLogger或RuntimeObservation，缺省console stderr；后者包内独立，Node仅stderr、浏览器按console级别输出，不增加日志后端或公共协议。错误只规范化name/code，不输出业务输入/凭据；级别和关联字段读取均受保护。logger失败仅尝试一次stderr静态诊断；stderr自身失败的最终catch明确不可递归，不能覆盖业务错误。

文件例外与级别细化：

| 文件/路径 | 原行为与最终日志方式 |
| --- | --- |
| `src/adapters/channel/protocol/ImLiveReplyController.ts`原14处 | 原来统一调用reportTransportError；在该方法内一次helper日志，保留原observer回调，不在14处重复追加 |
| `src/adapters/channel/homeassistant/HomeAssistantChannel.ts`、`mattermost/MattermostChannel.ts`顶层 | require ws失败后回退全局WebSocket；全局实现存在时debug，否则warn，保留原回退 |
| `src/adapters/channel/feishu/FeishuChannel.ts`loadLarkSdk | 加载失败会阻止stream模式启动，保留warn及原null结果 |
| `src/adapters/channel/qq/qqbot-gateway.ts`三处 | 原协议sessionId日志字段改为channelSessionId，避免冒充PilotDeck session；原null值不输出 |
| SDK `transport.ts`、`embedded.ts`request/stream | 原请求发送失败与stream失败行为保留，四处日志使用实际wire id作为requestId；embedded原mapError/cause包装保留 |
| SDK `hook-server.ts`finishReject | then拒绝经原finishReject落日志，取消debug，其余warn；保留timeout/abort结算 |
| `src/extension/plugins/builtin/funasr/funasr-local-mcp.mjs` | 六个原catch使用本地安全stderr helper，文件探测debug，其余warn；本地logger防递归两层catch明确限制，stdout保持JSON RPC |
| `src/extension/plugins/builtin/browser-use/scripts/install-browser.mjs` | 安装失败保留原结果，console/stderr有界替代输出；终端输出失败不递归 |
| `src/gateway/run/RunRegistry.ts` | 仅日志；预期EEXIST锁重试debug，未实施E12分类变更 |
| `src/lifecycle` | 已完整盘点，无catch或同等拒绝处理目标 |

最终AST复核清单如下；它只说明枚举和日志入口匹配，不能单独证明所有语义或全项目完成。排除A的sessionOperationLedger与两个helper自身；extension的61个catch包含新增4个本地logger防递归catch，所以原734候选变为738。无额外未登记生产目录扩展。

| 范围 | catch | Promise.catch | then拒绝回调 | allSettled |
| --- | ---: | ---: | ---: | ---: |
| adapters | 223 | 39 | 0 | 0 |
| cli | 101 | 30 | 5 | 5 |
| composition | 18 | 2 | 0 | 1 |
| extension | 61 | 6 | 0 | 3 |
| lifecycle | 0 | 0 | 0 | 0 |
| gateway | 77 | 39 | 4 | 5 |
| web | 18 | 6 | 0 | 1 |
| SDK | 62 | 13 | 11 | 5 |
| E transport | 34 | 9 | 1 | 3 |

allSettled拒绝逐项记录，保留原results返回和原聚合；composition已有逐项stopAccepting日志，web fork新增storage dispose逐项诊断。then拒绝均直接日志或经原finishReject等已诊断函数，不改变回调签名。

验证历史与当前边界（不合并不同批次计数）：

- 早期helper/assembly/public-host lifecycle 28/28通过；SDK/Hook/CLI lifecycle/sidecar/TCP批次187/187通过；adapter/plugin/storage批次exit0，未保留精确计数，不补造计数。
- 后续较宽批次145通过、11个文件加载失败，原因是当时B域SteerMailbox错误import。独立批次88/88通过；这些是历史结果，未覆盖此后的共享变动。
- 本次初次恢复集成加载后，新增SDK断言首次错误要求embedded直接抛同一对象，实际既有mapError保留cause；仅修正测试为原对象或原有cause。RunRegistry源码运行的三个跨进程用例缺少编译后的worker.js而失败，没有改生产逻辑掩盖失败。
- 本次E全生产TS/TSX入口strict noEmit及SDK noEmit曾exit0；随后共享C域`src/model/providers/openai/request.ts:20`新增`../../telemetry/catchLog.js`错误路径，实际解析到不存在的`src/model/telemetry/catchLog.js`。后续集成批次132通过、10个测试文件加载失败；RunRegistry独立编译也因该TS2307 exit1，尚未获得built跨进程通过证据。E不改C域文件。
- 最终不依赖上述导入链的独立批次89/89通过，0失败/取消/跳过，exit0；SDK noEmit最终exit0。专属测试覆盖runtime关联与显式级别、stderr而非stdout、logger/属性读取失败不覆盖原错、注入logger单次调用、HomeAssistant false回退、Hook原session与非阻塞结果、FunASR有效RPC stdout、remote/embedded实际wire requestId与原错误/cause。

可复现命令（在登记worktree执行，统一`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`，Node22.23.3/pnpm10.32.1）：

```sh
corepack pnpm exec tsx --test --test-reporter=spec tests/composition/E-catch-logging.spec.ts packages/sdk/test/E-catch-logging.test.ts tests/composition/module-assembly.spec.ts packages/sdk/test/session-store.test.ts tests/adapters/im-permission-helper.spec.ts tests/adapters/im-permission-delivery.spec.ts tests/extension/plugins/funasr-builtin.spec.ts tests/extension/plugins/browser-use-builtin.spec.ts tests/extension/plugins/output-style-reload.spec.ts tests/extension/plugin-registry-lifecycle.spec.ts tests/gateway/upload-store.test.ts
corepack pnpm exec tsc -p packages/sdk/tsconfig.json --noEmit
```

本次完整原始输出：`/tmp/pilotdeck-E-catch-final-independent.log`（89通过）、`/tmp/pilotdeck-E-catch-final-source.log`（132通过/10加载失败）。RunRegistry编译目标为`/tmp/pilotdeck-E-catch-registry-final`，使用strict/NodeNext/ES2022/noEmitOnError及原spec和三个worker为入口，未写shared dist，因上述C域错误未运行built测试。

上述时点结论：E已登记的catch/等价拒绝日志实施补齐，独立定向验证通过；当时跨域集成验收为partial。后续状态以以下补跑结果为准。不能据此宣告全项目catch日志完成或阶段1完成。既有goal保持blocked未变更。保留共享dirty，不提交/推送/部署，不改依赖/lock/shared dist、A的sessionOperationLedger、其他owner或历史审核/协议。

#### C导入修复后的最小补跑（2026-10-19，20:14交接后）

按本次交接只读核对，`src/model/providers/openai/request.ts:20`已落盘为`../../../telemetry/catchLog.js`，旧错误import不再是当前阻塞。未改C生产代码，未重复89项独立green。

- 仅重跑此前被该import阻断的10个文件：E-phase1-transport-operation、gateway-command-catalog-bundle、gateway-runtime-refresh-bundle、pilotdeck-server-channel-lifecycle、project-session-factory、session-interaction-bundle、session-mcp-runtime-bundle、elicitation-channel-lifecycle、fork-session-storage-provider、replace-last-turn。实际64/64通过，0失败/取消/跳过，exit0。原始输出`/tmp/pilotdeck-E-catch-unblocked-ten.log`。
- RunRegistry spec与process/restart/owner三个worker按前述strict/NodeNext/ES2022/noEmitOnError编译到`/tmp/pilotdeck-E-catch-registry-unblocked`，exit0；临时目录使用type=module及指向原node_modules的符号链接，未修改依赖或shared dist。Node22执行该目录的`tests/gateway/run-registry.spec.js`，实际12/12通过，0失败/取消/跳过，exit0。包含跨进程并发、Gateway重启恢复、活跃owner交接以及既有result_unknown行为；仅验证既有行为，不实施E12分类。原始输出`/tmp/pilotdeck-E-catch-registry-unblocked.log`。

当前本轮指定补跑范围已全部通过，无剩余失败原因；旧import加载失败和源码worker缺失已通过正确落盘与built入口解除，历史失败记录保留。此结果不扩展为全项目catch、阶段1或里程碑联合验收完成；不改goal状态，不提交/推送/部署。

#### E12最小兼容实施提案（2026-10-19，20:44交接；待协调批准）

本节只补足本文件227/241行原提案中的映射、先行error顺序与writer缺口，不是实现授权。来源为[P0-09](../phase-0-work-items.md#p0-09)、历史[EV-E12](../../architecture/runtime-review-20261016/E/evidence.md#e-12-同run实时failed持久completedexit0)。本轮只读现行源码并写本节，没有生产/测试改动、测试重跑或阶段2扩展；日志补齐不替代E12交付。

**当前准确事实**

| 文件/符号（本轮读取行号） | 当前行为 |
| --- | --- |
| `src/agent/protocol/result.ts:20` AgentTurnResult | 原host type为success/error/aborted/max_turns，stopReason另有aborted_streaming/aborted_tools等；errors为AgentError[]，每项code/message/details?/userHint? |
| `src/agent/loop/AgentLoop.ts:432` | maxTurns耗尽生成type=max_turns、stopReason=max_turns、errors=[agent_max_turns_reached]；该分支不传failure给finalizer，因此没有保证先发turn_failed |
| `src/agent/turn/TurnRunner.ts:297/367` | 原owner完成SessionEnd与completeTurn后发最终turn_completed；最终结果可包含SessionEnd补充错误，Gateway只能投影这个原结果 |
| `src/gateway/client/GatewayAgentEventProjector.ts:218/264/564` | turn_failed投影error；session_aborted投影code=agent_aborted的error；mapTurnCompleted仅发usage/finishReason，丢失type与完整errors |
| `src/gateway/protocol/types.ts:768` | turn_completed没有resultType/errors；本提案只增加可选字段 |
| `src/gateway/client/InProcessGateway.ts:1165/1641/1739` | host completion缓冲到流尾再发布，先行error即时发布；持久append成功后才向SDK交付，写失败产生result_unknown；不得缩短原SessionEnd/drain |
| `src/gateway/run/RunRegistry.ts:244/250/261` | turn_completed按finishReason=aborted_streaming映aborted，其余completed；error映failed，result_unknown映interrupted；failed尚未在terminal guard中，所以稍后的completion可覆盖failed |
| `packages/sdk/src/client.ts:724/1265/1272/3552` | mapPublicMessage把completion标completed；query锁住首个result/error；runs.result按state=aborted优先，否则任意completion返回completed。实时错误先到与durable末帧可能分歧 |
| `packages/sdk/src/types.ts:1139/1405` | Result仅completed/failed/aborted/result_unknown；RunRecord仅accepted/running/completed/failed/aborted/interrupted。保留这些枚举 |

**建议形状与映射**

在既有`turn_completed`增加`resultType?: AgentTurnResult["type"]`及`errors?: AgentTurnResult["errors"]`。projector复制最终原type与原errors白名单字段，不补造原errors、不修改host结果；缺省errors仍缺省，空数组仍空数组。SDK使用包内同形可选只读类型（不反向import宿主）；在既有PilotDeckResult各分支增加可选resultType/errors/finishReason元数据，usage在已有支持分支保留，不扩必填字段、Result.status、RunRegistryState、schemaVersion或API v2。

| host显式resultType | 目前Registry / query / runs.result | 建议Registry state | 建议新SDK实时及durable结果 |
| --- | --- | --- | --- |
| success | 通常completed / completed / completed | completed | completed，保留resultType=success、原usage/finishReason/errors |
| error | 先failed后completed / 若先行error则failed，否则completed / completed | failed | failed；error取原errors首项code/message，完整列表含details/userHint保留在errors；无首项时用现有server_error facade缺省，不伪造原errors |
| aborted（含aborted_tools） | aborted_streaming时aborted，其余completed；query常failed或completed；durable依state而异 | aborted | aborted，reason沿原finishReason，保留resultType/errors/usage；不从stopReason反推原type |
| max_turns | completed / 通常completed / completed | failed | failed且resultType=max_turns、finishReason=max_turns；error使用原agent_max_turns_reached。若errors缺省，仅facade使用已存在agent_max_turns_reached代码和固定说明，原errors仍不补造。表示已知额度停止、未正常完成，不改host max_turns为error/success，不自动重试 |
| 字段缺省（旧host/旧快照） | 原行为 | 原映射保留 | 原legacy映射保留，不猜host成功/失败；无新分类认证。特别是不依据legacy finishReason=max_turns暗补resultType |
| 字段存在但非法/未来未知值，或errors结构非法 | 现无校验 | interrupted并原样保留可读取的event供核对，不降为completed | result_unknown及原session/run recovery；不抛到现有catch后误变failed，不自动重发 |

SDK facade的failed不是把max_turns改写成host业务error：它是保留四态公共API下的“未正常完成”投影，独立resultType保存精确原类别。备选新增status=max_turns需要扩大SDK判别联合、Registry枚举和所有switch，非本最小建议，需单独批准。

**先行诊断、终态与恢复的最小规则**

1. 保留现有turn_failed/session_aborted的error帧、原事件序列和数量，不额外补error或替换completion事件名。原host最终completion携带可选resultType/errors；即使max_turns没有先行error，新SDK也直接依据显式分类处理。InProcessGateway现有透传/延后发布足够，不申请其生产修改；该路径仅通过定向测试验证。
2. 新SDK内部区分legacy error候选与已确认的显式host completion；字段缺省始终沿旧规则。合法显式completion可用原host事实替换同run先行legacy业务error候选，从而获得完整errors与aborted/max_turns分类；这是候选提升，不允许覆盖先前已确认的显式host终态。先前result_unknown（包括Registry持久失败）保持fail-closed，不由后续completion掩盖。分类冲突、run不匹配或第二个不一致显式completion返回result_unknown，不默默成功。已有已确认终态后的iterator尾错/迟到abort保护和SessionEnd消费继续保留。
3. Registry先行error的既有failed仍允许同run最终host completion落盘，最终按显式type覆盖投影。只对`record.result.type=turn_completed`且携带有效resultType的failed增加终态封口；不能把所有failed一律封口，否则先行error会挡住最终原errors。封口后拒绝迟到事件，不引入新业务store、重试或回放。legacy failed行为保持；未知分类interrupted同现有终态门禁。读旧快照不迁移/重写历史，不改旧completed为猜测失败。
4. runs.result须先核对显式completion及其合法性/原seq完整性，再按同一包内纯映射函数生成结果；不能在解析前按record.state=aborted直接返回并漏掉原errors。只有legacy error终态时保留原failed，但code=result_unknown应明确返回result_unknown/recovery（当前3552入口把该error误映failed，这也是本次必须修正的同边）。gap及损坏/缺末帧仍走原result_unknown恢复规则；不把legacy先行error猜成完整host completion。live/query与durable/runs.result共用一个SDK内部纯函数（放client.ts内，不新增helper路径），Registry只作自身state投影，不成为第二结果权威。

**旧SDK/旧端兼容边界**

- 新SDK读旧host/旧快照：新增字段全可选，原缺省行为保留；不能凭旧completion证明host success。新host的无AgentTurnResult命令/预接纳取消帧保持无字段，不捏造host resultType。
- 旧SDK读新host：原事件名、数量/顺序、usage/finishReason、error形状保留；宽松reader可忽略可选字段。旧query在有先行error时仍failed，但max_turns等无先行error仍可能被当completed；旧runs.result也仍可能把持久completion当completed。因此只承诺结构兼容，明确不认证旧SDK终态语义修复。严格旧reader/冻结旧包尚缺原件，不能称已通过。
- 不通过伪造finishReason=aborted_streaming、替换completion事件名或新增wire必填来迁就旧SDK。语义认证要求新host+消费显式分类的新SDK；本边不新增能力协商或版本强制失败。若要求旧SDK也完全修正durable语义，须升级SDK，或另裁允许破坏既有result事件布局，不能宣称本可选字段方案足以覆盖。

**需协调一次明确的唯一writer**

| 准确文件 | 申请唯一writer/必要改动 |
| --- | --- |
| `src/gateway/protocol/types.ts` | E；仅既有turn_completed可选resultType/errors，不增加wire必填 |
| `src/gateway/client/GatewayAgentEventProjector.ts` | E；复制原host分类/完整错误 |
| `src/gateway/client/InProcessGateway.ts` | 只读/无需新增writer授权；沿原透传与最终发布点，验证保留drain、append/交付顺序和unknown |
| `src/gateway/run/RunRegistry.ts` | E；本次须从“仅日志授权”明确扩大到上述E12分类与显式failed封口，保持原锁/存储owner |
| `packages/sdk/src/types.ts` | E；包内错误/分类同形类型和可选结果元数据，保留status/state联合 |
| `packages/sdk/src/client.ts` | E；消息/实时/恢复使用同一内部映射、候选与已确认终态区分 |
| `tests/gateway/E-phase1-terminal-classification.spec.ts`（拟新增） | E；projector+真实Gateway/FileRegistry/live/replay/第二reader有界组合，不写历史审计或其他组测试 |
| `packages/sdk/test/E-phase1-terminal-classification.test.ts`（拟新增） | E；包内映射/先行诊断/显式终态/legacy兼容与unknown的最小矩阵 |

无须写B的AgentLoop/result.ts/TurnFinalizer、A的TurnRunner/持久事实、C模型错误分类；只消费它们已产生的最终结果。若原owner给出不同最终type，原样投影，E不改停止或提交语义。

批准后才实施并新增定向验证：四种type分别走实际projector与Gateway/FileRegistry/新SDK实时及恢复，至少覆盖max_turns无先行error、error多项含userHint、aborted_tools、先行error→显式completion、末尾transport错/abort、unknown优先、非法显式字段、旧无字段及显式failed迟到事件封口。使用fixture原host结果与实际文件/本地传输，built仅必要worker并独立/tmp，不外推真实provider或冻结旧peer认证；不重跑日志89项及已green的无关测试。当前尚无本提案新测试结果，E12保持未交付。

协调可据此批准的最小选择为：①两项可选字段及SDK可选元数据；②max_turns→现有failed且原分类保留；③上述候选/显式终态优先级，保持原事件序列，不补legacy error；④表中五个生产文件、两个新增专属测试由E唯一writer，尤其RunRegistry分类授权。若不接受②，仅阻断max_turns映射，不将其默认为成功或扩大到阶段2。

#### E12批准消费与实施登记

已读取autonomous-continuation.md与README“用户授权后续推进及E12裁决”：上述五个生产文件与两个专属测试由E唯一writer，max_turns→failed保留原分类、候选/显式终态规则与RunRegistry封口获批。按该具体边继续实施，不写InProcessGateway或A/B/C原owner；后续阶段仍由协调先建立执行表再派工。实际get_goal仍blocked、updatedAt=1792404123，未伪报恢复/complete，不因该工具状态停止已获授权工作。

首轮五文件/两测试落盘后，SDK与三个host入口strict noEmit均exit0；定向四文件29通过/1失败，唯一失败为新增测试把新建session的recovery.sessionId误预期undefined，生产正确保留session。此为首次不完整实现的结果，尚未认证E12；继续补足共用映射、先行候选保护、显式冲突/failed封口及实际Gateway/FileRegistry/SDK双端验证，不重复日志89项green。

#### E12批准范围交付（2026-10-19）

已在批准五文件落地：`src/gateway/protocol/types.ts:773`添加completion可选resultType/errors；`src/gateway/client/GatewayAgentEventProjector.ts:564`从最终host结果复制type及errors白名单code/message/details/userHint；`src/gateway/run/RunRegistry.ts:47/259`校验显式分类/错误形状并按success→completed、error/max_turns→failed、aborted→aborted映射，非法或run不符→interrupted。先行error的failed允许最终host结果细化；携带合法显式completion的failed封口后拒绝迟到事件/第二终态，原锁、owner与持久格式不变。

`packages/sdk/src/types.ts:1139`使用包内同形ResultType/ResultError及可选结果元数据，status/state联合未扩大；`packages/sdk/src/client.ts:816`共用completionResult映射实时消息/query与durable结果。max_turns以failed暴露但保留原resultType/finishReason，errors缺省或空仍保留原形状，仅facade错误使用已有agent_max_turns_reached缺省。原userHint/details和完整多项errors保留。先行legacy error继续保护abort与尾错、可被同run合法显式host终态细化；legacy error之间保留首个，result_unknown可提升候选且不可被后续success覆盖；显式冲突/非法字段/run不符为unknown。durable显式结果核对state、原seq完整性、实际completion尾帧及原usage/errors一致性，unknown/gap/冲突不降为成功。

原事件数量/顺序、InProcessGateway、Host/TurnRunner与SessionEnd/drain未改，未新增wire必填、status枚举、retry或第二结果owner。旧字段缺省走原legacy行为，特别旧aborted记录保留原快捷返回；无字段的max_turns仍维持旧映射，不冒充新分类认证。旧SDK读取新host仅结构兼容，旧query/runs.result误分类限制仍在，冻结旧严格reader原件未取得，不声明旧SDK语义修复。

两专属测试唯一writer为E：`tests/gateway/E-phase1-terminal-classification.spec.ts`（8项）、`packages/sdk/test/E-phase1-terminal-classification.test.ts`（34项）。前者包含四种host结果经实际projector/Gateway/localhost WebSocket/FileRunRegistry/SDK实时及durable/第二文件reader一致性，Gate明确阻止drain前发布终态，错误列表原样保留且不增加error帧；session/host结果为fixture，不是远端provider执行认证。另验先行error后最终结果、显式failed封口和非法分类/错误形状。后者验分类、旧字段、候选/显式冲突、unknown优先、错误列表/缺省、尾错/abort、durable水位/末帧/run及类别矛盾，含异run错误候选不能被本run结果细化。

失败修正历史保留：扩大源码批次59通过/1失败是JSON落盘省略undefined而测试要求保留，修测试按原JSON形状比较；两处TS2367为断言收窄后重复检查，去重复断言。随后源码四文件60/60通过；补unknown候选优先后SDK新分类/recovery50/50通过。旧transport选中6项初次5通过/1失败发现legacy aborted被新分页检查误降unknown，修生产旧字段分支恢复原快捷返回，6/6通过。后续补末帧run核对及candidate尾错/max_turns缺省测试，最终built批次如下，不把不同轮次或源码/built重叠计数累加。

- 独立严格编译：ES2022/NodeNext/strict/noEmitOnError，入口为两新测试与RunRegistry spec和三个worker，输出`/tmp/pilotdeck-E12-built-final`，exit0；该目录type=module及原node_modules symlink，未写shared dist/安装依赖。
- 最终built：Node22直接执行该目录两个新测试文件与`tests/gateway/run-registry.spec.js`，**54/54通过**（42新测试+12原Registry），0失败/取消/跳过，exit0，包含跨进程并发/重启/活跃owner既有回归。原始输出`/tmp/pilotdeck-E12-built-final.log`。
- 旧SDK源码定向回归：transport.test.ts选中terminal result/no terminal/durable paging与ephemeral terminal/abort，共**6/6通过**，exit0；输出`/tmp/pilotdeck-E12-legacy-regression-final.log`。无关测试未运行。
- SDK package noEmit最终exit0；批准五文件/两测试/E.md scoped diff-check exit0。日志89项green未重跑。

本轮E12获批的host分类兼容边实施与上述有界验证已交付，无该边待批/旧导入阻塞；不代表全E阶段1、冻结旧peer、真实provider或后续阶段验收完成。旧goal工具仍blocked未变更，依据自治授权继续具体分配，不虚报active/complete；未调用提交/推送/部署/资源购买、未改其他owner和历史审核。

#### 21:44后续批准消费与实施前登记

已核对A实际交付`ReadAgentProjectSessionTranscriptOptions`及helper剥离选项的实现。按总表21:44唯一writer批准，E仅改`src/web/server/readSessionMessages.ts`两点、`src/cli/createLocalGateway.ts`两点、`src/cli/ProjectRuntimeRegistry.ts`两点及`src/gateway/storage/AsyncTranscriptStorageAdapter.ts`兼容注释；六处均按原recover属性是否function显式选择legacy/none，保留答复恢复和rewind命令写入。新增`tests/gateway/E-phase1-query-recovery-compat.spec.ts`验证六个实际caller及选项选择。A的helper/type/test不写。

D结构签名的三个CLI consumer只读，新增E专属`tests/cli/E-phase1-background-task-assembly.spec.ts`验证非class Port经实际工具装配、完成订阅和SDK控制消费，不添加waitFor或改D算法。安全门禁本轮仅准备准确转发文件/profile来源提案，待协调锁writer。实际get_goal仍blocked(updatedAt1792404123)，未resume/create/complete；不重复E12或日志已green。

#### 恢复读取六点及结构task CLI消费交付

六个helper调用已全部显式传`replacementRecovery: typeof 原storage.recoverTranscriptReplacements === "function" ? "legacy" : "none"`：Web标准历史/子agent父历史两点；Gateway portable export/native archive共享reader两点；Registry恢复答复/rewind读取子步骤两点。export/archive先保留原创建的storage再选能力，不依据provider名、路径或external标记。AsyncStore仅改原recoverReplacements注释；原key/await/能力映射未改。storageProvider读路径及child reader未改，不宣称外部自定义reader自身纯读。答复恢复仍restoreState、追加durable答复/turn result并移除pending；rewind仍保留dryRun和显式文件恢复。

新专属`tests/gateway/E-phase1-query-recovery-compat.spec.ts`最终**3/3通过**：两个真实native文件fixture分别无recover/注入可调用recover，经实际Web两个入口、createLocalGateway export、manifest/entries、rewind dryRun/实际执行、respondUserDialog进入原恢复答复。每个读子步骤核对无能力仅read、有能力recover→read且各一次，reader未收到内部replacementRecovery；query/dryRun不改原transcript/目标文件，显式rewind恢复文件、恢复答复追加原记录且移除pending。第三项用TypeScript AST核对三文件准确六处call及显式typeof选择，补充运行时无法区分旧缺省legacy与显式none的部分，不以AST代替上述行为测试。

新专属`tests/cli/E-phase1-background-task-assembly.spec.ts`实际**1/1通过**：普通对象实现仅原Port+completion/dispose、无waitFor，经createLocalGateway的executionWorldBundleFactory真实装配；测试runner调用实际task_create/task_wait工具，原ProjectExecutionWorldBundle指向此Port；实际ProjectSessionRuntimeBundle订阅并投影completion；Gateway SDK backgroundTasks/stop进入Registry原list/get/stop，异session拒绝，完成事件和单终态保留；关闭session解除订阅不dispose producer，Gateway关闭才dispose一次。三个生产CLI consumer未改，未重跑D已green生命周期/环境探针。此为本地fixture装配验证，不是Linux/真实provider认证。

最小验证命令（均Node22 PATH shim且清除NODE_OPTIONS）：`corepack pnpm exec tsx --test --test-timeout 30000 tests/gateway/E-phase1-query-recovery-compat.spec.ts`最终3/3、exit0；上述task专属测试在首次组合批次已1/1通过，此后未改未重跑。两新增test入口合并strict ES2022/NodeNext/noEmit/skipLibCheck/esModuleInterop/resolveJsonModule编译最终exit0；scoped diff-check exit0。无worker/子进程执行，故无需shared dist或另构建。失败历史：query首次1过2失败，fixture缺agent配置；第二轮组合2过2失败，测试误将内部recoverUserDialog选项当公共Gateway方法，strict编译同报TS2339；改走原公共respondUserDialog后query3/3和类型检查通过。均为新增fixture修正，生产未为测试增加接口。执行session均已退出，无E12/logging green重复。

只读另见旧`tests/cli/project-execution-world-bundle.spec.ts:99`仍调用class便利waitFor；该文件非本轮E专属writer，未修改/执行，不能据本轮两个入口strict通过宣称全repo编译通过。实际三个生产consumer不依赖此方法，未将它加回Port。

#### 安全要求门禁准确writer/profile来源提案（未实施）

依P0-10/13与D交接，只申请协调锁定以下E三生产文件和专属新测试；不改provider或profile公共type：

| 准确文件/现有位置 | 后续唯一writer与所需改动 |
| --- | --- |
| `src/cli/createLocalGateway.ts:264–268,756–758` | E：在原可信CreateLocalGatewayOptions增加`requiredSessionExecutionCapabilities?: readonly string[]`，向Registry原构造点转发；原tracking wrapper的options spread已保留新增host字段，无需新分支。 |
| `src/cli/ProjectRuntimeRegistry.ts:153–156,1434–1436` | E：原RegistryOptions同形可选字段，向ProjectRuntimeResourcesBundle原构造点转发。 |
| `src/cli/ProjectRuntimeResourcesBundle.ts:131–135,280–333,462` | E：原options接收并快照要求，probe后且原generation/lease.acquire之前检查所要求的readiness.capabilities恰为true；缺失/false或有要求无provider→原provider_unavailable，无native fallback/createSession。映射到原sessionExecutionAssemblyRecords的lease.safetyCapabilities，仅提供真实probe true能力；旧省略/空要求继续legacy且不认证隔离。能力门禁失败使用既有SessionExecutionProviderError类别，不让通用assembly Error变成不明fallback。 |
| 拟新增`tests/cli/E-phase1-session-execution-safety.spec.ts` | E：通过实际Gateway→Registry→Resources原链验证true可接纳，false/缺失/无provider拒绝且createSession=0，旧缺省行为；已有cancel/lease drain仅选相关原测试，不重跑无关环境/green。 |

已定位的现有来源及其不能代替要求的事实：`src/cli/PilotDeckRuntimeProfile.ts:24`只含sandboxMode/runtimeContextSurface/interaction，resolver不含session execution要求；`src/sandbox/SessionExecutionProvider.ts:5`的SessionIsolationPolicy只有network及资源限制，不携带generic要求；`src/sandbox/nsjail/index.ts:17`导出opt-in模块工厂只返回provider/storageRoot/dispose，src与SDK生产内无其他调用该工厂的装配点；`src/sandbox/nsjail/NsjailProvider.ts:98/122`仅成功实probe给filesystemIsolation/processIsolation，probe=false只有ready无capabilities。这些是能力供给事实，不能从id=nsjail、network=deny或sandboxMode反推要求。

当前实际第一方host选择入口`src/cli/pilotdeck.ts:113`只传project/pilotHome/env/automation/telemetry/catalog/dataPlane，另331/350简式fallback也无session provider/要求；其后的LocalGatewayBootResources/Lifecycle仅负责ownership/dispose，不是policy转发来源。AgentLoopDeploymentProfile选择侧车拓扑，不是执行隔离要求profile。故本提案可先让可信host显式传requirements，但仓内没有可直接读取的既有要求清单；如需内置强隔离profile，须协调另锁实际profile来源及准确要求值，不能本轮默造或扩大D的nsjail index writer。建议协调只批准上述三文件/测试的generic门禁，保留显式空要求legacy限制；是否给某一host/profile固定`["filesystemIsolation", "processIsolation"]`须单独明确来源后实施。

本轮caller/结构consumer有界交付完成，安全门禁尚未实施；整个E阶段1和MC-03总表裁决不据此自动通过。实际goal保持旧blocked，不伪报恢复/complete；无提交推送部署/依赖/shared dist或他组文件修改。

#### 22:14批准消费与实施前登记

已读总表22:14批准及协调明确派工。E唯一写原三生产文件`createLocalGateway.ts`/`ProjectRuntimeRegistry.ts`/`ProjectRuntimeResourcesBundle.ts`及新增`tests/cli/E-phase1-session-execution-safety.spec.ts`，实现可信host显式requiredSessionExecutionCapabilities、复制要求、probe后且lease/createSession前逐项true门禁，缺provider/false/缺失拒绝，无native fallback，空legacy不认证隔离。另获`tests/cli/project-execution-world-bundle.spec.ts`writer，仅将旧waitFor迁为原Port.wait并保留结果/持久恢复断言。

P0-18 E唯一写`src/context/compaction/CompactionPort.ts`可选ModelExecutionContext本地签名，旧实现保持类型兼容；CLI两个Context bundle仍E唯一writer，待C实际adapter交付后消费，不交C并发。本轮先交公共签名供B/A/C消费，未落盘adapter不提前import；不改B Engine/Orchestrator或A手动入口。实际goal仍旧blocked(updatedAt1792404123)，按授权继续具体工作，不resume/complete/create。

#### P0-18公共签名已落盘，供A/B/C直接消费

`src/context/compaction/CompactionPort.ts`已添加本地`CompactionAutoCompactInput.execution?: ModelExecutionContext`，以及`CompactionSummaryPort.run(input: CompactionInput, context?: ModelExecutionContext)`第二可选参数。旧provider一参实现/旧caller不带context保持类型兼容；`projectCompactionBudget`白名单投影不含execution，不把signal/callback/model对象放wire。B在原Orchestrator把input.execution交summary.run第二参，Engine在其原入口接收第二参并交model.stream第三参；A在手动/durable原入口传宿主原context，不造compact/run/operation。C的resolver adapter已出现在工作区，stream第三参对应上述同一context，缺原身份应明确拒绝。两CLI Context bundle仍E唯一writer。

当前E精确接入依赖：`ProjectSessionRuntimeBundle.ts:519/573`构造Context早于`AgentSessionRuntimeBundle.ts:188`选定external/dependencies/router最终model port。现有CLI只持runtime.router，没有可读到最终selectedModelPort的resolver，也没有将该port注入现有Context的绑定方法。不能以新建router adapter假装消费外部选中端口。需A在原AgentSessionRuntimeBundle的原context/model选择点交准确本地绑定入口或resolver签名及原PostModelInvocation consumer，再由E在自己的SessionContextRuntimeBundle/ProjectSessionRuntimeBundle消费。此项不阻断generic安全门禁交付；未声明CLI压缩接入完成，未擅改A/B/C writer。

#### generic安全门禁及Port.wait迁移实际交付

三生产文件已落盘：CreateLocalGatewayOptions→RegistryOptions→ResourcesOptions逐点转发`requiredSessionExecutionCapabilities?: readonly string[]`；Gateway在既有初始assembly校验后复制冻结要求，Resources构造再复制冻结，避免宿主原数组突变或后续generation构造改变已接纳要求。保留原无效Registry在boot资源读取前失败的次序。Resources.stage有要求无provider先抛原`SessionExecutionProviderError(provider_unavailable)`，不构造native world；每次createSessionExecution实际await probe后，逐要求检查`=== true`，false/缺项/缺capabilities均同类拒绝，位于generation文件读取、lease创建/acquire和provider.createSession之前。未添加native fallback。能力全满足后才沿原generation/lease流程；原lease assembly record.safetyCapabilities记原显式要求，provides仅记实际probe true。空/省略保留原路径且无safety认证，不从nsjail/network/profile推断要求，不改D provider。

新增安全专属**8/8通过**：实际Gateway→Registry→Resources整链覆盖false、missing、unreported三类（直接创建抛provider_unavailable+Gateway错误，create/run=0，execution目录不存在）；无provider要求时原native factory=0；全部true且任意provider id可接纳；原数组删除/加入要求无效，实际probe后续变false又拒绝且不多create；原空/省略provider报告无能力仍legacy可运行，原无provider空要求走native。实际session关闭释放handle一次；assembly safety字段冻结且准确。不将fixture能力报告等同真实Linux隔离验收。

获批旧测试仅waitFor→`await backgroundTasks.wait(taskId)`，新增outcome/task.status均completed断言，其余真实printf输出、dispose后快照文件及重建get/getOutput验证保留。该文件**3/3通过**，未把waitFor加回Port/生产。CompactionPort旧实现兼容测试**4/4通过**；两入口及该compaction测试合并strict ES2022/NodeNext/noEmit最终exit0，包含公共新增optional参数的一参旧provider兼容。

验证实际轮次：首次安全8+旧task3共11/11通过；strict初次仅新增fixture联合类型不匹配1条，显式类型修正。新fixture初次先rm后dispose产生ENOENT teardown日志，合并清理为await local.dispose后rm；安全8+旧CompactionPort4随后12/12通过。新增native factory零调用断言后仅选无provider用例1/1复跑，最新strict仍exit0，未重复无关green。命令均`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec ...`，无shared dist/worker构建。

原lease/受影响初始化最小回归最终**3/3通过**：`invalid selected Registry fails before boot or session resources can be created`、`E-15 generation marker failure releases the acquired session lease before rejecting`、`lease release awaits late creation and shares Host handle cleanup`（--test-name-pattern跨各原文件）。首次附带选择另一个旧`tests/tool/session-execution-entities.spec.ts`无法加载：该文件import的`packages/sdk/src/entities.js`实际缺失，ERR_MODULE_NOT_FOUND，未运行其case；单独确认同一失败后不再重复，不改未授权SDK或该旧测试，不把其他3项通过冒称此项通过。原取消/排空gate测试未扩成全套或真实provider探针。

C adapter现已实际交付并在C.md报告12/12+strict，E只读消费其准确resolver/consumer签名，未重跑其green。E公共CompactionPort签名已交；CLI两个Context bundle接入仍依赖上节最终selectedModelPort绑定来源，不在此轮假造或抢写A。建议协调将准确绑定交A后回派E消费；当前仅该压缩接入边未完成，generic门禁与旧wait迁移已交。scoped diff-check最终exit0，所有exec session已退出；无提交推送部署/依赖安装/lock/shared dist/历史审核修改，旧goal真实blocked保持，整个阶段1不据此判通过。

#### 22:44单次绑定责任消费

已读取总表22:44及本次明确派工：最终selectedModelPort与原accounting consumer的session级单次晚绑定合同由A牵头定义，先给准确类型、生产文件、生命周期与调用时序。E继续唯一维护`src/cli/SessionContextRuntimeBundle.ts`及`src/cli/ProjectSessionRuntimeBundle.ts`，在A具体合同落盘后直接接收装配；不把两文件交C并发，也不再把定义入口责任交回E形成互等。A旧文档“E先明确绑定形状”的请求以22:44总表为准。E现有CompactionPort.execution/summary.run可选签名已经交付，B可直接实现原转发，无需重新请求公共类型。

本次实读A.md仍为模型选择/consumer来源提案，AgentSessionRuntimeBundle/AgentRuntimeDependencies/两CLI bundle尚无实际单次绑定入口；因此没有提前import未存在的合同或给共享Context挂属性。待A交付后只沿其已包accounting而未包主step记录的准确端口及原consumer消费，不新建router、no-op consumer或辅助主step记录。冷settlement格式独立待批，不因本地summaryUsage作通过。已交安全8项/wait3项/lease3项及C adapter green均未重跑，entities缺模块未再次加载。本次仅本E记录变更，无生产/测试修改；实际goal仍旧blocked，不伪报恢复或完成，不以反复轮询冒充执行。

#### 2026-10-20 02:14实施与manual准确签名登记

消费总表02:14：E唯一写`src/cli/SessionSubagentTranscriptBundle.ts`和新`tests/cli/E-phase1-sidechain-commit-writer.spec.ts`，暴露原childStorage.transcript为commitWriter，仅真实存在queryCommitEntries时bound转交，不伪造receipt，不更改SubAgentSession借用/one-shot owner dispose。实际JSONL验证scope/顺序/receipt/cold恢复及caller-owned storage未被provider释放。

manual E准确本地签名先交：`GatewayManualCompactionExecution = Pick<ModelExecutionContext, "runId" | "idempotencyKey" | "operationDeadline">`（execution整体可选；有值时runId必需，key/deadline沿原类型可选）；GatewayManualCompactionInput新增`execution?: GatewayManualCompactionExecution`；GatewayManualCompactionRouterPort.compact与SessionRouter.compact options新增同名可选execution。无operationId/sessionId/turnId/abortSignal字段，父operation只由A原durable bracket赋值；顶层原runId在coordinator覆盖execution.runId，原idempotencyKey只透传，已有绝对operationDeadline不重算，缺deadline时在coordinator接纳execute本条命令时由timeoutMs计算一次，timer只使用原deadline剩余时间。A消费以上形状到AgentCompactOptions/AgentSession/ManualCompactionRequest，旧无execution保持类型兼容。新增E专属`tests/gateway/E-phase1-manual-execution.spec.ts`验证原身份和deadline，不扩整套。

本轮实际交付：sidechain bundle返回exact childStorage.transcript与其真实queryCommitEntries bound方法；compose具体返回类型保留这些字段，不修改A-owned AgentSubagentTranscriptHooks重复结构。**真实JSONL专属2/2通过**：实际SubAgentSession.runSidecar借用E生产wrapper，descriptor在accepted_input之前、assistant在terminal前、全条目原child session/turn且sequence/parent链连续；原terminal operation=`child-agent-t0:result`、owner=transcript、原writer query与冷restore/raw query同一terminal；parent transcript无child事实。runSidecar后caller storage writer锁仍持有，caller显式dispose两次仅物理释放一次；旧无exact owner/query的bound wrapper仍抛AGENT_LOOP_RESULT_UNKNOWN，没有伪造receipt。

manual **4/4通过**：接纳时原runId覆盖输入中陈旧runId、原key透传且无operationId/sessionId造假；timeout绝对deadline在Router等待期间不重算，原timer精确取消；已有过去deadline保持原字符串并立即取消，不造key；SessionRouter→真实AgentHandle→session保留同一execution对象和原turnId、maintenance合并signal取消可达、原observation run/session身份；非法本地deadline在进入maintenance前走既有Gateway error投影。旧无execution输入仍可调用，本轮未改变wire。

验证轮次保留：首批sidechain2+manual2通过，Router测试1失败，因测试把fake handle当session经AgentFactoryProvider实际包AgentHandle，错误要求整个options对象不变；改为显式真实AgentHandle验证execution身份/合并取消/observation，单项复跑1/1。首次strict exit2包含A旧hooks返回结构擦除新能力、fixture scheduler缺项、错误result enum与必需runId；已在E具体返回类型/fixture修正，最终相关入口和两新测试strict ES2022/NodeNext/noEmit exit0。deadline校验移入既有catch后仅manual4复跑4/4。scoped diff-check exit0，原Trace/CLI/default-child green与A29未重跑。

精确后续边：A当前AgentHandle/ManualCompactionController已出现execution/observation转发，但`src/agent/modules/context/durableContextRuntime.ts`原compaction bracket仍在recordCompactionStarted获得operationId后调用`durableDelegate.tryAutoCompact({ ...input, trigger })`，没有将该已记录operationId赋给execution。E Port已交且不含operationId，A应在该原owner补此字段，不由Gateway造ID；当前没有宣称manual模型摘要/持久replacement全链路通过。Gateway标准submitTurn无key来源保留缺失；未批准冷settlement仍独立。所有exec已退出，无desktop复制、A writer修改、提交推送部署/依赖/shared dist修改。

manual来源补正：当前GatewaySubmitTurnInput没有idempotencyKey（同文件上传合同字段不是turn输入），因此不新增wire/不从runId派生key，也不在InProcessGateway假读该属性。准确本地Port允许有原key的宿主透传；当前/compact入口仅有runId/timeoutMs，coordinator保留key缺失。InProcessGateway试加该读取后已在验证前移除，本轮无该文件净变更。A直接消费前段可选execution形状，无需等新增wire能力。

#### 2026-10-20 02:44冷结算及manual整链实施登记

已读总表02:44与C第441节合同；实际goal仍blocked(updatedAt1792404123)，不改状态。E唯一写`src/model/protocol/accounting.ts`、`src/agent/modules/protocol.ts`、`src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts`：新增可选五字段identity/query-result/SettlementPort与query方法，保留原prepared settlement。操作名`query_invocation_accounting`，payload.identity仅原sessionId/turnId/runId/operationId/invocationId，响应直接为query-result；无prepare/stream/重放或当前turn身份回填。仅原execution有query时advertise，缺能力返回unknown，原错误reject。类型先交A/C，持久entry支持/确认仍由A原owner负责，不由可选方法存在推断durable。

新增E专属`tests/agent/modules/E-phase1-settlement-query.spec.ts`覆盖冷查询、零重发、缺能力、身份拒绝/错误及legacy prepared settlement；在既有`tests/gateway/E-phase1-manual-execution.spec.ts`只补Gateway→真实本地Engine/consumer整链、原身份/取消/缺身份零发送。原CLI/Trace/manual通过用例不重复运行。只做定向测试及相关strict；不写C/A适配器、持久owner或总表，不宣称严格旧peer/真实provider兼容。用户批准的两内部catch helper已存在，沿用既有实现，无新日志后端。

#### 2026-10-20 02:44类型先交与首轮证据

实际类型已落盘：`ModelInvocationIdentity`、`ModelInvocationAccountingQueryResult`、`ModelInvocationSettlementPort`定义于accounting.ts，protocol.ts全部re-export，`ModelInvokerPort.queryInvocationAccounting?`准确使用上述类型。wire method=`query_invocation_accounting`，payload=`{operation,identity}`，响应直接`{state:"settled",accounting}`或`{state:"unknown"}`；C可直接消费，不需要preparationId/context，不借当前call身份。host manifest仅原execution实际有query时声明。旧settleInvocation签名不变。四新测试首轮3通过/1失败（fixture误将capability对象传给数组读取器）；修正.methods后仅失败项1/1通过，另三green不重跑。strict首次仅fixture this隐式any已修；随后共享C accountingModelInvokerPort在并发落盘期间出现ModelExecutionContext缺import，未跨写该owner。

manual三新测试首轮0/3，先两项因测试误从Router execute参数读取ModelExecutionContext.operationId，现改在实际绑定端口prepare边界观察原字段；不修改生产投影。success第二轮1/1通过，cancel第二轮因错误要求SessionRouter.hasActiveTurn统计maintenance而失败（该API仅turn admission），现改为真实重入maintenance拒绝验证。第三项是当前生产缺口：summary adapter缺原execution时零prepare/零route/零send，但CompactionOrchestrator吞summary error返回skipped，ManualController据此terminal success；测试要求failed仍红，保留不弱化断言。此跨B/A owner行为只登记交接，E不抢写Orchestrator/ManualController。

#### 2026-10-20 02:44增量交付最终结果

冷query专属四项已分别通过（首轮3/4，fixture修正后仅原失败1/1），无当前turn补身份、无preparation依赖、无prepare/stream/settle重发；底层this和原read error保留，缺能力unknown且不advertise。prepared settlement仍按原对象/缓存执行一次。本轮C已开始实际import三个新类型，E未改其整文件。

manual success与cancel新整链分别1/1通过：真实GatewayCoordinator→SessionRouter→AgentHandle→AgentSession→ManualController→durableContextRuntime→CLI Context/Engine→C adapter→默认Router port→C真实consumer→RuntimeObservation.deliver→TraceStore JSONL；模型仅本地fixture，transcript为原InMemory writer，不代表冷持久或远程provider验收。prepare实际operationId等于已写compaction_started原字段，session/turn/run一致；cancel在provider finally gate期间命令未完成、重入maintenance拒绝、无turn_result，排空后恰一次cancelled未知费用accounting投递和aborted终态、无replacement。success恰一次summary投递和原replacement，均无主step model_request/model_stream_event。host通过既有AgentHandle.compact observation参数显式注入真实sink；当前Gateway Port没有observation/workspace来源，未宣称默认Gateway无配置时可投递。

缺身份新测试最终仍0/1失败（非环境问题）：实际零route/零send且无control_boundary已断言通过，最后期望failed实际skipped；摘要层COMPACTION_EXECUTION_CONTEXT_REQUIRED被原Orchestrator转为skipped，ManualController继而记success。需B/A在原owner明确保留manual摘要失败，E不能用降低断言或造身份关闭该缺口。精确位置CompactionOrchestrator.ts约260–266、ManualCompactionController.ts约105–109；失败专属pattern为`manual native chain missing`。

strict两轮最终均exit2，同一个C本轮新增函数`accountingModelInvokerPort.ts:16`使用ModelExecutionContext但import列表缺该类型；E测试this/参数隐式any已修正，未代改C。此为共享源码限制，不称整体strict通过。独立accounting.ts类型入口strict noEmit exit0；scoped diff-check exit0。所有exec退出，无旧green重跑、跨chat/子agent、提交推送部署或shared dist修改。E当前仅交实际类型/dispatcher及success/cancel本地链，阶段1、缺身份显式失败和冷持久确认仍未验收。

#### 2026-10-20 03:14增量复验登记

已读03:14总表和协调直接派工，实读C import已包含ModelExecutionContext，不沿旧错误等待。本轮无生产修改，只待B-owned Orchestrator保留manual摘要失败后复验原`manual native chain missing`断言；不跨写A/B、不重复success/cancel/cold4 green。实际goal仍blocked(updatedAt1792404123)，未更改状态。相关入口`accounting.ts`、`protocol.ts`、`sidecarDefaultModuleDispatcher.ts`及E cold-query/manual两个专属测试strict ES2022/NodeNext/noEmit已exit0，取代上一轮缺import的当前状态；原失败历史保留。A native SettlementPort/query从session到main/auxiliary仍在接线，本E冷query四项不代表该链通过。

#### 2026-10-20 03:14原失败复验结果

已实读B Orchestrator在原summary返回后新增`manualForce && result.error !== undefined`记录并throw，未代改B/A文件。只执行原E pattern `manual native chain missing`，**1/1通过，exit0**；原断言未改：缺execution实际零route/零send、无replacement，最终ManualController返回failed；同一durable compaction bracket和单一turn_result断言也通过。先前0/1保留为修复前事实，当前该降标缺口已由B生产修复和E整链复验闭合，不再沿旧状态等待。

B修复落盘后的受影响strict（accounting.ts/protocol.ts/dispatcher及E cold-query/manual两测试，ES2022/NodeNext/noEmit）**exit0**。本轮未重跑success/cancel/cold-query已green测试，无生产或测试编辑，仅更新此E记录；无跨写A/B、跨chat发送、子agent、提交推送部署。A native SettlementPort/query装配及真实冷持久main/auxiliary验收仍单独待交，不以本次缺身份通过或冷query4项替代；阶段1未整体验收。所有本轮exec均已退出，goal旧blocked状态未变。

#### 2026-10-20 03:44冷JSONL及usage类型实施登记

已读03:44总表/C第441节，实际goal仍旧blocked(updatedAt1792404123)，不改状态。P0-17/18本轮新增E专属`tests/cli/E-phase1-cold-settlement.spec.ts`：原session默认Router主调用与CLI summary经原recorder各落一条真实JSONL，释放后新session/new writer经query纯读命中；原五身份、unknown缺账零发送、未知费用原样、无辅助主step记录。模型明确fixture provider，不是远端provider证据。A原writer能力门禁正在补，E不跨写。

usage准确唯一写入路径：`src/model/protocol/canonical.ts`新增CanonicalUsageMode及usage/request_started可选attemptId；`src/model/streaming/streamModel.ts`仅既有ModelRuntimeOptions声明/import增加可选usageMode，不改C实现；`src/agent/modules/protocol.ts`既有HostModuleCapabilities.model及ModelInvokerPort声明可选usageMode，`src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts`仅原execution明确给mode时在manifest声明。snapshot/delta无默认值；只有producer声明与consumer显式选择同mode后才能启用，类型或manifest存在本身不改变事件语义。C保有streamModel其余实现、host consumer与聚合helper；本轮不加生产默认选择、不造attempt业务ID。新增E capability专属最小验证，不重复cold4/manual green。

#### 2026-10-20 03:44usage准确类型先交

四生产路径已落盘：canonical.ts导出`CanonicalUsageMode = "snapshot" | "delta"`、usage事件可选`usageMode?: CanonicalUsageMode; attemptId?: string`、request_started可选`attemptId?: string`；streamModel.ts既有`ModelRuntimeOptions.usageMode?: CanonicalUsageMode`只改声明/import；protocol.ts既有`HostModuleCapabilities.model.usageMode?`和`ModelInvokerPort.readonly usageMode?`；dispatcher仅原execution声明mode时复制到manifest。类型直接从canonical.ts named import（本轮未扩barrel writer）。C可立即消费实现；未启用默认模式、未改provider帧/assembler/Router聚合，不把host单边声明当consumer已选择，不认证旧peer。

新cold JSONL专项首轮1/1通过：真实AgentSession/createAgentSessionWithStorage、实际AgentLoop（本地runner适配）、默认Router模型端口、CLI summary和原recorder/writer共同执行；主和summary各一条settled，summary原operation等于先写compaction_started，未知cost字段保留。释放后新writer+新Session/绑定cell经主query与辅助query命中，错operation unknown，JSONL文本不变且route/send仍2。fixture provider只在本地生成事件/attempt，不是真实远端provider。首次strict仅测试配置误放maxTurns和直接AgentLoop缺runner.snapshotFileState两处，已修fixture，不改生产或弱化断言；后续只做相关strict，不重跑该green。

#### 2026-10-20 03:44增量最终验证

冷整链新专项在runner适配修正后仅该条复验**1/1通过，exit0**；此复跑因fixture从直接AgentLoop变为原runner接口包装，必要验证实际执行仍一致，前段“后续只strict”计划由此修正。主路径实际createAgentSessionWithStorage→AgentLoop→session默认Router/原durable model→recorder/JSONL；辅助路径Handle.compact→ManualController/durable bracket→CLI Engine/C adapter→同session plain默认Router/原settlement owner，并await真实trace consumer。各一条settled，summary不写主step事件；关闭原handle/writer后，新handle/writer/cell纯query命中两事实，错operation unknown，文本/发送计数不变。只fixture provider，无远端服务调用；不把本测试外推旧host能力门禁、strict旧peer、snapshot/replacement全部矩阵或fsync。

usage能力专属**3/3通过，exit0**：无mode不声明/不补默认，显式snapshot/delta声明，request_started和usage原attemptId/mode透传不改帧。本专项仅协议/能力声明fixture，未验证C尚待实现的官方provider语义、运行时双向协商或mode聚合，也不据此启用生产；C应在既有consumer选择与producer能力均支持的边界实现，缺省legacy。所有本轮入口和两新测试strict ES2022/NodeNext/noEmit **exit0**；scoped diff-check **exit0**。旧manual/成功/取消/cold4与其它green未重跑。无跨写A/B、C运行逻辑、跨chat发送、子agent、提交推送部署/shared dist；本轮exec均已退出。阶段1/P0-17仍未整体验收。

#### 2026-10-20 04:44usage transport整链实施登记

已读04:44总表及C当前源码，实查goal仍blocked(updatedAt1792404123)，不改状态。C的turn-bound host module/sidecar manifest与usage聚合已由C落盘，E不回滚、不改C文件。E新增`tests/agent/modules/E-phase1-usage-transport-settlement.spec.ts`：通过本地`createSidecarDefaultModuleDispatcher`→`createHostModelInvokerPort`传输，显式`usageMode:"snapshot"`，fixture provider输出两attempt重复snapshot；host settlement owner写真实JsonlTranscriptWriter，重复settle物理仅一条事实；取消后同样drain并结算未知费用；释放后新dispatcher/host port纯query命中，错身份unknown且prepare/stream/settle零发送。验证host projection与attempt/M13计数不重复，legacy缺能力不携带mode且原事件仍可读。未部署、未连接远端provider；不重复旧E usage/cold/manual green。

#### 2026-10-20 04:44usage transport增量最终验证

新增E专项`tests/agent/modules/E-phase1-usage-transport-settlement.spec.ts` **3/3通过，exit0**：

- 显式snapshot通过本地`sidecarDefaultModuleDispatcher→hostModelInvokerPort`传输，fixture producer发两个原attempt及重复snapshot；C accounting consumer按attempt继承字段，得到两条attempt、knownCost=0、unknownCostCount=2。原settlement owner为JsonlTranscriptWriter/AgentSessionEventRecorder，重复settle只落一条`model_invocation_settled`；host projection仅一次，fixture counters prepare/stream/settle各1。
- 取消场景在transport stream排空后再settle，两条attempt均cancelled，未知费用保留，原取消Error传播；没有提前第二次发送。
- 释放writer/dispatcher后，new writer通过纯query命中原事实，错operation返回unknown，cold分支没有prepare/stream/settle发送；legacy无mode不声明manifest usageMode，原usage帧仍可读并保持原attempt聚合语义。

模型与provider明确为本地fixture，未部署/未调用远端provider；未改A/C生产文件，未默认启用mode。相关专项strict ES2022/NodeNext/noEmit **exit0**，git diff-check **exit0**。C已有turn-bound/manifest factory能力不由E回滚；A native SettlementPort能力门禁仍需独立旧host兼容验证。未重跑旧usage/cold/manual green、无跨chat/子agent、提交推送部署/shared dist，goal仍blocked，阶段1未整体验收。

#### 2026-10-20 01:14实际依赖消费登记

重新读取正确worktree当前源码，A已落盘SubagentCompositionPort.createContext第二可选参数、每child独立cell与同cell传dependencies、默认Router consumer注入；此前未落盘快照由此取代，原失败保留。E本轮仅修改`ProjectSessionRuntimeBundle.ts` child createContext接收第二参数，向既有`SessionContextRuntimeBundle`传同一个child cell；有cell时默认无skills/memory覆盖也创建独立Context，不复用parent闭包。SessionContextRuntimeBundle既有可选cell和C adapter已能消费，无需重复改造。只复跑前轮两红及相关strict/diff-check，不重跑旧green。A SubAgentSession四项失败尚未归因，本次不代替其验证或宣称全链路通过。

#### 2026-10-20 01:14增量交付结果

CLI child工厂已读取获批第二参数，将`options?.compactionModelBinding`原对象传给既有SessionContextRuntimeBundle，不新建替代cell；有该cell时默认general-purpose也创建独立Context，原无cell且无skills/memory覆盖的一参调用仍保留return undefined，child不再传裸Router model输入。A负责child cell创建/依赖/释放，E未跨写其文件。默认Router consumer由A当前正确目录实现提供，本轮消费验证不替external port造consumer。

前轮仅新增的两个失败用例，本轮同名pattern复跑**2/2通过，exit0**。默认Router实际session选择→CLI Engine→原Router adapter→C真实consumer→B RuntimeObservation.deliver→E TraceStore JSONL，恰一次completion且一条attempt，原session/turn/run/operation/invocation相关，process_local/unconfirmed，主transcript无model_request/model_stream_event。child测试从真实Gateway主session获取CLI factory，两个默认child的cell/Context均独立于parent及彼此；首child通过自己的默认Router和consumer追加原JSONL，关闭首child后其cell disposed，sibling仍未绑定，parent仍可resolve。该测试使用本地fake Router/模型及实际本地composition/IO，不代表远程provider或SubAgentSession完整执行。

仅两CLI入口与该专属测试strict ES2022/NodeNext/noEmit **exit0**，scoped diff-check **exit0**；未重跑此前Trace5/CLI7/安全/wait/lease或A SubAgentSession suite。00:44的0/2原失败保留为修复前事实，此前“默认consumer/child未落盘”记录被本节实际源码及验证取代。A报告SubAgentSession四项失败仍未归因，manual和冷settlement仍未闭环；不据此宣布全链路/整个阶段通过。全部exec已退出；无desktop复制、子agent/跨chat、提交推送部署/安装或shared dist修改。

#### 2026-10-20 00:44增量实施登记

已读总表00:44锁定：A唯一写createContext可选第二参options.compactionModelBinding及child composition，同child新cell交Context/dependencies；E不再提签名或改A文件。当前正确worktree实读仍一参且默认Router未注入consumer。本轮E仅在原专属`tests/cli/E-phase1-compaction-model-binding.spec.ts`补默认Router/child真实本地链路验证，待A落盘后在`ProjectSessionRuntimeBundle.ts`读取第二参并传给child SessionContextRuntimeBundle；默认无skills/memory覆盖也须在有独立cell时创建child Context，不能继承parent Context闭包。缺cell保留旧确定性行为且summary不可用。无desktop读取复制，无既有green复跑。get_goal仍旧blocked(updatedAt1792404123)，不更改状态。

增量测试实际已落盘，首次仅`--test-name-pattern='default Router session|native CLI child'`执行**0通过/2失败**（exit1）：默认Router摘要返回`Compaction accounting consumer is unavailable.`；child composition的dependencies.compactionModelBinding为undefined。两项均与当前A文件实读吻合，不是desktop证据或环境模块失败。默认测试经实际AgentSessionRuntimeBundle默认Router分支、CLI Engine、原adapter，fake Router提供一条attempt事实并要求真实consumer→RuntimeObservation→JSONL；child测试经真实Gateway取得CLI subagentComposition，再创建两个默认general-purpose child（无skills/memory覆盖），要求Context/cell相互及parent独立，再走child默认Router/真实consumer/JSONL、无主step entries和dispose隔离。这里模型为本地fake，未声明远程provider验收。新增测试文件strict noEmit首次exit0；后续只加已有类型合法的attempt回调断言，未重复运行旧green。两条红色证据保留，待A正确目录落盘后只复跑这两项。

本轮结束前再次实读A正确目录仍旧一参createContext且无默认consumer注入，故未提前改CLI去依赖未落盘签名；已批准准确签名无需再申请。E后续增量准确为`createContext: (definition, options)`、有options.compactionModelBinding时即创建独立Context、向其传同一个cell并移除child裸model输入。A公共声明/调用边归A，E不以抄desktop补齐。全部exec已退出，无提交推送部署/构建shared dist。

#### 2026-10-20 05:14 usage transport证据边界纠正与真实TCP增量

纠正前述记录的表述：`tests/agent/modules/E-phase1-usage-transport-settlement.spec.ts` 原有 **3/3** 仅通过进程内 `dispatcher.handlers.model` 函数调用，不是真实 IPC；fixture counter 也不是 M13 collector 证据。原结果保留为本地协议/JSONL 联合证据，不再称真实 IPC 或 M13 验收。

E owner 追加最小 owner 修复：`hostModelBudgetPort.ts` 将 `evaluateRequestBudget` 的 `AbortSignal` 作为 host-local `abortSignal` 传入在途 `callModule`，server 在 wire 映射时剥离该字段；`hostModelModule.ts` 的 turn-bound execution 补齐 `usageMode`、`queryInvocationAccounting`、`consumeAccounting` 和原 settlement/selection 能力透传。signal 不进入 payload/wire，不新增 registry、retry 或重发。

新增真实 loopback TCP 证据用例仍使用本地 fixture provider：`E-phase1-usage-transport-settlement.spec.ts` 通过 `AgentLoopSidecarTcpServer`、真实 TCP socket 和双向 `module_call` 验证显式 `snapshot` manifest、两 attempt 的重复 settlement 请求以及排空后的取消屏障。该用例只证明本地 fixture 穿过 TCP harness；未验证真实外部 provider、跨进程冷恢复或生产 M13 collector，不能外推为 provider/deployment 验收。

#### 2026-10-20 05:44 judge生产装配增量

已消费 C 实际接口 `RouterRuntimeDeps.judgeInvoker?: RouterJudgeInvocationPort`。E 仅修改 `ProjectModelRuntimeBundle`、`ProjectRouterRuntimeBundle` 及 `ProjectRuntimeResourcesBundle` 的资源装配：从同一原 `ModelRuntime`/provider registry 创建非 Router 递归的 prepared judge port，向 Router 传入 `prepare/stream/settleInvocation`；不另造 registry，不使用 complete-only 作为统一完成证据。父 execution 的 session/turn/run/operation/invocation 与 abort signal由 C classifier 继续透传，缺身份仍在发送前拒绝。

新增 `tests/cli/E-phase1-router-judge-assembly.spec.ts` **2/2 通过**：本地 fixture provider 下成功 judge 恰一次发送、一次 settlement；在途取消先 drain 后 settlement，结果标记 cancelled。该证据只证明真实 CLI bundle 到原 ModelRuntime 的本地装配与取消顺序；未调用真实外部 provider，未证明 M13 collector、部署环境或 production judge 账单。相关 bundle/test strict ES2022/NodeNext/noEmit 通过，未重跑旧 green；goal 仍 blocked，未提交、推送或部署。

#### 2026-10-20 00:14目录纠正交接消费

已消费总表00:14和协调指令。本轮所有shell显式workdir为`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，patch绝对路径；实际branch=`standalone_alpha1_clean_1009`。只读核对本目录A实现：AgentSessionRuntimeBundle尚未import/inject C真实辅助consumer，SubagentCompositionPort.createContext仍为definition一参，SubagentRuntimeComposition仍按该一参调用。因此默认Router consumer和child签名均未作为已交付依赖消费，不以错误desktop目录实现或其测试补齐本目录证据，不读取/复制/覆盖desktop改动。两CLI bundle/ProjectSessionFactory继续E唯一writer，当前E接线保留。Trace5/CLI7原通过不重跑，无新增生产或测试修改；本轮仅追加此交接记录，后续仅在正确目录A实际交付及child准确签名批准后消费对应增量。

#### 23:44接线实施登记

消费当前A单次cell/C adapter及总表23:44：本轮仅写两CLI bundle、ProjectSessionFactory白名单、已移交TraceStore和E专属测试`tests/cli/E-phase1-compaction-model-binding.spec.ts`、`tests/agent/runtime/E-phase1-trace-delivery.spec.ts`。主Context与dependencies共享本次extend新建cell，重建不取旧dependencies cell；child待A可选工厂签名落盘，不复用parent。Trace严格交付沿原tail等待append并保留原失败，不新增队列或耐久保证。共享stage provider按session替换summary；不透明autoCompact无法注入所选模型，相关入口明确拒绝，不调用其闭包绕过绑定。

#### 23:44交接实际落盘及验证

`SessionContextRuntimeBundle`原伪造turnId="compact"的Router.stream已移除，native Engine使用C adapter解析本session cell；旧model构造字段保留为可选兼容输入，不再作为summary旁路。`ProjectSessionRuntimeBundle.extendDependencies`每次创建新cell，传给本次主Context并返回同一cell；`ProjectSessionFactory.mergeSessionDependencies`白名单和实际转发已加入该字段，recreate不复制previousSession依赖。生命周期沿A的scope/loop排空后cell.dispose，本E未新建资源树或提前dispose。项目stage provider复制为session包装，summary替换为cell Engine，budget/policy/micro/snip/recovery等原阶段保留；存在可重组budget+policy时重建原orchestrator，不调用旧闭包；仅opaque autoCompact无阶段能力时显式`COMPACTION_SESSION_BINDING_UNAVAILABLE`，不会静默用shared Router。未修改共享provider对象。

TraceStore新增`deliver(record): Promise<void>`，投影副本后排入原tail，caller只await本条append/finally，不等待后来追加的tail；原tail另接catch记录并恢复后续接纳。容量满明确拒绝并沿原dropped保留gap；投影/IO失败保留原错误，stderr失败非递归且不覆盖原错。原emit仍best-effort，flush未用作本条验收/耐久证明，无fsync承诺。sink/observation assembly实际方法列表加入deliver。

新增trace专属**5/5通过**：correlation/snapshot各自await真实append、emit→deliver原tail顺序和输入副本、容量拒绝与原integrity gap、真实ENOTDIR/mkdir错误传播及障碍删除后同tail恢复、投影原Error对象在stderr也抛错时不变。新增CLI专属**7项分别通过（5+2）**：late selected port/原execution/child invocation与consumer等待；缺consumer构造和确定性skip可用且summary零prepare；consumer失败无成功summary；opaque共享闭包不调用；实际Gateway reload新cell已绑定/旧cell disposed；stage provider确定性skip保留及summary替换；实际AgentSessionRuntimeBundle selected dependencies.ports.model→CLI Engine→C真实consumer→B RuntimeObservation.deliver→E TraceStore真实JSONL，process_local/unconfirmed和invocation关联准确，主transcript无model_request。后者使用本地fake模型，不是远程provider验收。

验证轮次保留：首轮trace5通过，但CLI首项fixture无足够可摘要历史导致consumer gate未到，5项取消；加早退出断言后CLI2通过/3失败，明确发现保留尾部覆盖fixture全历史；增加旧history后仅该3项复跑3/3；随后新增stage/实际session联验2/2。没有把初次取消记成功，没有重复安全8/wait3/lease3或缺entities检查。生产四入口+新两测试strict ES2022/NodeNext/noEmit最终exit0，scoped diff-check exit0。所有命令使用Node22 PATH/corepack pnpm，无shared dist构建。

**未完精确边**：当前A `AgentSessionRuntimeBundle`默认createRouterModelInvokerPort仍未传C新consumer选项，因此默认native Router session可以创建，但需要summary时仍零prepare报COMPACTION_ACCOUNTING_CONSUMER_REQUIRED；本E未抢写A owner。A应在原默认Router选择点注入`createAuxiliaryAccountingConsumer(() => RuntimeObservation.current())`（C helper实际已落盘），external ports只消费其已声明consumer，不能替其伪造。当前A SubagentCompositionPort/createContext仍只有definition一参，E child Context不共享parent cell，缺独立cell时summary明确不可用，待A准确可选工厂参数落盘后E接入；未声明child全覆盖。manual缺原execution/observation scope仍按原adapter/consumer拒绝，冷settlement未批准且不据此认证。旧`session-context-runtime-bundle.spec.ts`摘要fixture仅给legacy Router且无execution/cell，已不满足新summary合同，未擅改未分配旧test；其非摘要构造不受必填变更。

get_goal实测仍blocked、updatedAt1792404123，未resume/complete/create。无跨chat发送/子agent/提交推送部署/安装/lock/shared dist或历史审核修改；本轮E可独立接线交付不代表阶段1整体完成。

#### 23:14类型先交及CLI接线实施登记

已消费23:14总表和直接派工，E唯一写`src/agent/modules/protocol.ts`在ModelInvokerPort增加本地可选`consumeAccounting(accounting: ModelInvocationAccounting, context: ModelExecutionContext): void | Promise<void>`，仅辅助调用结果交付，不wire、不写冷账、不重复M13统计。先落类型供C/A直接消费，不等待A整组或冷settlement。两个CLI bundle继续E唯一writer，待A实际SessionCompactionModelBinding cell后与C adapter接线；缺consumer只在需要新summary时零prepare拒绝，旧Session创建和确定性压缩能力保持可用。拟新增E专属`tests/cli/E-phase1-compaction-model-binding.spec.ts`作实际构造/所选端口/consumer等待与缺失验证，不重跑此前green。

**准确类型已交付**：`ModelInvokerPort.consumeAccounting?(accounting: import("../../model/protocol/accounting.js").ModelInvocationAccounting, context: ModelExecutionContext): void | Promise<void>`已在原protocol.ts落盘。无required/wire/dispatcher字段，没有新consumer实现或冷确认承诺；A可直接method-bind复制，C可直接提供真实能力。仅该入口strict ES2022/NodeNext/noEmit（skipLibCheck/esModuleInterop/resolveJsonModule）exit0，无运行测试需求，不等待冷settlement批准。两CLI bundle尚未import未落盘cell。

接线前实际数据流补充交A：主session的baseDependencies可接收同一cell，无须依赖ProjectSessionFactory.mergeSessionDependencies的白名单（当前该白名单未包含新字段，recreate路径不能仅在extend返回中加字段）。child的原`SubagentCompositionPort.createContext(definition)`只返回Context、无dependency/cell输出，`SubagentRuntimeComposition.ts`逐项组装child dependencies且未传cell；故E不能把parent cell给child或给Context临时挂属性来跨过此边。A正在定义的单次绑定合同应同时明确child如何获得新cell及原Context工厂如何接收它；这是现有调用边的准确交接，不申请E抢写A runtime/dependency/subagent文件。另shared project CompactionPort无session工厂时，不能假称已使用cell；后续按批准实际合同接入或明确仅相关summary不可用。

#### 2026-10-20 目录纠正后 E 差集交付

仅在本正确 worktree（`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，branch=`standalone_alpha1_clean_1009`）完成本节修改：`src/agent/sub/BackgroundSubagentRuntime.ts` 的运行失败/取消路径复用宿主 helper；`install.sh` 补配置备份、sqlite、Xcode 和 fnm/nvm 失败诊断；`install.ps1` 补端口探测、临时路径清理及生成 launcher 的诊断；`products/pilotdeck-staffdeck-sop/scripts/export-composition.mjs` 补重抛/fallback/缺失源和生成 healthcheck 的 stderr 诊断。两个 helper 已是该正确 worktree 既有获批文件，本轮未从 Desktop 复制。

日志只记录规范化 error name/code 和必要 session/turn/task 关联；安装器保留原 fallback/退出语义，导出器继续保持 stdout JSON，healthcheck 诊断走 stderr，logger 失败不覆盖原错误。正确目录验证：`env -u NODE_OPTIONS node --check products/pilotdeck-staffdeck-sop/scripts/export-composition.mjs`、`bash -n install.sh`、`git diff --check` 通过；宿主/SDK catch logging 定向测试 10/10 通过；后台子代理失败行为检查通过。未执行安装、部署、provider、PowerShell 运行或完整类型检查；PowerShell 解析器不可用，完整 TypeScript 检查受当前 checkout 缺失类型定义包限制。Desktop checkout 的误写和误测结果均不计本交付。

#### 2026-10-20 07:14脚本差集续交付

继续仅在上述正确 worktree 修改 D.md 419 指定的脚本：`scripts/dev-launcher.mjs` 的 YAML/配置读取降级、`scripts/write-web-build-metadata.mjs` 的 git 元数据降级、`scripts/install-asr.mjs` 的配置解析/读取、文件探测、下载/运行时 staging 清理、备用源失败与顶层失败、`scripts/prepare-staffdeck-bindings.mjs` 的 Gateway URL 重抛、`scripts/compose-limited-staffdeck-profile.mjs` 的 manifest 请求/JSON 解析/顶层失败，以及 `scripts/run-minimum-staffdeck-startup.mjs` 的 auth root/token/Gateway 请求和 response JSON/failure receipt 路径均加入安全 stderr 诊断。为保持普通 Node 入口可执行，脚本使用本地非递归规范化 stderr helper，不直接 import `.ts`；stdout JSON、错误码、fallback、原始失败语义保持不变。`src/runtime` 逐文件盘点仍无 catch、Promise.catch 或 then rejection handler，因此无代码修改。

正确目录验证：六个脚本 `node --check` 全部通过；`prepare-staffdeck-bindings`、`compose-limited-staffdeck-profile`、`run-minimum-staffdeck-startup` 联测最终 18/18 通过（其中首次 17/18 因新增顶层 stderr 改变精确 CLI 输出，移除该重复诊断后单独复跑 9/9 通过）；`git diff --check` 通过。未运行 dev launcher、ASR 安装、构建、安装、部署、外部 provider 或完整类型检查；本节不代表 E 全范围完成。

#### 2026-10-20 08:14 D571 helper 合同修正

仅在正确 worktree 修正 `scripts/run-minimum-staffdeck-startup.mjs`：`requireFile` 包装失败、auth-root receipt 的非 `EEXIST` 写失败，以及预期 `EEXIST` 竞争均有本地安全日志；原固定错误码、receipt 校验和启动拒绝语义不变。修正 `src/composition/catchLogging.ts` 与 `packages/sdk/src/catch-logging.ts`：保留调用方传入的 debug/info/warn/error 级别，`name/code` getter 单独保护并按字符集/长度规范化，无 observation/logger 时写 stderr，不使用默认 `console.warn`。

正确目录验证：`run-minimum-staffdeck-startup.test.mjs` 9/9 通过；六个脚本语法检查及 `git diff --check` 通过；宿主/SDK helper 的独立 hostile-getter、debug/info/error 级别和 stderr 检查通过。既有 `tests/composition/E-catch-logging.spec.ts` 与 `packages/sdk/test/E-catch-logging.test.ts` 仍有 7 项旧断言捕获 `console.warn` 而非新 stderr 合同，未据此回退生产实现；该旧测试结果不计通过。实际 goal 仍为 `blocked`，不宣称全量日志或阶段完成。

#### 2026-10-20 08:44 E helper 回归捕获修正

保留 08:14 的 7 项旧 `console.warn` 捕获失败记录后，仅更新 `tests/composition/E-catch-logging.spec.ts` 与 `packages/sdk/test/E-catch-logging.test.ts`：捕获 `process.stderr.write`，并继续断言每条路径单次日志、调用方 debug/warn/error 级别、session/request 关联、stdout 零新增、错误文本不泄漏、原异常对象/返回值/取消与 transport request ID 不变；logger 失败和 hostile getter 仍断言不覆盖业务错误。未删除 skip 或用临时脚本替代原回归。

正确 worktree 定向复验：两个文件共 **10/10 通过**，`git diff --check` 通过。此前 7 项失败是测试输出捕获契约过时，已保留历史记录；本次没有发现 E helper 真实行为回归，也未改 helper 生产语义。goal 仍为 `blocked`，不宣称全量日志或阶段完成。

#### 2026-10-20 09:xx E CLI memory binding 增量

在正确 worktree 消费 A 的 `SessionMemoryModelBinding` 和 plain model 绑定接口：`ProjectSessionRuntimeBundle.extendDependencies` 每次主 session/reload 创建新 memory cell，`SessionContextRuntimeBundle` 将同一 cell 的 `createSessionMemoryModelCall` 接入 Context；`ProjectSessionFactory.mergeSessionDependencies` 保留 memory cell 依赖转发。`AgentSessionRuntimeBundle` 实际将同一个 selected plain model port 绑定到该 cell，生命周期由 session dispose 排空后释放；child 由 A 的 composition 创建独立 cell/context，E 未复制或修改共享 Context/cell 实现。未宣称 maintenance direct-fetch 已统一。

新增 `tests/cli/E-phase1-compaction-model-binding.spec.ts` 两项真实 CLI Context memory 验证：带 `RuntimeObservation` execution identity 时，EdgeClaw memory retrieve 经过 selected session model 的 `prepare -> stream -> settle -> accounting consumer`，并注入返回上下文；缺少 run/operation identity 时 service 与 model send 均为 0，返回 `memory_model_unavailable`。定向执行 `node --import tsx --test --test-name-pattern='CLI memory retrieval'` **2/2 通过**；与已有 CLI binding 测试的 default Router/reload/child 子集 **3/3 通过**；`git diff --check` 通过。完整 `tsc` 仍被 checkout 中其他既有 dirty 测试/类型错误阻断，未将其归因于本次 E 改动。goal 仍 blocked，未提交、推送、部署或写 shared dist。

#### 2026-10-20 目录纠正：Desktop 误写隔离记录

本轮首次执行错误地在 `/Users/a1/Desktop/claw/openbmb/PilotDeck` 写入了以下路径：`install.ps1`、`install.sh`、`products/pilotdeck-staffdeck-sop/scripts/export-composition.mjs`、`src/agent/sub/BackgroundSubagentRuntime.ts`、`src/composition/catchLogging.ts`、`packages/sdk/src/catch-logging.ts`。该 checkout 当时已有 728 条 dirty 记录；本轮未 reset、复制、删除或覆盖其中任何已有改动。错误目录执行过的验证包括上述脚本的 `node --check`、`bash -n`、导出脚本测试，以及 Desktop helper/后台运行时的临时行为检查；这些结果不计 E 交付证据。

纠正后仅使用 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，branch=`standalone_alpha1_clean_1009`。纠正前该正确 worktree 已有 1101 条 dirty 记录，其中 `src/agent/sub/BackgroundSubagentRuntime.ts` 和两个获批 helper 已有既存变更，安装器和导出脚本未被本轮修改。后续 shell 均显式指定该 worktree，patch 使用绝对路径；不读取、复制或修正 Desktop 误写内容。正确目录的后续验证结果单独记录在本节之后。

### 2026-10-20 10:44依赖核对：independent Memory host admission方案交A/B及协调

来源：总表10:44及B.md「完成屏障补充验收与背景合同精确化」（L256起）。本轮仅核对该依赖并写E.md；没有生产实现、公共类型落盘或旧green复跑。目录/branch实查为指定worktree/`standalone_alpha1_clean_1009`，保留dirty。下列签名为待协调锁定的本地方案，不是现成能力或已获实施批准。

**现存入口的准确边界**：

| 原入口 | 当前事实与可复用部分 | 不能推断的能力 |
|---|---|---|
| `GatewayRuntimeRefreshBundle.afterTurnCompleted` L112–137 → `ProjectMemoryMaintenanceController.schedule(projectKey?: string): void` L51 → `run` L66–108 | 仍是原请求合并循环，WeakMap按exact runtime对象分代；`service.runDueScheduledMaintenance("scheduled")`是准确维护入口 | afterTurn参数中session/run只是已完成turn的诊断，不能传作独立操作身份；scheduled不是admission；当前inFlight不占generation lease |
| `ProjectMemoryBundle.stage` L57–77 / `dispose` L82–85 | native provider/maintenance/management为同一个service，disposer关闭exact native service；外部provider只消费其返回的maintenance/dispose | `EdgeClawMemoryService.close()` L658同步关闭repository，没有等待controller或隐藏调用的drain能力 |
| `createLocalGateway.getPublicHostCapabilities` L1549起 → `createActiveRuntimeModelPorts(runtime)` | 已存在独立host model callback，使用当次`registry.resolve()`的同一`runtime.model`；prepare检查requestId/catalog/budget，stream直接调用该model | requestId/principal不是session/turn/run/operation admission；没有settlement record/query、consumer或generation lease。不能把此入口称作已满足B的with-operation |
| `AgentHandle.runMaintenance<Result>(task: AgentMaintenanceTask<Result>): Promise<Result>` L143 | 真正session-owned idle reservation、取消与admissionTail，可作为A核对原接纳语义的参考 | task只有signal；它要求真实现有Handle，未提供独立run/operation或project级持久owner。`ManualCompactionController.compact`明确startTurn，不能套作memory admission |
| `RunRegistryPort.accept(input: RunRegistryAcceptInput)` / `SessionAgentLoopOperationLedger.start(input: AgentLoopOperationIdentity)` | 前者是原Gateway turn登记，后者写原session transcript中的sidecar operation | 两者都要求已有合法session/turn上下文；不是project维护身份分配器。`RuntimeObservation`只承载副本，也不能成为admission或账本 |

**建议锁定的E/B消费合同**：对B保留with-operation形状，在E controller注入时捕获exact runtime，不在callback中重新resolve。将operationId从当前MemoryModelExecution可选字段收紧为该scope必需；signal/deadline由host原接纳者提供，B不造ID。

```ts
type IndependentMemoryExecution = MemoryModelExecution & {
  runId: string;
  operationId: string;
};
type IndependentMemoryScope = Readonly<{
  execution: IndependentMemoryExecution;
  modelCall: MemoryModelCall;
}>;
type WithIndependentMemoryOperation = <T>(
  input: { projectRoot: string; reason: string; signal?: AbortSignal },
  run: (scope: IndependentMemoryScope) => Promise<T>,
) => Promise<T>;

// E controller本地选项，runtime为schedule时捕获的同一对象。
withIndependentMemoryOperation?<T>(
  runtime: ProjectMemoryMaintenanceRuntime,
  input: { projectRoot: string; reason: string; signal?: AbortSignal },
  run: (scope: IndependentMemoryScope) => Promise<T>,
): Promise<T>;

// B在原service方法增加第二可选参数，不另造维护方法/调度。
runDueScheduledMaintenance(
  reason?: string,
  scope?: IndependentMemoryScope,
): Promise<{
  indexRan: boolean;
  dreamRan: boolean;
  indexStats?: HeartbeatStats;
  dreamResult?: DreamRunResult;
}>;
```

`ProjectMemoryBundle.ProjectMemoryMaintenanceService`与controller的本地Pick消费B最终同一方法声明；原一参provider保持类型兼容，但只有实际声明/实现scope贯穿heartbeat/dream的native service才能计新接入，不能给忽略第二参的legacy provider打统一标签。缺host capability时不自动启用新native维护链，legacy direct-fetch继续单列。memory cell只作本次operation adapter，A消费其`runCall/dispose`屏障；不转用parent session cell。

**generation drain确定接线位置**：E在原`ProjectRuntimeRegistry.acquireRuntimeLease(runtime): () => Promise<void>` L419复用现有计数/retire/drain机制；拟由同registry新增本地`withIndependentMemoryOperation<T>(runtime: ProjectRuntime, input, run): Promise<T>`包装，禁止另起registry/map/调度。进入前同步检查registry未disposed及runtime active，先取得原lease再await A admission，跨reload仍持有这个runtime/model/service；retired后不准新operation，已准入者排空。每次原while迭代独立接纳，不把requested转移到新generation，finally重入也走相同active门禁。release必须在run及所有stream drain/settlement/consumer、A scope finalization之后，并且不把release放在仍被它保护的await-dispose循环内部。错误收尾保留原对象，多个失败沿原AggregateError/cause，不以telemetry成功作完成依据。

`ProjectRuntimeResourcesBundle.disposeResources` L452–473当前并行dispose Router/model之后才memory.dispose；新链必须保证上述lease覆盖整个service操作，最后lease释放才允许此资源关闭。关闭Gateway/registry时还需让原generation drain实际被等待：当前`disposePublishedRuntimes` L1389遇sessionLeases>0只continue，`resolveSessionDrain`只见release调用、未见等待者赋值，不能把它报告成完整shutdown屏障。应在原generation对象/原dispose链使用现有resolveSessionDrain完成等待，不新建registry；stop accepting → 等已准入operation真实finalize → close memory service → Router/model资源释放。拟实施E文件为controller/ProjectMemoryBundle/ProjectRuntimeRegistry/ProjectRuntimeResourcesBundle/createLocalGateway，待协调锁定，不动A/B实现。

**同一model与settlement来源，交A确认唯一剩余阻塞**：同generation原`runtime.router`已由`ProjectRouterRuntimeBundle.stage`连接到原`runtime.modelProviders`或借入`runtime.model`。可沿既有`createRouterModelInvokerPort(runtime.router, { settlementPort, consumeAccounting, projectPath: runtime.projectRoot })`取得plain prepared能力，memory请求带显式modelOverride，不能重建Router/provider registry。settlementPort只能来自真实admission对应的原owner：当前确实落盘的native来源仅`AgentSessionRuntimeBundle` L198–214构造的`eventRecorder.recordModelInvocationSettlement(identity, accounting)` / `queryModelInvocationSettlement(identity)`，写exact原transcript。project bundle没有此settlement owner。`createPreparedJudgeInvoker(runtime.model)`只有内存accounting包装，`createActiveRuntimeModelPorts`没有settlement，`createAuxiliaryAccountingConsumer`只投递process_local/unconfirmed副本，三者均不能冒充独立操作持久结算来源。

A需在A.md回交一个具体生产接纳方法（文件/方法/已记录事实）及其scope：`execution: IndependentMemoryExecution`（真实sessionId/turnId来源也须说明）、`settlementPort: ModelInvocationSettlementPort`、`observation: RuntimeObservation`，以及原owner如何await callback/finalization并关闭；E的model adapter与lease包装只消费该scope。对应所需最小本地类型如下，方法名是提案，不是声称源码已有：

```ts
type WithIndependentHostAdmission = <T>(
  input: { projectRoot: string; reason: string; signal?: AbortSignal },
  run: (scope: Readonly<{
    execution: IndependentMemoryExecution;
    settlementPort: ModelInvocationSettlementPort;
    observation: RuntimeObservation;
  }>) => Promise<T>,
) => Promise<T>;
```

该capability须绑定到原owner，不能仅从requestId拼装scope；原owner接纳/已记录身份后才调用run，await run和其finalization再释放。E在其中绑定本generation的plain port和memory modelCall，外层最后释放原generation lease。若独立操作原owner没有session/turn，不能用randomUUID造两个空壳字段满足类型，更不能用maintenance/scheduled常量或最近turn；需A/C由协调裁定现有identity/settlement合同如何表示真实非session操作，然后E/B消费。**实读范围内未发现已存在且同时提供这些事实的project独立host admission，因此不能声称只注入上述callback即可端到端实现。** 本方案已固定E可实施调用边/签名/生命周期，身份与持久owner缺口精确留给A，B不再猜身份。

验证仅源码/类型声明交叉核对与scoped diff-check，不跑旧green、不写shared dist、不提交推送部署；不关闭P0-18/整体goal。

### 2026-10-20 11:14 独立 Memory 实施登记（进行中）

已实读 README 11:14 裁决及 A/B 最新交接。E 唯一写 controller、ProjectMemoryBundle、ProjectRuntimeRegistry、ProjectRuntimeResourcesBundle、createLocalGateway 五个生产文件、E 专属测试及本记录；只在指定 standalone_alpha1_clean_1009 worktree 操作并保留 dirty。先实现 exact generation 原 lease 与 cutoff/abort/drain，再消费 A 实际 factory、B 共用类型与实际 heartbeat/dream 透传，最后补本地组合验证。A 的 IndependentMemoryOperation 工厂当前尚未落盘，不猜其签名。两个内部 catch helper 已获用户批准且已存在，本轮不重写或重跑其旧 green。原 goal 仍 blocked，不宣称 P0-18/阶段1完成，不写 shared dist、不提交推送部署。

#### E 实际接线与本地组合交付

已消费 A 实际 `createIndependentMemoryOperation` 和 B 共用 scope。E 本轮实际修改四个生产文件（createLocalGateway 原装配足够，未新增改动）：

- `ProjectMemoryBundle` 对默认 native provider 标记 `memoryMaintenanceRequiresScope`；自选 provider/createProvider 保留 legacy 行为。维护签名消费 B 共用 `IndependentMemoryScope`，保留原 return type 与一参兼容，不把忽略 scope 的外部 provider 算作 native 接入。
- `ProjectMemoryMaintenanceController` 使用同 runtime 的 with-operation 包住同代原 service，原 WeakMap 合并请求不变；generation abort 同步清 requested，while/finally/schedule 均拒绝本代后续请求。native 缺 admission 明确失败，不能降级 direct-fetch。
- `ProjectRuntimeRegistry.withIndependentMemoryOperation(runtime,input,run)` 同步核对 active/project/cancel 并先取原 session lease，factory 只捕获该 runtime 的 projectStorage/Router。原 native adapter创建真实新 session，A 原 recorder 提供 settlement/query，plain Router adapter接同 owner与strict consumer；sink 使用现有 JsonlRuntimeTraceSink，优先原 storage env，否则锚在原 native chatDir 内。A 完成 terminal/flush/storage 后才 await release；主错与release失败聚合且原对象/cause保留。
- retire 同步封准入/abort并启动原disposePromise等待sessionLeases；shutdown早期stopBackgroundSubagents及disposeProjectRuntimes同步abort，原resolveSessionDrain现在有真实waiter，旧retired generation也在原runtimeDisposals中被等待。没有新registry、scheduler或账。ProjectRuntimeResourcesBundle在lease归零后先关闭memory，再关闭Router/model，保留聚合清理。

新增 E 专属 `tests/cli/E-phase1-independent-memory.spec.ts` 9项，验证原Router/native storage两代隔离，start/单settlement/terminal，fresh storage对同fact两次cold query且missing=unknown、零重发，pre-abort保留原Error且零callback/send，retire/shutdown先abort后等cleanup；settlement、strict consumer、storage dispose三处gate未放行时lease/resource/shutdown均pending。实际native service测试经controller.schedule→同runtime admission→service scheduled heartbeat；随后推进原autoDreamAnchorAt触发第二个scheduled dream，使用真实extractor/heartbeat/dream/staging并写各自native settlement/terminal，仅model响应为本地fixture。没有以A单组测试替代E组合。

验证命令与结果：

```sh
env -u NODE_OPTIONS node --import tsx --import ./tests/cli/fixtures/E-memory-source-loader.mjs --test --test-reporter=spec tests/cli/E-phase1-independent-memory.spec.ts tests/cli/project-memory-maintenance-controller.spec.ts tests/cli/project-memory-bundle.spec.ts
# 17 pass, 0 fail/cancelled/skipped
env -u NODE_OPTIONS pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop tests/cli/E-phase1-independent-memory.spec.ts src/cli/ProjectMemoryMaintenanceController.ts src/cli/ProjectMemoryBundle.ts src/cli/ProjectRuntimeRegistry.ts src/cli/ProjectRuntimeResourcesBundle.ts src/cli/createLocalGateway.ts
# exit 0
```

之后仅把native heartbeat测试增强到真实controller入口，定向该项复验1/1及strict入口exit0，没有重复17项。生产scoped diff-check exit0；新增测试/loader以no-index --check实查，exit1仅表示存在diff，无whitespace诊断。

保留失败史：最初5项2过3失败，cold-query fixture错误携带abortSignal且误用root operationId，现使用原settlement五字段；两个资源关闭断言曾误把借入的model runtime当owned provider，改观察原resourcesBundle.dispose，随后5/5。native组合最初schedule=0（实际关闭）和只造global user note不触发workspace dream；改合法1分钟/旧时间锚点及user+project真实写入。model fixture起初只读messages而漏systemPrompt，已修读完整request。最后native组合及三gate均通过，未删除/skip失败用例。

**构建边界交接 B/协调**：`edgeclaw-memory-core` package export仍指向既有 `lib`；当前lib的service仍是一参且heartbeat/dream未带scope，源码实现已具备。因此新增E test-only loader将该package解析到当前src，验证源码组合，不写lib/shared dist。生产默认装配已接线，但本worktree既有lib不代表已更新的运行产物；后续获准的原包构建/产物验收仍需消费B最终源码。未证明远端provider/部署/全量P0-18。dream staging既有close会记录ERR_INVALID_STATE，本轮保留日志并不越界修改B；通过不认证其全部存储清理。原goal保持blocked，未改模型/安装/锁文件、未提交推送部署、未写Desktop checkout。

### 2026-10-20 阶段1收口增量：export诊断与正常包exports

本轮只写原 E-owned exporter、`tests/composition/E-export-catch-logging.spec.mjs`、`tests/cli/E-phase1-independent-memory.spec.ts`、新增 `tests/cli/fixtures/E-memory-package-loader.mjs` 和本记录。两个内部 helper 的用户批准已再次确认，原文件已存在且本轮未重写。原 exporter helper 的 error.name 现与 code 同样限制为 1–80 个 ASCII 字母数字/`_.:-`，不合规值按 thrown type 归一化；原保护 try/fixed stderr fallback 不变。VM只提取并执行 helper，未执行 export 主程序。该专属测试 **3/3通过**，覆盖80/81字符、换行/Unicode/空值、hostile getter、stderr两次失败与原异常对象；exporter `node --check` exit0。

消费 B.md「D有限复核选级修复与独立Memory构建交付」的原样包 `/tmp/pilotdeck-b-memory-package.7kEtgc`（canonical `/private/tmp/pilotdeck-b-memory-package.7kEtgc`）。新增 test-only loader 仅创建临时 node_modules 符号链接并改变该包的搜索 parentURL；调用 Node 的 nextResolve 解释原 package exports，断言实际入口正是 canonical `lib/index.js`，退出时清理隔离搜索目录。没有解析到 src、直接指定内部JS绕过exports、修改生产包入口或覆盖共享lib。E测试的运行时class改从标准包名import，仅为维护方法补本地可选scope结构注解以兼容checkout旧d.ts；不再引用源码class类型或用unknown强转绕过私有类型冲突。

先定向正常包native链 **1/1通过**，随后将dream也改为第二次真实controller.schedule入口；最终对该编译包完整E专项 **9/9通过，0 fail/cancelled/skipped/todo**。两次controller调度分别触发heartbeat/dream，拥有不同真实run与原native transcript/settlement；另覆盖两generation、cold query零重发、pre-abort、retire/shutdown及cleanup/settlement/consumer/storage完成屏障。此次复跑有明确包解析边变化，不重复此前source-loader的17项套件或A/B旧green。

```sh
env -u NODE_OPTIONS E_MEMORY_PACKAGE_DIR=/tmp/pilotdeck-b-memory-package.7kEtgc node --import ./tests/cli/fixtures/E-memory-package-loader.mjs --import tsx --test --test-reporter=spec tests/cli/E-phase1-independent-memory.spec.ts
```

标准包解析证据输出为 `file:///private/tmp/pilotdeck-b-memory-package.7kEtgc/lib/index.js`。这是本地编译包+真实host/storage/controller组合，模型仍为本地fixture；共享checkout旧lib未更新，生产发包/部署和远端provider未验收。dream既有staging重复close仍出现ERR_INVALID_STATE日志，不能把测试通过表述为该存储清理已修复。定向strict及scoped whitespace结果在本节末登记，不做共享build。

### 2026-10-20 P0-08–12 当前逐子项收口表

以下按 phase-0-work-items.md 原条款收口，覆盖本记录历史状态；历史“待实现/待批准”不自动代表当前状态。既有证据只引用，不重跑；局部交付与外部/跨重启缺证分别保留。

| 原子项 | 当前实现及已交证据 | 当前未实现/缺证与准确交接 |
| --- | --- | --- |
| 08 原owner查询、unknown、重复request | E.md「P0-08真实TCP与native cold owner」段（约385行）已交原ledger查询、unknown不降级成功、新requestId不重执，真实TCP/native cold known/unknown/incomplete共11项 | 冻结旧peer原件缺失；任意远端provider崩溃副作用未认证。unknown不自动重试，业务确认仍归A原owner，E不建第二账 |
| 08 accepted EOF、ACK/TTL、retention | 同段及开头E23记录：显式disconnectGrace、非resume EOF取消、active不按terminal TTL释放；终态固定TTL不被ACK/resume续期，过期身份拒执行，容量满拒新身份 | 本地最小身份仅当前server生命期；跨server重启防重需原持久owner核对，不能用本地cache认证 |
| 09 project查询与分页/gap | 原run_get/run_events所有页保留default/explicit projectKey；cursor/seq/gap、result_unknown已实现。E.md约205/219行有localhost WS两个project同session/run读及FileRunRegistry缺页证据；约847行六caller恢复兼容已交 | 这些读测试未创建两个真实执行owner，不证明control隔离。通用entity/trace scope属P0-20/21，当前不实施 |
| 09 终态分类与尾错 | E.md约822行E12最终交付：projector resultType/errors、Registry success/completed、error或max_turns/failed、aborted/aborted，显式terminal fence及SDK同类处理；独立编译54项及旧选定6项已交 | 不再列为待批准。严格旧冻结SDK语义验收缺原件，结构兼容不能认证旧读者纠错 |
| 09 SDK control scope | get/observe/result已带project。原SDK runs.abort仅sessionKey/runId/reason，PilotDeckGateway.abortTurn未含projectKey；SessionRouter缓存仍只按sessionKey | 这是准确待决边，未确认跨project abort缺陷。需协调明确sessionKey是否全局唯一及control owner语义，随后指定Gateway/SessionRouter/SDK唯一writer；不能直接凭查询fixture扩公共API |
| 09/17 usage与modelUsage查询 | 原completeness/live-cold映射及E collector→Registry→SDK JSON连接8项已交（约431行） | 当前缺session时两方法都标project，但usage为真实project聚合、modelUsage为按缺失session查得的空数组；本轮只交下节兼容方案，不伪造session事实或用fixture掩盖差异 |
| 10 MF01–11声明及创建前校验 | 原host moduleAssembly与SDK独立private assembly均交付（约289行），身份/version/scope/owner/依赖/能力、拒环/重复owner/缺能力、拓扑创建与逆序rollback；模型生产三分支11项/reload3项已交（约421行） | A/B/C/D领域声明及安全能力仍由原owner证明。自定义factory返回前的内部预创建/rollback未认证；unversioned和legacy空capabilities不是版本/安全认证，MC-03结构能力不等于Linux/nsjail |
| 11 generation、serial、bus、bail/reentry | 原AsyncHookRegistry独立snapshot、旧handle隔离；HookRuntime FIFO/nonreentrant、serial取消停止后续handler、真实async drain，shared bus由原composition owner关闭；约309行及前序专项已交 | LoopPluginRuntime归B，E不代验其未交领域行为；没有新增第二生命周期树 |
| 11 execution身份与一次性 | 可信可选execution字段已获批准并实现（约493行），A/B原trigger传播已交；B同实例TCP丢回复只调用一次已有双端证据 | 按协调最新来源纠偏，原src-e-coverage-166仅为全scope/真实丢回复证据不足；不把未批准的跨重启Hook schema列作失败条件。当前剩余准确scope/证据见下节，不加第二dedup ledger |
| 12 postturn、rollback、代次与子树释放 | 原storage/reload/fork/delete/replacement顺序、同步/异步清理隔离聚合、generation lease、child→grandchild本地gate均已交（约205/275行及后续） | 原业务/writer收尾归A；不能将fixture继承为任意custom资源实际drain或D真实Linux执行世界验收 |
| 12 SDK迟到初始化、HTTP、title | SDK timeout/abort/close后无新listener/MCP/submit及public-host HTTP实际body return已交。A.md「P0-18 native title/suggestion auxiliary settlement」最新39项已交selected plain port、父identity、stream drain/settle、缺身份零prepare | 旧“native title未接/不await”已被实现取代。外部complete-only/custom Hook/MCP/title/model隐藏资源仍不自动认证；非合作原Promise保持pending，不承诺强制有界关闭 |
| 12/18 independent Memory | 前节已交A真实admission+B编译包+E原generation Router/storage/controller正常exports专项9项；cleanup/settlement/consumer/storage gate未放行不释放lease/resource/shutdown | checkout共享旧lib仍待正式构建发布；远端provider/部署、任意custom maintenance provider和dream既有stage-close日志不计已关闭。Memory本地链完成不代表整个P0-18或阶段1完成 |

### usage/modelUsage 可选输出兼容方案（交协调，尚未实施）

实读 `ProjectRuntimeRegistry.usageSnapshotForSdk/modelUsageSnapshotForSdk`（本轮1353/1393附近）及 `TokenStatsCollector.sessionSnapshot/modelUsageSnapshot`：前者session缺失使用 `session?.aggregate ?? stats.snapshot()`，后者仍调用 `modelUsageSnapshot(input.sessionKey)`，缺bucket返回 `[]`。因此两份project标签不对应同一scope数据。修复不得把project aggregate标session、也不得把missing bucket当已知零。

推荐保持scope现有两值、增加**可选**availability，并让缺session的aggregate缺省；不新增required wire字段/枚举、capability默认开启或第二统计来源。准确建议形状如下（仅提案）：

```ts
// 两个Gateway结果和两个SDK结果均可选，不把缺失解释为available。
availability?: "available" | "unavailable";
// GatewayUsageSnapshotResult.aggregate由必需改为可选；已有字段内部不变。
// PilotDeckUsage保留其既有可选数字，增加可选sessionId/availability。
```

| 原请求与owner实际能力 | scope/sessionId | availability与数据 |
| --- | --- | --- |
| 未传sessionKey，project统计能力存在 | project，无sessionId | available，原project aggregate及models；project真实零仍是已知零 |
| 传sessionKey且原session bucket存在 | session，原bucket.sessionId | available，只使用该session aggregate/models，真实零可为0/[] |
| 传sessionKey但bucket不存在/被清理，或sessionSnapshot能力缺失 | session，回显所请求sessionKey（查询目标，不声称已存在） | unavailable，usage不返回aggregate/requests，modelUsage保留models:[]但必须携带unavailable；SDK不制造input/output/cost零值，不退project |
| project modelUsageSnapshot能力缺失 | project | modelUsage unavailable+models:[]；usage可独立按真实snapshot available，不用一个方法的缺能力否定另一个 |
| 旧server未返回availability | 保留原scope/缺省 | availability保持缺失=未声明，SDK不补available；legacy active-turn/latestUsage分支也不伪称durable session统计 |

受影响整文件owner均为E：`src/gateway/protocol/types.ts` 的 `GatewayUsageSnapshotResult`/`GatewayModelUsageSnapshotResult`（及输入无需变更）；`packages/sdk/src/types.ts` 的 `PilotDeckUsage`/`PilotDeckModelUsageSnapshot`；`src/cli/ProjectRuntimeRegistry.ts` 两方法；`packages/sdk/src/client.ts` 的usage响应cast/转映射及modelUsage返回。现有protocol/index.ts是原类型转导出，无新导出需求；embedded.ts只转发原方法，当前无需复制类型或新分支。原C `TokenStatsCollector`与`RouterUsageObserver`只读消费，缺bucket不是C新建账责任。

兼容边界：available响应保留全部旧字段和scope二值；旧usage客户端已有 `snapshot.aggregate ?? {}`，可接缺aggregate且自然输出undefined数字，新增字段可忽略。TypeScript侧将Gateway aggregate变可选会要求原直接读者补guard，须在实施时核对实际caller并定向编译；不能宣称完全source兼容。旧modelUsage读者可能把unavailable+[]误当零，现有结构做不到让冻结旧读者理解新语义，需保留这一限制。新SDK只透传availability、不用payload空数组推断可用；对新host的显式session查询无project fallback。若协调要求严格保持aggregate必需形状，则可选替代为missing-session直接抛原结构化查询错误，不能填零占位或回退project；该替代与推荐的可用性响应需择一，当前不抢先改公共合同。

实施后最小验证应使用真实TokenStatsCollector两个project同sessionKey的独立bucket，以及known-zero/missing/不支持session能力、live/cold同scope；经原Registry→SDK JSON验证数字与availability，不将fixture project事实标session。本轮按派工仅提交方案，后续由E整文件实施，不为测试修改C生产或伪造scope。

### 2026-10-20 usage availability 批准后实施登记

协调已批准上节推荐方案，覆盖上节“尚未实施”的当时状态。唯一生产writer仍仅E四文件：`src/gateway/protocol/types.ts`、`packages/sdk/src/types.ts`、`src/cli/ProjectRuntimeRegistry.ts`、`packages/sdk/src/client.ts`。已落可选availability，两值scope不变；Gateway aggregate可选，显式session缺bucket/缺session能力返回session+请求sessionId+unavailable且无aggregate/requests；modelUsage缺能力/缺bucket为对应scope+unavailable+models[]，有session bucket但缺model能力也不可认证models可用。未传session按project真实快照；SDK保留旧server未声明状态，对显式unavailable忽略矛盾payload中的数字，不填0、不从project补session。没有新统计store/公共必需wire字段或P0-21改动。

新增E专属 `tests/cli/E-phase1-usage-availability.spec.ts`；原 `E-phase1-accounting-completeness.spec.ts` 仅在原available断言补availability并在实际aggregate读前 `assert.ok`，原unknown/completeness/成本来源/aliasing断言全部保留，未弱化。新测试用两个真实TokenStatsCollector和不同原JSONL目录，同sessionKey在两project分别0/0.75，另一个session费用2证明project不冒作session；live/cold经原Registry及SDK JSON同事实。涵盖missing、known-zero、session能力缺失、model能力缺失、旧server payload无availability，以及矛盾unavailable payload不泄漏数字。resolve仅选择真实stats owner，没有把project snapshot伪装session bucket。

实际caller盘点：`createLocalGateway.ts:1442`只转发；`src/gateway/client/RemoteGateway.ts:330`/`InProcessGateway.ts:2378`与GatewayWsConnection只转发；SDK usage原先已有aggregate缺省，现增加availability处理。没有额外生产caller需改。跨owner准确类型影响为 `tests/router/C-phase1-native-collector-host.spec.ts:78–82` 直接读 `usage.aggregate`，需C在已取得available结果后先assert.ok(usage.aggregate)，保留全部数值/completeness断言；E本轮不写C测试，也不将该未guard入口计strict通过。

验证首轮11项10过1失败：原accounting8项全通过，新双project测试因transport fixture漏resume_session响应而在初始化失败，尚未发送usage；同轮strict仅该fixture params缺Record签名。补原resume响应及结构spread后只复验新专项，不复跑原8项。最终结果随下方收取登记。旧冻结读者忽略availability时仍可能把models[]当零，不能声称已修旧reader语义；新类型aggregate可选的source兼容影响已明确，不能用类型弱化业务断言。

### A-USAGE 同事实组合门禁入口登记（下一关联子项，尚未运行）

新增E专属拟用 `tests/cli/E-phase1-native-usage-projection.spec.ts`，复用 `E-phase1-native-session-admission.spec.ts` 的createLocalGateway/nativeSessionStorage真实构造与readAgentProjectSessionPersistence/cold restore；不再用其runner(nativeCost)伪造成本。模型使用C已落 `createModelRuntime(parseModelConfig(...), { fetch })` 的标准OpenAI响应解析（受控本地HTTP/fixture与远端provider明确区分），经过默认真实AgentLoop、原Router/TokenStatsCollector与原native transcript；关闭native title/suggestion或显式null provider避免混入辅助费用，不另造usage来源。

观测准确入口：`src/router/stats/TokenStatsCollector.ts` 原session/model快照与JSONL request invocation/attempt；`AgentSessionEventRecorder` 原settlement记录；原turn_result.usage；`projectAgentTranscriptEntries`/`AGENT_TRANSCRIPT_PROJECTION_NAMES.turnSummary` session累计；`WEB_HISTORY_PROJECTION_NAMES.tokenUsage`/`WebTokenUsageProjectionResult.latestTurnUsage` 最近turn；正式storage关闭后新 `createAgentProjectSessionStorage.restore` 及独立cold collector。两次真实model响应成本0.25/0.5时，M13和session summary累计0.75、web latest0.5，settlement不再给summary加账；known-zero/unknown须保持差异且零重发。需要先实读默认生产model/test fetch注入边，若现有构造无法注入原fetch，则用受控localhost HTTP，不把test loop假账当native计费。不改A/C生产，不复跑A原投影2项green；该门禁在本轮availability完成后执行，不宣称仅登记已验收。

前一Memory定向strict最终exit0：首轮源码/旧包class私有类型不兼容，第二轮交叉方法类型使包装参数被推必填；最终用原包class的Omit维护方法结构及可选scope注解，未用unknown强转/源码运行导入。生产export scoped diff-check exit0，三个新E测试/loader no-index --check无whitespace（exit1仅存在diff）。原goal实查仍blocked(updatedAt1792404123)，未改状态/模型，未提交推送部署或写shared lib/dist。

#### availability最终验证

原accounting8项通过；新增availability专项最终 **3/3通过**，有session bucket但model能力缺失的分支已纳入同一专项。上述两个E测试、四生产文件及真实转发caller RemoteGateway/InProcessGateway/createLocalGateway 的定向strict **exit0**。失败史补全：首次params缺Record类型，结构spread修正又被transport泛型params推为不可spread，最终仅在fixture边把原params断言Record；没有在生产转换事实或放宽断言。SDK边界为JSON transport fixture，**不是SDK真实网络**。旧冻结读者忽略availability的限制保留。C最新C.md已自行给native-collector-host原测试加assert.ok(usage.aggregate)并strict通过，旧的跨ownerguard待交状态已更新，E未跨写。

### A-USAGE 当前组合交付与unknown纠偏

E专属 `tests/cli/E-phase1-native-usage-projection.spec.ts` 已实际落盘，走默认stdio子进程AgentLoop和host model module、native ModelRuntime标准SSE解析器、原Router/TokenStatsCollector、原recorder settlement与native storage。仅fetch返回受控Response，不是远端真实provider或本地HTTP server。title显式null、promptSuggestions默认未开，禁止额外发送；没有test loop伪造usage、collector数组或turn_result。

同session前四次响应：provider cost0.25、0.5、明确0、**保留7/2/9 token但省略cost**。前三次M13与settlement的provider_reported小计/summary累计为0.25/0.75/0.75，Web latest为0.25/0.5/0。第四次turn_result和Web latest的nativeCost均缺省，Web token7实际更新，未继承此前0/0.5；summary仅累计原provider nativeCost为0.75。原M13/settlement对第四次token有既有fallback_estimate，保留其非零估费和source，不能冒作provider nativeCost或强求总估费等于0.75。逐行invocationId/attemptId/turnId相同、单settlement/单stats行，重复费用不进summary。额外第五次独立session无整个usage，turn_result/summary/Web/cold均缺省nativeCost、collector原row无cost且unknownCostCount1，不能用subtotal0认证provider零费用。

正式关闭后新storage.restore/checkpoint/Web和原summary同事实，逐settlement五字段cold query不发送；fresh collector从原JSONL重建与live快照相同。最新组合 **1/1通过，0 skip/todo**；定向strict已通过后又增强fallback_estimate/前三次精确小计断言，最终复验结果在本节末补记。未重复A原projection2项green。

保留失败及纠偏：首次误调writer.read（真实读入口为readAgentProjectSessionPersistence）；接着选中catalog临时storage而非有writer lock且projection.asOfSequence>0的原live owner，Web断言失败；曾误写不存在的snapshot.cursor，已改准确asOfSequence。YAML stats.filePath不被原parser接收，初轮误读默认PILOT_HOME历史stats，未修改/删除历史；改测试进程临时PILOT_HOME并finally恢复，使用独立原JSONL。最初unknown无整个usage，Web按hasPositiveUsage保留上一条known-zero，因此将0写进unknown预期错误地混淆了门禁；协调指出后先隔离未知session，随后按精确要求补同session有token无cost。此前接受旧Web0的green **不计known→unknown同事实验收**，仅最新字段缺省断言计入。原hasPositiveUsage规则未修改，未把其既有保留行为报告为nativeCost丢失。

### P0-17 逐prepared usageMode 只读方案（未实施，待协调锁writer）

已消费C.md「provider usage能力准确合同交协调」及当前实施方向；不启用默认mode，不以protocol/provider品牌或factory分支猜能力。当前实际链是port.usageMode→host模块manifest→sidecar工厂options→hostModelInvokerPort逐usage事件校验，`PreparedModelInvocation`还没有mode；该链只能表示固定mode端口，不能表示动态route/fallback。建议增量如下，不用一次性port属性认证整project：

| 准确字段/文件owner | 最小修改计划 |
| --- | --- |
| E `src/agent/modules/protocol.ts` PreparedModelInvocation | 增加可选readonly `usageMode?: CanonicalUsageMode`，表示该prepared已协商的模式。缺省为legacy/未声明，不能由consumer补snapshot。保留现port.usageMode仅兼容固定端口；两者都在且冲突须prepare后零stream拒绝 |
| C `routerModelInvokerAdapter.ts` / E-A `AgentRuntimeDependencies.ts` AgentRouterRuntime声明 | C按实际decision.provider及真实generation查询支持模式，物化后复核，选中mode/provider/generation放同一原opaque capability，不由可变公开字段决定发送。A/E声明仅透传C可选getSupportedUsageModes(providerId,expectedGeneration?)，不让所有custom默认支持 |
| C `RouterRuntime.ts`/Registry lease | 沿C当前方案，同主route prepared绑定generation；每次fallback实际provider逐route查同mode并lease复核，不支持/换代拒该次send且保留先前attempt事实。不能fallback半途降为legacy或用首provider能力覆盖后续route |
| E protocol HostModuleManifest.model + ModuleCapabilities | 拟增加可选 `preparedUsageModes?: readonly CanonicalUsageMode[]`：manifest表示host producer/bridge支持逐prepared传送，capabilities表示peer consumer明确支持同一语义；不是当前选中provider mode。API v2及旧usageMode不变，未知/缺省/空集合均不启用该新能力 |
| E `agentLoopSidecarClient.ts`/`agentLoopSidecarServer.ts`/`sidecarDefaultModuleDispatcher.ts` | 当前hello/capabilities解析并没有逐prepared consumer声明，需真实握手后取交集，绑定同connectionGeneration。dispatcher仅在该operation双端已协商时向host prepare传本地允许mode集合；非协商operation必须使**该次prepare**走legacy，不能仅剥掉response字段但producer仍发新mode。准确本地prepare约束可选字段需E先锁 `prepare(input).usageModes?: readonly CanonicalUsageMode[]`（缺省legacy；固定显式mode旧端口保留原严格匹配语义）。该字段只进入原prepare payload协商，不是执行identity或新registry |
| E dispatcher.serializablePreparedInvocation / `hostModelInvokerPort.ts` readPreparedInvocation + remember | prepare响应带该prepared选中的可选usageMode；host原preparations map以原preparationId保存唯一对象。sidecar验证枚举/交集并将mode与原preparationId/父identity绑定在原capability中；stream/materialize/settle均用同prepared。浅复制/篡改mode不改变原选择；无远端prepare时不能凭manifest给fallback对象填mode |
| E `pilotdeck-agent-loop-default-factory.ts` / `hostModelModule.ts` | factory消费双端已协商集合创建consumer，不能把一个preferred mode直接发布为port固定mode；host模块包装保留prepare返回值与capability。selected plain/durable/session转发归A原文件，需A保留同prepared字段/约束，E不跨写 |
| C `accountingModelInvokerPort.ts`/`hostModelInvokerPort`事件门禁/原assembler | accounting当前取delegate.usageMode，须优先同prepared冻结绑定mode并核对固定兼容字段；host consumer两条流路径逐usage校验同mode及attemptId，原assembler聚合不变。B既有request fingerprint/attempt校准由B接原usageByAttempt，不另起统计 |

旧peer缺capabilities时逐prepared选择为legacy，不声称它接受snapshot/delta；若明确要求fixed mode却peer未知，按原能力缺失拒绝，而不是静默移除mode。dynamic preferred策略须留在prepare并且由真实producer+consumer交集决定，不能port构造时定一次。上述公共字段和client/server跨边尚未批准/实现；C当前provider能力实现不等于此协商链已交付。

最小后续验证：两个不同实际route各自返回mode或legacy而port无固定mode；同prepared materialize/stream/settle与篡改/foreign preparationId拒绝；新新peer逐prepared协商、旧peer缺声明零新mode及固定显式模式拒绝；换代/不支持fallback零该次send、supported fallback同mode且原attempt保留；真实TCP仅新增上述模式用例，不重跑旧producer14+10或全transport。

### P0-18 judge 原host handler/operation owner注入点核对（只读）

真实调用边：`sidecarDefaultModuleDispatcher.dispatchModel` prepare分支（约144）先用同文件modelExecutionContext（约573）取得host input.turn.sessionId/turnId、call.runId/operationId及host deadline/signal，再调当前session的`modules.model.execution.prepare`；该execution是A `AgentSessionRuntimeBundle.compose`（约198–215）选择原recorder settlementPort后的plain/durable wrapper，不是project默认recent session。`routerModelInvokerAdapter.prepare`（约84）把execution传给`router.decide`，`RouterRuntime.decide`（约465）传给classifyAndRoute，C completeDirectJudge先从parent派生独立child invocation。**原handler已有准确身份，不已有可恢复持久owner函数**，不能从payload或字符串ID查最近session填scope。

建议由A在上述session-owned adapter构造点以原eventRecorder/nativeSettlementPort、原strict consumer建立受该session/已准入turn/run/operation限定的 `resolveJudgeAccounting(child)`；closed/foreign parent须零prepare拒绝。E dispatcher无须接收wire writer/function；如需显式turn限定，在A原host module.bindTurn/本次runtime runner输入绑定resolver，E只在本地host prepare调用转交，不改公开payload承载。C给routerModelInvokerAdapter options及RouterDecisionInput/ClassifyAndRouteInput增加可选host-local resolver后逐层转传；child创建后调用resolver，再使用E project级factory `forExecution(child,scope)` 的短生命周期adapter。不得project factory闭包捕获session/recorder，不能把query字符串当capability。

独立Memory原 `ProjectRuntimeRegistry.withIndependentMemoryOperation` 工厂的 createModelPort 已接A `createIndependentMemoryOperation`传来的本次settlementPort/consumeAccounting，是另一个准确scope注入点，必须由A工厂同时提供本次owner限定resolver才能消费；不借session resolver。缺host-local scope的新native judge应在prepare前不可用，legacy complete-only兼容单列。

M13准确原owner是C `RouterRuntime`闭包内usageObserver、`observeRequest`原计价/去重分支（约682），project `createPreparedJudgeInvoker(model)`当前直接stream没有这条交付。需C抽取/暴露**该Router实例**的内部attempt投递能力，供E scoped judge的原onTransportAccounting数组逐attempt一次送入；不新建TokenStatsCollector，不递归router.decide/execute造成再次judge。该能力签名/去重与scope resolver合同均待协调锁定C/A/E最小writer；本轮不将withInvocationAccounting内存settle当cold确认，也未跨写classifier/recorder/collector。

### P0-11 原来源纠偏与现有证据映射（只读，不重跑green）

来源按README最新裁决及phase0 src-e-coverage-166原句“证据不足：组合dispatch=1，不足证明全scope/真实丢回复不双触发”。本轮撤回把“跨重启每Hook持久收据schema不存在”列成原P0-11失败条件；未批准A建议两个新entry，不实施新schema/dedup账。若A找到另一个明确跨重启条款，再按其原来源处理；此纠偏本身不关闭P0-11。

| 原证据/准确测试入口 | 实际已证明范围 | 未覆盖范围 |
| --- | --- | --- |
| B `tests/agent/loop/phase1-hook-operation.spec.ts:15` “B Hook response loss resumes the original TCP operation without invoking the host callback twice” | 真实localhost TCP、callback完成后丢response写/断线、同原operation重连，两次相同call/response、connectionGeneration变更，execution/model/callback各1，单terminal；原已交1项 | 只配置PreModelRequest一个Hook，同server进程；未覆盖所有hook事件/SDK HTTP端点，不把业务payload无operationId误判可信execution envelope缺失 |
| E `tests/agent/modules/E-phase1-transport-operation.spec.ts:22` real TCP cold terminal/result_unknown/incomplete owner lookup | 原native ledger冷重开、每次新request/binding均原owner查询，旧operation不重新start/execute，unknown保持unknown | 是整个原operation不重放证据，不是逐Hook持久确认或各scope丢回复实测 |
| E 同文件:119/:140/:155/:185/:239/:278/:342 | 真实TCP重复terminal、新deadline不得复活、EOF取消/drain、accepted写失败零factory、重复close、固定retention与过期拒执行 | 部分TTL测试为stream fixture；不累计为全scope真实Hook网络证据 |
| E `tests/extension/E-phase1-hook-identity.spec.ts:25/40/58/73/108` 五项 | frozen白名单/冲突、Lifecycle与Hook接纳快照、queued identity隔离；dispatcher真实host turn+原module call透传，新request合法重复仍两次 | 直接dispatcher而非TCP；不能替代上一B真实丢回复 |
| A `tests/agent/session/A-phase1-hook-identity.spec.ts:35/49/58` | 原SessionStart/Setup/UserPromptSubmit/SessionEnd两submit顺序与原parent身份、缺run/operation不造信封、start失败单SessionEnd | fixture TurnRunner，无真实网络丢回复；不能据四event推出其他scope |
| E `tests/extension/E-phase1-hook-lifecycle.spec.ts:23–302` | E02代次替换/same对象、E08 borrowed bus、E09 serial取消、E22实际drain/late declaration、block bail/reentry/FIFO/dispose队列 | 是原实现门禁的局部callback/command证据，不等于每个HTTP/async Hook丢回复 |

当前准确未覆scope入口：`SessionInteractionBundle.ts:205` FileChanged didSave；`:249` GatewayElicitationChannel dispatchHook（Notification/elicitation事件）；`:326` ConfigChange handler；`:339` registerSessionHookHandler；这些实际caller只有session/baseInput和业务payload，没有合法run/operation，不能借最近turn补。SDK Hook HTTP执行器/endpoint的原request确认是否可复用还需按上述入口做最小对应，当前没有新真实丢回复验收。B Loop触发除PreModelRequest外的PostModel/PreTool/PostTool等完整集合亦未由该单TCP用例证明。后续只列原scope对应及精准缺证，不扩tool/background admission、全新持久Hook状态机或未经来源的新跨重启要求。

#### 本轮最终收取与限制

增强明确fallback_estimate及前三次精确小计后，A-USAGE专项最后一次 **1/1通过、exit0、0skip/todo**（13秒含默认stdio子进程）；三个受影响E usage测试入口联合定向strict **exit0**。五个tracked生产文件scoped diff-check exit0；新增usage两个专项、更新accounting专项和E.md全部no-index --check无whitespace，exit1仅表示有文件差异。Memory正常包9项、export helper3项、旧受影响accounting8项、新availability3项、最新A-USAGE1项分别按其真实边界报告，不累加重复执行。所有本轮test/type exec已收取退出，无后台验证遗留。

测试隔离失败的副作用补充：最初三次A-USAGE失败运行在修正进程PILOT_HOME之前，原stats parser忽略YAML filePath，原collector会向进程默认PILOT_HOME的router/stats.jsonl追加fixture billing事实；不能将它只描述为读取历史。未回滚/删改默认统计历史，避免误删已有用户数据。修正后的运行都将PILOT_HOME临时置于本专项独立root并finally恢复，原临时目录已由测试清理。此前默认位置追加的fixture行不计交付数据，此限制如实交协调；不隐瞒为完全无共享运行数据副作用。

当前交付：availability四文件实现、正常包Memory组合、最新A-USAGE同事实本地组合及export有限日志修复已交；逐prepared公共协商、judge原owner注入与Hook剩余scope仍按以上精确计划等待协调锁定，未抢写/默认启用。P0-08–12/阶段1整体不complete；原goal仍blocked，不改模型、不写shared lib/dist、无commit/push/deploy/安装/子agent/跨聊消息。

### 2026-10-20 逐prepared usageMode 批准后接口先交（实施中）

README最新已批准；E只写protocol、sidecar client/server/dispatcher、hostModelInvokerPort整文件、hostModelModule/default-factory及E专项。C保有accounting wrapper/router adapter/Router/provider，A保有AgentRuntimeDependencies/session/独立Memory wrapper，不分段交叉写。继续execution-discipline，仅新门禁验证，不默认启用native模式。

**准确公共签名已先落 `src/agent/modules/protocol.ts`，供C/A直接消费：**

```ts
PreparedModelInvocation.readonly usageMode?: CanonicalUsageMode;
ModelInvokerPort.readonly preparedUsageModes?: readonly CanonicalUsageMode[];
ModelInvokerPort.prepare(input: {
  request: CanonicalModelRequest;
  context: ModelExecutionContext;
  usageModes?: readonly CanonicalUsageMode[];
}): Promise<PreparedModelInvocation>;
HostModuleCapabilities.model.preparedUsageModes?: readonly CanonicalUsageMode[];
ModuleCapabilities.preparedUsageModes?: readonly CanonicalUsageMode[];
```

prepare.usageModes缺省/空集合=本次legacy，不根据port.preparedUsageModes自动启用。preparedUsageModes仅桥接/consumer能力集合，不能认证动态provider；C必须在实际route/generation/lease下取交集、绑定原prepared capability，固定旧usageMode仍严格匹配。E当前正在接真实握手：每connectionGeneration保存双方交集，再将本次prepare payload允许集合限定到该交集；旧peer缺声明不给新mode，固定旧mode不支持时明确拒绝。prepared mode必须与原preparationId/父identity一致，foreign/篡改不发送。上述是接口已交，握手/测试尚未完成，不据此宣称运行时已支持。

### 2026-10-20 usage握手与scoped judge实际接线（继续验收）

真实get_goal再次返回原E objective（P0-08–10/12、11 Hook侧及28/30准备）/status=blocked/updatedAt=1792404123；未创建替代goal、未complete。现有create_goal不允许未完目标替换，update_goal仅支持complete/blocked/paused，无恢复/修改objective能力；用户需在app恢复原goal才能更改工具状态。在最新授权下继续阶段1具体工作及catch日志，文档不冒充active工具goal。

usage接口现已接到真实链：client hello携host声明，capabilities校验同binding并取交集，调用dispatcher本地`bindModelUsageModes(connectionGeneration,modes)`；server同连接保存交集，execute不能声明超集；default-factory传显式交集给consumer options，prepare调用仍必须显式usageModes，缺省legacy。dispatcher准备原表保存父五字段/代次/所选mode；原准备期间换代拒绝，续接不支持已选mode拒绝。host consumer原enumerable symbol capability保存mode/provider/model/原context；stream/materialize/settle拒绝foreign或篡改，保留合法spread与原cleanup drain。固定旧port.usageMode保留，peer缺明确支持则execute前拒绝。未默认native启用，未跨写C/A/sidecarPorts。

新增`tests/agent/modules/E-phase1-prepared-usage-mode.spec.ts`当前5/5：两route分别snapshot/delta、缺省/空集合legacy、mode/route/父identity/foreign零新call，真实localhost TCP新peer/旧peer/fixed拒绝。首轮TCP三项fixture错误用了runtime.create导致2过3失败；已按真实factory函数修正后5/5，无skip。进一步事件拒绝/cleanup上下文修正后的最终复验另记。

消费C已发布`JudgeAccountingScope.ts`/`RouterJudgeInvocationPort.forExecution`：仅E-owned `ProjectModelRuntimeBundle.ts`新增短生命周期scoped adapter。原ModelRuntime直接stream，原onTransportAccounting数组保留attempt身份/coverage，重复完全同账callback幂等、冲突拒绝；逐原attempt调用scope.observeAttempt一次；原流实际drain后await原settlementPort.record，再query用sameModelInvocationAccounting确认。E不主动调用consumeAccounting，C classifier是settle/query后唯一主动consumer。scope仅闭包，不进wire/metadata，无project固定session或递归Router。旧无scopeprepare/stream接口单列process-local兼容，不认证native durable。

新增`tests/cli/E-phase1-judge-scoped-owner.spec.ts`两项：A真实SessionJudgeAccountingBinding+原AgentSessionEventRecorder/JsonlTranscriptWriter、两个session、foreign/过期/缺能力零send、重复callback原attempt一次、cold同账；transport drain/原record/consumer三个gate阻止release。首轮1过1失败是after先rm目录再close导致writer.lock ENOENT，修正单after按close→rm后2/2。模型为本地fixture，observer目前计数断言不是Router真实M13；下一步做真实CLI/Router/native parser组合，不以这两项关闭judge。定向strict首轮受A并行两诊断阻断，其消失后只剩测试fixture.complete缺finishReason，已修；最终strict待收取。原失败记录保留。

#### 最新交接：usage已可消费、judge已获本地真实装配证据

新增`tests/cli/E-phase1-native-judge-projection.spec.ts`，实际createLocalGateway默认stdio→A session原recorder/binding→C Router/classifier→E scoped factory→原ModelRuntime native JSON parser(fetch fixture)→C原Router observer/M13→原settlement/query→C strict consumer。两个session各一judge/一main，settlement各2条，父四字段相同而child invocation独立；judge原attemptId及0.125 provider cost与唯一M13行一致。正式关闭后新storage逐五字段query同账，send总计4不变。**1/1通过**，非远端provider。首轮未配原trace storage而缺strict consumer，准确零provider send并result_unknown；随后只在测试独立root配置PILOTDECK_STORAGE_ROOT，未用空consumer绕过。原失败保留，配置关闭时native judge拒绝为已批准能力合同，不默认声称可用。

usage专项最终5/5、judge owner专项新增unknown owner不确认/foreign prepared零send与原cleanup/observer错误对象后**4/4通过**。其首轮2项及中间7项合跑不累加重复。最终三专项定向strict先前exit0；新增两项及factory细化后再收取。真实TCP固定旧模式fixture显式补声明支持（原usage transport测试），旧peer不支持拒绝语义没有弱化。default-factory复用原sidecarPorts.model，仅包装prepare限制显式允许集合，不另建第二model consumer。没有默认prepare allowlist，A/C/B需要明确本次选择时方传入。

C/A可直接消费已落公共签名和E工厂，当前不再等接口：C已在adapter/accounting消费preparedUsageModes；A原session wrapper已透传。剩余默认协商选择、fallback真实provider lease/代次及远端provider各自由原owner交付，E不硬编码全project模式。judge工厂仅写原transport事实/原settlement/query，consumer唯一主动点仍C。E后续验证Hook余scope与日志逐handler收口，不把当前组合局部通过当P0-08–12或阶段1complete。

### 2026-10-20 E 本轮最终验证与逐项交付

仅在指定worktree/standalone_alpha1_clean_1009继续；两个内部helper用户再次明确批准。沿用execution-discipline。五个新增usage/judge/Hook入口及default-factory联合strict最终exit0（原session87886已收取），未写shared lib/dist。default-factory细化与judge原request独立快照后，usage5、judge owner4、native judge1实际合跑 **10/10通过**；原prepared对象改动/未知owner/observer及cleanup错误保留门禁仍在。随后只新增并单独运行真实TCP换代用例 **1/1通过**，原prepare回复完成后丢失，新connectionGeneration将peer能力改为[]；握手拒绝已选snapshot，原producer.prepare一次、stream发送0次，结果保持result_unknown，不静默降级或重发。该入口最新strict exit0；usage专项现共6项，最后一项按增量运行，不伪称六项最后一起复跑。

#### P0-11 本次补齐的实际scope证据

| 新E入口 | 实测结果与准确边界 | 仍不据此认证 |
| --- | --- | --- |
| tests/extension/E-phase1-hook-scope-transport.spec.ts | **27/27通过**；遍历原PILOTDECK_HOOK_EVENTS，每event两个独立session、同名callback；真实TCP在callback完成后丢首回复，跨connectionGeneration原call/reply完全相同，新request保持合法第二次调用，callback每scope两次而非三次 | 自定义sidecar run主动dispatch全event，属于传输矩阵；不是Loop/Session每个自然业务触发点的全覆盖，也不是跨server重启持久exactly-once |
| tests/cli/E-phase1-session-hook-scopes.spec.ts | **1/1通过**；两个真实HostedHookServer HTTP端点，原SessionInteractionBundle的ConfigChange、FileChanged notifier、registerSessionHookHandler InstructionsLoaded和Gateway elicitation；原session隔离，dispatch/drain/close；缺run/operation时不借最近turn填充 | HTTP入口未模拟丢回复重试；SDK未支持的event不冒充支持，Loop自然Pre/PostModel/Tool完整触发仍消费B原证据 |

以上两入口strict包括在已收取的五入口检查内。原B PreModelRequest真实TCP自然Loop丢回复证据、A原Session生命周期与E原generation/serial/bus/async drain证据继续按前表引用，未重复旧green。当前E传输全event矩阵与剩余session实际caller已补；不能把矩阵当每event自然触发或远端HTTP恢复通过。

#### catch 逐handler附录与人工差集

新增可复现枚举器`docs/plan/phase-1/E-catch-inventory.mjs`，原样输出`E-catch-inventory.json`及`E-catch-handlers.generated.md`。实际范围372个生产JS/TS文件，catch/Promise.catch/then第二拒绝callback共846，另列23处allSettled及其原结果consumer。只枚举catch与等价拒绝处理，不将每个then当拒绝；nested function/catch不计外层已记录。sessionOperationLedger属A明确排除，sidecarPorts当前未修改但既有E传输盘点保留；无catch文件仍在JSON逐文件列出。

本次人工判读对所有直接入口行核对：首个可执行日志/helper调用后的fallback/throw/return保持；另逐项检查49条非首位置/分支/helper入口候选。reportTransportError委托到原logCaughtError后保留原onTransportError；reportTraceFailure使用独立stderr避免RuntimeObservation递归。export ENOENT和非ENOENT、startup EEXIST和非EEXIST均各有原日志；固定CLI错误码stderr是原输出，不再同层追加重复日志。helper的name/code getter保护由外层统一输出；logger失败仅固定stderr兜底，最后stderr不可用catch为已说明的不可递归例外。生成表仍写branch review required以保留自动判定边界，本段记录此次人工判读，不把静态关键字或unresolved=[]当动态全覆盖。

人工差集实际修正：`nativeSopAuthority.ts`原catch在日志前读取code getter，现保护该读取；getter抛错仍记录原异常并重抛原对象，已知SOP拒绝映射不变。`ProjectMemoryMaintenanceController.ts`将原诊断移到telemetry之前，避免telemetry异常使catch诊断缺失，不增加第二consumer/业务账。新增hostile-code-getter检查连同原helper/Memory controller回归 **12/12通过**；两测试入口定向strict exit0。未把原transport observer或业务telemetry当catch日志。

23处allSettled人工核对：CLI5（server、resources、registry2、interaction）、composition1、extension3、Gateway5、web1、SDK5、transport3；每处原rejected-result循环有日志，moduleAssembly在原stopAccepting结果循环处理，保留原results/失败聚合。不沿历史旧行号推造新增项，没有将Promise.allSettled返回fulfilled误当其输入全部成功。

| 非AST/模板范围 | 本次逐路径处置 | 验证限制 |
| --- | --- | --- |
| install.sh与内嵌launcher | sqlite失败原debug；8处Node架构/平台/version/origin静默兜底改为diagnostic。diagnostic在debug关闭返回0，输出失败也返回0；generated launcher补自己的定义，原fallback空stdout不变 | bash -n exit0；仅抽取两个helper测试debug开/关、闭stderr及fallback值 **2/2通过**；未执行安装/launcher主流程 |
| install.ps1与生成PS launcher | 原清理/下载fallback/port/ClawHub catch保留Write-Step或debug；Stop-Process失败从SilentlyContinue改原catch提示；sqlite子进程失败由外层debug记录并保留false。stderr helper和generated port日志均保护输出失败 | 当前command -v pwsh powershell exit1，无PowerShell解析/Windows动态证据；Get-Command/Get-ChildItem能力/文件发现为正常无结果探测，不据SilentlyContinue本身虚构异常catch |
| export-composition生成healthcheck | 原fetch catch及HTTP非ok均有固定console.error，stdout JSON保持；模板不由TS AST穿透，按源码字符串单列核对 | 本轮未执行部署/healthcheck；此前export helper3项证据按原记录，不重复累计 |
| 根运行脚本、standalone browser/FunASR | 本枚举包含此前E六脚本/check-node-runtime/update-web及原插件维护mjs；原局部helper保留stderr与最后防递归限制 | 前述专项/语法结果按历史引用；不执行ASR/browser安装或技能任务 |

#### 当前剩余与退出边界

P0-08旧peer冻结原件、跨server持久owner与真实崩溃副作用仍未认证；P0-09 SDK control/project owner语义待协调，查询隔离不代控制隔离；P0-10自定义factory隐藏资源与Linux能力仍归原owner。P0-11本轮补传输全event和实际session HTTP scope，B自然触发完整集合不由E矩阵代验；P0-12保留custom资源/旧SDK语义边界。usage默认allowlist仍未启用，C fallback provider lease/代次和适用远端provider由原owner交付。judge本地CLI/M13/冷账已交，fetch仍fixture，非远端认证。全项目日志动态验收由协调复核各owner，E附录不关闭其他组。

原goal实测仍blocked(updatedAt1792404123)，本轮未调用complete或创建替代；工具不能恢复active的限制沿前记录。没有commit/push/deploy/安装、改模型配置、子agent或跨聊消息。阶段2–5保持暂停；本轮交付不等于E全部/P0-08–12/阶段1完成。

收尾检查：上述13个tracked实现/fixture路径scoped `git diff --check` exit0；E.md、枚举器/两个生成附录及七个E测试共11个新增文件逐一no-index --check，无whitespace诊断。get_goal最终再次返回相同blocked状态。所有本轮运行及strict session均已退出，无后台验证遗留。

### 2026-10-20 P0-07 已接纳工具取消排空交付（交协调/D）

来源为本轮协调具体派工及B.md「Duplicate 原事实定位」：LONG seq10 assistant(command)、seq11 tool_call，原host已返回取消error但seq12直接terminal；根因为E server全入口throwIfAborted及abort listener提前删除pending，不是B hydrate重复。保留原B测试和B-artifacts/facts/first-failed-facts，不改B配对规则、A Transcript或D原Linux测试。

唯一生产修改`src/agent/modules/transport/agentLoopSidecarServer.ts`：callModule（本轮595附近）保持取消后新prepare/工具/普通persist_message拒绝；已通过入口接纳的capability execute/execute_batch不因signal而提前reject，等待原host真实reply。原reply返回toolCallId后，只允许同stream原结果对应的user tool_result及tool_result_supplemental的persist_message跨取消完成；不放行普通用户消息、model prepare、新execute、compaction或全部模块。此集合仅当前原stream内存的收尾关联，不创建持久账/工具结果、不重执工具，finally清除。必要持久化失败抛RESULT_UNKNOWN，不能被aborted signal改为确定cancelled。原pending仍走既有同messageId回复/重连缓存，不新建retry。

detachConnection/rejectUnconfirmedCalls（本轮816附近）在非resume断连、已配置resume期限耗尽或server关闭时，将上述未确认在途call置RESULT_UNKNOWN；不伪造工具取消结果。已配置resume的正常窗口仍按原pending请求复用；未配置期限不新增隐含超时。正常连接上原工具不合作/原writer不返回仍等待，不承诺强制有界完成。server close也覆盖已经detach而仍pending的stream，避免关闭遗留等待。原model等其他pending取消行为保留。

新增E唯一测试`tests/agent/modules/E-phase1-cancel-tool-drain.spec.ts`，三项分别最终通过：

| 入口 | 原事实与门禁 |
| --- | --- |
| 默认真实TCP/原createSidecarExecution/createAgentSession/ContextStore/JSONL/cold replay | counter=1后abort，toolDrain gate未开returnedResults=0且无terminal；原工具返回后persist gate未开仍无terminal；放行后热snapshot与cold replay各唯一call/唯一原result，原error/raw不丢。关闭重开RECOVER输入已有配对，正常文本完成；总counter=1、returnedResults=1、modelCalls=2，未重新执行工具 |
| 同原TCP取消后新业务拒绝 | 在原execute_batch回复后直接尝试新model prepare、新execute_batch、普通用户persist_message，三次均在server入口拒绝，host/model/tool无额外发送 |
| 非resume EOF与writer拒绝 | 未回复工具断连后，用新连接status核对原operation=result_unknown；writer明确拒绝已返结果persist时，终态RESULT_UNKNOWN且保留原writer错误，不能认证cancelled成功 |

原JSONL修复后准确顺序：seq10 assistant_message(command)、seq11 tool_call(command)、**seq12 tool_result_message(command)**（raw.error.message为original tool cancelled after side effect）、seq13 agent_status_message、seq14 agent_loop_operation_terminal cancelled/aborted、seq15 step_completed aborted、seq16 turn_result aborted。工具取消时原Loop抑制raw实时tool_result事件，故没有单独raw tool_result entry；完整原结果仍在durable tool_result_message.raw中，不凭fixture补写raw entry。三时点与原完整entries保存在`docs/plan/phase-1/E-artifacts/cancel-tool-drain/facts.json`，对应原临时目录`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/pilotdeck-e-cancel-drain-78OGWS`保留。RECOVER测试模型输出普通文本，不复现同ID新call碰撞；它证明原call已配对，不宣称任意模型重用历史ID合法。

验证命令统一Node22 PATH且显式指定本worktree：

```sh
corepack pnpm exec tsx --test --test-reporter=spec tests/agent/modules/E-phase1-cancel-tool-drain.spec.ts
corepack pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/agent/modules/E-phase1-cancel-tool-drain.spec.ts
corepack pnpm exec tsx --test --test-reporter=spec --test-name-pattern='non-resumable EOF|settled host module calls|sidecar abort releases|matching host timeout cancel' tests/agent/modules/E-phase1-transport-operation.spec.ts tests/agent/modules/sidecar.spec.ts
```

执行史：主组合最初1/1通过；增强三拒绝后主组合再次1/1通过。第二项首轮错误等待已断开output的final而测试cancelled，改为新连接status后单项1/1；同时strict首轮fixture module字面量推宽，补satisfies原类型后exit0。第三项首轮cancel请求漏必填reason，协议正确拒绝导致断言失败，补fixture后单项1/1；未弱化结果断言。最终strict包含三项exit0；原四个受影响取消/listener/deadline回归 **4/4通过**，不重复judge/Hook旧green。server scoped diff-check exit0、新测试no-index --check无whitespace（exit1仅有diff）；catch机器附录已重生成，372/846/23计数不变。

准确交接：E transport修复和本地真实TCP/原JSONL证据已就绪；D可将本轮server源码纳入原独立构建闭包后重跑`tests/cli/session-sandbox-cancellation.spec.ts`，不能使用此前built-v2认证新代码。该Linux/nsjail入口及RECOVERED_ONCE/counter/B_UNAFFECTED原断言由D执行，本轮未运行、不计通过。全P0-07/阶段1仍未验收，未跨写B/D文件、未提交推送部署/安装或写shared dist。所有本轮exec已收取退出。

### 2026-10-20 同key重建与关闭writer顺序修复登记

来源为README 13:10协调派工、D原dirty-recreate/upload-writer诊断及B默认usage交接。唯一writer范围：`src/cli/ProjectSessionFactory.ts`、`src/gateway/SessionRouter.ts`、`src/gateway/client/InProcessGateway.ts`，以及E-owned factory/router定向测试、新E真实writer测试及`E-phase1-prepared-usage-mode.spec.ts`。旧Handle必须停止接纳并完成原dispose后才prepare新execution；closing期间状态写入等待原writer释放，失败不授权冷writer。原失败及cleanup对象保留，不删锁/改key或写A/B/D文件。默认usage增量须运行原createSidecarExecution与AgentLoop，不以手工prepare替代。原Linux两LIFE已由D通过，不重复运行。get_goal实际仍blocked，工具不能恢复，继续已授权工作；阶段1未验收。

#### 本轮交付与准确验证

指定worktree、branch `standalone_alpha1_clean_1009`、HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`。两内部日志helper批准继续有效，本轮未新增日志后端。

Factory现在先snapshot，要求原releasePrevious并await其停止接纳/排空/释放，再prepare新runtime/execution、创建storage及restore。snapshot或旧release失败不调用prepare；已prepare后的失败继续聚合原错、新execution释放及storage rollback错误，cause保留主异常。Router状态写入先await同key closingSessions再重读live owner；成功关闭才允许冷history，失败的关闭Promise保留为后续getOrCreate/status屏障，不能因finish清理而误授权新writer。没有删锁、改session key、修改原storage或创建第二持久owner。

InProcessGateway原recordGatewayStatusMessage不再吞原writer异常；submit主失败catch若状态落盘也失败，将两个原对象聚合并在队列排空后向调用方抛出。原error事件及runId保持，未将失败状态宣称已持久化。context_budget原best-effort callback和timeout独立处理沿既有约定；timeout回归包含落盘失败仍turn_timeout通过。

| 验证入口 | 实际结果和边界 |
| --- | --- |
| tests/cli/project-session-factory.spec.ts + tests/gateway/session-router-lifecycle.spec.ts | 首轮原9项factory及12项Router全部通过；后续新增reload主错+双cleanup单项1/1通过，没有重复累计旧green |
| tests/gateway/E-phase1-closing-status-writer.spec.ts | 最终3/3通过。原createAgentProjectSessionStorage/native JSONL persistence，Proxy只延迟writer1.close：live状态沿原writer；closing期间creates=1、append未完成；放行close后writer2.acquire，原日志两条turnId顺序唯一。另验证关闭失败时并发/稍后status及新session均拒绝、coldWrites=0，以及submit主错+状态落盘错原对象聚合 |
| tests/cli/E-phase1-session-execution-safety.spec.ts 新dirty CLI单项 | 最终1/1通过。原createLocalGateway/Factory/SessionExecution lease及JSONL，provider为本地fixture，Loop为明确测试替身；gate处仅prepare1/drain1，放行后released1/prepare2，两轮均原terminal且无error。不认证Linux/provider隔离 |
| tests/agent/modules/E-phase1-prepared-usage-mode.spec.ts 新default AgentLoop TCP三项 | 3/3通过。原createSidecarExecution函数直接作为server factory，原AgentLoop与createAgentSession自然prepare；新peer producer收到snapshot/delta，旧peer收到undefined且无新mode，delta子集只收到delta；每项一次stream、成功terminal及原文本snapshot。fixture仅记录/按允许集合选择，未替换Loop或手工prepare，不认证远端provider |
| tests/gateway/operation-deadline.spec.ts + tests/gateway/active-turn-snapshot.spec.ts | 19/19通过，覆盖状态live/history、原runId、timeout writer失败及不等待writer的deadline |
| strict | 上述两个CLI测试、closing writer及prepared usage四入口最终同次strict exit0；未写shared lib/dist |

失败历史保留：首次24项合跑23通过，失败是新close-failure测试清理未断言原provider shutdown聚合错误；修正为assert.rejects(AggregateError)后3/3。dirty CLI新增fixture首轮复用runId使原run registry重放、次轮首轮无projectKey使project reload未标记该session，两次10秒timeout；改为两轮同projectKey、独立原runId后1/1，不弱化原owner gate或计数。所有exec已收取退出。

新增failure-status catch已安全记录；机器附录重生成372文件/847handlers/23allSettled/unresolved=[]，静态覆盖不代动态全量验收。scoped tracked diff-check exit0，三个新增测试no-index检查无whitespace（exit1仅有diff）。未写A/B/D原测试、未提交推送部署/安装、未使用子agent或Desktop checkout。

交协调/D：两生产缺陷及默认allowlist缺证本轮本地修复/验证已交。D应保留原失败诊断并将原dirty-recreate期望改为旧generation释放后新generation成功；upload diagnostic原gate仅在contender reject时放行，修复后不再有contender，需改为观察原writer close-start后先断言无新acquire、显式放行close、再核对failure状态顺序落盘。不要原样启用旧PILOTDECK_D_IMPORT_WRITER_ARTIFACT_DIR gate导致死等。E没有运行D两个旧诊断或Linux旧green；原D链复验待D报告。P0-08跨server持久owner等原未闭合项不由本轮关闭，阶段1仍未验收；goal仍blocked且未虚假complete。

### 2026-10-20 P20 公共合同发布与host工具绑定登记

来源README 13:40批准及本轮协调派工。E唯一writer：`src/agent/loop/AgentTurnCapabilities.ts`、`src/agent/modules/transport/sidecarToolContext.ts`、`sidecarHostModulePorts.ts`、`sidecarDefaultModuleDispatcher.ts`及E专属定向测试；仅有需要才改对应原transport装配。C独占hostModelServices/helper，A独占原session owner/bundle，不跨写。D两生产原入口各1/1已交，不重复旧green。

现已落盘准确公共签名（均host-local、不进wire）：

```ts
export type AuxiliaryModelOwnerFactory = (parent: ModelExecutionContext) => {
  readonly modelPort: ModelInvokerPort;
  dispose(): void | Promise<void>;
};
// AuxiliaryModelPort 原stream/forTurn保留，新增可选：
forExecution?(parent: ModelExecutionContext): AuxiliaryModelPort;
```

C可从原AgentTurnCapabilities.ts直接import type，用于已批准的createHostModelServices第三可选options；A在C接口落地后消费原owner.bind。forExecution优先于legacy forTurn（显式external仍消费其原port）；native缺可信父execution不得退router.stream。E将原工具执行点传入host input.execution.identity、原session/turn、signal/deadline/sink，不从remote context或最近turn补身份。C在实际迭代时owner factory bind并负责child/drain/settle/query/consumer/dispose；本次绑定本身不应发送或申请owner。验证及剩余边界待本节追加。

#### E调用点交付

原dispatcher capability execute/execute_batch先调用host-owned executionContext，再将同一对象作为toolRuntimeContext第四可选参数传入；该参数为host-local扩展，旧三参数consumer继续兼容，无wire字段变化。sidecarToolContext只在input.execution.identity的run/operation非空且与该对象完整父四字段一致时调用model.forExecution；缺scope提供明确拒绝的stream，不退forTurn或无绑定native stream。没有forExecution的显式external保留原forTurn→stream兼容。permission/context的受限context builder继续不带auxiliary。

executionContext优先原host input的session/turn/run/operation/idempotencyKey，带原signal、deadline、workspace/storage版本、host invocationLogSink及host observation.correlation。remote context的身份、deadline、model句柄、sink/correlation均不用于辅助父绑定；没有host identity时原普通tool execution兼容仍可工作，但native auxiliary保持不可用。没有造child invocation或以toolCallId/最近turn补父身份，child仍归C helper。此处不调用owner factory或发送模型。

新增`tests/agent/modules/E-phase1-tool-auxiliary-scope.spec.ts`最终 **3/3通过、0skip/cancel/todo**：两个session各原single/batch dispatcher，伪造remote父字段及context.model不能覆盖host；parent与tool execution是同一对象、signal/sink/correlation原引用，四次fixture stream、legacy调用0。缺host scope native绑定0/send0，显式legacy external一次stream；构造dispatcher本身无forExecution调用。第三项真实TCP原capability callback验证admitted host父四字段和原取消signal，取消reason为原Error对象。该项使用自定义sidecar runner发工具请求，准确属于E传输/工具绑定验证，不冒充默认AgentLoop、A原结算或C drain/settle/query联合通过。

原受影响`sidecar-client.spec.ts`中「sidecar host capability calls reconstruct plan/todo and host execution services」定向 **1/1通过**，包含legacy auxiliary实际调用。新入口strict首轮exit0；所有四个生产路径scoped diff-check exit0，新测试no-index --check无whitespace（exit1仅有diff）。本轮无新增catch，未需增加日志helper或修改其他owner附录。

收尾实读A/C已消费新公共签名：C hostModelServices第三options/forExecution与A bundle owner.bind均已出现，属于其各自dirty写入，E未改它们。E边界交付不认证C/A全部取消三gate、原账冷查询及默认工具联合验收；本地`ToolContextBuilder.ts`属于B，仍只forTurn，其自然本地调用若需native辅助亦需原owner接线，E不跨写。get_goal实际仍原blocked/updatedAt1792404123，未重建或complete。D两生产修复原入口已由协调确认各1/1，不重复运行；阶段1和全量日志未验收。

最终增量strict同时包含新E测试、A当前AgentSessionRuntimeBundle.ts及C当前hostModelServices.ts，**exit0**；只读编译核对当前跨owner类型兼容，不替代其动态验收。所有本轮exec已收取退出，未提交推送部署、写shared dist/lib或使用子agent。

### 2026-10-20 P20 默认CLI/stdio自然工具联合验收

来源为README 14:10联合验收派工。本轮唯一新增代码为`tests/cli/E-phase1-natural-tool-auxiliary.spec.ts`，证据写入`E-artifacts/natural-tool-auxiliary/facts.json`；生产实现未修改。指定worktree、branch `standalone_alpha1_clean_1009`、HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`现场核对一致。用户本轮批准两个内部catch helper，沿用已有`src/composition/catchLogging.ts`和`packages/sdk/src/catch-logging.ts`及原唯一writer，不另建后端；此批准不被解释为其他功能或跨owner文件授权。

测试直接调用原createLocalGateway，未传agentLoopFactory或替换Loop；环境明确stdio，原默认factory启动真实子进程并执行原AgentLoop。注册辅助工具通过原context.model.stream访问辅助模型。原ModelRuntime/OpenAI JSON解析器处理fetch fixture返回的主模型tool_calls，由原Loop自然调度工具，再续主调用。fixture只替换fetch与禁用无关title生成，不是自定义runner主动发送工具请求。

| 原入口 | 本轮实际断言 |
| --- | --- |
| success | fetch顺序main/aux/main；工具调用/返回各1；三条原model_invocation_settled，invocation各异、session/turn/run/operation同父，每条一个原attempt。辅助cost .125，主各.25；原M13恰三行，辅助invocation/attempt恰一行。原Transcript有AUXILIARY_RESULT，主终态含MAIN_COMPLETE |
| 原strict consumer | 原runtime JSONL中model.auxiliary.completed恰一次，modelInvocationId及整个accounting与辅助原settlement一致；准确标process_local/unconfirmed，不将trace当durable receipt |
| 原native冷查询 | closeSession释放原writer后，以新createAgentProjectSessionStorage restore并queryInvocationAccounting；成功三条逐条返回原accounting。未另建账或手工注入settlement |
| cancel | 第二session主模型自然发tool_calls，辅助fetch body在真实ReadableStream gate等待。abort传至该fetch signal；gate未开时submit未完成且辅助工具未返回。放行后原取消终态、工具调用/返回累计各2、总send恰5，无取消后新主调用。两条结算身份独立且同父，M13恰两行。辅助status=cancelled，unknownUsageCount=1、unknownCostCount=1；knownCostUsd=0只是已知部分，不认证零费用。consumer恰一次同账，关闭后新native storage冷查同原辅助accounting |

最终运行 **1/1通过，0fail/cancel/skip/todo**（4939ms），strict **exit0**。命令统一Node22 PATH、env -u NODE_OPTIONS，均显式workdir；未写共享dist：

```sh
corepack pnpm exec tsx --test --test-reporter=spec tests/cli/E-phase1-natural-tool-auxiliary.spec.ts
corepack pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/cli/E-phase1-natural-tool-auxiliary.spec.ts
```

失败史：最初运行时1/1通过，但strict指出测试工具kind=read不属于PilotDeckToolKind；中间other亦不是允许值，最终实读原类型改custom。补consumer/取消unknown断言后strict要求可选completeness先assert.ok，补存在性断言后最终exit0，没有放宽业务断言。增强后才再跑本新入口，不重复A36/B5/C10/E旧矩阵。首次根目录`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-natural-auxiliary-kalwAQ`保留；最终根`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-natural-auxiliary-cpk4wt`及facts保留。属于macOS真实默认stdio子进程/native owner/冷账联合验证，fetch为fixture，不认证远端provider/Linux/nsjail。取消仅本次body-drain gate；A/C原settlement/consumer三gate按其交付引用，不把本次再称三gate全覆盖。P20是否按全门禁关闭由协调核对；P25及阶段1仍未验收。

### 2026-10-20 P25 保留功能的公开模型原owner准入提案（未实施）

来源：`phase-0-work-items.md` P0-18（178–185行）、`module-entity-contract.zh.md` UNI-01/04/05，以及原C/issues.md P25（588–605行）。P25明确允许绑定invocation-capable service或等价owner，并要求selection/validation/NDJSON兼容。它没有禁止公开请求获得自己的原native operation；此前“不能借Memory owner”不等于永久缺owner。本文是交协调的具体方案，不关闭历史审核或先停用公开model_prepare/model_stream。

#### 现状与缺口

GatewayServer→publicHostHttpTransport的认证POST `/api/module-host/call`→publicHostRuntimeAdapter→createLocalGateway.getPublicHostCapabilities→activeRuntimeModelPorts是当前生产链。adapter已经在调用点以可信options.principal覆盖rawInput中的principal，profileId来自装配；模型port的Input尚未声明/消费这些字段。root捕获registry.resolve()的runtime却不持lease，catalog又通过sessionModels动态读取，可能与captured model/config不同代。stream只调用runtime.model.stream并传signal/streamTimeoutMs，没有原settlement/query或M13 consumer。独立构造的nativeHostCapabilityProvider还有旧model_stream直调，本提案不得据默认root修复便宣称该外部装配也通过。

原可用机制：ProjectRuntimeRegistry.acquireRuntimeLease保护被选runtime；createGatewayNativeSessionStorage提供原writer/锁/restore，AgentSessionEventRecorder及commitTranscript提供原turn_started、settlement/query及terminal，RouterModelInvokerPort提供logicalCall/attempt、原M13 observer和provider-generation检查，JsonlRuntimeTraceSink提供原strict本地投递。IndependentMemoryOperation只作为这些原机制已经能独立准入的证据，不调用它、不复用其scope/signal或给公开请求标memory。SessionMetadataValue当前为闭合字段集，无任意public request字段；必须由A明确新增host-only可选字段，不能把关联事实塞title/tag/staffDeckAdmission假装已有合同。

#### 建议合同及文件writer（待协调锁定）

建议E在现有`src/composition/activeRuntimeModelPorts.ts`唯一导出以下host-local窄类型，供A/C消费；仅批准后修改类型文件。没有新HTTP方法、wire字段、task API或持久job registry：

```ts
export type PublicModelAdmission = Readonly<{
  projectRoot: string;
  profileId: string;
  requestId: string; // client correlation, never the native owner identity
  operation: "model_prepare" | "model_stream";
  principal: PublicHostPrincipal;
  signal?: AbortSignal;
}>;
export type PublicModelOperationScope = Readonly<{
  execution: ModelExecutionContext;
  modelPort: ModelInvokerPort;
}>;
export type WithPublicModelOperation = <T>(
  input: PublicModelAdmission,
  run: (scope: PublicModelOperationScope) => Promise<T>,
) => Promise<T>;
```

A建议唯一新增`src/agent/session/PublicModelOperation.ts`，接收与原IndependentMemoryOperation类似的createStorage/createObservationSink/createModelPort工厂，但拥有公开操作自己的准入/终态/guarded settlement，不导入Memory。A唯一修改`src/session/transcript/TranscriptEntry.ts`的SessionMetadataValue及其原reader/validator（准确必要路径由A登记），候选字段`publicModelAdmission?: {version:1;profileId:string;projectKey:string;requestId:string;operation:"model_prepare"|"model_stream";principal:PublicHostPrincipal}`，字段结构在A持久层展开为四个字符串，不使底层import composition。由原recordSessionMetadata写入并验证，沿原native replay/query读回，不新增recordKind。若关联字段的reader当前不能保留，须在发送前失败，不能只写trace代替关联落盘。该新增字段先由协调/A确认兼容。

E唯一修改ProjectRuntimeRegistry.ts、createLocalGateway.ts、activeRuntimeModelPorts.ts及必要publicHostRuntimeAdapter.ts；HTTP/wire整文件仍E，只有复验表明需转交取消/清理时才改。E负责同代lease、可信profile/principal输入、catalog与config/provider同代、生命周期接线与默认HTTP测试。C唯一维护原router/accounting/流helper文件；建议在C-owned hostModelServices.ts提取可复用的原port streaming/finalization函数（准确签名先交），使public主operation与tool auxiliary共享底层drain→settle→query→consumer机制，公开调用不套auxiliary purpose或借tool父身份。ModelExecutionContext不为此新增必填字段，若需caller/purpose窄扩展先由C列原字段传播至M12审计/M13的准确路径交协调分配；不未经批准跨写原protocol。

#### 准入与兼容行为

1. 真实host分配UUID session和root turn/run/operation，restore必须是新空native session。原metadata写入可信request/profile/principal关联，commitTranscript确认原turn_started后才允许任何模型prepare/stream发送。client requestId只作关联，不作sessionId/runId，不借最近session、手工tool ID或固定maintenance身份。storage锁/restore/metadata/start/settlement-query/strict consumer能力任何一步缺失均零provider发送；半准入清理保留原错并完整释放。
2. `model_prepare`保持原验证与响应对象、无provider发送，不保存可被后续HTTP请求冒用的prepared capability。建议使用一次短生命周期原operation记录validation outcome，并由C原accounting机制记录已证明零attempt的prepare-only逻辑调用，不伪造provider attempt或usage。invalid/unsupported预算仍原400；原owner准入失败明确503/502。零attempt的原settlement表示与失败validation归属须C/A先确认，不将`unknown`补零。不能为审计而让prepare偷偷发送模型或调用Router分类器。
3. `model_stream`在返回200/body之前做现有selection/validation，保留原model/provider headers与NDJSON CanonicalModelEvent。此preflight临时持同代lease后立即释放；body第一次next才取得该captured runtime的活动lease、重复核对同代selection并执行原owner准入。未迭代/首次next前return零owner、零发送、无保留lease；如果该代已retired，第一次next明确拒绝、零发送，不悄悄改用新generation。preflight无效输入按原400返回，尚未admit的拒绝只声明零发送诊断，不伪造持久模型账。若协调要求preflight拒绝也有native operation，应另以prepare-only短operation审计，不以未消费stream持lease实现。
4. C以validated selected provider/model构造modelOverride并保证不进入router.decide/judge/fallback，不额外生成分类器请求。必须核对原Router materialize/retry是否改变现有公开request/重试合同；必要时同代原ModelRuntime的invocation-capable adapter承担此调用，仍用A settlement与原M13 observer，不能仅因方便而切换路由语义。使用原invocationLogSink/workspace/storage版本，确保raw M12审计与native settlement均存在。purpose应在原审计路径明确public模型调用，不冒充memory/tool/title或新建统计账。
5. 同一HTTP call的重入next/late callbacks只有原invocation/attempt一次结算；重复client requestId当前没有已承诺的跨HTTP幂等语义，建议保留“每次HTTP调用独立准入”，每个native invocation恰一账。重试不通过新owner绕过旧uncertain结果。跨HTTP同requestId自动复用/重放需要额外原owner持久准入合同，不能凭此提案新增dedup store或改变现有兼容行为。关联可按原metadata+native invocation查询，不新增公开job API。

#### 实际iterator与generation释放

WithPublicModelOperation不能只包围`return {body}`：其run必须覆盖从首次next到真实iterator结束和原账投递的整个寿命。E的惰性body桥接C原迭代器，首次next启动run并等待/交付事件；未消费body不启动run。运行中的return/throw或HTTP断连必须立即abort原operation signal，即使已有next pending，不能等async generator串行return后才发abort。然后等待真实provider iterator.return及其cleanup yields排空，settle一次、原query确认同账、strict consumer完成、原terminal提交、trace flush、storage.dispose，最后release原runtime lease。读取/cleanup/settle/consumer/close失败保留原对象及AggregateError/cause，不转换为正常取消成功；已知usage保留，未知usage/cost不补零。

publicHostWire.encodeHostCapabilityStream已在finally循环return/next排空cleanup yields；publicHostHttpTransport也清理未认领body，不另写一个提前释放generation的transport finally。HTTP headers已在首次next前flush，因此后续admission失败按原stream失败关闭，不承诺回写503；provider.call层的preflight失败仍可返回原JSON状态。连接已断后也必须继续原owner结算/查询和资源排空；transport socket关闭不证明远端计算停止。

Registry须为public operation配置独立的generation生命周期abort/stop-accepting和drain接线；retire/dispose先拒新准入并abort该代公开请求，再等原租约排空后销毁provider。只能保留该原runtime内在途Promise/AbortController以完成关闭，不建立第二持久调度/任务/重试系统；不复用memoryMaintenanceAbort。lease总计可沿原sessionLeases内部计数，释放幂等。自定义external port保持其原路径与能力声明；不能拿默认native证据认证外部实现。

#### 最小实施顺序与退出门禁

协调先锁E类型文件、A新helper/metadata字段及C reusable streamer/caller-purpose准确签名；A先交原native准入和可消费接口，C交原port一次结算/严格投递/真正return排空，E随后装配同代lease和HTTP惰性body。不能先停用公开功能等待下游，也不在本提案阶段写跨owner生产文件。

必要定向验证：prepare无发送/同原响应与预算拒绝；native admission各失败零发送；unused body零owner；首次next后return、pending next时HTTP断连、timeout、provider error、cleanup失败分别验证真实排空；同generation reload gate阻止提前dispose且旧body不切新provider；每个HTTP操作唯一invocation/attempt原审计、一次M13/native settlement、consumer同账及writer释放后冷查request/profile/tenant/actor关联；同requestId多HTTP的独立准入与同invocation late重复结算分开。fixture只能证明局部协议/owner，已有可用真实provider及适用stdio/TCP/external边由协调安排有界复验，不继承C历史反例为新实现通过。本轮只交提案，P25保持open，阶段2–5仍暂停。

本轮收尾：新增测试与本E.md分别no-index --check无whitespace诊断（exit1仅表示新增文件有diff）；facts现场解析确认send5、success原账3/cancel原账2、consumer各1。strict与动态exec均已退出。get_goal仍返回原blocked/updatedAt1792404123，未假complete或创建替代；该状态不阻断已获授权的本轮可执行项。无生产代码改动、跨owner写入、commit/push/deploy/安装或shared dist输出。

### 2026-10-20 P25 已批准实施与类型交接

来源README「P25原native公开操作准入方案批准」及协调本轮派工。E唯一writer为`src/composition/activeRuntimeModelPorts.ts`（共享类型及model port）、`src/cli/ProjectRuntimeRegistry.ts`（同代租约/公开操作寿命）、`src/cli/createLocalGateway.ts`（原root接线）及必要`src/composition/publicHostHttpTransport.ts`/`publicHostWire.ts`（pending next取消/排空）。新增E专属composition/CLI测试跟随这些入口；不改A/C文件、协议或原历史审核。原helper批准继续有效，新增catch均记录。A/C接口未发布前不调用或强转假接线。

首先已在activeRuntimeModelPorts.ts落盘三个host-local类型：PublicModelAdmission字段与上节提案一致，但principal准确为现有PublicHostPrincipal的Pick白名单pilotDeckUserId/tenantId/actorUserId/agentId（后三个必填关联中agentId沿原类型可选）；PublicModelOperationScope为execution:ModelExecutionContext及modelPort:ModelInvokerPort；WithPublicModelOperation为泛型(input,run)=>Promise<T>。只增加类型，无wire/运行行为变更。A必须在原metadata持久层按明确字段重建principal，不透传任意对象。后续验证及接线在本节追加，不把类型发布当P25通过。

### 2026-10-20 P25 E 默认 root 实施与有界交付

在同一隔离工作区、branch `standalone_alpha1_clean_1009`、HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1` 完成获批接线。本轮E生产writer准确为`src/composition/activeRuntimeModelPorts.ts`、`src/cli/ProjectRuntimeRegistry.ts`、`src/cli/createLocalGateway.ts`、`src/composition/publicHostHttpTransport.ts`；没有修改A/C生产文件或publicHostWire。新增`tests/cli/E-phase1-public-model-operation.spec.ts`及`E-artifacts/public-model-operation/{success,http-disconnect}.json`，更新E静态catch枚举。共享dirty工作保持，不提交、推送、部署、安装或生成共享dist/lib。

| 原入口/owner | 实际接线与兼容边界 |
| --- | --- |
| activeRuntimeModelPorts | 三个已发布host-local类型供A/C消费。prepare沿原验证和响应，经A原native operation、C prepare/finalize完成；stream先在短lease内原selection/validation，使用原snapshotCanonicalModelRequest固定请求，再返回惰性body。缺requestId仍为原invalid_request/requestId is required |
| 惰性body | 首次next才申请captured generation的lease及A owner；未next/首次next前return零owner、零保留lease。该代retired后首次next拒绝且零发送，不重新resolve另一代。串行next、event acknowledgement及pending return/throw处理覆盖实际run寿命；return先abort再等真实drain。generation abort还唤醒已交付event但等待下一次ack的body，不要求消费者再next才清理 |
| Registry寿命 | 新publicModelAbort只属该runtime，retire/dispose和early stopBackgroundSubagents均先abort公开调用，再等原sessionLeases排空。build时已stopping/disposed则新controller也aborted；不借Memory signal。withPublicModelRuntime覆盖A整个operation Promise，storage close完成后才release。原错与release失败按AggregateError/cause保留 |
| 原native owner及账 | Registry使用A已发布createPublicModelOperation及C原direct adapter/streamModelInvocation/finalizeModelInvocation。保留A分配的session/turn/run/operation/invocation，传原invocationLogSink、workspace/storage版本；缺env sink时沿原JsonlInvocationLogSink/native chat root回退，不建第二账。C直接selected ModelRuntime，不额外Router decide/classify/fallback；原observer标caller=public_model及实际prepare/stream purpose |
| catalog/config与M13 | root在captured runtime lease下调用A扩展的原listModelCatalog第三参数snapshot.config，不复制catalog算法。E ensureRouterConfig在Router关闭时保留显式stats；C负责原RouterRuntime及parseRouterConfig的stats保留。最终默认root验证Router=false/stats=true有原M13；stats=false/default未强开 |
| HTTP可信关联 | publicHostHttpTransport接受原三个必填principal字符串，agentId可选，并重建pilotDeckUserId/tenantId/actorUserId/agentId白名单。额外字段不传resolver/provider，也不写native metadata。原NDJSON编码/pipe drain不变；真实HTTP断连经原清理路径进入同一body取消和结算 |

A/C接口是收到其落盘实现后才装配；其独立测试按各自交付引用，不将E检查冒充A/C全门禁。success artifact记录原prepare entries、两次同client requestId但独立native operation的entries/accounting、原invocation audit、M13与consumer；HTTP artifact记录真实本地socket断开后的原metadata/settlement/consumer。测试临时根由t.after释放，artifact保留结构化证据，invocation日志路径使用原invocationLogPath API。

#### 定向检查及准确计数

当前新测试共10项。它们通过分批/增量检查分别获得通过，**没有声称最终版本一次合跑10/10**；不重复P20或A/C旧绿矩阵。

| 场景 | 实际结果/保留证据 |
| --- | --- |
| prepare + 两次stream成功 | 最终增强1/1通过，`/tmp/E-p25-success-artifact.log`。prepare零send且原settlement attempts为空、不编造usage；两次stream各原attempt/结算/M13，consumer同账，writer释放后native冷查及principal关联；preflight后修改原request不改变provider消息 |
| unused/旧generation、pending next return/retire/dispose、准入失败、已交付event后retire | 在9项运行中上述各项通过；该次总计8pass/1fail/0cancel，唯一失败为当时C parser丢stats，见`/tmp/E-p25-final-independent.log`。准入失败零send；取消在gate放行前保留lease，放行后原账保留unknown usage/cost |
| Router关闭且显式stats=true | C parser及E ensureRouterConfig修正后定向1/1通过，`/tmp/E-p25-disabled-final.log`。没有把之前8/9改写为一次全绿 |
| actual HTTP disconnect | 原9项检查通过；增强artifact检查时再通过1/1部分，`/tmp/E-p25-artifacts.log`（该次另一成功artifact测试因错误路径失败，随后单项修正通过）。真实headers/socket断开、reader.cancel gate、handler/lease实际等待drain；agentId缺省合法、额外principal剔除、原consumer恰一次同账 |
| iterator.throw | 新增第10项单独1/1通过，`/tmp/E-p25-throw.log`。等待原drain，保留调用方原error及operation cleanup原error于AggregateError/cause，最终lease归零 |
| 受影响旧生命周期回归 | `tests/composition/E-phase1-public-host-lifecycle.spec.ts`及`tests/cli/local-gateway-lifecycle-bundle.spec.ts`联合11/11通过，`/tmp/E-p25-regression.log` |
| strict | 含10项测试的最后strict命令exit0；之后仅补缺requestId的原错误分类，无类型/handler变更。生产文件及新增测试的whitespace检查通过 |

所有动态与strict命令显式指定隔离workdir，并用`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`。新入口命令模板如下；增量运行以--test-name-pattern选择对应项，未将不匹配项计为适用通过：

```sh
corepack pnpm exec tsx --test --test-reporter=spec tests/cli/E-phase1-public-model-operation.spec.ts
corepack pnpm exec tsx --test --test-reporter=spec tests/composition/E-phase1-public-host-lifecycle.spec.ts tests/cli/local-gateway-lifecycle-bundle.spec.ts
corepack pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/cli/E-phase1-public-model-operation.spec.ts
```

#### 失败史与catch复核

初次strict发现fixture的dispose为void|Promise，按真实返回类型改Promise.resolve；后续strict通过。早期7项运行3pass/1fail/3cancel揭示shutdown先等lease却尚未abort公开body，已把专属public abort接到early stopBackground，未改成提前release。负向name pattern意外运行当时全部9项，因此准确记8/9，不隐藏失败。

HTTP fixture最初等fetch signal abort而反复超时：原sendProviderRequest在收到headers后解除fetch signal，真实body取消应观察reader.cancel。改为实际ReadableStream pull/cancel gate并设highWaterMark=0，避免尚无reader即自动pull；cancel等待gate体现真实drain，收到HTTP headers后同时关闭IncomingMessage/client。没有为测试修改生产ModelRuntime，也不再断言headers之后fetch signal恒aborted。已交付event的测试起初用阻塞nonstreaming响应，而request_started在解析完成后才交付，故改该fixture为非阻塞fetch以实测ack等待。Router stats的三处丢失分别由C Runtime、E ensureRouterConfig、C parser原owner修正，最终单项通过。短暂错误snapshot import引发TS2307，改原model/index.js；success artifact首次猜测workspace编码引发ENOENT，改原invocationLogPath后通过；均未放宽业务断言。

最新静态枚举为372 files / 852 handlers / 23 allSettled / unresolved=[]，生成器`E-catch-inventory.mjs`已exit0。手动复核本轮Registry public operation/body释放catch，以及惰性body的run、next拒绝tail、throwCleanup：均在当前handler内调用已获批logCaughtError，取消debug、异常/cleanup warn，关联requestId/profileId（Registry沿其原可用字段）；保留原error和必要AggregateError/cause，不将cleanup错误转正常取消。日志helper自身仍只包原console和非递归兜底；枚举数字仅静态结果，不是全仓动态验收。

#### 保留边界与交接

本轮是macOS默认native root、真实ModelRuntime parser、原storage/审计/M13/strict consumer和真实本地HTTP的有界验证，provider fetch为fixture。未认证远端provider、Linux/nsjail、external port、全部旧strict reader或timeout/provider-error等剩余适用门禁；不能由上述分批绿项宣称P25/阶段1全验收。A/C各自准入/settlement/consumer故障矩阵按其交付证据，由协调核对，不擅自补成E动态通过。阶段2–5继续暂停。

get_goal现场仍为原blocked、updatedAt1792404123，未调用假complete或创建替代goal。本轮获批可执行项已完成并记录；P25最终关闭及剩余跨owner/环境门禁留协调裁决。

### 2026-10-20 P25 provider/timeout/requestId 独立增量补证

来源：协调在实读1591后要求补默认root的provider原错误、实际公开budget timeout，以及最后requestId小改的行为检查。仍仅改E专属`tests/cli/E-phase1-public-model-operation.spec.ts`和E证据/本文；不运行此前10项或回归，不跨写A/C。沿原fixture增加401错误响应及supportsStreaming=true的阻塞响应体，原ModelRuntime parser、createLocalGateway、native storage/审计/M13不替换。

首轮仅选`--test-name-pattern='P25 increment'`：3项中requestId 1pass、provider/timeout 2fail，0cancel，日志`/tmp/E-p25-failure-increment.log`。requestId覆盖prepare和stream各missing/空串/空白串共6组合；均原400 `invalid_request`、`requestId is required`，sessions=0/send=0/lease=0。此项已获得原root行为验证，不以无类型变化代替。

首轮provider/timeout失败是测试分类预期错误；实读原normalizeModelError/transportRetrySafety后保留原合同：401原provider code为`invalid_api_key`（不是擅改成auth_error）；已发送后的timeout对外`RESULT_UNKNOWN`、raw.code=`timeout`、retryable=false（不是允许自动重试）。修正后只选`P25 increment default root`运行2项：provider1pass、timeout1fail，0cancel，日志`/tmp/E-p25-failure-increment2.log`。

| 新增入口 | 实测事实及未通过部分 |
| --- | --- |
| provider401 | 原ModelProviderError，code=invalid_api_key/status401/原message/retryable=false；send1、原attempt audit provider_error恰1，原settlement恰1且failed attempt/unknownUsageCount=1/unknownCostCount=1、无usage/cost伪零，consumer恰1同账，M13恰1，lease0；原writer释放后restore成功。当时仅断言terminal非success通过；随后实读artifact发现实际aborted/aborted_streaming，无调用方取消，因此不能认证正确error终态。保留provider-error-terminal-before-fix.json |
| 实际timeout budget | input.budget.timeoutMs=80，真实ReadableStream pull等待，无手工abort/retire；至少70ms后原reader.cancel开始、generation publicModelAbort仍false，cancel gate未放行时消费未结束且lease1。放行后原audit outcome=timeout，原failed attempt/一次settlement、unknown usage/cost各1、一次同账consumer/M13及lease0均过。原NDJSON error保留RESULT_UNKNOWN/raw timeout/80ms及retryable=false。原turn_result却success/completed，红断言失败，未当作通过；保留timeout-terminal-counterexample.json |

两个增量artifact仍明示`default native root; fixture fetch; actual public timeout budget where applicable`，没有真实远端provider或新增外部资源。原反例文件复制保留后才允许最终artifact更新，不覆盖失败史。测试随后把terminal断言收紧为error/model_error，并增补writer释放后的原queryInvocationAccounting冷查同账；该新增精确断言在A交付前尚未动态通过。首次新增3项strict及增强后的strict均exit0，分别`/tmp/E-p25-failure-strict.log`、`/tmp/E-p25-failure-strict2.log`。

协调已明确交A的PublicModelOperation终态owner修复Canonical error事件归属，保持NDJSON事件/分类/迭代语义，不额外造throw/账/重试；C仅核字段。E只等A落盘后复验timeout新项及最终strict；按最新指令不重跑provider401和requestId，因此provider精确error终态不能借后续timeout绿项冒称已测。P25及阶段1继续open，阶段2–5暂停。

后续明确派工覆盖上段复验范围：A同修provider throw误分类，不能仅以!complete/streamClosed作用户取消证据；provider throw和timeout error event应为error/model_error，显式return/断连/实际owner取消保持aborted。A交付后E复验timeout及provider401两个受影响新项（含精确terminal和冷query），再跑最终定向strict；requestId不重跑。这是新增缺陷修后的精确行为验收，不是重复旧green。两份修前反例继续保留。

#### A 原owner修正后的最终独立增量结果

收到A交付后实读PublicModelOperation的streamFailed/streamThrew及terminal分支：只观察原Canonical error事件（含drain），不修改事件/NDJSON或凭空抛错；provider throw不再仅因未complete归用户取消。E未写该文件。随后准确只选`--test-name-pattern='P25 increment default root'`，最终 **2/2 pass、0fail/cancel/skip/todo，exit0**，1536ms，日志`/tmp/E-p25-failure-final.log`。provider401和实际80ms预算timeout两项均通过上表原audit/failed attempt/一次settlement/unknown usage及cost/同consumer/M13/lease0断言，且最终精确terminal为`error/model_error`。两项均新增并通过原writer释放后的冷storage restore+queryInvocationAccounting同原accounting，未手工写账。

最终涉及当前新增测试文件的strict **exit0**，`/tmp/E-p25-failure-strict-final.log`；命令与前节相同且显式Node22 PATH/隔离workdir。所有动态及strict exec均已收取退出。requestId仍只引用首轮6组合的1/1通过，不重复。原10项及相关11项回归没有重跑，因此不报告13项合跑全绿。两份修前反例不变，`provider-error.json`和`timeout.json`更新为修后实际工件。E本轮最终新增三项均已分别取得所需通过，但只证明默认root/fixture fetch/实际公开timeout预算；不宣称P25或阶段1整体通过，外部环境/真实provider等边界继续保留。

### 2026-10-20 阶段1继续收口与 P0-08 独立进程补证登记

收到“都停了，看看怎么继续推进”的明确收口派工。先get_goal实测仍blocked/updatedAt1792404123，工具没有恢复入口；不假complete/替换goal，直接执行本次具体授权。沿execution-discipline，仅指定worktree，dirty/历史失败保留，阶段2–5暂停。

原P0-08（phase-0-work-items.md:83–91）要求原owner查询、新requestId不新执行、unknown保持及EOF/ACK/TTL有界。既有真实TCP cold3项只证明同进程新storage恢复，未证明独立进程。协调已批准新增E专属`tests/agent/modules/E-phase1-process-owner-recovery.spec.ts`及`tests/agent/modules/fixtures/E-phase1-operation-owner-worker.ts`：第一个独立worker用原SessionAgentLoopOperationLedger/native JSONL写known/unknown/incomplete后正常关闭；第二个独立workerrestore同原件，连接全新TCP server及原Session/client，按原身份query，检查零execute/零start/零provider重发及原JSONL字节不变。保留两pid/正常退出/原entries和新binding证据，不标crash恢复，不造第二账或持久server协议。仅运行此新增入口及定向strict，不重跑旧TCP11项。

#### 独立进程原owner结果

新增专项首轮 **3/3 pass，0fail/cancel/skip/todo，exit0**，10326ms；日志`/tmp/E-process-owner-recovery.log`。每项先spawn原writer worker、等待exitCode0/signalCode=null，再spawn不同pid的successor；successor原native storage.restore后连接新localhost TCP server，每项两次新requestId/binding均保留原session/turn/run/operation。实际wire只有hello/capabilities各两次，execute=0、ledger.start=0、server factory=0、model prepare/stream=0；known逐次返回原result，unknown/incomplete精确AGENT_LOOP_RESULT_UNKNOWN且无turn_completed。两个worker原entries一致，关闭后原JSONL字节不变。工件`E-artifacts/process-owner-recovery/{terminal,result_unknown,incomplete}.json`保留两pid/退出码、原账、恢复query和方法序列。

新增测试及worker联合strict ES2022/NodeNext/noEmit **exit0**，`/tmp/E-process-owner-strict.log`。所有child exit监听在spawn后立即安装，定时兜底仅防fixture遗留；本次全部正常退出，无触发kill。新测试使用原ledger写入状态作为冻结输入，不伪装原provider实际发送或工具副作用；它补齐独立进程正常关闭后的owner恢复/新server不重执证据，不认证活跃writer崩溃、远端副作用恢复或跨服务器共享存储。后者需要原owner/backend确实提供可恢复事实，不能用本地cache、过期TTL或删writer锁推定。

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsx --test --test-reporter=spec tests/agent/modules/E-phase1-process-owner-recovery.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/agent/modules/E-phase1-process-owner-recovery.spec.ts tests/agent/modules/fixtures/E-phase1-operation-owner-worker.ts
```

#### 当前逐子义收口表（覆盖旧待办，保留历史）

原来源为phase-0-work-items.md各P0锚点及README明确裁决；下表只核销限定子义，不宣称整个包或阶段通过。既有green均按原记录引用，本轮只增加上节3项，没有把旧测试重新累计。

| 原子义/来源 | 当前交付与对应证据 | 仍适用的缺口/边界 |
| --- | --- | --- |
| 08 unknown到Host/SDK、原owner查询、新request不重执（P0-08/MP7/X12） | 原八unknown失败修后、真实TCP ledger11项及本轮独立worker3项：known回原fact、unknown/incomplete零execute。原sidecar client先recover再start/execute，原session ledger唯一权威 | 跨主机持久backend/真实崩溃后原副作用状态尚无配置与直接证据；这是原owner/backend恢复能力限制，不等待冻结peer即可完成其余子项 |
| 08 EOF/ACK/TTL/terminal释放（同P0-08，E03/07/18/23） | 原nonresume EOF取消drain、accepted写失败零factory、fixed TTL不被ACK续期、过期身份拒执行、capacity拒新和重复pull/close专项已交；新进程查询原账不倚赖server retention | 本地server cache只在该实例有效；不能把新server空cache当可重发依据。活跃崩溃/所有网络分区未认证，不造持久server ledger |
| 09 project查询/分页/gap（P0-09/E05/E06） | 原真实WS两个project同session/run结果隔离，cursor重读、缺页显式gap/result_unknown，SDK result保持project；原46项与后7项有重叠，按原批次登记 | 读路径不证明control scope；通用entity/trace查询属阶段后续P0-20/21，不开工 |
| 09 原业务终态/尾错（P0-09/E12） | 原projector resultType/errors→Registry→live/replay/SDK分类；max_turns按裁决failed，unknown不覆盖，确定结果不被尾错改写。E12独立编译54项/旧SDK选6项已交 | 冻结严格旧peer原件不可得，仅限制其兼容认证，不阻断当前新实现。旧SDK未消费新字段不能认证新分类 |
| 09/17 旧usage待办（P0-09/17） | availability已批准且四文件实现，新专项3/3；原collector映射8项及A-USAGE默认stdio→ModelRuntime parser→M13/settlement→summary/Web→冷storage专项1/1已交。同session known→zero→有token无cost保持原缺省/来源，session缺bucket不回project | 旧表“usage/modelUsage不一致待方案”已由后续交付取代。严格旧reader/远端provider成本仍单列，不将known subtotal0称unknown零费用 |
| 09 SDK control/project scope（P0-09原project参数保留/X15） | 原read问题已修；当前abort实际sessionKey+runId匹配，旧run不会取消新run。已按最新裁决完成条款/签名/consumer/准入核对，见下节 | 无明确允许同key多project live条款或abort新反例，作为边界未认证，非新增强制门禁；不等待公共签名、不改全局key |
| 10 MF01–11身份、版本、scope、依赖/owner/能力（P0-10/ME157–175） | 原host moduleAssembly与SDK private等价记录、版本/依赖/环/重复owner/必需能力创建前拒绝、实际模型三分支11项与reload3项已交；SDK独立构建/字段行为parity已交 | unversioned/空capabilities是明确未声明，不是版本或安全证明。领域声明的真实性由A/B/C/D原owner；不把Linux/cgroup或caller私有资源认证归E静态记录 |
| 10/12 初始化回滚及隐藏资源（P0-10/12、ME290–295/LU4） | 可追踪returned provider、已register资源逆序实际await，主错/cleanup错误保留，borrowed不误dispose；原同步/异步disposer/generation/lease gates已交 | factory内部返回前创建却throw而不给句柄，清理仍属创建方责任，不能因不可观察豁免或由E测试代认证；无具体反例不认定E泄漏，不自行加公共协议。准确条款见下节 |
| 11 generation/serial/shared bus/async/reentry（P0-11/LU1–5/EXT02/03/05） | 原AsyncHookRegistry旧handle隔离、FIFO非重入、serial取消/bail停止后续、接纳run排空、共享bus原composition释放。原生命周期/身份5项、真实TCP全event矩阵27项及session HTTP1项均已交 | B自然Loop触发的完整集合由B交付；E矩阵不代自然调用。遵守README原src-e-coverage-166裁决，不新加逐Hook durable schema/crash exactly-once或第二dedup账 |
| 12 close/rollback/完成屏障（P0-12/E04/11/14–17/24/26） | postturn隔离、session storage准入/reload/fork/delete/replacement、parent→child→grandchild实际release、shutdown旧generation、SDK迟到Hook/MCP初始化、原HTTP cleanup-yield drain均已有对应定向记录 | 每个确认分别证明：原writer/业务A、transport交付E、provider内部C/D。complete-only/custom非合作Promise只wait不能凭空强制关闭；不把迟写guard当实际网络drain |
| 12 dirty同key与upload（P0-12及D原反例） | E Factory先旧release再新prepare、Router closing writer屏障、Gateway主错+状态错聚合已修；D原入口`phase1-gateway-owner-repair-20261020/validation.json` dirty与upload最终各1/1、strict0，原native writer无foreign acquire，failure单次落盘 | 旧D失败工件保留；不再列当前未修复。D边为真实本地文件/Gateway/native JSONL，provider/Loop fixture，非Linux/真实模型认证 |
| 13/14 E交界active ask（原D牵头，不扩大E职责） | D.md993起及active-ask validation新增1/1/strict0：原Registry退休→显式Gateway abort→真实drain→旧lease释放→新代独立ask/一次文件效果；E接线无新反例 | 只补活跃ask实际组合；不声称reload自动abort、所有卸载入口或真实隔离均通过，不重跑原门禁 |
| 15 prepared/context/signal/deadline装配（P0-15/X04） | E materialize本地可选context、原dispatcher真实identity及deadline取消、hostModelBudgetPort在途cancel/drain、prepared generation/manifest handshake已交；原judge预算与TCP定向通过 | provider内部route/lease与budget算法归C；缺能力legacy明确拒绝新要求，不因固定mode存在推动态provider可支持 |
| 16 audit/stream寿命跨transport（P0-16/X05/X12） | 原dispatcher terminal/close、重复pull/cleanup error、HTTP真实断连、P25 unused/pending return/retire/dispose及本轮独立owner查询不重发均已有证据；sink/config来自捕获原runtime | 旧strict peer/远端backend没有原件不认证；不从trace反建settlement。不因剩余旧peer缺证停其他独立子项 |
| 17 usage协商/取消/cold原账（P0-17） | 原显式snapshot/delta双向能力、逐prepared选择/foreign拒绝、新connection能力丢失零stream；默认真实AgentLoop TCP新/旧/delta三项已交。原same事实A-USAGE及cancel-tool-drain JSONL保存/恢复门禁已交 | 旧“默认allowlist未启用”被默认Loop三项证据取代，仅适用明确双方支持集合；真实provider新验证由C统筹。未声明模式仍legacy，不把所有custom默认升级 |
| 18 summary/judge/title/suggestion（P0-18/UNI01/04/05） | E manual→CLI compaction原owner/cold账、judge session owner/CLI native M13/cold链，A title/suggestion原父plain port及cleanup，分别按原记录交；不再笼统称旁路未接 | 外部complete-only兼容不认证统一；A/B自然入口剩余交付按其writer核对，fixture不认证远端provider |
| 18 Memory正常包（同P0-18） | E同cell传递/缺身份零send；独立maintenance A准入+B heartbeat/dream透传+E controller lease/drain，消费B原编译包标准exports最终9/9/strict0，取代旧source-loader-only缺证 | shared checkout旧lib未写是本次禁止共享输出/部署边界，不再叫“包exports组合未做”；实际发包/部署未验收，custom maintenance及dream stage-close限制保留 |
| 18 P20 host tool auxiliary（同P0-18/C原P20） | 现有默认CLI/真实stdio AgentLoop自然main→tool auxiliary→main，原三独立invocation/same parent、consumer/原M13/冷账及cancel unknown最终1/1/strict0，E.md1502起 | fixture fetch，不认证真实远端provider或任意custom工具；不重复旧green |
| 18 P25 public host（同P0-18/C原P25） | E.md1591/1642起native admission/可信principal/catalog同代lease/惰性body，实际本地HTTP断连；10项分批、provider401/实际80ms timeout修正后2/2及requestId六组合已交 | 终态已通过不重跑。C本轮真实provider仅provider2/claude-sonnet-5，缺证才总send最多2，adapter归C/root归E，经协调交接；E未额外发provider调用，P25整体未关闭 |

#### SDK scope 与 custom factory 准确裁决材料

SDK来源：P0-09原“project参数保留”；旧E05（原issues.md100–106）指runs.result读丢project，当前已修，不直接等价abort缺陷。`packages/sdk/src/types.ts:1558` runs.abort(input:{sessionId;runId;reason?})、`client.ts:3729–3731`及Query.abort:1514没有projectKey；`gateway/protocol/types.ts:1478`/`InProcessGateway.ts:1981`同形，`server/GatewayWsConnection.ts:283–284`原样转发。InProcessGateway用activeTurnRunId/fence/sessionKey及runId防迟到，`SessionRouter.ts:86/92`live sessions/inFlightTurns均仅sessionKey；newSession生成key会编码project，caller自给sessionId未由此自动复合。准确冲突是durable run的project+session+run与live唯一sessionKey，而非已证实同时两个live owner。

已交协调的最小候选（未实施）：若确认project参数应约束control，可选projectKey沿SDK/Query/Port/wire转发，在已有live record.context校验匹配，错scope零取消；缺省保持legacy全局sessionKey，不先重构所有map。需要先锁定protocol schema/handler/Router/SDK整文件writer及scope语义，不能只SDK带字段却server忽略，也不凭fixture宣称新行为存在。此裁决只约束该control子项，不阻断本轮owner恢复/catch收口。

custom来源：ME157–175声明lifecycle/init rollback、ME290–295明确装配owner逆依赖撤销“已成功注册资源”，P0-10/12要求部分创建与未返回create资源清理。原`ProjectModelRuntimeBundle.stage:62–70`在factory返回数组后将returned providers置pendingProviders，validation/部分register失败均沿dispose:92–101逆序等待；原11项已有returned/registered主错+双cleanup、generation lease真实gate。借入modelFactory保持caller owner（:74–77及modelRecord）。当前同步factory内部先new后throw且不返回句柄，无onAcquire/rollback合同；E无法发现，也没有本次已确认生产反例。该部分保留caller私有资源未认证/需要其原合同证据，不扩公共transaction factory或第二资源树。manifest unversioned/empty capability仍明确不认证领域版本/安全能力。

#### 当前全量 E catch manifest

本轮按现有整文件writer重跑原枚举器（不是功能green重跑），`/tmp/E-catch-current.log`：**372生产文件、852 handlers、23 allSettled、unresolved=[]，exit0**。附录逐位置覆盖当前P25 Registry/惰性body新增catch；此前E.md1389人工差集及1628新增catch复核继续适用。本轮新增worker/test属于fixture不计生产catch，不漏算为生产新入口；A新PublicModelOperation等仍由A manifest负责，不跨组收进E表。

当前manifest包括src/adapters/cli/composition/extension/lifecycle/gateway/web/runtime、SDK、既有E transport/protocol及显式host llm/budget/compaction文件、已分配根运行脚本/exporter；`sessionOperationLedger.ts`明确A排除，测试/生成物/依赖排除。install.sh/install.ps1/生成launcher/export health模板沿1389非AST逐路径人工表，PowerShell本机无解析器及Windows动态证据不足保留；不能用AST的unresolved空认证其动态结果。静态覆盖和过去对应最小动态验证各自列明，不宣称全项目catch通过。

#### SDK control 最新裁决消费

协调已实读原P0-09/E05/SessionRouter/abortTurn并明确：材料不足证明新的abort跨project缺陷，不批准扩可选projectKey或重构live key。上表“SDK control待裁”及候选签名仅保留历史，当前不作为新增强制门禁；E05原runs.result读scope丢失按已有双project真实WS证据收口。

补核实际准入：SessionRouter.getOrCreateActive:134–147只按sessionKey取cached，只有工具过滤变化会dirty；mergeSessionContext:573–583的projectKey为`current.projectKey ?? next.projectKey`，已有project-a不会被后来的project-b覆盖，而最初缺project时可以补入。因此当前实现是一个live key/同一个Handle、保留首次非空project绑定，不能说已支持同key两个project live。原指定权威ME:69仅描述sessionKey/generation/providerId宿主绑定，SDK SOP:408/479要求显式abort及分类，SDK sessions-and-runs说明restart不恢复active promise；未找到承诺sessionKey“全局唯一”或“允许同key多project live”的明确条款。没有新增可证明的abort反例，不为推测扩API；该控制边仅记录未认证边界，不阻断本轮其他收口。未改schema/SDK/Router生产。

协调最新custom裁决亦已消费：returned/registered回滚与factory内部未交句柄资源分别登记；后者的创建方清理义务持续存在，不因装配器看不到而豁免。当前已核实现是同步调用者自供factory、native provider原registry、caller借入ModelRuntime三支；returned-provider rollback已获原定向证据，任意caller factory内部副作用/隐藏网络不在该证据中。无具体反例不判定E泄漏，不加transaction factory签名、不dispose borrowed，不让泛化custom不可证阻塞其他子义。

本轮最终检查：新增测试、worker及E.md的no-index whitespace检查无诊断（exit1仅表示新增diff）；三工件现场结构化解析确认每对pid不同、exitCode各0/signalCode各null、wire仅hello/capabilities、start/execution/model send各0。生产本轮无改动；仅新增E测试/worker/工件、更新本记录及原两个catch生成附录。所有动态、strict与generator exec均已收取退出。原goal仍blocked，未假complete/替换；无旧green重跑、真实provider额外发送、跨owner生产修改、shared dist/lib、commit/push/deploy或阶段2–5启动。

### 2026-10-20 15:33 E 增量交付：catch 归属与自然 Tool Hook 身份

来源为协调最新两条catch派工及明确最小接线授权；仅在指定worktree实施，保留原dirty。用户两个内部helper批准再次消费，原`src/composition/catchLogging.ts`、`packages/sdk/src/catch-logging.ts`沿用，未重建或扩后端。本轮沿execution-discipline，不重跑旧全event矩阵或operation恢复。

#### Catch 整文件归属修正

唯一writer仍为E枚举器及两个生成附录。`src/gateway/dialog/modelCatalog.ts`明确交A，`src/agent/modules/budget/hostModelBudgetPort.ts`明确交C，均从E文件/handler总量排除；原`sessionOperationLedger.ts`继续A排除。`src/agent/modules/llm/index.ts`由协调明确交C，不计E。上述交接表写入枚举器及生成Markdown，不能将“列出他组”当作E覆盖。

E整文件补入`src/agent/loop/AgentLoopInput.ts`、`src/agent/loop/AgentTurnCapabilities.ts`、`src/agent/loop/plugins/protocol.ts`、`src/agent/modules/lifecycle/hostLifecycleRuntime.ts`。逐体读取并AST枚举，四者各**0 handlers/0 allSettled**，无真实遗漏日志可补，不改其生产内容；无handler文件仍完整保存在JSON，不只列handler行。最终枚举exit0：**374生产文件、852 handlers、23 allSettled、unresolved=[]**；结构化检查确认四文件各存在且两重叠及C llm/index均不存在于E JSON。相对原372为加4减2；handler总量碰巧不变，不表示未排除。后述Hook接线未新增catch/rejection/allSettled，静态归属不等于全项目动态验收，非AST/Windows限制仍保留。

#### P0-11 自然 Tool Hook 最小接线

只读确认后，协调明确授权E唯一生产writer `src/agent/modules/transport/sidecarToolContext.ts`。D已发布`PilotDeckToolRuntimeContext.execution?: HookExecutionIdentity`，`ToolRuntime.dispatchLifecycle`按`context.execution`转发；E在现有`trustedExecution`核对host input的session/turn/run/operation成功后，使用原`copyHookExecutionIdentity`白名单复制host session/turn/run/operation及可选idempotencyKey，置入工具context。无host binding省略整个execution，旧caller继续工作；`remote`字段和tool arguments中的execution均不能补身份。未新造run/operation/request/message ID，未从wire envelope或业务payload冒充父身份。辅助模型`forExecution`原分支继续使用既有trustedExecution，身份接线不改变其行为。

新增E唯一测试`tests/agent/modules/E-phase1-natural-tool-hook.spec.ts`，参照并只读消费D自然门禁的ToolRuntime/Hook配置方式，不修改D文件。路径为原capability dispatcher→真实ToolRuntime.execute→LifecycleRuntime→HookRuntime.run及callback执行器：可信host、伪造remote context与tool input、缺binding旧caller三项，均真实执行一次工具、触发PreToolUse/PostToolUse；断言原父身份与冻结、wire/remote伪造不生效、无binding缺省、外部hookInput不注入execution。本测试是宿主同进程自然工具入口定向证据，非新的TCP/stdio全链路或全事件矩阵；failure/permission/nested完整自然集合继续消费D专属门禁，不重复跑旧矩阵。

首轮动态3/3通过；首轮strict exit2发现`AgentExecutionContext.runId`类型可选（TS2322），修正为在同一可信guard内读取已校验的host identity必需字段。最终动态**3/3通过、0 skip/todo、exit0**，最小strict **exit0**：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsx --test tests/agent/modules/E-phase1-natural-tool-hook.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/agent/modules/E-phase1-natural-tool-hook.spec.ts
```

#### P0-05 同 item receipt 原接口核查

原`HOST_TURN_MODULE_METHODS`仅persist_message/commit_compaction/drain_steer/drain_or_close_steer/persist_steer/persist_compaction，没有同itemId的只读receipt/status查询。`AgentLoopHost.steer`与`createHostTurnCallbacks`同样未公开query。现有`commitSteerMessage(itemId,message)`调用`persist_steer`并消费返回message/receipt，旧peer缺receipt时只提供`confirmation-only`，不可证明applied。dispatcher的persist_steer先执行`HostSteerCommit.persist`再读取`receipt(itemId)`；后者只读对象内Map，不是冷恢复查询。`TurnSteerDelivery`的commits/saved/projected/acknowledged也在对象内，原steer README明确仅本次宿主运行有效。

因此重发persist_steer不是同item冷只读查询；run/operation recover和query_invocation_accounting不能证明item claim→persist→applied。当前传输接口缺口已精确回报协调；A原inbox_mutation/committed receipt原生只读事实已在A.md1395及原冷证据测试交付，当前仅剩B消费与宿主恢复入口核对。E不增公共query/schema、不将ordinary AgentTurnInbox.restore的admitted/started替作steer applied、不自动replay unknown。本核查仅只读，无新功能修改或旧恢复测试重跑。

当前生产差量只有上述E sidecar工具context接线；另写E新测试、E.md、枚举器及生成附录。本批production/附录whitespace检查exit0，最终strict与动态进程均已退出。实际goal仍blocked(updatedAt1792404123)，不假resume/complete/recreate；本交付不关闭整个P0-05/P0-11或阶段1，无shared dist/lib、commit/push/deploy、真实provider发送或阶段2–5工作。

#### P0-05 最新协调裁决与 A 原生证据消费

本轮已实读A.md1395节及`tests/agent/session/A-phase1-cold-steer-evidence.spec.ts`原入口，A报告native四case **4/4/strict0**，E未重跑；正文旧等待措辞已同步纠正。原`${turnId}:steer:${itemId}`加完整session/turn/expectedEntries descriptor可通过原`queryCommitEntries`恢复同一saved receipt，零新增save；裸operationId、内容相同或receipt存在均不能推旧Context apply/ack。A原件确认保存与applied两个case在cold记录中仍不可区分。

协调明确本轮**不新增公共item query**，禁止用重发persist_steer代冷查询。原传输的item/message/receipt可承载live提交回复，但没有descriptor冷只读查询入口，不能据此认证cold applied；E不扩其公开签名、不增加持久schema。B负责核宿主restore与Context原重建是否已经包含message、复用原saved receipt且不重存/不产生二次效果，claim无saved保持unknown、cancel/discard沿原事实；只有B需要E装配并给精确入口时才实施相应E接线。无需再等待或催A重复同一材料，当前E这条边只记录能力边界，不阻断已交自然Hook与清单。

### P0-05 saved Steer 默认 sidecar 输入增量

来源为协调已裁决A同session restored entries+conversation组seed、B final Context present核验方案，以及A准确readonly类型交接。E唯一生产writer为`src/agent/loop/AgentLoopInput.ts`、`src/agent/modules/transport/agentLoopSidecarClient.ts`、`src/cli/pilotdeck-agent-loop-default-factory.ts`；不跨写A seed/TurnRunner或B Context，不新增持久schema/query/store。只读定位原链为turn输入→client executeRequest.payload→默认stdio NDJSON→默认factory createSidecarExecution→AgentLoop ContextStore，原messageEntries只有entryId/position，不能代receipt。

准确字段已通知A/B/协调：`AgentLoopInput.turn.savedSteer?: readonly AgentLoopSavedSteer[]`，`AgentLoopSavedSteer`从原AgentLoopInput导出，为`Readonly<{sessionId:string;sourceTurnId:string;itemId:string;message:CanonicalMessage;receipt:CommitReceipt}>`，复用原readonly receipt。client只在字段已提供时marshal；default factory对白名单同session字段、非空旧turn/item、canonical message形状、原confirmed entries receipt及entry标量做校验/复制，不从新turn补旧身份。最终entry/operation/item/message对应与唯一性由B原Context verifier负责，E不复制一份恢复事实或追加旧消息。

`contextOverride.messages`存在且恢复集合非空时，原messageEntries会被替换/省略，E在默认factory明确拒绝`INVALID_SAVED_STEER_INPUT`，发生在任何host metadata/prepare/stream之前；不按文本相等猜映射、不静默丢collection、不绕过override。字段undefined或[]仍保持原override兼容。错误经原传输后外层仍`AGENT_LOOP_RESULT_UNKNOWN`并保留inner INVALID信息；不擅改原unknown/终态分类。B最终Context verifier负责非override情况下缺mapping/候选冲突也在模型发送前拒绝。

新增E唯一`tests/agent/modules/E-phase1-saved-steer-transport.spec.ts`：default factory shape/receipt一项及7个真实默认stdio子进程case（saved、legacy、legacy override、empty override、saved override、wire丢mapping、wire篡改candidate），最新 **8/8、exit0、0skip/todo/cancel**。使用原resolveAgentLoopDeploymentProfile缺省stdio、原sidecar CLI、原默认factory及B真实Context verifier；未指定custom factory。success原host fixture模型prepare/stream各1，**只新assistant result保存1、旧item保存0**；三种冲突prepare/stream/保存均0，原错误分类保留。receipt保持原old-turn/item/receiptId，不造旧ack。wire wrapper仅注入受控反例/观察marshal，不替换sidecar执行器。

证据边界：当前saved payload人为构造，仅认证默认跨进程输入/最终Context门禁，不当作A真实native冷宿主恢复→新accepted input完整链，也不认证真实provider/Linux/崩溃或旧applied。A真实native seed整链由A提交后分别消费。首轮2/5的三失败为测试错误禁止了新assistant正常保存（不是生产重存旧item）；修正后5/5，再为B新落盘final verifier及legacy override新增三个case最终8/8，不掩盖首轮。首轮strict捕获E测试optional close及不可能system role比较，已修；下一轮只余A ColdSteerRecovery.ts:89 message-on-never与B loopContext.ts:50 positions隐式any，已交原owner，E不代改或弱化类型，最终联合strict待其落盘后收取。

本增量无新增生产catch/rejection/allSettled；重生成附录仍**374文件/852 handlers/23 allSettled/unresolved=[]、exit0**，scope whitespace检查exit0。没有重跑自然Hook/旧event矩阵/旧恢复门禁，无真实provider调用、shared dist/lib、commit/push/deploy。所有已跑动态进程均已收取，原goal仍blocked，P0-05及阶段1不以本项传输证据关闭。

#### 最终 strict 与真实 native 宿主恢复联合链

A/B分别修正自身ColdSteerRecovery union narrowing和loopContext positions类型后，E原8项测试入口最终联合strict **exit0**，未重跑该8项。上段最终strict待收取已由此取代。

按协调后续派工，先读A新增`A-phase1-cold-steer-seed.spec.ts`原nativeFixture与真实host第8项；A另有先行在途stdio测试已自行收取（normal通过、override分类断言失败，A修断言后未重跑），不将其计作E结果。E唯一新增`tests/agent/modules/E-phase1-native-saved-steer-stdio.spec.ts`，沿A原fixture行为真实写native JSONL：old turn/accepted input/insert/claim/带完整descriptor的原Steer commit及未完成assistant；正常关闭原storage，再新storage.restore。随后调用正式`createAgentSessionWithStorage`入口，注入原冷storage/restored entries，A同次events.read+conversation seed→原TurnRunner→原deployment缺省stdio子进程→默认factory→B final Context verifier→宿主fixture ModelInvoker。agentLoopFactory只被动捕获原runner.run输入、仍调用同一真实runner，不替代默认factory或手工制造saved collection。

最终该新入口 **1/1、exit0、0skip/todo/cancel**，独立strict **exit0**：A实际生成seed恰原sourceTurn=old/item/完整message/原receipt；模型prepare/stream各1，输入按`old request → native guidance → new accepted input`，旧unfinished assistant不复活。cold query前后原`old:steer:item`entries完全相同，旧保存记录仍1、inbox仍insert/claim两条（无新增ack或mailbox效果），new turn assistant_message恰1。真实native文件/close-reopen、正式公开host装配、默认stdio与B verifier已组合；模型端口仍fixture，无真实provider、非崩溃接管/旧applied认证。旧人工payload边界继续适用于前8项，但“不存在A native宿主→默认stdio组合证据”的缺口已由本项取代，不再当当前待做。

首轮本新测试因误用静态`RuntimeObservation.run`在启动子进程前失败（类型亦指出同项与events未注解）；修正正式入口与实例run后实际链成功，但测试末尾错误期待外层observation收到跨进程记录，产生断言失败。最终改为被动捕获原host runner输入与native query核原receipt；不将telemetry当恢复权威，原最终模型/持久断言保持。最终动态与strict进程全部已收取。没有重跑旧8项或A先行stdio验证，无shared dist/lib/commit/push/deploy。本批scoped whitespace仍exit0；整体P0-05及阶段1的合并裁决仍归协调，goal不假complete。

### 全仓 catch 合并差集：三个根运行/维护源与非 AST 路径表

来源为协调本轮限定差集，仅核`scripts/update.sh`、`docker-entrypoint.sh`、`scripts/session-sandbox-delegated.mjs`。继续execution-discipline，三生产/维护源均未改，不执行安装、更新、delegated cgroup配置、Docker或部署。D.md441已有前两条简述，本轮将其确认为E完整归属并写入可合并机器路径，而非继续仅靠他组文字列举。

| 路径 | 生产/维护属性及逐文件处理 | 本轮验证 |
| --- | --- | --- |
| scripts/update.sh | 生产更新包装源，set -euo pipefail，目录解析失败直接退出，exec原update-web.mjs并保留其stderr/退出码；无catch或等价失败吞错，无需新日志 | bash -n exit0；未执行更新 |
| docker-entrypoint.sh | Dockerfile:88/99直接COPY/ENTRYPOINT生产源。set -euo pipefail，mkdir/配置写入/rm/cd等失败沿原命令stderr退出，配置目录/缺SOP参数/不可写配置均显式stderr+exit1，末尾exec原supervisor；grep -q为有无modules的分支谓词，不把正常无匹配当吞异常catch。无被吞失败handler，无需新日志 | 单独bash -n exit0；未运行配置生成/容器/部署 |
| scripts/session-sandbox-delegated.mjs | Linux隔离验收维护执行源，默认child为session-sandbox-acceptance.mjs；不是生成物或测试fixture，纳入E。顶层readFile/mkdir/writeFile失败无catch直接reject退出；唯一spawn error callback在19行已有console.error原错并设exitCode2；exit callback保持子退出码/信号且stdio inherit，无吞错日志遗漏 | node --check exit0；未读取或写入实际cgroup、未spawn验收 |

枚举器新增delegated源及其唯一error callback静态记录（仅该文件的既有once('error')，不扩全仓callback扫描）。最终AST结果 **375文件、853 handler位置、23 allSettled、unresolved=[]、exit0**；853=此前852 catch/Promise拒绝位置+此1个已有诊断的error callback，不宣称新增修复853处。结构化检查确认该callback为唯一console.error、行19，顶层失败未伪造catch。本轮脚本语法通过不代Linux delegated或Docker动态验收。

新增生成合并表`docs/plan/phase-1/E-catch-manual-coverage.json`，沿已有1399人工表整理并补上述两shell，明确owner/scope/disposition/validation，共5个唯一路径：

```text
install.sh
install.ps1
products/pilotdeck-staffdeck-sop/scripts/export-composition.mjs
scripts/update.sh
docker-entrypoint.sh
```

installer内嵌/生成launcher按各源路径合并，不虚构独立仓库路径；export-composition仅其中healthcheck模板为人工补充，外层mjs仍AST覆盖，合并时按path去重但保留两种scope。standalone browser/FunASR及此前根mjs已在AST JSON，不重复列成非AST新范围。install.ps1只搬已有表说明，不重检/执行，其PowerShell/Windows环境限制保留。新表加原E AST路径并集为379唯一source路径（export源重叠一次）；无handler shell亦被显式覆盖，不用handler表缺行推未盘点。所有命令已退出，无旧功能测试重跑，无生产改动、shared dist/lib/commit/push/deploy，goal仍原blocked。

### 全仓 catch 限定分类：三个前端/profile 构建维护源

按协调新增三路径限定派工，只读完整源码及直接调用/导出来源；不重复前节三个脚本、不运行生成/构建/配置/部署。三者明确纳入E AST清单，不按日期或文件名误排为一次性实验；D.md441已有无handler观察，本轮补足E整文件机器归属。

| 精确路径 | 当前用途与可核来源 | 异常处理结论 |
| --- | --- | --- |
| scripts/generate-frontend-modules.mjs | package.json:36的generate:frontend正式命令；export-composition.mjs:7导入renderGeneratedEntrypoint。它是写生成产物的源码，不是ui/generated产物本身 | 0 handler/0 allSettled；模块选择验证直接throw，read/parse/mkdir/write失败沿await拒绝，CLI直接await main，无吞错或日志缺口 |
| scripts/frontend-profile.mjs | generate-frontend-modules.mjs:13及export-composition.mjs:8导入resolveFrontendProfile，解析显式/默认native profile | 0 handler/0 allSettled；冲突路径/文件不存在直接throw，existsSync false为明确存在性判断，无catch/fallback吞错 |
| products/pilotdeck-staffdeck-sop/profiles/render-limited-20260928.mjs | scripts/compose-limited-staffdeck-profile.mjs:4仍导入renderLimitedProfile；export-composition.mjs:279明确复制该源到导出产品。虽带日期仍是当前产品维护/配置构建源 | 0 handler/0 allSettled；缺输入/非法ID/origin/bundle直接throw，URL/realpath/stat/writeFileSync错误原样传播，CLI wx写失败不吞；不添加无意义catch |

仅更新E枚举器及生成附录/本记录，三生产源无修改。生成器本轮exit0：**378 AST文件、853 handler位置、23 allSettled、unresolved=[]**；新增三路径结构化检查各存在且handlers/settlements均空，非AST表保持原5路径，二者去重并集**382路径**。这只是源码范围/handler枚举更新，不把生成器运行当成业务构建验证；未运行三脚本main、旧动态测试、安装/构建/部署，无shared dist/lib/提交推送，goal仍原blocked。

### 日志范围单文件排除：vendor 一致性验证工具

按协调仅核`scripts/verify-staffdeck-business-ui-vendor.mjs`，全文件只读，未运行。准确排除为**维护验证工具**，不纳生产/构建执行源清单：第2行仅导入readFile/readdir；7–18行读取显式上游根与两侧package.json并比较包名/version；20–29行枚举上游src的TS/TSX/CSS并逐文件读取、严格比较vendor内容；32–35行不一致throw、成功仅stdout报告。没有文件写入/复制/生成/更新API、子进程或服务启动、生产构建调用。两处then(JSON.parse)只有成功转换，无拒绝吞错；读/解析失败直接reject。验证用途依源码行为确认，不只凭verify文件名。E AST及manual计数不变（378/853/23及去重382），不重扫其他matrix/mock/smoke/product工具，不执行脚本或构建部署。
