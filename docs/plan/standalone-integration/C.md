# standalone_alpha1 集成 C组

状态：C本人冲突接入与有界验收完成，不代整体集成完成。实际get_goal=null后创建本轮无预算有界集成goal。工作树`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，协调checkpoint `8c3798390`，源`ce150d95a481f67f38d952d9a5182f45a3dd043d`已真实merge，C不提交merge。

## 精确写集

- `tools/agent-loop-parity/run.py`：本人冲突。合入源分支native/sidecar按scenario+adapter+ref隔离runtime root，保当前invocation身份、生产sidecar证明和unknown判断。
- `tools/agent-loop-parity/trace.py`：本人冲突。保当前`lifecycle_blocked`持久状态证明，接源状态位置比较、隔离runtime home规范化；不将失败/unknown折成成功，不丢模型请求/响应顺序或预算值。
- `tools/agent-loop-parity/test_trace.py`：已自动合并的源测试；C只在需要新增有意义反例时改动，验证两边状态门并存及差异仍可见。
- 本文档为C唯一集成记录。其余生产只读；共享lock/stash/备份由协调独占。仅git add本人明确路径，不commit/merge/push，不写shared dist/node_modules，不发provider。

## 冲突取舍与验证计划

`run.py`旧侧仅sidecar使用scenario共享root；源侧隔离native/sidecar及ref，可避免超时残留污染，沿原adapter_env出口接入，不增业务状态store。

`trace.py`旧侧要求`turn_timeout/lifecycle_blocked/context_budget`逐次先持久后可见；源侧仍要求旧`max_budget_reached`并加入有界场景的host调度位置对照。保留四种原状态名，legacy名不别名成新状态；所选位置规则仅改变相对host callback位置，值/次数、同actor model exchange、tool部分序仍独立验证。

先运行Python trace/runner本组单元测试，不依赖尚未解完的TS生产。所有生产冲突解除后，由E/协调独立构建与产品入口验收；本组之后核实际SOP/KM入口和唯一owner接缝，不另实现或以目录存在记PASS。

## 已执行证据与跨owner核对

- `python3 -B -m unittest discover -s tools/agent-loop-parity -p test_trace.py -v`：**60/60 exit0**（`ed82a2`），日志`/tmp/C-standalone-integration-trace.log`。包含源adapter隔离/预算值不丢/model request不得跨自身response，以及C新增current/legacy阻塞状态missing/late/重复可见事件拒绝、completed与result_unknown不同。四文件diff-check0 `5ece56`；已精确stage四路径，不包含任何他组或lock。
- 独立Python源SOP v4原owner验证：`env PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=packages/sop-runtime/src:packages/sop-runtime/tests python3 -B -m unittest test_execution_v4.ExecutionTests.test_unknown_lease_no_replay_cancel_and_scope test_execution_v4.ExecutionTests.test_nested_foreach_isolated_inputs_join_and_retry -v`：**2/2 exit0**（`ced2df`），日志`/tmp/C-standalone-integration-sop-owner.log`。真实源ExecutionService+临时SQLite；lease失效原call不能submit/retry、其他scope不能query、cancel停新claim；foreach不继承未映射attachments/history、不同executionId、仅失败项attempt2重试。无模型/provider，无TS构建或产品入口声明。

### 实体与唯一owner

| 实际入口/实体 | 权威owner与交接 | C检查范围/结果 |
| --- | --- | --- |
| `PortableSopRuntimeClient` / `PortableSopHostClient` v3 | Runtime HTTP提交图迁移与revision；HostClient只将真实runtime state/step映射为StaffDeck接口 | 已读prepare/submit/resume/session及projection；不得由本地状态冒remote确认 |
| `SopStateStore` | 原host JSON保存replyDelivery/resumeIntent/resumeRequests与runtime投影；配置runtime时read取remote revision，runtime成功前写原resumeIntent，不确定错误保留同request恢复，明确4xx除408允许更正 | 已读commitSubmission/resume/read/readLocal/write；单原sessionLocks及原atomic rename。B冲突未冻结前不提前签最终实现，legacy v2路径与新v3声明区分 |
| `packages/sop-runtime` v4 | 原`ExecutionService`+`SqliteStore`拥有run/call/lease/events，`SopExecutionHost`仅claim/heartbeat/submit，未知结果不当成功 | 上述2项真实Python原store通过；v4独立API不伪作v3 state副本 |
| `createKnowledgeModulePort` | assertBinding后knowledge-core/v1走createIndependentKnowledgePort；共享`knowledgeCoreOperations.mjs`完成wire/能力/space/readOnly映射，无新增host知识业务store | C实际读factory与共享operation mapper，D原79/79传输日志另签，不升级为真实KM持久验收 |
| `startLocalKnowledgeRuntime` | 只拥有本次spawn的`knowledge_core.cli`子进程、lock及关闭；外部已安装KM服务持久`localRuntime.dataDirectory/knowledge.sqlite` | C实读spawn/readiness/exit/stop。Python backend源码不在本repo；E真实source/venv/store工件待精确回传，不能冒已有源码集成验收 |

### 具体交接问题

C实读`PortableSopRuntimeClient.ts:99–101`生命周期响应只要求requestId为string，不等于发送的原requestId；`SopStateStore.resume`随后可能把错误操作的remote state/revision写成本地receipt。已具体交B唯一writer：校验响应requestId等值，错响应须拒绝且不清原resumeIntent，冷重建仅允许原request恢复；B补原定向反例后C只读复核，不跨写。

当前未解的其他组TS冲突不归C本组失败；未运行联合编译、安装、浏览器/真实KM或provider。C不重复历史53场景，不用旧parity成功替本次真实产品集成。

D追加REST unknown修复已由C只读复签：`domainPorts.ts`能力协商/映射完成后仅一次fetch，fetch或body读取异常标`MODULE_ABORTED/MODULE_TIMEOUT/MODULE_TRANSPORT_UNAVAILABLE`及`outcome=result_unknown`，没有重放；声明/凭据/SD authority拒绝在dispatch前。原`tests/composition/knowledge-core.spec.ts:24`真实socket消费写body后断连，断言writes1与unknown。D原回交13/13、旧fixture补query后失败单案1/1，C只读原生产/断言（`0a48cc`/`f1f155`），未重跑或冒真实backend数据验收。

E实际外部KM源候选已回传`/Users/a1/.codex/worktrees/standalone-alpha1-20261013/StaffDeck/knowledge_core`，正从其wheel安装隔离`/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/E/km-venv`。此为定位/安装中事实，最终import/SQLite/产品日志尚未收取，不据路径存在提前标通过；候选仅待全部冲突解除后冻结。

全局冲突实际清零（`4d7b86`），C cached scoped whitespace0（`ee7dc7`）。A源旧`new AgentLoop(input.capabilities)`与当前模块接口不兼容，已由原writer改为统一`sessionLoopFactory`，C实际读create新scope/admission、v4 factory及metadata/Registry分流（`e8e0e1`/`c3ef3e`/`5410f2`）：显式factory→dependency factory→当前formal deployment fallback，保完整sidecarModules，仅v4去旧staffDeckSop decorator并启structured-output stop；原forkOperation/sessionScope/plugin/publicModelAdmission保留，PD/SD admission只fresh原scope时落各自字段，cold不回填。实际读取A `final-affected.log` **8/8**（`45c2cf`），A另交fork-owner3/3与owner-strict-final0；C有限签所读接缝，不重复执行或冒真实v4模型turn。

B原writer已修requestId等值并核state同session、安全整数revision不倒退，新5案实际断言错success/error ID、异session、revision type/stale均保原intent，冷重建原payload完全相同、原receipt幂等不再发送。C读代码/断言（`cd8eda`/`266a64`）有限签方向，最终动态log待收。C进一步指出GET session scope未验，B已加同一options.sessionId（C复读`b4871c`）和三负例，尚待最终运行结果。B node runner去parent.commitMessage且node messages/entries/savedSteer/persistence同源，C已读`99791a`；实际stdio/TCP父子冷恢复由B执行。

D最终原工件C只读：`D/km-integration-final.log` **13/13**（`49e94f`）、`focused-strict.log`为空成功日志按D实际exit0回交收取（C不由空内容推断exit）。C另实读外部KM `runtime.py/cli.py`的Runtime→KernelRuntime、kernel initialize持DatabaseLock及唯一engine/Content/Tasks/Evidence/Search、API lifespan finally close（`b07974`/`a914f0`/`91d9ee`），确认PD未并留第二KM存储实现。外部已安装wheel与具体SQLite冷恢复仍以E最终工件为准。

## C最终交付

B请求身份风险原writer修复已完成有限复签：C实际读`/tmp/B-standalone-integration-recovery.log`（`ba7f0b`），13个portable recovery案例全部ok，分别为GET scope/revision3、既有明确拒绝/不确定交付5、错success/error requestId与state scope/revision5。整日志为14pass/1fail（另含config基础通过和managed runtime环境失败），不伪称整文件通过。新反例实际证明错响应不记receipt、原intent保留，完整store重建后仅原command可恢复、发送payload完全相同、duplicate不再发送。B另正收尾managed/v4 fixture，与上述已绿门分开。

父子持久化独立owner回收：C实际读`/tmp/B-standalone-integration-node-cold.log` **4/4**（`92769e`），真实stdio/TCP两种transport各正常节点与handoff/restart恢复，代码已去父commitMessage并保node persistence/input同源。`/tmp/B-standalone-integration-strict.log`空成功日志，按B实际exit0回交收取，C不由空日志自行推断。C未重复B green。

C写集最终仍仅run.py、trace.py、test_trace.py与本表，四路径已精确stage。本人Python动态60/60 trace+2/2源v4 owner通过，cached diffcheck0（`4e627b`），全局U空已实查；没有运行依赖shared dist的parity/proof或将旧53场景替代当前产品验收。当前runner仍PilotDeck sidecar-only，不因源adapter_env支持native而重新宣称native可用。源SOP/KM接入由原owner实现，C没有并留第二业务实现、回退当前协议/unknown或篡改他组文件。

E实际隔离KM import已按其原表收取为`/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/E/km-venv/lib/python3.14/site-packages/knowledge_core`，含内置UI且不从StaffDeck backend运行时import；真实新数据目录SQLite、重启、安装/浏览器结果由E/协调继续验收。C本组完成不以这些在途结果为通过，也不代整体merge验收。协调独占merge commit、lock/stash恢复和心跳；C未commit/merge/push、未发provider、未写共享输出。

### B最终追加回收

本组goal完成后仅只读收取B准确最终工件，不重跑或重开goal：`/tmp/B-standalone-integration-core.log` **21/21、0fail/0skip**（C复读`7d715f`），包含13个portable恢复反例与真实HTTP Runtime恢复；A原Factory补structured-output plugin后，`/tmp/B-standalone-integration-v4-execution-final.log` **1/1、0fail/0skip**（`6393ed`），实际Gateway+execute_code batch+隔离host model+SDK；`/tmp/B-standalone-integration-v4-managed-final.log` **1/1、0fail/0skip**（`b3f6f0`），managed独立Runtime启动/存储探测/仅关闭本人子进程。上述actual exit0及最终v4 strict0由B原进程回交；C实读TAP，不冒亲自执行。此前managed环境失败与v4 fixture失败保留为历史，当前相应受影响案例已由原writer修后闭环；不将这些结果扩称E最终安装/浏览器或整体merge通过。

### E产品边最终有限证据签

C仅只读回收E原工件，未重跑、未发provider、未修改E输出或重开已完成goal。实读`E/km-product-complete/report.json`（`42c708`）为`passed`：原`webRuntimeSupervisor.js start-built`入口、Gateway/真实Python KM、导入job succeeded与检索200；桌面1440x1000及移动390x844浏览器fixture均通过，pageErrors为空。SQLite明确为`E/km-product-complete/instance-AIwgKb/data/knowledge.sqlite`，持久文档`kdoc_fad4df8060cd4808804bb52e3539be85`；原fixture（`1f9aa0`）实际断言supervisor重启后与CLI server复用同一文档ID、三次PD退出后managed KM不再ready，并拒绝重复manager启动。此为原报告及断言的有限证据签，C未亲自重启服务或重新目视截图。

独立安装边：`E/km-install.log`（`63a994`）记录从`knowledge_core-0.1.0-py3-none-any.whl`安装，报告Python为`E/km-venv/bin/python`；E原进程回交installed import落在`E/km-venv/lib/python3.14/site-packages/knowledge_core`，不以路径存在替代import执行。`E/installed-sop-v4.log`实读TAP **1/1、0fail/0skip**（`770eed`），实际记录`real=false/files=12/total=78/status=completed/deterministicModelRequests=15`。C另读candidate原B强fixture导入`../../../consumer/public.mjs`（`c5c261`），consumer仅导出已安装`@pilotdeck/sdk`（`c3cf82`）；覆盖Gateway、execute_code batch、隔离host节点与SDK。安装tgz消费及actual exit0由E原进程回交；确定性请求不冒live模型验收。

candidate最新A plugin生产tsc0按E原进程回交收取；`E/core-production-final-plugin.log`实读为空（`5b41f1`），C不由空内容自行断言exit0。原`build-results.json`仍保早期core/UI失败；`km-product-profile/report.json`与`km-product-final/report.json`仍为`not_accepted`，隐藏option/selector等待超时（`d2982e`），不抹除或改称历史整轮通过。当前complete报告通过只闭环该产品fixture；本次零live，不代协调者整体merge/commit、lock恢复或全量验收。
