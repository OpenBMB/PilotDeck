# 阶段1 B组实现与定向验证

状态：2026-10-19 已启动，尚未验收。唯一writer：B（01a1450c-800d-7b61-91ea-dfa204d9ff6d）。工作目录 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，起始HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`。保留已有staged生产/测试/文档及unstaged lockfile；历史审核/失败不修改。不提交、部署或写共享dist，不启动阶段2。

## 实际goal

首个get_goal：旧objective为“恢复并继续 PilotDeck B 组运行时审核：仅更新 …/runtime-review-20261016/B/，补齐尚未通过的真实链路、跨组共同复验、四场景/UNI/X边界与协议覆盖；保持模块partial、X08 blocked、现有P1/P2问题open，不修改生产代码、测试或公共协议。”实际status=paused。旧审核已按用户修订的逐条四态标准完成（B/README审结记录），实现尚未通过与审查完成分别保留，因此update_goal(complete)成功，非为腾位置虚报。返回tokensUsed=13551819、timeUsedSeconds=30089（约8小时21分钟），未设预算。

create_goal成功，status=active、tokensUsed=0、timeUsedSeconds=0。新objective：完成本目录阶段1B组M05–08/M10–11/M16的P0-05–07、P0-11 Loop插件、P0-15请求准备、P0-17取消聚合、P0-18辅助调用及适用28准备/30裁决；先登记具体文件/依赖，唯一writer；消费提交边界等待A，公共装配/类型等待E协调；保持API v2、Host Transcript/ContextStore owner、unknown、实际排空、单终态；分配子项实现及适用定向验证全部交付才结束，不以文档/局部通过代替，不启动阶段2或开放搜bug，不提交部署。不设预算，不改模型。

## 子项与前置

来源为[阶段1总表](README.md)、[阶段0工作项](../phase-0-work-items.md)及其逐行附录，原行具体子义不因包名缩减。B原21单元/42点与全局63/126、X01–15、UNI01–08及四场景责任不变。

| 子项/来源 | 本组范围与交付 | 前置/当前状态 | 最小有效验证 |
| --- | --- | --- | --- |
| [P0-05](../phase-0-work-items.md#p0-05)，附录B M10.a.2/b.2/c.1/c.2、A-STEER-001/B-X09-001 | 同item保存→Context apply→project成功→ack；取消/重投/claimed闭合，原receipt不重存 | 已消费A02并修正本地直接Loop/桥接确认与同item对账；E真实传输及冷item恢复仍待联合验收 | 同item重复/冲突、project抛错、保存期间cancel/迟到receipt、close与恢复；不拿run查询替代item查询 |
| [P0-06](../phase-0-work-items.md#p0-06)，附录B M08.a.1/a.2/c.1/c.2、A-COMPACT-001/C:P27 | 原revision压缩候选/receipt恢复；迟到候选和pending bracket闭合；unknown保留 | 已消费A02原receipt恢复/unknown栅栏及08:13 A wrapper取消修复，B专项3/3通过；完整manual/auto/过期revision/真实传输及C summary服务仍未全交付 | manual/auto冲突、save后apply失败零重存、正常/忽略signal取消、原operation终态 |
| [P0-07](../phase-0-work-items.md#p0-07)，附录M06.c.2/M16.a–c、B-M16-001/B-X08-001、D E6/E8 | orphan/duplicate显式拒绝；真实结果/补偿唯一仲裁，保存后apply不新造错误结果 | 已消费A02并验证原receipt零重存、工具execute/observer/projection unknown不补偿及真实JSONL后缀恢复；D/E真实传输/取消仍待联合验收 | missing/orphan/duplicate、cancel/save/apply切点、单call单结果/原receipt恢复、无工具重执行 |
| [P0-11](../phase-0-work-items.md#p0-11)，附录M07.a.2/b.2、EXT02/03/05、B-M07-001 | runtime一次性admission或明确代次隔离；创建中取消/迟到create释放；handler重入证据 | 域内准入/迟到清理/重入已本地修复；集成等E/P0-10，真实资源drain仍未验收 | 重复initialize/失败重试/晚到create、dispose幂等、handler重复dispatch/取消、逆序释放 |
| [P0-15](../phase-0-work-items.md#p0-15)，附录M11.c.2/B-X04-001 | B请求快照保留合法prepared capability绑定，不能以structuredClone丢身份；不携host对象入wire | 已消费C同port浅复制能力；默认routed物化/原signal/deadline本地联合验证通过；E装配及provider generation等未交付部分继续等待 | 原prepared/浅复制/插件候选、默认预算物化、signal/deadline、取消无stream |
| [P0-17](../phase-0-work-items.md#p0-17)，责任表M06取消结果，C:P02 | 取消结果保留本run已确认usage，只聚合、不再次计费 | 取消聚合已本地修复/定向验证；C上游settlement独立，retry/统计scope政策不在此设计 | stream已产usage后cancel、工具阶段cancel、缺usage不伪造、nativeCost保持 |
| [P0-18](../phase-0-work-items.md#p0-18)，责任表M08 summary/C:P20/P27 | M08辅助summary消费C统一调用服务；本组不新建调用账 | 等C/P0-16/17服务交接；summary实际执行目前跨域，列请求 | 每summary独立call/attempt/usage及取消；不把普通turn账代表辅助调用 |
| [P0-28](../phase-0-work-items.md#p0-28) | B定向测试入口、独立构建目录/命令、真实/fixture分级 | 准备中；Node22.23.3/pnpm10.32.1已核对 | 顶层与pnpm exec node一致；只编译独立输出，不触发共享dist脚本 |
| [P0-30](../phase-0-work-items.md#p0-30) | 仅报告实际冲突及阻断子项 | retry owner已按用户裁决解除：M12传输attempt、M06新step，分别限额、unknown先原owner核对；其他scope/usage/settlement不据此获批 | 两端条款、现状、建议、阻断范围及解锁条件逐项登记 |

## 文件写入登记

以下均为B域内文件；仅因具体子项需要才编辑，不对清单做全量重构。已有dirty内容先阅读再叠加。

| 实现文件 | 对应子项 | 测试文件（B唯一writer） |
| --- | --- | --- |
| `src/agent/loop/AgentLoop.ts`、`RunFinalization.ts`、`TurnFinalizer.ts`、`completeAbortedResponse.ts`、`RunContext.ts`、`model/mergeUsage.ts` | 07收尾/17取消usage | `tests/agent/loop/phase1-cancelled-usage.spec.ts`（新）、`tests/agent/loop/phase1-tool-results.spec.ts`（新） |
| `src/agent/loop/CommitLedger.ts`、`tools/toolBatchStages.ts`、`tools/ensureToolResultPairing.ts`、`tools/applyToolResultMessages.ts`、`tools/projectToolResults.ts`、`LoopCommitUnitRuntime.ts` | 07 | `tests/agent/loop/phase1-tool-results.spec.ts`（新） |
| `src/agent/runtime/context/ContextStore.ts`、`loopContext.ts` | 05/06/07消费提交边界 | `tests/agent/loop/phase1-context-commits.spec.ts`（新），等A交接再编辑 |
| `src/agent/session/SteerMailbox.ts`、`src/agent/turn/TurnSteerDelivery.ts`、`src/agent/modules/steer/HostSteerCommit.ts`、`SteerLifecycle.ts`、`applySteerMessages.ts` | 05 | `tests/agent/session/phase1-steer-delivery.spec.ts`（新），等A交接 |
| `src/agent/loop/plugins/LoopPluginRuntime.ts`、`builtin/compactionPolicy.ts`、`builtin/policyPlugin.ts`、`compaction/compactionSupport.ts` | 11/06/18 | `tests/agent/loop/phase1-plugin-lifecycle.spec.ts`（新）、`phase1-compaction.spec.ts`（新） |
| `src/agent/loop/model/AgentLoopRequestPreparation.ts`、`AgentLoopRequestBuilder.ts`、`modelRequestAssembly.ts` | 15 | `tests/agent/loop/phase1-request-preparation.spec.ts`（新） |
| `src/agent/loop/plugins/LoopPluginRuntime.ts`、`builtin/policyPlugin.ts`、`builtin/compactionPolicy.ts` | 15：内置计算capability/原execution保留、期限错误不降级 | `tests/agent/loop/phase1-request-preparation.spec.ts`（新） |
| `docs/plan/phase-1/B.md` | 本组执行记录 | 文档链接/清单核对 |

跨域/公共请求（未授权前不写）：A `CommitReceipt.ts`/TurnRunner/recorder的提交确认、部分结果与Steer/compaction终结接口；E `plugins/protocol.ts`、`AgentLoopInput.ts`/`AgentTurnCapabilities.ts`及公共composition/types、sidecar client/server/dispatcher；C hostModelInvokerPort/prepared绑定、context/durableContextRuntime与summary模型入口。先复用现有Port，不改API v2/wire/持久格式；如确需新增字段，先给协调者具体可选字段、默认行为及旧peer兼容方案，再由指定唯一writer执行。

### 待消费接口的具体交接

- 2026-10-19 协调续派P0-15：已读C最新host端口capability token与绝对deadline实现；同port浅复制允许、structuredClone/跨port拒绝。现登记B增量 `LoopPluginRuntime.ts`、`builtin/policyPlugin.ts` 及新 `tests/agent/loop/phase1-request-preparation.spec.ts`：仅内置policy的隔离快照通过私有WeakMap回联合法prepared与execution，计算帧保留符号关联、复制request数据并保留原signal/deadline；外部插件无此回联。公共Port/wire/C实现均不修改。验证默认legacy routed budget真正物化、原端口身份限制、外部快照隔离与取消/期限；A02、E装配及C其他未交付依赖继续等待，不因旧137通过结束整组。

- P0-15/B-X04-001：`AgentLoopRequestPreparation.prepare` 两次spread prepared；`LoopPluginRuntime.snapshot` 及 `policyPlugin.calculationFrame` structuredClone prepared，使C `hostModelInvokerPort.materializePreparedRequest` 的 `preparationContexts` WeakMap无法取得原context。C现有symbol只保留preparationId，stream/settle可用不代表materialize可用。请求C确认同preparationId的合法本地副本是否可继承context（仅原port scope内、过期/错scope拒绝）；若需新Port能力由E唯一writer定义。B随后在内置policy calculation保留该合法关联，外部插件仍只见无host能力的冻结数据，不携带signal/client进wire。验收需原prepared、浅复制、插件快照候选、默认routed budget materialize及原signal/deadline；仅stream成功不算交付。
- P0-18：B `compactionPolicy` 仅消费 `contextCompaction.tryAutoCompact`，实际summary执行位于C context/durableContextRuntime。请求C交付统一summary调用入口的现有Port、call/attempt/usage/cancel scope及测试调用方式，确认是否需要B调整消费者。未交付前不在Loop新建账本、不直接写C summary执行文件。
- P0-17 calibration：C记录P21为assembled跨provider retry累计usage对单请求estimate。当前B policy只接收assembled响应，无法由该累计值可靠推导最后实际attempt输入。请求C提供对应actual request/fingerprint的单attempt usage或明确缺失语义；只阻断calibration子项，不回滚已完成的run累计usage修复。`modelCalibrationPolicy.ts` 尚未编辑；如需B修改先补文件登记。
- P0-11/E-P0-10：B真实替换边为 `createLoopComposition.runtime` → `LoopPluginRuntime`，contract/API v2、每run新runtime、单次initialize、同runtime dispatch串行且可多iteration顺序调用；配置选择plugin定义，私有entries/units/retries由runtime拥有，权威messages/commits不归plugin。创建按definitions顺序、初始化失败由AgentLoop finally finish/dispose逆序清理；cancel丢弃迟到effect，已发起领域提交按原owner边界结算。观测为describeUnits/subscribeUnitEvents，状态snapshot只为pluginState。迟到create只能等待返回后调用dispose；既有1000ms清理超时仍记录drained:false，不能宣称任意插件/子进程实际排空。公共manifest接线仍由E在交付记录schema后实施。

## 执行记录

- 已读本仓库AGENTS（唯一命中；继承用户Global Execution Discipline）、阶段1总表和阶段0相关来源。使用execution-discipline技能。TypeScript修改前按AGENTS查阅指南相关章节，不改工具链或全仓风格。
- 起始git dirty范围已记录工具输出，未reset/clean。阶段0大文件首次输出截断，随后按P0/原行定向读取，不将截断当已读全部。
- 本轮恢复 `get_goal` 实际返回 `goal: null`；以上旧轮工具返回保留为历史，不据其宣称本轮存在active goal，也未重建或修改goal。
- P0-17 本地增量：修正测试plugin未启用的夹具后，13项6通过/7失败（thinking/tool/empty六项及settlement取消一项usage丢失）。`AgentLoop.ts` 在assembled返回后、settlement/hooks之前聚合一次；`completeAbortedResponse.ts` 去除按安全文本提交才聚合的逻辑。新增16项覆盖部分响应/throw、四个生命周期取消切点、throw后迟到cancel防重复、retry两次累计、缺usage保持未知及nativeCost。实际命令 `env -u NODE_OPTIONS node --import tsx --test tests/agent/loop/phase1-cancelled-usage.spec.ts tests/agent/loop/phase-boundaries.spec.ts tests/agent/loop/post-model-invocation.spec.ts`：52通过/0失败/0跳过。仅本地synthetic provider/无真实传输或重启结算验收；C上游计费及持久usage投影仍各归原owner。
- P0-11 下一增量仅在已登记 `LoopPluginRuntime.ts` 和新 `phase1-plugin-lifecycle.spec.ts`：一次性initialize准入、disposed/finished拒绝准入、pending create迟到清理和dispose竞争；不修改公共manifest/API v2，不把此域内修复代表E/P0-10集成交付。
- A.md 已出现；P0-02仍待公共writer分配及实现，05/06/07提交消费继续等待。E公共装配请求仍待协调。
- P0-11实际修改 `LoopPluginRuntime.ts`：单次initialize（失败也不能重入）、finished/disposed拒绝准入；同runtime并发dispatch拒绝且finally释放准入，顺序迭代正常；create完成后及await接纳前检查关闭/取消，迟到实例只dispose一次，不建立units；pending handler在dispose后不应用迟到effect、不调用后续handler。新 `phase1-plugin-lifecycle.spec.ts` 11项。首个未修复运行1失败/7因并发initialize永不resolve而取消，未虚报8个独立失败；修复及后续handler用例通过。原有真实资源/共享bus/外部handler超时drain不在本地通过声明内。
- P0-07纯配对实际修改 `ensureToolResultPairing.ts`：先验证call ID唯一、所有result都有call且result ID唯一，非法批次在补偿前抛错；正常结果保持原对象、按call顺序返回，只为缺失call创建补偿。新 `phase1-tool-results.spec.ts` 5项。未触碰A提交边界或保存后投影恢复；不以函数拒绝替代跨owner真实结果仲裁。
- 最终本轮定向命令 `env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/agent/loop/phase1-cancelled-usage.spec.ts tests/agent/loop/phase1-plugin-lifecycle.spec.ts tests/agent/loop/phase1-tool-results.spec.ts tests/agent/loop/loop-plugins.spec.ts tests/agent/loop/phase-boundaries.spec.ts tests/agent/loop/post-model-invocation.spec.ts tests/agent/loop/B-runtime-review.spec.ts tests/agent/loop/tool-batch-stages.spec.ts tests/agent/loop/loop-commit-units.spec.ts`：137通过/0失败/0取消/0跳过，exit0。新用例33项（usage17/lifecycle11/pairing5），包括真实进入工具执行时cancel且执行仅一次，但provider/tool均为fixture。既有slow-finish deadline日志为预期超时用例，不代表实际drain通过。
- P0-28本轮重核顶层与 `pnpm exec node` 均v22.23.3；不安装依赖/改锁/写共享dist。`env -u NODE_OPTIONS node node_modules/typescript/bin/tsc --noEmit --incremental false` exit2：17条错误位于C registry及C-phase1-model-facts/stats、D-sidecar-unknown/D-phase1-execution、E-observation、session-execution-entities缺SDK源码；本轮B修改/新增文件无报错。不修改其他组文件，跨组工作仍在变化，不称全仓typecheck通过。`git diff --check` exit0。
- 本轮实际生产增量只有 `AgentLoop.ts`、`completeAbortedResponse.ts`、`plugins/LoopPluginRuntime.ts`、`tools/ensureToolResultPairing.ts`；新测试三个phase1文件，记录仅B.md。历史审核/协议、其余dirty及stage均保留，无commit/push/deploy。05/06/07提交部分、11装配/真实drain、15/18集成、calibration及必要双端证据仍未交付，B组未完成。
- 最后新增工具阶段usage/迟到handler测试后的无输出类型复核仍exit2：共享工作树并发变化后当前22条，新增C `streamModel.ts`/`C-phase1-stream-lifecycle.spec.ts`，D-phase1-execution原两条已消失；其余集中上述C/D/E与缺SDK测试。本轮B全部修改及三个新增测试仍无报错，不把先前17条当当前固定数。A当前只交付01候选及02局部recorder恢复，未交付02完整边界；E10完整公共记录及C materialize/summary接口仍待协调。下一步应消费这些已验证交接后推进对应子项，不能先行改公共签名或宣称整组通过。

### P0-15 C prepared交接消费（2026-10-19续轮）

- 已按协调总表确认消费C现有实现：hostModelInvokerPort以symbol携带不透明token，context仅保留在原port WeakMap。`AgentLoopRequestPreparation`原有spread现在合法，未作无效重构。B `LoopPluginRuntime.executePlugin`仅对 `isPolicyHandler` 标记的内置policy快照绑定私有WeakMap；`policyPlugin.calculationFrame`在structuredClone数据后恢复合法prepared浅复制（保留符号、request仍为独立复制），并复制execution/identity保留原AbortSignal及绝对deadline。外部插件不注册关联，仍只见冻结数据、无host/execution/符号；外部调用calculationFrame也不能取得能力。
- 默认legacy真实AgentLoop/Sidecar能力装配 + C host adapter + 模拟Module client验证：路由窗口2000→1000真正触发routed budget物化一次；成功compaction进一步物化summary一次且stream收到summary。内置帧直接检查同一signal/原deadline、prepared与request数据不共享。C原测试验证同port合法spread可用、structuredClone及跨port拒绝。未发真实provider/stdio/TCP，不把fixture当远端取消或生产验收。
- 首轮新4项3通过/1失败：期限错误原被compactionPolicy吞为best-effort失败，随后stream未启动却尝试结算，报 `Model invocation must be closed before settlement.`。修复 `compactionPolicy` 两个catch对 `DEADLINE_EXCEEDED` 传播停止（其他压缩失败语义保留），默认期限路径单error terminal、client stream0；显式cancel路径单aborted terminal、stream0。新增5项最终5/5通过。
- 联合命令 `env -u NODE_OPTIONS node --import tsx --test --test-concurrency=1 --test-reporter=spec tests/agent/loop/phase1-request-preparation.spec.ts tests/agent/modules/C-phase1-model-facts.spec.ts tests/agent/loop/phase-boundaries.spec.ts tests/agent/loop/loop-plugins.spec.ts tests/agent/loop/phase1-plugin-lifecycle.spec.ts`：106/106通过、0失败/取消/跳过、exit0。之前并发4文件94项93通过/1失败，C原15ms Router deadline drain断言false；单独C24/24及顺序106/106通过，保留并发失败，不修改C测试。新增5项单独最终复核exit0。
- 定向strict noEmit命令：`env -u NODE_OPTIONS node node_modules/typescript/bin/tsc --noEmit --pretty false --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --esModuleInterop --skipLibCheck --jsx react-jsx --types node tests/agent/loop/phase1-request-preparation.spec.ts`。首次暴露新fixture三处缺必需runId，已补齐；最终exit2仅A正在修改的 `src/agent/runtime/context/CommitReceipt.ts:123` readonly confirmedEntries与TranscriptCommitRecovery不兼容。本轮B文件及新增测试无错误；不越界改A、不宣称typecheck通过。scoped `git diff --check` exit0。
- 本续轮实际增量：`LoopPluginRuntime.ts`、`builtin/policyPlugin.ts`、`builtin/compactionPolicy.ts`、新 `phase1-request-preparation.spec.ts`及B.md。C源码/公共Port/wire/历史审核只读，既有dirty/stage保留，无commit/push/deploy/共享dist。此交付只关闭本地prepared复制丢身份及相应默认物化/取消期限反例；provider generation、E公共装配消费、真实传输及其他15子义仍按C/E交付等待。A公共writer解锁不等于02已交付；05/06/07提交仲裁、18统一辅助调用及整组完成状态不变。

### P0-02交付消费启动（2026-10-19）

- 协调者明确A02接口已交付；已读A.md“当前可消费交付”、CommitReceipt及TurnRunner/recorder接线，实际使用descriptor `{sessionId,turnId,expectedEntries}`、save recovery `{confirmedEntries,nextEntryIndex}`，异常保持AGENT_LOOP_RESULT_UNKNOWN。不等待A工具goal标签/03/04，不修改A公共文件。
- 本批已登记实现 `TurnSteerDelivery.ts`（project成功才ack、原item canonical确认、close等待在途保存并将已存未应用/不确定原receipt保持unknown）、`loopContext.ts`（原receipt恢复及未知栅栏）及 `CommitLedger.ts`/`applyToolResultMessages.ts`/`compactionPolicy.ts` 按具体反例需要修改。新增 `tests/agent/session/phase1-steer-delivery.spec.ts` 和 `tests/agent/loop/phase1-context-commits.spec.ts`：A真实InMemory/JSONL transcript和descriptor、save取消/保存后apply失败、原receipt恢复零重存、多entry suffix恢复、工具真实结果不改错。域内实现优先，不越界修改A03/04/C summary/E wire。
- 追加准确登记 `src/agent/loop/tools/toolExecution.ts`、`toolBatchStages.ts`、`AgentLoop.ts`：A新CommitResultUnknownError必须沿工具执行/observer/finally/Loop清理保持unknown，禁止fallback missing result及close-pairs补偿；仅此已证分类边，不修改共享status公共函数。
- 本续轮实际get_goal返回null，未新建或修改goal。登记`HostSteerCommit.ts`的同item unknown显式对账重试、确认失败后的授权幂等；回归仍归B新`phase1-steer-delivery.spec.ts`。不修改E dispatcher/client，原item/receipt不变，不能通过重执行补账。

### P0-05–07提交消费实现与剩余交接（2026-10-19续轮）

- `TurnSteerDelivery`同item缓存canonical候选/receipt，project成功后才ack；project失败允许原候选重投，ack失败只重试ack。close等待全部已发起保存，已存未确认及A unknown抛原receipt unknown，不discard。显式同item恢复再次调用原owner，以原operation查询而非重存。`HostSteerCommit`同步允许此unknown对账重试，确认失败后不重复已成功授权。`LoopPluginRuntime`直接Loop committedSteer在Context应用/sync之后调用host onSteerApplied，补齐原直接路径未确认边。新增Steer8项连原bridge4项12/12通过；含真实AgentLoop在保存期间取消：gate前未settled，gate后原消息进入Context/project/ack各一次、stream0、close无discard。
- `loopContext`保存抛A CommitResultUnknownError时记住原receipt，后续save/append拒绝，不把未知转成新operation。已确认保存后Context apply失败可仅重放原投影，receipt/operation不变、无持久重试。`toolExecution`/`toolBatchStages`/`applyToolResultMessages`/`AgentLoop`保持execute、observer、projection unknown，close-pairs不得造错误补偿。普通observer失败仍保持原有advisory行为。`compactionPolicy`路由前后catch同样传播A unknown，stream0。
- `phase1-context-commits.spec.ts`当前12/12通过：message/tool/compaction未知栅栏、tool/compact原receipt投影恢复、manual/auto revision竞争、三种工具unknown完整Loop、两种compaction unknown及真实JSONL raw结果批次部分保存→关闭/重开writer+recorder→仅后缀恢复→B模型消息投影。工具execute1、raw结果a/b各1、step_completed1，无工具重执行。仅文件重新打开，不称独立进程/真实provider/stdio/TCP恢复。早先projection fixture缺prepareForModel已修；后新增compaction fixture未启用legacy/错误noop返回曾2失败，补齐配置和真实snapshot后12/12，保留历史而不归生产失败。
- P0-06准确协调请求（历史状态，已由后续交付取代）：早先曾发现`src/agent/modules/context/durableContextRuntime.ts`在delegate迟到返回后仍可能defer completion，遂登记`tests/agent/loop/phase1-compaction.spec.ts`并等待唯一owner修复。当前指定 worktree 源码已包含 wrapper 返回后的 `abortSignal.throwIfAborted()`、unknown 原错误保留，以及 `TurnRunner` 对 unknown 跳过确定性 `failDeferredCompaction`；既有 B 消费证据为 3/3 通过（取消迟到候选、wrapper unknown、原 operation bracket），因此不再把 wrapper 修复列为当前阻塞。跨 owner 的完整 manual/auto、过期 revision、真实传输和 C summary 服务仍未形成完整阶段验收。
- 严格定向noEmit覆盖`phase1-context-commits`/`phase1-steer-delivery`/`phase1-request-preparation`/`phase1-compaction`四入口最终exit0；此前新compaction fixture错误type=noop造成的类型错误已修。scoped diff --check exit0，不写共享dist/锁文件，不提交推送部署。已知迟到bracket失败保留，不因其余本地通过宣称05/06/07或B组全部完成。
- 最终受影响顺序联合命令：`env -u NODE_OPTIONS node --import tsx --test --test-concurrency=1 --test-reporter=spec tests/agent/session/phase1-steer-delivery.spec.ts tests/agent/session/turn-steer-delivery.spec.ts tests/agent/session/steer-mailbox.spec.ts tests/agent/modules/steer-commit.spec.ts tests/agent/loop/phase1-context-commits.spec.ts tests/agent/loop/tool-batch-stages.spec.ts tests/agent/loop/loop-commit-units.spec.ts tests/agent/loop/phase-boundaries.spec.ts tests/agent/loop/loop-plugins.spec.ts tests/agent/runtime/commit-candidate-isolation.spec.ts tests/agent/runtime/A-phase1-commit.spec.ts tests/agent/session/A-phase1-recorder.spec.ts tests/agent/loop/phase1-request-preparation.spec.ts`，155/155通过、exit0。已知`phase1-compaction.spec.ts`单独跑1通过/1失败明确未包含在此155内，无排除name pattern或skip掩盖其失败。
- 收尾新增具体close竞态：close取旧rejected promise后，同item显式对账替换promise且清unknown，旧实现可在对账完成前mailbox.close并discard。新增`close also drains a same-item reconciliation`先实测0/1（Missing expected rejection），修复`TurnSteerDelivery.closeSettled`逐批等待直到Map promise稳定，再检查unknown/saved/ack；原失败转通过。Steer三文件最新16/16（含新Steer9项）通过；未重复整组155。工具consumer return期间原execute迟到A unknown新增1项，证明return等待实际终结、抛原unknown且onCompleted0；context/tool-batch两文件最新22/22（含context13项）通过。两个结果包含前述重复用例，不累计为193项。最后四入口strict noEmit exit0，scoped diff --check exit0。
- 当前后续只按具体依赖推进：协调分配durable wrapper取消终结后复跑`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/agent/loop/phase1-compaction.spec.ts`；E提供真实传输/冷item查询及适用装配交接后联合验证05/07/11/15；C提供summary统一调用账与单attempt calibration输入后消费17/18。未获唯一writer授权不写跨域文件，未把A02整体当阻塞，也未虚报B组完成。

### 08:13协调交接消费准备

- 已实读总表08:13 UTC：A唯一writer新增`durableContextRuntime.ts`及原TurnRunner unknown catch核对，C不写wrapper；B继续唯一写`phase1-compaction.spec.ts`。当前源码未出现交付，未提前复跑原1/2失败，也不重复155联合回归。
- 在原两个取消用例之外补同文件第三项：真实durable wrapper+recorder，delegate在取消期间抛原A CommitResultUnknownError，要求抛出对象/receipt保持原样，原bracket不能生成completed/failed确定终态。用例准备后等待A交付再联跑，不把未执行当通过。原迟到候选用例继续要求stream0、replacement save0、Context保留原消息、准确原operation仅一次取消失败，不弱化成只丢弃candidate。
- A.md现已记录wrapper及TurnRunner catch修复、B专项修前1/3及修后3/3；B独立消费当前源码复跑`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/agent/loop/phase1-compaction.spec.ts`，3/3通过、exit0、无取消/skip/todo。原1/2中的忽略signal失败已转通过：等待delegate实际退出、原Context消息不变、replacement save0、stream0、准确原operation只记一次取消失败且无成功。新增unknown/cancel竞争保持原CommitResultUnknownError对象（含原receipt），原compaction_started1且completed/failed0，不将未知补成确定失败。
- 已只读核对TurnRunner当前commitCompaction catch对unknown跳过failDeferred，onCompactPersisted unknown分支abort后重抛；A仍在完成其原owner回归（A记录旧compaction-replacement-failure断言需适配unknown合同），B未改A文件或宣称其未交付用例通过。B专项定向strict noEmit exit0；本轮未重复155/170联合测试，也未使用此3项替代真实provider/传输/冷恢复或完整P0-06验收。先前迟到bracket失败记录保留为历史，不再报告为当前阻塞。

### 用户retry裁决与C交接消费

- 已实读并消费总表“用户裁决：模型重试归属”：M12只管传输attempt，M06只管新step恢复，各层沿现有限额；unknown不得换requestId/新step绕过，未执行或明确幂等依据才传输重试。B原retry owner待裁阻塞已解除；不改历史审核/协议正文，不因该裁决批准usage累计/增量或冷账格式。当前get_goal返回null，不虚构状态更新。
- 登记B现有`AgentLoop.ts`、`model/streamModelResponse.ts`、`plugins/LoopPluginRuntime.ts`及`recovery/{ModelRecoveryState,responseIntegrity,modelErrorRecovery}.ts`按实际反例需要修改；新增B唯一writer `tests/agent/loop/phase1-model-recovery.spec.ts`。先验证模型unknown到afterModel/afterInvocation/modelError/取消的门禁，保持C已完成关闭/结算事实，不另建attempt账。M12生产代码/公共Port由C/E写。
- 现有限额清单：`ModelRecoveryState` output=50、empty=3、json=3、stream=2、unknownFinish=2；compact/reasoningContent/imageStrip/outputRetry/emptyRetry为既有一次性标记（工具进展只按原reset规则重置）。plugin retry共享policy.maxTurns上限，未设置时没有全局plugin retry上限；这是现状缺口，不能私设数值。内置类别限额与policy.maxTurns语义不冲突，联合测试以现有stream=2和显式maxTurns配置验证，不任意扩额。M12准确限额/逐发送交付等C记录后消费，不能用B自造两层stub声称真实M12通过。
- B实现已交付：`streamModelResponse.ts`添加本地unknown分类/响应门禁，识别AGENT_LOOP_RESULT_UNKNOWN、RESULT_UNKNOWN及ModelProviderError/聚合清理cause内原unknown；`AgentLoop.ts`在原关闭/settlement之后、afterModel/afterInvocation/modelError/取消终态之前拦截，抛原异常（error event用既有ModelRequestError携带原details），禁止新step/新invocationId绕过，外层catch也保持聚合unknown而非取消确定终态/补偿。未添加重发或owner查询模拟；未知继续交原host/operation owner核对。另在新step开始及beforeModel准入后核对原绝对operationDeadline，已到期限不prepare/不send，抛DEADLINE_EXCEEDED，不让后续未关闭结算错误覆盖期限。
- 首轮unknown六项实测0/6，原实现缺少预期拒绝；修复初跑5/6，第六fixture在C wrapper返回门禁前就abort导致unknown event未交到B，已改在B接收model_event后取消，准确覆盖交付后的竞争，最终6/6。新增生命周期fixture起初缺effects数组使模型准入前停止，已补全；deadline反例准确进入第二step后报`Model invocation must be closed before settlement`，新增原deadline门禁后转为原DEADLINE_EXCEEDED且实际fixture sends1。不存在把fixture失败记生产问题。
- B专项当前11/11通过：直接/聚合/error-event unknown各含取消竞争（不进hooks、不发turn_continued/turn_completed）；stream限额2对应最多3个step；显式maxTurns=2最多2个step；取消边界send1；deadline跨step仍send1；surfaced retryable rate_limit错误只send1，M06不替M12再做普通传输重试。每step已有invocationId不同，注入C原ModelInvocationAccounting(coverage=attempts)两条attemptId/usage原样到PostModelInvocation，跨step已报告assembled usage保留。注意两条attempt为注入port结算事实，非B执行真实M12两次发送，不宣称每发送联合验收完成。
- 适用联合命令`env -u NODE_OPTIONS node --import tsx --test --test-concurrency=1 --test-reporter=spec tests/agent/loop/phase1-model-recovery.spec.ts tests/agent/loop/stream-interruption-recovery.spec.ts tests/agent/loop/recovery-state.spec.ts tests/agent/loop/recovery-contract.spec.ts tests/agent/loop/phase1-cancelled-usage.spec.ts tests/agent/loop/phase1-context-commits.spec.ts tests/agent/loop/phase1-request-preparation.spec.ts`，119/119通过、exit0；随后仅增加surfaced rate-limit与加强attemptId/usage断言，新专项11/11通过，不将重复累计。定向strict NodeNext/ES2022 noEmit exit0，最终追加断言后再检查。未跑155全量、不写shared dist/锁文件、不提交推送部署。
- 已消费C本次交接（C.md“本次retry实际交付与验证”）：C在native stream/complete与Router路径仅对结构化、发送前连接失败安全重试（`ECONNREFUSED`、`ENOTFOUND`、`EAI_AGAIN`、`UND_ERR_CONNECT_TIMEOUT`），保留既有限额（native默认最多3次发送、Router transient最多2次、zeroUsage最多5次及独立fallback）；reset、timeout、disconnect、partial/incomplete、missing terminal、通用HTTP 500/408及unknown不盲重试，Router不叠加已耗尽的native预算。C报告的native 26、Router 10、cleanup 20、retry 18、accounting 7、B recovery 11共92/92为本地source/fixture组合证据；B已消费其中B recovery 11/11，确认M06不替M12对 surfaced retryable transport error 做普通新step重发。该交接仍不是真实provider/HTTP、冷owner查询、持久settlement或完整M13证据。
- 当时M13状态（由下节新交付更新）：两可选本地回调尚待实现；B注入port事实不代表实际native发送。当前已消费C结构化逐发送回调，不能继续以该旧状态报告全部逐发送未交付；unknown完整性、usage合同、stats及冷结算仍分别未完，B组及retry子项不宣告整体验收。
- 缺省plugin全局限额的具体候选仅供协调：沿现有caller policy.maxTurns明确传值（需入口owner确认已有配置来源），或批准新增单独M06恢复上限字段并明确旧调用缺省；后者需E公共声明及明确数值，当前不实施。已存在的类别限额保持原值，不能把最大output=50擅自套给全部恢复。下节已补本地source组合消费；真实传输/provider和冷owner查询仍未交付，B组及retry子项不宣告整体验收。

### 逐发送回调消费登记（2026-10-19续轮）

- 已实读C.md 324节实际交付：`onTransportAccounting`/`onAccountingCoverage`已接入native→Router→adapter→原M13，C报告50/50及三入口strict noEmit通过。撤销前文“回调仅方向/全部逐发送待交付”的过时状态；unknown completeness、usage合同、stats完整性、冷结算、summary仍分别未完，不能反推现有逐发送事实未交付或全部记账已通过。
- B唯一writer新增`tests/agent/loop/phase1-transport-accounting.spec.ts`，仅消费原生产链，验证启用/禁用Router的native重试身份、旧custom降级、零send、重复回调不重计、partial/取消及原settlement到B映射；不写C/E生产或公共文件。partial unknown和取消仍保持原hook准入门禁。只跑新入口及必要相关入口，不重复119全套。
- 实际B12/12通过（Router enabled/disabled各6项）：native一次安全preconnect失败后成功，两条attemptId逐项等于raw requestId，logicalCallId保持`r:model:1`，第一条usage/cost未知、后一条已报告金额0.04；成功完整snapshot逐项到PostModelInvocation。旧custom无回调保持single_attempt_estimate；重复相同完整数组及数组内重复attempt仅保留一条/0.04。stage取消零send且settlement coverage=attempts/attempts=[]，无compat伪造；partial抛AGENT_LOOP_RESULT_UNKNOWN，取消保留已报告usage/0.04及cancelled发送事实，两者均无新step或PostModelInvocation。各场景重复settle等于原snapshot；B没有重新计费或从raw查询重建账。
- 首跑10/12：重复回调fixture从`[fact,fact]`改成`[fact]`被准确判冲突，故output=error；改为两次相同完整数组后12/12，无生产改动。不是生产重复计费失败，也未放宽C完整数组冲突合同。新B入口strict NodeNext/ES2022 noEmit exit0；独立消费C回调专项33/33通过（含conflict、partial/cancel/return、Google实际drain、stats失败保留原结算）。本轮没有重跑119/50/92整套，也不将C既有50与本次33重复累计。
- 准确命令：`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/agent/loop/phase1-transport-accounting.spec.ts`，12/12 exit0；C端只跑`tests/router/C-phase1-transport-accounting.spec.ts`，33/33 exit0。新B入口定向strict noEmit exit0；Node v22.23.3。本轮增量仅新B测试及B.md，无C/E生产/公共schema、shared dist、lock、commit/push/deploy修改。均本地source+fixture fetch/custom证据，不是外部provider/HTTP、完整usage/stats或冷owner结算验收。native结构化逐发送依赖已解除，unknown completeness实施与其联合验收仍独立等待C/E。

### P0-11 Hook原operation与丢回复交接（2026-10-19）

- 本次仅新增B唯一writer `tests/agent/loop/phase1-hook-operation.spec.ts`及本记录；消费E已有Hook/transport实现，不写公共协议、E Hook/transport或A宿主生产文件，不新建身份、去重账或retry。以下为当前源码事实，不能用“等整包”代替精确缺口。

| 层/准确符号 | 原身份与scope | 重投/终态归属及缺口 |
| --- | --- | --- |
| A `AgentSession.submitInternal` → `TurnRunner.runExecution` → `loop.run`（`AgentSession.ts`传`submitOptions.execution`；`TurnRunner.ts`的loop input.execution.identity） | sessionId/turnId及已有execution `{runId,operationId,idempotencyKey,operationDeadline}`；宿主传入值直接保留 | A宿主拥有turn录制/最终确认；B不生成替代宿主operation。缺省identity不能自动声称可冷恢复 |
| `SidecarTurnProtocol.constructor` / `operationIdentity`（`agentLoopSidecarClient.ts`） | runId=宿主identity.runId，否则当前protocol生成run；operationId=宿主identity.operationId，否则turnId；execute requestId在当前protocol生成 | `recordKnownTerminal`交原operationLedger，unknown先原owner recover/reconcile；换connection不能新execute或改变业务operation。缓存仅原实例，不是持久Hook收据 |
| `createSidecarExecution` / `sidecarModuleBinding`（`pilotdeck-agent-loop-default-factory.ts`） → `HostLifecycleRuntime.dispatch` | 从execute原request传播runId/operationId/idempotencyKey；每次**新的**dispatch生成`lifecycle-dispatch-${uuid}` requestId；server `callModule`只在首次接纳生成messageId并保留pending request | 同event可在多个iteration合法触发，不能按event/run或parent idempotencyKey合并。`HostLifecycleModuleBinding`当前没有deadline；执行controller由server原期限/取消控制，不声称Hook拥有独立持久deadline身份 |
| `LoopPluginRuntime.initialize` / `dispatch` / `snapshot` | runtime按run创建、只initialize一次；unit descriptor scope=iteration；每次dispatch unit产生random invocationId；snapshot移除host/execution，只额外透runId | unitInvocationId/started/completed/failed/cancelled只为观测，无重放合同，不是Hook执行或持久幂等键。并发准入拒绝、顺序iteration合法；finish/dispose由AgentLoop finally逆序调用，1000ms边界不认证任意外部资源drain |
| `hostAdapters.lifecycle` → `LifecycleDispatcher.dispatchLifecycle` → `HostLifecycleRuntime`或本地`LifecycleRuntime.dispatch` | B快照中的execution已剥离，hostAdapters仅回填原signal；LifecycleDispatcher补session/cwd/permission/env和event payload，没有operation/request envelope | sidecar parent身份由预绑定HostLifecycleRuntime保存，并非从不可信plugin payload取得。本地Hook入口没有该绑定；B不能从观测UUID或文本补造幂等身份 |
| `SidecarTurnProtocol.moduleResponseFor` / `sameModuleCall` / `sendModuleResponse`；server `resume` | cache key原module call.messageId；相同runId/operationId/requestId/idempotencyKey/module/payload必须全部匹配。server将pending原request回放到同moduleInstance的新connectionGeneration | 首次dispatch结果在发送前缓存；丢回复后只重送原response，不能再dispatch。冲突拒绝。只在声明streaming resume/ack的同实例活跃stream保证；默认server resume=none，失败保持unknown；重启/跨owner不认证 |
| E `sidecarDefaultModuleDispatcher.dispatchLifecycle` → `LifecycleRuntime.dispatch` → `HookRuntime.run` / `HttpHookExecutor.execute` | dispatcher可见可信ModuleCallRequest原run/operation/request/messageId及宿主session/turn，但当前只重建ambient fields/payload/signal/env；`LifecycleDispatchInput`、`HookRuntimeRunInput`无专用执行身份，createHookInput仅合并base/payload | HookRuntime管理本实例串行、bail、async registry与drain；HTTP当前单次POST、不自动retry，读回复失败为non_blocking_error。async output.invocationId为外部async任务ID，不能当当前Hook调用原operation。跨入口/进程全scope一次性仍未交付 |

- E可直接运行唯一新增双端入口：`env -u NODE_OPTIONS node --import tsx --test --test-reporter=spec tests/agent/loop/phase1-hook-operation.spec.ts`，**1/1通过、exit0、无skip/todo**。真实localhost TCP + 默认createSidecarExecution + B LoopPlugin host.lifecycle + 宿主LifecycleRuntime/HookRuntime callback；callback完成后首次response写入被fixture丢弃，重连到同server新generation。两次收到的PreModelRequest module call完整相同（原run/operation/parent key及原requestId/messageId），两次交付response完整相同，callback=1、factory execution=1、model send=1、turn_completed=1且success。明确Hook payload目前不含operationId，测试不把传输cache提升为Hook全scope账。只注入丢回复切点，非外部HTTP Hook服务、独立进程崩溃/冷恢复证据。
- 首跑0/1：fixture server未声明streaming resume，准确AGENT_LOOP_RESULT_UNKNOWN；按现有TCP测试显式配置execute resumeSupport=streaming及resume/ack后1/1，未改生产默认或重试政策。新入口strict ES2022/NodeNext/noEmit exit0；未重复119或E56。全部exec已退出，无commit/push/deploy/锁/shared dist修改。
- E下一接线的准确可用源是dispatcher收到的原`call`及宿主`options.input.turn`/execution，不能相信sidecar payload自报session/operation。若需把该原envelope送至HookRuntime/HTTP，公共`LifecycleDispatchInput`与`HookRuntimeRunInput`字段由E/协调唯一writer明确兼容与消费，本轮仅交源码来源，不擅改公共签名；B本地Loop接入点为`hostAdapters.lifecycle`/`LifecycleDispatcher.dispatchLifecycle`，在已确认字段后消费原execution，普通plugin仍不获得host能力。现有HostLifecycleRuntime每次新dispatch会新requestId，不能重新调用dispatch冒充原reply重投。
- A具体交接仅三边：①`TurnRunner.runObserved`的`hostInputHooks`（当前`UserPromptSubmit` dispatch只传prompt/base/signal）应提供该次`options.execution`与sessionId/turnId的原scope，并说明缺省runId何处统一生成、录制及恢复，避免把observation的fallback UUID当持久身份；②`AgentSession.submitInternal`的SessionStart/Setup/SessionEnd dispatch应交该次已接受submit的原execution/turn绑定与宿主finalize顺序；session级开始、每turn结束、失败补偿应分别给现有触发含义，不让E按event名去重；③重启后仍有效的Hook副作用状态/响应由哪一原owner可查、未知时如何拒绝重执的合同。现有A turn/operation ledger可核对外层turn，不能由B推断每个Hook已执行。A提供这三处现有身份/查询合同即可推进对应边，不等待A整组或新建第二ledger。当前E Hook全scope身份仍缺，但原同实例丢回复双端证据已交，不再笼统列为全无入口。

## 停止条件

### 全项目 catch 日志任务：B登记与本轮范围（2026-10-19）

- 已读 `docs/plan/phase-1/catch-logging.md`；实际 `get_goal` 返回 `goal: null`，不恢复/完成旧goal。B 本轮新增日志writer范围：`src/agent/loop/AgentLoop.ts`、`src/agent/loop/LoopCommitUnitRuntime.ts`、`src/agent/loop/TurnFinalizer.ts`、`src/agent/loop/compaction/compactionSupport.ts`、`src/agent/loop/model/streamModelResponse.ts`、`src/agent/loop/recovery/ModelRecoveryContext.ts`、`src/agent/loop/recovery/outputBeforeCommit.ts`、`src/agent/loop/plugins/LoopPluginRuntime.ts`、`src/agent/modules/llm/accountingModelInvokerPort.ts`、`src/agent/modules/llm/hostModelInvokerPort.ts`、`src/context/**`；测试仅作定向验证。默认复用 `RuntimeObservation.current()?.logger()`，无 observation 时使用既有 stderr `console.warn`，不写 stdout、不记录请求/凭据。
- 原行为与日志级别：取消/探测无结果为debug/info；降级、清理失败和被保留的副错误为warn；主错误重抛前记录error。日志调用置于原 catch 内，logger 自身失败不得覆盖原异常；不改变 unknown、取消排空、fallback、重试、提交和返回语义。LoopPluginRuntime 已有 `warn` 入口，本轮扩展其覆盖；`src/agent/lifecycle/lifecycleUnits.ts` 的底层诊断防递归 catch 已有明确处理，暂不重复改。
- 交叉冲突/不抢写：`src/agent/modules/transport/**`、`src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts` 为 E；`src/session/**`、`src/storage/**`（`invocationStorage.ts` 为 C）为 A/C；`src/model/**`、`src/router/**` 为 C；`src/tool/**`、`src/sandbox/**`、`src/permission/**` 为 D；`src/extension/**`、`src/lifecycle/**`、`src/gateway/**`、`src/cli/**` 为 E。B 只登记这些剩余，不直接改其日志。
- 首轮盘点：B 相关生产目录命中 97 个 catch/Promise.catch；已有日志/上抛路径保留，静默路径按文件登记后补齐。不能用关键词扫描代替逐路径覆盖；本轮完成后仍需协调会话复核跨组目录和底层 logger 防递归路径。

### 2026-10-19 指定 worktree 增量核对

- 本轮唯一实现目录为 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，实际 `get_goal` 返回 `goal: null`。B 复用 `src/agent/loop/catchLogging.ts` 与 `src/session/diagnostics/catchLog.ts`；指定 worktree 中新增/补齐的日志覆盖：
  `src/agent/loop/LoopCommitUnitRuntime.ts`（receipt/unit 主错误，error）、`CommitLedger.ts`（持久提交重抛，error）、`plugins/LoopPluginRuntime.ts`（create/order/dispatch/execute/pair validation 为 error；observe 取消为 debug、其他 observe/finish/dispose/late dispose/generator cleanup 为 warn；取消 promise rejection 为 debug）、`model/streamModelResponse.ts`（原模型流错误，error）、`modules/llm/accountingModelInvokerPort.ts`（主流/settlement error，iterator/cost cleanup warn）、`hostModelInvokerPort.ts`（主流 error、cleanup warn）、`src/agent/session/SteerMailbox.ts` mutation-tail rejection（warn）；原有 AgentLoop、TurnFinalizer、compactionSupport、ModelRecoveryContext 日志保持。
- `src/context/**` 本轮补齐：TokenBudget/TokenAccounting 的 JSON、URL 与 provider-count fallback（debug）、InstructionDiscovery 文件/目录探测（debug）、AttachmentResolver stat/image repair（debug 或 warn）、MemoryAttachmentBuilder retrieve（取消 debug，其他 warn）、EdgeClaw memory capture/trace（warn）、CompactionEngine observation/anchor stringify（debug）与 summary（warn）、CompactionOrchestrator observation（debug）、DefaultContextRuntime instruction/memory fallback（warn）、ToolResultBudget/ToolResultSpillPort 的 EEXIST 预期分支（debug）及真正失败（warn）。返回值、fallback、重抛、取消与 unknown 语义未改变。
- 本轮 catch 子目标的“仍剩余”盘点已被 20:44 核对段落取代：edgeclaw-memory-core、RuntimeObservation/EntityTracking/TraceStore、plugin loader 均已完成显式诊断并有对应定向验证；此处保留为历史执行记录，不作为当前未完成清单。
- 验证（历史记录）：`env -u NODE_OPTIONS pnpm exec tsc --noEmit --pretty false --incremental false` 对当时 B/Context touched source 无错误；`git diff --check` 通过。错误 checkout `/Users/a1/Desktop/claw/openbmb/PilotDeck` 曾被误写 4 个文件，已停止继续写入且未 reset/回滚；其影响与本指定 worktree 交付分开报告。

- 误写 checkout 记录（不属于本 worktree 交付）：此前错误操作写入了 `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/agent/loop/AgentLoop.ts`、`/Users/a1/Desktop/claw/openbmb/PilotDeck/src/agent/modules/llm/hostModelInvokerPort.ts`、`/Users/a1/Desktop/claw/openbmb/PilotDeck/src/context/DefaultContextRuntime.ts`、`/Users/a1/Desktop/claw/openbmb/PilotDeck/src/context/compaction/CompactionOrchestrator.ts`。已停止继续写入；未执行 rollback、reset、checkout 或 clean，保留该 checkout 原有 dirty changes。

### 20:44 核对：catch 子目标与阶段 1 边界（2026-10-19）

- 本次实测 `get_goal` 返回 `goal: null`、`remainingTokens: null`，没有活动 goal 可更新；没有重建 goal，也没有把 null 改写成完成。此前 bounded catch goal 的 `update_goal` 工具结果（本 worktree、非阶段 1 总目标）实际返回 `status: complete`、`tokensUsed: 351448`、`timeUsedSeconds: 817`；该结果只代表日志子目标，不能代表下列 P0 全部完成。
- bounded catch 子目标的实际交付覆盖：`edgeclaw-memory-core` 的 SQLite/service/file-memory/message-utils/text catches；`src/agent/loop/plugins/loader.ts` manifest read probe；`RuntimeObservation.ts`、`EntityTracking.ts`、`TraceStore.ts` sink/flush/read/parse/cleanup diagnostics；以及此前登记的 B/Context 路径。已验证工具结果：catch logging 22/22（`E-catch-logging`、`A-phase1-catch-logging`、`telemetry/catch-log`、`D-catch-logging`），runtime observation/trace 11/11（`runtime-observation`、`trace-store`、`E-phase1-trace-assembly`），B 回归 68/68；edgeclaw package `tsc --noEmit` 通过；本轮 touched-file strict NodeNext/ES2022 noEmit 通过；`git diff --check` 通过。此前 B.md 中“仍剩余”的条目是本次核对前的历史盘点，以上述实际结果为准。

#### 原阶段 1 尚未闭合的 P0

| P0 | 当前准确边界 | 尚未实现、交接或待裁事项 |
| --- | --- | --- |
| P0-05 | B 本地同-item 保存、确认、对账路径已覆盖 | E 真实传输、冷 item 查询/恢复和跨边界取消仍待联合验收；不能用 run 查询替代 item 查询 |
| P0-06 | B 本地 manual/auto、revision 竞争、unknown 栅栏及取消专项已验证 | 完整 manual/auto/过期 revision、真实传输以及 C 统一 summary 调用服务仍未形成完整跨 owner 验收 |
| P0-07 | B 本地 orphan/duplicate 拒绝、原 receipt 恢复和不补偿路径已验证 | D/E 真实工具传输、取消切点、跨 owner 结果仲裁及冷恢复仍待联合验收 |
| P0-11 | LoopPluginRuntime 一次初始化、迟到 create 清理、顺序 dispatch 和本地 Hook operation fixture 已验证 | E P0-10 装配、任意外部资源实际 drain、跨进程/重启 Hook 状态与副作用查询仍未交付；本地 1000ms 边界不认证外部资源已排空 |
| P0-15 | B 请求 snapshot、原 signal/deadline 和内置 policy capability 关联已验证 | E 装配、C provider generation/真实 host-port 边界及跨 port capability 验收仍待交接；不以本地 snapshot 测试代替真实 wire 验收 |
| P0-17 | B 已消费 assembled accounting 并验证取消时保留已确认 usage、不重复聚合 | C 上游 settlement、unknown completeness、stats 完整性、calibration 所需单 attempt 输入及冷结算仍未闭合；B fixture 不等于真实 provider 发送 |
| P0-18 | B 只消费 `contextCompaction.tryAutoCompact`，没有新建 summary 账本 | C 统一 summary 调用入口、独立 call/attempt/usage/cancel scope 和可消费测试仍未交付，因此该项未完成 |
| P0-28 | B 定向命令和 Node 22/pnpm 版本边界已登记 | 全仓/跨组构建仍有环境与依赖错误；不宣称完整阶段构建或 production/deployment acceptance |
| P0-30 | retry owner 裁决已消费：M12 传输 attempt、M06 新 step 恢复 | unknown、usage/calibration、stats、冷 owner 查询/settlement 等关联裁决仍按原 owner 待闭合；不把 B 本地 fixture 证据升级为整组完成 |

#### 19:14 Hook 签名的 B 宿主接线核对

- 当前 B 宿主确实消费了已交的父级 Hook identity：`AgentLoopInput.execution.identity` 的 `runId`、`operationId`、可选 `idempotencyKey` 由 `src/agent/loop/lifecycleDispatch.ts:16` 读取，补入可信的 session/turn 后交给 `lifecycle.dispatch`；`src/agent/loop/plugins/builtin/hostAdapters.ts:10-12` 将当前 Loop 输入转交 `dispatchLifecycle`，所以普通 plugin snapshot 不持有 host execution。
- 当前 B 宿主没有消费完整的 Hook dispatch envelope：`requestId`、`messageId` 不在 B 的 `AgentLoopExecution.identity` 中，也没有被放入 Hook payload；每次 lifecycle dispatch 的 `requestId` 由 E `HostLifecycleRuntime` 生成，Hook payload 仍是普通业务 payload。`HookExecutionIdentity` 的校验和传递由 E `LifecycleRuntime`/`HookRuntime` 消费，B 不自建 Hook receipt、去重账或冷恢复查询。
- 因此“19:14 签名已交”在 B 侧的准确状态是：父级 run/operation/idempotency 已实际接线并被消费；完整 request/message identity、跨进程一次性副作用、重启后 owner 查询及 unknown 拒绝重执尚未由 B 宿主完成，仍依赖 E/A 的交接与联合验收。`phase1-hook-operation.spec.ts` 的 1/1 是同实例 TCP 丢回复重送原 response 的 fixture，不是全 scope Hook durability。

#### 误 desktop checkout 的具体差异范围

- `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/agent/loop/AgentLoop.ts`：除新增 context-capture、PreModelRequest/InstructionsLoaded lifecycle dispatch、recovery probe 等 `console.warn` 外，还混入一组较大的既有 Loop API/输入形状迁移：改用 `AgentLoopInput`、`turn/policy/execution/host` 分层，移除 `fromDependencies` 兼容适配，改 constructor capability 类型，并把大量事件字段改为 `input.turn.*`；该文件不是本指定 worktree 的 catch 子目标交付。
- `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/agent/modules/llm/hostModelInvokerPort.ts`：仅在 close-stream best-effort cleanup rejection 分支增加带 `preparationId` 的 warning，返回 `undefined` 并保留原 stream error。
- `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/context/DefaultContextRuntime.ts`：memory capture 的 swallow catch 改为记录 `sessionId` 和 error 后继续原 fallback。
- `/Users/a1/Desktop/claw/openbmb/PilotDeck/src/context/compaction/CompactionOrchestrator.ts`：automatic trigger observation catch 改为调用现有 `log`，记录 `automatic_trigger_observation_failed` 和错误文本，保留原继续执行语义。
- 上述四个 desktop 文件均未自动回滚、reset、checkout 或 clean；差异仅作本核对登记，未计入指定 worktree 的验证结果。

#### 交协调的兼容方案（不在本轮跨 owner 实施）

- P0-05/P0-07：继续沿 A 原 item/receipt owner 查询与确认接口消费；B 只接受原 operation 的 confirmed/unknown，E/D 负责真实传输和冷恢复证据。禁止用 run 级查询、重存或新补偿替代原 item/result。
- P0-11：保留 B 已消费的父级 `runId/operationId/idempotencyKey`；由 E 唯一决定是否扩展 `LifecycleDispatchInput`/`HookRuntimeRunInput` 以传递 request/message envelope，并由 A/E 指定跨进程副作用 owner 查询。B 不新增 Hook ledger 或 retry。
- P0-15：保留 prepared 的本地 capability 关联与原 signal/deadline；若 C/E 需要跨 port 继承，只接受同 preparation scope、未过期 generation 的受限 token/浅副本，拒绝 structuredClone 后的 host 对象和 wire 携带 signal。
- P0-17/P0-18：由 C 提供统一 summary/settlement 调用入口及单 attempt usage/unknown 语义；B 只消费该 Port 并把取消、unknown、completed 原样交回 owner，不在 Loop 新建账本、校准器或第二 retry 层。

#### accountingModelInvokerPort writer handoff（21:14）

- 协调已明确 `src/agent/modules/llm/accountingModelInvokerPort.ts` 整文件后续唯一 writer 为 C。B 从本时点起停止该文件写入，只读消费 C 的实现和验证结果；现有 B catch logging 必须保留，不覆盖、不重排 C 的 C38 错误聚合合同。
- 当前 dirty diff 中该文件已有 B 增量（`modelExecutionDeadline` 接入、stream/iterator/settlement/cost-estimate 的 `logLoopCatch`，以及既有 accounting 逻辑调整）。这些差异保留在指定 worktree，不由 B 回滚；后续任何遗漏、聚合优先级或兼容修复提交协调/C 决定和实施。
- 该文件相关的既有 B 68/68 回归结果仅作为历史消费证据，不解释为 C38 聚合合同已重新验收；后续不得因日志遗漏自行修改该文件或以 B 测试改写 C 的错误聚合语义。
- 本次仅完成 writer 登记和只读边界核对；未重跑测试、未改 accounting 文件、未提交/推送/部署。当前 `get_goal` 实测仍为 `null`，未创建或修改 goal。

#### P0-18 压缩接入登记（22:44）

- 当前自动入口已核实：`AgentLoop.run` 装配 `createCompactionPolicy`；`beforeRequest` 在路由前调用 `env.contextCompaction.tryAutoCompact`，`requestRouted` 在路由窗口变化时再次调用同一入口。两处都传入当前 `input.turn.sessionId/turnId`、原 `input.execution.abortSignal`，以及 `budgetStage`、预算快照、`budgetRequest`、`budgetPreparation`、`budgetCalibration` 等可序列化预算投影。
- Public signatures are now present: `CompactionAutoCompactInput.execution?: ModelExecutionContext` and `CompactionSummaryPort.run(input, context?)`. C's `createCompactionModelInvokerAdapter` is present; the coordinator reported its focused adapter coverage as 12/12. `durableContextRuntime` still owns its durable compaction bracket and is not replaced by this forwarding.
- B implemented local forwarding: `compactionPolicy` builds a context only when the original execution has both non-empty `runId` and `operationId`, passes it through both pre-route/routed calls, `CompactionOrchestrator` forwards it to full and emergency summary providers, and `CompactionEngine` forwards it to the model stream's optional third argument. Missing identity omits the context and preserves legacy call shape; no `runId` or `operationId` is fabricated.
- Local verification: focused compaction tests pass 26/26 before the forwarding assertion; `tests/context/compaction-engine.spec.ts` passes 20/20 including complete-context forwarding; cancellation remains covered by `tests/agent/loop/phase1-compaction.spec.ts`, and the adapter's deadline/cancellation behavior remains covered by the coordinator-reported 12/12. Strict project typecheck reaches unrelated pre-existing test errors outside this change; touched compaction source has no reported type errors. `git diff --check` passes.
- This is local forwarding and compatibility evidence only. It does not claim final CLI wiring, durable/manual entrypoint coverage, complete accounting consumer integration, real-provider behavior, or production/deployment acceptance. Remaining work stays with the appropriate A/C/E owners.
- 兼容约束提交协调：context 字段必须 optional，旧 `CompactionPort`/旧 sidecar peer 缺省时保持现有 `sessionId/turnId/abortSignal` 行为；不得把 AbortSignal、callback、host model 对象或 parent operation 的新副本放入 wire；若需要跨边界身份，只传已有 execution 的受限标量引用，由原 owner 负责 unknown/reconcile。
- 本轮仅修改 B-owned forwarding/test paths与本登记；未修改 E-owned `CompactionPort.ts`、C-owned adapter/accounting、`DefaultContextRuntime` 或 CLI wiring，未提交/推送/部署，且 `get_goal` 仍为 `null`。

### P0-18 记忆模型调用边界核对（2026-10-20）

- 已沿真实入口核对 `EdgeClawMemoryProvider.retrieve` → `EdgeClawMemoryService.retrieveContext` → `ReasoningRetriever` / heartbeat / dream → `LlmMemoryExtractor.callStructuredJson`。`captureTurn()` 只调用 `indexer.captureL0Session` 写入待处理会话，不发送模型请求；实际嵌入式模型请求仍由 `llm-extraction.ts` 内的 provider-specific `fetch()`、重试和 JSON 解析完成。
- Turn-assisted retrieval 发生在 `DefaultContextRuntime.prepareForModel` 的 `MemoryAttachmentBuilder.build` 中。此阶段的 `ContextPrepareInput` 只有 `sessionId`、`turnId`、`abortSignal` 等准备字段；同一异步作用域的 `RuntimeObservation.current()?.correlation` 可提供已有标量 `sessionId`/`turnId`/`runId`/`operationId`，但不携带 host model 对象。权威 `ModelExecutionContext` 是后续 `AgentLoop.runOrdered` 在请求准备完成后创建的，且 `ProjectMemoryBundle` / `SessionContextRuntimeBundle` 只向记忆服务注入原始 LLM 配置，没有 session-bound `ModelInvokerPort` 或 accounting consumer。
- 当前装配顺序有直接证据：`ProjectSessionRuntimeBundle.ts:519/573` 先构造 `SessionContextRuntimeBundle`，之后 `AgentSessionRuntimeBundle.ts:188` 才选择 `externalPorts.model ?? dependencies.ports.model ?? createRouterModelInvokerPort(...)`。现有 `SessionCompactionModelBinding` 只解决 compaction，并在 A 的 selected plain port 上单次 bind；它没有被传给 memory，且 E 的 Context bundle 没有可读到最终 selected port 的 resolver。不能把该 compaction cell、durable model wrapper 或 project-level router 当成 memory 的隐式绑定。
- 因此本轮没有把 direct `fetch()` 包装成伪造的 `runId` / `operationId`，没有新增第二个 router、账本、重试调度器或后台 scheduler，也没有把 `captureTurn()` 误记为模型发送。若 turn-assisted native adapter 未由宿主注入，memory retrieval 必须明确不可用并零发送，不能静默旁路到 embedded `fetch()`。背景 `ProjectMemoryMaintenanceController` 当前只持有 `projectRoot` 和 `runDueScheduledMaintenance("scheduled")`，没有可信 parent execution，不能安全复用 turn identity；其现有 direct-fetch 行为另列为 legacy independent background path，不能冒充统一接入。
- 最小可实施 handoff（由 AgentLoop/CLI 装配 owner 定义并接线，B 不先改公共 context/wire）：
  `SessionContextRuntimeBundleOptions.memoryModelCall?: (input: { provider: string; model: string; systemPrompt: string; userPrompt: string; signal?: AbortSignal; execution: Pick<ModelExecutionContext, "sessionId" | "turnId" | "runId" | "operationId" | "idempotencyKey" | "operationDeadline" | "abortSignal"> }): Promise<string>`，由 session owner 用已绑定的 `ModelInvokerPort` 提供给该 session 的 `DefaultContextRuntime`；`MemoryAttachmentBuilder` 只在原生 turn context 中调用它。其内部调用必须沿 `prepare` → drain `stream` → `settleInvocation` → `consumeAccounting`，adapter 自己生成 scoped `invocationId`。`ContextPrepareInput` 不新增 callback、host object 或 wire 字段；若该 adapter/settlement 未注入，retrieval 必须显式返回 memory-unavailable、零发送，不能回退到 embedded `fetch()`。背景维护另需 host-owned `admitIndependentMemoryOperation(input: { projectRoot: string; reason: string }): Promise<{ runId: string; operationId: string; ... }>` 或等价独立 owner；当前 CLI 契约未提供该入口，现有 `runDueScheduledMaintenance("scheduled")` 只能保持 legacy independent direct-fetch 语义，不能冒充统一接入。
- 若协调决定复用 A 已有 cell 形状，最小新增 owner 责任是：E 为每个 session/child 创建独立 memory binding cell；A 在 selected plain `modelPort` 完成后单次 bind；B 只消费一个非 wire `resolveModelPort()`/`consumeAccounting` capability。该 cell 必须与 compaction cell 生命周期隔离，不能共享或在 `DefaultContextRuntime` 上临时挂 host 对象；缺 bind/settle/consumer 时在 `prepare` 前显式 unavailable、model send 数为 0。
- 本轮只完成路径和阻断登记，未修改生产 memory/CLI contract，未宣称 P0-18 完成。现有 catch-logging 改动和 dirty scope 保持不变；未提交、推送或部署。

### P0-18 B-owned memory handoff follow-up（2026-10-20）

#### 11:14 独立背景实施登记与共用类型交付

- 已实读 README 11:14 批准，解除旧背景方案决策依赖。本轮唯一 workdir 为 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，patch 绝对路径，保留 dirty；原 goal 工具状态仍 blocked，不 fake complete/resume。沿 execution-discipline 执行最小实现/验证。
- 已落盘 `src/context/memory/MemoryResolver.ts` 的实际共用签名（A/E 从该文件 import type）：

```ts
export type IndependentMemoryScope = Readonly<{
  execution: MemoryModelExecution & { sessionId: string; turnId: string; runId: string; operationId: string };
  modelCall: MemoryModelCall;
}>;
export type WithIndependentMemoryOperation = <T>(
  input: { projectRoot: string; reason: string; signal?: AbortSignal },
  run: (scope: IndependentMemoryScope) => Promise<T>,
) => Promise<T>;
```

- B 本轮具体 writer：上述共用类型、embedded `src/service.ts`、`src/core/pipeline/heartbeat.ts`、`src/core/review/dream-review.ts`、`src/core/skills/llm-extraction.ts` 及 B 专属 `tests/context/B-phase1-memory-maintenance.spec.ts`。已实现原 scope 逐请求透传，不造身份、不回退 direct-fetch；一参 legacy 兼容单列。A native admission/recorder/binding 与 E generation lease/CLI 装配保持原 owner，不跨写。

#### 11:14 批准后的 B 实际交付与验证

- 实际 service 签名为 `runDueScheduledMaintenance(reason = "scheduled", scope?: MemoryOperationScope)`、`flush(options = {}, scope?: MemoryOperationScope)`、`dream(trigger = "manual", scope?: MemoryOperationScope)`。embedded 包独立 `rootDir: ./src`，不反向 import host 文件；`llm-extraction.ts` 导出结构兼容的 `MemoryOperationScope`，host `IndependentMemoryScope` 可直接传入，定向 strict noEmit 已验证此赋值边界。
- scheduled → flush/heartbeat 与 dream prep/runner 沿同一 scope 显式传递；heartbeat 的分类、user/project/feedback 创建、General 项目归属，以及 dream 的 cluster plan/refine、General meta merge、project meta review、user profile rewrite 均逐请求消费原 `scope.modelCall` 和原 `scope.execution` 对象，不保存到共享 extractor 实例。其他 structured extraction API 也支持显式 scope。
- service、heartbeat、dream 入口和 extractor 发送前校验 callback 及非空 sessionId/turnId/runId/operationId；显式 null/无效 scope 以 `MEMORY_EXECUTION_CONTEXT_REQUIRED` 拒绝，已取消 scope 保留原 abort reason。校验仅消费 host 已准入身份，不能证明真实 native restore/startTurn，后者归 A。
- 带 scope 路径在解析 API key、direct fetch 和 legacy retry 之前调用唯一 native callback；合并原 execution signal 与本次 timeout，直接等待原 callback Promise。取消后晚到成功不接受，native failure/unknown 保留同一异常对象并穿过 heartbeat session、dream merge/profile best-effort catch；没有新重试或补偿。原一参调用继续走 legacy transport，不能据此认证 native 统一接入。
- 新 `tests/context/B-phase1-memory-maintenance.spec.ts` **8/8**：真实临时 service scheduled heartbeat/dream 全模型阶段原 execution 对象与零 fetch；无效/预取消 scope 零 callback；heartbeat unknown 原样抛出且 pending 保留；legacy 一参成功兼容；取消后卡住原 callback finalization 时 maintenance 保持 pending；同 service/extractor 重叠请求 scope 不串用；dream profile unknown 不写成功；General 项目归属原 scope 与 merge unknown 不吞掉、不改节点。
- 联合命令 `env -u NODE_OPTIONS node --import tsx --test tests/context/B-phase1-memory-maintenance.spec.ts tests/context/B-phase1-memory-model-call.spec.ts tests/context/edgeclaw-memory-session-clear.spec.ts` 实测 **18/18**，0 fail/cancel/skip。embedded `env -u NODE_OPTIONS npm exec tsc -- --noEmit --pretty false` exit0；根目录定向 `env -u NODE_OPTIONS pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop tests/context/B-phase1-memory-maintenance.spec.ts` exit0；`git diff --check` exit0。新增 General 用例首次使用不存在的 `listManifestEntries` 导致 17/18，改为实际 `listMemoryEntries` 后通过，保留此失败记录。
- 成功 dream fixture 仍出现已有 `sqlite-stage-close ERR_INVALID_STATE` 诊断（stage close 后 dispose 再 close）；本轮未扩展修改这一既有清理行为，不将测试通过解释为该诊断已修复。
- 以上是 B 的本地 service/透传证据，callback 为本地 fixture，不是远端 provider 或 A/E 原生 admission/generation 联合验收。A 的真实 storage restore/startTurn、recorder 单结算/冷查询及 E 的 exact generation lease、retire/shutdown、资源释放仍按各 owner 交付并由 E 补实际组合门禁；本轮未修改其文件。P0-18 不宣称完成，goal 实测保持 blocked；未提交、推送、部署、改锁文件或写共享 dist/lib。

#### 较早 turn retrieval 交付快照（背景状态以以上 11:14 增量为准）

- B-owned implementation now carries an optional `MemoryModelCall` plus an existing parent execution projection through `DefaultContextRuntime` → `MemoryAttachmentBuilder` → `EdgeClawMemoryProvider` → `EdgeClawMemoryService.retrieveContext` → `ReasoningRetriever` → `LlmMemoryExtractor`. The embedded extractor delegates only the turn retrieval decisions (gate, project selection, manifest selection); heartbeat/index/dream/maintenance retain their legacy independent path.
- When the caller marks native execution required and either the callback or `runId`/`operationId` is missing, `EdgeClawMemoryProvider` returns `memory_model_unavailable` before entering the service. This preserves zero model sends and forbids a silent fallback to embedded provider `fetch()`. `ContextPrepareInput` and sidecar wire were not extended.
- The precise cross-owner handoff signature remains:
  `memoryModelCall?: (input: { provider: string; model: string; systemPrompt: string; userPrompt: string; signal?: AbortSignal; execution: Pick<ModelExecutionContext, "sessionId" | "turnId" | "runId" | "operationId" | "idempotencyKey" | "operationDeadline" | "abortSignal"> }) => Promise<string>`.
  The parent owner must implement `prepare → drain stream → settleInvocation → consumeAccounting`, create a scoped `invocationId`, and reject the binding unless settlement and the accounting consumer are present. A separate independent background owner still needs `admitIndependentMemoryOperation({ projectRoot, reason })` returning a real `runId` and `operationId`; `runDueScheduledMaintenance("scheduled")` does not satisfy that contract.
- A/E binding and CLI/session wiring files are present as shared dirty work from the prior delegated attempt, but they are now transferred to their owners and are not part of this B-owned change. B does not claim those paths are accepted or complete.
- B-owned verification: embedded memory package strict typecheck, UI `node --check`, focused memory/provider and catch-logging tests **8/8**, and `git diff --check` pass. The root typecheck remains environment-limited by unrelated existing router/tokenSaver, gateway execution-world, compaction fixture, and SDK fixture errors. P0-18 remains incomplete pending A/E acceptance of the handoff and a host-owned background admission contract.

- Follow-up: the existing retrieval abort signal now reaches each turn-time delegated extraction decision and is combined with the extractor timeout before invoking the native callback. This preserves cancellation through the embedded boundary; heartbeat/index/dream/maintenance remain unchanged.

#### 10:14 native retrieval 完成屏障增量

- 已消费本次 A 的 memory dispose Promise/Handle drain 及 E CLI 接线交付；这次只修改 B-owned memory 与测试，不修改 A/E 文件。此前“等待 A/E 接线”的描述保留为历史，不能继续作为当前全部未接线的结论；独立背景 admission 仍未提供。
- `MemoryAttachmentBuilder.build` 对带 `modelCall` 的 native retrieval 直接等待唯一原 retrieval promise，timeout/cancel 只触发同一 signal，不再用 `Promise.race` 提前完成。原 callback 必须完成 stream drain、settlement、consumer 后才结束本次 preparation；不依赖未来 session.close 补等。正常晚到结果在 abort 后不注入附件。
- `LlmMemoryExtractor` 的 gate/project/manifest catch、`EdgeClawMemoryProvider.retrieve` 与 builder 对 native 路径保留原异常对象，避免将 cleanup/settlement/consumer 错误转换成空记忆或 timeout diagnostic。无 native callback 的 legacy 非合作 resolver 单列保留原 race/timeout 兼容行为，不据此宣称 native 已排空。
- 实际 gate 测试 `tests/context/B-phase1-memory-model-call.spec.ts` 穿过 builder → provider → 实际 embedded service/retriever/extractor → A 的现有 session binding，用本地 model port 分别卡住 iterator.return cleanup、settlement 与 consumer。cancel/timeout 两项均在各 gate 释放前保持本次 build pending，释放后严格返回原 stream Error，同次 prepare/stream/native callback 各 1 次；没有第二调用、真实 provider 或后台验收声明。
- 本轮 memory/provider/session-clear 定向 **7/7** 通过；embedded package strict noEmit exit0；UI node --check exit0。P0-18 仍未完成，独立背景 owner/admission 合同仍按前述准确签名交接。

#### 08:14 三处 catch 与 helper 的实际修复证据

- 已实读并补齐 D 原差集：`hostToolPort.ts` single/batch transport catch 本地记录 warn（取消 debug）后保留原 failure/cancel/unknown 转换；`durableElicitationChannel.ts` delegate catch 与失败收据 rejection 分别记录并重抛原 delegate Error；`hostAgentEventBridge.ts` delivery rejection 本地 warn，保持队列继续与 flush 非终态语义。未修改公共 transport 签名、业务错误 payload 或 A/E 测试。
- B `logLoopCatch` 的无 observation fallback 改为 stderr JSON 保留 debug/info/warn/error 原等级，固定失败 fallback 不递归；allowlist correlation 与 bounded name/code/type 过滤继续保留。embedded `logMemoryError` 在未注入对应 logger 或 logger 失败时输出 stderr/固定 fallback；UI `logUiCatch` 的 console 失败也进入固定末级 fallback，hostile getter 不替换业务错误。这里纠正此前 debug 经 console.debug/info 可写 stdout 的实现，不声称 console.warn 默认写 stdout。
- 新 B `tests/agent/modules/B-phase1-catch-followup.spec.ts` **7/7**：single/batch 各一次本地日志、elicitation 双失败仍返回原 Error、event bridge 失败后继续、helper 等级/字段过滤/stdout 零输出/hostile getter/stderr 失败、memory logger 失败保留原 model Error、UI fallback。原 event-bridge/elicitation 回归 **4/4**；与 memory 用例合计 **18/18**。此段独立于 Memory，不以 memory 通过代替 catch 差集验收；不宣称全项目日志完成。
- 实际联合命令：`env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/B-phase1-catch-followup.spec.ts tests/context/B-phase1-memory-model-call.spec.ts tests/context/edgeclaw-memory-session-clear.spec.ts tests/agent/modules/host-agent-event-bridge.spec.ts tests/gateway/durable-elicitation-audit.spec.ts`，18 pass/0 fail/0 cancelled/0 skipped。根 `env -u NODE_OPTIONS pnpm exec tsc --noEmit --pretty false --incremental false` 仍 exit2：本轮新增测试的五个 implicit-any 已修复，复跑无本轮 touched source/test 诊断，剩既有 E-observation、A-compaction-binding、gateway execution-world、router/tokenSaver、tool fixture 错误。embedded noEmit、UI check 与 `git diff --check` 通过；无 A/E 文件、dist、锁文件、commit/push/deploy 修改。

#### 完成屏障补充验收与背景合同精确化

- 本轮仅增加 B 测试与本登记，无生产/CLI/A/E 修改。cancel/timeout 后 resolver 晚到成功的两项 gate 均证明 build 等待原 promise、丢弃晚到 context；project/manifest 决策两分支证明 native 原 AggregateError/cause/errors 对象保留，每个决策恰一次 callback，无 embedded 重试。memory/provider/session-clear 当前 **10/10** 通过，不与此前 7 项重复累计。
- 新测试入口 strict ES2022/NodeNext noEmit：`env -u NODE_OPTIONS pnpm exec tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop tests/context/B-phase1-memory-model-call.spec.ts` exit0；`git diff --check` exit0。未重跑已 green 的 catch/A/E suites，未以此证明真实 provider、跨进程或部署。
- 当前可定位调用图：`service.ts:captureTurn` → `indexer.captureL0Session` 只入队；`flush` → `HeartbeatIndexer.runHeartbeat` → classify/create note/General index project selection → `LlmMemoryExtractor.callStructuredJson`；`dream` 先 flush，再 `DreamRewriteRunner.run` → plan/refine clusters、project-meta merge/review、user-profile rewrite → 同一 callStructuredJson。后者仅 turn retrieval 三决策接收 native callback，独立维护最终仍走 provider-specific fetch。`ProjectMemoryMaintenanceController.run` 的 scheduled 参数和 projectRoot 不构成 execution admission。
- 前文 `admitIndependentMemoryOperation` 返回 `...` 只是阻断示意，不是可实施类型。若后续协调批准背景接入，最小本地 owner 提案如下；它尚未获批或落盘，不作为已交付能力：

```ts
type IndependentMemoryScope = {
  execution: MemoryModelExecution & { operationId: string };
  modelCall: MemoryModelCall;
};

type WithIndependentMemoryOperation = <T>(
  input: { projectRoot: string; reason: string; signal?: AbortSignal },
  run: (scope: IndependentMemoryScope) => Promise<T>,
) => Promise<T>;
```

- A/E host owner 必须先确定真实独立 admission 来源、generation 生命周期，以及 ModelInvokerPort 当前强制的 sessionId/turnId 如何合法产生；不能填入 scheduled/maintenance 等占位字符串或借用最近 turn。若独立 owner 不能提供这些字段，仍需其修改真实模型合同，B 不伪造 identity。modelCall 沿现有 plain port 的 prepare/drain/settle/consumer，独立 invocation 仍由 binding owner 分配；with-operation Promise 必须等待 run 及实际 finalization 后才释放该 scope，并保留原错误/unknown，不创建第二 Router/账/调度器。
- 批准后的 E 接线位置应为 `ProjectMemoryMaintenanceControllerOptions` 提供上述本地 capability，`ProjectMemoryBundle` 暴露的 maintenance service 消费同一个 scope；B 的 service/heartbeat/dream 只有在该精确跨 owner 交接后才添加可选 scope 透传。目前没有对应 host capability，按 10:14 指令不扩背景范围，legacy 独立 direct-fetch 保持单列未统一；P0-18 不关闭。

### P0-17 取消 usage assembler 消费核对（04:14）

- 实际 B 消费入口已核实：`src/agent/loop/model/streamModelResponse.ts` 将每个 `CanonicalModelEvent` 交给 C 的 `applyModelEventToAssembler`；`src/agent/loop/AgentLoop.ts` 在响应入口只执行一次 `run.state.usage = mergeUsage(run.state.usage, assembled.usage)`，取消收尾沿用 `completeAbortedResponse` 的已聚合结果。B 没有第二个 usage assembler、重复 settlement 或默认启用新 mode 的生产路径。
- 本轮未修改 B 生产代码，也未写 C 的 assembler/helper/accounting wrapper。新增 B 专属 `tests/agent/loop/phase1-cancelled-usage.spec.ts` 定向覆盖显式 `usageMode: "snapshot"`：同 attempt 重复 snapshot 替换而不叠加，不同 attempt 独立聚合，取消前已报 usage 保留，缺失字段保持 `undefined` 而不补零；既有无 mode 取消、重试、settlement 取消和无 usage unknown 断言保持。
- 验证：`tests/agent/loop/phase1-cancelled-usage.spec.ts` 与 C `tests/model/streaming/C-phase1-usage-mode.spec.ts` 联合 **25/25** 通过；目标 B 入口无新增类型错误，`git diff --check` 通过。证据是本地 AgentLoop/assembler fixture，不代表真实 provider、远端 transport 或冷结算验收。
- 新 usage mode 仍是显式 producer/consumer 协商能力；本轮没有默认开启、没有修改旧无 mode 语义。C wrapper 跨 attempt 缺口继续由 C 修复，B 仅消费其最终 snapshot。

仅在上表分配子项实现和适用验证全部完成、依赖交接可核对后标本组完成；环境/裁决真阻断按关联子项如实保留，不宣称整组通过。不启动19–27/29/31/32或阶段2，不开放搜bug，不改历史审核台账/协议，不创建新权威store或账本。

### Catch logging 增量（2026-10-20，B-owned paths）

- 本轮只补 B 负责的生产路径，复用 `src/agent/loop/catchLogging.ts` 的 `logLoopCatch`；没有新增 logger、没有写 stdout、没有记录凭据/完整请求或业务 payload。已覆盖：
  - `src/agent/scope/AgentFactoryProvider.ts`：create/replace 主错误 error；旧 handle 异步 dispose 与 publication rollback warn，并保留原 AggregateError/抛错。
  - `src/agent/scope/AgentRuntimeScope.ts`：child creation cleanup、live event dispose、registry dispose；保留 lease release、child removal 和 AggregateError 语义。
  - `src/agent/sub/SubagentContinuationManager.ts`：settled activation disposal、settlement followup、admission rollback；followup 仍返回 `undefined`，原 admission/cleanup 结果不变。
  - `src/agent/sub/SubagentSessionHost.ts`：configured/composition/storage/handle rollback cleanup，保留原 cleanup callback 与错误聚合。
  - `src/agent/sub/SubagentProviderRegistry.ts`：provider run 失败与 lifecycle observer 失败；observer 仍隔离，不影响 provider ownership/teardown。
  - `src/agent/sub/OneShotSubagentPort.ts`：主 run、sidechain dispose、completion record/event、stop lifecycle、observer launch/run；原 timeout/abort/fallback/aggregate 行为保持。
  - `src/pilot/paths.ts` 与 `src/pilot/writablePaths.ts`：project marker/storage probe 与 writable fallback 使用 debug；返回值和 fallback 选择不变。
  - `src/sop/staffdeck/StaffDeckSopDiscoveryClient.ts`：route failure warn、response JSON probe debug；HTTP 错误分类与 `undefined` fallback 不变。
- 明确不计入本轮：A/E/C/D-owned 文件、`TraceStore.ts`、已覆盖的 `src/context/**`/embedded memory source、UI 的 localStorage/JSON 解析防御性 catch，以及只做错误转换或最终再抛出的已诊断路径。`src/status/agentStatus.ts` 无生产 catch；`agentLoopStatus.ts` 的 stringify 防御性 catch 不产生可观测副作用，保持不改。
- 验证：`git diff --check` 通过。`env -u NODE_OPTIONS pnpm exec tsc --noEmit --pretty false --incremental false` 触及仓库既有测试类型错误（`tests/agent/runtime/E-observation-review.spec.ts`、`tests/agent/session/A-phase1-compaction-binding.spec.ts`、`tests/gateway/background-task-completion-projection.spec.ts`、`tests/router/tokenSaver.spec.ts`、`tests/tool/**` 等），未报告本轮 touched production source 的新增错误；未运行全仓 build/test，也未修改 dist、锁文件、提交、推送或部署。本段记录的是 B 增量，不代表全项目 catch logging 完成。

### Catch logging 纠正增量（2026-10-20，逐项补齐）

- 本轮纠正此前错误的“防御性/只转换重抛/已有上层诊断可排除”判断。除 `logLoopCatch`/`logMemoryCatch`/`logUiCatch` 自身的末级递归防护外，所有实读 B-owned catch 都有本地日志：
  - `src/agent/status/agentLoopStatus.ts:stringifyAbortReason` debug；`src/agent/loop/tools/{toolExecution,toolBatchStages,applyToolResultMessages}.ts` 对工具执行、策略提交、结果投影失败分别 warn；SOP `SopStateStore` 的锁等待、missing/read/parse/schema/write/approval projection、`SopNodeSessions` cleanup、`SopAgentLoop` model/authority/control handlers、`StaffDeckSopClient` manifest/request/JSON 与 discovery client JSON/route 均已记录。
  - Pilot 配置路径逐项覆盖：`PilotConfigStore` reload/watch-reload/watch/subscriber，`loadPilotConfig` read/parse/load，`updateLocalSettings` read/stat/atomic-write/temp-cleanup，`parseModulesConfig` credential/path probes，`parseToolsConfig` URL validation，`sdkSessionSettings` read。原 diagnostics、fallback、重抛和 watcher 隔离语义保持。
  - Embedded memory source：`llm-extraction` request/retry/fallback/structured/debug/strict-parse handlers，`heartbeat` per-session failure，原 SQLite/file-memory/service/message-utils/dream-review handlers继续使用模块 logger。LoggerLike 增加 debug 可选方法以保持严格类型合同。
  - Embedded `ui-source/app.js` 新增 `logUiCatch`（仅 console.warn，且自身 catch 是递归防护），并逐项接入 settings localStorage、JSON parse、detail/dashboard/settings loads、action、legacy export/import candidate/final、rollback、project-meta、memory-entry catches；`setStatus`/editor error 保持原用户提示，不代替本地日志。
- 逐项保留的未改 catch 仅为上述日志 helper 自身递归保护；没有再以“无副作用”“上层已记录”或“最终转换后重抛”作为排除理由。D.md §419 候选中的 A/E/C/D-owned 文件仍按 ownership 不修改，并在本段不宣称已覆盖。
- 验证：B 定向 scope/subagent/SOP tests **67/67** 通过；embedded memory `npm exec tsc -- --noEmit --pretty false` 通过；`git diff --check` 通过。根项目 strict noEmit 首个新增 source 错误曾为 `LoggerLike.debug`，已修复；随后仅剩既有 tests 错误。未重复旧 green suites，未修改 dist/锁文件、未提交推送部署。本段只代表本轮实际修复和逐项盘点。

### D 有限复核选级修复与独立 Memory 构建交付（2026-10-20）

- 依据协调本次派工，仅写 B-owned `src/agent/modules/capability/hostToolPort.ts`、`tests/agent/modules/B-phase1-catch-followup.spec.ts` 和本记录。single/batch transport 日志选级改为本地 `transportCatchLogLevel`：signal/code 读取在保护 try 内，getter 失败选 warn 后继续原业务分支。原 `isUnknownCapabilityError`、`unknownCapabilityError`、`moduleCallWasAborted` 和 failure/cancel 转换不修改；不声称既有业务分类本身全面支持 hostile getter，仅保证新增日志选级不先行替换业务结果。
- 新 single/batch 调用点测试各验证 `outcome: result_unknown` 且 code getter 抛错时仍恰一 warn、stdout 零新增，最终 `RESULT_UNKNOWN` 包装的 cause 严格等于原对象，未改抛 getter Error。该 outcome 使原 unknown 分支合法短路，不读取 code；原修复前新增日志选级会先读取 code 并失败。另各验证 `MODULE_ABORTED` 仍恰一 debug、原 cancelled 文本及 onAbort 恰一次。
- 实测 `env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/B-phase1-catch-followup.spec.ts` **11/11**；该文件定向 strict noEmit（ES2022/NodeNext/strict/skipLibCheck/esModuleInterop）exit0；tracked source scoped diff-check exit0。专属测试和 B.md 为 untracked，另以 `git diff --no-index --check /dev/null <file>` 检查，均无空白诊断，exit1仅表示存在文件差异。只重跑受本次选级修复影响的专属文件，不复跑旧全套。全项目日志仍待 D/协调有限复核。
- 已按 embedded 原 `tsconfig.json`（继承原 strict/declaration/NodeNext、rootDir=src）编译当前源码到独立临时包，实际保留产物目录 `/tmp/pilotdeck-b-memory-package.7kEtgc`（macOS canonical `/private/tmp/pilotdeck-b-memory-package.7kEtgc`）。含原样复制的 `package.json`、`lib/index.js`/`index.d.ts`、`lib/service.js`/`service.d.ts`、heartbeat/dream/extractor 全部 JS 与声明。未运行会删除共享 lib 的 npm build，未改生产 package.json/main/types/exports，未写共享 lib/dist。

可复用构建命令（所有命令在指定 worktree 根目录执行，`memory_package_dir` 为每次独立输出）：

```sh
memory_package_dir=$(mktemp -d /tmp/pilotdeck-b-memory-package.XXXXXX)
env -u NODE_OPTIONS pnpm exec tsc -p src/context/memory/edgeclaw-memory-core/tsconfig.json --outDir "$memory_package_dir/lib" --noEmit false --noEmitOnError true
cp src/context/memory/edgeclaw-memory-core/package.json "$memory_package_dir/package.json"
```

- 本次编译 exit0。随产物提供 `/tmp/pilotdeck-b-memory-package.7kEtgc/verify-package.mjs`，复验命令 `env -u NODE_OPTIONS node /tmp/pilotdeck-b-memory-package.7kEtgc/verify-package.mjs` exit0。该脚本用标准 ESM `import { EdgeClawMemoryService } from "edgeclaw-memory-core"`，经原 exports 实际解析 `/private/tmp/pilotdeck-b-memory-package.7kEtgc/lib/index.js`，没有 tsx/source-loader。编译后真实临时 service scheduled heartbeat 原 execution 对象、callback=1、fetch=0、pending=0；d.ts 中 flush/dream/runDueScheduledMaintenance 的 scope 与 JS 逐层转发均已实查。
- 保留失败：首次 inline 验证用 `/tmp/...` 字面值比较 Node 解析得到的 `/private/tmp/...`，断言失败，尚未调用 service；正式脚本以 realpath 比较同一入口后通过。未修改构建源码或生产入口来绕过此路径别名。
- E 可直接消费上述临时包产物做正常 exports 组合验收；本次只证明独立编译与编译后 service heartbeat，原 E source-loader 测试仍是源码组合证据，不能自动计为已重新验证编译包的 controller/native admission/generation 全链。共享旧 lib 仍未更新，未证明生产发包、远端 provider 或部署；P0-18/阶段1/原 blocked goal 不据此 complete。继续仅阶段1范围，不提交、推送、部署或跨 writer 改动。

### P0-17 attempt 指纹与校准 usage 修复交付（2026-10-20）

- 来源：协调确认 `modelCalibrationPolicy.afterModel` 将 assembled 总 usage 配给最后 executedRequest，跨 attempt 指纹变化时污染输入校准。唯一 writer B，本轮实际写 `src/agent/loop/plugins/builtin/modelCalibrationPolicy.ts`、`src/agent/loop/model/streamModelResponse.ts`、B 专属 `tests/agent/loop/B-phase1-model-calibration.spec.ts` 及本记录。
- C 原 `ModelMessageAssemblerState.usageByAttempt: Map<string, CanonicalUsage>` 已是公开只读消费出口，B 直接读取并复制已有 bucket，不改 C assembler/helper、不新建 usage assembler/账。B 仅关联最后 request_started 的原 attemptId/指纹；证明不足则不校准，汇总 usage/结算不动。单次旧流仅在唯一 request_started 且 usage 无关联歧义时保持原校准，取消不校准。
- 已新增 B 本地 `ModelResponseOutcome.calibrationUsage?`，只承载原 assembler 对应 bucket 的复制；最后 request_started 的 attemptId 唯一、usage mode/id 完整且都能关联到已开始的 attempt 才消费该 bucket。重复同 ID 的 start、未知 ID、usage 先于 start、混用无关联 usage 或旧多 request 均显式省略。旧单 request/无 mode/id 的 usage 保留原校准兼容。policy 仍要求原 provider/model/fingerprint 全部一致，改读 calibrationUsage，不再读取 assembled 汇总。原 stream catch 日志、error/unknown 处理、assembled usage 与 AgentLoop 的 merge/settle 调用完全保留。
- B 专属测试 **6/6**：两 attempt 不同 fingerprint，完整 input 总量 1000/total 1019 保留，但匹配末次 fingerprint 的校准仅 input 100/total 110；legacy 两 attempt 总量保留但零校准；legacy/scoped 单 attempt 合法校准各一项；stream 正常返回但 signal 已取消时完整 usage 保留且零校准；六种身份不明/变换情况零校准（含重复 ID 后再出现新 ID）。测试实际穿过 B stream → C 原 assembler → B policy，不从新账推导 usage。
- 命令 `env -u NODE_OPTIONS node --import tsx --test tests/agent/loop/B-phase1-model-calibration.spec.ts` **6/6**；`env -u NODE_OPTIONS node --import tsx --test --test-name-pattern='calibrat|same-route' tests/agent/loop/context-cap.spec.ts` 现有受影响集 **3/3**。专属文件定向 strict ES2022/NodeNext noEmit exit0；两生产文件 diff-check exit0；新增测试/本记录 no-index --check 无空白诊断（exit1表示文件差异）。未重复无关全套。
- 保留失败：首轮行为6/6，但strict夹具存在3个implicit-any与PreparedModelInvocation不存在invocationId字段；补明确参数类型、移除错误fixture字段后strict exit0及行为复验6/6，未改生产协议迁就夹具。无需申请C新签名，未写C/helper/公共Port；不将此局部修复当P0-17或阶段1通过，goal保持原blocked、不提交推送部署、不写shared dist/lib。

### Loop 原拒绝回调日志补齐（2026-10-20）

- 来源为协调对原 Loop 日志清单定点 AST/人工复核确认的唯一非 helper 候选：`src/agent/loop/tools/toolExecution.ts` 的 executeAll Promise 第二回调。本轮唯一 writer B，仅改此生产文件、B 专属 `tests/agent/loop/B-phase1-tool-rejection-log.spec.ts` 及本记录。
- 拒绝处理点新增 `logLoopCatch("agent-loop:tool-execution-rejected", err, ...)`，使用真实 input sessionId/turnId/runId；原 abortSignal 已取消时 debug，否则 warn。选级在本地保护 try 内，不读取异常 getter，选级 getter 失败退 warn；helper 仍规范字段/stderr/固定 fallback。随后仍只执行原 `error = err`，不修改 truthy-error 判断、results、onCompleted、提前 return、finally 等待及 terminal/unknown 原错重抛规则。
- 新专项 **5/5**：普通/取消拒绝分别恰一次 warn/debug、三身份一致、stdout 零新增、原 Error 对象严格保留；提前关闭后普通/unknown 两种迟到拒绝均在原 execution 完成前保持 return pending，释放后分别保留原正常关闭/原 unknown Error，不调用 onCompleted，恰一次本地日志；hostile abortSignal getter 不新增替换原 Error 的路径。
- 命令 `env -u NODE_OPTIONS node --import tsx --test tests/agent/loop/B-phase1-tool-rejection-log.spec.ts` **5 pass/0 fail/cancel/skip**；专项定向 strict ES2022/NodeNext noEmit exit0；生产 scoped diff-check exit0，新增测试/本记录 no-index --check 无空白诊断，exit1只表示文件差异。不重跑校准或全套。
- 首轮专项4/5：普通提前关闭夹具把全部 stderr 写入误作目标诊断数，500ms事件泵等待内出现另一条输出，目标发生前的零计数断言失败。改为仅捕获该 operation 的结构化诊断，保留 gate前0/gate后1和原Error/drain/关闭语义断言后5/5，未改生产语义迁就夹具。未据此认证全项目日志/阶段1，未跨writer、提交推送部署或写shared产物，原goal状态不改。

### A strict consumer 能力依赖交付（2026-10-20，优先窄接口）

- 已落准确签名 `RuntimeObservation.hasDeliveryConsumer(): boolean`，实现仅 `return typeof this.sink?.deliver === "function"`。无emit、无试投递、无新sink/队列；不把true称持久化或durable。原record/deliver/child/remote语义保持。A可用此方法作发送前能力门禁，不能以`typeof observation.deliver`代替原sink能力。
- 新专属 `tests/agent/runtime/B-phase1-delivery-consumer.spec.ts` **1/1**：无sink/emit-only均false，含deliver为true；child/remote继续使用同一sink能力，所有查询emit/deliver/flush计数严格0。
- `env -u NODE_OPTIONS node --import tsx --test tests/agent/runtime/B-phase1-delivery-consumer.spec.ts` exit0；该文件定向 strict ES2022/NodeNext noEmit exit0。通过B.md交协调转A，无跨聊消息、无A文件改动；原阶段目标不动。

### B 全量 catch 清单有界交付（2026-10-20）

- 人工判读已实际落盘 `docs/plan/phase-1/B-catch-inventory.md`，可复现AST/HTML脚本 `B-catch-inventory.mjs`，逐handler源码/等级/有效字段/语义附录 `B-catch-handlers.generated.md` 与结构化 `B-catch-inventory.json`。五根B归属225文件、234 handler、154零handler文件（包含P0-11新增私有hostLifecycleBinding.ts）；所有非直接helper条目均有明确底层防递归或业务continuation说明。完整manifest包含A/E/C准确文件及零handler；hostModelInvokerPort按最新逐prepared裁决更正E，不按llm前缀归C。
- 本轮补齐日志前置/遗漏并去除安全日志后重复raw Error输出，具体路径/分支及D§419映射在人工主文。新增日志专项5/5与embedded strict exit0；没有重复此前green suites。根定向strict首次因共享C RouterRuntime.ts:706等当时语法错误exit2，失败保留，不跨写；此处不宣称根strict通过。此前临时编译包是旧日志源码，不能当本轮当前包验收。
- 只认证B静态清单与本轮定向行为，不认证全项目日志、阶段1、真实provider、Linux或部署完成。保持原blocked目标、不创建/恢复/完成目标；下一项P0-11本地hook，其后P0-07按三时点canonical/Transcript定位，不拿Gateway事件推断缺result。

### 最新真实 goal 核实（2026-10-20）

- 按最新派工实际调用 get_goal，返回原 objective：`Advance P0-18 memory integration in the specified worktree: trace EdgeClawMemoryProvider through embedded extraction/heartbeat to actual model calls, wire only existing B-owned execution/stream/drain/settle contracts where valid, and document precise minimal parent-execution/CLI signatures for any blocked background path.`，真实status=`blocked`，tokensUsed=1997978、timeUsedSeconds=9804，无预算。
- 不是null，故未create_goal；旧目标未实质完成，不complete腾位。现有工具只能update complete/blocked/paused，不能恢复或替换未完成blocked目标；没有调用非法恢复或伪造工具错误。若需将工具objective切换为本次完整B范围，须用户在应用恢复/调整原goal。现有授权的P0-05–07/11/15/17/18与日志具体工作继续，文档登记不冒充active工具goal。阶段2–5仍暂停。

### P0-11 本地可信 lifecycle execution 修复（2026-10-20）

- 唯一B生产修改：`plugins/builtin/hostAdapters.ts`、私有依赖 `hostLifecycleBinding.ts`、`LoopPluginRuntime.ts`，以及 `AgentLoop.ts` 原 afterInvocation 调用点。后者去除该stage临时拼装input/回填runId，继续使用本次原input，避免用合成runId代替真实parent且满足同runtime同turn绑定。LifecycleDispatcher仍读原execution；未写E公共schema/API v2 snapshot或Hook payload协议。
- 内置handler由私有WeakMap标记确切closure与stage；runtime仅对该closure绑定一次性view→原input调用环境。调用即消费，finally释放；另一handler、旧view重用、错误stage、跨runtime owner均拒绝。Loop runtime initialize保存原input/session/turn/execution引用，dispatch拒绝跨turn/session或替换execution绑定。同名外部plugin没有标记，不能取得原execution；snapshot继续剔除host/execution。`StopFailure`同样走可信绑定。
- 新 `tests/agent/loop/B-phase1-local-hook-binding.spec.ts` **6/6**：两iteration五stage及StopFailure保持真实run/operation/idempotency/signal；取消后later handler零次；snapshot无execution/host；同名external不可调用builtin；wrong-stage/replay/其他handler/其他runtime拒绝；独立runtime交错隔离；实际本地AgentLoop完成afterInvocation/Stop为success且所有hook同一原parent。没有重复旧TCP green。
- 首轮5/5行为但strict有payload可选访问；其后加入actual AgentLoop用例并修正fixture event类型，最新行为6/6，专属定向strict ES2022/NodeNext noEmit exit0。日志专项strict首轮因C Router语法被阻断，后复查才发现本测试agentModel缺id，已补fixture；日志与hook两专项合并定向strict最终exit0，不修改跨owner源码迁就测试。日志helper调整后的最终行为复验仍5/5，保留首轮失败记录，不据此声明全仓strict通过。

### P0-07 Duplicate 原事实定位与 E 依赖交接（2026-10-20）

- D旧Linux原Transcript已被finally删除，当前只有原 `original-life.tap`/`gateway-cancellation.json`。不能从Gateway缺tool_result事件推断原持久结果。旧Unpaired和新Duplicate分别保留，不等同、不改fixture command ID、不放宽ContextStore检查。
- 新B最小本地TCP source组合复现 `tests/agent/loop/B-phase1-cancel-recovery-facts.spec.ts`，复用实际sidecar server/default factory/client、A JsonlTranscriptWriter/SessionEventStore/replay、实际createAgentSession与B ContextStore。工具为本地fixture，counter=1后cancel，原host executeAll返回一次真实取消error；没有Linux/nsjail或真实provider声明。产物 `B-artifacts/cancel-recovery-facts/facts.json` 保留取消前后Context结构、取消后host canonical、JSONL关闭/冷replay、新RECOVER sidecar input与最终JSONL；原临时目录也保留。
- 最早可靠缺失事实：LONG JSONL seq10为唯一assistant_message(command)，seq11为tool_call(command)；原host工具已完成一次，但后续没有raw tool_result或tool_result_message，seq12即agent_loop_operation_terminal aborted、seq13 step_completed、seq14 turn_result。B ContextStore只成功apply过该call一次；cold replay恰一call、零result，无hydrate重复call。host session取消fallback的内存snapshot仅原user input，而cold replay恢复原已存assistant call，这个差异首轮被错误deepEqual假设触发，失败完整facts保留为 `first-failed-facts.json`，后续改为分别核对原持久事实，不删call或降低产品断言。
- 更早失败边准确落在E `agentLoopSidecarServer.callModule`：controller abort使pending `capability.execute_batch`以SidecarAbortError提前reject；随后B按既有tool-error/终结尝试两次`turn.persist_message`，都在该函数入口 `abortSignal.throwIfAborted()`直接拒绝，未送host（本fixture原reason为string）。原host工具结果已返回，但取消时transport先释放原调用等待，未交回B配对/投影。`readFinalTerminal`随后将无result的cancelled terminal映射host abortedResult，原input消息不含已存call/result。E须沿原在途call drain与收尾持久化owner解决，不能让B造success/error结果或绕过signal重做工具。
- RECOVER sidecar input为user LONG、原唯一pending command、user RECOVER；模型新产生同ID command后，`persistLoopMessage`保存前的`store.validate`拒绝Duplicate，RECOVER工具执行0、总counter仍1。新fixture ID碰撞是下游触发条件，第一缺口早于碰撞：原调用结果/收尾未能过已取消transport。ContextStore的拒绝正确，不修改B配对检查。A原Transcript生产文件只读，无写入。
- 专项最终 **1/1**，定向strict ES2022/NodeNext noEmit exit0。这是“稳定复现并定位当前缺陷”的证据，不是产品问题修复PASS或D真实Linux验收。准确需求经B.md交协调转E/D；B未跨写E transport或A持久实现。待E修复后重新验证三时点结构及原counter，之后D原Linux复验，原P0-07保持未验收。

### 本轮收尾核对（2026-10-20）

- 最新日志专项进程已结束，5 pass/0 fail/cancel/skip。A consumer能力1/1、本地hook6/6、取消恢复诊断1/1及各自定向strict结果见上文；没有重复旧green suites。取消恢复诊断的PASS只表示缺陷可复现且事实断言成立。
- 结构化清单实读复核：总枚举286文件，B 225文件/234 handler/154零handler；新增私有binding为零handler，不改变handler总数。库存脚本`node --check` exit0；本轮相关tracked生产源scoped `git diff --check` exit0；10个新增source/test/清单文档逐文件`git diff --no-index --check /dev/null`无空白诊断（exit1只表示新增文件差异）。
- 当前branch仍`standalone_alpha1_clean_1009`，HEAD仍`44440c9fd23eacc73d0826e662f746bd28da5aa1`；保留全部其他writer dirty work。未提交、推送、部署或写shared dist/lib/lock。交接以本文件为准；P0-07待E transport修复与D Linux复验，B全范围、阶段1、P0-18原blocked goal均未宣称完成，阶段2–5继续暂停。

### P0-17 默认逐prepared允许集合接线（2026-10-20）

- 按本轮README裁决，仅改B原`src/agent/loop/model/AgentLoopRequestPreparation.ts`：constructor局部依赖由`Pick<ModelInvokerPort, "prepare">`扩为`Pick<ModelInvokerPort, "prepare" | "preparedUsageModes">`；每次调用原prepare前读取原port的readonly声明，非空才传独立数组`usageModes: [...usageModes]`，缺声明/空集合省略该参数。没有固定选snapshot/delta、project配置或registry；prepared返回值、原capability浅复制、requestRouted/物化与stream链不变。
- E default-factory当前`createSidecarCapabilityComposition`把同connectionGeneration交集作为port.preparedUsageModes，且再次过滤该次usageModes；E dispatcher继续限制原generation交集。B只消费已交声明，不从provider名称、旧usageMode或观察事件推断能力。实际route/provider/generation/lease及最终prepared.usageMode仍由C原adapter验证，允许producer继续返回legacy，不强迫选模式。
- 新`tests/agent/loop/B-phase1-default-usage-modes.spec.ts`沿实际AgentLoop→原request preparation→accounting wrapper→E createHostModelInvokerPort→本地module client fixture→原stream验证：snapshot、delta、缺声明、空集合四项；同loop连续两次prepare读取变化后的声明而不改原数组；bridge有能力但producer返回legacy一项。最终 **6 pass/0 fail/cancel/skip**，每次prepare/stream各一次，真实prepared mode及最终usage input7/output2均检查。没有新增握手状态机或改写E测试。
- 命令`env -u NODE_OPTIONS node --import tsx --test tests/agent/loop/B-phase1-default-usage-modes.spec.ts`最终6/6；专属文件定向strict ES2022/NodeNext noEmit exit0。初轮strict exit0但行为0/5，原因是测试错误假设stream_next重复发送usageMode、undefined数组引用不等断言、legacy usage误写成snapshot；修正夹具为读取原prepared mode并按原legacy累加构造事件后6/6。生产补丁没有为夹具失败增加协议字段或改变usage算法，原失败保留于本记录。
- 准确交协调转E的增量验证需求：在E-owned `tests/agent/modules/E-phase1-prepared-usage-mode.spec.ts`或其专属新增测试，使用原`src/cli/pilotdeck-agent-loop-default-factory.ts`的实际默认factory/AgentLoop，不在替代loop中手工`host.prepare({ usageModes: ... })`；新peer同generation交集非空时验证默认prepare传该交集并返回受支持prepared mode，旧peer缺声明时默认prepare无新允许集合、producer/stream保持legacy，必要时增加单mode子集。沿原TCP握手和原prepared绑定，不复制状态机。B本轮6项是默认调用边和host consumer的本地fixture证据，不冒称已执行真实TCP默认工厂/远端provider组合。

### 日志库存hostModelBudgetPort归属纠正（2026-10-20）

- 只读核对C.md:34/210/418原P0-15整文件登记、C当前inventory explicit、README最新裁决及历史README:167/E.md:1012冲突。协调已确认整文件writer为C；旧E传输补丁记录不转移当前writer。B未修改`src/agent/modules/budget/hostModelBudgetPort.ts`或C库存。
- 仅纠正B脚本owner函数、人工排除表并重新生成JSON/handler附录，将该准确文件E→C；总枚举286、B225文件/234 handler/154零handler不变。该文件仍在非B完整manifest内，不凭排除认证C动态日志覆盖。P0-17、本组或阶段1不因此整体通过；原blocked goal与阶段2–5暂停状态不变，无提交/推送/部署/shared产物更新。

### P20 本地自然工具auxiliary可信父execution绑定（2026-10-20）

- 按README本轮裁决与E.md:1471–1498已交共享签名，仅B写`src/agent/tools/ToolContextBuilder.ts`及新增`tests/agent/loop/B-phase1-tool-auxiliary-scope.spec.ts`。沿原build位置调用私有bindAuxiliaryModel：有forExecution时只用原input.turn.sessionId/turnId和input.execution.identity.runId/operationId，四字段须为非空字符串，均原样传递，不trim改身份、不取观测runId、不造child invocation或查最新turn。该本地入口没有第二个remote execution来源；parent四字段直接取同一可信host input，不能由工具payload覆盖。
- 同parent保留原idempotencyKey/operationDeadline/abortSignal/workspaceId/storageConfigVersion、host.invocationLogSink和host.observation.correlation（signal/sink/correlation引用保持）。使用E公共ModelExecutionContext/forExecution合同，没有新增projectPath等公共字段或把函数放wire。builder construction零绑定；build取得host-local辅助能力，不调用模型stream；child/实际owner bind与drain/settle/query/consumer仍归C/A原实现。
- native缺execution/identity或任一父四字段空值，返回明确拒绝的stream，forExecution/forTurn/原stream均零调用；不使不需要auxiliary的工具构造整体失败。forExecution自身拒绝时保留原Error对象且不fallback。无forExecution的显式external继续原forTurn(sessionId/turnId/projectPath)或原stream回退，未要求legacy提供新scope。
- 新专项最终 **5 pass/0 fail/cancel/skip**：实际ToolContextBuilder构造两个session context后反序执行原`createWebFetchTool().execute`，仅HTTP内容和模型stream使用本地fixture，结果各归原session且父四字段/全部host引用一致；六种缺scope/无效身份零bind/send/legacy；原取消signal及Error reason保留；绑定失败原错且零降级；无execution的external forTurn/direct stream各实际web_fetch一次。未使用model override绕过context.model，不改工具生产文件或E公共类型，不认证远端provider。
- 命令`env -u NODE_OPTIONS node --import tsx --test tests/agent/loop/B-phase1-tool-auxiliary-scope.spec.ts`最终5/5；专属文件strict ES2022/NodeNext noEmit exit0；ToolContextBuilder scoped diff-check exit0。首轮行为4/4但strict夹具误用sink.record（原合同为stage/append），仅修fixture并新增绑定失败断言后5/5、strict exit0，不改变生产合同迁就测试。不重跑旧green suites。
- 本轮无新增catch，ToolContextBuilder仍为零handler文件，库存handler计数无需变化。E sidecar已交3/3与本次本地5/5分别记录；P20 A/C真实owner/原attempt/冷账及取消释放gate联合验证仍待原owner交付，不能将本地fixture当整账通过。原blocked goal、阶段1未验收及阶段2–5暂停状态不变；无commit/push/deploy/shared dist/lib/lock更新。

### 阶段1原子条件增量收口（2026-10-20，取代旧等待项）

本轮首尾实际get_goal均为原P0-18 objective、status=`blocked`、tokensUsed=1997978、timeUsedSeconds=9804、无预算，updatedAt=1792463324。未create/update/伪造resume或complete。原工具objective不代表本轮已授权完整B范围的实时任务状态；仅继续阶段1，不启动2–5。指定worktree、branch `standalone_alpha1_clean_1009`、HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`现场一致。未读memory、无subagent/跨聊消息、commit/push/deploy或共享lib/dist/lock写入。

本轮唯一生产增量：B-owned `src/agent/loop/plugins/LoopPluginRuntime.ts` 的迟到压缩revision复查，以及embedded `src/context/memory/edgeclaw-memory-core/src/core/storage/sqlite.ts` 的成功关闭幂等。其他改动为B专属测试、B库存/产物与本文件，不写A/C/D/E生产/测试或协调README。

#### 本轮实现与实测

- 压缩：原plugin snapshot取得候选基线revision，`compact`/`compactResult`保存前复查；若生成期间Context已追加，原dispatch日志后stop，save0、保留新消息。仅同handler真正完成的Context写入且写前基线仍匹配时推进基线，event/status不刷新它；无Context旧caller兼容。仍用原commitContextCompaction reservation/save→apply/receipt恢复，不新建仲裁器或公共字段。新增`B-phase1-compaction-revision.spec.ts`四项覆盖policy/external×不变/变化，policy在候选返回后先yield普通事件再compact，防事件洗掉旧revision。
- Hook：`B-phase1-local-hook-binding.spec.ts`新增三条自然路径，实际AgentLoop→host.lifecycle→LifecycleRuntime→HookRuntime同名callback；工具续轮两次四stage+Stop各自然触发，模型error→StopFailure一次且无Stop，第二轮BeforeRequest回调后cancel使后续external handler与第二次send均0。全部dispatch保持原parent/signal，实际callback序列与自然dispatch逐项一致；未手工dispatch这些自然stage。该文件旧6项不重复累计，本轮只运行新增3项。
- 取消恢复：原`B-phase1-cancel-recovery-facts.spec.ts`改成修复后断言，原`command` ID不变。LONG原工具副作用1后cancel、原结果返回1且持久tool_result_message1；live与cold各一call/一result，比较完整role/content的JSON持久值，不误把live module metadata当cold保证。RECOVER再产生同ID新call，原Context允许已配对后复用，第二次工具成功一次、最终RECOVERED_ONCE；总effect2、model3、冷两call/两result，取消工具没有重执行。新产物`B-artifacts/cancel-recovery-fixed-facts/facts.json`；旧缺陷`cancel-recovery-facts/facts.json`及旧first-failed完整保留。此门禁是本地真实TCP/source/default factory/native JSONL，非Linux或真实provider。
- Memory：`MemoryRepository.close()`只在db.close成功后设置closed，后续close直接返回；首次失败仍抛原错，原stage cleanup日志分支保留。新增`tests/context/B-phase1-memory-stage-close.spec.ts`1/1，显式stage.close→dispose两次、临时三路径删除、sqlite-stage-close/ERR_INVALID_STATE诊断0；原scheduled heartbeat/dream和dream unknown两条受影响测试2/2，scope/原错/零direct-fetch保持。embedded strict noEmit0。新隔离编译包`/tmp/pilotdeck-b-memory-stage-package.KWRbPJ`含原package.json及JS/d.ts，compile0；原E loader经正常exports解析`/private/tmp/pilotdeck-b-memory-stage-package.KWRbPJ/lib/index.js`，仅运行native service scheduled heartbeat/dream一项1/1，真实controller/原generation/native冷settlement均过，无stage-close错误。未覆盖共享旧lib，也不将此1项冒称重跑E全9项。

命令均显式指定本worktree，Node v22.23.3、env -u NODE_OPTIONS：新增revision+受影响`phase1-compaction`+`phase1-context-commits`顺序20/20；最后收紧revision更新条件后revision4/4与自然Hook3/3合跑7/7，另原routed-compaction materialization1/1。四个B Loop增量测试联合strict ES2022/NodeNext/noEmit0；Memory新测试与取消事实strict0。没有重复校准、Steer、usage、E/D既有green全套。

失败保留：取消修后首轮因live metadata/undefined与cold JSON投影整体deepEqual失败，产物另存`cancel-recovery-fixed-facts/first-failed-facts.json`，后按模型内容比较且保留各一pair/原结果断言才通过。revision首轮policy夹具返回旧summary而非owner反馈的带metadata消息，revision误期望1实际2；改用原feedback后通过。新增event后揭示首个实现错误刷新基线，实测proceed≠stop，再修为仅匹配基线的真实Context效果推进；四项最终通过。strict初轮夹具缺compactMetadata，补原协议必需字段后0。均未放宽生产配对或改command ID。

#### 当前逐原子条件结论

以下对应`phase-0-work-items.md`的57–83、112–120、148–185行；引用既有结果不等于本轮重跑，不累计重叠用例。历史166–176、199及后续“等待C服务/A-E背景owner/P20整账/E取消修复/D Linux”描述由本表取代，原文保留为历史。

| 原子条件 | 当前实现/证据 | 剩余准确边界 |
| --- | --- | --- |
| 05 同item save→apply→ack | TurnSteerDelivery保存canonical/receipt，project成功才ack；HostSteerCommit只确认原saved；Loop committedSteer先Context apply/sync再onApplied。原Steer9项、bridge合16/16已交 | 本地流程已交，不从run terminal推item已应用 |
| 05 cancel/project失败/redelivery、零重复保存 | 原projection/ack分步重试、unknown保留；close等待在途与同item reconciliation；actual Loop save期间cancel仍apply/ack一次、stream0 | live原receipt恢复已交；cold claimed/applied item逐条恢复没有对应native owner查询证据，见下方交接 |
| 05 first-input/followup occupancy | A `tests/agent/turn/A-phase1-input.spec.ts:75`实际Loop首次prepare与原accepted_input/runtimeCommit同候选，query期间外部mutation不改变它；:148 save拒绝/unknown零首次Loop。A41/41与Handle maintenance/FIFO既有证据已交 | 首次模型调用是fixture；不等于cold Steer item恢复，且不把admitted写成applied |
| 06 manual/auto同revision及迟到summary | 原commitContextCompaction竞争reservation save0、原receipt projection-only恢复；本轮新增生成基线复查4项；旧cancel合作/不合作3/3及本次受影响20/20 | manual controller在Loop外，unknown仍有新确认缺陷，不能关闭P0-06 |
| 06 receipt恢复/unknown不伪失败 | B原confirmed receipt只恢复Context、不重存；auto/durable原unknown对象保留且无failed/completed | A ManualCompactionController精确两反例见下一节，B未代改 |
| 07 同toolCallId保存/投影一次、orphan/duplicate显式 | 原phase1-tool-results五项及context13项；partial JSONL raw suffix恢复不重工具；saved apply失败复用原receipt、不把成功补成error；late unknown原样上抛 | 本轮受影响context项已重验；既有原配对规则未改 |
| 07 cancel/drain/late不二次终结 | E `E-phase1-cancel-tool-drain.spec.ts`3/3已交：在途tool/result-save双gate、lost reply/persist refusal unknown；本轮B修后1/1，原result先于terminal。D原Linux LIFE同case两个原ID已PASS，native-summary含counter1/RECOVERED_ONCE/B_UNAFFECTED | 旧“等待E修复及D Linux”撤销；各证据范围分别保留，不重算D全套或认证所有网络切点 |
| 11 generation/create/reentry/serial/bus | 原B phase1-plugin-lifecycle已覆盖一次初始化/late create释放/旧runtime拒写/非重入/取消；E FIFO/async drain/shared bus与全event真TCP27项已交 | 本地1000ms外部plugin cleanup仍只表有界等待，不认证任意外部资源已释放 |
| 11 natural Loop/Hook scope与once | 原可信私有binding6项+本轮自然真实callback3项；E真实TCP原dispatch丢回复复用结果，同名不同scope各真实发生两次 | 不新建未批准durable Hook schema；自然ToolRuntime事件parent信封缺口交D/E核定，见下方 |
| 15 prepared绑定/每层signal-deadline/默认物化/取消零新增attempt | B request prep原snapshot/capability三项、M06取消和deadline门禁；C route/prepared/lease及E真实dispatcher/materialize已交。本轮routed materialize1/1；B默认allowlist6项与E实际默认AgentLoop TCP新peer/旧peer/delta3项已交 | 不再等待默认装配；C producer/旧generation拒绝归原owner，未声明模式保持legacy，不认证冻结旧peer或远端provider |
| 17 对应attempt校准/来源/取消聚合 | B calibrationUsage只取原assembler唯一对应bucket，专属6/6；取消usage不重聚、未报字段保持unknown。C逐attempt/source/settle及A/E原native M13→turn/summary/Web→cold已交 | 不再等待单attempt出口、completeness或默认mode签名；迁移独占发布由C/A原证据，B不代认证全部统计backend |
| 18 summary/judge/title/suggestion | B full/emergency透传原execution；C summary adapter12项、A/E summary冷账/CLI、judge原owner、title/suggestion39项及cleanup各已交；title失败仍建议性、不重写主result | 不再笼统称summary或title旁路未接。manual未知终态缺陷独立阻断06，不能用summary调用账通过掩盖 |
| 18 P20自然工具辅助 | B本地ToolContextBuilder/web_fetch5/5、E可信sidecar3/3、A原owner36项/C iterator10项已交；E默认CLI/stdio自然工具1/1包含main/aux/main、原attempt/consumer/M13/native冷账和取消body gate | 旧P20等待撤销；E取消body与A/C三gate分别记，未冒称一个用例全覆盖或真实provider |
| 18 turn/child/background Memory | B builder取消/timeout真实drain、scope零旁路；A cell/独立native admission与E正常exports9/9已交。新包native heartbeat/dream1/1补验当前close修复 | 不再等待背景admission/正常exports；shared lib未发布、legacy standalone direct-fetch/custom provider不认证统一。capture仍建议性，不造第二账/重试 |

#### 精确跨owner交接，不跨写

1. **A：P0-06 manual unknown原错误与终态。** 新`tests/agent/loop/B-phase1-manual-unknown-facts.spec.ts`诊断最终2/2，不是合同验收PASS。summary provider抛原CommitResultUnknownError后，durable wrapper正确保留pending，但`ManualCompactionController.ts:136–148`仍尝试completeTurn(error)，原domain拒`turn_has_pending_compaction`，调用者收到新`summary:result` CommitResultUnknownError，原receipt/对象被替换；原compaction_started1、failed/completed/turn_result均0。replacement反例让原InMemory recordCompactionReplacement真实保存后抛原unknown，`:175–178`再failDeferred，外层catch随后写error turn_result；control_boundary1、compaction_failed1、确定error terminal1，错误地同时声称已替换且失败。A须沿现有unknown判定优先原对象上抛，两层均不failDeferred/completeTurn，不新增schema/重存/retry；另覆盖同时cancel仍保留原unknown。B fixture归B，A可只读复验；修复交付后B将诊断改目标断言。首轮错误假设summary也能落error terminal，真实domain拒绝已保留，不掩盖这一区别。
2. **A/E：P0-05 cold item证据。** 当前B TurnSteerDelivery/HostSteerCommit缓存为本次对象，SteerMailbox.start清空旧turn集合；A AgentTurnInbox.restore是普通输入接纳/started，不是Steer applied确认。E本轮process-owner恢复查询证明run/operation，未证明原itemId的claim→保存→applied。请原owner明确现有native `inbox_mutation`、原committed message/receipt如何判同item confirmed/unapplied/unknown，提供一个JSONL reopen后同item无重存/无第二效果的原入口；证明不足保持unknown且不自动重投。不要求新持久schema/公共query，更不以runs.get代替；B只消费准确交付，不把全部E transport已交重新列待办。
3. **D/E：P0-11自然工具事件scope。** `src/tool/execution/ToolRuntime.ts:500–535`自然PreToolUse/PostToolUse/Failure/Permission事件仅传base session/turn、signal/env，未传现有`LifecycleDispatchInput.execution`；`src/tool/protocol/types.ts:270`原context也没有此可信字段。E全event TCP矩阵由custom runner主动dispatch，不能覆盖此自然调用边。请D核对实际scheduler自然触发，再由准确公共writer判断是否需将现有可选HookExecutionIdentity从可信host tool构造点本地转发，缺省旧caller仍兼容、payload不取身份、不造request/message/child。B ToolContextBuilder的model.forExecution不是Hook信封，不能以P20绑定通过替代；未自行改D协议/实现或新增全域持久once要求。

#### 日志库存与退出

本轮重新生成B-catch-inventory.json和handler附录：总290文件，B225文件/234 handler/154零handler。新增A/E文件留在准确owner manifest，hostModelBudgetPort归C、hostModelInvokerPort归E不变。人工主文新增ToolContextBuilder、request prep、私有binding、revision及Memory.close逐项语义；无新catch，原20日志底层保护+1业务continuation仍逐条解释。脚本node --check0，生产两文件scoped diff-check0；新增测试/清单按no-index空白检查，不把exit1差异当空白错误。

当前可由B独立修复的本轮两条已落盘并定向验证；P0-06 A未知终态、05冷item及11自然工具scope边界准确交接，未将诊断2/2冒充修复。所有exec退出后收尾；B全范围/阶段1仍未最终验收，原blocked goal不动。

### 2026-10-20 P0-06目标复验、P0-11本地自然工具Hook及P0-05冷消费接入边

本节取代上一节三条交接的当前状态，保留旧诊断和失败历史。仍仅阶段1；指定worktree/branch/HEAD现场不变。本轮实际get_goal仍原P0-18 objective、blocked、tokensUsed1997978/timeUsedSeconds9804/updatedAt1792463324，未create/update/伪造resume。未读memory、无subagent/跨聊消息、提交推送部署、shared lib/dist/lock改动。

#### P0-06 B原反例改为目标断言：4/4

- 已只读消费A `ManualCompactionController`两层guard和A.md1395后交付，B不代写A生产。旧诊断源码在修改前保存为`B-artifacts/manual-unknown-before-fix/diagnostic.spec.ts.txt`，旧2/2是缺陷诊断，不能累计作修复验收。
- B原`B-phase1-manual-unknown-facts.spec.ts`现在summary/replacement×cancelled=false/true四项：调用者收到同原CommitResultUnknownError对象，receipt引用和完整内容不变；原failDeferredCompaction/completeTurn调用计数均0，compaction_failed/completed/turn_result均0，started1。replacement真实InMemory原保存1、control_boundary1，readCompactSnapshot完整保留原summary及compactReplacement/compactSnapshotId；summary保存0。取消竞争不覆盖unknown，零新receipt/重存/补偿terminal。
- 实际`env -u NODE_OPTIONS node --import tsx --test tests/agent/loop/B-phase1-manual-unknown-facts.spec.ts tests/agent/loop/B-phase1-natural-tool-hook-scope.spec.ts`合6/6，manual独立四项均pass。A native4/4为原owner交付，不冒称本轮B重跑。原06 manual unknown这条B反例门禁已消除；不据此关闭整个P0-06/阶段1。

#### P0-11 本地ToolContextBuilder自然Hook：2/2，受影响auxiliary5/5

- 本轮唯一生产增量为B `src/agent/tools/ToolContextBuilder.ts:40–54`：原input.turn.sessionId/turnId与input.execution.identity.runId/operationId非空时，沿既有copyHookExecutionIdentity白名单冻结复制，保留原idempotencyKey；原abortSignal仍同引用。缺scope省略execution兼容legacy，不trim修改原身份，不从工具payload、观测或messageId分组字段造request/message/child身份。既有白名单校验错误直接上抛。
- D已交`PilotDeckToolRuntimeContext.execution?: HookExecutionIdentity`及ToolRuntime→LifecycleDispatchInput转发；E已接sidecar可信scope。本轮只消费现有签名，不写D/E生产/测试。新增B `B-phase1-natural-tool-hook-scope.spec.ts`实际ToolContextBuilder→ConcurrentToolScheduler→ToolRuntime→LifecycleRuntime→HookRuntime callback：两session构建后反序执行，每组成功/原工具失败/权限拒绝三种，五类自然事件每session9 dispatch，callback序列逐条一致；父白名单/原signal、冻结独立副本及payload伪造隔离均检查。第二项覆盖构建后原identity变化不污染快照、四种缺scope实际执行兼容、坏idempotencyKey由原白名单拒绝。
- 上述合跑中的自然Hook2/2通过；受影响原`B-phase1-tool-auxiliary-scope.spec.ts`另跑5/5，原auxiliary绑定/取消/legacy行为保持。首轮strict暴露新测试从重载test函数推TestContext失败及event数组类型问题，改显式TestContext/const事件；第二轮仅before局部推导TS7022，显式number后联合strict0。生产逻辑未为测试改变合同。不是辅助模型调用测试替代自然Hook，也不认证真实provider或跨进程durable once。

#### P0-05 冷receipt消费最小可执行证据：6/6，生产恢复装配仍缺

已只读消费A.md1395及`tests/agent/session/A-phase1-cold-steer-evidence.spec.ts`，并按协调锁定语义验证现有B consumer。新增`B-phase1-cold-steer-consumption.spec.ts`使用实际JsonlTranscriptWriter/SessionEventStore/原recorder/mailbox/delivery/commitTranscript，关闭重开后按原`${turnId}:steer:${itemId}`和完整session/turn/expectedEntries/input/payload/refs恢复同原receipt；只对已查得完整entry的case调用commitTranscript，save callback0，不用persist_steer探测。

| 冷时点 | 本轮实际断言与处置 |
| --- | --- |
| insert→cancel / discard | 原mutation准确、saved query空、Context无投影，不重投、不声称applied |
| claim无saved | 原claim存在，空query不证明未执行；保持unknown，不调用save/requeue/业务效果 |
| saved但未live apply | 原receipt全等、原bytes不变；conversation因turn未结束跳过该message。测试仅通过B既有Context consumer恢复当前投影一次 |
| live apply/ack后但未terminal | 与上一行同样insert/claim/message持久事实，无单独applied/ack记录；只恢复当前Context投影，不确认旧进程applied |
| live applied且原turn正常completed | 原conversation已有message及entryId/position。ContextStore按原entry映射重建，核对同entry及完整候选后跳过apply；revision0，无重复投影 |

前两种saved未完成case构造原conversation/current Context后，沿`rememberContextCommit(input, originalReceipt, undefined, [originalMessage], [originalMessage])`→`appendLoopContext(input, currentMessages, [originalMessage], actor)`，仅恢复当前Context，receiptId/operationId链接原事实、revision1；第二次reconcile按当前Context原operation+receipt链接跳过。completed case先核`${contextId}:entry:${entryId}:0`及完整message，不用文本相等推同item，revision0。所有case原save次数不增、live project计数不增、无ack/onSteerApplied/remote persist调用、JSONL bytes完全不变。该分支选择和装配仅存在B测试harness，不能写成生产自动恢复已落。

**生产准确缺失入口交协调锁writer：**

1. A `AgentSession.projectedDurableState():392`→`projectedMessages():377`，在run调用`:270–271`只交conversation.messages/messageEntries；A `TurnRunner.runExecution`在`:415`新建TurnSteerDelivery、`:484`open，并在`:493`转交messageEntries。未完成turn的saved durable message被conversation排除，且此调用链没有交原turn/item的validated冷receipt/候选集合。A宿主恢复装配持有原transcript/entries/session及oldTurn/item，须先从原持久事实确定cancel/discard/claim/saved并完整恢复descriptor；不能拿新turn或run query替换旧scope。
2. B `AgentLoop`在`:458–459`创建并bind ContextStore。`loopContext.recoverCommittedProjection(input):63`只读当前进程failedProjections WeakMap，冷input必报No committed projection to recover，本轮六项均验证。不能直接把它当冷入口。B既有`rememberContextCommit:48`+`appendLoopContext:20`可消费已验证原receipt，先核当前Context原entry映射或原mutation链接，再仅对缺失候选恢复一次；但初始化目前没有收到上条宿主事实，故尚无生产调用方能执行该冷分支。
3. 最小待锁合同是**host-local恢复装配到原Context初始化**的原sessionId/oldTurnId/itemId、原canonicalMessage、完整validated原CommitReceipt/entry refs，以及当前conversation.messages/messageEntries；需明确恢复到哪个当前Context、在首次模型send前何时执行、取消/失败如何原样保留。由协调锁A恢复装配/B Context消费的准确writer后再落现有合同，当前不新增公共字段/query/持久schema或第二账。若当前Context映射不完整或同entry候选冲突，不能凭同文本跳过或盲目追加，仍保留unknown/明确失败。
4. E已确认HOST_TURN只有persist/drain等，无item只读query；`agentLoopSidecarClient:339`新建HostSteerCommit只持当前实例缓存，`persist_steer`先persist再读Map，不可用于冷查询。此缺口优先在本地恢复装配解决，未要求E新建query；confirmation-only不证明原saved/applied。无论当前投影恢复成功与否，原进程apply/ack历史仍无法由现有JSONL证明，永不补造旧ack。

命令`env -u NODE_OPTIONS node --import tsx --test tests/agent/session/B-phase1-cold-steer-consumption.spec.ts`最终6 pass/0fail/cancel/skip/todo。最初三项中saved/applied错误期望未结束turn可见，实测1pass/2fail；只读原projection确认其completedTurnIds门禁后，改为分别验证原saved receipt和当前Context恢复，并增cancel/discard/真实completed映射分支。未改A projection或补terminal伪造原apply。

三新/改单测入口联合strict ES2022/NodeNext/noEmit exit0；库存重生成总290/B225文件/234handler/154零handler，无新catch，人工主文补本地Hook语义。原blocked目标和阶段2–5暂停不变。当前06原反例/11本地scope已交，05给出可执行consumer及准确生产装配缺口；不将harness或全部本地17项通过冒称阶段1验收。

### 2026-10-20 P0-05待锁定的最小B消费签名与初始化位置

按协调最新分工，A承担宿主恢复装配方案（原entries验证旧scope、合法当前Context范围、首次send前时机及sidecar承载）；E独占AgentLoopInput公共字段；B独占Context消费。本节为**待合同锁定的B内部签名建议**，未新增生产接口、公共字段或接线，不预先改变A/E合同。

```ts
type VerifiedSteerProjection = Readonly<{
  sessionId: string;
  sourceTurnId: string;
  itemId: string;
  message: CanonicalMessage;
  receipt: CommitReceipt;
}>;

function reconcileSavedSteerProjection(
  input: AgentLoopInput,
  saved: VerifiedSteerProjection,
): { projection: "present" | "restored" };
```

每次仅一个原P0-05 item；参数不是未完成turn历史批量，也不接受任意messages replacement。`Verified`表示A先完成原native entries+完整descriptor验证，非任意payload自称可信。`receipt.entries`已含entryId/sequence/recordKind，当前Context及原messageEntries从同一bound input取得，不另造一组可漂移Context。函数不接writer、save、model、tool、ack或remote persist能力；返回值只描述当前Context投影，不含旧applied/ack确认。

B消费的必要校验/保守范围待A合同确认：

- source session与当前session严格相同；原sourceTurnId/itemId、`${sourceTurnId}:steer:${itemId}`、queueItemId及完整canonical候选须互相一致。receipt必须是原owner确认的entries（完整单message entry），未知、confirmation-only、空refs、冲突均不进入恢复。原receiptId/operationId/refs保持，绝不改成input.turn.turnId的新operation。
- 首先核对当前Context已含同原entryId/position及完整候选；或本次Context已有同operationId+receiptId对应mutation和精确候选，则返回present、不apply。只见相同文本或映射不完整不能推已含。entry冲突/重复或已压缩移除等范围须A给出合法策略，未交前拒绝推断，不能再追加旧message。
- 缺失时，只有A明确授权该item进入**这个当前Context及确定位置**才恢复。现有6/6证明的是同原turn、无其他消息的append分支；它不能证明跨turn或已有新accepted_input时append位置正确。默认只接sourceTurnId等于当前turnId；若A方案确需跨turn，A/E合同必须显式给出合法目标和插入位置/来源映射，届时再按原Context replace/source mapping实现，不能凭session一致或改receipt scope放行。该扩展尚未获锁定，不先加字段。
- restored沿现有rememberContextCommit/appendLoopContext或A锁定位置需要的原Context操作，仅链接原receipt并恢复当前投影；重复调用先核当前Context事实。cancel/discard/claim无saved不构造本参数，不调用此consumer，更不重投。普通未完成turn消息、模型response/tool effects全部不在本函数范围。

**精确初始化调用位置：** B `AgentLoop.runObserved`先将原input经过timeline/commit ledger包装得到`orderedInput`，再调用`createRunContext(orderedInput, ...)`；后者当前`:458–459`new ContextStore并bind。建议在runObserved现有初始化`try`内、`await run.plugins.initialize(orderedInput, run.executionRunId)`之前，逐条调用上述consumer；必须用同一个orderedInput，不能传包装前input导致WeakMap读不到Context。这样Context已绑定、state.messages getter读恢复后的Context，且早于plugin初始化、request preparation及首次模型send；恢复失败进入现有finally/dispose路径。不在createRunContext的new/bind后直接抛到外层try之前，也不延迟到beforeRequest plugin或首次send之后。若A决定宿主在run前即完成message投影，则B只核当前entry映射返回present，具体采用哪条装配路线由A准确合同决定。

sidecar传递这些事实的具体AgentLoopInput字段/codec由E锁定，B不自行写其公共协议；本地Context消费不得通过HostSteerCommit.persist或persist_steer查询。A方案返回后由协调锁writer实施。现有cold6/6不重跑，本轮仅只读核对上述调用链并更新本文件。最新ToolContextBuilder已在人工清单`:78/80`覆盖绑定白名单、缺scope兼容和原错误透传，生成manifest`:793`列B/0handler；无需循环重生或无变化审计。原blocked目标/阶段1未整体验收及阶段2–5暂停保持。

### 2026-10-20 消费A seed方案后的B合同收窄（待协调锁定）

A最新交付选择host在新accepted_input之前预组装conversation seed：仅补完整verified的原Steer单item，按原entry.sequence安排位置，保留messageEntries原entryId/position；compact已覆盖的旧item不注入，缺失/重复映射和候选冲突不猜，claim无saved不requeue。A先做独立分类/seed规划，未跨写或生产接线。此选择**取代上一节B跨turnappend/replace及返回restored的备选**；既有cold6/6的同turn恢复harness仅为历史consumer可行性证据，不作为本方案的生产实现。

据此建议B内部最小签名收窄为（尚未创建函数或公共字段）：

```ts
function verifySeededSteerProjection(
  input: AgentLoopInput,
  saved: VerifiedSteerProjection,
): { projection: "present" };
```

沿用上一节原sessionId/sourceTurnId/itemId/message/receipt五项。sourceTurnId明确是旧保存scope，input.turn.turnId是当前执行scope，允许二者不同但绝不互相替换；原operation仍必须等于`${sourceTurnId}:steer:${itemId}`。A以原entries验证合法seed范围，B不扫描未完成turn补历史，不自行排序或插入，不接受任意旧消息作为Steer。

B在已bound Context内核对原receipt的唯一entryId/position与当前messageEntries映射，以及该位置完整canonical候选；原session/item/recordKind/receipt scope一致才返回present。缺失、重复、异值均明确拒绝，绝不降为append/replace或persist探测。compact覆盖而不注入的项应由A分类保留并不传给present consumer；若仍传入，B不能以旧候选重新填回Context。只见同文本不构成present。

校验成功后的“原receipt链接”使用**既有RuntimeObservation记录接口**表达当前Context已含该原entry/候选与原receipt的关联，可包含当前contextId/revision、原receipt以及source session/turn/item。该记录只报告已由原事实和当前Context完成的校验，不参与判定、恢复、去重或旧ack；不写第二账，不通过ContextStore.apply制造mutation receipt，不将原旧operation改成新turn身份。具体record名称/携带字段待协调与现有trace合同统一，当前不新增owner接口。

初始化位置仍为`AgentLoop.runObserved`现有初始化try内、plugins.initialize之前，同一orderedInput已由createRunContext创建并bind ContextStore；仅核present，不改Context revision/messages，不写JSONL、不调用onSteerApplied/ack，早于首次request/send。A负责seed先于新accepted_input的顺序，E负责公共AgentLoopInput字段和sidecar承载；B只读消费其最终准确合同后由协调锁writer实施。本轮只更新B.md，未改A/E/RuntimeObservation或任何生产文件，未重跑既有6/6及无变化清单。

### 2026-10-20 P0-05协调锁定方向已消费，等待准确readonly类型

协调最新明确锁定上节seed/present方向：A先发布准确readonly最小类型并组装合法seed；E独占AgentLoopInput及sidecar承载；B取得类型后实施初始化核验/原receipt链接和最小验证。B不先发明公共类型或临时字段。当前只读现场的A.md仍到原cold证据节，AgentLoopInput与sidecar当前源码尚无该冷Steer receipt字段，故尚不具备生产接线所需准确合同；这不是要求A重做已交native4/4或B cold6/6。

待类型交付后B最小新增验证限定为：原entry映射+完整候选present且receipt仍旧turn/item；相同文本无原映射/重复或异值/receipt scope冲突明确拒绝且首次模型send0；初始化零Context append/replace、零JSONL保存、零旧applied/ack、零旧turn/业务效果启动。A覆盖compact不复活/原sequence及新accepted_input前顺序，E覆盖实际承载，B不重复其green。最新ToolContextBuilder人工/机械清单已有覆盖，本轮未无变化重审或重跑测试，未改生产。A/E准确类型可消费后继续既定接线，阶段2–5仍不启动。

### 2026-10-20 P0-05最终override输入边界

协调新增定位已实读：E-owned `src/cli/pilotdeck-agent-loop-default-factory.ts`的createSidecarExecution以hasOwn(contextOverride, "messages")选择override，`:219`先buildInitialMessages，`:224`仅无override时readMessageEntries；显式override返回其转换后messages且不带原messageEntries。不能在marshal前seed上核验后就认为最终Context仍有原映射，也不能仅凭override与原seed文本相等补映射。

准确门禁归属：E在buildInitialMessages后的**最终messages/messageEntries**装配时保留有效恢复集合，不能静默丢恢复metadata以逃过B校验；有效集合非空而override使原entry映射不可证明时，在首次模型send前明确拒绝，原unknown/错误分类保留，既不绕过override换回seed，也不按文本猜对应。无有效恢复集合仍按原override兼容路径。B初始化present consumer针对最终bound Context及最终input.turn.messageEntries核验，同样缺映射/重复/完整候选冲突即拒绝，不接受marshal前已验作豁免。最终B/E最小验证应包含“原seed有效、override文本完全相同但无entry映射”仍拒绝/send0，以及无恢复集合override原行为保持；各自按准确owner入口执行，不复跑旧6项。

本轮现场已出现A-owned `src/agent/session/ColdSteerRecovery.ts`：`VerifiedSavedSteer`为Readonly的sessionId/sourceTurnId/itemId/message/receipt，与B建议五项一致；`planColdSteerSeed`输出messages/messageEntries/savedSteer/facts。该源码新出现事实取代上一节“类型尚无源码”的时点记录，但当前E AgentLoopTurnInput尚无对应承载字段，A尚未发布最终合同/验证交付，B不把在写文件视作全链路已接。本轮只读A新文件和E factory边，不改A/E、不先加临时公共字段；生产present接线仍待准确承载交付后直接实施，不循环审计清单或重跑旧green。

### 2026-10-20 P0-05 B生产present门禁已落，供A/E直接消费

已消费E正式公共`AgentLoopSavedSteer`及`turn.savedSteer?: readonly AgentLoopSavedSteer[]`，不再等待类型。B唯一生产增量为`src/agent/runtime/context/loopContext.ts:22`导出`verifySeededSteerProjections(input: AgentLoopInput): void`，及`src/agent/loop/AgentLoop.ts:152`在现有初始化try内、plugins.initialize之前调用，同一orderedInput已new/bind ContextStore。E最终buildInitialMessages/messageEntries进入该门禁；undefined/[]直接兼容。

非空集合先整体检查，再统一发布原receipt关联：same session、非空原sourceTurn/item、原`${sourceTurnId}:steer:${itemId}`、user canonical/queueItemId、transcript owner、entries确认、唯一原receipt/entry、恰一entry/合法sequence/原recordKind；最终messageEntries中该entry唯一且position0，当前Context messageId确为同contextId/entryId/position，并与**完整saved canonical含timeline**严格相等。B不剥timeline；A只在insert与saved user候选比较时剥顶层block.timeline，原saved descriptor/输入仍归A完整验证。旧sourceTurn与新input.turn.turnId可不同，receipt不改写。不通过则INVALID_SAVED_STEER_INPUT；unknown receipt仍抛原receipt的CommitResultUnknownError，绝不降级confirmation-only。

全部通过后仅用既有RuntimeObservation.record发布`kind=commit,name=context.saved-steer-linked`，data含原receipt/sessionId/sourceTurnId/itemId及当前contextId/revision/projection=present；当前correlation仍是新turn，sourceTurn单独保留。该记录不作为判定/去重账，不调用ContextStore.apply/rememberContextCommit/append/replace，不写JSONL，不恢复旧turn、工具或ack。集合后项冲突时前项也不发linked记录。AgentLoop原run catch已有本层日志，新增INVALID_SAVED_STEER_INPUT原样上抛分支在取消分类前，避免同时cancel把身份冲突转换成aborted；unknown沿原优先分支保留。

新增B唯一测试`tests/agent/loop/B-phase1-seeded-steer-validation.spec.ts`，实际AgentLoop+ContextStore+RuntimeObservation，端口model为本地fixture：**5/5，exit0，0fail/cancel/skip/todo**。覆盖旧turn timeline候选在新turn首次request前关联原receipt且只出现一次；重复present核验Context snapshot引用不变/receipts空；九种缺映射（含文本完全相同）、异值/丢timeline/重复集合/旧scope变新scope/foreign session/confirmation-only/recordKind错误均prepare0/send0/persist0/ack0且无linked；取消竞争unknown及invalid保持原分类；undefined/[]无映射仍send1兼容。正常case只保存本次新assistant，旧Steer零重存/零工具效果/零steer_applied。未跨写E默认stdio测试；E已报告其新5项5/5，本轮不冒称B重跑。

定向strict首轮两错：B loopContext:50 TS7022和A ColdSteerRecovery:89 TS2339。B已将positions显式标注`number[]`；修后同一命令收取exit2，**仅剩A `src/agent/session/ColdSteerRecovery.ts(89,96): Property 'message' does not exist on type 'never'`**，B TS7022已消失。不跨写A、不将该联合strict叫通过；准确结果供协调/E收取。命令为`env -u NODE_OPTIONS node node_modules/typescript/bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck tests/agent/loop/B-phase1-seeded-steer-validation.spec.ts`。类型标注不改运行行为，未无变化重跑5项。B两个生产文件scoped diff-check0。A修其owner错误后可沿原联合strict再次收取，不需再跑已绿行为。

新增生产分支后重生成B日志附录：291总文件（A ColdSteerRecovery新增）、B225/234handler/154零handler不变，无新catch，人工主文补原run catch与unknown/invalid取消优先语义。新增B测试no-index空白检查无诊断（exit1仅与空文件有差异），生产/文档scoped diff-check0；所有test/type/generator会话已收取，无共享构建/提交推送部署或阶段2–5。生产present门禁已交，A/E最终装配与联合strict剩余owner错误如实保留，不能宣称完整cold链或阶段1已验收。

### 2026-10-20 A宿主seed接线消费与B定向strict最终通过

A最新正式交付后只读确认：ColdSteerRecovery.VerifiedSavedSteer已alias E公共AgentLoopSavedSteer；AgentSession.submit在调用TurnRunner前以同runtime readRecoveryEntries与原conversation执行planColdSteerSeed，交messages/messageEntries/savedSteer；createAgentSession:207注入storage.events.read，TurnRunner:494原样转发turn.savedSteer。B现有final Context exact candidate核验完整saved canonical含timeline，与A insert比较仅去顶层block.timeline、原saved descriptor不改的合同一致；B无需新增转换或再次等待A。不跨写A/E，不运行其测试。

仅因上次A类型错误这一未解阻断，重收原B专项定向strict命令：`env -u NODE_OPTIONS node node_modules/typescript/bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck tests/agent/loop/B-phase1-seeded-steer-validation.spec.ts`，最终 **exit0，无诊断**。该结果取代上节strict剩余A TS2339的当前状态，旧失败记录保留；B positions已显式number[]，无额外生产修改。新B行为5/5为上次实际执行，本轮未无变化重跑。A分类/host/compact及E默认stdio的报告各归原owner交付，不累计为B一次合跑或阶段1最终验收。

### 2026-10-20 ConcurrentToolScheduler整文件覆盖补入

协调指出D最终file-coverage的1个B位置尚未进B manifest，已落实修正：枚举器加入唯一五根外explicitBFiles `src/tool/scheduler/ConcurrentToolScheduler.ts`并明确owner B，不扩扫D tool根；完整JSON/生成附录均包含该生产文件。实读全文件是0 catch/rejection handler、1个`:54 Promise.allSettled(promises)` finally drain；独立drainSites保留原源码/行/分类，避免把D广义1 handler错误累计为B catch。当前总292文件、B226文件/234catch-rejection handlers/155零handler文件、explicitBDrainSites1，生成及node --check均exit0。

人工主文新增Explicit Scheduler Drain Review：原Promise.all首拒绝对象经finally等待所有同批任务后仍向外传播；没有错误转换/重试或失败后sequential执行，本层无日志等级及关联字段；取消不在scheduler重分类。D ToolRuntime原catch的warn→已知abort debug及session/turn/toolCall/name仅是其真实上游路径，准入catch外失败不冒称被其记录；tool/catchLogging失败固定fd2/末级停止只读确认，不改D。drain本身无日志调用，原错不受日志失败影响；其他并行拒绝被收取而非逐条本层记录，明确保留此动态覆盖限制。按既有纯排空例外登记，没有发现需为此新增业务catch/日志的生产缺口；不拿D仅枚举行代B认证，也不声称逐个失败全覆盖。

本轮只改B枚举器、两个生成产物、人工清单及本文件，不改scheduler/D生产、不重跑旧green。该文件之前未纳入是覆盖清单遗漏，现已补齐；旧291/B225等历史计数保留为时点记录，当前以本节和人工主文最新数字为准。无提交推送部署/shared构建或阶段2–5工作。
