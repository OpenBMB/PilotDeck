# E 修补交付

2026-10-21。E授权内可交付项已完成；整体M1、阶段3、阶段4仍按协调矩阵判定，不以本报告的局部通过替代。未调用live provider、安装旧发行、改系统delegation或提交推送部署。两个内部日志helper本来已在241246987基线，用户再次批准后沿用，本轮未重复创建或引入后端。

## 1. 运行版本与写集

- 工作树：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，HEAD `2412469877d8862fc5ae963590dc50cdb81ba257`；原dirty lock保留。
- S1源码：`/tmp/pilotdeck-gap-acceptance-20261021-E/source`；证据：相邻`evidence`；官方工具：相邻`tools`。Node22.23.3/pnpm10.32.1，冻结安装与必要构建exit0，详见[S1-baseline](S1-baseline.md)。未使用旧shared dist或原node_modules。
- E生产overlay仅`src/adapters/acp/AcpGatewayAdapter.ts`，普通hook成功/next_turn及已有permission bridge的permission_denied诊断不再误判为内容失败；真实错误、失败hook、未知status、terminal/cancel确认门保留。
- E原测试overlay仅`tests/adapters/acp/E-phase4-gateway-adapter.spec.ts`和`E-phase4-permission-bridge.spec.ts`的明确fixture/错误预期修复，下节列证据。
- 新测试/driver：`tests/gap-acceptance/E-official-tools.ts`、`E-acp-audit.ts`、`E-acp-official.spec.ts`、`E-acp-diagnostics.spec.ts`、`E-a2a-official.spec.ts`、`E-sdk-provider-driver.ts`、`E-sdk-provider.spec.ts`、`E-helper-logging.spec.ts`。
- 共享只读输入`C-provider-contract.ts`；A-owned `src/cli/ProjectSessionFactory.ts`的可选saved binding恢复overlay由A复制到S1 source，E保留并只读复签project/session限制与原finite/refs。B/C/D测试文件虽在共享source，不由本报告命令执行。无其他A/B生产overlay、manifest/lock/node_modules同步。
- 各命令cwd固定source，前缀`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`。官方driver再设`E_OFFICIAL_TOOLS_ROOT=../tools`与`E_ACCEPTANCE_EVIDENCE=../evidence`的绝对路径。

## 2. S3 ACP 官方SDK驱动

实际端为`@agentclientprotocol/sdk@2.0.0` stable `ClientApp`、协议1，spawn真实`src/cli/pilotdeck-acp.ts`，确定性localhost OpenAI SSE。不是独立编辑器、公开发布bin或真实provider认证。消息和HTTP实发均保存。

统一命令后半：`node --import tsx --test --test-timeout=60000 tests/gap-acceptance/E-acp-official.spec.ts`。用环境参数分别隔离三种退出，最终工件均唯一命名，不再覆写last-attempt。

| 输入/实际范围 | runner exit | 实际CLI结果/工件（相对evidence） |
| --- | --- | --- |
| `E_ACP_ATTEMPT=12-clean-title E_ACP_CLEANUP_ONLY=1`：title完成屏障；文本、update、拒绝工具后模型继续、主动取消、MCP准备失败、EOF | 0，1/1 | pid83727，CLI exit0；`E-acp-attempt12.log`、`E-acp-official-12-clean-title.json`、`E-acp-12-clean-title-gateway.jsonl`；7 HTTP发送、1权限回调 |
| `E_ACP_ATTEMPT=13-inflight-title E_ACP_CLEANUP_ONLY=1 E_ACP_TITLE_MODE=inflight`：title保持在途后主动取消 | 0，1/1观察断言 | pid84254，业务prompt确为cancelled，CLI exit1；`E-acp-attempt13.log`、`E-acp-official-13-inflight-title.json`、同名gateway；7 HTTP发送；stderr保存`Session title calls failed`→`AbortError: acp_cancel`聚合 |
| `E_ACP_ATTEMPT=14-artifact-rejection`：title完成，真实allow写入及不支持的file_artifacts边界 | 0，1/1观察断言 | pid85772，allowed.txt实写；prompt应用错误1000/data.pilotdeck CAPABILITY_UNAVAILABLE；binding uncertain导致EOF exit1，非title错误；`E-acp-attempt14.log`、`E-acp-official-14-artifact-rejection.json`及gateway；10 HTTP发送、2权限回调 |

三案都核initialize protocol1/loadSession=false、新会话、文本chunk；load/resume/list/close/delete/set_mode/authenticate拒绝-32601、image拒绝-32602；每request恰一response，cancel notification零response，stdout逐行纯JSONRPC，实际子进程退出已收。MCP缺失命令准备失败仍明确拒绝；长路径早期触发ENAMETOOLONG，最终改短独立项目后不把它冒成功MCP工具调用。完整MCP成功互通、独立编辑器仍未认证。

保留title在途取消的原宿主保守合同：A只读确认TurnRunner将title rejection纳入sessionTitleErrors、dispose聚合；原title-drain测试也要求取消/cleanup失败传播。本轮不按error.name或signal.aborted吞异常；title完成EOF0不能覆盖在途EOF1。file_artifacts不在当前ACP可投影profile，本轮未实施F扩展；其uncertain退出1也不能称正常退出。

早期attempt1/2为项目注册/realpath fixture失败，3–5定位hook/next_turn误判，6/7定位artifact/permission_denied，8–10曾到EOF1；这些log保留。早期`E-acp-last-attempt.json`曾被覆盖，attempt9原title深层审计只剩当时工具执行摘要，不能把现last-attempt冒原件；attempt13重新定向复现并保存上述唯一原件。attempt11 title完成后仍EOF1，唯一JSON说明为artifact uncertain，不归title失败。

## 3. 受影响旧回归与窄修验证

原命令：`node --import tsx --test tests/adapters/acp/E-phase4-gateway-adapter.spec.ts tests/adapters/acp/E-phase4-permission-bridge.spec.ts tests/adapters/acp/E-phase4-dispose.spec.ts tests/composition/E-catch-logging.spec.ts`。

- `E-affected-regressions.log`实际exit1，33项=21pass/7fail/5cancel。运行版本为S1+A Factory+E adapter，旧测试未改。
- 对照仅用`git show HEAD:src/adapters/acp/AcpGatewayAdapter.ts`保存为`evidence/AcpGatewayAdapter-baseline.ts`并临时替换source adapter，运行前两测试文件：`E-baseline-regressions.log`exit1，19项=7pass/7fail/5cancel。没有运行另14项，所以不冒33项基线对照。完成后已恢复E最终adapter。
- 5个cancel为gateway文件`update barrier`、`send failure`、`missing, ambiguous...`、`incremental cursor`、`real InProcessGateway...`。第一个fixture先await dispose，再release sendUpdate gate；dispose原合同停止接入并await active.promise/finished，形成自等待；后4未执行。删除该过时“dispose应立即拒绝”断言，保busy、独立session、真实gate/结果及末尾dispose。属于fixture缺陷，不是产品排空失败。
- 7个fail为permission文件`missing live ID`、`invalid option`、`stale original binding`、`prepared capability`中的abort-after-allow、`cancellation during reconnect`、`update failure`、`request consumed`。它们已正确拒绝prompt/零效果，但随后无条件await dispose成功。既有adapter.prompt catch设置binding.uncertain，closeBindings在未确认清理时返回result_unknown；与原阶段4保守合同一致。仅改dispose预期为result_unknown，正常两种capability gate仍期待dispose成功；保deny、零效果、callback/pending等所有业务断言。这是测试错误预期修正，没有更改产品清理政策。
- 最小复验使用`--test-name-pattern='update barrier|send failure|missing, ambiguous|incremental cursor|real InProcessGateway|missing live ID|invalid option|stale original|prepared capability|cancellation during|update failure|request consumed'`和上述前两文件：`E-failed-regressions-final.log`exit0，12/12。未重复另21个green；不能称最终full33重跑。
- 新`E-acp-diagnostics.spec.ts`正常status/failed-hook/真实error/delivery-failure四分支1/1、exit0，`E-acp-diagnostics.log`；后一次strict发现测试漏recoverable必需字段，补false后`E-regressions-strict-final.log`exit0。
- `E-helper-logging.spec.ts`1/1、exit0，`E-helper-logging.log`：原异常同对象保留、operation/session仍在、host与SDK stderr双失败每次仅两次写入且不递归。旧helper及caller33批中的对应8项也通过；不据此代签所有name-only等级分支。固定末级fallback/name-only历史余量未形成本轮新反例，保有限未认证，不继续搜全仓。

## 4. S3 A2A 参考SDK运行端

`@a2a-js/sdk@1.3.0`的真实DefaultRequestHandler、JsonRpcTransportHandler、InMemoryTaskStore和ServerCallContext协议1.0，Node HTTP承载，自定义确定性AgentExecutor。准确名称为“冻结参考SDK server＋确定性executor”，没有运行上游独立sample进程，不冒独立远端产品。

命令：`node --import tsx --test --test-timeout=60000 tests/gap-acceptance/E-a2a-official.spec.ts`，`E-a2a-final.log`exit0，1/1；原双端请求/execute/cancel记录`E-a2a-reference.json`。

通过真实Registry→Factory→handle.a2a：card发布门、Send/Get/artifact、INPUT_REQUIRED/AUTH_REQUIRED与同task followup、同context两task内容不串线、已消费query不重消费、活跃executor真实CancelTask并释放gate、丢回包unknown不重发、peer独立已知taskID后显式query、dispose旧handle拒绝、重新open无Send、reload后新binding拒旧target。6个distinct task、8个SendMessage（含2 followup），card GET独立计数。显式lost query的taskID来自测试peer审计，不能推生产能从丢失回包恢复未知taskID。

attempt1/2为confirmation/canceled拼写fixture修正，3的server在WORKING execute已返回、SDK可自行CANCELED不调用executor.cancelTask，4改活跃gate后通过。attempt5额外错误预期reload立即废除leased handle；实际原合同generation退休与lease释放分开，改为dispose旧handle→新代handle拒旧target，未改产品。旧A冷恢复另属S2证据，本案不替跨进程恢复。

## 5. S4 SDK全链driver与准确边界

真实公共SDK WS→Gateway→default stdio→原read_file/Node execution world→createModelRuntime OpenAI adapter→transport→原native settlement/trace/stats/cold journal→SDK实体查询。fixture fetch只替传输响应，无in-process raw模型伪造；text实际1发送、自然工具2、cancel1；title显式host provider关闭，无隐含标题发送。取消无usage则原unknown/{}、responseComplete=false；其他provider fixture报告7/2/9及nativeCost .001，估费/服务报告/真实账单不混同，真实账单未验证。

公共driver显式ProviderSource fixture/live，默认测试仅fixture；live先C.requireLiveAuthorization，再要求exact encoded body输入token上界callback、服务身份与正额度/本批上限，fetch前逐次request admission和输出reserve、native retries0。不自动查询余额/count，不承诺输出max_tokens等价全树真实账单硬限；本轮没有live发送。

原C五边界完整RouterStatsRecord同构断言过强。依据module-entity-contract.zh.md:217允许兼容输出裁剪但保completeness/reasons/result_unknown；SDK entities.ts及composition/entityQuery.ts只暴露entityChange和受限correlation，accounting不在现DTO合同。没有产品缺字段反例，不扩SDK。原host发送identity/accounting、trace、stats/cold逐值对账；SDK核attemptID、router.stats owner、脱敏session、sourceId=model.attempt、durable/incomplete与原reasons。不能证明SDK逐attempt accounting字段，也不复制stats冒SDK返回。C已窄复签。

环境失败历史：attempt1冷读误指定root/router而实际原collector读process.env默认home；attempt2/3保留SDK accounting缺失/optional cache* undefined与JSON省略差异；text/tool按序列化语义修正后2/2，final3/3。早期功能通过不满足隔离：`/Users/a1/.pilotdeck/router/stats.jsonl`被本driver追加19条，来自attempt1/2/3各4、text-tool-final3、provider-final4；`E-early-shared-stats-audit.json`以projectPath匹配`/T/E-provider-(text|tool|cancel)-`且turnId精确`E-provider-(text|tool|cancel)`保存19个原identity。未删或重写共享记录，不用共享总行数证明隔离。

最终修复只在driver：withPilotHome包裹整个run、finally恢复原process.env（原无值则delete），同一模块driverTail串行化，测试同进程concurrency=false；成功和主动抛错均验证finally恢复。最终`E-sdk-provider-isolation-verified.log`exit0，4/4（环境恢复1＋三场景）；`E-sdk-isolation-verified-strict.log`exit0。每个`E-sdk-provider-{text,tool,cancel}.json`保存唯一root与isolation：cold从该root/home/router/stats.jsonl读取，临时账含本次root，共享账不含该root，非总行数比较。早期共享污染如实保留；不需要生产变更。

## 6. S6 真实发行候选

`gh api repos/openbmb/PilotDeck/releases?per_page=3`exit0，`S6-release-candidates.jsonl`：真实非draft/non-prerelease桌面发行v2026.10.20（2026-10-20T03:25:16Z）、v2026.10.17（2026-10-16T21:11:33Z）、v2026.10.16（2026-10-15T21:31:37Z），含mac/windows/linux实物。只读元数据，未下载/安装/计算完整性值。

public npm `pnpm view @pilotdeck/sdk versions --json`exit1/E404，`S6-sdk-versions.log`，只说明该registry查询无包，不证明所有私有发行不存在。本地v2026.10.17 commit `52660d51a9292032ae9ca485eafb30175858741d`根private pilotdeck0.1.0、workspaces仅desktop/ui，`git show ...:packages/sdk/package.json`exit128不存在。桌面release不能自动当受支持旧SDK/Module peer。未有具体支持窗口、方向及旧SDK/peer/格式实物，保持外部缺证；A/B已接候选，不造legacy，不用父commit代发行，不运行双向矩阵。

## 7. 收口

最终新增驱动strict `E-strict-final.log`exit0；新增诊断/原测试修后strict及S4隔离后strict分别如上；tracked E diff check exit0。相关runner/CLI均真实退出，最终S1 source恢复E adapter和两项原测试overlay；没有遗留ACP/SDK/旧回归挂起进程。每个观察测试通过与产品CLI退出分列，不累计重复为distinct完成率。

本组有界goal完成只表示S1/S3可执行验证、S4 fixture/门与S6候选/日志余量交付；S3完整独立应用、title在途EOF正常退出、artifact支持、S4官方live、S5平台、S6兼容窗口仍未认证或未实现，按原owner/协调处理。F1–F4与阶段5未启动。

## 8. 收口后ACP残余退出路径（2026-10-21）

本节按README新有界任务更新前节的两条退出缺口，不改变artifact投影仍不支持及其他外部缺证。基线仍为S1 `2412469877d8862fc5ae963590dc50cdb81ba257`，Node22.23.3、原冻结依赖；E生产新增overlay只有`src/adapters/acp/AcpGatewayAdapter.ts`，测试overlay为`E-acp-official.spec.ts`、新增`E-acp-projection-cleanup.spec.ts`，沿用原`E-acp-audit.ts`。A交接稳定`src/agent/turn/TurnRunner.ts`及`src/agent/session/AgentSession.ts`，原Factory及前批明确overlay保持。无生产manifest/lock/install/shared dist改动，无live/提交/推送/部署。

adapter为明确`file_artifacts`投影拒绝保留私有原Error，继续消费原Gateway迭代器，等待唯一匹配终态、真实EOF、权限callback及取消确认（如果曾发起）；只有正常成功终态或已确认正常清理的aborted终态，且无其他错误，才允许该拒绝不污染binding。prompt仍返回原`CAPABILITY_UNAVAILABLE`，不冒成功，不添加artifact投影，不自动重试。其他投影不明、status/error、权限失败、missing/duplicate/mismatch/error terminal、迭代/cleanup失败继续unknown；有次生故障时原投影拒绝及原cleanup Error保在cause链。并发dispose只豁免这个已证明清理且同一对象的拒绝，仍await原closeSession；未提交就dispose的原安全关闭行为与错误聚合保持。

title实链经过AgentSession自有controller，Fence.signal只供Gateway停止/替换门。E曾按初始裁决在Fence准确acp_cancel创建DOMException，但真实attempt17仍失败，暴露AgentSession仍字符串abort；协调转A原writer修AgentSession内部准确取消点。E撤回本轮Fence唯一行及无关断言，最终Fence无diff。A的title catch仅同scope已取消且caught===reason、非AggregateError、非native cleanup标记才豁免；实际排空仍由原promise gate负责，详见S-A原证据。

| 独立原始工件（均在`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence`） | 真实结果 |
| --- | --- |
| `E-acp-projection-cleanup-15.log` | 初版12项10pass/2fail exit1；一项fixture cause断言与一项未分类cancel错误，修正后保留原失败 |
| `E-acp-projection-cleanup-16.log` | 初版12/12 exit0，含后来撤回的Fence单项；不计最终不同用例数 |
| `E-acp-17-combined-inflight.log`、`E-acp-17-combined-inflight.json`、对应gateway.jsonl | runner0/1 exit1、CLI exit1；artifact已正常排空，title仍在streamModel重造字符串AbortError，原失败完整保留 |
| `E-acp-affected-18.log` | 原gateway/permission/dispose及前批diagnostics共26项25pass/1fail exit1；唯一回归为未提交dispose没有close，生产修回原行为 |
| `E-acp-dispose-admission-20.log` | 仅受影响未提交dispose单项1/1 exit0；其余25绿未重跑 |
| `E-acp-strict-19.log` | exit2，新增fixture terminal.errors误写string，改用真实AgentError，不放宽生产类型 |
| `E-acp-22-final-inflight.log`、`E-acp-official-22-final-inflight.json`、`E-acp-22-final-inflight.json`及gateway.jsonl | 官方SDK2.0.0→实际CLI，runner1/1 exit0，子pid94888自然EOF退出code0/signal null；HTTP10、permission2，title在途cancel返回cancelled、无Session title calls failed，allow真实文件写入后仍CAPABILITY_UNAVAILABLE |
| `E-acp-projection-cleanup-24.log` | 最终11项11/11 exit0；另删去Fence单项。补强原应用Error与iterator/cancel/close原Error身份及await close gate |
| `E-acp-projection-extra-26.log` | 新增terminal之后cleanup抛错、cancel identity mismatch、no_active_turn三项3/3 exit0；共14个不同artifact用例分批通过，不称一次全14重跑 |
| `E-acp-strict-27-final.log` | 最终两个E入口及递归闭包strict实际exit0；早前修fixture后strict21/25亦0 |

动态命令均用`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test`加表中精确入口；官方driver额外`E_OFFICIAL_TOOLS_ROOT=/tmp/pilotdeck-gap-acceptance-20261021-E/tools E_ACCEPTANCE_EVIDENCE=/tmp/pilotdeck-gap-acceptance-20261021-E/evidence E_ACP_ATTEMPT=22-final-inflight E_ACP_TITLE_MODE=inflight`。最终官方成功后仅补artifact次生故障cause保留与新增负例，并未重跑不变的title成功路径。strict参数沿S1，不运行宽套。

attempt22独立短root `/private/tmp/E-acp-ctqch9`，HOME/PILOT_HOME均在root内、router disabled，临时stats文件未产生；只读确认共享stats不含该root，未更改共享记录。pid94888已退出，runner/typecheck会话均已回收。最终E scoped diff-check0；旧失败工件未覆盖。真实cleanup继续失败由本节14项和A native title-cleanup gate反例支撑，不将后者冒称新增真实CLI故障注入。官方独立编辑器、live provider、artifact投影功能、S5/S6及F仍未认证或未实现。
