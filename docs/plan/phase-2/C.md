# 阶段2 C 组

状态：已派范围，待本组核实 goal/逐来源与首次交付。唯一 writer：原 C 会话。

有界目标：P0-19 provider 编码与来源；P0-20/21 模型统计实体源；P0-29 模型交接。

## D74/146 E真实HTTP工件 C窄复签

本轮只读 `tests/composition/E-phase2-tool-provider-trace.spec.ts`、E日志 `/tmp/pilotdeck-phase2-E-tool-provider-second-20261020.log` 及normal `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-tool-provider-trace-23qh5X/acceptance.json` / sink失败 `.../E-tool-provider-trace-UWPXvp/acceptance.json`，仅改本C.md，无模型/SDK/聚合重跑。E实际执行2/2 exit0、4807.067791ms由原日志核实；strict最终31761 exit0为E报告，本轮不重复编译、不冒称C执行。

C源码复签测试真实使用原createLocalGateway/native ModelRuntime默认HTTP adapter、默认stdio，localhost server直接收集chunk→Buffer，生产原JsonlInvocationLogSink被轻包装并await原append promises，无fixture统计替代audit。测试每次deepEqual(Buffer.from(log.requestBody,"utf8"),bodyBuffers[index])并核字节长度；该原始Buffer未持久化到acceptance，因此C只读源码+E通过日志确认运行时Buffer门禁，不声称事后工件又证明一次原始Buffer。C结构化复读两JSON自行断言exit0（96b147）：每案2 body/2 stage/2 audit、原body字符串相等且bytes15561/15818，stage/terminal同requestLogId/requestId/attempt、attempt均1、success/responseComplete true；原history2 settlement各1 attempt，audit.logicalCallId匹配invocationId且audit.requestId匹配attemptId；记录provider.attempt.started关联原requestLogId/requestId/logicalCallId。各tool/read1、turn_result1，原trace providerLogs2。

normal query为incomplete/reconstructable=false、provider_encoding_mapping_unavailable及B原mapping gaps，且无provider_log_reference_missing/provider_attempt_unobserved/provider_body_invalid。故障变体只向JsonlRuntimeTraceSink.emit注入首个provider.attempt.started丢失，原audit成功/业务数量不变，query明确sink_loss、带producer后缀的sequence_gap及provider_attempt_unobserved/provider_attempt_missing；不从另一观测副本或统计补造该丢失。查询重复无新HTTP/tool效果由E源码断言及2/2日志覆盖。首轮1/2的sequence_gap名称断言失配由E保留，未回写历史。

仅签本次实际HTTP bytes→audit→同invocation/attempt settlement及trace gap边界；该专项未断言M13 journal row，本C不代签该额外链，也不外推远端provider/全协议/全attempt或完整可重建。未发现确定C producer缺陷，无生产修复、无新测试。

## 23:00 D74/146 给E真实localhost HTTP同链合同

本轮仅本C.md writer；E独占新 `tests/composition/E-phase2-tool-provider-trace.spec.ts`，C不另开测试、不改E文件、不发远端provider。原可消费入口：`createLocalGateway({env:{...process.env,PILOTDECK_STORAGE_ROOT:storageRoot,PILOTDECK_RUNTIME_TRACE_MODE:"snapshot"}, invocationLogSink?, __testModelFactory:snapshot=>createModelRuntime(snapshot.config.model), sessionTitleProviderFactory:()=>({providerId:"fixture-null",generate:async()=>null}),...})`。原 `createModelRuntime` 默认fetch会真实连localhost；provider OpenAI url指实际server地址，保持原adapter/parser，勿用ModelRuntime.stream stub或fixture stats替代audit。config禁用tokenSaver/autoOrchestrate/zeroUsageRetry，provider retry.requestMaxRetries/streamMaxRetries=0、Router transientRetry关闭；title显式null、promptSuggestions及其他辅助模型关闭，以HTTP server恰好两次POST为硬门禁。

第一响应建议content-type text/event-stream、标准OpenAI frames：`data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"fixed-tool-call","type":"function","function":{"name":"read_file","arguments":"{\\"file_path\\":\\"input.txt\\"}"}}]}}]}`，随后`data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":7,"completion_tokens":2,"total_tokens":9,"cost":0.25}}`及`data: [DONE]`，每frame双换行。第二响应普通content delta+finish_reason stop+usage cost0.5+[DONE]。该示例需由E按原parser实跑确认，不是新增C实测。server收集每次request原Buffer（异步chunks合并，别先parse再stringify当wire）；请求1含自然tool schema，响应1引发一次原tool效果；请求2含原assistant tool_calls及role=tool/tool_call_id匹配fixed-tool-call的结果，内容对应真实输入。两次请求logicalCallId不同、同session/turn/run，实际执行效果一次，query不重发/不重工具。

C原合同/定位：`streamModel.ts:995 beginInvocation`对HTTP将原body+extraBody合并、sanitize后只JSON.stringify一次；`sendProviderRequest:798/825-836`直接fetch body=同invocation.requestBody，markTransportSend紧邻networkFetch且其内部retry=0。headers不在body精确合同内。`InvocationLogRecord`（`invocationStorage.ts:62`）保留requestLogId/requestId/attempt/provider/protocol/model/stream/requestBody/requestBytes/outcome/responseComplete及原context。stage同步先写.pending、responseComplete=false；stage失败阻止发送。terminal沿同ID/body追加，append异步且错误只报audit丢失，因此E若需确定落盘可用可选invocationLogSink轻包装原`new JsonlInvocationLogSink({root:storageRoot})`，stage原样转发，append收集**原返回Promise**再await全部；不人工造audit或把observation sink失败与audit stage失败混淆。无公共flush方法。原`invocationLogPath(config,workspaceId,sessionId)`（:263）可定位原JSONL，不手拼safePart。workspaceId取原scope/record，不能用execution workspace或session字符串反猜。

最小逐attempt断言：服务端原body Buffer与该原terminal.requestBody UTF8逐字节相同，requestBytes===Buffer.byteLength(requestBody)，每次stage/terminal各1且requestLogId/requestId/attempt相同，terminal outcome=success/responseComplete=true/httpStatus=200。**audit.requestId===settlement.accounting.attempts[n].attemptId===M13.row.attemptId**（streamModel transportAccountingScope:941-949），audit.logicalCallId===settlement.invocationId===M13.invocationId；不要把requestLogId或数字attempt当attemptId。每个无retry调用attempt=1是合法，两次requestId/requestLogId各唯一。`provider.attempt.started` data.requestLogId和correlation.requestId/attempt/logicalCallId与原audit匹配，`request.transformed` transformation=provider-encoding、outputBoundary=http-request-body，request.output等于JSON.parse(服务端原body)，同requestLogId与correlation。注意provider.attempt.started产生在stage之后、实际fetch之前，不能独自证明send；真实server count/bytes与原settlement才补充本案网络效果。

原trace查询 `queryRuntimeTrace({root:storageRoot},{workspaceId,sessionId,turnId,...})`（TraceStore.ts:226），scope取host实际createStoredRuntimeObservation绑定，providerLogs应联查到两个原audit；C旧最小断言参考 `tests/agent/runtime/E-phase2-trace-provenance.spec.ts:74-110`。即使query关联全齐，C provider-encoding仍mapping=unavailable、reason=canonical_to_provider_output_mapping_unavailable，query必须reconstructable=false/incomplete且provider_encoding_mapping_unavailable，B context/canonical缺映射理由照旧保留，不凭两次body相等改报完整。无缺失变体时不应有provider_log_reference_missing/provider_attempt_unobserved/provider_body_invalid；sink失败变体若刻意丢observations则须按真实loss/gap表达，不保证这些理由仍缺省。

观察sink失败变体只破坏RuntimeObservation trace/entity sink，原audit正常、实际HTTP2/tool1/result/settlement仍同值；不把invocation sink.stage失败写成“观测失败隔离仍发送”，因为同步audit stage为发送前业务gate。failure复用原Observation隔离，不能重发或从M13补audit。现未发现确定C producer缺陷，无生产修改；等待E工件后只读复签，不重复旧green。

## 当前方法目录 model/budget 只读复签

本轮唯一writer仍本C.md，`current-method-map.md`与E dispatcher/schema/manifest仅只读，不重跑模型/SDK/聚合。逐核Host model8：prepare由原model port/Router选模、provider generation与usageMode绑定，E dispatcher同preparation二次prepare拒绝；materialize保持prepared provider/model而非重新decide；stream兼容聚合原stream_next；pull复用原iterator/并发pull promise，done/失败保留；close复用原drain promise，不能把closed:true提升为Transcript receipt；settle沿原withInvocationAccounting的已关闭snapshot及E同preparation缓存，不新增结算账/发送；query只读原五字段settlement owner，未advertise/缺可选方法直调unknown不从telemetry补；metadata为可选原metadata能力、非生成请求。C adapter/stat/accounting写权不被Etransport接管；实际Transcript提交/幂等原owner仍A，缺账不能以M13统计补齐。

重试界限复签：module response/replay只沿同一pending身份与原prepare/stream状态，不构成进程重启幂等；RPC错误不授权新建preparation/调用重发。provider transport重试/Router fallback仍由C原策略及actual per-send accounting记录不同attempt，不因方法表而新增retry。既有 `C-phase1-prepared-usage.spec.ts`、`C-phase1-cold-settlement.spec.ts`、`C-phase1-transport-accounting.spec.ts`及本轮冻结SDK工件提供原局部行为证据，本轮未复跑。

budget3复签须精确读表：C拥有host预算adapter/helper与Router estimateUsageCost成本估计；实际estimateRequestInput/evaluateRequestBudget由 `hostModelServices.ts:30-37` 委托原tokenAccounting或caller提供的budget，不能把委托实现整体写权转成C。`estimate_request_input` consumer先snapshot canonical、返回非负有限tokens，native `TokenAccountingRuntime.estimateRequestInput`是本地估计；`estimate_usage_cost` 原定价返回非负有限或null→undefined未知，不记成0、不生成settlement。`evaluate_request_budget` snapshot canonical且本地signal不入wire，host校验maxContext/reservedOutput，再委托原能力；**可沿useProviderCount调用provider count API**（`TokenAccountingRuntime.ts:84-88,124-128,246,273`），不是生成模型stream/complete或模型attempt记账，但不能描述为所有budget方法零网络。目录该行未声称零网络，可接受；“预算estimate不发送”仅适用于两estimate及不发生成请求，不扩大到evaluate的provider count I/O。按方法表冻结route指已有request provider/model不变，不等于预算模块另有ModelInvoker preparation绑定。

结论：model8与budget3按上述委托/生成请求边界复签；E的schema补query_invocation_accounting只是同步已有分支/manifest，不是新能力。没有发现需新增C代码或测试的差异。AST29项/结构验证为E证据，不冒称本组执行或每方法全payload认证；旧peer/远端provider/跨平台余量保持。

## SDK 默认链统计归属修复 writer 登记

消费协调已锁 `AgentRuntimeConfig.projectRoot?: string`：E注入可信runtime.projectRoot，A在原createRouterModelInvokerPort options.projectPath消费 `config.projectRoot ?? config.cwd`；C adapter现有签名 `projectPath?: string` 已将此值原样传RouterExecuteContext.projectPath，无需从runtimeCorrelation或session字符串反猜。工具cwd保留执行workspace；ModelStatsEntitySource精确project过滤不改，旧错误行不重归属。hostModelServices未使用cwd，改该实参本身不能修复。

主Loop角色根因已精确定位：enabled Router经decideScenario→detectSubagent，把缺Agent/Task tool当subagent路由提示；SDK仅允许read_file/write_file也触发，不能把该提示当实际执行者身份。原adapter已由options.isMainAgent映射ctx.caller=agent/subagent。唯一生产writer `src/router/RouterRuntime.ts` 的observeAccountingRecord：统计role优先该明确caller，其余调用保持原decision回退；不改路由判定、预算、工具集或强制全部main。新增唯一测试writer `tests/router/C-phase2-model-attribution.spec.ts`，文档仅本C.md。验证受限主工具/真实子代理、缺caller回退与原journal单次记录及严格来源；E原SDK三输入作为后续装配验证，fixture-only，无provider额度。

首轮专项2/2 exit0（ea29bd），实际enabled Router确认prepared.opaque.isSubagent仍true而host caller主/子分别写main/subagent；原journal单次、原attempt identity与严格project source已验。首轮strict exit2（9c8d41）：本C测试使用不完整tokenSaver配置，已去掉该可选配置以沿原disabled默认；另有A已消费projectRoot而B类型尚未落盘的TS2339在途依赖，保留该失败不称strict通过。准确交接不需新增C签名：`createRouterModelInvokerPort(router,{isMainAgent:!config.isSubagent,projectPath:config.projectRoot??config.cwd})`沿原options传入即可；A/E/B的配置落盘后再验原SDK入口。未改detector或原路由决策，role只表达真实caller，缺caller仍原decision回退。

### SDK 默认链最终动态结果与类型交接

修正测试可选配置后C专项 **2/2 PASS、exit0**（c0e1fe），没有重跑其它旧green。消费A/E当前已落盘projectRoot接线，原E未改测试入口 `tests/sdk/E-phase2-tool-query-chain.spec.ts` 三输入 **3/3 PASS、0fail/cancel/skip/todo、exit0**（a0df85，25388已收退出）：public SDK→localhost WS→默认stdio Loop→原permission/tool→原Node world；未改fixture绕过、未发远端provider。工件 `/tmp/pilotdeck-phase2-C-sdk-attribution-20261020/{read-only,write-allow,write-deny}.json`。独立结构化断言原journal（1ce3d0 exit0）：每案原3行title+主Loop2行的projectPath均精确等于session.projectKey可信host project，role均main，durable modelPage各3、execution各2；create/dispose各1，read-only读取1/写0/permission0，allow读取0/写1/permission1，deny读取0/写0/permission1。E原测试还核实际execution workspace输入/输出、拒绝无文件与live/history产物一致，工具cwd未被改作host project。

最终联合strict命令为 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck tests/router/C-phase2-model-attribution.spec.ts tests/sdk/E-phase2-tool-query-chain.spec.ts`，**exit2**（826736，4890已收退出），仅剩 `AgentSessionRuntimeBundle.ts:224 TS2339` / `SessionAgentConfigBundle.ts:141 TS2353`，两者均为B-owned `AgentRuntimeConfig` 尚未新增已锁可选readonly projectRoot。C不跨写类型，需B落盘后由协调收一次strict；动态通过不等于编译已绿。C新测试自身配置错误已消除。scoped tracked diff-check exit0（d25f03）；无新增catch，无commit/push/deploy/shared dist/lib/真实provider。旧错误journal保持原事实，不改source过滤；本次窄修复已动态验证，阶段2总体和最终类型收取仍开放。

E询问新增门禁是否已涵盖后，准确核时：上一批工件20:47:22/23/25生成，E专项mtime20:47:39，上一批没有当前新增PreModelRequest cwd/liveModelPage/journal末尾门禁，不能冒称已覆盖。只因此新增断言补跑当前E-owned原文件一次，未编辑它；命令仍Node22 `node --import tsx --test --test-reporter=spec tests/sdk/E-phase2-tool-query-chain.spec.ts`，`PILOTDECK_E_SDK_CHAIN_ARTIFACT_DIR=/tmp/pilotdeck-phase2-C-sdk-final-gates-20261020`，stdout/stderr完整日志 `/tmp/pilotdeck-phase2-C-sdk-final-gates-20261020.log`。最终 **3/3 PASS、0fail/cancel/skip/todo、exit0**（59441d，19520已收退出），5650.439167ms；包含只读PreModelRequest input.cwd===workspace断言、原工具session/run关联、live模型3条且incomplete、journal所有host/main及(invocationId,attemptId)唯一。结构化复读三工件再次assert exit0（d85225）：每案journal/live/durable各3、identity唯一3，effects保持读1/写1/拒写0、各create/dispose1。

本批明确是**C执行E专项**，E后续可直接实读上述log及三JSON，无需重复相同输入。C源码本轮仅RouterRuntime observeAccountingRecord role三元式及新C专项，A/E已落projectRoot实际options/injection可用，C adapter/helper无需新字段或改动；source严格过滤保持。末次实读B AgentRuntimeConfig/两个request文件仍无projectRoot（6130ae），所以这不是“最终全源码/strict已齐”的信号；B类型/context后续变更另由原owner报告，并按实际变化只收受影响strict/必要验证，不将本批反推覆盖未来源码。

### B类型交付后strict与96/190冷聚合只读复签

后续已实读B `AgentRuntimeConfig.ts:28` 可选readonly projectRoot及B.md明确无Loop/wire projectPath消费者。此前受阻的同一C/E两个入口联合strict仅在该信号后重收一次，**exit0**（c43e1b，16199已收退出），无新动态SDK运行；取代826736两处在途类型错误的当前未完状态，失败历史保留。

A此次有界核coverage96/conformance190，本C先核旧SDK冻结工件：只有unknown usage三行/session聚合，未保留settlement和cold native storage，不能冒称非零金额及全链对账。C已有 `tests/router/C-phase1-native-collector-host.spec.ts:17`（snapshot/delta、成功/取消的单attempt7/2/9与0.5、原host SDK projection及fresh collector一致）及 `tests/agent/modules/C-phase1-public-model.spec.ts:55`（同次0.25原settlement JSONL冷query和stats cold rebuild），两者单独不证明A turn result。

A随后交准确既有联合入口，C已完整只读核 `tests/cli/E-phase1-native-usage-projection.spec.ts:16` 与阶段1 A.md:1129–1131/E.md:1276–1280原证据：默认stdio+native ModelRuntime SSE受控fetch，五次发送上限，无title/辅助/resend；每次主turn settlement1/attempt1，M13 invocationId/attemptId/turnId同源、cost/source同值，turn nativeCost和summary/Web分别比较；cost0.25/0.5/known0累计provider nativeCost0.75，第四次有token无cost保留fallback_estimate且不伪造turn nativeCost，第五独立session整个usage缺失保持unknown。关闭后新native storage恢复projection/summary/Web、billing各settlement按五字段cold query相等，fresh TokenStatsCollector snapshot与live相等、billing4次/unknown1次、sends仍5。原最终动态1/1与strict0由A/E阶段1证据证明，本轮仅复签源码和原记录，未重跑、不新增测试或把历史pass冒称本轮动态。

结论：在这个明确本地受控输入（五次、每invocation单attempt）内，96/190冷聚合已有证据，本C未发现需补的一项本地计数/冷热缺口；不扩为全部retry/multi-attempt/provider账，更不覆盖官方远端provider账、独立宿主进程网络重启等外部缺证。保持A冷源不重emit，不建第二聚合账。此次只改本C.md，无生产新增/SDK重跑/真实provider/提交部署。

## UNI08 原统计 producer writer 登记

消费阶段2README已批准的准确形状。本轮生产 writer：原 `src/router/usage/RouterUsageObserver.ts`、`src/router/RouterRuntime.ts`；新增专项 `tests/router/C-phase2-model-entity-producer.spec.ts`；文档仅本C.md。新增 host-local options/deps 均为可选 `entityObservationSink?: RuntimeObservationSink`、`entityObservationScope?: Readonly<Pick<RuntimeCorrelation,"projectId"|"workspaceId"|"actorId">>`。E独占bundle/registry透传，本组不写。原caller observer优先，原stats.observe先执行且原错不改；成功后以原RuntimeObservation envelope投影统计事实，缺identity只报gap。沿retain/release及原sink.flush等待释放，不增加事实缓存或历史去重库。

### 20:30 Google取消旧断言核对与writer登记

本轮唯一测试writer为C原 `tests/model/streaming/C-phase1-stream-lifecycle.spec.ts` 的 `cancellation after request_started` 用例，文档仅本C.md；不改生产顺序。原失败13pass/1fail（643704）保留。权威 ME:355 准备失败不能伪造已发送、356 新attempt不覆盖旧记录且取消等iterator关闭；ME:338/339与Runtime合同:25/38要求固定canonical/provider输入，未规定发送前不得保存准备快照。P0-15:155“取消不新增attempt”与P0-16:165“每次发送独立attempt且一个终态”指实际发送/记账不能因取消新增，不能据stage就推断send。原 invocationStageBarrier.spec.ts:600/633明确stage先于SDK，原storage.stage写.pending且responseComplete=false，并非发送收据。实际send由markTransportSend紧邻SDK调用标记，transportAccounting仅从state.sent生成。

原用例意图为request_started之后取消零provider发送；Google此时已完成beginInvocation/stage，随后signal检查拒绝，finally关闭本地scope并追加同ID aborted终态。这是取消前已有准备事实，不是取消后新attempt或已发送证明。旧staged=0/appended=0断言混淆边界。迁移Google断言为一条准备快照及同ID/attempt原aborted、responseComplete=false终态，增加onTransportAccounting空数组、原取消错误对象与重复pull不新增send/audit；旧OpenAI分支原零stage/terminal断言保留。HEAD相同顺序只用于定位，绝不把历史FAIL当PASS。

定向动态纠正上段OpenAI初读判断：第一次只跑两案结果Google PASS、OpenAI FAIL（44a4f6），失败同样为staged期待0实际1。当前streamNative两HTTP/SDK流路径均beginInvocation在yield request_started前执行；OpenAI signal检查位于HTTP发送try之外，因此此案已有1条stage、0条append，Google则在finally追加1条同ID aborted终态。最终只迁移同一owned测试：两者都断言stage=1/responseComplete=false，Google terminal=1/aborted/同ID同body，OpenAI terminal=0；两者send=0、transport accounting唯一回调=[]、原取消Error对象、后续pull done且不新增stage/append/send。没有把pending准备快照当已发送/已结算，也未扩展生产terminal策略。P0-16每次**发送**独立终态要求在本案无发送；未发送准备快照的OpenAI持久.pending清理策略不由此测试宣称已验证或与Google相同。

最终命令 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec --test-name-pattern='cancellation after request_started' tests/model/streaming/C-phase1-stream-lifecycle.spec.ts` **2/2 PASS、0fail/cancel/skip/todo，exit0**（e938b9，50945已收退出）。同owned入口 strict ES2022/NodeNext noEmit **exit0**（701b40，13235已收退出），scoped diff-check exit0（414230）。仅复验这两案，没有重跑旧13项、全套或远端provider。旧643704的13pass/1fail及本轮中间44a4f6仍保留为历史失败，不能回写成14/14；本次只关闭Google取消案的stage/send断言混淆，producer8项和E同sink2项未参与冲销。

### UNI08 C 最终可接签名与证据

已落盘 `NativeRouterUsageObserverOptions` 精确可选字段为 `entityObservationSink?: RuntimeObservationSink`、`entityObservationScope?: Readonly<Pick<RuntimeCorrelation, "projectId" | "workspaceId" | "actorId">>`；原 `createNativeRouterUsageObserver(options: NativeRouterUsageObserverOptions = {}): RouterUsageObserver` 不变。`RouterRuntimeDeps` 以同名同类型可选字段透传，原 `deps.usageObserver ?? native(...)` 优先级保持。E可在原project bundle将同一个共享entityStore和可信root scope传入默认RouterRuntime deps；若已提供自有observer，仍由原observer owner负责，不替换或额外订阅。scope与sink在创建时捕获，后续options变更不漂移。

原 `observeRequest(row: RouterStatsRecord)` 先且仅一次 `stats.observe(row)`；原失败直接原错抛出、不emit成功。成功返回后经原RuntimeObservation发 `model.stats.recorded`，原sessionId/turnId/logicalCallId、entityId=原attemptId，可信project/workspace/actor仅从root scope。data含 source=router.stats、durability=memory、completeness=incomplete、reason=model_stats_not_invocation_history及原accounting行；entityChange action=stats.recorded、phase=confirmed仅确认统计观察事实，不是provider成功、durable journal已写或结算收据。stats disabled也可观察该事实入口，始终不声明durable。缺session/invocation/attempt/project（含空白identity）改为 `model.stats.mapping_gap`、entityType=model.stats.source、result_unknown、reason=model_stats_identity_gap及missing名单，绝不生成虚构model.attempt。原stats projection不增加模型发送/结算，也不缓存去重历史。

每个native observer使用原RuntimeObservation producer与retain/release；lifecycle envelope仅映射为model.stats.producer entityChange后送同一sink，以免共享entityStore把合法producer边界记为invalid_entity_record。dispose仍先执行原stats.flush/dispose/cache.clear；finally即使原stats.flush失败也只释放producer一次，并await原Observation.flush；sink emit/flush故障由原RuntimeObservation隔离，原stats错误保留。release内部自动flush与显式等待flush均沿同一sink，不新建flush队列或owner registry。未配置sink时不创建producer，旧行为保持。

定向新专项7项+原observer兼容1项 **8/8 PASS，0fail/cancel/skip/todo，exit0**（2f33b3，20454已收退出）。覆盖原真实stats journal只写一次且冷读计数1、同共享store查询原记录、可信actor/workspace、unknown及failed原值、缺身份source gap、双project同session/attempt隔离、sink emit/flush故障不改结果/重记账、原stats.observe失败原错且无成功emit、原stats.flush失败仍等待释放flush并单次ended、默认RouterRuntime透传、caller observer不替换且dispose原owner。strict ES2022/NodeNext noEmit **exit0**（1d8d1e，25770已收退出）。tracked scoped diff-check exit0（063fc6），新专项no-index --check无诊断（exit1仅新增diff）。新增代码无catch，失败隔离复用原Observation，不加静默catch。

此项取代下文较早“C尚无写入侧producer”的历史状态：现在C producer实现已交，但E尚需原bundle接共享entityStore并与D生产execution producer做最终同sink/同查询/副作用次数验收。本C专项不证明D两域联合或最终stdio/TCP/CLI/SDK已通过。未跨写bundle/E文件，未调用provider、commit/push/deploy或写shared dist/lib。所有本轮测试编译进程已退出；阶段2/UNI08联合验收仍开放。

## P0-19 Provider/media 定向后续 writer 登记

本轮继续沿原 contract `module-entity-contract.zh.md:337-339`：只改 C 原 `src/model/streaming/streamModel.ts`，新增 `tests/model/streaming/C-phase2-provider-transform.spec.ts`，文档仅本 C.md。四 provider builder、原 `src/model/request/materializeMediaReferences.ts` 及 B assembly 只读核验。复用现有 `request.transformed` observation 开放 data，原 attempt/logicalCallId/requestId/requestLogId 关联；不新增公共 schema、协议字段或另建 store，不写 E TraceStore/B 文件。

已确认独立差距：Google complete 在 audit stage 后第二次 build，audit 混入 extraBody，而 SDK 以 httpOptions.extraBody 处理；stream 的 audit 还把本地 abortSignal JSON 成空对象。计划将原 audit 明确收敛为 SDK 参数快照，complete/stream 从该快照附加原 AbortSignal 后调用 SDK，provider extraBody 由本 attempt 私有快照交原 client factory。SDK 内部 HTTP 转换/headers/远端URL媒体内容仍明确 gap，不称 SDK 入参即 wire。HTTP 仍复用已 sanitize/序列化字符串。所有 provider 在原 attempt 上记录 input/output 内容与显式 output mapping gap，供 E 消费；不凭本地代码转换或相等内容补造逐块来源。

### Provider/media 已交事实与 E 精确字段

`beginInvocation` 沿同一个原 logicalCallId/attempt/requestId/requestLogId，复用现有 `request.transformed`：`data.transformation="provider-encoding"`、`mapping="unavailable"`、`reasons=["canonical_to_provider_output_mapping_unavailable", ...(Google ? ["google_sdk_wire_unavailable"] : [])]`；`request={input:该attempt canonical,output:JSON.parse(原requestBody)}`；`data.requestLogId/logicalCallId/provider/protocol/model`；`outputBoundary="http-request-body"|"google-sdk-parameters"`。correlation 复用原 runtimeCorrelation（含可用contextId/contextRevision）、requestId、requestDomain=provider、attempt、logicalCallId。Google 另有 `sdkExtraBody`（捕获并sanitize后的SDK HttpOptions extraBody）和 `localAbortSignalExcluded=true`。E 可沿 requestLogId + correlation.requestId/attempt + logicalCallId 与 `provider.attempt.started` 及原 audit 比较；不要仅凭body相等补造来源映射。观测可选、原 RuntimeObservation.record 捕获sink失败，不改变业务结果；未加公共schema/InvocationLogRecord字段。

有 URL 媒体或未物化 reference 时同 attempt 另有 `request.transformed`，`transformation="provider-media"`、`mapping="unavailable"`、`reasons` 分别为 `remote_media_content_unavailable`/`media_reference_unmaterialized`，携同 requestLogId 和 correlation。HTTP audit `requestBody/requestBytes` 仍是实际fetch body；Google audit现在准确为SDK GenerateContentParameters JSON快照（不混入HttpOptions extraBody或AbortSignal），complete不再stage后第二次build，complete/stream均从原快照parse后附加原本地AbortSignal，factory收到该attempt私有extraBody快照。Google SDK内部JSON/headers/endpoint/额外body合并及网络发送未捕获，必须不可wire重建；既有旧Google audit也不能据合法JSON当wire证据。

只读逐builder核验：OpenAI `messages`含system前插、纯文本拼接、tool pairing repair/placeholder及ID规范、thinking→reasoning_content、schema/metadata转字符串、图像/PDF→data URL、音频→input_audio、reference→preview。Responses `instructions/input`拆function_call/output及视觉补消息，schema→text.format、metadata字符串化、store=false；base64音频目前变`[Audio content omitted]`、URL音频变文本URL，未改变原业务政策，也不称媒体语义无损。Anthropic `system/messages`、工具及隐藏__output__、cache标记、metadata仅user_id、image/document/audio原媒体source。Google normalize model ID、合并相同role、assistant起始插入user引导、清理tool ID、tool response配name、schema/工具清理、inlineData/fileData。上述输出有真实内容快照，但尚无逐块来源映射，统一显式gap而不是伪complete。

原 `materializeMediaReferences` 只读 UTF-8 base64文件并clone原messages、按原位置替换image/pdf/audio；缺文件/不支持类型回preview+diagnostic。B `modelRequestAssembly.finalizePreparedModelRequest` 调该原函数，之后构建cachePlan；B `request-policy-and-media`/canonical.sourceMapping已明确其上游输出mapping gap。C不跨写B或伪造文件→Context归属。测试证明物化后文件变更不改变已捕获payload，原reference输入不变；缺文件保留preview diagnostic。远程URL只保存引用，不证明远程内容可重建。

新增专项8项与原HTTP同wire3项合跑 **11/11 PASS，0fail/cancel/skip/todo，exit0**（be8d70）；覆盖三HTTP实际发送输出、Google complete/stream 参数+extraBody stage后配置/输入变更仍同原快照、media顺序/缺失/物化后送入audit、proven-unsent retry两独立原attempt快照与ID、observer失败不改变成功。测试内部的file-change/retry第一次断言失败只改fixture（先前替换顶层input.messages不影响complete已复制的messages引用），最终重新运行全部11项通过，保留该探索失败不冒称首跑绿。

Google受影响取消/drain/retry回归筛选实际 **13 PASS / 1 FAIL，exit1**（643704）：失败`google cancellation after request_started admits no provider send`为旧测试期望staged.length=0，实际1；send=0断言通过。HEAD原代码和当前均beginInvocation stage后才yield request_started，源码证明原既有顺序；未改测试、未据此宣称全回归绿。其它13项含取消cleanup/error组合、晚初始化timeout、unknown一次发送、stage内取消零send、preconnect三独立attempt。无真实provider调用。

A报告在途flatMap union/unknown类型错误已在C原函数显式 `.flatMap<CanonicalContentBlock>`修复。原HTTP专项依赖闭包strict exit0（fee650）；新provider专项+fork专项strict exit0（03fd9f）。TurnRunner准确artifact-attribution闭包另作定向strict，下条记最终退出。无新增catch。tracked scoped diff-check exit0；新专项no-index --check无诊断（exit1仅新增diff）。

最终准确 TurnRunner 闭包命令：`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck tests/model/streaming/C-phase2-provider-transform.spec.ts tests/session/A-phase2-artifact-attribution.spec.ts`，**exit0**（5f0fe6，52236已收退出）。最终scoped tracked diff-check exit0（dd5fda）。A无需为同一类型修复循环重跑无变化green。所有测试/编译进程已退出；本轮未发真实provider、未改公共schema、未commit/push/deploy或写shared dist/lib，阶段2整体与UNI08仍开放。

UNI08 精确交接：C尚无写入侧 model `EntityChange` producer接共享entityStore；`ModelStatsEntitySource`只读journal，不重emit。现有C request producer通过 `RuntimeObservation.current()?.record(kind,name,data,correlation)` 发往当前scope的sink，host-local装配签名为 `new RuntimeObservation(correlation, sink?: RuntimeObservationSink)` 后 `.run(...)`；`ModelRuntimeOptions.invocation={context:InvocationLogContext,sink:ModelInvocationLogSink}`是原audit能力而非实体sink。仅E接composition sink不会让现有request记录自动成为model实体事实；仍缺C业务原写入点→EntityChange producer绑定，不据只读源或request observation推断同sink验收。未新建shadow ledger或跨写host。

沿阶段1 C 整文件 writer：model/router/telemetry/invocationStorage/accounting。交实际 attempt 变换事实，至少为 E 提供模型领域真实来源；保留 actual cost unknown/估费区分。empty tools 和 Responses 真冲突先引用权威条款交协调，不等待无关裁决停止明确 gap 修复。

遵循 [总表](README.md)。开始前在此记录 get_goal 真实结果、原来源行、精确文件 writer、依赖与最小验证。无法恢复旧 goal 不伪 complete，不阻止已授权可执行工作。

## 首轮来源、goal与writer登记

2026-10-20实调get_goal：threadId=01a1450c-8473-7373-816d-060e675ec0f8，status=blocked，updatedAt=1792398197，tokensUsed=2308119，timeUsedSeconds=5291，无预算。原objective准确为“完成 C 组阶段1 M12–13/P0-15–18 已分配模型事实与统计实现及适用定向验证，配套 P0-28 provider 准备/P0-30 相关裁决。仅在 /Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck 按 docs/plan/phase-1/C.md 逐文件唯一 writer 推进，保留既有 dirty；公共边界先协调，记录实际依赖与未完。保留 API v2、Host Transcript/ContextStore owner、unknown、实际 drain/单次终态，不建第二权威 store/registry/retry/history。仅所有已分配实现与适用验证完成才 complete，局部PASS/文档/依赖不代表完成；不启动阶段2/联合验收/开放搜bug，不写共享dist、不提交推送部署，完成后停止。” 工具没有恢复/编辑objective能力，未假complete或create替代；其中旧阶段2禁令由用户本次明确授权覆盖，继续已派阶段2工作。启动git status仅pnpm-lock.yaml已有dirty，保留不改。

| 原来源 | C任务/依赖 | 首轮动作 |
| --- | --- | --- |
| phase-0-work-items.md:186–195 P0-19；原C P05/P28与issues.md:304–312 | provider实际编码/attempt快照；B负责Context/canonical/插件来源，E负责query gap。权威module-entity-contract.zh.md:333模型请求重建明确内容/顺序/attempt关联，缺内容不可猜完整 | 先修独立HTTP实际body与原attempt审计不一致，不等待empty tools或Responses政策 |
| phase-0-work-items.md:197–217 P0-20/21 | C提供原模型统计/attempt真实源，scope/producer及实体公共接口由E牵头；不复制ledger/registry | 给E原源位置与最小接线建议后消费其准确合同，不抢公共writer |
| P0-29及阶段2README | 模型侧原source到CLI/SDK/传输同链交接，保留阶段1provider/旧peer/Windows等限制 | 仅新增受影响本地定向验证；不重复已耗尽的真实provider额度 |

精确唯一writer先登记：生产`src/model/streaming/streamModel.ts`（沿阶段1C整文件owner）；新增`tests/model/streaming/C-phase2-request-body.spec.ts`；文档仅本C.md。`src/storage/invocationStorage.ts`仍C但本轮不需改格式；`src/model/protocol/*`公共声明、hostModelInvokerPort/hostModelModule/default-factory和TraceStore归E例外；durableModelInvokerPort/宿主owner归A；Loop/AgentLoopRequestPreparation归B，全部只读。

首次独立子项：原beginInvocation把body+extraBody直接JSON保存，HTTP sendProviderRequest之后才sanitizeProviderBody（去退役temperature），审计可能含实际未发送字段。计划只对HTTP路径先sanitize并序列化一次，原stage/terminal及实际fetch复用同一字符串；Google SDK原路径不在本修复内，不冒称SDK wire精确重建。最小验证为本地fixture fetch下complete/SSE/nonstream stream三个出口逐字比较stage/terminal/requestBytes与实际发送body，保持原identity/一次send；不构建shared dist或测试无关旧green。

跨组准确交接：B的request.canonical必须声明Context→canonical映射或opaque gap，不可用refs数量替代；C本轮只保证HTTP最终body与原requestId/requestLogId审计同值，不声称Context来源完整。E query应继续核对request.canonical与provider.attempt.started的logicalCallId/attempt及原invocation log内容；若缺任一步记录返回gap，C不新增公共字段或替E宣称reconstructable。后续需要新映射schema时先由B/E交准确签名，C再消费。

## 首个独立实现与验证

生产最小修改已落：`beginInvocation`在HTTP路径先合并原extraBody、调用原sanitizeProviderBody、序列化一次；原stage/terminal保留该requestBody；私有sendProviderRequest改接原InvocationAttempt，header按该JSON解析值生成，fetch直接使用原同一requestBody字符串，不再重新读取/合并可变extraBody。因此stage后修改配置不会使同attempt的wire与审计分叉。原attempt身份、retry、signal/timeout及accounting均不改；Google SDK分支保留旧行为，不对SDK内部编码宣称精确wire一致。没有公共API/schema字段或新catch。

新增`tests/model/streaming/C-phase2-request-body.spec.ts`定向**3/3通过、0fail/cancel/skip/todo，exit0**（c81510）：complete、SSE、supportsStreaming=false的stream三个出口，真实生产parser+本地fixture fetch；原extraBody注入顶层/嵌套退役temperature及普通metadata同名应用字段，证明只清退役控制、普通数据保留且原对象不变；stage内修改provider.extraBody后wire仍为原已捕获值。每项原send/stage/terminal各1，requestBody逐字相等、requestBytes同字节数、logicalCallId/requestId/requestLogId同原值，成功原终态及responseComplete保留。

命令为`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test --test-reporter=spec tests/model/streaming/C-phase2-request-body.spec.ts`。同入口strict ES2022/NodeNext noEmit **exit0**（2868f1）；scoped tracked diff-check exit0（700fba），新增测试no-index空白检查无诊断（d20f0a，exit1仅文件有diff）。全部exec已退出；未重跑阶段1green、未发provider、未构建shared dist/lib、未提交推送部署或买资源。

## 后续准确依赖与源边界

| 项 | 可消费的C原来源/准确建议 | 当前未完 |
| --- | --- | --- |
| P0-19 HTTP attempt内容 | 原InvocationLogRecord有requestBody/requestBytes、requestId/requestLogId、logicalCallId、attempt/provider/model/stream；provider.attempt.started携同audit ref；本轮HTTP审计同wire修复已交 | B Context→canonical逐输出来源及E fail-closed query尚非本轮交付。不可将HTTP同body自动提升为完整Context重建 |
| P0-19 Google/media/provider变换 | `buildModelRequest`原四provider编码、媒体物化及Google SDK边界均C；原Google SDK会再编码，不能从SDK入参快照宣称wire逐字 | 待按原合同明确记录provider转换/媒体内容与上下游mapping，缺步骤标gap；不因没有新公共schema而制造mapping或强改emptytools/Responses |
| P0-20/21模型统计实体源 | `TokenStatsCollector.sessionSnapshot(sessionId)`/`modelUsageSnapshot(sessionId?)`/`recent(limit)`是原M13投影；record含session/invocation/attempt/provider/model/status/usage/costSource。`recent`和session.requestLog有保留上限，不能作为完整历史分页源；统计disabled不等无调用 | E需定义实体source读取scope/能力/cursor/持久声明的准确host-local合同并保持project绑定，不从相同session字符串合并不同runtime。C随后在原collector/原settlement source实现adapter，不建第二store。原A Transcript queryInvocationAccounting才是冷结算权威，不由stats冒充 |
| P0-29模型交接 | 本轮同HTTP body3项为本地fixture证据；阶段1Sonnet真实成功/取消两send工件继续保留 | 新真实provider额度为0，不重跑；E原stdio/TCP/SDK最终源码同链及冻结旧peer/Google等缺证由适用矩阵列明，不能复用历史数字冒充当前通过 |

本轮代码范围只有C streamModel.ts与新专项，文档仅本C.md；现场出现A/B其它dirty写入均保留且不读取为本组交付。pnpm-lock.yaml原dirty未改。阶段2仍进行中，P0-19/20/21/29全组未完成；原blocked goal限制如上，未create/update替代或假complete，未推进阶段3–5。

## 模型统计实体源 writer 登记

继续消费 E 已落盘 `EntityTracking.ts` 的 `RuntimeEntitySource` 合同。精确新增生产 writer：`src/router/stats/ModelStatsEntitySource.ts`；修改 C 原 owner `src/router/stats/TokenStatsCollector.ts`，只新增原 journal 只读入口；新增专项 `tests/router/C-phase2-model-stats-entity-source.spec.ts`。不改 E/A 文件、公共协议或 host 注册。

factory 计划签名：`createModelStatsEntitySource({ scope: EntitySourceScope, projectRoot: string, collector?: Pick<TokenStatsCollector, "readEntityJournal"> }): RuntimeEntitySource`。host 授权并解析 project 后传原 `ProjectRuntimeRegistry.resolve(...).router.stats`，不得重新 new collector 当另一权威。按原 row.projectPath 与规范 projectRoot 精确过滤，同 session 不跨项目归属；无路径/旧 identity/operation 映射缺失均报告 gap。直接读原 stats.jsonl，不用 bounded recent/requestLog，不写第二 store；cursor 绑定 scope/filter/limit 与原文件代次和末行锚点，append 不扩张当前分页快照，清理/压缩后明确失效。stats 只证明原统计投影记录，永不冒充 A Transcript 冷结算或完整调用历史。

接线读到原 `AgentRouterRuntime.stats` 声明为 `RouterStatsPort`，追加 C owned `src/router/usage/RouterUsageObserver.ts` 为精确 writer：只在已有可选能力 Pick 中增加 `readEntityJournal`，保留替换 provider 可不实现能力。factory 对应改为 optional-capability port，可直接传原 stats，无需 host cast 或新建 collector。

## 模型统计实体源已交实现与证据

E host resolver 接线反馈后的精确修订 writer 仍为原 `ModelStatsEntitySource.ts`、原专项测试及本 C.md：`projectRecord.correlation` 改为展开已校验的 `...scope`，使 actorId 与 host 授权绑定一致。actorId 只来自 factory 绑定 scope，不读取原 stats row 或 wire actor；read 已有 scope 全字段严格比较，测试追加 foreign actor 拒绝断言。该 actor 字段表示查询授权 scope，不证明原调用执行者。

本修订最终动态专项 **5/5 PASS，0fail/cancel/skip/todo，exit0**（2659f3），包括原 native stats port 直传后所有返回记录 actorId 等于 host scope、foreign actor 直接拒绝。strict ES2022/NodeNext noEmit **exit0**（31764已收退出）。journal generation 不改：每个 collector 实例独立随机代次；clear 更新代次；FD inode/birthtime 识别原子压缩。重启/新 collector 上旧 cursor 明确 `model_stats_cursor_expired`，同 journal 新查询仍保留持久事实；同实例 append 不扩大已开启分页锚点，重复页稳定。这里只验证 C 原源适配器；不推断 E query resolver、两域同 sink、默认脱敏或最终传输/SDK 联合验收通过。

最终 factory：`createModelStatsEntitySource(options: { scope: EntitySourceScope; projectRoot: string; collector?: Partial<Pick<TokenStatsCollector, "readEntityJournal">> }): RuntimeEntitySource`，直接从 `src/router/stats/ModelStatsEntitySource.ts` import。entityTypes=`["model.attempt"]`，entityId 为原 attemptId，related invocation 为原 invocationId（原 Router 写入 ctx.logicalCallId）。记录 action=`stats.recorded`/phase=`confirmed` 只确认统计行存在，原 status/usage/cost/costSource 原样放 data.accounting，不确认实际 provider 成功或冷结算。原记录无 operationId/trace/span，operation 查询返回空并带 mapping gap；envelope trace/span 是明确标记 `projection_identity_only` 的投影身份，不伪造 modelInvocationId 或 actor 执行归属。

E host 接入位置：原 `src/cli/ProjectRuntimeRegistry.ts` 的 `resolve(projectKey)` 返回原 ProjectRuntime；`runtime.router.stats` 是原 RouterRuntime 持有的 `usageObserver.stats`（`src/router/RouterRuntime.ts:236`），native provider 由 `createNativeRouterUsageObserver` 持有原 TokenStatsCollector。授权后将可信 scope、`runtime.projectRoot` 与 `runtime.router.stats` 传上述 factory。RouterStatsPort 已可选暴露原 readEntityJournal；缺能力的替换 observer 返回 `model_stats_source_unavailable`，stats disabled 返回 `model_stats_disabled`，原 journal 缺失/读失败返回 `model_stats_journal_unavailable`，均 unavailable，绝不当空成功历史。C未改 host resolver、E文件或公共 wire/SDK。

原 collector 新入口只读打开当前 journal FD，并从该 FD 读 lines 和文件代次，既不调用会触发 retention 写入的 snapshot/recent，也不复制长期缓存。cursor 绑定可信 scope、过滤条件及 limit；collector 代次+inode 标识和原 row index/invocationId/attemptId/endedAt 锚点限制本次分页，追加不纳入已开启分页。clear 会更新代次，retention 原子替换改变 inode，重启/新 collector 改变代次，均明确 `model_stats_cursor_expired`；重启新查询仍读取原持久行。cursor 无完整统计 row/usage/cost/项目路径。它是 source cursor，E仍负责外层cursor/授权/默认脱敏。每次读取全 journal O(N)，不增加第二历史store或索引；当前仅最小来源适配器，不宣称大日志性能验收。

所有可用页固定 incomplete，含 `model_stats_not_invocation_history`、`model_stats_operation_mapping_unavailable`、`model_stats_trace_mapping_unavailable`；配置 retention 另含 `model_stats_retention_window`；缺 projectPath/旧 identity/坏行分别显式 gap。跨项目同session严格按原绝对projectPath规范值过滤，不把无路径旧行归给当前项目。原 bounded recent/requestLog 完全不参与。未知成本仍未知、配置估费保留来源；A Transcript 冷结算仍是独立权威。

最终定向入口 `tests/router/C-phase2-model-stats-entity-source.spec.ts` **5/5 PASS，0fail/cancel/skip/todo，exit0**（c357a2）：原文件505行超过recent与session.requestLog保留上限仍可读取；同session不同项目隔离；原native observer/RouterStatsPort直传；追加下重复页相同且不扩张末页；冷collector旧cursor失效、新查询事实保留；scope/filter/limit/坏cursor校验；disabled/缺源/替换能力/丢journal；旧identity/缺路径/坏行；原failed状态、unknown与configured_price成本来源；clear与retention压缩失效。fixture-only，无provider或网络。

strict ES2022/NodeNext noEmit **exit0**（最终90359已收退出）；tracked scoped diff-check exit0，两个新增文件 no-index --check 无诊断（exit1仅表示新增diff）。新增source两个catch逐一登记：journal读取失败 warn+unavailable，不影响业务写入；JSON坏行 debug+gap 继续，只读查询；两处均调用原logCatch，不新增静默catch。collector新增try/finally仅关闭原FD，无catch。未刷新阶段1总清单或冒用其旧总数作为阶段2结论。未提交推送部署、未写dist/lib、未买资源、未发provider；保留其它组dirty。P0-21 host授权/外层cursor/脱敏/stdio-TCP-CLI-SDK验收仍归E，阶段2整体未完成。
