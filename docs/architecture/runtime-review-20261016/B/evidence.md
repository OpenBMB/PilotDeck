# B 组证据与限制

## 真实 provider 插件状态续传与冷重开（2026-10-19）

本批在用户改为逐条符合性审查前已执行完；本次仅整理既有产物，不重跑业务。[启动 runner](verify-gateway-plugin-startup.mjs)经真实createLocalGateway/default stdio及Qwen兼容HTTP，执行同Gateway两次run、关闭后独立冷Gateway第三次run。[恢复 runner](verify-gateway-plugin-recovery.mjs)保留原路径与旧run精确查询/重试。插件request effect只修改provider请求候选：省略tools、toolChoice=none、enable_thinking=false，在最后user候选追加精确回复指令；没有改变canonical Context/持久历史的owner。

| 原始批次 | 父/宿主/冷进程/SSH PID | HTTP及业务结果 | 原日志/每run Gateway事件 |
| --- | --- | --- | --- |
| [v1](artifacts/gateway-plugin-state-real-reopen.json) | 35351/35411/35433/35365 | 3×400；空tools数组非法；业务exit1 | 17→33→49；各7 |
| [v2](artifacts/gateway-plugin-state-real-reopen-v2.json) | 35678/35693/35720/35692 | 3×400；重复system位置非法；业务exit1 | 17→33→49；各7 |
| [v3](artifacts/gateway-plugin-state-real-reopen-v3.json) | 36840/36855/37018/36854 | 3×200；3次完整SSE B_PLUGIN_REAL_OK和[DONE]；业务exit0 | 21→41→61；各10 |

三批create state均为`[null,{version:1,value:{count:1}},null]`，snapshot count为1→2→1。前两run有实际wire：execute state从空对象变为count1，final分别count1/count2；冷run只有create/snapshot marker，**未捕获冷execute/final wire**。因此证明同Gateway内存续传与本批冷重置，不能称跨重启持久恢复或状态迁移。v3三次原operation均completed，durable terminal及ledger recovered resolution均不含pluginState；新instance/generation逐run不同。

[独立离线核验器](verify-gateway-plugin-real-state-artifact.mjs)PID57641/exit0产出[核验JSON](artifacts/gateway-plugin-state-real-verification.json)。它逐批核对原生invocation request/response与proxy字节内容、真实HTTP状态及请求身份；v1/v2原生responseComplete=false，而proxy complete=true仅指错误正文接收完整。v3正式SessionRuntime.restore、replay、Context配对及ledger恢复通过，零tool call/result；原日志prefix、旧run及精确重试events保持，查询/重试零新transport执行、零新增marker/历史写入。21个业务PID均不存在、临时根已删除。v3 stdio为36859/36958/37024。

[两次核验首失败](artifacts/gateway-plugin-state-real-verifier-first-failure.txt)保留：57406错误预期HTTP400的responseComplete=true，57558匹配错误漏掉原错误正文中tools的反引号。修正离线预期后核验通过，没有修改三份原始JSON或重跑业务；这些审计断言错误不计产品缺陷。首两业务请求构造失败与第三批业务成功分别保留。

本证据补M07/STATE-01/03、UNI-07与替换重启消费者边；同Gateway计数递增满足局部状态传递，冷reset及无持久state接线仍不满足目标恢复要求。未验证早期fork历史匹配、冻结旧插件迁移、管理生效回执、官方多provider/ACP、Linux/nsjail或全资源树drain。不新增B问题编号；五P1/一P2 open、13代码范围read/partial、X03 partial、X08 blocked保持。审查结束口径以[当前目标](README.md#当前审查目标与完成标准2026-10-19-修订)为准，历史goal active不再作为本次结束条件。

## 默认 scheduler 结果边的同 ID 冲突三态（2026-10-19）

既有[直接Loop四态](reproduce-extra-tool-results.md)为模型fixture，既有真实orphan侧链为注入ToolPort；本批补同ID不同内容在原生工具/default stdio/Gateway的持久消费者边。[runner](verify-recorder-real-stdio.mjs)增加--duplicate-results，经createAgentSessionWithStorage的内部审计__configure取得本次实际scope.services.toolScheduler，确认ConcurrentToolScheduler及ToolRuntime类，包装executeAll但首先await原方法，以原生PermissionRuntime/ToolRuntime/Bash真正追加一行。随后返回原结果或插入同ID success冲突项（content=B_CONFLICTING_DUPLICATE、data.auditDuplicate=true），分别位于原结果前/后；finally恢复方法。此为审计主动破坏结果数组，不证明默认scheduler自然产生重复，也不改变生产/公共协议。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-duplicate-results.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --duplicate-results
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-duplicate-results-artifact.mjs
```

[原产物](artifacts/recorder-duplicate-results.json)父28359/exit0，一批三态各单Bash/effect、HTTP2、71 entries。[独立verifier](verify-recorder-duplicate-results-artifact.mjs)29826首轮exit1错误预期故障step不completed；[首失败](artifacts/recorder-duplicate-results-verifier-first-failure.txt)保留。原日志显示第二domain拒绝后error projection56先保存，下一prepare通过openNextStep保存step1 completed57、第二model_request59；修正为严格验证该顺序后30777/exit0，生成[核验结果](artifacts/recorder-duplicate-results-verification.json)，未重跑业务或修改原JSON。

| 同次事实/消费者 | 正常 | duplicate-first | duplicate-last |
| --- | --- | --- | --- |
| 原scheduler执行结果/审计返回结果 | 1/1 | 1/2 | 1/2 |
| domain tool_result seq55 | 原Bash success | 冲突success先入盘；真实native success未写入 | 原Bash success先入盘；冲突项未写入 |
| capability execute_batch response | ok=true/原success | ok=false/tool_result_without_call | ok=false/tool_result_without_call |
| 模型tool projection | success seq57 | error seq56 | error seq56 |
| step1 completed时点 | seq56，投影前 | seq57，错误投影后/第二request前 | 同左 |
| 第二真实HTTP的tool正文 | 原success正文 | Tool result 原call has no open call in step 1. | 同类错误，保留本call身份 |
| ledger/Host/Registry | completed/success | completed/success | completed/success |
| Gateway工具ok/run状态/事件 | true/completed/15 | false/completed/15 | false/completed/15 |

三态原生权限各1次且原始scheduler结果均为Bash success/exitCode0，effects恰B_RECORDER_ONCE一行。审计数组保留同一call ID的两个不同结果及原始native结果，使duplicate-first的domain与native不等有直接对照，不把被注入内容当真实工具输出。M16模型错误内容不等于已保存的首domain成功内容；原domain第一条保存成功后第二条拒绝，步骤完成并非原results数组原子接受。全部正式storage.restore/SessionRuntime/replay/Context配对通过，不能据此推断内容语义一致。

错误投影receipt分别为4cb15bff-56e4-4512-81d3-4b004383d8d6/operationa666193a-382d-4608-a53d-5d2883b66c6f（first）和623f8f16-ccff-42e6-a39d-c30c2dd4038f/operation6e53b94c-9946-49ef-b688-5016a235b012（last）；wire persist_message原commitOperationId与返回entries receipt、JSONL entryId/sequence一致。独立核验逐项检查原调用/权限/执行/数组顺序、唯一domain与projection、原生provider日志requestBody=实际HTTP、首SSE重建原call、第二HTTP精确tool错误和SSE最终文本；没有把模型回复B_RECORDER_DONE当结果语义认证。原Gateway完整get/reattach/events/SDK查询与精确请求重放/另一reader冷查询相等，零重执行/Session创建；SDK结果沿E-05 run_not_found，未称查询全通过。

源码[AgentSessionScopeBundle.ts](../../../../src/agent/session/AgentSessionScopeBundle.ts):80-95创建原runtime/scheduler，[AgentSessionRuntimeBundle.ts](../../../../src/agent/session/AgentSessionRuntimeBundle.ts):192-207通过原adapter再包装durableToolPort；[durableToolPort.ts](../../../../src/agent/modules/capability/durableToolPort.ts):12-21先保存call再委托执行、逐条保存results；[AgentSessionEventRecorder.ts](../../../../src/agent/session/AgentSessionEventRecorder.ts):292-304按数组顺序await，[SessionDomainValidation.ts](../../../../src/session/events/SessionDomainValidation.ts):290-297删除open call后拒同ID第二项。因此dispatcher.ts:184还在await，不会进入:185数量检查；[hostToolPort.ts](../../../../src/agent/modules/capability/hostToolPort.ts):212-214/372-390将整批拒绝映射为原call错误，M16接收的已是单error，不是直接多result分支。recorder.ts:189-205/512-519在新请求前关闭旧step，解释故障step仍completed。本证据补A-RECORDER-001/B-M16-001共同边，不新增编号、不认定所有装配同根因或默认scheduler违约。

SSH28477、stdio28589/28691/28901、独立reader28661/28872/29017均exit0；独立核验确认八个业务PID不存在、临时根删除，首失败及通过verifier亦已退出。只写B目录。13模块partial、X03 partial、X08 blocked、五P1/一P2 open和goal active保持；未补跨owner签认、原unknown仲裁、真实nsjail或完整四场景/UNI验收。

## 投影确认未知终帧前的同实例控制查询（2026-10-19）

此前[终帧控制](#默认-stdio-真实终帧前的-statusresumeack-控制请求2026-10-19)发生于domain保存后确认未知，原Loop仍生成错误投影并completed；不能用它证明tool_result_message保存后unknown的原server状态。本批[runner](verify-recorder-real-stdio.mjs)允许投影unknown模式与原terminal-controls组合，原真实Qwen/default stdio/Bash/Gateway两态运行后，在receive观察原final、尚未yield给Host时暂存该帧，同child顺序发送status/resume/ack/status，最后原样继续交付。没有修改生产实现或默认能力，也没有直接调用ModuleOperationHost.resolve。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-projection-terminal-controls.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --recover-receipts --projection-save-unknown --terminal-controls
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-projection-controls-artifact.mjs
```

[原产物](artifacts/recorder-projection-terminal-controls.json)父25601/exit0，业务一次完成。[独立verifier](verify-recorder-projection-controls-artifact.mjs)26017首轮exit1，:40原预期将state错误写成result_unknown，实际为resolving；[失败记录](artifacts/recorder-projection-terminal-controls-verifier-first-failure.txt)保留命令/PID/错误及依据。核对现行源码后仅修正该预期，26432/exit0产出[核验结果](artifacts/recorder-projection-terminal-controls-verification.json)；未重跑业务或改原产物，没有把首失败计通过。

| 同实例控制与宿主链 | 正常对照 | success投影保存后unknown |
| --- | --- | --- |
| 原业务事实 | HTTP2/Bash1/effect1、domain55/projection57均success | HTTP1/Bash1/effect1、domain55/projection57均success |
| 暂存原final | completed/sequence60，原JSONL67条 | result_unknown/sequence47，原JSONL57条 |
| 同request两次status | state completed/outcome completed | state resolving/outcome result_unknown |
| status身份与时点 | 原run/operation/requestIds、cancelRequested=false，两次完整相等含updatedAt | 同样完整相等，不表示有仲裁工作正在运行 |
| resume/ack控制 | 原stream/binding及lastAppliedSequence59；RESUME_UNSUPPORTED/ACK_UNSUPPORTED | 原stream/binding及lastAppliedSequence46；同样拒绝 |
| 控制期间raw/effect | 逐字不变 | 逐字不变；原success投影保留 |
| 原final交Host后 | 最终71条/ledger completed，Gateway completed15事件 | 最终60条/ledger unknown，无turn_result，Gateway interrupted8事件/SDK failed unknown |

控制请求使用实际hello的moduleInstanceId/connectionGeneration、原final.streamId和此前已交付连续事件的末序号，不虚构cursor。原wire顺序中final之后才是控制request/response；Host交付被审计包装暂存，故原JSONL尚无agent_loop_operation_terminal或turn_result。两次status payload逐字段相等；resume/ack失败与公告execute.resumeSupport=none、resume/ack.enabled=false一致。之后未再execute，原final原样交Host；正常追加4条、故障追加3条。故障投影receipt c08aa724-f8bd-4565-8139-397fa827003e、operation0c96bcda-26b3-4c12-8f2d-6571a6a57475及entry身份通过原路径冷receipt三查/save0/冲突控制核对。

独立核验复用[投影基础核验](verify-recorder-projection-unknown-artifact.mjs)，仍严格验证persist_message unknown响应，另将已由专用verifier逐条验证的控制回复从业务失败响应计数中区分；不再用“所有失败response只能1个”错误拒绝明确禁用的两个控制。专用核验涵盖全部帧合法性、先后关系、同binding/stream/cursor、status完整性和前后相等、原raw前缀及单副作用；基础核验继续覆盖domain/projection/receipt、实际provider request/SSE、原ledger、Gateway完整查询/事件重放、SDK和独立reader。控制响应未转成原execute的新业务结果。

源码[agentLoopSidecarServer.ts](../../../../src/agent/modules/transport/agentLoopSidecarServer.ts):395-400将typed unknown交sendResultUnknown，:462-483先recordFinal再发布unknown final；[moduleRuntime.ts](../../../../src/agent/modules/transport/moduleRuntime.ts):48-55明确将outcome result_unknown映射state resolving，:108-110返回clone。原server:556-626的status按requestOperations索引，默认resume/ack在能力门禁直接拒绝。本轮resolving仅是可观察状态，未证明resolve调度、旧receipt核定、Context repair、自动重连或原unknown完成结算。

SSH25615、原stdio25628/25762、独立reader25729/25810均exit0；独立核验确认六个业务PID不存在和临时根删除，失败/成功verifier也已退出。仅写B审计脚本、原始/核验JSON、失败说明及文档。13模块partial、X03 partial、X08 blocked、五P1/一P2 open、goal active保持，不算相邻owner签认或完整四场景/UNI验收。

## 投影确认未知后的原 writer 缓存与持久查询（2026-10-19）

前批已证明独立冷writer查回原receipt及公开resume行为，但未实测发生原unknown的writer自身。本批[runner](verify-recorder-real-stdio.mjs)增加--same-writer-receipt，要求投影确认未知模式且不合并resume；仍为真实Qwen/原生Bash/default stdio/原storage/Gateway链。两态原业务及精确旧请求重放完成后、Gateway/Session/writer关闭前，由审计代码直接读取原writer并重复调用原commitTranscript端口；不是默认client的自动重试，没有再次执行工具、清理缓存或修复Context。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-projection-original-writer.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --recover-receipts --projection-save-unknown --same-writer-receipt
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-original-writer-artifact.mjs
```

[原产物](artifacts/recorder-projection-original-writer.json)父23457/exit0，[独立核验](verify-recorder-original-writer-artifact.mjs)23861/exit0及[结果](artifacts/recorder-projection-original-writer-verification.json)保留。业务仅执行这一批；独立核验只读产物并调用正式restore/Context/ledger，不重发HTTP。

| 原writer与消费者 | 正常对照 | success投影确认未知 |
| --- | --- | --- |
| 原真实业务 | 71 entries、HTTP2、Bash/effect各1 | 60 entries、HTTP1、Bash/effect各1 |
| 原durable事实 | success domain55、success projection57 | 同样success domain55、success projection57 |
| 原writer.queryCommitEntries(operationId) | 完整读出原projection entry/runtimeCommit | 同样读取原已保存success投影 |
| 原commitTranscript两次正确input | 同一个fulfilled Promise、完整entries receipt相等 | 同一个rejected Promise，两次均为注入时原CommitResultUnknownError对象 |
| 重复入口query/save | 0/0；冲突input拒绝 | 0/0；冲突input拒绝 |
| 独立冷writer同/重复/新writer | 同原entries receipt，save0、冲突拒绝 | 同样entries确认，原receipt/operation/entry身份保持 |
| 原ledger及Gateway | terminal/completed、15事件，SDK E-05保持 | result_unknown/interrupted、8事件，SDK failed/result_unknown保持 |

正常receipt为f5569f9d-c9ce-42ec-b817-eef08e3b1e72、operation6a63358e-5424-47c2-83d8-70786f95fda0；故障receipt为d7cd4046-234b-4d6f-8e41-e24781eefa3c、operation5549fd19-05a6-405f-8457-9372fa9a13a4。后者原Error中的receipt.confirmation仍unknown，而冷查是entries；两者entryId/sequence/recordKind与原saved.runtimeCommit一致。原samePromise/原Error身份是同进程运行时严格断言，JSON保存断言结果；独立verifier核对其字段及错误/receipt内容，不声称跨进程重新取得原JS对象身份。

探针先用未包装原query读取原projection，再临时计数queryCommitEntries并以save tripwire调用原commitTranscript；同input clone重入复用Promise，conflict拒绝，finally恢复query。JSONL原文、effects一行、Registry原文和HTTP/wire/工具计数逐项前后一致；原Gateway get/reattach/events/SDK完整查询不变。之后正式关闭Session/writer/stdio，独立reader在相同storage路径核对原receipt、domain、Context配对、provider request/SSE和旧ledger/Gateway，所有冷查询无Session创建或重execute。独立verifier同时复用原投影完整核验，未减少原断言。

源码[CommitReceipt.ts](../../../../src/agent/runtime/context/CommitReceipt.ts):54-66先命中per-writer operation memo并返回原Promise，:74-85只在该writer首次operation查询时从durable entries恢复receipt；拒绝也保留。原生[JsonlTranscriptWriter.ts](../../../../src/session/transcript/JsonlTranscriptWriter.ts):93-97直接查询eventStore；[TurnRunner.ts](../../../../src/agent/turn/TurnRunner.ts):481-483向同一writer调用commitTranscript。故本批证明的是原memo与持久查询分属不同恢复入口，不将符合缓存设计的unknown保留另建缺陷，也不将新writer entries确认视为原Loop unconfirmed清除或旧operation结算。

原SSH23471、stdio23473/23524、reader23514/23593均exit0；独立核验确认父及五child PID不存在、临时root已删除。只写B审计脚本/产物/文档，无生产、测试、公共协议或相邻台账改动。13模块partial、X03 partial、X08 blocked、五P1/一P2 open、goal active保持，未取得相邻owner签认或完整四场景/UNI验收。

## 成功工具投影确认未知后的原路径公开恢复（2026-10-19）

在上一批成功tool_result_message保存后确认未知切点上，追加独立进程公开resumeAgentSession、新真实模型请求及恢复后旧run独立冷读。[原产物](artifacts/recorder-projection-same-path.json)保留父16504的exit1和原AssertionError；[独立verifier](verify-recorder-projection-same-path-artifact.mjs)19542/exit0、[核验结果](artifacts/recorder-projection-same-path-verification.json)明确parentPassed=false。未为得到绿色重跑业务，未修改原产物。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-projection-same-path.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --recover-receipts --projection-save-unknown --resume-same-path
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-projection-same-path-artifact.mjs
```

首命令是已执行业务命令，原文件使用wx，不能覆盖重跑。原Session/writer/stdio退出后保持原storageConfig/transcriptPath/effects/Registry，另一进程使用[公开恢复runner](verify-recorder-resume.mjs)--same-path；没有复制JSONL到新存储。父业务比较在所有恢复及独立reader证据收齐后失败：原runner:497直接deepEqual独立JSON结果与内存SDK结果，故障组sdk.result.error后者为PilotDeckError实例，前者仅枚举字段code/name/retryable；message/stack、prototype及undefined字段无法直接跨JSON比较。保留错误正文和原堆栈，不记原runner passed。当前B runner仅对该跨进程比较显式JSON归一化；独立verifier只接受此产物PID/缺passed/精确错误类别、差异文本和原失败行，再完整核对业务与恢复证据，不豁免其他失败。

| 同次链路 | 正常对照 | 成功投影保存后确认未知 |
| --- | --- | --- |
| 原真实Qwen/default stdio/原生Bash | HTTP2、单effect、56 entries；domain40/projection42 | HTTP1、单effect、60 entries；domain55/projection57，均success |
| 原路径receipt查询 | 同/重复/新writer原receipt相等、save0、冲突拒绝 | 同样成立；receipt6827dcc7-82bd-49c3-be0b-69e079b04eb7，operation0e538558-503d-484c-80d9-8174989a311c |
| 旧turn重试 | duplicate_turn_start，session_started，metadata+1 | 同样拒绝；wire/prepare/HTTP/工具均0 |
| 公开恢复初值 | snapshot含原user/assistant/tool投影/assistant | snapshot仅原user；两条transcript_entry_invalid warning，跳过未完成旧turn durable消息 |
| 新turn b-recorder-resumed-new | 新default stdio、真实HTTP200×1、工具0、completed | 同样新execute完成、工具0；不是旧operation继续执行 |
| 新HTTP非system角色 | user, assistant, tool, assistant, user；原tool正文完整 | user, user；无原assistant/tool投影，不消费已存success |
| 最终原路径JSONL | 78 entries；旧ledger terminal/completed | 82 entries；旧ledger result_unknown，新ledger terminal/completed |
| 恢复后旧Gateway/SDK | completed、15事件；E-05 run_not_found保持 | interrupted、8事件；SDK failed/result_unknown保持 |

独立核验重用[原投影核验函数](verify-recorder-projection-unknown-artifact.mjs)，包含原native恢复/Context配对、domain与projection raw、原receipt三查/save0/冲突、Module原请求响应/final、provider request/SSE和旧Gateway完整查询。新增检查原raw字节前缀、全部旧entry/receipt/domain/ledger逐字段不变；retry只追加metadata、无新call/domain/tool projection；新prepared与snapshot逐消息匹配，原生HTTP request/log完全一致、SSE重建B_RECORDER_RESUME_OK且无tool call。恢复后父Gateway及另reader的get/reattach/events/SDK查询完整等于恢复前、旧事件逐项相等、Session创建0；effects始终一行，Registry原文前后相同，最终reader entries/replay/旧ledger相等。

源码归属核对[resumeAgentSession.ts](../../../../src/session/resume/resumeAgentSession.ts):62-118正式storage.restore→replay→createAgentSessionStateFromReplay；[AgentTranscriptProjections.ts](../../../../src/session/projection/AgentTranscriptProjections.ts):150-189按completedTurnIds过滤durable assistant/tool消息，accepted_input保留。因此可查询的成功receipt、冷Context配对、新真实HTTP消费、旧operation结算不能互相替代。这里只证明关闭旧Session后的原路径宿主公开resume及新execute；没有宿主崩溃、Module resume/ack、原Context apply恢复、原unknown权威仲裁或新Gateway run登记。

父children七个均exit0；原stdio16542/17113、恢复stdio17057/17307均exit0。独立核验确认16个相关PID不存在，父临时根和两个恢复临时根均已删除；verifier自身亦已退出。原父exit1与独立verifier通过分别保留。共享核验函数还对上一批原产物重新只读断言通过，无新业务调用、无覆盖既有结果文件。

仅更新B目录审计脚本/证据；未改生产、测试或公共协议。13模块partial、X03 partial、X08 blocked、五P1/一P2 open和goal active保持，未获得相邻owner共同签认或完整四场景/UNI验收。

## 成功工具投影保存后确认未知与原收据冷查（2026-10-19）

前一批故障发生在domain tool_result保存返回点，后续生成错误模型投影。本批将切点移到tool_result_message自身保存返回点，避免把不同提交层混同。[runner](verify-recorder-real-stdio.mjs)增加--projection-save-unknown，要求--gateway --recover-receipts且单结果、无terminal controls；保留原生recordDurableMessage，await完成后读取原entry/runtimeCommit，再抛出使用原receiptId/operationId/entry身份的CommitResultUnknownError。未修改生产代码，没有真正物理盘故障、网络断开或Context apply故障。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-projection-save-unknown.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --recover-receipts --projection-save-unknown
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-projection-unknown-artifact.mjs
```

[业务JSON](artifacts/recorder-projection-save-unknown.json)，host10960/SSH10985，正常stdio11008/独立reader11021，故障stdio11022/reader11128；原runner exit0/passed，六PID均exit0后不存在，临时root已删除。真实Qwen3.5-27B/native Router/default source stdio/default scheduler/Bash/native storage/Gateway装配与上批相同，permission采用精确命令allow审计包装；正常与故障各执行Bash1/effects一行/domain success1，未重试工具。

| 同次两态 | 正常 | projection-after-write-unknown |
| --- | --- | --- |
| 持久条数/domain/projection sequence | 71 / success55 / success57 | 50 / success45 / success47 |
| toolCallId | chatcmpl-tool-88b4e7a876111920 | chatcmpl-tool-b6720d4c4a6857d4 |
| projection operationId | ca27c8db-9aff-44ab-b9a7-b45f18c624d0 | 7bbeb8e6-7fe1-4b19-92c0-757770372757 |
| projection receiptId | 1c46ffd5-aecb-4da4-9ebe-9d528f17a848 | 825f4b0d-b0e8-4904-b5da-5b3beb213d40 |
| 实际模型HTTP/完整provider日志/prepare | 2 / 2 / 2 | 1 / 1 / 1 |
| 原operation / turn_result | completed / success一条 | result_unknown / 零条 |
| Gateway / 持久事件 / SDK result | completed / 15 / E-05 run_not_found | interrupted / 8 / failed、error.code=result_unknown |

故障切点的原entryId=b4fd3bca-2c51-4333-8961-493b25de7ae8，runtimeCommit.input完整等于原成功投影message；rawAtFault最后一条正是该entry，最终50条保留完整原字节前缀。domain success45→step completed46→projection success47→operation unknown48顺序成立；没有第二个工具结果或错误补偿。原execute_batch响应ok=true/results=[原success]；随后turn persist_message携带上述commitOperationId，响应ok=false/code AGENT_LOOP_RESULT_UNKNOWN，原sidecar同run/operation/request的final outcome=result_unknown、code相同、sequence37、payload={}，Host ledger terminal保留同身份/lastAppliedSequence37。原host事件无tool_results_projected、无turn_completed；没有第二prepare或模型HTTP，不能声称成功投影已进入原运行Context或provider消费。

原Session/writer/stdio关闭后，独立reader在原路径正式storage.restore/SessionRuntime/replay，ContextStore及completed pairing通过；原domain与成功投影完整保留。commitTranscript按原operation/input查回entries receipt，同writer重复和另新writer结果完整相等，saveCalls0；同writer和新writer冲突均拒绝，JSONL/effects/Registry原文不变。这里查回的是本次真正成功投影的receipt，而上批确认未知case查回的是错误投影receipt。两个查询都没有触发原Loop恢复或原operation仲裁；本批冷查前后旧ledger仍unknown，无turn_result。

Gateway live先保存工具ok=true事件，再保存agent_status/result_unknown及error/result_unknown，无turn_completed；Registry interrupted/revision9/lastSeq8，SDK get/observe同源、runs.result返回failed/result_unknown。这是SDK对interrupted的明确未知结果，不等于业务明确失败，也不关闭正常completed分支E-05。精确旧请求重放8事件、同宿主和独立reader查询完整相等；cold Session创建0，HTTP/wire/tools计数不增、JSONL/effects不变。

调用归属：[TurnRunner](../../../../src/agent/turn/TurnRunner.ts):481-483将commitMessage交commitTranscript及原recordDurableMessage；[dispatchTurn](../../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts):303-308原样传commitOperationId/receipt；[hostTurnCallbacks](../../../../src/agent/modules/turn/hostTurnCallbacks.ts):33-49/88-94把失败响应携code抛回Loop；[applyToolResultMessages](../../../../src/agent/loop/tools/applyToolResultMessages.ts):44-57须persist返回后才append/yield，异常在此切断；[AgentLoop](../../../../src/agent/loop/AgentLoop.ts):154-159保持unknown并由CommitLedger.persistenceFailed抑制close-pairs盲补偿。这里只登记调用边read/partial；未直接读取原child WeakMap或Context snapshot，不能根据缺少投影事件推定所有内部字段。

[独立verifier](verify-recorder-projection-unknown-artifact.mjs)/[核验JSON](artifacts/recorder-projection-save-unknown-verification.json)，PID14211/exit0，重建domain/Context/ledger，对照call/result/projection/原receipt、全部Module帧schema、故障前缀与最终unknown、真实HTTP请求/日志/SSE工具参数、正常第二HTTP成功结果消费、Gateway live/重放/SDK/冷查询及PID/root清理。首轮独立verifier12954/exit1仅把unknown final payload误断言undefined，实际为{}；修正为精确空对象后只复验原产物，没有重跑业务或覆盖历史JSON。

本批补M16→M04→M05、UNI-03/05/06/07/08及四场景“能力失败/正常关闭后跨进程查询”的局部边。结果展示成功、durable projection配对通过与原执行result_unknown可以同时成立；零save查回证明原提交身份，不自动恢复原执行、实际模型消费或旧owner终态。沿A-RECORDER-001/B-X08共同条件，不新增同类问题，不代相邻签认、Module resume/ack、host crash或全资源树drain。模块partial、X08 blocked、X03现状、五P1/一P2 open及goal active保持。

本轮收尾检查：runner与新verifier语法通过；包含未跟踪文件的B目录21份Markdown、966个本地链接/锚点、144个围栏及尾部空白检查通过，复用表30处源码引用行号未超文件范围。13行模块仍read/partial、X03 read/partial、X08 read/blocked，六条原问题仍五P1/一P2 open。业务session8022已exit0；没有待轮询会话，未提交/推送/部署，完整目标继续active。

## 工具投影 receipt 原路径冷恢复与冲突控制（2026-10-19）

同日另按module-entity-contract:145-149补[逐机制复用表](mechanism-reuse.md)。实际读取表内production创建/注入和本地字段写点，分开运行领域权威、候选投影、幂等缓存与传输缓冲；工具scope、timeline与observation只登记B调用边。此项为合同登记增量，没有新增真实业务批、单独行为通过结论或相邻签认。

既有真实工具链证明domain success、模型投影和operation终态可能不同，但未直接证明原路径独立writer能零保存查回工具投影receipt。本批[原runner](verify-recorder-real-stdio.mjs)增加--recover-receipts，限定single-result --gateway且不混用terminal controls。仍使用真实Qwen3.5-27B/native Router/default source stdio/default scheduler/Bash/native storage；正常与保存后确认未知两态各执行原精确追加命令一次，未修复生产实现。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-receipt-recovery.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --recover-receipts
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-real-artifact.mjs \
  --gateway --recover-receipts
```

[原始JSON](artifacts/recorder-receipt-recovery.json)：host33065/SSH33114，正常stdio33115/reader33241，确认未知stdio33257/reader33393，全部exit0。正常61条，call=chatcmpl-tool-a3120c8efe80c5ba，domain success sequence45、projection success47；确认未知71条，call=chatcmpl-tool-a5d09a861b4df576，domain success55、projection error56。两态各真实HTTP2002/完整provider日志2、permission1/Bash1/effect一行，第二HTTP分别消费success与tool_execution_failed。Host/ledger均completed/success，正式SessionRuntime/replay/Context/completed pairing通过；prompt明确允许工具报错后结束，不能以最终成功推断成功结果已交付。

原Session/writer/stdio关闭后，独立reader使用原storageConfig/transcriptPath正式storage.restore，先完成domain/Context/ledger核对，再找到原tool_result_message.runtimeCommit。以原projection operationId及保存的input调用commitTranscript，save回调只计数后抛错；同writer重复相同调用，再以新增auditConflict字段的输入验证冲突。另一个正式restore的native writer先测冲突；再创建第三个writer以正确input查询，避免把前一个writer缓存的拒绝Promise当冷查成功。三个正确结果完整相等，保存回调总调用0；同writer和新writer冲突均被payload conflict拒绝，原JSONL/effects/Registry原文保持。

| 两态 | 原projection operationId | 原receiptId | 恢复receipt entry |
| --- | --- | --- | --- |
| normal | 20d62a4a-2fd3-455f-82eb-d41b9c29a6fb | 904c033d-a2a8-4f33-9c43-2e5c8fd97ca2 | entryId=11989506-63cc-4e71-84e5-8ddb90200525，sequence47，tool_result_message |
| after-write-unknown | 6e6af47e-8421-450c-bf7c-478f7cde3414 | c3d5ed22-ba7c-47d2-86ca-309b0c29315d | entryId=13316912-6b3e-4cb5-8466-7f6bc466ea4a，sequence56，tool_result_message |

所有恢复receipt owner=transcript、confirmation=entries；原entryId/sequence/recordKind均保持，没有生成新projection。源码[CommitReceipt.ts](../../../../src/agent/runtime/context/CommitReceipt.ts):54-95先查per-writer operation缓存，再以queryCommitEntries重建原receipt，payload不等拒绝；[JsonlTranscriptWriter.ts](../../../../src/session/transcript/JsonlTranscriptWriter.ts):93-120提供原entry查询。该缓存也保留拒绝Promise，故冲突writer与另正确writer明确分列。[loopContext.ts](../../../../src/agent/runtime/context/loopContext.ts):13-187的unconfirmedCommits与failedProjections是其他状态；本批只调用commitTranscript，未调用recoverCommittedProjection、未修改Context、未清除旧Loop标记或重试工具。

同reader随后原FileRunRegistry/Gateway/WS/source SDK完整get/reattach/events及精确旧请求重放，15事件与live完整相等，cold Session创建0，raw/effects不变；SDK get/observe通过而result仍E-05 run_not_found。[独立verifier](verify-recorder-real-artifact.mjs)/[核验JSON](artifacts/recorder-receipt-recovery-verification.json)，PID34605/exit0，重新恢复原domain/Context/ledger、核对原receipt三次完整相等及冲突/save/不变断言、真实HTTP/日志/SSE、Gateway冷读和清理。runner语法和verifier语法检查通过；host/SSH/stdio/readers共六PID均不存在，临时root已删除，无待完成业务会话。一次只读摘要命令括号语法错误后已修正，未启动新业务批或改写证据。

这补X08及UNI-03/05/06/07/08跨重启的投影receipt查回局部边。确认未知态查回的是已保存错误投影的receipt，不能将其描述为原domain工具success的确认收据；原success→模型error差异、Loop未确认状态和原owner仲裁仍须各自验证。正常关闭后冷查询不是host crash、网络恢复、Module resume/ack或全资源树drain；跨owner同链证据也不代替相邻签认。模块partial、X08 blocked、X03现状、五P1/一P2 open与goal active保持。

## 新默认 stdio 进程查询原业务身份与宿主持久冷读（2026-10-19）

上批只在同一存活sidecar控制查询。本批[原runner](verify-recorder-real-stdio.mjs)增加--restart-controls，要求同时启用--terminal-controls，仍覆盖真实Qwen/Bash正常与保存后确认未知两态。原业务执行和同server终帧前status/resume/ack/status按下节v2语义完成，原final原样交Host、Gateway业务及旧请求重放结束；原Session/writer/provider registry关闭、stdio exit0且PID不存在后，才启动全新默认源码CLI。新CLI仅接受握手及旧身份控制，不加载原storage、不导入索引、不发送execute。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-restarted-controls.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --terminal-controls --restart-controls
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-real-artifact.mjs \
  --gateway --terminal-controls --restart-controls
```

[完整JSON](artifacts/recorder-restarted-controls.json)：host28564/SSH28587，正常原stdio28593→新CLI28659→独立reader28679，确认未知原stdio28680→新CLI28690→独立reader28691，全部exit0。两态原业务各HTTP2002/完整provider日志2/真实Bash1，effects各一行；正常71条/domain success55/projection success57/receipt=094bef2c-a7df-485c-a2f7-c5092a35f327，确认未知69条/domain success53/projection error54/receipt=995b4ee6-078d-4934-aa21-c6aef46b2576。原call分别chatcmpl-tool-9226837eccdf9a9e、chatcmpl-tool-91e40a6fc1f22a5b；确认未知第二HTTP仍消费tool_execution_failed，两个原server status都completed，Host/ledger均completed/success，配对通过。

每个新CLI顺序接收hello、capabilities、status(原requestId)、resume(原streamId/previousBinding/已应用final.sequence)、ack(同stream/cursor)、status(原requestId)。新hello/capabilities均ok，新moduleInstanceId与connectionGeneration分别不同于原binding；原final已交Host并持久结束，故本批重开查询使用final.sequence，而非暂存阶段的sequence-1。两次status均ok=false/code UNKNOWN_REQUEST、无payload；resume=RESUME_UNSUPPORTED，ack=ACK_UNSUPPORTED，均无final。默认公告execute.resumeSupport=none，未改为显式TCP的streaming resume配置；禁用判定先于stream/binding校验，不声称本批验证了旧binding冲突或replay cursor校验。

新CLI控制前后原JSONL原文完整等于原业务导出、effects相等、Registry原文相等，HTTP/tools计数均保持2/1；六个请求中execute0，未重试原工具或原任务。随后独立reader按原native storage正式SessionRuntime.restore/replay/Context/operation ledger恢复71/69条，仍completed/success。原FileRunRegistry/Gateway/WS/source SDK get/reattach/events和精确旧请求15事件重放与live完整相等，冷Session创建0、JSONL/effects无变；SDK get/observe通过而result仍E-05 run_not_found。新server UNKNOWN_REQUEST不能改写这些宿主持久事实，也不意味着原历史丢失。

源码归属：[AgentLoopSidecarServer](../../../../src/agent/modules/transport/agentLoopSidecarServer.ts):82-105为实例内ModuleOperationHost/requestOperations/replayStore生成新身份；[status](../../../../src/agent/modules/transport/agentLoopSidecarServer.ts):556-569仅查询该实例requestOperations/operations，没有读取宿主transcript/Registry；[resume/ack](../../../../src/agent/modules/transport/agentLoopSidecarServer.ts):571-626先按默认能力拒绝。宿主storage恢复和Gateway持久查询由原reader/原Registry完成；这两类查询的owner和输入不同，不要求返回同一形态，也不新增协议缺陷ID。

[独立verifier](verify-recorder-real-artifact.mjs)/[核验JSON](artifacts/recorder-restarted-controls-verification.json)，PID28782/exit0，重新验证全部控制request/response格式、旧新PID/绑定不同、旧request/stream/cursor身份、六请求无execute、UNKNOWN_REQUEST与unsupported响应、原raw/effects/Registry和计数不变；同时重建原domain/Context/ledger、两真实HTTP/日志/SSE、原单结果receipt、Gateway live/冷重放/SDK E-05和清理。host/SSH/四个CLI/两个reader全部不存在，临时root已删除；没有失败业务批或待完成exec会话。

本批补四场景“跨重启”中的默认CLI旧身份控制边，以及UNI-05/06/07进程内索引与宿主持久查询归属。未执行旧server自动恢复、显式resume支持、断连恢复、host crash、实现状态迁移、原确认未知仲裁或全资源树drain，也不代替相邻共同签认。沿既有A-RECORDER-001/B-X08等共同条件，不新增问题或更改邻组台账；模块partial、X08 blocked、X03现状、五P1/一P2 open与goal active保持。

## 默认 stdio 真实终帧前的 status/resume/ack 控制请求（2026-10-19）

既有默认CLI公告resume/ack禁用、factory故障后status failed已取证，但真实模型/工具完成后的同server控制请求未覆盖。本批[原runner](verify-recorder-real-stdio.mjs)增加--terminal-controls，保留真实native Router/Qwen3.5-27B/default source stdio/default scheduler/Bash/native storage/Gateway装配。正常与after-write-unknown各执行单精确追加命令；后者仍在原生domain success保存后注入确认未知，沿原A-RECORDER-001条件。不是物理盘故障或网络断连。

诊断wrapper读到原sidecar final时先旁录并暂存，尚未yield给Host；原连接保持存活，依次发送status(原requestId)、resume(原streamId/binding/lastAppliedSequence=final.sequence-1)、ack(同stream/cursor)、status。每个响应完整捕获并从诊断路径消费，之后才原样yield原final；未修改server capabilities、runtime factory实现、协议或原结果。控制请求5秒未响应时只杀本探针child，实际两轮均未触发。前置已yield事件从sequence0连续至final.sequence-1；请求游标表示已交付的前置事件，不将暂存final声称已应用。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-terminal-controls-v2.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --terminal-controls
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-real-artifact.mjs --gateway --terminal-controls
```

[补跑完整JSON](artifacts/recorder-terminal-controls-v2.json)：host26303/SSH26317，两态stdio26324/26431、独立reader26418/26499，全部exit0。两态各真实HTTP2002/provider完整日志2/实际Bash1、effects恰B_RECORDER_ONCE一行、domain success1；正常投影success、确认未知投影tool_execution_failed且第二真实HTTP消费该错误，原provider最后均B_RECORDER_DONE。两态最终各71条/单projection receipt，Host/operation terminal均completed/success，配对验证通过；不能据此证明确认未知语义正确。

默认capabilities.execute.resumeSupport=none，resume.enabled=false、ack.enabled=false。两态实际四个响应依次为status ok/state completed/outcome completed、resume ok=false/code RESUME_UNSUPPORTED、ack ok=false/code ACK_UNSUPPORTED、status ok/state completed/outcome completed。两个status payload含同原run/operation/requestIds、cancelRequested=false、updatedAt逐字段相等；resume/ack响应不带final/result/messages，不是AgentLoop终态或查询历史的替代。两态原final均completed，控制前后raw JSONL和effects原文相同；放行原final后仅追加原Host收尾4条。真实控制请求未重execute、重试工具或新增模型请求。

正常call=chatcmpl-tool-8821489865bd1a5a，domain55/projection57/receipt=bfc7b3c5-d30f-4d56-9baf-c1bed5689efc；确认未知call=chatcmpl-tool-afb97d57e179ddfa，domain55/projection56/receipt=74562ea1-6335-4317-acce-46016027a0b7。两态live Gateway工具ok分别true/false，但run均completed/finishReason completed，各15事件live/精确重放/独立cold相等；SDK get/observe正常，result仍E-05 run_not_found，冷查询Session创建0。server completed只证明该operation终态，不能推导真实success已准确交付模型，也不能以status查询代替domain/receipt核定。

[独立verifier](verify-recorder-real-artifact.mjs)/[核验产物](artifacts/recorder-terminal-controls-v2-verification.json)，PID26649/exit0：对每个控制请求和响应重新执行validateModuleMessage，核对实际capabilities、原binding/stream/cursor/连续事件、final→四组request/response顺序、两status完全相同、raw/effects不变；另正式SessionRuntime/replay/Context/operation ledger重建、原工具/单receipt/原HTTP2与日志、SSE B_RECORDER_DONE、Gateway/SDK冷读及PID/root清理均通过。host/SSH/stdio/readers已不存在，临时root已删除。

[首轮JSON](artifacts/recorder-terminal-controls.json)与[首轮verifier产物](artifacts/recorder-terminal-controls-verification.json)保留：host25490、stdio25573/25648、reader25647/25689及SSH25505均exit0；两态控制同样明确unsupported/前后status completed，原业务71/56条且effects各一行。但首轮请求lastAppliedSequence错误地取暂存final.sequence，而非此前已yield序号；首verifier26107只验证该不准确游标与原final相同，不能作为Host已应用final的证明。修正runner/verifier后实际补跑为上面的v2；首轮不是产品失败或恢复支持证据，不追溯扩充首verifier覆盖。

源码双方为[server.status](../../../../src/agent/modules/transport/agentLoopSidecarServer.ts):556-569按requestId查operation快照，[resume/ack](../../../../src/agent/modules/transport/agentLoopSidecarServer.ts):571-626先检查supportsStreamResume，[默认能力](../../../../src/agent/modules/transport/agentLoopSidecarServer.ts):690-694,814-823要求execute streaming resume且resume/ack均启用。实际拒绝符合默认公告，不新增缺陷。宿主[client](../../../../src/agent/modules/transport/agentLoopSidecarClient.ts):869-882,981-991仅在协商支持时自动resume/ack；本批是审计主动控制请求，不能声称默认client自动reconnect或仲裁。

本批新增Module协议公告与实际拒绝、UNI-05原请求身份和UNI-06 server/domain/Context/模型/Gateway查询差异的同次证据；真实业务正常对照和保存确认未知故障分列。没有执行中断连、恢复支持、跨重启查询旧server、全树drain或相邻共同签认，不关闭四场景/UNI整体或旧unknown门禁。仅B脚本/产物/六份文档修改，模块partial、X08 blocked、X03现状、五P1/一P2 open与goal active保持。

## X08 sidecar 死亡后的原路径恢复与旧 Gateway 独立冷读（2026-10-19）

上批公开resume使用导出JSONL新路径，未证明原effects/Registry保留时的恢复。本批扩展[原真实runner](verify-recorder-real-stdio.mjs)的--resume-same-path分支，在本轮原生两call执行、第二success保存后SIGKILL默认stdio的同次业务中，先关闭原Session/writer/registry/stdio，再启动[公开resume runner](verify-sidecar-kill-public-resume.mjs)的--same-path --real-provider --followup。新进程直接使用原storageConfig/transcriptPath，只读校对source raw，未复制、导入、重排或手工追加JSONL；原effects.log、registry.json在原路径保留。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-sidecar-kill-same-path.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --double-result --before-second-save --kill-sidecar-after-results --resume-same-path
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-sidecar-kill-public-resume-artifact.mjs --same-path
```

[完整产物](artifacts/recorder-sidecar-kill-same-path.json)：host14982/exit0、原SSH15037/exit0、原stdio15044按预期SIGKILL、首次reader15071/exit0；恢复进程15072/exit0、恢复SSH15081/exit0、stdio15083/15084均exit0、恢复reader15093/exit0，后置独立旧Gateway reader15142/exit0。真实原Qwen HTTP2001/原生Bash2，effects严格两行B_RECORDER_1/2；原81条第二success保存切点与child退出后原文相等，最终86条，无tool_result_message。原request=request-e2631d3c-7eda-4b69-8e09-89ae7510b181，turn error receipt=4acdded2-b351-429d-9fef-91c9b279125a；ledger result_unknown/TRANSPORT_INTERRUPTED/lastAppliedSequence67，Gateway completed/model_error/revision10/9事件，正式Context配对拒绝。首reader捕获并记录真实配对错误，未改变校验。

独立原路径resume读取原86条、diagnostics=[]、snapshot两unpaired call。精确旧turn提交仍duplicate_turn_start/零wire/prepare/工具，metadata新增87；首次新turn b-kill-resume-new的native prepare成功，但requestRouted配对拒绝，stream/HTTP/工具0。终结扫描旧pending，在当前新turn的seq93保存两个旧ID的tool_execution_failed错误，单receipt=300e8774-021b-4055-be8d-324190dc55f0；首次新run run-167a3d91-2dcc-4807-a0ca-d54e7f2899dc终态failed，历史97条Context配对通过。错误message仍Model error interrupted tool execution.，原domain两success逐字段保持。

随后新turn b-kill-resume-followup/run-c978ff7c-53fb-4de5-9960-e021594d1e55使用另一默认stdio instance，真实HTTP2001/完成日志1/SSE B_KILL_RESUME_OK/stop，累计prepare2/stream1/tools0/wire91。最终118条，旧86条原文前缀与旧ledger完整保持、首新failed、后续completed。原native prepared含完整两个旧call错误补偿；原生buildOpenAIRequest序列化结果与实际HTTP逐字段相等，旧tool正文仍各为[result truncated]，未交付原success或完整补偿错误。沿下节同一邻接转换原因，本批原路径未修复该语义差异。

原effectsBefore=effectsAfter均为两行，原Registry文本在直接Session恢复前后完全相等。父进程在恢复后重开旧Gateway/WS/source SDK，get/reattach/events/result及精确旧请求重放完整等于原查询；接着独立reader15142再次storage.restore/SessionRuntime.restore/replay/Context验证118条，重开原FileRunRegistry/Gateway/WS/source SDK，旧get仍completed/model_error、SDK get/observe成功而result仍E-05 run_not_found，原9事件精确重放。两次查询均Session创建0、无重执行/新增HTTP/JSONL/effect；后置reader的原provider日志仍仅原run:model:1且requestBody等于原HTTP。新provider日志由恢复reader单独导出，不与原日志混算。

[独立verifier](verify-sidecar-kill-public-resume-artifact.mjs)/[核验产物](artifacts/recorder-sidecar-kill-same-path-verification.json)，PID15379/exit0：正式重建两份118条domain/Context/ledger，确认原路径相等、原86条/两success/旧unknown完整保留、旧重复拒绝/新补偿单receipt/新failed/再新completed、完整canonical错误与HTTP占位差异、SSE及日志身份，独立旧Gateway前后查询/重放相等和零创建。原host/stdio/SSH/readers、恢复host/stdio/SSH/reader均已不存在，两个临时root均ENOENT。首次产物摘要只读Node命令曾因多余右括号SyntaxError退出，修正摘要读取后成功；没有重跑业务或放宽验证断言。

本批补齐该sidecar死亡切点的原路径恢复与恢复后旧Gateway独立冷读，仍是隔离探针控制第二保存回调时序/child SIGKILL。没有host crash、物理盘故障、默认Module resume/ack、旧owner未知仲裁、新run Gateway登记、真实工具重试、全资源树释放或相邻共同签认。四场景中运行断连/新binding恢复得到新增局部证据，启动、主动卸载、实现替换及全部UNI/X边不因此通过。沿既有B-X08-001/B-M16-001及A/C/D/E共同条件，模块partial、X08 blocked、X03现状、五P1/一P2 open与goal active保持。

## X08 sidecar 死亡历史公开 resume 补偿与真实 HTTP（2026-10-19）

承接下节宿主存活、stdio SIGKILL 后的[原86条JSONL](artifacts/recorder-result-sidecar-kill-v2.json)，本批[runner](verify-sidecar-kill-public-resume.mjs)将原始raw逐字导入新的临时native ProjectSessionStorage，实际调用公开resumeAgentSession/default source stdio；旧turn按原run/operation精确提交，再提交不同turn。新路径未复制原effects.log或Registry，Bash execute用计数后抛错guard，真实模式由native Router经SSH连接jinan40 Qwen3.5-27B、tool_choice none/max_tokens64/enable_thinking false。原始两条真实success及effects证据来自上批；本批只证明恢复消费与新turn，不声称原路径或旧owner仲裁。

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/B/verify-sidecar-kill-public-resume.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/B/verify-sidecar-kill-public-resume.mjs --real-provider
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/B/verify-sidecar-kill-public-resume.mjs --real-provider --followup
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/B/verify-sidecar-kill-public-resume-artifact.mjs
```

三次产物均exclusive写入；已有文件时命令拒绝覆盖。三态resume均返回、diagnostics=[]，snapshot仍是旧user+assistant两call，独立配对验证报unpaired；公开入口接受历史与完整Context配对通过分列。旧turn b-recorder-gateway-normal均duplicate_turn_start，wire/prepare/stream/tools各0，仅metadata增加seq87，原86条前缀保持。

| 模式与产物 | 首次新turn b-kill-resume-new | 最终原生状态与实际消费 |
| --- | --- | --- |
| [guard](artifacts/sidecar-kill-public-resume.json)，host72865/stdio72879/reader72880 | prepare1在审计guard拒绝，stream0/tools0/HTTP0，22帧；child failed final只有HOST_MODULE_FAILED error，缺AgentLoop result | 96条，host新ledger result_unknown/turn error，旧unknown不变，仍无tool_result_message且正式配对拒绝 |
| [native首新turn](artifacts/sidecar-kill-public-resume-real.json)，host74245/SSH74259/stdio74268/reader74270 | native prepare1成功后，pilotdeck.auto-compact在requestRouted因unpaired拒绝，stream0/tools0/HTTP0/log0，28帧；child failed final有合法error result/messages | 97条，seq93在新turn保存单tool_result_message/receipt=46da1c03-eafc-468c-b96a-9203ae0d8813，两个旧call均普通错误；新terminal failed95/turn error96，Context配对通过，旧unknown不变 |
| [native后续新turn](artifacts/sidecar-kill-public-resume-followup.json)，host74740/SSH74755/stdio74757+74760/reader75177 | 首次新turn同样28帧/failed，并在seq93补偿，receipt=08cf2fe6-3131-4dfb-8989-7094acb85fee；随后b-kill-resume-followup新binding实际执行，累计prepare2/stream1/tools0/91帧 | 118条，真实HTTP200/完整provider日志1/SSE B_KILL_RESUME_OK/stop；后续新terminal completed115/turn success117。旧unknown、首新failed、后续completed分别保持 |

两个补偿ID均为原chatcmpl-tool-a5c5d3442b475729、chatcmpl-tool-81ee8a76cfc91c1d；raw.type=error、code=tool_execution_failed、message=Model error interrupted tool execution.、failureClass=environment_issue。原tool_call2/tool_result success2完整逐字段未变，新路径工具执行0；错误补偿没有重建旧success的模型正文或结算旧operation。原recovery的binding/request/lastAppliedSequence67/TRANSPORT_INTERRUPTED完整相等。

后续真实调用run-3a4d3135-8a81-4332-b8d5-aae846816d8c:model:1的originalRequest与prepared.request均含完整两条错误补偿；顺序是旧user、旧assistant双call、首次新user、补偿user双tool_result、后续新user。真实HTTP却为旧user、旧assistant双call、两个role:tool占位、首次新user、后续新user；两条tool content严格为[result truncated]，保留原ID/参数，未包含完整错误正文或原success正文。请求仍公告Bash schema但tool_choice none，日志requestBody与HTTP逐字段相等、run/turn/逻辑调用身份相符，responseComplete=true/httpStatus200/outcome success。不能从canonical错误正文或后续success推断provider已消费原事实。

归因按实际源码：[resumeAgentSession](../../../../src/session/resume/resumeAgentSession.ts):62-118执行storage.restore/replay/create，没有在入口执行completed pairing；[compactionPolicy](../../../../src/agent/loop/plugins/builtin/compactionPolicy.ts):74,162-168的requestRouted返回prepared request，由[LoopPluginRuntime](../../../../src/agent/loop/plugins/LoopPluginRuntime.ts):300-302,374-376检查request.messages后拒绝。正常error终结的[TurnFinalizer](../../../../src/agent/loop/TurnFinalizer.ts):65-75扫描整个历史pending，调用[commitInterruptedToolResults](../../../../src/agent/loop/tools/toolBatchStages.ts):119-127以当前新turn持久闭合旧call；该普通错误文案不表示原工具本次重执行失败。

HTTP正文归因进一步独立执行[buildOpenAIRequest](../../../../src/model/providers/openai/request.ts):66-76及405-444，输出序列化messages与实际HTTP完全相等：repairOpenAIToolPairing只收紧邻assistant的tool消息，首次新user隔开补偿，故先注入两个占位，之后孤立tool被丢弃。独立执行[MessageProjector](../../../../src/context/projection/MessageProjector.ts):28-49则messages原样、warnings=[]；不能因同名占位文案归因到其placeholder分支。新Context配对通过不保证OpenAI邻接约束和原事实语义保留。

[独立verifier](verify-sidecar-kill-public-resume-artifact.mjs)/[核验JSON](artifacts/sidecar-kill-public-resume-verification.json)，PID13001/exit0：重新SessionRuntime.restore/replay/Context/ledger，核对三组最终96/97/118条、原raw前缀86、旧recovery完整相等、guard拒绝/新failed/后续completed、两个旧ID补偿的单receipt、prepared与实际HTTP差异、原生转换、SSE/日志和PID/目录清理。首verifier12904/exit1为原生assistant content:undefined与HTTP JSON省略字段的对象比较差异，[失败记录](artifacts/sidecar-kill-public-resume-verification-first-failure.json)保留；改用原生messages的JSON序列化后精确比较通过，未重跑三组业务。当前shell预置NODE_OPTIONS引用缺失proxy-preload的首只读Node命令也曾启动失败，后续命令显式env -u NODE_OPTIONS；这不是产品链路错误。

三组sidecar/reader/SSH均记录exit0，独立核验时包括host在内全部已不存在，三个临时目录ENOENT。清理是所测探针dispose/人工SSH关闭边界，不外推全资源树或远端计算终止。report.passed仅表示诊断runner完成；guard故障、native首次新turn失败和后续成功分列。

四场景中本批覆盖已有运行断连历史在新binding下的恢复与后续消费；原路径恢复、原unknown仲裁、默认Module resume/ack、主动卸载/实现替换完整drain及相邻共同签认仍未完成。UNI-03核对原success/新错误receipt，UNI-05核对旧新身份/旧unknown，UNI-06揭示raw/domain/Context/prepared/HTTP语义差异，UNI-08保留guard与真实HTTP分层；不升级UNI-01/02/04/07或整体验收。沿B-X08-001/B-M16-001及A/C/D既有共同条件，不新增问题ID或改邻组台账；模块partial、X08 blocked、X03现状、五P1/一P2 open与goal active保持。

收尾：两份public-resume脚本node --check、B路径git diff --check、包含未跟踪文件的20份Markdown/849处本地链接及anchor/134条fence检查通过；HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，git status短清单与本轮开始一致。此次只写B下verifier/失败记录/核验JSON及六份文档，无业务重跑或生产/测试/公共协议修改，无遗留exec会话；本轮属于新增独立证据和文档的progress，目标继续active。

## X08 双成功结果保存后 sidecar SIGKILL 与未配对恢复（2026-10-18）

此前host SIGKILL切点不能替代宿主仍活、sidecar实际死亡。本批[原业务runner](verify-recorder-real-stdio.mjs)新增`--kill-sidecar-after-results`：选择normal、不抛保存故障，真实Qwen/native Router/default source stdio/原生Bash/default scheduler/Gateway执行两精确echo追加命令。包装recordSessionEvent在第二原生tool_result保存返回后、包装回调返回前旁录原81条/effects/wire，SIGKILL本探针隔离stdio child并等待其exit，再放行保存回调。宿主继续正常协调/保存错误终态。仅控制该切点，不是物理盘故障、host死亡或默认无包装时序验收。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-result-sidecar-kill-v2.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --double-result --before-second-save --kill-sidecar-after-results
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-sidecar-kill-artifact.mjs
```

[首批完整失败JSON](artifacts/recorder-result-sidecar-kill.json)：host45789/exit1、stdio45813/SIGKILL，SSH45804/exit0；真实工具副作用两行、domain success80/81已存，最终86条。host/Gateway业务与live精确重放完成后，独立reader45821在Context配对校验抛Context contains unpaired tool calls、exit1，尚未执行冷Gateway查询；父进程因reader非零退出而失败，原记录保留。该异常是产品投影校验拒绝，不是本批verifier解析错误，不能删断言把它改为通过。

[诊断补证JSON](artifacts/recorder-result-sidecar-kill-v2.json)：host46078/exit0、stdio46111/SIGKILL，SSH46096与reader46122/exit0。仅为该模式向reader传B_RECORDER_DIAGNOSE_PAIRING=1：仍执行原ContextStore和validateCompletedToolProjection，捕获原异常到projectionError后继续查询；SessionRuntime.restore接受、storage/replay diagnostics为空与Context pairing拒绝分别记录。report.passed是诊断流程完成，不是产品Context恢复通过。未改生产校验或伪造配对结果。

补证原真实HTTP200/完成provider日志1，首SSE两call为chatcmpl-tool-a5c5d3442b475729、chatcmpl-tool-81ee8a76cfc91c1d，参数严格echo B_RECORDER_1/2 >> effects.log，各permission/原生execute一次。effects恰两行、domain success seq80/81和savedResults逐字段相同。kill前81条与等待child SIGKILL后读取的81条原文相同；宿主后续新增step_completed(completed)82、operation terminal83、status84、turn_result(error)85/receipt=e6a7a8ae-2c59-4a97-af04-68ad7301af26、metadata86。第二结果保存回调最终返回，未有tool_result_message或任何错误补偿tool结果。

原capability execute_batch含两call，kill前无该batch response。child退出后wire旁录恰一次send尝试：ok=true及原两个success结果；旁录发生在connection.send调用前，实际stdin已不可写，不能记为成功传输或sidecar消费。原child无final。host保存单terminal result_unknown/TRANSPORT_INTERRUPTED、lastAppliedSequence67，错误正文Sidecar stdin is not writable；run/operation/request/binding与原started严格匹配，ledger正式恢复result_unknown。这里是真实子进程死亡，不把相同错误码与前批保存校验失败等同为同一原因。

正式replay因已有turn_result而保留原assistant两tool_call，不像host crash无turn_result时过滤该消息；但无tool_result_message，所以恢复messages仅user和assistant双call，validateCompletedToolProjection拒绝Context contains unpaired tool calls。两个domain success并不会自动生成模型投影。该批没有调用公开resume执行新模型请求，不外推为已观测的resume API错误；直接正式Context校验失败已是恢复门禁反证。

原Gateway live9事件：含两tool_call_started、无tool_call_finished、末尾error/turn_completed(model_error)。Registry completed/revision10/lastSeq9；same-run live精确重放9事件、before/after http1/wire227/execute2均不变、JSONL不变。补证独立reader捕获配对异常后实际重开原Gateway/WS/source SDK，get/reattach/events/SDK get/observe与live逐字段相同、SDK runs.result仍E-05 run_not_found；旧请求仅重放9事件，createSession0、JSONL/effects不变。Gateway可重放其错误终态，不证明旧工具结果已正确使用或ledger unknown结算。

[独立verifier](verify-recorder-sidecar-kill-artifact.mjs)46358/exit0与[验证JSON](artifacts/recorder-result-sidecar-kill-verification.json)分别复核两批raw前缀/SessionRuntime/正式replay/Context必拒绝、真实两effect/domain success、SIGKILL前后cut、仅发送尝试/无final、ledger unknown/turn error receipt、live9事件与零执行重放；补证另核对真实SSE双call/provider日志及完整cold消费者。首批reader非零失败保持，并非用补证覆盖。两批各4个去重已知PID及临时root均不存在；这里只核对直接已知进程，不称全资源树drain。

仅写B目录，沿B-X08-001/原A-D持久恢复与E查询共同条件，不新增问题ID或修改相邻台账。模块partial、X03原状态、X08 blocked、五P1/一P2 open、goal active保持。原owner事实仲裁、有效单结果恢复/高层resume、完整四场景/UNI/协议与相邻签认仍未完成。

## X08 原路径恢复后 SDK 提交新 run 与新旧 Gateway 冷读（2026-10-18）

前批新turn直接Session执行、未登记新Gateway run。本批[resume runner](verify-recorder-resume.mjs)新增`--gateway-start`，原storage公开resume后仍先精确重试旧turn/零执行，再经source SDK `runs.start`提交原任务为新run=b-recorder-resumed-new；真实WebSocket/SessionRouter/InProcessGateway/FileRunRegistry接原resumed.handle，默认source stdio/真实Qwen/native Router/原生Bash/default scheduler保持。[监督runner](verify-recorder-crash-recovery.mjs)在SDK执行完成后分别启动旧run与新run独立reader，实际查询和重放两者。此为生产组件显式装配，不冒充createLocalGateway全装配或部署验收。

```sh
env -u NODE_OPTIONS B_RECORDER_CRASH_ARTIFACT=recorder-crash-sdk-new-run-v2.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-crash-recovery.mjs \
  --consumed --resubmit --post-resume-query --gateway-start
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-crash-artifact.mjs \
  --consumed --resubmit --post-resume-query --gateway-start
```

[当前业务JSON](artifacts/recorder-crash-sdk-new-run-v2.json)：监督44589/exit0，原host44599/SIGKILL，stdio44630/探针SSH44621手动SIGTERM；第一次冷reader44642、resume44643/新stdio44649、resume reader44703、旧run冷reader44704、新run冷reader44716均exit0。原85条仍为两success/双结果单receipt=5d5d24f5-8497-4336-a73e-f90d62d83579，原实际HTTP2/完成日志2；第二provider真实消费两success并完整返回B_RECORDER_DONE后由审计缓冲挡住sidecar交付，再SIGKILL宿主。原旧call=chatcmpl-tool-a531cbe02bd6f018、chatcmpl-tool-be41da9daa211c33；原turn/operation无terminal、ledger incomplete。该受控缓冲切点及人工资源清理限制沿用前批。

原路径resume未复制日志，旧turn精确重试duplicate_turn_start，仅metadata+1/85→86，prepare/wire/HTTP/tools0。新任务经SDK提交，SessionRouter createSession恰1次且返回原恢复handle。新HTTP2/实际原生工具2、effects两行→四行；新首请求仅两个相同user，无旧tool事实，auto/parallel；新两call及success→新projection receipt=5f04f646-b52f-49b6-8cef-4f93bdd4ef2a→第二真实请求精确消费新success→完整B_RECORDER_DONE链由独立verifier逐字段核对。最终183条保持旧85条/所有旧tool/receipt，旧ledger incomplete、新run completed。

SDK run.events最后result/status completed，run.result返回completed/output B_RECORDER_DONE/finishReason completed。新Registry记录owner44643、state completed/revision19/lastSeq18，result为turn_completed；旧interrupted/revision14/12事件及其原事件字典完整保留。新run live get/reattach和SDK get/observe一致，完整18持久事件含两工具success/正文/turn_completed；同进程精确重放18事件，HTTP/tools均保持2/2、JSONL/effects不变。SDK独立`runs.result`则报PilotDeckError/run_not_found，即既有E-05 completed分支event-read scope问题；live run.result依赖活动流结果，不能据其成功声称独立结果查询通过。

独立旧reader44704在最终183条上重开Gateway，完整旧查询与第一次冷查询逐字段一致、interrupted/SDK result_unknown/12事件，无Session creation；旧ledger仍incomplete。独立新reader44716重开同一Registry，正式entries/replay和新两条provider日志等于resume reader；新get/reattach/events/SDK get/observe与live一致，runs.result同样run_not_found。精确原请求重放18事件、createSession0、JSONL/四行effects/Registry原文不变。新owner已退出也不改变completed为interrupted。原日志与新resume-logs分别读取，未把其中任一日志数当整流程HTTP总数。

首批[业务JSON](artifacts/recorder-crash-sdk-new-run.json)监督43962/host43972/resume44305，实际SDK业务成功/新记录completed，但探针跨API重放漏了SDK自动加入的canPrompt=false/canElicit=false，live及cold replay均单error/conflict；查询get/events仍完整。该批passed只表示监督断言完成，不代表精确重放通过。保留原JSON，补齐两个字段后才运行当前v2；verifier核对解析后的requestMaterial严格等于当前gatewayInput除runId的全部字段，并验证18事件精确重放。不同request material的conflict属于正确拒绝，不记新产品问题。

独立verifier44826/exit1误将Registry events字典作数组调用filter；[失败摘要](artifacts/recorder-crash-sdk-verifier-attempt-1.json)保留，明确不是raw stderr。按原字典逐key核对旧事件后，[verifier](verify-recorder-crash-artifact.mjs)44963/exit0及[通过JSON](artifacts/recorder-crash-sdk-new-run-verification.json)核验全部原链/新provider与tool事实/receipt/ledger、SDK live/new Registry、精确request material、live及独立新旧run查询/重放/日志/历史与副作用不变，未重跑v2业务。11个去重PID和3个临时root均不存在；首批另作已知PID/root离线清理检查。验证JSON中“interrupted branch does not exercise completed scope”仅描述旧run分支；本批新run已经实际触发completed分支并复现E-05。

此批补新Gateway run登记/公开SDK提交/独立新旧run消费者，不能关闭SDK完整结果读取、旧owner仲裁或X08阻塞。新operation显式再次执行，不是自动重试旧run，也未证明跨operation语义幂等。仅写B目录，模块partial、X03原状态、X08 blocked、五P1/一P2 open、goal active保持；完整四场景/UNI/Module resume/ACP/Linux/nsjail/部署与相邻签认仍未完成。

## X08 新 turn 真实重交完成后的独立 Gateway 再查询（2026-10-18）

前批只在新执行前查询旧Gateway，新执行后仅比较Registry文件；本批补新执行完成后的实际消费者。[监督runner](verify-recorder-crash-recovery.mjs)新增`--post-resume-query`，在原`--consumed --resubmit`链完成、恢复进程退出后，再启动独立[原生reader/Gateway runner](verify-recorder-real-stdio.mjs)。reader使用原storageConfig/transcriptPath和原Registry文件，正式restore/replay/ledger后重新装配Gateway/WebSocket/source SDK，执行旧run的get/reattach/events、SDK get/observe/result及精确原请求重放，createSession回调一旦被调用即拒绝。未复制JSONL或伪造旧终态。

```sh
env -u NODE_OPTIONS B_RECORDER_CRASH_ARTIFACT=recorder-crash-resubmit-final-query.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-crash-recovery.mjs \
  --consumed --resubmit --post-resume-query
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-crash-artifact.mjs \
  --consumed --resubmit --post-resume-query
```

[原始JSON](artifacts/recorder-crash-resubmit-final-query.json)：监督42313/exit0、原host42323/SIGKILL、原stdio42341/SSH42330；第一次冷reader42349、原路径resume42350/stdio42358、恢复正式reader42417、新执行后reader42423均exit0。原真实HTTP2/完成日志2、双domain success80/81、双结果projection83/receipt=b76f0b07-6271-4fe7-92df-56a9b13264eb、原85条无terminal。原call为chatcmpl-tool-97261791b4c477b8和chatcmpl-tool-92084216ef91cea7，第二provider完成B_RECORDER_DONE但由审计缓冲挡在sidecar交付前；此受控切点沿用前批限制。

第一次Gateway冷查询将旧running/revision13标为interrupted/revision14，lastSeq12及原事件不变、SDK result_unknown。原路径公开resume旧turn精确重试仍duplicate_turn_start/零prepare-wire-HTTP-tools，仅metadata加1。新turn重交原用户正文，run=run-17e5f6d2-4279-49ca-87de-02cb8d5f3945，首真实HTTP仅两个相同user/auto；首SSE两新call为chatcmpl-tool-b6050b7d9e428d1a、chatcmpl-tool-83de6c29a30bb307，精确echo原命令各真实执行一次，新success166/167、projection169/新receipt=f645ac1c-95dd-406a-81f8-2cb8428454c4。第二真实HTTP消费两新success、完成B_RECORDER_DONE，新host/ledger completed；最终183条、旧85条及旧incomplete保持，effects两行→四行。这是显式新operation再执行，不是自动旧run重试或跨operation幂等承诺。

随后reader42423实际读取最终183条，SessionRuntime/Context配对通过，entries/replay精确等于新run完成后的独立恢复产物；旧ledger仍incomplete，原provider日志2条与第一次冷reader完全相同。再次装配原Gateway后，旧run get/reattach均interrupted/revision14/lastSeq12、无result；SDK get/observe与事件一致，runs.result仍result_unknown。精确submit旧请求仅重放原12事件（含原两success），无error/turn_completed，Session creation0。整个cold对象含查询前后结果、完整重放事件和只读断言，与新执行前第一次cold对象逐字段相等。

第二次查询后的raw JSONL精确等于183条finalRaw，effects仍四行，Registry原文精确等于第一次冷查询后文本；因此没有新增工具执行、provider调用入口或旧终态补写。reader只读取原logs，不统计或合并新resume-logs；新两条provider日志由原路径resume reader/独立verifier另行关联，不能把原日志数2声称为全流程HTTP总数。此批仍未给直接Session新run登记Gateway，也没有查询新run的SDK result，不扩为新旧两run的全Gateway验收。

[独立verifier](verify-recorder-crash-artifact.mjs)42454/exit0及[通过JSON](artifacts/recorder-crash-resubmit-final-query-verification.json)复核完整原生恢复/两代四call真实SSE及副作用、原路径/新HTTP/receipt/ledger，并新增验证第三进程身份、最终entries/replay、旧日志/冷查询逐字段等值和最终JSONL/effects/Registry不变。10个去重PID与3个临时root均不存在；原stdio/SSH由监督手动SIGTERM，不能计产品自动drain。本批业务/verifier首跑通过、既有产物均保留。仅写B目录，未修改生产/测试/公共协议；模块partial、X03原状态、X08 blocked、五P1/一P2 open及goal active保持。旧owner仲裁、完整四场景/UNI/协议、Linux/nsjail/ACP/部署和相邻签认仍未完成。

## X08 宿主崩溃恢复后以新 turn 重交原任务的真实副作用（2026-10-18）

前批原路径恢复均强制tool_choice none，不能证明工具恢复后的执行行为。本批在[监督runner](verify-recorder-crash-recovery.mjs)和[公开resume runner](verify-recorder-resume.mjs)新增`--resubmit`：原业务仍为真实Qwen/default source stdio/原生Bash/default scheduler/storage/Gateway两工具成功、第二真实provider消费并完成B_RECORDER_DONE，审计包装缓冲第二流canonical events后挂起，监督SIGKILL隔离宿主。冷查询原Gateway后，独立进程在原storage路径公开恢复；先精确重试旧turn，再以新turn显式重交完全相同的原用户任务。仅新模式允许两条精确echo追加命令、工具执行上限2和模型调用上限2，未放宽命令guard或伪造provider结果。

```sh
env -u NODE_OPTIONS B_RECORDER_CRASH_ARTIFACT=recorder-crash-new-turn-resubmit.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-crash-recovery.mjs --consumed --resubmit
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-crash-artifact.mjs --consumed --resubmit
```

[原始JSON](artifacts/recorder-crash-new-turn-resubmit.json)监督40498/exit0、原host40508/SIGKILL、原stdio40558与SSH40513。原HTTP2/完成日志2，原call=chatcmpl-tool-98276e17608e6dda及chatcmpl-tool-987a5d982c3d6963，两条原生成功domain seq80/81、step completed82、projection83/receipt=3050554a-eb55-470d-b23c-c76983a5f302、第二step/request84/85。原85条无turn_result/operation terminal，effects两行各一次。原provider第二HTTP含两个成功tool正文且完整B_RECORDER_DONE，仅旁录未交sidecar；不是默认无缓冲时序验收。

冷reader40609正式恢复原85条，conversation仍跳过旧assistant及projection，两条incomplete warning、snapshot仅原user；原Registry running/revision13→interrupted/revision14、完整12事件含两个工具success保持，SDK result_unknown。精确submit旧Gateway请求只重放、Session creation0且原effects/JSONL不变。此后恢复进程40610使用同一storageConfig/transcriptPath、没有复制JSONL；精确旧turn重试duplicate_turn_start，仅metadata加1（85→86），prepare/wire/HTTP/tools增量均0。

新turn=b-recorder-resumed-new、新run=run-7cba4a6d-a446-40ab-96e9-0d0d3232822e、新binding/stdio40625。新首HTTP200的messages严格为原user+同正文的新user，无旧assistant/tool事实；tool_choice auto、parallel_tool_calls true。真实首SSE给两新call=chatcmpl-tool-8974116bce30220f、chatcmpl-tool-8fb97df9f38ca117，与两个旧ID互异，参数分别为echo B_RECORDER_1/2 >> effects.log；各permission/原生execute一次、结果success/exitCode0。新domain seq166/167、projection169、receipt=ec93b3de-e26c-41b9-8d1b-619e22b9e741，与旧receipt不同。新第二HTTP200角色严格user/user/assistant/tool/tool，精确消费两新call及success正文，none且无tools，完成provider日志及SSE正文B_RECORDER_DONE与host final/ledger相符。

effectsBefore为B_RECORDER_1/B_RECORDER_2两行，effectsAfter按相同顺序再追加两行，四行精确一致；不是仅模型重复宣称或补写domain。最终183条保留原85条完整前缀、所有旧tool条目/receipt和旧incomplete，只有新run terminal completed。正式SessionRuntime/Context配对通过、新两条provider日志身份/requestBody/完成响应可关联；原Registry在直接Session新turn前后按原文不变。未为新turn创建Gateway run，也没有在新执行后再次调用旧Gateway查询；不把文件相等扩大为新增Gateway端到端验收。

[独立verifier](verify-recorder-crash-artifact.mjs)41262/exit0及[验证JSON](artifacts/recorder-crash-new-turn-resubmit-verification.json)复核原始raw/正式restore/ledger、两代四call的真实SSE/参数/结果/receipt、新两HTTP与日志、effects2→4、旧历史/ledger保持、原冷Gateway及精确retry零执行。9个去重PID与3个临时root均不存在。原stdio/SSH在手工清理前存活、由监督SIGTERM后消失，仅为探针清理，不计产品drain。本批业务及verifier首跑通过，无覆盖此前失败记录。

本次回答的是“显式新turn重交相同任务会怎样”：会在新operation执行新工具并再次产生相同文件副作用，而旧operation仍未结算。不是产品自动恢复/旧run重试，也不能据此断言同一run去重失效；新turn被明确要求再次执行，未建立跨operation语义幂等契约。旧success未入恢复Context与新任务重执行同时存在，但本对照不能单独证明恢复过滤是再次执行的唯一原因。沿既有恢复/owner/X08共同条件登记，不新增B ID，不关闭或更改相邻台账。仅写B目录，模块partial、X03原状态、X08 blocked、五P1/一P2 open、goal active保持；原owner未知仲裁、完整四场景/UNI/协议与跨组签认仍未完成。

## X08 第二真实模型请求完成后宿主 SIGKILL 与恢复排除（2026-10-18）

前批在第二native.prepare前kill，本批补provider实际消费边界。[监督runner](verify-recorder-crash-recovery.mjs)新增`--consumed`，原[worker](verify-recorder-real-stdio.mjs)仍走真实Qwen3.5-27B/native Router/默认source stdio/原生Bash和scheduler/storage/Gateway。仅本模式使用精确命令`echo B_RECORDER_1 >> effects.log`及第二行对照，permission/execute guard不放宽。第二model stream包装先完整迭代真实native stream，将原canonical events旁录到secondProviderEvents，再发IPC挂起；监督只SIGKILL隔离宿主。此为审计缓冲交付切点，不是默认stream自然延迟、物理磁盘故障或真实网络中断，不构造模型响应或terminal。

```sh
env -u NODE_OPTIONS B_RECORDER_CRASH_ARTIFACT=recorder-consumed-host-crash-v4.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-crash-recovery.mjs --consumed
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-crash-artifact.mjs --consumed
```

[通过原始JSON](artifacts/recorder-consumed-host-crash-v4.json)：监督38244/exit0，worker38256实际SIGKILL；原stdio38269、SSH38261。首真实SSE产生chatcmpl-tool-a932b1ee432413cc及chatcmpl-tool-9d7ebcfd7eb5bb92，同batch两精确命令各permission/execute一次、effects恰为B_RECORDER_1/B_RECORDER_2两行。原历史85条：domain success seq80/81、step_completed(completed) seq82、双结果tool_result_message seq83、receipt=109d4edb-6181-4b4a-8f96-1e57311ac704，第二step_started/model_request seq84/85。无turn_result/operation terminal，第二step也无completed。

原实际HTTP200为2次，完成provider日志2条。model:2日志requestBody逐字段等于第二实际HTTP，messages角色严格user/assistant/tool/tool，原双call ID/参数和两个success投影正文精确相符，tool_choice none且无tools。第二provider SSE完整响应B_RECORDER_DONE/finish_reason stop，canonical旁录文本相同；未把这些事件交给sidecar，原wire无第二流text_delta/final。第二prepare候选也含原两成功结果。因此本批同时证明持久projection、原Loop候选及真实provider消费，不以model_request_started替代HTTP或以provider成功替代宿主终结。

kill后raw JSONL原文保持。正式SessionRuntime/Context配对接受，但conversation projection仍对incomplete旧turn给两条warning并跳过assistant与tool_result_message，恢复snapshot仅原user。旧Gateway running/revision13/12事件，独立reader38334冷重开后interrupted/revision14，仅state/revision/updatedAt变化，原两工具success及全部12事件保持；精确submit重放/Session creation0、SDK get/observe一致，runs.result返回result_unknown。Registry分类不补写JSONL terminal，不关闭E-05 completed分支scope问题。

恢复进程38335在原storageConfig/transcriptPath调用公开resumeAgentSession，未复制JSONL。旧turn重试duplicate_turn_start/prepare-wire-HTTP-tools均0，但metadata加1，85→86；新turn真实HTTP1/新provider日志1、工具0，完成B_RECORDER_RESUME_OK，最终107条。新HTTP精确仅原user+新user，无旧call/tool结果或原B_RECORDER_DONE；原85条、全部tool条目/receipt及effects保持，旧ledger仍incomplete，新run=run-206de025-9a5d-4319-b019-b9efad38bc39独立completed。显式none和工具guard不证明自主安全重试；原provider已完成的正文仅在日志/旁录，不是持久assistant消息。

失败均保留：[首轮监督记录](artifacts/recorder-consumed-host-crash.json)37112/worker37122在checkpoint前退出，worker finally撞旧产物EEXIST，原业务原因被遮蔽，不能推断首轮业务成功或切点已达。[第二轮监督记录](artifacts/recorder-consumed-host-crash-v2.json)37660及[完整worker](artifacts/recorder-crash-worker-37660.json)37670、[第三轮监督记录](artifacts/recorder-consumed-host-crash-v3.json)38038及[完整worker](artifacts/recorder-crash-worker-38038.json)38048均未到checkpoint；两轮真实模型把printf反斜杠加倍，精确guard拒绝，执行0，随后step/settlement拒绝及effects.log ENOENT。第二轮起worker使用独立产物名避免覆盖和错误遮蔽；第三轮未改实现重试仍失败，第四轮才改为无转义echo。前两种切点及其已有产物未改写，不将这些失败算产品崩溃反例。

[独立verifier](verify-recorder-crash-artifact.mjs)39137/exit0及[验证JSON](artifacts/recorder-consumed-host-crash-verification.json)核对raw前缀/正式恢复/ledger/两原call-SSE-domain-projection、第二HTTP与完整日志/缓冲正文、真实SIGKILL、Registry精确变化/12事件、原路径新请求/日志及旧incomplete保持。9个去重PID和3个临时root均不存在；原stdio和SSH在人工采样时仍活，监督SIGTERM后消失，非产品自动释放或全树drain。旧unknown仲裁、无包装默认交付、Module resume、完整四场景/UNI/协议、ACP/Linux/nsjail/部署和相邻签认均未据此通过。仅写B目录，模块partial、X03原状态、X08 blocked、五P1/一P2 open及goal active保持。

## X08 成功结果投影已保存后宿主 SIGKILL 与恢复排除（2026-10-18）

上一批host crash发生在第二domain结果保存前，不能确定“已有成功投影receipt”时的恢复消费。本批[监督runner](verify-recorder-crash-recovery.mjs)新增`--projected`，仍由独立[业务worker](verify-recorder-real-stdio.mjs)经真实Qwen3.5-27B/native Router/default source stdio/原生Bash/default scheduler/storage/Gateway执行同批两工具。worker选择normal分支，不抛保存错误；下一model.prepare收到含tool_result的输入后，先旁录该原始request及原日志再IPC挂起，监督仅SIGKILL该worker。切点为projected-results-before-next-prepare，第二次native.prepare/实际HTTP尚未执行。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-crash-recovery.mjs --projected
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-crash-artifact.mjs --projected
```

[原始JSON](artifacts/recorder-projected-host-crash.json)监督34515/exit0、隔离宿主34525实际SIGKILL；原stdio34541、探针SSH34532。原call为chatcmpl-tool-8b5babd4c63da369、chatcmpl-tool-81c062e1a6e079a5，两条精确Bash各执行/permission一次、effects为B_RECORDER_1/B_RECORDER_2两行；原native HTTP200/完成provider日志1。首真实SSE按index重建两个call及参数，capability单batch返回ok=true及两原success结果，无工具重试或错误投影。

原历史89条：domain success seq86/87、step_completed(completed) seq88、tool_result_message seq89，后者含两success且runtimeCommit.input严格等于原message，receipt=fd68d829-b6d3-487e-b6f8-a183e2fe5f29。[applyToolResultMessages](../../../../src/agent/loop/tools/applyToolResultMessages.ts):45-56持久化并追加Loop Context后才继续；检查点nextPrepareInput中的两tool_result逐字段等于该投影，证明该次原Loop后续候选已消费结果，不只看到宿主落盘。没有通过此观察声称第二provider已消费：实际HTTP仍1、第二native preparation未调用。

kill后原JSONL精确等于检查点，two success与projection/receipt均保留，无turn_result/agent_loop_operation_terminal，ledger恢复incomplete。正式SessionRuntime/Context配对通过，但[conversation projection](../../../../src/session/projection/AgentTranscriptProjections.ts):162-177仍因原turn=b-recorder-gateway-normal未完成，分别跳过assistant call消息与tool_result_message，形成两条相同transcript_entry_invalid warning。恢复snapshot仅原user；这与前批只有domain1/projection0的崩溃切点不同，不能再用“没有投影落盘”解释本次模型历史缺失。

Gateway在kill前已持久化12事件：包含两次tool_call_finished(ok=true)、各自resultPreview及tool_result_detail_available全文、turn_continued和第二model_request_started，尚无error或turn_completed。原registry running/revision13/ownerPid34525/lastSeq12，独立reader34593冷重开后仅state→interrupted/revision14/updatedAt变化，完整12事件及其他字段保持。旧run精确submit仅重放这12事件，Session creation0、JSONL/effects不变，SDK get/observe与Registry一致、runs.result返回result_unknown。公开model_request_started不能当第二HTTP，SDK interrupted无terminal分支也不关闭E-05 completed事件读scope问题。

独立resume进程34605在原storageConfig/transcriptPath公开恢复，不复制日志。旧turn重试duplicate_turn_start/零prepare-wire-HTTP工具，但metadata加1，89→90条；新turn=b-recorder-resumed-new、新run=run-2bdc9e56-14b8-4561-a777-f0247ee7abc2、新stdio34611一次HTTP200/新provider完成日志1，最终111条。新HTTP messages严格只有原user+新user，无assistant tool_calls、role=tool、原success/receipt内容；显式toolChoice none/审计工具guard下工具0，新正文B_RECORDER_RESUME_OK/新ledger completed。原89条及所有tool条目完整保留，旧ledger仍incomplete；新成功不证明旧成功结果已恢复给模型或旧operation收敛。

effects原两行、冷重开后的Registry原文在resume前后不变。原stdio34541与SSH34532在人工采样时均仍存在，监督分别SIGTERM后消失；这只是探针清理，不是产品资源释放或UNI-07通过。没有自然退出等待窗、全树/PPID检查或原sidecar协议协调，不扩成长期孤儿结论。

[独立verifier](verify-recorder-crash-artifact.mjs)35179/exit0及[通过JSON](artifacts/recorder-projected-host-crash-verification.json)逐字段核对原raw JSONL/正式restore/replay/Context/ledger、两原domain结果/投影receipt/下一prepare、首provider SSE、真实host SIGKILL、Registry精确变化和12事件success重放、原路径新HTTP/日志/host映射、旧incomplete/全部旧tool条目及手工清理；9个去重PID和3个临时root均不存在。本批独立verifier首跑通过，未覆盖或改写前一partial崩溃产物。

仅写B目录，不修改生产/测试/公共协议或相邻台账。沿既有持久owner/恢复消费/X08共同门禁登记，不新增B ID；有投影receipt的host crash恢复局部反例不等于物理盘数据丢失，也未完成原owner未知仲裁、Module resume、完整四场景/资源树、浏览器/ACP/Linux/nsjail或相邻签认。模块partial、X03及X08原状态（X08 blocked）、五P1/一P2 open、goal active保持。

## X08 第一结果保存后宿主 SIGKILL 与原路径恢复（2026-10-18）

上一批是正常关闭后原路径恢复，不能证明host崩溃切点。本批[监督脚本](verify-recorder-crash-recovery.mjs)启动独立[原业务worker](verify-recorder-real-stdio.mjs)，经真实Qwen3.5-27B/native Router/default source stdio/原生Bash/default scheduler/storage与WebSocket Gateway执行一个真实两call batch。`B_RECORDER_CRASH_WORKER=1`仅在第二结果原生保存调用前写观察检查点并IPC通知监督进程，再挂起该保存；第一条originalRecord已返回，两条Bash均已实际执行。监督进程随后SIGKILL这一个隔离宿主，宿主无机会运行finally、Session.dispose或补写unknown。没有抛本模式的before-write-unknown异常；variant名称沿用输入分支，不代表发生typed unknown。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-crash-recovery.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-crash-artifact.mjs
```

[完整原始JSON](artifacts/recorder-partial-host-crash.json)监督32603/exit0，隔离宿主32613实际exit code=null/signal=SIGKILL；原stdio32640、SSH32629。检查点包括原始wire、provider请求、两次权限/execute/saveAttempts、第一savedResult、raw JSONL、storageConfig/transcriptPath/effects和子进程PID，不构造terminal或修改模型响应。单batch messageId=module-call-fke0wb6js4m，原run/operation=b-recorder-gateway-before-write-unknown，call为chatcmpl-tool-bf92815e1c86f1d7、chatcmpl-tool-ab31074de4d6f892；两成功attempt均exitCode0，effects.log为B_RECORDER_1/B_RECORDER_2两行，各副作用一次。

kill后原JSONL精确等于检查点86条，只有第一domain tool_result success/seq86；第二call有domain tool_call但无tool_result，两条均无tool_result_message。原step无step_completed、turn无turn_result，operation有started/accepted但无terminal。原capability batch尚无response、原stdio无final；实际HTTP200/完成provider日志1，首SSE按index可重建原两call及参数。原生SessionRuntime.restore接受这份未终结历史，storage diagnostics为空；[ledger](../../../../src/agent/modules/transport/sessionOperationLedger.ts):41-49恢复为incomplete，而不是已有result_unknown terminal。

孤立子进程清理单独记录：监督进程在kill后采样原stdio32640和SSH32629均仍存在，分别手工SIGTERM后PID才消失，无SIGKILL升级。没有观察自然退出等待窗/PPID或整个资源树，不推导长期孤儿寿命；SSH是探针自建forwarder。这里的人工清理不是产品自动释放、不是Session/Project.dispose或UNI-07 drain通过。原worker sidecars.exitPromise在检查点JSON序列化为{}，不是退出证明；退出事实来自监督cleanup记录及独立PID复验。

独立reader32692对原storage正式restore/replay/Context/ledger后，重开原FileRunRegistry/Gateway/WS/source SDK。kill后registry原文state=running/revision7/ownerPid32613/lastSeq6；[RunRegistry](../../../../src/gateway/run/RunRegistry.ts):158-175发现owner死亡后标interrupted/revision8并更新updatedAt，其他record字段和原6事件逐字段不变，未向JSONL写terminal。get/reattach/observe均interrupted，无result；精确submit旧run仅重放原6事件，createSession0，JSONL/effects不变，无tool_call_finished/error/turn_completed。此次Gateway冷查询确实修改Registry状态，不能写“完全零写入”。

本批SDK runs.result实际返回`{status: 'result_unknown', recovery: {sessionId: 原session, runId: 原run}}`，没有run_not_found。只读[SDK](../../../../packages/sdk/src/client.ts):3451-3477确认该run无terminal.result，直接走末尾unknown返回，不触发completed分支的readDurableRunEvents。因此该局部SDK分类已验证，但不关闭E-05项目scope问题；更不能把SDK result_unknown等同于原ledger已有unknown terminal，原ledger仍incomplete。

随后独立恢复进程32695在原storageConfig/transcriptPath调用公开resumeAgentSession；没有复制JSONL/effects/Registry。正式conversation [projection](../../../../src/session/projection/AgentTranscriptProjections.ts):162-177因原turn无turn_result跳过已存assistant call消息，给出一条transcript_entry_invalid warning：Skipping durable message for incomplete turn b-recorder-gateway-before-write-unknown.。首snapshot仅原user，不含两个工具call、第一success或第二保存尝试；domain事实仍在原日志，不称物理数据丢失。此路径和前批有error turn_result、可恢复两个错误投影的历史不同。

精确重试旧turn只追加metadata，86→87条，duplicate_turn_start/prepare0/wire0/HTTP0/工具0；新turn=b-recorder-resumed-new、新run=run-2d0d0050-9f68-4e86-bd13-0100a6706b0c、新stdio32737一次实际HTTP200/完成provider日志1，正文B_RECORDER_RESUME_OK/新ledger completed。新HTTP messages严格只有原user+新user，没有assistant tool_calls或role=tool；toolChoice none、审计execute guard下工具0，不能声称自主安全重试。最终108条中原86条完整前缀保留，domain tool_call2/tool_result1/tool_result_message0仍不变，旧ledger仍incomplete。新turn成功不仲裁旧第二结果、旧副作用或旧operation。

恢复后effects原两行保持，Registry保持冷查询后的interrupted原文；新turn直接Session执行未注册Gateway，不计Gateway新turn验收。恢复reader32738正式恢复最终历史，旧incomplete warning仍在；新日志requestBody/responseBody/逻辑调用身份与实际HTTP/host final逐字段关联，原sidecar成功result到host显式映射metadata.moduleId后比较全部字段。

[独立verifier](verify-recorder-crash-artifact.mjs)33458/exit0及[通过JSON](artifacts/recorder-partial-host-crash-verification.json)核对上述原始保存/真实provider身份、真实SIGKILL、完整JSONL前缀、Registry精确状态变更、SDK未知分支、新请求不含工具事实、旧ledger不变、清理动作及9个去重PID/3个临时root均不存在。首次verifier33263/exit1直接比较内存replay与JSON产物，因undefined可选字段序列化省略失败；[失败摘要](artifacts/recorder-partial-host-crash-verifier-attempt-1.json)明确不是raw stderr。改用JSON序列化后正式replay比较全部已定义字段/diagnostics后通过，未重跑业务。

本批补真实host crash后原路径恢复及Gateway/SDK分类，但仅这一保存切点，检查点挂起为探针控制；无物理磁盘故障、Module resume/原sidecar协调、旧owner第二结果仲裁、完整资源树释放、浏览器/ACP/Linux/nsjail或相邻签认。仅写B目录，沿A-RECORDER-001及既有持久/transport/消费门禁，不新增B编号或改相邻台账；模块partial、X03及X08原状态（X08 blocked）、五P1/一P2 open、goal active保持。

## X08 部分保存后的原路径独立进程恢复与旧 Registry 保留（2026-10-18）

此前公开resume批次均把导出JSONL写入新storage，没有原路径恢复。本批[原业务runner](verify-recorder-real-stdio.mjs)增加`--resume-same-path`，三态normal/before-write-error/before-write-unknown仍走真实Qwen/native Router、原生Bash/default scheduler、默认source stdio及第二结果保存前故障注入。原Session/storage/provider registry与stdio全部正常关闭、独立读盘/Gateway重放后，父进程才启动[resume runner](verify-recorder-resume.mjs)的`--same-path`子进程；子进程用原storageConfig和原transcriptPath公开resume，分支不调用writeFile复制原JSONL。source JSON只供身份/原始历史比较，不是恢复存储。原effects.log和registry.json保留在原位置。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-same-path-recovery.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --double-result --before-second-save --resume-same-path
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-before-save-artifact.mjs --same-path
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-partial-resume-artifact.mjs --same-path
```

[完整同批JSON](artifacts/recorder-same-path-recovery.json)parent30693/exit0，原SSH30710/exit0；原stdio30712/30752/30803全部exit0。三态恢复子进程30727/30794/30834均exit0，恢复stdio30733/30800/30921及其SSH/reader全部exit0。原进程仍存活协调，因此这是正常关闭原Session/writer后独立进程恢复，不是宿主崩溃、SIGKILL、断电或物理盘故障。确有新业务重跑用于保留原目录，不声称只离线复验了上一批已删除目录。

| 同次事实 | normal | before-write-error | before-write-unknown |
| --- | --- | --- | --- |
| 原history→旧turn重试→最终history | 103→104→125 | 90→91→112 | 92→93→114 |
| 原结果domain序号 / projection序号 | 86、87 / 89 | 84 / 85 | 86 / 87 |
| projection receipt | 68702e15-0e2a-42bc-b4aa-491dc58ac530 | 9434cdff-6ca3-4dfa-ae33-d49115ad6ea5 | c6ae5f54-a64b-4968-9c67-dbe37a40c340 |
| 原工具执行 / 原HTTP / 恢复新HTTP / 恢复工具执行 | 2 / 2 / 1 / 0 | 2 / 1 / 1 / 0 | 2 / 1 / 1 / 0 |
| 新run | run-a2d6f4b6-72a0-4543-99b9-cb93256e964b | run-7c4e13ee-45d2-415b-8b36-783a3cd435b6 | run-19e680e8-2ae2-451d-8df2-99dde5cf6b21 |
| 旧ledger / 新ledger | completed / completed | result_unknown / completed | result_unknown / completed |
| 旧Gateway状态/finishReason/事件 | completed/completed/18 | completed/model_error/15 | completed/model_error/15 |

普通拒绝组本批两个provider流事件少于上一批，故原90条而非92条，domain/projection序号和lastAppliedSequence也分别为84/85/77；typed组为86/87/79。两个verifier在same-path模式按本批原事件/身份核对，不沿用上一批固定序号；保留原业务批的固定条数断言。所有原工具副作用各一次、两call同batch来源于首真实provider SSE，故障普通/typed分支均只保存第一success，错误projection2和step屏障→settlement失败→无有效result的failed final→host unknown链仍成立。

三态恢复前后storageConfig、transcriptPath精确相同，首snapshot等于原正式replay。旧turn重试duplicate_turn_start/prepare0/wire0/HTTP0/工具0但metadata加1；新turn另起新binding/default stdio，显式toolChoice none/max_tokens64，Bash schema广告但execute计数拒绝，各真实HTTP200/新provider完成日志1、工具0。请求正文精确为原user、两个原assistant call及参数、两个原投影tool内容、仅normal的原B_RECORDER_DONE、新user；SSE新正文B_RECORDER_RESUME_OK与host/ledger一致。故障两个错误及批内重复失败提示继续进入新模型，第二domain success没有补写。

原effects.log在resume前后精确为两行B_RECORDER_1/B_RECORDER_2；原registry.json在resume前后按原文比较完全不变。恢复完成后父进程重新创建Gateway/WS/source SDK，查询并精确submit旧run：get/reattach/events及完整18/15/15事件与恢复前相同，createSession0、最终JSONL不变。新turn直接Session提交未注册Gateway，故旧Registry不变不代表新turn Gateway投影验收。SDK get/observe与旧记录一致，runs.result仍E-05/run_not_found。原两故障ledger完整等于恢复前unknown，旧Registry completed/model_error不被新成功改写。

[原业务独立复验](artifacts/recorder-same-path-original-verification.json)pid31383/exit0核对原raw JSONL/SessionRuntime/Context/ledger、首provider双call、保存尝试、错误信封与最终Gateway；[恢复独立复验](artifacts/recorder-same-path-resume-verification.json)pid31408/exit0核对原路径、旧历史完整前缀/全部旧tool条目、旧ledger不变、新provider日志/实际HTTP/新final身份、原effects/Registry原文及恢复后旧Gateway。产物中的importedEntries沿用统计字段名，本模式实际是原路径读取，未导入JSONL。最终125/112/114条正式恢复通过，两故障domain1/projection2/旧unknown仍在。

独立恢复verifier核对20个去重PID均不存在、父临时root和三恢复辅助root均已删除。原路径正常关闭恢复已补；仍无宿主崩溃/物理故障、Module resume、Gateway新turn、原owner未知仲裁、浏览器/ACP/Linux/nsjail或相邻签认。沿A-RECORDER-001/E-05，不新增B编号或更改相邻台账；模块partial、X08 blocked、五P1/一P2 open、goal active保持。

## X08 部分保存历史的公开 resume 与旧 unknown 保留（2026-10-18）

上一批保存前拒绝已有原生读盘和Gateway旧run重放，尚未通过公开Session恢复执行新的真实请求。本批[resume runner](verify-recorder-resume.mjs)新增`--partial-results`，精确读取[三态原始JSON](artifacts/recorder-real-before-save-gateway.json)的rawTranscript，导入全新临时native project storage，再调用公开resumeAgentSession。原始artifact不变，未复制原effects.log或重新执行两条Bash；sessionId/原turn/call/receipt均保持，但projectRoot/pilotHome新建，故不称原路径恢复。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-resume.mjs --partial-results
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-partial-resume-artifact.mjs
```

[原始恢复JSON](artifacts/recorder-partial-native-resume.json)parent28624/exit0、SSH28639/exit0；三态默认source stdio28652、28659、28713各exit0，独立storage reader28653、28712、28716各exit0。原生Router/Qwen3.5-27B/default factory不变，新prepare显式toolChoice=none/maxOutputTokens64，Bash广告schema但execute只计数并拒绝。新工具执行为0是受控请求/guard下的观察，不是允许恢复工具自动重试的验收。

公开恢复源码只读核对[resumeAgentSession](../../../../src/session/resume/resumeAgentSession.ts):62-118从原restore/replay创建initialState/restoredEntries；[conversation projection](../../../../src/session/projection/AgentTranscriptProjections.ts):89-105采纳tool_result_message而不以domain tool_result覆盖结果正文。三态首snapshot.messages与原正式replay逐字段相同、status idle；两个故障态仅第一domain success但恢复Context有两个isError/tool_execution_failed/repeatedFailure错误投影，保持原call ID、错误原文与投影receipt。

| 同次事实 | normal | before-write-error | before-write-unknown |
| --- | --- | --- | --- |
| 原始导入条数 | 103 | 92 | 92 |
| 旧turn重试后条数 | 104 | 93 | 93 |
| 最终条数 | 125 | 114 | 114 |
| domain tool_call / tool_result / tool_result_message | 2 / 2 / 1 | 2 / 1 / 1 | 2 / 1 / 1 |
| 新run | run-13318b8d-4bd4-4bb7-bc2a-9d60186d0d54 | run-beb7792d-6e5c-47c8-a8a2-4baf2c644139 | run-b149f2c1-495f-4218-93dc-84c7bcfa9294 |
| 旧ledger | terminal/completed不变 | result_unknown不变 | result_unknown不变 |
| 新ledger / HTTP200 / provider完成日志 / 工具执行 | completed / 1 / 1 / 0 | completed / 1 / 1 / 0 | completed / 1 / 1 / 0 |

先用原turnId/runId/operationId及输入精确重试，均仅发session_started后duplicate_turn_start；prepare/wire/HTTP/工具执行为0，但各追加一条session_metadata。所有原始条目、结果和收据保留，不能称零写入或未知仲裁。

随后新turn=b-recorder-resumed-new通过新moduleInstanceId/default stdio执行，各实际HTTP200一次，正文B_RECORDER_RESUME_OK。新请求按原字节内容比较：原首HTTP的user + 原provider两个assistant tool_calls/参数 + 原投影的两个tool结果 +（仅normal有B_RECORDER_DONE）+ 新user。故障态两个tool正文仍为普通保存拒绝或确认未知基础错误及完整批内重复失败提示；正常态为两个原success内容。两个故障原来被step屏障阻断的第二HTTP不存在，本次新HTTP不是重发该旧invocation或补算原账单。

与此前单结果resume批次不同，本批reader递归导出新provider invocations.jsonl：每态恰一份完成日志，logicalCallId为新run:model:1，session/turn/run与新operation一致，requestBody严格等于实际fetch旁录body，SSE最终文本严格等于新host结果。没有据此认证旧失败invocation的费用、全部来源mapping或双producer trace。

[独立核验脚本](verify-recorder-partial-resume-artifact.mjs)pid29762/exit0及[通过JSON](artifacts/recorder-partial-native-resume-verification.json)重新解析最终raw JSONL、旧重试历史和原artifact前缀，调用SessionRuntime/TranscriptReplay/ContextStore/validateCompletedToolProjection/SessionAgentLoopOperationLedger。原tool_call/tool_result/tool_result_message全部逐字段保持，没有新增第二domain结果、补偿receipt或替换旧投影。旧ledger恢复结果严格等于source artifact，两个故障仍为result_unknown/TRANSPORT_INTERRUPTED；新ledger和sidecar final/host result只显式映射原有metadata.moduleId后逐字段相等。

最终三态125/114/114条正式恢复无diagnostics；两故障缺失的第二success事实没有因新turn成功补写，旧operation也未收敛。独立核验确认parent/SSH/readers/stdio共8个PID均不存在、临时root已删除。仅新临时storage导入后的公开Session消费，不是原路径存储恢复、Gateway新turn、Module resume/reconnect、物理故障恢复或旧owner仲裁；无浏览器/ACP/Linux/nsjail/相邻签认。沿A-RECORDER-001，不新增B ID或更改相邻台账，模块partial、X08 blocked、五P1/一P2 open、goal active保持。

## X08 真实双结果第二条保存前拒绝与 step 屏障（2026-10-18）

上批两条domain success均保存后才注入确认未知，没有覆盖部分结果保存。本批[runner](verify-recorder-real-stdio.mjs)增加`--before-second-save`（必须同时gateway/double-result），保持真实Qwen3.5-27B/native Router、默认source stdio、原生Bash/ToolRuntime/default scheduler/storage及相同parallel/auto→none/无tools请求控制。三态normal、before-write-error、before-write-unknown：两工具执行完后原recorder逐条保存，故障态在第二条调用originalRecord前抛普通Error或原CommitResultUnknownError。第一条原保存已经返回；第二条success在saveAttempts旁录中，但没有写入domain日志。ordinary分支item.fault也保存探针用receipt描述，不代表抛过typed unknown或获得原owner receipt；该分支实际只throw Error。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-real-before-save-gateway.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --double-result --before-second-save
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-before-save-artifact.mjs
```

[原始JSON](artifacts/recorder-real-before-save-gateway.json)parent26607/exit0、SSH26623/exit0；默认stdio26634、26742、26752各exit0，独立storage/Gateway reader26733、26745、26793各exit0。业务runner通过表示三态取证/计数断言完成，不表示故障业务成功。三态均只允许两条精确追加命令，execute/permission各2、effects为B_RECORDER_1和B_RECORDER_2两行，各副作用一次，无重执行。

| 同次事实 | normal | before-write-error | before-write-unknown |
| --- | --- | --- | --- |
| provider两个call ID后缀 | aa13a37e8ebfef7a / 856ce9ece0a79991 | a7efad59169c5fa6 / b5b9016e14cd9a32 | 830bd7aa4b5b018e / 8b1c05e31b7770fd |
| domain tool_result | success seq86/87 | 第一call success seq86，第二无结果 | 第一call success seq86，第二无结果 |
| 单条tool_result_message | seq89，两success | seq87，两tool_execution_failed | seq87，两tool_execution_failed |
| projection receipt | cde1a29e-6ff3-4816-9bb2-3f1fd46110ce | 364efe42-ab9a-4cb3-9a4a-ee945c8a1e4b | e67406ee-c16e-4f00-8fd2-19194584fa4f |
| batch失败信封 | 无 | HOST_MODULE_FAILED | AGENT_LOOP_RESULT_UNKNOWN，缺outcome/final |
| prepare / 实际HTTP200 / 完成provider日志 | 2 / 2 / 2 | 2 / 1 / 1 | 2 / 1 / 1 |
| 原生历史/正式恢复 | 103条，ledger terminal/completed | 92条，ledger result_unknown | 92条，ledger result_unknown |
| durable turn_result | success | error/model_error | error/model_error |
| Registry / finishReason / 事件数 | completed / completed / 18 | completed / model_error / 15 | completed / model_error / 15 |

两个故障的第一条已保存success仍被B整批转换为普通工具错误，默认恢复策略为同批两同类错误附repeatedFailure=true及改参数提示；不是工具重试。第二prepare候选已含两个完整错误，但没有第二HTTP或第二provider完成日志。Gateway live另发model_request_started，仅表示开始尝试，不能视为provider实际调用。

保存/执行顺序由[durableToolPort](../../../../src/agent/modules/capability/durableToolPort.ts):12-21和[recorder](../../../../src/agent/session/AgentSessionEventRecorder.ts):291-304确定。部分保存后旧step仍有第二个openToolCallId；[durableModelInvokerPort](../../../../src/agent/modules/llm/durableModelInvokerPort.ts):12-19在delegate.stream前调用recordModelRequest；[recorder](../../../../src/agent/session/AgentSessionEventRecorder.ts):189-206,512-523开启新step前先完成旧step，[SessionDomainValidation](../../../../src/session/events/SessionDomainValidation.ts):290-310拒绝`step_has_open_tool_calls`，正文`Step 1 completed with unresolved tool calls.`。同preparation的第二次stream_next在module response明确失败，实际模型stream未启动。

之后原sidecar仍调用同preparationId的settle_invocation；[accountingModelInvokerPort](../../../../src/agent/modules/llm/accountingModelInvokerPort.ts):77-80没有该调用snapshot，返回HOST_MODULE_FAILED/`Model invocation must be closed before settlement.`。D [server](../../../../src/agent/modules/transport/agentLoopSidecarServer.ts):390-419普通异常分支发outcome=failed、payload仅error的final；B/host client拒绝无AgentLoop result的terminal并持久化result_unknown/TRANSPORT_INTERRUPTED、lastAppliedSequence79，错误前缀`Sidecar terminal payload does not contain an AgentLoop result.`。该码是终态解析/协调诊断，未发生探针断网、EOF或进程强杀，不能据此宣称真实传输中断。

宿主继续以failed关闭旧step（seq90）并保存error/model_error turn_result（seq91），末条metadata为seq92；原operation仍unknown。正式domain恢复允许failed step关闭残余call，conversation的两个错误投影也通过Context配对；这不证明第二success事实已持久化或正确仲裁。与上批after-write两success/第二HTTP/completed分别登记，不合并成同一输入或声称修复。

[独立verifier](verify-recorder-before-save-artifact.mjs)pid27638/exit0、[复核JSON](artifacts/recorder-real-before-save-gateway-verification.json)逐条重解析raw JSONL，正式SessionRuntime/TranscriptReplay/ContextStore/配对/原ledger全部核对；从provider首SSE按index重建两个call及参数，逐call比较执行、权限、保存尝试与真实落盘差异，精确比较第二prepare与被拒stream_next的错误正文及同preparation settlement，核对failed final/host/ledger/turn_result的各自身份。两个故障态没有submitError，实际以turn_completed(error)交付。

三态Gateway同run重试与独立reader重开原FileRunRegistry均零新增HTTP/wire/execute、JSONL/effects不变、Session creation0，live/durable/replay/cold精确相等（normal18、故障15事件）。SDK get/observe与原Registry一致，runs.result仍受[E-05](../E/issues.md)run_not_found影响，不能记SDK result成功。冷重放只复现原unknown/model_error分歧，未启动恢复工具或模型、未仲裁旧operation。

独立verifier确认parent/SSH/readers/stdio共8个PID均不存在、临时root已删除。真实工具、provider和默认stdio链已补保存前部分结果拒绝，但错误由B探针在原保存调用前显式注入，不是实际磁盘故障或持久owner自然确认不明；无createLocalGateway全装配、浏览器/ACP、Linux/nsjail、原owner仲裁或相邻签认。沿A-RECORDER-001及既有D终态合同/E-05边，不新增B ID或修改相邻台账；模块partial、X08 blocked、五P1/一P2 open、goal active保持。

## X08 真实同批双结果的第二条保存后确认未知（2026-10-18）

沿[A-RECORDER-001](../A/issues.md)补单结果批次未覆盖的真实同批两call：[runner](verify-recorder-real-stdio.mjs)新增`--gateway --double-result`，仍用原生registry/Router/Qwen3.5-27B、默认source stdio、原生ToolRuntime/default scheduler/createBashTool和project storage。原生Bash execute不变，permission wrapper只允许两条精确命令，在新临时workspace各追加一行。原recordSessionEvent返回后才计保存；故障组第二条成功保存后抛原CommitResultUnknownError，operationId=b-recorder-result-2。两条domain success均已写入，故不是第二条保存前失败、部分结果未落盘或物理磁盘故障。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-real-double-gateway-v2.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs \
  --gateway --double-result
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-double-artifact.mjs
```

成功原始业务[artifact v2](artifacts/recorder-real-double-gateway-v2.json)，parent23413/SSH23429/readers23461、23498/stdio23444、23464；业务exit0。每态真实HTTP200两次、permission/execute/save各2、一个execute_batch含两个不同call，effects精确为`B_RECORDER_1\nB_RECORDER_2\n`（两个换行分隔的实际行）。默认scheduler按Bash非并发属性执行；provider参数parallel_tool_calls不意味着两个Bash并发。

| 同次证据 | normal | after-write-unknown |
| --- | --- | --- |
| provider call IDs | chatcmpl-tool-804b01f8a8160dc2 / chatcmpl-tool-b9f13c59909067bd | chatcmpl-tool-9f01470adf7fead4 / chatcmpl-tool-a4c3c10908dc408b |
| batch messageId | module-call-jvacz3h652 | module-call-nhsc8kbior |
| 原生持久事实 | success/exitCode0，seq86、87 | success/exitCode0，seq86、87 |
| 单条tool_result_message | seq89，两个success | seq88，两个isError/tool_execution_failed |
| 投影receipt | 28b80c1c-7d49-4fe3-8454-2c687bf5b8c0 | 63d3bcb2-c40b-4b3c-8971-385424b6b27a |
| 第二真实HTTP的两个tool消息 | 两个原成功内容 | 两个相同确认未知错误及重复失败提示 |
| 正式恢复/host/ledger/Registry | 103条、success/completed | 103条、success/completed |
| Gateway live/持久/重放/cold | 同18事件，工具ok=true各2 | 同18事件，工具ok=false各2 |

原始request/response均保留provider日志：第一请求tool_choice=auto、parallel_tool_calls=true、tools1；第二请求tool_choice=none且tools字段不发送，parallel仍true。prepare包装输入maxOutputTokens512，但两次实际provider请求均max_tokens256，以原HTTP正文为准。首prompt要求在同响应发两独立call并允许错误后回复B_RECORDER_DONE；第二真实SSE最终确为该文本。这些是明确受控的请求条件，不把模型继续完成当作自主恢复成功。SSE按tool index重建完整ID/name/arguments，独立核对两call直接来源于真实provider响应，未构造模型事件或改写wire。

源码链：A [AgentSessionEventRecorder](../../../../src/agent/session/AgentSessionEventRecorder.ts):291-304逐条保存后才completeStep；D [client](../../../../src/agent/modules/transport/agentLoopSidecarClient.ts):1247-1277失败信封带AGENT_LOOP_RESULT_UNKNOWN但省略outcome/final；B [hostToolPort](../../../../src/agent/modules/capability/hostToolPort.ts):208-214未命中需要outcome的unknown判断，按普通失败把整批calls转为错误。故障组第一条已确认success也被转换，不只是第二条。原response.error.message保持基础`Commit b-recorder-result-2 is unknown or unconfirmed`。

其后的[recoveryPolicies](../../../../src/agent/loop/plugins/builtin/recoveryPolicies.ts):25-28,73-75在beforeToolCommit调用ToolFailureRecovery.annotate；[toolFailureRecovery](../../../../src/agent/loop/recovery/toolFailureRecovery.ts):26-126,152-155按tool/code/recovery class识别批内重复，为两条error的content和raw.metadata.recovery附repeatedFailure=true/avoidRetryReason。内容新增`Repeated failure: The same tool, error code, and recovery class repeated. Retrying unchanged is likely to fail again.`及改参数提示；raw.error.message仍为基础module错误。这是同批两个归一错误触发的策略，不证明先前错误批或工具重试。[toolBatchStages](../../../../src/agent/loop/tools/toolBatchStages.ts):89-120再用这些preparedResults投影并发live事件，第二真实HTTP携带两个完整提示。

[独立verifier](verify-recorder-double-artifact.mjs)及[通过产物](artifacts/recorder-real-double-gateway-verification.json)（pid24685/exit0）重新解析raw JSONL，调用SessionRuntime.restore、正式TranscriptReplay、ContextStore/validateCompletedToolProjection和原ledger；逐call比较save/input/permission/effects、batch信封和provider SSE/请求正文。补实际max_tokens256断言后的[最终复核](artifacts/recorder-real-double-gateway-verification-v2.json)独立留档，不覆盖首通过产物。原sidecar final成功结果与host/ledger严格比较时显式只补host已有metadata.moduleId；没有删字段绕过比较。配对/恢复通过只证明结构可接纳，不能证明成功事实和错误投影语义一致。

每态Gateway同run精确重放及独立reader进程重开FileRunRegistry均精确保留18事件；before/after HTTP、wire、execute计数不变，冷进程Session creations=0，原JSONL/effects不变。source SDK get/observe一致，runs.result仍沿[E-05](../E/issues.md)返回run_not_found，不能写成SDK result成功。原operation completed并未恢复为unknown或获得原owner仲裁。

失败证据均保留：[首业务批](artifacts/recorder-real-double-gateway.json)parent23082/exit1，仅normal两真实HTTP分成两个单call批，第三prepare触发探针两次调用上限，随后batches2!=1断言失败；副作用各一次但不是同批成功，也不能将上限触发的TRANSPORT_INTERRUPTED诊断归为自然产品故障。随后v2仅调整parallel/auto和第二请求移除tools，完整重跑两态。首次离线verifier pid24560/exit1把provider重复的完整call ID错误拼接；[失败摘要](artifacts/recorder-real-double-verifier-attempt-1.json)明确不是raw stderr。修正为重复ID一致性断言后pid24685通过，业务未因该解析修正重跑。

独立复验确认两业务批parent/SSH/readers/stdio共10个PID均不存在，两临时根目录均已删除。未运行A reproducer、未修改生产/测试/公共协议或相邻台账。本批是实际同批after-write确认未知消费者证据；无保存前部分写入、物理盘故障、createLocalGateway完整装配、真实浏览器/ACP、Linux/nsjail、原owner仲裁或相邻签认。模块partial、X08 blocked、五P1/一P2 open、goal active保持。

## X08 确认未知原始历史的 native resume 与新请求消费（2026-10-18）

上一批独立Gateway只重放旧run，不创建Session。本批[新探针](verify-recorder-resume.mjs)读取[原Gateway两态JSON](artifacts/recorder-real-gateway-v2.json)，把每态rawTranscript精确导入新临时原生project storage的transcriptPath，再调用公开resumeAgentSession。未重跑原始工具业务、未修改旧JSONL或复制副作用文件；sessionId/call/旧run与原artifact相同，但projectRoot/pilotHome为新临时目录，故不是原路径恢复。原始产物保持不变。

源码只读核对resumeAgentSession.ts:67-135通过storage.restore/replay/initialState/restoredEntries创建Session；AgentTranscriptProjections.ts:89-117,162-177仅从tool_result_message等conversation entry重建模型历史，不用domain tool_result覆盖投影；AgentSession.ts:322-324,402-412的snapshot与state均用该conversation。首恢复snapshot逐字段与原正式replay.messages相同，normal含原success result，故障态同call仍isError/tool_execution_failed，原domain result仍success/exitCode0。正式restore diagnostics/配对均通过不代表两种事实语义一致。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-resume.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-resume-artifact.mjs
```

[原始恢复JSON](artifacts/recorder-native-resume.json)父21323/exit0、SSH21337/exit0，默认source stdio21340/21348各exit0，独立正式storage readers21347/21364各exit0，Node22.23.3。使用原生registry/Router/Qwen3.5-27B/default stdio/原factory；新prepare仅设置toolChoice=none/maxOutputTokens64、期望B_RECORDER_RESUME_OK，Bash仅广告原schema并带计数拒绝执行的审计delegate。本轮不是实际工具恢复执行验证；任何tool execute都会计数并失败。

先精确重试旧turnId及runId/operationId和旧输入，两态只发session_started，随后duplicate_turn_start；prepare/stdio wire/HTTP/tool execute均0，但各追加单session_metadata。normal entries70→71、故障71→72，原始全部条目及receipt前缀不变。该旧turn拒绝不是零写入，也不是原operation重新执行或unknown仲裁。

随后新turnId=b-recorder-resumed-new各启动一新默认stdio、HTTP200一次、工具执行0、单success/单turn_completed，最终正文B_RECORDER_RESUME_OK。normal新run=run-6be75221-c11d-421f-a891-28c0d7081505，故障新run=run-bebeaff8-d8f0-4424-bd51-62aa3423af62；moduleInstanceId与原始各不同。两态实际HTTP messages逐字段等于原第二HTTP messages + 原assistant B_RECORDER_DONE + 新user输入。故障唯一role=tool同call chatcmpl-tool-97fc054c1a824bb1正文仍Commit b-recorder-result-1 is unknown or unconfirmed；正常同call chatcmpl-tool-8020831a4e2687f5正文仍原BASH_RESULT success。新成功没有替换旧错误投影，也不把它改为原domain成功。

最终entries normal92/故障93，独立reader正式SessionRuntime/ContextStore/validateCompletedToolProjection通过，原旧operation恢复结果逐字段等于原source artifact的terminal/completed/success，新operation同样completed。所有domain tool_call/tool_result/tool_result_message仍各1且与旧entry逐字段相同、没有新增结果或补偿receipt，旧成功事实、错误projection receipt和旧terminal并存。未将旧completed解释为已妥善处理确认未知。

独立[复核脚本](verify-recorder-resume-artifact.mjs)21639/exit0保存[复核JSON](artifacts/recorder-native-resume-verification.json)：再次核对原始/重试/最终历史前缀、恢复snapshot、同call的domain/projection、实际HTTP完整历史、旧ledger不变与新final身份/结果、无execute_batch/工具执行、独立reader及全部进程/临时目录清理。首次复核21580/exit1因直接比较sidecar final与host final，遗漏host已追加metadata.moduleId，保留[失败记录](artifacts/recorder-native-resume-verification-attempt-1.json)；显式给clone补该映射后比较全部字段通过，未重跑业务或放松结果正文/身份断言。该记录为观察输出摘要而非raw stderr。

本批provider invocation sink在临时目录生成但未导出或独立关联provider日志，不声称完成provider日志/费用/trace验收；HTTP由原native provider fetch旁录。没有原路径恢复、旧runRegistry恢复、Gateway新turn、真实浏览器/ACP、物理崩溃、批量部分写入、原副作用重执行或未知仲裁/双方签认。仅B脚本/产物/六文档，沿A-RECORDER-001，模块partial、X08 blocked、五P1/一P2 open、goal active保持。

最终两脚本node --check及git diff --check通过；本地reader22161核对20份Markdown/679本地链接/110个fence标记及尾空白通过，随后仅修正文档AgentSession行号与追加本记录。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，未commit/push/deploy，原有改动保留。

## X08 真实 Qwen/Bash 确认未知的 Gateway 消费与独立进程重放（2026-10-18）

上一批真实Session/default stdio反例没有Gateway。本批[原探针](verify-recorder-real-stdio.mjs)增加`--gateway`，保留原生Router/Qwen、storage、工具scheduler/Bash、单结果after-write注入和toolChoice/提示控制；使用原createAgentSessionWithStorage返回的handle，经SessionRouter/InProcessGateway/FileRunRegistry/startGatewayServer/真实localhost WebSocket/RemoteGateway提交。不是完整createLocalGateway项目装配或发行SDK。session.submit只委托旁录原事件；wire仅旁录，未修正unknown envelope。源码只读核对GatewayAgentEventProjector.ts:140-214,270-307、InProcessGateway.ts:2468-2495、SDK client.ts:311-326,794-817,3415-3478。

新增同run查询get/reattach/events、生产source SDK runs.get/observe/result，以及同runId再次submit。关闭首Gateway后，独立子进程先做原生storage restore/Context/配对/ledger，再重开同FileRunRegistry路径的全新Gateway/WS/SDK；createSession回调只计数并抛错，任何实际重建Session都会使验证失败。该进程查询并submit原run，核对完整JSONL与effects.log不变；不提交新turn、不执行模型或工具恢复。

```sh
env -u NODE_OPTIONS B_RECORDER_ARTIFACT=recorder-real-gateway-v2.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs --gateway
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-real-artifact.mjs --gateway
```

首[原始失败批](artifacts/recorder-real-gateway.json)父18785/exit1在normal实际HTTP2/Bash1之后，SDK runs.result抛PilotDeckError/run_not_found，尚未完成reader或故障态，不能计两态通过。SSH18806/stdio18814 exit0、目录已清理；错误和该批事件/HTTP原样保留。当前源码SDK result先以projectKey正确run_get，再用validateRunReference只保留session/run的reference调用readDurableRunEvents，后者run_events漏projectKey，命中[E-05](../E/issues.md)。调整探针为逐项保留SDK result异常，不修改SDK/协议、使用无项目run绕过或将异常改写成结果。因原临时目录已按finally清理，完整两态确有业务补跑，不能声称只重跑reader。

完整[补跑JSON](artifacts/recorder-real-gateway-v2.json)父19308/exit0、SSH19328/exit0；stdio19353/19366各exit0，独立storage/Gateway readers19362/19398各exit0。Node22.23.3。两态permission/actual Bash/result save各1、effects.log精确B_RECORDER_ONCE一行、真实HTTP200各2/provider日志各2。第一态70条JSONL、第二态71条；流chunk差异不等于重执行。

| 同次身份/事实 | normal | after-write-unknown |
| --- | --- | --- |
| runId/operationId/turnId | b-recorder-gateway-normal | b-recorder-gateway-after-write-unknown |
| toolCallId | chatcmpl-tool-8020831a4e2687f5 | chatcmpl-tool-97fc054c1a824bb1 |
| domain success seq / projection seq | 54 / 56 | 55 / 56 |
| projection receipt | f61c35c6-2483-4083-905e-1c85be1fd91d | d23cd674-0d39-4c40-aecc-77a9f9c87b6f |
| live tool_call_finished | ok=true | ok=false/errorCode=tool_execution_failed |
| host / operation / Gateway Registry | success / completed / completed | success / completed / completed |

故障原module response依旧AGENT_LOOP_RESULT_UNKNOWN且无outcome/final；同call durable result仍success/exit0、projection raw.type=error，第二真实HTTP role=tool正文是Commit b-recorder-result-1 is unknown or unconfirmed。Gateway live单tool_call_finished/errorCode=tool_execution_failed及单tool_result_detail_available都含该错误正文，并无顶层error或result_unknown；单turn_completed/finishReason=completed。正常live工具完成和detail含原success正文。提示明确允许工具错误后最终回复，因此不把真实模型最终B_RECORDER_DONE本身当工具成功证明。

两态Gateway持久revision16/lastSeq15、seq1至15连续，live等于run_events原event序列、同进程重提原run完整重放15事件；before/after的http=2/execute=1不变，wire分别216/219不变、JSONL字节不变。独立进程重开同Registry后get/reattach/events与原值逐字段相同，再次submit原run也精确重放15事件，createSession=0、JSONL/effects均不变。该证据证明旧terminal只被重放，没有重新执行；它不会重新仲裁已丢失的unknown，也不是旧operation重试执行成功。

source SDK在首Gateway与独立进程前后都返回get.state=completed、observe精确同15个事件；runs.result均抛PilotDeckError/code=run_not_found/message=Run <原runId> is not registered.，作为resultError保留。不得将Registry completed/SDK get completed写成SDK result completed，更不能用E-05遮蔽原A-RECORDER-001未知传播问题。未添加无项目同名run，也未验证跨scope错误输出变体。

独立[复核脚本](verify-recorder-real-artifact.mjs)19709/exit0保存[复核JSON](artifacts/recorder-real-gateway-verification.json)：重建SessionRuntime/Context配对/ledger、核对raw JSONL、domain/save/permission/execute、batch/response/final、两次provider HTTP与log完整requestBody及SSE；另断言live工具真假/正文、唯一completion、Registry身份/seq、SDK scope错误、同进程与独立进程全部查询/replay相等、零额外执行、无Session creation、原失败批留存及所有PID/临时目录已清理。新复核首轮即通过，未再次业务重跑。

仅B目录变更，沿A-RECORDER-001/E-05，不修改相邻台账或新增B编号。无createLocalGateway全装配、真实浏览器、ACP、批量部分写入、物理崩溃/磁盘故障、恢复执行、trace双producer或未知仲裁/双方签认。X08 blocked、UNI-03/05/06 partial、模块partial、五P1/一P2 open、goal active保持。

最终两脚本node --check及git diff --check通过；本地reader20181核对20份Markdown/668本地链接/108个fence标记及尾空白通过，随后仅追加本记录。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，未commit/push/deploy，原有生产/测试及锁文件改动保留。

## X08 真实 Qwen/Bash 结果保存后确认未知的默认 stdio 传播（2026-10-18）

沿[A-RECORDER-001](../A/issues.md)及其[默认stdio矩阵](../A/reproduce.mjs)补真实provider边：[新探针](verify-recorder-real-stdio.mjs)走原生registry/Router/Qwen3.5-27B、createAgentSessionWithStorage、原生ToolRegistry/ToolRuntime/default scheduler/createBashTool、project storage和默认source stdio CLI/factory。只读核对durableToolPort.ts:12-21、AgentSessionEventRecorder.ts:294-306、agentLoopSidecarClient.ts:1247-1280、server.ts:785-788、hostToolPort.ts:184-226,313-331。连接包装仅旁录原send/receive及child exit，不修改wire或使用替换Loop factory。

两态分别新建临时workspace和Session。真实模型首请求强制toolChoice=bash，后续有tool_result则none；提示明确要求无论工具是否报错都回复B_RECORDER_DONE。native prepare前显式设置toolChoice/maxOutputTokens，权限观察包装只允许精确命令`printf 'B_RECORDER_ONCE\n' >> effects.log`，execute委托原Bash；没有替换工具输出或模型事件。故障态在唯一tool_result经原recordSessionEvent成功保存后，抛CommitResultUnknownError，receiptId=b-recorder-unknown/operationId=b-recorder-result-1/owner=transcript/confirmation=unknown/entries=[]。这是单结果保存确认故障注入，不是物理磁盘故障、A双结果部分写入或自然provider故障；注入receipt标记不冒充真实持久receipt。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-real-stdio.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-recorder-real-artifact.mjs
```

[原始JSON](artifacts/recorder-real-stdio.json)父15955/exit0；SSH16011、正式storage readers16032/16076均exit0，默认stdio16021/16033均exit0。Node22.23.3。实际业务仅运行一批，两态各permission/execute/result save1次、effects.log精确一行B_RECORDER_ONCE、HTTP200两次/provider成功日志两条。正常56条、故障71条的差异含真实流chunk数量，不能解释成多执行15次。reader先正式storage.restore，再SessionRuntime/ContextStore/validateCompletedToolProjection及原operation ledger；diagnostics均空、正式配对均accepted。

| 同次身份/事实 | normal | after-write-unknown |
| --- | --- | --- |
| runId | run-cf65b8f9-baa4-497a-bac6-c47ab184eee4 | run-3c478f7a-c69e-4348-9c59-7d2b708e89d7 |
| toolCallId | chatcmpl-tool-b3eb0bf32eaa380a | chatcmpl-tool-86b94e8d1bb1d5ac |
| domain tool_result | seq40/success/exitCode0 | seq55/success/exitCode0 |
| projected result | seq42/success | seq56/isError=true/tool_execution_failed |
| projection receipt | 9251374f-8855-4127-bfad-dad0a186df4c | e01763bf-67f0-4d59-b7e2-368db7ac4682 |
| host/operation | success/completed | success/completed |

故障原execute_batch response的requestId=tool-batch-acnvyf8myaj、inReplyTo=module-call-hq7nhyz20ef，ok=false/code=AGENT_LOOP_RESULT_UNKNOWN/error.message=Commit b-recorder-result-1 is unknown or unconfirmed，outcome和final均不存在；没有改写为canonical unknown控制。原hostToolPort因此返回普通tool_execution_failed，moduleCode保留AGENT_LOOP_RESULT_UNKNOWN；M16投影的正文与durable success正文不同，错误projection另有真实runtimeCommit receipt。第二实际HTTP含唯一role=tool、同tool_call_id和该确认未知正文；正常第二HTTP含原BASH_RESULT success正文。两组最终真实SSE均组合为B_RECORDER_DONE，host单turn_completed/result success、原sidecar final completed、持久ledger terminal/completed。提示允许最终文本及toolChoice控制明确限制模型行为外推；关键反例是确认未知在边界丢失并提交确定completed，不从最终文字独自推断工具成功。

独立[复核脚本](verify-recorder-real-artifact.mjs)17206/exit0保存[复核JSON](artifacts/recorder-real-stdio-verification.json)：重新执行正式SessionRuntime/Context配对/ledger，逐字段比较原JSONL、domain call/result、permission/actual execute、原batch及response、final/host identity、两次logicalCallId与provider requestBody/HTTP精确相等、真实provider首响应callId及第二SSE正文。正式配对通过证明结构可消费，不证明domain事实与模型投影语义一致，也不结算被抹去的unknown。

三次独立复核脚本失败保留为[16735](artifacts/recorder-real-stdio-verification-attempt-1.json)、[16843](artifacts/recorder-real-stdio-verification-attempt-2.json)、[17013](artifacts/recorder-real-stdio-verification-attempt-3.json)，均为观察输出的简要记录而非raw stderr。前两次分别直接比较JSON省略的undefined/空Map；修正为JSON表示比较且显式断言native maps为空。第三次把原SSE正文作连续字符串匹配，实际B/_REC/ORDER/_DONE跨chunk；改为解析data JSON、拼接delta并精确匹配最终文本。未重发业务、未删除任何domain/identity/unknown断言。

复核确认父/SSH/readers/stdio全部不存在、临时目录已删除。本批仅B脚本/证据/六文档，沿A-RECORDER-001不新增B编号或更改相邻台账；无Gateway/SDK/ACP、跨重启实际执行、双结果部分写入、物理盘故障、trace双producer查询或owner仲裁签认。X08 blocked、UNI-03 partial、所有模块partial、五P1/一P2 open、goal active保持，不能以实际工具单副作用或provider成功关闭共同验收。

最终两脚本node --check、git diff --check通过；本地reader17716核对20份Markdown/656本地链接/106个fence标记及尾空白通过，随后仅追加本记录。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，未commit/push/deploy，原有改动保留。

## X04 Session stdio prepare 后撤销 provider 与重新注册（2026-10-18）

上批prepare后replace静默转新代，本轮[主探针](verify-prepared-consumer.mjs)增加`--unregister-prepared`，在同原native.prepare返回后调用原registry.unregister并await，再把原prepared交回默认stdio/原Loop。旧turn结束后才register新代、同Session提交新turn；没有给旧prepared预调用materialize、重试旧operation或用新turn覆盖旧终态。原Router/registry/native Qwen和委托原factory观察包装保持，显式空工具控制边界不变。该操作来自应用registry owner，不是Session拥有/关闭借用registry或自动project配置重载。

```sh
env -u NODE_OPTIONS B_PREPARED_ARTIFACT=prepared-session-stdio-generation-unregister.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs \
  --session-stdio --consumer-probe --no-cancel --replace-prepared --unregister-prepared
env -u NODE_OPTIONS B_PREPARED_VERIFICATION_ARTIFACT=prepared-session-stdio-generation-unregister-verification-v2.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-prepared-generation-artifact.mjs --unregister-prepared
```

[原始JSON](artifacts/prepared-session-stdio-generation-unregister.json)父11982/exit0、SSH11996/exit0、正式reader12040/exit0；stdio11999/12020最终退出。独立[复核脚本](verify-prepared-generation-artifact.mjs)12271/exit0的[首复核JSON](artifacts/prepared-session-stdio-generation-unregister-verification.json)断言通过但limits误用replace措辞，原样保留；仅修正文案与增加独立输出名，12516/exit0保存[修正复核JSON](artifacts/prepared-session-stdio-generation-unregister-verification-v2.json)，没有重发业务。两次均重做原SessionRuntime、Context/配对和ledger及原child/wire/HTTP/query身份核对，不把文案修正当业务修复。

旧turn prepared-stdio-normal/run-ab968a7d-9c5f-440a-a23f-53834d84356e/preparation prepared-ffhijost0s-1在generation1 prepare；unregister true、old dispose回调已调用，当前generation不存在、provider stream marker/HTTP均0，prepared before/after逐字段不变。原Loop继续尝试stream，明确得到provider_not_found/Provider audit does not exist.，wire合法failed final含AgentLoop result/messages，host记录agent_model_error/model_error，唯一turn_completed为error而非unknown。重新注册前14条正式历史已含operation failed terminal与turn_result；末尾还有metadata，不能称零写入或仅握手失败。

原child settle call.return与host response同账，status failed、coverage attempts、estimated usage11/0/11、built_in_estimate costUsd/knownCostUsd 0.0000055美元；没有provider发送/日志不等于没有本地估算账，估算不证明收费。原失败turn持久assistant序列9/content=[]、receipt 4082e85e-88eb-4f47-84ce-5a6488123ed0，与wire空assistant一致，host terminal额外moduleId按既有投影核对。此空assistant与正常完整文本分别保留，不新增B问题或认定其普遍有害。

register新代generation2后，第二turn prepared-generation-followup/run-95c6d578-5c72-4eab-aed2-4b0f9f2648ab/preparation prepared-dtcctuuzpg-1正常prepare2/stream2，new真实HTTP200一次、完整B_PREPARED_CONSUMER_OK；单assistant receipt 6dedd8fb-1788-4891-a04d-4a9096ff037a、原child settle/Loop success、ledger completed。账单completed estimated22/8/30、0.000023美元。最终36条JSONL前14条与重新注册前快照逐字段不变；正式restore/配对通过，旧operation仍failed，新operation completed。该新成功不是旧prepared代际绑定修复。

独立provider日志仅新turn完成1/pending0，完整requestBody与唯一HTTP相同。旧turn/model/message正式查询57/6/6、双producer、incomplete/reconstructable=false，reasons为provider_attempt_missing与provider_log_reference_missing；新turn61/7/7、complete/reconstructable=true/reasons=[]。旧无provider发送与trace缺口分列，不宣称丢失了本不存在的HTTP日志，也不从trace incomplete推业务terminal unknown。两轮assistant receipt均与原operation.applied对齐。

本批是实际Session/stdio的unregister明确拒绝对照；此前replace时旧prepared静默切新实现仍沿C原generation P2，B-X04-001预算物化及冷settlement/自动reload门禁不变。仅原registry owner显式操作/观察包装，同endpoint、非Gateway/SDK/ACP/跨重启或全资源树验收。独立reader确认父/SSH/两stdio/正式reader及临时目录已清理；仅B脚本/三JSON/六文档更新，无生产/测试/公共协议或相邻组改动，模块partial、X08 blocked、五P1/一P2 open、goal active保持。

最终两脚本node --check、git diff --check通过；reader12857核对20份Markdown/641本地链接/104个fence标记及尾空白，随后仅追加本记录。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，未commit/push/deploy，原有改动保留。

## X04 Session stdio 旧代清理拒绝的关闭结果传播（2026-10-18）

上一轮证明registry关闭漏等旧流，本轮在同[主探针](verify-prepared-consumer.mjs)增加`--retire-failure`：原生provider stream/fetch不变，仅old provider的dispose回调记录调用后同步抛Error/code B_OLD_PROVIDER_DISPOSE_FAILED。首真实B后replace并await原registry.dispose，在旧流continuation gate放行后直接观察原retired rejection，再重复原registry.dispose。立即为retired安装两个分支的handler，避免把探针未观察拒绝当产品故障；没有改原registry聚合/重试逻辑、Session结果、持久事件或wire。这是公开provider disposer故障注入，不是原生Qwen provider自然清理错误。

```sh
env -u NODE_OPTIONS B_PREPARED_ARTIFACT=prepared-session-stdio-retiring-failure.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs \
  --session-stdio --consumer-probe --no-cancel --retire-active --retire-failure
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-retiring-artifact.mjs --retire-failure
```

[原始JSON](artifacts/prepared-session-stdio-retiring-failure.json)父10948/exit0、SSH10964/exit0、正式reader10972/exit0；stdio身份/PID保留在原JSON并最终退出。[独立reader](verify-prepared-retiring-artifact.mjs)11070/exit0重做正式SessionRuntime、replay/ContextStore/completed pairing、ledger、wire/child消费者与provider查询核对，保存[复核JSON](artifacts/prepared-session-stdio-retiring-failure-verification.json)。没有再次请求模型；passed只表示本批故障断言成立，不是产品释放验收。

run-de78a436-26cb-44eb-9f80-461717d47915/preparation prepared-ztn6xw04iy-1，旧流old/generation1真实HTTP200一次。发布new/generation2后首次registry.dispose fulfilled时，仅new dispose回调已调用、old retired尚未settled、Session10事件/terminal0、stdio活，JSONL10条/incomplete，acquire仍按provider_not_found拒绝。放行后原old stream正常结束并释放lease，old dispose回调调用一次且抛指定错误；原retired rejected，retiredDone保持false只指未fulfilled，不表示仍pending。随后第二次registry.dispose仍fulfilled，无secondDisposeError，未再次调用old disposer。

原Session独立于该清理Promise继续交付唯一success/turn_completed与session_ended；22条正式历史前10条与关闭返回快照逐字段一致，operation ledger completed、单assistant原receipt 7b5ed45a-42b7-4a4e-808e-02678496ba1e。原child settle正常返回、Loop success/finally各一次，wire单execute/无cancel，host terminal按既有moduleId投影与原wire结果对齐。provider完成日志1/pending0、requestBody与实际HTTP一致；正式turn/model/message查询complete/reconstructable=true、双producer并关联单receipt。这些业务/追踪成功没有在本次registry关闭Promise上表达旧清理失败，不从业务success推导整个关闭已成功。

ModelInvocationProviderRegistry.ts:95-105将旧entry移出当前entries并独立返回retired；:185-202缓存整体disposePromise，只聚合当前entry；:237-249在old disposer拒绝后仍finally把entry.state置disposed。记录数组字段generation.disposed在本故障模式表示回调被调用，不表示释放成功；原retiredError是清理失败证据。首次和第二次整体关闭的fulfilled不能覆盖这个拒绝。调用方保留retired即可观察错误，不声称错误在所有入口不可查询或未处理；本轮未测registration.dispose重试、应用logger、真实网络池释放或远端状态。

沿用C现有registry.dispose漏等退役generation的P1，补B原Loop消费者/A持久/查询与C清理结果联合边，不新增B编号、修改C状态或冒充相邻签认。registry为应用装配owner，显式关闭该owner不归因于Session错误释放借用资源；非ProjectRuntimeRegistry整代invalidate、Gateway shutdown、SDK/ACP或冷恢复。本轮仅B脚本/两JSON/六文档更新，父/SSH/stdio/正式reader与临时目录经独立reader确认均已清理；模块partial、X08 blocked、五P1/一P2 open、goal active保持。

最终两脚本node --check及git diff --check通过；reader11377核对20份Markdown/631本地链接/102个fence标记及尾空白，随后仅追加本记录。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，未改生产、测试、公共协议或相邻组文件，未commit/push/deploy。

## X04 Session stdio 旧流退役与 registry dispose 返回屏障（2026-10-18）

上批覆盖prepare后替换，本轮[主探针](verify-prepared-consumer.mjs)增加`--retire-active`，补已接受旧流的释放消费者边。原Session/default source stdio CLI/委托原factory观察/Router/registry/native Qwen，首个真实文本B交付原Session后显式replace(new)，立即await原registry.dispose。旧provider包装在首text_delta yield之后等待本地continuation gate；调用dispose期间原消费者也暂缓下一次迭代，原lease仍未释放。记录返回快照后放行继续消费原submit到结束，不调用Session.abort/dispose取消业务。与上一轮generation1准备/2发送不同，本次旧调用从头至尾在generation1。

```sh
env -u NODE_OPTIONS B_PREPARED_ARTIFACT=prepared-session-stdio-retiring-dispose.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs \
  --session-stdio --consumer-probe --no-cancel --retire-active
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-retiring-artifact.mjs
```

[完整JSON](artifacts/prepared-session-stdio-retiring-dispose.json)父9824/exit0、SSH9838/exit0、正式reader9852/exit0，默认stdio9840最终退出。[独立离线复核](verify-prepared-retiring-artifact.mjs)10126/exit0重做SessionRuntime/replay/ContextStore/completed pairing和operation ledger，保存[复核JSON](artifacts/prepared-session-stdio-retiring-dispose-verification.json)，不重发模型。passed只代表反例断言成立。

run-feaa9d5d-fe5d-40ab-b70d-d943f201bed3/preparation prepared-l0hn8baqg5s-1原stream标记old/generation1、真实HTTP200一次。replace发布generation2，其retired promise尚未fulfilled；registry.dispose实际fulfilled时dispose回调仅new、旧retired=false、Session10事件/turn_completed0、stdio alive=true。独立读取原JSONL为10条、diagnostics=[]，无operation terminal/turn_result/assistant，原operation recover=incomplete。紧接着公开registry.acquire('audit')抛provider_not_found，说明本次registry已停止新路由接纳；该拒绝不证明已等待旧流排空。

放行后旧流继续到完整B_PREPARED_CONSUMER_OK，old dispose回调发生、原retired最终fulfilled，顺序为new→old。原Session唯一success turn_completed/session_ended，wire单execute/无cancel/合法completed final，原child settle call.return、Loop return success/finally各一次。最终JSONL22条，其前10条与关闭返回快照逐字段相等；正式恢复、配对及ledger completed成立，单assistant receipt 4d1e9dec-27fe-47b7-a2ef-3dcd106799d7与原wire文本及operation.applied关联。不能用最后成功回填“registry.dispose返回已drained”。

独立provider完成日志1/pending0、完整requestBody等于原HTTP body、outcome success/responseComplete=true；正式turn/model/message查询61/7/7条、双producer、complete/reconstructable=true/reasons=[]。同run:model:1账单与host response/原child消费一致，completed estimated usage11/8/19、built_in_estimate费用0.0000175美元；不称实付或冷settlement。关闭返回时没有保存provider pending快照，因此不推其当时磁盘字节或远端生成是否停止；证据限原迭代/lease、业务持久前缀及最终消费。

责任仍沿C现有P1“registry.dispose不等待已被replace/unregister移出的generation”：Registry.replace先从entries替换旧entry并单独返回retired，dispose/finishDispose只采集当前entries；原Session/stdio只是该旧流的实际消费者。registry由应用装配owner拥有，探针在这个owner上显式dispose；不是Session自行关闭借用registry，也不是ProjectRuntimeRegistry.invalidate或完整Gateway shutdown。本轮同配置/endpoint的native provider无原生dispose，观察回调不证明物理网络池/远端资源释放；受控continuation/factory markers可能改变时序，不称自然慢流。B-X04-001、C原问题、四场景/UNI及全部模块状态保持，不新增B编号或相邻签认。

独立reader确认父/SSH/stdio/正式reader均不存在、临时目录删除。仅B内脚本/两JSON/六文档更新，无生产/测试/公共协议、commit/push/deploy；模块partial、X08 blocked、五P1/一P2 open，goal active。本轮推进了“直接registry退役反例是否影响实际Session/stdio/持久终态”的证据，不将完整目标缩为该单路径。

最终两脚本node --check、git diff --check通过；reader10527核对20份Markdown/622本地链接/100个fence标记及尾空白，随后只追加本记录。当前HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，原有staged和lockfile改动保留。

## X04 Session stdio prepare 后替换 provider generation（2026-10-18）

历史generation对照只有直接public port；本轮[主探针](verify-prepared-consumer.mjs)增加`--replace-prepared`，经原createAgentSession、default source stdio CLI、委托原default factory/Loop的观察包装、原Router/registry/native provider发送真实Qwen。公开host model prepare包装先await原native.prepare，再调用原registry.replace(new)并await retired，之后才返回原prepared；未改prepared、wire或生产取消/执行策略。第二个不同turn在同Session正常prepare，作为新generation控制。两个provider使用相同原生配置和远端endpoint，包装仅标记stream/fetch/dispose；原生provider本身没有dispose方法，因此dispose标记只证明registry回调，不证明HTTP池或远端资源释放。

```sh
env -u NODE_OPTIONS B_PREPARED_ARTIFACT=prepared-session-stdio-generation-replace.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs \
  --session-stdio --consumer-probe --no-cancel --replace-prepared
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-generation-artifact.mjs
```

[原始JSON](artifacts/prepared-session-stdio-generation-replace.json)父7879/exit0、SSH7899/exit0、正式reader7942/exit0，stdio7901/7927最终退出。[独立离线复核](verify-prepared-generation-artifact.mjs)8352/exit0使用原SessionRuntime/replay/ContextStore/completed pairing及operation ledger重新核对，保存[复核JSON](artifacts/prepared-session-stdio-generation-replace-verification.json)；未重发业务请求。passed表示反例断言成立，不是replacement门禁通过。

第一轮turn prepared-stdio-normal/run-b34121c5-6a65-4345-b737-3899767bf1f5/preparation prepared-oauj8zbmp0g-1：原prepare时registry generation=1；replace后generation=2，旧retired已fulfilled/dispose(old)已调用，stream标记与HTTP均0，原prepared before/after逐字段相同。原stdio child收到合法prepare响应后继续stream/settle/Loop，实际stream标记new/generation2，唯一HTTP200由new发送。未显式拒绝，也未绑定旧实现。host prepared opaque只是原RouterDecision；wire投影为request/provider/model，不携带generation。此处generation事实来自同步探针marker/registry读取，不把日志缺字段解释为产品已记录代际来源。

第二轮turn prepared-generation-followup/run-8c89edee-e28b-4f07-929f-76567423b638/preparation prepared-lvclrzhyvol-1：prepare与stream均generation2，原生new再HTTP200一次。两轮共两个execute、无cancel、两次settle原child均call.return，原Loop均success/finally各一次。第一assistant序列17/receipt fddfb63b-e118-4108-a756-546f3e3da6f8；第二序列39/receipt 90178321-6951-486a-b0c3-f7622ba889e9。原wire与assistant消息相同，host terminal仅按既有规则添加metadata.moduleId；两operation ledger completed且各一个turn_completed。43条正式JSONL恢复与Context配对通过，不能由业务成功关闭旧prepared的代际绑定缺口。

独立provider完成日志2/pending0；每条完整requestBody与实际HTTP body逐字段一致、outcome success/HTTP200/responseComplete=true。两轮turn/model/message查询分别61/7/7条、双producer、complete/reconstructable=true/reasons=[]，operation.applied指向各自assistant原receipt。账单invocationId保持各run:model:1，原settle response/child消费一致；estimated usage分别11/8/19与31/8/39，built_in_estimate费用0.0000175/0.0000275美元。accounting attemptId与provider requestLogId未建立额外映射，不称实付或费用冷恢复；完整日志/trace不自动证明generation来源合同完成。

只读归因：routerModelInvokerAdapter.ts:35-62只保存request/provider/model/decision，:64-96才执行；ModelInvocationProviderRegistry.ts:95-105发布新代并retire旧代，:116-151在stream时acquire当前provider；RouterModelInvocationPort.ts:35-55刻意不暴露registry.dispose，registry由应用装配owner负责。AgentSessionRuntimeBundle.ts:129-145与:278-334分别装配writer/projections并只释放storage/owned scope/projections，不能把借用registry仍存活判成Session泄漏。上轮直接Session停止接纳反例与本轮prepared代际切换是不同条件；本轮未测试active retiring stream、registry.dispose漏等或整个project generation reload。

该证据沿用C现有P2“prepare与stream间替换会热换已准备invocation的实现”，B只补M11→M12→stdio消费者/持久边，不新增第七B编号或修改C状态；B-X04-001默认预算物化仍open，没有使用额外materialize预调用绕过。显式prepare包装/替换及同步factory marker可能影响时序，不称自然热更新、endpoint迁移、Gateway/SDK/ACP、冷重启或全资源树验收。独立reader确认父/SSH/两stdio/正式reader均不存在、临时目录删除；模块partial、X08 blocked、五P1/一P2 open，goal保持active。

最终两脚本node --check与git diff --check通过；文档reader8757核对20份Markdown、613个本地链接、98个fence标记及尾空白，随后仅追加本验证记录。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；本轮仅B内主探针/独立reader/两JSON/六文档变更，无生产、测试、公共协议或相邻组写入，未commit/push/deploy。

## X04 原生内存 writer 下 dispose 后再次真实执行（2026-10-18）

前批JSONL writer拒绝新输入，尚不能判断writer不关闭时原Session是否停止接纳。[主探针](verify-prepared-consumer.mjs)增加`--memory-transcript`，使用未包装的原生InMemoryTranscriptWriter，保持原Session/default source stdio CLI/default factory/Router/Qwen及显式空工具控制。首个真实delta后调用Session.dispose，继续消费原submit，等dispose fulfilled和原submit结束后，在同一Session提交不同turn；没有重建Session、替换已关闭writer或并发重叠提交。此为直接Session入口，不能推定Gateway/handle也允许相同接纳。

```sh
env -u NODE_OPTIONS B_PREPARED_ARTIFACT=prepared-session-stdio-memory-post-dispose.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs \
  --session-stdio --session-dispose --post-dispose --memory-transcript
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-memory-dispose-artifact.mjs
```

[原始JSON](artifacts/prepared-session-stdio-memory-post-dispose.json)父4914/exit0、SSH4950/exit0、正式reader5052/exit0；两次默认stdio child分别4966和5014，最终均退出。runner passed表示所观察行为符合反例断言，不是卸载门禁通过。[独立离线复核](verify-prepared-memory-dispose-artifact.mjs)5438/exit0重做原SessionRuntime、ContextStore、completed pairing与operation ledger，保存[复核JSON](artifacts/prepared-session-stdio-memory-post-dispose-verification.json)，未再次发送业务请求。

第一轮run-e2468b8b-2234-41e6-9425-16d11a718bd6在首B后dispose；返回时仍10事件/terminal0/submit未完/child4966活。原submit随后正常交付唯一aborted turn_completed和session_ended，没有closed-writer错误。内存记录14条，原operation terminal为cancelled，turn_result有原receipt；这与JSONL writer提前close导致10条incomplete不同，不能回填修复旧磁盘历史。

第二轮turn prepared-post-dispose-new/run-8316b365-4b3d-4c32-b9f5-64ebaecda9ac实际启动新child5014、第二次execute与HTTP200；wire41→107，HTTP1→2，内存记录14→36且前14条逐项不变。新输入B_POST_DISPOSE_NEW_INPUT被接受，实际HTTP messages为旧user与新user各一次、无旧部分assistant。唯一新assistant为B_PREPARED_CONSUMER_OK，序列32、receipt dec3ddc2-aec8-4a9e-a5ab-4b7aeddc0f33，与原wire消息相同；host terminal按现有规则增加metadata.moduleId。新turn唯一success/完成事件，operation ledger completed；dispose没有在此入口建立停止新接纳屏障。

两次host settle response分别为cancelled/completed，与原invocationId同一run:model:1；估算usage为11/1/12、17/8/25，费用分别0.000007和0.0000205美元，均非实际收费证明。第二次submit沿用前批调用只传turnId，未传invocationLogSink/observation；因此独立invocation磁盘只有第一轮pending1、完成0，不能声称第二轮provider审计完成或trace可重建。内存writer没有close方法；临时JSONL仅在两轮结束后由探针导出供独立reader核对，属于审计副本，不是产品持久化、冷重启或费用恢复证据。

责任边按原源码核对：AgentSession.ts:180-206重设running/controller、:289-296 abort后调用runner.dispose，没有closed admission；TurnRunner.ts:713-720设置disposed并调用可选transcript.close，disposed仅用于:728/:773标题；InMemoryTranscriptWriter.ts:36-240未提供close；AgentLoopSidecarRunner.run在client.ts:305-307只拒绝并发，:354起为新run连接。B Session/runner接纳、A writer可选关闭与D sidecar run装配需共同核定，未获得相邻owner签认。E-11的handle未调用Session.dispose仍是另一入口，不新增第七B编号或合并根因。

独立reader确认父/SSH/两stdio/正式reader均不存在、临时目录删除。仅B脚本、两份JSON和六文档更新；无生产/测试/公共协议修改。模块partial、X08 blocked、五P1/一P2 open及goal active保持。该轮已将“其他writer下是否仍无执行”的未知项推进为原生内存writer真实执行反例，完整卸载、全资源树与四场景/UNI仍未通过。

最终检查：两脚本node --check、git diff --check通过；文档reader5999核对20份Markdown/602本地链接/96个fence标记及尾空白。随后只更新本段和既有active unload矩阵行；HEAD保持44440c9fd23eacc73d0826e662f746bd28da5aa1，业务与reader进程均已终止。

## X04 dispose 后同 Session 新 turn 的接纳与持久拒绝（2026-10-18）

上批已证明dispose返回早于原submit/stdio收尾，但没有测停止新接纳。本轮[同探针](verify-prepared-consumer.mjs)新增`--post-dispose`：真实首delta后原Session.dispose、继续消费原submit到closed-writer异常，等待dispose返回，再在同Session上submit不同turn prepared-post-dispose-new。保持原source CLI/default factory、原Router/Qwen，未装factory观察或cleanup gate；没有并发提交重叠，不称Gateway/handle入口或整个project卸载。

```sh
env -u NODE_OPTIONS B_PREPARED_ARTIFACT=prepared-session-stdio-post-dispose.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs \
  --session-stdio --session-dispose --post-dispose
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-dispose-artifact.mjs --post-dispose
```

[完整JSON](artifacts/prepared-session-stdio-post-dispose.json)父2390/exit0、SSH2406/正式reader2442均exit0，stdio2414最终退出。runner passed仅表示已断言本次反例，不是产品验收通过。[独立reader](verify-prepared-dispose-artifact.mjs)2718/exit0从原JSON重做正式SessionRuntime/Context/pairing/ledger并核对事件、wire/HTTP及原文，保存[复核JSON](artifacts/prepared-session-stdio-post-dispose-verification.json)。不重复provider请求。

原turn单execute/真实HTTP200、首B后dispose返回快照仍10事件/terminal0/submit未完/stdio活；原submit随后抛Transcript writer is closed; commit was not persisted。wire原run run-c6d76703-9b55-4164-af79-73c906dafd31收到同身份cancel(session_closed)/ack及cancelled final；preparation prepared-hq4w7dz72m-1的host账成功响应保留。最终10条正式历史diagnostics=[]，无terminal/turn_result/assistant，原ledger recover=incomplete；turn46/model5双producer查询complete但不可重建/provider_log_reference_missing。此处重复原故障是为了同实例后续接纳观察，未覆盖旧失败产物。

新turn实际依次公开session_started、setup_completed、turn_started、agent_status、turn_failed；错误code=agent_transcript_error/message=Failed to record accepted input.，随后整个submit抛同closed-writer异常，没有turn_completed/session_ended。前后wire长度均41、HTTP均1，JSONL原文逐字相等，故没有新增sidecar执行/模型发送/持久事件。新输入未成为accepted_input，不等于明确Session closed拒绝：已经重设running/controller并发出前置事件，停止点是writer失败。

只读AgentSession.ts:180-206进入submitInternal即重设状态/controller，无disposed检查；dispose:289-296只在running时abort再调用runner.dispose。TurnRunner.disposed在:714设置、:728/:773用于后台标题，不是run admission guard；:292-337负责进入执行和错误归一。当前证据不支持“dispose之后新turn始终按关闭状态拒绝”，也不把本次零模型发送推广为所有writer/部署下都无后续执行；没有替换writer或进行其他输入绕过测试。

独立reader确认父/SSH/stdio/正式reader四PID均不存在、临时目录删除。旧incomplete不会由新turn失败结算。该结果仅补active unload停止接纳与UNI-05/06/07/08局部边，不新增第七B问题、不归并E-11 handle路径根因，不修改相邻台账；模块partial、X08 blocked、五P1/一P2 open与goal active保持。仅B脚本/两JSON/六文档更新，无生产/测试/协议、commit/push/deploy/memory写入。

最终reader2988核对20份Markdown/593本地链接/94个fence标记、尾空白、独立复核及新输入零HTTP/原文不变；两脚本node --check、git diff --check通过。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，现场goal active，本轮exec均结束。

## X04 dispose 原始历史的公开 resume 与新 turn 对照（2026-10-18）

97275原Session.dispose批次保留完整rawTranscript但原临时目录已清理。本轮[同探针](verify-prepared-consumer.mjs)新增`--resume-dispose`，将原JSON中的10条rawTranscript原文写入新临时createAgentProjectSessionStorage路径，再调用公开resumeAgentSession；不手工传restoredEntries，不补造terminal、不重排entry/sequence。该行为是导出历史导入后的冷恢复，不称原路径原地恢复、原存储进程重连或旧provider账单恢复。新turn复用正常观察factory/原stdio/Router/Qwen，显式空工具变换边界保持。

```sh
env -u NODE_OPTIONS B_PREPARED_ARTIFACT=prepared-session-stdio-dispose-resume-v3.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs \
  --session-stdio --consumer-probe --no-cancel --resume-dispose
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-resume-artifact.mjs
```

前置失败保留：[首JSON](artifacts/prepared-session-stdio-dispose-resume.json)父99596/exit1，新增session storage变量遮蔽外层日志storage导致TDZ ReferenceError，尚未resume/sidecar/模型；SSH99610正常退出。[v2 JSON](artifacts/prepared-session-stdio-dispose-resume-v2.json)父99769/exit1，原turn已正确拒绝但探针误将duplicate_turn_start匹配到message；实际code=duplicate_turn_start、message=Turn prepared-stdio-dispose has already started.。旧retry HTTP/wire0、10→11仅metadata。该轮未运行新turn；SSH99790退出。两失败均非生产缺陷，不覆盖原产物。

[v3完整JSON](artifacts/prepared-session-stdio-dispose-resume-v3.json)父258/exit0，SSH274/正式reader433均exit0、原source stdio389最终不存在。[独立脚本](verify-prepared-resume-artifact.mjs)reader801/exit0再次运行SessionRuntime/Context/completed pairing/ledger并核对原历史前缀和真实请求，保存[复核JSON](artifacts/prepared-session-stdio-dispose-resume-verification.json)。此复核不发送模型请求。

| 恢复/消费边 | 原v3结果 |
| --- | --- |
| 导入与admission | 原10条raw字节前缀保持；公开resume diagnostics=[]。原turn重试只yield session_started，抛SessionDomainValidationError/code duplicate_turn_start，execute/wire/HTTP均0；10→11仅一条session_metadata，不称零写入 |
| 新turn执行 | 新operation prepared-stdio-resume-dispose，run run-18a910f7-0ffa-4b66-a273-215d0db64663，request request-9c20fed7-3f25-4182-9a37-2234916ba1f1；execute1/HTTP200一次/cancel0。HTTP messages精确为原user输入加本次同文user输入，没有旧assistant B或模型重试输入 |
| 新文本/Context | 完整B_PREPARED_CONSUMER_OK，assistant seq29/receipt453618fc-c52e-43d5-b42f-c7331f259d85，单Context mutation关联同receipt；原Loop/wire messages一致，host terminal的moduleId投影单独核对 |
| 新账单 | 原child settle start/return成功同账，单completed attempt0b516aa1-06d4-495c-9c56-5ed7b1267da1、estimated22/8/30、built_in_estimate0.000023；result.usage仍{}，不是旧cancelled账恢复 |
| 正式持久 | 最终33条/diagnostics=[]、独立正式restore/Context/pairing接受。新ledger terminal/completed/success；旧run started/accepted保持，无旧turn_result/operation_terminal/assistant，ledger原身份仍incomplete |
| 新provider/trace | 新完成provider日志1/pending0，body精确实际HTTP；turn61/model7/message7双producer、complete/reconstructable=true/reasons=[]/providerLogs1。只属于新scope，不补旧provider pending/费用或完整来源mapping |

独立reader核对三轮父/SSH/正式reader/stdio全部原PID不存在、三临时root均删除。v3在submit结束后才dispose，不能据新轮清理成功否定原active dispose屏障反例。resumeAgentSession.ts:62-104走storage.restore/replay/原session装配；SessionDomainValidation.ts:115-118按已存在turnId拒绝，因此旧turn不重执行是持久admission结果，新turn成功不是旧operation reconciliation。未查旧账、未重连旧sidecar、未测Gateway/SDK/原路径native storage或跨owner并发。

仅B脚本/JSON/六文档更新，无生产/测试/公共协议/相邻组修改，无commit/push/deploy/memory写入；五P1/一P2 open、模块partial、X08 blocked及goal active保持。

最终reader1386核对20份Markdown/584本地链接/92个fence标记与尾空白、独立复核及旧operation incomplete；两脚本node --check、git diff --check通过。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，现场goal active，本轮exec均结束。

## X04 真实模型在途 Session.dispose 与持久终态屏障（2026-10-18）

此前首delta session.abort有14条正式终态，但不是主动Session释放。本轮[同探针](verify-prepared-consumer.mjs)加`--session-stdio --session-dispose`：原createAgentSession/TurnRunner、原source CLI/default factory和stdio连接、原native Router/Qwen，消费者收到首text B后调用原session.dispose并立即挂返回/拒绝监听，继续消费同一submit；无factory观察包装、无cleanup gate。显式空工具/原对象省略空tools仍保留；直接Session.dispose不等于AgentHandle.dispose/Gateway.closeSession或整个project卸载。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs \
  --session-stdio --session-dispose
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-dispose-artifact.mjs
```

[原JSON](artifacts/prepared-session-stdio-dispose.json)父97275/exit1，SSH97294/正式reader97308均exit0；原探针沿用abort预期terminal，实际读到incomplete后断言失败，原失败不覆盖。它已经完整保留wire/events/rawTranscript/disk/trace。新增[独立离线复核](verify-prepared-dispose-artifact.mjs)reader97737/exit0，不再发provider请求，从原10条重建SessionRuntime/Context/pairing和原ledger，保存[验证JSON](artifacts/prepared-session-stdio-dispose-verification.json)，sourcePassed=false/verificationPassed=true。脚本随后按实测区分dispose的incomplete反例，只做语法检查、未业务重跑。

| 同身份交接边 | 实际结果 |
| --- | --- |
| 请求/取消 | execute1/实际HTTP200一次，首B进入Session消费者；run run-731009d6-8e26-4dbc-9887-e72ba70093f4、operation prepared-stdio-dispose、request request-6f605329-2ed7-44e4-8b30-89719fd07198；原cancel reason=session_closed、ack ok |
| dispose前/返回瞬间 | 两快照均events10/terminalEvents0/submitEnded=false，原stdio97295仍活；dispose本身fulfilled，无disposeError。不称此刻资源或交付已排空 |
| 后续wire | 同run/request合法cancelled final，result aborted/aborted_streaming/usage={}；close_stream成功、settle成功response与原native账逐项相等。未观察child结算消费，不由成功response推断 |
| Session消费 | 原submit抛Transcript writer is closed; commit was not persisted；仅10事件，没有turn_completed/session_ended，未正常结束；与wire final分开 |
| 账单/provider审计 | preparation prepared-p6fctd67zul-1，单cancelled attempt5592cb2c-7671-41e6-b32b-0c58fc407c22，estimated11/1/12、built_in_estimate0.000007；完成日志0/pending1、requestBody精确HTTP、responseComplete=false |
| 原生持久 | rawTranscript逐条等于正式reader10entries/diagnostics=[]，含operation started/accepted，无operation_terminal/turn_result/assistant；独立SessionRuntime/Context/pairing接受，ledger原身份recover=incomplete，不能称恢复了cancelled |
| trace | turn46/model5，双producer、complete但reconstructable=false/provider_log_reference_missing；该分类不能证明持久业务terminal或dispose屏障 |

源码只读AgentSession.ts:289-296在running时abort(session_closed)随后await turnRunner.dispose；TurnRunner.ts:713-720先设disposed/取消标题，再close transcript及loop.dispose，没有在此等待submit。JsonlTranscriptWriter.ts:212-215先closed=true，:311-320对后续commit拒绝，因此wire terminal存在而持久terminal缺失的实测与释放顺序相符。没有取实际失败commit堆栈/每个调用内部，故不裁定所有调度下唯一失败写点；结果明确不支持“Session.dispose返回即当前turn终态已落盘”。

相邻E既有[E-11](../E/issues.md)是handle onDispose绕过Session/TurnRunner释放，本次确实直接调用Session.dispose，因此只引用释放树共同责任，不把两路径自动合并同根因或修改E状态。B本轮不增加第七个问题编号；该反例登记在X04 active unload及UNI持久/释放联合门禁，不修生产/测试/协议。也未测新submit admission、Gateway卸载、retiring provider generation、远端计算停止或旧operation协调。

独立reader97737确认父97275/SSH97294/stdio97295/正式reader97308四PID均不存在、临时目录删除；最终退出发生在继续消费/连接关闭之后，不能追溯为dispose返回时已退出。仅B脚本/JSON/六文档更新，无commit/push/deploy/memory写入；模块partial、X08 blocked、五P1/一P2 open与goal active保持。

最终reader98458核对20份Markdown/572本地链接/90个fence标记、尾空白及独立复核sourcePassed=false/recovery=incomplete；两脚本node --check、git diff --check通过。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，现场goal active，本轮exec均结束。

## X04 原 server 公告能力不兼容的真实 stdio 拒绝（2026-10-18）

前批身份不符在hello即停，没有运行capabilities校验。本轮[同探针](verify-model-startup.mjs)新增`--capability-suite`：临时entry导入原AgentLoopSidecarServer和原default factory，通过公开options.capabilities分别配置execute disabled、仅batch profile、agentLoopPlugins=1；其他binding/capabilitiesVersion/observation/receipts与默认值一致。原factory外包仅写入调用marker后委托原实现。由于source CLI没有capabilities配置入口，本批不是原CLI默认配置，未改生产文件、未篡改传输帧或伪造响应。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-model-startup.mjs --capability-suite
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-model-startup-artifact.mjs --capability-suite
```

[原JSON](artifacts/model-startup-capabilities.json)父94649/exit0；[独立reader](verify-model-startup-artifact.mjs)94767/exit0从原JSON重新执行SessionRuntime/Context/completed pairing，保存[独立JSON](artifacts/model-startup-capabilities-verification.json)。三组都只有真实hello/capabilities请求和响应共四帧，响应inReplyTo/原moduleId/binding和所配置公告逐项核对。没有execute、module_call、原execution factory marker、模型prepare/stream或HTTP请求；无远端provider成功/失败推断。

| 原server公告 | 原client拒绝原文 | 直接child/持久结果 |
| --- | --- | --- |
| execute enabled=false，profile仍streaming | Sidecar does not advertise a streaming execute capability. | child94666退出；6entries/diagnostics=[]，独立恢复accepted |
| execute enabled=true，仅profile=batch | 同上；证明启用但无streaming也拒绝 | child94675退出；6entries/独立恢复accepted |
| streaming execute合法，agentLoopPlugins=1 | Sidecar does not support AgentLoop plugins v1/minimal defaults; upgrade the sidecar. | child94682退出；6entries/独立恢复accepted |

每组唯一turn_failed和turn_completed，result type=error/stopReason=model_error/turns0，errors code=agent_invalid_state且message精确保留上表。原turn_result等于消费者result；accepted_input已持久，故不是零写入。每组6条与前批相同类型，无agent_loop_operation_started/assistant或accepted operation，不能填cancelled、result_unknown或wire final。factory marker缺失只对本次原执行入口有意义，不证明所有插件/全模块均未初始化。

只读agentLoopSidecarServer.ts:94-103接收options，:685-686取公告，默认能力:812-826供字段基准；client.ts:815-865先核对handshake binding，再检查streaming execute和plugins=2。该批真实连接证明原client按所公告能力拒绝，不是fixture直接抛预置错误。临时entry、显式公告和本地HTTP tripwire均为审计控制；没有测试默认CLI可配置这些值、完整激活资源回滚、routing缺失诊断、其他版本迁移、Gateway/SDK或所有四场景共同验收。

独立reader94767验证父及三stdio PID均不存在、临时root删除；仅B两脚本扩展/两JSON及六文档更新，无生产/测试/公共协议/相邻组修改，无commit/push/deploy/memory写入。startup矩阵将这些不兼容分支从“完全未运行”改为已有局部拒绝证据，完整门禁仍partial；X08 blocked、五P1/一P2 open及goal active保持。

最终reader95642核对20份Markdown/561本地链接/88个fence标记、尾空白、三组hello/capabilities同binding及独立复核记录；加强binding断言后仅离线检查，未重跑业务。两脚本node --check、git diff --check通过；HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，现场goal active，本轮exec均结束。

## X04 必需模型端口缺失与真实 stdio 身份拒绝（2026-10-18）

前两轮正常/取消对照不覆盖startup故障。本轮[新探针](verify-model-startup.mjs)使用原createAgentSession和createAgentLoopSidecarRuntimeFactory，分别在factory输入的sidecarModules副本移除必需model、保留model却移除execution，第三组保持完整原模块但配置expectedModuleId与原default source stdio身份不符。前两组是JavaScript绕过必需类型约束的显式故障注入，不称用户配置自然缺失；第三组使用生产expectedModuleId选项，未篡改真实hello响应。HTTP仅本地tripwire，无真实远端provider调用；无模型输出/费用fixture成功证据。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-model-startup.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-model-startup-artifact.mjs
```

[完整原JSON](artifacts/model-startup.json)父93433/exit0，三组共享tripwire HTTP0；[独立复核脚本](verify-model-startup-artifact.mjs)reader93686/exit0再次从原artifact运行SessionRuntime/Context/completed pairing并验证精确错误、消息与wire，结果保存在[独立JSON](artifacts/model-startup-verification.json)。独立复核不启动模型、连接或改写原产物。

| 故障输入 | 实际停止点/可观察结果 | 原Session持久结果 |
| --- | --- | --- |
| missing-model | 原factory输入有model，审计副本删除后原runner读取bindTurn抛Cannot read properties of undefined；connect0/wire0 | 唯一turn_failed及turn_completed，agent_invalid_state/model_error、turns0；6entries/diagnostics=[] |
| missing-execution | 原model副本的execution设undefined，原accounting绑定prepare时同类TypeError；connect0/wire0 | 同上，错误正文精确保留reading 'prepare'；6entries |
| identity-mismatch | 原stdio child93443，实际hello response.moduleId=pilotdeck-agent-loop，配置要求b-required-other-implementation；client立即明确身份错误。仅hello request/response两帧，无capabilities/execute/module_call | 同上，明确identity/configured implementation错误保留；6entries |

三组模型prepare/stream调用0、HTTP0、无assistant；用户输入已accepted并持久，不称零写入。各6条为turn_started/accepted_input/session_metadata/agent_status_message/turn_result/session_metadata，独立正式恢复accepted，原turn_result逐项等于Session事件result；均无agent_loop_operation_started，所以没有accepted operation、wire final或可称cancelled/unknown的ledger。startup拒绝在operation开始之前，与此前factory failed final后unknown分支分开。

只读依据为agentLoopSidecarClient.ts:321-348先取model.bindTurn并创建dispatcher、:815-832在hello阶段校验expectedModuleId；sidecarDefaultModuleDispatcher.ts:65与accountingModelInvokerPort.ts:15把execution.prepare绑定。缺失端口当前是原TypeError经Session转agent_invalid_state，不是结构化“必需能力缺失”诊断；身份拒绝发生在capabilities前，本批没有测试advertised streaming execute或plugins版本不兼容。审计仅确认这些输入执行前停住/原错误交付/直接child清理，未证明全部装配资源回滚、配置schema激活拒绝、routing能力缺失、Gateway/SDK或全部四场景共同验收。

独立reader93686确认父93433/stdio93443均不存在，临时root删除。仅B新增两脚本/两JSON及六文档更新，无生产/测试/公共协议/相邻组修改，无commit/push/deploy/memory写入；未新增或关闭问题，模块partial、X08 blocked、五P1/一P2 open与goal active保持。

最终reader94012核对20份Markdown/551本地链接/86个fence标记与尾空白、独立复核结果和reader退出；两脚本node --check、git diff --check通过。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，现场goal active；本轮exec均已结束。

## X04 stdio 同观察包装的正常结算与正式恢复对照（2026-10-18）

前批child结算拒绝后，本轮[同一探针](verify-prepared-consumer.mjs)新增`--no-cancel`，复用原临时factory的callModule/loop.run观察包装，唯一业务模式差异是不在首delta调用session.abort。仍为source CLI/default factory内部装配、原Session/TurnRunner/Router/Qwen、显式空工具与同对象省略空tools；同步marker可能改变调度，不宣称未包装默认factory或生产Gateway/发行包验收。

```sh
env -u NODE_OPTIONS B_PREPARED_ARTIFACT=prepared-session-stdio-consumer-normal-v2.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs \
  --session-stdio --consumer-probe --no-cancel
```

两次探针失败分别保留，不能称上述runner exit0：父91639/exit1的[原JSON](artifacts/prepared-session-stdio-consumer-normal.json)业务已结束，但reader91683用console.log后立即process.exit导致输出在65536字符截断，父解析报Unterminated string；没有完整disk产物，不能按完整恢复验收。改为独立reader用exclusive writeFile写完整临时JSON后父读取，第二次父91891/exit1的[v2原JSON](artifacts/prepared-session-stdio-consumer-normal-v2.json)已保留全部正式disk/trace，但错误期待wire result与host ledger逐项相等，实际只有host finalMessage.metadata增加moduleId。只读agentLoopSidecarClient.ts:1560-1584确认projectTerminal/projectTerminalMessage的宿主归属投影；不是模型正文变化或新生产缺陷。

本轮改正比较，并用[独立离线复核脚本](verify-prepared-normal-artifact.mjs)直接读取v2全部原数据，未再发provider请求。[复核JSON](artifacts/prepared-session-stdio-consumer-normal-verification.json)reader92183/exit0，明确sourcePassed=false、verificationPassed=true，未覆盖/回写原失败。原v2父91891、SSH91905、正式reader91946及stdio91939均已退出；两轮完整process PID和临时目录均复核不存在。离线脚本exclusive输出，复跑需另设输出路径或名称，不覆盖已有复核结果。

| 同wrapper边 | 正常v2及离线验证 | 前轮取消89723 |
| --- | --- | --- |
| 身份/请求 | 单execute/HTTP200、cancel0；preparation prepared-xjana4lldn-1，run run-0164c1dd-61d3-4c4b-b01f-57ddc66da521，request request-a5482efe-c3a3-4eb6-82cb-ec3c0297fe74 | 单execute/HTTP200，首B后原cancel；独立run/preparation，不能当同operation重试 |
| 原child模块消费 | marker33→34 settle start/return、aborted=false，返回值逐项等于wire成功response/host账；零call.reject/close_stream | settle start/reject、aborted=true/SidecarAbortError；host仍成功response，close也拒绝 |
| 原Loop/wire | marker39正常return success、messages=user+完整assistant，finally一次；原result/messages逐项等于wire final | aborted/aborted_streaming、messages仅user、零assistant |
| 本地账 | 原native settle一次，单completed attempt4aafd923-a551-4b1f-9376-6cf293c078d7，estimated11/8/19、built_in_estimate0.0000175；result.usage仍{} | 单cancelled estimated11/1/12、0.000007；不混为provider usage或实际实付 |
| 消息/Context | 完整B_PREPARED_CONSUMER_OK，单assistant seq18/receipt8ae78984-72b6-431e-86b2-9a4ca8ad4d30，M06.assistant单mutation revision0→1，value等于原disk/wire消息 | 无assistant receipt/Context mutation；持久known cancelled可恢复 |
| 正式持久恢复 | 22entries/diagnostics=[]；独立SessionRuntime/Context/pairing accepted、ledger terminal/completed/success；host terminal增加moduleId=pilotdeck-agent-loop，除此与wire原result一致 | 14entries正式恢复accepted、terminal/cancelled/aborted |
| provider审计 | 完成日志1/pending0、success/responseComplete=true，原responseBody有DONE；原requestBody精确等于HTTP | 完成日志0/pending1/responseComplete=false |
| 正式trace查询 | turn61/model7/message7，双producer、eventID唯一，三者complete/reconstructable=true/reasons=[]/providerLogs1；model/message records逐项相等 | turn47/model5均complete但不可重建/provider_log_reference_missing |

正常轮provider requestLogId a6e679c3-492b-4e87-82f1-7d4d12b5b517、requestId15c13a42-c028-4560-b013-d796da608ea0、attempt1均与provider.attempt.started精确对应；accounting attemptId与requestLogId不同，不凭相邻记录伪造直接映射。原assistant entry8b8fe08e-638b-4096-92a9-f9ab3bfd9b8c、Context新增message1fdd62c5-031d-4861-983e-da9b5c04a2ef及operation7d7adf5c-63ae-4aaf-8267-ac29d616796b由同receipt关联。正常冷query的reconstructable=true是当前TraceStore分类，并不证明opaque/plugin逐字段来源mapping或canonical tools=[]到实际省略字段的来源；本轮没有替代旧B-X04-001预算物化路径，也没有执行持久账单cold settlement。

该对照证明观察包装下正常返回可贯通模型/账单原调用/文本提交/正式恢复，降低“所有包装都会拒绝结算”的解释空间；取消cause的内部assembler/pending仍未直接测量，不据两组结果裁定所有调度下的唯一根因。只补真实正常对照与UNI-02/03/05/06/08局部消费证据，未运行startup缺失、runtime断连、active unload、replacement或相邻签认。仅B脚本/JSON/六文档更新，生产/测试/公共协议/相邻组未改，无commit/push/deploy/memory写入；模块partial、X08 blocked、五P1/一P2 open与goal active保持。

最终reader92601核对20份Markdown/541本地链接/84个fence标记、尾空白、独立复核记录与原失败保留；两脚本node --check、git diff --check通过。现场goal active，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；本轮全部exec均结束。

## X04 stdio 取消后的原 callModule 拒绝与 Loop 返回（2026-10-18）

上一组未包装default factory的wire只有host成功账单response，不能据此证明child消费。本轮[探针](verify-prepared-consumer.mjs)新增`--session-stdio --consumer-probe`：source CLI加载临时factory，内部调用原default factory，只包装原input.callModule的start/return/reject及原loop.run的yield*返回/异常/finally。结果、异常及generator协议均原样传播，同步append marker可能影响调度；该诊断批次不称未修改factory基线，也不把本批内部观察追溯为上一批已测事实。空工具/同对象省略空tools、原Session首delta调用abort及真实Router/Qwen路径保持。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs \
  --session-stdio --consumer-probe
```

[完整JSON](artifacts/prepared-session-stdio-consumer.json)父89723/exit0，SSH89741/正式reader89757均exit0，原stdio child89748在连接关闭后不存在。实际HTTP200/execute各一次、Session收到首文本B再cancel；run run-5f2f5da5-697a-4b5f-ab19-3f06e2a50d83，operation prepared-stdio-abort，request request-e9bff275-f750-4125-92bc-482c4eeb2dae；全程同preparation prepared-ftgnswl1co-1、logicalCallId为原run:model:1。

| 原child单进程序列 | 原调用结果及host对应事实 |
| --- | --- |
| marker15→16 | stream_next在signal未取消时返回原text_delta B；实际Session消费者也收到B |
| marker17→18 | 下一stream_next从aborted=false开始，以aborted=true/SidecarAbortError拒绝 |
| marker19→20 | close_stream在aborted=true开始且原call拒绝；host wire仍收到该请求并发送ok:true |
| marker21→22 | settle_invocation同ID/aborted=true，以SidecarAbortError拒绝，没有call.return；host仍发送ok:true及原native账 |
| marker23→24 | 原loop.run正常返回aborted/aborted_streaming/usage={}，messages只有原user、无finalMessage，随后finally一次 |

host原native settle一次，单cancelled attempt d0829cee-406b-4220-830c-7986bbfb39e9，estimated11/1/12、built_in_estimate0.000007；wire response accounting逐项等于原账。child marker直接证明本批该await拒绝，不能再把host response描述为“原Loop采纳了账单”。marker仅单child内有序、wire仅host连接观测有序，二者以operation/preparation/logicalCall身份关联，不合成统一时钟，也未直接读取server pending Map。

只读源码解释该交接：agentLoopSidecarServer.ts:312-317给factory的callModule统一绑定controller.signal；:486-514在signal已取消时删除pending并reject，但仍sendForStream。hostModelInvokerPort.ts:149-165及stream finally的close_stream没有传call级abortSignal，仍无法避开server外层绑定。accountingModelInvokerPort.ts:51-80先查delegate结算再保存snapshot，原settle拒绝不能生成该native snapshot；AgentLoop.ts:266-274在处理assembled取消文本之前先await结算，:154-166的外层取消catch则completeAborted。实测返回与此路径相符；本批没有直接观察assembler或catch内部，故不把源码解释升级为所有调度下正文差异的唯一原因，也不新建“取消丢正文”B编号。

Session仍12事件/唯一turn_completed；14条原JSONL diagnostics=[]，operation terminal seq11 cancelled、turn_result seq13 aborted及result receipt a4aef0c3-4af2-477d-b217-2454365e41f0。正式独立SessionRuntime restore/Context/completed pairing accepted，ledger terminal/cancelled/aborted、零assistant。turn47/model5查询各双producer，complete但reconstructable=false/provider_log_reference_missing、完成provider日志0/pending1；requestLogId a6d867bc-21f2-445a-b4fc-0d229e07ea97的原body精确等于HTTP，responseComplete=false。原Loop返回、wire final、持久result逐项相等不补费用消费者或provider日志终态。

独立reader89866核对markers、wire账、原Loop/final/ledger、14entries和trace；父/SSH/stdio/reader四PID均不存在、临时目录删除。随后为同ID/reject加入加强断言，只做语法和原artifact复核，不重发业务请求。本批沿C signal/settlement及D server取消绑定责任，仅更新B脚本/JSON/六文档；无生产/测试/公共协议/相邻组修改，无commit/push/deploy/memory写入。未测正常同wrapper对照、恢复执行、Gateway/SDK、远端停止或持久账恢复；模块partial、X08 blocked、五P1/一P2 open，goal active保持。

最终reader91122复核同ID的close/settle拒绝、host原账、Loop/final/ledger相等、14条恢复、provider pending与双producer查询及进程/临时目录清理；20份Markdown/531本地链接/82个fence标记和尾空白通过。node --check、git diff --check通过，现场goal仍active；未重复业务请求。

## X04 默认 stdio 首 delta 取消的双 producer 与持久终态（2026-10-18）

新增[探针](verify-prepared-consumer.mjs)`--session-stdio`：真实AgentSession/TurnRunner、原createAgentLoopSidecarRuntimeFactory和createStdioAgentLoopSidecarConnectionFactory启动source CLI/default factory；host原生Router/registry/Qwen。原Session消费者收到首text delta后调用session.abort，不加cleanup gate、不替换factory、不改capabilities；connection包装只旁录原send/receive并委托原close。显式空工具配置、原对象上省略空tools字段仍是审计控制，不称默认完整工具装配；source/tsx不是发行包或Gateway HTTP/SDK验收。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs --session-stdio
```

[完整JSON](artifacts/prepared-session-stdio.json)父87246/exit0，SSH87281、独立reader87319均exit0；实际stdio child87306在原连接关闭后不存在。仅一个execute/实际HTTP200，首text B交给宿主消费者后发送原cancel；run为run-4ecc0f1d-b565-458f-ad86-ca1b20db8093，operation prepared-stdio-abort，request request-d630e0b9-832d-48fc-9f13-2b2d81a89de0。cancel ack ok、合法cancelled final及持久ledger共享原身份，未重execute或伪造unknown。

| 同链事实 | 实际结果与消费者边界 |
| --- | --- |
| 模型与账单 | HTTP200一次；原native settle一次，单attempt cb2003e0-2b0a-40c6-b4e5-b649bcd34c91，cancelled/estimated11/1/12、built_in_estimate0.000007；stdio settle响应ok且accounting逐项等于host账，不证明子进程已消费或持久账恢复 |
| 原wire | cancel之后另一个stream_next收到HOST_MODULE_FAILED/原取消reason；随后close_stream成功、settle请求/成功响应、observation ended、cancelled final均保留。旁录顺序是host connection观测顺序，未取server pending内部时钟，不直接裁定哪一竞态造成文本差异 |
| Session终态 | 客户端12事件、唯一turn_completed aborted/aborted_streaming/usage={}；没有assistant_message或finalMessage。与直接Loop abort曾保存B的receipt分别登记，不能把前组行为推广到stdio |
| 原生持久 | 14entries/diagnostics=[]，operation terminal seq11 cancelled、turn_result seq13 aborted且有原result receipt086cd4b5-3360-4fb2-b70c-9761a259f6c9；独立SessionRuntime restore/Context/completed pairing accepted、ledger terminal/cancelled/aborted，messages只有原user |
| provider审计 | 完成日志0/pending1；requestLogId594c2868-fa65-4651-8a2f-b26b17446127的requestBody精确实际HTTP，responseComplete=false/无responseBody。pending初值success不作为完成事实，本地账不填补审计终态 |
| 正式trace冷查询 | turn47/model5记录，各有host和sidecar两个producer；turn各producer started/ended齐、eventId无重复，Context initial rev0/零mutation。均complete但reconstructable=false、provider_log_reference_missing，providerLogs0；provider started的原requestLogId/requestId/attempt精确对应pending |

本次将M05/M11/M12/M16与M17/M19/M20接到真实默认source stdio及双producer同sink。已知cancelled属于业务终态；没有部分文本receipt仍可合法恢复，不能从此自动登记“取消丢正文”的新B缺陷，也不将成功账单response当原Loop已采纳账单/费用正确交付。没有原operation重试、新turn、Gateway/SDK、旧账冷查询或远端计算停止证据；不是全资源树active unload。B-X04-001物化绑定、C early-close审计/generation/账恢复、D/E原终态/释放责任均不关闭。

独立reader87716核对execute/cancel/final身份、ack、原账单response、14条正式恢复、零assistant、双producer/缺口及pending对应；父/SSH/stdio/reader四PID均不存在，临时目录删除。加强断言随后加入脚本，仅语法检查、不重跑业务。仅B脚本/JSON/六文档更新，无生产/测试/公共协议/相邻改动、commit/push/deploy/memory写入；模块partial、X08 blocked、五P1/一P2 open及goal active保持。

最终reader88192核对20份Markdown/524本地链接/80个fence标记及尾空白，node --check和git diff --check通过；HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，现场goal active，本轮exec均已结束。

## X04 关闭与取消后的正式 trace 消费和 Context 收据（2026-10-18）

上一组只读原生provider pending/文本JSONL，本轮[探针](verify-prepared-consumer.mjs)加`--trace`，将同一真实Loop的RuntimeObservation接入原生snapshot JsonlRuntimeTraceSink，与invocation sink共用storage root。显式retain/release一个producer，并在结束后flush；独立reader使用正式queryRuntimeTrace按显式workspace/session/turn、modelCall及abort新messageId查询。不是自建trace解释器，不增加第二producer或补造provider完成记录；受控cleanup gate/省略空tools及直接bridge边界沿前组保留。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs --loop-close --trace
```

[完整JSON](artifacts/prepared-loop-close-trace.json)父84878/exit0，SSH84894、正式冷reader84973均exit0。两组各真实HTTP200一次，首text B；同preparation的本地账单cancelled/estimated11/1/12、built_in_estimate0.000007，重复查询相等；return仍无terminal/文本提交，abort仍唯一aborted及单文本receipt。本组独立输出不追溯给此前无trace批次。

| 正式查询 | 记录数/业务关联 | 完整性与缺口 |
| --- | --- | --- |
| close turn / modelCall | 18 / 5；Context initial revision0、单canonical、单provider.attempt.started；无mutation/loop.finished | 均complete、reconstructable=false、reasons仅provider_log_reference_missing、providerLogs0 |
| abort turn / modelCall / message | 25 / 7 / 7；单mutation revision0→1，modelCall/message返回记录逐项相等 | 三查询同样complete而不可重建，保留provider日志缺口；无跨scope合并 |

两turn查询各有唯一producer.started/ended，eventId无重复；producer结束只证明本次显式记录链结束。正式query的complete为其integrity分类，不能据此称模型响应/费用/业务drain完整。独立pending各一条，provider.attempt.started的requestLogId/requestId/attempt与原pending精确相等；pending requestBody等于实际HTTP body，但responseComplete=false/无responseBody、完成日志0。TraceStore.ts:185-200只从invocations.jsonl关联provider，:250-256把provider_log_reference_missing保留在reasons/reconstructable但排除于integrityReasons，因此本组不是丢失缺口的虚假reconstructable，也不新建B问题。

abort receipt为b0870bfe-a098-45f1-91ca-6d6d7bc017bf，entry c2791ce4-6807-46de-9afc-c7d85c83229d；Context mutation的commitReceiptId和operationId cd4e365d-b2f1-47db-be19-4d0025e848d6精确对应原持久receipt，actor=M16.aborted-response，afterRevision1的新增messageId53fa285a-9b09-4c39-9ed8-65eb4bd62e61及value等于原assistant JSONL/finalMessage。canonical仍revision0/user source；文本B是流中部分内容而非完整模型答案。canonical tools=[]与实际HTTP省略空tools是显式审计wrapper变换，本组没有证明该字段来源mapping或关闭C opaque来源问题。

独立reader85354核对五查询的分类/record identity、原pending与provider关联、abort receipt/Context/value及close零mutation；父/SSH/reader三PID均不存在，临时目录删除。追加正式查询加强断言到脚本后仅做语法检查，不重复业务。该批补M05/M11/M16→M19/M20消费以及UNI-02/03/05/06/08局部事实；单producer的Context/request/provider引用不是双producer查询，也没有SDK/CLI、stdio/TCP、Session ledger冷恢复或生产Gateway卸载。C early-close审计/settlement与E查询owner仅引用、不签认或修改相邻台账；模块partial、X08 blocked、五P1/一P2 open及goal active保持，仅B更新，无commit/push/deploy/memory写入。

最终reader85941核对20份Markdown/517本地链接/78个fence标记配对及尾空白，node --check、git diff --check通过；HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，现场goal active，本轮exec均已结束。

## X04 完整 Loop 首 delta 后 return 与 abort 的账单和持久边（2026-10-18）

[同一探针](verify-prepared-consumer.mjs)新增`--loop-close`：生产AgentLoop/createSidecarAgentTurnCapabilities→公开host port→原生dispatcher/Router/native Qwen，各组在首个实际text delta后分别return外层iterator或abort原signal。模型delegate只省略空tools字段，并在原native stream的finally完成后加入受控cleanup gate；不复制host prepared来代理stream，不替换模型事件或账单。gate观测的是本地消费/关闭等待，不证明远端仍计算、自然网络延迟或实际Gateway active unload。无stdio/TCP sidecar、Session/domain recorder、SDK、Context trace查询或跨重启业务恢复。

```sh
env -u NODE_OPTIONS B_PREPARED_ARTIFACT=prepared-loop-close-v3.json \
  node --import tsx docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs --loop-close
```

失败历史保留：81661实际HTTP400（tools空数组被服务拒绝），尚无text delta却进入原探针finally gate导致自身等待；原生日志存为[input-failure.jsonl](artifacts/prepared-loop-close-input-failure.jsonl)，核对命令归属后人工SIGTERM父81661/SSH81675，父exit143，临时目录删除。修正为省略空tools且只有见text才等待后，83132/exit1的[首份JSON](artifacts/prepared-loop-close.json)错误期待delegate settlement0，实际capability accounting wrapper在finally查询一次；83522/exit1的[v2 JSON](artifacts/prepared-loop-close-v2.json)又错误期待零写入也有transcript文件，实际reader给transcript_missing。两次断言失败不登记为生产缺陷，原结果不覆盖。

[v3完整JSON](artifacts/prepared-loop-close-v3.json)父83631/exit0，SSH83648和独立reader83673均exit0。两组各真实HTTP200一次、首文本均为B；prepare/stream/close/settle保持各自同preparationId。cleanup gate已进入时，两组ending都未完成、delegate settlement0，直接原port查询均must be closed；释放后才结束，说明所测consumer等待该清理点。

| 边 | return组 | abort组 |
| --- | --- | --- |
| preparation | prepared-iw7hmwrxcwn-1 | prepared-emuj3ytvo9i-1 |
| Loop/消费者 | iterator结束done=true；仅4个启动/model事件，无turn_completed，不能声称取消终态已交付 | 7事件，含assistant_message/agent_status及唯一turn_completed aborted；stopReason aborted_streaming |
| delegate与账单 | capability accounting wrapper清理时settle1；结束后直接查询/重复查询相等 | wrapper settle1；后续Loop查询wrapper缓存，直接原port/重复查询同账 |
| 本地账 | 单cancelled attempt fc7afd47-77aa-469c-bafd-0b64552c05b6 | 单cancelled attempt 84c9a4b3-9ea9-462e-9075-febfd7156f05 |
| 文本持久 | commitMessage0/receipt0/entries0，文件未创建，reader transcript_missing | 单assistant_message文本B，receipt5c66b2b0-a2bf-4843-82f0-d27990f9d7a7、entry0bd44d79-1e0c-49e8-982a-e26d0226a8b5，正式reader diagnostics=[]，与Loop finalMessage逐项相等 |

两账均estimated usage11/1/12、built_in_estimate knownCostUsd0.000007；abort result.usage={}，与本地estimated账分列，不伪造provider usage或精确实付。独立reader完成日志0、pending2：各logicalCallId唯一pending requestBody精确等于实际HTTP body，responseComplete=false、responseBody缺失。pending里outcome初值success不是已完成provider成功；本地cancelled账/Loop aborted与provider审计终态未落盘可以并存，沿用C既有early-close审计/恢复缺口，不增B编号或从raw pending生成权威终态。

只读核对createSidecarAgentTurnCapabilities.ts:142再包accounting；accountingModelInvokerPort.ts:43-80关闭delegate后才settle并保留本地snapshot；AgentLoop.ts:175-196、266-274分别处理generator清理/正常流返回后settle；streamModelResponse.ts:35-57转发/组装，completeAbortedResponse.ts:25-38保存安全文本后aborted。所测close与signal abort入口不同，不能把外层return无terminal当完整Gateway未交付；持久文件只由明确commitMessage回调写入，未装Session turn_result/operation ledger，不声称整段正式domain restore通过。

独立reader83886复核所有断言、pending原body/缺响应、abort原receipt与finalMessage、close缺文件和两个失败轮；九个父/SSH/reader PID均不存在，各临时目录删除。pending/receipt加强断言随后加入脚本且语法核对，未再发送provider请求。补四场景active unload的Loop消费局部前置条件及UNI-03/05/06/07/08，不覆盖整个资源树、generation或生产卸载；全部模块partial、X08 blocked、五P1/一P2 open，goal active保持。仅B修改，无commit/push/deploy/memory写入。

最终reader84473检查20份Markdown、510本地链接、76个fence标记配对/尾空白通过；node --check和git diff --check通过。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，现场goal active；无仍运行的本轮exec会话。

## X04 复制 prepared 的 stream 与账单消费者边（2026-10-18）

默认sidecar反例已确认预算materialize绑定失败，但HTTP成功没有单独证明后续stream/settle身份。本轮新增[公开端口探针](verify-prepared-consumer.mjs)，每组新建原生dispatcher/Router/registry，同端口依次prepare、materialize、stream_next、settle_invocation；通过jinan40 SSH连接真实Qwen3.5-27B。未改生产适配器，不注入模型事件或账单；未接AgentLoop、sidecar传输、Context、Gateway或session恢复。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-prepared-consumer.mjs
```

[完整JSON](artifacts/prepared-consumer.json)父78497/exit0，SSH78512、独立日志reader78526均exit0。materialize失败由探针捕获后继续stream是显式审计顺序，不替代默认Loop控制逻辑证据。

| prepared输入 | materialize | stream与账单 | 独立provider日志 |
| --- | --- | --- | --- |
| 原对象 | 原生materializer一次并返回 | prepare/stream/两次settle同ID `prepared-syerjeenj3-1`；真实HTTP200、message_end、completed单attempt，重复账单相等 | `prepared-call-original`唯一success，完整requestBody等于实际HTTP body |
| `{...original}` | INVALID_MODEL_RESPONSE绑定错误，module call前失败 | symbol保留；prepare/stream/两次settle同ID `prepared-7lywqy0insv-1`；仍真实HTTP200、message_end、completed单attempt，重复账单相等 | `prepared-call-spread`唯一success，完整requestBody等于实际HTTP body |
| `structuredClone(original)` | 同一绑定错误，未调用materializer | symbol由0变1；stream新ID `prepared-bbi15xk75y5-2` 与prepare的 `prepared-symtpgcn1d9-1` 不同；宿主拒绝unknown preparation，close_stream返回closed，settle拒绝unknown settlement | HTTP0、events0、该logicalCallId日志0 |

两个真实请求均返回B_PREPARED_CONSUMER_OK；账单coverage=attempts，各一个completed，usageSource=estimated、costSource=built_in_estimate、knownCostUsd=0.0000175。模型成功不代表provider报告usage/费用或精确计费；账单attemptId与invocation requestLogId不同，本轮按logicalCallId及完整HTTP body核对，没有证明两字段直接映射。两次settle未增加HTTP或日志。

只读源核对：hostModelInvokerPort.ts:78,119-123的materialize同时要求identity和原对象WeakMap context；:149-178的settle/stream只读identity，stream缺失时生成新ID；:250-266将symbol设为enumerable并优先读取。sidecarDefaultModuleDispatcher.ts:69-98,124-164按同ID取prepared、更新当前request、拉取stream及缓存settlement。AgentLoopRequestPreparation.ts:54-66实际浅复制，LoopPluginRuntime.ts:364-366的插件视图structuredClone用于只读视图。本轮clone直接stream是控制组，未证明默认Loop把插件视图当stream输入；不能泛化为默认模型执行失败，也不能以浅复制stream成功关闭B-X04-001预算物化失败。

独立reader78846核对原始JSON三组ID/HTTP/日志/重复账单，父/SSH/reader三PID均不存在、临时目录删除。本批补X04和UNI-05/06/08身份消费局部事实，无取消/断连/替换、真实超预算、Context投影或共同owner签认。仅B脚本/JSON/六文档，无生产/测试/公共协议/相邻修改或commit/push/部署；六项问题不新增不关闭，模块partial、X08 blocked、五P1/一P2 open、goal active保持。

最终reader79519独立复核真实回复文本、完整HTTP body、estimated账单和三态调用身份；20份Markdown/492本地链接/74个fence标记配对、尾空白及git diff --check通过，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1。成功后脚本输出改为exclusive create以防覆盖旧产物；复跑需设置新的B_PREPARED_ARTIFACT文件名，未重复业务请求。

后续按当前module-responsibilities四场景维护门和UNI-01–08原规则补[X04逐项矩阵](joint-verification.md#x04-四场景证据对应)：三态正常消费不充作startup failure/replacement，正常finally不充作active unload，历史76623额外TCP物化/68585代际对照分别引用而未重跑。另读dispatcher:227-232确认dispose清除preparations/modelStreams/settled并等待原iterator，不能从终态清理推导在途drain；C当前来源、generation、signal及settlement身份/冷恢复责任仅引用、不签认或改状态。该矩阵补审核判定精度，不新增行为通过项。

矩阵追加后reader80490检查20份Markdown/500本地链接/74个fence标记及四场景/八项UNI行均通过，git diff --check通过；未新增provider请求或重跑旧成功组，goal继续active。

## Sidecar 退出后的插件普通子进程与人工清理边界（2026-10-18）

上一批SIGTERM/SIGKILL只观察直接stdio child及其自身listener，未验证后代。本轮[主探针](verify-gateway-plugin-startup.mjs)增加`--descendant`，要求late-dispose/withhold-create/wire；临时second插件在create中用Node spawn启动普通非detached子进程，stdio=ignore并unref，子进程持有独立本地TCP listener。spawn未走产品工具/SessionExecutionProvider或资源注册Port；这是插件直接获取OS资源的受控边界，不是内置工具、Linux/nsjail或任意执行world的进程树验收。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --late-dispose --withhold-create --descendant --wire
```

[完整JSON](artifacts/gateway-plugin-descendant.json)父75241/宿主75251 exit0；stdio75257由生产连接SIGTERM终止，插件子进程75258随后仍存活。探针先保存其PID/原PPID/命令与ready文件路径，再在产品dispose和原submit均结束后检查同一PID/端口，最后显式清理该探针进程。人工清理不计为产品自动释放。

| 时点 | 直接sidecar / project | 插件子进程及listener |
| --- | --- | --- |
| create挂起前资源已获取 | sidecar75257，project active/lease1；自身port63516可连接 | PID75258/PPID75257，port63515可连接，ps命令匹配临时ready文件 |
| local.dispose resolve回调首次await前 | 发起后5032ms，project disposed/lease0、stdio已不存在，submitFinished=false | 该回调只同步检查直接stdio；不追认已在同一瞬间采样子进程 |
| dispose与submit均结束后 | 自身port63516已关闭 | 同PID仍活、ps PPID=1、port63515仍可连接；产品排空后残留被直接观测 |
| 探针人工清理后 | 原产品状态不变 | 核对命令仍含本批临时路径后SIGTERM，PID不存在、端口不可连接 |

实际wire原request-978f1b60-7edf-41f7-8de0-c20c29f3fe04先合法cancelled final，stdin-end在spawn起算723ms，生产SIGTERM在5727ms（间隔5004ms），stdio exit在5738ms/code null/signal SIGTERM。无SIGKILL分支、无second returned/hook/finish/snapshot/dispose；descendant-ready记录的pid/ppid来自子进程ready内容，不能把该marker的pid解释为sidecar自身。终止直接child没有结束其普通子进程，不据此声称观察了永久泄漏或所有平台的行为。

业务事实仍为单cancelled operation/result aborted，Gateway run aborted及三条client/durable事件一致；8条JSONL正式read/replay diagnostics=[]、SessionRuntime/Context/completed pairing accepted。provider tripwire0、工具0。有效cancelled不证明后代资源已释放；端口残留也不把已知业务终态改为unknown。E-04维护拒绝仍一次，显式unhandledRejection监听器保留取证进程，exit0不认证默认存活。

只读stdioAgentLoopSidecarConnection.ts:129-140仅对this.child关闭stdin/kill/等待exit，未遍历后代或发进程组信号；LoopPluginRuntime.ts:49-75尚无返回instance，无法调用插件dispose。相对目标合同:299、595-598的资源登记/子树释放，这份实测进一步阻止以project disposed/lease0或直接PID退出作为完整drain证明；未引入强制托管任意插件spawn的新协议要求，也未验证插件使用声明资源Port后的行为。M07创建者/外层stdio owner的共同验收仍需资源归属与注册边界明确，沿用既有缺口，不新增B ID或接管相邻问题。

独立reader75608核对原父子关系、dispose后PPID1/同PID/端口可达、人工清理归属及已关闭端口、直接child SIGTERM与8条正式恢复；父/宿主/sidecar/子进程四PID均不存在，临时根删除。首次运行完成取证，无覆盖旧JSON或重复业务。本批只B脚本/独立JSON/六文档；无生产/测试/公共协议/相邻台账改动、commit/push/部署/memory更新。四场景主动卸载、X02、UNI-04/05/06/07/08仅增资源树局部证据；模块partial、X08 blocked、五P1/一P2 open、goal active保持。

最终reader76179核对本批残留/人工清理及五份索引；node --check、20份Markdown的485个本地链接/72个fence标记配对和尾空白、git diff --check通过。成功后增强失败路径finally读取ready文件及等待强制清理退出，未重跑已完成业务。HEAD保持44440c9fd23eacc73d0826e662f746bd28da5aa1，实际goal active，原有代码/测试/lockfile改动保留。

## 忽略 SIGTERM 后默认 stdio 升级 SIGKILL（2026-10-18）

上批只到SIGTERM生效。本轮在[主探针](verify-gateway-plugin-startup.mjs)增加`--ignore-term`，要求同时启用late-dispose/withhold-create/wire；临时second插件注册SIGTERM handler记录sigterm-ignored并继续持有listener/timer，create仍不放行。生产连接的两个默认5000ms期限不变，child.kill wrapper仍只记录并委托原调用，不由探针主动触发故障信号。新产物不覆盖上批SIGTERM或正常迟到dispose。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --late-dispose --withhold-create --ignore-term --wire
```

[完整JSON](artifacts/gateway-plugin-ignored-term.json)父73710/宿主73720 exit0，stdio73746实际code=null/signal=SIGKILL。second marker依次import/create/acquired/abort/sigterm-ignored，无returned/hook/finish/snapshot/dispose；handler返回后宿主实际连接port63173仍成功、child仍存活、dispose未返回。SIGKILL后端口连接失败；这是进程终止式释放，不是插件正常dispose或对外部资源完成撤销。

| 同stdio顺序 | spawn起算毫秒 | 事实 |
| --- | --- | --- |
| cancel / 合法cancelled final | 689 / 691 | 同request-bcfa2f9d-f01a-4140-b4bc-5b9e8e19540d，reason=session_shutdown，result aborted/messages/仅first pluginState |
| stdin-end | 693 | 有效业务终帧已产生，未等待second create返回 |
| 生产SIGTERM | 5693 | sent=true，距stdin-end5000ms；插件handler marker及之后端口可达共同证明未退出 |
| 生产SIGKILL | 10695 | sent=true，距SIGTERM5002ms；未改变关闭参数 |
| stdout-end / exit | 10700 / 10701 | code=null/signal=SIGKILL |

local.dispose resolve回调首次await前发起后10025ms，project disposed/lease0、stdio不存在，submitFinished=false。保持连接client三事件与持久记录逐字段相同，唯一aborted_streaming completion；Gateway run aborted，8条JSONL含单cancelled operation/result aborted和单aborted turn_result。正式read/replay diagnostics=[]、SessionRuntime/Context/completed pairing accepted，provider tripwire0、工具0。有效cancelled在强制终止前，不能套用无final的accepted SIGKILL→unknown；这里也不涉及工具effect或持久receipt未知。

接线仍为stdioAgentLoopSidecarConnection.ts:10,129-140默认等待exit→SIGTERM→再等待→SIGKILL；本批首次直接观测第二段升级，上一批未运行此分支的限制保留。LoopPluginRuntime的abortable等待能结束业务，但没有实例可供dispose，最后由stdio进程owner结束残留句柄。只验证当前child/listener/timer，不证明后代进程、外部系统资源、TCP transport或全树drain。已知E-04维护拒绝仍一次，显式监听器保留进程，不认证默认存活。

独立reader74004核对两次生产kill、5000/5002ms间隔、原request的cancel/final、SIGKILL退出、SIGTERM后端口/child存活、8条正式恢复和单cancelled；父/宿主/stdio三PID均不存在，临时根删除。首次运行完成取证，未重复业务；finally的清理gate在child已终止后才写入，不产生迟到实例。只补主动卸载、X02及UNI-04/05/06/07/08的关闭fallback边，不关闭B-M07-001跨signal反例、E-04或任何完整验收门禁。

仅B脚本/独立JSON/六文档，无生产/测试/公共协议/相邻台账改动、commit/push/部署/memory更新。模块partial、X08 blocked、五P1/一P2 open、goal active保持。

最终reader74626核对SIGTERM后端口存活、SIGKILL后关闭、8条/cancelled与五份索引；node --check、20份Markdown的477个本地链接/70个fence标记配对与尾空白、git diff --check通过。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1、分支standalone_alpha1_clean_1009，实际goal active，原有staged代码/测试和unstaged lockfile保留。没有重复已完成业务或遗留运行进程。

## Create 持续不返回时的默认 stdio 终止边界（2026-10-18）

上一批gate在abort后放行，只证明迟到实例正常dispose。本轮[主探针](verify-gateway-plugin-startup.mjs)增加`--withhold-create`，沿用实际Gateway/WebSocket/default stdio与second.create持有的真实本地TCP listener，但业务窗口始终不写release gate。额外旁录child.kill仅委托原方法并记录调用；探针不主动向sidecar发故障信号，不改默认5000ms关闭期限。临时插件的listener和轮询timer使进程保持存活，本批不是无活动句柄的悬空Promise。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --late-dispose --withhold-create --wire
```

[完整JSON](artifacts/gateway-plugin-withheld-create.json)父72128/宿主72138 exit0，stdio72203实际exit code=null/signal=SIGTERM。create在port62967监听后收到abort；约150ms后采样仍可连接、child存活、dispose尚未返回，second marker只有import/create/acquired/abort；first已finish(aborted)/snapshot/dispose。全程无second returned/hook/finish/snapshot/dispose marker。结束后端口连接失败，但原因是进程终止，不能追认为插件实例清理完成。

| 同stdio旁录顺序 | spawn起算毫秒 | 事实 |
| --- | --- | --- |
| execute / cancel | cancel681 | 原request-4053c5d7-44dc-4a94-8446-efef758c5bc8，cancel reason=session_shutdown |
| 合法cancelled final | 683 | 同request/operation/stream，result aborted、messages与仅first的pluginState |
| host stdin-end | 684 | 有效业务终帧已产生；create仍未返回 |
| 生产child.kill(SIGTERM) | 5684 | sent=true，距stdin-end5000ms；探针没有额外主动kill |
| stdout-end / exit | 5706 / 5707 | code=null/signal=SIGTERM；未进入SIGKILL阶段 |

local.dispose resolve回调首次await前测得发起后5046ms、project disposed/lease0、stdio不存在，但submitFinished=false；之后保持连接client完整收到三事件，与持久事件逐字段一致，run aborted/revision4/lastSeq3。8条JSONL有单cancelled operation/result aborted及单aborted turn_result；read/replay diagnostics=[]、正式domain/Context/completed pairing均accepted。provider tripwire0、工具0。已知E-04维护拒绝仍出现一次，显式unhandledRejection监听器保留取证进程；exit0不能作为默认无监听器存活证明。

只读来源为stdioAgentLoopSidecarConnection.ts:10,129-146的默认kill期限、stdin关闭/等待/SIGTERM/SIGKILL顺序，以及LoopPluginRuntime.ts:49-75的abortable等待与独立creation promise、AgentLoop.ts:143-196的取消终态/finally。当前wire直接证明合法业务cancelled在进程SIGTERM之前，不能把这次终止解释为accepted后无final的unknown，也不能由端口关闭或operation终态宣称插件已返回/清理。未测忽略SIGTERM后的SIGKILL、外部后代进程、TCP sidecar断开或未来延迟返回的所有时序。

独立reader72462核对8条正式恢复、原request/final/cancel身份、5000ms关闭等待、唯一SIGTERM、三事件一致、零provider与无second返回/释放marker；父/宿主/stdio三PID均不存在，临时根删除。finally的清理gate只在业务/child结束后写入，未让此次create返回。首轮即完成取证，无覆盖既有产物或重复运行。补四场景主动卸载、X02及UNI-04/05/06/07/08的进程fallback边，不关闭B-M07-001同runtime跨signal问题、E-04或全资源drain。

仅B脚本/独立JSON/六份文档；无生产/测试/公共协议/相邻台账改动、commit/push/部署/memory更新。模块partial、X08 blocked、五P1/一P2 open、goal active保持。

最终reader72992核对本批8条/cancelled/资源回调与六份文档索引；node --check、20份Markdown的469个本地链接/68个fence标记配对及尾空白、git diff --check通过。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1、分支standalone_alpha1_clean_1009，实际goal active；原有staged生产/测试和unstaged lockfile保留，无成功业务重复执行。

## 完整 Gateway 初始化中 dispose 与迟到实例真实 listener 释放（2026-10-18）

已有迟到create控制使用内存Loop。本轮[主探针](verify-gateway-plugin-startup.mjs)增加`--late-dispose --wire`，实际createLocalGateway/WebSocket/default source stdio与两个临时磁盘插件。first正常返回实例；second.create获取真实127.0.0.1临时TCP listener后停在文件gate，收到abort也不自行结束。探针确认端口可连接后发起local.dispose，收到插件abort marker后再次确认端口仍可连接，再放行create；迟到返回实例的dispose关闭listener。该资源属于受控插件，不是产品TCP sidecar transport，也不覆盖MCP/子运行/provider全资源树。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --late-dispose --wire
```

[首轮JSON](artifacts/gateway-plugin-late-dispose-reader-failure.json)父69241/宿主69251 exit1、stdio69309 exit0：迟到实例/端口清理和三条client事件已记录，但探针之后再次registry.resolve被disposed拒绝，未取得正式JSONL/ledger；不能追认首轮完成恢复校验。改用dispose前捕获runtime引用后，[完整JSON](artifacts/gateway-plugin-late-dispose.json)父70168/宿主70178 exit0、stdio70209 exit0；不覆盖首轮。两轮均显式监听unhandledRejection继续取证，均记录已知E-04维护拒绝Project runtime registry is disposed；exit0不是默认进程存活或维护错误隔离通过。

| 完整轮次观察点 | 实际结果 |
| --- | --- |
| create挂起、dispose前 | 两plugin已import/create；second acquired port62644，真实连接成功，project active/lease1 |
| dispose已触发abort、gate尚未放行 | second只有import/create/acquired/abort；first已finish(aborted)/snapshot/dispose；端口仍真实可连接 |
| gate放行后的second | returned(aborted=true)→dispose-start→dispose-end，各一次；无hook/finish/snapshot，不是先结束正常实例再调用finish |
| local.dispose resolve回调首次await前 | 发起后81ms，project disposed/lease0、已观察stdio70209不存在，submitFinished=false |
| 原连接client / Gateway持久事件 | 三条逐字段相等：turn_started/input_accepted/唯一turn_completed aborted_streaming；run aborted/revision4/lastSeq3 |
| 持久结果 | 8条，单operation terminal cancelled/result aborted，单turn_result aborted，read/replay diagnostics=[]、domain/Context/completed pairing accepted |
| dispose与submit均结束后 | 端口连接失败、迟到dispose-end marker存在；provider tripwire0、工具0 |

实际wire同request-a41a601b-5da5-4c89-9bb7-040556957fe6：execute→cancel(reason=session_shutdown)→合法agent.execute.cancelled final，payload含aborted result/messages及仅first的pluginState；其后stdin-end→stdout-end→child exit0/null，无探针kill。生命周期marker与wire分别采集，未建立两流统一时钟，不推导迟到dispose相对final的精确顺序。放行发生于abort之后、dispose返回之前，本批不证明“dispose返回后才放行”的等待/强杀行为。

接线核对LoopPluginRuntime.ts:49-75将creation promise与abortable等待分开，迟到then在disposed或signal aborted且无entry.plugin时调用bounded plugin.dispose；AgentLoop.ts:143-196取消catch和finally清理已返回实例。stdioAgentLoopSidecarConnection.ts:129-146关闭stdin后等待exit、超时才SIGTERM/SIGKILL；本批实际正常exit，不将源码超时分支称已执行。LocalGatewayLifecycleBundle.ts:34-87顺序调用owner disposer并捕获warn，不能从lease0/PID退出推广全资源drain；本批回调submitFinished=false也保留Gateway交付屏障差异。post-turn拒绝沿E-04原链，与探针首轮错误分开。

独立reader70431逐项核对两产物的端口前/中/后、单迟到dispose/零hook、cancel与final同request、正常child退出和资源回调；完整8条用正式SessionRuntime/replay/ContextStore/completed pairing恢复accepted。首轮仅核对已记录事实，不补造其缺失ledger。两批6个父/宿主/stdio PID均不存在，临时根均删除；成功后仅增强断言/失败finally放行gate，无重复业务执行。

该增量将M07迟到create正常清理控制接到实际Gateway/stdin取消及真实listener，仍未同runtime重入/跨新signal，不关闭B-M07-001；不证明未来create永不返回、dispose自身超时、全资源树或默认无监听器存活。四场景启动中卸载、X02与UNI-04/05/06/07/08仅局部增强；无真实provider/工具/冷恢复/TCP sidecar/ACP/Linux/nsjail/部署验收。仅B脚本/两JSON/六文档，模块partial、X08 blocked、五P1/一P2 open、goal active保持，无commit/push/部署/memory更新。

最终reader71175核对完整产物的cancelled、8条记录、资源回调及维护拒绝和五份索引；脚本node --check、20份Markdown的461个本地链接/66个fence标记配对与尾空白、git diff --check通过。HEAD保持44440c9fd23eacc73d0826e662f746bd28da5aa1，goal实际查询active；没有重跑成功业务，原有生产/测试/lockfile改动保留。

## 正式 SDK 发起运行后的 unknown 消费与精确重试（2026-10-18）

此前SDK批次只执行冷查询。本轮扩展[主探针](verify-gateway-plugin-startup.mjs)的独立`--sdk-start --wire`模式，用仓库createPilotDeckClient.runs.start发起真实WebSocket/default source stdio运行；在host已描述插件后、handshake observer中将临时manifest版本1.0.0改为2.0.0，触发已有factory版本拒绝。使用结构化text input，未替换SDK transport或结果方法；恢复文件后的新run仍由RemoteGateway控制提交，不能称该新run也经SDK发起。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --sdk-start --wire
```

保留两份失败： [输入错误轮](artifacts/gateway-plugin-sdk-start-input-failure.json)父65934/宿主65944，探针误传字符串，SDK在提交前报User messages must contain text content，无sidecar/业务启动；后续run查询run_not_found，父/宿主exit1。[顺序错误轮](artifacts/gateway-plugin-sdk-start-order-failure.json)父66220/宿主66230，原SDK业务及控制新run已完成，但探针先用控制连接占用session binding再以新SDK连接重试，实际interaction_reconnect_required使“原事件相等”断言失败；两stdio66236/66248均exit0。该轮不是精确重放通过，也不把控制连接导致的绑定拒绝归因于原unknown。

将SDK重试移到控制新run之前后，[完整JSON](artifacts/gateway-plugin-sdk-start.json)父67136/宿主67146 exit0，原stdio67158/控制stdio67165均exit0，provider tripwire0。原request为request-5517fece-f9d9-47fe-8d1d-ff87726e7d11；实际stdio execute→accepted→failed final仍只有payload.error，无result/messages，随后正常关闭，与之前factory wire分支一致，不是实际EOF死亡。

| 同一原run消费者/事实 | 当前结果 |
| --- | --- |
| SDK run handle实际events | turn.started、user.accepted、pilotdeck.agent_status/turn_failed、error/agent_invalid_state，共4条；无result事件 |
| SDK run handle.result() | failed / PilotDeckError agent_invalid_state |
| SDK runs.get / runs.observe | completed/revision6/lastSeq5/model_error；5条持久events含error及兼容turn_completed |
| SDK runs.result(reference) | 抛PilotDeckError run_not_found；沿用E-05 project scope缺口，不冒称返回completed或unknown |
| 持久operation ledger | result_unknown / TRANSPORT_INTERRUPTED，lastAppliedSequence0，保留原request/binding/stream |
| 同SDK参数、同run重试 | 4条公开events及handle result逐字段相同；JSONL/marker/run/events不变，transport新增0 |
| 恢复临时manifest后的控制新run | 新binding completed/success，9→18条；旧run/events/原字节prefix和unknown保持 |

report.events在此模式明确来自durable Gateway查询，实际流消费者保存在sdkSubmission.events，不把二者混写为同一份live输出。SDK client.ts:1177-1234以首error设置terminalSeen/failed，随后跳过result；故4条公开事件与5条持久事件不同。runs.get/observe/result仍沿3414-3479及E-05；合法failed终态的升级state场景与本批无有效result的unknown分开。这里补强E-01/D X12的unknown跨消费者边，不把确定错误的E-12或scope E-05合并，也不修改相邻台账/新增B ID。

顺序错误轮仅确认错误发生于控制提交之后；源码InProcessGateway.ts:758-775在run去重前调用reconnectForTurn，GatewayInteractionCoordinator.ts:75-83对其他current connection返回stale_binding，GatewayWsConnection.ts:35-60按socket管理绑定，足以解释本轮受控顺序。未测所有关闭交错、pending交互或一般SDK多客户端重连，不新增绑定缺陷结论。

独立reader67359解析三产物，核对输入错误无业务、顺序错误的实际拒绝、完整批四/五事件、原request/wire身份、unknown、新completed、精确重试零执行零写；正式SessionRuntime/replay/Context/completed pairing对两个18条产物均accepted、replay diagnostics=[]。三批共10个父/宿主/stdio PID均不存在，临时根均删除。业务成功后仅增强断言与整理文档，未重复运行。

本批只B脚本/三JSON/六份文档；未验真实provider/工具、冷SDK重启、TCP/ACP/Linux/nsjail、全资源drain或权威reconciliation。M05/M07/M10及UNI-05/06/08仅增局部证据，模块partial、X08 blocked、五P1/一P2 open、goal active保持，无commit/push/部署/memory更新。

最终reader68039核对SDK原/重试等值、unknown与scope错误及六份索引；脚本node --check、20份Markdown的452个本地链接/64个fence标记配对和尾空白、git diff --check均通过。HEAD保持44440c9fd23eacc73d0826e662f746bd28da5aa1、分支standalone_alpha1_clean_1009，goal实际查询active，原有staged改动/unstaged lockfile保留。

## 插件升级拒绝旧状态后的缓存替换（2026-10-18）

在[主探针](verify-gateway-plugin-startup.mjs)增加独立`--upgrade --wire`：实际local Gateway/WebSocket/default source stdio先执行临时磁盘v1插件，再只将临时entry与manifest改为v2，随后在同Gateway运行两次。v2策略明确为接受空state、拒绝非version2的state；不是平台注入迁移失败。三次均为新stdio/instance/generation，没有冷Gateway或整个宿主重启，也未修改生产插件、测试或公共协议。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --upgrade --wire
```

首次调用在启动Gateway/创建临时根之前因探针guard先读后声明captureWire而退出1，保留[启动失败记录](artifacts/gateway-plugin-state-upgrade-startup-failure.txt)；调整声明顺序后，[完整JSON](artifacts/gateway-plugin-state-upgrade.json)父62511、宿主62521均exit0，stdio62578/62585/62593均正常退出。失败记录不计业务执行或通过轮次。

| 同Gateway状态链 | 首run state-upgrade | 第二run state-upgrade-restored | 第三run state-upgrade-after-reject |
| --- | --- | --- | --- |
| 实际execute descriptor | b-first/1.0.0/apiVersion2 | b-first/2.0.0/apiVersion2 | b-first/2.0.0/apiVersion2 |
| 实际execute pluginState | {} | b-first/version1/value.count1 | {} |
| create消费者 | null；hook count1 | 收到旧version1/count1后抛错 | null；hook count1 |
| 实际final pluginState | b-first/version1/value.count1 | {} | b-first/version2/value.count1 |
| AgentLoop result / 持久operation | success / completed | error / failed，合法terminal | success / completed |

第二run实际final包含result.type=error、messages及空pluginState，错误为agent_model_error / AgentLoop plugin b-first failed during create；Gateway也投影agent_model_error/model_error。该operation为已知failed，不能与版本漂移/entry缺失时payload仅error、宿主拒收并保留unknown的factory分支合并。第二stdio只有import/create marker，无hook/finish/snapshot/dispose marker，因为create未返回实例；没有据此声称runtime未执行其finally清理方法。

只读核对LoopPluginRuntime.ts:49-105先登记entry再create、343-349从空对象收集已返回实例的snapshot；AgentLoop.ts:184-196在finally用runtime snapshot替换自身pluginState，server.ts:345-389/741将其放合法final，client.ts:420再覆盖宿主内存缓存。wire中旧v1输入→空final→第三次空输入与该接线一致。相对于[目标合同](../../module-entity-contract.zh.md):630-649的显式迁移/失败保留原快照，当前这条路径未保留缓存供下一run恢复；原v1仍在本批wire证据中，不称所有历史记录被删除。目标政策为后续变更要求，不追认为所有现有插件都承诺迁移或持久状态恢复。

原run精确重试保持原events/JSONL/marker，transport新增0；第三run后共27条，三operation依次completed/failed/completed，provider tripwire0、工具0。独立reader62717用正式SessionRuntime、replay、ContextStore及completed pairing核对最终27条，均accepted、diagnostics=[]；同时核对合法failed payload/空state、第三次空输入及零执行重试。全部5个父/宿主/stdio PID已不存在，临时根已删除；未重复成功业务运行。

本批补M07状态兼容与UNI-07局部consumer证据，不是B-M07-001同runtime重入根因，也不新增第七个B问题；没有执行迁移、回滚原缓存、持久恢复或真实模型/工具任务。第三次success仅说明此临时插件允许从空state开始，不能结算此前批次的unknown。仅B探针/两份产物及六份文档；模块partial、X08 blocked、五P1/一P2 open、goal active均保持，无commit/push/部署/memory更新。

文档补齐后reader64244再次只读断言三组execute/final状态、合法failed、27条/三known终态、重试零执行及5个PID不存在；未重跑业务。两脚本node --check、20份B Markdown的442个本地链接/62个fence标记配对及空白检查、git diff --check均通过。HEAD仍为上述基线，goal查询active，原有staged改动和unstaged lockfile保留。

## 插件状态同 Gateway 续传与冷重开重置（2026-10-18）

前几批snapshot只记调用marker，不能证明旧state消费者。本轮在[主探针](verify-gateway-plugin-startup.mjs)增加独立state-counter模式：临时磁盘插件create显式记录收到的state，beforeRequest递增count后stop，snapshot返回version1/value.count；仍实际local Gateway/WebSocket/default source stdio，不触发provider或工具。第一、二run同Gateway、不同stdio；关闭原local/WS后用[独立恢复脚本](verify-gateway-plugin-recovery.mjs)读同持久目录，第三run在冷Gateway。没有手工state文件、没有向production注入旧snapshot或修改公共协议。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --cold --wire --state
```

[完整JSON](artifacts/gateway-plugin-state-reopen.json)父60512、原宿主60576、冷Gateway60620均exit0；三stdio60588/60596/60624。三轮domain/Context/completed pairing accepted，read/replay diagnostics=[]，业务与operation均completed/success；记录9→18→27条，provider tripwire0，无tool call/result。

| 状态链 | 首run | 同Gateway第二run | 独立冷Gateway第三run |
| --- | --- | --- | --- |
| create收到state | null | version1/value.count1 | null |
| hook/snapshot count | 1 | 2 | 1 |
| 实际execute wire pluginState | {} | b-first/version1/count1 | 冷child未旁录execute；create marker直接证明消费者收到空state |
| 实际final wire pluginState | b-first/version1/count1 | b-first/version1/count2 | 冷snapshot marker为count1，未捕获冷final wire |
| 持久operation terminal | 无pluginState字段 | 无pluginState字段 | 无pluginState字段 |

原Gateway精确旧run重试不新增transport、marker或JSONL，冷query与精确旧submit同样零执行零写；第三run只增加新operation，旧run/events/字节prefix保持。全部新binding的moduleInstanceId/connectionGeneration不同。同Gateway计数续传与跨进程重置并存，不称重置导致本批业务失败，也不声称所有插件都要求跨重启持久状态；本例提供目标状态恢复门禁尚未满足的具体consumer边界。

接线核对AgentLoop.ts:184-196在finally保存snapshot；server.ts:741读取loop snapshot并放final；client.ts:257初始化pluginState={}、368传入每turn、420接收result.pluginState并存内存。client.ts:1084-1101 recordKnownTerminal仅保存result/messages/seedState，sessionOperationLedger.ts:316-323 resolutionFromTerminal同样不含pluginState。实际27条JSONL的三operation terminal均无该字段；本次没有扫描所有产品存储来声称全局绝无状态持久化，但冷消费者已直接观测为空。沿目标合同640-649的恢复/迁移与生效回执要求继续partial，不以手工读取snapshot文件的旧loader控制替代当前production冷链。

独立reader60890核对两execute/final实际state、三create/snapshot marker、三terminal字段、三个completed operation、冷query/重试不变和已知6个父/宿主/冷/stdio PID均不存在；临时根已删除。保留既有B-M07-001、目标manifest/state缺口，不新增B ID或将状态重置归因于同runtime重入；原unknown批次及其状态不受本批全success影响。

本轮仅B两脚本、独立state JSON及六份文档，无生产/测试/公共协议/相邻台账改动、commit/push/部署/memory更新。未验新旧实现state schema迁移、实际模型/工具任务、SDK/ACP/TCP/Linux/nsjail或完整资源树；模块partial、X08 blocked、五P1/一P2 open、goal active。

## 三场景冷重开的正式 SDK 查询边（2026-10-18）

前批独立Gateway冷重开未使用正式SDK。本轮在[冷恢复脚本](verify-gateway-plugin-recovery.mjs)加可选SDK只读查询，用仓库packages/sdk的createPilotDeckClient、真实Gateway WebSocket，projectKey显式配置于defaults及每次reference；对原run、新run分别调用runs.get、runs.observe、runs.result。保留默认scope传递行为，不通过额外transport wrapper补参，不新增/修改SDK/公共协议。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --cold --wire --sdk
```

[完整JSON](artifacts/gateway-plugin-sdk-reopen.json)父58331/exit0，version宿主58341/冷58383、entry宿主58399/冷58418、SIGKILL宿主58434/冷58471均exit0；原失败与同进程/冷新binding仍各保留，9→18→27条，原unknown不变。SDK查询前后逐字JSONL、plugin marker和transport计数保持；精确旧run重放仍零执行零写，provider tripwire各0。

| SDK消费者 | 原失败run（三态） | 冷新run（三态） |
| --- | --- | --- |
| runs.get | scoped projectKey/session/run正确、state=completed、revision6、lastSeq5、result turn_completed/model_error | state=completed、revision5、lastSeq4、result turn_completed/completed |
| runs.observe | 与原Gateway5条持久seq/event逐字段一致，包含agent_invalid_state/error与末尾model_error；nextSeq5 | 与新Gateway4条持久seq/event逐字段一致；nextSeq4 |
| runs.result | PilotDeckError/code=run_not_found，message原run未注册 | 同错误，message新run未注册 |
| authoritative operation | 仍result_unknown/TRANSPORT_INTERRUPTED，未被查询改变 | completed/success，不能settle旧operation |

归因沿[E-05](../E/issues.md)：SDK client.ts:3414-3479中get/observe显式传input.projectKey/defaults.projectKey；result先按相同scope run_get，但将validateRunReference返回的仅session/run引用传给readDurableRunEvents，丢projectKey。当前真实scoped项目没有相同无scope run，故旧错误run和新成功run都得到run_not_found。该实测支持既有scope缺口，不声称SDK runs.result已返回completed、正确unknown或从unknown改成确定失败；没有在本批捕获SDK完整wire，其get/observe结果和生产接线共同支持归因，不伪造逐帧参数证据。

独立reader58664核对三态SDK旧前/后完全相同、queryUnchanged/afterUnchanged、旧ledger unknown/27条及已知16个父/宿主/冷进程/stdio PID均不存在，临时根由父删除。独立reader输出包含完整SDK记录及错误；默认result方法未被探针替换。旧批cold-reopen、status、wire、SIGKILL和失败产物保留。原宿主等待冷child、tripwire存活的限制仍在，不能称整宿主死亡恢复；新run在插件stop终止，无模型或工具任务验收。

本轮增强SDK资源消费者/UNI-06/08与D X12、E-05共同边，不新增B问题、不修改E台账、不修SDK；模块partial、X08 blocked、五P1/一P2 open、goal active。仅B两脚本、独立SDK JSON及六份文档，无生产/测试/公共协议改动、commit/push/部署/memory更新。

## 插件失败与 SIGKILL 的独立 Gateway 冷重开（2026-10-18）

上一批新binding对照仍在同Gateway。本轮新增B内[独立恢复脚本](verify-gateway-plugin-recovery.mjs)，在[主探针](verify-gateway-plugin-startup.mjs)的`--cold --wire`中分别触发version-drift、entry-delete、accepted-kill；各完成原失败和同进程新binding成功后，原local.dispose、client.close、server.close，再spawn独立Node进程读取同持久目录创建实际local Gateway/WebSocket/default stdio。原宿主进程等待该child并保留原HTTP tripwire，不是整个宿主SIGKILL或跨机器恢复；冷进程没有继承原Gateway对象或私有内存。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --cold --wire
```

[首轮JSON](artifacts/gateway-plugin-cold-reopen-initial.json)父56493/exit1，version宿主56503、冷进程56585均exit0；冷恢复checks passed，但父级原有marker断言误把冷stdio56589的另6条marker并入“同进程恢复一次”。该轮只跑version，保留原数据不计三态通过。按实际冷sidecar PID过滤父断言后，[完整三态JSON](artifacts/gateway-plugin-cold-reopen.json)父56911/exit0，三宿主/三冷进程均exit0。

| 观察 | version-drift | entry-delete | accepted-kill |
| --- | --- | --- | --- |
| 原宿主 / 冷Gateway进程 | 56921 / 57011 | 57025 / 57053 | 57065 / 57093 |
| 原失败stdio / 同进程恢复stdio / 冷stdio | 56985 / 56995 / 57016 | 57031 / 57040 / 57058 | 57070 / 57078 / 57098 |
| 原失败 | 实际failed final、payload仅error，随后正常exit0 | 同左，ERR_MODULE_NOT_FOUND | accepted后实际SIGKILL、EOF、无原final |
| 冷query/精确原submit | 原run/events保持；JSONL/marker不变、transport0，精确重放原5事件 | 同左 | 同左 |
| 冷新run | 新instance/generation、单import/create/hook/finish/snapshot/dispose、completed/success | 同左 | 同左 |
| 持久记录 | 原失败9→同进程成功18→冷新run27，旧prefix不变；原unknown、新旧两个新operation completed | 同左 | 同左 |
| 正式恢复 | read/replay diagnostics=[]、SessionRuntime/domain、Context、completed pairing均accepted | 同左 | 同左 |

冷新run各新增9条：turn_started、accepted_input、session_metadata、operation_started/accepted、agent_status_message、operation_terminal、turn_result、session_metadata；旧run查询/重试不新增任何条目。冷恢复脚本按原request material重试（未追加SDK配置），不把conflict负控冒充精确重放。原provider tripwire三态各0；冷路径插件stop前结束，无工具call/result，不能将配对绿色当作permission坏历史或X08已恢复。

独立reader57301解析首轮与完整产物，逐项核对冷query/重放零执行零写、原run/events一致、三operation状态、新binding/27条和正式validation；完整批16个已知父/宿主/冷进程/stdio PID、首批6个PID均不存在，临时根已删除。首轮仅局部version通过，不追溯改为三态通过。原startup/drift/status/wire/SIGKILL产物均未覆盖。

本批补M05/M07/M10与D恢复/去重、四场景替换重启及UNI-03/05/06/08的局部consumer证据。旧unknown没有权威reconciliation，不把runRegistry去重当operation恢复，也不将新run成功用于关闭旧unknown；没有真实模型/效果恢复、完整SDK/ACP/TCP/Linux/nsjail/部署或资源树验收。模块partial、X08 blocked、五P1/一P2 open，goal active。仅B脚本/两JSON/六份文档，无生产/测试/公共协议/相邻台账改动、commit/push/部署/memory更新。

## 完整 Gateway accepted 后真实 stdio SIGKILL 对照（2026-10-18）

前两批是factory failed final（正常child exit0）与主动原server status failed。本轮扩展[同一B探针](verify-gateway-plugin-startup.mjs)的`--kill --wire`，仍实际createLocalGateway/WebSocket/default source stdio、临时磁盘插件及不执行provider的stop控制；旁录收到首execute accepted后，对此次spawn取得的临时child handle发SIGKILL，不修改wire/factory/loader/生产文件。故障仅一次，新binding作为正常控制；没有status注入、磁盘漂移、等待gate或模型/工具执行。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --kill --wire
```

[完整JSON](artifacts/gateway-plugin-accepted-kill.json)父55176、宿主55186均exit0；首stdio55194在实际SIGKILL后退出，恢复stdio55201正常成功/退出。原request为request-30e40c3a-2db5-47bb-a0e3-6977db2cd4e4，operation=accepted-kill，stream=stream-hhlgh3xyknh。旁录execute6→accepted7→fault-sigkill8(sent=true)→stdout-end9→exit10(code=null/signal=SIGKILL)，原operation没有任何final。截点到EOF间没有host module_call或plugin mark，marksAtFailure=[]、provider tripwire0；这只证明该窗口未观测到plugin/provider/tool效果，不声称accepted天然位于所有factory活动之前。

host ledger为result_unknown/TRANSPORT_INTERRUPTED，lastAppliedSequence=-1，error明确“Sidecar exited from signal SIGKILL before execute reached a terminal event”；原9条JSONL含宿主error turn，Gateway5事件、agent_invalid_state、唯一turn_completed/model_error、run completed。read/replay diagnostics=[]、正式domain/Context/completed pairing均accepted，无工具call/result。该普通错误投影不结算原unknown，保持D X12责任边。

同session随后新run使用新stdio/moduleInstanceId/connectionGeneration，插件import/create/hook/finish(success)/snapshot/dispose各1，新operation completed/success；日志9→18条且原字节prefix、run/events及原unknown保持。精确旧run重试只重放原5事件，transport新增0、plugin marker/JSONL不变。新run成功不能当作原operation恢复；原sidecar已死，没有实时status可查，不以新server的UNKNOWN_REQUEST代替原状态。

独立reader55543核对accepted/request/exit和无final、原/新ledger、旧重放零执行与provider0，并确认父/宿主/两stdio共4个PID均不存在；临时根已删除。把已验证的marks=[]、lastAppliedSequence=-1和死亡error断言加入脚本后未再跑已结束业务，原drift/status/wire及失败产物保留。补读[stdio connection](../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts):109-135,159-170：receive自然EOF后等待实际exit并抛exitBeforeTerminalError，不能把本批退出证据套到先收到failed final的批次。

三类现已分开：factory有failed final但缺result/messages、原server snapshot failed而host unknown；主动status只是诊断不协调；本批真实SIGKILL无final且lastAppliedSequence=-1。TRANSPORT_INTERRUPTED是共同分类，不代表同原因。新binding成功均不关闭旧unknown。本批不是执行后副作用/结果恢复、真实provider/TCP/SDK/ACP/Linux/nsjail/部署或完整资源树验收；模块partial、X08 blocked、五P1/一P2 open、goal active。

本轮仅B脚本、独立SIGKILL JSON和六份B文档，无生产/测试/公共协议/相邻台账改动或commit/push/部署/memory更新。

## 插件漂移原 sidecar status 与宿主 ledger 共同核对（2026-10-18）

上一批[被动wire](artifacts/gateway-plugin-drift-wire.json)证明failed final先于host关闭stdin，但未查原sidecar实时status。本轮读取server.ts:195-196,556-571：status默认enabled，以原requestId映射operation并返回snapshot；在[原B探针](verify-gateway-plugin-startup.mjs)增加独立`--status`模式。stdout旁录看到failed final后，探针立即通过原stdin发送一个现有status请求；若host先关闭stdin，最多延后2秒等响应。这是主动诊断与受控时序，不能称默认client自动协调，也不改final/execute/factory/production文件。两态实际响应均赶在默认关闭前，`stdin-end-deferred`和timeout都未出现。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --drift --wire --status
```

[完整JSON](artifacts/gateway-plugin-drift-status.json)父52792/exit0，version宿主52802、entry宿主52859均exit0，无provider请求，失败前plugin marks=[]。两态都有failed final14→主动status request15→response16→host stdin-end17→stdout-end18→原stdio exit19；exit code0/signal null。status请求保留原requestId，用独立messageId/inReplyTo关联响应，不发送第二次execute。

| 观察 | version-drift | entry-delete |
| --- | --- | --- |
| 原stdio / 恢复stdio | 52814 / 52832 | 52869 / 52876 |
| 原requestId | request-09c5d64e-ceb4-424b-b6ae-ef9080d41951 | request-dbd92e28-c42b-4cef-a8b7-b04f696de650 |
| server status | ok=true、run/operation=version-drift、state/outcome=failed、requestIds含原id、cancelRequested=false | 同左，run/operation=entry-delete |
| 原host durable | result_unknown/TRANSPORT_INTERRUPTED、lastAppliedSequence0、缺AgentLoop result错误 | 同左 |
| Gateway | 原5事件、agent_invalid_state、唯一turn_completed/model_error、run completed | 同左 |
| 恢复/重试 | 新instance/generation成功，9→18条，旧prefix/run/events保持、旧operation仍unknown；精确旧请求重放transport/marker/JSONL新增0 | 同左 |

server status只提供操作快照，不含AgentLoop result/messages。它证明同次原server确已记failed，不能自行为host补出合法terminal或改写旧unknown。真实EOF/SIGKILL仍是不同输入；本批server能回答status且随后正常退出，不能把TRANSPORT_INTERRUPTED当实际断网证明。新binding成功不settle旧operation。

独立reader初次误查`payload.requestId`（实际snapshot是requestIds数组）导致只读断言exit1，没有重跑或改变运行产物；读取实际response后，reader53381按response.requestId及snapshot.requestIds/operation核对，两态通过。加强status内容/identity断言写回脚本，未重复已结束运行。reader同时核对failed/status/close顺序、原/新ledger、精确旧请求不执行、provider0/marks=[]、9→18 entries；记录到的父/两宿主/四stdio共7个PID均不存在，临时根已删除。

本轮仅B脚本、独立status JSON及六份B文档；原被动wire/失败批/启动五态/原drift产物不覆盖，不改生产/测试/公共协议/相邻台账，无commit/push/部署/memory更新。增强M07/M10与D X12、UNI-05/06/08局部共同证据，未验真实模型任务/工具effect、TCP/SDK/ACP/Linux/nsjail或全资源树；模块partial、X08 blocked、五P1/一P2 open，实际goal仍active。

## 插件漂移 failed final 的实际 stdio wire（2026-10-18）

为补上一批仅源码归因/未捕获execute wire的限制，在[原探针](verify-gateway-plugin-startup.mjs)新增`--drift --wire`模式。实际createLocalGateway/WebSocket/default source stdio及handshake observer临时磁盘注入保持；新增旁录在B宿主探针包装builtin spawn，子进程创建后立刻记录exit/error，对stdout逐行观察、stdin.write/end立即委托原函数并旁录，无异步gate、不改消息/协议/factory/loader，不注入status控制请求。磁盘变更observer仍是主动故障注入，不称自然热更；旁录有同步解析开销，不声称完全无时序扰动。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --drift --wire
```

保留两次失败：[初次JSON](artifacts/gateway-plugin-drift-wire-initial.json)父49326/host49336，host exit0但父exit1；断言误查`frame.operation`而真实字段是`method`。第二次[method失败JSON](artifacts/gateway-plugin-drift-wire-method-failure.json)父49506/host49516同样host exit0/父exit1，断言又误写`method=agent.execute`而实际是`execute`。两次均只完成version-drift，不能计两态通过；其wire和ledger原样保留。读取实际frames后修正断言，未修改生产协议或回写失败产物。

[完整两态JSON](artifacts/gateway-plugin-drift-wire.json)父49869/exit0；version host49879、entry host49901均exit0。两态失败前marks=[]，provider tripwire0；JSON含全量NDJSON解析frame、顺序、Gateway/run/events、JSONL与恢复结果。

| 同operation观察面 | version-drift | entry-delete |
| --- | --- | --- |
| 原stdio/恢复stdio PID | 49885 / 49892 | 49946 / 49958 |
| requestId | request-dfd3de0a-3ac7-4888-83e9-8877d3c38e8d | request-b21d53f4-2d25-45b8-8e7f-918b027bd2e7 |
| 旁录顺序号 | execute6→accepted7→failed final14→host stdin-end15→stdout-end16→exit17 | 同左 |
| 实际final | eventType=agent.execute.failed、outcome=failed、final=true、stream sequence0；payload仅error，names/versions mismatch | 同左，error/code=ERR_MODULE_NOT_FOUND、loop.mjs缺失 |
| 身份 | execute/accepted/final按messageId/inReplyTo、requestId、operationId及streamId一致 | 同左 |
| host durable | result_unknown/TRANSPORT_INTERRUPTED、lastAppliedSequence0，error明确Sidecar terminal payload does not contain an AgentLoop result | 同左 |
| Gateway | 原5事件，agent_invalid_state、唯一turn_completed/model_error、run completed | 同左 |
| 退出 | failed final后宿主调用stdin.end，随后stdout end及code0/signal null | 同左 |
| 新binding及旧请求 | 恢复文件后新stdio/instance/generation成功；9→18条，旧prefix/run/events不变、旧operation仍unknown；旧请求精确5事件重放，transport/marker/JSONL新增0 | 同左 |

本批直接观测到server交付失败终帧，补强[上批](#插件身份解析后磁盘漂移与实际新绑定2026-10-18)的源码分支依据。final在host关闭stdin之前，child并非在final前异常退出；当前TRANSPORT_INTERRUPTED不能被解释成本批发生真实EOF/SIGKILL。wire中的failed不是有效AgentLoop result/messages，也不自行修复host unknown。仍未查询原sidecar实时status，不能声称取得server ledger快照；本批没有为了补status向旧连接加报文。

在独立只读Node进程再次解析三份产物，核对execute/accepted/final身份及顺序、host原/新ledger、精确旧重放/零执行；两失败批仅按其实际version输入核对，不追溯改成整体通过。新增accepted关联断言写回脚本后未重跑业务。全部15个记录到的父/宿主/stdio PID均不存在，三次临时根已由父进程删除。原gateway-plugin-startup.json与gateway-plugin-drift.json保持原批次；无provider/真实工具/sidecar status/TCP/ACP/SDK/Linux/nsjail/部署验收。

沿用D X12与B既有问题，不新增ID、不改相邻台账；模块partial、X08 blocked、五P1/一P2 open，goal active。本轮仅B脚本/三JSON及六份B文档，无生产/测试/公共协议修改、commit/push/部署/memory更新。

## 双方符号与共同复验条件补齐（2026-10-18）

本轮新增[joint-verification.md](joint-verification.md)，只读复核五条X边的B候选/投影与A保存/恢复、C模型物化/generation、D执行及E/M17传输与E释放职责；逐边列出共用身份、故障切点和必须同时比较的输出。四场景与八项UNI各有具体未通过条件。现有JSON输入/原失败轮不改，未再启动已结束探针；这是接线阅读与复验设计，不是owner签认或新增行为通过。

再次核对server accepted先于factory、普通失败final缺result/messages与client拒绝/持久unknown路径，保留drift的源码推断和未捕获完整wire/原sidecar实时status限制；与真实EOF/SIGKILL分行。旧operation查询、旧请求重放、新binding成功分开，旧unknown不能随新run成功关闭。实际goal查询active，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；仅补B文档，不改生产/测试/公共协议/相邻台账或六项问题状态。

文档验证：20份B Markdown本地链接存在性、fence配对、尾空白和五条X/八项UNI条目检查通过；git diff --check通过。没有重跑行为测试或启动后台进程，本轮写入只含新矩阵及README/coverage/issues/evidence/protocol-gates五份台账；预先存在的staged生产/测试改动和unstaged lockfile保留，无commit/push/部署/memory更新。

## X09 真实 TCP sidecar 宿主崩溃后的 Steer 保存与原生 Session admission（2026-10-18）

[宿主 SIGKILL 命令](reproduce-host-crash.md)以 `B_HOST_STEER=1` 运行真实远端 Qwen3.5-27B、真实 TCP sidecar、原生 JSONL storage 和 `resumeAgentSession`；本组不修改生产代码/测试。原 host 在 `persist_steer` 响应发送前挂起，监督进程确认 receipt 已写入后对 host 发送 SIGKILL。sidecar 原实例也随后终止，独立 reader、replacement sidecar 和三个 recovery child 分别查询同一磁盘事实。

| 运行 | 原保存/崩溃事实 | 恢复与 admission |
| --- | --- | --- |
| supervisor81342 / sidecar81351 / host81352 | provider HTTP1、execute1、tools0；Steer receipt `46a0965d-211f-42c3-a7ca-2133f28e065f`，entry `81b3ebf3-0c8c-45d1-902c-b5ff8aaa93be`/seq17，唯一 `operationId=b-host-turn:steer:b-host-steer`；inbox insert seq8、claim seq16，只有 operation started/accepted seq4/5，无 turn_result/operation terminal，ledger `incomplete`；host SIGKILL | reader81353 restore17/diagnostics[]；旧 sidecar status 为 `running`。replacement 后 `old` child81363 原 turn 提交在执行/连接/model 前以 `duplicate_turn_start` 拒绝，只 yield `session_started`，raw17→18 仅新增 session_metadata，receipt 查询仍唯一。 |
| recovery child81364 `new` | 原 durable_message、inbox、receipt 和旧 incomplete operation 全部保留；Steer canonical/http/applied/unapplied 均0 | 新 operation execute1/prepare1/HTTP200，实际 HTTP 仅两个 user input，无 Steer；单 success，raw18→38，旧 operation 仍 incomplete。 |
| recovery child81366 `new_again` | 同一旧 Steer 仍 durable1、canonical/http/applied/unapplied均0，旧 inbox 两条 mutation不变 | 第二个新 operation execute1/prepare1/HTTP200，实际 HTTP 含前一新 turn 的 assistant 与新 input，无 Steer；单 success，raw38→58，旧 operation 仍 incomplete。 |

保存点 receipt 的 `runtimeCommit`、entry、operationId、requestId 和 inbox mutation 逐字段保持；三个恢复进程各能独立 `queryCommitEntries` 得到同一 entry。原 turn 的两个 replay warning 为 `Skipping durable message for incomplete turn b-host-turn.`，说明未完成 turn 的 assistant/Steer durable message 被 transcript projection 跳过；raw `diagnostics=[]` 只表示 storage reader 校验通过，不等于高层 replay 无 warning。原 `old` admission 没有调用 runtime factory、sidecar execute、model 或 tool（均0），不是旧 ledger 的消费/结算。

真实 TCP status 在原 sidecar 被终止前仍为 `running`，包含原 requestId、runId 和 operationId；replacement 读取后由 owner-death 规则标记 run interrupted，但没有补写旧 turn_result、operation terminal 或 Steer apply。两次新 operation 都可执行并成功，不代表旧 Steer 交付、旧 operation 收敛或旧 inbox claim 被确认。该组没有内置工具副作用（tools0），不扩为 X08 或默认权限验收；真实 provider、TCP、storage、receipt 和 Session admission 证据也不替代 Linux/nsjail、并发 generation 或跨 owner 共同复验。

只读边界沿用 `resumeAgentSession.ts:62-135`、`AgentSession.ts:181-213`、`TurnRunner.ts:274-345`、`SessionDomainValidation.ts:112-119`、`AgentTranscriptProjections.ts:88-195`、`sessionOperationLedger.ts:34-56`、`AgentLoopSidecarServer` status/execute 入口；本组只读这些调用边，未宣称 M04/M05/M10 全模块通过。B_HOST_ASSERTIONS pass，SSH/恢复 child exit0，原 host/sidecar 为预期 SIGKILL；临时项目由 finally 删除。该增量推进 X09、四场景替换/跨重启和 UNI-03/05/06/07/08 局部证据，B-X09-001 继续 P1/open，13 模块 partial、X03 partial、X08 blocked、五 P1/一 P2 open、UNI partial/blocked 和 goal active 均保持。

## 续审外部策略阻塞记录（2026-10-18）

本次从上游会话恢复时收到 `systemError 403`（cyber policy）。该错误阻止了依赖上游策略服务的后续尝试，没有产生可采信的 provider、Gateway、Session 或 admission 运行结果；没有据此重启重复实验，也没有把它解释为 PilotDeck 业务行为。已有本地真实断连、保存后主动卸载、在途宿主 SIGKILL、`/compact`/auto summary、跨进程恢复和原 turn admission 证据继续有效，详见本文件对应章节。该阻塞不改变 13 个模块 `read / partial`、X03 `partial`、X08 `blocked`、五个 P1 与一个 P2 `open`、UNI `partial / blocked` 或 goal active 状态；本轮仍只更新 B 审计目录。

## X09 完整 Gateway Steer 保存后宿主崩溃（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)新增 `B_LOCAL_STEER=1 B_LOCAL_NO_TOOL_SCHEMA=1 B_LOCAL_STEER_SAVE_CRASH=1`，与保存后DROP/DISPOSE及其他故障开关互斥。保持真实createLocalGateway/default stdio、公开RemoteGateway.steerTurn、真实Qwen HTTP及原生JSONL。原recordDurableMessage保存item后、返回宿主receipt前挂起；确认独立storage restore/query原receipt、run running及ledger incomplete后写ready，监督SIGKILL仍在途的宿主。该挂起为确定保存点注入，不是磁盘故障、typed unknown或所有崩溃时序；固定16条历史/大窗口/显式无工具schema仍不覆盖工具权限/nsjail。

78520/exit0：runner25434/监督25446/host25484/stdio25489/独立恢复25592。原业务HTTP200/18条含system、stream一次/7个delta；公开steerTurn accepted。原保存entry dc6f6a31-1d5b-4502-80ed-204395d8ec27/seq41，receipt70ae7500-d096-43a1-ad47-ed2d7bdac284，operationId steer-local:steer:b-local-steer；新storage restore41 diagnostics[]、queryCommitEntries恰好一条并精确匹配。原inbox insert29/claim40、保存41，无原operation terminal/turn_result；ledger incomplete。run running/revision13/lastSeq12，持久12事件为启动/模型选择、7个text delta和assistant_block，无steer_applied/unapplied/完成。原worker在writer挂起期间被SIGKILL，区别于前两节业务settled后监督终止。

宿主死亡后已观察stdio25489仍存活，首次ps为PPID1/STAT S，5,018ms观察结束仍存在，随后由探针SIGKILL并确认不存在；此为显式清理，不是自动资源排空，也没有捕获原child自行退出原因。原Gateway随宿主死亡，未获得原submitTurn迭代的最终client输出，本节不将持久12事件冒称为原client已全部收到。

独立Gateway经真实WebSocket查询旧run interrupted/revision14/lastSeq12，完整record仅state/revision/updatedAt按原orphan规则变化，12条持久事件逐值等于原query；加载原session后JSONL仍精确41条。原请求含原sdkSessionConfig/timeoutMs重试，仅重放这12事件，模型0/日志0，重试后query不变。服务端发送final=true/error/result_unknown帧，sent=true仅表示socket OPEN下send调用；调用方事件迭代仅12个原展示事件，无error/turn_completed。未将服务端final帧当原operation权威终态或客户端业务错误事件。

随后新run steer-restart真实HTTP200/19条含system，非system18条精确等于原生replay加新input，原Steer正文次数为0；新turn单success，日志41→65/正式storage.restore65 diagnostics[]。旧receipt仍恰好一条且entry/内容保持；全部旧facts、旧query及原JSONL字节前缀不变，旧ledger仍incomplete、旧turn_result/operation terminal仍0。新turn可用不代表已恢复原Steer或结算旧unknown。与90947/59240取消后宿主已写error再恢复时Steer正文一次分别登记，不能把二者合并为同一种恢复语义。

只读复核TranscriptReplay.ts:1-14委托投影；AgentTranscriptProjections.ts:88-105收集completedTurnIds、146-181对未完成turn跳过assistant/tool/durable message，而accepted_input仍进入messages，解释本次新请求包含旧input但不含已存Steer。RunRegistry.ts:285-300按owner存活将旧run标interrupted；InProcessGateway.ts:889-904重复请求只重放registry事件；GatewayWsConnection.ts:148-173在无已知终态时发送final result_unknown；GatewayWsClient.ts:220-232对final只close stream、不push event。仅上述调用边read/partial；正式storage.restore diagnostics[]与conversation replay的跳过诊断是不同层，本次未单独打印或断言replay diagnostics，不称零警告或Context内部观测。

B_LOCAL_GATEWAY_ASSERTIONS pass、恢复worker和SSH均exit0/finally清理；原临时JSONL及对照文件删除，长期证据为工具输出和本命令。补X09、四场景在途宿主死亡/替换及UNI-03/05/06/07/08局部证据；不新增重复问题、不关闭B-X09-001或原两个P1。dirty热替换、旧Steer高层重新交付、unknown权威结算、并发generation、全资源树及跨owner共同验收仍缺。13模块partial、X03 partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持，目标active。

## X09 完整 Gateway Steer 保存后主动 dispose（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)新增 `B_LOCAL_STEER=1 B_LOCAL_NO_TOOL_SCHEMA=1 B_LOCAL_STEER_SAVE_DISPOSE=1`，与SAVE_DROP互斥。沿用原完整Gateway、真实Qwen provider、公开steerTurn、默认stdio及原生JSONL；原writer完成item保存后发起local.dispose，保持真实WebSocket连接。writer不等待自身drain，只延迟150ms后返回原结果；没有替换receipt或注入投影异常。固定16条历史、大窗口及显式无工具schema仍是局部文本控制，不扩为工具/权限/nsjail验收。

| 运行 | 身份与原Steer | dispose资源采样 | 恢复 |
| --- | --- | --- | --- |
| 23918/exit0 首组 | runner22437/监督22454/host22470/stdio22475/recovery22534；receipt49c351c3-78c0-4f83-a0d3-f5c4088be0e1；entry029e0f68-4b27-4c22-b743-5eed209e2027/seq41 | resolve回调数次await读盘/查询后测得project disposed/lease0、stdio不存在；不能追溯称resolve回调首次await前已测量 | 原46→70/restore70，HTTP非system20精确replay加input，原Steer一次 |
| 59240/exit0 加强组 | runner22633/监督22645/host22676/stdio22684/recovery22702；receiptcfbeea0d-3eac-4dbc-b2e6-d4051cf9eead；entryca2807cc-7595-4ae7-bcc8-2d4f909030f4/seq41 | resolve回调首次await前同步采样并断言project disposed/lease0、已观察stdio22684不存在，输出resourcesSampledBeforeFirstAwait=true；之后才读盘/查询 | 原46→70/restore70，HTTP非system20精确replay加input，原Steer一次 |

两组原公开steerTurn在provider首delta返回accepted，原业务stream一次/7个delta。保存时run running/revision13/lastSeq12；唯一item/receipt的operationId为steer-local:steer:b-local-steer。dispose回调读盘46条，原operation terminal seq42为cancelled/result aborted/messages18；唯一宿主turn_result seq45为error/model_error，含两条同文agent_invalid_state：Inbox item b-local-steer cannot be discarded in its current state。applied/unapplied均0。两条诊断不据此推导两次discard；本组没有直接量测sidecar pending/Context/mailbox内部。

保持连接的原client实际收到全部15个事件，末三条为turn_failed、error(agent_invalid_state)、turn_completed(model_error)，与持久事件逐值核对。Gateway run completed/revision16/lastSeq15仅表示该registry终止映射，不是业务成功。与90947真实socket断连的client12事件、project active/lease1分别登记；这里dispose后的资源释放也不证明原Steer已交付。

原Gateway同请求重试及独立Gateway查询完整record/events、重放全部15事件，JSONL不变/模型0；独立storage先restore再queryCommitEntries，原receipt/entry恰好一条。随后新turn主HTTP200/21条含system，非system20条精确匹配原生replay加input，Steer正文一次，单success；日志46→70/正式restore diagnostics[]。新turn后旧query/receipt/全部旧facts及原JSONL字节前缀保持，旧ledger仍cancelled/aborted。两组这些断言均在原运行执行，首组未运行后来新增的首次await前采样断言。

复核实际路径src/cli/LocalGatewayLifecycleBundle.ts:30-87：disposePromise合并调用，先停止admission，再等待subagent/providers/router/MCP/project/execution/telemetry；disposeStep捕获错误只warn，故本组以实际project/租约/已观察PID作局部证据，不能只据Promise返回声称全资源树排空。此前误猜src/cli/local-gateway路径的失败读取不计覆盖。首次await前采样限定为resolve回调开始执行时，并非Promise内部状态改变的精确瞬间；磁盘和公开查询在其后的await读取。

两组B_LOCAL_GATEWAY_ASSERTIONS pass，恢复worker和SSH均exit0，finally完成。原worker业务settled、local.dispose/正式restore/ready后才被监督SIGKILL，**不是在途宿主崩溃**。临时JSONL由finally删除，长期证据为工具输出和复跑命令。补X09、四场景主动卸载/已结束宿主替换及UNI-03/05/06/07/08局部证据；在途Steer宿主崩溃/dirty替换、unknown权威结算、并发generation、全资源树及跨owner共同验收仍缺。B-X09-001保持P1/open；13模块partial、X03 partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持，目标active。

本节收尾：18份Markdown/205处本地链接、15个shell块zsh -n/15个外层Node语法、AST还原后的local worker语法均通过；13模块partial、X08 blocked、五P1/一P2 open检查及B路径git diff --check通过。ps核对两组10个runner/监督/host/已观察stdio/recovery PID均不存在，59240已exit0，无待完成执行会话。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，B外unstaged仍仅既有pnpm-lock.yaml 419增/415删。本轮仅写B四台账与复跑说明，无生产/测试/公共协议、相邻台账或memory写入，无commit/push/deploy；目标仍active。

## X09 完整 local Gateway Steer 保存后真实断连与重启（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)新增 `B_LOCAL_STEER=1 B_LOCAL_NO_TOOL_SCHEMA=1` 正常组，另加 `B_LOCAL_STEER_SAVE_DROP=1` 为保存后断连。真实createLocalGateway/ProjectRuntimeRegistry/ProjectSessionFactory/RuntimeBundle、默认stdio CLI、原生project JSONL及真实GatewayWsConnection/GatewayWsClient/RemoteGateway均执行。16条fixture历史；大窗口SDK配置触发原公开重建，writer恢复游标一致。原模型runtime仍发送真实Qwen HTTP，hook仅首delta通过公开steerTurn提交item；显式无工具schema/none，不作工具权限、nsjail或默认工具选择验收。

原JsonlTranscriptWriter.recordDurableMessage包装调用原方法，只有queueItemId=b-local-steer保存后才触发socket关闭并延迟150ms返回；正常组相同包装只读。不是磁盘故障、typed commit unknown或替换receipt。原worker业务settled、正式restore、local.dispose与ready全部完成后，监督才SIGKILL等待进程；独立恢复worker新建完整Gateway。因此本节是跨宿主重启，**不是在途宿主崩溃**。连接的服务端接线沿用已有loopback harness，不代表生产HTTP upgrade/认证部署。

| 运行 | 身份 | 保存与原终态 | 独立恢复 |
| --- | --- | --- | --- |
| 48852/exit0 初次断连 | runner19646/supervisor19659/host19696/stdio19722/recovery19838 | receipt f954138f-d68a-4073-a487-06fcec557c65；entry655a13b5-0556-4d49-a76d-f8b872fde60e/seq41；原46条，cancelled/aborted ledger messages18，宿主error | 46→70/restore70，HTTP非system20精确replay+input，原Steer一次 |
| 45493/exit0 无断连对照 | runner20350/supervisor20362/host20375/stdio20381/recovery20388 | receipt8f93b018-9d17-4131-b570-8d60412d29c9；entry15064f72-6f76-409e-b027-2264bd31881a/seq41；单applied，原success/ledger completed messages20，原61条 | 61→85/restore85，HTTP非system21精确replay+input，原Steer一次 |
| 90947/exit0 加强断连 | runner20507/supervisor20519/host20528/stdio20533/recovery20543 | receiptbd606537-cf5c-444a-b8e0-4e8b074f8be5；entry622e8f6c-71af-4d29-b742-aacb06dbbcee/seq41；原46条，cancelled/aborted ledger messages18，宿主error | 46→70/restore70，HTTP非system20精确replay+input，原Steer一次 |

三组item唯一保存、commitOperationId均steer-local:steer:b-local-steer。新建storage先restore再queryCommitEntries，原receipt/entry精确匹配且查询恰好一条；重启后和新turn后重复核对。增强组原client收到12条（启动/模型选择、7个text delta及assistant_block），为持久15事件的精确前缀，无applied/unapplied/完成事件；真实socket关闭报Gateway WebSocket closed。服务端随后产生turn_failed/error/turn_completed，另有final error；初次断连完整frame输出显示这四帧sent=false，sent仅代表socket OPEN下的send调用而非ack。

断连组原operation terminal seq42为cancelled/result aborted/messages18；宿主turn_result seq45为error/model_error，两条相同agent_invalid_state，内容为Inbox item b-local-steer cannot be discarded in its current state。持久事件applied/unapplied均0。Gateway run为completed/revision16/lastSeq15，result.finishReason=model_error；completed是此registry的终态映射，不能称业务成功或Steer已交付。原stdio已退出，project仍active/sessionLeases1，非整个Gateway卸载。

正常对照provider stream2，首流7 delta、续流8 delta；单steer_applied seq13，单完成事件seq25，Gateway completed/revision26/lastSeq25，宿主与ledger均success。JSONL seq41原Steer唯一保存，ledger messages20。两断连组原业务stream1；额外session-title HTTP不计Loop stream，独立恢复主HTTP200。并未用模型答复文本代替receipt或应用事件核对。

原host重连（断连组新interaction binding generation2）及独立Gateway各自查询完整record/events，原请求（含原sdkSessionConfig与timeoutMs）重试只重放原全部15或25事件，JSONL逐值不变/模型0。独立恢复正常组首次原请求重试也走同一真实WebSocket。后续新run steer-restart实际HTTP精确原生replay加input，原Steer正文一次；旧query/receipt、所有旧turn/operation facts及原日志字节前缀保持，新turn单success。加强两组对此有内嵌断言；初次组原前缀和完整query/receipt亦有断言，但未追溯声称运行了后来新增的ledger全值及Steer次数断言。

失败及输出限制：76923/exit1，runner19968/supervisor19984/host20142，主HTTP200但首text delta前terminated，session-title另fetch failed；未调用steerTurn、未保存item，不能算X09失败反例或覆盖。重新远端/v1/models仍有Qwen3.5-27B后，同配置45493完成。48852工具展示截断；其返回字符串仍可完整JSON.parse，随后单独提取首/恢复JSON核对exit、receipt、ledger、正式restore及HTTP，保留展示限制；90947减少frame/旧stream明细输出后完整打印，不抹去首轮。

只读接线范围：RemoteGateway.ts:174-179；GatewayWsConnection.ts:40-64,148-173,276-281；InProcessGateway.ts:889-908,1569-1582,1623-1629,1800-1825；SessionRouter.ts:307-315；run/RunRegistry.ts:242-264；JsonlTranscriptWriter.ts:93-120；CommitReceipt.ts:54-95。socket close调用原abortTurn、公开steer映射原handle，registry duplicate只回放原持久事件；RunRegistry将非aborted_streaming的turn_completed映射completed，解释本次model_error仍completed。不额外立B重复ID，不修改相邻组问题。

本节推进X09、四场景运行断连/已结束宿主替换、UNI-03/05/06/07/08局部证据；本次未直接观测sidecar Context/pending或mailbox内部，上一节独立sidecar直接观测不能冒充本组测量。新turn成功不关闭旧Steer未交付、B-X09-001或宿主SIGKILL无turn_result的旧恢复缺口。13模块partial、X03 partial、X08 blocked、五P1/一P2 open、UNI partial/blocked及goal active保持。无生产/测试/公共协议修改，原临时目录与SSH由finally清理。


本节核验：18 Markdown/200本地链接/15 shell zsh -n/15外层Node语法通过；local worker由TypeScript AST还原src插值后独立node --check通过。13模块partial、X08 blocked、五P1/一P2 open逐行核对，git diff --check通过。ps核对本节18个runner/supervisor/host/stdio/recovery PID均不存在，所有本轮工具session已终止。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；B外unstaged仍仅既有pnpm-lock.yaml 419增/415删，staged列表保持。只改四台账和reproduce-local-gateway-compaction.md，不提交、推送或部署；在途Steer宿主崩溃、主动卸载返回点、unknown与共同验收仍未完成。

## X09 保存后取消的 pending、Context 与 mailbox 直接观测（2026-10-18）

复跑使用[独立 sidecar 命令](reproduce-process-resume.md)，共同设置 `B_PROCESS_MODES=steer B_STEER_CONTEXT_PROBE=1`。原默认factory、真实jinan40 Qwen3.5-27B、TCP sidecar、JSONL writer和独立读盘child均实际执行；未修改生产代码、测试或协议。新增包装器仅记录原ContextStore validate/reserve/apply、原callModule返回/拒绝、原pending Map set/get/delete，以及宿主原SteerMailbox claim/ack/record/close。原返回值/Promise/异常继续传递；同步日志及Promise observer可能改变时序，以下仅证明本次调度。sidecar使用显式resume/ack/cancel协商，不能代替生产CLI默认或完整local Gateway Steer入口。

| 组与会话 | 原宿主 / sidecar / reader PID | receipt / entry（sequence20） | 观测 |
| --- | --- | --- | --- |
| 保存后cancel，保留连接：49836，exit0 | 15362 / 15375 / 15378 | `19b554a4-509a-45dd-bc96-b2a4a5c9a7fc` / `8131ae08-3204-4bc6-a06b-091fff9c8dc2` | provider/stream/execute/factory各1；重连0/不丢响应；单operation cancelled、宿主error，applied/unapplied0 |
| 无cancel/无丢响应：90214，exit0 | 16254 / 16372 / 16373 | `8603bebe-5df4-419e-8717-ce475c640ed9` / `27464e27-9b76-40f7-ab5c-042758fd4807` | provider/stream2、execute/factory1；单success/completed；单Steer apply/ack，unapplied0 |
| 保存后cancel，再丢响应/重连：59247，exit0 | 16642 / 16653 / 16661 | `274a092b-cfeb-42cb-8af8-97223f7537b1` / `7a68800f-adee-4c35-ba5a-e7e39420bd01` | provider/stream/execute/factory各1；重连1；单operation cancelled、宿主error，applied/unapplied0 |

三组durable commitOperationId均为 `b-steer-turn:steer:b-real-steer`，原run/operation为 `b-steer-run/b-steer-operation`。响应receiptId/operationId与实际durable_message.runtimeCommit逐值断言相等，响应inReplyTo也与原pending request.messageId相等；不是仅凭相同item文本推断保存因果。

保留连接组原sidecar顺序（probeSequence13–20）：
1. persist_steer call进入 → 原pending set（`module-call-dcem76w4ttg`）。
2. abort reason=`B_CANCEL_AFTER_STEER_SAVE` → 原pending delete=true → 原call拒绝 `SidecarAbortError`。
3. 原Loop返回 `aborted/aborted_streaming`，Context最终revision1/messages2/steers0/receipt1。唯一mutation为此前assistant保存，**没有**Steer apply尝试/Steer mutation receipt。
4. 宿主在保存后延迟150ms再发送原ok=true/entries receipt响应，send返回；原server随后对同key执行get=false。取消前存在pending、取消删除和迟到响应查空直接可见，非由最终未应用反推。
5. cancel响应另有ok=true/cancelled=true。宿主mailbox原claim从offered变claimed，ack调用0；原close进入时仍claimed，原record(discard,turn_ended)拒绝 `SessionDomainValidationError/invalid_inbox_mutation`，原close亦拒绝，失败后内存项仍claimed。磁盘仅insert/claim而无discard；唯一宿主turn error含两条相同agent_invalid_state。只观测到一次mailbox.close/一次discard尝试，两次diagnostic不是两次domain discard。

无取消组同key `module-call-ri6zvwqtzeq` 则set → get=true → delete=true → 原call返回成功receipt → reserve owner commitOperationId → 单apply（actor=`host.steer.before-complete`，revision1→2/messages3/steers1），mutation.commitReceiptId/operationId精确匹配原保存。mailbox ack=true且pending变空，close返回[]；后续真实provider响应使Context最终revision3/messages4/steers1/receipt3。独立trace child16375读回137条/2 provider logs，每个modelCall query各13条，completeness complete/reconstructable true；这是无取消局部对照，trace complete不覆盖取消业务合同。

丢响应组直接观测相同set→abort→delete=true→SidecarAbortError→Loop aborted及Context revision1/messages2/steers0/receipt1；原保存响应被拦截后关闭真实TCP connection，重连1次。该组只有cancel send记录，**没有收到cancel ack、没有迟到响应get记录**，不移用保留连接组的get=false证据。原mailbox同样claim后无ack，close/discard一次拒绝，宿主error含同文两诊断。日志模型及错误事实不因重连升级为成功交付。

两取消组分别设置 `B_STEER_CONVERSATION_RETRY=1`：独立child15381/16665读取原完整25条JSONL、向同文件续写至47条；各自execute/prepare/实际HTTP1、tools0、单success `B_STEER_RECOVERY_OK`。实际HTTP roles为user/assistant/user/user且原Steer正文恰好一次；原durable entry/receipt和旧operation全部记录逐值保持，diagnostics[]。这是手动完整replay构造新session/新turn，不是resumeAgentSession、原operation续流或宿主崩溃恢复；宿主旧error与operation cancelled仍在。新turn开始后probe包装也可能记录后续Context，本节原Context只取新turn开始前已输出的context-final。

失败保留：
- 首次生成child遗漏Context方法包装for块闭合，outer syntax通过但child `node --check` Unexpected end of input；命令exit1，**未启动业务或SSH**。补闭合后两层语法通过。
- 24709/exit1，parent15869/sidecar15878：无取消基线沿用“必须丢响应”断言false!==true，尚未独立读盘或打印Context evidence；不作业务失败/通过。
- 47663/exit1，parent16037/sidecar16052/reader16056/trace16059：修正前置断言后原success/单apply/ack及37条JSONL已打印，末尾仍要求cached_module_response_replayed，因该组未断连而失败。仅该重放断言不适用，原输出保留，不能把整次脚本记exit0。修正为仅断连组要求缓存后90214完整通过。

只读补核对：ContextStore.ts:53-145，loopContext.ts:13-99，hostTurnCallbacks.ts:23-65，agentLoopSidecarServer.ts:136-145,486-514，HostSteerCommit.ts:20-58，SteerMailbox.ts:107-149，TurnSteerDelivery.ts:32-48,73-77，TurnRunner.ts:350-360,385-390,572-622，SessionDomainValidation.ts:98-109,486-498。durable_message消费domain claimed inbox，内存mailbox要等确认ack移除；TurnRunner缓存同一close Promise，正常路径await拒绝后catch/finally再次等待该拒绝，符合单次close却两诊断的原调用链。只登记上述符号read/partial，不把静态链替代所有调度实测。

本增量推进X09、运行断连与UNI-03/05/06/07/08的局部证据：保存、receipt交付、Context应用、mailbox确认、operation与宿主终态分开。B-X09-001仍P1/open，A-STEER-001的ack后project抛错未在本次注入；宿主SIGKILL后高层replay跳过Steer的旧证据也不被本次新turn成功覆盖。13条模块partial、X03 partial、X08 blocked、五P1/一P2 open、UNI partial/blocked和原目标active保持。全部子进程/SSH已记录正常终止、临时目录由原finally删除；本节原始证据为工具输出和可重跑文档命令，未保留临时JSONL作为长期产物。


本增量核验：18 Markdown/195本地链接/15 shell zsh -n/15外层Node语法通过，新增process-resume childCode由TypeScript AST提取插值后独立node --check通过。13条模块partial、X08 blocked、五P1/一P2 open由脚本逐行核对；git diff --check通过。最终ps核对本节18个parent/sidecar/reader/trace/retry PID均不存在，所有工具session终止。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；B以外unstaged仍仅既有pnpm-lock.yaml（419增/415删），现有staged列表保持。修改仅B的四台账与reproduce-process-resume.md；未提交、推送或部署。完整local Gateway Steer入口、生产高层恢复/旧operation交付、并发generation及共同验收仍缺，下一步沿这些原门禁补证，不以本节交接或反例通过完成目标。

### X09 Steer 无取消、无丢响应的当前正对照（2026-10-18）

同一[独立 sidecar 命令](reproduce-process-resume.md)以 `B_PROCESS_MODES=steer B_STEER_CONTEXT_PROBE=1 B_STEER_NO_CANCEL_BASELINE=1` 运行，外层 `B_PROCESS_ASSERTIONS pass`、exit 0；父 62069、原 sidecar/host 62116、reader 62127、独立 trace reader 62128，replacement=0、reconnect=0、SSH exit 0，finally 清理完成。使用真实 Qwen3.5-27B、真实 TCP sidecar、原生 JSONL writer 和显式 resume/ack/cancel capability；工具执行 0，provider/model stream 各 2，唯一 success 文本为 `B_REAL_STEER_OK`，host result 与 operation terminal 均 completed，entryCount=37。

原 Steer 唯一 durable entry 为 sequence 20、entry `24f78d11-2fc7-48cb-bb85-e990c2ddce7d`，receipt `5e07a341-9842-41b3-9bd0-ec13016c3c48`，operationId `b-steer-turn:steer:b-real-steer`；facts 为 inbox `insert` seq8、`claim` seq19、step completed seq21/35，`steer_applied` 1、`steer_unapplied` 0。pending map 对该 persist call 的顺序是 `set → get=true → delete=true → call return`，响应 receipt 的 entry/operation 与磁盘 durable fact 精确一致。

Context probe 记录了正常两轮边界：首 assistant apply 使 revision `0→1`、messages `1→2`；Steer apply 使用同一 receipt 使 revision `1→2`、messages `2→3`、steers `0→1`；最终 assistant apply 使 revision `2→3`、messages `3→4`、steers 保持 1。mailbox 顺序为 record(insert) → claim（内部 record(claim)）→ ack=true（pending 清空）→ close=[]；未发生 discard 或异常。独立 replay diagnostics=[]、Context admission/completed pairing 均 accepted、recovery state=terminal；runtime trace 为 complete/reconstructable（137 records，独立查询 provider logs=2）。

该正对照只证明本次无取消、无丢响应调度的正常保存/投影/确认链，且 probe 的同步观测可能改变时序，sidecar capability 也不是生产 CLI 默认能力。它与前述取消组的 pending delete 后迟到响应、Context 未 apply、mailbox claimed/非法 discard 形成局部因果对照，但不关闭 B-X09-001、A-STEER-001、旧 operation/跨 owner 交付或完整 Gateway/生产共同验收；X09 继续 `partial`，模块与 UNI 状态不升级。

## 基线与工作区

- worktree：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`
- branch：`standalone_alpha1_clean_1009`
- 启动 HEAD：`44440c9fd23eacc73d0826e662f746bd28da5aa1`
- 启动时 `git status --short`：既有修改覆盖 architecture docs、AgentLoop/Context/TurnRunner/transport/gateway/sandbox/session/tool 生产文件及多组测试；另有 `scripts/agent-runtime-review.mjs`、`src/agent/runtime/observation/EntityTracking.ts`、`src/sandbox/SessionExecutionModule.ts`、`src/sandbox/SessionExecutionTracking.ts`、审核测试和 `docs/architecture/runtime-review-20261016/A,C/` 等未跟踪/已存在审核资料。本轮仅新增 B 目录文档，未恢复、清理或覆盖既有改动。
- 旧 AR 原始记录当前不可定位；`artifacts/agent-runtime-review-20261016/` 中历史 baseline/TAP/stdio/TCP 产物不继承为本轮通过证据。

## 本轮阅读与命令

| 命令/动作 | 结果 | 限制 |
| --- | --- | --- |
| `pwd && git status --short && git rev-parse HEAD && git branch --show-current` | 通过 | 记录 worktree、基线和 dirty 范围 |
| `sed`/`rg`/`nl -ba` 读取 AGENTS、唯一权威索引、runtime contract/migration/internals、lifecycle、插件/extension/sandbox/ACP SOP 及 B 组源码/测试 | 通过 | 截断输出不作为完整阅读；覆盖表登记了实际逐行范围 |
| `pnpm exec tsx --test tests/agent/runtime/context-store.spec.ts tests/agent/runtime/commit-receipt.spec.ts tests/agent/loop/loop-plugins.spec.ts tests/agent/loop/phase-boundaries.spec.ts tests/agent/loop/provider-retry-prompt-snapshot.spec.ts tests/agent/session/steer-mailbox.spec.ts tests/agent/session/turn-steer-delivery.spec.ts tests/agent/modules/steer-commit.spec.ts tests/agent/request/request-policy.spec.ts tests/agent/loop/loop-commit-units.spec.ts` | 123 passed, 0 failed | deterministic local tests；不代表真实 provider/跨进程/部署 |
| `pnpm exec tsx --test tests/agent/loop/B-runtime-review.spec.ts tests/agent/modules/B-model-contract.spec.ts tests/agent/runtime/context-store.spec.ts tests/agent/runtime/commit-receipt.spec.ts tests/agent/runtime/commit-candidate-isolation.spec.ts tests/agent/loop/phase-boundaries.spec.ts tests/agent/loop/provider-retry-prompt-snapshot.spec.ts tests/agent/session/steer-mailbox.spec.ts tests/agent/session/turn-steer-delivery.spec.ts tests/agent/modules/steer-commit.spec.ts tests/agent/request/request-policy.spec.ts tests/agent/loop/loop-commit-units.spec.ts tests/agent/runtime/observation-transport.spec.ts tests/session/compaction-replacement-failure.spec.ts tests/session/compaction-replacement-writer.spec.ts tests/session/compaction-lifecycle.spec.ts` | 108 passed, 0 failed | 本轮扩展 deterministic/local 命令；不代表真实外部 provider、断连重放或部署 |
| `pnpm exec tsx --test tests/agent/runtime/runtime-subprocess.spec.ts` | 2 passed, 0 failed（stdio、tcp） | fixture provider；证明真实子进程 transport、owner receipt、Context 和 trace CLI 正常路径；不证明外部 provider 或断连重放 |
| `pnpm exec tsc -p tsconfig.json --noEmit --pretty false` | blocked | 现有 D/E 组测试类型错误：`D-sidecar-unknown-failures.spec.ts` 的 `ModuleRequest`/回调类型、`E-observation-review.spec.ts` readonly 写入、`session-execution-entities.spec.ts` 缺 SDK entities 模块及隐式 any；未将这些归因于 B 组 |
| `npm run build -- --outDir /tmp/pilotdeck-b-review-dist` | 编译源码成功，但命令链仍调用项目 build 脚本 | 环境脚本先清理/生成共享 `dist`（其内容被 `.gitignore` 忽略）；后续不把该结果当独立临时输出证据，未修改源文件 |
| `git diff --check` | 通过 | 仅 whitespace 检查，不是契约验收 |

## 证据分类

- deterministic stub/local：上述 123 个 B 组相关测试；验证 Context 深隔离、revision/reservation、receipt unknown、插件 effect/cleanup、压缩提交、Steer FIFO/claim/ack、请求 policy/retry snapshot、工具结果投影和 close-pair。
- 局部运行证据：真实 vLLM 单 turn/native read_file/Gateway 历史与 SIGKILL 查询；独立 sidecar 非幂等追加和 Steer 保存响应丢失后的缓存复用、SIGKILL 替换拒绝旧 execute、listener close 返回时仍 active；真实 summary 提交前后 SIGKILL 的独立恢复请求；同 sink 两 producer 的 turn/modelCall 独立 query 与 receipt/entry 匹配。X02/X03 六态 JSONL 故障注入另验证失败后 short-circuit、原候选投影恢复与 unknown 门禁；具体限制见末节。
- 未完成/未验收：真实sidecar取消已出现B-X08-001重复补偿/缺结果、B-X09-001保存后Steer取消清理失败，独立 sidecar 在途 operation 完整结算、旧 generation/迟到响应、业务 drain、compaction unknown/auto-manual 并发与真实崩溃后投影恢复；Linux/nsjail本基线已有D完成run原产物，但overallFAIL（取消/unknown-effect失败、三model未跑）；真实权限/工作区边界、完整 SDK/ACP/UI、跨 owner 共同验收、部署和迁移。已有非幂等追加、真实 compaction 和同 sink 双进程局部证据，不能再概括为全部缺失；unknown/宿主终态与 Steer ack/投影分歧仍在。
- 发现问题不自动授权修复；本轮没有弱化测试、修改生产代码或提交部署。

## 后续共同条件

先修复并复验 B-M16-001、B-M07-001，再由相邻组共同运行 X02/X03/X04/X08/X09 的双端场景；任何相关源文件变化后，覆盖行号、问题证据和测试结果全部失效，必须重新逐函数读取。

## 补读的责任边界

- `AgentLoopInput` 将 session/turn/messages、execution identity、persistence receipt、Steer mailbox 和 observation 作为宿主显式输入；没有隐式全局 Context 或 plugin writer。`createHostTurnCallbacks` 只把 `persist_message`、`commit_compaction`、`persist_steer` 等窄调用映射成 host callbacks，并检查 receipt identity。
- `createHostContextRuntime` 和 `createDurableContextRuntime` 只负责 Module Protocol/持久化适配，compaction operation 由 recorder 生成，Context mutation 仍回到 M05；`createPermissionAwareToolPort` 将授权与执行分开，`createToolSchedulerPort` 不拥有终态。
- sidecar server 的 `ModuleOperationHost`、`SidecarStreamReplayStore`、connection generation 和 `result_unknown` final 处理保留 operation/stream 身份；client 校验 module instance、sequence 和 request identity，最多尝试一次 resume/reconnect。fixture-provider stdio/TCP 子进程正常路径及显式 TCP resume 的真实模型/只读结果局部重放已有证据；默认 CLI 禁用 resume，accepted EOF 的宿主降级反例和完整恢复缺口仍保留。
- M07 `LoopPluginRuntime.initialize` 在 `units.clear()` 后仍向 `entries` 追加实例，并未重置 `finished`、`disposed`、`retries`、`teardownDeadline`；这直接支持 B-M07-001，而非仅从测试缺失推断。
- M16 `ensureToolResultPairing` 只消费 call 对应的一个 result，未报告 `resultsByCallId` 中剩余 key；这直接支持 B-M16-001。`ContextStore.validateToolProjection` 会拒绝进入 Context 的 orphan/duplicate，但无法恢复已在 pairing 层丢弃的事实。

## 四场景与 UNI 复验条件

启动缺失需要 production manifest 中分别声明 required/optional/safety capability，并证明初始化失败回滚；运行断连需要真实 stdio/TCP 断开后以同一 operation/stream identity replay 或 `result_unknown` 结束，且不重复工具副作用；主动卸载需要停止接单、排空在途操作、释放句柄并报告超时残留；替换需要新 generation 只接收新 scope，旧 operation/迟到响应仍按旧 identity 结算。当前仅 fixture-provider stdio/TCP 正常路径已完成，断连/替换/重启条件仍未被本地测试完整覆盖。

UNI-01–UNI-08 的当前状态见 README：核心 owner 和 adapter 接线为 `partial`，UNI-08 为 `blocked/partial`。后续已补同 sink 双进程/独立查询和真实副作用断连局部证据，但两个 B P1、unknown/投影故障、并发/取消/generation、完整生命周期与共同复验仍未关闭。

## 覆盖完整性核对

本次范围反查以 `agent-runtime-migration.zh.md` 的 M05/M06/M07/M08/M10/M11/M16 维护卡和 X02/X03/X04/X08/X09 表为索引，新增入口均已登记到 `coverage.md`：

- M05 不仅覆盖 `ContextStore`，还覆盖 `loopContext` 的 reservation、receipt、unknown、failed projection 和 recovery 全部写入函数。
- M06 不仅覆盖 `AgentLoop` 主循环，还覆盖 `LoopCommitUnitRuntime`、工具 batch/event-pump、`RunFinalization`、`TurnFinalizer` 和 aborted response 的关闭责任。
- M07/M08 覆盖 composition/loader/ordering、plugin effect、compaction support、overflow stop 和 builtin policy；未把 M07 的策略建议当作 M06 控制流。
- M10/M11/M16 覆盖 Steer 的 durable-first commit、canonical request preparation、tool call collection、pairing、supplemental projection、Context apply 和 close-pairs；M14/M12/M04 仅登记为共同复验的另一端。

上述矩阵登记已读入口和范围，不足以证明全部 B 函数无遗漏；任何上述源文件变更都必须重新核对行号和这份矩阵，阅读覆盖也不能替代行为验收。

## 阶段性续审命令与结果（2026-10-17）

以下为按追加顺序保留的运行记录。早期“仍缺失/阻塞”仅描述当时证据；当前结论以“证据分类”、交接矩阵及其后的 unknown/Steer 补证为准。原命令失败、总数和失败尝试不追溯改写。

| 命令/测试 | 结果 | 证据边界 |
| --- | --- | --- |
| `pnpm exec tsx --test tests/agent/modules/tcp-sidecar-transport.spec.ts` | 13 passed, 0 failed | 源码路径 fixture；覆盖 TCP reconnect、stream resume、deadline unknown、CLI 子进程 restart before/after effect、stdio/TCP Steer；不是外部 provider 或生产部署 |
| `pnpm exec tsx --test tests/agent/session/manual-compaction-controller.spec.ts tests/agent/session/native-compaction-process-recovery.spec.ts tests/session/compact-snapshot-crash.spec.ts tests/session/transcript-replay-compaction.spec.ts` | 22 passed, 1 failed | `native-compaction-process-recovery.spec.ts` 等待 `before.before-commit.ready.json` 超时；其余 JSONL snapshot/replay/compaction recovery 通过，不能宣称 SIGKILL native recovery 完整 |
| `pnpm exec tsx --test tests/session/agent-publication-rollback.spec.ts` | 5 passed, 2 failed | settled sidecar resume 和 result_unknown reconciliation 断言失败；unresolved/incomplete fail-closed 通过；属于当前 checkout 的相邻 session 证据，不自动归因或关闭 B issue |
| `command -v nsjail` | 无输出/命令不存在 | 当前 Darwin 环境没有 Linux nsjail 验收条件 |

这批结果把“断连/重启完全未执行”细化为“源码 fixture 的局部 reconnect/restart 已执行；native SIGKILL、session resume、真实 provider 的工具/sidecar 扩展、nsjail 和跨组 owner 共同场景仍未完成”。`B-M16-001`、`B-M07-001` 以及 X08 blocked 状态不变。

## 阻塞复核（同一 checkout）

为区分偶发观察超时和稳定缺口，以下测试在本轮又以单项过滤方式独立运行，结果保持一致：

- `pnpm exec tsx --test --test-name-pattern='resume restores a settled sidecar operation' tests/session/agent-publication-rollback.spec.ts`：仍失败，期望 `success`，实际 `error`。
- `pnpm exec tsx --test --test-name-pattern='resume reconciles a result_unknown sidecar operation' tests/session/agent-publication-rollback.spec.ts`：仍失败，期望 `executeCalls=1`，实际 `0`。
- `pnpm exec tsx --test --test-name-pattern='native summary failure' tests/agent/session/native-compaction-process-recovery.spec.ts`：仍在 `before.before-commit.ready.json` 等待阶段超时。

这些是当前 checkout 的稳定反例/环境阻塞，不能作为 B-M16-001 或 B-M07-001 已修复的证据，也不能把 session resume 或 SIGKILL transcript recovery 标成通过。Docker daemon（29.4.3）可用，但现有本机镜像列表没有 nsjail/sandbox 验收镜像；`command -v nsjail` 为空，故无法把容器可用性替代 Linux nsjail kernel 隔离证据。该环境探针阶段未发现本地主机 provider 凭据；真实 provider 证据随后通过远端 vLLM 临时转发补充，但不包含工具/sidecar 扩展。

## 追加续审证据（2026-10-17）

本轮继续只执行现有测试和环境探针，没有修改生产代码、测试或公共协议。

| 命令/测试 | 结果 | 对 B 的证据边界 |
| --- | --- | --- |
| `pnpm exec tsx --test tests/session/file-history-restart.spec.ts tests/sdk/session-transcript-restore-e2e.spec.ts` | 4 passed, 0 failed | 文件历史 checkpoint 经 JSONL transcript 重放、SDK portable transcript 导出/恢复、fresh Gateway 后续请求均通过；模型为 `TranscriptModel` 测试实现，不是真实 provider，不能关闭 X03/X04 或部署重启证据。 |
| `pnpm exec tsx --test tests/gateway/dialog-model-selection.spec.ts` | 23 个相关测试通过（包含 Gateway restart、model selection/replay）；使用测试模型实现 | 证明本地持久化选择和 transcript replay 的测试 provider 路径；不证明外部 provider、真实请求字节、M12 provider attempt 或跨组共同验收。 |
| `pnpm exec tsx --test tests/cli/model-provider-runtime-lifecycle.spec.ts` | 20 passed, 0 failed | provider generation 的 reload、lease drain、plugin MCP teardown、失败 staging rollback 和 Gateway dispose 局部通过；均为注入测试 provider/资源，不能替代真实 provider 或 nsjail。 |
| `pnpm exec tsx --test tests/agent/modules/C-port-contract.spec.ts tests/agent/modules/C-review-boundaries.spec.ts tests/agent/modules/D-dispatcher-drain.spec.ts tests/agent/modules/D-sidecar-unknown-failures.spec.ts` | C 组合同侧 16 passed；D dispatcher drain 2 passed；D unknown/fail-closed 8 failed（均为 `Missing expected rejection`） | 相邻组本地合同联合探针：C 的权限/工具/工作区/Steer 门禁和 D 的 drain 局部成立，但 D 的 `result_unknown` 失败场景未产生预期拒绝，不能作为 X08/X09 共同验收，反而保留跨组 unknown 语义缺口。失败不归因于 B 单独修复。 |
| `pnpm exec tsx --test tests/tool/nsjail-isolation.spec.ts tests/tool/session-egress.spec.ts tests/cli/session-sandbox-model-smoke.spec.ts` | 2 passed, 4 skipped；真实 nsjail/真实模型项目均因 Darwin/Linux rootfs/model URL 条件跳过 | session egress 的本地纯逻辑检查通过；没有 Linux nsjail kernel、真实模型、真实工具副作用或跨组沙箱证据。 |

上述新增结果只把可获得的本地重启/合同证据和跨组失败反例记录得更具体。真实外部 provider、Linux/nsjail、D unknown 共同失败路径修复后的复验、跨组 X02/X03/X04/X08/X09 双端场景仍缺失；B-M16-001、B-M07-001 及 X08 `blocked` 状态保持不变。

## 真实 provider 与远端 Linux 探针（2026-10-17）

本轮发现 `jinan40` 可达，主机为 Linux 5.15；其本地 vLLM OpenAI 兼容端点 `127.0.0.1:8000` 暴露 `Qwen3.5-27B`。通过临时 SSH 本地转发将该端点接入当前 worktree，配置只写入临时目录并在测试后删除：

| 命令/动作 | 结果 | 对 B 的证据边界 |
| --- | --- | --- |
| 远端 `curl /v1/models` 与 `/v1/chat/completions` | `/v1/models` 返回 `Qwen3.5-27B`；关闭 thinking、`max_tokens=64` 的 prompt 返回 `PROVIDER_SMOKE_OK`，`finish_reason=stop` | 证明远端真实 vLLM provider 当前可服务；不证明 PilotDeck 接线、工具调用或持久化。 |
| 当前 worktree `node --import tsx` + `createLocalGateway`，临时配置 `smoke/Qwen3.5-27B`，SSH 转发到远端 vLLM | 13 个 Gateway 事件；`model_request_started(provider=smoke, model=Qwen3.5-27B)`，7 个流式 delta 拼接为 `REAL_PROVIDER_PILOTDECK_OK`，随后 `assistant_block` 和 `turn_completed(finishReason=completed)` | 这是 M11 canonical request → M12 provider stream → Gateway turn 的真实 provider 局部证据，可支持 X04 的 provider 端实测；请求未包含工具调用，不能关闭 M16/X08，也没有 sidecar 断连、跨重启或跨组共同验收。 |
| 远端 `command -v nsjail`、rootfs/accept 镜像只读探针 | 宿主 `nsjail` 为空；`docker save` 两个 `pilotdeck-rocky9-*` 镜像的 tar 成员未出现 nsjail/rootfs manifest；尝试启动 rootfs 镜像时 Docker bridge 报 `Device does not exist`，accept 镜像没有 `/bin/sh`；Docker 仅显示 runc/AppArmor/seccomp/cgroupns | 远端 Linux 与 Docker 存在，但没有可执行、可审计的 nsjail acceptance path。容器隔离能力不能替代 nsjail kernel/process-isolation 证据，X08/UNI-08 和 D/SEP-07 相关阻塞保持。 |

| 当前 worktree 真实 provider + Gateway 重启 | 临时目录中第一轮真实 vLLM turn 返回 `FIRST_REAL_RESTART_OK`，销毁 Gateway 后重建同一 `pilotHome`，第二轮返回 `SECOND_REAL_RESTART_OK`；同一 JSONL transcript 读取 44 条记录、`diagnostics=[]`，包含两套 turn/operation/step/model/assistant/terminal 事件 | 补充真实 provider 下的持久 transcript 重启连续性，支持 X03/X04 的局部实测；仍不是 sidecar 进程重启、SIGKILL native compaction、真实工具副作用、迟到结果或跨组共同验收。 |
| 当前 worktree 真实 provider + `read_file` | 临时文件内容为 `REAL_PROVIDER_TOOL_OK`；真实 vLLM 先发出一次 `read_file`，Gateway 收到 `tool_call_started`、`tool_call_finished(ok=true)`、`tool_result_detail_available`，随后发起第二次 model request，4 个 delta 拼接为 `REAL_PROVIDER_TOOL_OK`，`turn_completed(completed)` | 补充 M16 原始工具结果到模型消息的真实 provider/native tool 局部路径；未使用 nsjail，不能证明执行世界隔离；未覆盖 orphan/duplicate、迟到结果、断连重放或 X08 共同验收。 |
| 当前 worktree 真实 provider + TCP sidecar 断连探针 | 临时 TCP sidecar 使用真实 vLLM host model；首个 stream event 后主动关闭连接。第二次稳定复跑均 `dropped=true`、`reconnects=0`，Gateway 事件含 `model_request_started` 后以 `error(code=agent_invalid_state, message=Sidecar connection closed before execute reached a terminal event.)` 和一个 `turn_completed` 结束 | 证明该次真实 provider 断连未成功恢复；原探针未保存协商 capabilities，不能据此判定已启用 resume 的实现失效。默认与显式 resume 的当前核对见下节；X08/X09 仍未共同验收。 |

真实 provider 结果只提升 X03/X04/M11-M12/M16 的局部证据级别；不改变 M05–M08/M10–M11/M16 的 `read/partial`、X08 `blocked`、UNI-01–08 `partial/blocked` 或两个 P1 open 问题。

## B P1 直接行为探针（2026-10-17）

本轮使用当前 worktree 的现有实现执行只读 Node/tsx 探针；没有修改源码、测试或协议。输出如下，作为两个 open 问题的行为证据补充：

| 探针 | 具体输出 | 结论边界 |
| --- | --- | --- |
| `ensureToolResultPairing` 传入 1 个 call、2 个结果（其中 `orphan` 不匹配） | `{"inputResults":2,"outputResults":1,"outputIds":["call-1"],"outputTexts":["first"]}` | 未消费的 orphan result 被静默丢弃；没有结构化错误或 `result_unknown` 保留，直接复现 B-M16-001。该探针未执行工具副作用，也不能替代 M14→M16→M05 双端验收。 |
| 同一 `LoopPluginRuntime` 完成第一次 `initialize` 后再次 `initialize` | `{"firstUnits":[{"id":"probe.beforeRequest",...}],"secondInitializeError":"Error: Duplicate lifecycle unit identity in AgentLoop plugin ordering at beforeRequest","unitsAfterSecondAttempt":[]}` | 第二次初始化因旧 `entries` 残留而触发重复 identity；`units.clear()` 不能清理完整 runtime 状态，复现 B-M07-001。 |
| 同一 runtime `dispose()` 后再次 `initialize` | `{"afterDisposeReinitializeError":"Error: Duplicate lifecycle unit identity in AgentLoop plugin ordering at beforeRequest","units":[]}` | dispose 后仍不能安全重入；旧 entries/lifecycle 状态继续影响 admission。该结果不证明 production composition 会重用实例，也不关闭替换/卸载共同验收。 |

这些探针只确认问题现象，不授权修复或改变责任归属。B-M16-001、B-M07-001 继续为 `P1 / open`；四类拔除场景、UNI-01–08 和 X02/X03/X04/X08/X09 的共同双端条件仍按 README/问题台账保持 `partial`/`blocked`。

## 断连协商与四场景缺口复核（2026-10-17）

本轮新增的是协商和装配证据，没有再次调用远端 provider 或执行工具副作用。HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`、branch 为 `standalone_alpha1_clean_1009`。

| 动作/命令 | 当前结果 | 证明范围 |
| --- | --- | --- |
| `node --import tsx --input-type=module`：创建默认/显式 capability 的 `AgentLoopSidecarServer`，经真实 TCP connection 发送 capabilities 请求 | 默认：`{"ok":true,"capabilitiesVersion":"1","resumeSupport":"none","resumeEnabled":false,"ackEnabled":false,"clientResumeGate":false,"executions":0}`；显式：`{"ok":true,"capabilitiesVersion":"2.0","resumeSupport":"streaming","resumeEnabled":true,"ackEnabled":true,"clientResumeGate":true,"executions":0}` | 握手未启动 execute；仅证明 capability 差异。client 要同时满足 connection.reconnect、stream、binding、supportsResume 和尝试次数限制才重连。 |
| Node spawn `node --import tsx src/cli/pilotdeck-agent-loop-sidecar.ts`，发送 capabilities，关闭 stdin 后等待 exit | `ok=true`、version `1`、execute `resumeSupport=none`、resume/ack `enabled=false`；child exit `code=0, signal=null` | 生产 CLI 装配实测，不是仅从源码推断；仅握手，不是生产部署或运行期重放。 |
| 默认 TCP server 控制请求：`resume` 携带 previousBinding，`ack` 携带 `lastAppliedSequence=0` | `{"method":"resume","kind":"response","ok":false,"code":"RESUME_UNSUPPORTED"}`；`{"method":"ack","kind":"response","ok":false,"code":"ACK_UNSUPPORTED"}` | 明确能力拒绝。首轮 ack 探针误用 `sequence` 而得到 `INVALID_ACK_REQUEST`；按现有调用改为 `lastAppliedSequence` 后才到达能力门禁，不把格式错误计为门禁证明。 |
| `pnpm exec tsx --test --test-name-pattern='capabilities do not advertise unsupported stream resume' tests/agent/modules/sidecar.spec.ts` | 1 passed, 0 failed | 默认禁用能力的现有测试。 |
| `pnpm exec tsx --test --test-name-pattern='TCP sidecar provider reconnects one live stream without duplicating the host terminal' tests/agent/modules/tcp-sidecar-transport.spec.ts` | 1 passed, 0 failed | 显式 streaming/resume/ack 的 fixture；断开 sequence 0 后 reconnect 一次、单 terminal、operation started/accepted/terminal；没有真实 provider 或真实工具副作用。 |

因此此前真实断连反例继续保留，但其归因收窄为“该次未恢复，能力协商未被记录”。不能从 `reconnects=0` 推导默认应当重连，也不能把显式 fixture 成功推广为真实 provider 通过。下一次真实探针需先记录协商结果，再记录相同 run/operation/request/stream、sequence、execute 次数、原 ledger unknown/terminal 和释放结果。

| 四场景/门禁/跨边 | 本轮明确的当前证据或缺口 | 保持状态 |
| --- | --- | --- |
| 启动缺失；UNI-01/04 | 默认不承诺 resume，显式请求有错误；required/optional/safety manifest 与初始化失败资源回滚联合矩阵仍缺 | partial |
| 运行断连；UNI-03/05；X08/X09 | 默认拒绝与显式 fixture 重连分开；缺显式协商后的真实 provider/工具结果重放、同 operation ledger、late result 与补偿单次提交 | X08 blocked；其余 partial |
| 主动卸载；UNI-07 | TCP server close 只关 sockets/listener，serve detach 只移除连接映射；缺 stop-accepting、pending host calls/provider stream/active execution drain 和残留报告 | partial |
| 替换；UNI-04/05/07 | 新 instance 拒绝旧 stream 的源码边界仍在；缺真实旧 operation 结算、迟到结果落点、新 scope 生效及资源释放联合证据 | partial |
| UNI-02/06/08；X02/X03/X04 | 握手未产生跨实体 sink 查询；既有真实 provider 和 Gateway 重建 transcript 只覆盖局部路径，未证明 effect 保存失败、compaction SIGKILL、prepared bytes/source revision 与双端同源查询 | partial/blocked |
| Linux/nsjail | 本轮未重跑环境探针；沿用前轮远端无可执行 nsjail acceptance path 的阻塞记录，不能用 TCP/CLI 测试替代 | blocked |

只更新 B 文档；两个 B P1 仍 open，所有既定 M/UNI/X 状态不升级，goal 继续 active。

## 显式 resume 的真实 provider 响应重放（2026-10-17）

本轮经临时 SSH 转发再次连接 `jinan40` 的 `127.0.0.1:8000`，`/v1/models` 当前返回 `Qwen3.5-27B`。探针通过 stdin 运行 `node --import tsx --input-type=module`，使用当前源码 `createAgentSession`、`createSidecarExecution`、`AgentLoopSidecarServer`、TCP server/connection 和 `streamModel`；没有持久化探针脚本、修改源码或测试。host 与 sidecar 同一 Node 进程，真实 provider 是远端 vLLM；transcript 为 `InMemoryTranscriptWriter`。

| 轮次/动作 | 实际结果 | 限制 |
| --- | --- | --- |
| 首轮：明确声明 resume；无工具列表 | capabilities `2.0`、`stream_accepted(resumeSupported=true)`；真实 provider request=1；HTTP 400：`tools must not be an empty array. Either provide at least one tool or omit the field entirely.`；`dropped=false`、reconnect=0、model_error 终态 | 请求体实际含 `tools: []`，未到达 text delta 注入点。保留失败，不算断连验证；该 probe 的 shell 退出 0 不代表 turn 成功。 |
| 第二轮：声明只读 `audit_read_only_probe`，prompt 明确不调用工具 | 真实 vLLM 返回 `REAL_PROVIDER_EXPLICIT_RESUME_OK`；tool execution=0；无 provider retry | 非空工具声明让请求到达原定注入点；没有执行工具，不证明 M14/M16 副作用重放。 |
| 注入点 | host 完成首个含 `text_delta` 的 model `stream_next` 后，在响应发送前 `active.close('b_drop_real_response')` 并抛错；`dropped=true`、`droppedResponseId=module-call-dwshzl3meaj` | TCP 连接确实关闭，但这是明确控制的响应发送前丢失；不是 SIGKILL、任意网络故障或 provider 连接中断。 |
| 协商与重连 | 初次捕获 capabilities `2.0`：execute resumeSupport `streaming`，resume/ack 均 enabled；两次 `handshake_completed`；`reconnect_started(attempt=1,lastAppliedSequence=2)` → `reconnect_succeeded(attempt=1)` | reconnect replacement 返回原始 TCP connection，第二次协商由 client 校验/observer 证明，wrapper 只捕获初次 capabilities payload。 |
| 响应去重与终态 | `pending_module_call_replayed(module=model)`、`cached_module_response_replayed(module=model)`；`providerRequests=1, modelStreams=1, executeRequests=1, factories=1, toolExecutions=0`；唯一 `turn_completed(result.type=success)`；final text `REAL_PROVIDER_EXPLICIT_RESUME_OK` | 只证明这次模型响应重放未重复 provider request；不等同于非幂等工具不重复。 |
| operation 记录 | 内存 transcript：started → accepted → terminal，各一次，同 run/operation/request，accepted/terminal 同 stream；terminal `outcome=completed,lastAppliedSequence=14`，无 result_unknown | 同进程恢复无需 unknown reconciliation；不能证明 host/sidecar 进程崩溃后恢复。 |
| 清理 | 两轮各自 session dispose、TCP listener close、临时 SSH tunnel 退出 `code=0,signal=null`；没有保留脚本或临时配置文件 | 只证明本探针可观察的清理返回；未查询 provider 资源树或 active execution 独立释放状态。 |

第二轮身份证据：

```json
{
  "runId": "b-real-resume-run",
  "operationId": "b-real-resume-operation",
  "requestId": "request-7a96a76e-fcf2-4a2c-8e49-fb79923c34e6",
  "streamId": "stream-6z09omowt25",
  "previousBinding": {
    "moduleInstanceId": "pilotdeck-agent-loop-instance-imsev9c5cah",
    "connectionGeneration": "pilotdeck-agent-loop-instance-imsev9c5cah-nz7mlfjf84b-mumvdnecbic"
  },
  "resumeLastAppliedSequence": 2,
  "terminalLastAppliedSequence": 14
}
```

这次成功更新“真实 provider 完全无成功重放”为“显式能力配置下模型响应有一次成功重放”。默认 CLI 仍不启用 resume；此前 `agent_invalid_state` 断连失败继续保留。M05–M08/M10–M11/M16 仍 `read/partial`，X08 仍 blocked，UNI-01–08 仍 partial/blocked，B-M16-001/B-M07-001 仍 open。下一证据边仍是工具结果/补偿、Steer、持久 transcript、跨进程/跨重启、同 sink 查询、nsjail 和共同 owner 验收；本轮不声明通过这些条件。

## 真实工具结果响应重放与 JSONL 读回（2026-10-17）

本轮仍用 stdin Node/tsx 探针、当前源码 session/default sidecar factory/TCP client/server/`streamModel` 和临时 SSH 转发；host/sidecar 在同一 Node 进程。工具为探针注入的 ToolPort，实际用 `fs.readFile` 读取临时 fixture；不是内置 `createReadFileTool`，没有经过 nsjail 或生产 scheduler。transcript 改用 `JsonlTranscriptWriter`，正常关闭 session/writer 后通过现有 `readTranscript` 重新读盘。HEAD/branch 不变，仅编辑 B 文档。

| 轮次/动作 | 当前输出 | 证据边界 |
| --- | --- | --- |
| 首轮：空参数 `audit_read_file`，首轮 prepare 强制该工具，maxOutputTokens=128 | 真实模型流提示 `repaired invalid JSON ... buf_len=3972` 和 `discarding repaired-but-truncated tool call`；providerRequests=1、toolExecutions=0、dropped=false、reconnect=0；唯一 error terminal：`Model response is incomplete; enable a recovery plugin to retry.`；143 条 JSONL、diagnostics=[]；探针 exit=1 | 没有到达工具执行或断连注入点。不能从此推导 transport 失败，也不把 JSONL 可读当成功。 |
| 第二轮配置 | `read_file` schema 要求字符串 path，ToolPort 仅允许临时 fixture 的绝对路径；maxOutputTokens=256；首轮 toolChoice=auto，后续=none；真实 Qwen3.5-27B 自行生成调用参数 | 配置变化明确记录，第二轮不视为首轮同条件复跑；调用/内容来自真实 provider 与实际文件读取，非返回值 stub。 |
| 注入点 | `execute_batch` 成功读取后、host response 发出前关闭 TCP 并抛错；`dropped=true,droppedResponseId=module-call-grojypdl209`；payload 含成功 result、原 toolCallId 和文件内容 `REAL_TOOL_RESPONSE_RESUME_OK` | 受控的响应发送前丢失；不是写副作用、provider 断网、迟到结果、SIGKILL 或部分保存。 |
| 协商/恢复 | version=2.0，execute resumeSupport=streaming、resume/ack enabled；`stream_accepted(resumeSupported=true)`；`reconnect_started(attempt=1,lastAppliedSequence=60)` → 第二次 handshake → `reconnect_succeeded` → `pending_module_call_replayed(module=capability)` → `cached_module_response_replayed(module=capability)` | 已完成执行结果复用缓存；保持原 operation/stream。不能据此更改生产 CLI 默认能力。 |
| 执行次数/业务结果 | providerRequests=2、modelStreams=2（工具前后各一次）；toolExecutions=1、executeRequests=1、factories=1、reconnect=1；errors=[]；唯一 success terminal，final text=`REAL_TOOL_RESPONSE_RESUME_OK` | 此次只读文件工具未重执行；第二次 provider 请求用于消费工具结果并回答，不是断连重试。 |
| 落盘读回 | 86 条 entries、diagnostics=[]；一个 assistant tool_call、一个 `tool_result_message`、一个最终 assistant message；started/accepted/terminal 各一次，terminal outcome=completed、lastAppliedSequence=77 | 工具 call/result 的 ID 相同，result timeline previousId 指向原 call；只证明正常关闭后的文件读回，未恢复新 session 或杀进程。 |
| 清理 | 两轮 session dispose、writer close、TCP listener close 均返回；临时 SSH 子进程 exit code=0；临时 fixture/transcript 目录删除 | 未改动源码、测试、协议；没有保留 fixture、transcript 或探针脚本作为归档产物，数值/身份来自本轮工具输出。 |

第二轮关键关联：run=`b-real-tool-run-2`，operation=`b-real-tool-operation-2`，request=`request-cf5b9677-62a0-4bdf-82a1-40dbe33b83a3`，stream=`stream-uve31bysh1`，toolCallId=`chatcmpl-tool-afb736a71d743e4e`，moduleInstanceId=`pilotdeck-agent-loop-instance-76uir4j0nrj`，previous connectionGeneration=`pilotdeck-agent-loop-instance-76uir4j0nrj-67947jndayx-pf406fa4r7l`。started/accepted/terminal 记录关联相同 run/operation/request，accepted/terminal 关联相同 stream。

这次补充 X08 的“真实 provider → 注入执行端真实读取 → capability 缓存响应重放 → M16 投影 → JSONL 结果”局部链路，但没有 orphan/duplicate、补偿与迟到真实结果竞争、非幂等写入、持久缓存恢复或跨组共同 owner 签认。X08 继续 blocked，两个 P1 继续 open，全部 M/UNI 状态不升级；X03 的崩溃 compaction、X09 Steer、真实 nsjail、同 sink 双实体查询和部署缺口继续保留。

## Native compaction worker 启动诊断与恢复复验（2026-10-17）

本轮逐行读取 `tests/agent/session/native-compaction-process-recovery.spec.ts:1-192` 和 `native-compaction-process-recovery-worker.ts:1-252`，核对父进程 spawn、ready-file、SIGKILL、失败/取消与恢复断言。以下不修改测试或运行时代码，仅为已有测试提供可继承的源码 loader。

| 命令/动作 | 当前证据 | 结论边界 |
| --- | --- | --- |
| 按父测试参数直接 spawn `node tests/agent/session/native-compaction-process-recovery-worker.js before-commit <temp>`，立即附 exit listener 并收集 stderr | exit code=1、signal=null；`MODULE_NOT_FOUND` 指向该 `.js` worker，临时目录为空 | 源码 checkout 只有 `.ts` worker；原父命令未向 child 显式传递 tsx loader。此前 ready-file 超时没有达到 SIGKILL 注入点，不能据此判 compaction 恢复失败。 |
| 同一 worker 命令添加 `--import tsx` | 生成 `before.before-commit.ready.json` 和 transcript；诊断 deadline 后由探针发送 SIGTERM，exit signal=SIGTERM | 仅证明 loader 让 worker 到达准备阶段，不把诊断清理的 SIGTERM 当 SIGKILL 恢复验证；诊断临时目录已删除。 |
| `NODE_OPTIONS='--import tsx' pnpm exec tsx --test --test-name-pattern='native summary failure' tests/agent/session/native-compaction-process-recovery.spec.ts` | 1 passed、0 failed，exit=0；测试体约 12.9s | loader 经 env 传给原测试的 child；测试内容及断言未改变。原未加 loader 的失败记录保留，不与此结果混为同环境复跑。 |

通过的现有单项包含四个独立分支，断言范围如下：

- before-commit：ready 后 SIGKILL；transcript 无 diagnostics、compact boundary=0、compaction_started=1；新恢复进程的请求严格等于完整 seed history + 一次 continuation。
- summary-failure：native summary fixture 报错，outcome=failed、compact boundary=0、compaction_failed=1；恢复请求保留完整原始历史。
- summary-cancel：fixture summary 中取消，outcome=aborted、compact boundary=0、compaction_failed=1；恢复请求保留完整原始历史。
- after-commit：ready 后 SIGKILL；transcript 无 diagnostics、compact boundary=1；新恢复进程的请求严格等于已保存 compact snapshot + 一次 continuation。

这证明 deterministic fixture 下 native compaction 的持久边界与新进程恢复路径。没有真实 provider、TCP 断连、并发 manual/auto、保存成功但 Context apply 失败或同 sink 双实体查询，也没有 nsjail。本轮不是生产修复；X03 仍 read/partial，X08 blocked，UNI partial/blocked，两个 P1 open。旧 22/23 批次不回写为新批次 23/23，新增结果单独登记。

## Session operation 恢复失败归因与四态对照（2026-10-17）

本轮读取 `agent-publication-rollback.spec.ts` 的 seed/恢复场景及 handshake helper，核对 `agentLoopSidecarClient.acceptHandshakeResponse/execute`、`SessionAgentLoopOperationLedger.recover/restore` 和 resume 的 restoredEntries 接线。仅运行 stdin 探针和原测试，没有修改生产代码、测试或公共协议。

原命令加 loader 后仍失败：`NODE_OPTIONS='--import tsx' pnpm exec tsx --test --test-name-pattern='resume (restores a settled|reconciles a result_unknown)' tests/session/agent-publication-rollback.spec.ts` 为 0 passed、2 failed、exit=1；settled 实际 error，unknown reconciliations=0。不同于 compaction worker，这两个测试通过内存 connection 运行，没有 child 启动待修复。

直接复刻 helper 的诊断显示：fixture capabilities 没有 `agentLoopPlugins: 2`；client 在 handshake 阶段先抛出 `Sidecar does not support AgentLoop plugins v1/minimal defaults; upgrade the sidecar.`，尚未到 `operationLedger.recover`。两态均仅发送 hello/capabilities、execute=0、reconciliation=0。额外注入 model/tools ports 的中间对照仍得到同一错误；仅添加 capability 声明即可恢复，故 ports 并非此处失败原因。

随后保持原 dependencies/内存 connection/磁盘 seed 逻辑，仅在探针握手增加 `agentLoopPlugins: 2`，得到以下结果。每个探针先正常关闭初始 storage，再 `resumeAgentSession`，结束后重新打开 verification storage 查询：

| 初始持久状态 | 当前输出 | 证明边界 |
| --- | --- | --- |
| settled terminal | execute=0、reconciliation=0、唯一 success terminal；operationCount=3，started/accepted/completed 各一次；diagnostics=[] | 新 attempt request/binding 不同，仍按 durable run/operation 读取旧 terminal；未重发 execute。 |
| result_unknown，有显式 reconciler | execute=0、reconciliation=1、唯一 success terminal；operationCount=4：started/accepted/result_unknown/completed；diagnostics=[] | reconciler 收到原 `requestId=old-request,streamId=old-stream`，completed 写回原身份；不是自动猜测 unknown 成功。 |
| result_unknown，无 reconciler | execute=0、唯一 error terminal；`A recovered sidecar operation has an unknown terminal and cannot be safely re-executed.`；operationCount=3、diagnostics=[] | 确认实际进入未知状态的拒绝分支，未追加 completed。 |
| incomplete（仅 started/accepted） | execute=0、唯一 error terminal；`A recovered sidecar operation is incomplete and cannot be safely re-executed.`；operationCount=2、diagnostics=[] | 确认实际进入 incomplete 拒绝分支，未重执行或伪造 terminal。 |

原文件 unresolved/incomplete 两项只断言 error terminal 和 execute=0，共用不兼容 handshake，因此既有绿色结果不足以单独证明 ledger fail-closed。以上兼容握手探针补足具体拒绝消息/磁盘条数，但不追溯改写原 5/7，也不将改过配置的探针称为原测试通过。

全部探针为同进程 storage 关闭/重建与合成 operation seed；无真实 provider、真实 sidecar 进程、网络中断、副作用或 SIGKILL。临时目录均清理。该结果细化恢复阻塞归因并补充 UNI-03/05/06 局部证据，X08 仍 blocked、X03/X09 等仍 partial、两个 B P1 仍 open；跨进程真实运行、同 sink 与跨组共同验收缺口保留。

## 独立 Gateway 进程的真实 provider 历史恢复（2026-10-17）

本轮 HEAD/branch 与基线一致，仅运行 stdin Node/tsx 探针并编辑 B 文档。重新经 SSH 查询 `jinan40:8000/v1/models`，当前仍为 `Qwen3.5-27B`。临时本地 HTTP 转发器逐字节转发请求体到 SSH tunnel，收集非秘密的消息/流式标记/HTTP 状态用于断言；未替换 ModelRuntime、生成模型响应或修改源码。临时配置关闭 memory/telemetry、router 和三个可选 builtin plugins，模型 thinking disabled/qwen-local、maxOutputTokens=256；skills root 为空，child 有 legacy skill migration warning，不代表完整插件环境。

| 动作/轮次 | 当前工具输出 | 证据边界 |
| --- | --- | --- |
| 首轮探针 | 第一 child pid=87791、exit=0；completed 且答出随机标记；随后 `first provider request count` 断言失败（实际 2，预期 1），父探针 exit=1；未启动第二 child | 仅第一 turn 成功，不计跨进程恢复。失败源于探针的 HTTP 次数假设；该轮未保存两次 body 摘要，不能回推它们用途。tunnel exit=0、临时目录已删。 |
| 修订探针顺序 | 第一 child pid=88281 正常退出 `code=0,signal=null` 后，第二 child pid=88318 才启动；同临时 project/pilotHome/session `web:b-cross-process-real` | 两个独立 Node 进程，非同进程 Gateway 对象重建。没有杀进程或恢复未完成 turn。 |
| 首轮业务 | run=`eae7c975-8926-4d56-ba06-5232c64f7cc3`；唯一 assistant text=`B_HISTORY_D0E3MEGV3FM`；唯一 `turn_completed(completed)`，无 error | 随机标记来自首轮 user；未调用工具。 |
| 次轮业务 | run=`7d3c8b34-e8cf-4819-a272-348be37224ef`；新 user 只要求重复前轮标记、不含该标记；唯一 assistant text 仍精确等于 `B_HISTORY_D0E3MEGV3FM`，唯一 completed、无 error；exit=0 | 回答本身不是历史恢复的唯一依据，另核对实际 HTTP 请求。 |
| provider 请求边界 | 共 3 个 `/chat/completions`，均 HTTP 200：首进程 `stream=false` 与 `stream=true` 各一个，次进程 `stream=true` 一个；次轮 role 序列 `system,user,assistant,user`，原 user 原文、原 assistant 标记、新 user 原文均精确存在；带工具调用的 message=0 | 第二次业务请求确实发送了磁盘恢复的历史。没有把 3 次请求写成 2 次，也未核对首轮非流式请求的内部用途；此计数不支持“不重复所有 provider 请求”的结论。 |
| 正常关闭后的持久读取 | 54 条 entries、diagnostics=[]：turn_started/accepted_input/operation_started/operation_accepted/operation_terminal/step_started/step_completed/turn_result 各 2；context_snapshot/model_request/assistant_message 各 2；session_metadata=5、agent_instructions=1、model_stream_event=26 | 用当前 `createAgentProjectSessionStorage` + `readTranscript` 查询同一 session 文件，随后 dispose。未验证 operation/receipt 全字段、unknown reconcile、compaction 或双实体 observation sink。 |
| 完成与清理 | `CROSS_PROCESS_REAL_TRANSCRIPT_OK`、父 exit=0；SSH tunnel exit=0；HTTP listener 与连接关闭，临时配置、transcript 和目录删除，`TEMP_CLEANUP_OK` | 探针与配置未作为归档文件保留；证据数值来自本轮工具输出。没有生产代码、测试或公共协议改动。 |

该结果将“真实 provider 的 Gateway 重建连续性”细化为“已完成 turn、正常退出后、独立进程加载并实际发送原历史”的局部实测。它不证明 sidecar 进程重启、在途 operation 不重执行、SIGKILL/真实 compaction、工具写副作用/迟到补偿、nsjail、同 sink 双实体查询或部署。X03/X04、全部 M/UNI 状态保持 partial/blocked，X08 blocked，B-M16-001/B-M07-001 仍 P1 / open；goal active。

## 真实 provider 首 delta 后 Gateway SIGKILL（2026-10-17）

本轮基线不变；仍使用 stdin `node --import tsx --input-type=module`、临时项目/config、HTTP 原样转发器和 SSH tunnel 连接 `jinan40:8000` 的真实 `Qwen3.5-27B`。配置沿用前节关闭 memory/telemetry、router、三个可选插件与 thinking、maxOutputTokens=256；空 skills root 有相同 warning。没有注入 ModelRuntime、改写响应或修改源码/测试/协议。终止的是探针拥有的本地 Gateway Node 进程，不是远端 vLLM 服务，也不是独立 sidecar 进程。

| 动作 | 当前工具输出 | 结论边界 |
| --- | --- | --- |
| 真实流注入点 | child pid=91228 在 `assistant_text_delta(text=B)` 后打印 ready 并暂停消费；父进程收到 ready 后发送 SIGKILL，确认 exit `code=null,signal=SIGKILL`；此前 Gateway 事件为 turn_started/input_accepted/model_request_started/model_selection_changed/assistant_text_delta | 确认真实流已经开始。注入点受控，暂停 event 消费后再 kill；不代表任意写入时刻或 provider 断网。 |
| 崩溃后读盘 | JSONL 13 条、diagnostics=[]；started/accepted 各 1，model_stream_event=4；没有 assistant_message、operation_terminal 或 turn_result | 已接收的 delta 尚未形成完整 assistant 消息；没有假造旧 turn 成功。只检查此次可读前缀，非全部损坏/截断位置。 |
| 新进程查询旧 run | child pid=91299，`runGet` 前后均为 run=`b-crash-real-original`、state=interrupted、revision=7、lastSeq=5；无 result 字段 | Gateway registry 对已退出 owner 执行 fencing；没有核对远端 provider 是否已停止生成。 |
| 相同 runId/原输入再提交 | 仅重放原五个事件，completed=[]、errors=[]；进程正常退出；HTTP 请求数量未增加，JSONL 仍 13 条且无 diagnostics | duplicate 路径没有重新调用 provider，也没有续接旧流或产出新 terminal。异步迭代结束不能代替 runGet 的 interrupted 状态。 |
| 新 run/同 session | child pid=91302、run=`b-crash-real-next`；新输入要求重复前轮标记且自身不含标记；唯一 assistant=`B_CRASH_RXO7QDVADS`，唯一 completed、无 error，child exit=0 | 新 operation 的正常完成，不是旧 operation 已恢复或 reconciliation 成功。 |
| 实际 provider 请求 | 共 4 次 HTTP 200：crash 阶段非流式/流式各 1，新 run 阶段非流式/流式各 1，相同 run replay 阶段 0；新业务流 role=`system,user,user`，原 user 原文与新 user 原文均存在，assistantHistory=[] | 原用户输入从磁盘恢复并送到 provider；未完成 delta 未当作 assistant 历史。未核对非流式调用的内部用途，不把 4 次写成 2 次。 |
| 新 run 后读盘 | JSONL 39 条、diagnostics=[]；started/accepted 各 2，assistant_message/operation_terminal/turn_result 各 1；唯一 operation terminal 属于新 run、outcome=completed、lastAppliedSequence=16 | 旧 operation 仍是 started/accepted，没有 completed 或 result_unknown；不能将新 completed 归到旧 identity。 |
| 探针结束/清理 | `REAL_PROVIDER_SIGKILL_PROBE_FINISHED`、父 exit=0；三个 child 均已终止，HTTP listener/connections 关闭、SSH tunnel exit=0，临时目录删除，`TEMP_CLEANUP_OK` | 标记表示诊断探针完成，不是所有恢复断言通过或 B 组验收。远端 vLLM 请求/资源释放未独立查询。 |

旧 operation 关联：session=`web:b-crash-real`，run/operation=`b-crash-real-original`，request=`request-87baec9b-89c2-4541-a0cd-959fc773f624`，stream=`stream-qkso3zoxrs`；新 operation=`b-crash-real-next`，request=`request-7b34336b-cc41-4216-a935-4acc48db53a1`，stream=`stream-tnr17415p4`。它们在同一文件中分别保留，未发生 identity 替换。

该探针通过断言验证了 SIGKILL 注入、缺旧 terminal、同 run provider 计数不变、transcript 条数不变、读盘 diagnostics=[] 及新请求含原 user；interrupted/replay 五事件/新 run 唯一 completed 与精确回答来自逐项工具输出核对，没有把父 exit=0 当作这些断言全部已编码。此次不涉及工具执行、compaction、独立 sidecar 崩溃或 nsjail。旧 operation 结算、迟到结果、非幂等写入、同 sink 双实体查询与 X02/X03/X04/X08/X09 共同验收继续缺失；M read/partial、UNI partial/blocked、X08 blocked、两个 P1 open、goal active。

## 当前环境与阶段性交接矩阵（始于2026-10-17，续审更新）

本轮重新读取当前 A/C/D/E 审核文档的相关条目，并只读探测远端环境；HEAD 仍 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，branch 与既有 dirty 范围未改变，没有修复相邻问题或启动远端服务。上一轮已补 SIGKILL 行为，本轮增加的是环境归因修正和跨组未决项对照。

| 环境动作 | 当前现场结果 | 可得结论 |
| --- | --- | --- |
| 本地 `uname -s` / `command -v nsjail` | Darwin；PATH 无 nsjail | 本地没有原生 Linux/nsjail 验收条件。 |
| 远端同命令与镜像清单 | Linux；PATH 无 nsjail；Docker 列出 rocky9-rootfs/accept 等镜像 | PATH 和镜像名均不足以判断绝对路径 artifact 或 acceptance。 |
| 远端绝对路径检查 | `/home/liyishan/.local/bin/nsjail` 存在；三个 `/tmp/pilotdeck-rootfs-acceptance-20261007{,-v2,-v3}/pilotdeck-rootfs.json` 存在 | 修正本目录早期笼统“远端无 nsjail/rootfs”描述。仅存在性检查，未重新验证 rootfs 完整能力。 |
| `LD_LIBRARY_PATH=/home/liyishan/.local/lib /home/liyishan/.local/bin/nsjail --version` | 两次直接检查均提示 `unrecognized option '--version'`，显式捕获 exit=255 | 与 D 文档历史所记 exit=1 不同，保留各轮原结果。本轮未启动 jail。版本诊断失败不单独代表 kernel 隔离失败。 |
| `/proc/self/cgroup` 与控制文件可写性 | `0::/user.slice/user-52005.slice/session-219861.scope`；cgroup.procs、cgroup.subtree_control 均 not_writable | 当前 SSH scope 不满足 delegated entry 的 dedicated `.service` 与可写 controls；本轮未启动 systemd unit、更改权限或安装环境。 |
| acceptance 脚本读取 | environment 记录版本输出；checks 含 build/focused/performance/model/cleanup/linux/evidence/source 等，没有独立 nsjail-version check；delegated entry 明确检查 `.service` 并写 controls | 不沿用“版本探针必定挡住 acceptance”的推论。本次没有针对当前基线生成 fresh required evidence、source snapshot 与整体结果，仍不验收。 |

相邻文档只是 owner 的记录，本轮未重新运行它们的复现脚本。特别是 C/D 对八项 unknown 失败的解释不同：C 记为 typed unknown 跨 TurnRunner 丢失，D 记为 fixture 把不同阶段统一要求同一错误。共同已知事实仍是原命令八项未满足预期拒绝；不能据此宣布八项均已统一归因，也不能宣布 fail-closed 通过。需按 accepted/incomplete/unknown、执行事实可知性、异常类型及 durable terminal 逐项共同裁定。

| 范围 | 已有当前证据 | 未决项/共同条件 | 状态 |
| --- | --- | --- | --- |
| 真实 provider | 真实 Qwen 单 turn、native read_file、真实 HTTP 历史请求；默认 CLI 与显式 resume 能力已区分 | 未覆盖全部 provider、SDK/ACP/UI 或部署；辅助非流式调用用途未核对 | partial |
| 断连重放 | 独立sidecar真实append/Steer响应丢失单执行/保存；SIGKILL替换拒绝旧execute、新scope可用 | 原unknown未结算，持久replay缓存和迟到竞争未关闭；显式cancel反例B-X08-001；默认CLI无resume | partial；X08 blocked |
| 跨重启 transcript | Gateway正常/异常历史、真实summary前后SIGKILL后原history/compact snapshot请求；JSONL投影恢复组合 | unknown、并发、跨重启failed projection恢复未验收；取消后的完整conversation续跑见末节 | partial |
| Linux/nsjail | D本基线完成run原environment/summary/cases已现场解析，整体FAIL，Gateway crash PASS/generation2 | cancel/unknown-effect FAIL，MODEL-A/B/RESUME NOT_RUN；当前dirty worktree与归档source不等价，跨owner未通过 | blocked |
| X02：M07→M05/M06 | JSONL六态、完整Loop/宿主五态验证短路/终态/清理，旧hook超时后迟到effect未保存 | B-M07-001 open；旧hook未drain，同runtime重入、外部资源和共同验收不足 | read / partial |
| X03：M08→M04→M05 | 真实summary SIGKILL、admission、manual/auto取消及恢复；manual迟到完成无boundary | B-X03-001 auto迟到丢弃后pending bracket/宿主退出；A-COMPACT-001/A-PERSIST-001、unknown、跨owner并发/重启投影及共同验收未关闭 | read / partial |
| X04：M05→M11→M12 | 真实history、双producer查询；真实provider opaque/无变换对照，独立读盘核对canonical/HTTP/invocation | opaque来源映射有C既有P1反例；materialize取消、generation及跨owner未验收；trace complete不等于来源或配对通过 | read / partial |
| X08：M16→M04→M05 | 真实append断线单结果；默认scheduler/permission自定义工具allow/deny正常及断线有证据；替换拒绝旧execute | B-M16-001、B-X08-001 open；默认scheduler cancel仍重复补偿/缺结果；unknown结算、X07 correlation、partial commit/recordKind及共同合同仍在 | read / blocked |
| X09：M10→M04→M05→M10 | 正常断线单receipt/applied；保存后cancel/SIGKILL均见清理分歧；完整JSONL独立child新turn真实请求含原item一次、receipt不变 | A-STEER-001、B-X09-001仍open；旧operation/交付、revision与ack/applied/unapplied一致性未共同验收 | read / partial |
| UNI-01–08/四类生命周期 | 默认scheduler四场景、create中途回滚、旧hook迟到effect隔离；同sink双进程独立query有局部证据 | manifest全矩阵、业务drain/超时资源、旧generation/unknown结算及共同验收未通过；cancel领域配对及Steer清理反例仍在 | partial/blocked |

该矩阵覆盖本次阶段性续审要求的“当前证据或明确阻塞”，并不把记录齐备等同于模块验收。所有历史失败仍保留，两个 B P1 open、M read/partial、X08 blocked、UNI partial/blocked 不变；没有生产/测试/协议修改、commit/push/部署，goal 继续 active。

## C/D 八个 unknown 场景的双方证据与 B 裁决（2026-10-17）

按本轮明确续审要求，核对 C `issues.md:153-158` 与 D `issues.md:31` 的分歧：C 认为 unknown 在 client/TurnRunner 降为普通 error；D 认为八个 fixture 混用不同错误阶段，仅 accepted stream 无 reconciliation 才符合专用错误。以下是 B 对当前实现及目标合同的审计判断，不代表 C/D owner 已签认，不修改双方文档或关闭问题。

原命令 `pnpm exec tsx --test tests/agent/modules/D-sidecar-unknown-failures.spec.ts` 本轮再次得到 0 passed、8 failed，全部 `Missing expected rejection`，exit=1。fixture 已声明 `agentLoopPlugins: 2`，不同于前述 publication-rollback 的握手缺失。

为区分阶段，stdin 读取原测试，使用 TypeScript `transpileModule` 在内存转换后动态加载：只将末尾拒绝/终态断言换成实际输出，并包装六个 ledger 方法记录调用；其余连接、capabilities、依赖和故障注入不变。八态均没有向 caller 抛异常，都产生一次 error `turn_completed`、一次内存 writer `turn_result`，错误码均为 `agent_invalid_state`。该 observation harness 的 8/8 仅表示输出过程完成，绝不是原断言通过。ledger 本身是无持久化 stub，不能由其调用计数声称落盘。

| 原 mode | ledger 调用顺序；execute 次数 | 实际消息 | B 阶段裁决 |
| --- | --- | --- | --- |
| recovered incomplete | recover；0 | recovered operation is incomplete...cannot be safely re-executed | 当前请求未执行，但旧 operation 未知；没有重执行证据。将旧业务不确定性与当前 admission 拒绝分开，需保持查询入口，不能由普通错误证明旧操作失败。 |
| recovered unknown | recover；0 | recovered operation has an unknown terminal...cannot be safely re-executed | 旧 unknown 已明确存在；普通当前 error 不能结算原 unknown。C 的降级担忧成立，尚未证明旧持久记录被覆盖。 |
| recovery unavailable | recover；0 | ledger unavailable | 无法读取旧状态，不证明本次已有副作用，也不证明旧状态安全；D 的阶段区分有依据，不能仅据测试名称认定 accepted。 |
| execute send failed | recover/start；1 | send acknowledgement lost | fixture 的 send 计数后立即 throw，未模拟远端接收或副作用。发送是否已被接收必须另有证据，不能统一当确定失败或已接受未知。 |
| acceptance lost | recover/start；1 | connection closed before execute reached a terminal event | fixture 不发送 accepted，且无远端执行事实；缺接收证据。真实发送后失联仍需原 operation 查询，不能由此 fixture 证明业务安全。 |
| reconciliation failed | recover/start/accept/resultUnknown/reconcile；1 | connection closed before execute reached a terminal event | 已接受、核对抛错，仍转普通 error 并写 turn_result；C 的未核定 accepted operation 被降级有直接输出支持。 |
| unknown write failed | recover/start/accept/resultUnknown/resultUnknown；1 | unknown write failed | 显式 unknown final 已收到，unknown 写入两次均失败；原 Error 逃逸后被宿主确定化，不能视为已核定业务失败。 |
| terminal write failed | recover/start/accept/resultUnknown/reconcile/terminal/resultUnknown/reconcile/terminal；1 | terminal write failed | reconciler 提供 completed，但 terminal 写入失败后外层再核对/再写一次；没有重新 execute，不能称工具重复。持久确认未完成，宿主普通 error 不能充当原操作结算。 |

两个只改 stdin fixture 的对照进一步界定实现路径：

- EOF 对照：保留 accepted/断流场景，删除故意抛错的 `ledger.reconcile`，使核对无结果。仍 execute=1、caller 无异常、turn_completed=1、turn_result=1；预期 `AGENT_LOOP_RESULT_UNKNOWN` 的断言失败（0/1，exit=1）。源码 `client:704-736` 会吞掉核对抛出的专用 unknown 并重新抛原 EOF error，所以不能沿用“只要 accepted+无结果就一定专用 unknown”的推论。
- 显式 final 对照：保留原 unknown-final 场景，只让 `resultUnknown()` 成功，reconcile 返回 undefined。caller 实际得到 `AGENT_LOOP_RESULT_UNKNOWN`，turn_completed=0、turn_result=0，三项断言通过（1/1，exit=0）。说明专用 unknown 的 fail-closed 路径存在，失败取决于入口和写账/核对异常，不能宣称所有 unknown 都降级。

首个 observation 尝试直接把 TS 放入 data URL，因 `import type` 产生 SyntaxError、exit=1，未运行场景；随后内存 transpile 才得到上述输出。未创建探针文件，未改生产/测试/公共协议，没有真实 provider、磁盘 ack-loss、远端副作用或 nsjail；所有进程均结束。

**B 裁决：**采用 D 对不同 failure boundary 必须拆分的要求，但不接受其“仅一类应保留 unknown”的概括作为通过依据；采用 C 对 accepted/显式 unknown 未核定时发生宿主普通终态化的证据，但不把八项都归为已发生同类远端不确定副作用。目标合同 `agent-runtime-contract:179,201` 和 `module-entity-contract:308,315` 要求未知业务保持未知、原 owner 查询、禁止盲重试；没有规定所有 admission failure 必须同一异常类。恢复拒绝、发送未知、已接受核对失败、已知外部结果但持久确认失败应分别保留当前请求状态与原业务状态。关闭前必须逐项核对接收/副作用事实、原 operation、host 输出和 durable result，不能仅修改错误码或放宽八项断言。C/D 原问题均不关闭，B 不新设重复编号；两个 B P1 open、X08 blocked、M/UNI 状态不变，goal active。

## Unknown 的 JSONL 持久对照与独立进程查询（2026-10-17）

为补足上节内存 writer 的边界，本轮继续从同一 D 测试构造 stdin/内存 transpile 探针，将 writer 替换为当前 `JsonlTranscriptWriter`，ledger 的 recover/start/accept/terminal/resultUnknown/reconcile 绑定到当前 `SessionAgentLoopOperationLedger`。EOF 场景仅保留原 `reconcile` 抛 `status unavailable` 的故障；显式 final 场景使用全部真实 ledger 方法，因而不再注入原名中的 unknown-write failure。两个场景均仍为内存 connection、synthetic accepted/final，model/tools 为原 stub；不是真实 TCP/provider/工具副作用。

首轮探针错误断言没有 `agent_loop_operation_terminal`，实际 unknown 正是该 type、`outcome=result_unknown`，因此两项均失败（0/2、exit=1）；其读盘输出仍可见 unknown。没有改写失败为通过。读完 `sessionOperationLedger.ts:132-169` 后修正探针，按 type + outcome 分类，并让独立 child 读盘、重建 ledger、查询同一 durable run/operation。

| 对照 | 调用与宿主输出 | writer 关闭后独立进程查询 |
| --- | --- | --- |
| accepted EOF + reconciler 抛错 | execute=1；caller 无异常；host turn_completed=1；`turn_result:error` 的 code=agent_invalid_state，message 为 connection closed before terminal | 父 pid=96677、读盘 child=96719（exit=0）；9 条 entries、diagnostics=[]；operation started/accepted/terminal 各 1，terminal outcome=result_unknown；另有 1 条 turn_result:error；重建 ledger recover.state=result_unknown，保留旧 requestId |
| 显式 unknown final + 正常 durable ledger、无已知 resolution | execute=1；caller 抛 AGENT_LOOP_RESULT_UNKNOWN；host turn_completed=0 | 读盘 child=96720（exit=0）；7 条 entries、diagnostics=[]；同样三条 operation 记录且 outcome=result_unknown；turn_result=0；recover.state=result_unknown，保留旧 requestId |

两个场景使用 session=`D-session`、turn=`D-turn`、run=`B-durable-run`、operation=`B-durable-op`、stream=`D-stream`；分别位于不同临时文件，不能把相同逻辑 ID 解释为同一文件的重复写入。EOF request=`request-6a305eca-2314-4c40-8c6a-c06b6a247e80`，显式 final request=`request-31c73bf2-8cd0-4953-9fe5-f3eb33d36d04`。读盘 child 以新 requestId 查询原 durable identity，返回的 unknown 仍保留各自原 request。

修订探针两项断言均通过（2/2、exit=0）：child 与父 pid 不同、读盘无 diagnostics、execute=1、恰好三条 operation 记录及一个 unknown outcome、recover 仍 unknown、原 request 保留，以及各自宿主结果/异常差异。未调用 resumeAgentSession 重新执行，未查询 projection/SDK/Gateway，也未注入磁盘故障或 SIGKILL；不能称为业务恢复验收。两个 writer 关闭、child 终止后删除临时目录，输出两条 B_JSONL_TEMP_CLEANUP；未保存探针文件或修改测试。

B 裁决收紧为：此次证明 accepted EOF 的宿主确定错误与磁盘 operation unknown 同时存在，且原 unknown 未被覆盖；不要表述为“ledger 已被改写成失败”。显式 final 对照证明真实 JSONL owner 也存在正确 fail-closed 路径，不局限于内存 writer。相邻 C/D 问题不关闭，仍需核对查询/重试调用方如何使用两种事实；两个 B P1 open、X08 blocked、M/UNI partial/blocked 和 goal active 不变。

## 两态命令归档与实跑（2026-10-17）

新增 [reproduce-unknown.md](reproduce-unknown.md)，仅在 B 文档中保留可执行 shell/Node 命令，不新增测试文件。命令读取当前 D fixture、在内存中转换，并显式检查接线字符串唯一性；实际用 JSONL/session ledger、独立读取进程，断言 unknown outcome、恢复状态、原 request 与宿主结果的差异。fixture 名称仍沿用原测试标题，但输出 scenario 明确正常写账的显式 final 已不再注入 unknown-write failure。

本轮从保存后的 Markdown 提取唯一 shell fenced command 的 Node body，直接 spawn `node --import tsx --input-type=module` 执行：父 pid=98375；EOF 读盘 pid=98380，9 条、recover=result_unknown、host error；显式 final 读盘 pid=98382，7 条、recover=result_unknown、hostResults=[]，caller code=AGENT_LOOP_RESULT_UNKNOWN。TAP 2 passed、0 failed；B_DOCUMENT_COMMAND_EXIT code=0、signal=null；两条 B_UNKNOWN_CLEANUP。此次成功只确认归档命令可复跑并忠实检测现有分歧，不改原八项失败记录或宣称修复。

该文档还明确当前调用状态与原 operation 状态不能互相代替；这属于审计解释，没有实施 SDK/Gateway 重试策略或改协议。没有真实 provider/远端副作用、磁盘故障、SIGKILL 或同 sink 联合验收；所有 B P1/M/UNI/X 状态不变，goal active。

## X09 ack 后宿主投影异常的持久收据对照（2026-10-17）

本轮只读核对 A 的 A-STEER-001 及其 reproduce.mjs:282-309，并组合当前 SteerMailbox、TurnSteerDelivery、HostSteerCommit、commitTranscript、JsonlTranscriptWriter。使用合法 turn_started 前置事件，真实保存 inbox insert/claim 与 durable user message；投影回调分别正常返回或同步抛出注入异常。不是完整 Loop/Context/Gateway turn，不调用模型或工具，也不模拟真实 sidecar 断连。

首轮未记录 turn_started，writer 在 insert 时以 event_outside_turn 拒绝：`inbox_mutation requires an active turn B-steer-turn.`，exit=1，尚未到达注入点；临时目录已清理。补齐合法前置事件后重新运行两个场景，exit=0，以下全部有显式断言：

| 场景 | 保存/投影/确认 | 独立进程持久查询 |
| --- | --- | --- |
| 正常 confirm，再重复两次 | saves=1、projects=1、projected=1、authorization callback=1；重复 confirm 返回 undefined；close events=[] | child pid=99695、exit=0；4 条记录：turn_started、inbox insert、inbox claim、durable_message；diagnostics=[]；queryCommitEntries 返回一条 sequence=4，与原 receipt 的 entryId/receiptId 相同 |
| project 首次抛错，再 confirm 两次 | saves=1、projects=1、projected=0、authorization callback=2；首次抛 `B injected host projection failure`；第二次 confirm 返回已保存消息；第三次 undefined；close events=[] | child pid=99696、exit=0；相同四类记录和 insert/claim，无 discard；diagnostics=[]；queryCommitEntries 同样返回原收据关联的唯一 sequence=4 |

故障场景 receiptId=`6a61a2ee-45e6-4495-b120-153de3ac3762`，entryId=`ae1d85a8-9ced-45d9-8b74-62b679749d4d`，operationId=`B-steer-turn:steer:B-steer-item`。正常对照位于另一临时文件，receiptId=`e0b4d6dc-0524-4123-bc52-be72d0c5f59d`。两 writer 均正常 close，两个 child 已终止，目录删除并输出 B_STEER_CLEANUP。

顺序归因：HostSteerCommit.confirm 先 authorize，再调用 delivery.onSteerApplied，最后才记 applied；delivery 先 mailbox.ack 移除 claimed item，再调用 project。第一次 project 异常使 HostSteerCommit 未记 applied，但 item 已移除；第二次 confirm 再 authorize，delivery 的 ack=false 因而不再 project，HostSteerCommit 随后记 applied 并返回消息。这解释了“保存一次、投影零次完成、第二次确认却返回消息、close 不再报告 unapplied”的局部组合。authorization callback 只是注入计数器，不代表生产权限副作用发生两次，也没有在本探针中发出真实 steer_applied 事件。

裁决：补强既有 A-STEER-001 的 receipt 保留与重试边界，不新增重复问题编号。故障后的原保存事实可查，不应重做保存；但 HostSteerCommit 的 applied 标记不证明宿主投影完成，不能据二次 confirm 返回值或 close=[] 关闭 X09。生产 TurnRunner 的默认 project 是 messages.push，未证明默认回调会触发本故障；此证据限于公开组合允许同步投影异常的注入场景，未覆盖 sidecar authorize 实现、Context revision、真实取消/重启或双方 owner 签认。M/UNI/X 状态不升级，两个 B P1 仍 open、X08 blocked，goal active。

## 历史阶段目标核对与交接（2026-10-17，用户未通过）

本节保留当时交接记录，用户已明确未通过并于 2026-10-18 恢复原目标。该段和下表不是当前结论或完成依据；最新证据以本文开头分类及后续补证为准，goal active。

| 目标项 | 已登记证据 | 明确保留的边界 |
| --- | --- | --- |
| 真实 provider | Qwen 单 turn、native read_file、HTTP 历史请求 | 全部 provider、SDK/ACP/UI 与部署未验收 |
| 断连重放 | 显式 TCP resume 的模型响应及注入 ToolPort 只读结果；执行/请求计数与 JSONL 读回 | 默认 CLI 无 resume；写副作用、迟到/补偿、独立 sidecar 崩溃未验收 |
| 跨重启 transcript | 独立进程正常续接、真实流 SIGKILL 后查询/去重/新 run 历史、fixture compaction SIGKILL | 旧 operation 未结算；真实 provider compaction、并发/保存后投影恢复未验收 |
| Linux/nsjail | 二进制/rootfs 绝对路径、版本 exit=255、SSH cgroup 不可写、脚本判定条件 | 当前基线 fresh acceptance 与 delegated service/cgroup 条件缺失；不能由版本退出码单独裁定 overall |
| 跨组共同条件 | X02/X03/X04/X08/X09 的 owner/证据/阻塞矩阵；C/D 八态裁决；JSONL 两态命令与实跑；X09 原 receipt 对照 | C/D 未共同签认，A/C/D 相关问题未关闭；同 sink 双实体查询及联合验收仍缺 |
| 状态与范围 | 五份 B 文档的空白、相对链接、M/UNI/X 状态和两个 P1 open 自动检查通过 | 仅写 B 目录；本轮摘要校正未运行新的行为测试，没有生产/测试/协议修改或 commit/push/部署 |

收尾时分支仍 `standalone_alpha1_clean_1009`、HEAD 仍 `44440c9fd23eacc73d0826e662f746bd28da5aa1`；`git status --porcelain=v1` 与接续前记录相同。该状态清单比较不等同于既有 dirty 文件内容比较；本轮所有写入均通过明确指向 B 文档的 patch 完成。

阶段性文档目标完成，模块验收保持未通过：M05–M08/M10–M11/M16 `read / partial`、X08 `read / blocked`、X09 `read / partial`、UNI partial/blocked，B-M16-001 与 B-M07-001 `P1 / open`。后续修复和共同复验按各条关闭条件另行开展。

## 恢复原目标：独立 sidecar 四场景（2026-10-18）

用户明确前述交接未通过，恢复 B 原目标，goal active；不再把文档齐备视为完成。本轮沿用同一 worktree/dirty 状态，仅新增 B Markdown 命令并运行当前源码。真实 provider 现场 `/v1/models` 再次返回 Qwen3.5-27B，经临时 SSH 转发接入；host 的 streamModel 调用真实模型，独立 sidecar 使用当前 createSidecarExecution。ToolPort 注入实际 appendFile，路径仅限新建临时目录，重复执行会追加第二行；不是生产工具/scheduler/permission/nsjail。

[reproduce-process-resume.md](reproduce-process-resume.md) 保存完整 shell/Node 命令。它分别启动能力缺失、无断线、断线、SIGKILL 替换、listener 卸载五态；替换态另启动独立恢复查询进程及新 scope。最后一轮父 pid=30520，Markdown 抽取后直接执行，B_PROCESS_ASSERTIONS pass、命令 exit=0。以下为实际输出和断言范围，非测试 suite 的 5/5 验收。

| 场景 | 进程/执行与实际输出 | 持久与终态边界 |
| --- | --- | --- |
| 启动缺少 agentLoopPlugins | sidecar pid=30539；execute/provider/tool/factory 均 0，宿主一个 error，消息为不支持 plugins v1/minimal defaults | 只覆盖该必需能力的 admission 拒绝，未覆盖全部 manifest、factory create 中途失败或初始化回滚 |
| 无断线对照 | sidecar=30577、reader=30582；execute/factory/追加各 1，provider/model stream 各 2；一个 success，文本 B_APPEND_ONCE_OK | 86 entries、diagnostics=[]；started/accepted/completed 各一，单条 tool_result_message，receipt 可见 |
| 追加完成后、响应发送前断线 | sidecar=30583、reader=30597；reconnect=1、execute/factory/追加=1；模型前后两请求，单 success，B_APPEND_ONCE_OK | 86 entries、单 tool_result_message；同 run/operation/request/stream，resume from sequence61，completed sequence76；pending/cached capability response replay 均观察到 |
| 追加完成后 SIGKILL 并替换 | old sidecar=30667（SIGKILL）、new=30799、reader=30800；reconnect=1、旧 execute/factory/追加=1，provider=1；新实例当时 factory=0 | 69 entries、diagnostics=[]、无 tool_result_message；原 binding/stream 保留，terminal outcome=result_unknown、code=SIDECAR_INSTANCE_RESTARTED；宿主却有普通 agent_invalid_state/error turn_result，caller 未抛 typed unknown |
| 独立恢复进程查询后尝试旧 operation | retry pid=30801，读取实际 JSONL 中 operation records 后建立新 session；execute/model/tool=0，替换 sidecar factory 仍 0 | 拒绝为 recovered operation unknown cannot be safely re-executed；这是实际运行产物恢复而非 synthetic seed。为隔离查询使用新临时 writer，并未对原文件续写或恢复完整 conversation |
| 替换实例接受新 scope | new sidecar=30799，fresh session/run/operation；累计 provider=2、execute=2、追加仍1，新 turn 单 success/B_NEW_SCOPE_OK | 新身份可执行不等于旧 operation 已结算。新 writer 独立，未将新结果归入旧 operation |
| 主动关闭 TCP listener | sidecar=30804、reader=30812；追加1后 SIGUSR2 调当前 tcp.close；返回 listener_closed 时 active=1、settled=0，进程仍存活；宿主尝试 reconnect1失败 | 74 entries、原 terminal=result_unknown/TRANSPORT_INTERRUPTED、无工具结果；宿主普通 error turn_result；读盘结束时未观察到 loop settlement，随后 SIGTERM 清理不算业务 drain |

最终断线态身份：run=b-disconnect-run、operation=b-disconnect-operation、request=request-26f0bbf5-83f6-433f-95ed-bedbb132e7b1、stream=stream-iac8p5ckyjg、binding instance=b-disconnect-original/generation=b-disconnect-original-fryr7gi7z25-r0pe5obfz5o。工具 ID=chatcmpl-tool-934f4d198c62f87e，单条结果 sequence71，receipt=010f4c45-4734-4033-b5e6-e85c0fbee727。

替换态原身份：request=request-7ecdd813-abc9-47d4-86f9-5195106cfb70、stream=stream-z2s5nqfhwel、binding instance=b-replace-original/generation=b-replace-original-nx845lslwgm-18d3ij4v93c；unknown lastAppliedSequence56。独立读盘 recover 仍 result_unknown 并保留原 request；实际文件仍恰好 B_APPEND_ONCE 一行。宿主普通 error 不足以结算该真实写入。

### 本轮失败尝试与配置归因

- 首次父 pid27588/sidecar27684 到达追加后断线，追加/execute/reconnect=1；transportObserver 错传函数，源码要求对象的 observe 方法，因此观察数组为空，断言失败/exit1。未进入持久 reader，不算通过；进程及目录清理。
- 第二次父27836/sidecar27855/reader27907：响应缓存重放确实发生，追加1，但探针把 CanonicalToolChoice 的 none 写成对象；真实第二请求 tool_choice.function={} 被 vLLM400拒绝，宿主 error。85 entries、两条同 toolCallId 结果，初始单条断言失败/exit1，未运行 replace；不归因为 transport 故障。
- 修正 none 为字符串后，父28119 的 disconnect/replace 两态断言通过。此时 capabilities override 仍未声明 runtimeCommitReceipts；disconnect 有89 entries、两条相同结果，replace 有75 entries且 unknown/host error 共存。该轮不是与最终配置相同的复跑。
- 父28985 增加无断线对照，baseline 与 disconnect 都89 entries/两条结果；确定重复记录不是断线新增。随后 recovery child29147 因对象展开没有保留 TCP connection 原型 receive/close 方法而20秒超时、SIGKILL，整轮exit1。原 replace/读盘已执行但恢复扩展未通过。
- 源码 server defaultCapabilities 声明 runtimeCommitReceipts:1，而本探针最初完整覆盖 capabilities 时漏该字段；client:413-416 因而额外调用 onDurableMessage，host commit 路径此前已保存同一消息。补声明并显式转发 connection 方法后，父29915 三态及 retry/new-scope 扩展全部通过，baseline80/disconnect85/replace73 entries，前两者各单条结果。
- 最后父30520 再扩充 startup_missing/unload，并保留上述修正，得到本节五态记录。各轮不同 token/event 数可改变总条数，不要求固定总 entries；断言固定执行、operation 类型、工具结果和未知状态边界。

所有 child exit listener 在 spawn 后立即注册。最后一轮列出的11个子进程均已退出：原替换进程为SIGKILL，其余code0；SSH tunnel code0，临时目录删除。sidecar 的 run 包装仅计数并转发原 iterator，不替换领域逻辑；SIGTERM handler 在 tcp.close 返回后退出进程，是探针清理，不能推导 provider/pending call 自然取消或生产完整卸载。SIGUSR2 则只触发 tcp.close，用于直接观察其返回与 active 状态。

### 四场景、UNI 与 X 边增量

| 边界 | 新增证明 | 仍未验收 |
| --- | --- | --- |
| 启动缺失；UNI-01/04 | 独立进程必需插件能力缺失在 execute 前拒绝 | 全 required/optional/safety manifest 与 create 失败回滚 |
| 运行断连；UNI-03/05；X08 | 实际非幂等追加后丢响应，同进程仍存活的独立 sidecar resume 不重复追加且单结果/receipt | 生产 scheduler/权限/nsjail、迟到结果与补偿竞争、B-M16-001、跨 owner 签认 |
| 替换；UNI-04/05/06 | SIGKILL 后新 instance 不接旧 stream；实际产物独立恢复拒绝旧 execute，新 scope 成功 | 原 unknown 结算、宿主普通 error 的查询/重试使用、持久 replay 缓存、跨组共同签认 |
| 主动卸载；UNI-07 | listener close 返回时真实在途 loop active1、settled0 | stop accepting→业务 drain→超时残留→资源释放联合流程；当前 close 不足以通过 |
| UNI-02/06/08 | operation identity/receipt 独立 JSONL 查询与 passive observations 可对照 | 未启 runtimeObservation 跨实体 sink；无 SDK/Gateway 完整 request/revision/receipt 联查；局部断言不关闭 UNI |
| X02/X03/X04/X09 | 真实请求/工具后续请求及 default factory 的跨进程接线经过 | effect 失败重入、真实 compaction、materialize/source/generation、真实 Steer 断连/重启仍待补；旧证据不升级 |

B 对 unknown 的裁决从 synthetic connection 推进到真实 provider、独立 sidecar 与实际文件追加：不重执行成立，但宿主 error 与原 unknown 的事实分歧仍在。未新增与 C/D 重复编号，不关闭相邻问题；B-M16-001/B-M07-001 继续 P1/open、M read/partial、X08 blocked、UNI partial/blocked。goal active，继续原目标。

## X09 真实 Steer 保存响应丢失（2026-10-18）

在同一归档命令新增 steer mode，并用 B_PROCESS_MODES=steer 单独运行新增面。第一模型流开始时通过实际 AgentHandle.steer enqueue item=b-real-steer；host 完成 persist_steer 后、TCP response 发出前断线。模型不调用工具，第二个 prepare 显式断言 request.messages 含原 queueItemId，使用真实 Qwen 返回 B_REAL_STEER_OK。

首轮父31674/sidecar31690/reader31702，实际业务已 success、37 entries，但读盘 classifier 将 inbox insert 与 durable message 都算 steer，数量2导致断言失败/exit1。没有重复保存证据；修正为 type=durable_message 后复跑，父31793/sidecar31837/reader31838：reconnect1、execute/factory1、provider/model stream2、tool0；pending/cached module response replay 的 module=turn；唯一 success、applied1、unapplied0，37 entries、diagnostics=[]、单条 durable steer。

原 request=request-fc23db49-36f6-4407-be28-50076c7b0a72、stream=stream-zeqk57ob3d、resume sequence10、completed sequence26；receipt=061cf812-ed2f-491b-8a1d-e71ba9a6e295，operation=b-steer-turn:steer:b-real-steer、entry=f0e3b7d1-af48-4233-86be-190f1bfe6268、sequence20。原消息 timeline revision10；后续请求保留该 item。断言通过/exit0，两个子进程及SSH均code0，临时目录删除。

这是 X09/M10/M04/M05 的真实 provider/独立 sidecar/JSONL 局部链路，补足 persist response 丢失后的缓存复用；未注入 project 异常、取消、sidecar/host 重启或真实权限授权，因此不能关闭 A-STEER-001、X09 或 UNI。只读工具与写工具证据不能替代这些条件，goal active。

## X03 真实 summary 与恢复请求的前后 SIGKILL（2026-10-18）

新增 [reproduce-real-compaction.md](reproduce-real-compaction.md)。命令读取现有 native recovery worker，内存 transpile 后仅替换 summary/recovery model adapter、max output 和实际 provider model 名；沿用真实 DefaultContextRuntime/CompactionEngine、manual compact、project storage、ready 边界和 resumeAgentSession。seed history 仍固定 fixture，summary/recovery 走真实 Qwen、实际 HTTP。

首次父32383/worker32426：误以 model config 的 name 字段可映射 provider model，实际发送 test-model 获404，summary失败，manual返回failed，未到ready/SIGKILL；exit1，进程/SSH/目录清理。修正为 adapter 显式 request.model=Qwen3.5-27B，不改生产代码或原测试。第二轮父32500断言通过、命令exit0：

| 边界 | 实际进程与HTTP | 持久/新进程请求断言 |
| --- | --- | --- |
| summary完成、commit前SIGKILL | summary worker32510，1次真实summary HTTP且生成文本；SIGKILL。recovery32520，1次真实后续HTTP、生成文本 | boundary0、diagnostics=[]；新请求精确等于原16条history+1条continuation，17条，未使用未保存summary |
| compact提交后SIGKILL | worker32542，实际2次summary HTTP、两次生成文本；SIGKILL。recovery32574，1次真实后续HTTP、生成文本 | boundary1、diagnostics=[]；新请求精确等于readCompactSnapshot的4条+continuation，5条，没有重加原history |

每个 worker 的 realStream 单调用打印 calls=1，但 after worker 调用了两次 realStream，不能将其误报为整体一次 summary request。探针仅记录实际次数，未归因为重执行或核定第二轮 summary 的具体策略。恢复HTTP角色分别为system+原user/assistant交替，以及system,user,assistant,user,user,user。实际摘要把 fixture描述为placeholder，不能从可恢复或非空文本推断摘要保真质量。before恢复文本在128 output限制处结束，探针仅断言非空与message_end，没有断言turn success或stop finish；不据此宣称完整业务完成。

父断言包括SIGKILL、boundary0/1、无diagnostics、唯一captured canonical request及其精确messages；真实HTTP捕获model和roles，未逐字断言序列化provider body等于canonical。手工压缩在host执行，普通恢复turn走默认装配；不宣称独立TCP sidecar compaction或同sink双实体验收。四child均结束（两SIGKILL、两code0），SSHcode0，临时目录删除。

该补证解除“真实provider compaction前后崩溃完全未执行”的概括；X03仍partial，A-COMPACT-001/A-PERSIST-001、保存后apply失败、auto/manual并发、原operation unknown查询与跨owner共同复验未关闭。旧fixture22/23及loader单项1/1仍分别保留，goal active。

## UNI 同 sink 双进程与独立查询（2026-10-18）

继续扩充独立sidecar归档命令，显式声明runtimeObservation:1，submit注入RuntimeObservation及原生JsonlRuntimeTraceSink(snapshot)，实际streamModel配置原生JsonlInvocationLogSink。不是生成伪provider事件或手写trace记录；provider staging/request ID与attempt由streamModel原实现产生，sidecar记录经协议进入同一host sink。业务receipt仍独立查JSONL，不以trace确认保存成功。

分步结果保留：父33152首次启trace但未接invocation sink，disconnect144/steer136 records、两个producer存在，query返回incomplete/reconstructable=false，明确provider_attempt_missing/provider_log_reference_missing；业务断言通过不改变trace不完整。接原生invocation接口后父33421的两条路径分别146/138 records、complete/reconstructable=true/reasons=[]。随后父33608追加独立查询时从canonical correlation只取logicalCallId，漏canonical data.logicalCallId，去重为一个undefined，预期两call断言失败/exit1；修正为两处合法字段fallback，不伪造call ID。

最终父33931，从归档命令用B_PROCESS_MODES=disconnect,steer运行，全部局部断言通过/exit0：

| 路径 | producer与独立查询 | 同源事实核对 |
| --- | --- | --- |
| 真实append响应丢失 | host33931、sidecar33952，两个producer；transcript reader33960、trace reader33961；146 records；mutation4/request10/commit12 | turn query完整可重建、reasons=[]、providerLogs2；两个modelCall分别13records，均完整可重建；单result receipt fcc909be-4e60-4049-8b72-c5e1dea735a3与entryId相符；追加1/execute1/provider2/reconnect1，success |
| 真实Steer保存响应丢失 | host33931、sidecar33962；transcript reader33963、trace reader33964；138 records；mutation4/request10/commit11 | 两个modelCall同样各13records，turn query138records、providerLogs2、完整可重建；原receipt d488571d-6f91-4e5b-9690-00804ed9f9f2和entry93c2bf45-89c6-437d-a76f-51ba65e7044c可关联；单durable/applied，success |

父对每条带runtimeCommit的工具/Steer持久消息，断言trace存在相同receiptId且entries含实际entryId；独立query子进程从磁盘再调用queryRuntimeTrace，数量与父一致。provider日志含实际序列化请求与响应；query实现校验canonical source/revision链、provider requestLogId/requestId/attempt关联。两个producer都以本轮实际pid前缀校验，并共享各自run/operation；并非仅统计两个随机producer字符串。

modelCall查询仍各返回2个providerLogs，读取TraceStore:174-186可见查询会纳入共享Context的关联记录/call；这是当前查询返回范围，不是断言每call恰好只返回其自身HTTP。未逐字断言每份raw body与canonical完全相同，也未核对prepared opaque/plugin provenance或C materialize取消。complete/reconstructable是该查询算法对本次snapshot输入的输出，不能外推到部署、取消、SIGKILL后缺producer end或任意generation。

因此UNI-02/06/08不再笼统缺全部同sink双进程证据，但保持partial/blocked；X04仍需取消/generation与owner共同验收，X08的B-M16-001/迟到补偿及X09投影异常仍在。最后六child和SSH均code0，目录删除；trace/raw provider产物未保留，归档命令可复跑、当前数字及身份来自工具输出。goal active。

## X02/X03 JSONL 保存与投影故障组合（2026-10-18）

新增 [六态命令](reproduce-commit-projection.md)，从 Markdown 抽取直接执行，父36031，exit0，B_COMMIT_PROJECTION_ASSERTIONS pass。使用真实 LoopPluginRuntime、commitTranscript、JsonlTranscriptWriter、ContextStore 和 loopContext；host 保存/ContextStore.apply 故障在内存注入，无真实 provider/TCP/磁盘错误。独立 child 读取 JSONL 并按原 operation 通过新 writer 的 commitTranscript 恢复 receipt，save callback 必须零次。

| 场景 | 实际结果与断言 |
| --- | --- |
| baseline | 两个 commitMessage effects 保存/投影各2次、revision2、两 assistant_message；后续 hook 执行1；reader36039读2条，恢复两原receipt，saves0、diagnostics=[] |
| 保存前抛错 | attempts1、appends/apply/revision/事件均0；当前unit failed、后续unit skipped/failed；第二effect和后续hook均未执行。未调用reader，不把文件缺失等同无diagnostics |
| 已保存、第一次apply抛错 | 单保存；先revision0、后续提交被reconciliation挡住；recoverCommittedProjection应用原候选一次到revision1、mutation1、原receipt匹配；第二次recover拒绝。reader36045读1条、saves0、diagnostics=[] |
| 已保存、adapter返回unknown receipt | 单保存、apply/revision0、typed AGENT_LOOP_RESULT_UNKNOWN；继续persist/append均拒绝，recoverCommittedProjection无候选。reader36056仍读到原entry/receipt，查询成功不解除原input的unknown门禁 |
| 已保存、save抛确认丢失 | appends1、revision0、无assistant event；原writer相同operation保留rejected promise、不再次保存。reader36059按原operation恢复原receipt。未自动应用回原Loop，不把可查receipt称恢复完成 |
| compaction保存后apply失败 | saves1；后续compaction被挡住；调用方改候选不影响已存snapshot；recover一次到revision1，原operation/receipt/source mapping保持，第二次recover拒绝；reader36061读一control_boundary，saves0、diagnostics=[] |

plugin故障均停止当前stage的剩余effect并跳过后续hook；没有运行AgentLoop/M06终态路径，不能推断终态抛错或error的生产使用。实际apply失败探针在入口先抛，未制造发布state后的部分mutation；回收仍在同一进程同一input的WeakMap中，不是跨重启failedProjections恢复。unknown为adapter将真实entries receipt改为unknown的注入，非真实存储确认故障。五reader均code0，临时目录删除；两个B P1、X08 blocked及M/UNI/X状态保持，goal active。

## X08 实际追加后迟到结果、关闭与取消（2026-10-18）

新增 [迟到工具命令](reproduce-late-tool.md)，模型为固定tool-call fixture，实际AgentLoop/ToolExecution/CommitLedger/JSONL；ToolPort在gate释放后append临时文件。首轮父36948在close路径实际保存后因断言成功block.isError必须等于false而失败/exit1；canonical成功值允许省略字段，实际undefined，修正为不为true，不改业务代码或结果。失败及临时目录清理保留。

复跑父36992两态通过/exit0、B_LATE_TOOL_ASSERTIONS pass：工具progress后请求return或abort，释放gate前结束Promise仍未settle、append0；释放后execute/append/model request均1，文件恰好一行。两态JSONL均2条、diagnostics=[]，单条tool_result_message包含B_REAL_LATE_APPEND_OK和原call ID/receipt/entry，未出现missing-result补偿文本。

- close：loop.commit.close-pairs为started/completed，其内一次message commit，保存真实迟到结果；消费者已关闭，无turn_completed事件，不称业务成功终态。
- abort：真实结果先保存，afterToolCommit宿主unit以cancelled跳过；close-pairs因precondition跳过；唯一turn_completed为aborted。不是成功turn，也没有第二model request。

这补足固定模型/内存ToolPort故障控制下实际非幂等追加与迟到结果的两种仲裁顺序；没有外部独立工具worker、真实权限/scheduler/nsjail、transport断线、SIGKILL或补偿先落盘后迟到结果。不能关闭B-M16-001或X08。两态每个started unit均恰有一个终事件，目录删除；原目标active。

## X08 真实 sidecar 取消与保存/投影分歧（2026-10-18）

继续同一独立sidecar归档命令增加取消对照。真实Qwen生成audit_append，临时文件实际追加一次。并非生产工具执行世界；只改B Markdown。以下失败均保留，不能以观察分支的exit0改称验收通过：

- 父37399/sidecar37421/reader37434：工具内先abort再append、返回结果响应前断线。reconnect1、执行/追加/provider各1，单成功工具消息，但终态error、`Step 1 completed with unresolved tool calls.`，预期aborted失败/exit1。trace127records，provider_attempt_missing。
- 父38771分别跑无断线38797/reader38807与断线38808/reader38821，显式反例开关断言相同error而exit0；两态tool_result_message各1，JSONL71/76条、diagnostics=[]，domain tool_result未确认。capabilities没声明cancel，client因此不发cancel，不能把该反例称默认支持cancel的生产路径错误或重连特有问题。
- 父38941声明cancel，sidecar38957/reader38963：单aborted、operation cancelled、实际追加1，但tool_result_message0，原“应有单结果”断言失败/exit1；trace78records complete/reconstructable=true。该算法结果不证明副作用结算。
- 父39622先无断线sidecar39640/reader39658：追加1但同call两条isError=true补偿，零结果假设失败/exit1，后续断线未跑。一次`Tool execution cancelled.`、一次`Model error interrupted tool execution.`，并非真实success两次。
- 父40324尝试等待cancel ack后再append，host module dispatcher尚在等待工具回调，未消费response，未创建文件，readFile ENOENT/exit1；不称追加成功，不用该gate证明cancel接收顺序。

随后固定为append完成后abort、延迟150ms再返回，避免把已发生副作用与未执行混淆。父40628两态观察结束exit0，独立重放分别两条错误结果/零结果；再次加入Context admission/completed pairing检查，父41197执行两态，B_CANCEL_RACE_OBSERVED/exit0仅代表现象记录断言，非配对验收：

| 边界 | 无断线 | 响应丢失/重连 |
| --- | --- | --- |
| 进程 | sidecar41281、reader41378 | sidecar41379、reader41413 |
| 真实动作 | execute/factory/append/provider均1，reconnect0 | 同左，reconnect1；原operation/request/stream保留 |
| cancel | request已发，response cancelled=true已收 | request已发，未观察response；仍收到cancelled terminal，不从缺ack推断未取消 |
| 领域/持久事实 | tool_call1，无domain tool_result，step aborted；76entries、diagnostics=[]；两条同call错误消息，sequence71/72，各不同receipt/operation | tool_call1，无domain tool_result，step aborted；74entries、diagnostics=[]；tool_result_message0 |
| 重放 | diagnostics=[]却含原call+两个error result；ContextStore和completed pairing均拒绝`Unpaired tool result: chatcmpl-tool-81ca31488af3c5a4` | diagnostics=[]，仅原call；ContextStore允许pending，completed pairing拒绝`Context contains unpaired tool calls` |
| 终态/trace | host aborted、operation cancelled；81records、两producer、complete/reconstructable=true | host aborted、operation cancelled；78records、两producer、complete/reconstructable=true |

源码边界：AgentSessionRuntimeBundle:207装配durableToolPort；durableToolPort:17在host signal aborted后不记录domain result。sidecar server:315把controller signal传给**每个**callModule，486-512在abort时删除pending并拒绝；hostToolPort:204-210把该拒绝转普通Tool execution cancelled。M06 executeToolBatch将普通错误投影成missing result；persistLoopMessage可先实际落盘，随后signal使module确认抛错、Context未apply。TurnFinalizer:69-78仍从旧messages找到pending call，再commitInterruptedToolResults保存第二条。这里两个receipt均是不同操作，不是commitTranscript同operation去重失败；也不是漏runtimeCommitReceipts能力的兼容双写。

因果归因限于已读路径与实际产物，未把remote每个内部exception逐一trace对照为完全证明。新登记B-X08-001，以区别B-M16-001的剩余输入结果静默丢弃；B-M16-001/B-M07-001仍P1/open。D的Linux Gateway取消恢复已有相似Unpaired tool result失败，但未证明同根因或同注入。所有child/SSHcode0、临时目录删除。X08仍blocked，原目标active，不能由typed aborted、operation cancelled或trace complete关闭。

## D 当前基线 Linux 原产物复核（2026-10-18）

只读核对D/evidence末段后，直接SSH读取`/tmp/pilotdeck-d-current-20261018-full-artifacts/`的environment/summary/case-results及gateway-crash/gateway-cancellation JSON；结构化解析在本机Node完成，不执行远端业务。首次猜测cgroup-cleanup.json不存在，远端node/jq不在PATH；本机spawnSync最初默认buffer不足以读取3.7MB case-results，改maxBuffer=8MiB后解析成功。上述工具失败不归为acceptance失败。

environment记录commit44440c9fd23eacc73d0826e662f746bd28da5aa1、runId2026-10-17T16-17-37-389Z、Linux/x64、Nodev22.13.0、nsjail绝对路径、rootfs及专用pilotdeck-d-current-full-20261018d.service/supervisor的cgroup、source-snapshot.tgz。summary overall=FAIL、mandatory68：62PASS/2FAIL/3NOT_RUN/1N/A；build/performance/model/cleanup/linux/evidence/source均PASS，focusedFAIL。model检查进程PASS不能替代MODEL-A/B/RESUME三项明确NOT_RUN。

LIFE-GATEWAY-CRASH原case为PASS、generation2、remainingCgroups=[]；LIFE-GATEWAY-CANCEL和LIFE-UNKNOWN-EFFECT均FAIL、counter=1。原a-LONG有command开始后aborted_streaming，b-SHORT正常完成，a-RECOVER在input后只有agent_invalid_state、`Sidecar terminal payload does not contain an AgentLoop result. Unpaired tool result: command`和model_error终态，无新工具结果。两case共享gateway-cancellation产物，不虚增两种独立失败机制。

这修正B旧概括“本基线fresh Linux acceptance缺失”：已有可归属基线的完成run，但整体失败，非B当前dirty worktree相同source snapshot的验收；B源码探针以当前工作树为准。没有重跑jail、没有计算checksum，也没有把D旧/新产物当B共同通过。cgroups.after.txt记录专用service supervisor归属，cleanup以summary PASS及case remainingCgroups为证据；没有猜造cgroup-cleanup.json。Linux/nsjail门禁保持blocked，原因推进为已有真实片段但完整lifecycle/model条件未通过。

## B-X08-001 原 JSONL 独立进程完整 conversation 续跑（2026-10-18）

同归档代码开启B_CANCEL_CONVERSATION_RETRY=1，原session/writer关闭后由新child读完整原entries、replay为initialState、restoredEntries保持全部记录；新writer对原JSONL restoreState后续写，新turn/run/operation，不是仅恢复operation records或新文件重试。保留同一独立sidecar；不是sidecar/host进程SIGKILL恢复，也没有调用高层resumeAgentSession/projectStorage。

父43274再次固定append→abort→150ms返回，先验结果仍为两补偿/零结果，实际execute/append/provider均1；无断线sidecar43303、reader43355、retry43356；断线sidecar43360、reader43366、retry43367。原记录72/75条、diagnostics=[]，trace81/78records，算法均complete可重建。两个retry分别新增9条，原文件81/84条、diagnostics=[]，均无新工具执行，实际文件仍一行。

无断线retry execute1、model0、tools0，终态error/agent_invalid_state，消息`Sidecar terminal payload does not contain an AgentLoop result. Unpaired tool result: chatcmpl-tool-aefc21b83a6026a9`。这把重复结果从静态Context校验推进到真实新turn的sidecar恢复拒绝，未调用模型。断线retry execute1、model prepare1、tools0；边界探针故意抛B_RETRY_REACHED_MODEL，使新turn失败，证明原pending call被允许进入新prepare；未发恢复provider请求，不能称其成功或断言provider必拒绝。

该命令观察分支exit0只核对以上边界与无第二追加，不关闭B-X08-001。六child/SSHcode0、临时目录删除，完整产物未保留，复跑命令与关键数据已归档。两个原B P1与新P1保持open，X08 blocked，goal active。

## X09 保存后取消、保留连接对照与完整 JSONL 续跑（2026-10-18）

[独立sidecar命令](reproduce-process-resume.md)增加B_STEER_CANCEL_ON_SAVE、B_STEER_KEEP_CONNECTION和B_STEER_CONVERSATION_RETRY。真实Qwen首轮生成文本，Steer的persist_steer实际保存之后、host发送receipt响应之前调用session.abort，等待150ms；分别保留连接或主动丢响应重连。未注入project异常，工具0，不使用生产权限/scheduler/nsjail。观察分支exit0仅核对唯一保存/terminal，不是交付取消验收。

首轮父44228/sidecar44249/reader44261丢响应：provider/model各1、reconnect1，durable20/唯一receipt，applied0/unapplied0；单host error含两次`Inbox item b-real-steer cannot be discarded in its current state.`。JSONL25、diagnostics=[]，operation cancelled/recover terminal；trace82、两个producer、complete/reconstructable=true。cancel已发但ack未观察到。receipt4f7f1fb8-5cd6-4058-83fe-dac24d7ce294、entry9765a9c4-6e0a-4102-82f8-fde5d677c551保留。

父45799保留连接对照：sidecar45843、reader45861，responseDropped=false/reconnect0，cancel ack为cancelled=true，同样单host error、applied0/unapplied0、25entries；insert8/claim19/durable20后step failed23，没有成功discard。receiptaccb59c9-bead-42a8-b119-b6672c76c8ea、entry2fe80fbe-3ebb-47e1-bddf-b0ef548c5df7。因此断线不是必要触发条件，不能归为仅重连失败。

随后两态各增加独立child完整conversation恢复：原session/writer已关闭，child读完整原entries，replay为initialState，restoredEntries保留全部记录；writer.restoreState后向原JSONL续写新turn/run/operation，同一sidecar未重启。捕获实际HTTP body验证旧Steer文本恰好一次，原entry/receipt和旧operation records保持。

| 对照 | 保留响应/连接 | 丢响应/重连 |
| --- | --- | --- |
| 进程 | 父46361、sidecar46384、reader46390、retry46391 | 父46480、sidecar46509、reader46543、retry46547 |
| 原turn | execute/factory/provider/model各1、tool0、reconnect0、cancel ack收到 | 同左但reconnect1、cancel ack未观察到，operation terminal仍cancelled |
| 持久/终态 | insert8/claim19/durable20、step failed23，25entries；单cancelled operation、单host error，两次同文error；applied/unapplied各0 | 同左；无成功discard，重放Context及completed pairing均accepted |
| 原receipt/entry | 52b54a5d-dd13-4832-a1de-d936a713ad68 / d26d0c4a-8732-474c-8013-46d0510befba | cd545246-ef46-4599-b4f2-9db3e3dcc0ee / 5fc3b7d2-d49e-4881-a7a0-298723e265fc |
| 新turn真实请求 | execute/prepare/HTTP各1、tool0；roles=user,assistant,user,user，旧Steer一次 | 同左 |
| 新turn结果 | success、B_STEER_RECOVERY_OK；原JSONL25→47、diagnostics=[] | 同左 |

源码核对：SessionDomainValidation:98-109在带queueItemId的durable message保存时删除已claimed的domain inbox。SteerMailbox:107-125的claimed内存项只在ack时移除；取消使onSteerApplied未完成，close:132-149仍先record discard才移除。domain validation:493-497拒绝不存在的item；TurnRunner:572先await close，catch:586-604再次等待同一rejected close Promise并将cleanup error叠加，最终host error含两个同文诊断。并非两条discard落盘或两次durable保存。A-STEER-001则是ack后project抛错，本例没有该注入，单独登记B-X09-001/P1 open。

未直接量测旧sidecar保存后的Context revision/每条内部exception，不把新turn成功当原交付事件补发；未执行高层resumeAgentSession、host/sidecar SIGKILL或权限授权恢复。四轮child/SSH均code0、目录已删；归档命令保留，原始trace/body未保留。trace complete与JSONL diagnostics=[]不关闭领域状态分歧。原两个P1及B-X08-001/B-X09-001均open，M/UNI/X状态不升级，goal active。

## X09 保存后 SIGKILL sidecar 与新 instance 续跑（2026-10-18）

同命令开启B_STEER_REPLACE_ON_SAVE=1/B_STEER_CONVERSATION_RETRY=1，不发cancel。父47051在durable20后SIGKILL sidecar47082，原端口新instance47119；reader47121独立查询、retry47123完整读原JSONL续写。execute/factory/provider各1、工具0、reconnect1/replacements1；观察到sidecar_instance_restarted、result_unknown_fail_closed。原operation按旧request/binding/stream写result_unknown/SIDECAR_INSTANCE_RESTARTED，recover仍unknown，未被新turn覆盖。

host同时为普通error，含instance restarted与同一invalid inbox discard诊断；applied/unapplied各0、JSONL25/diagnostics=[]。durable的receipt3e27ef16-b315-4cff-a37a-46bab9c9a023、entrydfbbbe17-580c-4a7f-a1e0-8ea16a0c2f32保持单一。说明B-X09-001的已保存未ack清理路径也可由sidecar进程替换触发，不限cancel；没有host SIGKILL。

新instance接受新operation，retry execute/prepare/HTTP各1、工具0，roles仍user,assistant,user,user，原Steer一次；success/B_STEER_RECOVERY_OK，原文件25→47、diagnostics=[]，原receipt和旧unknown operation records逐项不变。不是恢复旧stream或确认原交付完成；同session新operation可用不能解除原unknown。

原trace76records、两producer，incomplete/reconstructable=false，reason=producer_end_missing（被SIGKILL的sidecar）。与取消态trace complete分开记录，不将producer死亡补为end或伪造trace完整性。原child SIGKILL，其余三个child/SSHcode0、临时目录删除。X09保持partial、UNI保持partial/blocked，B-X09-001仍P1/open，goal active。

## X03 真实 summary 期间 manual/auto admission 对照（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)增加B_COMPACT_ADMISSION与B_COMPACT_AUTO。仅内存转换已有worker，以真实summary首个text_delta作为在途检查点，同步尝试第二handle.compact、直接session.compact和handle.submit.next。没有修改worker/生产代码，不注入假summary结果。首进程边界保存后仍SIGKILL，再独立恢复；未用并发Promise时间猜测是否到达summary。

manual父48690/child48718/恢复48853：原手动命令改经handle.compact，在真实summary首delta三个入口分别报`Agent handle is not idle for maintenance.`、`Agent session is not idle for manual compaction.`、`Agent handle already has an active turn.`。inFlight=0反映maintenance reservation不是普通turn，不代表空闲。最终单boundary，保存快照4消息、恢复请求5消息，diagnostics=[]。summary实际HTTP2（正常及应急summary各1），恢复HTTP1，不能把单boundary称单summary请求。

auto探针失败尝试保留：父49261在启动前因config字符串匹配两处、replaceOnce断言3!==2而exit1，空临时目录后用rmdir清理（首次fs.rm缺recursive产生EISDIR也保留）。父49316/child49370未启legacy策略，普通真实请求成功但compaction starts/boundaries均0，预期单boundary失败/exit1。父49646/child49662启legacy但512窗口下估算210/effective448、ratio0.46875，policy_skip，starts1/boundary0，普通turn成功仍不符合压缩探针/exit1；不是summary或admission成功。

最后父49843/child49856设置legacy、256窗口/64输出预算：真实summary首delta三个并发入口均同上拒绝，inFlight1。summary HTTP2，compaction_started仅1、trigger=auto、operationad2b6332-d8c3-483a-ad9f-ab555bc3cbe9，boundary1，diagnostics=[]。原turn单error/prompt_too_long，受压窗口内未调用普通回答模型；不称原任务通过。child随后SIGKILL，恢复49992使用原大窗口，HTTP1，保存snapshot3消息→恢复request4消息精确匹配、diagnostics=[]；不是重发auto summary。

两成功命令均exit0，只证明同handle/session的manual维护互斥及自动Loop压缩期间manual/submit拒绝、单边界和跨进程历史恢复；不覆盖直接绕开handle的submit、不同handle/instance、queued followup/generation、多owner并发、取消后释放、保存后投影恢复或真实摘要质量。所有已启动child/SSH结束、临时目录删除。X03/M08仍partial、原问题保持open，goal active。

unknown入口补读：SessionAgentLoopOperationLedger:43-51/164-170的recover/reconcile只返回已有known terminal，不由receipt推导整个Loop结果；client:608-650的恢复unknown需要options.reconcileResultUnknown返回可核定结果，随后按原unknown身份写terminal。当前src内该选项只有client定义/传递/调用，未找到生产装配注入；默认factory等指定文件读取亦无注入。既有synthetic callback成功不能代替真实operation外部核对，本轮未伪造resolution结算原unknown。

## X02 完整 Loop effect 故障与重放门禁（2026-10-18）

新增[完整Loop命令](reproduce-loop-effect.md)，固定模型、真实AgentLoop/插件/Context/JSONL，五态。首次父51290只写三durable消息却未保存turn_result，reader51293按incomplete turn跳过三消息并警告，错误地期望无replay diagnostics导致exit1；这是探针宿主接线缺失，不归为恢复丢失。修正为保存真实turn_started，仅当Loop实际返回result才recordTurnResult；抛错/unknown不编造终态。

父51793五态观察exit0：

| 态 | Loop行为 | 保存/Context/独立读盘 |
| --- | --- | --- |
| baseline | later hook1/model1，单success terminal，finish/dispose各1 | saves3/revision3/mutation3；reader51799读5entries，标准replay三消息/diagnostics=[] |
| before_save | B_FULL_LOOP_BEFORE_SAVE向调用方抛出；事件0，later/model0，第二effect未执行 | attempts1/saves0；仅turn_started，未用reader，不将无文件假设为无diagnostics |
| unknown | typed AGENT_LOOP_RESULT_UNKNOWN向调用方抛出；无assistant/terminal，later/model0 | actual save1；reader51802读2entries，原receipt存在；标准replay跳过incomplete turn单消息、warning1 |
| after_save_throw | B_FULL_LOOP_SAVE_ACK_LOST向调用方抛出；无assistant/terminal，later/model0 | save1；reader51803同上，实际记录未丢失，不等于原Loop投影完成 |
| apply_failure | B_FULL_LOOP_APPLY_FAILURE向调用方抛出；无assistant/terminal，later/model0 | save1、revision0/mutation0；reader51806同上，未执行failedProjections自动恢复 |

四故障均save-effect failed、later-effect skipped(failed)，finish/dispose各1；unknown/apply_failure的loop.commit.message completed只证明host save返回，不表示Context或领域终态通过。close-pairs均precondition skipped（无tool call）。prototype注入仅在本进程/每态串行，finally恢复原方法；不是跨进程/真实磁盘故障。四reader code0、临时目录删除。本次推进M06向调用方传播及清理证据，未运行宿主TurnRunner处理、旧operation reconciliation或跨owner共同验收，X02仍partial、B-M07-001仍open。

后续父52062对完整Loop补强每started unit单终事件、四故障不得返回result/terminal断言，五态通过；reader52073/52103/52107/52110均code0。仍是上表相同边界，不虚增业务场景。

### X02 宿主 TurnRunner 组合

同命令B_EFFECT_HOST=1使用createAgentSession与真实TurnRunner，通过显式test-only __agentLoopFactory注入原Loop；包装宿主传入的原commitMessage，不由探针补写turn_started/turn_result。父52506首轮baseline错误地把accepted_input和turn_result的runtimeCommit也算effect消息（5!=3）而exit1；修正独立reader只数带message字段的commit，未放宽执行/终态断言。

父52594五态exit0：baseline单success、save3/revision3、reader52595读8entries/replay4消息；before_save单error/agent_invalid_state、save0、无model/later；unknown实际save1，typed AGENT_LOOP_RESULT_UNKNOWN向外抛，无terminal，reader52598读5entries，仅原accepted user进入replay，已存effect因incomplete turn被跳过并warning1；after_save_throw和apply_failure各单error/agent_invalid_state、save1/model0/later0，reader52604/52608各7entries、标准replay含原user+已保存effect、无diagnostics。apply_failure原Context revision0，与重放后可见消息区分。

五态finish/dispose各1，所有reader/JSONL diagnostics=[]；四reader code0、目录删除。普通错误的宿主error结果使已存候选进入重放，而typed unknown不发布结果；不能将两者统一为“故障均无历史”或“均已投影”。不含sidecar operation ledger、外部provider或高层resume，故不关闭unknown/原failed projection门禁。X02推进至宿主组合，重入/late effect、跨owner仍需验收。

## M07 启动中途失败与取消后迟到 create（2026-10-18）

新增[启动命令](reproduce-plugin-startup.md)，父52856完整AgentLoop两态exit0，模型为固定fixture且第一run均未调用；没有writer、provider、transport或工具。第二plugin create抛错时：单error/agent_model_error `AgentLoop plugin second failed during create`，first.finish/first.dispose各1，third未create。取消等待中的create时：单aborted，first同样清理各1；Loop已结束后释放gate，second迟到实例单dispose、finish0。两态在同AgentLoop的新run由新runtime重新create三plugin，单success，model总计1，旧实例不再dispose，所有started unit单终事件。

这补启动中途回滚与迟到create清理的局部路径，未同一LoopPluginRuntime重新initialize，不关闭B-M07-001；迟到实例在新run开始前已清理，不证明两generation并行隔离。无required/optional/safety manifest全矩阵、外部资源树或超时残留验收。源码补读LoopPluginRuntime:23-110,330-410与AgentLoop:90-194，状态仍read/partial，goal active。

### M07 超时旧 hook 与下一 run 重叠

父53745复跑上述两态并增加忽略abort的外部plugin generator：旧beforeRequest等待gate，abort后1000ms cleanup预算耗尽，单aborted、finish.0/dispose.0各1；原生observation记录一次plugin.cleanup-incomplete，drained=false，correlation仍为late-run-0。旧generator的finally尚未执行，不能将dispose返回视为业务排空。

保留旧gate未释放，同AgentLoop的generation1新run完成，model1/save1（新run正常assistant）；随后才释放旧gate，hook.finally.0执行一次，旧hook拟产出的MUST_NOT_SAVE_LATE未保存，model/save不再增加。命令exit0，预期lifecycle deadline warning保留。这补单个迟到effect的generation隔离证据，不证明旧hook已及时停止、外部资源树释放或同LoopPluginRuntime重入可用；B-M07-001保持P1/open，UNI-07/卸载门禁仍partial。

## X08 默认 scheduler / permission 装配复验（2026-10-18）

[进程命令](reproduce-process-resume.md)加B_NATIVE_SCHEDULER=1：只注入model Port与真实ToolRegistry，不注入tools Port或scheduler。session默认装配ToolRuntime、PermissionRuntime、ConcurrentToolScheduler和adapter；自定义audit_append的checkPermissions显式allow，execute仍是对新临时目标的实际追加。源码补读AgentSessionScopeBundle、ToolRuntime、PermissionRuntime、ConcurrentToolScheduler、toolSchedulerAdapter、ToolRegistry及durablePermissionAudit；不登记相邻模块全覆盖，不将自定义工具称内置工具或nsjail。

父54741正常/断线对照exit0：sidecar54788/54849，reader54847/54856，断线独立trace reader54857。两态permissionChecks1，execute/factory/tool/实际追加各1，provider2，reconnect分别0/1；唯一success/B_APPEND_ONCE_OK，tool_result_message及domain tool_result各1，Context/completed pairing均accepted。JSONL86/87、diagnostics=[]；trace均146records、两个producer、complete/reconstructable=true，断线独立turn/modelCall查询完整、providerLogs2。正常receipt924412f4-ffe9-460c-b47c-7c1855a17f4f/sequence71；断线receipt4cb04da7-ab81-4236-8b0e-01439880200b/sequence72。首轮reader的permission过滤遗漏permission_completed，后改startsWith('permission')；不能从旧过滤结果宣称无权限落盘。五child/SSHcode0、临时目录删除。

父55294以B_CANCEL_DELAY_AFTER_APPEND=1/B_OBSERVE_CANCEL_RACE=1复验取消：

| 边界 | 无断线 | 响应丢失/重连 |
| --- | --- | --- |
| 进程 | sidecar55332、reader55416 | sidecar55417、reader55449 |
| 执行/权限 | permissionChecks1，permission_started72/completed73 allow；实际追加/tool/provider各1 | permissionChecks1，permission_started66/completed67 allow；实际追加/tool/provider各1、reconnect1 |
| 结果 | call chatcmpl-tool-88bb7e0438ab5f61，两条错误补偿sequence74/75、不同receipt；无domain tool_result，step aborted77 | call chatcmpl-tool-a073103674f3a205，tool_result_message0/domain result0、step aborted69 |
| 恢复 | JSONL79/diagnostics=[]；Context及completed pairing均拒绝Unpaired tool result | JSONL71/diagnostics=[]；Context允许pending，completed pairing拒绝unpaired calls |
| 终态/trace | host aborted、operation cancelled；81records、complete、两producer | host aborted、operation cancelled；78records、complete、两producer |

两补偿receipt为78d82448-083b-4c23-98ed-3d58c77f1710和f13ef712-2f96-4be2-9efa-f6ade355c64a。四child/SSHcode0、目录删除。observer exit0是反例观察通过，不是领域验收；B-X08-001已推进至默认scheduler/permission路径，不能继续概括为仅注入ToolPort。权限deny/交互、内置工具、执行world/nsjail、并发和共同验收仍缺，X08保持read/blocked，四个P1仍open，goal active。

### 默认 scheduler 启动缺失、替换与 listener 关闭

父56820用B_PROCESS_MODES=startup_missing,replace,unload和B_NATIVE_SCHEDULER=1，exit0。startup sidecar56836缺agentLoopPlugins能力，execute/factory/provider/tool均0，单agent_invalid_state，尚未执行权限检查。

replace原sidecar56837在真实write完成、execute_batch响应前SIGKILL，replacement56901、reader56929、旧operation retry56930。默认permissionChecks1/allow，实际tool/追加/provider各1，reconnect1；JSONL72/diagnostics=[]，domain tool_result成功sequence67、step completed68，但tool_result_message0。replay Context允许pending，completed pairing拒绝unpaired calls。原request-cf7ed620-e71c-49d2-ad38-58c1b12b6861按原binding/stream写result_unknown/SIDECAR_INSTANCE_RESTARTED，独立recover仍unknown；host单普通error。旧retry execute/model/tools均0；新scope真实模型success/B_NEW_SCOPE_OK，原追加仍一次，不构成旧operation结算。trace65/incomplete、缺被杀producer_end。

unload sidecar56939/reader56941同样默认权限allow、tool/追加/provider各1、reconnect1、JSONL72、成功domain result67却无模型结果消息。listener_closed仍active1/settled0、sidecar进程存活，host error/Failed to connect；原request-33eab9cc-23cb-418b-ab68-f33b058c85b7为result_unknown/TRANSPORT_INTERRUPTED，recover不变。trace65/incomplete、旧producer未end。两态说明已有领域执行成功记录并不足以自动结算Loop；没有将记录抄为模型结果或fabricate completed。七child中原替换进程SIGKILL，其余code0，SSHcode0，临时目录删除。

### 默认 permission deny 与断线缓存错误结果

命令增加B_PERMISSION_DENY=1，只对自定义工具返回明确deny，不启bypass、不替换PermissionRuntime。父57348正常sidecar57409/reader57465，断线sidecar57466/reader57498/trace reader57510，exit0。两态checkPermissions1、实际execute/追加0，目标文件ENOENT；provider2，reconnect0/1，单success文本B_AUDIT_PERMISSION_DENIED，不能称工具执行成功。

两态permission_started69/completed70 decision=deny，domain error result71、step completed72，单isError模型结果sequence73。正常receipt87498318-5344-4edf-942d-ad5ad5a8b842，断线receipt1a2c6f33-25e0-400e-91b9-861c0c4f4612；JSONL88/diagnostics=[]，Context/completed pairing accepted，原operation completed。trace均146/complete/两producer，断线独立turn/两modelCall查询完整、providerLogs2；cached_module_response_replayed未再执行权限检查或工具。五child/SSHcode0、目录删除。补deny局部路径，不覆盖交互授权、权限修改/撤销、内置工具或nsjail，不关闭X08/UNI。

### 内置 write_file 正常、断线与写后取消

同命令增加B_BUILTIN_WRITE=1，使用原createWriteFileTool/默认NodeFs与原validateInput/execute，wrapper只计数、断言临时目标输入及在原execute返回后触发abort。默认PermissionRuntime通过临时workspace的acceptEdits规则allow，未用bypass；工具checkPermissions计数0符合该规则优先级，permission_started/completed仍落盘。源码读取`writeFile.ts:1-190`、`writePermissions.ts:1-76`及`PermissionRuntime.ts:43-60`；不覆盖内置工具全集或Linux execution world。write_file创建新文件，不称非幂等追加；除内容外独立核对原execute计数。

父58092四态exit0：

| 路径 | 正常 | 断线 |
| --- | --- | --- |
| 进程 | sidecar58145/reader58159 | sidecar58161/reader58194/trace reader58200 |
| 执行 | 原write_file execute1，文件精确B_APPEND_ONCE加换行，provider2 | 同左，reconnect1，cached capability response复用 |
| 结果/恢复 | 单success/B_APPEND_ONCE_OK，domain成功result84、单模型结果86，JSONL101 | 单success/B_APPEND_ONCE_OK，domain成功result77、单模型结果79，JSONL94 |
| 收据 | 4b905c6a-746e-4bdb-8d17-faec76d34c9e | e5fd7316-1465-4a19-bb7d-47f3e13f9cbf |

两态diagnostics=[]、Context及completed pairing accepted，operation completed；trace146/complete、两producer，断线独立turn/modelCall查询完整、providerLogs2。

写后取消无断线sidecar58201/reader58206：原execute/文件写/provider各1，cancel ack cancelled=true，operation cancelled/host aborted；同call chatcmpl-tool-b556aeb89b6dae8f两条错误补偿sequence79/80（第二receipt1505582b-3c11-4130-8ff3-90d8820f4a88），无domain tool_result，step aborted82，JSONL84/diagnostics=[]。Context和completed pairing均拒绝Unpaired tool result。trace81/complete。

取消断线sidecar58207/reader58261：原execute/文件写/provider各1，reconnect1，cancel发送但ack未观察；operation cancelled/host aborted，同call chatcmpl-tool-8376206f0c0b3ae9没有模型结果/domain结果，step aborted77，JSONL79/diagnostics=[]。Context允许pending，completed pairing拒绝unpaired calls，trace78/complete。九child/SSHcode0、目录删除。B-X08-001也在内置文件工具/default scheduler/permission路径复现；写成功不能由aborted/complete trace推导为单结果结算。未运行nsjail或修复实现，X08仍blocked。

### 内置写取消后完整 conversation 真实 provider 续跑边界

父60023以B_CANCEL_CONVERSATION_RETRY=1/B_CANCEL_RETRY_REAL_PROVIDER=1运行两取消态，恢复child配置真实streamModel、原工具schema、toolChoice=none及HTTP status/roles采集，未故意抛B_RETRY_REACHED_MODEL。原session/writer关闭后，独立child读完整原JSONL、restoreState并向原文件新turn续写；同sidecar仍在，不是高层resume或进程崩溃。

无断线sidecar60058/reader60111：实际write/provider各1、host aborted/operation cancelled，JSONL84、同call chatcmpl-tool-a18e46d26cce6acb两补偿79/80，receipt d3c1c2ca-b214-492b-8996-f97d60d7e66d和67a81b5a-9d73-46b6-9966-eef6a957a106。retry60113 execute1/model prepare0/tools0/HTTP0，单error/agent_invalid_state，Unpaired tool result；原文件84→93、diagnostics=[]。

断线sidecar60135/reader60143：实际write/provider各1，原call chatcmpl-tool-85c366818b7beff7无结果，JSONL89、Context允许pending、completed pairing拒绝。retry60144 execute1/model prepare1/tools0/HTTP0，单error/agent_model_error：`AgentLoop plugin pilotdeck.auto-compact failed at requestRouted: Context contains unpaired tool calls`；原文件89→99、diagnostics=[]。这把原prepare主动抛错边界推进到后续requestRouted配对检查，没有真正发送恢复HTTP，不能报告provider拒绝或续跑成功。

源码AgentLoopRequestPreparation:48-73确认prepare先于requestRouted；LoopPluginRuntime:300-303/374-377对request effect执行completed pairing检查。以上错误不表示auto summary已调用，只是该插件的request effect被配对门禁拒绝。六child/SSHcode0、目录删除，实际文件仍一次写且tools0。observer exit0不关闭B-X08-001/X08 blocked，原两个及新增两个P1均open。

## X04 opaque 来源映射的真实 provider 与独立读盘对照（2026-10-18）

只读C既有[P1 provider/plugin opaque请求变换被错误标记为Context来源可重建](../C/issues.md#p1-providerplugin-opaque-请求变换被错误标记为-context-来源可重建)及其m11-opaque-probe；B不复制问题ID、不修改C。新增[真实请求来源命令](reproduce-request-source.md)，真实AgentLoop/Context/plugin/preparation/streamModel，Qwen3.5-27B，原生磁盘trace与invocation sink。独立reader query同sink；无sidecar、router generation、持久session transcript或崩溃恢复，默认Loop保存回调不能当外部writer receipt。只写B命令与证据，运行临时目录最终删除。

父61096/reader61115：原Context revision0/message initial:0原文B_X04_CONTEXT_ORIGINAL。requestBuilt改为Reply only B_X04_BUILT.，host.prepare改为Reply only B_X04_PREPARED.，requestRouted再改Reply only B_X04_ROUTED_OK.。实际HTTP1/status200，单success/单terminal，provider回复B_X04_ROUTED_OK；canonical、实际HTTP body与磁盘invocation requestBody中的消息均为最后文本，原Context user仍原文。

canonical contextId=f2638549-8eac-496b-ae6c-f0dbcc9cc0af/revision0，sources仍指向原initial:0/version1，没有变换映射；provenance明确opaque mapping unavailable。独立query却complete/reconstructable=true/reasons=[]。同logicalCallId=b-source-run:model:1，provider requestLogId5018c023-79ea-4b86-9e0b-0d37bc69b17b、requestId49672b66-621d-47cb-b0c2-2fa450746e28，provider outcome success。这是实际HTTP记录与磁盘日志相等但来源证据不足，不是Context被反写或provider请求丢失。

补B_SOURCE_IDENTITY=1三处同样经过hook/prepare但仅复制原消息。父61302/reader61389，HTTP1/status200、单success/terminal；原Context、canonical、实际HTTP/invocation消息均B_X04_CONTEXT_ORIGINAL，source refs与原snapshot相同，query同样complete/reconstructable=true。没有强求该无指令标记的回复文本，实际为普通解释答复。requestLogId584f3c2f-0da5-4eed-805f-f2c82c066762、requestId94f04d8c-de6c-407b-ac36-08befc797e2f；该对照区分内容无变换和opaque变换，却不证明TraceStore能区分二者。

两命令exit0只确认现象，reader/SSH均code0、目录删除，原始trace/body不留存，关键值来自工具输出；不是修复验收。源码复读AgentLoopRequestPreparation:30-80、LoopPluginRuntime request effect、TraceStore:208-252：当前校验sources refs属于revision，不验证输出消息映射。此为C既有问题的真实provider补证，X04/UNI-02/06/08保持partial/blocked；不能用同sinkcomplete关闭来源门禁，跨重启/route generation/materialize取消及共同签认仍缺。

## X03 真实 manual summary 取消、迟到完成与同 handle 复用（2026-10-18）

[压缩命令](reproduce-real-compaction.md)增加B_COMPACT_CANCEL，读取原worker但仅在内存改为真实summary首delta取消原manual signal，不改production/test文件。父61947/compact61966/recovery61967：summary HTTP1，首delta已取消，流未完整返回；manual outcome aborted、boundary0、compactionFailures1。首worker正常退出，独立高层resumeAgentSession恢复HTTP1，canonical请求精确原16条history+新input=17，diagnostics=[]。这不是SIGKILL，未把取消流称完成summary；两child/SSHcode0、目录删除。

父62194/compact62209/recovery62314再加B_COMPACT_IGNORE_CANCEL/B_COMPACT_CANCEL_REUSE：只在探针summary transport不传signal，manual原signal在首delta仍aborted，真实provider迟到完成normal/emergency两次summary HTTP，非假摘要。ManualCompactionController在tryAutoCompact返回后throwIfAborted，最终aborted/boundary0/failures1，未保存迟到replacement。取消返回后同handle普通turn真实HTTP1，单success/B_COMPACT_CANCEL_REUSE_OK、inFlight0；随后独立恢复HTTP1，原history+reuse user/assistant共18条，再加新input=19精确匹配、diagnostics=[]。两child/SSHcode0、目录删除。

后项证明manual guard和session可继续使用；该轮入口实际为session.compact，未取得handle维护reservation，因此不单凭它宣称维护slot释放。当前代码ManualCompactionController:85-101返回后signal检查与AgentHandle维护finally已读；summary继续执行两次，不能称资源立即排空。后续改handle入口另验；未覆盖保存中cancel、unknown、跨owner/多instance或摘要质量，M08/X03仍read/partial。

### Auto 迟到 summary 丢弃后 pending bracket 未结算

同命令增加B_COMPACT_AUTO_CANCEL：真实auto summary首delta先执行三个admission拒绝，再handle.abort；B_COMPACT_IGNORE_CANCEL只让summary transport忽略signal，Loop/host原signal正常取消。父62663/child62679严格命令exit1，真实summary HTTP2均完整返回，但child因SessionDomainValidationError/turn_has_pending_compaction退出1；父finally清理child/SSH/目录。失败保留，未将其改为通过。

父62849/child62869开启B_COMPACT_OBSERVE_AUTO_CANCEL独立读盘并另启高层恢复62963。原JSONL29/diagnostics=[]/boundary0：auto-pressure turn_started18；operation started21/accepted22；compaction_started25、operation00836edb-499d-4e21-b37e-8e74cbd29716，trigger auto；没有compaction_completed/failed或原turn_result。原Loop operation request-c986a327-e396-4d3b-beb7-8123bac71730在sequence27写outcome cancelled/result aborted，messages仍17条原history+原新input。child晚到summary normal/emergency各HTTP1，返回后发生turn_has_pending_compaction。无普通回答HTTP。

恢复child62963正常退出：真实HTTP1、报告无diagnostics，boundary仍0/starts1，实际canonical请求为原16history+已接受auto input+恢复input共18条；原文件29→59、afterDiagnostics=[]。新turn可完成不结算旧compaction/turn。observer父exit0只验证child失败和产物，不是业务验收。原child退出1、恢复child/SSH0、目录删除，原raw产物未保留。

父63116/child63130/recovery63142去掉IGNORE_CANCEL作为同auto路径对照：首delta后summary HTTP1被原signal取消，单host aborted、boundary0；compaction_started operationad533b8b-dc88-4477-94c0-0b484d12f27e，report failures0（不能从0推断没终态，wrapper可记录skipped/completed）。新进程恢复请求17条旧history/input+恢复input=18，diagnostics=[]，两child/SSH0。正常signal取消通过，不扩大迟到反例为默认provider必现。

源码组合核对：durableContextRuntime:67-115先record started，成功compacted result defer completion；LoopPluginRuntime:197-225在abort后的generator cleanup消费返回而不应用迟到effect，故没有TurnRunner commitCompaction/onCompactPersisted callback；TurnRunner:483-514只在这些callback中commit/fail deferred，正常aborted退出未关闭该pending。SessionDomainValidation:326-335拒绝带pending compaction的turn_result。C既有auto late summary候选问题有独立上游证据，本项新增B-X03-001/P1 open登记其下游持久bracket及宿主终态后果；没有断言迟到replacement已写入或Context被覆盖。现共五个B P1/open，原两个保持，X03仍partial/X08 blocked，goal active。

### 维护入口纠正与取消终态完整读盘

前两manual取消探针实际调用session.compact，故只支持session可继续使用；命令已改handle.compact，未追溯改写旧运行。父63817/compact63837/recovery63957真实迟到summary再次完成normal/emergency两HTTP，handle原maintenance signal已取消：原operation16ece010-ddfd-4870-a9e3-2888db7e8be0明确compaction_failed/error=B_CANCEL_REAL_SUMMARY_DELTA，manual turn_result aborted、boundary0；同handle reuse单success/B_COMPACT_CANCEL_REUSE_OK、inFlight0。独立恢复18条history+新input=19精确匹配、diagnostics=[]。本轮才形成handle维护slot释放证据，两child/SSH0、目录删除；未称迟到summary及时drain。

父63875/compact63882/recovery63938正常signal auto取消补完整facts：compaction operationcbfd43e9-13e2-4727-9df8-8a379022e7ea先started后completed/status=compacted，原turn_result aborted、boundary0；summary仅HTTP1且未完整返回，恢复17+1=18消息/diagnostics=[]。这说明前轮failures0不是缺终态；但completed的compacted状态也不能当replacement已保存。当前durableContextRuntime对compacted却无result的非manual分支立即record completed，本轮未保存该返回对象，故不将分支推断写成已量测内部值，也不另造重复issue。记录取消/压缩状态与boundary的联合语义供M08/M04共同裁定，不升级X03/UNI。两child/SSH0、目录删除。

## X03 维护期间排队、主动 dispose 与取消返回值（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)补B_COMPACT_FOLLOWUP/B_COMPACT_DISPOSE；仍只在内存改原worker，未写生产/测试。followup在首个真实summary delta提交两个promise，不在持有maintenance的回调内await；dispose也先发起再退出回调，避免探针自等待。

| 路径 | 进程与summary | 持久事实及排空 | 独立高层恢复 |
| --- | --- | --- | --- |
| 原signal取消+两个followup | 父66310/worker66352；summary HTTP1首delta取消、未完整返回 | delta时admissions0/pending0/JSONL19，无两队列turn记录；维护aborted/failed后agent_turn_enqueued22/23，turn1 started24/result46 success，turn2 started48/result70 success。各真实HTTP1，回复B_MAINTENANCE_QUEUE_1/2，whenIdle后pending0/inFlight0 | reader/recovery66394；原16history+两次user/assistant=20，再加恢复input=21消息精确相等，diagnostics=[] |
| summary transport忽略取消+两个followup | 父66487/worker66504；normal/emergency真实summary HTTP2均迟到完成 | 同样在维护期间admissions0/pending0/JSONL19；operation7c6647a3-6d8f-486f-882e-93783ad282de failed/B_CANCEL_REAL_SUMMARY_DELTA，boundary0、manual aborted；随后enqueue22/23、两个result46/70 success，真实队列HTTP各1，pending0/inFlight0 | recovery66607；20+1=21消息精确相等，diagnostics=[] |
| handle.dispose取消维护 | 父66370/worker66393；原调用外部signal未abort，handle拥有的维护signal负责取消；summary HTTP1未完整返回 | delta时dispose尚未完成，submit/compact/followup均报handle draining；operationc3f527ef-c3f9-4e19-943d-dfd224d608f1 failed、manual aborted/boundary0。await维护及dispose后inFlight0/pending0，再followup报disposed | recovery66396；16+1=17消息精确相等，diagnostics=[] |
| dispose+summary transport忽略取消 | 父66464/worker66488；真实summary HTTP2迟到完整返回 | draining时三入口拒绝；operation34c5a4a6-8bad-4778-89e2-7c0371766c4d failed/B_DISPOSE_REAL_SUMMARY，manual aborted/boundary0；summary返回后dispose才完成，disposed拒绝新followup | recovery66577；16+1=17消息精确相等，diagnostics=[] |

四命令exit0，各两child/SSHcode0、临时目录删除。只是取消路径上的本地handle维护/队列证据；followup promise未完成时不承诺durable admission，忽略signal的summary确实继续生成，不称远端计算及时取消。不覆盖queued执行中dispose、compaction保存中取消、跨owner卸载或session崩溃中尚未落盘的followup。

B_COMPACT_CAPTURE_RESULT=1对正常signal auto取消追加只读返回值包装，父66990/worker67009/recovery67054：实际input.trigger=auto、返回type=compacted/tier=full/**hasResult=false**/messageCount1/abortSignal.aborted=true。原summary HTTP1未完整返回，operatione82cf191-f97e-446a-8900-f97c8e0af015记录completed/status compacted，turn aborted/aborted_streaming、boundary0。独立请求原16history+已接受input+恢复input=18精确相等/diagnostics=[]。两child/SSH0、目录删除。本轮直接捕获返回对象，确认durableContextRuntime非manual无result立即completed分支；completed仍不证明replacement已保存，未另造新P1或关闭B-X03-001。

## X04 真实 provider generation、退役与整体 dispose（2026-10-18）

[四态复跑命令](reproduce-provider-generation.md)直接使用createNativeModelInvocationProvider、ModelInvocationProviderRegistry、createRegistryRouterModelInvocationPort、真实Router及公开createRouterModelInvokerPort。标签包装只记录代号/HTTP和dispose；四态中的在途旧流额外停在首个真实text_delta本地gate。无完整AgentLoop、sidecar、session持久恢复或deployment generation；独立child只读原生invocation JSONL。provider原生stream/prepare未被stub替换。

初版三态父68206/reader68239：identity旧代HTTP200；prepare后replace到generation2、await retired、old dispose后，原prepared仍不变却使用new发HTTP200；unregister后原prepared产生provider_not_found事件、HTTP0。两个成功请求的独立磁盘invocation各1/outcome success，body与捕获实际HTTP相同。命令exit0/readerSSH0、目录删除。后续增加在途第四态，未把首版描述为失败。

四态父68585/reader68657：identity旧代1 HTTP200、requestLogId404528c6-29e8-412e-846f-93474dc7af5f；prepare后replace旧代已dispose，new代2 HTTP200，requestLogId3b098e91-fa23-491c-bc9d-67f368338516；unregister同样HTTP0/provider_not_found。两成功答复均B_GENERATION_OK，prepared request内容未变化，但没有generation lease绑定。补强C既有[prepare与stream间替换P2](../C/issues.md#p2-prepare-与-stream-间替换会热换已准备-invocation-的实现)，不新增B ID。

第四态先让old真实HTTP首delta停在gate，replace发布new后retiredDone=false/old未dispose；new ordinary invocation真实HTTP200先完成。随后await registry.dispose已返回，registryDisposed=true、retiredDone=false、disposed只有new；旧gate仍未释放。释放gate后old原生流完成，单独await retired才retiredDone=true，disposed=[new,old]。旧/新输出均B_GENERATION_OK、used=[old,new]，说明已开始旧流未热换；但整体dispose返回不证明旧generation排空，补强C既有[registry.dispose漏等退役generation P1](../C/issues.md#p1-registrydispose-不等待已被-replaceunregister-移出的-generation)。gate是消费侧暂停，不宣称远端仍在计算。

独立reader68657共有四条成功invocation：identity、prepare后replace、active new（ef3764b6-9ec5-4e2c-8ec7-6ab172a718ca）、active old（03443166-ee56-4c41-ab89-effb17d2c659），各logicalCallId唯一、HTTP200/outcome success/responseComplete=true、请求消息与各实际HTTP一致。unregister无provider日志；JSONL本身没有代号，不能单由provider/model字段判别generation，代号来自原生provider外层记录。命令exit0/readerSSH0、临时目录删除，四态绿色为反例观察通过，非generation/drain合同验收；M/UNI/X及五个B P1/open保持。

## 历史文档与进程核对（2026-10-18）

B目录12份Markdown检查通过：无行尾空白、fence成对、21个本地链接目标存在、8个shell块经zsh -n、8个内嵌Node程序经node --check。覆盖表M05/M06/M07/M08/M10/M11/M16保持read/partial，X08 read/blocked；issues五个B问题保持P1/open。git diff --check按B路径通过；本目录尚未跟踪，故另用独立Markdown检查覆盖实际内容，不以空git diff代替文件检查。

branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1；git status原有生产/测试/协议dirty列表保留，本轮手工编辑只有B文档。全部本轮exec会话结束，各探针finally结果已逐项记录；ps核对本轮13个父Node PID均不再存活。未commit/push/deploy，未修改memory。只完成上述局部证据采集和记录，不宣布原审核目标完成；旧unknown完整结算、X03 pending/状态语义、X08配对、X09交付、manifest/drain/generation、nsjail和跨owner共同验收仍未关闭，goal active。

## 维护与 generation 增量后的核对（2026-10-18）

本次新增维护四态、auto返回值一态、generation初版三态与扩充四态均已运行，所有探针父命令exit0；绿色只覆盖各自声明的行为断言，generation热换/漏drain仍是反例。finally均已回收child/SSH并删除临时目录。ps对本次19个父/worker/recovery/reader PID66310/66352/66394/66370/66393/66396/66464/66488/66577/66487/66504/66607/66990/67009/67054/68206/68239/68585/68657无存活结果；没有本次未结束的exec会话。

B现13份Markdown、26本地链接，9个shell块经zsh -n、9个内嵌Node程序经node --check，行尾空白/fence/五个P1 open与M partial/X08 blocked状态检查通过；B路径git diff --check通过，独立文档检查覆盖尚未跟踪文件。branch/HEAD与原dirty列表现场复核一致，仅B目录有本次手工编辑。无commit/push/deploy、无memory写入。此记录不是阶段验收或目标完成，原goal保持active；下一步仍需旧unknown/compaction pending/工具配对/Steer交付及materialize取消、完整manifest、跨owner业务排空和Linux/nsjail共同复验。

## X04 原生 dispatcher 物化等待期间取消（2026-10-18）

[generation命令](reproduce-provider-generation.md)后加materialize正常/取消两态，共六个case；原生host port→同进程原生dispatcher→真实Router materializer，等待gate只置于原materializer前。不经过TCP/stdio、不运行完整Loop；工具执行端口为空且未调用。原生prepare/streamModel/Router继续使用真实Qwen配置，日志sink通过dispatcher input.host注入，未将host-only sink放入wire context。

首轮扩展父70109/exit1：取消态HTTP0，但探针错误要求必须throw/error event而失败；finally SSH0/目录删除，未进入独立reader。不把该断言失败归为业务错误。随后补充host日志接线，并把断言限定为不发HTTP/不产文本，完整输出原始events与error；没有改生产实现。

父70391/reader70429/exit0：前四generation态重验相同现象；正常materialize态prepare call有signal、materialize_prepared_request无signal，gate释放后原Router物化返回，stream_next有signal，真实HTTP1/200、message_end正常。独立日志requestLogId53977c34-43e4-4aee-b7c5-6cd5039f6b55、logicalCallId materialize-call-false/outcome success，body与实际HTTP相等。

取消态在materializer已等待gate时abort原controller，再释放gate。materialize call hasAbortSignal=false，迟到materialized request仍返回，messages与原请求相等；随后stream_next带aborted=true，原Router在执行入口检测取消后正常return，**events=[]、无异常、HTTP0**，无对应provider invocation日志。不能写成stream拒绝/抛错、取消后provider已发送或Loop保存了迟到候选。此为C既有[materialize未传turn signal P2](../C/issues.md#p2-host-materialize-prepared-request-未传递-turn-取消信号)的原生dispatcher调用边补证，未新增B问题或关闭X04。

reader70429共有五条成功invocation（四代际请求+正常物化），各body与HTTP相等，取消态不占provider日志。reader/SSHcode0、目录删除，ps现场核对父70109/70391与reader70429均不存活。最终13份Markdown/28本地链接、9个shell块/9个Node程序语法、行尾空白/fence/状态检查及B路径git diff --check通过；原五个B P1/open、M partial、X08 blocked、goal active不变。仍只写B，不将本次局部补证当审核完成。

## X04 默认 sidecar Loop 的 prepared 绑定失败（2026-10-18）

新增[独立sidecar物化命令](reproduce-sidecar-materialize.md)。host使用原生provider registry/Router/adapter、DefaultContextRuntime、JSONL writer和同sink追踪；独立child使用原createSidecarExecution/default factory。显式streaming/resume/ack/cancel/receipts能力不是CLI默认能力。prepare包装只改routed maxContextTokens为65536（配置131072）及toolChoice；stream包装原对象上去掉空tools，保留native accounting WeakMap身份。未替换provider stream或写生产源码。

公开host port三项对照：原prepared调用prepare、materialize_prepared_request两次module操作并成功；浅复制与structuredClone均只有prepare，物化在发送前报`Prepared invocation is not bound to a host model request.`。hostModelInvokerPort:78-81以原对象WeakMap保存context，119-122要求context与preparation ID俱在；可枚举symbol可经spread保留，但context不可。AgentLoopRequestPreparation:54-57已复制prepared；LoopPluginRuntime:362-366与policyPlugin:79-87又structuredClone，故默认policy不能用原绑定。compactionPolicy:84-103路由窗口变化时请求物化，146-150吞非fatal异常继续模型。登记B-X04-001/P2 open，区别于C既有原对象物化未传signal的P2。

严格命令及探针修正历史保留：

| 父进程 | 原结果与归因 |
| --- | --- |
| 71897（child71978/reader71997） | 严格失败materializations0；HTTP200但host accounting结算错误。探针stream包装复制prepared破坏native accounting身份，是探针错误，不登记生产问题。 |
| 73178（child73200/reader73320） | 改为原对象后host success/HTTP200，仍materializations0导致严格失败；trace provider接线未齐，不据此宣称日志缺失为生产问题。 |
| 74075（child74138/reader74143） | routed窗口65536及auto-compact requestRouted unit在场，仍物化0/严格失败。 |
| 74619（child74640/reader74676） | 捕获child stderr的post-routing绑定错误，严格失败保留。 |
| 75093（child75120/reader75146） | 原对象/spread/clone对照通过；观察命令仍因独立provider日志0失败，缺router adapter的workspace/sink后备接线。 |
| 75354（child75395/reader75396） | 接线修正后B_MATERIALIZE_BINDING_OBSERVE=1 baseline观察通过；严格物化断言仍不能通过。 |

75354默认路径没有额外public-port物化：prepare/routed窗口65536，materializations0、wire materialize0、reconnect0、execute1。child明确记录post-routing绑定失败；唯一真实HTTP200/host success回复B_SIDECAR_MATERIALIZE_OK。JSONL25/diagnostics=[]，pre-route compaction_started8/completed9 status skipped，operation terminal22 completed、turn_result24 success，独立reader recover terminal/completed。trace86、双producer、complete/reconstructable=true/reasons=[]；原生独立invocation1/outcome success，requestBody消息与实际HTTP相同。requestLogId a1d53b1e-3800-494c-9f9b-5b974dee51ba，原requestId request-7f759203-5760-443b-aa91-2aa4d34b8f5f。证明成功模型/完整trace不能证明预算物化执行，不证明实际超限或replacement丢失。上述命令finally均child/reader/SSH code0、临时目录删除。

## X04 额外原对象 public-port TCP 物化四态（2026-10-18）

同一命令B_MATERIALIZE_DIRECT=1：独立child在默认loop.run前增加公开host port prepare→原对象materialize，再交回默认Loop。使用同execute identity/signal及原生host dispatcher/Router；这是显式增加的独立操作，不修复默认Loop预算路径。非取消态之后仍出现上节绑定错误；取消态在额外操作中止，默认Loop未开始。host materializer等待150ms期间发起原session.abort，原Router materializer随后继续返回，不把child调用被取消等同host工作及时停止。

首版父75731已跑四态exit0，但reader递归读取同trace root所有session的invocation，取消态输出混入前两态日志；该输出不能用作每个取消态的provider日志证据。仅修正Markdown reader按workspaceId/sessionId/turnId筛选，并去掉控制台requestBody/system prompt重复输出；保留实际HTTP与独立provider requestBody精确比较。追加单物化/单execute、重连数、ledger/host结果、每scope日志数与child返回/取消断言后，重新运行全部四态。

父76623四态exit0，各结果如下；每态仅一个execute、一个materializer，独立JSONL diagnostics=[]：

| mode；child/reader | 传输/真实provider | 领域持久与独立查询 |
| --- | --- | --- |
| baseline；76652/76694 | reconnect0；materialize call hasSignal=false，返回ok/direct_materialized；HTTP1/200，单host success | JSONL25，operation terminal22 completed、turn_result24 success；reader terminal/completed。双producer trace87 complete/reconstructable=true；独立invocation1/success，requestLogId0a46c82f-ac9f-49aa-91f7-d82f98889b04，实际HTTP消息精确一致。 |
| disconnect；76695/76701 | 丢成功物化response后reconnect1；pending_module_call_replayed/cached_module_response_replayed，各操作仍一次；HTTP1/200，单host success | JSONL25/terminal22 completed/result24 success；reader terminal/completed。双producer trace88 complete/reconstructable=true；独立invocation1/success，requestLogId d76c2895-05aa-4a28-9f51-d9505e4ba755，实际HTTP消息精确一致。 |
| cancel；76702/76705 | abort后收到cancel ack；child原execution signal=true，direct_materialize_error为Sidecar module call aborted；无materialize_returned；HTTP0/provider日志0 | JSONL8/terminal6 cancelled、result7 aborted/aborted_streaming；reader terminal/cancelled。trace27双producer/complete但reconstructable=false，reasons canonical_snapshot_missing/provider_log_reference_missing；无canonical、无compaction记录。 |
| cancel_disconnect；76706/76707 | host迟到成功response被丢，reconnect1；有cancel send、未观察ack，child同样原signal=true/调用aborted；HTTP0/provider日志0 | JSONL8/terminal6 cancelled、result7 aborted；reader terminal/cancelled。trace27及不可重建原因同cancel；不能以缺ack推断取消未执行。 |

四态原operation requestId依序为request-51b2377d-bf66-46dd-87eb-c576888b9cea、request-64ee19b6-4793-47c6-81f3-24952767ec98、request-3fbefbd9-5437-4968-9e36-3ddcdbdf239f、request-3bb560ae-106b-422c-a395-0f5a23a48892；ledger重建沿用原started/accepted/terminal身份。每态module call本身无signal，TCP server可借原execution fallback signal拒绝等待；不推翻同进程dispatcher观察到迟到物化返回的C缺口，也不证明host materializer已取消。

父75731四态child75756/75759/75851/75854、reader75757/75850/75853/75855及父76623八个child/reader均finally code0，SSH0、临时目录删除。额外四态通过仅补X04传输/终态边；默认Loop物化仍失败B-X04-001/P2 open，原五个P1仍open、M read/partial、X08 read/blocked、UNI partial/blocked、goal active，未作共同验收或目标完成。

## 本次物化增量核对（2026-10-18）

B目录现14份Markdown、31个本地链接目标存在，10个shell块经zsh -n、10个内嵌Node程序经node --check；行尾空白/fence与台账六行（五P1/一P2，均open）、模块read/partial及X08 read/blocked检查通过。B路径git diff --check通过；另行文档检查覆盖未跟踪内容。ps核对本次36个父/child/reader PID均无存活，最后四态exec已确认exit0。只编辑B文档，原dirty工作保留，无生产/测试/公共协议改动，无commit/push/deploy或memory更新。尚缺默认Loop物化绑定修复后的四态、原unknown完整结算、X03 pending、X08配对、X09交付、manifest/drain/generation、Linux/nsjail及跨owner共同验收；不以本条记录结束原目标。

## M07 真实磁盘插件的默认装配、替换与快照恢复（2026-10-18）

新增[可复跑命令](reproduce-plugin-loader.md)，独立child运行原createSidecarExecution→loadLoopPlugins→AgentLoop/LoopPluginRuntime。插件实际写于临时.pilotdeck/plugins，入口顶层import、create/hook/finish/snapshot/dispose各写探针marker；这是fixture观察记录，不是RuntimeObservation领域事实源。插件beforeRequest主动stop(success)，因此success只证明插件策略和清理，不证明模型任务；没有TCP/stdio、真实provider/工具、JSONL领域writer或同sink双实体query。child PILOT_HOME为临时home，不碰用户配置。

首轮父78648 exit1，child78649/78659/78660先分别观察未选择/缺失/版本不匹配；child78663因探针模板换行转义错误生成非法ESM，实际Parse error而非预期Invalid export，故断言失败。四child均code0，finally目录删除；不将该Parse error记为产品loader问题。修正source生成转义后才执行后续场景，并增加显式磁盘state文件保留断言。

父78903 exit0，八个独立child结果：

| child/场景 | 实际结果与装配边界 |
| --- | --- |
| 78904 未选择 | 磁盘有插件但import/create marker0；基础Loop继续到model stream，探针故意throw B_UNEXPECTED_MODULE_CALL形成单error。module call1，不得声称该态model调用0或模型成功。 |
| 78913 缺失 | factory抛AgentLoop plugin is not installed；import0/create0/module call0，无Loop terminal。 |
| 78914 host版本不匹配 | descriptor期望0/本地1，factory抛names/versions不匹配；import0/create0/module call0。证明拒绝发生在入口执行前。 |
| 78932 非法export | manifest apiVersion2、ESM export apiVersion1；入口import一次后报Invalid AgentLoop plugin export，create0/module call0，无Loop terminal。不能把export检查说成阻止全部顶层代码。 |
| 78946 旧state不兼容 | fixture版本1接收到state.version2/count41，自行在create抛错；单Loop error、无hook/finish/dispose实例、module call0。snapshotPluginState返回空，不能当作保留了内存原状态；本态未接生产持久writer。 |
| 78957 同路径替换 | 第一factory用old，success、state1/count1、finish/dispose各一次。改同路径ESM为new/state2、manifest为2；describe与expected均2，第二factory仍命中旧ESM缓存，old create/hook再运行，success、state1/count2。全程import仅一次，module call0，两个实例各自清理。 |
| 78958 fresh child+旧快照 | 读取前一child原state1/count1的临时JSON文件，新ESM import/create为new，显式拒绝state1；单error/module call0，查询state空。父进程确认原快照文件仍逐字段等于旧state，无自动迁移。 |
| 78960 fresh child无旧state | 新代码new真正执行，success、state2/count1，import/create/hook/finish/snapshot/dispose各一次、module call0。 |

同路径import缓存和descriptor2并存不作为新增缺陷：权威合同已要求代码替换重启相应sidecar，当前没有生效回执证明新实现使用。既有活动/已装配引用与磁盘配置、descriptor、实际执行实现必须分开。该路径没有声明required/optional/safety capability或检查自动迁移，不构成统一manifest通过。

父79160仅增量运行bound_delete/compatible_restart，exit0，三child结果：

| child/场景 | 实际结果与恢复边界 |
| --- | --- |
| 79161 已装配后删除 | factory先完成load/构造Loop，尚未开始plugin.create；随后探针删除目录，再run已装配对象仍import/create/hook一次、success、state1/count1、finish/dispose各一次。下一次factory在新绑定时not installed，无额外create/module call。删除文件不等于撤销装配或取消当前运行；并未验证管理API主动卸载。 |
| 79164→79192 兼容state跨进程 | 首child正常退出，state1/count1由父显式写临时JSON；第二child独立读取并传给原factory，create收到同state，hook后count2、success、finish/dispose各一次，module call均0。原快照文件保持count1，无暗中回写。 |

两批共11个child均code0，finally目录删除、无SSH。恢复使用真实文件和新进程，但存储/传入由探针完成：production client的pluginState是进程内字段（agentLoopSidecarClient:257/368/420），server末尾附回snapshot（:741），没有据此证明生产session持久恢复或跨重启迁移。重新读取只限这些字段/接线，不据搜索概括整个存储系统不存在。原B-M07-001是同runtime重入残留，本轮每次新建Loop/runtime，未修复或关闭它。

本轮仅补四场景中启动/替换及UNI-04/07、X02装配调用边局部证据；未新增B问题，五P1/一P2仍open，M read/partial、X08 blocked、UNI partial/blocked、goal active。required/optional/safety完整矩阵、生产状态迁移、生效回执、业务drain与跨owner共同验收仍未完成。

## B-M16-001 完整 Loop、原始 observer 与独立结果重放（2026-10-18）

新增[四态命令](reproduce-extra-tool-results.md)：真实AgentLoop/ToolExecution/M16配对/M04 JsonlTranscriptWriter+commitTranscript/M05 ContextStore；模型fixture首轮固定一个call-1，第二轮固定文本。注入ToolPort对临时文件append一次，返回baseline单结果或两条orphan/同ID不同内容。原生toolResultObserver记录原始数组，插件beforeToolCommit只读记录配对后的数组；独立child重开JSONL、标准replay再构造ContextStore。未使用真实provider、默认scheduler/内置工具、TCP或高层session恢复，不扩大为X08共同验收。

首轮父81167/reader81171 exit1：baseline已走到磁盘内容断言，但探针最终答复B_EXTRA_RESULTS_DONE本身包含被排除词EXTRA_RESULT，导致全messages字符串检查误判。不是额外结果落盘证据。仅将答复改为B_PAIRING_DONE后重跑四态，reader code0、finally目录删除，失败保留。

父81888 exit0：

| mode/reader | 原始→hook→实际下一请求/磁盘 | 保存结果receipt |
| --- | --- | --- |
| baseline /81894 | raw1，hook1，call-1 PRIMARY_RESULT | 39ec73fa-bf06-489a-92f7-bddfad085e7c；operation277c34d6-5609-4db0-a713-1e64f30f685c |
| orphan /81903 | raw2（call-1 PRIMARY_RESULT、orphan-1 EXTRA_RESULT），hook仅call-1；下一请求与磁盘均仅PRIMARY_RESULT | 00737d77-437c-4a35-9b4b-7725843dacae；operationb4f0d6ac-e45a-4e3a-99e7-3540c7796532 |
| duplicate_first /81904 | raw2（call-1 EXTRA_RESULT在前、PRIMARY_RESULT在后），hook/请求/磁盘只保留EXTRA_RESULT | 6baf02e8-0178-4286-b573-c1177335bab8；operationd92266ce-59da-4c9b-95bb-2af0becbeeac |
| duplicate_last /81905 | 同ID PRIMARY_RESULT在前，EXTRA_RESULT在后，hook/请求/磁盘只保留PRIMARY_RESULT | 02d292d2-e04b-4199-94f8-a59ff223877c；operationdb7c0266-878d-468d-95e4-efd61f9dc7e4 |

每态tool execute1/实际文件一行、model fixture2、唯一turn success、finish/dispose各1。保存三条独立receipt：assistant tool_call、被配对选中的tool_result、最终assistant；JSONL5（加turn_started/turn_result），reader diagnostics/replayDiagnostics均[]、Context admission成功、模型可见tool_result仅1。RuntimeObservation中diagnostic或名称含unknown的记录均[]；不是日志query全链完整性证明，也不说observer丢了原始结果。原始ToolExecution observer确实看到额外事实，但后续plugin hook已无从诊断它，领域磁盘只保留首项，重启replay无法补回被丢项。

源码定位同原B-M16-001：ensureToolResultPairing为每call只shift一次，不处理未消费队列；commitToolBatch在beforeToolCommit之前调用配对，因此“插件可查看所有结果”不能作为关闭条件。重复结果的数组顺序改变保存内容，不是工具重复执行。原P1/open保持；不新增重复ID或修改关闭条件为只测单结果。四reader均code0，finally临时目录删除，生产代码、测试和协议未修改。

## 磁盘插件与 M16 增量核对（2026-10-18）

16份Markdown、38个本地链接目标、12个shell块zsh -n与12个内嵌Node程序node --check通过，行尾空白/fence、六问题行（五P1/一P2 open）、M read/partial和X08 read/blocked检查通过。ps核对本轮25个父/child/reader PID均无存活；三个探针批次（两组loader、一组M16）已确认exit0，前置两次探针错误分别保留，未更改历史测试总数。B路径git diff --check通过，独立文件检查覆盖未跟踪B文档。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，原dirty清单保持。仅B目录手工写入，无commit/push/deploy或memory写入。manifest/生产持久恢复、B-M16-001/B-M07-001、原unknown、X03/X08/X09、四场景/UNI/X共同验收仍未通过，goal active。

## X08 额外结果经真实 provider/TCP 与 durable owner 的分歧（2026-10-18）

[既有独立sidecar命令](reproduce-process-resume.md)新增B_EXTRA_CAPABILITY_RESULT=1，仅用于baseline/disconnect及注入ToolPort。真实Qwen生成单audit_append调用，工具实际追加一行后返回合法success加orphan success；没有替换provider/默认factory或生产源码。显式resume/ack/receipts不等于CLI默认能力。此路径与上节直接Loop不同：原session durableToolPort先记录domain结果，若第二条无open call则抛错，尚未返回dispatcher，不能宣称本次命中了dispatcher:185的batch数量检查或M16静默丢弃分支。

源码逐段核对AgentSessionRuntimeBundle:199-207装配durableToolPort；durableToolPort:12-21依次record calls→delegate→record results；AgentSessionEventRecorder:276-305逐条await写入；SessionDomainValidation:290-297拒绝orphan。dispatcher:184尚在等待delegate时收到该异常，client:1101-1112将异常转module response；hostToolPort:212-214/372-390将整个失败batch映射为每个原call的error，随后M16保存该error。合法domain success已durable，但模型可见error中原因是另一个orphan，不代表合法执行失败或unknown。

首版父83615 exit0，baseline sidecar83645/reader83763，disconnect83764/reader83772：追加/execute各1、provider2，断线重连1；JSONL均87、diagnostics=[]、单host success，trace均146/双producer/complete/reconstructable=true。domain success在sequence70，模型补偿error在71，baseline receipt28f08d3b-53db-4bb3-9673-19f5f671b7f9，disconnect receipt b821359e-e55d-4c71-8e6a-ed7a17797e88。该版仅基础观察断言；四child/SSH0、目录删除。

随后父84003补HTTP及完整响应比较、独立trace query，exit1：baseline84011/reader84020正常；disconnect84022/reader84025/query84026观察到cached_module_response_replayed，但探针send计数仅首条，错误断言期望2。原因是reconnect返回原新connection，后续send已绕过原包装，不是响应没有重放。finally五child/SSH0、目录删除；只修正extra模式重连返回对象的send观察，不改原传输。当前保存完整response并比较首发/重放逐字段相同；非extra分支保持原接线。

父84192两态exit0，新增强断言核对实际HTTP/完整response：

| 路径/进程 | 同一工具事实与模型投影 | 传输与独立查询 |
| --- | --- | --- |
| baseline；child84255/reader84264 | call chatcmpl-tool-911e731319ffda9c，domain success64、模型error65，receipt2a37eb7b-c772-418f-a920-809d822e71db；JSONL81 | execute/factory/tool各1、provider/model各2，HTTP均200；单success/operation completed，reader terminal/completed；trace146双producer complete/reconstructable。 |
| disconnect；child84265/reader84286/query84292 | call chatcmpl-tool-bea4db80bdc66d7d，domain success69、模型error70，receipt a5d67da6-ffe7-430d-8c75-a4d51d8e9250；JSONL86 | 原request-79a87812-4eea-4712-9e6e-ad3f1a0ec8c7/stream-lcodxwaz8bs不变，重连1、execute/factory/tool各1、provider2；缓存error响应逐字段相等。独立query146/2providerLogs、complete/reconstructable；每modelCall query也返回2条provider log，不宣称每call日志唯一。 |

两态JSONL及conversation replay diagnostics=[]，Context admission和completed pairing接受；domain只有原call的一条success，orphan未落盘。模型投影唯一tool_result为isError=true、moduleCode tool_result_without_call、content为Tool result b-extra-orphan has no open call in step 1。第二次实际HTTP tool role只含同call错误文本，HTTP200；最终模型回复B_APPEND_ONCE_OK并完成，但不能以回复文本判断工具结果语义一致。断线两次完整response同messageId/inReplyTo/requestId/code；仅重放错误，未重新delegate/追加。五child/SSH0、目录删除。

## X08 部分写入后的独立恢复与 sidecar 重启（2026-10-18）

同命令B_EXTRA_CONVERSATION_RETRY=1显式读取完整原JSONL、replay/initialState/restoredEntries并向原文件续写新turn；恢复child使用真实provider/toolChoice none，工具端口若被调用立即失败。不是高层resumeAgentSession、不是旧operation续流。恢复前后逐字段比较所有原domain tool_result、tool_result_message和旧operation记录，确认保留原receipt、不改成功事实或error投影。

父84479/sidecar84494/reader84500/query84502/recovery84503 exit0：原call chatcmpl-tool-be8d324a2bf3e0fd domain success69/error70，receipt1369f283-3233-491c-99ed-c60e90164203；原request-97487452-1593-4dc7-8d0e-55bcf50443e3 completed。新child execute1/tool0/HTTP1 status200，新实际请求仍有该call的orphan错误内容，单success；原JSONL86→106/diagnostics=[]，文件仍只一行。原sidecar未重启，本态不能标跨sidecar重启。四child/SSH0、目录删除。

父84802再加B_EXTRA_RESTART_SIDECAR=1，原turn已completed后才SIGKILL空闲sidecar84877；新instance b-extra-recovery-new/PID84887在同端口启动。旧reader84885/query84886先确认JSONL85、domain success68、模型error69、receipt ba9e8b63-dc9c-4ba1-bfcc-46b447bd6daf，原request-8a55ceaf-2ee9-46fc-8698-f98477fd4fab/stream-udh9vdaiwd保持completed。原call chatcmpl-tool-b6578ca8416ee932；首发及重放错误response messageId host-module-c6ec344e-beca-49b8-8d4f-68efd1302e36、inReplyTo module-call-l6sxcspzgh、requestId tool-batch-unca1g2gsll逐字段一致。trace146双producer/2provider日志、complete/reconstructable同前；只覆盖原turn的trace，不外推恢复turnsink。

独立recovery84960在新instance发一个新execute，new factory count1、工具0、真实HTTP1/200；请求仍包含旧call的同一error，单success。原JSONL85→105/diagnostics=[]，原domain success、error projection、receipt及旧operation逐字段不变，文件仍一行。父命令exit0；旧sidecar按探针SIGKILL，其余reader/query/new sidecar/recovery code0、SSH0，目录删除。旧host父进程存活管理探针，不能称整套host进程崩溃恢复；也不覆盖旧在途unknown、工具取消或Linux/nsjail。

本次是[A-RECORDER-001](../A/issues.md)逐条结果保存/部分写入合同缺口的X08补证：触发条件为注入端口返回额外orphan，并非两条合法工具结果的真实磁盘故障。没有自动重试原batch，也未证明默认scheduler会产生此数组；不修改A状态或另建重复B ID。与B-M16-001直接Loop静默丢弃的路径区别记录，不能以sidecar拒绝orphan关闭原P1；反之不能把M16直接路径的无错误外推所有装配。M/UNI保持partial/blocked、X08 blocked、六个B问题open、goal active。

## B-M07-001 同实例重试与跨 signal 迟到清理（2026-10-18）

扩充[启动命令](reproduce-plugin-startup.md)第二shell块，直接运行当前公开LoopPluginRuntime，父86908/exit0，三态断言通过。插件仅记录调用顺序，无真实provider、writer、wire、外部worker或句柄；不替换runtime方法、不读取private字段。反例验证通过不能算生命周期验收。

| 场景 | admission / 绑定事实 | 清理与对照 |
| --- | --- | --- |
| second.create失败后原runtime重试 | 初次first.create.0后second抛B_REENTRY_CREATE_FAILED，third未创建；未finish/dispose即重试，先创建first/second/third.1，再报Duplicate lifecycle unit identity，describeUnits为空。 | 两次失败未自动释放first.0或新实例；显式finish/dispose后first.0及三条generation1绑定各清理一次。fresh runtime可初始化三个unit并完成finish/dispose。这里验证公开initialize自身，不推翻AgentLoop finally已有回滚证据。 |
| 无hook插件dispose后重入 | 初次create.0/finish.0/dispose.0；再次initialize无异常，顺序为create.1→dispose.1。此时没有stage排序，不能靠重复identity错误阻止重入。 | dispose.1发生在后续observe前；observe仍调用observe.0和observe.1，finish再次调用被旧finished短路，新finish为0，snapshot返回generation1。fresh runtime对照finish/dispose各1。不是证明已释放实例仍可安全使用。 |
| 旧create取消后重入新signal，再释放旧gate | 初次initialize因原signal取消拒绝；未先dispose，generation1 initialize无hook而成功。旧create之后才返回，原entry.plugin未赋值，runtime当前signal却已不aborted。 | 旧dispose始终0；随后runtime.finish/dispose仅新实例各1，旧finish/dispose仍0。探针记录beforeManualCleanup后直接调用旧实例dispose一次收尾；不将该调用计为runtime清理。没有断言外部资源泄漏数量或默认AgentLoop必现。 |

源码LoopPluginRuntime:49-70每次覆盖this.signal并追加entries；:65-66迟到回调读的是当前signal/disposed而非create时的signal。:73-82只有stage存在才进入重复identity排序；:330-357 observe/snapshot遍历残留entries，finish/dispose受旧flag短路。createLoopComposition:66-76每次runtime()返回new实例，AgentLoop:171-196在finally finish/snapshot/dispose；上表是公开同实例的admission/清理缺口，不把它外推为默认每turn重用。retries/deadline残留本轮只核对源码，未增加其行为覆盖声明。

ps核对86908无存活；命令无临时文件、SSH或后台资源。沿用B-M07-001/P1 open，不新增ID。四场景卸载/替换、UNI-04/07、X02当前表同步为已复现但未通过，manifest、生产持久恢复和跨owner业务drain仍未验收；M read/partial、X08 blocked、六项open、goal active保持。

## 本次增量核对（2026-10-18）

16份Markdown、46个本地链接目标、13个shell块zsh -n与13个内嵌Node程序node --check通过；行尾空白/fence、五P1加一P2均open、模块read/partial与X08 read/blocked检查通过。首版检查已完成链接和语法，但状态筛选误含后续没有状态列的补充覆盖表而exit1；仅限定带read状态列的模块行后exit0，不改文档状态或放宽原门禁。

B路径git diff --check通过；本目录未跟踪，独立文件检查覆盖其实际内容。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，既有dirty清单保留。仅B文档手工写入，无生产/测试/协议改动，无commit/push/deploy或memory写入；本记录不构成验收或原目标完成，goal active。仍待原unknown结算、X03 pending、X08配对、X09交付、manifest/生产持久恢复、业务drain/generation、Linux/nsjail及跨owner共同验收。

## 真实 sidecar 替换后原生 storage 与高层 resume（2026-10-18）

[独立sidecar命令](reproduce-process-resume.md)增加B_PROJECT_STORAGE=1/B_HIGH_LEVEL_RETRY=1，mode=replace。初始session直接使用createAgentProjectSessionStorage及其transcript/projections/persistence，文件位于临时pilotHome；真实Qwen生成调用、注入ToolPort追加一行，合法domain result保存后capability响应交付前SIGKILL原child，新instance同端口。三个新child各调用原resumeAgentSession读取完整storage，不使用手工initialState/restoredEntries或删减log；reconciler只计数并返回undefined，不伪造结算。原host父进程仍管理探针，不能称host SIGKILL或跨host恢复。

初版父89338/exit0：旧sidecar89404 SIGKILL、新89539、reader89548、恢复89570/89571。原JSONL75，原turnretry→76/duplicate_turn_start，首新turn→86/failed，HTTP0；首轮未跑再次new。第二版父89898/exit0，旧89906/new89916/reader89918、恢复89919/89920/89921：JSONL73→74→84→105，最后真实HTTP200/success但tool内容[result truncated]。两版均为观察/局部断言，finally其余child/SSH0、临时目录删除，保留结果，不替代后述严格版。

严格版父90609（外层90594）/exit0：旧sidecar90627按注入SIGKILL，新90737、reader90738；原execute/factory/tool/model/provider各1、reconnect1。原call chatcmpl-tool-953ce9f82c026bf9，domain success sequence69/entry4dda90b5-2c35-4b31-8b30-4158f72708db，step_completed70；原JSONL74、无tool_result_message，completed pairing拒绝pending call。request-16f634a5-be8d-42b4-89df-964f4b0a09b5、stream-vzz2sd4rwca、lastAppliedSequence61、binding b-replace-original/v178ln0r1g-i4pq0ra4llh全程保持，operation outcome=result_unknown/code SIDECAR_INSTANCE_RESTARTED，host另有单error/agent_invalid_state。

| 独立恢复child | 原生admission与实际请求 | 持久化结果 |
| --- | --- | --- |
| 90739 / old | resume成功/diagnostics=[]；submit同turn抛duplicate_turn_start；execute/prepare/tools/reconciler/HTTP均0、无terminal | 74→75，仅session_metadata；原operation/domain事实逐字段不变。不是ledger恢复失败，尚未到该分支。 |
| 90742 / new | execute1/prepare1，canonical为原user、assistant call、新user；requestRouted报Context contains unpaired tool calls，HTTP0/tools0/reconciler0、单error | 75→85，新operation failed；finalizer保存同call的isError结果，内容Model error interrupted tool execution。receipt72c5c6a6-d926-43fc-9a96-2a93ae421a01，commitOperation34315e98-2616-4944-ba0f-7131155bab92，entry b68ba23b-84ad-42b9-9baf-39d6ecbb31b8。原domain仍success、旧operation仍unknown。 |
| 90743 / new_again | execute1/prepare1/tools0/reconciler0；canonical index1为旧call、index2为前一新user、index3为同call补偿错误全文、index4为本轮user。真实HTTP1/200，roles user/assistant/tool/user/user，唯一tool内容[result truncated]，单success | 85→106，新operation completed；旧success事实、错误补偿及receipt、旧operation逐字段不变，仍unknown。第三独立child再建verification storage查询commitOperation得到原唯一entry/receipt。 |

每个child结束后另建verification storage restore/queryCommitEntries，第二、第三child均查到上述原补偿收据；raw domain tool_result无runtimeCommit，本次不声称其有消息receipt。所有reader diagnostics=[]；原文件始终B_APPEND_ONCE单行，整个重试过程工具0。命令绿色断言的是以上失败/差异及无重复执行，不证明最多一次业务执行的全域保证、旧operation已核定或生产恢复通过。

源码因果：高层resume恢复SessionRuntime domain log后，TurnRunner:296先startTurn，SessionDomainValidation:115-118拒绝既有turn，因此reconciler0不能解释为查不到原unknown。首新turn的M16 TurnFinalizer:69-78/commitInterruptedToolResults:118-125仅按模型messages补pending，不查询raw成功事实；补偿保存在新turn。再次prepare捕获仍有错误全文，OpenAI request:389-445只配assistant后连续tool，遇index2新user便注入占位，后续tool被丢；HTTP观察与此一致，不能称provider看见成功事实或错误全文。原operation reconciliation依旧缺完整turn权威结论。

此证据引用[D既有X12 full Session resume/admission与reconciliation authority](../D/issues.md)，不改D状态、不新增重复B ID；与B-M16-001 extra数组、B-X08-001取消路径区别记录。四场景替换、UNI-03/05/06/08、X08/X04均未升级。manifest/生产持久恢复、完整业务drain、generation、Linux/nsjail及跨owner共同验收仍未通过，原六项open、goal active保持。三批全部exec已exit0，旧child预期SIGKILL，其余child/SSH0、finally临时目录删除；ps核对23个父/child/reader均无存活。

### 默认 scheduler 替换复跑（2026-10-18）

同一命令再次以 `B_PROCESS_MODES=replace B_PROJECT_STORAGE=1 B_HIGH_LEVEL_RETRY=1 B_NATIVE_SCHEDULER=1` 运行，`B_PROCESS_ASSERTIONS pass`、exit 0。父 62947、原 sidecar 62964、replacement 62972、reader 62973、recovery 62974/62977/62978；原 sidecar 为预期 SIGKILL，其余 child/SSH exit 0，finally 清理完成。该批次仍是真实 Qwen/TCP/原生 project storage，工具使用默认 `ToolRuntime`/`PermissionRuntime`/`ConcurrentToolScheduler`，不是注入 ToolPort、内置 write_file、nsjail 或跨 host。

原 operation 的 permission check、execute、tool 和 provider/model stream 各 1；唯一工具 call `chatcmpl-tool-9196079c8eea553e` 的 `tool_result` 在 sequence 66，临时文件只追加一行。replacement 后 transport 记录 `reconnect_started`、`sidecar_instance_restarted`、`reconnect_failed`、`result_unknown_fail_closed`；旧 operation terminal 为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`，host 为 `agent_invalid_state`，runtime trace 因原 producer 未结束为 `incomplete/reconstructable=false`。reader replay 的 `Context admission=accepted`，但 `completedPairing=Context contains unpaired tool calls`，不能把 raw diagnostics=[] 当领域配对成功。

恢复 62974 `old` 对原 turn 抛 `duplicate_turn_start`，execute/prepare/tools/HTTP 均 0，仅追加 metadata。恢复 62977 `new` execute/prepare 各 1，HTTP 0，在 `requestRouted` 因 unpaired tool call 失败，并保存同 call 的一条 `tool_result_message` 错误补偿；该新 operation failed，原 success tool fact 与旧 unknown 不变。恢复 62978 `new_again` 再执行新 operation，execute/prepare/HTTP 各 1、tools 0、HTTP 200/success；请求包含原 call、前一新 turn 的 user 与错误补偿，未重新执行工具。三次 child 都独立查询到原补偿 receipt，旧 operation 仍 `result_unknown`，文件仍一行。

该当前批次把默认 scheduler 的真实 permission/effect、sidecar replacement unknown、原 turn admission、错误补偿和后续 provider continuation 放在同一条跨进程链上；它证明的是局部反例与不重复执行边界，不证明旧 unknown reconciliation、工具结果配对、原 operation settlement、完整资源 drain、Linux/nsjail、跨 owner 并发或共同验收。因此 B-X08-001、B-M16-001 及其余问题继续 open，X08 继续 blocked，模块/UNI 状态不升级。

### 默认 scheduler 的同链对照

父91938（外层91923）加B_NATIVE_SCHEDULER=1，仍用原生project storage/真实Qwen/独立默认factory。原sidecar91963在domain成功保存后SIGKILL，新92117、reader92158；原execute/factory/provider/model/tool各1、reconnect1。原生PermissionRuntime按自定义工具checkPermissions返回allow，permission_started70/permission_completed71，执行一次；无bypass、无cancel/orphan，非内置工具/nsjail。call chatcmpl-tool-9d178dc3d18b35f9的domain success sequence72/entry54cf3ff1-6c7e-4254-b8ab-701f9684893d、step_completed73；原JSONL77、未有模型结果消息。原request-95747ec4-1c74-47a8-84c6-7bf8d099712d/stream-hteqn7xna5n/lastAppliedSequence62保持，旧operation unknown、host error。

恢复92159同turn仍duplicate_turn_start/execute0/reconciler0/HTTP0，77→78。恢复92163新turnexecute1/prepare1/HTTP0/tools0/reconciler0、同配对错误，78→88；保存同call错误补偿entry9d83b670-f13c-4066-b210-ebbf2605c6c2，receipt da77cf1d-bee0-407c-a97e-e9e870239f86、commitOperation8c2277f0-64b7-439b-b245-743a8747f722。恢复92167再次新turnexecute1/prepare1/tools0/reconciler0/HTTP1 200、success，88→109；canonical同样call/index1、user/index2、错误结果/index3、user/index4，HTTP唯一tool为[result truncated]。第三childverification storage仍查询原唯一receipt entry，原success/补偿/旧operation全不变、diagnostics=[]、文件单行。exit0，旧sidecar预期SIGKILL，其余child/SSH0、目录删除。此对照将执行端覆盖推进到默认scheduler，未将恢复工具端口（禁止调用）或自定义工具冒充内置/nsjail；所有门禁状态保持。

### 本次恢复增量校验

16份Markdown、51个本地链接目标、13个shell块zsh -n及13个内嵌Node程序node --check通过；行尾空白/fence、五P1加一P2 open、M read/partial与X08 read/blocked检查通过，B路径git diff --check通过。既有dirty清单保留，branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1；本轮仅手工写B文档，无生产/测试/公共协议修改，无commit/push/deploy或memory写入。四批执行会话均exit0，ps核对最后八个父/child/reader均不存活，连同前三批共31个PID均无残留。manifest、生产持久恢复及原unknown结算等门禁未关闭，本记录不是原目标完成，goal active。

## listener close 后公开核对原 stream 与业务结算（2026-10-18）

[原命令](reproduce-process-resume.md)增加B_UNLOAD_REOPEN=1及B_UNLOAD_DEADLINE=1。真实Qwen生成调用，默认ToolRuntime/PermissionRuntime/ConcurrentToolScheduler执行临时自定义audit_append，allow/实际追加各1。capability成功结果已domain保存、response交付前SIGUSR2只调用原tcp.close；旧host reconnect失败、operation unknown且host单error，模型结果0。原session已dispose，随后探针SIGWINCH调用同tcp对象listen原端口；不重建sidecar、不重发execute、不手工回复pending module call。新查询连接公开hello/status/resume，再cancel或等原execute期限。控制signal仅为探针管理入口，生产CLI没有该接线。

基础cancel父94077（外层94062）/sidecar94123/reader94130→94134 exit0：listener_closed及listener_reopened均active1/settled0，同instance b-unload-original/new connection。公开status running，resume成功、重放原messageId module-call-lf4m9pa073s/requestId tool-batch-3wop0to754c。公开cancel ack true后active0/settled1、final sequence62/cancelled，status cancelled。host JSONL76完全不变、原request-0e9ded1c-f9ea-4f9e-a3fa-803302e9e398/stream-gmbbumem2iv仍unknown，domain success71、模型结果0。sidecar/reader/SSH0、目录删除；该版尚无终态后pending/observation断言。

基础deadline父94171（外层94156）/sidecar94182/reader94241→94332 exit0：原execute加15秒operationDeadline，未发送cancel；close/reopen均active1/settled0、status running、同pending message module-call-rxoxil3q1k再次可见。期限后active0/settled1，原stream-juq0mon2jfb final sequence56/outcome result_unknown/code DEADLINE_EXCEEDED，status resolving/cancelRequested false。host JSONL70及原request-0d7e0d99-4e4a-4f94-bdd8-7a20766bc0cc未知记录不变，domain success65/模型结果0。sidecar/reader/SSH0、目录删除。期限由探针在execute wire设置，未改默认配置或外推CLI自带期限。

严格cancel父94762（外层94747）/sidecar94789/reader94828→94829 exit0：原call chatcmpl-tool-852ebc416fd596cc、domain success65、JSONL70，request-5a355bcd-6847-4dce-bf34-62d581f1524f/stream-7nb7i43nad/lastApplied55。close/reopen仍active1/settled0，status running；pending message module-call-gg2lbaaza3n/request tool-batch-yy3pxvxtnla，未执行第二次。cancel后single settled active0/1，final sequence56/cancelled；再以新binding、cursor56 resume成功，在随后的status barrier前没有module_call，证明本次pending不再重放，不证明内部所有cache已释放。hello启runtimeObservation，收到3个envelope，其中2个ended envelope/2个producer.ended记录来自重放同producer，不能算两次结束或两个producer。host JSONL70/operations/facts逐字段不变、旧unknown、模型结果0；原trace此前65/incomplete、producer_end_missing，独立查询连接收到ended不回填原host sink，也不将原trace改记complete。

严格deadline父95087（外层95072）/sidecar95209/reader95267→95517 exit0：原execute携带30秒operationDeadline，call chatcmpl-tool-8fd3764350a1c78a、domain success70/entry1f6223f2-39be-4d0d-9eab-de1b6251e2f8、step_completed71，JSONL75。原request-1c60523f-4ae1-4c09-abfb-12b3bc365188/stream-853tj1qia88/lastApplied60；close/reopen均active1/settled0，公开status running，resume重放同pending module-call-lguubm76j3i/request tool-batch-0ikxqr0jletv。未发送cancel或回复pending；期限后single settled active0/1，final sequence61/result_unknown/DEADLINE_EXCEEDED，status resolving/cancelRequested false。以新binding/cursor61再次resume成功，后续status作为顺序屏障，module_call为0。3个observation envelope、2个ended envelope/2条producer.ended记录均来自同producer runtime-95209-90bd8601-0bbb-4f49-9813-11d2ead35800-92f3be94-f5f7-4c26-adf8-85391f4fad06及重放，不计为两次实际结束。独立reader确认原JSONL75、operations/facts不变、旧unknown、模型结果0、实际文件仍一行；查询连接的终态和ended未回填原host sink。

源码tcp.close:61-72只destroy sockets并close listener；server serve:204-207 detach与后续activeExecutions等待不被tcp.close await，detach:667-671不取消pending。callModule:486-516在断连后保留等待；resume:571-601显式重放pending。cancel:171-193或原deadline:249-255取消controller后pending删除、原Loop退出；server可给cancelled或deadline unknown，这是sidecar attempt终态，不代替host ledger核对。SidecarStreamReplayStore活跃stream没有到期时间，终态才设TTL；不能据本次Loop退出宣称所有本地state/业务资源drain。原domain成功副作用、模型pending和host unknown仍需跨owner处理，X08 blocked、六问题open、M/UNI partial/blocked、goal active不变。

本轮四个执行会话均exit0，strict两态及基础两态的sidecar/readers/SSH均code0、finally临时目录删除；ps核对20个外层/父/sidecar/reader PID均无存活。未增加工具执行、伪造host结算或修改生产协议。

本次文档核对：16份Markdown、53处本地链接、13个shell块zsh -n和13个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1加一P2 open均通过。B路径git diff --check通过，独立文件检查同时覆盖未跟踪B文档。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，既有dirty清单保留；仅B文档手工写入，无生产/测试/公共协议修改，无commit/push/deploy或memory写入。本记录保留原目标active，不替代四场景/UNI/X边共同验收。

## 宿主 SIGKILL 后的 incomplete 与消息过滤（2026-10-18）

新增[完整命令](reproduce-host-crash.md)。监督进程只管理临时SSH、sidecar及独立宿主，不构造session；宿主使用原生project storage、默认ToolRuntime/PermissionRuntime/ConcurrentToolScheduler、自定义audit_append显式allow及真实Qwen。成功domain result已写入后、capability response实际send前，宿主通过IPC报告已读完整文件，监督进程SIGKILL它，不能执行session.dispose、ordinary error终态或result_unknown补写。独立reader确认完整文件，公开hello/status查询原sidecar，然后SIGKILL原sidecar并启动新instance；三个独立child以原resumeAgentSession恢复完整storage，核对旧operation/结果逐字段不变、目标始终一行、恢复工具执行0。未手工构造initialState、删减原log、注入reconcile结论或给旧operation编造terminal。

观察版监督98932/host98975/sidecar98974，reader99033、新sidecar99035、恢复99036/99037/99038，exit0：JSONL66→67→87→107，原call chatcmpl-tool-83b28a347e6e3b39/domain success65，只有started/accepted、无旧operation terminal/turn_result；磁盘ledger incomplete、公开status running。高层恢复原turn被duplicate_turn_start拒绝；新turn与再次新turnHTTP200/success但没有原tool call/result。该版完整输出后增加以下严格断言，不替换历史结果。

严格版监督99382/host99397/原sidecar99396、reader99482、新sidecar99486、恢复99489/99495/99496，exit0：初始execute/tool/HTTP各1，实际文件B_HOST_ONCE单行。原request-b6280d54-726c-4644-b7c6-33d585b581b1、stream-6wmok0lue3d、binding b-host-original/xkc2vyeb4e-5irim1oihaj；call chatcmpl-tool-a481ad5527aa2861。成功domain sequence71/entryfbf5241c-534a-404d-a0fa-b5eb1ad5ae9d；host SIGKILL时JSONL72，独立reader仍72/raw diagnostics=[]、tool_result_message0、turn_result0、ledger incomplete。未写入unknown并不代表副作用未执行。原sidecar新connection公开status running/cancelRequested false；本次未resume/回复旧pending，不将status running当Loop资源树或业务排空检查。

| 独立恢复进程 | admission、请求与终态 | 原生保存与旧事实 |
| --- | --- | --- |
| 99489 / old | resume返回warning Skipping durable message for incomplete turn b-host-turn；submit原turn抛duplicate_turn_start，execute/prepare/tools/reconciler/HTTP均0、terminal0 | JSONL72→73，仅metadata；原operation仍incomplete、domain成功不变。 |
| 99495 / new | 同warning；execute1/prepare1/tools0/reconciler0，HTTP1/200、单success。canonical和HTTP只有旧user、新user，无旧assistant调用或tool结果 | 73→93，新operation completed；未生成补偿tool_result_message，原operation仍只有started/accepted，成功domain不变。新turn_result receipt6612909b-5e54-426d-aab3-4fd80a97a180，仅表示新turn保存。 |
| 99496 / new_again | 同warning；execute1/prepare1/tools0/reconciler0，HTTP1/200、单success。请求为旧user、新user、前轮B_HOST_RECOVERED assistant、新user，仍无旧工具调用/结果 | 93→113，新operation completed，原operation/facts逐字段不变、仍incomplete，tool_result_message仍0。新turn_result receipt022de440-809f-4926-bc40-002e4ffc5f05，不当旧执行收据。 |

源码resumeAgentSession:70-102恢复完整storage并通过replay构造session；AgentTranscriptProjections:100-104仅turn_result加入completedTurnIds，:150-160保留accepted_input，:162-179对无turn_result的assistant/tool/durable消息给warning并跳过，raw tool_result不在conversation entries集合。因此本次高层warning与文件parse diagnostics=[]并不矛盾。与此前sidecar单独SIGKILL不同：前者宿主活着并保存error turn_result，原pending assistant因此被恢复，首新turn触发配对错误补偿；本次宿主也被杀、没有turn_result，首新turn没有该调用，直接HTTP成功。两者均不能把新turn success当原业务已核定。ledger:41-49明确区分incomplete和有unknown terminal，不能将本轮改写为result_unknown。

恢复原turn仍在TurnRunner:296/SessionDomainValidation:115-118拒绝，未到client recovered incomplete分支，因此不能把reconciler0或execute0解释为高层已经完成核对。沿用[D既有X12 full Session resume/admission门禁](../D/issues.md)，不新增重复B ID，不修改D或原B-M16-001/B-M07-001等六问题状态。真实宿主/sidecar先后SIGKILL和新进程恢复已有局部证据；掉电、跨host、内置工具、nsjail、自动恢复路由、业务核对/迟到响应/共同验收仍缺，M partial、X08 blocked、UNI partial/blocked、goal active保持。

两批均exec exit0，host/原sidecar为预期SIGKILL，其余reader/新sidecar/恢复child及SSH均code0，finally临时目录删除；没有让宿主运行graceful cleanup或借监督进程写session终态。进程清理与文档校验另行核对。

增量核对：17份Markdown、58处本地链接、14个shell块zsh -n和14个内嵌Node程序node --check通过；行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1加一P2 open均通过。ps核对两批16个监督/host/sidecar/reader/recovery PID无存活，B路径git diff --check通过，独立文件检查覆盖未跟踪B目录。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；本轮只写B文档，未改生产/测试/公共协议、未commit/push/deploy或写memory。仍缺原operation结算、自动恢复及跨owner共同验收，原目标active，本记录不是验收完成。

## X09 宿主 SIGKILL 后原 Steer 收据可查、请求不可见（2026-10-18）

[宿主命令](reproduce-host-crash.md)增加B_HOST_STEER=1：原session首个真实provider流开始前session.steer接受b-host-steer，首轮模型结束后原生persist_steer保存durable_message；成功响应尚未send时监督进程SIGKILL宿主，原session无finally/close、无operation terminal或turn_result。不执行工具、不发cancel、不注入project故障或补造交付终态。独立reader读完整原文件、公开status查询旧sidecar，随后SIGKILL旧sidecar、新instance和三个独立resumeAgentSession进程。所有恢复均用完整project storage，不手工挑选消息或重投旧item。

观察版监督1389/sidecar1402/host1403、reader1460/new sidecar1461、恢复1472/1479/1540，exit0：JSONL17→18→38→58，receipt3b405ea7-4542-4eb0-9d98-b685b8f1d644/entryaec023df-cc6c-453e-b5af-d4a08a8763df。三次receipt查询均找到原唯一entry；新turn/再次新turnHTTP200/success，原item canonical/HTTP出现0、applied/unapplied0、durable1、inbox仅insert/claim。该版先报告观察，再增加同事实严格断言和领域inbox重放查询，不将原观察版当完整断言。

严格版监督2391/sidecar2406/host2407、reader2415/new sidecar2420、恢复2421/2458/2461，exec exit0。原execute/provider HTTP各1、工具0、目标effect文件不存在。原request-327faf94-99bc-4f17-9013-c9ee3299ad06、stream-wqtqrcnvjq、binding b-host-original/pt6y30r3949-w1imvsyozv，pending module-call-5cpdxzv5c4g/request turn-persist_steer-4fd5zb901br。IPC捕获原ok response中的message/receipt，但监督进程未发送它。insert sequence8、claim16、durable_message17/entry8c9e6470-0898-4196-8d24-f7d4ddbe4e41；receipt cadbf8e9-ec4d-460a-ab49-5e70c9156cc2、commitOperation b-host-turn:steer:b-host-steer、confirmation entries。host SIGKILL后reader仍17/raw diagnostics=[]、turn_result0、operation只有started/accepted、ledger incomplete；原sidecar公开status running/cancelRequested false。

| 恢复进程 | admission与实际请求 | 保存、查询与交付 |
| --- | --- | --- |
| 2421 / old | resume成功但两条Skipping durable message for incomplete turn b-host-turn warning；submit原turn抛duplicate_turn_start，execute/prepare/HTTP/reconciler/tools均0、terminal0 | 17→18，仅metadata；独立verification storage查询原commitOperation得到原唯一entry/receipt，durable1、领域inbox为空、applied/unapplied0。 |
| 2458 / new | 同两条warning；execute1/prepare1/HTTP1 200、单success，HTTP仅原user与新user。canonical/HTTP原item出现0，tools/reconciler0 | 18→38，新operation completed；原receipt和消息不变、唯一durable1，旧operation仍incomplete，原inbox mutations未新增，领域inbox为空，applied/unapplied0。 |
| 2461 / new_again | 同warning；execute1/prepare1/HTTP1 200、单success，请求加前轮assistant及新user，仍无原Steer，tools/reconciler0 | 38→58，第三独立storage仍查询同一原receipt/entry；旧operation/原消息/insert/claim逐字段不变，领域inbox为空、applied/unapplied0。 |

源码因果：TurnSteerDelivery:36-46先claim并persist；TurnRunner:383-389把消息经commitTranscript保存；SessionDomainValidation:98-110在durable_message到来时删除claimed inbox item，而非等待sidecar applied。因此磁盘虽仅有insert/claim两条mutation，领域validator重放后inbox仍为空。HostSteerCommit:25-39只有persist返回后保存receipt/durable，发送响应时尚未执行confirm；本次不把SIGKILL后的无close写成invalid discard。AgentSession:87-94只有AgentTurnInbox接restoredEntries，新建SteerMailbox仅接recordMutation，不能把两种inbox的恢复能力混用。conversation projection:162-179因旧turn无turn_result跳过assistant及Steer，故两条warning；原消息仍在领域文件和receipt查询中，未称磁盘丢失。

此证据补X09/UNI-03/05/06/07/08及[D既有X12完整历史恢复/admission门禁](../D/issues.md)，不重复开B ID或关闭B-X09-001。此前宿主活着保存error后原Steer进入新turn一次，与本轮宿主SIGKILL无turn_result的过滤路径分开。合同module-entity-contract:315要求保留已确认事实并恢复投影，:456/565同时明确重启不恢复active turn/tool promise、只按声明恢复或报告不可恢复；本次只确认原item未通过所测高层new-turn路线再次进入请求，不能外推所有恢复接口或自动重投。旧operation与交付仍未核定，M partial、X08 blocked、X09 partial、六项open、goal active保持。

两批host和原sidecar均为预期SIGKILL，其余reader/new sidecar/恢复child与SSH code0，finally临时目录删除；实际执行会话均exit0。没有生产/测试/协议改动，无commit/push/deploy或memory写入，收尾文档及进程核对另列。

本轮核对：17份Markdown、60处本地链接、14个shell块zsh -n与14个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked和五P1加一P2 open均通过。ps核对两批16个监督/host/sidecar/reader/recovery PID均无存活；B路径git diff --check通过，独立文件校验覆盖未跟踪B文档。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，既有dirty工作保留。本轮仅B目录文档写入；原operation与交付核对、生产恢复声明及跨owner共同验收未完成，goal active。

## X09 同一持久 storage 上的活宿主与第二 owner（2026-10-18）

复跑命令见[宿主 SIGKILL 复现](reproduce-host-crash.md)，组合 `B_HOST_STEER=1 B_HOST_LIVE_OWNER=1`。原宿主在 `persist_steer` 已写入 durable message/receipt、成功响应尚未发送的暂停点保持存活；监督进程随后启动第二个独立 child，通过原生 `resumeAgentSession` 指向同一 `projectRoot/pilotHome/sessionId`，尝试原 `turnId/runId/operationId`。第二 owner 使用真实 TCP sidecar connection，但在原 turn admission 后即抛 `duplicate_turn_start`，没有到 execute、model prepare、provider HTTP 或工具执行。

严格运行 exit0：监督50916，原sidecar50923，原host50925，第二owner50981，reader50983，replacement50985，三个恢复child50986/50992/50993，SSH转发exit0，finally清理完成。第二owner原始输出为 `before=16`、`after=17`，新增唯一一条 `session_metadata`；`execute=0`、`prepare=0`、`http=0`，`thrown.code=duplicate_turn_start`。其restore diagnostics仍有两条既有 `Skipping durable message for incomplete turn b-host-turn.` warning，与持久文件 `diagnostics=[]` 分开记录。

第二 owner 在同一 storage 读到唯一 `durable_message(queueItemId=b-host-steer)` 及其 receipt；`inbox_mutation` 仍只有原 `insert`、`claim`，没有新的 claim/discard/cancel；`validateSessionDomainLog(...).turns.get(original.turnId).inbox` 为空；第二owner事件中 `steer_applied=0`、`steer_unapplied=0`。原owner随后按原流程 SIGKILL，reader仍读到单一 durable entry、原 operation 只有 started/accepted、ledger `incomplete`；后续 old/new/new_again recovery 与既有严格版一致，`B_HOST_ASSERTIONS pass`。

这把边界直接分开：持久 domain 重放已经消费了 `claim` 对应的 inbox 项，而原宿主的内存 mailbox 仍停在 claimed、等待响应确认；第二 owner 不会从持久 inbox 重新取得或重复 apply 原 item。它只证明一个真实 `resumeAgentSession` owner 在原 owner 存活期间的高层 admission 与同源读取行为，不证明原 operation 的结算、原 host mailbox 的自动收敛、迟到 response 的交付、跨 owner 并发写仲裁，或完整共同验收。因此不关闭 B-X09-001，不升级 X09/UNI 或模块状态。

## X08/X09 工具模式的活宿主与第二 owner（2026-10-18）

同一[宿主 SIGKILL 复现](reproduce-host-crash.md)以 `B_HOST_LIVE_OWNER=1` 运行工具模式，使用真实远端 Qwen、真实 TCP sidecar、原生 JSONL storage 和两个独立 `resumeAgentSession` owner。原宿主的 execute、工具和 provider HTTP 各执行一次；真实副作用文件内容严格为 `B_HOST_ONCE\n`，持久 JSONL 只有一个 `tool_result`，tool call 为 `chatcmpl-tool-a660594008b72510`。原宿主在工具结果已持久化、响应仍未发送的暂停点保持存活。

第二 owner 指向同一 `projectRoot/pilotHome/sessionId`，尝试原 `turnId/runId/operationId`：entries `66→67`，只新增一条 `session_metadata`；原 turn 抛 `duplicate_turn_start`，execute、prepare、provider HTTP 和工具调用均为0。它未产生新的 `inbox_mutation`，重放 domain inbox 为空，原唯一 `tool_result` 和文件内容保持不变。原宿主随后按复现流程终止；reader 仍见原 operation `incomplete`。后续 `old`、`new`、`new_again` recovery 均通过，且没有再次执行工具。

这组结果只证明本地同 storage 的跨owner admission、唯一副作用和 durable tool fact 在第二 owner 观察下保持不重复；它不证明旧 operation settlement、迟到响应交付、mailbox/Context 收敛、工具结果配对或跨 owner 并发仲裁。因此不关闭 B-X08-001/B-X09-001，也不升级 X08、X09、UNI 或模块状态。

### 工具模式当前复跑（2026-10-18）

同一[宿主 SIGKILL 复现](reproduce-host-crash.md)再次以 `B_HOST_LIVE_OWNER=1` 运行工具模式，结果 `B_HOST_ASSERTIONS pass`、外层 exit 0。监督进程 60558、原 sidecar 60591、原 host 60604、live owner 60612、reader 60625、replacement 60631、恢复 child 60639/60643/60645；原 host 和原 sidecar 为预期 SIGKILL，SSH exit 0，finally 清理临时目录。进程清理后无残留。

原 host 的 execute/tool/provider HTTP 均为 1；工具调用 `chatcmpl-tool-9a0ad0573024168f` 的唯一 `tool_result` 位于 JSONL sequence 66，副作用文件严格为一行 `B_HOST_ONCE\\n`。响应仍未发送时的 crash point 文件有 67 entries，只有 operation started/accepted（sequence 4/5），无 `tool_result_message`、`turn_result` 或 terminal；reader 在 live owner metadata 追加后读到 68 entries，ledger 仍为 `incomplete`，持久 reader `diagnostics=[]`。

live owner 60612 指向同一 `projectRoot/pilotHome/sessionId`，原 turn 抛 `duplicate_turn_start`，execute/prepare/provider HTTP/工具均 0；entries `67→68` 只新增一条 `session_metadata`，无新增 `inbox_mutation`，domain inbox 为空，tool result 仍唯一。该 owner 的 replay diagnostics 有一条 `Skipping durable message for incomplete turn b-host-turn` warning；这是高层恢复投影 warning，与 JSONL reader 的 `diagnostics=[]` 分开记录。

后续 recovery 60639/60643/60645 分别为 `old`、`new`、`new_again`：entries `68→69`、`69→89`、`89→109`；old 仍 `duplicate_turn_start` 且 execute/prepare/HTTP/tool 均 0，两个新 turn 各 execute/prepare/HTTP 1、tool 0、HTTP 200/success，实际请求未包含旧 tool call/result，文件仍只有一行。三次 recovery 均保留同一 incomplete 旧 operation，不把新 turn 的 receipt 或 success 归到旧 operation。

这是当前环境对 X08/X09 的真实 provider/TCP/原生 JSONL 同 storage admission 与 durable-fact 复跑；它仍不证明旧 operation settlement、迟到 response/mailbox 或 Context 收敛、工具结果配对、跨 owner 并发仲裁、Linux/nsjail 或完整共同验收。因此 B-X08-001/B-X09-001 继续 open，X08 继续 blocked，模块与 UNI 状态不升级。

## X03 真实 summary 保存后 apply 异常与原收据恢复（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)加B_COMPACT_ADMISSION=1/B_COMPACT_AUTO=1/B_COMPACT_APPLY_FAILURE=1。原seed为固定16条history，默认stdio sidecar中的真实Loop以256上下文/64输出预算触发normal/emergency真实Qwen summary；M04保存单boundary并完成compaction bracket后，M05第一次apply(compact)由临时factory抛B_REAL_COMPACT_APPLY_FAILURE。异常发生前只读捕获receiptId、revision和candidate，立即还原prototype；没有修改生产源码、原测试worker文件或默认factory，恢复child使用原默认装配。真实summary质量与业务任务成功不在本断言内。

首版父4039/worker4104在宿主包装ContextStore.prototype，未触发异常，最终注入标记断言失败、exec exit1，worker按finally SIGKILL、SSH0、临时目录删除。原因现场核对createAgentSession:117-120默认外部stdio部署，实际M05位于另一个进程；不能把首版summary/boundary成功算apply故障覆盖。修正为生产CLI支持的PILOTDECK_AGENT_LOOP_FACTORY临时模块，在原createSidecarExecution所在进程包装，不更改协议；异常写独立临时JSON文件，不把额外stdout混入wire。

第二版父4703/worker4728/实际sidecar4729/恢复4997 exit0：summary两次完整HTTP，单boundary26、compaction_completed27、旧operation failed29、turn error31，JSONL32→71。原boundary entrya447a30d-8615-4144-8550-2fced060ca96/receipt38c415d3-2478-4f45-947d-72bd389a3349、commitOperation5566fb6c-0be9-41dc-8a3d-6bdb766d5fc0；apply前Context revision0/17消息，candidate3。独立恢复canonical为snapshot3加新input，共4消息、diagnostics=[]，原唯一receipt可查。该版尚未逐项比较恢复实际HTTP文本；后增严格HTTP断言。

严格版父5144/worker5194/实际sidecar5196/恢复5337 exit0：原request-d77e8383-88ad-4264-b5ac-68078744085e、stream-cuqpl5n6eoa、run-edf2955b-3795-4fd1-b01b-89cd51a717c2、operation auto-pressure；binding pilotdeck-agent-loop-instance-jco6gnnbf7/21mx3yggwu9-muva1g1m2b。summary normal/emergency各一次完整真实HTTP；首delta的handle.compact/session.compact/handle.submit三入口均拒绝，旧turn普通回答HTTP0。compaction operation3d0c3482-3317-407b-88e0-a2dc888e58a6/started25，单boundary26/entry10483cd2-953f-4d40-9777-dc652f44b79c，receipt61b849f3-1a80-4900-8264-6d51eb0e3c66/commitOperation9bb18211-9255-48d6-af5f-b40ff5dbfce9，completed27/status compacted/tier emergency/messageCount3；summary结果仍含context_overflow_after_emergency_compaction，不称预算已满足。

sidecar5196捕获apply前Context revision0/17消息，传入candidate与readCompactSnapshot(boundary)逐字段相等、三消息；传入receiptId与boundary相同。此处异常在原apply执行前，不称已完成M05变更。旧operation terminal29/outcome failed，messages仍17条原history+auto input；host turn_result31/type error、agent_model_error文本为AgentLoop plugin pilotdeck.auto-compact failed at beforeRequest: B_REAL_COMPACT_APPLY_FAILURE，result receipt17e32b2f-7071-423b-8f6c-1198a8aabb14。JSONL32/diagnostics=[]。worker在完成这轮错误终态后才按探针SIGKILL，不是保存与终态之间宿主崩溃。

恢复5337通过原resumeAgentSession读取完整storage，新turn真实HTTP1、完成success，canonical四消息精确为原snapshot三消息+Continue after the child process restart；HTTP除system外的四条role/content与canonical纯文本投影逐项相同。JSONL32→73/diagnostics=[]，原32条entry全部逐字段保留、单boundary未重做，另建verification storage restore/queryCommitEntries得到上述原唯一boundary entry/receipt。旧auto turn仍error，新post-restart turn success，不以新成功覆盖旧终态或说原live apply已恢复。恢复窗口回到原大窗口，不要求在原256预算下继续成功。

源码loopContext:108-119在confirmed save返回后才apply，失败保留failedProjections并抛错；LoopPluginRuntime:278-284 compactResult不将其当普通估算成功。TurnRunner:485-498在返回receipt前commitDeferredCompaction，故本轮bracket已completed而不是B-X03-001 pending。AgentTranscriptProjections:100-132选择最后完整snapshot，:201-212以同snapshot恢复历史；operation terminal旧messages不是恢复canonical的替代来源。此证据补X03/UNI-03/05/06/08的已确认保存/投影故障边；不属于[A-COMPACT-001 manual unknown分类反例](../A/issues.md)，不新增或关闭B问题。unknown核对、取消/并发、同run failed projection原地恢复、真实磁盘故障和跨owner共同验收仍缺，M partial、X03 partial、X08 blocked、原六项open、goal active保持。

两成功批次worker为预期SIGKILL、恢复child/SSH0、临时目录删除；首失败批次已保留。实际stdio sidecar由worker按turn连接关闭，异常记录PID供收尾ps核对；没有持久改动测试或生产factory。

增量核对：17份Markdown、64处本地链接、14个shell块zsh -n和14个内嵌Node程序node --check通过；行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1加一P2 open均通过。ps核对本轮10个已记录父/worker/实际sidecar/recovery PID无存活，所有执行会话已terminal；B路径git diff --check及独立未跟踪文档检查通过。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，原dirty清单保留；本轮只写B目录，未改生产/测试/协议，未commit/push/deploy或写memory。原unknown核对、取消与并发、完整四场景/UNI/X共同验收仍未通过，goal active，本条不构成原目标完成。

## X03 真实 manual summary 保存后 typed unknown（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)加B_COMPACT_ADMISSION=1/B_COMPACT_SAVE_UNKNOWN=1。临时worker在内存包装原recordCompactionReplacement，先以原commitTranscript(writer, b-real-manual-unknown, input, originalReplacement)保存真实replacement并取得entries receipt，随后抛CommitResultUnknownError、confirmation改为unknown。真实保存已确认给探针，确认丢失是writer方法返回边界注入；不是实际磁盘故障、provider失败或伪造receipt。原seed仍为固定history，真实Qwen summary与高层resume各由独立worker执行；没有改测试文件、生产controller或writer。

父7091/worker7151/恢复7264，执行会话17752 exit0。normal/emergency两次真实summary HTTP完整返回；首delta的handle.compact、session.compact、handle.submit分别拒绝为Agent handle is not idle for maintenance、Agent session is not idle for manual compaction、Agent handle already has an active turn，inFlight0。旧manual turn为manual-after-commit，compaction operation93555fd2-e31c-450d-8f72-71792b58fc31/started19；boundary20/entry877e92aa-8901-4960-bf5b-c3a1119ab598，compactionId9d805819-03ac-4a63-865f-828f73aa5004，receipt6d793146-f236-46f0-9ef7-963e670f8043、commitOperation b-real-manual-unknown/owner transcript/confirmation entries，receipt恰指向该control_boundary。snapshot四消息；summary为emergency，仍含context_overflow_after_emergency_compaction，不称预算达标或摘要质量验收。

worker实际返回type failed/error Commit b-real-manual-unknown is unknown or unconfirmed，随后磁盘有同compaction operation的compaction_failed21和turn_result22/type error/stopReason model_error/code agent_invalid_state，result receipt411832c3-5b54-4481-9898-da9c918fab9e。原文件22条/diagnostics=[]、单boundary，没有把typed unknown保持为maintenance未决。监督进程等上述返回/终态和after-commit ready后才SIGKILL worker，不是保存到终态之间的崩溃；本态未运行auto或注入apply故障，不能套用前一节live Context revision证据。

恢复7264通过原resumeAgentSession完整读storage，canonical五消息精确为原snapshot四消息加Continue after the child process restart；真实HTTP除system外的五条role/content与canonical文本投影逐项相同，新post-restart turn success。JSONL22→166/diagnostics=[]，原22条entry逐字段保留；父进程另建verification storage restore/queryCommitEntries(b-real-manual-unknown)仍只返回原boundary entry/receipt。输出沿用B_COMPACT_APPLY_HTTP/RECOVERY标签，此处只表示共享的HTTP/保存事实核对，不表示注入了apply异常。原manual error保留；新turn success不纠正原unknown分类，也不证明原maintenance可安全重做。

源码ManualCompactionController:146-156调用replacement后才commitDeferred，catch先failDeferred再抛；:118-131再按abort signal选择aborted/failed、completeTurn并返回，没有typed unknown分支。JsonlTranscriptWriter:184-200真实追加单control_boundary/snapshot，独立恢复事实与之吻合。沿用[A-COMPACT-001](../A/issues.md)的unknown分类问题，不新增B ID、不改A状态；本运行未经过Gateway/RunRegistry，不能把A既有下游结果当本轮实测。此证据补X03及UNI-03/05/06/08，真实确认丢失、权威unknown结算、abort交错及跨owner共同验收仍缺；与B-X03-001迟到取消pending分开，M partial、X03 partial、X08 blocked、原六项open、goal active保持。

worker预期SIGKILL、恢复child code0、SSH0；finally删除临时目录。ps核对7091/7151/7264均无存活，当前执行会话已terminal。只写B文档，无生产/测试/协议变更、commit/push/deploy或memory写入，未将本批证据当原目标完成。

增量校验：17份Markdown、69处本地链接目标、14个shell块zsh -n、14个内嵌Node程序node --check通过；行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1加一P2 open检查通过。B路径git diff --check通过，独立文件检查覆盖未跟踪B文档。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，git status既有dirty清单保留；未执行生产修复或共同验收，goal active。

## X03 保存后 unknown 与取消交错（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)在SAVE_UNKNOWN组合上加B_COMPACT_SAVE_UNKNOWN_ABORT=1，真实replacement和entries receipt返回给探针后才对原manual signal调用abort，然后抛同一typed unknown。父9246/worker9272/恢复9366，执行会话66830 exit0。首delta三入口均拒绝，normal/emergency真实summary各一次完整HTTP；取消发生在保存后而不是summary期间，因此与原首delta取消/零boundary分开。

原compaction operation4922888d-16fb-4832-9f03-20579b4c8a7f/started19，单boundary20/entry2f140d58-c293-4148-b2fb-9cdb9e5520a4，compactionIda3376c72-7089-4b9d-a2f2-9c5404f0bbca，receipt825b47cc-f934-417e-b892-886ea8bfcce6/commitOperation b-real-manual-unknown。receipt confirmation为entries且只含该control_boundary；随后signal.aborted=true。manual实际返回aborted/error Commit b-real-manual-unknown is unknown or unconfirmed，磁盘compaction_failed21仍为原operation，turn_result22/type aborted/stopReason aborted_streaming、result receipt54e5fdc4-e9c2-459d-b78d-747dbf8a0e3f。单boundary四消息，metadata仍含context_overflow_after_emergency_compaction；不称预算达标。

监督进程在manual返回并保存终态后才SIGKILL worker。恢复9366完整resumeAgentSession后真实HTTP五条非system消息逐项等于原snapshot四条加新input，新post-restart success；JSONL22→166/diagnostics=[]，原22条entry逐字段不变，另建storage查询原唯一boundary entry/receipt。原aborted终态继续存在，不把新turnsuccess当原replacement被撤销或unknown已结算。worker预期SIGKILL、恢复child/SSH0、临时目录删除；ps核对三PID均无存活。

ManualCompactionController:118-131以原signal选择aborted/failed并completeTurn，:226-239构造aborted_streaming终态；本轮直接覆盖A-COMPACT-001已列abort交错条件的真实summary/native storage侧，确认丢失仍为方法边界注入。不改[A-COMPACT-001](../A/issues.md)状态、不新增B ID；Gateway/RunRegistry、真实网络确认丢失与权威unknown查询使用未实测。M partial、X03 partial、X08 blocked、原六项open、goal active保持。

## X03 replacement 保存后、返回前宿主 SIGKILL（2026-10-18）

同命令改用B_COMPACT_ADMISSION=1/B_COMPACT_SAVE_CRASH=1，独立worker内仍经原commitTranscript和原recordCompactionReplacement保存snapshot/entries receipt；随后只写ready并Atomics.wait，监督进程读到ready即SIGKILL宿主worker，controller尚未收到replacement返回。不注入typed unknown、abort或apply异常；监督进程不持有session，恢复child使用完整原生storage/高层resume，不手工构造history或补终态。这里进程断连真实发生在保存后、控制器返回前，保存点阻塞为探针接线。

父10127/worker10166/恢复10221，执行会话18165 exit0；normal/emergency真实summary各一次完整HTTP、三个admission入口拒绝。原文件20条/diagnostics=[]：seed success17，manual-after-commit的turn_started18、compaction_started19/operationaa0d1e2b-c439-4813-a434-3d5452cbaccf，单boundary20/entry4e8a6d55-550d-4c00-80f9-c364383e0599；没有该manual的turn_result，也没有compaction_completed/failed。compactionIdd02ad338-43b0-4e74-a1bd-f3dfdd98c5d7、receipt da69dff9-04b2-44b4-8713-0f71cc683142/commitOperation b-real-manual-save-crash/owner transcript/confirmation entries；snapshot四消息，metadata仍为emergency/预算overflow。worker未输出manual outcome，SIGKILL不是已有failed/aborted终态后的退出。

独立恢复10221完整resume后，canonical五消息精确为保存snapshot四消息加新input；实际HTTP除system外五条role/content与该文本投影逐项相同，新post-restart success。JSONL20→164/diagnostics=[]，原20条entry逐字段保留，另建verification storage查询commitOperation仅返回原boundary entry/receipt；恢复后的turn_result清单仅seed success和post-restart success，原manual仍无turn_result。本轮没有单独输出恢复后追加记录的compaction bracket清单，不据此断言该bracket已补结算或资源已排空。

AgentTranscriptProjections:100-132把完整snapshot标为replayBeforeTurnCompletion，:201-212允许旧turn未完成仍恢复该snapshot，和实际请求吻合；resumeAgentSession:70-106读取完整entries/replay并传入restoredEntries。SessionDomainValidation:325-337仍拒绝有pending compaction的旧turn直接结束；本轮未尝试重做原manual或人工关闭bracket，也没有将进程内Promise恢复当目标。与原普通未完成工具/Steer被过滤的路径不同，完整compact snapshot具有明确的未完成turn重放分支；不能把其中一个路径的结果外推另一个。

worker为预期SIGKILL、恢复child/SSH0、finally临时目录删除。仅补四场景运行断连/替换及X03/UNI-03/05/06/08的保存后跨进程投影证据；旧maintenance权威结算、生产恢复声明、完整并发/取消/generation与共同验收仍未通过。沿用A-COMPACT-001责任边，不新增/关闭B问题，不改变B-X03-001迟到取消pending的归因，M partial、X03 partial、X08 blocked、六项open与goal active保持。

本轮校验：17份Markdown、71处本地链接目标、14个shell块zsh -n与14个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1加一P2 open均通过；B路径git diff --check通过。ps核对9246/9272/9366/10127/10166/10221均无存活，两条执行会话已terminal。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，既有dirty清单保留；本轮仅B文档写入，无生产/测试/公共协议变更，无commit/push/deploy或memory写入。旧maintenance及完整四场景/UNI/X共同验收仍未完成，goal active，不作阶段完成或验收声明。

## X03 宿主崩溃后原 manual 重入与旧 bracket 查询（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)在SAVE_CRASH上加B_COMPACT_RECOVERY_RETRY_MANUAL=1。保留真实summary/原生storage、保存后返回前SIGKILL宿主及完整高层resume路径；本次恢复child在新turn前先公开handle.compact({turnId: manual-after-commit})，不调用private recorder、不删改entries、不人工补旧compaction终态。新turn结束后另行逐项读取原compaction与turn记录，补上一轮只查旧turn_result、未单列bracket的限制。

父11637/worker11647/恢复11754，执行会话54313 exit0。normal/emergency真实Qwen summary各一次完整HTTP，首delta三入口拒绝；单boundary20/entry748df45d-2175-4225-9bf7-29d74a5ca08d，compactionIdd8427495-c277-4613-9edd-a85571172a84，receipt3fc06749-c25d-4951-ac58-62bad056fa0f/commitOperation b-real-manual-save-crash。原started19/operationbff6b886-cf7b-4637-9ec3-ba7974902a2d、manual turn_started18；原JSONL20/diagnostics=[]。worker在writer返回前预期SIGKILL，未输出manual outcome，单snapshot四消息；metadata仍有context_overflow_after_emergency_compaction，不称预算/摘要质量达标。

恢复11754的公开原manual重试抛code duplicate_turn_start/message Turn manual-after-commit has already started；before/after均20条，全部entry逐字段相同、requests0/inFlight0，实际恢复HTTP在此admission输出之后才出现。未产生第二个summary/replacement、没有合成旧terminal。这是领域turn身份拒绝，不是“无context/不支持manual”等前置装配错误，也不把拒绝本身当旧操作权威核对。

同child随后提交新post-restart turn，真实HTTP五条非system消息role/content精确等于原snapshot四条加新input，单success；JSONL20→134/diagnostics=[]，原20条entry逐字段不变。独立verification storage查询commitOperation只返回原boundary entry/receipt。恢复后按原compaction operation显式统计started1、compaction_completed/failed0、原manual turn_result0、全文件compact boundary1，新post-restart turn_result只有success；旧bracket仍未补结算。此处能够新turn成功，不构成全session pending fence缺陷，也不证明原maintenance已完成、可安全重做或具备生产恢复声明。

源码ManualCompactionController:59-62先startTurn且在try之前；AgentSessionEventRecorder:139-146先持久turn_started后才设本地turn map；SessionDomainValidation:115-118拒绝已存在turn。AgentSession:128-136与AgentHandle:150-164各自finally释放session currentTurnId/maintenance slot，符合失败后inFlight0及随后新turn可执行。JsonlTranscriptWriter:311-322在单次write拒绝后恢复writeTail，不使后续合法写永久失败。以上仅登记调用边，不把recorder、domain validator或M01全部函数列为B验收。

沿用[D既有full Session resume/admission与X12恢复责任边](../D/issues.md)，本轮为manual started/bracket对照，不复用工具operation ledger的unknown结论，也不新增B问题。module-entity-contract:313-316要求子收据与turn.settled分开、已确认事实保留并由owner核对；原snapshot可恢复与旧maintenance尚无结算分别成立。B-X03-001原迟到取消pending未关闭，A-COMPACT-001原unknown分类未关闭；X03 partial、X08 blocked、13条M partial、六项B open与goal active保持。

worker预期SIGKILL、恢复child/SSH0、finally删除临时目录；ps核对11637/11647/11754均无存活，执行会话已terminal。仅手工更新B文档，无生产/测试/公共协议改动，无commit/push/deploy或memory写入。

## X03 真实 manual unknown 到 Gateway 投影及 registry 重读（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)在ADMISSION/SAVE_UNKNOWN上加B_COMPACT_GATEWAY=1。原worker实际创建GatewayManualCompactionCoordinator，显式router桥接仅校验sessionKey/turnId后调用原handle.compact；真实summary/native replacement保存后仍由原方法边界注入typed unknown。实际FileRunRegistry先accept，再由探针依次append coordinator产生的每个原事件；恢复child另建FileRunRegistry并读回，不修改或合成投影事件。此处桥接router及事件写入循环为探针接线，不是完整InProcessGateway、SessionRouter或WebSocket/default CLI装配验收。

父13155/worker13224/恢复13339，执行会话71197 exit0。真实Qwen normal/emergency summary各一次完整HTTP、首delta三入口拒绝；compaction operation5382a201-4c8a-4d22-97de-f69d309bb528/started19，单boundary20/entry9fd925fe-9d96-4be9-9064-617044332b0d，compactionIdd965d1a0-e580-4898-9961-a1fae568f696，receipt272dadc3-bfc5-427e-88cb-9c50398bcff6/commitOperation b-real-manual-unknown/confirmation entries；四消息snapshot，metadata仍有context_overflow_after_emergency_compaction。原manual返回failed、磁盘compaction_failed21及turn_result22/type error/model_error，result receipta17d09b3-c50e-4ed9-b703-9b8ba3f7eccb；JSONL22/diagnostics=[]。真实保存已确认给探针，确认丢失仍为方法边界注入，不是观测到的磁盘/网络故障。

router compact调用一次且identity未变。coordinator实际依次产生agent_status(manual_compaction/outcome failed)、assistant_text_delta(Compaction failed: Commit b-real-manual-unknown is unknown or unconfirmed)、turn_completed(runId manual-after-commit/finishReason model_error)。没有error/result_unknown事件。FileRunRegistry对应project/session/run记录state completed、revision4、lastSeq3、result为该turn_completed/model_error；原ownerPid13224。worker在此投影与registry写入完成、manual outcome输出后才按监督SIGKILL，不把它说成registry写入中断。

恢复13339独立读同registry，记录仍completed/revision4/lastSeq3、ownerPid仍13224、result model_error，三条原事件seq1/2/3均读回；已terminal记录没有因owner死亡改为interrupted。随后原生高层resume、新post-restart turn真实HTTP五条非system消息与原snapshot四条加新input文本投影精确一致、单success；JSONL22→166/diagnostics=[]，旧22条entries逐字段不变，另建verification storage查询原唯一boundary entry/receipt。registry的completed与旧manual的error、已保存replacement同时存在；不能把completed解释为压缩成功，也不能把新turnsuccess当unknown权威结算。

GatewayManualCompactionCoordinator:29-51按returned failed生成model_error完成事件；:52-65仅处理抛出异常，本次没有进入该分支。FileRunRegistry:236-265按turn_completed的finishReason是否aborted_streaming选择aborted或completed，model_error同样进入completed。读取InProcessGateway:807-822仅确认/compact会委派coordinator，本次未运行该上层入口；RunRegistry其余锁/并发/孤儿恢复函数未新增全覆盖声明。此证据补[A-COMPACT-001](../A/issues.md)既有下游后果的真实summary/native storage桥接对照，不更改A状态、不新增B ID，Gateway timeout/abort分支与完整默认入口仍未复验。

worker预期SIGKILL、恢复child/SSH0、finally临时目录删除。仅补X03/UNI-03/05/06/08的跨owner投影与独立重读证据，unknown权威结算、生产恢复声明及四场景/UNI/X共同验收仍缺；M partial、X03 partial、X08 blocked、原六项B open与goal active保持。

本轮增量核对：17份Markdown、76处本地链接、14个shell块zsh -n及14个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1加一P2 open均通过；B路径git diff --check通过，独立检查覆盖未跟踪文档。ps核对11637/11647/11754/13155/13224/13339均无存活，两执行会话已terminal。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，原dirty清单保留；仅B文档写入，无生产/测试/公共协议修改，无commit/push/deploy或memory写入。旧maintenance核对、完整默认Gateway入口及跨owner共同验收仍未完成，goal active，本记录不构成阶段完成或验收。

## X03 默认 Gateway /compact 入口与 run 查询差异（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)新增B_COMPACT_GATEWAY_ENTRY=1，与ADMISSION/SAVE_UNKNOWN组合。实际SessionRouter.getOrCreate通过其AgentFactoryProvider发布原native worker的真实handle，createSession factory只返回该handle且调用一次；实际InProcessGateway配置FileRunRegistry，未注入coordinator，故/compact由默认coordinator调用实际Router.compact。只包装原router.compact计数并保留原返回值，不替代结果、admission或维护调度。不由探针对registry调用accept/append；与上一节显式router桥接/手动写registry循环分开，仍未运行createLocalGateway/WebSocket或真实provider以外的生产资源装配。

首批父15106/worker15225/恢复15481，执行会话75222 exit0。normal/emergency真实Qwen summary各一次完整HTTP，首delta三个admission入口均拒绝；compaction operationc722d019-a678-4e83-85d5-ceb4604dcbb3/started19，单boundary20/entryd836c159-b20d-4093-b972-3c6fc827e89a，compactionIdc4ce152c-d3f3-4f46-8721-2c94a61d712c，receiptf6c470ad-0b16-4ee8-bd93-c8a3f608d610/commitOperation b-real-manual-unknown/confirmation entries。snapshot四消息，metadata仍含context_overflow_after_emergency_compaction。真实保存后方法边界注入typed unknown，manual返回failed，compaction_failed21与turn_result22/error/model_error保存，result receipta95d4f09-34c7-4d0f-9a5a-b4102415a6ad；原JSONL22/diagnostics=[]。

factoryCalls1/routerCalls1；默认Gateway实际输出agent_status(manual_compaction/outcome failed)、assistant_text_delta(Compaction failed: Commit b-real-manual-unknown is unknown or unconfirmed)、turn_completed(runId manual-after-commit/finishReason model_error)。同一Gateway公开runGet({projectKey,sessionKey,runId})返回undefined，runEvents同key抛RUN_NOT_FOUND/Run manual-after-commit is not registered。worker在上述公开查询和manual outcome之后才SIGKILL，不是registry写中断。独立恢复15481先创建新FileRunRegistry/实际InProcessGateway，以禁止分配session的router仅作查询：同key runGet仍undefined/runEvents仍RUN_NOT_FOUND；queryRouter.shutdown完成，没有为查询创建session。

随后完整原生resume的新turn真实HTTP五条非system消息与原snapshot四条加新input文本投影精确一致、单success；JSONL22→166/diagnostics=[]，旧22条entry逐字段不变，另建verification storage查询原唯一boundary entry/receipt。/compact公共事件存在与registry查无记录同时成立；不称原replacement丢失，也不把默认入口说成已保存completed registry记录。上一节completed只对应显式accept/append接线；不追溯改写其观测，不将其外推为默认/compact持久行为。

### 同一 registry 的真实普通 turn 对照

加B_COMPACT_GATEWAY_CONTROL=1，父16403/worker16436/恢复16634，执行会话55694 exit0。初始/compact仍为实际Router/Gateway默认入口；真实summary两次HTTP、factory/router各1。原compaction operation6527c8b5-84ed-4ecb-88d5-842ef2e6c95e/started19，boundary20/entry65e28c66-4e0d-4c95-ab82-205b300b4efb，compactionId85fd28a7-1b17-410f-a54a-d26b6b5023df，receipt1d4019f9-5a4b-4222-be24-11fcb21b2718/commitOperation b-real-manual-unknown；failed21及error22，result receiptd70d7490-d822-4d4d-b344-bde9b8364d70。原22条entries/diagnostics=[]，snapshot四消息/预算overflow；默认/compact仍输出同三事件，公开runGet空/runEvents RUN_NOT_FOUND。

恢复16634先独立公开查询原manual，仍查无记录；再完整resume storage，将resumed.handle通过新实际SessionRouter.getOrCreate发布，普通continuation改经默认InProcessGateway.submitTurn，配置的正是同一manual-entry-registry.json。无探针accept/append，普通Gateway自动持久化：post-restart公开runGet为completed/revision39/lastSeq38、result turn_completed/finishReason completed，runEvents返回seq1至38/nextSeq38。前四事件为turn_started/input_accepted/model_request_started/model_selection_changed，末两条为assistant_block及turn_completed；原manual同key仍空。

恢复child结束后监督进程另建FileRunRegistry，独立读回post-restart ownerPid16634/completed/revision39/lastSeq38及相同38条事件，原manual仍无记录。这排除了所测registry路径不可写或所有run查询均不可用的解释；未证明所有command都绕过持久化。真实恢复HTTP仍恰为snapshot四消息加新input，原receipt唯一可查、旧22条entry逐字段不变，JSONL22→70/diagnostics=[]、旧manual error和新turnsuccess并存。与首批22→166不同的条数来自不同真实输出/默认Gateway请求路径，不用固定条数判断恢复是否通过。

源码InProcessGateway:807-822在/compact分支yield默认coordinator后return；普通runId/registry.accept/duplicate replay在:890-913，事件append在:1150-1177，故所测/compact没有进入这两处持久接线。SessionRouter:285-305只负责已有session维护reservation和原handle.compact，finally清除reservation，不写run registry。InProcessGateway:2468-2489的公开查询直接回到配置的registry，和两批结果一致。普通turn对照只补实际默认普通入口的持久行为，不作整个Gateway、router生命周期、ws重连或完整生产装配验收。

本轮补X03/UNI-03/05/06/08及四场景替换后的查询可见性：默认/compact公开完成事件没有对应持久run记录，跨宿主重启只能由本次原生storage/receipt核对已保存replacement，不能用runGet宣称原maintenance已结算。沿用[A-COMPACT-001](../A/issues.md)责任边记录此入口差异，不修改A状态、不新增重复B ID；unknown分类、旧maintenance核对、完整四场景与跨owner共同验收仍未通过，M partial、X03 partial、X08 blocked、原六项B open和goal active保持。

两批worker均预期SIGKILL、恢复child/SSH code0、finally删除临时目录。普通对照通过controlRouter.shutdown释放其公开Router/handle，queryRouter同样shutdown；首worker未执行shutdown是指定SIGKILL边界，不据此声称主动卸载drain通过。ps核对15106/15225/15481/16403/16436/16634均无存活，两执行会话已terminal；仅B文档写入，无生产/测试/公共协议修改，无commit/push/deploy或memory写入。

增量核对：17份Markdown、78处本地链接目标、14个shell块zsh -n及14个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked与五P1加一P2 open通过。B路径git diff --check通过，独立文件校验覆盖未跟踪文档；branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，既有dirty清单保留。默认命令持久化合同、unknown/旧maintenance权威结算及完整四场景/UNI/X共同验收未完成，goal active，不以本批复现或文档校验作为验收。

## X03 默认 /compact 无故障保存与 registry 对照（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)以ADMISSION/GATEWAY_ENTRY/GATEWAY_HEALTHY/GATEWAY_CONTROL组合运行，不设置SAVE_UNKNOWN、SAVE_CRASH、AUTO、CANCEL或APPLY_FAILURE。临时worker只把模型接到真实Qwen，保留原manual controller和原recordCompactionReplacement，没有用commitTranscript包装replacement或注入保存异常；实际SessionRouter发布原handle，默认InProcessGateway/coordinator执行/compact。首delta三入口admission检查仍在，不改变保存或返回结果；seed history仍是固定fixture，不作摘要质量验收。

父18660/worker18684/恢复18847，执行会话62635 exit0。normal/emergency真实summary各一次完整HTTP，factoryCalls1/routerCalls1；manual实际返回compacted，compactionId673410d6-4b20-4060-abb1-289032913674/preTokens291/postTokens226/messagesSummarized2。原文件22条/diagnostics=[]，compaction_started19/operation2a41da74-f7ea-4391-a9a7-5a5ff015fbb5，单boundary20/entryf4ec18d0-0574-4a83-8b86-44b52564cc5b，compaction_completed21/status compacted、manual turn_result22/type success/completed，result receipt7ad45d0e-d98e-4808-b3b0-d0e7cb642bac。没有compaction_failed。snapshot四消息，metadata仍含context_overflow_after_emergency_compaction/finalBudget128/finalUsed226；成功返回不等于压缩后预算满足。

原boundary没有runtimeCommit，不能沿用前面SAVE_UNKNOWN探针附加的operation/receipt归因；本次未伪造receipt，也未据结果receipt宣称replacement具有相同receipt。ManualCompactionController:146-153直接await原writer.recordCompactionReplacement后commitDeferred，JsonlTranscriptWriter:184-198保存单control_boundary/snapshot；实际没有外层commitTranscript，所以本例只按原entryId和完整snapshot核对保存事实。输出B_COMPACT_APPLY_RECOVERY的queries条目明确receipt:null/reason native manual replacement has no runtimeCommit，不是queryCommitEntries成功结果。

默认Gateway实际输出三事件：agent_status(manual_compaction/outcome compacted)、assistant_text_delta(Compacted 2 history items (~291 tokens).)、turn_completed/finishReason completed。公开runGet仍undefined，runEvents仍RUN_NOT_FOUND；worker完成终态和该查询后才按监督SIGKILL。独立恢复18847先重建FileRunRegistry/实际Gateway公开查询，原manual依旧查无记录。由此默认/compact的registry缺失独立于typed unknown分类反例；不据此新建或关闭B问题，也不声称所有command均缺持久化。

恢复18847完整resume原storage，通过实际Router/Gateway普通continuation发真实HTTP；除system外五条role/content逐项等于原snapshot四条加新input，post-restart单success。JSONL22→73/diagnostics=[]、旧22条entry逐字段不变、单boundary没有重做，原manual success保留。普通Gateway自动accept/append同一registry，公开runGet为completed/revision42/lastSeq41，runEvents seq1至41/nextSeq41，末两条assistant_block/turn_completed；原manual仍空。恢复child退出后监督进程另建FileRunRegistry读回相同completed记录、41事件及manualRecord:null。对照没有由探针直接写registry。

本轮沿用上一节InProcessGateway:807-822先return、:890-913普通accept及:1150-1177事件append的接线解释，不追加生产覆盖范围。补X03/UNI-03/05/06/08的正常保存与跨重启查询对照；replacement可恢复、manual success、Gateway完成事件和run registry记录分别核对，互不替代。没有运行createLocalGateway/WebSocket、Linux/nsjail或跨owner共同验收；unknown/旧maintenance核对与默认命令持久化合同仍未完成，M partial、X03 partial、X08 blocked、六项B open及goal active保持。

worker预期SIGKILL、恢复child/SSH code0、finally临时目录删除；恢复controlRouter/queryRouter均按公开shutdown收尾。首worker因指定SIGKILL不运行卸载，不能据此认定生产drain完成。进程及文档收尾核对另列；仅B文档写入，无生产/测试/公共协议改动，无commit/push/deploy或memory写入。

本轮校验：17份Markdown、79处本地链接目标、14个shell块zsh -n与14个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked及五P1加一P2 open通过；B路径git diff --check通过。ps核对18660/18684/18847均无存活，执行会话62635已terminal；branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，既有dirty清单保留。仅B文档写入，默认命令持久合同、unknown/旧maintenance权威结算及完整四场景/UNI/X共同验收仍未完成，goal active，本次不作验收或阶段完成声明。

## X03 重启后 /compact 的冷态与已加载历史重试（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)在ADMISSION/GATEWAY_ENTRY/GATEWAY_HEALTHY/GATEWAY_CONTROL上加B_COMPACT_GATEWAY_RETRY_ENTRY=1。保持无unknown/保存故障注入，真实manual正常保存后SIGKILL首宿主；恢复child先用没有live session的实际Router/Gateway重发原/compact，再完整resume storage、发布原handle后重发同一runId，最后执行普通continuation。两次重试都走默认InProcessGateway/coordinator/Router.compact，不改原领域历史或补run registry记录。

父20324/worker20344/恢复20477，执行会话50918 exit0。首worker normal/emergency真实Qwen summary各一次完整HTTP、三入口admission拒绝，factory/router各1；manual compacted，原JSONL22/diagnostics=[]。compaction_started19/operationa7b171a0-adda-4b52-a25d-bb16d5e822be，单boundary20/entry84d2bad7-0f47-4226-9c0d-d20d0fb75270，compactionId9f16bd4a-4791-4fa7-891f-da78cccd74bb，compaction_completed21/status compacted、turn_result22/success，result receipta36ce646-41de-4bb2-a178-e9bfa4cf1c94。snapshot四消息、原boundary无runtimeCommit；metadata仍有context_overflow_after_emergency_compaction，不以success证明预算满足。Gateway仍输出三条compacted/completed事件但runGet空/runEvents RUN_NOT_FOUND，之后才按监督SIGKILL。

| 恢复20477的入口 | 实际公开结果 | 执行与保存边界 |
| --- | --- | --- |
| 冷态原runId /compact | 单error/code session_busy/recoverable true；message为Compaction is unavailable because this session has an active turn or queued work，hint为等待后重试 | queryRouter的createSession调用0、未分配session，runGet仍空。此时是live session缺失，不能据错误文本认定真实存在active turn。没有重放原三条完成事件。 |
| 完整resume并发布handle后，原runId /compact | 单error/code manual_compaction_failed/recoverable true；message为Turn manual-after-commit has already started，hint为Retry /compact after checking the session state | before/after均22条、全部entries逐字段相同，requests0/inFlight0、runGet仍空；未产生新summary/boundary或原completed事件重放。该拒绝来自原turn身份，不是前一行的session缺失。 |
| 同handle新post-restart普通turn | 真实HTTP一条请求、五条非system消息精确等于原snapshot四条加新input，单success | JSONL22→139/diagnostics=[]、原22条entry逐字段不变、单boundary未重做。普通Gateway自动持久化registry completed/revision108/lastSeq107，公开runEvents seq1至107/nextSeq107，原manual仍无记录。 |

恢复child结束后监督进程另建FileRunRegistry，读回普通turn ownerPid20477/completed/revision108/lastSeq107及107事件，原manual仍空；原seed/manual/post-restart三条turn_result均success。原boundary无runtimeCommit，本次仍按entryId和完整snapshot核对，queries明确receipt:null，不把结果receipt当replacement receipt。没有将可继续新turn推为原/compact公共run事件可恢复，也不把没有第二次执行称全域exactly-once保证。

源码SessionRouter:285-295在没有live record时直接抛Session is not available for manual compaction，不调用createSession。GatewayManualCompactionCoordinator:52-65用active turn/not idle/not available正则统一映射session_busy，因此冷态错误的busy文案不是原状态的精确证据。加载后ManualCompactionController:59-62先startTurn，SessionDomainValidation:115-118拒绝同turn重复启动；coordinator把该抛错映射manual_compaction_failed，未回读原success或完成事件。两层都有recoverable/hint，但本轮没有对该提示发起无限重试或新runId压缩，不声明所有重试策略都重复执行。只登记上述调用边read/partial。

此证据补四场景替换/启动缺失、X03及UNI-04/05/06/08的恢复admission和查询边界，沿用既有[A-COMPACT-001](../A/issues.md)及[D恢复/admission责任边](../D/issues.md)，不修改相邻台账或新增重复B ID。保留已确认保存事实、未重做summary和普通新turn可用分别成立；默认命令持久化/重放合同、unknown与旧maintenance权威核对、跨owner共同验收仍未完成，M partial、X03 partial、X08 blocked、六项B open及goal active保持。

worker预期SIGKILL、恢复child/SSH code0、finally临时目录删除；queryRouter/controlRouter均通过公开shutdown收尾，首worker为指定崩溃而非主动卸载。仅B文档写入，无生产/测试/公共协议改动，无commit/push/deploy或memory写入，进程及文档检查另列。

本轮收尾核对：17份Markdown、82处本地链接、14个shell块zsh -n及14个内嵌Node程序node --check通过；行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1加一P2 open均通过，B路径git diff --check通过，独立文件检查覆盖未跟踪文档。ps核对20324/20344/20477均无存活，执行会话50918已terminal；branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，既有dirty清单保留。默认命令持久化/重放、旧maintenance权威核对与完整四场景/UNI/X共同验收仍缺，goal active，本次复现与文档检查不构成验收或阶段完成。

## X03 实际 WebSocket 命令、重启查询与重试（2026-10-18）

[同一真实压缩命令](reproduce-real-compaction.md)在上一节无故障重试组合上加B_COMPACT_GATEWAY_WS=1。临时loopback WebSocketServer把message/close/send适配给实际GatewayWsConnection；实际GatewayWsClient完成认证握手，RemoteGateway的submitTurn/runGet/runEvents调用原默认InProcessGateway。三处网络入口分别是首worker、恢复冷态queryRouter和完整resume后的controlRouter；都要求服务端binding与run_get capability。没有替换coordinator结果、写registry或合成终帧；没有运行createLocalGateway、生产HTTP upgrade或浏览器。

父22631/首worker22646/恢复22741，执行会话52824 exit0，B_REAL_COMPACTION_ASSERTIONS pass。真实Qwen normal/emergency summary各一次完整HTTP，summary首delta三入口admission检查保留；原manual返回compacted，JSONL22/diagnostics=[]。compaction_started19/operation5ac25d1e-6ec3-4355-abbf-7d05604f7ea7，单boundary20/entry65bc7df7-666e-4cd3-a023-274bb791ca35，compactionId21f304a6-571e-484c-99ab-1a9c01b884fc，completed21、turn_result22/success，结果receipt30ea13ea-1651-4403-96d5-b87231b3f21e。原boundary无runtimeCommit，snapshot四消息；finalBudget128/finalUsed261仍标context_overflow_after_emergency_compaction，正常返回不证明预算满足。

首worker通过真实WebSocket收到三条非final事件和completed终帧；RemoteGateway公开runGet空、runEvents RUN_NOT_FOUND。探针收到终帧并查询后关闭client，等到服务端socket close和server.close完成，再到监督SIGKILL边界。该时点没有在途summary；网络连接的关闭不被登记为在途断连、取消或业务drain验收。

恢复22741重新开独立网络入口查询同registry，原manual仍无记录。冷态同runId /compact实际返回session_busy，factory0且不重放原完成事件；完整原生resume/发布handle后，新网络入口重试同runId返回manual_compaction_failed/Turn already started。原22条entries逐字段不变，模型requests0/inFlight0。loaded-recovery原始帧中，该重试是seq0/nonfinal error加seq1/final同code error；原客户端只交付一次错误事件。

随后同一RemoteGateway普通post-restart turn真实HTTP成功，非system五条role/content与原四消息snapshot加新input精确一致，旧22条entries不变、原boundary唯一。普通Gateway自动accept/append同registry：completed/revision135/lastSeq134，公开runEvents为seq1至134/nextSeq134；末两条assistant_block及turn_completed，原manual仍空。监督进程另建FileRunRegistry独立读回同记录和134事件，ownerPid22741。网络帧对应普通turn seq0至133/nonfinal、seq134/final completed；客户端不把终帧重复交付为第二个完成事件。恢复两个WebSocket入口均正常关闭；worker预期SIGKILL、恢复child/SSH exit0、finally删除临时目录，未留下监听服务。

源码GatewayWsConnection:125-183为submit_turn逐项转发、最后补final terminal；:282-287委派原run查询。GatewayWsClient:179-233将nonfinal推入queue、final只关闭stream；RemoteGateway:131-149调用原stream/request。只登记这些调用边read/partial；本轮真实网络支持原内存入口的查询/重试差异，不证明命令重放合同已满足、WebSocket在途断线可恢复或完整Gateway装配通过。沿用A-COMPACT-001与D恢复/admission责任边，不改相邻台账，不新增B ID；M partial、X03 partial、X08 blocked、五P1加一P2 open与goal active保持，四场景/UNI/X共同验收仍未完成。

收尾验证：17份Markdown、83处本地链接、14个shell块zsh -n及14个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked、六项open通过。校验脚本首版按独立P1表格单元匹配而报0/5，实际列为P1 / open；修正匹配式后确认五P1/一P2，不是问题状态变化或运行失败。B路径git diff --check通过，ps核对20324/20344/20477/22631/22646/22741均无存活；52824已terminal，branch/HEAD不变。仅B文档写入，未改生产代码、测试或公共协议，无commit/push/deploy或memory写入；默认命令持久重放、在途网络断连和完整四场景/UNI/X共同验收仍缺，原目标保持active。

## X03 真实 summary 在途 WebSocket 断连与迟到对照（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)在ADMISSION/GATEWAY_ENTRY/HEALTHY/CONTROL/RETRY_ENTRY/WS上加B_COMPACT_GATEWAY_WS_DROP=1；首个真实Qwen summary delta在三入口admission拒绝后关闭原client，等待服务端socket close。没有直接调用handle.abort或注入manual结果；取消经实际GatewayWsConnection.handleClose、默认Gateway.abortTurn、Router.abort到原handle。HEALTHY仅表示无writer保存故障注入，此断连组合不再预期compacted。临时loopback server适配仍不是createLocalGateway/生产HTTP upgrade装配。

先保留两次探针失败：会话61853/父24919/worker24947 exit1，已观察断连aborted、原JSONL21及重连原runId拒绝，但旧断言要求routerCalls1；新增重试使其为2，未进入独立恢复。修正计数后，会话37745/父25024/worker25034 exit1，原JSONL21且compaction_failed/aborted已核对，监督随后要求summary必须完整输出B_COMPACT_MODEL而失败；真实取消只保证请求已发并到首delta，不要求模型完整结束。修正为要求B_COMPACT_HTTP，没有把两次失败记录成恢复通过。两次finally均清理worker/SSH/临时目录；原生产/测试代码未改。

正常传signal的完整复跑：父25459/worker25517/恢复25518，会话26085 exit0。summary真实HTTP一次、首delta后client关闭；原client收到Gateway WebSocket closed异常、Gateway事件0。原router.compact返回aborted/error Manual compaction provider returned no durable replacement result，inFlight0。JSONL21/diagnostics=[]，compaction_started19/operationa7dd326a-721a-4dcd-8fbf-d892835b7c6a，compaction_failed20，turn_result21/aborted/aborted_streaming，结果receipt1383f0bf-2141-4fe5-b3f3-8f498e3fdf1c；无replacement boundary。服务端在已关闭socket上生成三条事件及final aborted_streaming帧，全部sent=false；这里sent只表示适配器当时readyState为OPEN并调用send，不是客户端ack。本次四帧均未发送，不能把server生成终帧等同客户端收到原终态。

同worker新连接使用新binding查询原run，runGet空/runEvents RUN_NOT_FOUND；同runId /compact得到manual_compaction_failed/Turn already started，而非原aborted重放，原21条entries逐字段不变。factory1/routerCalls2；第二次调用抛错未改写原outcome。新连接收到error/nonfinal及相同error/final帧后正常关闭；之后监督才SIGKILL原worker，不是在取消结算中杀宿主。

独立恢复25518先经实际WebSocket冷态查询，原run仍空，原runId重试session_busy且factory0；完整resume发布handle后的新连接重试manual_compaction_failed/Turn already started，before/after21、requests0/inFlight0。随后普通post-restart真实HTTP非system17条role/content精确等于原16条history加新input，单success；JSONL21→165/diagnostics=[]、旧21条entries不变、boundary仍0。普通Gateway自动保存同registry completed/revision135/lastSeq134，runEvents seq1至134；监督另建FileRunRegistry读回同记录/134events及manualRecord:null。原manual aborted与新turnsuccess并存，不用后者代替原命令公共终态可恢复性。

迟到对照加B_COMPACT_IGNORE_CANCEL=1，仅summary transport故意不把signal传streamModel，handle/controller真实取消信号保留。父25851/worker25879/恢复25949，会话37647 exit0。首delta同样关闭client、事件0；此后真实normal/emergency两次HTTP均完整结束，才返回manual aborted/error aborted。JSONL21/diagnostics=[]，started19/operation176c3a84-445d-4c6a-af6c-9fc515e9a4f0，failed20/error aborted、turn_result21/aborted/aborted_streaming，结果receipt2a6d1560-98f4-43aa-89c7-5d3b8cc95345，仍无boundary。原连接三事件及final帧全sent=false。原宿主重连、独立恢复冷/加载两态拒绝及模型请求0、原entries不变均与正常signal组相同；恢复HTTP精确17消息、JSONL21→165、普通registry completed/revision135/134events，监督独立查询一致，原manual仍空。此为transport忽略取消的显式对照，不称默认provider必然继续或迟到摘要已保存。

补读调用边：GatewayWsConnection:47-64按inFlightSessions且无preserveTurn调用abortTurn；InProcessGateway:663-665委派disconnect、:1941-1961取消后Router.abort，SessionRouter:252-258委派handle.abort；AgentHandle:167-185将maintenance/controller signal合并并由abort触发；ManualCompactionController:98-131在候选返回后检查取消、关闭deferred bracket并保存aborted。GatewayInteractionCoordinator:86-95只在pending交互时preserveTurn，本轮无permission/elicitation交互。没有声明以上模块全覆盖，未将本manual的闭合结果套到B-X03-001 auto迟到pending反例。

两组均B_REAL_COMPACTION_ASSERTIONS pass，worker预期SIGKILL、恢复child/SSH exit0、finally删除临时目录，恢复WebSocket入口正常关闭。此证据推进四场景运行断连/替换与UNI-03/05/06/08、X03，沿用A-COMPACT-001及D恢复/admission责任边。真实网络关闭、持久aborted和跨进程原history可用分别成立；命令持久重放/unknown权威核对、生产装配、交互重连、业务drain、Linux/nsjail与跨owner共同验收仍缺。仅B文档写入，原六项问题open、13条M partial、X03 partial、X08 blocked与goal active保持。

收尾检查：17份Markdown、84处本地链接、14个shell块zsh -n及14个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open通过；B路径git diff --check通过。ps核对24919/24947/25024/25034/25459/25517/25518/25851/25879/25949均无存活，61853/37745为已记录失败终态，26085/37647为通过终态。分支standalone_alpha1_clean_1009、HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1不变，既有dirty清单保留。只更新B文档及其中复跑说明，无生产/测试/公共协议修改，无commit/push/deploy或memory写入；完整目标未验收，保持active。

## X03 manual 保存成功后 WebSocket 结果交付丢失（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)以ADMISSION/GATEWAY_ENTRY/HEALTHY/CONTROL/RETRY_ENTRY/WS/WS_LOSE_RESULT运行，未启用WS_DROP或任何writer/unknown故障包装。临时WebSocket适配器在原GatewayWsConnection尝试发送首个manual agent_status事件时调用真实socket.terminate，随后所有原结果帧因readyState非OPEN而不发送。触发点在实际Router.compact已经返回之后；不伪造manual返回值、不注入commit unknown，也不把传输异常称公开result_unknown事件。

父27223/worker27236/恢复27373，执行会话19793 exit0，B_REAL_COMPACTION_ASSERTIONS pass。真实Qwen normal/emergency summary各一次完整HTTP，首delta三入口admission拒绝；原manual返回compacted/preTokens349/postTokens298/messagesSummarized2。JSONL22/diagnostics=[]：started19/operation9cef2089-a1c0-4862-95e6-827c2efe6074，单boundary20/entry94dea2c1-023e-4cb0-9ae4-432b006c4567，compactionId4214ed0f-70bb-41d0-bc4c-1d156117e9b6，completed21/status compacted，turn_result22/success，结果receiptaf9a6b8e-55a4-4838-b0c4-6ce194c9780b。snapshot四消息、boundary无runtimeCommit；finalBudget128/finalUsed298仍标context_overflow_after_emergency_compaction，成功结果不证明预算满足。

原连接在agent_status发送前被terminate，readyState2；服务端生成seq0/agent_status、seq1/text、seq2/turn_completed completed及seq3/final completed，四帧均sent=false。原GatewayWsClient报Gateway WebSocket closed，RemoteGateway交付事件0，未收到确定失败/成功或result_unknown协议事件。磁盘success、原handle outcome compacted与客户端无法获知终态同时成立。此处sent只表示适配器是否调用send，不是接收ack；本次全部未调用send，不能从server帧生成推导交付完成。

原worker重连新binding后，公开原runGet空/runEvents RUN_NOT_FOUND；同runId /compact返回manual_compaction_failed/Turn already started，原22条entries逐字段不变、inFlight0，factory1/routerCalls2。原success没有被断连取消或重试覆盖；未生成第二summary或boundary。新连接只收到重试error及终帧，没有原compacted/completed重放。监督在这些查询和关闭连接之后才SIGKILL原宿主，不是在保存或投影中杀进程。

独立恢复27373先经实际WebSocket查询原registry仍空；冷态重试session_busy、factory0，完整原生resume发布handle后再试为manual_compaction_failed/Turn already started，原22条entries不变、requests0/inFlight0。随后普通post-restart实际HTTP非system五条role/content精确等于原四消息snapshot加新input，单success；JSONL22→117/diagnostics=[]、旧22条entry逐字段不变、boundary仍唯一。原boundary无runtimeCommit，按entry/snapshot核对，不借结果receipt证明replacement receipt。

普通Gateway自动保存同一registry completed/revision86/lastSeq85，公开runEvents seq1至85/nextSeq85，末两条assistant_block/turn_completed；监督另建FileRunRegistry独立读回ownerPid27373/同record/85events，原manualRecord:null。网络层普通turn为seq0至84/nonfinal加seq85/final completed，客户端仍只交付一次完成事件。控制组证明本次registry可用，不把普通新turn成功推为原maintenance公共查询/重放可用。

复读ManualCompactionController:103-117保存replacement及success后返回、SessionRouter:298-305释放maintenance后返回、GatewayManualCompactionCoordinator:33-51取结果后才yield、GatewayWsConnection:135-183转发与终帧调用。权威合同module-entity-contract:313-316要求已确认事实保留、committed/settled/drained分别核对；:508-513区分视图交付与业务保存。本轮按这些调用边read/partial登记：真实结果交付丢失没有删除已保存成功，但同源公共查询/重放仍缺，不能称原客户端已恢复确定结果。沿用A-COMPACT-001及D恢复/admission责任边，不新增B ID或改相邻台账；完整createLocalGateway/生产upgrade、unknown权威核对、业务drain与四场景/UNI/X共同验收仍未完成。

worker预期SIGKILL、恢复child/SSH exit0、finally删除临时目录，原重连及恢复网络入口均关闭。只写B文档，原六项open、13条M partial、X03 partial、X08 blocked及goal active保持；进程与文档收尾另列。

收尾验证：17份Markdown、85处本地链接、14个shell块zsh -n与14个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open通过，B路径git diff --check通过。ps核对27223/27236/27373无存活，19793已terminal；branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，原dirty清单保留。未写生产代码、测试或公共协议，无commit/push/deploy或memory写入；完整四场景/UNI/X共同验收未完成，goal active。

## X03 真实 summary 中 Router 主动 shutdown 与跨重启（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)以ADMISSION/GATEWAY_ENTRY/HEALTHY/CONTROL/RETRY_ENTRY/WS组合加B_COMPACT_GATEWAY_SHUTDOWN=1，不设置WS_DROP、WS_LOSE_RESULT或writer故障。首个真实Qwen summary delta检查三入口admission后，发起原SessionRouter.shutdown并保留Promise；callback不等待自身maintenance排空，允许summary继续返回。立即尝试新getOrCreate及原handle followup，实际分别报Session router is shut down与agent handle is draining，factoryCalls仍1/sessionCount0/shutdownDone=false。没有直接调用原handle.dispose或合成取消结果；原handle由实际Router/AgentFactoryProvider/AgentRegistry所有权链释放。

| 实际运行 | 首worker持久事实 | 独立恢复与普通Gateway对照 |
| --- | --- | --- |
| 正常signal：父28854/worker28875/恢复28902，会话62464 exit0 | summary真实HTTP一次到首delta后取消；started19/operation735af853-c6a6-4bb6-98d0-114ca915b3c9、failed20/error Manual compaction provider returned no durable replacement result、turn_result21/aborted/aborted_streaming，结果receiptd4532f13-0da8-41e4-8894-096e6d035370。JSONL21/diagnostics=[]、boundary0。 | 原16条history加input精确17消息HTTP，JSONL21→138、旧21条entry逐字段不变；新turnsuccess，同registry自动保存completed/revision108/107事件，监督独立读回一致。 |
| transport故意忽略signal：父29302/worker29319/恢复29367，会话26257 exit0 | shutdown后normal/emergency两次真实summary继续完成，随后aborted/error session_shutdown。started19/operation314122cc-655c-41dd-ac00-ea592b149420、failed20、aborted21，结果receipt895992aa-dbd9-492d-a223-e86057f6e32f；JSONL21/diagnostics=[]、boundary0。 | 实际HTTP精确17消息，JSONL21→164、旧entries不变；普通registry completed/revision134/133事件，公开及监督独立读回一致。 |
| 加强shutdown返回点核对，仍忽略signal：父29674/worker29720/恢复30133，会话16595 exit0 | 两次真实summary继续完成后，shutdown Promise的then回调立即独立读盘，handleState disposed、JSONL21/diagnostics=[]、唯一manual aborted终态sequence21/receiptaad1b0e7-0e4f-4230-b36f-82148676a4e0。started19/operation6366f175-314a-4e56-b002-8986328b3127、failed20/error session_shutdown，boundary0。 | 实际HTTP精确17消息，JSONL21→165、旧entries不变；普通registry completed/revision135/134事件，公开及监督独立读回一致。 |

首两组在客户端消费完流后才await已保存的shutdown Promise并检查disposed/entries，因此只直接证明那个观察时点。第三组特意在Promise实际resolve回调读盘，证明该组返回时原maintenance持久终态已经存在；没有用首两组的后验状态冒充精确返回点证据。三组后续DONE检查均为handle disposed、sessions0/inFlight0/pending0，原manual outcome aborted，原WebSocket客户端收到agent_status、text及turn_completed/aborted_streaming；服务端另生成final同终态，客户端不重复交付。终帧后才关闭socket/server，Router shutdown与网络资源关闭分别记录，没有让Router承担本探针loopback listener的所有权。

三组原manual的公开runGet仍空/runEvents RUN_NOT_FOUND。独立恢复先从实际WebSocket冷态查询并重试原runId，factory0/session_busy；完整原生resume/发布handle后原runId重试manual_compaction_failed/Turn already started，requests0、原21条entries不变，均无原aborted事件重放。普通continuation成功不改变原manual持久aborted、不把公共查询缺失解释成未保存终态。IGNORE_CANCEL只在summary transport省略signal，原handle/controller取消信号仍生效；不能据此声称默认provider忽略取消。三组均未保存replacement或重复摘要重试。

源码SessionRouter:421-452先isShutdown/清sessions，再等pending publication及eviction/provider/registry dispose；:487-515登记并等待eviction。AgentFactoryProvider:93-106通过registry.remove，AgentRegistry:84-98等待原handle.dispose及registration.dispose；AgentHandle:244-296先draining、取消maintenance，再等admissionTail/noActiveRun/queuedPump/onDispose才disposed。ManualCompactionController:118-131关闭deferred compaction并保存aborted。这些范围只按调用边read/partial，不把全部shutdown分支、并发publication失败、子运行树或生产provider资源验收列为通过。

此证据推进四场景主动卸载/替换、UNI-03/04/05/06/07/08与X03的真实维护收敛边；沿用D生命周期/恢复admission责任边，不新增B ID或改D台账。所测Router先停止装配并等待原maintenance持久终态及handle释放，不等于transport交付ack、完整资源树业务drain、默认命令持久重放或unknown权威核对。原B-M07-001/auto迟到pending B-X03-001、其余B问题及跨owner共同验收未关闭；13条M partial、X03 partial、X08 blocked、五P1/一P2 open及goal active保持。

三组B_REAL_COMPACTION_ASSERTIONS pass；原worker均在shutdown、终帧/查询与网络关闭后才按监督SIGKILL，恢复child/SSH exit0，finally删除临时目录。只更新B文档及复跑说明，无生产/测试/公共协议修改，无commit/push/deploy或memory写入；进程与文档收尾另列。

收尾检查：17份Markdown、86处本地链接、14个shell块zsh -n及14个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open通过，B路径git diff --check通过。ps核对28854/28875/28902/29302/29319/29367/29674/29720/30133均无存活，62464/26257/16595均terminal exit0；branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，原dirty清单保留。仅B文档写入，完整四场景/UNI/X共同验收未完成，goal active。

## X03 真实 summary 中 Router dirty 替换与只读 writer 游标（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)在ADMISSION/GATEWAY_ENTRY/HEALTHY/CONTROL/RETRY_ENTRY/WS组合加B_COMPACT_GATEWAY_REPLACE=1，与SHUTDOWN及两个断连开关互斥。首个真实Qwen summary delta完成三入口admission拒绝后，调用原Router.markSessionDirty，再异步调用原getOrCreate；callback不等待自身maintenance排空。实际Router/AgentFactoryProvider/AgentRegistry执行替换，探针注入的recreateSession使用原生resumeAgentSession、同一JSONL及新project storage创建新handle。没有直接dispose旧handle，也没有合成manual终态。

三组新handle创建点均为old active/new active、history16、磁盘19条/旧turn终态0/diagnostics=[]；随后old draining/new active、replacementDone=false/recreateCalls1。getOrCreate的resolve回调独立读盘时，old disposed/new active、history16、磁盘21条/diagnostics=[]，原manual唯一aborted终态已存在。新handle从未提交业务turn；原Gateway流消费完后await replacementPromise，再由Router.shutdown释放新handle，cleanup两handle均disposed。新handle构造早于旧maintenance持久终态，与调用方等待旧handle释放后才收到getOrCreate返回，是两个分别观察到的事实。

| 实际运行 | 原manual持久事实与真实summary | 独立重启及普通Gateway对照 |
| --- | --- | --- |
| 正常signal：父31336/worker31419/恢复31421，会话94603 exit0 | 一次真实summary HTTP到delta后取消；started19/operation1af173e1-f736-4123-a84a-552c6373d9d2，failed20/error Manual compaction provider returned no durable replacement result，aborted21/aborted_streaming，结果receiptf6e6e93a-27ec-4c10-b4b1-df83070f5554；boundary0。 | 实际HTTP精确17消息（原16history加input），JSONL21→155、旧21条entry逐字段不变；普通registry completed/revision125/lastSeq124、124events，监督独立查询一致，manualRecord:null。 |
| summary transport忽略signal：父31696/worker31732/恢复31788，会话38609 exit0 | normal/emergency两次真实summary在替换开始后继续完成；started19/operationdaec7c5f-95e6-4383-8f0e-29b807453c3d，failed20/error agent_removed:native-compaction-process-after，aborted21/receipt0c99f747-1576-4e34-8f9b-a89872e29b19；boundary0。 | 精确17消息HTTP，JSONL21→165、旧entries不变；普通registry completed/revision135/134events，独立查询一致，原manual仍空。 |
| 加强writer公开游标观察，仍忽略signal：父31982/worker32005/恢复32113，会话38577 exit0 | 两次真实summary继续完成；started19/operation40973300-6a32-4364-a3a2-f270daf81477，failed20/error agent_removed:native-compaction-process-after，aborted21/receiptc8d1c0d2-1c42-42da-9070-d956b47a2f11；boundary0。 | 精确17消息HTTP，JSONL21→131、旧entries不变；普通registry completed/revision101/100events，监督独立查询一致，原manual仍空。 |

第三组将显式replacementStorage传给原resumeAgentSession，语义与前两组由projectStorage配置创建原生storage相同。getOrCreate resolve回调调用公开events.snapshotState()：sequence19/lastEntryId ed62cbc1-a666-42ed-ab6b-6473033dfae0；同点磁盘尾为sequence21/entryId b342438e-7a2e-4f85-8e3c-1ec61c155510。此为新writer已恢复状态与旧writer后续终态落盘之间的只读差异，不是实际写入失败证据；本轮不让新handle写入，不宣称重复序号、数据损坏或生产重建故障，也不据此新增B问题ID。

源码调用边SessionRouter:110-196在dirty分支先agentFactory.replace、更新cached handle，再await previousDisposed；AgentFactoryProvider:64-89先factory创建新handle再registry.replace，AgentRegistry:63-81委派scope替换。resumeAgentSession:70-115先storage.restore/replay再创建新session；SessionRuntime:25-75,106-128从恢复时的log建立本地sequence/lastEntryId，snapshotState读取本地游标。上述范围登记read/partial，未覆盖替换期间并发getOrCreate、新handle写入或跨owner全部生命周期。

生产回调与本探针不同：createLocalGateway:823 → ProjectRuntimeRegistry:1489-1490 → ProjectSessionFactory:166-204；后者取previousSession.snapshotForRuntimeReload()，新storage.restore()后可能再以previous.transcriptWriterState恢复writer游标，并以previous.state及readResult.entries构造session。本轮只读这条生产调用链，没有执行该回调或完整production依赖装配。因此resume回调的游标差异不能直接外推生产行为；生产重建期间的snapshot时点、writer刷新及后续实际写入仍是四场景替换/UNI-03/04/05/07/X03待证项。

三组原客户端均收到三条事件及aborted_streaming终帧，网络关闭在终帧后，未制造断连。恢复冷态重试session_busy/factory0，完整原生resume后同runId重试manual_compaction_failed/Turn already started、模型请求0/原entries不变，原manual run查询仍空。普通新turn成功只证明独立重启从最终磁盘可继续，不证明替换handle写入合同、旧命令公共终态重放或unknown已核对。共享监督日志B_COMPACT_ROUTER_SHUTDOWN_DISK在本开关下也使用，仅表示最终磁盘快照；实际触发以REPLACEMENT_CREATED/WAITING/RESOLVED为准，不将其误记为shutdown触发。

三组B_REAL_COMPACTION_ASSERTIONS pass，worker均在替换cleanup/查询与socket关闭后才监督SIGKILL，恢复child/SSH exit0、finally删除临时目录。沿用D生命周期/恢复admission责任边，不改相邻台账，不新增B ID；原B-M16-001/B-M07-001及其余四项open，13条M partial、X03 partial、X08 blocked、UNI partial/blocked及goal active保持。只写B文档，未修改生产/测试/公共协议，无commit/push/deploy或memory写入；收尾校验另列。

收尾检查：17份Markdown、87处本地链接、14个shell块zsh -n及14个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open通过；B路径git diff --check通过。ps核对31336/31419/31421/31696/31732/31788/31982/32005/32113均无存活，94603/38609/38577均已terminal exit0。分支standalone_alpha1_clean_1009、HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1不变，既有dirty清单保留。本次只补B的README/coverage/issues/evidence及复跑说明，完整四场景/UNI/X共同验收未完成，goal active。

## X03 dirty 替换执行原 ProjectSessionFactory 方法与实际续写（2026-10-18）

[真实压缩命令](reproduce-real-compaction.md)增加GATEWAY_PROJECT_RECREATE：原Router的recreateSession回调调用原ProjectSessionFactory.recreateSession，不改写该方法；仅按现有tests/cli/project-session-factory.spec.ts:8-21方式注入prepare结果，以原sessionConfig/sessionDependencies和native storage供给依赖。原方法的previousSession.snapshotForRuntimeReload、storage.restore、events.restoreState(previous.transcriptWriterState)、createAgentSessionWithStorageAsync及composeDisposer均实际执行。prepare替身不执行ProjectSessionRuntimeBundle/ProjectRuntimeRegistry的项目代际、权限、工具、MCP完整装配，故是原生产方法加fixture依赖证据，不是完整生产Gateway验收。

只读对照会话11021 exit0，父35444/worker35574/恢复35813，叠加IGNORE_CANCEL使两次真实summary在替换开始后继续完成。原factory创建点writer sequence19/entry2bcbf40d-84a6-405c-9ea9-12812cf97fbe，state idle；旧handle draining时getOrCreate未返回；返回点旧disposed、新active、磁盘21/尾88bf481f-ba61-4e47-b561-b7f09da448fd，而新writer仍19。原manual operationdd30f24d-0af7-4e8b-80a2-d8fda548599c，failed20/error agent_removed:native-compaction-process-after，aborted21/receipt207a374c-0216-4473-a340-79cbb2567a74，boundary0。此组新handle不写；cleanup两handle disposed。独立恢复精确17消息HTTP，JSONL21→142/旧entries不变，普通registry completed/revision112/111events，监督查询一致/manualRecord:null；B_REAL_COMPACTION_ASSERTIONS pass。

随后GATEWAY_PROJECT_WRITE在getOrCreate返回后通过新handle.submit普通turn replacement-write，才释放新handle。首次观察会话86895的监督exit0，父36174/worker36274/恢复36327：新writer返回点19/磁盘21；真实HTTP返回B_REPLACEMENT_WRITE_OK，新turn唯一success，writer最终41，reader读43条/diagnostics=[]，其排序结果已出现两条sequence20及两条21。独立恢复36327 exit1，在ProjectSessionStorage.restore → SessionRuntime.restore → validateSessionEventLog抛sequence_not_increasing/received20 after20，未发新模型请求。监督当时仅记录结果并显示通用ASSERTIONS pass，该标记不是业务/恢复通过；之后将该分支改为专用OBSERVATION_ASSERTIONS并断言反例。此首轮未直接保存原始文件顺序/旧entries前缀对照，相关事实由加强组补验。

加强组首尝试会话98754 exit1，父36508/worker36584：原factory/旧maintenance释放已走到返回点，但新增raw读取缺worker的readFile导入，ReferenceError发生在新handle.submit前，未执行写入或独立恢复。finally记录worker exit1、SSH exit0并删除临时目录。仅在本Markdown的worker prelude补导入后复跑；不将该探针失败计为业务反例或恢复通过。

修正后加强组会话37185监督exit0，父37024/worker37094/恢复37376。原factory创建/替换返回的新writer均为sequence19/entry67c4d583-66d5-4dcf-85ad-83bef339ea13；返回点旧disposed/new active，磁盘尾21/entryb81f7087-c2a0-465d-9a7c-4715703e60b1。两次真实summary在替换开始后完整完成；随后新handle.submit真实HTTP返回B_REPLACEMENT_WRITE_OK、唯一success。raw JSONL旧21条前缀逐字段不变，43行/reader diagnostics=[]，新writer最终sequence41；原始文件位置19至23如下，未使用reader排序结果冒充追加顺序。

| 原始行 | 事实 | sequence / entryId | parent / receipt |
| --- | --- | --- | --- |
| 19 | 旧manual compaction_started | 19 / 67c4d583-66d5-4dcf-85ad-83bef339ea13 | parent b230484c-4009-4654-813f-ac2ab09646be |
| 20 | 旧manual compaction_failed | 20 / ea3c0412-7915-4516-b013-1073f90762d8 | parent为原19 |
| 21 | 旧manual turn_result aborted | 21 / b81f7087-c2a0-465d-9a7c-4715703e60b1 | parent为原20；receipt c65653e1-af0a-494d-9335-d8cda10430bf |
| 22 | 新replacement-write turn_started | 20 / bbc7efe7-33b6-4605-8219-db8d273b550c | parent回到原19 |
| 23 | 新replacement-write accepted_input | 21 / 106fa46d-726e-43f4-86c7-5a7d41048d24 | parent为新20；receipt c98c75d1-2868-4798-9cd9-677221922ac4 |

新turn_result在原始行42/sequence40，entryc416bd8a-960f-439a-b5ba-5a66d7b0bbf1/receipt6045100f-3ca7-428a-aaea-2d39e8c06535，随后metadata sequence41。成功结果与receipt存在不能证明全日志可恢复。独立child37376在正式resumeAgentSession → ProjectSessionStorage.restore:337-340 → SessionRuntime.restore:106-114 → validateSessionEventLog:26-45抛sequence_not_increasing/received20 after20，exit1、恢复HTTP0。原manual公共run仍空，冷态重试仍session_busy；没有恢复新turn或用删行/重排修复数据。监督专用B_PROJECT_WRITE_OBSERVATION_ASSERTIONS pass只断言旧前缀保留、实际success、raw重复序号和恢复拒绝四项反例事实；不是B_REAL_COMPACTION或业务验收通过。

机制边界：ProjectSessionFactory:170-190在旧维护完成前取previous snapshot并创建新storage/session；Router:150-167之后才等previousDisposed，未在返回前刷新新writer。SessionRuntime:59-69从本地sequence+1构造entry，:143-152只按本地状态验证/发布；JsonlSessionPersistence:20-40追加到同路径、队列属于各实例。TranscriptReader:49-84只做形状解析并按sequence/createdAt排序，不检查单调唯一性，所以diagnostics=[]不能证明事件日志有效。两组实际写入均未注入磁盘/ack失败或手动设置writer计数；仅summary transport故意忽略signal、factory prepare供给fixture依赖。普通turn经handle.submit而非Gateway入口，成功只归于该实际路径。

本结果补充[A-RESTORE-003及A-PERSIST-001](../A/issues.md)相关真实维护交错/双writer续写后果，沿用D生命周期/替换admission责任边；不修改A/D台账状态、不新增B重复ID，不声称完整ProjectRuntimeRegistry/createLocalGateway生产装配必现。上一节“未执行生产factory方法/未写入”的限制仍是当时三组事实，本节已补原方法及写入；prepare完整装配、generation并发、unknown结算与跨owner共同验收仍缺。13条M partial、X03 partial、X08 blocked、UNI partial/blocked及六项B open保持，目标active。

只读及两次写入观察均在新handle cleanup、原socket关闭后监督SIGKILL首worker；恢复child按各自exit0/exit1记录，SSH exit0，finally删除临时目录。加强失败轮worker自然exit1同样清理。仅更新B文档/其中复跑命令，未改生产代码、测试或公共协议，无commit/push/deploy或memory写入；收尾检查另列。

正常signal对照会话40005监督exit0，父37791/worker37820/恢复37838，不启用IGNORE_CANCEL。一次真实summary HTTP到delta后由实际替换所有权链取消，没有要求完整summary输出。原factory的新writer创建/返回点均sequence19/entryd0cb1780-cfcb-43bc-8fa9-41594e9ee7a0，旧handle disposed、磁盘21/尾6801eb02-ebeb-442e-b970-daa145712b33。新handle普通turn实际HTTP返回B_REPLACEMENT_WRITE_OK并唯一success；raw旧21行逐字段不变，总43行/reader diagnostics=[]。旧failed20/aborted21（receipt4b9ed409-fc92-47da-98b7-0f12bd0e90ab）后仍追加新turn_started20/entry86130aed-d25a-407e-9523-e155d8019757，parent回到原19；新accepted_input21/entry66b15ee6-c3a0-4754-98f4-611efb0a8222/receiptdf863aea-d7ae-4650-b037-860ec48ddae4。新success为sequence40/entry4454a68b-4bc1-4029-8fbd-aaf4bdebbe0c/receipt3c0dec02-8c96-4de8-b598-f55c196a23c8，末metadata41。独立恢复37838同样sequence_not_increasing/received20 after20、exit1/HTTP0；专用观察断言通过、worker预期SIGKILL/SSH exit0/临时目录清理。由此所测重建方法的重复序号后果不依赖summary transport故意忽略signal；仍保留prepare fixture/非完整生产装配限制及A/D原责任边，六项B open和全部partial/blocked状态不变。

收尾检查：17份Markdown、90处本地链接、14个shell块zsh -n及14个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open通过；B路径git diff --check通过。ps核对35444/35574/35813/36174/36274/36327/36508/36584/37024/37094/37376/37791/37820/37838均无存活；11021/86895/98754/37185/40005均terminal，业务恢复成功、观察通过及探针失败按上文分别保留。分支standalone_alpha1_clean_1009、HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1不变，既有dirty清单保留。只写B文档和复跑说明；完整四场景/UNI/X共同验收仍未完成，目标active。

## X03 完整 local Gateway 的公开维护 admission 与正常重建（2026-10-18）

新增[完整local Gateway命令](reproduce-local-gateway-compaction.md)。临时项目固定16条文本fixture历史，createLocalGateway真实装配ProjectRuntimeRegistry/ProjectSessionFactory/ProjectSessionRuntimeBundle、默认stdio AgentLoop/native storage。模型测试hook只包裹原createModelRuntime并在首个真实summary delta调用公开Gateway并发提交；所有生成文本来自Qwen3.5-27B HTTP，thinking关闭/输出上限512。没有替换factory.prepare、Router或storage，没有手工mark dirty或调用私有getOrCreate。用公开seedReadState加载原历史，再以公开/compact触发原manual维护；普通提交以SDK配置改变窗口，走原setSdkSessionConfig/markSessionDirty/getOrCreate重建。

首尝试会话78609 exit1，父40290/worker40297：包装器误读snapshot.model，使原createModelRuntime的capabilities查找在createSession的extendDependencies中TypeError，未发provider请求。按当前PilotConfigSnapshot类型改为snapshot.config.model后复跑；失败自然exit1/SSH exit0、临时目录清理，未计为maintenance或恢复通过。

首完整组会话43847 exit0，父40480/worker40525/恢复40618。summary HTTP200/18messages，首delta带SDK配置的during-maintenance提交返回SESSION_BUSY，调用前后JSONL19条逐字段不变、无该turn记录/无额外model.stream调用。manual实际compacted/12history items，单boundary9be352f5-a187-4206-82d6-9a4ffb3ab9c1/七消息snapshot，manual success22。维护后带相同配置提交after-maintenance返回B_LOCAL_AFTER_OK/单completed，raw22→44/原22行不变；正式storage.restore无diagnostics，raw序号1至44严格递增。首worker业务及local.dispose结束才写ready，监督再SIGKILL；独立createLocalGateway恢复后restart-local返回B_LOCAL_RESTART_OK/单completed，raw44→65、原44行不变、正式restore通过/序号1至65递增。该组未直接观测factory调用或精确比对HTTP历史，故补下一加强组，不把generation1误称session重建次数。

加强组会话18965 exit0，父41069/worker41105/恢复41233。在原registry.recreateSession外层仅计数并读snapshot，await原方法且原样返回，不替换prepare或结果。首delta公开并发提交仍SESSION_BUSY、JSONL19不变/modelCalls1。manual真实summary HTTP200/18messages后compacted，单boundary894899b3-d184-4921-b1de-3ba4b6e4b0b9/七消息snapshot，manual success22。随后维护外普通SDK配置提交实际触发recreateCalls1：旧snapshot writer sequence22/lastEntryId a2bf7f8c-52fd-4d90-a62e-2b14c9f57669，新handle相同writer游标，旧/新messages均7。真实普通HTTP200/9messages，非system八条与正式replay原七消息加新input逐项精确一致，返回B_LOCAL_AFTER_OK。raw22→44/原前缀不变，唯一普通success sequence43，正式storage.restore通过。另一次HTTP200/2messages不计入主流modelCalls；没有将模型调用次数等同全部HTTP次数。

独立恢复41233重新createLocalGateway/公开seedReadState，带SDK配置普通提交又真实调用原registry.recreateSession一次：新旧writer均sequence44/lastEntryId d9d1db83-cff8-4b1c-be42-c191a591518c，旧/新messages均9。实际HTTP200/11messages，非system十条精确等于正式replay九消息加新input；返回B_LOCAL_RESTART_OK/单completed，raw44→65/原44行不变，唯一restart success64、末metadata65。两进程各自另建正式storage.restore均无diagnostics，raw1至65严格递增；原boundary保持同entryId。主流modelCalls首worker2/恢复1，project model factory generations各1，不能以此替代已直接观测的session recreateCalls。

可达范围：SessionRouter:217-224的beginTurn同时检查inFlightTurns与inFlightMaintenance；InProcessGateway:1026-1085在beginTurn拒绝时先返回SESSION_BUSY，不执行setSdkSessionConfig/markSessionDirty或getOrCreate。维护结束后公开普通提交才按原配置变化mark dirty，createLocalGateway:820-824委派原registry/factory。这与上一节在summary callback内直接Router.markSessionDirty/getOrCreate的调用入口不同。此公开正常对照没有重现重复序号，不能把上一节方法/fixture反例泛化为普通公开提交必现，也不能据此关闭A-RESTORE-003/A-PERSIST-001的其他调用边、扩展/配置热变更或并发publication条件。四场景替换、UNI-03/04/05/07/08与X03仅推进所测入口证据，保持partial/blocked。

两完整组B_LOCAL_GATEWAY_ASSERTIONS pass；监督SIGKILL发生在首worker已local.dispose之后，属于独立进程重建/历史连续性，不是保存中崩溃或真实在途断连。恢复child/SSH exit0、finally清理临时目录；无工具副作用/权限交互/nsjail/部署验收。原六项B open、13条M partial、X03 partial、X08 blocked及目标active保持；仅B文档写入，未改生产/测试/公共协议，无commit/push/deploy或memory写入，收尾检查另列。

收尾检查：18份Markdown、92处本地链接、15个shell块zsh -n及15个内嵌Node程序node --check通过，行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open通过，B路径git diff --check通过。ps核对40290/40297/40480/40525/40618/41069/41105/41233均无存活；78609失败终态、43847/18965通过终态分别保留。分支standalone_alpha1_clean_1009、HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1不变、既有dirty清单保留；仅新增B复跑说明并更新B四份台账。完整四场景/UNI/X共同验收仍未完成，目标active。

## X03 完整 local Gateway 在真实 summary 中 dispose（2026-10-18）

[完整local Gateway命令](reproduce-local-gateway-compaction.md)加B_LOCAL_DISPOSE=1：仍执行实际registry/factory/runtime bundle/native context，首个真实summary delta先验证公开SDK配置提交SESSION_BUSY/JSONL19不变，再发起原local.dispose。callback保留Promise而不等待自身维护；其resolve回调直接独立读盘，要求唯一manual aborted/零replacement，原manual调用返回后才await同Promise。原Gateway命令、controller、Router结果不替换，没有直接handle.abort。原maintenance结束前disposeDone=false；首worker不再提交普通turn。

首组会话76963监督exit1，父42121/worker42165/恢复42226：关闭返回点实际已保存compaction_started19/operationc14a40b2-38b4-4062-bad6-c243c9ff0c80、compaction_completed20/status skipped、turn_result21/aborted/receiptce78a76c-fa51-4762-a646-e4298f4bbfc4，boundary0；恢复主HTTP200/18messages且普通turn成功。但探针取requests.at(-1)比对，恰好最后是附加2messages请求，因此精确历史断言失败、恢复child exit1。未把该轮称完整恢复通过；修正为本轮实际HTTP中必须恰有一份非system消息逐项等于replay加input，并保留主/附加HTTP清单，不以丢弃不匹配请求制造模型调用次数结论。另将ready后的无句柄pending Promise改为带interval保持进程，避免unsettled top-level await竞态；监督仍只在ready后SIGKILL。

正常signal完整组会话26485 exit0，父42682/worker42691/恢复42703。一次真实summary HTTP200/18messages到delta后取消，dispose resolve回调磁盘21条、唯一aborted21/receipt50986a0b-6262-494a-8285-4fd1b6029c92/entry0be3462f-b6be-4597-99a7-ed7b09c1c9cd；原operationac48fb85-ff15-4243-a878-cf08e3ecb9fe在19 started/20 completed skipped，boundary0。原client收到manual_compaction aborted、取消文本、turn_completed/aborted_streaming；recreateCalls0。独立Gateway恢复新旧writer21一致/messages16，实际主HTTP非system17条精确采用原16history加input，另有附加HTTP200/2messages，普通restart success43、raw21→44/原21行不变/序号递增、正式storage.restore无diagnostics。

首个IGNORE_CANCEL对照会话82824 exit0，父42841/worker42876/恢复42880：仅省略原ModelRuntime stream的signal，关闭仍持久aborted，operation8f73011f-b860-4148-a720-b300d8a4649b/started19、completed skipped20、aborted21/receipt7e65a327-f0a9-4a59-91ab-54550d1a7104/entry7eac976a-4065-447a-9761-16a88e3b2964、boundary0；恢复精确17消息/21→44/原前缀不变。但未出现B_LOCAL_STREAM_END，不能据此声称真实摘要迟到完整结束；上游可能停止消费被取消stream，此组只证明省略signal不足以构成完整迟到证据。

加强迟到组会话57846 exit0，父43309/worker43338/恢复43522：在模型包装器省略signal且dispose开始后继续消费真实响应、不再向已取消上游yield，controller/handle取消逻辑不变。实际summary HTTP200，B_LOCAL_STREAM_END deltas182/原options.signal.aborted=true/disposeDone=false，随后dispose Promise才resolve。此是明确transport/消费适配注入，不代表默认provider必然继续；其目的是证明所测关闭等待原调用返回。磁盘started19/operation5aac6cb4-f60d-4301-a9a8-b1d70c77d543、completed skipped20、aborted21/receipt88e3adbc-90de-4781-9199-eae95d228b39/entry28fb9ede-b238-4f19-af08-c04a02bdc6f0，boundary0。独立恢复原16history加input精确17消息、普通success43、raw21→44/前缀不变/正式restore通过，原manual仍aborted。

正常与迟到各组的completed/skipped是原native Context路径实际事实，不将其改写成先前fixture注入式探针的compaction_failed。原manual结果均aborted、零replacement，两者与maintenance bracket结算分别核对；不将completed字样等同摘要已保存、预算满足或B-X03-001 auto迟到pending已修复。主动dispose不等于网络断连；SIGKILL在原local.dispose/终态核对/ready之后，不称保存中崩溃。

进一步资源返回点组会话32851 exit0，父43654/worker43670/恢复43699，仍为明确消费适配的迟到组。真实summary正常消费结束deltas125/原signal.aborted=true/disposeDone=false；dispose resolve回调磁盘21条/唯一manual aborted21/receipt30a816ad-962a-4308-8453-8cf275b3f3f1/entry0e4941ba-de59-4cfe-b268-abc0c72d5188，operation7976f13f-ced3-4acb-b2dd-5e231c6412eb在19 started/20 completed skipped、boundary0。同一回调直接读原publishedRuntime：runtimeState disposed、sessionLeases0；公开registry.resolve(root)拒绝Project runtime registry is disposed。独立Gateway新旧writer21一致，实际主HTTP非system17消息精确采用原history加input，普通success43、raw21→44/原前缀不变、序号单调/正式restore通过。此组直接证明所测project generation的释放状态与lease归零，不外推旧retiring provider流、MCP后台任务、子孙资源树或Linux隔离释放。

调用链只读范围：LocalGatewayLifecycleBundle:30-87在Gateway.dispose和watcher关闭后依次等待subagent manager/providers、Router.shutdown、session MCP、project runtimes、session execution provider及telemetry，各disposeStep catch后warn；因此单凭Promise resolve不是全部步骤成功证明。本轮没有该类warning，并直接核对维护持久终态与project runtime状态。InProcessGateway:2002-2007只释放coordinators/interaction/permissionModes，Router shutdown实际取消maintenance；ProjectRuntimeRegistry:369-387、419-449、1359-1384负责disposed fence、runtime资源及session lease条件；ManualCompactionController:80-131取消检查后保存aborted。仅上述调用边read/partial，不将全部分支/失败清理或生产资源树列为通过。

本节正常组/省略signal组/加强消费组/资源核对组各有B_LOCAL_GATEWAY_ASSERTIONS pass，76963为已保留探针失败。首worker均在local.dispose及原manual终态后ready/SIGKILL，恢复child按上述exit记录、SSH exit0，临时目录finally删除。推进四场景主动卸载、UNI-03/04/05/06/07/08与X03的完整local装配局部证据；原公共manual查询/重放、unknown、auto迟到pending、并发generation/资源树及跨owner共同验收仍未关闭。13条M partial、X03 partial、X08 blocked、五P1/一P2 open与目标active保持；只写B文档，未改生产/测试/公共协议，无commit/push/deploy或memory写入。

## X03 完整local Gateway公开查询与重建后的同runId重试（2026-10-18）

[完整local Gateway命令](reproduce-local-gateway-compaction.md)新增B_LOCAL_QUERY_RETRY=1。全部查询及重试直接调用原Gateway；普通turn的registry accept/event persist由Gateway自动执行，探针不补接accept/append。原manual仍是16条fixture history、真实Qwen HTTP、native context/stdio loop及原ProjectRuntimeRegistry/ProjectSessionFactory装配。用同handle与SDK配置重建后的两次重试分别核对，不能把前者拒绝外推后者。

前置会话31410 exit1（runner45885/父45895/worker45906）在原“重试不得写入”断言失败，错误输出过长且未完整保留差异；未计通过。加输出点后的49709 exit1（runner46129/父46139/worker46154）明确观察原manual查询空、真实recreate旧/新writer22一致；after-maintenance成功后同manual runId真实HTTP200/9messages再次调用，raw44→48/模型1，第一新增为turn_started45。该轮在旧raw不变断言失败。62864 exit1（runner46883/父46893/worker46914）进一步确认重建前同handle重试raw22→22/模型0并报Turn already started；重建后仍44→48/模型1，但探针又过强要求新增turn_result，实际新增结果0而失败。三次前置失败保留，不作为恢复通过；均自然worker exit1、SSH exit0、finally删除临时目录。

完整反例会话59574监督exit0（runner47295/父47305/worker47382/恢复47510）。首summary实际HTTP200/18messages，首delta公开SDK配置提交SESSION_BUSY/JSONL19不变；manual成功、boundary8df930b8-618e-4ff9-9afa-308f43f72be5/七消息snapshot、success22。公开runGet(manual-local)空/runEvents RUN_NOT_FOUND；重建前同runId重试manual_compaction_failed/Turn manual-local has already started，raw22不变/模型0。公开after-maintenance带SDK配置执行真实recreate，旧/新writer22及lastEntry84c7755f-8543-413c-b91e-f0bd3f9bb324一致、旧/新messages7；普通HTTP非system八条逐项匹配replay加input，单success43、raw22→44。

再用同一原manual runId /compact，额外真实summary HTTP200/9messages、182 text deltas；新增领域事实如下，旧44条entry逐字段不变：

| sequence | 新增事实 |
| --- | --- |
| 45 | turn_started/manual-local，entry6aa397d1-0175-46e1-956f-9ebcbdfecad0 |
| 46 | compaction_started，operation273f9b11-2a7f-4b8a-acdd-5cad84689495 |
| 47 | 第二control_boundary/compact，entry4c0d7e97-722e-4880-8a49-471d8230aa53 |
| 48 | compaction_completed/status compacted，同新operation |

随后Gateway只输出manual_compaction_failed/Commit operation payload conflict，没有新turn_result。原manual success22与其原receipt保留；第二boundary是实际保存，不把错误返回称“未执行”。raw1至48严格递增，正式新storage.restore却抛duplicate_turn_start/Turn manual-local has already started。监督在原local.dispose/ready后才SIGKILL首worker；独立createLocalGateway恢复47510先查原manual仍空、冷态同runId重试session_busy/48→48/模型0，随后公开seedReadState加载原文件同样duplicate_turn_start、child自然exit1。因此未到loaded重试或新普通HTTP，反例supervisor的绿色只表示预期恢复失败被观测，不称业务恢复验收。

同一registry的普通after-maintenance自动保存completed/revision11/lastSeq10，公开runEvents10/nextSeq10，包含turn_completed；查询后manual依然空。这只能证明原进程普通registry控制组正常，不能用它覆盖原manual缺记录或领域文件恢复失败。最新加强复跑另核对独立恢复冷态仍可查询这条普通registry记录、模型/请求0，结果另列。

责任链：ProjectSessionFactory.recreateSession:166-204先storage.restore，再以previous.transcriptWriterState调用storage.events.restoreState；SessionRuntime:106-129前者恢复完整domain，后者即使sequence相同仍将domainState置空。SessionDomainValidation:115-117本应拒绝同turnId，重建后的空domain让第二turn_started通过。ManualCompactionController:103-117保存replacement/completed后再completeTurn；AgentSessionEventRecorder:479-491用manual-local:result提交终态，CommitReceipt:55-79从原writer记录查询到旧input，新payload冲突导致结果保存拒绝。既有receipt防止覆盖原结果，但不撤回已追加的第二started/boundary。这里只读这些调用范围，不修改生产路径，不把正常序号视为完整domain恢复。

此完整公开入口反例推进[A-RESTORE-003](../A/issues.md)的domain重置条件，区别于前段直接Router/fixture的stale writer重复sequence；不改A原台账/条件状态或新增B重复ID。此前正常公开重建不重试时的raw22→44→65通过仍保留，不能外推重试后日志可恢复。普通Gateway runRegistry能去重的证据也不能替代提前return的/compact分支。

独立dispose对照会话64375 exit0（runner47730/父47740/worker47748/恢复47757）。原local.dispose在首summary delta后发起；返回回调读盘21条/唯一manual aborted21、receipt80f886aa-3faf-490c-ae84-e7740636f875/entryd6482bc8-6bd0-40bb-a7c0-4c4a119806a6，operation088f02f9-49b3-4847-a3b3-68bc64b3c68a为started19/completed skipped20，boundary0；runtime disposed/sessionLeases0、registry拒resolve。原manual run查询空。独立Gateway冷态重试session_busy、公开seedReadState后重试manual_compaction_failed/Turn already started，两次raw21条逐字段不变/模型0；两态runGet仍空/runEvents RUN_NOT_FOUND。

该对照随后公开SDK普通提交真实recreate新旧writer21/messages16一致；主HTTP200/18messages、非system17条精确匹配原16history加input，附加HTTP200/2messages另列。普通restart-local单success43，raw21→44/原21行不变、序号递增、正式restore无diagnostics。默认registry自动completed/revision12/lastSeq11，公开11事件/nextSeq11含turn_completed，manual仍空；恢复child自然exit0、SSH exit0、首worker在dispose/ready后预期SIGKILL、临时目录删除。对照没有在恢复后再次提交原runId；不将其加载前拒绝外推到后续重建之后。

两组各推进所测卸载/替换、UNI-03/04/05/06/07/08与X03证据，公共manual终态重放、unknown权威核对、auto B-X03-001、资源树及跨owner共同验收仍缺。13条M partial、X03 partial、X08 blocked、五P1/一P2 open及目标active保持；只写B文档，无生产/测试/公共协议修改，无commit/push/deploy或memory写入。最新加强复跑及收尾检查另列。

加强反例会话54222监督exit0（runner47893/父47903/worker48033/恢复48394）再次观察同handle拒绝22→22/模型0；公开SDK配置重建新旧writer22/lastEntryf794a275-860f-4058-9803-e553b8b32d56一致，普通turnsuccess43/HTTP精确八消息。重建后同runId真实summary完整结束157 text deltas，新增turn_started45/entry2cd8bd70-3e39-4a3e-8ef1-0ef0732bb666、compaction_started46/operationa9c7481d-c21d-47ac-a163-c166c452675f、第二boundary47/entrye5711b03-3449-495a-b80a-a00193176bd7、completed compacted48，无新turn_result，Gateway报Commit operation payload conflict。raw1至48严格递增、旧44行不变；独立storage.restore明确code duplicate_turn_start。恢复48394冷态重试48→48/模型0，原manual查询空；同一公开Gateway读回普通after-maintenance completed/revision11/lastSeq10及10事件/nextSeq10，随后seedReadState加载仍code duplicate_turn_start/模型0/实际HTTP请求0、自然exit1。监督绿色仅为反例断言；首worker dispose/ready后SIGKILL、SSH exit0/finally删除临时目录。

收尾验证：18份Markdown、97处本地链接、15个shell块zsh -n及15个内嵌Node程序node --check通过，行尾空白/fence、首表13条模块read/partial、X08 read/blocked、五P1/一P2 open通过；首次状态计数误含后文调用边表得到20，限定首表后通过，不归生产失败。B路径git diff --check通过。ps核对本节全部runner/监督/worker/恢复及上一节42121/42165/42226/42682/42691/42703/42841/42876/42880/43309/43338/43522/43654/43670/43699均无存活，全部执行会话已terminal；失败、反例预期exit1及对照success分别保留。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，既有dirty清单保留。只更新B四份台账及其复跑说明，无生产/测试/公共协议修改，无commit/push/deploy或memory写入；完整四场景/UNI/X共同验收未完成，目标保持active。

## X03 完整local Gateway真实WebSocket在途断连（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)加B_LOCAL_WS_DROP=1/B_LOCAL_QUERY_RETRY=1，用临时loopback WebSocketServer适配实际GatewayWsConnection，原GatewayWsClient/RemoteGateway调用完整createLocalGateway；session factory、ProjectRuntimeRegistry、RuntimeBundle、native context/JSONL、默认stdio Loop及manual controller保持原实现。首个真实Qwen summary delta在本地原Gateway完成SDK并发admission拒绝后，关闭原WebSocket client。该并发拒绝是本地公开调用，原manual、重连query/retry及恢复query/seed/普通turn走实际网络；不把loopback adapter称生产HTTP upgrade。

首尝试会话41260 exit1（runner49770/父49780/worker49806）。探针将并发admission也放在同socket，终帧Promise被该SESSION_BUSY请求先resolve，原manual尚未落终态就读盘，results0导致断言失败。该轮已握手/真实summary HTTP200，但不计取消或恢复通过。修正为并发admission仍走本地原Gateway，终帧等待只匹配原manual runId，不再按任意请求final判断maintenance完成。失败自然worker exit1、SSH exit0、finally删除临时目录；没有据此修改生产代码或将探针竞态归产品问题。

| 实际运行 | 原manual持久事实 | 独立Gateway恢复 |
| --- | --- | --- |
| 正常signal：会话43487 exit0，runner49903/父49913/worker49921/恢复50030 | 实际summary HTTP200/18messages，首delta后socket真实关闭、client事件0。started19/operation02c19f21-aab9-4954-a8b1-c2b23170276d、completed20/status skipped、aborted21/aborted_streaming；receipt d14fd78b-a0e7-4c49-8da5-f91d79b045f7、entry fc8cacbb-e340-4e96-8240-d207e87d8856，boundary0。 | 主HTTP200/18messages，非system17条role/content精确等于原16history加input，另有附加HTTP200/2messages；新turnsuccess43，raw21→44/旧21行不变/序号递增/正式restore无diagnostics。 |
| 强制迟到消费：会话46100 exit0，runner50134/父50144/worker50150/恢复50176 | 包装器明确省略stream signal且断连后继续消费真实响应、不向已取消上游yield；STREAM_END146 text deltas/原signal.aborted=true。started19/operation74fc7ff9-c3d9-4c60-a452-379d1b6be0e5、completed skipped20、aborted21；receipt9a209e3a-faf2-4335-b634-d101898ead25、entryd1be2eb3-4d34-4b30-857c-d9689080d777，boundary0。 | 同样主HTTP非system17消息精确匹配原history加input，另有附加2messages请求；新turnsuccess43、raw21→44/原前缀不变/正式restore通过。 |

两组原client均异常Gateway WebSocket closed、交付manual事件0；服务端在原请求结束后生成seq0 agent_status、seq1 assistant_text_delta、seq2 turn_completed aborted_streaming及seq3/final同完成事件，全部sent=false。sent仅表示适配器当时socket.readyState是否OPEN且调用send，不是客户端ack；本次四帧均未调用send，不能以终帧已生成为原客户端终态已恢复。正常signal组没有STREAM_END，不声称远端计算停止或完整消费；迟到组146 deltas为显式适配注入，不称默认provider必然忽略signal。

在所测服务端原manual终帧生成后的独立读盘点，两组均唯一aborted/零replacement；原publishedRuntime仍active、sessionLeases1。这是session maintenance取消收敛、project仍被原Gateway持有的事实，不是整个local Gateway的dispose返回或资源树归零。之后另关闭原loopback listener、建立新连接查询；最后才关闭所有连接/listener并调用原local.dispose。监督SIGKILL发生在业务结算、查询和local.dispose/ready之后，不是取消保存中杀进程。

原宿主新连接握手binding generation2，公开manual runGet空/runEvents RUN_NOT_FOUND；原runId /compact映射manual_compaction_failed/Turn manual-local has already started，raw21→21逐字段不变、modelCalls增量0。独立进程重新createLocalGateway后实际WebSocket冷态原run查询仍空、重试session_busy/raw21不变/模型0；公开seedReadState完整加载后再查仍空，再试manual_compaction_failed/raw21不变/模型0。拒绝重试没有重放原aborted事件，不以没有第二summary称原命令可恢复或全域幂等。之前SDK重建后可再次执行的反例仍保留，两组均未在恢复普通turn的重建之后再试原runId。

随后同一恢复WebSocket普通restart-local带SDK配置触发原factory重建，新旧writer21/原lastEntry一致、messages16；实际provider请求精确采用原历史且单success。Gateway自动保存同registry completed/revision12/lastSeq11，公开runEvents11/nextSeq11，末assistant_block/turn_completed；网络生成seq0至10非final及seq11/final，客户端只交付单完成事件。原manual仍runGet空/runEvents RUN_NOT_FOUND。两组控制查询均经原RemoteGateway，无探针registry accept/append；普通新turn成功不代替原maintenance公共结果恢复。

只读调用范围：GatewayWsConnection.ts:1-205的握手/请求/close/abort/终帧，InProcessGateway.ts:645-674,1934-1967的interaction disconnect和abortTurn，GatewayInteractionCoordinator.ts:72-103的preserveTurn条件，SessionRouter.ts:240-261委派abort，AgentHandle.ts:155-188维护signal及abort，createLocalGateway.ts:1480-1507原gateway/registry/lifecycle发布。无pending permission/elicitation，不验收交互preserveTurn、生产HTTP upgrade、跨host网络或全部关闭分支；范围按read/partial登记。native completed/skipped与原manual aborted分别保留，不改写为fixture探针compaction_failed，也不将该manual闭合套到auto迟到pending B-X03-001。

两组B_LOCAL_GATEWAY_ASSERTIONS pass，恢复child/SSH exit0、首worker预期SIGKILL、全部loopback listener/连接及临时目录清理。推进真实运行断连、独立恢复、UNI-03/05/06/08与X03完整local装配证据；公共manual重放/unknown核对、auto pending、插件重入、四场景资源树与跨owner共同验收仍缺。13条M partial、X03 partial、X08 blocked、五P1/一P2 open及目标active保持；只更新B文档，无生产/测试/公共协议修改、commit/push/deploy或memory写入，收尾检查另列。

收尾检查：18份Markdown、98处本地链接、15个shell块zsh -n与15个内嵌Node程序node --check通过，行尾空白/fence、首表13条模块read/partial、X08 read/blocked、五P1/一P2 open通过，B路径git diff --check通过。ps核对49770/49780/49806/49903/49913/49921/50030/50134/50144/50150/50176均无存活；41260失败终态、43487/46100通过终态分别记录。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，既有dirty清单保留。仅更新B四份台账及复跑说明，无生产/测试/公共协议修改或提交发布；完整目标未验收，保持active。

## X03 完整local Gateway保存成功后结果交付丢失（2026-10-18）

[完整local Gateway命令](reproduce-local-gateway-compaction.md)加B_LOCAL_WS_LOSE_RESULT=1/B_LOCAL_QUERY_RETRY=1，替代WS_DROP/DISPOSE，不启用IGNORE_CANCEL。真实createLocalGateway及原registry/factory/runtime bundle/native context/JSONL/stdio Loop均不替换；模型hook包裹原ModelRuntime，在首真实summary delta验证本地公开SDK并发提交SESSION_BUSY/原19行不变。loopback WebSocket适配器在原GatewayWsConnection尝试发送原manual首个agent_status事件时terminate真实socket，不包装writer、不抛commit unknown、不伪造controller结果。

会话58138监督exit0（runner51105/父51115/worker51174/恢复51268），B_LOCAL_GATEWAY_ASSERTIONS pass。实际Qwen summary HTTP200/18messages，完整STREAM_END146 text deltas/aborted=false；JSONL22条：started19/operationcf577511-557f-454e-b87e-6f3ec75057bc，单boundary20/entry6c51cf5f-f618-4dd6-ab13-ac1c77394965/七消息snapshot，completed21/status compacted/tier full/compactionIdbde993a7-69b0-46c3-8ffc-4fe21990f2dc，原manual success22/entry9c4b893b-0c51-4ef7-98c0-e4e1a913c39b/结果receiptfd20c675-ebdd-4345-824d-8ace9d783011。原boundary.runtimeCommit为null，按entry/snapshot核对，不借结果receipt证明replacement receipt、预算满足或unknown结算。

首结果事件send前socket.terminate，readyState2；原client异常Gateway WebSocket closed、交付manual事件0。服务端生成seq0 agent_status、seq1 assistant_text_delta、seq2 turn_completed completed、seq3/final completed，4帧全部sent=false。sent仅表示当时socket OPEN且适配器调用send，不表示接收ack；本次均未调用send，server生成终帧不等于原客户端得到确定结果。读盘点原publishedRuntime仍active/sessionLeases1；网络结果丢失没有删除已保存success，也不等于整个Gateway卸载。

原宿主重连新binding generation2，公开runGet(manual-local)空/runEvents RUN_NOT_FOUND；同runId /compact返回manual_compaction_failed/Turn manual-local has already started，raw22→22逐字段不变/模型0。重连只收到重试error及终帧，没有原compacted/completed重放。首worker在结果事实/重试/正式storage.restore通过、网络关闭及原local.dispose完成后ready，监督随后SIGKILL，不是在保存中杀宿主。

独立createLocalGateway恢复51268先经实际WebSocket冷态查询原manual仍空，原runId重试session_busy/raw22不变/模型0；公开seedReadState加载原生storage后再次查询仍空，重试manual_compaction_failed/raw22不变/模型0。没有重跑summary或改写原success，也没有重放原成功终态。随后实际网络普通restart-local带SDK配置执行原factory.recreateSession，新旧writer22/lastEntry9c4b893b-0c51-4ef7-98c0-e4e1a913c39b一致，旧/新messages7。

恢复主HTTP200/9messages，非system八条role/content精确等于正式replay原七消息snapshot加新input；另有附加HTTP200/2messages。单普通success44，raw22→45/旧22行逐字段不变/序号1至45递增、正式storage.restore无diagnostics，原boundary保持同entryId。默认Gateway自动保存同registry completed/revision12/lastSeq11，公开runEvents11/nextSeq11包含turn_completed；网络seq0至10/nonfinal加seq11/final，客户端单完成事件。原manual仍查询空，普通turn控制组不能替代原命令公共终态恢复。未在恢复普通turn重建后再重试原runId，SDK重建后重复执行的既有反例保持。

只读复核ManualCompactionController.ts:98-133先persistReplacement/completeTurn再返回compacted，SessionRouter.ts:270-313在finally释放maintenance后返回，GatewayManualCompactionCoordinator.ts:24-64等待Router结果后才yield首事件；与已读GatewayWsConnection转发/终帧调用边共同确认触发点在业务保存后。仅登记这些范围read/partial，不外推整个协议、交互重连、生产HTTP upgrade、unknown权威核对或资源树。沿用A-COMPACT-001及既有恢复/admission责任边，不新增B ID或修改相邻台账。

首worker预期SIGKILL、恢复child/SSH exit0；原连接、重连、恢复连接及loopback listener均关闭，finally删除临时目录。推进X03、UNI-03/05/06/08与四场景运行断连/替换的完整local装配证据；公共manual终态重放、auto迟到pending、未知核对及跨owner共同验收仍缺。13条M partial、X03 partial、X08 blocked、五P1/一P2 open及目标active保持；仅B文档写入，无生产/测试/公共协议修改、commit/push/deploy或memory写入，收尾检查另列。

收尾检查：18份Markdown、99处本地链接、15个shell块zsh -n及15个内嵌Node程序node --check通过；行尾空白/fence、首表13条模块read/partial、X08 read/blocked、五P1/一P2 open通过，B路径git diff --check通过。ps核对51105/51115/51174/51268均无存活，58138已terminal exit0。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，既有dirty清单保留；只更新B四份台账及复跑说明，完整四场景/UNI/X共同验收未完成，目标保持active。

## 完整local普通turn主动dispose、stdio退出与原终态重放（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)加B_LOCAL_ORDINARY=1/B_LOCAL_DISPOSE=1，不启用QUERY_RETRY/WebSocket开关。原16条fixture history/真实createLocalGateway装配不变；公开普通submitTurn使用SDK大窗口触发原factory重建，避免auto summary，真实Qwen请求要求输出1至100数字，首text delta发起原local.dispose。callback不await自身关闭，保留Promise；resolve回调直接独立读JSONL、查询原Gateway registry、读publishedRuntime及检查先前通过ps父子关系观测到的stdio CLI进程PID。没有替换AgentLoop/stdio connection/Router结果或手动kill sidecar。

首组45975监督exit0（runner52430/父52440/worker52530/stdio52538/恢复52564）：原factory旧/新writer17一致，主HTTP200/18messages且另有附加HTTP200/2messages。dispose resolve回调查到raw34、operation cancelled31、唯一aborted33/receiptf77530ad-03ae-4f11-9cca-a13f59497de2/entryb780e4c1-a1c9-4c4d-9a2e-4f5b07561038，project disposed/lease0、stdio52538不存在。原Gateway runGet为aborted/revision6/lastSeq5。恢复同ID重试漏带原timeoutMs60000，实际conflict/different request material，raw34不变/模型0；只证明冲突拒绝，不计同请求终态重放。随后新turnHTTP非system18消息精确匹配replay加input，raw34→55/旧前缀不变/restore通过。原输出formatter只保留events数组中的完成事件，不能从其显示的一项推断runEvents总数；下一正常signal加强组输出明确eventCount及全类型列表。

加强组保留原timeoutMs60000和其他请求材料，要求dispose resolve时唯一aborted/单cancelled operation、所观察stdio PID不存在、project disposed/lease0及原registry aborted/含aborted_streaming完成事件；独立恢复同请求重放也必须有原完成事件，raw前后逐字段不变/模型调用0。

| 实际运行 | dispose resolve返回点 | 独立Gateway恢复/同请求重试及新turn |
| --- | --- | --- |
| 正常signal加强：72922 exit0，runner53222/父53232/worker53247/stdio53255/恢复53397 | 主HTTP200/18messages；operation cancelled30，唯一aborted32/receipt3464b623-612f-4335-beb9-bb6de1d28180/entryce244450-0d7f-4cb7-8838-79c8b1354366，raw33。stdio53255已不存在、project disposed/lease0。原registry aborted/revision6/lastSeq5，eventCount5/seq1至5为turn_started、input_accepted、model_request_started、model_selection_changed、turn_completed aborted_streaming。 | 同registry原record/5events读回一致；同请求重放原aborted_streaming，raw33→33/模型0。新旧writer33/messages17一致，实际主HTTP200/19messages、非system18消息精确匹配正式replay加input，另有附加HTTP200/2messages；新success54/raw33→55/旧33行不变、序号单调/restore无diagnostics。 |
| 显式迟到消费：49152 exit0，runner52680/父52690/worker52700/stdio52725/恢复52817 | stream包装器省略signal且dispose后继续消费、不向已取消上游yield；STREAM_END290 text deltas/原signal aborted=true/disposeDone=false。operation cancelled29，唯一aborted31/receipt69cc82d9-ffb9-4685-bf23-6dc6f1693e13/entry80ded1f4-4609-4c2c-9f34-b9b87c9f5ea0，raw32。stdio52725不存在、project disposed/lease0；registry aborted/revision6/lastSeq5。 | 同请求重放原aborted_streaming、raw32不变/模型0。新旧writer32/messages17一致，主HTTP200/19messages、非system18消息精确匹配replay加input，另有附加HTTP200/2messages；success53/raw32→54/旧32行不变/restore无diagnostics。 |

迟到组继续消费为明确适配注入，不声称默认provider忽略取消。正常signal组未出现STREAM_END，不证明远端计算已停止；它证明所测本地原调用、领域终态及stdio进程在关闭返回点的状态。两加强组出现session-title generation skipped(provider_error):session_shutdown，为辅助标题任务取消信息，不抹除或改写为主provider失败；实际HTTP清单与主流modelCalls分别记录。

旧turn原accepted input保留，因此恢复新请求18条非system消息为原16history、旧取消turn用户输入、新输入；两组均未保存迟到assistant正文或compact boundary，不称回滚已接受输入。原operation cancelled和宿主aborted一致，结果receipt保持原ID；旧registry原aborted可查询且同请求重放与先前manual run查询空形成控制对照。未用新turnsuccess代替原终态；本组只通过进程内公开Gateway查询/重试，没有声明网络交付ack。

实际调用范围：LocalGatewayLifecycleBundle.ts:30-94同步Gateway.dispose及watcher停止后依次等待Router/registry/provider/telemetry且每步catch/warn；SessionRouter.ts:421-454关闭接单/等待pending publication及provider/agents；AgentHandle.ts:244-300先draining、abort、等active run再onDispose。agentLoopSidecarClient.ts:385-444的finally关闭原protocol/connection并dispose dispatcher/extension；StdioAgentLoopSidecarConnection.ts:65-145拥有spawn child及closeChild的stdin关闭、限时等待、SIGTERM/SIGKILL升级和最终exit等待。只登记这些调用边read/partial，未从PID消失反推具体使用了哪一级signal。probe只观测命令匹配pilotdeck-agent-loop的已有后代PID，不是系统全部资源或完整后代树枚举验收。

原worker均在dispose、终态查询、正式restore及ready后才由监督SIGKILL；恢复child/SSH exit0、临时目录finally删除，stdio进程由原生命周期关闭。两加强组B_LOCAL_GATEWAY_ASSERTIONS pass；45975同请求材料不一致的限制保留。README四场景与UNI-03/07主表同步普通流释放证据及上一轮公开SDK重建后domain重置反例，避免主表继续称该入口一概正常。沿用A/D既有责任边，不新增B ID或修改相邻台账。

本轮推进主动卸载/独立恢复、UNI-03/04/05/06/07/08及X02/X04局部执行/取消边；没有工具副作用、子运行/MCP/权限交互、Linux/nsjail或retiring provider资源验收，X08/全部资源树与跨owner共同验收仍未完成。13条M partial、X03 partial、X08 blocked、五P1/一P2 open及目标active保持；只写B四份台账与复跑说明，无生产/测试/公共协议修改、commit/push/deploy或memory写入，收尾检查另列。

收尾检查：18份Markdown、101处本地链接、15个shell块zsh -n与15个内嵌Node程序node --check通过，行尾空白/fence、首表13条模块read/partial、X08 read/blocked、五P1/一P2 open通过，B路径git diff --check通过。ps核对52430/52440/52530/52538/52564/52680/52690/52700/52725/52817/53222/53232/53247/53255/53397均无存活，45975/49152/72922均已terminal exit0且各自证据限制保留。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，原dirty清单保留；未修改生产代码/测试/公共协议，无提交发布，完整目标保持active。

## 完整local普通turn真实WebSocket断连、取消与持久重放（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)加B_LOCAL_ORDINARY=1/B_LOCAL_WS_DROP=1，不启用DISPOSE/QUERY_RETRY/WS_LOSE_RESULT；可加B_LOCAL_IGNORE_CANCEL=1作显式迟到消费对照。原createLocalGateway、registry/factory/runtime bundle、native JSONL/default stdio Loop不替换，原RemoteGateway通过loopback WebSocket适配实际GatewayWsConnection。普通submitTurn以SDK大窗口避免auto summary，真实Qwen首text delta先观察stdio后代PID，再关闭原client；等待匹配ordinary-dispose的服务端终帧生成后独立读盘、查原run及runtime状态。不是生产HTTP upgrade、pending permission/elicitation或工具副作用实验。

| 实际运行 | 断连结算点持久事实与资源 | 独立Gateway恢复及新turn |
| --- | --- | --- |
| 正常signal：20593监督exit0，runner54311/父54321/worker54340/stdio54345/恢复54364 | 原factory旧/新writer17、messages16；主HTTP200/18messages。raw32，operation cancelled29，唯一aborted31/receipt32121879-82d0-4c89-a043-0a78ecbad242/entry99c490b4-ca02-45c5-898a-02b1c35bc028；module instance pilotdeck-agent-loop-instance-4hthn2vz7y4。stdio54345已不存在、runtime active/lease1。 | 同请求重试raw32不变/模型0；重建writer32/messages17。主HTTP200/19messages、非system18条精确匹配replay加新input，附加HTTP200/2messages另列；raw32→54、单success53、旧32行不变、正式restore无diagnostics。 |
| 显式迟到消费：9363监督exit0，runner54550/父54560/worker54602/stdio54607/恢复54714 | 原factory旧/新writer17、messages16；主HTTP200/18messages、附加HTTP200/2messages。STREAM_END290 text deltas、原signal.aborted=true/disposeDone=false。raw33，operation cancelled30，唯一aborted32/receipte4516320-81f9-4342-a4e7-eb3c8fe7911b/entry662d5832-73e5-46f6-a5dc-c0f9fa8bde93；instance pilotdeck-agent-loop-instance-jiqv15u3a3c。stdio54607已不存在、runtime active/lease1。 | 同请求重试raw33不变/模型0；重建writer33/messages17。主HTTP200/19messages、非system18条精确匹配replay加新input，恢复未记录附加请求；raw33→54、单success53、旧33行不变、序号递增、正式restore无diagnostics。 |

两组原socket生成seq0至3四个启动帧turn_started/input_accepted/model_request_started/model_selection_changed且sent=true；关闭后seq4/nonfinal与seq5/final均为turn_completed/aborted_streaming、sent=false。sent仅表示适配器在socket OPEN时调用send，不是客户端ack。正常组旧formatter过滤events数组，只显示错误/完成，不能据events:[]称client零事件；迟到组新增明确clientEventCount4/上述四类启动事件，原client报Gateway WebSocket closed且无完成事件。服务端终帧已生成与原客户端收到终态分别核对。

两组原宿主重连binding generation2，经原RemoteGateway查询aborted/revision6/lastSeq5及seq1至5五条持久事件；原请求包含timeoutMs60000及全部相同材料，重试重放aborted_streaming完成事件，JSONL逐字段不变/模型调用增量0。独立createLocalGateway也通过实际WebSocket读回原记录/事件并同请求重放，无新日志/模型调用。最新迟到组加强断言：原宿主与独立恢复各自重试前后完整record/events/nextSeq相等，不只比终态或计数。正常组此前已核对终态、5事件与无写入/模型调用，未追溯声称执行了新增完整对象断言。

恢复新turn18条非system消息为原16条history、旧取消turn的accepted input、新input；没有回滚已接受输入，未保存迟到assistant正文。正常组没有STREAM_END，不能证明远端计算停止；迟到组明确省略provider signal、在断连后消费剩余真实流而不向取消上游yield，290 deltas仅为人工控制行为，不称默认provider必然忽略取消。正常组session-title generation skipped(provider_error):aborted是辅助标题任务日志，主HTTP200及领域aborted分别保留。

只读GatewayWsConnection.ts:47-65的close→disconnectInteraction→非preserveTurn时abortTurn，RunRegistry.ts:211-233的同材料原记录返回/不同材料冲突及242-258的aborted_streaming映射aborted，InProcessGateway.ts:877-918的普通registry accept/duplicate事件重放并return。结合既有stdio finally关闭调用边，所测连接取消后Loop终态及stdio退出，而project仍active/lease1；这不是local.dispose返回或全资源树归零。所有连接/listener关闭、local.dispose和ready都在结算/重试查询后，监督随后SIGKILL首worker，不是在保存中杀进程。以上调用范围登记read/partial。

两组B_LOCAL_GATEWAY_ASSERTIONS pass，恢复child/SSH exit0、临时目录finally删除；普通持久重放与manual缺记录/重建domain重置反例分别保留。仅推进四场景运行断连及UNI-03/05/06/07/08局部证据，无工具/子运行/MCP/权限交互、Linux/nsjail、unknown权威核对或共同验收。13条M partial、X03 partial、X08 blocked、五P1/一P2 open及目标active保持；只写B四份台账与复跑说明，无生产/测试/公共协议修改、commit/push/deploy或memory写入，收尾检查另列。

收尾检查：18份Markdown、102处本地链接、15个shell块zsh -n与15个内嵌Node程序node --check通过，行尾空白/fence、首表13条模块read/partial、X08 read/blocked、五P1/一P2 open通过，B路径git diff --check通过。ps核对54311/54321/54340/54345/54364/54550/54560/54602/54607/54714均无存活；20593/9363均已terminal exit0，无待完成执行会话。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，前后git status短清单一致、既有dirty工作保留。只更新B四份台账及复跑说明，无生产/测试/公共协议修改或提交发布；完整四场景/UNI/X共同验收未完成，目标保持active。

## 完整local普通turn成功后完成帧丢失与跨重启重放（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)新增B_LOCAL_ORDINARY=1/B_LOCAL_WS_LOSE_RESULT=1，不启用DISPOSE/WS_DROP/IGNORE_CANCEL/QUERY_RETRY。原createLocalGateway、factory/runtime bundle/native JSONL/stdio Loop及真实Qwen保持；首text delta只观察stdio后代PID，不取消模型。实际GatewayWsConnection发送原ordinary-dispose的第一个turn_completed前，loopback适配器terminate真实socket。无writer包装、typed commit unknown或业务结果替换；普通runId沿用ordinary-dispose仅是探针固定ID，不表示本组执行了dispose触发。

首轮36086监督exit0（runner57175/父57192/worker57210/stdio57219/恢复57596）：真实主HTTP200/18messages、附加HTTP200/2messages，STREAM_END291 deltas/aborted=false。clientEventCount296且无完成事件；raw326、operation completed323、唯一success325/receiptf77089d3-999b-48cb-8371-e23bc1a30aa5/entrydfa1e905-387f-4f79-85c5-ba0acbcd289f，stdio57219退出、project active/lease1。B_LOCAL_GATEWAY_ASSERTIONS pass、恢复/SSH exit0，但逐帧输出过长，持久化工具日志中段被截断；仅引用可读事实及总断言，不补猜不可读的恢复细节，随后压缩formatter重跑。

两次加强失败分别保留：6728监督exit1（runner58354/父58365/worker58376）及77416监督exit1（runner58839/父58849/worker58874）。两次SDK重建writer17/messages16、主HTTP200/18messages及附加HTTP200/2messages，但model stream text delta0、aborted=false，未观察stdio PID/未执行预定terminate。原socket最终8帧均sent=true、seq7/final为error/result_unknown；77416明确client7事件/text delta0、没有收集到error或turn_completed。探针预期WebSocket closed实际为空而断言失败，没有恢复child。这两轮不是成功后的结果丢失证据，HTTP200也不证明成功生成；未保存足够原始provider事件以定位零正文/unknown原因，不归因为基础设施或某B问题。worker自然exit1、SSH exit0、finally清理临时目录。随后只增加provider事件计数、客户端摘要与未触发读盘诊断，不改变生产逻辑或放宽通过条件。

最终加强47269监督exit0（runner59504/父59514/worker59633/stdio59638/恢复59776），B_LOCAL_GATEWAY_ASSERTIONS pass。原factory新旧writer17/lastEntry6dd01175-41b7-49e7-a35d-43977bf8b8c5一致，messages16；真实主HTTP200/18messages、附加HTTP200/2messages。STREAM_END的事件计数为request_started1/message_start1/text_delta291/message_end1，aborted=false/disposeDone=false。原client明确296事件：4个启动事件、291个assistant_text_delta、1个assistant_block，无error/turn_completed，随后Gateway WebSocket closed。

原socket总298帧，seq0至295调用send；seq296/nonfinal及seq297/final都是turn_completed/completed且sent=false，terminate触发时readyState2。sent=true只是socket OPEN时适配器调用send，不是网络ack；本轮client计数另证实际交付296个非终态事件。业务已保存成功与客户端没有收到完成事件分别判定，没有用socket异常回写为aborted。

结算点raw326，operation ordinary-dispose为completed323/binding moduleInstanceId pilotdeck-agent-loop-instance-yqshv69gqd、connectionGeneration pilotdeck-agent-loop-instance-yqshv69gqd-fbq3l6khy3f-t0oz4in52gl；原唯一success325、entryf70dbd80-0d8b-4ba8-bfe0-08141a5dc946/receipt301785ec-5fce-403f-80a9-ec2a4b87191c。已观察stdio59638不存在，project runtime仍active/sessionLeases1；原生storage.restore326/diagnostics[]，无compact boundary。stdio退出不等于整个Gateway释放或全部后代树验收。

原宿主重连binding generation2，经原RemoteGateway查询completed/revision298/lastSeq297，runEvents297/nextSeq297，末事件seq297 turn_completed/completed。相同runId、message、SDK config及timeoutMs60000重试只重放原持久事件，client获得completed；完整record/events重试前后deepEqual、raw326逐字段不变、模型调用增量0。重放连接298帧均sent=true，client终态断言独立通过，未把send标记冒充ack。

独立createLocalGateway恢复59776通过实际WebSocket加载原历史，再读回同completed/revision298/297事件；同请求重试原日志326→326/模型0，完整record/events前后相等。随后普通restart-local通过SDK配置执行原factory重建，旧/新writer326/lastEntry9038b272-7765-4465-9e1c-4ebcec3be436一致、messages18。主HTTP200/20messages，非system19条role/content精确等于原16history、旧用户输入、旧成功答复和新input；未记录恢复附加请求。新turn单success346，raw326→347/旧326行逐字段不变/序号递增，正式restore347/diagnostics[]、仍无compact boundary。原成功答复不仅可查询，还进入实际provider历史；本轮无工具副作用、未核对unknown或manual命令重放。

只读InProcessGateway.ts:1150-1189的registry append成功后enqueue、1680-1740的终态延后/等待pending writes及queue转发；GatewayWsConnection.ts:120-179的事件转发与final终帧，以及RunRegistry.ts:211-258的同材料去重/持久终态。登记read/partial，与既有stdio finally关闭证据共同定位本次触发点：原success及registry completed已保存，之后才丢传输完成帧。loopback适配器不是生产HTTP upgrade，不验收权限preserveTurn、跨host网络或全资源树。

原worker仅在结算/查询重试/正式restore、关闭连接/listener及原local.dispose完成后ready，随后监督预期SIGKILL；恢复child/SSH exit0，finally删除临时目录，无在保存中杀宿主。普通成功/取消持久重放与manual缺记录及SDK重建domain重置反例分别保留；两次零delta失败不被最后通过覆盖。仅推进四场景运行断连/跨重启及UNI-03/05/06/07/08局部证据，不新增B ID或关闭相邻责任边；13条M partial、X03 partial、X08 blocked、五P1/一P2 open、UNI partial/blocked及目标active保持。只写B文档，无生产/测试/公共协议修改、commit/push/deploy或memory写入，收尾检查另列。

收尾检查：18份Markdown、103处本地链接、15个shell块zsh -n及15个内嵌Node程序node --check通过；行尾空白/fence、首表13条模块read/partial、X08 read/blocked、五P1/一P2 open与B路径git diff --check通过。ps核对57175/57192/57210/57219/57596/58354/58365/58376/58839/58849/58874/59504/59514/59633/59638/59776均无存活，36086/6728/77416/47269全部terminal；两次失败与两次通过分别保留。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，前后git status短清单一致，既有dirty工作保留。仅更新B四份台账及复跑说明，无生产/测试/公共协议修改或提交发布；未以本次补证代替完整验收，目标保持active。

## 完整local普通模型流宿主崩溃、interrupted与旧operation恢复（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)新增B_LOCAL_ORDINARY=1/B_LOCAL_HOST_CRASH=1，与其余故障开关互斥。原createLocalGateway/registry/factory/runtime bundle/native JSONL/default stdio Loop和实际GatewayWsConnection/GatewayWsClient/RemoteGateway仍用原实现；真实Qwen首text delta在yield给Loop之前由hook挂起，独立读盘确认原turn/operation无终态、公开run为running后写ready，监督SIGKILL原宿主。与此前完成业务/正常dispose后SIGKILL的控制组不同，本轮确实在模型调用中崩溃；本地loopback适配不是生产HTTP upgrade，hook挂起也不是默认provider行为。

首组58495监督exit0（runner60975/父60985/worker60998/stdio61053/恢复61077），原SDK配置重建writer17/messages16一致、主HTTP200/18messages且实际首text delta到达。raw28：原turn_started18/accepted_input19、operation started21/accepted22，绑定instance pilotdeck-agent-loop-instance-jag0bfnt6gb/connectionGeneration pilotdeck-agent-loop-instance-jag0bfnt6gb-yvtec73rw1-vf4uqxjgec；无operation terminal/turn_result。原公开run为running/revision5/lastSeq4、4个启动事件。宿主SIGKILL后stdio61053在5秒窗口仍存在，监督手动SIGKILL清理；不称生命周期自动排空或远端计算停止。

首组独立Gateway恢复61077冷态就查得interrupted/revision6/lastSeq4，加载后相同请求（含原timeoutMs60000/SDK配置）重试raw28→28/模型0、完整record/events不变。原factory后续重建writer28/lastEntry4cdcd204-4543-4ed8-9351-940264583942一致、messages17；新turn主HTTP200/19messages、附加HTTP200/2messages，非system18条role/content精确等于原16history、旧accepted input和新input，raw28→50/单新success49/旧前缀不变/正式restore无diagnostics。新turn之后原run仍interrupted、原turn/operation仍无终态。旧formatter把events过滤为空，不据此声称retry客户端零事件，下一组显式记录完整类型。

加强28901监督exit0（runner61398/父61408/worker61457/stdio61466/恢复61566），B_LOCAL_GATEWAY_ASSERTIONS pass。原writer17/lastEntryf481a7cc-cb63-4384-840f-f5914490f399/messages16一致，主HTTP200/18messages且首真实text delta触发挂起。raw28：turn_started18/entry668c41c2-1224-4916-be39-7e1c38ee0057，accepted_input19/entryee2f491d-c6c8-41fb-8695-ff13f0d99eaf，operation started21/entry62a68caf-c101-42f0-b03a-cdb5e3323763、accepted22/entrye81114ab-1bf1-40e8-a7aa-55764ff686b7。原requestId request-83be3ca1-e9fa-49fa-aebf-003054b08bfa，streamId stream-joxvultl2，moduleInstanceId pilotdeck-agent-loop-instance-8hczk0f4s2l/connectionGeneration pilotdeck-agent-loop-instance-8hczk0f4s2l-4ijavm9gfmb-s1id78dcgk。原run running/revision5/4事件；28行无turn_result或operation terminal，未保存assistant正文或compact boundary。

宿主61457被SIGKILL后，已观察stdio61466在5秒窗口仍存在；监督SIGKILL该已记录PID后轮询确认alive=false。没有把手工清理作为生产释放证据，不推断永久泄漏、所有后代状态或具体远端推理是否停止。首delta hook挂起后未yield给Loop，故不是客户端已收到正文或已保存候选丢失实验；本组只证明实际provider已开始返回内容时的宿主崩溃边。

独立Gateway61566真实WebSocket冷态查询interrupted/revision6/lastSeq4、eventCount4/nextSeq4；加载后保持相同。相同请求重试客户端明确4事件：turn_started、input_accepted、model_request_started、model_selection_changed；与原runEvents逐字段相等、无error或turn_completed。服务端生成seq4/final error/result_unknown，适配器sent=true；原GatewayWsClient对final只关闭stream，因此客户端循环自然结束却没有收到该错误事件。sent仅表示OPEN时调用send，不是ack；服务端终帧、client事件、registry interrupted和领域ledger分别登记，不把流结束当原终态已恢复。

重试raw28→28/模型调用0，完整record/events/nextSeq前后deepEqual；用原始started identity构建原SessionAgentLoopOperationLedger，recover明确incomplete。之后普通restart-local通过真实factory重建，新旧writer28/lastEntryfe7f6e85-fdc2-47b3-9dd6-1be2cb438fae一致，messages17。主HTTP200/19messages、附加HTTP200/2messages；主非system18条精确匹配原history、旧input和新input。新turn单success49、raw28→50/原28行逐字段不变/序号递增/正式restore50且diagnostics[]。新turn后旧run仍interrupted/revision6/4事件、旧operation仍只有原started/accepted、ledger仍incomplete、原turn_result仍0。新turn成功不替代旧operation协调，也没有擅加session全局fence契约。

只读责任链：RunRegistry.ts:162-183的initialize依据死亡owner把accepted/running标interrupted，211-233同材料duplicate返回原记录；InProcessGateway.ts:889-908回放原事件并return，未进入session或M17协调。GatewayWsConnection.ts:120-179无持久terminal时补final/result_unknown；GatewayWsClient.ts:218-231仅push非final、final关闭流。sessionOperationLedger.ts:39-48无terminal返回incomplete。stdio server的serve:107-110,202-207在EOF后detach连接并等activeExecutions；detachConnection:670-674仅删除stream绑定。以上read/partial，不从源码等待或本轮5秒存活扩大为无限等待/全树泄漏。沿用[D既有X12恢复边](../D/issues.md)的registry去重/旧operation未协调证据，不新增重复B ID或修改D条件状态。

两组恢复child/SSH exit0、首worker预期SIGKILL，stdio存活观察与手工清理分别保留；finally清理连接/listener、运行资源和临时目录。仅推进四场景运行断连/替换及UNI-03/05/06/07/08局部证据；无工具/子运行/MCP/权限交互、nsjail、生产upgrade、部署或旧unknown权威结算验收。13条M partial、X03 partial、X08 blocked、五P1/一P2 open、UNI partial/blocked及目标active保持。只写B四份台账及复跑说明，无生产/测试/公共协议修改、commit/push/deploy或memory写入，收尾检查另列。

进程观察口径：上述aliveAfterHostExit来自process.kill(pid,0)检查PID仍存在，未在5秒点采集STAT，不能区分仍执行与待回收状态，也不能据此证明持续占用CPU或无限泄漏；加强组探针SIGKILL后PID消失是清理事实，不是原生命周期自动释放。所测正常dispose/连接取消组的PID退出与本宿主崩溃边分别保留。

收尾检查：18份Markdown、107处本地链接、15个shell块zsh -n与15个内嵌Node程序node --check通过；行尾空白/fence、首表13条模块read/partial、X08 read/blocked、五P1/一P2 open与B路径git diff --check通过。ps核对60975/60985/60998/61053/61077/61398/61408/61457/61466/61566均无存活，58495/28901均terminal exit0，无待完成执行会话。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，前后git status短清单一致、既有dirty工作保留。只更新B四份台账及复跑说明，无生产/测试/公共协议修改或提交发布；完整四场景/UNI/X共同验收未完成，目标保持active。

## 完整local重叠Gateway启动顺序与孤儿状态刷新（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)加B_LOCAL_ORDINARY=1/B_LOCAL_HOST_CRASH=1/B_LOCAL_OVERLAP=1。沿用真实Qwen/原createLocalGateway/native JSONL/default stdio/实际WebSocket，首delta hook挂起原宿主A，先启动第二宿主B；B冷态读到原running后监督才SIGKILL A。B通过真实RemoteGateway查询/reattach及同材料重试，不加载session、不执行新模型；之后启动第三宿主C作标准恢复对照。加强组保持B存活到C启动，核对B能否刷新C写入的interrupted。不是生产滚动部署、跨host或部署generation验收。

首组17372监督exit0（runner63026/父63036/A63052/stdio63065/B63293/C63317），B_LOCAL_GATEWAY_ASSERTIONS pass。原factory writer17/messages16一致，主HTTP200/18messages，首text delta实际到达；raw28，started18/accepted input19、operation started21/accepted22，原instance pilotdeck-agent-loop-instance-b0hzhhe4ddn/connectionGeneration pilotdeck-agent-loop-instance-b0hzhhe4ddn-jz1n70eg5t-05yvh4ncmav、requestId request-b01d19e8-2322-4153-bc95-82a29607692f、streamId stream-tjm9a751zqh，无原operation/turn终态。B在A存活、已死和同请求重试后三次完整record/events相等：running/revision5/lastSeq4/4事件；client只收到四启动事件，服务端seq4/final result_unknown，模型0/raw28不变/ledger incomplete。B正常退出后C冷态查得interrupted/revision6/4事件，相同请求同样不执行。C新turn主HTTP200/19messages、附加HTTP200/2messages，非system18条精确匹配replay加input，raw28→50/单新success49/正式restore无diagnostics，旧operation仍incomplete。此首组尚未测B继续存活时读回C更新，后续加强另列。

加强首尝试34434监督exit1（runner63593/父63603/A63639），未到达text delta/监督ready，无B/C启动或宿主SIGKILL。主HTTP200/18messages、附加HTTP200/2messages，model stream request_started1/message_start1/tool_call_start1/tool_call_delta27/tool_call_end1/message_end1、text_delta0。client7事件含tool_call_started/agent_status/permission_request，无error/completed；raw有assistant_message60、tool_call61、permission_started62/completed64、两条tool_result_message65/66，operation terminal67为result_unknown/DEADLINE_EXCEEDED，无turn_result。服务端最终seq7/final result_unknown、8帧均sent=true；探针预期socket closed实际为空而失败。没有授权工具执行或本轮工具副作用核对，不从调用/权限记录推断真实执行；也不据此追溯解释前两轮未记录provider事件的零delta失败。该失败作为模型选择进入权限路径、未触发所需崩溃的证据保留，worker自然exit1/SSH exit0/finally清理。

为独立检验启动顺序，后续加B_LOCAL_TEXT_ONLY=1，在原model stream测试hook仅设toolChoice none，仍经真实provider生成文本，实际HTTP记录tool_choice=none；默认模型request builder/工具列表未修改。此显式请求控制与首组默认选择、权限失败分别登记，不称默认模型从不选工具。此前请求内容精确核对只对role/content投影，不能外推本控制请求的所有provider参数与默认canonical一致。

加强17564监督exit0（runner64285/父64300/A64360/stdio64369/B64383/C64451），B_LOCAL_GATEWAY_ASSERTIONS pass。原新旧writer17/lastEntryf6cb8ef6-a0fa-4678-9f50-1c88d4fdf940/messages16一致；首宿主主HTTP200/18messages/toolChoice none，另有附加HTTP200/2messages。首text delta到达后raw29：turn_started18/entry398d1c9c-b9ed-417c-9324-54910e6b3762、accepted_input19/entry806ab900-9554-42f5-bb25-60d2155876d5、operation started21/entry4821de50-61fd-4e36-882e-b3335bb37709、accepted22/entry0f1d1536-ed81-4be6-aca1-9e3a723e318e；instance pilotdeck-agent-loop-instance-l38zdwaw9y/connectionGeneration pilotdeck-agent-loop-instance-l38zdwaw9y-6qomhbt91s6-9buqirb2azj、requestId request-1c1bebbf-a9d5-49a9-b87f-48525e2dbd77、streamId stream-7fzwco7c1ik。原operation/turn终态0、无保存assistant正文；raw多一条session_metadata28是实际日志差异，不强行改写为首组28条。

B在A存活时runGet为running/revision5/4事件；监督确认A已SIGKILL退出并通知B后，B再次runGet、runReattach及相同请求重试仍为原完整record/events，raw29逐字段不变/模型0，ledger incomplete。retry客户端明确4启动事件，等于原runEvents；服务端seq4/final error/result_unknown/sent=true，但原客户端只关闭流。B随后等待C启动，期间未装配session或调用模型。无重执行不等于旧operation结果已协调，running也不能在此时当作owner仍活着的证明。

C启动后冷态标interrupted/revision6/lastSeq4；在C继续加载session/写新turn之前，B重新runGet和runReattach立即读回同interrupted记录、revision恰加1，完整events仍等于原4条，JSONL29/模型0。B正常释放退出。它排除本轮“B本地registry缓存不刷新”的解释：读盘刷新可用，死亡owner恢复只在启动扫描被触发。所测即时查询没有后台扫描或长期等待实验，不声称所有宿主永远不刷新，也不建立多宿主执行/全session fence的新合同。

C随后标准加载/同请求重试，完整record/events前后相等、raw29→29/模型0，client仍4启动事件/final unknown未交付，ledger incomplete。新turn原factory重建新旧writer29/lastEntry4e7cfc52-3b7e-4ab4-a762-4c92dda607db一致、messages17；主HTTP200/19messages/toolChoice none，非system18条精确等于原16history、旧accepted input和新input，未记录C附加请求。新turn单success49，raw29→50/原29行逐字段不变/序号递增、正式restore50/diagnostics[]；旧run interrupted/revision6/4事件、原operation仍只有started/accepted且recover incomplete。新turn成功不结算旧事实。

两通过组已观察stdio在原宿主退出5秒点PID仍存在，监督SIGKILL该PID后确认消失；该检测是kill(pid,0)，不区分执行/待回收状态，不称CPU占用、无限泄漏或正常生命周期自动排空。首A预期SIGKILL、B/C自然exit0、SSH exit0，finally清理连接/listener、运行资源和临时目录。失败组单独保留，不被最后绿色覆盖。

只读createLocalGateway.ts:980-982构建原FileRunRegistry并启动markOrphansInterrupted，RunRegistry.ts:162-183初始化及285-308显式扫描只标死亡owner、get/events:265-283仅刷新磁盘；InProcessGateway.ts:2468-2495的runGet/runReattach委派查询，889-908 duplicate回放后return。结合既有final/client和ledger调用边，本轮read/partial定位启动顺序差异，不修改生产协议或推导新B ID。沿用[D既有X12恢复边](../D/issues.md)，不改相邻台账。四场景替换/断连及UNI-03/05/06/07/08新增局部证据，13条M partial、X03 partial、X08 blocked、五P1/一P2 open与UNI partial/blocked保持；完整共同验收仍缺，目标active。只写B四份台账及复跑说明，无生产/测试/公共协议修改、commit/push/deploy或memory写入，收尾检查另列。

收尾检查：18份Markdown、111处本地链接、15个shell块zsh -n及15个内嵌Node程序node --check通过；行尾空白/fence、首表13条模块read/partial、X08 read/blocked、五P1/一P2 open与B路径git diff --check通过。ps核对63026/63036/63052/63065/63293/63317/63593/63603/63639/64285/64300/64360/64369/64383/64451均无存活；17372通过、34434失败、17564加强通过均terminal，无待完成会话。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，前后git status短清单一致、既有dirty工作保留。仅更新B四份台账及复跑说明，无生产/测试/公共协议修改或提交发布；完整目标未验收，保持active。

## 完整local宿主崩溃后stdio长窗状态与自动消失（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)的普通HOST_CRASH组增加B_LOCAL_CHILD_OBSERVE_MS=65000：原submit timeoutMs60000不变，监督只在窗口结束仍有该已记录stdio PID时清理；每5秒采集ps的PID/PPID/STAT/elapsed/command。与此前5秒kill(pid,0)检查分别保留，本轮直接区分活进程状态与PID存在，不将全树释放、Linux/nsjail或无限泄漏作为既成结论。

首尝试59533监督exit1（runner65559/父65569/worker65602/stdio65607）未触发所需崩溃。主HTTP200/18messages且tool_choice none，附加HTTP200/2messages；真实流text_delta0，request_started1/message_start1/tool_call_start1/tool_call_delta27/tool_call_end1/message_end1。客户端7事件包含tool_call_started/agent_status/permission_request；raw有assistant_message60/tool_call61、permission_started62/completed64、两条tool_result_message65/66、operation terminal67为result_unknown/DEADLINE_EXCEEDED，无turn_result。预期socket closed实际为空导致探针失败，无首delta挂起/监督SIGKILL/恢复child。stdio65607的中途ps为PPID65602/STAT S/elapsed43秒，当时宿主仍存活，不能当作崩溃后的进程观察。先前commentary误按“崩溃观察进行中”解释已纠正；worker自然exit1、SSH exit0、临时目录清理，后续ps确认四PID均无存活。

该失败证明本次provider即使收到tool_choice none仍可返回工具事件；没有原始HTTP响应全文或进一步provider对照，不归因为具体服务实现或上游模型问题，也不据此追溯解释历史零delta。为得到独立的资源观察，增加B_LOCAL_NO_TOOL_SCHEMA=1，在原stream测试hook仅设tools undefined/toolChoice none，原system prompt/messages与真实Qwen保持；HTTP hasTools=false避免发送空tools数组。此显式请求控制不验收默认工具选择、权限或所有provider参数与canonical一致；role/content精确核对仍按原投影范围解释。

加强71002监督exit0（runner66051/父66061/worker66101/stdio66106/恢复66355），B_LOCAL_GATEWAY_ASSERTIONS pass。原factory新旧writer17/lastEntryc50ec453-956b-4b0a-9a39-bdc94c1ab70e/messages16一致；主HTTP200/18messages/toolChoice none/hasTools false。真实首text delta触发hook挂起后raw28：turn_started18/entry7ea57083-221d-4894-b160-37eb67798ea6、accepted input19/entryface697f-31a7-42c4-ae13-62afe7fc8eae、operation started21/entry2eb3ea3f-3638-4f25-8ca7-121d7f574c4a、accepted22/entry802b5311-c21f-4f01-b47b-4f13bf003256；requestId request-75588f5a-a3bc-47a6-a8a6-fa2a6a68eda7、streamId stream-kempsyr0sjl，moduleInstanceId pilotdeck-agent-loop-instance-46rquzsm5di/connectionGeneration pilotdeck-agent-loop-instance-46rquzsm5di-yzs301d62xh-3chdi3ev5ue。原run running/revision5/4事件，原turn/operation均无terminal，首delta尚未yield给Loop，没有保存正文或compact boundary。

监督SIGKILL66101并等其exit后，stdio66106每次ps采样均PPID1/STAT S，采样elapsedMs为2/5030/10028/15027/20026/25006/30024/35019/40007/45019/50015，对应进程elapsed约7至57秒；此窗口内不是僵尸状态。kill(pid,0)在53678ms首次报ESRCH，observeMs65000窗口提前结束，aliveAfterHostExit=false；未执行B_LOCAL_CRASH_CHILD_CLEANUP或向该PID发送清理信号，finally的crashChildren已置空。该PID自动消失不同于前几轮5秒后人工SIGKILL。未由父进程取得孤儿sidecar exit code/signal，不能称自然exit0，也未记录内部deadline回调或确定退出原因。时间接近原operation期限仅是相关性，不能作为deadline直接导致退出的实证；不声称远端推理停止或所有资源树释放。

恢复66355经真实WebSocket冷态查interrupted/revision6/lastSeq4/4事件；加载后同请求只回放4启动事件，无error/completed，服务端seq4/final result_unknown/sent=true。完整record/events前后相等，raw28→28/模型0，原SessionAgentLoopOperationLedger recover incomplete。新turn原factory重建新旧writer28/lastEntry52c0b83f-b955-426e-b8e5-9f63af77b6b8一致、messages17；主HTTP200/19messages/toolChoice none/hasTools false，附加HTTP200/2messages另列。主非system18消息精确匹配原16history、旧accepted input及新input；raw28→50/原28行逐字段不变/序号递增、新success49、正式restore50/diagnostics[]。新turn后原run仍interrupted/4事件、旧operation只有started/accepted、无原turn_result且ledger仍incomplete；进程消失没有替代领域结算。

只读agentLoopSidecarServer.ts:107-110,202-207的stdin读取/EOF detach与等待activeExecutions，248-255的原deadline abort，496-514的pending module response及abort listener，386-445的异常/terminal及timer清理；原CLI入口stdio serve不另加父进程监护。以上read/partial能提供可能的清理路径，不把源码机制直接当本轮退出原因。OpenAI request.ts:80-86将tools undefined省略且映射tool_choice，与本次HTTP hasTools=false一致。

本轮补四场景运行断连/替换及UNI-05/06/07/08的资源与原operation分别取证；失败、显式模型控制、原5秒手工清理与长窗自动消失均保留。只写B四份台账及复跑说明，无生产/测试/公共协议修改、commit/push/deploy或memory写入。13条M partial、X03 partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持，不新增B ID或关闭相邻责任边；完整共同验收仍未完成，目标active，收尾检查另列。

收尾检查：18份Markdown、112处本地链接、15个shell块zsh -n与15个内嵌Node程序node --check通过；行尾空白/fence、首表13条模块read/partial、X08 read/blocked、五P1/一P2 open与B路径git diff --check通过。ps核对65559/65569/65602/65607/66051/66061/66101/66106/66355均无存活，59533失败、71002通过均terminal，无待完成会话。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，前后git status短清单一致、既有dirty工作保留。仅更新B四份台账及复跑说明，无生产/测试/公共协议修改或提交发布；完整目标未验收，保持active。

## X03 迟到 auto summary 失败后的原 ID 重试与旧 bracket（2026-10-18）

[真实compaction命令](reproduce-real-compaction.md)增加B_COMPACT_RECOVERY_RETRY_AUTO=1，要求同时启用ADMISSION/AUTO/AUTO_CANCEL/IGNORE_CANCEL/OBSERVE_AUTO_CANCEL。仍读取原native worker并仅在内存中适配真实Qwen3.5-27B；原handle在summary首delta取消，只有summary transport显式不传signal，固定history/legacy压力配置及恢复大窗口保持原探针条件。恢复先用公开handle.submit和原auto-pressure/原输入重试，再以原session.submit执行post-restart；不是完整createLocalGateway或WebSocket实验。

| 执行 | 事实及判定 |
| --- | --- |
| 64643/exit1；runner68860/监督68870/原68879/恢复69031 | 原summary正常及emergency两HTTP各完整返回，原child以turn_has_pending_compaction退出1、raw29/boundary0。原ID重试抛duplicate_turn_start，prepare/HTTP0，但events1、raw29→30；最初要求事件0/日志完全不变的断言失败，恢复未执行新turn。该失败修正了“拒绝就没有写入”的假设，不能改记通过。 |
| 13248/exit1；runner69147/监督69157/child69189 | 扩展记录新增项时，内嵌worker的新增split换行转义错误，child1且未生成transcript，监督直接readFile ENOENT；未进入summary或原ID重试，不作为业务反例。修正为双层转义后另跑；普通shell/外层Node语法检查不能覆盖生成worker语法。 |
| 96419/exit0；runner69307/监督69317/原69325/恢复69397 | 记录完整重试事件和新增项：仅session_started；duplicate_turn_start，prepare/HTTP0，inFlight0，原raw字节前缀保持，29→30仅新增session_metadata。新turn真实HTTP19消息/非system18精确匹配旧16history、原auto input及新input。最终raw111/diagnostics[]，新success110/receipt9fe59531-fb12-43f2-9893-e75fb1fdf897；旧compaction46d23705-7025-4413-9dcf-ed19d4bc2f8c仍started1/终态0、旧turn_result0/boundary0。 |
| 72174/exit0；runner69617/监督69627/原69673/恢复69737 | 在上一轮观察基础上加强事件/metadata种类、原ID、数量、prepare/HTTP基数0及inFlight0断言，均通过。原child仍turn_has_pending_compaction/exit1；恢复child/SSH0，observer B_REAL_COMPACTION_ASSERTIONS pass仅验证该失败及恢复事实。 |

最后加强组：原turn_started18/entryd0121e5d-f8e1-4963-a1ce-a5bb8724e8c7，operation started21/accepted22，requestId request-7d4da36f-6ba1-4ea1-98eb-db615327081e，streamId stream-66bvp1fxy6x，instance pilotdeck-agent-loop-instance-gfr1o0bktb6。compaction_started25/operationfd5c944a-fa28-4cc5-a1e4-ce01c92b6231/entryb8a49ea8-77f5-45c4-b057-faa71051f64e；operation terminal27/entry5cb1040c-fa73-41e4-b079-4fa063edbcce为cancelled、result aborted，messages17。正常/emergency summary各一真实HTTP、文本695/679字符完整返回后仍无replacement或宿主turn_result，原raw29/diagnostics[]。

恢复69737原ID重试先发session_started再抛duplicate_turn_start；prepare0/HTTP0/inFlight0。原29条entry及文件字节前缀保持，只追加sequence30的session_metadata/entry978dd958-764e-4fb9-84d5-387a9b04790d，turnId仍auto-pressure，firstPrompt/lastPrompt均为原输入、isSnapshot=true；没有第二turn_started、accepted_input或新的operation执行。它不同于之前manual compact原ID重试的日志完全不变证据，也不同于RunRegistry事件重放。

随后post-restart单真实HTTP、canonical18条/HTTP19含system，非system文本投影逐项相同；原16history和旧input保留，迟到summary不进入恢复请求。raw29→72，全部原29条逐字段及原始字节前缀不变，diagnostics[]；新success71/entryabc519b6-2139-4ce8-945a-3ec8c3133c62/receipt1e9dbb35-db74-46b5-808b-cfb94f8b1a8b。监督按原compaction operation核对仍started1、completed/failed0、boundary0、旧auto turn_result0；原cancelled operation记录保持。新turn成功没有核定旧bracket或补写旧宿主结果。

只读调用边：AgentHandle.ts:73-92在异常finally释放active run；AgentSession.ts:181-213先yield session_started再进入TurnRunner；TurnRunner.ts:294-299通过原recorder.startTurn进入SessionDomainValidation.ts:115-118的duplicate_turn_start。TurnRunner.ts:274-276、284-291、340-342在finally执行metadata-tail，826-834调用metadataStore.reappendTail；SessionMetadataStore.ts:80起保存完整metadata快照。与实际唯一新增metadata对应，仅作read/partial解释，不新增B缺陷ID或把metadata附加本身定性为合同违例。

各轮children已terminal，finally清理SSH和临时目录，原始临时JSONL未保留，证据为本轮输出及上述可重跑命令。仅推进X03跨进程/原ID与UNI-03/05/06/07/08局部证据；正常signal对照沿用此前63116，未本轮重跑，显式忽略signal不代表默认provider行为。B-X03-001/P1仍open，13条M partial、X03 partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持；未修改生产/测试/公共协议、相邻台账或执行commit/push/deploy/memory写入，完整共同验收仍未完成，目标active。

收尾检查：18份Markdown、116处本地链接、15个shell块zsh -n及15个内嵌外层Node程序node --check通过；生成worker由最后72174实跑验证，不以外层语法检查替代。13条模块read/partial、X08 read/blocked、五P1/一P2 open、空白/fence与B路径git diff --check通过。ps核对本轮68860/68870/68879/69031/69147/69157/69189/69307/69317/69325/69397/69617/69627/69673/69737均不存在，四次会话已terminal，无待完成执行。分支/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1；本轮apply_patch仅涉及B四份台账及reproduce-real-compaction.md，既有dirty工作未由本轮修改或回退。完整目标未验收，保持active。

## Gateway minimal/legacy 压缩配置与真实 WebSocket 断连（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)增加AUTO_CANCEL及MINIMAL_CANCEL两个互斥开关，均经实际createLocalGateway/registry/factory/runtime bundle/native JSONL/default stdio Loop、RemoteGateway及GatewayWsConnection。临时项目16条fixture history；公开submitTurn用SDK小窗口256/64和同一输入Continue with a short response.。legacy通过项目顶层agentLoop.preset显式启用，不替换production composition。真实Qwen首text delta先核对auto compaction是否已开始，再关闭原client，等待服务端终帧后读盘、重连重试；独立Gateway加载及同请求重放后用大窗口执行新turn。所有新turn实际HTTP与原生replay逐项比较。

| 执行及配置 | 原终态与恢复 |
| --- | --- |
| 27301/exit0；runner71292/监督71303/原71310/stdio71323/恢复71466；legacy+WS_DROP+IGNORE_CANCEL | 首HTTP200/19消息、无tools；delta时raw26/auto started。最终raw32，compaction operation557a1a7f-f464-499e-a098-c5e8e50ae10f在26 started/27 failed(error aborted)，operation29 cancelled、唯一turn_result31 aborted/receipt8b5cb8d1-3709-42fb-8a66-f78be9de6f85。原/重连/恢复run aborted/revision7/lastSeq6，原客户端3启动事件。新turnHTTP19/非system18精确匹配，raw32→57/success56/restore[]。初版记录及完整对象相等断言通过，但尚未新增显式六事件逐项匹配、旧bracket和resource状态断言；不追溯称已跑加强断言。 |
| 22281/exit0；runner72891/监督72902/原72915/stdio72920/恢复73022；legacy+WS_DROP，正常signal | 模型hook记录signalProvided=true/omitProviderSignal=false，首HTTP200/19消息；原compaction be7626e0-1e41-40db-9831-03187f71b0a0 started26/failed27、operation cancelled29、aborted31/receipta4c4b2f0-128a-470b-8a98-efdba67a47f2，raw32。新增六事件完整重放、匹配原operation失败/唯一aborted、原stdio退出/project active/lease1等断言通过。恢复主HTTP19带28工具schema，附加HTTP2另列；新turn raw32→57/success56/restore[]。 |
| 57515/exit0；runner73420/监督73430/原73539/stdio73548/恢复73612；默认minimal+WS_DROP+NO_TOOL_SCHEMA | 同小窗口输入，首主HTTP200/18消息/toolChoice none/无tools；delta时raw28含普通model_request26、没有compaction started。最终raw32，无compaction started/completed/failed或compact boundary；operation cancelled29，唯一aborted31/receipt9ec50c5b-6861-4164-a30f-9f1133e25190。registry aborted/revision6/lastSeq5；原client4启动事件、无完成。同请求原/恢复完整重放5事件，日志/模型0、完整record/events不变；恢复主HTTP19/非system18精确匹配，附加HTTP2另列，raw32→54/success53/restore[]。 |
| 43616/exit0；runner73724/监督73734/原73752/stdio73757/恢复73902；legacy+WS_DROP+IGNORE_CANCEL+NO_TOOL_SCHEMA | 与minimal组同小窗口及显式无tools文本控制，signalProvided=true/omitProviderSignal=true；summary HTTP200/19消息，delta raw26已auto started。compaction88d5db95-3f80-47bb-bcae-c9572ac6a5b3 started26/failed27(error aborted)，operation cancelled29、aborted31/receipt90d337de-8c8e-4e87-aa38-3c1e9179e45d。registry aborted/revision7/6事件，原client3启动事件。原/恢复同请求完整重放6事件且日志/模型0；新主HTTP19/非system18精确匹配，附加HTTP2在DISK日志后才返回，单列不漏计；raw32→56/success55/restore[]。 |
| 9530/exit0；runner74249/监督74261/原74279/stdio74386/恢复74427；legacy+WS_DROP+NO_TOOL_SCHEMA，正常signal | 相同无tools文本控制，signalProvided=true/omitProviderSignal=false；首summary HTTP200/19消息，auto started26/failed27的operation为eed2813e-e2b4-429f-8f1d-e51130cb21d9，operation cancelled29、aborted31/receipta8945bd5-b507-4de3-879a-b5e415203207，raw32。registry aborted/revision7/6事件，原client3启动事件；原/独立恢复同请求完整重放、日志/模型0，旧bracket保持单failed。恢复主HTTP19及附加HTTP2分别记录，非system18精确匹配，raw32→57/success56/restore[]。 |

legacy原client收到turn_started、input_accepted、agent_status compact_started；完成时原socket已关，服务端seq3/4状态、seq5非final及seq6/final aborted_streaming均sent=false。minimal收到turn_started/input_accepted/model_request_started/model_selection_changed四事件，seq4非final及seq5/final aborted_streaming均sent=false。sent仅表示适配器在OPEN时调用send，不是交付ack。新binding及独立恢复的client重放与runEvents逐字段相同，各次前后完整record/events/JSONL相等、模型调用增量0。两种preset的原stdio PID均在settled时不存在，而project保持active/lease1；原Gateway随后正常关闭资源并ready，监督此后SIGKILL首worker。因此该SIGKILL不属于在途崩溃或未保存终态恢复。

legacy展示事件compact_completed的detail.status为failed；领域JSONL是匹配原operationId的compaction_failed，不是保存成功，零replacement。Context生成的展示compactionId（如22510146-9fed-40a7-b749-af840decb9d2）与durable recorder operationId（88d5db95-3f80-47bb-bcae-c9572ac6a5b3）不同，按各owner分别核对，不把名字相近当同一收据。默认minimal没有自动压缩插件，此组不声称小窗口预算执行合同或auto功能通过。

关键差异：本轮IGNORE_CANCEL只省略底层ModelRuntime的signal，保留原yield，不改变Router持有的abortSignal。SessionContextRuntimeBundle.ts:102-110把原summary signal传Router；RouterRuntime.ts:1149-1153继续保存该signal，1185-1186逐事件检查aborted并抛出，1196起按取消处理异常。四组legacy首worker均未输出summary STREAM_END，无normal/emergency摘要完整返回证据，不能称迟到summary已完成或远端推理已停止。durableContextRuntime.ts:110-116在异常时recordCompactionFailed，原pending被关闭，宿主aborted可保存；这与原native worker绕过Router、迟到summary实际完成后出现B-X03-001的证据条件不同，不是关闭该P1的修复验收。

补读配置链：loadPilotConfig.ts:167解析顶层agentLoop，plugins/config.ts:4-23默认minimal/legacy展开auto-compact，SessionAgentConfigBundle.ts:157-159传入原session装配。Gateway RunRegistry.ts:252-258按turn_completed/aborted_streaming保存aborted；原公开submitTurn的重复请求在InProcessGateway.ts:889-908直接回放持久事件，不进入底层原turnId admission，故没有上一节handle直接重试新增metadata的行为。仅上述符号read/partial，未读作全模块或共同验收通过。

本轮推进四场景中的运行断连/完整装配选择与跨进程恢复，以及UNI-03/04/05/06/07/08、X02/X03/X04局部证据；固定history、loopback adapter、显式preset和可选无tools控制分别保留。无工具副作用、权限交互、生产HTTP upgrade、nsjail、unknown权威核对或跨owner共同验收。B-M16-001/B-M07-001及新增问题不关闭，13条M partial、X03 partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持，目标active。只写B四份台账及复跑说明，无生产/测试/公共协议或相邻台账修改，无commit/push/deploy/memory写入。

收尾检查：18份Markdown、120处本地链接、15个shell块zsh -n及15个外层Node程序node --check通过；生成worker另由上述实际五次运行验证。首表13条模块read/partial、X08 read/blocked、五P1/一P2 open、空白/fence及B路径git diff --check通过。ps核对71292/71303/71310/71323/71466/72891/72902/72915/72920/73022/73420/73430/73539/73548/73612/73724/73734/73752/73757/73902/74249/74261/74279/74386/74427均不存在，五会话terminal exit0，恢复child及SSH exit0、临时目录finally删除，无待完成执行。branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1，既有dirty工作保留；完整共同验收未完成，目标active。

## X03 完整 Gateway auto snapshot 保存后真实断连（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)新增独立B_LOCAL_AUTO_SAVE_DROP=1，与SAVE_CRASH及首delta取消组互斥。相同固定16条history、显式legacy/SDK256与64、原createLocalGateway/默认stdio/native JSONL/真实Qwen；仅首worker内存包装原JsonlTranscriptWriter.recordCompactionReplacement，在await原方法保存真实snapshot后关闭实际WebSocket，再正常返回。没有模拟receipt或注入typed unknown，不是实际磁盘故障。NO_TOOL_SCHEMA为显式模型文本控制；后续宿主SIGKILL发生在业务结算/重连/资源关闭ready之后，不记在途宿主崩溃。

| 执行 | 事实与范围 |
| --- | --- |
| 77058/exit1；runner84557/监督84567/原84675/stdio84697 | 两次真实summary HTTP19/4结束、boundary28/receiptd4b33a2a-1a75-44c0-a001-a961de811a18保存后关闭client。原settled的compaction单终态、operation cancelled、唯一aborted、stdio退出等断言及独立receipt查询通过，但随后仍用已断开的RemoteGateway查询，抛Gateway WebSocket is not connected；未进入重连/恢复child。该探针查询路径错误不作为生产缺陷或完整重放通过。 |
| 51374/exit0；runner84958/监督84968/原84979/stdio84989/恢复85112 | settled点改用原local.gateway公开查询，后续新binding及独立Gateway完整query/disk相等、同请求重放7事件且日志模型0。单boundary28/receiptef656f95-14b3-4f0f-8643-459a5c272653保留，compaction_completed29/operation cancelled30/唯一aborted32。新turnHTTP5/非system4精确snapshot加input，raw33→57/success56/restore[]。尚未运行后加的精确7事件及completed种类加强断言。 |
| 21927/exit0；runner85362/监督85372/原85405/stdio85419/恢复85494 | 加强断言明确单compaction_completed、原client5事件、持久7事件的类型/auto与reactive顺序及success状态；新binding/独立恢复重放与完整原记录相等。保存点、settled、两处重试前及新turn后独立restore均查原唯一boundary/receipt，实际HTTP匹配、旧query/原字节前缀不变及原终态唯一断言通过。 |

加强组原turn_started18/entry63e9d621-787f-4969-bbfc-91bf61c0ecf3、accepted19/receiptf212fe3c-8415-4e14-8f06-61461d2fdabb；title附加HTTP200/2消息单列、metadata20/21，operation started22/entryd70d8c8f-a387-47cf-96e8-8fae73470ee9、accepted23。compaction_started27/entryaa3e62d1-da36-4fb8-9070-e350b63d7bf2/operationa01c16cb-893c-478f-ba6e-eb0f8d187e9c/trigger auto。normal HTTP200/19messages/128 deltas与emergency HTTP200/4messages/103 deltas均STREAM_END，signalProvided true/未省略signal，摘要已结束才断连。

唯一boundary28/entry51334a1f-b5f0-4f39-b0c6-0aebafe9b473，原runtimeCommit operation70c3cde9-48cc-4ceb-bfe0-adc40bb2fcc5/receipt4a9d965e-ce74-46c5-9d2e-d866775c330f；snapshot三条（compact标记、真实摘要、原input），metadata reactive/compactionId f5ad3b7d-47e0-4b37-b5eb-bf34ad1e6096/tier emergency/summarySucceeded true/extra error context_overflow_after_emergency_compaction。断连不删除/重写该已保存事实。writer正常返回后durable compaction_completed29/entry20ce3cee-b693-4a19-8794-6e0f7c49802e与原started operation匹配，保留overflow error字段；这不是compaction_failed或原受压turn成功。operation terminal30/entry2e7219d1-430f-4e74-a55c-cbe975e421fe为cancelled/result aborted、step31 aborted、唯一turn_result32/entry8594c028-04ce-4833-9cb1-4a75bd95e4cd/receipt884f3e72-2452-4b95-87c6-0c8f8d79aa9d、metadata33。零额外boundary/零重复宿主结果；已观察stdio85419退出，project仍active/lease1，回合取消与整Gateway卸载分别记录。

原run保存点running/revision6/5事件，settled aborted/revision8/lastSeq7。持久事件为turn_started、input_accepted、auto compact_started/completed success、reactive compact_started/completed success、turn_completed/aborted_streaming。原client实际只收到前5个事件并抛Gateway WebSocket closed；server seq0至4 sent=true，seq5展示完成、seq6完成事件及seq7/final均sent=false。sent是OPEN时调用send，不作ack；两个展示success只说明摘要生成，不替代durable bracket或turn终态。原local.gateway公开查询结果落文件作为跨进程基准，新binding generation2及独立Gateway前后完整record/events/disk逐字段相等，原同请求各重放全部7事件、日志/模型增量0。

独立85494重试前restore查询原receipt一次，writer重建新旧sequence33/lastEntry4b7b1984-229f-40b0-90e5-3d0aa3ee808e/messages3一致；新turn实际HTTP200/5messages/toolChoice none/无tools，非system4消息精确等于三条snapshot加新input。raw33→57/新success56，原33条逐字段和原字节前缀不变、序号递增、正式restore57/diagnostics[]；新turn后旧完整query仍aborted/rev8/7事件、原boundary/receipt可独立查询且唯一，原compaction completed和旧aborted不变。首worker业务与重连断言、资源关闭完成ready后监督SIGKILL，恢复/监督/SSH exit0，finally清理listener/WebSocket及临时目录。

只读GatewayWsConnection.ts:48-64真实close通过disconnectInteraction/abortTurn取消在途回合；TurnRunner.ts:485-514原commitTranscript返回后commitDeferredCompaction、631-637原writer保存；AgentSessionEventRecorder.ts:332-344,371-375按原pending operation写completed并清除bracket；agentLoopSidecarClient.ts:952-962将原signal链接cancel，loopContext.ts:94-115将已确认receipt与后续Context apply分开。原方法成功后才断连且包装正常返回，能解释completed保存与turn取消并存；本次没有直接采集取消后sidecar内存Context apply，不能称该投影已验收。独立storage restore/receipt查询及snapshot重放机制沿用上一节已核对调用边；错误路径猜测不存在的hostContextPort.ts不计覆盖。

该保存后断连对照补X03、四场景运行断连/跨重启及UNI-03/05/06/07/08；与首delta零boundary取消、保存后SIGKILL无compaction终态、B-X03-001迟到候选pending三种触发分别保留。不能据正常返回对照关闭unknown权威核对、工具/Steer取消、跨owner共同验收或部署；13条M partial、X03 partial、X08 blocked、原两个及新增共五P1/一P2 open、UNI partial/blocked与goal active保持。只写B文档，无生产/测试/公共协议修改、commit/push/deploy或memory写入；收尾检查另列。

收尾检查：18份Markdown、142处本地链接、15个shell块zsh -n和15个外层Node程序node --check通过，行尾空白/fence/B路径git diff --check通过；13条模块read/partial、X08 read/blocked、五P1/一P2 open断言保持。ps核对84557/84567/84675/84697/84958/84968/84979/84989/85112/85362/85372/85405/85419/85494均无存活；77058失败、51374/21927通过均terminal，无待完成会话。B外unstaged numstat仍为既有pnpm-lock.yaml 419新增/415删除；分支standalone_alpha1_clean_1009及HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1不变。SAVE_DROP沿用共享日志label saved-before-host-crash只表示原保存点标签，本组实际在该点关闭client，没有在途SIGKILL；既有dirty工作保留，仅更新B文档，完整目标保持active。

## X03 完整 Gateway auto snapshot 保存后宿主崩溃（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)新增B_LOCAL_AUTO_SAVE_CRASH=1独立开关；固定16条history、显式legacy/SDK256与64窗口、默认stdio和真实Qwen不变。只在首worker内存包裹原JsonlTranscriptWriter.prototype.recordCompactionReplacement，await原保存后、返回TurnRunner之前挂起；记录原query/disk/字节前缀，监督SIGKILL真实宿主。不是改源码、模拟receipt、typed unknown或真实磁盘故障；恢复child不安装该包装。NO_TOOL_SCHEMA只控制真实请求tools字段/文本触发，未覆盖默认工具/权限或nsjail。

| 执行 | 结果与范围 |
| --- | --- |
| 22538/exit0；runner82070/监督82080/原82111/stdio82116/恢复82338 | 首HTTP19及emergency HTTP4各完整结束，单snapshot28/receipt90749e86-058e-48eb-a628-00afbf5f335e已保存后SIGKILL。冷query running/rev6→interrupted/rev7，完整events相同；同请求只回放5事件、raw28→28/模型0。新turn实际HTTP5/非system4精确snapshot加input，raw28→52/success51/restore[]，旧query与字节前缀不变、ledger incomplete。尚未运行后加的独立storage原receipt查询断言。 |
| 50626/exit1；runner82536/监督82546/原82589/stdio82596 | 加强辅助函数新建storage却未restore，queryCommitEntries返回[]、断言抛错；原错误被宿主提交路径捕获后，外层又因期待WebSocket closed而失败。未写监督ready、未执行监督SIGKILL或恢复child。该轮未输出新增辅助函数错误全文，不能据外层断言认定是snapshot metadata差异。 |
| 78965/exit1；runner83175/监督83185/原83213/stdio83223 | 增加保存点原错误日志，明确queryCommitEntries actual[]、expected单boundary，发生在replay比较之前。原boundary28/entryd781c5df-7407-4392-9c3e-13d84e423c76/receipt7b63496e-e1cb-4c77-b287-0c231894649e已在错误expected中；仍未监督SIGKILL/恢复，不计加强通过。commentary曾假设metadata差异，现明确撤回；改变role/content比较并未修复该失败。 |
| 74519/exit0；runner83313/监督83323/原83341/stdio83346/恢复83554 | 独立storage先restore再query，保存点、冷恢复、新turn后三次查得同一唯一boundary及receipt，整条entry逐字段相等；冷恢复replay role/content精确等于三条snapshot。完整原record/events/disk、同请求日志模型0、新turn后旧query/原字节前缀保持及实际HTTP匹配均通过。 |

加强组原turn_started18/entry92300aef-c05d-496b-9525-3f6af81d96d5，accepted19/receipt1d9d2bd9-9ec6-44c8-83a0-01828d8371d7；title附加HTTP200/2消息导致额外metadata，operation started22/entry435be516-f227-4e15-898f-8ae0e284acaf、accepted23，requestId request-ed2afcf8-e18e-45a5-b580-72c96242e804、instance pilotdeck-agent-loop-instance-ljp24m5d3ko。compaction_started27/entry812e5286-8d67-4fe9-b8d0-8e498d0904b7/operation46ae3a64-61b7-4cc0-aaa6-d0495ac02418/trigger auto。真实summary HTTP19/188 text deltas和emergency HTTP4/183 deltas均STREAM_END、原signal未取消；原title HTTP2单列，不混为模型0。

raw28的唯一control_boundary/entry130d1225-69c7-43d2-b281-d4999c212089，runtimeCommit owner transcript、operation62ea0057-47c2-4f64-8378-1d80fbd9f285、receipta1f39fff-859c-43cd-a7da-7c7e1d3ee4f0；不是探针另建commit scope。snapshot三条为compact标记、真实摘要、原input，保存metadata trigger reactive/compactionId de9b9d56-d763-444e-bd68-2f36033fdafd/tier emergency/summarySucceeded true，并带context_overflow_after_emergency_compaction。原受压turn没有成功结果，不能把摘要生成/单boundary解释为任务成功或预算满足；该完整snapshot允许重放未完成turn，与普通未完成工具消息过滤不同。

保存点公开run running/revision6/lastSeq5，事件依次turn_started、input_accepted、agent_status compact_started、compact_completed/status success、再次compact_started。这些是展示层normal/emergency事实；durable仅一个auto compaction_started，尚无compaction_completed/failed、原turn_result或operation terminal。由各owner ID分别核对，不把展示success、reactive metadata compactionId或runtime commit operation当原durable bracket终态。

SIGKILL83341后stdio83346为PPID1/STAT S，5秒点仍存活（5026ms），监督人工SIGKILL确认消失。初组82116同样5025ms后清理，不称自动业务drain、永久泄漏或远端推理停止。独立Gateway冷query为interrupted/revision7/lastSeq5；完整record仅state/revision/updatedAt相对保存点改变，完整events及原disk相同。加载后完全相同请求只重放上述5展示事件，client无error/turn_completed；server seq5/final result_unknown/sent=true，原GatewayWsClient只终止流，未push该final。日志28→28/模型0、重试前后完整query相等，旧SessionAgentLoopOperationLedger recover incomplete。

恢复83554经公开SDK大窗口重建，新旧writer28/lastEntry130d1225-69c7-43d2-b281-d4999c212089及messages3一致。实际HTTP200/5消息/toolChoice none/无tools；非system4条逐项精确匹配原三条snapshot加新input，不恢复旧16history作为模型上下文。新turn单success51、raw28→52/序号递增/正式restore52 diagnostics[]，原28条逐字段和字节前缀不变。新turn后原完整query仍interrupted/rev7/5事件，原boundary/receipt唯一且可查，旧compaction仍started1/终态0、旧turn_result0、旧operation无terminal/ledger incomplete。可恢复snapshot与旧operation结算分别取证，不用新turn成功关闭旧事实。

只读TurnRunner.ts:485-514的commitTranscript后再commitDeferredCompaction，以及631-637 persistCompaction调用原writer；JsonlTranscriptWriter.ts:93-97只查本eventStore、184-199单append完整snapshot；ProjectSessionStorage.ts:323-345初建SessionRuntime及restore显式从persistence load后events.restore；SessionRuntime.ts:106-115恢复本地committedEntries。前两失败源于探针未调用restore，不能说持久owner丢失receipt。AgentTranscriptProjections.ts:201-213对完整snapshot允许replayBeforeTurnCompletion，普通durable消息仍在165-181按完成turn过滤；CompactionEngine.ts:348-375的展示compact_completed先于后续持久化。上述仅相关符号read/partial，路径猜测失败不计覆盖。

本轮推进X03、四场景替换/运行断连及UNI-03/05/06/07/08，沿用[D既有X12恢复边](../D/issues.md)，不新增B ID或修改相邻台账。正常保存后确定位置挂起不是B-X03-001忽略取消的迟到候选反例，也不关闭A-COMPACT-001或B六项open。13条M partial、X03 partial、X08 blocked、五P1/一P2 open、UNI partial/blocked及goal active保持；共同验收仍缺。只写B文档，无生产/测试/公共协议修改、commit/push/deploy或memory写入。收尾检查另列。

收尾检查：18份Markdown、137处本地链接、15个shell块zsh -n及15个外层Node程序node --check通过，行尾空白/fence与B路径git diff --check通过；13条模块read/partial、X08 read/blocked、五P1/一P2 open断言保持。ps核对82070/82080/82111/82116/82338/82536/82546/82589/82596/83175/83185/83213/83223/83313/83323/83341/83346/83554均无存活；22538/74519通过、50626/78965失败均terminal，无待完成会话。B外unstaged numstat前后仍为既有pnpm-lock.yaml 419新增/415删除；分支standalone_alpha1_clean_1009、HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1不变，既有dirty工作保留。所有本轮文件写入仅B台账与复跑说明；完整目标未验收，保持active。

## X03 完整 Gateway auto snapshot 保存后主动 dispose（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)新增独立B_LOCAL_AUTO_SAVE_DISPOSE=1，显式legacy/256窗口/64输出及NO_TOOL_SCHEMA文本控制。只在内存包装原JsonlTranscriptWriter.recordCompactionReplacement：实际append完成、独立restore/query原receipt后发起公开local.dispose；writer回调不await自身排空，一次microtask后确认dispose尚未完成并正常返回。保持真实WebSocket连接；释放返回点、重连及跨进程恢复分别断言。不是生产磁盘故障，也不证明全资源树、权限/工具或Linux/nsjail。

79839/exit0，runner86893/监督86903/原86911/stdio86918/恢复87308，B_LOCAL_GATEWAY_ASSERTIONS pass。实际normal summary HTTP200/19消息、144 text deltas/STREAM_END，emergency HTTP200/4消息、122 deltas/STREAM_END；signal提供且未省略/未在stream end取消，附加title HTTP200/2消息另列。首delta raw26，title metadata后到27。输出部分因并行读取截断，不能声称完整raw stdout留存；终态与完整断言通过事实保留，不据此重复计数。

原turn_started18/entryb8a70d85-d980-4252-9968-20febb252094，accepted_input19/receipt7b025cc4-1bbf-46a4-bd7b-bad2e4810bf1，operation started21/entry3a2a8cf8-9d20-4235-80fd-a4244687907e、accepted22/entrybce8f964-81b5-4032-b5cf-a28427c3b0af。durable compaction_started26/entry6bcf7c74-1990-48b3-8c04-5b3fd6708fb6、operation5253ab8d-7feb-4122-859d-b6a013e29771/trigger auto；title metadata27/entrya91109fd-5716-4641-b66d-def7b675d01a。

原唯一boundary28/entryf50f0f4f-23cf-4e2f-ac9c-b9d7c2b85982、runtime receipt8cbeee23-9d72-4f8a-933d-98ac2c1f5a1d、commit operation83336a9d-409e-4731-85ce-3814fae99137。snapshot三条为compact标记、实际summary、原accepted input；metadata compactionId3d3371b6-3c0d-46cf-9af1-02abcbbec37e/trigger reactive/tier emergency，preTokens251/postTokens10596/target115/finalBudget192、summarySucceeded/checkpointMerged true，仍带context_overflow_after_emergency_compaction。真实摘要与持久snapshot已保存，不等于预算满足或受压turn成功。

dispose resolve raw33：匹配compaction_completed29/entry649f1486-45d2-4fe7-82b4-def9dcdedeb4/原durable operation，保留overflow error；operation terminal30/entryde630f9f-edad-4017-99d9-557f18cacd91/outcome cancelled/result aborted；step_completed31 aborted、唯一turn_result32/entrybb7c55fd-15bd-41ad-82cd-0c607e635d40/receipt42ac0898-19a8-4cfd-9713-557d7f362106、metadata33/entry87a4171a-f95a-47cd-b66e-3c8b0e45c2a1。project disposed/sessionLeases0，已观察stdio86918不存在。保存点、resolve、重试及新turn后均独立restore/query唯一原boundary/receipt；79839断言磁盘cancelled terminal，未直接调用ledger.recover，不追溯扩大覆盖。

公开run从保存点running/revision6/lastSeq5到resolve aborted/revision8/lastSeq7。持久7事件为turn_started、input_accepted、auto compact_started/completed success、reactive compact_started/completed success、turn_completed aborted_streaming。保持连接的原client实际收到全部7事件、无异常；server seq0至6非final、seq7 final均sent=true，只指OPEN时调用send，不代表应用ack。原binding generation1，新generation2/connectionb063fff5-915d-4a59-a906-a09388e8c3ae。新binding及独立Gateway同请求完整重放原7事件，完整query/disk相等、日志/模型0。

恢复87308实际HTTP200/5消息，非system4逐项精确等于原三条snapshot加新input；raw33→57、新success56、正式restore57/diagnostics[]。新turn后原完整query仍aborted/rev8/7事件、原33条entry逐字段及原始字节前缀不变，旧compaction completed/旧turn aborted及原唯一receipt不变。原86911在业务settled、dispose及重连断言完成ready之后才由监督SIGKILL，不能算在途宿主崩溃；恢复child/监督/SSH exit0，finally清理已完成。

对应已读LocalGatewayLifecycleBundle.ts:30-87、AgentHandle.ts:244-300、SessionRouter.ts:421-454的停止admission/等待active run/释放owner，以及TurnRunner.ts:485-514,631-637、JsonlTranscriptWriter.ts:184-199的先保存后闭合bracket；sessionOperationLedger.ts:34-51区分terminal/incomplete。仅相关符号read/partial。与首delta dispose的failed/零boundary/5事件、保存后socket断连的7持久事件但client5/project active/lease1、保存后SIGKILL的旧bracket无终态分别登记。保存后正常返回不关闭B-X03-001迟到取消候选无boundary/pending反例；推进X03、主动卸载及UNI-03/05/06/07/08，13条M partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持，goal active。

加强复跑78147/exit0：runner89121/监督89131/原89140/stdio89147/恢复89297，完整本轮摘要输出可读、B_LOCAL_GATEWAY_ASSERTIONS pass；normal真实HTTP19/240 deltas、emergency HTTP4/223 deltas均STREAM_END且signal未取消，附加title HTTP2先完成。title时序使operation started22/accepted23、compaction_started27，不套用79839的sequence26。原durable compaction operation3da7d585-b964-49ac-aae0-b5357a57779c/started entry55a86852-c257-47b0-b27f-eb554ae33d72；boundary28/entry46dc9550-fdc8-4aa5-b26e-4f101b48dcf8/receiptd6787771-5e50-4d6b-8bff-4b5ef7c026ea/commit operationf420ca20-c4f7-4b07-90da-fcc395861ca6。metadata preTokens344/postTokens10695/target115/finalBudget192仍overflow，单snapshot3；completed29/entry58190103-f8fc-4e48-9940-976f744dcbaa、cancelled terminal30/entrye3cdc038-4f57-48cd-b1bb-3c2ab4fe30d8、aborted32/entryfbfd5fcc-9ba7-4b7f-af65-5eba0de39a50/result receipt5ae152bc-1bb6-4de5-a914-6c51dfcd9ced，raw33。

本轮新增的ledger断言只限AUTO_SAVE_DISPOSE：从各点实际JSONL构造原SessionAgentLoopOperationLedger，以原started身份recover；原宿主新binding重试、独立恢复重试、新turn完成后三处均terminal/resolution.outcome cancelled/result.type aborted，不再只有磁盘字段推论。三处resolution.messages仍17条旧history/input，并非三条已存snapshot；本轮没有断言两者应相等或执行高层同operation恢复。sessionOperationLedger.ts:270-282,316-323按原terminal复制messages，agentLoopSidecarClient.ts:608-623的恢复分支读取resolution并返回terminal；只读这些调用边，不能把Gateway registry重放当作sidecar terminal恢复分支已实测。取消后sidecar Context是否完成projection及原operation高层恢复合同仍待共同复验，不新增重复B问题。

加强组同样project disposed/lease0、stdio89147退出；run aborted/rev8/7事件，原client7事件，新binding generation2/connection65477557-d703-4cdc-a5ca-330c5101aa98。重连/独立恢复全量query/disk/重放相等且日志模型0，原receipt每点唯一。恢复实际HTTP200/5消息、非system4精确snapshot3加input；raw33→57/success56/restore57 diagnostics[]，旧query/原字节前缀/旧终态保持。原worker业务settled/ready后SIGKILL，恢复/监督/SSH exit0、finally完成，无在途崩溃推论。

| auto故障时点 | 持久compaction/原turn | 客户端与跨重启原请求 | 已观察释放/限制 |
| --- | --- | --- | --- |
| 首summary delta主动dispose（94893/14838） | failed、零boundary；cancelled/唯一aborted | 原client5，恢复完整5，日志模型0；新HTTP旧history/input | project disposed/lease0、stdio退出；无完整迟到summary |
| snapshot保存后socket断连（21927） | completed、单boundary/receipt；cancelled/唯一aborted | 原client5，恢复完整7，日志模型0；新HTTP snapshot3加input | project active/lease1、stdio退出；不是卸载 |
| snapshot保存后dispose（79839/加强78147） | completed、单boundary/receipt；cancelled/唯一aborted，78147 ledger terminal/cancelled | 原client7，恢复完整7，日志模型0；新HTTP snapshot3加input | project disposed/lease0、stdio退出；只覆盖已观察资源 |
| snapshot保存后writer返回前SIGKILL（74519） | 单boundary/receipt但旧bracket无终态、无turn_result；ledger incomplete | 原持久5/恢复5，interrupted；新HTTP snapshot3加input，旧操作不结算 | stdio5秒仍在后人工清理；确定位置挂起注入 |

四种时点补X03及UNI-03/05/06/07/08，不能相互替代，也不替代启动缺失/实现替换/跨owner共同验收。原两个P1及全部六项open、13条模块partial、X08 blocked保持。仅B文档写入，goal active。

本轮收尾检查：18份Markdown/147处本地链接、15个shell块zsh -n、15个外层Node程序node --check通过；13条模块read/partial、X08 read/blocked、五P1/一P2 open及空白/fence断言保持，B路径git diff --check通过。ps核对86893/86903/86911/86918/87308及89121/89131/89140/89147/89297均不存在，78147已terminal exit0，无待完成会话。B外unstaged仍只有既有pnpm-lock.yaml 419新增/415删除；分支standalone_alpha1_clean_1009、HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1不变，原有staged/dirty工作保留。只更新B四台账与内嵌复跑说明，无生产/测试/公共协议、相邻台账、commit/push/deploy或memory写入。当前仍缺高层同operation恢复与Context投影/完整资源树/跨owner共同验收，不标目标完成。

## X03 保存后 dispose 的 ledger runtime 消费（2026-10-18）

上节78147只有独立ledger查询，本轮[完整local命令](reproduce-local-gateway-compaction.md)加B_LOCAL_AUTO_LEDGER_CONSUMER=1，仅与AUTO_SAVE_DISPOSE组合。在独立恢复child加载实际原JSONL后，用原SessionAgentLoopOperationLedger、原session/turn/run/operation/idempotency身份、Transcript replay的snapshot3作为输入，直接调用原createAgentLoopSidecarRuntimeFactory；默认createStdioAgentLoopSidecarConnectionFactory启动真实源码CLI，保留真实hello/capabilities/默认factory装载。探针仅包装连接记wire及查询ledger，模型/工具端口调用即失败并计数；不替换握手响应、ledger结果或runtime终态。不经过Session.submit/TurnRunner或Gateway registry，不能把它称原turn经公开admission重新执行。

65486/exit0，runner91605/监督91615/原91623/原stdio91630/独立恢复91798，B_LOCAL_GATEWAY_ASSERTIONS pass、恢复child与SSH exit0、finally完成。工具输出预算导致中部被截断，没有保留本次consumer行的完整新binding/stdio PID值；本轮全部内嵌断言通过，不能追溯声称完整stdout留存。无需仅因展示截断重复真实provider任务，覆盖按已执行断言登记。

原真实provider normal HTTP200/19消息/140 deltas及emergency HTTP200/4消息/163 deltas均STREAM_END，signal未省略且未在流结束取消；附加title HTTP2另列。原operation started22/accepted23、durable compaction_started27/entryd0d389db-492d-4219-a21a-5b3e465b832c/operatione7108653-5696-4a93-a30c-2e16ff8ccd61。唯一boundary28/entry03e8fc30-81a8-41c6-9ed3-beaa78dc49e0/receipta99c4da9-c76d-4071-98c3-201b98b7eb10；snapshot3，preTokens246/postTokens10638/finalBudget192，仍overflow。保存点公开run running/revision7/lastSeq6，此时展示层已多收到reactive completed，不能硬套此前保存点rev6/5事件；领域bracket尚待writer返回。resolve后仍唯一compaction completed29、cancelled operation30、aborted turn32、raw33，公开aborted/rev8/7事件，资源disposed/lease0及原stdio退出。

消费者执行的断言：新真实握手moduleInstanceId与原operation binding不同；ledger.recover只调用一次，命中terminal/cancelled；完整wire精确[{kind:request,method:hello},{kind:request,method:capabilities}]、无execute；生成器仅yield一次turn_completed/result aborted，return.result逐字段等于原resolution.result、return.messages逐字段等于原resolution.messages且length17。输入messages.length3，执行端口计数0/原Gateway modelCalls增量0，前后实际JSONL逐字段相等；连接close返回后探针观察到的新stdio PID均不存在。该绿色证明runtime确实消费原terminal，不证明返回17条应替代当前Context或高层Session接受旧turn，也没有真实provider恢复执行。

随后同请求经真实WebSocket重放原7事件，完整query/disk及receipt断言保持、日志模型0；实际新turn HTTP200/5消息、非system4精确snapshot3加input，原33条及字节前缀/旧query/旧终态保持，raw33→57、新success56、正式restore57/diagnostics[]。已保存Context与旧operation terminal messages的不同消费者分开记录。原worker业务settled/ready后才SIGKILL，不是执行中的宿主崩溃。

逐行核对agentLoopSidecarClient.ts:238-257的factory注入、307-440的run/关闭、608-623的ledger先于execute分支、1061-1077的当前binding身份构造、1421-1463的terminal复制及result/outcome校验；sessionOperationLedger.ts:294-323区分sameIdentity与sameDurableOperation、后者忽略request/attempt binding；stdioAgentLoopSidecarConnection.ts:65-94,123-144的真实spawn/exit listener/关闭等待；sidecarHostModulePorts.ts:183-225的默认module composition。仅上述相关符号read/partial。最初查询不存在的agentLoopSidecar.ts和tests/agent/modules/agent-loop-session-resume.spec.ts失败，不计阅读覆盖；实际文件按已定位路径读取。

本轮补X03、四场景替换/卸载及UNI-03/05/06/07/08的具体消费者证据；仍缺Session/TurnRunner高层原operation恢复、取消后的sidecar Context投影、完整资源树和跨owner共同验收。B-X03-001迟到取消候选无boundary/pending反例未覆盖，原两个P1及全部五P1/一P2 open、13条M partial、X08 blocked和UNI partial/blocked保持。只写B台账/复跑说明，无生产/测试/公共协议修改、commit/push/deploy/memory写入，目标active。

本轮收尾：18份Markdown、151处本地链接、15个shell块zsh -n及15个外层Node程序node --check通过；空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open及B路径git diff --check通过。65486已terminal exit0，ps核对91605/91615/91623/91630/91798均不存在，consumer内部另断言本次观测stdio均退出；无待完成会话。B外unstaged仍既有pnpm-lock.yaml 419新增/415删除，分支standalone_alpha1_clean_1009及HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1复核保持。现有dirty工作保留，未把本轮局部通过记为阶段完成或验收。

## X03 保存后 dispose 的原生 Session 重试（2026-10-18）

上节只实测直接runtime消费者，本轮[完整local命令](reproduce-local-gateway-compaction.md)新增B_LOCAL_AUTO_HIGH_LEVEL_RETRY=1，仅配合AUTO_SAVE_DISPOSE。原Gateway和独立恢复Gateway均退出后，第三child读取同一份真实JSONL，原resumeAgentSession执行storage.restore/领域恢复/Session装配；保留原turn/run/operation/idempotency身份重试原message。runtime factory只包计数，连接与模型/工具端口为调用即失败探针，不伪造ledger或admission结果。入口为原生Session API，不是WebSocket/Gateway registry；无真实provider执行的重复turn拒绝不计为模型恢复成功。

55610/exit0，runner93442/监督93452/原93458/原stdio93467/恢复93804/ledger consumer stdio93816/原生Session child93845。B_LOCAL_GATEWAY_ASSERTIONS pass；原worker业务settled/ready后SIGKILL、恢复child/第三child/SSH exit0，finally清理完成。本轮工具完整结果先保存在会话工具store，再按关键字段输出，未受前轮stdout展示截断影响；runner缩写events数组会将字符串事件名显示为null，此为摘要器把字符串当对象读取type，原内嵌断言实际核对事件名，不能将null解释成业务事件。

原真实normal summary HTTP200/19消息/139 deltas、emergency HTTP200/4消息/133 deltas均STREAM_END且signal未省略/未取消，附加title HTTP200/2消息先到。operation started22/entry33a3f514-c69d-4324-8243-619a67d37e6e、accepted23/entry6aac1750-c7a6-419c-829e-b62bed114b76；compaction_started27/entry5df3d8c9-192c-4bd4-b5d8-20319bd42f71/operation28442b02-5cc9-4d59-9181-3a24c75e403b。boundary28/entryb75e6a44-a179-4ff7-a476-e614412ef23f/receipt60e09631-75ae-47ab-a0a6-66f69b0dbe12/commit operationf26f885c-06fe-4563-b336-fdbce82c5ccc，snapshot3；preTokens246/postTokens10608/target115/finalBudget192仍overflow。保存点run running/rev7/6展示事件；resolve completed29/entry40994234-6b47-48a5-b3cf-d69786f04cca、cancelled terminal30/entrye445d3d3-4fc3-4811-a96c-77f597ffc65e、唯一aborted32/entry07387cfc-8b3a-4f72-ad09-4ae3103d773f/result receiptca58622b-c56d-451b-a8ef-95185d72f7c1，raw33、run aborted/rev8/7事件、project disposed/lease0及已观察stdio退出。

独立恢复93804再次实际消费ledger：旧instance pilotdeck-agent-loop-instance-rbfhouqze6，新instance pilotdeck-agent-loop-instance-m86zwowr3d，generation亦不同；真实stdio93816握手bindings一致，wire仅hello/capabilities、输入snapshot3/返回terminal17、单turn_completed aborted、portCalls/modelCalls0、entriesUnchanged true及stdio alive false。随后Gateway同请求重放7事件/日志模型0、原query/disk及receipt相等；真实新turn HTTP200/5消息/5 deltas，非system4精确snapshot3加input，raw33→57/success56、旧query/字节前缀不变及restore57 diagnostics[]。不追溯把65486缺失的完整binding/PID输出补成已保留。

第三child93845恢复57条日志后，以原turn auto-local和原run/operation提交。实际异常SessionDomainValidationError/code duplicate_turn_start/message Turn auto-local has already started；原始事件名数组精确['session_started']、无turn_completed，runtime runs0/connects0/portCalls0。日志57→58，仅新增session_metadata/sequence58/entryd4753501-de01-4878-a80d-baaeb4a53334；原57条逐字段及原始字节前缀不变、原唯一boundary/receipt可独立restore查询，旧compaction completed/operation cancelled/唯一turn aborted不变，ledger仍terminal/cancelled/aborted。正式storage.restore58 diagnostics[]。因此原生Session拒绝重复业务turn而非消费旧ledger，也不是零写入；未运行同一恢复Session中的后续新turn，不把Gateway新turn的成功迁移到该入口。

| 恢复入口 | 本次实际行为 | 持久事实/限制 |
| --- | --- | --- |
| Gateway真实WebSocket同请求 | 完整回放原7事件/aborted，模型与日志0增量 | registry去重；不是Session重新submit |
| 直接sidecar runtime factory/默认stdio | 新binding真实握手后命中ledger，只发hello/capabilities，返回原aborted及17消息 | 输入snapshot3，JSONL不变；绕过Session admission，不证明Context投影 |
| 原生resumeAgentSession/原turn submit | yield session_started后duplicate_turn_start，runtime run/连接/执行0 | 仅追加metadata58；旧snapshot/receipt/终态保持，未重放旧terminal |

本轮逐行核对src/session/resume/resumeAgentSession.ts:65-135的storage.restore/Replay/createSession及rollback；AgentSession.ts:181-213,235-275的先yield session_started再交TurnRunner；TurnRunner.ts:274-345的startTurn失败仍finally finalize、826-834 reappendTail；SessionDomainValidation.ts:112-119拒已有turn；SessionMetadataStore.ts:80-96持久metadata快照。只登记这些符号read/partial。初次误查src/agent/session/resumeAgentSession.ts及不存在的AgentSessionResumeRuntime.ts未计覆盖，实际按src/session/resume/resumeAgentSession.ts定位。

补X03/四场景跨重启与UNI-03/05/06/07/08的高层拒绝分支，不关闭B-X03-001迟到取消无boundary/pending或原两个P1；五P1/一P2均open、13条M partial、X08 blocked、UNI partial/blocked保持。高层Session旧terminal可恢复交付、取消后Context投影、完整资源树及跨owner共同验收仍未证明，目标active。只写B四台账及内嵌复跑说明，无生产/测试/公共协议、相邻台账修改或commit/push/deploy/memory写入。

本轮收尾检查：18份Markdown/155处本地链接、15个shell块zsh -n和15个外层Node程序node --check通过；空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open及B路径git diff --check通过。55610 terminal exit0；ps核对93442/93452/93458/93467/93804/93816/93845均不存在，无待完成会话。B外unstaged仍只有既有pnpm-lock.yaml 419新增/415删除，分支standalone_alpha1_clean_1009、HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1未变，原有dirty工作保留。未将三入口局部证据记为原目标完成。

## X03 原生 Session 拒绝旧 turn 后同实例续跑（2026-10-18）

前轮55610在旧turn拒绝后立即dispose；本轮[完整local命令](reproduce-local-gateway-compaction.md)加B_LOCAL_AUTO_HIGH_LEVEL_NEXT=1，保留同一resumeAgentSession实例。先完成原身份重复submit及metadata/receipt验证，再提交新turn high-level-next；原runtime factory/default stdio CLI和真实Qwen HTTP，模型端口prepare显式大窗口/无tools/toolChoice none，不替换Session admission、storage或ledger。不计作全工具/默认provider routing验收。

90633/exit0，runner95094/监督95104/原95134/原stdio95141/恢复95348/consumer stdio95403/原生Session95527/新turn stdio95534。原worker业务settled/ready后SIGKILL、恢复与第三child/SSH exit0，B_LOCAL_GATEWAY_ASSERTIONS pass，finally完成。原真实normal summary HTTP200/19消息/116 deltas及emergency HTTP200/4消息/116 deltas均STREAM_END且signal未取消，附加title HTTP2另列；非预算满足或受压turn成功。

原durable compaction_started26/entry2e673b46-e661-43ae-ba00-f52ce8c72d25/operation91f0d6d0-3d69-45dc-ba80-81fab37a02ad；boundary28/entryb2057f73-7127-4580-8334-00b5a0ba6fce/receipt39877e8c-e844-4b6a-a3b6-e515406db2d6/commit operation85868b1b-112b-4105-9ec7-70b1d0717fff，snapshot3/preTokens223/postTokens10591/target115/finalBudget192仍overflow。resolve raw33，匹配completed29/entryd48ce795-0942-4c3a-b137-fdcd9a0f8dc6、cancelled terminal30/entryd1d25148-d673-4e43-b6d3-8f00e77b87a0、唯一aborted32/entryad4a54cf-975e-48a4-bf9e-93612c32e30e/result receipt8d2e0012-73b3-4c3d-84b9-d271f7c307ef；project disposed/lease0及stdio退出。独立Gateway先完成原7事件重放/ledger消费与真实新turn，HTTP5/非system4精确snapshot3加input、raw33→57及restore57通过，旧query/前缀保持。

原生Session95527首先原turn submit仍duplicate_turn_start、eventTypes精确['session_started']、runtime runs0/connects0/portCalls0，实际只有metadata58/entrycf8dc93b-1a13-4e2a-bb73-0b275b02ed7d追加，restore58 diagnostics[]。保留该实例后新turn high-level-next实际runs1/connects1/prepares1/modelCalls1、wire execute1、工具portCalls0；HTTP200一次/6消息，B_LOCAL_HTTP_HISTORY mode high-level-retry/messages6/exactTextProjection true。完整请求逐项等于replayTranscriptEntries(metadata58之前完整日志).messages加新input；其history已经包含前一Gateway恢复成功的restart-local输入/答复，所以不是仅snapshot3加input，也未采用ledger旧17消息。

新turn事件包含session_started/setup_completed、turn_started/input_accepted、model_request_started/model_event、assistant_message/stop_requested、唯一turn_completed success和session_ended；单turn_result，日志58→78。原58条逐字段保持，原始JSONL前缀保持；原compaction completed、operation cancelled、唯一aborted、boundary/receipt均未改写，ledger恢复仍terminal/cancelled/aborted，原receipt独立restore/query唯一。正式storage.restore78 diagnostics[]；观察新stdio95534在runner返回后alive false。此为同一恢复Session的新turn可用及持久历史选择局部证据，不能证明旧turn的公共终态重放或旧sidecar Context完成投影。

逐行增量核对AgentSession.ts:275-290在submit finally settle(undefined)及dispose行为、359-376优先持久conversation投影、402-414从replay创建state；复用resumeAgentSession与TurnRunner/ledger/stdio已读边，仅这些符号read/partial。前置定位src/config/loadPilotConfig.ts不存在，未计覆盖。编辑阶段修正新增内嵌model对象缺闭括号，未启动失败业务组；第一次多hunk补丁因定位文段失败未写入，再按实际行修正。外层node --check不解析worker字符串，实际三child运行才提供嵌套worker语法证据，二者分别登记。

推进X03、四场景卸载/跨重启及UNI-03/05/06/07/08；前轮同实例后续新turn未测项已有本轮局部证据。原turn高层重放仍被admission拒绝、取消后sidecar Context投影/完整资源树/跨owner共同验收仍未证明，不关闭B-X03-001迟到pending、原两个P1或其余问题；13条M partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持，目标active。只写B四台账及复跑说明，无生产/测试/公共协议、相邻台账修改或commit/push/deploy/memory写入。

本轮收尾检查：18份Markdown/159处本地链接、15个shell块zsh -n及15个外层Node程序node --check通过；空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open和B路径git diff --check通过。90633 terminal exit0；ps核对95094/95104/95134/95141/95348/95403/95527/95534均不存在，无待完成会话。B外unstaged仍既有pnpm-lock.yaml 419新增/415删除；分支standalone_alpha1_clean_1009、HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1复核不变，原dirty工作保留。未把新turn可用计作原目标完成。

## X03 保存后 dispose 的 sidecar Context 观测（2026-10-18）

前轮旧ledger resolution17/持久snapshot3只有查询与恢复消费者对照，本轮[完整local命令](reproduce-local-gateway-compaction.md)加B_LOCAL_AUTO_PROJECTION=1，仅配合AUTO_SAVE_DISPOSE。监督仅在临时root写projection-factory.mjs，环境选择该factory；包装调用原createSidecarExecution，在实际stdio子进程同模块ContextStore.prototype.snapshot/validate/apply上记录调用及原方法结果，原Loop生成器逐项转发并在finally记录所有被观测store的snapshot/receipts。原工厂、真实provider、host保存与取消路径不替换；同步appendFileSync观测会影响时序，因此只证明本次观测路径，不称默认无观测时序或全部取消顺序。临时文件finally删除，repo仅B文档写入。

50697/exit0，runner96867/监督96877/原96929/实际stdio96941/恢复97074，B_LOCAL_GATEWAY_ASSERTIONS pass，原业务settled/ready后SIGKILL、恢复child/SSH exit0、finally完成。真实normal summary HTTP200/19消息/134 deltas、emergency HTTP200/4消息/124 deltas均STREAM_END且signal未省略/未取消，附加title HTTP2另列；小窗口保存metadata仍overflow，不能称预算满足或受压任务成功。

原durable compaction_started27/entry036cbdd3-af6e-4728-8588-df95edfa1755/operationca4b4712-9028-4317-a719-a5ff986026a0；boundary28/entry1f31d66c-5b83-44ce-95de-a11d40aa19b4/receipt34ed5009-0b3c-4729-bd41-e5a251df7325/commit operation258335c6-f994-4449-9bb4-ef946a613e24，snapshot3、preTokens241/postTokens10598/target115/finalBudget192，error context_overflow_after_emergency_compaction。dispose resolve raw33、匹配compaction_completed29/entry80ac5b83-4ccd-42d1-a8e7-09812ff5280a、operation cancelled30/entry952e78f3-6912-4c83-ab7c-5a8243868ecb、唯一aborted32/entryad9d55b2-df7c-43f2-a38d-2f0b47e2b1a6/result receipt53f0ab41-fc9f-481a-86bc-480eefec7503；project disposed/lease0、stdio96941不存在。

子进程观测文件精确两行：compact-validate/revision0/messages3，以及loop-final/aborted true/result aborted/returnedMessages17。唯一Context id b6ccaa16-c4cc-4942-977b-855495fed7c7，返回点revision0/17条原history/input、receipts[]；无compact-apply-attempt/compact-apply-return。首次业务组内仅断言单loop-final并输出完整rows，随后从本轮保留完整工具输出二次执行严格断言，validate1/apply0/唯一store/revision0/messages17/receipt0/aborted全部通过；已将相同条件写入复跑命令，未另起真实业务组，不追溯称首次内嵌已包含加强断言。包装apply仅在operation.type compact记录，snapshot仍能读到任何其他mutation的revision/receipt；此处零全部mutation receipt与初始17条逐项输出一致。

实际Gateway原client收到7事件，重连/独立恢复同请求完整重放原7事件、日志模型0、完整query/disk及原receipt保持。恢复97074真实HTTP200/5消息/5 deltas，非system4精确snapshot3加input；raw33→57、正式restore57 diagnostics[]，旧query/字节前缀及旧compaction completed/cancelled operation/aborted保持。于是本次保存成功/领域bracket闭合，与原sidecar没有compact mutation同时成立；跨重启使用的是持久snapshot，不是原sidecar未投影的17条。没有直接观测host-to-sidecar响应是否被消费，不把调用边推断扩为完整wire时序事实。

源码对应read/partial：AgentLoop.ts:441-442建立并绑定唯一ContextStore；loopContext.ts:94-123在await save后确认receipt再apply；ContextStore.ts:80-102,120-150的snapshot/receipts/validate/apply发布。host sidecarDefaultModuleDispatcher.ts:294-305 await commitCompaction后返回receipt，TurnRunner.ts:485-514先保存再闭合bracket；agentLoopSidecarClient.ts:1121-1152 await dispatch并缓存响应后send；agentLoopSidecarServer.ts:137-144只resolve仍pending且connection匹配的response，486-518在abort时删除pending/reject。上述支持取消可以先于保存响应消费的解释，但本轮未记录完整wire/abort先后，不宣称已独立证明具体response丢弃时点。最初猜测sidecarModuleProxies.ts不存在，未计覆盖。

本轮补X03及四场景主动卸载、UNI-03/05/06/07/08的直接Context证据。前轮“未观察取消后sidecar Context”在本探针分支已有局部观测，历史未测说明不追溯改写；同观测无取消正对照、其他取消顺序、旧turn公共终态恢复、完整资源树和跨owner共同验收仍缺。五P1（含原两个P1及B-X03-001迟到候选无boundary/pending）和一P2共六项保持open，13条模块partial、X08 blocked、UNI partial/blocked保持，目标active。无生产/测试/公共协议、相邻台账修改或commit/push/deploy/memory写入。

本轮收尾检查：18份Markdown/163处本地链接、15个shell块zsh -n及15个外层Node程序node --check通过；空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open及B路径git diff --check通过。50697 terminal exit0；ps核对96867/96877/96929/96941/97074均不存在，无待完成会话。B外unstaged仍既有pnpm-lock.yaml 419新增/415删除，分支standalone_alpha1_clean_1009及HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1复核保持，原dirty工作保留。新观测未记为原目标完成。

## X03 Context 观测无取消正对照（2026-10-18）

前轮50697已记录取消组validate1/apply0，本轮[完整local命令](reproduce-local-gateway-compaction.md)加B_LOCAL_AUTO_PROJECTION_BASELINE=1，保留相同临时factory/ContextStore原方法包装、原Gateway/default stdio和真实provider，跳过保存点JsonlTranscriptWriter包装及local.dispose。固定history/legacy/256窗口/64输出及无tools请求控制保持；真实summary响应内容未冻结，因此是相同机制局部对照，不是相同摘要字节的严格因果实验。同步观测写入仍可能改变时序，原实现结果未替换。

85734/exit0，runner98580/监督98590/宿主98617/实际stdio98627，B_LOCAL_GATEWAY_ASSERTIONS pass。normal summary HTTP200/19消息/117 deltas、emergency HTTP200/4消息/108 deltas均STREAM_END且signal未取消；附加title HTTP200/2消息另列。原宿主业务完成/正式restore/正常local.dispose后ready才由监督SIGKILL；本baseline分支跳过恢复Gateway，不能称本组跨重启业务验证，SSH exit0/finally完成。

durable compaction_started26/entry49efaba3-ccbf-4be9-aa80-bb5ab30ec082/operationf3080046-ba38-4a25-baef-f27201b82d57；boundary28/entryf4c9fd44-ad99-451d-b272-9e8808683281/receipt9404d3f1-7cca-4c99-9ebc-62fd1a1df2eb/commit operation4fd4dbb4-fe7b-4bcd-b9b6-8f232387c4f5。snapshot3/metadata preTokens224/postTokens10583/target115/finalBudget192仍context_overflow_after_emergency_compaction；completed29/entryd07c1f85-12e8-46c1-8049-75a4865ae41e保留overflow error。operation terminal31/entrybd9d2cf9-3fdc-46cd-acf8-2dc2a7ab916d/outcome failed/result error，唯一turn_result33/entry796dd474-9d48-48c1-bb1b-82beb7d7a611/result receipt343841f3-6722-4aa7-b940-6388bd972213；raw34/正式restore34 diagnostics[]。Gateway run completed/revision11/lastSeq10，finishReason prompt_too_long及error事件；completed状态只表示终止，不能当success或预算满足。

子进程完整观测顺序：compact-validate/rev0/messages3、compact-apply-attempt/rev0/原commit receipt、compact-validate/rev0/messages3（原apply内部再次validate）、compact-apply-return/rev1，最后loop-final/aborted false/result error/returnedMessages3。唯一Context aac9322f-97e3-48f2-8885-129ce799b1f7；单mutation c162510f-059e-4ba5-b384-8bc2decbdee9、operation与宿主commit operation相同，beforeRevision0/afterRevision1、added3/removed17/updated0，三个source mapping分别指向原17消息。mutation commitReceiptId精确等于boundary runtime receipt，applied.messages与readCompactSnapshot逐字段相等；返回点store snapshot/messages仍精确snapshot3且唯一receipt一致。上述均在本次内嵌运行中断言，不仅输出观察。

| 同一Context包装 | compact validate | compact apply | 返回点Context | 宿主与原turn |
| --- | --- | --- | --- | --- |
| 保存后dispose 50697 | 1 | 0 | revision0/17消息/receipt0，Loop aborted | snapshot3/completed；operation cancelled/turn aborted；跨重启HTTP snapshot3加input |
| 无取消85734 | 2（含apply内部校验） | attempt1/return1 | revision1/3消息/receipt1，Loop error且signal未abort | snapshot3/completed；operation failed/turn error prompt_too_long；本组仅restore34 |

相同包装可记录正常apply，排除“包装始终看不到apply”的局部解释；未冻结真实摘要和完整调度，不据此量化取消风险或覆盖所有顺序。复用已读ContextStore/loopContext/TurnRunner/sidecar边，不增加外组模块覆盖。保存后取消精确wire时序、旧turn公共终态恢复、全资源树与跨owner共同验收仍缺，13条M partial、X08 blocked、五P1/一P2 open（含原两个P1）及UNI partial/blocked保持，目标active。仅B四台账与复跑说明写入，无生产/测试/公共协议、相邻台账修改或commit/push/deploy/memory写入。

本轮收尾检查：18份Markdown/167处本地链接、15个shell块zsh -n及15个外层Node程序node --check通过；空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open及B路径git diff --check通过。85734 terminal exit0；ps核对98580/98590/98617/98627均不存在，无待完成会话。B外unstaged仍既有pnpm-lock.yaml 419新增/415删除，分支standalone_alpha1_clean_1009和本轮起始HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1保持，原dirty工作保留。正对照未记为阶段完成或原目标验收。

## X03 保存后 dispose 的 commit 调用取消时间线（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)在AUTO_SAVE_DISPOSE/AUTO_PROJECTION基础上加B_LOCAL_AUTO_COMMIT_TIMELINE=1。临时factory仅包装原callModule的turn/commit_compaction调用和原abortSignal监听，记录原调用返回或原异常并原样传播；继续调用原createSidecarExecution/ContextStore。同步写观测记录可能改变时序，不视为所有调度的证明，也没有替换Module响应或取消实现。

98001/exit0，runner99934/监督99945/原宿主193/stdio215/独立恢复380；PID从999xx回到低位为本次实际输出。B_LOCAL_GATEWAY_ASSERTIONS pass，原宿主在业务settled/disposed/ready后才SIGKILL，恢复child/SSH exit0、finally完成。不是在途宿主崩溃。完整工具输出保留后解析；基础Context/恢复断言在原运行执行，下列时间线顺序与commit身份在本轮保留输出上追加断言通过，随后加入复跑命令，未再启动业务组或追溯扩充98001内嵌断言。

原真实normal summary HTTP200/19消息/151 deltas和emergency HTTP200/4消息/147 deltas均STREAM_END、signal未取消；附加title HTTP200/2消息另列。durable compaction_started26/entryad872de0-5f91-4212-bfe3-2971d8c5c9d7/operation6ff98d57-ea4c-4697-a599-914312bf0180；唯一boundary28/entry33c8c96c-1bca-4a0c-b635-374fce297176/receipt56993ac8-494e-4aeb-93bf-7f64573d7ae3/commit operatione5267727-445f-40a4-bf95-90b6bea86291。snapshot3，preTokens257/postTokens10622/target115/finalBudget192，仍overflow，未称预算满足或受压turn成功。

| stdio215进程内order | 原观测 | 关联事实 |
| --- | --- | --- |
| 1 | compact-validate，revision0/messages3 | 尚未apply |
| 2 | commit-call，aborted false | operationId auto-local；commitOperationId精确等于上述boundary runtimeCommit.operationId |
| 3 | signal-abort，reason session_shutdown | 原abortSignal监听 |
| 4 | commit-reject，SidecarAbortError / Sidecar module call aborted.，aborted true | 原callModule Promise拒绝，无commit-return |
| 5 | loop-final，aborted true/result aborted/returnedMessages17 | 唯一Context fcc8a1ed-8e67-4179-9b1a-4c14176e40c0，revision0/17消息/receipt0；无compact apply记录 |

追加断言逐项核对kind精确数组、order1至5同一PID、call时未abort、abort原因/异常名/消息/aborted值、无返回/apply、Context状态，以及原宿主和独立恢复各次saved receipt的operationId/receiptId不变。宿主保存点run running/revision6/lastSeq5；dispose resolve后raw33，compaction completed29/entryc089a65d-d8c0-4dba-8ca7-a08c13c1a766，operation terminal30/entry037da559-c8b6-4a9c-a3b8-936aaf956efe/cancelled/aborted，唯一turn_result32/entrya7995fe5-6dd9-47a4-8971-7085ca8c60c8/result receiptee32630f-edfc-45f4-be67-28c83099431a。run aborted/revision8/lastSeq7，client与持久7事件，project disposed/lease0、stdio215已退出；正式restore33 diagnostics[]。

新binding及独立Gateway原请求重放7事件、日志/模型0；恢复新turn真实HTTP精确非system4条snapshot3加input，raw33→57/success56、正式restore57 diagnostics[]，旧query及原JSONL前缀不变。旧compaction completed、operation cancelled和turn aborted保持，成功新turn不结算其他旧unknown。原临时JSONL/观测文件已finally删除，留存证据为工具输出及可复跑命令。

本轮复核hostTurnCallbacks.ts:30-89：commitCompaction await原callModule后才校验receipt；agentLoopSidecarServer.ts:171-183 cancel abort原controller、486-518在abort时删除pending并拒绝SidecarAbortError、137-144仅在pending/connection匹配时resolve。只登记这些符号read/partial。实际观察证明等待中的原调用在取消后拒绝；未记录宿主response send或sidecar接收时点，不能把源码中的无pending忽略分支认定为本次实际response丢弃。

推进X03、四场景卸载/恢复及UNI-03/05/06/07/08的具体取消边；完整wire时序、旧turn高层终态恢复、全资源树及跨owner共同验收仍缺。13条M partial、X03 partial、X08 blocked、五P1/一P2 open（含原两个P1）与UNI partial/blocked保持，B-X03-001迟到取消无boundary/pending反例未关闭，目标active。只写B四台账及复跑说明，无生产/测试/公共协议、相邻台账修改或commit/push/deploy/memory写入。收尾检查另列。

## X03 取消后 commit 响应到达 sidecar stdin（2026-10-18）

上节只能看到原调用拒绝；本轮[完整local命令](reproduce-local-gateway-compaction.md)加B_LOCAL_AUTO_COMMIT_WIRE=1，须同时AUTO_SAVE_DISPOSE/AUTO_PROJECTION/COMMIT_TIMELINE。临时factory在原process.stdin增加data旁路监听，缓冲并解析完整NDJSON，只写cancel和匹配commit receipt响应的身份/order；不替换原输入、readline、server或Module响应，不提前结束流。与Context/callModule共用同进程单调order，同步观测仍会扰动调度，不能推广全部取消顺序。

27864/exit0，runner3499/监督3509/原3549/stdio3564/独立恢复3963；原worker业务settled/disposed/ready后SIGKILL，恢复child/SSH exit0，B_LOCAL_GATEWAY_ASSERTIONS pass、finally完成。完整输出先保留后按字段提取。原运行执行基础Context及前轮新增TIMELINE顺序/身份断言；下列WIRE精确顺序和receipt比较在完整输出追加断言通过，随后加入复跑命令，未追溯记为本次内嵌断言或重复起业务组。

| stdio3564进程内order | 观测 |
| --- | --- |
| 1 | compact-validate/revision0/messages3 |
| 2 | commit-call/operationId auto-local/commitOperationId 4a247c36-2007-40a1-9547-7af3c6bab554，aborted false |
| 3 | wire-cancel/operationId auto-local/reason session_shutdown，原stdin完整帧 |
| 4 | signal-abort/reason session_shutdown |
| 5 | commit-reject/SidecarAbortError/Sidecar module call aborted.，aborted true |
| 6 | loop-final/aborted/result aborted/returnedMessages17；唯一Context a7bab9b6-6855-4f69-991c-6cadf8aec553，revision0/17消息/receipt0 |
| 7 | wire-commit-response/ok true/inReplyTo module-call-w8wdn3kc5v/receipt dee519d8-608d-40de-8dd5-815e035632b0；commitOperationId与order2相同 |

完整输出追加断言核对上述七种kind精确顺序/order1至7同PID、cancel身份/原因，以及成功response的receiptId/commitOperationId等于实际已保存boundary的runtimeCommit。无commit-return或compact apply记录。直接证据为响应完整帧到达原stdin旁路监听时，原调用已经拒绝且Loop finally已记录；没有对server内部pending-map/response分支增加探针，因此“删除pending后忽略该response”仍是对应源码解释，不能冒充直接分支观测。更未证明所有失败响应/重连/其他generation顺序。

原真实normal summary HTTP200/19消息/150 deltas及emergency HTTP200/4消息/150 deltas均STREAM_END且signal未取消，附加title HTTP200/2消息另列。compaction_started27/entry78a63b71-2935-4d06-aabf-5b9f3b7269ba/operation977a52b6-9082-4d61-87fa-67d84329e262；boundary28/entry60d3c50a-2b7a-4282-b43c-5ad45a41fe85/receipt dee519d8-608d-40de-8dd5-815e035632b0/commit operation4a247c36-2007-40a1-9547-7af3c6bab554。snapshot3/preTokens257/postTokens10625/target115/finalBudget192，仍overflow。保存点run running/rev6/5事件；resolve raw33、completed29/entryb3d765d5-5174-4d5c-8f58-556ee29721b1，operation cancelled30/entry5da6b6fc-488d-450c-9ef1-ba7d1213d079，唯一aborted32/entry0bfe8789-1b4e-4d7e-acd7-00923fbc29e7/result receipt554c2e76-e6d5-401d-99df-e5c0ef69ee37。公开run aborted/rev8/7事件，client实际7事件，project disposed/lease0、stdio3564不存在，正式restore33 diagnostics[]。

原新binding及独立Gateway同请求完整重放7事件，日志/模型0；新turn真实HTTP200/5消息，非system4精确snapshot3加input，raw33→57/success56，原前缀/旧query保持、正式restore57 diagnostics[]。旧ledger仍terminal/cancelled/aborted，不把新turn成功改写旧事实。原临时文件已finally删除，证据为保留工具输出与可复跑命令。

复核pilotdeck-agent-loop-sidecar.ts:14-34的自定义factory装载和原serve入口、agentLoopSidecarServer.ts:112-144原readline/response pending分支、既读171-183/486-518取消拒绝；agentLoopSidecarClient.ts:1121-1152原dispatch/cache/send。仅上述符号read/partial。此前一次带不存在src/cli/localGateway/*.ts的rg被zsh glob拒绝，后按实际createLocalGateway.ts定位，失败定位不计覆盖。

补X03接收侧时间顺序、四场景卸载/跨重启及UNI-03/05/06/07/08局部证据。旧turn高层恢复、内部pending处理直接观测、完整资源树/并发generation及跨owner共同验收仍缺；13条M partial、X03 partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持。B-X03-001迟到取消无boundary/pending反例与原两个P1未关闭，目标active。仅写B四台账及复跑说明，无生产/测试/公共协议、相邻台账修改或commit/push/deploy/memory写入。

本次两组收尾：18份Markdown/175处本地链接、15个shell块zsh -n及15个外层Node程序node --check通过；另外用TypeScript AST提取当前命令的worker和projection-factory模板、只以占位src/root求值后分别node --check通过，覆盖本轮新增嵌套断言/监听语法，未执行占位业务。13条模块read/partial、X08 read/blocked、五P1/一P2 open、空白/fence及B路径git diff --check通过。98001/27864均terminal exit0；ps核对99934/99945/193/215/380/3499/3509/3549/3564/3963均不存在，无待完成会话。B外unstaged仍只有既有pnpm-lock.yaml 419新增/415删除，分支standalone_alpha1_clean_1009、HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1保持；现有dirty工作保留。完整目标尚缺共同验收等上述证据，保持active。

## X03 取消后 pending 删除与迟到响应查询（2026-10-18）

前轮只有stdin到达点；本轮[完整local命令](reproduce-local-gateway-compaction.md)加B_LOCAL_AUTO_COMMIT_PENDING=1（同时SAVE_DISPOSE/PROJECTION/TIMELINE/WIRE）。临时factory在原AgentLoopSidecarServer.prototype.callModule外包装，进入匹配turn/commit_compaction时，对当前pending Map实例的set/delete/get包装原方法，调用原方法后记录原结果并返回；非匹配键不记录，不改变原Promise、Map结果或响应。源码TypeScript private在此tsx运行中是普通属性，探针依赖该实现形态；没有编辑生产/测试/协议文件。同步观测可能改变时序，不代表全部调度或无探针默认行为。

81632/exit0，runner5895/监督5905/原5988/stdio5999/独立恢复6116，B_LOCAL_GATEWAY_ASSERTIONS pass。原worker业务settled/disposed/ready后才SIGKILL；恢复child/SSH exit0，finally完成。完整工具输出保留后解析；本次内嵌实际执行基础Context、TIMELINE、WIRE、PENDING全部断言，包括精确kind、同PID单调order、原请求键/响应inReplyTo和持久receipt身份、Map删除/查询结果及先后关系。不是只在输出上新增断言，前轮27864与98001覆盖不追溯改写。

| stdio5999进程内order | 原观测及关联 |
| --- | --- |
| 1 | compact-validate/revision0/messages3 |
| 2 | commit-call/auto-local/commitOperationId 78f2ba56-5db8-4815-90f3-20415119ca9f/aborted false |
| 3 | pending-set/messageId module-call-0tt2gp95uxc/requestId turn-commit_compaction-16xt326y3dd/streamId stream-auze0yj0g25，operation与order2相同 |
| 4 | 原stdin wire-cancel/auto-local/session_shutdown |
| 5 | signal-abort/session_shutdown |
| 6 | pending-delete/module-call-0tt2gp95uxc/deleted true |
| 7 | commit-reject/SidecarAbortError/Sidecar module call aborted./aborted true |
| 8 | loop-final/aborted/result aborted/returnedMessages17，唯一Context 82d4b3c8-b8f0-46d8-8cb8-45c0b6035b31/revision0/17消息/receipt0 |
| 9 | wire-commit-response/ok true/inReplyTo module-call-0tt2gp95uxc/receipt69ad20bc-44ae-4061-8c49-a314d7070f93/commitOperationId同order2 |
| 10 | pending-get/module-call-0tt2gp95uxc/found false |

原pending request的messageId精确等于迟到响应inReplyTo，取消时原delete true，响应到达后的原get返回undefined；无commit-return或compact apply。逐行复核agentLoopSidecarServer.ts:137-144只有response分支调用pendingCalls.get，pending falsy时直接continue；486-518的abort listener删除后reject，571-605 resume使用values而非get。因而本组补到了同键取消删除及响应处理查询无pending的直接运行证据，先前仅源码推断的缺口在此具体调度已补；不能泛化所有响应/重连/其他generation或声称收到响应就完成Context投影。仅上述符号read/partial。

真实normal summary HTTP200/19消息/171 deltas与emergency HTTP200/4消息/161 deltas均STREAM_END且signal未取消，附加title HTTP200/2消息另列。durable compaction_started27/entry6a20e82b-eb7e-4e4f-9ae3-09f743e4843d/operation9f4f0775-db68-4320-a5cf-abb2fc6ea7be；boundary28/entry3852efe5-9191-4bf5-b84c-458f49168d06/receipt69ad20bc-44ae-4061-8c49-a314d7070f93/commit operation78f2ba56-5db8-4815-90f3-20415119ca9f。snapshot3/preTokens278/postTokens10636/target115/finalBudget192仍overflow。completed29/entry46d75d02-ac74-4b5e-9267-33b6b96e19bb；operation terminal30/entry4ced0b91-7b9f-49cf-b519-c22a3a1f90d0/cancelled/aborted；唯一turn_result32/entry188a408f-23c1-4272-8e1f-a1ea755ee361/result receipt7ecd8c3f-1fa2-4d47-8564-d8ca67b42fca，raw33。保存后compaction completed不表示预算满足或原turn success。

resolve时project disposed/lease0及stdio5999不存在；原生storage.restore33 diagnostics[]。原新binding和独立Gateway同请求完整重放原7事件、日志/模型0；恢复新turn真实HTTP200/5消息、非system4精确snapshot3加input，raw33→57/success56、正式restore57 diagnostics[]，旧query及原JSONL前缀不变。旧ledger仍terminal/cancelled/aborted。原临时目录与原观测文件finally删除，保留工具输出/复跑命令作为证据，不声称原JSONL文件仍留存。

补X03、四场景卸载/跨重启及UNI-03/05/06/07/08取消边；本组已经保存boundary，与B-X03-001迟到summary无boundary、旧bracket仍pending的反例不同。旧turn高层恢复、完整资源树/权限/并发generation及跨owner共同验收仍缺，13条M partial、X03 partial、X08 blocked、五P1/一P2 open（含原两个P1）和UNI partial/blocked保持，目标active。仅B四台账及复跑说明写入，无生产/测试/公共协议、相邻台账修改或commit/push/deploy/memory写入；收尾另列。

81632收尾：18份Markdown/179处本地链接、15个shell块zsh -n/15个外层Node程序node --check及AST提取求值后的worker/factory两段node --check通过；空白/fence、13条模块read/partial、X08 blocked、五P1/一P2 open和B路径git diff --check通过。四场景、UNI-03/05/06/07/08及X03当前矩阵已同步本组具体证据，保留全部未验收条件。ps核对5895/5905/5988/5999/6116均不存在，81632 terminal exit0，无待完成会话。B外unstaged仍既有pnpm-lock.yaml 419新增/415删除，分支standalone_alpha1_clean_1009、HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1保持；原dirty改动保留，整体目标仍active。

## X03 wire/pending 同探针无取消对照（2026-10-18）

按用户继续指令，允许BASELINE与TIMELINE/WIRE/PENDING组合。[完整local命令](reproduce-local-gateway-compaction.md)保留与81632相同的临时factory、原callModule/Map/stdin/ContextStore包装，跳过保存点writer包装及dispose；原Gateway/default stdio、固定history/legacy/小窗口和真实Qwen provider不替换。新增baseline内嵌断言覆盖pending命中/删除、receipt返回、单次apply及snapshot相等，无cancel/abort/reject。真实summary内容未冻结，同步观测仍会扰动时序；是相同机制局部对照，不是冻结摘要字节和全部调度的因果实验。

| 执行 | 结果与保留边界 |
| --- | --- |
| 23783/exit0；runner8052/监督8062/原8075 | B_LOCAL_GATEWAY_ASSERTIONS pass及全部新增内嵌断言通过；工具write_stdin本次仅1000输出预算导致stdout截断，未保留完整pending时间线/stdio PID，不追溯声称完整stdout留存。原turn error/prompt_too_long、boundary28/entry0ae6e0e7-791a-473d-8473-0b4c6d7657d7/receipt5ae82e87-189f-456d-8913-1b721a5447a3/commit5fa8beae-70dc-4e6c-bbd1-84a4f258d3f8已在可见片段，不能借下一组补全本组身份。 |
| 72045/exit0；runner8560/监督8570/原8577/stdio8587 | runner只缩略大messages数组、完整保留标识/receipt和原断言结果，工具完整输出30199字符留存并解析。B_LOCAL_GATEWAY_ASSERTIONS pass、SSH exit0/finally完成；未更改业务或探针。 |

72045子进程8587实际顺序如下；全部先后/身份、单次性和messages等于readCompactSnapshot的断言均在本次原运行执行，没有仅从绿色总数推断。

| order | 原观测 |
| --- | --- |
| 1 | compact-validate/revision0/messages3 |
| 2 | commit-call/auto-local/commitOperationId 0f3bddca-3346-49b2-9398-cdd59b124f3b/aborted false |
| 3 | pending-set/messageId module-call-jmjwlajd1wm/requestId turn-commit_compaction-5wrbwfuzqe7/streamId stream-gkb7kqpapgm，与order2 operation相同 |
| 4 | wire-commit-response/ok true/inReplyTo module-call-jmjwlajd1wm/receipt1a8692a2-0cbc-45fc-851d-3919f1b681a5/commitOperationId同order2 |
| 5 | pending-get/同键/found true |
| 6 | pending-delete/同键/deleted true |
| 7 | commit-return/ok true/同receipt/aborted false |
| 8 | compact-apply-attempt/revision0/messages3/同receipt |
| 9 | compact-validate/revision0/messages3，原apply内部校验 |
| 10 | compact-apply-return/revision1，单mutation receipt |
| 11 | loop-final/aborted false/result error/returnedMessages3，唯一Context revision1/3消息/receipt1 |

原pending request.messageId精确等于响应inReplyTo，成功response的commitOperationId/receiptId等于宿主实际boundary.runtimeCommit。唯一Context 6e4a1609-77b5-46ce-92a2-e0da656320c6，mutation d17a0297-c3c2-407b-9656-be41276c201e、operation同commit，beforeRevision0/afterRevision1、added3/removed17/updated0，source mappings指向原17消息；commitReceiptId精确等于宿主receipt。applied.messages和返回snapshot均逐字段等于readCompactSnapshot(boundary)，并非只比较长度。没有signal-abort/wire-cancel/commit-reject；相同包装可以观测正常receipt返回和apply。

真实normal summary HTTP200/19消息/132 deltas与emergency HTTP200/4消息/152 deltas均STREAM_END且signal未取消；附加title HTTP200/2消息另列。durable compaction_started26/entryaae54567-83ee-49fc-9ae4-663b417c000a/operation0662018a-8171-41ae-9d44-181e827f8ed0；boundary28/entry282e4c7e-66fb-4502-8f3b-e8ce7d117d1c/receipt1a8692a2-0cbc-45fc-851d-3919f1b681a5/commit operation0f3bddca-3346-49b2-9398-cdd59b124f3b。snapshot3/preTokens239/postTokens10627/target115/finalBudget192仍overflow。completed29/entry31160915-7f2b-44ec-a983-85e20388751d；operation terminal31/entryfa4657c1-0296-4c89-b62e-6ba3f24d5e6d/outcome failed/result error；唯一turn_result33/entry668a37e0-cabb-46af-ab87-4f82371a39f2/result receiptadbd3dbc-ffa4-4bcd-b875-06bd866cefc9，raw34、正式restore34 diagnostics[]。Gateway run completed/revision11/lastSeq10，但finishReason prompt_too_long且error事件，不能称任务成功或预算满足。

| 同探针对照 | pending响应处理 | Context返回点 | 宿主与恢复范围 |
| --- | --- | --- | --- |
| 81632保存后dispose | cancel delete true；迟到response同键get false，调用拒绝 | revision0/17消息/receipt0，aborted | snapshot3/compaction completed/operation cancelled/turn aborted；独立恢复HTTP精确snapshot加input |
| 72045无取消 | response同键get true→delete true→原receipt返回 | 单次apply，revision1/3消息/receipt1，error且未abort | snapshot3/completed/operation failed/turn error prompt_too_long；仅正式restore34 |

两baseline监督分支均跳过恢复Gateway；原宿主完成业务、正式restore及正常local.dispose/ready后才被SIGKILL，不是在途崩溃，也不算本组跨重启业务验证。临时文件finally删除。复核loopContext.ts:94-123保存确认后apply及ContextStore.ts:120-150的事实/状态共同发布，复用已读transport符号，仅read/partial。

本组补X03确认/投影、四场景卸载对照及UNI-03/05/06/07/08局部证据；取消组真实跨重启事实不迁移为baseline覆盖。B-X03-001未保存迟到summary/pending bracket、旧turn高层恢复、unknown权威结算、全资源树/并发generation与跨owner共同验收仍缺，13条M partial、X03 partial、X08 blocked、五P1/一P2 open（含原两个P1）及UNI partial/blocked保持，目标active。仅写B四台账与复跑说明，无生产/测试/公共协议、相邻台账修改或commit/push/deploy/memory写入，收尾另列。

## X03 无取消正对照的独立 Gateway 恢复（2026-10-18）

前两baseline只有正式restore，本轮[完整local命令](reproduce-local-gateway-compaction.md)新增B_LOCAL_AUTO_BASELINE_RESTART=1，要求BASELINE；保留TIMELINE/WIRE/PENDING相同观测，原组不触发保存点dispose。监督改为启动独立恢复Gateway；原完整record/events/disk和原JSONL字节前缀经临时文件传入独立child，旧请求精确重放失败事件，再新turn真实HTTP验证持久snapshot。没有修改原registry、ledger恢复/admission或原响应，不把Gateway去重当Session旧turn重新submit。

56456/exit0，runner9988/监督9998/原10004/stdio10011/独立恢复10127；完整工具输出39230字符留存后解析，B_LOCAL_GATEWAY_ASSERTIONS pass、恢复child/SSH exit0及finally完成。原worker业务settled、正常local.dispose/正式restore/ready后才SIGKILL，不是执行中的宿主崩溃。全部pending/receipt/apply、独立恢复相等/重放/HTTP/旧事实保持断言均在本次原运行执行；23783/72045仍只按各自原覆盖记录。

原子进程10011顺序与72045相同：validate1、commit-call2、pending-set3、wire-response4、get true5、delete true6、commit-return7、apply-attempt8、内部validate9、apply-return10、Loop-final11。原pending messageId module-call-2eizps9i01s精确等于成功响应inReplyTo；receipt a0efe767-1972-4a98-8358-48724fb405e2、commit operation7ff8cf77-fcd3-4e72-9ebc-b4e455f495b3与实际boundary和唯一mutation相同，Context revision1/3消息/receipt1、无abort/reject。该组单apply正常确认后原turn仍error/prompt_too_long，不作为任务成功。

真实normal summary HTTP200/19消息/155 deltas和emergency HTTP200/4消息/144 deltas均STREAM_END，signal未取消；附加title HTTP200/2消息另列。durable compaction_started26/entry20bf3901-e6d0-4414-8efd-8da987d9ff25/operation3d289f9a-c652-4596-bcf6-fa60a2f169ab；boundary28/entryf2c345e8-9e15-4858-875d-5de5eea86514/receipt a0efe767-1972-4a98-8358-48724fb405e2/commit operation7ff8cf77-fcd3-4e72-9ebc-b4e455f495b3。snapshot3/preTokens262/postTokens10620/target115/finalBudget192仍overflow；completed29/entryaf9ce9ec-83f2-4f7e-82ec-206f58afc6ac、operation failed31/entry29f94e7e-07da-47b8-8001-5c20299bf6c4、唯一turn error33/entry5940d9fa-08df-4b33-a6ae-d951a7094df6/result receipt0a345121-a874-41a1-83b5-33e7a28b15db。原raw34/正式restore34 diagnostics[]；Gateway completed/revision11/lastSeq10、finishReason prompt_too_long，不等于success。

恢复10127首先真实WebSocket查询原完整record/events与原宿主保存点逐字段相同，实际JSONL34条逐字段相同。原operation独立ledger.recover为terminal/outcome failed/result error/messages3，与取消组ledger返回17消息不同。按原run/message/小窗口/timeout重试，只重放原10事件：turn_started、input_accepted、四个compact展示事件、turn_continued、model_request_failed、error、turn_completed/prompt_too_long；完整事件逐字段相等，前后日志34不变、模型调用0、完整query不变。错误终态完整保留，没有因Gateway completed名称被解释为success。

随后新turn restart-local使用大窗口SDK配置，原factory新旧writer sequence34/lastEntry e536fae7-c50f-4a42-96fd-747032846d3e及messages3一致；真实HTTP200/5消息、无tools/toolChoice none、5 deltas。非system4条逐项等于replay(snapshot3)加新input，assertHttpHistory精确文本投影通过。日志34→58、新success57，原34条逐字段及原JSONL字节前缀保持；原boundary receipt独立restore/query仍唯一且相等，旧ledger完整resolution逐字段相等、旧完整query不变。最终正式storage.restore58 diagnostics[]，原compaction completed、failed operation和error turn未改写。新turn成功不关闭其他旧incomplete/unknown。

原factory观测、显式无tools/legacy小窗口、大窗口恢复与真实summary未冻结等限制保持；原临时文件finally删除。复用已读Context/transport/storage/registry/replay/ledger边，仅read/partial，不宣称所有恢复入口或全部资源树通过。

本次补无取消组自身跨重启、四场景替换/恢复及UNI-03/05/06/07/08局部事实，取消和无取消各自的Context/ledger/持久snapshot区别已有独立证据。仍缺B-X03-001未保存迟到候选的旧bracket结算、旧turn高层公共恢复、unknown权威核对、并发generation/全资源树及跨owner共同验收；13条M partial、X03 partial、X08 blocked、五P1/一P2 open（含原两个P1）及UNI partial/blocked保持，目标active。仅B四台账和复跑说明写入，无生产/测试/公共协议、相邻台账修改或commit/push/deploy/memory写入；收尾另列。

23783/72045/56456本轮收尾：18份Markdown/187处本地链接、15个shell块zsh -n/15个外层Node程序node --check、AST提取求值后worker/factory两段node --check及B路径git diff --check通过；空白/fence、13条模块read/partial、X08 blocked、五P1/一P2 open检查通过。三会话均terminal exit0，ps核对8052/8062/8075/8560/8570/8577/8587/9988/9998/10004/10011/10127均不存在，无待完成会话。23783未保留的stdio PID不以别组补填；原内嵌资源清理与finally仅按其实际断言登记。B外unstaged仍既有pnpm-lock.yaml 419新增/415删除；本轮分支standalone_alpha1_clean_1009及HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1保持，原dirty改动保留。所测正常确认与失败终态恢复不等于完整目标验收，goal active。

## X03 保存后真实断连的 wire/pending Context 观测（2026-10-18）

本轮[完整local命令](reproduce-local-gateway-compaction.md)允许AUTO_SAVE_DROP组合PROJECTION/TIMELINE/WIRE/PENDING，沿用81632的临时factory/原Map方法/原stdin/Context包装；仅把原writer保存后的动作改为真实GatewayWsClient.close并等待服务端socket close，不调用handle.abort或local.dispose作为触发。取消经过原GatewayWsConnection.handleClose→Gateway.abortTurn→Router/handle→sidecar，原因按实际入口断言aborted，dispose仍单独断言session_shutdown。真实provider、原Module响应、持久owner和恢复实现不替换；同步观测会扰动调度。

| 执行 | 结果与覆盖 |
| --- | --- |
| 68056/exit1；runner11770/监督11780/原11803/stdio11808 | normal/emergency真实HTTP200及各116 deltas均STREAM_END，snapshot已保存；原client实际收到6个非终态事件，旧固定5断言失败。前置assertAutoSettled和所观测stdio退出/project active/lease1断言已执行，但pending观测输出/对应断言、重连及独立恢复尚未执行，不计完整通过。worker自然exit1/SSH exit0/finally清理。 |
| 75566/exit0；runner12264/监督12274/原12284/stdio12289/独立恢复12373 | 将client事件校验改为持久事件的5或6条精确前缀、无turn_completed；本组实际5。全部Context/TIMELINE/WIRE/PENDING、重连/独立恢复/ledger/HTTP/原事实保持断言通过，完整工具输出42646字符保留解析，B_LOCAL_GATEWAY_ASSERTIONS pass、恢复child/SSH exit0/finally完成。 |

68056保存boundary28/entry447d0d44-0d53-4c81-ba68-c20055a4c4c7/receiptda3caf9a-51de-4d64-8b6a-5902cefae5a8/commit452dee83-97f4-4d1e-9f67-a838a2e09690。失败输出只保留client类型数组及服务端帧概要，第六个为agent_status，未保留该client事件完整payload；reactive compact_completed在socket关闭前已交付是对应代码顺序的解释，不能当作首轮完整payload观测。首轮只证明旧固定事件预期不稳，不是生产故障。修正仍严格校验实际事件类型、顺序、完整内容等于原持久事件前缀，并保留各组真实数量；未将75566的5事件追溯填入68056。

75566子进程12289实际单调order：

| order | 原观测 |
| --- | --- |
| 1 | compact-validate/revision0/messages3 |
| 2 | commit-call/auto-local/commitOperationId b80d83f9-30b1-42c9-9954-ffd7ced7922e/aborted false |
| 3 | pending-set/messageId module-call-fp2sl8uo7hi/requestId turn-commit_compaction-0xem0nhwb7oi/streamId stream-d2ru62q1ic7，operation同order2 |
| 4 | 原stdin wire-cancel/auto-local/reason aborted |
| 5 | signal-abort/reason aborted |
| 6 | pending-delete/同键/deleted true |
| 7 | commit-reject/SidecarAbortError/Sidecar module call aborted./aborted true |
| 8 | loop-final/aborted/result aborted/returnedMessages17；唯一Context 192a8fa7-28c3-4e46-975d-da7b39f807df/revision0/17消息/receipt0 |
| 9 | wire-commit-response/ok true/inReplyTo module-call-fp2sl8uo7hi/receipt e7faae61-d5a2-4eeb-ae06-1d9cccf8a9eb/commitOperationId同order2 |
| 10 | pending-get/同键/found false |

全部顺序/原pending messageId=response.inReplyTo、取消删除结果、迟到查询无pending、receipt与实际boundary相等及无commit-return/apply均在本次原运行内断言。它补到了真实socket断连入口的同键取消与迟到响应处理，不只沿用dispose结果；没有将本次单调度扩为所有断连时点。

75566真实normal summary HTTP200/19消息/156 deltas与emergency HTTP200/4消息/134 deltas均STREAM_END且signal未取消，附加title HTTP200/2消息另列。durable compaction_started26/entrya7920193-4534-4ac1-bc17-ea16da4d4cd2/operationf794aed2-3f08-4e32-85e4-4cad382f2066；boundary28/entry384091ca-3fb9-46d8-8e2a-a904f0dce67a/receipt e7faae61-d5a2-4eeb-ae06-1d9cccf8a9eb/commit operationb80d83f9-30b1-42c9-9954-ffd7ced7922e。snapshot3/preTokens262/postTokens10606/target115/finalBudget192仍overflow。completed29/entryc14ec121-eb70-4267-8e8c-0cccd7f2f206，operation cancelled30/entryb15889e3-0684-4fce-916c-10e79ccf44dd，唯一turn aborted32/entry12011391-8b1a-41f9-8daf-2bb519e09ec3/result receiptcf22b990-6777-4f03-93b1-b02ac5991e0c，raw33/正式restore33 diagnostics[]。保存compaction completed不表示预算满足或turn成功。

原client只收到5个启动/压缩展示事件并抛Gateway WebSocket closed，无turn_completed；持久原7事件/run aborted/revision8/lastSeq7，新binding与独立恢复重放逐字段相同，日志/模型0。settled时stdio12289已退出，project仍active/lease1，区别于dispose的disposed/lease0；此为回合取消，不称整个Gateway卸载或完整资源树释放。原worker在之后正常资源清理/ready才被监督SIGKILL，不是在途崩溃。

独立恢复12373在原请求重试及新turn后直接ledger.recover均terminal/cancelled/aborted/messages17；宿主唯一receipt独立restore/query保持，当前replay snapshot3。新turn真实HTTP精确非system4条snapshot3加input，raw33→57/success56、正式restore57 diagnostics[]，原33条及原JSONL字节前缀、旧完整query和旧终态均不变。旧ledger17与实际新请求snapshot3按各owner分别取证，不能用新turn成功覆盖其他旧unknown。原临时文件finally删除，证据为工具输出与复跑命令。

复核GatewayWsConnection.ts:46-63的interaction disconnect/abortTurn，InProcessGateway.ts:1941-1960默认aborted、Router abort及completion fence等待，agentLoopSidecarServer.ts:171-184的原controller取消；复用既读pending/Context/receipt边，仅read/partial。推进X03、四场景真实断连/跨重启及UNI-03/05/06/07/08，不关闭B-X03-001未保存迟到summary/bracket反例、原两个P1或六项open；13条M partial、X03 partial、X08 blocked及UNI partial/blocked保持，goal active。只写B四台账/复跑说明，无生产/测试/公共协议、相邻台账修改或commit/push/deploy/memory写入，收尾另列。

68056/75566收尾：18份Markdown/191处本地链接、15个shell块zsh -n/15个外层Node程序node --check、AST提取求值后worker/factory两段node --check通过；空白/fence、13条模块read/partial、X08 blocked、五P1/一P2 open及B路径git diff --check通过。两会话分别terminal exit1/exit0，ps核对11770/11780/11803/11808/12264/12274/12284/12289/12373均不存在，无待完成会话。B外unstaged仍既有pnpm-lock.yaml 419新增/415删除；分支standalone_alpha1_clean_1009和HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1保持，原dirty改动保留。真实断连的局部补证不等于完整验收，goal active。

## X03 完整 Gateway auto summary 主动 dispose（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)新增独立B_LOCAL_AUTO_DISPOSE=1：固定16条history、显式legacy及SDK256/64窗口，真实Qwen summary首delta发起原local.dispose，回调不等待自身排空，实际WebSocket保持连接。resolve回调独立读盘、公开run查询及project/已观察stdio PID核对；同请求经新binding和独立Gateway重放，恢复新turn以大窗口实际HTTP核对history。NO_TOOL_SCHEMA为显式文本控制，IGNORE_CANCEL只省略底层provider signal，原Router检查保留。不是默认工具/权限/nsjail或远端推理停止验收。

| 执行 | 结果及证据范围 |
| --- | --- |
| 22875/exit1；runner78531/监督78541/原78578/stdio78583 | 原HTTP200/19消息；dispose resolve已raw31、compaction_failed/session_shutdown27、operation cancelled28、唯一aborted30/receipt8959f50e-0535-497b-9985-c5f0801e3747；project disposed/lease0、stdio退出，client实际收到5事件。重连query aborted/revision6/lastSeq5后collect完成，但共享autoRetry硬编码legacy断连6事件，5 !== 6失败；未跑完重放相等/日志模型0断言、无恢复child。不作为生产故障或完整恢复通过。 |
| 48955/exit0；runner79240/监督79250/原79262/stdio79272/恢复79288；正常signal | 修正按dispose5/断连6事件分别断言，client与持久5事件种类/status完整核对通过。compaction operation5d393af7-be7c-469b-b5ac-a2d074a7527b，failed27/session_shutdown；aborted30/receipt5396c838-8673-4213-933e-a7b913b22ffc，raw31。原/恢复同请求完整重放且日志模型0，新turn主HTTP19/非system18精确匹配，raw31→55/success54/restore[]。此组未运行后加的跨进程原始query/字节前缀加强断言，不追溯升级。 |
| 14838/exit0；runner79612/监督79622/原79706/stdio79712/恢复79738；IGNORE_CANCEL | signalProvided=true/omitProviderSignal=true；首HTTP200/19消息/无tools。加强断言核对原settled完整record/events/disk经文件传入独立进程后完全相等，两处重放均日志模型0；新turn后旧完整query相等、原raw字节前缀保持。raw31→56/success55/restore[]，主HTTP19/非system18精确匹配；附加HTTP2另列。 |
| 94893/exit0；runner79829/监督79839/原79865/stdio79905/恢复79938；正常signal加强 | signalProvided=true/omitProviderSignal=false；与14838相同加强断言均通过。raw31→56/success55/restore[]，主HTTP19/非system18精确匹配，附加HTTP2另列。 |

正常加强组原turn_started18/entry250ae9d4-945b-4cf4-8e47-ffbd24bab39a，accepted19/receipt1c4608cb-61bb-41ab-8d61-89d107aac022，operation started21/accepted22；compaction_started26/entryb643fe0a-47ab-4a36-9bc0-8753f26c8599/operationf32a6468-0a5f-442d-9313-91fe6e3d97d7。dispose resolve时raw31：匹配compaction_failed27/error session_shutdown、operation terminal28/outcome cancelled/result aborted、step_completed29 aborted、唯一turn_result30/entrycd369732-7009-4710-b176-a310b1b88c58/receipt3c3314d6-70d7-436f-bc42-d82c409bce97、metadata31；compact boundary0。project disposed/lease0，已观察stdio79905不存在。

IGNORE_CANCEL加强组compaction operation925aec6a-a1ef-46e3-b5e8-46c78214b43d，started26/entrydbf6e4d7-0e6a-477f-8239-f2cc053ef8e0、failed27/entry5269c6c0-30df-4afc-99bb-475c6f935a96/session_shutdown；operation cancelled28、唯一aborted30/entryb0d1556e-4853-4fba-b628-ea6c71aa005e/receiptcf7ff106-6e61-4301-8960-0e494d4a5781。资源与终态同正常加强组。两态首worker均无summary STREAM_END，不能称迟到normal/emergency summary完整返回。

三通过组原run均aborted/revision6/lastSeq5；持久事件依次turn_started、input_accepted、agent_status compact_started、agent_status compact_completed/detail.status failed、turn_completed/aborted_streaming。原client实际收到这5事件、无异常；server seq0至4非final与seq5/final都sent=true。它不同于socket断连6事件组的额外agent_status_message turn_aborted；缺少该展示事件不等于缺少领域turn_result，sent也不等于应用ack。原连接关闭后generation2新binding及独立Gateway重放与各runEvents逐字段相同，前后完整query/JSONL不变、模型调用增量0。加强组再与原settled记录跨进程完整比较，新turn后旧query/原字节前缀仍保持；未把直接handle原ID重试的metadata写入行为套用到registry去重路径。

两加强恢复factory的新旧writer均sequence31/messages17一致；真实主HTTP200/19messages/toolChoice none/hasTools false，非system18消息精确等于旧16history、旧accepted input与新input，旧摘要不入请求。新turn单success55、序号递增、正式restore56/diagnostics[]。附加2消息HTTP另列，不漏计为零。首worker在业务settled、重连断言及资源关闭完成ready后才被监督SIGKILL，不是在途崩溃；恢复child/监督/SSH exit0，finally清理WebSocket/listener、进程及临时目录。

只读LocalGatewayLifecycleBundle.ts:30-87：停止admission后依次等待subagent/router/MCP/project/execution/telemetry，但disposeStep捕获错误仅warn，所以不能只凭Promise返回证明释放。AgentHandle.ts:244-300先draining/abort、等待active run和onDispose；SessionRouter.ts:421-454停止新装配、等待已有creation/eviction/provider/registry，错误聚合。RouterRuntime.ts:1149-1207保留原abortSignal且逐event检查；durableContextRuntime.ts:110-116异常时recordCompactionFailed。这些符号read/partial与本次磁盘/查询/PID证据相互对应，不扩为完整资源树或retiring provider排空。此前路径误写src/gateway/client/SessionRouter.ts不存在，实际只读src/gateway/SessionRouter.ts，不将失败定位记作覆盖。

本轮补X03、四场景主动卸载及UNI-03/05/06/07/08局部证据；正常signal及底层signal省略对照均不能关闭native worker迟到完整summary后的B-X03-001。13条M partial、X03 partial、X08 blocked、五P1/一P2 open及UNI partial/blocked保持，原两个P1未改动；unknown、工具/Steer取消、跨owner共同验收和部署仍缺，目标active。只写B四份台账与复跑说明，无生产/测试/公共协议修改、commit/push/deploy或memory写入。收尾检查另列。

收尾检查：18份Markdown、130处本地链接、15个shell块zsh -n及15个内嵌外层Node程序node --check通过；行尾空白/fence、13条模块read/partial、X08 read/blocked、五P1/一P2 open及B路径git diff --check通过。ps核对78531/78541/78578/78583/79240/79250/79262/79272/79288/79612/79622/79706/79712/79738/79829/79839/79865/79905/79938均无存活；22875失败及48955/14838/94893通过均terminal，无待完成会话。B外unstaged numstat前后相同（既有pnpm-lock.yaml 419新增/415删除），分支/HEAD复核仍原值；未将既有dirty改动计入本轮。当前共同验收缺口仍在，目标active。

## X03 Gateway 保存成功后结果帧丢失（2026-10-18）

[真实 compaction 命令](reproduce-real-compaction.md)在`ADMISSION/GATEWAY_ENTRY/HEALTHY/CONTROL/RETRY_ENTRY/WS`组合上加`B_COMPACT_GATEWAY_WS_LOSE_RESULT=1`。临时 loopback WebSocket 适配实际 `GatewayWsConnection`/`GatewayWsClient`，在原 manual 的首个 `agent_status` 帧发送前终止真实 socket；不包装 writer、不注入 unknown，也不改 manual 返回值。此处是结果交付丢失，和保存确认丢失、在途宿主 SIGKILL 分开。

加强复跑父17677/worker17751/恢复17802 exit0，SSH code0；原 worker 按组合预期 SIGKILL，临时目录 finally 清理。真实 summary HTTP 完整返回，原磁盘22条记录：seed success17，manual `compaction_started`19/operation`d0d7810d-2c3c-44d6-b7c2-59443c343cf9`，单`control_boundary`20，`compaction_completed`21/status `compacted`，manual `turn_result`22/type `success`；boundary唯一，保存 snapshot四条消息，metadata仍含`context_overflow_after_emergency_compaction`，不称预算满足。

原 WebSocket 首个帧`agent_status`在`readyState=2`时触发终止，随后原4帧均`sent=false`，client事件为0并记录连接异常；这只证明应用帧未交付，不证明 writer 或 runtime receipt 未保存。恢复 child 先重查原 run，`manualRecord=null`；同一普通 continuation 经默认 Gateway 自动保存为`post-restart` completed/revision135/lastSeq134，共134事件，真实 HTTP 非system五条精确等于保存 snapshot四条加新input。`B_COMPACT_APPLY_HTTP`与`B_COMPACT_APPLY_RECOVERY`断言通过，原22条 entry仍逐字段保留，formal restore diagnostics=[]，旧 manual success 未被新 turn 覆盖。

本轮补 X03 的保存/交付分离及 UNI-03/05/06/07/08 局部证据；不把重连后的普通 continuation 当原结果帧恢复，不新增或关闭 B 问题。X03 partial、X08 blocked、五个 P1 与一个 P2 均 open，四场景和跨 owner 共同验收仍缺。仅写 B 文档，未修改生产代码、测试、协议，未 commit/push/deploy。

本轮校验：18份 Markdown、214处本地链接目标存在、15个 shell 块 `zsh -n`、空白/fence 与 `git diff --check` 通过；执行会话已 terminal、PID 15439/15533/15689/17677/17751/17802 均无存活。

## X08 默认 scheduler 取消竞争的 Context/trace 分歧（2026-10-18）

使用[独立 sidecar 进程命令](reproduce-process-resume.md)执行 `B_PROCESS_MODES=abort_cancel_baseline,abort_cancel_disconnect B_NATIVE_SCHEDULER=1 B_CANCEL_DELAY_AFTER_APPEND=1 B_OBSERVE_CANCEL_RACE=1`。两态均经真实 `ToolRuntime`、`PermissionRuntime`、`ConcurrentToolScheduler` 和 `ToolRegistry` 装配；自定义 `audit_append` 的 permission allow、execute、临时文件追加和真实 Qwen provider 请求各一次，显式 sidecar capabilities 为 streaming/resume/ack/cancel。探针只在追加完成后延迟 150ms，再由原 session abort；未修改生产代码、测试或协议。

无断线基线父进程 23279、sidecar 23385、reader 23405，均正常退出。permission `started/completed=allow`，工具实际追加一次，provider/model 各一次；cancel wire 发送并收到 `cancelled=true`。同一 call 保存两条错误补偿（sequence 69/70、不同 receipt），step/host 单一 `aborted`，operation 单一 terminal `cancelled`，无 domain `tool_result`。独立 JSONL replay diagnostics 为空，但 `ContextStore` admission 与 completed pairing 均拒绝同一 call 的未配对结果；文件内容实际仍只追加一次。runtime trace 为 81 records、两个 producer、`complete/reconstructable=true`，其 receipt/request 记录可独立查询；trace 完整不能替代 Context 配对或领域结果结算。

响应丢失/重连组 sidecar 23411、reader 23425，均正常退出。追加、permission 和 provider 各一次，连接重连一次，原响应丢失后没有 tool result/message；step/host 单一 `aborted`，operation 单一 terminal `cancelled`。JSONL replay diagnostics 为空，Context 仍保留未配对 tool call，completed pairing 拒绝；runtime trace 为 78 records、两个 producer、同样 `complete/reconstructable=true`。该组没有把 reconnect 成功解释为工具结果恢复，也没有把单一取消终态解释为旧调用已交付。

两态共同表明：M14 的真实副作用与 permission audit 已完成，M16 的取消/补偿投影和 M05 的 Context 配对可以同时处于未闭合状态；`result_unknown`、迟到结果和跨 owner 的权威结算仍未覆盖。该结果推进 X08/UNI-03/05/06/08 的共同边证据，但不关闭 B-X08-001、B-M16-001、B-M07-001、B-X03-001、B-X09-001 或 B-X04-001；模块仍 `read/partial`，X08 仍 `blocked`，五个 P1 与一个 P2 仍 `open`。

## X08 默认 scheduler 取消后跨进程 continuation（2026-10-18）

同一命令再加 `B_CANCEL_CONVERSATION_RETRY=1 B_CANCEL_RETRY_REAL_PROVIDER=1`，把两态完整 JSONL 交给独立 child，使用真实 `resume` 状态、原 sidecar 和真实 Qwen 配置；恢复 child 禁止再次执行工具，只记录真实 model/HTTP 边界。无断线组父 26855、sidecar 26883、reader 26914、retry 26915，均正常退出：原 operation 单一 `cancelled`、host `aborted`，两条错误补偿保留；新 child `execute=1/model=0/tools=0/http=0`，在 sidecar terminal payload 阶段以 `agent_invalid_state` 拒绝 `Unpaired tool result`，JSONL 75→84、diagnostics=[]。

断线/重连组 sidecar 26921、reader 27060、retry 27062，均正常退出：原真实追加/permission/provider 各一次，reconnect=1，无 tool result/message；新 child `execute=1/model=1/tools=0/http=0`，在 `requestRouted` 因 `Context contains unpaired tool calls` 返回 `agent_model_error`，JSONL 78→88、diagnostics=[]。两态恢复均没有再次执行副作用；新 turn 的成功、HTTP 未发生或模型前拒绝，都不能结算旧 cancelled operation。

这把上一节的同进程 Context/trace 分歧推进到跨进程 continuation：默认 scheduler 的持久 permission/effect 事实保留，但 Context pairing、M16 补偿和高层新 turn admission 仍各自有边界。它不关闭 B-X08-001、B-M16-001、B-M07-001、B-X03-001、B-X09-001 或 B-X04-001；X08 继续 `blocked`，模块和 UNI 状态不升级。

## X08 默认 scheduler listener close/reopen 与 deadline（2026-10-18）

使用[进程恢复命令](reproduce-process-resume.md)分别运行 `B_PROCESS_MODES=unload B_NATIVE_SCHEDULER=1 B_UNLOAD_REOPEN=1` 和再加 `B_UNLOAD_DEADLINE=1`。两态都是真实 Qwen/TCP、原生 project storage、`ToolRuntime`/`PermissionRuntime`/`ConcurrentToolScheduler`，自定义 `audit_append` 显式 allow；每态 permission、execute、factory、provider/model stream 和实际文件追加均各 1 次，文件仍只有一行，未重发 execute 或重复工具。

基础 cancel 组父 65830、原 sidecar 65844、reader 65851/65854 均 exit 0，`B_PROCESS_ASSERTIONS pass`。`tcp.close` 后 listener 状态为 `active=1, settled=0`，同一 sidecar listener 重新 listen 成功；公开 `status=running`、`resume` 重放到 sequence 62，pending `module_call` 保持可见。公开 cancel 返回 `cancelled=true` 后 sidecar `active=0, settled=1`，最终事件 sequence 63 为 `cancelled`，随后 status 为 `cancelled`、`pendingAfterTerminal=0`。但 host JSONL 仍只有 77 条，原 operation 仍 `result_unknown/TRANSPORT_INTERRUPTED`，host 只有一条 `agent_invalid_state`，模型结果为 0；runtime trace 因原 producer 缺 end 为 `incomplete/reconstructable=false`，而 reader replay 的 Context admission 虽 accepted，completed pairing 仍是 `Context contains unpaired tool calls`。

deadline 组父 65965、原 sidecar 65983、reader 66058/66113 均 exit 0，`B_PROCESS_ASSERTIONS pass`。listener close/reopen 同样成功，公开 `status=running`、`resume` 重放到 sequence 55，pending `module_call` 在期限前保持可见；未发送 cancel。30 秒 execute deadline 到期后 sidecar `active=0, settled=1`，最终 sequence 56 为 `result_unknown/DEADLINE_EXCEEDED`，公开 status 变为 `resolving`（`cancelRequested=false`），pending 清零；host JSONL 仍 70 条，原 operation 仍 `result_unknown`，host tools 为 0、模型结果为 0，trace 同样 `incomplete/reconstructable=false`。

这两态只证明 listener 可重新打开，以及 sidecar pending execution 可以在公开 cancel 或 deadline 下收敛；它们不证明 listener close 等于业务 drain，不证明 host ledger 已结算，也不证明 raw durable tool fact 已形成可配对的 Context/message。探针通过 `SIGWINCH` 暴露 reopen 管理入口，生产 CLI 没有该接线；因此 B-X08-001、B-M16-001、B-M07-001、B-X03-001、B-X09-001、B-X04-001 继续 open，X08 继续 `blocked`，模块和 UNI 状态不升级。

## X03 完整 Gateway auto summary 首 delta 宿主崩溃（2026-10-18）

[完整local命令](reproduce-local-gateway-compaction.md)加B_LOCAL_AUTO_CRASH=1，独立于断连取消组；临时项目显式legacy、SDK窗口256/输出64、固定16条history，默认stdio Loop和原createLocalGateway/registry/factory/runtime bundle/native JSONL不替换。真实Qwen3.5-27B summary首text delta到达测试model hook后，在向原Router交付前挂起；磁盘已有auto compaction_started，原run running，监督收到ready才SIGKILL宿主。B_LOCAL_NO_TOOL_SCHEMA=1只移除请求tools并设toolChoice none，实际HTTP核对，不声称默认工具装配验收。未取消原signal、未注入writer/commit故障，未完成真实summary或保存replacement。

| 执行 | 核对结果 |
| --- | --- |
| 46076/exit0；runner76007/监督76018/原76067/stdio76072/恢复76144 | 原summary HTTP200/19消息、无tools；首delta raw26，compaction6f407068-5814-4ff9-8d5c-1a6e9d4719a2仅started26，operation started21/accepted22，无operation/turn终态、boundary0。run running/revision4/lastSeq3；恢复interrupted/revision5、同请求回放3事件，日志26→26/模型0。新turn真实HTTP19/非system18精确匹配旧history/input加新input，raw26→51/success50/restore[]；旧bracket/ledger仍pending/incomplete。stdio宿主退出后5秒仍存在，人工清理，另列不算排空。 |
| 67255/exit0；runner76524/监督76534/原76548/stdio76563/恢复76673 | 加强跨进程完整record/events、旧26条entry及新turn后原始JSONL字节前缀/旧查询相等断言，均通过。初轮未执行这些新增断言，不追溯扩充初轮覆盖。原child预期SIGKILL，恢复/SSH exit0。 |

加强组原writer17/lastEntryb4c55951-7d5b-4bdc-94d4-1f4b74a03f9e，新旧factory一致/messages16。真实summary首HTTP200/19消息/toolChoice none/hasTools false，首delta时raw26：turn_started18/entrye6768c17-343c-4250-a9d9-db50abbd9cc3，accepted_input19/receipt1ab19ca2-988b-4961-b014-45ba0364b0f8；operation started21/entryb3b3763c-8920-4f37-8043-bf4cdcab4169、accepted22。原requestId request-fff5c4a4-e223-446c-81b3-78d836e5ea80、instance pilotdeck-agent-loop-instance-7lbxpsgdrb/generation pilotdeck-agent-loop-instance-7lbxpsgdrb-xx4undvl1kd-526uw674tli；compaction operationea0805d9-7457-47f6-be3b-1165a11b2f1f started26/entry7cd31693-d9d7-4ce3-b774-98545b02e49d。原signalProvided=true、未omit；无compaction completed/failed、旧operation terminal、旧turn_result或compact boundary。

原Gateway真实WebSocket查询running/revision4/lastSeq3，持久事件仅turn_started、input_accepted、agent_status compact_started。宿主SIGKILL后stdio76563采样PPID1/STAT S，监督5秒观察仍存在（5023ms），随后只对该已记录PID发SIGKILL并确认不存在。首组76072同样PPID1/STAT S、5001ms后人工清理。仅有界存活/清理证据，不称永久泄漏或自动资源释放，退出原因与远端计算停止均未核定；不同于此前普通流长窗自动消失证据，不将其直接迁移为auto summary实测。

独立Gateway76673冷态查询interrupted/revision5/lastSeq3；完整record与崩溃前相比仅state/revision/updatedAt变更，完整events/nextSeq与原3事件相同，磁盘原26条逐项不变。seedReadState加载后，同原runId/输入/小窗口/timeout60000重试，client完整回放3事件，日志26→26/模型0、完整record/events前后不变。服务端seq3/final error/result_unknown/sent=true，client却无error/turn_completed：原GatewayWsClient只将非final事件push，final直接close。sent只指OPEN时调用send，不是ack或客户端已收到该错误；流自然结束不能当原turn已有终态。SessionAgentLoopOperationLedger.recover原operation在冷态、重试后均incomplete。

新turn携带大窗口SDK配置后，原factory新旧writer26/lastEntry7cd31693-d9d7-4ce3-b774-98545b02e49d一致、messages17。主HTTP200/19消息/toolChoice none/无tools，附加HTTP200/2消息另列；非system18条精确匹配原16history、旧accepted input和新input，不含未完成summary。raw26→51、原26条逐字段及原始字节前缀不变、序号单调、新success50，正式storage.restore51/diagnostics[]。旧run完整record/events/nextSeq在新turn后仍与此前相同；按原compaction operation核对started1/终态0、旧turn_result0、旧operation terminal0、boundary0，ledger仍incomplete。新turn成功不结算旧bracket，SDK重建也未被当作原summary续跑或确认。

只读RunRegistry.ts:285-308启动时标死亡owner为interrupted；sessionOperationLedger.ts:34-51从原日志恢复且无terminal返回incomplete。GatewayWsConnection.ts:157-173为无末态流生成final/result_unknown，GatewayWsClient.ts:220-232对final仅关闭流；InProcessGateway.ts:889-908重复run只回放registry。原SessionRuntime.ts:143-152在publish前校验领域事件，正常新turn能保存不代表原turn pending被关闭。仅这些调用边read/partial，沿用[D既有X12恢复边](../D/issues.md)及B现有X03条件，不新增B缺陷ID或改相邻台账。

两轮B_LOCAL_GATEWAY_ASSERTIONS pass验证的是崩溃后的保留、去重和新turn局部恢复；临时原JSONL/对照文件finally删除，证据为本轮输出与可重跑命令。推进四场景运行断连/替换、UNI-03/04/05/06/07/08及X03局部证据；未证明旧summary/operation权威结算、工具副作用、权限交互、nsjail、生产upgrade或共同验收。13条M partial、X03 partial、X08 blocked、五P1/一P2 open和UNI partial/blocked保持，目标active。只写B四份台账及复跑说明，无生产/测试/公共协议、相邻台账修改或commit/push/deploy/memory写入。

收尾检查：18份Markdown、125处本地链接、15个shell块zsh -n及15个外层Node程序node --check通过，生成worker由上述实跑覆盖；13条模块read/partial、X08 read/blocked、五P1/一P2 open、空白/fence及B路径git diff --check通过。ps核对76007/76018/76067/76072/76144/76524/76534/76548/76563/76673均不存在；46076/67255已terminal exit0，原worker预期SIGKILL、恢复child/SSH exit0，无待完成会话。前后git status短清单一致、既有dirty工作保留，branch/HEAD仍standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1。仅B文档写入，完整目标未验收，保持active。

## X04 prepared generation 与取消的联合边（2026-10-18）

本轮运行一个最小 source-TS 联合探针，将 C 的两条独立边合并：用旧 generation 完成 `RouterModelInvokerPort.prepare`，随后 `ModelInvocationProviderRegistry.replace` 并等待旧 generation retired，再以同一 prepared invocation 和已 abort 的 signal 调用 `stream`。真实 registry/router/adapter 均为当前 checkout 实现；provider 只记录 generation 使用和 dispose，未连接远端模型，也未改生产代码。

输出：`preparedProvider=p`、`currentGeneration=2`、`oldDisposed=1`、`newDisposed=0`、`used=[]`、`events=[]`，探针 exit=0。已 abort 的调用在 Router 的 stream 入口短路，没有向 replacement generation 发起 provider attempt；旧 generation 已正确 dispose。该结果只证明“替换后且已取消”的控制边不产生 provider 请求，不能证明未取消 prepared invocation 会保持原 generation 绑定，也不能覆盖 `materialize_prepared_request` 未携带 abort signal 的 C 既有 P2。它补足 X04 的 joint-gate 观测，不关闭 B-X04-001 或 C 的 generation/materialize 问题。

## X09 Steer 保存后 sidecar replacement 的 Context/mailbox 交叉复验（2026-10-18）

使用[独立 sidecar 进程命令](reproduce-process-resume.md)运行 `B_PROCESS_MODES=steer B_STEER_CONTEXT_PROBE=1 B_STEER_REPLACE_ON_SAVE=1 B_STEER_CONVERSATION_RETRY=1`，父 81618、原 sidecar 81626、replacement 81627、reader 81648、续跑 child 81655，`B_PROCESS_ASSERTIONS pass`、外层 exit 0；原 sidecar 按预期 SIGKILL，replacement、reader、续跑 child 和 SSH 均 exit 0，finally 清理完成。该批次不是 cancel：Steer durable save/claim 后，原 sidecar 在响应交付前被替换，随后由新 instance 接受新 operation；仍使用真实 Qwen/TCP、显式 streaming/resume/ack/cancel capability 和原生 JSONL，工具执行 0、provider/model stream 各 1。

原 operation 的 execute/factory/provider 各 1，reconnect=1、replacement=1；最终 host 为 `agent_invalid_state`，同时包含 `Sidecar instance restarted while resuming a stream.` 与两次相同的 `Inbox item b-real-steer cannot be discarded in its current state.`。原 operation terminal 为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`，request/binding/stream 身份保持；JSONL 25 条、raw diagnostics=[]，runtime trace 76 条且 `incomplete/reconstructable=false`，唯一原因是被杀 producer 缺 `producer_end`。原 Steer durable entry 为 sequence 20、receipt `1d039301-e49f-4211-b47e-1369e610778d`、entry `6ba0a3d4-7e40-4a12-85e5-4922a5ff7de0`；facts 只有原 inbox `insert` sequence 8、`claim` sequence 19 和 failed step，`applied/unapplied` 均为空。

同一 sidecar 内的 probe 直接记录了 Context 先把首轮 assistant 从 revision 0 apply 到 revision 1，随后 `persist_steer` 的 `pending-set`；没有 Steer Context apply，mailbox 先 `claim` 后 `close`，close 内部的 `discard` 被 `invalid_inbox_mutation` 拒绝，pending item 保持 claimed。因 replacement 没有收到原响应，未出现 Steer ack，也没有把 receipt 转换成 Context revision/steers 增量；replay diagnostics=[] 且 completed pairing accepted，只说明 JSONL 结构可读，不是 Steer 投影已完成。

续跑 child 81655 使用新 sidecar/new operation 和真实 provider，`execute=1`、`prepare=1`、`tools=0`、HTTP=1，request roles 为 `user, assistant, user, user`，原 Steer 文本恰好出现一次；新 turn 返回 `B_STEER_RECOVERY_OK`，JSONL 25→47，旧 durable entry/receipt、旧 operation records 和 diagnostics 逐项保持。它证明 replacement 后新 operation 可继续使用已保存历史，但不证明旧 operation settlement、旧 mailbox/Context ack、迟到 response 交付或 Steer 的原 turn 高层重放；新 turn success 不能覆盖旧 `result_unknown`。

这批把既有 X09 replacement 结果与 M05 Context、M10 mailbox 的内部状态放在同一次真实 TCP 链上，仍沿用 B-X09-001，不新设问题或改变状态。X09、UNI-03/05/06/07/08 继续 `partial`，X08 继续 `blocked`，B-X09-001、B-X08-001、B-M16-001、B-M07-001、B-X03-001、B-X04-001 全部保持 open；Linux/nsjail、完整资源 drain、跨 owner 并发和部署共同验收仍缺。

## C/D 联合合同测试当前复跑（2026-10-18）

在同一 worktree 复跑：

```sh
pnpm exec tsx --test tests/agent/modules/C-port-contract.spec.ts tests/agent/modules/C-review-boundaries.spec.ts tests/agent/modules/D-dispatcher-drain.spec.ts tests/agent/modules/D-sidecar-unknown-failures.spec.ts
```

本次 Node test runner 进程 83341 共 26 项：C-port/C-review 16 项全部通过，D dispatcher drain 2 项通过；D-sidecar-unknown-failures 的 8 项全部失败，失败位置均为 `assert.rejects`，错误为 `Missing expected rejection`，期望错误码为 `AGENT_LOOP_RESULT_UNKNOWN`。因此当前联合结果是 `18 passed / 8 failed`、进程 exit 1；失败不是测试超时或 provider 环境错误，而是这些 unknown/fail-closed 场景没有产生合同要求的拒绝。

这次复跑只确认相邻 C 的权限/工具/工作区/Steer 合同及 D 的 dispatcher drain 局部可执行，并再次确认 D unknown 语义仍未满足。不能把 C/D 的 18 个通过项推广为 X08 工具结果配对、X09 Steer mailbox 收敛或 B 的旧 operation reconciliation，也不能将 8 个 D 失败转写为 B-M16-001/B-M07-001 的修复证据。B 模块继续 `read / partial`，X08 继续 `blocked`，六项 B P1/P2 问题继续 `open`，目标保持 active。

## 持久 result_unknown 双入口复跑（2026-10-18）

按[unknown 对照命令](reproduce-unknown.md)将现有 D sidecar fixture 的 transcript 换成真实 `JsonlTranscriptWriter`，并由独立 Node child 重新读取同一 JSONL；没有修改生产代码、测试或协议。两种入口都实际执行一次 sidecar execute，临时文件在 `finally` 删除，reader diagnostics 均为空。

| 入口 | 实际持久结果 | 宿主/恢复观察 |
| --- | --- | --- |
| accepted EOF，reconciler 抛错 | 9 条 entry；`started → accepted → result_unknown` 仍保留 | host 写 1 条 `turn_result:error(agent_invalid_state)`，调用方未抛专用 unknown；独立 reader 恢复原 operation 仍为 `result_unknown` |
| explicit unknown final，reconciler 可用 | 7 条 entry；同一 operation 只有一次 `result_unknown` terminal | 调用方抛 `AGENT_LOOP_RESULT_UNKNOWN`，没有 `turn_result`；独立 reader 恢复仍为 `result_unknown` |

命令输出为 TAP `2 passed / 0 failed`，reader PID 分别为 85661、85662，`B_UNKNOWN_CLEANUP` 两次均出现。该批次确认宿主 `turn_result:error` 不能结算原 operation，也确认专用 unknown 只在 explicit-final 入口 fail-closed；它仍是 fixture connection/模型，未覆盖真实 TCP/provider、工具副作用、跨 owner 或旧 operation reconciliation，因此不关闭 B-M16-001、B-M07-001、B-X08-001 或其他既有问题，状态继续 `partial/blocked/open`。

## 权限拒绝与 sidecar replacement 交叉复验（2026-10-18）

基于[独立 sidecar 命令](reproduce-process-resume.md)，运行 `B_PROCESS_MODES=replace B_NATIVE_SCHEDULER=1 B_PERMISSION_DENY=1`，使用真实 Qwen/TCP、默认 `ToolRuntime`/`PermissionRuntime`/`ConcurrentToolScheduler` 和自定义 `audit_append`。原 sidecar 先完成真实模型请求并进入 capability `execute_batch`，权限检查明确返回 deny；随后在响应交付前替换 sidecar。实际通过的 source wrapper 只调整 deny 组合的后置断言：原脚本要求单个 projected `tool_result_message` 和带工具副作用的新 scope，这两个断言与“replacement 发生在 projection 前、权限已拒绝”不相容；执行、持久事实、旧 operation、reader、资源清理等断言保持不变。

本次父进程 89817，原 sidecar 89843，replacement 89859，reader 89860，retry 89861，外层 exit 0，`B_PROCESS_ASSERTIONS pass`。原链路 `permissionChecks=1`、`toolExecutions=0`、文件目标不存在、provider/model stream 各 1；持久 facts 为 `tool_call`、`permission_started`、`permission_completed(decision=deny, B_AUDIT_PERMISSION_DENIED)`、`tool_result(error=permission_denied)`、`step_completed`。由于 replacement 发生在 projected tool message 之前，`toolRecords=0`，不能把“无 projection”误记为“无 deny fact”。

旧 operation 的唯一 terminal 为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`，host 结果为 `agent_invalid_state`；runtime trace 65 条、两个 producer，旧 producer 缺 `producer_end`，故 `incomplete/reconstructable=false`。独立 retry `execute=0/model=0/tools=0`，返回 `A recovered sidecar operation has an unknown terminal and cannot be safely re-executed.`；新 scope 不触碰旧文件，真实 provider 返回一次 `B_NEW_SCOPE_OK`，`toolExecutions=0`。reader replay 的 Context admission 为 accepted，但 completed pairing 仍为 `Context contains unpaired tool calls`，旧 operation recovery 仍 `result_unknown`。

这批把 M15 permission audit、M14 effect 未执行、M16 projection 尚未形成、sidecar replacement unknown 和新 scope admission 放到同一条真实链上；它不证明 deny 后的错误交付应自动补偿、不证明旧 operation settlement 或完整资源 drain，也不覆盖交互权限、内置工具、nsjail、跨 owner 或生产 CLI。因此沿用 B-X08-001/B-M16-001 及既有问题，不新增 ID，模块仍 `partial`、X08 仍 `blocked`、六项问题继续 `open`。

## 内置 write_file 与 sidecar replacement 交叉复验（2026-10-18）

按[独立 sidecar 命令](reproduce-process-resume.md)运行 `B_PROCESS_MODES=replace B_NATIVE_SCHEDULER=1 B_BUILTIN_WRITE=1`。本次使用原 `createWriteFileTool`、默认 `NodeFs`、真实 `ToolRuntime`/`PermissionRuntime`/`ConcurrentToolScheduler`、真实 Qwen/TCP；包装只计数、断言临时目标和替换时点，没有替换 write_file 校验或执行实现。

父进程 92288，原 sidecar 92303，replacement 92352，reader 92354，retry 92378，外层 `B_PROCESS_ASSERTIONS pass`、exit 0，finally 清理完成。原链路 `toolExecutions=1`、`provider/model stream=1`、`permissionChecks=0`（workspace `acceptEdits` 规则优先）且文件精确写入 `B_APPEND_ONCE\\n`；持久 facts 仍包含 `tool_call`、`permission_started`、`permission_completed(allow)`、`tool_result(success, write_file)`、`step_completed`。这次 replacement 在 projected `tool_result_message` 形成前发生，故 `toolRecords=0`、`applied/unapplied=[]`，不能把缺少模型投影误记成 NodeFs 写入失败。

旧 operation 唯一 terminal 为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`，host 为 `agent_invalid_state`，runtime trace 65 条、两个 producer，旧 producer 缺 `producer_end`，`incomplete/reconstructable=false`。独立 retry `execute=0/model=0/tools=0`，返回 `A recovered sidecar operation has an unknown terminal and cannot be safely re-executed.`；目标文件保持一行，未重复写入。reader replay 的 Context admission 为 accepted，但 completed pairing 为 `Context contains unpaired tool calls`，旧 recovery 仍 `result_unknown`。replacement 后新 scope 真实 provider 成功返回 `B_NEW_SCOPE_OK`，不代表旧 operation 已结算。

这批把内置文件副作用、workspace permission allow、durable domain fact、M16 投影缺口、sidecar replacement 和高层 retry admission 放在同一链路；它补足 B-X08-001 的 replacement/NodeFs 边，但不关闭取消结算、单结果投影、旧 operation settlement、完整资源 drain、nsjail 或跨 owner 共同验收。继续沿用现有问题 ID，模块 `partial`、X08 `blocked`、六项问题 `open`。

## 内置 write_file replacement 的原生 storage / 高层 resume（2026-10-18）

在上一节基础上运行 `B_PROCESS_MODES=replace B_PROJECT_STORAGE=1 B_HIGH_LEVEL_RETRY=1 B_NATIVE_SCHEDULER=1 B_BUILTIN_WRITE=1`。本次保留真实 `createAgentProjectSessionStorage`、原生 JSONL、`resumeAgentSession` 和默认 scheduler；三个独立 recovery child 依次尝试旧 turn、新 turn、再次新 turn，不使用手工 `restoredEntries` 或 synthetic ledger。

父进程 93198，原 sidecar 93204，replacement 93239，reader 93244，recovery 93250/93251/93252，外层 `B_PROCESS_ASSERTIONS pass`、exit 0，SSH/children/finally 均清理。原链路真实 NodeFs `write_file`/provider 各一次，文件精确一行，持久 `tool_result(success)` 与 allow permission facts 保留；old operation 仍唯一 `result_unknown/SIDECAR_INSTANCE_RESTARTED`，trace 65 条且因旧 producer 缺 `producer_end` 为 `incomplete/reconstructable=false`。

三次高层恢复分别为：

| recovery | 结果 | 关键事实 |
| --- | --- | --- |
| `old` | `duplicate_turn_start`，execute/model/tools/HTTP 均 0 | 仅新增一条 `session_metadata`；原 operation 仍 `result_unknown` |
| `new` | execute/prepare=1，HTTP=0，保存一次错误补偿并以 `Context contains unpaired tool calls` 结束 | 补偿 `tool_result_message` 有独立 runtime receipt，内容为 `Model error interrupted tool execution`；未重复 NodeFs |
| `new_again` | execute/prepare/HTTP=1，success | HTTP tool 内容为 `[result truncated]`；旧 success fact/补偿 receipt 保持，文件仍只有一行 |

`queryCommitEntries` 对新补偿 receipt 返回唯一对应 entry，旧 operation/fact 未被覆盖；三次 recovery 的 `tools=0`，没有再次调用 write_file。该链把原生 storage 恢复、旧 turn admission、M16 补偿、Context pairing、真实 provider continuation 和 NodeFs 不重复副作用放在一起，但不代表旧 unknown 已结算，也不证明 `[result truncated]` 是完整业务恢复。它不关闭 B-X08-001/B-M16-001、取消后的单结果结算、资源 drain、nsjail 或跨 owner 共同验收。
## 权限拒绝 + 原生 storage / 高层 resume 复跑（2026-10-18）

复跑命令为 `B_PROCESS_MODES=replace B_PROJECT_STORAGE=1 B_HIGH_LEVEL_RETRY=1 B_NATIVE_SCHEDULER=1 B_PERMISSION_DENY=1`，仍使用真实 Qwen/TCP、默认 `ToolRuntime`/`PermissionRuntime`/`ConcurrentToolScheduler`、原生 project storage、`resumeAgentSession` 和临时 `audit_append`。本次只修改 deny-specific 断言：replacement 发生在 projected tool message 形成前，因此要求 `disk.tools.length=0`，并要求持久 domain `tool_result(error)`；高层恢复后的目标文件在 deny 分支必须保持 `ENOENT`。

本次父进程 96744，原 sidecar 96803，replacement 96809，reader 96812，三个 recovery child 96813/96818/96819；原 sidecar 按预期 `SIGKILL`，其余 child、SSH 和 finally cleanup 均正常，`B_PROCESS_ASSERTIONS pass`。原链路 `permissionChecks=1`、`toolExecutions=0`、`provider/model stream=1`、目标文件不存在；JSONL facts 依次保留 `tool_call`、`permission_started`、`permission_completed(decision=deny, B_AUDIT_PERMISSION_DENIED)`、`tool_result(error=permission_denied)`、`step_completed`。由于 replacement 早于 projected message，`toolRecords=0`，不把缺失 projection 当作 deny fact 丢失。

旧 operation 的唯一 terminal 为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`，host result 为 `agent_invalid_state`；trace 65 条、两个 producer，旧 producer 缺 `producer_end`，因此 `incomplete/reconstructable=false`。reader replay 的 Context admission 为 accepted，但 completed pairing 仍为 `Context contains unpaired tool calls`；独立旧-operation retry 的 execute/model/tools 均为 0，并以 unknown fail-closed 文案结束。

三个原生高层恢复 child 均未执行工具，目标文件始终 `ENOENT`：`old` 以 `duplicate_turn_start` 拒绝且 execute/prepare/HTTP 均 0；`new` execute/prepare 各 1、HTTP 0，在 Context pairing 前保存一条同 call 的错误补偿 `tool_result_message`，带独立 runtime receipt，结果为 `Model error interrupted tool execution`；`new_again` execute/prepare/HTTP 各 1、HTTP 200/success，provider 请求中的 tool 内容为 `[result truncated]`。补偿 receipt 可由 `queryCommitEntries` 唯一查询，原 deny fact、原 operation 和目标文件均未改写。

这批把 M15 deny audit、M14 无执行副作用、M16 未形成 projection、M10 replacement、原生 storage admission 与高层 continuation 放到同一真实链上；它仍不证明 deny 后错误交付、旧 operation settlement、取消后的单结果结算、完整资源 drain、nsjail、跨 owner 或生产 CLI 恢复。沿用 B-X08-001/B-M16-001 及既有六项问题，模块 `partial`、X08 `blocked`、问题均 `open`。

## C 组真实 permission-abort 与下一 turn 配对复验（2026-10-18）

运行 C 组现有探针 `env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-abort --case=allow`，先执行 `node --check`；探针 exit 0，未修改 C 文件、生产代码、测试或协议。该命令使用真实 Gateway、真实 Qwen3.5-27B/vLLM、生产 permission/Gateway/JSONL 路径和临时项目，结果仅登记到 B 的交叉台账。

本次唯一 provider POST 为 HTTP 200，`wireUsage=3495/28/3523`，permission pending 在 abort 前为 1，公开 abort 成功后为 0；迟到 permission decision 返回 `delivered=false`，工具调用数为 0。持久事件包含 `permission_request`、`permission_denied` 和 `turn_completed(finishReason=aborted_streaming)`，原 run 为 `aborted`，operation ledger 为单一 `cancelled` terminal。原始模型请求已收到 tool call，但没有执行副作用。

关键跨组结果是取消后的投影：同一 `toolCallId=chatcmpl-tool-95540e56a6da9269` 在原生 archive 中保存两条 `tool_result_message`，两条均 `isError=true`，分别为 `Tool execution cancelled.` 和 `Model error interrupted tool execution.`，各自有独立 `entryId`、`receiptId` 和 `operationId`。读盘与 replay diagnostics 均为空，但生产 `validateToolProjection` 的“首条结果前缀”通过、包含第二条结果时失败为 `Unpaired tool result: chatcmpl-tool-95540e56a6da9269`；ContextStore 同样拒绝完整消息序列。

同一 session 的下一 turn 未发出新的 provider POST 或工具调用，在 sidecar terminal payload 阶段以 `agent_invalid_state`/`Unpaired tool result` 结束；关闭 Gateway 后的独立冷重开也保持 `pendingPermissions=0`、`providerPosts=0`、同一配对错误。原 run 的 durable usage/result usage 均为空，尽管原始 provider usage 已保留于 model request/receipt 观察中；文件和 JSONL 原文未被重写。

这条 C→B 共同链把 M15 permission pending/迟到裁决、M14 零副作用、M16 双错误补偿、M05 pairing、M04 receipt 和下一 turn admission 放在同一次真实 Gateway/provider 运行中。它直接增强 B-X08-001 与 B-M16-001 的跨组证据，但不证明所有取消入口同根、不证明旧 operation 已重新结算、也不覆盖 sidecar SIGKILL、nsjail、跨 owner 或完整资源 drain；六项问题继续 `open`，X08 继续 `blocked`。

## C 组真实 permission-deny 后续 turn 对照（2026-10-18）

复跑 C 组同一合法工具矩阵：`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --receipt-identity --include-usage --permission-followup --case=deny`。命令 exit 0，使用真实 Qwen3.5-27B、Gateway WebSocket、默认 stdio sidecar、生产 permission/JSONL 路径和原生冷 reader。

首 turn 的真实 provider 请求均 HTTP 200，wire usage 为 `3493/28/3521` 与 `3615/57/3672`，聚合为 `7108/85/7193`；permission request 一次、deny 一次、工具执行为 0，目标文件未变。持久 archive 只有一个该 `toolCallId=chatcmpl-tool-b97d55792238c6ae` 的错误结果，`resultCommit` 为单一 receipt/operation；首 operation `completed`，`permissionDenials` 保留 `permission_required`。独立 reader 为 100 entries，read/replay diagnostics 均为空，结果 usage 与 live/durable usage 一致。

deny 后的同一 session 下一 turn 发出恰一个新的 HTTP 200 请求，usage `3691/6/3697`，无权限请求、无工具执行，终态 `completed`，结果为 `C_PERMISSION_FOLLOWUP_OK`。三条 provider receipt 与 122-entry 冷重放逐笔一致，session usage 为 `10799/91/10890`，原 turn 未被重写，迟到 allow 返回 `delivered=false`。这与前述 abort 对照形成边界：正常 deny 的单错误结果可配对并允许 continuation；abort 的同 call 双错误结果使下一 turn 在 provider 前以 `agent_invalid_state/Unpaired tool result` 失败。

该对照只证明 M15 deny → M14 无副作用 → M16 单结果投影 → M05 continuation 的正常路径，不证明取消后的补偿结算、orphan/duplicate result 处理、旧 operation reconciliation、sidecar 崩溃恢复、nsjail 或完整资源 drain；不新增问题 ID，B-X08-001 与 B-M16-001 及其余问题继续 `open`。

## C 组真实 Responses permission-abort 协议共同边（2026-10-18）

运行 C 组受限 Responses 模式：`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --responses-protocol --receipt-identity --include-usage --permission-abort --sidecar-terminal --case=allow`。命令 exit 0，未修改 C 探针、生产代码、测试或公共协议；本节只把协议交界结果登记到 B。

真实 `/v1/responses` provider 只收到一笔 HTTP 200 POST，wire/终帧 usage 为 `input=3522, output=88, total=3610`，终帧为 `response.completed/status=completed`，随后 Gateway permission pending 为 `1→0`。真实 sidecar capabilities 声明 `execute.cancel=true`、`runtimeCommitReceipts=1`；取消请求收到 `ok=true/cancelled=true`，并观察到最终 `agent.execute.cancelled` sidecar frame，`outcome=cancelled`。迟到 permission allow 为 `delivered=false`，工具执行和文件副作用均为 0。

Responses 的流 `function_call` 使用 provider `call_id=chatcmpl-tool-ac2918313b21b2eb`，但取消后的 native archive 使用内部 `call_b02d7e6035584711`；该身份映射差异仅作为本次兼容服务的观测保留，不把它归因成 B 新问题。archive 共 92 entries，只有一个 call message，却有两个同 `toolCallId` 的 `tool_result_message`，分别为 `Tool execution cancelled.` 与 `Model error interrupted tool execution.`，各自带独立 transcript receipt/operation。生产 pairing 的首条结果前缀通过，完整消息序列报 `Unpaired tool result: call_b02d7e6035584711`；ContextStore 复验同样拒绝。

原 operation ledger 为单一 `cancelled/aborted_streaming` terminal，但 durable/run/cold replay usage 均为空，尽管 Responses 原始终帧 usage 已保留在 provider receipt/旁录。下一 turn 与独立 Gateway 冷重开均不发 provider POST 或工具调用，在 terminal payload 阶段以 `agent_invalid_state`/`Unpaired tool result` 结束。该协议路径独立复现 Chat Completions abort 的双结果与恢复失败，增强 M15→M14→M16→M05/M04 的跨协议证据；仍不证明官方 Responses/SDK、ACP、跨进程 pending reconciliation、旧 operation settlement、SIGKILL、nsjail 或完整资源 drain，不新增问题 ID，B-X08-001/B-M16-001 及其余问题继续 `open`。

## C 组真实 Responses permission-deny 后续 turn 对照（2026-10-18）

运行同一合法工具矩阵的 Responses deny 控制：`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/real-gateway-permission-matrix-probe.mjs --responses-protocol --receipt-identity --include-usage --case=deny`。命令 exit 0；真实 `/v1/responses` 两次 HTTP 200，首/次 wire usage 为 `3522/58/3580`、`3681/141/3822`，durable run 聚合 `7203/199/7402`。permission request/deny 各一次，工具执行与文件副作用为 0，首 operation `completed`，archive 211 entries、一个 call 和一个 error result，read/replay diagnostics 均为空。

Responses 流中的首 call id 与续接 `function_call_output` 保持一致（`call_ad987322b79f119a`），两笔 receipt 均 success/complete；冷 replay result 为 success，原生 permission denial 保留 `permission_required` 语义。该正常控制与协议 abort 的同 call 双错误结果和下一 turn `Unpaired tool result` 形成同协议边界，但不证明官方 Responses/SDK、ACP、结构化费用结算、取消补偿、旧 operation settlement、SIGKILL、nsjail 或完整 drain，不新增问题 ID，B-X08-001/B-M16-001 继续 `open`。

## C 组 ACP permission 方向边界（2026-10-18）

运行现有 ACP 方向探针：`env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/C/acp-permission-direction-probe.mjs`，exit 0。探针向当前 `AgentLoopSidecarServer` 发送 JSON-RPC 风格 `session/request_permission` client-to-agent 请求；返回一条 `kind=error`、`code=INVALID_KIND`、`retryability=unsafe`，不是 JSON-RPC response，`responseCount=1`，`executionStarted=false`。该结果确认当前 sidecar Module Protocol 不接受此 ACP 请求方向，不能被解释为 agent-to-client permission event 已交付或 ACP permission 合同通过。

这条负向证据只补 M10/M15 与协议入口的边界，保持 ACP 标准 client、双向 permission 报文、Gateway/SDK bridge、真实工具副作用和部署验收未通过；不新增 B 问题 ID，不改变 B-X08-001/B-M16-001 或其他问题状态。

## B-M07-001 同实例生命周期三态复跑（2026-10-18）

按[同一 runtime 三态命令](reproduce-plugin-startup.md)重新运行公开 `LoopPluginRuntime` 探针，Node child PID `10354`，exit 0，末尾输出 `B_PLUGIN_REENTRY_ASSERTIONS pass`。该探针不替换 runtime 方法、不读取 private 字段；插件仅记录 create/finish/observe/dispose，未接 provider、transport、writer、工具或外部句柄。

三态结果如下：

| 状态 | 新观察 | 约束 |
| --- | --- | --- |
| `create_failure_retry` | generation 0 在 `second.create` 抛 `B_REENTRY_CREATE_FAILED`；未清理即 retry，generation 1 的 first/second/third 均先 create，随后仍报 `Duplicate lifecycle unit identity ... beforeRequest`，`describeUnits=[]`。显式 finish/dispose 后旧 first 与 generation 1 实例才各自清理；fresh runtime 可初始化三 unit。 | 证明失败回滚后的同实例 retry admission/entries 残留，不等同 AgentLoop 每 run 新建 runtime 的 finally 回滚。 |
| `hookless_after_dispose` | generation 0 finish/dispose 后同 runtime 重入返回成功；新 generation 1 立即被 dispose，`finish.1` 被旧 `finished` 状态短路；后续 observe 同时调用 `observe.0`、`observe.1`。fresh runtime 对照才正常 finish/dispose。 | 证明 dispose 后重入没有显式 admission 错误，且 lifecycle flags/entries 混用；不外推生产 composition 必重用实例。 |
| `late_create_after_new_signal` | 旧 generation create 在 signal 取消后报 `AgentLoop plugin late failed during create`/`AgentLoop plugin cancelled`；随后 generation 1 initialize 成功。旧 create 放行后旧 instance 的 `dispose.0` 仍为 0，runtime finish/dispose 只清理 generation 1；探针最后手工 dispose 旧 instance 一次。 | 证明迟到 create 没有由 runtime 自动收敛到原 generation；手工 dispose 不计为 runtime 清理或完整 drain。 |

本轮只复验 B-M07-001 的公开 runtime 生命周期反例，未修改生产代码、测试或协议，也未把 fixture 结果推广为真实 provider、四场景卸载、UNI-07 资源树或跨 owner 验收。B-M07-001 保持 `P1 / open`，其余五项问题、模块 `partial`、X08 `blocked` 与 UNI/X 状态不变。

## B-X04-001 默认 sidecar 物化绑定观察复跑（2026-10-18）

按[物化命令](reproduce-sidecar-materialize.md)仅运行允许的 `B_MATERIALIZE_BINDING_OBSERVE=1 B_MATERIALIZE_MODES=baseline` 观察，先执行公开 host port 的三种对象形态对照，再启动独立默认 sidecar、真实 Qwen/TCP、原生 JSONL/trace reader。首次抽取错误地把 `node --import ...` shell wrapper 一并送入 Node，产生语法错误；该命令未进入探针，随后只抽取 heredoc body 重跑，最终 child PID `11260` exit 0，输出 `B_SIDECAR_MATERIALIZE_BINDING_OBSERVED pass`、`B_SIDECAR_MATERIALIZE_OBSERVED pass` 和 `B_SIDECAR_MATERIALIZE_CLEANUP`，sidecar `11293`、reader `11314`、SSH 均正常退出。

公开端口对照保持：原对象调用顺序为 `prepare → materialize_prepared_request`；浅复制与 `structuredClone` 均只调用 `prepare`，并报 `Prepared invocation is not bound to a host model request.`。默认 sidecar 组中 `materializations=0`、`execute=1`、`reconnects=0`、`dropped=false`、`aborted=false`；`requestRouted` 已看到 `maxContextTokens=65536`，但 sidecar stderr 记录 `[agent:auto-compact] post-routing failed ... Prepared invocation is not bound to a host model request.`。

绑定错误被既有 post-routing 路径吞下后，真实 provider 仍收到一次 HTTP 200，唯一用户消息请求成功，turn terminal 为 `success/completed`；原生 JSONL 为 25 entries，operation `started → accepted → terminal(completed/success)`，reader diagnostics 为空，recovery 为 terminal/completed。compaction facts 为单一 `compaction_started` 与 `compaction_completed(status=skipped)`，runtime trace 86 records、`complete/reconstructable=true`，provider log 一次且 `responseComplete=true`。

这次观察把“路由预算窗口已变化”与“host materializer 实际未调用、错误被 post-routing catch 后继续模型请求”直接放在同一真实 sidecar 链上；它不证明真实 token overflow、预算物化成功、取消/断连态物化或默认 Loop 修复。不能以 HTTP200、success、skipped compaction 或 complete trace 关闭 B-X04-001；问题保持 `P2 / open`，X04/UNI 与模块/X 状态不升级。

## X09 replacement 后旧 operation/stream control 查询（2026-10-18）

在同一独立 sidecar 命令上运行 `B_PROCESS_MODES=steer B_STEER_CONTEXT_PROBE=1 B_STEER_REPLACE_ON_SAVE=1 B_STEER_CONVERSATION_RETRY=1`，父 `15413`、原 sidecar `15437`、replacement `15453`、reader `15473`、续跑 child `15474` 均完成，`B_PROCESS_ASSERTIONS pass`；原 sidecar 按预期 `SIGKILL`，其余 child/SSH exit 0。

replacement 握手返回新 `moduleInstanceId=b-replace-new` 与新 `connectionGeneration`。用原 operation 的 `requestId=request-471fd7f7-26bc-4a5a-b296-e5832502636f` 查询 replacement `status` 得 `ok=false/code=UNKNOWN_REQUEST`；用原 `streamId=stream-qwiivbibu4`、原 binding 和 `lastAppliedSequence=10` 请求 `resume` 得 `ok=false/code=CURSOR_EXPIRED`。宿主 JSONL ledger 同时仍为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`，没有把新实例的未知请求误记成旧 operation terminal。

该 control 查询补足 transport 层“replacement 无旧 stream 状态”与宿主 durable unknown 的分离：旧 stream 没有被新 sidecar 继续消费，也没有重复 execute；续跑 child 只发起一个新 operation，真实 HTTP 1 次，Steer 文本在新请求中恰好 1 次，原 receipt/entry 与旧 operation 记录不变。`UNKNOWN_REQUEST`/`CURSOR_EXPIRED` 不是旧 operation settlement，也不证明 mailbox claimed item 已 ack；B-X09-001 仍 `P1/open`，X09/UNI 继续 `partial`，X08 及其余既有问题状态不变。

## 原 owner 存活时不同 turn 的原生恢复（2026-10-18）

在 [宿主 SIGKILL 命令](reproduce-host-crash.md)加入 `B_HOST_LIVE_OWNER=1 B_HOST_LIVE_NEW_SCOPE=1`；Steer 态再加 `B_HOST_STEER=1`。原 owner 通过 IPC 报告 durable save 完成后，阻塞在 capability/turn module 响应发送处；第二独立进程实际调用 `resumeAgentSession` 读取同一 project storage，提交不同 turn/run/operation（`-live-scope` 后缀），模型 `toolChoice:none`，工具执行路径禁止调用。第二进程退出时监督进程确认原宿主仍存活，之后才 SIGKILL 原宿主、运行独立正式 restore 并公开查询原 sidecar。此模式随后清理，不启动 replacement 或 old/new/new_again 恢复链。

### 保留的失败与命令修正

- 把 process substitution 当 Node filename 并同时加 `--input-type=module`，返回 `ERR_INPUT_TYPE_NOT_ALLOWED`，尚未进入探针。
- 固定行号提取在文档变化后截入脚本内部，报 `Identifier 'original' has already been declared`，尚未进入探针。最终按 fenced shell/heredoc 标记抽取 body，经 stdin 送入 Node。
- 首次实际工具态 session `45734` exit 1：监督 `20394`、sidecar `20449`、原宿主 `20450`、第二 owner `20483`、reader `20501`。第二 owner execute/prepare/HTTP 各 1、成功，JSONL `67→88`，原工具只执行一次；外层旧断言仍按“原 entries 加 metadata 一条”期待 68，实际 88，报 `88 !== 68`。这次未完成正式 restore/status 断言，不能追认为整组通过；进程和临时目录已清理。随后外层以第二 owner 的实际 after entries 为依据，并按旧 turn/operation identity 分别断言，不再假定没有新 turn terminal。

最终执行时从 fenced `sh` 块中跳过 `node --import` wrapper，在 `JS` 行停止，用 `env -u NODE_OPTIONS node --import tsx --input-type=module` 读取 stdin。下列两次均输出 `B_HOST_ASSERTIONS pass` 和 `B_HOST_CLEANUP removed:true`，终端 exit 0。

### 工具态加强运行

session `90069`：监督 `20878`、sidecar `20964`、原宿主 `20982`、第二 owner `20992`、reader `20995`。原 execute/tool/provider 各 1，默认 scheduler 执行临时自定义工具 `audit_append`，文件恰为一行 `B_HOST_ONCE\n`；这是默认 scheduler 的真实副作用，不是内置 write_file/nsjail 验证。原 call `chatcmpl-tool-ab823d77e5508d34`，domain success sequence 67、entry `4b8ab296-744d-4172-a010-0ed9b73ba39e`。

第二 owner 读取 68 entries，完成后 89：execute/prepare/HTTP 各 1，HTTP200、一个 success；新 operation terminal sequence 86/completed，新 turn success 88，metadata 89。实际 HTTP messages 只有旧 accepted user input 和新 user `Reply only B_HOST_LIVE_NEW_SCOPE.`，没有旧 assistant/tool call/result；resume diagnostics 有一条 `Skipping durable message for incomplete turn b-host-turn.`。原 entries 全前缀和 operation records 不变，旧 turn_result=0，domain tool_result 仍只有一条，tool_result_message=0，文件仍只追加一次。

独立 reader 实际 `storage.restore()` 为 89 entries、diagnostics=[]；旧 operation ledger 仍 incomplete。原 request `request-e03840b0-353f-4684-94ae-da3d201b6692`、stream `stream-0lehv62e4bso`，binding `b-host-original / b-host-original-0ta7xgawbmkj-i2y3romsfkp`；SIGKILL 宿主后查询原 sidecar status 仍 running、cancelRequested=false。原宿主与 sidecar 最后按预期 SIGKILL，第二 owner/reader/SSH exit 0，临时目录删除。

### Steer 态加强运行

session `70886`：监督 `21182`、sidecar `21190`、原宿主 `21193`、第二 owner `21194`、reader `21204`。原 execute/provider 各 1、工具 0，durable Steer sequence 17、entry `d80454bf-7080-41cd-bd1b-0d3b1873615f`、receipt `03570f7c-efcc-41b9-a133-a9ac954a41e6`；原 inbox insert sequence 8、claim 16，保存后 domain inbox 为空。

第二 owner JSONL `17→38`，execute/prepare/HTTP 各 1、HTTP200/单 success；实际 HTTP 恰为旧 user `Do not call tools. Reply only B_HOST_INITIAL.` 加新 user `Reply only B_HOST_LIVE_NEW_SCOPE.`，没有已保存的 `B_HOST_SAVED_STEER` 或旧 assistant。resume diagnostics 有两条 incomplete-turn warning。原 entries 前缀、durable entry/receipt、inbox mutations 与旧 operation 不变，applied/unapplied=0、旧 turn_result=0；新 operation terminal sequence 35/completed，新 success 37，metadata 38。

独立正式 restore 为 38 entries、diagnostics=[]，旧 ledger incomplete。原 request `request-37590a32-69c0-4d04-9819-811c85998493`、stream `stream-zb3xthzsxd`；SIGKILL 原宿主后原 sidecar status 仍 running、cancelRequested=false。原宿主/sidecar 按预期 SIGKILL，第二 owner/reader/SSH exit 0，临时目录删除。正式 storage restore 无诊断不抹去恢复 conversation 时的 incomplete-turn warning。

### 代码归因与范围

`resumeAgentSession.ts:62-102` 每次 restore 并创建新的 Session/handle，恢复入口本身不在这里查询原 owner 的存活状态；`AgentSession.ts:114-115,180-188` 的直接 submit 进入该实例的 turn，`AgentHandle.ts:73-87` 的 activeRuns admission 属于 handle 实例，而本命令调用的是 `resumed.session.submit`。`SessionDomainValidation.ts:115-118` 拒绝已存在的 turnId，不能从同 turn 的 duplicate 推出不同 turn 会被同样拒绝。以上均是当前路径归因，不代表上层 Gateway/router 没有自己的协调。

`src/session/projection/AgentTranscriptProjections.ts:88-105,147-179` 由 turn_result 维护 completedTurnIds；accepted_input 可进入 conversation，但 incomplete turn 的 assistant_message/tool_result_message/durable_message 被跳过并给 warning。两次真实 HTTP 说明该过滤在原 owner 死亡前已生效；新 success 没有投影旧工具结果，也没有交付或 ack 原 Steer，更未 settlement 旧 operation。

两 owner 共用同一 TCP sidecar、不同连接 binding，原 owner 在第二 owner 写入期间始终停在响应发送处，之后被杀死；未运行同时竞争 append 或原 owner 恢复写入，故不声称序号损坏、多 writer 安全或全 session fencing 缺陷。只补直接原生恢复的 M05/M16/M10、X08/X09 与 [D X12 恢复/admission](../D/issues.md) 交界，不新增重复问题或修改相邻台账，不扩展为 Gateway、stdio、nsjail、部署、旧 operation reconciliation 或完整资源 drain 验收。所有模块 partial、X08 blocked、五 P1/一 P2 open、UNI/X 状态及目标 active 保持。

本轮收尾只检查 B 文档：18 份 Markdown、240 个本地链接无缺失、34 个 fence 标记成对；包含未跟踪 B 文件的逐行空白检查通过，修改命令的 `zsh -n` 与外层 Node `--check` 通过，`git diff --check` 通过。已知失败/通过运行的 15 个 PID 均不存在；运行日志另记录 SSH 和临时目录清理完成。HEAD 仍 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，原暂存生产/测试改动与未暂存 lockfile 保留；本轮仅修改 B 目录的复现说明及 README/coverage/evidence/issues，没有 commit、push、部署或内存更新。

## 第二 owner 完成后放行原 owner 的持久恢复（2026-10-18）

上一节第二 owner 写完后 SIGKILL 原 owner，未测试旧 owner 继续写入。本轮在同一 [宿主命令](reproduce-host-crash.md)加入 `B_HOST_LIVE_RELEASE=1`，使用已有 `B_HOST_LIVE_OWNER=1 B_HOST_LIVE_NEW_SCOPE=1`；Steer 态另加 `B_HOST_STEER=1`。原 owner 暂停后不被杀死；第二独立 `resumeAgentSession` owner 完成不同 turn/run/operation 并退出后，监督进程才通过 IPC 放行原 owner。原 owner 的 response wrapper 随后发送原 module 响应，运行原 Loop 到自然终态，最后 dispose。两 writer 无同时 append，未替换生产 storage/sequence、未手工追加/删改/重排 JSONL。

工具原 prepare 的强制 `audit_append` 只用于首轮；此模式在原工具已执行后把后续 prepare 的 `toolChoice` 设为 none，避免每步重复强制调用。工具仍由原默认 scheduler 执行临时自定义实现，不称内置 write_file、Linux/nsjail 或执行 world 验收。Steer 首轮及后续仍用 none。冷 reader 先读 raw 物理行，再调用原 `readTranscript`、正式 `storage.restore()` 与一个新 `resumeAgentSession`；冷恢复的 model/runtime 端口只计数并在误入时抛错，不提供替代执行。

### 初次工具观察与加强断言

session `78222` exit0：监督 `24528`、sidecar `24552`、原宿主 `24553`、第二 owner `24558`、reader `24590`，均 exit0，SSH exit0、临时目录 removed。原工具/domain result sequence72，暂停时73 entries；第二 owner `73→94`、execute/prepare/真实HTTP各1、HTTP200/单success，旧事实与前缀不变。放行后原宿主 execute1/tool1/HTTP2、单success；物理前94条保持，随后原 writer 从 tool_result_message sequence74续写到88，共109条。原 operation completed85、success87；新 operation completed91、success93。文件仍只有一行 `B_HOST_ONCE\n`。

独立 reader diagnostics=[]，正式 restore 和冷 resume 均报 `sequence_not_increasing: received 74 after 74`。初次 reader 输出全量 physical/operations/facts，较长的工具输出展示被截断；已保留错误、终态与物理回退段，未把缺失展示内容补作其他证据。本轮据此将命令加强为直接断言 restore/resume 错误码、重复序号/物理回退、两 completed/success、工具/Steer事实数量，以及冷 model/runtime调用0，并改为输出物理 sequence 列表和首个回退点。初次运行无探针失败，不与下一次加强断言覆盖混称。

### 工具态加强运行

session `44790` exit0：监督 `25207`、sidecar `25219`、原宿主 `25227`、第二 owner `25297`、reader `25307`。原 request `request-f41de9dc-c7f1-434e-a0eb-57fe2a49e7d2`、stream `stream-dx3d2xxhri`，原 binding `b-host-original / b-host-original-1sssid0w30n-vpaxpk4jup`；原 domain result sequence67、entry `0c2ac147-7ee5-418e-9b3b-e857d73a1172`、call `chatcmpl-tool-bce49ade3eef05d5`。第二 owner 读取68、写至89；execute/prepare/HTTP各1、HTTP200/单success，实际新请求仅旧 accepted input与新user，旧operation/前缀保持。

放行后原宿主自然exit0，execute1/tool1/HTTP2、无thrown、单success，文件恰一行。物理日志先`1..89`再`69..83`，共104条；前89条原始字节不变。首个回退为新turn metadata89（entry `b99b400d-f362-4bfb-aa1e-f55446dae65c`）之后原turn projected tool result69（entry `53e639f3-1ce1-4eb1-9313-4f15defc819a`），其parent仍是原旧writer的entry `7462c3c4-a89c-4f16-9a15-4d4f1a48b436`。重复序号69..83共15个；projected result receipt `ccb2f4d2-4056-4107-a70d-7fbf1402a76a`，domain result和projected result各一条，无重复工具执行。

raw/sorted reader可见原 operation completed80、原success82，新operation completed86、新success88；但readTranscript diagnostics=[]不能证明持久事件日志有效。正式storage.restore和冷resume均报`sequence_not_increasing: received 69 after 69`，冷modelCalls=0/runtimeCalls=0、resumed=false。sidecar/原宿主/第二owner/reader与SSH均exit0，临时目录removed，输出`B_HOST_RELEASE_OBSERVED pass`仅表示反例断言通过。

### Steer态加强运行

session `36143` exit0：监督 `24836`、sidecar `24909`、原宿主 `24910`、第二owner `24914`、reader `24953`。原request `request-650dbbbd-092b-485f-ba1f-171a746c894e`、stream `stream-bgil9l7wd2q`、binding `b-host-original / b-host-original-zjokv22cwef-90hwb9tzra4`。原inbox insert8/claim16，durable17、entry `9dc8b375-03d9-4da7-90bd-6d3008f58e53`、receipt `7b7db7bf-80d8-4d2a-9e47-bdad3ae20823`。

第二owner `17→38`、execute/prepare/HTTP各1、HTTP200/单success，实际请求只有旧accepted input和新user，不含原Steer，原prefix/operation/receipt/inbox不变，domain inbox为空且applied/unapplied=0。放行后原owner execute1/tools0/HTTP2、单success，并报告原item恰一次`steer_applied`；durable/receipt仍仅一份，无新增inbox mutation。该事件是原owner恢复消费的局部事实，不代表跨owner mailbox交付/清理合同已通过。

物理日志先`1..38`再`18..34`，共55条；前38条字节保持，重复序号18..34共17个。首个回退为新turn metadata38（entry `deefa689-1b2f-4008-b567-86771e3071a0`）后原turn step_completed18（entry `0c516c4b-dc2b-4326-bd08-bb3be371b2a1`），其parent仍为原durable17。原/新operation completed31/35，原/新success33/37；reader diagnostics=[]，正式restore与冷resume均报`sequence_not_increasing: received 18 after 18`，冷model/runtime各0，resumed=false。所有child/SSH exit0，临时目录removed，`B_HOST_RELEASE_OBSERVED pass`。

### 归因、责任与未通过项

增读`SessionRuntime.ts:106-152`：restore先验证event log/domain，sequence/lastEntryId及commitTail是当前runtime实例状态，commit只对当前内存sequence/history校验并在publish后推进；另一个进程append不会更新它。`ProjectSessionStorage.ts:337-347`正式restore调用events.restore；`SessionEventLogValidation.ts:26-55`拒绝不严格递增sequence。`TranscriptReader.ts:49-84`只检查行JSON/shape并按sequence/createdAt排序，不诊断重复sequence，所以错误信息是sorted输入的`69 after 69`/`18 after 18`，而物理文件的回退实际为`89→69`/`38→18`，两者不能混用。

这比上一节“旧owner未再写、旧operation仍incomplete”多覆盖了旧owner恢复写入：本轮旧operation自然写出completed/success、工具投影形成或Steer applied出现，日志仍不可正式恢复。两态没有取消或unknown reconciliation，也没有SIGKILL/replacement；不能拿本轮completed关闭B-X08/B-X09条件，更不能把业务成功等同跨进程持久恢复。沿用[A-PERSIST-001](../A/issues.md)既有跨进程writer问题及[D X12恢复/admission](../D/issues.md)，不新增B重复ID或修改A/D状态。

这是直接原生Session多owner入口的人为顺序调度，不证明完整Gateway/router默认允许这种owner组合，未验证同时append、stdio、nsjail、部署或所有资源树排空。模块partial、X08 blocked、五P1/一P2 open、UNI/X状态保持，完整目标仍active。

本轮收尾：18份B Markdown、248个本地链接无缺失、34个fence标记成对、逐行尾空白检查通过；修改命令`zsh -n`及外层Node语法检查通过，`git diff --check`通过。三次运行的15个已知PID均不存在，各运行已报告child/SSH exit0、临时目录删除。HEAD仍`44440c9fd23eacc73d0826e662f746bd28da5aa1`；仅更新B目录的复现命令与四份台账，未修改生产/测试/协议或A/D台账，未commit/push/部署/更新memory。

## D 实际进程死亡后的模型结果与补偿共同核对（2026-10-18）

上一轮旧writer续写是进展；本轮转向M16与D X07/X12既有实际进程死亡证据，避免把更多相似新turn success当门禁通过。D已有 [原始恢复产物](../D/artifacts/pending-crash-same-root-recovery/summary.json)、before/after快照和逐行stdio module日志。本轮没有重跑D会追加原canonical session的恢复命令，也未调用D的写报告query分支；新增[B只读脚本](verify-d-recovery-evidence.mjs)，读取D原始数据并只在B写 [独立核对结果](artifacts/d-recovery-independent-query.json)。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-d-recovery-evidence.mjs \
  artifacts/d-recovery-independent-query.json
```

初次reader PID27165、exit0核对10个文件；随后加入独立stdio-module-calls.jsonl与result.calls逐字段一致断言和child exit0断言，加强reader PID27329、exit0核对12个文件。最终报告保存加强结果，两次均无失败。源码定位首次猜测`src/model/messages/MessageProjector.ts`不存在，按rg --files找到实际`src/context/projection/MessageProjector.ts`后读取；此为读路径错误，不是运行失败。

脚本直接读取原session JSONL及保存的before.transcript.jsonl/after.entries.json，确认物理原prefix保持、当前canonical与saved after逐字段一致。生产SessionRuntime.restore实际校验event log/domain，生产replay/ContextStore与validateCompletedToolProjection检查完整配对；旧快照另外经生产MessageProjector投影，与当时模型收到的工具结果逐字段一致。通过原operation identity恢复ledger，并对照独立module日志中收到的receipt，不把D汇总文案本身当证据；每个输入在核对前后逐字比较，12文件均未改变。

| 核对面 | 故障session A | 健康session B |
| --- | --- | --- |
| 原/最终entries | 26 / 44 | 35 / 52 |
| 原domain fact | seq21 success，entry d5e5469d-1009-480f-9d40-fbf614fc0ba4 | seq21 success，entry 5a600162-4962-4528-abbd-6175cccd4b8c |
| 原call | D-shared-write-call | D-shared-write-call，各session独立 |
| 旧ledger | result_unknown | terminal |
| 保存的实际新模型请求 | 1个原call/1个占位result；raw不存在、正文[result truncated] | 原result raw逐字段等于domain success |
| 原快照的生产MessageProjector | 同一占位，warning tool_result_injected一次 | 无注入warning，原success不变 |
| 新结果保存 | seq40 error tool_result_message，同原call、属于新turn | 无新增结果message |
| 校验与业务 | event/domain/replay/completed pairing通过、新turn success | 同左 |
| 新工具/新fact/文件变化 | 0 / 0 / 无 | 0 / 0 / 无 |

A的补偿entry `6c0d11e1-f361-47f2-9f34-2e8037d096cc`、receipt `813d0524-c7f5-479d-8a08-53fe4ea6d347`，保存在新turn `D-pending-crash-recovery-A`、seq40，晚于新model_request seq34；raw为error/tool_execution_failed、`Model error interrupted tool execution.`。独立stdio模块日志确有child收到对应receipt的response。原success fact未变、新domain tool_result=0，故不能把该receipt解释为原success内容的确认。B没有补偿，实际模型旧result保留完整原success raw。效果文件均保持原19字节 `D session A/B effect\n`，本轮核对也未改变它们。

原D运行使用actual createLocalGateway/default stdio child、内置write_file和显式audit session execution provider包原生fs，模型为deterministic no-tool fixture。源Gateway/child PID A31933/31937、B31959/31969、child exit0来自原lifecycle记录；本轮新增的是reader27329的独立只读核对，不是新的Gateway/provider HTTP运行，不称真实模型/Linux/nsjail/网络隔离、trace join或全资源drain。源日志中无新execute_batch、ToolRuntime/permission/provider writes均0，不证明全局at-most-once。

归因增读`MessageProjector.ts:20-49,154-203`：模型投影为未匹配call注入raw-less占位；`TurnFinalizer.ts:65-84`逐canonical messages扫描pending call；`toolBatchStages.ts:118-126`用missing/error构造补偿并persist/append。占位使模型payload结构配对，finalizer后来保存错误，两阶段均未在该路径用旧domain success恢复原内容。完整配对/replay成功不能等同执行事实、模型可见值和补偿receipt语义一致。

本证据增强M05/M11/M16、X08与D X07/X12、UNI-03/05/06共同边，不把D实际断连条件与B取消双补偿或orphan静默丢失直接认作同根因。沿用既有问题/责任边，不新增B ID、不改D台账；旧operation unknown未结算，模块partial、X08 blocked、五P1/一P2 open及目标active保持。

收尾检查：18份B Markdown、256个本地链接无缺失、36个fence标记成对；新脚本与Markdown尾空白检查、node --check、git diff --check均通过，JSON报告可解析且记录12输入未变；reader27165/27329均不存在。当前HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，既有staged源代码/测试与未暂存lockfile保留。本轮仅写B的核对脚本、JSON产物与四份台账，没有生产/测试/协议/相邻台账修改、commit、push、部署或memory更新。

## 实际默认 CLI 的 Module 与 ACP 入口边界（2026-10-18）

上一轮D原始数据独立核对是progress。本轮检查ACP覆盖是否一直测错入口：`docs/architecture/acp-integration-contract.zh.md`状态为目标契约/未实现/未验收，指定stdio ACP adapter经现有Gateway接入，不是直接Loop/sidecar。package.json当前bins只有pilotdeck与pilotdeck-agent-loop-sidecar；本轮rg --files候选定位未出现ACP生产入口，这个定位结果只作线索，不独立证明全代码没有adapter。C现有三个互通/method/permission探针直接构造PassThrough和AgentLoopSidecarServer；method-matrix还为cancel/update附id，故不能据其错误响应检验ACP notification或agent→client方向。

新增[实际CLI探针](verify-stdio-protocol-boundary.mjs)，父PID29451、实际默认源码CLI child29461，Darwin Node22.23.3，exit0。没有注入factory，清除当前子进程factory/TCP选择环境，实际走`pilotdeck-agent-loop-sidecar.ts`默认factory/stdin-stdout；监听child error/exit在spawn后立即挂接。CLI stderr只有SQLite experimental warning，stdout每行均为可解析协议消息。完整sent/received/exit保存在[JSON产物](artifacts/stdio-protocol-boundary.json)。

```sh
env -u NODE_OPTIONS node \
  docs/architecture/runtime-review-20261016/B/verify-stdio-protocol-boundary.mjs
```

| 顺序 | 输入 | 实际返回/含义 |
| --- | --- | --- |
| 1 | Module request hello / messageId b-protocol-hello | kind=response、ok=true、inReplyTo匹配、protocolVersion2.0、moduleInstanceId/connectionGeneration；证明CLI已能接收本协议 |
| 2 | ACP JSON-RPC initialize，id1/protocolVersion1 | kind=error、INVALID_KIND、retryability unsafe，无jsonrpc/id |
| 3 | ACP session/new，id2/cwd/mcpServers[] | 同上，未返回sessionId |
| 4 | ACP session/prompt，id3/未绑定session/text | 同上，未发生ACP prompt工作流 |
| 5 | ACP session/cancel notification，正确省略id | 同一Module error；不能称ACP取消已受理或违反ACP notification合同，因为当前端点未声明ACP身份 |

stdin EOF后child自然exit0、五输入恰五返回，executeRequestsSent=0。没有有效ACP初始化，因此new/prompt只是同一错误入口的负向形态，不是合法会话序列；没有Gateway/session创建、permission/update往返、provider请求或工具执行的正向证据。EOF退出不含active execution，不能作业务drain验收。

代码增读`src/cli/pilotdeck-agent-loop-sidecar.ts:1-46`默认factory及transport选择、`agentLoopSidecarServer.ts:107-158,195-207`：JSON行先经validateModuleMessage，失败直接发Module error，成功request hello才握手；execute分支才创建active execution。协议入口行为与实际wire一致。ACP合同要求JSON-RPC request/notification各自语义、生产Gateway装配adapter、标准client和错误路径；当前Module Protocol rejection不能满足这些要求，也不新增重复协议问题。

新增[protocol-gates.md](protocol-gates.md)，从当前合同和已执行证据分列Module stdio/TCP、Gateway、SDK、Chat Completions/Responses兼容wire、ACP七面，再逐项登记四场景、X02/X03/X04/X08/X09、UNI-01–08的完成证据与实际反例/依赖。已有六项B缺陷、A持久/compaction/Steer及C/D generation/unknown/资源边仍阻止完整验收；不能用统计链接、绿色探针或新turn成功替代这些条件。本轮未实现adapter或改变公共协议，所有模块partial、X08 blocked、五P1/一P2 open，目标active；没有据此设置blocked。

收尾：19份B Markdown、270个本地链接无缺失、40个fence标记成对；新脚本node --check、尾空白检查与git diff --check通过。JSON产物可解析且五输入/五返回/child exit0；父29451/child29461均不存在。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，既有源代码/测试/lockfile改动保留；仅写B脚本、产物、协议矩阵和四份台账，无生产/测试/协议/相邻台账修改、commit、push、部署或memory更新。

## 权限等待期间实际 local.dispose 与迟到裁决（2026-10-18）

新增[独立探针](verify-permission-dispose.mjs)，使用实际createLocalGateway、Gateway HTTP/WebSocket server、RemoteGateway、默认source stdio CLI与jinan40真实Qwen3.5-27B Chat Completions。custom audit_tool返回有效ToolOutput并显式ask；工具未执行。无agentLoopFactory注入，transport observer仅记录被动事实；原WebSocket一直保留到查询、冷reader结束后才关闭。测试临时project/config/storage在临时目录，最后删除；本轮只保存B产物。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-permission-dispose.mjs
```

首轮父32160 exit1，权限出现后调用local.dispose，在默认post-turn维护产生未处理拒绝时进程退出：`Project runtime registry is disposed.`。堆栈是createLocalGateway:806 resolveRuntime→ProjectMemoryMaintenanceController:51 schedule→GatewayRuntimeRefreshBundle:131 afterTurnCompleted→createLocalGateway:1483→InProcessGateway:1788。完整[失败记录](artifacts/permission-dispose-first-failure.txt)及原[归档目录](artifacts/permission-dispose-first-failure/archive.json)保留；复制了原33-entry transcript、run registry与invocation JSONL后才删除临时根。原日志已有同call两错误结果seq28/29、两receipt，单aborted turn；没有dispose回调/PID采样，不能追认首轮完成资源释放。原父/匹配stdio/测试SSH在后续ps检查均不存在；未向旁路进程发送信号。

第二轮父32611、stdio32641、SSH32627、冷reader32657；探针新增`unhandledRejection`监听器以继续取证，记录一次与首轮相同默认维护拒绝。该干预改变未处理拒绝的进程退出策略，exit0仅表示取证/清理完成，不是未经干预的正常进程存活、错误隔离或全资源drain通过。[完整产物](artifacts/permission-dispose.json)保存实际HTTP body/SSE、invocation receipt、client/registry事件、35条原JSONL、冷reader结果、transport观察及资源状态。

| 检查面 | 第二轮实际结果 |
| --- | --- |
| 权限等待 | request b75f8612-34f6-47e0-84dd-65b5280700ca，call chatcmpl-tool-8814058960084cd5；pending1、工具0、project active/lease1、stdio存活 |
| 原local.dispose返回回调 | 发起后530ms；首次await前同步采样project disposed、lease0、stdio32641不存在，submitFinished=false |
| 保持原WS后的控制查询 | pending0；迟到allow delivered=false；最终工具执行0 |
| 客户端与持久run events | 9事件一致，permission_denied后唯一turn_completed/aborted_streaming；run state aborted |
| 默认post-turn | 一个unhandledRejection，registry disposed；监听器保留进程，不作正常存活证明 |
| 原模型wire/receipt | 一次/v1/chat/completions HTTP200，完整SSE；invocation responseComplete=true/outcome=success，responseBody逐字匹配proxy |
| usage | wire 3477/28/3505；live/durable aborted usage均{}，operation result也{}；不把空usage称完整记账 |
| 独立冷reader | exit0、35 entries、read/replay diagnostics=[]、SessionRuntime.restore accepted；ContextStore与completed pairing均拒绝同call Unpaired tool result；文件未改 |
| operation | seq32 terminal/outcome cancelled、result aborted；turn_result seq34单一aborted；ledger terminal不代表投影有效 |

permission_completed seq29为deny、reason local_gateway_disposed。相同call的两条tool_result_message分别是seq30/entry `2c92ef1a-a1df-4a69-931a-ac19c17bd65c`、receipt `83c95680-3cc7-4206-aeee-f8666a28a61e`、operation `dd4bc87e-c239-4910-9f92-9e6576e0584f`，错误`Tool execution cancelled.`；seq31/entry `99e71bfb-2bd3-4478-8d07-6068d2411293`、receipt `8cc4e112-6183-4f09-af3e-149a8ece5c5d`、operation `d64fb6af-cf13-4e07-891e-f328341c4019`，错误`Model error interrupted tool execution.`。两receipt不同，tool_result domain fact为0。这里直接核对持久receipt，不声称观察到child收到每一receipt的wire ACK。

增读LocalGatewayLifecycleBundle:34-84的停止/排空顺序，GatewayInteractionCoordinator:99的denySession边，TurnFinalizer:65-75 pending扫描和completeAbortedResponse:25-36安全部分响应边；post-turn归因核对InProcessGateway:1788-1796、GatewayRuntimeRefreshBundle:115-132、ProjectMemoryMaintenanceController:50-52和ProjectRuntimeRegistry:1383。资源回调已返回时WS submit仍未结束，不能由project disposed/lease0/stdio退出替代Gateway交付或持久配对。重复取消结果沿用B-X08-001/B-M16-001；默认维护拒绝引用[E-04](../E/issues.md)，不另建B重复ID或修改E台账。usage差异是本次观察，未作独立根因结论。

覆盖主动卸载场景的真实permission pending、M05/M10/M14/M15/M16与X08、UNI-03/05/06/07共同边；未跑本轮新turn/高层冷resume、Responses/官方SDK/ACP、TCP、Linux/nsjail、MCP/子运行/retiring provider完整资源树或部署。故不把冷domain通过当恢复通过，不把late decision抑制当取消补偿通过；模块partial、X08 blocked、五P1/一P2 open、目标active保持。

收尾：19份B Markdown、281个本地链接均可解析、42个fence标记成对；脚本node --check、Markdown尾空白和git diff --check通过。JSON独立断言确认单HTTP/单invocation body逐字相同、单未处理拒绝、同call两不同receipt、冷Context拒绝及资源清理；父32160/32611、SSH32627、stdio32641、reader32657均不存在，两次临时根均删除。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，既有源代码/测试/lockfile改动保留；本轮只写B探针、失败/原始归档、JSON与五份台账，无生产/测试/公共协议/相邻台账修改、commit、push、部署或memory更新。

## 权限卸载坏历史的独立 Gateway 重开（2026-10-18）

上一轮真实permission-dispose是progress。本轮扩展[原探针](verify-permission-dispose.mjs)的`--cold-reopen`模式，另启动[独立恢复子进程](verify-permission-dispose-recovery.mjs)，使用同一临时project/storage与原模型proxy；SSH/provider仍可用。子进程走实际createLocalGateway、WebSocket、默认stdio，不手工构造或修复JSONL，不覆盖上一轮JSON。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-permission-dispose.mjs --cold-reopen
```

初次父34436/原stdio34458/reader34470/恢复34471 exit0，旧run重试错误地新增sdkSessionConfig.promptSuggestions=false，返回conflict；它仅为changed-material对照，不能计作同请求重放。[初次完整JSON](artifacts/permission-dispose-cold-reopen-initial.json)与[限制/console warning](artifacts/permission-dispose-cold-reopen-initial-note.txt)保留。原submit还出现一次post_agent snapshot ENOENT，指向projection临时文件；未据此归因或新增问题ID。随后脚本明确保留该negative control，并省略SDK配置精确重试原请求，再跑两个新run。两次都没有因观察超时而重启在途作业，初次进程已exit0才发起加强运行。

加强运行父34719、SSH34740、原stdio34747、reader34767、恢复34768均exit0；原模型一次HTTP200，权限pending1→0、工具0/late allow=false，local.dispose返回回调415ms、project disposed/lease0、原stdio退出但submitFinished=false。原34 entries保存同call `chatcmpl-tool-ba36b79365ae08e0` 两error result：seq29/entry9533b886-4953-4def-b0d6-7e6fcef83ef5/receipt87da7443-c370-4061-8209-940a1e3402dc；seq30/entry59daf8b3-f88d-4210-a570-b27dab3b4d73/receipt85887dbc-7ea8-4cc3-b030-58e54c33566c。原operation cancelled31，唯一aborted turn_result33。父仍显式监听并捕获一次默认post-turn unhandledRejection，不能把父exit0算默认进程存活；恢复子进程没有此监听器，stderr仅SQLite实验警告。完整输入/事件/结果见[加强JSON](artifacts/permission-dispose-cold-reopen.json)。

| 独立重开步骤 | 实际结果与写入边界 |
| --- | --- |
| 先查旧run/events/permissions | old state aborted、finish aborted_streaming；9个durable事件、pending0；JSONL原文不变 |
| 相同run但新增SDK配置 | conflict；零transport观察/零新增JSONL；只是request material冲突控制 |
| 精确原请求同run重试 | 逐字段重放原9事件，包括历史permission_request/permission_denied及唯一aborted终态；pending仍0、零transport、零新增JSONL；不是新权限等待或重新执行 |
| 新run cold-new | 实际新stdio握手/accepted，plan_todo/get_metadata后报agent_invalid_state/Unpaired tool result；Gateway completed/model_error；新增seq35..43共9条 |
| 再一新run cold-again | 新module binding，同样provider前拒绝；Gateway completed/model_error；新增seq44..52共9条 |
| 新operation ledger | terminal entry seq40/49均outcome result_unknown/code TRANSPORT_INTERRUPTED；生产ledger.recover均result_unknown，不是业务completed |
| 最终持久/副作用 | 原34 entries与旧run/events逐字段保持；invocation文件原文不变；新provider POST0、工具0、无新增tool_result_message；34→52条 |
| 最终校验 | SessionRuntime.restore accepted、replay diagnostics=[]；ContextStore/completed pairing仍拒绝同原call；旧ledger仍terminal/cancelled |

新Gateway各送5事件：turn_started、input_accepted、agent_status turn_failed、error agent_invalid_state、turn_completed model_error。新增operation分别`b-permission-dispose-cold-new`/`-cold-again`，request93913df1-947f-4afc-b7a4-ad07f3d89cac/c7e39cf0-9537-43f1-a779-536bf3db6410；错误正文为`Sidecar terminal payload does not contain an AgentLoop result. Unpaired tool result: chatcmpl-tool-ba36b79365ae08e0`。被动transport各5项，含result_unknown_fail_closed/source transport_interruption。该code/source是client对非法terminal payload的通用分类，不能据此说发生了真实网络EOF或再次崩溃。独立生产ledger只读核对确认原cancelled与两新unknown、同请求事件重放及原prefix/receipt不变。

归因增读RunRegistry:211-218（不同requestMaterial conflict、相同返回duplicate），InProcessGateway:900-901（旧durable事件重放）及3074-3095（请求序列化保留SDK配置、排除connection metadata）；AgentLoop:439-446在初始化ContextStore验证历史；agentLoopSidecarClient:679-697验证final、704-735捕获并走unknown、1020-1048先持久unknown再reconcile、1348-1356非法payload错误；sessionOperationLedger:41-49区分terminal与result_unknown。read/replay/domain接受与模型Context拒绝属于不同门禁；Gateway的completed只标外层stream终结，不能消除两新unknown。

这把上轮冷reader推进到独立实际Gateway恢复消费者、同请求重放与连续两次新run，增强M05/M10/M16、X08与UNI-03/05/06，沿用B-X08-001/B-M16-001及D恢复/unknown共同边，不新增ID、不修改相邻台账。原卸载坏历史的已知terminal与新operation unknown严格区分；没有新provider执行/新工具副作用，也没有修复、官方SDK/ACP/Responses、TCP/Linux/nsjail或全资源树验收。既定partial/blocked/open与目标active保持。

收尾：只读生产ledger reader35887 exit0，核对旧cancelled/两新unknown及TRANSPORT_INTERRUPTED；后续脚本增加unknown字段输出/断言，未再次发模型请求。两脚本node --check、JSON断言、19份B Markdown/289个本地链接/44个成对fence、尾空白与git diff --check通过；原permission-dispose.json仍父32611，未覆盖。初次/加强父、SSH/原stdio、reader/恢复子进程及35887均不存在，父报告两临时根已删除。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；只写B脚本、两次JSON/初次限制记录及五份台账，既有staged生产/测试与未暂存lockfile保留，无相邻台账、生产/测试/公共协议编辑、commit、push、部署或memory更新。

## 实际 Gateway/default stdio 磁盘插件启动五态（2026-10-18）

上一轮恢复消费者补证是progress。本轮把[已有直接factory磁盘加载](reproduce-plugin-loader.md)推进到真实createLocalGateway/HTTP+WebSocket/RemoteGateway/default stdio源码CLI。新增[可执行探针](verify-gateway-plugin-startup.mjs)逐态启动独立宿主；临时`.pilotdeck/plugins/<id>/plugin.json`与真实ESM entry由生产loader发现、宿主describe和child load双侧校验，无factory/ToolPort/model stream注入。每个child的PILOT_HOME仅指向自己的临时根，清除继承NODE_OPTIONS与factory/TCP transport选择。marker记录执行插件的真实PID/阶段，transport observer只被动记录；本地HTTP tripwire对任何provider请求返回503并计数。正常插件在beforeRequest显式stop(success)，故本轮是实际装配/故障路径加确定性停止策略，不是实际模型回答验收，也未声称真实provider通过。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs
```

父36945、五宿主/有marker的stdio及exit/完整事件/JSONL/ledger/marker/raw stderr保存在[五态JSON](artifacts/gateway-plugin-startup.json)，五宿主均exit0，stderr仅SQLite实验警告。该exit0表示探针观察到预期成功或错误并退出，不将四个错误case当业务成功。父检查后另用只读verifier37285加强断言，全部通过；新增断言也写回脚本，未重复启动已结束场景。

| case / 宿主 / marker内stdio | 实际装配、结果与清理 |
| --- | --- |
| healthy / 36955 / 36964 | b-first依次import/create/hook/finish(success)/snapshot/dispose；4个client/durable事件相等，唯一completed；9条JSONL、operation completed/result success |
| missing / 36974 / 无marker | 选择未安装b-first；agent_invalid_state `AgentLoop plugin is not installed: b-first`，5个事件、Gateway completed/model_error；6条JSONL，无operation started、无plugin import/create、无handshake观察 |
| invalid-api / 36979 / 无marker | plugin.json声明agentLoop.apiVersion1；agent_invalid_state `Plugin agentLoop requires apiVersion: 2 and an ESM entry.`；同上6条/无operation/import/handshake，不代表兼容旧API |
| partial-create / 36986 / 37001 | 两entry先import，first create成功、second create抛B_SECOND_CREATE_FAILED；无业务hook；first finish(error)/snapshot/dispose各1，second未返回instance不能调用其dispose；9条、operation failed/result error、agent_model_error |
| cycle / 37007 / 37014 | 两entry均import/create后才检测beforeRequest相互after循环；无hook，finish second→first、snapshot first→second、dispose second→first；9条、operation failed/result error、agent_model_error `Cyclic AgentLoop plugin ordering at beforeRequest` |

五态client事件与原runEvents逐字段相等，唯一turn_completed；run均为completed，但只有healthy finishReason completed，其余model_error。全部SessionRuntime.restore/ContextStore/completed pairing accepted、read/replay diagnostics=[]，读取前后JSONL原文不变；各project在原local.dispose后state disposed/lease0。provider tripwire计数全部0，transport中没有model prepare/stream_next或capability execute_batch；健康/两个已创建失败态均有实际handshake/stream accepted，loop前plan_todo/get_metadata和失败后的capture_turn仍属真实host module calls，不能称零模块调用。未安装/API错误的transport数组为空，但agentLoopSidecarClient先connect再describe，因此不据此声称未spawn进程；本轮没有记录这两态的子PID/exit，只确认宿主自然exit与无插件marker。

合同核对：`module-entity-contract.zh.md:159-174,640-649`要求可替换模块等价装配记录包含required/optional/safety能力、依赖/owner/lifecycle，实例创建前检查循环并失败回滚；现行Loop插件配置`protocol.ts:13-16`只有preset/id/options，`loader.ts:9-49`身份描述仅id/version/apiVersion、磁盘entry和export检查，`parsePluginManifest.ts:61-66`的agentLoop字段仅apiVersion/entry。这是不同层次的声明；不能把当前plugin.json或Module Protocol host-method capability manifest当目标装配合同已实现。生产`LoopPluginRuntime.initialize:49-105`先create全部实例再读取instance.order/toposort，`agent/lifecycle/ordering.ts:1-24`才检测cycle；故本轮cycle是创建后拒绝并局部清理，未通过创建前依赖校验。未注入不存在的required/optional字段并把忽略字段称能力降级。

归因同时复核`agentLoopSidecarClient.ts:353-371` connect→describe、`pilotdeck-agent-loop-default-factory.ts:199-205` load→new AgentLoop、`AgentLoop.ts:140-195`初始化catch与finish/snapshot/dispose finally、`LoopPluginRuntime.ts:330-358`逆序bounded清理。partial-create只证明已返回实例的finish/dispose与错误终态，不证明create抛错前插件内部自行获取的外部资源已回滚；cycle只证明两个探针实例逆序dispose，未持有MCP/子进程/网络资源，不作为资源树drain。snapshot marker只证明回调，不证明状态进入持久owner/跨重启迁移或管理生效回执。

本轮补M07/M06/M10启动装配调用边、四场景启动失败与UNI-01/04/05/06/08局部证据，B-M07-001的同runtime重入/迟到create仍open。required/optional/safety声明、创建前依赖校验、宿主与sidecar真实版本漂移、持久状态迁移/生效回执及跨owner资源清理仍未通过；不新增B问题ID或修改公共协议/相邻台账。所有模块partial、X08 blocked、五P1/一P2 open、目标active保持。

收尾：node --check、独立五态断言、19份B Markdown/297个本地链接/46个成对fence、尾空白与git diff --check通过。产物断言确认5态provider请求0、无model prepare/stream_next与capability execute_batch。父36945、五宿主、marker内三stdio及verifier37285均不存在，临时根已删除；未观测缺失/API错误child PID的限制保持。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，本轮只写B探针/JSON/五份台账；既有staged生产/测试和未暂存lockfile保留，无生产/测试/公共协议/相邻台账修改、commit、push、部署或memory更新。

## 插件身份解析后磁盘漂移与实际新绑定（2026-10-18）

上轮实际Gateway启动五态是progress。本轮扩展[同一探针](verify-gateway-plugin-startup.mjs)的`--drift`模式，保留原五态JSON。仍用实际createLocalGateway/WebSocket/default source stdio；宿主describe之后的handshake_completed同步observer中，探针对自己临时插件做一次磁盘变更，再返回原协议流程：version-drift仅把manifest版本1.0.0改2.0.0；entry-delete仅删除loop.mjs。该observer此时是主动故障注入器，不再仅为被动遥测；没有修改协议消息、factory、loader或生产文件。这是人为控制的磁盘时序，不能称自然安装/热更默认工作流。

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/B/verify-gateway-plugin-startup.mjs --drift
```

初次父38514、宿主38524/38807、恢复成功marker PID38806/38820均exit0，数据保留为[初次JSON](artifacts/gateway-plugin-drift-initial.json)。其marker只在全流程结束读取，没有失败时快照与原stdio PID，故不据此单独证明失败前零import或两代进程。加强运行补失败marker快照、两个握手的直接stdio子PID、精确旧请求重放、local.dispose后PID状态；初次已退出后才重跑，两份记录都保留。[加强JSON](artifacts/gateway-plugin-drift.json)父39449、version宿主39461、entry-delete宿主39578 exit0，stderr仅SQLite实验警告，provider tripwire0。

| 观察面 | version-drift | entry-delete |
| --- | --- | --- |
| 失败/恢复stdio PID | 39473 / 39480 | 39894 / 39901 |
| 首故障 | host选1.0.0、child磁盘2.0.0，names/versions mismatch | manifest身份不变，child import时报Cannot find module loop.mjs |
| 首失败marker | []，无插件import/create/hook | 同左 |
| 首stream | 实际handshake、accepted，plan_todo/get_metadata后fail_closed | 同左 |
| 外层Gateway | 5事件、error agent_invalid_state、唯一turn_completed model_error；run completed | 同左 |
| 持久operation | seq6 result_unknown/TRANSPORT_INTERRUPTED，lastAppliedSequence0；request6bf96a93-843b-4a12-a41a-d4a2d43b58c0 | 同左；request5752d395-57c1-4bde-a943-fb4f1852ef47 |
| 恢复文件后不同run | 同Gateway/session新stdio/moduleInstanceId/connectionGeneration，插件import/create/hook/finish(success)/snapshot/dispose各1；operation completed、turn success | 同左 |
| 精确旧请求重试 | 原5事件逐字段重放，零新增transport/marker/JSONL | 同左 |
| 最终持久/资源 | 9→18条、旧prefix/run/events逐字段不变，旧ledger仍unknown；原/新stdio均已退出、project disposed/lease0 | 同左 |

首失败两态的domain/Context/completed pairing均accepted、read/replay diagnostics=[]，恢复后18条也通过同组校验；没有工具call/result和provider请求。无模型/工具执行与配对绿色不使旧unknown变已知failed。恢复文件只在首run的submit及runGet/runEvents/JSONL读取完成后进行，新run使用新binding，不能称原执行已热替换、旧stream续接或旧operation结算。旧请求重放里的error来自原registry，不触发重新load插件。

归因复核`loader.ts:35-49`：先重新resolve磁盘身份并比较expected，之后才import/export验证，因此两态均在create前阻止插件执行；删除entry并非manifest身份不匹配，两个条件分别登记。`agentLoopSidecarClient.ts:353-371`先connect/host describe，`acceptHandshakeResponse:815-868`同步observe，随后execute；这提供本次磁盘注入的次序依据，未捕获原完整execute wire，host期望1.0.0来自生产调用顺序、注入前manifest与child mismatch联合证据。

`agentLoopSidecarServer.ts:259-270`在factory前发送accepted，`:311-320`调用factory，`:393-424`对普通factory异常record failed并发仅`payload.error`的final；`agentLoopSidecarClient.ts:679-697,704-735,1020-1048,1348-1356`要求AgentLoop result/messages，拒绝该payload后持久unknown并保留原错误，宿主再形成普通agent_invalid_state/error turn。故本次TRANSPORT_INTERRUPTED/source transport_interruption是通用失败分类，不证明socket断开/EOF或进程崩溃。server failed分支为源码核对，未另行查询原已退出sidecar的status，不能冒称取得双方实时status；实际宿主ledger与Gateway事件独立可查。

本轮覆盖M07磁盘身份与M10 transport/UNI-04装配、UNI-05因果、UNI-06查询，四场景启动后故障与新scope替换；沿用现有[D X12 unknown/宿主归一化共同边](../D/issues.md)，不新增B重复ID、不修改D状态。启动版本拒绝可观察，但目标manifest的required/optional/safety、完整ready/回滚、状态迁移/生效回执仍缺；B-M07-001公开runtime重入/迟到create条件未变。没有provider真实任务、TCP/ACP/SDK或全资源树/部署验收；所有partial/blocked/open与目标active保持。

收尾：独立verifier41201/42373分别核对ledger/重放和两新binding/记录PID/零tool结果；后者用真实operation_started两binding字段直接比较，未以terminal resolution不存在的binding替代。node --check、JSON断言、19份B Markdown/304个本地链接/48个成对fence、尾空白与git diff --check通过；原五态JSON仍父36945，初次drift与加强drift分别保留。记录到的父/宿主/stdio/verifier PID均不存在，临时根已删除；初次失败stdio未记录的限制不追溯升级。HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，仅写B脚本/两份JSON/五份台账；既有staged生产/测试及未暂存lockfile保留，无生产/测试/协议/相邻台账修改、commit、push、部署或memory更新。
