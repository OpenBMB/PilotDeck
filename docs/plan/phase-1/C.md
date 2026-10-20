# 阶段1 C 组实施记录

状态：进行中，未验收。仅 M12–13/P0-15–18 模型事实与统计；配套 P0-28 provider 准备/P0-30 适用裁决。不启动阶段2/联合验收/开放搜bug，不提交部署，不写共享dist。实际 worktree `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，保留已有 staged/unstaged/untracked 工作。

## 实际 goal 与规则

第一步 get_goal 返回旧审核 objective“继续完成 C 组 M12–M13 与 X04/X05/X12 模型侧审核，保持未通过结论，继续真实 provider/ACP/Gateway 权限、durable accounting、部署门禁；只更新审计文档和证据，不修改生产代码、测试、构建或部署。”，status=paused，tokensUsed=21718170/timeUsedSeconds=59362。前轮已按用户修订标准完成审查，六文档/逐条矩阵/28问题关联/原始门禁保留，因此本次按明确授权 update_goal complete 成功（并非实现验收通过）。随后 create_goal 成功，status=active，目标为本组 P0-15–18 实现、定向验证、P0-28/30准备、唯一writer/跨域待协调、完成后停止；未设预算、未改模型。旧审核状态更新仅在工具，不修改历史审核台账。旧目标累计约16小时29分；非本轮实现耗时。

适用 `/Users/a1/.codex/AGENTS.md`、本仓库 `AGENTS.md` 与用户Global Execution Discipline；docs/src/tests内未找到嵌套AGENTS。使用execution-discipline；按仓库Google TypeScript/Clean Code相关规则保持类型明确、清理owner清晰、最小改动。项目要求Node >=22.13 <23/pnpm10.32.1，执行前核对当前与pnpm嵌套版本，不安装/改锁文件。

## 来源、子项及依赖

| 子项 | 阶段0唯一来源/原问题 | 交付与验证 | 依赖/当前处置 |
| --- | --- | --- | --- |
| P0-15 prepared/signal/deadline | [work-items:148–156](../phase-0-work-items.md#p0-15)，C P13/P16–19、B-X04-001；X04/ME replacement/communication | prepared旧代或明确拒绝；judge/materialize/budget原signal/deadline；默认装配有效；取消不新增attempt | P0-10装配边界消费前待E；域内纯signal/原generation检查可独立推进；B请求准备、E公共签名分别协调 |
| P0-16 attempt/stream | [158–166](../phase-0-work-items.md#p0-16)，C P01/P03/P06–09/P11/P12/P15；X05/X12 | 每发送一个attempt/terminal；snapshot独立sink；未next/return/abort/retired实际drain；终态pull不重发 | P0-08/15；已明确registry清理/lease修复无需等待retry裁决；跨域dispatcher/sink接线待E |
| P0-17 usage/cost/stats | [168–176](../phase-0-work-items.md#p0-17)，C P02/P04/P10/P21、M13.b.2 | 保留provider/estimated/unknown、未发送不虚构；按输入校准；迁移保留append；live/cold/取消一致 | P0-16；取消聚合与calibration policy归B，nativeCost投影归A；retry/settlement/scope/role只阻断关联部分；Anthropic初值与统计已证问题可独立准备 |
| P0-18 auxiliary集成 | [178–185](../phase-0-work-items.md#p0-18)，C P14/P20/P23–25；UNI01/04/05/Memory | judge/summary/title/suggestion/Memory/public host各call/attempt/usage/cancel scope，无第二账本 | P0-16/17；入口writer按各领域协调，C提供统一模型服务，不擅改入口 |
| P0-28准备 | [环境准备](../phase-0-work-items.md#p0-28) | 工具链、provider可用/缺失/未核实与下一动作 | 2026-10-20新增授权覆盖旧阶段准备限制：仅用已有合法配置/已授权环境做P0-15–18最小真实provider验收；不购买/部署/扩矩阵，跨host或不明资源先列具体依赖；旧迁移原件缺失不冒称存在 |
| P0-30裁决 | [M1裁决表:72–89](../milestone-1-reliable-and-traceable.md#p0-30逐项裁决与阻断对象) | 两端条款、现状、建议、阻断对象、验收条件 | retry/settlement/scope/role为待裁；emptytools/Responses归阶段2的P0-19，不启动编码变更 |

## 唯一 writer 文件登记

以下文件属于明确分配的 prepared/provider、attempt、usage/cost、stats 域；登记后可实施，每次实际修改与测试结果续记，不代表整份候选清单都会改。

| 具体文件 | P0/职责 | 当前实施状态 |
| --- | --- | --- |
| `src/model/providers/ModelInvocationProviderRegistry.ts` | P0-16 未启动stream lease、retired generation drain；P0-15 generation查询/明确拒绝 | lease/drain已改；可选generation由Router/adapter消费，旧无能力实现未认证 |
| `tests/model/providers/model-invocation-provider-registry.spec.ts` | 对应registry生命周期/替换/未next测试 | 当前11项通过，含native Google原SDK清理与retired/shutdown组合 |
| `src/agent/modules/llm/routerModelInvokerAdapter.ts` | P0-15 prepare signal/旧代检查；P0-16/17 attempt接线 | 消费E可选generation声明，原port能力固定代次、变化/消失拒绝；旧无能力未认证 |
| `src/agent/modules/llm/hostModelInvokerPort.ts` | P0-15既有context.signal传递materialize；P0-16 close错误确认 | 原port内浅复制能力/deadline及close确认已改；B插件消费与E公共接线未交付 |
| `src/agent/modules/llm/modelExecutionDeadline.ts` | P0-15已有operationDeadline的本地取消scope | 新登记；仅内部helper，不新增Port/wire字段或导出入口 |
| `src/agent/modules/llm/hostModelModule.ts` | P0-15消费E已批准materialize第三可选context | C模型adapter唯一writer登记；仅中间wrapper转传，不改公共签名 |
| `src/agent/modules/budget/hostModelBudgetPort.ts` | P0-15方法级signal保留 | 现有options.signal入口/返回取消门禁先修；传输client可选abortSignal仍待E公共兼容协调 |
| `tests/agent/modules/C-phase1-model-facts.spec.ts` | 本组新增定向模型/budget端口回归，避免改共享测试 | 当前36项，含unknown、budget门禁、清理聚合、三参context、context/options mutation及dispatcher接线；分批全部通过；budget在途传输尚未接线 |
| `tests/agent/modules/llm-model-port.spec.ts` | P0-15既有成功路径夹具期限修正 | 登记C唯一writer；只改过时固定deadline为相对未来，不弱化专门deadline断言 |
| `src/model/streaming/streamModel.ts` | P0-16每发送terminal、Google清理/attempt事实 | SSE提前return terminal/Google清理已改；逐发送accounting待裁 |
| `tests/model/streaming/C-phase1-stream-lifecycle.spec.ts` | P0-16 SSE/Google提前return、abort与清理失败/排空 | 当前20项通过，含complete/JSON、SSE及Google原失败+cleanup错误保留；仅现有audit记录格式 |
| `src/model/providers/anthropic/stream.ts` | P0-17初始input/cache usage合并 | 待读/可独立 |
| `tests/model/providers/C-phase1-anthropic-usage.spec.ts` | 初值/最终output、取消与多delta | 待建 |
| `src/agent/modules/llm/accountingModelInvokerPort.ts` | P0-17未发送估算/已知用量/settlement消费 | stream deadline与cleanup usage已改；本轮只在已有usageSource形状内修复无输出/用量证据仍估算的问题；身份政策待裁 |
| `src/router/RouterRuntime.ts` | P0-15 generation/deadline消费；P0-16/17 attempt/usage；P0-18 judge服务 | 已消费批准的可选getter；execute同步接纳并在物化后/acquire前复核；usage/冷账仍待交接 |
| `src/router/tokenSaver/classifyAndRoute.ts` | P0-15/16 judge原signal、watchdog实际cleanup | 07:42分配C唯一writer；保留原三次额度/timeout fallback，取消与cleanup门禁已实现 |
| `src/router/stats/TokenStatsCollector.ts` | P0-17统计写失败/迁移/retention明确差距 | 独占迁移/锁失败传播/先保存后聚合已改；schema不变 |
| `tests/router/C-phase1-stats-persistence.spec.ts` | migration/append/冷读及竞争受控回归 | 当前15项通过，含独立进程迁移/持锁竞争、混合retention、IO重试及cleanup组合失败；非断电/冷settlement保证 |
| `tests/router/C-phase1-router-facts.spec.ts` | P0-15 judge取消/原deadline/watchdog、generation；P0-16 P01显式sink缺scope拒绝、与snapshot独立 | 当前24项通过，原generation/watchdog已修；fixture及受控drain，非真实provider |
| `src/storage/invocationStorage.ts` | P0-16 P08 raw sink冷重投/冲突 | 08:13总表批准且A.md明确释放后C独占；仅sink/helper/import已改，snapshot逐字保留 |
| `tests/model/streaming/C-phase1-sink-replay.spec.ts` | P0-16 P08 raw sink冷重投/冲突回归 | 当前16项通过，原3失败转通过；含独立进程冷重投、JSON/pending/坏尾/锁/IO，非冷结算 |
| `docs/plan/phase-1/C.md` | 本组交付记录/协调请求/验证结果 | 当前唯一文档写入 |

## 待协调公共边界/跨域请求

1. E writer：`src/agent/modules/protocol.ts`/`AgentTurnCapabilities.ts`及materialize签名，`sidecarDefaultModuleDispatcher.ts`模型terminal/close/重复pull分支；`createLocalGateway.ts`显式sink/workspace scope、composition与公共host入口。C不写这些文件。建议保持API v2：已有signal走callModule execution context，materialize加可选context/取消参数；deadline沿已有operationDeadline，不新增wire必需字段。需E/协调会话明确唯一签名后C适配。
2. prepared generation：先评估用现有runtime generation能力/固定provider lease还是执行前明确拒绝旧prepared；如需扩展公开ModelRuntime/AgentRouterRuntime接口，先记录可选能力、旧实现默认行为与生命周期，不自行新增必需方法或改变wire。
3. attempt/settlement：provider发送事实到M13需要单一逻辑call与每次attempt身份；保持旧可选字段兼容、不从raw/observation补造扣账；retry owner/settlement冷查询待P0-30裁定后由公共类型唯一writer接线。sink重启去重如涉及持久格式/文件锁先列具体方案。
4. B writer：Loop/请求准备、`modelCalibrationPolicy.ts`、取消usage合并、summary入口；A writer：nativeCost投影与title/suggestion入口；Memory/public-host生产入口由协调指定owner。C不擅改。统计scope fallback/role模式未裁前保持公开行为。

协调由原会话轮询此文件，无需发送跨会话消息。等待仅阻断关联子项；先做现有接口内registry释放、方法signal、Anthropic初值和统计源码/用例准备。

### 2026-10-19 实施增量与具体交接

- 当前恢复后实际 `get_goal` 返回 null，不能用摘要中的 active 当作当前工具状态；随后按原有界范围重新 `create_goal` 成功，active，无预算/模型变更。旧审核历史与累计记录不改。
- P0-16 registry 已实现未启动 return/throw/abort 释放、retired generation 收集和 shutdown 失败传播。额外验证 provider 的 return 仍 yield 时 lease 保留到最终 done，避免清理未排空就 dispose。`model-invocation-provider-registry.spec.ts` 当前9项通过。
- P0-15 Router adapter 已传原 abortSignal 给 decide，并在 prepare 入口、异步决定后和物化后检查取消；不会在已取消准备后继续物化/发出prepared。新增 `C-phase1-model-facts.spec.ts` 4项；连同既有 llm-model-port 14项及registry共27/27通过，source/stub，非真实provider/transport验收。deadline/materialize原signal跨层仍未完成。
- P0-17 migration 已采用同目录临时完整文件 + `linkSync` 独占发布，EEXIST保留新journal且不备份旧来源；发布失败保留旧来源并清理临时目录。无新持久schema；失败仍沿既有best-effort构造语义，不宣称durable确认完成。新增迁移竞争/失败/冷读3项，连同既有model-usage3项6/6通过。首次测试2项因测试清理误用mock.restore失败，改为mock.mock.restore后通过；保留本记录。retention无锁fallback问题尚未修复。
- `streamModel.ts` SSE finally已补提前return审计terminal；Google迭代器提前return/terminal/abort会await实际return并排空、传播清理失败，finally补terminal；超时后迟到初始化iterator也须回收。新增stream lifecycle 5项通过。既有invocationStageBarrier与retry一轮共40/40通过（新增late-init前4项），后续包含late-init的6文件组合44/44通过。均为source/SDK fixture；未声明远端计算取消或真实SDK资源验收，sink append仍异步未改为持久确认。
- **Anthropic具体协调请求**：当前canonical usage无累计/增量标记；Router/compat accounting/zeroUsage保留最后一笔（快照），assembler却逐笔相加。直接发start+combined delta会使assembler重复计数，延迟到final则取消前丢初值。建议明确usage为每attempt累计快照，Anthropic state保留start input/cache并与delta字段合并、每次发完整快照；assembler改为字段替换/保留未提供字段，并处理跨attempt的边界。请求协调确认现有CanonicalModelEvent语义及唯一writer：`src/model/streaming/assembleModelMessage.ts`、`src/router/retry/zeroUsageRetry.ts`，以及B取消聚合如何消费；无新wire必需字段。未获协调前不自行改公共事件含义或写上述未登记文件。
- P0-17 retention独立修复登记：沿现有 `.retention.lock`，超时/IO错误明确抛错，取消无锁append/clear降级；observe仅在持久append成功后更新内存，clear先持锁清盘后清内存。没有新文件格式/方法，错误不再静默伪装成功；普通无retention的append IO失败同样可见。`C-phase1-stats-persistence.spec.ts` 增加锁竞争/失败后内存冷读一致性用例。历史clear策略待裁只约束公开是否允许clear，不阻止已允许clear时防覆盖。
- 后续修正migration发布失败语义：错误向构造调用方传播，避免失败后创建空journal使未来永远跳过旧记录；旧来源保留、临时文件删除、下一次重试成功恢复。相应测试已更新，stats两文件8/8通过。构造/observe/clear的持久IO错误可见是本次行为变化；调用方可能收到错误，不声称业务结果可由统计反推。混用retention和非retention writer、stale lock恢复、partial write/fsync与跨重启settlement仍未交付。
- Host model端口已在原有materialize context上传signal并拒绝迟到取消响应；close throw/ok:false/缺closed确认均传播，主错误和清理错误以AggregateError保留。C-phase1-model-facts9项与既有llm-model-port14项23/23通过；dispatcher重复close/terminal reentry与真实stdio/TCP双端仍待E交付。
- 定向TypeScript命令（未输出dist）：`pnpm exec tsc --noEmit --pretty false --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --esModuleInterop --skipLibCheck --jsx react-jsx --types node tests/agent/modules/C-phase1-model-facts.spec.ts tests/model/providers/model-invocation-provider-registry.spec.ts tests/router/C-phase1-stats-persistence.spec.ts tests/model/streaming/C-phase1-stream-lifecycle.spec.ts`。首轮暴露本次iterator上下文类型、Google fixture类getter与resolvedFrom字面量问题，修正后exit0；不冒称全仓编译通过。

### 18:14实施登记：unknown完整性及模型装配交接

17:43方案已批准，E的ModelInvocationAccounting/Gateway/SDK可选completeness及原映射已实读到位，无类型阻塞。本轮C唯一writer登记：`src/router/stats/TokenStatsCollector.ts`、`src/router/RouterRuntime.ts`、`src/agent/modules/llm/routerModelInvokerAdapter.ts`；测试`tests/router/model-usage.spec.ts`、`tests/router/C-phase1-transport-accounting.spec.ts`及新增`tests/router/C-phase1-unknown-accounting.spec.ts`。原记录集合生成global/hour/session/model/role完整性，当前unknown无金额，不估零；历史来源缺失只计legacyUnknown，原金额保留小计。Router实际发送全部进入原stats，adapter原结算返回completeness；不改usage累计/冷logicalCall格式，不写E公共文件。get_goal实返blocked，未调用resume/recreate/complete，按显式继续指令推进实现。

### 全项目catch日志补齐：C范围登记（2026-10-19）

本横向任务按`docs/plan/phase-1/catch-logging.md`登记C实际writer范围：`src/model/**`、`src/router/**`、`src/telemetry/**`、既有C owner `src/storage/invocationStorage.ts`，以及 UI 生产源码 `ui/src/**`（含维护中的 StaffDeck vendor）、`ui/server/**`、`ui/shared/**`、`ui/public/sw.js` 和 `ui/vite.config.js` 注入的首屏脚本；测试只随生产改动补必要定向验证。C不修改A的其余`src/storage/**`、B的`src/agent/**`（已有C模型文件除外）、D的`src/network/**`/工具目录、E的`src/cli/**`/Gateway/composition/web/SDK。文件既有owner优先，跨组发现只交记录。

新增C内部日志helper登记为`src/telemetry/catchLog.ts`：结构化写stderr，记录operation及可用的session/run/operation/invocation字段和规范化错误摘要，不记录请求、凭据或完整业务输入；预期取消/探测使用debug，降级/清理使用warn/error。错误检查、context遍历、JSON构造及stderr写入全部位于保护范围内；失败只尝试一次固定stderr文本，终端失败不递归、不覆盖原异常。逐文件清单、原处理、日志级别、已覆盖/剩余原因和验证结果在本节后续追加。

实际goal工具状态仍为`blocked`，本项是独立新增日志授权，不resume/complete/recreate原goal。

### 19:14 readCompleteResponseText cleanup来源交付登记

总表19:14批准C在`src/model/streaming/streamModel.ts`原`readCompleteResponseText` cleanup catch使用同目录本地来源helper；新增路径先登记为`src/model/streaming/cleanupErrorSource.ts`，跟随测试`tests/model/streaming/C-phase1-stream-lifecycle.spec.ts`。helper仅按对象身份标记cleanup原错误和最终`AggregateError`，`isModelCleanupFailure(error: unknown)`对null/primitive及未标记普通`Error/AggregateError`返回false；不依message、AggregateError类型或errors/cause猜测，不改公共错误类、wire、持久格式，不扩其它stream cleanup。cancel-only保留同一原错误对象，read+cancel保留同一组成的`AggregateError([primaryError, cleanupError], ..., { cause: primaryError })`，仅额外保留本地来源身份。A可直接消费该本地导出判断非取消cleanup来源；非对象throw不标记，仍按原错误组成传播。get_goal保留实返blocked，不resume/complete/recreate。

本轮实际交付：`markModelCleanupFailure<T>(error: T): T`只将对象/function身份写入模块私有WeakSet并原样返回；`isModelCleanupFailure(error: unknown): boolean`只识别同一边界标记对象。read失败+cancel失败分别标记cleanupError和最终aggregate，primary不标记；cancel-only标记并原样抛出cleanupError。A应直接导入该函数判断，不复制标记结构或按message/cause/errors/type猜测。定向命令`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec --test-name-pattern='complete marks|ordinary provider|JSON response cancellation' tests/model/streaming/C-phase1-stream-lifecycle.spec.ts` **7/7通过，exit0，0 skip/todo**；同入口严格ES2022/NodeNext/noEmit和scoped diff-check通过。仅本地Response/ReadableStream fixture，不证明真实provider释放、取消成功或网络socket已关闭。get_goal实际仍blocked，未resume/complete/recreate；无共享dist、提交推送部署。

### P0-10 交给E的模型领域装配声明（18:14三分支补齐）

以下沿原第75节声明，以当前`ProjectModelRuntimeBundle.stage`、`ModelInvocationProviderRegistry`与`ModelRuntime`真实源码为据，E已获构造文件唯一writer；C不改该文件。

| 实际选择分支（按优先级） | contract/provides/requires/state | 生命周期、能力与限制 |
| --- | --- | --- |
| modelInvocationProviderFactory | 返回`readonly ModelInvocationProvider[]`，每route提供stream/complete/getCapabilities/getMultimodal/getProviderProtocol/getProviderBaseUrl，可选dispose；工厂依赖snapshot，route id唯一。Registry权威state为providerId→generation、active/retiring/disposed、activeLeases；不含Context/Transcript/stats权威 | bundle拥有注册provider的释放，register后ready；dispose拒新acquire并等待active及retired drain，再执行provider.dispose。metadata/多模态仅来自实际provider getter。工厂可在返回前取得外部资源，当前签名不含预创建声明/rollback句柄，不能证明任意注入工厂内部已在创建前校验或失败资源已释放；Registry当前register仅验证非空providerId/重复，不反射验证全部方法。不推定支持逐发送callback、远端强制取消或持久settlement |
| modelFactory（仅未选provider factory时） | 返回完整`ModelRuntime`，提供同名六方法但getter带providerId；依赖snapshot，内部provider/缓存state完全归调用方，bundle只持借用model引用；本分支bundle原registry仍存在但未注册provider，不把空registry当model权威 | 调用方拥有全部runtime生命周期；bundle.dispose只释放自己空registry，不调用借用model的dispose/drain。ModelRuntime无dispose/ready/stop/drain必需合同，因此只能声明borrowed、生命周期由caller管理，不能声称bundle控制实际在途调用/替换generation/释放。不能由函数存在推断provider能力或真实transport accounting |
| native（以上两工厂均未选） | 逐snapshot.config.model.providers创建`createNativeModelInvocationProvider`并注册；providerId与parsed配置id一致。提供上述六方法，依赖parsed provider config、streamModel/complete及其网络/SDK选项；config/model metadata是配置投影，registry generation/lease是原权威state | bundle拥有registry，native对象无长期资源dispose方法，单调用stream/complete持lease直到实际finally关闭；request signal合作取消、迭代器排空、结构化逐发送callback和unknown保留来自现有native实现。模型能力/多模态取配置getter；不据此宣称实际服务、远端取消或durable sink已认证。native无额外provider.dispose是当前实现事实，不代表所有provider无资源 |

三个契约均**没有源码声明的数字contractVersion或port version**；不得填2/v2冒充模型版本，wire v2是独立边。若现有ModuleAssemblyRecord必填非空version，E可如实用`unversioned`作为“未声明版本”状态标记，不能把它当已认证版本匹配；外部严格版本需求必须失败或标缺口，不能静默通过。implementationId应指向真实选中factory/native实现，未取得外部工厂身份时写明caller-supplied/identity未声明，不猜版本。scope为该project generation，provider间可parallel、同route单active generation；替代分支仅显式选择，不是自动fallback。原观测sink可缺省，tracking=incomplete必须保留；所有分支均不提供Context/Transcript/账本持久owner。E应在调用选中工厂/创建native前校验可知的host选择声明，factory返回后再验证真实route事实；当前旧签名不能提供未知实例创建前的完整声明，此限制须保留，不能伪报全面验收。

真实替换边为 `ProjectModelRuntimeBundle.stage → ModelInvocationProviderRegistry.register/replace → createModelRuntimeFromProviderRegistry`，Router另可使用 `createRegistryRouterModelInvocationPort`；旧完整modelFactory由调用方拥有生命周期。现有contract是ModelInvocationProvider（无已声明数字version，不伪称v2）；Module Protocol wire维持v2。scope为project generation，route id在该scope唯一，generation由Registry分配；provider拥有协议/模型metadata及网络调用，Registry拥有route lease/drain，Router拥有路由/策略，M13 observer拥有stats，不接管Context/Transcript。

必需能力为stream/complete/getCapabilities/getMultimodal/getProviderProtocol/getProviderBaseUrl；dispose可选（无资源时），不能从无dispose推已释放。每模型能力来自当前provider声明，不替E猜安全能力。register同步校验、ready后可acquire；replace先发布新代并排空旧lease；shutdown拒绝新工作，等待active与retired，再聚合dispose失败。已启动stream绑定旧代；prepare尚无可用generation公开能力，不能声称其旧代绑定已实现。观测provider.attempt.started沿原logicalCallId/requestId/attempt，仅启用invocation sink时存在；缺sink标tracking incomplete，日志不是结算权威。公共manifest未确认前本声明是交接资料，未接入生产装配验收。

### P0-28 准备及P0-30适用裁决

本轮顶层和pnpm嵌套node均v22.23.3，pnpm10.32.1；source runner/tsx、Google SDK fixture可执行，不安装依赖。只读 `ssh -o BatchMode=yes -o ConnectTimeout=10 jinan40 'curl --silent --show-error --max-time 10 http://127.0.0.1:8000/v1/models'` exit0，目录返回Qwen3.5-27B/vllm/max_model_len131072。仅证明该时刻SSH及模型目录可达，未发生成、不证明Anthropic/Google真实凭据或真实调用/取消。下一步在对应接线完成后由里程碑协调安排定向真实provider验证；不重跑历史审核脚本或使用已删除临时原件当当前证据。

| 待裁议题/两端精确入口 | 当前行为与建议（均未批准） | 仅阻断对象/验收 |
| --- | --- | --- |
| retry owner：`docs/architecture/agent-runtime-internals.zh.md:244/252` provider层retry；`docs/agent-loop-development-sop.zh.md:134–136` agent step边界；ME `module-entity-contract.zh.md:130/193/610`唯一owner/方法声明 | streamModel/Router/Loop都有重试层；建议明确provider传输attempt与Loop恢复额度，实际发送逐笔、unknown先查；备选禁用内层需评估既有continuation兼容，不能本组自行裁决 | P0-16/17/18逐发送账及retry接线；每层额度、attempt身份及unknown规则有明确批准和定向证据 |
| settlement身份：ME `:48/217/221/611`逻辑身份/恢复/确认层级；现有`ModelInvokerPort.settleInvocation`仅prepared/context易失snapshot | 当前WeakMap只能原prepared查询；建议沿领域logicalCall关联持久确认，未知不补零，不能用新request重扣；备选声明不支持冷恢复须由合同裁决 | P0-16/17冷结算；同身份重复、异内容冲突、重启unknown均可区分 |
| session scope fallback：ME `:140/217/221` scope和同源查询；C M13.c.2查询矩阵 | 建议显式scope来源/缺口，缺session不冒作project结果；当前公共形状调整待E/协调 | 仅P0-17查询相关部分；缺session/同名跨project/显式project一致，未知不推零 |
| role/disabled预算：ME方法预算、C M13.a.2；`agent-loop-plugins.zh.md:11–13` minimal仍保留宿主预算 | stats disabled仍有provider消耗；建议将统计启用、预算执行和usage来源分开；未发零/未知发送不凭estimated说已消耗 | 仅P0-15/17相关政策；模式×角色×发送阶段矩阵批准后验证 |

上述条目沿既有P0-30，不写全局裁决台账、不修改权威协议，不将其当实现授权。Anthropic语义、prepared generation可选能力、budget client信号公共类型与auxiliary统一服务签名的协调请求保持待处理。P0-18尚未交付，不以这些独立修复替代整组完成。

### 本次交付结点（仍未验收）

最新stream lifecycle扩为9项：OpenAI/Google在request_started后取消时再次检查signal，实际send/stage均0；complete/stream读取HTTP错误体失败也各有一次transport_error终态。与既有stage barrier/retry合跑45/45通过（chunk11b63e）。新Host adapter检查与原llm-model-port合跑23/23（40268b），registry9项通过，stats两文件8/8（783b35），既有Router invocation-accounting7/7（ba078b）。这些共92个不同测试用例，均source/fixture或本地临时文件，不是92项真实provider验收；此前重复运行不累加。最终上述4个新增/变更测试入口的noEmit定向类型检查exit0（6f6cd1），scoped diff --check通过。无共享dist、commit、push、部署或历史审核台账修改。

追加P0-17接线：RouterRuntime的stats observe失败时仍在finally执行原onAttemptAccounting回调，保留该次provider usage/cost；新增6th stats用例通过（45ac3b），模拟完整provider SSE已报告5tokens/.04后stats拒绝，流原错误可见、关闭后settlement仍为1条provider attempt/.04。不是持久统计恢复或业务terminal成功证明。当前不同测试用例累计93项，重复复测不累加。

仍未完成：P0-15 generation/deadline/budget公共接线和B浅复制身份；P0-16内部发送attempt对齐、sink与snapshot分离、dispatcher重复close/terminal pull及冷恢复；P0-17 Anthropic与取消usage一致性、未发送估算/校准、持久结算及scope/role政策；P0-18 judge/summary/title/suggestion/Memory/public host统一模型服务。上述独立修复不能关闭整项门禁。E已在E.md读取C请求但公共签名未交付；不越过唯一writer边界。get_goal最后确认active，无complete/paused/blocked操作。

## 验证与停止条件

续轮推进：上一轮为代码/验证实质进展。实际goal仍active；总表尚无公共签名裁决。B已明确请求合法浅复制继承context，本轮在C原host端口以私有symbol携带不透明capability token，token→context仍仅原端口WeakMap持有；同端口spread有效、structuredClone或跨端口拒绝，不按猜测的字符串ID恢复。B的plugin计算帧必须保留原合法prepared能力，外部插件仍只见冻结数据。另在C内部helper消费原operationDeadline：prepare/judge、materialize、stream按原绝对时间构造取消scope，关闭后清理timer；不重算新的期限、不添加公共字段，不依赖retry裁决。对应测试仍写C-phase1-model-facts。

同轮P0-17追加登记：所有collector（含无retention）沿同一既有retention.lock写/clear，使用短期开启append而不保留可能被rename失效的fd；否则无retention writer可写到compaction旧inode。仅文件内部实现、不增加持久schema；支持当前代码的混合配置collector，旧进程二进制不受本次代码保护。测试在C stats文件增加混合配置及锁竞争。

续轮验证落盘：模型事实16项、既有llm-model-port14项、Router invocation-accounting7项、stats persistence7项、model-usage3项合跑47/47通过（6fff7f）；两个C新增入口的strict noEmit类型检查exit0（a08072）。初跑既有14项因成功路径固定deadline已过期而失败，成功夹具改为未来60秒后通过；专门过期断言保留。新cleanup用例初版错误地期待对已进入finally的generator调用return后仍执行余下finally，改为迟到正常事件触发wrapper取消、随后return实际yield并排空usage。测试类型隐式any已修正。Host原绝对期限覆盖prepare/materialize/stream，通用accounting只包装stream，prepare保留原Host绑定以避免提前移除原signal监听。只有合作式取消/实际close确认的路径才有排空证据，未声称任意远端任务已终止。

P0-17下一步在已登记accounting wrapper内保留unknown：没有有效provider usage且没有输出内容时，不凭prepared输入或request_started框架事件构造消耗，不调用价格估算；已有输出的兼容估算保持。沿现有usageSource/可选usage/cost字段，不新增公共事件或持久schema，不将此局部修复当逐发送attempt完成。对应失败、空流、框架事件和部分输出用例写入C-phase1-model-facts。

该unknown增量已完成：新增6项，连同compat accounting5项及Router accounting7项共34/34通过（61446c）；strict noEmit首轮因新error夹具缺必需code失败，补齐夹具后exit0（2867f0）。没有输出/有效usage时不调用估价器，usage/cost均unknown；有效零值和部分输出估算的原兼容用例仍通过。单条兼容attempt记录只表示此兼容层覆盖，不能证明实际发送次数。

收到07:10 UTC协调解锁：E已获公共materialize optional execution context/dispatcher唯一writer，C等待准确签名后适配。C现状/建议：现有签名`materializePreparedRequest(prepared, request)`，建议第三可选`context?: ModelExecutionContext`；旧二参调用继续读取原port capability绑定，显式context不能替代capability或绕过原deadline/signal，scope需与原prepared一致。E决定唯一签名与本地/wire映射后登记，C修改自己的Host/Router adapter，B修改消费者。B保留本地spread中的enumerable symbol token；JSON/structuredClone副本不具备能力，外部冻结数据不可用于恢复原capability。default routed budget+plugin的联合消费尚未验证。

预算独立增量登记：在现有`evaluateRequestBudget(request, options)`方法入口与await返回后检查`options.signal`，覆盖预取消不发module call、调用期间取消不接受迟到预算。不增加`HostBudgetModuleClient`字段，不把这两个门禁冒充在途transport取消；后者建议E协调可选`abortSignal?: AbortSignal`本地execution option，绝不进wire payload。对应2项写C-phase1-model-facts。

预算门禁增量已实现。C model facts24项+既有model-port14项38/38通过（8ac9f3），strict noEmit exit0（8ed9bd）。signal仍未传给底层client，不能据此声称远端预算工作已停止。

### P0-30收敛：确切冲突与最小选择（未批准，不改语义）

下表替代上文宽泛的“政策待裁”作为本次交接入口；保留上文历史准备，不向全局台账写裁决。依据当前文件原文/现有代码核对，没有再运行同类provider探针。

| 议题 | 两端确切条款与分类 | 最小选择及影响 | 纯实现缺口/仅阻断范围 |
| --- | --- | --- | --- |
| retry owner | `agent-runtime-internals.zh.md:244/252`明确M12.b为“发送及provider层重试”；`agent-loop-development-sop.zh.md:134–136`明确adapter不复制retry且“retry保持在agent step boundary”。ME `:130/307–308/610`要求唯一owner、unknown先查询。这是同一模型调用scope的直接文字冲突，不能把两层业务重试自动解释为已批准。 | 选A（建议）：M12唯一决定可证明未执行/幂等的传输attempt，M06只决定新step恢复，分别声明额度且不重复恢复同一失败；需修正SOP绝对措辞。选B：全部retry由M06决定，M12每执行只发一次；需关闭/迁移streamModel和Router内层策略，并修正Runtime说明。两选均保留原logicalCall与各发送attempt，unknown不盲重发。 | 内层已报告usage丢账、snapshot与accounting混用、无发送仍估算都是实现缺口，不需要用户选择“是否保留事实”。只有retry owner/额度和其对应接线等待选择。 |
| settlement冷身份 | Runtime `:259/263`规定每调用accounting、settled map每turn释放；ME `:48/221/611`要求逻辑身份/恢复声明并区分返回与持久确认。前者规定缓存生命周期，后者没有要求所有方法均可冷恢复；未发现两条互相禁止的条款，是能力/保留范围缺合同，不是已证明冲突。 | 选A（建议）：阶段1实现同一领域账的持久logicalCall/attempt查询与幂等，缓存仍按turn释放；需协调可选持久字段/旧记录unknown和唯一查询Port。选B：明确阶段1settlement只在原实例关闭后可查，重启旧账返回unsupported/unknown；这是缩减当前计划“旧结算查询”交付，必须由协调/用户批准，不能称恢复已完成。两选均禁止重执行补账。 | 当前WeakMap/dispatcher Map易失是实现现状；raw receipt可读不是结构化结算恢复。只阻断冷查询/保留与相关持久字段，不阻断已报告usage和close后一次结算。 |
| session scope fallback | ME `:140/221/392`要求scope、查询路由及缺口真实；`ProjectRuntimeRegistry.ts:1282–1296`缺session bucket取project并返回scope=project；`:1320–1322`也报告project，但models仍按缺失session查询。没有条款明确要求必须fallback或必须拒绝，是缺失行为合同与当前两query不一致，不是规范互斥。 | 选A（建议）：明确给sessionKey却不存在时只报告该session缺失/unknown，不退project；未给sessionKey仍查project。选B：允许退project，但两query必须返回实际project数据并明确requestedScope/actualScope及fallback原因（公共字段由E协调）。 | “返回project标签但缺session数据”的不一致需修，不能把空models当project零消耗。E拥有Registry/Gateway输出，C提供原stats查询；只阻断该query的缺失scope行为。 |
| role/disabled预算 | `agent-loop-plugins.zh.md:11–13`只规定minimal保留宿主预算；Router `config.enabled=false`是另一个scope/config，`RouterRuntime.ts:596–630`走passthrough，`:715–724`的subagent预算在另一分支。ME `:193/490`要求预算/额度及归属声明，没有规定router.disabled等于禁用宿主预算。先前将minimal与router.disabled列成直接冲突不成立。 | 最小选择仅为Router专属subagentMaxTokens：选A（建议）router禁用只停路由增强，该显式额度仍执行；选B该额度只在router启用时执行，文档声明，宿主预算照常。stats.enabled仅控制持久统计，不能改变provider usage事实，两选均如此。main是否受subagent额度不另加新政策。 | method signal、返回迟到门禁、disabled调用仍需可记账是实现缺口，已独立推进；不等role政策才修。仅Router专属额度在disabled分支的产品含义待选择。 |
| usage累计/增量 | `canonical.ts:274–281/309`只有数值字段，没有snapshot/delta规定；ME `:490`禁止重复累计，Runtime `:264/272`要求缺值不伪造。assembler `:99–100/194–209`相加；Router `:779–780`、compat wrapper及zeroUsageRetry `:30–31`取最后一笔；Anthropic `:34–48`忽略start usage。这是消费者语义不一致/合同空缺，没有两条规范分别规定增量和累计。 | 选A（建议）：同一attempt每个usage为累计字段快照，未提供字段保留，request/attempt边界分开，跨attempt由accounting相加。选B：每个usage为增量，provider归一化先做差分，所有消费者相加，边界明确。不能只改Anthropic发两帧。任一选择均需E/模型领域owner确认contract版本/旧adapter兼容方案（ME `:213`语义改变需版本处理），C尚未授权切换。 | start input/cache丢失为明确实现缺口，但其安全修复依赖统一消费者语义；等待后只改登记provider文件及获分配assembler/zeroUsage文件，不新增平行账。取消聚合归B，冷投影归A/E。 |

P0-18准确调用链补充：`src/agent/modules/context/durableContextRuntime.ts`只是recorder bracket/delegate，不直接执行summary模型；真正发送在`src/context/compaction/CompactionEngine.ts:384–442`的`options.model.stream(request, signal)`，目前只返回最后usage，未有call/attempt settlement。请求协调明确该文件与其生产构造点唯一writer（当前不写）；C可提供统一模型调用adapter并经原ModelInvokerPort prepare/stream/close/settle，不在Loop另建账。需给summary独立logicalCall/parent operation、原signal/deadline并把原accounting交M13 consumer，不能把普通turn账代表summary。具体公共参数由E协调，CompactionEngine只改接入端而非压缩策略。B消费端仍等待此交付；未声明P0-18完成。

P0-16后续独立修复登记：已登记`accountingModelInvokerPort.ts`的finally当前在primaryFailed时吞掉iterator.return和settle错误。本轮保留主错误并聚合实际清理/结算失败；只有一个错误时仍抛原错误，不改变usage/retry/settlement身份语义。对应组合失败用例仍写本组C model facts测试。

该finally修复完成：model facts26项+compat accounting5项31/31（802efa），strict noEmit exit0（66b3fb）；主错/return错/settle错三者保留，清理失败时已报告.2仍可读，不能将清理失败冒作drain成功。

E准确签名已实读：`materializePreparedRequest(prepared, request, context?: ModelExecutionContext)`，第三参数host本地/旧二参兼容。Host适配登记：原capability/scope仍必需，显式context核对session/turn/run及已存在operation身份；取消同时受原signal和显式signal约束，deadline取原与显式绝对期限较早值，沿既有payload.context转传，不新增wire必需字段。Router adapter当前本身不提供materializePreparedRequest（由原composition提供），不凭空增加第二物化策略。对应联合dispatcher/本地scope与期限测试写C model facts，不写E测试。

三参Host实现新增5项取消/scope/较早期限用例，连同compat与既有model-port50/50（cc1432）；初轮noEmit发现Host本地导出类型仍为二参，已同步E批准签名后exit0（3753a4）。`hostModelModule.ts`中间materialize wrapper仍只转二参，本轮登记并补齐。B最新已交付本地默认budget/plugin消费5项、顺序联合106项通过；B也保留并发下C Router15ms期限在进入route前到期导致drain=false的1次失败。该C测试改用测试时钟，在route listener就绪后推进原绝对deadline，以验证实际drain而非机器调度速度；不放宽生产deadline或断言。

中间wrapper和确定性时钟修复后，C model facts32项+B request preparation5项+既有model-port14项+compat accounting5项并发合跑56/56通过（5db198），两入口strict noEmit exit0（28a95f）。随后只新增一项实际Host adapter→生产dispatcher→createHostModelModule→materializer测试，验证scope/原signal/绝对deadline到达且无生成，1/1通过（4a1c49），strict noEmit exit0（420a9a）；当前C model facts共33项，不将重复运行累计为新增验收。该dispatcher测试使用同进程Module client，不是stdio/TCP/HTTP或远端取消证明。E恢复context以宿主input identity为准，不能把Host本地较早期限测试当旧peer已消费新期限的证据。

当前剩余的unknown实现缺口具体化：Router `:779–802`仍对无usage、无输出的stage/stream失败估算prepared输入；stats `observe`又无条件计价。原`RouterStatsRecord.usageSource`已支持unknown且usage可用空对象，但`costSource`只有`legacy_unknown`而无当前unknown，聚合输出也把缺失token/cost归零。请求协调最小兼容方案：既有可选usageSource保留unknown，当前未知cost不填，cold/live aggregate给完整性缺口而非成功零；若需增加可选costSource枚举/完整性字段，由E公共writer协调旧reader和持久版本。C不以legacy_unknown冒充当前未知、不只修callback却让stats仍虚构。此处为实现/兼容交接，不要求用户选择是否允许伪造消耗，也不全局阻塞其他独立工作。

本续轮最后goal实读active；没有complete/paused/blocked操作。P0-15的Host三参及B本地能力消费已有定向交接，prepared generation与budget传输仍未交付；P0-16逐发送及sink/snapshot/冷身份、P0-17usage统一/Router未知/冷结算与scope政策、P0-18统一辅助服务仍未完成。五项P0-30只有retry确定为直接条款冲突，其余按上表缺合同/实现不一致处置。无新增provider探针、shared dist、commit/push/deploy、历史审核修改。

### 续轮P0-17 retention失败原子性（实施前登记）

上一goal轮有代码/测试进展，本轮实际goal仍active。已登记`TokenStatsCollector.ts`的`pruneExpiredRecords/compactRetainedRecords`在rename前发布内存，失败后可能不再触发重试；内部`readStatsRecords`吞IO错误为空列表，可在读取失败时将journal覆盖为空。只修该持久迁移/retention职责：仅ENOENT表示空文件，其余read错误传播；临时文件成功替换后才发布retained/data/recent，失败清临时文件且保留重试资格。新增受控read/rename失败与重试/独立cold读测试于已登记C stats文件；不新增schema、不改retention政策或其他owner。

P0-16 P01域内独立修复登记：`RouterRuntime.execute`当前只有sink与workspaceId同时存在才传invocation，否则静默忽略显式sink。沿原`ModelRequestError`明确拒绝“有sink但缺/空workspaceId”，在passthrough和enabled两分支之前执行，不依赖snapshot开关，不从session/project猜造scope，不增加API或改变retry额度。回归写新登记C router facts：两个模式缺scope均零provider调用；显式scope但无snapshot配置有stage/terminal，sink原样到provider。

P0-16 P08 sink重启去重具体方案请求（`src/storage/invocationStorage.ts`当前未分配写入，不抢A的snapshot）：建议C唯一写`JsonlInvocationLogSink`段及新C sink测试，其他snapshot实现只读。同现有scope/path下以requestLogId查原JSONL事实（不另建权威账），append时原path独占锁覆盖读取/比较/追加，同内容重投返回原确认、异内容抛明确冲突；stage的pending只表示已接纳未确认，cold重stage不得覆盖不同请求或已终态，pending孤儿保留unknown且不自动重发。JSON结构/旧reader保持兼容；锁冲突/坏尾/IO失败显式拒绝，不静默清理未知pending或假设跨重启已执行成功。需协调确认同ID比较字段（完整终态含时间还是允许retry重建时间）与锁/旧进程兼容范围后实现，不与settlement持久账混成同一能力。当前raw sink已有进程内Set去重，但只按ID忽略冲突；仅raw幂等修复不等M13冷结算交付。

retention失败原子性实际结果：新增read/write/rename失败重试与cold IO四项，连同原7项stats和3项model-usage共14/14通过（735d0f），strict noEmit exit0（3b290e）。P01四项初跑均通过，但联跑旧Router provenance回归1/2失败：原context显式写入`runtimeCorrelation:undefined`与可选字段缺省不一致；在同一C streamAttempt构造点改为有值才携带，不改旧测试断言。此字段只是缺省结构修复，非新增身份语义。

P01修正后两文件6/6通过（7a2b95），strict noEmit exit0（8acda5）。P08新增raw sink回归3项实测0/3（4f957c）：fresh实例相同终态得到2行而非1；同/新实例异内容均未拒绝。无todo/skip，不改已有sink实现或弱化断言，等上文唯一writer/兼容方案交接后修；本组已不把原冷去重缺口只写成无测试的等待。

P0-17后续独立修复登记：`accountingModelInvokerPort.ts`兼容估价器异常目前跳过snapshot发布，已报告usage因此无法settle。仅在既有fallback计算内捕获估价错误，保存已知usage/原provider状态、cost unknown，随后按现有finalizationErrors传播；不吞错误、不从缺价格推零，不改变native settlement失败规则。新用例写C model facts，检查费用异常后保留provider usage和重复settle。

估价失败保留usage已实现；model facts34项+原compat5项39/39通过（962934），strict noEmit exit0（701ab8），原provider完成状态与估价错误分别保留，费用unknown而非补0。

P0-15 generation精确公共请求：现有`RouterModelInvocationPort.getProviderGeneration?(providerId): number | undefined`已由registry adapter提供，`RouterRuntime`/`AgentRouterRuntime`未透出。建议E协调这两类型同名可选只读能力，RouterRuntime原样委托；C adapter在prepare完成固定provider+generation（本地symbol/WeakMap能力，不入wire/opaque公共字段），stream前generation不一致或已消失抛`prepared_provider_replaced`，不调用execute。旧不支持generation实现保持现行为且声明replacement未认证；无route replacement能力的静态ModelRuntime不伪造generation。C Router.execute/物化的同步检查到registry.stream acquire之间无await，仍需验证异步路由后绑定及替换窗口；如允许在途old scope而非拒绝，则由registry持有lease，不能用数字检查冒充lease。该最小方案选择任务已允许的明确拒绝，不新增第二registry。等准确公共签名后修改C已登记adapter/runtime；`AgentRuntimeDependencies.ts`由E公共writer分配后修改。先在C router facts增加真实Registry→Router→adapter热换失败回归，保留当前失败。

generation回归实测0/1（047cb5）：replace旧代disposed后，原prepared没有拒绝并调用新provider；strict noEmit exit0（373bcc）。只做这次确证，不重复同类探针；对应公共请求/文件如上，不能以fixture类型通过冒充代次绑定完成。

P0-15同文件独立补齐：Host prepare当前将调用方context对象直接留在私有WeakMap，调用方可在prepare后修改run/signal/deadline改变原绑定。本轮在prepare进入时浅复制context，固定身份/绝对期限和原AbortSignal句柄（signal本身仍可被原controller取消）；不克隆host对象到wire、不改变metadata所有权。用同组测试验证后续context改写不能换run或取消源，迟到取消仍拒绝。

上轮验证补录：Host context mutation及估价失败两个定向用例2/2通过（566a2f）；C model facts35+B request preparation5+C stats11+model-usage3+Router invocation2合跑56/56通过（faea97）。最新strict noEmit exit2，仅见A所有的`src/session/events/SessionRuntime.ts:236` TS2352（NonNullable<Result>转PromiseLike<unknown>）；未改A文件，不能称最新类型检查通过。上述56不包括仍失败的sink三项和prepared generation一项。

本轮恢复get_goal实测active；上一轮仅检查点答复，没有代码或新增证据进展，本轮重核README/E未见sink、generation、usage等新增批准，不重复跑原失败探针。当前node22.23.1、pnpm10.32.1、pnpm嵌套node22.23.3，均在支持范围。

P0-17失败保留补齐（实施前登记）：`TokenStatsCollector.ts`的compact临时文件unlink失败会在finally覆盖原write/rename失败。仅在原compaction中收集主错误与临时文件清理错误，单错保持原对象，多错AggregateError；未成功发布仍保留原内存和重试资格，不改schema、retention政策或锁恢复合同。回归继续写`tests/router/C-phase1-stats-persistence.spec.ts`，覆盖write/rename与cleanup同时失败、原journal/live保持及解除故障后重试。

本补齐先回归2/2失败（04fbb8，原主错被cleanup覆盖），实现后stats13+model-usage3共16/16通过（9019bf），strict noEmit exit0（151a39）。受控双错仍保留原journal/live aggregate，解除mock后成功重试和cold读；并非stale lock或断电恢复保证。

P0-15 Router context核对：`routerModelInvokerAdapter.ts`已在await decide前创建deadline scope，后续materialize门禁使用捕获的deadline.signal，未再次从可变context取signal；decide参数也在await前构造。因此Host的context存储缺陷不能直接套用Router prepare，本轮不做无行为效果的浅复制或添加镜像测试。stream与prepared原scope绑定仍随既有generation/执行上下文协调请求处理，不自行改公共身份语义。

本轮C/B/E局部消费复验：C model facts35+B request preparation5+E dispatcher7合跑47/47通过（591707），三个入口strict noEmit exit0（362066）。E测试覆盖terminal重复pull、重复close共享drain/失败、active pull与cleanup yield、legacy stream及dispose中prepare；这是当前同进程source/fixture证据，不是全部真实transport/provider或P0-10生产装配验收。A先前TS2352在当前这次编译未再出现，保留上轮失败记录，不把旧错误继续报告为当前阻塞。当前改动scoped diff --check exit0（142df6）。

本轮仍未完成：sink三项和prepared generation一项原失败仍保留，未获公共写入/签名协调前不重复同探针或越界；usage累计/增量、Router unknown兼容形状、逐发送attempt/冷结算、budget传输取消及辅助入口统一事实仍按上述精确请求待交接。E的assembly公共接口已读取，但ProjectModelRuntimeBundle生产接入尚未获本组writer分配，不以manifest存在替代接线。goal保持active，本轮已完成统计错误保留实现和适用定向验证，没有complete/blocked/paused操作。

续轮P0-15 budget原signal引用（实施前登记）：上一轮为统计代码/定向验证进展，本轮get_goal仍active，README/E无新增公共批准。已登记`hostModelBudgetPort.ts`在await后再次读可变options.signal，可被调用方改写为新signal绕过原取消。方法入口捕获signal，入口/返回门禁均使用同一引用；仍只传serializableOptions，不擅加client字段。对应mutation回归写C model facts，验证原signal取消/新signal未取消时拒绝迟到成功结果。不是在途transport停止证明。

budget mutation回归首轮0/1（dd361c，缺少预期拒绝），固定signal后C model facts36+B request preparation5共41/41（83b89d），strict noEmit exit0（6af4c4）。

P0-15 judge取消准入（实施前登记）：C已登记`RouterRuntime.ts`的decide在resolveCustom之后直接进入classifyAndRoute，原signal已取消仍可新增judge调用；judge返回后也直接写sticky/emit decision。只在decide入口、custom await返回后及judge await返回后核对原signal（顶层先固定input引用），拒绝迟到结果和后续准入。不改classifyAndRoute三次重试政策/timeout、公共签名或调用账语义。回归写已登记C router facts：预取消无custom/judge；custom等待期间取消不启judge；judge忽略取消返回成功后不发布decision。直接judge API内部重试等待/timeout排空仍请求准确writer，不能以外层门禁声称已修全部judge生命周期。

judge三个回归首轮0/3（ba4c19），修复后连同sink四项7/7（8ad49f），未包含仍失败的generation项。追加验证登记：同C router facts以真实Router→classifyAndRoute→judge provider fixture消费adapter原绝对期限，用受控cleanup gate证明prepare在judge实际退出前保持pending且不发布decision，不以stub decide原期限测试替代此链。

本轮实际验证结点：judge取消+原deadline/drain+sink四项8/8（56dc47），既有tokenSaver/session-custom-router/router-model-invocation三文件12/12（407744）。类型检查首轮发现新tokenSaver夹具缺必需judgeTimeoutMs（bd9d50），补齐5000ms配置后C router facts+model facts两个入口strict noEmit exit0（d04ec4）；预算及Router scoped diff --check exit0（b13388）。这8项明确以name pattern排除仍失败的generation项，不能报告C router facts全文件绿；sink replay三项也未重跑/未修。原期限由adapter生成取消scope到真实Router/classifyAndRoute/judge fixture，gate释放前prepare未settled，释放后原DEADLINE_EXCEEDED且decision事件0；仅合作式本地排空证据。

judge剩余精确writer请求：`src/router/tokenSaver/classifyAndRoute.ts`及拟建`tests/router/C-phase1-judge-lifecycle.spec.ts`目前未分配C写入。建议分配C，仅捕获原abortSignal、在每次complete之前及await之后核对、用可取消delay代替重试前固定sleep；watchdog触发后先取消并等待原request promise退出/保留清理错，再发布fallback，不改变三次额度或失败分类。现有Promise.race可先fallback而原complete尚在清理，直接classifyAndRoute预取消亦会调用complete；上述是源码明确的剩余生命周期缺口，不宣称新增实测失败，不把Router外层门禁当内部修复或统一调用账完成。公共judge call/attempt/settlement接线仍待原P0-18方案协调。

本轮get_goal active，实际推进为budget原取消源固定、Router judge取消准入与期限排空定向证据。未获批准的共享文件不写，未改retry/usage/settlement政策，无新增provider探针/共享dist/提交推送部署；整体完成条件仍未满足。

续轮定向验证登记：上一goal轮为budget/Router实现与验证进展，本轮实测goal active；README/E仍无sink/generation/usage/judge内部writer批准。仅在已登记`tests/router/C-phase1-router-facts.spec.ts`补P0-15 judge自身watchdog生命周期失败回归：真实Router/classifyAndRoute，500ms watchdog取消后原complete进入受控cleanup，prepare在cleanup完成前不得发布fallback/decision或settled；解除gate后才结束。与上一轮外部operation deadline不同，不重复同失败探针；本轮不写未分配的classifyAndRoute。

该watchdog回归实测0/1（8a754b）：取消已送达但cleanup gate未释放，prepare已完成并发布fallback decision；strict noEmit exit0（209fc3）。当前C router facts为8项已通过、generation/watchdog两项已知失败，不报告全文件绿。

P0-16已登记stream owner实际drain补齐（实施前登记）：`src/model/streaming/streamModel.ts`的readCompleteResponseText finally使用void reader.cancel并立即releaseLock；完整请求及JSON streaming降级可在body实际cancel仍pending时返回。仅在该helper等待原cancel promise完成、清理reader lock并保留主错/cleanup错，不改provider retry/usage/持久格式。定向fixture继续写`tests/model/streaming/C-phase1-stream-lifecycle.spec.ts`：complete与stream-JSON在原signal取消后等到受控body.cancel结束才settled，取消+cleanup拒绝两错可见；不冒称真实远端计算停止。

body cancel回归初版4/4失败（0883ad）发生在reader尚未锁定body之前，修正fixture为pull后等一个setImmediate并确认body.locked；准确复现4/4失败（f25750），均原owner在cleanup gate前settled。改helper await cancel后4/4（211b62），完整C lifecycle13/13（aa5d95）。正常cleanup保留原取消对象，cleanup拒绝为AggregateError含原取消与清理错误，gate前无审计terminal，gate后一次aborted；仍是本地ReadableStream fixture，不是官方provider/真实远端释放认证。

body cleanup最终适用验证：nonStreaming/invocationStageBarrier/streamModelRetry三个既有文件66/66通过（56bc03），C lifecycle+router facts两个入口strict noEmit exit0（9bab6c），scoped diff --check exit0（03079b）。未把已知router facts两失败当通过。

收到用户07:42协调交接：`src/router/tokenSaver/classifyAndRoute.ts`归C唯一writer，允许修已复现watchdog等待原judge cleanup，不改retry/usage/settlement/fallback政策。登记该文件P0-15/16及`tests/router/C-phase1-router-facts.spec.ts`原watchdog失败回归；实现保留原request promise，watchdog触发后先abort并await其终结再沿原timeout fallback，原catch分类/三次额度不变。generation可选getter方案已批准，等E准确依赖声明后改C RouterRuntime/adapter；不自行写AgentRuntimeDependencies。

judge内部同步补齐原signal入口/发送前/返回后检查及可取消的原1000ms retry等待，不改次数、间隔或failure分类。对应直接classifyAndRoute的预取消、迟到成功和retry等待取消测试仍写C router facts（测试跟随新分配实现owner）；watchdog不同cleanup异常聚合交原telemetry，产品仍原timeout fallback，不新增公共返回字段。

generation准确交付已实读：E.md及`AgentRuntimeDependencies.ts:67`均为`getProviderGeneration?(providerId: string): number | undefined`。实施前登记C的`RouterRuntime.ts`同名可选方法只在原modelInvoker具备能力时委托；`routerModelInvokerAdapter.ts`在decide后、materialize前固定provider generation并在物化后复核，用私有symbol token+原port WeakMap保存本地关联，同port spread保留、structuredClone/跨port无绑定明确拒绝。有getter却无当前代拒绝，不伪造静态代次；stream首次执行前比对原代次，变化/消失抛`prepared_provider_replaced`且execute零调用。getter缺失旧实现仍兼容，明确未认证replacement。回归扩大C router facts原generation测试，覆盖未替换正常、替换/卸载、materialize窗口替换、本地副本和旧无能力。同步检查到Registry.acquire之间无await，不把数字检查称old lease；已启动lease继续由registry排空。

07:42交接实施结果：watchdog等原request cleanup的既有失败转通过，直接judge预取消/迟到响应/retry等待取消新增3项通过。原generation真实Registry→Router→adapter替换失败转通过；加7项本地能力/物化/卸载/旧实现兼容，当前C router facts20+C model facts36+B request preparation5共61/61（099e87）。较早C router facts13+tokenSaver8共21/21（c733a9）；未将重复运行累计为新增用例。类型检查先全通过（b8a128），新fixture添加后捕获不完整AgentRouterRuntime转换（265bdc），按现有局部stub模式显式unknown转换，不改生产类型。

sink下一次协调的精确文件/兼容选择：请求C唯一writer整文件`src/storage/invocationStorage.ts`，但实际diff限定`JsonlInvocationLogSink`及其私有比较/锁helper，保留A已改snapshot所有内容；若A仍需写该文件，先由协调分配写入时间窗，不能分段同时写。测试唯一writer仍`tests/model/streaming/C-phase1-sink-replay.spec.ts`。建议同内容定义为完整JSON数据结构（含scope、requestId/attempt/body/outcome/startedAt/completedAt；忽略对象key顺序，仅undefined缺省按JSON语义）；不同时间也视冲突，禁止重新构建终态冒充原记录。沿原path `.lock` 排他读取/比较/append原JSONL，不新建权威账；已有完全相同terminal原样幂等，异内容明确冲突，旧行缺字段不补猜。stage使用同path锁和原pending文件，重复相同stage保留、冲突拒绝、terminal后同请求不覆盖终态，孤儿pending仍unknown不重发。坏尾/IO/锁占用显式拒绝，旧不遵循锁的进程不在兼容并发保证；不按TTL偷活跃锁，崩溃遗留先显式busy，恢复策略单独交接。JSONL/pending旧格式保持、无新必填字段/API v2不变。本方案仅raw审计重放幂等，不代表M13冷settlement、持久append屏障或完整跨进程恢复已交付。三项已证失败不重跑，等上述范围/比较规则协调后实施。

本轮最后类型检查两个C入口exit0（31993最终返回），生产scoped diff --check exit0（7ab744）。C router facts20全部当前通过；sink replay三项仍原失败且未改。generation仍需继续覆盖execute内部同步扩展回调（requestMaterializer/tokenMeter/policy）在adapter检查之后、registry acquire之前触发replacement的窗口，不能仅以无await声称任意扩展回入都原子；该窗口仅涉及C已登记Router/adapter内部，不等待另一个公共getter。下一轮沿原能力绑定推进，不新建registry或持有未经声明的旧lease。P0-17 usage/unknown/冷结算及P0-18辅助账仍未完成，goal active。

generation execute窗口现继续实施登记：原RouterRuntime.execute改为同步接纳wrapper捕获当前selected provider generation后返回原async generator；每次物化/能力/预算/policy同步回调之后、打开stream之前再次比对原代次，在attempt accounting启动前拒绝，避免虚构已发送attempt。无能力旧实现不捕获/不伪认证；正常已acquire流由Registry原lease保护，fallback/retry策略不改。回归在C router facts以实际Registry及requestMaterializer触发replace（enabled/disabled两分支），要求prepared_provider_replaced/new provider sends0。

execute窗口实际测试：enabled分支覆盖before-stream/execute-materialize/before-first-pull，disabled覆盖before-stream/before-first-pull（disabled本来不调用requestMaterializer，未伪造该窗口）。原request materializer替换后发新代已被拒绝，未改变fallback额度。阶段性三文件26/26（28a1ba），strict exit0（c8096b）。当前C router facts24项；最终五文件C facts36、B preparation5、router facts24、tokenSaver8、router invocation2共75项验证结果见下条。此处保留前次“下一轮窗口未覆盖”的历史记录，以本条实际实现为准。

最终五文件75/75通过（07192f），C router facts/model lifecycle/model facts三个入口strict noEmit exit0（f19f88），scoped diff --check exit0（164f2d）。均source/fixture/本地stream，非真实provider、跨进程冷结算、所有旧peer或部署验收。原sink三项失败保留；sink writer/比较规则待下一次协调。预算client取消、usage统一/Router unknown、逐发送冷账、calibration及summary/title/suggestion/Memory/public host统一调用事实仍未完成；不以本轮generation/watchdog修复关闭整个P0-15–18。goal继续active，无complete/blocked/paused，无提交推送部署。

续轮P0-16原SSE owner清理（实施前登记）：上一goal轮为代码/验证进展；本轮get_goal active，公共sink/usage边界尚无新增批准。已登记`streamModel.ts`的readServerSentEvents在abort callback启动reader.cancel后丢弃promise，finally再次cancel并吞错，不能证明等待首次cancel实际完成。改为本reader共享一次cancel promise，abort/return/finally均消费同一结果，finally释放reader lock；主读取错误与不同清理错误聚合，不吞清理失败。测试仍已登记C stream lifecycle，覆盖提前return/abort的受控cancel gate和cleanup拒绝；不改retry次数/usage事件/持久格式，不声称真实远端取消完成。

SSE四回归首轮0/4（c11b15）：return正常路径其实已等待cleanup但未releaseLock，return cleanup拒绝被吞；abort两个路径在首次cleanup未完就settled。修为共享一次cancel promise并释放lock后，C lifecycle17+既有nonStreaming/invocationStageBarrier/streamModelRetry66共83/83（455f21），定向strict noEmit exit0（78299最终返回）。只精确报告各首失败断言，不将return正常格误说成原来不等待。

本轮生产generation装配只读核对：`ProjectRouterRuntimeBundle.stage:70–73`默认`useModelRuntime=false`通过现有createRegistryRouterModelInvocationPort注入原modelProviders，已具备C新getter委托；`useModelRuntime=true`旧整runtime分支走兼容适配，无getter时不声明replacement认证。未修改该E/cli装配文件，未据源码核对宣布实际Gateway旧peer或全部装配验收。当前SSE改动scoped diff --check exit0（c8437c）。

本轮未完交接不变：sink准确文件/完整JSON比较/原path锁方案已在上节，仍待唯一writer时间窗与规则确认；usage快照/增量、Router unknown公开兼容、持久logicalCall/attempt查询、calibration实际输入关联及辅助调用统一服务仍需对应协调，不把这些全部等同一个政策问题。body/SSE清理与generation局部通过不能替代上述实现。本轮goal保持active，前轮及本轮均有实现/验证实质进展，尚未达到blocked条件；没有任何complete/paused/blocked操作或提交推送部署。

续轮P0-16 Google错误保留（实施前登记）：当前get_goal仍active；上一轮仅检查点整理，无实现进展。本轮核对README/E后sink、usage与辅助入口仍无新增批准。沿已登记`src/model/streaming/streamModel.ts`及`tests/model/streaming/C-phase1-stream-lifecycle.spec.ts`，补Google读取/取消失败与SDK return/drain同时失败的定向回归，要求原错误和清理错误均可见、清理实际完成后再settled；仅修同一owner的错误保留，不变retry次数/分类、usage事件或审计格式。未获授权文件不改。

Google错误保留实际结果：新增取消后return直接失败、return yield后next失败、读取失败后return失败3项首轮0/3（16733f），均清理错误覆盖primary；原等待gate断言已经通过，不误报为drain提前结束。实现为每attempt捕获原错误/原取消，在SDK return/drain不同错误时抛AggregateError并保留cause；cleanup单独失败及相同错误仍原样抛出，retry判断/错误event不改。定向3/3（7a7ea2）。完整命令`env -u NODE_OPTIONS node --import tsx --test tests/model/streaming/C-phase1-stream-lifecycle.spec.ts tests/model/streaming/nonStreaming.spec.ts tests/model/streaming/invocationStageBarrier.spec.ts tests/model/streaming/streamModelRetry.spec.ts`实际85/85、exit0（31f36a），C lifecycle当前20项；此前83为历史运行记录，不用旧计数推算本轮结果。相同strict NodeNext/ES2022 noEmit检查C lifecycle入口exit0（06537f），scoped diff --check exit0（4d969f）。本地SDK/ReadableStream fixture，未发真实provider；sink三项原失败不重复运行。README仍仅07:42批准，usage/sink/辅助入口交接保持待协调，goal active；本轮代码和失败转通过是实质进展，不触发blocked。

续轮P0-17跨进程验证（实施前登记）：上一轮Google实现/验证为进展，本轮get_goal active。README新增仅A恢复文件分配，C公共sink/usage/预算/辅助入口仍未获新授权。沿已登记`tests/router/C-phase1-stats-persistence.spec.ts`补独立Node子进程迁移发布与新append竞争、真实进程持锁时append/clear拒绝及释放后恢复；仅验证已分配`TokenStatsCollector`的独占迁移/原journal锁，不改公共查询、锁恢复政策或新增持久owner。子进程exit监听在spawn后立即建立，失败finally释放受控gate并等原进程退出，不遗留运行会话。B新报durableContextRuntime迟到compaction bracket仍未分配C，不越界修复。

P0-17独立进程实际结果：两项首次2/2通过（22e0a4），无需生产修改。迁移进程在真实link调用前受控暂停，第二独立进程迁移并append，原进程恢复后不能覆盖；冷读legacy/appended各一次，原JSON仅备份一次、无临时残留。独立持锁owner仍活时另一进程observe/clear均ROUTER_STATS_BUSY、journal不变，owner显式close/unlink且退出后原collector能append，冷读2项。全C stats文件15/15（4a9edd），strict noEmit该入口exit0（bb1ea9），scoped diff --check exit0（ee7731）。首组合命令误用了不存在的`tests/router/model-usage-stats.spec.ts`，Node未报路径错误而仅执行15项，不能算既有测试已运行；随后用准确`tests/router/model-usage.spec.ts`单独3/3（6f0ed4）。当前合计18个不同用例，不重复累计两项定向运行。所有子进程已退出，未遗留live exec。这里只证明本地独立进程竞争/正常释放，不证明崩溃锁恢复、断电fsync、持续live跨实例aggregate同步或冷settlement。C公共边界仍无新增批准；本轮补齐实际跨进程验证是进展，goal保持active且未触发blocked，无提交推送部署。

续轮P0-16原owner组合验证（实施前登记）：上一轮独立进程验证为进展，当前get_goal active。README/E无C新公共授权；继续沿已登记`tests/model/providers/model-invocation-provider-registry.spec.ts`验证实际createNativeModelInvocationProvider→streamModel Google SDK fixture→Registry旧代lease。提前return及取消+cleanup失败两个场景，replace后shutdown必须等原SDK cleanup gate/最终yield排空，旧代dispose一次，原错误与清理错误可见；不改generation/retry/usage政策、不发外部provider、不写未分配文件。已知sink三失败不重复。

P0-16原owner组合实际结果（上轮结果补记）：native Google return/abort两个场景首次2/2（fed5f1），实际registry与C lifecycle两文件31/31（2614fd），registry测试入口strict noEmit exit0（2c2d0c），scoped diff --check exit0（14a8df）。gate前closing/retired/shutdown均pending、旧代dispose0；gate后最终cleanup yield排空、旧代dispose1，abort原错与清理错聚合且terminal后pull done。生产无需再改；当前registry11项、C lifecycle20项。仅原生adapter+SDK fixture，非Google远端释放/真实provider认证。

### 08:13 sink写入窗口接收（实施前登记）

已实读总表08:13批准及A.md:175明确释放`src/storage/invocationStorage.ts`整文件，C现独占该文件，仅改JsonlInvocationLogSink与私有helper/import；snapshot源码保留。测试为既有`tests/model/streaming/C-phase1-sink-replay.spec.ts`，优先闭合3项已证失败，继而覆盖完整JSON/时间冲突、pending重复/冲突、坏尾和busy/IO拒绝。取消instance Set权威，原path `.lock`内读/比较/写原JSONL/pending；相同事实幂等，异内容冲突、未知不补猜。锁遗留显式busy、不TTL抢占；append成功后pending删除失败仍报错，再重投只清理不重append。原API及格式不变，raw审计修复不代表冷结算。durableContextRuntime归A，不改。下表待授权sink行现由本节取代，本轮已获下一可执行动作，不再沿旧无进展计数累加。

### 当前推进边界核对（本轮早前无实现进展，第1轮；后获08:13授权）

当前get_goal仍active；上一轮31项组合验证属进展。本轮只补交付记录并复核实际源码/README/E，没有新实现或新验证，不把协调文件轮询当live process等待。独立域内修复及适用定向验证已推进至上列结果，剩余项均存在准确边界依赖；不宣称完成，也不靠新增无关fixture延续工作。当前连续无进展计数1，未达到blocked三轮阈值。

| 未完子义 | 当前源码/实际缺口 | 所需下一交接（此前方案仍有效） |
| --- | --- | --- |
| P0-16 sink冷重投/冲突 | 此行早前缺口已在08:13批准窗口修复，结果见下节；原失败历史保留 | raw sink交付完成；不等于M13冷结算或终态持久屏障 |
| P0-16/17逐发送/unknown/usage | Router enabled finally仍无usage就估算prepared input并计价；disabled无fallback直接streamAttempt、不发结构化attempt callback。Anthropic仍忽略message_start usage | retry owner/额度逐项裁定；确认统一usage与unknown cost/完整性兼容方案；分配assembler/zeroUsage及公共声明writer。已报告内层usage不可丢，但当前缺逐发送交付接口，不能把外层单attempt估算当最终实现 |
| P0-17冷settlement/calibration/scope | accounting和adapter仍WeakMap易失，原公共accounting knownCost求和缺失成本归0；实际输入/attempt校准消费归B，query scope归E | E/协调明确持久logicalCall/attempt查询与unknown完整性公共兼容，由原M13 owner接线；B/E消费准确交付，不新建store |
| P0-15 budget在途取消/装配 | HostBudgetModuleClient仍仅serializable call；ProjectModelRuntimeBundle未消费公共assembly记录 | 协调本地可选transport abortSignal及旧client行为、具体构造点；生产manifest入口由协调唯一分配，不擅改CLI公共装配 |
| P0-18辅助调用 | summary仍在CompactionEngine直接model.stream，只留最后usage；judge仅修生命周期，未进统一结算；title/suggestion/Memory/public-host入口归其他owner | 协调CompactionEngine及生产构造点writer、统一ModelInvoker prepare/stream/close/settle参数与原M13 consumer，A/B/E按所属入口消费。完整取消/deadline/call/attempt/accounting不由文档替代 |

真实provider目前只完成P0-28目录可达准备，未运行里程碑联合验收；不以缺真实provider为理由重复已证探针。没有live exec或已确认运行job可等待；协调会话意图/文档不是verified wait。仅协调者轮询C.md，无跨会话消息授权，未发送消息。下一轮先核对上述具体交接，有新增授权即实现；否则按同一阻塞条件累计，三轮且无可推进项时才设blocked。无complete/paused、提交推送部署或共享dist输出。

### 08:13 sink实际交付

已删除instance Set去重；stage/append沿原JSONL path `.lock`独占读取完整JSON数据并比较，key顺序/undefined按JSON语义归一化，时间/scope/body/attempt等差异明确INVOCATION_CONFLICT。stage相同pending幂等，冲突拒绝；terminal存在时stage明确INVOCATION_ALREADY_TERMINAL，不能以stage成功放行重发。append匹配pending的原request字段，只允许响应/终态字段从pending变为terminal；相同terminal重投不append，pending清理失败可重试且不重复终态。坏JSON、缺身份、无换行尾明确INVALID，旧字段不补猜，已有冲突行不repair；锁占用/遗留BUSY，IO传播，不TTL抢锁。原stage fsync保留，append仍非新durable barrier；没有新账本/store/公共必填或API版本变化。

原3已证失败在实现后3/3通过（fa1f5f），不再报告当前失败。扩大13/13（2c3967），加独立进程冷重投后与既有staging32/32（969528），再加legacy缺字段/冲突历史与坏pending后两文件34/34（13dca1）。最终准确命令`env -u NODE_OPTIONS node --import tsx --test tests/model/streaming/C-phase1-sink-replay.spec.ts tests/model/streaming/invocationStageBarrier.spec.ts tests/agent/runtime/trace-store.spec.ts` 39/39、exit0（19ced5），C sink当前16项；不是把多轮重复结果累计。两独立Node进程分别重投相同事实/冲突时间，均正常退出，最终journal一行；是本地跨进程冷重投，不是并发压测、断电或M13冷settlement。

严格noEmit覆盖storage生产文件、sink/stage两个入口exit0（73dc13）；scoped diff --check exit0（84d5b9/3bbdf1）。写前保存`WorkspaceSnapshotInput`至文件尾的原源码，写后完整字符串比对相同；未计算校验和，A既有snapshot内容未改。仅sink/helper/import有新增生产diff。直接消费者中trace-store已复验；runtime-subprocess需独立built入口及E-observation历史审核不在本次扩大执行范围，未冒称全仓/所有consumer通过。durableContextRuntime没有改动。

08:13窗口实现及适用定向验证已交付，本轮从早前等待转为实质进展，连续无进展计数清零。C暂保留整文件唯一writer，后续A snapshot需求先协调重新分配，不能同时写；当前无正在修改或live exec。其余usage/unknown/逐发送/冷结算、budget传输与辅助入口仍按上表精确依赖未完成，goal保持active，无complete/blocked/paused、shared dist、提交推送部署。

### sink交付后续轮核对（连续无进展第1轮）

当前实测get_goal active；上一轮sink生产修复/39项验证为实质进展，旧无进展计数已清零。本轮重读总表08:13与E交接，无新的C公共方案/writer批准；准确源码核对仍为HostBudgetModuleClient:14仅request、Anthropic stream:34忽略start usage、RouterRuntime:621 disabled直通及:808–829无usage估算/结构化attempt、CompactionEngine:421直接model.stream、accounting/adapter WeakMap与knownCostUsd缺完整性。上述当前证据只确认原阻塞未变，不算新发现/进展，不运行既有通过测试或新增相邻清理fixture。

下一动作仍按上表逐项解锁：usage snapshot/delta及unknown完整性兼容与对应writer；逐发送/冷logicalCall/attempt领域查询和retry owner；budget可选transport signal及生产装配writer；CompactionEngine/构造点与A/B/E辅助入口统一调用交接。sink不再列当前失败，durableContextRuntime由A独占。没有live session/job可作verified wait，无跨会话消息授权；本轮属于无进展第1轮，未达blocked阈值。目标全范围未完成，保持active、不complete。没有源码/测试新增或重跑，无共享dist/提交推送部署。

### sink交付后续轮核对（连续无进展第2轮）

本轮get_goal active；前轮只有原边界复核/状态记录，按无进展计。当前README仍仅08:13 sink授权，无C usage/unknown/逐发送/冷结算/budget/辅助入口新增方案或writer交接。B新增独立消费A compaction bracket的3/3证明原P0-06反例修复，不等于C summary模型入口统一账已交付；E更新主要为native恢复/替换及权限，未提供C待消费公共方案。现有精确方案/文件请求仍见上表与P0-30节，不发送跨会话消息、不重复通过/失败探针、不增加相邻用例。没有已确认live process可等待，也没有当前授权内可独立推进的主缺口动作；连续无进展2轮，未到blocked阈值，保持active且不complete。仅此记录变动，无生产/测试修改或验证重跑。

### sink交付后阻塞审计（连续无进展第3轮）

本轮入口get_goal仍active；已核对总表当前08:13/07:42/07:10授权及E最新交接，同一阻塞连续三轮存在。sink已完成批准窗口实现和39项定向验证，不再列失败；其余主缺口仍须公共兼容方案/唯一writer与跨域consumer交接：usage snapshot/delta、当前unknown cost/完整性、逐发送attempt及冷logicalCall查询/retry owner、budget在途signal与生产装配、CompactionEngine及A/B/E辅助入口统一调用。准确来源、最小方案、文件和owner均已列于本文件P0-30与未完表；当前不能以原有可选字段或易失WeakMap伪装最终交付。

前两轮无实现/新验证，当前复核仍无可独立推进主缺口动作；无live exec/job，文档轮询不是verified wait。按用户三轮阈值调用update_goal blocked，工具实际返回在下一条记录；不complete、不新建goal、不用新增相邻fixture替代剩余实现。仅C.md记录变化，既有dirty和sink独占writer保留，不提交推送部署/共享dist。收到具体兼容方案及对应writer交接后可继续，恢复时重新进行阻塞审计。

update_goal实际成功返回status=blocked（tokensUsed=2308119/timeUsedSeconds=5291），objective原文未改；这不是complete或暂停。本轮停止goal工作，等待上述具体边界交接。

### 用户retry裁决接续（2026-10-19，实施前登记）

已读取总表最新用户裁决和B.md最新11项交接，撤销retry owner待裁阻塞：M12拥有传输attempt，M06拥有新step恢复，分别限额，unknown不能换requestId/provider/step绕过。此前停止实现的接续结论作废；本轮实际get_goal仍blocked，无resume能力，不修改或虚报active，继续明确授权的源码工作。使用execution-discipline技能，不重复sink39项。

本轮唯一writer登记：既有C域`src/model/streaming/streamModel.ts`（complete/HTTP/Google发送与安全重试）、`src/router/RouterRuntime.ts`（streamAttempt及Router fallback/transient/zero-usage准入），新增C专属`tests/model/streaming/C-phase1-transport-retry.spec.ts`、`tests/router/C-phase1-transport-retry.spec.ts`。如需内部共用安全分类helper，限定新增`src/model/streaming/transportRetrySafety.ts`并在此登记；不写B Loop/recovery或E公共协议。不改usage snapshot/delta、冷结算格式。来源P0-15–17/M12逐发送事实与总表retry裁决；既有额度仅收紧安全准入、不增加次数。

实施顺序：先核对现有错误/发送/额度接口，以可证明未执行的原始连接失败为安全依据；超时/reset/读体失败/无终态/部分内容均保留unknown并禁止盲重发，不能以zero usage或无可见内容证明未执行。Router不得把M12耗尽的传输错误再包一层扩额。沿原signal/operationDeadline及原调用因果；实际发送数、raw attempt、已报告usage、额度耗尽、取消/deadline以source+fixture provider定向验证。逐发送accounting如确需公共扩展，列准确可选签名/旧调用兼容及E writer，不阻塞域内安全修复。

B交接消费：unknown直接/聚合/error-event及取消竞争已门禁；stream恢复2次最多3个step，显式maxTurns=2最多2个step，其他类别额度保持B既有值；surfaced rate-limit不由M06再重发。B当前两条attempt为注入结算，不能当C实际发送证明；C交付后B组合真实M12 source验证。单attempt calibration与summary统一调用仍独立未交付。

逐发送公共接线请求（准确最小diff，待协调/E确认，不阻塞当前安全修复）：`src/model/streaming/streamModel.ts`现有导出`ModelRuntimeOptions`增加可选`onTransportAccounting?: (attempts: readonly ModelAttemptAccounting[]) => void`。native在真实close/finally后一次回调完整逐发送数组（含未发送时空数组）；每项沿现有attemptId/provider/model/status/usage/usageSource/costUsd/costSource，不增wire/persistent必填，不改usage事件语义。preconnect失败usage/cost unknown；同一send的usage暂沿当前最后一帧合同，不宣称修复snapshot/delta。旧ModelRuntime/custom provider忽略新可选回调仍可用，但不能宣称coverage=attempts。

为旧reader不误标精度，`src/router/protocol/decision.ts`的`RouterExecuteContext`增加可选`onAccountingCoverage?: (coverage: ModelInvocationAccounting["coverage"]) => void`，native回调已交付则报告attempts（包括空数组），未交付只报告single_attempt_estimate；C `routerModelInvokerAdapter.ts`消费此信息后使用现有coverage值，不再将Router外层一笔标逐发送。Router禁用/启用两分支都接入同一路径，stats每send一次（未报告usage不估算），ctx.onAttemptAccounting逐项交原M13 consumer；不用raw sink查询替代accounting、不新建账。E唯一writer确认公共两签名及AgentRouterRuntime既有引用不需复制后，C写ModelRuntimeOptions/native/Router/adapter，E写decision.ts。如协调分配该公共文件给C则以明确登记为准；当前不编辑该声明。native实际send边界必须包含HTTP endpoint候选，目前已关闭shape/泛HTTP fallback盲探，避免一次raw attempt藏多个POST。Registry原样转传options，无wire扩展；旧peer不得补造逐发送事实。

已有额度实读：native provider.retry.requestMaxRetries/streamMaxRetries缺省2（最多3次），delay沿既有500ms/上限8000ms/jitter，complete默认无jitter；Router transient.maxAttempts缺省2表示最多2次额外重试、zeroUsage.maxAttempts缺省5表示最多5个外层尝试，fallback.maxFallbacks独立。当前安全修复不新增数值：native只接纳结构化preconnect失败；Router不对native耗尽错误再消费transient/zero额度，泛500/timeout/断流不盲发。Router未来若要替换native额度而非叠加，需另行明确配置映射，本轮不擅自采用2×3等乘积。Google当前依赖版本无httpOptions.retryOptions时直接fetch（node/index.mjs:13592–13611），生产client未传该选项；未凭SDK调用数宣称任意外部factory内部无重试。

受影响既有测试登记：`tests/model/streaming/streamModelRetry.spec.ts`、`tests/router/invocation-accounting.spec.ts`为C原实现测试，当前25项9通过16失败，具体是旧reset/空流/partial continuation重发、timeout code及泛server fallback预期与新裁决冲突。本轮按新裁决更新这些断言，不跳过/删除：安全backoff改用结构化preconnect夹具；未知单次发送保留partial/usage；确切拒绝的fallback计价夹具改为非retryable的明确HTTP模型不存在，不能用有usage的泛server失败当未执行证据。测试仍验证取消/费用/预算；原失败证据保留，不把它们误报为新生产回归已验收。

### P0-17/18具体兼容准备（待协调，非实现交付）

已消费E.md“C unknown公共兼容最小方案”准确位置，冷结算范围不缩减，不另造查询系统。当前provider源码行为：OpenAI每个chunk.usage原样归一发帧；Google每个usageMetadata原样发帧；OpenAI Responses只在response.completed发usage，response.incomplete丢usage；Anthropic message_start的message.usage不发，message_delta的usage原样发。normalizeUsage不做前后差分；assembler逐帧相加，Router/zeroUsage/summary取最后帧。这是现状，不是provider官方语义实证。建议统一为逐attempt累计字段快照，省略字段继承前值、实际attempt边界重置、跨attempt由原accounting求和；另一方案是全链delta+provider差分。两者均未批准，当前重试修复没有改任一usage帧合同。E需协调canonical.ts:usage事件可选`usageMode?: "snapshot" | "delta"`及旧adapter无mode处理，不能将无mode猜为snapshot并让旧assembler重复累计。安全过渡可选能力声明后仅新producer/consumer组合启用；旧无mode链保持旧行为并标未认证，冻结旧peer实证仍缺。

unknown最小类型diff采纳E提案供协调：`ModelInvocationAccounting`及stats aggregate加可选`completeness?: { unknownUsageCount: number; unknownCostCount: number; legacyUnknownCount: number }`；`RouterCostSource`追加unknown；金额缺省不计价，knownCostUsd/totalCost只为已知小计。E写`src/model/protocol/accounting.ts`、`src/gateway/protocol/types.ts`和`packages/sdk/src/types.ts`对应`PilotDeckInvocationAccounting/PilotDeckUsage/PilotDeckModelUsageRole`，C写`TokenStatsCollector.ts`及Router/adapter，E写`ProjectRuntimeRegistry.ts`原映射透传。新reader缺completeness必须视为未知；只有coverage=attempts且三计数0才可认证完整。旧宽松reader忽略可选字段只能读历史小计，不能宣称完整总额；严格enum/额外字段reader须原冻结peer实测。若仍向未升级展示提供裸numeric总额，应按能力/版本路由拒绝完整金额声明，不能仅加enum后称兼容解决。旧记录不补猜，legacy_unknown不代当前unknown。仍须协调批准字段/投影能力门禁；不改raw日志或冷logicalCall schema。

Compaction统一adapter建议准确签名（请求writer分配，未编辑）：新增C `src/agent/modules/llm/compactionModelInvokerAdapter.ts`，导出`createCompactionModelInvokerAdapter(port: ModelInvokerPort, onAccounting: (accounting: ModelInvocationAccounting, context: ModelExecutionContext) => void | Promise<void>): { stream(request: CanonicalModelRequest, signal?: AbortSignal, context?: ModelExecutionContext): AsyncIterable<CanonicalModelEvent> }`。第三参可选只保旧类型调用兼容，统一生产adapter缺context/原身份则明确拒绝，不生成假turn/run；port prepare/stream/实际return与drain/settle统一执行，最后原M13 consumer收到结算（含stream失败/取消已报usage），不在adapter建立第二账。清理与settle错误均保留，unknown不转换普通summary错误。

必要公共传播建议：`CompactionAutoCompactInput`与`CompactionInput`各加可选`modelExecutionContext?: ModelExecutionContext`（host本地，不进入CompactionBudgetProjection）；`CompactionEngineOptions.model.stream`增加第三可选context；summarize从run传原context。原`modelExecutionContext.operationId`必须来自A `durableContextRuntime.ts:72 recorder.nextCompactionOperationId()`这个已记录started的compaction operation，delegate前由A合并覆盖，不能拿engine compactionId或"compact"代替。每次真正summary生成独立invocationId，operationId保持原parent；full/emergency同parent但不同child调用，runId/deadline/signal来自原TurnRunner执行上下文，不能在C另造run。manual的原运行身份由A ManualCompactionController提供，不能猜turnId=runId。

生产修改点/owner清单：E公共声明`src/context/compaction/CompactionPort.ts`及CompactionEngine导出签名，B `compactionPolicy.ts`两tryAutoCompact调用传原input.execution；A `durableContextRuntime.ts`注入原operation、`ManualCompactionController.ts`传manual原run/期限、`AgentSessionRuntimeBundle.ts`复用最终selectedModelPort并提供原accounting consumer。需协调唯一writer给C：`CompactionEngine.ts`（仅模型接入/unknown传播，不改压缩策略）、`CompactionOrchestrator.ts`两个summary.run传context、`SessionContextRuntimeBundle.ts`替换"compact"直连、`ProjectSessionRuntimeBundle.ts`主/子agent两个SessionContext构造点接入最终端口resolver及consumer。这些文件当前未获写入权，不抢A/E。外部context/provider在sidecar时由E从宿主原operation恢复execution，本地signal/callback不进wire。已读生产构造顺序：Context先于AgentSession最终selectedModelPort创建，故需A提供闭包resolver（首次summary前绑定，缺绑定拒绝），不能在Project层另造Router adapter绕过外部model port。需要B/E/A确认这条装配及手动run来源后可实施；这不是已完成P0-18。

### 本次retry实际交付与验证（未完成整个M12/M13）

17:13授权接续，实施前登记：已读总表批准两可选本地回调，C新增整文件唯一writer `src/router/protocol/decision.ts`；继续写`src/model/streaming/streamModel.ts`、`src/router/RouterRuntime.ts`、`src/agent/modules/llm/routerModelInvokerAdapter.ts`。新增C测试`tests/router/C-phase1-transport-accounting.spec.ts`，复用本组native retry测试作直接验证。native最终close交付数组，实际发送边界前取消/stage失败为空；回调重复按attemptId幂等、异内容明确冲突，旧custom无回调降级single_attempt_estimate。只沿现有M13 consumer，不改usage帧/冷结算格式。get_goal实际blocked，不虚报恢复。继续使用execution-discipline技能。

### 17:13逐发送回调实际交付（2026-10-19）

已实现批准签名`ModelRuntimeOptions.onTransportAccounting?: (attempts: readonly ModelAttemptAccounting[]) => void`及`RouterExecuteContext.onAccountingCoverage?: (coverage: ModelInvocationAccounting["coverage"]) => void`，仅本地，不进wire。native complete/stream（含非stream模型fallback）在最终close/finally后一次交完整数组。发送事实在调用HTTP transport/Google SDK之前、stage/signal/构造成功之后登记；stage失败/取消而零send返回[]。attemptId沿原raw requestId，无raw sink也生成本地真实发送身份，不用raw查询补账。连接前失败各为独立failed/unknown usage/cost，后续取消退避不把已失败attempt改成cancelled；实际在途取消/提前return分别记录。Google迟到初始化/return yield清理仍实际等待，清理期间usage也进入原发送事实，close前不回调；正常同chunk已报告usage在消费者提前关闭前捕获，但没有改变任何对外usage帧或累计合同。

Router启用/禁用都在streamAttempt统一接收数组，关闭后交原onAttemptAccounting与M13 adapter，不再把外层Router调用次数伪装真实send次数。重复相同callback/数组项按attemptId完整结构幂等，异内容抛accounting_attempt_conflict且保留首批事实；消费错误不导致原事实丢失，其余attempt仍尝试交付，execution与回调失败聚合保留。旧custom不回调则coverage=single_attempt_estimate；跨fallback只要任何一段旧custom，精度不能被后续native提高。明确空数组保持coverage=attempts/attempts=[]，不触发compat wrapper造一笔估算；重复settle读原snapshot。旧custom原用例的coverage断言由attempts纠正为single_attempt_estimate，不修改其usage/cost断言。

成本处理沿原priceUsage/M13 consumer：有已报告金额直接保留；有可计价token字段按原模型定价；无usage不估输入、无cost，costSource=unknown。totalTokens单字段不足以计价，保留usageSource=provider但cost unknown。既有stats aggregate尚无完整性格式，未知/不可计价事实暂不写虚假零费用行，**完整逐发送事实已交M13 settlement，但旧stats总请求数/金额不能视作完整覆盖**，后续按已提交unknown完整性方案单独批准；不以skip旧stats行宣称P0-17全部交付。不改冷账/持久格式或legacy_unknown枚举。

新增专项首跑23项22通过1失败，为enabled Router缓存request_started到发送后才交付，测试误把消费该帧当零send切点；改用同步stage取消后23/23。strict首跑测试tokenSaver残缺配置1条诊断，去除不必要配置后exit0。随后新增重复数组项/原raw身份/fallback/阶段失败/双错误/stats失败、Google完整路径及两层真实M13断言，专项现33项。前轮92项+专项28项合跑120/120（63c330/ff2832）；只在新增及修改后跑受影响三文件，不重复sink39或全仓。

最终`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/router/C-phase1-transport-accounting.spec.ts tests/router/C-phase1-transport-retry.spec.ts tests/router/invocation-accounting.spec.ts` **50/50通过，exit0，0 skip/todo**（6e78d8/a497d7），33+10+7，不与120重复累加。覆盖enabled/disabled、native三次发送/额度耗尽、零send、旧custom降级、重复/冲突、partial/取消/return、Google实际drain及finalizer usage、complete/非stream adapter、stats失败原结算保留；真实source ModelRuntime→Router→adapter→B PostModelInvocation在maxTurns2/3逐项匹配raw requestId、原logicalCall，已不只验证raw计数。严格NodeNext/ES2022 noEmit三入口exit0（777491/fd1cad），scoped diff --check exit0（69f8c9）。全部exec已结束，goal实际blocked未恢复/complete/重建；无shared dist/安装/锁变更/提交推送部署，无其他组生产写入。均fixture provider、本地source，不是外部provider/真实HTTP或冷owner查询验收。此交付解除逐发送现有事实回调依赖，B可按上述入口直接消费；usage统一、统计完整性、冷结算、辅助summary仍按各自准确未决边界保留。

生产已修改streamModel/RouterRuntime及私有transportRetrySafety helper：只接受结构化ECONNREFUSED/ENOTFOUND/EAI_AGAIN/UND_ERR_CONNECT_TIMEOUT作为连接前未执行依据，不按错误文案猜测；原maxRetries/延迟不增加。reset/timeout/断流/缺终态/partial continuation保持RESULT_UNKNOWN且不重发；HTTP泛500/408同理。已关闭同一attempt内按response shape/泛status换POST endpoint盲探；调用者需配置正确URL。Router不因无content/zero usage重发，不把native耗尽再乘transient/fallback额度；仅无已报告usage且明确非retryable的4xx auth/billing/model-not-found/invalid-request拒绝可沿原fallback规则处理。没有配置provider幂等能力，不发明request header或换ID证明。错误路径pending usage原先会在final尾部再次投递，本次在同一边修为一次并只从最终出口发error；未改usage字段累计/增量。

取消在request_started和同步stage之后发送前再次检查；退避与原operationDeadline均阻止下一send。Google保留原SDK iterator实际清理/迟到初始化等待与聚合错误，未以重试包装吞原cleanup错误。本次初跑cleanup20项16通过4失败（错误包装改变原AggregateError/reference），修正后19/20又暴露Google普通read失败在error事件前被抛；已恢复error事件后清理聚合顺序，最终20/20。新增Google预算夹具初跑2失败为误期望HTTP canonical code，改为SDK既有结构化ECONNREFUSED并仍要求retryable=false、3次/3身份，未改生产归一化或放宽次数。

最终命令：`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/model/streaming/C-phase1-transport-retry.spec.ts tests/router/C-phase1-transport-retry.spec.ts tests/model/streaming/C-phase1-stream-lifecycle.spec.ts tests/model/streaming/streamModelRetry.spec.ts tests/router/invocation-accounting.spec.ts tests/agent/loop/phase1-model-recovery.spec.ts`，**92/92通过，exit0，无skip/todo**（177e70/4e10b6）。构成为新native26+新Router10+原cleanup20+更新retry18+accounting7+B11，重复轮不累计。覆盖complete/stream/OpenAI/Google安全额度耗尽、每实际调用raw stage/terminal一一对应、未知单send、partial usage/cost保留、stage取消零send、退避取消、原deadline、native→Router→B未知不进新step，以及显式maxTurns2/3各step一次安全retry+一次成功的真实source组合。仅fixture fetch/SDK和本地source，没有外部provider/真实HTTP链/冷owner查询验收；raw append异步仍不是durable settlement屏障。source测试以send调用计数，不把preconnect失败描述成远端已收到。

严格NodeNext/ES2022 noEmit覆盖两个新入口及更新retry/accounting入口exit0（2b0421/688f5e）；scoped diff --check exit0（c635c8）。没有重跑sink39项、改usage合同/冷账格式、A/B/E生产文件、历史协议、shared dist、lock/install、commit/push/deploy。所有exec已结束。实际goal仍blocked，未操作恢复/complete/重建。可独立安全修复已交付；剩余逐发送M13结构化accounting（当前Router外层一笔并不等真实send数）、unknown成本完整性、usage合同、冷结算和辅助入口继续按上文精确公共签名/唯一writer请求推进，不能以本92项宣称整个M12或C组完成。

### 18:14 unknown实现实际交付及E消费

已按17:43批准修改本轮登记的三生产文件：Router所有原逐发送事实（含unknown/total-only）都进原stats observer，保留重复callback去重/冲突和stats失败后原settlement；collector不再无条件估零，当前unknown记录无cost/baselineCost，实际0照常保留。fresh observe沿已给usage事实记录来源，旧冷记录不补猜来源；global/hour/session/model/role从同一原记录函数累加unknownUsageCount/unknownCostCount/legacyUnknownCount，历史金额保留小计，旧缺usageSource或costSource的行只计legacyUnknown。adapter在原invocationAccounting返回对象补同义计数，原coverage不变，single_attempt_estimate即使计数0也不能认证attempt完整覆盖。stats保持原required usage容器，当前无usage表示为{}加usageSource=unknown，未写假token零；M13 attempt本身仍无usage。无新账本/持久schema，无usage帧累计或冷logicalCall改动。

新增`C-phase1-unknown-accounting.spec.ts`3项覆盖真实零/当前unknown/total-only/旧缺来源/混合金额、global/hour/session/model/role live-cold深比较、旧行原样保留、独立snapshot计数、重复混合callback只记录两次原发送且冷读与M13计数相等。更新原transport33项对三次失败/成功发送的stats与completeness断言及model-usage3项可选字段。首轮暴露live可选属性设undefined与JSON冷读缺属性的形状差异，生产改为删除缺省属性；新增混合夹具遗漏必需apiKey，补test凭据后通过，不改配置校验。

最终Node22.23.3/pnpm10.32.1命令：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec tests/router/C-phase1-unknown-accounting.spec.ts tests/router/C-phase1-transport-accounting.spec.ts tests/router/model-usage.spec.ts tests/router/C-phase1-stats-persistence.spec.ts tests/router/invocation-accounting.spec.ts tests/cli/E-phase1-accounting-completeness.spec.ts`，**68/68通过，exit0，0 skip/todo**（1aec01/0ff2c5），3+33+3+15+7+7，复跑不累计。E原类型/映射7项作为消费兼容fixture，不能冒称完整真实Gateway进程验收。上述六入口strict ES2022/NodeNext noEmit通过，scoped diff-check通过。独立journal冷collector是本地stats重建证据，不是冷logicalCall settlement或外部provider认证。

本文件原第75节现补三分支表，provider factory/modelFactory/native真实contract/provides/state/生命周期与缺口已交E消费；没有数字模型版本，用unversioned仅表达未声明。E已获ProjectModelRuntimeBundle唯一writer，本轮观察其原文件开始消费该标记，C未并发写该文件或验证其装配实现，不以领域声明代替E测试。公共类型无阻塞，unknown原stats行为依赖本轮已交；其他usage统一、冷结算、辅助入口等范围仍未完成。goal工具如实保持blocked，无恢复/complete/重建；未写E/A/B生产、共享dist、安装锁文件、提交推送部署或跨聊消息。所有本轮exec已结束。

只跑受影响source测试（Node22 `env -u NODE_OPTIONS node --import tsx --test ...`）；必要编译输出为组独立临时目录，不执行覆盖共享dist的npm build/test。测试覆盖正常、重复、return/未next、替换/retired、失败清理、取消/usage与独立冷读；stub/live provider/真实transport/重启/部署分别记。所有已分配子项实现、相关前置和适用定向验证完成才可complete本goal；仅文件/局部PASS不够。若缺裁决/交接，保留具体未完与已完成证据，继续独立工作，不扩展阶段2。

### 2026-10-19 C 组生产 catch 日志补齐增量

本轮按 `docs/plan/phase-1/catch-logging.md` 复核并补齐已登记 C 范围：`src/model/**`、`src/router/**`、`src/telemetry/**`、`src/storage/invocationStorage.ts`。新增覆盖 provider URL 兼容性解析、provider registry retired drain rejection、Router `streamAttempt` 主失败、stats 目录/JSONL 读取与坏行跳过、retention compaction/锁/迁移清理、invocation sink write-tail 与 snapshot Promise cleanup，以及 invocation audit append failure。日志使用 `src/telemetry/catchLog.ts`，按取消/探测/预期缺失使用 debug，降级/清理/持久化失败使用 warn/error；不改原异常、fallback、取消排空、重试或非阻塞 append 行为。

核心 C 范围盘点：生产 `catch` 与等价 Promise `.catch` 已有日志；`catchLog.ts` 内 error getter/proxy、context 和输出保护 catch 是明确的防递归例外，内部不再调用自身。外层保护覆盖整个错误检查、字段遍历、JSON构造及stderr写入，失败仅尝试一次固定文本；恶意getter、proxy、JSON.stringify或stderr失败不能替换原错误对象或fallback。未修改 A/B/D/E 所有者文件；UI阶段的共享dist写入偏差在下节单独如实记录。

验证：严格 NodeNext/ES2022 noEmit 覆盖本轮生产入口 exit 0；`git diff --check` exit 0；广泛定向 Node 22 source 测试 **85/85 通过**，追加嵌套 cleanup/reader 日志后的受影响回归 **51/51 通过**，均为 0 skip/todo，覆盖 catch logger、stream lifecycle、provider registry、Router materializer/token saver/router facts、stats persistence。证据仍限本地 source/fixture/stub 与本地持久化，不等同真实 provider/HTTP、跨进程冷 settlement、UI、部署或全仓联合验收。C 组及本协调 goal 状态仍为 `blocked`，不宣称全项目 catch logging 或阶段1完成。

### UI 生产源码补齐与边界

按 `catch-logging.md` 的 C 组 UI 授权，覆盖 `ui/src/**`、`ui/server/**`、`ui/shared/**`、`ui/public/**`，含维护中的 StaffDeck vendor；另查 `ui/index.html` 原SW注册日志及 `ui/vite.config.js` 注入首屏脚本。测试、fixture、e2e、scripts、generated/build/dist 不属于本次生产源码盘点；UI scripts 未据此宣称已覆盖，由协调按运行时脚本归属核对。浏览器 helper `ui/src/lib/catchLog.ts` 复用既有 `pilotdeck:ui-diagnostics` 20条 sessionStorage ring 和 console，仅记录错误名，不存error message/业务输入；undefined、AbortError、SyntaxError用debug，其余warn。DOMException跨realm/非Error对象同样安全读取name；getter、context、console、storage和序列化均受保护。server 的 `catchLog.cjs` 是唯一实现，`catchLog.js` 为ESM转出，独立CJS supervisor复用同一函数；只写错误name/code及允许的关联字段至stderr，ENOENT/EEXIST/AbortError/SyntaxError为debug，其余warn，不输出原message。

补齐了原空catch、返回默认值、清理/重抛、Promise表达式与callback catch；414处原未绑定参数的handler补获原错误，保留原返回值和fallback。已有直接console/diagnostic日志沿用；条件日志前的早退/取消分支另补直接记录，包括上传进度流signal已取消时。server sessionManager原注释日志改为直接helper；uploads callback保持原undefined返回；processIdentity内PowerShell catch固定文本写stderr而不污染JSON stdout；worker和首屏内联脚本采用固定operation日志并有终端防递归保护。没有改变重试、取消排空或清理顺序。

最终AST盘点口径为682个生产JS/TS/JSX/TSX/MJS/CJS文件（排除d.ts），1084个catch clause、187个Promise catch，含83个vendor handler；420文件无catch，ui/shared无catch。扫描排除嵌套函数/嵌套catch中的日志后，未发现无日志handler，parse diagnostics为0；13个helper/worker内部保护catch按防递归例外登记。逐文件handler行号、catch/Promise类别、logged/guard状态及无catch文件见`/tmp/pilotdeck-c-ui-catch-inventory-20261019.json`。另对取消/条件早退路径做人工补查，不能仅凭关键字存在证明路径覆盖。server/shared/public共116个JS/MJS/CJS通过node --check。此静态盘点不替代真实浏览器和服务运行验收。

验证工具链Node22.23.3/pnpm10.32.1。核心+OpenAI+server helper定向测试10/10通过（5+3+2），核心helper夹具类型修正后5/5复跑通过；strict NodeNext/ES2022 noEmit覆盖catchLog、OpenAI request、RouterRuntime及对应两个测试入口通过。UI九文件55项首跑54通过1失败，新增DOMException取消断言揭示错误名识别遗漏，修正后helper三项通过；其余52项已通过，不重复累计。UI覆盖diagnostics/chunk reload、composer attachments/commands、session indicators、office preview、regenerate、process tree。早前误将Vitest入口交给Node runner的三项加载失败已改用正确runner通过。browser测试最终文件为`ui/src/lib/catchLog.spec.ts`，避免被仓库`*.test.ts`忽略。

`pnpm --dir ui typecheck`首轮exit2，共804条diagnostic。diff复查确认本轮机械prepend import将vendor三个文件原有`// @ts-nocheck`挤到import后使其失效，已恢复指令至首行。复跑exit2，剩605条（582条TS2786、23条TS2322），无catchLog相关诊断及TS2304/TS2307；首轮未定义visibleEmployeeAgents/DataTableColumn等诊断已消失。未取得未改动基线，不宣称剩余全部既有或无关，不扩展修复此依赖/类型范围。最终日志`/tmp/pilotdeck-c-catch-ui-typecheck-final-20261019.log`，首轮日志保留。真实浏览器、外部provider、部署验收未运行。

构建边界偏差：本UI轮最初执行了`pnpm --dir ui build`，确实写入共享`ui/dist`并运行pre/postbuild，违反本任务不写shared dist的约束；不能再声称本轮无共享dist写入。之后改用直接Vite、不执行pre/postbuild；最终输出`/tmp/pilotdeck-c-catch-ui-20261019-final2`成功（6821 modules，24.22s，仅chunk size warning），日志`/tmp/pilotdeck-c-catch-ui-build-20261019.log`。随后仅恢复三文件ts-nocheck注释位置及加强测试/文档，没有运行时代码变化；当前ui/dist及generated没有tracked diff，未删除/回滚未知既有产物。scoped diff --check通过。没有由C修改锁文件、安装依赖、commit/push/deploy。沿用交接的goal blocked，不调用resume/complete/recreate；本轮未重新查询goal，不以文档代替工具实返。C交付不代表全项目或阶段1完成。

OpenAI import已核实为`src/model/providers/openai/request.ts:20`的`../../../telemetry/catchLog.js`。B/E从本worktree可重跑：`pnpm exec tsx --test tests/model/request/openaiReasoningContent.spec.ts tests/telemetry/catch-log.spec.ts`（3+5），无需生成或覆盖shared dist。UI helper复跑：`pnpm --dir ui exec vitest run src/lib/catchLog.spec.ts`；server helper：`pnpm exec node --test ui/server/utils/catchLog.test.js`。

### 自主续作授权接收与原阶段1准确剩余项（2026-10-19）

已读取`docs/plan/autonomous-continuation.md`。阶段2–5由协调先建执行表并分配writer后接续，C当前仍执行原P0-15–18和独立日志任务；普通兼容选择交协调自主裁决，不再要求用户逐项选择。get_goal本轮实返原目标status=blocked、updatedAt=1792398197；无resume接口，不complete/create替换，按新授权继续可执行工作。原objective的阶段限制不等于拒绝新授权，也不代表工具状态已更新。保留dirty及原失败历史，不提交推送部署/购买资源。

新增日志盘点类别为`.then(success, failure)`，原1084/187清单未包含此类别，不能把此前“未发现遗漏”扩大到此类。C核心发现2处，UI发现6处：`TelemetryObserverRegistry.ts`异步observer拒绝、`streamModel.ts`idle operation拒绝；`workspaceFileUpload.js`write/remove callback、`memoryService.js`task sentinel、`pilotdeckConfig.js`write queue、`usePilotDeckConfig.ts`save queue的两层拒绝。均已直接补日志，保留callback原error参数/返回值、queue后继执行及release/reject顺序；取消stream拒绝debug，异常warn。两处config前序queue正常由sentinel吸收失败，仍显式覆盖其拒绝函数，不将不可达假设替代日志。文件均沿原C writer；不修改E相同类别。core strict noEmit通过，UI三入口`workspaceFileUpload.test.js`/`pilotdeckConfig.test.js`/`usePilotDeckConfig.test.tsx` **82/82通过**；core `telemetry-observer-registry.spec.ts`+`C-phase1-stream-lifecycle.spec.ts` **26/26通过**。只复验本次受影响入口，不累计前轮测试或以此认证真实provider。memory task链无专属测试，本次仅静态校验/既有服务导入边，不宣称运行验收。

以下是供协调直接决定并分配的推荐方案，不是已批准的公共修改；逐发送50项、unknown68项及E collector映射8项已交，不再列作当前缺口。

| 剩余子项 | 推荐兼容方案与准确修改点 | writer/最小复验 |
| --- | --- | --- |
| P0-15 method budget在途取消 | `hostModelBudgetPort.ts`私有BudgetModuleCall新增可选本地`abortSignal?: AbortSignal`，invoke增加第三signal并将evaluate捕获的原signal交client，signal不放payload；保持前后throwIfAborted。当前model host已用相同本地字段，budget缺该字段。仅在client真实支持后消费；不以本地提前reject证明远端已停。 | C改该私有adapter及原model-facts；E确认`sidecarPorts.ts`的SidecarModuleCall、module client到dispatcher原signal路径和原请求close/取消确认。定向验证预取消零send、在途原signal、options mutation、迟到成功拒绝、请求实际结束后返回；不新增cancel wire假确认。 |
| P0-17 usage帧合同 | 推荐同attempt累计字段snapshot。E为`canonical.ts` usage事件增加可选`usageMode: snapshot/delta`与原attempt关联（复用request_started.requestId；不再造ID）；C provider明确标snapshot，Anthropic保存start input/cache并在delta中继承缺字段，Responses incomplete同样保留已报usage；C assembler/Router/zeroUsage/wrapper统一按mode处理，B取消聚合/A投影消费。旧无mode维持legacy路径并标未认证，不能猜snapshot；新增可选本地能力只在新producer/consumer双方支持后启用。 | E公共canonical及能力声明，C申请`assembleModelMessage.ts`/`zeroUsageRetry.ts`语义writer（当前未改）；B/A现有consumer。复验start后取消、缺字段继承、同快照重复不叠加、不同attempt独立、delta旧caller、Responses incomplete保留、Google finalizer；用官方协议fixture，真实provider独立验。 |
| P0-17冷settlement | 推荐沿Host SessionEventStore/Transcript原持久owner追加结构化`model_invocation_settled`事实并查询，不将可禁用/retention stats journal或raw sink升格权威；现stats记录缺runId/operationId/coverage/调用已闭合标志，不能仅按invocationId聚合证明完整。新事实含原session/turn/run/operation/invocationId、原accounting及schemaVersion；同身份同内容幂等、冲突拒绝，持久append成功后才确认可冷查。缺事实的旧历史返回unknown，禁止重执行补账；易失prepared只用于活跃调用，不作为冷query键。 | E定义可选领域query签名及sidecar能力/settle_invocation按原身份查询；A唯一写TranscriptEntry/SessionEventStore及原recorder持久/恢复路径；C计算/校验accounting并提供原settlement consumer，新增文件先协调。需A确认历史reader对新entry类型的冻结旧peer兼容，不擅用metadata藏新schema。独立进程重建后查同身份、重复/冲突、append失败、old missing、取消/partial、零发送及unknown不重发。 |
| P0-18统一辅助调用 | 推荐沿C.md前节compaction adapter签名和真实构造点方案：最终selectedModelPort闭包resolver、原ModelExecutionContext/compaction parent operation、每summary独立child invocation、原prepare/stream/drain/settle及M13 consumer。judge复用相同原模型端口和独立调用身份，不从原stats反推结算；title/suggestion/Memory/public host由A/B/E各原入口接入。 | 需协调明确C所申请CompactionEngine/Orchestrator与CLI两个Context bundle整文件writer；A最终端口resolver/手动原run，B自动compaction原execution，E公共本地context和sidecar恢复。缺context拒绝、不造compact/run；full/emergency各一次账、失败/取消先drain再结算、未知保持、外部modelFactory确实被选中。 |
| P0-17 session缺失scope | 推荐显式sessionKey但bucket缺失时返回该session的缺失/unknown，不降到project；未给sessionKey保持project。当前ProjectRuntimeRegistry usage与modelUsage仍分别取不同数据却都标project，需统一。可选availability/requestedScope由E定义，旧调用保留；缺完整性不当零。 | E唯一写Registry/Gateway/SDK原输出，C原stats查询无需新store。验证缺session、无session、存在session及同名跨project，JSON投影与标签一致。 |
| P0-17 router.disabled专属subagent额度 | 推荐enabled只控制路由增强，显式autoOrchestrate.subagentMaxTokens仍在passthrough send前执行；复用原check/budget来源，不影响main、不改变宿主预算或stats.enabled。 | 协调决定后C在原Router已登记writer内接入，无新公共类型。两enabled分支同额度、stats disabled仍交usage、超限零send、主agent不受subagent额度。 |

上述选择均由协调落决策/文件writer后实施，不改权威协议正文或历史审核。当前只依赖未分配的公共语义/原owner写入；域内日志遗漏已实际修复。无live进程等待，不以文档轮询充当运行中任务；原阶段1和全项目日志不宣称完成。

P0-17原已登记wrapper失败保留继续实施：准确原用例`compatibility accounting retains primary, cleanup and settlement failures`本轮实跑0/1，当前finally仅在无primary时抛首个finalization错误，主错存在时cleanup/settlement只记日志而丢出错结构。仅修改C原`accountingModelInvokerPort.ts`：保留primary对象，单一错误原样抛，多种失败以原对象按primary→cleanup→settlement顺序聚合且cause为primary；无primary的多重finalization同理。保持已报告usage/snapshot发布、unknown、deadline dispose及原drain顺序，不增公共字段或恢复。测试沿C原model-facts，不改其他组文件。

实际结果：原三错用例由0/1转通过；新增单主错identity/unknown账保留及无主错cleanup+settlement双错两项，`pnpm exec tsx --test tests/agent/modules/C-phase1-model-facts.spec.ts` **38/38通过**（exit0、0skip/todo），覆盖既有deadline/取消/late response/unknown/usage/pricing及新错误保留。去重只按原错误对象/值身份，避免同一原错在两边重复放入AggregateError；不同原错全部保留。该入口strict ES2022/NodeNext noEmit通过，本轮九文件scoped diff --check通过。只为本地source/fixture，不是外部provider或冷settlement。全部exec/测试子进程已结束；旧goal真实blocked保持，未complete/recreate；本续轮未写共享dist/锁文件、未安装/提交推送部署或发送跨聊消息。阶段1剩余仍按上表交协调，不把日志与本局部修复视为整组完成。

### 21:14预算裁决消费（实施前登记）

已读取总表21:14批准：router.enabled仅控制路由增强，显式subagentMaxTokens保持原估算及配置约束。C唯一writer继续`src/router/RouterRuntime.ts`，新增专属`tests/router/C-phase1-subagent-budget.spec.ts`。提取原subagent检查供passthrough和路由attempt共用，检查实际发送请求messages；原严格大于门槛、error code/message/retryable、main豁免保持，不新增额度/预算。验证两enabled分支低于/等于/超限、main豁免、原tokenMeter来源、native fixture fetch超限零send、stats disabled仍交usage与原attempt accounting；同时覆盖disabled带显式session fallback。仅定向验证，不写其他owner或shared dist。

`src/agent/modules/llm/accountingModelInvokerPort.ts`此后整文件唯一writer明确为C；保留B已落logLoopCatch及C原错误对象聚合，B只读消费。get_goal本轮实返原目标blocked(updatedAt1792398197)，未resume/complete/recreate。

预算实际交付：两分支调用同一私有`subagentBudgetError(decision, request)`；passthrough在原downgrade/clamp后检查，enabled/session fallback在原materialize/downgrade后检查，均在streamAttempt前。保持`estimated > budget`原条件、原tokenMeter和配置、error结构及main豁免；没有新额度或重试。新专项首跑3/9通过，6项失败为fixture漏写normalizeUsage原有cacheReadTokens/cacheWriteTokens显式undefined；strict另有readonly messages容器/漏turnId两处测试诊断。仅修夹具后专项 **9/9通过**（exit0，无skip/todo），涵盖两enabled分支below/equal/over/main及disabled带session fallback；stats disabled时仍实际yield provider usage并回调原attempt usage/cost，持久stats计数保持0，超限fetch计数0且无attempt。

追加准确选择`--test-name-pattern='native per-send accounting reaches original M13|native zero-send callback|router uses injected token meter for subagent budget admission' tests/router/C-phase1-transport-accounting.spec.ts tests/router/router-token-meter.spec.ts` **7/7通过**，不重跑无关全组。专项strict ES2022/NodeNext noEmit和scoped diff-check均exit0。均本地native runtime+fixture fetch，非外部provider。所有exec已结束；无shared dist/锁文件/安装/提交推送部署；原阶段1未完成。

### 三项公共方案的可执行签名（请求协调分项裁决）

1. **usage**：建议E在`src/model/protocol/canonical.ts`定义`CanonicalUsageMode = "snapshot" | "delta"`，usage事件增加可选`usageMode?: CanonicalUsageMode; attemptId?: string`，request_started增加可选`attemptId?: string`；本轮核实该事件**没有requestId字段**，撤回前表“直接复用request_started.requestId”的不准确说法。native在已有实际发送attemptId处分发同一值，不造新业务身份。E在既有ModelRuntimeOptions及host能力声明加入可选协商`usageMode?: CanonicalUsageMode`；旧caller不传保持legacy，不能自动认证。C统一helper建议`accumulateUsage(previous: CanonicalUsage | undefined, next: CanonicalUsage, mode: CanonicalUsageMode): CanonicalUsage`，snapshot字段覆盖且缺省继承，delta字段累加；attempt切换由consumer原边界重置。C申请唯一writer：`assembleModelMessage.ts`、`retry/zeroUsageRetry.ts`；既有C Router、accounting wrapper、streamModel、各provider normalizer同批消费。B负责取消assembler入口，A/E负责输出投影和公共协商；严格旧peer未实测仍标未认证。不改默认旧语义即可先交协商路径，生产切换须协调明确。

2. **冷settlement**：建议E定义`ModelInvocationIdentity = Readonly<{ sessionId: string; turnId: string; runId: string; operationId: string; invocationId: string }>`及可选`ModelInvokerPort.queryInvocationAccounting?(identity: ModelInvocationIdentity): Promise<{ state: "settled"; accounting: ModelInvocationAccounting } | { state: "unknown" }>`，不改变现有settleInvocation必需prepared调用形式；缺query能力即unknown，不能fallback重执行。宿主可选`ModelInvocationSettlementPort`精确两方法：`record(identity, accounting): Promise<void>`、`query(identity): Promise<上述union>`；A将其实现挂到原SessionEventStore/Transcript owner而非新持久文件，C wrapper只注入此Port在实际drain后提交，不持有第二持久账；append失败保留已知本地accounting但不可宣称durable。E唯一writer`src/agent/modules/protocol.ts`/`src/model/protocol/accounting.ts`/`sidecarDefaultModuleDispatcher.ts`及hostModelInvokerPort的公共query接线需与C文件writer协调；A唯一writer`src/session/transcript/TranscriptEntry.ts`、`src/session/events/SessionRuntime.ts`和实际recorder恢复入口。新entry/schema/旧reader兼容需A给精确实现清单后协调锁定，当前没有自行扩展持久格式。旧历史缺事实返回unknown，full原身份相同才允许查，prepared/生存期cache不是冷键。

3. **辅助接入**：沿前节`createCompactionModelInvokerAdapter(port, onAccounting)`准确签名；建议resolver改为函数参数`resolveModelPort: () => ModelInvokerPort`以吻合Context先创建、selectedModelPort后选定的实际装配顺序，首次stream前解析并只绑定该次调用。stream第三参`context?: ModelExecutionContext`只为旧类型可读；新生产adapter缺原context/operation明确拒绝。C申请新增`src/agent/modules/llm/compactionModelInvokerAdapter.ts`和整文件`src/context/compaction/{CompactionEngine,CompactionOrchestrator}.ts`、`src/cli/{SessionContextRuntimeBundle,ProjectSessionRuntimeBundle}.ts`模型接入；E公共`CompactionPort.ts`，A `AgentSessionRuntimeBundle.ts`/`ManualCompactionController.ts`与durable wrapper，B `compactionPolicy.ts`。onAccounting保留`(accounting, context) => void | Promise<void>`，等待原consumer完成后才返回；full/emergency独立child invocation共用原parent operation，取消/失败先drain再settle。judge建议同一端口adapter的complete/assemble消费，title/suggestion/Memory/public host需各原入口owner给准确构造点，不能声称summary adapter即可覆盖全部辅助调用。

以上为拟定可选形状与writer请求，尚未编辑这些公共类型/跨域文件。预算裁决已独立实现，不以三项未决扩大阻塞；不将方案文档当实现或冷恢复证据。

### 22:14压缩adapter最小接入（实施前登记）

已读取22:14总表；C仅新增`src/agent/modules/llm/compactionModelInvokerAdapter.ts`及`tests/agent/modules/C-phase1-compaction-adapter.spec.ts`，不写B Engine/Orchestrator/auto policy、E CompactionPort/CLI bundles或A manual/durable。实际签名采用`createCompactionModelInvokerAdapter(resolveModelPort: () => ModelInvokerPort, onAccounting: (accounting: ModelInvocationAccounting, context: ModelExecutionContext) => void | Promise<void>)`，返回`stream(request, signal?, context?)`。每次迭代选定一次原port，缺session/turn/run/operation或settle能力先拒绝，原context复制并生成独立child invocationId；不改parent身份、usage或冷账格式。signal合并原signal与方法signal，原deadline helper管理取消；所有出口先return/drain再settle并await consumer，多错保留原对象，单错原样。原parent idempotencyKey存在时派生独立child key，避免full/emergency复用同key；无parent key不补造。

实际源码/签名现已落盘，可由B/A/E直接消费：

```ts
createCompactionModelInvokerAdapter(
  resolveModelPort: () => ModelInvokerPort,
  onAccounting: (accounting: ModelInvocationAccounting, context: ModelExecutionContext) => void | Promise<void>,
): {
  stream(request: CanonicalModelRequest, signal?: AbortSignal, context?: ModelExecutionContext): AsyncIterable<CanonicalModelEvent>;
}
```

resolve在每次首次next时恰一次，原port贯穿prepare/stream/settle，即使resolver随后切换也不换在途port；每次stream生成独立`runId:compaction:UUID` child invocation，只生成子调用身份、不造parent run/operation。原context浅复制，parent invocationId/idempotencyKey不原地改写。缺context或session/turn/run/operation为空抛`COMPACTION_EXECUTION_CONTEXT_REQUIRED`；原port缺settle在prepare前拒绝，settle无结果/identity不匹配抛`COMPACTION_ACCOUNTING_UNAVAILABLE`，不会虚构兼容账或把无账当0。旧legacy端口可由宿主原`withInvocationAccounting`提供既有单次估算/unknown行为，adapter自身不新建账或改coverage。

正常迭代到done后settle；提前return/取消/失败对原iterator调用return并消费return-yield及后续next直到done，没有return则沿原next排空。cleanup/settle/consumer失败与原primary按原对象去重聚合，单错原样抛；consumer Promise确实await。取消/期限先等待原pending next退出及cleanup，未以Promise.race提前报告drained；不支持合作取消的port可能继续等待，不能据本adapter认证任意远端已停止。prepare自身失败不猜测已发送或制造结算；端口原prepare负责自身失败释放。

最初9项7通过2失败，原因是adapter原地替换派生signal使deadline helper回调从可变context读到派生reason，原取消Error丢失；已分离originalExecution与execution对象，原取消对象准确保留。随后增加原withInvocationAccounting unknown集成、settlement拒绝双错和运行中deadline排空三项，最终`pnpm exec tsx --test tests/agent/modules/C-phase1-compaction-adapter.spec.ts` **12/12通过**，exit0、0skip/todo。包含独立full/emergency子身份、逐调用resolver、缺scope/settle零prepare、consumer barrier、return-yield drain、两信号来源/原context mutation、三错/双错、missing/mismatch账拒绝、预取消/过期deadline零resolve及运行中期限等。相同入口strict ES2022/NodeNext noEmit通过；scoped diff-check通过。日志仅四个关联字段，不dump context/业务输入。

B可在原Engine模型选项转入此stream及第三context；E先交CompactionPort可选字段并在原CLI构造点用最终selectedModelPort闭包与原consumer；A/B负责manual/durable/auto原operation传播。adapter导出为该文件直接named import，本轮不改index/barrel或其他owner文件。上述不是Engine/CLI生产接入已完成，也不是judge/title/suggestion/Memory全部覆盖；usage累计、冷settlement格式仍按原待裁边界。工具goal实测仍blocked，未resume/complete/recreate；无shared dist/锁文件/安装/commit/push/deploy，全部exec已退出。

### 23:14辅助accounting consumer出口核对与最小观测方案

已读总表23:14及E实际落盘`ModelInvokerPort.consumeAccounting?(accounting, context): void | Promise<void>`，未抢写protocol。get_goal实返旧目标blocked(updatedAt1792398197)，不complete/recreate。C核对结果为**当前没有可直接复用、同时保证非no-op及等待/错误传播的辅助完成出口**，因此本轮按派工明确允许的“确无出口则交准确方案”分支交接，没有装假consumer，不以未决冷settlement阻断其它已授权子项。

准确证据：

| 已有出口 | 实际语义/不能直接挂为consumer的原因 |
| --- | --- |
| `src/agent/loop/plugins/builtin/hostAdapters.ts:36` afterInvocation/PostModelInvocation | 属主step lifecycle，不能为summary重用；还会走原业务hook。 |
| `src/router/RouterRuntime.ts` executePrepared.onAttemptAccounting → usageObserver.observeRequest | 已为每send执行M13 stats；consumer再次调用会双计费，不能当辅助聚合出口。 |
| `src/agent/modules/llm/hostModelInvokerPort.ts` settle_invocation | 只取既有结算，没有辅助结果交付method；不擅加wire operation。 |
| `src/agent/runtime/observation/RuntimeObservation.ts:49/105/153` sink/record/flush | sink可缺省，record返回void且隔离emit异常，flush也隔离异常；`current()?.record()`可能直接no-op。没有可用的严格deliver/已接纳返回值。 |
| `src/agent/runtime/observation/ObservationBuffer.ts:20` emit | 容量满后丢原记录并记gap，emit无接纳结果；不能把返回void当该条已交付。 |
| `src/agent/runtime/observation/TraceStore.ts:85` JsonlRuntimeTraceSink.emit | 容量满直接return，write tail catch将失败降为integrity记录；flush不一定reject原write错误。保留现有best-effort语义，不能改称durable确认。 |
| `src/telemetry/TelemetryObserverRegistry.ts:139/290` observe | 调用async observer后不等待，失败被onFailure隔离；analytics仅feature/error事件，不能用该返回值冒充辅助结算交付。 |

推荐协调批准**既有RuntimeRecord体系的可选严格本地投递边**，不新建business store/registry/history，不改变record/emit原best-effort行为：

```ts
// B: RuntimeObservation.ts; existing sink gains one optional local method.
interface RuntimeObservationSink {
  emit(record: RuntimeRecord): void;
  flush?(): Promise<void>;
  deliver?(record: RuntimeRecord): void | Promise<void>;
}
// New RuntimeObservation method, distinct from existing failure-isolating record.
deliver(
  kind: RuntimeRecord["kind"], name: string,
  data: Readonly<Record<string, unknown>>, correlation?: RuntimeCorrelation,
): Promise<void>;
```

deliver复用原producerId/sequence、schemaVersion、timestamp及structuredClone envelope；缺sink.deliver抛`AUXILIARY_ACCOUNTING_CONSUMER_UNAVAILABLE`，同步/异步投递错误原样reject，不走record吞错。它只保证选中本地sink完成该条接纳；不得调用sink.flush推断持久结算。B `ObservationBuffer.ts`增加deliver：容量不足时本条拒绝而不偷偷驱逐/成功返回；允许后续正常buffer淘汰并继续标historyLost，这不提升持久性。E `TraceStore.ts`增加deliver：沿同一已存在write tail/path，不造第二queue；容量不足拒绝，保留本次append Promise供caller等待且原write错误reject，同时仍保留原integrity/日志；无fsync/无Transcript事实，不是冷settlement。上述三文件目前不属C，须协调先分配原owner实施，C本轮未编辑。

C随后新增私有`src/agent/modules/llm/auxiliaryInvocationAccounting.ts`（请求准确writer），导出`createAuxiliaryAccountingConsumer(resolveObservation: () => RuntimeObservation | undefined): NonNullable<ModelInvokerPort["consumeAccounting"]>`；每次consume先验证原sessionId/turnId/runId/operationId/invocationId非空及accounting.invocationId一致，再调用选中observation.deliver。事件`kind="request", name="model.auxiliary.completed"`，correlation沿原trace/span并显式覆盖原session/turn/run/operation、`modelInvocationId=logicalCallId=context.invocationId`；data为`{ delivery: "process_local", durability: "unconfirmed", accounting: structuredClone(accounting) }`，不dumprequest/messages/context。该consumer只交聚合完成副本，不调用stats.observe、主step recorder或settle，不产生第二账。没有observation/deliver能力必须reject，不返回成功；不从obs UUID生成业务身份。child种类当前context无已批准kind字段，事件命名仅标auxiliary，不凭invocationId字符串猜compaction，需精确kind时由E另给本地可选声明。

原三adapter接法精确为：C `routerModelInvokerAdapter.ts`/`hostModelInvokerPort.ts` options增加本地可选`consumeAccounting?: NonNullable<ModelInvokerPort["consumeAccounting"]>`，仅实际提供真实函数时暴露，并按原this绑定调用；C `accountingModelInvokerPort.ts`保留/绑定delegate原能力，不无条件造默认consumer、不在stream自动消费（主step不会被重复上报）。helper上述identity验证对三adapter注入边统一适用。C `compactionModelInvokerAdapter.ts`仍await传入consumer，不另造第二消费路径。最小专属测试拟`tests/agent/modules/C-phase1-auxiliary-accounting.spec.ts`：原port真实prepare/stream/drain/settle→consumer gate等待，原同步/异步错误对象保留，身份错在deliver前拒绝，M13 observe计数只等于send一次，无主step记录调用，缺observation/deliver拒绝、unknown金额原样。

实际能力装配由A/E最小消费：A `AgentSessionRuntimeBundle.ts`/`SessionCompactionModelBinding.ts`仅复制最终selectedPort真实consumer，缺能力保留旧session创建、summary零prepare失败；E `SessionContextRuntimeBundle.ts`/`ProjectSessionRuntimeBundle.ts`和创建router model port的现有构造点需传入基于**原当前调用observation**的真实consumer。自动compaction通常在Loop原observation.run内，manual不能假定有scope；A manual原run需提供原observation.run或由E沿既有createTurnObservation创建对应原scope（仅观测身份可由RuntimeObservation生成，不造run/operation）。必须覆盖manual缺scope拒绝，不以自动测试替代。外部port若自带consumer保留其方法，缺省不能用新router覆盖外部port。

最小owner文件清单：B `src/agent/runtime/observation/{RuntimeObservation,ObservationBuffer}.ts`及其原观测测试；E `src/agent/runtime/observation/TraceStore.ts`、既有CLI两个bundle/真实model-port构造点及E接入测试；C上述新helper+三adapter+专属测试；A原单次cell/手动调用观测scope。若协调选择仅首批Buffer sink启用，可先实现本地路径，Trace sink无deliver则明确unavailable，不把storage enabled当交付能力。这是具体待批准本地投递方案，尚无consumer实现交付；不改冷settlement格式或声称durable确认，不重跑既有green测试。此轮只有出口实读和交接文档修改，未把它称实现/新验证进展。

### 23:44批准消费与实际helper接线（验证中）

已消费总表23:44，继续execution-discipline。C唯一新增`src/agent/modules/llm/auxiliaryInvocationAccounting.ts`及专属`tests/agent/modules/C-phase1-auxiliary-accounting.spec.ts`，维护原router/host/accounting三个adapter；不写B observation/buffer或E TraceStore/CLI。helper按已批签名接收observation resolver，先验证原session/turn/run/operation/invocation五字段非空，再严格匹配bill.invocationId，实际await原observation.deliver。原trace/span及原execution业务身份进入correlation，账单structuredClone后以`model.auxiliary.completed`/`request`投递，data明确process_local/unconfirmed；无scope或deliver拒绝，原同步/异步错误对象保留并以不递归catch logger记录。没有stats、主step recorder、冷账或flush写入。

router/host options仅注入真实函数时暴露consumeAccounting并绑定原options；accounting wrapper显式绑定delegate（包括prototype方法），不在stream自动消费。测试准备覆盖五字段/错账零resolve、实际Buffer副本与unknown、缺scope/能力、真实await gate/不flush、原错误对象、容量拒绝、三adapter receiver/capability及native→Router→compaction→consumer原M13计数。首次准备时B deliver尚未落盘，先验证不依赖新观测实现的子项，随后以B真实实现执行全部专项；不将准备状态记为通过。get_goal真实仍blocked(updatedAt1792398197)，不resume/complete/recreate；Node和pnpm exec node均v22.23.3。

独立子项首跑2/3，失败为测试构造model config漏fixture apiKey；补齐后精确选择`validates all five|wrapper binds|router and host expose` **3/3通过**（exit0，0skip/todo）。首次strict检查仅6条诊断均来自B尚未交付的deliver声明（包括其缺失导致回调隐式any）；保留此依赖状态，未用cast/假consumer绕过。新增逐次resolver切换/手动operation及离开scope拒绝验证，真实Buffer/await/M13专项待原实现。

### 23:44辅助consumer实际交付与验证

B真实`RuntimeObservation.deliver`/`ObservationBuffer.deliver`已落盘后执行完整专项：`pnpm exec tsx --test --test-reporter=spec tests/agent/modules/C-phase1-auxiliary-accounting.spec.ts` **12/12通过**（exit0，0skip/todo）。覆盖五字段缺失/空白及错账在resolve前拒绝、真实Buffer unknown副本/原trace-span和业务身份、逐调用resolver及manual operation、无scope/无sink能力拒绝、真实异步deliver barrier/不flush、同步/异步原错误identity、真实Buffer容量拒绝、wrapper prototype方法绑定且主stream零自动consume、Router/host绑定/等待/错误、unknown原stream错与真实consumer错同时保留。native source→Router→accounting wrapper→compaction adapter→真实consumer只有1次fixture fetch/1条原M13统计/1条辅助完成，sink gate未释放前summary不完成；无新增主step recorder或冷账路径。

同一专项入口strict ES2022/NodeNext noEmit **exit0**，B声明落盘后上述6条依赖诊断全部消失，无类型规避。受影响三个adapter原`C-phase1-model-facts.spec.ts` **38/38通过**（exit0，0skip/todo），保留原取消/期限/cleanup/unknown及错误聚合；与12项分别报告，不累计先前3项。六文件scoped diff-check exit0。实际helper导出可由E直接named import，router/host构造options传`consumeAccounting: createAuxiliaryAccountingConsumer(resolveOriginalObservation)`；accounting wrapper显式bind后可供A cell复制原capability。错误码为`AUXILIARY_ACCOUNTING_CONTEXT_REQUIRED`/`AUXILIARY_ACCOUNTING_IDENTITY_MISMATCH`/`AUXILIARY_ACCOUNTING_CONSUMER_UNAVAILABLE`；sink错误原样reject。

本次已交实现，不再仅方案收口。该consumer仅确认process_local接纳，durability仍unconfirmed；测试是本地source/fixture，不是外部provider、生产CLI/manual/child全接通或冷持久settlement验收。E TraceStore/CLI接线仍归E验证，本轮未编辑或替代；A cell/手动scope不在C修改范围。全部exec已结束，无shared dist/锁文件/安装/commit/push/deploy或跨聊消息；原goal保持blocked未complete/recreate，阶段1整体未完成。

### 03:44 usage mode 协商实现与定向验证（2026-10-20）

已消费总表批准及 E 公共声明：`CanonicalUsageMode = "snapshot" | "delta"`，usage 可选 `usageMode/attemptId`，request_started 可选原 transport `attemptId`，`ModelRuntimeOptions.usageMode`、`ModelInvokerPort.usageMode` 和 host manifest 能力均为可选且无默认值。C 新增 `src/model/streaming/usageMode.ts`，并修改唯一 writer `assembleModelMessage.ts`、`router/retry/zeroUsageRetry.ts`、`streamModel.ts`、Router/三 adapter/provider normalizer 接线：只有显式 mode 且 producer/consumer 双方选择同 mode 才使用新语义；无 mode 完全保留 legacy 累加。snapshot 在同一 attempt 覆盖并继承缺省字段，delta 同一 attempt 累加，不同 attempt 独立聚合，未知字段不补零；真实 attemptId 沿 native requestId，不造业务 ID。

Anthropic `message_start` usage、OpenAI Responses `response.incomplete` usage、Google finalizer usage 均进入 mode-aware 路径；wrapper/native invocation 也按 mode 保留最终会计快照。新增 `tests/model/streaming/C-phase1-usage-mode.spec.ts` **6/6通过**，覆盖重复 snapshot、缺字段继承、attempt 隔离、delta、zero-usage unknown、Anthropic start、Responses incomplete、Google finalizer 和官方 normalizer fixture。strict ES2022/NodeNext noEmit 通过；与受影响 stream/router/model-facts 回归联合 **69/69通过**，scoped diff-check 通过。

验证均为本地 source/官方协议 fixture；未将能力字段存在视为默认切换，未认证旧无 mode peer、真实外部 provider 或生产部署。B 取消聚合和 A 投影保持原 owner，usage 新语义尚未对所有生产 caller 默认启用；goal 实查仍 blocked，不 complete/recreate。

### 02:44冷settlement adapter消费与验证（2026-10-20）

E公共类型已实际落盘：`ModelInvocationIdentity`、`ModelInvocationAccountingQueryResult`、`ModelInvocationSettlementPort`，以及`ModelInvokerPort.queryInvocationAccounting`和sidecar `query_invocation_accounting`能力。C按批准范围修改原三文件：

- `accountingModelInvokerPort.ts` 增加严格五字段 identity helper；可注入 SettlementPort 时，实际 iterator drain、delegate settle 完成后才 `await record(identity, accounting)`，record 失败作为原 finalization error 保留，不重发模型；query 始终代理 owner，未提供新 owner 时保留 delegate query。
- `hostModelInvokerPort.ts` 支持本地 SettlementPort record，或在 host capability 宣布时代理远端 `query_invocation_accounting`；query 不 prepare/stream，不访问 prepared cache，校验 settled accounting 的 invocationId/attempts/knownCost。
- `routerModelInvokerAdapter.ts` 仅转传 SettlementPort 到既有 accounting wrapper，沿同一实际 drain/record barrier，不新增 stats 或第二账。

新增`tests/agent/modules/C-phase1-cold-settlement.spec.ts`：**9/9通过**，覆盖 record await、原 record 错误/零重发、owner query 零模型调用、缺 identity、host remote unknown/settled/坏响应、host record 顺序及 Router query。strict ES2022/NodeNext noEmit exit0，scoped diff-check exit0。验证为本地 source/fixture；A Transcript record/query owner、durable wrapper、replacement 保留及真实 CLI/manual 持久恢复仍由 A/E 验收，本轮未抢写。usage 语义不变，prepared cache 不作为 cold 来源；goal 实查仍 blocked，不 complete/recreate。

### 04:20 negotiated accounting wrapper completion（2026-10-20）

在上述 usage capability 基础上，C 完成 `accountingModelInvokerPort.ts` 的 negotiated settlement 路径：显式 `usageMode` 时按每个原始 `event.attemptId` 建立独立 usage bucket 和 attempt 状态；snapshot 对同一 attempt 覆盖并继承省略字段，delta 累加；取消或提前关闭会先 drain iterator cleanup events，再结算全部已观察 attempt。没有显式 mode 时仍走原 `single_attempt_estimate` legacy 行为，事件自身携带的 mode/attemptId 不会触发认证或切换。

显式 mode 现在要求 producer event 的 `usageMode` 与 consumer capability 完全一致，并要求非空原始 `attemptId`；host adapter、durable wrapper、turn-bound host model module、sidecar manifest factory 和 session model-port copy 均保留/传递 negotiated capability。host stream 对远端事件也执行同一 mode/attempt 校验。没有 `settleInvocation` 的 delegate 仍由 wrapper 生成真实 multi-attempt accounting；缺 native cost 时按 attempt 调用既有 estimator，不把 unknown 补成零。

新增 `tests/agent/modules/C-phase1-accounting-usage-mode.spec.ts` 6 项，覆盖双 attempt snapshot 隔离与省略字段、取消 cleanup settlement、producer/consumer mismatch、legacy no-mode 不认证、wrapper capability passthrough 和 host mismatch。准确联合命令：

`env -u NODE_OPTIONS pnpm exec tsx --test tests/agent/modules/C-phase1-accounting-usage-mode.spec.ts tests/agent/modules/C-phase1-model-facts.spec.ts tests/agent/modules/C-phase1-cold-settlement.spec.ts tests/agent/modules/E-phase1-usage-capability.spec.ts tests/model/streaming/C-phase1-usage-mode.spec.ts tests/agent/modules/C-phase1-auxiliary-accounting.spec.ts`

前一轮准确联合命令 **73/73 passed, 0 failed, 0 skipped/todo**；本轮新增入口单独 **6/6 passed**。受影响生产入口的 strict `tsc -p tsconfig.json --noEmit` 未能全仓收口，现有无关 dirty tests 仍报告 `E-observation-review.spec.ts`、`A-phase1-compaction-binding.spec.ts`、`background-task-completion-projection.spec.ts`、`execution-world-bundle.spec.ts`、`session-execution-entities.spec.ts` 等诊断；本轮变更文件未出现在该诊断列表。scoped `git diff --check` 通过。

证据仍是本地 source/fixture 与 sidecar adapter 测试，不是外部 provider、旧 peer、跨进程冷 settlement、生产 manual/CLI 全链路或部署验收；host manifest 只在显式 capability 被双方选择时启用新语义。goal 按既有协调状态保持 `blocked`，本轮不 complete/recreate，不提交、推送或部署。

### 04:40 跨 owner 交接纠正与 P0-15–18 剩余入口（2026-10-20）

本节是对前述历史记录的纠正和交接，不把当前 dirty worktree 中的跨 owner 改动计入 C 已授权完成。C 已完成的 accounting wrapper、usage-mode 语义、辅助 consumer、compaction adapter 和冷 settlement adapter 仍按前文记录；下列文件中的改动属于 A/E 或 host/composition owner，须由对应 owner review、补齐装配并独立验收。保留现有历史记录，不据此重写或扩大 C 的完成范围。

| owner / 文件 | 当前 dirty 改动 | 交接要求 |
| --- | --- | --- |
| A — `src/agent/session/AgentSessionRuntimeBundle.ts` | 从最终 selected model port 传递 `usageMode`、query、auxiliary consumer；绑定 compaction model state；辅助调用使用 pre-durable model port；释放 binding | A 复核最终端口选择、replacement/手动调用边界、原 execution scope 与 disposal；确认缺能力时显式失败，不制造第二账本 |
| A — `src/agent/modules/llm/durableModelInvokerPort.ts` | 透传 `usageMode`、`queryInvocationAccounting`、`consumeAccounting` | A 复核 durable/replacement/query 的生命周期和旧 peer 兼容；确认 settle、record、query 仍由正确持久 owner 负责 |
| host/composition — `src/agent/modules/llm/hostModelModule.ts` | 转发可选 materialization context，并在 bound execution wrapper 保留 `usageMode` | 复核 materialize/execute 的 signal、能力协商和 wrapper 身份，不把本地 wrapper 通过声明升级成生产验收 |
| E — `src/agent/modules/transport/sidecarPorts.ts` | 将 manifest 选择的 `usageMode` 传入 `createHostModelInvokerPort` | E 复核 sidecar 公共签名、旧 peer 无 mode 路径、远端事件的 attempt/mode 校验和取消语义 |
| E — `src/cli/pilotdeck-agent-loop-default-factory.ts` | 从 `hostModules.model.usageMode` 读取并传入 sidecar ports | E 复核默认生产装配确实消费 manifest 能力，而不是仅在测试 factory 中可见 |
| E — `src/agent/modules/protocol.ts` | 暴露 usage capability、accounting query 类型/方法、`ModelInvokerPort` 可选 query/consumer 字段 | E 复核公共协议与 transport/dispatcher/旧实现兼容，确保 capability 缺失时返回明确 unknown/unavailable |
| E — `src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts` | 暴露/query accounting、manifest usage capability，以及 stream close/drain 生命周期 | E 复核 wire query、close/drain、旧客户端和错误传播；不能以本地 source 测试替代跨进程或生产证据 |

这些改动当前只代表待 owner review 的工作树状态，不代表 C 已获写入权或 A/E 已完成验收。C 不继续修改上述文件，也不提交、推送、部署或写共享 `dist`。

#### P0 剩余项

| P0 | 当前准确状态 | 未完成的验收边界 |
| --- | --- | --- |
| **P0-15 budget transport cancellation** | `src/agent/modules/budget/hostModelBudgetPort.ts` 仍未完成 budget transport cancellation；judge cancellation 已存在，但 judge 调用尚未统一为 accounting call。`src/cli/ProjectModelRuntimeBundle.ts` 仍缺最终 module-assembly/provider declaration consumption。 | E 需协调 public sidecar/client abort signal propagation、请求实际结束/close 确认和生产 assembly；不能以本地预取消或 judge watchdog 证明远端已停止。 |
| **P0-16 attempt/stream** | raw sink 工作已完成；完整 per-send accounting、dispatcher/old-peer 行为、cold settlement 和 real-provider/production acceptance 仍不完整。 | 仍需 E dispatcher/transport、A 持久 settlement、B/A consumer wiring 及真实 provider/跨进程证据；不能把 raw sink 或本地 stream lifecycle 通过视为全链路完成。 |
| **P0-17 usage/cost/stats** | unknown/completeness/calibration/scope/role 只部分连接。剩余边界包括 `src/router/RouterRuntime.ts`、`src/router/stats/TokenStatsCollector.ts`、durable settlement owners，以及 B/A/E consumer wiring。 | 需确认取消聚合、native cost 投影、retry/settlement、session scope、role policy 和 cold/live 一致性；本地 wrapper accounting 不能视作 cold/live acceptance。 |
| **P0-18 auxiliary integration** | 统一入口仍未全部接通。judge 位于 `src/router/tokenSaver/classifyAndRoute.ts:43–131`，仍直接 `judgeRuntime.complete(...)`；summary 位于 `src/context/compaction/CompactionEngine.ts:384–442`，仍依赖 compaction path。 | judge 需接同一 `ModelInvokerPort` 的 prepare/stream/drain/settle；summary 需经 `CompactionOrchestrator.ts`、`src/cli/SessionContextRuntimeBundle.ts`、`src/cli/ProjectSessionRuntimeBundle.ts` 完成生产绑定。自动/手动 compaction 的 owner 仍分属 B/A/E，缺 execution context 必须显式失败。title `src/session/title/SessionTitleGenerator.ts:76`、prompt suggestion `src/session/prompt/PromptSuggestionGenerator.ts:45`、Memory `src/context/memory/EdgeClawMemoryProvider.ts:94`/`:180` 及 public host callers 仍未证明统一 accounting、attempt、usage、cancel scope 和 hidden-resource drain。 |

因此 P0-15–18 仍是部分实现、待跨 owner 装配和验收，不能将本轮 C 定向测试结果升级为阶段 1 完成。当前协调 goal 继续保持 `blocked`；不调用 resume/complete/recreate，不进行提交、推送或部署。

### 05:14 P0-18 judge 有界接入（2026-10-20）

按批准范围，C 独占原 Router/token-saver 入口及既有 `judgeInvoker` 消费边，完成直接 prepared judge 路径：

- `RouterJudgeInvocationPort` 现在可选暴露 `prepare`/`stream`/`settleInvocation`；仍保留 complete-only legacy caller。
- `classifyAndRoute` 在三项 prepared 能力同时存在时，要求父 `sessionId/turnId/runId/operationId/invocationId` 完整且与 Router session 一致；缺身份在 `prepare` 前拒绝，零发送，不伪造父身份。
- 每次 judge 使用独立 child `invocationId` 和派生 `idempotencyKey`，沿用父 operation、deadline、取消 signal；不通过再次调用 `RouterRuntime.decide` 形成递归。
- judge stream 的正常结束、失败、取消和 timeout 都先调用原 iterator `return` 并排空 cleanup，再执行 `settleInvocation`；结算缺失或 invocation 身份不匹配为不可重试的 `JUDGE_ACCOUNTING_UNAVAILABLE`，未知不会自动重发。原模型错误与 cleanup/settlement 错误保留聚合。
- `RouterRuntime.decide` 将父 execution 传入 token-saver judge；`routerModelInvokerAdapter` 仅透传该父 context。公共 decision 类型只增加可选 local execution 字段，不增加 wire payload。

新增 `tests/router/C-phase1-judge-lifecycle.spec.ts`，覆盖一次发送/一次结算、取消排空后结算、缺 identity 零发送、complete-only 兼容、RouterRuntime 非递归接入和 unknown settlement 不重试。该入口 **6/6 通过**；与既有 `tokenSaver.spec.ts`、`C-phase1-router-facts.spec.ts` 联合 **36/36 通过**；scoped `git diff --check` 通过。

边界保持准确：这只完成原 `judgeInvoker` 已提供 prepared port 时的 C 消费逻辑。当前项目组合仍需由其 owner 将真实、非 Router-recursive 的 selected judge port 绑定到 `RouterRuntimeDeps.judgeInvoker`，并提供完整父 execution；未覆盖 title、suggestion、Memory 或 public host，也不代表真实 provider、跨进程 transport、生产装配或阶段 1 全部完成。goal 继续保持 `blocked`，不提交、推送、部署或写共享 `dist`。

### 06:14 全量 catch 日志差集：本轮 C 三项补齐（2026-10-20）

本轮按 `docs/plan/phase-1/catch-logging.md` 的 2026-10-20 差集分配和 `D.md` 第 419 节逐项实施，仅修改 C 已拥有的三个生产入口；不跨写 D/A/E 文件，不改变原错误、fallback、取消排空、未知费用或 stdio 语义。

| 文件/位置 | 原遗漏 | 实际补齐与级别 |
| --- | --- | --- |
| `src/router/tokenSaver/classifyAndRoute.ts:103/110/121` | prepared judge 的 stream、iterator drain、settle 三处 catch 只收集 `errors`，没有本层日志 | stream 原取消使用 `debug`，其他 stream 异常 `warn`；drain cleanup `warn`；settlement/身份或未知账失败 `error`。日志只带原 session/run/operation/invocation 关联，不带请求或业务载荷；仍保留原错误对象和最终聚合/fallback。 |
| `src/storage/invocationStorage.ts:523` | snapshot object 缺失分支中 `rename` 成功走 fallback 时，外层 catch 没有记录该预期缺失路径；已有 rename 失败 catch 不能覆盖成功 fallback | 在 `ENOENT` 缺失 fallback 入口增加 `debug`，保留 rename、竞态校验、cleanup 和原抛错顺序；不改变 snapshot 内容、未知费用或持久化语义。 |
| `ui/scripts/fix-node-pty.js:33/77` | `require.resolve` 失败回退到 legacy path 无日志；spawn-helper `ENOENT` 静默 | resolver fallback 增加 `console.debug`，记录固定操作和可用错误 code；`ENOENT` 使用 `console.debug`，其他 chmod/access 异常继续 `console.warn`，并安全读取 error message。没有写 stdout 协议数据，保留脚本最终 `fixSpawnHelper().catch(console.error)` 行为。 |

最小验证：`tests/router/C-phase1-judge-lifecycle.spec.ts` **6/6 通过**，覆盖 prepared judge stream/drain/settlement 日志路径对应的原发送、取消和 unknown settlement 语义；`node --check ui/scripts/fix-node-pty.js` 通过；changed router/storage TypeScript diagnostics 为空；五个改动文件 `git diff --check` 通过。未重跑历史 green suites，未执行 postinstall、构建、真实 provider 或部署。

清单结论：本轮三项 C 差集已补齐；C 生产日志全量、D 第 419 节其他 owner 清单、全项目 catch logging、阶段 1 和 P0-15–18 仍未验收。当前实际 goal 仍为 `blocked`；不调用 resume/complete/recreate，不提交、推送、部署或写共享 `dist`。

### 08:14 C 日志安全更正（2026-10-20）

根据 `catch-logging.md` 和 D.md §587 的复核，修正 C 所有的两个日志入口：`src/telemetry/catchLog.ts` 不再输出任意 `error.message`，并将 `name`/`code` 规范化为有界安全标识；`ui/scripts/fix-node-pty.js` 的 resolver、spawn-helper 和最终失败日志仅输出固定操作文本及安全的错误 `name`/`code` 字段，不读取或输出原始 message/错误对象。原业务错误、返回值、fallback、取消行为和关联字段保持不变。

定向验证：`tests/telemetry/catch-log.spec.ts`、`node --check ui/scripts/fix-node-pty.js`、受影响入口的窄范围 TypeScript diagnostics 和 changed-file `git diff --check`；未重跑 judge 或历史 green suites，未写 shared `dist`。该证据只覆盖 C 入口的日志安全更正，不代表 C 全量日志、全项目 catch logging 或阶段 1 验收完成。

### 2026-10-20 阶段1当前收口表（按原P0来源重核）

本节覆盖前文旧阻塞状态，不改历史失败或阶段0审核。来源为 `phase-0-work-items.md:148–185` 及其附录 `2933–2957` 对 C/issues P01–25 的逐项映射；P05/P22/P26–28 不借本轮扩入阶段2。实际 `get_goal` 仍是原 C objective、`blocked`、updatedAt=1792398197；继续获批工作，不 complete/recreate。本轮仅写 C 的 `src/model/streaming/streamModel.ts`、新增 `tests/router/C-phase1-native-collector-host.spec.ts` 和本 C.md；A/E/B 源码全部只读。

| 原来源子项 | 当前已实现与原证据位置 | 实际未实现／缺证与准确owner |
| --- | --- | --- |
| P0-15 / P13、B-X04-001 prepared旧代 | Registry/Router adapter 原 generation capability、合法同端口spread、替换后明确拒绝已实现；本文件 generation/三参 materialize 记录，`C-phase1-model-facts.spec.ts`、registry专项 | 旧无generation外部port不认证replacement；严格旧peer/实际外部插件替换仍缺证，不再称公共getter未交付 |
| P0-15 / P16 prepare、P17 deadline、P18 materialize | `modelExecutionDeadline.ts`、host/router adapter 及 host module 三参context已消费原signal/绝对deadline；本文件19日三参/32+5+14及实际dispatcher1项记录，B请求准备记录 | 已有同进程/fixture证据不能证明远端provider停止；stdio/TCP每方法取消及旧peer组合仍需E按实际边补证 |
| P0-15 / P19 budget及默认装配 | `hostModelBudgetPort.evaluateRequestBudget`已传host-local `abortSignal`且不入payload；`ProjectModelRuntimeBundle.stage`已调用assembly声明校验；E.md05:44前后真实TCP/budget记录，`E-phase1-usage-transport-settlement.spec.ts:247` | 撤销旧“budget在途取消/assembly尚未实现”；当前budget测试为client取消注入，未证明远端精确count全部取消与失败来源矩阵 |
| P0-16 / P01 sink与snapshot独立 | Router.execute显式sink缺workspace在发送前拒绝；与snapshot分离；`C-phase1-router-facts.spec.ts`及本文件P01记录 | E生产不同profile显式sink两配置/真实外部链证据仍单列，不能用开关存在代验收 |
| P0-16 / P03逐发送单账 | native onTransportAccounting原requestId→Router→原M13 observer→adapter；去重/冲突/零send已有实现；本文件17:13逐发送记录50/50，B.md逐发送12项 | 旧custom无callback仍single_attempt_estimate，不能认证全部attempt；真实远端provider及跨进程完整同事实组合缺证 |
| P0-16 / P06 Google、P07 terminal、P09未next lease、P11 retired drain | streamModel/Registry实际return及yield cleanup排空、terminal和retired收集已实现；stream-lifecycle20项、registry11项记录 | Google为原SDK形状fixture，未证明远端SDK资源释放；shutdown远端/不同provider profile仍缺证 |
| P0-16 / P08重启去重 | JsonlInvocationLogSink锁内原JSONL事实幂等/冲突、pending拒绝；本文件08:13记录39/39，含独立进程重投 | raw sink不是冷结算权威；断电/fsync/遗留锁自动接管未实现，未擅自承诺 |
| P0-16 / P12 close、P15 terminal pull | host close确认及dispatcher completedStreams/streamPulls/streamClosures和settlements缓存已存在；本文件host23项、E模型/transport记录 | 撤销“dispatcher尚无实现”；E真实TCP用例是人工module回复，不是原collector/原持久owner的同一跨进程链，严格旧peer缺证 |
| P0-17 / P02取消usage、M13.c.2 nativeCost | B run聚合一次/取消保留，A projection与checkpoint保留nativeCost已实现；B.md P0-17取消16项/04:14显式mode项，A `A-phase1-projection.spec.ts:112/138`与E.md native admission live/cold0.75记录 | 同一真实provider取消→host结果→新turn→完整冷hydrate联合仍缺证；collector/结果/settlement是不同投影，不能互充权威 |
| P0-17 / P04未发送估费 | native空发送数组保留attempts=[]，compat无usage且无output不估输入/费用；`C-phase1-transport-accounting.spec.ts:87`、本文件逐发送50/50 | 旧custom仅request_started不是真实send证明，coverage保持降级；不能把compat估算认证为逐send账 |
| P0-17 / P10 Anthropic、usage mode | start input/cache已发usage；assembler/zeroUsage/adapter支持显式snapshot/delta；本文件04:14/04:20与usage-mode6项；本轮native collector聚合及JSON/nonstream完整出口已修，14项见下 | native默认无mode时last usage仍会丢Anthropic start字段，不能称默认已修复；默认启用待协调选择，构造点见下；不同provider真实协议profile仍缺证 |
| P0-17 / P21、M13.a.1校准 | `streamModel.request_started`已有实际requestFingerprint，协商stream有原requestId作为attemptId；原assembler已有usageByAttempt | **B-owned** policy仍将assembled总量匹配最后request fingerprint，协调已派B；C提供下述只读接口，不跨写，不宣称校准完成 |
| P0-17 / M13.b.2迁移、冷结算 | migration独占link发布、append/锁/IO失败可见；本文件stats15项；A.md02:44原Transcript单fact/query及能力门禁，E.md `E-phase1-cold-settlement.spec.ts`主+summary新writer纯query1项 | 不再列“完全无冷owner/未接线”；外部backend/严格reader未认证，跨进程host/真实provider结算同链仍缺证；原迁移overlap失败历史保留 |
| P0-17 / M13 stats→host、scope/role | `TokenStatsCollector.observe/rebuildFromJsonl`→`ProjectRuntimeRegistry.usageSnapshotForSdk/modelUsageSnapshotForSdk`→SDK已有live/cold完整性8项（E.md18:14后记录）；disabled显式subagent额度已按21:14裁决实现 | **E缺失scope输出仍不一致**：给不存在session，usage取project总量，modelUsage却以缺sessionKey取空models，均标project。E交兼容方案，不改C查询伪造零；本轮新4项仅补native→真实collector→host连接 |
| P0-18 / P14 judge | C completeDirectJudge已按child invocation prepare/stream/drain/settle；E CLI同原ModelRuntime构造非递归prepared端口；本文件05:14 6项、E.md05:44 2项 | **实际未闭合**：E `createPreparedJudgeInvoker`只有withInvocationAccounting内存账；model.stream未接onTransportAccounting/原M13，未注入原Transcript settlement/query或strict consumer，C classifier未消费query/consumer。不能用settle计数证明逐send/冷账 |
| P0-18 / P20 summary、P23 title/suggestion | C compaction adapter+consumer，A plain port/cell及manual原operation，E CLI装配和主+summary真实JSONL冷query已接；A.md native title/suggestion39项；本文件consumer12项与E冷settlement1项 | 旧custom/complete-only保留compat但不认证统一；真实provider、严格旧peer和每入口联合矩阵仍缺证，不再称native title/summary一概旁路 |
| P0-18 / P24 turn及独立Memory | A cell/IndependentMemoryOperation原restore/start/settle/terminal，B scope及timeout drain，E captured generation/lease/controller已交；A.md独立10项、E.md独立memory17项及heartbeat单项记录 | E记录原package exports仍指旧lib，source loader组合不能代表运行产物；B已交隔离包待E正常包导入组合。保留staging close ERR_INVALID_STATE日志限制，不以Memory单项结束阶段1 |
| P0-18 / P20 host auxiliary、P25 public host | `hostModelServices.ts:43`仍router.stream，`activeRuntimeModelPorts.ts:156`仍runtime.model.stream | **实际未实现**统一原父身份/逐send/cold结算/consumer；public requestId/principal不是持久准入，需E复用原generation及A真实准入方案。缺scope不得填假身份或借别的turn；不跨写 |

#### 本轮必要新验证及C最小修复

新 `tests/router/C-phase1-native-collector-host.spec.ts` 用native ModelRuntime原SSE解析和一次fixture fetch，经Router原发送callback→真实TokenStatsCollector JSONL→ProjectRuntimeRegistry两个真实映射；仅resolve注入真实collector，不注入settlement/统计数组。snapshot/delta × 正常/取消4项修前 **0/4通过**：先覆写invocation.usage再合并导致input字段丢失（delta还重复当前帧）。生产仅在原SSE/Google每chunk先规范usage一次，保留同chunk text先yield时已报usage，Google finally也复用该聚合点；无mode保留last-event行为。

修后新入口最初 **4/4通过**，真实attemptId/单发送/单统计行/重复settle无增量、input7/output2/total9/nativeCost0.5、completeness及host live与fresh collector冷读一致。该cold是stats JSONL重建，**不是Transcript cold query或跨进程**，无远端provider/Gateway网络/SDK真transport。strict ES2022/NodeNext noEmit 首轮2诊断（Google闭包可选invocation、新测试partial runtime断言），修正后exit0。工具链Node22.23.3/pnpm10.32.1，不写shared dist/lib、不提交推送部署。

协调随后明确要求直接补JSON/nonstream合同，现已实施：私有completeNative返回原response及原InvocationAttempt，公开complete仍只返回原response；JSON流出口及supportsStreaming=false完整响应经本地negotiatedResponseEvents，仅显式mode时在usage带同一次原requestId，不再合并已完整存入attempt的usage，delta不双加。nonstream协商request_started在原complete返回后携带原attemptId，无mode仍保留发送前原事件；没有新增ID、发送或retry。缺usage不造event/费用，原transport数组仍为账单来源。

新入口扩为 **14/14通过**：前4项collector正常/取消，snapshot/delta各direct complete1项、JSON/nonstream×有/无usage共8项，验证原请求stream开关、原attemptId、原assembler与原collector相同7/2/9/0.5，缺usage保持unknown。新增8分支首跑因测试没注入usageObserver而无session bucket失败，修正夹具后通过，保留失败不skip。生产改动影响旧complete返回及chunk取消边，故仅按名称复验`C-phase1-transport-accounting.spec.ts`的direct complete/stream一次交付、native cancel/return、Google finalizer及nonstream retry共 **10/10通过**，不是重跑历史整套。E并发将Gateway aggregate改为可选后新测试strict出现5条可选性诊断，增加assert.ok验证session aggregate存在，随后strict exit0。三文件whitespace以tracked diff-check及untracked no-index --check实查，无诊断（no-index exit1表示存在diff）。

#### 交B的准确只读attempt来源

现有 `src/model/streaming/assembleModelMessage.ts` 导出 `ModelMessageAssemblerState.usageByAttempt: Map<string, CanonicalUsage>`，由原 `applyModelEventToAssembler` 单一聚合；B当前streamModelResponse已持有该state，可按实际request_started.attemptId读取并 `structuredClone`，无需C新增assembler或公共类型。建议B私有ResponseSnapshot.executedRequest最小增量 `attemptId?: string; usage?: CanonicalUsage`，在原响应出口绑定最后实际request的attemptId对应值，policy验证同fingerprint/provider/model且真实对应usage后使用该usage。协商事件缺attemptId、legacy无mode、缺usage、取消、多个实际请求无法唯一映射时不校准，run总usage与账保持原样。onTransportAccounting原ModelAttemptAccounting含attemptId/usage，但**不含requestFingerprint**；不得按数组最后项或provider/model猜对应。两attempt不同fingerprint测试由B唯一写。

#### usage默认启用及跨owner最小交接

- A准确构造点：`AgentSessionRuntimeBundle.compose:205` 默认 `createRouterModelInvokerPort(router, options)` 没传usageMode；plain/durable wrapper已保留选中mode，但不能自行推导producer能力。E独立Memory `ProjectRuntimeRegistry.withIndependentMemoryOperation:470` 同样未传mode。
- E producer来源：`ProjectModelRuntimeBundle.stage` 分native registry / providerFactory / borrowed modelFactory；`ProjectRouterRuntimeBundle.stage`消费同原model owner。只有已验证native实现可以选择新mode，factory/custom不能凭类型/manifest存在自动声明。现有RouterModelInvocationPort/AgentRouterRuntime没有明确producer usageModes查询合同；需要时最小可选只读 `getSupportedUsageModes?(providerId: string): readonly CanonicalUsageMode[]` 由协调定owner，未知返回无能力，不能给旧peer补默认。
- 选择后的路径已有：C adapter options.usageMode→RouterExecuteContext→ModelRuntimeOptions；hostModelModule→E dispatcher manifest `.model.usageMode`→`pilotdeck-agent-loop-default-factory:95/179`→host port strict agreement→同一assembler。SSE/Google可显式选择，JSON/nonstream出口本轮已补；producer标记遗漏不再作为当前阻塞。**尚未默认启用**，仅当前native实现与已验证consumer可提请snapshot选择；第三方factory、借入model和旧peer能力不能推定，Google/Anthropic真实provider验证未被本地测试替代。
- judge跨E/C最小方案待协调：E factory保持一参兼容，拟第二可选options传 `settlementPort?: ModelInvocationSettlementPort; consumeAccounting?: NonNullable<ModelInvokerPort["consumeAccounting"]>`，但factory项目级本身无当前调用Transcript owner，必须从真实父operation来源逐调用提供，不能捕获最近session。E直接model.stream仍须将原onTransportAccounting送原M13一次；如需C新adapter应先明确原observer准确注入签名，不能用Router递归或另建collector代替。
- scope缺失由E协调：两个现有query方法保持当前入参，若选择缺session明确失败可沿原DialogGatewayError拒绝；若选择返回unknown应由E在Gateway/SDK可选字段明确requested/actual scope及原因。C `sessionSnapshot(sessionId): SessionBucket | undefined` 和 `modelUsageSnapshot(sessionId?): RouterModelUsageAggregate[]` 已真实区分缺bucket，不能把空数组认证成project零消耗。

P0-28本轮仅确认工具链；旧SSH /v1/models可达记录未刷新，不当作当前provider readiness。P0-30 retry、冷identity、role/disabled已有裁决并已实施，不再通称待裁；scope、usage默认选择及上述精确auxiliary跨边仍待协调/实现。当前结论：P0-15–18均有大量已交实现，但剩余明确缺陷与关键缺证尚在，保持部分完成；阶段2–5不启动，日志独立门禁不由本表替代。

### 2026-10-20 provider usage能力准确合同交协调

本次仅更新C.md；只读核对ModelRuntime、Registry、RouterModelInvocationPort、RouterRuntime、原adapter及judge调用。现有合同只有显式usageMode选择，没有producer支持集合查询；故下列是**待协调锁定的新增可选合同**，不是已经实现，不据既有14+10重复测试或开启默认模式。C可独占实现前四文件及既有routerModelInvokerAdapter；`AgentRuntimeDependencies.ts`的AgentRouterRuntime结构声明归A/E协调，不跨写。

```ts
// src/model/ModelRuntime.ts / src/router/provider/RouterModelInvocationPort.ts
// / src/router/RouterRuntime.ts，以及A/E的AgentRouterRuntime结构声明：
getSupportedUsageModes?(
  providerId: string,
  expectedGeneration?: number,
): readonly CanonicalUsageMode[] | undefined;

// ModelRuntime可选透传同一Registry的真实代次；静态native runtime不编造代次。
getProviderGeneration?(providerId: string): number | undefined;

// src/model/providers/ModelInvocationProviderRegistry.ts 的route-bound provider：
getSupportedUsageModes?(): readonly CanonicalUsageMode[] | undefined;

// 原ModelRuntimeOptions，仅本地acquire门禁，不入wire、不成为持久身份。
expectedProviderGeneration?: number;
```

`undefined`表示未知、缺route、已retire或expectedGeneration不符；`[]`表示显式无支持模式，两者均不能自动选新mode。已有provider自带方法才透传声明；providerFactory/borrowed ModelRuntime缺方法原样未知，不按protocol、品牌、函数引用或factory分支猜测。原native实现`createModelRuntime`对配置中存在的provider、`createNativeModelInvocationProvider`对自身route返回冻结的`["snapshot", "delta"]`；这是本地事件合同能力声明，不是远端provider真实性/取消验收。返回值只读副本，不能让caller修改影响未来查询；非法声明拒绝或unknown，不能认证任意字符串为mode。

| C准确路径/符号 | 实施后应有行为（当前未实施） |
| --- | --- |
| `src/model/ModelRuntime.ts:14/44` ModelRuntime、createModelRuntime | 可选查询及native已配置route声明；静态runtime遇expectedGeneration必须unknown，不能假设generation=0 |
| `src/model/providers/ModelInvocationProviderRegistry.ts` ModelInvocationProvider、getProviderGeneration、stream/complete、createNativeModelInvocationProvider、createModelRuntimeFromProviderRegistry | 查询从同一个active entry取generation/provider并对expectedGeneration比对，调用provider声明后再确认entry未变；facade只委托；stream/complete取得真实lease后先比较expectedGeneration，再对**lease.provider**检查显式mode，失败release后零provider调用。不能先查active而实际执行另一个lease |
| `src/router/provider/RouterModelInvocationPort.ts:6/29/47` 两adapter | borrowed runtime仅透传实际方法/真实generation，缺声明unknown；registry adapter透传原查询及预期generation，不给所有factory补native能力 |
| `src/router/RouterRuntime.ts:143/594/1180` 返回面、execute及streamAttempt | 查询委托同一个modelInvoker；每次实际streamAttempt在任何await/发送前捕获该request.provider真实generation、校验mode，向同一调用传expectedProviderGeneration。不以decision首provider能力覆盖fallback provider |
| `src/agent/modules/llm/routerModelInvokerAdapter.ts:75/93/120` prepare/stream | 在decide完成、实际decision.provider已知后读取generation及支持mode，物化后复核；在现有opaque symbol能力中固定provider+generation+选中mode，stream沿原绑定拒绝过期。不在project/session创建时按配置默认provider一次性判断全部请求 |

**retry/fallback门禁：**prepare主provider按已固定generation执行，变代沿现有prepared_provider_replaced零send拒绝；同一Registry lease内部native安全retry保持该lease与mode。Router层若再次streamAttempt，主provider不得静默迁移到新代；fallback切换provider时单独捕获那条实际route的generation并查询同mode，acquire检查此generation。缺能力、mode不支持或代次变化均明确拒绝、无该次send，不降级成无mode混合流、不借新provider重试unknown；之前attempt事实和原settlement保留。只以readonly查询无法形成执行门禁，必须同步交付lease检查，不能先默认启用后补保护。

**A/E消费建议：**先将上述查询透传到A/E的AgentRouterRuntime准确结构声明，再锁定C adapter本地可选选择策略，例如原options追加`preferredUsageMode?: CanonicalUsageMode`（无值legacy）；其含义是prepare按实际route支持情况选择，不能在项目级直接发布硬编码`.usageMode="snapshot"`。现有ModelInvokerPort.usageMode是port级属性，无法单独表达逐prepared/动态route选择；因此协调须在两种兼容方案中明确一种：一是只对一个能力已固定的provider/generation建立显式mode port，未知route/fallback拒绝；二是由E给PreparedModelInvocation增加可选usageMode并让同prepared consumer/host manifest协商消费。第二种涉及公共协议，C不自行新增字段。A默认session与E独立Memory的构造点仍是前节205/470；不对整个project、外部选中port或旧peer无条件启用。

最小新验证应仅覆盖native声明、custom/borrowed无声明、stale generation、query期间替换、lease实际provider拒绝，以及native主route→不支持mode的fallback零send和supported fallback各原事实；不重跑producer14+10。

#### judge逐调用持久owner最小注入（待协调锁定）

E `ProjectModelRuntimeBundle.createPreparedJudgeInvoker(model)` 是project级原model consumer，当前只返回withInvocationAccounting内存账；C `completeDirectJudge` 虽生成正确child invocation并等待settle，仍没有原Transcript确认。**建议不用项目级固定settlementPort参数**：该factory跨session复用会错绑owner。最小本地per-call合同可为：

```ts
type JudgeAccountingScope = Readonly<{
  settlementPort: ModelInvocationSettlementPort;
  consumeAccounting: NonNullable<ModelInvokerPort["consumeAccounting"]>;
  observeAttempt: (attempt: ModelAttemptAccounting, context: ModelExecutionContext) => void;
}>;
// 原native parent session/admitted operation构造闭包提供，不能由字符串查最近session。
resolveJudgeAccounting?: (child: ModelExecutionContext) => JudgeAccountingScope;
// E project级judge可选绑定入口，旧prepare/stream/settle保持兼容：
forExecution?: (
  context: ModelExecutionContext,
  scope: JudgeAccountingScope,
) => Required<Pick<ModelInvokerPort, "prepare" | "stream" | "settleInvocation">>;
```

A在实际`AgentSessionRuntimeBundle`原recorder/Transcript能力门禁处构造受session/turn/run/operation限制的scope resolver；独立admitted operation沿其原recorder同样提供，不新建session/账。resolver可接受同parent operation下由C生成的child invocation，必须拒绝foreign parent和已释放owner。E把resolver沿原host-local调用/RouterDecisionInput传给C classifier，不能将函数或writer放进wire/context公开payload；若sidecar发起，则在原host handler从已绑定operation恢复scope。缺能力legacy可以保留complete-only兼容，但新native统一路径需在prepare之前拒绝，不默默回退旁路。

C先创建child context，再resolve(scope)并调用E的forExecution，原signal/deadline不改；E scoped judge以同原ModelRuntime发送、从原onTransportAccounting原数组得到coverage/attempts，重复callback幂等/冲突拒绝，每attempt调用原M13 observer恰一次（需C抽出既有Router observer入口时另锁准确writer，不能再建collector/递归Router.decide）。stream实际drain后先await原settlementPort.record(五字段child identity, 原账)，query同owner仅用于确认/恢复，不触发模型；然后C在匹配settlement后await原consumer。query缺事实保持unknown、失败/冲突reject，不能以process_local/unconfirmed consumer或withInvocationAccounting snapshot宣称durable。主结果fallback语义保持原约束，错误/cleanup/record/consumer原对象保留。A/E确认resolver最小路径及M13 observer准确注入后C实施自身classifier/adapter边，不跨写。

### 2026-10-20 usage只读能力与lease门禁实施登记

协调已批准上一节可独立C域合同：本轮唯一writer为`src/model/ModelRuntime.ts`、`src/model/providers/ModelInvocationProviderRegistry.ts`、`src/model/streaming/{usageMode,streamModel}.ts`（后者仅ModelRuntimeOptions本地代次字段）、`src/router/provider/RouterModelInvocationPort.ts`、`src/router/RouterRuntime.ts`及新增`tests/model/providers/C-phase1-usage-capability.spec.ts`。native声明本地事件能力；custom/borrowed只透传自身声明。实际lease与每次Router retry/fallback复核，legacy无mode不增加门禁；不默认启用，不改A/E结构、公共Prepared或judge方案，保留dirty/失败与原goal。

已交付准确签名：ModelRuntime / RouterModelInvocationPort / RouterRuntime 可选只读 `getSupportedUsageModes(providerId: string, expectedGeneration?: number): readonly CanonicalUsageMode[] | undefined`；Registry provider为route-bound无参同返回，Registry/facade/adapter委托同原owner。native配置route返回冻结snapshot/delta；静态runtime不编造generation，收到expectedGeneration返回unknown。缺声明unknown、显式[]及非法/稀疏数组均不能选mode，副本冻结。

Registry查询在声明回调后重查同entry；stream/complete取得实际lease后先比expectedGeneration，再验证lease.provider声明，拒绝释放且零provider调用。Router每次streamAttempt查询该实际route，主route沿execute原generation、fallback首次绑定自身generation，同执行重试复用该代次并重新查询mode；acquire收到同expectedProviderGeneration。query到acquire替换明确prepared_provider_replaced；unsupported明确model_usage_mode_unsupported；发送前拒绝不造coverage/attempt，先前原账仍保留。已接纳的旧lease继续旧provider，替换后的新provider不能反向授权旧lease。

新专项 `tests/model/providers/C-phase1-usage-capability.spec.ts` **11/11通过，0skip/todo**：native/unknown/只读副本、查询内替换、stale及真实lease、complete拒绝释放、真实native producer fixture主调用401→未知fallback零发送、supported fallback原两事实一次交付、fallback retry变代/能力变化零额外发送、query-acquire窗口零伪造账。首轮9/9通过但strict因测试误从barrel导入CanonicalUsageMode报1诊断，改为canonical直接类型导入；扩展11项及稀疏声明修正后最终source测试exit0（ad9e38）、strict ES2022/NodeNext noEmit exit0（1e6bbc）。仅新入口，**未重跑既有14+10**。tracked scoped diff-check exit0；新增文件空白检查另续记。

默认协商仍关闭；逐prepared动态选择需A/E公共字段及consumer批准。AgentRuntimeDependencies/public Prepared/judge未改，judge逐调用原持久owner方案仍待A/E确认；该11项是本地native fetch/自定义provider fixture，不是远端provider取消、Transcript冷查询或全阶段验收。无shared dist/lib、安装、提交推送部署。

本节新增文件的no-index --check（test、usageMode、C.md）均无诊断，exit1只表示与/dev/null有diff。协调后续批准逐prepared方向：E先发布可选PreparedModelInvocation.usageMode与prepare(input).usageModes允许集合准确合同，C随后唯一写routerModelInvokerAdapter/accountingModelInvokerPort；hostModelInvokerPort整文件归E，AgentRuntimeDependencies/session wrapper归A。签名未落前不引用假字段，缺显式允许集合保持legacy。

### 2026-10-20 P0-28已有配置最小真实调用登记

按用户新增授权，旧P0-28“不运行真实联合验收”仅为历史准备阶段限制，现允许已有合法配置/授权环境内的P0-15–18最小真实provider调用，不扩完整联合验收。只读盘点来源`/Users/a1/.pilotdeck/pilotdeck.yaml`，worktree本地项目配置不存在，当前进程未注入匹配的provider key环境变量。已有moonshot/openai:kimi-k3；provider1/openai:qwen3.6-flash-distill、deepseek-v4-flash-0731、claude-sonnet-5；provider2/anthropic:claude-sonnet-5、CLAUDE_5boy00；provider3/openai:ep-glm52、ep-hackthondsv4vision、ep-hackthonglm53、ep-hackthonhy3、ep-hackthondsv4flash、ep-hackthonm3；TestProvider/openai:model。均有配置凭据但尚未探测可达，不输出key/URL/完整配置；Google为无配置，不能称不可达。其它配置保持未运行，不扩模型矩阵。

唯一新增验收入口登记`tests/model/providers/C-phase1-real-provider.ts`，证据生成至`docs/plan/phase-1/C-real-provider-20261020.json`。只选原agent.model `provider2/CLAUDE_5boy00`，原配置解析/native provider→Registry→Router→原assembler及M13 observer；显式snapshot门禁（不是默认协商已启用），两次最大调用：短完成和首次内容后abort并继续drain。内存中把request/stream retry设0、每调用绝对timeout45秒、完成max128/cancel max256，不修改原配置、不新建远端资源、不跨host、不安装/部署。保留脱敏raw response、原ID/usage、费用来源unknown；若出错明确可达/未运行/失败。P0-18 judge/原Transcript owner仍待协调，不能由此native主调用认证。

真实入口strict noEmit exit0（ed72e8），一次执行exit0（32b2e5）仅表示证据已保存，**验收失败**：HTTP200/SSE明确`api_error: 模型不存在`，Router按原保守合同RESULT_UNKNOWN，原attempt `4e53cc91-0e73-441d-8cf6-c7de7a160742`仅一条failed/M13观察，raw outcome=incomplete、responseComplete=false，无usage及金额、费用来源unknown。Registry正常释放；已证明endpoint可达，未证明选中模型可用。完成前置失败后cancel分支**未运行**，无排空或远端停止认证，其它配置保持未运行；没有换模型/跨host/重试。raw与原事实见同目录JSON，未保留key/URL/完整配置。

### 2026-10-20 逐prepared C adapter实施登记

E.md1336准确接口已实读：PreparedModelInvocation.usageMode、ModelInvokerPort.preparedUsageModes、prepare(input).usageModes均可选；握手仍由E实施。本轮C唯一writer为`src/agent/modules/llm/routerModelInvokerAdapter.ts`、`src/agent/modules/llm/accountingModelInvokerPort.ts`及新增`tests/agent/modules/C-phase1-prepared-usage.spec.ts`。prepare在decide真实route/generation与调用允许集合取交集，将mode同原symbol capability固定，物化后再核代次；无允许集合不自动选择，固定显式旧port保持严格合同。accounting沿同prepared mode验证、消费原聚合helper，不新增assembler/ledger。host整文件归E、A结构/wrapper不跨写。

### 2026-10-20 judge共享类型先交A/E（获批实施）

新增唯一共享类型文件`src/router/provider/JudgeAccountingScope.ts`，准确导出：`JudgeAccountingOwner={settlementPort: ModelInvocationSettlementPort; consumeAccounting: NonNullable<ModelInvokerPort["consumeAccounting"]>}`；`JudgeAccountingBinding={resolve(child: ModelExecutionContext): JudgeAccountingOwner; dispose(): void|Promise<void>}`；`JudgeAccountingOwnerFactory=(parent: ModelExecutionContext)=>JudgeAccountingBinding`；`JudgeAccountingResolver=(child)=>JudgeAccountingOwner`；`JudgeAccountingScope=JudgeAccountingOwner & {observeAttempt(attempt: ModelAttemptAccounting, child: ModelExecutionContext): void}`；`ScopedJudgeInvoker=Required<Pick<ModelInvokerPort,"prepare"|"stream"|"settleInvocation">>`；`JudgeInvokerForExecution=(child,scope)=>ScopedJudgeInvoker`。全部readonly/host-local，不入metadata/wire/持久schema。

C adapter准确注入点已落`RouterModelInvokerAdapterOptions.judgeAccountingOwnerFactory?: JudgeAccountingOwnerFactory`，A可直接named import消费。C每次prepare调用factory(parent)，resolve只活在该次awaited decide/classifier，finally await binding.dispose；A resolve核对parent四字段/child独立身份并包原record/query/consumer，A负责原owner退休排空，不能用空observer满足类型。C在Router原usageObserver处给Owner追加observeAttempt，E `RouterJudgeInvocationPort.forExecution?: JudgeInvokerForExecution`已落，按child/scope用原ModelRuntime发送及原settlementPort确认，C随后query同账后await原consumer。仅类型/选项/forExecution先交，生产链与测试继续实施，未宣称judge已通。

共享类型/forExecution/adapter选项定向strict exit0（49c41b）。逐prepared新入口5/5及strict exit0（532709/d5dffb），新增judge入口`tests/router/C-phase1-judge-owner.spec.ts`4/4通过（04a1d4），覆盖原prepare等待consumer、原observer重复事实只入一次、过期/foreign resolver拒绝、原query unknown拒绝、缺native owner零发送、consumer原错保留且不重试。首次judge strict遇A并发新增resources字段尚未落声明的依赖诊断`AgentSessionRuntimeBundle.ts:362 judgeAccountingBinding`（599686），未跨写A，待其落盘后重验。judge当前C消费scope已实现，但A原session owner/E scoped sender的真实组合仍需各owner验收，不把fixture内存query当耐久证明。

P0-28追加授权仅允许同provider2原已配置`claude-sonnet-5`作为显式验证选择，已核parse结果为anthropic且模型存在。入口仅增加`C_REAL_MODEL`显式选择这两个批准模型，默认失败证据不覆盖；备用证据写`C-real-provider-sonnet-20261020.json`。不改用户默认/配置、失败即停不遍历其它模型。

#### 当前C交付与最终验证

三个新专项最终联合 **20/20通过，0skip/todo**（dd0fc7），覆盖provider11、prepared5、judge4；四个新入口联合strict noEmit **exit0**（e58213），A并发resources声明已补齐，先前诊断保留。此联合是在accounting每wrapper私有symbol及observer child核对的新改动后复验，不累计先前重复运行；原producer14+10未重跑。共享judge类型已可编译交A/E，原observer定价/写入提取到同Router私有observeAccountingRecord，judge原attempt重复回调去重、异账拒绝，主路径仍finally交原事实。classifier scoped路径缺owner/observer零send，drain→settle→原query同账→consumer全部await；scope/record/consumer失败原错传播，不自动改child重发；旧complete-only/旧prepared无forExecution兼容单列保留。A/E原native session+CLI组合/cold/释放gate由各owner验收，C的fixture不代替。

真实备用执行 **两次send且无retry**（70b3e6，入口exit0），`C-real-provider-sonnet-20261020.json`保存完整脱敏raw与原事件/账：

- 完成：HTTP200、raw success/responseComplete=true，原attempt `0dc01473-5027-4446-9d8a-5741c0d81b9d` completed；provider usage input76/output1/cacheRead6434/cacheWrite2352/total8863，原assembler/原M13各一条同值。初始snapshot426/1最终被原最终快照替换，无重复相加。
- 取消：HTTP200，首次内容后沿原signal abort并等迭代收尾及Registry dispose完成；原attempt `3d09dd9b-9df3-4f43-81b7-450897330c76` cancelled，raw aborted/responseComplete=false，保留取消前provider usage29/1/0/0/30，assembler/M13各一条同值。未得到最终远端usage或远端停止确认，不能将本地drain认证为远端计算终止/完整账单。
- 原nativeCost两次均缺失，**实际provider费用unknown**。原Router按既有策略另投影 `built_in_estimate` 0.0092292与0.000102 USD，证据原样保留来源，不能删估价冒称原事实全unknown，也不能把估值称provider实付。不输出key/URL/完整配置，不修改默认模型；默认CLAUDE_5boy00缺失仍未解决，其原失败JSON保留。

上述是真实Anthropic配置的native→Registry→Router→assembler/M13最小证据；不是默认usage协商、sidecar、原Transcript冷账、judge、Google/OpenAI矩阵或阶段1全验收。没有购买/安装/跨host/部署、shared dist/lib、commit/push，所有test/type/real exec会话已收取退出。

受影响旧兼容入口只复验`C-phase1-judge-lifecycle.spec.ts`6项及`C-phase1-accounting-usage-mode.spec.ts`6项，共 **12/12通过**（ce02e3），确认旧complete-only、旧无forExecution prepared、固定port mode及取消聚合保留；不是重跑原producer14+10。最终tracked scoped diff-check exit0，新文件no-index空白检查无诊断；不外推全仓类型或真实宿主联合验收。

### 2026-10-20 本组有界goal与剩余门禁续接

按用户最新交接先实调get_goal：threadId=01a1450c-8473-7373-816d-060e675ec0f8，objective原文为“完成 C 组阶段1 M12–13/P0-15–18 已分配模型事实与统计实现及适用定向验证，配套 P0-28 provider 准备/P0-30 相关裁决。仅在 /Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck 按 docs/plan/phase-1/C.md 逐文件唯一 writer 推进，保留既有 dirty；公共边界先协调，记录实际依赖与未完。保留 API v2、Host Transcript/ContextStore owner、unknown、实际 drain/单次终态，不建第二权威 store/registry/retry/history。仅所有已分配实现与适用验证完成才 complete，局部PASS/文档/依赖不代表完成；不启动阶段2/联合验收/开放搜bug，不写共享dist、不提交推送部署，完成后停止。” 实际status=blocked、updatedAt=1792398197、tokensUsed=2308119、timeUsedSeconds=5291，无预算。该未完目标覆盖当前任务，未虚假complete/create替换；旧objective中的联合验收准备限制按README最新授权仅允许阶段1适用组合验证，不启动首里程碑/阶段2–5。

工具update_goal仅支持complete/paused/blocked，不支持改objective或恢复active；当前不能把blocked工具状态改成active，恢复须用户在应用恢复原goal。这里没有调用不存在的resume或声称工具报错，文档也不冒充工具goal。在现有授权下继续具体实现和验证，不因该工具限制停止。

本轮范围：补C router adapter新catch两处定位日志（prepare与judge scope release，按原signal取消debug/其他error及cleanup warn，保留原错/聚合）；新增C专项验证实际A原JSONL owner→C prepare/Router/classifier→E scoped sender→C原M13→query→consumer完整链，已有20/20、12/12及真实provider证据不重复当新成绩。本组日志按catch-logging.md整文件例外盘点C目录及C-owned llm文件，制作逐handler清单并人工复核，不扫描其他owner或改hostModelInvokerPort。

实施登记增量：A已在`tests/agent/session/A-phase1-judge-accounting.spec.ts`新增完整native组合用例，C不重复建同链入口、不写A文件，只按test-name-pattern消费该用例。C新增`tests/router/C-phase1-prepare-catch.spec.ts`验证本轮两个catch的真实stderr、取消级别与原错/AggregateError；新增`tests/telemetry/C-catch-inventory.mjs`及输出`docs/plan/phase-1/C-catch-inventory.json`，列C核心/UI/scripts/内联脚本的handler、位置、局部日志证据与需人工判读项。清单脚本只读生产文件，生成文档附录，不修改生产源码；静态日志命中不自动宣称逐分支动态覆盖。

人工分支核对增量登记：`src/storage/invocationStorage.ts:523`对象检查的非ENOENT重抛缺本层日志（仅有外层记录），补warn；`src/agent/modules/llm/accountingModelInvokerPort.ts:152`按原deadline.signal将预期取消记debug并带原session/run/operation；`ui/server/pilotdeck-bridge.js:2128`将既有runChat异常日志移到catch入口并复用原safe helper，避免错误整理先抛而漏记，不改变原业务错误转换/返回/重连。对应最小验证为本轮C catch专项及原bridge服务测试；不运行postinstall/构建。

逐prepared组合登记新增C-only `tests/agent/modules/C-phase1-native-usage-bridge.spec.ts`：原native Registry→Router→真实collector→C adapter→E原dispatcher→E host consumer，分别显式snapshot/delta与旧连接缺声明，验证原attempt/usage/金额一致及冷stats同值。真实TCP新旧握手本身沿E已交5项，不在C复制握手状态机；本组合只手动调用dispatcher原bindModelUsageModes建立已协商代次，因此不冒称TCP端到端/默认启用。

日志关联字段纠正登记：人工发现早前C日志将provider/model/extension/turn/attempt编号填进operationId，违反原ID规则。仅改日志字段，路径为`src/telemetry/catchLog.ts`（增可选providerId/modelId/extensionId/turnId）、`src/model/streaming/streamModel.ts`、`src/model/providers/ModelInvocationProviderRegistry.ts`、`src/model/config/parseModelConfig.ts`、`src/model/session/NativeSessionModelSelectionPort.ts`、`src/router/RouterRuntime.ts`、`src/router/policy/RouterRequestMaterializer.ts`、`src/router/tokenSaver/classifyAndRoute.ts`及本轮bridge。真实logicalCallId作为invocationId，judge使用原execution的run/operation字段；不造operation，不扩业务合同。补helper字段定向断言及strict，既有业务链不重复整套。

allSettled等价吸收路径登记：本组6处结果consumer逐一人工核对；新增`ui/server/services/notification-orchestrator.js`拒绝推送、bridge重连results、`ui/src/composition/modules/staffdeck/vendor/DistillPage.tsx`四目录结果的本地日志（迟到结果亦记，不改变忽略迟到规则）。原Registry/Telemetry dispose若下层无直接记录则在其唯一失败owner补日志；workspace upload原write promise已有直接catch，避免结果层重复。枚举器同期列allSettled位置，不能以普通catch清单漏掉该类别。

新增`tests/telemetry/C-catch-result-handlers.spec.mjs`用TS AST提取上述notification原函数和Distill原callback，在VM中注入最小IO依赖验证拒绝结果真实日志、失效订阅清理及迟到不更新状态；不执行web-push/远端catalog。该测试不代替真实UI/通知投递验收。

### 2026-10-20 C本轮收取与当前逐项结论

本节替代625节及更早表中相应“未实现/等待”的当前判断，历史原文及失败保留。branch=`standalone_alpha1_clean_1009`，HEAD=`44440c9fd23eacc73d0826e662f746bd28da5aa1`。本轮无真实provider重探、无shared dist/lib/build/postinstall、无commit/push/deploy/子agent/跨聊消息。

| 原子项 | 当前实现/适用证据 | 准确剩余边界 |
| --- | --- | --- |
| P0-15 P13 prepared旧代；P16–19 signal/deadline/materialize/budget | 原generation/lease、C deadline和budget传递已交；provider能力11项、逐prepared5项及E真实TCP/旧peer/换代门禁现已落。C本轮native Registry→Router→dispatcher→host实际组合3/3，original attempt/费用一致 | 本轮dispatcher手动绑定已协商generation，非TCP全链；旧无声明port保持legacy且不认证replacement；原真实方法取消与远端停止强度分列 |
| P0-16 P01/P03 sink独立/逐send；P06–09/P11–12/P15 terminal/lease/drain/重投/pull | 原C逐发送50项、raw sink39项及E transport证据保留；本轮judge与逐prepared均消费原attempt到原collector，不新建账本/ID。原真实Anthropic complete/cancel证据保留且不重跑 | custom无callback为single_attempt_estimate；Google原SDK形状fixture未认证远端释放；raw sink不是Transcript权威；严格冻结旧peer/断电及远端停止未认证 |
| P0-17 P02取消、nativeCost；P04未发送；M13投影 | C显式snapshot/delta JSON/SSE/nonstream出口与14+10原证据已交，未发不造消耗；A-USAGE已消费E最终默认stdio→native parser→M13/settlement→turn/summary/Web→cold 1/1，撤销“尚无同事实本地组合” | fetch fixture与真实远端分开；取消最后远端usage/实付费用unknown。旧无mode事件仍legacy，不伪称Anthropic默认start字段已修 |
| P0-17 P10 usage协商 | E最终usage5项加真实TCP换代1项（增量运行）；C route/lease11及prepared5原证据；C新增native producer/consumer组合3/3：snapshot/delta/legacy各一send、一attempt、一M13，冷stats JSON同值，重复settle不增量 | 默认prepare allowlist仍未启用。需协调锁定B原请求准备与E默认consumer的逐调用选择后由唯一writer实施，C/A/E能力具备不等于默认行为已认证 |
| P0-17 P21校准 | B原assembler匹配attempt的calibrationUsage修复6新增+3回归及strict已交（acceptance.md实读），撤销“仍将总量匹配最后fingerprint”当前缺口 | 不由C重复修B文件，不把该9项扩成P0-17全部通过 |
| P0-17 M13迁移/冷结算/scope/role | 原C迁移/锁/unknown和A持久settlement已交；E availability3项及strict、两个project同session/known-zero/missing/cold已交，缺session不退project；SDK availability映射已落 | 本地collector/注入resolve/JSON transport不等完整SDK网络。旧历史缺来源/缺settlement仍unknown，旧严格reader未认证 |
| P0-18 P14 judge | A实际bundle→C classifier→E scoped sender→native JSON→原M13/原recorder→strict consumer；C定向消费A native组合1/1、两个session各一send/attempt/settlement/consumer、cold同账。A最终13+E4及E真实CLI默认stdio native judge1项已在各组交付，撤销“只有内存账/未接observer/query/consumer” | E CLI为fetch fixture；缺原trace/strict consumer零send并result_unknown是能力合同，不能以空consumer绕过。不认证远端judge或阶段1整体 |
| P0-18 P20 summary、P23 title/suggestion | 原C compaction/consumer、A title/suggestion39项及E summary冷query证据有效 | complete-only/custom兼容未认证统一；不扩真实provider矩阵 |
| P0-18 P24 Memory | A原admission/terminal，B scope与独立编译包，E正常原exports隔离包9/9已交；撤销“只剩source loader、尚待正常包” | 共享lib未更新、未安装/部署，测试本地fixture；不能由Memory局部结束阶段1 |
| P0-18 P20 host auxiliary/P25 public host | 只读核实`hostModelServices.ts:43`仍router.stream，`src/composition/activeRuntimeModelPorts.ts:156`仍runtime.model.stream | **实现未闭合**：需协调锁定E public请求原generation/lease与A持久准入，再向C helper提供本次原settlement/consumer；requestId/principal或session/turn字符串不是准入。不得C跨写E或自造operation/最近turn |
| P0-28/30 | 默认模型不存在失败JSON保留；唯一授权备用Anthropic完成/取消两send原usage与估费来源已留存；能力/owner/usage公共裁决均已消费 | 不再真实探测。Google无配置，其它模型未运行；远端停止/最终账单unknown，默认模型不可用仍保留。阶段2–5不启动 |

新增native bridge首跑0/3，失败只为live含undefined可选属性而JSONL冷读省略（原usage/金额/attempt断言此前均通过）；按持久JSON语义比较后**3/3、exit0**（27595a/95ac37），并非修改生产统计或放宽金额。新入口strict **exit0**。A native judge只定向1/1（cc2742/858d3b），不重复整套A/E green；E最新CLI组合结果按E.md1370–1378消费，C未冒称自己重跑。

catch专项最终**6/6、exit0**（7e6ef7/bcd905），含prepare原错/cleanup聚合、取消debug、真实native取消日志及telemetry dispose原错。native取消新增首跑4/5，暴露最外model.stream仍error，补complete/stream及reader相同signal选级后通过；失败保留。helper6/6（f59e04），结果consumer VM2/2（a70090），Registry两个disposer定向2/2（bf4a39/68dc6d）。bridge最初误用Node runner两次分别模块解析失败/Vitest未初始化，后正确Vitest两个入口56/56（60868d/042118）；bridge新增results日志后只复验受影响sending6/6（0ae80d/b76742），不累计重复。`workspaceSnapshot.spec.ts`4/4（dca478）导入的是A-owned workspaceSnapshot，不覆盖C invocationStorage新增非ENOENT行，本轮不将该4项算C该分支动态证据；该行目前静态/strict覆盖。没有全仓/UI typecheck重跑，旧605诊断限制保留。

#### C日志逐handler附录与人工判读

可复现命令：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node tests/telemetry/C-catch-inventory.mjs`；加`--review`打印非首位置和guard候选。附录`C-catch-inventory.json`覆盖**806生产文件、1409 handler（1204 catch/197 Promise.catch/8 then拒绝）、6处allSettled、512无handler文件、parse diagnostics=0**。按C核心/UI维护vendor/scripts及整文件例外，排除tests/fixture/依赖/构建/d.ts；含index内联及vite首屏children模板。1390为本层日志候选，19保护分支单列，不用关键词宣称动态穷举。

人工已读非首位置/分支候选：accounting/compaction先保留原错再日志，无早退；Registry admission先release再日志、release本地无外部回调；audit先取原context再日志；snapshot ENOENT/非ENOENT现各有本层日志；fix-node-pty两分支均safe日志；表达式console回调为直接输出；vite生成脚本外catch固定console、内catch终端防递归。bridge日志已前移。19保护为core catchLog5、UI helper6、server helper5、worker1、fix-node-pty安全getter1、vite1；getter/context失败返回安全缺省交外层输出，console/storage独立尽力，最终stderr/console不可用明确不可递归。全项目日志仍由协调验收。

6处allSettled：Registry retire/Telemetry registration dispose原先只有抛/聚合，现各在实际disposer owner记warn并原样重抛；通知每拒绝先日志再原410/404清理；bridge每拒绝记原session，再维持原全fulfilled清binding规则；vendor四catalog拒绝在迟到return前日志，迟到仍不setState；upload原writing.then第二callback已日志，finally只等待已记录Promise，不重复写。结果数组不会因allSettled fulfilled而被误报全部成功。VM和bridge/registry/telemetry专项覆盖已标，不认证真实web-push、浏览器全部handler或远端transport。

本轮修复仅原C唯一writer；hostModelInvokerPort/hostModelModule/E协议与A owner只读消费。当前C域剩余硬依赖为默认逐调用allowlist启用裁决及host auxiliary/public host真实owner准入方案，不能以本地green/附录把本组或阶段1goal complete。工具原status=blocked，无active恢复/编辑objective接口；继续保留原未完goal，不创建替代。

最终收取：新增catch专项/bridge组合/helper与全部本轮TS生产入口联合strict noEmit **exit0**（a8576c/86a10e）；tracked scoped diff-check **exit0**（5a21d9）。六个新增测试/枚举器/附录/C.md分别no-index --check均无whitespace诊断，exit1仅表示文件差异；bridge/notification与枚举器node --check通过，vendor已纳入AST parse0及原callback提取验证，未认证全UI typecheck。最后get_goal实返与开始一致，status=blocked、updatedAt=1792398197，未操作complete/重建；本轮所需exec均已退出，无后台验证遗留。

### 2026-10-20 P0-18 P20/P25原准入owner源码交接

本轮仅按协调最新要求调查实际caller、generation/lease及最小A/E参数，未改生产代码。B现已获准在原`AgentLoopRequestPreparation`逐调用消费已声明usage allowlist；上节“默认allowlist仍待裁决”不再是C等待的决定，实际实现/验收归B/E。`hostModelBudgetPort.ts`整文件writer已确认C，本轮没有修改。以下是源码结论与待协调的最小接线建议，不是已实施签名或P0-18验收通过。

| 入口及实际caller | generation/lease现状 | 原owner与缺少参数 | 最小writer交接 |
| --- | --- | --- | --- |
| P20 `hostModelServices` native fallback | 唯一生产构造点`AgentSessionRuntimeBundle.ts:298`；保留该session原Router。`ProjectSessionFactory.ts:254,295`捕获runtime，`ProjectSessionRuntimeBundle.ts:220,433`持有该runtime lease并注入Router | A bundle的原eventRecorder已有record/query，pre-durable `modelPort`已有settle/query/consumer；fallback只收到session/turn/project及单次signal，缺完整原parent、sink/storage、严格consumer绑定 | A在原bundle向C host helper注入pre-durable port及本次原owner绑定能力；E在实际capability调用处提供原execution并绑定到工具context。不另建project lease/admission |
| P25 默认公开`model_stream` | `createLocalGateway.ts:1549-1566`捕获`registry.resolve()`返回的config/model引用；未取得project lease。catalog callback仍经sessionModels查询，未证明与捕获model属于同代 | HTTP resolver只有principal，active端口只有requestId/request/budget/signal；没有session/turn/run/operation、原recorder或strict delivery consumer | E负责同代runtime/catalog/provider lease与HTTP/lazy stream寿命；A接线必须先有真实公开调用的原admitted owner。该owner在当前路径不存在，不能仅靠新增参数名解决 |

#### P20实际调用与兼容边界

`hostModelServices.ts:43-54`优先保留显式`ports.auxiliaryModel`，否则构造`router.stream` fallback；`AuxiliaryModelPort.forTurn`在`AgentTurnCapabilities.ts:83`的注释标为可选legacy composition binding。该注释只描述兼容接口，不能把默认native fallback豁免出P20。

默认sidecar实际工具路径为`AgentSessionRuntimeBundle.ts:299-310`注入auxiliary → `sidecarToolContext.ts:63-69`绑定session/turn → `sidecarDefaultModuleDispatcher.ts:268-280`构造context/execution并执行工具。`hostToolPort.ts:187-198,241-253`已在原module envelope传runId/operationId/idempotencyKey；host端`sidecarToolContext.ts:159-168`恢复原session/turn、envelope身份及原deadline/signal。完整身份已到执行点，但auxiliary更早只按turn绑定，没有消费它。E应在该host-local执行点绑定实际execution；不可从远端`currentToolCallId`、最近session或字符串反查owner。

`ToolContextBuilder.ts:38-42`也会消费auxiliary，但默认CLI factory在`pilotdeck-agent-loop-default-factory.ts:188-208`构造capabilities时未传auxiliary，工具执行经host capability回调。因此该B构造点不是默认native辅助调用的修复必经点；明确注入auxiliary的本地组合仍需保留兼容，本轮不要求B/D修改。

工具实际消费分别为`webFetch.ts:355,400`的processed模式`context.model.stream`，以及`agent.ts:549,567`的无subagent单次fallback。webFetch raw模式提前返回，无模型调用；agent正常`context.subagent` full fork及background已有自身owner，不属于本次shortcut，也不新增background admission。agent源文件明确称无fork路径为single-shot legacy且声明`subagent_fork`能力，不能宣称它是默认native主路径。显式`createWebFetchTool({model})`/`createAgentTool({model})`与外部auxiliary保留为调用方选择的兼容注入，其能力不能自动认证为统一；若实际使用native `context.model`发送，仍须按原调用owner结算。

最小参数建议限定host-local：A从`AgentSessionRuntimeBundle.ts:200-248`保留的pre-durable `modelPort`提供prepare/stream/settle/query，并从当前原RuntimeObservation捕获有delivery consumer的消费闭包；E向绑定工厂提供原session/turn/run/operation、idempotencyKey、deadline/signal、workspace/storageConfigVersion、invocationLogSink及可用correlation。现有`ModelExecutionContext`（`protocol.ts:476-491`）已容纳这些字段，无需为此新增wire writer或公开payload函数。child invocation身份由本次辅助调用产生且稳定；A核对parent/lifetime，C使用同child贯穿原prepare/stream/settle/query/consumer。

不能直接拿bundle后来替换的`dependencies.ports.model`：`AgentSessionRuntimeBundle.ts:278-285`已经是主步骤durable wrapper并刻意不暴露auxiliary consumer。应使用此前原`modelPort`，避免主步骤记录语义混入工具辅助调用。`createAuxiliaryAccountingConsumer`本身只交付process_local/unconfirmed事实，不能单独当持久结算；必须await实际drain → 原settle → 同owner query确认同账 → 严格consumer，owner退休要等待已接纳调用收尾。现有session project lease可覆盖该生命周期，provider registry实际route lease仍由原adapter取得；不新建ledger、retry或session admission。

#### P25公开路径及准确阻塞

生产路径是`pilotdeck.ts:219` → Gateway公开HTTP handler → `publicHostHttpTransport.ts:13,36,44,60` → `publicHostRuntimeAdapter.ts:125-131` → `createLocalGateway.ts:1551`的`createActiveRuntimeModelPorts`。实际URL为`/api/module-host/call`，operation在body；历史问题中的`/call/model_stream`不是当前route。HTTP已有bearer/principal检查、disconnect signal、pipeline及未接管body的cancel/return；这些只证明transport收尾能力，未形成原持久模型调用owner。

`activeRuntimeModelPorts.ts:89-145`的prepare只校验选择/消息/预算并返回普通数据，没有保存prepared capability或与后续stream绑定；stream在147重新prepare后于156直接`runtime.model.stream`。requestId/principal/profile不是准入凭据，Input也未消费principal/profile，不能据此制造session/run/operation或宣称持久幂等。validation-only prepare拒绝不产生模型账；真正发送后的失败/取消仍须保留原attempt与unknown，不能伪造零账。

`createNativeHostCapabilityProvider`在`src/products/packages/ui`检索仅定义、无生产调用，现有测试显式构造；`createPublicDomainHostClient`同范围也仅导出定义，其注释说domain保留自己的APIJob/preview/ingest状态，未证明任何该owner已注入当前HTTP模型路径。前者同样直接ModelRuntime stream，没有可借用的原持久owner。不能把工厂名native当默认装配证据，也不能将当前默认公开路径降为legacy。P25阶段1native统一要求仍未闭合。

可复用lease只有`ProjectRuntimeRegistry.ts:429-443`原私有acquire/release：active门禁、原runtime计数、幂等release及retired后drain。E可在获批原装配中为同一次捕获runtime提供lease能力，但应同时固定该代catalog/config/model/Router，不能消费流时再resolve新runtime。provider lease不等于project owner lease。释放须覆盖lazy stream实际drain及settlement/consumer，含未next、return、异常与断连；不能返回`{body}`就释放。

`ProjectRuntimeRegistry.ts:446`的`withIndependentMemoryOperation`确有独立持久owner，但它属于Memory维护合同并创建其自身storage/trace，不是公开HTTP调用已有owner；本轮明确不借用、不复制为public/background admission。当前公开model调用链也没有可复用的session owner。协调需先指定真实既有admitted调用方及其owner如何传到边界，再由A提供原settlement/query/strict consumer和寿命绑定、E接入同代lease；若没有该owner，可裁决native stream在发送前返回现有capability-unavailable语义，作为暂时关闭缺能力入口的选择，不能称功能统一已完成。本轮不实施该行为变更、不新增公开operation系统或第二账。

本次交接仅更新C.md；未修改A/B/D/E、生产模型端口或协议，未运行代码测试/真实provider/重复green，未提交推送部署。P20有原owner可接，P25缺原owner需协调裁决；两者都未以源码调查冒充实现验收。

### 2026-10-20 P20 host auxiliary实施交付

按README 13:40及协调派工，先实读E已落的`AgentTurnCapabilities.ts`导出`AuxiliaryModelOwnerFactory`及`AuxiliaryModelPort.forExecution`，未重复定义公共类型。C唯一生产writer为`src/agent/modules/llm/hostModelServices.ts`，第三可选参数准确为`options: { auxiliaryModelOwnerFactory?: AuxiliaryModelOwnerFactory } = {}`，已先落供A接bundle。新增唯一验证入口`tests/agent/modules/C-phase1-host-auxiliary.spec.ts`；A私有owner/bundle与E工具绑定均只读，未跨写。

显式external `ports.auxiliaryModel`仍原对象优先。默认native不再使用`router.stream` fallback；`forExecution`仅捕获原parent副本，`forTurn`不能授予native operation能力。辅助stream采用lazy generator，首个next内才校验原parent、signal/deadline、调用owner factory并创建独立child invocation；未next或未启动即return为零binding/prepare/send。缺factory、原四字段execution或settle/query/consumer能力明确`AUXILIARY_MODEL_OWNER_UNAVAILABLE`且零send。原sink/workspace/storage/correlation随context保留，child idempotency与child invocation绑定，不建立第二账/registry/retry。

每次沿原owner port prepare（仅消费已声明snapshot/delta允许集合）→stream实际drain→settle→原五字段query确认sameModelInvocationAccounting→strict consumer→finally await dispose。提前return时abort该child并调用底层return，继续next至done，包含底层finally yield；abort/原流错误也等待相同结算收尾。query unknown/异账拒绝consumer，缺账不伪造零账。所有catch在本层按真实身份记录，原取消debug、非取消error、cleanup warn；sole原错原对象重抛，多错AggregateError保留原对象/顺序及cause，不重发。

新专项最终**10/10、0skip/todo，exit0**（b243ce）：双session隔离/每次独立child；未next零binding；external优先；native缺factory/parent/capability零send；提前return联合owner retirement分别在实际stream drain、原record、strict consumer三gate等待；abort原reason保留且完成原账；query unknown/冲突拒绝；stream/consumer/dispose原错与真实日志。另使用原`JsonlTranscriptWriter`/`AgentSessionEventRecorder`/A owner作两个session冷查询，各一send/consumer/dispose，原0.25费用在关闭writer后同账可查、foreign unknown，查询不发送。该入口不认证真实provider、默认E工具链或整阶段。

首轮8/9（d2e866）仅新测试将完整context误传给只接收五字段的cold query，原validator拒绝abortSignal；改用现有identity helper后9/9。首轮strict诊断均是新fixture缺必填Router；补不可旁路的Router fixture后strict exit0。随后增加原JSONL冷查询并保留真实attempt/usage/0.25金额，最终新入口strict ES2022/NodeNext noEmit **exit0**（a4835a），未重跑旧green/全仓测试。生产scoped diff-check exit0（675bdc）。

A bundle已可消费该options，最后只读见其native owner构造/第三参数/释放接线落盘；E的forExecution执行点亦已落，但各自整链结果归原owner报告，C未将类型或接线存在计作整链通过。P25公开HTTP原admission owner仍未闭合，不借本次session辅助路径关闭。无shared dist/lib、安装、真实provider、子agent、commit/push/deploy；本轮所需测试/strict exec均已退出。

### 2026-10-20 P20新增catch清单增量补齐

协调指出的遗漏成立：上一版`C-catch-inventory.json`没有C本次新增实现的`hostModelServices.ts`，不代表其四catch缺日志。现将该文件加入枚举器explicit，新增`--file=src/agent/modules/llm/hostModelServices.ts`单文件刷新；仅解析此C-owned生产文件，保留其它文件原记录，不重扫跨组生产目录。四处调用本地`recordError`，经人工确认delegatesTo=logLoopCatch，清单status单列`reviewed-local-helper`，未将helper名泛化成全仓自动日志匹配。

| catch行/阶段 | 级别、原身份与错误保持 | 既有10项动态覆盖边界（本轮不重跑） |
| --- | --- | --- |
| 121 stream | child/调用signal/parent已取消为debug，否则error。记录`context ?? parent`实际session/turn/run/operation/invocation；child生成前仅有parent或缺省字段。原准入/prepare/stream/abort错误原对象入errors，后续已接纳调用仍收尾 | 缺能力/parent、pre-abort、stream原错和abort reason已覆盖；组合失败断言真实日志身份。不是每个prepare/deadline错误分支均有注入 |
| 131 drain | cleanup=true固定warn；同原context身份。iterator.return/next原清理错误入errors后仍执行原settle/query/consumer/dispose，不重发 | 已覆盖finally yield实际排空及stream/record/consumer三个提前return退休gate；**throwing drain与该warn日志只有源码审阅，无动态注入** |
| 147 accounting | 已取消debug，否则error；同child原身份。原settle/query/consumer抛错原对象保留；query unknown/异账拒绝consumer，不伪造账，再dispose | query unknown/冲突、consumer原错/日志、正常settle及原JSONL冷查已覆盖；**settle/query抛错与取消时accounting错误级别只有源码审阅** |
| 153 dispose | cleanup=true固定warn；同child原身份。await dispose并保留原错；最终Set仅按原对象去重，单错原样抛、多错保留对象顺序/首cause | stream+consumer+dispose组合失败已断言原dispose对象、AggregateError顺序/cause和真实日志；未另注入sole dispose失败 |

`recordError`先调用受保护的`logLoopCatch`再push同原错，日志失败不覆盖业务原错；以上逐条manualReview已写入JSON，附原10项入口路径与“既有结果、不重跑、不认证provider/默认工具整链”限制。原stream/drain/settle/dispose语义及生产代码本轮未改。

另仅核对本轮C新增生产文件清单：explicit已含`auxiliaryInvocationAccounting.ts`、`compactionModelInvokerAdapter.ts`、`modelExecutionDeadline.ts`，本次补`hostModelServices.ts`；原roots覆盖`model/streaming/{cleanupErrorSource,transportRetrySafety,usageMode}.ts`、`router/provider/JudgeAccountingScope.ts`、`telemetry/catchLog.ts`与UI catchLog生产helper。`hostModelBudgetPort.ts`原已explicit；A/E owner/协议不纳入C清单，test/spec仍按原规则排除。未发现本轮其它C新增生产文件遗漏，无需扩组扫描。

增量生成并核对成功（a16018）：**807文件、1413 handler（1208 catch/197 Promise.catch/8 then拒绝）、1390 local-log-candidate/19 guard/4 reviewed-local-helper、6 allSettled、512无handler、parse diagnostics=0**。校验四条准确行/阶段以及explicit存在，逐数组比较非该文件的handlers/allSettled/noHandlers/parseDiagnostics与刷新前完全相同。未重跑provider、10项或旧测试，不追加整链状态判断。

### 2026-10-20 P25 C准确API先发布（实施中）

来源README最新P25批准。E的`activeRuntimeModelPorts.ts`三个PublicModel类型已实读；直接消费，不复制类型。C登记新增唯一生产writer `src/agent/modules/llm/modelInvocationStream.ts`、`src/agent/modules/llm/publicModelInvokerAdapter.ts`及专项`tests/agent/modules/C-phase1-public-model.spec.ts`；原C-owned RouterRuntime、Router stats record、invocationStorage按以下窄接线修改。helper不接管E lease/A operation dispose，不给public套auxiliary child或purpose。

准确导出合同（本节先发布，后续实现/验证另记）：

```ts
// modelInvocationStream.ts
export type ModelInvocationStreamInput = Readonly<{
  modelPort: ModelInvokerPort;
  request: CanonicalModelRequest;
  context: ModelExecutionContext;
  signal?: AbortSignal;
}>;
export function streamModelInvocation(input: ModelInvocationStreamInput): AsyncIterable<CanonicalModelEvent>;
export function finalizeModelInvocation(input: {
  modelPort: ModelInvokerPort;
  prepared: PreparedModelInvocation;
  context: ModelExecutionContext;
}): Promise<ModelInvocationAccounting>;
// publicModelInvokerAdapter.ts
export function createPublicModelInvokerPort(model: ModelRuntime, options: {
  settlementPort: ModelInvocationSettlementPort;
  consumeAccounting: NonNullable<ModelInvokerPort["consumeAccounting"]>;
  observeAttempt: (attempt: ModelAttemptAccounting, context: ModelExecutionContext) => ModelAttemptAccounting;
  projectPath: string;
  streamTimeoutMs?: number;
}): ModelInvokerPort;
```

E stream在原`WithPublicModelOperation(admission, async scope => { for await (...) ... })`整个寿命内调用`streamModelInvocation({modelPort:scope.modelPort,context:scope.execution,request:validatedCanonical,signal})`；helper保留scope原invocation，不造auxiliary child。E pending-next断连/return应即时abort原signal，再等待helper drain/finalize与A terminal/flush/dispose后释放lease。A `createModelPort`使用该direct adapter原settlement/strict consumer；E/A提供`observeAttempt: (attempt, context) => runtime.router.observeModelAttempt(attempt, context, {projectPath, caller:"public_model", purpose:"model_stream"})`（RouterRuntime方法由C新增，准确签名同此）。streamTimeoutMs传原public预算，仅传给原ModelRuntime，不改其retryPolicy。prepare不调用Router.decide/execute/materialize；仅snapshot原验证后请求、核原provider generation/实际lease，stream仍原ModelRuntime原retry行为，不加judge/fallback/Router retry。

caller/purpose传播不扩E `ModelExecutionContext`：direct adapter固定caller=`public_model`，purpose来自本次工厂选项的`purpose?: "model_prepare"|"model_stream"`（可选，缺省model_stream），同原execution组成`ModelRuntimeOptions.invocation.context`→原M12 stage/append记录。M13从原native onTransportAccounting逐attempt回调→上述Router原observeModelAttempt→原私有observeAccountingRecord→原usageObserver/stats，同条record可选caller/purpose字段落原journal；不新增aggregate role值或第二observer。原caller union仅在C-owned InvocationLogContext扩大兼容，purpose是可选字段；无须E protocol新字段。上述options准确补充`purpose?: "model_prepare"|"model_stream"`，A prepare工厂可按admission.operation选择。

prepare-only核对：`invocationAccounting(id, [], "attempts")`已是原合法形状，原validator允许空attempts/knownCostUsd=0；不含usage且无任何provider attempt，零仅表示已证明未发送的已知费用小计，不将unknown usage补零。现有`withInvocationAccounting.settleInvocation`只查stream后snapshot，prepare-only会报must be closed；Router adapter prepare无attempt snapshot，不能直接使用它制造空账。新的direct adapter仅对其自身成功prepare、尚未启动stream的私有capability在settle时产生上述空事实，record/query走A同原owner；`finalizeModelInvocation`再同账query/strict consumer。E model_prepare在A已准入后原validation成功→port.prepare→finalizeModelInvocation，原响应不暴露capability；validation失败归A该operation原failed terminal，E原400错误保持，不存在prepared时不制造模型attempt或结算。stream preflight尚未准入拒绝也只原错误/零发送诊断。独立stream实现不等prepare-only裁决，不跨写公共protocol。

#### P25 C实现与统计解耦交付

上述三个导出已实际落盘，A/E可直接named import；`createPublicModelInvokerPort`options最终包含可选`purpose?: "model_prepare" | "model_stream"`，缺省model_stream。direct port每原admission只允许一个prepare capability，snapshot冻结原已验证request；prepare-only purpose明确禁止stream。selected provider/model不变，无Router decide/materialize/execute/fallback，仅原ModelRuntime.stream及原retry；同generation prepare/stream/实际Registry lease门禁，未声明generation的旧外部能力不冒称替换认证。已启动流缺原native accounting callback保持失败，不以空attempt或估算补账；零attempt只用于本port已成功prepare且未启动stream的事实。

原onTransportAccounting重复同账只投原M13一次，冲突/observer错误保留；原attempt身份、usage/unknown与原observer定价回到同一settlement。settle私有Promise、consume私有Promise均复用原一次结果，不新增持久账/registry；A同prepared收尾再settle/consume不会重复模型或M13。C helper只负责stream/drain/settle/query同账/strict consumer，不释放A owner或E lease；pending-next主动取消仍归E原signal，C不冒称async generator.return会即时抢占pending next。

caller/purpose准确路径已实现：direct port `ModelRuntimeOptions.invocation.context {caller:"public_model", purpose}`→原streamModel stage/final append（原context spread）→原InvocationLogRecord；M13 native callback→`RouterRuntime.observeModelAttempt(attempt, context, {projectPath,caller,purpose})`→同原observeAccountingRecord/usageObserver/TokenStatsCollector journal。仅C-owned InvocationLogContext caller union兼容扩大、purpose可选；RouterStatsRecord可选caller/purpose，原role仍main/subagent，不另造public aggregate。无E protocol/ModelExecutionContext新字段。`finalizeModelInvocation`与stream均保留原五字段，不生成auxiliary身份/标签。

协调交E组合缺陷已修：原statsConfig写`enabled: enabled && (config.stats?.enabled ?? false)`，使router=false时明确stats=true也被关闭。现最小解耦为`enabled: config.stats?.enabled ?? false`；仍原单collector/observer，不更改stats=false或缺省关闭，不强制项目开启。原observeSessionUsage路由cache门禁保留，原stats.observe对关闭配置早退仍有效。直接public与正常router attempt共用原collector，费用/usage unknown规则未改。

新专项最终**10/10、0skip/todo，exit0**（12eb31），覆盖：prepare-only零send/零M13/空attempt与一次原记录消费；native fixture原请求选模与一send（无额外Router retry）/M12 public caller-purpose/M13原一条/原JSONL冷账；router=false+stats=true live/cold完整事实同值、0.25原金额一条；stats=false/缺省关闭及router=true正常路由兼容；early return/abort实际finally-yield排空与consumer gate；原unknown usage不造零；重复callback幂等、冲突/缺事实拒绝；stale/缺audit零send；prepare-only禁止发送与并发prepare只接纳一次；原stream+cleanup+consumer错误对象/嵌套AggregateError/cause及日志；A实际PublicModelOperation/native project storage的prepare与stream两独立原admission（同client requestId），一provider send、两strict consumer、两storage close，冷metadata关联与分别0/1原attempt，A收尾不重复投递。

失败历史保留：新专项首轮5/6，唯一失败为测试错误猜测stats journal文件名，原生产/M12/native settlement断言此前已过；修为原stats.jsonl后6/6，后续新增场景至9项。统计解耦新增冷读首轮9/10只因live含undefined可选字段、JSONL冷读省略，按持久JSON语义比较完整snapshot后10/10，不放宽usage/金额/次数。首轮新入口strict exit0；最后配置扩展strict一度被E并发`activeRuntimeModelPorts.ts`错误snapshot import阻断（e44c27），未跨写，E修正原barrel import后最终strict结果另收取。未重跑旧provider/矩阵/旧green，无真实远端或默认HTTP/lease整链认证。

两新增C生产文件已加入explicit并逐文件增量枚举，原helper三catch分别stream/finalize原取消debug否则error、drain warn，按原context日志再保留原错误；direct adapter三catch为observer error、stream取消debug/其他error、cleanup warn，均保留原错。`modelInvocationStream`的外层throwing drain仅源码审阅，其余原流/底层cleanup/consumer组合与真实日志已在新专项覆盖；不冒称每失败分支动态穷举。清单现**809文件、1419 handlers、parse0、6 allSettled**，新增仅两C文件，无全仓重扫。A/E原文件只读消费，未提交推送部署/shared dist/lib/安装/子agent。

最终新入口strict ES2022/NodeNext noEmit **exit0**（da26c3），scoped生产diff-check exit0（fe1b8d），新增两生产/测试no-index空白检查无诊断（exit1仅有diff），枚举器node --check exit0（622957）。所有本轮exec已退出；当前交付是C原port及A组合/统计修复，E默认HTTP/lease验收由其原入口继续，不以本地10项关闭阶段1。

#### P25 默认root显式stats在parser首次丢失修复

协调最新准确证据为E默认root的`runtime.snapshot.config.router?.stats?.enabled`预期true、实际undefined。C实读`src/router/config/parseRouterConfig.ts:87`：关闭路由时在调用原`parseStats`前返回`config: { enabled: false }`，因此原YAML的stats已在loadPilotConfig解析阶段首次丢失；不归因于attempt身份。E已修`ensureRouterConfig` disabled分支保留stats，C前轮已解耦RouterRuntime collector开关，两者仍必要，本次parser修复补上更早一段。

C唯一生产修改为该parser第88行在disabled分支调用`parseStats(raw.stats, modelConfig, diagnostics)`，第90行仅在返回有效stats时保留它。原parseStats及诊断完全复用，缺省stats仍缺省、显式false仍false；scenarios/fallback/zeroUsageRetry/transientRetry/tokenSaver/autoOrchestrate/customRouter仍不解析。没有复制parser或强开统计，也未移动enabled路由原解析顺序。

新增唯一验证入口`tests/router/C-phase1-disabled-router-stats.spec.ts`，四项**4/4、0skip/todo、exit0**（572bf7）：router=false保留stats=true及原定价/retention/baseline规范化结果；显式false保留；缺省不生成stats；无效stats对象、enabled、retention、modelPricing、baseline五类逐项断言原fatal code/path并与原enabled解析诊断完整相同。所有用例带无效的无关路由子项，验证disabled分支继续跳过这些项。

定向命令为`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec tests/router/C-phase1-disabled-router-stats.spec.ts`。同新入口strict ES2022/NodeNext noEmit **exit0**（3993ac）；首轮strict因测试直接用raw model对象缺ModelDefinition必填字段失败（5f9f79），改为现有parseModelConfig构造fixture后通过，未放宽类型。生产scoped diff-check exit0（0568a8）。本轮没有新增catch，不重扫清单。

E剩余默认root反例由E接本次落盘后单独复验；本轮没有重复其root测试、HTTP disconnect组合、前轮10项或真实provider探测，不用parser定向通过替代默认root结果。未跨写A/B/E、未安装或写shared dist/lib、未提交推送部署、未启子agent；所需测试/strict进程均已退出。

#### P25 timeout canonical error与原accounting核对

协调转交E实际timeout反例：audit timeout、failed账、M13及consumer均正确，native terminal却为success；A负责原PublicModelOperation终态。本轮只读核对C，无生产修改、无root测试/真实provider/旧green重跑。C direct adapter `publicModelInvokerAdapter.ts:149-152`和helper `modelInvocationStream.ts:64-68`均将原`next.value`直接yield；没有吞掉或改写canonical error，也不把iterator正常done当模型成功。`canonical.ts:314`准确事件形状为`{type:"error",error:CanonicalModelError}`，canonical union没有done事件，done是iterator完成状态（HTTP结束标记另属transport）。

A可直接消费的原字段在`src/model/protocol/errors.ts:44`：必填provider/protocol/code/message/retryable，可选model/status/raw/streamInterruption及其它既有恢复提示。不能仅按某个timeout code判失败；原stream interruption在`streamModel.ts:639-646`保留规范化错误并附streamInterruption，最终事件code不承诺等于audit outcome。任一原`event.type === "error"`即可记录本次stream失败事实，原event.error保留给原owner日志；不要求转换throw或修改NDJSON。

原transport `streamModel.ts:208,940-953`在finally发布attempt；timeout/incomplete-with-error映射status=failed，只有aborted映射cancelled，usage/cost未知继续unknown。direct adapter `:115-143`接同原attempt，RouterRuntime `:669-690`只补可证明定价、保留status/identity；`publicModelInvokerAdapter.ts:170-184`实际drain后record/query原账，helper `:16-33,80-82`再同账query并await strict consumer。ModelAttemptAccounting只有attemptId/provider/model/status/usage及cost来源，不携完整canonical error，故不能从账重建event.error或把knownCostUsd=0当成功。流正常结束与原失败账同时存在是当前合同允许的结果，本反例没有发现新C缺口。

只读当前A `PublicModelOperation.ts:80-84,189,200,233,251`已见observeEvent标记streamFailed、正常yield前及drain内观测原事件、terminal消费该标记；这是并发落盘源码事实，非A/E新验收结果。本轮只追加本节，未跨写A或改变C helper流合同。

### 2026-10-20 阶段1继续推进与完整收口表

本轮先实调get_goal，返回原C objective及`status=blocked`、updatedAt=1792398197、tokensUsed=2308119、timeUsedSeconds=5291；工具没有恢复active或编辑objective接口，未假complete/创建替代goal。按用户本次明确授权继续具体工作。现场branch仍`standalone_alpha1_clean_1009`、HEAD仍`44440c9fd23eacc73d0826e662f746bd28da5aa1`，保留全部其他writer dirty及历史失败；本节替代此前旧“仍待owner/默认选择/collector/budget/judge”的当前状态，不改历史。

#### 新P25真实provider入口及原始事实

先实读旧`C-real-provider-sonnet-20261020.json`对应记录：旧两send走Router.execute，不覆盖新direct adapter；E默认root产物使用fixture fetch，也不认证远端。故本轮唯一新增脚本`tests/model/providers/C-phase1-public-real-provider.ts`，只消费既有`/Users/a1/.pilotdeck/pilotdeck.yaml`的provider2/claude-sonnet-5（Anthropic），不修改默认/配置/其它模型。脚本固定两分支、每次45秒、request/stream retry=0，实际fetch入口拒绝每分支超过1次及总计超过2次；成功前置失败即停止，不为凑取消另发。已有本次产物则入口直接拒绝覆盖/重跑。

准确链：原native ModelInvocationProviderRegistry/generation facade → C direct adapter/helper → A PublicModelOperation原独立identity/metadata/start/terminal → 原native project storage/settlement/query → 原strict RuntimeObservation consumer；原Router只提供同M13 observer，router=false/stats=true，不执行Router decide/classify/fallback。审计使用原JsonlInvocationLogSink，M13使用原TokenStatsCollector及冷重建。consumer是本地严格接收并核对同账，不是外部持久delivery receipt。

严格noEmit先通过（bd029d），随后仅执行一次脚本（5de11f），实际两次fetch/send、两条原attempt，**成功1/取消1均通过**。脚本assertion结果与保存JSON的二次只读核验（6805d0）共同确认，非仅以脚本exit0判通过。没有第三次调用/重试；本轮额度已用完，E无需重复真实发送。

| 分支 | 原身份与审计 | 原settlement/query/consumer及M13 | usage与终态 |
| --- | --- | --- | --- |
| success | invocation `3e82b77d-cd1f-4682-889b-73dbfcfcd685`；attempt `4684e83e-63cf-4687-b9d8-314feb50d62d`；send1、HTTP200、audit success/responseComplete=true，caller=public_model/purpose=model_stream | 原record1、adapter原query3（prepare/stream/record确认），原consumer1；writer关闭1后新storage冷query settled且与delivered完整同账；原M13一行、live/cold同值，registry dispose完成 | attempt completed；provider input20/output2/cacheRead0/cacheWrite0/total22；native terminal唯一success/completed；无canonical error |
| cancel | invocation `e4879704-d77e-4972-adbc-28a8f5e932f3`；attempt `8e7d8970-8a42-4a94-b274-aeb37ef53326`；首个text/thinking后原signal abort，原Error对象传回；send1、HTTP200、audit aborted/responseComplete=false | 同样record1/query3/consumer1/storage关闭1及新storage冷query同账；原M13一行、live/cold同值，实际迭代结束后registry dispose完成 | attempt cancelled；保留取消前provider input29/output1/cacheRead0/cacheWrite0/total30；唯一native terminal aborted/aborted_streaming。没有最终远端usage/停止证明 |

两次原nativeCost均缺失，**provider实付费用unknown**；原observer按既有策略保留`built_in_estimate`分别0.00009、0.000102 USD，同原accounting/M13，不能称provider实付或删估价补unknown。completeness三计数均0只表示当前账字段有来源，不能外推最终远端账单完整，尤其取消raw仍未完成。审计可含已经接收但尚未交给consumer的raw缓冲内容；不据其文本长度重算token。无远端停止认证。

脱敏结构化产物：`docs/plan/phase-1/C-public-real-provider-sonnet-20261020.json`，含原events/audits/entries/coldQuery/delivered/M13及真实计数。原本地审计、原transcript与stats保留在`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-public-real-lrJuTg/{complete,cancel}`，不删除原工件。脚本只输出分支/计数/产物路径，不输出凭据、URL或完整配置；JSON按原redact方式去除所有已配置key/URL。

命令：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsx tests/model/providers/C-phase1-public-real-provider.ts`。本轮真实适用门禁已完成，不建议E再发远端调用。若协调额外要求“同一次真实公开HTTP→captured root lease→remote provider→cold query”单链，其最小方案应由E沿原`E-phase1-public-model-operation.spec.ts`构造点仅替换fixture model factory为原native Registry批准route，并保留原HTTP handler/principal/lease/storage/M13断言；成功一请求、取消一请求及root lease归零/冷query为待证项。**本次没有执行该额外HTTP远端组合，额度已耗尽，不自行追加调用或跨写E**；当前root fixture与C真实adapter证据分列即可交协调按原条款判定，不虚构新实现依赖。

#### P0-15–18全量当前结论

本表逐原子义列当前交付及准确边界，“已交”表示该已授权native实现和列明适用验证已交，不等于所有兼容/环境或整阶段验收。沿原writer引用既有结果，不重复无变化green，不把源码存在算动态通过。

| 原子义 | 当前交付、核销的旧依赖 | 尚未认证的准确边界 |
| --- | --- | --- |
| P0-15 P13/B-X04-001 prepared绑定/热换 | Registry原generation/lease、同port合法spread、foreign/旧代拒绝；B原插件快照关联及默认budget物化已交，C provider11/prepared5/native bridge3证据保留。撤销公共getter/默认物化未交旧等待 | 旧无generation/custom能力按legacy，不能认证外部replacement；冻结旧peer由E列边界 |
| P0-15 P16 prepare signal | 原signal贯穿Router decide及prepare前后门禁；预取消零新增attempt，原C model facts/Router事实与E传输门禁已交 | 非合作外部port强制停止未承诺 |
| P0-15 P17 operationDeadline | 原绝对deadline贯穿C helper/Router/classifier；原watchdog等待实际drain；P25 E实际80ms原reader.cancel gate及错误终态2/2已交 | 本地期限/排空不证明远端计算停止 |
| P0-15 P18 materialize | 原第三可选context、原prepared绑定、最早期限与signal；B默认routed budget/plugin、E公共签名及default factory已交 | 外部旧二参能力保留自身合同，不认证缺声明能力 |
| P0-15 P19 budget signal/disabled | hostModelBudgetPort捕获原signal并以host-local abortSignal传client、不入payload；E已交真实TCP/client取消，原production assembly消费。原C subagent两router模式9项及相关7项已交，明确额度在disabled仍执行/main豁免。撤销budget transport/role裁决未交旧等待 | 不把client取消证明远端所有budget隐藏工作均结束；无新额度政策 |
| P0-16 P01 sink/snapshot独立 | 显式sink缺workspace发送前拒绝、snapshot独立，原Router事实门禁已交；P25真实native两条原audit保留完整identity/caller/purpose | 非原生外部sink能力与不同profile组合不普遍认证 |
| P0-16 P03逐send账 | 原native onTransportAccounting/requestId→M13→原owner单fact/query/consumer已交；原50项、E同事实stdio组合及本轮P25真实各一send/attempt闭合，不重复observer | 无callback custom仍single_attempt_estimate，不能推定全部发送；unknown不补零 |
| P0-16 P06 Google提前close | 原SDK iterator.return/cleanup yields实际排空与失败保留，原stream生命周期20及registry11记录有效 | Google无真实配置，仍只原SDK形状fixture；不冒称真实Google远端释放 |
| P0-16 P07每发送终态 | 原finishInvocation一次/audit terminal、timeout/abort/失败原分类已交；P25 E timeout与provider401最终精确error/model_error两项通过，C真实success/abort各一audit/native终态 | 保留原provider不存在/fixture失败工件；不外推全部协议profile |
| P0-16 P08重启幂等/冲突 | 原JsonlInvocationLogSink锁内同账重投、冲突/pending拒绝，原39项与独立进程冷重投证据有效 | raw sink不是结算权威；不承诺断电/fsync/遗留锁自动接管 |
| P0-16 P09未next lease | 原Registry惰性stream、unused return零lease/发送已交；P25 E unused body零owner/保留lease及retired首next拒绝已交 | custom隐藏资源不可由native证明 |
| P0-16 P11 retired drain | 原Registry在途old generation等待实际cleanup；P25 E pending next/已交事件后retire/dispose与原lease gate已交，C原helper三gate证据有效 | 不推定未合作远端任务停止 |
| P0-16 P12 close错误/P15 terminal pull | 原host close确认、E completedStreams/pulls/closures/settlement缓存及错误聚合已交；原TCP/stdio同事实证据有效，结束后不新send | 冻结严格旧peer及跨server持久接管仍属E环境/兼容边，不新建缓存账 |
| P0-17 P02取消/nativeCost | C原reported usage保留，B取消聚合一次、A nativeCost投影/checkpoint及E默认stdio native parser→M13/settlement→turn/summary/Web/cold已交；本轮真实取消冷账同已报usage | 最终远端usage/实付unknown，不将known subtotal或估价当最终账 |
| P0-17 P04未发估费 | 原native空发送数组、compat无usage/output不估费用；P25 prepare-only原[] attempts/knownCostUsd0、零send/M13及一次原consumer已交 | custom request_started不是send证明，保持覆盖降级 |
| P0-17 P10 Anthropic初值/usage选择 | 原start input/cache及snapshot/delta聚合、JSON/nonstream同attempt出口已交；B默认allowlist6项、E实际default AgentLoop TCP新/旧peer及delta子集3项已交，撤销默认选择尚未启用旧阻塞；本轮P25 native snapshot真实初值/最终usage保留 | 旧缺mode peer继续legacy，无能力不强开；Google/OpenAI真实矩阵未运行 |
| P0-17 P21 calibration | B对应attempt/input fingerprint的calibrationUsage修复6新增+3回归及strict已交，撤销最后fingerprint匹配总量旧缺口 | C不跨写B或重跑其green，不据该9项认证所有校准环境 |
| P0-17 M13.b.2持久迁移/一次结算 | 原迁移独占发布/append/锁/IO失败与A原单fact冷query已交；本轮P25真实原settlement每次一次、writer释放后新storage冷查及M13 live/cold同值 | 旧缺来源历史保持unknown；外部backend/断电/严格reader不认证 |
| P0-17 scope/role/collector disabled | E availability/missing-session不退project/两个project同session及SDK映射已交；router false显式stats的C parser→E ensureRouterConfig→C collector三段修复，E默认root单项通过；C true/false/缺省/无效诊断4项通过 | 不从stats disabled推无provider消耗；旧历史不回填伪来源；collector冷读不代完整SDK网络 |
| P0-18 P14 judge | A原session owner/consumer工厂、C classifier scope/query/定价及E scoped sender全部已交；C实际A native双session冷账1项、A13/E4及E默认stdio native judge1项已交，撤销内存账/缺observer/CLI未接旧依赖 | E fetch为fixture；没有另发真实远端judge，不复用本轮public调用冒称judge远端认证 |
| P0-18 P20 summary | C原compaction adapter/consumer、A session cell及manual operation、E默认summary原冷query已交；同原selected plain port，不造第二Router | complete-only/custom按兼容合同，不认证统一；每辅助入口真实provider矩阵未扩 |
| P0-18 P20 host auxiliary | C lazy child helper10项及A factory/bundle36项、B本地自然web_fetch5项、E可信sidecar3项均已交；E默认CLI/stdio自然工具1/1另有main/aux/main、cancel、原consumer及关闭后冷query事实。撤销hostModelServices仍router.stream/无可信parent旧依赖 | E fetch为fixture，原三gate按A/C各自证据；不称同一测试已穷举所有gate |
| P0-18 P23 title/suggestion | A原父execution/独立invocation/plain port、失败best effort不改主结果及39项原证据有效；C accounting契约已交 | 外部complete-only保留兼容，不认证原native统一 |
| P0-18 P24 Memory | A turn/child cell及独立operation、B timeout/late-success drain、E captured generation/lease/正常exports隔离包9/9已交，撤销缺正常包/只source loader旧依赖 | 本地fixture及隔离包不等共享lib已发布/部署，未运行全部远端Memory provider |
| P0-18 P25 public host | A原公开admission/metadata/catalog、C direct/helper/caller/purpose/M13及parser、E captured root/lazy lease/HTTP均已交。E success/prepare、unused/retire/return/throw/真实HTTP disconnect与最后provider401/80ms精确终态/冷query按分批原结果有效；本轮真实Anthropic direct→原owner/冷账成功取消各1 | root fixture与C远端adapter分列；无同次远端HTTP/lease单链认证，external port保持自身能力，不以requestId跨HTTP幂等 |
| P0-28/30适用门禁/裁决 | retry、原settlement identity、scope、disabled预算与逐prepared能力裁决均已消费，不再列待公共方案；本轮批准Sonnet两次send结束，旧默认CLAUDE_5boy00不存在反例完整保留 | 默认模型未修改；Google无配置/其它route未运行；远端停止/最终实付unknown；P05/P28与阶段2–5不启动 |

当前没有新发现的C代码缺陷或仍需等待的旧P20/P25/collector/budget/judge接线依赖；以上兼容/环境未认证项交协调按阶段1适用条件核定，不能把未测试的外部范围直接写通过。本轮不改总表或其他组文档，也不凭本表给整个阶段1/原goal假complete。

#### 全量日志manifest刷新及收尾

按本轮明确要求执行原全量枚举器，覆盖原C roots/explicit整文件，不扩大owner：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node tests/telemetry/C-catch-inventory.mjs`，exit0（cf5d46）。最新`C-catch-inventory.json`为**809生产文件、1419 handlers（1214 catch/197 Promise.catch/8 then拒绝）、1393本层日志候选/7人工helper/19保护分支、512无handler、6 allSettled、parse0**，needs-review=0。counts不变仍是重新扫描当前源码的结果，不冒称新增动态日志覆盖。

只读结构化复核（6805d0）确认hostModelServices四handler、modelInvocationStream三handler人工记录、publicModelInvokerAdapter三handler均在清单；新parser和budget原port均以noHandlers文件纳入。新真实provider脚本为测试/证据入口，按既有manifest规则不计生产。现有人工helper级别/identity/error对象及静态覆盖限制仍有效；末级guard保护不递归，不以零needs-review代替每handler动态穷举。

本轮新增脚本strict exit0、真实两分支断言通过、原产物二次核验和manifest检查exit0；所有exec均已退出。无生产功能修改、无共享dist/lib/安装/lock改写、无提交推送部署或子agent，不重跑旧green和E root。原goal仍blocked，阶段1最终收口由协调依据本表及各owner实际证据核定。

#### C-owned llm barrel清单遗漏补齐

协调全量合并指出`src/agent/modules/llm/index.ts`在B归属表为C，但C原manifest并集缺失，遗漏成立。实读该文件仅三个re-export声明，没有catch/Promise.catch/then拒绝/allSettled；生产barrel未修改。已在`tests/telemetry/C-catch-inventory.mjs` explicit加入准确路径，仅执行`--file=src/agent/modules/llm/index.ts`增量刷新并登记noHandlers一次。

增量生成及结构化断言exit0（cffec0）：**810文件、1419 handlers、513无handler、6 allSettled、parse0**，handler分类及人工review数量不变。逐数组比较handlers/allSettled/parseDiagnostics与刷新前完全相同，移除新增index后noHandlers与此前完全相同；确认`src/agent/modules/budget/hostModelBudgetPort.ts`在C noHandlers覆盖仍保留，E移除其重复项不影响C归属。没有发provider、重跑旧green、修改其他组或生产功能，也不将此静态补齐称全量动态日志验收。

#### 两个PowerShell生产文件人工覆盖及日志窄修复

按协调明确非AST遗漏，仅全读`ui/server/utils/nativeFolderPicker.win.ps1`与`ui/server/utils/processJob.ps1`（含内嵌C#），并只读原`nativeFolderPicker.js`/`processJobHost.cjs`确认stdout/exit协议。新增可合并人工附录`docs/plan/phase-1/C-catch-manual-coverage.json`，每个准确路径列handler语言/行/处置、原错/fallback/取消/内嵌异常及环境限制。该附录补充原TS/JS manifest，不重跑或改其数字。

发现并仅修日志语义：picker原catch无保护的Console.Error写入/错误格式化失败会越过原exit2，现先捕获原ErrorRecord，原字段输出包try，失败固定stderr fallback再受末级guard保护，始终保持原exit2；stdout仍仅成功非空路径，dialog非零返回空及调用方空输出→null/exit1或122取消规则不变。Job原Trace文件写入可遮住Run原错或中断正常控制，现Trace失败仅固定stderr fallback，Diagnostic本身受末级guard保护；Run catch另保护error.ToString/Trace后仍bare throw原对象/栈。没有改Job assignment/Terminate/drain、ready/stopped标记条件、picker窗口控制或cleanup顺序。

当前人工清单**2文件、7 handler（PowerShell3、内嵌C#4，其中末级日志guard2）**。Node只读结构断言exit0（9beb6c）核每catch准确行、原bare throw、picker原ErrorRecord/exit2及stdout唯一写入；这不是PowerShell/C#编译或动态失败注入。PATH实查无pwsh/powershell/dotnet/csc/mcs，未安装工具、打开窗口、控制进程、部署或发provider，不重复TS清单/旧green。

限制完整保留：两个Add-Type/启动错误在显式catch前沿原PowerShell错误处理；picker内嵌C#无catch，调用线程异常交外层，后台RaiseOwnVisibleWindow异常不由外层捕获；COM cleanup原异常遮盖语义未做非日志改造。Job初始CreateJobObject在try前、CloseHandle原false未检查/cleanup异常未聚合；Trace末级失效不保证仍可输出原文本。附录明确这些是源码审阅边界，不能据此声称Windows生命周期/停止已验收。

#### 四个UI入口/维护配置零handler补纳入

协调最终候选四文件均已完整实读：`ui/composition.html`仅metadata/root及外部module script `/src/composition/prototype/main.tsx`，没有inline script或HTML事件属性；`ui/eslint.config.js`为plugins imports与tseslint.config对象；`ui/postcss.config.js`为plugins对象；`ui/tailwind.config.js`为theme/content及typography require。四者均无本地catch/Promise.catch/then拒绝callback/allSettled，不因prototype标题、config用途或扩展名排除维护源码。

四条准确路径以handlers=[]/allSettled=[]纳入`C-catch-manual-coverage.json`，分别记录外部脚本/依赖异常交原调用工具及未执行限制。人工附录现**6文件、7 handler、4零handler**；原Windows两文件记录不重复验证，TS/JS机器清单未重跑/改数。JSON结构及路径唯一/空集合/汇总断言exit0（56f5a1），仅读取清单，不执行配置模块。四个生产文件均未修改，无构建/lint/测试重跑、provider或部署。
