# B 协议修复

## 当前结论

B 生产写集已冻结；原8项行为问题、3项先复现的相邻疑点及共享 ENTITY/MANIFEST 的本域 producer/装配已实施，原反例和最小受影响回归通过。**C 已独立复签 B 有界关闭，未发现具体生产 finding；E 已回交最终隔离候选构建与组合验收。B 本轮有界任务完成，不记全局 PASS。**历史审计 `docs/plan/module-protocol-audit/B.md` 保持不变。实际边界以该审计的 Port 矩阵为准，未找到 canonical 46 不凑数。

基线 `c2ce6d275164bc1224d0b53df6acb64ddaf0f1c3`，工作树 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。保留其他组及原 dirty `pnpm-lock.yaml`；本组未调用 provider，未安装环境、写 shared dist/node_modules、commit/push/deploy。外部日志根目录 `/Users/a1/.codex/artifacts/pilotdeck-module-protocol-remediation-20261022/B`。

## 行为关闭表

| 问题/相邻疑点 | 原 owner 的修复与原反例修后条件 | 证据与边界 |
| --- | --- | --- |
| B-MPA-WORKFLOW-01 | adapter 返回后先保存已确认 step completed/unknown，再处理取消，不启动后继；结构化 unknown 异常保 unknown | `module-protocol-B.spec.ts` 原 adapter gate；未声明主 Gateway 已选用 Workflow |
| B-MPA-WORKFLOW-02 | 原 `disposePromise` 缓存一次排空，所有调用者等待原 execution | 同文件并发 dispose gate |
| B-MPA-SUBAGENT-01 | stop 只请求 abort；原回调结束才结算，已完成效果保 completed，取消失败保 unknown；start/get/list 返回快照 | 同文件原 running gate 与 alias；无远程 provider 验收 |
| B-MPA-PLANTODO-01 | 原 `mutationTail` 包住读投影、merge、异步 durable write，避免旧快照覆盖 | 同文件原异步 writer gate；未新增幂等 ledger |
| B-MPA-CRON-01 | 共同 `classifyGatewayTurn` 识别明确 success/error/aborted/max_turns/旧端 completed；EOF 保 unknown | 同文件 8种 Gateway 场景；不是 provider 运行 |
| B-MPA-CRON-02 | stream/throw unknown、重启 interrupted 均保 result_unknown、原 run/task 身份，禁止 once 删除及下一周期盲重放 | 原 CronTaskStore/Gateway 场景；SDK union 由 E 同步 |
| B-MPA-CRON-03 | `appendRun` 失败传播，先确认原 terminal 存储再 delivery/delete，保原 running 任务恢复依据 | 注入原 appendRun 失败，断言不投递、不删 task |
| B-MPA-ALWAYSON-01 | phase/turn observer 异常隔离，完整消费原 iterator | throwing observer 后仍读真实终态 |
| AlwaysOn 终态静态疑点 | `static-before.log` 先复现；discovery/workspace/execute/report/apply 共用终态分类，断流/throw unknown；plan unknown 禁 rerun，apply unknown 持久原 cycle 并禁再次 apply | 原 phase/真实 store 最小场景；5种终态含断流，不宣称全 workspace 外部副作用验证 |
| Task 可变 alias 静态疑点 | `static-before.log` 先复现；start/get/list/wait/waitFor 均隔离快照，原 entry 为唯一 writer | 原 shell gate、恢复与 snapshot 最小回归；Windows 暂缓 |
| Cron stop drain 静态疑点 | `static-before.log` 先复现；Runtime 关 admission、停 scheduler、abort 原 runs、等待 fire 再关 session；Manager cached stop，stopTask 等待原 fire | stop gate 验证不会提前 resolve，stop 后 start 拒绝 |
| 共享 ENTITY：B-MPA-ENTITY-01 等本域子项 | 原事实 owner 成功变更后发 `entityChange`，保 Context receipt/revision、Goal 原 ID、Task 原 actor/turn/operation；不是第二 store | 下表 producer 经原 RuntimeObservation→原 shared sink→E authorized query；跨项目/session 反例拒绝 |
| 共享 MANIFEST 本域子项 | 原 constructor/registration/bindGateway 处调用共同 validator，真实方法先校验；borrowed 依赖不转移 lifecycle/持久主权 | `host-structural-1` 明确为新 host 进程内结构签名修订，非 wire/schema/package 版本；缺方法在 acquisition 前拒绝 |

## 实际模块边界矩阵

本表补充历史 audit 的 I/M/S/R/L/E/T/V 矩阵，不抹除未验证边界。`moduleAssembly` 是原 owner 的只读描述/校验结果，不是 registry；默认实现由源码构造，显式注入的可替换表面在实际装配处校验。`implementationId` 来自实际 constructor（plain object 为 `Object`），仅声明本地结构实现身份，不能声称识别远端二进制。未绑定 session/project 的纯构造对象用独立 construction operation scope；实际实体 scope 仍由原可信 observation/call 决定。

| 原边界与 scope | 装配/依赖/生命周期 | 原实体 producer 与状态 owner；N/A 理由 |
| --- | --- | --- |
| AgentLoop；construction operation，运行绑定 turn | 原 constructor 验 model/tool/context/request-policy/tool-context 消费方法；host 保 borrowed 释放；原 generator finally | ContextStore、Loop unit、host checkpoint 承担事实；Loop 是算法组合，不另建 `loop` 权威实体。原 plugin-state 持久归 host，完整历史不推定 |
| LoopPluginRuntime / HostTurnUnitRuntime；固定 turn/unit invocation | 保原 API2、重复 ID/排序校验、原生命周期 descriptor；内部 stage unit 非独立可插拔部署模块，额外 manifest N/A | 原 `LifecycleUnitEvents.emit→RuntimeObservation.lifecycle` 产生 `host.unit.invocation`；新增真实 Loop 与 TurnRunner 两条授权 query 验证 |
| ContextStore/CommitReceipt；context/turn/operation | 纯内存权威值对象、无外部 Port acquisition，独立模块 manifest N/A；原 CAS/reserve/receipt 不换 owner | 原 apply 成功发 `context` 与稳定 `context.message`，原 beforeRevision/afterRevision/receiptId；未把 observation 当 durable receipt |
| DefaultContextRuntime；construction operation | 验显式 extension/prompt/projector/cache/compaction/memory 注入；默认纯策略仍在原构造；dispose 释放原 prompt cache | entity N/A：输出模型请求候选和缓存，不拥有消息/goal/task；原 ContextStore 是消息事实。外部 memory 服务历史、后台 drain 本轮未验证，不能据 N/A 宣称其实体完整 |
| TurnRunner；construction operation，运行绑定 session/turn | 验 LoopRunner/TranscriptWriter；原 finalize/settle/dispose；Session 负责先排空 | entity N/A：协调器不另存 turn；原 transcript、Host units/receipt 发事实；真实 runner→query 已验 |
| SubagentProviderRegistry；name/generation operation | 原 createRegistration 校验实际 start/run 可选表面与声明 continuation 所需方法；lease/stop/drain/dispose 保原 registry；不强制空 provider 具有未声明能力 | 原 generation 生命周期发 `subagent.provider`，构造时捕获可信 observation；不声称 provider 自身外部历史可查 |
| SubagentContinuationManager；construction operation、child activation | 验 Registry/Host/AgentDirectory；原事务/descendant drain/rollback | 原 create/resume/settle 发 `subagent.activation`；session descriptor/inbox 权威归 A，原实际 continuation→query 正反例已验 |
| OneShotSubagentPort；parent turn/child operation | 原 fork API 闭包委派既有 provider/session/lifecycle，非单独服务注册或自有资源 generation，额外 manifest N/A | 不增同名委派 store；parent transcript、provider/child session、Background/Continuation 为事实 owner。完整远端/observer 冷恢复组合未验；该 N/A 交 C 独立判断 |
| BackgroundSubagentRuntime；project/原 task | 验实际 runtime 表面；原 callback 唯一结算，shutdown 关 admission/abort/drain | 原 entry 的可信 observation 贯穿 start/stop/settle，发 `subagent.task`；process-local，无伪持久历史 |
| BackgroundTaskPort；project/原 task | 验实际 shell 与可选 snapshot store；原 initialize/restore/start/exit/dispose/flush | 原 entry 发 `task`，restore interrupted 保 unknown；D world 传 project 与原 observation，显式跨 project observation 拒绝。持久 snapshot 仍原 owner |
| GoalPort / PlanTodoPort；session | 原 constructor 验 transcript/projection；无自有后台资源，Session admission/drain；mutationTail 序列化 | durable write 成功后发 `goal`/`plan-todo`；Goal clear 保旧 ID 与 revisions；拒绝写不发 confirmed。原 projection/transcript 权威不变；F1 排除 |
| WorkflowRunHandle；run operation | 验 eventStore/adapter，原 create/restore/append/settlement/dispose | append 返回已提交 event 后发 `workflow.run`/`workflow.step`；原 eventStore 权威，未知禁止自动重放 |
| SOP v4 ExecutionHost；construction operation/call scope | 验原 client preflight/request；claim 前 health，原 active calls drain；E root 注入真实 call observation | 原 claim/submit 后发 `sop.call`，保 run/call/attempt；远端 SOP Runtime 仍 run 权威，服务全历史未补造 |
| legacy SopAgentLoop/SopStateStore；construction operation/session | 验原 tool/context/可注入 SOP client，版本/profile 检测与原 node session/runner 生命周期不换 | adapter 自身 entity N/A，Runtime/store 为事实 owner；原 rename 成功后发 `sop.session`。v2 旧 sidecar 暂缓，v3/v4 服务证据沿旧基线有限复用 |
| CronManager / CronControlPort；manager construction/project | Manager 验实际 storage provider；Runtime 验 storage 且 bindGateway 验消费方法；原 scheduler/fire/session 生命周期 | Manager 无独立业务状态，entity N/A；Runtime 原 task/run 变更发 `cron.task`/`cron.run`，原 store 权威；public root sink 由 E 接线 |
| AlwaysOnManager / AlwaysOnControlPort；manager construction/project | 验 catalog/transcript/storage 与 bindGateway，原 runtime/control runs 排空，stop 后 start 拒绝 | Manager entity N/A；DiscoveryFire 原 phase settlement 发 `always-on.phase`，Plan/Cycle/Report 各存储保字段主权；standalone apply sink 由 E root 补入 |
| LifecycleRuntime/Dispatcher；construction operation | wrapper 验唯一 HookRuntime.run/dispose，Dispatcher 仅 re-export，无独立资源 | wrapper entity N/A，避免重复记同一次 Hook；E 在原 HookRuntime 发 shared entity，并拥有 executor guards/drain 的复验 |

所有 live entity 都是 process_local、有限 retention 的观察记录。缺 sink、进程重启前旧历史、borrowed provider history 仍不可用；公共 query 的 completeness 不能改成 complete。公开响应会校验可信 project/session/actor 后投影，actorId/projectId/unitId 等非公开输出不能被测试当作字段依赖；原 store 核 actor/unit 关联，公开 query 核 operation、实体及授权正反例。

## 最终精确写集

以下仅登记 B 实际编辑，其他组同工作树变化不计入本组。路径以 repo root 为基准。

- `src/agent/runtime/DomainModuleAssembly.ts`、`src/agent/runtime/GatewayTurnOutcome.ts`、`src/agent/runtime/context/ContextStore.ts`
- `src/agent/loop/AgentLoop.ts`、`src/agent/turn/TurnRunner.ts`、`src/context/DefaultContextRuntime.ts`
- `src/agent/sub/BackgroundSubagentRuntime.ts`、`src/agent/sub/SubagentProviderRegistry.ts`、`src/agent/sub/SubagentContinuationManager.ts`
- `src/task/runtime/BackgroundTaskRuntime.ts`、`src/goal/runtime/NativeGoalRuntime.ts`、`src/plan-todo/runtime/NativePlanTodoRuntime.ts`、`src/workflow/runtime/WorkflowRun.ts`
- `src/cli/SessionGoalBundle.ts`、`src/cli/SessionPlanTodoBundle.ts`
- `src/cron/protocol/types.ts`、`src/cron/storage/CronTaskStore.ts`、`src/cron/runtime/CronFire.ts`、`src/cron/runtime/CronRuntime.ts`、`src/cron/runtime/CronManager.ts`、`src/cron/runtime/CronScheduler.ts`
- `src/always-on/protocol/types.ts`、`src/always-on/storage/DiscoveryStateStore.ts`、`src/always-on/web/DiscoveryPlanService.ts`
- `src/always-on/runtime/AlwaysOnProjectStorageProvider.ts`、`src/always-on/runtime/DiscoveryFire.ts`、`src/always-on/runtime/AlwaysOnRuntime.ts`、`src/always-on/runtime/AlwaysOnManager.ts`、`src/always-on/runtime/createApplyHandler.ts`
- `src/sop/execution/SopExecutionHost.ts`、`src/sop/staffdeck/SopAgentLoop.ts`、`src/sop/staffdeck/SopStateStore.ts`、`src/lifecycle/runtime/LifecycleRuntime.ts`
- 新测试 `tests/protocol-remediation/module-protocol-B.spec.ts`、`tests/protocol-remediation/module-protocol-B-entities.spec.ts`
- 受影响 fixture/断言 `tests/cron/cron-agent-gateway-port.spec.ts`、`tests/task/background-task-runtime.spec.ts`、`tests/always-on/always-on-control-port.spec.ts`、`tests/agent/sub/SubagentContinuationManager.spec.ts`、`tests/agent/session/host-turn-units.spec.ts`
- 本报告 `docs/plan/module-protocol-remediation/B.md`

跨 owner 的实际生产接线：D 写 `ProjectSessionRuntimeBundle`/execution world 的可信 observation；E 写 ProjectAutomation/root 的统一 sink 与 SOP call scope、shared query/SDK；A 写恢复/session 事实。本组未改这些生产文件。`WorkCycleStore.ts` 早期预计后未改，实际仅拓宽原 provider Port 的已有 updateStatus；`OneShotSubagentPort.ts`/LoopPluginRuntime/HostTurnUnitRuntime 未改生产。

## 验证与首失败

运行统一使用现有 Node22：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test --test-timeout=15000 <相关文件>`，严格类型检查为 ES2022/NodeNext/strict/noEmit 的 B 入口及依赖闭包。没有将历史缺陷探针绿色当业务绿色，也未重复无关全套。

| 最终证据 | 实际结果与含义 |
| --- | --- |
| 历史 audit `probes-final-corrected.log` / 本轮 `static-before.log` | 11/11、3/3 为修前缺陷复现，不是业务验收 |
| `final-focused-second.log`、`final-focused-third.log` | 102/102、110/110，行为/本域受影响回归 actual exit0 |
| `freeze-final-third.log` | 冻结生产后 86/86 actual exit0，含真实 TurnRunner→shared query、continuation query、Task、AlwaysOn catalog 相邻 fixture |
| `loop-query-final-second.log` | 最后只增测试，实体文件 9/9 actual exit0，含真实 LoopPluginRuntime→shared authorized query |
| `types-freeze-final.log` | B 生产依赖闭包及新测试 strict noEmit actual exit0 |
| `types-loop-query-final.log` | 最后新增 Loop query 测试与其依赖闭包 strict noEmit actual exit0 |

最后 B tracked scoped `git diff --check` actual exit0；两个新增 helper、两个新增测试及本报告分别执行 `git diff --no-index --check /dev/null <file>`，无空白诊断（有内容差异的 no-index exit1 为预期）。HEAD 仍为本节基线，无本组 commit。

保留首失败：`focused-first.log` 22/24 是旧终态/alias fixture；`focused-third.log` 是 parent absent 访问错误，已修；`assembly-entity-first/second.log` 暴露空/prepare-only provider 过度校验及取消观测丢 actor，已修。`final-focused-first.log` 81/83 是旧 continuation baseline descriptor 与实际 inspect/resume 断言，已修。`freeze-final-second.log` 104/106 是旧 host 测试依赖 console.warn 与确定失败预期，现改核原 observation/AGENT_LOOP_RESULT_UNKNOWN。`loop-query-final.log` 8/9 是测试错误期待 public correlation.unitId，按公开输出合同修测试后9/9。

相邻原 owner 更正：旧 SOP retry 第二 metadata 是 `loopPluginStateHistory`，先前“submit 父 metadata”归因撤回；A `sop-retry-facts/final.log` 定向1/1 actual0。`freeze-final.log` 43/44 的 AlwaysOn catalog fixture 直接改 `persistence.entries` 快照 getter；该 getter **已在 HEAD**，并非 A 本轮生产改动。A 改用原 append 写入后3/3 actual0，本组冻结回归已纳入。

C 独立复签回执（C chat `01a1450c-8473-7373-816d-060e675ec0f8`）：接受本报告各组合/策略/wrapper/内部 unit/OneShot N/A 依据与事实 owner；确认 GatewayTurnOutcome 非状态中心、host-structural-1 方法校验与 borrowed ownership 边界清楚。Cron EOF/throw/restart/appendRun failure、AlwaysOn unknown/断流/observer/禁盲 apply、Workflow cancel/dispose、Task/Subagent snapshot/observation 的源码/报告/证据自洽；110/110、9/9 与 strict0 支持 bounded closure，未发现具体生产 finding。不外推 canonical46、真实 provider/平台/跨进程历史。

E 产品交付回执（E chat `01a1450c-94d8-74e0-a64f-03503cfec769`）：最终 `/Users/a1/.codex/artifacts/pilotdeck-module-protocol-remediation-20261022/E/candidate-01` 与当前工作树整个 `src` 直接逐文件比对一致，`source-parity-exit.json` code0、`source-parity.json` differences=[]，故包含 B 全部冻结生产。`final-candidate-build-exit.json` code0；`final-candidate-regression-exit.json` code0、30/30（E14/history3/automation13，含 standalone sink 转接）；`final-ui-build-exit.json`、`candidate-ui-types-03-exit.json`、`browser-03-exit.json` 均 code0。SDK 为解包公有 exports/wire 校验与已有依赖消费，无新安装。桌面/手机 Chromium 只验证 frontend lifecycle，不能替代 backend/provider；E 窄组合也不替代 B 的110/86/9专项。E 本轮所有 sessions 已退出，浏览器/Vite 由 finally 关闭。

最终仍未覆盖真实 provider、Windows、Linux/nsjail、完整外部 memory/SOP 服务、旧 sidecar、跨进程历史、官方外部 ACP/A2A SDK 兼容组合和部署。缺证已沿实际边界保留；本轮没有为这些环境安装或新调用服务。

## 实施过程保留

基线c2ce6d275，2026-10-22。实际get_goal=null后创建本轮有界无预算修复目标；原audit/B.md只读保历史。当前原dirty为pnpm-lock.yaml，另有各组报告；不改lock、其他组生产、shared安装/dist/node_modules，不provider/commit/push/deploy。

## 登记写集与验收

本组行为生产写集：`src/workflow/runtime/WorkflowRun.ts`、`src/agent/sub/BackgroundSubagentRuntime.ts`、`src/plan-todo/runtime/NativePlanTodoRuntime.ts`、`src/cron/runtime/CronFire.ts`、`CronRuntime.ts`、`CronScheduler.ts`、`src/cron/protocol/types.ts`、`src/always-on/runtime/DiscoveryFire.ts`、`src/always-on/protocol/types.ts`、`src/task/runtime/BackgroundTaskRuntime.ts`。按真实最小疑点新增本域helper可登记，不写公共root。共享ENTITY/MANIFEST本域预计`src/agent/runtime/context/ContextStore.ts`及原B域Bundle/producer，等待E精确接口交接后追加，不能另建store/registry/ledger。测试精确登记为新增`tests/protocol-remediation/module-protocol-B.spec.ts`及已有受行为改变影响的本域测试，编辑前补实际路径。

关闭条件：Workflow取消保已确认step/unknown，重复dispose共享排空；Subagent取消请求不伪终态，快照隔离；PlanTodo异步merge不丢更新；Cron明确terminal分类/unknown保身份，终态持久失败不删恢复依据，不虚报成功；AlwaysOn observer故障隔离。先最小验证AlwaysOn终态、task可变alias、Cron stop drain，再按结果修复。共享目标必须有原producer→原sink→授权query正反例，manifest需真实scope/依赖/版本并生产校验；不能仅文案或incomplete自称完成。

三静态疑点已用外部`static-probes.mts`实际3/3缺陷复现（`static-before.log`），纳入修复。补登记生产`src/agent/runtime/GatewayTurnOutcome.ts`（Cron/AlwaysOn共同Host终态分类，非新状态中心）、`src/cron/storage/CronTaskStore.ts`（unknown状态恢复）、`src/always-on/storage/DiscoveryStateStore.ts`，测试修改`tests/cron/cron-agent-gateway-port.spec.ts`（success fixture补真实终态）、`tests/task/background-task-runtime.spec.ts`（从owner查询新快照）。首回归24案22pass2fail日志保留`focused-first.log`。

稳定工件：`/Users/a1/.codex/artifacts/pilotdeck-module-protocol-remediation-20261022/B`。保audit原缺陷反例/日志，修后同场景验证并最小回归；C独立复签，E最终产品验收。状态：实施中。

追加精确写集：`src/goal/runtime/NativeGoalRuntime.ts`、`src/cli/SessionGoalBundle.ts`、`src/cli/SessionPlanTodoBundle.ts`、`src/cron/runtime/CronManager.ts`、`src/always-on/runtime/AlwaysOnRuntime.ts`、`AlwaysOnManager.ts`，均为本域原owner的shared sink转传。将补`src/always-on/storage/WorkCycleStore.ts`以原cycle状态阻止未知apply盲重放；新纯装配描述helper登记`src/agent/runtime/DomainModuleAssembly.ts`，各原创建入口校验实际Port，不建registry。适用装配入口继续登记Loop/Context/SubagentProvider/TurnRunner/SOP原owner；生命周期内部unit以原描述机制记N/A，不能冒充模块。

已通过：修复后原场景及窄回归`focused-second.log` actual0 54/54；部分producer接线`entity-first.log` actual0。A报告的AlwaysOn union漏项与Cron Port未声明方法已纳入修复。实体与manifest尚未闭合，以上不是全局PASS。

追加本域装配写集：`src/agent/loop/AgentLoop.ts`、`src/agent/turn/TurnRunner.ts`、`src/context/DefaultContextRuntime.ts`、`src/agent/sub/SubagentProviderRegistry.ts`、`SubagentContinuationManager.ts`、`src/sop/execution/SopExecutionHost.ts`、`src/sop/staffdeck/SopAgentLoop.ts`、`src/lifecycle/runtime/LifecycleRuntime.ts`。新增测试`tests/protocol-remediation/module-protocol-B-entities.spec.ts`。AlwaysOn实际只需拓宽原`src/always-on/runtime/AlwaysOnProjectStorageProvider.ts` WorkCycleStorePort `updateStatus`能力，未改WorkCycleStore实现；此前预计后者写集撤销。A负责原session释放fixture restore，D负责world传可信observation，E独占CLI SOP Host observationForCall注入。

中间失败保留：`focused-third.log` 新捕获scope表达式在parent absent时误读（已显式parent判断修正）；`assembly-entity-first/second.log` prepare-only/空provider被过度要求run（修正按实际可选Port）；Subagent取消观测重新建Observation丢actor（改entry持有原observation）。`focused-fourth.log` actual0 55/55；`assembly-entity-third.log` actual0 52/52；`types-second.log` targeted dependency closure actual0。旧SOP整文件中model retry的session_metadata预期1实际2、随后30秒timeout仍未归因，未以不相关green覆盖；将单项核对后交owner。

最终追加写集：`src/always-on/runtime/createApplyHandler.ts`（standalone sink转传）、`src/always-on/web/DiscoveryPlanService.ts`（apply未知不重置active）、`src/sop/staffdeck/SopStateStore.ts`（原rename成功后发共享事实）、`tests/agent/sub/SubagentContinuationManager.spec.ts`（原baseline已带definitionMaxTurns:null及settlement inspect+冷恢复2次，断言对齐）、`tests/always-on/always-on-control-port.spec.ts`（原storage fixture增加真实updateStatus Port）。无修改原WorkCycleStore实现。A原owner已捕获旧SOP第二metadata实际是loopPluginStateHistory，定向1/1 actual0；先前“submit父metadata”归因已撤回，以A sop-retry-facts/final.log为准。

最近检查：`final-focused-second.log` 102/102 actual0；`final-focused-third.log` 110/110 actual0；`types-final-third.log` B入口+依赖闭包strict noEmit actual0；B scoped diff check actual0。保首失败日志；未调用provider、未build共享dist、未安装/commit/push/deploy。
