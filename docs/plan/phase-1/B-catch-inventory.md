# B Catch Logging Inventory

2026-10-20，限定 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，branch `standalone_alpha1_clean_1009`，历史基线 HEAD `44440c9fd`。本清单读取当前 dirty 源码，其他 writer 仍可能添加文件；行号不是不可变快照。没有提交、推送、部署或共享 dist/lib/lock 更新，原阶段目标 blocked 不变。这里只交付 B 范围静态清单及本轮增量验证，不认证全项目完成。

## Reproduction And Evidence

在上述 worktree 根执行：

```sh
env -u NODE_OPTIONS node docs/plan/phase-1/B-catch-inventory.mjs
```

脚本用 `rg --files` 枚举五个根目录，加五根外准确B整文件例外 `src/tool/scheduler/ConcurrentToolScheduler.ts`；TypeScript AST 遍历每个 catch、`.catch(callback)` 和 `.then(success, rejection)`，包括非内联回调；HTML 用 parse5 定位 inline script，再用同一 AST 遍历。生成 `B-catch-inventory.json` 和 `B-catch-handlers.generated.md`。最新总枚举292文件；B 226 文件、234 handlers（AST catch/Promise.catch 共226，then rejection8），71文件有 handler、155零 handler。另单列scheduler的1个allSettled drain点，不混入catch/rejection数；该文件零catch不等于未经语义审核。P0-11 新增的私有 hostLifecycleBinding.ts 为零 handler 文件；总枚举数会随其他 writer 新增文件变化。

生成附录每条给文件、行号、种类、本层 helper/完整原参数、等级、实际保留关联字段，以及完整 handler body（只压缩空白）。body 保留原 return/rethrow、unknown、补偿、fallback、errors.push、finally/drain 等控制流，不能仅凭 helper 关键字认证路径。人工核对逐条 body 及 helper 实体，尤其分支内 logger、日志前 cleanup/optional callback、同层第二原始输出；本次修复细目见下表。对未直接命中本层 helper 的21条逐个处理如下，无未解释条目。

完整文件 manifest 包含所有零 handler 和 A/C/E 文件。`src/status/agentStatus.ts`、embedded `src/index.ts`、`ui-source/index.html`（含 inline theme script）、`ui-source/trace-i18n.js` 均零 handler。新 session/model helper 也纳入枚举，按准确 writer 排除，未沿用旧文件列表。embedded `lib` 为生成物，原 tsconfig rootDir=src；测试、fixture、依赖和构建输出不在生产清单。五根下除该 HTML 外没有 mjs/cjs/tsx/jsx/py/sh 维护源码。

## Helper Contract

| Helper | 级别与通道 | 实际保留字段/约束 |
|---|---|---|
| `logLoopCatch` | 调用点 debug/info/warn/error；当前 observation logger，缺失时 stderr JSON；失败固定 stderr，末级不递归 | allowlist 仅 sessionId/sessionKey/turnId/runId/operationId/invocationId/unitId/pluginId/stage/path，且值为 string/number/boolean。附录列的是此 allowlist 与实际参数的交集；agentId、scope、action、childSessionId、provider、generation、purpose、toolName、reason、kind 均不保留。错误仅 bounded name/code/thrownType，无 message/stack/业务输入 |
| `logCaughtError`（A-owned，只读消费） | expected=true 为 debug，否则 warn；无注入 logger 时 stderr，失败 writeSync(2) 固定文案 | 仅 sessionId/sessionKey/turnId/runId/operationId/taskId/projectKey/requestId/entryId/sequence。context 中的 path/sourcePath/destinationPath/stage 被丢弃；附录如实列 none retained。错误为规范 name/code/thrownType |
| `logAutoCompactFailure` | warn，经 logLoopCatch | 原 sessionId/turnId 和固定调用 stage；fatal/deadline/unknown 提前重抛也先记录 |
| `LifecycleUnitEvents.warn` | warn，经 logLoopCatch | 原 event sessionId/turnId/runId/unitId/stage/invocationId；path 为固定 observer prefix；同步/异步 observer 失败仍隔离 |
| `reportObservationFailure` / `reportEntitySinkFailure` | stderr 固定 operation、level=warn、thrownType | 无独立 session/run 字段；不格式化任意 Error，lostRecords/reasons 处理保留 |
| `logMemoryCatch` | stderr JSON，默认 warn；safeJsonParse 显式 debug | source/operation/level/规范 error；现有签名不接收 execution，不能把调用链 scope 自动计入日志关联 |
| `logMemoryError` | 显式 debug/warn；注入对应 logger 或 stderr JSON；logger失败固定 stderr | operation/规范 error，无 execution 关联。保留 native scope 原错和 legacy fallback |
| `logUiCatch` | console.warn，失败固定 console.warn，末级不递归 | 固定 operation、规范 error，无 session/run；UI状态提示不代替此调用 |
| `reportSubscriberError` | subscriber warn，然后原业务 onSubscriberError；callback失败另 warn | 当前 bus event 合同仅 type，无可用 execution identity，未从 payload 猜 ID |

动态等级：`transportCatchLogLevel` 在原 signal aborted 或 MODULE_ABORTED 时 debug，其他 warn，getter失败 warn；`rejectionLogLevel` 在原 abortSignal aborted 时 debug，否则 warn，getter失败 warn。`LoopPluginRuntime.observe` 取消为 debug、其他 warn。`ToolResultSpillPort` EEXIST探测 debug、其他 warn；Memory provider/builder 原 signal aborted 为 debug、其他 warn。SOP state ENOENT read-missing debug、其他 read warn，SQLite rename permission fallback warn、其他 rename warn。生成附录保留每个表达式/分支原调用，不能将整 catch 单列为一个固定等级。

## Explicit Bottom-Level Exceptions

| 文件/当前行 | 处理及为何不再递归调用日志 |
|---|---|
| loop/catchLogging.ts:20/22 | logger/serialization/stderr失败先固定 stderr；stderr再次失败已无剩余通道 |
| 同文件:32/33/53 | 读取任意 name/code/fields 失败，丢弃该字段后同次外层继续输出安全记录；不是业务吞错 |
| loop/tools/toolExecution.ts:111；modules/capability/hostToolPort.ts:424 | 仅日志选级失败返回 warn，外层 handler 继续记录原业务错误；不递归记录 getter Error |
| runtime/observation/RuntimeObservation.ts:185；EntityTracking.ts:104 | 已直接向 stderr 输出固定 operation/type；stderr不可用时末级停止 |
| embedded core/skills/llm-extraction.ts:67/68/80/82 | name/code getter失败丢字段继续同次日志；logger失败走固定 stderr，末级不可递归 |
| embedded core/utils/text.ts:96/105/106 | stderr不可用停止；getter失败丢字段，外层继续同次记录 |
| embedded ui-source/app.js:719/720/725/727 | getter失败丢字段；console失败固定 console.warn，再失败无剩余 UI 输出通道 |
| sub/SubagentContinuationManager.ts:716 | `previous.then(operation, operation)` 在前任务成功/失败后执行同一个新业务操作；不是吞掉新操作。紧接 :717 的独立 rejection tail 本地 warn 后返回 undefined，原 operation Promise 仍交调用者 |

以上20条底层日志保护和1条业务 continuation 均已实读；没有将任意业务 observer/callback 空 catch 归入日志末级。

## D Section 419 Mapping And New Omissions

| D候选组/本轮新增 | 当前B处理，原行为保留 |
|---|---|
| Pilot paths/writable/config/settings | marker probe continue/null、watcher/subscriber隔离、配置diagnostics、typed error/wrap/atomic cleanup；本地 debug/warn/error见逐条附录。补 validate typed早退、unexpected writable重抛前日志 |
| SOP definitions/discovery/client/node/state/agent | 补 definitions read、route typed早退、node cleanup前外层日志；锁等待、JSON/default、authority/tool转换、approval projection与原聚合保持 |
| AgentFactoryProvider / AgentRuntimeScope | 补 transaction rejection，外层创建日志前移到lease/cleanup之前；原 delete、rollback、AggregateError、异步dispose保持 |
| LiveEventBus / eventPump | 补 sync/async subscriber本层和错误回调本层；compaction then rejection先warn再返回原 `{ok:false,error}`；兄弟投递/排空/原错保持 |
| Continuation / SessionHost / ProviderRegistry / OneShot | 每条admission/dispose/rollback/inspect/descriptor/resume/transaction/tail/render分支已列；外层create在cleanup前记录；未知/原错误、queue、undefined fallback与聚合保持 |
| HostTurnUnit / TurnSteer / HostSteer | failed/skipped事件或unknown缓存不当日志；新增本地warn后原重抛、close重置、unit failure handler及后续skip保持 |
| agent status / model context / loopContext / ContextStore | stringify/probe debug；append/steer/compact/persist/project/apply warn；receipt、reservation release、unknown、投影恢复与原异常保持 |
| toolExecution / applyToolResult / toolBatch | then rejection及unknown早退均有本层日志；缺失结果fallback、fatal/unknown重抛与原策略提交顺序保持。先前专属5/5不重跑 |
| hostTool / elicitation / hostAgentEvent | 原三处差集及选级helper已交，附录逐条复核；不重复旧green |
| embedded extractor / sqlite / service / UI | extractor各早退先日志、create-note日志前移至debugTrace前；sqlite EPERM/EACCES copy-delete分支补warn；全部UI handler本地warn后保留原状态/回滚；原source级native scope与legacy fallback保持 |
| 新读compactionPolicy/modelErrorRecovery | 原fatal/deadline/unknown早退前补同一次logAutoCompactFailure；helper改用安全logLoopCatch |
| 新读lifecycle/plugin/context诊断helper | lifecycle原始Error输出改安全helper；plugin移除已有安全日志之后的重复raw Error console；context日志失败移除可能再次throw的重复console；observation/entity末级只输出固定operation/type；heartbeat/dream移除重复raw Error logger。不是增加第二logger |

## Ownership Exclusions

逐文件owner见生成manifest。依据优先级：catch-logging.md准确文件例外、README当前P0交接、A.md session ledger/SteerMailbox返回、README TraceStore B转E。排除只表示B不写，不认证该owner日志完成。

- A：src/agent/session/** 除 SteerMailbox；AgentHandle、SubAgentSession、SubagentRuntimeComposition、CommitReceipt、durableContextRuntime、durableModelInvokerPort、AgentRuntimeDependencies、TurnInputProcessor/TurnRunner/InputAdmission/TurnEnvironment、agent/index、transport/sessionOperationLedger。
- E：其余 modules/transport/**；BackgroundSubagentRuntime、TraceStore、modules/protocol、AgentTurnCapabilities、AgentLoopInput、plugins/protocol、CompactionPort、hostLifecycleRuntime、hostModelModule、hostModelInvokerPort。hostModelInvokerPort按README逐prepared准确裁决归E，优先llm目录默认。
- C：剩余 modules/llm/**（含新helper，排除上述A/E准确文件）及 modules/budget/hostModelBudgetPort.ts。后者按C.md:34/210/418原P0-15整文件登记与README本轮库存裁决归C，纠正B此前E标注；只修库存，不修改该生产文件。不修改C模型/Router实现。
- D：src/tool（准确排除B整文件ConcurrentToolScheduler.ts）、sandbox、permission、mcp、lsp、network、interaction、desktop、session-sandbox-rootfs及bundled skills维护源码，均不在B五根；B modules/capability/hostToolPort仍为B准确writer，不因名字含tool改归D。五根内其他permission/capability零handler文件列在B manifest，未跨写D文件。

## Explicit Scheduler Drain Review

`src/tool/scheduler/ConcurrentToolScheduler.ts`整文件归B，不能以D枚举行充当B覆盖。本轮逐体读取：0 catch、0 Promise.catch/then rejection，唯一等价位置为`:54 finally { await Promise.allSettled(promises); }`。此前D把此位置计入其广义handler，B现在机器JSON另存drainSites、附录单列行/源码/分类，完整manifest列B；不伪造为一个有日志的catch。

- 原错：`:53 await Promise.all(promises)`的首个拒绝保持pending throw；finally只等同一promises全部settle，然后仍向调用方抛同原reason，不返回成功、不转error result、不retry或启动sequential阶段。已完成的并行效果保持。其余并行拒绝由allSettled收取，不逐个另造异常/聚合，不能因此宣称每个并行失败均有本层日志。
- 取消/等级：本层不检查abortSignal、不将错误转cancel，没有独立日志等级；因此不是“取消debug/普通warn已在本层”。ToolRuntime自己的执行catch调用原tool.logCatch(warn)，该helper仅原AbortError/ABORT_ERR/network_abort/tool_aborted/permission_cancelled降debug，其余warn；这只是D上游实际路径说明，ToolRuntime准入等catch外拒绝不由它保证。scheduler不凭signal.aborted重标独立业务错。
- 关联字段：scheduler本层无logger调用，实际保留字段为none；原context原样传runtime，不把context中存在session/turn/execution算作已输出关联。D ToolRuntime原execute catch可用sessionId/turnId/toolCallId/toolName，helper白名单接受它们；未传run/operation不能声称自动带出。原reason继续上行到B toolExecution/AgentLoop已有诊断路径，但不以外层日志冒充scheduler本层覆盖。
- 日志失败：此drain点不调用logger，原错误传播不依赖日志通道；无第二错误/fallback日志需要新增。只读tool/catchLogging确认其观察logger或fd2失败走固定fd2、末级停止，不替换调用者原错误。没有更改该D helper，也不据此认证其全部调用。

结论是准确的**finally排空例外**，延续原D.md:235/335已记语义，非新增吞错/fallback处理入口；本轮只补B显式整文件覆盖及人工判读，不为纯排空增加重复日志或catch。无生产修改、旧测试不重跑，不将此例外认证为逐个并行拒绝动态日志通过。

## Verification And Limits

本次增量人工覆盖（不把零handler当漏扫）：`src/agent/tools/ToolContextBuilder.ts` 全文件含新增 `bindAuxiliaryModel` 仍零handler；原 forExecution 同步绑定Error直接透传，缺可信scope返回拒绝stream，既不catch吞错也不降级forTurn。实际web_fetch本地5项和E自然stdio1项已分别交付。`AgentLoopRequestPreparation.ts` 含逐次读取/复制preparedUsageModes仍零handler，prepare原拒绝直接上行。`hostLifecycleBinding.ts` 私有WeakMap绑定零handler，非法stage/replay/owner明确throw。`LoopPluginRuntime` 新revision复查没有新增catch：陈旧compact/compactResult在原plugin-dispatch本层error日志后stop，保存0、原新消息保留；原各catch/then handler仍逐项纳入附录。embedded `MemoryRepository.close` 新成功后closed标志也零新增handler，失败仍沿原stage清理catch记warn，未以幂等吞首个关闭失败。

2026-10-20追加人工复核：ToolContextBuilder本地Hook binding仅原turn和identity非空时调用既有copyHookExecutionIdentity，白名单校验失败直接上抛，无catch/fallback；缺scope省略execution兼容旧调用，未从工具payload或messageId分组字段造身份。自然scheduler→ToolRuntime→LifecycleRuntime→HookRuntime两项覆盖实际callback/权限成功拒绝/工具失败及两session反序，受影响auxiliary5项另验。manual unknown两guard归A，B原反例四项目标断言独立复验；cold receipt仅在B测试装配既有rememberContextCommit/appendLoopContext，未改生产恢复协议。重生成总290/B225/234handler/154零handler，原20底层保护+1业务continuation例外未变化。

P0-05生产接线追加：loopContext.verifySeededSteerProjections核最终entry/完整saved canonical及原receipt scope，仅发已验证关联，不改Context/账/ack，无新增catch；错误沿AgentLoop原run catch本层error日志后上抛。INVALID_SAVED_STEER_INPUT在取消分类前保留，unknown仍原优先分支；非空集合全部验证后才发关联。新B专项5/5；strict修后仅A ColdSteerRecovery:89 TS2339，B positions TS7022已消除。源码变化后原枚举器重生成291文件（新增A helper），B225/234handler/154零handler不变，A新增文件准确列A，不计B日志覆盖。

上述strict阻断当前已消除：A宿主seed最终接线交付后，同一B专项strict重收exit0、无诊断；B无额外生产修改，无变化行为5项不重跑。旧TS2339记录仅保留为执行历史。

新增 `tests/agent/loop/B-phase1-catch-inventory.spec.ts` 5/5：实际ContextStore及五个投影/提交失败保留原错和reservation释放；steer/close与host unit失败原错、后续skip；sync/async subscriber和错误回调隔离、factory transaction移除、event-pump排空；probe/definitions、compaction与observer安全日志；从实际sqlite源码编译原私有rename函数，验证permission copy-delete及非permission原错重抛。未模拟触发全部234条，不把AST或这5项当全量动态证明。没有重跑此前green suites。

命令：`env -u NODE_OPTIONS node --import tsx --test tests/agent/loop/B-phase1-catch-inventory.spec.ts`，最终复验5 pass/0 fail/cancel/skip。embedded `pnpm exec tsc -p src/context/memory/edgeclaw-memory-core/tsconfig.json --noEmit --pretty false` exit0。根定向 strict 首次被同时变化的C `src/router/RouterRuntime.ts:706`等语法错误阻断（try expected及后续parse错误），失败保留，不改C源码；后续修正 B 测试夹具缺失的 agentModel.id 后，日志专项与本地 hook 专项合并定向 strict ES2022/NodeNext noEmit exit0，不代表全仓 strict 通过。

旧 `/tmp/pilotdeck-b-memory-package.7kEtgc` 是此前独立编译交付，本轮embedded日志更新后不再代表当前全部源码；本轮未重建共享lib或宣称新生产包/远端/provider/Linux验收。P0-11本地hook交付及P0-07取消恢复的E依赖见B.md，不关闭阶段1或全项目日志。
