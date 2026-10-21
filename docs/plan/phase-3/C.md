# 阶段3 C组

当前状态：P0-24本地真实父子usage专项1/1与定向strict均exit0；C未发现需修复的重复记账缺陷。最后累计tokens/cost公共能力核对完成：当前无已声明树总额度入口，旧美元字段已有准确拒绝路径；树累计预留/退款不可用，不再以泛称“应拒绝”追加门禁。output/maxTurns/deadline实现及其验证按A/B/D/E原owner交付，本轮不重跑、不代签；本结论供协调阶段3限定收口，不宣布全ME490通过。下方最小预算提案与首批只读准备均为历史记录。

## ME490 累计tokens/cost最后能力核对

本轮唯一writer为本表，生产/测试写集为空。按最新收口派工，只读现行SDK、Gateway WS/实际consumer、组织与pilot配置、委派工具及C原预算接口/公开说明；未执行旧动态或strict，未新增协议/ledger/功能。具体结论：**未发现已声明可显式请求父子树累计tokens/cost、却被静默当作已应用的字段或入口。** 任意JS/JSON未知扩展键不因此被认证为树预算API，本轮也不把所有未知键一律拒绝当新要求。

| 实际公开入口/字段 | 当前能力和准确拒绝/消费路径 |
| --- | --- |
| SDK `PilotDeckOptions`、`PilotDeckSessionSettings`、`PilotDeckAgentDefinition`：`packages/sdk/src/types.ts:261/232/887`；Gateway `GatewaySubmitTurnInput`、`GatewaySessionSdkConfig`：`src/gateway/protocol/types.ts:157/266` | 没有树总tokens/cost或reservation/refund字段。maxTurns是run轮数；settings.agent.maxContextTokens/maxOutputTokens及thinking.budgetTokens分别是上下文/每请求输出/thinking约束，subagents仅model/timeout/depth，agent definition无累计额度。不能从字段名budget或totalUsage推导树额度承诺。 |
| 旧成本字段 `maxBudgetUsd`、`taskBudget`、`taskBudgetUsd`、`initialTaskBudgetSpentUsd` | E原writer `packages/sdk/src/client.ts:610` 的validateOptions按字段存在即validation_error（constructor:1188调用，非静默忽略）；`src/gateway/client/InProcessGateway.ts:3121` 原validateRemovedBudgetOptions由turnLimits:488、submitTurn:807、sdkSessionConfig:3338调用，给UNSUPPORTED_BUDGET_OPTION。原WS `src/gateway/server/GatewayWsConnection.ts:135–139`保留frame.params交submitTurn，未先剔除旧字段。故无待补拒绝缺口；未重跑SDK旧transport测试1717行。 |
| 组织 `organizationPolicy.limits.maxBudgetUsd/maxTaskBudgetUsd` | E原 `src/cli/createLocalGateway.ts:2010–2015`明确拒旧美元字段，limits允许集仅maxTurns/maxSubagentDepth；settings允许集:2033为单请求/context/thinking/timeout等，无树总额。pilot `src/pilot/config/types.ts:72–99`和loadPilotConfig:407–428只有模型/单请求caps，未声明树总额；本轮未把任意未知YAML键提升为曾支持API。 |
| one-shot与continuation工具/host入参 | D `src/tool/builtin/agent.ts:80/126–169`、`src/tool/builtin/subagentContinuation.ts:18–38/60–74`无用户树总额字段，工具inputSchema只允许原命令参数；A `src/agent/sub/SubagentProvider.ts:51–85`与B原Continuation Port/Manager承载身份、run约束、signal/deadline，不承载累计tokens/cost grant。`AgentRuntimeConfig.requestMaxOutputTokens`是显式每请求输出cap，不是树余额，definitionMaxTurns三态是原每run定义上限，不是跨run扣账。 |
| C `ModelBudgetPort` / router `autoOrchestrate.subagentMaxTokens` | `src/agent/loop/AgentTurnCapabilities.ts:70–79`及`src/agent/modules/budget/hostModelBudgetPort.ts:49–90`只作单请求输入估算、budget evaluation、usage估费；reservedOutputTokens是当前上下文输出预留，非树reservation。`src/router/config/schema.ts:48–61`的subagentMaxTokens由`src/router/RouterRuntime.ts:655–673`对单请求messages估算门禁，无跨child累计；名称含budget不构成共享账本声明。 |
| 公开美元预算说明与示例 | `docs/sdk/public/guides/usage-and-budget.zh.md:3/26–36`、`packages/sdk/README.md:187`已明确默认Loop不维护美元预算，旧字段移除且拒绝、无session/project共享预算/跨重启账本/并发扣账；`packages/sdk/examples/task-budget.mjs:1–10`将示例环境变量PILOTDECK_SDK_TASK_BUDGET_USD交调用方hook，`budget-hook.mjs:1–27`是单session、结算后计量/阻断，不是host树总额预留API。已发生费用不可撤销，估费/known subtotal不能证明硬总额保证，unknown不能补零。 |

限定收口边界：现行支持的每请求output、每run maxTurns、绝对deadline与原attempt usage各依原owner事实；本轮C只确认累计tokens/cost能力未公开、旧明确成本入口已拒绝，**没有需交原writer新增的最小拒绝补丁**。树累计预留、并发额度分配、退款及跨重启共享余额为unavailable；不以默认无限/估费/不重账冒充保证，不需为了此未声明能力新增ledger或无限等待实现。旧最小Grant提案不是已发布API，累计能力“如被显式要求应拒绝”的历史措辞由本节具体入口结论取代。C原三调用1/1及strict0不重跑；A native冷读、B最终13/13/strict0及D/E接缝仅沿协调收到的原交付范围，不升级为本轮C新动态证据。阶段3整体与全ME490验收由协调裁定，本节不宣布全通过。

## P0-24 本轮实施登记（编辑前）

最新协调授权已允许22/23局部前置具证后的24有界实施；不进入阶段4。准确writer为本表与新增 `tests/router/C-phase3-parent-child-usage.spec.ts`，生产写集为空。对应原锚点仍是P0-24:235–241、src-a-conformance-review-43、src-e-coverage-117/118、ME:490。缺口是原单调用证据没有真实父→子→父同输入及父报告不重计证据。

固定输入：原createLocalGateway/default stdio入口，native model adapter使用注入fetch的三帧固定响应（不连接网络）：父调用agent工具（input/output=7/2，cost=0.25），真实原生one-shot子报告（11/3，0.5），父收尾（13/4，0.125）；禁用tokenSaver/autoOrchestrate/zeroUsageRetry，最多三次fetch，任何辅助请求直接失败。核原父子持久settlement、父subagent report、C journal与observe次数，父自身usage和子usage保持不同scope，树的展示总量只引用原attempt集合。结果及失败另记，不以夹具预填report代替原子Loop。测试不覆盖累计额度预留、continuation/workflow、取消/替换、远端provider。

给A/B委派owner的最小预算语义提案（未擅改公共签名）：

1. 在原委派start/fork入参由父host产生只读grant，身份沿原parent session/turn/toolCall及child session，不从模型工具参数或子config反推。现有maxTurns、subagentTimeoutMs、maxSubagentDepth是各自约束；模型maxContextTokens/maxOutputTokens仍是模型能力/单请求约束，不能当树累计额度。
2. 最小grant只承诺实际可执行的维度：maxTurns、deadline/timeout、单请求maxOutputTokens。A/B在原委派入口取父剩余限制与definition请求的较小值；子只能继续收紧。显式换模型后仍应用grant，不能依赖目前会丢弃父token caps的buildSubagentRuntimeConfig继承。该grant若需跨sidecar，由E按原协议owner确认可序列化数据形状，C不加wire字段。
3. 若合同要求累计tokens/cost，必须由现有delegation/scheduler owner在原active-child生命周期中原子预留→授予→实际drain后释放；并发子共享父剩余额度、超额在start前拒绝。现有代码没有这项能力时明确unavailable，不能把estimateRequestInput或reservedOutputTokens当作已完成预留，也不能另建budget ledger。没有可冻结的父总额时只报告约束可用性，不能声称树预算已兑现。
4. C仍仅按原invocation/attempt结算。原委派owner引用child settlement/report供父展示，父自身turn usage只含父调用；树汇总按原attempt identity去重，不把child report再次stats.observe。失败/取消已启动attempt也应结算；unknown usage/cost保持unknown，不能凭grant补零或当真实消耗。
5. 释放语义由A/B原owner执行：成功/失败/取消均等待所有已启动child drain，再释放未消费预留；账或结果不确定则保留unknown，不能用estimated usage提前退款。C提供原accounting事实，无预留/退款写入职责。A/B应回签准确原owner与接受的grant维度；累计预算仍是待落实门禁，本轮测试不会关闭该条。

建议最小内部数据形状（提案，不是已新增API）：`DelegationGrant = Readonly<{ maxTurns?: number; deadlineMs?: number; maxOutputTokensPerRequest?: number }>`，均须有限正数；deadlineMs为绝对时间。B原 `OneShotSubagentPort.ts`（及既有 `SubagentContinuationManager.ts` 适用启动链）在已有child admission处生成/保存原活动生命周期内grant，A原 `SubagentRuntimeComposition.ts` 将其投影到子运行配置/请求约束；B原Loop/request消费方执行每请求上限，E确认跨sidecar数据形状。maxTurns的含义是这次child run允许的轮数，不能直接扣父当前turn已经消耗的step数量；父如要共享总步数须另由原委派owner明确预留单位。deadline投影只允许取父已有deadline与本次timeout的较早值，不能从子重新计时扩大窗口。model capacity只作为另一个min操作数。若无父委派grant来源则明确未提供累计保证，不能自造无限余额。树累计tokens/cost不在这个最小形状中伪装支持，先由协调指定原预留owner及缺能力策略，C无生产签名变更请求。

## P0-24 本轮实际结果

准确新增测试 `tests/router/C-phase3-parent-child-usage.spec.ts`，仅通过原createLocalGateway/default stdio、原builtin agent/OneShot/SubAgentSession、原native adapter/Router和JSONL持久owner执行。注入fetch返回固定SSE，未连接远端或provider count；真实子report不是预填fixture。动态 **1/1、exit0**，日志 `/tmp/pilotdeck-phase3-C-parent-child-usage-20261021.log`；定向recursive-dependency strict **exit0**，日志 `/tmp/pilotdeck-phase3-C-parent-child-strict-20261021.log`。本轮没有失败重试、安装或生产改动。

工件 `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-parent-child-usage-gLHiaq/acceptance.json` 保留原settlements、journal rows、父子usage、父report与aggregate。三次fetch→三次原stats.observe→三条不同attempt；父两份settlement、子一份各一attempt，按原invocationId/attemptId匹配journal，session/turn/role/projectRoot及cost一致。父自身20 input/6 output、nativeCost=0.375，子11/3、0.5，父subagent_completed引用子totalTokens=14，父收尾请求确实含child done。原全局3 requests、31 input、totalCost=0.875，父session2/子session1；子报告没有再次写统计或混入父自身turn usage。

这是原默认stdio本地one-shot单子成功链及C不重账证据；不认证跨子累计预算、实际树展示API、未知cost分支、取消并发drain、续接/workflow、远端provider或卸载替换。原unknown单调用等证据仅保留其历史范围。累计grant/reservation/release及A/B新配置隔离改动完成后的适用组合仍交原owner/协调，本轮不提前关闭ME490或阶段3。未写其他组文档、公共协议、共享lib/dist，未提交/推送/部署。

收尾现场branch=`standalone_alpha1_clean_1009`、HEAD=`7e491d138400f6da9516d8dbaf35bc51faad9c52`；实际get_goal仍是下方原objective/status=blocked、tokensUsed=2308119、timeUsedSeconds=5291、updatedAt=1792398197，无预算，未修改状态。两份新增文件分别执行`git diff --check --no-index /dev/null <path>`均无whitespace诊断；exit1表示新文件存在差异，不记作exit0。准确本轮写集仍仅本表与新增专项。

## 首批只读准备（历史）

状态：首批独立只读准备已交；24完整组合及25实际生效待对应前置/协调派工，未验收。

有界任务：P0-24预算usage独立准备及25模型能力交接；不提前认证完整组合。

唯一writer：原C Router/Stats/模型adapter；首批仅C.md，不改生产。原阶段1/2整文件例外优先；新增tests内C-phase3-*仅本组写。本组只写本表，协调写README/acceptance。

首批动作：只读原父子预算/usage及已知memory staging事实，给唯一未完原条款和owner接口，复用已有证据，不追加provider调用或泛化测试；等待22/23依赖后再实施组合。

门禁：先从phase-0-work-items的P0-22–25及本组附录登记精确锚点→代码/Port→最小反例→工件。保留历史失败，实际调用get_goal；无未完goal才create本组有界目标，不设预算；旧未完不可假complete，不能恢复/改目标则记原工具结果继续授权工作。新增catch保留等级/关联与原语义。

不新建第二store/registry/history/retry；不安装/部署/提交推送/共享dist/额外provider。先定向验证、对应端复签，阶段0四场景适用格保留但不重复完整全集。缺环境只阻断相关依赖，不标通过。

## 实际goal及本批writer

已实际调用get_goal（41dab2同批结果）：threadId=`01a1450c-8473-7373-816d-060e675ec0f8`，status=blocked，updatedAt=1792398197，tokensUsed=2308119，timeUsedSeconds=5291，无预算。objective原文：“完成 C 组阶段1 M12–13/P0-15–18 已分配模型事实与统计实现及适用定向验证，配套 P0-28 provider 准备/P0-30 相关裁决。仅在 /Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck 按 docs/plan/phase-1/C.md 逐文件唯一 writer 推进，保留既有 dirty；公共边界先协调，记录实际依赖与未完。保留 API v2、Host Transcript/ContextStore owner、unknown、实际 drain/单次终态，不建第二权威 store/registry/retry/history。仅所有已分配实现与适用验证完成才 complete，局部PASS/文档/依赖不代表完成；不启动阶段2/联合验收/开放搜bug，不写共享dist、不提交推送部署，完成后停止。” 旧未完不能create替换、工具不能编辑/恢复objective；未假complete/update。旧阶段禁令由最新无人值守及本次阶段3明确派工覆盖，继续本组有界只读准备。

精确写集只有 `docs/plan/phase-3/C.md`；生产/测试写集为空。原dirty streamModel/RouterRuntime/TokenStatsCollector/RouterUsageObserver及新ModelStatsEntitySource均阶段1/2已有，保留不改。未修改共享README/acceptance/closeout，也未新增stage3测试或运行旧green。

## 原来源到实际owner

| 精确来源 | 本批核对代码/接口 | 未完与下一最小门禁 |
| --- | --- | --- |
| phase-0-work-items.md:235–241 P0-24；src-a-conformance-review-43（原A L43，附录686–688）；src-e-coverage-117/118（2506–2514）；ME:479–494尤其490 | A/B `SubagentRuntimeComposition.ts:195–254`沿原parent config生成子配置（isSubagent=true；显式选模时不继承父模型token caps），`:146`借用tokenAccounting；`SubAgentSession.ts:265`返回子last.result.usage；D `tool/builtin/agent.ts:426–431`将report.usage放工具结果。C RouterRuntime.subagentBudgetError、observeAccountingRecord、原model adapter与accounting wrapper；C stats按原session/invocation/attempt记录 | 本地单attempt结算/主子role已证不等树级预算汇总。唯一独立未完条款为ME490：委派owner尚需明确父预留/额度传递及子usage汇总归属，并在实际父子同输入证明不重算；不能从工具结果usage再次stats.observe。22/23对应能力具证后由A/E牵头锁树级口径，C只接预算/账，不先造全局预算ledger |
| phase-0-work-items.md:244–251 P0-25；src-c-coverage-57（1637–1640，原C L57）；ME:301及631–648 | C `ModelInvocationProviderRegistry.ts:36–56` registration.generation/whenDrained及replacement.retired；`:101–111 replace`先发布新代再retire；`:134–202`实际lease与stream/complete释放。C `routerModelInvokerAdapter.ts` prepare绑定实际provider/model/generation/mode，stream拒绝旧准备；E `ProjectModelRuntimeBundle.ts:47–98`实际装配及owned/borrowed区分 | C既有generation/drain是业务能力，不是installed/enabled/bound/effective管理回执。E activation/Project runtime拥有scope生效/延期/restartRequired及失败保留旧绑定；冻结旧插件两个minor及版本窗口仍外部缺证。22后E先给具体管理签名，C消费原generation不另建注册中心 |
| src-c-coverage-56（1632–1635，P0-18原Memory）；阶段2closeout:9已知staging限制 | B MemoryRepository实际 `src/context/memory/edgeclaw-memory-core/src/core/storage/sqlite.ts:597–601`已if(closed)return，db.close成功才closed=true；C不拥有repository清理 | 这是既有历史状态冲突，不是本轮发现新C缺陷。B阶段1.md:450已记录修复与测试/包证据，见下节；协调应按该精确范围更正当前余量，不删除历史失败，不扩大到所有memory/远端清理 |

## 可直接消费的C既有接口和证据

24不需新增模型协议：原 `createRouterModelInvokerPort(router,{isMainAgent,projectPath,...})` 已按host caller主/子统计，`ModelExecutionContext`原sessionId/turnId/runId/operationId/invocationId五字段给原settlement owner，`settleInvocation({prepared,context})`只读同prepared已关闭snapshot，`queryInvocationAccounting(identity)`委托原A持久owner。C stats只产生每原attempt事实，不能用report.usage补录，也不把unknown补零。父/子身份和parentToolCall关系由A/B/E委派链提供，C不解析session名反猜树。

预算现有 `ModelBudgetPort.estimateRequestInput(request)` / `evaluateRequestBudget(request,{maxContextTokens,reservedOutputTokens?,useProviderCount?,signal?,...})` / `estimateUsageCost(usage,provider,model)` 只负责单请求预算与估费；reservedOutputTokens不是树级父额度预留收据。`RouterRuntime.subagentBudgetError`是单请求input estimate对subagentMaxTokens门禁，不声称跨子累计预算。evaluate可调用原provider count API而非生成请求，当前无额度不得实发。下一端需要先给“父预留/子额度/释放/汇总”的原owner及最小签名；未锁前C不加reserved ledger、共享counter或远端wire字段。

复用证据而非本轮重测：`tests/router/C-phase2-model-attribution.spec.ts`既有2/2确认同原adapter main/sub与source过滤、单send单attempt；`tests/router/C-phase1-native-collector-host.spec.ts`原snapshot/delta+取消/live/cold；`tests/cli/E-phase1-native-usage-projection.spec.ts`原1/1证明同invocation单attempt→settlement→turn→summary/Web→cold，不证明父子树或多retry；阶段2C.md所记真实localhost tool前后两HTTP与settlement亦非父子场景。现有OneShotSubagentPort tests使用fixture report.usage，不能代签真实C父子账不重算。最小后续联合输入应选一个已支持本地one-shot父/子各已知调用、按原五字段读各settlement和原journal，再核所选树级汇总口径仅一次；取消只在原已启动子实际drain后读账。续接/workflow/远程/卸载替换适用格分别待其真实能力，不能用此one-shot覆盖。

25准确既有只读接口为 `getProviderGeneration(providerId): number|undefined`、`getSupportedUsageModes(providerId,expectedGeneration?): readonly CanonicalUsageMode[]|undefined`，缺声明unknown；Registry replacement返回 `{registration:{providerId,generation,dispose(),whenDrained()},retired?:Promise<void>}`。E管理回执可引用该原generation与原退休Promise，但新注册成功不等旧代已drain；late旧prepared必须零send拒绝、已接纳旧lease继续原代直到finally清理。原 `C-phase1-prepared-usage.spec.ts`、provider能力/retired drain及E model assembly历史证据保留，不以它们认证冻结旧插件窗口。首批没有提出需跨域新增的确定公共签名或确认独占新缺陷，因此生产不改。

## Memory staging准确状态交接

阶段2closeout:9仍写“memory dream staging已知ERR_INVALID_STATE继续保留”；但B阶段1.md:450明确记录 `MemoryRepository.close`幂等修复、`tests/context/B-phase1-memory-stage-close.spec.ts`原1/1（stage显式close→dispose两次，临时三路径删除且sqlite-stage-close/ERR_INVALID_STATE诊断0）、受影响scheduled dream/unknown原2/2、strict0；隔离标准exports包 `/tmp/pilotdeck-b-memory-stage-package.KWRbPJ` 原E loader scheduled heartbeat/dream1/1无stage-close错误。本轮实读当前源码597–601及原测试，确认成功close后不再db.close、首次失败不置closed的语义；没有重跑、也未检查/更新共享lib。建议协调将当前余量改成“历史重复close诊断已有B局部修复及隔离包证据；共享产物/部署与全部远端Memory清理仍未认证”，保留E旧失败日志。不能继续把已修复的该窄缺陷当C待修，亦不能据此关闭P0-24/25。

本批只读准备完成，24/25总体未完成。后续等22/23对应子义与协调具体writer派工；无provider、安装、构建、提交推送、部署、shared dist写入或阶段5动作。
