# B 全模块协议审查

基线：`c2ce6d275164bc1224d0b53df6acb64ddaf0f1c3`，2026-10-22，工作树`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。实际get_goal=null后创建本轮无预算有界审查目标。生产/旧测试只读，不自动修复，不commit/provider/install/shared输出，不改原dirty lock。本组唯一repo写集为本文件；外部最小反例和日志位于`/Users/a1/.codex/artifacts/pilotdeck-module-protocol-audit-20261022/B`。

## 边界登记

原46清单溯源已由C完成：当前checkout及可见git历史未找到可追溯canonical 46 ID清单，见`docs/plan/module-protocol-audit/C.md`“结论先行”与“实际身份映射”。不以以下分域数量替代原数。按真实Port/装配审查：AgentLoop及插件unit、ContextRuntime/ContextStore/CommitReceipt、TurnRunner及HostTurnUnitRuntime、SubagentProvider/委派管理、BackgroundTaskPort/Runtime、GoalPort/NativeGoalRuntime、PlanTodoPort/NativePlanTodoRuntime、WorkflowControl/Run、SOP v2/v3/v4 Runtime及Host、CronControlPort/Manager/Runtime、AlwaysOnControlPort/Manager/Runtime、LifecycleRuntime/Dispatcher。Session/Transcript持久层归A、model/router/budget归C、工具/安全归D、composition/transport/query sink公共实现归E；B跟踪这些边的自身调用与producer，具体共享symbol直接交接。

逐条矩阵维度：I入口/身份/scope；M manifest及版本/依赖/激活；S状态唯一owner/本地状态；R操作/收据/unknown/幂等；L取消/排空/释放/替换；E实体producer→共享sink→公开query；T类型/错误/兼容/恢复；V当前证据。判定仅符合、不符合、缺证、不适用，N/A需具体依据。未接入共享观测不能以领域日志/历史green代PASS。

## 结论与计数口径

B域不能判定“全部遵守所有协议”。确认9项本组问题（下列B-MPA-*），另引用E的完整装配记录缺口`E-MPA-MANIFEST-01`和共享查询覆盖缺口`E-MPA-ENTITY-01`，不重复计数。领域owner总体可定位，但owner可定位不等于所有调用都兑现并发、取消、持久确认和全生命周期追踪。

以下是实际公开Port/owner的审查单元，不是原46模块的新计数。C已确认本组实际Port域映射，但原46历史身份缺证，不能回填未经证实的ID；未以12个分域、下表行数、七槽或unit数替代原46。所有行的条款审查已完成并给出有限判定。跨组实际装配身份统一引用C.md：A transcript=M04、metadata=M18；E entity store=M19、Gateway=M21.b/M21.c、SDK=M21.c；C model/provider=M12。这些局部真实ID也不能组成或替代原46清单。

## 合同与适用范围

权威条款：`docs/architecture/module-entity-contract.zh.md:44`模块以真实Port/装配识别；`:118–141`复用/唯一写点/共享追踪/生产接线；`:159–174`manifest或等价记录及实例前验证；`:180–194`command/query/event/observation；`:198–211`替换与drain；`:292–333`逻辑operation、取消不等于确认、部分事实、unknown及重试；`:340`起持久恢复；`:475–492`子执行；`:594–598`观察失败隔离和重复dispose共享排空。

`agent-runtime-contract.zh.md:19–40,92–105,158–181`约束工作Context、历史、请求候选及收据三种权威；`lifecycle-units.zh.md:11–75,154–198`仅证明现行进程内Loop/Host units，不自动成为全模块wire或持久查询。`extension-session-contract.zh.md:3–13,57`起明确目标合同与已实现区别，STATE/SESSION不允许将snapshot字段当完整恢复证明。`docs/pilotdeck-module-communication-sop.zh.md`的API2、原operation身份、协商观测/收据和unknown保持适用；未要求每个进程内Port都自行实现另一套wire。

完整manifest、领域实体接入属于本轮明确审查对象。目标合同尚未实现应判不符合目标/缺证，不能宣称现行wire schema验证已覆盖目标。F1累计树预算用户不做；Windows、旧sidecar兼容暂缓，均不计符合。内存策略capture是现行`ContextRuntime`建议性hook，不能擅自升级为必需持久事务；增强策略的完整后台生命周期仍缺证。

## 实际模块、装配与唯一owner

下表“待C”为初始边界登记时的历史标记，现统一更新为“C已核实际边界，canonical ID缺证”；不再表示等待C继续搜索或补凑ID。B各行的symbol/owner映射保留，C.md提供跨组归并依据。

| 审查单元/原46映射 | 实际入口与scope | 状态owner与跨模块边 |
| --- | --- | --- |
| AgentLoop及Loop units；待C | `src/agent/loop/AgentLoop.ts:115`，turn/run；`src/agent/modules/transport/AgentLoopDeploymentProfile.ts:83`外部工厂 | Loop编排，ContextStore拥有工作消息，Host拥有历史；插件只产阶段effects，API2/受限内部unit，不交出Session |
| LoopPluginRuntime；AgentLoop子边界待C | `src/agent/loop/plugins/LoopPluginRuntime.ts:58,146`，固定turn绑定 | 注册排序/私有快照及阶段执行；已有snapshot版本不等于通用迁移/fork恢复；extension注册生命周期归E |
| ContextStore/CommitReceipt；待C | `src/agent/runtime/context/ContextStore.ts:55,97`，contextId+revision；`CommitReceipt.ts:146` | Store唯一应用revision；Transcript是持久owner，commit按operation绑定；回执为事实，不是另一个公共状态库 |
| ContextRuntime策略；待C | `src/context/protocol/types.ts:165`、`DefaultContextRuntime.ts:174`，session/request | prepare、压缩、memory/instructions提供候选；不直接接管ContextStore。memory backend归其provider，capture错误按现行接口隔离 |
| TurnRunner/HostTurnUnitRuntime；待C | `src/agent/turn/TurnRunner.ts:189`、`HostTurnUnitRuntime.ts:34`，session/turn | Host输入/最终提交/metadata/settlement窄closure；保存委托A writer。Loop返回、host保存、Gateway drained三个边界分开 |
| SubagentProvider/Registry；待C | `src/agent/sub/SubagentProviderRegistry.ts:164,226`，provider generation+单次handle | registry管理注册代次及租约，provider执行，handle释放；替换影响新scope，旧租约保原代次；A2A适配归E |
| Continuation/OneShot/BackgroundSubagent；待C | `SubagentContinuationManager.ts:354,423`、`OneShotSubagentPort.ts`、`BackgroundSubagentRuntime.ts:47` | 子Host拥有子历史，父只保存接收摘要/引用；Continuation管理父子ownership、启动去重、冷恢复；background entries为进程内任务状态 |
| BackgroundTaskPort；待C | `src/task/runtime/BackgroundTaskRuntime.ts:240`，执行world/session/task | Runtime管理shell任务/输出/快照，shell provider归D；执行world通过BackgroundTaskPort注入，不另建进程执行中心 |
| GoalPort；待C | `src/cli/SessionGoalBundle.ts:20` → `NativeGoalRuntime.ts`，session | 唯一shared transcript事件+GoalProjection；mutationTail串行、expectedRevision冲突；没有私有第二历史仓 |
| PlanTodoPort；待C | `src/cli/SessionPlanTodoBundle.ts:36` → `NativePlanTodoRuntime.ts:43`，session | todos/plan投影来自shared transcript；plan file另由PlanStorage拥有，不把文件和事件两种不同事实说成双owner；merge有竞态 |
| WorkflowControl/Run；待C | `src/workflow/runtime/WorkflowComposition.ts`、`WorkflowRun.ts:77,93`，ownerId/runId | Run管理图/步骤/取消，adapter管理单步执行，EventStore拥有Workflow领域事件；独立事件存储不自动构成第二Transcript。未定位主Gateway生产装配，替换能力限导出组合入口 |
| SOP v2/v3/v4；待C | `src/sop/staffdeck/SopAgentLoop.ts`、`PortableSopRuntimeClient.ts:10`、`src/sop/execution/SopExecutionHost.ts`、`packages/sop-runtime/.../execution_v4.py` | Runtime拥有run/call/lease/wait及业务幂等；Host执行领到的call；NodeSession/Transcript由A；v3 protocolVersion/expectedRevision/requestId严格核对，v4结果提交保持unknown |
| CronControlPort；待C | `src/cron/runtime/CronRuntime.ts:198`、`CronFire.ts:50`，project/task/run | TaskStore拥有task revision与run终态；Scheduler只触发；Gateway拥有turn执行，channel只投递；失败事实当前存在误分类及丢失 |
| AlwaysOnControlPort；待C | `src/always-on/runtime/AlwaysOnRuntime.ts:245,297`、`DiscoveryFire.ts:1066`，project/work-cycle/run/phase | State/Plan/Cycle/Report stores分别拥有对应事实，Gateway拥有各phase turn，workspace provider拥有隔离目录；多类store非同一字段双写，但终态分类和观察异常存在缺口 |
| LifecycleRuntime/Dispatcher；待C | `src/lifecycle/runtime/LifecycleRuntime.ts:13,40`；Dispatcher仅re-export，非另一个执行模块 | copyHookExecutionIdentity后传signal给唯一HookRuntime；只投影effects为候选messages；底层HookRuntime/AsyncHookRegistry由E审查，Null为显式空实现 |

## 逐条矩阵

I=身份/入口/scope，M=manifest/版本/依赖/激活，S=唯一状态写点/只读query，R=逻辑操作/收据/unknown/重试，L=取消/drain/dispose/替换，E=producer→共享sink→公开query，T=类型/错误/兼容/恢复，V=证据充分性。符合仅限单元格列出的范围，不等于整行PASS。M0/E0等代号在下文给出证据；不适用均说明原因。

| 实际审查单元 | I | M | S | R | L | E | T | V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| AgentLoop | 符合：turn/run及capability-only Host | 缺证M0：deployment记录非所有内部Port | 符合：Store/Host分工 | 符合：固定提交按收据，unknown不补终态；跨进程完整链缺证 | 符合：run finally回收插件/收据链；旧端兼容缺证 | 不符合E0：unit/commit接入，Context无领域实体 | 符合：API2；旧sidecar暂缓 | 缺证：当前静态+既有分层证据，未做全provider |
| LoopPluginRuntime | 符合：固定input/turn，拒并发dispatch | 缺证M0：unit descriptor不等于全manifest | 符合：freeze副本、限定effects/Context revision | 符合：内部durable callback await；外部迟到候选不应用 | 缺证：bounded generator return有drained诊断，未据此推定所有外部资源排空 | 符合：unit invocation有限接入；完整插件状态轨迹缺证 | 符合：API2/versioned snapshot；迁移/fork完整恢复缺证 | 缺证：无本轮独立恢复/实际外部插件卸载反例 |
| ContextStore/CommitReceipt | 符合：contextId/messageId/revision/operation | 缺证M0 | 符合：clone+freeze、CAS/reserve、单次operation应用 | 符合：receipt绑定entry/sequence，不以observation确提交 | 不适用：纯内存Store无独立后台资源；在途save排空归Host | 不符合B-MPA-ENTITY-01；commit子类接入符合 | 符合：配对验证/来源映射；任意历史完整重建缺证 | 符合：本轮原Store→sink最小反例；不是query业务PASS |
| ContextRuntime策略 | 符合：候选/工作Context边界 | 缺证M0 | 符合：准备候选不成为消息owner | 符合：capture为建议，异常隔离；retrieve来源完整性缺证 | 缺证：DefaultContextRuntime:503只释放promptCache，完整memory后台排空无公共Port证明 | 缺证E0：策略/memory entity未连通 | 符合：现行capture约定；目标memory生命周期缺证 | 缺证：未provider/memory服务验证 |
| TurnRunner/Host units | 符合：窄capabilities/turn单位 | 缺证M0；unit排序/重复ID检测符合 | 符合：保存统一委托writer，finalization Promise once | 符合：unknown不写确定turn_result；提交失败不再次save | 符合：Host finalize/settle finally，dispose缓存并尝试各owner；依赖Session在先drain | 符合：unit/commit有限共享接入；非所有领域事实 | 符合：Host结果与Loop结果区分；main恢复缺口归A | 缺证：未把历史3案扩大为全部恢复 |
| SubagentProvider/Registry | 符合：注册名/generation/lease | 缺证M0；capability缺失拒绝符合 | 符合：registry/handle资源责任可定位 | 符合：原lease不换provider；全远程unknown由E相邻审核 | 符合：stop admission+租约drain+cached dispose+聚合错误 | 缺证E0：自身provider generation事件非全共享entity源 | 符合：continuation能力显式检测；外部所有provider一致性缺证 | 缺证：静态闭合不代表所有实现可互换 |
| Continuation/OneShot/BackgroundSubagent | 符合：parent/child身份、真实父handle绑定 | 缺证M0 | 不符合：background公开返回entry.task可变引用；父子历史owner分工符合 | 缺证：Continuation去重/unknown account实现可定位；所有cold恢复未复验 | 不符合B-MPA-SUBAGENT-01；Continuation cached disposal/descendants drain符合 | 缺证E0：子session entry不等于委派实体轨迹 | 缺证：本地/远端/冷恢复全组合；SDK stopAndWait边界已核 | 符合：stop gate缺陷已复现；全组合缺证 |
| BackgroundTaskPort | 符合：session/access/task绑定 | 缺证M0；world Port注入符合 | 不符合：get/list返回entry.task可变别名（:157–176），影响唯一写入口；未新增独立finding计数 | 符合：persist admission后spawn、恢复unknown拒重放；可选持久能力有限 | 符合：Unix start计数/draining/cached dispose等待done；Windows暂缓 | 缺证E0：领域snapshot/output没有task实体共享源 | 符合：snapshot恢复unknown；Windows/所有shell实现缺证 | 缺证：静态；D负责shell/world最小验证，未重跑 |
| GoalPort | 符合：forSession fence | 缺证M0 | 符合：shared projection+mutationTail | 缺证：revision CAS符合，无独立operation/receipt查询合同 | 不适用：无自有后台资源；Session bundle/存储owner释放 | 不符合E0：可查session.entry，缺goal独立实体源 | 符合：GoalProjection v1严格校验；F1用户排除 | 缺证：旧单元来源可定位，未据此称全协议符合 |
| PlanTodoPort | 符合：session fence | 缺证M0 | 不符合B-MPA-PLANTODO-01：async merge丢更新 | 缺证：turnId非幂等operation，重复命令语义未完整声明 | 不适用：无自有后台资源，归Session storage | 不符合E0：事件有历史，缺plan/todo实体查询 | 符合：Projection v1/恢复校验；异步并发不符合 | 符合：原投影/事件+async writer gate反例 |
| WorkflowControl/Run | 符合：owner/run/immutable definition | 缺证M0：export composition不代表主生产选型 | 符合：Run状态/EventStore/adapter分工 | 不符合B-MPA-WORKFLOW-01：cancel丢已确认事实 | 不符合B-MPA-WORKFLOW-02：重复dispose提前成功 | 缺证E0：领域eventStore不是shared entity source | 符合：restore中断step→unknown、不重放；cancel结果传播不符合 | 符合：2个原Run gate反例；生产接线缺证 |
| SOP v2/v3/v4 | 符合：scope/session/run/call/attempt/lease | 缺证M0：v3/v4版本不是全manifest | 符合：Runtime主权，Host/NodeSession分工；A main resume缺口另记 | 符合：原operation/request重放、v4 unknown禁retry、late lease核对 | 符合：本次基线已修cancel drain，Host/外层cached dispose；全外部服务缺证 | 缺证E0：Runtime事件/Node transcript未成为sop实体共享查询 | 符合：严格v3 response ID、v4结果验证；v2旧sidecar暂缓 | 符合：复用c2ce6d275修复证据；全实体链仍缺证 |
| CronControlPort | 符合：project/task revision/run | 缺证M0；schedule版本单独存在 | 符合：任务CAS与store单owner | 不符合B-MPA-CRON-01/02/03 | 缺证：stop abort+close Session，Scheduler不持有fire drain Promise；不能据void fire称排空 | 缺证E0：run/task领域日志未接入查询 | 不符合：unknown枚举缺失；重启interrupted→failed同风险 | 符合：原TaskStore+本地Gateway 5案反例；无provider |
| AlwaysOnControlPort | 符合：project/workcycle/phase session | 缺证M0；store schema不是模块版本 | 符合：store字段owner区分，候选workspace复用 | 不符合：pickFirstError仅error，result_unknown→failed，见下述静态延伸 | 符合：stop守卫+activeControlRuns+Scheduler等待；observer中断不符合 | 缺证E0：eventStore/telemetry未接入shared entity | 不符合B-MPA-ALWAYSON-01；失败终态判定也缺证 | 符合：内部消费者原方法observer反例；整phase外部效果未验证 |
| LifecycleRuntime/Dispatcher | 符合：Hook wrapper identity/signal，Dispatcher无独立执行 | 缺证M0 | 符合：仅effects→候选，Hook执行状态不复制 | 符合：原错误传递；异步响应claim/consume详见E | 缺证：wrapper delegate，底层完整drain由E结论约束 | 缺证E0：Hook events与unit不是同一实体全链 | 符合：Null显式；不得用wrapper推定所有Hook实现 | 缺证：静态交接E，未重复底层测试 |

M0：外部AgentLoop deployment有真实`validateModuleAssembly`调用及完整单条记录（`src/agent/modules/transport/AgentLoopDeploymentProfile.ts:87,115`）。它描述process级factory的create、sidecar-only和可选observer，不声明所有context/goal/task等领域依赖。`SessionGoalBundle.ts:22`、`SessionPlanTodoBundle.ts:42`直接创建领域实现；其他本表领域同样未见等价完整记录先验证再factory。E确认主Gateway仅3条assembly records。统一缺口归`E-MPA-MANIFEST-01`，不是要求新增平行registry。

E0：`createLocalGateway.ts:1243–1248`与`ProjectRuntimeRegistry.ts:335–338`向同一sink汇聚，公开resolver `createLocalGateway.ts:1252–1276`仅session-transcript、runtime-live、model-stats源。`src/session/events/SessionEntitySource.ts:23,79`只投影session.entry/session.turn；因此Goal/PlanTodo/SOP原事件可作为session.entry查询，但没有独立领域实体、关联完整生命周期和其覆盖声明。`EntityTracking.ts:171`的live源仅列7类。现有Loop/Host unit、CommitReceipt确实产entityChange，不能笼统说B域“零接入”；也不能由这两个实体类推导Context/Goal/Task/SOP等全接入。共享开放查询覆盖归`E-MPA-ENTITY-01`，B的Context producer问题保以下子ID。

## 确认问题

以下P1/P2按实际影响排序，唯一修复owner均B（共享查询/assembly归E已单独锁ID）。所有新反例均在外部稳定目录执行，不修改生产或既有测试。反例断言“缺陷发生”，其绿色不是业务验收通过。

### B-MPA-WORKFLOW-01 / P1：取消后丢弃adapter已确认的步骤事实

位置`src/workflow/runtime/WorkflowRun.ts:225–246`。adapter返回之后先处理deadline/cancel并settle，再有机会处理completed/unknown。原Run+原内存EventStore，adapter进gate→cancel→release后计数效果1并返回completed；run最终cancelled、step仍running，日志只有step_started/run_cancelled，没有step_completed和output。取消不是抹掉已发生子效果的依据；同分支也静态遮蔽adapter明确unknown。当前反例不声称提前drain：代码确实等待adapter，但漏记已确认事实。违反部分成功和取消后原operation核对条款；影响导出Workflow组合使用者，主Gateway生产接线尚缺证。最小验收应保原step结果，再决定停止后继；unknown不降cancelled。

### B-MPA-CRON-01 / P1：无终态或失败终态都被当completed

位置`src/cron/runtime/CronFire.ts:62,97–142`。初值completed，只识别error事件，完全不处理turn_completed。`src/gateway/protocol/types.ts:785`有finishReason/resultType；真实`GatewayAgentEventProjector.ts:574–577`直接映射Host结果。原CronFire+原文件TaskStore，本地Gateway仅turn_started即结束，或发`turn_completed resultType:error,finishReason:model_error`，两案都deliver completed、写completed终态并删once任务。不是仅凭截断fixture猜测，明确失败终态也可复现。违反原终态/结果传播及无法确认保unknown。最小验收覆盖success/error/aborted/max_turns、旧端缺resultType、无终态，并且不能把stream结束等同成功。

### B-MPA-CRON-02 / P1：未知副作用被改写为failed

位置`src/cron/runtime/CronFire.ts:139–150`、`src/cron/protocol/types.ts:65`。原Gateway `InProcessGateway.ts:1726`可发code=result_unknown；当前error分支保code但将outcome设failed，抛异常分支还用cron_run_failed抹掉结构code。两个反例均先effects1，再yield未知error或throw结构RESULT_UNKNOWN，最后持久failed/投递failed/删once。未知不是确定失败；原run/operation核对依据不能被普通失败和下一周期覆盖。`CronRuntime.ts:504–535`重启恢复也把未有terminal的running run记failed，该静态路径是同一分类问题的延伸，未单独重启复现。最小验收要求未知分类/原身份保留、禁止以failed策略盲重放，不另建ledger。

### B-MPA-CRON-03 / P1：终态持久化失败后仍投递成功并删除任务

位置`src/cron/runtime/CronFire.ts:162–191,232–245`。appendRun异常只记日志，继续deliverResult与updateTaskAfterRun。原TaskStore仅注入appendRun失败，本地Gateway真实success终态；effects1、delivered completed、terminalRecords0、remainingTasks0。run store参与`recoverInterruptedRuns`恢复，不是可丢遥测。once记录已删除后无法从Cron权威任务/终态完整核对，属于必需持久失败未阻止依赖动作。最小验收为落盘失败不释放原恢复依据、不虚报成功，后续恢复核对原run而非自动执行第二次。

### B-MPA-WORKFLOW-02 / P2：重复dispose不共享原排空

位置`src/workflow/runtime/WorkflowRun.ts:171–179`。首个dispose先置disposed再等execution，第二次见布尔直接return。原adapter gate保持运行，firstDone=false时第二次await dispose已resolve。违反重复调用共享drain结果；也会隐藏首轮cleanup失败。最小验收并发dispose都等同一排空/失败结果；不要求async函数返回对象引用相同。

### B-MPA-SUBAGENT-01 / P2：stop提前发布cancelled/endedAt

位置`src/agent/sub/BackgroundSubagentRuntime.ts:112–126`。stop在abort前写终态；已运行且暂不响应abort的原任务gate，stop后effects0但status cancelled+endedAt，释放后effects1仍cancelled。get/list会在原执行未结束时宣称终态，SDK后台active过滤`:2030–2034`也会提前移除。实际SDK stop调用`:2010`使用stopAndWait并等待done，这限制了影响，不能宣称SDK stop响应必然提前。最小验收应区分请求取消与最终事实，done后由原执行owner结算；已发生效果/unknown不可被取消抹去。

### B-MPA-PLANTODO-01 / P2：异步提交期间并发merge丢已确认更新

位置`src/plan-todo/runtime/NativePlanTodoRuntime.ts:85–93`。先从旧projection合并完整数组，再await writer；没有Goal的mutationTail/CAS。原InMemory事件/投影+writer入口异步gate（模拟合法异步Transcript），并发merge a/b，两个调用分别ack [a]/[b]，原事件按序保存后最终只[b]。writer串行写只能序列化保存，不能修正领域在保存前读到的旧快照。公开Port允许Promise，缺少禁止并发的合同；普通单turn工具通常串行是影响限制，不消除此竞态。最小验收领域读改写串行或冲突检测，原事件仍归原writer。

### B-MPA-ALWAYSON-01 / P2：观察回调异常中断业务消费

位置`src/always-on/runtime/DiscoveryFire.ts:1092`。onTurnEvent直接调用；与Cron `forwardTurnEvent`隔离策略不同。原DiscoveryFire内部drainTurn，本地Gateway原异步迭代器在turn_started后尚有明确success终态，回调throw使消费者reject、iterator finally关闭，consumed1，终态未读。此反例调用内部生产消费者定位责任，不声称已跑完整workspace/apply效果；`AlwaysOnRuntime.ts:263`真实传入同callback。观察故障不能决定业务结果或吞掉原终态。最小验收throwing observer不改变事件消费和owner结果，按共同观测机制报告gap。

Always-on相邻静态缺口：`DiscoveryFire.ts:1169–1175`pickFirstError仅识别error；`:441–455`将任何error（含result_unknown）落为failed；无error但failed turn_completed或截断流会沿execution_completed路径。这与Cron结果分类问题同类，但整phase未独立复现，因此矩阵判不符合/缺证并交修复阶段先补原phase最小验证，不冒充第10项确认反例。

### B-MPA-ENTITY-01 / P2：Context变更没有领域entityChange

位置`src/agent/runtime/context/ContextStore.ts:74,136`。context.initialized与operation.applied带snapshot/receipt，却没有`data.entityChange`；共享`EntityTracking.ts:104`直接忽略。原ContextStore→原RuntimeObservation→原RuntimeEntityStore，本地append确认mutation记录存在，但context实体records0、process_local/reasons[]。这个反例证明producer格式不被接收，不声称该raw store结果就是公开query结果；公开query硬编码来源的问题由E-MPA-ENTITY-01独立复现。Context有唯一owner/私有receipt不等于跨模块实体全生命周期可查。最小验收保原Store owner、在既有观测链描述稳定context/message及变更关联，公开query按E共同source机制接入，不另建私有tracker/ledger。

## 证据、复用与限制

本轮脚本`/Users/a1/.codex/artifacts/pilotdeck-module-protocol-audit-20261022/B/probes.mts`；最终日志`probes-final-corrected.log`，实际exit0，11tests/11pass/0fail/0skip，全部为缺陷行为复现。对应：Workflow2、background subagent1、Cron5、PlanTodo1、Context entity1、AlwaysOn observer1。执行命令：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test --test-timeout=15000 /Users/a1/.codex/artifacts/pilotdeck-module-protocol-audit-20261022/B/probes.mts
```

保留`probes-first.log`（最初7案）和`probes-final.log`（10案）；后者failed-terminal fixture的resultType误写failed，纠正为真实类型error后最终11案仍复现。早日志不作为该终态类型证据。Cron临时目录首次写入产生原store原子write ENOENT fallback诊断，后续task/terminal实际读取断言有效；唯一人为持久失败是persist-failed案appendRun注入。临时文件均外部/tmp，不调用provider、不启动共享服务、不安装依赖。

旧SOP证据不重跑：`git log -1`确认六个本组源文件最后变更为当前基线c2ce6d275，已读`docs/plan/standalone-integration/protocol-remediation/B.md`的源码边界/命令/失败更正。复用其B专项+Host+TurnRunner17/17、Python13/13、嵌套1/1、v3实际HTTP1/1及C更正后独立9/9有限证据；日志位于`/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/`，不是本轮重新执行。原C首报9/9已撤回，错误python路径首失败保留，不借旧green证明本轮manifest/entity。

A交接的main session残余恢复问题仍用原`A-INT-RECOVERY-01`：`resumeAgentSession.ts:75–83`仅requireExisting触发未决分类，默认resume可能对旧unknown新开turn；A原生产入口反例`/Users/a1/.codex/artifacts/pilotdeck-module-protocol-audit-20261022/A/recovery-and-query.mts`归A记录/修复，B未重复跑。SopNodeSessions的严格requireExisting修复仍有效，不将其回退成同一缺陷。

本轮不运行无关全套、不把tsc/目录inventory当覆盖证明。无真实provider、Windows、Linux/nsjail、完整外部memory/Runtime服务、旧sidecar或生产部署验收。目标manifest/entity覆盖明确未通过；只读query代码未见在本组领域执行修复写入。BackgroundTask/Subagent可变别名、Loop snapshot恢复及Cron stop排空列为相应矩阵缺口，未用未执行的探针凑确认数量。

状态：本组实际边界与全部矩阵轴审查完成、9项确认缺陷和公共缺口已交协调/C/E；C已完成实际Port映射与原46来源缺证结论，本组不重复溯源、不凑数。仅本报告及外部反例新增，生产/旧测试未改，原dirty lock保留。后续修复遵循README睡前追加授权，由协调归并去重锁问题/唯一writer/最小验收后新建修复goal；本审查不自行抢写生产或公共入口。
