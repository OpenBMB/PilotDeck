# A组 R0缺口修补交付

日期：2026-10-21。执行 [当前用户启动范围](README.md) 与 [S2/S6修补计划](remediation-plan.md)。本组可执行范围已实现并按受影响分批验证；S6冻结旧发行仍外部缺证，不认证M1/阶段3/阶段4整体通过。

## 1. Goal、版本与精确写集

实际 `get_goal` 返回 null，创建本轮无预算有界 goal，createdAt `1792559997`。不复活已完成R0目标；真实最终状态在末节登记。

执行环境沿 [S1冻结基线](S1-baseline.md)：`2412469877d8862fc5ae963590dc50cdb81ba257` archive，`/tmp/pilotdeck-gap-acceptance-20261021-E/source`，Node22.23.3、pnpm10.32.1冻结安装。A未安装依赖，未使用原checkout安装出动态结论，未复制manifest/lock/node_modules/dist/lib。运行版本是该基线加以下明确overlay，并非原commit零修改：

| 路径 | writer/变更 |
| --- | --- |
| `tests/gap-acceptance/A-process-recovery.spec.ts` | A新增；四类真实双业务进程driver、受控peer、IPC屏障与保留工件 |
| `tests/gap-acceptance/A-recovery-worker.ts` | A新增；原native commit/storage、Gateway journal/Registry、Factory/A2A执行与冷恢复 |
| `tests/gap-acceptance/A-caller-logging.spec.ts` | A新增；已定位五caller位置及sink失败断言，共8个不同用例 |
| `src/cli/ProjectSessionFactory.ts` | 原A整文件writer；仅实际跨进程反例所需可选历史binding冷read，7增1删 |
| `docs/plan/gap-acceptance/S-A.md` | A唯一进度/交付文档，不同步执行根 |

A已把前三个测试和Factory按相同相对路径复制S1 source。B/C/D/E在共享source的其他测试overlay不作为本组运行入口；A本组依赖修复只涉及Factory，不依赖其他组本轮生产补丁。E确认Factory原writer仍A，并给出可选binding接口建议；A未修改E的SessionA2AOperation、B RuntimeObservation或其他组文件。

原checkout独立dirty `pnpm-lock.yaml` 保留，无安装/shared dist变更；无live provider、官方远端、提交推送部署、资源购买或F功能。所有子进程均由driver自己创建并回收。

## 2. 恢复证据及具体修复

对应原条款详见 [R0-A原来源表](R0-A.md)：P0-02/03完整与部分收据、P0-08 unknown、P0-23等待与答复、P0-22分层恢复；A2A准确refs/单终态沿阶段4原owner合同。原阶段1已绿进程竞争/残锁/replacement不重复跑。

| 场景 | 实际屏障、PID、断言 | 结论/原始工件 |
| --- | --- | --- |
| 完整业务commit后ack丢失 | native commit先追加一次受控本地effect文件、两entry完整落盘后抛原Error，返回原CommitResultUnknownError/receipt；第一PID74783正常退出0，第二74785以原descriptor核同receipt/2entries，save callback0、effect仍一行、query/reconcile不改bytes，正常退出0 | 本地受控effect/原持久层通过；`A-recovery-TcRQM1/`，process-first.log第1项 |
| 活跃append写中终止 | 第一74786在原Jsonl appendFile边界实际写出半行后IPC `partial-append-durable`，父收到屏障及无换行后才SIGKILL；第二74799实际读出原完整前条及line-invalid诊断，正式history/read admission拒绝，restore因残锁拒绝，原bytes和锁完全不改，退出0 | 拒绝/保留义通过；`A-recovery-b4kxlN/`。受控半写故障，不宣称OS自然torn-write或断电保证，不删锁冒自动接管 |
| 等待答复期间退出 | 第一74800原Gateway journal保存含原wait/owner/scope/generation的request，原GatewayUserDialogBus注册未resolve的Promise，屏障waiting/resumed0后SIGKILL；第二74805经真实LocalGateway Registry列出gateway_restarted/next_turn_context，foreign generation拒绝，答复提交两entry完整native receipt；重复答复同receipt/bytes不改；confirmation durable-context/accepted true，handoff及consumption unavailable，result aborted、模型0，退出0 | 冷上下文恢复通过，旧Promise恢复明确不支持；`A-recovery-CYAkFD/`。第一等待使用原bus/journal受控注册，不冒真实模型自然工具等待 |
| Factory/A2A终态与同context两task | 第一75980真实Registry→Factory→handle.a2a/native/localhost，两send同context不同task/origin，交错query到completed/failed，各consumed一次，第二次query新refs内容更新而already_consumed。第二76015新Registry/Factory按原binding及旧refs乱序冷读准确snapshot，各already_consumed，原bytes不变、终态2、subagent_completed0、usage unavailable。两进程正常退出0；第二只有card GET1，业务HTTP0 | 修后通过；`A-recovery-tnGxBh/`，process-a2a-second.log。受控本地peer，不是官方peer/provider |

工件公共根：`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/A/`。每个`A-recovery-*`保留 `process-evidence.json`（真实PID/屏障/退出）、各mode stdout/stderr、原native日志及commit/a2a refs；双task另有`peer-requests.json`。失败工件`A-recovery-ephxe8/`同样保留，不用新日志替换失败历史。

### 实际跨进程缺陷与Factory窄修

首轮 `process-first.log`：**3pass/1fail，exit1**，A2A第二进程返回 `unknown/content unavailable invalid_source`。源码确认旧refs不携binding，Factory旧recover总用当前runtime binding，而bindingId含随机generationId；同进程换handle复用runtime，旧案因此没有暴露。

E核接口后建议由原A writer增加可选 `binding?: FrozenBinding`。A在Factory `recover`捕获/冻结参数，选择显式历史binding或默认当前binding，要求projectKey/sessionId同当前host，再交原finite→loadA2AObservationFacts完整验证。**不改变execute使用的当前binding，不推导旧task的live资格，不新增HTTP或事实reader。**

同一跨进程案修后定向 **1/1 exit0**，新增准确反例：省略binding仍保原current校验/unknown；foreign project/session同步拒绝；伪entry ref unknown；原refs+binding恢复准确snapshot和already_consumed；旧target尝试live query仍unknown且peer业务HTTP0。该live拒绝可能留下原本地admission事实，不将整轮含显式execute反例称纯零写；此前冷read循环的bytes不变单独断言。原同进程省binding接口回归 **1/1 exit0**，见`legacy-recover-regression.log`。

## 3. 已定位日志空格

原范围来自 [A catch delta](../phase-4/A-catch-delta.json)，只增加caller测试，未改日志生产语义。

| caller位置 | 准确动态断言 |
| --- | --- |
| JsonlSessionPersistence `upgradeFormat` publication/cleanup/tail | 真实legacy文件升级时rename抛同原Error；publication/tail warn，cleanup ENOENT debug、EACCES warn，成功cleanup无多余日志；安全name/code不含私有message，无未知session/turn伪造；源及backup原bytes保留。stderr与writeSync同时抛时三站各一次fallback、不递归、原publication Error仍同对象 |
| LoopPluginStateHistory `readLoopPluginStateHistory` | 真实native成功anchor及已确认snapshot复制后构造invalid state，准确进入原catch；warn绑定原sessionId/entryId，返回plugin_state_invalid，不回退其他state。sink及末级同时失败时调用次数各1、业务unavailable不变 |
| TurnRunner `plugin-state-save` | 真实TurnRunner/native已保存成功turn_result之后，原snapshot save受gate阻塞；gate未放仍未settle，放行抛原保存失败，warn准确session/turn、安全code，incomplete observation；原成功result对象、turn_result1、模型1及snapshot0均保持。sink及末级失败不改成功、不重模型 |

`logging-first.log` 首 **6pass/2fail exit1**，失败为TurnRunner测试仅把observation放外层ALS、未传run options，真实TurnRunner另建observation，测试没收到diagnostic。按正式options传入后仅重跑受影响两案 **2/2 exit0**，`logging-turnrunner-second.log`；没有改生产迁就fixture。其后强化cleanup caller的双sink失败断言，仅该案 **1/1 exit0**，`logging-cleanup-final.log`。8个不同用例分批覆盖，不称最终全8联合重跑。

首恢复strict有测试自身递归ReturnType及terminal字段路径错误，首日志strict有mock参数implicit-any；均按真实类型修正，无生产类型放宽。修后联合递归strict **exit0**（`strict-third.log`），最后cleanup测试断言增量后的最终strict **exit0**（`strict-final.log`，工具chunk088872）。

## 4. 精确命令

cwd：`/tmp/pilotdeck-gap-acceptance-20261021-E/source`；所有实际执行都带此前缀：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH
```

前缀后实际命令及exit由工具收取（日志均在上述A证据根）：

| 命令主体 | 工件/实际exit |
| --- | --- |
| `A_GAP_ARTIFACT_ROOT=/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/A node --import tsx --test --test-timeout=60000 tests/gap-acceptance/A-process-recovery.spec.ts` | process-first.log，exit1，3/4 |
| 同前增加 `--test-name-pattern='Registry Factory A2A'` | process-a2a-second.log，exit0，1/1 |
| `node --import tsx --test --test-timeout=60000 tests/gap-acceptance/A-caller-logging.spec.ts` | logging-first.log，exit1，6/8 |
| 同前增加 `--test-name-pattern='TurnRunner'` | logging-turnrunner-second.log，exit0，2/2 |
| 同前增加 `--test-name-pattern='upgrade publication cleanup'` | logging-cleanup-final.log，exit0，1/1 |
| `node --import tsx --test --test-timeout=60000 --test-name-pattern='same-context two tasks' tests/cli/E-phase4-a2a-task-content.spec.ts` | legacy-recover-regression.log，exit0，1/1 |
| `node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/gap-acceptance/A-process-recovery.spec.ts tests/gap-acceptance/A-recovery-worker.ts tests/gap-acceptance/A-caller-logging.spec.ts` | strict-third.log及最终strict-final.log，均exit0 |

注：第一条的 `A_GAP_ARTIFACT_ROOT=...` 是env参数，完整执行为 `env -u NODE_OPTIONS PATH=... A_GAP_ARTIFACT_ROOT=... node ...`。上述stdout/stderr重定向保留raw；空strict日志的成功以工具exit为据，不以空文件猜成功。Factory scoped `git diff --check` exit0；没有全仓复跑。

## 5. S6与剩余外部边界

S6目前只有当前源码定义的legacy0→1 reader/显式备份升级/未来拒绝，原fixture与来源已在R0-A定位；本轮不重跑旧green或伪造旧发行。还需要真实已发布旧版本、支持窗口/方向及该旧writer生成的Transcript原件。取得后才能将原格式入口接到真实旧包和新旧独立输出，运行只读bytes不改、显式备份升级、失败后新进程reopen及未来拒绝。E负责发行身份，A格式接口已具备，不新建第二迁移器。

后续E已提供发行候选：`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/S6-release-candidates.jsonl`，A本轮实读三行，确认v2026.10.20/17/16分别列有桌面dmg/zip/deb/rpm/exe且非draft/prerelease。获取命令exit0来自E原执行回交，A未重请求。E另回报public npm `@pilotdeck/sdk` E404，v2026.10.17的commit52660d51根包为private pilotdeck0.1.0且无packages/sdk/package.json；这两项为E原owner结果，A未独立复跑。此后状态应为“已有桌面发行候选，但承诺旧SDK/peer、支持窗口/方向和旧业务format未确定”，不能概括成没有历史发行。未安装旧release或生成其Transcript，本地legacy fixture仍不替代实物。

没有这些实物时 **S6外部缺证**，不是本地fixture失败；本轮目标限已授权可执行项，不能以无限等待旧包保持active。跨进程旧Promise复活、自动残锁接管、任意远端exactly-once、OS重启/断电/fsync、Linux/Windows或真实provider均不由本地结果认证。等待只通过原声明的next-turn-context路径，consumption仍unavailable。

## 6. 最终交接

最终strict已实际退出0；新增文档引用/空白检查通过，Factory scoped diff-check0；四个A overlay与已执行S1 source逐文件bytes相同。无仍需回收的测试/typecheck session。E已确认S3不会覆盖Factory overlay；接口原建议来自E，最终只读复签可独立补交，不冒称已收到。B六项Manager日志专项已交A作周边依据，本组不代跑或与恢复数相加。

B随后只读实签S-A、Factory实际diff及A worker A2A反例，并读两份1/1日志尾，有限接受clone/freeze、同scope、原finite/source校验与execute不变；不代签全部四恢复或官方remote。B所问最终strict已实际收口0（见上），无需B新增API或生产改动。

E随后完成Factory窄修只读复签：可选saved binding限定project/session，原finite.consume与原refs验证不变，live execute仍使用current binding，未发现需跨改问题。E不重跑A已绿项，S1 source保留A overlay；该复签取代上文“最终E复签待交”的状态，不升级S3官方互通或S6旧发行结论。用户另授权E维护两个内部日志helper，不改变A本轮写集或已完成goal。

E后续将ACP结果分列为title完成后EOF0及title在途时EOF1（原title错误聚合）；A只读意见保持，未修改TurnRunner取消/清理合同。这是E执行回交，不作为A新增动态通过项。

本轮授权可执行事项完成，S6按真实缺实物外部缺证交接。实际 `update_goal({status:"complete"})` 返回 **complete**，createdAt1792559997、updatedAt1792560583、tokensUsed **110362**、timeUsedSeconds **585**（9分45秒），无tokenBudget。局部完成不替代总体验收。

## 7. 收口后续推：标题取消与真实清理失败

用户继续推进后按README新授权：实际get_goal null，创建新无预算有界goal，createdAt1792563108；未重开上一complete目标。范围为原TurnRunner标题取消和必要接缝，E负责实际CLI/artifact及协调明确归E的GatewayTurnCompletionFence；A不跨写Fence。

初次生产修改为`src/agent/turn/TurnRunner.ts`：每次title的私有controller链接该turn signal，pending catch只在controller已取消、caught error与其reason为同一对象、且不是原native cleanup标记时记debug并不加入sessionTitleErrors；其余继续warn及原错误聚合。dispose自身取消title改用DOMException("session_closed","AbortError")对象reason，使native模型原createAbortError保身份，不改公开Port的字符串reason。仍await原pending.promise后再close transcript/loop，不用reason身份冒充drain完成。最终增加下述原A-owned AgentSession一行修复。

最后收紧：即使AggregateError本身恰为同一signal.reason，也不豁免。新增aggregate-reason为第6个不同用例，受影响纯expected与aggregate-reason **2/2 exit0**（title-aggregate-final.log），其他已绿不重跑；不是最终全6合跑。此最终TurnRunner已同步E，CLI验证使用此版本。

新增`tests/gap-acceptance/A-title-cancellation.spec.ts`：原reason纯取消、同名异对象、普通失败、取消叠cleanup AggregateError、原reason本身带native cleanup标记五项。全部在活跃turn/title先建立屏障，取消后title cleanup gate未释放时dispose仍pending且transcript/loop未close；只纯同对象无cleanup项正常退出，其余原错误身份均保留。原`tests/agent/session/A-phase1-title-drain.spec.ts`仅更新native cleanup成功取消不再期待AggregateError；cleanup失败、非取消、metadata及历史失败仍按原断言。

执行仍为S1冻结source加准确overlay，新增A-title-cancellation与上述TurnRunner/原测试已逐路径同步，不复制依赖或产物。E原ACP overlay保留；早期尝试使用过E Fence overlay，最终已由E撤回，见下文，不能称原commit零修改。

| 实际验证 | 结果/工件（均在原evidence/A根） |
| --- | --- |
| 首新5项fixture | title-before.log，0/5 exit1：fixture先完成turn再abort，正式finally已unlink标题signal，不是五个生产反例 |
| 首修后新旧联合 | title-after.log，原title-drain9通过/新fixture5失败，exit1；修正新fixture为活跃turn gate，不改生产信号解绑语义 |
| 正确gate下修前精确预期取消反例 | title-gated-before.log，0/1 exit1；暂用HEAD TurnRunner运行受影响单案后立即恢复稳定overlay，没有并发覆盖E文件 |
| 正确gate下修后新5项 | title-gated-after.log，5/5 exit0，0skip/cancel；不重跑无变化九绿 |
| 两入口递归strict最终 | title-strict-final.log，实际exit0（chunk7563c8），此前title-strict亦0 |
| scoped diff-check | TurnRunner及原title-drain，exit0 |

命令沿S1 Node22前缀，动态`node --import tsx --test --test-timeout=60000 tests/gap-acceptance/A-title-cancellation.spec.ts tests/agent/session/A-phase1-title-drain.spec.ts`；新fixture修正后仅新入口；修前单案加`--test-name-pattern='release: expected'`。strict沿第4节参数仅这两个入口。原9项是本轮受影响回归，不与新5项冒称一次最终全14重跑。

早期协调曾批准E在Fence原cancel转换`acp_cancel`；随后真实CLI **attempt17仍exit1**，原失败工件`E-acp-17-combined-inflight.json/log`及gateway日志保留。实际title不接Fence.signal，真实链为Router.abort→AgentHandle.abort→AgentSession.abort→state.abortController→TurnRunner。原string经native createAbortError重造DOMException而失去身份，不能按name放宽豁免。

协调核阶段1原writer后批准A修改`src/agent/session/AgentSession.ts`原abort：仅准确`reason === "acp_cancel"`转换DOMException(reason,"AbortError")，其余reason保持原值，公开reason?:string不变，AbortController保首abort对象。E确认本轮Fence改动已撤回；最终A生产写集只有TurnRunner/AgentSession两文件，未修改model/title provider或B RuntimeObservation。

新增第7项真实AgentSession用例：从session.submit进入原TurnRunner，捕获title所接signal，session.abort("acp_cancel")后核DOMException与重复abort首reason身份；真实loop从`input.execution.abortSignal`等取消，事件无turn_failed且turn_completed恰一次；title cleanup gate未放时session.dispose不settle，释放才正常关闭。早期fixture两次误取`input.turn.abortSignal`/`input.abortSignal`，虽1/1但Loop TypeError被原TurnRunner转事件，**不认可为预期路径通过**；strict失败已留`title-session-strict.log`/`title-session-corrected-strict.log`，增加无turn_failed断言后`title-session-event-assertions.log`实际0/1 exit1揭露fixture。改正式execution路径后`title-session-execution-final.log`1/1 exit0，但strict exit2指出execution可选，最终增加明确存在断言而非放宽类型。

最终受影响第7项 **1/1 exit0**，`title-session-final-narrowed.log`（工具chunk5b8498）；两个入口递归strict **exit0**，`title-session-final-strict.log`（chunk76a618）。此前AggregateError收紧后的strict亦exit0（title-strict-aggregate-final.log）。7个不同新用例与原9项是分批验证，不冒称最终一次联合16项。最终4个A执行overlay：AgentSession、TurnRunner、原title-drain、新A-title-cancellation，与S1 source逐文件bytes相同（chunk7ded00）；原3个已跟踪生产/测试scoped diff-check exit0（chunkb87ad5），无测试/typecheck session待收。

E回交真实CLI **attempt22-final-inflight 1/1 exit0**，A读取`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/E-acp-22-final-inflight.log`确认pass1/fail0，并结构化读取`E-acp-official-22-final-inflight.json`：官方SDK2.0.0/protocol1，子CLI pid94888，result.code0/signal null，wire含cancelled1与CAPABILITY_UNAVAILABLE1，stderr不含Session title calls failed。E原owner报告真实write_file经allow后准确内容投影拒绝、title在途取消后EOF0、HTTP10/permissions2；A不重跑E driver。该证据是官方SDK→真实CLI→受控localhost模型，零live provider/无真实编辑器，不能升级为真实provider验收。E的artifact次生未知原cause断言仍由E独立收尾，不影响已通过的native标题链。

用户对此前judge consumer能力检查回复“保持文件范围，交该文件 owner 补接口”，A已转交B原RuntimeObservation owner。B回查指出接口早已交付，A实读确认当前RuntimeObservation.ts:101为只读hasDeliveryConsumer；原AgentSessionRuntimeBundle.ts:215的judge consumer捕获处已用该查询发送前拒绝缺能力状态，phase-1/A.md:1162–1164保有当时接线/专项与回归记录。该旧请求不需新改接口或重复旧green；本轮仅确认，不跨写RuntimeObservation，也不将历史judge测试计入本轮title数。

本次有界目标实际`update_goal({status:"complete"})`返回complete：createdAt1792563108、updatedAt1792563867，tokensUsed **343046**、timeUsedSeconds **758**（12分38秒），无tokenBudget。此为工具原返回计量，本地title退出链完成并已交E/协调；不替代整体M1或E独立artifact收尾。
