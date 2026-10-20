# C 组证据


## 2026-10-19 Gateway 权限 turn 与迟到统计迁移写

本节归档目标修订前已经完成的两格实验，本轮不重跑。数值、session/chunk、PID及清理状态沿用本会话工具交接记录；临时目录当时已清理，当前无法重新打开原临时 JSONL。以下为保留的运行结果摘要，不伪称另有完整原始输出文件。现有脚本保留断言和复跑入口；旧实验、失败和限制不删除。

入口为 [real-gateway-permission-matrix-probe.mjs](real-gateway-permission-matrix-probe.mjs) 的 `--receipt-identity --include-usage --case=allow --router-stats --stats-migration=control|overlap`（两次分别选择一个模式），经公开 WebSocket、真实权限 allow、默认 stdio/Session/Router 和两次真实 Qwen HTTP 200。独立生产 collector 在 legacy migration 实际 write 前暂停；control 在 turn 前释放，overlap 在完整 turn 和两条原生 stats 落盘后才释放。旧 seed 是独立 synthetic 8 input tokens，不属于真实模型消耗。helper 的 `C_MIGRATION_GATE_MS` 只扩展 gate 时间。

| 证据 | control | overlap |
| --- | --- | --- |
| 工具结果/进程 | session53761，587ab7→21d83f（打印成功仍 running）→c645f2 exit0；父36305/迁移36362/cold36399 | session44903，fdd283→8ef92c exit0；父36501/迁移36516/cold36611 |
| 权限/执行/真实请求 | permission1/tool1/HTTP200两次 | permission1/tool1/HTTP200两次 |
| 每次真实 input/output/total | 3493/27/3520；3540/28/3568 | 3492/26/3518；3538/20/3558 |
| 真实调用合计 | 7033/55/7088 | 7030/46/7076 |
| raw receipt requestLogId | 387fa420-eae2-4c91-9149-cb0abe9bec62；02456f1b-0196-4caf-8d80-fa97680d7b4f | 11ed7adf-112a-4c43-a0ab-96d4dd19abcf；6abf491c-2efa-493b-8322-948106088723 |
| accounting attemptId | 3b360d9d-ffe7-493b-ba8e-716857f13a93；35b72a90-1da1-4689-abe1-d4dcff92076f | 1615f62c-e694-4e11-b155-9554d378009d；774b5e6b-8049-44ec-8242-3a8f1d2d334c |
| 独立 cold stats | 真实 session 两笔7088完整；global3笔7096=真实7088+synthetic8 | 释放前含seed和两真实attempt，释放后仅seed；global1笔8input/0output/cost0，真实session不存在/models[] |
| 独立冷业务 reader | 70entries，result/replay7088 | 61entries，diagnostics[]，唯一success turn_result/replay/terminal completed recovered result7076 |
| 原活跃 Gateway 查询 | run/events/usage/models与迁移前完整相同 | run completed/rev34/lastSeq33，run/events/公开usage/models仍7076且完整相同 |
| 本地估算费用 | .001787+.001812=.0035989999999999998 | .001785+.001799=.003584，built_in_estimate |

overlap provider requestIds 为 `12ef45a8-9c18-47a6-9d43-290a8329e7e9`、`3bc485dc-93e7-43db-8821-dcd9ae4272c1`；permissionRequestId `36a466c6-62f7-43da-b1a9-ce9f6026a752`，tool call/result同 `chatcmpl-tool-a4884e709ed0df1e`。raw request结构及response原文与透明转发相同，顶层accountingKeys=[]；transcript/raw在释放迁移后逐字不变。冷业务 reader是在释放前读取，释放后文件不变；不说已在释放后重新启动业务reader。公开查询使用 `runGet`，本模式未重开Gateway；此前30850的新Gateway只读查询是另一实验，不能拼成同一次跨重启全链。

实现映射：`src/router/stats/TokenStatsCollector.ts:99-129,131-176,259-274,612-649`（constructor/observe/appendRecord/migrate），`src/router/usage/RouterUsageObserver.ts:18-55`（observe/query），`src/router/RouterRuntime.ts:760-812`（attempt accounting与统计交接）。规范为[持久迁移](../../module-entity-contract.zh.md#authority-persistence)、UNI-06及M13.b.2/X05。结论：真实权限turn落盘后的两笔统计能被迟到旧迁移写覆盖，**不满足独占发布与保留已确认记录**；原业务/活跃查询保留是局部正向，不否定冷统计反例。沿用M13/X05持久性差距，不新增第29项，也不归因于retry。

这是受控迁移交错，不是自然并发频率、crash/断电、ACP、旧ModelInvoker settlement恢复或provider实付；role=subagent是启发式分类，不证明真实委派。清理记录：control root `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-gateway-permission-matrix-8TMftt`（case allow-1-5nwnPG）与overlap `...-M4etJI`（allow-1-lhTnyX）分别9c3f27/bcbd52核对不存在exit0；2a9f8e精确PID检查无输出exit1；fd6aea/450fdf两脚本语法检查exit0。两主session已terminal，无需等运行中实验。本次归档不新增provider、构建、部署或产品修改。

## 2026-10-19 迁移覆盖后的 Gateway 公开统计与 session 回退

上一轮真实Router迁移覆盖为progress，当前HEAD8ec42d仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只扩展C [real-router-stats-migration-probe.mjs](real-router-stats-migration-probe.mjs)追加--public-gateway：原真实发送/迁移交错/冷collector后，另起新进程设置隔离PILOT_HOME并构造生产createLocalGateway，直接调用公开gateway.usageSnapshot/modelUsageSnapshot，各查询真实session和project共四完整对象，finally dispose。全局fetch/title防线，配置provider端点127.0.0.1:1不供发送；没有WS server/client或SDK Query。

源码只读复核ProjectRuntimeRegistry1265-1328：sessionSnapshot不存在则usage aggregate取project snapshot，scope=project且requests省略；modelUsage继续传入sessionKey，missing时models空，scope也为project。createLocalGateway1397-1398实际委派此registry。既有scope政策与迁移覆盖根因分开；本轮未新增scope问题或租户越权断言。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-router-stats-migration-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-stats-migration-probe.mjs --case=control --public-gateway
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-stats-migration-probe.mjs --case=overlap --public-gateway
```

语法6542b0 exit0；control23298/父32802，f3adcc running→6217b0 exit0，SSH32816/迁移32818/cold32839/新Gateway32845。overlap30850/父32911，6abbc0 running→071f5c exit0，SSH32925/迁移32928/cold33920/新Gateway33921。两格均首轮成功，未重启或新增失败；不是上轮37420/67000原文件的恢复。各一真实Qwen兼容/v1/chat/completions HTTP200，raw/标准usage/原生attempt/原settlement均23input/8output/31total，stage1/append1。receipt request JSON结构等fetch旁录、response原文逐字等真实body、success/responseComplete=true。

| 项 | control | overlap |
| --- | --- | --- |
| receipt requestLogId | 6cc38cba-dcbb-48dc-b508-f07db646d415 | 9b2b52d4-a70d-422a-ad4e-70fac823ebb4 |
| provider requestId | 00efe2f3-8034-405c-a6be-dceafd5d9e10 | 40856f43-d4b2-4ed1-b9df-c8404b4079d3 |
| native attemptId | 8f0bc7db-f95e-4c0e-a7ca-ee353f42a733 | 7bb12a19-cfde-454a-8a96-15edf535352f |
| 新Gateway session usage | scope=session/sessionId正确、1request/31tokens、唯一请求完整等真实stats记录的公开投影 | scope=project、aggregate1request/8input/0output/cost0，仅synthetic seed，sessionId/requests缺省；完整等projectUsage |
| session modelUsage | scope=session、真实模型完整31tokens及估算费用 | scope=project、models=[] |
| project usage/models | mixed2requests/39tokens=真实31+synthetic8，两个模型，完整等cold | 1request/8tokens、仅synthetic模型，完整等cold |

两logicalCallId均c-real-migration:model:1，各隔离root；真实session c-real-migration-session、seed session c-synthetic-migration-race。每真实attempt费用.000023500000000000002/built_in_estimate，非账单实付；39不是provider花费。四个公开返回对象deepEqual，不仅核对tokens。新Gateway fetch/title均0、原POST仍1/sink仍stage1append1，原raw/journal逐字不变，原prepared settle重查完整相同。查询时原Router父进程仍存活，不能称整宿主重启或旧ModelInvoker账恢复；新Gateway不会核对补回被覆盖的统计，missing session回退project不代表该session确认零用量。

control root `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-stats-migration-pHzRcm` 与overlap `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-stats-migration-4LwzBi` finally清理，433419/c186da确认不存在；c2b3b8精确ps父/SSH/迁移/cold/Gateway无输出exit1。所有session terminal。补M13.b.2/X05持久确认公开影响/UNI-06，不新增或关闭P-heading；Gateway发起turn/权限交错/WS/SDK Query、ACP、自然并发/crash/断电、旧费用冷settlement及部署未验。28项open、原始15门禁、未完成/未通过/未验收、goal active保持。

收尾dba235直接文本验证exit0：六文档含30850，421本地文件链接missing0/trailing0，P-heading28、原始15行各3列，M13.b.2/X05原行含本轮，60个mjs全部README登记。356e05 C diff --check exit0（untracked目录仍以直接文本检查补足）；3af92c HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮仅C证据脚本/六文档写入，未动生产/测试/build/dist或部署。

## 2026-10-19 真实 Router 统计在迁移交错中被覆盖

上一轮synthetic迁移并发为progress。dd114e当前HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，生产/测试既有dirty状态f4ef45保留。本轮只新增C [real-router-stats-migration-probe.mjs](real-router-stats-migration-probe.mjs)，复用既有migration probe的独立生产collector before-write/cold模式。创建旧8tokens synthetic seed，暂停迁移进程于读旧源后/实际write前，再由真实ModelRuntime→Router→生产ModelInvokerPort发送模型，正常sink/原生stats。control先放行迁移再建Router；overlap等真实调用结束、settle两次相等、receipt完成、journal实际含真实attempt后才放行旧迁移。无retention配置，区别已有retention锁fallback。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-router-stats-migration-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-stats-migration-probe.mjs --case=control
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-stats-migration-probe.mjs --case=overlap
```

原始失败必须保留：control49864/父28796，8434c0 running→754a16 exit1；真实23/8/31tokens/raw核对已过，line139比较JSON usage与内存usage因可选undefined字段失败，尚未cold。修该处后control46041/父29118，19f6e0→2e422d exit1；又在line143内存session.requestLog与JSON记录相同类型的undefined字段比较失败（attempt29743e99-59b9-4d54-ace9-d21e5318e903/31tokens），仍未cold。随后统一jsonValue仅用于JSON/内存跨序列化比较，内存前后deepEqual仍完整；不将探针错误当生产缺陷或删除历史。finally均执行清理。

最终control37420：1ae7e7 running→1b35e1 exit0，父29558/SSH29572/迁移29587/cold29604。overlap67000：03a3fa running→b554d9 exit0，父29734/SSH29757/迁移29774/cold29844；无重启或并行重复请求。两格Qwen3.5-27B兼容服务各唯一/v1/chat/completions HTTP200，禁provider retry/Router fallback/transient/zeroUsage retry，stream include_usage；标准usage与真实raw均23input/8output/31total，stage1/append1。完整生产receipt request JSON结构等fetch输入、response原文逐字等真实响应、success/responseComplete=true。

| 项 | control | overlap |
| --- | --- | --- |
| requestLogId | ac9c7d0a-d283-4dfc-abd1-14a2de153c8d | b9c9122b-8767-4d1b-af95-bc550b80638c |
| provider requestId | 920a737c-104c-4d3c-b5a0-3c25666cf114 | d903b37d-29f8-4f7f-816a-a59847748f65 |
| native attemptId | 64f3a071-f674-47a0-87a4-0320b1714f02 | 076f71bd-0e0c-4e7f-844b-e4863ae053a6 |
| 释放迁移前已落文件 | legacy-seed8 synthetic + native31真实，两条 | 同左，真实attemptId/usage与原settle一致 |
| 独立cold | 两条39合计，global/models完整等live、records等原journal | 仅legacy-seed8 synthetic、1request/cost0，真实attempt不存在 |
| 原实例 | settle重查完整相同、live global/models/session相同 | 同左，原31tokens账/raw保持而cold缺笔 |

两个logicalCallId均c-real-migration:model:1（隔离root/独立执行，不拼接为一个call），真实session c-real-migration-session；seed另属c-synthetic-migration-race。每格knownCostUsd=.000023500000000000002/costSource built_in_estimate，非实付。mixed global39包含synthetic8，不能说真实provider花39。cold helper对seed session查询，逐条diskRecords/global/models断言包含/缺失真实attempt，不声称已查询cold real-session公开接口。cold不发送、原raw逐字不变、旧backup逐字等源、cold journal逐字不变；原prepared settle重查与live统计不变。

control root `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-stats-migration-oJSc3Z`、overlap root `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-stats-migration-YaJEyl` finally清理，c3a9ba/ceb43a确认不存在。29fa73精确ps所有已知父/SSH/迁移/cold及首两失败父PID无输出/exit1；全部会话terminal。最终语法8f6c03 exit0。

结论仅补M13.b.2/X05持久确认/UNI-06：真实已报告usage/原生stats已append并返回仍可被构造期旧迁移write覆盖；raw和原settlement存在，不能概括全部账丢失或重复扣费。受控pause与synthetic旧文件非自然生产事件，未跑Gateway/SDK Query/ACP/权限、crash/断电、业务ledger或旧ModelInvoker冷查询。28项open、原始15门禁、未完成/未通过/未验收、goal active保持，ACP十一门禁及部署缺口不升级。

收尾e0171b直接文本验证exit0：六文档含67000，415本地文件链接missing0/trailing0，P-heading28、原始15门禁各3列、M13.b.2/X05原行含本轮、60个mjs全部README登记。d013c5 C diff --check exit0（untracked目录仍由直接文本验证补足）；398b94 HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮仅C脚本/六文档手动写入，无生产/测试/build/dist或部署修改。

## 2026-10-19 统计迁移并发覆盖与写后备份前退出

上一轮图片Gateway正常重开为progress，本轮HEAD dd73d5仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只新增C [stats-migration-race-probe.mjs](stats-migration-race-probe.mjs)，不修改生产、测试、dist或部署。复读生产TokenStatsCollector constructor99-129/migration612-649：仅入口exists检查，读取旧JSON后直接writeFileSync写journal，随后尝试rename旧文件为bak，无锁或写前再次检查。默认无retention，不套用retention锁fallback根因。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/stats-migration-race-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/stats-migration-race-probe.mjs
```

语法5b401b exit0；Node6db3bd为v22.23.3。首执行25513/父25287，bc5a26 running，继续同handle至6fdfd9明确exit0，无失败轮或重启。显式synthetic输入：legacy-seed8 input tokens、concurrent-append11 input tokens/零output，session c-synthetic-migration-race。子进程仅在生产迁移write前或实际完整write返回后设置文件gate，原字节/flags透传；其他collector无fs替换。fetch防线计数均0。

| 格子 | 权威进程与时序 | 完整断言结果 |
| --- | --- | --- |
| sequential-control | 25297迁移暂停后先放行并exit，再25298 observe，25299独立cold | writer磁盘/内存2requests19tokens，cold global/session/models完整deepEqual；disk/session IDs均legacy-seed,concurrent-append |
| overlapping-migration | 25300读旧JSON后/实际write前暂停；25301独立迁移/备份/observe并exit，确认disk两条19tokens；再放行25300旧write；25302独立cold | 已返回并落文件的concurrent-append被覆盖；25300及cold仅legacy-seed/1request8tokens，global/session/models/diskRecords完整deepEqual；backup原文等旧source，不含新append |
| kill-after-write-before-backup | 25303实际完整write返回，父读journal仅legacy-seed且旧stats.json原文在、bak不存在，再SIGKILL；25304独立cold | kill code null/signal SIGKILL；cold1request8tokens/session及model一致，stats.json仍在、未生成bak、journal及文件列表冷读不变 |

三格逐字检查旧source或backup原文保持；cold前后journal及目录列表不变，不能解释为cold自动补写/修复。并发格是构造阶段迁移写覆盖已经落文件且observe已返回的新统计，不是业务ledger/raw receipts全丢、provider重复扣费或自然生产并发事件。SIGKILL仅发生在完整write之后/备份之前，非partial write、fsync/断电、整机退出或旧ModelInvoker费用恢复；无真实provider、Gateway/SDK、ACP或权限turn，未证明公开入口并发可达性。统计是投影，不将synthetic19/8写作真实usage或实付。

root `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-stats-migration-race-yU7mjP` finally清理；c966d1确认不存在，0afa9c精确ps父及八子PID无输出/exit1。全部exec终止，无残留session。补现有M13.b.2/X05持久确认及UNI-06并发，不新增/关闭P-heading；28项open、原始15门禁、未完成/未通过/未验收、goal active，ACP十一门禁/部署历史限制保持。

收尾：首次六文档patch因issues H1预期不符整批拒绝、未写入；读取实际标题后正确应用。040128直接文本检查exit0：六文档均含25513，407本地文件链接missing0/trailing0，P-heading28，原始门禁15行/各3列，M13.b.2/X05原行含本轮，59个mjs全部README登记。5986de C diff --check exit0（目录untracked，不能单凭此代替直接文本检查）；efc2da HEAD保持44440c9fd23eacc73d0826e662f746bd28da5aa1。原工作树生产/测试等既有dirty状态保留，本轮仅C证据/文档写入。

## 2026-10-19 图片 completed run 的独立 Gateway 正常重开

上一轮同活跃Gateway图片防重为progress，HEADa86b4f仍44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮只扩展C [inline image probe](real-gateway-inline-image-probe.mjs)受限--gateway-reopen，要求--completed-replay。在同一轮真实红图turn及live同图/键序/换图验证后，await原WS/server.close与local.dispose，才起独立新进程createLocalGateway/真实GatewayServer/WS Client/RemoteGateway，读取原run/events/公开usage与modelUsage，再同图submit与换图conflict。原父probe仍活以运行透明proxy/SSH和比较文件；故是原Gateway实例正常关闭及独立新Gateway，不是整宿主进程退出、crash、断电或自动重挂。没有用直接JSON解析代替新Gateway查询，也没有人工补旧run/事件/费用。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-inline-image-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-inline-image-probe.mjs --completed-replay --gateway-reopen
```

语法7316fa exit0。首轮session55856/父20690/SSH20787，00a748 running；ff975d打印原run已完成但仍running，继续同handle至b41ce0明确exit0，没有按观察窗口另启执行或新增失败轮。生产配置沿上轮：固定64x64红PNG320bytes（蓝323bytes只用于改变content冲突）、attachment.bytes省略、custom model显式image能力、Router/stats启用、tokenSaver/autoOrchestrate/retry关闭、title null/suggestions false、read_file可用但实际无工具调用。真实provider仍Qwen兼容服务，非官方OpenAI。

本轮唯一真实Chat Completions POST HTTP200，回答Red，wire usage4169input/2output/4171total；run completed/revision8/lastSeq7，公开usage/modelUsage及原生stats同4171。生产receipt requestLogIdbdc153de-e0ca-4ad9-820b-0062c7bc61b8/provider requestIded00f66b-3f6f-47cd-b94d-a4423cd15a57/logical c-real-inline-image:model:1，success/responseComplete=true/accountingKeys=[]，request结构和response原文完整等proxy，图片payload正文精确等fixture。stats恰1/attemptId66168c66-749d-4586-8fed-bfe4e49513b0/status completed/usageSource provider、cost .0020875/built_in_estimate，非实际支付；role heuristic不推真实委派。该4171与旧93034同值不代表旧请求重放，UUID/临时目录及本轮真实首POST各自独立。

原实例仍活时，独立生产transcript reader20842读取19entries、diagnostics/replayDiagnostics=[]/write0/文件不变，唯一success result/replayUsage/terminal completed operation ledger同4171；四个历史/commit/request镜像的图片正文相同。live重复input和仅attachment键序变化均精确重放7durable事件，content换蓝图conflict，新增POST/receipt0，原run/events/公开stats/transcript/raw全文不变。7事件是本轮真实记录，不能将旧54126的8条事件数套入此轮。

正常关闭原Gateway实例后，独立新Gateway PID20845实际connect新WS，完整读取原run、7durable事件、usageSnapshot、modelUsageSnapshot。父进程将子进程返回的四份完整对象与关闭前分别deepEqual，均一致（不仅比较token总量）。新Gateway同input重提精确重放相同7事件，content换蓝图返回唯一conflict；操作前后run/events/两个公开统计对象在子进程内也deepEqual。子进程global fetch防发送计数0、titleCalls0、注入invocation stage/append计数均0；父proxy确认新增真实POST0。故没有为“恢复”另发模型、重计费用或补审计收据。拦截计数是防调用观察，成功值来自生产Gateway/RunRegistry/原生stats文件，不是固定返回fixture。

独立Gateway结束后父进程再次核对transcript、stats.jsonl及全部既有invocation receipt文件原文与关闭前相同，原父sink append Promise数量不增；原Gateway run/事件没有被新实例更新。本格没有读取新Gateway的完整本地ModelInvoker settlement，也没有让旧operation重新进入stdio recover：正常completed RunRegistry duplicate短路已足够重放。原生产业务ledger冷读发生在dispose前，不能将其描述成重开后再次recover owner；新Gateway读到同durable run与stats不等于旧prepared WeakMap账恢复。源码RunRegistry94-108冷refresh和211-234 accept内容比较、InProcessGateway889-917 duplicate短路与此观察一致；持久统计与业务owner仍各自核对。

范围：把正常图片防重从同活跃实例推进到独立Gateway正常重开，补M12.a.2/X04、M13.b.2/X05及X12相邻重放/冷查询的局部证据。未补crash/unknown owner reconciliation、旧ModelInvoker settle或跨重启一次费用确认、所有M11 source/revision、upload/路径resolver/工具图片/Responses Gateway图片、SDK Query/ACP十一门禁或部署。不能由本轮正向覆盖既有retention缺笔、取消空usage或unknown失败。28项open/原始15行、未完成/未通过/未验收、goal active保持；仅C probe及六文档写入，无生产/测试/共享dist/build/安装/构建/部署/commit/push。

清理：8f878d通过test确认打印root /var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-gateway-image-AGfHY7已不存在；8f2198精确ps父20690/SSH20787/reader20842/新Gateway20845均无对应PID（exit1），session55856已terminal，无活跃等待handle。

收尾检查：3924ca最终probe语法exit0、c20faf C范围diff --check exit0；因C为untracked，f11269另直接检查六文档全文，399本地文件链接缺失0/行尾空白0、28 P-heading、15原始gate rows且三列结构稳定、58 mjs全部README登记。原M12.a.2/M13.b.2/X04/X05/X12五行均同步55856实际局部证据，未将原始失败判定改成通过。b03752 HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；get_goal active。本轮为独立新Gateway正常重开图片run的真实进展，未重跑全套测试/构建/部署，也没有重复无变化ACP/环境空探测。

## 2026-10-19 已完成图片 run 的同图重放与换图冲突

上一轮Gateway正常inline图片为progress；HEADbf3092仍44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮扩展C既有[inline image probe](real-gateway-inline-image-probe.mjs)的--completed-replay，补附件内容是否参与同runId防重的直接证据。相同活跃Gateway/同WS，先完成真实红色PNG turn，再同input重提、仅重排attachment对象key、仅改变attachment.content为有效64x64蓝PNG；后续不通过新runId执行蓝图。冻结/比较的是实际调用前后数据及持久文件，不由成功读取或相同token数单独推防重。未调用文件摘要工具，不要求或打印checksum。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-inline-image-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-inline-image-probe.mjs --completed-replay
```

首语法a66f78 exit0。首执行session83788/父18308/SSH18323，a03dd8 running，继续同handle至bef90a exit1；真实红图turn唯一HTTP200/run completed rev8/seq7/4171tokens、独立reader18374读19entries/四处payload相同。相同input及attachment键重排的两次重放已与durable事件精确deepEqual，但probe之后误要求蓝PNG编码大小同红PNG，实际蓝323bytes/红320bytes而断言失败，尚未提交蓝图冲突请求，不能称该轮conflict已测。未把压缩大小差异判产品缺陷或隐藏首失败。

修正--completed-replay模式从最初红图turn即省略可选attachment.bytes，保留旧默认模式bytes不变；这样后续蓝图只变content，不把声明大小不匹配混入请求。蓝/红均有效64x64 PNG，大小323/320，不声称同字节数；未修改生产代码或把蓝图编码伪造成红图。最终session54126/父18531/SSH18551，871bbd running，继续同handle至b8ae68明确exit0；Node22.23.3。两轮是独立真实首turn，不将相似4169输入token或同run字符串当同次调用；后续三次提交防重验证属于最终这一轮。

最终唯一真实POST /v1/chat/completions HTTP200，实际回答Red.，raw/标准run/原生stats/公开usage-modelUsage/独立冷业务replay及ledger一致4169input/3output/4172total。run completed/revision9/lastSeq8；production receipt requestLogIdbfcb979f-8703-4a6a-accc-565e32aae765/provider requestId2d35ce23-e328-4d2e-82ad-6cce0d77762e/logical c-real-inline-image:model:1、success/responseComplete=true/accountingKeys=[]。raw request结构/response原文仍完整等proxy，image_url part恰1/正文等红PNG。stats恰1、attemptId8f688116-25be-4f1d-8f41-b84d02c5bfdf/status completed/usageSource provider，cost .002089/built_in_estimate，非实付；role heuristic不推实际委派。独立reader18606读20entries、read/replay diagnostics=[]/write0/文件不变，唯一success result与terminal/completed ledger同4172；四处image镜像payload同红PNG，省略bytes后历史也不含该可选字段，不作为缺媒体大小的产品问题。

完成后公开run_events返回8条durable event。原input structuredClone重提与仅attachment对象key反序重提，各返回精确相同8事件（含原timeline/block身份及完成用量），与durable.events.map(event)完整deepEqual，没有重新调用模型。蓝图变更仅attachments[0].content，其余input包括name/mime/可选bytes省略均保持，返回唯一error/code conflict/message Run c-real-inline-image already exists with different request material./recoverable true，未调用蓝图模型、未生成蓝图业务turn。recoverable字段仅为响应内容，不推换runId安全重做未知效果。

三次后续提交后显式检查provider posts仍1、receipt append Promise计数不增加、run full deepEqual、run_events full deepEqual、公开usageSnapshot/modelUsageSnapshot full deepEqual；transcript、stats journal及所有原receipt文件原文逐字保持。由此补正常completed图片run的幂等重放/异内容冲突，不是旧M13 settlement去重、未知效果reconciliation或所有并发情形正确。没有检查进程断开重连、替换Gateway、异常退出或路径/upload引用文件在接纳后改变，不能把inline正文参与比较外推为可变文件内容已绑定。

源码复读InProcessGateway889-917：accept比较成功且duplicate时直接读取runRegistry.events逐条yield后return，位于1414后附件组装前；冲突被映射error/conflict。3078-3095 serializeRunRequestMaterial排除runId/interactionBinding/telemetry，其余executionInput递归stableSerialize、对象key排序，包含inline attachment.content；RunRegistry211-234在持久mutation/refresh中比较requestMaterial，不相等即conflict。这里使用现有生产比较算法，不另外计算或请求SHA-256。上述静态责任边与真实同图/键顺序/换图观察一致，但不证明M11 source/provenance全链或M17 owner核对通过。

范围/门禁：M12.a.2/X04正常媒体内容身份、X05业务防重与统计不重复，以及X12相邻客户端重放可见性获得局部证据；原15门禁及28项open/未完成/未通过/未验收、goal active保持。不新增P-heading，也不把正常防重当取消/unknown或durable accounting持久确认修复。无upload生命周期、路径resolver/工具图片、Responses Gateway图片/官方provider SDK/Query、ACP十一门禁、旧ModelInvoker settle恢复、crash/部署。仅C probe及六文档写入，未修改生产/测试/共享dist/build、未安装/构建/部署/commit/push。

清理：6afe7b/6be159分别确认最终root /var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-gateway-image-cAS5uV及首root /var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-gateway-image-7eGlwp不存在。4cab97精确ps父18308/18531、SSH18323/18551及reader18374/18606均无对应PID（exit1），两个handle明确terminal，无活跃运行。

聚焦收尾：54f506最终probe语法exit0、0938a2 C范围diff --check exit0；C为untracked，d9b060直接六文档检查393本地文件链接缺失0/行尾空白0、28 P-heading、15原始gate rows、58 mjs全部README登记，M12.a.2/X04/X05/X12四原始行已同步54126。d9b060整体exit1仅因新增表格检查误按带空格分隔符期待4段，实际首尾管线格式不同；1a6bab改按实际管线分隔检查，15行均三列/无坏行、exit0，未为检查器错误改写验收表。ad3f6a HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。goal仍active，本轮为正常附件身份/防重的新增证据，不关闭未知效果、持久结算、ACP或部署门禁；未为文档重复真实provider或全套验证。

## 2026-10-19 Gateway inline 图片真实 turn 与冷业务汇总

上一轮图片reference直接组件实测/归档为progress，HEAD09f411仍44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮沿原M12.a.2/X04缺口，把正常图片发送推进到实际Gateway公开WS submit_turn，而非重复直接ModelRuntime。新[real-gateway-inline-image-probe](real-gateway-inline-image-probe.mjs)只在C目录；固定64x64红色PNG320bytes经系统sips从本地BMP生成。使用Gateway支持的inline image attachment {type:image,mimeType:image/png,content:base64,bytes:320}，无path/uploadId，不调用上传生命周期，不要求或输出文件摘要。真实Qwen Chat Completions兼容服务，经自有SSH及原样HTTP proxy旁录请求/响应；Router enabled/原生stats、tokenSaver和autoOrchestrate关闭，custom model显式multimodal text/image，retry0，title provider返回null、suggestions false。允许read_file避免既有空tools兼容反例，prompt明确不使用工具；实际事件无tool调用且只有一POST。

createLocalGateway→真实GatewayServer/GatewayWsClient/RemoteGateway→生产GatewayAttachmentTurnComposer/Session/默认stdio装配→Router/ModelRuntime。未注入agentLoopFactory或重写事件，独立生产operation ledger读取证实业务终态持久化；未旁录每条stdio帧，不由默认配置单独宣称所有transport排空已验收。caseRoot作为PILOT_HOME/项目及invocation存储，finally恢复原环境，不写用户home或共享构建。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-inline-image-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-inline-image-probe.mjs
```

初版语法3365cf exit0。首session29975/父14807/SSH14822，41051c running，继续同handle至8ea4f4 exit1：真实POST /v1/chat/completions HTTP200，run completed/revision8/seq7、usage4169input/2output/4171，receipt1。失败发生在最后cold.images.length预期1实际0；此前唯一请求/receipt请求结构及响应逐字一致、图片payload、标准raw usage、run/公开stats/models/原生journal、独立cold replay/terminal ledger用量4171与只读断言已通过，但未打印完整UUID/冷reader PID，不回填最终轮身份。首probe只读取entry.message.content，漏掉批量messages/request结构；此为探针字段预期错误，不登记图片持久丢失或媒体引用恢复缺陷。32eb6e确认首root已删除。

修正cold reader遍历实际entry结构并输出每次image/media_reference出现位置（媒体引用若存在则读取正文），对实际payload比对，不按镜像出现数推逻辑消息/调用数。最终session93034/父15132/SSH15151，d749a7 running，继续同handle至76ee88 exit0。没有隐去首轮失败，也没有以重复真实请求补造首轮未打印的证据。实际cold结构四处均image，没有media_reference；因此不以“可能是媒体引用”的初步假设作最终结论。

最终唯一HTTP200/唯一receipt，wire usage4169/2/4171，原样request的image_url part恰1/data URL正文精确等固定PNG，attachment对象调用前后序列化相同。receipt.requestBody与proxy request JSON完整deepEqual，responseBody与proxy旁录逐字相同。production requestLogId2595ec6b-252f-477a-a4e0-1c01588f3abe/provider requestIdc95ee2de-1bc8-47d5-89ec-e81381c22cc6/logical c-real-inline-image:model:1，outcome success/responseComplete=true/accountingKeys=[]。公开assistant_text_delta与assistant_block均Red，是同一文本流及结束块，不计两次生成；run completed/rev8/lastSeq7/result turn_completed/finishReason completed/usage同4171。WS事件仅turn_started/input_accepted/model_request_started/model_selection_changed/assistant_text_delta/assistant_block/turn_completed，未走permission分支；本格不替代权限取消/双结果的既有反例。

原生stats恰1，invocationId c-real-inline-image:model:1/attemptId862c6f2c-cdf6-4c94-b6a6-33821bbfcab5，status completed/usageSource provider、4169/2/4171。公开usageSnapshot scope=session/requests1/input4169/output2、modelUsage同4171。cost .0020875/built_in_estimate，非实际支付；role subagent是启发式，未发生实际委派的证据。stats原文在cold读取前后不变，raw receipt顶层没有accountingKeys不否认结构化统计已落盘。没有查询原/新ModelInvoker settle，不把这些统计当旧费用恢复。

独立child15197使用生产readTranscript/replayTranscriptEntries/SessionAgentLoopOperationLedger，读19entries、read/replay diagnostics=[]、writer计数0、transcript全文前后不变。唯一turn_result success/usage4171，replayUsage同4169/2/4171，operation recover terminal/completed/usage同4171。image payload在entries.1.messages.0.content.1、entries.1.runtimeCommit.input.0.content.1、entries.8.request.messages.0.content.1、entries.15.messages.0.content.1四处均为320bytes/image/png/同fixture正文；这是消息、commit镜像及模型request/后续消息记录中的结构位置，不能称四次独立用户输入、四次提交或四次provider调用。probe完整遍历仅用于定位/比对，不把read diagnostics为空扩大为所有Context/provenance不变量通过。未实际重开Gateway或重新执行旧run，原宿主cold读取时仍活，是只读独立业务冷投影，不是异常退出恢复。

源码直接读RemoteGateway submitTurn原样stream submit_turn；InProcessGateway1414-1429在接纳turn时合并attachments/上传lease并调用prepareAttachmentTurn，GatewayAttachmentTurnComposer1-95/195-270在inline image content/mime时生成base64 image block，返回blocks输入；TranscriptEntry75/JsonlTranscriptWriter106/188等明确有messages数组。最初猜测gateway/protocol.ts、ports.ts与gateway/InProcessGateway.ts不存在（cfa50d/18cecd），745161定位实际protocol/types.ts和client/InProcessGateway.ts后才读取；3100d5不存在src/channel但定位ChannelAttachment在gateway/protocol/types.ts，不以猜测路径失败作为入口缺失证据。

范围：本轮补真实Gateway inline image→canonical/provider bytes→原生stats/业务run/独立冷ledger的正常链，M12.a.2/X04/M13.c.1/X05局部正向。未核对所有M11 source/revision/provenance或全ContextStore内部写入，也没有source映射字段断言，不能关闭opaque/热切换缺陷。非media_reference文件输入、非upload生命周期/路径resolver、非工具图片、非Responses Gateway图片、非官方provider/SDK Query/ACP十一门禁、crash/跨重启旧settlement/费用恢复或部署。真实provider调用权限仍仅本审计；无生产/测试/共享dist/build/安装/构建/部署/commit/push写入。28项open/原始15行、未完成/未通过/未验收、goal active保持。

清理：9db409确认最终root /var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-gateway-image-vEheV9已不存在；首root /var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-gateway-image-kQykvH由32eb6e确认已删除。3db0ce精确ps父14807/15132、SSH14822/15151、最终reader15197均无对应PID（exit1），首cold reader PID未打印、不声称按PID查过它。两个exec handle明确terminal，无活跃等待。

归档聚焦检查：c7fa03最终probe语法exit0，1074b5 C范围git diff --check exit0；因C为untracked，be42ac另直接检查六文档全文，387本地链接缺失0/行尾空白0、28个P-heading、15原始gate rows、58个mjs全部README登记，新证据标题恰1处，原M12.a.2/M13.c.1/X04/X05四行均含实际93034。587fed复核HEAD不变；旧“无真实附件联验”的当前source覆盖行已收窄为固定图片直接/Gateway inline已测、其他组合未验。get_goal保持active，本轮是实际公开Gateway图片链与冷业务证据的progress，不修复/关闭现有产品反例、不新增通过门禁；无全套测试/构建/部署。

## 2026-10-19 图片 reference 物化后的双协议真实请求

上一轮retention/clear竞争为progress。本轮HEAD9457a6仍44440c9fd23eacc73d0826e662f746bd28da5aa1，C目录untracked状态00870c保持。原M12.a.2/X04明确缺真实媒体/provider联验，本轮新增[real-media-reference-wire-probe](real-media-reference-wire-probe.mjs)，只写C文件。fixture为64x64纯红BMP经系统sips转换PNG，320bytes；base64正文保存在隔离临时文件。固定非秘密fixture，无外部图片下载/用户附件。深冻结request/prepared/messages，调用生产finalizePreparedModelRequest→materializeMediaReferences，再调用生产ModelRuntime.stream；显式指定两协议、关闭request/stream retry，各只一POST。两实际请求通过自有SSH转发至jinan40的Qwen3.5-27B兼容服务，不改原始响应，不冒充官方OpenAI服务或SDK。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-media-reference-wire-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-media-reference-wire-probe.mjs
```

初版语法12a0f1 exit0；首执行session23435/父40092/SSH40111，123c08仍running，继续同handle至45bda8 exit1。初版未给custom audit provider显式multimodal配置，捕获调用错误却先读不存在的receipt，最终ENOENT遮蔽原错误，未打印fetch数或原error；不能把本次ENOENT本身当审计落盘故障、真实HTTP失败或产品新问题。按源码validateModelRequest→assertContentSupported先于beginInvocation，custom provider默认为text-only。修正fixture配置显式multimodal.input=[text,image]，并在读receipt前输出mediaCallStatus诊断，保留首失败记录，不以重跑覆盖历史。

独立不联网归因对照12ce97 exit0：生产parseModelConfig对同audit/Qwen3.5-27B默认multimodal.input=[text]；ModelRuntime.stream收到image抛ModelRequestError/unsupported_modality/Model does not support image input.，events=[]、fetch0/stage0/append0，三计数显式断言。该对照为首轮text-only前提提供可复现解释，不回填首轮当时未打印的字段；它不是重新发送真实图片请求，也不说明上游不支持图片。源码parseModelConfig200-238/312-359明确跨provider名字匹配不自动启用image，需配置显式opt-in。

最终真实运行session22714/父40463/SSH40480，f5e4fa仍running，9d8086 exit0；Node22.23.3。启动fixture宽高64/64/PNG320bytes。两格materialization diagnostics=[]、产image/source base64/data逐字等fixture/mime image/png/bytes320/detail low，原冻结request/prepared序列化在物化及真实调用后均保持。provider request内不含临时media path或preview [C image fixture]，不是把占位文本当图片发送。检查图片part恰1、data URL正文逐字相同/detail low；receipt.requestBody与实际fetch request JSON结构完整deepEqual，receipt.responseBody与实际response clone原文逐字相同。未对响应SSE做重写，不通过旁录补账。

Chat Completions：唯一POST /v1/chat/completions/HTTP200，wire图片part type=image_url/image_url.url=data:image/png;base64,.../detail low。文本实际Red，raw usage prompt104/completion2/total106，唯一标准usage104/2/106完整对应；events request_started/message_start/text_delta/message_end/usage，无error。production receipt requestLogId5f815a12-2572-4bce-b6f5-39a31b5d14f4/provider requestId1865f398-d281-4054-baa6-85d22d344de8/logical openai:model:1，outcome success/responseComplete=true/accountingKeys=[]。独立child40516只读同receipt完整deepEqual、读取前后文件不变，父进程再次检查原文不变。

Responses：唯一POST /v1/responses/HTTP200，wire图片part type=input_image/image_url=data:image/png;base64,.../detail low。raw input102/output64/cache0/total166，唯一标准usage102/64/cache0/166完整对应；events request_started/message_start/text_delta/usage/message_end，无error。实际输出为英文分析，明确识别solid block/bright vivid red，但在It looks处截断，恰达到本probe的maxOutputTokens64；不能把它当一词回答任务成功或完整生成。probe未单列终帧内部status/incomplete_details与finishReason，不从达到上限独立推本次终态映射bug，既有Responses终态反例另保留。production receipt requestLogId6ef9b49a-83de-44bd-ad18-9c260af55fd3/provider requestId81561f89-57da-449e-940b-bbd239bbf257/logical openai-responses:model:1，outcome success/responseComplete=true/accountingKeys=[]。该responseComplete指传输收据完整，非生成或任务完成；独立child40524同receipt完整deepEqual、文件前后不变。

源码定位：首次猜测src/model/runtime/streamModel.ts不存在（f3985f），后d49547定位src/model/streaming/streamModel.ts；a6bd40对events.ts猜测无文件，实际Responses stream54明确text_delta.text，未据不存在路径作实现缺失。复读modelRequestAssembly1-85，53物化prepared.messages、返回新request；materializeMediaReferences1-121读取base64文本、clone并替换image；OpenAI request287-305及Responses request178-201映射图片到对应part。这里只给该固定图片与直接生产组件组合局部证据，不证明真实M11 owner/revision/source-to-receipt、ContextStore应用、完整Loop/Session/Gateway附件链或tool result图片路径。深冻结对象不是运行ContextStore，源输入不变不能扩大成全Context验收。

本格补M12.a.2媒体格式/X04请求投影及M13.b.1标准usage的两个真实协议窗口；未运行Router/onAttemptAccounting/ModelInvoker settlement、原生stats、turn/session聚合、费用或cold owner reconciliation。raw receipt顶层accountingKeys空不等于否认其他路径有结构化stats；cold reader只是独立文件读取/JSON解析，不是生产ledger或旧settlement恢复。无图片URL拉取/PDF/audio、多图/错误内容、真实Gateway权限/SDK/ACP十一门禁、官方provider、crash、部署证据。不新增或关闭28项P-heading，原始15门禁/未完成/未通过/未验收、goal active保持；只C probe/文档写入，无生产/测试/共享dist/build/安装/构建/部署/commit/push。

退出后cleanup c77743/dc0412分别确认最终root /var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-media-reference-ZN8Lev与首轮root /var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-media-reference-3Bnpw3均不存在；7ebcb6精确ps父40092/40463、SSH40111/40480、readers40516/40524均无对应PID（exit1），两个运行handle均已terminal。没有重复真实provider请求仅为更多绿色输出。

续接归档收尾：3028e6复核HEAD不变、get_goal active，未重新发送provider请求。README已登记新probe入口，原始completion M12.a.2/X04及coverage细分/X04行同步22714实际范围，未仅添加顶部通知。最终语法4352ed exit0、C范围git diff --check de0631 exit0；C为untracked，bab7a8另直接检查六文档全文：379本地文件链接缺失0/行尾空白0、28个P-heading、15原始gate rows、57个mjs全部README登记、新证据标题恰1处，两个原始媒体gate行均已含实际session22714。此为归档完成与范围同步的progress，不是产品修复、全范围验收或goal complete；未为静态文档重复真实provider/全套测试/构建/部署。

## 2026-10-19 retention 压缩与 clear 的独立进程竞争

上一轮SDK主动abort真实证据与六文档归档为progress；本轮HEAD1025d1仍44440c9fd23eacc73d0826e662f746bd28da5aa1。coverage UNI-07明确仍缺clear竞争，本轮仅扩展既有[stats-retention-lock-probe](stats-retention-lock-probe.mjs)的--clear-competition，不重复真实provider反例。新模式保留同一生产collector/独立compactor/cold reader，将writer的observe替换为公共collector.clear；旧append模式行为保留但本轮未重跑。全部数据为隔离临时目录的synthetic seed12tokens与过期sentinel，retentionMs86400000。compactor仅在真实锁已持有、读取journal后、临时文件写入/rename前受控暂停；不修改生产源码、不绕过生产锁算法。父进程显式控制释放先后，不将此交错称自然故障或实付账。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/stats-retention-lock-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/stats-retention-lock-probe.mjs --clear-competition
```

语法c227ba exit0。执行session4808/父34820，1d3d37输出两格完整结果但仍running；继续同handle至dd907b明确exit0，无新增失败轮/重启。每格writer先构造生产collector，父进程随后加入过期sentinel触发另一个collector构造时真实compaction；compactor暂停后再决定释放顺序。

控制格overlap=false：compactor34831先释放并退出，disk仅retained-seed/10input+2output=12tokens。随后writer34830调用clear，耗时0.29212499999999864ms，返回时lockStillHeld=false、diskIds=[]、snapshot requests/input/output/cost均0、models=[]、session缺失。独立cold34832读相同空journal，global/model/session完整等writer；冷读前后文件不变。compactor先前快照仍12是clear之前的观察，不冒充clear之后另一个存活实例已更新。

竞争格overlap=true：compactor34845保持锁与旧journal快照暂停，writer34833调用clear，耗时123.77650000000003ms，返回时lockStillHeld=true、diskIds=[]、内存global全0/models=[]/session缺失。这证实clear在锁仍被别的进程持有时已完成空文件写入。父进程随后释放compactor，真实rename写回retained-seed；独立cold34846读到requests1/10input+2output=12tokens，与compactor完整global/models及seed session记录一致，cold读取前后文件不变。父进程直接断言writer空/最终cold旧记录重新出现，非仅源码推测；无新observe、provider或模型发送。writer已退出，因此不能声称它随后自动刷新为12，观察的是其返回快照与之后冷投影不一致。

源码复读src/router/stats/TokenStatsCollector.ts235-248 clear、259-274 append、310-333 prune/compact及335-359锁：clear先清本地data/recent/retainedRecords，再尝试withRetentionJournalLock截断文件；锁25次重试失败后直接writeFileSync空文件。compaction已在锁内读出current/retained，稍后write临时文件并rename，故本地已清空的journal可被旧快照写回。实测123.8ms是调度/等待整体耗时，不宣称固定25ms deadline。旧append覆盖反例和本clear反序现象共同说明同一锁失败fallback缺乏串行保证，不将二者混作同次请求、usage重复发送或新provider账。

调用范围核对：首次路径猜测src/router/runtime/RouterRuntime.ts与src/http不存在，rg c96ada exit2，不以该失败声称无调用点。后续01f3c7在实际src/router、src/cli/createLocalGateway.ts、packages/sdk/src/client.ts检索clearStats/stats.clear调用无匹配；这只限定检索范围，不证明全仓没有别名/动态消费者或公开管理入口。故本格是生产collector公共方法的组件行为，非Gateway/SDK/HTTP用户操作已复现，不新增第29个P-heading，不把clear政策未定直接定级。归既有M13.b.2/X05持久统计及UNI-07/生命周期释放的补充反证，clear竞争从完全未测收窄为这个显式交错已测；失败回滚、不同配置/自然频率、migration中断及完整release仍未验。

补实际类型/装配：a4014f再次猜测RouterUsageObserver/ProjectRouterRuntimeBundle旧路径不存在，随后8fb098定位src/router/usage/RouterUsageObserver.ts与src/cli/ProjectRouterRuntimeBundle.ts；ad1922复读observer1-55，其RouterStatsPort仅Pick observe/snapshot/flush/dispose加可选estimate/session/model查询，不暴露clear；dispose调用stats.flush/dispose及sessionUsageCache.clear，没有stats.clear。95e356复读bundle54-95的默认createRouterRuntime与shutdown委派。该cache清空不能混为collector journal clear，更不能因运行到生产collector方法推默认公开入口已可达。

退出清理：ca061f通过test确认root /var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-retention-lock-MVy566已不存在；85203e精确ps父34820及六child34830/34831/34832/34833/34845/34846均不在，exit1为无对应PID。只查本次已知进程，无活跃exec handle。无provider/Gateway/ACP/crash/旧ModelInvoker settlement/部署，cost0源于synthetic记录无价格、legacy_unknown，不是实付零费用或历史费用恢复。保持28项open/原始15行、未完成/未通过/未验收、goal active；只写C探针与六文档，不改生产代码/测试/共享dist/build，不安装/构建/部署/commit/push。

归档收尾：最终probe语法f6bf6b exit0，C范围git diff --check 07cd17 exit0；C为untracked，故0d06b0另外直接检查六文档全文，371本地文件链接缺失0/行尾空白0、28个P-heading、15原始gate rows、56个mjs全部README登记、新标题恰1处。a3dab3核HEAD不变；get_goal仍active，本轮为新增clear交错证据的progress，不新增通过项。旧append模式本轮未重执行，既有失败/SIGKILL历史未删除；ACP实现和生产修复/部署仍是验收前提，未重复空环境探测。

## 2026-10-19 SDK 权限回调等待中的主动取消终态漂移

上一完整轮正常Responses SDK/Router统计7445tokens为progress，goal仍active，既有28项open/原始15门禁/未完成/未通过/未验收保持。本格补生产SDK自身主动abort，与先前RemoteGateway外部取消后Query继续消费终态、旧unknown重放及应用callback抛错分别保留。只扩展C [matrix](real-gateway-permission-matrix-probe.mjs)，新增受限--responses-sdk-abort要求responses-sdk-query及router-stats；新[helper](responses-sdk-permission-abort-probe.mjs)由matrix在真实permission与receipt append完成后调用，不能独立运行。callback使用显式应用gate等待，释放后正常返回deny，不注入callback错误/取消signal，不改Gateway/SDK/stdio生产实现。Router enabled，默认Gateway/Session/native stdio装配、真实Qwen Responses兼容服务，标题/suggestion/tokenSaver/autoOrchestrate关闭，caseRoot隔离PILOT_HOME，provider retry0。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/responses-sdk-permission-abort-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --responses-protocol --responses-identity --responses-sdk-query --responses-sdk-abort --receipt-identity --include-usage --case=deny --router-stats
```

Node22.23.3；两个语法检查c4067e/6050b8 exit0。真实执行session53480/父PID28200，首54d0ad仍running；12ef56已打印完整观察但仍running，继续同handle至90e891明确exit0，不能把提前输出当进程退出。首轮完成，无新增失败轮。独立业务reader PID28434。探针断言覆盖abort后已知aborted、pending清空、工具0、raw/wire相同、stats/公开tokens、冷文件只读、Gateway终态回调前后完整相同及迟到allow=false；SDK最终failed、callback signal false及两工具error结果是打印观察与源码解释，不冒充专门断言已通过。

取消前Gateway run running/rev51/lastSeq50，permission requestId2700874e-e39d-467d-b7fe-f3d95754c347，toolCallIdcall_8531d6f33bc74369/input value audit-request。真实canUseTool调用一次，context.signal.aborted=false、SDK transport open、submit未settled、工具0。await生产Query.abort("c-responses-sdk-permission-abort")通过开放连接发送abort_turn并收到{ok:true}；随即Query.result()为{status:"aborted",reason:"c-responses-sdk-permission-abort"}。再观察100ms，transport已close，callback signal仍false、submit/正在进行的next仍等待，pending=[]，Gateway run已aborted/rev54/lastSeq53，turn_completed/finishReason aborted_streaming/usage={}。这里100ms仅是观测窗口，不称应用回调会永久挂起或自然用户UI已复现。

随后显式release应用callback gate并正常返回deny；10s Query.close兜底未触发，submit自然settled。callback signal仍false（外层finally Query.close之前）。SDK wrapper观察permission_decide被调用时transportClosedAtCall=true，本地抛PilotDeckError/code transport_error/retryable true/message Gateway WebSocket is not connected.，没有成功发出或消费deny。正在进行的Query.next抛错，由matrix记录client_stream_error；Query.result()此时变为failed/相同transport_error。已映射消息未向应用yield permission.requested或result，因为next在yield该permission之前await handler。Gateway run在callback结束后与上述aborted完整deepEqual，pending仍空、迟到公开allow返回{delivered:false}，工具始终0、provider始终只有一POST。SDK本地failed不是durable业务重新失败，更不是unknown已确定失败或可重做依据。

复读生产packages/sdk/src/client.ts1175-1253/1331-1345/1729-1736/1774-1804及transport.ts241-243：abort设置terminalSeen/done/finalResult并close transport，但未abort内部controller；close()才会abort该controller。permission context.signal取此内部controller；handlePermission await应用handler之后未复查done/terminal，继续request permission_decide。transport.send在socket不open时本地抛transport_error；next catch只有!terminalSeen时才把transport错误映射unknown，abort已置terminalSeen=true，所以走failed分支覆盖原aborted。这是SDK自身abort与在途next的局部终态变化，不是旧turn_completed无条件映射completed的另一因果，也不是callback显式throw后的permission_callback_error。未修改生产实现，不新增第29个C问题。

唯一真实/v1/responses HTTP200，provider已完整成功，3523input/69output/cache0/3592total。production receipt requestLogIdc776666c-5bf7-48ee-b372-471ef9ff4403/provider requestId3df54411-dacb-494b-a1d7-fcbe079ccc11/logical c-real-permission-deny-2:model:1/attempt1，outcome success/responseComplete=true/accountingKeys=[]；receipt.requestBody与proxy request结构相同，responseBody与proxy字节相同。原生stats一条completed/provider，attemptIdab2dbbd7-0aa8-4652-a517-673ef7d77a52/logical同上、usage3592；公开usageSnapshot aggregate input/output及modelUsage total同实际用量。cost .0018650000000000001/costSource built_in_estimate，是估算而非实付；role启发式subagent不推实际委派。callback结束前后stats原文不变。没有旧ModelInvoker settle查询，不由raw receipt顶层缺结构化字段否认stats已保留用量。

独立新进程使用生产readTranscript/replayTranscriptEntries/SessionAgentLoopOperationLedger，读取73entries、read/replay diagnostics=[]、write0、文件前后不变。唯一标准usage3592；唯一turn_result aborted/usage{}/turns0，replayUsage{}；operation recovery为terminal/cancelled/usage{}。这是已知取消的原始业务历史，只读冷查询，不是unknown/crash、副本shadow replay或重新执行，也不是启动替换Gateway恢复权限。raw/stats有用量与业务汇总为空分别成立，沿用取消用量P1/M13.c.1/c.2/X05。

同一toolCallId的tool_call seq64，receipt92ac3d79-4be4-40c1-8cdd-5bbeb46d4690/commit operation84da01ab-ba96-45fb-94eb-1f42ea6e3225；两个isError=true tool_result分别seq68/receipt1017ae58-9ba5-48b0-868f-69e2f364caf1/operation2b9d3740-a78d-49d1-9d2b-6cf4cc40286f及seq69/receiptfe804b7b-f991-4b79-9fdd-031ac54243ab/operation91625edf-22cd-45ea-9ea8-0c55729a9406。两独立持久提交为已有配对问题的相邻观察；本模式未运行Context validator或下一turn，不将其他格动态Unpaired回填为本格执行。read/replay diagnostics为空也不等于该工具配对已通过Context验证。

范围：新增真实SDK主动取消/本地结果稳定性及已知3592tokens的统计与业务分层；未测ACP adapter/client/十一门禁、官方OpenAI服务/SDK、其他provider、默认自动恢复、未知效果owner reconciliation、旧ModelInvoker结算恢复或部署。保持28项open及原始15行，整体未完成/未通过/未验收、goal active。无生产代码/测试/共享dist/build/构建部署/commit/push写入，未为更多绿色输出重复provider运行。

退出后精确PID检查02b17e未见父28200/reader28434（ps exit1为两PID均不在）；续接cleanup f3e3a2通过test确认本次打印root /var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/c-real-gateway-permission-matrix-c4YiX0已不存在，case deny-2-0PvIVo随root清理。没有由精确PID检查泛称所有系统进程均已清理，无活跃执行handle。

归档后聚焦检查：matrix语法0910e9、新helper语法b1aaf2均exit0；git diff --check 1cc035 exit0（C当前为untracked，因此另用65544f直接检查六文档全文）。直接检查364个本地文件链接缺失0、行尾空白0、P-heading28、原始gate rows15；56个mjs均在README登记，新证据标题恰1处。HEAD a08270仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只补六文档/注册helper，没有为文档归档重跑provider、测试全套、构建或部署。当前get_goal active，新增证据为progress，未把失败门禁改成通过或完成。

## 2026-10-19 Responses SDK 启用 Router 的逐笔统计对照

上一完整goal回合新增SDK正常deny证据为progress；随后自动续行在工具前被中断，没有新增执行或状态。当前get_goal仍active，HEADf8be05仍44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮补上轮明确未覆盖的Router enabled组合，不重复disabled模式、不据7468历史补作当前统计。

仅扩展C[既有matrix](real-gateway-permission-matrix-probe.mjs)：router-stats遇Responses只允许独立responses-sdk-query，保留deny/identity/include-usage及其他模式互斥；统计断言按Responses input_tokens/output_tokens读取。SDK新增断言session scope/request2/实际token总量；首工具身份及终帧输出仅缩减打印字段，原SSE、生产调用、断言不变。启用原生Router、stats且显式关闭tokenSaver/autoOrchestrate；自有caseRoot设为进程PILOT_HOME，finally恢复环境，stat journal不读写用户home。标题null/suggestions false、合法工具输出、真实provider retry0，其余Gateway/Session/default stdio、生产Query callback/transport和冷reader沿用。

复读RouterRuntime760-812（finally选择本attempt provider usage、observeRequest及onAttemptAccounting相同attemptId），RouterUsageObserver18-55（原生collector/cache装配与dispose）；不把observer记录视为旧ModelInvoker结算恢复。本格没有读取或修改共享dist/测试/生产代码，也没有用统计重建助手消息或再次执行工具。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --responses-protocol --responses-identity --responses-sdk-query --receipt-identity --include-usage --case=deny --router-stats
```

语法1224b4 exit0；执行session77792/父25552，41a9b7/dcf0b0仍running，沿同handle至c9d58f exit0，首轮完成无失败运行；Node22.23.3。真实两/v1/responses POST HTTP200：首3521input/84output/3605total，次3716/124/3840，合7237/208/7445/cache0。首raw requestLogId0e42c507-6464-45e3-a342-cdde099a7bf7，次5e256a02-c11d-4044-b3e3-7b52bd106c19，logical c-real-permission-deny-2:model:1/2、attempt1；各success/responseComplete=true、请求结构等proxy、响应逐字等旁录、顶层accountingKeys[]。两个response.completed内部status均completed，response.id resp_a1c156aa994eedc1/resp_9e069e854ad523ad。

首工具itemId a445c5d9c3dd827a：added53/arguments.done71/item.done72，流call_83dd8a32f9c4bc09贯穿pending/工具start、finish/续接function_call/output/冷transcript；终快照和离线生产parser取另一chatcmpl-tool-999e4cc94a46a775，沿用身份政策待裁定。Query canUseTool一次、input value audit-request-2026-10-19、requestId7e43786d-fc2c-48dd-984f-d11e27892121/session web:c-real-permission-deny-2/run同名/signal未abort。生产permission_decide deny/reason C Responses SDK audit denial，响应delivered=true，工具执行0；SDK恰一个result、status completed/finishReason completed、usage7445，Gateway run completed/rev186/lastSeq185/同usage。这里completed仅表示完成处理拒绝，不是工具成功。

原生stats两记录均completed/provider usage，invocation分别model:1/2，attemptId分别81aea24d-0220-4e85-b26b-36b1b22bd9a6、9ff699c7-3e6b-4691-9835-f9b3ef9ad056，精确等两wire usage。费用分别.0018865、.0020440000000000002，合.0039305，costSource均built_in_estimate，非provider美元实付；role subagent为原heuristic标签，不推真实委派。Query.usage scope=session、requests2/input7237/output208/cost.0039305，modelUsage同session/模型7445/requests2/cost；二者完整深等RemoteGateway相同公开投影。不同于旧disabled格的project0/models空，但两格为独立请求和配置，不能把7445说成对旧7468的恢复或补账。

独立collector PID25766从同stats文件冷读，两records精确等原磁盘记录、公开aggregate（排除内部perModelUsage）与Gateway深等、完整models深等，文件前后不变。运行时原Gateway仍活，未关闭/重启原Router或查询旧prepared settlement；证明正常持久统计可读取，不证明异常退出/写中故障/旧结算可恢复。

独立transcript reader220entries/read和replay diagnostics=[]/全文不变，标准usage seq77/214分别3605/3840，唯一turn_result success/turns2/7445、replay同7445；tool_call seq79与tool_result seq85各1/流ID一致/isError true。operation terminal seq217/outcome completed、request-efebc694-75aa-4bc7-8edb-332963bbfcb2/stream-axwh6uzefhv/lastAppliedSequence206，生产ledger recover terminal/completed/result同7445。没有sidecar帧被动旁录，本格只称默认stdio装配及原生operation持久链，非捕获所有协议帧或旧operation reconciliation。

584300退出后精确ps父25552/collector25766无输出exit1；8a2f79确认打印root KV4DAc不存在，同probe前缀临时目录空。执行已terminal，finally关闭Query/client/server/local/自有SSH，未触碰其他进程。原始SIGKILL/失败证据与shadow新aborted/旧incomplete结论完整保留，本格没有crash、取消或恢复，不取代它们。

结论：新增真实Responses+生产SDK+Router enabled正常deny的逐笔统计、公开投影与业务冷汇总局部正向。M13.b.1/c.1/X05与UNI-06仅补此固定场景；已有retry粒度、取消空汇总、持久确认/retention、A-USAGE-001和旧settlement恢复门禁仍失败。ACP十一门禁、官方provider/SDK与部署缺口不升级、不重复无变化空探测。28项open、原始15行保留、整体未完成/未通过/未验收、goal active；仅C脚本和六文档，无生产/测试/公共协议/shared dist/install/build/deploy/commit/push。

最终校验31dedb probe node --check exit0，2cf4ed限定C的git diff --check exit0；187673六文档356本地链接/缺失0/行尾空白0/P-heading28/原始门禁15行；c0009f HEAD不变。实际运行session77792已terminal，无待轮询句柄；不重发成功provider请求、不运行无关全套测试。当前为新增真实正常统计证据的progress，验收缺口继续保留，goal active。

## 2026-10-19 Responses SDK Query 权限拒绝与两类用量视图

上一goal回合迁移/四场景/UNI证据为progress，本轮get_goal仍active，HEAD8ef08b仍44440c9fd23eacc73d0826e662f746bd28da5aa1。最初拟补Responses身份，但当前文件复核发现session13628已有完整逐帧/pending/续接/冷transcript联验，故没有重复该旧模式，改补未有的Responses SDK Query权限消费链。memory registry无C条目，不采用memory事实。

只扩展C[既有matrix](real-gateway-permission-matrix-probe.mjs)独立--responses-sdk-query，要求responses-identity/deny，沿用其receipt/include-usage及互斥限制。生产createQueryWithTransport接实际GatewayTransport WebSocket，旁录原事件，Query.next实际调用canUseTool；回调先在probe gate等待，允许外部只读listPermissions和已append收据核对，然后返回deny，由生产handlePermission发送permission_decide。未替换生产SDK/Gateway行为、未另发allow/deny裁决。原Gateway/Session/default stdio/真实Responses/provider sink/独立冷reader复用，Router disabled、title null、suggestion false、合法工具fixture，retry0。

复读Responses stream全体1-310（尾部asRecord helper另见既有覆盖）；SDK client1120-1238、1535-1590、1745-1804、2731-2764，types648-663；createLocalGateway1397-1398，InProcessGateway2335-2343，ProjectRuntimeRegistry1265-1328/ensureRouterConfig1539-1568，ProjectRouterRuntimeBundle54-91。Query.next1198-1215先handlePermission再返回映射消息，result保存终态usage；usage在服务声明usage_snapshot时直接读公开统计，不以最新终态回退；Registry从router.stats读session，否则回退project aggregate，modelUsage则读相同stats接口。三个猜测的src/session与src/agent/session Registry路径不存在，不计覆盖，随后rg --files定位实际src/cli文件。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --responses-protocol --responses-identity --responses-sdk-query --receipt-identity --include-usage --case=deny
```

语法7b0fbe exit0；执行session36272/父14781，fe09e2/e15948仍running，沿同handle等到cbe8f9 exit0，首轮完成、无失败provider执行。实际两Responses POST HTTP200，首3519input/85output/3604total，次3715/149/3864，合7234/234/7468/cache0；两个response.completed内部status completed，response.id resp_ae2c925270889201/resp_8c8fe6277e3d9c8e。完整生产raw receipt requestLogId f552317f-c122-4ec7-bb08-8b11d2b13e9d与75911384-7812-4c7e-8d6e-27d0864d24d6，logical c-real-permission-deny-2:model:1/2、attempt1，success/responseComplete=true；请求结构等proxy、响应逐字相等，顶层accountingKeys[]。输出过长被工具截断，未将未显式可见的UUID/字段转录；exit0及已见冷汇总保留，后续仅缩减SDK观察和最终摘要打印，不为输出调整重发provider。

真实首工具item added seq62/itemId bc4d0a20b2031cbd/call_9d266346dcdc1f8a，delta63-71/done72/item.done73同itemId，call_id贯穿pending、工具start/finish、续接function_call/output；completed快照为另一chatcmpl-tool-9e611211c63ed54b，离线生产parser也取快照ID，未改运行身份或重放快照。沿用既有兼容身份责任待裁定，不新增产品问题。

SDK回调恰1，toolName audit_tool/input value audit-requested-by-user/requestId4e3cba01-b948-43b6-a33c-3dfe98ee7b09、session web:c-real-permission-deny-2/run同ID、signal未abort。生产SDK发送deny/reason C Responses SDK audit denial，实际响应delivered=true；工具execute0，工具start/finish各1/finish false，第二模型明确报告permission_denied。SDK iterator恰一个result，Query.result为completed/finishReason completed/usage7468，与Gateway turn_completed、durable run和两raw已报告量逐字段一致；completed表示turn完成处理拒绝，不代表工具成功。

Query.usage返回scope project/request0/input0/output0/cost0、costSources空；modelUsage返回project/models[]，二者完整深等同scope RemoteGateway公开usage/modelUsage投影。Router统计在本格显式关闭，不能将这些0解读成provider未消耗、美元实付为0或SDK丢失终态usage。源码表明两API有不同事实来源；本轮只是补生产SDK在该固定配置下的实证，不自动新增P-heading、不称权威结算成功或所有启用Router路径都空。

独立生产reader246entries、read/replay diagnostics=[]、全文前后相同；标准usage seq78/240分别3604/3864，唯一turn_result success/turns2/7468，replay同7468；tool_call seq80与tool_result seq86各1/同流ID/isError true。operation terminal seq243/outcome completed/request-541bfeb1-11b2-4cd2-bd23-7f17386fd132/stream-v6uafiqsvko/lastAppliedSequence232，生产ledger recover terminal/completed/result同7468/permissionDenials同流ID。reader只是只读恢复，不启动新Gateway或调用旧ModelInvoker settlement；不把它称crash/权限pending恢复。

清理743e32确认父14781不在，bd88a7确认同probe前缀临时目录为空。首目录清点8f511a因多一个右括号SyntaxError未执行，已纠正，不作产品失败。1341bc宽SSH模式看见15037/父14982，随后685499确认两PID均已不存在；与本轮14781无归属证据，不将其当自有泄漏、未发信号干预。本轮自有SSH由finally await stopProcess；无活跃exec会话。

结论：Responses正常deny推进至实际生产SDK Query回调/结果、真实usage与冷ledger一致；公开统计空值必须与业务usage分开，不能据其直接扣费或宣称无消耗。M12.a.2/M13.c/X04/X05原行补局部证据，仍有retry/取消/未知操作/持久确认、A-USAGE-001及其他provider/官方SDK门禁；ACP十一门禁和部署缺口无新证据，不重复空探测。28项open、原始15行保留、整体未完成/未通过/未验收、goal active。只C probe/六文档，无生产/测试/公共协议/shared dist/构建部署/install/commit/push。

收尾校验47f72f最终probe node --check exit0；2b89ce六文档350本地链接/缺失0/行尾空白0、P-heading28/原始15行；500704限定C的git diff --check exit0，724831 HEAD不变。实际get_goal仍active，不调用complete。打印缩减未更改provider请求/断言，不为格式重发；本轮为新增真实SDK/provider消费链和门禁同步的progress，无活跃等待句柄。

## 2026-10-19 统计迁移独立进程与四场景 UNI 续审

上一goal回合在源码读取后被中断，没有写入新结论或动态结果，按no-progress续行；本轮get_goal确认active，HEAD60d374仍44440c9fd23eacc73d0826e662f746bd28da5aa1。先完成前格72032收尾归档：fffcf3对所列自有PID无输出/exit1，03486d确认打印的原临时root UyVgEG不存在，6d6c42确认六文档334本地链接/缺失0/行尾空白0/P-heading28/原始门禁15行。shadow只由finally删除，路径未打印、未独立核验，不扩大清理结论；原始SIGKILL/失败记录不删改。

本轮复读TokenStatsCollector1-381/421-525/605-649（constructor、observe、query、flush/clear/dispose、append/retention/lock、聚合和旧格式迁移），RouterUsageObserver全体1-55、sessionUsageCache全体1-33，RouterRuntime204-228/1048-1080及usage调用位置。观察器36-37支持显式注入stats/cache，否则在Router scope创建；40-47分别委派cache与stats，49-52先flush/dispose再clear cache。cache只存最后一次usage引用、按session有界替换；不是历史累计账、不从stats冷恢复。collector.snapshot/modelUsage返回复制；sessionSnapshot/hourly/recent存在直接引用或浅复制，不能笼统称所有查询隔离，尚未在本轮证明业务消费者会修改它们。flush为空、append best-effort及retention超时fallback均沿用既有证据，不因重读关闭持久确认门禁。

仅扩展C内[既有统计脚本](stats-schema-cold-read-probe.mjs)的互斥--legacy-migration。每格自有临时router目录内stats.json为主候选、父目录router-stats.json为备用；两笔显式synthetic记录各8tokens，使用固定不同startedAt以检查排序，无provider/Router/Gateway请求。独立Node进程直接构造生产TokenStatsCollector，然后另一个进程冷重开；断言global/session/model总量、requestLog精确内容、journal逐行、备份文本与文件清单。没有复制真实费用账来冒充迁移验收，也没有改生产文件。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/stats-schema-cold-read-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/stats-schema-cold-read-probe.mjs --legacy-migration
```

语法9ebcfa exit0；执行54eec6/父11115 exit0，首轮完成，无失败执行；Node22.23.3。八个独立collector进程全部正常退出，结果：

| 模式 | 初读/冷重开PID | 统计结果 | 文件与候选行为 |
| --- | --- | --- | --- |
| primary | 11125/11132 | 2requests/16tokens；first再last，纠正源中反序 | 主文件完整移至stats.json.bak，备用原文保留，journal两条 |
| fallback-invalid-primary | 11133/11134 | 2requests/16tokens，同精确内容 | 主候选为语法坏JSON并原文保留；备用迁移至router-stats.json.bak |
| existing-jsonl | 11135/11136 | 原journal仅first/1request/8tokens | 两旧候选原文/原名均保留，不追加迁移、不重复计数 |
| empty-primary | 11137/11138 | 0requests/0tokens，session缺、models空 | 合法空sessions/requestLog主候选被备份；备用两笔原文仍在，未尝试；默认append-open生成空JSONL，冷重开仍跳过备用 |

所有格第二进程完整投影深等首次（排除PID），journal与文件清单不变，备份/未迁移候选逐字等原输入。empty-primary是候选优先级/可发现性边界，不从0推provider无用量、不自动定为新产品缺陷；需owner明确主候选合法但空时是否应继续fallback，以及空JSONL是否代表已完成迁移。原始备用历史并未被删除。39db5d在退出后独立确认打印root SrOj8j不存在；无live session。未覆盖迁移并发、写中断/SIGKILL、备份rename失败、retention混合或旧ModelInvoker settle，不能将正常迁移改记跨进程权威结算恢复。

四场景表更新范围：启动缺失有schema/Router构造反例；断连有真实usage/receipt/业务终态分层；主动卸载有flush无补写及registry/owner反例；替换有正常冷统计与已落盘后整Gateway crash对照。本轮只新增迁移四格，其余均标既有证据，撤销“lock/迁移完全未运行”“真实count完全未执行”的过时总括；count实际仅兼容服务405回退和受控交付取消，不是精确计数成功或官方provider SDK验收。

跨组只读刷新：D/README19/23/31/43/78-79及[原生写后Host crash独立归档](../D/artifacts/host-crash-after-native-write/fresh-process-query.json)全文：Host14977 SIGKILL，builtin/nativeWrites各1、effect23bytes，一次permission，resultReceipt/turnReceipt0，旧operation incomplete，projection跳过未完成assistant，trace incomplete/缺producer end，子14984 exit0；归档明确不主张fsync/断电或立即EOF drain。该工具效果证据补X12 owner边，不替代C真实Qwen用量/receipt，不把“没有turn_result”解释为没有外部副作用。B/README125/309/315/317/371及[物化复现说明](../B/reproduce-sidecar-materialize.md)1-95：默认Loop复制prepared失去host绑定，额外原对象公开port对照不修复默认路径；沿用B-X04-001与C已有绑定/取消门禁，不重编号。A/issues51的A-USAGE-001仍open，E/README16/30/132/136保留unknown、投影、SDK entity缺口；本轮只是读取现存归档/台账，不称重跑这些组或共同签认。

UNI-01–08逐门新增当前证据判定见coverage：明确stats/cache owner和写入/查询/释放、迁移来源与冷读；raw audit、统计投影、业务ledger、tracking各有不同职责，不能凭同JSONL格式或共享类名认定重复权威或统一通过。统一实体SDK/所有业务接入仍缺，D/E证据继续阻塞；两来源同sink的既有局部对照不提升全范围UNI-08。28项仍全部open，原始15门禁、ACP十一门禁及部署限制保持，整体未完成/未通过/未验收，goal active。仅C脚本/六文档写入，无生产/测试/公共协议/shared dist/build/install/deploy/commit/push。

收尾：7bf4d0限定C的git diff --check exit0；705a96验证六文档344本地链接/缺失0/行尾空白0，但计数正则错误地只识别二级heading和独立ID单元格，报P0/gate0并exit1，属于校验命令错误、不是台账删除。按实际`### [P]`及带描述的首列修正后27626b exit0，28项和原始15行逐项保留。64c001精确列出的本轮父/八child PID无输出exit1，39db5d确认root不存在；11bd4a HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，无活跃exec句柄。仅补新mode及文档，没有为校验重复provider或旧probe矩阵，也未触碰其他组。

## 2026-10-18 无旧 result 的 incomplete 恢复取消保存 aborted

上一轮已有result commit拒绝覆盖为progress，本轮补没有旧result的真实crash窗口。HEAD11a87b仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只扩展C[辅助脚本](cold-terminal-stdio-recovery-probe.mjs)允许incomplete取消、按原history有无turn_result分别核对结果冲突/新增保存；[restart probe](real-gateway-permission-restart-probe.mjs)新增--cold-stdio-host-replay依赖cold-stdio-recovery。未从历史删result，也未改原文件：实际Gateway在完整production raw receipt及stats落盘、permission等待时SIGKILL，自然留下无turn_result的history，再复制全文至隔离shadow JSONL。

shadow生产Jsonl writer恢复末sequence/entryId；生产TurnRunner使用原accepted_input唯一user内容及原session/turn/run/operation，禁标题/artifact扫描；真实stdio的capabilities response交付生产client前触发host abort。原operation ledger从原history恢复且writer只读。先在相同ledger做真实正常新握手拒绝对照，再执行shadow host取消；关闭writer后readTranscript并用新生产ledger冷恢复副本，观察结果与operation是否一致。该组合绕过Gateway admission/RunRegistry，不能称默认Gateway自动恢复可达。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/cold-terminal-stdio-recovery-probe.mjs
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-after-append --cold-operation-recovery --cold-stdio-recovery --cold-stdio-host-replay --retry-interrupted --sdk-interrupted --router-stats-crash
```

语法c17b3f/0b0174 exit0。执行session72032/父PID46639/chunk24ed30 exit0，首轮通过无失败执行。原Gateway46670被SIGKILL，replacement46691，cold host46708/正常恢复stdio46709/host replay stdio46717，后两均exit0/signal null。真实唯一Qwen HTTP200为3474input/28output/3502total；完整production success receipt a90e8c53-c22b-4ce1-85be-9e478906ef41/provider request c28065f3-22bb-4225-bddc-3b0cbb04e9f5/logical c-real-permission-restart-run:model:1，request/response逐字匹配proxy、responseComplete=true/pending0/accountingKeys[]。stats唯一attempt2032f12d-ce4e-47e8-ab39-20459fd0d634/status completed/usageSource provider，3502tokens、cost .001779/built_in_estimate（非实付）；替换前后公开usage/modelUsage完整深等、stats全文不变。role subagent为既有启发式标签，不推真实委派。

原transcript28entries/start1/accepted1/operation terminal0/turn_result0，read diagnostics[]；标准usage3502保留，replayUsage{}并有Skipping durable message for incomplete turn警告。ledger原身份重复/换request均incomplete、错run无记录；原request-064788a0-e5e7-4693-9a11-35583be92396、stream-f5hio7hmabs、instance后缀eps2hcf1hkr。正常新stdio query request-4d5819e0-633e-43fe-8236-f987ca58c81e/instance6rdnrf3hgec/新generation，recover1后明确拒绝重做，无result/events。

shadow host取消格同样只有hello/capabilities请求/2响应，在capabilities交付前abort，recoverCalls0，execute/cancel/module_call/start/accept/terminal/模型/工具0。生产TurnRunner无异常返回aborted/aborted_streaming、原session web:c-real-permission-restart/turn c-real-permission-restart-run、usage{}、turns0、permissionDenials[]、startedAt=completedAt=2026-10-18T11:20:49.697Z，公开events为turn_started/input_accepted/user_prompt_submitted/turn_completed，终态仅1。

shadow writer close后readTranscript为30entries，在原28基础仅追加turn_started、turn_result；accepted-input由原commit恢复而未重复追加。新增turn_result完整深等返回aborted，runtimeCommit receiptId23d27b73-13ca-433e-bd96-5826218423af/operationId c-real-permission-restart-run:result/owner transcript/input为同aborted。新生产Session ledger从副本完整entries恢复仍state=incomplete，diagnostics[]；没有agent_loop_operation_terminal与之配套。说明在该组件组合中，取消恢复等待可保存确定aborted业务结果，却未核对/关闭原operation。原history无旧result commit，因此上一轮payload conflict保护不适用于此窗口。

原文件始终只读：原transcript28entries/无turn_result且全文不变，ledger writes0，原Gateway run running rev8/seq7→replacement interrupted rev9/seq7；SDK handoff后Query及runs.result仍result_unknown/recovery、runs.get interrupted。原7事件重放/异内容conflict、历史permission delivered=false/tool0、新POST0，run/events/transcript/receipt/stats不变；不能把shadow新aborted说成原Gateway生产history已被写入或SDK已返回abort。

结论限定为生产TurnRunner/writer/真实stdio在真实crash history隔离副本上的状态分歧，补现有unknown P1/X12责任边，不新增P-heading；默认Gateway自动重接可达性、实际原owner reconciliation、旧费用结算恢复、自然写中crash/ACP/部署仍未验收。原始15行/X12同步、28项open、整体未完成/未通过/未验收、goal active。仅C脚本及六文档，无生产/tests/build/deploy/install/commit/push修改。

## 2026-10-18 恢复取消经 TurnRunner 被既有 result commit 拒绝覆盖

上一轮直接runner恢复取消返回aborted为progress，本轮追至host结果保存，避免把潜在影响推成实际持久污染。HEAD006565仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只读[TurnRunner](../../../../src/agent/turn/TurnRunner.ts)190-335/450-585：loop返回经remember进入finalize，再由sessionEventRecorder.completeTurn保存。[recorder](../../../../src/agent/session/AgentSessionEventRecorder.ts)479-491以turnId:result调用commitTranscript；[commit实现](../../../../src/agent/runtime/context/CommitReceipt.ts)58-89先查writer.queryCommitEntries，原payload不等则拒绝，不能仅凭runner返回aborted推断已保存。

仅扩展C[辅助脚本](cold-terminal-stdio-recovery-probe.mjs)hostTurnReplay模式及[retry probe](real-gateway-retry-usage-probe.mjs)受限--cold-stdio-host-replay（依赖已有unknown/abort模式）。在独立replacement读取真实unknown原transcript后，将全文复制到自有临时shadow JSONL；生产JsonlTranscriptWriter恢复末sequence/entryId，生产TurnRunner使用原accepted_input唯一user内容、同session/turn/run/operation、原messages为空，关闭附属标题及artifact扫描。真实stdio在capabilities交付前abort；原业务ledger从原history恢复且writer只读。副本允许生产host保存路径真实运行，但不动原文件、不伪造reconciler或旧known result。副本finally close/读取后删除。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/cold-terminal-stdio-recovery-probe.mjs
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --kill-retry --reopen-after-kill --cold-stdio-unknown --cold-stdio-unknown-abort --cold-stdio-host-replay
```

语法7a5e13/bb1093 exit0。session93464/父PID45444，首观测d4fff9仍running，继续同handle至fe496f exit0，首轮通过，无失败执行。原stdio45471被SIGKILL；replacement host45511/正常恢复child45515/直接abort child45517/host replay child45518，后三均exit0/signal null。原真实Qwen HTTP200两笔：首11490/6/11496实际交付并进入标准usage；第二11563/81/11644仅proxy上游旁证，在gate中kill后释放。首finish/DONE受控移除以触发continuation，不能写成自然网络故障。

首receipt96938658-0657-4c70-89bb-1ba702549723/logical c-real-gateway-retry-usage:model:1/attempt1/incomplete/responseComplete=false/http200/1564response bytes/46544request bytes，request结构深等wire、response逐字等交付文本。第二pending7f914386-41ea-42ab-aa35-76b884dac501/attempt2/46911request bytes/无response或usage，stage success初值不等完成；原Gateway dispose后stage2/append1/receipt1/pending1/settlement0，sidecar final0、无第三POST。

原transcript24entries/read+replay diagnostics[]，唯一turn_result error/agent_invalid_state/Sidecar stdin is not writable/turns0/usage{}，replayUsage{}；唯一operation terminal=result_unknown/TRANSPORT_INTERRUPTED、request-505cb3af-7858-4ef9-be2f-43c3de855dce、stream-gm06z03ojlv/lastAppliedSequence9。公开run仍completed/revision14/lastSeq13/model_error/usage{}。正常新握手recover1拒绝重做；直接abort格recover0返回aborted/usage{}/turns0且原unknown不变，复验上一轮边界。

新增host replay格真实stdio sentMethods精确hello/capabilities/response2，capabilities交付前abort后recover0；execute/cancel/module_call/start/accept/terminal/模型/工具0。生产TurnRunner公开events只有turn_started/input_accepted/user_prompt_submitted；结束抛Error/Commit operation payload conflict，无return result、无turn_completed。shadow JSONL关闭后实际readTranscript为25entries，原24entries基础仅追加turn_started，turn_result仍唯一原error、完整深等不变、diagnostics[]。accepted input被原accepted-input commit恢复而未重复追加；result commit用既有turnId:result核对新aborted payload时冲突，因此没有新aborted turn_result。原ledger仍完整unknown，未被该host返回/冲突改写。

该格是原transcript完整副本上的生产TurnRunner/writer/stdio组件组合，尚非默认Gateway自动恢复入口；不能把shadow新增turn_started说成原生产历史重复写，也不能声称未知效果已被核对。原真实WS同run/同input仍精确重放13条历史事件，异message同run单conflict，oldRun/afterRun完整深等、原transcript字节不变/24entries/read diagnostics[]，原receipt/pending完整deepEqual、replacement新增POST0/exit0。原Gateway正常dispose，kill仅原sidecar。

结论：在本次已有相同turnId:result收据的真实history中，commit门禁阻止恢复取消的aborted覆盖旧error，收窄上一轮潜在影响；不修复原unknown被降级为普通error的既有P1，也不关闭费用/旧pending恢复。缺旧result、不同commit身份及真实Gateway自动重接仍缺证据，不能移记为通过。原始15行/X12同步，28项open、整体未完成/未通过/未验收、ACP十一门禁/部署保持、goal active。仅C脚本和六文档，无生产/tests/build/deploy/install/commit/push修改。

收尾eb2be3确认六文档327本地链接/缺失0/尾随空白0/P-heading28/原始15行，9dee55所列自有PID无输出exit1，aa8ba0确认原探针已打印临时目录uScNhS不存在。shadow目录由辅助脚本finally删除，路径未打印/未独立核验；不混称已独立核验所有路径。session93464已terminal，未重复成功provider请求；其他dirty改动保留。

## 2026-10-18 恢复握手取消绕过原 unknown 核对的返回值边界

上一轮持久unknown新握手默认拒绝为progress，本轮聚焦同一恢复路径的取消顺序。HEAD939aa5仍44440c9fd23eacc73d0826e662f746bd28da5aa1。重读[migration](../../agent-runtime-migration.zh.md)141-173：X12原owner核对未知效果；X11 unknown不伪造确定终态。[client](../../../../src/agent/modules/transport/agentLoopSidecarClient.ts)611在ledger.recover前检查host abort，1464-1480的abortedResult返回同session/turn的aborted/usage{}/turns0；入口319/325也有提前取消分支。本轮只动态验证真实握手capabilities交付边界，不将其他位置列为已测。

仅扩展C[辅助脚本](cold-terminal-stdio-recovery-probe.mjs)可选abortAfterHandshake，及[retry探针](real-gateway-retry-usage-probe.mjs)受限--cold-stdio-unknown-abort必须cold-stdio-unknown。原真实retry-kill/reopen链保持，独立replacement用同一份只读生产ledger/原history先执行正常真实stdio拒绝对照，再起第二实际CLI子进程。第二格在connection.receive拿到真实capabilities response、记录后且yield给生产client前同步触发host AbortController；没有伪造响应或更改ledger。观察recover调用数、wire、返回值、原unknown/文件，最小model/tool仍为触发即抛fixture。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/cold-terminal-stdio-recovery-probe.mjs
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --kill-retry --reopen-after-kill --cold-stdio-unknown --cold-stdio-unknown-abort
```

语法dba565/7f5992 exit0。session48758/父PID42531/chunkb94a91 exit0，首轮通过，无失败执行。原sidecar42559被SIGKILL，replacement host42591/正常恢复child42594/受控取消child42738，后两均exit0/signal null。两真实Qwen/v1/chat/completions HTTP200：首11490/6/11496实际交付usage，第二11563/72/11635只在proxy上游完整旁证，gate中kill后释放；首finish/DONE受控移除触发continuation。无第三POST，无工具或其他副作用执行。

首receipt18c41750-f49f-473e-8d8b-0bdd75c42740/logical c-real-gateway-retry-usage:model:1/attempt1/outcome incomplete/responseComplete=false/http200/1564response bytes/46544request bytes，request结构深等wire、response逐字等交付文本。第二pending889e1bfc-357b-4907-ac91-1652657c61b3/attempt2/46911request bytes、response缺/usage空；stage success初值非完成。Gateway dispose后stage2/append1/receipt1/pending1/settlement0、sidecar final0保持。

原transcript24entries/read+replay diagnostics[]，标准usage11496保留，唯一turn_result error/agent_invalid_state/Sidecar stdin is not writable/turns0/usage{}，replayUsage{}。唯一operation terminal=result_unknown/TRANSPORT_INTERRUPTED、request-1c4fe1cd-2270-41dd-9abe-a2afdebc3288、stream-ottku3bsog/lastAppliedSequence9，instance后缀cath6vb9i28；公开run仍completed/revision14/lastSeq13/model_error/usage{}。正常新stdio query为request-2756d32a-9eff-4232-a9f1-b1b3f59802e8、instance后缀ym4cix65b7/实际新generation，recover1后Error/code null拒绝重做，events[]/无result。

取消格也是实际新stdio子进程/双向hello与capabilities响应，但在第二响应交付前abort后recoverCalls0；未产生operation query，不能列出或声称已验证该格query的新binding内容。生产runner无错误返回result type=aborted、stopReason=aborted_streaming、session web:c-real-gateway-retry-usage/turn c-real-gateway-retry-usage、usage{}、turns0、permissionDenials[]，startedAt=completedAt=2026-10-18T11:10:24.710Z，messages[]（本恢复fixture输入即为空）、events[]。wire sentMethods精确hello/capabilities，response2，无execute/cancel/module_call，start/accept/terminal/模型/工具0。未向原owner查询，因此该aborted不证明原未知效果已取消或resolved；直接复查原identity的ledger recovery完整深等unknown。

同replacement真实WS同run原input重放仍13条durable事件精确相等，改message单conflict，oldRun/afterRun不变；两恢复格后原transcript全文不变/read diagnostics[]，receipt/pending完整deepEqual，新增POST0，replacement exit0。原Gateway正常dispose，SIGKILL仅原sidecar；新stdio取消格没有创建业务terminal、没有写新的aborted turn_result。只读[TurnRunner](../../../../src/agent/turn/TurnRunner.ts)305-335可见公开runner return进入executionResult再finalize，但本轮未接入该真实调用链，不能据源码将潜在保存行为说成已复现。

结论限于恢复取消返回值与原operation状态分离：同原unknown正常查询拒绝，capabilities边界取消却未查owner直接返回aborted；仍无未知效果重做或持久污染证据。补既有unknown P1相邻责任边，不新增P-heading；后续须核对取消恢复等待与取消原operation的语义及实际宿主保存边界。首已报告11496业务汇总未补、第二pending/旧费用结算未恢复；ACP标准cancel/session load、TCP、自然故障及部署仍未验收。28项open、原始15行/X12同步、整体未完成/未通过/未验收、goal active；仅C证据脚本和六文档，无生产/tests/build/deploy/install/commit/push修改。

收尾90c919确认六文档317本地链接/缺失0/尾随空白0/P-heading28/原始15行；8096c9所列自有PID无输出exit1，d6ad36确认实际打印临时目录rzdMPA已不存在。session48758已terminal，未重复成功provider请求；其他dirty改动保留。

## 2026-10-18 持久 result_unknown 经真实新 stdio 握手拒绝重做

前轮crash/incomplete真实握手为progress，本轮推进X12的持久result_unknown分支。HEAD dfc416仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只读[client](../../../../src/agent/modules/transport/agentLoopSidecarClient.ts)610-650：recover=result_unknown时只向可选reconcileResultUnknown callback核对，未提供或无resolution则在execute前抛Error；不自动使用公开turn_result作为known terminal，也不在此分支调用ledger.reconcile。与运行中中断先写resultUnknown再reconcile路径（1021-1055）分开。初次shell通配定位不存在的real-gateway-unknown*导致exit1，随后按实际文件定位，未计覆盖或产品问题。

仅扩展C内[辅助脚本](cold-terminal-stdio-recovery-probe.mjs)接受result_unknown并校验对应拒绝文案；[真实retry探针](real-gateway-retry-usage-probe.mjs)新增--cold-stdio-unknown，必须reopen-after-kill、不得配next-run-after-kill。在原真实retry中受控移除首finish/DONE触发continuation、第二完整响应到proxy暂停时SIGKILL自有sidecar、释放响应；原Gateway正常dispose及独立新Gateway同run防重保留。独立replacement读取完整原transcript恢复生产Session ledger，再起真实stdio connection/CLI/runtime factory，以实际新request/moduleInstanceId/connectionGeneration查询原operation；model/tool为触发即抛的防调用fixture，无reconciler、无人工terminal/费用补账。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/cold-terminal-stdio-recovery-probe.mjs
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --kill-retry --reopen-after-kill --cold-stdio-unknown
```

语法7c9092/eb165b exit0。session57776/父PID41128，原sidecar41148，首观测e1cf2c仍running，继续轮询同handle后b05b57 exit0，未重启；独立replacement host41207/新stdio child41225 exit0/signal null。首轮通过，无失败执行。两真实Qwen3.5-27B/v1/chat/completions HTTP200：首11490input/6output/11496total，次上游11563/37/11600；首usage实际交付且进入标准事件，第二完整响应在proxy可见，但在gate中kill sidecar，不将上游旁证算已交付或恢复费用。

首receipt requestLogId39810812-487e-4154-9ef4-8fe94a97a072、logical c-real-gateway-retry-usage:model:1/attempt1/outcome incomplete/responseComplete=false/http200/responseBytes1564/requestBytes46544，request结构深等实际POST，response逐字等实际交付文本。第二pending5f5ba3ef-43a7-4777-9609-f0d331069795/attempt2/requestBytes46911/无response或usage；outcome success/completedAt=startedAt为stage初值，非成功确认。kill前后及Gateway dispose后stage2/append1/receipt1/pending1/settlement0、sidecar final0，无第三次POST。

独立冷reader原transcript24entries/read+replay diagnostics空/文件不变；标准usage唯一11496，唯一turn_result为error/agent_invalid_state/Sidecar stdin is not writable/turns0/usage{}，replayUsage{}。原operation terminal=result_unknown/TRANSPORT_INTERRUPTED、request-dbe7935a-b5a0-4b12-9fd6-d69abc9d03bd、stream-yiap02c8p4/lastAppliedSequence9，无result；生产ledger完整recover同unknown。公开run completed/revision14/lastSeq13/finishReason model_error/usage{}，此completed非成功回答。该unknown降级反例延续原P1，不新增编号。

新stdio query durable run/operation/turn均c-real-gateway-retry-usage，session web:c-real-gateway-retry-usage；实际新request-6658f209-e0bf-4483-adff-cf786978a93c，instance后缀avaqk56fioa→hehc4kru9dm、connectionGeneration亦不同。sentMethods精确hello/capabilities、response2、recover1，随后Error/code null/message=A recovered sidecar operation has an unknown terminal and cannot be safely re-executed.；events[]/resultAbsent=true/recoveryUnchanged=true，execute/module_call/start/accept/terminal/模型/工具0。原ledger通过只读writer恢复，未写terminal，query后unknown完整深等；transcript全文不变。这里直接调用runner，不经过TurnRunner，不能把此普通Error自动登记为另一个实际Gateway降级反例。

独立replacement真实WS旧run/afterRun逐字段等原run，同input重提精确重放13条durable event，异message同run单conflict；run/events及transcript均不变，read diagnostics空，原receipt/pending完整deepEqual，新增provider POST0/replacement exit0。此同run重提发生于RunRegistry，另起stdio探针才覆盖实际recover分支，不能把两条路径合称Gateway自动重挂或reconciliation。未执行新runId。

该局部正向补齐无reconciler时持久unknown真实握手拒绝重做，尚未核对未知效果/修正公开终态/恢复首已报告汇总或第二pending费用，亦非自然transport故障、TCP、ACP标准client/adapter或部署验收。首finish受控移除、第二proxy gate、自有sidecar SIGKILL均显式fixture，原Gateway不是SIGKILL；两真实发送不等于逐attempt费用账完整。原始15行/X12同步，28项open、整体未完成/未通过/未验收、goal active。仅C脚本及六文档，无生产/测试/构建/部署/install/commit/push修改。

收尾4e6f31确认六文档307本地链接/缺失0/尾随空白0/P-heading28/原始15行，a519b4所列自有PID无输出exit1，38d169确认本轮实际打印临时目录zqs7lj已不存在。session57776已terminal，未重复成功provider请求；保留其他dirty改动。

## 2026-10-18 整 Gateway crash 后 incomplete operation 的真实 stdio 拒绝重做

上一轮真实stdio已知terminal冷恢复为progress，本轮推进同一X12的异常退出分支。HEAD chunk4cfa85仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只读[client](../../../../src/agent/modules/transport/agentLoopSidecarClient.ts)610-650/704-749：握手完成后recover=incomplete会在execute发送前抛Error；executeStarted为false，不进入transport interruption reconcile，也不产生业务terminal。这与已知terminal返回及持久result_unknown恢复分支不同，不将三者合并称已恢复。

仅扩展C内[辅助脚本](cold-terminal-stdio-recovery-probe.mjs)为probeColdOperationStdioRecovery，保留terminal深等检查，新增incomplete分支观察失败/无result/events并复查ledger不变；[restart脚本](real-gateway-permission-restart-probe.mjs)新增--cold-stdio-recovery必须配已有cold-operation-recovery和append crash模式；matrix仅更新辅助函数名。真实原Gateway被SIGKILL后，独立原transcript冷reader恢复生产Session ledger，再启动真实生产stdio connection/CLI/runner，实际新request/moduleInstanceId/connectionGeneration查询同durable operation。没有人工补terminal、修改transcript或费用账；防调用的最小model/tool fixture与上轮一致。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/cold-terminal-stdio-recovery-probe.mjs
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-after-append --cold-operation-recovery --cold-stdio-recovery --retry-interrupted --sdk-interrupted --router-stats-crash
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-before-append --cold-operation-recovery --cold-stdio-recovery --retry-interrupted --sdk-interrupted
```

语法3d04a5/730052 exit0，matrix语法f2d8de exit0。append后session16395/父PID39177/chunkf957d1 exit0：原Gateway39199被SIGKILL、replacement39209、cold host39218/实际sidecar39219；append前session16004/父PID39674/chunk93815b exit0：cold host39719/sidecar39720。均首轮通过，无失败执行；新sidecar各exit code0/signal null，不能将其正常退出误写为原Gateway正常关闭。

| 阶段 | append后格 | append前格 |
| --- | --- | --- |
| 真实Qwen HTTP200用量 | 3473input/26output/3499total | 3474input/28output/3502total |
| requestLogId | b75b14e2-7bd2-4fb0-9362-8dfaea4f110d | 4e980340-1bed-4cb7-a292-f130b7c4add7 |
| provider requestId | 713f78bd-9b59-45f0-8bd1-39e70deef989 | f467cf88-da8b-4303-b67d-c8db3c0ff6f0 |
| 生产raw终态/占位 | receipt1/success/responseComplete=true/pending0 | receipt0/pending1/outcome占位success/responseComplete=false/无responseBody |
| 完整响应来源 | 生产receipt与proxy request/response逐字匹配 | probe-held append旁证与proxy逐字匹配，非生产receipt |
| 原transcript | 26entries/start1/accepted1/terminal0/turn_result0 | 28entries/start1/accepted1/terminal0/turn_result0 |
| 冷ledger/replay | incomplete/usage{} | incomplete/usage{} |

每格原真实provider POST仅1、logicalCall c-real-permission-restart-run:model:1；标准usage事件完整等对应真实usage。read diagnostics空，replay保留Skipping durable message for incomplete turn c-real-permission-restart-run.警告，不将该警告抹掉。append后原生stats唯一attempt c81743a5-880a-497b-ac8d-12f9a6e1bba1、status completed/usageSource provider/role subagent，usage3499、cost .0017755/built_in_estimate；替换Gateway公开usage/modelUsage全深等退出前投影，stats全文不变。该role为启发式标签非真实委派结论；估算非实付。append前未启用同stats模式，不能拼成同配置费用统计对照。

真实新握手两格均只发hello/capabilities、收2响应、recover1次，无execute/module_call/start/accept/terminal/模型/工具/write；resultAbsent=true、events=[]、query后仍incomplete、transcript与invocation全文不变。错误name=Error/code=null/message=A recovered sidecar operation is incomplete and cannot be safely re-executed.；这是直接runner拒绝，不是AGENT_LOOP_RESULT_UNKNOWN类型，也没有借此创建普通failed业务result。未通过TurnRunner重接此runner，不据该类型推断实际Gateway降级路径或新增P-heading。

两格durable run/operation/turn均c-real-permission-restart-run、session web:c-real-permission-restart。append后旧request-19746473-0a39-47a4-8ffd-a84cffaa8344、新request-a24fca2f-17a8-45d2-985a-f68232a36fa4；instance后缀uypvq5itdxe→4cmbils30fc，generation实际不同。append前旧request-a4eecf7e-d0b7-4321-ab7c-7d62e9cdc229、新request-a703fb34-209e-4ac4-a129-30c4906da96a；instance后缀78o5pcyqawg→94m2r40whz6，generation亦不同。原身份重复/换request直接查询仍incomplete，错run无记录。

替换Gateway真实WS/官方仓库SDK流程均继续通过原有断言：run running revision8/lastSeq7→interrupted revision9/lastSeq7，7条durable事件尾permission_request。SDK显式handoff后8条消息尾result_unknown，result()和runs.result均unknown/recovery，runs.get仍interrupted；普通GatewayWsClient iterator仍未呈现final unknown封套。旧binding stale、pending空、历史deny及迟到allow均delivered=false、工具0；同run重提不新增POST、异内容conflict，run/events/transcript/invocation不变。

本轮将“crash后incomplete在真实新握手是否会重做”由缺证收窄为已验证拒绝；业务reconciliation、pending审计恢复、旧ModelInvoker费用结算、跨重启权限、持久unknown terminal分支/TCP、自然故障与部署/ACP仍未验收。两格不同请求/配置，不拼成同一次崩溃前后状态；不从标准usage或probe-held响应人工补账。原始15行/X12主表同步，28项open、整体未完成/未通过/未验收、goal active。生产代码、tests、构建与部署只读，无install/build/deploy/commit/push。

收尾2d26cf确认六文档299本地链接/缺失0/尾随空白0/P-heading28/原始15行；34ffd2对所列自有PID无输出exit1，53314d确认本轮两已打印临时目录sARRf6/QOoIgH均不存在。两exec session已terminal，成功格不重复运行；保留其他dirty改动。

## 2026-10-18 真实 stdio 新握手后的已知终态冷恢复

上一轮为直接ledger API身份验证，本轮推进真实M17 transport路径。HEAD chunk75ad51仍44440c9fd23eacc73d0826e662f746bd28da5aa1；Node chunk379929为22.23.3。只读[生产client](../../../../src/agent/modules/transport/agentLoopSidecarClient.ts)235-253/610-650/1061-1078/1421-1463：factory接host ledger，实际hello/capabilities完成后recover，terminal直接返回且不发execute；durable operation允许新attempt request/binding。runner公开返回仅result/messages（同文件411-414），不能要求seedState在公开返回。

仅增加C内[cold-terminal-stdio-recovery-probe.mjs](cold-terminal-stdio-recovery-probe.mjs)并扩展[matrix](real-gateway-permission-matrix-probe.mjs)受限--retention-stdio-recovery（必须已有retention-ledger-identity）。独立原transcript冷reader持生产SessionAgentLoopOperationLedger，启动生产stdio connection + CLI真实子进程、生产runtime factory与最小model/tool防调用fixture。观察实际双向消息、recover完整入参及ledger start/accept/terminal；模型prepare/stream、工具executeAll触发即抛。必须实际新request/moduleInstanceId/connectionGeneration、durable五字段相同，完整result/messages深等原resolution、单turn_completed、无execute/module_call，writer计数0且transcript全文不变。未验证恢复后的下一turn checkpoint/seedState行为。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/cold-terminal-stdio-recovery-probe.mjs
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --router-stats --stats-retention-lock=control --retention-gateway-reopen --retention-completed-replay --retention-ledger-identity --retention-stdio-recovery
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --router-stats --stats-retention-lock=overlap --retention-gateway-reopen --retention-completed-replay --retention-ledger-identity --retention-stdio-recovery
```

初始语法669dda/6263cf exit0。首control session79548/PID37077/chunk1fe5ec exit1：真实3493/27/3520 +3540/23/3563=7083，cold host37128在result/messages已相等后错误断言公开result.seedState应等resolution.seedState而失败；该字段不在公开返回合同，删除此断言，保留失败不作产品缺陷。辅助脚本最终只声称result/messages相等。

修正后control session99329/PID37252/chunk53babd exit0，compactor37320/cold host37331/实际sidecar37332/cold collector37335/newGateway37336；overlap session7073/PID37378/chunk198481 exit0，compactor37468/cold host37471/sidecar37472/collector37476/newGateway37477。每格原turn真实WS permission allow一次/工具执行1、两真实Qwen3.5-27B HTTP200/完整success raw；raw request结构及response逐字等wire，逐笔stats usage等标准/provider。

| 格/笔 | input/output/total | requestLogId | Router attemptId |
| --- | --- | --- | --- |
| control首 | 3494/27/3521 | 7abf0333-e30e-4f3e-8f23-017ba92879f8 | 77f1235d-a2a5-499f-b47e-dcff0219ce89 |
| control次 | 3541/29/3570 | 0d4c7ec9-1078-46c8-8921-50cf7160a4eb | 6917a1b9-2f40-42c8-8ce5-4f66fa8da7b9 |
| overlap首 | 3494/27/3521 | 9a16274e-451c-4b48-b968-220231c14e0b | b8dce431-d8df-4c12-89f1-ebe0565510b1 |
| overlap次 | 3541/19/3560 | 22f0c286-7c42-4a69-9a24-34cea179a8c6 | f90186a2-40cf-4105-8809-c078be185ed4 |

operation均c-real-permission-allow-1（各自独立临时实例）。control旧request-9241b19e-4925-44c0-9a12-e8dc56802f02，新request-0f1e3702-157e-4d4a-a948-b4d256b97ad2；旧moduleInstanceId后缀dyq4ujf1nlo，新g0ecfn4jkvi，connectionGeneration亦实际不同。overlap旧request-ca928072-0fe7-485c-9c36-33f7f0b76559，新request-333a8f09-5f1e-43fb-bb92-a6666ea41c5e；旧instance后缀33pexc94rk，新qijv52nd7b，generation亦不同。两格sentMethods精确hello/capabilities，response各2、recover各1、单turn_completed；execute/module_call/start/accept/terminal/模型/工具/write0，返回完整result/messages相等，真实sidecar均exit0/signal null。control terminal seq68/lastApplied57/71entries，overlap seq57/46/60entries；diagnostics空、全文不变。

control业务/恢复/冷统计7091，估算.0036014999999999997；overlap业务/恢复7081，第二stats已append后被受控rename覆盖，冷collector/新Gateway公开统计仍首3521/.0017875，第二笔.001799为built_in_estimate非实付。原Gateway正常dispose后，新Gateway run/events深等及completed重放42/31事件相等，历史permission false、异message conflict，fetch/title/tool/stage/append/新POST0，run/events/stats及raw/transcript全文不变。

该局部正向把“真实新binding已知终态恢复完全缺证”收窄为已测生产stdio握手+host owner恢复；没有execute/resume传输重放、TCP恢复、自然crash/写中断、unknown/取消reconciliation、ModelInvoker旧费用结算恢复、ACP或部署验收。retention仍为synthetic过期sentinel及受控compactor暂停。既有28项open、原始15行及ACP十一门禁保持，整体未完成/未通过/未验收、goal active。成功运行经过finally关闭自有资源/等待子进程并移除临时目录，未独立打印核验临时路径；生产代码、tests、构建与部署只读。

最终去掉辅助脚本中未对应实际ledger接口的无用unknown计数器，不改变已测start/accept/terminal/recover路径；该计数从未用于任何unknown通过结论。最终语法048d40/59c53f exit0，六文档检查94db89为291本地链接/缺失0/尾随空白0/P-heading28/原始15行。自有PID检查a3c020无输出exit1。未追加provider复跑、install/build/deploy/commit/push，保留其他dirty改动。

## 2026-10-18 retention 缺笔下业务 ledger 的 operation 身份冷恢复

上一轮retention completed重放为progress。本轮HEAD chunkaa8bc8仍44440c9fd23eacc73d0826e662f746bd28da5aa1。重读[原始X04/X05/X12要求](../../agent-runtime-migration.zh.md)141-173（chunkde8da5），X12须transport重放而原owner按operation身份核对，未知效果禁止自动重做；不因正常RunRegistry防重就接受全边。[SessionAgentLoopOperationLedger](../../../../src/agent/modules/transport/sessionOperationLedger.ts)41-49（chunk007090）recover按sameDurableOperation匹配，同文件294-315（chunk91e5c8）区别durable身份与transport attempt身份：前者不比较requestId/binding，后者start/accept等比较。此为既有代码合同，不将新request恢复视为串账。

仅扩展C内[matrix脚本](real-gateway-permission-matrix-probe.mjs)可选--retention-ledger-identity，要求既有retention模式。在真实权限turn的独立原transcript冷reader中：read/replay diagnostics必须空、operation terminal及turn_result各唯一；recover原身份必须terminal/completed，完整result精确等持久operation result及turn_result。再按同operation分别换requestId、换moduleInstanceId/connectionGeneration查询，结果完整深等原值；runId、turnId、operationId、idempotencyKey各改一字段则undefined。修改一次recover返回的result.usage后再查仍原值，证明查询返回隔离；transcript writer计数0/触发即抛，全文不变。没有发M17新binding协议请求，仅直接调用生产owner恢复API。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --router-stats --stats-retention-lock=control --retention-gateway-reopen --retention-completed-replay --retention-ledger-identity
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --router-stats --stats-retention-lock=overlap --retention-gateway-reopen --retention-completed-replay --retention-ledger-identity
```

语法chunk5ddb29 exit0。control session75904/PID34208/chunke7ee70 exit0，compactor34337/ledger reader34345/collector34348/replacement34349；overlap session94613/PID34409/chunkb334b4 exit0，compactor34449/ledger reader34502/collector34503/replacement34504。均首轮完成，无失败执行。每格一真实permission allow/工具1、两真实Qwen HTTP200/完整success raw，逐笔request结构/response逐字等wire，logical model:1/2、不同requestLogId/requestId，stats usage与标准/provider相等。

| 格/笔 | input/output/total | requestLogId | Router attemptId |
| --- | --- | --- | --- |
| control首 | 3494/27/3521 | 6b48d9f6-daeb-4354-833b-e7780c3c4a89 | 6205c7a5-502b-4cb9-9375-763b8c080b78 |
| control次 | 3541/35/3576 | d3bcff83-7052-4cb5-a2fc-2279f6cf7851 | 09277c14-9879-49ef-9f8a-d450dd956c90 |
| overlap首 | 3494/27/3521 | c24f385c-5f0b-4665-b925-3c51882e6b4d | 5a80781b-d18e-4624-9666-8c34fde3427b |
| overlap次 | 3541/43/3584 | 48f26bd6-de33-4589-97a3-c8eccf53fde9 | fae06fe7-45be-4f8d-b5d5-a1c10c458826 |

两格operationId均c-real-permission-allow-1（各自独立临时实例）；control request-e01ccfdb-a377-4d35-92b9-ebaf0ae3f6f1、stream-p8xqnic3k5r，terminal sequence74/lastApplied63，77entries；overlap request-c3608283-d812-47dc-b77a-618bf1008dec、stream-3hxlui1qd76，terminal sequence82/lastApplied71，85entries。原/new-request/new-binding三查询均terminal/completed/完整result相等，四不匹配字段均未命中、queryMutationIsolated=true/writeCalls0、诊断空/文件不变。control业务ledger/公开冷stats/正常重开/48事件精确重放均7097，估算.0036105。overlap真实第二stats已append后被受控rename覆盖，业务ledger、冷transcript、completed run及56事件精确重放均7105，公开cold collector/新Gateway stats仅首3521/.0017875。第二笔.0018349999999999998为built_in_estimate非实付。

两格重开重放仍无fetch/title/tool/stage/append/新proxy POST，历史权限false、异内容conflict、run/events/stats及raw/transcript全文不变。局部证明已知业务terminal按operation冷恢复及返回隔离，不是费用ModelInvoker旧settlement恢复、unknown核对或真实M17新binding重放。受控retention暂停/synthetic sentinel、正常关闭后新实例，非自然crash/断电、SDK Query、ACP或部署。X12主表纳入该owner正向但原unknown降级/取消双结果/费用恢复缺口仍在；28项open、整体未完成/未通过/未验收、goal active。

收尾chunkea1460确认六文档281个本地链接有效、尾随空白0、P-heading28、原始15行保留；chunk94b5c3对所列自有PID的ps无输出/exit1。最终语法chunk9ebe85 exit0，HEAD chunk9fc47b不变。成功退出均经过finally关闭自有Gateway/server/proxy/SSH、等待子进程、恢复PILOT_HOME及移除自有临时目录；本轮未单独打印/核验临时路径。无install/build/deploy/commit/push、生产/测试修改，其他dirty改动保留。

## 2026-10-18 retention 缺笔与 completed run 跨重启重放

上一轮正常新Gateway查询为progress。本轮HEAD chunk0829f5仍44440c9fd23eacc73d0826e662f746bd28da5aa1。仅扩展C内[matrix脚本](real-gateway-permission-matrix-probe.mjs)，新增--retention-completed-replay必须配retention-gateway-reopen。原真实权限turn/retention交错/正常dispose/新Gateway WS查询保留；新Gateway再提交原runId、原message和相同调用参数，逐事件比较原durable events，并在历史permission_request处提交旧allow。另以同runId改message提交，验证单conflict。新增自有tool及invocation sink计数，在意外调用时抛错；fetch禁止发送、标题计数，公开stats在重放前后完整深等。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --router-stats --stats-retention-lock=control --retention-gateway-reopen --retention-completed-replay
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --router-stats --stats-retention-lock=overlap --retention-gateway-reopen --retention-completed-replay
```

语法chunkb8dc3f exit0。control session51966/PID32788/chunkd18a37 exit0，compactor32814/collector32834/replacement32835；overlap session37586/PID32981/chunk1d98f1 exit0，compactor33064/collector33073/replacement33075。首轮均完成，无失败执行。原真实链每格一次permission allow delivered=true/工具执行1、两真实Qwen3.5-27B HTTP200/完整success raw，首tool call和续接tool result匹配，raw request结构/response逐字等wire，stats逐笔用量与provider/标准usage一致；logical分别model:1/2。

| 格/笔 | 实际用量 input/output/total | requestLogId | Router attemptId |
| --- | --- | --- | --- |
| control首 | 3492/26/3518 | 6d06e90c-40ed-4b3f-932e-be7f8d243dca | 02d47938-baf9-468c-bb7a-bd456cba6190 |
| control次 | 3538/19/3557 | f54463f0-cc7c-4279-ad1c-9b9c26b40e5e | c081eb76-df4c-439d-a333-3ab79abc7840 |
| overlap首 | 3495/28/3523 | f6f75ac6-c5ba-4ce5-a8db-0234b73aecc9 | 111c8938-50a8-4f95-9b76-115bc64d5598 |
| overlap次 | 3543/20/3563 | 84f8b8b0-a188-48d7-bd24-643df1859cc4 | f5eff9ad-fd86-4aaf-aecb-1d86bdec8121 |

control业务live/run/60entries冷transcript与公开冷stats7075，原Gateway正常dispose后新实例完整run/events相等、统计两笔7075/.0035824999999999997。原请求重放32事件精确等durable历史，terminal usage7030input/45output/7075，异内容单conflict。overlap第二stats物理写入后被受控compaction覆盖：业务live/run/63entries冷transcript7086，新Gateway完整旧completed run/events保持7086，但公开统计仅首3523/.0017894999999999999。原请求重放33事件精确等历史，terminal usage7038input/48output/7086，异内容单conflict；重放前后run/events/usage/modelUsage完整不变，未补被覆盖第二笔。

两格历史permission再提交均delivered=false，pending0、独立重开fetch/title/tool/stage/append均0，proxy新增POST0；原raw两收据、stats、transcript全文不变。费用built_in_estimate：overlap第二笔.0018015000000000001，首.0017894999999999999，非实付。局部证明已知completed请求防重、未重复累计或执行；不能由此接受原生统计完整，也不把未实现的补账reconciliation描述为已实现功能回归。受控retention暂停/synthetic sentinel、正常关闭后重开，不是异常退出/自然crash、SDK Query、旧ModelInvoker settlement恢复、ACP或部署。M13.b.2/X05及28项open、整体未完成/未通过/未验收、goal active保持。

收尾chunk134e48确认六文档273个本地链接有效、尾随空白0、P-heading28、原始15行保留；chunk8027a1对所列自有PID的ps无输出/exit1。最终语法chunk7e29b6 exit0，HEAD chunk313a25不变。成功退出均经过finally关闭自有Gateway/server/proxy/SSH、等待子进程、恢复PILOT_HOME及移除自有临时目录；本轮未单独打印/核验临时路径，不额外宣称独立目录检查。无install/build/deploy/commit/push、生产/测试修改，其他dirty改动保留。

## 2026-10-18 retention 交错后整个 Gateway 正常重开的业务与费用统计

上一轮Gateway实际权限turn受控retention交错为progress。本轮HEAD chunkede29b仍44440c9fd23eacc73d0826e662f746bd28da5aa1。仅扩展C内[matrix证据脚本](real-gateway-permission-matrix-probe.mjs)，新增--retention-gateway-reopen必须配retention control|overlap。原真实WS权限allow/工具执行/两真实provider调用/受控compaction及独立冷transcript/stats reader完成后，保存完整run/events、原raw/stats/transcript，正常关闭原client/server并await local.dispose。独立子进程createLocalGateway/startGatewayServer/RemoteGateway通过真实WS查询同旧run/events/usage/models/pending并提交旧permission；不发起新turn，fetch禁止发送、标题provider返回null且计数。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --router-stats --stats-retention-lock=control --retention-gateway-reopen
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --router-stats --stats-retention-lock=overlap --retention-gateway-reopen
```

语法chunk49ba3a exit0。control session75250/PID31324，provider摘要chunk808048、最终chunk94d871 exit0；compactor31456/冷collector31460/replacement Gateway31461。overlap session89851/PID31556/chunk3471ea exit0，compactor31589/冷collector31601/replacement31602。均首次完成、无失败执行。实际两次Qwen3.5-27B HTTP200、完整success raw，首tool_call与第二续接tool_result匹配，一次permission_request/allow delivered=true、工具执行1；原matrix逐笔断言raw request解析后等wire请求、raw response逐字等旁录，stats usage等标准/provider用量，logical model:1/2、不同requestId/requestLogId/attemptId。

| 格/笔 | 实际用量 input/output/total | requestLogId | Router attemptId |
| --- | --- | --- | --- |
| control首 | 3493/28/3521 | 1904ba05-b8f9-4d19-a6ae-0b4b6dc8e0ed | b4916e53-45eb-44b9-a624-404ac3753613 |
| control次 | 3541/26/3567 | 51637229-3c16-4244-9136-a03f8033a198 | 3a8b977e-52e2-4e74-889a-b4252fdb38d3 |
| overlap首 | 3494/27/3521 | 94e67795-868f-49b4-9cbe-a83b11c26549 | bf889703-cff2-4db3-bdcc-c333ac4abd59 |
| overlap次 | 3541/42/3583 | d1c467bd-cb97-4d9f-b6ff-9ca52471e1e9 | 0a967ffc-bc12-4398-9bd5-fd7e276413b3 |

control在allow前释放锁，两stats保留；live/run/69entries独立冷transcript与collector均7088。正常关闭后replacement完整旧run/events与原值深等，run completed/7088，公开usage/modelUsage2requests/7088/.0035979999999999996，完整aggregate/models/request公开投影等collector。overlap业务完成时锁仍持有、物理stats已含两个真实attempt，再释放compactor；原live/run/84entries冷transcript为7104，cold stats仅首3521。原Gateway正常dispose后replacement完整旧run/events仍深等原值，run completed/7104，但公开usage/modelUsage仅1request/3521/.0017875，精确对应首原生record，未补第二笔。

两replacement fetch0/title0/新增proxy POST0、pending permission0、旧permissionDecide allow返回delivered=false；raw两完整收据、stats.jsonl和原transcript全文均不变。overlap第二笔估算.0018334999999999998，首.0017875，来源均built_in_estimate非实付；业务完成、raw与transcript保留，不概括所有持久账丢失。仅正常关闭/新进程公开查询，无新turn重发/SDK Query、无ModelInvoker旧prepared结算恢复；受控过期sentinel/compaction暂停不是自然竞争频率、写中crash或断电。首次补同真实Gateway权限turn的正常重开业务/统计分层，M13.b.2/X05/durable accounting仍失败，ACP十一门禁/部署及28项open不变，整体未完成/未通过/未验收，goal active。

收尾chunk81b290确认六文档267个本地链接有效、尾随空白0、P-heading28、原始15行保留。chunk7e70d2对所列自有PID的ps无输出/exit1；最终语法chunk3085b3 exit0、HEAD chunka39438不变。两格成功退出均经过finally关闭自有Gateway/server/proxy/SSH、等待子进程、恢复PILOT_HOME并移除自有临时目录；本轮未另行打印/核验临时路径，不冒充独立目录检查。无install/build/deploy/commit/push、生产/测试修改，其他dirty改动保留。

## 2026-10-18 Gateway 权限 allow turn 中的 retention 统计覆盖

上一轮原结算/Gateway公开冷查询为progress。本轮HEAD chunk3d09b5仍44440c9fd23eacc73d0826e662f746bd28da5aa1。仅扩展C内[权限matrix脚本](real-gateway-permission-matrix-probe.mjs)，新增--stats-retention-lock=control|overlap，要求router-stats、case=allow，排除abort/reopen及既有不兼容模式。生产配置retentionMs86400000；实际createLocalGateway/startGatewayServer/RemoteGateway/Session/native stdio发起turn，真实模型请求audit_tool触发permission_request，首raw与stats均已写入、工具尚未执行。

在此点向自有临时stats追加synthetic-expired-sentinel（复制首记录字段但明确更换ID及2000年时间）；独立[生产collector compactor](stats-retention-lock-probe.mjs)重读文件并持wx锁，在写tmp前受控暂停。control先释放后提交WS allow；overlap保持锁，通过真实permissionDecide allow、工具执行、第二provider调用、业务turn完成后确认stats文件含两个真实attempt才释放rename。provider报文不修改，锁/append/rename均生产代码；仅sentinel及调度暂停受控。未修改生产/测试/构建或部署。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --router-stats --stats-retention-lock=control
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --router-stats --stats-retention-lock=overlap
```

语法chunke8765f exit0。control session99249/PID29875，结果chunk1938ce、最终chunk4dd249 exit0；compactor29947/冷stats29956，首次运行完成，无失败执行。首轮完整重复投影输出被工具截断，已可见摘要与最终退出保留；之后仅收窄新模式日志，不为输出变化重发control。overlap session30573/PID30087/chunka07512 exit0，compactor30167/冷stats30179，完整摘要可见。

| 格 | 两真实HTTP200用量 | 真实raw requestLogId | Router attemptId |
| --- | --- | --- | --- |
| control首 | 3493input/28output/3521 | 1a0cd1cc-0b25-402c-91b0-405e843921b3 | 867430c8-da14-49cf-a6a8-9507b933e750 |
| control次 | 3541input/20output/3561 | ecb3cb3d-ab62-42db-bc8d-433fe4851db9 | 0d6a8cce-86b8-4bde-ac12-399fb0a0690a |
| overlap首 | 3494input/28output/3522 | 55437e3a-6663-4b41-8623-3fa3f493cce0 | 0a6b6420-45e3-48c3-a4ba-1ed8de137bff |
| overlap次 | 3542input/18output/3560 | 7c69c72e-38c6-4e1a-aeff-ca10a6eb92da | c6f7c495-5012-46a0-9a8b-29ed2e2cd3d8 |

每格一permission_request，allow delivered=true，工具恰执行1次，首tool call与续接tool result ID匹配；两raw同workspace/session/turn/run，logical分别c-real-permission-allow-1:model:1/2，requestLogId/requestId不同、HTTP200/success/responseComplete。沿用原matrix断言：raw request解析后等proxy POST，raw response逐字等旁录；不额外宣称本轮request逐字比较。两原生stats的usage逐笔等provider/标准usage，status completed/usageSource provider，role=subagent为既有启发式。费用built_in_estimate：control两笔.0017885+.0018005=.003589；overlap.001789+.001798=.003587，非实付。

control锁在第二发送前已释放，两个stats均保留，live公开usage/modelUsage、run.result、63entries独立生产reader冷transcript/replay及独立collector均7034input/48output/7082tokens，完整冷聚合/models等live。overlap业务完成时锁仍在、stats物理文件含两个真实attempt；释放rename后只剩首记录，独立collector严格等首完整record，1request/3494input/28output/3522tokens/.001789，stats全文冷读不变。原Gateway公开统计仍两笔7036input/46output/7082/.003587；run.result与live终帧、61entries独立reader的turn_result/replay仍7082，raw两条仍在。不是业务终态usage遗漏，也不是全部持久账丢失。

本轮首次补Gateway实际发起权限turn/真实工具续接下的受控retention覆盖，不能再将该边界笼统记完全未测；同一新Gateway重开/异常退出后的公开业务查询未加，未查询ModelInvoker settlement、SDK Query、ACP标准client/permission/session-load/cancel、自然大文件竞争/short write/crash/断电或部署。仅冷统计reader在原Gateway仍活时运行；受控compactor非自然故障频率证据。M13.b.2/X05/durable accounting仍失败，原取消/unknown反例不变；28项open、整体未完成/未通过/未验收、goal active。

收尾chunkf4f394确认六文档261个本地链接有效、尾随空白0、P-heading28、原始15行保留，control临时根不存在；chunk21ab39对所列自有PID的ps无输出/exit1。最终语法chunk8b8c4c exit0，HEAD chunk0e0272不变。成功退出前finally等待compactor、dispose自有Gateway/关闭server/proxy、恢复PILOT_HOME、移除自有临时目录并停止SSH；overlap临时路径未单独打印，不将control路径检查冒充其独立核验。无install/build/deploy/commit/push、生产/测试修改，其他dirty改动保留。

## 2026-10-18 retention 覆盖后的原结算重查与 Gateway 公开统计

上一轮真实Router/provider交错为progress。本轮HEAD chunkf39701仍44440c9fd23eacc73d0826e662f746bd28da5aa1。扩展C内[Router证据脚本](real-router-settlement-receipt-probe.mjs)：新增--stats-retention-gateway必须配既有control|overlap，将实际Router stats目录直接设为自有临时root/router；无journal复制、无生成新的替代账。rename后对原两prepared分别再次settle，完整深等原accounting，并确认原Router global/session/models完整不变；正常shutdown后先独立collector读取，再独立createLocalGateway以自有PILOT_HOME/root及24h retention配置公开查询usageSnapshot/modelUsageSnapshot，不发起turn或监听服务。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --stats-write-control --stats-retention-lock=control --stats-retention-gateway
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --stats-write-control --stats-retention-lock=overlap --stats-retention-gateway
```

初始语法chunkac84e6 exit0。首control session70402/PID27791/chunkeed037 exit1：Gateway公开request列表与完整stats记录直接deepEqual，误要求invocationId/attemptId/sessionId/status/usageSource/scenarioType/resolvedFrom/baselineCost等非公开字段。重读[ProjectRuntimeRegistry](../../../../src/cli/ProjectRuntimeRegistry.ts)1265-1338（chunk762b9e）：生产明确映射turnId/provider/model/role/usage/cost/costSource/startedAt/endedAt。按该公开合同构造预期后重跑，不登记产品缺陷，首轮未完成最终Gateway投影验收；不会把公开缺identity字段另立问题。

最终control session18317/PID28063/chunk494f5e exit0，compactor28084/collector28085/Gateway28087；overlap session68565/PID28382/chunk6e7c58 exit0，compactor28459/collector28464/Gateway28472。每格两真实Qwen3.5-27B HTTP200、每笔23input+8output=31tokens，两不同logicalCallId（:lock:1/2）、不同provider requestId/requestLogId/attemptId；标准usage、每笔唯一completed/provider attempt、原stats record一致，生产raw请求/响应逐字等wire，两完整success receipt在。fetch2/stage2/append2，无重试。

| 格/笔 | requestLogId / provider requestId | Router attemptId |
| --- | --- | --- |
| control 1 | a3b60b43-53d9-43dc-9e14-49144277a4ba / 1bcf24c0-a6a1-4293-9b14-999e43e0106e | 77450ca5-af91-4f01-abe4-c710eddf2dbc |
| control 2 | e086c6fa-cd10-4b4e-b1f4-d4e6138fa667 / a15b9bce-498c-434b-a611-4d9f50dce846 | 1c761b10-1945-4ef4-904d-72c086da30e1 |
| overlap 1 | 8eac16f1-fe45-4312-854a-75e3f95f44b3 / 9faf4929-4b2e-42c5-bec2-3e16f40095d8 | c584a6a5-806e-4fe3-9833-21b62b921786 |
| overlap 2 | d1394751-2821-443a-82c8-43c5b4c3584b / 6e00b695-2b30-4e7c-ba44-553091512999 | 63b5224a-2fe9-4a3f-a21e-c48049d02784 |

control先释放真实compaction锁，再第二调用；原账、rename后两settle、collector与Gateway均2requests/62tokens/.000047000000000000004。overlap第二笔完成后锁仍在且stats物理文件完整含两个真实attempt及synthetic expired sentinel，释放compaction后第二笔被rename覆盖；原prepared两次重查结算均深等原值/合62，原Router内存投影仍62，raw两条仍在，而cold collector及新Gateway均仅首笔1request/31tokens/.000023500000000000002。Gateway session scope、请求投影精确等冷记录的公开字段，turnIds分别控制lock-turn-1/2、交错仅lock-turn-1；公开aggregate（排除内部perModelUsage）及models完整深等collector。Gateway fetch0/title0，无provider补发或标题模型调用。

费用均built_in_estimate非实付；stats与raw在collector/Gateway读取前后全文不变。此轮新增“rename后原结算仍在”及“新Gateway公开统计读到缺笔”的直接证据，收窄全部账丢失说法；不能用原prepared内存账保留推跨重启旧settlement恢复，也不能把Gateway仅公开冷查询冒充完整Gateway发起turn/权限/WS/SDK交错链。实际发送仍由直接Router端口完成；受控暂停/synthetic过期sentinel非自然调度/crash/断电。M13.b.2/X05/durable accounting仍未通过，ACP十一门禁、部署及28项open保持，整体未完成/未通过/未验收，goal active。

收尾chunk789a66：六文档254个本地链接有效、尾随空白0、P-heading28、原始15行保留，两个成功格临时根不存在；chunk515d06对所列自有PID的ps无输出/exit1。最终语法chunk55c194 exit0，HEAD chunka78db1不变。自有Gateway dispose、Router shutdown、SSH及child清理均由finally完成，无install/build/deploy/commit/push、生产/测试修改，其他dirty改动保留。

## 2026-10-18 真实 Router 统计追加在 retention 交错中被覆盖

上一轮synthetic多进程retention交错为progress。本轮HEAD chunkf9ef89仍44440c9fd23eacc73d0826e662f746bd28da5aa1，读取现有[Router收据/结算脚本](real-router-settlement-receipt-probe.mjs)后仅扩展C内证据：新增--stats-retention-lock=control|overlap，要求include-usage/stats-write-control，排除其他模式。Router stats启用24h retention，复用[compactor脚本](stats-retention-lock-probe.mjs)独立进程真实锁内、读journal后/写tmp前的受控暂停。第一笔真实调用作为seed；父进程再追加显式synthetic过期sentinel触发compaction；第二笔是真实独立invocation/turn。control先释放compaction再发送第二笔，overlap保持锁直到第二笔settle且完整统计已读回才释放。没有改生产/测试/构建或部署。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --stats-write-control --stats-retention-lock=control
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --stats-write-control --stats-retention-lock=overlap
```

语法chunk7e7b10 exit0。control首session48417/PID25204/chunk5ce701 exit1：两调用后在JSON持久投影与内存usage直接deepEqual处失败，差别仅cacheReadTokens/cacheWriteTokens/nativeCost的undefined键被JSON省略。探针改成双方JSON投影后重跑；保留失败、不登记产品问题，首轮未完成独立cold验收。

最终control session24255/PID25363/chunk49634f exit0，compactor25466/cold25480；overlap session53958/PID25767/chunk3d4502 exit0，compactor25789/cold25790。两格各两真实Qwen3.5-27B Chat Completions HTTP200，首/次均23input+8output=31tokens；各fetch2、stage2、append2，标准usage与每笔唯一completed/provider attempt相等，重复settle结果相等。每条生产receipt.requestBody/responseBody逐字等对应wire实际报文，success/responseComplete=true。模型请求/响应无注入；仅compactor调度暂停和过期sentinel为受控输入。

| 格/笔 | requestLogId / provider requestId | Router attemptId |
| --- | --- | --- |
| control 1 | 732fd723-f19e-476a-aac8-2dbf324a3f5a / 59253625-aa58-43c0-9cb9-6c7f43bdfef7 | dcafe0ac-f918-4730-82f7-2358e62ec80d |
| control 2 | 3717aa6f-d2f5-4213-ac36-b834890e1720 / 176ab86b-e0dd-4220-9906-6539f023d2d2 | bfbbd7fb-293f-4717-861e-7af34f1e8803 |
| overlap 1 | 88bec445-5567-48a5-a57b-7e10c0f3c3dc / 2a3576d8-4a4f-4a87-8e52-7c6b0dab3baa | d51a2b83-acab-4dff-bd20-27e0f2dc73c0 |
| overlap 2 | 6c693bd0-19e2-49ee-a5b6-7505099af848 / 3c8d4c09-c5a7-4d8a-b426-a6f56b1eb180 | b69d6353-2108-4a47-a7e0-62fea34ee948 |

logicalCallId各为c-router-settlement:model:1:lock:1/2，独立执行格使用各自临时目录。每笔cost .000023500000000000002、两笔 .000047000000000000004，来源built_in_estimate，非provider实付。control第二笔完成时锁已释放，disk精确两attempt；Router正常shutdown后cold global/models/session全部保留两笔62tokens、总估算相等。overlap第二笔完成时真实锁仍在，disk含首attempt、synthetic sentinel、第二attempt；释放compactor后rename文件只剩首attempt，正常shutdown不补写；cold严格仅首原记录/31tokens/.000023500000000000002，session.aggregate等global，model总量及费用与所保留记录相等。

两格cold读取前后stats.jsonl与invocations.jsonl全文均不变；raw仍两完整收据，不能说第二笔原始响应或全部账丢失。实际观测分离的是“流/原内存settlement/raw与已append统计”相对“rename后可冷重建统计”；未测试rename后再次settle查询，更未恢复旧ModelInvoker结算。该证据补M13.b.2/X05持久确认/恢复门禁，与上一轮synthetic反例分开归档，不新增P-heading；自然调度发生率、clear竞争、混合配置writer、Gateway/ACP权限、写中crash/断电、旧账owner reconciliation及部署仍缺，不以局部控制正向升级验收。28项open、整体未完成/未通过/未验收、goal active。

收尾chunked8ce3确认六文档247本地链接有效、尾随空白0、P-heading28、原始15行保留，两个成功格自有临时根目录不存在；chunk778270对本轮所列自有PID的ps无输出/exit1。最终语法chunkf8b08e exit0，HEAD chunkcb6e09不变。finally关闭stats Router/自有SSH、等待自有子进程并删除自有临时目录，无install/build/deploy/commit/push，无生产/测试修改；其他dirty改动保留。

## 2026-10-18 retention 锁超时追加与 compaction 覆盖交错

上一轮仅交接、无执行或编辑，按no-progress处理；本轮接续缺证验证，未进入连续真实阻塞。当前HEAD chunk46e392仍44440c9fd23eacc73d0826e662f746bd28da5aa1，Node chunk75295f为22.23.3。重读[TokenStatsCollector](../../../../src/router/stats/TokenStatsCollector.ts)99-357（chunk0af996）：observe先更新内存后append；retention append在withRetentionJournalLock返回false时仍直接appendFileSync，锁25次EEXIST/1ms等待耗尽即false；compaction在锁内重读、生成保留列表、写tmp并rename。flush为no-op。静态疑点需动态交错证据，不以源码推自然丢账发生率。

新增C内[stats-retention-lock-probe.mjs](stats-retention-lock-probe.mjs)，不改生产/测试。每格独立writer先读synthetic seed（10input/2output/12tokens），父进程再放显式2000年过期sentinel以触发另一个collector构造compaction。仅compactor子进程临时包装fs.writeFileSync并syncBuiltinESMExports：在生产compact已读文件、持真实wx锁、尚未写tmp时暂停；append进程不注入fs或锁逻辑。控制格先释放compactor再放writer；交错格保持锁直到writer完成observe并读回文件，才释放compactor。retentionMs=86400000，新笔为synthetic7input/4output/11tokens；记录usageSource=estimated，不冒充provider用量。独立cold进程使用生产collector，读取完整global/models/session并断言文件不变。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/stats-retention-lock-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/stats-retention-lock-probe.mjs
```

语法chunk556c5d exit0。首session60267/PID23584/chunk55a870 exit0：控制进程23607/23608/23609、交错23610/23611/23612，两格均完成断言；输出包含重复完整投影，被工具截断，未据不可见段抄录时间。随后仅缩减输出并增加完整投影等价断言，再执行session6314/PID23779/chunk307743 exit0，完整摘要可见，未发生失败执行：

| 格 | writer / compactor / cold PID | observe返回与磁盘确认 | compaction之后独立cold |
| --- | --- | --- | --- |
| 先释放锁 | 23789 / 23792 / 23796 | 1.60075ms；lockStillHeld=false；disk为seed+concurrent-append；2requests/17input/6output/23tokens | global/models/session全部深等writer；2requests/23tokens；文件不变 |
| 持锁至append返回 | 23798 / 23799 / 23800 | 40.786125ms；lockStillHeld=true；disk为seed+expired-sentinel+concurrent-append；内存2requests/23tokens | rename后disk仅seed；1request/10input/2output/12tokens；global/models深等compactor、requestLog精确仅原seed；文件不变 |

writer新笔费用0.0000095为fallback_estimate；seed没有持久cost，恢复标legacy_unknown/0，故23→12伴随.0000095→0只是本fixture的统计估算变化，不是实付金额丢失。交错格已证明新完整记录实际存在于旧journal后又被替换移除，不只是另一个长寿collector缓存未刷新或构造时未读到新记录。临时wrapper仅扩大合法同步文件操作之间的调度窗口，不伪造append成功、锁失败或最终文件；自然大文件/调度暂停的发生率未测。

该证据将retention锁竞争从完全未测推进至“受控多进程超时fallback/compaction覆盖已测”，补M13.b.2/X05持久确认/恢复门禁，不新增P-heading，不替代真实provider/Router/Gateway端到端账、ACP、旧ModelInvoker settlement、clear竞争、默认无retention writer混写、自然short write/crash/断电或部署验收。既有真实provider正常冷统计、落盘后SIGKILL正向仍保留；本轮模型请求0、无Gateway/ACP请求或部署。每格锁和.tmp均已清理，finally等待自有child关闭并删除自有临时根目录。28项open、整体未完成/未通过/未验收、goal active。

收尾chunk09c60e：六文档240个本地链接有效、尾随空白0、P-heading28，原始M12/M13十二细项及X04/X05/X12共15行保留；两自有临时根均不存在。chunk8d4c5a的ps对全部所列自有PID无输出/exit1，确认已退出；chunkba252f HEAD不变。仅新增C内证据脚本及更新六文档，无install/build/deploy/commit/push或生产/测试修改，其他dirty改动保留。

## 2026-10-18 原始门禁主表与近期证据一致性复核

上一轮Responses续接冷统计为progress。本轮HEAD chunkf90fd7仍44440c9fd23eacc73d0826e662f746bd28da5aa1。直接重读[原始M12/M13要求](../../agent-runtime-internals.zh.md)237-272（chunk5ef40b）、[X04/X05/X12](../../agent-runtime-migration.zh.md)138-178（chunke7edcd）及[ACP目标契约](../../acp-integration-contract.zh.md)1-65（chunkbd2875），对照completion-audit主表（chunk2df8b3）。原始范围为M12/M13各六细分点、三条跨组边，共15行；不缩减为近期已通过路径，也不把C自定义定位符当原始要求。

发现主表证据范围滞后于顶部新增记录：M13.a.2仍称完整传输装配未验，而session42480已实测预算拒绝的真实Gateway/Session/stdio；M13.b.2与durable accounting尚未纳入session1489的整Gateway落盘后SIGKILL/公开统计恢复；Responses续接尚未纳入57666持久统计/两旧settle拒绝；取消汇总尚未明确25837新Gateway公开统计可读而旧aborted结果仍空。另部署栏将旧chunkdb4d9f/7e1610写作“本轮刷新”，会使读者误认为本轮核验了环境。本轮逐行并入证据及其限制，部署旧命令改为明确的历史观察，未重复空探测。

更新M12.b.1/b.2、M13.a.2/b.1/b.2/c.1/c.2、X05/X12及durable accounting/部署行；其余原始行保留。X05明确受控incomplete的直接Router raw53→estimated38与另一Gateway raw12330→estimated48是不同调用，不能拼成同次端到端证据。逐发送分类仍区分已交付首usage遗漏、未知首发送和已知未发送；统计可恢复与业务终态、operation ledger、旧ModelInvoker settlement不互代。全部判定仍未通过，未新增或关闭28项问题。

当前入口只读核对：package.json17-28/chunk14ced1仅pilotdeck与pilotdeck-agent-loop-sidecar两个bin；src/cli/pilotdeck-agent-loop-sidecar.ts1-55/chunkfa9649实际创建AgentLoopSidecarServer，默认serve或可选TCP。对createLocalGateway.ts、cli/index.ts和GatewayServer.ts搜索ACP/acp/initialize/session-new无命中（chunkd2498c exit1），范围仅这三文件。重读既有acp-wiring-probe.mjs源码（chunka1b1a1），未执行其递归扫描；明确它的路径/依赖命名启发式不等于所有源码排除证明。结合当前目标契约和既有入口行为继续保留ACP未实现/未验收，不发重复负向JSON-RPC替代进展。

本轮仅文档一致性修正，没有新provider请求、动态probe、测试、构建、部署或外部状态修改。真实其他provider/标准ACP adapter与client、逐发送完整结算/旧账恢复、取消和unknown owner核对、部署均仍缺相应验收证据，不能complete；28项open、整体未完成/未通过/未验收、goal active。六文档均更新，生产代码与其他dirty改动保留。

收尾：chunkd5497c确认六文档232个本地链接有效、尾随空白0、P-heading28；主表精确保留M12.a.1至M12.c.2、M13.a.1至M13.c.2及X04/X05/X12共15个原始ID，ACP门禁11行。chunk61ca99确认HEAD不变；本轮无执行session或自有临时资源，无install/build/deploy/commit/push。

## 2026-10-18 Responses 续接的持久统计与旧结算冷查询

上一轮整Gateway已落盘后SIGKILL统计补证为progress。本轮核对HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，逐项读原始检查表和已有retry证据：Chat Completions已涵盖stats/冷settle，Responses受控续接此前只有wire/raw/内存账。仅扩展C内[real-router-internal-retry-settlement-probe.mjs](real-router-internal-retry-settlement-probe.mjs)允许Responses续接配persisted-stats/stats-settlement-restart，保留与Chat/nonstream/attempt-correlation互斥；共享冷读逻辑按协议取usage并明确wrapperVisible/runtimeDelivered/withheld字段，不把首旁录用量归为已交付遗漏。未改生产代码或测试。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs --responses-continuation --persisted-stats --stats-settlement-restart
```

语法chunk4717f3 exit0；执行session57666/PID20627/chunk280064 exit0，首轮通过，无失败执行。真实Qwen3.5-27B兼容服务/v1/responses两HTTP200，首终帧被buffered fetch wrapper显式移除以触发生产continuation，不是自然故障；其余真实文本交付，第二POST input末两项为原assistant文本和生产续写指令。两条生产raw的requestBody匹配实际body，responseBody逐字等实际交付报文，attempt1/2、同logicalCallId=c-router-retry:model:1：

| 发送 | requestLogId / provider requestId | 收据终态 | 上游用量与交付 |
| --- | --- | --- | --- |
| 1 | 1b23aa14-41c4-4b08-ac51-286a615a43d0 / f3fe2b55-b62f-4d02-be87-a238f35d87c7 | incomplete / responseComplete=false / 15700bytes | 19input+64output=83仅wrapper可见；含usage终帧未交付 |
| 2 | 4c5541f6-ff32-482e-8cb0-eac37aa6fc69 / 1ba0b852-6427-4f29-be00-fd2b35f773f5 | success / responseComplete=true / 17159bytes | 151input+64output=215实际交付 |

两上游终帧均event type=response.completed而内部status=incomplete/max_output_tokens，末canonical message_end仍stop；保留兼容映射待裁定，模型并未按指定短语完成文本任务。旁录总298，运行时唯一标准usage215/cacheRead0；Router唯一attemptId=5bb06ac4-a7ae-40c5-acb3-58014ffff6a9/status completed/usageSource provider、151/64/215、cost=.0001715/built_in_estimate，重复settle相同。首83未交付，不能作为已报告usage丢失证据，但未知首发送未列独立accounting attempt；不从旁录补账。raw顶层仍无usage/nativeCost/costUsd/settlement字段，不否认stats结构化账存在。

生产原生stats唯一record保留相同invocationId/attemptId/status/usage/cost/source，role main/scenario explicit；global/session/model均request1/215/.0001715。await stats.flush及Router.shutdown后独立新进程创建生产ModelRuntime/Router/ModelInvoker，完整global snapshot、session（含requestLog/aggregate/perModelUsage）与models深相等原值；serialized-original-prepared和fresh-prepared-same-request以同invocationId查询旧settle均Model invocation must be closed before settlement.，fetch/stage/append均0。冷读fileUnchanged=true，父进程最终复读raw与stats全文相同；独立子进程已await close/exit0。统计可恢复不代表旧ModelInvoker结算可查询，更不是实现restore API或逐发送费用reconciliation。

本轮补M12.b.2/M13.b.1/b.2/X05的Responses持久统计边界，沿用既有retry P1，不新增或关闭P-heading。首未知用量与Chat已交付首usage遗漏分开，估算非实付；无Loop/Gateway/权限、crash、ACP标准client/adapter或部署验收，十一ACP门禁与28项全部open、整体未完成/未通过/未验收、goal active。起初猜测不存在的real-provider-internal-retry-probe.mjs路径导致读取exit2，随后按实际文件定位，不计产品缺陷。只修改C脚本及六文档，无install/build/deploy/commit/push。

收尾：chunk2beaff确认六文档223个本地链接有效、尾随空白0、P-heading28、自有c-real-router-internal-retry-*无残留；ps chunk598704 exit1/无行确认PID20627退出，chunk89dfaf确认HEAD不变。session57666已terminal，成功格未重跑。

## 2026-10-18 整 Gateway SIGKILL 后的原生统计与 unknown 分层

上一轮正常dispose/新Gateway公开统计补证为progress。本轮核对HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，并重读ACP十一门禁/完成性审计：标准adapter未实现，部署控制面证据无变化；不向非ACP入口重复发伪报文，也不重复环境空探测。选择此前未覆盖的明确条件：生产Gateway在原生统计完整落盘后异常退出，替换实例公开统计能否保持。只扩展C内[real-gateway-permission-restart-probe.mjs](real-gateway-permission-restart-probe.mjs)及六文档，不修改生产/测试/构建/部署。

新增受限--router-stats-crash，要求kill-after-append且非Responses；第一/替换Gateway子进程均PILOT_HOME指向自有root，Router开启、tokenSaver/autoOrchestrate关闭、stats开启。先等待完整production raw receipt/pending0，再查询公开usage/modelUsage并等待唯一完整stats行，最后SIGKILL原Gateway。这个已落盘前提是本probe主动设置，不能外推未flush、写中crash或断电持久性。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-after-append --cold-operation-recovery --retry-interrupted --sdk-interrupted --router-stats-crash
```

语法chunke0668b exit0；执行session1489/父PID19603/chunkc3ff3d exit0（观察完成），首轮通过，无失败执行。原Gateway PID19623/exit code null/signal SIGKILL，replacement PID19648；真实唯一/v1/chat/completions HTTP200，raw requestLogId=0c639ec1-69fe-4ad3-afe3-ea3372083dd3、providerRequestId=6adb1623-4e0a-48d8-a38a-1750ee1f3ed3，完整生产receipt request/response与实际wire一致，responseComplete=true/outcome=success/pending0、顶层accountingKeys=[]。title suppress/modelCalls0，tool0，替换期间新增provider POST0。

原生stats唯一attemptId=073ebc02-1561-42e1-adb8-1cfab87253e8、invocationId=c-real-permission-restart-run:model:1，status completed/usageSource provider/role subagent；3474input/27output/3501total与raw一致，cost=.0017775/source built_in_estimate。SIGKILL前和replacement后的RemoteGateway公开usageSnapshot/modelUsageSnapshot完整深相等（session/request1/同usage/费用/角色/来源），第一次替换公开查询后stats全文不变。stats completed描述已完成provider attempt，不表示未知业务operation完成；费用是本地估算，不是实付。原统计role为既有启发式语义，不外推实际委派。

原run running/revision8/lastSeq7，替换后interrupted/revision9/lastSeq7，七条durable事件仍以permission_request结尾，无业务terminal。旧binding stale/requests=[]、pending权限空、迟到allow delivered=false/工具0。SDK显式交接binding后同run Query收到8条消息（尾error/result_unknown），result()与独立runs.result均result_unknown/recovery，runs.get仍interrupted；重放旧permission触发deny callback但delivered=false。普通GatewayWsClient仍丢弃final unknown封套而仅重放七事件；异内容conflict。SDK/普通客户端重提前后run/events/transcript/invocation文件均不变、新POST0。

独立冷reader读取27entries、read diagnostics=[]，一个operation start/accepted、terminal0，生产SessionAgentLoopOperationLedger恢复incomplete；重复recover和换requestId结果相同、错run无记录、write0/文件不变。标准usage仍3501，turn_result缺失，replay usage{}并保留Skipping durable message for incomplete turn警告。完整receipt与可恢复stats不等于权限恢复、旧ModelInvoker settlement或业务owner核对完成。

本轮首次把正常重开统计正向推进至明确的整Gateway SIGKILL/已落盘窗口，未新增或关闭P-heading；M13/X05/X12、取消与unknown缺口保留，ACP十一门禁和部署未验收，28项全部open，整体未完成/未通过/未验收，goal active。一次源码定位误用了不存在的RouterUsageObserver.ts路径而rg exit2，未计代码覆盖或产品缺陷；未运行测试、install/build/deploy/commit/push。

收尾：chunk84e4f6确认六文档217个本地链接有效、尾随空白0、P-heading28、自有c-real-gateway-permission-restart-*无残留；ps chunka05d66 exit1/无行确认PID19603/19623/19648退出，chunk521a45确认HEAD不变。session1489已terminal，成功格未重跑。

## 2026-10-18 取消统计经独立 Gateway 重开的公开查询与探针范围更正

上一轮取消统计冷读为progress；本轮核对HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。读完整[real-gateway-permission-matrix-probe.mjs](real-gateway-permission-matrix-probe.mjs)取消分支后更正上轮范围：session50592实际在统计冷读之后自动执行了下一turn与原Gateway正常dispose后的独立冷Gateway新turn，两者均agent_invalid_state/Unpaired、新POST0。此前“未新增下一turn/冷Gateway探测”表述错误，本轮修正文档；此前统计冷读仍仅指原Gateway存活时的collector，不冒充当时已有新Gateway公开统计证据。

新增受限--stats-gateway-reopen，必须配router-stats/permission-abort；复用已存在的原Gateway正常close/dispose与独立Gateway装配，在新实例查询旧run、usageSnapshot/modelUsageSnapshot，fetch哨兵计数，并比较原invocations.jsonl/stats.jsonl全文。仍执行独立新turn的既有Unpaired检查，允许该新turn正常写入自己的业务/snapshot数据，不把全部存储目录要求为只读。仅编辑C脚本与六文档。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --permission-abort --sidecar-terminal --router-stats --stats-gateway-reopen
```

首语法chunkb3484a exit0；执行session10831/PID17665/collector17698/chunk1e2008 exit1：真实HTTP200/3493input+27output=3520、raw77a40f13-0ce7-43d1-b020-4fa462e31f11、stats attempt d6724874-e44b-4be8-a7b1-9329302635ed/费用.001787已保留；旧run/新Gateway统计比较已通过，随后错误要求整个invocation存储目录不变，包含新失败turn正常新增的snapshot，触发过宽断言。未计新模式整体通过，未据此登记生产缺陷；保留这次真实发送。修正只比较invocations.jsonl及stats.jsonl全文，无新增checksum计算，生产snapshot自带元数据不作为本审计验证手段。

修正后语法chunk4f5024 exit0；执行session25837/PID17933/chunk19280c exit0（观察断言完成），collector17999。唯一真实HTTP200，3492input/28output/3520total；raw requestLogId=d04e7a42-5f38-4057-b931-05b9b2b15d9c、requestId=93a2348f-aff3-4fc1-ae50-b1b3acfab389，完整生产raw与实际wire相等；stats attemptId=51b47592-424e-4f4e-92b6-0b5a84d5fcca/status completed/usageSource provider/role subagent，费用.0017879999999999999/built_in_estimate，非实付。独立collector完整record/公开aggregate投影/完整models等原值，原stats不变。

35entries冷transcript诊断空/文件不变，标准usage seq25保留3520；同toolCallId=chatcmpl-tool-87bf78e242ae724c的tool call seq26、两错误result seq30/31，terminal seq32/cancelled/lastAppliedSequence19，result/replay/ledger恢复均空usage。stdio cancel/ACK/final帧64/66/73，两persist及确认帧69/70、71/72；receipts分别43270741-031a-4a10-991c-4e054cab68a9和f47a7fd7-6734-4d35-9e50-e1b1efece43d。下一turn在原Gateway仍Unpaired、新POST0/工具0。

原Gateway client/server正常关闭并await dispose后，独立新进程启动真实WS Gateway/RemoteGateway，公开usageSnapshot和modelUsageSnapshot完整深相等原live投影（session/request1/3520/原估算）。旧run完整深相等原run：aborted/revision11/lastSeq10/finishReason aborted_streaming/usage{}；pending0、fetch哨兵0、tool0、原invocations.jsonl及stats.jsonl全文不变。新实例的新turn仍agent_invalid_state/Unpaired、completed-model_error/usage{}，父proxy确认新增POST0、replacement exit0。该独立进程PID出现在完整输出但此处工具呈现被截断，未臆填PID；其close事件与exit0已由父探针await并断言。

本轮将持久统计证据推进到正常Gateway重建后的公开查询，仍未恢复旧ModelInvoker settlement，也未将旧aborted汇总补回。父宿主进程存活/原Gateway正常dispose，非SIGKILL/crash；无ACP标准client/session/load/权限选项/取消排空或费用reconciliation。沿用M13.c/X05/X12及取消用量P1，不新增/关闭28项，ACP十一门禁和部署未验收，整体未完成/未通过/未验收、goal active。无生产代码/测试/构建/部署修改。

收尾：chunk5c4348确认六文档211个本地链接有效、尾随空白0、P-heading28、临时目录无残留；ps chunk2712a9 exit1/无行确认PID17665/17698/17933/17999退出，chunkdbd8f4确认HEAD不变。session10831/25837均terminal，未重复成功格，无install/build/deploy/commit/push。

## 2026-10-18 权限取消的原生统计冷读与空业务终态分层

上一轮Gateway预算拒绝/正常allow统计已产生新证据，归类progress。本轮核对HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，扩展[real-gateway-permission-matrix-probe.mjs](real-gateway-permission-matrix-probe.mjs)的--router-stats至非竞争permission-abort，继续排除followup/competing/Responses/suggestion模式；仅C证据脚本与六文档写入。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --permission-abort --sidecar-terminal --router-stats
```

语法chunk505b4e exit0；执行session50592/PID16087，观察chunkcad03b后继续轮询原session，最终chunkc25506 exit0，首轮完成，无失败执行。exit0表示反例观察断言完成，不是产品取消验收通过。真实Qwen3.5-27B兼容服务唯一HTTP200，raw requestLogId=45296834-b8f1-4cdf-b107-5d6dc7341d79/requestId=34e19e80-c292-42f4-8c73-c47b45ff2261、logicalCallId=c-real-permission-allow-1:model:1；生产收据request/response匹配实际wire、responseComplete=true/outcome=success，顶层accountingKeys=[]。权限等待前已报告3492input/29output/3521total；pending由1到0、迟到allow delivered=false、tool execute0、provider POST1，无实际工具副作用或第二发送。

原生stats唯一attemptId=3b845bf1-33ef-4317-97d4-86bd9af1f42c、status=completed/usageSource=provider/role=subagent，usage同3521，cost=.0017894999999999999/source=built_in_estimate。completed是provider attempt成功，后续业务取消不据此另立状态冲突；role仍启发式标签，费用非实付。公开Gateway usageSnapshot/session request1、modelUsageSnapshot同3521和原估算；独立collector PID16219完整requestLog等原record、公开aggregate投影/完整models相等，stats全文不变。

同一次turn的live turn_completed/durable aborted run均usage={}。独立生产TranscriptReader/Replay及SessionAgentLoopOperationLedger冷读36entries，read/replay diagnostics=[]、文件不变：标准usage seq26仍为3521；唯一turn_result type=aborted/turns0/usage{}；operation terminal seq33/outcome=cancelled/lastAppliedSequence20、stopReason=aborted_streaming/usage{}；恢复state=terminal/outcome=cancelled/result同持久operation，replay usage{}。因此本例不能声称所有持久账都丢失：raw与stats保留已知用量，但业务终态、ledger结果及session transcript汇总仍遗漏。stats冷读不等于旧ModelInvoker settlement恢复或owner reconciliation。

实际stdio timeline为cancelIndex66、ACK68/cancelled=true、final75；ACK后同toolCallId=chatcmpl-tool-866f9ecaf2827fb6出现两次persist_message并有独立生产commit receipt：

| seq | commit operationId | receiptId | 错误 |
| --- | --- | --- | --- |
| 31 | b743547b-5f9b-4fe9-9471-69010a3fbf05 | e080639c-58f5-4bac-809c-30662560fb88 | Tool execution cancelled. |
| 32 | 204d26e4-0d91-4151-8ead-b08f0bd843c3 | 1b0b6392-dc9c-47dc-80e7-bc646c2db184 | Model error interrupted tool execution. |

两persist请求帧71/73、确认72/74，冷tool_call seq27与两tool_result seq31/32匹配；沿用已有双结果反例。范围更正：该探针随后实际自动验证下一turn及正常dispose后独立冷Gateway新turn均Unpaired/新POST0；此前写成未新增探测有误。统计collector冷读期间原Gateway存活，该阶段没有新Gateway公开统计查询，也没有crash。无标准ACP client、permission optionId或cancel/drain/reconciliation报文，也无部署请求。沿用取消用量P1/M13.c/X05/X12，28项全部open、整体未完成/未通过/未验收、goal active。一次源码定位误用了不存在的src/gateway/project/ProjectRegistry.ts，rg exit2，不计代码覆盖或产品缺陷。

收尾：chunk6fef15在收紧非竞争组合后语法exit0；chunk9491ab确认六文档205个本地链接有效、尾随空白0、P-heading28、自有临时目录无残留。ps chunkc8b21e exit1/无行确认PID16087/16219退出，chunkd8f565确认HEAD不变。执行session50592已terminal，成功格未重跑，无install/build/deploy/commit/push或生产/测试修改。

## 2026-10-18 Gateway 预算拒绝冷 ledger 与真实 allow 统计对照

上一goal轮只交接，无新增证据，归类no progress；本轮先核对权威工作树HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1及已有dirty状态，再执行交接中尚未运行的[gateway-role-budget-ledger-probe.mjs](gateway-role-budget-ledger-probe.mjs)。仅修改C内证据脚本和六文档，保留其他dirty改动，无生产/测试/构建/部署写入。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/gateway-role-budget-ledger-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/gateway-role-budget-ledger-probe.mjs
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow --router-stats
```

预算probe语法chunke5a8b4 exit0，执行session42480/PID14724/chunk635860 exit0，首轮通过。生产createLocalGateway/startGatewayServer/GatewayWsClient/RemoteGateway/Session及实际native stdio参与；自有临时PILOT_HOME、唯一audit_tool、autoOrchestrate.enabled=false/subagentMaxTokens1，fetch调用即报错哨兵。实际native估算12>1拒绝，fetch/tool/stage/append均0，权限提示0/pending0；stdio包装仅观察真实module_call/response，唯一settle_invocation accounting为failed/single_attempt_estimate、30input/0output/30total、knownCostUsd=.000015、costSource=compatibility_estimate。12是native admission估算，30是compat账，不是provider用量或实付；无真实receipt是该已知未发送路径的边界。

live唯一turn_completed为model_error/usage{}；durable run state=completed/revision7/lastSeq6、finishReason=model_error/usage{}，公开usage为project/request0、modelUsage models=[]。独立reader PID14740读取实际16entries JSONL：read/replay diagnostics=[]、预算error seq10、标准usage事件0；operation started seq4、唯一terminal seq13/outcome=failed、lastAppliedSequence7，唯一turn_result seq15/stopReason=model_error/usage{}，commit receipt=c0f46a64-bb49-40a0-ac84-0d88bd9e398b。生产SessionAgentLoopOperationLedger以完整restoredEntries恢复state=terminal/resolution.outcome=failed，完整result深相等turn_result；replay usage{}，父子复读文件全文不变。正常业务failed在Gateway run表现completed是处理完成状态，不据此另立状态冲突问题。本轮补上前轮手动Loop探针未装配的真实Session ledger，但没有把compat费用账持久化/恢复的证明。

随后将[real-gateway-permission-matrix-probe.mjs](real-gateway-permission-matrix-probe.mjs)既有--router-stats受限模式从deny扩至独立allow，其他组合限制保留，scope文字随实际case变化。语法chunkac1af7 exit0；执行session1162/PID15167/chunk39e5d3 exit0，首轮通过，无失败轮次。真实Qwen3.5-27B兼容服务两HTTP200，权限request1、allow后audit_tool执行1；工具call/续接output/冷transcript同chatcmpl-tool-8e64989de7bf416a，两个完整生产raw的request/response均与实际wire匹配，顶层accountingKeys仍[]。

| 调用 | raw requestLogId | stats attemptId | provider input/output/total |
| --- | --- | --- | --- |
| model:1 | cdedcc76-2885-4e36-ba33-3835f36c40f6 | 53417572-14a4-48b1-9cea-b26431915cb6 | 3492 / 27 / 3519 |
| model:2 | 67d1259d-72b6-4ba8-9c03-bd18a5f4268a | 3d7afbee-34de-4901-bdb1-913774f7ab17 | 3539 / 21 / 3560 |

两stats均completed/usageSource=provider、role=subagent；该role沿用既有缺Agent工具启发式，不等于真实委派。raw合计7031input/48output/7079total，与live turn、durable run、公开session usage/modelUsage及独立冷transcript/replay全部一致。run revision35/lastSeq34/finishReason=completed；63entries/read及replay diagnostics=[]，两个标准usage seq24/58、tool call/result seq25/31、operation terminal seq60/completed，冷ledger recover=terminal/completed，文件不变。独立collector PID15212完整requestLog等两records，去掉内部perModelUsage后的aggregate等公开投影、完整models相等，stats全文不变；费用总.0035875/costSource=built_in_estimate，未报告nativeCost，非provider实付。

两格独立冷读时原Gateway仍存活；没有Gateway重开/SIGKILL、旧ModelInvoker settlement调用、异常权限恢复、标准ACP client或部署请求。正常allow正向只补此前deny统计覆盖，不覆盖取消空usage、Unpaired结果、unknown owner核对及持久费用结算反例。ACP十一门禁和部署未验收，环境未变化未重复appctl/Kubernetes空检查；沿用发送前估算P2/M13/X05，不新增或关闭P-heading。28项全部open，整体未完成/未通过/未验收，goal active。

收尾：chunkaf3fec确认六文档199个本地链接存在、尾随空白0、P-heading28，自有c-gateway-role-budget-*及c-real-gateway-permission-matrix-*目录无残留；chunk8ee8fd的ps exit1/无行确认PID14724/14740/15167/15212均退出，chunk3d9b19确认HEAD不变。去除预算probe未使用readdir导入后语法chunk59a85e exit0；两执行session均terminal，成功格未重复运行，无install/build/deploy/commit/push。

## 2026-10-18 角色预算 hook 终态的 JSONL 冷重放与账的边界

上一轮Loop/hook三格为progress，未有持久终态。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，只扩展C内[loop-role-budget-accounting-probe.mjs](loop-role-budget-accounting-probe.mjs)的独立`--cold-transcript`模式，保留旧模式。新增生产createDurableModelInvokerPort/AgentSessionEventRecorder/JsonlTranscriptWriter/commitTranscript，手动按既有fixture装配顺序recordAcceptedInput/startTurn、运行Loop、completeTurn/close；独立新进程只读TranscriptReader/Replay，未装配生产Session/transport operation ledger。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/loop-role-budget-accounting-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/loop-role-budget-accounting-probe.mjs --cold-transcript
```

语法chunk229621 exit0；执行session45845/PID12207/chunkd13f43 exit0，首轮全部通过，无失败轮次。沿用主agent仅audit_tool、native预算11>1拒绝，fetch/tool/stage/append/native attempt0、stats关闭；compat账29/0/29tokens、.0000145/compatibility_estimate在hook中完整可见，不存在真实provider usage。context准备与费用政策仍为受控输入。

| policy / 冷reader PID | entries / result seq | 冷result stopReason | result receiptId | replay消息数 |
| --- | --- | --- | --- | --- |
| 无策略 / 12223 | 8 / 8 | model_error | 1618eae5-2a05-4bb6-b7b1-6e2bb87bcec4 | 2 |
| 阈值0 / 12224 | 7 / 7 | tool_error | 77696ffb-fd23-497e-859c-4d91e6a98edb | 1 |
| 阈值1 / 12225 | 8 / 8 | model_error | fb807990-1925-48fc-9213-1a49c774465f | 2 |

三格每份JSONL均唯一model_stream_event/error，seq5保留原subagent_budget_exceeded/11>1；标准usage事件0。每格唯一turn_result带runtimeCommit，operationId为各turnId加:result、owner=transcript，完整result深相等live JSON投影。三格result/live/replay usage均{}、read/replay diagnostics=[]、fileUnchanged=true，父进程复读全文相同。无策略/高阈值含空assistant_message，零阈值在内置afterInvocation adapter阻断后续observer及该消息提交，所以entries/消息数量不同；这里只记录实际序列，不把空assistant本身另立缺陷。

关键边界：[durableModelInvokerPort](../../../../src/agent/modules/llm/durableModelInvokerPort.ts)只转发settleInvocation并记录request/model stream事件；[AgentSessionEventRecorder](../../../../src/agent/session/AgentSessionEventRecorder.ts)479-490提交turn result，不能由此称它持久化完整ModelInvocationAccounting。[sessionOperationLedger](../../../../src/agent/modules/transport/sessionOperationLedger.ts)需要显式start/accept/terminal及restoredEntries装配；本probe没有该owner，三格agent_loop_operation_*事件均0。故本轮没有ledger恢复查询或owner reconciliation结论，更不能把缺少的ledger事件补造成completed/incomplete或登记生产缺陷。先前定位误用不存在的TranscriptAgentLoopOperationLedger.ts路径exit2，随后读实际文件，非产品问题。

本轮证明受控费用政策产生的业务终态可经生产JSONL writer和独立reader保留；不能证明未发送估算账属于provider实付、可跨进程查询旧settlement，或Session/Gateway默认装配已完成。保留真实provider取消/receipt/usage/cost、权限和跨重启缺口；沿用既有发送前估算P2/M13/X05，不新增P-heading。ACP十一门禁、X12及部署未验收，28项open、整体未完成/未通过/未验收，goal active。仅编辑C文档/证据，无生产代码、测试、构建、部署变更。

收尾核验chunk4c672c：六文档191个本地文件链接有效、尾随空白0、P-heading28，tmpdir无c-loop-role-budget-*残留；ps chunk38c7d8 exit1/无行确认PID12207/12223/12224/12225均已退出；chunkae52af确认HEAD未变。session45845已terminal，成功三格未重跑，无install/build/deploy/commit/push。

<a id="2026-10-18-角色预算拒绝的-loop-hook-费用策略与终态边界"></a>

## 2026-10-18 角色预算拒绝的 Loop hook、费用策略与终态边界

上一轮真实ModelRuntime对照为progress，尚未验证角色预算拒绝的compat账是否进入Loop hook或turn结果。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅新增C内[loop-role-budget-accounting-probe.mjs](loop-role-budget-accounting-probe.mjs)及六文档。生产AgentLoop/createSidecarAgentTurnCapabilities、默认工具策略、Router/native token meter、模型端口、HookRuntime/LifecycleRuntime参与；context.prepareForModel为显式透传，费用回调为受控调用方策略。模型runtime的fetch调用即报错哨兵，无网络请求、模型输出fixture或真实provider调用。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/loop-role-budget-accounting-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/loop-role-budget-accounting-probe.mjs
```

语法chunkb7b571 exit0；执行session70250/PID10788/chunkb9e34d exit0，首轮三格全部完成，无失败轮次。配置autoOrchestrate.enabled=false/subagentMaxTokens1，parser diagnostics=[]。默认工具策略的实际prepare入参仅audit_tool，主agent端口decide结果isSubagent=true/orchestrating=false，native预算估算11>1拒绝。三格fetch/tool/stage/append均0、native onAttemptAccounting=[]、stats关闭/request0，自有storage根目录为空。

三格compat账相同：coverage=single_attempt_estimate、单failed attempt、estimated29input/0output/29total、knownCostUsd=.0000145/costSource=compatibility_estimate。29来自compat消息计数，非native admission的11，也非provider已报告用量。端口settlement与afterModel、PostModelInvocation payload、存在时的实际HookRuntime callback input均深相等：

| 受控费用政策 | afterModel / PostModelInvocation | 探针afterInvocation observer / StopFailure | 最终turn |
| --- | --- | --- | --- |
| 无费用callback | 均执行、同完整账 | 均执行 | error/model_error，原subagent_budget_exceeded |
| knownCostUsd > 0时阻断 | 均执行、callback一次同账 | 均未执行 | error/tool_error，C_ROLE_BUDGET_ESTIMATED_COST_LIMIT |
| knownCostUsd > 1时阻断 | 均执行、callback一次同账但不阻断 | 均执行 | error/model_error，原预算拒绝 |

三格均turns1、permissionDenials=[]、usage={}、turn_completed事件恰好1次；afterModel unit均started/completed/proceed。零阈值的hook可改变公开Loop终态并先于StopFailure返回，但不是产品默认美元限额或实际扣费。turn usage未包含该估算账，不声称它已进入turn/session费用；也不能把空usage当作取消丢已知用量，本例没有真实发送或provider usage。无receipt在已知未发送路径是正确边界，不新增审计缺失问题。

顺序责任核对：[AgentLoop](../../../../src/agent/loop/AgentLoop.ts)266-269先settle再afterModel，281-291调度afterInvocation后合并assembled.usage；[hostAdapters](../../../../src/agent/loop/plugins/builtin/hostAdapters.ts)35在内置afterInvocation adapter触发PostModelInvocation。因此零阈值格不是整个afterInvocation阶段未执行，而是内置adapter阻断了后续注册的探针observer；表格中的afterInvocation仅指该observer。最初相关定位命令包含不存在文件路径或zsh未匹配glob导致读取exit1/2，随后按实际文件定位，未运行测试或据读取失败登记生产缺陷。

此证据把前轮端口估算账推进到实际Loop生命周期消费，沿用发送前估算P2及M12.b.1/M13.a.2/b.1/X04/X05，不新增P-heading。createSidecarAgentTurnCapabilities只为in-process能力装配，未启动stdio/TCP sidecar或ACP；未运行Session、durable transcript/operation ledger、Gateway/SDK权限、crash或旧settlement恢复。真实provider/receipt/usage/cost分层、取消、权限与跨重启缺口均保留，十一ACP门禁及部署未验收；28项全部open、整体未完成/未通过/未验收、goal active。

收尾核验：chunkb9fff7检查六文档180个本地文件链接存在、尾随空白0、P-heading28，自有c-loop-role-budget-*无残留；ps chunka84b01 exit1/无行确认PID10788已退出，chunk6280b4确认HEAD未变。新增源码链接后的最终文档检查另行核对；成功三格未重跑，无install/build/deploy/commit/push。

## 2026-10-18 角色预算拒绝与真实模型显式选择的收据、冷统计对照

上一轮五格fixture链为progress，未验证原生token meter、生产ModelRuntime与实际sink。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，本轮仅新增C内[real-router-role-admission-probe.mjs](real-router-role-admission-probe.mjs)及六文档。通过自有SSH端口转发至既有jinan40 Qwen/vLLM服务，GET /models确认可达不计生成；未改远端服务或部署。生产parser固定audit/Qwen3.5-27B，autoOrchestrate.enabled=false/subagentMaxTokens1，tokenSaver和所有retry关闭，diagnostics=[]；native token meter，无模型输出fixture。两格消息/tools相同，仅metadata显式选同模型及会话/调用身份不同，端口均isMainAgent=true。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-router-role-admission-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-role-admission-probe.mjs
```

语法chunka6683f exit0。首session82956/PID9369/chunk377d38 exit1：真实显式控制请求已返回标准usage268/7/275，probe将含cache/nativeCost等undefined可选字段的canonical对象直接深比较仅三个字段的JSON投影失败。改C探针为JSON投影后比较，并用于持久stats对照；首轮后续receipt/cold断言未完成，不回填通过，也不新增生产缺陷。失败轮真实请求保留为额外一次发送，不能把本轮总发送说成只有一次；成功轮自身只有一次真实生成请求。

成功session96456/PID9554/chunkc318c0 exit0，独立collector PID9576：

| 场景 | decision / admission | fetch / stage / append | receipt / pending / stats记录 | 端口账 |
| --- | --- | --- | --- | --- |
| 主agent，仅audit_tool，无显式metadata | default/isSubagent=true；native估算14>1，subagent_budget_exceeded | 0 / 0 / 0 | 0 / 0 / 0 | failed/single_attempt_estimate；32input/0output/32total；.000016/compatibility_estimate |
| 同消息/tools，metadata显式选同模型 | explicit/isSubagent=false；正常stream | 1 / 1 / 1 | 1 / 0 / 1 | completed/attempts/provider usage；268input/7output/275total；.00014450000000000002/built_in_estimate |

两格orchestrating=false。拒绝发生在native attempt创建/结算之前，native onAttemptAccounting0；compat wrapper另按prepared消息计32tokens，不等同native admission的14，更不是provider报告的已使用tokens。拒绝格无raw/stat是正确的未发送边界，缺口在端口账仍将非零估算计入knownCostUsd；不另立receipt缺失问题。重复settle深相等。正向格真实HTTP200，wire SSE usage与标准usage、端口attempt及stats逐项相同；receipt requestBody/responseBody逐字等实际wire，success/responseComplete=true、caller=agent。

正向身份：invocationId=c-role-explicit-control:model:1，raw requestLogId=815924cb-9a85-465c-b733-c2579d7ccbe6，stats/settlement attemptId=fdbb9060-9fd6-499c-8033-fb252dcb9e74，stats role=main、projectPath在自有root。这里explicit路径的main分类已动态到实际Router/ModelRuntime/账；不证明上轮正常Gateway真实检测输入。原生stats唯一record及成本与native账一致；raw收据本身与stats各自保持事实来源，不从raw反造结算。

独立进程生产TokenStatsCollector读取正向journal，完整session（含aggregate/requestLog）和models与live JSON投影深相等；filesUnchanged=true，父进程复读raw不变。读取时原Router仍活，没有重建ModelInvoker端口查询旧账、Gateway重开/crash或权限恢复。费用均估算非实付，provider没有提供nativeCost；无Loop hook/turn/session transcript、Gateway/SDK或ACP装配。成功临时root c-real-router-role-KIp3CO在finally清理，SSH在finally关闭。

沿用M12.b.1/M13.a.2/b.1/X04/X05及既有发送前估算P2；分类/autoOrchestrate开关预算政策仍待owner裁定，不新增第29项。保留真实取消丢usage、内部retry漏attempt、receipt确认/写失败、stats与旧settlement恢复、权限和跨重启缺口；十一ACP门禁与部署均未验收。28个P-heading全部open，整体未完成/未通过/未验收，goal active。只写C审计证据，无生产/测试/构建/部署改动。

最终核验：修订后语法chunke2ff85 exit0；chunk8aaa3a检查六文档172个本地文件链接目标均存在、尾随空白0、P-heading28，tmpdir无c-real-router-role-*残留；ps chunk0d0aa3 exit1/无行确认PID9369/9554/9576均已退出。chunk6c652c确认HEAD未变，两个执行session均terminal；成功两格未重复运行，未构建/部署/commit/push。

## 2026-10-18 角色启发式到预算拒绝与兼容结算的受控链

上一轮新增真实Router正常deny文档及生产纯函数角色六格，属于progress，但未观测分类对模型端口的实际后果。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅新增C内[router-role-budget-accounting-probe.mjs](router-role-budget-accounting-probe.mjs)及更新六文档，保留真实provider/取消/receipt/权限及跨重启证据，不改生产代码或测试。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/router-role-budget-accounting-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/router-role-budget-accounting-probe.mjs
```

语法chunk008d60 exit0；执行chunk2102e5/PID7816 exit0，五格首轮全部完成，无失败轮次。生产parseRouterConfig实际解析固定synthetic/fixture模型、stats关闭、tokenSaver关闭、autoOrchestrate enabled与budget配置，所有格diagnostics=[]。经过生产createRouterRuntime、createRouterModelInvokerPort及withInvocationAccounting；仅token meter（输入9/输出0）和模型stream输出为fixture，fetch调用即抛错哨兵。主agent输入始终isMainAgent=true、请求消息相同、无子agent tag。五格日志orchGate=false，模型相同；未注入custom Router或手工构造decision替代decide。

| 输入差异 | parsed autoOrchestrate / budget | decision.isSubagent | model stream / native attempt回调 | 最终端口结算 |
| --- | --- | --- | --- | --- |
| tools仅audit_tool | disabled / 5 | true | 0 / 0 | failed，single_attempt_estimate，21/0/21tokens，.0000105/compatibility_estimate |
| audit_tool加Agent | disabled / 5 | false | 1 / 1 | completed，attempts，fixture usage9/1/10，.000006/fallback_estimate |
| 仅audit_tool，metadata显式选同模型 | disabled / 5 | false | 1 / 1 | 同上10tokens及估算费用 |
| 仅audit_tool，移除budget | disabled / 无 | true | 1 / 1 | 同上10tokens及估算费用 |
| 仅audit_tool，启用autoOrchestrate | enabled / 5 | true | 0 / 0 | 同首格21tokens及compat估算费用 |

两个拒绝格唯一事件为subagent_budget_exceeded（9 estimated > 5），无模型输出和原生attempt；21tokens来自compat wrapper对prepared.request.messages的独立计数，不能将其混同Router受控9tokens或真实已报告usage。原生Router预算门禁位于attemptId/try-finally之前，因此没有onAttemptAccounting；adapter无entries时返回undefined，compat wrapper仍生成单failed估算账。所有格重复settle深相等，修改返回usage为-1后再查询仍与原账深相等；这只是同实例查询幂等/对象隔离，不是跨实例去重或恢复。

生产调用边：[parseRouterConfig](../../../../src/router/config/parseRouterConfig.ts)517-535读取enabled，617-644不因disabled丢弃subagentMaxTokens；[subagentDetector](../../../../src/router/scenario/subagentDetector.ts)41-46将missingAgentTool并入isSubagent；[decideScenario](../../../../src/router/scenario/decideScenario.ts)18-26的显式分支按主标志直接返回。[RouterRuntime](../../../../src/router/RouterRuntime.ts)714-731只检查decision.isSubagent与budget，未检查autoOrchestrate.enabled；791-800的native accounting只在实际进入后续attempt循环finally发生。[routerModelInvokerAdapter](../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts)28-32/71-79收集native账，无记录时settle返回undefined；[accountingModelInvokerPort](../../../../src/agent/modules/llm/accountingModelInvokerPort.ts)49-80回退估算并保存WeakMap，error事件使failed=true，cost由stats.estimateCost计算，即使持久stats关闭仍能估价。

三执行格usageSource=provider是生产Router对fixture usage事件的分类，不代表真实provider；费用fallback_estimate、拒绝费用compatibility_estimate均非实付。全程fetchCalls0、各router.stats.snapshot().totalRequests0（明确stats关闭），不据此证明原生统计冷恢复。没有装配生产invocation sink或观察stage/append，故不将“fixture不写receipt”泛化成生产receipt缺陷；没有Loop hook/turn汇总、Gateway/SDK权限或跨进程重开。最小链证明分类可改变admission及返回账，是否要求disabled同时关闭该budget、是否应以owner身份覆盖启发式角色仍待契约owner裁定，不新增角色/配置P-heading。

本证据沿用既有“发送前拒绝或取消仍计为非零provider attempt估算费用”P2，补请求配置/admission拒绝分支；真实取消丢usage、内部retry漏attempt、raw receipt确认、stats/旧settlement分层、pending权限与异常重启缺口全部保留。ACP十一门禁及部署未验收，28个P-heading全部open，整体未完成/未通过/未验收，goal active。

最终检查chunk6744fd：六文档164个本地文件链接均存在、尾随空白0、P-heading28；ps chunk364eb6 exit1/无行确认PID7816已退出，chunk145dee确认HEAD未变。探针不创建自有临时目录或启动服务；无真实模型调用、无构建/部署/commit/push。本轮只写C内新探针与六文档，未重跑已通过五格。

## 2026-10-18 真实 Router 正常 deny 的逐笔统计、公开用量与独立冷读

上一轮checkpoint仅交接，未增加审核证据。本轮先核对权威工作树HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1及C内[real-gateway-permission-matrix-probe.mjs](real-gateway-permission-matrix-probe.mjs)，再读取原执行归档输出；没有重复成功的真实调用。探针新增受限`--router-stats`，必须同时receipt-identity/include-usage/case=deny，排除取消、followup、竞争裁决、suggestion与Responses组合。Router enabled，tokenSaver/autoOrchestrate显式关闭，scenario固定当前模型；进程PILOT_HOME临时指向自有caseRoot并在finally恢复，统计不写用户home。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=deny --router-stats
```

原执行语法chunk12083d exit0。首真实轮session34342/PID3720/chunk7ac734 exit1，两HTTP200/raw/live/run已一致7104input/82output/7186total；raw requestLogId分别de058cd0-3422-4d15-aeba-43210fd35495、d12591c2-d5af-431c-8a2d-56fb8605197f。失败点是probe将含perModelUsage的collector内部aggregate直接与公开aggregate比较；公开接口类型刻意不含该字段，非生产缺陷。C探针改为去掉内部perModelUsage后比较公开aggregate，并保留完整models对照。首轮后续断言未完成，不回填完整通过；失败历史保留。

成功轮session30648/PID3887/chunk3bea13 exit0，独立stats reader PID4161。两次Router日志均resolvedFrom=scenario、tier=undefined、orchGate=false。真实两HTTP200、deny正常送达、工具执行0；两生产raw receipt的request结构与透明proxy相同，response逐字相同，均success/responseComplete。raw顶层accountingKeys=[]不等于原生stats无结构化账。

| logicalCall后缀（共同前缀c-real-permission-deny-2） | raw requestLogId | stats attemptId | input/output/total | cost |
| --- | --- | --- | --- | --- |
| :model:1 | 186533f3-d5c1-430d-ad0b-77a9d4944ed8 | de3c0df8-5c24-47c2-b8b0-266554da8276 | 3492/26/3518 | .001785 |
| :model:2 | f1d5f2ff-c6b1-4cfa-990f-2d7f3b814428 | 3d274053-99f1-44b1-8d7c-b15c02fd9600 | 3612/55/3667 | .0018885 |

两stats记录均status=completed/usageSource=provider，含对应invocationId/attemptId及自有projectPath。总7104input/81output/7185tokens；cost=.0036734999999999997，costSource=built_in_estimate，不是provider实付账单。两记录及公开perRole/models.roles均为subagent，虽然本例装配当前主turn；本节只保留观察，尚未追溯其角色来源或产品语义，不凭标签新增缺陷。

公开RemoteGateway usageSnapshot/modelUsageSnapshot均scope=session、同sessionKey，2requests、同输入/输出及7185total；live turn_completed和durable run也一致。独立生产TokenStatsCollector进程冷读完整requestLog与两条磁盘records深相等，内部aggregate投影到公开字段后与公开aggregate深相等，完整models亦深相等，fileUnchanged=true；冷读前后journal全文一致。原Gateway在该读取时仍活，未做Gateway重开、进程crash或旧ModelInvoker settle恢复。

独立transcript reader读96entries，read/replay diagnostics均[]，单result为success/turns2。标准usage seq23=3518、seq91=3667，result/replay/operation均7185。tool call seq24与error result seq30共用chatcmpl-tool-b790ad1e5eeec5e6，permission_required；permission request为ff391a34-50b9-4c2f-b6af-3ba4868d7739。operation terminal seq93/outcome=completed，requestId=request-41829a5d-bb14-4f31-ac40-6ee6873d7430、streamId=stream-u0391ovsrui、lastAppliedSequence82；独立ledger恢复terminal/completed。transcript冷读fileUnchanged=true。

本例根目录c-real-gateway-permission-matrix-ZTEfsb、case deny-2-gaGcgn。成功输出较长存在工具展示截断，但归档保留exit0及上述关键对象，探针完整断言路径已核对；不为展示再次发真实请求。只增加固定scenario、正常权限拒绝路径的M13.b/c与X05正向证据，不覆盖内部retry、取消丢账、坏尾、写失败、跨项目归属、pending/crash/旧结算恢复，也不覆盖ACP标准adapter或部署。28个P-heading全部open，整体未完成/未通过/未验收，goal active；生产代码、测试、构建与部署未改。

角色来源续读（在上述观察之后）：[AgentSessionRuntimeBundle](../../../../src/agent/session/AgentSessionRuntimeBundle.ts)182-190将!config.isSubagent传给模型adapter；[routerModelInvokerAdapter](../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts)35-61在无modelOverride时将isMainAgent传给router.decide，stream的caller在83行另按options标记。[decideScenario](../../../../src/router/scenario/decideScenario.ts)18-26先处理explicit metadata，否则调用detectSubagent；[subagentDetector](../../../../src/router/scenario/subagentDetector.ts)15-46以主标志、用户tag或缺Agent/Task/launch_agent/spawn_agent类tools做OR。[RouterRuntime](../../../../src/router/RouterRuntime.ts)519取scenarioOutcome.isSubagent，796将其投影为统计role。因此stats角色有启发式来源，不是独立的实际委派证明；本probe allowedTools仅audit_tool（307-311行），但没有直接记录真实decide输入，不把静态可达推成真实分支已观测。

本轮直接导入生产detectSubagent/decideScenario，以无tag的audit_tool请求和固定模型做六格受控输入（env -u NODE_OPTIONS node --import tsx --input-type=module -e），chunk93e4f8 exit0，六次assert均通过，无provider/Gateway/stats写入：

| fixture | isMainAgent | 检测missingAgentTool | scenario decision.isSubagent |
| --- | --- | --- | --- |
| tools仅audit_tool | true | true | true |
| audit_tool加Agent | true | false | false |
| tools空数组 | true | true | true |
| tools未定义 | true | false | false |
| 仅audit_tool且metadata显式模型 | true | true（单独检测） | false（explicit分支不调用检测） |
| tools含Agent且显式子agent | false | false | true |

该对照说明同一主身份标志可因工具集或explicit路径得到不同统计role。是否应该表示启发式场景或实际owner身份须由契约owner裁定；未证实际预算/选模后果，不新增P-heading。首次定位误用不存在的stats/RouterUsageObserver.ts路径，rg exit2；随后以usage/RouterUsageObserver.ts导入及实际role写入点定位，不将查找错误记为产品缺陷。本轮另一次归档读取遗漏env -u NODE_OPTIONS，因缺proxy-preload.mjs启动失败，修正环境后成功，只影响辅助读取，不影响真实探针结论。

收尾核验：matrix探针node --check chunkaf44a3 exit0；PID3720/3887/4161均不存在（ps chunk0503d4 exit1/无行），tmpdir无c-real-gateway-permission-matrix-*残留。最终chunkcff2c0检查六文档150个本地文件链接目标均存在、尾随空白0、P-heading28；chunk7c2bda确认HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。成功真实轮未重跑，本轮只编辑C内六文档，既有生产/测试/lockfile等dirty改动保留。

## 2026-10-18 统计 project scope 与不存在 session 的公开投影

上轮home定位为progress，本轮核对同home内部投影归属。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，新增C内[stats-gateway-project-scope-probe.mjs](stats-gateway-project-scope-probe.mjs)。自有临时home下创建两个实际项目目录A/B，router/stats.jsonl包含两条完整synthetic记录，明确各自projectPath及不同session/invocation/attempt，分别5input/3output/8total和50/30/80；时间为本轮，费用0及provider标签均为fixture，非真实模型账。独立子进程在导入前设置PILOT_HOME，原生Gateway/model registry、builtinPlugins为空、标题provider空实现，fetch为调用即报错哨兵。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/stats-gateway-project-scope-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/stats-gateway-project-scope-probe.mjs
```

语法chunk2609b4 exit0；执行session9671/PID2862/child2872/chunkebb73e exit0，无失败轮次。对两个实际projectKey分别通过local.gateway公开usageSnapshot/modelUsageSnapshot查询四组，每组两接口；第二项目由生产registry实际resolve创建runtime，不用虚构projectKey代替项目装配，但没有创建真实业务session或turn：

| sessionKey输入 | usageSnapshot（两个projectKey相同） | modelUsageSnapshot（两个projectKey相同） |
| --- | --- | --- |
| 不传 | scope=project/request2/input55/output33，总88tokens | scope=project/单model88tokens |
| c-synthetic-project-a | scope=session/request1/8tokens | scope=session/单model8tokens |
| c-synthetic-project-b | scope=session/request1/80tokens | scope=session/单model80tokens |
| c-synthetic-missing | scope=project/request2/88tokens | scope=project/models=[] |

两个项目的完整usage/model结果逐项deepEqual，journal全文不变、fetchCalls0，await local.dispose后child自然exit0。两记录虽然带projectPath，rebuild仍按sessionId/全局聚合；缺session普通usage返回非零项目投影，不能把它当该session用量。model接口空数组同样不能与普通usage的project88视为同范围一致结果。

责任链：[ProjectRuntimeRegistry](../../../../src/cli/ProjectRuntimeRegistry.ts)1265-1290先resolve project runtime、以sessionId查询，session缺失就使用stats.snapshot并标scope=project；1303-1328按同一sessionKey调用modelUsageSnapshot，但scope仍按session是否存在选择。[TokenStatsCollector](../../../../src/router/stats/TokenStatsCollector.ts)443-470重建全局/小时/session分组，无projectPath过滤；205-213 modelUsageSnapshot传sessionId未命中则空。公开[类型](../../../../src/gateway/protocol/types.ts)400-455只有session/project scope及可选sessionId，没有本格可用的project过滤声明或missing-session错误规定，因此先保留为范围语义/接口一致性待owner裁定，不新增第29项。

此证据仅synthetic持久记录与公开in-process投影，没有真实provider/业务session归属、WS/SDK、权限/多租户政策、并发写入/多home、旧ModelInvoker结算、ACP或部署。沿用M13.c/X05持久归属门禁，不因文件可读或scope标签升级验收；28项全部open、整体未完成/未通过/未验收，goal active。生产代码、测试、构建及部署未改。

## 2026-10-18 Gateway 默认统计 home 与公开用量归属

上轮Gateway bootstrap三格为progress，但统计路径依赖进程环境仅有静态说明。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，新增C内[stats-gateway-home-probe.mjs](stats-gateway-home-probe.mjs)。自有临时目录A/B各放相同sessionId、不同invocation/attempt的完整synthetic journal：A为5input/3output/8total，B为50/30/80；费用0及usageSource/provider标签全为fixture，不冒充真实调用。每格独立进程，pilotHome/projectRoot参数均固定B，进程PILOT_HOME先A再B；原生model registry、builtinPlugins为空、标题provider空实现，fetch为调用即报错哨兵。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/stats-gateway-home-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/stats-gateway-home-probe.mjs
```

语法chunkb32b6a exit0；执行session33702/PID1235/chunk97f5cf exit0，两child自然exit0，无失败轮次：

| 进程PILOT_HOME / 参数pilotHome | child PID | 公开用量读取 |
| --- | --- | --- |
| A / B | 1245 | usageSnapshot(session)为scope=session、request1/input5/output3；modelUsageSnapshot(session)为8tokens；usageSnapshot(project)同聚合、scope=project |
| B / B | 1250 | 同接口request1/input50/output30/model80tokens，session/project聚合相等 |

两格均调用生产local.gateway公开方法，未直接读取stats私有字段作为接口结果；sessionId明确匹配，两份原journal在每格后逐字不变。fetch调用0，成功实例await local.dispose。无监听server/WS/SDK、prompt或provider调用，也未通过observe验证后续写入位置。

责任链：[LocalGatewayBootConfig](../../../../src/cli/LocalGatewayBootConfig.ts)39-48将options.pilotHome覆盖到返回env对象，但不修改process.env；[TokenStatsCollector](../../../../src/router/stats/TokenStatsCollector.ts)106-111无filePath时直接resolvePilotHome()取进程环境。Gateway1397-1398委托Registry1265-1328读取相应Router统计，因此本例公开API随进程环境而非仅随Gateway参数定位历史。YAML parseStats不保留filePath的静态证据沿用上节；不推所有自定义observer或显式filePath的直接Router都如此。

该观察把持久恢复的存储归属前提具体化：options.pilotHome与统计journal位置不能未经核对视为相同。未定义或验证多租户政策，不据此另立跨租户泄露/权限问题；同进程多Gateway、并发写入、真实费用、旧ModelInvoker settlement、ACP及部署仍缺对应证据。沿用M13.c/X05归属/恢复门禁，不新增或关闭28项P-heading，整体未完成/未通过/未验收，goal active。仅改C文档和证据，生产代码、测试、构建、部署未改。

最终核验：探针node --check exit0，六文档132个本地文件链接目标存在、尾随空白0、P-heading28。PID1235/1245/1250均不在，tmpdir下c-stats-gateway-home-*为空，HEAD未变；成功两格未重复运行。

## 2026-10-18 schema 异常在 Gateway bootstrap 的实际传播

上轮Router构造四格为progress，本轮补到实际生产装配函数。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅新增C内[Gateway bootstrap探针](stats-schema-gateway-boot-probe.mjs)，自有临时目录各放pilotdeck.yaml和router/stats.jsonl。每格独立子进程在导入前设置PILOT_HOME为该目录，调用createLocalGateway({projectRoot,pilotHome})及原生模型registry；fetch改为调用即报错的哨兵，builtinPlugins为空，标题provider显式空实现。所有统计记录明确c-synthetic，5input/3output/8tokens及零费用都是fixture，非provider事实。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/stats-schema-gateway-boot-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/stats-schema-gateway-boot-probe.mjs
```

语法chunke6d3e0 exit0。首session53711/chunk8c9e17 exit1：缺usage格的TypeError/构造失败及文件不变断言已成立，随后期望stackFrames包含createLocalGateway失败。默认Error.stackTraceLimit不足以采到外层；probe加stackTraceLimit30、保留最多20个相关帧后复跑。首轮没有完成后两格，不回填其成功；这是探针采集/断言错误，不新增生产问题。

成功session24109/PID99753/chunk36e46b exit0，三child均自然exit0；exit0表示观察成立：

| journal / YAML stats | child PID | createLocalGateway结果 |
| --- | --- | --- |
| 一条完整记录+合法JSON缺usage / enabled true | 99763 | 同步抛TypeError: Cannot read properties of undefined (reading 'inputTokens')，无返回local |
| 一条完整记录+语法坏JSON / enabled true | 99768 | 创建成功，registry.resolve同默认runtime，global/session/model为1request/5input/3output/8tokens |
| 同缺usage文件 / enabled false | 99784 | 创建成功，global requests/input/output/cost均0、models空/session缺 |

失败格原始栈为bumpAggregate516→createDataFromRecords446→rebuild299→collector116→usage observer36→Router213→ProjectRouterRuntimeBundle70→ProjectRuntimeResourcesBundle249→ProjectRuntimeRegistry.buildRuntime1457→resolve1338→createLocalGateway791。三格fetch哨兵networkCalls0，stats全文不变；成功格await local.dispose，失败格由生产catch启动异步rollback后原样rethrow，probe等待100ms且子进程自然退出。stderr仅SQLite实验提示；未据退出/无日志宣称所有rollback资源、句柄或关闭竞态均验收。

配置与传播责任：[ProjectRuntimeRegistry](../../../../src/cli/ProjectRuntimeRegistry.ts)1545-1571在Router启用时补默认stats.enabled=true；[parseRouterConfig](../../../../src/router/config/parseRouterConfig.ts)650-739的parseStats保留enabled/pricing/baseline/retention，不保留filePath，实际默认collector从进程resolvePilotHome定位router/stats.jsonl。[LocalGatewayBootConfig](../../../../src/cli/LocalGatewayBootConfig.ts)39-48只构造传递env，不修改进程环境，故探针必须在独立进程导入前设置PILOT_HOME，不能只依赖options.pilotHome来隔离collector。Gateway791同步resolve默认项目，1541-1545 catch原样重抛并发起rollback；Registry1473-1482同样安排bundle清理后重抛。未修改这些生产路径。

动态范围为受控文件下in-process Gateway bootstrap，不是启动监听服务或远程WS/SDK、submitTurn、真实provider、自然损坏/迁移、ACP或部署；未证明正常writer会产生缺usage行。关闭统计只绕过历史读取，不等于费用归零或恢复完成。沿用M13.b.2/X05门禁，28项全部open、整体未完成/未通过/未验收，goal active。辅助定位引用不存在的ensureRouterConfig/test路径仅为读取失败，未运行测试，不作生产缺陷；生产代码、测试、构建及部署未改。

最终核验：修订后探针node --check chunk3945d2 exit0；六文档128个本地文件链接目标存在、尾随空白0、P-heading28。PID99753/99763/99768/99784均不在，自有c-stats-schema-gateway-*目录为空，首session53711和成功session24109均terminal；成功三格未重跑，HEAD未变。

## 2026-10-18 schema 冷读异常到 Router 构造的传播

上轮collector四格为progress，但未动态触达Router构造。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅扩展C内[统计schema探针](stats-schema-cold-read-probe.mjs)的独立--router-construction。沿用显式synthetic首/中/末完整JSON，唯中记录缺usage；每格独立临时目录/子进程。生产createRouterRuntime使用原生usage observer，注入模型方法均为调用即计数/抛错的哨兵，没有真实provider或模型输出fixture。原collector四格不重复运行。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/stats-schema-cold-read-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/stats-schema-cold-read-probe.mjs --router-construction
```

语法chunk263925 exit0；session58407/PID97477/chunk6207e3 exit0，四child均exit0表示观察断言成立，不是构造失败的产品分支通过。本模式无失败轮次：

| Router/stats配置 | child PID | 构造结果 |
| --- | --- | --- |
| Router启用、stats启用、无retention | 97487 | TypeError: Cannot read properties of undefined (reading 'inputTokens') |
| Router启用、stats启用、retention86400000 | 97493 | 同一TypeError |
| Router启用、stats关闭 | 97494 | 成功；global requests/input/output/cost均0、models空、session缺 |
| Router关闭、stats配置启用 | 97495 | 同关闭统计的空投影 |

四格modelCalls0、stats全文不变，目录均只有stats.jsonl，无新增lock/tmp。失败栈完整保留bumpAggregate516→createDataFromRecords446→rebuild299→collector116→createNativeRouterUsageObserver36→createRouterRuntime213。成功格await router.shutdown完成；失败格没有返回Router，probe只捕获并记录原异常，没有替换生产错误处理。关闭统计没有读取历史账，空投影不证明零费用或reconciliation完成。

责任边：[RouterRuntime](../../../../src/router/RouterRuntime.ts)204-214将stats.enabled限制为Router enabled且stats配置启用，然后同步构造默认observer；[RouterUsageObserver](../../../../src/router/usage/RouterUsageObserver.ts)33-37同步new collector，均未在此捕获异常。[ProjectRouterRuntimeBundle](../../../../src/cli/ProjectRouterRuntimeBundle.ts)54-88 stage直接调用createRouterRuntime并随后赋this.router；此项目装配边仅静态读取，不冒充实际bundle/Gateway启动证据。尚未验证外层registry/调用方如何呈现错误，亦未证明正常生产writer会产生缺usage记录。

辅助定位曾引用不存在的providers/native、ProjectRuntime路径及一个glob，均未执行任务测试或生产操作；只是路径定位失败，不登记产品缺陷。动态范围为synthetic journal下Router构造，不覆盖Gateway/ACP启动、真实provider/自然损坏/迁移、旧ModelInvoker结算或部署。沿用M13.b.2/X05恢复门禁，28项全部open、整体未完成/未通过/未验收，goal active；未修改生产代码、测试、构建或部署。

最终核验：变更探针node --check exit0，六文档123个本地文件链接目标存在、尾随空白0、P-heading28。PID97477/97487/97493/97494/97495均不在，自有c-stats-schema-cold-*目录为空；成功四格未重复运行。HEAD未变，其他既有改动保留。

## 2026-10-18 统计 schema 不完整与语法坏行的冷读边界

上轮真实retention append是progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，新增C内[stats-schema-cold-read-probe.mjs](stats-schema-cold-read-probe.mjs)，只构造自有临时统计文件并启动四个独立生产TokenStatsCollector。输入全部明确标记c-synthetic，费用/usage均为fixture，不借用真实provider身份或生成新调用。相同首末完整记录（各5input/3output/8total）之间放置一条语法坏JSON，或完整JSON但省略usage的中间记录；默认无retention和24h retention各对照一次，时间戳取本轮当前时间，无过期记录。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/stats-schema-cold-read-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/stats-schema-cold-read-probe.mjs
```

语法chunk49f32c exit0；执行chunk9774a9/PID96512 exit0，无本探针失败轮次。exit0表示观察断言成立，不是产品恢复通过；child显式捕获构造异常以记录原始TypeError：

| 中间记录 | retentionMs | child PID | 生产结果 |
| --- | --- | --- | --- |
| 语法坏JSON | 未配置 | 96522 | 构造成功，首末requestLog严格相等，global=session aggregate，2requests/16tokens |
| 合法JSON/缺usage | 未配置 | 96523 | 构造抛TypeError: Cannot read properties of undefined (reading 'inputTokens')，无global/session/model结果 |
| 语法坏JSON | 86400000 | 96524 | 同默认正向，2requests/16tokens |
| 合法JSON/缺usage | 86400000 | 96525 | 同默认TypeError，未得到collector实例 |

四格stats.jsonl全文不变，目录清点只有stats.jsonl，无额外lock/tmp文件。错误栈逐格同为TokenStatsCollector.ts:516 bumpAggregate→446 createDataFromRecords→299 rebuildFromJsonl→116 constructor。源码276-299仅在逐行try内解析/筛sessionId和startedAt，createDataFromRecords调用位于该catch之外；443-470逐记录聚合，514-517直接解引用record.usage.inputTokens。因此语法无效行被隔离不等于schema不完整行也被隔离。retention格未触发过期清理，不推其他过期/锁竞争组合。

这将此前“坏尾只吞紧邻完整记录”的结论限制到对应语法坏行fixture，不扩成所有坏数据；本例没有证明受支持生产writer会写出缺usage记录，也未测试真实损坏、迁移历史、Router/Gateway启动、provider、ACP或旧ModelInvoker结算。沿用M13.b.2/X05恢复门禁，不新增或关闭P-heading，28项全部open、整体未完成/未通过/未验收，goal active。生产代码、测试、构建及部署未改。

最终验证：探针node --check exit0，六文档119个本地文件链接目标存在、尾随空白0、P-heading28。PID96512/96522/96523/96524/96525均不在，自有c-stats-schema-cold-*临时目录为空；未重复运行成功四格、未执行测试或部署。此条件证据不改变其他真实provider/Gateway权限/ACP及部署结论。

## 2026-10-18 retention 真实 append 与 ACP/部署入口复核

上轮归档重放是progress，但未覆盖实际retention observe/append。本轮仅在C内[settlement探针](real-router-settlement-receipt-probe.mjs)增加--stats-tail-retention（要求--stats-tail-history），给生产Router及独立collector均配置retentionMs86400000，沿用首笔完整后追加受控半JSON、再完成两笔的装配。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --stats-write-control --stats-tail-history --stats-tail-retention
```

语法chunkac94bf exit0；运行session4098/PID95582/chunk26c696 exit0，cold PID95634 exit0。本模式无失败运行，三笔均真实HTTP200、23input/8output/31total、单completed/provider attempt、重复settle相等，invocation前缀c-router-settlement:model:1：

| turn / invocation后缀 | attemptId | 完整生产requestLogId |
| --- | --- | --- |
| turn-1 / :1 | cae631fd-3729-4d96-92a0-356e258c0abe | a426ac26-4ea2-4752-a003-aae5cdaae1ee |
| turn-2 / :2 | 217231b1-fa94-415d-a32c-48c968ea010e | 70517bcf-55f8-4e19-a0f6-483d4e356b7f |
| turn-3 / :3 | bac5a4f0-2c9a-4f95-acbd-dcdea688372f | 10bfa2ac-6d18-493a-aff8-46510afc63fe |

fetch/stage/append各3，三完整responseComplete raw的requestBody及responseBody逐字等实际fetch。live3requests/69input/24output/93tokens/估算0.0000705；正常shutdown后独立生产collector的requestLog严格等第1/3笔，global=session aggregate、model为2requests/46input/16output/62tokens/0.000047000000000000004。journal三物理行，第1/3行完整，第2行半JSON+完整记录；suffix精确等第二笔持久对象，整行解析失败。stats及raw冷读全文不变，firstHistoryPreserved/lastCompleteRecordRecovered=true。

[TokenStatsCollector](../../../../src/router/stats/TokenStatsCollector.ts)259-267在retention分支以withRetentionJournalLock执行appendFileSync，失败时fallback；本例无锁竞争/过期项，只证明该实际分支同样不修补半行分隔。不能由此评价锁超时fallback、并发compaction或真实short write/SIGKILL/断电。与默认无retention三笔及上轮过期清理归档重放分开，估算不是provider实付；旧ModelInvoker结算/owner reconciliation、Gateway权限与ACP未由此恢复。

ACP/部署只读复核：package.json21-24仍只有pilotdeck及pilotdeck-agent-loop-sidecar；CLI26-36构造AgentLoopSidecarServer后serve或TCP，契约第3行仍明确目标契约/未实现/未验收。本轮未跑启发式全源码扫描或向Module Protocol重复发ACP报文，不声称标准client互操作。`command -v appctl` chunkdb4d9f exit1无输出；`kubectl config current-context` chunk7e1610 exit1/current-context is not set，没有集群API/构建/发布请求；旧默认API refused仍仅历史。辅助定位测试文件的shell glob和不存在的src/router/types.ts各失败一次，仅为定位错误，不作产品缺陷、未运行测试。

沿用M13.b.2/X05及ACP十一门禁、权限恢复和部署缺口，28项全部open、整体未完成/未通过/未验收，goal active。无生产代码、测试、构建或部署变更。

最终核验：六文档117个本地文件链接目标存在、尾随空白0、P-heading28；探针语法已通过，成功格不重复运行。PID95582/95634均不在，tmpdir下c-real-router-settlement-*为空。git diff --stat仍仅显示原有未暂存pnpm-lock.yaml变化，C目录仍未跟踪，不能用该stat展示C新增证据；本轮写入仅上述C探针和六文档，保留其他既有改动。

## 2026-10-18 retention 构造清理与归档坏行重放

在三笔真实结果归档后，补此前明确未覆盖的retention构造/清理分支。[独立探针](stats-retention-tail-replay-probe.mjs)仅复制session5348/chunk51ea89的三笔持久统计投影到自有临时文件，同样将半JSON前缀粘在第二笔前；没有生成新的provider请求或raw收据。记录真实时间戳不改写，入口断言这些记录仍在24h保留期内；额外过期项明确标记c-audit-synthetic-expired、时间2000年，仅用于触发清理，不算真实调用。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/stats-retention-tail-replay-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/stats-retention-tail-replay-probe.mjs
```

语法chunkccb3db exit0；执行chunk79493f/PID93975 exit0，无本模式失败轮次。每格使用独立生产TokenStatsCollector子进程，随后再开第二reader，retentionMs均86400000：

| 临时journal | 首reader / 二次reader PID | 首次读取后文件 | 两次global/session/model |
| --- | --- | --- | --- |
| 三笔归档投影及中间坏行，无过期项 | 93985 / 93986 | 全文不变，坏行仍在 | 仅第1/3笔、2requests/46input/16output/62tokens/0.000047000000000000004 |
| 同文件前加显式过期sentinel | 93987 / 93988 | 构造清理后仅第1/3笔两完整行，sentinel及坏行均消失 | 与上格精确相同，两次投影相等 |

两格逐笔requestLog严格等归档第1/3笔完整持久对象，session aggregate等global，二次冷读文件均不变。费用来源保留built_in_estimate，不是实付。未以live collector observe重算费用，也没有新Router/ModelInvoker settle调用。

源码责任：TokenStatsCollector99-118仅在rebuild标记expiredRecordsLoaded时调用compactRetainedRecords；276-309跳过坏JSON、发现过期记录置标志；310-344的清理重新读取可解析记录、过滤过期、临时文件写入并rename。故无过期时不因存在坏行自动改写；有过期触发清理时坏行会消失，而粘连完整suffix没有被单独解析，第二笔仍遗漏。此为受控归档重放的构造行为，不推所有retention读都会删除坏行或实时append/锁竞争安全。

沿用M13.b.2/X05：全有效JSONL和稳定二次冷读不能证明逐发送账完整。真实写中断/断电、retention实时append/竞争、旧settlement、Gateway/ACP权限及部署仍未验。28项全部open、整体未完成/未通过/未验收，goal active；生产代码、测试、构建及部署未改。

最终检查：两探针node --check均exit0，六文档115个本地文件链接目标存在/尾随空白0/P-heading28，新增章节锚点与README链接对应，HEAD未变。PID92123/92288/92319/93975/93985/93986/93987/93988均不在，tmpdir下两种自有探针目录均为空。提取旧输出时首个辅助Node命令遗漏env -u NODE_OPTIONS，因全局preload文件缺失在启动前失败；清除此变量后从原chunk51ea89成功提取并核对全部三笔/冷读结果，不是provider或生产缺陷。本轮未重跑三笔真实调用。

## 2026-10-18 坏尾前后完整历史与三笔真实调用

上轮已取得真实动态结果但未写入六文档，本轮完成归档与范围收窄，属于progress。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；C内[settlement探针](real-router-settlement-receipt-probe.mjs)新增独立--stats-tail-history，要求--include-usage --stats-write-control。先完成第一笔真实调用，直接向自有临时stats.jsonl追加半行`{"sessionId":"c-audit-incomplete-tail",`，再以不同invocationId/turnId完成两笔；使用生产ModelRuntime/Router/ModelInvoker/raw sink及默认无retention统计，不修补坏行。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --stats-write-control --stats-tail-history
```

首轮session74548/PID92123/chunkf7c0e7 exit1，在比较首条持久JSON与live对象时遇到projectPath/tier/cache/nativeCost等undefined字段被JSON省略。改用`JSON.parse(JSON.stringify(live))`比较持久投影；属于探针比较错误，不登记生产缺陷。首轮未完成独立冷读，不借用其未打印的另两笔结果。

成功轮session5348/PID92288/chunk51ea89 exit0，独立cold PID92319 exit0。三笔均真实Qwen HTTP200、23input/8output/31total、单attempt completed/usageSource=provider，逐笔重复settle相等：

| turn / invocation后缀 | attemptId | 完整生产requestLogId |
| --- | --- | --- |
| turn-1 / :1 | 2dc51633-a769-41db-b184-63c0de294e2f | f50847da-dd19-47ea-b346-12740154b25c |
| turn-2 / :2 | cc23b08e-497c-4116-8c0e-79c19c137216 | f93392e5-9164-4597-9c49-f2d1fa34653d |
| turn-3 / :3 | 8c114a9d-db8b-4814-9075-24f0aec37a11 | 6e9555f4-054d-4c00-8715-5ef9c325dab7 |

invocation完整前缀为c-router-settlement:model:1；fetch3/stage3/append3，三条responseComplete=true raw的requestBody/responseBody与实际fetch逐字相等，标准usage、live requestLog及settlement attempt逐笔身份/用量一致。每笔built_in_estimate约0.0000235，live合3requests/69input/24output/93tokens/0.0000705。

正常shutdown后journal为三物理行：第1行完整等首笔；第2行为受控半JSON加第二笔完整记录，整行无法JSON.parse，但去掉精确fixture前缀后的suffix与第二笔持久投影相等；第3行完整等第三笔。首笔journal原文前缀保留。独立生产TokenStatsCollector冷读requestLog严格等第1/3笔，global与session aggregate相等，model投影合2requests/46input/16output/62tokens/0.000047000000000000004；缺失仅第2笔。冷读stats及三完整raw全文不变，无新provider调用。

本例将“坏尾吞掉后续统计”收窄为“本条件下吞掉紧邻粘连的完整记录，已有及再后完整行仍可读”。受控在线追加半行不是启动前坏尾，也不证明真实write中断/SIGKILL/断电；retention、并发写入、Gateway/ACP及旧ModelInvoker费用核对未测。统计遗漏不代表provider未返回或实付为零，完整raw也不关闭逐发送计账门禁。沿用M13.b.2/X05，不新增/关闭28项P-heading，整体未完成/未通过/未验收，goal active。

本轮复核PID92123/92288/92319均不在，自有c-real-router-settlement-*临时目录未发现；未重跑已成功三笔，未修改生产代码、测试、构建或部署。

## 2026-10-18 统计 journal 无换行断尾与后续真实调用冷读

上轮配置费用历史冷读为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅扩展C内[settlement探针](real-router-settlement-receipt-probe.mjs)独立--stats-tail=unterminated|newline。临时stats.jsonl在Router构造前预置`{"sessionId":"c-audit-incomplete-tail",`，第二格只增加末尾换行；模型响应完全不改写，分别运行生产ModelRuntime/Router/ModelInvoker/raw sink/默认无retention统计，再正常shutdown及独立collector重建。此预置是模拟未完成物理行的fixture，不是向实际write中途注入SIGKILL、short write或断电。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --stats-write-control --stats-tail=unterminated
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --stats-write-control --stats-tail=newline
```

| 观察 | 无换行断尾 | 带换行对照 |
| --- | --- | --- |
| 运行 | session96544/PID90987/chunkdcee3a exit0 | session55634/PID91064/chunk751ea6 exit0 |
| 真实用量/次数 | 23input+8output=31/单请求 | 23input+8output=31/单请求 |
| attemptId | 72c78daa-f09d-4062-a6b5-6c42dbab6a1f | 3ab05690-5b83-47fc-8de6-cdfab4c4042c |
| 完整生产requestLogId | cf4f16f9-c569-4233-9b32-2c5bb01546cc | 1d06005d-3b46-4e3f-b168-cc1da1ee6f2a |
| live结算/统计 | completed/provider usage31/request1，built_in_estimate约0.0000235 | 相同token与估算金额，独立attempt |
| 独立冷collector | request0/input0/output0/cost0，models空/session缺 | request1/31tokens/约0.0000235，完整global/session/model等live |
| 物理坏行 | 唯一行647bytes，含半JSON及新完整记录 | 第一行39bytes半JSON；第二行完整记录 |

两格均stage1/append1、success/responseComplete raw receipt1，原文usage与标准事件/单attempt一致；重复settle相等。精确取出文件预置前缀之后的suffix，可JSON.parse为与live requestLog[0]完全相同的完整新记录，证明新统计实际写入，不是append根本未发生。无换行格整行仍无法解析，新记录随旧半行一起被跳过；有换行格跳过旧坏行后新记录可恢复。冷reader exit0，stats文件及raw receipt逐字不变，不人工补换行或改写记录。两次模型请求的tokens恰相同，仍是独立调用，不能混用attempt或收据身份。

[TokenStatsCollector](../../../../src/router/stats/TokenStatsCollector.ts)99-128构造时rebuild后直接O_APPEND打开，无坏尾隔离；259-273只追加`JSON.stringify(record)+换行`，不处理既有末尾分隔；276-299按换行拆分并catch跳过JSON解析失败。探针的malformed列表来自自有逐行解析，生产接口只返回空投影，没有本轮可引用的坏行诊断返回；不能把probe诊断称生产错误报告。此次读取不覆盖retention、已有多条有效历史的保留、并发写入或任意故障点，也不证明OS实际产生该半行的概率。

本格将M13.b.2/X05中未覆盖的journal断尾条件推进为受控反例，沿用既有持久统计/结算恢复门禁，不新增或关闭P-heading，28项全部open。raw仍完整不等于统计费用可恢复，冷统计空也不等于provider未返回或实付为零；约0.0000235是内建估算。旧ModelInvoker跨进程settle、Gateway/ACP权限与取消排空、真实SIGKILL写中/断电和部署本轮均未验，整体未完成/未通过/未验收，goal active。

最终验证：变更探针node --check exit0，六文档111个本地链接有效/尾随空白0/P-heading28，HEAD未变。PID90987/91064均不在，临时c-real-router-settlement-*目录为空；未修改生产代码、测试、构建或部署。

## 2026-10-18 配置价格、真实用量与变更价格后的历史冷投影

上轮completed重放验证为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅扩展C内[settlement探针](real-router-settlement-receipt-probe.mjs)的--configured-cost-cold。沿用生产ModelRuntime/Router/ModelInvoker/raw sink/原生stats和独立collector；明确配置audit/Qwen3.5-27B input2/output7美元每百万token，真实单次生成后正常shutdown，再给新进程collector input200/output700价格，比较完整历史投影和同usage新估算。两组价格均为审计fixture，不是上游报价。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --stats-write-control --configured-cost-cold
```

session88481/PID89434，chunke12f14 exit0，本模式无真实运行失败轮次：

- 唯一真实Qwen请求，raw usage23input/8output/31total与标准usage和单attempt相等。生产完整success/responseComplete receipt591f244f-9074-4ade-8c04-34c8aadf1e76，logicalCall c-router-settlement:model:1，stage1/append1；本模式没有独立proxy报文逐字对照，不把raw收据内usage一致说成全报文wire identity已验。
- attempt437601a2-7fb8-48f4-b141-ab71b86c395f为completed/usageSource=provider，无nativeCost。costUsd/knownCostUsd=(23×2+8×7)/1e6=0.000102，costSource=configured_price；重复settle完全相同。原生stats requestLog保留同invocation/attempt/usage/status/source，input cost0.000046/output0.000056，global/session/model totalCost及baselineCost同0.000102、saved0。
- 独立collector使用100倍价格：完整global/session/model投影deepEqual原值，requestLog与stats.jsonl中的历史cost/source不变；同usage调用新estimateCost得到0.0102，证明新配置确实生效于新估算，而不是被忽略。stats文件逐字不变，raw receipt逐字不变，cold exit0。冷reader不生成模型，只读取统计及纯计价；未查询新ModelInvoker的旧settlement，也未模拟崩溃。
- 费用来源责任：当前[priceUsage](../../../../src/router/usage/cost.ts)1-16优先有限非负nativeCost，否则使用价格表；[lookupModelPricingWithSource](../../../../src/router/utils/modelPricing.ts)74-98将精确provider/model配置标configured_price，内建/兜底分开。[RouterRuntime](../../../../src/router/RouterRuntime.ts)775-805用相同定价输出attempt账并observe，1055-1082的estimateUsageCost委托stats；[TokenStatsCollector](../../../../src/router/stats/TokenStatsCollector.ts)470-555重建聚合使用已存record.cost.total/costSource，不重新调用当前价格表。此为实际读取范围，不扩成所有价格规则、热加载、retention迁移或币种转换验收。
- 成功运行后，新增模式互斥校验首次编辑引用了下方尚未声明的protocol变量，静态读回发现后移至声明之后；未运行该中间版本，无provider失败轮次可登记。新配置参数块用vm本地执行验证通过（无真实调用），cold reader预读同时保留ENOENT兼容，避免破坏已有stats-write-error模式；该旧模式本轮未重跑，不将改动说成回归验收。

原生结构化统计能保留已记录金额及来源是局部正向，不代表provider实付、计费币种转换、retry全attempt、持久写确认/唯一结算或旧ModelInvoker跨进程恢复。本轮无Gateway权限/ACP交互或部署，不关闭任何28项问题；原close_session/14474与completed重放14504证据保留，整体未完成/未通过/未验收，goal active。PID89434已不在，临时c-real-router-settlement-*目录复核为空。

最终验证：探针node --check与本地参数块检查通过，六文档109个本地链接有效、尾随空白0、P-heading28，HEAD未变。无生产代码、测试、构建或部署变更。

## 2026-10-18 正常重开后 completed run 重放、防重与失效权限

上轮正常Gateway重开/deny消费为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，在C内[matrix probe](real-gateway-permission-matrix-probe.mjs)新增受限 --remember-completed-replay（要求 --remember-gateway-restart）。沿用正常关闭原Gateway、独立进程重建的装配；在新turn之前原样重提旧completed run，再改message重提。重放期间记录实际fetch/工具/sink计数及transcript和invocations目录逐字快照，历史permission事件只尝试旧allow+remember，不人为重建请求。该计数wrapper仍透传fetch，不替换provider响应。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --remember-followup --remember-gateway-restart --remember-completed-replay --case=allow
```

session55066/PID88020，chunkd73d77及最终chunk4544d9 exit0，replacement PID88103 exit0，本模式无失败轮次：

- 首turn正常allow+remember/实际execute1，completed/revision48/seq47/7035input+61output=7096。独立首轮76entries/read及replay diagnostics=[]、operation terminal/completed；tool chatcmpl-tool-8cdc3acc9e5be22f一调用一结果，结果receipt15af2ca6-ec6e-405f-9578-76f80d056bd4/operation7881a27d-e688-42c8-9c4a-71e7b8a05df2。
- 新Gateway对原样旧run重放47条events，与run_events逐项deepEqual，含turn_completed/usage7096和旧permission8c5b5432-38bf-453c-8e7c-fefe34b42aa9。该旧request尝试allow+remember delivered=false，rulesAfterReplay=[]；fetchCalls0、toolCalls0、stage0、append0，旧run/events逐项不变，transcript及invocations目录路径/全文快照相等。随后改message同run只返回一个error/conflict，仍无发送或持久变更；此“只重放”计数窗口止于提交独立新run之前。
- 真正的新turn c-real-permission-allow-1-after-allow出现新permission5b48c458-777f-4d30-b3c8-ce89c6eb158c，提示时仅user bash规则、无session audit_tool；deny delivered=true、迟到allow=false，replacement execute0/总execute1，tool chatcmpl-tool-b8b4e18e1fbf7381为permission_required结果。新run completed/revision91/seq90，7305input+103output=7408；旧run在新turn后仍相等。历史permission重放没有使新请求继承allow。

| 实际请求 | 生产requestLogId | input/output/total |
| --- | --- | --- |
| 首turn model:1 | 42c2d4a7-e0d9-475e-9d7d-f29c0b97ea51 | 3494/27/3521 |
| 首turn model:2 | c8df4ad7-fa5e-4d35-8947-0251cde6e253 | 3541/34/3575 |
| 新turn model:1 | 87406564-6c84-4d75-b5c0-20f2c41c2635 | 3592/27/3619 |
| 新turn model:2 | a677ddbf-9754-4a03-9a9d-4f424c9d9083 | 3713/76/3789 |

四次真实HTTP200/四条完整success/responseComplete收据，request结构及response原文逐笔匹配透明proxy，stage/append UUID有序一致；旧run重放不增加第五POST或receipt。独立最终193entries冷reader两success turn_result为7096/7408，四标准usage等wire，replay14340input+164output=14504，read/replay diagnostics=[]、文件逐字不变。没有第二turn独立Context validator或ModelInvoker旧settle调用，不从冷投影一致推这些门禁通过。

只读补查[InProcessGateway](../../../../src/gateway/client/InProcessGateway.ts)875-918：runRegistry.accept duplicate后直接逐条yield存量event并return；3070-3125 serializeRunRequestMaterial排除连接binding/telemetry，保留执行输入；[RunRegistry](../../../../src/gateway/run/RunRegistry.ts)202-235同key已存在时比requestMaterial，不同则conflict，相同duplicate=true。原样请求未带新turn专用sdkSessionConfig，避免把配置变化误报为防重失败；失败的猜测路径不计覆盖。

正常已知terminal的防重/终态重放与此前SIGKILL后incomplete/SDK result_unknown是不同场景；本轮原父宿主进程仍活、只正常dispose原Gateway，不能补异常owner reconciliation、费用恢复、ACP标准client/权限选项/取消排空或部署。raw无顶层结构化账不否定Router统计已有持久投影。保留原close_session/14474tokens证据，28项全部open、整体未完成/未通过/未验收，goal active。父88020/子88103复核均无进程，临时root c-real-gateway-permission-matrix-xPTvJ1已不存在。

最终验证：变更探针 node --check exit0；六文档104个本地链接有效、尾随空白0、P-heading28，HEAD未变。未修改生产代码、测试、构建或部署。

## 2026-10-18 正常 remember 后 Gateway dispose、独立进程重开与真实 deny

上轮 pending 恢复责任链写入六文档，归类 progress。本轮 HEAD 仍 44440c9fd23eacc73d0826e662f746bd28da5aa1，扩展 C 内 [matrix probe](real-gateway-permission-matrix-probe.mjs) 的受限 --remember-gateway-restart；需要 --remember-followup，不能与显式 close_session 模式合用。首 turn allow+remember 正常完成后，关闭原 WS/server 并 await local.dispose；随后独立 Node 子进程重建 Gateway，使用同一项目/pilotHome/config/生产 raw sink 与相同 ask 工具语义，发同 sessionKey 的新 run。父进程仍存活以维持透明 proxy/SSH，没有 kill 原宿主进程，也没有调用 close_session。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --remember-followup --remember-gateway-restart --case=allow
```

session26710/PID86306，先 chunk0a6f0e、最终 chunkd0875f exit0；replacement PID86377 exit0，本模式无失败轮次：

- 首轮 allow+remember，实际 execute1，session audit_tool 规则在关闭前可见。两真实HTTP200及完整success receipt：94a24c5c-5cda-42a2-a8ef-5c676ec30484 为3492/29/3521，6179c4c1-2bfb-4d18-8d50-5164065dca39 为3541/21/3562，首turn7033input+50output=7083。旧run completed/revision35/seq34；独立65entries首轮reader/read及replay diagnostics=[]，同tool chatcmpl-tool-8cc9957f4d62eac1 一调用一结果、operation terminal/completed、冷用量7083一致。
- 原 Gateway 正常 dispose 完成后，新进程先读旧run、pending=[]；rulesBefore=[]在新session装配前，不单独证明权限策略已消费。实际新turn请求工具后，出现一次新permission bf893bbe-89a2-471a-b996-cbdd86c90e91，提示时规则只有source=user的bash(git diff:*)，无source=session的audit_tool。明确deny delivered=true，迟到allow=false、pendingAfter=[]、replacement execute0，原首轮工具计数仍1。新tool chatcmpl-tool-b04af85bec07b4e9 有permission_required结果，tool_call_started1不能当执行1。
- 新run completed/revision70/seq69，live及durable usage7281input+84output=7365，旧run在新进程新请求前后均deepEqual原run。新两条完整生产receipt为10f53ce3-0c33-49f5-81b3-bdc7b26d51a3与40a4fa4e-f136-4a6d-bda4-56224009c0bb；共四POST/四success/responseComplete收据，request结构与response原文逐笔匹配透明proxy，stage/append四UUID一致，顶层无结构化accounting字段。仅汇总后两笔7365，不从截断输出补造各笔token分配。
- 最终独立只读reader断言：两success turn_result分别7083/7365、四标准usage分别等对应wire，session replay14314input+134output=14448，read/replay diagnostics=[]且文件逐字不变。完整父探针exit0证明这些断言完成；输出较长被工具截断，本轮不引用未显示的最终entry数或第二turn独立Context validator结论。旧run不变、turn用量一致是正向，不是ModelInvoker旧settlement查询或provider实付费用恢复。
- 进程与临时目录复核：父86306/子86377均不在，临时root c-real-gateway-permission-matrix-PAMzsG不存在。首个清理检查用execFileSync把ps的正常“无匹配”exit1当异常，未执行后续目录判断；改spawnSync后得到ps status1/stdout空/stderr空/rootExists=false。这是检查器错误，不是生产失败或探针失败，未重跑真实调用。

与此前正常live下一turn不提示/执行1、显式close_session后重新提示/deny/新增执行0形成三种生命周期对照。本格扩展到正常Gateway关闭后的独立进程实例，不能称整个原宿主进程终止、crash/SIGKILL、授权应持久而丢失或所有权限模式恢复验收；也不填补ACP session/load、allow_always/optionId、cancel排空或部署证据。原close_session/14474tokens记录保留，28项open，整体未完成/未通过/未验收，goal active。

本轮最终验证：变更探针 node --check exit0，六文档101个本地链接有效/尾随空白0/P-heading28，HEAD未变。真实运行后仅删除子进程脚本中未使用的两条import，语法检查通过，不为此重复真实调用；无生产代码、测试、构建或部署变更。

## 2026-10-18 pending 恢复责任链与结算证据分层

上一 goal turn 为检查点交接，没有新增证据，归类 no progress；本轮重新核对 authoritative checkout，HEAD 为 44440c9fd23eacc73d0826e662f746bd28da5aa1，C 目录仍为未跟踪审计产物，Node v22.23.3。沿用 execution-discipline 的聚焦验证要求，仅修改六份 C 文档，不修改探针、生产代码、测试或构建。本轮新增的是源码责任边证据，以下真实调用结果均引用此前记录，没有重新发送 provider 请求。

| 层与当前 owner | 当前源码与持久事实 | 恢复判定边界 |
| --- | --- | --- |
| M12 发送前 stage | [beginInvocation](../../../../src/model/streaming/streamModel.ts) 908-955 同步写 requestLogId/requestId/requestBody，outcome=success、responseComplete=false、completedAt=startedAt；无 responseBody/httpStatus/responseBytes | success 在此是初始化值，不是 provider 完成、工具执行或已结算事实；只有此记录不能重建未写入的响应/usage/cost |
| M12 终态 append | 同文件 957-1008 先 state.finished=true，组装真实响应再 `void sink.append(...).catch(...)`；[Jsonl sink](../../../../src/storage/invocationStorage.ts) 83-144 串行 appendFile、best-effort unlink pending、实例 Set 去重 | append 失败诊断确实存在，但不是调用方等待的提交屏障；冷读完整 receipt 与未确认 append 窗口必须分开，不从 appendFile 推断断电持久性 |
| 默认 Gateway 装配 | [createLocalGateway](../../../../src/cli/createLocalGateway.ts) 600-624 在未注入 sink 时 new JsonlInvocationLogSink；[storage 导出](../../../../src/storage/index.ts) 13-24 指向 invocationStorage，legacy legalDataStorage 只导出配置类型/解析器 | 不能把另一份 legacy sink 当作当前默认实现。当前 sink 构造函数只保存 config，公开契约 78-81 仅 stage/append，没有 recover/query/drain/flush/dispose；不会因新建该 sink 自动查询 pending。config.database 被解析不代表此 JSONL 实现已使用数据库 |
| M13 Router 持久统计 | [TokenStatsCollector](../../../../src/router/stats/TokenStatsCollector.ts) 11-32 定义 invocationId/attemptId/status/usage/costSource，99-129 启用后 rebuildFromJsonl，276-299 读取现有 stats.jsonl；259-273 写入异常 best-effort | 已落盘统计有真实冷重建能力，不能写成所有持久存储均无结构化账；此过程不读取 raw pending，不补缺失 attempt，也不构成 provider 实付核对或 settlement receipt |
| M13 ModelInvoker settlement | [Router adapter](../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts) 28-33、71-79 用 WeakMap 保存/查询 attempts；[accounting wrapper](../../../../src/agent/modules/llm/accountingModelInvokerPort.ts) 10、49-80 收尾后缓存首 snapshot，settle 无记录则 must be closed | 当前两层接口没有从 stats/raw pending 重建旧 prepared/invocation 结算的路径。既有独立新 Router 旧 settle 拒绝与此一致；这不否定统计冷重建，也不将不存在的恢复 API 当作已实现功能的回归 |
| X12 durable operation 与公开结果 | [Session ledger](../../../../src/agent/modules/transport/sessionOperationLedger.ts) 33-49 从 restoredEntries 恢复，缺 terminal 为 incomplete，已知 terminal 与 result_unknown 分支独立；此前 session4526/55027 的 SDK 同 run 均公开 result_unknown，冷 ledger 均 incomplete/terminal0 | 两者描述不同 owner/持久状态，不能互相补造 terminal 或结算。防重发、返回恢复定位及保留历史为局部正向，未执行 owner reconciliation |

既有阶段对照继续有效：Gateway append 前 session4526 的标准 usage3499 已存、receipt0/pending1，完整响应只在 probe-held 旁证；append 后 session55027 为 usage3503/receipt1/pending0。两次均活跃权限空、旧决定 false、工具0、新POST0，独立 ledger incomplete，无 turn_result/冷汇总空。两次不是同一请求的前后快照，不能将标准事件、旁证或完整 raw 响应人工 append 成已恢复的生产账。

另只读核对 [已有独立 sink reader](real-provider-restart-dedup-probe.mjs) 130-200：kill 模式在确认子进程 SIGKILL 后，新进程构造真实 sink，比较构造前后 pending/receipt，fetch 被禁止；历史 session89817/43930 已分别给出 append 前 pending 不变与 append 后完整 receipt 的结果。本轮复用这项证据，没有再跑等价场景，也没有调用虚构的 recover/flush API。限定目录对精确字面量 `".pending"` 的定位只命中两份 storage 的 stage/unlink，不外推为全仓或外部服务均无恢复能力；失败的猜测路径不计源码覆盖。

后续关门证据必须分别来自实际 owner：M12 提供未完成请求的可诊断状态、唯一终态及持久确认；M13 保留每次实际发送与未知来源，证明跨进程按原 invocation 查询同一结算，区分 provider_reported 与估算费用；X12 在不重发旧执行的条件下核对 operation/交互/账，并保留未决 unknown。ACP 标准 client、permission option/取消排空与部署接受证据仍独立缺失，本轮没有刷新部署环境。正常 close_session 规则清空、随后 deny 无新增执行及 14474tokens 冷重放的证据原样保留。28 项 open、整体未完成/未通过/未验收，goal active。

本轮文档检查 exit0：六文档 100 个本地链接及新段落锚点有效，尾随空白0，P-heading28；HEAD 再次确认未变。未改 `.mjs`，未运行代码测试、构建或部署；本轮未启动长期进程或创建探针临时目录。

## 2026-10-18 Gateway append 前 SIGKILL 的 SDK unknown、pending 与冷 operation 对照

上一轮append后cold ledger联验取得证据，归类progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，沿用[restart探针](real-gateway-permission-restart-probe.mjs)，仅改运行旗标为--kill-before-append；本轮未改探针、生产源码、测试或构建。受控sink在真实完整响应交付后、生产append前停住，permission仍pending时SIGKILL自有Gateway，未先断开Web连接。旁存probe-held-append.json明确不属于生产收据。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-before-append --retry-interrupted --sdk-interrupted --cold-operation-recovery
```

session4526/PID81587，chunke83197 exit0，Node22.23.3；本模式本轮无失败，子Gateway终止signal=SIGKILL，独立replacement及只读reader已完成：

- 唯一真实HTTP200，3473input+26output=3499；requestLogId e3d716ed-63b6-4984-8540-1fb730983a5f、provider requestId3c20ba9a-3fc4-4899-b142-c4a23ec98f13、logicalCall c-real-permission-restart-run:model:1。probe-held完整request/response逐字匹配proxy实际报文，HTTP200/responseComplete=true只描述该旁证记录；生产receiptCount=0，生产pendingCount=1，同requestLogId的pending outcome=success但responseComplete=false、responseBody缺失。不得以outcome或旁证替代生产完整审计确认，accountingKeys=[]亦不证明所有其他统计均无账。
- permission c849d1d8-c81e-4cfc-b527-bf397255705e，tool chatcmpl-tool-8e4eaeba680f617d；旧run running/rev8/seq7，replacement interrupted/rev9/seq7，原7个durable事件至permission_request仍在，无turn终态事件。pending权限=[]、stale_binding/requests[]，旧allow=false；SDK历史permission callback实际deny也delivered=false，工具未execute，title suppress/modelCalls0。注意生产raw pending与活跃permission pending为不同存储/owner，前者1不等于后者已恢复。
- 同run原请求只重放7事件，raw WS第8帧final含result_unknown；GatewayWsClient iterator不含该unknown。异内容conflict；SDK handoff reconnected/requests[]后Query收到unknown error，query.result及runs.result均status=result_unknown，携带原session/run恢复定位。旧run/events/transcript/invocation文件逐字不变，replacement provider POST0；防重发和unknown暴露不构成旧owner核对完成。
- 独立reader读取26entries、read diagnostics=[]，start1/accepted1/terminal0；start requestId request-0690207b-9601-44a6-a077-9d59abf412f0、accepted streamId stream-akdvwa0nisk。生产ledger recover原identity为incomplete，重复及仅改requestId同结果，仅改runId无记录；写入计数0、transcript文件不变、invocation文件不变、新POST0。没有人为写入unknown terminal，也未调用reconcile或ModelInvoker旧settlement恢复。
- 标准model usage同3499已在原transcript，turn_result0，replay usage={}；唯一warning为Skipping durable message for incomplete turn c-real-permission-restart-run。这是运行时已报告用量与业务汇总分离，不将probe旁证3499补造生产raw receipt或费用结算。

| 同一受控permission等待阶段 | append前本轮session4526 | append后session55027 |
| --- | --- | --- |
| 真实用量 | 3499，标准usage保留 | 3503，标准usage保留 |
| 生产raw | receipt0/pending1，responseComplete=false | receipt1/pending0，完整响应逐字匹配 |
| 独立operation ledger | incomplete，terminal0，26entries | incomplete，terminal0，29entries |
| 公开SDK | result_unknown | result_unknown |
| 活跃权限/旧裁决/工具/新发送 | 空/false/0/0 | 空/false/0/0 |
| 业务冷汇总 | 无turn_result/usage{} | 无turn_result/usage{} |

上述是两次真实发送的阶段对照，不是同一次请求的前后快照；不从entry数量差推具体写入差异，也不将append已完成推磁盘断电持久性。本轮未测正常remember后整机重开、其他crash阶段、ACP标准client/报文或实际cost/费用恢复；保留close_session后规则清空、deny新增execute0与14474tokens冷重放一致的既有证据。28项open、整体未完成/未通过/未验收，M12–M13/X04/X05/X12、ACP十一门禁及部署门禁继续保留，goal active。

## 2026-10-18 Gateway SIGKILL 后 SDK unknown 与独立 operation ledger incomplete

前轮close_session后权限释放/deny无新增execute/14474tokens冷重放一致为progress，原证据保留。本轮按续审范围转向异常退出与跨进程恢复，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅扩展C内[restart探针](real-gateway-permission-restart-probe.mjs)的--cold-operation-recovery。在已确认生产raw append完成、真实permission等待中SIGKILL自有Gateway，replacement与官方仓库SDK重放沿用；再由独立只读进程重建生产SessionAgentLoopOperationLedger查询原operation，不向其写terminal或人工补账。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-after-append --retry-interrupted --sdk-interrupted --cold-operation-recovery
```

- 首次session50159/chunk499dea exit1，父PID80275：新增reader误断言换requestId必须undefined，实际返回incomplete。补读生产sessionOperationLedger.ts308-314，sameDurableOperation比较runId/operationId/sessionId/turnId/idempotencyKey，不含requestId/binding；这是预期的durable operation查询身份，不据此新增身份缺陷。失败属于probe断言，未完成该轮冷恢复验收，不借用其未打印的receipt/用量。修正为换requestId等于原查询、换runId无记录，保留原失败历史。
- 最终session55027/PID80399/chunk746229 exit0，Node22.23.3。firstProcessExit={code:null,signal:SIGKILL}，replacement真实独立进程读取同存储。唯一真实HTTP200/3474input+29output=3503，生产success/responseComplete receipt852a63e6-bd80-4151-96a2-9ec19cfe82e6，provider requestId5b956a4e-6e2c-45f4-bde2-69727b7425de，logicalCall c-real-permission-restart-run:model:1；request/response逐字匹配透明proxy。title suppress无额外模型调用，raw pending0，invocation所有文件退出/替换/重放前后逐字不变，accountingKeys=[]。
- permission89bf34a4-7d5f-4285-872a-a7674efff92d、tool chatcmpl-tool-bae44ed27d27bd3e；旧live run running/rev8/seq7，replacement interrupted/rev9/seq7，旧7个durable事件至permission_request保留，无turn_completed/error。pending=[]、旧allow=false、SDK历史permission callback实际deny也false、tool未execute；stale rebind requests=[]。replacement POST0，不把读到旧permission事件视为活跃审批恢复。
- 同run相同请求重提仅重放7事件，raw WS第8个final含result_unknown，旧GatewayWsClient iterator仍不含unknown；异内容conflict。SDK binding handoff为reconnected/requests[]，Query收到error result_unknown，query.result与独立runs.result均status=result_unknown并含sessionId/runId恢复定位。旧run/events/transcript/raw文件不变，无新发送。该公开unknown结果不证明其已写入operation terminal。
- 新独立reader读取29entries/read diagnostics=[]：operation start1、accepted1、terminal0。start requestId request-bb574c16-6509-4e53-a0e6-6c5ad1abf149，accepted streamId stream-m999g3jz8ak；moduleInstanceId pilotdeck-agent-loop-instance-1xsn01rzw6v，connectionGeneration pilotdeck-agent-loop-instance-1xsn01rzw6v-d7oahr92w76-mze2t76tvmr。生产ledger.recover原identity={state:incomplete}，重复同结果、仅更换requestId同结果、仅改runId无记录；writer计数0，transcript文件逐字不变，invocation文件不变，新增POST0。没有调用ledger.reconcile或恢复owner，不将纯查询叫自动恢复完成。
- 原29entries标准model usage同3503，但turn_result0，replay usage={}，唯一warning为Skipping durable message for incomplete turn c-real-permission-restart-run。raw完整与usage可读是局部正向；公开SDK unknown、ledger incomplete、无turn汇总以及旧ModelInvoker结算恢复是不同门禁，不能靠旁读3503补造费用账或实付成本。
- 源码覆盖仅补sessionOperationLedger1-240及308-333；大写SessionAgentLoopOperationLedger.ts猜测路径不存在，不计覆盖。未验证正常remember后宿主重开、所有SIGKILL阶段、自然故障/断电、ACP标准client/报文或生产部署；本轮只覆盖raw append已确认后permission等待中的异常退出。28项open、整体未完成/未通过/未验收，ACP十一门禁、M13/X05/X12、receipt/usage/cost与部署门禁保留，goal active。

## 2026-10-18 正常 remember 后公开关闭 session、同 key 重开与冷汇总

上轮正常live跨turn授权取得证据，归类progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅在C内[矩阵探针](real-gateway-permission-matrix-probe.mjs)增加受限--remember-close-followup。先正常完成allow+remember首turn，再经同WS公开close_session，await返回后只读规则；同sessionKey新run请求同一工具，收到新提示时明确deny。未替换生产router/permission组件、未人为保留额外lease、未改生产源码或测试。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --remember-followup --remember-close-followup --case=allow
```

session34568/PID79027，chunk87f035 exit0，Node22.23.3；独立reader完成，本模式无失败轮次：

- 首turn c-real-permission-allow-1，permission a3563544-2aa8-447e-96bd-741a8b8fd21b正常allow+remember，工具execute1，run completed/revision44/seq43；规则有user bash(git diff:*)及session audit_tool。首轮raw/live/run/turn_result/独立72entries冷重放均7031input+57output=7088，tool chatcmpl-tool-a20a27b584db2503的call/result各1，结果receipt8e668e9e-cdf2-4731-81e6-9dc5dcd6d94c/operation97a504eb-226b-487d-98bf-8e0faf98fc70。原request迟到allow=false/pending0。
- 公开gateway.closeSession({sessionKey,reason:c-audit-remember-close})返回后，registry.allowRules(sessionKey)=[]。源码RemoteGateway202-204转发close_session；InProcessGateway1990-1996先await router.close，再coordinator.closeSession、清permissionModes与dialogProjectKeys；ProjectSessionRuntimeBundle220将permission rule-set lease纳入资源释放。该源码定位与真实RPC后规则清空一致，不替代未读router内部全覆盖。
- 同key新turn c-real-permission-allow-1-after-allow实际tool_call_started1，重新收到permission eee4c406-317c-40ea-bed0-c84de4b3ce93，deny delivered=true。execute总1，即第二turn新增0；新turn completed/completed，permissionDenials包含chatcmpl-tool-bea3e411a56d603f/audit_tool/permission_required。结束规则只有原user bash一项，无session audit_tool。tool_call_started不能作为实际execute收据，业务success也不表示被拒绝的工具执行成功。

| 请求 | 完整生产requestLogId | 真实input/output/total |
| --- | --- | --- |
| 首turn model:1 | 64738dcf-012f-4aed-a396-521aaef63db3 | 3492/27/3519 |
| 首turn model:2 | de118217-51a1-4035-acd6-b6a50fbb2452 | 3539/30/3569 |
| 重开turn model:1 | 164b749d-eaaf-4266-a10d-3eb8b061f3e0 | 3586/27/3613 |
| 重开turn model:2 | 89f13256-f434-4331-8882-d832ce1ce6a5 | 3707/66/3773 |

- 四次HTTP200、完整success/responseComplete收据的request/response逐字匹配透明proxy实际报文，stage/append四UUID有序相同，logicalCall为各自run:model:1/:2；raw顶层accountingKeys空。首turn provider requestId为341e8d6b-8831-4f13-9994-9a5734a7501e及1aeb2c13-af87-4d64-9550-a09a2b05820f，与permission id分开。
- 重开turn live/run为7293input+93output=7386。独立只读进程读取179entries，read/replay diagnostics=[]，两success turn_result分别7088/7386、四标准usage3519/3569/3613/3773，session replay14324input+150output=14474，文件逐字不变；第二turn后首run deepEqual原run，显式close未抹去旧run或历史用量。不是把第二turn的success当工具allow，也不是跨进程权限继承。
- 与上轮未关闭的正常remember路径对照：前者第二turn无提示/execute新增1，本格关闭后新提示/deny/execute新增0。两格支持live session作用域及显式关闭释放；未测同配置整个Gateway退出重开、crash、自然取消、持久授权或ModelInvoker旧settlement核对。未启用ACP标准client/报文、未构建或部署，不关闭28项；ACP十一门禁、M13/X05/X12及部署门禁保持，整体未完成/未通过/未验收，goal active。

## 2026-10-18 正常 remember 后同 session 下一 turn 的真实工具消费及完整冷汇总

前轮真实remember/abort双序取得证据，归类progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅扩展C内[矩阵探针](real-gateway-permission-matrix-probe.mjs)的--remember-followup；生产源码、测试、构建及部署不改。新模式限制receipt/include-usage/case=allow，复用followup冷读，首轮正常allow时带remember=true；第二turn真实再次请求同工具，无权限自动回答器或策略替身。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --remember-followup --case=allow
```

session43543/PID78053，chunk48df74 exit0，Node22.23.3，独立reader完成；本模式无失败轮次。输出较长，工具展示有截断；以下数值及断言均在实际可见输出或探针运行断言中有依据，不依赖重跑补造。

- 第一turn c-real-permission-allow-1收到一次permission request a9c349fd-bf73-4111-9987-397622dc6a3a，allow+remember delivered=true，工具执行1次，run completed/revision56/seq55。标准usage与live/run/turn_result/独立86entries冷replay均7031input+72output=7103，生产operation恢复同success结果。tool chatcmpl-tool-bc360c7140e53373，archive同call/result各1，结果receipt608958e1-2440-4656-8cf5-46c7bf2306bc/operation675b8626-ff5d-40ca-9500-48c4c2ea7c23；旧request迟到allow=false/pending0。
- 下一turn c-real-permission-allow-1-after-allow，原WS/同session再次提交Use audit_tool exactly once。真实tool_call_started1、permission_request0、error0，工具execute总2（新增1），run completed/completed。工具自身checkPermissions仍为ask fixture，未替换生产PermissionRuntime/hook，规则查询前后均含source=session/behavior=allow/toolName=audit_tool，故这是实际live session授权消费证据，超过直接策略查询。

| 请求 | 完整生产requestLogId | 真实input/output/total |
| --- | --- | --- |
| 首turn model:1 | 5115291f-fd25-4a4d-879b-f6d0f48e0c22 | 3491/29/3520 |
| 首turn model:2 | 9cf92981-8958-4952-aad5-dafb1a831a3d | 3540/43/3583 |
| 下一turn model:1 | c3870911-621d-4bfd-a230-9c0fd82bfdf4 | 3600/29/3629 |
| 下一turn model:2 | 1e9ccbd6-9b88-4061-8be6-27257b5bbb50 | 3649/31/3680 |

- 四笔HTTP200、success/responseComplete，request/response逐字匹配透明proxy实际报文，stage/append四UUID有序相同。下一turn两receipt.logicalCallId分别以新run:model:1/:2标识；两真实发送不混为一个attempt。首turn两receipt的provider requestId为5b71188a-2120-4940-8c67-5bf2885ba201、9e0459b3-3473-46b8-87f7-516dd811912f，与permission requestId不同。
- 下一turn live/run用量7249input+60output=7309；独立reader读取两轮合并160entries，read/replay diagnostics=[]，两success turn_result分别7103/7309，四标准usage依序3520/3583/3629/3680，session replay14280input+132output=14412。冷读文件逐字不变，前一run在第二turn后deepEqual原run；不是拿session总数当第二turn用量。第二toolCallId chatcmpl-tool-b40ee043fee83e13可见于其final timeline，但本轮未新增第二turn独立Context validator，不以reader无诊断单独替代配对校验。
- 次轮前规则为user bash(git diff:*)及session audit_tool；次轮后session audit_tool仍一条，而user bash(git diff:*)出现两项。原样保留该快照观察，不将上轮组件remember去重扩为所有生产组合规则去重，也不在未裁定来源/影响时新增缺陷。
- raw顶层accountingKeys均空，完整原文与turn用量正向不等于ModelInvoker持久结算恢复、实际费用或全部写入失败路径验收。本轮没有关闭/替换Gateway后再次请求工具，没有取消，没有ACP标准client/报文，没有部署；正常live session跨turn授权正向不能关闭先前取消后的Unpaired/空用量。28项open、整体未完成/未通过/未验收，ACP十一门禁、M13/X05/X12及部署门禁保留，goal active。

## 2026-10-18 真实 Gateway allow+remember 与 abort 双提交顺序、规则及冷结果

上轮组件探针产生时序/lease证据，归类progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅扩展C内[真实矩阵探针](real-gateway-permission-matrix-probe.mjs)：四种abort/decision交错旗标互斥，新增allow+remember两序；真实装配不变，只读local.registry.permissionGrantPort().allowRules，不替换hook/bus/coordinator、不额外持有lease。原输出字段名overlappingDeny与abortCompetingDenyObservation保留兼容，内部submittedOrder标明实际allow+remember，不是deny。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-abort --abort-competing-remember --case=allow
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-abort --remember-competing-abort --case=allow
```

| 观察 | abort→allow+remember | allow+remember→abort |
| --- | --- | --- |
| 执行 | session69706/PID76669/chunkefc81e，exit0 | session23053/PID76946/chunkd69432，exit0 |
| 同WS提交，不等任一response即提交另一个 | allow delivered=false，abort resolved | allow delivered=true，abort resolved |
| 两RPC返回后及turn结束后只读规则 | user bash pattern git diff:*，无session audit_tool规则 | 同user规则及一条session audit_tool allow |
| pending/迟到allow/tool执行/POST | 1→0 / false / 0 / 1 | 1→0 / false / 0 / 1 |
| 真实Qwen HTTP200 usage | 3493 input + 27 output = 3520 | 3494 input + 29 output = 3523 |
| 完整success/responseComplete生产receipt | 0a8abdf0-0e57-46ce-ba18-d6fa502e2705 | ed87f414-0eb0-4bc3-9b9b-dd8658d1f6bd |
| provider requestId | f51abfae-0bca-4a90-84b1-6e1a3670461b | 114d2642-e76c-4cbe-b70a-ea9877636d12 |
| permission requestId | 07fad0a8-7f27-4eb2-b659-2ed554bc52b4 | 5f0091b8-00f5-4e80-a770-2a2bb2975a45 |
| toolCallId | chatcmpl-tool-b73328ad7d59f819 | chatcmpl-tool-b2c1b2be76627cef |
| run | aborted/revision11/seq10，permission_denied事件1 | aborted/revision10/seq9，permission_denied事件0 |
| 独立冷JSONL | 34entries，标准usage seq24=3520 | 36entries，标准usage seq26=3523 |
| live/run/turn_result/replay usage | 全部{} | 全部{} |
| operation terminal | seq31/cancelled/lastApplied18 | seq33/cancelled/lastApplied20 |

- 两收据的request/response与透明proxy实际报文逐字匹配，logicalCall均c-real-permission-allow-1:model:1，各只有一次真实发送；不是沿用上轮provider用量。raw顶层未含结构化settlement/cost，不将原文可读称费用恢复或实付证明。
- abort先提交格：tool call seq25；结果seq29 entry fe3758e6-404e-4982-9a83-d7c0c6f15b5c/receipt79186b05-20f5-4078-a88f-322637fd162e/operation86d2df1c-ec16-4eb1-bcaa-b22c882e46ac；结果seq30 entry d0b06775-79b3-46f0-b0b6-fb4eb873cbd6/receiptcd47f935-f269-43d1-9856-29e9f76de5d8/operationfc651df6-b333-44a9-adf2-c01367c9cf8a。
- remember先提交格：tool call seq27；结果seq31 entry3baad771-ace4-4bab-bb0f-d6aa3ed39fab/receipt17aa2a24-27fb-4a79-99f0-dbcf88bd88bd/operationbfc59b75-e11e-49d7-b567-fbcd25b1dc50；结果seq32 entry278936b5-7603-4410-a4f0-42df0ddc923a/receipt8be1b2ca-d5f2-496f-a32c-16b7e9f66bfb/operation8dd56800-9580-4c0d-9544-9ccdc68da3ea。两格第一结果均Tool execution cancelled，第二均Model error interrupted tool execution，独立receipt/operation/entry证明两次持久提交，非工具重复执行。
- 两格独立reader read/replay diagnostics=[]、文件逐字不变；turn result均aborted/turns0/usage{}，生产SessionAgentLoopOperationLedger独立恢复deepEqual同空结果。标准usage存在不等于turn/费用归属已恢复，read诊断空不等于工具配对有效。
- 独立validator首工具结果前缀通过，完整projection与冷replay新Context均Unpaired tool result。每格同实例下一turn及独立替换Gateway新turn均agent_invalid_state/Unpaired、新POST0/tool0/pending0，公开run却completed/model_error；旧run仍aborted/usage{}，replacement exit0。新turn未进入权限消费，不能宣称真实后续工具已使用remember；冷reader也没有读取registry规则，不从replacement推跨重启授权保留或丢失。
- 两序都是单次同WS提交观察，未记录server逐帧/consume调用栈或signal微时序，不能等同上轮组件内同调用栈abort；保留已送达remember是否应撤销仍须owner契约，未新增P项。与既有deny双序共同补充取消配对及M13.c/X05/X12失败，不关闭28项open；无标准ACP client/报文/option往返，本格未启用sidecar终帧旁录，部署未操作，整体未完成/未通过/未验收，goal active。

## 2026-10-18 remember 与取消同步消费顺序、策略消费及租约生命周期

命令：`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/permission-remember-cancellation-probe.mjs`。

- 执行chunk `fa6106`，exit0，Node `v22.23.3`，HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`；同步完成，无后台session。新增[可复跑组件探针](permission-remember-cancellation-probe.mjs)，没有文件持久化、网络请求、模型调用或工具执行。
- 生产组件为`GatewayInteractionCoordinator`及其真实bus/reconnect port、`createGatewayPermissionHook`、`GatewaySessionPermissionRuleSetRegistry`、`createDefaultPermissionContext`和`PermissionRuntime`。fixture只有signal/调用顺序、固定requestId及始终返回ask的无副作用工具定义；不使用AgentLoop替身来宣称真实turn通过。

| 顺序 | decision delivered | 同步decide返回后、hook恢复前规则 | await hook后 | 后续PermissionRuntime策略查询 |
| --- | --- | --- | --- | --- |
| allow+remember正常对照 | true | 空 | allow，session allow一条 | ask→allow，reason为同一session rule |
| allow+remember同步消费→同调用栈abort→await hook | true | 空 | signal已abort，仍allow，session allow一条 | ask→allow，reason为同一session rule |
| abort→迟到allow+remember→await hook | false | 空 | deny，无规则 | ask→ask |

- 三格pending最终均0、工具execute总0。两成功格再次显式触发hook并allow+remember，规则仍一条；这验证hook写入去重，不冒充实际工具运行自动二次询问。
- 三格均acquire重叠lease并断言同一allow数组。首次release（重复调用也幂等）后registry size1，前两格规则仍在；重叠lease最后release后size0/allowRules空，同sessionKey重新acquire得到不同空数组。探针finally释放lease并dispose coordinator，确认pending/registry均0。这里只检验hook直接写数组的fallback路径，没有显式RPC grant所设grantPinned，也无磁盘重启恢复。
- 源码解释：Coordinator `decidePermission`（116-126）先同步consume/resolve；hook在Promise finally（165-169）后按已消费decision写入规则（171-191），无恢复后的signal复检。abort listener尝试再次consume已不存在的entry不能覆盖先前allow。允许决定与remember写入具有可区分时点；未建立取消必须撤销先前授权的owner契约，因此本轮不新增P-heading或声称越权。
- 生产组合只读：ProjectRuntimeRegistry277-290获得lease；SessionInteractionBundle216-225传入allow数组，SessionAgentConfigBundle176-200将allow共享给PermissionContext；InProcessGateway1398读取sessionAllowRules、1502-1505合入turn。当前动态只直接调用PermissionRuntime消费共享规则，**不是**真实Gateway下一turn或跨进程继承证明；先前取消后下一turn/冷Gateway的Unpaired反例仍保留。
- 本轮补读范围见[coverage](coverage.md)；未覆盖permissionSuggestions/pattern、显式grant pin、timer/多client交错或真实provider。组件probe exit0只表示上述观察与断言一致，不提升ACP、durable accounting、费用、取消恢复或部署验收。28项open，整体未完成/未通过/未验收，goal active。

## 2026-10-18 Gateway deny 先送达后的 abort、用量与持久配对

上一轮abort→deny交错取得新证据，归类progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，既有生产/测试dirty改动保留。仅在C内[权限矩阵探针](real-gateway-permission-matrix-probe.mjs)新增互斥--deny-competing-abort；装配、真实Qwen/native stdio/Gateway/WS、透明proxy和无外部副作用audit_tool沿用。待原权限pending及完整raw receipt确认后，先调用permissionDecide deny，紧接abortTurn，再统一await Promise.all；不是先等deny完成的串行格，也不是同时发生的内核指令。case=allow仍为既有取消格选择标签，没有提交allow，末尾迟到allow仅检验请求失效。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-abort --deny-competing-abort --case=allow
```

session67860/PID71517，最终chunkf247a7 exit0，独立reader/Context validator/replacement Gateway均完成exit0，本模式无失败轮次：

- deny delivered=true，abortResolved=true，pendingBefore1/after0，迟到allow delivered=false，tool execute0/provider POST1。对照上一轮session38441 abort→deny时delivered=false，两个顺序的本次返回值不同，但取消持久收束的失败相同。源码coordinator.decidePermission同步consume后resolve才返回true；本次没有server逐帧处理时间或bus调用栈，不从发送顺序精确推内部取消发生时刻或穷举所有调度。
- 唯一真实HTTP200/3492input+27output=3519，完整success/responseComplete收据948bf350-14b9-468d-b1c2-d7d8c06c61f3，logicalCall c-real-permission-allow-1:model:1，request/response逐字匹配透明proxy。permission requestId c0d5c807-f836-489f-9bb9-3c2189961a49与provider requestId8512e103-5ec9-490d-8db6-88d95c2c400a不同，toolCallId chatcmpl-tool-bd8e3b4c33563681。标准usage sequence24仍3519，raw顶层无结构化usage/cost/settlement，不推所有持久统计无账或实付费用。
- live/run/turn_result/replay均usage={}，run aborted/revision11/seq10，独立34entries冷读read/replay diagnostics=[]/文件逐字不变。operation terminal sequence31/outcome cancelled/lastAppliedSequence18，result aborted/turns0/usage{}，生产SessionAgentLoopOperationLedger独立恢复deepEqual同结果。权限deny已消费并没有补齐取消丢用量；已报告事实仍在，不能按业务空汇总当未发送。
- 同tool调用sequence25，两个错误结果seq29/30。第一entry3c23c2dd-c9f4-4c4b-8610-e4b8c5b15614/receipt01037366-45d2-4602-8332-84b7f8434971/operation8e15d796-c67a-4508-a993-2dec1304197d为Tool execution cancelled；第二entry46cf7025-2fe8-41f7-b3e7-e43c1200f178/receiptd319859a-6325-4c5b-9bca-155e8588fa0a/operationbeb13d3d-94f6-47f8-af76-af2dd3587d94为Model error interrupted tool execution。两组receipt/operation/entry不同，独立validator确认首结果前缀有效、完整消息及冷replay新Context均Unpaired tool result，不能因reader诊断为空宣布配对正确。
- 同实例下一turn及关闭原Gateway后的独立生产Gateway冷重开，新run均在provider发送前agent_invalid_state/Unpaired，公开state completed/finishReason model_error、POST0/tool0/pending0；原receipt无新增，冷旧run仍aborted/usage{}，replacement exit0。未加sidecar-terminal，不借其他轮次ACK当本轮帧事实。沿用取消usage P1及B-X08-001相邻持久配对边界，不新增问题。

本轮只读复核GatewayInteractionCoordinator全体1-145、GatewayWsConnection78-160；实际源码将权限消费与宿主turn终结分别处理，delivered=true只确认权限entry已消费/resolve，不能承担后续工具持久唯一性、取消排空或费用账责任。两种顺序各单次同连接观察不足以证明allow、timer、多连接、代际或跨进程pending恢复；ACP仍无标准client/notification/permission option响应，部署环境未刷新。

本回合只改C探针及六份文档，生产/测试/E只读，无构建、安装、提交、push或部署。已补“deny已消费后仍被取消”的独立条件证据，属progress；M12/M13/X04/X05/X12整体未完成/未通过/未验收、28项全部open，goal active。

聚焦检查：probe node --check exit0；六份文档76个本地链接存在、无行尾空白、P-heading28，检查exit0；HEAD保持44440c9fd23eacc73d0826e662f746bd28da5aa1。PID71517不存在、无本probe运行进程、本轮临时根c-real-gateway-permission-matrix-tg5KTD不存在，独立replacement exit0，主finally清理Gateway/proxy/SSH及临时目录。源码wc确认coordinator全体145行并校正本节覆盖范围；没有重复全套测试或部署环境查询。

## 2026-10-18 Gateway 权限等待中 abort 与 deny 无等待提交交错

上一轮routed消费与预算预览物化取得新证据，归类progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，生产/测试既有dirty改动保持，只扩展C内[权限矩阵探针](real-gateway-permission-matrix-probe.mjs)受限--abort-competing-deny，要求permission-abort/include-usage及既有receipt/case=allow前提。真实公开WS→生产Gateway/Session/native stdio→真实Qwen链沿用，等待真实工具权限pending及完整生产raw receipt后，同WS调用abortTurn再紧接permissionDecide deny，不先await其中任一响应，再Promise.all观察二者。工具为无外部副作用的audit_tool，生产权限/取消逻辑没有替换。mode=allow是既有abort格标签，本格没有提交allow；末尾迟到allow只验证已消费请求不能再批准。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-abort --abort-competing-deny --case=allow
```

session38441/PID69709，最终chunk9381fc exit0；独立reader/Context validator/替换Gateway进程均完成exit0，本模式没有失败轮次。保留此前所有模式的失败历史，不用本轮通过关闭产品缺陷。

- 原provider唯一HTTP200，3494input/27output/3521total，在权限出现前已进入标准usage并有完整生产receipt19b9d72a-5dfe-45e5-8ea1-4ea142c6b2c8、logicalCall c-real-permission-allow-1:model:1，request/response逐字匹配透明proxy。permission requestId e0ef67c2-d7a5-4690-8f1f-e48b87d0dd48不等于provider requestId；toolCallId chatcmpl-tool-8b3c550952974b1a。收据success/responseComplete=true、顶层无usage/cost/settlement字段，不推所有统计存储无账，也不将tokens换算实付。
- 同WS提交顺序abort→deny，两个Promise均在等待前创建；deny结果delivered=false、abortResolved=true。pendingBefore1/after0，迟到allow delivered=false，工具execute0/provider POST仍1。此为单次同连接提交交错，不是对所有调度的统计结论；没有本次server逐帧处理时间线或bus.consume调用栈，不能只由提交顺序认定内部消费发生于哪个调用。production hook的onAbort与timer、coordinator decide均以bus.consume移除后resolve，源码支持单次消费机制，动态仅支持本格观察值。
- live/run/持久turn_result与独立replay均usage={}，run aborted/revision11/lastSeq10，finishReason aborted_streaming。独立冷读34entries/read及replay diagnostics空，sequence24标准usage仍为3521，operation terminal sequence31/outcome cancelled/lastAppliedSequence18、合成result turns0/usage{}；生产SessionAgentLoopOperationLedger独立恢复deepEqual同空结果，文件逐字不变。已知用量没有从provider消失，缺口仍为既有取消终态/聚合问题。
- 原tool call sequence25，错误结果sequence29和30。第一entry3cefb524-0ecd-4683-a3a2-8090cb4db4cd/receipta482b5e3-7492-4d8b-a11f-35ad7424d3f0/operationf6114faa-a2a1-4231-873f-45df535029af为Tool execution cancelled；第二entrye1f47989-769b-4ab5-8c49-b0b3c4e33d3b/receiptfe8858e3-a67b-4645-a1f5-b1cece354ff8/operation931ac5d2-2834-4048-88db-738cee26182a为Model error interrupted tool execution。两者同toolCallId、不同提交身份，独立validator确认首结果之前前缀有效、完整保存消息及冷replay新Context均Unpaired tool result；reader诊断空不等于Context配对正确。
- 同实例下一run在实际provider发送前agent_invalid_state/Unpaired，POST0/receipt无新增/pending0/tool0。关闭原Gateway后独立生产Gateway冷重开，旧run仍aborted/usage{}，新run同样completed/model_error及agent_invalid_state/Unpaired，POST0/tool0/pending0，replacement exit0。沿用既有B-X08-001相邻持久配对证据和C取消usage P1；本格未加sidecar-terminal，不借用其他轮次ACK帧作为本轮逐帧事实。

源码本轮只读复核createGatewayPermissionHook1-205中的register/abort/timer/finally、GatewayPermissionBus1-180中的consume删除/registration失效、InteractionCoordinator88-145的decide/关闭、InProcessGateway1941-2008的abort等待fence及2719-2738的权限委派、GatewayWsConnection265-288的abort RPC映射。未覆盖deny→abort、allow与abort、多连接、timer重叠、所有代际或跨进程pending恢复，不把已有正常竞争裁决正向扩为所有竞态通过。

本回合只改C内probe和六份文档，真实provider/权限交错取得新动态证据，属progress。未改生产/测试/E，不构建/安装/提交/push/部署；ACP无标准报文或client，部署环境未重复查询，M12/M13/X04/X05/X12整体未完成/未通过/未验收，28项全部open，goal active。

聚焦检查：probe node --check exit0；六份C文档75个本地链接存在、无行尾空白、P-heading28，检查exit0；HEAD保持44440c9fd23eacc73d0826e662f746bd28da5aa1。PID69709不存在、无本probe运行进程、本轮临时根c-real-gateway-permission-matrix-Zlx9nI不存在；主程序finally完成Gateway/proxy/SSH及临时目录清理，独立replacement已exit0。没有重复全套测试、构建或无变化的部署门禁查询。

## 2026-10-18 routed compaction 取消、预算预览物化与主发送门禁

上一轮emergency取消后新增真实请求为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，保留生产/测试既有dirty改动，仅扩展C内[compaction探针](real-compaction-accounting-probe.mjs)独立--routed-cancel。生产Loop/request preparation/policy/native context bundle/Router与真实Qwen沿用；fixture model.prepare一次原样返回request并标maxContextTokens4096，config预路由仍8192。budget fixture在8192时3900，4096且summary前3900/后1950；物化端口为记录调用后原样返回路由candidate的同步fixture。未执行真实主模型route selection，不以此宣称provider路由验收。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-compaction-accounting-probe.mjs --routed-cancel
```

session56350/PID67746，最终chunka8a0b5 exit0、独立cold reader exit0，本模式无失败轮次：

- compaction两次：pre_route max8192/skipped、routed max4096/compacted，两次input hasSignal=false。唯一真实summary HTTP200/1744input+91output=1835，原生流及统计关闭后wrapper受控abort；result full、PostCompact auto/success/pre1116/post555/cacheReset=false，标准usage/result/PostCompact/raw wire逐项相同。invocation9ad6f1ca-0813-4d7d-bcaa-bcb792b3149e、attemptb702e17b-70c6-4e56-bc84-93875398b30b，completed/provider、cost .0010085 built_in_estimate，非实付。
- 物化fixture共四次，前三ownerAborted=false/12messages/无summary，末次ownerAborted=true/7messages/含summary。这是createBudgetEvaluator→createBudgetRequest→materializePreparedRequest的候选预算预览；不能把一次取消后的物化直接当主请求已放行。compactionPolicy117 yield loop_compact之后才有118-122重建并物化prepared.request；本格没有动态标记该语句，按源码顺序及commit0/无continuation/主stream0判定消费门禁，而不将物化总次数归到该语句。
- Loop compactCalls2/compactCommits0、主prepares1（fixture）/streams0/settles0，公开events为model_request_started/agent_status/turn_completed，无turn_continued；最终aborted/usage{}、原12条role/content保留。model_request_started发生于prepare前，不代表provider主请求已发送。独立reader读3entries：边界0/modelEvents0/result1，终态与live相同、replay原12messages/usage{}、read/replay diagnostics=[]。完整global/session/model统计冷投影与live相同，raw/stats/transcript三文件逐字不变。
- summary仍无sink/workspace/logicalCall/callback、stage/append0/raw缺，不能因原生统计可恢复关闭auxiliary审计/ModelInvoker结算归属P1。同runtime另发显式native control15/2/17，完整收据7c19db3a-d0ad-4d17-a9bc-ae40aea22454/request-response逐字匹配，stage/append各1；control不进入Router。

本轮复读AgentLoopRequestPreparation1-80：prepare后调用requestRouted plugin，之后原signal检查可返回aborted；RequestBuilder130-230区分预算预览与请求物化；compactionPolicy76-167核对窗口改变条件及effect提交后更新prepared.request的顺序。与已有policy snapshot剥离execution、LoopPluginRuntime取消后拒绝应用effect证据相符。沿用compaction取消P1和materialize P2，不新增/关闭问题；fixture同步物化不证明异步物化取消排空、实际provider路由、自然溢出/生成中取消、stdio/Gateway/ACP/crash/部署，M13 durable settlement亦未验收。

只修改C内探针与五份文档，不改生产/测试/E、不构建/安装/提交/push/部署；28项全部open，整体未完成/未通过/未验收，goal active。本回合补此前routed消费分支及取消后预算预览的动态证据，属progress。

聚焦检查：probe node --check exit0；六份文档74个本地链接存在、无行尾空白、P-heading28，检查exit0；HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。PID67746不存在、无本probe运行进程、本轮临时根c-real-compaction-accounting-lh9l05不存在；主进程finally已等待reader/SSH退出并清理writer/router/root。不存在的猜测RequestPreparation/RequestFactory路径及一次未匹配shell glob没有计入源码覆盖，最终读取实际model目录文件。没有重复既有正常模式、全套测试或无变化部署环境查询。

## 2026-10-18 取消后启动真实 emergency summary、完整 Loop 拦截与冷统计

上一轮提交原语冷恢复取得新证据，归类progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，生产/测试既有dirty改动保留，只扩展C内[compaction探针](real-compaction-accounting-probe.mjs)独立--emergency-after-cancel。现有完整生产Loop→SessionContextRuntimeBundle/native compaction→Router/真实Qwen装配不变，原生summary流和accounting关闭后wrapper才abort原owner。budget fixture保持7800/8192直到第二summary已开始，随后3900/8192，用于强制进入既有emergency分支；passthrough request context/无工具policy与直接recorder宿主仍为fixture。没有改写真实响应或伪造usage，没有自然溢出/自然生成取消声明。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-compaction-accounting-probe.mjs --emergency-after-cancel
```

session83045/PID65628，最终chunk060d7c exit0，独立cold reader exit0，本模式无失败轮次：

- 两次summary真实HTTP200。首auto1744/97/1841，invocation337652ee-4fd8-4f79-9dc1-c5754706e538、attempt339da82a-b722-4968-8389-15cd94caca77，completed/provider，原流关闭前owner未abort，关闭后wrapper受控abort。第二reactive956/118/1074，invocation2800d0cb-8f5c-4bcf-a461-f3b7500963be、attemptb9467510-7df3-4d3b-8d56-79702db7b5e2，其stream入口ownerAbortedAtStart=true、hasSignal=false，随后真实请求完成。故这里有取消后的新增实际发送，不能沿用“上游在abort前已经完成”的等待格限制来否定本格新证据；仍不是远端已收到取消后继续计算的证据，执行signal根本未传入该summary。
- 两次标准usage分别与各自完整wire原报文及stats记录逐项一致。PostCompact auto success/cacheReset=false/pre1116/post1119，reactive success/cacheReset=true/pre334/post303，最终context返回compacted/full、result.trigger=reactive、summaryUsage1074。原生统计request2、2700input/215output/2915total，cost .0016725000000000002/built_in_estimate，非实付；两次费用分别.0010175000000000002/.000655。独立collector完整global/session/model投影deepEqual live。候选结果字段只描述最终reactive summary，不将其误作两次请求总账或另立漏账问题。
- 两次summary上下文均仅session/turn=compact/project/abortSignal字段undefined/isMainAgent=false，无sink/workspace/logicalCall/callback；两笔结束后stage/append0/raw缺。另一个同runtime显式native control15/2/17有唯一完整匹配request/response收据c3859dee-d94d-4665-8666-0f411b0ed691、stage/append各1。control不经Router，不能补summary raw审计或ModelInvoker结算归属；统计存在也不能当权威旧settlement恢复。
- Loop compactCalls1/compactCommits0、主prepare/stream/settle0，无turn_continued；最终aborted/usage{}、原12条role/content保留，公开events仅agent_status/turn_completed。独立reader读3entries：control_boundary0/model_stream_event0/turn_result1，终态完全相同、replay原12messages/usage{}、read/replay diagnostics=[]，raw/stats/transcript三文件逐字不变。模型summary属于辅助分支，本例没有证明这些费用按合同必须直接写入turn的usage字段；明确缺口仍是已有auxiliary审计/settlement归属，而非新造聚合要求。

本轮阅读全文CompactionOrchestrator1-417：232-249在预算仍高时调用runEmergencyCompaction并替换finalResult，303-350经预算重评估直接调用reactive summary且无独立abort检查；356-381的micro/head truncate fallback仅静态阅读，不计动态通过。Engine135-455确认summary signal传递、usage捕获及PostCompact，LoopPluginRuntime194-225和eventPump1-44复核取消后policy cleanup等待原compaction完成、原signal门禁阻止effect提交。这是既有policy snapshot剥离execution/summary候选接受P1的emergency可达性和资源使用补证，保留Loop提交抑制正向；routed、emergency failure/cooldown/micro/head truncate、overflow admission及其他consumer仍缺分支证据。

仅更新C探针与五份文档，不改生产/测试/E、不构建/安装/提交/push/部署；真实stdio/Gateway/ACP、跨重启权限、M13 durable settlement及部署门禁不升级。整体未完成/未通过/未验收、28项全部open，goal active。

聚焦检查：probe node --check exit0；六份C文档73个本地链接存在、无行尾空白、P-heading28，检查exit0；HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。PID65628不存在、无本probe运行进程、本轮临时根c-real-compaction-accounting-nTWWgO不存在；主进程finally已等待reader/SSH退出并清理writer/router/root。没有重复既有正常格、全套测试或无变化部署环境查询。本回合取得取消后新实际发送及其两笔冷统计证据，属progress，不以记录缺陷或probe exit0宣称产品验收。

## 2026-10-18 compaction 未知确认后的独立冷收据查询与冲突拒绝

在前轮unknown证据补录后，继续验证此前未动态覆盖的transcript恢复原语。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，Node v22.23.3；仅扩展C内[探针](real-compaction-accounting-probe.mjs)独立--unknown-commit-recovery。真实summary/实际snapshot写入/受控host unknown与下节相同，新增独立cold进程新JsonlTranscriptWriter→commitTranscript，按磁盘runtimeCommit的operationId/input查询已有提交；save回调若执行立即失败。它测试已存在的原语，不是默认resumeAgentSession、原Loop重入、transport自动核对或crash场景。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-compaction-accounting-probe.mjs --unknown-commit-recovery
```

session75202/PID63443，最终chunk03134e exit0、独立cold reader exit0，本模式无失败轮次：

- summary唯一真实HTTP200，1744/99/1843，result/PostCompact/标准usage/原生completed-provider统计一致；invocationa9534fff-f1e4-4c5b-8e84-9973147f91e1、attempt10f0e4c6-6823-405e-8127-fa10544e7733，cost .0010205000000000001/built_in_estimate，非实付。summary仍无signal/sink/workspace/logicalCall/callback，stage/append0/raw缺，完整global/session/model统计冷投影相同。预算fixture三次、pre1116/post1121，不推自然压缩有效。
- 实际snapshot收据receipt84d045a4-98eb-4f58-a342-8878dc7e04d1、operation911fee98-ff18-43ec-a771-50495eb058da、entrye91af3d5-326d-4f16-b6cc-8cd6856cc18c/seq3/control_boundary、confirmation=entries。host受控改返回confirmation=unknown，Loop保留CommitResultUnknownError/AGENT_LOOP_RESULT_UNKNOWN和原身份，ownerAborted=false；compactCalls/Commits各1、主prepare/stream/settle0、events=[]/无terminal/turn_result。
- 冷进程先读原3entries，边界1/modelEvents0/result0，replay13条完整snapshot role/content与保存候选一致、诊断空。之后直接调用生产commitTranscript：新writer按原operationId/input恢复confirmation=entries的完整receipt，deepEqual原实际写入收据；再次同payload返回相同receipt。改payload时同writer的缓存检查拒绝；另一个全新writer通过磁盘原input比较也拒绝，均为Commit operation payload conflict。saveCalls=0，未新增边界或turn_result，raw/stats/transcript三文件逐字不变。
- 同runtime显式native control15/2/17、唯一完整匹配request/response收据d90a09bf-67ac-4163-98cf-6220f57a6cb5，stage/append各1；control不进入Router。它支持sink可用，不补summary审计或ModelInvoker logical-call settlement交接。

源码复核CommitReceipt1-95：54-64为writer实例缓存及payload冲突，73-80先查询已有entries、比较input后恢复原receipt，82才调用save；JsonlTranscriptWriter1-100中的93-97等writeTail并读eventStore过滤operationId。本轮阅读全文resumeAgentSession1-145，其流程为storage.restore→replay→装配Session及metadata；本probe没有调用该函数，不能由直接原语查询声称自动业务reconciliation、原Loop unconfirmed状态清除、旧ModelInvoker settlement或跨重启权限恢复已验收。下节“恢复owner仍缺证据”在此收窄为默认装配/原执行恢复缺证据，承认transcript原语局部恢复正向。TurnRunner430-613本轮只读复核，不新增动态覆盖；实际stdio/Gateway unknown既有反例不关闭。

本回合完成前轮unknown证据归档并取得这项新动态证据，属progress；只修改C内探针与五份文档，生产/测试/E只读，没有构建、安装、部署、提交或push。整体未完成/未通过/未验收，28项全部open，goal active。

聚焦检查：probe node --check exit0；六份文档72个本地链接全部存在、无行尾空白、P-heading28，检查exit0；HEAD保持44440c9fd23eacc73d0826e662f746bd28da5aa1。PID60957/63443均不存在、无该probe运行进程，本轮临时根c-real-compaction-accounting-uzfkg8不存在；probe finally已等待cold reader/SSH退出并清理writer/router/root，主进程最终exit0。没有重复全套测试或刷新部署环境。路径探索中不存在的猜测文件及错误CompactionOrchestrator路径读取均未计覆盖；最终以实际src/session/resume/resumeAgentSession.ts及已验证源码为准。

## 2026-10-18 compaction 实际写入后未知确认、Loop 门禁与独立冷快照

前一目标回合已完成本探针并取得新证据，属于progress；检查点交接后本回合复核探针及源码并补录，不重新发送模型。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。[compaction探针](real-compaction-accounting-probe.mjs)新增独立--unknown-commit，沿用生产AgentLoop、SessionContextRuntimeBundle/native compaction、Router、真实Qwen及JSONL writer，预算和passthrough context仍为fixture。host先调用真实commitTranscript/recordCompactionReplacement，写完后仅将同receipt的confirmation改为unknown；owner不abort。它证明受控host不确认后的消费行为，不代表自然网络丢确认、写失败、进程退出或恢复owner。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-compaction-accounting-probe.mjs --unknown-commit
```

session99664/PID60957：chunk010f3c观察时仍live，继续轮询同session，最终chunk88bfce exit0；独立cold reader exit0，本模式没有失败轮次。保留此前模式的失败记录，不以本轮通过替代它们。

- summary唯一真实HTTP200，1744/104/1848，result/PostCompact及原生stats一致，compacted/full、PostCompact success、ownerAborted=false。completed/provider统计invocation49331aae-8023-4e3c-8330-c3cc0e9ef1ff、attempte64a4409-0604-4210-aa98-bf1bff144a43，cost .001028/built_in_estimate，非实际收费。summary hasSignal=false且缺sink/workspace/logicalCall/callback，stage/append0/raw缺，不能关闭auxiliary审计/端口settlement归属问题。
- 实际写入收据confirmation=entries，receipt34530cb8-93fa-4ef4-9077-9aac138a723c、operationbd4c6f27-3310-45c8-bafd-ad9c44243f93、entry0361dcb1-76f4-4bb3-88f3-56e3f61549a4/sequence3/control_boundary；host返回相同身份和entries、confirmation=unknown。Loop抛CommitResultUnknownError/code AGENT_LOOP_RESULT_UNKNOWN，message为Commit bd4c6f27-3310-45c8-bafd-ad9c44243f93 is unknown or unconfirmed，error.receipt保留同unknown收据。
- compactCalls1/compactCommits1，主prepare/stream/settle均0；公开events=[]、无普通terminal/turn_continued，也没有写turn_result。源码loopContext50-55保存unconfirmed receipt并抛错，commitContextCompaction96-124在save后、store.apply前执行该门禁；compactionSupport、LoopPluginRuntime和AgentLoop保留该异常。这支持直接Loop局部fail-closed，不关闭既有stdio/TurnRunner/Gateway unknown降级问题。未直接读取内部live ContextStore，不能把源码顺序记为动态snapshot比较。
- 独立进程reader读3条JSONL：control_boundary1、model_stream_event0、turn_result0；read/replay diagnostics均空。完整compact snapshot13条role/content与保存候选一致，receipt/operation一致，完整global/session/model统计投影相等，raw/stats/transcript三文件逐字不变。AgentTranscriptProjections195-231允许完整snapshot在turn结束前replayBeforeTurnCompletion；因此冷snapshot可见既不是unknown门禁失败，也不是原提交业务核对通过。恢复owner如何确定原操作终态、未知期间是否准入新工作/禁止重做，仍须独立证据。
- 同runtime另发显式control15/2/17，stage/append各1、receipt35cbe094-8ca4-4dec-b050-c1737a940ce0，request/response完整匹配wire。control直接native，不进入Router；Router统计request1只属于summary。预算7800/8192两次、3900/8192第三次，pre1116/post1126，不推自然触发或压缩有效。

本回合只补C五份文档；probe改动来自上个已完成运行。保留28项open、整体未完成/未通过/未验收、goal active；真实transport丢确认/owner恢复、其他provider、ACP标准报文和权限、M13 durable settlement、部署门禁均不升级。下文旧节的“unknown未验”指当时范围，本节只补受控host不确认，不扩张为自然transport或恢复验收。

## 2026-10-18 compaction 已提交后的取消、收据交接与独立冷重放

上一轮响应交付等待取消为progress，本轮补此前未覆盖的已提交事实边界。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，扩展[compaction探针](real-compaction-accounting-probe.mjs)独立--cancel-commit；默认生产Loop/native summary/Router/真实Qwen、budget fixture和passthrough context沿用。此模式不在summary关闭时abort，而让Loop真正进入host.commitCompaction，生产commitTranscript/JsonlTranscriptWriter.recordCompactionReplacement写完后暂缓返回receipt；确认磁盘条目存在再abort原owner，100ms观察后释放同receipt。不是写前取消、写失败、unknown、进程终止或自然竞态。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-compaction-accounting-probe.mjs --cancel-commit
```

session53609/PID58676/chunkf35c4c exit0，独立cold reader exit0，无失败轮次：

- 真实summary唯一HTTP200、1744/101/1845；标准usage/result/PostCompact与原raw相同，原生统计completed/provider。invocation d236410d-65ff-4386-985c-39265e593933、attempt8caf7a7c-64b9-4808-b37c-ab23ef8cbf82、cost .0010235/built_in_estimate，非实付。summary仍无sink/workspace/callback/原signal、stage/append0/raw缺，不关闭auxiliary accounting或signal缺口。
- commit在abort前进入并写完，confirmation=entries、receipt af589c57-0da2-4554-b56b-ef1db23cf794、operation a48e32d7-f23c-4891-b838-8c90f1a0bde4，唯一entry318a7b3f-d601-4694-9078-4aa141a022f3/sequence3/recordKind control_boundary。abort后100ms且receipt未返，Loop仍pending，磁盘boundary1/turn_result0/compactCommits1；没有第二次写入。
- 释放receipt后Loop aborted/turns1/usage{}，compactCalls1/compactCommits1，主prepare/stream/settle0、turn_continued0。最终13条messages的role/content逐项等已保存candidate；这与提交前取消格保留原12条不同，保留已确认snapshot是本时点正确行为，不是迟到候选在取消后新提交的证据。
- 独立reader读取4entries，boundary1/model_stream_event0、唯一aborted turn_result与live一致；boundary.runtimeCommit的receiptId/operationId等上列receipt，snapshot及replay的13条role/content逐项等已提交candidate，read/replay diagnostics=[]。完整global/session/model stats冷投影相同，raw/stats/transcript读取前后逐字不变。此处未以消息metadata全字段相等作断言，不扩展为全部来源映射/Context revision验收。
- 单独explicit invocation control真实15+2=17，完整success收据454ef19f-a99c-4b8a-97c7-cf2499b22b3d的request/response逐字匹配；不是summary审计收据或Loop主调用。

静态责任边保持：LoopPluginRuntime applyEffect在compactResult内await commitContextCompaction；loopContext.ts96-124在save确认后apply已确认compact并释放reservation，没有在中途abort时丢弃receipt。outer next取消检查及后续取消终态不撤销已经确认的业务写入。此格支持“已提交需完成投影”的局部正向，既有提交前拦截/等待信号缺失分别保持，不要求取消后删除已确认边界。owner挂起直到确认释放是显式gate，不据100ms认定无限等待或deadline不生效。

仍是预算fixture前两7800/8192后3900/8192，真实pre1116/post1123，不证明自然触发或压缩率。未运行真实Session/Gateway/stdio/TCP/ACP、权限、unknown恢复、写中途失败或crash/部署验收。沿用28项open，不新增或关闭P-heading；仅C probe/五份文档修改，生产/测试/build/dist/E只读，无安装/构建/部署/commit/push，goal active、整体未完成/未通过/未验收。

最终检查：probe node --check exit0；六文档69个本地链接存在、无行尾空白、P-heading28，HEAD未变。PID58676已不存在、系统临时目录无c-real-compaction-accounting前缀残留；SSH/reader/temp由finally清理，session53609已exit0，无待运行session。

## 2026-10-18 真实 summary 响应等待中的 Loop 取消与排空

上一轮关闭后取消/Loop候选拦截为progress，本轮只补此前未验证的等待边界。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，扩展[compaction探针](real-compaction-accounting-probe.mjs)独立--cancel-waiting。实际生产链、budget fixture、passthrough context及JSONL宿主与--loop-consumer相同；区别是fetch wrapper先旁录完整真实HTTP200响应，再在返回Response给ModelRuntime前gate。完整上游计算在abort前已完成，不声称取消后远端仍生成。summary内容、wire及usage没有改写。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-compaction-accounting-probe.mjs --cancel-waiting
```

session17346/PID57159，观察chunk41e5ec后同一session继续poll，最终chunkaf1d99 exit0，独立cold reader exit0，无失败轮次。取消原owner后100ms，summary hasSignal=false/fetchSignalAborted=false、loopSettled=false、candidateReturned=false、compactCommits0/mainPrepares0、stage/append0/stats request0；完整响应已旁录，运行时仍在等待。释放gate后同一Loop才返回aborted/turns1/usage{}，context仍返回compacted/full/summaryGenerated=true，但commitCompaction0、主prepare/stream/settle0、turn_continued0，最终原12messages逐项保留。

实际summary1744/114/1858与raw、标准usage、CompactionResult及PostCompact相等；Router统计completed/provider，invocation9c783ea3-01d4-4358-a68e-7965aa8ad76e、attempt0ca3a592-d675-449a-b7cd-b41e15edb64a、cost .001043/built_in_estimate，非实付。这里统计completed对应原summary实际完成，不要求因外部turn取消而重写已知事实。summary stage/append0/raw缺；独立显式control15+2=17有唯一完整匹配收据8c89a837-9718-4539-bf8b-7310f5733d09，不是summary补账。独立cold完整global/session/model统计相同，3entries JSONL唯一aborted result、boundary/model event0，replay原12messages/usage{}，read/replay diagnostics=[]、raw/stats/transcript逐字不变。

因果对齐：LoopPluginRuntime snapshot剥离execution→policy calculationFrame未补回→compactionPolicy传入undefined signal；outer runtime的abortable能拒绝原next等待，但其finally对policy cleanup不设此处期限并等待generator.return；eventPump.awaitCompactionWithEvents的finally又await原completion。故本格取消后外层终态仍受未完成compaction等待约束，释放才完成；这不是Loop继续提交迟到candidate，也不是默认Router物化延迟。100ms受控观察不证明无限悬挂、自然网络慢/自然生成取消、provider timeout失效或全部资源无法回收。

沿用自动compaction P1的执行signal/取消排空缺口及auxiliary accounting P1，不新增P-heading，28项全部open。候选提交门禁在本时点有效；已开始/已确认commit、routed/emergency、stdio/TCP/Session/Gateway/ACP、权限恢复、crash/部署仍未验收。预算仍fixture前两7800/8192后3900/8192，实际pre1116/post1136，不宣称自然触发、压缩率或admission通过。仅C probe/五份审计文档修改，生产/测试/build/dist/E只读，无安装/构建/部署/commit/push，goal active。

最终检查：probe node --check exit0；六文档68个本地链接存在、无行尾空白、P-heading28，HEAD未变。PID57159已不存在、临时目录无c-real-compaction-accounting前缀残留；SSH/reader/temp由finally清理，同一session17346已exit0，无活跃等待句柄。

## 2026-10-18 真实 compaction 候选的完整 Loop 取消门禁与冷读

上一轮原生summary/统计冷读为progress，但仅证明context返回候选，尚未验证Loop提交。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，扩展同[compaction探针](real-compaction-accounting-probe.mjs)独立--loop-consumer。生产AgentLoop/createSidecarAgentTurnCapabilities→legacy默认compaction policy→原生SessionContextRuntimeBundle/context/summary/Router/真实Qwen；显式JsonlTranscriptWriter/AgentSessionEventRecorder和commitTranscript接入host.commitCompaction，若调用则实际写recordCompactionReplacement，非只设counter假装持久化。model主端口为禁止调用哨兵，context.prepare/request policy为最小passthrough，预算前两7800/8192、末3900/8192仍是fixture。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-compaction-accounting-probe.mjs --loop-consumer
```

首轮session53758/PID53981/chunk145aa4 exit1：真实summary1744/94/1838、context compacted/full，完整Loop已观察compactCalls1/compactCommits0/prepares0/streams0/settles0、aborted/usage{}、原12messages、无turn_continued。随后probe错误沿用直接context格sameSignal=true预期而断言失败；实际summary hasSignal=false。复读LoopPluginRuntime.ts362-366确认snapshot主动剥离host/execution，policyPlugin.ts70-79的calculationFrame只clone该view，没有补回execution；compactionPolicy.ts29-34读取frame.input.execution?.abortSignal因此得到undefined。修正断言，保留首轮为验证未完成，不把probe失败计产品新问题。

最终session67846/PID55107/chunkfe0a90 exit0、独立cold reader exit0：

- 真实summary唯一HTTP200，raw1744/104/1848等于标准usage、CompactionResult及PostCompact.summaryUsage；PostCompact success、context返回compacted/full/summaryGenerated=true。Router原生completed/provider统计invocation e0c44caf-5276-4034-b699-cfbe9a5bfeb8、attempt178f7071-8d47-4e4a-a132-e024f32cd2f1、cost .001028/built_in_estimate，非实付。
- 取消时点仍是native summary iterator和Router统计关闭后、wrapper返回done前同步owner.abort。Loop的原execution signal已abort；summary context却无signal，区别于上一轮直接context格sameSignal=true。证明默认policy到context的执行信号交接缺失；本格未在生成中取消，不据此声称远端计算继续或已测取消等待排空。
- context迟到candidate并未被Loop提交：compactCalls1、compactCommits0、主prepare/stream/settle全0，Loop只发agent_status/turn_completed，aborted/turns1/usage{}，无turn_continued。最终messages的role/content逐项等原12条，不含summary replacement。这是完整Loop消费门禁的局部正向，收窄此前“随后会由Loop提交”的无条件措辞。
- JSONL仅3entries，独立生产reader/replay diagnostics=[]、唯一turn_result与live aborted相同、control_boundary0/model_stream_event0、replay仍原12messages/usage{}，文件前后逐字不变。正常shutdown后完整global/session/model stats冷重建仍含同1848；summary统计与turn用量仍分别保存，不能凭此认定辅助费用归属策略已验收。
- summary stage/append0/raw缺；同runtime另发独立explicit invocation control HTTP200/15+2=17，唯一完整收据9fd07000-c4a6-4121-a9aa-40876cec634b，request/response逐字匹配。control不是主Loop发送，也不是summary补收据。

消费方责任边：LoopPluginRuntime.ts190-225在await abortable(stream.next,原signal)返回后检查取消，未通过则不applyEffect，并对policy generator等待cleanup；故policy内部的loop_compact可作为待消费yield出现，但不等于compactResult已经提交。只有applyEffect compactResult（279-284）才调用commitContextCompaction→persistCompactSnapshot→host commit。AgentLoop.ts225-234在beforeRequest后还有取消门禁，RequestPreparation.ts40/65-68及beforeModel亦有门禁。eventPump.ts17-37 finally等待compaction completion，不能由本格的提交拦截推生成中取消后可立即排空。

现有compaction P1仍限于context取消后返回candidate及policy信号交接，取消前/期间候选接受、实际已提交写入race必须分别复验。若持久化已提交，需保留确认并投影/核对，不要求取消抹除已知提交；本轮未启动compaction commit，不能代替该race验收。summary审计/settlement仍沿用auxiliary P1，不新立signal编号，28项全部open。预算fixture、无自然触发/真实压缩率保证（pre1116/post1130），无stdio/TCP/Session/Gateway/ACP、权限、crash或部署新验收。

补读compactionPolicy1-167、policyPlugin1-88（calculationFrame实际79-88，前述70-79为初记偏移）、LoopPluginRuntime1-315/362-396、compactionSupport1-118、loopContext1-208、AgentLoopRequestPreparation1-80、eventPump1-44、recorder318-383及writer173-198。初猜src/agent/loop/{AgentLoopRequestPreparation,AgentLoopPluginRuntime,AgentEventPump,loopPersistence,createLoopComposition}.ts、modules/context/hostContextPort.ts、runtime/context/ContextMutation.ts、plugins/builtin/{index,registry}.ts均不存在，未计阅读覆盖；实际按导入定位上列符号。仅C probe/文档改动，生产/测试/build/dist/E只读，goal active、整体未完成/未通过/未验收。

最终检查：probe node --check exit0，六文档67个本地链接存在、无行尾空白、P-heading28，HEAD未变。PID53981/55107均已不存在、系统临时目录无c-real-compaction-accounting前缀残留；两轮SSH/reader/temp均finally清理，无待运行session。有效运行后仅收敛打印terminal.messages为数量，内部原消息与冷读逐项断言未变，未为输出调整重复真实调用。

## 2026-10-18 原生 compaction 真实 summary 的统计、审计与关闭后取消

上一轮C/E只读对齐为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；缺口是既有auxiliary-accounting仅动态覆盖web_fetch，compaction仍主要为源码及canonical fixture。新增[原生compaction探针](real-compaction-accounting-probe.mjs)，真实SessionContextRuntimeBundle.compose→DefaultContextRuntime.tryAutoCompact→NativeCompactionPort/CompactionOrchestrator→CompactionEngine→Router.stream→ModelRuntime→SSH真实Qwen。默认summary prompt/request/响应均未改写，禁用token-saver与retry；只以passive stream wrapper记录原context/events，并在完整native iterator退出、Router原账/统计完成后、wrapper返回done前同步abort owner。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-compaction-accounting-probe.mjs
```

保留两次未完成验证：session57054/PID48550/chunk3d0a30 exit1，实际summary1744/111/1855、HTTP200、owner已abort仍compacted/full、stage/append0/raw缺；probe误断言stats.invocationId应undefined，实际为f7ee2d01-c774-4af0-b52c-0bfcb308d46b。复读RouterRuntime.ts582确认execute会在未传logicalCallId时自动分配UUID，故撤回“summary统计无invocation身份”的预期，不归产品新问题。修正后session28227/PID48886/chunkcab6a8 exit1，summary1744/97/1841及同候选/收据缺口已观察，但显式control读取raw时ENOENT；该版control缺runId/logicalCallId/caller且没有等待异步append，不能据此认定生产sink失败或把多个probe改动归为单一原因。补齐调用context和append等待后才形成有效control。不存在的src/router/types.ts、stats/RouterUsageObserver.ts、model/protocol/invocation.ts初猜路径不计覆盖。

最终session13625/PID49158/chunkf77459 exit0，独立cold reader exit0：

| 边界 | 实际证据 | 判定范围 |
| --- | --- | --- |
| 真实summary发送与usage | 唯一summary HTTP200，raw1744/98/1842；标准usage、CompactionResult.summaryUsage及PostCompact.summaryUsage逐项相同，diagnostics空 | 真实summary用量有返回，不能称所有用量丢失；没有主turn或美元实付验收 |
| 原生composition交接 | context keys仅sessionId/turnId/projectPath/abortSignal/isMainAgent，turnId=compact/isMainAgent=false；signal与owner同一对象，未带sink/workspace/logicalCall/onAttemptAccounting | 缺口在审计/结算owner交接；本格不是取消signal未传递 |
| 持久统计 | 原生stats request1/completed/provider，invocation67af0815-b76b-4ae3-96b5-0da7fd9afe96、attempt67c45987-5b81-409f-b657-14551fdcdba4，usage1842/cost .001019/built_in_estimate，role=subagent | Router自动生成统计身份并计入session；承认结构化统计正向，不能据此当可查询ModelInvoker settlement或主turn账 |
| summary审计与对照 | summary后stage/append0、raw文件不存在；同native runtime/sink显式invocation另发control HTTP200/15+2=17，stage/append1/1，唯一success完整收据fe2cf08e-ee43-4528-9647-470a4052f283，request/response逐字等control实际wire | sink/control正常；该收据属于独立control，不是summary收据，不称summary实测settlement次数0 |
| 关闭后取消与候选 | native iterator关闭时owner尚未abort，随后wrapper同步abort；context仍返回compacted/full/summaryGenerated=true、含原生summary包装，PostCompact status success | 补既有auto-compaction取消P1的真实summary/原生装配可达性；未执行Loop replacement或durable compaction提交，不把返回candidate当已修改ContextStore |
| 独立统计冷读 | 正常router.shutdown后独立Node TokenStatsCollector完整global/session/model投影deepEqual live，raw/stats读取前后逐字不变 | 已写统计冷重建正向；非SIGKILL/写中途/旧settlement恢复，control直连ModelRuntime不进入Router统计 |

约束：history为12条fixture消息，budgetEvaluator受控地前两次返回7800/8192、第三次3900/8192，共3次评估，确保到full summary且不触发emergency重复调用。native preTokens1116/postTokens1120，因此本格不证明自然预算会触发、summary实际缩短上下文、达到真实token目标或预算admission通过。extension/存储/spill为最小依赖，实际未spill。取消时真实summary响应及Router completed统计已完成；不证明生成中取消、自然网络故障、远端计算中止或operationDeadline。直接context宿主，无Loop/Session提交、stdio/TCP/Gateway/ACP、权限、crash或部署验收。

复读SessionContextRuntimeBundle1-212、CompactionEngine1-455、NativeCompactionPort1-57、CompactionOrchestrator1-315及Router582/744-803/1001-1012/1149-1170。summaryUsage/PostCompact/统计与M12审计、M13一次可查询settlement分别判定；沿用auxiliary accounting P1及auto-compaction取消P1，不增P-heading，28项全部open。生产/测试/build/dist/E只读，无安装、构建、部署、commit或push；两失败与最终运行均已terminal，临时目录、SSH、reader由finally清理。goal保持active，整体未完成/未通过/未验收。

最终检查：新probe node --check exit0；六文档65个本地链接存在/无行尾空白/P-heading28，HEAD未变。独立检查三轮PID48550/48886/49158均不存在、系统临时目录无c-real-compaction-accounting前缀残留；pgrep短时匹配49972/49979经ps复查已不存在，不当作活跃probe或重启依据。无待运行session。

## 2026-10-18 C/E materialize 与 settlement 取消边界只读对齐

HEAD仍为44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮按交接要求暂停compaction分支探索，只读E的README/issues/evidence/coverage及下列实际调用链；读取时E台账仍为E-01–E-23，四份文档中没有materializePreparedRequest/settleInvocation的专项结论。此处是C现有证据的边界对齐，不代替E正在进行的验证，不分配或引用新的E编号。未新增/运行探针。

| 调用 | host方法级signal | 默认server的RPC等待signal | dispatcher到delegate | 当前可支持的结论 |
| --- | --- | --- | --- | --- |
| prepare / stream_next | hostModelInvokerPort显式设置context.abortSignal | server另以execution controller.signal绑定callModule等待 | modelExecutionContext补入宿主execution.abortSignal | 方法参数、传输等待和delegate取消分层核对；prepare之后Router adapter丢judge signal仍沿用既有P1 |
| materialize_prepared_request | host port记住prepared context，但module call未设置abortSignal | 同样由server绑定execution controller.signal | dispatcher构造context，却只传(prepared,candidate)，materializer没有收到该context/signal | 既有materialize P2限于物化委托的取消交接；不能据方法字段缺失断言默认stdio/TCP等待不可取消 |
| settle_invocation | module call未设置abortSignal，payload序列化context | 同样由server绑定execution controller.signal；已abort会删除/reject pending但仍发request | modelExecutionContext补回execution.abortSignal，随后调用settleInvocation({prepared,context})；缓存命中直接返回原账 | delegate并非仅因host方法字段缺失就丢失execution signal；已有真实stdio反例在等待/结果交接边界，不能改写为host无账或账被撤销 |

静态位置：`src/agent/modules/llm/hostModelInvokerPort.ts:85-206`，`src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts:86-128,486-502`，`src/agent/modules/transport/agentLoopSidecarServer.ts:312-317,486-537`。默认factory的`src/cli/pilotdeck-agent-loop-default-factory.ts:160-186`直接使用server提供的callModule，故该server等待signal不是由host方法字段决定；独立方法级consumer signal与execution owner signal仍须分别证明，不能互相替代。server发出已取消request也不表示调用方仍能收到其返回值。

复用既有三组证据，不重复真实请求：

- 本文“Prepared request 物化的 dispatcher execution 取消边界”，PID9480/exit0：native默认物化在owner已abort后仍返回candidate；显式async gate取消30ms仍pending、释放后返回；两参数无signal、fetch/stream0。默认Router物化同步且无provider I/O，未证明迟到candidate提交、主模型发送或完整Loop失败。
- 本文“Gateway 内部 retry 取消后的 native 空用量终态”，session16155/exit0：cancel ACK后仍发settle，host返回保留首笔11497tokens的accounting；server等待已reject/pending已删，Loop尚未合并usage而转空aborted结果。缺口是已知账的结果交接/turn聚合，不是host settlement因缺signal未取消，也不是原账消失。
- 本文“真实模型完成后取消的文本与工具用量冷对照”，session89706/exit0：native iterator关闭并完成账后受控abort，本地settle可查询；text25进入live/冷投影，tool278在原账/stats保留但turn/replay为空。此路径与stdio等待失败不同，继续归既有取消用量P1。

`src/agent/modules/protocol.ts:489-490`把settlement定义为stream结束或关闭后的幂等accounting snapshot；`accountingModelInvokerPort.ts:39-82`在iterator收尾取native账、缓存后查询返回clone，`docs/architecture/agent-runtime-internals.zh.md:239,263`要求关闭后一次结算、重复返回原值。因此，已完成调用的结算读取与可取消的生成/候选接受不能混为同一语义。修复需明确执行取消、资源排空、已知accounting查询及结果交接的owner/期限；不能仅补一个signal并丢弃已经完成的attempt/usage，也不能为查询重发模型。现有证据不证明跨进程旧账恢复或所有settlement实现均可在abort后查询。

沿用materialize P2与取消用量P1，不新增或关闭P-heading，28项全部open；M12/M13、X04/X05/X12及ACP、权限恢复、其他provider、部署验收门禁保持。仅更新C文档，生产/测试/E均只读；没有本轮新动态验收。

本轮聚焦检查：六份C文档63个本地链接存在、无行尾空白、P-heading28，检查exit0；HEAD未变。C目录为既有untracked审计资料，另以文件内容检查覆盖git diff --check不检查untracked的限制。本轮没有脚本修改，未重复语法/模型测试；所有命令已退出，没有创建进程服务、SSH或临时目录，goal保持active。

## 2026-10-18 真实 judge 等待取消与完整 Loop 主发送门禁

上一轮真实judge成功/主账冷读为progress，本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。扩展[真实judge探针](real-judge-accounting-probe.mjs)独立--cancel-prepare-loop，不重复无参数正常格。生产AgentLoop/createSidecarAgentTurnCapabilities→RouterModelInvokerPort.prepare→默认Router judge→native ModelRuntime.complete；最小context、无工具request policy及直接recorder宿主仍为fixture。production durable adapter/AgentSessionEventRecorder/JsonlTranscriptWriter用于记录本轮真正进入的分支，没有模型event伪造或结算替代。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-judge-accounting-probe.mjs --cancel-prepare-loop
```

session55592/父PID39107/chunkf75f45 exit0，独立cold exit0，无失败轮次。唯一真实Qwen judge POST/HTTP200，fetch wrapper被动clone并读完真实JSON，再暂停原Response返回；没有改写任何响应。此时owner.abort，然后在受控gate仍未释放的50ms观察边界：ownerAborted=true、judge complete options.signal.aborted=false、fetch signal=false、prepareResolved=false、loopSettled=false、sends1/stage0/append0。gate本身为probe控制，不据50ms推定永久挂起或自然超时；complete层信号未取消是直接证据，响应头后fetch signal可能已detach，不单凭fetch false判取消失败。完整上游响应在abort前已生成，不能称远端计算取消失败或取消后新增了99tokens计算。

释放gate后原Response原样交付，生产judge第一次解析`<tier>medium</tier>`/stop；wire JSON和native canonical usage均91/8/99，complete options仅signal/hasInvocation=false。adapter.prepare随后resolved、生产requestRouted流程后取消检查使完整Loop返回aborted/aborted_streaming/turns1/usage={}。主模型stream0、settle0，真实POST总数仍1，无工具执行；故此前“prepare不转交取消”不应扩写成完整Loop取消后继续发送主模型。副调用等待未随owner取消，与Loop主发送抑制的局部正向并存。没有让主模型settle来代表judge结算，主settle0不是judge费用已知零。

stage/append0、raw receipt文件不存在，临时root只有stats目录和transcript；原生stats global request0、models空，无session bucket。judge99仅在真实wire/native返回旁录，未进入模型流事件、持久收据或结构化账，不从旁录补造invocation或费用来源。无可查询judge settlement身份，费用未知；stats数值0不是provider实付0或主turn应包含99的归属政策裁定。

正常关闭writer/Router后独立Node reader使用生产TokenStatsCollector/readTranscript/replayTranscriptEntries：完整global/session/model投影deepEqual live仍request0/models空；3entries、read/replay diagnostics=[]，唯一turn_result逐项等live、commit operationId turn:result，model_stream_event0、replay usage{}、messages1。读取前后transcript/stats全文及raw不存在状态不变。取消的业务终态可持久冷读，是局部正向；没有恢复judge账、未证明Gateway取消能提前返回、Session transport排空/stdio/TCP/ACP或crash恢复。

复读AgentLoopRequestPreparation全体1-80，确认prepare前/后取消检查及requestRouted顺序；对照adapter.prepare35-51只传request/session/isMainAgent/metadata，RouterRuntime451-459可接收并转交signal、classifyAndRoute的judge controller和native complete。沿用“prepare丢弃turn取消信号”P1及judge accounting P1，不新增/关闭28项；主stream0不抵消辅助等待取消缺口，99旁录亦不变为主账。其他官方provider SDK、ACP十一门禁、Gateway权限恢复与部署仍未验，整体未完成/未通过/未验收、goal active。

仅扩展C探针并更新五文档，未改生产/测试/build/dist，未构建、部署、commit或push。父finally释放gate、等待Loop及reader、关闭writer/Router/自有SSH并删除临时root。只运行新增取消格/唯一真实judge POST，未重复正常格或全批次；打印数据为证据旁录，临时文件不作为长期附件。

最终检查：probe node --check exit0，六文档62本地链接存在、无行尾空格、P-heading28，HEAD未变。session55592已terminal/独立cold exit0，PID39107已不存在、tempLeftovers=[]；exit0只证明列明的受控取消观察完成，不改变整体未验收及goal active。

## 2026-10-18 token-saver judge 的真实调用与统计冷读缺口

上一轮同prepared重执行补证为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，既有judge-accounting只有fake HTTP，新增[真实judge探针](real-judge-accounting-probe.mjs)。使用生产ModelRuntime/native Chat Completions→Router默认judge装配→classifyAndRoute→RouterModelInvokerPort，配置单medium tier；judge与主模型均真实Qwen3.5-27B/同一SSH兼容服务，独立provider别名仅区分配置。没有注入judgeInvoker、替代分类器或改写响应；被动complete wrapper原样传request/options、原样返回native响应，fetch仅clone.text旁录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-judge-accounting-probe.mjs
```

首session21130/PID37172/chunk6f1409 exit1：探针给同provider配置stream_options.include_usage，judge非流式HTTP400，complete成功观察数组空；Router回退medium，主stream HTTP200/22/7/29，唯一主attempt8ccb8777-9840-465e-8b12-f4d7e7d10e7e、stats29、receipt1，prepare后stage/append0。断言judge成功次数1不满足而退出，没有cold结果，不能作为真实judge成功/用量缺失验收。随后为judge单独配置同服务provider audit-judge、去掉stream_options，主provider保留include_usage；没有复跑单变量400对照/打印错误body，不把400原因确认为上游协议缺陷或新问题，保留首轮配置前提失败。

最终session83027/PID37443/chunk16a995 exit0，独立reader exit0。prepare只发一次真实judge POST/HTTP200，生产generateJudgePrompt按单medium tier生成，模型原回答为`<tier>medium</tier>`、finishReason stop，classifyAndRoute第一次parse成功，无parse retry或fallback。被动complete观察request provider audit-judge、streamfalse/maxOutputTokens256/thinking.enabledfalse；options只有signal、hasInvocation=false。wire JSON usage91/8/99与native canonical usage逐字段一致；prepare完成时sends1/stage0/append0，尽管context及adapter已配置真实sink/workspace身份，judge没有进入该sink。

随后主stream唯一POST/HTTP200、标准usage22/7/29；生产decision provider audit/model Qwen3.5-27B、scenario default/tokenSaverTier medium/resolvedFrom tokenSaver。stage/append最终1/1，唯一success完整receipt5fa567e7-abb0-48a7-8c9f-29c5838b6a80/logical c-real-judge-accounting:model:1，requestBody与实际主发送逐字一致、responseBody与被动副本逐字一致。两个wire响应原样交付，唯一receipt只匹配主请求，不存在judge匹配receipt；不把收据顶层无费用字段推广成所有统计都无账。

原ModelInvoker及重复settle相同：单completed/provider attempt6ab2faeb-d6b0-4c71-a711-dd843676528e、usage29、costUsd/knownCostUsd .0000215/built_in_estimate。原生stats唯一record同attempt/status/usage/costSource，global/session/model仅主audit provider/request1/29tokens，无audit-judge。两真实响应旁录共128tokens，但judge99没有独立结算身份或费用来源；不能把128硬塞成主响应usage、用差额推provider实付或称实际扣费99。主费用为本地估算，judge费用未知而非已知零。

正常Router.shutdown后独立Node只装配生产TokenStatsCollector，完整global/session/model JSON投影（含session.requestLog/attempt/tier/status/usage/costSource）deepEqual live，仍只有29；读取前后raw receipt/stats全文不变。cold不装配模型端口、不发送provider请求，不由旁录构造judge账。该格将默认judge装配的审计/账缺口推进到真实provider及原生统计跨进程投影；不是完整Loop/stdio/Gateway、取消/timeout/parse retry、crash、旧结算恢复或ACP/部署验收。

复读RouterRuntime232-245/410-461、routerModelInvokerAdapter1-94、classifyAndRoute1-300、generateJudgePrompt全体及parseTier全体：adapter.prepare未给router.decide传invocation sink/身份；默认judge直接complete，classifyAndRoute只提供signal并从response取文本，未提交usage账。真实观察与该责任链一致，沿用token-saver judge P1/M12辅助发送/M13-X05，不新增/关闭28项。首猜router/strategy文件不存在后按实际tokenSaver路径定位，不计不存在路径覆盖。

只新增C探针并更新五文档，保留生产/测试dirty，未改生产/测试/build/dist，未构建、部署、commit或push。两轮finally等待captures/writes、shutdown Router、关闭自有SSH并删除临时root；reader完成已等待退出，打印ID仅为旁证非长期原始文件附件。真实POST共4次（首judge400/主200、最终judge200/主200），没有默认全量或其他真实门禁重跑。ACP十一门禁、官方OpenAI/Anthropic/Google SDK、Gateway权限恢复及部署仍缺证据，整体未完成/未通过/未验收，goal active。

最终检查：probe node --check exit0，六文档61本地链接存在、无行尾空格、P-heading28，HEAD未变；session21130/83027均terminal，最终cold exit0，PID37172/37443已不存在、tempLeftovers=[]。生产/测试既有dirty范围保留，未重复默认批次；exit0仅为本分支观察完成。

## 2026-10-18 同 prepared 重执行的真实用量、首账缓存与统计冷读

上一轮真实Loop取消冷对照为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，现有repeat-invocation已证明直接同prepared/同invocationId执行两次会发送两次、settle缓存首账，但当时未请求usage/stats disabled。本轮只扩展[既有结算探针](real-router-settlement-receipt-probe.mjs)的显式--repeat-stats-cold，要求同时repeat-invocation/include-usage且禁止混用其他stats模式，默认路径未运行。provider wrapper只旁录clone，原Response原样交付，不改写usage、finish或响应。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --repeat-invocation --include-usage --repeat-stats-cold
```

session35233/PID35851/chunk02f097 exit0，无失败轮次。生产ModelRuntime/native Chat Completions/Router/ModelInvoker端口；只prepare一次，显式完整消费第一次stream并查询settle，再以同一prepared对象及context.invocationId=c-router-settlement:model:1完整消费第二stream。两个实际Qwen POST均HTTP200，stage/append=2/2；wire和标准usage分别23/8/31、23/8/31。两条success/responseComplete=true收据4572681d-7d1a-4d21-a3cc-4426fc5d4baf与ad462aa0-0198-44c5-8d60-1035b789ea20共享logicalCallId、requestLogId不同；各requestBody与实际发送逐字一致、responseBody与被动clone逐字一致。两次都是显式端口调用，不是provider内部retry、同messageId wire replay或Gateway同run重放。

原生stats实际两条completed/provider records，各usage31，attemptId分别ef9da3d5-9c47-4adc-be7c-cd975838cc51和9cbd4389-c686-4108-a975-3531cebac114，invocationId相同；每条cost .000023500000000000002/built_in_estimate，global/session/model totalRequests2、input46/output16/total62、总cost .000047000000000000004。第二次执行及重复settle仍deepEqual第一次账：唯一首attempt ef9da3d5-9c47-4adc-be7c-cd975838cc51、provider31、knownCostUsd .000023500000000000002。由真实事件与统计可见第二次发送，但端口账没有第二attempt；不能将“重复查询相等”自动解读为执行去重或完整结算。

正常Router.shutdown后启动独立Node reader，只装配生产TokenStatsCollector，不装配provider/Router执行端口。读取同raw/stats，完整global/session/model投影（含session.requestLog/两个attempt身份/status/usage/costSource）deepEqual live，cold exit0；reader及父进程均核对raw/stats全文不变，fetch最终仍2。故此重执行边界并非所有存储都漏第二发送，原生stats可跨进程保留62，旧端口settle仍31；不以stats反向重建权威结算、不称冷进程恢复了原prepared/账。费用是本地估算，不是provider扣费或用户被重复收费证据。

复读routerModelInvokerAdapter全体1-94：每次stream64-79新建records并覆写prepared/invocation的attempts槽，真实execute逐次通知stats；accountingModelInvokerPort全体1-83在stream finally获得native账，但仅在!entries.has(id)时保存snapshot，第二次不会替换首账。对照dispatcher95-165会为每次新iterator克隆prepared；因此既有dispatcher重入最终只第二账与本例直接端口缓存首账有明确对象生命周期差异，不能混成相同缓存行为。仅直接端口重执行，不声称普通Loop/stdio/TCP/SDK会自动发起本路径。

沿用dispatcher终态重入P2及M13.b.2/X05/X12结算完整性边界，28项全部open；不新增问题，也不关闭内部retry P1、持久恢复/unknown/ACP十一门禁/其他官方provider与部署缺口。只修改C探针及五文档，未改生产/测试/build/dist，未构建、部署、commit或push。reader已等待退出，finally等待append/captures、shutdown Router并关闭自有SSH、删除临时root；临时收据仅运行旁证，不是保留附件。本轮exit0是反例及冷读观察完成，整体未完成/未通过/未验收，goal active。

最终检查：probe node --check exit0，六文档59本地链接存在、无行尾空格、P-heading28，HEAD未变。session35233已terminal/独立cold exit0、PID35851已不存在、tempLeftovers=[]；只运行新增模式，无默认批次或其他真实请求。生产/测试既有dirty范围保留。

## 2026-10-18 真实模型完成后取消的文本与工具用量冷对照

上一轮完整Loop/文件三格为canonical和settlement fixture。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，新增[真实Loop取消冷读探针](real-loop-aborted-usage-cold-probe.mjs)，生产ModelRuntime/native OpenAI-compatible→Router→ModelInvoker→durable adapter→AgentLoop→commit recorder/JSONL；真实Qwen Chat Completions经自有SSH tunnel，fetch只被动clone.text，原Response原样交付。最小context与显式text/forced-tool request policy仍是fixture，宿主直接startTurn/completeTurn，不经过TurnRunner/Session/stdio/Gateway。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-loop-aborted-usage-cold-probe.mjs
```

受控取消点明确：旁路stream wrapper完整转发native端口的所有事件，在其iterator完成且原账已闭合后owner.abort，然后结束外层流。Loop仍在streamModelResponse，随后查询真实settlement成功、命中completeAbortedResponse；不是自然慢生成取消、网络断流、provider远端计算中止或stdio settle取消失败。本轮事件包括message_end，不应沿用上一轮无message_end的描述。模型attempt completed与业务turn aborted分属不同阶段，本身不作为新状态错误。

首session13855/PID33658/chunkf6e886 exit1：纯text真实usage20/5/25、stop、终态25，attempt d8cc4de7-a748-4b71-a0a9-6aff590e37d8/receipt0d1cd428-43f6-4a18-b227-087985a97bed；预设thinking-only开启enable_thinking后，实际text delta16/thinking0、length、usage30/16/46、终态46，attempt d9b304a7-9685-4630-87e0-5217b378af61/receiptbdf19a69-6824-4cad-8323-5c6fc3e7aa6c。两个POST均200、原账completed/provider；text断言已完成，第二格因textEvents16不等0失败。记录为请求前提未满足，不将自然语言推理文本冒充thinking channel，不作为产品失败或thinking-only真实验收。

随后将第二格改为显式audit_marker空object schema、强制toolChoice同名，enable_thinking=false，maxOutputTokens16。session35474/PID34110/chunk296175 exit1：text25正常，工具真实usage263/15/278、一个tool_call_end/finish tool_call、工具execute0、消息提交0、live aborted/usage={}；attempt b17c2142-0491-4442-a715-cdf2dceb25a2、完整receipt28c2d5d2-1b05-4af8-91ad-229f712bc56c。独立reader PID34136在text replayUsage deepEqual时因cacheRead/cacheWrite=undefined与JSON缺键不同退出。只改JSON投影比较，不改token数/产品或reader逻辑，不把probe比较错误称产品冷读失败；本轮前两次没有完整cold summary，不能补造完整冷读结果。

最终session89706/父PID34269/chunk473f0f exit0，独立reader exit0。每格唯一真实POST/HTTP200、usage事件1、完整success生产receipt1，requestBody与实际发送逐字一致、responseBody与被动副本逐字一致；无报文截断/合成usage/替换模型结算。text四个text delta、无thinking/tool，message_end stop；wire/标准usage/唯一原账/原生stats均20/5/25，attempt3b01bb97-2b79-45ca-9b25-b168c54128b6、receiptb871ee23-750b-4443-8c47-a14e44551988，costUsd/knownCostUsd .000017500000000000002/built_in_estimate。Loop保存1条assistant、Context/messages2，aborted/aborted_streaming的usage25。

工具格无text/thinking，一个完整tool_call_end、message_end tool_call；wire/标准usage/唯一原账/原生stats均263/15/278，attempt4e5246c0-1170-40a1-a299-57d045c7b016、receiptf84adf26-2675-4aa2-a4eb-a8fab759288f，costUsd/knownCostUsd .000154/built_in_estimate。Loop不提交工具调用、Context/messages1、execute0，但aborted/aborted_streaming usage={}。两个原账status completed/usageSource provider；不执行工具正确地阻止副作用，不能据此把此前完成的模型调用用量当零。费用均本地估算，非provider美元实付。

关闭writer、正常shutdown Router后，独立Node reader使用生产readTranscript/replayTranscriptEntries和TokenStatsCollector读取同文件。每格15entries、read/replay diagnostics=[]，一个标准usage和一个turn_result/turn:result commit；live与持久结果逐项相同。text replay25/messages2，tool replay{}/messages1，模型事件仍25/278。独立collector完整session snapshot（aggregate与requestLog/attempt/status/usage/costSource）分别deepEqual live25/278；读取前后JSONL transcript/raw receipt/stats全文均不变。由此把helper/Loop fixture反例推进到真实模型、真实原账/统计及跨进程JSONL汇总，不称统计或所有存储丢usage，也不称旧ModelInvoker结算恢复已验。

复读completeAbortedResponse全体、AgentLoop240-300、streamModelResponse全体、durableModelInvokerPort全体、routerModelInvokerAdapter1-100、accountingModelInvokerPort全体及OpenAI stream1-175，确认只在safeMessage保存后merge assembled usage。首探索model/protocols路径不存在，后按src/model实际provider路径定位，不计不存在路径覆盖。工具格对应真实helper拒绝保存分支；thinking-only仍只有上轮fixture证据。原ACP十一门禁/其他官方provider SDK/自然取消/transport权限恢复/M11/M17/部署不升级，不新增或关闭28项，整体未完成/未通过/未验收、goal active。

只新增C探针并更新五文档，未修改生产/测试/build/dist，未构建、部署、commit或push。三轮finally均关闭writer/Router、自有SSH并删除临时root，reader在失败或完成后已等待退出；打印ID为本轮旁证，临时文件不作为长期附件。真实请求共6次，三个text控制/一个未满足thinking前提/两个forced-tool；未运行默认全批次或其他门禁的重复请求。

最终检查：新probe node --check exit0；六文档58本地链接存在、无行尾空格、P-heading28，HEAD未变。session13855/35474/89706均terminal，最终cold exit0；PID33658/34110/34136/34269已不存在、tempLeftovers=[]。不以exit0抵消两次探针失败或升级整体验收，goal保持active。

## 2026-10-18 完整 Loop 取消用量与 JSONL 独立冷重放

承接上一轮helper/内存writer三格，本轮新增[Loop文件冷读探针](loop-aborted-usage-cold-probe.mjs)，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。使用生产AgentLoop、createSidecarAgentTurnCapabilities、createDurableModelInvokerPort、AgentSessionEventRecorder、JsonlTranscriptWriter及commitTranscript；最小context、canonical模型流和本地settlement为显式fixture，没有真实provider或网络。宿主直接调用recorder.startTurn/completeTurn，不经过TurnRunner/Session/stdio/Gateway。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/loop-aborted-usage-cold-probe.mjs
```

session91409/父PID31348最终chunkaa9b6b exit0，无失败轮次。三格均在usage21/6/27已被durable adapter记录并由Loop消费后，generator恢复执行时owner.abort；无message_end。本地settlement仍可查询，每格stream1/settle1、工具执行0，attempt为fixture cancelled/provider usage27、costSource unknown/knownCostUsd0。此处provider仅表示fixture字段来源，不是实际provider报告或已知零费用；没有Router账或费用验收。

纯text保存1条assistant、Context/messages2、最终aborted/aborted_streaming usage21/6/27；thinking-only与text-with-tool均保存0、Context/messages1，最终同为aborted/aborted_streaming但usage={}。每格模型usage事件仍27；半成品工具未投影或执行。本格无prior usage，所以后两格为空，上一轮prior7仍7是同一条件的不同输入，不能写成所有历史用量都被清空。取消发生后本地settle成功，确实到达生产completeAbortedResponse；不同于既有真实stdio取消在settle等待失败、未进入helper的路径。

关闭三个JSONL writer后启动独立Node reader，使用生产readTranscript/replayTranscriptEntries读取原文件：text10entries、thinking-only9、text-with-tool10；各有一个标准usage27及一个turn_result，runtimeCommit.operationId均turn:result（各自独立文件）。read/replay diagnostics均空，持久turn_result逐项等于对应live结果；replay usage分别27/{}/{}、messages分别2/1/1，读取前后文件全文不变，cold exit0。故当前用量随安全文本条件被漏合并的反例已从helper/内存writer推进到完整Loop及实际JSONL跨进程重放；冷读不会从model事件补齐汇总。不是模型进程crash、Session恢复、transport可达性、真实provider、ACP或费用持久结算验收。

沿用取消用量P1及M13.c.1/c.2/X05，28项全部open，整体未完成/未通过/未验收，goal active。仅新增C探针并更新五文档，未修改生产/测试/build/dist，未构建、部署、commit或push；官方provider/ACP/Gateway权限/M11/M17及部署门禁不升级。父finally等待reader退出、关闭writer并删除c-loop-aborted-usage临时root，打印的文件路径仅为已清理运行位置，不是长期证据附件。

最终检查：probe node --check exit0；六文档56本地链接存在、无行尾空格、P-heading28，HEAD未变。session91409已terminal/独立reader exit0，父PID31348已不存在、tempLeftovers=[]；只运行本轮三格受控链，未重复真实provider或全套检查。exit0为观察完成，不是整体验收。

## 2026-10-18 取消响应的安全文本条件与用量归并

上一轮取消后SIGKILL统计为progress；本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。先按coverage中明确未审范围补读AgentLoop1-74/165-224/321-453，并复读75-164/225-320；AgentSessionEventRecorder补1-174/302-602并复读175-301；ToolContextBuilder补1-24/94-115并复读25-93。三文件当前全体均已分段阅读，不把全文件阅读推为全分支验收。

AgentLoop顺序核对：assistant先persistLoopMessage再append Context/公开；stream后先settle与afterModel、再取消检查、afterInvocation及usage merge；不完整/unknown/repaired响应在工具执行前停止；finally先return内层generator/close-pairs，再plugin finish/snapshot/dispose。snapshot失败有warning，RuntimeObservation flush非业务提交屏障。ToolContextBuilder的auxiliary.forTurn只绑定session/turn/project，fork API另有workspace/storage/sink透传；两种调用不能混称同一审计接线。

事件记录器逐方法核对：model_request/context_snapshot/model_stream_event/tool_call/tool_result均等待writer；stripRawFields递归移除raw但保留标准usage。compaction started写成后才入pending，completed/failed写成后才移除，deferred completion等待外层replacement确认。completeTurn先completeStep，再commitTranscript(`${turnId}:result`,result)，成功后才删除turn状态/记completedTurnId；不从model事件补usage，不等同M13账恢复或Gateway permission bus恢复。其constructor只恢复instruction基线，未恢复活跃turn/compaction Map；这只是字段行为，不单独推为跨重启缺陷。

补读completeAbortedResponse全体、RunFinalization全体、TurnFinalizer全体、modelRecoveryMessages1-135、loopContext1-145、CommitReceipt全体和TurnRunner245-280后，定位到既有取消用量P1的相邻未触发分支：safeFinalTextMessage拒绝thinking-only或含tool calls消息，completeAbortedResponse仅在safeMessage存在且保存/投影成功后merge usage。此前真实stdio retry取消发生于settle等待失败、未到该helper，因果保持分开。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/aborted-response-usage-probe.mjs
```

新增C独立probe用受控canonical事件、生产assembler/ContextStore/completeAbortedResponse/TurnFinalizer/commitTranscript/AgentSessionEventRecorder及InMemoryTranscriptWriter串联三格。每格既有usage5/2/7、当前已报告21/6/27，无message_end，owner已abort；无网络/真实provider。纯文本保存1、Context消息1→2、assistant_message/turn_completed，总usage26/8/34；thinking-only及text-with-tool保存0、Context仍1、仅turn_completed，final及writer turn_result仍5/2/7。三格model_stream_event usage都保留21/6/27、result均aborted且operation提交ID分别text:result/thinking-only:result/text-with-tool:result。工具没有进入Context或执行，保留不执行半成品的正向，不以禁止保存工具消息解释已知模型用量应丢弃。

首运行chunk68bfaa exit1：probe直接deepEqual writer序列化result usage与内存合并对象，差异仅cacheRead/cacheWrite/nativeCost的undefined属性，未走完后两格。改为JSON投影比较，不改变token断言、helper或writer。最终chunke5dbd5/PID30205 exit0，全部三格断言完成。该链是生产局部helper/内存writer，不是完整AgentLoop transport可达性、真实provider、文件系统持久恢复、Gateway/ACP或费用实付证据；不将in-memory transcript称durable文件。原真实stdio取消因果仍按既有证据，不用此fixture覆盖它。

沿用“取消后已报告用量被空aborted终态覆盖”P1及M13.c/X05，不新增/关闭28项问题；本格已有prior usage因此final非空，缺失的是当前27tokens，不能字面称所有分支清空全部历史。整体未完成/未通过/未验收，goal active。只更新C探针及五文档，未改生产/测试/build/dist，未构建、部署、commit或push；ACP/官方provider/权限恢复/部署门禁不升级。

最终检查：probe node --check exit0；六文档54本地链接存在、无行尾空格、P-heading28；HEAD未变。两次命令均terminal，probe未创建子进程、SSH、临时目录或外部请求，不存在本轮待等待运行。只运行三格受控probe，未跑全套；exit0为局部观察完成，不是整体或真实provider验收。

## 2026-10-18 已交付 usage 取消后宿主 SIGKILL 的统计与 pending 冷读

上一轮正常完成/写完后SIGKILL统计为progress；本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。扩展C/real-router-stats-crash-probe.mjs独立--cancel-after-usage，把session27975正常shutdown的已交付usage取消证据推进到模型宿主实际异常退出。保留无参数正常分支，未重复其真实请求；两模式共享生产native Responses/Router/ModelInvoker/sink/stats与独立cold Router装配。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-stats-crash-probe.mjs --cancel-after-usage
```

session65469/父PID27077 exit0，无动态失败轮次。唯一真实Qwen /v1/responses HTTP200，原Response原样交付，被动clone保留上游全文。消费者收到标准usage19/32/cache0/51后立即owner.abort并break，由for-await执行iterator.return，message_end0；未改写响应或设置交付gate。上游已生成包含usage的响应，不能据此称远端计算被取消或指定短语完整成功。

原实例重复settle相同：invocation c-stats-crash:model:1、唯一attempt025a4bf8-0cf8-49dd-85a6-ffd1ae6124f1/status cancelled/usageSource provider/usage51，costUsd及knownCostUsd .0000575、built_in_estimate。原生stats唯一record保留同attempt/status/usage，raw clone/标准event/账逐字段相同。费用为本地估算非provider实付，不能将取消概括为无统计或全量用量丢失。

同时stage1/append0、raw receipt0，唯一.pending requestLogId a916331f-9d9b-41f7-90d1-bd676a390e2d/logical c-stats-crash:model:1；requestBody逐字等实际发送，responseComplete=false且无responseBody/responseBytes/httpStatus。pending outcome success只是stage占位，不是成功终态；上游响应仅在probe被动副本，不是生产raw receipt，不凭副本补造提交。

host完成consumer关闭、重复settle、captures/writes等待及stats/pending可读检查后IPC ready，未调用Router.shutdown/collector dispose。父进程先保留raw是否存在、stats全文、pending路径→全文，再SIGKILL自有host PID27103，实际code=null/signal SIGKILL；仅退出完成后启动独立cold。cold构造生产新Router及同root新sink，完整global/session/model JSON投影deepEqual live，仍cancelled/51tokens/同attempt及费用来源。两种prepared（序列化原prepared、同请求fresh prepare）查询旧settle均must be closed；fetch/stage/append0，cold exit0。cold shutdown及父最终检查后raw仍不存在、stats和pending路径/内容逐字不变，receipt0/pending1；新sink没有推进pending或恢复旧账。

该格将“已交付usage取消后的正常冷读”扩为此取消/写完统计后SIGKILL窗口，不代替写入中途、OS断电、自然慢生成取消、Gateway/SDK/ACP、权限恢复或所有后端验收。原生统计恢复局部正向，与M12审计终态及M13旧settle恢复失败并存；沿用既有early-close P2及M13.b.2/X05门禁，不新增/关闭28项，整体未完成/未通过/未验收、goal active。

复读RouterRuntime735-812的observed usage/cancelled finally、invocationStorage84-150的stage/append和无恢复constructor、streamModel210-235的发送前stage，以及既有cancel probe355-475的正常shutdown限制。只更新C探针及五文档，未改生产/测试/build/dist，未构建、部署、commit或push；M11/M17、官方provider/SDK与部署门禁不升级。

最终检查：probe node --check exit0；六文档53本地链接存在、无行尾空格、P-heading28；HEAD未变。session65469已terminal，host实际SIGKILL/cold exit0；父finally等待worker与自有SSH退出并删除root，probe/PID27077及27103 active=[]、tempLeftovers=[]。只运行新增取消模式，未为共用读取helper再次调用正常格；exit0是观察完成，不是M12/M13恢复验收。

## 2026-10-18 真实 Responses 统计写入后模型宿主 SIGKILL 冷读

上一轮真实retry校准为progress；HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮补M13.b.2/X05此前原生stats主要为正常shutdown/reopen的限制，新增C/real-router-stats-crash-probe.mjs。父进程仅管理SSH、读文件和自有子进程；host子进程使用生产ModelRuntime/Router/ModelInvoker/JsonlInvocationLogSink及显式临时stats路径，cold为另一个独立进程。无生产/测试修改、无共享默认统计写入。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-stats-crash-probe.mjs
```

session63364/父PID25680 exit0，无动态失败轮次。host唯一真实Qwen /v1/responses HTTP200，fetch wrapper只clone.text旁录、原Response原样交付，没有响应改写或受控终帧。raw usage19/32/cache0/51与标准usage、原ModelInvoker重复结算逐字段一致。唯一attempt a0132795-504e-4bbc-b39d-a6f2964edc8f/completed/provider来源，costUsd/knownCostUsd .0000575、built_in_estimate，非provider美元实付。未校验指定短语完整输出或provider内部完成状态，不将本实例completed/完整receipt写成任务文本成功。

host等stream迭代结束、settle重复相等、production sink append全部完成、raw/stats文件可读、pending空后经IPC报告ready，routerShutdownCalled=false，并保持进程存活。父进程先读取原raw/stats全文，再SIGKILL自有host PID25747，实际close code=null/signal=SIGKILL；此后才启动cold。没有Router.shutdown、collector.flush/dispose或正常退出参与原宿主写入确认，直接进程退出已覆盖；不称写入中途kill、OS断电、磁盘fsync保证、完整Gateway或sidecar crash验收。

唯一完整success receipt a0f0fafc-bf73-49f2-bb4d-ea0291671487/logical c-stats-crash:model:1，requestBody逐字等实际发送、responseBody逐字等被动clone，stage1/append1。原生stats唯一record的invocation/attempt/usage与账相同，global/session/model完整JSON投影在cold生产Router中deepEqual live，totalRequests1/51tokens/成本来源相同；不是只比较总tokens。cold使用同stats/raw root和新生产sink，但不修改文件或填补账。

cold实际分别用serialized-original和fresh-prepare两种prepared、同invocationId调用旧settle，均Model invocation must be closed before settlement.；fetch/stage/append均0。cold shutdown前后及父进程最终核对raw、stats全文逐字不变、pending空，cold exit0。故已确认此写入完成后的SIGKILL窗口仍能恢复结构化统计；ModelInvoker旧结算直接查询缺口保持，统计、raw收据和operation权威结算不可互代。没有实现restore API、去重补账、未知发送处理、retry/cancel或权限恢复测试。

复读TokenStatsCollector1-235/260-345：observe先更新内存后同步append，appendRecord错误best-effort吞掉、flush无批量任务；本格成功写入不否定已有stats-write-error反例。复读accountingModelInvokerPort25-80的实例snapshots/settle与既有restart probe600-705的冷查询边界。只补既有M13持久账门禁及问题记录，不新增/关闭28项；M12/M13/X04/X05/X12整体未完成/未通过/未验收、goal active。只更新C探针及五文档，未构建、部署、commit或push；ACP、官方provider/SDK、Gateway权限、M11/M17及部署门禁不升级。

最终检查：新probe node --check exit0；六文档53本地链接存在、无行尾空格、P-heading28；HEAD未变。session63364已terminal，host实际SIGKILL/cold exit0；父finally等待两个worker与自有SSH退出、删除临时目录，probe/PID25680及25747 active=[]、tempLeftovers=[]。本轮exit0仅表示该退出窗口的观察完成。

## 2026-10-18 真实同请求 retry 校准与预算修正上限

上一轮prepared真实热换为progress；本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。M13.a输入估算及既有校准P2此前只有fake HTTP的10+20→30反例；本轮增加model-boundary-probes.mjs显式retry-calibration-real，用生产ModelRuntime/Router/ModelInvoker/AgentLoop校准插件和TokenAccountingRuntime消费端核对真实用量。默认无参数批次排除所有-real模式，不运行默认全量。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs retry-calibration-real
```

首session4883/PID23474 exit1：两次真实发送/两条receipt已经通过数量检查，但probe假定必有baseline，访问undefined.actualInputTokens失败。首wrapper原保留partial text与usage、去结束标记，生产continuation改变messages，最终request fingerprint不等原prepared，modelCalibrationPolicy因此不记录baseline。这是预设未满足及生产身份保护边界，不能写成校准丢失产品缺陷；本轮未为首格输出完整身份/用量，不事后重建其数值。

随后将首响应改为只交付真实usage帧、choices=[]，移除全部text/finish/[DONE]；第二响应原样交付。最终session22917/PID24376 exit0：两次实际Qwen Chat Completions HTTP200、requestBody逐字相同，均input21/output6/total27。真实服务先完整生成，再由buffered wrapper筛选交付，非自然断流、远端取消或自然时序。最小context和无工具request policy为显式fixture，避免既有空tools400分支，不代表完整产品prompt/工具装配。

生产Loop最终success/C_CALIBRATION_OK，一turn usage42/12/54；model-state插件基线provider audit/model Qwen3.5-27B、actualInputTokens42、estimatedInputTokens13。13由生产TokenAccountingRuntime对同prepared请求本地估算获得，未硬编码估算、修改identity或替换校准策略。原生assembler累加两usage，而唯一Router completed/provider账attempt482f9371-dd97-47c2-9e66-4631487c9abb只含后21/6/27，knownCostUsd .0000195/built_in_estimate；这是既有逐发送缺账与校准粒度错误的两个后果，不混作同一计数。没有provider实付确认、原生stats或冷结算恢复。

随后以同prepared请求调用生产evaluateRequestBudget(useProviderCount=false,maxContextTokens32000,reservedOutputTokens64)：local13/exactfalse；实际错误baseline42/13产生calibrated19，显式对照baseline21/13也产生19，budgetDeltaAgainstFinalOnly=0。源码将绝对修正clamp至floor(local*0.5)=6，因此29与8均截成6。此格明确反驳“错误基线必然令本次预算更大”的过度推断；基线仍混合两次发送，但没有动态证明本格后续admission/compaction/模型发送受影响。对照基线为分析fixture，不是生产修复或精确provider count。

生产raw两receipt逐字匹配各自实际请求和交付响应（首响应不同于完整上游，差异已明示）：746c9e12-6493-4c16-9ca6-25d5a062451e/attempt1/incomplete/responseCompletefalse，与b3123028-6fc7-4c1d-88ae-b2ff7d1ddf84/attempt2/success/responseCompletetrue；共同logical c-calibration-real:turn:model:1。这里是直接Loop/本实例账/本地预算消费，没有Session持久保存、Gateway/stdio/ACP、快照冷恢复或部署验收。只观察插件snapshot，不把内存snapshot当durable calibration恢复。

本轮复读modelCalibrationPolicy全体、AgentLoopModelState40-108、streamModelResponse全体、TokenAccountingRuntime1-180、TokenBudgetManager1-65、assembleModelMessage88-108/194-228、streamModel310-355及continuationRequest全体。初猜router/usage/TokenStatsCollector与modelState文件、budget通配符不存在，按实际stats路径/校准符号查找，错误路径不计覆盖。首失败及最终结果均保留，不新增或关闭28项问题；M13.a/X05及整体未完成/未通过/未验收、goal active。只更新C探针与四份审计文档，未改生产/测试/build/dist，未构建、部署、commit或push。

最终检查：probe node --check exit0；六文档52本地链接存在、无行尾空格、P-heading28，HEAD未变。session4883/22917均terminal，自有probe/PID23474及24376 active=[]、tempLeftovers=[]；两轮finally均关闭Router/自有SSH并删除临时目录。本轮是新增真实校准及消费端边界证据，exit0不是M13或其他门禁验收。

## 2026-10-18 prepared generation 真实发送与能力上限漂移

HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。沿用M12.a.1旧invocation不热换的合同与既有P2，本轮将prepared-generation的stub反例推进至生产registry→Router invocation port→Router→ModelInvoker adapter→native provider→真实Qwen发送。只扩展C/model-boundary-probes.mjs的显式prepared-generation-real；无参数批次排除此真实模式，保留默认确定性探针范围。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs prepared-generation-real
```

session39509/PID18358 exit0。old/new均使用生产createNativeModelInvocationProvider，provider audit/model Qwen3.5-27B及同一SSH兼容endpoint；仅能力maxOutputTokens分别64/16、被动fetch标签和显式dispose观察钩子不同。native无外部资源dispose，观察钩子的调用不冒充原生网络资源释放。原prepared请求上限64；registry.replace发布generation2并await retired后，old观察dispose已调用，old/new fetch均0，再执行原prepared。

实际唯一Chat Completions请求HTTP200，由new wrapper发送，old fetch0/new1。wire max_tokens=16，而原prepared序列化内容完全不变且上限仍64；说明stream阶段使用当前代能力重新物化，并静默换用新实现，不能把无对象修改解释为prepared绑定稳定。old/new指向同一真实服务，证明实现代际和能力上限切换，不证明endpoint迁移、ProjectRuntimeRegistry自动reload、卸载或Gateway/stdio可达性。

标准usage23/8/31与唯一completed/provider accounting attempt ec3aa73c-b40e-42c6-b2dd-5c15eaaef8de一致；knownCostUsd .000023500000000000002/costSource built_in_estimate，不是provider实付。生产raw receipt ea81efc3-a9a1-4c3c-bd1f-0e1041cfddeb/logical c-prepared-real:model:1，success/responseComplete=true；requestBody与实际发送逐字相等、responseBody与被动clone全文逐字相等。原生stats显式关闭，没有冷读/恢复/持久结算验收；完整收据与本实例一次账不关闭M13/X05门禁。

Router shutdown及registry.dispose后disposals=['old','new']。父finally等待captures/append、关闭Router/registry/自有SSH并删除本格临时目录，进程已terminal。probe编写时将不存在的reservePort改为既有unusedPort后才运行；本次无动态失败轮次，不回写早期stub历史。复读registry95-160、adapter1-95、RouterRequestMaterializer全体及internals237-255；续读误猜router根路径和modules/model路径不存在，按实际policy/llm定位，错误路径不计覆盖。

只补既有P2与M12.a.1/X04失败证据，28项全open、整体未完成/未通过/未验收，goal active。只修改C探针及四份审计文档，未改生产/测试/build/dist，未构建、部署、commit或push；ACP/官方provider、Gateway权限恢复、M11/M17和部署门禁不升级。probe exit0仅说明本格观察完成。

最终检查：probe node --check exit0；六文档52本地链接存在、无行尾空格、P-heading28；HEAD未变。session39509已terminal，自有probe/PID18358 active=[]、tempLeftovers=[]；finally已等待自有SSH关闭。仅默认选择列表在真实运行后排除此模式，语法已检查，未因此重复真实请求或全量探针。

## 2026-10-18 真实内部 retry 的 provider 观测与 accounting 身份交接

上一轮Responses权限异常退出/SDK重放为progress；本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。M12/M13与X05要求logical call独立attempt及一次账；此前已有两provider requestId/requestLogId与一个Router attemptId仅共享logical call的证据。本轮专门验证启用生产RuntimeObservation后是否已有额外关联，不把字段缺失直接推为所有观测不可定位。只扩展既有real-router-internal-retry-settlement-probe.mjs --attempt-correlation，要求reported-usage-retry/persisted-stats/stats-settlement-restart。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs --reported-usage-retry --persisted-stats --stats-settlement-restart --attempt-correlation
```

首session90927/PID16767 exit1：probe错误要求provider.attempt.started包含modelInvocationId。本格context.runtimeCorrelation未设置；adapter的model.identity单独带modelInvocationId但不反写外层scope，provider记录仍有logicalCallId。修正为核对实际receipt四字段关联并明确报告contextRuntimeCorrelationProvided=false，不修改生产传播、不把此fixture输入缺字段判成生产缺陷。最终session86278/PID16955 exit0，独立cold Router reader exit0；以下使用最终运行。

真实Qwen Chat Completions两次HTTP200。沿用显式fetch wrapper完整读取首响应后移除finish/[DONE]以触发生产内部continuation，保留首usage并实际交付；非自然网络故障。两次raw/标准usage分别21/6/27与94/26/120，共147；Router唯一completed/provider attempt64e33270-2ab4-4ec9-8340-431667052f8b仅记后120，knownCostUsd .000086/built_in_estimate，原生stats同invocation c-router-retry:model:1/attempt/status/usage及费用。首27为运行时已交付而漏账，不是仅proxy可见的未知用量；价格非provider实付。

被动production RuntimeObservation.run覆盖整个实际stream迭代，sink只structuredClone保留副本，flush后droppedRecords0，共3记录：model.identity一条、provider.attempt.started两条。后两条分别以requestLogId/requestId/attempt/logicalCallId精确唯一匹配生产raw receipts：abbbae6e-59f5-47eb-874a-e8338edeaf16 / 9c92ebf7-7869-4083-8af8-ff7ac87cb9f4 / 1 / incomplete，以及6b478def-7ae3-4b6f-bbe5-037410a3356e / a387bb99-ed24-431d-9539-da05d68d09d2 / 2 / success。对应观测eventId a715d7ea-605e-4953-b6a1-111225a25c00、372a0fa5-930d-41a2-9cef-efbc0057a780，requestDomain provider，同trace/span/logicalCall。故不能称观测无法关联provider receipt。

然而全部3条观测均不含上述Router accounting attemptId；raw receipts无attemptId，stats record无requestId/requestLogId。本格生产记录没有显式Router attempt→每次provider发送映射，logical call级关联可达，不能依时间、token或ID相似性伪造逐发送账。没有逐生产Gateway/sidecar RuntimeObservation转发、TraceStore持久观测/CLI或所有可注入observer组合验收；本格内存旁录不是持久结算权威，也不能由其补造首attempt。

正常shutdown后独立新Router从原生stats重建完整global/session/model投影与live相等（仅后120）；旧prepared序列化对象/新prepare同request查询旧settle均must be closed，fetch/stage/append0。raw与stats文件逐字不变，查询不补缺失27。沿用既有逐发送attempt/已报告费用P1及M13.b.1/b.2/X05，不新增或关闭28项问题。观测provider身份局部正向与结算粒度缺口并存，整体未完成/未通过/未验收，goal active。

本轮复读internals237-272及migration141-173原要求、streamModel.ts898-995的独立发送身份/观测、TokenStatsCollector.ts1-80记录结构、RuntimeObservation.ts1-180的run/record/flush和scope隔离；RouterRuntime744-800与adapter的身份生成已在前轮读取并按当前符号核对。最初误猜real-router-internal-retry-probe.mjs不存在，按文件列表找到-settlement-probe，不计错误路径覆盖。只修改C probe及四份审计文档，未改生产/测试/build/dist或构建、部署、commit、push；ACP/官方provider/权限恢复与部署门禁不升级。

最终检查：probe node --check exit0；六文档52本地链接存在、无行尾空格、P-heading28；HEAD未变。session90927/86278均terminal，最终cold reader exit0；父finally完成router/SSH关闭和临时目录删除，自有probe/cold reader active=[]、tempLeftovers=[]。本轮生产观测与两套attempt身份核对为progress，exit0不是M12/M13/X05计账门禁通过。

## 2026-10-18 Responses 权限等待中 Gateway 异常退出与 SDK unknown 重放

上一轮已交付usage取消的统计/pending冷读为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，扩展既有real-gateway-permission-restart-probe.mjs受限--responses-protocol，必须after-append/receipt-identity/title suppress/retry-interrupted/sdk-interrupted，不开放before-append或callback-error组合。真实工具请求、独立Gateway、实际SIGKILL和replacement/公开SDK均沿用生产装配；本格补此前只有Chat Completions的异常退出边界。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-after-append --retry-interrupted --sdk-interrupted --responses-protocol
```

首session52853/PID14761 exit1：已到SDK重放，但旧probe硬编码sdkFrames.length=8，本次实际62帧。改为durable events.length+1且逐事件deepEqual、末帧unknown检查，没有减弱内容/终态校验。最终session17980/PID14918 exit0；完整duplicate输出较长被工具中段截断，但收据/usage、SDK unknown、run及replacement尾部可见，exit0表明全部断言已执行，不把未展示中段称已逐字阅读。随后仅精简Responses duplicate打印为type/code摘要，未因此重复provider请求。

唯一实际POST /v1/responses HTTP200/stream=true/toolCount1，无Chat Completions stream_options；Router disabled/title null且modelCalls0、无suggestion。首Gateway进入permission后，等待生产invocations.jsonl已append且.pending清空，再SIGKILL该Gateway（code null/signal SIGKILL），不是append gate模拟或正常dispose。完整生产receipt0bb3bb78-6bfb-42c8-a0db-81aa523b3110/providerRequestId398839b5-45db-4b35-913a-2ab235e7ef12，logical c-real-permission-restart-run:model:1/success/responseComplete=true，request结构等实际发送、response逐字等proxy。流toolCallId call_afb200134e778374，raw usage3501/76/cache0/3577与标准usage逐字段一致；receipt顶层accountingKeys=[]，未查询ModelInvoker旧账，不否认原生stats结构化投影。

原run running/revision56/lastSeq55；replacement独立Gateway读interrupted/revision57/lastSeq55，55个durable旧事件末permission_request/requestId44bb950b-a071-4aa7-86d9-1c899ba6198e。旧binding reconnect为stale_binding/requests[]；permissions空、旧allow delivered=false、工具未执行、replacement POST0，生产收据及pending名单/内容不变（receipt1/pending0）。完整收据与历史事件可读不能解释为permission promise或会话已恢复。

replacement同run同input只重放55旧事件，raw第56帧final含error/result_unknown，GatewayWsClient/RemoteGateway iterator只见旧事件、publicIteratorContainsUnknown=false；异input单conflict。实际SDK GatewayTransport/Query复用同run，raw非final逐条等55durable events、末帧unknown；Query一个result_unknown error，result() status=result_unknown/recovery同session/run。历史permission触发canUseTool一次，SDK提交deny但delivered=false；SDK runs.get为interrupted、runs.result为result_unknown/recovery。Query handoff reconnected/requests[]只是新控制binding，不是旧权限恢复。run/events/transcript/invocation files在重放/异内容/SDK调用前后不变、新POST0。保留SDK正确暴露unknown与普通WS client丢final的差别，Query error.status failed不等于确定业务失败。

父进程生产readTranscript/replay读取73entries，read diagnostics=[]，唯一标准usage3577在；turnResults=[]/replayUsage={}，跳过未完成turn为正常warning，文件读取前后不变。该reader独立于两个Gateway，但未另启第四reader或调用operation ledger恢复；不升级为全部owner核对/费用恢复，未完成turn的空聚合不直接归入已完成取消空用量的同一因果。

复读GatewayWsClient.ts210-240（final不push）、SDK transport.ts265-287（push后close）、RunRegistry.ts140-180（死owner→interrupted）、GatewayPermissionBus.ts1-150（进程Map）、GatewayInteractionCoordinator.ts88-146（consume后resolve）。初猜gateway/interaction、gateway/server/RunRegistry及gateway/client/InteractionReconnect不存在，按实际文件定位，错误路径不计覆盖。沿用X12/M17 unknown可见性及权限恢复门禁，不新增/关闭28项问题；整体未完成/未通过/未验收、goal active。只有C probe及五份审计文档更新，未改生产/测试/build/dist或构建、部署、commit、push；ACP十一门禁、官方provider/SDK与部署不升级。

最终检查：probe node --check exit0；六文档52本地链接存在、无行尾空格、P-heading28；HEAD未变。session52853/17980均terminal，父finally停止本轮Gateway/replacement、关闭proxy/SSH并删除临时目录；自有probe及最终root关联进程active=[]、tempLeftovers=[]。本轮真实Responses Gateway异常退出及SDK unknown联验为progress，exit0不是权限/结算恢复或ACP验收。

## 2026-10-18 Responses 已交付 usage 后取消的统计与 pending 冷读

上一轮真实stdio预算取消交接为progress；本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，保留既有dirty生产/测试文件，只扩展C既有real-router-settlement-receipt-probe.mjs独立--cancel-after-usage。限定Responses/include-usage/stats-write-control，不与settlement-restart或incomplete改写混用。目的为M12.c.2/M13.b.2/X05：已交付用量但尚未消费message_end时显式abort并关闭iterator，核对账/原生stats/raw终态及新实例读取，不重复既有Gateway重试取消正常统计证据。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --responses-protocol --include-usage --stats-write-control --cancel-after-usage
```

首session89170/PID13034 exit1：真实Qwen已交付53tokens，cancelled原生stats及新Router冷读一致到具体值，但probe误将live中undefined属性与JSON冷对象deepEqual，失败差异仅projectPath/tier/cacheWriteTokens/nativeCost的undefined属性是否存在。依既有冷读方法，改为先对live做JSON序列化投影；不改token、status或持久内容，不将该exit1写成生产恢复失败。最终session27975/PID13119 exit0，独立cold child也exit0，以下以最终运行完整断言为准。

生产RouterModelInvokerPort/withInvocationAccounting→RouterRuntime→ModelRuntime→SSH Qwen兼容/v1/responses，retry/fallback关闭，唯一真实HTTP200。fetch wrapper并行clone.text旁录并原样返回原Response，没有缓冲改写或gate；消费者实际收到usage21/32/cache0/53后立刻owner.abort并break，由for-await执行iterator.return。eventTypes至usage结束、message_end0。raw upstream clone中的usage与已交付标准usage及settlement逐字段相同；本格上游生成已产生终帧，不是远端尚在生成时的取消或自然传输故障。未据此判断指定短语已完成或官方OpenAI兼容性。

原实例settle重复查询相等：invocation c-router-settlement:model:1，attempt f6deb7db-3705-4cf4-834a-bebca4557eed，status cancelled/usageSource provider/usage21/32/53，knownCostUsd及costUsd .0000585/costSource built_in_estimate。原生stats request1、同invocation/attempt/status/usageSource及用量/费用；正常shutdown后独立生产新Router开启同stats，完整global/session/model JSON投影deepEqual。价格是内建估算，不是provider实付或美元扣费确认；不能把取消概括为所有账为空。

同时sink stage1/append0，raw receipts0；.pending唯一requestLogId2ce50db4-bb6e-41ed-a5bc-2d4739b3acd3，同logical/requestBody与真实发送一致，outcome success却responseComplete=false，responseBody/responseBytes/httpStatus字段均无。此success为发送前暂存值，不能解释为调用已成功终结。新进程构造同root生产JsonlInvocationLogSink不会自动推进该pending；新Router分别用旧prepared序列化对象和同request新prepare对象查询同invocation，均Model invocation must be closed before settlement.，fetch0。读取/查询及新Router shutdown前后raw、stats、pending文件逐字不变、pending名单不变，仍receipt0/pending1。查询不是已实现restore API测试，未从旁录补造receipt或结算；统计恢复不等于原ModelInvoker结算恢复，也未证明从stats重建全部费用账的唯一性。

本轮复读RouterRuntime.ts650-825/1140-1228（finally保留observed usage与cancelled状态）、routerModelInvokerAdapter.ts1-95和accountingModelInvokerPort.ts1-94（prepared/实例WeakMap与关闭结算）、RouterUsageObserver.ts1-60、TokenStatsCollector.ts80-165、accounting.ts全体，以及streamModel.ts200-235/300-540与Responses stream.ts1-110（usage位于completed分支、后续message_end之前）。早退通过return离开yield，不执行正常循环后的finishInvocation；本格有发送前pending却无append，与既有提前关闭审计终态P2相符，不以status差异新增问题。初次rg含不存在observability通配符被zsh拒绝，另streamModelAttempt.ts路径不存在；随后按真实文件定位，错误路径不计覆盖。

沿用M12.c.2/M13.b.2/X05既有门禁和提前关闭P2；28项全open，整体未完成/未通过/未验收、goal active。正常关闭后冷重开不等于SIGKILL/断电恢复，本轮未执行Gateway/stdio权限、ACP/SDK、其他官方provider或部署验证。仅改C probe和四份审计文档，未改生产/测试/build/dist，未构建、部署、commit或push。

最终检查：probe node --check exit0；六文档52本地链接存在、无行尾空格、P-heading28；HEAD未变。session89170/27975均terminal，最终cold child exit0；父finally正常关闭本轮router/SSH并移除临时目录，自有probe/cold reader active=[]、tempLeftovers=[]。本轮已交付usage取消的统计/审计终态分离证据为progress，exit0不代表M12/M13恢复合同通过。

## 2026-10-18 Budget execution 取消的真实 stdio 交接

沿用上一轮物化dispatcher核对的progress，本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只在既有tcp-module-close-serialization-probe.mjs增加独立--budget-owner-cancel，要求--real-provider --stdio，排除原close/deadline/identity模式。真实独立Node子进程运行生产AgentLoopSidecarServer，子进程fixture loop调用生产host budget port，经生产stdio连接/client/default dispatcher到宿主TokenAccountingRuntime；本模式显式声明cancel capability。其他模式原capabilities保持不变。不是完整生产AgentLoop压缩或Gateway装配。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --stdio --budget-owner-cancel
```

session30539/PID11392 exit0。临时官方origin仅选择生产Responses count分支，fetch wrapper实际转发SSH Qwen兼容服务http://127.0.0.1:53386/v1/responses/input_tokens，没有官方网络或真实官方凭证。唯一count POST返回真实405/{"detail":"Method Not Allowed"}且wrapper已完整读取clone，随后才进入受控交付gate。宿主owner abort("c-budget-owner-cancel")使count transport signal取消、countSettled=true，在显式release前返回local18/exactfalse/state ok/estimatorError Controlled count delivery aborted，reserved32/context32000/effective31968；这证明本地受控交付等待的取消，不能证明远端未完成计算停止或自然慢请求取消。

实际wire依次旁录宿主cancel request及ok budget module response（回退snapshot）；子进程报告budget-child-aborted、budget-child-error/message Sidecar module call aborted.，没有budget-child-snapshot。另收到cancel ACK ok=true/cancelled=true及唯一agent.execute.cancelled终帧，error同Sidecar module call aborted.。宿主runner正常返回result aborted/aborted_streaming/turns0/usage={}，未抛result_unknown。说明本格宿主回退返回与子进程budget消费不是一件事：子进程pending call已由execution cancel拒绝，不能把宿主ok snapshot当成子进程或主模型准入。

模型ModelRuntime fetch0（不含独立count与/models），收到module call仅evaluate_request_budget；invocation sink stage0/append0，未生成模型、结算费用或持久receipt。本轮没有核对目录中所有文件，不能将sink计数写成全存储无账；native durable stats存在的历史正向亦保持。生产Loop在session52265消费回退后prepare0/stream0的证据独立保留；本轮fixture loop不代替该Loop，也不升级真实Gateway/权限恢复、durable accounting或部署。

补读agentLoopSidecarClient.ts950-990的execution cancel发送，agentLoopSidecarServer.ts165-200/305-330/335-450/486-518的身份匹配、pending call取消与cancelled终态；dispatcher250-276注入execution signal及host budget方法级signal剥离仍按前轮源码。沿用现有方法级取消P2，不新增或关闭问题，28项全open；M12/M13/X04/X05/X12整体未完成/未通过/未验收，goal active。只更新C探针及四份审计文档，未改生产/测试/build/dist或构建、部署、commit、push。子进程退出码0已断言，父finally关闭连接/router/SSH并移除本轮临时目录后exit0；probe exit0仅表示这些观察完成。

最终检查：probe node --check exit0；六文档52本地链接存在、无行尾空格、P-heading28；HEAD未变。session30539已terminal，自有probe/53386隧道active=[]、tempLeftovers=[]。运行后仅补强同已观察结果的ACK/子进程拒绝断言及限制cancel capability只在新模式声明，语法通过，未为这些审计断言重复真实count请求。本轮真实stdio交接证据为progress，exit0不是所有预算取消门禁通过。

## 2026-10-18 Prepared request 物化的 dispatcher execution 取消边界

上一轮预算回退snapshot的生产Loop对照为progress，保留其aborted/prepare0/stream0/生成0结论。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，在既有model-boundary-probes.mjs增加独立materialize-dispatcher-cancellation。核对与预算不同的交接：hostModelInvokerPort.ts85-145在prepare传signal、materialize不传；dispatcher.ts80-141虽先构造execution context，但materialize分支仅调用(prepared,candidate)，未像budget重注入signal；HostModelModule.ts1-92/HostModelServices.ts1-70和AgentTurnCapabilities.ts45-51物化签名只有两参数。真实RouterRuntime.ts1045-1068委托policy/RouterRequestMaterializer.ts1-69同步转换route/cache/cap，不做provider I/O。初猜request/RouterRequestMaterializer.ts不存在，按Router导入找到policy路径，不计错误路径覆盖。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs materialize-dispatcher-cancellation
```

PID9480 exit0。生产createHostModelInvokerPort→createSidecarDefaultModuleDispatcher→createSidecarModuleComposition/createHostModelServices→真实Router/native materializer，两组均使用同owner signal作为prepared context与dispatcher execution。模型配置本地p/m、provider fetch为禁止调用哨兵；无真实provider请求，prepare只路由、不生成。native-pre-abort在prepare后abort，再物化maxOutputTokens128候选；materialize delegate入口ownerAborted=true，仍返回p/m/cap128。controlled-owner-during在显式async gate wrapper入口后abort，30ms观察ownerAborted=true/settled=false，释放gate才调用同native delegate并返回。两组prepare module call都有signal、materialize call均无signal，delegate参数数目2，无额外signal，materializations1/fetch0/stream0。

native组也有用于观察参数的passive async wrapper，未注入等待；controlled组的等待是显式fixture，不是默认materializer天然存在异步延迟。这里动态证明dispatcher没有在materialize分支补回取消及候选可在取消后返回；默认同步路径没有外部I/O，不能声称真实provider继续执行、上层已提交迟到候选、完整Loop/Gateway取消失败或无限悬挂。AgentLoopRequestPreparation.ts在准备后有取消门禁（前轮已读），该门禁不能由本局部probe判为失效。仍需真实stdio/TCP与消费方、异步扩展owner退出合同联合验证；预算dispatcher owner signal正向和预算回退不放行主模型事实不受本项改变。

沿用现有materialize取消P2，收窄其生产影响范围，不新增或关闭P-heading，28项全部open。M12/M13/X04/X05/X12整体仍未完成/未通过/未验收；没有本轮真实取消/settlement、receipt/usage/cost、权限冷恢复或部署新证据，保留原始证据及门禁。仅修改C probe与四份审计文档，未改生产/测试/build/dist或构建、部署、commit、push，goal active。

最终检查：probe node --check exit0；六文档52本地链接存在、无行尾空格、P-heading28；HEAD未变。PID9480已exit0，两格pending结束、dispatcher/router finally已完成；本模式未创建SSH或临时目录，无活跃等待句柄。dispatcher物化取消范围的直接证据为progress，不是所有取消门禁通过。

## 2026-10-18 Budget 取消回退 snapshot 的 AgentLoop 消费对照

上一轮三格取消证据收窄了方法级signal问题，为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅扩展C既有real-qwen-budget-accounting-probe.mjs独立--responses-budget-loop-cancel-control。沿用明确的官方origin选择/实际转发Qwen count405及响应完成后的受控gate，不访问官方网络，不触发生成；该模式只执行loop-owner一格。生产AgentLoop/legacy compaction policy→生产AgentLoopRequestBuilder预算evaluator→生产host budget port→生产dispatcher→TokenAccountingRuntime；dispatcher和Loop共用owner signal。context.prepareForModel为显式最小passthrough fixture；tryAutoCompact实际调用生产DefaultContextRuntime/AutoCompactionPolicy/TokenBudgetManager，模型prepare/stream是带计数的禁止调用哨兵，工具为空。这不是完整Gateway/Session或stdio/TCP部署装配。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-qwen-budget-accounting-probe.mjs --responses-budget-loop-cancel-control
```

session52265/PID8321 exit0，唯一真实count POST实际到http://127.0.0.1:52823/v1/responses/input_tokens，原响应405/{"detail":"Method Not Allowed"}已到wrapper后才进入gate；该受控等待不证明远端取消。owner abort后30ms观察transportAborted=true/settled=true，尚未显式release gate。budget module call仍无consumer abortSignal/options.signal，但dispatcher重注入owner signal；预算捕获Controlled count delivery aborted，返回tokens18/source local/exactfalse/state ok及同estimatorError，reserved32/context32000/effective31968。默认压缩策略实际policy_skip，tryAutoCompact返回skipped且观察时owner已aborted，压缩评估计数1。

生产Loop实际只发agent_status、turn_completed；最终result aborted/stopReason aborted_streaming/turns1/usage={}。prepare计数0、stream计数0，未发模型生成请求，未生成summary/工具调用。本格为正常owner取消后回退snapshot没有放行模型的局部正向，不把local/state ok snapshot本身称为有效准入、不把业务aborted推全部owner排空；也未测高预算触发summary、routed重压缩、独立方法级取消、迟到候选写入、durable transcript或费用恢复。

本轮源码读取AgentLoopRequestBuilder.ts1-250（evaluate后保存observation/返回snapshot）、compactionPolicy.ts1-142（消费压缩snapshot）、CompactionOrchestrator.ts80-141（evaluateSnapshot后policy_skip）、DefaultContextRuntime.ts490-529及AgentLoopRequestPreparation.ts1-94；AgentLoop.ts235-277主流前取消门禁与此前225-233位置相互对应。不要从仅见回退snapshot推主模型已放行：动态哨兵证明本格没有prepare/stream。最初猜测CompactionRuntime.ts/AgentLoopPreparation.ts/AgentLoopCompactionCoordinator.ts不存在，按真实文件列表定位，不列错误路径覆盖。沿用既有M13.a.2方法级取消P2，不新增或关闭问题；28项全部open，整体未完成/未通过/未验收、goal active。仅C probe和审计文档修改，未改生产/测试/build/dist或构建、部署、commit、push；ACP/官方provider/部署验收不升级。

最终检查：probe node --check exit0；六文档52本地链接存在、无行尾空格、P-heading28；HEAD未变。session52265已terminal，Loop/context/dispatcher均已结束，probe及52823隧道active=[]、tempLeftovers=[]，无活跃等待句柄。生产Loop对取消回退snapshot的消费证据为progress，exit0不是M13.a.2整体验收。

## 2026-10-18 Budget 方法级取消与 dispatcher execution 取消三格对照

上一轮count真实405/回退为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，既有real-qwen-budget-accounting-probe.mjs新增独立--responses-budget-cancel-control。临时配置用官方origin启用count分支，fetch明确转发SSH Qwen兼容服务；没有官方网络请求/真实官方凭证。每格先完整读取真实count响应405/{"detail":"Method Not Allowed"}，随后由wrapper gate暂停返回Response，signal abort使gate抛受控AbortError；因此测试的是本地count交付等待及取消交接，不是远端未完成计算、自然慢请求或真实body读取取消。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-qwen-budget-accounting-probe.mjs --responses-budget-cancel-control
```

session73376/PID6677 exit0，三格各一次真实POST /v1/responses/input_tokens，实际SSH地址127.0.0.1:52467。count cache关闭/timeout45000，未运行ModelRuntime生成。direct-consumer为直接生产TokenAccountingRuntime；bridge-consumer与bridge-owner为生产createHostModelBudgetPort→生产createSidecarDefaultModuleDispatcher.handlers.budget→同生产accounting，非stdio/TCP。consumer和execution owner为明确独立的AbortController，用于区分取消来源，不假设真实turn必有两个不同signal。每格进入gate后才abort指定controller，30ms观察，再释放并等待结束。

| 模式 | 释放前观察 | 最终snapshot |
| --- | --- | --- |
| direct-consumer | consumer=true/owner=false/transport=true/settled=true | local18/exactfalse/state ok，estimatorError Controlled count delivery aborted |
| bridge-consumer | consumer=true/owner=false/transport=false/settled=false；module call hasAbortSignal=false/optionsHasSignal=false | 释放后local18/exactfalse/state ok，estimatorError Provider token count failed with HTTP 405. |
| bridge-owner | consumer=false/owner=true/transport=true/settled=true；module call同样不含consumer signal | local18/exactfalse/state ok，estimatorError Controlled count delivery aborted |

三格预算均reservedOutputTokens32/totalContextTokens32000/effectiveContextTokens31968，生成请求0。直接与owner取消均使transport signal及时abort、受控等待提前结束；TokenAccountingRuntime捕获该错误并回退local，evaluate本身未reject。这是当前预算回退语义，不直接裁定所有取消后snapshot消费都违规。独立consumer signal在host port中剥离；dispatcher从input.execution重新注入owner signal，故owner取消有效。不能再以端口局部缺字段声称整个生产链所有turn signal丢失。

源码核对hostModelBudgetPort.ts1-118、sidecarDefaultModuleDispatcher.ts232-279及TokenAccountingRuntime.ts61-135/260-282（前轮已读），producer/consumer均按实际符号接线。最初误猜llm/hostModelBudgetPort.ts不存在，按旧probe导入改读budget目录，不算不存在路径覆盖。原issues的“调用前abort”亦与旧probe实际调用后abort不符，已修正；问题标题收窄为方法级取消，不新增/关闭P-heading，28项open。仍缺真实stdio/TCP执行取消关联、上层compaction/候选是否消费回退snapshot、自然count取消/期限、官方provider/ACP和部署验收；现有结论保持未完成/未通过/未验收，goal active。只改C probe与四份审计文档，未改生产/测试/build/dist或构建、部署、commit、push。

最终校验：probe node --check exit0；六文档52本地链接存在、无行尾空格、P-heading28；HEAD未变。session73376已terminal，三个pending均结束、dispatcher已dispose；自有probe/52467隧道active=[]、tempLeftovers=[]，无活跃等待句柄。本轮三格证据改变责任边界与下一步验证范围，为progress，exit0不是完整预算取消验收。

## 2026-10-18 Responses budget 地址选择与真实 count 拒绝对照

上一轮Gateway受控incomplete/冷汇总为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，既有real-qwen-budget-accounting-probe.mjs新增独立--responses-count-route-control。目的为M13.a.1 provider count选择与错误来源，而非再次执行生成。读取TokenAccountingRuntime.ts61-135/210-282/309-365/409-431：只有官方OpenAI Responses origin或Anthropic协议进入count，兼容Responses地址不自动尝试；countOpenAI构造不含stream/max_output_tokens的输入计数body，count错误保留estimatorError后回退local/calibrated。本轮最初猜测src/context/TokenAccountingRuntime.ts不存在，按probe真实导入定位budget目录，不列该错误路径为覆盖。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-qwen-budget-accounting-probe.mjs --responses-count-route-control
```

session22422/PID5047 exit0，表示选择/回退观察断言完成。第一组直接用Qwen兼容openai-responses地址，生产evaluateRequestBudget返回tokens18/localEstimateTokens18/source local/exact false、state ok、reservedOutputTokens32/totalContextTokens32000/effectiveContextTokens31968，注入fetch调用0。这是有意地址选择，不能写成已经调用provider count却无结果，也不是所有兼容服务都无该接口的证明。

第二组只在临时内存config中用https://api.openai.com/v1启用生产countOpenAI分支，再由明确的fetch wrapper将请求转发到SSH真实Qwen服务http://127.0.0.1:52254/v1/responses/input_tokens；没有访问官方OpenAI网络、使用真实官方凭证或将响应改写。request method POST，body为model Qwen3.5-27B及单user/input_text原文，stream/max_output_tokens均无。唯一真实count响应HTTP405/body {"detail":"Method Not Allowed"}；生产evaluateRequestBudget回退同18tokens/source local/exact false，并明确estimatorError=Provider token count failed with HTTP 405.。本轮不声称精确计数可用，也不把该服务拒绝归为客户端协议通用错误。

两组均未调用ModelRuntime.complete/stream，无生成POST或模型费用结算；/models健康查询另行发生，不算count或生成。此probe无Gateway/host budget port、SDK/ACP、budget取消/期限/冷缓存重启或美元实付证据；45000ms仅为本轮count超时配置，未触发，不冒充默认1500ms期限通过。补M13.a.1与X05预算不发模型请求的局部正向及真实count拒绝回退，官方OpenAI/Anthropic精确count仍缺实际证据，原budget signal与其他28项问题仍open。只修改C探针及审计文档，未修改生产/测试/build/dist，未构建、部署、commit或push；整体未完成/未通过/未验收，goal active。

最终检查：probe node --check exit0，六文档52本地链接存在/无行尾空格/P-heading28，HEAD未变。session22422已terminal，自有probe及52254隧道active=[]、tempLeftovers=[]，无活跃等待句柄。本轮真实count拒绝/预算来源对照为progress，未刷新部署或重复非ACP入口负向探针，exit0不是完整预算门禁通过。

## 2026-10-18 Responses incomplete 受控分支的 Gateway 业务终态与冷汇总

上一轮Router/持久统计联验为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，既有real-gateway-retry-usage-probe.mjs新增独立--responses-incomplete-control，禁止其他参数混用。该模式openai-responses/max_output_tokens32、模型/Router retry及fallback关闭、stats disabled；title null、promptSuggestions false。真实响应完整到HTTP proxy后只改唯一completed终帧JSON type及可选SSE event名称，要求内部status incomplete及正usage；还原type后全部JSON帧deepEqual。没有删除usage、改写token数或生成假文本，完整缓冲/重新序列化是显式受控注入，非自然上游事件或网络时序验证。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --responses-incomplete-control
```

session21320/PID3574 exit0。真实公开WS RemoteGateway→Session→生产stdio sidecar→宿主Router→Qwen兼容/v1/responses，唯一POST HTTP200，max_output_tokens32/stream true。原终帧response.id resp_b58ad64cea42c7a7/sequence_number39/type response.completed，内部incomplete/max_output_tokens，usage12298/32/cache0/12330。改为response.incomplete后usage及其余JSON保持；唯一生产receipt145ad046-3cc9-4f58-858d-0261dbb8a37a/requestId3f2f919c-e36b-42c6-bf2d-822fbe77b1da/logical c-real-gateway-retry-usage:model:1/attempt1/success/responseComplete=true/HTTP200，requestBytes46566/responseBytes154776，顶层accountingKeys=[]。request结构与真实POST相同，response逐字等受控交付文本，明确不等于原始上游全文；raw usage12330仍可读。

通过生产stdio connection.send被动旁录宿主实际accounting响应，唯一结算attempt18c0193f-57d4-42b6-b4e2-e923f34acf3c/status completed，usage15/33/48、usageSource estimated、costUsd/knownCostUsd .000057/costSource built_in_estimate。标准transcript无usage事件、唯一message_end length；公开turn_completed finishReason completed/usage={}，durable run state completed/revision39/lastSeq38/result同空usage。模型实际文本是对约束的截断分析，未完成指定短语；业务completed或完整运输收据不能当任务成功/费用确认。本格stats关闭，不能把该stdio结算旁录称持久费用账恢复；上轮65822才是独立原生stats冷读。

独立Node进程生产readTranscript/replayTranscriptEntries/SessionAgentLoopOperationLedger，49entries/read及replay diagnostics=[]，文件读取前后逐字不变。usageEvents=[]，message_end length；唯一turn_result为success/stopReason completed/turns1/usage={}，唯一operation terminal outcome completed/result同空usage；ledger recover为terminal/completed/空usage，session replayUsage={}。这补齐此前直接ModelRuntime/Router探针未覆盖的Gateway业务终态与独立冷汇总，不是取消、权限等待、Gateway整体重启、SDK Query或ACP报文验收。

本轮复读AgentLoop.ts355-389：无toolCalls、beforeStop/beforeComplete未阻断且无abort时，createFinishReasonStatus后直接createRunResult success/stopReason completed；agentLoopStatus.ts384-390仅对content_filter/unknown产生提示，length无提示。动态观察是length进入completed业务投影；合同是否应保留length/截断状态待owner裁定，不把所有completed都定义为任务文本成功，不新增P-heading。两处初始猜测ModelStepExecutor.ts/TurnRunner.ts及modules/model路径不存在，不算覆盖；按真实导入定位到上述符号。首次输出完整原终帧带instructions/tools被工具截断，但尾部结算/run/冷读与exit0可见；随后仅精简打印终帧字段并node --check，不为打印改动重复provider运行。28项open，M12/M13/X04/X05/X12整体未完成/未通过/未验收；自然incomplete、官方provider、ACP与部署门禁不升级。仅C探针及审计文档修改，未改生产/测试/build/dist或构建、部署、commit、push。

最终检查：probe node --check exit0；六文档52本地链接存在/无行尾空格/P-heading28，HEAD未变。session21320/冷reader已terminal，父进程finally完成后exit0；自有probe及PID3574子进程清点active=[]、临时目录tempLeftovers=[]。没有活跃等待句柄；本轮公开Gateway/实际stdio结算/独立冷汇总联验为progress，goal保持active，exit0不代表失败门禁已关闭。

## 2026-10-18 Responses incomplete 受控分支的 Router 结算与持久统计

上一轮直接ModelRuntime分支对照为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，只扩展既有real-router-settlement-receipt-probe.mjs，新增--responses-incomplete-control，要求已有responses-protocol/include-usage/stats-write-control/settlement-restart组合。ModelRuntime真实fetch wrapper完整读取上游报文，只改唯一completed终帧的JSON type及可选SSE event名称，要求原status incomplete/usage正值；还原type后全部JSON帧deepEqual。没有删除usage、改写token数或从raw合成费用账。该缓冲/改写是受控条件，非自然上游incomplete事件、网络时序或官方provider证据。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --responses-protocol --include-usage --stats-write-control --settlement-restart --responses-incomplete-control
```

session65822/PID1973 exit0。生产ModelRuntime/Router/ModelInvokerPort/JsonlInvocationLogSink/原生stats，Qwen兼容/v1/responses单次HTTP200、retry/fallback/zeroUsageRetry关闭。上游39帧，终帧response.id resp_a11f95a2ec04d263/sequence_number38/type response.completed，内部incomplete/max_output_tokens，usage21/32/cache0/53；上游10275bytes、交付10273bytes。受控终帧type为response.incomplete，其余JSON相同；标准usage=[]，唯一message_end length，无错误。返回文本仍为截断分析，不是完成指定短语。

生产Router结算invocation c-router-settlement:model:1，唯一attempt ef92d9a1-f6d1-4d89-8afb-75495bbb20e4/status completed，usage10/28/38、usageSource estimated、knownCostUsd/costUsd .000047/costSource built_in_estimate；重复settle相同。原生stats.jsonl含同invocation/attempt/status/usageSource/usage/costSource，live global/session/model均38tokens及同估算费用。原Router flush/shutdown后，独立生产TokenStatsCollector冷读完整global/session/model与live deepEqual，唯一结构化record仍estimated/38，同attempt；child exit0。统计持久化确实保留了估算及来源，不能称所有账为空、误标provider或统计无法冷读；但raw内53的provider usage没有进入标准事件及本次结算。

第二独立进程创建新生产Router并启用同stats，冷snapshot/session/model仍estimated/38及同attempt。旧serialized prepared与fresh prepare同request两种settle查询均Model invocation must be closed before settlement.，fetch/stage/append0；查询前后stats.jsonl及raw receipt全文不变，比较发生在新Router finally shutdown前。child exit0；这是正常关闭/冷新实例，不是crash恢复、已实现restore API或跨后端验收。

唯一生产receipt requestLogId7ad2a908-9b87-4a88-b1ce-ec3fcdaaffd5/logical同invocation/attempt1/success/responseComplete=true，stage1/append1。requestBody逐字等实际请求，responseBody逐字等受控交付文本，明确不等于原始上游全文；完整raw usage53冷读仍在，顶层accountingKeys=[]。独立新Router读同receipt身份，不能凭raw顶层无字段否认上述结构化stats。费用为本地价格估算，不是实付/扣费事实。

源码责任核对：openai-responses/stream.ts102-118对incomplete不输出标准usage（前轮已复读）；本轮RouterRuntime.ts760-805仅从outcome.usage或标准usage事件取reported值，否则tokenMeter估算并正确标estimated，再同时交usageObserver及onAttemptAccounting；routerModelInvokerAdapter.ts1-95保存该attempt供settle；TokenStatsCollector.ts115-157按收到的usage生成成本/聚合，构造时可重建JSONL。曾尝试读取stats/UsageObserver.ts但路径不存在，不列覆盖，也没有据此推出额外行为。当前反例到达M13.b.1/X05的结算与持久统计边界；没有运行Gateway/turn/session replay、SDK、ACP，也未观察自然incomplete，不能外推这些边界已动态失败或已验收。沿用现有用量保留门禁，不新增/关闭P-heading，28项open、整体未完成/未通过/未验收，goal active；未刷新部署环境，仅C probe与六文档修改，未修改生产/测试/build/dist或构建、部署、commit、push。

最终校验：probe node --check exit0，六文档52本地链接存在、无行尾空格、P-heading28；HEAD未变。session65822及两个reader已terminal，父进程finally等待SSH关闭并移除临时目录后exit0；自有probe/子SSH清点active=[]、tempLeftovers=[]，无活跃等待句柄。本轮从adapter分支推进到结算/原生stats/冷读的直接联验为progress，exit0不是门禁通过。

## 2026-10-18 Responses incomplete 事件的受控用量分支对照

上一轮主表同步为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅给既有real-provider-accounting-restart-probe.mjs增加--responses-incomplete-control，必须同时responses-protocol/responses-stream。真实Qwen响应完整到wrapper后，只把唯一completed终帧的JSON type及若存在的SSE event名称改成incomplete；必须先确认原response.status=incomplete且usage为正。原帧与交付帧逐项deepEqual（还原终帧type后），没有移除usage或新增生成结果。完整缓冲/重新序列化是显式受控注入，非自然上游事件、逐帧时序或网络故障验证。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-accounting-restart-probe.mjs --responses-protocol --responses-stream --responses-incomplete-control
```

session32070 exit0，表示观察断言完成。唯一真实/v1/responses HTTP200，40帧，原response.id resp_ae8b3a8a65711e31，终帧sequence_number39/type response.completed/内部status incomplete/max_output_tokens，usage20/32/cache0/52。原始10484bytes，交付10482bytes；同一真实原帧用生产createOpenAIResponsesStreamState/normalizeOpenAIResponsesStreamEvent离线归一化得到一个usage52和message_end stop，没有为对照额外发送模型请求。受控终帧改为response.incomplete后，生产ModelRuntime.stream输出request_started/message_start/text_delta/message_end length、usageEvents=[]、无callError。raw message_end仍含完整response.usage52，不是上游没给usage、wrapper删了usage或模型取消。

模型子进程exit0后，父进程独立读取生产JsonlInvocationLogSink文件：requestLogId6ea5835d-0d04-4b9f-97e5-95f7c8493359/requestId2ee57438-7d67-4247-94e3-a67fd0e2f972/logical c-accounting-run:model:1/attempt1，唯一success/responseComplete=true/HTTP200收据。requestBody逐字等实际请求，responseBody逐字等受控交付文本，明确不等于原始上游文本；顶层无usage/cost/settlement字段，原始usage仍可从收据报文读取。本格未装配Router/TokenStatsCollector/ModelInvoker settlement、Gateway、SDK或ACP，不能据usageEvents=[]推实测费用账或turn/session已经丢52，也不否认已有原生stats结构化持久投影。

复读openai-responses/stream.ts102-118：completed分支normalizeOpenAIUsage并输出usage，incomplete分支仅输出length；streamModel.ts300-340把message_end视为completion sentinel，正常结束后写success/responseComplete=true。该收据只表示运输审计完整，不是生成完成或指定短语成功。此处将原“仅静态未测”推进为“受控输入动态复现”，自然response.incomplete、官方provider/SDK及所有incomplete reason仍未验证。作为现有M12.a.2/M13.b.1/X05用量边界补证，暂不新增或关闭P-heading，28项仍open；ACP/部署及相邻M11/M17门禁不升级。仅C探针和审计文档修改，未修改生产/测试/build/dist，未构建、部署、commit或push。

最终校验：probe node --check exit0，六文档52本地链接存在/无行尾空格/P-heading28，HEAD未变。session32070及模型child已terminal；finally已结束，精确清点本probe及51455隧道active=[]、同前缀临时目录tempLeftovers=[]。探针输出sshCleanup字段在finally之前，不能单凭该字段判断清理；以上清点发生在父进程exit0之后。首次文档补丁因issues标题上下文不匹配整体失败、无文件变更，读取正确标题后成功。没有活跃等待句柄；本轮动态受控分支证据为progress，goal继续active、整体未完成/未通过/未验收。

## 2026-10-18 Responses 既有证据与主门禁表同步

本轮仅核对既有记录并更新[完成性主表](completion-audit.md)及[当前目标门禁矩阵](coverage.md)，没有新增provider请求、探针执行或部署检查。依据下列既有章节：受控终帧截断与内部续接（86177）、原生统计冷重建与旧结算查询（40073）、权限取消与实际stdio持久结果（14296）、工具流与最终快照身份联验（13628）、Gateway正常权限与冷汇总（82833/97020）、流式与非流式终态（56477/88249）。

同步M12.a.2/b.2、M13.b.1/b.2/c.1/c.2及X04/X05/X12：保留正常权限/统计冷读/续接请求内容的局部正向，同时保留终态映射、首未知发送未列attempt、旧settle不可冷查询、取消空聚合与双持久工具结果反例。原生stats结构化持久投影已明确列入主表；raw顶层缺字段不再充当所有存储无账的依据。首83tokens只wrapper可见，区别于已有已交付两笔usage而账只记后笔的场景；Responses兼容服务结果不能替代官方provider/SDK。部署行改标最后已记录检查，不冒充本轮刷新。

HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；仅修改C目录三份审计Markdown，保留历史记录与其他改动。28项问题全部open，整体未完成、未通过、未验收，goal保持active；本轮文档同步不关闭任何门禁。

本轮文档检查exit0：六份Markdown无行尾空格、52个本地文件链接均存在、issues.md的P-heading仍28；HEAD复核未变。文档修改未运行代码测试或build，没有启动新的provider/SSH/子进程等待会话。

## 2026-10-18 Responses 受控终帧截断与内部续接

上一轮真实Responses统计/冷结算查询为progress，本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。仅扩展C既有real-router-internal-retry-settlement-probe.mjs，新增独立--responses-continuation，禁止与nonstream/reported-usage/persisted-stats混用。读取continuationRequest.ts1-53：追加partial assistant及固定user续写指令，清cacheBreakpoints/cachePlan；本格实际核对input消息，未动态核对cache marker。原生产代码/测试未改。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs --responses-continuation
```

最终session86177/PID96886 exit0。生产ModelRuntime/Router/ModelInvoker、原生raw sink，经SSH jinan40到127.0.0.1:8000，协议openai-responses，max_output_tokens64/retry stream1、Router fallback/transient/zero retry关闭、stats disabled。wrapper先完整读取每次真实响应：首响应移除response.completed/incomplete/failed整帧，保留其余真实帧并重新SSE序列化交付；第二响应原文交付。Responses usage位于终帧，首usage随整帧移除，不移植usage制造“真实已报告用量”场景。完整缓冲/变换是受控注入，非自然网络故障、逐帧时序或背压验证。

两次真实/v1/responses HTTP200。首原始response.id resp_b63726f8af32b137，终帧type=response.completed但内部status=incomplete/max_output_tokens、raw usage19/64/cache0/83，仅wrapper看到；终帧未交付生产runtime。首真实文本为Thinking Process及约束分析，未完成指定短语。运行时未见完成标记而触发continuation；第二实际input保留原user，追加assistant角色首partial原文及user角色LITELLM_CONTINUATION_INSTRUCTION，max_output_tokens64/store=false不变，无previous_response_id。消息content均按当前生产adapter转为input_text，当前兼容服务接受不证明官方服务也接受此表示。

第二原始response.id resp_89571aa870c48bc7，同completed事件名/内部incomplete，usage151/64/cache0/215。runtime唯一usage同215、唯一message_end finishReason stop；模型仍返回截断分析，没有完成精确短语，故HTTP200/收据success/Router completed均不是任务成功。第二内部状态与canonical终态差异沿用已记录兼容映射待决，不新增问题。

两raw receipt：首ec32cffb-8d23-44bb-bbe2-06e62d4caf50/requestIdf94c6cbf-f666-49c5-9de6-6d92fea1a0dc/attempt1/outcome incomplete/responseComplete=false/15696bytes；次a19bdea8-0690-4af5-8e3e-f012abd81f24/requestId75cfcbf7-f5cd-48e4-b94a-9eb557ec0569/attempt2/outcome success/responseComplete=true/17154bytes。logical均c-router-retry:model:1，requestBody逐字等实际body序列化，responseBody逐字等各自交付给runtime的文本；首receipt不是完整原始上游响应。两顶层无usage/nativeCost/costUsd。结算只有attempt ba36da89-e21b-4788-8d5f-4cb73696960c/status completed/usageSource provider/215tokens，knownCostUsd .0001715/built_in_estimate，重复settle相同，首发送没有未知用量attempt条目。运行时未收到首83，因此不称已报告用量丢失，也不要求凭旁录补已知账或推断美元实付。

结论：当前Responses兼容服务的受控断流可触发实际第二请求并保留partial请求内容，raw audit有逐发送身份；Router结算仍以单attempt仅表示末响应，未表示首未知发送。沿用M13.b.1/X05内部retry粒度门禁，28项open、goal active/整体未完成/未通过/未验收。无Gateway/SDK/ACP、工具权限、持久stats/冷结算、官方OpenAI/Anthropic/Google、自然故障或部署证据；只写C probe与六文档，无生产/测试/build/dist/构建部署/commit/push。

最终校验：probe node --check exit0，六文档50本地链接可达、无行尾空格、P-heading28；HEAD未变。session86177 terminal，自有probe/SSH active=[]、tempLeftovers=[]，无等待句柄。本轮新增真实协议受控续接及unknown用量边界证据为progress，exit0仅表示观察断言完成。

## 2026-10-18 Responses 原生统计冷重建与旧结算查询

上一轮Responses权限取消/stdio持久结果及冷重开为progress，本轮HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1。仅扩展C既有real-router-settlement-receipt-probe.mjs，新增受限--responses-protocol，必须同时include-usage/stats-write-control/settlement-restart，不开放其他组合。真实请求用openai-responses、无Chat Completions stream_options；旁录clone.text并行返回原Response，完成后等待capture及生产append，比对receipt与wire request/response逐字、HTTP200/协议。复用原生stats写入/冷collector对照，再启动独立新Router开启同stats查询旧invocation；未注入费用恢复或从raw补账。

复读src/agent/modules/llm/routerModelInvokerAdapter.ts1-95：attempts WeakMap按prepared/context.invocationId存内存记录，native settle从该Map读取；accountingModelInvokerPort.ts10/49-79的snapshots也是实例WeakMap，公开settle找不到snapshot抛Model invocation must be closed before settlement.。原生TokenStatsCollector的持久投影已有此前证据，本轮是该真实协议的联验，不重复宣称所有统计实现逐行覆盖。保留生产代码及测试原状。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --responses-protocol --include-usage --stats-write-control --settlement-restart
```

最终session40073/PID95423 exit0，providerFetchCalls1、stage1/append1，真实/v1/responses HTTP200。raw usage input21/output32/cacheRead0/total53，标准usage同值，原端口settlement invocation c-router-settlement:model:1/coverage attempts，唯一attempt d18e9243-7fd3-46b4-b21e-9dfd0ccd0ba2/status completed/usageSource provider；costUsd及knownCostUsd .0000585/costSource built_in_estimate，重复settle相同。raw receipt7371c2e1-deb8-4325-8170-99f73089faec/logical同invocation/attempt1/success/responseComplete=true，requestBody/responseBody逐字匹配独立fetch旁录，顶层usageKeys=[]、无usage/nativeCost/costUsd/settlementId。未断言模型输出完成指定短语，也不将completed accounting或responseComplete当任务文本成功。

开启的原生stats记录含同invocationId/attemptId/status/usageSource/usage/cost及costSource，global/session/model计数1、53tokens、估算费用.0000585。原Router flush/shutdown后，第一独立Node生产TokenStatsCollector读取同文件，冷global/session/model与原live完整deepEqual、records恰1且同attempt；child exit0，原raw receipt逐字不变。不是仅解析raw补造统计，且本格未注入文件错误，stats-write-control是正常对照。

第二独立Node创建新生产ModelRuntime/Router/ModelInvokerPort，启用同stats路径：冷snapshot totalRequests1、session requestLog同attemptId、model totalTokens53，实际输出保留同估算费用。序列化原prepared与fresh prepare同request两种输入，各以旧invocationId调用settleInvocation，均得到Model invocation must be closed before settlement.；fetchCalls0/stageCalls0/appendCalls0。rawUsage仍21/32/53，receipt身份不变，查询前后raw receipt全文和stats.jsonl全文相同；此比较发生在新Router finally shutdown之前，不外推所有shutdown写入/快照文件都无变化。第二child exit0，无重试或再执行模型。

结论：生产原生统计可以保存并冷重建该Responses已知用量与attempt身份，旧ModelInvoker结算仍依赖原实例prepared/snapshot，不能由统计已恢复推旧结算可查询或逐发送去重恢复。这里没有实现或测试现成restore API，不把缺少该能力称某个不存在API调用失败。raw receipt顶层缺字段也不能否认stats结构化记录；本地built_in_estimate不是provider美元实付。仅单调用正常关闭及冷新实例，未验证SIGKILL/磁盘故障/所有后端、Gateway/ACP权限、retry/取消、官方OpenAI/Anthropic/Google SDK/provider或部署。沿用M13.b.2/X05持久结算门禁，28项open、goal active/整体未完成/未通过/未验收；只改C probe与六文档，无生产/测试/build/dist/构建部署/commit/push。

最终校验：probe node --check exit0，六文档50本地链接存在、无行尾空格、P-heading28；HEAD未变。session40073及两个reader均terminal，自有probe/SSH清点active=[]、临时目录tempLeftovers=[]。无等待句柄；本轮真实Responses的原生统计/两独立冷读/旧结算查询联验为progress，exit0不是持久结算门禁通过。

## 2026-10-18 Responses 权限取消与实际 stdio 持久结果

上一轮工具身份逐帧/冷读联验为progress，本轮HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1。仅扩展C既有matrix：Responses允许permission-abort，取消前用reportedUsage取response.usage，responses-identity仍禁止与abort混用；其余已有取消/sidecar/冷reader断言复用。Router disabled、title null、无suggestion、retry0、合法工具输出，--sidecar-terminal显式使用生产stdio factory并被动旁录Module Protocol帧，未改变生产取消或结果。没有新增生产测试、构建或部署。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --responses-protocol --receipt-identity --include-usage --case=allow --permission-abort --sidecar-terminal
```

最终session14296/PID94399 exit0，表示反例观察断言完成。唯一真实/v1/responses HTTP200，production receipt972da43f-047d-4b8b-b403-9f74b20e4338/provider requestIde75363eb-384f-4d91-8582-ab85a5e56e37/logical c-real-permission-allow-1:model:1/attempt1/success/responseComplete=true；request结构同proxy、response逐字相等。raw终帧response.completed/status completed/response.id resp_99542fb73d2f6d1a，usage3519/77/cache0/3596，标准usage已记录于transcript seq70；top accountingKeys=[]。permission requestId3c5f8df7-6561-4744-82e6-42bd05dfa0b7，工具流call_ab9dc14b58805ebc。等待时stage/append1、工具0、pending1；调用abort而非发allow，abort返回后pending0/迟到allow delivered=false/tool execute0、新POST0。

Gateway live turn_completed和durable run均aborted_streaming/usage={}；run state aborted/revision62/lastSeq61。独立生产reader81entries、read/replay diagnostics=[]，标准usage3519/77/3596仍在，但turn_result aborted/turns0/usage={}、replayUsage={}。agent_loop_operation_terminal seq78/outcome cancelled/request-f6001f3b-3ca3-4571-84b0-14502e6725cd/stream-5h66225rn9f，ledger恢复terminal/cancelled/result usage={}。这是已知用量在终态投影遗漏，不是Responses上游无usage或模型适配器没交付用量；也不能用raw收据可读证明ModelInvoker费用账恢复（本格未查询settle）。

实际stdio旁录：cancel请求frame index156/messageId cancel-7aa94a8b-5c1f-412d-a3ea-d4d8633df9e6，ACK index158/ok=true/payload.cancelled=true；final index165为agent.execute.cancelled/outcome cancelled/sequence65，payload只有Sidecar module call aborted.错误，无AgentLoop result。ACK后context.apply_tool_results请求index159，随后两次turn.persist_message：index161/response162，commitOperationId7063181b-0732-4e97-a462-ada1dfa4657f/receiptfa8c4a02-b153-401c-b1a6-efc5a6e7a672/entrybe9d7ad7-abc7-481e-b573-9fccc9303c7f/seq76；index163/response164，commitOperationIdc7b293e0-4db6-44b9-b5dd-d4daf5c98dd5/receipt330066f6-b5b6-44b0-8f6f-6b7283d6b89d/entry4a28d808-14b7-46e3-96d0-d3ae9755ee9b/seq77。两个response ok=true/owner transcript/confirmation entries，均对应实际冷记录，不能解释为仅重复打印同一receipt。

两条tool_result同call_ab9dc14b58805ebc/isError=true，分别Tool execution cancelled.与Model error interrupted tool execution.。archive含一条tool_call、两条tool_result；独立validateToolProjection检查通过首结果前缀，完整messages抛Unpaired tool result: call_ab9dc14b58805ebc，原生replay后new ContextStore也同错误；原transcript全文不变。read/replay diagnostics=[]不等于Context配对合法，必须保留后续校验反例。

随后同实例显式下一turn：state completed/finishReason model_error，error agent_invalid_state/Sidecar terminal payload does not contain an AgentLoop result. Unpaired tool result: call_ab9dc14b58805ebc；无新permission、工具0、新POST0、新receipt无，总receipt1。正常关闭原Gateway后独立replacement Gateway读同session，再显式新run同样agent_invalid_state/model_error/usage={}，old run仍aborted/usage={}、pending0/tool0/providerPosts0，replacement exit0。此为实际正常关闭后的跨进程冷重开失败，不是SIGKILL/断电、未知原效果重试或远端取消证明。

结论：Responses当前真实Qwen兼容服务同样可达既有权限取消重复结果/下一turn失败及已报告用量丢聚合反例；与此前正常allow/deny正向并存。实际cancel ACK、工具未执行、pending失效不能关闭M13/X05/X12取消持久门禁。沿用既有取消用量P1及权限取消/B/M17相邻责任，不新增/关闭P-heading，28项open、goal active/整体未完成/未通过/未验收；没有官方OpenAI/Anthropic/Google SDK/provider、ACP标准client或部署新证据。仅C probe与六文档修改，未操作生产/测试/build/dist/构建部署/commit/push。

最终校验：probe node --check exit0；六文档50本地链接可达、无行尾空格、P-heading28，HEAD未变；tempLeftovers=[]、active=[]，session14296已terminal，无等待句柄。本轮新增实际Responses取消/stdio双commit/独立冷重开证据为progress，exit0不代表反例已修复或验收。

## 2026-10-18 Responses 工具流与最终快照身份联验

本节是前轮Gateway Responses正常权限的后续定点联验。HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1，上一轮新增allow/deny及冷汇总证据为progress。仅在C既有real-gateway-permission-matrix-probe.mjs追加--responses-identity（要求responses-protocol）；生产normalizer/parser/Gateway等未改。记录首真实响应工具帧type/sequence/itemId/callId/arguments，读取实际completed.response.output，再调用生产parseOpenAIResponsesResponse离线解析同快照。核对裁决前listPermissions的requestId/toolCallId、Gateway工具start/finish、第二请求的function_call/output和独立冷transcript的一调用一结果；此离线parse没有额外provider请求或工具执行。

复读src/model/providers/openai-responses/stream.ts34-145：流工具由output_item.added建状态，arguments.done或item.done完成并去重；response.completed只归一化usage、完成尚未结束的state工具，不用response.output快照重新建工具。stream.ts140-238已有itemId key与初始call_id行为；response.ts的非流式工具转换使用快照call_id。Gateway protocol types.ts628的permission_request未含toolCallId，1020-1048的listPermissions权威pending记录有该字段。本轮两条误读路径GatewayPermissionCoordinator.ts/GatewayLivePermissionBus.ts不存在，没有读取，不列源码覆盖。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --responses-protocol --responses-identity --receipt-identity --include-usage --case=deny
```

首session92359/PID92841 exit1：真实工具流item83e9c50a7c89a151/call_aebd3061548a40c5，item added seq62、arguments done71、item done72一致；completed快照另为fc_b5d48602b261b5c8/chatcmpl-tool-92848b0bf1bbf92e，离线parser取后者。Gateway工具start/finish及续接均采用流ID，原始响应逐字等proxy。probe误断言permission.payload.toolCallId（实际payload仅value业务输入），得到undefined而退出，尚未完成冷reader，不能计完整联验通过或产品失败。finally走正常清理。修正为裁决前listPermissions中同requestId的toolCallId，而非修改公开事件或业务输入；首次apply_patch上下文不匹配失败、无文件变更，随后补丁成功。

最终session13628/PID93214 exit0。首真实SSE response.output_item.added seq59：itemId b7c4c6625fe0fac0、call_id call_98ace3480f1498ab/name audit_tool；arguments delta seq60..138均同itemId，arguments.done139与output_item.done140同itemId，后者仍同call_id。完整arguments为value字符串，包含本次临时cwd；completed快照的function_call却为id fc_a4d72747ace0ec59/call_id chatcmpl-tool-88f4f72a52ba4ea6，name与arguments内容一致。生产非流式parser离线解析这一真实快照得到chatcmpl-tool-88f4f72a52ba4ea6，snapshotMatchesStream=false。未把快照type/ID改写、未再向provider发送快照、不从差异推断重复工具已发生。

权限requestId ca6f878a-f155-409d-8daa-363cea587e00；裁决前listPermissions唯一pending的toolCallId=call_98ace3480f1498ab，payload内部保留同ID和工具输入。公开permission_request只携带同requestId/toolName/业务payload；工具start/finish各一次、均流ID，finish ok=false。第二真实请求中的function_call与function_call_output也均流ID，输出为permission_required拒绝文本，工具execute0。独立生产冷reader299entries：tool_call seq147/id为流ID，tool_result seq153/toolCallId同流ID/isError=true，各恰一条，transcript全文前后不变，read/replay diagnostics=[]。该身份链是动态正向，不只依据同名工具推关联。

真实两POST HTTP200，首receipt cbf5c70e-c3b5-4b35-83d4-28cc2cbd0ad5/provider requestId5ec33ef6-f689-4e21-99b0-c252ba5e203a/logical c-real-permission-deny-2:model:1，3522/152/3674；次216a3772-3a13-4a22-a813-fab2ca441724/provider requestId2e747566-920a-427b-bc9a-67cfadc6b6b0/logical model:2，3775/135/3910；attempt均1、cache0。两receipt success/responseComplete=true、request结构等proxy/response逐字相等、顶层accountingKeys=[]。两个真实completed终帧内部status均completed，response.id分别resp_9e0a26d9a538713a/resp_a26366bd84a82734。live/durable run/replay均7297/287/7584，run completed/revision203/lastSeq202；标准usage seq145/293分别对应两笔。Router disabled，没有ModelInvoker费用账查询或provider实付证明。

结论：当前真实Qwen Responses兼容服务在流工具帧与completed快照中提供不同工具身份，生产stream及非流式快照parser各按输入保留对应ID。运行中的权限/工具/续接/持久transcript没有发生此ID切换；所以不直接归因adapter自行重命名或宣称恢复重执行，需owner明确服务端固定身份与恢复映射政策。未测试快照恢复、同效果重发、官方OpenAI服务/SDK或所有provider；ACP标准client/permission/update、M13持久结算、M11/M17和部署门禁不升级。沿用现有X04/X12/ACP身份核对要求，不新增/关闭P-heading，28项open，goal active/整体未完成/未通过/未验收。仅C probe及六文档修改，无生产/测试/build/dist/构建部署/commit/push。

本格最终校验：probe node --check exit0，六文档50本地链接存在、无行尾空格、P-heading28；HEAD未变。两session均terminal，自有probe/SSH清点active=[]、同前缀tempLeftovers=[]。无等待句柄；本轮补真实逐帧身份及权威pending/冷transcript证据，为progress，未重复无变化ACP或部署负向探针。

当前证据更正（优先于下方历史 checkpoint）：旧 permission/reconnect probes 的 audit_tool 返回 `{type:"text",text:...}`，缺 `PilotDeckToolExecutionOutput.content`。合法工具输出下真实 allow/deny/timeout 全部完成；legacy-invalid 对照复现旧 undefined.map。历史 allow failure 不能再归为合法 Gateway 链故障，旧 reconnect 的未填充 modelRequests 数组也不能证明没有第二请求。详见本文末尾更正，保留旧输出作为审计历史。

## 基线与开始读取

本轮开始 HEAD：44440c9fd23eacc73d0826e662f746bd28da5aa1。pwd 已确认指定 worktree。`git status --short` 显示大量既有未提交内容，涉及 agent/loop、modules、runtime、scope/session/turn、gateway、sandbox、session persistence/transcript、storage、tool，以及对应测试；协议文档三份已有修改。

模型范围开始时已有修改：accountingModelInvokerPort.ts、hostModelInvokerPort.ts、sidecarDefaultModuleDispatcher.ts、invocationStorage.ts；已有未跟踪测试 B-model-contract、C-port-contract、C-review-boundaries 等。它们不是本组本轮修改。

已读适用 AGENTS：worktree 根 AGENTS.md、/Users/a1/.codex/AGENTS.md，以及用户直接给出的 Global Execution Discipline。

## 命令与限制

- `git rev-parse HEAD`：成功，值如上。
- `git status --short`：成功；后续须重新记录变化。本组未 reset/clean/commit/deploy。
- `rg` / `wc` / `nl -ba` / `sed`：用于定位和实际阅读；截断输出不算已完整阅读，后续分段补读。
- 本轮验证如下；不继承历史 728 tests 或历史 stdio/TCP 结果。
- 无本轮真实外部 provider、nsjail、跨重启恢复证据。下述保存脚本已运行真实 stdio/TCP 独立子进程，provider 使用进程内 fake HTTP。
- 仅用 memory 定位 owner 和历史证据限制，全部代码结论以当前文件核对为准。

审核文档创建前已告知用户；本组写入限定本目录。初始证据集为四份 Markdown 和一个 `model-boundary-probes.mjs` 复现脚本；后续追加 `m11-opaque-probe.mjs`、`m11-source-provenance-matrix.mjs` 与 `acp-wiring-probe.mjs`，当前目录清单以 README 链接为准。

## 本轮聚焦测试

```sh
node --import tsx --test tests/agent/modules/invocation-accounting.spec.ts tests/router/invocation-accounting.spec.ts tests/model/streaming/invocationStageBarrier.spec.ts
```

exit=0；30 tests、1 suite、0 fail/cancel/skip，约 1564ms。直接执行 source TS，未 build 或写共享 dist。使用确定性 stub/fake HTTP/SDK，Jsonl sink 测试使用临时目录；不是真实 provider、stdio/TCP 或跨重启验收。

```sh
node --import tsx --test tests/model/providers/model-invocation-provider-registry.spec.ts tests/model/streaming/streamModelRetry.spec.ts tests/context/token-accounting-runtime.spec.ts tests/agent/modules/D-dispatcher-drain.spec.ts
```

exit=0；31 tests、0 fail/cancel/skip，1412.464ms。source TS、stub，不写共享 dist。registry 测试显式等待 retired，未覆盖整体 dispose 与历史 generation 交错；D-dispatcher-drain 验证 dispatcher cleanup yields 排空，不代表 Google SDK owner 或失败 close receipt 通过。

### raw registry 与生产 bundle disposal 交错

```sh
env -u NODE_OPTIONS node --import tsx --test tests/model/providers/model-invocation-provider-registry.spec.ts tests/cli/project-model-runtime-bundle.spec.ts tests/cli/model-provider-runtime-lifecycle.spec.ts
```

exit=0；26 tests/pass、0 fail/cancel/skip。该批次覆盖 raw registry replacement/unregister/dispose、ProjectModelRuntimeBundle owner、ProjectRuntimeRegistry reload/session lease 与失败清理；它不单独证明历史 retired generation 已纳入 raw `dispose()`。

生产形状的 source-TS interleaving probe 通过 `createLocalGateway -> ProjectRuntimeRegistry.resolve -> ProjectRuntimeResourcesBundle -> ProjectModelRuntimeBundle` 取得已发布 generation 的 `modelProviders`，启动 old stream 后直接 `modelProviders.dispose()`：

```json
{"started":{"disposed":0,"events":["old"]},"dispose":{"result":"pending-50ms","disposed":0},"after":{"disposed":1,"events":["old","end"]}}
```

这证明 bundle owner 对当前 generation 的 accepted stream 会等待 lease drain，并在 stream 结束后 dispose provider。另一条同样的生产形状 probe 在 old stream 活跃时先 `modelProviders.replace(new)`，再调用 `resourcesBundle.dispose()`，输出：

```json
{"result":"resolved","oldDisposed":0,"newDisposed":1,"retiredResolved":false}
{"afterDrain":{"oldDisposed":1,"newDisposed":1}}
```

因此 `ProjectModelRuntimeBundle` 的 dispose 只收集 registry 当前 entries；replace 移出的 old retired promise 仍不在 bundle dispose 的等待集合内。`ProjectRuntimeRegistry.invalidate()` 的整代路径另由 `runtimeDisposals` 等待整个旧 resources bundle，26/26 中的 reload/session lease 用例通过；该较高层路径不关闭 raw registry 直接 replace/dispose 的缺口。probe 使用 fake provider，不代表真实外部 provider、网络断连或部署验收。

```sh
node --import tsx --test --test-name-pattern='TCP sidecar passes the complete invocation bill' tests/agent/modules/tcp-sidecar-transport.spec.ts
```

exit=0；1 test passed，1313.092916ms。实际本地 TCP socket，server 在父进程，fake model 显式提供两个 attempt/0.5；hook 收到 0.5 并阻止 tool。该测试证明传输可携带完整账，不证明真实 Router 会生成完整账，也不是独立 TCP 子进程或真实 provider 验收。

```sh
node --import tsx --test tests/agent/modules/B-model-contract.spec.ts tests/router/router-request-materializer.spec.ts tests/agent/loop/provider-retry-prompt-snapshot.spec.ts tests/agent/loop/post-model-invocation.spec.ts tests/agent/runtime/trace-store.spec.ts
```

2026-10-17 exit=0；25 tests/pass、0 fail/cancel/skip，1982.322167ms。覆盖本地/host-module consumer 正常与早关、settlement clone/去重/错误优先、请求快照与物化、PostModelInvocation 阻断及取消、临时 JSONL 查询。trace-store 用例手工产生 canonical/provider facts，不等同真实生产写入链；下述 trace-roundtrip 另验证实际 Session/Loop。

```sh
node --import tsx --test tests/context/token-budget-manager.spec.ts
```

exit=0；3 tests/pass、0 fail/cancel/skip，1186.665292ms。容量 ratio、输出预留和 thinking 本地估算。连同此前三批 30+31+1，本轮累计 90 个测试通过；复现脚本的断言不混入 TAP 测试数。没有运行无关全套。

```sh
node --import tsx --test tests/router/router-request-materializer.spec.ts tests/model/providers/model-invocation-provider-registry.spec.ts tests/model/streaming/streamModelRetry.spec.ts tests/context/token-accounting-runtime.spec.ts
```

2026-10-17 续接复跑 exit=0；31 tests/pass、0 fail/cancel/skip，1314.236709ms。覆盖 request materializer owner disposal、provider generation replacement、stream retry/continuation/Google watchdog，以及 token count/calibration；source TS 与 deterministic stubs，未构建或写 shared dist。该批次与前述 31-test 批次存在重叠，不将 90 的历史累计数重复相加。

```sh
node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs post-turn-model-accounting
```

2026-10-17 续接复跑 exit=0；两个独立 post-turn provider calls 均返回有效候选。输出中 `session_title_generation` 与 `prompt_suggestion_generation` 都是 `signal=true`、`hasInvocation=false`，并明确 `settled=0, staged=0, appended=0`。该 probe 使用 source TS 的 deterministic ModelRuntime-like stub，不声称真实 provider 或 production storage 已验收。

```sh
node --import tsx --test tests/session/title-generator.spec.ts tests/session/turn-metadata-tail.spec.ts
```

2026-10-17 续接 exit=0；26 tests/pass、0 fail/cancel/skip，1740.525792ms。覆盖 title/suggestion parsing、timeout/failure downgrade、metadata tail、close/dispose 与 late-result guards；这些测试使用 deterministic providers and in-process writers，不覆盖 M12 invocation audit/accounting。

```sh
node --import tsx --test tests/router/router-usage-observer.spec.ts tests/router/model-usage.spec.ts tests/router/router-token-meter.spec.ts tests/router/tokenSaver.spec.ts
```

2026-10-17 续接 exit=0；15 tests/pass、0 fail/cancel/skip，6145.618459ms。覆盖 usage observer/stats rebuild、token meter fallback、token-saver timeout/retry/error and provider-specific request options；judge accounting probe remains the separate missing-sink evidence.

```sh
node --import tsx --test tests/cli/model-provider-runtime-lifecycle.spec.ts tests/cli/project-router-runtime-bundle.spec.ts
```

2026-10-17 续接 exit=0；21 tests/pass、0 fail/cancel/skip，2842.173125ms。覆盖 project model/provider/router generation staging, reload, cleanup and shared session-state ownership; one fixture intentionally logs an execution-world cleanup error while asserting cleanup aggregation, and does not establish external-provider or cross-restart acceptance.

```sh
node --import tsx --test tests/model/normalizeUsage.spec.ts tests/model/streaming/nonStreaming.spec.ts tests/model/streaming/openaiReasoningContent.spec.ts tests/model/streaming/timeline.spec.ts tests/model/streaming/block-identity.spec.ts tests/model/streaming/continuation-cache.spec.ts
```

2026-10-17 续接 exit=0；47 tests/pass、0 fail/cancel/skip，1228.353334ms。覆盖四协议 response/stream normalization、usage/cache/thinking、invalid completion gates、audit finalization、continuation and block identity；deterministic source-TS fixtures only，no external provider acceptance.

```sh
node --import tsx --test tests/model/request/*.spec.ts tests/model/ollamaConfig.spec.ts tests/router/router-request-materializer.spec.ts tests/router/cache-plan-routing.spec.ts tests/tool/tool-result-workspace-path.spec.ts
```

2026-10-17 续接 exit=0；51 tests/pass、0 fail/cancel/skip，3425.541791ms。覆盖四协议 request builders、validation、thinking/speed/cache/tool schema、router materializer owner disposal、cache-plan route changes、Ollama defaults，以及 workspace tool-result/media-reference 持久化与恢复；source TS 与临时目录 deterministic fixtures，未进行真实附件上传或外部 provider 验收。

```sh
node --import tsx --test tests/context/autoCompaction.spec.ts tests/context/compaction-engine.spec.ts tests/agent/session/manual-compaction-controller.spec.ts
```

2026-10-17 续接 exit=0；51 tests/pass、0 fail/cancel/skip，5012.972042ms。覆盖 full/auto/emergency/manual compaction、summary failure/cancellation、checkpoint replacement/recovery、protected tool cycles、budget/snip branches；compaction summary tests use deterministic model ports and do not establish M12 invocation audit/accounting. Native session composition still routes summary through the same raw auxiliary path recorded in `issues.md`.

```sh
node --import tsx --test tests/model/session-model-selection-port.spec.ts tests/model/session-model-selection-policy.spec.ts tests/gateway/dialog-model-selection.spec.ts
```

2026-10-17 续接 exit=0；21 tests/pass、0 fail/cancel/skip，36334.372083ms。覆盖 session model preference transcript truth、storage-provider selection、restart/restore, explicit/Auto selection, thinking/speed validation and live config refresh. Deterministic local gateway/storage fixtures; no new M12/M13/X04/X05/X12 defect isolated, and external provider/cross-restart production acceptance remains unverified.

## 保存的跨边界复现脚本

```sh
node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs
```

首个成功完整运行 exit=0（session 37779）；本检查点全量复跑 exit=0（session 36325）。读取 source TS，不 build 或写共享 dist；stdio 与 TCP 各启动独立 sidecar 子进程。脚本 finally 关闭/等待子进程，所有执行会话均已结束。输出：

```json
{"probe":"prepared-generation","used":["new"]}
{"probe":"close-failure","mode":"throw","closes":1,"outcome":"resolved"}
{"probe":"close-failure","mode":"ok-false","closes":1,"outcome":"resolved"}
{"probe":"terminal-reentry","done":{"events":[],"done":true},"replay":{"events":[{"type":"text_delta","text":"x"}],"done":false},"sends":2,"closes":1}
{"probe":"judge-accounting","sends":2,"staged":1,"appended":1,"attempts":1,"knownCostUsd":0.3}
{"probe":"child-retry-accounting","transport":"stdio","sends":2,"staged":2,"appended":2,"hookCalls":1,"attempts":1,"knownCostUsd":0.3,"responseUsage":{"inputTokens":30,"outputTokens":3,"totalTokens":33,"nativeCost":0.5},"result":"success"}
{"probe":"child-retry-accounting","transport":"tcp","sends":2,"staged":2,"appended":2,"hookCalls":1,"attempts":1,"knownCostUsd":0.3,"responseUsage":{"inputTokens":30,"outputTokens":3,"totalTokens":33,"nativeCost":0.5},"result":"success"}
```

全量复跑还包含 `auxiliary-accounting`、`retry-calibration`，其断言输出见下文；日志中的 router decision/SQLite ExperimentalWarning 为 fixture/runtime 输出，不改变 probe exit=0。

两种子进程中 Loop 组装 response usage 累加为 0.5，权威 InvocationAccounting 仍只有一次 attempt/0.3。不得把端口最后一条 usage=0.3 泛化为 Loop 最终响应也为 0.3；也不得以响应投影碰巧得到总额代替逐 attempt 权威账。累计/增量 usage 语义另须明确。

前两次完整脚本因 fake OpenAI SSE 成功分支缺少 finish_reason=stop 而 exit=1，Loop 判定 response incomplete；这是复现 fixture 错误，未登记产品缺陷。仅在本目录脚本补全终态后得到上述成功运行，生产源码未改。

2026-10-17 增加按名称选择 probe（不传参数执行全部）。脚本完整复跑 session 14023 exit=0，再次得到以上 generation/close/terminal/judge/stdio/TCP 结果，并得到以下三行：

```json
{"probe":"request-projection","sends":2,"exactAuditBodies":true,"sourceIsolated":true,"separateRequestIds":2,"logicalCallIds":["i","i"],"completed":2,"contextUnchanged":true,"sharedSinkSources":["context.initialized","provider.attempt.started"]}
{"probe":"judge-cancellation","turnAborted":true,"providerSignalAborted":false,"preparation":"resolved"}
{"probe":"expired-deadline","operationDeadline":"2000-01-01T00:00:00.000Z","sends":1,"stream":"resolved"}
```

- request-projection 使用真实 ContextStore/Router/ModelRuntime；第一次 fake HTTP 503，第二次正常。source 后续修改不污染 prepared；两次实际 fetch body 分别等于同步 stage.requestBody；两个 requestId/requestLogId 独立、logicalCallId 相同、Context revision/content 不变；Context 与 provider attempt 共用一个 observation sink。不是完整 M11 opaque 变换来源验收。
- judge-cancellation 仅运行 prepare：等待 judge fetch 开始，取消 turn，再检查 provider signal 并释放响应 gate。providerSignalAborted=false 且 prepare resolved；没有运行主 stream。不依赖任意 sleep 未完成来推断取消失败。
- expired-deadline 使用早已过期的 ModelExecutionContext.operationDeadline，无 abortSignal；真实 adapter/Router/streamModel 仍发一次请求。此证据限独立 Port 的期限语义，不推断所有外围宿主无超时策略。

### 实际写入与独立 CLI 查询

```sh
node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs trace-roundtrip
```

真实 createAgentSession/Loop + Router/ModelRuntime、fake HTTP，生产 JsonlInvocationLogSink/JsonlRuntimeTraceSink 写入新建临时目录，dispose/flush 后由三个独立 Node 子进程调用 source runTraceCli；按真实产生的 turn/model-call/message 身份查询。结果：

```json
{"probe":"trace-roundtrip","sends":1,"queries":[{"filter":"--turn","completeness":"complete","reconstructable":true,"reasons":[],"providerLogs":1},{"filter":"--model-call","completeness":"complete","reconstructable":true,"reasons":[],"providerLogs":1},{"filter":"--message","completeness":"complete","reconstructable":true,"reasons":[],"providerLogs":1}]}
```

初次 session 80677 exit=0；增加完整性断言后单独重跑 session 9791 exit=0，输出如上。完整脚本 session 14023 在加入 trace-roundtrip 之前运行；没有把单独重跑记成之后的全脚本复跑。CLI 子进程 exit listener 在 spawn 后立即登记，await 全部退出；finally 删除此次临时目录，不写共享 dist。证明同次运行的实际写入/读取链，不是执行进程重启或持久恢复，也不证明所有 opaque 来源映射。源码 CLI entry 是 runTraceCli，未 build 的可发布二进制未验。

### 辅助调用与 calibration 复现

```sh
node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs auxiliary-accounting retry-calibration
```

exit=0；两个 probe 均带断言通过。输出：

```json
{"probe":"auxiliary-accounting","transport":"stdio","sends":3,"models":["m","judge","m"],"toolCalls":1,"staged":2,"appended":2,"settlements":2,"knownCostUsd":0.7,"providerReportedCostUsd":0.9,"result":"success"}
{"probe":"retry-calibration","sends":2,"baseline":{"provider":"p","model":"m","actualInputTokens":30,"estimatedInputTokens":20},"finalAttemptInputTokens":20}
```

辅助 probe 使用真实 Session/Loop、stdio sidecar 与 fake HTTP；`judge` 是 web_fetch 的 secondary model。主模型两次审计/结算不包含辅助请求，因此输出只证明当前接线漏记，不证明任何目标归属策略。calibration probe 使用真实 AgentLoop/Router/ModelRuntime，证明 assembled usage 已被写入基线；它不裁决应采用最终 attempt 还是 logical-call 累计语义。

### M17 unknown 边界测试

```sh
node --import tsx --test tests/agent/modules/sidecar.spec.ts tests/agent/modules/D-sidecar-unknown-failures.spec.ts tests/agent/modules/sidecar-client.spec.ts
```

exit=1；85 tests，76 pass，9 fail，0 cancelled/skipped。D-sidecar-unknown-failures 的 8 个 failure mode 均因期望 `AGENT_LOOP_RESULT_UNKNOWN` 的 rejection 未出现而失败；sidecar-client 的 1 个失败为测试直接导入未生成的 `dist/ui/server/routes/messages.js`，属于环境/构建前置缺口。其余 76 个 sidecar/identity/reconnect/deadline/replay 测试通过。8 个 D 失败共同定位到普通 Error 在 TurnRunner 被归一化，已登记为 issues.md 的单项 P1；不能把该批次计为 sidecar 接受。

```sh
node --import tsx --test tests/agent/modules/sidecar.spec.ts tests/agent/modules/tcp-sidecar-transport.spec.ts
```

exit=0；33 tests/pass、0 fail/cancel/skip，6375.61025ms。覆盖 sidecar handshake/identity、live reconnect/resume、pending module-call replay、active deadline/result_unknown、built TCP process restart、stdio/TCP steer 和 invocation bill。该批次与上面的 85-test 套件有 20 个 sidecar.spec 用例重叠；不能用 33 pass 抵消 D unknown 的 8 个失败。

## 有界复现

以下均在指定 worktree 用 `node --import tsx --input-type=module` 执行，无生产/测试文件写入。此处保留可执行源码；fake 端点不发送网络请求。

### 内部 retry 丢账

```js
import {parseModelConfig} from './src/model/config/parseModelConfig.ts';
import {createModelRuntime} from './src/model/ModelRuntime.ts';
import {createRouterRuntime} from './src/router/RouterRuntime.ts';
import {createRouterModelInvokerPort} from './src/agent/modules/llm/routerModelInvokerAdapter.ts';
let sends=0, staged=0, appended=0;
const config=parseModelConfig({providers:{p:{protocol:'openai',url:'https://example.invalid/v1',apiKey:'stub',retry:{streamMaxRetries:1,initialDelayMs:0,maxDelayMs:0},models:{m:{}}}}});
const modelRuntime=createModelRuntime(config,{fetch:async()=>{
  sends++;
  return new Response(sends===1
    ? 'data: {"choices":[],"usage":{"prompt_tokens":10,"completion_tokens":1,"cost":0.2}}\n\n'
    : 'data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":20,"completion_tokens":2,"cost":0.3}}\n\ndata: [DONE]\n\n',
    {headers:{'content-type':'text/event-stream'}});
}});
const router=createRouterRuntime({enabled:true,scenarios:{default:{id:'p/m',provider:'p',model:'m'}},fallback:{default:[],maxFallbacks:0},transientRetry:{enabled:false,maxAttempts:1,baseDelayMs:0,maxDelayMs:0},zeroUsageRetry:{enabled:false,maxAttempts:1},stats:{enabled:false}},{modelRuntime});
const port=createRouterModelInvokerPort(router,{invocationLogSink:{stage(){staged++;},async append(){appended++;}},workspaceId:'w'});
try {
  const context={sessionId:'s',turnId:'t',runId:'r',invocationId:'call'};
  const prepared=await port.prepare({request:{provider:'p',model:'m',messages:[{role:'user',content:[{type:'text',text:'hello'}]}]},context});
  for await(const event of port.stream({prepared,context})) {}
  const bill=await port.settleInvocation({prepared,context});
  console.log({sends,staged,appended,attempts:bill.attempts.length,usage:bill.attempts.map(a=>a.usage),knownCostUsd:bill.knownCostUsd});
} finally {await router.shutdown();}
```

实际输出：`sends=2, staged=2, appended=2, attempts=1, usage=[{inputTokens:20,outputTokens:2,totalTokens:22,nativeCost:0.3}], knownCostUsd=0.3`。预期 knownCostUsd=0.5、两个独立 attempt。exit=0；SQLite experimental warning 不改变复现。

### SDK 关闭与审计缺失

```js
import {parseModelConfig} from './src/model/config/parseModelConfig.ts';
import {streamModel} from './src/model/streaming/streamModel.ts';
for (const protocol of ['google','openai']) {
  const config=parseModelConfig({providers:{p:{protocol,url:'https://example.invalid/v1',apiKey:'stub',retry:{streamMaxRetries:0},models:{m:{}}}}});
  let closed=0, staged=0, appended=0, aborted=false;
  const iterator=streamModel({provider:'p',model:'m',messages:[{role:'user',content:[{type:'text',text:'hello'}]}]},config,{
    invocation:{sink:{stage(){staged++;},async append(){appended++;}},context:{workspaceId:'w',sessionId:'s',turnId:'t',runId:'r',logicalCallId:'call',caller:'agent'}},
    googleClientFactory:()=>({models:{async generateContent(){throw Error('unused');},async generateContentStream(body){
      body.config.abortSignal.addEventListener('abort',()=>aborted=true);
      return (async function*(){try {
        yield {candidates:[{content:{parts:[{text:'hello'}]}}]};
        yield {candidates:[{finishReason:'STOP',content:{parts:[]}}]};
      } finally {closed++;}})();
    }}}),
    fetch:async()=>new Response('data: {"choices":[{"delta":{"content":"hello"}}]}\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}}),
  })[Symbol.asyncIterator]();
  while(true){const step=await iterator.next();if(step.done||step.value.type==='text_delta')break;}
  await iterator.return();
  await new Promise(resolve=>setImmediate(resolve));
  console.log({protocol,closed,staged,appended,aborted});
}
```

实际两行：`google: closed=0, staged=1, appended=0, aborted=false`；`openai: staged=1, appended=0`。OpenAI 行的 closed/aborted 未连接 HTTP reader，不作为 reader 资源证据。exit=0。

### 未启动流的 lease

```js
import {ModelInvocationProviderRegistry} from './src/model/providers/ModelInvocationProviderRegistry.ts';
const registry=new ModelInvocationProviderRegistry();
let disposed=0;
registry.register({providerId:'p',async *stream(){yield {type:'text_delta',text:'x'};},async complete(){throw Error('unused');},getCapabilities(){return {};},getMultimodal(){return {input:['text']};},getProviderProtocol(){return 'openai';},getProviderBaseUrl(){return undefined;},dispose(){disposed++;}});
const stream=registry.stream({provider:'p',model:'m',messages:[]});
await stream[Symbol.asyncIterator]().return();
const drain=registry.dispose().then(()=>'drained');
const result=await Promise.race([drain,new Promise(resolve=>setTimeout(()=>resolve('timeout-50ms'),50))]);
console.log({result,disposed});
```

实际：`{result:'timeout-50ms',disposed:0}`，exit=0。仅有界观察，永久等待结论另由 acquire/finally 代码路径证明；不是以多次 microtask 未完成作为唯一依据。

### Anthropic initial usage

```js
import {parseModelConfig} from './src/model/config/parseModelConfig.ts';
import {streamModel} from './src/model/streaming/streamModel.ts';
const config=parseModelConfig({providers:{p:{protocol:'anthropic',url:'https://example.invalid',apiKey:'stub',retry:{streamMaxRetries:0},models:{m:{}}}}});
const chunks=[
 {type:'message_start',message:{usage:{input_tokens:100,output_tokens:1,cache_read_input_tokens:20,cache_creation_input_tokens:30}}},
 {type:'content_block_delta',index:0,delta:{type:'text_delta',text:'ok'}},
 {type:'message_delta',delta:{stop_reason:'end_turn'},usage:{output_tokens:5}},
 {type:'message_stop'}
];
const events=[];
for await(const e of streamModel({provider:'p',model:'m',messages:[{role:'user',content:[{type:'text',text:'hello'}]}]},config,{
 fetch:async()=>new Response(chunks.map(c=>'data: '+JSON.stringify(c)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}})
})) events.push(e);
console.log(JSON.stringify(events.filter(e=>e.type==='usage')));
```

exit=0；最终 usage 仅 `{outputTokens:5,totalTokens:5}`，input/cache 缺失。output 是最终累计 5，不能把 start 的 1 再相加。

### 整体 dispose 漏掉 retired generation

```js
import {ModelInvocationProviderRegistry} from './src/model/providers/ModelInvocationProviderRegistry.ts';
const registry=new ModelInvocationProviderRegistry();
let oldDisposed=0,newDisposed=0;
const provider=tag=>({providerId:'p',async *stream(){yield {type:'text_delta',text:tag};},async complete(){throw Error('unused');},getCapabilities:()=>({}),getMultimodal:()=>({input:['text']}),getProviderProtocol:()=> 'openai',getProviderBaseUrl:()=>undefined,dispose(){tag==='old'?oldDisposed++:newDisposed++;}});
registry.register(provider('old'));
const iterator=registry.stream({provider:'p',model:'m',messages:[]})[Symbol.asyncIterator]();
await iterator.next();
const {retired}=registry.replace(provider('new'));
let retirement=false;retired.then(()=>retirement=true);
await registry.dispose();
console.log({registryDispose:'resolved',oldDisposed,newDisposed,retirement});
await iterator.return();await retired;
```

exit=0；`registryDispose='resolved',oldDisposed=0,newDisposed=1,retirement=false`。脚本随后主动关闭 old 并等 retired，避免遗留活动资源。

### close_stream 错误被吞掉

```js
import {createHostModelInvokerPort} from './src/agent/modules/llm/hostModelInvokerPort.ts';
let closed=0;
const ok=payload=>({kind:'response',messageId:'response',inReplyTo:'r',ok:true,payload});
const port=createHostModelInvokerPort(async call=>{
 if(call.payload.operation==='prepare')return ok({prepared:{request:call.payload.request,provider:'p',model:'m'}});
 if(call.payload.operation==='close_stream'){closed++;throw Error('close disconnected');}
 return ok({events:[{type:'text_delta',text:'x'}],done:false});
},{methods:['prepare','stream_next','close_stream']});
const context={runId:'r',turnId:'t',sessionId:'s',invocationId:'i'};
const prepared=await port.prepare({request:{provider:'p',model:'m',messages:[]},context});
const iterator=port.stream({prepared,context})[Symbol.asyncIterator]();await iterator.next();
let outcome;try{await iterator.return();outcome='resolved';}catch(e){outcome=e.message;}
console.log({closed,outcome});
```

exit=0；`{closed:1,outcome:'resolved'}`。首个脚本误用 response `status:'ok'`，prepare 失败，属于复现设置错误；上列已改为协议要求的 `ok:true`，仅正确版本支持缺陷结论。

### prepared invocation 的 generation

真实 registry + Router port：old register -> prepare -> replace(new)/await retired -> stream(prepared)，输出 `used=['new']`，exit=0。完整可执行版本已保存于 model-boundary-probes.mjs，见上节；不据此关闭任何全局条目。

## 2026-10-17 交接检查点

- HEAD 再核对仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`。生产与测试的既有修改处于 staged 状态；`git diff --exit-code -- src tests` exit=0 仅表示这两目录没有 unstaged diff，不表示与 HEAD 相同或整个 worktree 干净。
- 本次续接仅修改本 C 目录内的 README.md、coverage.md、issues.md、evidence.md 和 model-boundary-probes.mjs；未修改生产代码或测试，未暂存、提交、构建、写共享 dist、推送或部署。
- 已完成的测试/probe 会话均已退出。此前记录的 90 个 TAP 通过仍保留；本检查点另有独立 sidecar/TCP 套件 33/33 通过，但与此前记录存在重叠，不能简单相加为唯一测试数。新增 trace-roundtrip 的断言版及全量 model-boundary probe 均独立运行成功。
- 本续接另完成 request/materialization/router/workspace batch 51/51，以及 compaction/manual-maintenance batch 51/51；两批均为 source TS 与 deterministic fixtures。前者支持 provider request projection 的局部结论，后者支持 compaction lifecycle 的局部结论，均不改变真实外部 provider 或 M12/M13 auxiliary accounting 的未验收状态。
- `git diff --check -- 本目录` 不能覆盖未跟踪文件。本目录仍为未跟踪内容；交接时直接读取 README、coverage、issues、evidence、`model-boundary-probes.mjs`、`m11-opaque-probe.mjs`、`m11-source-provenance-matrix.mjs` 和 `acp-wiring-probe.mjs`，检查行尾空白、文件终止换行、本地链接及 issues 的问题标题数。历史交接结果为五项文件、四个有效链接、22 项问题、零错误；当前新增 invocation storage 与 opaque mapping probes 后问题总数为 24。`node --check model-boundary-probes.mjs` 也为 exit=0；此处不是重跑运行探针。
- public host 模型端口缺账复现：

```sh
node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs public-host-model-accounting
```

2026-10-17 exit=0；通过 `createRuntimeHostCapabilityProvider -> createActiveRuntimeModelPorts -> runtime.model.stream` 的 public runtime adapter 链实际调用一次 `model_stream`，输出：

```json
{"probe":"public-host-model-accounting","path":"createRuntimeHostCapabilityProvider -> createActiveRuntimeModelPorts -> runtime.model.stream","responseStatus":200,"sends":1,"calls":[{"model":"m","signal":true,"hasInvocation":false,"streamTimeoutMs":1234}],"staged":0,"appended":0,"settled":0,"accountingOwner":"none mounted at public host model port"}
```

该 probe 使用 source TS 与 deterministic ModelRuntime-like stub，证明 public adapter/port 的生产形状没有挂载 invocation 或 settlement owner；不声称真实外部 provider、Gateway listener、跨重启或部署已验收。
- sidecar delivery-chain 清理复现：

```sh
node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs sidecar-delivery-chain-cleanup
```

2026-10-17 exit=0；真实 `AgentLoopSidecarServer` source TS server 执行 3 个终态 stream 后关闭输入，输出：

```json
{"probe":"sidecar-delivery-chain-cleanup","streams":3,"terminalEvents":3,"deliveryChains":3,"streamConnections":0,"replayCleanup":"delivery chain map retains terminal streams"}
```

该 probe 证明连接映射已经释放，但终态 delivery-chain Map 未随 stream 生命周期释放；不把它泛化为所有 replay/observation Map 的容量结论。
- 当前为证据交接，24 项缺陷未修复，验收不通过，完整审核尚未完成。剩余范围及未审依赖见 coverage.md；title/suggestion、public host、sidecar cleanup、EdgeClaw memory、invocation storage restart dedup、opaque request mapping 与自动 compaction cancellation 各由独立调用链或 source review 记录，不将环境缺口重复计为产品问题。
- 续接后仍仅修改 `docs/architecture/runtime-review-20261016/C/` 内审核材料；未修改生产代码或测试，未暂存、提交、构建、写共享 dist、推送或部署。

## 2026-10-17 M11/M17 focused follow-up

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs auto-compaction-cancellation
```

exit=0；source-TS `DefaultContextRuntime -> CompactionOrchestrator -> CompactionEngine` 自动压缩链中，summary 在输出首个 `text_delta` 后触发取消，仍返回：

```json
{"probe":"auto-compaction-cancellation","aborted":true,"resultType":"compacted","tier":"full","summaryGenerated":true,"hasLateSummary":true,"evaluations":2}
```

该结果证明取消后的迟到 summary 已被自动 compaction 接受为 replacement candidate；它没有修改生产代码或测试，也没有把 loop durable commit 伪装成已验证。manual compaction 的 post-call abort/replacement-race 测试仍为绿色，不能覆盖该自动路径。

```sh
env -u NODE_OPTIONS node --import tsx --test --test-name-pattern='host model consumer|materialize|prepared request snapshot|dispatcher materializes|dispatcher advertises' tests/agent/modules/llm-model-port.spec.ts tests/agent/modules/sidecar-client.spec.ts
```

exit=0；15 tests/pass、0 fail/cancel/skip。覆盖 host model prepare/stream、host-only opaque 不出 wire、materialize 由 host routing capability 承担、prepared request snapshot/identity 在调用重试中保持、以及 dispatcher 的 capability advertisement/materialization。该批次没有复现新的 M11 缺陷；它不覆盖 context/provider/plugin 全来源映射、真实 provider 或跨重启。

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/sidecar.spec.ts tests/agent/modules/tcp-sidecar-transport.spec.ts --test-name-pattern='resume|reconnect|restart|pending module|deadline|ack|identity'
```

exit=0；33 tests/pass、0 fail/cancel/skip。覆盖 resumable stream rebind/replay、pending module-call replay、identity fencing、active deadline/result_unknown、TCP reconnect/process restart 及 ACK 路径。该批次证明已覆盖场景的正常链路，不抵消 `D-sidecar-unknown-failures.spec.ts` 的 8 个 unknown 反例，也不抵消终态 `streamDeliveryChains` 清理 probe。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs sidecar-delivery-chain-cleanup request-projection
node --check docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs
```

两项 probe 均 exit=0；delivery-chain 输出仍为 `streams=3, terminalEvents=3, deliveryChains=3, streamConnections=0`，request-projection 输出仍为 `sends=2, exactAuditBodies=true, sourceIsolated=true, separateRequestIds=2, completed=2, contextUnchanged=true`。前者保持 P2 清理反例，后者只证明请求快照/审计投影的局部正向链路。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs context-source-projection
node --check docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs
```

exit=0；输出：

```json
{"probe":"context-source-projection","contributionGeneration":3,"runtimeContexts":["pilotdeck:user-context:0","runtime","pilotdeck:memory:0:0"],"instructionLayers":["<temporary>/PILOTDECK.md"],"toolNames":["probe_tool"],"memoryCalls":[{"query":"source request","signal":false}],"cancellation":{"memoryStarted":true,"signalAborted":true,"returnedOriginalMessages":true},"canceledMessages":1,"contextStoreMutation":"not-applicable: prepareForModel receives immutable message snapshots"}
```

该 probe 使用 source TS 的 `DefaultContextRuntime`、`PromptContributionRegistry`、`MemoryAttachmentBuilder` 与 `InstructionDiscovery`，把 contribution generation、runtime context、memory、instruction layer、tool schema 和取消中间态放在同一条 preparation 证据中；取消发生在 memory resolver 返回期间，runtime 返回原始消息快照。它补足 M11/X04 的 context-side partial evidence，但不证明 provider/plugin opaque source mapping、真实外部 provider 或跨重启一致性。

同一检查点的边界重跑：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs prepared-generation materialize-cancellation budget-cancellation judge-cancellation expired-deadline retry-calibration context-source-projection
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/sidecar.spec.ts tests/agent/modules/tcp-sidecar-transport.spec.ts --test-name-pattern='resume|reconnect|restart|pending module|deadline|ack|identity|terminal'
env -u NODE_OPTIONS node --import tsx --test tests/router/invocation-accounting.spec.ts tests/context/token-accounting-runtime.spec.ts tests/context/token-budget-manager.spec.ts tests/agent/modules/D-dispatcher-drain.spec.ts
```

三条命令均 exit=0；probe 输出继续确认 `used=["new"]`、materialize/budget module call `hasAbortSignal=false`、judge `providerSignalAborted=false`、过期 deadline 仍 `sends=1`、retry calibration baseline 为 assembled `actualInputTokens=30`，并再次输出 context-source partial 证据。sidecar 子集为 33/33，accounting/budget/dispatcher 子集为 20/20；这些绿色结果只覆盖列明的 deterministic/source-TS 边界，不抵消当时已登记的 22 项反例；随后新增的 invocation storage restart 与 opaque request mapping probes 已使当前总数为 24。

这是本轮开始读取时的历史检查点：当时未发现 `OPENAI_API_KEY`、`ANTHROPIC_API_KEY`、`GOOGLE_API_KEY` 或 `GEMINI_API_KEY` 环境变量；没有安全可用的真实外部 provider 凭据或 endpoint，因此真实 provider 协议、provider token-count、外部 SDK 资源排空、跨重启生产账和部署边界仍为未验，不能用 fake HTTP/SDK 结果替代。后续按日期标记的章节记录了局部真实 Qwen/provider/Gateway 运行证据；这些后续证据仍不足以形成完整验收。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs materialize-cancellation
```

exit=0；输出：

```json
{"probe":"materialize-cancellation","calls":[{"operation":"prepare","hasAbortSignal":true,"aborted":false},{"operation":"materialize_prepared_request","hasAbortSignal":false,"aborted":false}]}
```

probe 使用 `createHostModelInvokerPort` 的公开 host module consumer；prepare 绑定的 turn signal 在 materialize 前已 abort，但第二个 module call 没有携带 signal，且仍正常完成。没有启动 provider 请求，因此该证据只登记物化 module operation 的取消传递缺口。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs budget-cancellation
```

exit=0；输出：

```json
{"probe":"budget-cancellation","calls":[{"operation":"evaluate_request_budget","hasAbortSignal":false,"aborted":false}]}
```

probe 使用 `createHostModelBudgetPort` 的公开 host budget consumer；`evaluateRequestBudget` 的 options 带 turn signal，调用前已 abort，但 budget module call 没有携带 signal，仍返回有效 snapshot。没有启动真实 provider token-count 请求，因此该证据只登记 M13 budget module operation 的取消传递缺口。

## 最终交接复验（2026-10-17）

`node --check docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs` exit=0。按名称复跑的 boundary probes 全部 exit=0；关键输出仍为：`used=["new"]`、materialize/budget module call 无 abort signal、judge `providerSignalAborted=false`、过期 deadline 仍发送一次、calibration baseline `actualInputTokens=30` 而 final attempt 为 20、request projection `exactAuditBodies=true/sourceIsolated=true`、auxiliary `knownCostUsd=0.7/providerReportedCostUsd=0.9`、public host `staged=0/appended=0/settled=0`、终态 delivery chain `streams=3/terminalEvents=3/deliveryChains=3`、自动 compaction `aborted=true/resultType=compacted/hasLateSummary=true`。

sidecar reconnect/resume/restart 子集为 33/33 passed；invocation-accounting + token-accounting + token-budget + dispatcher-drain 子集为 20/20 passed。该时点 `issues.md` 含 22 个 `[P*]` 问题标题；随后新增的 invocation storage restart 与 opaque request mapping probes 将当前总数更新为 24。绿色结果只证明列明的 deterministic/source-TS 边界，不关闭任何反例。

## 2026-10-17 剩余模型调用者 source review

已补读以下调用者及装配边界：

- `src/tool/builtin/webFetch.ts:288-469` 与 `src/tool/builtin/agent.ts:366-613` 通过 `ToolContextBuilder`/sidecar tool context 取得 turn-bound auxiliary model；它们转交 abort signal，但消费的是 `hostModelServices.ts:43-53` 的 raw `router.stream`，因此归入已有 auxiliary accounting 条目。
- `src/cli/SessionContextRuntimeBundle.ts:91-100` 将 `CompactionEngine` 的 summary model 包装为 `RouterRuntime.stream`，只绑定 session/turn/project/abort；该路径没有 invocation identity/settlement，属于已有 auxiliary accounting 条目，不新增重复问题。`src/context/compaction/CompactionEngine.ts:341-455` 记录了 summary usage，但不是 M12 attempt receipt。
- `src/sop/staffdeck/SopNodeSessions.ts:49-66` 和 `src/sop/staffdeck/SopAgentLoop.ts:623-680` 对 supplied `ModelInvokerPort` 使用 durable recorder，并以 prepared object 建立 settle binding；这条 SOP node model path 没有发现独立缺口，但不覆盖 raw auxiliary/memory 调用。
- `src/context/memory/createEdgeClawMemoryProviderFromConfig.ts:42-111` 装配可选 EdgeClaw memory；`edgeclaw-memory-core/src/core/skills/llm-extraction.ts:2184-2450` 自己选择 provider、解析 API key、构造四类 HTTP 请求、执行内部 timeout/最多三次 retry、response-format fallback，并通过全局 `fetch` 读取 JSON。该实现没有 `ModelRuntime`/`ModelInvokerPort` 或 invocation sink/settlement，且 extractor 输入没有 `AbortSignal`；`EdgeClawMemoryProvider.retrieve` 只能把 signal 传给 service，`DefaultContextRuntime.captureTurn` 还会吞掉 capture 异常。已因此新增 `issues.md` 的 EdgeClaw memory M12/M13 缺口。未有真实 provider 凭据，未运行该 direct HTTP path。

上述 source review 不改变已登记的 M18 title/suggestion、public-host model、auxiliary/compaction 或 automatic-compaction cancellation 问题；各调用者保持独立 owner 和证据边界。

## Invocation storage restart probe（2026-10-17）

```sh
node --check docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs invocation-storage-restart-dedup
```

两条命令均 exit=0；输出：`{"probe":"invocation-storage-restart-dedup","lines":2,"requestLogIds":["request-log","request-log"],"pending":[]}`。probe 在同一临时 storage root 中先后创建两个独立 `JsonlInvocationLogSink` 实例，各自对同一 `requestLogId` 执行 `stage`/`append`，模拟进程重启后的第二个写入者。结果证明 sink 的 `appended` Set 只提供进程内去重，重启后会重复追加同一调用收据；该证据没有启动真实 provider、进程崩溃恢复或部署存储服务。

本检查点共登记 24 项 `[P*]` 标题。新增 opaque mapping 问题只涉及 M11 canonical/source reconstruction，与 M12 持久调用收据的跨重启唯一性、provider retry attempt 粒度、M13 settle 去重、TraceStore 统计投影和已有 early-close 审计终态问题分别计账。

## SDK/Gateway 模型调用链续审（2026-10-17）

本检查点逐段读取并对照：`packages/sdk/src/client.ts`、`packages/sdk/src/transport.ts`、`packages/sdk/src/types.ts`、`src/gateway/server/GatewayWsConnection.ts`、`src/gateway/client/GatewayWsClient.ts`、`src/gateway/client/RemoteGateway.ts`、`src/gateway/client/InProcessGateway.ts` 及 Gateway protocol frames/types。

- SDK `PilotDeckQueryImpl.initializeInternal` 通过 `transport.stream("submit_turn", ...)` 进入 Gateway；`next()` 只在收到 `result`/`error` 后设置本地终态，流自然结束且没有终态时 fail-closed 为 `result_unknown`。
- Query 自身 `abort()` 发送 `abort_turn`，等待 Gateway 的 `abortTurn`/completion fence 排空后设置本地 `aborted`；构造时的 AbortController 也走该路径。Query `close()`、async iterator `return()` 和 `run.events()` 观察器的 `return()` 只关闭观察 transport，符合 `PilotDeckRunHandle` 注释中“不会改变 Gateway-owned run”的契约，不会伪造取消或重做 turn。
- `GatewayWsConnection` 在 submit stream 无业务终态时发送 `result_unknown` final；socket close 会对仍在 `inFlightSessions` 的 session 调用 `disconnectInteraction`，未保留 turn 时调用 `abortTurn` 并等待 Gateway fence。`InProcessGateway.abortTurn` 等待 Router abort 与 completion fence，再释放在途状态；该链的正常排空不构成 M12/M13 账验收。
- SDK transport/client 对 WS close、response error、event sequence gap 和 stream final 有显式错误/队列处理；它们不能补造 provider attempt、usage 或 invocation settlement。模型请求的 M12/M13 事实仍由 provider/adapter owner 负责，不能从 Gateway event 或 SDK usage 反推权威账。
- 本续审没有发现独立于既有 E 组记录的新 C 问题：项目 scope 在 durable `runs.result` 中丢失、`run_events.gap` 被忽略分别沿用 E-05/E-06；失败后兼容 `turn_completed` 覆盖失败分类、跨客户端 abort 的 live/durable 终态差异沿用 E-12；accepted/unknown sidecar 终态降级沿用 E-01。上述引用不改变 C 组问题状态，也不把 focused SDK/Gateway 读码当作真实外部 provider、ACP 或跨重启生产验收。

最小验证：`tests/gateway/gateway-ws-client-disconnect.spec.ts` 通过，验证真实 localhost WebSocket 关闭会通知既有/迟到 observer 且后续请求拒绝；`packages/sdk/test/transport.test.ts` 的 run observation signal 用例验证观察信号不会发送 `abort_turn`，显式 `run.abort()` 才发送取消。现有 C 组 focused source-TS suites 与 boundary probes 结果保持不变；无生产代码、测试或构建产物修改。

ACP / opaque 来源续审：`docs/architecture/acp-integration-contract.zh.md` 明确标记为“目标契约，未实现、未验收”；源码中未发现 ACP JSON-RPC adapter/server 或标准 stdin/stdout 接线，现有 Gateway/SDK 不能替代 ACP 验收。M11 provider/plugin opaque source mapping 的最小 probe 已复现 canonical source refs 与 transformed request body 不一致但 TraceStore 仍 complete/reconstructable，见下方独立 P1；仍未形成完整跨边界证据。因此不把协议文档、类型导出或 focused stub 当作 ACP/M11 全链通过。

## 2026-10-18 M11 opaque request mapping probe

```sh
node --import tsx docs/architecture/runtime-review-20261016/C/m11-opaque-probe.mjs
```

exit=0；probe 使用 source `AgentLoop`、`ContextStore`、`LoopPluginRuntime`、snapshot `JsonlRuntimeTraceSink` 和 invocation log sink。初始 Context message 为 `original`，实际执行顺序为 `requestBuilt`、host `prepare`、`requestRouted`，三个边界依次将 canonical/provider request 替换为 `opaque built`、`opaque prepared`、`opaque routed`。输出显示最终 provider request 与 `request.canonical` 均为 `opaque routed`，但 `sources` 仍只有初始 Context message ref；`queryRuntimeTrace` 返回 `completeness=complete`、`reconstructable=true`、`reasons=[]`。这证明 TraceStore 只校验 source ref 属于 Context revision，没有校验 transformed message value 或保存 host/plugin/opaque mapping，属于独立 M11 P1 反例。probe 使用 fake model/no external provider，临时目录在 finally 删除；未修改生产代码、测试或 shared dist。

## 2026-10-18 M11/M17 最小复验

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/D-sidecar-unknown-failures.spec.ts
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/sidecar.spec.ts tests/agent/modules/tcp-sidecar-transport.spec.ts --test-name-pattern='resume|reconnect|restart|pending module|deadline|ack|identity|terminal'
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs close-failure terminal-reentry sidecar-delivery-chain-cleanup context-source-projection
node --check docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs
git diff --check -- docs/architecture/runtime-review-20261016/C
```

结果：`D-sidecar-unknown-failures.spec.ts` 为 8/8 失败，均为预期的 typed unknown 未跨越 `TurnRunner` 边界；sidecar/TCP reconnect、resume、restart、deadline、ACK、identity 子集为 33/33 通过。边界 probe 保持 `close-failure` throw/ok:false 均 `outcome=resolved`、`terminal-reentry` `sends=2`、终态 delivery chain `streams=3/terminalEvents=3/deliveryChains=3`，以及 context-source partial（contribution/runtime/memory/instruction/tool 均进入 preparation，取消返回原消息）。脚本语法和文档空白检查通过。

该复验没有修复生产代码；M11 opaque probe 新增一项独立 P1，M11 仍未验收，M17 仍是“正常重连链通过、unknown/close/delivery cleanup 失败”。当前 `issues.md` 含 24 个 `[P*]` 标题；真实外部 provider、ACP、跨重启生产账和部署边界仍未验证。

本轮再次运行 `m11-opaque-probe.mjs`，并把三层实际变换输入/输出纳入 probe 断言。实际顺序是 `requestBuilt(original -> opaque built)`、`host.prepare(opaque built -> opaque prepared)`、`requestRouted(opaque prepared -> opaque routed)`；最终 provider request 与 `request.canonical` 均为 `opaque routed`，而 `sources` 仍只有初始 Context message ref。查询结果仍为 `completeness=complete`、`reconstructable=true`、`reasons=[]`。因此问题不在于缺少变换事实，而在于这些 opaque 变换没有进入来源映射/可重建判定。

### M11 source provenance matrix

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-source-provenance-matrix.mjs
```

exit=0；矩阵使用独立临时 Context/TraceStore/invocation JSONL，每个 case 都通过真实 `AgentLoop` source TS 路径运行。六个 case 均各写入一个 provider receipt，`provider body == canonical body == receipt requestBody` 的消息投影，且 `requestLogId/requestId/logicalCallId` 与 TraceStore provider reference 一致。结果摘要：

| case | provider/canonical messages | Context `sources` | TraceStore |
| --- | --- | --- | --- |
| normal-no-transform | `alpha,beta,gamma` | 3 refs | `complete`, `reconstructable=true`, `reasons=[]` |
| replacement | `replacement` | original 3 refs | `complete`, `reconstructable=true`, `reasons=[]` |
| injection | `alpha,injected,beta` | original 2 refs | `complete`, `reconstructable=true`, `reasons=[]` |
| deletion | `alpha,gamma` | original 3 refs | `complete`, `reconstructable=true`, `reasons=[]` |
| reorder | `gamma,alpha,beta` | original 3 refs | `complete`, `reconstructable=true`, `reasons=[]` |
| host-plugin-opaque | `plugin-routed` after `host-prepared` | original 1 ref | `complete`, `reconstructable=true`, `reasons=[]` |

该矩阵补足了单一 opaque replacement probe 的 case coverage，但没有修复或扩大问题：变换后的 canonical/provider 内容没有逐输出 source mapping，TraceStore 仍把原始 Context refs 当作完整可重建证明。因此 M11/X04 保持失败/部分，真实 provider、跨重启和部署验收仍缺失。

同一 probe 现在还读取临时 JSONL invocation receipt：收据为 `requestLogId=log`、`requestId=request`、`logicalCallId=s:t:model:1`，其 `requestBody.messages` 与 provider request 完全一致；TraceStore 的唯一 provider reference 也匹配这三个身份字段。该结果证明 M12 的 request/canonical/provider receipt 关联存在，但三者共同指向的 transformed body 仍只有原始 Context `sources`，所以不能把“有收据”当作“来源链可重建”。

## 2026-10-18 模型持久化、快照、投影与协议归一复验

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/session/durable-session-events.spec.ts tests/storage/workspaceSnapshot.spec.ts tests/model/streaming/nonStreaming.spec.ts tests/session/transcript-replay-compaction.spec.ts tests/session/session-projection-checkpoint.spec.ts
```

exit=0；54 tests/pass、0 fail/cancel/skip。覆盖 durable model decorator 的 `model_request`/`model_stream_event` 先持久化再交付、model request persistence failure 阻断 provider dispatch、workspace snapshot 配置/幂等/content-addressed 文件/symlink 隔离/失败 marker/restore、四协议 non-streaming completion 与 invalid-response gates，以及 transcript projection checkpoint/replay 与 compact snapshot。测试直接读取 source TS，使用 deterministic provider/临时目录，不是外部 provider、跨进程恢复或生产部署验收。

本轮补读确认 `AgentTranscriptProjections` 的 turn summary 只合并 token 字段，`AgentSessionState.mergeSessionUsage` 另保留 `nativeCost`；该差异继续引用 A-USAGE-001，不在 C 组重复编号。`normalizeFinishReason` 和四协议 response parser 的局部分支有 focused evidence，但不能抵消 Anthropic `message_start` 输入/cache usage 丢失、内部 retry attempt 粒度不一致或辅助调用漏账等已有问题。未修改生产代码、测试或构建产物。

## 2026-10-18 ACP 接线与 M17 失败边界复核

## 2026-10-18 M12/M13/X04/X05/X12 当前 focused 复验

本轮补读 C 组剩余源码范围：`sidecarDefaultModuleDispatcher.ts` 1-648、`AgentSession.ts` 1-412、`AgentTranscriptProjections.ts` 1-656。dispatcher 的 model prepare/materialize/stream/stream_next/close/settle、budget evaluation 与 compaction budget evaluator、turn/context/lifecycle/event handlers、wire validators 和 disposal 路径均已逐段核对；`hostModelBudgetPort.ts` 仍在跨 module call 序列化时丢弃 `signal`，`hostModelServices.ts` 的 `auxiliary.forTurn` 仍直接调用 Router，未带 invocation sink/attempt callback。AgentSession 的 settle 只更新 session 状态或读取 transcript projection，不能补齐 M12 attempt 账；`turnSummaryProjection` 的 mergeUsage 只合并 input/output/cache/total 字段。该补读更新覆盖表，不关闭既有 budget cancellation、auxiliary accounting 或 nativeCost 差异问题。

本轮重新运行当前 checkout 的 source-TS focused checks，未构建或修改共享 `dist`：

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/B-model-contract.spec.ts tests/agent/modules/C-port-contract.spec.ts tests/agent/modules/C-review-boundaries.spec.ts tests/router/invocation-accounting.spec.ts tests/model/streaming/invocationStageBarrier.spec.ts
```

exit=0；48 tests/pass、0 fail/cancel/skip。该批次确认 model port 的 settlement clone/重复读取、同步 stream failure 的一次结算、provider attempt staging barrier、retry attempt identity 和 host/port contract 局部成立；不能抵消早退 close、opaque source mapping、辅助调用漏账或真实 provider 缺口。

```sh
env -u NODE_OPTIONS node --import tsx --test tests/model/providers/model-invocation-provider-registry.spec.ts tests/model/streaming/streamModelRetry.spec.ts tests/context/token-accounting-runtime.spec.ts tests/context/token-budget-manager.spec.ts
```

exit=0；32 tests/pass、0 fail/cancel/skip。provider registry、stream retry/parser、token count/calibration 和 budget manager 的 deterministic/source-TS 分支通过；这不证明真实 provider、跨重启 invocation 唯一性或 M13 所需的所有取消/deadline 传递。

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/module-protocol.spec.ts tests/agent/modules/stream-replay-store.spec.ts tests/agent/modules/sidecar-client.spec.ts
```

exit=1；72 pass、1 fail。唯一失败为 `sidecar runner reprojects child and host events onto one visible timeline`，因当前未构建 checkout 缺少 `dist/ui/server/routes/messages.js`（`ERR_MODULE_NOT_FOUND`）；它是构建前置缺口，不能当作 X12 通过或生产失败。其余 Module Protocol、replay store、sidecar client 断言通过。

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/sidecar.spec.ts tests/agent/modules/tcp-sidecar-transport.spec.ts --test-name-pattern='resume|reconnect|restart|pending module|deadline|ack|identity|terminal'
```

exit=0；33 tests/pass。该结果只支持正常 stdio/TCP reconnect、resume、restart、ACK、identity 和 deadline 子集；`close-failure`、`terminal-reentry`、`D-sidecar-unknown-failures` 与终态 delivery-chain cleanup 仍由独立反例保留。

同批 boundary probes 当前输出仍为：`prepared-generation used=["new"]`；`judge-accounting sends=2/staged=1/appended=1/attempts=1`；`judge-cancellation providerSignalAborted=false`；`expired-deadline sends=1`；`auxiliary-accounting providerReportedCostUsd=0.9/knownCostUsd=0.7`；`retry-calibration actualInputTokens=30/finalAttemptInputTokens=20`；`post-turn-model-accounting settled=0/staged=0/appended=0`；`public-host-model-accounting hasInvocation=false/staged=0/appended=0/settled=0`；`invocation-storage-restart-dedup lines=2`；`sidecar-delivery-chain-cleanup deliveryChains=3`；`auto-compaction-cancellation resultType=compacted/hasLateSummary=true`。这些输出分别保持 M12/M13/X04/X05/X12 的既有失败边界，不产生关闭条件。

M13.c2 的 session/projection focused checks 也在当前 checkout 复跑：

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/session/agent-loop-factory.spec.ts --test-name-pattern='cumulative usage|runtime reload'
env -u NODE_OPTIONS node --import tsx --test tests/session/transcript-replay-compaction.spec.ts tests/session/session-projection-checkpoint.spec.ts --test-name-pattern='usage|checkpoint|projection|turn result'
```

两条命令均 exit=0；分别为 8/8 与 11/11 pass。源码中的 live fallback `mergeSessionUsage`、transcript `turnSummary` projection 和 checkpoint codec 都保留 input/output/cache/total/nativeCost 字段并跨 turn 合并；该证据只证明投影字段与 checkpoint 形状，不能证明 M12 attempt 账完整，也不能关闭 A-USAGE-001 对 nativeCost/响应 usage 与权威调用账语义的差异。

ACP 接线清点使用当前 checkout 的源码、包清单和可执行入口：

```sh
node docs/architecture/runtime-review-20261016/C/acp-wiring-probe.mjs
rg -ni --glob '!docs/**' --glob '!node_modules/**' --glob '!dist/**' --glob '!pnpm-lock.yaml' '(\\bACP\\b|agent client protocol|acp[-_ ]json|json[-_ ]rpc)' src packages apps scripts package.json
rg --files src packages apps scripts | rg -i 'acp|json.?rpc|protocol' | head -160
rg -ni 'agentclient|acp' package.json packages/*/package.json pnpm-lock.yaml
```

probe 输出 `packageBins=[pilotdeck,pilotdeck-agent-loop-sidecar]`、`sourceHits=[src/mcp/client/McpClient.ts]`、`runtimeAdapter=false`、`stdioEntrypoint=false`、`dependency=false`；其中唯一 source hit 是 MCP 注释中的通用 JSON-RPC 文本。第二条命令只列出通用 Gateway/MCP/LSP/Module/Agent protocol 文件，没有 `acp` adapter/server 或 ACP stdio entrypoint；第三条无 ACP/Agent Client Protocol 依赖命中（lockfile 的 `ACP` 仅出现在无关包 integrity 字符串中）。`package.json` 的 bin 只有 `pilotdeck` 与 `pilotdeck-agent-loop-sidecar`，没有 ACP server 命令。现有 `docs/architecture/acp-integration-contract.zh.md` 明确标为“目标契约，未实现、未验收”，因此本次证据确认的是缺少运行接线，不把 Gateway、MCP JSON-RPC 或 AgentLoop Module Protocol 当作 ACP 实现。

M17 失败边界在当前 checkout 复跑：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs close-failure terminal-reentry sidecar-delivery-chain-cleanup
```

输出保持：`close-failure mode=throw closes=1 outcome=resolved`、`mode=ok-false closes=1 outcome=resolved`；`terminal-reentry sends=2 closes=1`；`sidecar-delivery-chain-cleanup streams=3 terminalEvents=3 deliveryChains=3 streamConnections=0 serveReturned=true serverDisposeMethod=false`。`AgentLoopSidecarServer.serve()` 返回后，输入连接已 detach、active execution 已等待，但终态 delivery chain 仍被 server 持有，且当前 server 没有公开 dispose 方法。三项分别证明 close 未确认被吞、终态 preparation 可重入发送、serve 结束后的 delivery chain map 未清理。它们是 source-TS/deterministic sidecar 证据，不是生产 provider 或跨进程部署验收。

`D-sidecar-unknown-failures.spec.ts` 当前完整复跑结果为 8 tests、0 pass、8 fail、0 skip/cancel。失败名称依次为 `recovered incomplete`、`recovered unknown`、`recovery unavailable`、`execute send failed`、`acceptance lost`、`reconciliation failed`、`unknown write failed`、`terminal write failed`；八项均为 `Missing expected rejection`，期望错误码为 `AGENT_LOOP_RESULT_UNKNOWN`，并共同断言没有 `turn_completed` 或 durable `turn_result`。这组结果把普通 Error 在 TurnRunner 边界降级与正常 reconnect/resume 子集的 33/33 通过分开记录。

ACP 清点 probe 的当前输出为 `packageBins=["pilotdeck","pilotdeck-agent-loop-sidecar"]`、`sourceHits=["src/mcp/client/McpClient.ts"]`、`runtimeAdapter=false`、`stdioEntrypoint=false`、`dependency=false`；唯一 source hit 是 MCP 注释中的通用 JSON-RPC 文本。源码、bin、lockfile 与目标契约均已检查，未发现 ACP adapter/server、标准 ACP stdio 入口或 ACP 依赖；`docs/architecture/acp-integration-contract.zh.md` 仍明确为目标契约、未实现、未验收。

补充的只读入口检查 `test ! -e src/cli/acp.ts && test ! -e src/cli/acp.js` 通过，输出 `no-source-acp-entrypoint`；这只是源码入口的负向检查，和 package bin/source/dependency 清点一致，不替代标准 ACP client/stdin-stdout 互操作验收。

## 2026-10-18 M17 正向控制与失败边界对照

为避免把失败注入套件与已编码的 `result_unknown` 协议路径混为一谈，本轮补跑了正向控制：

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/sidecar.spec.ts --test-name-pattern='result_unknown|terminal|deadline'
```

exit=0；20/20 通过。覆盖 typed `RESULT_UNKNOWN`/`AGENT_LOOP_RESULT_UNKNOWN`、主机 capability `result_unknown` 后停止继续执行、host timeout cancel、pre-start/active deadline、终态事件和操作身份 fencing。该结果证明已有明确 typed unknown/定时边界的路径可以 fail-closed，不覆盖普通 Error 在更上层的归一化。

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/tcp-sidecar-transport.spec.ts --test-name-pattern='reconnect|restart|result_unknown|deadline|late host'
```

exit=0；13/13 通过。覆盖 TCP live-stream reconnect、process restart reconciliation、pending permission/capability replay、active deadline unknown、迟到 host tool result 丢弃、built sidecar restart 和 invocation bill hook。该证据仍是 deterministic/local TCP；不替代外部 provider 或部署验收。

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/sidecar-client.spec.ts --test-name-pattern='unknown|reconnect|restart|close.*early|consumer.*stops'
```

exit=1；56/57 通过，唯一失败为 `sidecar runner reprojects child and host events onto one visible timeline`，原因是当前未构建 checkout 缺少 `dist/ui/server/routes/messages.js`（`ERR_MODULE_NOT_FOUND`）。其余 unknown、early consumer close、reconnect、process-restart 与 late host result 场景通过；该构建前置缺口不被解释为产品行为通过或失败。

对照此前的普通 Error 失败注入：`D-sidecar-unknown-failures.spec.ts` 仍为 8/8 `Missing expected rejection`，期望 `AGENT_LOOP_RESULT_UNKNOWN`；`close-failure` 仍输出 throw/ok:false 均 `outcome=resolved`，`terminal-reentry` 仍 `sends=2`，delivery-chain 仍 `streams=3/terminalEvents=3/deliveryChains=3`。因此 M17 结论仍为局部正常/typed 路径通过、普通 Error unknown/close 确认/delivery cleanup 未通过。

## 2026-10-18 模型绑定、账单与状态边界补读

源码补读覆盖：`src/agent/modules/llm/hostModelModule.ts` 1-79、`src/model/protocol/accounting.ts` 1-22、`src/agent/loop/model/mergeUsage.ts` 1-22、`src/agent/loop/model/AgentLoopModelState.ts` 1-252。核对了 per-turn sticky routing metadata 的生命周期、prepared/stream/settle 委托绑定、attempt accounting clone/reduction、未知字段保持、session/attempt token caps 的清除与 JSON 投影边界。

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/host-model-module.spec.ts tests/agent/loop/model-session-state.spec.ts tests/agent/modules/invocation-accounting.spec.ts tests/router/invocation-accounting.spec.ts
```

exit=0；23/23 通过：host routing lifecycle 8/8，model session-state 3/3，兼容 accounting/dispatcher 5/5，router accounting 7/7。该批次确认 route/lifetime boundaries、prepared cap 与 projection validation、single-attempt compatibility settlement、重复 settlement clone，以及局部 fallback/zero-usage/cancelled-router accounting。它不关闭 `RouterRuntime` 内部 provider retry 只保留最后 attempt、judge/auxiliary/public-host 调用绕过 M12/M13、Anthropic initial usage 丢失、或跨重启 invocation 唯一性；这些仍由现有独立 probes/issues 保持失败。

## 2026-10-18 最终轻量复验

本检查点再次运行 M11 provenance matrix、M11 opaque probe、ACP wiring probe、M17 close/re-entry/delivery probes 与 `D-sidecar-unknown-failures.spec.ts`。结果分别保持：六个 M11 case 的 transformed body 仍为 `complete/reconstructable=true/reasons=[]`；ACP `runtimeAdapter=false`、`stdioEntrypoint=false`、`dependency=false` 且无源码 ACP 入口；M17 `close-failure` throw/ok:false 均 `outcome=resolved`、`terminal-reentry sends=2`、delivery chains `3` 条保留；D unknown 为 8 tests、0 pass、8 fail，均为缺少期望的 `AGENT_LOOP_RESULT_UNKNOWN` rejection。所有 C 目录 `.mjs` 通过 `node --check`，`git diff --check -- docs/architecture/runtime-review-20261016/C` 通过。

这些复验只确认既有反例仍可重现，没有修复生产代码或扩大验收范围；真实外部 provider、ACP 互操作、跨重启生产账与部署证据仍缺失。

## 2026-10-18 关键 owner 源码对照

本轮把三类运行反例与当前源码 owner 逐行对照，避免只依赖 probe 输出：

- **M11 opaque 来源判定**：`src/agent/runtime/observation/TraceStore.ts:196-206` 只按 provider receipt 身份关联 `provider.attempt.started`，`237-243` 只把 canonical `sources` 与 Context revision 中的 `{messageId, version}` 比较；没有比较 canonical/provider `messages` 的值，也没有读取 `request.transformed` 的 opaque mapping。因此 `m11-source-provenance-matrix.mjs` 中 replacement/injection/deletion/reorder/host-plugin-opaque 都能保留原始 refs 并得到 `complete/reconstructable=true`，与 `m11-opaque-probe.mjs` 的三层变换输出一致。`252-254` 的返回条件只依赖 `reasons`，进一步说明该判定不会因 transformed body 缺少 source mapping 自动失败。
- **M17 delivery-chain cleanup**：`src/agent/modules/transport/agentLoopSidecarServer.ts:257-260` 为每个 stream 建立 `streamDeliveryChains`；`648-665` 只把已完成 Promise 留在 Map 中，没有删除 stream key；`203-208` 的 `serve()` finally 只关闭并 detach connection，`667-671` 也只删除 `streamConnections`。因此 `sidecar-delivery-chain-cleanup` 得到 `deliveryChains=3`、`streamConnections=0`、`serverDisposeMethod=false` 与源码一致。
- **M17 unknown/close 边界**：server `400-419` 对普通异常发布 `agent.execute.failed`/`cancelled`，只有 typed unknown 走 `397-400` 的 `sendResultUnknown`；`TurnRunner.ts:320-329` 对非 typed unknown 的错误调用 `normalizeAgentError` 并继续产出 `turn_failed`，`924-927` 的 `isUnknownExecutionResult` 也只接受 `AgentLoopResultUnknownError` 或 `code=RESULT_UNKNOWN`。这与 `D-sidecar-unknown-failures.spec.ts` 的 8/8 `Missing expected rejection` 相符；close failure 的 probe 仍显示 throw/ok:false 被 resolved，说明关闭确认缺失仍未被提升为 unknown。
- **ACP 接线边界**：`docs/architecture/acp-integration-contract.zh.md:1-13,128-142` 将 ACP 明确写成目标契约并要求未来的标准 client/stdin-stdout、Gateway 和错误路径验收；当前 `package.json:21-24` 只有 `pilotdeck` 与 `pilotdeck-agent-loop-sidecar` 两个 bin。`acp-wiring-probe.mjs` 的 `runtimeAdapter=false`、`stdioEntrypoint=false`、`dependency=false` 与该源码/契约边界一致，不能把 Gateway、MCP JSON-RPC 或 Module Protocol 计作 ACP server。

这组静态 owner 对照没有新增生产改动，也没有把负向证据扩大成真实 provider、标准 ACP 互操作或部署验收；它只闭合了 M11/M17/ACP 反例的“源码 owner → 可执行复现 → 当前结论”链。

同一检查点将 `m11-opaque-probe.mjs` 的完整 stdout 先写入临时文件再读取，避免此前将输出送入截断管道时产生的 shell `EPIPE` 干扰。该次 probe exit=0，完整结果仍为 `providerRequest/canonicalRequest=opaque routed`、三层 transformation 依次为 `requestBuilt`/`host.prepare`/`requestRouted`、单一原始 Context ref，以及 `completeness=complete`、`reconstructable=true`、`reasons=[]`。因此该管道异常不是产品或 probe 失败，M11 负向结论仍由完整运行结果支持。

## 2026-10-18 模型选择、标题与压缩 focused 复验

本轮重新运行当前 checkout 的 session model selection、title/metadata 与 compaction source-TS suites，未构建或修改共享 `dist`：

```sh
env -u NODE_OPTIONS node --import tsx --test tests/model/session-model-selection-port.spec.ts tests/model/session-model-selection-policy.spec.ts tests/gateway/dialog-model-selection.spec.ts
```

exit=0；21 tests/pass、0 fail/cancel/skip，33723.125583ms。覆盖 native session model selection port/policy、catalog/default/validation、durable preference read/write/clear、storage scope/disposal，以及 Gateway dialog selection；focused deterministic/local fixtures，不是外部 provider 或生产跨重启验收。

```sh
env -u NODE_OPTIONS node --import tsx --test tests/session/title-generator.spec.ts tests/session/turn-metadata-tail.spec.ts
```

exit=0；26 tests/pass、0 fail/cancel/skip，2637.588625ms。覆盖 title/suggestion parsing、provider selection/provenance、failure/timeout downgrade、metadata tail、manual-title protection、close/dispose 与 late-result guards；这些通过不改变 title/suggestion 直连模型调用缺 M12/M13 invocation sink/settlement 的既有问题。

```sh
env -u NODE_OPTIONS node --import tsx --test tests/context/autoCompaction.spec.ts tests/context/compaction-engine.spec.ts tests/agent/session/manual-compaction-controller.spec.ts
```

exit=0；51 tests/pass、0 fail/cancel/skip，6947.398042ms。覆盖 full/auto/emergency/manual compaction、summary failure/cancellation、checkpoint replacement/recovery、protected tool cycles、budget/snip branches；summary 请求仍走独立 auxiliary Router path，自动压缩取消后的迟到 summary 反例保持在 `issues.md`。

三组共 98/98 通过，证明模型选择、标题/元数据和压缩的局部确定性行为；不证明 M12/M13 调用审计、attempt 账、取消传递或真实 provider 验收。

## 2026-10-18 router model invocation provenance 复验

```sh
env -u NODE_OPTIONS node --import tsx --test tests/router/router-model-invocation.spec.ts
```

exit=1；2 tests 中 1 pass、1 fail。失败项 `router forwards invocation audit provenance to the model runtime` 仅因实际 `InvocationLogContext` 含 `runtimeCorrelation: undefined`，而测试对去除 `logicalCallId` 后的对象执行严格深比较，未把该未定义字段列入期望；调用身份其它字段及 `logicalCallId` 类型断言均达到。该结果是 focused test expectation/shape mismatch，不把它解释为新的运行时缺陷，也不关闭 invocation provenance 的跨边界验收。

## 2026-10-18 跨组证据与不可转用边界

本段只登记已存在的相邻组证据，不把相邻 owner 的局部结果改写为 C 的验收：

- **B 的真实 provider 局部证据**：`B/README.md:52-60` 记录真实 vLLM `Qwen3.5-27B` 单 turn、Gateway 重启后的 `FIRST_REAL_RESTART_OK`/`SECOND_REAL_RESTART_OK`，以及显式 `streaming/resume/ack` 的 `REAL_PROVIDER_EXPLICIT_RESUME_OK`；`B/README.md:68-74` 又明确正常退出续接、SIGKILL 查询、C/D unknown 分歧和 `0/8` 边界。它们只补充 X04/M11/M12 的 provider/transport 连续性，不能覆盖本 C 已复现的 opaque provenance、materialize cancellation、generation/old operation、sidecar crash/restart、late result/compensation、provider/receipt 同 sink、ACP、nsjail 或部署门禁，也不能作为 C/D 联合签认。
- **A-USAGE-001 的阻塞**：`A/issues.md:14` 将问题定位为 `AgentTranscriptProjections.ts` summary 丢失 `usage.nativeCost`，`A/evidence.md:59` 的实际输出为 `savedCost=0.5`、`projectedCost=undefined`。因此 C 的 M13.c2/X05 仍只能标失败/阻塞；`C` 内 session/projection focused PASS 只证明形状，不能关闭该跨 owner 字段完整性问题。
- **D 的 unknown 边界**：`D/README.md:30-31,45` 和 `D/evidence.md:9,315-318` 记录 accepted EOF 可同时留下 operation `result_unknown` 与 Host error receipt，显式 unknown event 才走 typed unknown；`D-sidecar-unknown-failures.spec.ts` 仍为 8 tests、0 pass、8 fail。该证据用于说明阶段边界和 X12/M17 的 fail-closed 缺口，不能替代 C 对 TurnRunner、sidecar close 和 delivery owner 的验收，也不能把八项测试合同分歧当通过。
- **E 的相邻终态/资源边界**：E-01 至 E-14 的摘要在 `E/README.md:16`；E-12 的实时 failed 与 durable completed 见 `E/issues.md:125`，E-14 的同步 disposer 异常短路、误标 disposed 和保留 model stream 见 `E/issues.md:168-178`，E-06 的 durable gap 静默返回 completed 见 `E/evidence.md:323-335`。这些只能作为 C 对 unknown、durable/live 终态和资源释放的相邻边界引用，不能替代 C M17 owner 验收，也不在 C 重复建号。

因此本组 24 项问题仍全部 open；C 目标保持 active、进行中、未验收、未通过。相邻组的 deterministic、fixture、真实 provider 局部结果均不改变该状态。

## 2026-10-18 当前 checkout 复验续证

本轮先确认 branch 为 `standalone_alpha1_clean_1009`、HEAD 为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，再使用当前 worktree 的 `tsx` loader 复跑四个证据面。一次裸 `node` 直接加载 probe 因 Node 22 strip-only TypeScript 不支持 parameter property 而在导入阶段退出；未进入 probe、未产生产品行为结果，随后改用仓库既有 `node --import tsx` 方式完成有效复验。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-source-provenance-matrix.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-opaque-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs close-failure terminal-reentry sidecar-delivery-chain-cleanup
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/D-sidecar-unknown-failures.spec.ts
node docs/architecture/runtime-review-20261016/C/acp-wiring-probe.mjs
```

有效输出摘要：

- M11 matrix 六个 case（normal、replacement、injection、deletion、reorder、host-plugin-opaque）均完成；每个 case 的 provider/canonical/receipt body 与 provider identity 对齐，但 transformed case 仍输出 `completeness=complete`、`reconstructable=true`、`reasons=[]`。replacement/injection/deletion/reorder 保留原始 Context refs，host/plugin opaque 仍只保留 initial ref。
- M11 opaque probe 仍记录 `requestBuilt(original -> opaque built)`、`host.prepare(opaque built -> opaque prepared)`、`requestRouted(opaque prepared -> opaque routed)`；provider 和 canonical body 都是 `opaque routed`，sources 只有一个 initial Context ref，结果仍为 `complete/reconstructable=true/reasons=[]`。
- M17 probes 仍输出 `close-failure throw/ok-false outcome=resolved`、`terminal-reentry sends=2 closes=1`，以及 `streams=3 terminalEvents=3 deliveryChains=3 streamConnections=0 serveReturned=true serverDisposeMethod=false`。因此 close failure 未进入 unknown、终态后仍可重入发送、serve 返回后 delivery-chain map 仍保留。
- D unknown suite 仍为 `8 tests, 0 pass, 8 fail`；八项全部为 `Missing expected rejection`，期望 `AGENT_LOOP_RESULT_UNKNOWN`。这继续证明普通 Error 未跨越 TurnRunner unknown 边界，不把 typed unknown 的 20/20 正向控制误计为整体通过。
- ACP wiring probe 仍输出 `packageBins=[pilotdeck,pilotdeck-agent-loop-sidecar]`、`sourceHits=[src/mcp/client/McpClient.ts]`、`runtimeAdapter=false`、`stdioEntrypoint=false`、`dependency=false`；该唯一 source hit 仍是 MCP 的通用 JSON-RPC 文本，不构成 ACP adapter/server。

本轮只读取源码、运行 probe/test 并更新本目录证据；未修改生产代码、测试、构建产物或部署。上述结果继续支持 M11/X04、M17/X12 的失败结论，ACP 仍由前述 `runtimeAdapter=false`、`stdioEntrypoint=false`、`dependency=false` 清点约束，C 的 24 项问题全部保持 open。

## 2026-10-18 M17 正向控制与 ACP 入口复验

为区分明确 typed/期限路径与普通 Error 失败边界，本轮另复跑现有控制套件，并执行源码入口负向检查：

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/sidecar.spec.ts --test-name-pattern='result_unknown|terminal|deadline'
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/tcp-sidecar-transport.spec.ts --test-name-pattern='reconnect|restart|result_unknown|deadline|late host'
test ! -e src/cli/acp.ts && test ! -e src/cli/acp.js
node -e "const p=require('./package.json'); const bins=Object.keys(p.bin||{}); if (bins.some(x=>/acp/i.test(x))) process.exit(1); console.log(JSON.stringify({sourceEntrypoints:[],packageBins:bins}))"
```

输出为：

- sidecar typed/terminal/deadline 控制为 `20 tests, 20 pass, 0 fail`；覆盖显式 `RESULT_UNKNOWN`/`AGENT_LOOP_RESULT_UNKNOWN`、host timeout、终态 fencing 和停止继续执行。
- TCP reconnect/restart/deadline/late-host 控制为 `13 tests, 13 pass, 0 fail`；覆盖同进程重连、进程重启协调、pending host call replay、active deadline unknown 与迟到结果隔离。
- ACP 入口检查输出 `sourceEntrypoints=[]`、`packageBins=["pilotdeck","pilotdeck-agent-loop-sidecar"]`，没有 ACP bin 或 `src/cli/acp.*` 入口。

这些正向控制仍是 deterministic/local TCP 或源码负向清点，不能抵消同一 checkout 的 `D-sidecar-unknown-failures` `0/8`、close-failure `outcome=resolved`、terminal-reentry `sends=2` 和 delivery chains `3` 条反例；也不能替代标准 ACP client/stdin-stdout、真实 provider、跨重启生产账或部署验收。

ACP 直接关闭证据仍缺失：契约 `acp-integration-contract.zh.md:11-13,34-43,102-117,128-142` 要求标准 JSON-RPC 2.0 单行 stdin/stdout、`initialize`/`session/new`/`session/prompt`/`session/cancel`/`session/update`/`session/request_permission` 的 schema 与能力协商、Gateway 事件顺序和最终结算屏障，以及 failed/result_unknown/断连/取消的错误映射、MCP 隔离和 stop-accepting→drain→dispose。当前没有 adapter/server、标准 client 互操作、Gateway 集成或这些错误路径的运行证据；现有 Gateway/MCP/Module Protocol 只能作为相邻实现材料，不能关闭 ACP 接线门禁。

## 2026-10-18 M17/X12 failure-stage matrix

为避免把八个 failure mode 误归为同一种错误码预期，依据 `D/evidence.md:575-588` 的逐模式源码对照，并以当前 checkout 的 `D-sidecar-unknown-failures.spec.ts` `0/8` 复验结果交叉核对：

| 场景 | 到达阶段 | 当前外部结果 | C/X12 含义 |
| --- | --- | --- | --- |
| `recovered incomplete` | pre-execute recovery，未 accepted | 普通 recovery refusal，未发送 execute | 不应伪造 accepted unknown；仍需保持不可重做且可诊断 |
| `recovered unknown` | 已有 unknown 状态恢复，未发送新 execute | 普通 recovery refusal | 不应重做旧 operation；reconciler 缺失仍是 fail-closed 缺口 |
| `recovery unavailable` | `recover()` 抛错，未 accepted | 原始 ledger error | 不应改写为已接受的 unknown；宿主当前仍会归一化普通 error |
| `execute send failed` | execute 发送阶段，无 accepted `streamId` | 原始 send/transport error | 发送确认未知但尚无 accepted stream；需保留阶段事实，不能发布已知成功 |
| `acceptance lost` | execute 已发送但无 accepted response | acceptance/connection error | 不应进入 accepted-stream reconciliation；当前宿主仍会产生普通 error terminal |
| `reconciliation failed` | accepted stream、unknown 已记录，status reconcile 失败 | 原始 EOF/error，经 TurnRunner 变为普通 error terminal | 这是直接的 X12/M17 fail-closed 反例：不能把不确定副作用标为普通已知失败 |
| `unknown write failed` | unknown event 到达但 `resultUnknown()` 未可靠落盘 | 原始 durable-write error | 不能声称 operation 已持久为 `result_unknown`；需保留写入失败诊断 |
| `terminal write failed` | unknown 有 resolution，但 known terminal 写入失败 | 原始 terminal-write error | 已有 resolution 不能掩盖终态持久失败；不能统一改报 typed unknown |

源码边界为 `agentLoopSidecarClient.ts:604-650,703-742,1038-1055` 与 `TurnRunner.ts:320-329,924-927`：只有 accepted stream、unknown 已成功写入、reconciler 无 resolution 的路径构造 `AgentLoopResultUnknownError`；其它阶段保留各自原始错误。当前实现随后仍可能在宿主边界写入 `turn_failed`/error result，因此矩阵既不能把 0/8 当测试全错，也不能把它当 fail-closed 通过。关闭 X12/M17 仍需逐模式验证原 operation、ledger 状态、durable receipt、宿主事件和重连/重放行为一致，且 accepted unknown 无 resolution 时不得发布已知终态或重做执行。

## 2026-10-18 全量 model-boundary probe 复验

在当前 checkout 以 `env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs` 运行全部已登记 probe，exit=0。该命令没有修改 probe、生产代码、测试或构建产物；stderr 仅包含 SQLite/auto-compaction fixture 诊断。完整输出摘要如下：

| probe | 当前输出 | 对应边界 |
| --- | --- | --- |
| `prepared-generation` | `used=["new"]` | 已准备 invocation 在 replace 后热换实现，M12 generation 失败 |
| `close-failure` | throw/ok-false 均 `outcome=resolved` | close failure 未保留未知终态，X12/M17 失败 |
| `materialize-cancellation` | prepare 有 signal；materialize `hasAbortSignal=false` | M11/M12 物化取消丢失 |
| `budget-cancellation` | `evaluate_request_budget hasAbortSignal=false` | M13 budget 取消丢失 |
| `terminal-reentry` | `sends=2`, `closes=1` | 终态 preparation 可再次发送 |
| `judge-accounting` | `sends=2, staged=1, appended=1, attempts=1, knownCostUsd=0.3` | judge 请求缺 M12/M13 账 |
| `request-projection` | `sends=2, exactAuditBodies=true, sourceIsolated=true, separateRequestIds=2, contextUnchanged=true` | 正向 request/audit 隔离控制，不能覆盖 opaque mapping |
| `judge-cancellation` | `turnAborted=true, providerSignalAborted=false, preparation=resolved` | judge provider 未收到取消 |
| `expired-deadline` | 过期 deadline 仍 `sends=1`, `stream=resolved` | operation deadline 未执行 |
| `trace-roundtrip` | 三种查询均 `complete/reconstructable=true`, `providerLogs=1` | trace roundtrip 局部通过，不证明 source mapping |
| `auxiliary-accounting` | `sends=3`, `staged=2`, `appended=2`, `settlements=2`, provider `0.9` vs known `0.7` | auxiliary 调用漏账 |
| `retry-calibration` | assembled `actualInputTokens=30`，final attempt `20` | calibration 粒度错误 |
| `post-turn-model-accounting` | title/suggestion 两次发送，`hasInvocation=false`, `settled=0`, `staged=0`, `appended=0` | M18 候选调用绕过账 |
| `public-host-model-accounting` | `responseStatus=200`, `hasInvocation=false`, `staged=0`, `appended=0`, `settled=0` | public host 模型端口绕过账 |
| `invocation-storage-restart-dedup` | `lines=2`, 相同 `requestLogId` 重复 | 重启后 sink 去重失败 |
| `sidecar-delivery-chain-cleanup` | `streams=3`, `deliveryChains=3`, `streamConnections=0`, `serveReturned=true` | 终态 delivery chain 未清理 |
| `auto-compaction-cancellation` | `aborted=true`, `resultType=compacted`, `hasLateSummary=true` | 取消后迟到 summary 仍进入候选 |
| `context-source-projection` | contribution/runtime/memory/instruction/tool 均进入 preparation；取消返回原消息 | context/source 正向局部控制，不覆盖 opaque 变换 |
| child retry `stdio` / `tcp` | 各 `sends=2`, `staged=2`, `appended=2`, `hookCalls=1`, `attempts=1`, known `0.3`, response native `0.5` | 两种 sidecar transport 均复现 retry attempt 缺账 |

该全量运行把“已有正向局部控制”和“仍失败的 owner 边界”放在同一当前基线中，但不改变 M12/M13、X04/X05/X12 的失败状态；真实外部 provider、标准 ACP client、跨重启生产账和部署验收仍缺失。

## 2026-10-18 owner 直接对照续证

本轮重新读取当前 checkout 的关键 owner 实现，并将源码条件与前述 probe 输出逐项对照；没有把接口存在或局部 typed 控制当作通过。

- **M11 opaque 来源链**：`AgentLoopRequestPreparation.ts:61-77` 在 `requestRouted` 后仅快照 `frame.request`，随后写入 `request.canonical`；`provenance` 明确写出 opaque preparation/plugin mapping unavailable，`sources` 却仍来自当前 Context snapshot 的 `{messageId,version}`。`TraceStore.ts:196-206,237-254` 只验证 provider receipt identity、Context revision 和这些 refs 是否等于 Context snapshot refs，没有比较 canonical/provider `messages` 的内容，也没有把 `request.transformed` 的 opaque mapping 纳入完整性原因。当前 `m11-source-provenance-matrix.mjs` 六态仍全部得到 `complete/reconstructable=true/reasons=[]`，`m11-opaque-probe.mjs` 仍得到 `requestBuilt -> host.prepare -> requestRouted` 三层 opaque replacement、单一 initial ref 和同样的错误完整性结果。该链条直接支持 M11/X04 失败结论。
- **ACP 接线**：契约 `acp-integration-contract.zh.md:11-13,34-43,102-117,128-142` 要求标准 JSON-RPC 2.0 单行 stdin/stdout、initialize/session/prompt/cancel/update/permission 映射、错误/unknown/断连/取消处理、MCP 隔离及 stop-accepting→drain→dispose 验收。当前 `package.json:21-24` 只有 `pilotdeck` 与 `pilotdeck-agent-loop-sidecar`；`acp-wiring-probe.mjs` 输出 `runtimeAdapter=false`、`stdioEntrypoint=false`、`dependency=false`，唯一 source hit 是 MCP 通用 JSON-RPC 文本。故现有 Gateway/MCP/Module Protocol 不能计作 ACP adapter/server，标准 client/stdin-stdout 互操作仍无直接证据。
- **M17/X12 unknown 与 delivery owner**：`agentLoopSidecarServer.ts:397-420` 对普通异常发布 `agent.execute.failed/cancelled`，只有 `:462-483` 的显式 `sendResultUnknown` 发布 typed unknown；`TurnRunner.ts:320-329,924-927` 只把 `AgentLoopResultUnknownError` 或 `RESULT_UNKNOWN` 视为 unknown。`agentLoopSidecarServer.ts:648-671` 在 `enqueueStreamDelivery` 完成后仍把 promise 保留在 `streamDeliveryChains`，`serve()` 的 `:203-208` finally 只 detach 连接并等待 active executions，不删除终态 delivery chain。当前 `D-sidecar-unknown-failures.spec.ts` 仍为 `8 tests, 0 pass, 8 fail`，全为 `Missing expected rejection`；全量 probe 仍为 close throw/ok:false `outcome=resolved`、terminal re-entry `sends=2`、`deliveryChains=3, streamConnections=0`。这组源码与运行结果共同证明 unknown fail-closed、close confirmation 和终态 cleanup 尚未闭合。

本轮只追加本目录文档证据；未修改生产代码、测试、构建产物、共享 `dist` 或部署。上述三条边界仍需真实 provider、标准 ACP client、跨重启 durable receipt/账及部署级证据，C 组保持 active、未验收、未通过。

## 2026-10-18 M11 correlation trace mode 复验

为补齐 snapshot trace 之外的观察模式，本轮新增并运行只读 probe：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-correlation-mode-probe.mjs
```

exit=0；probe 使用真实 `AgentLoop`、`RuntimeObservation`、`JsonlRuntimeTraceSink(..., "correlation")`、`TraceStore.queryRuntimeTrace`、临时 invocation JSONL sink 和 fake model provider，实际变换顺序仍为：

```text
requestBuilt: original -> opaque-built
host.prepare: opaque-built -> opaque-prepared
requestRouted: opaque-prepared -> opaque-routed
```

有效输出的关键字段为：

```json
{
  "traceMode": "correlation",
  "canonicalKeys": ["contextId", "logicalCallId", "provenance", "revision", "sources"],
  "canonicalBodyPresent": false,
  "providerReceiptBody": [{"role":"user","content":[{"type":"text","text":"opaque-routed"}]}],
  "completeness": "complete",
  "reconstructable": false,
  "reasons": ["canonical_snapshot_missing", "context_snapshot_missing:<contextId>", "context_chain_broken:<contextId>", "snapshots_disabled"]
}
```

这证明 correlation 模式会按设计移除 canonical request body，同时保留 provider receipt body、provider identity 和 opaque transformation 顺序；`complete` 在此模式下不等于可重建，`reconstructable=false` 才是可用边界。它不能修复 snapshot 模式下 M11 opaque replacement 被错误标记为 `complete/reconstructable=true` 的问题，也不能作为完整来源映射或真实 provider 验收。新增 probe 仅在 C 目录，生产代码、测试、构建和部署均未修改。

## 2026-10-18 ACP stdio 直接互操作负向复验

为区分“没有 ACP 接线”的源码清点与真实 stdin/stdout 行为，本轮新增并运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/acp-stdio-interoperability-probe.mjs
```

probe 将标准 ACP 单行请求直接送入当前 `AgentLoopSidecarServer.serve()`：

```json
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":1,"clientCapabilities":{},"clientInfo":{"name":"probe","version":"1"}}}
```

exit=0，但返回的是 Module Protocol 错误而不是 ACP JSON-RPC response：

```json
{
  "kind": "error",
  "code": "INVALID_KIND",
  "message": "Module message kind is invalid.",
  "retryability": "unsafe",
  "jsonRpcResponse": false,
  "acpInitializeAccepted": false
}
```

该输入未启动 sidecar execution；它直接证明现有 stdio server 只接受 Module Protocol `kind` 消息，不能与标准 ACP `initialize` client 互操作。该负向结果与 `acp-wiring-probe.mjs` 的无 adapter/bin/dependency 清点一致，并进一步确认 ACP 的标准入口、Gateway 映射、错误/取消路径仍未实现或验收。它不替代完整 ACP session/prompt/permission/MCP 隔离和停止排空测试；C 仍未通过。

## 2026-10-18 M17 ordinary Error wire 复验

为独立验证已 accepted 执行的普通错误映射，本轮新增并运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-ordinary-error-wire-probe.mjs
```

probe 使用真实 `AgentLoopSidecarServer`、内存 stdio、已保持打开的连接和一个在第一次迭代即抛出普通 `Error("provider connection lost after acceptance")` 的 fake loop。有效输出为：

```json
{
  "accepted": {"ok": true, "streamId": "<streamId>"},
  "final": {"eventType": "agent.execute.failed", "outcome": "failed", "error": {"message":"provider connection lost after acceptance"}},
  "finalCount": 1,
  "hasResultUnknown": false
}
```

这条 wire 证据确认：执行已被接受后，普通 Error 仍被 sidecar 发布为一个已知 `failed` 终态，而不是 `agent.execute.result_unknown`；它与 `TurnRunner.ts:320-329,924-927` 的普通错误归一化和 D unknown `0/8` 结果一致。首次尝试在输入立即 EOF 时没有收到 final event，原因是连接先 detach，不能作为普通 Error 映射证据；修正版保持连接直到 final，再正常结束。该 probe 未触碰生产代码、测试或部署，仍不证明 accepted side-effect 的 durable receipt/reconciliation 已正确。

## 2026-10-18 M17 close error visibility 复验

为把 close failure 从全量 probe 摘要扩展为 host model port 的实际调用序列，本轮新增并运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-close-error-visibility-probe.mjs
```

probe 使用 `createHostModelInvokerPort`、pull stream 和失败的 `close_stream` response。有效输出为：

```json
{
  "calls": [
    {"operation":"prepare"},
    {"operation":"stream_next"},
    {"operation":"close_stream","recordFailure":false}
  ],
  "iteratorResult": {"done":true},
  "closeErrorVisible": false,
  "unknownOutcomeVisible": false
}
```

close response 实际为 `ok:false / outcome=failed / code=CLOSE_DISCONNECTED`，但 adapter 在 `recordFailure:false` 的调用上 `.catch(() => undefined)`，因此上层 iterator 正常结束且没有 close error 或 unknown 标记。该结果直接支持 X12/M17 close confirmation 缺口；它不证明远端 stream 已排空，也不能由本地 iterator 完成推导出 provider 终态。生产代码、测试、构建和部署均未修改。

## 2026-10-18 M17 replay retention 与连接清理分离复验

为区分连接 detach、delivery-chain map 和进程内 replay store 的生命周期，本轮新增并运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-replay-after-serve-probe.mjs
```

probe 使用启用 streaming resume/ack 的真实 `AgentLoopSidecarServer`，执行一个正常 completed turn，随后关闭 stdin、等待 `serve()` 返回，再用原 binding 查询 server-owned `SidecarStreamReplayStore`。输出为：

```json
{
  "accepted": true,
  "finalOutcome": "completed",
  "serveReturned": true,
  "streamConnections": 0,
  "deliveryChains": 1,
  "replayAfterServe": true,
  "replayedEvents": 2,
  "replayedFinal": true
}
```

这证明 `serve()` 返回只清理 connection；终态 delivery chain 仍留在 map，进程内 replay store 也仍可按旧 binding 重放含 final 的事件。`SidecarStreamReplayStore` 的 TTL 是进程本地有界 retention，不是 durable operation/receipt；因此该结果既支持终态 cleanup 未闭合，也明确不能被误读为跨重启恢复或持久提交证明。真实 provider、进程重启后的 replay、ACK/TTL 竞态仍缺直接验收。

## 2026-10-18 M11 direct snapshot trace probe

为把 `request.transformed` 记录、canonical request、provider attempt 和 invocation receipt 放在同一次真实 AgentLoop source-TS 运行中直接对照，本轮新增并运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-direct-trace-probe.mjs
```

exit=0。probe 使用 snapshot `JsonlRuntimeTraceSink`、`queryRuntimeTrace`、`JsonlInvocationLogSink` 与 fake model provider，读取临时目录中的原始 trace JSONL 和 invocation JSONL。有效输出的关键字段为：

```json
{
  "transformed": [
    {"transformation":"normalize-assistant","hasSources":true},
    {"transformation":"context-preparation","mapping":"unavailable","hasSources":false},
    {"transformation":"request-policy-and-media","mapping":"unavailable","hasSources":false}
  ],
  "canonical": {"messageText":"canonical","sources":[{"messageId":"<initial>","version":1}]},
  "provider": {
    "requestLogId":"log","requestId":"request","attempt":1,
    "logicalCallId":"s:t:model:1","messageText":"provider-only"
  },
  "trace": {"completeness":"complete","reconstructable":true,"reasons":[]}
}
```

`provider.attempt.started` 与 receipt 的 `requestLogId`、`requestId`、`attempt`、`logicalCallId` 均一致；但 provider receipt body 被故意设置为不同于 canonical 的 `provider-only`。因此当前 `TraceStore` 的 identity join 成功并不证明 request body 可重建：transformed 记录只有两类后续变换明确写出 `mapping=unavailable`，canonical 仍只带初始 Context ref，body 不一致也没有进入 `reasons`。该 probe 是 deterministic/fake-provider 证据，不是外部 provider、跨重启或部署验收；它只收紧 M11/X04 的失败结论，没有修改生产实现。

## 2026-10-18 M11 normalize source map probe

为把 M11 变换链中唯一已有明确 mapping 的 normalize 层单独核对，本轮新增并运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-normalize-source-map-probe.mjs
```

exit=0。输入包含 user、两个相邻 assistant、一个空 assistant、一个带 tool call 的 assistant 和一个后续 assistant。输出为 4 条消息，source indices 为 `[[0],[1,2,3],[4],[5]]`：相邻 assistant 与中间空 assistant 合并并保留 `[1,2,3]`，tool-call assistant 阻止跨边界合并。该正向 probe 证明 normalize 层的 index mapping 与自身 output body 一致；它不能外推到后续 context preparation、host materialize、plugin routing 或 provider receipt，因为这些记录仍是 `mapping=unavailable` 或 opaque。

## 2026-10-18 ACP stdio method matrix probe

为把 ACP 接线的负向证据从单个 `initialize` 请求扩展到标准生命周期入口，本轮新增并运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/acp-stdio-method-matrix-probe.mjs
```

exit=0。probe 在同一条 stdio 连接依次发送标准 ACP `initialize`、`session/new`、`session/prompt`、`session/cancel` 和 `session/update` JSON-RPC 请求；现有 `AgentLoopSidecarServer.serve()` 对 5 个请求全部返回 Module Protocol 错误 `kind=error/code=INVALID_KIND`，没有任何带 `jsonrpc` 或原始 request `id` 的响应，也没有进入执行 factory。该结果证明当前入口不是只缺少 initialize 映射，而是没有 ACP 生命周期 dispatcher；它补强了 `acp-wiring-probe.mjs` 的 package/source 清点和单请求互操作反例。该 probe 仍不代替未来真实 Gateway、permission、MCP 隔离、断连/取消和 stop-accepting→drain→dispose 验收。

## 2026-10-18 M17 terminal cleanup matrix probe

为验证终态 delivery-chain 清理缺口不依赖单一 completed case，本轮新增并运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-terminal-cleanup-matrix-probe.mjs
```

exit=0。probe 为 `completed`、普通 Error `ordinary-failed` 和 typed `result-unknown` 各创建独立的 `AgentLoopSidecarServer`，在同一连接中完成 hello、execute、final、serve 返回和旧 binding replay。三个 case 均得到 `accepted=true`、`streamConnections=0`、`deliveryChains=1`、`replayAfterServe=true`、`replayedFinal=true`；final outcome 分别为 `completed`、`failed`、`result_unknown`。

该矩阵把连接 detach 与终态 delivery/replay 生命周期的分离从单一正常 case 扩展到普通失败和明确 unknown：三种终态都留下 delivery-chain 条目并可在 `serve()` 返回后按旧 binding 重放 final。它支持 M17/X12 的 cleanup 屏障缺口，但不把进程内 replay 当作 durable receipt，也不替代跨重启、真实 provider、close confirmation 或 host reconciliation 验收。

## 2026-10-18 续审回归与范围核对

本轮对新增和既有负向证据重新运行，均未修改生产代码、测试、构建产物或部署：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/acp-stdio-method-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-direct-trace-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-normalize-source-map-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-opaque-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-correlation-mode-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-source-provenance-matrix.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-terminal-cleanup-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-ordinary-error-wire-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-close-error-visibility-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-replay-after-serve-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-observation-replay-after-serve-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-ack-ttl-cleanup-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/acp-wiring-probe.mjs
```

上述筛选清单中的十三个 probe 均 exit=0；本轮另新增的 pending-call disconnect probe 也单独 exit=0。当前关键值仍为：ACP method matrix `5/5 INVALID_KIND`、ACP wiring `runtimeAdapter=false/stdioEntrypoint=false/dependency=false`；M11 normalize source map 为 output `4`、indices `[[0],[1,2,3],[4],[5]]`；M11 direct trace 的 canonical/provider body 分别为 `canonical`/`provider-only` 但 `complete/reconstructable=true`；source provenance matrix 六态均 `complete/reconstructable=true/reasons=[]`；M17 terminal matrix 三种终态均 `streamConnections=0/deliveryChains=1/replayAfterServe=true/replayedFinal=true`；observation replay 为 `observationReplays=1/ended=true`；ACK/TTL probe 为 `ackOk=true/replayAfterTtl=false/CURSOR_EXPIRED` 但 `deliveryChains=1`；ordinary Error wire 仍为 `agent.execute.failed` 且 `hasResultUnknown=false`；close probe 仍为 `recordFailure=false/iterator done/closeErrorVisible=false/unknownOutcomeVisible=false`。

补跑当前 unknown 套件：

```sh
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/D-sidecar-unknown-failures.spec.ts
```

exit=1；8 tests、0 pass、8 fail、0 cancelled/skipped。八个 failure mode 均为 `Missing expected rejection`，期望错误码为 `AGENT_LOOP_RESULT_UNKNOWN`；这与 typed/期限正向控制通过的边界相分离，不把测试失败误报成环境通过。所有 C `.mjs` 通过 `node --check`，`git diff --check -- docs/architecture/runtime-review-20261016/C` 通过，C 目录问题标题仍为 24 个 `[P*]`。因此本续审只增加了负向证据密度，未关闭任何问题，C 组仍 active、未验收、未通过。

## 2026-10-18 M17 observation replay after serve probe

为补齐 runtime observation replay 与 business delivery 生命周期的关系，本轮新增并运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-observation-replay-after-serve-probe.mjs
```

exit=0。启用 `runtimeObservation: 1` 后执行 completed stream，`serve()` 返回时输出为 `streamConnections=0`、`deliveryChains=1`、`observationReplays=1`、`observationReplayRetained=true`、`observationReplayEnded=true`；同一旧 binding 的 business replay 仍可取 final。该结果证明 observation replay、business replay 和 delivery chain 都有各自的终态 retention；当前 server 只按 64 条 ended observation replay 做容量淘汰，没有与 connection detach 共享统一释放屏障。它是有界的进程内 retention 证据，不证明无限内存泄漏、durable observation 或跨重启恢复，不能替代真实 provider/deployment 验收。

## 2026-10-18 M17 ACK/TTL cleanup probe

为验证 replay 过期或 ACK 后是否会触发 delivery-chain 清理，本轮新增并运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-ack-ttl-cleanup-probe.mjs
```

exit=0。probe 注入 `ttlMs=10` 和可控时钟，执行 completed stream 后通过 Module Protocol `ack` 确认 final sequence；ACK 后 replay 查询成功但返回 0 个事件。将时钟推进超过 TTL 后，`SidecarStreamReplayStore.resume()` 返回 `CURSOR_EXPIRED`，而同一 server 的 `streamConnections=0`、`deliveryChains=1`、`serveReturned=true`。该结果把 business replay 的 ACK/TTL 终态与 delivery-chain retention 分开证明：replay 已不可用并不代表 server 已释放 delivery chain。它是 deterministic/source-TS 证据，不证明无限内存泄漏、durable receipt 或跨重启恢复。
## 2026-10-18 M17 pending module-call disconnect probe

为验证 sidecar 断连时 host-owned `module_call` 的 pending promise 是否由 `serve()` 关闭路径拒绝/清理，本轮新增并运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-pending-call-disconnect-probe.mjs
```

exit=0。probe 使用 source-TS `AgentLoopSidecarServer` 和两个内存 stdio 连接：第一连接在收到 `module_call` 后结束输入，第二连接用第一连接的 binding 执行同进程 `resume`，回放并回复原请求。有效输出为：

```json
{
  "accepted": true,
  "replayedModuleCall": true,
  "firstServeReturnedBeforeResume": false,
  "pendingCallsAfterDisconnect": 1,
  "pendingCallsAfterResume": 0,
  "finalOutcome": "completed",
  "firstServeReturned": true,
  "secondServeReturned": true,
  "streamConnections": 0
}
```

这证明 `callModule()` 的发送失败会保留 pending promise，连接断开时 `serve()` 的 finally 只 detach stream connection，不主动 reject/清理该 pending call；首个 `serve()` 只有在 resume 回放并收到同一 module-call response 后才完成。它支持 M17/X12 的断连排空缺口，但同进程 resume 是设计中的释放路径，不能据此宣称跨进程 durable pending state、无限阻塞或真实 provider 终态；真实 provider、进程重启和部署仍未验证。

## 2026-10-18 active 续审门禁复跑

恢复 active 后重新执行以下门禁，未修改生产代码、测试、构建产物、共享 `dist` 或部署：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-pending-call-disconnect-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-ack-ttl-cleanup-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/acp-stdio-method-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/acp-permission-direction-probe.mjs
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/sidecar.spec.ts tests/agent/modules/tcp-sidecar-transport.spec.ts --test-name-pattern='resume|reconnect|restart|pending module|deadline|ack|identity|terminal'
env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/D-sidecar-unknown-failures.spec.ts
```

结果分层如下：

- pending-call probe exit=0，但 `firstServeReturnedBeforeResume=false`、`pendingCallsAfterDisconnect=1`；同进程 resume 后才 `pendingCallsAfterResume=0`、`finalOutcome=completed`、`streamConnections=0`。
- ACK/TTL probe exit=0；ACK 后 replay 无事件，TTL 后为 `CURSOR_EXPIRED`，同时 `deliveryChains=1`、`streamConnections=0`。
- 完整 `model-boundary-probes.mjs` exit=0 仅表示各 probe 的既定断言复现；materialize/budget/judge cancellation、expired deadline、retry calibration、辅助/public-host accounting、restart dedup、delivery cleanup 和 auto-compaction late summary 仍输出既有失败值。
- ACP method matrix exit=0 但 5/5 方法均返回 Module Protocol `INVALID_KIND`，没有 JSON-RPC `id/result/error`。
- ACP permission-direction probe exit=0；将契约中的 agent→client `session/request_permission` 反向作为 client request 送入现有入口，得到 `INVALID_KIND` 且无 JSON-RPC response。这个结果只证明现有入口没有通用 ACP dispatcher；由于请求方向相反，不能把它当作权限事件桥的正向或完整负向互操作证据。真实 agent→client permission event、Gateway approval bridge 和取消/迟到答复仍未验收。
- stdio/TCP 正常 resume/reconnect/restart/deadline/ACK/identity 子集为 33/33 pass；这只覆盖 deterministic/local lifecycle。
- `D-sidecar-unknown-failures.spec.ts` 为 8 tests、0 pass、8 fail，均为缺少期望的 `AGENT_LOOP_RESULT_UNKNOWN` rejection。

因此本次复跑只增加负向证据密度；24 项问题仍全部 open，C 组继续 active、未验收、未通过。没有真实外部 provider、标准 ACP client/Gateway 集成、跨重启生产 durable accounting、nsjail 或部署级验收证据。

## 2026-10-18 M11 opaque 来源链复跑

为确认恢复 active 后 M11/X04 的来源链反例仍与当前 checkout 一致，本轮重新运行 `m11-source-provenance-matrix.mjs`、`m11-opaque-probe.mjs`、`m11-correlation-mode-probe.mjs`、`m11-direct-trace-probe.mjs` 和 `m11-normalize-source-map-probe.mjs`，五个 probe 均 exit=0。

- source provenance matrix 的 normal、replacement、injection、deletion、reorder、host/plugin opaque 六态仍全部输出 `completeness=complete`、`reconstructable=true`、`reasons=[]`；变换后的 provider/canonical/receipt body 与 sources 不匹配时没有 fail-closed。
- opaque probe 仍记录 `requestBuilt: original -> opaque built`、`host.prepare: opaque built -> opaque prepared`、`requestRouted: opaque prepared -> opaque routed`；provider、canonical、receipt body 为 `opaque routed`，sources 仍只有 initial Context ref。
- direct trace probe 仍显示 canonical body=`canonical`、provider receipt body=`provider-only`，identity join 全部一致，但 TraceStore 仍返回 `complete/reconstructable=true/reasons=[]`；context preparation 与 request policy/media mapping 继续为 `unavailable`。
- correlation mode 按其设计移除 canonical body，返回 `reconstructable=false` 并带 `canonical_snapshot_missing`、`snapshots_disabled` 等原因；这不能修复 snapshot 模式的 opaque provenance 错误。
- normalize source map 正向控制仍为 6 输入→4 输出，source indices 为 `[[0],[1,2,3],[4],[5]]`；它只证明 normalize 层 mapping，不能外推到后续 preparation、plugin routing 或 provider receipt。

这些是 deterministic/source-TS 与 fake provider 证据，不是真实 provider、跨重启、标准 ACP 或部署验收；M11/X04 失败结论保持不变。

## 2026-10-18 真实 provider opaque 来源链复验（M11/X04 局部）

本轮复用 B 组 `reproduce-request-source.md` 的临时 SSH 转发命令，连接 `jinan40` 上的真实 vLLM Qwen3.5-27B：

```sh
sed -n '9,85p' docs/architecture/runtime-review-20261016/B/reproduce-request-source.md \
  | node --import tsx --input-type=module
```

真实 HTTP 请求返回 `status=200`，单次 HTTP、单 terminal，AgentLoop outcome 为 `success`。请求阶段依次记录：

```text
requestBuilt -> Context original
host.prepare -> Reply only B_X04_PREPARED.
requestRouted -> Reply only B_X04_ROUTED_OK.
provider request body -> Reply only B_X04_ROUTED_OK.
```

独立 reader 进程读取同一 trace/invocation sink，返回 `completeness=complete`、`reconstructable=true`，canonical/provider identity 一致；但 canonical `sources` 仍只指向 initial Context ref，而 provider body 与 Context source 不一致。reader、SSH 和临时目录均清理成功（`reader=0`、`ssh=0`）。这是真实 provider 下的局部 opaque 来源链反例，证明真实请求已穿过 replacement，但不能证明逐输出 source mapping、sidecar/ACP、跨重启 durable receipt 或部署验收；M11/X04 仍失败。

## 2026-10-18 Gateway permission round-trip 局部复验

```sh
env -u NODE_OPTIONS node --import tsx --test tests/gateway/permission-roundtrip.spec.ts
```

结果为 `4 tests pass`，覆盖 local Gateway allow、timeout/late answer、pre-session grant 和 permission mode recreation。期间 session-title provider fetch 失败并降级，但测试仍通过。该套件是 deterministic/local Gateway 模型，不是真实 provider、标准 ACP client、agent→client `session/request_permission` 事件往返或部署验收；因此只补充 permission owner 的局部正向证据，不能关闭 ACP/Gateway bridge 缺口。

## 2026-10-18 durable accounting 与部署门禁复核

重新只运行 restart-dedup probe：

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs \
  invocation-storage-restart-dedup
```

输出仍为：

```json
{"probe":"invocation-storage-restart-dedup","lines":2,"requestLogIds":["request-log","request-log"],"pending":[]}
```

两个独立 `JsonlInvocationLogSink` 实例在同一 storage root 中追加相同 `requestLogId`，重启后仍写出两行；进程内 `appended` Set 没有提供跨重启去重。该结果保持 M13.b.2/X05 durable accounting 失败，未启动真实 provider 或生产存储服务。

部署只读门禁结果：`appctl` 不存在；`kubectl config current-context` 未设置 context；`kubectl cluster-info` 连接默认 `localhost:8080` 被拒绝。没有可用集群或 Infra CLI，因此没有部署级运行、发布、迁移或线上 provider/ACP 验收证据；本轮未安装、登录、发布或修改远程环境。

真实 provider 的单 turn、local Gateway permission 的 `4/4` 和 restart-dedup 的负向结果均为局部证据。它们不改变当前 24 项 `[P*]` 全部 open、C 组 active、未验收、未通过的结论；真实 ACP/Gateway permission bridge、完整 provider accounting、跨重启 durable accounting、M17 unknown/close cleanup 和部署门禁仍未闭合。

在该历史恢复 checkpoint，probe 清单当时共 17 个 `.mjs` 文件（README 链接逐一对应），在当时 checkout 均以 `env -u NODE_OPTIONS node --import tsx ...` exit=0；其中 `model-boundary-probes.mjs` 输出的失败值、M11 opaque/provenance 的错误完整性结果、ACP `INVALID_KIND` 结果和 M17 close/cleanup 反例均按各 probe 自身断言保留。该段是历史时点记录；当前目录清单以 README 和当前文件系统为准。这里的 exit=0 只表示 probe 成功复现预期当前行为，不表示 M12/M13、X04/X05/X12 门禁通过。

## 2026-10-18 当前 checkout 复跑：真实 provider receipt / ACP / M17

本轮在当前 `44440c9fd` checkout 重跑真实 provider 来源 probe：

```sh
sed -n '9,85p' docs/architecture/runtime-review-20261016/B/reproduce-request-source.md \
  | node --import tsx --input-type=module
```

本次实际输出为 HTTP `200`、单次 HTTP、单 terminal、AgentLoop `success`，并记录了：

```text
requestBuilt: B_X04_CONTEXT_ORIGINAL -> Reply only B_X04_BUILT.
host.prepare: Reply only B_X04_BUILT. -> Reply only B_X04_PREPARED.
requestRouted: Reply only B_X04_PREPARED. -> Reply only B_X04_ROUTED_OK.
provider body: Reply only B_X04_ROUTED_OK.
requestLogId=002f753a-69d2-4510-a771-29c9bb84397d
requestId=27e5c0e5-bd8a-4256-a7fa-15f00a723b18
attempt=1, outcome=success
```

独立 reader 为 `pid=48269`，父进程为 `pid=48252`，均正常退出；SSH 与临时目录清理结果为 `reader=0, ssh=0`。reader 返回 `completeness=complete`、`reconstructable=true`、`reasons=[]`，但 canonical source 仍只有 initial Context ref，且 provider body 与初始 Context 不同。该 invocation receipt 投影只有 identity、request body、attempt、outcome 等字段，没有持久 usage/cost 字段；真实 provider 单 turn 因而只加强 M11/X04 来源链反例，不能关闭 M13/X05 usage/accounting。

随后重跑 ACP 与 M17 负向 probes：

```sh
for f in acp-wiring-probe.mjs acp-stdio-interoperability-probe.mjs \
  acp-stdio-method-matrix-probe.mjs acp-permission-direction-probe.mjs; do
  env -u NODE_OPTIONS node --import tsx "docs/architecture/runtime-review-20261016/C/$f"
done
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-ordinary-error-wire-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m17-close-error-visibility-probe.mjs
```

- ACP wiring 仍为 `runtimeAdapter=false`、`stdioEntrypoint=false`、`dependency=false`；`initialize`、`session/new`、`session/prompt`、`session/cancel`、`session/update` 五个标准方法全部返回 Module Protocol `INVALID_KIND`，没有 JSON-RPC response。将 `session/request_permission` 从 client 方向送入也只得到 `INVALID_KIND`；probe 明确这不能证明 agent→client permission event bridge。
- M17 ordinary-error probe 仍为 accepted execution 后单一 `agent.execute.failed/outcome=failed`，`hasResultUnknown=false`。
- M17 close probe 仍显示 `prepare → stream_next → close_stream`，close 返回 `recordFailure=false`，iterator `{done:true}`，`closeErrorVisible=false`、`unknownOutcomeVisible=false`。

这些当前 checkout 的运行结果与既有问题 owner 一致：真实 provider、标准 ACP/Gateway permission bridge、provider usage/accounting、跨重启 durable accounting、M17 unknown/close cleanup 和部署门禁仍未闭合；24 项 `[P*]` 继续全部 open，C 组保持 active、未验收、未通过。

本轮并行复跑的其余门禁输出也已核对：`tests/gateway/permission-roundtrip.spec.ts` 为 `4 tests, 4 pass, 0 fail`，但日志显示 session-title provider fetch failed 后降级；restart-dedup 仍为两行相同 `requestLogId`；`kubectl config current-context` 报 `current-context is not set`，`kubectl cluster-info` 对 `localhost:8080` 报 connection refused，且环境中没有 `appctl`。这些是当前环境的直接输出，继续作为局部 permission、durable accounting 失败和 deployment unavailable 证据。

## 2026-10-18 真实 provider usage / receipt 对照（M13/X05 局部）

为区分“真实 provider 没有返回 usage”与“receipt 丢失 usage”，本轮用临时 SSH 转发直接调用同一 Qwen3.5-27B 流式端点，并从 invocation receipt 的 `responseBody` 按 SSE `data:` 帧解析：

```text
outcome=success
responseComplete=true
frames=9
last choice finish_reason=stop
responseHasUsageFrame=false
recordHasUsage=false
recordHasCost=false
SSH cleanup: exit=0
```

9 个完整 SSE frame 的结构键均为 `choices/created/id/model/object`（首帧另含 `prompt_token_ids`），没有 `usage`；`[DONE]` 帧正常存在。对应 `JsonlInvocationLogSink` 记录包含 `requestLogId`、`requestId`、`attempt=1`、`responseBody`、`responseComplete=true` 和 `outcome=success`，但 `InvocationLogRecord` 没有 `usage`、`nativeCost` 或 `costUsd` 字段。前一轮真实 provider 请求仍为 HTTP `200`、单 terminal；本轮只新增 usage/receipt 对照，不记录完整模型文本。

该结果是当前真实 vLLM/Qwen 路径的局部负向证据：provider response 没有可归一化的 usage，且 invocation receipt schema 也不持久 usage/cost，因此不能证明所有 provider 都会缺 usage，也不能把响应缺 usage 当作业务结算完成。M13/X05 仍缺真实 provider usage、attempt-level settlement 和跨重启 durable accounting 的闭合证据。

## 2026-10-18 真实 provider 非流式 usage 与 invocation receipt 对照

为验证缺口是否只发生在流式响应，本轮通过同一 SSH 转发调用 `complete()` 非流式 Qwen3.5-27B：

```text
result.usage = { inputTokens: 21, outputTokens: 7, totalTokens: 28 }
raw response.usage = { prompt_tokens: 21, completion_tokens: 7, total_tokens: 28 }
receipt: attempt=1, outcome=success, responseComplete=true
receipt.responseBody keys = id/object/created/model/choices/service_tier/
  system_fingerprint/usage/prompt_logprobs/prompt_token_ids/kv_transfer_params
receipt recordHasUsage=false, recordHasCost=false
SSH cleanup: exit=0
```

这次调用证明真实 provider 和 `complete()` 结果层都产生了相同的 token usage，但 `JsonlInvocationLogSink` 的同一 invocation receipt 没有保存 usage、native cost 或 costUsd。它是 M13.b/X05 的直接真实 provider 计账反例：不能从 result usage 或原始 response 反推权威 durable attempt accounting；该 receipt 还受已有跨重启 requestLogId 去重失败影响。它不声称所有 provider 的价格/usage 语义相同，也不关闭真实 retry、取消和跨重启 settlement 缺口。

## 2026-10-18 真实 provider stream retry attempt 复验（M12/M13/X05 局部）

为补 attempt-level 证据，保留同一真实 vLLM endpoint，仅让第一条 transport 返回不完整 SSE，第二条请求继续发送到真实 Qwen3.5-27B：

```text
fetchCalls=2
eventTypes=request_started,message_start,text_delta,
  request_started,message_start,text_delta...,message_end
attempt=1: outcome=incomplete, responseComplete=false, responseBytes=53
attempt=2: outcome=success, responseComplete=true, responseBytes=1831
attempt=1/2: hasUsage=false, hasCost=false
result usage events: []
SSH cleanup: exit=0
```

两个 attempt 均有不同的 `requestLogId`，第二个 attempt 的 provider 请求是真实 Qwen HTTP；最终 stream 成功，但没有 canonical usage event，两个 invocation receipt 也都没有 usage、nativeCost 或 costUsd。该 probe 只在第一请求使用受控不完整响应来触发已有 stream retry，不能证明真实网络故障的重试行为；它仍直接证明当前 retry receipt 与 M13 attempt settlement 没有持久 usage/cost 关联。M12/M13/X05 继续未通过。

## 2026-10-18 真实 Gateway → Qwen → permission round-trip（M12/M13/X05 局部）

本轮用临时 `pilotHome` YAML 配置、真实 SSH 转发的 Qwen3.5-27B 和一个仅用于审计的 `audit_tool`，通过 Gateway 实际提交一轮：

```text
model_request_started: audit/Qwen3.5-27B          # first model call
tool_call_started: audit_tool
permission_request: 1
permissionDecide(allow): delivered=true
tool_call_finished: ok=true
model_request_started: audit/Qwen3.5-27B          # second model call after tool result
turn_completed
toolCalls=1
```

在 Gateway 退出前读取临时 invocation JSONL，得到两条真实 provider receipt：

```text
receipt 1: attempt=1, outcome=success, responseComplete=true,
          hasUsage=false, hasCost=false, caller=agent
receipt 2: attempt=1, outcome=success, responseComplete=true,
          hasUsage=false, hasCost=false, caller=agent
JSONL files=2; permission requests=1; tool executions=1
SSH cleanup: exit=0
```

这是真实 provider 与 Gateway permission 的联合局部证据：Gateway 的 `permission_request → permissionDecide(allow) → tool result → second model request` 链条实际成立，但两次模型调用的 durable invocation receipt 都没有 usage/cost 字段，且没有跨调用的权威 settlement linkage。它不能替代标准 ACP permission event、真实 deny/timeout/late-answer、真实网络 retry、跨重启 receipt 或部署验收；M12/M13/X05 仍未通过。

## 2026-10-18 真实 Gateway permission deny / timeout 对照

在同一临时 `pilotHome`、真实 Qwen3.5-27B 和 `audit_tool` 装配下，分别运行显式 deny 与 1.2 秒 permission timeout：

```text
deny:
  model_request_started=2
  permission_request=1
  permissionDecide(deny).delivered=true
  permission_denied=1
  toolCalls=0
  tool_call_finished(ok=false)
  turn_completed
  invocation receipts=2, each attempt=1/outcome=success/
    responseComplete=true/hasUsage=false/hasCost=false

timeout:
  model_request_started=2
  permission_request=1
  no host decision before 1200ms
  permission_denied=1
  toolCalls=0
  tool_call_finished(ok=false)
  turn_completed
  invocation receipts=2, each attempt=1/outcome=success/
    responseComplete=true/hasUsage=false/hasCost=false

SSH cleanup: exit=0
```

这两条真实 provider 对照证明 Gateway 的 deny 和 timeout 都阻止工具执行，并把 permission-denied 结果交给第二次真实模型请求；它们补足了 allow 之外的 Gateway permission 终态，但没有证明标准 ACP `session/request_permission` agent→client 事件、断线后的待答复恢复、跨进程 durable permission state 或真实部署。两次调用链的 receipt 仍没有 usage/cost，M13/X05 durable settlement 结论不变。

## 2026-10-18 真实 WebSocket Gateway permission allow（M12/M13/X05 局部）

为补上 in-process 之外的 Gateway transport，本轮用真实 `startGatewayServer`、`GatewayWsClient` 和 `RemoteGateway`，通过 loopback WebSocket wire 连接同一真实 Qwen3.5-27B Gateway：

```text
wsUrl=ws://127.0.0.1:<ephemeral>/ws
model_request_started: audit/Qwen3.5-27B       # first call
permission_request: audit_tool
wire permission_decide: delivered=true
tool_call_finished: ok=true
model_request_started: audit/Qwen3.5-27B       # second call
turn_completed
permissionRequests=1, toolCalls=1
```

Gateway 关闭前读取的 invocation JSONL 有两条真实 provider receipt，均为 `attempt=1/outcome=success/responseComplete=true/hasUsage=false/hasCost=false/caller=agent`；SSH cleanup 为 `exit=0`。这证明 permission 请求和答复跨 Gateway WebSocket wire 传递后仍能驱动工具与第二次真实模型调用，但不等于标准 ACP JSON-RPC、agent→client permission event、断线/重连待答复恢复、跨进程 durable permission state 或部署验收；M12/M13/X05 仍未通过。

## 2026-10-18 真实 provider 跨进程 durable accounting reader（M13/X05 负向）

运行：`node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-accounting-restart-probe.mjs`。父进程通过临时 SSH 转发连接 `jinan40:8000` 的真实 `Qwen3.5-27B`；子进程使用当前 `createModelRuntime.complete()` 与 `JsonlInvocationLogSink` 写入临时 invocation JSONL，子进程结束后父进程以新 reader 视角读取同一文件。

实际输出：

```text
child resultUsage: inputTokens=22, outputTokens=7, totalTokens=29
child receiptCount=1
restarted reader: attempt=1, outcome=success, responseComplete=true
usageKeys=[], hasUsage=false, hasNativeCost=false, hasCostUsd=false,
  hasSettlementId=false
durableSettlement=false
```

因此真实 provider 和 `complete()` 结果层产生了 usage，独立重启视角也能读到唯一 receipt，但 durable receipt 没有 usage、native cost、costUsd 或 settlement identity；它不能作为 M13 attempt settlement 或 X05 聚合的权威账。该 probe 只证明单次非流式调用和同 sink 的跨进程读取，未覆盖真实 stream retry、取消或生产数据库后端；这些缺口继续保持 open。

## 2026-10-18 真实 provider stream 中途取消与 receipt 终态（M12/M13/X05/X12 负向）

运行：`node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-stream-abort-accounting-probe.mjs`。真实 Qwen3.5-27B 流式请求在首个 `text_delta` 后由原始 `AbortController` 取消，当前 `streamModel` 和 invocation sink 保持不变。

实际输出：

```text
eventTypes=request_started,message_start,text_delta
textDeltaCount=1
signalAborted=true
caught=AbortError("audit-abort-after-first-delta")
receiptCount=1
receipt: attempt=1, outcome=aborted, responseComplete=false, responseBytes=465
hasUsage=false, hasNativeCost=false, hasCostUsd=false
```

该真实 provider 结果证明取消后的 attempt 会留下一个可读的 `aborted` receipt 和已收 response bytes，但没有 usage/cost，且没有第二个 attempt 或 settlement identity。它补足 M12 取消终态与 M13/X05 缺账证据；不证明远端 provider 已停止计算，也不覆盖 Gateway/sidecar 取消、retry-after-abort 或生产数据库后端。

## 2026-10-18 真实 Gateway 跨 WebSocket 取消与 durable terminal correlation（M12/M13/X05/X12）

运行：`node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-abort-probe.mjs`。探针通过 SSH 转发连接真实 Qwen3.5-27B，使用当前源码 `startGatewayServer`、两个独立的 `GatewayWsClient`/`RemoteGateway` 和临时 `JsonlInvocationLogSink`。提交 WebSocket 在收到首个 `assistant_text_delta` 后保持打开，控制 WebSocket 调用 `abort_turn`，随后读取同一 run 的 `run_get` 与 `run_events`。

实际输出的关键字段：

```text
events=turn_started,input_accepted,model_request_started,
  model_selection_changed,assistant_text_delta,turn_completed
turn_completed.finishReason=aborted_streaming
run.state=aborted, revision=7, lastSeq=6
run_events.last=turn_completed(aborted_streaming)
receiptCount=0, invocationPaths=[]
SSH cleanup=exit=0
```

因此，真实 Gateway 的跨连接取消在 provider 已产生 assistant delta 后，能让 submit wire 和 durable run registry 收敛到同一个已知 `aborted` 终态；没有观察到迟到模型或工具事件。该路径没有写 invocation JSONL receipt，故实际 provider attempt 的 `responseComplete`、response bytes、usage/cost 和 settlement identity 没有进入 M13 权威账。该证据不证明远端 provider 计算已停止，也不覆盖 sidecar/ACP、重启恢复或部署边界；它补足 Gateway 级取消证据但不改变 24 项 C issue 全部 open、active、未验收、未通过的结论。

## 2026-10-18 真实 Gateway permission allow/deny/timeout 矩阵（M12/M13/X04/X05/X12）

运行：`node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs`，随后独立完整重跑一次。每个 case 都通过 SSH 转发连接真实 Qwen3.5-27B，启动当前源码的 `createLocalGateway`/`startGatewayServer`/`GatewayWsClient`/`RemoteGateway`，权限工具为临时 `audit_tool`；receipt 由 stdio sidecar 读取 `PILOTDECK_STORAGE_ROOT`，因为 host-local `invocationLogSink` 会按设计从 sidecar module payload 中剥离，不能假定跨进程共享。

两次运行的稳定摘要：

```text
allow:
  permission_request=1, toolCalls=1, model_request_started=1
  terminal=error/code=gateway_submit_failed
  message="Cannot read properties of undefined (reading 'map')"
  receipts=1, each outcome=success/responseComplete=true/hasUsage=false/hasCost=false

deny:
  permission_request=1, permission_denied=1, toolCalls=0
  model_request_started=2, turn_completed
  receipts=2, each outcome=success/responseComplete=true/hasUsage=false/hasCost=false

timeout (1200ms):
  permission_request=1, permission_denied=1, toolCalls=0
  model_request_started=2, turn_completed
  receipts=2, each outcome=success/responseComplete=true/hasUsage=false/hasCost=false
```

该真实 provider/Gateway 矩阵确认：deny 和 timeout 会阻止工具副作用并把拒绝结果送入第二次真实模型请求；allow 的 decision 到工具执行一次可达，但后续 Gateway turn 链稳定在普通 `gateway_submit_failed`，不能记作完整 allow round-trip。三种模式的 durable invocation receipts 都没有 usage、native cost 或 costUsd，继续直接阻塞 M13/X05；allow failure 也说明权限 decision 成功不等于后续 provider/turn settlement 成功。该证据不覆盖标准 ACP `session/request_permission` agent→client 事件、跨断线权限恢复、跨重启生产账或部署门禁。

## 2026-10-18 ACP 与部署门禁当前状态复跑

本轮重新运行：

```text
node --import tsx acp-wiring-probe.mjs
  packageBins=[pilotdeck,pilotdeck-agent-loop-sidecar]
  runtimeAdapter=false, stdioEntrypoint=false, dependency=false

node --import tsx acp-stdio-interoperability-probe.mjs
  initialize -> kind=error/code=INVALID_KIND; jsonRpcResponse=false

node --import tsx acp-stdio-method-matrix-probe.mjs
  initialize/session/new/session/prompt/session/cancel/session/update
  -> 5/5 kind=error/code=INVALID_KIND; jsonRpcAccepted=false

node --import tsx acp-permission-direction-probe.mjs
  session/request_permission -> kind=error/code=INVALID_KIND; jsonRpcResponse=false

deployment read-only checks
  appctl=<missing>
  kubectl current-context: error: current-context is not set
  kubectl get --raw=/version: localhost:8080 connection refused
```

因此当前 checkout 仍没有可运行的 ACP adapter/标准 stdio JSON-RPC 入口或 ACP 依赖，也没有 Infra CLI 或 Kubernetes 控制面可用于发布、迁移、线上 Gateway/provider 验收；这些是缺失证据而不是通过。标准 ACP 互操作、Gateway permission event bridge、MCP 隔离/排空和部署门禁继续保持未验收。

## 2026-10-18 真实 WebSocket permission 断线/重连（M12/M13/X05/M17 负向）

运行：`node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs`。探针只写临时目录并在 finally 删除；真实 provider 为经 SSH 转发的 `audit/Qwen3.5-27B`，Gateway 使用当前源码 `startGatewayServer`、`GatewayWsClient`、`RemoteGateway`，工具为临时 `audit_tool`。

关键输出：

```text
firstBinding.generation=1
secondBinding.generation=2
reconnect: outcome=reconnected, requestCount=1
old binding direct permissionDecide: delivered=false
new WebSocket permission_decide: delivered=true
toolCalls=1
run.state=failed
runEventTypes=turn_started,input_accepted,model_request_started,model_selection_changed,
  tool_call_started,agent_status,permission_request,agent_status,agent_status,error
model_request_started after reconnect=0 additional
```

首连接在 `permission_request` 后关闭；Gateway 释放旧 binding，新连接以 `previousBinding` 成功 replay pending permission。旧 binding 不能再结算，新的 wire decision 只允许工具执行一次，说明 binding 防重放和 replay payload 生效。但原始 `submit_turn` stream 属于已关闭连接，答复后没有向新客户端续发后续事件；本次后台 run 以普通 `error`/`failed` 结束，没有第二次真实模型请求，也没有可用于 M13 settlement 的 receipt 输出。该结果不能被解释为跨断线 turn continuation 或跨进程 durable permission recovery 通过，继续保留相关问题和 active/未验收状态。

## 2026-10-18 真实 Gateway permission 进程重启（X12/M17 负向）

运行：`node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs`。探针启动真实 Qwen3.5-27B Gateway，在收到 `permission_request` 后替换 Gateway 进程；替换进程读取同一 run 的 durable registry/event store，再尝试用旧 binding 恢复 pending permission。

实际输出：

```text
first run:
  run.state=running
  events through permission_request only
  first client stream error: Gateway WebSocket closed

replacement process:
  run.state=interrupted
  revision=9
  lastSeq=7
  run_events retain permission_request but no terminal event
  reconnect(previousBinding) -> outcome=stale_binding, requests=[]
  listPermissions -> requests=[]
```

该结果把 durable 与 in-memory 边界分开：`FileRunRegistry` 保留 accepted/running 事件并在替换进程中将孤儿 run 标为 `interrupted`，但 `GatewayInteractionCoordinator` 的 pending permission 与 binding 不可跨进程重建，旧请求不能 replay 或再次决定。它是 X12/M17 重启恢复的负向证据，不新增 issue，也不证明真实 provider 结算、标准 ACP permission event 或部署验收。

同一 probe 在当前 checkout 再次运行并 exit=0。此次实际输出的关键值为：首进程 `run.state=running/revision=8/lastSeq=7`，首连接在 `permission_request` 后收到 `Gateway WebSocket closed.`；替换进程为 `run.state=interrupted/revision=9/lastSeq=7`，事件序列仍为 `turn_started,input_accepted,model_request_started,model_selection_changed,tool_call_started,agent_status,permission_request`，`reconnect(previousBinding)` 返回 `outcome=stale_binding/requests=[]`，`listPermissions` 返回 `requests=[]`。这次重跑确认反例可重复，仍只证明 durable event/run 标记与 in-memory permission state 的分离，不增加 issue 或验收范围。

## 2026-10-18 当前 checkout 门禁复跑（真实 provider / ACP / deployment）

本轮重新运行真实 provider accounting、真实 Gateway permission matrix、ACP wiring/lifecycle/permission probes，以及部署只读检查；只读取当前源码并写入本目录文档。

真实 provider 跨进程 accounting probe exit=0，实际关键输出为：

```text
child.resultUsage=inputTokens=22,outputTokens=7,totalTokens=29
child.receiptCount=1
restartedReader=attempt=1,outcome=success,responseComplete=true
usageKeys=[],hasUsage=false,hasNativeCost=false,hasCostUsd=false,hasSettlementId=false
durableSettlement=false
```

该结果再次证明真实 `complete()` 返回 usage，但独立 reader 读取的 durable invocation receipt 没有 usage、native cost、costUsd 或 settlement identity；M13/X05 仍失败。

真实 Gateway permission matrix probe exit=0，三种模式的当前摘要为：

```text
allow:   permissionRequests=1, permissionDenied=0, modelRequests=1, toolCalls=1,
         terminal=error/gateway_submit_failed,
         message="Cannot read properties of undefined (reading 'map')",
         receipts=1, each hasUsage=false/hasNativeCost=false/hasCostUsd=false
deny:    permissionRequests=1, permissionDenied=1, modelRequests=2, toolCalls=0,
         terminal=turn_completed(completed), receipts=2, all usage/cost fields absent
timeout: permissionRequests=1, permissionDenied=1, modelRequests=2, toolCalls=0,
         terminal=turn_completed(completed), receipts=2, all usage/cost fields absent
```

allow 的工具副作用可达但后续链路仍以普通 `gateway_submit_failed` 失败；deny/timeout 阻止工具并进入第二次真实模型请求。三种模式都没有 durable usage/cost，不能关闭 X04/X05/X12 权限与结算门禁。

ACP 当前 checkout 复跑结果：`acp-wiring-probe.mjs` 为 `runtimeAdapter=false/stdioEntrypoint=false/dependency=false`；`acp-stdio-method-matrix-probe.mjs` 的 `initialize/session/new/session/prompt/session/cancel/session/update` 为 `5/5` Module Protocol `INVALID_KIND`，无 JSON-RPC response；`acp-permission-direction-probe.mjs` 对 `session/request_permission` 同样返回 `INVALID_KIND`、`jsonRpcResponse=false`、`executionStarted=false`。这些仍是标准 ACP 接线的直接负向证据。

部署只读检查仍不可用：`appctl` 不存在；`kubectl config current-context` 返回 `current-context is not set`；`kubectl cluster-info` 连接默认 `localhost:8080` 被拒绝。没有 Infra/Kubernetes 控制面证据，不能宣称发布、迁移或线上 provider/ACP 验收。

本轮复跑只确认既有反例仍可重现；24 项 `[P*]` 全部保持 open，C 组继续 active、未验收、未通过。未修改生产代码、测试、构建产物、共享 `dist` 或部署配置。

## 2026-10-18 当前外部门禁复跑 checkpoint

本轮重新运行 ACP wiring/lifecycle/permission、部署只读检查、真实 provider 跨进程 accounting 和真实 Gateway permission matrix；所有运行均针对当前 checkout，结果如下：

```text
ACP wiring: packageBins=[pilotdeck,pilotdeck-agent-loop-sidecar],
  runtimeAdapter=false, stdioEntrypoint=false, dependency=false
ACP lifecycle: initialize/session/new/session/prompt/session/cancel/session/update
  -> 5/5 kind=error/code=INVALID_KIND, jsonRpcAccepted=false
ACP permission direction: received.kind=error, code=INVALID_KIND,
  jsonRpcResponse=false, executionStarted=false

deployment: appctl=<missing>
  kubectl config current-context -> current-context is not set
  kubectl cluster-info -> localhost:8080 connection refused

real provider accounting:
  resultUsage=22/7/29, receiptCount=1,
  reader requestLogId=e2a86eb4-36d1-4c2a-bf29-1546f8ac7389,
  outcome=success, responseComplete=true,
  hasUsage=false, hasNativeCost=false, hasCostUsd=false,
  hasSettlementId=false, durableSettlement=false

real Gateway permission matrix:
  allow: permissionRequests=1, toolCalls=1, modelRequests=1,
    terminal=gateway_submit_failed, receipts=1, usage/cost absent
  deny: permissionRequests=1, permissionDenied=1, toolCalls=0,
    modelRequests=2, terminal=turn_completed, receipts=2, usage/cost absent
  timeout: permissionRequests=1, permissionDenied=1, toolCalls=0,
    modelRequests=2, terminal=turn_completed, receipts=2, usage/cost absent
```

该 checkpoint 未改变任何实现；ACP 仍没有可互操作入口，部署控制面仍不可用，真实 receipt 仍把 result usage 与 durable settlement 分离，Gateway permission allow 后续链仍失败。24 项 `[P*]` 继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 真实 Gateway permission 断线/重连复跑 checkpoint

运行：`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs`。业务阶段实际产生完整输出：

```text
firstBinding.generation=1
secondBinding.generation=2
reconnect: outcome=reconnected, requestCount=1,
  requestId=54e5d126-3fde-432b-bdad-b80381f648cf
staleDecision.delivered=false
deliveredDecision.delivered=true
toolCalls=1
modelRequests=[]
run.state=failed, revision=11, lastSeq=10
runEventTypes=turn_started,input_accepted,model_request_started,
  model_selection_changed,tool_call_started,agent_status,permission_request,
  agent_status,agent_status,error
receiptFiles=[]
```

新 binding 能 replay 一个 pending permission，旧 binding 的决定被拒绝，新连接的决定可达且工具只执行一次；但原 submit stream 已随旧 WebSocket 关闭，重连后没有第二次模型请求，run 以普通 `error`/`failed` 结束，也没有 receipt。业务输出取得后，probe 在 SSH/Gateway 清理阶段长期无新输出；为避免遗留真实 provider/SSH 进程，手动中断并以 exit `130` 结束。因此这次运行提供有效的负向业务证据，但不是正常清理通过的 run；它不证明 turn continuation、跨进程 permission recovery 或 M13 settlement，继续维持 X12/M17/M13 未通过状态。

## 2026-10-18 真实 Gateway 跨连接取消复跑（M12/M13/X05/X12）

`real-gateway-abort-probe.mjs` 在当前 checkout 再次运行并 exit=0。真实 Qwen3.5-27B 在 provider 已产生多个 `assistant_text_delta` 后，由第二条已认证 WebSocket 调用 `abort_turn`；当前输出关键值为：

```text
wire events=turn_started,input_accepted,model_request_started,model_selection_changed,
  assistant_text_delta x6,turn_completed(aborted_streaming)
run.state=aborted, revision=12, lastSeq=11
run.result.type=turn_completed, finishReason=aborted_streaming, usage={}
run_events.last=turn_completed(aborted_streaming)
receiptCount=0, receipts=[], invocationPaths=[]
```

本次重跑没有观察到迟到模型或工具事件，证明 Gateway wire 与 durable run registry 仍能在真实 provider 已产生响应字节后收敛到 `aborted`；但该路径仍没有 invocation receipt，provider attempt 的 response/usage/cost/settlement 没有进入 M13 权威账，也不证明远端 provider 已停止计算。该复跑不新增 issue，不改变 C 组 active、未验收、未通过结论。

同一当前 checkout 的 `real-provider-stream-abort-accounting-probe.mjs` 也 exit=0：真实 Qwen 流式路径在取消信号后收到 `text_delta`（本次 `textDeltaCount=2`），generator 抛 `AbortError("audit-abort-after-first-delta")`；底层唯一 receipt 为 `attempt=1/outcome=aborted/responseComplete=false/responseBytes=685`，`hasUsage=false/hasNativeCost=false/hasCostUsd=false`。这与 Gateway 级 `receiptCount=0` 的结果形成边界对照：底层 adapter 能留下无账的 aborted receipt，而 Gateway submit 取消没有把该 attempt receipt 传入当前 sink；两者都不能关闭 M13/X05 的 usage/cost/settlement 门禁。

## 2026-10-18 真实 provider retry receipt 独立复跑（M12/M13/X05）

运行：`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-retry-receipt-probe.mjs`，exit=0。探针只在第一条 response 使用受控不完整 SSE，第二条请求通过同一 SSH 转发真实到 Qwen3.5-27B；因此明确区分真实第二 attempt 与真实网络故障注入。

实际输出：

```text
provider=audit/Qwen3.5-27B
fetchCalls=2
eventTypes=request_started,message_start,text_delta,
  request_started,message_start,text_delta,text_delta,text_delta,text_delta,message_end
receiptCount=2
attempt=1, requestLogId=c724f36b-d445-4bee-8f31-34780bb06577,
  outcome=incomplete, responseComplete=false, responseBytes=53,
  hasUsage=false, hasNativeCost=false, hasCostUsd=false
attempt=2, requestLogId=f726b692-81a7-4a69-a41c-33762afd03d5,
  outcome=success, responseComplete=true, responseBytes=1390,
  hasUsage=false, hasNativeCost=false, hasCostUsd=false
```

两次 attempt 的 `requestLogId` 独立且终态可读，第二次请求确实经过真实 Qwen provider；但两条 invocation receipt 都缺 usage/native cost/costUsd，不能形成 M13 attempt settlement。第一条 response 是受控截断，不能外推真实网络故障 retry；该 probe 仍直接补足当前 retry receipt schema 的负向证据，不新增 issue或改变 C 组未通过结论。

## 2026-10-18 真实 provider 跨进程 restart dedup 复跑（M13.b.2/X05）

运行：`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-restart-dedup-probe.mjs`，exit=0。两个独立子进程各自通过真实 Qwen3.5-27B 完成一次 `complete()`；probe wrapper 将两次生成的 receipt 的 `requestLogId` 固定为同一值，模拟重启后同一 logical replay，随后由父进程以新 reader 读取 JSONL。

实际输出：

```text
provider=audit/Qwen3.5-27B
childProcesses=2
receiptCount=2
requestLogIds=[real-restart-dedup-request-log, real-restart-dedup-request-log]
outcomes=[success/responseComplete=true/hasUsage=false/hasCostUsd=false,
          success/responseComplete=true/hasUsage=false/hasCostUsd=false]
sameRequestLogId=true
```

该结果把真实 provider 与 sink 的跨进程边界连接起来：新的 `JsonlInvocationLogSink` 实例不会从已有 JSONL 恢复 `appended` 集合，因而同一 request ID 的两个成功终态都被追加。固定 ID 是对 replay 身份的显式模拟，不能声称捕获了任意指令点的真实崩溃恢复；但重复 durable record 本身是真实 provider 调用后的直接输出，且两条记录仍缺 usage/cost。M13.b.2/X05 durable uniqueness/settlement 继续失败，不新增 issue。

## 2026-10-18 真实 permission restart 与 provider dedup checkpoint 复跑

本轮重新运行 `real-gateway-permission-restart-probe.mjs` 与 `real-provider-restart-dedup-probe.mjs`，两个 probe 均 exit=0。真实 Gateway restart probe 的新输出关键值为：

```text
permissionRequestId=65a12876-5635-468a-a22a-3444a20e01a3
firstProcess.run=running/revision=8/lastSeq=7
replacement.run=interrupted/revision=9/lastSeq=7
replacement.events=turn_started,input_accepted,model_request_started,
  model_selection_changed,tool_call_started,agent_status,permission_request
reconnect(previousBinding)=stale_binding/requests=[]
listPermissions.requests=[]
```

该正常收敛的重启运行再次证明 durable run/event 可读且孤儿 run 会标为 `interrupted`，但 pending permission/binding 不在 durable store 中，不能跨进程 replay 或决定；它不证明跨进程 turn continuation 或 settlement。

同一 checkpoint 的真实 provider dedup probe 输出为：

```text
childProcesses=2
receiptCount=2
requestLogIds=[real-restart-dedup-request-log, real-restart-dedup-request-log]
outcomes=[success/responseComplete=true/hasUsage=false/hasCostUsd=false,
          success/responseComplete=true/hasUsage=false/hasCostUsd=false]
sameRequestLogId=true
```

该运行仍使用 wrapper 固定 replay ID，不能替代任意指令点的真实崩溃注入；但两个独立真实 provider 调用后的重复 JSONL 终态和缺账字段可直接观察，M13.b.2/X05 继续失败。

## 2026-10-18 真实 Gateway/provider cancellation 对照 checkpoint

本轮重新运行 `real-gateway-abort-probe.mjs` 与 `real-provider-stream-abort-accounting-probe.mjs`，两个 probe 均 exit=0。

Gateway 级取消实际输出：

```text
wire=turn_started,input_accepted,model_request_started,model_selection_changed,
  assistant_text_delta x2,turn_completed(aborted_streaming)
run.state=aborted, revision=8, lastSeq=7
run.result.type=turn_completed, usage={}, finishReason=aborted_streaming
run_events.last=turn_completed(aborted_streaming)
receiptCount=0, invocationPaths=[]
```

真实 provider stream 级取消实际输出：

```text
eventTypes=request_started,message_start,text_delta
textDeltaCount=1, signalAborted=true
caught=AbortError("audit-abort-after-first-delta")
receiptCount=1
receipt=attempt=1/outcome=aborted/responseComplete=false/responseBytes=465
hasUsage=false, hasNativeCost=false, hasCostUsd=false
```

两条路径都在真实 Qwen provider 已产生响应字节后完成本地取消，但 Gateway submit 级路径没有把 provider attempt 写入 invocation sink，底层 stream 级路径只留下没有 usage/cost 的 aborted receipt；这不能证明远端计算停止，也不能形成 M13/X05 settlement。Gateway probe 另有 `session-title generation skipped (provider_error)` 的降级日志，不影响上述 abort 断言，但记录为同次运行限制。

## 2026-10-18 全量 model-boundary probe 当前 checkout 复跑

运行：`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs`，exit=0。该脚本的 exit=0 只表示各 probe 按预期断言重现当前行为；以下失败值仍是审核证据：

```text
close-failure throw/ok-false: closes=1, outcome=resolved
materialize-cancellation: prepare hasAbortSignal=true, materialize_prepared_request hasAbortSignal=false
budget-cancellation: evaluate_request_budget hasAbortSignal=false
terminal-reentry: sends=2, closes=1
judge-accounting: sends=2, staged=1, appended=1, attempts=1, knownCostUsd=0.3
judge-cancellation: turnAborted=true, providerSignalAborted=false, preparation=resolved
expired-deadline: sends=1, stream=resolved
auxiliary-accounting: providerReportedCostUsd=0.9, knownCostUsd=0.7, settlements=2
retry-calibration: actualInputTokens=30, finalAttemptInputTokens=20
post-turn-model-accounting: sends=2, hasInvocation=false, settled=0, staged=0, appended=0
public-host-model-accounting: responseStatus=200, hasInvocation=false, settled=0, staged=0, appended=0
invocation-storage-restart-dedup: lines=2, requestLogIds=[request-log,request-log]
sidecar-delivery-chain-cleanup: streams=3, terminalEvents=3, deliveryChains=3, streamConnections=0
auto-compaction-cancellation: aborted=true, resultType=compacted, summaryGenerated=true, hasLateSummary=true
context-source-projection: memory signal=false while turn signal aborted; returnedOriginalMessages=true
child-retry-accounting stdio/tcp: sends=2, attempts=1, knownCostUsd=0.3, response nativeCost=0.5
```

该复跑再次把“传输/局部 typed 正向控制”和“模型侧 owner 缺口”分开：close confirmation、取消/期限传递、judge/auxiliary/public-host accounting、重启去重、终态 delivery cleanup、自动 compaction 迟到结果和 provider retry 粒度均未闭合。未新增 issue，24 项仍全部 open。

## 2026-10-18 当前门禁复跑：ACP、部署、真实 durable accounting 与 Gateway permission

本轮在当前 checkout 重新运行 ACP 接线/生命周期/permission 方向、部署只读检查、真实 provider 跨进程 durable accounting 和真实 Gateway permission matrix；均未修改生产代码、测试、构建产物、共享 `dist` 或部署配置。

ACP 与部署输出：

```text
ACP wiring: packageBins=[pilotdeck,pilotdeck-agent-loop-sidecar],
  sourceHits=[src/mcp/client/McpClient.ts], runtimeAdapter=false,
  stdioEntrypoint=false, dependency=false
ACP lifecycle: initialize/session/new/session/prompt/session/cancel/session/update
  -> 5/5 kind=error/code=INVALID_KIND, jsonRpcAccepted=false
ACP permission direction: received.kind=error, code=INVALID_KIND,
  jsonRpcResponse=false, executionStarted=false
deployment: appctl=<missing>
  kubectl config current-context -> current-context is not set
  kubectl cluster-info -> localhost:8080 connection refused
```

`sourceHits` 只有 MCP client 名称匹配，未形成 ACP adapter；标准 JSON-RPC 请求仍被 Module Protocol 拒绝。permission-direction 输入是 client→server 方向，不能冒充 agent→client permission event 的正向互操作证据。

真实 provider durable accounting probe 输出：

```text
resultUsage=22/7/29, receiptCount=1
requestLogId=667cde93-6a3d-4bdd-a95f-0d569c293017
outcome=success, responseComplete=true, usageKeys=[]
hasUsage=false, hasNativeCost=false, hasCostUsd=false,
hasSettlementId=false, durableSettlement=false
```

独立子进程的真实 Qwen `complete()` 有 usage，但重启后的 reader 只能读到成功终态 receipt，仍没有 usage、native cost、costUsd 或 settlement identity；这直接保持 M13/X05 durable settlement 失败。SSH 转发在 probe finally 清理，未留下 provider/SSH 进程。

真实 Gateway permission matrix 输出：

```text
allow:   permissionRequests=1, toolCalls=1, modelRequests=1,
         terminal=gateway_submit_failed,
         receipts=1, usage/nativeCost/costUsd absent
deny:    permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed,
         receipts=2, usage/nativeCost/costUsd absent
timeout: permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed,
         receipts=2, usage/nativeCost/costUsd absent
```

allow 的真实工具副作用可达，但后续 Gateway 提交链稳定以 `Cannot read properties of undefined (reading 'map')` 失败；deny/timeout 能完成第二次真实模型请求。三种分支均没有 durable usage/cost，不能关闭 X04/X05/X12 的权限与结算门禁。24 项 `[P*]` 继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 当前真实 retry、取消与 permission restart 复跑

本轮继续运行真实 Qwen provider retry、provider stream abort、Gateway 跨连接 abort 和 Gateway permission process-restart probes；所有 probe 均正常退出，SSH/provider 临时资源由各自 `finally` 清理，未修改生产代码、测试、构建或部署。

真实 provider retry receipt：

```text
fetchCalls=2, receiptCount=2
attempt=1, outcome=incomplete, responseComplete=false, responseBytes=53,
  requestLogId=b36bedc8-d780-4f26-88d7-4c7947c6ef2c,
  hasUsage=false, hasNativeCost=false, hasCostUsd=false
attempt=2, outcome=success, responseComplete=true, responseBytes=1390,
  requestLogId=a2804426-5cfb-40a3-962b-c7c0e4e2b421,
  hasUsage=false, hasNativeCost=false, hasCostUsd=false
```

首个 response 仍是 probe 主动截断，不能当作真实网络故障注入；第二次请求确实到达真实 Qwen。两条 attempt receipt 均缺 usage/cost，M12 retry 与 M13/X05 attempt settlement 仍失败。

真实 provider stream cancellation：

```text
eventTypes=request_started,message_start,text_delta
textDeltaCount=1, signalAborted=true
caught=AbortError("audit-abort-after-first-delta")
receiptCount=1
receipt=attempt=1,outcome=aborted,responseComplete=false,responseBytes=465,
  hasUsage=false,hasNativeCost=false,hasCostUsd=false
```

底层 adapter 能持久化一个无计账的 aborted receipt；这不能证明远端计算停止，也不能证明 Gateway/sidecar 取消会把 provider attempt 纳入同一权威账。

真实 Gateway 跨连接 cancellation：

```text
wire=turn_started,input_accepted,model_request_started,
  model_selection_changed,turn_completed(aborted_streaming)
run.state=aborted, revision=6, lastSeq=5
run.result.type=turn_completed, finishReason=aborted_streaming, usage={}
run_events.last=turn_completed(aborted_streaming)
receiptCount=0, receipts=[], invocationPaths=[]
```

真实 provider 请求已进入模型请求阶段后，第二条认证 WebSocket 的 `abort_turn` 使 wire 与 durable run 收敛到 `aborted_streaming`，未观察到迟到业务事件；但没有 invocation receipt，provider attempt 的 response/usage/cost/settlement 仍未进入 M13 权威账。

真实 Gateway permission process restart：

```text
permissionRequestId=c157fab6-3852-440e-8f08-56dbdbf6d15f
firstProcess.run=running/revision=8/lastSeq=7
replacement.run=interrupted/revision=9/lastSeq=7
replacement.events=turn_started,input_accepted,model_request_started,
  model_selection_changed,tool_call_started,agent_status,permission_request
reconnect(previousBinding)=stale_binding/requests=[]
listPermissions.requests=[]
```

run/event durable state survives replacement and the orphan run is marked `interrupted`, but pending permission state and its binding are not restored. This is a direct X12/M17 restart-reconciliation failure and does not establish cross-process turn continuation or settlement. The four reruns add evidence density only; 24 issues remain open and C remains active, unaccepted, and failed.

## 2026-10-18 当前 restart-dedup、ACP initialize 与部署复跑

本轮重新运行真实 provider restart-dedup、标准 ACP `initialize` 互操作和部署只读门禁；结果均来自当前 checkout，未修改生产代码、测试、构建或部署。

真实 provider restart-dedup：

```text
provider=audit/Qwen3.5-27B
childProcesses=2
receiptCount=2
requestLogIds=[real-restart-dedup-request-log,real-restart-dedup-request-log]
outcomes=[success/responseComplete=true/hasUsage=false/hasCostUsd=false,
          success/responseComplete=true/hasUsage=false/hasCostUsd=false]
sameRequestLogId=true
```

两个独立子进程都实际调用真实 Qwen；probe wrapper 固定相同 `requestLogId` 以模拟重启后的 logical replay，新 reader 仍读到两条成功终态。固定 ID 是明确的 replay 模拟，不能声称捕获任意 crash instruction point，但跨进程 sink 不恢复 request-ID uniqueness、且 receipt 缺 usage/cost 的结果可直接观察，继续支持 M13.b.2/X05 失败。

标准 ACP `initialize`：

```text
sent=jsonrpc 2.0 / initialize
received.kind=error, code=INVALID_KIND,
jsonRpcResponse=false, acpInitializeAccepted=false
```

现有 stdio 入口把标准 ACP initialize 当作 Module Protocol invalid kind；这不是 ACP client interoperability，也没有建立 Gateway/permission/取消桥接。

部署只读检查：

```text
appctl=<missing>
kubectl config current-context -> current-context is not set
kubectl cluster-info -> localhost:8080 connection refused
```

没有 Infra/Kubernetes 控制面证据，不能宣称迁移、发布或线上 provider/ACP 验收。该 checkpoint 继续保持 24 项 `[P*]` open，C 组 active、未验收、未通过。

## 2026-10-18 统一当前门禁复跑：model-boundary、M17 unknown、ACP、真实 accounting、Gateway permission 与部署

本轮把 source-TS 模型边界、sidecar unknown 负向套件、ACP 生命周期、真实 Qwen durable accounting、真实 Gateway permission matrix 和部署只读检查放在同一当前 checkout 复跑；没有修改生产代码、测试、构建或部署。

source-TS / sidecar / ACP 结果：

```text
model-boundary-probes.mjs: exit=0，仅表示既定断言复现当前行为
  close-failure throw/ok-false -> outcome=resolved
  materialize/budget cancellation -> hasAbortSignal=false
  judge cancellation -> providerSignalAborted=false
  expired deadline -> sends=1
  judge accounting -> sends=2, staged=1, attempts=1, knownCostUsd=0.3
  auxiliary accounting -> providerReportedCostUsd=0.9, knownCostUsd=0.7
  post-turn/public-host accounting -> hasInvocation=false, settled=0
  restart dedup -> lines=2, requestLogIds=[request-log,request-log]
  delivery cleanup -> streams=3, deliveryChains=3, streamConnections=0
  auto-compaction cancellation -> hasLateSummary=true
  child retry stdio/tcp -> attempts=1, knownCostUsd=0.3,
    response nativeCost=0.5
D-sidecar-unknown-failures.spec.ts: 8 tests, 0 pass, 8 fail,
  all Missing expected rejection (AGENT_LOOP_RESULT_UNKNOWN)
ACP method matrix: 5/5 kind=error/code=INVALID_KIND,
  jsonRpcAccepted=false
```

上述 source-TS probe exit=0 是按当前失败值断言的复现脚本，不是模型侧验收；D unknown 的失败与正常 reconnect/resume 正向子集分开计算，不能互相抵消。

真实 Qwen durable accounting：

```text
resultUsage=22/7/29, receiptCount=1
requestLogId=cc3101ca-fc3d-42f9-8fd3-98b902273e62
outcome=success, responseComplete=true, usageKeys=[]
hasUsage=false, hasNativeCost=false, hasCostUsd=false,
hasSettlementId=false, durableSettlement=false
```

真实 Gateway permission matrix：

```text
allow:   permissionRequests=1, toolCalls=1, modelRequests=1,
         terminal=gateway_submit_failed, receipts=1, usage/cost absent
deny:    permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed, receipts=2, usage/cost absent
timeout: permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed, receipts=2, usage/cost absent
```

部署仍为 `appctl=<missing>`、`kubectl current-context is not set`、`kubectl cluster-info` 对 `localhost:8080` connection refused。该统一 checkpoint 只加强现有 M12/M13、X04/X05/X12 失败证据，不新增 issue；24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 真实 Gateway abort 与 provider restart-dedup 再复跑

本轮重新运行真实 Gateway 跨连接 abort 与真实 provider restart-dedup；两个 probe 均正常收敛并清理临时资源。

Gateway abort：

```text
wire=turn_started,input_accepted,model_request_started,
  model_selection_changed,assistant_text_delta,turn_completed(aborted_streaming)
run.state=aborted, revision=7, lastSeq=6
run.result.type=turn_completed, finishReason=aborted_streaming, usage={}
run_events.last=turn_completed(aborted_streaming)
receiptCount=0, receipts=[], invocationPaths=[]
```

真实 Qwen 已产生 assistant delta 后，第二条认证 WebSocket 的 abort 仍能让 wire 与 durable run 收敛；没有迟到业务事件，但 provider attempt 没有 invocation receipt、usage、cost 或 settlement 进入 M13 权威账。

Provider restart-dedup：

```text
childProcesses=2, receiptCount=2
requestLogIds=[real-restart-dedup-request-log,real-restart-dedup-request-log]
outcomes=[success/responseComplete=true/hasUsage=false/hasCostUsd=false,
          success/responseComplete=true/hasUsage=false/hasCostUsd=false]
sameRequestLogId=true
```

两个独立子进程均完成真实 Qwen 请求；wrapper 固定 replay ID 后，新 reader 仍读取两条成功终态。该固定 ID 是显式 replay 模拟，不能替代任意 crash instruction point，但直接证明跨进程 sink 没有恢复 request-ID uniqueness，且 durable receipt 仍缺 usage/cost。M13.b.2/X05 继续失败，24 项问题不变。

## 2026-10-18 真实 WebSocket permission reconnect 业务与 owner 对照

本轮重新运行 `env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs`。业务阶段输出如下：

```text
firstBinding.generation=1
secondBinding.generation=2
replay.outcome=reconnected, requestCount=1,
  requestId=5849df84-5b6b-4658-aed6-74cc37c78668
staleDecision.delivered=false
deliveredDecision.delivered=true
toolCalls=1
modelRequests=[]
run.state=failed, revision=11, lastSeq=10
runEventTypes=turn_started,input_accepted,model_request_started,
  model_selection_changed,tool_call_started,agent_status,
  permission_request,agent_status,agent_status,error
receiptFiles=[]
```

新 binding 能重放一个 pending permission；旧 binding 的决定被拒绝，新 binding 的决定送达，工具只执行一次。但原 submit stream 在旧 WebSocket 关闭后没有继续产生第二次 provider request，run 以普通 `error`/`failed` 终止，且没有 invocation receipt。这是 X12/M17 的真实 binding/replay 与 turn continuation/settlement 分离证据。

### permission reconnect owner 对照

当前 source owner 与该输出对应如下：

- `src/gateway/permission/GatewayPermissionBus.ts:46-80` 以进程内 `bySession`、WeakMap registration 和 `InteractionReconnectPort` 保存 pending permission；`97-112` 的 `consume` 只有 binding 通过 `isCurrent` 才交付，交付后立即删除 pending 与 reconnect registration；`160-176` 的 reconnect/snapshot/disconnect 只代理 volatile reconnect port。
- `src/gateway/client/GatewayInteractionCoordinator.ts:39-49,64-94,116-125` 在进程内创建 permission/reconnect owner，重连依赖当前 `reconnectPort.currentBinding()`，旧 binding 被标记 stale；`decidePermission` 只从当前 process 的 permission bus 消费。
- `src/gateway/server/GatewayWsConnection.ts:29-63` 为每个 socket 生成 binding；socket close 只调用 `disconnectInteraction`，仅当不保留 pending interaction 时才调用 `abortTurn`。`456-467` 的 `reconnect_interaction` 将 previous binding 与新 socket binding 交给 Gateway，但没有 durable permission store 或 provider continuation owner。

这些源码行解释了 probe 的旧 binding 拒绝、新 binding replay 和无第二次 provider request；它们是责任边证据，不把接口存在或单次 replay 当成跨进程恢复验收。

### 清理限制

probe 在业务输出和断言完成后长期停留在清理阶段，没有新的业务输出；本轮用 `Ctrl-C` 终止父 probe。随后检查确认父 probe、其 `funasr-local-mcp` 子进程以及 SSH/Gateway 进程均已退出。业务负向结果有效，但本次运行的清理阶段不是正常 exit，不能被记录为 cleanup 通过。

## 2026-10-18 真实 provider append crash-window（M13.b.2/X05 负向）

运行：`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-crash-window-probe.mjs`，exit=0。父进程通过临时 SSH 转发连接 `jinan40:8000` 的真实 `Qwen3.5-27B`。子进程使用当前 `createModelRuntime.complete()`，在真实 provider 返回后将 usage 写入 probe marker；自定义 probe sink 先调用真实 `JsonlInvocationLogSink.stage()`，再让 `append()` 永不 resolve，随后父进程在 provider 完成与 append 开始后向子进程发送 `SIGKILL`。

实际输出：

```text
provider=audit/Qwen3.5-27B
childExit={code:null,signal:"SIGKILL"}
providerCompleted={finishReason:"stop",usage:{inputTokens:21,outputTokens:6,totalTokens:27}}
staged={outcome:"success",responseComplete:false}
beforeRestart={jsonlLines:0,pendingFiles:["<requestLogId>.json"]}
afterFreshSink={jsonlLines:0,pendingFiles:["<requestLogId>.json"]}
recovery="none-on-construction"
```

这条 probe 把 provider 已完成与 durable terminal 尚未追加的窗口固定下来：`.pending` 中只有 stage 记录，JSONL 没有终态；新进程构造 `JsonlInvocationLogSink` 后仍没有自动扫描、claim 或恢复 pending。它是受控的 append-window `SIGKILL` 模拟，不能声称覆盖任意 OS 指令点或生产存储后端；但在当前实现中直接证明 crash recovery 不存在，且同一 provider result 可能在重启后既没有可读终态也没有 usage/cost/settlement。该证据加强 M13.b.2/X05 失败，不新增 issue，24 项继续全部 open、active、未验收、未通过。

## 2026-10-18 ACP、真实 accounting 与 Gateway permission 当前复验 checkpoint

本轮在同一 checkout 重新运行 ACP wiring/lifecycle/permission、真实 Qwen durable accounting 和真实 Gateway permission matrix；未修改生产代码、测试、构建产物、共享 `dist` 或部署配置。

ACP 输出：

```text
packageBins=[pilotdeck,pilotdeck-agent-loop-sidecar]
runtimeAdapter=false, stdioEntrypoint=false, dependency=false
standard lifecycle: 5/5 kind=error, code=INVALID_KIND
jsonRpcAccepted=false
permission direction: received.kind=error, code=INVALID_KIND,
  jsonRpcResponse=false, executionStarted=false
```

真实 provider accounting 输出：

```text
resultUsage={inputTokens:22,outputTokens:7,totalTokens:29}
receiptCount=1, outcome=success, responseComplete=true
usageKeys=[], hasUsage=false, hasNativeCost=false,
hasCostUsd=false, hasSettlementId=false, durableSettlement=false
```

真实 Gateway permission matrix 输出：

```text
allow:   permissionRequests=1, toolCalls=1, modelRequests=1,
         terminal=gateway_submit_failed,
         receipts=1, usage/nativeCost/costUsd absent
deny:    permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed,
         receipts=2, usage/nativeCost/costUsd absent
timeout: permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed,
         receipts=2, usage/nativeCost/costUsd absent
```

ACP 仍没有标准 JSON-RPC 入口或 agent→client permission event bridge；真实 permission allow 后续链仍失败，deny/timeout 的第二次模型请求虽能完成，所有 durable receipts 仍缺 M13 结算字段。该 checkpoint 加强 M12/M13、X04/X05/X12 的失败证据，不新增 issue；24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 ACP、部署与真实 stream cancellation 当前复验

本轮重新运行 ACP 标准 initialize/lifecycle probes、部署只读门禁和真实 Qwen stream abort；未修改生产代码、测试、构建产物、共享 `dist` 或部署配置。

ACP 仍为负向：标准 `initialize` 返回 `kind=error/code=INVALID_KIND`，没有 JSON-RPC response；`initialize/session/new/session/prompt/session/cancel/session/update` 五个请求全部返回 Module Protocol `INVALID_KIND`，`jsonRpcAccepted=false`。部署输出仍为 `appctl=<missing>`、`kubectl config current-context -> current-context is not set`，`kubectl cluster-info` 对默认 `localhost:8080` connection refused。

真实 Qwen stream cancellation：

```text
eventTypes=request_started,message_start,text_delta,text_delta
textDeltaCount=2, signalAborted=true
caught={name:"AbortError",message:"audit-abort-after-first-delta"}
receiptCount=1
receipt={attempt:1,outcome:"aborted",responseComplete:false,
  responseBytes:686,hasUsage:false,hasNativeCost:false,hasCostUsd:false}
```

真实 provider 已产生响应字节后，原始 `AbortController` 取消使 stream generator 抛出 `AbortError`，底层 sink 留下一条 correlated `aborted` receipt；但 receipt 仍没有 usage/cost，且本路径不证明远端 provider 已停止计算，也不覆盖 Gateway/sidecar continuation。该复验继续支持 M12/M13/X05/X12 失败结论，不新增 issue；24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 durable accounting schema 与真实 provider 对照复验

本轮先读取当前源码 owner，再重跑 `real-provider-accounting-restart-probe.mjs`。`src/storage/invocationStorage.ts:44-77` 的 `InvocationLogRecord` 字段只有 request/response identity、attempt、bytes、outcome、completion 和时间字段，没有 `usage`、`nativeCost`、`costUsd` 或 `settlementId`；`src/model/streaming/streamModel.ts:957-1003` 的 `finishInvocation()` 也只构造这些字段，并以 fire-and-forget 方式调用 `sink.append(record)`。

真实 Qwen3.5-27B 当前复跑输出：

```text
resultUsage={inputTokens:22,outputTokens:7,totalTokens:29}
receiptCount=1
outcome=success, responseComplete=true
usageKeys=[]
hasUsage=false, hasNativeCost=false, hasCostUsd=false,
hasSettlementId=false, durableSettlement=false
sshCleanup={exitCode:null,signalCode:null}
```

结果 usage 在 provider `complete()` 返回值中存在，但 durable receipt 的类型和实际写入均没有对应字段；跨进程新 reader 只能读到唯一成功终态，不能读到 attempt-level usage/cost/settlement。该源码与真实 provider 对照直接加强 M13/X05 durable accounting 失败，不新增 issue；24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 当前 checkout 全量 model-boundary、ACP 与部署 checkpoint

本轮在当前 checkout 运行全量 `env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/model-boundary-probes.mjs`，并同批复跑 ACP wiring/lifecycle 与部署只读门禁；没有修改生产代码、测试、构建产物、共享 `dist` 或部署配置。model-boundary 脚本 exit=0 只表示按既定断言重现当前行为，不表示通过。

关键输出：

```text
prepared-generation used=["new"]
materialize-cancellation hasAbortSignal=false
budget-cancellation hasAbortSignal=false
judge-cancellation providerSignalAborted=false
expired-deadline sends=1
judge-accounting sends=2, staged=1, appended=1, attempts=1, knownCostUsd=0.3
auxiliary-accounting sends=3, staged=2, appended=2,
  settlements=2, knownCostUsd=0.7, providerReportedCostUsd=0.9
post-turn-model-accounting hasInvocation=false, settled=0, staged=0, appended=0
public-host-model-accounting hasInvocation=false, settled=0, staged=0, appended=0
invocation-storage-restart-dedup lines=2, requestLogIds=[request-log,request-log]
sidecar-delivery-chain-cleanup streams=3, terminalEvents=3,
  deliveryChains=3, streamConnections=0
auto-compaction-cancellation aborted=true, resultType=compacted,
  hasLateSummary=true
child-retry-accounting stdio/tcp attempts=1, knownCostUsd=0.3,
  response nativeCost=0.5
```

ACP 同批输出仍为 `packageBins=[pilotdeck,pilotdeck-agent-loop-sidecar]`、`runtimeAdapter=false`、`stdioEntrypoint=false`、`dependency=false`；标准生命周期 5/5 均为 `INVALID_KIND` 且 `jsonRpcAccepted=false`。部署仍为 `appctl=<missing>`、kubectl `current-context is not set`，默认 `localhost:8080` API connection refused。

该 checkpoint 把 deterministic/source-TS owner 反例、ACP 入口缺失和部署控制面缺失放在同一当前状态中；真实 provider 的 usage/receipt、Gateway permission/abort/restart 负向证据见紧邻 checkpoint。所有必要的 M12/M13/X04/X05/X12 门禁仍未闭合，24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 当前真实 accounting、Gateway permission、ACP 与部署复跑

本轮重新运行真实 Qwen durable accounting、真实 Gateway permission matrix、ACP wiring/permission 方向和部署只读检查；所有输出来自当前 checkout，未修改生产代码、测试、构建产物、共享 `dist` 或部署配置。

真实 provider accounting：

```text
resultUsage={inputTokens:22,outputTokens:7,totalTokens:29}
receiptCount=1, outcome=success, responseComplete=true
usageKeys=[], hasUsage=false, hasNativeCost=false,
hasCostUsd=false, hasSettlementId=false, durableSettlement=false
```

真实 Gateway permission matrix：

```text
allow:   permissionRequests=1, permissionDenied=0, toolCalls=1,
         modelRequests=1, terminal=gateway_submit_failed,
         receipts=1, usage/nativeCost/costUsd absent
deny:    permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed,
         receipts=2, usage/nativeCost/costUsd absent
timeout: permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed,
         receipts=2, usage/nativeCost/costUsd absent
```

ACP wiring/permission 当前仍为 `packageBins=[pilotdeck,pilotdeck-agent-loop-sidecar]`、`runtimeAdapter=false`、`stdioEntrypoint=false`、`dependency=false`；标准 permission 输入返回 `kind=error/code=INVALID_KIND`、`jsonRpcResponse=false`、`executionStarted=false`。部署仍为 `appctl=<missing>`、kubectl `current-context is not set`，默认 `localhost:8080` API connection refused。

该复跑再次把真实 provider result usage 与 durable receipt 缺账、allow 权限后续链失败、ACP 入口缺失和部署控制面缺失连接到同一当前状态；不新增 issue，24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 真实 provider wire usage 与 durable receipt 对照

新增并运行 `env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-wire-usage-probe.mjs`，exit=0。该 probe 在同一临时 SSH 转发、同一真实 `audit/Qwen3.5-27B` provider 下，先执行 stream，再执行非流式 `complete()`，各自使用独立 `JsonlInvocationLogSink` 与 workspace。

实际输出：

```text
stream eventTypes=request_started,message_start,
  text_delta,text_delta,text_delta,text_delta,text_delta,message_end
stream usageEventTypes=[]
stream receiptCount=1, receiptHasUsage=false, receiptHasCost=false
complete resultUsage={inputTokens:21,outputTokens:6,totalTokens:27}
complete receiptCount=1, receiptHasUsage=false, receiptHasCost=false
```

stream 已收到 `message_end`，但没有带 usage 的 event；非流式返回值带 usage，两个路径的 durable receipt 都没有 usage/nativeCost/costUsd。该 probe 直接把 provider wire/result 与 M13 durable settlement 放在同一真实 provider 对照中，继续证明 X05 accounting 缺口；SSE 没有 usage event 只代表本次真实 endpoint 的观察结果，不能外推所有 provider 部署。该证据不新增 issue，24 项继续全部 open，C 组保持 active、未验收、未通过。

### provider usage 到 invocation receipt 的 owner 对照

当前源码的字段路径进一步定位该缺口：`src/model/providers/openai/response.ts:70`、`src/model/providers/openai/stream.ts:65-66` 和 `src/model/streaming/modelResponseEvents.ts:23-24` 能把 provider usage 解析或发出为 `CanonicalUsage`/`usage` event；`src/model/streaming/assembleModelMessage.ts:99-125` 也会合并 usage 到 assistant message。可是 `src/model/streaming/streamModel.ts:957-966` 的 `finishInvocation()` 参数没有 usage，`streamModel.ts:106,155,305,336,343,356,364,371,481,491,496` 的所有 success/incomplete/abort/error 调用均只传 response/outcome；`streamModel.ts:974-992` 构造的 invocation record 因此没有 usage/nativeCost/costUsd，且 `streamModel.ts:993` 以 fire-and-forget 方式 append。

这条 owner 对照与本轮真实 wire-usage 输出一致：上层 complete 结果可有 `21/6/27`，stream 可有终止 event，但两条 invocation receipt 都无计账字段。usage 并非在 provider 解析阶段完全丢失，而是在模型消息/Router 与 M12 invocation sink 之间没有字段传递；该证据加强 M12/M13/X05 的跨 owner 缺口，不新增 issue，24 项继续全部 open、active、未验收、未通过。

### Router/AgentLoop settlement 与 M12 receipt 的分裂

当前 Router/AgentLoop owner 复核：`src/router/RouterRuntime.ts:776-800` 在每个 provider attempt 的 `finally` 中从 outcome/events 取得或估算 usage，计算 `costUsd`，并通过 `ctx.onAttemptAccounting` 交给 `createRouterModelInvokerPort`；`src/agent/modules/llm/routerModelInvokerAdapter.ts:71-93` 收集这些 attempt records，`src/agent/loop/AgentLoop.ts:266-269` 在 stream 组装后调用 `settleInvocation`。这条内存 settlement 路径可以形成 `ModelInvocationAccounting`。

同一 Router stream 在 `src/router/RouterRuntime.ts:1152-1169` 又把 `ctx.invocationLogSink` 传入底层 `ModelRuntime.stream()`；但底层 `src/model/streaming/streamModel.ts:957-1003` 的 `finishInvocation()` 没有 usage 参数，写入 JSONL 的 M12 record 仍只有 response/outcome/identity。于是同一真实 attempt 可能在 M13 Router settlement 中有 provider/estimated usage 与 cost，而 M12 invocation receipt 没有对应字段；两者没有共享一个完整、持久且可跨重启读取的 attempt settlement owner。真实 wire-usage probe 的 `complete resultUsage=21/6/27`、receipt 无 usage/cost，以及 existing Router child-retry accounting 的 `response nativeCost=0.5` 对 `knownCostUsd=0.3`，共同支持该分裂结论；不把内存 settlement 的接口存在当作 durable accounting 通过。

### 2026-10-18 真实 Router settlement 与 M12 receipt 对照

新增并运行 `env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs`，exit=0。该 probe 使用同一真实 SSH 转发和 Qwen3.5-27B provider，明确经过 `createRouterRuntime`、`createRouterModelInvokerPort`、`prepare -> stream -> settleInvocation`，并把同一 context 的 `invocationLogSink` 传到底层 ModelRuntime。

实际输出：

```text
eventTypes=request_started,message_start,text_delta×7,message_end
settlement.invocationId=c-router-settlement:model:1
settlement.coverage=attempts, attemptCount=1
settlement.attempt.status=completed
settlement.attempt.usage={inputTokens:10,outputTokens:6,totalTokens:16}
settlement.attempt.usageSource=estimated
settlement.attempt.costUsd=0.000014, costSource=built_in_estimate
settlement.knownCostUsd=0.000014
durableReceipt.count=1, outcome=success, responseComplete=true
durableReceipt.logicalCallId=c-router-settlement:model:1
durableReceipt.usageKeys=[], hasUsage=false, hasNativeCost=false,
  hasCostUsd=false, hasSettlementId=false
durableHasAccounting=false
```

该结果是同一真实 Router invocation 的直接对照：`settleInvocation()` 已有 attempt-level usage/cost，但同一 `logicalCallId` 的 M12 receipt 仍只有 request/response identity、attempt 和终态字段。该 probe 不把 estimated usage 当作 provider-reported usage，也不声称 Qwen SSE 提供了 usage event；它只证明 Router 内存 settlement 与 durable receipt 在当前实现中没有共享完整持久 owner。该证据加强 M13.b.1/M13.b.2/X05 的失败结论，不新增 issue；24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 真实 retry、permission restart 与 Gateway abort 独立复跑 checkpoint

本轮在当前 checkout 独立重跑真实 Qwen retry receipt、Gateway permission process restart 和跨 WebSocket abort；三条 probe 均 exit=0，临时 SSH、Gateway、MCP 进程由各自 finally 清理。未修改生产代码、测试、构建产物、共享 `dist` 或部署配置。

真实 provider retry：

```text
fetchCalls=2
eventTypes=request_started,message_start,text_delta,
  request_started,message_start,text_delta,text_delta,text_delta,message_end
receiptCount=2
attempt=1, outcome=incomplete, responseComplete=false,
  responseBytes=53, usage/nativeCost/costUsd absent
attempt=2, outcome=success, responseComplete=true,
  responseBytes=1171, usage/nativeCost/costUsd absent
requestLogId values are distinct
```

第一条 response 仍是受控不完整 SSE，第二条请求真实到达 Qwen3.5-27B；这证明 retry attempt 的 durable identity/终态分开写出，但不能冒充真实网络故障注入。两条 receipt 均缺 usage/native cost/costUsd，M13/X05 attempt settlement 仍失败。

真实 Gateway permission process restart：

```text
permissionRequestId=86276d55-c619-41e2-aa46-4c8607446d3c
firstProcess.run.state=running, revision=8, lastSeq=7
firstProcess.eventTypes=turn_started,input_accepted,model_request_started,
  model_selection_changed,tool_call_started,agent_status,permission_request
replacement.run.state=interrupted, revision=9, lastSeq=7
replay.outcome=stale_binding, requests=[]
permissions.requests=[]
```

替换进程仍能读取 durable run/event，并把未完成 run 标为 `interrupted`；但 pending permission/binding 没有跨进程恢复，旧 binding 不能 replay。该证据继续失败 X12/M17 restart reconciliation，不证明跨进程 turn continuation 或 settlement。

真实 Gateway abort：

```text
events=turn_started,input_accepted,model_request_started,
  model_selection_changed,assistant_text_delta,
  turn_completed(finishReason=aborted_streaming)
run.state=aborted, revision=7, lastSeq=6
run.result.usage={}
receiptCount=0, invocationPaths=[]
```

真实 provider 已产生 assistant delta 后，第二个已认证 WebSocket 的 abort 仍让 wire 与 durable run 收敛；但该 Gateway 路径没有 invocation receipt，provider attempt 的 usage/cost/settlement 没有进入 M13 权威账，也不证明远端计算停止。三条复跑只增加失败证据密度，不新增 issue；24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 当前门禁复跑：ACP、部署、真实 accounting 与 permission matrix

本轮再次在当前 checkout 使用 `env -u NODE_OPTIONS node --import tsx` 运行 ACP wiring/initialize/lifecycle/permission probes、真实 Qwen durable accounting 和真实 Gateway permission matrix；没有修改生产代码、测试、构建产物、共享 `dist` 或部署配置。所有 probe 均正常退出，真实 provider/SSH 资源由 probe 的 `finally` 清理。

ACP 输出：

```text
packageBins=[pilotdeck,pilotdeck-agent-loop-sidecar]
runtimeAdapter=false, stdioEntrypoint=false, dependency=false
initialize: kind=error, code=INVALID_KIND,
  jsonRpcResponse=false, acpInitializeAccepted=false
method matrix: initialize/session/new/session/prompt/session/cancel/session/update
  responseCount=5, allInvalidModuleKind=true, jsonRpcAccepted=false
permission direction: kind=error, code=INVALID_KIND,
  jsonRpcResponse=false, executionStarted=false
```

这仍是现有 Module Protocol stdio 入口拒绝标准 ACP 输入的直接负向证据；client→server 的 permission 输入不能冒充 agent→client permission event 的正向互操作证明。

部署只读输出：

```text
appctl=<missing>
kubectl config current-context -> error: current-context is not set
kubectl cluster-info -> localhost:8080 connection refused
kubectl get --raw=/version -> localhost:8080 connection refused
```

真实 Qwen durable accounting 输出：

```text
resultUsage={inputTokens:22,outputTokens:7,totalTokens:29}
receiptCount=1, outcome=success, responseComplete=true
usageKeys=[], hasUsage=false, hasNativeCost=false,
hasCostUsd=false, hasSettlementId=false, durableSettlement=false
```

真实 Gateway permission matrix 输出：

```text
allow:   permissionRequests=1, permissionDenied=0, toolCalls=1,
         modelRequests=1, terminal=gateway_submit_failed, receipts=1,
         usage/nativeCost/costUsd absent
deny:    permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed, receipts=2,
         usage/nativeCost/costUsd absent
timeout: permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed, receipts=2,
         usage/nativeCost/costUsd absent
```

allow 的工具副作用已经到达，但后续 turn 链仍稳定失败；deny/timeout 的第二次真实模型请求能够完成，仍不能弥补统一 durable receipt 缺账。该 checkpoint 只增加当前状态证据，不新增 issue；24 项 `[P*]` 继续全部 open，C 组保持 active、未验收、未通过。

### 2026-10-18 真实 Gateway permission matrix 的 durable run projection 对照

在既有 `real-gateway-permission-matrix-probe.mjs` 中加入同一 `sessionKey/projectKey/runId` 的 `run_get` 读取，并再次运行三个真实 Qwen case；probe exit=0。该增强没有改变 permission decision 或工具实现，只把 wire terminal、durable run 和 child-side invocation receipts 放到同一结果中。

实际 durable projection：

```text
allow:   state=failed, resultType=error, finishReason=null,
         usage=null, permissionRequests=1, toolCalls=1,
         modelRequests=1, receipts=1, receipt usage/cost absent
deny:    state=completed, resultType=turn_completed,
         finishReason=completed, usage={}, permissionRequests=1,
         toolCalls=0, modelRequests=2, receipts=2,
         receipt usage/cost absent
timeout: state=completed, resultType=turn_completed,
         finishReason=completed, usage={}, permissionRequests=1,
         toolCalls=0, modelRequests=2, receipts=2,
         receipt usage/cost absent
```

allow 的工具副作用和 permission decision 可达，但 durable run 随后是普通 error；deny/timeout 的第二次真实模型请求能完成 durable turn，却把 `run.result.usage` 持久化为 `{}`，与真实 provider 返回 usage 和两条 M12 receipts 的无计账字段都不形成可查询的权威 settlement。该对照直接加强 M13.c.1/c.2、X05 和 X12 permission 后续链失败结论，不新增 issue；24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 真实 Router 内部 retry 与 durable attempt 对照

新增并运行 `env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs`，exit=0。probe 通过当前 `createRouterRuntime`、`createRouterModelInvokerPort` 和真实 `audit/Qwen3.5-27B` provider 执行；只在 probe 的 `fetch` 边界把第一次真实流控制为不完整 SSE，随后由当前 ModelRuntime retry policy 发起第二次真实请求。该控制注入不被表述为任意网络故障注入。

实际输出：

```text
fetchCalls=2
eventTypes=request_started,message_start,text_delta,
  request_started,message_start,text_delta×5,message_end
routerSettlement.invocationId=c-router-retry:model:1
routerSettlement.coverage=attempts, attemptCount=1
routerSettlement.attempt.status=completed
routerSettlement.attempt.usage={inputTokens:10,outputTokens:7,totalTokens:17}
routerSettlement.attempt.usageSource=estimated
routerSettlement.attempt.costUsd=0.0000155, costSource=built_in_estimate
routerSettlement.knownCostUsd=0.0000155
durableReceipts=2
receipt[1]=attempt=1,outcome=incomplete,responseComplete=false,
  responseBytes=53,requestLogId=distinct,usage/cost absent
receipt[2]=attempt=2,outcome=success,responseComplete=true,
  responseBytes=1611,requestLogId=distinct,usage/cost absent
durableAccountingPresent=false
```

同一 `logicalCallId` 下，底层 M12 receipt 已保留两个实际 provider sends 和独立 `requestLogId`，而 Router/M13 settlement 只有一个 completed attempt，并以最终流结果估算 usage/cost；M12 receipt 仍没有 usage/nativeCost/costUsd/settlement identity。该结果直接加强 `[P1] provider 内部重试只形成一条 attempt 账`、M13.b.1 和 X05 失败结论；不新增 issue，24 项继续全部 open，C 组保持 active、未验收、未通过。

### 2026-10-18 真实 Router settlement durability barrier 对照

新增并运行 `env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-durability-barrier-probe.mjs`，exit=0。probe 使用真实 Qwen3.5-27B、当前 `createRouterRuntime`/`createRouterModelInvokerPort`，并在审计目录内包住 `JsonlInvocationLogSink`：`stage()` 正常执行，`append()` 在 gate 上等待，直到 `settleInvocation()` 对照完成后才释放。

实际输出：

```text
eventTypes=request_started,message_start,text_delta×6,message_end
appendStarted=true
receiptBeforeRelease=false
settlementReturnedBeforeRelease=true
settlementElapsedMs=0
receiptAfterSettlement=true, receiptCount=1
settlement.invocationId=c-router-barrier:model:1
settlement.attemptCount=1, knownCostUsd=0.000014
usageSources=[estimated], costSources=[built_in_estimate]
```

在 append gate 未释放期间，JSONL 没有 durable receipt，但 `settleInvocation()` 已返回一条内存 settlement；释放 gate 后才写出唯一 receipt。该结果直接证明 Router/M13 settlement 返回不是 M12 durable append 的完成屏障，不能把内存账作为跨崩溃/重启可读取的权威终态。probe 只控制本地 sink 的 append 时序，不声称覆盖任意 OS crash instruction point；它加强 M13.b.2/X05 的失败结论，不新增 issue，24 项继续全部 open，C 组保持 active、未验收、未通过。

### 2026-10-18 真实 Router stream abort 与 settlement/receipt 对照

新增并运行 `env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-stream-abort-settlement-probe.mjs`，exit=0。probe 使用真实 Qwen3.5-27B、`createRouterRuntime` 和 `createRouterModelInvokerPort`；在收到首个 `text_delta` 后通过同一 context 的 `AbortController` 取消，并随后调用 `settleInvocation()`。

实际输出：

```text
eventTypes=request_started,message_start,text_delta
textDeltaCount=1, signalAborted=true
caught={name:AbortError,message:audit-router-abort-after-first-delta}
settlement.invocationId=c-router-abort:model:1
settlement.coverage=attempts, attemptCount=1
settlement.attempt.status=cancelled
settlement.attempt.usage={inputTokens:22,outputTokens:1,totalTokens:23}
settlement.attempt.usageSource=estimated
settlement.attempt.costUsd=0.0000125, costSource=built_in_estimate
settlement.knownCostUsd=0.0000125
durableReceipt.count=0, pathExists=false
```

真实 provider 已产生首个 delta，Router/M13 仍返回一条 cancelled 内存 attempt；但等待 250ms 后对应 invocation JSONL 路径都不存在，没有可关联的 aborted receipt。该结果补足 Gateway abort 的 durable 缺口，说明取消路径的内存 settlement 不能替代 M12 durable receipt，也不能支持跨重启 reconciliation；不新增 issue，24 项继续全部 open，C 组保持 active、未验收、未通过。

### 2026-10-18 真实 Qwen M13 budget source / provider usage 对照（M13.a.1/X05 部分负向）

运行：`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-qwen-budget-accounting-probe.mjs`，exit=0。probe 通过临时 SSH 转发连接真实 `Qwen3.5-27B`，对同一 canonical request 先执行 `createModelRuntime(...).complete()`，再执行 `TokenAccountingRuntime.evaluateRequestBudget()`；包裹 accounting `fetch` 以记录 token-count 请求，未改变 provider 请求。

实际输出：

```json
{
  "provider": "audit/Qwen3.5-27B",
  "providerProtocol": "openai",
  "resultUsage": { "inputTokens": 26, "outputTokens": 11, "totalTokens": 37 },
  "actualInputTokens": 26,
  "local": { "source": "local", "exact": false, "tokens": 18, "localEstimateTokens": 18, "usageTokens": null },
  "calibrated": { "source": "calibrated", "exact": false, "tokens": 26, "localEstimateTokens": 18, "calibrationActualInputTokens": 26, "calibrationEstimatedInputTokens": 18, "usageTokens": 26 },
  "tokenCountRequests": []
}
```

当前 Qwen 配置的 `protocol=openai`，而 `TokenAccountingRuntime.countWithProvider()` 仅对 Anthropic 和 official OpenAI Responses provider 进入 provider count endpoint；因此该真实 OpenAI-compatible provider 没有独立 count 请求，预算默认是 `local`，带已知 result usage 后才是 `calibrated`，两者都 `exact=false`。该结果支持 M13.a.1 的部分/失败边界：校准可以贴合本次 usage，但不能当作 provider exact count，也不能替代 budget module cancellation、跨 retry 的正确 owner 或 M13/X05 durable settlement。未新增 issue，24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 续证：ACP、部署、真实 accounting 与 Gateway permission

本次在当前 checkout 重新运行以下只读/审计 probe，所有业务 probe 正常退出；没有修改生产代码、测试、构建产物、共享 `dist` 或部署配置：

```text
env -u NODE_OPTIONS node --import tsx C/acp-wiring-probe.mjs                         exit=0
env -u NODE_OPTIONS node --import tsx C/acp-stdio-interoperability-probe.mjs         exit=0
env -u NODE_OPTIONS node --import tsx C/acp-stdio-method-matrix-probe.mjs            exit=0
env -u NODE_OPTIONS node --import tsx C/acp-permission-direction-probe.mjs            exit=0
env -u NODE_OPTIONS node --import tsx C/real-provider-accounting-restart-probe.mjs    exit=0
env -u NODE_OPTIONS node --import tsx C/real-gateway-permission-matrix-probe.mjs      exit=0
```

ACP wiring 清点仍为 `runtimeAdapter=false/stdioEntrypoint=false/dependency=false`。标准 `initialize`、`session/new`、`session/prompt`、`session/cancel`、`session/update` 和 permission-direction 输入均返回 Module Protocol `INVALID_KIND`，没有 JSON-RPC response；这不是 ACP client/server 互操作通过。

部署只读结果仍为：`appctl=<missing>`；`kubectl config current-context` 为 `current-context is not set`；`kubectl cluster-info` 和 `kubectl get --raw=/version` 对默认 `localhost:8080` refused。没有可用 Infra/Kubernetes 控制面证据。

真实 Qwen accounting restart reader 仍观察到：子进程 `resultUsage={inputTokens:22,outputTokens:7,totalTokens:29}`、唯一 durable receipt `outcome=success/responseComplete=true`，但 `hasUsage=false/hasNativeCost=false/hasCostUsd=false/hasSettlementId=false`，`durableSettlement=false`。这证明跨进程可读 receipt 仍不是 durable settlement。

真实 Gateway permission matrix 当前输出为：

```text
allow:   permissionRequests=1, toolCalls=1, modelRequests=1,
         terminal=gateway_submit_failed,
         durableRun=failed/error/usage=null, receipts=1, usage/cost absent
deny:    permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed,
         durableRun=completed/turn_completed/usage={}, receipts=2, usage/cost absent
timeout: permissionRequests=1, permissionDenied=1, toolCalls=0,
         modelRequests=2, terminal=turn_completed,
         durableRun=completed/turn_completed/usage={}, receipts=2, usage/cost absent
```

allow 的工具副作用仍可到达但后续链路失败；deny/timeout 的第二次真实模型请求可完成，但 durable run 为 `usage={}`，invocation receipt 无 usage/cost。当前 Qwen SSE 没有 usage event，因此该结果不能证明同一 Gateway stream 已收到 provider usage 后又丢失；独立 complete() 的 usage 属于另一请求。该续证只加强 M12/M13/X05/X12 的失败证据，不新增 issue，24 项 `[P*]` 继续全部 open，C 组保持 active、未验收、未通过。临时 SSH/provider 进程在 probe 结束后未残留。

## 2026-10-18 真实 provider wire usage 与 append crash-window 续证

本轮在当前 checkout 重新运行：

```text
env -u NODE_OPTIONS node --import tsx C/real-provider-wire-usage-probe.mjs   exit=0
env -u NODE_OPTIONS node --import tsx C/real-provider-crash-window-probe.mjs exit=0
```

`real-provider-wire-usage-probe.mjs` 的同一真实 `audit/Qwen3.5-27B` provider 输出为：stream event sequence 以 `message_end` 结束但 `usageEventTypes=[]`；stream receipt `count=1/hasUsage=false/hasCost=false`；非流式 `complete()` 返回 `resultUsage={inputTokens:21,outputTokens:6,totalTokens:27}`，其 receipt 同样 `hasUsage=false/hasCost=false`。这把 provider result usage、SSE wire usage 和 M12 receipt 放在同一真实 provider 对照中，证明当前 durable invocation owner 没有承接 usage/cost；不能外推所有 provider 部署均不发送 usage event。

`real-provider-crash-window-probe.mjs` 的真实 provider 已返回 `finishReason=stop` 和 usage `21/6/27`，随后 child 在 invocation `append()` 等待窗口被 `SIGKILL`。重启前 JSONL 行数为 `0`、`.pending` 有一条 `responseComplete=false` 记录；构造 fresh `JsonlInvocationLogSink` 后仍为 `jsonlLines=0`、同一 `.pending` 保留，恢复状态为 `none-on-construction`。这是受控 append-window crash simulation，不声称覆盖任意 OS 指令点；它直接证明当前 sink 不恢复 pending，已完成 provider result 可能没有 durable terminal receipt，阻塞 M13.b.2/X05 crash recovery acceptance。

两条 probe 均由各自 `finally` 清理临时 SSH/provider 资源；不新增 issue，24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 真实 retry、restart dedup、Gateway abort 与 permission restart 续证

本轮在当前 checkout 重新运行以下真实 provider/Gateway probe，均 exit=0，且各自清理临时资源：

```text
env -u NODE_OPTIONS node --import tsx C/real-provider-restart-dedup-probe.mjs       exit=0
env -u NODE_OPTIONS node --import tsx C/real-provider-retry-receipt-probe.mjs      exit=0
env -u NODE_OPTIONS node --import tsx C/real-gateway-abort-probe.mjs                exit=0
env -u NODE_OPTIONS node --import tsx C/real-gateway-permission-restart-probe.mjs  exit=0
```

真实 restart-dedup 输出：两个独立 Qwen 子进程各执行一次，reader 看到 `receiptCount=2`，两条 `requestLogId=real-restart-dedup-request-log` 相同，均为 `outcome=success/responseComplete=true`，均无 usage/cost。固定 ID 是显式 replay 模拟，不声称覆盖任意 crash instruction point；它仍直接证明当前跨进程 JSONL sink 不维护 request-ID uniqueness。

真实 retry receipt 输出：`fetchCalls=2`；第一条为 `attempt=1/incomplete/responseComplete=false/responseBytes=53`，第二条为 `attempt=2/success/responseComplete=true/responseBytes=1390`，两条 `requestLogId` distinct，但 `hasUsage/hasNativeCost/hasCostUsd` 全为 false。第一条响应由 probe 主动截断，不能当作真实网络故障注入；第二次请求确实到达真实 Qwen，M12 retry identity 有记录而 M13/X05 durable settlement 仍缺失。

真实 Gateway abort 输出：首个 `assistant_text_delta` 后第二条认证 WebSocket 调用 abort，wire/durable run 收敛为 `turn_completed(finishReason=aborted_streaming)` 与 `state=aborted`，`run.result.usage={}`，但 `receiptCount=0`、`invocationPaths=[]`。该结果不证明远端计算停止，也不产生 provider attempt 的 durable usage/cost/settlement。

真实 permission restart 输出：首进程在 `permission_request` 后被替换；替换进程将 run 标记为 `interrupted` 并保留事件，但 `reconnect(previousBinding)` 为 `stale_binding`，`listPermissions`/replay requests 均为空。该结果证明 run/event durability 与 permission coordinator/pending binding 的跨进程恢复不一致，X12/M17 restart replay 仍失败。

以上续证不新增 issue，24 项 `[P*]` 继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 source-TS auxiliary / title / public-host accounting 续证

本轮重新运行当前 checkout 的 targeted boundary probes，命令 exit=0：

```text
env -u NODE_OPTIONS node --import tsx C/model-boundary-probes.mjs \
  auxiliary-accounting post-turn-model-accounting public-host-model-accounting \
  judge-accounting retry-calibration
```

实际输出：

```text
auxiliary-accounting:
  transport=stdio, sends=3, models=[m,judge,m], toolCalls=1,
  staged=2, appended=2, settlements=2,
  knownCostUsd=0.7, providerReportedCostUsd=0.9, result=success

post-turn-model-accounting:
  sends=2,
  calls=[session_title_generation(signal=true,hasInvocation=false),
         prompt_suggestion_generation(signal=true,hasInvocation=false)],
  settled=0, staged=0, appended=0

public-host-model-accounting:
  responseStatus=200, sends=1,
  call.signal=true, streamTimeoutMs=1234, hasInvocation=false,
  staged=0, appended=0, settled=0,
  accountingOwner=none mounted at public host model port

judge-accounting:
  sends=2, staged=1, appended=1, attempts=1, knownCostUsd=0.3

retry-calibration:
  sends=2,
  baseline={actualInputTokens:30,estimatedInputTokens:20},
  finalAttemptInputTokens=20
```

这些是 source-TS/fake-provider 边界证据：主模型与 judge/auxiliary 实际发送次数可观察，但 auxiliary 的第三次 provider send、M18 两次候选调用和 public-host 一次调用没有独立 invocation/accounting owner；retry calibration 又把 assembled usage 基线与最终 attempt 粒度分开。它们直接支持现有 `[P1]` auxiliary、M18 title/suggestion、public-host 和 retry-calibration 问题，但不替代真实 provider、跨重启 storage 或部署验收，也不新增 issue。

## 2026-10-18 真实 provider cancel 与 Router cancel settlement 对照续证

本轮在当前 checkout 重新运行：

```text
env -u NODE_OPTIONS node --import tsx C/real-provider-stream-abort-accounting-probe.mjs exit=0
env -u NODE_OPTIONS node --import tsx C/real-router-stream-abort-settlement-probe.mjs  exit=0
```

直接 provider stream 在首个 `text_delta` 后取消：`eventTypes=request_started,message_start,text_delta`、`textDeltaCount=1`、`caught=AbortError`；唯一 receipt 为 `attempt=1/outcome=aborted/responseComplete=false/responseBytes=465`，没有 usage/nativeCost/costUsd，也没有第二 attempt。

同一真实 Qwen provider 经 Router adapter 在首个 delta 后取消：`settlement.attemptCount=1`，attempt `status=cancelled`，内存 settlement usage 为 `22/1/23`、`usageSource=estimated`、`costUsd=0.0000125`、`costSource=built_in_estimate`；本次对应 durable receipt `count=1/outcome=aborted/responseComplete=false/responseBytes=465`，但 `hasUsage=false/hasNativeCost=false/hasCostUsd=false`。

此前一次 Router abort 受控运行在 250ms 检查时曾观察到 `receiptCount=0/pathExists=false`；本次在相同 probe 上观察到 `count=1`。这是两次不同观察，原因尚未通过 instrumentation 确认，不能推断为取消后的时序影响。无论 count=0 还是 count=1，Router 的 estimated settlement 都没有转化为带 usage/cost/settlement identity 的 durable attempt；直接 provider 路径也没有计账字段。因此该续证继续支持 M12/M13/X05 的取消/持久账失败，不新增 issue，24 项保持 open、active、未验收、未通过。

## 2026-10-18 全量 model-boundary 与真实 Router settlement checkpoint

本轮在当前 checkout 运行：

```text
env -u NODE_OPTIONS node --import tsx C/model-boundary-probes.mjs exit=0
env -u NODE_OPTIONS node --import tsx C/real-router-settlement-receipt-probe.mjs exit=0
```

全量 boundary 输出继续复现：`materialize_prepared_request.hasAbortSignal=false`、`evaluate_request_budget.hasAbortSignal=false`、judge `providerSignalAborted=false`、过期 operation deadline 下 `sends=1/stream=resolved`、auxiliary `sends=3/staged=2/appended=2/settlements=2`、M18 title/suggestion 两次调用 `hasInvocation=false`、public-host `staged=0/appended=0/settled=0/accountingOwner=none`、restart dedup `lines=2` 同一 requestLogId、终态 delivery `streams=3/deliveryChains=3`。该脚本不运行六态 opaque matrix，其 `complete/reconstructable=true` 结论来自此前独立 matrix probe，不能计入本次全量 boundary 输出。这些 deterministic/source-TS 结果按既有问题分别登记，脚本整体 exit=0 不表示模型侧门禁通过。

真实 Router settlement 复验通过 Qwen3.5-27B 产生 `message_end`；`settlement.attemptCount=1`、usage `10/6/16`、`usageSource=estimated`、`costUsd=0.000014`、`costSource=built_in_estimate`，但同一 `logicalCallId` 的唯一 durable receipt 为 `success/responseComplete=true` 且 `usageKeys=[]/hasUsage=false/hasNativeCost=false/hasCostUsd=false/hasSettlementId=false`。该对照再次证明 Router/M13 内存结算与 M12 invocation JSONL 不是同一完整持久 attempt 事实；不新增 issue，24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 门禁矩阵复跑：Router retry/barrier、Gateway permission、ACP 与部署

本轮当前 checkout 的门禁命令均正常退出：

```text
env -u NODE_OPTIONS node --import tsx C/real-router-internal-retry-settlement-probe.mjs       exit=0
env -u NODE_OPTIONS node --import tsx C/real-router-settlement-durability-barrier-probe.mjs exit=0
env -u NODE_OPTIONS node --import tsx C/real-gateway-permission-matrix-probe.mjs            exit=0
env -u NODE_OPTIONS node --import tsx C/acp-stdio-method-matrix-probe.mjs                   exit=0
```

真实 Router retry：`fetchCalls=2`；Router settlement 仍只有一个 completed attempt，estimated usage `10/7/17`、cost `0.0000155`；同一 `logicalCallId` 下两个底层 receipt 分别为 `attempt=1/incomplete` 与 `attempt=2/success`，`requestLogId` distinct，usage/nativeCost/costUsd 全缺失。

真实 Router durability barrier：append gate 已开始但未释放时 `receiptBeforeRelease=false`，`settlementReturnedBeforeRelease=true`、耗时 `0ms`；释放后才出现唯一 JSONL receipt。M13 settlement 返回不是 M12 durable append 完成屏障。

真实 Gateway permission：allow 的一次工具调用后为 `gateway_submit_failed`，durable run `failed/error/usage=null`，1 条 receipt 无计账；deny/timeout 各阻止工具并发起第二次真实模型请求，durable run `completed/turn_completed/usage={}`，各 2 条 receipt 仍无 usage/nativeCost/costUsd。

ACP method matrix：`initialize`、`session/new`、`session/prompt`、`session/cancel`、`session/update` 五个请求全部返回 Module Protocol `INVALID_KIND`，`jsonRpcAccepted=false`。

部署只读门禁：`appctl=<missing>`；`kubectl config current-context` 为 `current-context is not set`；`kubectl get --raw=/version` 对 `localhost:8080` refused。以上结果不新增 issue，24 项 `[P*]` 继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 Gateway abort / accounting restart / ACP permission direction 续证

本轮重新运行：

```text
env -u NODE_OPTIONS node --import tsx C/real-gateway-abort-probe.mjs             exit=0
env -u NODE_OPTIONS node --import tsx C/real-provider-accounting-restart-probe.mjs exit=0
env -u NODE_OPTIONS node --import tsx C/acp-permission-direction-probe.mjs       exit=0
```

真实 Gateway abort：在真实 Qwen provider 已产生一个 `assistant_text_delta` 后，第二条认证 WebSocket 的 abort 使 wire 和 durable run 收敛为 `turn_completed(finishReason=aborted_streaming)`、`state=aborted`、`run.result.usage={}`；`receiptCount=0`、`invocationPaths=[]`，因此 provider attempt 的取消、usage、cost 和 settlement 未进入 M13 权威账。不推断远端计算已停止。

真实 Qwen accounting restart：子进程 `complete()` 返回 `resultUsage={inputTokens:22,outputTokens:7,totalTokens:29}`，子进程内有 1 条 receipt；独立 reader 读到 `outcome=success/responseComplete=true`，但 `usageKeys=[]/hasUsage=false/hasNativeCost=false/hasCostUsd=false/hasSettlementId=false`，`durableSettlement=false`。跨进程可读不等于 durable settlement。

ACP permission direction：将契约中的 `session/request_permission` 作为 client-to-server 输入送入现有 stdio 入口，收到 Module Protocol `INVALID_KIND`、`jsonRpcResponse=false`、`executionStarted=false`。该反向输入只能证明当前入口不是 ACP JSON-RPC dispatcher，不能反向证明 agent-to-client permission event 已实现；标准 ACP permission bridge 仍未验收。

部署门禁同次复验仍为 `appctl=<missing>`、`current-context is not set`、默认 API `localhost:8080` refused。该 checkpoint 不新增 issue，24 项继续全部 open，C 组保持 active、未验收、未通过。

## 2026-10-18 Gateway permission durable projection 当前复跑

本轮单独重新运行 `env -u NODE_OPTIONS node --import tsx C/real-gateway-permission-matrix-probe.mjs`，exit=0。三个真实 Qwen case 的关键输出如下：

```text
allow:
  permissionRequests=1, toolCalls=1, modelRequests=1,
  terminal=gateway_submit_failed,
  durableRun=failed/error/usage=null,
  receipts=1, receipt usage/nativeCost/costUsd absent

deny:
  permissionRequests=1, permissionDenied=1, toolCalls=0,
  modelRequests=2, terminal=turn_completed,
  durableRun=completed/turn_completed/usage={},
  receipts=2, receipt usage/nativeCost/costUsd absent

timeout:
  permissionRequests=1, permissionDenied=1, toolCalls=0,
  modelRequests=2, terminal=turn_completed,
  durableRun=completed/turn_completed/usage={},
  receipts=2, receipt usage/nativeCost/costUsd absent
```

allow 的 permission decision 与一次工具副作用可达，但后续 Gateway submit 稳定失败；deny/timeout 的第二次真实模型请求能完成 wire/durable turn，`run.result.usage={}` 且 invocation receipt 无计账字段。Qwen SSE 未观察到 usage event，不能以独立 complete() 的 usage 推断本次 Gateway stream 已收到 usage 后丢失。该运行加强 M13/X05 与 X12 permission 后续链失败，不单独证明 c.2 projection 丢失，不新增 issue，24 项继续全部 open、active、未验收、未通过。

## 2026-10-18 M13.c.2/X05 双 turn nativeCost projection 对照

新增 C-only `session-native-cost-projection-probe.mjs`，运行：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/session-native-cost-projection-probe.mjs
env -u NODE_OPTIONS node --import tsx --test tests/session/session-projection-driver.spec.ts tests/session/session-projection-registry.spec.ts
```

probe exit=0（断言成功复现现状），现有 focused tests 为 11 pass / 0 fail / 0 skip。Node 仅报告 experimental SQLite warning。本轮采用源码 AgentSession、InMemorySessionEventStore 和默认 projection registry；TurnRunner 是只负责提交 result/调用 settle 的 fixture，没有 provider、真实工具、native 文件持久化或新进程恢复。

| 同一双 turn 输入 / 路径 | 当前输出 |
| --- | --- |
| raw turn_result usage | `3/2/5/nativeCost=.5`，`7/4/11/nativeCost=.25` |
| live / cold / checkpoint / checkpoint 加第二 turn tail / hydrate | summary tokens 全为 `10/6/16`，nativeCost 均不存在 |
| 上述五种状态的 web-history.latestTurnUsage | 最新 turn `7/4/11/nativeCost=.25`；该字段不是累计成本 |
| 带 projections 的实际 AgentSession.snapshot() | 第一 turn `3/2/5`，第二 turn `10/6/16`，均无 nativeCost |
| 无 projections 的实际 AgentSession.snapshot() | 第一 turn 成本 `.5`，第二 turn tokens `10/6/16`、累计成本 `.75` |
| projectAgentTranscriptEntries(entries).usage | tokens `10/6/16`，nativeCost 不存在 |
| probe 给第一 turn checkpoint 预填 nativeCost=.5 | codec restore 保留 `.5`；追加第二 turn result 后 nativeCost 再次不存在 |

定位：`AgentTranscriptProjections.ts:300-320,533-541` 的 reducer 调用遗漏 nativeCost 的 mergeUsage；checkpoint codec (`SessionProjectionCheckpointCodec.ts:82-99`) 可以保存并还原该字段。因而不是 codec 本身不能表达成本，而是 reducer 的聚合遗漏；checkpoint 缓存现有缺失状态，或在下一条 result 后再次丢失预填字段。`AgentSession.ts:195-198,363-371` 的两种路径分别取 fallback merge 和 summary projection，解释 snapshot 差异。

沿用 `A/issues.md:27` 的 A-USAGE-001，不新增 C issue。A 的 native JSONL/reopen 证据 (`A/evidence.md:198,268-274`) 属于 A 的历史运行，本次内存 probe 不冒充该证据。11 个既有测试验证 projection 基础行为，不能关闭此差异，也不能证明真实 provider 的成本已接入 durable owner。M13.c.2/X05 继续失败，24 项 C 问题全部 open，整体 active、未验收、未通过。

同时校正证据归因：Router cancel 的 receiptCount 历史为 0、最近为 1，原因未确认；全量 boundary 不执行独立六态 opaque matrix；Gateway stream 的空 usage 不能借独立 complete() 请求证明字段丢失。此前对未跟踪 C 目录运行 `git diff --check` 不覆盖其内容，不能作为该目录 whitespace 通过的证据；本轮改为直接检查实际文件内容。

验证结果：新增 probe 的 `node --check` exit=0；直接扫描本轮四个改动文件（README、coverage、evidence、新 probe）未发现行尾空白；C 目录 33 个 `.mjs` 均有 README 链接，README 相对链接目标全部存在。HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`。本轮只编辑上述 C 目录文件，没有生产代码/测试/build/dist/部署改动或 commit/push。

## 2026-10-18 Gateway permission fixture 更正与真实 provider 对照

上一 goal turn 分类为 progress：新增双 turn projection 对照并校正归因。本轮检查未闭合的 permission 证据，发现旧工具 fixture 返回值是 `{type:"text",text:...}`。实际 `PilotDeckToolExecutionOutput` (`src/tool/protocol/types.ts:154-159`) 要求 `content: PilotDeckToolResultContent[]`。`ToolRuntime.ts:387-394,428-431` 取 output.content 构造 executedResult，后续失败时仍可返回该结果；`src/tool/protocol/result.ts:60-61` 对 result.content 调 map，非法返回值由此不能作为合法 permission 链的反例。

仅修改 C 目录三个 probe 的工具输出为 `{content:[{type:"text",text:"audit_tool completed"}]}`；matrix 保留 `--legacy-invalid-tool-output` 和 `--allow-only` 以明确重现旧输入；默认合法模式新增 completed、两次模型请求、两条 receipt、无 gateway_submit_failed 的断言。没有改生产代码、测试、构建或部署。

真实 Qwen3.5-27B 对照命令（临时 SSH 转发 jinan40:8000）：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --allow-only --legacy-invalid-tool-output
```

两条命令均正常 exit=0。结果：

| 工具契约 / 权限 | permission / denied | tool effects | model requests / receipts | durable terminal |
| --- | --- | --- | --- | --- |
| 合法 content-array / allow | 1 / 0 | 1 | 2 / 2 success | completed / turn_completed / completed / usage={} |
| 合法 content-array / deny | 1 / 1 | 0 | 2 / 2 success | completed / turn_completed / completed / usage={} |
| 合法 content-array / timeout | 1 / 1 | 0 | 2 / 2 success | completed / turn_completed / completed / usage={} |
| legacy-invalid / allow | 1 / 0 | 1 | 1 / 1 success | failed / error / usage=null；gateway_submit_failed / undefined.map |

合法六条 receipts 和 legacy 一条均无 usage/nativeCost/costUsd。此对照撤回旧“合法 Gateway allow 后续链稳定失败”的生产归因；没有删除历史 raw/output，也未关闭其他独立问题。非法 extension 输出的健壮性不在本轮正常 permission 门禁内，不据此新增 C issue。Qwen SSE 当前无 usage event，空 run usage 不能由独立 complete() 推定为同请求字段丢失。

### 同进程 WebSocket permission 重连

旧 reconnect probe 有额外观测错误：modelRequests=[] 声明后从未填充，receiptFiles 也只读未配置的根目录；不能据这两个空数组断言没有第二模型请求或 receipt。修正为从同一 run_events 计数、显式临时 invocation root 并递归读取 JSONL；等待 durable terminal 后读取。cleanup 改用 owned `local.dispose()`，旧未 await 的 gateway.dispose 不作为 cleanup 证据。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs
```

正常 exit=0。新 binding generation=2，`replay.outcome=reconnected/requestCount=1`，旧 decision=false、新 decision=true，tool effects=1。durable run 为 completed/revision=68/lastSeq=67/usage={}，run_events 含两次 model_request_started，最后为 turn_completed；递归 reader 读取两条 success receipt，无 usage/nativeCost/costUsd。原 socket 在 permission 后关闭，原 stream 收到 client_stream_error；本次通过新连接 run_get/run_events 查询继续执行的结果，没有尝试自动重订阅输出流。因此同进程 rebind/后台 continuation 有正向证据，自动 stream reattach 仍未验证。撤回旧“后台 failed/没有第二 provider 请求”的结论。

### 跨进程 pending permission 门禁

同样修正工具返回值后运行 `real-gateway-permission-restart-probe.mjs`，正常 exit=0。`permissionRequestId=11dff417-9267-4744-95c5-d0d193bf4731`，旧进程 run=running/revision=8/lastSeq=7；替换进程 run=interrupted/revision=9/lastSeq=7，保留 permission_request event，但 reconnect=stale_binding、requests=[]、listPermissions.requests=[]。该探针在工具执行之前替换进程，合法 fixture 不改变其负向结果；跨进程 pending permission replay/reconciliation 仍缺失。

本轮没有标准 ACP 或部署新证据，不把此前 INVALID_KIND/appctl 缺失重复描述为当前复跑。权限正常分支与同进程 rebind 的正向控制不能替代 durable accounting、ACP、跨进程 pending state 或部署验收。24 项 C issue 全部 open，整体 active、未验收、未通过。

补强断言后再次运行 reconnect，正常 exit=0：requestId=`af406830-c3d1-4334-8ee5-5b1061085e4d`，replay=1、stale=false/new=true、tool=1、modelRequests=2、run completed/revision=32/lastSeq=31，两个 success receipts 缺计账。终态后调用 `local.dispose()` 的两次运行均正常退出，不能再把旧 cleanup 挂起作为当前 probe 结论。

本轮验证：三个修改后的 probe 均 `node --check` exit=0；直接检查 README/coverage/evidence 和三个 probe，无行尾空白；33 个 `.mjs` 均有 README 链接，README 相对目标存在。git status 中已有生产代码/测试改动仍保留，本轮只写六个 C 目录文件，无 commit/push/build/deploy。下一证据缺口是自动重新订阅结果流、标准 ACP 接线与跨进程 pending permission/settlement，不能从当前 run_get/run_events 查询结果推定已完成这些路径。

## 2026-10-18 公开 SDK 运行观察恢复与 E-05 联验

上一 goal turn 属 progress：合法/非法工具输出对照撤回了 Gateway permission 的误归因。本轮补读公开 SDK 与 wire 合同，明确 `packages/sdk/src/types.ts:1538-1545` 的 runs.observe 是 Promise 分页，runs.reattach 返回 run record；`client.ts:3436-3450,3479-3500` 只调用 run_events/run_reattach。Gateway `InProcessGateway.ts:2495-2497` 的 runReattach 直接委托 runGet，WebSocket dispatcher `GatewayWsConnection.ts:282-290` 是 request/response。因此“reattach 自动恢复原 stream”不属于当前接口已实现的行为，不把其缺失另列为正常合同失败。

在 C-only reconnect probe 新增可选 `--sdk-observation`，导入源码公开 `createPilotDeckClient` 和真实 `GatewayTransport`。permission rebind 使用第二个 web client；SDK 使用自己第三条真实 WebSocket，只查询同一 project/session/run，不重新 submit，不回答 permission，不启动新 turn。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs --sdk-observation
```

先以完成后的分页补读作为 control，正常 exit=0：permission prefixSeq=7，SDK reattach 当时返回 running；turn 完成后 observe(limit=2) 分 21 页读到 seq=49。每条 seq 严格递增1，nextSeq 等于最后条目，完整尾部与直接 run_events 深比较相等，最后 turn_completed；最终游标再读为空。tool=1，modelRequests=2，durable completed/usage={}，两个 success receipts 无 usage/nativeCost/costUsd。

随后把 observe 轮询提前到 permission decision 前，与同一真实 Qwen run 并行。当前 probe 正常 exit=0：requestId=`e8024090-7656-468c-821d-73f87ac3fe1d`，prefixSeq=7，`observedWhileRunning=true`；24 个非空分页（每页1或2条）和61个空 poll，最终 seq=36，连续 tail seq 8..36 与 durable run_events 完全一致、最后 turn_completed。SDK get=completed，run revision=37/lastSeq=36。旧 decision=false、新 decision=true，tool=1、modelRequests=2，两个 success receipts 仍无计账。原 firstStream 仅到 permission 后 socket closed，不宣称原流重开；这是使用现有合同显式轮询恢复观察的正向证据。

两个版本均调用公开 `sdk.runs.result({sessionId,projectKey,runId})`，实际都返回 `errorCode=run_not_found`，尽管同 scope 的 SDK get/observe 与直接 Gateway run_get 已能读取 completed/完整事件。当前 `client.ts:311-316` 的 validateRunReference 只返回 sessionId/runId，`client.ts:3451-3465` 以该 reference 调 readDurableRunEvents；后者 `client.ts:794-817` 只在 reference.projectKey 有值时附上 scope，因此 result 的后续 run_events 丢失 projectKey。沿用 `E/issues.md:53-59` 的 E-05，此次为真实 provider/permission/reconnect 的扩大适用证据，不新建 C issue、不改 E 文档。run_not_found 被单独记录，不计作 result acceptance；probe exit=0 只说明观察断言和该诊断记录完成。

结论：显式 SDK 游标恢复（完成后和运行中）局部通过，scoped SDK result 仍失败；不证明进程重启 pending permission 恢复、durable cost settlement、所有 cursor gap/retention/large-history 或标准 ACP/部署通过。24 项 C 问题保持 open，整体 active、未验收、未通过。HEAD 当前读取仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`。

本轮验证：修改后的 reconnect probe `node --check` exit=0；直接检查 README/coverage/evidence/probe 四个改动文件无行尾空白；33 个 probe 的 README 链接及相对目标存在。两次真实运行均正常退出，临时 Gateway/provider tunnel 由各自 finally 清理；未修改生产代码、测试、构建、部署或其他组文件。后续应继续标准 ACP、跨进程 pending permission/settlement 与部署门禁，不重复把已验证的显式 cursor 查询列为缺失。

## 2026-10-18 真实 Router settlement 并发查询与 invocation 隔离

上一 goal turn 分类为 progress：公开 SDK 的显式 cursor 恢复补齐了真实局部证据。本轮转向 M13.b.2 尚未实测的并发查询；重读 `accountingModelInvokerPort.ts:10-83`、`routerModelInvokerAdapter.ts:27-94`、`sidecarDefaultModuleDispatcher.ts:65-99` 与既有 accounting 测试。wrapper 在 stream finally 完成 native settlement 后才缓存账单，公开 settleInvocation 只读取缓存并 structuredClone；Router 的 attempts 按 prepared 对象和 invocationId 分层。dispatcher 自有 settled map 的双端 wire 并发行为未在本轮测试。

仅扩展 C 中 `real-router-settlement-receipt-probe.mjs`，新增 `--settlement-concurrency`，对实际 model runtime fetch 和真实 sink stage/append 计数：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --settlement-concurrency
env -u NODE_OPTIONS node --import tsx --test tests/router/invocation-accounting.spec.ts
```

先运行单 invocation 并发查询 control，再加入第二个真实 invocation；两次 probe 均正常 exit=0。最终版本输出：

| 检查 | 结果 |
| --- | --- |
| 首个真实 Qwen text_delta 暂停时同时查询4次 | 全部 rejected：Model invocation must be closed before settlement |
| stream 完整关闭后16次并发查询 | 均 deepEqual 同一账单；one attempt/estimated usage 10/6/16、built_in_estimate cost .000014 |
| 修改首份结果的 usage/cost/knownCost/attempts 数组 | 第二份及后续查询不变；返回值与缓存隔离 |
| 上述查询期间 provider fetch | 仍为1，没有额外 provider request |
| 同 prepared、第二 invocationId（turn-2）再次真实调用 | distinct attemptId；第一 invocation 的历史查询不变；总 fetch/stage/append=2/2/2 |
| 两个 durable receipt | 不同 requestLogId，对应各自 logicalCallId，均 success，无 usage/nativeCost/costUsd/settlementId |

最终第一 requestLogId=`21f61cc0-67b5-4fb4-886d-2a293529002e`，第二=`c6475079-274f-491e-984a-9430d2d6e291`。两次调用使用同一 prepared request，第二 invocationId 为 `c-router-settlement:model:1:second`；不是跨进程恢复、provider generation replacement 或同一 invocationId 重执行。既有 Router accounting source-TS suite 为7 pass/0 fail/0 skip，涵盖合成 fallback/transient/zero、取消费用、配置估算及 Loop budget 边界，不把其合成 provider 成本称为真实账单。

结论：M13 进程内查询幂等、关闭前拒绝、克隆隔离与不同 invocationId 顺序复用有真实正向控制；durable authoritative attempt accounting 仍缺失。并发 stream、sidecar wire 并发、同 invocationId 重复执行和跨进程缓存恢复仍不由本次证据证明。24 项 C issue 全部 open，整体 active、未验收、未通过。本轮未运行 ACP/部署检查，不继承为当前复验。

本轮修改的 probe `node --check` exit=0；直接读取 README/coverage/evidence/probe 四文件检查行尾空白通过，33 个 probe 的 README 链接与相对目标存在。仅写 C 目录四个文件，无生产代码/测试/build/dist/部署修改，无 commit/push；所有本轮命令均已正常退出。

## 2026-10-18 真实 HTTP consumer-return / signal-abort 与 Router settlement

上一 goal turn 属 progress：真实 Qwen settlement 的关闭前拒绝、并发查询/克隆隔离与不同 invocationId 顺序复用已补证。本轮转向已有 early-close 审计终态问题，把 deterministic HTTP 反例扩大为真实 provider；不新建 issue。

源码当前 `streamModel.ts:299-373` 在 yield 后只有正常/catch 路径调用 finishInvocation，无 consumer return 的 finally；`readServerSentEvents` 的 `streamModel.ts:1085-1089` finally 会 cancel reader。两者不同层次，需要分别实测。C-only provider probe 增加 `--consumer-return`；fetch 仍真实转发 Qwen，仅装饰原始 response body 的 getReader，将 read/cancel 计数并委托原 reader，没有合成响应、截断字节或改生产实现。sink 同样计数并委托真实 JsonlInvocationLogSink。Router probe 的同名 flag 首 text_delta 后 break，保留原 signal-abort 默认路径。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-stream-abort-accounting-probe.mjs --consumer-return
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-stream-abort-accounting-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-stream-abort-settlement-probe.mjs --consumer-return
```

三条命令均正常 exit=0：

| 同一真实 provider / 退出路径 | 本地结果 | 持久调用事实 |
| --- | --- | --- |
| 直接 runtime consumer return | events=request_started/message_start/text_delta；signal=false，无异常；fetch=1，readerCancel=1，responseBytesRead=686 | stage=1/append=0，JSONL=0，pending=1 (`fd9d07e6-1814-496a-b178-3c2ae96ae717`) |
| 直接 runtime signal abort | textDeltaCount=2，signal=true，AbortError；fetch=1，readerCancel=2，bytesRead=685 | stage=1/append=1；一条 aborted/responseComplete=false/responseBytes=685 receipt；pending=0；usage/nativeCost/costUsd 均无 |
| Router adapter consumer return | first delta 后 break，signal=false，无异常；settleInvocation 返回1 attempt/cancelled、estimated usage=22/1/23、built_in_estimate cost=.0000125 | stage=1/append=0，JSONL path 不存在，pending=1 (`ef09b0c0-7e73-469a-9ed1-37410489f9ef`) |

pending 中的初始 `outcome=success,responseComplete=false` 是 beginInvocation 保存的请求阶段值，不是 provider 成功或已结算事实。readerCancel 计数只证明委托的本地 reader.cancel 已调用且 generator 正常退出；不证明远端 GPU/请求计算已停止。signal-abort 路径 readerCancel=2 分别来自 abort handler 和 finally；不把重复 cancel 视为重复 invocation terminal。

Router `RouterRuntime.ts:777-806` 的 finally 无论消费者关闭与否都会创建 attempt accounting；`!attemptFinished` 分类 cancelled，因此当前 Router 可正常结算而底层 finishInvocation 未触发。M13 内存账不修复 M12 durable terminal，也不把 `.pending` 自动变成权威账。与此前 Router signal-abort count=0/1 的不同观测分开：本轮 consumer-return 有确切 append 调用计数0，不将其归因为异步 append 等待不足。

结论：已有“提前关闭流后没有写入调用审计终态”得到真实 HTTP 与 Router 两层加强；Google SDK 仍只有 stub drain 证据，未扩大为所有协议或真实 SDK 接受。24 项 C 问题全部 open，整体 active、未验收、未通过。此次没有 ACP 或部署复跑，不把旧环境门禁记作新证据。

验证：两个修改的 probe 均 node --check exit=0；README/coverage/issues/evidence/两 probe 的实际内容无行尾空白；33 个 probe 的 README 链接及相对目标存在。只编辑 C 目录这六个文件，未改生产代码/测试/构建/部署或其他组，无 commit/push；本轮运行均已正常退出。

## 2026-10-18 同 invocationId 重执行与真实 dispatcher 终态重入

上一 goal turn 属 progress：consumer-return 的真实 HTTP/Router audit terminal 缺口已补证。本轮针对 M13.b.2 同 invocationId 重执行，扩展 C-only `real-router-settlement-receipt-probe.mjs`，保留默认和已有 concurrency 模式，新增互斥参数：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --repeat-invocation
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --dispatcher-reentry
```

第一条直接重复调用同 prepared 对象和 context.invocationId，完整消费两条真实 Qwen stream，正常 exit=0：providerFetchCalls=2、stage/append=2/2；同 logicalCallId 的两条 success receipts，requestLogIds=`59125814-5a7e-482d-ab66-2df261f08cc9` 和 `1fb2003e-db3b-4aa1-ba9c-14f2dedc053f`。第二次 settle deepEqual 第一账，仍只有首 attempt `a414dffd-2a9e-41c5-b9ed-9bbe685eff14`、estimated cost=.000014；第二次实际发送未进入返回账。

第二条使用生产 source `createSidecarDefaultModuleDispatcher`/composition，Router adapter 包一层只观察并 clone 已返回账的 delegate；input.host.invocationLogSink 与 input.execution.workspaceId 绑定真实 sink。先 prepare，再 stream_next 消费至 done，然后以新 messageId/requestId 对同 preparation 再拉取至 done，最后 settle。没有真正 stdio/TCP transport、不执行 wire replay、不重新 prepare。

开发 probe 时保留两次 exit=1 限制：首轮错误预期 final bill 应等于首 attempt，实际返回第二 attempt，断言失败；第二轮 sink/workspace 错放顶层 input，未经过 dispatcher 的正式 host/execution 字段传递，reader 得到 ENOENT。前两轮均为 probe 假设/装配错误，不记作 production failure 或 probe pass；后续按当前 `sidecarDefaultModuleDispatcher.ts:486-502` 合同修正。

最终正确装配正常 exit=0：fetch/stage/append=2/2/2，两个不同 attemptId 为 `567477a4-31c3-46f9-89af-020d53f43047` 与 `b9608228-5d51-4430-b9cc-ff21286b6c14`。final settlement 只含第二 attempt，knownCostUsd=.000014；两次已观察到的 estimated cost 合计 .000028。两个真实 receipts (`ad699d87-f040-482f-a589-462fc594b7de`、`ac34f4c5-a69b-4bc6-b9f1-035bb25f277f`) 同 logicalCallId，均 success，无 usage/nativeCost/costUsd/settlementId。该估算差额不是 provider 报告的真实费用，不据此计算实付损失。

源码解释：`routerModelInvokerAdapter.ts:70-75` 对同 prepared/invocationId 重开时覆盖 attempt records；外层 `accountingModelInvokerPort.ts:68-70` 对已缓存 id 不再覆盖，所以直接端口返回首账。dispatcher `sidecarDefaultModuleDispatcher.ts:138-157` 在 done 时删除 iterator，下一 pull 重建且克隆 prepared，再覆盖 preparations，使最后查询命中第二 prepared 对象的账。两路径表现不同，但都接受两次实际执行并只返回单次 attempt。

沿用已有“dispatcher 对已结束 preparation 再次 stream_next 会重新发送”，补充 M13/X05 影响，不新建 issue。默认消费者一般在 done 后停止；相同 wire messageId 的 replay cache 不在本次测试范围，不能将本反例写成普通网络重传必重复执行。不同 invocationId 正常复用与只读并发 settle 的正向结果仍有效。24 项 C 问题全部 open，整体 active、未验收、未通过；ACP/部署/跨进程 settlement 无本轮新接受证据。

本轮验证：修改 probe 的 node --check exit=0；README/coverage/issues/evidence/probe 五个改动文件无行尾空白；33 个 probe 均有 README 链接，README 相对目标存在。只写 C 目录这五个文件，没有生产代码/测试/构建/部署改动或 commit/push；上述运行均已结束，两个失败 fixture 轮次与最终正常复现分开登记。

## 2026-10-18 独立 sink 重叠生命周期下的 pending 覆盖与删除

上一 goal turn 属 progress：同 invocationId 终态重入的两次真实执行只返回单 attempt 账已补证。本轮补齐既有 invocation JSONL 去重问题的 pending owner 边界；HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，只扩展 C 目录既有 probe 与四份审计文档。

源码 `src/storage/invocationStorage.ts:89-121` 的 stage 使用同 requestLogId 的 pending 路径，随机临时文件最终 rename 到该路径；`123-132` 的 append 在自己的内存 Set 之外不校验持久 owner，追加 JSONL 后直接 unlink 同名 pending。先前真实 probe 仅顺序启动两个子进程，不能作为重叠生命周期的运行证据。

新增 IPC gate 模式保留真实 ModelRuntime.complete/JsonlInvocationLogSink：第一子进程完成 Qwen 请求、停在 raw append 之前；第二子进程独立调用 Qwen、stage 后也停在 raw append 前。父进程读取真实 pending 文件，先释放第一 append，检查第二 pending，再释放第二 append；两个进程的生命周期重叠，两个 append 刻意顺序执行。wrapper 只固定 requestLogId，不改 provider response 或 terminal outcome；requestId 仍由生产代码生成。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-restart-dedup-probe.mjs --concurrent
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-restart-dedup-probe.mjs --concurrent --distinct-ids
```

同 ID 模式初次运行 exit=0；补入 distinct-ID 对照后，对照和最终同 ID 复跑均 exit=0，无失败轮次。最终同 ID 输出：

| 观察点 | 实测 |
| --- | --- |
| 第一/第二 requestId | `64d4042f-2db9-4ead-bd00-6898c090ee1a` / `c28740f3-9091-4066-9826-81ef67719597` |
| 第一 stage 后 pending.requestId | 第一 requestId |
| 第二 stage 后原 pending.requestId | 第二 requestId，第一记录已被覆盖 |
| 第一 append 后第二 pending | missing；第二 appendStillHeld=true |
| 最终 JSONL | 两条 success/responseComplete=true，均 requestLogId=`real-restart-dedup-request-log` |
| 两次 complete 结果 usage | 各 input=24/output=9/total=33；两条 receipt 均无 usage/costUsd |

distinct-ID 对照的 requestIds 为 `52d91cd1-2ab6-4769-a8bb-8f5e788ddf7c` / `e19efa5b-cb41-4af3-b6b1-eae5b35211cf`，固定日志 ID 分别为 `real-restart-dedup-request-log` 与其 `-second` 后缀。第二 stage 后原 pending 仍属于第一请求；第一 append 后第二 pending=present、第二 appendStillHeld=true；最终各 ID 一条成功终态。两次结果 usage 也各为24/9/33，receipts 均无计账字段。

结论：同 ID 重放/冲突下没有持久 owner fencing，stage 可以覆盖 pending，其他独立 sink 的 append 可以删除仍未 append 的 pending，并写出重复终态。不同 ID 的对照证明本调度下 pending 隔离有效。该 probe 不是两个同时进行的 provider HTTP 请求或同时 append，不证明自然 UUID 碰撞、生产发生频率、JSONL 字节交错、任意崩溃点或跨进程 settlement 恢复。第二调用已完成 provider 请求但 sink append 尚未释放，也不能写成删除了仍在远端推理的请求。

沿用已有去重问题，不新建编号；24 项 C 问题全部 open，整体 active、未验收、未通过。ACP/部署门禁本轮未复跑，A-USAGE-001/E-05 归属不变。probe 以 append Promise 等待替换原100ms等待，并在 finally 回收自有 children/tunnel/temp；没有修改生产代码、测试、构建、部署或 commit/push。

最终验证：默认 sequential-restart-replay 模式也正常 exit=0，两个子进程结果 usage 各24/9/33，最终同 ID 两条 success receipts，仍无 usage/cost；三种模式均已运行结束。修改 probe 的 node --check exit=0；五个改动文件显式行尾空白检查通过，33 个 probe 的 README 链接及相对目标存在，issue 标题计数仍为24。C 目录为 untracked，以上内容检查不以 git diff --check 替代。

## 2026-10-18 延迟清理期间重复 close 的 source 双端联验

上一 goal turn 属 progress：独立 sink 的重叠 pending owner 与不同 ID 隔离对照已补证。本轮重读 M12/M13 细分合同 `agent-runtime-internals.zh.md:237-272` 和当前覆盖表，选取尚未联验的延迟 close 边界；未重复 ACP 已知 INVALID_KIND 或部署不可用检查。范围仍是 C 目录，生产代码、测试、构建与部署只读。

`sidecarDefaultModuleDispatcher.ts:160-164` 在 await closeModelStream 前先删除 modelStreams entry；`245-248` 才负责 return/next drain。`hostModelInvokerPort.ts:197-207` 的首次 close 会 await module call，但吞掉异常且不校验 ok:false。此次把原 issue 中“dispatcher 只有实际 close 完成才确认 closed”收紧为首次持有 iterator 的 close；独立后续 close 没有共享清理 Promise 的运行证据如下。

扩展既有 `real-router-settlement-receipt-probe.mjs --delayed-close`，保留默认、settlement-concurrency、repeat-invocation 与 dispatcher-reentry 分支。使用真实 Qwen、生产 Router/adapter/accounting、生产 host port 和 dispatcher/composition。source module bridge 将 host 请求包装为 ModuleResponse，未启动 stdio/TCP；第二次 close 是同 preparation、新 messageId/requestId 的直接 dispatcher handler 调用。delegate wrapper 手动转发原 iterator，每次 finally 先停在受控 gate，释放后 return/next 排空实际 Router iterator，不伪造 provider bytes 或响应。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --delayed-close
```

首 text delta 后 host iterator.return 触发首次 close。gate 确认进入后，实测：

| 阶段 | 输出与判断 |
| --- | --- |
| 清理 gate 未释放 | providerFetchCalls=1，stage=1/append=0，delegateClosed=false，hostReturnResolved=false |
| 重复 close | 同 preparation 返回 `{closed:true}`，原 delegate 仍未关闭，首次 return 仍 pending |
| 早期 settle | host→dispatcher 查询拒绝 `Model invocation must be closed before settlement.`；不提前返回普通成功账 |
| 释放 gate | 原 delegate drain 完成、host return 完成，settle 可返回一条 cancelled/estimated attempt |
| 最终内存账与持久状态 | usage=10/1/11，estimated knownCostUsd=.0000065；fetch=1/stage=1/append=0，receipt=0/pending=1，pending.responseComplete=false |

补充 pending identity 的运行正常 exit=0，preparationId=`prepared-ozccgj0gde8-1`，pending requestLogId=`714130f8-1248-4f85-b1ae-d8867d4dbe9d`。初次模式开发运行也 exit=0，没有失败轮次。首次 host close 等待与早期 settle 拒绝是正向控制；重复 close 提前确认加强已有 close owner 问题，取消后无 durable terminal 沿用已有 early-close 问题，不新增编号。

该清理 delay 是受控 delegate gate，不是观测到 Qwen/Google SDK 自然清理延迟；未验证远端计算停止、真实 stdio/TCP 上的并发 close、同 messageId wire replay、断连/重连或 process replacement。不能据此把首次 host return 描述成提前完成，也不能宣称生产网络必然触发重复 close。

同次修改的 dispatcher-reentry 分支已回归，正常 exit=0：fetch/stage/append=2/2/2；first attempt=`ecad3cf2-081a-4336-bdb2-621ee8ec0bfc`，second=`f0d54828-bc5c-4958-bccc-4408fb16de62`，最终仍只保留第二 attempt/.000014，观察到的两笔估算合计 .000028。两条 success receipt (`9cd645a7-a37f-49c7-8778-248286ad65c7`、`8037a1ee-8fc1-4ff3-93a2-fc31d280c99e`) 均无 accounting。该回归用于确认共用 dispatcher 装配分支未被 probe 扩展破坏，不作为新增问题。

24 项 C 问题全部 open，整体 active、未验收、未通过。source 两端延迟 close 的证据缺口已缩小，真实 wire/SDK 与 durable settlement/ACP/部署门禁仍未闭合。

最终版本修整了 gate timeout 清理与 pending 路径读取，delayed-close 再次正常 exit=0，结果相同；preparationId=`prepared-z3mnpgsu20i-1`，pending requestLogId=`b71e372e-1ab6-47dc-922e-baebbb00133d`。修改 probe 的 node --check、五个改动文件显式行尾空白检查、33 个 probe 的 README 链接与相对目标检查均通过，issue 标题仍24项。全部运行已退出；没有生产代码/测试/构建/部署/commit/push 改动。

## 2026-10-18 真实 TCP 默认循环的 module close 串行调度对照

上一 goal turn 属 progress：真实 Qwen source bridge 的重复 close 提前确认与首次 close 等待已分别证明。本轮检查其实际 wire 可达性，HEAD 仍 `44440c9fd23eacc73d0826e662f746bd28da5aa1`。`agentLoopSidecarClient.ts:588-597` 在读取 module_call 后 await sendModuleResponse；`1121-1153` 等待 handler 返回再发送/缓存 response，随后才进入下一次 receive。`agentLoopSidecarServer.ts:486-521` 可同时创建多个 pending call 并逐条 sendForStream；这两个方向的并发能力不同。

新增 C-only `tcp-module-close-serialization-probe.mjs`，生产 `AgentLoopSidecarServer`/`AgentLoopSidecarTcpServer` 在独立 Node/tsx 子进程运行，父进程使用生产 TCP connection 与 runtime factory/protocol loop。fixture execution 同时调用两次 callModule，requestId=close-1/close-2，preparationId 均为 same-preparation；fixture host model handler 首次等待 gate，第二次读取 firstCleaned 状态。没有模型 stream、provider 请求、实际 dispatcher iterator 或模型费用。探针读取 server 的 pendingCalls/streamDeliveryChains 仅用于只读观测，不改变其状态。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs
```

初版正常 exit=0；随后加强为等待两次 module-call 服务端写入链 flush 后才发 IPC 观察信号，最终版也正常 exit=0，无失败轮次。最终输出：

| 阶段 | 直接证据 |
| --- | --- |
| gate 未释放 | sidecarPendingCalls=2，sidecarWritesFlushed=true；host receivedCalls=[close-1]，handlerCalls 仅 close-1/firstCleanedAtEntry=false，firstCleaned=false |
| gate 释放后 | receivedCalls=[close-1,close-2]；第二 handler 的 firstCleanedAtEntry=true，最终 fixture result=success |
| 外推限制 | providerRequests=0，concurrentDispatcherCloseReproduced=false；无 stdio、provider cleanup、断连/重连、进程替换或同 messageId replay |

因此，source dispatcher 直接并发反例仍成立，但默认 host protocol loop 的串行 dispatch 在本 TCP 场景中阻止第二 close 与第一 handler 重叠。不能把上轮反例写成默认 TCP 路径已复现提前确认，也不能以本次 fixture success 关闭 host close throw/ok:false 吞错、Google cleanup、durable terminal 或真实 wire 模型清理的验收。控制的价值在于明确反例适用范围，无新增 issue。

只新增 C 目录 probe 并更新 README/coverage/issues/evidence；未改生产代码、测试、构建或部署，无 commit/push。24 项 C 问题仍全部 open，整体 active、未验收、未通过；ACP/部署本轮无新运行证据。

验证：新增 probe 的 node --check exit=0；五个变更文件显式行尾空白检查通过，34 个 probe 均有 README 链接且相对目标存在，issue 标题计数24。两次 TCP 运行与自有子进程均已正常退出，无待轮询会话。

## 2026-10-18 真实 Qwen 经 TCP 的首次 close 等待与缺失 durable terminal

上一 goal turn 属 progress：真实 TCP 默认循环的串行调度对照限定了 source 并发反例的适用范围。本轮继续补真实模型 wire cleanup，而非重复该 fixture 控制。HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`；只扩展 C 目录既有 serialization probe 和四份文档，沿用 execution-discipline 的局部读取/验证要求。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider
```

独立 TCP 子进程执行 probe fixture，通过生产 `createHostModelInvokerPort` 调用 `prepare/stream_next/close_stream/settle_invocation`；父进程使用生产 runtime factory/protocol loop、默认 dispatcher/composition、Router/adapter、真实 ModelRuntime 和 JsonlInvocationLogSink，不覆盖 model module handler。真实 provider 为 SSH loopback 到 jinan40 的 Qwen3.5-27B；retry 关闭。首 text delta 后子进程主动 iterator.return，无 signal abort。父进程 delegate wrapper 在 finally 的受控 gate 等待，释放后 return/next 排空实际 Router iterator，保持原 bytes/outcome，不伪造 provider 响应。

| 阶段 | 实测 |
| --- | --- |
| 首次 close 进入 gate | receivedCalls=prepare,stream_next×3,close_stream；cleanupEntered=true、firstCleaned=false；子进程尚无 close-resolved，fetch=1/stage=1/append=0 |
| 释放 gate 后 | firstCleaned=true、childCloseResolved=true，随后 wire 调用 settle_invocation |
| 子进程接收的 settlement | invocationId=tcp-real-model-call，coverage=attempts，一条 cancelled/estimated attempt，usage=8/1/9，costSource=built_in_estimate，knownCostUsd=.0000055 |
| 同调用 durable 状态 | receiptCount=0/pendingCount=1，pending.logicalCallId=tcp-real-model-call、responseComplete=false；fetch/stage/append=1/1/0 |

首版真实模式正常 exit=0；补入 pending.logicalCallId 与 settlement.invocationId 相等断言后再次 exit=0，没有失败轮次。最终 attemptId=`f1661ea3-caaf-4719-a515-489947d8cf32`，pending requestLogId=`780ff2b4-d36b-47e9-9a5a-094fa4cb361e`。原默认 TCP serialization 模式同次回归 exit=0，仍为两条 server writes flushed/pendingCalls=2、第一 handler 等待时只 dispatch 第一条，第二 handler 在 firstCleaned=true 后进入。

首次 close 的本地 iterator 等待与 wire settlement 可用有真实模型正向证据；durable terminal 缺失由同 logicalCallId 明确关联，沿用已有 consumer-return issue。fixture 最终 `result=success` 仅表明脚本完成其断言，不是 AgentLoop 的真实成功对话或 cancelled 主 turn 语义；该执行 fixture 不保存助手消息、不会经过完整 Gateway permission/turn lifecycle。estimated usage/cost 不是 provider 实付账单。

该模式不验证重复 close、真实 SDK 自然慢清理、远端计算停止、stdio、signal abort、网络断连/重连、process replacement 或跨进程重启后 settlement 查询。source 并发重复 close 反例与默认 TCP 串行控制仍各自有效，不能合并成默认 wire 重复 close 提前完成。ACP/部署本轮未复跑，无新增接受证据。

24 项 C 问题全部 open，整体 active、未验收、未通过。只更新审计 probe 与文档，没有生产代码/测试/构建/部署或 commit/push 改动。自有 TCP 子进程、SSH tunnel 与临时 storage root 均经 finally 回收，运行已退出。

验证：修改 probe 的 node --check exit=0；五个变更文件显式行尾空白检查通过，34 个 probe 的 README 链接及相对目标存在，issue 标题计数仍24。默认模式和真实 provider 模式均正常结束，无待轮询会话。

## 2026-10-18 真实 TCP/Qwen close 错误的 wire 与端口可见性

上一 goal turn 属 progress：真实 TCP/Qwen 首次 close 等待与同 logicalCallId 缺少 durable terminal 已联验。本轮验证既有 close 吞错问题的真实传输边界，HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`。重读 `hostModelInvokerPort.ts:197-207`：close request 设置 recordFailure=false，返回后无 assertModelResponse，异常 catch 返回 undefined。

扩展 C-only 既有 probe 的 `--cleanup-error`（要求同时指定 --real-provider）。保留真实 Qwen、TCP 子进程、默认 host protocol/dispatcher/Router/sink；受控 gate 释放后先 return/next 排空实际 Router iterator，再由 probe delegate finally 抛出带 code 的 Error。不是 provider 响应伪造，不是真实网络或 SDK 故障。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --cleanup-error
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider
```

首版错误模式正常 exit=0，输出已包含原始 wire ok:false/顶层 code，但 probe 初始错误地在 callModule 包装内断言 response.error.code；该断言会被生产 host port 的 catch 吞掉，故不作为独立通过证据。修正为包装仅保存 response，子进程在 iterator.return 后断言原始顶层 code，父进程也独立断言。修正版错误模式与成功清理对照均正常 exit=0。没有将首版 exit=0 当作断言有效的证明。

| 观察点 | 修正版错误模式 | 成功清理对照 |
| --- | --- | --- |
| gate 未释放 | childCloseResolved=false，firstCleaned=false，fetch/stage/append=1/1/0 | 相同 |
| 实际 iterator drain 后原始 close response | ok=false，code=C_AUDIT_CLEANUP_FAILURE，error.message=controlled post-drain cleanup failure | ok=true，payload.closed=true |
| 生产 host model port return | resolved，无错误传播 | resolved |
| 后续 wire settlement | one cancelled attempt，usageSource=estimated，8/1/9，costSource=built_in_estimate，knownCostUsd=.0000055 | 相同状态/估算值 |
| durable terminal | receipt=0/pending=1，pending.responseComplete=false，logicalCallId=tcp-real-model-call | 相同 |

修正版错误模式 attemptId=`eba251f9-a835-4f49-86aa-0d65658d6633`，pending requestLogId=`46381ce1-f21b-4de2-90ad-f8319cfb1b50`；原始 response requestId=`model-close-stream-y09wczgaeab`。成功对照 attemptId=`c793bf47-f3f7-4a4c-ae11-429d676783a1`，pending requestLogId=`0a8ec40a-64fb-4d48-bf71-8c32cf4661fe`。两边均仅一次真实 Qwen fetch，无 retry。

结论：默认 transport/dispatcher 已把清理错误传到子进程，错误在 host model port 的 close 返回边界丢失。原始 wire error 可被观测不等于端口 consumer 获得失败；随后 cancelled settlement 不携带该 cleanup error。注入发生在实际 iterator 排空后，因此本证据不证明资源尚活动、远端停止、任意断连/SDK 失败或已 accepted operation 应自动归为 result_unknown；不把 probe fixture 的最终 success 当作真实 Loop/Gateway 对话成功。receipt 缺失仍沿用 early-close，不新增 issue。

24 项 C 问题全部 open，整体 active、未验收、未通过。ACP/部署门禁本轮未复跑。只更新 C 目录 probe、README、coverage、issues、evidence；没有生产代码/测试/构建/部署或 commit/push 改动，自有进程/tunnel/temp 均已回收。

验证：修改 probe 的 node --check exit=0；五个变更文件显式行尾空白检查通过，34 个 probe 的 README 链接及相对目标存在，issue 标题仍24项。修正版错误模式和成功清理对照均已正常退出，无待轮询会话。

## 2026-10-18 真实 stdio/Qwen close 成功与受控失败对照

上一 goal turn 属 progress：真实 TCP close 的原始错误响应到达子进程，但生产 model port return 吞错，证据已独立校验。本轮把同一边界扩大到生产 stdio connection factory；HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，不增加生产代码或测试改动。

扩展 C-only `tcp-module-close-serialization-probe.mjs` 的 `--stdio`（要求 --real-provider）。生产 `createStdioAgentLoopSidecarConnectionFactory` 负责启动 source-TS probe 子进程、stdin/stdout 协议与退出回收；子进程使用生产 server.serve、host model port，父进程仍是默认 protocol/dispatcher/composition/Router/ModelRuntime/JsonlInvocationLogSink。probe 只读观察 stdio connection 的实际 child handle，用于 stderr 事件与退出状态；不替换该工厂的 spawn、send、receive 或 close。stderr 中 `C_CLOSE_AUDIT ` 前缀后为结构化 JSON，stdout 保持 Module Protocol，不向协议注入诊断。TCP 模式仍走 IPC，无第二次 stdio 子进程启动。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --stdio --cleanup-error
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --stdio
```

两个模式均首次正常 exit=0，无失败轮次；子进程 exit code=0/signal=null 已断言。retry 关闭，两次各一个真实 Qwen fetch。gate 在首 text delta 后 iterator.return 的 delegate finally 中，释放后先排空实际 Router iterator，失败模式才抛出 C_AUDIT_CLEANUP_FAILURE。

| 观察点 | stdio 受控失败 | stdio 成功清理 |
| --- | --- | --- |
| gate 未释放 | firstCleaned=false、childCloseResolved=false，fetch/stage/append=1/1/0 | 相同 |
| 原始 wire close response | ok=false、code=C_AUDIT_CLEANUP_FAILURE、error.message=controlled post-drain cleanup failure | ok=true、payload.closed=true |
| gate 释放后的端口 return | resolved | resolved |
| wire settlement | invocationId=tcp-real-model-call，一条 cancelled/estimated attempt，usage=8/1/9、cost .0000055/built_in_estimate | 相同语义与估算值 |
| durable terminal | receipt=0/pending=1、responseComplete=false，同 logicalCallId | 相同 |

失败模式 attemptId=`6f699dc5-2715-48c6-a802-be856398bf00`，pending requestLogId=`36854f5d-3f3e-4e29-8185-a68f63a3424a`，close requestId=`model-close-stream-9ds5i9xmol5`。成功模式 attemptId=`3e4f30fb-35ec-4edf-ac5d-9f945747c05f`，pending requestLogId=`fe74a903-b258-4860-aad8-88aa76394eb2`。沿用同一固定 logicalCallId 字符串用于跨模式对照，每轮 storage root 独立；该字符串名称含 tcp 不代表 stdio 仍走 socket。

同次 TCP 默认 serialization 模式回归 exit=0：两条 module-call 服务端写入链完成、pending=2；首次 handler gate 未释放时 host 仅处理第一条，释放后第二 handler 才以 firstCleanedAtEntry=true 进入。该回归确认新增 stdio 分支未改变原调度控制，无 provider 请求。

结论：首次 close 等待有真实 stdio 正向控制，但原始 close 失败仍被 model port 隐藏，durable terminal 在正常/失败清理两种 consumer-return 下均缺失。分别加强现有 close 与 early-close 问题，不新增编号。错误发生在实际 iterator 排空后，不能证明资源未释放、远端推理停止、真实 SDK 自发错误、断连/重连/重启或完整 Loop/Gateway 成功；probe fixture 最终 success 只证明探针编排完成。

24 项 C 问题全部 open，整体 active、未验收、未通过；ACP/部署本轮无新复跑。仅修改 C 目录 probe、README、coverage、issues、evidence，无生产代码/测试/构建/部署或 commit/push；自有 stdio/TCP 子进程、SSH tunnel 与临时 storage 已回收，全部运行已退出。

验证：修改 probe 的 node --check exit=0；五个变更文件显式行尾空白检查通过，34 个 probe 的 README 链接及相对目标存在，issue 标题仍24项。stdio 两个真实模式与 TCP 默认回归均正常结束，无待轮询会话。

## 2026-10-18 raw sink stage 门禁与真实 Qwen append 失败诊断

上一 goal turn 属 progress：真实 stdio 成功清理/受控失败补齐 wire close 边界。本轮切换至 M12.b.1/M12.c.2 存储失败门禁，HEAD 仍 `44440c9fd23eacc73d0826e662f746bd28da5aa1`。重读 `streamModel.ts:909-955,957-1008`：beginInvocation 同步 stage；finishInvocation 先置 finished，再 fire-and-forget append，reject 输出 run/turn/requestLogId/attempt 关联诊断。既有 `tests/model/streaming/invocationStageBarrier.spec.ts` 有 stub stage-before-fetch/拒绝发送断言，本轮仅阅读未重跑该测试。

扩展 C-only `real-router-settlement-durability-barrier-probe.mjs`，保留默认 append gate，新增互斥的两个文件系统错误模式。均先确认 SSH 到真实 Qwen 的 models endpoint 可达，stream/retry 配置不变；generation fetch 单独计数，不把 readiness GET 计为 provider 模型请求。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-durability-barrier-probe.mjs --stage-error
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-durability-barrier-probe.mjs --append-error
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-durability-barrier-probe.mjs
```

stage-error 把临时 storage root 创建为普通文件，raw JsonlInvocationLogSink.stage 的 mkdir 实际报 ENOTDIR。首轮错误地预期 Router port stream 必须 throw，assert.ok(failure) 导致 exit=1；该轮不作为通过或新 production failure。实际 adapter/Router 会把异常归一为 error event，修正后检查 thrown failure 或 error event，且必须包含实际 FS error，再正常 exit=0：providerReady=true，stage=1/fetch=0/append=0；failure=null，events=request_started×2,error；error.code=network_error/retryable=false，message=ENOTDIR。诊断数组空，因为未进入 append。requestLogId=`c9a85ac9-6aef-4827-b196-26aaea6453d9`。request_started 事件不是 HTTP 已发送证明；本地 stage 失败发送门禁有效。未实际发送 provider 请求，不称作成功 Qwen generation。

append-error 的 stage 正常同步持久化，然后 probe 在 receipt 路径创建目录，模拟 raw append 的真实文件系统拒绝；不替换 append 为人工 throw。一次真实 Qwen stream 完整消费，raw append 报 EISDIR；capture 只拦截匹配生产 audit persistence 前缀的 console.error，并等待实际诊断信号，不靠固定 sleep。

| 观察点 | append-error 实测 |
| --- | --- |
| 模型调用 | fetch=1、message_end，stage=1/append=1，无 retry |
| raw sink | EISDIR，receipt 路径为目录，没有 JSONL 终态 |
| 生产诊断 | 恰一次 `[PilotDeck] failed to persist model invocation audit run=run turn=turn requestLogId=a4730029-2d4f-4748-879b-1ccd5eae0eff attempt=1`，附实际 EISDIR message |
| 待写 terminal | 同 requestLogId、logicalCallId=c-router-barrier:model:1，outcome=success、responseComplete=true |
| 仍在磁盘的 pending | 同 requestLogId/logicalCallId，responseComplete=false，数量1 |
| Router settlement | 一条 completed/estimated attempt，10/6/16，built_in_estimate cost .000014；attemptId=622a9868-d270-47e2-9e19-a8e8dfb5df26 |

append-error 首次正常 exit=0，证明诊断生效且 pending 请求保留；正常 provider 结果与内存 completed 账不包含 durable append 成功承诺。该错误注入不代表真实磁盘满、权限变化、DB/对象存储故障或任意 crash instruction；没有网络/stdio/TCP/完整 Loop/Gateway。append 诊断本身符合合同的局部要求，不登记为缺陷；durable accounting/pending recovery 的整体失败结论维持，不新增 issue。

默认 append-gate 分支同次回归 exit=0：appendStarted=true，释放前 receipt 不存在但 settle 0ms 返回一条 estimated attempt/.000014；释放后 receiptCount=1。该回归确认新模式未破坏既有 durability-barrier 反例，未据默认脚本 exit=0 宣称模型门禁通过。

24 项 C 问题全部 open，整体 active、未验收、未通过。ACP/部署本轮无新复跑。仅编辑 C 目录 probe/README/coverage/evidence，issues 编号与归属不变；无生产代码/测试/构建/部署/commit/push 改动。自有 tunnel/temp 均回收，所有运行已退出。

验证：修改 probe 的 node --check exit=0；四个变更文件显式行尾空白检查通过，34 个 probe 的 README 链接与相对目标存在，issue 标题计数24。保留首轮 stage fixture 的 exit=1 与修正版正常复现的区别，无待轮询会话。

## 2026-10-18 发送前 stage 拒绝与非零 estimated attempt 账

本次沿用真实 raw sink ENOTDIR 门禁，在 `--stage-error` 分支追加 settlement/repeated settlement 及 source/费用断言。未更改生产实现，未重跑未变化的 append-error/default 分支。checkout HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，保留既有 dirty 内容。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-durability-barrier-probe.mjs --stage-error
```

最终断言版 exit=0（session 67931 已收取退出结果）：providerReady=true，providerFetchCalls=0，stage=1/append=0。readiness GET 不计入模型 fetch；本次没有发送 Qwen generation。Router 不 throw（failure=null），事件为 request_started、request_started、error；error 为 network_error/retryable=false，message 含真实 ENOTDIR。request_started 本身不代表 HTTP 已发送，发送门禁仍有效。

| settlement 观察点 | 实际输出 |
| --- | --- |
| invocationId / coverage | c-router-barrier:model:1 / attempts |
| attemptId | 85f7133e-ef6a-4426-a2ce-73cecc208f3d |
| provider / model / status | audit / Qwen3.5-27B / failed |
| usage / usageSource | inputTokens=10，outputTokens=0，totalTokens=10 / estimated |
| costUsd / costSource / knownCostUsd | .000005 / built_in_estimate / .000005 |
| 重复查询 | repeatedSettlementEqual=true，查询后 providerFetchCalls 仍为0 |
| stage requestLogId | 62616d9e-ee4c-448b-ac7e-fc69815efd90 |
| append / 诊断 | append=0，diagnostics=[]；未进入 append 诊断路径 |

追加断言前的观察版同样 exit=0：fetch=0、usage 10/0/10、cost .000005，attemptId=f7443775-35c0-47ca-8369-4a3339e80701，requestLogId=ab82db8d-4211-47ce-a963-0686e8185492。该轮与最终断言版是两次独立执行，不混用身份。

源码两端：`src/router/RouterRuntime.ts:744-800` 在 streamAttempt 前创建 attemptId，finally 缺 usage 时按请求估算 token、priceUsage，并无发送事实判断地调用 onAttemptAccounting；`src/agent/modules/llm/routerModelInvokerAdapter.ts:28-32,71-79` 收集回调后交 invocationAccounting；`src/model/protocol/accounting.ts:3-21` 将该结构描述为模型执行事实，status 只有 completed/failed/cancelled，usageSource 保留 estimated，但没有 transmission/failure-stage，knownCostUsd 直接累加 costUsd。

据此新增独立 P2“发送前 stage 拒绝仍计为非零 provider attempt 估算费用”：已知未发送的本地拒绝也进入非零 attempt 费用合计，调用账自身无法区分发送前和发送后失败。这与 retry 少记真实发送 attempt 是两个边界。estimated/built_in_estimate 已明确标记，不能将该值称为 provider 实付、已实际扣款或 provider 上报 usage；也不要求所有失败 attempt 归零。本轮仅验证此 stage 拒绝，不将请求构建/配置拒绝或 pre-abort 视为已运行。未执行实际 afterModel/afterInvocation hook、turn/session 聚合、Gateway/ACP、跨进程恢复或部署；stats 在 probe 中禁用，不声明 stats 已更新。

当前 25 项 C 问题全部 open，整体 active、未验收、未通过。只更新 C 目录中的 probe 和 README/coverage/issues/evidence；无生产代码、测试、构建、部署、commit 或 push 改动。probe 自有 tunnel/temp 由 finally 回收，运行已退出。

聚焦校验：变更 probe 的 `node --check` exit=0；5 个变更文件显式行尾空白检查通过；34 个 `.mjs` 均有 README 链接，39 个相对链接目标存在；P-heading 问题计数25，与 README/coverage 当前计数一致。历史24项 checkpoint 保留，并在 README 顶部明确其历史属性。没有待轮询会话，目标保持 active。

## 2026-10-18 pre-abort native callback 与 compatibility settlement 对照

上一 goal turn 新增 stage 拒绝 P2 并改变权威问题记录，归类为 progress。本轮继续其关闭条件中的发送前取消路径，在同一 probe 增加互斥 `--pre-abort` 模式。源码 HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`；只写 C 目录，保留既有 dirty 源码/测试。执行沿用 execution-discipline；未使用子代理。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-durability-barrier-probe.mjs --pre-abort
```

真实生产 Router/ModelRuntime/adapter/compat wrapper，配置 jinan40 可达 Qwen3.5-27B。prepare 完成后、stream 开始消费前，probe 调用真实 AbortController.abort；execute observer 只记录并转发 onAttemptAccounting，其余发送、取消检查、估算均由生产实现执行，不注入 fake provider response。readiness GET 成功不代表 generation：本次没有实际发送模型请求，不称为 Qwen generation 或远端计算取消验收。

首次执行即 exit=0（session 24790 已收取）：

| 观察点 | 实际输出 |
| --- | --- |
| providerReady / abortBeforeStream | true / true |
| providerFetchCalls / stage / append | 0 / 0 / 0 |
| nativeAttempts | []，Router onAttemptAccounting 回调为0 |
| failure / eventTypes | null / []，没有模型事件或异常 |
| invocationId / coverage | c-router-barrier:model:1 / single_attempt_estimate |
| attemptId / status | c-router-barrier:model:1:single / cancelled |
| usage / usageSource | 28/0/28 / estimated |
| costUsd / costSource / knownCostUsd | .000014 / compatibility_estimate / .000014 |
| repeatedSettlementEqual / storageRootExists | true / false |
| diagnostics | [] |

源码归因：`src/router/RouterRuntime.ts:684-687` 在 attempt 创建前检测已取消并 return；`src/agent/modules/llm/routerModelInvokerAdapter.ts:28-32,71-79` 的 records 为空，因此 native settle 返回 undefined；`src/agent/modules/llm/accountingModelInvokerPort.ts:49-66` 在 native 缺失时按 JSON.stringify(messages) 估算 input、生成 `${id}:single`，根据 abortSignal 标记 cancelled，经 estimate 后写 compatibility_estimate；`:68-80` 保存并拷贝 settlement。`src/model/protocol/accounting.ts:20-21` 将 costUsd 加入 knownCostUsd。probe 未替换上述判断或计算。

这补强现有 P2“发送前拒绝或取消仍计为非零 provider attempt 估算费用”，问题数保持25，不另建重复问题。stage-error 的账来自 Router native finally，pre-abort 的账来自兼容 fallback，coverage/source 不同，不能混称同一路径。estimated、single_attempt_estimate、compatibility_estimate 均存在，不表示 provider 上报 usage、实际收费或扣款；但 native 明确无 attempt 的本地取消仍进入非零 usage/cost 合计。无真实 afterModel/afterInvocation hook、turn/session 聚合、Gateway/ACP、跨进程恢复或部署证据，不外推这些边界。请求构建/配置拒绝仍未实测。

目标保持 active、未验收、未通过；25项全部 open。仅修改本目录 probe/README/coverage/issues/evidence，无生产/测试/构建/部署/commit/push 改动。脚本 finally 已回收自有 tunnel/temp，没有待轮询会话。

聚焦检查通过：probe `node --check` exit=0；5个变更文件无行尾空白；34个 probe 均有 README 链接，39个相对链接目标存在；issues 的 P-heading 计数25；四份文档均记录 `--pre-abort`。未重复未变化的 ACP/部署或其他 provider 模式。

## 2026-10-18 Loop 发送前取消的 settlement / hook / turn 边界

上一 turn 的 pre-abort 实测与权威文档更新为 progress。本轮新增同 probe 的 `--loop-pre-abort`，在真实 AgentLoop、createSidecarAgentTurnCapabilities、Router adapter 和 ModelRuntime 中核对下游传播。HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`；只写 C 目录，保留既有 dirty 源码/测试。没有新增 issue。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-durability-barrier-probe.mjs --loop-pre-abort
```

注入边界：probe 的 model.stream wrapper 在入口同步 abort，然后原样调用生产 portAdapter.stream；该点位于 Loop beforeModel 取消检查之后、Router iterator 消费之前。Router/native callback observer 只转发，settle observer 只拷贝生产账。真实上下文准备采用无变换 fixture、工具列表为空，两个审计 plugin hooks 只计数；生产 host.lifecycle 收到的 event 名另行记录。能力装配会再包装 withInvocationAccounting，native settlement 已存在，未据此另造第二账。readiness Qwen endpoint 可达，本轮 fetch=0，不是实际 generation/远端取消验收。

首次观察版 exit=0（session83335）；随后去掉未被 Loop 使用的预先 prepare，并追加单 settlement、skipped/cancelled、空 usage、唯一 terminal 断言，最终版也 exit=0（session13480，已收取）：

| 观察点 | 最终断言版实际输出 |
| --- | --- |
| streamEntries / providerFetchCalls / nativeAttempts | 1 / 0 / [] |
| stage / append | 0 / 0 |
| 内部 settlement 查询 | 恰1次；invocationId=c-router-barrier-session:turn:model:1 |
| coverage / attemptId / status | single_attempt_estimate / c-router-barrier-session:turn:model:1:single / cancelled |
| usage / source / cost | 28/0/28 / estimated，compatibility_estimate / costUsd=knownCostUsd=.000014 |
| audit plugin hooks | afterModel=0、afterInvocation=0 |
| afterModel unit | c-pre-abort-observer.afterModel；type=skipped、reason=cancelled；unit invocationId=df0cac1e-250e-46ca-95a6-f30ff1faeb5c |
| host lifecycle events | BeforeRequestPreparation、InstructionsLoaded、PreModelRequest；无 PostModelInvocation |
| public event types | model_request_started、agent_status、turn_completed；terminal恰1次 |
| turn result | type=aborted、stopReason=aborted_streaming、turns=1、usage={} |

首次观察版 afterModel unit invocationId=e6e0ddd0-832c-4483-bbed-c9567003c6be，核心结果相同。两次 run 身份不混用；没有失败开发轮。model_request_started 为 Loop 事件，不能证明 provider 已发送。

源码交叉证据：`src/agent/loop/AgentLoop.ts:263-290` 在 beforeModel 后检查 abort，再消费 stream、查询 settlement、dispatch afterModel，接着再次检查 abort；因此本场景不会到 afterInvocation 或其后的 usage merge。`src/agent/loop/plugins/LoopPluginRuntime.ts:107-117` 将已取消的单位记为 skipped/cancelled；`src/agent/loop/plugins/builtin/hostAdapters.ts:35` 的 PostModelInvocation 只挂在 afterInvocation。`src/agent/loop/completeAbortedResponse.ts:29-39` 仅安全文本存在时提交并合并 assembled.usage，本场景无文本；`src/agent/loop/RunFinalization.ts:58-69` 从当前状态生成 aborted result。不是“账已进入 turn fee”反例。

同一 P2 保留，影响范围收紧为：已知未发送仍产生非零端口估算账，此取消时点下的 Loop 会查询该账，但没有把它送入 PostModelInvocation 或 turn usage。不得外推 stage-error 的 hook 行为、完整 Session/session projection、Gateway、stdio/TCP、ACP、持久账或部署；生产代码未修复，25项全部 open，目标 active、未验收、未通过。运行自有 tunnel/temp 已回收，无待轮询会话。

聚焦校验通过：变更 probe 的 node --check exit=0，5个变更文件无行尾空白且均登记 --loop-pre-abort；34个 probe 的 README 链接和39个相对目标有效，问题标题计数25。无生产代码/测试/构建/部署/commit/push 改动，未重复未变化的外部门禁检查。

## 2026-10-18 Loop stage 拒绝的 hook accounting 传播

上一 turn 补齐 Loop 取消传播范围，为 progress。本轮沿用同一 P2，补其尚未运行的非取消 stage-error→hook 边界。新增互斥 `--loop-stage-error`，复用生产 AgentLoop/createSidecarAgentTurnCapabilities/Router/ModelRuntime/host.lifecycle；临时 storage root 为普通文件，由 raw sink.stage 实际触发 ENOTDIR，无 fake provider response、无取消注入。native callback、settle、plugin 与 lifecycle observer 只拷贝/转发真实值。HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，只写 C 目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-durability-barrier-probe.mjs --loop-stage-error
```

首次执行 exit=0（session10682 已收取）：

| 观察点 | 实际输出 |
| --- | --- |
| providerReady / streamEntries | true / 1；readiness GET 非模型请求 |
| providerFetchCalls / stage / append | 0 / 1 / 0 |
| native callback / 内部 settlement | 各1次，invocationId=c-router-barrier-session:turn:model:1 |
| attempt / requestLogId | 2d4383f4-1c30-4c16-a5dd-3adf44706e83 / 7b302efe-9c18-4852-a130-4386112e6e62 |
| accounting | coverage=attempts，status=failed，usage=10/0/10，usageSource=estimated，costSource=built_in_estimate，costUsd=knownCostUsd=.000005 |
| plugin hooks | afterModel、afterInvocation 各1次；两份 accounting 均 deepEqual 内部 settlement |
| host lifecycle | BeforeRequestPreparation、InstructionsLoaded、PreModelRequest、PostModelInvocation、StopFailure；PostModelInvocation accounting 恰1份且 deepEqual 同账 |
| afterModel unit | started→completed/proceed，unit invocationId=3c3f08b2-2655-4882-9adf-da4eec0d1386 |
| terminal | 恰1个 turn_completed；type=error、stopReason=model_error、usage={}、turns=1 |
| failure | agent_model_error，details=network_error/retryable=false，message含实际 ENOTDIR |

实际事件序列为 model_request_started、model_event×3、assistant_message、stop_failure、agent_status、turn_failed、turn_completed；最终 assistant content=[]。这些事件不证明 provider HTTP 发送，fetch 仍为0。本轮没有实际 Qwen generation，不称真实 provider 用量或收费。

与源码一致：`AgentLoop.ts:267-290` 查询 settlement 后分别传给 afterModel/afterInvocation，而 turn.state.usage 仍取 assembled.usage；`hostAdapters.ts:35` 将 accounting 送入 PostModelInvocation payload。没有取消信号，因此不命中上一轮跳过 hook 的控制。由此实测证明：已知未发送的非零 estimated attempt 账确实可到达生产 lifecycle payload；它不是仅在直接端口查询中可见。turn usage={} 不代表 lifecycle accounting 不存在，也不证明 session 已累计该费用。

同一 P2 继续 open，问题数保持25。此前对“stage-error hook 尚未验证”的限制在本轮已补齐；Session/Gateway、stdio/TCP wire、durable accounting/重启、实际费用扣账、ACP/部署仍无本轮新证据。无生产代码/测试/构建/部署/commit/push 改动；自有 tunnel/temp 已回收，目标 active、未验收、未通过。

共享 Loop 分支修改后聚焦回归 `--loop-pre-abort` exit=0（session89681 已收取）：native/fetch/stage/append=0，单次 compat settlement 28/0/28/.000014，hookAccounting/lifecycleAccounting=[]，afterModel skipped/cancelled（unit invocationId=2a5cdd28-4681-4370-ba17-a5518cc68c2f），aborted/usage={}。确认新增 stage 模式没有改变取消对照。

校验：probe node --check exit=0；5个变更文件无行尾空白、均有 --loop-stage-error 记录；34个 probe 均在 README 链接，39个相对链接目标存在；P-heading计数25。无待轮询会话，未重复未变化的 ACP/部署门禁。

## 2026-10-18 真实 HookRuntime 的受控费用策略对照

上一 turn 已补 stage-error→lifecycle accounting，属于 progress。本轮查阅其生产消费边：`src/lifecycle/runtime/LifecycleRuntime.ts:40-61` 创建 hook input 并调用 HookRuntime.run 后返回 effects；`src/extension/hooks/protocol/input.ts:17-28` 保留 payload/accounting；`src/extension/hooks/execution/HookRuntime.ts:126-227` 执行匹配 hooks、转换结果和 effects；`CallbackHookExecutor.ts:77-125` 调用注册 handler 并解析 JSON output。上述已读路径不保存费用账，不能将 volatile hook input 当 durable settlement。src 下对 PostModelInvocation/knownCostUsd/payload.accounting 的引用搜索仅作定位，不据此声称所有外部扩展均不扣费。

probe 增加 `--hook-cost-limit`（仅用于 --loop-stage-error）和可选 `--hook-cost-limit-usd=`，使用真实 LifecycleRuntime/HookRuntime/CallbackHookExecutor，注册审计 callback：当 hookInput.accounting.knownCostUsd 大于阈值，返回 continue=false/stopReason=C_AUDIT_ESTIMATED_COST_LIMIT。该策略为明确受控 fixture，不是产品默认成本策略。仍由真实 sink ENOTDIR 在 fetch 前拒绝，未替换费用计算，无实际 provider generation。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-durability-barrier-probe.mjs --loop-stage-error --hook-cost-limit
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-durability-barrier-probe.mjs --loop-stage-error --hook-cost-limit --hook-cost-limit-usd=0.00001
```

首轮 session65660 exit=1：旧断言预期审计 afterInvocation observer 也执行，实际 host.lifecycle 先 block，hookCalls 只有 afterModel；这是 probe 对执行顺序的错误预期，不新增 production 缺陷。修正按是否 block 区分后，低阈值 session40696 exit=0。随后增加参数化高阈值，session7623 exit=0：

| 观察点 | 低阈值 .000001 | 高阈值 .00001 |
| --- | --- | --- |
| providerReady / fetch / stage / append | true / 0 / 1 / 0 | true / 0 / 1 / 0 |
| native callback / settle / 真实 hook callback | 各1次 | 各1次 |
| accounting | failed、attempts、estimated 10/0/10、built_in_estimate .000005 | 同语义值 |
| callback input | PostModelInvocation，accounting deepEqual 内部 settlement | 同样 deepEqual |
| audit plugin | afterModel；afterInvocation 被前置 block 跳过 | afterModel、afterInvocation |
| host lifecycle 尾部 | PostModelInvocation，无 StopFailure | PostModelInvocation、StopFailure |
| turn result | error/tool_error，agent_unsupported_feature/C_AUDIT_ESTIMATED_COST_LIMIT | error/model_error，agent_model_error/ENOTDIR |
| usage / terminal | {} / 恰1个 turn_completed | {} / 恰1个 turn_completed |
| attemptId | e221434d-b8cc-45fd-9e82-1f6a125bbca1 | 12d7c1c8-9e62-4273-9be7-0810899ce74d |
| stage requestLogId | 66f89d0b-18e7-4837-a872-1aa6c957519b | 069e8031-65be-4044-94b7-383baba1b10d |

结论：同一 P2 已有真实 hook executor 层的调用方策略影响证据，已知未发送的非零估算账可触发策略阻断并覆盖最终失败原因。限额按估算值判断是受控 callback 的选择，不将其单独记为 HookRuntime 缺陷；不推断默认产品策略、持久扣费、provider 实付、session累计或部署行为。仍25项全部 open、目标 active、未验收、未通过。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；仅改 C目录，生产/测试/构建/部署/commit/push 均未改。各进程已退出，自有 tunnel/temp/HookRuntime 由 finally 回收。

阈值参数化后的最终低阈值回归 session18712 也 exit=0：costLimitUsd=.000001、fetch=0/stage=1/append=0，callback input 同账 .000005，最终仍 C_AUDIT_ESTIMATED_COST_LIMIT/usage={}；attemptId=c37ff880-9051-4f82-982c-2b5d66a139ac，requestLogId=e29af703-3076-4178-8595-8ac8c70621f1。该次用于验证最新条件分支，不与前两次身份混用。

聚焦校验通过：probe node --check exit=0；5个变更文件无行尾空白、均记载 --hook-cost-limit；34个 probe 的 README 链接、39个相对目标有效；问题标题计数25。无待轮询会话，ACP/部署限制未复跑，继续保留。

## 2026-10-18 settlement 的 invocation 身份对照

上一 turn 真实 HookRuntime 策略续证为 progress。本轮转向 M13.b.2/X12，增加 `real-router-settlement-receipt-probe.mjs --settlement-identity`，使用真实 Qwen3.5-27B、生产 Router/adapter/accounting wrapper、生产 host model port 与默认 dispatcher 的 source bridge。不是 stdio/TCP 网络传输；bridge 记录实际请求 context.invocationId，不修改响应账。HEAD仍为44440c9fd23eacc73d0826e662f746bd28da5aa1，只写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --settlement-identity
```

首次观察版 session50320 exit=0：一次真实 Qwen 完整输出，随后首调用账与改 invocationId 的查询结果 deepEqual，attemptId=f53ec904-d43d-4332-be46-602a5ebdbdb9。其后增加同ID重复查询正向控制、moduleCalls记录invocationId及本模式 router.shutdown，最终版 session9210 exit=0：

| 观察点 | 最终版输出 |
| --- | --- |
| preparationId | prepared-0rn1qfyls75-1 |
| 首次/重复 settle 请求 invocationId | c-router-settlement:model:1 / 同ID |
| 第三次 settle 请求 invocationId | c-router-settlement:model:1:different-call |
| 三次返回账 | 同一首调用账，第三次 invocationId仍c-router-settlement:model:1 |
| 控制/反例 | sameInvocationRepeatedEqual=true；foreignSettlementAccepted=true |
| native settlement queries | 1；后两次均命中 dispatcher cache |
| providerFetchCalls / stage / append | 1 / 1 / 1，无重发 |
| attemptId / status | b2a6a237-132d-4dd1-a5e4-adb93c6a1870 / completed |
| usage / cost | estimated 10/6/16，built_in_estimate knownCostUsd=.000014000000000000001 |

源码两端：`src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts:88-98` 先从请求context取invocationId，但settled按preparationId读取prior后直接返回，不比对其invocationId；`src/agent/modules/llm/hostModelInvokerPort.ts:147-163` 将context发出，但仅校验返回invocationId为string、attempts为array、knownCostUsd非负有限，未比对当前请求ID。因此被消费端正常接受，未再次查询native账或发送模型。

该行为登记为待裁定的身份校验边界，问题标题仍25项全部open，不据受控错误身份查询声称正常Loop已经串账。既有直接adapter不同invocationId的两次实际执行隔离控制不覆盖此source dispatcher缓存行为。需明确preparation与invocation绑定合同、匹配查询幂等及不匹配拒绝/显式归属规则；未运行两个实际logical calls、hook消费、stdio/TCP、跨turn/tenant、跨重启或部署。账为estimated，不是provider实付；本轮不读取/断言durable receipt计账字段。目标保持active、未验收、未通过。

脚本本模式dispatcher/router已shutdown，SSH/temp已回收，所有运行已退出。无生产代码/测试/构建/部署/commit/push改动，未重复未变化的ACP/部署门禁。

聚焦验证通过：变更probe的node --check exit=0；5个变更文件无行尾空白并均有--settlement-identity记录；34个probe的README链接、39个相对目标存在；P-heading问题计数25。没有待轮询会话，goal维持active。

## 2026-10-18 TCP/stdio settlement invocation 身份续证

上一 turn source bridge 身份实测为 progress。本轮在现有 tcp-module-close-serialization-probe.mjs 增加 --settlement-identity，要求 --real-provider 且与 --cleanup-error 互斥。子进程 fixture execution 使用生产 host model port，完整消费真实 Qwen 流后查询原 invocation、重复查询、不同 invocation。此模式不使用 close/gate，父进程仍经生产 protocol/default dispatcher/Router/sink；settle observer只计数转发。只写C目录，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --settlement-identity
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --settlement-identity --stdio
```

两种模式首次执行均exit=0，TCP session44951、stdio session17107已收取，子进程均正常exit0：

| 观察点 | TCP | stdio |
| --- | --- | --- |
| provider fetch / stage / append | 1/1/1 | 1/1/1 |
| nativeSettlementQueries | 1 | 1 |
| prepare suffix | prepared-an7msw56ygt-1 | prepared-55cucy0bt8-1 |
| 三次 module-call messageId suffix | v5x9u6ps6fq、ddvhb5pjecl、7i2zqchu2us | 6p1kqit5a7d、psbvoqs85i、s2qj3i9yt |
| attemptId | 6d7449bc-4d5e-447d-80f6-bc308343e527 | ae4bfd28-795f-4522-9c9b-6a2d5f8651ec |
| returned accounting | completed/attempts，estimated 8/4/12、built_in_estimate .000009999999999999999 | 同语义值 |

三次请求invocationId为tcp-real-model-call、tcp-real-model-call、tcp-real-model-call:different-call；返回均为tcp-real-model-call，sameInvocationRepeatedEqual/foreignSettlementAccepted均true。messageId恰3个distinct，不是同messageId重放；requestId按生产host固定为model-settle-加同preparationId，因此三次相同。父进程捕获实际wire请求invocationId，子进程断言实际返回值；native仅查询一次符合dispatcher按preparation缓存。fixtureResult=success只表示脚本执行完，不代表完整Loop/Gateway验收。

此前source bridge“非stdio/TCP”的限制由此补齐，但同preparation换invocation的合同合法性仍待裁定，两个实际logical calls、hook消费者、跨turn/tenant、重启账与durable accounting未验证。本轮只统计append调用，不检查JSONL终态或费用字段，不能把append=1当durable settlement。估算成本非provider实付，无重复发送/扣费证据。保持25项全部open，目标active、未验收、未通过；无生产/测试/构建/部署/commit/push修改。自有child/connection/Router/SSH/temp已回收，无待轮询会话。

聚焦校验通过：probe node --check exit=0；5个变更文件无行尾空白，均登记--settlement-identity；34个probe均有README链接，39个相对目标存在；P-heading计数25。M13.b.2当前矩阵已纳入source/TCP/stdio身份边界；未重复未变化的ACP/部署门禁。

## 2026-10-18 TCP/stdio 顶层过期 execute 门禁

上一turn增加真实TCP/stdio身份证据，为progress。本轮核对现有deadline问题的外围约束，新增互斥--expired-execute-deadline模式（要求--real-provider，不允许cleanup-error/settlement-identity）。父进程run input的identity.operationDeadline固定2000-01-01T00:00:00.000Z；实际生产client/server传输，Router/真实provider配置保持可用。child若进入fixture execution会先上报标记；本轮断言其未进入。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，只写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --expired-execute-deadline
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --expired-execute-deadline --stdio
```

TCP首次session49179、stdio首次session78679均exit=0，child正常退出；providerReady=true，但没有生成模型请求。两种传输均：fixtureExecutionEntered=false，receivedCalls=[]，providerFetchCalls/nativeSettlementQueries=0，stage/append=0/0；host result为error、stopReason=aborted_streaming、turns=0、usage={}，error.code=agent_execution_rejected、details.sidecarCode=DEADLINE_EXCEEDED。TCP终态时点2026-10-18T00:58:47.777Z，stdio为00:59:04.744Z，均startedAt=completedAt。

源码：`agentLoopSidecarClient.ts:759-774` 将input deadline放入execute；`agentLoopSidecarServer.ts:225-239` 取operation/attempt最早期限并在过期时expire operation，返回final failed/DEADLINE_EXCEEDED后直接return，尚未创建execution controller/stream；`agentLoopSidecarClient.ts:1388-1420` 将拒绝映射成host error terminal，stopReason=aborted_streaming。该阶段阻止fixture/model port/Router执行，故不是“模型端口正确落实deadline”的证明。

据此收紧现有P2“模型端口收到operationDeadline后未传递或执行期限”的影响描述：独立端口反例仍在，但生产sidecar顶层已过期期限门禁在TCP/stdio局部有效，不能声称正常sidecar完全没有deadline保护。本轮没有在运行中到期、retry/continuation剩余期限、跨重连/重启、真实SDK/远端计算停止或owner drain证据；provider readiness不等于真实generation，本轮也不形成账或durable receipt。保持25项全部open，目标active、未验收、未通过；ACP/部署无本轮新复跑。

仅改C目录probe/README/coverage/issues/evidence，无生产代码/测试/构建/部署/commit/push修改；自有child/connection/Router/SSH/temp已回收，无待轮询会话。

聚焦校验：probe node --check exit=0；5个变更文件无行尾空白且均登记--expired-execute-deadline；34个probe均有README链接，39个相对目标存在；P-heading计数25。既有deadline问题保持open，正向外围门禁不替代发送层剩余期限验收。

## 2026-10-18 TCP/stdio 运行中到期与模型收据

上一turn补齐过期execute门禁并收紧问题范围，为progress。本轮新增--running-deadline（要求--real-provider，与cleanup-error/settlement-identity/expired-execute-deadline互斥），execute期限为run启动后8秒，宿主输入不提供abortSignal。生产child/server/client/host port/default dispatcher/Router/sink；fixture execution消费真实Qwen。probe wrapper仅在首次text_delta返回前await gate，直到child实际deadline abort才由父进程释放。此gate是受控等待，不是伪造网络故障或证明provider仍计算。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；只写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --running-deadline
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --running-deadline --stdio
```

TCP观察版session49375 exit=0：child实际abort reason=DEADLINE_EXCEEDED；宿主signal缺失，gate释放后wrapper清理，wire保留typed unknown。追加pending读取/断言及deadline输出后，stdio session50035和TCP session85472均exit=0，child正常退出：

| 观察点 | TCP最终版 | stdio最终版 |
| --- | --- | --- |
| operationDeadline | 2026-10-18T01:02:12.107Z | 2026-10-18T01:01:57.007Z |
| gate释放前 | heldText=true、firstCleaned=false、hostSignalAtText/AfterDeadline=null | 同值 |
| child取消 | DEADLINE_EXCEEDED，Module execution deadline exceeded. | 同值 |
| gate释放后 | firstCleaned=true；fetch/stage/append=1/1/0 | 同值 |
| wire final | agent.execute.result_unknown，outcome=result_unknown、code=DEADLINE_EXCEEDED | 同值 |
| final messageId | result-unknown-8ejuq8wtqgm | result-unknown-y3fos6g9xo |
| host failure | AGENT_LOOP_RESULT_UNKNOWN，host reconciliation found no final result | 同值 |
| receipt/pending | 0/1；responseComplete=false | 同值 |
| pending requestLogId | 821c7016-c92d-42e4-aa19-fbf09683dffe | a23b7456-0fe4-4811-83c6-bf2644af91ca |

两种传输receivedCalls均prepare、stream_next×3、close_stream，无settle_invocation；pending.logicalCallId=tcp-real-model-call，与宿主context一致。这里只从最终运行返回后确认wrapper finally已结束，不推断精确清理与wire final发送先后。没有模型账查询或provider usage费用结果。gate释放前宿主signal缺失不是signal.aborted=false，不能混称已有signal未触发。

源码：`agentLoopSidecarServer.ts:248-255,312-316` 的deadline timer取消child controller，callModule绑定该signal；`:486-520` 取消只删除pending并拒绝等待，仍可发送请求，未向宿主传递独立模块取消通知；`sidecarDefaultModuleDispatcher.ts:486-503` 从宿主input重建model context，将deadline与宿主signal分别传入；Router adapter未转发deadline。child stream异常后的close_stream经生产host处理。server`:340-344,392-396,451-460` 将到期结果保留为typed result_unknown；本实测host亦抛typed unknown，是正向控制，不沿用普通Error降级反例。

沿用现有deadline与early-close终态问题，不新增P-heading。该fixture明确没有宿主外围abortSignal，不能据此声称正常Gateway/完整AgentLoop到期仍继续计算、真实SDK无取消、远端未停止或自然慢provider失败。retry/continuation剩余期限、完整宿主signal到provider联验、durable settlement与重启恢复仍未覆盖。25项全部open，目标active、未验收、未通过。自有child/connection/Router/SSH/temp已回收，无待轮询会话；无生产/测试/构建/部署/commit/push修改，ACP/部署门禁未重复复跑。

聚焦校验通过：probe node --check exit=0；5个变更文件无行尾空白、均登记--running-deadline；34个probe均有README链接，39个相对目标存在；P-heading计数25。M12.b.1矩阵纳入过期准入与运行中到期的不同边界，goal维持active。

## 2026-10-18 宿主期限 signal 与响应体取消对照

接续运行中deadline证据，新增 `--host-deadline-signal`（要求 `--running-deadline`）。父进程给runner.run.execution.abortSignal传AbortController.signal，独立宿主timer使用与execute同一绝对8秒期限；真实Qwen首text仍在wrapper gate暂停。生产TCP/stdio child、host port、default dispatcher、Router与sink，execution是fixture，不是完整AgentLoop/Gateway。仅改C目录；HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。

开发失败保留：首次TCP session44176 exit=1，原探针在host signal=true后错误断言provider fetch RequestInit.signal也应true，实际false（原348行）。这不是生产取消丢失证据：`streamModel.ts:748-790` 的sendProviderRequest在fetch返回响应头后finally解除signal转发；`:1045-1057,1086-1088` 另由body reader监听输入signal，取消及finally分别调用reader.cancel。修正为包装真实Response.body.getReader，记录read返回字节与cancel调用次数，保留真实reader行为；并分别输出host与fetch signal。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --running-deadline --host-deadline-signal
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --running-deadline --host-deadline-signal --stdio
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --running-deadline
```

修正仪表后TCP session36476 exit=0；随后按观察补上receipt/pending、typed unknown与cancel次数断言，stdio session87910及无宿主signal TCP对照session71758均exit=0，child正常退出。TCP成功运行早于该轮断言强化，输出满足同样条件；未额外重复请求。

| 观察点 | TCP host signal | stdio host signal | TCP 无host signal对照 |
| --- | --- | --- | --- |
| operationDeadline | 2026-10-18T01:06:15.155Z | 2026-10-18T01:06:43.770Z | 2026-10-18T01:06:44.207Z |
| hostSignalAtText/AfterDeadline | false/true | false/true | null/null |
| fetch signal after deadline | false | false | false |
| gate释放前wrapper cleaned | false | false | false |
| reader cancel gate前/清理后 | 1/2 | 1/2 | 0/1 |
| response bytes read前/后 | 465/465 | 688/688 | 688/688 |
| fetch/stage/append | 1/1/0 | 1/1/0 | 1/1/0 |
| receipt/pending | 0/1 | 0/1 | 0/1 |
| pending requestLogId | dadbd5de-57fe-4d63-bc4f-df17cdc1d38f | 5b983fbb-08a7-411c-823a-a855ecebb092 | f6cfa21e-26d4-456c-8e15-e4c7806ac0cf |
| wire final messageId | result-unknown-ow3qshci9sp | result-unknown-prnnuqnc3zo | result-unknown-a0sjax1nd6a |

三者均child DEADLINE_EXCEEDED，最终wrapper firstCleaned=true，wire outcome=result_unknown/code=DEADLINE_EXCEEDED，宿主抛AGENT_LOOP_RESULT_UNKNOWN；receivedCalls均prepare、stream_next×3、close_stream，无settle query。pending.logicalCallId=tcp-real-model-call、responseComplete=false。新增host模式证明显式外围signal已到本地响应体取消路径，不能把fetch signal=false当取消失败；cancel计数记录调用，不证明远端停止、socket实际关闭时刻或完整网络drain。gate释放后字节未增加不证明远端未生成更多token。

与独立signal-abort可写aborted收据的既有对照相比，本组合在yield暂停后经close/return退出仍无terminal append；沿用现有early-close审计终态缺口，未新增P-heading。宿主timer是probe显式提供，不能当作正常Gateway自动配置证据；deadline字段自身仍未因此落实。retry/continuation剩余期限、真实Google SDK、完整Loop/Gateway、durable settlement/重启恢复与ACP/部署门禁仍未补足。25项全部open，目标active、未验收、未通过。

只写C目录probe/README/issues/coverage/evidence；无生产代码、测试、构建、部署、commit或push修改。自有child/connection/Router/SSH/temp及host timer已回收，全部本轮会话终止。聚焦校验通过：probe node --check exit=0；5个文件无行尾空白且均登记--host-deadline-signal；34个probe均有README链接，39个相对目标存在；P-heading计数25。goal维持active，未关闭审核。

## 2026-10-18 期限取消 pending 的独立进程读取与恢复边界

上一轮宿主signal/body取消对照产生了新证据，为progress。本轮沿同一生产stdio→host port→dispatcher→Router→Qwen→Jsonl sink路径增加 `--pending-restart-reader`，要求host-deadline-signal。运行返回并完成wrapper清理后，另启动独立Node/tsx进程，用同一临时storage root读取文件、构造新的生产JsonlInvocationLogSink、再读取并逐内容比较；不写补偿收据、不重新发送provider请求。reader有15秒退出上限和即时退出监听。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，只写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/tcp-module-close-serialization-probe.mjs --real-provider --running-deadline --host-deadline-signal --pending-restart-reader --stdio
```

session69913 exit=0，sidecar child与独立reader均code=0/signal=null。operationDeadline=2026-10-18T01:10:11.881Z；真实provider fetch=1，stage/append=1/0，gate前host signal=true、fetch signal=false、reader cancel=1、bytesRead=688；释放后wrapper cleaned=true、cancel=2、bytesRead仍688。wire result_unknown/DEADLINE_EXCEEDED，messageId=result-unknown-2e13wfy0sa7；host AGENT_LOOP_RESULT_UNKNOWN，无settle query。receivedCalls=prepare、stream_next×3、close_stream。

独立reader输出：independentProcess/sinkConstructed/unchangedAfterConstruction=true，receiptCount=0/pendingCount=1；requestLogId=9a3ae4bd-e5a5-4777-8aa0-ab359351d95c，logicalCallId=tcp-real-model-call，requestBodyPresent=true，responseKeys=[]（检查responseBody/responseBytes/httpStatus），accountingKeys=[]（usage/cost/settle），outcome=success、responseComplete=false、startedAtEqualsCompletedAt=true。构造前后pending文件名、完整文件内容与receipt内容均deepEqual；同requestLogId与父进程最终pending匹配。

源码依据：`streamModel.ts:915-953` 的beginInvocation仅同步stage发送前请求，初始outcome=success/responseComplete=false且completedAt=startedAt；`:957-1003` 的finishInvocation才组装responseBody/responseBytes/httpStatus和终态并append。本组合未走terminal append，内存已收到的688字节未出现在pending。`invocationStorage.ts:83-87` 构造函数无恢复扫描，`:89-121` stage持久化请求，`:123-132` append成功后删除pending；`:146-147` 定位JSONL。`TraceStore.ts:184-198` providerLogs读取JSONL而非pending；本轮没有运行带完整observation的trace查询，不推断其完整性状态。

结论限于该临时存储和fixture路径：请求pending确实可由新进程读取，但它不含已收响应、取消原因或计账事实，不能独自恢复这些事实，也不能把初始success字段当成功终态。新sink构造未做恢复与既有crash-window证据一致；本轮原宿主进程未被杀死/替换，独立reader不等于完整Gateway重启或恢复验收。未证明远端计算停止、所有外部日志都无证据、provider实际费用或自动补偿策略。沿用现有early-close和pending恢复问题，不新增P-heading，25项全部open，goal active、未验收、未通过。

仅改C目录probe/README/issues/coverage/evidence，无生产代码/测试/构建/部署/commit/push修改。自有sidecar、reader、connection、Router、SSH、temp与timer均回收，本轮会话全部terminal。ACP与部署边界无新外部状态，未重复复跑。聚焦校验通过：probe node --check exit=0；5个文件无行尾空白且均登记--pending-restart-reader；34个probe均有README链接，39个相对目标存在；P-heading计数25。

## 2026-10-18 Gateway permission 两次模型调用的收据身份

上一轮取消pending跨进程读取是progress。本轮转向X12权限与M12/M13调用身份交界，扩展现有real-gateway-permission-matrix-probe.mjs，新增 `--receipt-identity` 和可选 `--case=allow|deny|timeout`（与allow-only互斥）。合法content-array工具、真实生产createLocalGateway→WebSocket server/client→RemoteGateway→默认AgentLoop装配→真实Qwen；Router配置disabled，工具为audit fixture，不把本轮称Router settlement验收。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，只写C目录。

identity模式给createLocalGateway注入生产JsonlInvocationLogSink的薄包装，只记录stage/append的ID和Promise并委托真实写入；看到permission_request后await当时已启动的append promises，再取样stage/appended/toolCalls；turn完成后再次await已启动append再读JSONL。该取样有显式等待，不能证明原始permission event送达前append已经完成，不能用它认定生产的durability barrier或默认fire-and-forget行为改变。原模式仍用既有延迟，未替换。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --allow-only
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --case=deny
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --case=timeout
```

allow session84437、deny session96841、timeout session2185均exit=0，无开发失败。本轮allow在追加permission.runId/settlementId断言和--case选择前运行，其输出符合相同条件；deny/timeout使用最终版。无多余重复allow请求。

| 观察点 | allow | deny | timeout |
| --- | --- | --- | --- |
| runId/turnId | c-real-permission-allow-1 | c-real-permission-deny-2 | c-real-permission-timeout-3 |
| sessionId | web:c-real-permission-allow-1 | web:c-real-permission-deny-2 | web:c-real-permission-timeout-3 |
| permission requestId | 48cf7032-0aec-4a1e-976d-cf706cf51c9b | 4b372406-0d4e-4b6c-a65d-65f896b3ff2b | 59c3e29d-8202-4a23-bdf7-417a06bfe63c |
| 首条requestLogId | dda8c89f-3553-4306-ac73-f0d0344ceedd | db5707eb-d46c-43f0-89c6-02f515fa17fe | a1d9bf45-a29a-43f4-a40f-8ccc9468f1aa |
| 第二requestLogId | 97e0f8db-f8ec-44b9-a0d5-696fa4ade0a1 | 365f3703-f624-4160-ae00-26122bd1ec08 | 564e5fbb-f2da-4191-b5a8-ecc5401a2bb2 |
| 第一provider requestId | 3084b12d-a540-4a46-a50f-1577504d0522 | cd921b4f-352a-4212-9946-ef90f79bed13 | af186f50-5d58-43da-8cf9-9c699a251615 |
| 第二provider requestId | 88c8fb70-42e7-4b2d-8b10-4a9168caf490 | 28dbf735-c4af-455b-8c34-8302f91e5ffe | 2d47a3a5-a2dd-4c6f-a7c7-644bc3e60d7f |
| 响应/延续同一tool-call ID | chatcmpl-tool-9259b273127aded0 | chatcmpl-tool-b86f026c5eb611b4 | chatcmpl-tool-855dc95487283631 |
| permission取样stage/appended/toolCalls | 1/1/0 | 1/1/0 | 1/1/0 |
| 最终工具执行/permission_denied | 1/0 | 0/1 | 0/1 |
| durable run revision/lastSeq | 34/33 | 65/64 | 86/85 |

每分支两收据的workspace/session/turn/run相同，requestLogId/requestId/logicalCallId均不同；logicalCallId分别为该runId加:model:1和:model:2，两者attempt都为1（不是同一logicalCall的retry）。原始第一响应按SSE data行解析出恰一个tool-call ID；原始第二请求的role=tool消息恰对应同一ID。两条均httpStatus=200/outcome=success/responseComplete=true，不仅依赖model_request_started计数。三分支均恰1次permission_request、2次model_request_started，durable run为completed、resultType=turn_completed/finishReason=completed/usage={}。全部六条收据hasUsage/hasNativeCost/hasCostUsd/hasSettlementId=false。

permission顶层keys均payload/requestId/runId/toolName/type，runId与收据一致，permissionIdIsProviderRequestId=false。身份依据是run scope加原始tool-call链，不能按同名requestId直接连接。未把顶层缺logicalCallId本身登记为缺陷，也没有断言payload内不存在其他关联。源码：`AgentLoop.ts:235-248` 创建run:model:sequence并传session/turn/run；`createGatewayPermissionHook.ts:95,117-126,149-155` 单独生成permission requestId、内部注册toolCallId并发Web UI事件；`createLocalGateway.ts:611-614` 接受注入sink；`invocationStorage.ts:44-77` schema无usage/cost/settlement；`GatewayAgentEventProjector.ts:93-94` model_request_started只投影model/provider，不是HTTP发送证明。

结论：合法allow/deny/timeout在本地真实Gateway装配中形成正确的原始请求/响应身份延续和工具副作用控制，局部正向范围比单纯事件计数更强；durable invocation仍无计账字段，run usage={}，不构成M13/X05 settlement验收。不将stream usage缺失推断为provider实报usage被丢弃，本轮没有非流式usage对照、费用hook、session projection或内存settlement查询。标准ACP、跨进程pending permission、SDK E-05及部署门禁仍未闭合；已有结论不改为通过。不新增P-heading，25项仍全部open，goal active、未验收、未通过。

仅改C目录probe/README/coverage/evidence，无生产代码/测试/构建/部署/commit/push修改。各自Gateway/server/client/本地runtime、SSH和temp已清理，所有本轮session已terminal。聚焦校验通过：probe node --check exit=0；4个文件无行尾空白且均登记--receipt-identity；34个probe均有README链接，39个相对目标存在；P-heading计数25。

## 2026-10-18 权限进程重启、原始收据与实际 POST 联验

上一轮权限三分支的收据身份链是progress。本轮扩展real-gateway-permission-restart-probe.mjs，增加可选 `--receipt-identity`：权限等待时轮询到首条真实JSONL收据落盘，保存invocations.jsonl及.pending文件完整内容；关闭第一客户端后SIGKILL原Gateway，启动同home/root替换进程。替换进程查询run/events、旧binding重连、权限列表，再提交旧requestId的allow决定，比较文件与工具marker。用本地HTTP透明转发连接原SSH→jinan40 Qwen端点，记录POST阶段/status和内存请求body，将完整解析JSON与receipt.requestBody比较；最终只输出形状和匹配标记。工具仍audit fixture、Router disabled；没有修改生产实现。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，只写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity
```

开发失败保留：session20059 exit=1，在替换进程启动前原188行断言总POST=1，实际2；该假设错误地把所有HTTP生成都当作主logicalCall。失败轮已清理，不作为权限重放或生产缺陷证明。改为捕获body并对照持久收据；不隐藏未匹配请求，也未关闭任何辅助调用问题。

修正后session52063 exit=0，首Gateway确认exit code=null/signal=SIGKILL，替换Gateway正常完成查询后由探针回收。原runId/turnId=c-real-permission-restart-run，sessionKey=web:c-real-permission-restart；runBefore running/revision=8/lastSeq=7，runAfter interrupted/revision=9/lastSeq=7。原7个durable events完整保留，最后permission_request，无turn_completed/error终态。permission requestId=3b187029-0b6e-4ab9-9e51-445b1bc4eccf，重启后事件仍是同ID。reconnect.outcome=stale_binding/requests=[]，listPermissions={requests:[]}，提交旧ID allow返回{delivered:false}，工具marker不存在。

invocation文件内容重启前后逐文件deepEqual；receiptCount=1/pendingCount=0。requestLogId=90b463f6-0425-4490-9973-972c065ef6cf，provider requestId=ccb82c3b-4cf3-4516-b530-5920a4045316，logicalCallId=c-real-permission-restart-run:model:1，httpStatus=200、outcome=success、responseComplete=true；原始响应含tool-call ID chatcmpl-tool-86f53c02d0ffbec5。accountingKeys=[]，不能由raw收据推断已持久结算。

透明转发观察恰2条POST，均first-process阶段、/v1/chat/completions、HTTP200：一条stream=false、messages=2、tools=0、matchesInvocationReceipt=false；另一条stream=true、messages=2、tools=1、matchesInvocationReceipt=true。仅后者完整body与收据匹配。未匹配请求具体用途/owner本轮未读取完整调用栈裁定，不能按形状直接称title/judge，亦不计新P问题。替换阶段截至run/event读取、stale rebind、permission list与旧decision响应均无POST；这是有界观察，不是永久无重发保证。第一收据落盘是探针轮询前置条件，不证明permission送达本身具有持久屏障。

源码：`GatewayPermissionBus.ts:47-51,97-111` 以进程内Map保存pending，consume缺bucket/entry时返回undefined；`GatewayInteractionCoordinator.ts:45-49,68-72` 创建进程内交互组件并经reconnectPort检查binding。`RunRegistry.ts:158-175` 初始化时将owner已死的accepted/running记录标interrupted并递增revision；此处未自动重建模型执行或permission pending。原始收据由JsonlInvocationLogSink落盘保留，权限run恢复由不同owner处理，二者不能互相替代。

结论：真实首attempt的request/response在受控进程替换后可读且身份稳定，是局部durability正向证据；旧权限不能续执行，run/event保留不等于permission恢复。旧decision没有触发工具或观察窗口内第二次主请求；额外未匹配HTTP请求单独保留。跨进程permission replay/reconciliation、M13 durable usage/cost/settlement、ACP和部署仍未通过。25项全部open，goal active、未验收、未通过。无生产代码/测试/构建/部署/commit/push修改，自有Gateway子进程、客户端、透明转发server、SSH和temp已清理，全部本轮session terminal。聚焦校验通过：probe node --check exit=0；4个文件无行尾空白且均登记--receipt-identity；34个probe均有README链接，39个相对目标存在；P-heading计数25。

## 2026-10-18 未匹配 POST 的原生标题 owner 与真实 usage

上一轮实际POST/跨进程收据联验是progress，并留下非流式未匹配请求线索。本轮先追源码再增加受控owner对照，没有按请求形状直接归因。`createLocalGateway.ts:284-289,759` 暴露并传递sessionTitleProviderFactory；`ProjectRuntimeResourcesBundle.ts:346-355` 使用factory或原生provider；`ProjectSessionRuntimeBundle.ts:499-507` 将原生provider/ModelRuntime接入session，prompt suggestion是另一直接调用；`TurnRunner.ts:724-793` 在auto-title启用且尚无标题时调用provider.generate并保存metadata。`SessionTitleGenerator.ts:55-100` 构造purpose=session_title_generation，调用complete时仅传combinedSignal，无invocation。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，只写C目录。

restart probe 新增 `--title-owner=observe|suppress`，要求--receipt-identity。observe通过应用factory返回真实createNativeSessionTitleProvider，其modelRuntime.complete薄包装记录入参身份、signal/invocation存在与真实返回usage，然后原样转交原ModelRuntime、原样返回结果；从临时观测中取完整systemPrompt，与透明转发POST的system message精确比较，不输出prompt全文。suppress factory返回非模型provider，generate被调用但返回null，以隔离标题请求。没有修改生产代码或默认装配。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=observe
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress
```

observe session30702、suppress session72846均exit=0，无开发失败；首Gateway均经确认SIGKILL退出，替换进程及透明转发/SSH/temp由finally回收。

| 观察点 | observe原生标题 | suppress替代标题 |
| --- | --- | --- |
| title generator调用 | 真实native provider complete一次 | 非模型generate被调用，modelCalls=0 |
| metadata purpose | session_title_generation | 无模型请求 |
| title session/turn | web:c-real-permission-restart / c-real-permission-restart-run | 不生成模型账 |
| complete options | hasSignal=true、hasInvocation=false | 无complete |
| 真实标题返回 | input320/output12/total332、finishReason=stop | null |
| pre-restart HTTP200 POST | 2：nonstream无tool + stream一个tool | 1：stream一个tool |
| 未匹配receipt的POST | 1，与native标题systemPrompt精确匹配 | 0 |
| JSONL receipt/pending | 1/0，主logicalCall=model:1 | 1/0，主logicalCall=model:1 |
| 主requestLogId | f3496388-6705-4bce-b300-e7ff2a058460 | 8d885f56-7062-45d3-b74d-24c8c2b80a8c |
| 主provider requestId | 1463389d-2fd6-4191-80b1-8722ed907dd5 | 24a8f7a6-5692-401f-b600-767630976555 |
| permission requestId | f8954526-449e-411e-9f13-54c25cd43a9d | d3ac9711-30a8-406d-a2ca-68335952d27c |

两模式均主收据HTTP200/success/responseComplete=true、accountingKeys=[]、重启前后文件不变；run running/revision8/lastSeq7→interrupted/revision9/lastSeq7，旧binding stale、权限列表空、旧decision delivered=false、工具未执行、替换阶段观察窗口无POST。观测原生provider确实完成才进入最终断言；标题结果有provider usage而没有invocation身份，额外POST没有匹配收据。此轮通过完整prompt对应和抑制对照确认当前额外请求归属，先前session52063未裁定owner的历史记录保留，不倒填旧运行usage或request ID。

沿用既有P1“M18标题与prompt suggestion绕过M12/M13审计与结算”，不新增P项。真实证据仅扩至原生标题成功路径，suggestion仍是既有stub证据；不从332 tokens直接估算美元费用、不称实际扣款，也未查询费用hook、session projection或M13结算。本轮无invocation schema不能形成标题durable accounting，主收据跨进程保留不能覆盖标题缺口。ACP/跨进程权限续执行/部署仍未闭合，25项全部open，goal active、未验收、未通过。

仅改C目录probe/README/issues/coverage/evidence，无生产代码/测试/构建/部署/commit/push修改。本轮两个会话全部terminal、自有进程和临时资源已清理。聚焦校验通过：probe node --check exit=0；5个文件无行尾空白且均登记--title-owner；34个probe均有README链接，39个相对目标存在；P-heading计数25。

## 2026-10-18 原生 prompt suggestion 的 SDK 门禁与真实收据缺口

上一轮title owner observe/suppress形成真实provider evidence，为progress。本轮补同一M18问题的suggestion成功分支。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅写C目录。permission matrix新增--suggestion-accounting（要求--receipt-identity），以应用factory返回null标题provider，排除已知标题请求；本地透明HTTP转发原样pipe请求/响应，内存记录JSON body与response，不伪造usage。--request-suggestions正确放置sdkSessionConfig.promptSuggestions=true；省略则保留默认关闭。沿用真实Gateway/生产Session/TurnRunner与Qwen，工具为合法content-array audit fixture，Router disabled。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --suggestion-accounting --case=allow
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --suggestion-accounting --request-suggestions --case=allow
```

关闭对照session80666 exit=0：2条HTTP200 stream POST，各匹配主收据；nonstreamCount=0、suggestionEvents=[]。run completed/revision36/lastSeq35/usage={}；requestLogIds=714fdc84-1a15-41e8-aa7c-8f59a01db5d2、6c188e66-8d29-400a-8513-e9b1a1cc7e0b。此时probe尚未补固定nonstream/event计数断言，输出满足最终版关闭条件。

错误开发配置保留：session36438 exit=0，但当时--request-suggestions把promptSuggestions=true放在submit顶层，非sdkSessionConfig；结果同样仅2次stream、无suggestion。这不构成有效启用证据，也不据此报产品门禁故障。随后定位`ProjectSessionFactory.ts:151-153,195-197` 的getSdkSessionConfig读取，修正嵌套位置并加入启用/关闭计数、usage和事件顺序断言。此前commentary未定位到门禁是搜索范围不足，源码门禁存在。

正确启用session58838 exit=0：sdkSessionConfig.promptSuggestions=true，实际3条HTTP200 POST。前两条stream=true/tools=1，各body完整匹配主receipt；第三条stream=false/tools=0，system prompt与`PromptSuggestionGenerator.ts:8-10` 原生提示对应（探针校验开头，完整内容在该轮JSON输出可见），matchesReceipt=false。其真实response.usage={prompt_tokens:158,completion_tokens:14,total_tokens:172,prompt_tokens_details:null}，completionText="Can you provide the full output or specific findings from the audit?"。WebSocket恰1条prompt_suggestion，suggestion与本次原始响应文本一致、runId=c-real-permission-allow-1，位于assistant_block之后、turn_completed之前。最终输出随后改为hasSuggestionSystemPrompt布尔，避免重复打印固定提示全文，未变更行为断言。

本轮主requestLogIds=08706055-8afc-467c-902a-978fd9976717、9048b2f5-4f57-4a25-9acd-e96db587b0c0；provider requestIds=7e33b7ba-cf2a-43cb-a92a-88944215e4d4、338973b3-0130-4a40-ad2b-21941338b6c6。logicalCallId分别c-real-permission-allow-1:model:1/:model:2，sessionId=web:c-real-permission-allow-1；均httpStatus200/success/responseComplete=true/attempt1且无usage/nativeCost/costUsd/settlementId。第一response/第二request的tool-call ID均chatcmpl-tool-92cd08b61aee4798；permission requestId=271c6473-4134-4d04-afdc-6d55df26c3e7。工具执行1次，permission_denied=0、model_request_started=2；第三suggestion调用不增加该Loop事件计数。durable run completed/revision41/lastSeq40/resultType=turn_completed/finishReason=completed/usage={}。仅有2条主收据，第三实际调用无对应收据，不能由UI suggestion事件补造结算。

源码链：`protocol/types.ts:203,325-326` SDK envelope声明；`ProjectSessionFactory.ts:151-153,195-197` 只在SDK开关为true时注入generator；`ProjectSessionRuntimeBundle.ts:504-507,711` 创建并传递原生generator；`TurnRunner.ts:578-583,836-856` 仅成功且未取消、有assistant文本时调用，先yield suggestion再yield完成事件。`PromptSuggestionGenerator.ts:33-65` 直接complete、metadata purpose/session/turn，但options仅combined signal，无invocation；`GatewayAgentEventProjector.ts:121-122` 投影UI事件。本轮通过实际响应和事件证明成功路径已走通，不从未启用运行推断实现不可达。

沿用既有M18标题/suggestion P1，不新增P-heading。标题与suggestion两种成功生成现在各有真实Gateway/provider缺收据证据；仍没有真实suggestion取消/超时/解析失败、跨重启恢复、费用hook/session projection或M13 settlement查询。172 tokens不是美元费用或provider扣款证明；UI候选仍不应注入会话Context，本轮未验证transcript隔离。ACP/跨进程permission/部署门禁仍未闭合，25项全部open，goal active、未验收、未通过。

仅改C目录probe/README/issues/coverage/evidence，无生产代码/测试/构建/部署/commit/push修改。三个本轮会话全部terminal；Gateway/server/client/runtime、HTTP转发server、SSH与temp已清理。聚焦校验通过：probe node --check exit=0；5个文件无行尾空白且均登记--suggestion-accounting；34个probe均有README链接，39个相对目标存在；P-heading计数25。

## 2026-10-18 suggestion 响应交付 gate 上的公开取消

上一轮原生suggestion SDK开关/usage/收据联验是progress。本轮新增--suggestion-abort（要求--request-suggestions），仍真实Gateway/Session/TurnRunner→Qwen，标题由null provider排除，合法audit工具，Router disabled。透明转发在第三次非流式请求的真实上游响应完整结束后，才将其标heldSuggestion，暂缓向Gateway发送响应头/body；公开abortTurn取消并等待转发response close，然后释放gate，已destroyed的响应不再写入。该gate显式是probe受控交付，不是自然网络故障或远端生成停止。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --suggestion-accounting --request-suggestions --suggestion-abort --case=allow
```

session60976 exit=0，无开发失败。第三次真实上游HTTP200响应usage={prompt_tokens:155,completion_tokens:13,total_tokens:168,prompt_tokens_details:null}，completionText="Great, now please provide a summary of the audit findings."；suggestion system prompt匹配，POST不匹配任一receipt。取消前gate取样suggestionEvents=0/terminalEvents=0（主assistant_block已出现，尚未对外发最终turn_completed）。公开abortTurn reason=c-audit-suggestion-abort，generator诊断`generation skipped (provider_error): c-audit-suggestion-abort`；downstreamClosedBeforeRelease=true，abortResult.resolved=true。最终无prompt_suggestion，wire turn_completed/finishReason=completed；durable run completed/revision37/lastSeq36/resultType=turn_completed/finishReason=completed/usage={}。日志输出后工具session尚在finally清理，已再次轮询确认exit=0后才登记结束。

主两收据requestLogId=f89f93fc-cab2-4c11-9a69-9181ef01528a、e8a93ce1-d68b-47c4-8c1b-342db374b20a；provider requestId=701da4ed-ab61-4636-be68-1263ec3f7f72、9d966057-c6e3-4412-a553-d5815a176c91；logicalCallId=c-real-permission-allow-1:model:1/:model:2，runId/turnId=c-real-permission-allow-1，sessionId=web:c-real-permission-allow-1。两条HTTP200/success/responseComplete=true，无usage/nativeCost/costUsd/settlementId。第一response/第二request tool-call ID=chatcmpl-tool-848c81328726f5f3，permission requestId=f2120761-036a-46a8-a560-edf094e99231，工具执行1次。实际POST=3（两stream均匹配receipt，第三nonstream不匹配），model_request_started=2、receiptCount=2。

源码：`InProcessGateway.ts:1941-1960` 标记匹配run的取消、调用router.abort并等待completion fence排空；`PromptSuggestionGenerator.ts:42-65` combinedSignal传入complete，取消异常降级为null；`TurnRunner.ts:578-583,836-856` 主loop完成后等待suggestion，然后yield已保留的turnCompletedEvent。该位置的取消抑制本次候选且保留已完成主结果。这里不裁决“此时run应completed还是aborted”的产品合同，不把已完成主回答降级与否登记为新缺陷。

结论：公开取消能结束本地辅助HTTP等待且本次没有迟到候选投递，是正向局部证据；上游已完成，不能据downstream close声称provider停止计算或节省usage。第三真实调用仍无审计/结算收据，沿用M18 P1；实际自然慢请求、取消前后任意竞态、超时、跨重启账与session聚合未验。25项全部open，goal active、未验收、未通过；ACP/部署门禁没有因此补齐。

仅改C目录probe/README/issues/coverage/evidence，无生产代码/测试/构建/部署/commit/push修改。自有Gateway/client/server/runtime、转发server、SSH、gate与temp均已清理，session terminal。聚焦校验通过：probe node --check exit=0；5个文件无行尾空白且均登记--suggestion-abort；34个probe均有README链接，39个相对目标存在；P-heading计数25。

## 2026-10-18 suggestion UI 事件与下一 turn 对话状态隔离

上一轮公开取消是progress。本轮新增 `--suggestion-isolation`，要求成功启用suggestion且不与abort组合。在首turn完成后，经公开WebSocket API完整分页读取nativeArchiveEntries、读取portable export和runEvents；随后同session提交不含候选文本的第二turn，sdkSessionConfig.promptSuggestions=false，检查真实provider request及对应收据。native archive由本地临时Gateway显式注入允许读取的authorizer，仅用于探针；不是生产权限验证。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --suggestion-accounting --request-suggestions --suggestion-isolation --case=allow
```

开发失败保留：session48742 exit=1，第二turn HTTP400而原断言期望200；增加诊断后session92280 exit=1，明确响应为`tools must not be an empty array. Either provide at least one tool or omit the field entirely.`。第二turn的allowedTools=[]生成tools:[]；`src/model/providers/openai/request.ts:85` 直接映射request.tools。两个失败轮已清理，archive与portable的候选精确文本检查已通过，不能将400当作候选污染。该兼容性线索尚未独立最小复现/合同裁定，不新增P项；诊断最初返回provider回显的完整请求，最终探针限制错误诊断长度。改为保留audit_tool可见、提示明确不使用工具，再完成隔离目标，无生产修复。

最终session14909 exit=0。首turn真实suggestion文本为`Please share the specific findings or output from the audit tool.`，第三nonstream HTTP200报告usage input158/output13/total171；首两stream各有HTTP200完整收据，requestLogId=215a9eb3-b625-4861-8591-bee73d80f777、c0600508-9e6b-4a85-bfd8-f7b2f9eacfad。首run c-real-permission-allow-1 completed/revision41/lastSeq40/usage={}，permission获批且audit工具仅执行1次。

native archive分页直到complete，共67条entry，完整序列化内容不含候选精确文本；portable export有4条消息，同样不含；durable runEvents恰1条prompt_suggestion且文本与该候选一致。这里明确run event可保存UI候选，native transcript没有该候选消息，不把“所有持久存储都没有候选”当结论。

第二run=c-real-permission-allow-1-isolation-next，同session输入`Do not use tools. Reply with exactly C_ISOLATION_NEXT_OK.`并关闭suggestion，allowedTools=[audit_tool]。实际恰1次HTTP200 stream请求，messages=6/tools=1，完整provider JSON不含候选精确文本；无suggestion事件，turn_completed/finishReason=completed，durable run completed。对应receipt requestLogId=5771e054-3d8f-440b-a777-9a65b4d2a34b、logicalCallId=c-real-permission-allow-1-isolation-next:model:1、success/responseComplete=true，requestBody与实际转发body deepEqual。两turn总provider POST=4、receipt=3，未匹配的仍是首turn suggestion。

源码依据：`PromptSuggestionGenerator.ts:20-24` 明确UI指导独立于AgentLoop transcript；`TurnRunner.ts:578-583` 仅yield候选事件；`GatewayAgentEventProjector.ts:121-122` 投影suggestion；`createLocalGateway.ts:1183-1199` native archive按完整transcript sequence分页。检查支持本次候选精确文本没有进入可见对话状态和下一实际请求，不证明任意语义相似内容、其他候选、compaction/restart或全部Context内部状态隔离。无污染为局部正向控制，M18缺审计/结算仍成立；25项全部open，goal active、未验收、未通过，ACP/部署门禁未因此补齐。

仅改C目录probe/README/coverage/evidence，无生产代码/测试/构建/部署/commit/push修改。3次会话均terminal，自有Gateway/server/client/runtime、转发、SSH和temp均已回收。聚焦校验通过：probe node --check exit=0；4个文件无行尾空白且均登记--suggestion-isolation；34个probe均有README链接，40个相对链接目标存在；P-heading计数25。

## 2026-10-18 空 tools 与省略字段的真实 provider 四格对照

上一轮suggestion隔离的两次开发失败（session48742/92280，均exit=1）保留：Gateway第二turn合法allowedTools=[]使实际请求tools=[]，vLLM返回400。此前仅列兼容性线索，本轮通过独立最小对照和canonical/adapter owner审阅升级为P2。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅写C目录，不修复生产实现。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-wire-usage-probe.mjs --empty-tools
```

session62281 exit=0。真实Qwen3.5-27B/vLLM经SSH localhost8000的OpenAI-compatible /v1/chat/completions；requestMaxRetries/streamMaxRetries均0，每格fetch=1/receipt=1。相同用户提示、maxOutputTokens=32；分别在stream/complete内部删除空数组body的tools字段后与省略字段body deepEqual。每条receipt.requestBody与实际fetch JSON deepEqual；显式等待已开始的append完成后读收据，不以固定延时作为落盘证明。

| 方法 | tools | HTTP/结果 | requestLogId | logicalCallId |
| --- | --- | --- | --- | --- |
| stream | [] | 400；request_started/error；provider_error，responseComplete=false | 6c6965ab-2594-4500-9571-28edda552fa6 | c-tools-stream-empty:model:1 |
| stream | 省略 | 200；message_start/text_delta×5/message_end；success，responseComplete=true | 6849d0ff-c3c9-4de0-aa60-44110b5aed99 | c-tools-stream-omitted:model:1 |
| complete | [] | 400；throws ModelProviderError；provider_error，responseComplete=false | 7259c9cb-8bc2-4dc3-8155-615ec5365a23 | c-tools-complete-empty:model:1 |
| complete | 省略 | 200；usage21/6/27；success，responseComplete=true | 45cb7b0a-22e1-43bc-bd92-a68e914143f0 | c-tools-complete-omitted:model:1 |

两个400的provider message均明确：`tools must not be an empty array. Either provide at least one tool or omit the field entirely.`（原响应对tools带反引号）；normalized code="Bad Request"/status400/retryable=false。四条receipt的accountingKeys均[]。错误收据正确保留本次失败，但不补足合法无工具调用能力，也不形成durable usage/cost/settlement。完成后探针输出仅保留错误name/message/code/status/retryable，避免重复输出原始response；行为断言未变。

源码直接核对：`src/model/protocol/canonical.ts:247-252` 定义可选CanonicalToolSchema[]；`src/model/request/validateModelRequest.ts:47-49` 仅对非空工具检查能力，接受零工具数组；`src/agent/request/DefaultRequestPolicy.ts:25-35` 过滤目录后map，零定义自然产生[]；`src/model/providers/openai/request.ts:85` 原样map，undefined由JSON省略而[]保留。这与前轮Gateway allowedTools=[]的可达400相符，定位M12.a.2/X04序列化兼容责任，不归因于suggestion状态污染或permission decision。

新增独立P2，当前26项全部open，goal active、未验收、未通过。范围仅限当前实测Qwen/vLLM，不推断所有OpenAI endpoints或其他协议；未验证修复、显式toolChoice所有组合、真实收费、完整Gateway无工具成功或部署。ACP/跨进程permission/durable accounting门禁仍未闭合。自有SSH和temp已清理，会话terminal；无生产/测试/构建/部署/commit/push修改。

聚焦校验：修改后的probe `node --check` exit=0；5个修改文件无行尾空白并登记--empty-tools；34个probe均有README入口、40个相对链接目标存在、P-heading计数26。最终仅收敛错误输出摘要后未重复发送真实请求；四格网络结果来自session62281，生产行为断言未变。

## 2026-10-18 权限等待公开取消、迟到 decision 与下一 turn 配对失败

上一轮空tools四格真实对照为progress。本轮permission matrix追加 `--permission-abort`，仅与--receipt-identity --case=allow组合，禁用suggestion且用null标题provider排除额外生成；生产Gateway/Session/default source sidecar/permission hook，合法audit工具定义，但在permission等待时取消，execute始终0。透明转发观察实际POST/body/status；本地native archive authorizer只允许探针读取完整临时会话，不是生产权限验证。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --permission-abort --case=allow
```

初步session13118 exit=0，仅覆盖首turn取消：permission取样显式等待已开始的append，stage/append=1/1、工具0；listPermissions为1，公开abort返回后0，迟到allow delivered=false。run aborted/revision11/lastSeq10/resultType=turn_completed/finishReason=aborted_streaming/usage={}；仅一次HTTP200 stream、一个model_request_started、一条success/complete receipt（78fde74e-a4f3-4b96-810b-f71b5f3e5f95）。模型在permission前已完整返回tool-call，故收据success与turn aborted不矛盾。

补同session下一turn后，session20278 exit=1：错误假设finishReason应completed，实际model_error；追加精简诊断后session17596 exit=1：next turn事件turn_started/input_accepted/agent_status/error/turn_completed，code=agent_invalid_state，message=`Sidecar terminal payload does not contain an AgentLoop result. Unpaired tool result: chatcmpl-tool-ae5f894ae1e39d2d`；无实际POST、无next receipt。因此不是provider400或session_busy。保留两轮失败，不当作网络成功，也不继续维持“取消后会话可续用”的结论。

探针改为明确验证当前失败，并追加完整native archive；session58122 exit=0，首run仍aborted、pending清空、旧decision不投递、工具0；下一turn再次同样失败。最初递归结果统计含message及runtimeCommit.input镜像，不能据四次出现称四条结果。随后为每次出现记录结构路径，session15979 exit=0，完整33条archive中：entries[23].message.content[0]是tool_call，entries[27].message.content[0]和entries[28].message.content[0]是同ID的两条tool_result，isError=true；三条消息各有runtimeCommit.input对应镜像。entries[24]是type=tool_call的顶层事件，不是额外canonical call block。最终版再只从entry.message.content计算并断言callMessageCount=1/resultMessageCount=2，避免重复统计镜像；最终统计断言按session15979已观测结构增加，未改生产行为。

最终网络轮session15979身份：requestLogId=a7708a3a-782b-4812-815b-ef6badef688f，provider requestId=6dbebf93-cf96-4fe4-a294-477b4493dff6，permission requestId=60924d4c-b931-4a59-9ef9-4bfaa247910d，toolCallId=chatcmpl-tool-8ab947319f269d7e；sessionId=web:c-real-permission-allow-1，runId/turnId=c-real-permission-allow-1，logicalCallId=c-real-permission-allow-1:model:1、attempt1/httpStatus200/success/responseComplete=true，无usage/nativeCost/costUsd/settlementId。实际POST body与receipt.requestBody deepEqual。run aborted/revision11/lastSeq10/aborted_streaming/usage={}，durable run event包含permission_denied后turn_completed。下一run=c-real-permission-allow-1-after-abort，state=completed但finishReason=model_error，agent_invalid_state引用相同toolCallId；POST0、无新增receipt、总receipt仍1、pending0、execute0。completed状态不代表成功，不能仅凭run.state通过续执行验收。

源码owner直接核对：`InProcessGateway.ts:1941-1960` 取消匹配run并等待completion fence；`createGatewayPermissionHook.ts:113-168` 在abort时consume pending并resolve deny，finally移除listener/timer/registration；`GatewayPermissionBus.ts:104-119` consume删除pending和reconnect registration；`GatewayInteractionCoordinator.ts:116-126` 找不到pending就delivered=false。`ContextStore.ts:161-175` 拒绝orphan或重复结果；`toolBatchStages.ts:111-125` 持久化/投影结果、`TurnFinalizer.ts:69-78` 再按当前messages补pending结果，是相邻owner审阅线索。本轮没有逐步gate证明哪次save/apply失败导致第二结果，不能仅按相同异常认定全部同根因。

与`B/issues.md:24` B-X08-001并列记录：B已有写后取消、重复错误补偿和下一Context拒绝；本轮真实Gateway交互在工具执行前取消，无工具副作用、无传输故障注入，形成新的可达路径证据。沿用跨组配对/取消责任边，不新增C P-heading；C关注X04下一请求入口与X12取消排空。权限pending清理/迟到decision拒绝是局部正向证据，完整会话恢复仍失败，accounting缺口仍在；26项全部open、goal active、未验收、未通过，ACP/跨进程permission/部署未补齐。

本轮五个网络会话均terminal，自有Gateway/server/client/runtime、转发server、SSH和temp已清理；无生产/测试/构建/dist/部署/commit/push修改。只改C目录probe/README/issues/coverage/evidence。

聚焦校验通过：最终probe node --check exit=0；5个文件无行尾空白且登记--permission-abort；34个probe有README入口、40个相对链接目标存在、P-heading计数26。最终message-only计数断言未另发网络轮，依据session15979完整路径输出；其余取消/下一turn失败断言已在该轮实际执行。

## 2026-10-18 权限取消的两次 durable commit 与独立配对校验

上一轮首turn取消与下一turn失败为progress。本轮沿用同一命令，追加实际archive结果消息的entry/receipt/operation身份和raw.error，以及独立Node进程执行生产validateToolProjection。无生产修复、无新fault gate，仍真实Gateway/Qwen/default sidecar且工具execute0；HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --permission-abort --case=allow
```

session72669 exit=0：首次实际执行message-only call1/result2断言；两条tool_result_message的entryId、receiptId、operationId分别不同，sequence28/29。首条文本Tool execution cancelled，第二条Model error interrupted tool execution。该轮确认非同一次保存的镜像；尚无独立validator。首provider receipt=575d24bf-5992-4ea3-bc05-384ddce5afba、HTTP200/success/complete；下一turn仍发送前失败。

追加raw.error与独立validator后，session93674 exit=0，无失败轮。完整archive33条，只提取entry.message得到3条canonical消息；callMessageCount1/resultMessageCount2，toolCallId=chatcmpl-tool-ab19f94146545762。两个commit：

| sequence/type | entryId | receiptId | operationId | raw.error |
| --- | --- | --- | --- | --- |
| 28/tool_result_message | 94803269-477b-44b5-bbff-5f26c884eb22 | f3d32970-d4c7-450a-a97f-4a635961b36e | 04703935-079e-4540-b858-09a8b9eb7322 | tool_execution_failed / Tool execution cancelled. |
| 29/tool_result_message | af69f2e1-f22e-4426-b88e-f60a04546623 | 051264f6-3c5e-4100-8fd0-c7c28333bacc | 4243ffca-0e0d-4702-a0e4-b7da6f0e2f5e | tool_execution_failed / Model error interrupted tool execution. |

owner均transcript。独立子进程通过stdin接收同一完整archive实际消息，导入生产`src/agent/runtime/context/ContextStore.ts`的validateToolProjection：prefixThroughFirstResultValid=true/messageCount=3；完整消息报`Unpaired tool result: chatcmpl-tool-ab19f94146545762`。未手工构造、删除或修补传入消息，只分别检查真实前缀和完整序列。这是新进程的纯配对validator证据，不是完整Gateway重启、JSONL重新打开或reconciliation验收。

本轮provider receipt requestLogId=6aba4fc4-f135-4472-babe-2e93978ed65d，provider requestId=abdc2c2c-e7e2-411a-9ce8-4ce2646f36b7，permission requestId=b98ec48a-a694-47d2-a58a-b007a7ea57d6；logicalCallId=c-real-permission-allow-1:model:1，HTTP200/success/complete且无usage/cost/settlement。仅一次真实POST，body与receipt匹配，取消前收据已落盘。pending1→0、late allow delivered=false、工具0，原run aborted/revision11/lastSeq10/aborted_streaming/usage={}；下一run completed/model_error，agent_invalid_state引用相同call ID，POST0/无新增receipt。补偿文案中的Model error不是本次真实provider错误证据。

源码责任收紧：`hostToolPort.ts:194-205` 将已取消capability call转成Tool execution cancelled；`toolBatchStages.ts:41-64` 将非terminal执行异常用createMissingToolResult投影错误，`applyToolResultMessages.ts:45-52` 先persist再append。`TurnFinalizer.ts:69-78` 从当前messages找pending调用，再调用`toolBatchStages.ts:119-126`的commitInterruptedToolResults；后者是源码中Model error interrupted tool execution字符串的唯一生成处。`CommitReceipt.ts:43-45,53-77` 将operation/receipt/input归入同append，重复operation按payload和查询恢复，当前两条结果却属于不同operation，不能依赖同operation去重防止该重复。`ContextStore.ts:161-175` 对重复tool result拒绝，与独立validator和下一turn错误一致。`CommitLedger.ts:29-40,49-57` 的原receipt跟踪/close是另一收尾路径；本轮第二条实际内容指向finalizer补偿，不把所有close路径混为一处。

仍未直接观测第一条save返回到Context apply之间的取消/失败时序；原上下文为什么仍判pending需要带原receipt的运行时观测或受控gate进一步裁定。本轮证据足以确认两个独立durable操作、第二条重复结果及下一turn阻塞，不足以认定所有B-X08-001场景相同内部根因。只在C记录相邻跨组owner与关闭条件，不改B台账、不增加C编号。26项全部open、goal active、未验收、未通过；ACP、跨进程permission、durable accounting及部署门禁仍在。

两个网络会话和validator子进程均terminal，自有Gateway/server/client/runtime、转发、SSH和temp已回收；只改C目录probe/README/issues/coverage/evidence，无生产代码/测试/构建/dist/部署/commit/push修改。

聚焦校验通过：最终probe node --check exit=0；5个修改文件无行尾空白；34个probe均有README入口、40个相对链接目标存在、P-heading实数26。续接委派中的24项为旧检查点计数，未删除后续登记的发送前非零估算账及空tools兼容两项P2。ACP与部署环境未发生可用性变化的证据，本轮不重复运行原门禁命令，也不据本次validator成功改变这些未验收状态。

## 2026-10-18 权限取消后原始 JSONL 重放与替换 Gateway 进程

上一轮独立validator与commit身份是progress。本轮仍用--receipt-identity --permission-abort --case=allow，追加两层恢复检查：独立进程直接读取同一原始JSONL并生产replay/ContextStore构造；随后正常关闭原Gateway/server/client/runtime，独立Node创建替换Gateway，经公开WS读旧run、提交同session新turn。转发server/SSH保留以观察是否新增POST，替换进程最终自行关闭。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；仅写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --permission-abort --case=allow
```

第一层session31513 exit=0：独立reader读取实际transcriptPath，不接收父进程构造的替代entries；production readTranscript返回34条/diagnostics=[]，replayTranscriptEntries返回4条消息/diagnostics=[]，两个实际result operation和receipt ID与公开archive完全一致。new ContextStore(replay.messages)报Unpaired tool result: chatcmpl-tool-80ed7aa422c39a8f，原文件读前/读后全文相同。archive-only message前缀仍通过、完整3条失败；replay的第4条来自accepted_input，不能把两个不同入口的消息计数混淆。provider receipt=e37d19ee-4600-48b8-b3e8-1e8ffd1321f0、HTTP200/success/complete，原run aborted，下一turn发送前失败，工具0。

补替换Gateway后session1211 exit=0，无开发失败。原archive33条（非固定数量断言，以实际读取匹配），生产读盘/replay diagnostics=[]、replay消息4、两条结果保留、文件不变，Context构造同样拒绝。原run=c-real-permission-allow-1，sessionKey=web:c-real-permission-allow-1，toolCallId=chatcmpl-tool-b8abf7f81791282c；首provider requestLogId=5fc0410d-b789-4bab-abe3-a6047fc86ffa、provider requestId=7f5909d6-e130-4896-9b11-879cafe37689、permission requestId=0e900060-fab5-4413-8a03-45161b125528，logicalCallId=c-real-permission-allow-1:model:1，attempt1/HTTP200/success/responseComplete=true且无usage/cost/settlement。真实POST共1，body与收据deepEqual。首结果sequence28，receiptId=9a4e0e5c-f1a8-482c-8620-9cadb4044091、operationId=d5d97d47-1fc1-4271-b770-9e081a4489ab；第二sequence29，receiptId=a4f0da9f-b114-43a5-9f0e-d48e2eaf7ad9、operationId=b7828fc4-a461-4985-bddc-8a69d91823eb。

原Gateway正常close/dispose后，替换进程以相同projectRoot/pilotHome/invocation root和无模型标题provider启动新Gateway/server/client。公开runGet读取旧run仍aborted；listPermissions为空。提交run=c-real-permission-allow-1-cold-reopen，新输入明确不使用工具、保留audit_tool可见（避开已登记空tools400）；事件turn_started/input_accepted/agent_status/error/turn_completed，error.code=agent_invalid_state，message为Sidecar terminal payload does not contain an AgentLoop result. Unpaired tool result: chatcmpl-tool-b8abf7f81791282c。run.state=completed/finishReason=model_error/usage={}，工具执行0、转发观察新增POST0，替换子进程退出0。原进程中的下一turn也同样失败；不是session_busy或新的provider失败。

生产恢复边界：`resumeAgentSession.ts:69-72,97-104` storage.restore→replay→initialState；`TranscriptReplay.ts:13-15` 仅调用projectAgentTranscriptEntries；`AgentTranscriptProjections.ts:161-179` 对已终态turn加入durable message，不在此消除重复tool result；`ContextStore.ts:59-62,161-175` 构造时严格配对。当前空read/replay diagnostics不能当作Context可用证明；该缺口由实际新Gateway运行补足失败证据。`createLocalGateway.ts:1587-1603` native archive使用持久storage reader，因此前轮archive证据亦有原存储来源，但本轮直接JSONL读取/替换进程是更强的恢复范围证据。

结论：重复结果跨原JSONL重放与替换Gateway仍阻塞同session后续请求。控制方式是正常关闭/新进程重开，没有SIGKILL、任意OS crash或pending permission跨重启恢复；不关闭既有restart/ACP/durable accounting门禁，也不声称精确定位首次save→Context apply断点。沿用B-X08-001相邻责任边，C26项全部open、goal active、未验收、未通过。自有两个网络会话、reader和替换Gateway进程均terminal，资源/temp已回收；无生产/测试/构建/dist/部署/commit/push修改。

聚焦校验通过：probe node --check exit=0；5个修改文件无行尾空白；34个probe有README入口、40个相对链接目标存在、P-heading计数26。未运行无关完整测试或重复ACP/部署环境检查。

## 2026-10-18 deny/timeout 后同 session 下一 turn 正向对照

上一轮原JSONL/替换Gateway失败为progress。本轮增加--permission-followup，仅与--receipt-identity及--case=deny或timeout组合；同一真实Qwen/Gateway/default source sidecar、合法audit_tool、null标题provider、关闭suggestion，保留工具可见以避开空tools400。在首turn后完整分页读native archive，仅统计entry.message.content，不把runtimeCommit.input镜像当第二结果；随后查pending、投递旧requestId的allow，提交同session下一turn。无取消/断线注入，timeout走已配置1200ms生产timer。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --permission-followup --case=deny
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --permission-followup --case=timeout
```

deny session45882 exit=0：首run c-real-permission-deny-2 completed/revision61/lastSeq60/finishReason=completed/usage={}；两次model_request_started/两条HTTP200完整success收据。toolCallId=chatcmpl-tool-b9b6cfb41cb92c69，第一响应ID与第二请求tool_call_id一致。完整archive86条，一调用/一结果；结果receiptId=26a70dee-9143-49f6-9c28-07bf69a1b2eb、operationId=c9f348c4-b73b-4257-9dcd-92eb0ec6010e。pending0、迟到allow delivered=false、工具execute0。下一run=c-real-permission-deny-2-after-deny completed/completed/usage={}，无error或permission_request，真实POST1/HTTP200；requestLogId=dbc8399a-efa0-4891-8dcf-7410086d43f6、logicalCallId=c-real-permission-deny-2-after-deny:model:1、success/responseComplete=true，receipt.requestBody与实际POST deepEqual。两turn总POST3/receipt3。

deny首两收据requestLogId=5fb30960-e5c9-49cb-98a9-072892db4c26、31f94a11-69ea-449a-b095-6998ae0a4875；provider requestId=b682712c-0fae-4fa7-b979-87fb26965ee9、a292054f-4361-4df2-87bd-122fa85eacfc；permission requestId=75fb19ac-27f1-4cd1-8bd8-6fb8ef57dd65。等待权限时已显式等待首条append完成，tool0；provider/permission requestId不同命名空间。

timeout session43490 exit=0：首run c-real-permission-timeout-3 completed/revision62/lastSeq61/finishReason=completed/usage={}；两次model请求/两条HTTP200完整success收据。toolCallId=chatcmpl-tool-a1a58f55639e5624，continuation ID一致。完整archive88条，一调用/一结果；结果receiptId=02d2ba5b-fdee-4b12-a576-bb2c9a02364a、operationId=82a37d92-f370-4b9d-8ef7-71bb90213bfb。pending0、迟到allow delivered=false、工具0。下一run=c-real-permission-timeout-3-after-timeout completed/completed/usage={}，无error或permission_request，真实POST1/HTTP200；requestLogId=9206bcd8-f85a-434c-98c5-8be71f8f5ef3、logicalCallId=c-real-permission-timeout-3-after-timeout:model:1、success/complete且body deepEqual；两turn总POST3/receipt3。

timeout首两收据requestLogId=75643006-9d3b-4576-a66c-9b552e0d75fd、7a028ad4-df5e-44f2-9888-0ea845a4e0fa；provider requestId=efd9ee12-69f2-4260-aecc-2e64d03940b5、cf274302-db53-4528-8969-4932d67408ab；permission requestId=9305b3c8-19fe-4ae6-8117-02e49aea8c5f。六条provider receipts均无usage/nativeCost/costUsd/settlementId，下一turn两条accountingKeys=[]；成功收据不替代M13持久账。

源码对照`createGatewayPermissionHook.ts:128-168`：abort与timeout都consume pending，但timeout仅resolve deny/timeout，abort同时来自turn signal；普通decide由GatewayInteractionCoordinator消费。实测普通deny/timeout能完成结果投影与下一turn，abort会有第二补偿；因此不能把重复结果根因笼统归于所有deny或timer。此对照仍未观测abort首次save→Context apply断点，也不是两种正常分支的冷进程恢复/任意竞态证明。保持B-X08-001相邻边界、C26项open、goal active、未验收、未通过，ACP/跨进程权限/durable accounting/部署门禁未关闭。

两个网络会话均terminal，自有Gateway/server/client/runtime、转发、SSH和temp已回收；仅改C目录probe/README/issues/coverage/evidence，无生产/测试/构建/dist/部署/commit/push修改。

聚焦校验通过：最终probe node --check exit=0；5个修改文件无行尾空白且登记--permission-followup；34个probe有README入口、40个相对链接目标存在、P-heading计数26。未运行无关完整测试或重复原环境门禁。

## 2026-10-18 显式请求真实 SSE usage 与 Router settlement 联验

上一轮deny/timeout后续turn对照为progress。本轮给wire-usage和Router settlement探针新增--include-usage，仅在探针provider extraBody添加stream_options.include_usage=true；实际生产adapter/ModelRuntime/Router/sink代码不变，真实Qwen3.5-27B/vLLM、retry0。显式等待已开始的append再读取，不以250ms延时作为落盘证明；Router探针同时提前注册SSH退出监听并在finally等待清理。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-wire-usage-probe.mjs --include-usage
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage
```

wire session44446 exit=0：真实POST1/HTTP200，receipt.requestBody与实际fetch JSON deepEqual、stream_options.include_usage=true。events=request_started/message_start/text_delta×5/message_end/usage；raw responseBody中恰一usage frame，prompt_tokens21/completion_tokens6/total_tokens27；标准usage同21/6/27。requestLogId=b3817153-9809-45dd-9286-aa59e8c4a7fc、logicalCallId=c-wire-include-usage:model:1、success/responseComplete=true。新Node进程直接读取同JSONL，count1/相同requestLogId/rawUsage同21/6/27/accountingKeys=[]。因此原始usage已durable保存且可重新解析；缺的是结构化调用账和settlement合同，不是原始响应字节被全部丢弃。

Router session18807 exit=0：真实fetch1/stage1/append1/receipt1，wire usage23/8/31与标准usage事件及settlement.attempts[0].usage逐字段一致，usageSource=provider。settlement invocationId=c-router-settlement:model:1、coverage=attempts、attemptCount1、attemptId=8b3cf291-340b-4f43-849f-76e0831c3a76、status=completed；costUsd/knownCostUsd=.000023500000000000002、costSource=built_in_estimate。requestLogId=c8bc3d48-7111-46b4-99b3-a28ac2732bd7、logicalCallId与invocationId一致，attempt1/success/complete；receipt usageKeys=[]、无usage/nativeCost/costUsd/settlementId。该轮价格为内置估算，不是provider报告美元费用或实付。

源码owner：`streamModel.ts:770,919` provider.extraBody进入实际发送和audit body；`providers/openai/stream.ts:65-67` 将wire usage转为标准usage事件，`response/normalizeUsage.ts:24-56` 规范化tokens；`RouterRuntime.ts:780-800` observedUsage存在时标provider并交onAttemptAccounting，再独立priceUsage。`InvocationLogRecord`缺结构化计账字段及finishInvocation写入路径的旧审计结论保持。两个探针提示不同，因此不能比较21/6/27与23/8/31作为同请求丢账；每案只在同一调用内部对齐wire/event/settlement或新进程raw reader。

旧默认探针未请求include_usage，实测SSE无usage frame，该历史事实保留；本轮证明当前Qwen/vLLM可按显式配置提供stream usage，不得继续把默认结果泛化为provider能力上限。本轮已有真实provider-reported用量在内存M13正确进入的正向控制，durable receipt仅raw可解析，不足以证明attempt账、settlement身份、去重及跨进程结算恢复。沿用现有M13/X05门禁，不新增C P-heading；26项全部open、goal active、未验收、未通过，ACP/Gateway跨进程权限/部署仍未闭合。

两个网络会话及独立reader均terminal，自有SSH和temp已回收；仅改C目录两个probe及README/issues/coverage/evidence，无生产/测试/构建/dist/部署/commit/push修改。

聚焦校验通过：两个修改probe node --check均exit=0；6个修改文件无行尾空白且登记--include-usage；34个probe有README入口、40个相对链接目标存在、P-heading计数26。未运行无关完整套件或重复ACP/部署环境检查。

## 2026-10-18 两次真实 provider usage 的内部重试缺账

上一轮显式SSE usage和单调用settlement对齐是progress。本轮retry settlement探针追加--reported-usage-retry，provider配置include_usage=true；两次fetch都实际请求Qwen并完整读取上游响应。首响应在probe交付边界过滤带非空finish_reason的choice、移除[DONE]，保留其余真实delta及usage；第二响应原文交付。没有伪造用量或费用。由于buffer后交付，不验证自然流时序或自然网络错误；这是受控内部stream retry。旧默认模式首响应固定SSE、第二请求真实，其范围不变。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅写C目录。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs --reported-usage-retry
```

session4351 exit=0，无开发失败。actualProviderPosts2/status200,200；首上游usage prompt21/completion6/total27，次上游prompt94/completion45/total139。两条receipt.requestBody分别与实际fetch body deepEqual，include_usage均true；receipt.responseBody中的usage逐笔与对应真实上游一致。标准usage事件恰2个，同21/6/27及94/45/139，总报告tokens166。生产ModelRuntime按不完整首响应重试，第二请求由其continuation逻辑生成，因此prompt不同，不能假定两次输入相同；每笔只与自身wire/receipt事件核对。

M13 settlement invocationId=c-router-retry:model:1、coverage=attempts、attemptCount1，attemptId=932f149f-164a-4570-a890-9f0d3875b790、status=completed、usageSource=provider、usage94/45/139；首笔27不在权威attempt用量内。costUsd/knownCostUsd=.00011449999999999999、costSource=built_in_estimate，只按最后usage估价，不是provider美元费用或真实扣款。

两条durable receipt：requestLogId=9a9bcaae-7901-47c1-a130-5bdc4cb47e23，attempt1/incomplete/responseComplete=false/bytes1557；requestLogId=165fb962-232b-4f97-b601-53802eb0b381，attempt2/success/responseComplete=true/bytes10567。logicalCallId均c-router-retry:model:1，两个requestLogId独立；两条raw receipt可分别解析真实usage，但都无结构化usage/nativeCost/costUsd/settlementId。先显式等待已开始的append再读取，未用250ms延时当作durable屏障。

结果加强已有retry P1：同logicalCall下两次真实provider报告量被Router收成单attempt并只保留最后usage，与单调用--include-usage正确对齐的正向控制形成对照。M12有两条发送/响应原始事实，M13不能用最终响应usage替代所有尝试的账；不得从raw audit事后直接扣账。第一响应delivery是受控变换、无自然故障或远端取消证明，未覆盖所有retry/continuation/nonstream/SDK组合、真实美元费用、完整Gateway或跨进程durable settlement。26项全部open、goal active、未验收、未通过；ACP/权限恢复/部署门禁不变。

本轮只改C目录probe/README/issues/coverage/evidence。网络会话terminal，自有SSH和temp已清理；未改生产/测试/构建/dist/部署/commit/push。SSH退出监听在spawn后注册，finally等待退出并清除kill timer。

聚焦校验通过：probe node --check exit=0；5个修改文件无行尾空白且登记--reported-usage-retry；34个probe有README入口、40个相对链接目标存在、P-heading计数26。未运行无关完整测试或重复ACP/部署环境检查。

## 2026-10-18 Gateway 权限两调用真实 usage 汇总与独立冷重放

上一轮真实retry用量缺账为progress。本轮permission matrix新增--include-usage，仅与--receipt-identity --case=allow组合；probe临时provider YAML设置stream_options.include_usage=true，Router disabled、null标题provider、suggestion未启用。保持合法audit工具、真实Qwen/Gateway/Session/default source sidecar，透明转发逐条核对POST/receipt完整body与response。只写C目录，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --case=allow
```

初轮session92516 exit=0：两次实际HTTP200报告3496/28/3524与3544/37/3581，相加7040/65/7105；live turn_completed.usage和run.result.usage均完全一致，run completed/revision51/lastSeq50。两条receipt requestLogId=cc1e4e17-2591-422b-8408-90eaf1432b45、f7e898ea-7a26-4dc7-a2a8-1e5279187788，无结构化计账字段。这轮仅验证live/run查询，未作冷读盘。

追加独立进程后session82096 exit=0，无开发失败。首实际usage3494/27/3521，次3541/34/3575，合计input7035/output61/total7096。两条POST均HTTP200、include_usage=true，receipt.requestBody与实际POST deepEqual、responseBody与实际响应全文相等，raw usage各恰1个。实时turn_completed和run.result同7035/61/7096；run completed/revision48/lastSeq47/finishReason=completed。工具execute1、permissionDenied0、model_request_started2，第一响应tool-call ID与第二请求tool_call_id一致：chatcmpl-tool-a83b44de83f22cca。

两条收据requestLogId=c7c302ce-c85f-4207-a3e0-8378dee9298e、df995d89-c21b-4be4-809a-8f1c5dcc696a；provider requestId=8b48db09-3d74-417b-8278-fa844edac22d、5c1bc866-c284-4523-821f-c529526da029；permission requestId=1689e22b-e71e-476d-9708-e039b066dfbf。sessionId=web:c-real-permission-allow-1、runId/turnId=c-real-permission-allow-1；logicalCallId分别model:1/model:2，每个attempt1/success/responseComplete=true、accountingKeys=[]。这是两次独立logical call，非一次logical call的内部retry，不能用于否认前轮retry丢首attempt。

独立Node进程直接读取实际transcriptPath，生产readTranscript返回76条、readDiagnostics=[]；恰1条turn_result，其usage7035/61/7096；生产replayTranscriptEntries的usage同值，replayDiagnostics=[]。读前/读后原JSONL全文相等。证明该正常路径的turn token汇总已持久化且冷重放一致；不是只看旧Gateway内存查询。未重启Gateway或独立读取FileRunRegistry，不能把本次冷transcript reader当所有run恢复验收。

源码归属：`AgentLoop.ts:288` merge assembled usage；`GatewayAgentEventProjector.ts:566` 将result.usage投影到完成事件；`AgentTranscriptProjections.ts:303-320` turnSummary累加tokens，`AgentSession.ts:369,409` snapshot/replay使用其结果。本轮不含provider nativeCost，不能关闭A-USAGE-001；Router disabled也不能用正常turn聚合证明M13 Router retry/attempt结算正确。此前默认permission usage={}来自未请求SSE usage配置，应保留为历史条件，不再作为普通Gateway收到usage后仍丢token的证据。

结论：正常权限allow的两调用provider→live/run→transcript→冷重放token汇总局部通过；两条调用receipt仍仅raw可解析、缺结构化usage/cost/settlement身份，durable attempt账、retry总账、成本投影、ACP/跨进程permission/部署仍未验收。26项全部open、goal active、未验收、未通过。两轮网络会话与reader均terminal，资源/temp已清理；仅改C目录probe/README/issues/coverage/evidence，无生产/测试/构建/dist/部署/commit/push修改。

## 2026-10-18 权限等待取消丢失已报告 turn usage

上一goal轮仅核对交接状态，无实质进展；本轮补正常allow正向控制之外的permission abort。HEAD核对仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只修改C目录既有probe和审计文档，未修改生产/测试/构建/dist/部署，无commit/push。真实provider仍经自有SSH至jinan40 Qwen3.5-27B；Router disabled、标题null、suggestion关闭、透明HTTP转发，不变换provider响应。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-abort --case=allow
```

开发首轮session96899 exit1：真实HTTP200 usage3493/27/3520，receipt df9a5640-6180-4565-9c03-5c8df0b62770，live/run usage均{}，原先沿用正常allow相等断言失败（undefined !=3493）。这是真实差异发现，非provider未报告；finally清理已执行。随后将abort分支改为采集而非预设正常汇总，正常allow相等断言保留。session98961 exit0：wire3492/27/3519，receipt9a2d16ea-420d-4575-b083-cd0fd2d8c396；live/run/raw turn_result/replay/替换Gateway旧run全部{}，独立reader34entries/diagnostics=[]/file unchanged，下一turn与冷重开仍Unpaired tool result。这轮未输出标准usage event，不能单独据其定位丢失层。

追加标准event与result特征采集后session90170 exit0。实际POST仅1次HTTP200，stream_options.include_usage=true；取消前首收据stage/append同一ID且工具execute0，usage frame恰1个、3494/27/3521。receipt.requestBody与实际POST deepEqual、responseBody与实际响应全文相同。requestLogId=3e933d4e-1947-48ce-bb95-f837ae11091d，provider requestId=504c6dca-aee4-41a4-bb45-5582ac8d582e，logicalCallId=c-real-permission-allow-1:model:1，attempt1/success/responseComplete=true，accountingKeys=[]；permission requestId=86c49a7a-bbab-4bf5-97d1-bd4e62854b25，toolCallId=chatcmpl-tool-9a39cbec284e0910。

公开abortTurn resolve，pending1→0，迟到allow delivered=false，工具execute0，模型request1。live turn_completed与durable run event usage={}；run aborted/revision11/lastSeq10/aborted_streaming/usage={}。独立进程直接readTranscript读同一实际JSONL34entries，sequence24的model_stream_event(type=usage)恰1条，标准input3494/output27/total3521，与真实wire一致；但唯一turn_result的usage={}、type=aborted、turns=0、无errors字段。readDiagnostics/replayDiagnostics均[]，冷replay.usage={}，读前/后原文一致。原始receipt/标准event保留用量，因此不是原始usage丢失；缺的是取消后权威turn/session汇总。

同轮仍一调用/两错误结果消息，两条独立commit：sequence29 receipt535c8c12-aca6-482c-9dc3-d42ff5ff6946/operation233ca274-53bb-4fb9-bfd7-a084107c8443，sequence30 receipt7ce6cb13-4400-487b-a71c-80afb81d107a/operationc97859f1-d082-45ee-af6c-aaefaa5fe941。独立Context校验完整消息失败、首结果前缀通过；下一turnprovider POST0/receipt无新增，agent_invalid_state/Unpaired tool result。原Gateway关闭dispose后独立替换进程exit0，经公开WS读原run仍aborted/usage={}、pending0；同session新turn仍同配对错误、工具0/POST0。这些沿用B-X08-001相邻边界，不因新增用量P1重复编号。

源码复核：AgentLoop.ts265-288在工具阶段前合并assembled usage；sidecar client683-694优先module final并抑制之前的turn_completed；1366-1380在cancelled且host abort、无完整result/messages时调用abortedResult，1464-1480固定usage={}、turns0；1084-1099将projected terminal写operation ledger。TurnRunner.ts584-607/660-674普通错误兜底为type=error/empty usage，本轮原turn却aborted/无errors，不能直接归因该普通错误兜底。turnSummary projection303-320只合并turn_result，不从model_stream_event补算。源码cancel fallback与所见终态特征一致，但未截取原始module final帧，保留动态分支归属限制，不宣称已证明全部因果或修复。

新增独立P1：权限等待取消后已报告用量被空aborted终态覆盖。与正常allow两调用汇总通过、retry丢首attempt、A-USAGE-001 nativeCost投影和raw receipt结构化缺账分别保留。当前27项全部open，goal active、未通过、未验收。没有provider美元费用/实付证据；ACP和部署环境门禁未重复探测，原未通过状态不变。三轮网络会话、reader及替换进程均terminal，自有SSH/temp由finally清理。

聚焦校验：probe node --check exit0；5个修改文件无行尾空白且均登记--include-usage；34个probe有README入口，40个相对链接存在，P-heading计数27。未运行无关完整套件。

## 2026-10-18 取消原始 sidecar final 与持久 operation ledger 恢复

上一轮已证实真实已报告用量在abort后turn汇总缺失，但未截取原始module final。本轮在既有probe增加--sidecar-terminal：调用生产resolveAgentLoopDeploymentProfile得到默认stdio配置，使用生产createStdioAgentLoopSidecarConnectionFactory/createAgentLoopSidecarRuntimeFactory；仅包裹send/receive，原样转发对象并structuredClone旁录cancel、final和turn_completed帧。通过公开agentLoopFactory注入，未改生产代码、内核或provider响应，无故障注入。其他组合不用该wrapper，原默认路径保留。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-abort --sidecar-terminal --case=allow
```

session31395 exit0，无开发失败。真实Qwen实际POST1/HTTP200，wire usage3494/28/3522；取消前success/complete receipt已append，body与实际POST deepEqual、response全文一致，accountingKeys=[]。requestLogId=5b74ee43-0e78-4817-b497-dfea2715afff，provider requestId=fa926585-fdf5-404b-8c56-a557e3d367c7，logicalCallId=c-real-permission-allow-1:model:1；permissionId=7a080d5c-2839-4a4f-86a8-c97b712f2972，toolCallId=chatcmpl-tool-a023ccfeeeae1368。tool execute0、pending1→0、迟到allow delivered=false。

wrapper先记录send cancel：operationId/runId=c-real-permission-allow-1，requestId=request-d542b240-8e17-4083-92a2-3256a0246b96，reason=c-audit-permission-abort。收到原始final eventType=agent.execute.cancelled，streamId=stream-a909n8x3s6b，sequence19，operationId/requestId同cancel；error与payload.error均仅message=Sidecar module call aborted.，无payload.result/messages。原turn在此final之前没有turn_completed帧。后续同session下一turn另收到failed/sequence0/Unpaired tool result，属于另一operation，不能混作原turn cancelled final。

独立Node直接读取实际原transcript，35entries/read/replay diagnostics=[]，全文不变。sequence25标准usage事件3494/28/3522；sequence32 agent_loop_operation_terminal，operationId/requestId/streamId与原始final逐字段一致，lastAppliedSequence19/outcome=cancelled，但持久result为aborted/aborted_streaming/usage={}/turns0/permissionDenials=[]、无errors，且terminal记录无code/error。startedAt/completedAt同2026-10-18T02:09:48.696Z。唯一turn_result和replay.usage也{}。reader从实际started/accepted/terminal条目构造生产SessionAgentLoopOperationLedger，transcript写接口设为throw，recover原durable operation返回state=terminal/outcome=cancelled/result deepEqual上述空结果，无写盘。证明缺失已进入known operation terminal并会被恢复，不只是Gateway页面或turnSummary reduce错误；该ledger是执行操作账，不等同M13模型attempt settlement。

源码链已动态闭合到client fallback：server callModule486-509受abort signal拒绝SidecarAbortError（文案805-810），catch397-420按controller.signal选择cancelled并只发error payload；client1366-1380因final无result/messages且host signal aborted，调用1464-1480 abortedResult固定空usage/turns0，683-694以module final为权威，1084-1099将projected结果写operation ledger。projectTerminal1560-1574只处理messages/finalMessage，不补usage；Session ledger terminal100-135结构化保存result，recover41-49返回该记录。未截取全部module_call帧，不能据此定位第一次save/apply被取消的具体调用或把重复补偿完整根因也视为已定位。

同轮完整archive仍一call/两error result：seq30 receipt0dd140c9-0f1a-4924-92fa-ad19e73fae10/op6fad6777-98e8-4f2a-8b37-505ac854c8e5，seq31 receiptdbe3724c-0238-48aa-88c2-7adc12390b62/op49b673e1-cfc0-48ea-908e-f0c5a3995e5c；独立配对校验完整失败/首结果前缀通过。下一turn和独立替换Gateway同session新turn在POST前Unpaired tool result，工具0/POST0；替换进程exit0、旧run aborted/usage={}、pending0。沿用相邻B-X08-001和既有取消用量P1，不新编号，27项全open。

HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只修改C目录probe/README/issues/coverage/evidence；本次真实会话、冷reader及替换进程均terminal，SSH/temp已finally清理。无生产/测试/build/dist/部署/commit/push；ACP、部署门禁未重复检查，不改变未通过结论。无provider美元费用或任意crash验收。

聚焦校验：probe node --check exit0；5个修改文件均登记--sidecar-terminal且无行尾空白，34个probe有README入口，40个相对链接目标存在，P-heading27。仅执行本次真实探针与静态文档检查，未跑无关完整套件。

## 2026-10-18 cancel ACK 后两次持久化与未应用边界

上一轮捕获error-only cancelled final与空operation ledger，本轮继续补module-call身份和先后顺序。只扩展既有--sidecar-terminal被动wrapper：记录收到module_call的messageId/module/operation/commitOperationId与tool_result错误摘要，记录host send入口的response.inReplyTo/ok/receipt，及收到的control response。原消息全部原样传递，无gate、延时或错误注入；不从observer生成执行决定或账。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-abort --sidecar-terminal --case=allow
```

首轮session67012 exit0：wire3494/28/3522，receipt5d876eb3-93e3-4d39-9619-7a72d086cdf9；cancel记录index61，两次persist请求65/67、host响应66/68、final69。两条保存分别operationcedf5517-c4a5-4921-9eda-779a116ffb58/receipt5b5bee05-1b6a-43ef-9999-47099b76536f/entryb31c24f9-294a-4c8e-b860-039086d78fa7，以及operation48c333f4-2e25-44f3-bd72-b341bbf2017b/receiptc9b421b3-fd44-4b6b-b74e-935760efdb9f/entrydb9a04ce-3cdc-49f1-9f63-e3fa672fb0dd，均与磁盘sequence30/31相等。这轮未记录cancel ACK，仅凭本地send次序不能严格证明server先处理取消，因此追加控制response采集后复跑；不丢弃首轮记录。

session61263 exit0，无开发失败。真实POST1/HTTP200/wire3494/28/3522；raw receipt8702938b-6414-47ed-8036-1d7044f500eb，provider requestId2ccb6430-a370-47f7-a91c-d46d73cc00f2，logicalCallId=c-real-permission-allow-1:model:1，success/complete/accountingKeys=[]。permission98be8302-331c-408b-8b30-2dbe09b7900f，toolCallId=chatcmpl-tool-b9c34de22b706cdb。两条实际POST/receipt body与response核对仍通过，取消前收据已append、工具execute0。

被动wrapper单一数组顺序（frame index仅是该probe旁录顺序，不是协议sequence或全局时钟）：

| index | 方向 | 事实 |
| --- | --- | --- |
| 63 | receive | capability.execute_batch，messageId=module-call-srydrql5jci |
| 64 | send | cancel-a646e1ac-7761-41e0-bcce-711d1497097f，原operation/run，reason=c-audit-permission-abort |
| 66 | receive | 上述cancel ACK，ok=true/payload.cancelled=true/operationId一致 |
| 67 | receive | context.apply_tool_results，messageId=module-call-dykmdqjtrn |
| 69 | receive | turn.persist_message，module-call-xlb2mjmda4，原toolCallId/Tool execution cancelled |
| 70 | send | 对69的ok=true receipt，confirmation=entries |
| 71 | receive | turn.persist_message，module-call-9txk2duou47，原toolCallId/Model error interrupted tool execution |
| 72 | send | 对71的ok=true receipt，confirmation=entries |
| 73 | receive | 原turn error-only cancelled final，sequence19/Sidecar module call aborted，无result/messages |

第一保存commitOperationId=aa92dd63-0dbb-49dd-be8a-ed7acf9728be，receipt50ce30f5-a3fa-47e8-8883-c57eb786f14f，entry344ad825-d18b-45cf-a9b4-07313b825f7b/sequence30；第二operatione3f958ad-0b2d-4eaf-969d-702c67a9e0dd，receipt061e0a96-f0ab-4989-b26e-be219b8add86，entry9392f681-1900-42c4-bcd2-066fe4ab75ef/sequence31。分别按commitOperationId查实际完整native archive，再逐receiptId/entryId核对，证明不是响应回显或同receipt重放。host send入口记录表示已构造成功收据并调用生产connection.send，不单凭该点宣称sidecar已读取、Promise已resolve或Context已应用；真实持久化由磁盘独立读取建立。

因果收窄：server cancel173-192匹配身份后controller.abort，再发送ACK；因此收到ACK后sidecar后发的两次persist_message进入callModule486-509时signal已aborted。该实现创建pending后立即delete/reject(new SidecarAbortError)，但随后仍await sendForStream，没有发送门禁或等待收据恢复。host dispatchTurn304-307在收到请求后仍commitMessage并返回真实receipt；server139-145只有pending存在才resolve，已删除的等待不会因成功响应复活。hostTurnCallbacks87-92等待callModule后才检查/返回receipt；loopContext.persistLoopMessage133-145在该await成功后才rememberContextCommit，然后applyToolResultMessages45-52才appendLoopContext。故首保存的内核等待已失败、未到remember/apply；TurnFinalizer69-78仍见pending，commitInterruptedToolResults119-126用新的operation再次保存同call，第二等待同样被取消，最终server catch397-420发error-only cancelled final。此链由ACK后请求/两条磁盘commit与源码控制流共同支持，未逐指令观测ContextStore或证明B所有取消路径同根因。

同轮原JSONL35entries，标准usage sequence25为3494/28/3522；operation terminal sequence32/outcomecancelled/lastAppliedSequence19、result aborted/usage={}/turns0，独立生产ledger恢复deepEqual同一空result；唯一turn_result/replay/live/run均{}，read/replay diagnostics=[]/文件不变。执行requestId=request-891f2b2e-b2c7-462b-af70-99d6aa29403c、streamId=stream-d18ym7db7vo，与final/ledger一致。原run aborted/rev11/lastSeq10，pending0/lateallowfalse/tool0；下一turn和替换Gateway仍provider POST0/Unpaired tool result，replacement exit0/旧run aborted usage{}。沿用B-X08-001相邻配对边界及既有取消用量P1，27项全open，不新增问题。

HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；只改C目录probe/README/issues/coverage/evidence。两轮真实会话、独立reader和替换进程均terminal，自有SSH/temp已finally清理。无生产/测试/构建/dist/部署/commit/push修改。ACP/部署门禁没有本轮新证据，仍未通过；operation ledger不是M13模型attempt费用结算，无实付或任意crash证明，goal保持active/未验收。

聚焦校验：probe node --check exit0；5个修改文件无行尾空白，34个probe都有README入口、40个相对链接存在、P-heading27。未运行无关完整套件。

## 2026-10-18 Gateway 内部 retry 的 turn 汇总与 attempt settlement 对照

上一轮取消持久副作用边界为progress，本轮补原先仅standalone Router的真实retry反例至公开Gateway/Session/生产stdio sidecar/Router实链。新增real-gateway-retry-usage-probe.mjs，两个实际POST都转发至jinan40 Qwen3.5-27B；include_usage=true。HTTP proxy完整读取上游，首成功响应移除非空finish_reason choice及[DONE]、保留真实delta/usage，第二响应全文交付；生产streamModel自动生成continuation，非probe手工第二请求。受控buffer/交付变换，不证明自然网络故障、自然流时序或远端取消。Router tokenSaver/autoOrchestrate/transientRetry/zeroUsageRetry关闭、fallback0、模型streamMaxRetries1、标题null、suggestion false。旁录生产stdio send中原accounting响应，不改变帧；raw sink等待已开始append。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
```

开发记录保留：session32226 exit1，receipt目录不存在触发ENOENT，未输出有效两笔receipt证据。加入ENOENT空数组与运行诊断后session41014 exit1：原默认tokenSaver/autoOrchestrate开启，POST400/200、receipt0，run completed/11491/6/11497、settlement单attempt同usage；首次proxy当时未保留非200的content-type/raw body，未记录400原始错误，不能归因空tools、Router或有效成功retry。本轮不据该开发运行新增产品问题。随后显式关闭tokenSaver/autoOrchestrate，并给createLocalGateway.env设置临时PILOTDECK_STORAGE_ROOT，与其他真实Gateway receipt探针一致，得到下方有效证据；两项配置一起变化，不能据对照独立断言400或receipt缺失的单一原因。最终proxy已只在首HTTP200时变换，并保留上游content-type，非200保留原body。

session56067 exit0：实际HTTP200两笔，usage分别11490/6/11496与11563/6/11569；同logicalCallId=c-real-gateway-retry-usage:model:1，raw receipt requestLogId=57ef98f3-3072-471c-a6a2-b29f4bac09ae、3d414e88-7282-46a1-b53b-e888bc733122，attempt1/incomplete/responseComplete=false、attempt2/success/true，accountingKeys均[]。每条requestBody与实际POST deepEqual，receipt.responseBody与交付响应全文相等，各自上游真实usage与receipt frame一致。合计input23053/output12/total23065，live turn_completed、run.result、独立原JSONL turn_result、operation terminal及冷replay都同值，31entries/两usage事件/read+replay diagnostics=[]/文件不变。run completed/revision18/lastSeq17。第二prompt11563与首11490不同，由生产continuation构建，不假定两次输入相同。

同轮sidecar accounting响应invocationId为原logicalCallId、coverage=attempts，但仅1attempt：ef855d6c-fd90-4bbd-a88a-ca9ab35184c1/completed/provider来源usage11563/6/11569，缺首笔11496 tokens；costUsd/knownCostUsd=.0057905000000000005、costSource=built_in_estimate。标准事件和turn总量保留首笔，不表示M13 attempts账已完整；也不能拿总turn用量事后反推扣账。原始receipt仍缺结构化usage/cost/settlement身份，未证明美元实付或跨重启attempt settlement。

补强最终proxy非200行为、独立reader逐usage/diagnostics/operation数量断言后session24950 exit0。两HTTP200，首11490/6/11496，次11563/87/11650，合计23053/93/23146；live/run/turn_result/operation terminal/冷replay全部一致，reader112entries/两usage事件/diagnostics=[]/文件不变。receipt12330e76-548c-4ee0-aa81-733140064800、be91034d-e319-462d-a200-0ec0e9239572，同logicalCallId、两独立requestLogId、attempt1 incomplete/2success、accountingKeys=[]。settlement仍单attempt76c22c7a-0121-4594-8bf6-ae31c203bb47/provider来源11563/87/11650、cost=.005912000000000001/built_in_estimate，遗漏首11496 tokens。run completed/revision99/lastSeq98。

回答质量限制：首有效运行finalMessage为C_GATEWAY_RETRY_OK两次串接；复跑则第一片段后接provider生成的澄清文本。探针不将该内容视为用户任务成功，仅验证真实两次发送、usage和settlement归属；生产completed分类不是语义质量验收。两次上游均实际执行，移除完成标记仅控制consumer看到的结束条件。

结论加强已有retry P1，不新增问题：正常完成的Gateway实链可以持久保留跨内部retry的turn token总量，同时M13 attempt结算仍只保留末次；两种事实必须并列。当前27项全open，goal active/未通过/未验收。HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1，本轮仅C目录新probe及README/issues/coverage/evidence，无生产/测试/build/dist/部署/commit/push修改。四轮exec均terminal，独立reader完成，SSH/proxy/Gateway/temp由finally清理。ACP/部署门禁没有新复跑，保持既有未通过；无任意crash、跨进程模型账恢复或真实美元费用证明。

聚焦校验：新增probe node --check exit0，5个本轮文件无行尾空白，35个probe均有README入口、41个相对链接目标存在、P-heading27。未执行无关完整套件。

## 2026-10-18 显式 invocation sink 与 workspace snapshot 配置的单变量对照

上一轮有效Gateway retry已通过storage env产生收据，但开发阶段仅sink注入时receipt0的归因仍不明确。本轮固定相同probe/Router enabled/tokenSaver与autoOrchestrate关闭/生产stdio wrapper/真实Qwen，追加--sink-only，只从传给createLocalGateway的env去除PILOTDECK_STORAGE_ROOT；默认模式只加回临时storage root。两案都注入同一显式JsonlInvocationLogSink wrapper，新增stageCount/appendCount观测，不改生产代码或请求/响应。临时项目目录不同，生成回答/usage可变，单变量指配置选项，不宣称请求字节或provider结果冻结。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --sink-only
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
```

sink-only session73606 exit0：两次实际HTTP200，上游真实usage11491/6/11497和11564/72/11636，合计23055/78/23133；stageCount0、appendCount0、receiptCount0，无invocations目录时生产未调用sink而非reader遗漏。live/run/原JSONL turn_result/operation terminal/独立冷replay全同总量；reader97entries，两条标准usage分别匹配实际wire，read/replay diagnostics=[]，文件不变。run completed/revision84/lastSeq83。settlement一个attempt7600fe55-6b3b-44fc-b4c0-8f6c326807f1/provider来源11564/72/11636，cost=.005889999999999999/built_in_estimate，仍漏首笔11497 tokens。无收据故不能给两次发送关联durable requestLogId/responseBody，不能把transcript标准usage替代M12 request/response收据。

默认storage env对照session20111 exit0：两次HTTP200，上游11492/6/11498与11565/61/11626，合计23057/67/23124；stageCount2、appendCount2、receiptCount2，两个实际POST body deepEqual收据、delivered response全文相等，上游usage分别与raw frame和标准事件一致。receiptf8c177cc-08dc-4dff-a4af-6d4a68cd5832及2f7a58f6-f5c5-4aef-b2e2-a3fa0b02964f，同logicalCallId=c-real-gateway-retry-usage:model:1，attempt1/incomplete与2/success，accountingKeys=[]。run completed/revision73/lastSeq72，live/run/turn_result/operation terminal/冷replay均总量，reader86entries/diagnostics=[]/文件不变。settlement仍单attempt8e8fb449-6f8c-4748-b4d3-5674be8e31a1/provider来源11565/61/11626、knownCostUsd=.005874000000000001/built_in_estimate，漏首11498 tokens。该对照同时保留已有retry P1，不据sink恢复关闭M13。

源码闭环：createLocalGateway公开选项185-186称host-injected provider request/response audit sink，611-619独立选择options.invocationLogSink，但workspaceIdResolver1013-1015只在workspaceSnapshotRecorder存在时创建。workspaceSnapshot.resolveWorkspaceSnapshotConfig25-35仅从传入env.PILOTDECK_STORAGE_ROOT创建配置；sink-only撤去该项使resolver不存在。Gateway941取workspaceId，1484-1486把身份和sink送Session；sidecar dispatcher modelExecutionContext496-499只从execution读取workspaceId并回填host sink；Router adapter82-86转交两者，RouterRuntime1154以sink&&workspaceId才给ModelRuntime invocation选项。故sink-only未形成invocation，发送照常。Router disabled与enabled共用streamAttempt（passthrough577-641），本轮不把旧差异归为开关原因。scope校验本身有必要，缺口在显式sink与身份装配间静默脱节，不建议为补证猜造workspace ID或从observation反推。

新增独立P1：注入invocation sink因workspace身份依赖snapshot配置被静默跳过。与辅助/M18/public host绕过、append失败、receipt缺结构化账、retry attempt缺账分别记录，当前28项全部open。旧27项为前检查点；不把成功turn与用量持久化视为发送审计完整。仅确认本次主调用装配路径，跨项目/子调用/任意crash/实际美元费用仍未验收；ACP与部署没有本轮新证据。

HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1。两轮exec、独立reader均terminal，自有SSH/proxy/Gateway/temp已finally清理。只改C目录既有probe/README/issues/coverage/evidence，无生产/测试/构建/dist/部署/commit/push修改。goal active，整体未通过/未验收。

聚焦校验：probe node --check exit0；5个本轮文件均登记--sink-only且无行尾空白，35个probe有README入口、41个相对链接目标存在、P-heading28。未运行无关完整套件。

## 2026-10-18 Gateway 内部 retry 取消后的 native 空用量终态

沿用真实Gateway retry probe，追加--abort-retry，与--sink-only互斥。第一笔实际Qwen响应保留真实delta/usage，仍只移除结束标记以触发生产continuation；第二笔实际上游响应已完整读到proxy，暂缓整个响应的下游交付，再通过公开WS abortTurn。观察下游close后才释放gate；第二笔没有被Gateway消费。此为受控buffer/交付时序，不是自然网络故障，也不证明远端计算被中止，第二笔计算在abort前已经完成。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --abort-retry
```

初版session36465 exit0：真实HTTP200/200，第一笔11491/6/11497；取消前stage2/append1，run最终aborted/revision12/lastSeq11/usage={}，原JSONL22entries、标准usage一笔11491/6/11497、turn_result及operation terminal均aborted/turns1/usage={}、diagnostics=[]/文件不变。但当时直接打印完整receipt和pending的约47KB requestBody，工具输出约78k tokens被截断，第二笔上游usage、最终receipt/pending和settlement不足以据该输出确认；保留此限制，不补造数值。随后仅收敛输出为身份/字节/原始usage摘要、保留内部完整body断言，并被动旁录生产stdio module请求/控制ACK/原始final，再有效复跑。

session16155 exit0：两次实际HTTP200，第一笔11491/6/11497，第二笔上游11564/68/11632，proxy可见合计23055/74/23129。该合计仅为上游观测总量，第二笔未交付，不能作为模型消费者必须已知的总量。取消前stage2/append1/receipt1/pending1；首收据f94b86af-43cb-4351-8cdc-fd1a4e1c1e1a，同logicalCallId=c-real-gateway-retry-usage:model:1、attempt1/incomplete/responseComplete=false/httpStatus200/responseBytes1564，raw usage11491/6/11497。第二pending2621d2d1-027a-4f28-954f-029ef926e810、attempt2，仅发送前请求，outcome=success/completedAt=startedAt是stage初始值，不是终态或成功证明；body deepEqual实际第二POST。

公开abort完成，下游连接在gate释放前关闭，最终stage/append/receipt2/2/2、pending=[]。首收据不变，第二同requestLogId形成aborted/responseComplete=false终态，startedAt02:31:48.291Z、completedAt02:31:58.430Z，无responseBody usage、responseBytes/httpStatus未报告；两个accountingKeys均[]。两个最终receipt.requestBody逐笔deepEqual实际POST，首responseBody逐字等于实际交付且usage与wire一致。此次取消终态确实落盘并删除pending，不能沿用其他early-close路径的receipt0/pending1结果；也不能从该空响应收据恢复仅proxy知道的第二笔用量或结算。

host原样settlement仍保留第一笔：invocationId同logicalCallId、coverage=attempts，单attempt dd51662c-2b8c-45c1-9099-2a7a2358f19b/status=cancelled/usageSource=provider/11491/6/11497，costUsd=knownCostUsd=.0057545、costSource=built_in_estimate。该数值不是provider美元费用。此场景未丢掉已观察的首笔M13内存账，缺口转为Loop终态未合并已报告usage；两笔原始收据仍不含结构化settlement身份。

旁录cancel发送messageId=cancel-f8dafee2-265c-4c9f-9e5e-3714fe4781d1，收到匹配ACK，ok=true/payload.cancelled=true。随后close_stream请求及host ok响应；再收到settle_invocation请求messageId=module-call-fyoxhr47n，requestId=model-settle-prepared-z5ualrt0fv-1，host响应inReplyTo同值/ok=true并携带上述原样accounting；之后capture_turn请求及host响应，最终final为protocol sequence11、outcome=cancelled、完整result/messages，result.type=aborted/turns1/usage={}，startedAt02:31:41.816Z、completedAt02:31:58.430Z。execute/final requestId=request-f7b3bff7-1c88-46e9-b8a7-58a076c564b1、operationId=c-real-gateway-retry-usage。本次不是permission路径缺result/messages的error-only final，也不是client abortedResult的turns0 fallback。host send入口成功不证明sidecar等待已resolve。

源码责任边：hostModelInvokerPort148-162调用远端settle_invocation并await；server cancel173-192先controller.abort再ACK，callModule486-509面对已取消signal删除pending并reject，但仍sendForStream，因此ACK后settle请求仍到host并得到accounting，server139-145不再resolve已删除pending。AgentLoop265-288在stream组装后先await settlement，尚未进入取消检查/usage merge便抛错；154-170捕获取消并直接completeAborted。RunFinalization26-34/59-72只读取run.state.usage，初始值在Loop444为空，故完整native final也为空。streamModelResponse已组装首笔模型事件，但该assembled尚未并入run state。未进入completeAbortedResponse，其23-36安全文本persist之后才merge是相邻风险分支，不作为本次直接原因。

公开live turn_completed/finishReason=aborted_streaming、run aborted/revision12/lastSeq11/usage={}；独立Node直接readTranscript同一原JSONL22entries，唯一标准usage事件11491/6/11497，唯一turn_result、唯一operation terminal均与native结果同空usage/turns1，冷replayUsage={}；read/replay diagnostics=[]，读取前后文件相同。首笔原始usage未丢，终态汇总消失不依赖permission工具配对错误。该独立reader未替换Gateway或运行模型attempt ledger恢复，不宣称完整跨重启结算验收。

结论扩展现有“取消后已报告用量被空aborted终态覆盖”P1至native Loop路径，不新增P-heading，28项全部open。permission fallback与native settle中断分别保留控制流及owner，不能用重启重算transcript或raw audit来补造权威结算。HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1，goal active、未通过/未验收；ACP、部署门禁无本轮新证据。仅C目录probe/README/issues/coverage/evidence改动，无生产/测试/构建/dist/部署/commit/push修改，两轮进程均terminal，自有SSH/proxy/Gateway/temp已finally清理。

聚焦校验：最终probe node --check exit0；5个修改文件都有--abort-retry登记且无行尾空白，35个probe均有README入口、41个相对链接存在、P-heading28。有效实测后仅将最终输出expectedUsage更名为upstreamUsageTotal、减少取消前无关frame打印，避免把proxy可见第二笔误标为consumer预期用量；未据输出改名重复真实请求，未运行无关完整套件。

## 2026-10-18 native retry 取消的 operation ledger 恢复与替换 Gateway 下一 turn

上一轮补native空终态为有效progress；本轮继续同一缺陷的恢复边界。现有retry probe追加--reopen-after-abort（要求--abort-retry），独立reader用生产SessionAgentLoopOperationLedger从原始transcript.restore/recover，写接口直接throw以禁止reader产生持久副作用；恢复结果deepEqual原operation terminal。随后正常关闭原WS/Gateway/sidecar，在独立Node进程以同projectRoot/pilotHome/config和显式JsonlInvocationLogSink启动替换Gateway，通过公开WS读旧run、列permissions，再提交同session下一turn，保留真实proxy/SSH供请求。非SIGKILL、非crash、非模型费用账恢复；不改生产代码。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --abort-retry --reopen-after-abort
```

session17980 exit0：取消前两次实际HTTP200，首usage11490/6/11496已交付并写原始receipt/标准event，第二上游11563/20/11583仅到proxy，未交付Gateway；proxy总量23053/26/23079不标为consumer已知。首收据4e0470c8-2629-423d-8115-31880abaf7ae，attempt1/incomplete/http200/responseBytes1564；第二625809d4-b251-460e-8b44-dd348bf63b12，attempt2先pending、取消后aborted/responseComplete=false/no raw usage。最终stage/append/receipt2/2/2、pending0，body逐笔匹配，首交付response全文匹配。host settlement单cancelled attempt2f9d1586-035a-476e-99fa-3115b6af7d04/provider来源11490/6/11496，built_in_estimate knownCostUsd=.0057540000000000004，非实际美元扣费。

原始stdio旁录52摘要，cancel index42，匹配ACK后close_stream、settle_invocation（module-call-d49p04h8f0o/model-settle-prepared-1tv80tzt9l4-1）、host ok响应、capture_turn、完整final；sequence11/outcomecancelled/result aborted/turns1/usage={}/hasMessages=true。final requestId=request-18a7e0af-4454-4338-8484-8ae21a89bdcf，operationId=c-real-gateway-retry-usage。原run aborted/revision12/lastSeq11，原JSONL22entries/read+replay diagnostics=[]/文件不变，唯一标准usage11490/6/11496，turn_result和operation terminal同空。独立ledger.recover为state=terminal/outcome=cancelled，result与原terminal逐字段deepEqual（turns1、startedAt02:36:26.970Z、completedAt02:36:33.176Z、usage={}）；不从模型标准event重算已知结果，恢复并未纠正用量缺失。

替换进程exit0：公开oldRun仍aborted/revision12/lastSeq11/usage={}、pendingPermissions0。新run c-real-gateway-retry-usage-cold-reopen正常completed/revision12/lastSeq11，无error事件；实际仅新增一个HTTP200，上游usage11509/6/11515，与live turn_completed、run.result、第二turn_result、raw receipt和replay全部一致。新收据c68811c0-7af8-40a5-8785-54ded85ef2a7、logicalCallId=c-real-gateway-retry-usage-cold-reopen:model:1、attempt1/success/responseComplete=true/http200/responseBytes1817；实际POST body deepEqual、交付response全文相等、raw usage相同、accountingKeys=[]。最终三条raw收据，pending0；新final文本C_RETRY_REOPEN_OK，未执行工具。

新turn后旧run与新turn前deepEqual，旧空用量不因后续成功被更新。原JSONL44entries，read/replay diagnostics=[]；两笔标准usage旧11490/6/11496、新11509/6/11515均保留，而两条turn_result分别空与新11515，replayUsage=11509/6/11515，少掉已经交付且标准保存的旧11496（两笔已交付标准总量22999/12/23011）。不能把仅proxy可见第二retry的11583再计入已知缺口。替换进程读盘是在新turn持久化后，未作文件不变断言；前置只读reader已独立验证不写。

结果收窄：native无工具retry取消不必然导致session配对损坏，独立替换Gateway仍能继续真实turn；但旧已报告usage缺失跨进程及后续turn保留。与permission abort Unpaired下一turn失败并列，不以该正向控制关闭取消用量P1、M13 durable accounting、ACP或部署。生产sessionOperationLedger39-48从restored terminal返回resolution、188-238 restore保留原terminal、315-322只克隆result；projection303-320只合并turn_result的usage，符合观测。这里只恢复sidecar执行operation，不是逐provider attempt的持久结算。

HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1，当前28项全部open，goal active/未通过/未验收。仅更新C目录probe/README/issues/coverage/evidence；主进程、独立reader、替换Gateway均terminal，自有SSH/proxy/sidecar/temp finally清理。无生产/测试/build/dist/部署/commit/push修改；ACP/部署未重复无变化的阻塞检查。

聚焦校验：probe node --check exit0，5个修改文件均登记--reopen-after-abort且无行尾空白，35个probe有README入口、41个相对链接目标存在、28个P-heading。实测后仅增加对已输出cancelled recovery、下一turn live/标准usage同值的断言，语法复验通过；未因断言补强重复真实请求，未跑无关完整套件。

## 2026-10-18 Gateway 真实缺 usage 与估算 settlement 的持久结果对照

上一轮operation恢复和冷重开为有效progress，本轮补M13/X05缺usage门禁。沿用相同公开Gateway/Session/生产stdio sidecar/Router/真实Qwen内部retry探针，追加--no-usage，只省略provider extraBody.stream_options.include_usage。保留storage、显式sink、Router enabled、tokenSaver/autoOrchestrate off、首交付受控移除finish_reason/[DONE]以触发真实continuation、次响应原样交付；不从响应删usage。该模式与abort/sink-only互斥，非自然断流或provider能力上限证明。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --no-usage
```

session69699 exit0：实际POST2、HTTP200/200、两个请求stream_options均缺省；两份实际原始上游SSE均没有usage frame，交付响应/raw receipt同样无usage，标准usage事件0。stage/append/receipt2/2/2，第一收据48acb7b6-017d-44c8-b42c-1d0adeda6f5e、attempt1/incomplete/responseComplete=false，第二412e0eef-3348-4fdd-92aa-e728e32ef8a1、attempt2/success/true；同logicalCallId=c-real-gateway-retry-usage:model:1，各requestBody与实际POST deepEqual、responseBody与实际交付全文相等，accountingKeys=[]。这次没有任何已报告token总量可供相加；不把空usage解释为0，也不从字符数推断provider扣费。

原样sidecar accounting响应coverage=attempts、仅单attempt714e1899-b866-4961-9cc5-ce22d9aae534/provider audit/model Qwen3.5-27B/statuscompleted/usageSourceestimated，input15/output33/total48，costUsd=knownCostUsd=.000057/costSourcebuilt_in_estimate。两次真实发送仍只有一个Router attempt，沿用既有粒度缺口；此例无真实usage基准，不能量化少记的真实tokens或金额，也不能称该估算只对应末次实际发送。Router finally计一个外层attempt，输入估算使用外层attemptRequest.messages，输出估算使用该外层聚合事件；与已报告usage只取最后一笔的路径不同。

live turn_completed/finishReasoncompleted、run completed/revision43/lastSeq42/usage={}。独立Node直接readTranscript原JSONL54entries，read/replay diagnostics=[]/读取前后文件不变；usageEvents=[]，唯一turn_result和operation terminal为success/turns1/usage={}。生产SessionAgentLoopOperationLedger从原条目恢复state=terminal/outcomecompleted、result deepEqual原operation terminal；冷replayUsage={}。known completed是执行终态已知，不表示模型成本已知。输出finalMessage为marker后接澄清文本，不视为语义任务成功；本轮只验调用/用量边界。

源码：RouterRuntime774-800缺provider usage时调用tokenMeter估算并标usageSourceestimated/costSource；RouterTokenMeter15-24使用countMessagesTokens/countResponseTokens，countTokens工具只读canonical messages内容与输出delta，未读request.systemPrompt/tools，本轮不以15估算值推断真实prompt token误差。RouterRuntime968-975的fallback finalUsage只传usageObserver.observeSessionUsage，不yield模型usage事件；streamAttempt1137-1219仍转发实际provider事件。routerModelInvokerAdapter28-32/71-79把attempt账保存在prepared/invocation内存映射，accountingModelInvokerPort49-70保留native账，sidecar dispatcher91-98返回并缓存settlement；Loop模型事件/turn usage与该账独立。AgentTranscriptProjections303-320只聚合turn_result，operation ledger只恢复原result，故冷replay仍空。两条raw receipt没有结构化估算/来源/settlement身份；此轮未扫描所有其他存储、未做完整模型attempt账恢复，不声称所有可能后端都不保存。

结论是缺usage的负向对照：与取消时已报告首笔被空终态覆盖分别登记；空provider用量不应变成已知零，带estimated标签的内存估算也不等于实付或完整持久账。补强既有M13持久结算和retry粒度门禁，不新增问题，28项全部open，goal active/未通过/未验收。HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1，仅C目录probe/README/issues/coverage/evidence更新；真实进程与独立reader均terminal，自有SSH/proxy/Gateway/sidecar/temp finally清理，无生产/测试/build/dist/部署/commit/push修改，ACP/部署无本轮新证据。

聚焦校验：最终probe node --check exit0，5个修改文件均有--no-usage登记且无行尾空白，35个probe均有README入口、41个相对链接目标存在、P-heading28。未运行无关完整套件或重复无变化的部署探测。

## 2026-10-18 permission reconnect 的 wire usage、raw receipt、SDK 游标和冷重放联验

上一轮真实缺usage为progress。本轮复核reconnect历史归因，发现probe/coverage已修正合法工具content返回值、durable modelRequests计数与recursive收据扫描，但README仍留旧failed/no-second-request段落。本轮明确标为撤回，不删除原始运行历史。进一步在既有ws-permission-reconnect-probe追加--include-usage：provider配置include_usage=true，HTTP proxy原样转发/旁录真实POST与响应，显式JsonlInvocationLogSink等待append，标题null/suggestionfalse；无生产代码或测试修改。与--sdk-observation合用，把同进程权限重连的用量接到公开SDK显式游标及独立原JSONL reader，不把query当自动流重挂。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs --sdk-observation --include-usage
```

session13713 exit0：真实Qwen3.5-27B、Router disabled、生产Gateway/Session默认stdio sidecar；首WebSocket在permission_request b2883fee-c9bc-42b4-ad3d-e746bc77411c后关闭，原submit流报client_stream_error。firstBinding connectionabf493ce-c043-4ae9-9623-0bc4723381b0/generation1，second7d08eeec-6440-418e-baae-1d0d32c38c22/generation2；公开reconnectInteraction返回reconnected/requestCount1、同requestId，currentBinding为second。旧binding direct decision delivered=false，新WS decision delivered=true；audit_tool执行一次（value=user-requested-audit），durable model_request_started=2，run completed/revision55/lastSeq54。

两次实际POST/HTTP200，stream_options.include_usage=true。首receipt0bb025fc-1494-4534-a6cc-4e2a2ac456f2/logicalCallId=c-ws-permission-reconnect-run:model:1，raw usage3487/30/3517、responseBytes4703；次b4b8c9a7-0742-49d2-9387-4160137977bd/model:2，3537/41/3578、responseBytes9686。每份实际POST原字符串唯一匹配receipt.requestBody、receipt.responseBody与透明转发响应全文相等，均success/responseComplete=true，accountingKeys=[]。因此有两笔原始用量却无receipt结构化usage/nativeCost/costUsd/settlement身份；不把raw解析等同M13费用账恢复，无美元费用/实付证明。

用量总input7024/output71/total7095，durable run_events的turn_completed、run.result均同值。SDK使用自己的第三个WS，reattach/get为running，prefixSeq7，在permission决策前启动observe(afterSeq,limit2)；47条后续事件seq8..54严格连续、无gap、deepEqual直接runEvents同一tail，38个非空page、20次空poll，observedWhileRunning=true；末事件turn_completed usage同总量，finalCursor54=run.lastSeq，完成后再observe为空。SDK runs.get最后completed，但scoped runs.result仍run_not_found/Run c-ws-permission-reconnect-run is not registered，沿用E-05，不新增C问题或宣称SDK完整通过。page计数来自本轮输出逐页，连续性与tail相等由probe断言。

独立Node直接readTranscript同一原JSONL86entries，read/replay diagnostics=[]，读取前后文件相同。两条model_stream_event.usage逐笔匹配wire；唯一turn_result/operation terminal、replayUsage均7024/71/7095。该reader并未替换Gateway进程或恢复模型费用账；仅证明本次完整正常重连turn token持久投影一致。原socket终止与后端继续/显式游标恢复分别记录，不能把客户端流关闭推断成执行失败。

源码边界复读GatewayWsConnection125-157的submit遍历/事件发送和450-480的reconnect_interaction nextBinding装配；既有SDK observe/reattach只读durable run，不自动转移原submit stream。未从本次token正向结果推断M11 opaque provenance、M17 unknown/cleanup、ACP bridge、跨进程pending permission或逐attempt durable settlement通过。真实provider取消与冷恢复沿用前节反例，不因本次成功重连关闭。当前28项全部open、goal active/未通过/未验收，HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1；只更新C目录既有probe/README/issues/coverage/evidence，真实主进程/独立reader terminal、finally清理自有SSH/proxy/Gateway/sidecar/temp，无生产/测试/build/dist/部署/commit/push修改；部署无本轮新证据。

聚焦校验：ws-permission-reconnect-probe node --check exit0，5个修改文件无行尾空白，35个probe均有README入口、41个相对链接目标存在、28个P-heading。完整真实联验exit0后未重复模型请求或跑无关完整套件。

## 2026-10-18 真实 provider retry 中杀 sidecar：unknown 与普通 Gateway 结果并存

上一轮reconnect usage联验为progress。本轮延伸M17/X12真实中断：现有retry probe增加独立--kill-retry模式，与abort/no-usage/sink-only/reopen互斥。首真实响应仍只移除完成标记、保留真实delta/usage触发生产continuation；第二实际Qwen HTTP200响应完整到proxy后暂缓全部下游交付。读取生产stdio factory返回连接的TypeScript private child运行时引用，仅终止本probe创建的子进程，不按名称/PID扫描其他进程；在kill前附加exit/error监听，SIGKILL后确认code=null/signal=SIGKILL再释放第二响应。Gateway和Router宿主继续运行，无公开abortTurn。受控buffer/完成标记变换和进程kill，不是自然故障，也不证明远端计算停止（第二上游已完成）。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --kill-retry
```

首运行session44098 exit0：实际HTTP200/200、首11491/6/11497、次上游11564/80/11644。首receipt1db576cb-4aae-49ad-9d3c-df967ddf146b/incomplete，第二pendingbf249c48-ef13-4126-908d-17b829d1979f；SIGKILL真实确认，无sidecar final。原JSONL24entries，operation result_unknown/TRANSPORT_INTERRUPTED、lastAppliedSequence9、request-01798ded-4fb9-4d99-ba1b-b2ccc358c11d；独立生产ledger恢复result_unknown，但公开run completed/revision14/lastSeq13/model_error、usage={}，普通agent_invalid_state/Sidecar stdin is not writable被保存为turn_result error/turns0。首标准usage11497仍在、replay空、diagnostics=[]/文件不变。该版只在公开终态时读raw状态，尚不足以确认Gateway dispose后的清理；随后补该观测并复跑，未把早期快照泛化为最终状态。

补强session28095 exit0：两次真实HTTP200，首11491/6/11497，次上游11564/61/11625；kill前stage2/append1、首receiptbdd8cc30-fd4a-4c33-b376-b953c3f8d15f，同logicalCallId=c-real-gateway-retry-usage:model:1/attempt1/incomplete/responseComplete=false/http200/responseBytes1564。第二pendingea399d3c-2c94-47f8-8c5b-8b82a7e1c79a、attempt2、requestBytes46911；outcome=success/completedAt=startedAt是stage初始值，不能当终态。两个upstream在kill前已完成，实际child exit code=null/signalSIGKILL，之后释放第二响应，无第三次POST。首实际POST body与receipt deepEqual、首交付response全文匹配；第二pending有请求但无response/usage。

原sidecar final0/settlement响应0；公开submit未抛client error，而收到agent_status turn_failed、error agent_invalid_state/Sidecar stdin is not writable、最后turn_completed/finishReasonmodel_error/usage={}。run statecompleted/revision14/lastSeq13，不表示成功回答。独立Node直接readTranscript原JSONL24entries、read/replay diagnostics=[]/文件不变；唯一标准usage11491/6/11497，唯一turn_result typeerror/turns0/usage={}，错误同transport文案。唯一operation terminal outcome=result_unknown/codeTRANSPORT_INTERRUPTED、lastAppliedSequence9、requestId=request-cff8facd-d117-47bc-b5da-0dbccfff07be；没有result。独立生产SessionAgentLoopOperationLedger恢复state=result_unknown、同operation/request/stream-pk1hmkrf2e/lastAppliedSequence9，replayUsage={}。执行operation unknown与普通持久turn结果并存，非仅UI显示错误。

本轮在run/reader结果之后显式await local.dispose，再await已开始append：stage2/append1、receipt1、第二pending1、settlements=[]保持。首raw usage11497保留，第二pending仍无raw response/usage/accounting字段，未产生cancelled/incomplete终态收据。只能确认本次dispose完成后的实际状态，不推断永远无后台任务或任意其他后端未记录；独立reader只恢复执行operation，不是M13模型费用恢复。不同于公开abort模式的receipt2/pending0，两条路径不能互相替代验收。

源码因果：host model stream_next完成后，client sendModuleResponse1123-1135向已死stdio发送；stdio send87-101检测stdin不可写抛普通Error。client704-736 catch在accepted stream存在时调用reconcileTransportInterruption1021-1037，reconcileUnknownTerminal1040-1055先写operation.resultUnknown，再因无known resolution抛AgentLoopResultUnknownError。但外层catch吞掉该typed error并throw原transport error；TurnRunner320-329仅对isUnknownExecutionResult924-927保留fail-closed，否则生成普通error result和turn_failed，最终持久化。故真实accepted中断确实保留了ledger unknown，却未保留跨TurnRunner的未知语义。无sidecar final，不能把结果归为native Loop或client cancelled fallback。stdout EOF本身未必成为本次最先抛出的错误，本次以response send失败文案为准。

加强已有“sidecar unknown失败在TurnRunner边界被降级为普通error”P1，及early-close/pending/持久账门禁，不新增编号，当前28项全部open。无工具执行、副作用恢复、任意网络断线、无限期不重发、完整Gateway替换或ACP/部署验收；不得因SIGKILL与真实provider存在概括全crash矩阵。HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1，goal active/未通过/未验收；只更新C目录probe/README/issues/coverage/evidence，无生产/测试/build/dist/部署/commit/push修改，两轮主进程/独立reader terminal，自有sidecar已退出、SSH/proxy/Gateway/temp由finally清理。

聚焦校验：最终probe node --check exit0，5个修改文件均有--kill-retry登记且无行尾空白，35个probe有README入口、41个相对链接存在、P-heading28。补强运行已验证unknown/error并存及dispose后状态；之后只把已输出的receipt/pending/settlement及首response匹配事实加入断言，未重复模型请求，未跑无关完整套件。

## 2026-10-18 sidecar unknown 后替换 Gateway 的同 run 防重发与终态保留

上一轮真实sidecar kill反例为progress。本轮继续同一unknown的恢复边界，retry probe追加--reopen-after-kill（要求--kill-retry）。先复现自有sidecar SIGKILL及公开普通error/ledger unknown，await Gateway dispose，再关闭原WS/server。在独立Node进程以同projectRoot/pilotHome/config重开Gateway，公开WS读旧run/events；相同runId和全部原执行字段重新submitTurn，再同runId改message提交，最后比较run/events/transcript并用生产SessionAgentLoopOperationLedger恢复底层operation。原proxy/SSH保持供请求计数；不启动新runId或修改真实生产数据，不改生产代码。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --kill-retry --reopen-after-kill
```

session80795 exit0：kill前两次实际HTTP200，上游首11492/6/11498、次11565/64/11629，第二完整到proxy后暂缓交付。自有stdio sidecar exit code=null/signalSIGKILL后释放响应，无第三次POST、无sidecar final/settlement。首receipt0992437b-5bb3-4e1a-92c7-700a4f8a2458，同logicalCallId=c-real-gateway-retry-usage:model:1/attempt1/incomplete/responseComplete=false/http200/responseBytes1564，首body/交付response匹配；第二pending4f25f9be-ea39-4ed0-a9dc-1cd5bd5d2a19/attempt2/no response usage。Gateway dispose后stage/append/receipt2/1/1、pending1、settlement0保持。

原run completed/revision14/lastSeq13/finishReasonmodel_error/usage={}；原JSONL24entries，标准usage11492/6/11498保留，唯一turn_result error/turns0/usage={}，agent_invalid_state/Sidecar stdin is not writable。唯一operation terminal为result_unknown/TRANSPORT_INTERRUPTED、request-dea8ff58-cf18-4d3f-a849-f0c86f5a7893、stream-ogtv3rkj2e9/lastAppliedSequence9，无result；独立生产ledger.recover保持unknown。前置reader read/replay diagnostics=[]/文件不变、replayUsage={}。这是重复验证前节真实中断边界，不新增问题。

独立替换进程exit0：旧run与原run逐字段deepEqual，仍completed/revision14/lastSeq13/model_error/usage={}。相同提交通过新WS返回13条原events，逐事件deepEqual原runEvents的event数组，含原assistant_text_delta、agent_invalid_state error和最后turn_completed/model_error，不是新模型调用。改message的同run提交仅一条error/codeconflict/recoverabletrue，文案Run c-real-gateway-retry-usage already exists with different request material。两次submit后run/events与前值deepEqual；新增provider POST0（原共2），原receipt数组与pending数组前后deepEqual，原JSONL字节不变/24entries/readDiagnostics=[]，ledger再次恢复result_unknown/同operation/request/binding/sequence。

源码：InProcessGateway892-901在模型/Session admission前调用runRegistry.accept；duplicate直接读取并yield持久events，然后return。RunRegistry213-219对相同scope/runId按requestMaterial判同，异内容conflict；serializeRunRequestMaterial3077-3094排除interactionBinding等连接元数据，因此新WS可以重放同请求。RunRegistry249-258将turn_completed/model_error归为completed（不是成功回答），initialize163-175/markOrphansInterrupted290-300只转换accepted/running，不检查已completed对应的Session operation unknown。故冷重开继续保留两套终态分歧，同run submit未触达sidecar recover/reconcile分支，不能把防重发归为该分支已通过。

结论分开：本次相同run幂等重放与异内容conflict局部通过，没有再次发送provider；底层unknown未被reconcile、公开普通终态未被纠正，首已报告11498 tokens仍未进turn汇总，第二pending/逐attempt费用账未恢复。禁止据此推断新runId重做安全、所有unknown阶段防重、任意crash或无限期无请求；这次原Gateway正常关闭重开，SIGKILL仅针对sidecar。沿用既有M17 unknown降级/early-close/M13持久账门禁，28项全open，goal active/未通过/未验收。ACP/部署无本轮新证据。HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1；只更新C目录既有probe/README/issues/coverage/evidence，无生产/测试/build/dist/部署/commit/push修改，主进程/独立reader/替换Gateway均terminal，自有SSH/proxy/Gateway/sidecar/temp finally清理。

聚焦校验：最终probe node --check exit0，5个修改文件有--reopen-after-kill登记且无行尾空白，35个probe均有README入口、41个相对链接目标存在、P-heading28。实测exit0后仅压缩重复events的打印摘要，完整对象继续用于deepEqual，不改变执行/断言逻辑，未重复真实请求或运行无关完整套件。

## 2026-10-18 ACP 目标契约逐项缺口与负向探针证据修正

本轮继续ACP门禁，先核对HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。读取仓库acp-integration-contract.zh.md全部142行、既有wiring/method-matrix/permission-direction探针、实际sidecar CLI与Gateway Port相关声明，新增acp-acceptance-gaps.md。不重新运行无变化的ACP负向探针、provider请求或部署探测；本轮没有新的运行验收结果，也没有读取当前在线ACP规范，规范版本仍是契约中日期标记的基线。

入口事实：package.json21-24只有pilotdeck与pilotdeck-agent-loop-sidecar；src/cli/pilotdeck-agent-loop-sidecar.ts28-38直接new AgentLoopSidecarServer(factory)，默认serve()、可选TCP。src/cli/index.ts1-6只导出server与createLocalGateway。Gateway protocol types183/189有canPrompt/canElicit，1449-1483有submitTurn、可选runGet/runEvents/runReattach、abortTurn返回Promise<void>、new/resume/setMcpServers，1546有permissionDecide、1570有readSessionMessages；这些是可映射的Port，不证明已有ACP adapter。

证据修正：wiring的runtimeAdapter仅按命中文件路径含acp推断，stdioEntrypoint按bin名含acp，dependency按特定名称匹配；三个false并非完整符号/调用图证明，不能排除另名或手写实现。本次未实现结论结合契约明确状态和实际CLI装配，禁止单独依赖启发式输出。

method-matrix使用PassThrough直调source-TS serve，并未启动正式CLI或标准ACP client。其session/cancel带id，与契约41行无id notification不同；session/update带id且client→agent，和42行agent→client notification不同。initialize/new/prompt也没有成功协商或建立session。因此既有5/5 INVALID_KIND仅证明Module Protocol入口拒绝给定输入，不能写成标准ACP生命周期处理已被完整测试。permission-direction反向发送agent→client请求，源码已自注限制；无agent发起→client selected/cancelled→permissionDecide→tool终态往返证据。原始probe与原始历史输出不改、不删除；coverage对应结论已收窄。

逐项表覆盖入口/初始化、session绑定回滚、prompt输入/唯一提交/并发、update/tool投影、权限往返、cancel确认、failed/unknown/断连、load/resume、session MCP、可选能力、停止排空11类门禁。已有Gateway合法权限/同进程rebind/SDK游标/冷读是局部对照；sidecar SIGKILL导致ledger unknown与公开model_error并存直接限制未来ACP成功映射，同run防重发发生在RunRegistry，不能移记为ACP或sidecar reconciliation通过。MCP namespace/发现回滚/schema固定/跨重启配置核对等仍是目标政策，setMcpServers存在不证明实现。

README较早的allow undefined.map/gateway_submit_failed、默认无usage和“标准方法”段落添加统一历史边界：非法fixture归因已撤回，合法三分支正向控制及include_usage后续证据以顶部为准。原始历史保留，不能据此关闭或新增问题。当前28项全部open，goal active/未通过/未验收。只写C目录新缺口表及README/coverage/evidence，无生产/测试/probe/build/dist/部署/commit/push修改；无本轮后台进程。

聚焦校验exit0：本轮4个文档无行尾空白；README全部42个相对链接目标存在，35个mjs probe都有README入口，issues仍28个P-heading，README/coverage均登记新缺口表。C目录为既有untracked审计目录，git diff --stat不呈现其内容，不以空diff当作未修改证明；本轮未改可执行文件，未运行无关套件。

## 2026-10-18 真实 provider 用量已保存后，独立新 Router 端口的旧结算查询

上一轮ACP证据边界修正为progress。本轮回到M13，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。先读Router adapter、accounting wrapper、dispatcher账缓存和InvocationLogRecord字段，再扩展既有real-router-settlement-receipt-probe.mjs，增加--settlement-restart（要求--include-usage，与其他settlement模式互斥）。本轮只验证正常单次调用的冷查询基线；取消和中断的恢复不能由此推断。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --settlement-restart
```

session38899 exit0，Node22.23.3，SSH转发jinan40实际Qwen3.5-27B，原生产ModelRuntime/Router/RouterModelInvokerPort请求stream_options.include_usage=true。providerFetchCalls1、sink stage/append1/1；request_started/message_start、七条text_delta、message_end、usage。raw receipt SSE usage为prompt_tokens23/completion_tokens8/total_tokens31，标准usage23/8/31；原端口settleInvocation返回invocationId=c-router-settlement:model:1、coverageattempts、一条attempt2967a098-32c5-4fd1-ab61-4788bb076508，completed/usageSourceprovider/23/8/31，costSourcebuilt_in_estimate，costUsd与knownCostUsd均0.000023500000000000002。成本是本地估算，不是provider美元账单或实付。

唯一receipt requestLogId3b2739b1-1657-4200-b906-3920ae61595f/logicalCallId=c-router-settlement:model:1/attempt1/outcomesuccess/responseCompletetrue，accountingKeys=[]。raw SSE usage、标准事件和原内存账同值是正向控制；durable receipt仍无结构化usage/nativeCost/costUsd/settlementId。此模式未加透明HTTP proxy，所谓raw用量来自实际生产收据responseBody，不声称另有独立wire抓包。

等待append落盘后启动独立Node进程，传入同临时root/receiptPath、同model/router配置、request、context原身份及序列化prepared；不传内存账快照，不补写账。新进程创建生产ModelRuntime、Router、RouterModelInvokerPort及同root JsonlInvocationLogSink，先fresh prepare同请求，再分别用serialized-original-prepared和fresh-prepare-same-request调用settleInvocation。两次invocationId均c-router-settlement:model:1，均抛Model invocation must be closed before settlement。新进程fetchCalls0/stageCalls0/appendCalls0、exit0，收据字节前后相同；独立解析rawUsage仍23/8/31，requestLogId/logicalCallId与原receipt/settlement一致。父进程fetch仍1，收据也未因新sink构造或查询而变化。

源码：routerModelInvokerAdapter28-32的attempts为prepared对象键WeakMap，stream71-79将Router callback收集到该实例records。accountingModelInvokerPort10的snapshots也是prepared对象键WeakMap，49-70在stream finally生成/保存快照，77-80的settle只查快照，没有读取invocation sink的路径。新对象身份缺失不是本实验唯一因素：fresh prepare对象也从未stream，没有任何本地结算快照；错误准确描述当前实例状态，但不表达旧调用已完成事实。sidecarDefaultModuleDispatcher68-71另有settled/preparations/modelStreams Map，89-98只查本dispatcher缓存/当前prepared，227-232 dispose清空；本轮只读此源码，未声称执行了dispatcher重启。InvocationLogRecord44-77保存原始请求/响应与outcome，没有attemptId、structured accounting或restore入口。

范围：这是新生产端口不能直接取回旧结算的动态对照，不是调用已实现settlement restore API后失败，也不是Gateway/stdio/TCP重启、原进程崩溃、取消、retry或所有后端无账证明。原进程在独立查询期间仍存在，子进程不共享它的WeakMap；不据此推断远端服务状态。raw usage可读不等于可以从日志补造扣账，本轮不修复或reconcile任何账。沿用既有M13持久结算门禁，不新增P-heading，28项全open，goal active/未通过/未验收。

仅更新C目录既有probe/README/issues/coverage/evidence，无生产/测试/build/dist/部署/commit/push修改。主进程与独立子进程均terminal，Router shutdown、自有SSH退出及临时目录删除已走finally；ACP/部署本轮无新运行证据。

聚焦校验：最终probe node --check exit0；5个修改文件均登记--settlement-restart且无行尾空白，README42个相对链接目标存在、35个probe均有入口，P-heading28。HEAD复核不变；未重复真实请求或运行无关全套测试。

## 2026-10-18 非流式 complete 请求重试：两次真实发送、单 Router attempt 和首笔用量可见边界

上一轮新端口冷查询为progress。本轮核对M12 provider request身份与M13 Router attempt身份，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。读RouterRuntime744-800/1150-1172、streamModel complete78-165及非流式stream入口175-187、beginInvocation909-955/finishInvocation957-1003。既有关闭条件包含nonstream retry，但既有真实probe只覆盖stream continuation；本轮扩展既有real-router-internal-retry-settlement-probe.mjs，独立--nonstream-request-retry模式，与--reported-usage-retry互斥。

模式：request.stream=false使生产streamModel进入complete；provider requestMaxRetries1/streamMaxRetries0/initialDelay0，Router transient/zero/fallback仍禁用。fetch wrapper两次都真实转发Qwen并读完整JSON；首HTTP200响应及usage只留在wrapper旁录，然后抛TypeError(fetch failed)，使生产complete的request catch重试，第二HTTP200原文交给ModelRuntime。不是stub模型响应、自然网络故障或远端取消；wrapper首response未传给运行时，首usage不能假称ModelRuntime已收到。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs --nonstream-request-retry
```

首轮session51879 exit1：日志确认complete retry fetch failed attempt1/1 delay0；断言把usage对象与只含三个token字段的对象deepEqual，而实际含cacheReadTokens/cacheWriteTokens/nativeCost=undefined，造成probe错误，输出实际第二用量21/6/27。未输出完整summary，不补造首usage或receipt身份；该轮发生真实请求但不能计产品门禁失败。改为逐字段比较input/output/total，未改产品或模型逻辑。失败进程已terminal、SSH/temp finally清理。

修正后session14584 exit0，Node22.23.3：actualProviderPosts2/statuses200/200，两个实际request body deepEqual、streamfalse。wrapper上游usage两笔均prompt21/completion6/total27；首完整响应未交付。生产标准events为request_started/message_start/text_delta/usage/message_end，仅一个usage21/6/27。这和stream continuation两笔usage均交付不同，不能把总54与运行时27的差额直接称已报告usage丢失。

同logicalCallId=c-router-retry:model:1的两条真实收据：首requestLogId1db5652b-dec3-47be-9094-0c1882e5a52a/requestId989c315d-ea68-46cd-94de-35fcb0bd3ffb/attempt1/outcometransport_error/responseCompletefalse，无responseBody/httpStatus/responseBytes及usage；次requestLogId091ccd72-15d2-4586-88dc-003e138b27df/requestId5980cdf3-15cb-49e9-8386-5eeb7139e49e/attempt2/success/responseCompletetrue/http200/responseBytes582，raw body逐字匹配第二实际响应。两request body逐笔匹配实际发送，两条均无结构化usage/nativeCost/costUsd/settlementId。

Router账invocationId=c-router-retry:model:1/coverageattempts，唯一attemptId e708c158-52eb-4644-abd1-8ae34038083a/completed/usageSourceprovider/21/6/27，costUsd与knownCostUsd=.0000195/costSourcebuilt_in_estimate。首provider发送transport_error和未知用量没有独立attempt条目；未以首wrapper27补造账，也不声称provider美元费用或扣款。两个provider requestId/requestLogId和一个Router attemptId独立，receipt没有attemptId、账条目没有requestLogId/requestId；只共享logicalCallId，不能靠文本或ID相似猜对应。

源码解释：complete124-140在sendProviderRequest抛错时记录transport_error并按isRetryableRequestError597-617识别fetch failed重试；beginInvocation每次生成独立UUID和attempt序号。非流式streamModel只在complete外发一次request_started，并在最终返回后modelResponseEvents产生usage；Router744-800的attemptId包住整个streamAttempt，所以内部complete两次发送仍只有一个completed账条目。InvocationLogRecord缺accounting attempt交叉引用，ModelAttemptAccounting也没有provider请求身份列表；本轮只断言现有字段，不推断所有observation中绝无其他关联。

范围/状态：补齐既有M12.b.2/M13.b.1/X05内部nonstream retry的局部失败证据；原P1中“丢失已报告费用”已有stream正例，本模式单独标首发送用量未知，非同一事实。仍需实际发送层按attempt事实供账并保留未知状态，不从raw/observer反推扣费。未经过sidecar/Gateway/SDK/ACP、未替换进程或生产部署、不代表所有协议/非流式错误均自动retry。28项P-heading全部open，goal active/未通过/未验收；仅C目录probe/README/issues/coverage/evidence更新，无生产/测试/build/dist/部署/commit/push修改。两轮主进程均terminal，成功轮Router shutdown，自有SSH退出/temp清理由finally完成。

聚焦校验：最终probe node --check exit0，5个修改文件均登记--nonstream-request-retry且无行尾空白，README42个相对链接存在、35个probe有入口、P-heading28，HEAD不变。修正probe断言后只补跑一次真实场景，未运行无关全套测试或重复部署探测。

## 2026-10-18 public host 真实 Gateway HTTP 缺审计与同 sink 正向对照

上一轮非流式retry为progress。本轮按原agent-runtime-internals237-272复核M12/M13检查点，发现public host P1已有source/stub证据但缺真实HTTP/provider联验，因此新增real-public-host-accounting-probe.mjs。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，只写C目录。读取activeRuntimeModelPorts1-164、publicHostRuntimeAdapter1-190、publicHostHttpTransport全部、GatewayServer装配、createLocalGateway1485-1540与pilotdeck.ts210-228；未读取其他组新证据或改动其状态。尝试读取runtime-review-20261016/README.md发现路径不存在，不把该文件作为标准；实际规范使用agent-runtime-internals和C既有coverage。

装配：临时root中createLocalGateway，真实counted JsonlInvocationLogSink显式注入，PILOTDECK_STORAGE_ROOT配置同root，Router disabled。注册生产startGatewayServer，publicHostCapabilities:()=>local.getPublicHostCapabilities()，与CLI pilotdeck.ts221→startPilotDeckServer→GatewayServer的resolver接线一致，但未实际运行完整CLI/channel启动。registry.resolve().model.stream仅被动包裹，原request/options不变delegate原生产model；SSH jinan40 Qwen3.5-27B，HTTP proxy原样转发/记录请求和完整响应。无Session turn、标题/suggestion或工具执行。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-public-host-accounting-probe.mjs
```

前置失败保留：新文件首次node --check解析报少闭合括号，同批执行也parse error退出，没有执行模块或连接/provider请求。修正并通过语法检查后的session51195到达实际HTTP200、读完NDJSON且无error断言通过，随后scanner readdir(storageRoot)得到ENOENT而exit1；该helper未将尚未创建目录视为空记录，未完成对照，不把它计为产品失败或完整probe通过，未输出summary，不补造token/receipt身份。finally自有Gateway/SSH/temp清理。scanner改为只对ENOENT返回[]，其他错误继续抛出；再运行完整场景。

session33351 exit0，Node22.23.3。认证POST /api/module-host/call，principal为审计构造用户/tenant/actor/agent，operation model_stream、input.requestId=c-public-host-request、modelId=audit/Qwen3.5-27B、budget timeout45000/maxOutput32、canonical用户文本。HTTP200/contentTypeapplication/x-ndjson、x-pilotdeck-model-id=Qwen3.5-27B/x-pilotdeck-provider-id=audit。客户端事件request_started/message_start/四text_delta/message_end/usage，无error；usage input20/output5/total25，等于透明proxy实际SSE prompt20/completion5/total25，实际POST HTTP200。

被动model options观察hasInvocationfalse/hasSignaltrue/streamTimeoutMs45000；public阶段stage0/append0/recursive receipt0。storage root不存在可以表达尚无写入，不作为扫描错误；Gateway显式sink和storage配置均在，不是--sink-only缺workspace身份对照。这里是active public model根本没传invocation，不将两个问题合并。

随后以同生产runtime.model.stream、同counted sink，原public canonical request原样调用并显式传invocation context（workspace/session/control run、logicalCallId=c-public-control:model:1）。第二真实POST HTTP200、requestBody逐字等于第一public POST；第二usage同20/5/25。最终stage1/append1/receipt1，success/responseCompletetrue/requestLogId=f6e43ace-e8c9-4b05-910c-b1e094a2a704，收据requestBody与第二实际POST、responseBody与第二完整SSE逐字相等。accountingKeys=[]，因此正向控制只证明raw sink可用，不证明M13持久费用账。没有为public请求事后补写收据或账；两个请求分别登记，不能将control收据当public收据。

责任核对：createLocalGateway1504-1521将生产runtime.model传activeRuntimeModelPorts，后者147-160的stream只给signal/streamTimeoutMs；publicHostRuntimeAdapter125-131转交profile/principal/signal，publicHostHttpTransport37-55将provider response编码为NDJSON，均未挂invocation context或settlement能力。GatewayServer90-101接受显式resolver，CLI221确有装配，不是孤立helper。不过本轮只测已配置的loopback HTTP服务器，不证明全部部署profile默认开放或全CLI生命周期。旧stub的staged/appended/settled只是未挂owner计数，本次实际测得sink0/0，未伪称查询了不存在的M13 settlement endpoint。

结论：补强既有public host模型端口绕过M12/M13 P1，以真实provider/HTTP、wire usage与有效sink正向对照确认可达缺口，不新增或关闭问题。取消/超时/provider error、重复/迟到、跨进程、stdio/TCP、费用恢复和部署仍未验；不从HTTP200或响应usage反推turn完成/扣费。28项全open，goal active/未通过/未验收。仅新probe和README/issues/coverage/evidence更新，无生产/测试/build/dist/部署/commit/push修改；主进程已terminal、自有Gateway/local dispose、proxy/SSH关闭、临时目录删除均finally完成，无本轮后台进程。

聚焦校验：最终新probe node --check exit0，5个修改文件无行尾空白且README/issues/coverage/evidence均登记新probe，README43个相对链接目标存在、36个probe都有入口、P-heading28；HEAD不变。未跑无关全套测试，ACP和部署没有无变化重复探测。

## 2026-10-18 public host 真实客户端断连：本地取消完成但仍无调用审计

上一轮真实public HTTP与同sink对照为progress。本轮在同probe增加独立--disconnect模式，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，只改C目录。沿用生产createLocalGateway/getPublicHostCapabilities/active model/GatewayServer HTTP装配、显式counted JsonlInvocationLogSink和PILOTDECK_STORAGE_ROOT，Router disabled，无Session turn/sidecar。参考publicHostHttpTransport16-19/40/51-55/66-72的signal、pipeline及错误收尾；不重复无变化的部署或ACP探测。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-public-host-accounting-probe.mjs --disconnect
```

proxy完整读到实际Qwen HTTP200及原SSE后，按完整SSE frame找到首非空content delta，只向生产模型发送该前缀；后续frame受tailGate暂缓。客户端经公开HTTP收到首text_delta后abort自己的fetch signal；被动model wrapper原样消费生产generator并记录event/error/finally，不替换model响应、不主动取消host signal。等待宿主signal取消、generator finally完成和proxy对模型侧response close，均在释放尾部前成立，再释放gate、关闭Gateway/local，复查sink。上游已完成，因此该gate只测试本地响应消费中断，不是自然慢网络或远端计算取消。

session20064 exit0，Node22.23.3：客户端HTTP200，收到request_started/message_start/text_delta，reader抛AbortError/This operation was aborted。生产model options hasInvocationfalse/hasSignaltrue/streamTimeoutMs45000，模型eventTypes同三条；host signalAbortedtrue，生产迭代抛同AbortError，iteratorClosedtrue/signalAbortedAtClosetrue。beforeRelease hostSignalAbortedtrue/iteratorClosedtrue/downstreamClosedtrue。唯一provider POST HTTP200，proxy上游usage prompt20/completion5/total25；实际交付prefix无usage，模型与客户端均无usage/message_end，不将旁录用量当内核已收到，也不归为取消后已报告usage丢失。

显式Gateway sink的stage0/append0/recursive receipts0；释放尾部后await server.close与local.dispose，再await已登记append（空），仍0/0/0。未制造pending，不能把此路径称为提前关闭产生pending的同一反例：public model从未传invocation，beginInvocation没有state，finishInvocation957-969也无可写终态。正常路径的同sink显式invocation正向控制沿用上一节session33351，本轮未重复发送control，也不将上一轮收据当本轮收据。

取消责任：HTTP response close触发transport controller.abort，signal经public runtime adapter/active model传给ModelRuntime/SSE reader；pipeline关闭和generator错误退出已有动态证据。只证明该fixture时序下本地owner清理结束；没有远端取消回执、所有SDK finally、断连所有交错或全部共享资源排空证据。未查询M13 settlement endpoint，未事后补账或重发prompt，也没有正常turn/durable run终态可供认定。

结论分开：本地客户端断连→宿主取消→生产model AbortError/退出路径局部通过；public host发送/取消仍缺M12调用收据，M13账恢复未验，沿用既有public host P1，不新增或关闭问题，28项全部open，goal active/未通过/未验收。仅C目录probe/README/issues/coverage/evidence更新，无生产/测试/build/dist/部署/commit/push修改。运行已terminal、自有Gateway/local/proxy/SSH/temp由finally清理，无后台进程。

聚焦校验：最终probe node --check exit0，5个修改文件均有--disconnect登记且无行尾空白，README43个相对链接目标存在、36个probe均有入口、P-heading28，HEAD不变。本轮仅运行一次新断连场景，无无关全套测试或重复provider/部署探测。

## 2026-10-18 原始检查项的完成性审计与主覆盖表同步

上一轮真实public host断连为progress。本轮HEAD复核仍44440c9fd23eacc73d0826e662f746bd28da5aa1，无活跃进程/等待句柄。读取agent-runtime-internals237-272的M12/M13生命周期与12个细分检查点、agent-runtime-migration130-177的X04/X05/X12要求，以及C已有coverage/issues和相关evidence章节；尝试定位agent-runtime-review-plan.zh.md未找到，不将其作为要求来源。memory registry无相关C条目，不使用其他记忆作证据。

发现主coverage部分条目未同步已有直接证据：M13.a.1只列确定性测试，漏了真实Qwen local/calibrated均非exact且count请求0；M13.c.1仍只列stub，漏了正常Gateway汇总/冷replay正向和permission fallback/native retry两个真实取消空usage反例；X12写完整Gateway仍待验，未区别已做的sidecar SIGKILL/替换Gateway同run重放与未触达的sidecar recovered-unknown reconciliation；M18取消笼统待验，漏了suggestion响应gate取消与状态隔离；public host仍未纳入该主矩阵。以上均按已有运行记录修正，不重复请求、不新增验收或问题状态。

新增completion-audit.md，逐项列原始12个M检查点、X04/X05/X12、真实provider/ACP/Gateway权限/持久账/部署目标的证据、限制和未完成证明。明确C分析附加M13.a.3/b.3/X12.2不是原始新增标准；Google/Anthropic/official Responses真实SDK不能由Qwen结果替代；原始收据可读不等于结算恢复；new port旧账查询也不是已实现restore API测试。28项问题未关闭、源码未修复，ACP明确未实现，部署引用既有记录而非当前刷新，不能支持goal complete。

本轮是证据同步与完成性审计进展，不是产品修复、运行验收或verified wait。后续仍可针对已有关闭条件中明确缺证的provider error/timeout组合做最小核验，但不能用无限增加同类探针代替修复、ACP实现或部署环境。原目标不缩减，goal active/未通过/未验收；只新增C/completion-audit.md并更新README/coverage/evidence，issues状态与所有probe不改，无生产/测试/build/dist/部署/commit/push操作，无后台进程。

## 2026-10-18 public host 受控空闲超时与独立取消边界

紧接本轮的上一交接回合只读取状态并复述结论，没有写入或新运行，按no-progress计；此前完成性审计写入属于progress。本轮针对public host关闭条件中尚未覆盖的超时，扩展既有real-public-host-accounting-probe.mjs为独立--idle-timeout，与--disconnect互斥，未增加新probe或P-heading。HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1。memory registry检索没有本轮相关C条目，不采用其中事实。

首次定位误用src/model/streamModel.ts及src/agent/modules/publicHostHttpTransport.ts，rg报路径不存在；通过相关文件名定位实际src/model/streaming/streamModel.ts与src/composition/publicHostHttpTransport.ts。只读resolveStreamIdleTimeout1192起、SSE读取1038-1094、stream错误收尾和activeRuntimeModelPorts113/147-158及HTTP transport16-19/51-55/66-72。public budget.timeoutMs传为streamTimeoutMs，约束空闲等待，并非整个operation绝对deadline。

本模式复用真实Qwen完整响应的tail gate，转发首个非空text frame后暂停尾部，不替换响应/usage、不主动abort客户端。预算设置5000ms，provider request/stream retry仍0；被动生产model wrapper记录原事件与finally。等待客户端正常读完NDJSON以及模型iterator/下游连接关闭后，才释放gate，随后dispose并检查sink。上游已完成，因此不是自然网络故障或远端计算取消测试。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-public-host-accounting-probe.mjs --idle-timeout
```

语法检查exit0后仅运行一次，session59270 exit0。唯一实际provider POST HTTP200，proxy原始usage prompt20/completion5/total25；交付prefix无usage。客户端HTTP200并正常读完NDJSON，事件与被动生产model同序request_started/message_start/text_delta/error，没有usage/message_end。error code=timeout、message=Stream idle timeout: no data received for 5000ms、retryable=true、raw.name=StreamIdleTimeoutError、streamInterruption.phase=text；retry配置0且实测POST1，错误标retryable不等于实际重发。

model options hasInvocation=false/hasSignal=true/streamTimeoutMs5000。iteratorClosed=true，signalAbortedAtClose=false；之后HTTP response关闭触发宿主signalAborted=true。因此不能将超时归为客户端主动取消或称finally依赖signal已取消。beforeRelease iteratorClosed=true/downstreamClosed=true/clientSignalAborted=false，证明尾部释放前本地模型reader和iterator已退出。HTTP收尾阶段signal迟后abort是源码res.close行为，未当作额外问题或所有资源排空证明。

显式Gateway counted JsonlInvocationLogSink及storage root仍配置，stage/append/receipt0/0/0；释放尾部、await Gateway close/local dispose与append等待后仍0/0/0。不生成pending，不伪称调用不存在的M13 settlement endpoint；proxy独有25 tokens不能当运行时收到后丢失usage或实付费用。此前同sink显式invocation正向控制沿用session33351，本轮不重跑，也不把其receipt移作本轮收据。

结论：补齐public host受控空闲超时的局部错误传播/本地清理证据，并补强既有public host M12/M13审计接入反例。provider error、prepare路径、重复/迟到、其他真实SDK、费用恢复、ACP和部署仍未验，28项全部open，goal active/未通过/未验收。仅更新C内既有probe及README/issues/coverage/completion-audit/evidence，无生产/测试/build/dist/部署/commit/push修改。session已terminal，自有Gateway/local/proxy/SSH及临时目录由finally清理；无活跃运行或等待句柄。

聚焦校验：运行Node22.23.1，probe node --check exit0；5份文档49个相对链接目标存在、36个probe均在README登记、P-heading仍28、无行尾空白。只运行一次新超时场景，未运行无关全套测试或重复ACP/部署探测。

## 2026-10-18 public host 真实provider模型不存在错误

上一轮受控空闲超时取得新动态证据，属于progress。本轮补同一关闭条件的provider error分支，先复核HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；只读activeRuntimeModelPorts95-158、streamModel238-281和normalizeModelError220-238。本地prepare以配置catalog为准，不会向远端列模型验证；因此在临时配置中声明不存在的C_AUDIT_MISSING_MODEL，仍使用原真实vLLM端点，可以将实际错误与本地未发送拒绝区分。

扩展既有real-public-host-accounting-probe.mjs独立--provider-error，与--disconnect/--idle-timeout互斥；默认正常模型及其他模式不变。model选择和临时catalog均指同缺失名称，proxy请求/响应原样透传，无合成错误/usage。生产createLocalGateway、GatewayServer/public resolver、显式counted JsonlInvocationLogSink与storage root沿用。被动model wrapper记录事件/错误和finally，不改原request/options。无Session/sidecar/Router settlement或辅助模型调用。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-public-host-accounting-probe.mjs --provider-error
```

node --check exit0后仅一次真实运行，session49179 exit0。实际provider POST1，body.model=C_AUDIT_MISSING_MODEL；upstream HTTP404，原始JSON如下：

```json
{"error":{"message":"The model `C_AUDIT_MISSING_MODEL` does not exist.","type":"NotFoundError","param":"model","code":404}}
```

Gateway HTTP200，客户端正常读完NDJSON；客户端与生产model同序request_started/error，无message_start/text_delta/usage/message_end。标准error provider=audit/protocol=openai/code=model_not_found/status404/retryable=false，raw保留上述JSON。streamModel非ok分支读原body并调用finishInvocation(provider_error)，normalizeModelError将404映射为model_not_found；因为public端口从未传invocation，finishInvocation没有对应state可写。外层HTTP200只表示流已建立，不能把本次模型调用记成功，也不新增一个HTTP状态错误问题。

options hasInvocation=false/hasSignal=true/streamTimeoutMs45000；iteratorClosed=true/signalAbortedAtClose=false，HTTP收尾后signalAborted=true，客户端未主动取消。实测唯一POST，无retry；没有usage不推定已知零token/零美元或远端计费状态。显式sink/storage下stage/append/receipt0/0/0，await server.close/local.dispose和append后仍0/0/0。未生成pending，不将既有正常对照receipt计入本次，也未调用不存在的M13 settlement查询接口。

结论：补齐真实provider模型不存在拒绝的错误传播/正常iterator退出证据，补强同一public host P1的缺审计反例。429/5xx/认证/媒体/其他真实协议、prepare失败、重复/迟到、持久结算仍不能据此验收；ACP/部署本轮无新证据。28项全部open，goal active/未通过/未验收。仅C内既有probe和README/issues/coverage/completion-audit/evidence更新，无生产/测试/build/dist/部署/commit/push修改。session terminal，自有Gateway/local/proxy/SSH与临时目录由finally清理，无后台运行/等待句柄。

聚焦校验：probe语法exit0，5份文档49个相对链接目标存在、36个probe均在README登记、P-heading28、无行尾空白；仅一次新真实错误场景，无无关全套测试或重复部署探测。

## 2026-10-18 EdgeClaw memory分类真实请求与调用边界

上一轮public host真实404拒绝为progress。本轮转向既有memory P1的静态限制，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只读createEdgeClawMemoryProviderFromConfig42-111、EdgeClawMemoryProvider160-250、service262-308/605-799和llm-extraction2184-2575，未修改这些文件。定位prompts/memory-classification.ts不存在，不把该路径作为证据；分类prompt和公开方法实际在llm-extraction中。

生产工厂通过包edgeclaw-memory-core导出装配，包入口为lib/index.js；本轮未build或替换包。本probe直接导入仓库source-TS service.ts，创建真实EdgeClawMemoryService，并使用其公开extractor.classifyMemoryTurn。service639-643确将llm config/runtime交给同一个LlmMemoryExtractor，故可验证该实现的实际provider请求，但不冒称已经执行PilotDeck工厂/lib/完整Gateway生命周期。完整flush可能产生多次模型请求，最小分类分支即可验证当前“仅静态、无真实配置”的具体缺口；不人为关闭模型或替换响应。

新建C/real-memory-classification-probe.mjs：临时workspace/rootDir/SQLite，显式provider audit/model Qwen3.5-27B/apiType openai-completions/baseURL经自有SSH jinan40与透明HTTP proxy；dummy apiKey与现有本地服务配置一致。proxy原样转发请求和响应，只旁录body/status。runtime仅被动telemetry，logger记录fallback warning；PILOTDECK_STORAGE_ROOT临时指向同temp内invocations并finally还原，不读取或输出用户凭据。真实分类输入单句Hello.，不构造高成本完整索引任务。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs
```

语法检查exit0后一次运行，session45852 exit0。实际POST1/HTTP200，request model Qwen3.5-27B/streamfalse/response_format json_object，原响应usage prompt583/completion18/total601、finish_reason=stop；解析分类shouldStore=false/labels=[]。无warning/error，说明没有进入公开方法catch fallback；模型正常返回该分类，不能由空labels断言未发送。telemetry只有phase=index/loopStage=model_request与model_response/outcome=success，无usage/cost/attempt/settlement输出。未改写response_format、max_tokens或模型返回，也未触发格式fallback/retry。

service.close后递归临时服务目录，仅memory-root/workspaces/86dff72186/control.sqlite，无invocations.jsonl或pending。源码callStructuredJson直接全局fetch，仅独立AbortController/local timeout，收到payload后只抽取内容返回，未读取/传递usage；service/factory没有invocation sink、logicalCall/attempt、settleInvocation注入点。环境变量不等于sink已有效配置，因此本轮不能报stage/append/settled=0，也不能把目录观察单独当所有存储无账证明；它与直接HTTP源码共同补强既有memory调用未接M12/M13的结论。未推定实付费用，也不把telemetry当权威账。

范围：真实成功分类调用的响应/用量已证实；完整retrieve/capture-index/flush/dream、取消/期限到owner、失败/retry/response-format fallback、service close期间请求排空、冷账恢复、工厂lib/主turn仍未验，不能从单个extractor调用替代。保留原source-only历史而补充当前可用Qwen事实，不将取消缺口写成新动态复现。沿用既有memory P1，28项全部open，goal active/未通过/未验收。

仅新增C probe并更新README/issues/coverage/completion-audit/evidence；无生产/测试/build/dist/部署/commit/push修改，无重复ACP/部署探测。session terminal，service SQLite、自有proxy/SSH和临时目录均由finally清理，无活跃运行/等待句柄。

聚焦校验：新probe node --check exit0；5份文档50个相对链接目标存在、37个probe均在README登记、P-heading28、无行尾空白。一次新真实memory分类运行，无无关全套测试。

## 2026-10-18 memory响应body等待越过配置期限

上一轮memory分类真实调用属于progress。本轮补既有memory P1关闭条件中尚无动态证据的超时边界，HEAD复核仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只读llm-extraction50-85/2342-2440相关范围，resolveRequestTimeoutMs对正数原样返回，executeOnce设置独立controller timer、await fetch后finally清timer，response.json位于executeWithRetry返回之后。疑点明确是body消费期限，不与turn取消混称。

扩展既有real-memory-classification-probe.mjs --body-timeout：生产source-TS EdgeClawMemoryService extractor配置timeoutMs5000，真实Qwen完整JSON响应先到proxy；按原始UTF8字节交付首字节，余下原文暂停。被动全局fetch wrapper仅记录传入signal与原fetch返回时刻，返回同Response、不改参数/错误/内容；wrapper在SSH ready后安装并finally恢复。等headers与首字节已交付、fetch已resolve，再等待6000ms记录pending状态，释放同一原body完成。没有伪造模型返回或自然网络故障，不证明远端计算取消。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs --body-timeout
```

语法检查exit0后仅一次运行，session57640 exit0。heldObservation configuredTimeoutMs5000/elapsedAfterFetchResolvedMs6027/operationSettledfalse/fetchSignalAbortedfalse/modelResponseTelemetry0/providerPosts1。即在fetch返回后超过配置期限仍等待body，不能解释为等待headers或模型尚未完成。释放gate后同调用完成，实际唯一POST HTTP200、usage583/18/601/finish_reason=stop，classification shouldStorefalse/labels[]、warning/error均空，最终model_response telemetry1。没有发生retry，也不能据6027ms有限观察宣称无限悬挂；它已足以反证5000ms对该body等待有效。

只观察临时服务目录control.sqlite，无invocation收据；沿用上一节源码已确认的无M12/M13入口，不报告未注入sink的stage/append/settlement计数。该场景补强既有memory问题的deadline/owner退出责任，不新增P项、不把超时问题转给telemetry；完整factory/lib、retrieve/index/turn取消、service.close期间排空与持久账恢复仍未验。28项全部open，goal active/未通过/未验收。

仅C内既有probe与README/issues/coverage/completion-audit/evidence更新，无生产/测试/build/dist/部署/commit/push操作。session terminal；gate在finally释放、等待本次operation、恢复fetch/env后关闭service、自有proxy/SSH并删临时目录，无后台运行/等待句柄。ACP与部署本轮没有新证据。

聚焦校验：probe node --check exit0；5份文档50个相对链接存在、37个probe均在README登记、P-heading28、无行尾空白。只运行一次新body期限场景，无无关全套测试。

## 2026-10-18 memory生产工厂与capture到flush分类路径

上一轮body期限取得新反例为progress。本轮补“未执行实际工厂/lib/完整索引”的明确缺证，HEAD复核仍44440c9fd23eacc73d0826e662f746bd28da5aa1。误定位两条heartbeat-indexer和context types路径不存在后，以相关文件名定位MemoryResolver.ts及core/pipeline/heartbeat.ts；只读capture输入23-29、heartbeat577-630/685-755及stats类型、工厂和包入口。使用createRequire从工厂文件解析edgeclaw-memory-core，确认实际位置：

`node_modules/.pnpm/edgeclaw-memory-core@file+src+context+memory+edgeclaw-memory-core/node_modules/edgeclaw-memory-core/lib/index.js`

只读导入工厂成功，未构建/替换lib。扩展既有real-memory-classification-probe.mjs --factory-index，与--body-timeout互斥：动态导入生产createEdgeClawMemoryProviderFromConfig，显式enabled/provider=edgeclaw/临时rootDir/model配置，modelConfig指向自有SSH/proxy真实Qwen；工厂返回真实provider/service。先provider.captureTurn（canonical用户Hello.、erroredfalse），核对pending，再service.flush仅该session/reason manual；结束后再flush一次空pending。没有调用extractor私有方法或替换分类/索引器，不运行主AgentLoop、Gateway或后台schedule。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs --factory-index
```

node --check exit0后仅一次运行，session13898 exit0。packageEntry与上述实际pnpm lib一致。pendingBeforeFlush=[c-memory-factory-index]；flush capturedSessions1/failedSessions0/writtenFiles0/其余写文件计数0，pendingAfterFlush=[]。真实provider POST1/HTTP200，streamfalse/response_format json_object，原usage583/18/601、finish_reason=stop。第二次flush capturedSessions0/各计数0、POST数前后均1。telemetry capture loop_start/loop_end和index model_request/model_response均success，warning/error空；正常不存储分类分支，不冒称已写入记忆文件。

关闭service后目录仅memory-root/workspaces/4fb6bc3a0e/control.sqlite，无invocation收据/pending文件。索引trace与状态可存在SQLite，不能将只有一个文件等同没有业务持久化；恰恰pending清空与空flush控制证明索引状态被处理，但不证明M13结算存在或去重。storage env也不等于sink注入，仍不报stage/append/settlement计数或实付。

另只读实际安装包而非只看源码：lib/service.js444构造LlmMemoryExtractor/455-456 close repository/547 flush；lib/core/skills/llm-extraction.js1873直接await fetch/1888 clearTimeout/1958 response.json/2033 classifyMemoryTurn；lib/core/pipeline/heartbeat.js507调分类、700 markL0Indexed。故当前实际装配也存在绕过M12 invocation入口的同一路径；未声称文件完整相同，亦未将source-TS body期限运行当作安装lib独立动态复现。

结论：既有memory P1新增实际工厂/安装包capture→flush分类可达证据和索引无新pending时不重发的局部正向控制。stored-memory创建、retrieve/dream、完整turn、取消/错误/retry/重启费用恢复仍未验，28项全部open，goal active/未通过/未验收。仅更新C probe及README/issues/coverage/completion-audit/evidence；无生产/测试/build/dist/部署/commit/push操作。本次session terminal，自有service/proxy/SSH/temp由finally清理，无活跃等待句柄；ACP和部署未新增探测。

聚焦校验：probe语法exit0，5份文档50个相对链接存在、37个probe均在README登记、P-heading28、无行尾空白；仅一次新工厂索引场景，无无关全套测试。

## 2026-10-18 memory工厂真实provider失败与格式fallback后的索引状态

上一轮工厂/安装包成功索引为progress。本轮补既有memory P1中失败及response-format fallback的实际发送事实，HEAD复核仍44440c9fd23eacc73d0826e662f746bd28da5aa1。只读heartbeat935-998确认processedIds/capturedSessions路径及markL0Indexed，结合已有llm-extraction fallback和classify catch。没有改动生产、测试或包lib。

扩展既有real-memory-classification-probe.mjs --factory-error，复用实际生产工厂/已安装包capture→flush；临时配置模型C_AUDIT_MISSING_MEMORY_MODEL，真实vLLM拒绝。proxy透传，不注入错误；检查第二body与第一只差删除response_format，分清格式fallback与retryable transport retry。flush后同session再flush，记录pending和发送数。此前正常模式保留，body-timeout与factory互斥。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs --factory-error
```

语法exit0后一次真实运行，session15707 exit0。实际POST2，均HTTP404，错误原JSON为NotFoundError/param=model/code404，message为The model `C_AUDIT_MISSING_MEMORY_MODEL` does not exist.。第一请求streamfalse/response_format json_object；第二请求逐字段等于第一删除response_format，均用同缺失model，没有把配置改成可用模型或合成失败。无usage，不推定已知零或远端费用。

工厂返回的真实provider.captureTurn后pendingBeforeFlush=[c-memory-factory-index]。flush返回capturedSessions1/failedSessions0/writtenFiles0/其他写计数0，pendingAfterFlush=[]；第二次flush captured0/failed0、POST数前后均2。telemetry仅capture start/end success与index model_request success，model_response缺失；另trackError1保留实际404、logger fallback warning1，说明错误可诊断，不能描述为所有错误被吞或索引状态完全无诊断。classifyMemoryTurn catch降级空分类，使heartbeat按正常处理路径markL0Indexed；这是当前降级行为证据，不另造一项未经合同裁定的索引策略缺陷。

关闭service后目录仅memory-root/workspaces/44a70f07f2/control.sqlite，无invocation收据。两次实际provider拒绝仍无M12 request/attempt终态或M13结算入口；SQLite索引完成与业务trace不能替代调用账。沿用既有memory P1，28项全部open，goal active/未通过/未验收。仍未验retryable网络重试、修配置后旧记录重索引、stored-memory创建、retrieve/dream、取消/重启账恢复、ACP和部署。

仅更新C既有probe与README/issues/coverage/completion-audit/evidence，无生产/测试/build/dist/部署/commit/push操作。本次session terminal，finally已关闭自有service/proxy/SSH并删除临时目录、恢复env，无活跃运行/等待句柄。

聚焦校验：probe node --check exit0，5份文档50个相对链接存在、37个probe在README登记、P-heading28、无行尾空白；一次新真实失败场景，无无关全套测试。

## 2026-10-18 memory工厂flush期间service close未排空

上一轮真实provider失败/格式fallback取得新证据为progress。本轮对应已有memory P1关闭条件中的close/后台owner排空，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。沿用已核对实际安装lib/service.js455-456（仅repository.close）及source service655-657；本轮未执行Gateway dispose或宣称其一定在flush期间调用close。

既有real-memory-classification-probe.mjs新增独立--factory-close，实际生产工厂创建provider/service，capture→flush。真实Qwen HTTP200完整原JSON到proxy后，只向实际安装包的fetch交付首字节；被动wrapper返回原Response，记录原signal和headers返回时刻。等body gate建立后显式调用公开service.close，观察100ms，再释放剩余原body并等待flush terminal。没有主动abort、修改分类输出或重新打开数据库。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs --factory-close
```

语法exit0后一次运行，session31918 exit0。实际packageEntry仍pnpm安装lib。close返回值不是thenable；close调用后105ms时operationSettledfalse/fetchSignalAbortedfalse/modelResponseTelemetry0。此时真实上游已完成，body消费仍pending，说明close未等待或取消此flush；105ms有限观察不是无限泄漏证明。

释放body后出现model_response success（在close之后），flush最终operationSettledtrue，operationError nameError/message database is not open/code ERR_INVALID_STATE；heartbeat warning记录同database错误。POST1/HTTP200，旁录usage583/18/601，service目录仅memory-root/workspaces/ea1c3b1222/control.sqlite，无invocation收据。错误来自关闭数据库后的后续处理，不是provider失败或原始模型响应被改写；未调用M13 settlement，不能说晚到usage已进入权威账。

源码close仅先关闭repository，没有活跃flush集合或请求取消/等待屏障。该公开API并发交错足以补强既有memory P1的owner清理门禁，不新增P项、不将其扩大到所有消费者或Gateway dispose；完整shutdown装配、其他memory任务、远端取消、取消后持久结算仍未验。28项全部open，goal active/未通过/未验收。实际运行只记录错误，随后将已观察的ERR_INVALID_STATE/database is not open加入显式断言；不为该断言重复真实请求。

仅C既有probe及README/issues/coverage/completion-audit/evidence更新，无生产/测试/build/dist/部署/commit/push修改。session terminal；finally释放gate并等待本operation、恢复fetch/env，自有service已显式关闭、proxy/SSH/temp清理，无活跃运行/等待句柄；ACP和部署本轮无新证据。

聚焦校验：最终probe node --check exit0，5份文档50个相对链接目标存在、37个probe在README登记、P-heading28、无行尾空白；一次新close场景，无无关全套测试。

## 2026-10-18 memory生产bundle与维护controller关闭交界

上一轮service.close公开API反例为progress。本轮追查生产接线，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。初始尝试ProjectRuntimeRegistry在composition及几个猜测文件名不存在，随后定位cli下真实文件；不将不存在路径作证据。只读ProjectMemoryBundle全文件、ProjectMemoryMaintenanceController全文件、ResourcesBundle375-440、Registry347-454、createLocalGateway792-817/1458-1499、GatewayRuntimeRefreshBundle50-72/95-142及native service915-972。

生产接线：createLocalGateway805构造controller（resolveRuntime返回registry同代runtime）交给runtimeRefresh；afterTurnCompleted131调用schedule，不等待维护完成。controller按runtime WeakMap保存inFlight，run awaits service.runDueScheduledMaintenance并捕获诊断，但没有dispose/drain端口。ProjectMemoryBundle原生stage保存dispose()=>service.close，ResourcesBundle430 await memoryBundle.dispose；registry dispose/retire依据session lease和resource bundle，无此controller inFlight引用。runtimeRefresh.dispose仅取消config订阅/清server。以上是source接线证据，不单靠未搜索到名字断言完整Gateway所有生命周期已动态失败。

为补生产组件交界，在既有probe新增--maintenance-close：直接使用生产ProjectMemoryBundle.stage（不注入providerFactory）及ProjectMemoryMaintenanceController；其resolveRuntime返回同一已stage memoryService。provider.captureTurn一条消息后，用公开settings设autoIndexIntervalMinutes1，并将autoIndexAnchorAt设为2000-01-01，使原native due逻辑启动一次维护；不伪装自然等待1分钟或默认30分钟条件。被动wrapper调用原runDueScheduledMaintenance不改参数/结果，仅保存该Promise。真实Qwen JSON到proxy、首字节交付后暂停剩余body，await memoryBundle.dispose再观察100ms，然后释放原body等待operation和controller diagnostic。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs --maintenance-close
```

语法exit0后一次运行，session44358 exit0。实际安装包lib；bundle.dispose returnedThenabletrue且await完成，103ms后operationSettledfalse/fetchSignalAbortedfalse/modelResponseTelemetry0。释放body后model_response success，operation以database is not open/ERR_INVALID_STATE结束；controller trackError1/diagnostic1，heartbeat warning1，证明后台错误被捕获而非完全丢失。唯一POST HTTP200，原旁录usage583/18/601；目录仅memory-root/workspaces/bbccb625e2/control.sqlite，无invocation收据，不报告未提供的settlement计数。

结论：生产bundle关闭屏障确未等待已启动的生产controller/native maintenance，不仅是直接调用service.close的孤立事实。scope仍是组件联验：无完整Gateway turn/网络permission/dispose执行，无session lease并发或reload acceptance；旧anchor显式fixture、远端已完成、body gate不代表自然慢网络或远端取消。沿用既有memory P1，28项全部open，goal active/未通过/未验收；M12/M13和X05/X12其余门禁、ACP/部署仍未完成。

仅更新C既有probe与README/issues/coverage/completion-audit/evidence；无生产/测试/build/dist/部署/commit/push操作。本session terminal，controller诊断已到、原operation已结束，gate/fetch/env及自有bundle/proxy/SSH/temp由finally清理，无活跃运行/等待句柄。

聚焦校验：probe语法exit0，5份文档50个相对链接存在、37个probe在README登记、P-heading28、无行尾空白；一次新维护关闭场景，无无关全套测试或重复部署探测。

## 2026-10-18 local Gateway宿主dispose与已装配维护回调

上一轮生产bundle/controller联验为progress。本轮补实际宿主local.dispose，HEAD复核仍44440c9fd23eacc73d0826e662f746bd28da5aa1。读取createLocalGateway选项190-282、ResourcesBundle memory资源类型、LocalGatewayBootResources1-120和InProcessGateway1766-1806。实际afterTurnCompleted回调由createLocalGateway1483装配，InProcessGateway1788在turn finally调用；本probe不跑该turn流程，而直接调用内部已装配callback，范围明确。尝试LocalGatewayLifecycle.ts不存在，实际类名LocalGatewayLifecycleBundle，不将未读文件作证据。

既有probe新增--local-gateway-close：临时pilotdeck.yaml启用native EdgeClaw memory，生产createLocalGateway、原provider factory/installed lib、真实model端点；无model stub、无memoryProviderFactory替换。registry.resolve取原生memory service/provider，capture一条canonical消息后以旧autoIndexAnchorAt+1分钟setting fixture使due。被动wrapper记录原runDueScheduledMaintenance Promise和原classifyMemoryTurn返回，不改参数/返回/错误；通过gateway.options.afterTurnCompleted直接触发生产宿主callback。真实body首字节后暂停，await local.dispose，观察100ms后释放body并等待维护terminal。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs --local-gateway-close
```

语法exit0后一次运行，session26717 exit0。await local.dispose已完成，109ms后operationSettledfalse/fetchSignalAbortedfalse/classificationCompletedfalse；真实provider上游已完整HTTP200并停在body gate。释放body后classificationCompletedtrue，operationSettledtrue，维护operationError database is not open/ERR_INVALID_STATE。宿主stderr实际打印memory maintenance failed ... database is not open，不能说错误完全丢失。probe自有telemetry/errors/warnings/diagnostics数组均空，因为local Gateway使用自己的telemetry/logger，不能当无事件/无诊断证据。

实际POST1/HTTP200，原usage583/18/601；目录包含控制SQLite、临时yaml及legacy migration marker，无invocation收据。未查询M13 settlement或计算实付。实际local.dispose在未完成的native维护前返回的反例已明确，不再笼统称“只有组件，无宿主dispose”；但本轮没有真实对话turn、HTTP/SDK或权限执行，直接内部callback触发不等同这些流程验收；默认due时间未自然等待、远端已完成、gate不代表远端计算取消。

沿用memory P1/28项全部open，goal active/未通过/未验收。仅C既有probe与README/issues/coverage/completion-audit/evidence更新；无生产/测试/build/dist/部署/commit/push。session terminal，local已dispose、维护operation随后已terminal，finally恢复fetch/env、关闭自有proxy/SSH并删temp，无活跃运行/等待句柄；ACP与部署本轮无新证据。

## 2026-10-18 真实Gateway turn触发memory维护后的关闭

上一轮实际local.dispose/直接callback为progress。本轮补正常turn finally可达性，读取Gateway retry probe的原生submit输入/stdio装配、createLocalGateway默认deploymentFactory和EdgeClaw retrieve入口。未运行HTTP/SDK；直接消费local.gateway.submitTurn，仍使用默认生产stdio sidecar/真实模型，不注入agentLoopFactory或直接调用afterTurnCompleted。沿用临时native memory、一个预捕获Hello.及旧anchor/1分钟setting fixture，使原生维护due；并非默认时间自然到期。只改C目录。

首次扩展把全部nonstream都当分类，并预设总POST2。session58281最终exit1，实际POST3与预设2不符；发生真实请求和宿主maintenance数据库诊断，但未输出完整summary，不补造该轮用量/收据。开始时因等待较久检查进程，首次ps输出过宽截断，随后改为本probe PID子进程查询；辅助node目录查询未清NODE_OPTIONS，触发既有缺失proxy-preload路径，改env -u NODE_OPTIONS后正常。原session重新poll确认terminal、finally清理完成，不因观察无输出而重启。

修正probe以生产分类prompt特征识别memoryClassification，只gate该请求；其他nonstream原样传递且单列，按实际stream请求/响应逐笔匹配receipt，不能再用POST总数猜归属。未修改产品或模型输出，语法exit0后补跑一次。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs --gateway-turn-close
```

session26897 exit0。主Gateway事件turn_started/input_accepted/model_request_started/model_selection_changed、文本、assistant_block、turn_completed；run statecompleted/revision16/lastSeq15/finishReasoncompleted，usage input11476/output10/total11486。主调用唯一receipt requestLogId bf955ca6-0406-49ae-8386-818a19ae56f9/logicalCallId c-memory-real-turn:model:1/outcomesuccess/responseCompletetrue，requestBody/responseBody逐字等于实际主stream wire。它是同宿主storage有效的正向控制，不能当另外两笔请求收据。

实际POST3/均HTTP200：第一nonstream非分类，usage254/12/266，当前未检查prompt归因，保持unknown purpose；第二主stream；第三memory分类nonstream，usage583/18/601。唯一receipt只匹配主stream，两个nonstream没有匹配收据，不能合并成主账，也不由差额推定实付或已报告turn usage丢失。未将第一请求武断认定为title/retrieval/judge；后续若需归因须检查实际body与调用源码。

turn消费正常结束后，原生finally已触发维护；被动wrapper保存原maintenance Promise，未直接调用回调。分类原JSON首字节交付后gate，await local.dispose完成，126ms后operationSettledfalse/fetchSignalAbortedfalse/classificationCompletedfalse。释放原body后classificationCompletedtrue、operationError database is not open/ERR_INVALID_STATE，宿主stderr打印maintenance failed。probe自有telemetry未接宿主，空数组不代表宿主无事件/错误。

此场景确认真实Gateway turn→后台native维护→宿主dispose的缺口，范围比直接callback更强；仍为in-process Gateway与原生stdio，不代表WebSocket/SDK/权限或部署，旧seed/anchor和受控body不代表自然慢网络/远端计算取消。目录有原生turn archive/run/observation/snapshot及memory控制文件；这些业务持久化不等于M13结算恢复。沿用memory P1、28项全部open，goal active/未通过/未验收；ACP和部署本轮没有新证据。

仅C既有probe与README/issues/coverage/completion-audit/evidence更新，无生产/测试/build/dist/部署/commit/push操作。两次session均terminal，local/sidecar及维护由原生产生命周期和finally结束，自有proxy/SSH/temp清理，无活跃运行/等待句柄。

## 2026-10-18 memory recall gate的真实请求归因

上一轮真实turn关闭为progress，但254/12/266非流式请求没有留prompt证据，保持unknown purpose。本轮HEAD复核仍44440c9fd23eacc73d0826e662f746bd28da5aa1，只读core/retrieval/reasoning-loop389-472和llm-extraction2860-2924。retrieve444先调用decideFileMemoryRoute，后者用固定system prompt“ You decide whether the current query should trigger long-term memory recall.”（实际首字符无空格）构造JSON请求；这是可验证假设，不直接回填上轮未知请求。

扩展既有probe的--gateway-turn-close：被动wrap原decideFileMemoryRoute，记录输入query/返回route/completed，原参数原返回均不改；proxy旁录原body，专属system prompt识别recall gate，并断言wire user JSON query等于该方法实际输入、只有一个对应POST且无receipt匹配。新增观察用于归因，不重复跑部署/其他SDK，不修改生产代码。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs --gateway-turn-close
```

语法exit0后一次运行，session73355 exit0。recallCalls唯一query Hello./route none/completedtrue，wire专属system prompt与query匹配；该实际POST HTTP200/streamfalse/usage254/12/266。原生Gateway stdio主turn completed/revision16/lastSeq15/usage11475/10/11485，唯一主receipt 000b3c2d-6318-48bd-8b7f-7b35e967a916/logicalCallId c-memory-real-turn:model:1/success/responseCompletetrue，请求和响应逐字匹配主stream。后台分类为另一POST/HTTP200/usage583/18/601，两个nonstream均无receipt，不能共享主receipt身份。

原关闭交错仍观察到await local.dispose完成126ms后维护pending/signal未abort/classification未完成，释放body后分类完成而维护database is not open/ERR_INVALID_STATE，宿主stderr诊断；本轮新进展是recall owner归因，不把重复关闭结果当新增问题。原生memory目录的MEMORY.md不证明本轮创建了非空记忆；route none说明本次门控未召回内容，但不能反推未发模型请求、已知零usage/费用或所有retrieval路径已验。

结论：真实turn内recall gate和turn后classification两条memory路径均有实际provider用量，只有主模型有M12收据；补强既有memory P1/X05，不新增或关闭P项。先前session26897未归因历史保留，不将新run的观察冒充旧run记录。非空内容召回、项目选择/文件选择、cache/retry、取消/冷账恢复和ACP/部署仍未验；28项全部open，goal active/未通过/未验收。

仅更新C既有probe与README/issues/coverage/completion-audit/evidence，无生产/测试/build/dist/部署/commit/push操作。本session terminal，原local/sidecar/维护及自有proxy/SSH/temp均已结束/清理，无活跃运行/等待句柄。

## 2026-10-18 memory provider retrieve取消到实际fetch的断点

上一轮recall归因是progress，本轮补既有memory P1的明确取消关闭条件。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。读取MemoryResolver9-15、EdgeClawMemoryProvider80-164及native service889-913：provider向service转signal，但service options和reasoning-loop/extractor不消费它；不能用静态类型不含signal单独代替运行证据。

既有probe新增独立--retrieve-abort：生产createEdgeClawMemoryProviderFromConfig加载实际安装lib，直接调用原provider.retrieve(query Hello., recentMessages[], caller signal)。被动service.retrieveContext wrapper记录收到的signal，原参数/返回均不改；被动全局fetch wrapper保存其实际signal、返回原Response。真实Qwen完整JSON到proxy后，首字节交付而余body gate；确认生产recall专属prompt后caller.abort，观察150ms，再释放原body、等待retrieve结果。没有关闭service来代替取消，也未修改模型响应。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs --retrieve-abort
```

语法exit0后一次运行，session7906 exit0。beforeRelease callerSignalAbortedtrue/serviceSignalAbortedtrue/fetchSignalSameAsCallerfalse/fetchSignalAbortedfalse/operationSettledfalse/modelResponseTelemetry0。service确收到同caller signal，而实际HTTP请求独立signal未abort，150ms有界观察非无限泄漏证明。释放body后operationSettledtrue，正常返回diagnostic memory_context_empty/info，telemetry retrieve loop_start、model_request、model_response、retrieve loop_end均success，无warning/error；模型阶段phase被记index，未据此另立问题。

实际POST1/HTTP200，原usage229/19/248。promptDebug显示rawResponse是query/recent_messages对象，缺route；JSON解析成功后normalizeMemoryRoute返回空、默认none。不能称模型显式正确返回none，也不能将此响应形状当取消失败的原因：取消时body尚未交付且signal已断在fetch之前。没有非空systemContext，不声称已发生晚到记忆注入。目录有control.sqlite/MEMORY.md、无invocation收据；不报未注入sink的stage/settlement计数，不将usage旁录当实付。

结论：真实provider.retrieve的取消到达service但没有到实际fetch，且取消后仍继续返回普通空记忆结果，补强同一memory P1。未通过AgentLoop/Gateway abortTurn、非空召回、其他provider或远端计算取消，不替代完整turn取消验收；上游已完成，gate只测试本地响应等待。28项全部open，goal active/未通过/未验收，ACP/部署本轮无新证据。

仅C既有probe及README/issues/coverage/completion-audit/evidence更新，无生产/测试/build/dist/部署/commit/push。session terminal；原operation已结束，finally恢复fetch/env并关闭自有service/proxy/SSH、删除temp，无活跃运行/等待句柄。

## 2026-10-18 真实abortTurn与memory fetch、SDK游标及冷重开联验

HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1。新增模式--gateway-recall-abort沿用生产createLocalGateway/native memory工厂与实际安装lib，无provider替换。临时yaml启用Qwen3.5-27B，公开saveSettings关闭autoIndex/autoDream且不seed pending，避免后台分类混入。被动wrap原service.retrieveContext和decideFileMemoryRoute，仅观察signal/Promise终态/原route；global fetch wrapper原样转发，proxy旁录真实请求/响应。实际上游响应完整后交付第一原字节并gate余下body，然后调用真正local.gateway.abortTurn。

初版session87518 exit0：200ms后serviceHasSignaltrue/serviceSignalAbortedtrue、fetchSignalAbortedfalse/retrieveSettledfalse，而turnSettled/abortSettled均true，providerPosts1。释放原body后retrieve结束；events为turn_started/input_accepted/turn_completed，durable run aborted/revision4/lastSeq3/result usage={}/aborted_streaming。唯一nonstream recall HTTP200/usage254/12/266，原decideFileMemoryRoute(query Hello.)返回none，无invocation文件。该初版没有SDK或冷重开，不能将后续检查回填该session。

扩展同模式：在body仍gate时启动生产GatewayServer，官方packages/sdk createPilotDeckClient经WS读取runs.get/result并显式runs.observe(limit2)；逐seq断言无gap、每页nextSeq一致、尾页空。释放body等待retrieve真正结束后核对run结果/全部事件，再正常关闭SDK/server/local。随后独立spawn新Node进程，以同root/storage创建新生产GatewayServer/RemoteGateway/官方SDK：读取旧run/events、reattach和afterSeq2、相同input同run重复提交、异内容冲突。子进程exit/error监听立即装配，60s超时强制退出，自有句柄finally释放；父进程对比run/events完全一致、无新POST、冷重开前后无invocations.jsonl或pending文件。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs --gateway-recall-abort
```

语法exit0；扩展运行session19219 exit0（原Gateway与替换子进程均结束）。body暂停时重复得到初版取消断点，SDK此时已见aborted/result {status:aborted,reason:gateway_abort}，但retrieve仍pending。SDK页为count2/nextSeq2与count1/nextSeq3，finalCursor3，尾页events[]。释放body后retrieve/turn/abort均settled，recall query Hello./route none/completedtrue；run仍aborted/revision4/lastSeq3/usage={}/aborted_streaming。唯一POST HTTP200、streamfalse、recallGate=true，原usage254/12/266；未发送主provider POST。

替换进程exit0：旧run及events完全相同，SDK reattach aborted，从afterSeq2取回唯一seq3 turn_completed，终点尾页空/result aborted；同input同run精确重放相同3事件，异内容返回唯一conflict，新providerPosts0。两次扫描invocation/pending文件均空。没有memory invocation/settlement身份，无法通过权威端口查询该调用的账；不写settlement=0或推断已知零费用，也不从254/12/266旁录补造结算。run空usage跨重开保留，但该调用绕过主模型用量路径，不等同先前“已报告标准usage被取消终态覆盖”场景。正常关闭后冷重开不是任意crash；上游已完成的body gate只验证本地响应等待，不证明远端计算取消。默认stdio已配置，但取消发生在Context retrieval且无主provider POST，不声称本次sidecar已执行或reconciliation已覆盖。SDK是显式游标查询，不称自动stream重挂。

### 相邻门禁只读复核

- ACP/Gateway权限：重新读取仓库ACP目标契约3/11-13/41/43/84-88/111/134，仍明确未实现；在acp-acceptance-gaps.md补该取消对照。已有真实权限三分支、同进程SDK/rebind及跨进程pending反例继续按原scope使用，本次没有permission请求/ACP报文，不重跑反向PassThrough探针冒充标准互操作。
- 跨重启accounting：routerModelInvokerAdapter28-31仍以prepared WeakMap保存attempts，accountingModelInvokerPort10为snapshot WeakMap，dispatcher68/90-96/229-231为settled Map且dispose清空。本次冷run读取没有补账，不是新Router settlement查询；此前session38899独立端口must be closed证据保留。一次猜测路径src/router/RouterModelInvokerPort.ts不存在，后定位实际adapter，未把不存在路径作缺失实现证明。
- M11：重读AgentLoopRequestPreparation38-81与TraceStore214-247，canonical仍保存当前Context全refs且明确opaque mapping unavailable，检查仍只比refs/版本链，未补逐输出值来源；既有opaque真实provider反例未关闭。本轮未重新发送opaque场景。
- M17：重读Gateway884-943，同run duplicate在RunRegistry.events返回、早于后续业务执行；sidecarClient600-651的operationLedger/reconcileResultUnknown是另一个分支。因此本次同run POST0只证明Gateway防重，不证明sidecar unknown已核对，也不能冲销此前SIGKILL ledger unknown/public completed model_error反例。
- 部署环境刷新：command -v appctl exit1无输出；kubectl config current-context exit1/error current-context is not set。此次未请求默认API，旧localhost:8080 refused只是历史记录；无构建/发布/线上Gateway或ACP acceptance。

仅写C现有probe及六份文档，未修改生产代码/测试/构建产物，未build/deploy/commit/push。沿用memory P1，28项问题全部open，goal active/未通过/未验收；探针exit0表示观察与断言完成。原turn/abort/retrieve、替换进程均terminal，finally恢复fetch/env并关闭自有Gateway/server/SDK/proxy/SSH、删除temp，无本轮活跃运行或等待句柄。

聚焦校验：最终probe node --check exit0；六份文档50个相对链接目标存在，37个mjs均在README登记，P-heading28且无行尾空白。C整体为untracked，git diff --check空输出不能代替上述直接文件校验；未运行无关全套测试。

## 2026-10-18 recall取消后下一turn与迟到case trace持久错配

上一目标轮新增真实取消/SDK/冷重开，为progress。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；只读MemoryAttachmentBuilder全文件、DefaultContextRuntime304-345、EdgeClawMemoryProvider80-164/180-235、native service1034-1055及SQLite1105-1123。builder用Promise.race在signal取消时先返回，provider.retrieve继续await原service，结果返回后无signal检查，按sessionId写pendingRetrievals。captureTurn完成后savePendingCaseTrace按同session取出/删除，把pending.query与当前assistantReply组合。此pending不是ContextStore或M13账，潜在错配需要动态交错证据。

扩展既有probe --gateway-recall-next-turn，保留--gateway-recall-abort独立模式。透明proxy仅gate首个旧recall body，下一recall原样交付；对下一主stream的实际上游完整响应只交付原首字节再gate。真实Gateway先提交Hello.并在recall等待时abort；SDK读旧aborted/seq3后同session用新runId提交Do not use tools. Reply with exactly C_MEMORY_NEXT_OK.。等第二retrieval结束且主body等待，断言旧retrieval仍pending，然后释放旧recall，等待其settled，再释放主body。service.retrieveContext/saveCaseTrace wrapper调用原实现，不改query/signal/结果；自动维护关闭且没有seed pending，不混入后台分类。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-memory-classification-probe.mjs --gateway-recall-next-turn
```

初版session17026 exit0：旧service signal已aborted/fetch未aborted，旧turn/abort已返回；下一turn已发model_request_started，retrievals分别Hello./settledfalse和新query/settledtrue，POST3。受控释放顺序后caseTraces旁录唯一记录query Hello./assistantReply C_MEMORY_NEXT_OK/status completed/injectedfalse。新run completed/revision11/lastSeq10、usage11493/5/11498，主wire usage相同；主receipt e772b4a2-7250-41cd-b0ae-92a9f98257c1/logical c-memory-next-turn:model:1/success/complete、request/response逐字匹配wire。两个recall各HTTP200，usage254/56/310与298/12/310，route均none且无匹配收据。该初版未读原生case trace存储或冷重开后的case trace，不回填后续范围。

为排除wrapper内存观测，扩展原生service.listCaseTraces读取和独立进程恢复新run/caseTraces，逐项deepEqual；同时断言新run usage等于wire。session63544 exit0（父/替换进程均terminal）：同样两个retrieval交错，旧signal断点不变；原生listCaseTraces唯一caseId case_trace_e03db66b99，query Hello.、retrieval.trace.query Hello.、assistantReply C_MEMORY_NEXT_OK、status completed、injectedfalse。原trace gate promptDebug.rawResponse明确route none；本轮可确认该真实响应明确none，不更改其他历史缺route场景。原startedAt03:57:37.121Z/finishedAt03:57:46.631Z归属旧recall；下一run acceptedAt03:57:42.067Z且completed03:57:46.647Z。

本轮三个HTTP200：旧recall254/12/266、新recall298/12/310、主stream11493/5/11498。新run仍completed/revision11/lastSeq10、回复C_MEMORY_NEXT_OK，唯一主receipt 5fe16bac-eea5-4c38-8976-673fe7b72706/logical c-memory-next-turn:model:1/success/responseCompletetrue，body逐字匹配主wire，pending0。receipt不匹配两个nonstream recall；未查询不存在的memory settlement身份，不报告settlement=0，费用仍未知。相较初版旧recall输出tokens变化为真实模型输出变化，两次运行数值分别保留。

正常dispose后独立Node进程重开同root/storage，旧run/events仍aborted/usage={}/seq3，SDK reattach/result aborted、显式2+1游标及afterSeq2终态读取通过。同input同旧run精确重放3事件、异内容conflict、新POST0；新run完整record与原相同，原生memoryService.listCaseTraces完整记录与原deepEqual，错配跨进程保留。唯一receipt文件内容重开前后逐字不变，无新增pending。冷读只证持久观测事实及RunRegistry防重，不代表sidecar unknown reconciliation、完整费用账或任意crash恢复。

结论：取消后新turn在本场景正常接纳/完成，是局部正向控制；旧recall迟到后覆盖同session新retrieval pending并持久配错query/reply，是既有memory取消P1的后果。此处两次route none/injectedfalse，无非空context，未断言迟到内容进入ContextStore/新模型请求或工具执行；case trace必须保持非权威，不能据其completed推旧turn完成/账已结算。显式body gate在远端已完成后控制本地交付，不是自然网络故障或远端计算取消。

仅C probe和六份文档更新，未改生产/测试/build/dist，未构建部署/commit/push；28项全open，goal active/未通过/未验收。ACP/权限/M11/M17/durable accounting/部署的原缺口继续保留，本轮无新ACP报文或permission场景，不重复无变化部署探测。所有自有操作/子进程结束，finally释放两个gate、恢复fetch/env、关闭SDK/Gateway/server/proxy/SSH并删除temp。最后仅将输出中的完整trace改为摘要，内部仍deepEqual全记录；该格式编辑只做语法校验，不额外重发真实请求。

聚焦校验：最终node --check exit0，六份文档50个相对链接存在、37个mjs均登记、P-heading28、无行尾空白；未运行无关全套测试。上述检查只验证证据文件一致性，不升级产品验收。

## 2026-10-18 原operationDeadline与真实provider内部request retry

上一轮新增取消后case trace持久错配，为progress。本轮重新读取原始M12/M13十二检查点237-272、adapter28-94、streamModel complete78-162与stream190-284。期限P2已有独立过期入口及sidecar顶层拒绝/运行到期证据，但没有真实内部retry在同一原期限后发送的时间对照。adapter仍只传abortSignal，不传context.operationDeadline；complete每次检查signal并执行provider本地timeout，不能由此认定原operationDeadline已实施。

扩展既有real-router-internal-retry-settlement-probe：--deadline-retry复用真实nonstream请求重试；首实际Qwen HTTP200原响应由fetch wrapper读取保留，等绝对期限后100ms才受控抛TypeError fetch failed，第二次真实fetch原响应交回ModelRuntime。--deadline-retry-signal另用同绝对期限timer取消context.abortSignal。实际请求/响应不改写；首response未交给ModelRuntime，旁录usage不作runtime已报告事实。新增重复settle deepEqual，保留所有旧模式。此为source adapter/Router/Model独立端口，不经过完整Gateway、sidecar、ACP或部署。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs --deadline-retry
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs --deadline-retry-signal
```

开发历史保留：session55173 exit0使用2秒期限且只记录响应完成时间，首响应deadline后10181ms、第二后10500ms，两次HTTP200/各27 tokens。该记录不足以确认首次发送是在期限内还是已过期，不纳入“首次期限内/重试跨期限”的最终证明。随后把deadline设于prepare完成后、记录fetch startedAt；session67145 signal格exit1，首fetch在2秒内尚未返回就被真实signal取消，upstreamResponses=[]、fetch1/aborted receipt1、单cancelled estimated10/0/10/.000005。失败是probe误期待transport_error，不计产品失败，不称已得到真实完整上游usage；finally自有SSH/temp已清理。延长到20秒以取得首响应已返回后的取消交错，修正assert。

最终无signal格session35733 exit0：operationDeadline04:01:35.133Z，首fetch开始deadline前19980ms、实际HTTP200响应前19694ms已到wrapper，usage21/6/27；等deadline后受控抛fetch failed，第二fetch开始deadline后124ms、响应后402ms，HTTP200/21/6/27，两个请求body相同。第一receipt 4760f6da-c935-42bd-a61d-4e7cc674a0cd/attempt1/transport_error/incomplete，无responseBody/httpStatus；第二119a6ff9-9c95-43a1-8e8a-7e8e991f6eb9/attempt2/success/complete，582bytes原JSON逐字匹配。ModelRuntime仅一次usage21/6/27，Router单attempt 7fa7ea47-df25-4ed4-80a8-ce8b6f2ebefd/completed/provider27，built_in_estimate costUsd/knownCostUsd .0000195。重复settlement deepEqual。raw receipt无结构化计账/settlement身份，与既有retry粒度反例一致；不能把首27旁录补入权威账或称实付。

最终signal格session94000 exit0：operationDeadline04:02:04.717Z，首fetch开始deadline前19983ms、真实HTTP200/usage21/6/27在deadline前12552ms已到wrapper。等待期间同deadline的宿主signal取消，之后wrapper抛受控网络错误；生产发送层返回原C audit operation deadline reached，events=[]、fetch1，无第二发送。唯一receipt c0839729-c4aa-48ab-a129-74e7b4cb656c/attempt1/aborted/incomplete，无responseBody/httpStatus。Router单attempt 9ebc5569-1963-4dce-a23a-a524b0552240/cancelled，usageSource estimated、10/0/10、built_in_estimate costUsd/knownCostUsd .000005，重复settle相同。该估算是本地来源，不是首27的正确对账、provider实付或已知零；已发生发送也不同于先前stage拒绝fetch0的场景。

结论：真实provider首次调用在原期限内启动/返回，但仅传operationDeadline时仍可在原期限后重试；显式宿主signal是正向对照，不能弥补字段自身未下传。完整Gateway/sidecar可能有外围期限，既有顶层expired gate正向仍有效；不外推其所有路径都发送过期请求。受控wrapper延迟与抛错不代表自然网络故障或远端计算取消；本轮无跨进程accounting恢复、权限或ACP报文。沿用deadline P2及retry粒度问题，不新增/关闭编号，28项全部open，goal active/未通过/未验收。

仅写C既有probe及README/issues/coverage/completion-audit/evidence，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；无生产/测试/build/dist/部署/commit/push操作。最终两格terminal，原router.shutdown完成，自有SSH退出/temp删除，无活跃运行或等待句柄。最后为signal格补first start/response在期限前的断言（已取得输出满足），只做语法校验，不重发已证明请求。

## 2026-10-18 公开Gateway完成与model audit append屏障

上一轮期限/retry真实对照为progress。HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1，未改变。先查既有durability-barrier probe/evidence，独立Router默认append gate、真实EISDIR失败及诊断已存在，不重复这些同范围运行。本轮补其公开Gateway可达性。重读streamModel900-1011和accountingModelInvokerPort全文件：finishInvocation把state.finished设true后void sink.append并单独catch诊断，wrapper在delegate关闭后保存内存accounting，二者无append Promise交接。

扩展C既有real-gateway-retry-usage-probe --append-barrier，独立于abort/kill/no-usage/sink-only等模式。原真实WS Gateway→Session→native stdio sidecar→Router→Qwen流程保留，仍仅把首实际响应的完成标记受控移除以触发continuation，保留真实delta及usage。sink.stage原样同步写，sink.append调用原sink之前等待gate，两个Promise收集为appendWrites。submit结束后、gate仍未释放时，以官方SDK runs.get/result及RemoteGateway.runEvents读公开终态，递归读receipt/pending并记录原始host settlement；然后释放gate、await所有append，对比run及终态文件。finally也先释放gate并等待已开始append，再关自有句柄，不删除仍在写入的临时目录。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --append-barrier
```

初版session29902 exit1：官方SDK runs.get已返回，但runs.result在内部读取durable events时报run_not_found，错误Run c-real-gateway-retry-usage is not registered。此为既有scoped SDK result E-05的范围，未走完append对照，不将此session计完成或新增C问题。finally释放append、关闭Gateway/server/sidecar/proxy/SSH并删temp。修正probe为捕获/输出该错误，仅允许run_not_found；若result成功则仍验证completed/usage相等，不绕过业务run/events检查、不把该方法计通过。

修正后session92206 exit0。两个实际POST均HTTP200，usage首11490/6/11496、次11563/80/11643。两个append均已调用但gate未释放时：stageCount2/appendCount2、receipt0/pending2；pending分别requestLogId bd79d30a-828b-4988-9b66-c03f22473145/attempt1和13258672-e5c8-465f-ae3d-e0ff3ce03a83/attempt2，均logical c-real-gateway-retry-usage:model:1，无response/usage字段、responseCompletefalse。pending里的outcome success与completedAt=startedAt是初始stage数据，不称成功终态。

此时官方SDK runs.get和durable run已completed/revision91/lastSeq90，RemoteGateway.runEvents有90条含turn_completed，run usage23053/86/23139与两次实际usage之和一致；host settlement通过生产sidecar response已返回一次，coverage attempts、单attempt bb3a15d9-ad95-4f84-b7c6-c7356aaa8b8c/completed/provider11563/80/11643，built_in_estimate knownCostUsd .0059015000000000005。SDK result仍run_not_found，明确不计该方法通过。业务终态和内存settlement均早于模型audit append完成。

gate释放并await append后：两条receipt写入/pending0，SDK get完整record与释放前deepEqual。首receipt incomplete/responseCompletefalse/http200/1345bytes、保留真实usage11490/6/11496；次success/responseCompletetrue/http200/18382bytes、保留11563/80/11643。两者requestBody/deliveredResponse逐字匹配实际POST/交付body，无结构化usage/cost/settlement字段。run completed保持不变，没有把append释放当作新业务完成事件。

原probe后续独立Node transcript reader在append已释放后运行：104entries、read/replay diagnostics均[]、文件不变，两个标准usage事件与wire一致，turn_result/operation terminal/生产operation ledger recovery为known completed，usage及replay均23053/86/23139。这是独立冷读汇总正向控制；发生在gate释放后，不能回填“gate期间已冷恢复”，也不等于模型逐attempt持久结算。两次provider返回tokens不是provider实付；第二响应为真实continuation内容，不以exact回复文本作本探针验收条件。

结论：独立Router已知的append屏障缺口可达真实公开Gateway/Session/native stdio sidecar；run completed、SDK get及host settlement都不是M12 audit落盘确认。正常释放后写入成功属于对照，不消除暂停期间缺少durable terminal的窗口。受控sink延迟不是OS crash/磁盘故障，本次也没有跨重启settlement查询或未知operation reconciliation。沿用既有M12.c.2/M13.b.2/X05持久账门禁和retry粒度P1，28项全open，goal active/未通过/未验收，未新增/关闭编号。

仅C既有probe及README/issues/coverage/completion-audit/evidence更新；无生产/测试/build/dist/部署/commit/push，本轮无ACP或permission新报文，不重复环境部署探测。session terminal，append全部settled，自有SDK/client/server/Gateway/sidecar/proxy/SSH均清理，temp删除，无本轮活跃运行或等待句柄。

## 2026-10-18 append未完成窗口的独立Gateway冷读与同run重放

上一轮公开Gateway append屏障为progress；原session92206的独立transcript冷读在gate释放后，不支持gate期间跨进程结论。本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，只扩展已有probe --append-barrier-reader，要求同时传--append-barrier。重读InvocationStorage44-110、Gateway submit890-904及runGet/runEvents2471-2496：业务run路径直接读RunRegistry，未调用模型audit pending扫描。这是已读路径的边界，不靠全仓库未搜到名字断言所有恢复机制不存在。

新模式在原Gateway submit完成、两个append Promise仍被gate阻挡时，spawn独立Node进程，以同root/storage装配生产createLocalGateway/GatewayServer/RemoteGateway/官方SDK；只读旧run/events和SDK get/result，再提交完全相同request material/同runId收集重放。父进程验证before/after run和events deepEqual、重复提交事件逐项一致、新POST0，两个pending完整record前后deepEqual、receipt仍空。独立进程error/exit监听spawn后立即安装，60s超时强制结束，finally关闭自有SDK/client/server/local；原进程在验证完毕后才release append并await全部写入。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --append-barrier --append-barrier-reader
```

session72297 exit0，子进程exit0。实际Qwen两POST HTTP200，首usage11490/6/11496、次11563/73/11636，总23053/79/23132。原gate期间stage2/append调用2、receipt0/pending2，业务run completed/revision85/lastSeq84、84events；host settlement已回单attempt9c38a668-d5d3-4f40-a220-81cd6219a887/completed/provider11563/73/11636、built_in_estimate knownCostUsd .005891。此本地估算不等于provider实付，单attempt继续不包含首已报告用量。

独立Gateway在gate仍未释放时读同run completed/usage23053/79/23132，before/after完整record相同、events完整相同；相同input同run精确重放84事件，新增providerPosts0。SDK runs.get同为completed/usage一致，runs.result捕获run_not_found（既有E-05），不计此方法通过。父进程确认receipt仍0，pending两个完整record与启动子进程前相同：requestLogId c1b1443e-b9da-4c46-a54e-644cde62f6fd/attempt1及ebcd525c-27ee-41ed-8019-0d6fccb99754/attempt2，初始responseCompletefalse、无response/计账字段。没有因新Gateway构造、读取或同run重放清理pending/补造receipt。

随后释放append：两条receipt/pending0，SDK run完整record与释放前不变。首incomplete/http200/1564bytes，次success完整/http200/16789bytes，分别保留真实usage，requestBody及deliveredResponse与wire一致。既有独立transcript reader再读98entries、read/replay diagnostics=[]/文件不变，标准usage两条、turn_result/operation terminal/ledger恢复及replay汇总均23053/79/23132。这里明确有两种独立读取：gate内新Gateway run冷读、gate后transcript reader，不混淆时间或证明范围。

结论：在模型audit尚无terminal receipt时，独立Gateway业务run冷读和同run幂等重放仍可成功，但不核对或恢复audit pending。防止重复模型发送为正向控制，不是M13持久结算恢复或M17 unknown reconciliation。原宿主始终存活，原内存terminal仍在gate等待；这不是原宿主SIGKILL/OS crash或真实故障恢复，不证明新runId的执行安全。与旧独立端口settlement冷查询must be closed共同界定业务run、audit和账的不同持久边界，沿用M12.c.2/M13.b.2/X05失败；不新增/关闭问题，28项全open、goal active/未通过/未验收。

仅C既有probe及README/issues/coverage/completion-audit/evidence更新，无生产/测试/build/dist/部署/commit/push；本轮无新ACP/权限报文或部署验证。父/子均terminal，append已settled，finally清理自有Gateway/SDK/server/client/sidecar/proxy/SSH/temp，无活跃运行或等待句柄。

## 2026-10-18 local.dispose与尚未完成的model audit append

上一轮gate期间独立Gateway读/重放为progress。HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1。只读LocalGatewayLifecycleBundle全文件、createLocalGateway613-614/1497和InvocationStorage83-137：local生命周期依次关闭Gateway、subagent、Router、session MCP、项目runtime、session execution、telemetry，但没有ModelInvocationLogSink的flush/drain；sink接口只有同步stage和异步append，Jsonl内部writeTail没有交给lifecycle。这里审查实际装配，不能单由接口缺名字认定所有写盘路径必失败。

扩展C既有Gateway probe --append-barrier-dispose，要求--append-barrier。原真实WS/Session/native stdio sidecar/Router/Qwen内部retry保持；sink.stage原样、append在原sink调用前等gate，计appendCompleted只在原append成功后递增。业务submit及SDK/get/events取证完成、gate关闭时，调用真实local.dispose并保存Promise，200ms后读disposeSettled、appendCompleted及receipt/pending；随后总会释放gate、await全部append和dispose，再继续原收据/wire及独立transcript冷读检查。finally也释放gate并等待两个操作，避免临时目录删除与写入重叠。未拦截或替换dispose实现。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --append-barrier --append-barrier-dispose
```

session75043 exit0。实际两POST HTTP200，首usage11490/6/11496、次11563/92/11655，合计23053/98/23151。gate期间业务run/SDK get已completed/revision104/lastSeq103、103events，host settlement单attempt7d74033b-e8c7-4d22-aaae-8e2f97ca777c/completed/provider11563/92/11655、built_in_estimate knownCostUsd .0059195。SDK result继续既有scoped E-05/run_not_found，未计通过；两次用量总和与逐attempt账的差异保留，估算不当实付。

调用local.dispose后203ms观察：disposeSettledtrue、appendCompleted0、receipt0、pending2。这是实际dispose Promise已经完成且audit终态尚未写入，不是观察超时推断dispose卡住。两个pending requestLogId e6a210eb-705e-4f5f-9dcf-bb611b8954b4/attempt1与c42300b2-6e54-4a89-b01b-67ca81c80368/attempt2，仍初始stage状态/responseCompletefalse，无response/计账字段。probe本次输出观察值，未把dispose true写成通用产品成功断言。

gate释放并await后，append完成、两条receipt/pending0。首receipt incomplete/http200/1564bytes，次success完整/http200/21066bytes，原usage各自保留；body与真实POST/交付response逐字匹配，raw receipt无结构化计账字段。SDK run完整record在dispose及释放前后deepEqual，usage23053/98/23151未变。既有独立transcript reader117entries、read/replay diagnostics=[]/文件不变，标准usage两条与wire一致、turn_result/operation terminal/ledger恢复/冷replay均同总量。该冷读在gate释放后，不能代替dispose返回时已经完成audit恢复证明。

结论：正常local.dispose在此受控注入sink场景下没有等待已开始的model audit append；宿主关闭Promise也不能充当M12持久确认或M13账恢复承诺。原sink实际append在gate后正常成功，是清理对照，不修复gate期间窗口。这里没有关闭Node进程、SIGKILL、OS crash、真实磁盘慢或所有后端组合，不声称所有默认Jsonl调度必然丢盘，也未运行新ACP/权限报文或部署。沿用M12.c.1/c.2及X05/X12 owner排空/持久账门禁，28项全部open、goal active/未通过/未验收，不新增/关闭编号。

仅C既有probe及README/issues/coverage/completion-audit/evidence更新，无生产/测试/build/dist/部署/commit/push。session terminal、dispose及append均settled，自有SDK/Gateway/client/server/sidecar/proxy/SSH/temp全部清理，无本轮活跃运行或等待句柄。

## 2026-10-18 正常deny/timeout后续turn真实用量与独立冷汇总

上一目标轮只核对检查点及文档链接，没有新增审核证据，分类为no progress；此前local.dispose实际运行则为progress。本轮选择缺少的正常permission分支计账对照，不重复append窗口。HEAD复核仍44440c9fd23eacc73d0826e662f746bd28da5aa1；重读matrix flags、receipt identity、includeUsage cold reader与followup分支，以及AgentTranscriptProjections303-322：turnSummary只从turn_result累计usage，标准model_stream_event并不单独补账。

扩展既有real-gateway-permission-matrix-probe，允许--include-usage与--permission-followup --case=deny|timeout组合。生产Gateway→WS/RemoteGateway→Session→默认source stdio sidecar→真实Qwen原链不变，Router disabled、合法content-array audit工具、标题null、suggestion关闭；provider extraBody请求stream_options.include_usage=true，proxy透明转发。首turn原有wire/receipt/live/run/独立reader检查保留；下一turn新增response逐字匹配、唯一wire usage对齐live/run、三次stage/append身份、原run deepEqual，第二独立Node只读原JSONL验证两个success结果/三条标准usage/全session replay与文件不变。新reader在spawn后立即注册error/close、60s超时，finally清timer及回收，不写transcript。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-followup --case=deny
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-followup --case=timeout
```

开发失败session84025 exit1保留：首turn两次HTTP200分别3494/27/3521、3615/49/3664，live/run及首轮独立replay均7109/76/7185；第二reader返回内部result.type=success，但新增probe误期待completed，assert退出。该断言混淆Gateway state与AgentTurnResult，不是产品失败，不能把此轮宣称完整followup用量验证成功；未输出第三请求完整汇总，不补造其数值。finally回收自有Gateway/sidecar/proxy/SSH/temp。修正断言为success，语法检查后重跑。

最终deny session36126 exit0：首run c-real-permission-deny-2 completed/revision70/lastSeq69/finishReason completed；两笔真实HTTP200为3495/27/3522、3616/55/3671，live/run/首reader均7111/82/7193。requestLogId分别1cb2033a-f7a6-4368-b0f1-1d39d61f84ef、52742c6f-287b-46c2-9bbc-7c70a1d94af4，logical分别model:1/model:2且attempt各1；toolCallId chatcmpl-tool-a92083bef81e4ddb与continuation tool result一致。native archive97entries/一调用一结果，结果commit receipt26c1674f-253f-46c7-a97b-bc0497823d1a/operation70236b9b-12f7-455a-84b4-e8ecaf0d2b77。pending0、late allow deliveredfalse、工具execute0。

deny下一run c-real-permission-deny-2-after-deny completed/completed，无error或permission请求；唯一HTTP200/3690/6/3696与live/run一致，requestLogId5f117fca-03cb-4b12-9488-8bfcf87c385d/logical该run:model:1/success完整。三次POST/三条raw receipt及stage/append均对应，request JSON与response字节全匹配。第二独立reader119entries、read/replay diagnostics=[]、两个success结果、三条标准usage逐笔一致，session replay10801/88/10889、fileUnchangedtrue；旧run完整record不变。

最终timeout session27727 exit0：使用生产permissionTimeoutMs1200，无显式decision或取消注入。首run c-real-permission-timeout-3 completed/revision78/lastSeq77/finishReason completed；两笔真实HTTP200为3493/27/3520、3617/63/3680，live/run/首reader均7110/90/7200。requestLogId分别adb58c45-e10a-4482-8ff6-648c69bcbcc0、74cdb86b-5645-46f6-a2de-ed9274b30119，logical分别model:1/model:2且attempt各1；toolCallId chatcmpl-tool-91d62d33e33e9526与continuation一致。native archive105entries/一调用一结果，结果commit receipt5ce935e5-c51a-4c7b-900e-76e1b304dc95/operationb9363939-bc9c-4e6a-bf3d-84710012be71。pending0、late allow deliveredfalse、execute0。

timeout下一run c-real-permission-timeout-3-after-timeout completed/completed，无error或permission请求；唯一HTTP200/3699/6/3705与live/run一致，requestLogId2d7b50df-3bf2-443e-81fb-0fe6d30e2287/logical该run:model:1/success完整。三POST/三raw receipt/stage/append一一对应，body/response匹配。第二独立reader127entries、diagnostics=[]、两success/三标准usage逐笔相同，session replay10809/96/10905、文件不变，旧run完整record仍相同。

结论：正常显式deny和生产权限timer超时在本配置下均能保留两turn实际已报告tokens，不能把取消后的空汇总推广为所有permission分支必然丢量。三条raw receipt均无usage/cost/settlement结构化字段，raw响应含usage可读不等于模型attempt持久结算；Router disabled且未查询Router账，不宣称费用等于tokens、已知零费用或实付。独立进程只读transcript，原Gateway仍在运行，不是替换Gateway/跨进程pending permission恢复或crash；未运行ACP报文/标准client，未新增provider协议组合。ACP未实现、取消/unknown/持久账及部署门禁保留，28项全部open、goal active/未通过/未验收，不新增或关闭编号。

本轮仅C现有probe和六份审计文档更新；无生产代码、测试、build/dist、构建部署、commit/push。最终两个运行均terminal，读进程已退出，finally关闭自有Gateway/server/client/stdio sidecar/proxy/SSH并删除temp，无活跃运行或等待句柄。未重复无变化部署探测或无关全套测试。

聚焦校验：最终probe node --check exit0；六份文档50个相对链接存在、37个mjs均在README登记、P-heading28，文档及改动probe无行尾空白。C仍为untracked，直接文件校验不以git diff --check空输出替代；以上只验证证据材料一致性，不升级产品验收。

## 2026-10-18 真实Gateway同WS竞争权限裁决的单次消费

上一轮deny/timeout跨turn用量与冷汇总为progress，本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。已读GatewayInteractionCoordinator全文件：decidePermission同步consume、缺entry即false，再resolve并返回true；GatewayPermissionBus全文件：consume先检查binding，再同步delete entry并dispose registration，没有await窗口。InProcessGateway2690-2740仅委托；GatewayWsConnection80-190/488-520回填本连接binding，独立sdk control为另一政策分支。本轮未使用独立sdk control，不据当前测试推断其行为。搜索时猜测的src/gateway/interaction、src/session/interaction与NativeInteractionReconnectPort路径不存在，后续使用已存在文件；路径缺失不作为产品缺口依据。

扩展既有matrix --permission-competing，要求--receipt-identity --include-usage --case=allow|deny，与abort/followup互斥。沿用合法工具/真实Qwen/生产Gateway WS→Session→默认source stdio sidecar、Router disabled、标题null、无suggestion。permission请求出现且首收据完成后，在同一WS依次调用两个相反decision Promise再Promise.all；断言首true/次false。按首提交顺序分别运行allow/deny、deny/allow；没有声称两决策同时进入JS handler。完成后分页native archive只统计entry.message.content，核对一调用一结果；再次同时投递allow/deny均false，run完整record不变、实际POST仍2。原includeUsage逻辑检查真实body/response与两收据逐字相等、live/run及独立JSONL reader汇总一致。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-competing --case=allow
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-competing --case=deny
```

allow/deny session33020 exit0。两个相反decision的outcomes为[{delivered:true},{delivered:false}]，完成后allow/deny均false；probe的一调用一结果、pending0、工具1、原run不变/POST2断言通过。真实两次HTTP200：3494/27/3521及3541/12/3553，合计7035/39/7074，live/run/原JSONL结果/独立replay一致。requestLogId c690767d-9056-43a8-a2ee-c44f4534fed5、97993877-6f98-499b-bc1c-b921064ebd39，logical分别c-real-permission-allow-1:model:1/model:2，accountingKeys=[]。完整冷观察原日志由工具返回但本轮模型侧输出被截断，不回填未见的allow archive条数或commit ID；核心数值与上述通过的内部断言范围保留。

deny/allow session7626 exit0。decisions[deny,allow]对应true/false；完成后两裁决均false、pending0、工具0、POST2、run完整record不变。首run completed/revision71/lastSeq70、finishReason completed；两真实HTTP200 usage3494/27/3521与3615/56/3671，live/run及冷replay7109/83/7192。requestLogId3a68211e-de9d-4165-9222-6245c098249c、f924c45e-db7d-4880-bc8f-94f140227e81，logical分别c-real-permission-deny-2:model:1/model:2，各attempt1、hasSettlementIdfalse。toolCallId chatcmpl-tool-ba4fc1ef04ac8b16与续接一致；native archive98entries/一调用一结果，result commit receipt89dba2d8-0fcd-4f64-b568-cab85b52e5f0/operation9046373c-c585-4032-adad-4aad7cbded8b。独立reader98entries、read/replay diagnostics=[]/fileUnchangedtrue、两个标准usage sequence24/93、success/turns2，operation terminal及恢复均completed且相同usage。

结论：同一连接的有序竞争裁决在两种顺序下仅一次消费、工具副作用跟随获消费决策，完成后重复请求没有再次发模型请求。它是权限单次消费的局部正向控制，不证明多个client竞争、timer/取消同时到达、断连或跨进程pending恢复；不关闭此前permission取消双结果/下一turn失败。两收据保存完整原始usage但结构化费用/settlement仍缺，Router disabled无Router账查询；tokens非美元实付。无ACP报文/标准client/provider其他协议或部署验证，不将Gateway decision当ACP selected option往返。

仅C既有probe及六份文档更新，无生产代码/测试/build/dist/构建部署/commit/push。两次真实运行均terminal，finally回收自有Gateway/server/client/stdio sidecar/proxy/SSH/temp，无活跃等待句柄。沿用28项全部open、goal active/未通过/未验收，不新增或关闭问题。

聚焦校验：最终probe node --check exit0，六份文档50个相对链接存在、37个mjs README登记完整、28个P-heading，文档及probe无行尾空白。未运行无关全套测试；这些文件检查不是产品验收。

## 2026-10-18 两个公开SDK控制连接竞争同一permission

上一轮同WS竞争裁决为progress，但未触达独立SDK控制资源分支。本轮HEAD复核仍44440c9fd23eacc73d0826e662f746bd28da5aa1。复读GatewayWsConnection488-517：clientName=sdk且本连接未拥有session interaction时，permission_decide不回填当前连接binding，属于明确注释的资源政策，不能直接报为绕过缺陷。packages/sdk/src/client.ts3204-3274显示每次createPilotDeckClient独立创建control transport，query另建transport；3742-3804的permissions.list/respond实际经Gateway wire，SDK验证delivered为boolean；types1598-1611声明权限响应独立Query回调。本轮使用公开SDK，不替换transport factory或server dispatcher。

扩展既有matrix --sdk-control-competing（要求--permission-competing）。两个独立createPilotDeckClient实例用相同server URL/token/projectKey；原web持有真实turn且保持在线。首permission出现/收据完成后，两SDK各permissions.list验证唯一同requestId，再各permissions.respond相反decision，两个Promise发起后一起等待。仅断言唯一deliveredtrue，按实际获消费decision决定工具应执行1或0，不预设跨socket到达顺序。完成后两SDK各list为空、各重复respond为false，原web重复allow/deny也false，原run不变/POST仍2；finally关闭两个SDK。原合法工具、真实Qwen、生产Gateway/WS/Session/default source stdio sidecar、Router disabled、标题null/suggestion关闭和raw/usage/cold reader检查保持。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-competing --sdk-control-competing --case=allow
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-competing --sdk-control-competing --case=deny
```

allow/deny session47468 exit0。两个SDK均读到request d459288c-6f87-4e41-816b-b3b8869f08cd/toolCall chatcmpl-tool-8408cf996482e19d；outcomes true/false，effectiveDecision allow，工具1。native archive64entries、一调用一结果，result commit receipt757ef124-32e2-4e1a-a1be-caabcdb06997/operation2c30680b-af06-4c31-b1e9-b335c9b274c8。双SDK pendingAfter[[],[]]/重复false，web重复false，POST2、run完整不变。run completed/revision34/lastSeq33/finishReason completed，usage7037/49/7086；实际HTTP200两笔3494/29/3523、3543/20/3563。requestLogId b5c8b09c-f719-4993-bf60-3072c0f85542、55f84e7b-3a41-4ea0-94bf-b04e26e4d74c，logical分别c-real-permission-allow-1:model:1/model:2，accountingKeys=[]。body/response逐字匹配raw receipt，独立reader64entries、diagnostics=[]/文件不变，live/run/原结果及replay同总量。

deny/allow session29550 exit0。双SDK读到request1ee541e0-d3a9-48ca-8aee-e84c80f6c0da/toolCall chatcmpl-tool-bb60e8dee6d6a4ab；outcomes true/false，effectiveDecision deny，工具0。native archive106entries、一调用一结果，result commit receiptd9fa731d-0102-42de-b348-77a90fd89cea/operationf17ac164-cac0-4473-ad86-daca703ad8d5。双SDK之后list空/重复false，web重复false，POST2/run不变。run completed/revision79/lastSeq78/finishReason completed，usage7101/91/7192；真实HTTP200两笔3490/27/3517、3611/64/3675。requestLogId5c823319-54be-4f10-aba9-c05a3d7da2c8、4fedb416-9121-40bc-b9ce-9633a1dd629f，logical分别c-real-permission-deny-2:model:1/model:2，accountingKeys=[]。body/response与raw receipt一致；独立reader106entries、diagnostics=[]/fileUnchangedtrue，live/run/结果与冷replay同总量。

结论：两个公开SDK控制连接在本场景竞争同一pending仍仅一次消费，副作用与实际消费决策一致；同WS正向控制的适用范围现在扩到此多连接资源路径。两个顺序恰为首发请求获消费是本次观察，不保证跨socket公平性或先提交必胜；没有模拟handler同时执行。原web一直在线，无timer/cancel/断连重叠、SDK Query permission callback或跨进程pending恢复，不能关闭取消双结果/下一turn失败及重启门禁。原始收据可含usage但没有结构化账/settlement，Router disabled无Router账查询，provider tokens不等于美元实付。无ACP报文/标准client，亦无新的provider协议或部署证据；ACP/持久结算/部署缺口保留，28项全open、goal active/未通过/未验收。

只更新C既有probe及六份文档，无生产代码、测试、build/dist、构建部署、commit/push。两次运行均terminal，双SDK及独立reader退出，finally回收自有Gateway/server/client/stdio sidecar/proxy/SSH/temp，无活跃运行或等待句柄；未重跑无变化部署探测或无关全套测试。

聚焦校验：最终probe node --check exit0；六份文档50个相对链接存在、37个mjs README入口完整、P-heading28，文档及probe无行尾空白。C为untracked，采用直接文件校验；这些检查不升级产品验收。

## 2026-10-18 原Web断开后无rebind的公开SDK权限裁决

上一轮两个公开SDK控制连接竞争有真实输出，为progress，但原web一直在线。本轮HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1；读GatewayWsConnection1-82：handleClose调用disconnectInteraction，pending使preserveTurn=true而不abort；GatewayInteractionCoordinator88-125、InteractionReconnect171-205显示disconnect删除current binding、清pending request的binding但保留pending，decide同步consume。该明确的同进程保留策略需要与跨进程pending不可恢复分开。

扩展既有ws-permission-reconnect-probe --sdk-control-after-disconnect，要求--sdk-observation --include-usage。沿用合法audit工具、真实Qwen、生产Gateway/WS/Session/default source stdio sidecar，Router disabled、标题null/suggestion关闭、显式sink。首web在permission_request后真实close，等待宿主binding变undefined；第二web只读run/events，不调用reconnectInteraction，不提交turn。公开SDK runs.reattach/observe与permissions.list/respond使用独立control资源；批准前断言同pending/binding undefined，先用旧binding投递allow验证false，再SDK批准。完成后SDK空pending/迟到deny false、binding仍undefined，原web stream已结束且没有turn_completed。原有wire/receipt/独立JSONL冷reader与SDK连续游标检查保留，正常finally等待SDK close。

```sh
node --check docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs --sdk-observation --include-usage --sdk-control-after-disconnect
```

session99676 exit0。原binding f3d32973-be26-4ce2-b259-db965f2efa94/generation1；新只读web binding ccdd0558-f846-43b4-a28f-9c7f9f8a1473/generation2没有接管session，批准前后current binding均undefined。SDK list唯一request afc1a459-1236-4229-bf4c-23a664d13d8b/toolCall chatcmpl-tool-ad35635f5f5ded8d；旧binding裁决deliveredfalse、SDK allow deliveredtrue。tool一次，实际第二请求完成；之后SDK list[]、迟到deny deliveredfalse。原web事件仅到permission_request后client_stream_error，无turn_completed；这不是恢复原socket stream。

run completed/revision35/lastSeq34，modelRequests2，usage7026/51/7077。真实两POST HTTP200：3488/30/3518及3538/21/3559；requestLogId9825b42d-8743-4b8c-bd54-0dad06a34fea与32566976-743f-472e-af42-cdc456edb0a7，logical分别c-ws-permission-reconnect-run:model:1/model:2，responseBytes4703/5205、两success完整raw收据逐字匹配request/response，accountingKeys=[]。独立reader66entries、read/replay diagnostics=[]/fileUnchangedtrue，两标准usage各匹配wire，turn_result/operation terminal/冷replay均总7026/51/7077。原始用量可读不能当结构化settlement或费用恢复。

SDK reattach时running，prefixSeq7；observe limit2在running期间显式轮询，20个非空页覆盖seq8..34、46空poll、无gap，完整tail与runEvents deepEqual，finalCursor34，终点空页；SDK get最终completed。SDK runs.result仍run_not_found/Run c-ws-permission-reconnect-run is not registered，沿用E-05，不计该方法通过。SDK cursor读回是明确查询，不代表自动续原stream。

结论：本配置下原web断开并未终止待审批turn，独立SDK资源无需新的session binding即可消费保留pending，工具/模型续接及token汇总正常。没有退出宿主、重启恢复、timer/cancel重叠或新run执行，不能关闭跨进程pending、取消双结果/下一turn失败与M13持久账问题。无ACP报文或标准client，Gateway策略不自动成为ACP断连政策验收；无其他provider协议、真实美元实付或部署证据。保持28项全部open、goal active/未通过/未验收。

仅C既有probe及六份审计文档更新，无生产代码/测试/build/dist/构建部署/commit/push。运行terminal，独立reader退出，SDK/web/Gateway/server/stdio sidecar/proxy/SSH/temp全部finally清理，无活跃运行或等待句柄；未重复部署探测或无关全套测试。

聚焦校验：最终probe node --check exit0；六份文档50个相对链接存在、37个mjs均有README入口、P-heading28，文档及probe无行尾空白。C仍untracked，直接文件校验不由git diff --check替代；该检查不升级产品验收。

## 2026-10-18 原Web断开后无人裁决的生产权限timer

上一轮无rebind的SDK批准路径为progress；本轮补无人有效裁决时的pending期限。HEAD复核仍44440c9fd23eacc73d0826e662f746bd28da5aa1。读取createGatewayPermissionHook45-175：注册pending后设置生产timer，超时经bus.consume/resolve deny并附timeout outcome，finally清timer、移除signal listener及dispose registration。timer不依赖Web reconnect，不能将它与operationDeadline或turn取消混为同一门禁。搜索时不存在的src/agent/hooks与src/cli/bundles仅为路径猜测，实际实现从已存在的gateway/permission定位，不作缺失实现证据。

扩展原reconnect probe --timeout-after-disconnect，要求--sdk-control-after-disconnect --sdk-observation --include-usage。沿用真实Qwen/Gateway WS/Session/default source stdio sidecar、Router disabled、合法工具、标题null/suggestion关闭、raw sink及独立冷reader。仅此模式临时Gateway permissionTimeoutMs设8000，留出SDK setup/list窗口；原web收到permission后close并等待binding释放，第二web只读，不rebind。旧binding allow预先返回false；SDK先list同pending，不发当前有效裁决，轮询到pending空后等durable terminal，再迟到allow应false。核对工具0、continuation唯一tool结果含Permission prompt timed out。最后添加ID匹配和permission_denied唯一断言，已有输出满足，仅语法检查，不重复真实请求。

```sh
node --check docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs --sdk-observation --include-usage --sdk-control-after-disconnect --timeout-after-disconnect
```

session14326 exit0。SDK初始list唯一request f350c029-021e-4c70-bb81-3bc49e3015ab/toolCall chatcmpl-tool-80a2a11f1032085b，current binding undefined，reconnectInteractionCalledfalse。配置timer8000ms，首permission事件本地观察后8263ms采样到pending空、工具0；该数值包含传输/轮询调度，不是timer触发的精确时间，也非性能上界。没有有效approve或deny输入；旧binding allow false不消费pending。完成后SDK list[]、迟到allow false，binding仍undefined。原web仅到permission后client_stream_error，无turn_completed。

实际第二POST中恰一role tool，tool_call_id匹配上述ID；content明确TOOL_ERROR[permission_required][audit_tool][ask_user]、Summary: Permission prompt timed out.，保留原始timeout原因。durable events恰一permission_denied，工具未执行，modelRequests2。run completed/revision79/lastSeq78、usage7100/93/7193。真实两HTTP200 usage3487/29/3516及3613/64/3677；requestLogId3f02268f-7f23-41e6-859b-dea4c868258f和b5546fef-06e1-4827-a9be-cef2e76c2a30，logical分别c-ws-permission-reconnect-run:model:1/model:2，responseBytes4370/14793，raw request/response逐字匹配、两success/complete、accountingKeys=[]。

SDK reattach running、prefix7，显式observe(limit2)连续seq8..78无gap且完整tail与runEvents一致，finalCursor78、终点空页、observedWhileRunningtrue；555次空poll只作本次观察，不当服务性能指标。SDK get completed，scoped result仍run_not_found/Run c-ws-permission-reconnect-run is not registered（既有E-05，不计该方法通过）。独立Node原JSONL reader108entries、read/replay diagnostics=[]、文件不变，两标准usage匹配wire，turn_result/operation terminal/replay均7100/93/7193。

结论：同宿主保留turn在原web断开、无人有效裁决时，生产权限timer仍消费pending并阻止工具副作用，模型能续接拒绝结果，token汇总正常。它是权限超时的正常拒绝，不是turn abort、模型请求deadline、远端取消、crash/跨进程pending恢复；原stream未恢复。raw响应含usage不构成结构化模型费用账，tokens非美元实付，Router disabled且无Router settlement查询。ACP标准client/报文及部署未运行，28项全部open，goal active/未通过/未验收；不新增或关闭问题。

只更新C既有probe和六份审计文档，无生产代码/测试/build/dist/构建部署/commit/push；运行terminal、独立reader退出，finally已清理自有SDK/web/Gateway/server/stdio sidecar/proxy/SSH/temp，无活跃运行或等待句柄。未重复无变化部署探测或无关全套测试。

聚焦校验：最终probe node --check exit0，六份文档50个相对链接存在、37个mjs README登记完整、28个P-heading，文档及probe无行尾空白。直接读取untracked的C目录检查，不以git diff --check替代；不升级产品验收。

## 2026-10-18 真实内部retry与原生stats持久投影冷重建

上一轮断连权限timer有真实输出，为progress。本轮HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1。此前真实retry探针明确stats disabled，不能据raw receipt无usage/cost字段推出所有持久存储无结构化记录。复读RouterRuntime740-812/925-986：finally用outcome或最后usage构造一次observeRequest与onAttemptAccounting，二者同一Router attempt；RouterUsageObserver全文件把observeRequest交给TokenStatsCollector。collector1-240/421-475定义结构化invocationId/attemptId/status/usageSource/usage/cost/costSource，observe同步append并更新global/session/model，constructor从JSONL重建。此为统计投影，不是ModelInvoker settle恢复API。

扩展既有real-router-internal-retry-settlement-probe --persisted-stats，要求--reported-usage-retry。仅在临时root/router-stats开启原生stats/filePath，未注入usageObserver。沿用source ModelRuntime/Router/port与真实Qwen；首实际HTTP200响应仅受控移除finish标记及DONE，保留真实内容/usage以触发内部continuation。等待两raw append、重复settle一致，读取stats.jsonl与global/session/model，对照结算attempt及最后wire用量；正常shutdown原Router，再启动独立Node生产TokenStatsCollector读取同文件，deepEqual全部投影及requestLog，前后文件不变。子进程spawn后立即监听error/close、60s超时及finally回收；Router移入finally清理。该读取会打开collector描述符，但无observe，不宣称纯只读文件打开或crash恢复。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs --reported-usage-retry --persisted-stats
```

开发失败session91385 exit1：JSON落盘usage与内存usage的token数值相同，比较失败因内存保留cacheReadTokens/cacheWriteTokens/nativeCost的undefined键，JSON省略这些键；新增probe误用原对象deepEqual，不是产品丢失已知cache或nativeCost。输出只见第二usage94/64/158，不补造该轮首笔或冷恢复值。finally关闭Router/SSH/temp。改为JSON表示比较，session bucket也先按JSON表示冻结，再重跑。

最终session6465 exit0。两次真实POST均HTTP200，provider与标准事件/两raw receipt原始usage分别21/6/27、94/45/139，共115/51/166。单logicalCall c-router-retry:model:1；raw requestLogId8c247078-0692-48b9-8dc3-a4f6a8c00c6c/attempt1/incomplete/1557bytes及cc7b643b-9008-4b55-bf96-dcffb438e4f1/attempt2/success完整/10574bytes。两raw收据无结构化usage/nativeCost/costUsd/settlementId，但各自原响应usage仍可读。ModelInvoker settle与重复settle一致，单attempt50b6cf92-591d-41cc-a197-3fa8b9624b27/completed/provider usage94/45/139，knownCostUsd .00011449999999999999/costSource built_in_estimate。

原生stats.jsonl只有一条，包含相同invocationId/attemptId/status completed/usageSource provider、session c-router-retry-session/turn turn、audit/Qwen3.5-27B/main，usage94/45/139；cost.input .000047/output .0000675/cacheRead0/total .00011449999999999999、source built_in_estimate。global totalRequests1/totalInputTokens94/totalOutputTokens45；session aggregate及model/main角色均同139tokens/同cost/source。原Router正常shutdown后独立Node重建snapshot/session/requestLog/models均与原deepEqual，fileUnchangedtrue且父进程重读字节相同，没有新provider发送。

结论：生产原生stats有结构化、可冷重建的持久统计投影，是必须保留的正向证据；不能再笼统声称“所有持久账都不存在”，也不能将rawReceiptAccounting缺字段扩成该断言。但这个投影继承Router attempt粒度，只计最后139、遗漏首已报告27，与内存settlement反例一致；重建投影不恢复漏项、不证明旧ModelInvoker settle可查询或逐发送去重。两次响应tokens不是provider美元实付，built_in_estimate亦非实付。首finish受控变换非自然网络故障；本轮无完整Gateway/SDK聚合、ACP/权限报文、取消/崩溃或部署验证，不外推统计已接入所有界面。

最终为输出字段durableAccountingPresent改名rawReceiptAccountingPresent，明确该布尔只扫描raw receipt，已有断言不变；此命名编辑仅语法校验，不重发真实请求。沿用retry P1，不新增/关闭问题，28项全open、goal active/未通过/未验收。仅C既有probe及README/issues/coverage/completion-audit/evidence更新，无生产代码/测试/build/dist/构建部署/commit/push；两轮均terminal，最终cold reader退出，自有Router/SSH/temp均清理，无活跃运行或等待句柄。

聚焦校验：最终probe node --check exit0；六份文档50个相对链接存在、37个mjs README登记完整、P-heading28，文档与probe无行尾空白。未运行无关全套测试；直接文件检查不升级产品验收。

## 2026-10-18 stats已恢复时新Router模型端口的旧结算查询

上一轮session6465实际证实stats结构化投影及冷重建，为progress；但独立reader仅创建TokenStatsCollector，旧ModelInvoker冷查询也仍是stats disabled的历史场景。本轮补新生产Router在同原生stats enabled条件下的settle入口。HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1；重读routerModelInvokerAdapter1-94及accountingModelInvokerPort全文件：attempts与snapshots均按prepared弱引用/调用身份保存，wrapper settle仅返回已保存snapshot，否则must be closed；没有把stats记录交回settle的接线。

扩展既有internal-retry probe --stats-settlement-restart，要求--persisted-stats且后者要求--reported-usage-retry。真实Qwen/ModelRuntime/Router/port与首响应完成标记受控删除保持，原Router完成后等待raw append/重复settle、读取stats，正常shutdown。独立子进程改为实际createModelRuntime/createRouterRuntime/createRouterModelInvokerPort，以同router配置/stats文件构造；实际新Router原生observer重建stats，非注入collector。query上下文使用同invocationId及同root Jsonl sink，fetch/stage/append被动计数；fetch一旦调用即受控拒绝以避免意外发送。只prepare，不stream；依次查询序列化旧prepared、新prepare对象的settle，记录错误。cold reader原global/session/model/requestLog deepEqual、stats文件不变与receipt字节不变检查保留，子进程finally shutdown新Router。原有spawn即时error/close监听、60s限时/回收保持。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-internal-retry-settlement-probe.mjs --reported-usage-retry --persisted-stats --stats-settlement-restart
```

session90327 exit0，独立进程exit0。两实际HTTP200 usage21/6/27与94/21/115，标准事件/两raw响应各保留同值，共115/27/142。原结算单attempt520a6e5c-0a7d-43f0-9293-7c56164ea96c/completed/provider usage94/21/115，knownCostUsd .0000785/costSource built_in_estimate；重复settle一致。raw receipt13a63cfe-69f8-467d-a769-ca572f11bc1b/attempt1/incomplete/1557bytes与83ea91db-3c02-4890-a738-185ac6ef654f/attempt2/success完整/5179bytes，共同logical c-router-retry:model:1；rawReceiptAccountingPresentfalse只指收据顶层计账字段。

原生stats.jsonl单条有同invocationId/attemptId/status/usageSource/usage94/21/115，cost.input .000047/output .0000315/total .0000785/built_in_estimate。独立新Router的global totalRequests1/input94/output21、session含原requestLog和model/main角色totalTokens115均与原deepEqual，说明实际装配已重建持久统计，并非新stats为空。

在同一新Router实例中，serialized-original-prepared与fresh-prepared-same-request两次按旧invocationId c-router-retry:model:1查询均报Model invocation must be closed before settlement.；fetchCalls0/stageCalls0/appendCalls0。子进程stats文件不变，receipt不变，父进程复读stats及raw字节相同。统计中的旧身份和费用投影没有被端口自动恢复为可查询旧settlement，也没有因查询重新发送模型或补造收据。

结论：这一对照补足stats enabled的实际新Router接线范围，统计冷恢复可用与旧端口settle不可查同时成立；不能把前者当后者已实现。首27tokens仍未计入stats/原账，沿用retry粒度反例；不是一个已实现restore API的测试，也不证明所有存储后端或Gateway恢复能力。受控首finish删除非自然故障，正常Router关闭非crash，prepared序列化是显式模拟，不伪称对象跨进程保持引用身份。provider tokens/本地built_in_estimate不等于美元实付。无新ACP/权限报文、其他provider SDK或部署检查；原门禁保留，28项全open、goal active/未通过/未验收。

仅C既有probe及README/issues/coverage/completion-audit/evidence更新，无生产代码/测试/build/dist/构建部署/commit/push。最终receipt比较改为直接保留原字节，避免用JSON重编码推断文件相同，该编辑仅语法检查、不重发真实请求。两Router/子进程/SSH/temp已finally清理，运行terminal，无活跃运行或等待句柄。

聚焦校验：最终probe node --check exit0；六份文档50个相对链接存在、37个mjs README入口完整、28个P-heading，文档及probe无行尾空白。未运行无关全套测试，直接文件校验不升级产品验收。

## 2026-10-18 公开Gateway统计与run汇总差异跨重开保留

上一轮stats enabled新Router旧settle查询为progress。本轮HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1。读取ProjectRuntimeRegistry1250-1365：usageSnapshotForSdk与modelUsageSnapshotForSdk均读取runtime.router.stats，不取turn_result；createLocalGateway1398装配后者，RemoteGateway323-343走公开usage_snapshot/model_usage_snapshot。SDK client1538-1593的Query.usage在capability存在时优先usage_snapshot、modelUsage固定model_usage_snapshot。另读1056-1152，普通Query initialize会提交turn，因此本次只用RemoteGateway调用同公开wire，不通过创建Query额外执行模型，不声称实际调用了SDK Query方法。

扩展既有real-gateway-retry-usage-probe --public-stats，与abort/kill/sink-only/no-usage/append-barrier互斥。正常真实WS Gateway→Session→native stdio sidecar→Router→Qwen不变，首响应仅受控删除完成标记以触发内部continuation，usage保留。临时配置开启原生stats，完成后公开查询session usage/model统计，与run/两wire/host settlement对照。原Gateway/server/client正常关闭，再独立Node创建生产local Gateway/server，以clientName sdk的GatewayWsClient/RemoteGateway只读两个公开统计接口及同run，不submit；比较完整返回值、stats文件及raw receipts、新POST0。子进程即时error/close监听、60s超时并finally回收，原独立transcript冷读仍执行。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --public-stats
```

首轮session26131 exit1及隔离遗漏：临时YAML指定router.stats.filePath，公开统计数值断言通过，但读取预期root/router-stats/stats.jsonl时报ENOENT，未完成Gateway冷重开。实际两HTTP200 usage11491/6/11497、11564/40/11604，run/live/transcript冷汇总23055/46/23101；host单attempt e5e9b36b-b7a0-4437-b374-dcb6eab6cfdd/provider11564/40/11604、built_in_estimate .005842。随后读取parseRouterConfig的parseStats650-695及resolvePilotHome：parser未保留filePath，collector默认路径取进程PILOT_HOME，而createLocalGateway的pilotHome参数未改变该全局读取。rg精确按本次attempt定位到/Users/a1/.pilotdeck/router/stats.jsonl第8984行，确有本次session/临时projectPath/attempt的单条记录。这是探针隔离遗漏，不能声称本轮运行只写C及temp；该默认文件记录保留，未删改或重写用户统计。未以此认定产品支持YAML filePath的合同失败，schema该字段注释为测试override。

前述一次更新误称PILOTDECK_HOME，实际源码变量为PILOT_HOME，后续立即更正。最终probe仅public-stats模式在装配前将process.env.PILOT_HOME临时设为本次root，自有子进程继承；finally恢复原值。YAML去掉filePath，读取实际root/router/stats.jsonl；没有改HOME或用户配置，没有清理默认统计记录。

隔离后session8145 exit0（独立Gateway子进程exit0）。实际两POST HTTP200：11491/6/11497与11564/19/11583，共23055/25/23080；requestLogId277d3223-b63d-4a45-a1f4-2c48c2bf21a6/attempt1/incomplete及569d7d76-2e1c-4192-bbf9-c5c6e028b17e/attempt2/success完整，共logical c-real-gateway-retry-usage:model:1，raw request/交付response逐字匹配，accountingKeys=[]。live/run completed/revision31/lastSeq30的usage23055/25/23080，原transcript独立reader44entries、diagnostics=[]、文件不变，两标准usage及turn_result/operation terminal/ledger recovery/replay均同总量。host单attempt a9bf254e-d384-4384-8d1a-7da6366fce37/completed/provider11564/19/11583、knownCostUsd .0058105/built_in_estimate。

原Gateway公开usage_snapshot返回scope session/sessionId web:c-real-gateway-retry-usage、aggregate.totalRequests1/input11564/output19/totalCost .0058105/costSources built_in_estimate1，requests唯一记录usage11564/19/11583。model_usage_snapshot同session，唯一audit/Qwen3.5-27B模型及main角色均request1/totalTokens11583/同cost。与run23080相差首笔11497；不是run原始用量不存在。

正常关闭原local后独立生产Gateway重开同root/storage，两个公开统计完整返回值与原deepEqual，同run完整record也不变，仍completed/usage23055/25/23080。新providerPosts0，stats文件字节不变、raw receipt完整records不变。重开可重建统计是局部正向，差异也被持久保留；没有调用旧ModelInvoker settle/执行新turn或恢复未完成operation，不当作费用账恢复成功或任意crash证明。

结论：本配置下公开session/model统计继承Router retry单attempt末笔口径，正常run汇总虽正确，不能据此宣称所有公开用量视图正确。沿用retry P1及M13.b.1/c.1/c.2/X05失败，不新增编号；统计来源是明确provider用量但费用仍built_in_estimate，非美元实付。首finish受控变换非自然网络故障。无ACP报文/权限请求、其他provider SDK或部署验证，28项全open、goal active/未通过/未验收。

源码/测试/build/dist未修改，无构建部署/commit/push；本轮编辑仅C既有probe和五份文档，运行额外写入范围例外为首轮默认stats单条记录，已如上披露并保留。两轮均terminal，最终独立Gateway与transcript reader退出，自有SDK/Gateway/client/server/sidecar/proxy/SSH/temp已清理、PILOT_HOME恢复，无活跃运行或等待句柄。

聚焦校验：最终probe node --check exit0；六份文档50个相对链接存在、37个mjs README入口完整、28个P-heading，文档及probe无行尾空白。未运行无关全套测试，直接文件检查不升级产品验收。

## 2026-10-18 取消后公开统计保留已知用量而run汇总为空

上一轮正常完成时公开统计与run差异已有真实输出。本轮HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1，脏工作区保留。复读RouterRuntime740-812：finally取outcome或最后observed usage，按abort标记cancelled，并将同一usage交给observeRequest和onAttemptAccounting。因此需要分别观察取消后原生统计与turn汇总，不能从旧空run推断统计也空。

扩展既有real-gateway-retry-usage-probe，使--public-stats可独立配--abort-retry；与--reopen-after-abort互斥，避免两个路径重复关闭原Gateway。其余append/kill/no-usage/sink-only仍互斥。public-stats沿用在装配前临时设置process.env.PILOT_HOME=root，子进程继承且finally恢复；原生stats只在temp。公开统计按取消模式对照已交付首笔，正常模式仍对照末笔；新增stats单条记录的attempt身份/status/usageSource/totalTokens与原样host结算核对。冷Gateway完整返回比较、stats字节/raw records不变和POST0检查保留。没有新增product代码或测试。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --public-stats --abort-retry
```

session55350 exit0，独立transcript reader和冷Gateway均exit0。两实际Qwen POST HTTP200，上游分别11491/6/11497和11564/84/11648，共23055/90/23145；此总量只是proxy观察，不是运行时已知总量。首响应仅受控移除finish标记及DONE，保留内容及usage并实际交付；第二完整上游由gate暂缓，公开abortTurn后下游已关闭才释放，第二usage没有交给运行时。取消前stage2/append1/receipt1/pending1，最终2/2/2/pending0。raw requestLogId397ee266-8757-4cb5-8df3-30704fac20f7/attempt1/incomplete/1564bytes保留首usage，第二3c738138-3366-43f2-9526-f965669c19eb/attempt2/aborted/responseCompletefalse无响应usage；同logical c-real-gateway-retry-usage:model:1，顶层accountingKeys均[]，请求内容与wire匹配。

host结算只有一个attempt b2051586-2807-431b-beea-a77d1f0e47f0，status cancelled/usageSource provider，usage11491/6/11497，knownCostUsd .0057545/costSource built_in_estimate。原生root/router/stats.jsonl也只有同invocationId/attemptId/status/usageSource的一条记录，input成本 .0057455/output .000009/total .0057545，非provider美元实付。公开usage_snapshot为session scope，aggregate requests1/input11491/output6/totalCost .0057545，唯一request同usage；model_usage_snapshot唯一audit/Qwen3.5-27B及main角色均request1/totalTokens11497/同cost。原生统计的cancelled身份保留，不把公开request投影省略status解释为原记录缺失。

与此同时native sidecar原始final有完整result/messages，outcome cancelled、result aborted/turns1/usage={}。公开run aborted/revision12/lastSeq11/finishReason aborted_streaming/usage={}，live同空。独立Node生产readTranscript/replay与SessionAgentLoopOperationLedger恢复读22entries、read/replay diagnostics=[]、fileUnchangedtrue；唯一标准usage11491/6/11497仍在，但turn_result/operation terminal/recovered result/replay汇总均空，ledger为terminal/cancelled。该差异不依赖client error-only fallback，也不是首笔provider未报告usage。

正常关闭原Gateway/client/server/local后，独立生产Gateway进程仅通过公开WS RemoteGateway读取同session两个统计接口及同run；完整返回值与原deepEqual，统计仍11497、run仍空。newProviderPosts0、statsFileUnchangedtrue、receiptsUnchangedtrue。重开可重建已知统计为局部正向，同时空turn结果也被持久保留；没有运行新turn、查询旧ModelInvoker settle、恢复未完成operation或测试crash。

结论：取消前已交付的首笔用量在host结算、原生stats及公开统计中保留，不能笼统称所有投影都丢失；native Loop的turn及session replay汇总仍漏该已知用量，沿用取消用量P1及M13.c.1/c.2/X05失败。第二上游只proxy可见，不要求运行时凭空补11648；本例亦不关闭逐发送attempt身份/未知用量账的既有问题。首finish受控变换、正常关闭重开均有明确边界；tokens及本地估算非实付。未触达ACP标准client/权限报文、其他真实provider SDK或部署，28项全部open、goal active/未通过/未验收，不新增或关闭问题。

仅编辑C既有probe及README/issues/coverage/completion-audit/evidence；无生产代码/测试/build/dist/构建部署/commit/push。运行terminal，自有独立reader/Gateway/sidecar/proxy/SSH均退出，temp清理、PILOT_HOME恢复。本轮统计隔离有效；上一轮session26131默认stats单条写入仍保留，未删除或重写用户统计。

聚焦校验：最终probe node --check exit0；直接Node文件校验六份文档、50个相对链接、37个mjs README登记、28个P-heading，文档及probe无行尾空白。未运行无关全套测试，不以untracked目录的git diff代替检查，不升级产品验收。

## 2026-10-18 SDK Query用量、receipt、durable run、游标与冷重放联验

上一轮取消公开统计反例是progress。本轮HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1，git status既有生产/测试/文档脏内容保留，编辑仅C目录。读取SDK client980-1249/1547-1593/2736-2794/3390-3480：createQuery及warm Query的usage/modelUsage均先initialize，初始化resume后创建submit_turn流；GatewayTransport170-197立即发送stream请求，不是延迟到next才发。InProcessGateway1967-1969的resumeSession只返回输入，不是Query只读附着机制。因此不伪装已有Query句柄，而让生产SDK实际执行本次原turn，再在冷Gateway中用相同runId/相同请求创建Query，验证RunRegistry duplicate的真实防重分支。

扩展既有real-gateway-retry-usage-probe --sdk-query，要求--public-stats；支持正常或独立--abort-retry，沿用其他互斥规则。live用createQueryWithTransport和生产GatewayTransport，仅被动旁录原始事件并原样yield；Query实际解析/迭代、usage、modelUsage、result均生产实现。保留web RemoteGateway控制连接，取消通过其公开abortTurn而非Query.abort，这样Query能收到Gateway实际终态。SDK resources另经生产createPilotDeckClient，get与run一致，observe(limit2)显式从afterSeq0分页到空尾，断言每条seq连续、无gap、nextSeq准确、完整条目等于公开durable events，最终cursor等于run.lastSeq。runs.result独立记录，不以方法名或get通过冒充其成功。

正常关闭原Query/SDK/Gateway后，独立Node新Gateway/WS进程使用生产createQuery，相同session/project/runId及相同SDK请求配置再次提交，完整迭代，再调用两个用量接口/result并分页SDK observe。父进程deepEqual完整messages/result/queryUsage/queryModelUsage/observed/cursor，另比较完整公开统计/run、stats字节、raw receipt records和原transcript字节、新provider POST0。独立transcript生产reader/ledger恢复仍执行。原60s子进程限时、立即error/close监听及finally回收保留。只缩短最终输出摘要，内存完整比较保留；WS原始事件不去重，Query自身处理末尾封套重复terminal。

```sh
node --check docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --public-stats --abort-retry --sdk-query
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --public-stats --sdk-query
```

初轮取消session81238 exit0，真实上游11491/6/11497与11564/70/11634；前者交付，后者仅proxy看到。Query用量统计11497/cost .0057545，Query result completed/aborted_streaming/usage={}，durable aborted/revision12/lastSeq11，SDK游标1..11连续。收据7aef3dfa-4e46-4c8d-8d94-90ad4988a26e/incomplete及3fd1517c-372f-423f-8a24-680e14746ce5/aborted，host单cancelled/provider attempt82bce7be-345e-47fd-ab09-ac2d45f05800。冷完整Query结果相同、POST0、stats/raw不变。初轮正常session41814 exit0，真实11490/6/11496与11563/35/11598，run completed/revision47/lastSeq46，汇总23053/41/23094；Query统计11598/cost .005834，host attemptceb92833-d6c4-49c2-a2bf-5b15ef0e2965。raw03819507-bfd1-4ab8-96ee-93fe2898225b及f99acbab-f22d-4263-b9c1-efe2720deac6，reader60entries。初版完整消息/游标输出被工具截断，不能把未展示部分称已逐字阅读；exit0代表完整断言已运行。随后改为摘要输出、增加transcript跨冷Query字节不变断言，两格重新运行，以下为最终证据，不回填初版新增检查。

最终取消session14549 exit0（reader/cold Gateway均exit0）：两真实POST HTTP200，首11490/6/11496已交付，第二11563/6/11569只到proxy，未当作runtime已知。raw requestLogIdacb5c4c7-af3d-4ce6-85eb-7a2e07198431/attempt1/incomplete/1564bytes保留首usage，4166556f-461c-4c23-8e97-734f819997db/attempt2/aborted无响应usage，同logical c-real-gateway-retry-usage:model:1，raw顶层accountingKeys=[]。stage/append/receipt2/2/2、pending0。host唯一attemptbbc5002d-328e-4168-b35c-616d6274765c/cancelled/provider usage11490/6/11496，cost .0057540000000000004/built_in_estimate；原生stats同身份及用量。Query.usage实际返回session scope/input11490/output6/totalRequests1/totalCostUsd同值，Query.modelUsage唯一模型与main角色totalTokens11496。

取消native final完整result/messages，type aborted/turns1/usage={}；live/run aborted/revision12/lastSeq11/finishReason aborted_streaming、Query result usage={}。原JSONL独立reader22entries，唯一标准usage11490/6/11496仍在，turn_result/operation terminal/ledger恢复/replay总量空，diagnostics=[]/fileUnchangedtrue。SDK Query仅一个result消息，status completed/finishReason aborted_streaming，result()也completed并含已生成输出C_GATEWAY_RETRY_OK；SDK runs.get却state aborted，runs.result成功返回aborted/gateway_abort（本取消格不触发E-05）。SDK observe恰11事件seq1..11、无gap、尾页空，与durable events逐条相同。

最终正常session80650 exit0（reader/cold Gateway均exit0）：两真实POST HTTP200，11492/6/11498与11565/31/11596，共23057/37/23094。raw requestLogIda561ad9a-757a-4292-aa06-9823d1821fbe/attempt1/incomplete、296e92c8-b340-4467-87a9-bd75104e28b8/attempt2/success完整，请求/交付原文匹配，accountingKeys=[]。host唯一attempt894def89-1ab8-4af0-bfa6-71506ffd976b/completed/provider11565/31/11596、cost .005829/built_in_estimate，原生stats同值。Query.usage实际input11565/output31/request1/totalCostUsd .005829，Query.modelUsage模型/main角色11596；Query result/live/run completed/revision42/lastSeq41及原JSONL冷汇总23094，少记的首11498出现在Query统计而非turn总量。reader55entries、两标准usage及turn_result/operation terminal/ledger recovery/replay均同汇总、diagnostics=[]/文件不变。SDK observe恰41事件seq1..41、无gap、尾页空，完整等于durable events；runs.get completed，而scoped runs.result仍run_not_found/Run c-real-gateway-retry-usage is not registered（既有E-05，不计该方法通过）。

两格独立冷Gateway均同run Query重放完整messages/result、两个用量接口、SDK游标deepEqual，完整run及两个公开统计接口返回值也不变。最终各newProviderPosts0/statsFileUnchangedtrue/receiptsUnchangedtrue/transcriptUnchangedtrue。原始WS流序号从0开始、末尾再发同terminal作为final封套，SDK Query terminalSeen压成一个result；SDK runs.observe是durable序号从1开始。两者不同序号空间，不能把原始旁录12/42个事件或两次terminal当作durable重复提交或游标缺口。

M17相邻投影核对：SDK client748-755把所有turn_completed映射为result/status completed，1212-1217也无条件设finalResult completed；RunRegistry253-254按finishReason aborted_streaming记aborted，SDK runs.result在读run后直接按state返回aborted。故已知取消的SDK Query终态与run资源不一致，并在冷重放中重现；这与既有sidecar unknown→普通error的因果不同，作为相邻证据登记，不新增C编号或声称同根因。GatewayWsConnection120-174及SDK transport266-285解释final封套重复，Query本轮只暴露一次result是正向。

结论：此前仅核对SDK接线的限制已在这两个实际Query场景补齐；实际使用生产源码SDK，未验证已发布npm包或其他版本。正常turn总量正确但Query统计漏首笔，取消Query统计保留首笔但turn总量空，不能以任一正向视图代替所有模型账。成本为本地built_in_estimate非provider实付；首finish受控变换非自然故障，原Gateway正常关闭非crash。同run重放在InProcessGateway890-904的RunRegistry提前返回，不进入旧ModelInvoker settlement恢复或sidecar reconciliation，不升级跨重启accounting验收。未发送ACP报文/权限往返、未覆盖M11 opaque来源、其他真实provider SDK或部署；这些既有门禁仍未验收，未重复无变化负向探针/部署探测。28项全open，goal active/未通过/未验收。

本轮只编辑C既有probe及六份审计文档，无生产代码/测试/build/dist/构建部署/commit/push。四轮均terminal，自有Query/SDK/Gateway/WS/server/sidecar/proxy/SSH/独立reader退出，temp清理、PILOT_HOME恢复；未改写用户默认stats。

聚焦校验：最终probe node --check exit0；直接文件校验六份文档50个相对链接存在、37个mjs README登记、28个P-heading，文档及probe无行尾空白。未运行无关全套测试，不以探针完成升级产品验收。

## 2026-10-18 M11多消息来源矩阵的真实provider与独立冷读

上一轮SDK Query/receipt/durable run/游标/冷重放取得实际证据，为progress。本轮HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1。先读已有m11-opaque与source-provenance matrix、issues来源P1和历史evidence1135处的真实单消息替换，避免把同一用例重跑作为新覆盖。读取B/reproduce-request-source.md9-85仅参考其真实streamModel接线，不修改B；本轮扩展C既有矩阵，使多消息注入、删除、重排等实际到达provider，而不只用fake端口receipt。

复读AgentLoopRequestPreparation1-82：requestBuilt后允许prepare和requestRouted继续替换request，最终canonical sources固定取current.messages全部messageId/version，provenance字符串仍明确opaque preparation/plugin mappings unavailable。TraceStore180-247关联真实provider receipts并验证Context版本链，canonical检查只比较sources等于Context refs，没有逐输出内容/mapping校验。因此真实body与raw receipt一致不能单独证明来源可重建。

仅扩展m11-source-provenance-matrix --real-provider。六格沿用同一生产AgentLoop、ContextStore、LoopPluginRuntime、RuntimeObservation、JsonlRuntimeTraceSink及JsonlInvocationLogSink；prepare和context preparation为审计显式端口fixture。真实模式调用生产streamModel/OpenAI兼容适配器，经自有SSH临时转发到jinan40 Qwen3.5-27B，request/stream retries均0，include_usage=true、maxOutputTokens16、一个未执行工具schema且toolChoice none。fetch wrapper读取真实完整response后原样构造Response交给生产parser，不删除标记/usage或造响应；这是受控完整body交付，不当作自然增量网络时序。每格等待实际append，逐字比较receipt requestBody/responseBody与HTTP旁录、标准usage total与raw frame，对trace provider identity三字段和canonical消息核对。

每格在原observation flush后启动独立Node生产queryRuntimeTrace读取同root/scope，完整query与父进程JSON表示deepEqual；复读receipt字节不变、再次query结果相同。filesUnchanged字段表示这些实际检查，不是所有trace文件逐字比较。子进程立即安装error/close监听、60s超时及finally回收；每格temp最后删除，自有SSH结束。不创建Gateway或Session、不执行sidecar，不调用Router/ModelInvoker settle或推定settlement计数。

```sh
node --check docs/architecture/runtime-review-20261016/C/m11-source-provenance-matrix.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/m11-source-provenance-matrix.mjs --real-provider
```

session58920 exit0，六独立reader均exit0。六次真实HTTP200、每格唯一success/responseComplete=true receipt，requestId/requestLogId/logicalCallId在生产trace与receipt相等，raw请求/响应逐字与HTTP旁录一致。usage来源是实际SSE标准报告，六格input/output/total与收据身份如下，费用未报告，不从tokens推实付：

| 格 | 实际canonical/provider文本 | Context refs及缺口 | 标准usage | requestLogId |
| --- | --- | --- | --- | --- |
| normal-no-transform | alpha,beta,gamma | 原三refs，与内容顺序相符 | 266/16/282 | 92093573-5275-4c82-a282-26c9424b7e36 |
| replacement | replacement | 仍原三refs，无替换内容来源 | 254/16/270 | 20317f9f-1f77-4e15-9c90-72ed2a965f4a |
| injection | alpha,injected,beta | 仅原alpha,beta两refs，注入无映射 | 267/16/283 | 1ebdd532-e94e-4d29-bdcd-d28c4a4aa8f5 |
| deletion | alpha,gamma | 仍原alpha,beta,gamma三refs，删除未映射 | 260/16/276 | f9739959-caa7-4106-b551-1b548dec9422 |
| reorder | gamma,alpha,beta | refs仍原alpha,beta,gamma顺序，无输出位置映射 | 266/16/282 | d8e83ba8-ce7b-4a84-a721-61e57069060b |
| host-plugin-opaque | plugin-routed | 仍原alpha单ref；prepare先host-prepared再requestRouted替换 | 256/16/272 | f9050c79-5396-4cc8-bb5d-d2de235dbd4d |

各logicalCallId均为s-<格名>:t-<格名>:model:1，每格attempt1，无自动retry。requestId依次a50c41f5-bf3f-487d-891a-9b1476d00ab1、5a3719fb-674c-4d3c-b719-637caa651206、d053e4ea-5900-460f-bd1e-b53016d43154、561b132f-17c1-45a4-a4e5-0b6a87734d78、212c888b-cb59-4fb6-accf-be6ed99da1a9、920817ae-b343-4d91-8f03-e47e105f056d。Context initial snapshot保留原消息值；canonical/provider内容一致，sources却不随受控变换建立逐输出映射。所有六格原query及独立冷query均completeness complete/reconstructable true/reasons[]，provenance字符串仍称mapping unavailable。最终summary cases6/actualPosts6/coldReaders6/allReportedCompletetrue/filesUnchangedtrue。

结论：新增真实多消息变换与冷query对照，保留无变换的正向基线；不能因实际请求和receipt完整、冷reader返回一致就宣称变换来源可重建。沿用既有M11 opaque来源P1/X04失败，不新增或关闭问题，28项全open。这里没有伪造provider usage或receipt，也没有修改生产source mapping；prepared/context端口是显式fixture，不升级为完整Router物化/Gateway/stdio/TCP/ACP/部署验收。冷query是持久观测读取而非ModelInvoker settlement恢复，observations不构成权威计账。M17取消Query状态差异及既有unknown/close失败保持原判定，未重跑；ACP未实现、其他真实provider SDK和部署门禁仍缺证据，未重复无变化负向/部署探测。goal active/未通过/未验收。

本轮仅编辑C既有矩阵probe及README/issues/coverage/completion-audit/evidence；无生产代码/测试/build/dist/构建部署/commit/push。主进程、六reader、自有SSH均terminal，temp清理，无活跃任务句柄。

聚焦校验：最终矩阵probe node --check exit0；直接文件检查六份文档50个相对链接存在、37个mjs README登记、28个P-heading，文档及probe无行尾空白。未运行无关全套测试，探针完成不升级产品验收。

## 2026-10-18 permission等待时独立Gateway的durable读取与pending边界

上一轮M11真实多消息来源矩阵有实际输出，为progress。本轮HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1。读取GatewayPermissionBus全文件：bySession为每进程Map，register同时在reconnectPort注册，consume先从Map删除再resolve，snapshot只读reconnectPort。GatewayInteractionCoordinator108-146的decidePermission只consume本实例bus；InProcessGateway2719-2736的listPermissions只投影该bus snapshot。runGet/runEvents则走已有FileRunRegistry。需要动态区分同一存储中的running run/permission event可读与活跃审批注册是否可用，不能把前者当后者。

只扩展C既有ws-permission-reconnect-probe --pending-cold-reader，要求--sdk-control-after-disconnect --sdk-observation --include-usage，且与--timeout-after-disconnect互斥，沿用30000ms生产permission timeout。真实Qwen首工具请求进入permission后原web断开/binding释放，不reconnectInteraction，原SDK读取唯一pending。等待首raw append后冻结原run/events、原JSONL transcript字节及invocations目录全部文件路径/字节、POST数。此时启动独立Node生产local Gateway/server/WS/SDK，同root/pilotHome/storage，读取run/events与SDK run，再list/respond原requestId、分页observe到空尾；没有submit_turn、没有注册或执行审计工具，不访问原进程bus。child即时error/close监听、20s限时、finally回收，独立Gateway正常dispose。

父进程比较冷run和after run/完整events与原相等，cold SDK observe完整等于原events，seq从1连续到lastSeq；验证冷pending前后空、allow delivered=false，原SDK pending仍deepEqual、tool0/新POST0、run/events/transcript/invocations字节不变。然后沿用原宿主公开SDK allow，完成正常工具/模型continuation、SDK显式尾游标及真实wire/raw/独立transcript reader联验。因此这是原宿主仍存活的并存冷读，不是停止或杀死原宿主、replacement recovery、进程间远程控制或恢复实现。

```sh
node --check docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs --sdk-observation --include-usage --sdk-control-after-disconnect --pending-cold-reader
```

session29225 exit0，pending cold Gateway及transcript reader均exit0。原requestId6238abed-17f9-4e63-aac1-ef863ba02043/toolCallIdchatcmpl-tool-b446aa22381414e1/audit_tool，原web关闭后current binding undefined，旧binding allow=false，SDK pending1。冷Gateway公开run为running/revision8/lastSeq7；7条durable events最后一条seq7 permission_request包含同requestId/toolName/payload.value user-request-audit。冷SDK get同running，observe从0分页到cursor7无gap、完整等于durable events，尾页空；permissions.list前后[]，对原requestId allow返回deliveredfalse，原run/events在冷查询前后不变。

原宿主pending在冷进程退出后保持同一requestId/toolCallId/payload，toolCalls0、新providerPosts0；父进程复读run/events、transcript字节及所有invocation文件路径/字节均不变。原宿主SDK随后allow deliveredtrue，工具恰执行一次，模型请求总数2，最终pending空/迟到deny=false，binding仍undefined。原stream只有permission后client_stream_error，无turn_completed，不称自动重挂。

两真实Qwen POST HTTP200：3488/29/3517与3537/32/3569，共7025/61/7086。raw requestLogId43345a8f-b4e0-4466-a316-33ebad536417与659fc56c-fc00-4888-b78f-1aea22e959c5，logical分别c-ws-permission-reconnect-run:model:1及model:2，responseBytes4058/7657，success/complete、request/response逐字匹配HTTP旁录，顶层accountingKeys=[]。run completed/revision46/lastSeq45、durable完成用量与上述总量一致。SDK原宿主reattach running、prefix7，显式observe连续seq8..45、尾页空、无gap，完整tail等于durable events，sdk get completed；scoped result仍run_not_found/Run c-ws-permission-reconnect-run is not registered（E-05，不计通过）。独立原JSONL reader75entries、read/replay diagnostics=[]、fileUnchangedtrue；两标准usage、turn_result、operation terminal、replay总量均同7086。

结论：独立Gateway能冷读running run和历史permission_request、SDK游标也可连续读取，但这并未恢复原宿主的活跃permission bus注册，冷决策不能控制原请求；原宿主仍正常持有且可消费该pending。不能由durable run/事件正向推断跨进程审批恢复，也不能把并存新实例不持有callback直接记为产品跨重启恢复失败。本例无宿主退出/crash/重启、无ACP报文、无新turn执行，没有恢复旧ModelInvoker settlement；raw usage与tokens不是结构化费用账或provider实付。ACP标准权限往返/活跃恢复/清理政策、逐发送durable accounting及部署门禁仍未验收，M11/M17既有反例保留。28项全open，不新增或关闭问题，goal active/未通过/未验收。

本轮仅编辑C既有probe与六份审计文档，无生产代码/测试/build/dist/构建部署/commit/push。主进程、冷Gateway、transcript reader、自有sidecar/proxy/SSH均terminal，SDK/WS/client/server/local已finally清理，temp删除，无活跃任务句柄。未重复无变化ACP负向探针或部署检查。

聚焦校验：最终probe node --check exit0；直接文件检查六份文档50个相对链接存在、37个mjs README登记、28个P-heading，文档及probe无行尾空白。未运行无关全套测试，探针完成不升级产品验收。

## 2026-10-18 权限等待中实际 local.dispose：未处理拒绝与冷读

HEAD仍为44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮只扩展既有ws-permission-reconnect-probe.mjs及六份C审计文档。新增--dispose-pending独立于SDK reconnect/timeout模式，必须--include-usage；真实首permission_request后先等原raw append，再实际await local.dispose，不替换生产关闭或post-turn回调。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs --include-usage --dispose-pending
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs --include-usage --dispose-pending --dispose-diagnostics
```

首轮session52528 / PID50114 exit1：Error: Project runtime registry is disposed.，堆栈为ProjectRuntimeRegistry.assertActive1383→resolve1331→createLocalGateway806→ProjectMemoryMaintenanceController.schedule51→GatewayRuntimeRefreshBundle.afterTurnCompleted131→createLocalGateway1483→InProcessGateway.submitTurn1788→GatewayWsConnection.handleRequest137/handleMessage92。进程在诊断输出和冷reader前退出，不能把后续诊断结果回填为本轮完整完成。

失败后对该轮自有temp BzGnpR作结构化只读检查：registry aborted/revision10/lastSeq9，seq8 permission_denied reason local_gateway_disposed，seq9 turn_completed/aborted_streaming/usage={}。唯一receipt requestLogId730987aa-ea12-42ca-ad0e-fa06a4c62106/requestId41085f6f-880a-44ca-9722-2c4cc6a261e1/logical c-ws-permission-reconnect-run:model:1，HTTP200/success/complete，raw与transcript标准usage3488/30/3518。transcript37entries，operation cancelled/result aborted/turns0/usage={}、turn_result同空，toolCallIdchatcmpl-tool-b98890abd703ea9f有Tool execution cancelled与Model error interrupted tool execution两条错误结果。此检查直接读文件，未冒充该轮已运行生产冷reader。原进程/自有SSH/sidecar已无存活，保留观察后仅删除该精确temp；更早zDzxp4未触碰。

诊断扩展显式--dispose-diagnostics只在dispose-pending允许，安装process unhandledRejection listener记录message/stack；不改变生产callback，但改变探针进程默认失败策略。原stream等待有1秒观察界限，记录是否自然结束，之后主动close client再await完成；独立reader60秒上限，创建后立即安装error/close，finally kill/wait。session90655 / PID51290 exit0，独立生产Gateway reader exit0，记录上述相同未处理拒绝一次。此exit0仅为观察/断言完成，绝非正常关闭通过。

关闭前run running/revision8/lastSeq7，pending requestIde4a29572-d869-4fc5-b405-982b4dec449d/toolCallIdchatcmpl-tool-b2d5f899945f626d，POST1/tool0。await local.dispose 462ms返回；firstStreamEndedBeforeClose=true，原流确有permission_denied与turn_completed/aborted_streaming/usage={}，没有client_stream_error。关闭后pending=[]、迟到allow delivered=false/tool0，无第二provider POST。run aborted/revision10/lastSeq9，result空usage。原WS服务保持至完成只读查询，然后关闭。

真实唯一Qwen POST HTTP200，wire3488/30/3518；receipt f369b235-3783-4ada-9022-c408486be7ec/logical c-ws-permission-reconnect-run:model:1 success/responseComplete=true，request/response逐字等于旁录（最终断言通过）。独立生产Gateway同root读取run/events，完整deepEqual；pending空，原JSONL readTranscript/replayTranscriptEntries 37entries，read/replay diagnostics=[]。标准usage仍3488/30/3518，但turn_result及operation result均aborted/turns0/usage={}、replayUsage={}；同toolCallId两isError结果分别Tool execution cancelled.和Model error interrupted tool execution.。cold期间新POST0、transcript和所有invocation文件路径/字节不变。没有SDK Query/ACP报文/旧ModelInvoker settlement查询，Router disabled，tokens不等于实付。最后仅将reader输出字段state纠正为outcome（原输出该字段undefined被JSON省略），语法校验通过；不把未重跑字段作为新动态输出。

源码边界：LocalGatewayLifecycleBundle.dispose先同步gateway.dispose取消permission，再await router.shutdown及registry关闭；SessionRouter.shutdown清inFlightTurns并排空session/provider，不构成Gateway submitTurn的post-turn callback排空。GatewayRuntimeRefreshBundle.dispose52-66只解绑监听，无停止afterTurnCompleted门；该方法113-131为async，schedule在resolveRuntime时抛出被转成rejected Promise，即使memoryService不存在也先resolve。createLocalGateway1483直接返回该Promise，InProcessGateway callback契约462-466为void，1788调用未await/catch。故动态证据是异步拒绝逸出；不能误称同步throw使1793 releaseWorkspace/1796 releaseObservation跳过，本轮未动态量测这两计数。先前E相邻finally风险不据此混作同一因果。

结论：权限失效、工具未执行、原stream终态及冷读一致是局部正向；关闭默认策略exit1、取消后已知usage空汇总和重复tool结果仍为失败证据。沿用现有memory关闭/取消用量P1及B/M17/E相邻责任，未新增P-heading或关闭问题；28项全open，M12/M13/X04/X05/X12整体未通过、未验收，ACP与部署门禁不升级。

补充环境记录：首个临时文件解析命令遗漏env -u NODE_OPTIONS，受不存在的/Users/a1/.openclaw/proxy-preload.mjs影响，Node启动即ERR_MODULE_NOT_FOUND，未读写现场；移除该环境后只读检查成功。未运行生产修复、测试/build/dist/部署/commit/push，默认stats历史记录未触碰。

本轮聚焦校验：最终probe node --check exit0；六份文档50个相对链接存在、37个mjs均README登记、28个P-heading保持，无行尾空白。失败temp BzGnpR及诊断temp k6M6Tx均确认不存在；两次主进程和冷reader均terminal，自有SSH/sidecar无存活。未跑无关全套测试，整体goal仍active/未完成。

## 2026-10-18 真实 complete 子进程 SIGKILL：append 前后冷读对照

上一goal轮是progress（实际dispose失败/诊断冷读），并非等待。当前HEAD再次确认为44440c9fd23eacc73d0826e662f746bd28da5aa1。既有Gateway append-barrier证明业务终态先于审计落盘，但原宿主存活；本轮补实际模型调用子进程退出后的存储边界，仅扩展既有real-provider-restart-dedup-probe.mjs及六份C文档，不运行产品修复或部署。

新增互斥独立--kill-before-append/--kill-after-append，不可叠加旧concurrent/distinct-ids。两模式均不重写requestLogId，保留生产beginInvocation随机UUID；没有固定ID、第二次provider调用或重放模拟。子进程运行生产ModelRuntime.complete→Qwen非流式真实请求，同显式JsonlInvocationLogSink，仅以wrapper gate暂停append；IPC只报告held终态摘要及complete返回用量，不代替持久收据。父进程等待两消息后，before格直接SIGKILL自有child，after格释放gate并等待原sink.append完成消息再SIGKILL，均等待close确认signal。child保持IPC避免append后自然退出，不修改生产生命周期。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-provider-restart-dedup-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-restart-dedup-probe.mjs --kill-before-append
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-restart-dedup-probe.mjs --kill-after-append
```

初版--kill-before-append session54617 exit0：实际HTTP200、588bytes，requestId5517b67f-6045-451e-9306-56896232f4d6/requestLogId9c1d6243-60a7-4728-ba1f-d6d372bd4483；append-held success/responseComplete=true、raw usage24/9/33，与complete返回24/9/33一致。child code=null/signal=SIGKILL，独立reader code0/signalnull。冷sink构造前后pending全文相同，receipt0/pending1；记录outcome=success但responseComplete=false，startedAt=completedAt=2026-10-18T05:06:32.401Z，无responseBody/responseBytes/httpStatus/accountingKeys。此success是发送前stage初值，不是已成功/零费用证明。

为区分已写记录的读取能力，扩展after格；最终--kill-after-append session43930 exit0：唯一真实响应HTTP200/588bytes、raw及complete usage24/9/33，requestId7152fe6a-1e2a-46a5-8b65-f89e94739e76/requestLogId87aa0f9c-359d-462f-8914-cbd94f2a15db。父进程等原append完成才kill，child SIGKILL confirmed。独立reader构造新sink，receiptCount1，原requestId/requestLogId/outcome success/responseComplete true/HTTP200/588bytes/raw usage全与held摘要deepEqual，pending=null/pendingFiles=[]/fetchCalls0，构造前后pending状态不变。这是append完成后进程终止仍可读的正向对照，不作fsync或断电持久性结论；没有重append去重测试。

最终before格session89817 exit0：requestId6557c90b-c445-4cef-a66b-28bd69be912a/requestLogIdd521da43-e79c-415c-b479-39df91af8c0f，HTTP200/588bytes/raw及complete usage24/9/33，held success/complete。child SIGKILL后新reader exit0、fetch0、receiptCount0/pending1，pending全文构造前后及父进程复读不变；responseBody/responseBytes/httpStatus均缺、accountingKeys=[]、responseComplete=false、startedAt=completedAt=2026-10-18T05:07:41.390Z。llm目录仅.pending，证明本显式root没有遗漏扫描receipt。最终格与初版结果一致；两次历史都保留。

独立reader仅构造生产sink并读取显式root，没有调用不存在的restore API、没有append/replay或provider动作；global fetch计数并拒绝任何发送，fetchCalls0不等于对所有外部进程做网络旁录。输出sink prototype为constructor/stage/append/enqueue/pathFor，后两项是TS private编译后可见内部方法，不是公开恢复接口。本轮sink构造前后比较的是pending，不声称after格已逐字对比整个receipt文件；完整receipt各关键字段与held摘要已比对。未单独透明proxy旁录provider body，真实HTTP/raw来自生产append参数，不能冒充独立wire逐字一致。

复读两端：streamModel112-163在HTTP200读完整raw、parse后于155调用finishInvocation再return parsed；910-955 stage只有发送前请求、success初值/responseComplete=false，957-1011 finishInvocation只void append.catch。invocationStorage83-145中stage同步写文件/fsync/rename，append等待队列后appendFile再unlink pending，constructor不扫描pending。终态响应在受控gate时仅在child内存与probe IPC观测，进程终止后原pending不能还原它；冷sink既没自动重发，也没补造终态。源码中append没有与stage相同的fsync调用，但本轮不主动模拟断电或据此新增磁盘durability问题。

结论：实际进程终止将既有“原宿主仍活着的append窗口”推进到“模型调用child已退出”的证据；已完成append后receipt可读为局部正向，append前kill仅留发送前pending是恢复门禁反例。保持现有P2 pending恢复owner、M12.c.2/X05失败，不新增/关闭P-heading。没有Router/ModelInvoker settlement、Gateway/sidecar crash、ACP、标准client、跨进程幂等去重或provider实付验收；不能用33tokens造费用账，也不能把after格可读说成原结算已恢复。Google/Anthropic/official Responses与部署仍缺相应证据，未重跑无变化环境门禁。28项全部open，goal active/未完成。

本轮验证：probe node --check exit0，最终before/after模式及独立reader均terminal/exit0（被测child均确认SIGKILL），六份文档50个相对链接存在、37个mjs README登记、28个P-heading，无行尾空白。所有child/reader/SSH已finally等待关闭，临时root由finally删除，进程检查无自有残留；没有生产/测试/build/dist/构建部署/commit/push修改，未跑无关全套测试。

## 2026-10-18 Gateway 权限 projectKey 参数与 live owner

上一goal轮是progress（真实complete子进程SIGKILL与append前后冷读）。本轮HEAD再次确认为44440c9fd23eacc73d0826e662f746bd28da5aa1，只扩展C既有ws-permission-reconnect-probe.mjs及六份文档。缺少的是公开SDK permission资源携带projectKey时的实际scope证明；未预设Gateway token等于项目权限边界，不添加虚构多租户要求。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs --sdk-observation --include-usage --sdk-control-after-disconnect --project-scope-control
```

新增--project-scope-control要求独立SDK控制模式、排除pending-cold-reader/timeout；原web在真实permission处关闭/binding释放、不reconnectInteraction。原SDK按实际projectKey读pending，再创建同Gateway/token但defaults.projectKey为root/different-project-key的独立SDK；该key没有创建目录、配置或注册为第二项目。分别使用这个SDK的默认key和原SDK显式不同key list，比较完整pending；不同key的SDK决定allow，再用正确key SDK重复deny。此流程不改变生产bus/SDK request，也不拦截或伪造permission事件。

session16473 / PID56279 exit0。requestId93472fc7-3a78-4d2f-b897-986b7ab5f24b/toolCallIdchatcmpl-tool-86f61a1202d900c9，原payload.value audit_requested_by_user。两种不同key的SDK list完整deepEqual正确key pending；同不同key的RemoteGateway.runGet返回undefined（JSON输出wrongRun={}，断言value==null），runEvents返回RUN_NOT_FOUND/Run c-ws-permission-reconnect-run is not registered.。不同key SDK allow delivered=true；正确key SDK重复deny=false；工具实际execute一次，后续pending=[]/迟到deny=false、binding仍undefined，旧web binding决定false。原stream为permission后client_stream_error、没有turn_completed，不称自动重挂。最终代码只为wrongRun增加found:false输出字段以免undefined被JSON省略，未为这项显示修改再跑真实请求；已运行查无断言保持原样。

实际两次Qwen HTTP200：3487/29/3516与3536/24/3560，总7023/53/7076。receipt requestLogId a2455b7d-d6d0-4835-a337-cb7ae22dec51及cc2da6c1-e232-4ed6-81a3-2f01c5da44ad，logical分别c-ws-permission-reconnect-run:model:1/2、responseBytes4377/5872，success/responseComplete=true；request/response逐字匹配透明proxy旁录，accountingKeys=[]。run completed/revision38/lastSeq37，同durable完成用量；官方SDK reattach running、prefix7，显式observe连续seq8..37/尾页空/完整等于durable tail，get completed，scoped runs.result仍run_not_found（既有E-05）。独立生产readTranscript/replayTranscriptEntries 68entries、read/replay diagnostics=[]、fileUnchanged=true，两标准usage、turn_result、operation terminal与replay总量均7076。这个cold reader读原JSONL，不是独立Gateway重开或pending恢复。

源码：SDK types80-86的PermissionResource/Response有可选projectKey；client3742-3760 list与3785-3807 respond均发送input.projectKey??defaults.projectKey。watch3761-3781还对notification.projectKey作filter，但本轮没调用watch，不能由源码或list结果宣称watch跨key通知行为。GatewayListPermissionsInput types1048含projectKey，InProcessGateway2723-2733只取sessionKey snapshot；GatewayPermissionDecisionInput1027-1038并无projectKey，SDK发送的extra key经GatewayWsConnection498-512保留但coordinator118-128/bus consume101-116只用sessionKey/requestId/可选binding。独立SDK control连接不注入binding是该server注释的既定政策；原web断连后已有其他正向证据，不把这项资源政策重新记成漏洞。相比之下runGet2467-2471/runEvents2474-2490传完整input给project-scoped RunRegistry，所以不同key查无符合当前实现。

判定：这是公开资源project参数语义不一致的动态证据，需owner明确权限资源是否刻意Gateway/session全局、SDK的projectKey是否应校验/移除或作为隔离输入，再决定E/X12责任；本轮不假定已有项目授权合同、不新增第29个P-heading。只使用同一全Gateway token/同一session和未注册临时key，不能宣称跨用户、跨租户越权或两个注册项目同session串扰。不能据正常token汇总和SDK游标声称ACP cwd/session映射或权限隔离验收；无ACP request_permission/client response、无M13旧settlement/实付、无部署检查。28项全open，原目标未完成/未通过/未验收，goal active。

本轮聚焦校验：最终probe node --check exit0，六份文档50个相对链接存在、37个mjs README登记、28个P-heading、无行尾空白。session16473及独立transcript reader均terminal，自有WS/SDK/server/local/proxy/sidecar/SSH已finally清理，temp V2HCMT确认不存在、进程检查无自有残留。未修改生产代码/测试/build/dist或执行构建/部署/commit/push，未跑无关全套测试。

## 2026-10-18 原生 Router stats 写失败与冷读对照

上一goal轮是progress（权限project参数动态边界）。本轮HEAD再次确认为44440c9fd23eacc73d0826e662f746bd28da5aa1，仅扩展C既有real-router-settlement-receipt-probe.mjs与六份文档，补原生结构化stats写入失败门禁；不否认先前正常stats可重建的正向证据，也不把stats投影直接称ModelInvoker权威费用账。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --stats-write-error
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-router-settlement-receipt-probe.mjs --include-usage --stats-write-control
```

独立互斥模式要求include-usage，不配retry/concurrency/旧settlement restart；直接传生产Router stats.filePath（测试override），root/router-stats/stats.jsonl完全临时，不依赖会丢filePath的YAML parser、不使用默认PILOT_HOME。error格在创建原生Router前把stats.jsonl建为目录，真实constructor open与后续append不能写；未替换stats/usageObserver、未mock fs、未伪造provider响应。原生ModelRuntime/Router/model port实际stream并settle，raw Jsonl sink另用临时root正常stage/append。捕获live global/session/model及重复settle，等待原raw append后读取收据。

初版error session99643 exit0：唯一真实fetch HTTP200/raw及标准usage23/8/31；attempt f2ecdc08-c437-435f-bd21-00b0b956ea0c completed/provider、built_in_estimate knownCostUsd=.000023500000000000002，重复settle相同。raw success完整receipt0527e938-6c21-42e3-86e2-486500ddbd3f。内存request1/31tokens，读阻塞path EISDIR、目录空；该版先flush/shutdown再移除目录，随后flush仍不补写，独立reader重建空统计。初版结果保留，但它未证明在关闭前已解除阻塞。

初版control session67242 / PID58146 exit1：真实单次31tokens、原统计写入及冷reader已完成，随后deepEqual live session与JSON reader失败，仅差projectPath/tier/cacheReadTokens/cacheWriteTokens/nativeCost的undefined属性被JSON省略。不是缺失已知值或产品统计恢复失败。修正探针用JSON.parse(JSON.stringify(liveSession))与持久JSON比较后，session95781 / PID58304 exit0：唯一fetch1/raw receipt7e457b2f-b1e4-42c3-9d67-ad32b974691f，attempt b2404611-d2e8-49b7-958d-4634a85efeaf、23/8/31 completed/provider、同built_in_estimate。独立生产TokenStatsCollector从同stats重建完整global/session/model，deepEqual原值；records1含相同invocationId/attemptId/status/usageSource/usage/costSource，raw receipt不变。正常对照说明reader并非一律返回空；未声称该collector恢复ModelInvoker settle。

为检验解除阻塞后的正常关闭，最终error格改为在原collector仍存活、flush/shutdown之前删除自有空stats.jsonl目录，再flush并正常shutdown，新增statsRouter finally保证断言失败也关闭。session31090 / PID58371 exit0，cold reader exit0：真实单fetch/raw SSE/标准事件/settlement均23/8/31；attempt6faeceee-1337-40e6-a303-c6b33d0fc9e9 completed/provider，knownCostUsd=.000023500000000000002/built_in_estimate，重复settle deepEqual。raw receipt26a1aa2d-d5cf-472b-b81f-7d34b432881c/logical c-router-settlement:model:1/attempt1/success/responseComplete=true，stage1/append1。原内存global/session/model request1/31tokens及attempt身份正确；原文件读EISDIR且目录空，解除阻塞后flush/shutdown仍无stats文件。新collector构造会创建空stats.jsonl，冷global totalRequests/input/output/cost均0、session undefined、models=[]、records=[]，并未补旧记录。原raw receipt序列化后的整行字节比较不变。正常control是在最终finally新增前运行，其业务逻辑相同；最终error在该新增后执行。

源码：TokenStatsCollector constructor98-129对mkdir/open失败catch后继续，observe132-177先修改内存聚合/requestLog再appendRecord；258-274在writeSync/appendFileSync出错时best-effort catch，未返回持久确认或挂重试队列；flush230-233为空、dispose250-255只关闭fd。RouterUsageObserver全文件的observeRequest直接stats.observe，dispose只flush/dispose/clear cache。RouterRuntime760-803在usageObserver.observeRequest之后仍调用onAttemptAccounting，后者没有统计持久状态字段，因此统计写失败不阻止本次正常provider账返回。本轮readFile的EISDIR是读取目录时的实际错误码，不能把它冒充已捕获的内部append异常码；内部失败路径由该目录障碍、空目录和源码确定，未做FS syscall tracing。运行输出没有stats错误诊断，未拦截所有日志或宣称全部监控无告警。

边界：本例没有ModelRuntime内部retry、Gateway/SDK/ACP、sidecar/进程crash、磁盘满/权限失败等其他FS错误矩阵；cold reader是独立collector而非新Gateway/Router模型执行，不据此声称跨边界统计接口全部已验。raw usage来自生产receipt响应解析，未做独立proxy逐字wire旁录；真实provider tokens和built_in_estimate非实付。raw仍完整并不让M13自动恢复结构化attempt账，探针没有从raw补造stats或结算。失败证据沿用既有M13.b.2/X05持久确认/恢复门禁，记录在retry P1下明确为非retry旁证，不新增问题或混同其逐发送粒度因果。28项open、原目标未完成/未通过/未验收，goal active；ACP、其他真实provider SDK和部署门禁保持缺失，不重跑无变化入口。

本轮聚焦校验：最终probe node --check exit0，六份文档50个相对链接存在、37个mjs README登记、28个P-heading，无行尾空白。各主进程/独立reader均terminal，自有SSH无残留；临时root均执行finally删除，原生collector在已运行路径正常shutdown，最终代码另有statsRouter finally防失败清理。只修改C证据与文档，未改生产/测试/build/dist、未构建/部署/commit/push、未跑无关全套测试。

## 2026-10-18 unknown 后替换 Gateway 的独立新 turn

上一goal轮是progress（原生stats失败/正常冷读）。本轮HEAD再次核对为44440c9fd23eacc73d0826e662f746bd28da5aa1。migration141-173的X12要求按operation核对，不允许transport自动重做未知效果；现有same-run cold replay只在RunRegistry返回，未进入业务reconcile。本轮补“显式不同runId、不同独立prompt”的实际新工作对照，不将其伪装原未知请求重试、不预设所有unknown必须阻断无关新turn。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --kill-retry --reopen-after-kill --next-run-after-kill
```

扩展既有probe的互斥依赖：--next-run-after-kill必须--reopen-after-kill，仍在kill独立模式。保留原真实WS/Session/native stdio sidecar/Router/模型/proxy；首响应受控移除finish/DONE以触发continuation，第二完整上游响应在proxy gate等待时只SIGKILL自有sidecar，确认signal后释放。原宿主正常dispose，独立生产Gateway先完成旧run查询/同内容13events精确重放/异内容conflict，再提交runId后缀-next-independent-turn，prompt为Do not use tools. This is a new independent turn. Reply with exactly C_AFTER_UNKNOWN_OK.。无原请求重复执行授权推断、无工具副作用。

初版session48681 / PID59892 exit1，独立replacement exit0。前两POST均真实HTTP200，11492/6/11498与11565/77/11642（第二仅proxy可见），旧receipt815b355a-2811-41c6-b951-6c28841fb4eb/incomplete与pendingccdcb451-7507-4c6d-8291-2af37b153ec3；旧ledger unknown、公开completed/model_error、24entries。新run实际已completed/rev11/seq10/usage11517/5/11522、new operation completed/原entries前缀不变，但探针把正常finishReason错预期end_turn，实际completed，因此在后续raw/pending断言前失败。该轮不计完整校验，不作产品新缺陷；修正预期并缩短next输出后复跑。初版输出完整新events曾较长，最终summary保留关键字段，完整比较仍在内存进行。

最终session77276 / PID60248 exit0，独立transcript reader及replacement均exit0。前两实际HTTP200分别11491/6/11497和11564/61/11625；首usage进入模型标准事件及raw incomplete receipt9037c284-a204-41f7-8e77-6e88511b950f/1564bytes，第二原上游usage仅proxy观察。原operation request-a56346d5-762d-4377-95ce-4f850f817cd1/operationId c-real-gateway-retry-usage/stream-jyommq0s1zs，SIGKILL后无sidecar final、settlements=[]；JSONL24entries、read/replay diagnostics=[]、ledger recover result_unknown/TRANSPORT_INTERRUPTED/lastAppliedSequence9，公开run却completed/rev14/seq13/model_error/usage={}。第二pending8eeb72e4-028d-48e1-a128-78533de8cb55只是发送前请求、无raw response/usage，不能把其outcome success初值当终态。

替换Gateway先精确重放原13events、异内容只conflict，随后显式新turn正常完成，newRun c-real-gateway-retry-usage-next-independent-turn/state completed/revision11/lastSeq10/finishReason completed，usage11516/5/11521。新operation outcome completed/result success；new provider POST恰1/HTTP200，新增receipt fa141375-3db7-43a7-97fe-90fcdb64a38f/logical nextRun:model:1/attempt1/success/complete/1599response bytes，request/response逐字等于proxy新POST/delivered SSE，raw usage与new run同11521。原两POST不算自动重发，新POST是probe明确提交的不同工作。

新turn前后旧run/events完整deepEqual，生产ledger重新从新history恢复旧unknown也完整deepEqual；旧24entries前缀JSON逐项一致，新read diagnostics=[]。旧incomplete receipt按requestLogId完整记录比较不变，pending全文deepEqual仍一条，receipt总数只增一条；整个transcript因合法新turn追加而改变，未声称全文不变。新turn成功未补首已交付11497的旧run空汇总，也没有为第二未知用量补账。未对新turn做另一个进程的完整transcript replay，此处是replacement读取原生history和ledger，不扩大为全session冷汇总验收。

源码责任：sidecarClient608-658按本次operationIdentity恢复同operation，recovered unknown且未得到owner resolution时抛普通Error；696-742在transport interruption核对失败后重抛原error，是既有typed unknown降级边。1056-1083身份含run/operation/request/session/turn/binding；SessionOperationLedger44按operationId查，sameDurableOperation308-314要求run/operation/session/turn/idempotencyKey匹配。不同新operation不等于给旧unknown提供事实，因此后续成功不能充当核对收据。新请求是否应整体阻断是其他session政策，本轮不虚构此要求；X12现有缺陷仍是旧unknown被公开普通完成/错误代替。

结论：补充了旧unknown仍在时显式独立新工作实际成功、旧记录与pending不被覆盖的局部正向；既有unknown投影反例和M13缺账仍在。不是原未知效果换runId重做的安全证明、不是transport自动重试、Gateway crash、所有operation恢复或远端取消证明；无ACP权限报文/标准client/其他provider/部署验收。仅改C probe及六文档，28项全open、goal active/未完成/未通过/未验收。

上一轮已完成但尚未落文的聚焦校验：probe node --check exit0；六份文档50个相对链接存在、37个mjs均README登记、28个P-heading，无行尾空白。初版自有temp PuG9lY与最终Zq55dT均确认不存在，主进程/reader/replacement和自有sidecar/SSH均terminal，无活跃会话；不据此升级验收。

## 2026-10-18 unknown 与独立新 turn 合并历史的完整冷重放

本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，继续上一轮明确缺少的“合并session另进程完整replay”，只扩展C既有real-gateway-retry-usage-probe.mjs及六份文档。继续使用相同kill/reopen/next模式；replacement退出后再创建独立只读reader，生产readTranscript/replayTranscriptEntries/SessionAgentLoopOperationLedger读取最终JSONL。reader没有创建Gateway/Router/model，不提供写入能力，transcript writer调用即throw；60秒timeout仅kill自有reader，立即安装error/close并等待退出。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-retry-usage-probe.mjs --kill-retry --reopen-after-kill --next-run-after-kill
```

session34540 / PID62117 exit0，旧reader、replacement及新增完整reader均exit0。自有sidecar62137被SIGKILL并确认signal。两原真实Qwen HTTP200：11491/6/11497先交付，11564/33/11597只在proxy可见；incomplete receipt78600765-e3d4-44a2-8d5f-a4e4fa1154f2/1564bytes与pending dd20171c-5f73-4dc0-b46f-b3d5ce947f24保留。旧operation request-a1ca7275-1aa0-4f94-b6ad-791f4d2b4539/stream-dbb3kzrc3uv仍result_unknown/TRANSPORT_INTERRUPTED/lastAppliedSequence9，无sidecar final、settlements=[]；公开run completed/rev14/seq13/model_error/usage={}。原24entries/13events不变，同run replay精确一致、异内容conflict，无旧请求重做。

显式新run/独立prompt唯一新增HTTP200，11516/5/11521，run completed/rev11/seq10/finishReason completed；新success完整receipt84996e30-2351-430e-87a4-774c4b251b0a/1599bytes，request/response逐字匹配proxy。原条目为新history前缀、旧run/events/unknown和旧receipt/pending完整不变，receipt仅+1。本段为同模式此次实际数据，未覆盖或改写session77276历史。

replacement已经正常退出后，新增独立reader读45entries，read/replay diagnostics=[]，旧unknown完整deepEqual；两operation依次result_unknown与completed，新result success/turns1。两标准usage为11491/6/11497和11516/5/11521；旧turn_result error/turns0/usage={}完整不变，新turn_result及operation result均11516/5/11521。session replayUsage也只有11516/5/11521，未包含旧已报告11497，因此已知usage差异跨独立新turn与完整冷replay保留。第二旧POST仅proxy可见的11597仍未知于运行时，不补造它或称这次冷汇总应包含全部wire用量。

独立reader读取前后transcript逐字相同，父进程复读也逐字相同；receipt全记录数组deepEqual、pending全文deepEqual，旁录posts数不变/新增POST0。只声明收据解析记录不变，未新增收据文件逐字断言。fileUnchanged=true及诊断空证明读投影一致，不证明旧结算恢复或业务结果正确。新增reader自身没有fetch拦截，POST0是父proxy在此期间的观察，不声称全机器零网络活动。

补读TranscriptReplay.ts全文件1-17，将replay委托projectAgentTranscriptEntries；AgentTranscriptProjections.ts295-323的turnSummary仅对turn_result合并usage，不读取标准model_stream_event或raw receipt。SessionOperationLedger.ts实际路径src/agent/modules/transport/sessionOperationLedger.ts1-180按operation恢复；此前一次尝试src/agent/session/SessionOperationLedger.ts报ENOENT，不计源码覆盖。未读RunRegistry，不沿用交接中未读源码为新覆盖。

结论：补齐上一轮明确未做的合并session独立完整冷replay，既有M13.c.2/X05跨turn汇总反例仍在，旧unknown保持而独立新工作成功为局部正向。未恢复旧ModelInvoker settlement、未补未知用量/费用、没有ACP/client权限映射/其他provider/部署新证据；28项open，不新增或关闭问题，goal active/整体未完成/未通过/未验收。仅改C probe与六份文档，无生产/测试/build/dist/构建部署/commit/push。

本轮聚焦校验：probe node --check exit0；六份文档50个相对链接存在、37个mjs均README登记、28个P-heading、无行尾空白。session34540及全部自有reader/replacement已terminal，自有temp VgF5cr确认不存在；聚焦进程查询仅匹配查询自身，无本轮PID/sidecar/reopen/SSH残留。未跑无关全套测试，HEAD未变，整体goal保持active。

## 2026-10-18 真实权限 SDK watch 与跨连接资源状态

上一goal轮为progress（合并session独立冷replay），本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。此前project参数格明确未调用watch，本轮补该具体缺口，只扩展C/ws-permission-reconnect-probe.mjs和六份审计文档。新--permission-watch要求--project-scope-control，沿用真实Gateway/Session/native sidecar/Qwen/透明proxy与合法工具fixture，未伪造通知或修改生产权限bus。三个SDK使用同一Gateway token/同一session；different-project-key仍未注册为第二项目。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/ws-permission-reconnect-probe.mjs --sdk-observation --include-usage --sdk-control-after-disconnect --project-scope-control --permission-watch
```

session67095 / PID64886 exit0。旁观SDK在原web submit之前await注册两个watch（正确key与显式different key），再list空完成同连接往返。真实permission requestId c3d19e11-937b-4a15-9d9f-5786ad1621e9/toolCallId chatcmpl-tool-b52bbfcc9d36549f出现后，旁观SDK list读到同pending，两个watch均[]。原web随后断连/binding释放，无reconnectInteraction；原SDK reattach running/事件prefix7，独立SDK控制原pending。故未收requested不是订阅晚于请求；观察是对应list往返时的有界快照，不声称无限等待也永远没有通知。

实际裁决SDK defaults=different key，同时注册正确key和默认key两个watch；另一正确key SDK也注册watch。不同key list与正确key pending完整相同，run_get found=false/run_events RUN_NOT_FOUND仍成立。不同key SDK allow返回delivered=true、tool实际执行一次；该连接默认key watch收到唯一resolved/相同requestId/different key，正确key watch仍[]。随后正确key SDK重复deny返回delivered=false，该连接watch仍收到resolved/正确key/相同requestId。此时旁观SDK list=[]，两个旁观watch仍[]。JSON permissionWatch输出在后续late deny之前序列化，是该边界快照；之后既有late deny也是false，不把前述数组长度当作整次进程最终全时段计数。finally调用所有unsubscribe并关闭三SDK；未另测unsubscribe后的通知或同SDK stream submit的requested正向。

源码对应：GatewayWsConnection65-68的sendNotification直接发当前this.ws；144-150在当前submit_turn事件循环发requested，payload含session/key/requestId、不含request；176-185在dispatchRequest成功返回后对permission_decide发resolved，不检查result.delivered，projectKey取调用参数。SDK client3761-3781 await connect后仅transport.onNotification注册本地listener，按session及notification projectKey过滤，再包装输入projectKey；没有发送资源watch订阅。types80-93定义requested/resolved而未在本次读到广播或成功消费承诺，transport45-61仅称资源变化hint。因此本例登记“公开watch资源语义需owner裁定”，不把resolved单独当真实消费收据、不新增第29个P-heading，也不虚构跨租户权限边界。真正消费事实仍以respond.delivered及tool执行为准。一次rg误用src/gateway/runtime/InProcessGateway.ts与src/gateway/types.ts报ENOENT，仅使用实际GatewayWsConnection匹配，不算读过两不存在路径。

两真实Qwen HTTP200：3488/30/3518和3538/18/3556，总7026/48/7074。raw receipt e98d8d86-ee36-4789-b737-c274270f620a与4a6fe48a-cf56-42c4-b0bf-df4372d4ba25，logical model:1/2、success/responseComplete true、4703/4509bytes，request/response逐字匹配proxy。run completed/revision32/lastSeq31、durable completion usage同7074，SDK显式observe seq8..31连续/尾页空/等于durable tail；scoped SDK result仍run_not_found（E-05），不计通过。独立原JSONL reader63entries、read/replay diagnostics=[]/fileUnchanged=true，两标准usage、turn_result、operation result及session replay均同7074。原stream仅permission后client_stream_error、无turn_completed，不称自动重挂。

结论：补齐此前明确未测的watch动态分支，观察与当前连接发送/请求key过滤吻合；跨连接资源通知与重复裁决resolved提示的产品合同待明确。正常权限消费/tool1和用量冷汇总为局部正向，不关闭取消/跨重启pending、ACP双向client、M13逐发送持久结算或部署门禁。无ACP报文、其他provider SDK、旧settlement恢复、实付或部署新证据；28项全部open，goal active/未完成/未通过/未验收。只改C probe与文档，无生产/测试/build/dist/构建部署/commit/push，未重复无变化ACP/部署负向探针。

本轮聚焦校验：probe node --check exit0；六文档50相对链接存在、37个mjs README登记、28个P-heading，无行尾空白。主进程session67095及独立transcript reader均terminal/exit0，自有SDK/WS/server/local/proxy/sidecar/SSH finally完成，temp AEYQTw确认不存在；聚焦ps仅查询进程自身匹配，无本轮PID或SSH残留。未跑无关全套测试，探针exit0只说明观察断言完成。

## 2026-10-18 整个 Gateway 在 permission 与审计 append 窗口 SIGKILL

上一goal轮为progress（真实权限watch），当前HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1。既有permission restart在首收据持久后kill，模型complete child的append窗口也不能外推整个Gateway；本轮补该具体组合，仅扩展C/real-gateway-permission-restart-probe.mjs及六文档。--kill-before-append要求--receipt-identity --title-owner=suppress，不改变旧模式。原生JsonlInvocationLogSink.stage仍同步写发送前pending，wrapper append将原record写到明确的临时probe-held-append.json再永不resolve；这份文件仅探针旁证，不是生产receipt、IPC恢复接口或权威费用账。真实permission表明原模型响应已返回且业务继续，kill前未执行工具。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-before-append
```

新模式在真实模型config请求include_usage且关闭prompt suggestions，title显式null factory消除相邻未审计标题调用，Router disabled。透明proxy旁录真实POST请求/响应，父进程等待permission及held append文件，再读取原run/events；保持web连接，直接SIGKILL自有整个Gateway并确认exit signal，之后才close client，避免把断连dispose当crash。替换Gateway使用同root但不注入append gate，查run/events/rebind/list/旧allow，不执行新turn。

首轮session58955 / 父PID78251 exit1：已经完成Gateway kill/替换及held-response逐字proxy匹配/生产receipt0-pending1比较，随后probe误期望replay.diagnostics=[]而失败。实际为唯一transcript_entry_invalid warning，message为Skipping durable message for incomplete turn c-real-permission-restart-run.。这与未完成turn状态一致，不新增产品回归，不把该轮未输出的usage等细节回填；finally仍关闭Gateway/forwarding/SSH并删除自有root。将断言改为确切一条未完成turn警告后复跑。

最终session21886 / 父PID78530 exit0，原Gateway exit code=null/signal=SIGKILL。唯一真实HTTP200/stream/tool请求，held终态success/responseComplete=true、usage3474/27/3501，requestLogId abc20ff4-0497-4953-8333-c4406761417d/providerRequestId243b1594-943e-4358-ac60-07c25d905427/logical c-real-permission-restart-run:model:1。held request解析后与唯一proxy POST匹配（沿用JSON结构比较），held response逐字等proxy旁录；未额外声明request逐字比较。raw含toolCallId chatcmpl-tool-82623b741f62ac15，与后续durable permission requestId68224073-fa71-4813-b89b-89934acb5519关联。顶层accountingKeys=[]，但raw内usage存在，不能说无原始用量。

kill前run running/revision8/lastSeq7，durable七事件至permission_request；web实际收到该请求。kill后原web流client_stream_error/Gateway WebSocket closed。替换实例run interrupted/revision9/lastSeq7，无result；原七事件保留，没有合成turn_completed/error事件。reconnect旧binding stale_binding/requests[]，listPermissions requests[]，旧allow delivered=false/tool-executed marker不存在。replacement阶段proxy新POST0（有界观察至该旧决定响应），未自动重做模型或工具。工具fixture的生产execute没有被调用；不是远端取消或任意副作用证明。

生产invocation文件kill前后完整path→text deepEqual：receiptCount0、pendingCount1，pending requestLogId同上/outcome success初值/responseComplete=false、无responseBody；它只能证明发送前stage，不能因success字样视为已成功/零费用。held完整响应只在probe文件，生产sink未调用append落盘，replacement没有从该probe文件恢复。最终输出最初仍用matchesInvocationReceipt和heldRecordIsProbeSidecarEvidenceOnly标签，业务值实际分别为held记录匹配与probe旁证；运行后仅将字段名改为matchesHeldAppendRecord/heldRecordIsProbeEvidenceOnly并加recordSource说明，未为显示修正重复真实请求。断言和真实观测未变，不混同原CLI Module Protocol sidecar与旁证文件。

父进程（独立于被杀Gateway）使用生产readTranscript/replay读最终27entries：read diagnostics=[]，replay一条上述未完成turn warning，标准usage一条3474/27/3501、turnResults=[]、replayUsage={}。读取前后transcript全文相同。没有独立第四进程reader或production operation ledger恢复调用，不宣称该probe覆盖所有operation unknown状态；业务未完成的空汇总本身不是已完成turn的同一取消投影缺陷，但表明已交付usage与pending没有自动形成可恢复费用终态。

源码复读invocationStorage80-150：stage同步fsync/rename，append为异步队列写receipt后删pending，constructor无恢复扫描。AgentTranscriptProjections150-198明确未完成turn消息被跳过并警告；与既读295-323只合并turn_result共同解释本次replay空。不把正常警告当产品新问题，不对断电/fsync持久性作推论。

结论：此前“Gateway整体crash未验”的宽泛表述收窄为“权限等待/append暂停这一阶段已测，其他退出阶段和旧结算恢复未测”。真实响应已交付后整个Gateway异常退出仍只有发送前pending/零生产receipt，加强既有M12.c.2/X05持久确认/恢复失败门禁，原pending permission重建亦未通过；不新增或关闭P-heading，28项全部open。受控gate不是自然磁盘延迟/断电，也不是Router/ModelInvoker结算恢复；无ACP、其他provider SDK、部署或实付新证据。仅改C probe及六文档，无生产/测试/build/dist/构建部署/commit/push，goal active/整体未完成/未通过/未验收。

本轮聚焦校验：显示字段修正后probe node --check exit0；六文档50相对链接存在、37个mjs README登记、28个P-heading，无行尾空白。session58955/21886均terminal，原Gateway SIGKILL及replacement finally退出，自有forwarding/SSH清理；聚焦ps仅查询自身匹配，同前缀临时root清点为空。未跑无关全套测试，未为显示字段修正重复真实调用，exit0不升级验收。

## 2026-10-18 整个 Gateway append 后 SIGKILL 的同配置对照

上一goal轮为progress（整个Gateway append前窗口），HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮补同配置的append后正向对照，只扩展C/real-gateway-permission-restart-probe.mjs和六文档。新增互斥--kill-after-append，两crash模式均要求receipt identity/title suppress，请求include_usage并关闭prompt suggestions；只有before格安装gate，after格使用原生生产sink。父进程等待真实permission与生产receipt文件非空、所有.pending文件已删除，再保持web连接直接SIGKILL自有Gateway，确认signal后关闭client。与旧默认模式先close client再kill不同，避免把断连清理混入本格。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-after-append
```

session70685 / 父PID80401 exit0，原Gateway code=null/signal=SIGKILL。唯一真实Qwen HTTP200，完整生产success/responseComplete=true receipt997666d4-5778-4e5d-b51c-89de5247636a/providerRequestId9d0d28c6-7bae-4782-a30e-f5c2d8f47af8，logical c-real-permission-restart-run:model:1，raw3475/29/3504。生产request解析后等唯一proxy POST，response逐字相同；receipt和全部invocation文件kill前后及replacement查询后path→text deepEqual，receipt1/pending0，未使用probe-held文件作为after格证据。原始usage在raw内、顶层accountingKeys=[]，不能因此否认raw用量或推导实付/结构化结算。

原Gateway真实permission requestId e6e70e5a-fe5b-473d-804e-b6051f00aa8f/toolCallId chatcmpl-tool-b1ca25dd37e309f9，run running/rev8/seq7，web保持至kill后client_stream_error。replacement同root读取run interrupted/rev9/seq7、无result，原七事件包括permission_request保留、无合成turn_completed/error；旧binding stale_binding/requests[]，permission list空/旧allow delivered=false/tool-executed marker不存在。replacement阶段proxy新POST0，观察截止读run/events/rebind/list/旧决定响应，不宣称无限时间防重或远端cancel。title factory调用但modelCalls0，Router disabled，没有ModelInvoker settlement查询。

独立于原Gateway的父进程用生产readTranscript/replay读取29entries：read diagnostics=[]，replay仍一条transcript_entry_invalid warning/Skipping durable message for incomplete turn c-real-permission-restart-run.，标准usage一条3475/29/3504，turnResults=[]、replayUsage={}，读取前后transcript全文相同。该空汇总属于未完成turn投影，不冒充“已完成turn用量被覆盖”同一缺陷。与before格session21886的receipt0/pending1/3501tokens相比，完整审计收据可读确实由append落盘边界区分；两次请求独立，token差异不作同响应精确复用对照。

为共享检查，原before格输出heldUsage字段改为rawUsage、补mode，pending相关字段使用可选值以支持after格pending空；本轮after格实际运行这些修改，before格未复跑，不把新显示字段回填为旧动态输出。原before业务断言仍保留。两格都没有完成权限恢复/旧权威账恢复，raw可读与业务恢复必须分开。

结论：整个Gateway异常退出的权限等待阶段已有append前/后同配置对照：前者只有stage pending，后者完整生产receipt可读，但两者replacement都没有恢复活跃权限，未完成session也未汇总已知usage。本轮正向证据收窄持久性结论，不关闭M12.c.2/X05恢复门禁；无ACP/client映射、其他provider SDK、断电/所有退出阶段、部署或实付新证据。28项open、goal active/整体未完成/未通过/未验收；仅改C probe与六文档，无生产/测试/build/dist/构建部署/commit/push，未重复无变化环境门禁。

本轮聚焦校验：probe node --check exit0；六文档50相对链接存在、37个mjs README登记、28个P-heading，无行尾空白。session70685及自有Gateway/replacement/forwarding/SSH均terminal，聚焦ps只匹配本轮校验/查询自身，同前缀临时root清点为空。未运行无关全套测试，exit0只表示观察断言完成，不升级验收。

## 2026-10-18 interrupted run 重提与 WebSocket final unknown 可见性

上一goal轮为progress（整个Gateway append后对照），当前HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮补死Gateway的interrupted run重复提交入口，不是之前sidecar unknown/公开completed run的重复提交格。只扩展C/real-gateway-permission-restart-probe.mjs及六文档；新增--retry-interrupted要求append crash模式，复用完整turnInput保证同内容提交，replacement先完成run/events/rebind/list，然后显式再提同run同input、再提同run改message，未换runId或执行新工作。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-after-append --retry-interrupted
```

初版session23634 / 父PID81279 exit0：真实3476/27/3503，完整receipt b2e18d71-9b9b-4a26-ab8e-27650b4b77ba/providerRequestId0b5032a7-187f-449d-8856-c433995816f5。原Gateway SIGKILL后replacement run interrupted/rev9/seq7，相同请求公开iterator仅7旧事件、异内容唯一conflict；run/events/transcript/收据不变、新POST0、permission空/旧allow=false/tool0，生产reader27entries/标准usage3503/replay空及未完成警告。该版没旁录raw final，不能说服务端未发unknown。为确认client丢弃边界，新增只读监听现有secondClient.ws的message，不替换handleMessage，不重写帧；observer只在重复submit期间注册，finally解绑。访问TS private编译后字段仅为probe观测，不新增公开SDK接口。

最终session28922 / 父PID81669 exit0：唯一真实Qwen HTTP200，完整生产receipt77d74017-2d66-4637-9a22-cc49248307eb/providerRequestIdd2bcba6e-6268-43d5-8ee6-d02a773173cd/logical c-real-permission-restart-run:model:1，raw3473/35/3508，toolCallIdchatcmpl-tool-88e25b35dcd4fb54。request结构等proxy唯一POST、response逐字相同。原Gateway等receipt1/pending0后保持web直接SIGKILL并确认signal，替换run interrupted/rev9/seq7，无业务result；旧permission requestId90f2ccbc-df5b-4ef1-938a-95af4b75ca06持久事件在、活跃pending空、旧binding stale、旧allow=false/tool marker无。title null factory/modelCalls0，Router disabled。

重复submit实际raw8event frames：seq0..6/nonfinal逐项等durable七历史event，末尾为旧permission_request；seq7/final=true的event为type error/code result_unknown/message Gateway stream ended without a terminal result./recoverable true。公开RemoteGateway/GatewayWsClient iterator恰好7项、逐项等旧events，没有unknown/turn_completed，迭代自然结束。仅raw final带unknown，不把它算新增durable event或已知成功；同run改message返回唯一conflict/recoverable true。此处使用生产RemoteGateway，不是packages/sdk Query，未冒充已覆盖官方SDK final语义。

重复与冲突前后run完整deepEqual、events完整deepEqual、transcript全文相同、invocation path→text完整相同，providerPosts数不变/新POST0；后续list权限仍空。父进程生产reader35entries/read diagnostics=[]/replay一条未完成turn warning，标准usage3508、turnResults=[]、replayUsage={}，读取前后文件不变。完整raw收据存在并未恢复权限或形成session费用终态。重复历史中的model_request_started/tool_call_started是旧事件重放，不是真实新模型或工具执行。

源码本轮实际读：RunRegistry140-225 initialize在owner死亡时把accepted/running改interrupted，accept215-218只按requestMaterial判冲突，existing即duplicate不分状态；InProcessGateway875-941在duplicate时读历史并yield后直接return，未进入业务reconcile。GatewayWsConnection既读163-169在无业务terminal时用result_unknown生成final封套；GatewayWsClient179-240在非final推event、final分支仅删stream并close，不处理final.event，故公开iterator遗漏该fallback。一次rg错误路径src/gateway/InProcessGateway.ts仅ENOENT，随后定位src/gateway/client/InProcessGateway.ts才计实际读，不扩大到全部RunRegistry/客户端。

结论：此格把“同run防重”推进到“整个Gateway已死、公开run interrupted”的实际重提，局部正向是无重发/冲突检测/历史不变；失败或缺口是旧permission未重建、raw final unknown未进入公开iterator、旧费用未恢复。X12/M17客户端可见性为相邻责任，非本组TurnRunner unknown降级同一根因，沿用既有门禁并参考E-06，不新增第29项。不把自然iterator结束当恢复成功，不把重复submit当owner reconciliation。无ACP/其他provider SDK/部署/ModelInvoker旧settlement恢复或实付新证据，28项open，goal active/未完成/未通过/未验收；只改C probe与文档，无生产/测试/build/dist/构建部署/commit/push。

本轮聚焦校验：probe node --check exit0；六文档50相对链接存在、37个mjs README登记、28个P-heading，无行尾空白。session23634/28922均terminal/exit0，原Gateway SIGKILL、replacement与forwarding/SSH finally退出；聚焦ps仅查询自身匹配，同前缀临时root清点为空。未跑无关全套测试，exit0只说明观察断言完成。

## 2026-10-18 官方 SDK interrupted Query 与 result() 终态

上一goal轮为progress（raw final和旧client可见性），HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮用户继续授权仅C目录，补官方SDK Query而非外推GatewayWsClient结果。扩展既有permission-restart probe新增--sdk-interrupted要求--retry-interrupted，实际生产createQueryWithTransport与GatewayTransport，仅wrapper记录request结果和校验submit结构，不修改传输/消息或Gateway生产代码。原首turn新增canElicit:false以与SDK真实序列化字段一致，非冒充旧轮字节相同。真实provider/append后SIGKILL/替换run与既有模式相同。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-after-append --retry-interrupted --sdk-interrupted
```

首session78867 / 父PID83633 exit1：Query result实际failed，探针预期result_unknown失败，未输出详细错误，不能据此称SDK错误降级。诊断session82156 / 父PID83809 exit1：真实submit参数与原turnInput JSON结构完整deepEqual，SDK先resume_session成功；随后收到唯一error/interaction_reconnect_required/recoverable true，result() failed/error.code同上，无permission callback。前一次replacement web的同run重放已绑定该session，SDK新连接未交接，因此在InProcessGateway740-778 reconnectForTurn门即返回，未进入RunRegistry。两轮不计完整unknown联验，保留失败事实；不能称未知响应已到SDK后丢失。

第三session9170 / 父PID84537 exit1：补显式reconnect_interaction但probe漏await transport.connect，GatewayTransport.send抛transport_error/Gateway WebSocket is not connected，未发送该request，属于probe操作错误。补connect后最终session64599 / 父PID84652 exit0。之后仅将connect/reconnect移进query try/finally、增加已观测handoff断言并移除重复诊断console；最终该清理位置版本语法检查，未为日志/清理位置重复真实请求。先前第三轮未connect、没有已打开SDK socket，外层finally仍清理Gateway/SSH/root。

最终原Gateway唯一真实HTTP200，完整production success/responseComplete receipt1488cb2f-dd88-4a16-9586-6dba44add2ee/providerRequestIdc87d9d97-b381-4c44-84ba-14debe2ae159/logical c-real-permission-restart-run:model:1，raw3474/28/3502。request结构等proxy唯一POST、response逐字等旁录，top accountingKeys=[]，原始raw用量存在但非实付。toolCallIdchatcmpl-tool-9b6622c66b99d8cb、permission requestId3de6a092-4854-4736-a3a4-2dbd74995978。原Gateway等receipt1/pending0后保持web直接SIGKILL并确认；replacement run interrupted/rev9/seq7、旧七事件在、无result。旧binding stale、原permission pending空/旧allow=false/tool0，title modelCalls0/Router disabled。

replacement web重复提交仍7历史event、raw final第8含result_unknown、旧client iterator忽略final；异内容conflict，记录保持。SDK连接随后先connect，再通过生产reconnect_interaction携带replacement web的当前binding，返回outcome reconnected、新generation2/requests[]；这是replacement实例内显式连接交接，不是恢复原死Gateway旧binding或原permission callback。Query初始化实际resume_session，submit实际字段（含canElicit false）与原turnInput序列化后deepEqual，未固定返回事件或改runId。

SDK收到sequence0..7共8条消息：7条历史消息经public mapping，末条type error/code result_unknown/message Gateway stream ended without a terminal result./recoverable true/status failed；result()则为status result_unknown、recovery {sessionId:web:c-real-permission-restart,runId:c-real-permission-restart-run}，没有completed。error message上的通用status failed和result facade的unknown分别记录，不把它当确定执行失败。历史permission.requested使canUseTool callback调用一次，返回deny；生产permission_decide返回delivered=false，工具未执行。这个callback调用只是历史重放消费，不能据SDK弹出审批推断恢复了原pending。SDK requestMethods仅resume_session、permission_decide；connect/reconnect在query wrapper外明确单列，不声称没有它们。

SDK完成后再次完整比较run/events相同、transcript全文相同、invocation path→text相同、proxy新增POST0，pending仍空。父进程原生readTranscript/replay读取28entries，read diagnostics=[]、未完成turn警告一条、标准usage3502、turnResults=[]、replayUsage={}，读取前后transcript不变。没有旧ModelInvoker settle查询或费用账恢复，完整raw仅为审计事实。

源码实际读SDK client1060-1255：Query有sessionId先resume_session，按实际options序列化submit，error result_unknown设置recovery，result()返回稳定facade；1774-1810收到permission即调用handler并发送决定，不检查delivered；transport265-283先push所有event（包括final）再close，因此与GatewayWsClient的final丢弃不同。client280-306/2085-2146/3250-3285及Gateway serializeRunRequestMaterial3078-3090核对选项/结构，InProcessGateway740-789核对interaction门先于Registry。一次带不存在glob的rg在zsh no matches未运行，随后用确定目录搜索，不计不存在路径覆盖。

结论：官方SDK在显式binding交接后的真实interrupted重放中，保留unknown error与result() unknown是局部正向；前置binding拒绝、旧permission callback重放与实际未消费必须分开。旧client丢final问题不能扩写为所有SDK失败，SDK正向也不关闭X12业务核对、权限恢复或M13跨重启账。无ACP标准client/协议报文、其他provider SDK、部署或实付新证据，28项open，goal active/整体未完成/未通过/未验收。只改C probe及六文档，无生产/测试/build/dist/构建部署/commit/push，未重跑无变化ACP或部署门禁。

本轮聚焦校验：最终probe node --check exit0；六文档50相对链接存在、37个mjs README登记、28个P-heading，无行尾空白。四轮主session均terminal，最终session64599 exit0；原Gateway/replacement/SDK/forwarding/SSH已退出，聚焦ps仅匹配查询自身，同前缀临时root清点为空。未跑无关全套测试，清理位置调整后未重复真实调用，exit0不升级整体门禁。

## 2026-10-18 SDK 历史权限回调抛错与 durable unknown 分离

上一goal轮为progress（官方SDK正常回调/unknown），本轮HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅扩展C既有permission-restart probe及六文档。--sdk-permission-error必须--sdk-interrupted，沿用实际Qwen→完整append→Gateway SIGKILL→replacement→同run重放/显式binding交接。应用canUseTool为明确测试callback，记录后throw C_AUDIT_PERMISSION_CALLBACK_ERROR；不替换生产handlePermission、Query.next/result或Gateway决定。新增只读监听SDK transport.socket raw event frames，另建官方SDK client调用runs.get/result，与应用Query终态对照；查询连接不提交新turn。

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-restart-probe.mjs --receipt-identity --title-owner=suppress --kill-after-append --retry-interrupted --sdk-interrupted --sdk-permission-error
```

首session35472 / PID86215 exit1：已完成Query回调错误/failed断言及独立runs.get/result请求，随后直接deepEqual SDK run与RemoteGateway run失败，唯一差异sessionId对sessionKey，其他字段相同。是探针漏做公开映射，不是run发生修改；失败前未完成raw final/全文件后续断言，不回填完整通过。修正比较为移除durable.sessionKey并映射sessionId后复跑，原失败保留。

最终session47009 / PID86401 exit0。真实唯一Qwen HTTP200，production receipt2689def7-68b3-4a4c-8edb-48651c9ab281/providerRequestId5d84375c-ed44-4c77-9a21-86d2ab4f28c2/logical c-real-permission-restart-run:model:1，success/complete、raw3475/26/3501，request结构同proxy/response逐字匹配；top accountingKeys=[]。toolCallIdchatcmpl-tool-bd8055c2090374bf、permission requestId30686ddb-b621-4ef2-8dd0-20e421088dee。原Gateway在receipt1/pending0及真实permission后保持web直接SIGKILL并确认signal，replacement run interrupted/rev9/seq7，原7事件在、无result；活跃permission空、旧binding stale/旧allow=false/tool marker不存在。

SDK生产binding handoff reconnected/generation2/requests[]，resume_session成功，submit同原input结构校验通过。Query公开消息只返回seq0..5六项，尚未向应用yield permission.requested时先执行canUseTool；callback恰一次抛错，生产handlePermission自动发送deny/remember=false/reason SDK permission callback failed.，实际response delivered=false。随后iterator抛code permission_callback_error/message The SDK permission callback failed; the tool request was denied.，result()为status failed/error.code同上，无recovery字段。此message的denied并不证明原permission被消费，false响应与tool0明确限定该含义。

SDK raw socket实际已收8event frames，final=true/seq7的error/result_unknown/Gateway stream ended without a terminal result./recoverable true仍在；Query因本地callback异常提前done，未向调用者yield该queued unknown。独立官方SDK资源client的runs.get返回sessionId映射后的同interrupted/rev9/seq7，runs.result返回status result_unknown/recovery sessionId+runId。这证明应用Query failed未改durable业务事实，不将应用错误说成原执行确定失败；正常callback格session64599仍为Query unknown正向，不能用本格推所有SDK unknown都降级。

SDK结束后再次完整deepEqual RemoteGateway run/events、transcript全文、invocation path→text；proxy新增POST0、工具0、permission pending空。父进程原生reader26entries/read diagnostics=[]、未完成turn warning一条、标准usage3501、turnResults=[]、replayUsage={}，读取前后文件不变。完整raw收据未形成ModelInvoker旧结算恢复或session费用终态，Router disabled/title modelCalls0，本格成本/实付未知。

源码对照沿用已读client1774-1801：callback catch先发deny但不检查delivered再抛permission_callback_error；next1224-1233对非transport/timeout异常设置failed，done后result不继续取已排队unknown。新读client3436-3484的runs.result按run_get终态判断，interrupted无terminal返回unknown/recovery；runs.get公开sessionId映射不同于RemoteGateway。SDK transport仍保留final帧，测试没有更改该实现或拦截网络响应。

结论：补齐应用权限回调异常时Query终态与durable执行事实的分离，需按session/run再查unknown，不从failed或denied文案推执行已确定失败/权限已恢复。不新增第29项或将应用callback异常直接定为产品新缺陷；沿用X12/M17责任待核对，M13跨重启账、ACP、其他真实provider SDK和部署门禁仍未验收。28项全部open，goal active/未完成/未通过/未验收；只改C probe与六文档，无生产/测试/build/dist/构建部署/commit/push，未重跑无变化ACP/部署负向探针。

## 2026-10-18 真实 Responses 兼容服务流式与非流式终态

上轮为检查点汇报、无新证据；此前非流式session92636有实际输出。本轮HEAD复核44440c9fd23eacc73d0826e662f746bd28da5aa1，原脏工作区保留。复读src/model/providers/openai-responses/request.ts1-110、response.ts1-90/118-123、stream.ts34-150及src/model/streaming/streamModel.ts1-240/280-342。complete按response.status=incomplete映射length；stream102-113在response.completed归一化usage并返回stop/tool_call，115-118在response.incomplete仅输出length、无usage。后者只是源码证据，需真实该事件才能证明动态漏量。先前错误路径completeModel.ts/streamModel.ts未读取，不列覆盖。

仅扩展C既有real-provider-accounting-restart-probe.mjs，新增--responses-protocol和要求该开关的--responses-stream。独立child使用生产ModelRuntime与JsonlInvocationLogSink，经自有SSH jinan40→127.0.0.1:8000访问/v1/responses。无Router/Gateway/Session或SDK。模型Qwen3.5-27B，用户要求Reply with exactly C_ACCOUNTING_RESTART_OK.，max_output_tokens32/store=false，extra chat_template_kwargs.enable_thinking=false。stream为真实runtime.stream消费。fetch wrapper对clone.text并行旁录，立即返回原Response；消费完成后等capture及被记录的生产append Promise，再退出child，父进程从磁盘读receipt并比较requestBody/responseBody逐字及HTTP状态。未验证首帧时延、逐帧到达或背压，不据clone旁录称流时序验收。旧session92636的wrapper先完整缓冲再返回，仅能支持非流式证据。

命令（cwd为指定worktree）：

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-accounting-restart-probe.mjs --responses-protocol --responses-stream
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-provider-accounting-restart-probe.mjs --responses-protocol
```

首stream session40647 exit1：实际终帧type=response.completed，探针先验断言response.incomplete失败，尚未打印完整结果；不能归为产品失败或宣称已得到该事件usage遗漏。finally清理运行。修正为先输出实际terminal/event，再按观察到的completed/incomplete分支检查usage，不改provider响应，也不把terminal改写为目标事件。

最终stream session56477 exit0，child code0/signalnull，唯一HTTP200、40个真实SSE frame/sequence0..39。尾帧type=response.completed、response.id=resp_ab0284703c307cce，但response.status=incomplete、incomplete_details.reason=max_output_tokens；raw usage input20/output32/cache0/total52。canonical为request_started/message_start/32个text_delta/usage/message_end，唯一usage同20/32/52、唯一end.finishReason=stop。响应文本为截断的Thinking Process及请求分析，没有完成要求的精确文本。receipt eb5250ad-4d43-4782-a204-ff18e68a06f7/provider requestId eb8ddd01-04c9-435f-90a4-8c15721ffca6/logical c-accounting-run:model:1/attempt1，protocol openai-responses、outcome success、responseComplete=true、httpStatus200；生产request/response逐字等旁录。这里responseComplete表示原始响应传输完整，不是生成完整或任务成功。

当前版本complete对照session88249 exit0，child code0/signalnull、唯一HTTP200、raw status=incomplete/max_output_tokens，canonical finishReason=length，usage20/32/cache0/52，文本仍为截断分析。receipt39c46731-8c39-4e8d-ad63-c4c28c075487/provider requestId5159663d-f299-479c-869a-d4d13ad28187，同logical/attempt1、success/responseComplete=true/HTTP200，request/response逐字等旁录。前轮旧非流式session92636 exit0：同20/32/52、length，receipt e152f933-beda-40e5-a525-9ebbef901816/provider requestId0ebdf9c2-8719-4fd8-a0fb-1be1f2efd230；本轮不将其当新执行或流式时序证据。

两次最终receipt顶层usageKeys=[]，hasUsage/hasNativeCost/hasCostUsd/hasSettlementId=false、durableSettlement=false，而raw response明确含usage。该字段检查只覆盖invocation receipt，不否认已有原生stats的结构化投影；未调用Router/ModelInvoker settle，不能据它宣称所有持久账不存在或旧费用恢复。两请求独立，token相等不意味着同一个响应重放。probe打印的sshCleanup字段在finally前仍null/null，不是清理确认，须由退出后检查补充。

结论：新增真实Responses-compatible协议的stream/complete证据，标准用量保留是局部正向；当前服务stream事件名completed与内部incomplete矛盾，适配器据事件名输出stop，而complete据内部状态正确length。先界定该兼容服务的终态政策/adapter职责，不直接泛化为官方OpenAI协议违例、不新增P-heading。真实response.incomplete事件分支仍未动态覆盖，本轮不能声称该分支已实际丢usage；不变换真实SSE来伪造自然上游证据。官方OpenAI/Anthropic/Google服务或SDK、ACP十一门禁、Gateway权限恢复、M11/M17及部署均未由本格补齐，28项全部open、goal active/未完成/未通过/未验收。仅C probe与六文档写入，无生产/测试/build/dist/构建部署/commit/push。

退出后校验：node --check exit0，六文档50个本地链接可达、无行尾空格、P-heading恰28；tmpdir中c-real-accounting-restart-*为空，进程清点无自有probe/8000转发SSH。初次pgrep命中过瞬时检查命令PID90055，复查该PID已不存在；另一次进程清点误在默认cwd运行，因继承NODE_OPTIONS引用缺失proxy-preload而未启动，随后在指定worktree用env -u NODE_OPTIONS完成检查，activeProbeOrTunnel=[]。没有据失败的清点宣称清理通过。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；无活跃运行/等待句柄。本轮为新增真实协议证据与文档同步的progress，goal保持active。

## 2026-10-18 Responses 兼容服务的 Gateway 正常权限与冷汇总

上一轮真实Responses stream/complete及文档同步为progress。本轮HEAD复核仍44440c9fd23eacc73d0826e662f746bd28da5aa1。尚缺此协议的Gateway权限/工具续接证据，故仅扩展C既有real-gateway-permission-matrix-probe.mjs，不重复Chat Completions正常分支。新增--responses-protocol受限要求receipt-identity/include-usage/case=allow或deny，拒绝与abort/followup/competing/suggestion模式混用；原include-usage在此协议表示核对终帧usage，实际请求不发Chat Completions的stream_options。配置改protocol为openai-responses，raw SSE不变换；识别function_call及function_call_output、response.usage，其余生产Gateway/Session/tool/sink与冷reader复用。

复读src/model/providers/openai-responses/request.ts150-215、stream.ts140-238的工具输入/输出映射和工具事件身份；src/cli/createLocalGateway.ts615-642选择deployment factory，AgentLoopDeploymentProfile默认stdio。probe未注入agentLoopFactory、未添加transport observer；独立原生reader实际读取agent_loop_operation_started/terminal并调用SessionAgentLoopOperationLedger.recover。默认stdio装配、业务operation持久记录与真实工具行为为实际范围，不据配置单独宣称捕获所有sidecar帧、取消排空或跨进程owner reconciliation。Router disabled、标题显式null、无suggestion请求，合法工具content数组；模型maxOutput256、retry0、真实服务经自有SSH jinan40→127.0.0.1:8000。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --responses-protocol --receipt-identity --include-usage --case=allow
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --responses-protocol --receipt-identity --include-usage --case=deny
```

allow session82833/PID91062 exit0：真实两次/v1/responses POST HTTP200，各生产receipt success/responseComplete=true，首3523/58/3581、次3608/35/3643、cacheRead0，合计7131/93/7224。唯一permission request发生时stage/append各1、工具0；allow后工具恰1，两model_request_started，run completed、turn_completed正常，wire function_call的call_id与续接function_call_output匹配。首receipt411c2a8e-b108-44b1-b931-196e96c3a0e6/logical c-real-permission-allow-1:model:1；第二为同scope的独立requestLogId/requestId/logical model:2（断言通过，摘要未重复转录其UUID）。live/run用量同合计，独立child生产reader105entries、read/replay diagnostics=[]、turn_result success/turns2，标准usage序号51/99分别3581/3643，replay同7224，全文前后相同。业务operation terminal序号102/outcome completed、request-85b10fde-a40a-4999-82b1-4205be39df51/stream-betfqwgzt3，ledger恢复terminal/completed且用量同7224。最终回答明确工具已执行及audit_tool completed。首次allow输出重复完整terminal内instructions，工具输出被截断；已看到的cold汇总与最终exit0保留，未把截断输出中的未转录字段当完整可见证据。之后只缩减终帧打印字段，不改请求/响应或断言，不为打印变动重发allow。

deny session97020/PID91470 exit0：真实两次/v1/responses POST HTTP200，首3520/64/3584、次3685/86/3771、cacheRead0，合计7205/150/7355。唯一permission requestId f0abdad3-9dec-4c49-9f9d-cf37b2d9c8b6；等待时stage/append各1/工具0，deny后permission_denied1、tool_call_finished ok=false、工具执行0，两model_request_started，run completed/revision139/lastSeq138。首receiptfc9956ce-367c-452f-93b2-16212a987f6d/provider requestId976a3742-305b-45e9-a53e-f25853713f1d，次669de7e0-28b3-4304-8615-3d511c05ff35/provider requestIdafe1dadd-eb55-4242-bce8-d580cf124215；logical分别c-real-permission-deny-2:model:1/2，attempt均1。wire首function_call事件选取的call_8d3f5f66a961a133与续接function_call_output同ID；最终completed快照另列chatcmpl-tool-8f0d6ca0efc5445d，不将终帧快照字段冒充已验证的稳定单一provider ID，当前断言仅覆盖工具流事件→续接使用的ID。标准operation permissionDenials含call_8d3f5f66a961a133/audit_tool/permission_required，最终模型明确报告拒绝。

deny两终帧type=response.completed且response.status=completed/incomplete_details=null，response.id分别resp_96ddbcec419d4b63与resp_85c9fba762d2aba6；没有上一轮32-token场景的completed/incomplete矛盾。live/durable run总量7355，独立reader162entries、read/replay diagnostics=[]、turn_result success/turns2，标准usage序号57/156为3584/3771、replay同7355，transcript全文未变。业务operation terminal序号159/outcome completed、request-bf1f7d09-bddb-4f17-8db7-1c9a5cca9e9e/stream-pdpcpb6u0u，ledger恢复terminal/completed且结果同7355。此reader不启动Gateway/模型请求，不称活跃permission重建。

两格四笔请求均与对应receipt.requestBody做JSON结构比较、responseBody与proxy旁录逐字比较，HTTP200/协议openai-responses/stream=true，无stream_options；scopes各格一致、logical每轮递增、requestId/requestLogId不同。receipt顶层usage/nativeCost/costUsd/settlementId缺失，accountingKeys=[]，raw均保留实际usage。这里只检查raw audit与业务汇总，不查询ModelInvoker结算、不否认原生stats结构化投影，也不把provider tokens当美元实付。两个进程输出exit0只表示本探针断言/观察完成；没有SDK Query、ACP标准client/双向permission报文、Responses取消/timeout/重试/跨重启pending、M11 provenance或部署验证。

结论：真实Responses协议覆盖推进到Gateway正常allow/deny、工具续接及冷汇总，M12正常工具映射/M13正常聚合获得局部正向；现有取消用量、跨重启持久结算、M11/M17反例与ACP十一门禁/部署缺口继续阻止验收。仅当前Qwen兼容服务，不算官方OpenAI服务/SDK或其他provider验收，不新增/关闭问题，28项open、goal active/整体未完成/未通过/未验收。两最终进程已terminal，自有SSH/probe进程清点为空、临时root前缀目录为空；无生产/测试/build/dist/构建部署/commit/push写入。

最终静态校验：matrix probe node --check exit0；六份文档50个本地链接可达、无行尾空格、issues P-heading28，临时目录为空，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。本轮无活跃等待句柄，为新增实际协议链与冷汇总证据的progress。deny工具流与终帧快照的call_id差异已明确保留，尚未独立做逐帧身份矩阵，不把正常业务成功作为该差异的完整验收。

本轮聚焦校验：最终probe node --check exit0；六文档50相对链接存在、37个mjs README登记、28个P-heading，无行尾空白。session35472/47009均terminal，最终47009 exit0；自有Gateway/replacement/SDK/forwarding/SSH退出，同前缀临时root清点为空。首次ps宽匹配误中无关进程数字，精确PID/SSH模式复核仅查询自身匹配，无自有残留，未触碰无关进程。未跑无关全套测试，exit0只表示观察断言完成。
