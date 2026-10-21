# 阶段3 E组

状态：P0-22本地前置限定验收；P0-23/25第二批及最小等待合同已实现并完成下列定向验证，整体仍部分；旧goal仍blocked，未将局部验收提升为首里程碑通过。

## P0-24启动登记

### 绝对deadline E通道透传（2026-10-21）

协调README:137–141已锁顶层`operationDeadline?:string`，不进入HookExecutionIdentity、不从timeout反造期限。只读路径盘点：`TurnRunner.ts:530`把原options.execution绑定到Loop input；client `executeRequest:796`将原input.execution.identity.operationDeadline放原ModuleExecuteRequest顶层，`sidecarTransportTurn:1547`同值；protocol既有可选string字段；server `handleExecute:304–335`取operation/attempt更早时间并原timer abort，官方`pilotdeck-agent-loop-default-factory.ts:259`原样恢复execution.identity。配置serializeAgentConfig不承载本次执行期限，无需新增配置或SDK/Gateway字段。server既有earliestDeadline过滤非法日期的行为只读列出，不把它当非法值已拒绝的证明；消费拒绝由B本轮补齐。

createForkApi真实来源：宿主`AgentSessionRuntimeBundle.ts:308`用原config/dependencies创建OneShotSubagentPort；本地`ToolContextBuilder.ts:97`（B writer）与E `sidecarToolContext.ts:145`是两个调用点。sidecar原dispatcher绑定本轮input，capability handler先executionContext(call)，再toolRuntimeContext(...,true,execution)；executionContext已从可信绑定input带绝对期限，但Context及createForkApi参数丢失。E唯一生产修改`src/agent/modules/transport/sidecarToolContext.ts`：这两处均按非undefined条件复制同一绑定input期限，缺失省略，非法原字符串保留给consumer校验，不信remote context或工具arguments。hostToolPort.serializeExecutionContext:455已有期限；其serializeToolContext无需再加远端来源，因为宿主dispatcher从绑定input重建。未改HookExecutionIdentity或增加DTO/ledger。

新增`tests/agent/modules/E-phase3-operation-deadline.spec.ts`：缺省、有效、非法原字符串三案均核Context/createForkApi同值、缺省无own字段、伪造remote不扩权及Hook identity无deadline；第四案走官方默认stdio真实子进程、本地模型Port两次/宿主ToolPort一次，捕获Context、execution及createForkApi父期限相同，工具payload伪造2099不改变绑定。这里createForkApi和模型是fixture，未启动真实child，不代签子执行拒绝/排队/active drain或远端provider/Linux/旧peer能力。

修前实际 **1/4、exit1**，session5818，`/tmp/E-phase3-deadline-before.log`：缺省通过，其余三案直接观察期限undefined。最小两处条件透传后 **4/4、0fail/skip/cancel/todo、exit0**，session53928，`/tmp/E-phase3-deadline-final.log`；定向递归strict **exit0**，session42989，`/tmp/E-phase3-deadline-strict.log`。D已报其工具专项5/5、strict0，E不重跑或合并计数；B原OneShot/Manager执行consumer结果待其交付。无shared dist/lib/commit/push/deploy，不关闭24或阶段3，累计tokens/cost/tree reservation继续单列。

D只读复签已返回并记D.md：实读sidecarToolContext:75–100及143–152，两处与D工具同名条件透传一致，hostToolPort已有execution期限且Context不新增远端authority合理；接收E四案源码及原4/4、strict0的限定范围，不重跑/合并计数。非法字符串透传不是拒绝证明、真实stdio的model/fork仍fixture，真实child门禁及排空仍待B/A证据。

A后续接口及原生证据已接并只读核对：`SubAgentSession.ts:215–217`仅有期限时给child自己的runId和原期限，不复制父run/operation/idempotency；原`TranscriptEntry.ts`及`SubagentDescriptor.ts`可选字段按带时区ISO且Date.parse有限校验，保存原字符串，旧缺省省略。实读A新专项源码及A.md:149–153：A报告新专项3/3，修测试包装dispose类型后受影响stdio单项1/1，最终递归strict0（session88499），非再次完整3/3，不合并E计数。其官方真实runner入口核deadline/child身份并实际本地Router fixture两次；native原Inbox→Recorder→JSONL关闭后fresh Host/Inbox恢复更严入队期限，真实冷Manager即使收到更晚值仍过期拒绝、resume0、entries/bytes不变，含旧descriptor无期限。原类型/reader足够承载，无需E新增DTO。此取代上段历史时点“待A”的Session/持久恢复缺证；warm真实Manager收紧及timer/drain仍待B，真实provider/Linux/旧peer/累计树预算仍未认证，P0-24/阶段3保持开放。

B消费源码接缝复签追加：已实读B `ToolContextBuilder.ts`顶层Context/createForkApi同源条件传递、`SubagentContinuationPort.ts`start/followup同名可选字段、`OneShotSubagentPort.ts`父绑定/调用/timeout最早期限及背景launch入口冻结、`SubagentContinuationManager.ts`start/followup入锁与prepare/create/admission重检、cold从descriptor及原入队事实取最早值、activation仅收紧及到期原dispose路径；`SubagentDeadline.ts`严格ISO/有限解析、非负safe timeout边界、定时器按原绝对点重新检查且dispose清监听，`executionDeadline.ts`保留绝对值同时收紧相对预算。与E绑定input来源、原client execute顶层字段及官方factory恢复一致，无需新DTO/白名单字段。此为具体源码接缝复签，不代签B尚在收取的动态/strict、真实active drain或整项验收；B亦已只读复签E两处并接收E原4/4及strict0，无重跑/计数合并。

B最终结果追加（取代上述待收时点）：已实读B.md最终实施与证据，接收新deadline专项 **13/13、exit0**（chunk6e4b4d）、最终递归strict **exit0**（chunk815399）及scoped diff0，全部验证进程已退出。包括cold inspect等待取消零resume、prepare超时零create、queued过期零新admission、真实Manager warm收紧→受控Host记录原形状入队→cold、active及OneShot provider/sidechain gate排空后才释放、background排队不重计时及长timer清理。旧timer unref及parent abort reason失败与修复保留B原记录；E不重跑、不合并计数。此为实际Manager/OneShot配受控provider/Host的本地执行证据，非native warm完整端到端；A原native持久/cold及E真实stdio传递证据按各自范围独立保留。只有成功入队返回的warm期限才有对应持久事实，内存收紧但admission失败不能称冷恢复已保存。旧peer/真实provider/Linux、累计树tokens/cost预留/退款仍未认证；P0-24/阶段3总体结论归协调。

### 显式每请求输出上限最终本地证据（2026-10-21）

用户本轮再次批准`src/composition/catchLogging.ts`和`packages/sdk/src/catch-logging.ts`两个内部helper路径；现场确认两者已存在，沿用，不重建或新增后端。生产修改沿execution-discipline，仅指定worktree。协调README:121–131锁定的`requestMaxOutputTokens`由B独占类型和最终请求min，A原child composition保留，E本轮实际writer为`src/cli/SessionAgentConfigBundle.ts`、`src/agent/modules/transport/agentLoopSidecarClient.ts`及`src/cli/pilotdeck-agent-loop-default-factory.ts`两个原配置白名单。最后一处为实际stdio测试发现的第二遗漏，已通知协调，不新增SDK/Gateway wire DTO。

CLI按原有效env > SDK > resolved agent来源解析，再min组织上限；组织单独存在也产生字段，纯模型capacity不产生字段。保留env原parseInt行为（512suffix为512，无效/负值fallback）及原混合maxOutputTokens路径。选中的显式来源与组织cap分别校验正安全整数，先校验再min，unsafe值不因较小组织cap被掩盖；新字段undefined保持缺省。sidecar client序列化后，官方factory严格读取/验证该字段，不静默降为capacity。

新增`tests/cli/E-phase3-request-output-cap.spec.ts`：来源矩阵、非法值、纯capacity缺省；CLI SDK73→原A child composition（断言config为73）→正式AgentSession/native storage→官方默认stdio子进程→原宿主Router.execute，实际最终request.maxOutputTokens恰73、调用一次。模型Port为本地fixture，无远端provider。最终新专项2项+原`session-agent-config-bundle.spec.ts`3项合跑 **5/5、0fail/skip/cancel/todo、exit0**，session11680，完整日志`/tmp/E-phase3-output-cap-final.log`。递归定向strict含官方factory及两个测试入口 **exit0**，session88799，`/tmp/E-phase3-output-cap-strict.log`；无共享dist/lib。

保留失败：最初2项0/2中stdio夹具误读非canonical的request.maxTokens，不能据此认证生产丢字段。修正为maxOutputTokens并先仅修CLI后 **1/2、exit1**（session34122，`/tmp/E-phase3-output-cap-cli-only.log`），真实发送为undefined；只补client白名单后 **4/5、exit1**（session62494，chunkc6a5bd/bfeff3），child.config73而发送仍undefined，定位官方factory第二白名单。补factory严格读取后同一5项最终通过；未删断言取绿。B同轮报告请求专项及原model-state回归13/13、strict0为B证据，E不重跑或累加。旧peer缺字段未知、冻结旧minor、真实provider/Linux、累计tokens/cost/tree reservation均未认证；不关闭P0-24或阶段3。

### Continuation原生证据追加

输出上限跨端复签追加：A、B均已只读核对CLI显式来源独立于caps、组织单独上限及min前校验、client非undefined同字段序列化、官方factory正safe校验与同字段读取，并实读SDK73→A child73→正式Session/native→官方stdio→Router.execute最终73一次的新专项；接受E原5/5及session88799 strict0范围，A.md、B.md均已登记，无重复动态或跨组计数合并。保留原失败及旧peer/provider/Linux、绝对deadline、累计树预算边界，不关闭P0-24或阶段3。

已实际读取A原`docs/architecture/runtime-review-20261016/A/artifacts/phase3-continuation-reference-20261021/validation.json`：A报告专项1/1、strict0，实际Manager/Host/native child JSONL/官方stdio执行两轮，本地Router fixture。引用指向实际followup admission同session/turn的唯一原turn_result entryId/sequence，经真实父Handle→Inbox→Recorder写入JSONL；fresh reader及新Inbox冷重建相同待处理input/metadata，重复读不增加模型调用、entries或bytes。该证据取代下方历史时点“尚无native JSONL回读”的缺口，E未重复动态；不认证冷恢复后父执行、消费ack、cleanup成功、远端provider/Linux或阶段4。B原snapshotStartRequest缺省注入undefined引发Inbox拒绝的失败及条件spread修复保持原记录。

协调最新已授权24现有支持分支，不进入4。原来源P0-24:235–241、src-e-coverage-117/118:2506–2514、ME:479–494。E承接SDK/Remote能力与父子身份传输；A独占SubagentRuntimeComposition/AgentRuntimeDependencies，B原委派scope/continuation，C原预算usage，D原agent工具/执行资源，均不跨写。

先实读原SubagentProvider.ts、SubagentProviderRegistry.ts:145–283、SubAgentSession.ts:95–215及E SessionSubagentContinuationBundle原parent绑定。现有one-shot经Registry.start，continuation经prepareContinuable→原manager/Host；缺continuation capability或method原实现明确拒绝且不调用one-shot，既有专项复用不重跑。本地sidecar具现有三项capabilities，不代表远程/workflow或通用流/查询/等待能力全部可用。内部parentDependencies、callback、AbortSignal不能序列化为wire。原阶段1E native17/17含两层父子close/shutdown四项释放树证据复用；不认证真实provider/跨进程任意资源drain。

唯一已定位缺口：SDK/Gateway AgentDefinition未声明provider/remote/workflow选项，但两个原验证入口忽略未知字段，SDK serializer还复制该字段，JS请求可能静默退化为本地执行。协调批准后收窄：只在原`packages/sdk/src/client.ts`与`src/gateway/client/InProcessGateway.ts`拒绝非undefined的provider/workflow执行声明，不做所有未知字段allowlist；SDK错误unsupported_capability，Gateway错误UNSUPPORTED_SDK_AGENT_CAPABILITY。冻结反例为provider:"remote"、provider:"workflow"、workflow:{id:"external-workflow"}，两端一致。SDK与Gateway原types仅补现有host agent-tool能力注释。新增`tests/sdk/E-phase3-composition-capability.spec.ts`核明确拒绝且model/world零创建；普通未知extensionMetadata及合法model:"test/test"在正向one-shot保留，不误拒model引用。

A实际交原one-shot与continuation入口。E实读Manager.start原childSessionId锁只拒已存在，Port不透委派operation/request身份，每次uuid；这不等幂等返回原关联，已交A/B/协调处理，不在SDK增加store。followup原返回{childSessionId,itemId,turnId}仅durable admission，不冒称child完成。C树级预算原口径待其owner交付，不从SDK重算usage。D24双并发资源1/1、strict0按原owner工件引用：快项完成后取消慢项，慢dispose gate未放父不结束、快结果保持、借用world/provider不释放；不是E动态或Linux/provider认证。

A24新隔离合同对应真实caller已核：E原`src/cli/ProjectSessionRuntimeBundle.ts` createContext无可选cell且默认definition时会return undefined。新增`tests/cli/E-phase3-child-context-factory.spec.ts`通过真实LocalGateway捕获CLI dependencies→原factory无options调用两次，修前0/1（first undefined）；仅删除原条件早退，使用原SessionContextRuntimeBundle每次生成独立Context，不扩Context Port，不own/dispose父对象。原project服务保持借用；A的composition拒绝/permission规则副本由A独占。

本批最终动态4/4 exit0 session92208，`/tmp/E-phase3-composition-final.log`：SDK与直连真实localhost WS三种未支持声明各零model/world；公开SDK WS→LocalGateway→真实agent/one-shot/native child loop（固定model Port）父子各原session/turn，parent started/completed引用与child独立JSONL一条terminal、事件subagentId关联；父结果仍parent final report，重读原result/child JSONL无新增model（原三次）或条目；CLI无参数factory独立Context。定向递归strict（两个新增测试入口）exit0 session87521，`/tmp/E-phase3-composition-strict.log`；SDK独立typecheck exit0 session81946，`/tmp/E-phase3-composition-sdk-typecheck.log`；scoped diff-check0。全部所需exec session已退出。不将WS客户端远程传输称为远程执行provider。

保留失败：未修能力前新SDK/WS两案0/2 exit1，`/tmp/E-phase3-composition-before.log`，实际进入原本地model；修复首次仍0/2为夹具误用SDK result期望reject（原API返回failed、iterator抛错）及WS错误投影次数假设（原流可能重复error），改为核原code/failed及零执行，不改生产终态/投影。随后能力两案2/2；factory修前0/1日志`/tmp/E-phase3-child-context-before.log`。最终四案通过并保留上述历史，不冒称24整体通过。远端/workflow无新实现；启动去重、树预算和跨子等待路由归原owner继续联合核。

本次实际get_goal仍原阶段1objective/status blocked、tokensUsed5785449/timeUsedSeconds11576，无恢复/改objective入口，未假complete或建替代；按当前24授权继续。写权登记后才实施；外部冻结旧peer/远端、workflow未实现和冷Promise不支持不阻断现有本地分支。

交叉签证与后续接口：A已只读复签CLI createContext删除早退后沿原bundle每次创建新Context，未重跑E动态。B启动requestId进程内幂等与D原工具稳定身份透传已由协调分别批准，E未改其writer。E/A共同核continuation Manager terminalFor目前只用snapshot.status（idle投影completed），notifySettlement只父followup文本，原activation未存最后admission turnId；Host.inspect可读原child JSONL，但公开read_subagent_messages仅WebMessage[]投影，不含可确认terminal引用。此为确定未完格，不能从通知或idle推断durable结果。已交协调/A/B最小方案：沿原admission记录真实子session/turn，Host按精确turn读原terminal/receipt锚点，父只保留typed引用，缺能力unavailable；不加第二history、不开新执行，不在公共SDK凭空生成receipt。准确公共形状与writer由协调锁定后再消费。

A最终原reader交接：复用Host.inspect即可，无需新Host API；其readSubagentProjectSessionPersistence已绑定exact parent/child并验证历史。建议B以最后成功admission三ID找同child同turn唯一turn_result，校验entry/result身份及真实entryId/sequence，引用{childSessionId,turnId,entryId,sequence}，不从单个runtimeCommit字段冒称完整receipt确认。父followup metadata.subagentResultReference由原agent_turn_enqueued.submitOptions.metadata保存；TurnRunner acceptedInputMetadata未透free metadata，故只签父inbox接收引用，不签accepted_input或公开WebMessages有此引用。已交协调裁决为本地最小合同，E保持只读现有公开映射；不引入新wire/reader/ledger。A同时源码复签E WS原引用/child身份/terminal和重复读model3断言，无动态重跑。

B落盘后E只读复签：实读ContinuationPort.start、Manager.start/startPayload/snapshotStartRequest、start/admit/coldResume成功admission保存、finishActivationDisposal/readTerminal/notifySettlement及B专项。exact parent WeakMap内键为[turnId,runId,operationId,requestId]，先保原Promise再进入provider/host；等值输入复用原admission副本，冲突拒绝，原失败保持拒绝，无键独立；不认证跨重启。child dispose后读取原inspect.entries，唯一同admission turn且内外session/turn、entryId、有效sequence均匹配才生成私有引用；success/aborted/error/max_turns按原terminal分类，无/冲突/错身份/读取失败unknown，不再凭idle确认。引用随父followup metadata进入原inbox，不扩Host API/SDK wire，也不伪造receipt。该精确源码接缝未发现阻断项；B首轮19/19为其owner报告，strict尚待其收取，E未重复动态、不代签native parent inbox持久回读或公开结果查询。

B最终证据回收：已实读B.md最终记录，专项20/20 exit0（6顶层含14子案，含Port→真实Manager），替代首轮19/19不累计；递归strict0、scoped diff-check0，所需进程已退出。原受影响四项首轮3/4，仅失败/取消通知案补真实turn_result fixture后1/1，保留原断言，其余三项不重复。A已源码复签原Host→validated child backend与parent agent_turn_enqueued→restore metadata持久链；本轮仍为受控Host fixture，未跑native JSONL continuation回读。E仅引用owner证据，未新增动态/公共query/wire，阶段3/P0-24整体仍待协调核验。

## P0-23/25本轮有界交付

### P0-23最小合同已批准并实现

协调已在README“P0-23 generic dialog最小等待合同”批准下列合同。实际生产writer为原`src/gateway/protocol/types.ts`、`src/gateway/user-dialog/GatewayUserDialogBus.ts`、`GatewayUserDialogChannel.ts`、`src/gateway/client/InProcessGateway.ts`、`RemoteGateway.ts`、`src/cli/ProjectSessionRuntimeBundle.ts`、`ProjectRuntimeRegistry.ts`、`createLocalGateway.ts`及SDK `types.ts/client.ts/manual-dialog-renderer.ts`。Journal/File/Http Store沿原request复制即可保留wait，本轮未修改其schema或新增writer。新增identity/WS/discovery专项；原`tests/sdk/agents-e2e.spec.ts`只改相关预期及冷恢复/模型夹具。

Bus仅扩展原bySession条目：原owner resolve成功后形成process-local confirmation，同答返回原副本，异答冲突；取消/reject终态不转换为accepted。重复仍先核session/project/完整wait和适用lease，不因已有结果跳过；result在resolve前复制，owner改动form对象不能改变已接受答案。终态自settledAt起保留5分钟、每session最多256，pending不淘汰、不隐式到期；dispose清scope且拒绝新注册。operationId仅原toolCallId，generation仅channel实例代次，handoff confirmed仅原resolve交付，consumption始终unavailable。

Registry原inFlight按完整输入副本比较，durable-context confirmation只引用A原完整两事件receipt；无wait旧记录不造确认。A只读复签发现省略调用方projectKey可能绕过实际项目校验，已在cold恢复及hosted submit前与真实resolved projectRoot核对wait.scope；foreign wait且省略selector均拒绝，hosted submit次数0。正确hosted路径仍只返回原接受事实，不造owner handoff；冷恢复不恢复旧Promise。A复签最终源码，7/7动态与公开WS证据由E运行，不重复计数。

P0-25独立发现/降级实际修复：Gateway及公开SDK session/AgentDefinition均接受`skills: []`，原Session实证prompt无skill且read_skill拒绝；PluginLoader既有空manifest过滤与相对路径锚点复用原实现；原项目优先级/命令快照专项复用。browser/terminal未知kind明确cancelled；四处async renderer分支改为return await，使原catch能处理missing fallback/异步I/O拒绝，不新建renderer中心。

最终证据：组合31/31 exit0，session33786，`/tmp/E-phase3-identity-final.log`（identity4、discovery4、standalone skills4、command snapshot1、Registry7、settlement4、tool ack3、lease2、公开WS2）；随后新增form副本/closed注册案，与File/Http/Journal原回归共11/11 exit0，session65109，`/tmp/E-phase3-owner-store.log`。原agents-e2e按名称选取相关五项5/5 exit0，session48389，`/tmp/E-phase3-existing-dialog.log`，不是全套通过。定向strict最终exit0 session99885，`/tmp/E-phase3-identity-strict.log`；SDK独立typecheck exit0 session56742，`/tmp/E-phase3-sdk-identity-typecheck.log`；scoped diff-check0。计数有重叠，不加总为新的独立场景数。所有需收取进程已结束，无shared dist/lib输出。

保留实施失败：空skills原校验拒绝；missing fallback异步拒绝原catch未覆盖，均由真实最小修复关闭。旧ack/重复答预期随已批准合同改为同答原确认/异答冲突；模型夹具原request引用受后续变动且title请求污染索引，改副本及区分无tools标题请求。cold夹具旧writer仍活造成锁冲突，改并发消费原iterator、abort/drain/dispose后再重录pending；一次暂停iterator未drain导致挂起并中止exit130，修正后五项通过，未移除writer锁或删失败断言。

剩余边界：hosted接受不等于owner handoff，旧peer缺wait/confirmation仍unknown；终态窗口不是持久exactly-once，cold仅next-turn-context；冻结旧minor/真实远端/完整renderer矩阵仍缺证。P0-24不再以23整体缺证永久阻断，按协调最新授权只推进其相关前置具证的独立部分，尚无本批24实现。无安装/provider扩张/commit/push/deploy/shared dist/stage5。以下提案及首批记录作为实施历史保留。

### 已实施前提案记录

25后续精确writer：原`packages/sdk/src/browser-dialog.ts`、`terminal-dialog.ts`仅未知kind明确cancelled兜底，不造renderer中心；新增`tests/sdk/E-phase3-discovery-renderer.spec.ts`验证真实Session skills空筛选、原PluginLoader空manifest数组/相对路径和renderer降级，既有项目覆盖/命令快照测试只签证并定向运行，不重复造矩阵。PluginLoader/Runtime属原B，发现真实缺陷先交B不跨写。

精确writer拟定：原`src/gateway/protocol/types.ts`、`GatewayUserDialogBus.ts`、`GatewayUserDialogChannel.ts`、`GatewayUserDialogJournal.ts`、`src/gateway/client/InProcessGateway.ts`、`src/cli/ProjectSessionRuntimeBundle.ts`及原Registry恢复返回；SDK原`packages/sdk/src/types.ts/client.ts/manual-dialog-renderer.ts`透传，不跨写A/B/D原领域。新增E-phase3-dialog-identity专项。Store的put/list原request完整复制，File/Http无需新writer或新方法。

可选request.wait={id:requestId,owner:"gateway-user-dialog-channel",scope:{sessionId,projectKey?},operationId:toolCallId,generation:<本channel实例uuid>,reason:"user-input",inputKind:input|select|confirm|form,recovery:"process-local"|"next-turn-context",confirmation:"process-local"}；generation仅channel拥有的原等待有效代次，不冒充execution generation；没有原runId时不猜turn身份；未声明expiresAt不隐式到期，renderer lease expiry与wait有效期独立。Journal/Store原request保存wait但restart投影不声称原wait仍live，恢复标next_turn_context。

可选response.wait由客户端回传完整原wait身份以校验scope/op/generation；旧客户端无wait仍兼容。可选response.confirmation={id:<原receipt uuid或A receiptId>,waitId,operationId,generation,level:"process-local"|"durable-context",accepted:true,handoff:"confirmed"|"unavailable",consumption:"unavailable"}；handoff仅Channel原resolve被调用，不宣称业务消费/工具执行。恢复durable-context引用A完整两事件receipt，不证明旧Promise恢复；hosted store.submitLiveAnswer仅接受，无owner handoff事实则不造confirmed。原确认未知/缺能力保持字段缺失。

不另建registry：Bus原bySession条目扩展可选settled result+confirmation，pending查询/claim只筛未settled；同答按深等返回原confirmation、异答拒绝；cancel/reject留terminal拒迟到，不复活Promise。terminal保留有限窗口/容量并在原query/command惰性清理，窗口外unknown不得猜已消费；close/dispose清原scope。原owner串行完成答复/取消竞争。receipt仅接受/handoff，不增加business consumed事实。精确窗口拟5分钟、每session最多256终态，声明process-local retention；不增加timer/history/retry。待协调签名裁决时先推进25独立具体格。

- P0-23原E-13消费后ack失败已修复：原entry消费后立即resolve，ack原错仍返回；不重插、不重执行。Registry使用A原commitTranscript/confirm完整两事件回执；完整批次同答只确认，prefix只补suffix，异答冲突、legacy未确认，cancel/late有界验证通过。无journal时可按原runtimeCommit.input确认已存答案，不恢复旧Promise。
- P0-23最终12/12 exit0，session46469，`/tmp/E-phase3-dialog-final.log`：四kind4、真实本地Registry冷恢复/移动时钟/prefix/legacy/inFlight/cancel5、正式request_user_input真实Node执行链ack故障/等待时abort/close3。三个工具案例核原turn_result/tool_result各一次，late无额外model调用。Registry完整cold同答保持原receipt/文件字节，prefix原message不变且terminal同receipt。A原API专项3/3及源码复签为对端引用，未在E重复；B原Steer ack throw2/2为B交付引用，不能代签generic wait。
- P0-25回执沿原Gateway/SDK结果新增可选activation：本次Registry.reload真正stage成功并发布后返回该批project generationId；原实例一次uuid，与D sandbox/execution generation分开。原lease仍捕获旧runtime直到排空；published只证项目代次发布，不证明旧session切换/全扩展effective/资源已drained。混合含restart-required不换代；runPolicy沿原next-turn；extensions invalidate仅next-runtime deferred；无实际代次不报published；旧端缺activation仍unknown。
- P0-25最终7/7 exit0，session54863，`/tmp/E-phase3-activation-final.log`：新专项5+原refresh2。阻塞本次publication完成前RPC不settle、无dirty/通知；stage失败原错且旧model实际可调用；成功返回真正新实例且旧lease仍retired持有；延期/restart/unchanged/parser旧字段；公开SDK→真实localhost WS→Gateway回执透传、模型调用0。A源码只读复签stage/lease/返回本次staged身份通过，不代签动态。
- 原reload/lease相关定向回归6/6 exit0，session4326，`/tmp/E-phase3-reload-regression.log`，涵盖旧provider lease、MCP代次、stage失败、部分候选清理、并发reload及关闭等待。五入口定向strict exit0 session87190，`/tmp/E-phase3-combined-strict.log`；diff-check0；SDK独立typecheck收尾结果另记。

SDK独立`pnpm --dir packages/sdk run typecheck` exit0 session97254，`/tmp/E-phase3-sdk-typecheck.log`；本轮所有需收取进程已收exit，无共享dist/lib产物。实际get_goal仍原blocked/原objective/tokensUsed5785449/timeUsedSeconds11576，不假complete/新建替代。

保留实施失败：activation首轮5/6为夹具误把lease callback的AbortSignal当model；第二轮调用未注入的modelProviders导致provider不存在，改用原注入model验证；第三轮暴露真实派生reloadTail未处理拒绝，立即挂诊断catch但保持原tail rejection及RPC原异常；SDK WS扩展首轮6/7为夹具误写root/pilotdeck.yaml，改其真实pilotHome配置源后7/7。未删断言取绿，未改共享build输出。

首批时点四场景与剩余边界（上方后续实现覆盖已关闭项）：初始化/替换失败以stage failure原错+旧绑定可用及候选清理验证；运行取消以真实工具abort/close及late验证；卸载沿既有6项lease/drain回归及各fixture await dispose，不外推Linux/远程。当时23统一operation/wait/generation、活态原答复receipt查询未实施，后已按上方合同关闭相应本地项；跨重启原等待消费仍不支持，冷恢复仅next_turn_context。25同配置失败后的自动重试未加，配置保存与runtime publish仍可分离，原异常可见，不新增retry机制；当时空过滤/相对路径/renderer降级待验证，后续结果见上方，远端版本/冻结两minor窗口及完整renderer矩阵仍缺证。24当时未启动，现按相关子义前置具证后推进，不维持整体门禁。未安装/provider扩张/commit/push/deploy/shared dist/stage5。

## P0-23/25第二批启动登记

协调已确认22本地前置限定验收、整体部分验收，授权23及25独立部分，24仍待23。实际get_goal再次为原阶段1objective/status blocked，tokensUsed5785449/timeUsedSeconds11576，未假complete或新建替代。执行沿execution-discipline技能，保留既有dirty和catch语义。

23原来源：phase-0-work-items.md:226–233、附录src-e-coverage-113/114/115/139/242；原E/issues.md:214–232 E-13；权威module-entity-contract.zh.md:454–473。当前实读generic dialog原owner是GatewayUserDialogBus/Channel，InteractionCoordinator只拥有volatile elicitation/permission，不拿其正常路径代签。精确第一项生产writer为`src/gateway/client/InProcessGateway.ts` respondUserDialog；测试新增`tests/gateway/E-phase3-dialog-settlement.spec.ts`，后续真实工具消费新增`tests/sdk/E-phase3-dialog-ack.spec.ts`。必要后续原E公共`src/gateway/protocol/types.ts`、`packages/sdk/src/types.ts`及原GatewayUserDialogBus/Channel/Store/File/Http/Journal、ProjectRuntimeRegistry字段需先准确签名协调，不先扩写。A原Transcript、B Steer、D permission不跨写。

最小反例：本地bus消费→ack(loadRecoveredUserDialogs→store.list)失败→原Promise缺结算路径，abort/重复均找不到entry。先复现四kind，再仅将已消费答复交原owner.resolve置于await recovery ack之前；ack原异常继续传播，不吞错或伪造持久确认，不重放effect。重复同答/冲突原确认及统一wait/generation/持久恢复仍分别列缺口，不由本项局部修复宣称23通过。

25本轮独立只读范围：附录src-e-coverage-124/125/130/131；原ProjectRuntimeRegistry.reload、PluginRegistry/PluginRuntime/ReloadPolicy、SessionMcpRuntimeBundle、SDK renderer/discovery。先列实际generation/延期/restartRequired/旧绑定失败保留与资源/renderer有限缺口，精确生产写集在实际修改前追加。暂不启24、不扩全量验收/真实provider。

23正式工具测试复用原E `tests/sdk/E-phase2-chain-fixture.ts`，只增加可选userDialogStore构造注入（第四参数），现有默认保持；新`E-phase3-dialog-ack.spec.ts`仍本组独占。首夹具错误地向InProcessGateway options传bus（原构造不接该字段）导致pending1未到消费，已改用getUserDialogBus；随后四kind全部真实复现消费后100ms仍pending，0/4；最小顺序修复后4/4，不将观察时间当无限等待。原ack异常继续返回调用方。

23下一精确writer：E原`src/cli/ProjectRuntimeRegistry.ts`仅recoverUserDialogForSdk/writeRecoveredUserDialogAnswer及其现有inFlight结构；新增`tests/cli/E-phase3-dialog-recovery.spec.ts`。消费A原commitTranscript/confirmTranscriptCommitEntries，不新增wait store/事件类型：稳定op/turn=`gateway:dialog-recovery:${requestId}`，input={sessionId,requestId,request,result}，原durable_message+aborted turn_result完整批次，timestamp重试取原保存事实；已有完整批次只读确认，部分仅原writer补suffix。缺journal可从原receipt.input恢复请求，同答确认原结果、冲突拒绝；legacy purpose无receipt不能作为成功证明。不把next_turn_context误称旧Promise或工具执行恢复。

23 Registry首次5/5 exit0（session47431）：递增now完整批次ack remove失败后cold同答原receipt零append、异答拒绝；prefix仅补turn_result；legacy无journal仍unconfirmed；inFlight同答合并/异答拒绝与调用输入副本；cancel cold确认及late答拒绝。A只读复签timestamp取原terminal.startedAt、prefix首entry.createdAt，完整confirm校验其余result。SDK真实工具1/1已通过；strict首次发现E测试gateway静态类型无getUserDialogBus，改为instanceof原具体类收窄，待重验。

25精确写集：原`src/cli/GatewayRuntimeRefreshBundle.ts`、`ProjectRuntimeRegistry.ts`原runtime字段/只读generation投影；`src/gateway/protocol/types.ts`及`reloadConfigResult.ts`、`packages/sdk/src/types.ts`原ReloadResult加可选activation原结果透传；新增`tests/cli/E-phase3-runtime-activation.spec.ts`及原refresh测试必要预期更新。不新增registry/store/history，原runtime创建uuid generationId，仅查询当前map。activation={status:published|deferred|restart-required|unchanged,generations:{projectKey,generationId}[],restartRequired:boolean,deferredUntil?:next-turn|next-runtime}。reloadConfig等本event刷新原Promise，失败原错保留旧绑定；extension invalidate只报deferred；任含restart-required不假published；配置通知在实际publish后发。原event去重用WeakMap不保留历史事件。

有界任务：P0-22公开入口与恢复能力；后续23等待身份/恢复、25生效装配、24 SDK传输。

唯一writer：src/web/server/forkSession.ts、原Gateway/SDK及公共装配；共享协议先登记精确路径。原阶段1/2整文件例外优先；新增tests内E-phase3-*仅本组写。本组只写本表，协调写README/acceptance。

首批动作：先与A/B/D对齐历史点、版本与分层恢复程度的最小兼容签名，不用32辅助复制代替22。23消费后ack失败及25生效回执先列原明确缺口，不越过其22前置；公共字段缺失须明确不可恢复而非成功。

门禁：先从phase-0-work-items的P0-22–25及本组附录登记精确锚点→代码/Port→最小反例→工件。保留历史失败，实际调用get_goal；无未完goal才create本组有界目标，不设预算；旧未完不可假complete，不能恢复/改目标则记原工具结果继续授权工作。新增catch保留等级/关联与原语义。

不新建第二store/registry/history/retry；不安装/部署/提交推送/共享dist/额外provider。先定向验证、对应端复签，阶段0四场景适用格保留但不重复完整全集。缺环境只阻断相关依赖，不标通过。

## 首批来源、writer与实际goal

实际get_goal：threadId=01a1450c-94d8-74e0-a64f-03503cfec769，objective仍为旧阶段1E组M09/M17/M19–21有界任务，status=blocked，tokensUsed=5785449，timeUsedSeconds=11576，createdAt=1792392044，updatedAt=1792404123，remainingTokens/completionBudgetReport=null。工具无恢复或改objective入口，不假complete/create替代，按最新阶段3授权继续。

来源：phase-0-work-items.md:216–224/P0-22及附录src-e-coverage-147（:2636–2639）；插件恢复沿src-e-coverage-128/129与B STATE-01–05来源。后续23/24/25仅保留:226–250及src-e-coverage-242依赖，本批不越门禁。明确缺口：sidecar client terminal缺pluginState时以{}覆盖旧缓存；现有fork auxiliary复制报告不能证明插件/历史文件/world恢复。

编辑前精确生产写集：E公共`src/agent/loop/plugins/protocol.ts`只加README已锁可选state/version/migrate同步纯数据签名；`src/agent/modules/transport/agentLoopSidecarClient.ts`只补现有pluginState缓存保留与副本；`src/web/server/forkSession.ts`、`src/web/client/protocol.ts`、`packages/sdk/src/client.ts`、`packages/sdk/src/types.ts`、必要`packages/sdk/src/index.ts`沿A原ProjectSessionForkResult透传分层恢复程度。A唯一写`src/session/fork/ProjectSessionForkPort.ts`及持久历史点，B唯一写LoopPluginRuntime，D唯一写provider/Host能力。新增测试`tests/agent/modules/E-phase3-plugin-state-cache.spec.ts`、`tests/web/E-phase3-fork-recovery.spec.ts`；文档只本表。公共恢复字段先交A/协调准确签名再消费，不新建平行DTO。

当前已核A外层transcriptFormatVersion与业务schemaVersion独立、读取不写；D仅current storage复制，historicalFiles/executionState=false、缺能力unknown。E不将auxiliary complete映射成完整历史恢复，不复制lease或重放effect。四场景适用格随定向结果登记；真实旧发行/Linux/远端仍独立缺证。

追加精确writer：原E `src/agent/modules/transport/agentLoopSidecarServer.ts`仅可选`pluginStateCandidate`透传。B原AgentLoopRunResult独占声明同名字段并只在本次success且snapshot真实完成时生成；E不从snapshotPluginState缓存推断freshness。client保留pluginState兼容缓存，但candidate只取独立字段、JSON校验与副本；业务失败/取消不传。A TurnRunner/SessionRuntime原writer负责completeTurn后确认真实turn_result锚点，按commitTranscript+recordSessionEvent保存；旧peer无candidate不重新绑定旧state。恢复仅注入A已验证factory.pluginState。LoopPluginStateHistory只读version1形状已在原protocol导出，非第二历史store。

D准确能力已交后追加原E `src/cli/createLocalGateway.ts` executionStorageFork桥：固定本次真实source binding，先读getForkCapabilities?.(source)，再原fork transaction；E私有ForkWebSessionOptions返回可选capabilities仅内部桥使用。D原transaction仍commit/rollback Promise<void>不改；web仅commit成功才按能力声明files=current，未知unavailable，world按执行不可恢复/未知分别给reason，无anchor猜测。GatewaySessionHistoryBundle沿既有ForkWebSessionOptions类型引用无需复制接口。

首轮定向结果：缓存夹具初版hello方法错误等待已中止、修夹具后sequence错误明确失败，随后真正复现缺pluginState后请求变{}；最小修复后success缺字段/error/aborted（后两者带{}）3/3通过，success显式{}可替换。web owner报告及真实localhost Gateway WS公开两入口/旧peer缺报告2/2通过；仅透传能力证据，不认证历史恢复或Linux。两新入口strict --noEmit exit0。后续fresh candidate双端及A历史保存仍待接线验证，未标22通过。

最新有界验证：独立candidate已实接，E real Loop（非假runner）→真实sidecar server/client→A commitTranscript确认turn_result→A commitLoopPluginStateHistory/reader，snapshot抛错仍业务success且新保存0，fresh新保存1，共缓存三案+双端两案5/5；扩展夹具一度snapshots变量遮蔽TDZ导致3/5，改名后5/5，不改生产。D桥web测试含current仅commit后、unknown、commit失败原错+rollback，及真实Gateway WS公开双入口2/2；原阶段2 fork回归3/3；SDK typecheck0，strict含createLocalGateway及E两个入口0。D只读复签源查询/unknown/保留A层/transaction不改通过；指出capabilities须query后立即clone，已在await fork前固定副本，D再次实读通过。

原A sourcePosition字段/helper交付后已接web：preserveTarget用原selected；before-user取其前最大sequence真实entry，空缺不传，不取补留closure尾；先retargetLoopPluginStateHistoryEntry再既有session映射。原shouldPreserveSourceEntry仅cut前metadata，后补closure分支无metadata，晚snapshot不带入。新增真实Node两turn state7/99中段fork及cold reader反例首轮1/1失败history=unavailable（Node源cut报告尚未落），已交A；保留失败待原owner实现，不伪称恢复通过。

## P0-22 E首批最终有界交付

A Node sourcePosition/recovery落后，同入口最终`E-phase3-plugin-state-cache.spec.ts`5/5 + `E-phase3-fork-recovery.spec.ts`3/3，共8/8，session26609 exit0，完整日志`/tmp/pilotdeck-phase3-E-recovery-final-20261020.log`；strict两个E入口+createLocalGateway session12636 exit0，diff-check0。第三fork案含second assistant、second before-user、first assistant三条cut：前两恢复first state7而非later99，后一save晚于cut为unavailable；cold.restore→原createAgentSession({restoredEntries})→factory.pluginState分别为7/7/undefined，runner.run为assert.fail确认恢复未重放effect。每次新session、源history不变。原首轮unavailable失败保留为实施前证据，最终并非删断言取绿。

四场景适用：初始化/恢复失败由缺snapshot、晚snapshot不可恢复、旧peer无candidate不重绑和B版本拒绝分工覆盖；运行取消/error缓存专项适用且通过，真正断网重连不在本次变更重新认证；卸载本批无新持久资源，loop/server/session/storage关闭均await，原排空证据不扩张；替换源能力沿D原owner，不落current fallback，D两次只读复签通过，整代替换动态不在本次重复。真实Linux/checkpoint历史files/world/冻结旧发行/真实远端仍缺证，current复制只报current、不宣称完整恢复。P0-23/24/25未越相关门禁，阶段3/首里程碑未标通过，旧goal仍blocked照实保留。

A最终只读复签已收到：E逻辑cut不从preserved closure抬高、helper先于session retarget、原receipt/input仅源匹配同步均确认；A接收E中段3/3及factory输入1/1，不重复动态。A另在其原SessionMetadataStore剔除listing中的loopPluginStateHistory投影，防重新追加旧快照为新保存点，该变更由A独占验证与登记。
