# D 组审核记录

## 当前审查目标与工具状态（2026-10-19）

用户已批准以“完成本组适用协议的逐条符合性审查”替代此前“必须实现全部通过、等待生产修正才能结束”的完成标准。本节优先于下文历史 active/blocked、验收门禁及等待修复的记录；历史问题、失败、原始证据和修后复验条件全部保留，不改写为通过。

新目标是把适用条款映射到实际模块、实体、类、函数和行覆盖，依据当前实现与验证证据分别判断“满足、不满足、证据不足、不适用”，形成可复核矩阵和结论。本组不负责修复实现。所有适用条款和代码覆盖均有明确处置、无未说明漏审且跨组责任对齐后，审查可以完成；审查完成不表示实现符合或验收通过。无法取得的环境证据须登记尝试、限制、结论影响和补证条件，不能替代可完成的代码审查。

保留原分工、指定 worktree、权威协议索引、逐函数/行覆盖、63 单元/126 检查点、X01–X15、UNI-01–08及初始化、取消或断连、主动卸载、替换四场景。`coverage.md` 承载条款来源、实现覆盖、证据、四态判断、差距、跨组双方和复验条件；`issues.md` 关联违反条款；`evidence.md` 区分 stub、真实 provider、传输、隔离和跨重启证据。只写 D 目录，不修改生产代码、测试、公共协议或共享 dist，不新增产品 API，不自动整改。

首先调用 `get_goal` 的实际返回：status=`blocked`，objective 仍为“继续 D 组 M14–M15、sandbox / Session Execution Provider / execution world 与 X06/X07/X12 审核，保持目标 active；仅更新 docs/architecture/runtime-review-20261016/D/，不修改生产代码、测试或公共协议。推进真实 Linux/nsjail/rootfs/delegated cgroup、SDK entities source/export 与 clean build/query、SEP-08 Host active handle drain、X06 native/sidecar 单次授权、X07 execution fact/observation/model-visible result 与 M04/M16 receipt 共同链路、X12 真实 disconnect/restart/replay，并解释现有 8 个 Missing expected rejection；保留所有 open/pending/confirmed 问题，未满足全部适用门禁前不得结束。”当前工具 `update_goal` 只允许修改 status，不能原地改 objective；`create_goal` 不允许替换未完成目标。因此采用本 README 明确登记的更新方式，不为换目标而虚假 complete 旧目标。

当前**审查状态：已完成本组适用条款的符合性审查（2026-10-19）**；当前**实现符合性：不满足，另有证据不足项，未验收通过**。D主责6单元/12检查点、独立SEP/world、SEP-01–10、UNI-01–08、X01–X15及四生命周期场景均有条款、代码覆盖、证据、四态及适用限制；其他57单元/114检查点明确保留原组责任，不作D全局通过声明。跨组双方、已有共享问题和修后共验条件已登记，不代表修复完成或取得新的联合签认。

交付入口：[条款与代码矩阵](coverage.md)、[问题条款关联](issues.md)、[证据分层与限制](evidence.md)、[历史实现验收条件](completion-gates.md)。代码阅读补齐了nsjail helper/egress/native ports及工具交接，纠正旧表两个不存在的Node前缀文件名；独立业务工具的文件状态consumer/失效、全环境验收等缺口均以证据不足及明确owner处置，未冒称已读或通过。相关E组既有E-01/E-04/E-13/14/15/18/20/21/25仅作交接引用，不新开重复问题。

10-19定向判定复核：SEP-05/06、D-ENT-LOAD已确认的SDK目标实现缺失改判**不满足**，仍明确并非现行公开API；ME:157–174完整manifest/等价记录及创建前校验缺失亦判**不满足**，局部validator不代替完整要求。审查分工移交不再写成条款不适用；N/A仅用于明确事务启用前提未触发的运行条款。同步更正issues与生命周期初始化/替换结论，不新增测试、探针或问题ID，审查完成及实现未通过结论不变。

本轮仅修改本D目录的5份Markdown文档，未改生产、测试、公共协议、共享dist或raw artifacts，未提交、部署或派生子agent。文档专项校验覆盖编号完整性、文件链接、保留证据路径、源码路径/行上限及表格结构；本轮未重跑实现测试、build或远端验收，历史运行结果不称作新结果。

工具中的**旧 goal 实际仍 blocked**。其objective要求实现全部门禁通过，现有接口不能原地替换或恢复；本次通过本README登记用户授权的新目标及完成结果，未虚假complete旧目标。工具状态、本轮审查完成、实现未通过三者分别记录。下方历史active/未完成措辞仅指当时旧目标，不覆盖本节。

## 范围与基线

- 工作目录：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`
- 基线提交：`44440c9fd23eacc73d0826e662f746bd28da5aa1`
- 分支：`standalone_alpha1_clean_1009`
- 本组范围：M14 工具执行及其 sandbox 依赖、M15 权限/交互在工具边界上的交接、独立 Session Execution Provider / execution world、X06/X07/X12 工具侧。
- 只读生产代码和测试；本组仅写本目录审核文档；未运行 reset/clean、未提交、未部署。

基线读取时工作区已有大量既有改动，包含 `src/sandbox/*`、`src/tool/execution-world/*`、`src/tool/execution/*`、`src/tool/scheduler/*`、agent/gateway/runtime 共享文件及多项测试和架构文档。该范围保留，不能把既有变更归因于本轮审核。

## 历史实现验收结论与过程（保留）

SEP-08新增replacement关闭故障对照：旧provider A的dispose返回rejected Promise时，Host仍调用新provider B.dispose并等待其子进程退出，再AggregateError；A同步throw时，map在调用B之前中断，B进程在Host失败后仍能写文件，重复host.dispose只返回缓存失败。reader37118独立核对，B已显式清理，无存活进程。见 `artifacts/host-replacement-dispose-failure/fresh-process-query.json`。同步throw为注入的provider边界故障，超出Promise-return正常合同；不声称实际nsjail会这样失败，也不另建重复缺陷ID，归入SEP-08关闭/异常隔离证据。

原八项逐模式证据见 [original-eight-matrix.md](original-eight-matrix.md)。新增D观察器保留原assert.rejects及后续断言，逐案捕获八次原失败；每案实际Host error turn1，后续原“无终态”断言尚未执行。独立reader36284核对原fixture未改、前三案execute0/其余1及accepted三案的ledger调用。仅为stub/内存transcript观测，逐项关联已有真实ledger/TCP/进程效果证据，不关闭任何失败。

完整门禁最新复核见 [completion-gates.md](completion-gates.md)：当前源码、远端原始归档及实际进程证据按七项门禁逐一关联。本次重新运行原八项仍0/8；远端只读重取仍62 PASS/2 FAIL/3 NOT_RUN/1 N/A。缺失SDK实现、Host drain、共同结果链路及unknown传播需要生产修正，真实Linux/model验收还需执行环境；D-only诊断不能替代这些关闭条件。goal保持active，所有既有问题保留。

最新session world权限矩阵：完整Gateway/独立stdio/产品builtin五案经正式lease注入实际native session world，decide各1、builtin/fs写入1/0/1/0/0，只写session workspace，project目标均无文件；handle先于provider释放。四个非取消案fact/message/下一模型raw一致、receipt/M16应用各1；abort仍双结果19/20、无应用且replay失败。reader24649独立核对，子进程均exit0/ESRCH。见 `artifacts/session-world-permission-five-modes/fresh-process-query.json`。provider为D审计实现，不是生产nsjail；native AgentLoop部署仍明确不支持，X06部分证据增强但全部缺口保留。

最新真实unknown恢复对照：M17公开runner从builtin sidecar SIGKILL原JSONL重建生产ledger，新TCP子进程握手后两案均recover=result_unknown/SIDECAR_INSTANCE_RESTARTED，execute/model/tool0，抛无code普通Error。默认分支不调用ledger.reconcile；显式只委托生产ledger的回调返回undefined，未注入completed。原成功工具结果收据可查询，但唯一operation terminal仍unknown，文件/历史不变。reader23121确认，进程全部退出。见 `artifacts/direct-builtin-unknown-{default,ledger-query}/fresh-process-query.json`；补充原八项recovered unknown解释，X07/X12及其他缺口不关闭。

最新M17直接恢复证据：公开sidecar runner使用真实post-write Host崩溃历史的生产ledger，连接独立TCP sidecar21883，仅发送hello/capabilities；新request/binding下recover仍incomplete，runner21873抛无code普通Error，execute/model/tool均0，原历史/23字节文件不变。reader22148核对原assistant收据及两进程退出。它绕过Gateway run去重，直接证明M17阻止incomplete重执行，但没有AGENT_LOOP_RESULT_UNKNOWN类型或旧效果协调；补充原八项recovered incomplete解释，不关闭失败。见 `artifacts/direct-crash-operation-retry/fresh-process-query.json`；全部既有缺口保留。

最新原runId重试证据：真实Host崩溃案的精确原请求经新Gateway20293重试，仅重放5条已有事件，最后tool_call_started，流无terminal/error；runGet/runReattach显示interrupted，session ledger仍incomplete。修改同runId请求返回conflict。模型factory预建1但实际请求0，session创建/sidecar/授权/ToolRuntime均0；原JSONL、registry、23字节文件不变，reader20350确认。该原生Gateway去重路径防止本次重新执行，未进入M17同operation协调，不能据此关闭X12。首轮错误把factory当请求而启动失败，独立目录保留。见 `artifacts/host-crash-original-run-retry-observed/fresh-process-query.json`，全部既有FAIL/SDK/SEP/X缺口保留。

最新原地Host恢复证据：独立Gateway18018/stdio18033复用崩溃案原projectRoot、pilotHome及同一session workspace，新turn completed/success，独立reader18278核对原19条记录前缀不变、文件仍23字节。实际模型请求收到旧用户输入，却没有旧tool call/result；本次ToolRuntime/execute_batch/授权/provider写入均0，旧operation仍incomplete且无turn结果，旧assistant收据仍可查。该案证明同目录新turn可启动，不证明旧操作已恢复或一般最多一次；使用确定性无工具模型。见 `artifacts/host-crash-same-root-recovery/fresh-process-query.json`。SDK/SEP、远端FAIL及X06/X07/X12等既有缺口保持。

最新X07/X12 Host崩溃证据：真实builtin/session native fs写入并读回23字节后，经D-only IPC屏障由监督进程SIGKILL Host14977；独立stdio14984自行exit0，无清理信号。原JSONL保留一次授权、assistant call收据及raw tool_call，但无tool result/结果消息/turn结果，旧operation为incomplete。生产replay明确跳过未完成turn的durable assistant，投影无tool call而实际文件仍在；不能把Context构造通过当恢复成功。sidecar两次补偿结果保存均被拒绝，未落盘。独立查询首轮错误预期已保留；本轮未启动原地Gateway恢复，无一般最多一次、Linux/nsjail或断电持久性结论。见 `artifacts/host-crash-after-native-write/fresh-process-query.json`。远端FAIL、SDK/SEP及X缺口全部保留，goal active。

最新X07 fs完成故障对照：真实builtin/session world中，写前拒绝无文件，真实写入并读回后丢失完成值留下23字节文件；两案却都有相同tool_execution_failed错误/恢复元数据、有效结果收据、M16应用及completed loop。证明错误收据不能推断零副作用，不单凭completed判定terminal错误。故障为D审计接口注入，非真实磁盘故障；没有重试。见 `artifacts/session-write-failure-before/` 与 `artifacts/session-write-failure-after/` 的fresh-process-query.json，X07保持pending。

最新完整Gateway关闭证据：session provider pending时local.dispose等待创建屏障，随后丢弃迟到session、handle在provider前释放，模型/sidecar均0。但dispose先于submit结束返回，默认afterTurnCompleted访问已关闭registry形成unhandled rejection；首轮Node退出1，观察器重跑保留原错误。引用既有E-04，不另开D缺陷；局部资源清理成功不等于完整关闭通过。见 `artifacts/gateway-pending-provider-close-observed/fresh-process-query.json`。

最新SEP-08 pending-create证据：真实独立进程在provider create屏障后迟到返回，直接Host关闭仍把handle交给调用方，Host返回时dispose0，随后进程实际写文件1。Lease.release对照会dispose并最终拒绝acquire为session_closed，但Host返回时仅dispose started，完整清理须等待lease屏障。审计provider.dispose故意仅记录，不外推nsjail/Gateway泄漏；首轮取样时机不足记录与补采均保留。见 `artifacts/host-pending-process-return-snapshot/fresh-process-query.json`。

最新session world证据：审计provider通过正式注入接口返回真实native Node world，完整Gateway/独立stdio/产品write_file两案均decide1、builtin进入1；workspace-write仅在session workspace生成23字节文件，read-only在权限allow后由真实fs策略拒绝，零文件效果。两案fact/消息/下一模型raw一致、receipt/M16应用各1、replay有效，正常lease释放先handle.dispose再provider.dispose。该provider并非生产nsjail；进程内实体create记录不能替代持久工具收据，也不关闭直接Host dispose的SEP-08。见 `artifacts/session-world-{write,readonly}-allow/fresh-process-query.json`。

最新完整历史续接：将内置工具sidecar崩溃后的有效unknown历史逐字复制到D新存储，独立Gateway/生产stdio子进程的新turn成功，模型实际收到旧write_file成功结果，ToolRuntime/execute_batch均0，原文件/结果收据不变。旧operation仍result_unknown且ledger.reconcile undefined；成功的是新operation，不是旧操作协调。该案为迁移history/cwd的确定性模型续接，非同操作重试或原地Host崩溃恢复。见 `artifacts/builtin-unknown-history-new-turn/fresh-process-query.json`。

最新进程重启证据：完整Gateway的产品builtin `write_file`/实际native world fs已跨真实sidecar SIGKILL和同端口替换验证：decide1、builtin执行1、文件23字节、B执行0、单条结果且replay有效。丢失响应前Host已提交，sidecar无Context/M16结果应用确认；ledger仍result_unknown/reconcile undefined，Host普通error turn。该案补齐内置工具/world效果边，但不构成恢复成功或默认业务协调。见 `artifacts/builtin-write-process-restart/fresh-process-query.json`。

最新内置工具证据：独立生产 stdio CLI 五场景已改用产品实际 `write_file`，由原生 execution world 的 fs 写入 D 内新文件；decide 各1，实际 builtin 执行/文件效果1/0/1/0/0。四个非取消场景已精确核对 raw execution result、M04 持久结果消息、下一次模型实际请求三者内容一致，并关联 M16 observation/receipt。取消仍保存两条结果且 replay 失败；raw facts 仍无 runtimeCommit，trace 仍 incomplete。该路径不再仅有自定义工具证据，但不代表 nsjail/真实模型或整体通过。见 `artifacts/stdio-builtin-write-five-modes/fact-model-join-query.json` 与 evidence 末节。

本组不能给出通过结论。源码覆盖已完成到本组主要公开入口、类、函数、注册与 finally/dispose 路径；补充验证了 M15 session composition/Gateway interaction、LocalGateway boot/lifecycle，以及 SDK clean build。当前主机为 Darwin；远端 `jinan40` 已用精确基线提交 `44440c9...` 的临时归档，在 Linux x86_64、rootfs、nsjail 和 `Delegate=yes` 专用 service 中完成了 sandbox/provider、execution-world、browser、build、performance、cleanup 的真实证据。保存的完整 acceptance summary 仍为 `FAIL`：68 个 mandatory cases 中 `62 PASS/2 FAIL/3 NOT_RUN/1 N/A`，focused tests 为 `88 pass/1 fail/3 skip`；`LIFE-GATEWAY-CANCEL` 与 `LIFE-UNKNOWN-EFFECT` 失败，模型 cases 明确未运行。该 delegated service 已结束，当前文档引用的是带有精确基线/environment/cgroup 归属的完成 run artifact，不是当前 live service。SDK 公共实体查询源码和导出仍缺失；Host active handle drain 探针仍为 0 次 handle dispose；8 个 unknown 场景仍报告预期拒绝未发生。BASE-02、TRACK-03/04、ENV-01/SEP-07、SEP-08、X06-D/X07-D/X12-D 等问题未关闭。审核 goal 保持 active，目标契约不等于已支持能力。

取消重复结果的新增调用栈证据：ask-abort 的第一条来自 `applyToolResultMessages`，第二条来自 `TurnFinalizer.complete -> commitInterruptedToolResults`。两次 sidecar `persist_message` 等待先报取消，Host 后续仍各自落盘；context 未应用第一条，第二条因此对同一 revision 的 pending call 再次补齐。两条实际收据在 Gateway completion/dispose 之前形成，最终 replay 报 `Unpaired tool result`；并非已证明 dispose 导致写入。详见 evidence 末节与 `artifacts/gateway-permission-abort-stacks/stack-receipt-query.json`。仅定位本地机制，远端同根因仍待证，X07/X12 保持 pending。

实际 Gateway 恢复反例：保留原始历史后，同进程 closeSession/reopen 与独立 Node 进程重启 Gateway/新 TCP sidecar 两次提交均在模型 stream 前返回 `agent_invalid_state / Unpaired tool result`；原两条结果 ID/收据不变。内存中单独排除任一结果后 ContextStore 构造才通过，未修改或重试修复后的历史。远端五个相关归档文件与本地 HEAD 相同，但四个生产文件与当前脏工作树不同；原远端测试已删除临时 history，不能仅凭相同错误认定同根因。真实收据查询成功不关闭 X07/X12，见 `artifacts/gateway-permission-abort-recovery/recovery-history-query.json`。

远端原始源码归档已在 D 内本机隔离复现同一 ask-abort 双写及两种恢复失败，511 个生产栈帧全部来自归档源码，排除了该本地反例必须依赖当前 dirty source 的解释。仍未复跑远端 Linux/nsjail 外部副作用场景，不能据此证明原远端失败同根因或验收通过；见 `artifacts/archive-permission-abort-recovery/stack-receipt-query.json`。

副作用后取消也已复现：归档源码的实际 ToolRuntime 自定义工具在 D 内写文件并读回 `1` 后取消；两条 synthetic result 仍落盘，原操作 cancelled，同/独立进程恢复操作 result_unknown 且 Host error，均模型调用前失败。文件两次恢复后仍为 `1`，仅证明这些失败尝试未重复副作用，不代表恢复成功或最多一次保证。见 `artifacts/archive-effect-abort-recovery/`；原远端 nsjail/bash 同根因仍待证，X07/X12 不关闭。

独立 sidecar OS 进程证据已补充：实际 Host 结果提交后丢失收据响应，SIGKILL 子进程 A 并在同端口启动不同 PID 的 B。receipt 协商正确的两案均 execute1、B执行0、文件1、最终 replay 有效；未解决案 unknown ledger + Host error，注入确定性 reconciler 对照案 completed + success。首轮漏协商导致的重复 call 历史保留，未计为现代 receipt 模式验收。详见 `artifacts/sidecar-process-restart-receipts/fresh-process-query.json`；仍非默认 reconciler、Linux/provider 或 X07/X12 全部通过。

本轮补充 Node `v22.23.3` 的 SDK 隔离构建（全部输出仅在 D 内），编译及主入口导入通过，entities source/export/产物仍缺失。对真实 sidecar 崩溃历史调用生产 ledger.reconcile：工具收据与 error turn 收据均可查，但 unresolved 案仍返回 undefined；只有已被注入完整 terminal 的对照案返回 completed。SEP-08 新探针中，Host dispose 返回后独立子进程仍实际写入文件，显式 handle.dispose 后才 SIGTERM 退出；provider.dispose 在探针中仅记录调用，不能据此断言真实 nsjail provider 泄漏。见 `artifacts/sdk-isolated-node22/`、`artifacts/reconciliation-authority/`、`artifacts/host-drain-process/`。全部 confirmed/pending 状态保留。

stdio 五场景已补独立生产 CLI 子进程证据：每案 decide1、execute/execute_batch各1、文件副作用1/0/1/0/0，五个子进程均exit0；非abort四案结果消息的原收据已被sidecar接收并跨进程查询。ask-abort仍有两条独立收据的synthetic result，replay报Unpaired tool result，operation cancelled/Host aborted并不使历史有效。见 `artifacts/stdio-permission-five-modes/fresh-process-query.json`。授权局部证据成立，X06仍partial；X07/X12 pending，真实provider/world及native目标差异未关闭。

stdio完整历史的独立Gateway恢复已加正常对照：将allow与ask-abort原JSONL逐字节复制到D中新目录、使用原fixture配置，各新Gateway再启动生产stdio子进程。allow新turn成功、模型1/工具0；abort新turn模型0/工具0即agent_invalid_state，恢复operation为result_unknown，Host error收据可查。复制历史前缀及所有原收据保持相同，原始历史未改动；首轮遗漏配置的启动失败单独保留。见 `artifacts/stdio-history-recovery-configured/fresh-process-query.json`。这是正常历史可恢复、取消历史不可恢复的直接对照，不是修复或通过结论。

接受前边界新增真实TCP子进程文件证据：before-send文件0，实际send后丢完成确认/Host隐藏accepted两案文件1；三案Host均无accepted/operation terminal，ledger incomplete且有普通error turn收据。新进程查询确认改变attempt binding后仍incomplete。故“Host未见accepted”不能证明未执行；副作用来自审计factory，不是ToolRuntime/provider验收。八项原失败继续保留，见 `artifacts/preaccept-effect-boundary/fresh-process-query.json` 与evidence末节逐模式对照。

执行世界新增 D-WORLD-01：实际原生 Node world 的 dispose 等待已启动前台进程，但 draining 期间仍允许新进程，返回后仍允许新进程及fs写入，文件副作用均已确认；三个子进程均已退出。相关四个生产文件与HEAD相同。nsjail provider另有stopped/abort/session-port关闭检查，不能从本机反例推断nsjail泄漏；SEP-08也不因此关闭。见 `artifacts/world-close-admission-corrected/fresh-process-query.json`，原探针路径断言失败单独保留。

## 目标门禁对照

| 目标门禁 | 当前 authoritative evidence | 状态与缺口 |
|---|---|---|
| Linux/nsjail/rootfs/delegated cgroup | 当前基线 `environment.json`、`nsjail-isolation.json`、resource/boundary/browser artifacts；完整 summary `FAIL` | 部分：真实 slice 已有；两项 execution-world case skip，完整 acceptance 的两个 lifecycle case fail |
| SDK entities source/export 与 clean build/query | Node22 直接 tsc、全新 D-only outDir 编译和导入通过；query 为 function，entity exports 为空且两实体入口 `ERR_MODULE_NOT_FOUND` | 未满足：消除新版 Node wrapper 与共享 dist 的构建限制，但实体 API 仍缺失；D-ENT-LOAD、SEP-05/06 保持 confirmed |
| SEP-08 Host active-handle drain | Host dispose 时 `handleDisposed=0, handleStopped=0, providerDisposed=1`；新进程探针在 Host dispose 返回后写文件1，显式 handle dispose 后才退出 | 未满足：通用 Host 未排空 active handle 的真实进程反例；不推断真实 nsjail provider 泄漏 |
| X06 native/sidecar 单次授权 | Gateway/TCP、自定义工具stdio及产品builtin write_file/native fs各五场景decide=1，effects=1/0/1/0/0；只读glob双ask并发逆序回答各decision1，仅allow执行1；迟到allow未送达 | 部分/open：支持的transport及实际builtin/native fs、只读并发已有共同turn证据；模型仍fixture，其他session provider/world、并发写工具与native部署目标差异未验收；stdio abort历史仍重复 |
| X07 execution fact/observation/model result/M04 receipt | 四场景显式 trace sink 下 observation/M16 mutation/M04 message receipt 可按 receiptId 关联并跨进程查询；raw facts 无 runtimeCommit。取消最终 JSONL 两条同工具 synthetic result 导致 replay validation 失败 | 未满足/pending：raw fact 共同关联与单次保存仍未满足；trace 因无真实 provider attempt/log 为 incomplete |
| X12 disconnect/restart/replay | 实际sidecar SIGKILL/替换覆盖产品builtin/native fs；有效unknown历史副本新turn成功；真实post-write Host SIGKILL后原目录/同workspace新Gateway新turn成功，但旧call未投影且旧operation仍incomplete；取消重复历史仍恢复失败 | 未满足/pending：旧operation默认业务协调、typed unknown传播、同操作重试、真实模型/Linux仍缺；原地Host新turn证据不等同旧操作或一般最多一次恢复 |
| 八项 `Missing expected rejection` | 原八模式仍 0/8；内存观测与实际 JSONL/TCP 分别记录普通 Host error、unknown/incomplete ledger、turn receipt；不同 unknown 重写被真实 ledger 拒绝；实际 sidecar restart unresolved 亦为 unknown + Host error | 未关闭：已超出统一错误码预期错配的解释；保留各自故障边界，需修复/证明 typed unknown 与完整恢复契约，不能以修改断言或收据查询关闭 |

最新X06只读并发证据：产品glob原生允许并发；完整Gateway/独立stdio/default factory同一batch中两个ask均出现后，按请求到达逆序分别deny/allow。各call decide1/最终permission1，仅allow实际执行1，deny0，两个迟到allow均未送达。独立reader27260核对两个fact与同一保存消息及下一模型raw一致、原收据已被子进程接收、replay有效，原始JSONL不变；Host26134/child26162均退出。见 `artifacts/concurrent-session-permission/fresh-process-query.json`，首轮错误码断言失败另存。该案使用D审计native session world/确定性模型，无trace sink，不证明并发写工具、M16 observation join或生产nsjail；X06仍partial/open。

最新X06跨session实际写入隔离：同一Gateway并发运行A/B两个session，分别使用独立生产stdio/default-factory子进程，模型发出相同toolCallId/文件名的产品write_file。两个ask同时待决时交叉使用另一sessionKey回答，均delivered=false且待决快照不变；正确allow A/deny B后decide及最终permission各1，实际builtin/fs写入A1/B0，仅A session workspace生成文件，项目根目录无目标。reader29405核对两份原始JSONL/各自模型结果/已接收原收据/replay，Host29327及children29344/29345均退出。见 `artifacts/cross-session-permission/fresh-process-query.json`。D审计native world、确定性模型，无trace sink，不是单session并发写入或生产nsjail验收；X06仍partial/open，其余缺口保留。

最新真实断连权限边界：双session待授权时SIGKILL A stdio sidecar，确认ESRCH后立即/再等250ms两案，A请求仍待决且尚无写入；显式迟到allow仍delivered=true并触发实际产品write_file/native fs写入1。A最终ledger result_unknown、Host error、raw成功fact1但结果消息0/下一模型0，完成态投影校验报unpaired tool calls；B授权后正常完成且结果/收据/model一致。reader31078独立核对两案原history未变及文件/进程，见 `artifacts/cross-session-permission-crash{,-delayed}/fresh-process-query.json`。这是显式授权后执行，不是绕过权限；表明sidecar死亡不立即清理正在Host等待的权限/执行。X06/X07/X12保持未关闭，未推断生产nsjail、一般重试或无授权副作用。

最新待授权崩溃原地恢复：独立Gateway A31933/stdio31937与健康对照B31959/31969复用各自原project/session/workspace，新turn均成功、工具/权限/新fs效果0，原history前缀及文件不变。A实际模型看到旧call和无raw的 `[result truncated]` 占位；新turn finalizer随后为旧call保存synthetic error（Model error interrupted tool execution.），原成功fact未改，旧ledger仍result_unknown。reader32396核对synthetic原receipt已接收/query且完成态投影有效；B看到原真实成功结果、无需补偿。见 `artifacts/pending-crash-same-root-recovery/fresh-process-detail.json`。新turn成功/配对修复不等同旧结果恢复或共同链路一致；原断连前快照保留，X07/X12仍pending。

## 完成审计

本节按本组目标逐项检查“什么证据才足以关闭”以及当前证据强度。`已证明`只表示该项的局部事实有直接证据，不表示整个 D 组通过；`未满足`、`证据不足`和`被反例否定`均保持目标 active。

| 目标要求 | 关闭所需的直接证据 | 当前证据判断 |
|---|---|---|
| Linux/nsjail/rootfs/delegated cgroup | 当前基线 source snapshot 在专用 delegated service 中完成完整 acceptance，所有适用 execution-world、lifecycle、cleanup 和 model cases 均通过 | **证据不足**：当前基线已有 Linux/nsjail/rootfs/delegated slices，但完整 acceptance 为 `FAIL`，两个 execution-world case skip，两个 lifecycle case fail，三个 model case `NOT_RUN` |
| SDK entities source/export 与 clean build/query | entities source 存在；公共 index/package exports 可导入；clean build 后 entities query 在旧端、session filter、同源查询场景有直接结果 | **被当前源码/构建反例否定**：entities source/dist files 与 exports 缺失；现有 clean build 的 `query` 通过不能覆盖缺失入口 |
| SEP-08 Host active handle drain | 直接 Host shutdown、replacement、pending create、late result 均证明每个 active handle 已 stop/dispose 且 close order 可诊断 | **被当前探针否定**：Host 返回时 handle dispose/stop 均0，独立进程随后写文件1；手工 handle dispose 后退出。provider 为显式无清理的审计实现，不声称真实 nsjail 泄漏 |
| X06 native/sidecar 单次授权 | 同一真实 default-factory turn 同时记录 permission decision count、sidecar request/response、Gateway ask/timeout/abort、provider side-effect count，并证明一次 operation 一个最终 decision | **部分满足**：TCP、自定义工具stdio及产品builtin write_file/实际native world fs五案都有一次决策/最终决定证据；builtin effects1/0/1/0/0。只读glob同batch双ask逆序回答各decision1、仅allow执行。其他session provider/world、并发写工具和native部署目标差异未验收，abort结果重复仍未关闭 |
| X07 execution fact/observation/model-visible result/M04 receipt | 同一真实 tool call 的 execution fact、RuntimeObservation、M16 visible result、M04 receipt 共享可查询 `operationId`/`toolCallId`，并在重启后可复查 | **部分满足且有反例**：显式 trace sink 的 observation/M16/M04 message receipt joins 已跨进程验证；raw facts 无 runtimeCommit，取消后的两条同工具结果使 replay validation 失败；完整 trace 仍 incomplete |
| X12 disconnect/restart/replay | 真实 stdio/TCP disconnect/restart/replay 中，同一 operation 的 ledger、receipt、late result 和外部 side-effect count 可查询，且最多一次副作用成立 | **局部进程证据成立且有反例**：实际builtin/native fs跨sidecar SIGKILL执行1/B0；原地Host post-write SIGKILL后新Gateway同workspace新turn成功，旧operation仍incomplete且旧call不进模型；有效unknown历史副本新turn成功但旧operation仍unknown。取消恢复失败；旧操作协调/Linux/真实模型与一般最多一次未证明 |
| 八项 `Missing expected rejection` | 每个 failure mode 核对真实 ledger/persistence boundary 与 Host terminal，再由真实断连/重启/重放验证 fail-closed | **有直接反例，未关闭**：原测试仍 `0/8`；实际JSONL/TCP与独立进程restart确认unknown/incomplete和普通Host error/turn receipt并存；不同unknown重写被真实ledger拒绝。故障传播与恢复契约仍未通过 |

因此，本组当前结论是“局部事实已证明、整体门禁未满足”，不是完成或可关闭状态。上述判断以当前基线源码、保留 artifact 和只读 probe 为准；不以目录存在、局部 deterministic PASS、历史 commit artifact 或 command-level `model=PASS` 推断完成。

## 审核文档

- [coverage.md](coverage.md)：逐文件、符号和行范围覆盖。
- [issues.md](issues.md)：问题、责任边和共同复验条件。
- [evidence.md](evidence.md)：命令、结果和环境限制。

旧 AR 原始记录在当前 checkout 中不可定位；不伪造恢复，也不继承其他组结论。MC/TRACK/SEP/CG/CONTRACT 既有问题只引用原 ID。

## 10-18 E 组后续 Linux/model 证据映射

E 组 README/evidence 的后续产物带来局部增量，但不能升级为完整 D acceptance。只读确认远端 `/tmp/pilotdeck-e-real-model-20261018-r3/model-smoke.json` 为独立 `status=PASS`，`model=qwen3.6-35b-a3b`、`modelUrl=http://127.0.0.1:52009/v1`，三案均为 PASS：`MODEL-A`/`MODEL-B` generation 1，`MODEL-RESUME` 使用 `model-A` generation 2；产物与 checkout/commit `44440c9...`、rootfs `/tmp/pilotdeck-rootfs-acceptance-20261007-v3`、真实 nsjail 路径和 `LD_LIBRARY_PATH` 的 E 记录对应。该 smoke 省略已结束的 delegated cgroup root，故只补足真实 provider/rootfs/nsjail/model/resume 局部证据。

这项 r3 产物与 `/tmp/pilotdeck-d-current-20261018-full-artifacts/summary.json` 是不同运行：后者仍是完整门禁基线 `62 PASS/2 FAIL/3 NOT_RUN/1 N/A`，失败 `LIFE-GATEWAY-CANCEL`、`LIFE-UNKNOWN-EFFECT`，其三个 mandatory MODEL case 仍 NOT_RUN。不能将 r3 的局部 PASS 回填为完整 summary 的 MODEL PASS。

E 记录的真实 nsjail/rootfs 隔离续证为局部 PASS；同一续证中 delegated cgroup v2 限额向临时 `cgroup.procs` 写入返回 `Permission denied`，因此 cgroup enforcement 未通过。D 当前门禁仍需完整适用 run、cgroup enforcement、LIFE 失败修复及清理证据；SDK entities source/export、SEP-08 active-handle drain、transport/X07/X12、X06 和原八项缺口也没有修正。本段只增加证据归属和层级区分，D 仍 blocked/未完成，不宣称通过。
