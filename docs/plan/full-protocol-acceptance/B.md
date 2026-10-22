# B 固定候选全协议验收

2026-10-22。已实查旧 goal=null，再创建本轮有界无预算验收 goal。唯一工作树 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`；基线 c2ce6d275 加未提交修复。R0/R1 生产只读，不修改其他组/dirty lock/shared 安装及输出，不调用 provider、不对外发送消息、不 commit/push/deploy。执行沿 `execution-discipline`；本任务不是 StaffDeck parity comparison，未套用 parity skill 的另一工作树/运行方式。

## R0 候选和真实边界

当前冻结候选：`full-protocol-20261022-E-candidate-09`，路径 `/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/E/candidate-09`。E初始01冻结3637文件differences=0；02至09按逐版manifest追踪。06仅A4+B4共8生产路径，07仅DiscoveryFire一条；08仅D ToolRegistry.clone保hidden definitions；09仅B原writer `src/sop/execution/SopExecutionHost.ts`、`src/always-on/runtime/AlwaysOnRuntime.ts` 两生产路径，root配置零漂移，分别闭合B-FPA05及E-FPA04。相关Host启动/排空、AlwaysOn控制与真实Gateway消费重验；不据此重跑无依赖的原store/请求/Hook旧绿。构建、安装及最终source对应由E交付，不能从源码测试代签。上一轮candidate-01/110/86/9仅历史输入。所有新执行绑定本轮candidate，日志保留实际退出码；复用必须对应实际依赖等价。生产缺陷先登记原writer、反例和失效条款，再修复增版，不拼多源码绿灯。

规范权威：`docs/architecture/module-entity-contract.zh.md` 的主题索引与 authority-manifest/communication/replacement/reuse/entity-query/persistence/request-reconstruction/agent-composition/projection/memory/conformance/types；Context/receipt/terminal 权威为 `agent-runtime-contract.zh.md`，unit/API2 分别为 `lifecycle-units.zh.md`、`agent-loop-plugins.zh.md`。历史目标与当前支持 profile 分开；用户只排除 F1、Windows、旧 sidecar，不由“旧缺证”自动增加排除项。

以下 B 编号是本轮真实边界索引，不是 canonical46。M/X 只映射职责，内部纯组件不凑可插拔模块数。方法语义默认 command/query/observation；输入只读、失败传播、无自动重试，例外见具体 owner。

| ID；公开入口/生产装配 | owner、scope、合同/支持 profile；M/X | 实体/内部组件/依赖与消费者 |
| --- | --- | --- |
| B01 AgentLoop；`agent/loop/AgentLoop.ts`，session factory deployment | Loop 控制/turn，现行 host structural+Module Protocol v2；M06/M11/M16，X02/04/07/08/11/12 | ContextStore/LoopPluginRuntime、model/tool/context/requestPolicy/toolContext；TurnRunner 消费；不拥有 Transcript |
| B02 LoopPluginRuntime；原 AgentLoop 创建 | 固定 input/turn、stage unit；API2；M07，X02/03/10 | plugin private state、unit invocation；effects 经 Context/host；internal stage unit 不是部署模块 |
| B03 ContextStore/loopContext；原 loop 创建与应用 | contextId/revision/operation、纯内存 Context 唯一 writer；M05，X01/02/03/08/09 | context/context.message，原 receipt 引用；save 归 host，非自身网络/存储 owner |
| B04 DefaultContextRuntime；ProjectSessionRuntimeBundle | 只读策略/候选与 cache；host structural；M08/M11，X03/04 | prompt/cache/compaction/memory/extension；消息归 B03，model attempts 归 C |
| B05 TurnRunner/Host units；AgentSessionRuntimeBundle | session/turn，输入编排、finalization Promise；M02/03/18，X01/10/11/14/15 | host.unit.invocation/receipt，writer/session/Handle 归 A；completion/drain 与 Gateway 归 E 区分 |
| B06 SubagentProviderRegistry；session dependency binding | name/generation/lease；SubagentProvider 原 capabilities + host structural；Agent composition | subagent.provider；start/run/prepareContinuable 可选按声明验证；owned/borrowed disposal |
| B07 SubagentContinuationManager/OneShot fork API；parent dependencies | parent/child session/activation operation；continuation capability/原 child descriptor | subagent.activation、parent transcript 引用；provider lease、A child session/inbox；OneShot 闭包无独立注册 generation |
| B08 BackgroundSubagentRuntime；root launchers | project/task、cooperative callback，process-local host structural | subagent.task；abort 请求与原 callback 结算；原 observation 与父 turn/operation |
| B09 BackgroundTaskPort/Runtime；ExecutionWorldBundle | project/task/session access；host structural、snapshot version1；macOS/Node 当前环境，Linux 交 D | task、TaskOutputStore、JsonFile snapshot；shell/child 属原 world provider；tool task_* 消费 |
| B10 GoalPort；SessionGoalBundle | session-bound projection/goal revision；GoalProjection v1 | goal；原 session transcript/projection，mutationTail；F1 排除 |
| B11 PlanTodoPort；SessionPlanTodoBundle | session-bound plan/todo projection；PlanTodoProjection v1 | plan-todo；原 transcript/projection，mutationTail；tool/request-policy 消费 |
| B12 WorkflowControl/Run；公开 workflow composition | caller owner/run operation，definition version+event sequence；host structural，JSONL 本地单 writer | workflow.run/workflow.step；eventStore/adapter；不声明分布式 lease 或主 Gateway 内置选型 |
| B13 SOP v3 legacy adapter/store；SopAgentLoop/PortableSopRuntimeClient | session/run/node、protocol3.0；真实 Python runtime，旧 v2 sidecar 暂缓 | sop.session/原 Runtime state；SopNodeSessions(A)、tools、receipt；no duplicate Runtime state authority |
| B14 SOP v4 ExecutionClient/Host/NodeExecutor；ProjectAutomationBundle/root | sop.lifecycle/v4、run/call/attempt/lease；HTTP+SQLite+原 node sessions | sop.call，原 Python Runtime owns run/call；Host owns leaf resource/result submit，parent attaches reference |
| B15 CronControlPort/Manager/Runtime；ProjectAutomationBundle | project/task revision/run；task schema1/schedule schema，host structural+Gateway映射 | cron.task/cron.run；原 store/scheduler/fire/session，Gateway adapter，SDK union(E) |
| B16 AlwaysOnControlPort/Manager/Runtime；ProjectAutomationBundle/standalone apply | project/workcycle/phase；stores schema1、host structural | always-on.phase，plan/cycle/report 各原 store；workspace/provider与Gateway；apply/rerun/abort consumer |
| B17 LifecycleRuntime/Dispatcher；session lifecycle binding | hook wrapper/scope，现行 hook contract；M09，X10 | wrapper 无第二实体/状态；E HookRuntime owns hook.execution/executor/asyncRegistry；Dispatcher re-export |

实体清单分母为 B 原 producer 类型：`context`、`context.message`、`host.unit.invocation`、`subagent.provider`、`subagent.activation`、`subagent.task`、`task`、`goal`、`plan-todo`、`workflow.run`、`workflow.step`、`sop.session`、`sop.call`、`cron.task`、`cron.run`、`always-on.phase`。查询是 RuntimeObservation→同 shared sink→E Gateway/SDK；live observation 非权威、memory/process_local，不补造跨进程旧历史。各实体的 create/change/delete/restore适用行为必须映射下列条款，缺 sink 明确 incomplete。SOP Runtime 内部 run/lease、A transcript/session、E hook实体为跨边，不冒充 B 自有 producer。

## R1 冻结条款分母

每个编号是可审查的条款组，组内断言必须全满足才能 PASS。最终按 `(B边界ID,条款ID)` 单元格计分，非测试数；新增/删减适用性必须说明。`缺证` 不等于 FAIL/N/A。R0/R1 所有适用项先缺证，历史日志只能提出复用候选。

| 条款 | 适用断言/规范主题 |
| --- | --- |
| K01 身份与装配 | 实际 Port/scope/owner/version/implementation、必需方法/能力、重复/环/冲突、失败回滚；authority-manifest、UNI01/04 |
| K02 方法与状态 | 逐方法 command/query/observation、副本/候选、并发粒度/冲突/reentry/顺序，唯一写入和query不补写；communication、UNI03/07 |
| K03 提交与因果 | 原 operation/parent/attempt、方法确认/持久receipt区分、partial success、save→project、unknown不重放；runtime3–5、UNI05 |
| K04 生命周期 | missing/init fail/create cancel/runtime disconnect/stop admission/drain/repeated dispose/cleanup failure/late response；replacement |
| K05 绑定与能力 | 替换只影响新 scope、旧 generation drain；可选能力明确拒绝/声明降级，不能静默 fallback |
| K06 持久与恢复 | 支持格式/version、旧/未来/坏数据拒绝或迁移、真实进程重启/投影重建/重复重放、不复活资源；persistence |
| K07 实体链 | 原事实producer→shared sink→授权query，entity identity/revision/operation/related，副本、scope反例、sink故障/retention/restart缺口；entity-query、UNI02/06/08 |
| K08 类型兼容 | 领域/host/wire/持久版本独立、非法/缺失字段和枚举、旧端能力拒绝、SDK映射；types |
| K09 请求来源 | Context/Request隔离、source refs、临时注入/压缩/retry/restore attempt、可重建/缺证原因；request-reconstruction |
| K10 真实消费边 | 本域公开生产入口被真实消费者消费、对端装配/错误/取消/receipt/query，非只单端mock；conformance |

| 边界 | 适用 K（每项初始缺证） | 有据 N/A（C已复核，见最终证据） | 历史证据候选及本轮独立补验 |
| --- | --- | --- | --- |
| B01 | 01,02,03,04,05,07,08,09,10 | 06：Loop不独立持久，checkpoint恢复落B02/A | phase-boundaries/recovery/loop plugins；候选真实AgentLoop→TurnRunner、协议子进程及查询 |
| B02 | 01,02,03,04,05,06,07,08,09,10 | 无；K01用API2/descriptor等价机制，非逐unit manifest | phase1-plugin-lifecycle/loop plugins/state history；复用需当前候选重验，不能仅unit事件 |
| B03 | 01,02,03,07,08,09,10 | 04/05/06：纯Context无自有resource/provider/persistence；host save/resume在跨边验 | context-store/owner-boundary/receipt；独立reserve/CAS/source/配对/producer-query |
| B04 | 01,02,03,04,05,07,08,09,10 | 06：策略cache不独立持久；memory provider另在跨边；K07消息owner不是策略实体 | request-policy/compaction/cache；外部memory真实入口不能旧缺证豁免 |
| B05 | 01,02,03,04,05,06,07,08,09,10 | 无；K05替换绑定由A/E两端，B核runner不热换 | host-turn-units/finalization；真实writer/Handle completion链交A/E联验 |
| B06 | 01,02,03,04,05,07,08,10 | 06/09：registry generation为process-local，不存请求内容；child恢复交B07/A | registry lease tests；替换/释放失败/能力缺失/原producer查询独立证据 |
| B07 | 01,02,03,04,05,06,07,08,09,10 | OneShot非第二模块/实体，仍核其实际fork调用与父子快照 | continuation/one-shot tests；真实child创建/恢复与parent transcript边交A/E |
| B08 | 01,02,03,04,07,08,10 | 05/06/09：callback任务无provider换代、durable restore或自有模型request | 上轮修复是输入；独立取消完成竞争、snapshot、sink/query |
| B09 | 01,02,03,04,05,06,07,08,10 | 09：shell任务非模型request owner；D sandbox安全另验 | 本轮真实Node child、snapshot+output重启、不重执行、foreign session；world/tool实际边交D |
| B10 | 01,02,03,06,07,08,10 | 04/05/09：无自有资源/可替换generation/request，session关闭边仍验 | Goal原projection/writer；真实重开、revision并发、clear原ID/query |
| B11 | 01,02,03,06,07,08,10 | 04/05/09：无自有资源/换代/request，policy消费另验 | Todo异步merge、投影重建、错误scope、writer failure/query |
| B12 | 01,02,03,04,05,06,07,08,10 | 09：adapter拥有其请求；Workflow仅输入输出/step facts | 本轮公开composition+JSONL真实process kill/restart、unknown禁重放、cancel/partial、owner fence |
| B13 | 01,02,03,04,05,06,07,08,09,10 | 无；旧v2 sidecar用户暂缓不算PASS | 现有Python+HTTP v3 client/SopAgentLoop，SQLite真实重启、同operation恢复、坏版本与scope |
| B14 | 01,02,03,04,05,06,07,08,09,10 | 无；真实provider由E唯一预算发送，B零live | 原真实Python v4 HTTP+Host+NodeExecutor+SQLite重启；生产Gateway/SDK入口交E |
| B15 | 01,02,03,04,05,06,07,08,10 | 09：Cron不拥有模型attempt；Gateway turn→model边由E/C | 本轮公开Control方法、原文件store进程重启unknown、stop/persist failure、producer-query，E真实Gateway边 |
| B16 | 01,02,03,04,05,06,07,08,10 | 09：phase turn模型attempt由Gateway/C，B核输入引用与session身份 | 本轮原control/store/workspace、真实重启plan/apply unknown、observer、abort/stop；实际Gateway边交E |
| B17 | 01,02,03,04,05,07,08,10 | 06/09：wrapper不自有持久/request，Hook实体归E | 生命周期实际触发与E原HookRuntime→shared query，wrapper无重复触发 |

本轮冻结初始覆盖格：148 个适用 `(边界,K)` 单元格；22 个有据 N/A；17边界×10=170，已按表复算。**这些是主题覆盖格，不是原子条款分母，不得用于总通过率或直接PASS。** 原子分母按实际公开方法×已选实现×子义务展开，以下C稳定键作规范索引，每项仍须具体断言。UNI01–08，MAN1/2，LIFE1/2/3，CALL1/2，STATE1/2，TYPE1，PERSIST1/2/3，QUERY1/2，REQUEST1，CONF1。Memory另按authority-memory，不能只用UNI代替。展开中未核行均缺证。

## 跨模块边清单

| 边 ID | 双端、唯一主语义/确认 owner | 必验/交接 |
| --- | --- | --- |
| BX01 | A Session/Handle→B TurnRunner→A writer/session；command/event | accepted输入、终态一次、cleanup/真实占用与E delivery独立，unknown/late/close；X01/11/15 |
| BX02 | Loop/Plugin/compaction/steer→Context→host writer；candidate/command | reserve→save receipt→apply、并发/取消/投影失败；X02/03/08/09 |
| BX03 | ContextRuntime/Request builder→C model→Loop；query/command | canonical/actual attempt固定与可重建、预算/错误原owner、禁反写；X04/05 |
| BX04 | Loop→D Tool/permission/world→B result projection→A writer | command/exec fact→消息保存receipt，不重复工具效果，取消排空；X06/07/08 |
| BX05 | Registry/Continuation/OneShot→A child Handle/session/provider→parent writer | generation/父子快照、去重、cold恢复/unknown、lease/drain，缺continuation拒绝 |
| BX06 | D ExecutionWorld/shell/task tools→B Task snapshot/output/completion | 真实child/output、scope gate、durable restart未知不spawn、world释放顺序 |
| BX07 | A session bundle/tool/request policy→B Goal/Todo→A transcript/projection | session fence、CAS/merge、save failure/重开，entity/query |
| BX08 | public Workflow composition→Run→JSONL/adapter | run owner、committed step事实/partial cancel、同原run恢复unknown不重复执行 |
| BX09 | E Gateway/SDK/root→SOP v3/v4真实Runtime/Host→A node session/工具 | HTTP/version/idempotency/lease/submit重发、SQLite重启、cancel drain、parent与child历史分工 |
| BX10 | E Gateway/SDK/ProjectAutomation→B Cron→Gateway turn→原Store | 真实control、terminal/error/EOF、持久失败恢复依据、stop/close、不盲重发 |
| BX11 | E Gateway/Web/ProjectAutomation/standalone→B AlwaysOn→workspace/store/Gateway | apply/rerun/abort、未知后重启禁盲apply、workspace部分成功、sink转接 |
| BX12 | B Lifecycle/Loop/Turn→E HookRuntime/executor→候选 | 原触发一次，block/error/abort、Hook实体/无重复执行、dispose边 |
| BX13 | 全B producer→E shared RuntimeObservation/entity query→Gateway/SDK/CLI | 同源两实体、scope auth、receipt非观测、sink失败/retention/restart缺口；X13 |

跨边分母13行，每行双方/生产接线/错误取消/身份与收据/查询5子检查，65项，初始均缺证；有据N/A按边登记不得整体豁免。E/C/A/D本轮行ID/证据交接后链接，不能把B harness代替真实装配。

## R2 测试写集与执行约束

R2初始预登记测试：`tests/full-protocol-acceptance/B-state.spec.ts`（原Context/unit/manifest/GoalTodo/Task/Subagent公开方法与故障）、`B-restart.spec.ts`（Workflow/Task/Cron/AlwaysOn真实process kill/reopen）、`B-restart-worker.ts`（只作临时进程fixture，不生产）、`B-sop.spec.ts`（现有Python真实v3/v4 HTTP+SQLite与Host/公开client）、`B-support.ts`（候选路径校验/有界进程/查询helper）。必要新增测试先补路径；初始生产写集为空，后续仅按R4登记的原writer写集修复。

追加登记 `tests/full-protocol-acceptance/B-existing.spec.ts`、`B-request.spec.ts`、`B-units.spec.ts`：前者在本轮候选具名重执行既有本域相关测试，后两者分别独立实测真实ToolRegistry/media→request/发送内容及Loop/Host生命周期/恢复。复用旧测试的源断言逐项映射而非沿旧日志继承green。`B-support.ts/B-restart-worker.ts/B-restart.spec.ts` 已先登记复制candidate01，再复制candidate02；`B-state.spec.ts/B-sop.spec.ts`只复制02，时间以各执行工件/候选metadata为准，后续统一记录精确复制批次。

命令固定现有 Node22，candidate根下现有tsx和依赖，测试由候选源码导入，外部输出 `/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/B`。Python用已存在 `/Users/a1/Desktop/claw/openbmb/StaffDeck-final-accepted/backend/.venv/bin/python`，packages/sop-runtime/src来自本轮candidate，不用旧wheel冒充当前源码。所有child有exit listener、deadline和finally清理。不得因缺python把真实SOP行skip后算PASS。

## R3/R4/R5 状态

R3由E固定候选并交真实Gateway/installed SDK消费，D交Task/world，A交writer/Handle/child恢复，C审查请求/manifest/N/A及具名反例。R4最终为B-FPA01..05及E-FPA04/B16，均在原writer修复、经后继候选失效重验及C独验闭合；09仅新增Host与AlwaysOnRuntime两个已登记生产路径。B本批五个具体M及真实Linux资源跨边已完成，C已有限接受，E最终09直接对应已收到，详见末节。该R5是本域有限证据交接，不代表全域全部profile PASS；全局结论仍归协调。心跳由协调统一维护，本组不新建重复automation。

### B-FPA-01 / R4 Cron 立即运行混用时钟

candidate02 `B-state.spec.ts` 最后一案，`state-02-first.log` actual exit1、3/4。`CronRuntime.runTaskNow` 用系统 `new Date()` 生成 once.runAt，再由 createTask 的注入 now 校验；合法业务时钟稍领先（或一次方法内部跨毫秒）时，立即运行可能抛 past schedule。原 runtime 绑定2030业务时钟的公开 createTask→runTaskNow 原入口已确证，不归咎Gateway。writer B，精确生产写集仅 `src/cron/runtime/CronRuntime.ts`；public createTask 保原校验，内部 now采样传给同owner helper，runTaskNow使用同一采样。最小回归为上述反例及原Cron control/editing/gateway tests；E新候选后重验，C独立签。失效 B15 K02/03/08/10、CALL-1/STATE-1/CONF-1及BX10立即运行边；未变Workflow/Task/Context证据按源码等价可复用，不把候选02失败改写为green。

本轮候选02已复跑B-restart（四案）actual0，含Workflow unknown/confirmed真实进程恢复、真实shell输出恢复、Cron写后kill→unknown零重复派发；candidate01首轮Cron fixture混用固定now与手动runTaskNow失败保留，改测试用正常tick做独立崩溃场景。runTaskNow问题由单独公开方法反例定案，不能称仅fixture无产品缺陷。

### B-FPA-02 / R4 AlwaysOn apply 崩溃后重复效果

candidate05 `B-restart.spec.ts` 的 B16 real store crash case，`B/restart-05-first.log` test6 actual fail：原 native WorkCycleStore 创建 active cycle；公开 standalone.applyCycle 经 DiscoveryFire 派发，Gateway fixture 已追加effect后暂停；SIGKILL第一Node，第二Node重开原store调用同cycle，submits=1（期望0）。不是内存fixture恢复，已经发生第二次effect。原writer B，精确生产写集 `src/always-on/runtime/DiscoveryFire.ts`；在原cycleStore更新result_unknown完成之后才能交给外部Gateway，只有已确认结果可解除本次未决标记，unknown/进程消失保留。使用原cycle状态与store，不加第二业务ledger。失效 B16 K02/03/06/10、STATE-1/2、PERSIST-3、CALL-2、BX11；E新候选+C独立复验后才能闭合。并发同cycle和store失败另有适用义务，不能由单案推出全域通过。

### B-FPA-03 / R4 AlwaysOn authoritative store 格式失败被当成空状态

candidate05 `B-state.spec.ts` B16 native authoritative stores，`B/always-format-05-first.log` actual1：cycle index写future schema999，公开getRecord未拒绝而返回undefined；源码同证据显示WorkCycleStore/DiscoveryPlanStore坏JSON和future回空index，DiscoveryStateStore回default budget。未知原状态被抹平会使后续mutation覆盖，违反TYPE-1/PERSIST-1/STATE-1、B16 K06/08、BX11恢复。writer B，精确写集 `src/always-on/storage/WorkCycleStore.ts`、`DiscoveryPlanStore.ts`、`DiscoveryStateStore.ts`；只保ENOENT首次启动默认，已存在无效JSON/schema抛明确错误，不改当前v1/已声明legacy迁移。R4先登记后修，新候选原反例C独立验。字段级所有枚举约束尚未全证，不扩大此反例关闭范围。

### B-FPA-04 / R4 AlwaysOn 同 cycle 并发 apply 重复派发

candidate06 `B-state.spec.ts` 的 B16 concurrent public apply，`B/always-concurrent-06-first.log` actual1：两个独立standalone公开control用同native存储，屏障只固定两次read均拿到active旧快照，两个Gateway调用都进入（submits2，期望1）。原B-FPA02的unknown预写不是互斥claim。失效B16 CALL-1/2、STATE-1/2、BX11。writer B，仅改 `src/always-on/runtime/DiscoveryFire.ts`：公开phase先复用现有project discovery wx锁，冲突明确busy；原锁内重读原cycle后检查unknown，再预写unknown、派发并排空，finally释放同锁。没有第二registry/ledger；scheduler目前不调用runApplyPhase，故不嵌套取自身锁。进程损失遗留锁沿原fail-closed策略，不虚构自动恢复。旧直接phase fixture如果只有updateStatus、缺必需getRecord属不完整Port，将用B registered原生store断言补齐，不用生产fallback放宽。新候选精确反例、原崩溃和五终态回归后交C独立签。

## 当前证据索引和复用范围

以下路径均相对工件根 `/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022`；actual是工具返回的进程退出码，不从日志出现PASS推测。测试数仅定位工件，不作验收分母。

| 证据键/候选 | 工件、实际断言与结果 | 对08的复用/限制 |
| --- | --- | --- |
| BS/02,04 | `B/state-02-first.log`3/4 exit1先红Cron；`B/state-existing-04.log`177/180 exit1，Context reserve/save→apply/原receipt、plugin late create释放、原领域query/取消等通过 | Clock03修后04本案PASS+C `E/C-independent-B-clock-04.log`1/1 exit0。其余逐原方法复用；三旧fixture红见下，不当整体green |
| BR/02 | `B/restart-02.log`4/4 exit0，Workflow effect后kill原run unknown、confirmed原run重开不重复、真实Node shell完成输出冷读、Cron effect后kill原task不再dispatch | 03..07不修改Workflow/Task恢复链；Cron03只立即运行时钟，tick崩溃链等价。并不证明任意执行器或Linux资源回收 |
| BM/05 | `B/compact-memory-05.log`4/6 exit1，summary failure/cancel冷恢复及memory2案通过；before/after初始残留writer锁被正确拒绝 | `compact-explicit-cleanup-05.log`保手动清锁阶段；`compact-unresolved-05.log`1/1 exit0：child已SIGKILL并确认exit，先验原lock.pid，只删fixture lock，before原turn仍unresolved、0新model发送、无compact boundary；after恢复真实compacted Request。不授自动恢复PASS |
| BG/05 | `B/goal-todo-cold-05.log`1/1 exit0，两独立PID原Goal/Todo mutation→native transcript/projection→重开；快照同值、读不增entries | 06 replacement/catalog与07Discovery不在此直接storage闭包；具体actions仅下表所列 |
| BQ/04,05 | `B/request-units-04-second.log`64/64 exit0；`B/request-05-safe-retry-second.log`1/1 exit0；real AgentLoop+DefaultContext+ToolRegistry/readFile媒体+native streamModel localhost HTTP | ordered user/assistant/user、PNG真实base64、canonical/actual request与tool v1被冻结、下一请求v2；明确未发送ECONNREFUSED才重试且字节一致，503单POSTunknown不重发。03 model改变后均04/05真跑；06/07改动不在这条闭包，不需重跑 |
| BU/06 | `B/composition-06.log`35/35 exit0，scoped continuation并发/重放/冷limit/latest child settlement、原Lifecycle trusted binding、原memory drain、真实SOP node fresh/inherit/compact/retry | 确定性model Port，不冒充nativeHTTP。07仅Discovery不在这些调用链 |
| BP/02,05 | `B/sop-02-first.log`2/2 exit0；原Python v3/v4 HTTP+SQLite、Host claim/submit、wrong session、原Runtime重启同request不重派 | 02..07 Python client/Host相关闭包无改；05 E原Gateway+installed SDK真实SOP `E/web-sop05-fixture-reply.log`1/1 exit0补root端，仍不代表所有取消/lease故障 |
| BA/06,07 | `B/always-06-regression.log`3/3 exit0（原crash/format/既有选中）；`B/always-concurrent-06-first.log`exit1且2effect；`B/always-07.log`3pass5fail exit1：原crash/format/concurrent3PASS，五新终态只因测试EntityHistory.length错误；改.records.length后`B/always-07-terminals-second.log`5/5 exit0 | 07真实native stores：成功/已知失败恢复active、unknown/truncated/disconnect保unknown，锁释放，unknown第二公开apply0submit。C `E/C-independent-B-final-07.log`3/3与`E/C-independent-B-lock-release-07.log`5/5 actual0精确签 |
| BSC/06 | `B/stdio-receipt-06-first.log`2/2 exit0、`B/stdio-drain-06-first.log`1/1 exit0 | 真默认built stdio子进程→host persist_message→native commitTranscript。原append/receipt1，ackloss后unknown无再send/append；同operation原owner确认原receipt。取消先等原tool、再等tool_result原持久receipt，1tool1model send/2append；07 Discovery不在闭包 |
| BSO/06 | `B/sidecar-06.log`exit1，4pass/11fail/1cancelled；11旧fixture的registry只有list缺必需get，当前assembly创建前明确拒绝；最终file60s timeout，进程已退出 | 原始红灯保留。不能用未进入的旧测试证明当前sidecar语义；BSC及A AS05/06独立补对应项；TCP EOF/drain2案和savedreceipt/defaultstdio2案通过，仅其精确断言可用 |
| C/E模型组合/06 | `E/C-native-summary-title-06-consumer-corrected.log`1/1 exit0，title+真实CompactionEngine summary→native localhost2POST→原binding/Router/collector/writer settlement2→reopen query；`E/C-title-composition-06.log`12/12 exit0；E native child1/1由E交接 | B本地summary worker只是streamFn，不能替这条实际模型发生链。E child原agent tool→stdio child→parent2+child1 localhostPOST/settlement+installed同query，实际路径由E.md/工件唯一记录，B不重复发送 |
| BQ/08、B17/08 | `B/request-08.log`1/1 actual0，4次真实localhost POST+1次proven-unsent；`E/C-independent-B-hook-wrapper-08.log`1/1 actual0为C在08实际重跑原wrapper七方法链 | B请求不经过SessionMcp clone，仍在08定向实跑；Hook仅签CallbackExecutor/原AsyncRegistry链，不替五executor。`B/types-lifecycle-08.log`严格noEmit actual0，日志空；07首次可选pending descriptor访问actual2保留 |
| BP/07、B17/07 | `B/sop-host-failure-07-first.log`2/2 actual0，C `E/C-independent-B-SOP-failures-07.log`2/2 actual0；`B/lifecycle-wrapper-07-first.log`与C `E/C-independent-B-hook-wrapper-07.log`各1/1 actual0 | 真Python submit确认丢失同request/lease/body重传和原executor取消排空两案精确独签；08仅ToolRegistry.clone变化不在直接SOP/Hook依赖中。已cmp确认08的B-sop/B-state与工作树注册测试一致，actual0 |
| A AS07/07 built | `A/sidecar-compact-candidate07-snapshot-corrected.log`3/3；C `E/C-independent-A-sidecar-compact-07.log`3/3、同名exit.json code0 | current stdio `commit_compaction`原receipt/save先于model；写后ackloss保unknown、0model/0completed/无重发；显式移除可选capability后走current `persist_compaction`，原boundary内完整snapshot。08 clone变更不改此直接session/TurnRunner/writer链，fixture空registry且显式Tool Port，无SessionMcp clone消费者；精确等价复用，非08实跑或全sidecar认证 |
| E Steer/CLI、C独验/08 built+installed | `E/C-independent-E-trace-steer-08.log`3/3 actual0、同名exit.json code0（2个persist_steer+1个真实installed CLI） | current stdio实时persist_steer原receipt；normal save1/apply1/claim1，ackloss durable1/stream1/0apply/0completed且不重发。CLI trace三selector与原helper完整JSON/reasons/providerLogs相同、零写；不冒充ModelStats CLI或全wire故障 |
| B方法补验/08 | `B/methods-08-first.log`1pass1fail actual1，Workflow公开resume及JSONL三类坏数据案PASS；`B/subscriptions-08-second.log`1/1 actual0；C `E/C-independent-B-final-methods-08.log`2/2 actual0 | resume只执行剩余step、重复resume不加终态，坏JSON/未知event type/断sequence拒绝且bytes不改；原registry及plugin unit退订后0event，重复释放/原owner正常释放。首红fixture未消费async generator，非产品缺陷；`types-methods-08.log`2为emitStatus类型，修后second严格noEmit actual0 |
| B cleanup/validation/08 | `B/cleanup-validation-08-first.log`2/2 actual0；`B/types-cleanup-validation-08.log`严格noEmit actual0；C `E/C-independent-B-cleanup-validation-08.log`2/2 actual0 | observe/finish异常隔离、逆序dispose不因一项失败漏另一项；owned provider失败聚合且其他owner释放；Goal空objective/非法rounds/duplicate无新写；Todo空turn拒绝、9→10提醒阈值、merge保原content并reset计数 |
| B Task/Loop/08 | `B/task-loop-methods-08-first.log`1pass1fail actual1：Task订阅/agentfilter/坏格式案PASS；`B/loop-methods-08-second.log`1/1 actual0；C `E/C-independent-B-task-loop-methods-08.log`2/2 actual0 | Task仅DetachedShellPort fixture，不授真实OS；退订后0completion、killForAgent不终止foreign、坏JSON/futureversion/坏task拒绝bytes不变。Loop public退订后0events，TurnRunner seed能力转交/缺能力拒绝；首红fixture误调用不存在Loop.dispose，修为释放订阅，非生产改动；types-task-loop-methods-08-second严格noEmit actual0 |
| SOP方法/08 | `B/sop-methods-08-first.log`27/28 actual1、零skip；`B/sop-composite-08-first.log`1/1 actual0，C `E/C-independent-B-sop-composite-08.log`1/1 actual0 | 原28案仅portable综合body因list-only registry缺get在assembly前红；原完整body移入注册B-sop，仅三处补真实ToolRegistry，native capability成功/缺失/失败、pinned childmodel、host_conformance、wait/resume/scoped/原receipt恢复均实际执行；不写原28/28。types-sop-composite-08-first严格noEmit actual0 |
| SOP Python控制/08 | `B/sop-runtime-controls-08-first.log`3/3 actual0，C `E/C-independent-B-sop-controls-08.log`3/3 actual0 | 原unittest unknown lease/no replay/late result、nested cancel与retry request幂等、approval鉴权/resume/events Last-Event-ID及SQLite app重开；最后一案同PID，不冒充BP真实两PID。Python server不替TypeScript每control dispatcher实际调用 |
| Automation方法/08 | `B/automation-methods-08-first.log`1pass1fail actual1；`B/cron-delete-08-second.log`1/1 actual0；C `E/C-independent-B-automation-methods-08.log`2/2 actual0 | 原AlwaysOn Runtime/DiscoveryFire/native三stores，gated GatewayPort abort返回后rerun仍pending，receiver release unknown后close、plan unknown及再次0send；非OS排空。Cron非法schedule拒绝不写、非running delete close1/重复false；首红仅错误消息预期，改为实际TypeError，不弱化拒绝/零写；types-automation-methods-08-second严格noEmit actual0 |
| 活跃Cron删除/08 | `B/cron-active-delete-08-first.log`1/1 actual0；C `E/C-independent-B-cron-active-delete-08.log`1/1 actual0；types-cron-active-delete-08严格noEmit actual0 | 原Runtime/Scheduler/Fire/native store，runTaskNow生成once→tick→delete(stopRunning)，abort返回时delete仍pending/close0；原receiver release后stopped记录1/close1、task不复活，重复delete false不再close。once在结算先自删，因此最终deleted:false且stoppedRunId仍为原run，非OS资源证明 |

旧fixture三红精确分类：provider-retry测试在503响应后期待重试，按C裁定已发送后应unknown，不能改生产重发；cron-editing edited snapshot fixture无terminal却期待scheduled，当前正确unknown；cron forwarding失败期待旧warning文案，终态/调度断言通过但structured catch日志已不同。首红不抹掉；这些分类不自动给未测方法通过。

### 方法 × 已选实现 × 子义务

实际分母用这些公开方法与所选实现展开，每个适用方法均有UNI01..08、CALL/STATE/TYPE/CONF义务；资源方法加MAN/LIFE，持久方法加PERSIST，query加QUERY，请求链加REQUEST。同行只是展示压缩，不能把一个方法通过推广给同行其他方法。`已验`指所列断言，`仍缺`保留方法/子义务，未用148主题格或65跨边格计算通过率。内部unit只用真实API2 descriptor/instance，不造manifest。

| 边界/实际公开方法和实现 | 已验具体方法/子义务 | 仍缺的适用子义务 |
| --- | --- | --- |
| B01 AgentLoop native/default current stdio：run、snapshotPluginState、describeUnits、subscribeUnitEvents | BS/BQ/BU/BSC：run输入隔离、Context提交顺序、canonical到实际发送、取消drain、unknown禁重试；API2顺序/host binding、快照及观察隔离；08原Loop两run退订后0events | 本次有限run/快照/描述/订阅方法无新增未执行的不同dispatcher；REQUEST1不可重建profile另列，不授任意外部Port内部认证 |
| B02 LoopPluginRuntime API2：initialize、dispatch、observe、finish、snapshot、dispose、describeUnits、subscribeUnitEvents、stop、consumePrompts | BS和BU原unit/state：version创建前拒绝、duplicate/cycle/order、create取消late dispose一次、state migration/save failure、效果经原Context及receipt，host能力不泄漏；08退订后0events及observe/finish异常隔离、逆序dispose不中断后续，C cleanup2/2独签 | 有限方法独特义务无新增待执行项；process-local观测不声明冷历史完整，任意plugin内部状态变化不由host保证 |
| B03 ContextStore：snapshot/messages/receipts、reserve/validate/apply；loopContext persist/append/recover/compact/steer | BS原reserve/CAS/save/recover/receipt；`state-existing-04.log`TAP4/5验explicit identity/split/merge、非法source拒绝且rev/receipt不变，TAP70/71验opaque重排内容顺序及明确mapping unavailable、normalize ordered source groups；BQ请求禁反写；A/C currentstdio compaction与E/C steer原receipt/ackloss | C已复核上述具名原source/log，原非法source/重排等待关闭；opaque输出来源不足如实unavailable，不伪造complete。纯同步无provider/resource/persistence，K04/05/06 N/A不免除已验host边 |
| B04 DefaultContextRuntime：prepareForModel、applyToolResults、captureTurn、tryAutoCompact、recoverFromModelError、dispose；native memory retrieve/capture | BQ realmedia/工具schema及已发immutable snapshot，BM advisory failure/fork filter/clear单scope；BU模型memory绑定drain；`state-existing-04.log`TAP162/163原native cancel/timeout等待迟到resolver后attachments=[]，C已核原source及log | 原late retrieve边界已具名关闭；authority-memory521/535把后台确认/flush/close列为草案。现有capture void无durable receipt、来源不足、无必需flush/dispose与幂等保证列能力限制，不能转成新业务事务或伪造保存成功 |
| B05 TurnRunner：run、recordAgentStatusMessage、describeUnits/subscribe、snapshotForRuntimeReload/snapshotFileState、seedReadState、dispose | BS/BU host真实unit列表、start/result/metadata/settle顺序、finalization一次；BSC currentstdio保存/ackloss/取消drain与原receipt；A AS05/06补Handle drain/新scope绑定；08公开seed参数/结果转交和CAPABILITY_UNAVAILABLE、原loop副本snapshot | seed/snapshot为借用Loop能力，无独立session参数，不强造错误scope验证；原provider负责其seed正确性。共享finalization故障可复用，title由C组合补，delivery仍E单列 |
| B06 SubagentProviderRegistry：register/replace/unregister/subscribeLifecycle/get/list/start/prepareContinuable/dispose；registration.stop/whenDrained/dispose、subscription.dispose | BS existing原generation/owned-borrowed/lease drain、replace仅新绑定、能力缺失拒绝、原producer查询；prepareContinuable admission前abort和非lossless JSON拒绝；08退订后替换/注销0events及owned释放抛错仍释放另一owner/最终disposed空，C cleanup2/2独签 | 原registry有限方法义务已具名；process-local不持久为有据N/A，冷no-replay责任仍在B07/A |
| B07 Continuation：start/followup/disposeChild/drainDescendants/dispose/snapshot/has/activation state；OneShot createForkApi | BS/BU原scoped key并发replay、immutable payload/parent隔离/cold拒legacy/latest settlement/child-first drain；`state-existing-04.log`TAP82 preparation期间换代旧provider不释放，准备完成后释放；TAP87旧provider已dispose后manager原child仍followup且最终manager只释放一次；OneShot四终态及E installed08 native child | C已核Registry212/Manager127与TAP82/87。lease只属preparation，child materialize后归manager，不要求followup持providerlease到settle；原假缺口关闭。parent内容source refs不足仍为不可重建profile，OneShot无第二模块 |
| B08 BackgroundSubagentRuntime：start/get/list/stop/stopAndWait/shutdown | BS原callback stop不先改终态、immutable snapshot、drain原callback、sink失败隔离与query | 当前cooperative callback未承诺强制停止；无限pending callback下stopAndWait/shutdown持续pending须如实声明，不另造超时成功；live-only实体冷读保持unavailable |
| B09 native BackgroundTaskRuntime：start/list/get/wait/waitFor/stop/killForAgent/killAll/getOutput/subscribeCompletionEvents/dispose | BR原真实OS shell完成→cold输出0spawn；running crash为pending DetachedShellPort，restoreunknown/0spawn/output；BS副本/scope/原producer；08三类坏snapshot拒绝bytes不变、completion退订0event、killForAgent仅终止own | Task Port方法特有缺口已补；running真实OS跨host kill释放及Linux world归D，不能把本次Port fixture升为OS证据 |
| B10 NativeGoalRuntime.forSession→create/update/getSnapshot（edit/pause/resume/complete/block/clear） | BG真实create/pause CAS持久→两PID重开；BS原scope/CAS/observation及blocked缺reason拒绝；07六action pre-save拒绝/queue恢复/revision+1、重复clear无新效果；08create空objective/非法rounds/duplicate-active拒绝且无写，C cleanup2/2独签 | 原native有限方法特有缺口已补；共享mutation queue/persistence故障复用，不要求每action叉积或无signal取消承诺 |
| B11 NativePlanTodoRuntime.forSession→getSnapshot/markPlanApproved/recordTodoWrite/writeTodos/markToolProgressChanged/buildPromptAddendum/blockingMessageFor | BG原planapprove/replacewrite/mergewrites/progress两PID重开，BS merge串行、原tool消费及active-turn校验；07四mutation写失败不变/queue恢复、readonly/todo_write豁免/query零写；08空turn拒绝、9→10提醒而不阻止、merge保content/reset计数，C cleanup2/2独签 | 原native有限方法特有缺口已补；原helper对未知status归pending/merge保旧值为规范化profile，非拒绝承诺，不据此另造R4 |
| B12 native WorkflowRun：create/restore/getSnapshot/start/pause/resume/cancel/dispose | BR effect后kill同run unknown不重复/confirmed重开，BS cancel/unknown/dispose drain与query；08真JSONL public resume和坏JSON/type/sequence拒绝/bytes不变、completed resume0execute，C独立2案之一PASS | 有限方法精确缺口已关闭；只支持当前event schema，未知明确拒绝，不承诺旧格式迁移/多writer/分布式lease |
| B13 SOP v3：publishDefinition/catalog/prepare/submit/resume/session与SopAgentLoop.run/store.get/save | BP真Python HTTP/SQLite operation跨transportrequest/restart；BU真实node fresh/inherit/compacted/retry；08原完整portable composite native capability/host conformance/wait/scoped resume/原receipt恢复，C1/1独签；原resume recovery13案含invalid envelope/scope/revision | 选定PortableSopRuntimeClient无cancel control方法/调用者signal，不能要求不存在的v3 cancel dispatcher；3.0固定envelope与响应校验已映射，旧v2才暂缓。catalog/management更多行为属原SOP management owner，不从B leaf composite授全 |
| B14 SOP v4：ExecutionClient request/preflight/call（run/status/result/events/wait/cancel/retry/resume），Host start/dispose及NodeExecutor | BP真实两PID/SQLite幂等/wrongscope；08原claim/cleanup/HTTP cancel与Python controls；09 `sop-next-methods-09-first.log`4/4+C4/4：TS实际HTTP events/wait/resume/retry成功及审批反例/重复命令/attempt2；failedpreflight0claim；sharedstartup一poll、原claim排空；初始化dispose等待原preflight且0late请求；`host-affected-09-first.log`3/3原ackloss/cancel/lateclaim受影响回归 | B-FPA05原双poll漏drain首红保留，09有限启动/dispatcher缺口已补。失败startup保原rejected Promise不自动重试；dispose等原readiness结算并清理，非声称外部启动成功。submit仍只用原Runtime幂等 |
| B15 Cron native Manager/Runtime：create/list/update/delete/stopTask/runTaskNow/runTickOnce/start/stop/bindAgentGateway/getTools | BS clock/BR crash/8outcomes；原update CAS/schedule/workspace/Gateway mapping；08校验/delete与active receiver stopped1/close1；E automation08-first中的installed Cron单案PASS，C具名独验1/1 actual0：create/list/update/delete/stop/runNow及stop/delete-stop/delete-continue三实际HTTP连接边 | 原file整体1pass1fail actual1不能写全绿；Cron具名单案及C独验可关闭其有限installed控制等待。09仅Host/AlwaysOn变更，Cron本身与客户端无改，不重跑无依赖旧绿；最终安装对应由E记录 |
| B16 native AlwaysOn Manager/Runtime+standalone：applyCycle/rerunPlan/abortRun/start/stop/bind/getTools；三原stores | BA原stores/concurrent/crash/五终态；workspace partial08 B/C各1/1、C09复验1/1，真实SnapshotCopy/native cycle/state写后确认丢失→原unknown/history、0execute/phase绑定释放、保原workspace；09 phase-abort1/1实际native apply原controlRun→.apply及四context kind exact后缀；E/C actualGateway09执行取消原反例1/1 | E-FPA04父run与phase不匹配首红保留，09原Runtime映射保public父run/Gateway精确guard；gatedPort不冒OS，D真实world链另签。stop/scheduler只停接单并等待原promises，源码无其他abort发送点，不新增强制取消承诺；残锁仍fail-closed无自动cleanup |
| B17 LifecycleRuntime：dispatch/dispose/subscribeHookExecutionEvents/completeAsyncHook/cancelAsyncHook/collectAsyncHookResponses/removeDeliveredAsyncHookResponses | BU dispatch可信parent/环境/hostpayload及非法response拒绝；原natural loop hooks取消阻后续阶段；`lifecycle-wrapper-07-first.log`1/1 actual0真HookRuntime/CallbackExecutor/AsyncRegistry经wrapper complete→collect→remove、cancel后late complete false、unsubscribe重复释放不再收事件、dispose取消pending/拒新dispatch，重复dispose共享原Promise | E各Hook executor真实进程/HTTP/SDK的内部deadline/drain另签；wrapper没有第二实体/registry，不能把本案推广每executor/profile |

### REQUEST-1 与 memory 专项

REQUEST-1适用B01/02/04/05/07/13/14的内容、顺序、来源、attempt及实际发送：BQ覆盖原Context→Request冻结/ToolRegistry版本/真实readFile PNG materialize→native localhostHTTP、proven-unsent重试字节相等和503后unknown；原phase/provenance测试覆盖临时注入/替换/压缩source mapping。BM after-commit恢复实际模型请求；before-commit unresolved明确0send，不算恢复成功。BU补SOP真实child context fresh/inherit/compacted、同retry原node session与durable turn。C原provider-transform及四protocol wire/attempt映射、C06真实summary/title/parent-child原settlement由C.md具体工件承接。缺durable canonical/media/SDKwire或child source refs须标missing reason，不能从identity齐全推出内容完整可重建。B未新增外部provider调用。

memory独立适用authority-memory而非统一UNI代替：BM证明advisory failure不毁已确认turn、fork inherited facts不capture、clear单scope保另一scope；BU原binding证明已接纳模型memory调用drain→settle→consumer→writer/Context释放、主子scope独立/取消或过期0prepare。`state-existing-04.log`TAP162/163已验证native cancel/timeout等待迟到resolver后丢弃context；BQ08实际已发送canonical snapshot在后续run/替换后不变，C已复核这两条原路径，迟到结果污染已发请求的等待关闭。authority-memory521/535明确后台确认/关闭是草案：当前capture void、无必需flush/dispose、不承诺持久capture幂等；原fact refs/条目ID不足须可见，不伪造receipt或完整来源。它们是所选profile能力限制，不据此增加未实现业务事务；原model memory已settle仍不等于memory backend已保存。

### 跨边当前结论

| 边 | 双端现证据 | 尚未关闭的子检查 |
| --- | --- | --- |
| BX01 | BU原Host/TurnRunner+ A Handle/BS receipt，BSC currentstdio native commit/ackloss/drain；A AS06新PID/绑定，C title组合原settlement | 有限共享finalization路径已验；E delivery由E原owner证据签，host settle不冒deliverydrained，无额外无限故障矩阵 |
| BX02 | BS原Context reserve/save/apply/recover；TAP4/5/70/71非法source/ordered mapping与opaque unavailable；A/C08 currentstdio compaction与E/C08实时steer原receipt/ackloss | wire和source精确等待关闭；before-commit unresolved及残锁无自动恢复API，仍是明确限制 |
| BX03 | BQ08 nativeHTTP内容/snapshot/safe retry，C native四protocol/summary/title/attempt与settlement；native late memory结果丢弃 | durable canonical/media/child source不足按REQUEST1不可重建profile保留，不把已有snapshot/取消证据再泛列全部cancel缺证 |
| BX04 | BQ realToolRegistry/readFile媒体、BSC原tool result cancel保存屏障；D world真实资源另签 | sandbox平台/真实运行tool部分成功query交D/E，不用fixture effect授全 |
| BX05 | BU原Manager/registry key/latestchild；TAP82 preparation lease/TAP87 manager独立child owner；E installed08 native agent tool→子调用/query，A AS06 | provider换代有限义务已关闭；parent/child durable内容来源不足仍如实不可重建，cold限制不静默fallback |
| BX06 | BR真实shellcompleted/output重开与running Port unknown0spawn；08agent filter/退订/三坏snapshot；D native world | running真实OS跨host及Linux清理交D；本次Port fixture不授OS资源证据 |
| BX07 | BG原Goal/Todo两PID、07六Goal动作/四Todo mutation pre-save失败与queue恢复、08create校验/提醒阈值，C独签；BS原bundle/tool消费 | 方法/策略有限缺口已补；SDK实体公共消费按E实际type/producer工件范围，不要求每action再叉积 |
| BX08 | BR JSONL效果后kill/confirmed恢复，BS cancel/dispose；08public pause→resume仅剩余step/重复终态0、坏JSON/type/sequence拒绝，C独签 | 当前event schema有限义务已补；workflow为公开composition而非主Gateway内置选型，不虚构外部consumer |
| BX09 | BP真Python两PID/portable composite；Python controls+C；09 TS四HTTP dispatcher/Host failed/shared/initdispose B4/4+C4/4，原受影响Host3/3 | 有限M-B14-1/2已补并修原双poll反例；最终09 installed对应交E，不把server绿代替TS路径或宣任意故障通过 |
| BX10 | Cron原状态/恢复/drain与08native active delete；E/C installed六control及三实际HTTP停止/删除边具名单案PASS | 有限M-B15-X已补；file首红含另一AlwaysOn FAIL保留，Cron精确复用按09未变依赖，不混称原file全绿 |
| BX11 | BA原stores/crash/concurrent；原SnapshotCopy/native stores部分确认unknown/cleanup B/C；09 phase mapping/native apply1/1、E/C actual Gateway .execute取消1/1；D09实际AlwaysOn→Gateway→stdio Tool/nsjail1/1及原host PID/starttime退出 | D原资源记录与E final09直接对应已实读；C资源最终有限复核另列。原plan/state/history为failed，非unknown；本案不授unknown重试拦截/cgroup/browser。残锁无自动cleanup仍限制 |
| BX12 | BU真实natural Loop→Lifecycle→Hook原trustedparent/取消/实体去重，07原Hook wrapper七方法及subscription.dispose独立单案通过 | E各executor实际profile错误与排空按原owner交接，不把callback成功泛化全进程/HTTP |
| BX13 | E installed08-final及C各6/6中的native main producer/cold案，原Gateway nativeHTTP+Tool→context+host.unit.invocation和原model/session/tool实体→同host shared sink→installed08 SDK；07具名B-producers仅保历史 | generic retention/freshcursor按E原store路径复用，不要求每producer×retention重跑；旧live无持久source仍incomplete，不伪造冷完整历史 |

AX6最终精确交接：`B/compact-unresolved-05.log`1/1 actual0证明before-commit残锁先拒绝、显式fixture清理后仍session_execution_unresolved且0新写/0send；`B/compact-explicit-cleanup-05.log`的after-commit案PASS，原child已kill/exit之后仅清其temp lock，再原native恢复compacted Request；`B/compact-memory-05.log`中summary-failure/cancel2案PASS、恢复17条原消息，整文件4/6 exit1不能当全green。A原writer未提供stale-owner自动cleanup API，因此明确人工fixture清理，不签自动crash resume。

SOP02→07精确依赖等价已在当前turn直接比较：`diff -qr candidate-02/src/sop candidate-07/src/sop` exit0；`diff -qr -x __pycache__ candidate-02/packages/sop-runtime/src candidate-07/packages/sop-runtime/src` exit0；RuntimeObservation.ts、EntityTracking.ts、composition/entityQuery.ts三个直接比较各exit0。Python .pyc因导入时路径生成不同不作为source，首次未排除的diff exit1保留结论。BP使用直接HTTP client+SopExecutionHost+原Python/SQLite，未经过发生变更的AgentFactoryProvider、SessionList/search、MCP、Cron、AlwaysOn、streamModel/accounting wrapper；这支持BP精确断言复用，不授root新版装配等价。root端由E installed05实际SOP另补。

07/08历史结论：B-FPA01..04由C `E/C-independent-B-final-07.log`3/3、`E/C-independent-B-lock-release-07.log`5/5和`E/C-independent-B-stdio-07.log`3/3 actual0精确闭合，按未变依赖复用；08最终build/installed及C独验亦已收到。09新增两项R4与五个具体M的当前关闭证据见末节，不能将本历史段误读为仍待09交付。B不签17边界所有profile全协议PASS，未验证能力保留准确范围。

E最终08交付：`E/installed08-final.log`6/6 actual0、C `E/C-independent-E-installed-08.log`6/6 actual0；native main/child、startup replacement、八Skill方法、原Python SOP及transport read均为实际installed执行。`installed08-protocols-env-corrected.log`1/1 actual0为官方ACP2.0.0/A2A1.3.0与installed命令，首跑缺环境变量actual1保留。`final08-parity.json`于03:57:52.960Z直接比较production2891/root4/build3301/SDK57/bundledSDK57/preparedinstalled3629/当时acceptance68，均diff[]，六build/package/install命令actual0。最后仅测试同步由`E/test-parity08-final-B-confirmed.json/.log/-exit.json`于04:07:25.322Z双向union68files diff[] actual0，B-state/B-sop/B-existing冻结；测试晚增不追溯加入旧运行。无新provider live调用、无部署。

C已独立读方法表/N-A并对照Loop/ContextRuntime/SubagentRegistry/Background/Workflow public方法：148/22只作index可接受，未发现需新增whole-boundary或无理由N/A；有限验收按共享owner/实现路径归等价类，不要求payload与故障笛卡尔积，特殊校验/状态转换仍分别验。返回registration lease及subscription释放已补登记。当前sidecar BSC三案只覆盖persist_message；commit_compaction/persist_compaction由A AS07及C独验三案关闭精确等待，persist_steer由C08两案实际wire原收据/ackloss关闭，不能拿本地Context compact或旧stream日志代签。该compaction是受控writer确认点，不代替AX6 SIGKILL后自动恢复承诺。

07追加原owner有界补证：`memory-generation-07.log`4/4 actual0为原maintenance controller无service/noop、同generation合并、failure不改已完成turn、新generation隔离。`goal-todo-actions-07.log`由C `E/C-independent-AB-bounded-07.log`中的单案独立通过。`request-07-typed.log`1/1 actual0再验真实ToolRegistry.list经原production canonical化、PNG hasMore字段完整；types-07-first/second actual2为测试工具列表/required media/事件字段类型不完整，fixture修后types-07-third strict noEmit actual0；restart/SOP初次unknown items访问actual2，注解修后types-restart-sop-07-second actual0，追加真Host两案后types-sop-host-07 actual0。不改变生产源码/依赖/lock，首红保留。B-restart before case仅改名为rejects unresolved original execution使名称符合原断言，不触发重跑旧绿。

### 最终有限交接

2026-10-22后续有限批已获协调继续授权，本节04:07:25是历史冻结点；新测试仅B-sop/B-existing，最终测试对应已由09交付刷新。B-FPA05 / R4已确证：`B/sop-next-methods-08-first.log`2pass1fail actual1；TS→真Python HTTP control与failedpreflight两案绿，重复Host.start接纳两条blocked claim后dispose仅等第二条而早返，第一原claim仍pending。违反B14 K04/LIFE原owner drain，writer B，最小生产写集`src/sop/execution/SopExecutionHost.ts`，修复方向为原Host单次共享启动/原启动阶段也进入dispose等待，不新增第二registry/ledger。首红保留，生产候选由E另增版后重验受影响Host路径，不能改candidate08生产。

E-FPA04/B16 / R4已由E真实入口确证：`E/automation08-first.log`1pass1fail actual1；installed SDK alwaysOn.rerunPlan→原Runtime/DiscoveryFire→actual Gateway/native localhost model1POST，public abort返回true却1.5s不关闭HTTP/不settle，finally实际`${runId}.execute`精确abort立即结算。原context.runId为父automation run，Gateway提交是phase后缀run；Gateway精确runId fence正确，不可移除。原writer B最小生产写集`src/always-on/runtime/AlwaysOnRuntime.ts`，将控制用runId精确映射到正在接纳的phase，保公开父run身份；须由E新候选真实入口/C复验，旧gatedPort绿不代签。

04:07:25Z为08历史有限冻结；随后协调明确继续原goal补下表五项，本地实现/测试现已在09完成。C已实读认可B03 TAP4/5/70/71、B07 TAP82/87及B04 TAP162/163/BQ immutable snapshot的精确复用与义务更正。原假缺项、Workflow resume、Goal/Todo动作与policy、SOP lease/原Python control不继续计M。下表保留五项来由及09当前关闭证据，未完成部分只列实际资源跨边/最终对应，不以泛称“所有故障”扩大：

| M | 具体未关闭义务与已有证据边界 | 原owner/交接 |
| --- | --- | --- |
| M-B14-1 已补 | 09真实TS→Python HTTP events非空/cursor、wait running/failed/completed、resume wrongsubject拒绝/成功重复、retry成功重复与attempt2/result | B `sop-next-methods-09-first.log`4案之一PASS，C `C-independent-B-SOP-next-09.log`4/4 actual0 |
| M-B14-2 已补/R4已修 | 08双poll漏drain首红B/C actual1；09原shared startup、failedpreflight0claim、initializingdispose等待/0latepoll与原claim drain；受影响Host原3案回归 | B-FPA05最小原Host修复；09 B/C四新案actual0，B `host-affected-09-first.log`3/3 actual0 |
| M-B15-X 已补 | installed SDK六control及stop/delete-stop/delete-continue三实际HTTP连接边 | E automation08-first具名Cron PASS（整体另一案红）；C independent Cron1/1 actual0。09无Cron/SDK生产差异，最终对应由E记录 |
| M-B16-1 已补 | native SnapshotCopy→cycle/state原写入后丢确认，结果/state/history unknown，无execute，phase context/override清空/close1，确认的workspace/cycle保留 | B workspace-partial08 1/1 actual0；C independent08及09各1/1 actual0。非自动删除已确认workspace承诺 |
| M-B16-X 已关闭 | 08 actual Gateway abort父run不匹配.execute首红B原writer修复；09 E/C actual installed Gateway取消1/1、B/C phase mapping1/1；D09真实Linux AlwaysOn→Gateway→stdio Tool/nsjail1/1 actual0，原host三身份退出/独立B不误取消 | E-FPA04；D `always-on-resources09-result.json/.log`与原resources记录B已实读；E `final09-parity-complete.json`全部直接diff[]已读；C已实读原JSONL/result/log/resources并有限接受，不重复同绿 |

09当前有限结果：B `sop-next-methods-09-first.log`4/4、`host-affected-09-first.log`3/3、`phase-abort-09-first.log`1/1均actual0；`types-next-methods-09-first.log`严格noEmit actual0（两注册测试与其原依赖，空日志），源与测试diff whitespace检查actual0。C `C-independent-B-SOP-next-09.log`4/4、`C-independent-B-workspace-partial-09.log`1/1、`C-independent-B-phase-abort-09.log`1/1及`C-independent-E-AlwaysOn-installed-production-09.log`1/1均actual0，各同名exit.json保实际code0，数目不相加成全suite。B-FPA05的C08独立首红`C-independent-B-host-repeated-red-08.log`actual1与E-FPA04的C08实际Gateway首红仍保留。B本批五个具体M已关闭，E最终对应与D真实资源回执均已收到并由C有限复核；不据此签全局R5或全域所有profile。

最后交付回执已实读：E `final09-parity-complete.json/.log/-exit.json`于04:26:03.980Z actual0，source2891/root4/production build3301/复用原08 SDK57/installed SDK57/bundledSDK57/prepared3629/双向registered tests70均diff[]；09 build/prepare/pack/offline install四命令code0，SDK源未变明确复用08 tarball，不假写重新编译SDK。Linux闭包单独emit及同09原资产补齐，首包缺mjs在import前actual1与tar参数失败保留，不计资源结果。

D `always-on-resources09-result.json`04:31:49.125Z actualexit0、log1/1零skip，remote `/tmp/pd-D-always09-assets-20261022-D0FmOa`：公开rerun/abort→actual Gateway→current stdio/Tool/nsjail，submit/abort exact `resource-rerun.execute`各1、原close1/turn-result1/model-settlement1，原input/assistant/tool-result/turn-result receipts保存，counter1无自动重放；原plan/state/history实际failed、cycle active，不伪写unknown。原host nsjail3658787/start1927412230、sh3658808/start1927412249、sleep3658833/start1927412277均afterCancel exited，A匹配mount进程0，原receiver drain→close→rerun settle→host三身份退出，独立B在A取消期间等待、随后release才完成；无failure-only fallback、cleanupErrors=[]。本案不触发unknown，不替原unknown fence断言；cgroupConfigured:false、可选browser-use MCP缺playwright cli启动失败日志保留，不升browser/MCP/cgroup认证。B已读原resources及原stores/transcript范围，C亦已实读原JSONL/result/log/resources并接受具名资源边；不要求重复远端同绿。

不属于新增必需M的限制：memory capture为advisory void、flush/持久确认仍草案；opaque/媒体/child来源不足按不可重建profile明确missing reason；live-only实体冷读incomplete；AX6残锁无自动cleanup、before-commit unresolved拒绝且0send；Workflow无内置Gateway选型；F1/Windows/旧sidecar为用户明确排除/暂缓。D平台和E各Hook executor按原组报告，不重复创建B ledger。B零远程provider调用，费用剩余额度未知不推算；09只修改两项已登记R4的原writer生产路径，无共享安装/lock改动、无commit/push/deploy。全局R5由协调依据具体回执决定，不自签whole-protocol PASS。协调确认本域有限交付可结束后，B实际调用update_goal返回status=complete，tokensUsed=3519403、timeUsedSeconds=7385；此状态仅对应B本轮有界目标。
