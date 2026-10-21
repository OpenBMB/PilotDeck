# 阶段3 D组

## ME490父绝对deadline透传登记（2026-10-21）

来源仍P0-24及权威ME490父预算/期限继承；协调01:30授权B牵头最小合同，D核原ToolContextBuilder/工具start/fork。准确来源为 `AgentLoopInput.execution.identity.operationDeadline`（原AgentExecutionContext的可选string），原 `src/agent/tools/ToolContextBuilder.ts` 仅bindAuxiliaryModel已有透传，build返回context与oneShot绑定未带。`config.subagentTimeoutMs`及builtin agent传timeoutMs均是相对值，不能称绝对贯通；不从其生成父期限。

编辑前精确D writer候选：本表、`src/agent/tools/ToolContextBuilder.ts`、`src/tool/protocol/types.ts`、`src/tool/builtin/agent.ts`、`src/tool/builtin/subagentContinuation.ts`；新增独占 `tests/tool/D-phase3-subagent-deadline.spec.ts`，工件 `docs/architecture/runtime-review-20261016/D/artifacts/phase3-subagent-deadline-20261021/`。待B锁定同名operationDeadline?:string及oneShot绑定形状后只落必要透传，B原OneShot/Manager/Port/子执行协议与E transport不跨写。无父期限严格缺字段，不生成新截止点，不改token/cost ledger；过期拒新/已启动排空由B原门禁与既有D drain证据复用，不重复drain全案。所有共享dirty保留，不提交/部署/安装/provider/shared dist，不据此关闭24。

协调纠正writer：阶段1README65的ToolContextBuilder.ts归B，撤回D候选，不编辑该文件。批准D实际生产写集仅 `src/tool/protocol/types.ts`（Context、ForkApi fork/launchBackground顶层可选operationDeadline?:string）、`src/tool/builtin/agent.ts`（full/background调用）、`src/tool/builtin/subagentContinuation.ts`（Start/Followup类型与execute）。只复制可信context原字符串，缺省省略，不进Hook identity、不从timeout反造；timeoutMs原值继续传给B，B消费层与父绝对期限取更早并传播到子执行。B负责Builder/withOperationDeadlineBudget/OneShot/Manager，E sidecar原通道，D不跨写。已将精确路径/字段交B/E，以下专项仅认证D工具→Port/Fork边。

B具体补充已消费：continuation Start/Followup同时可选timeoutMs?:number，仅在context.subagentTimeoutMs存在时复制，不注入agent工具的既有默认值；B在入口冻结相对超时绝对点并min原activation期限，warm不得滑动放宽。OneShot createForkApi绑定输入由B声明/Builder、E sidecar传原deadline，fork/launchBackground同名字段由D声明，B同时min绑定与调用deadline，不允许直接调用放宽父期限。

交付最终D生产写集严格上述三文件，Builder未写。新增 `D-phase3-subagent-deadline.spec.ts` 两distinct案 **2/2**，连原continuation工具3案总 **5pass/0fail/0cancel/0skip、exit0**，总362.103333ms；两根递归依赖NodeNext strict noEmit **exit0**，tracked scoped diffcheck **exit0**，新测试no-index whitespace无诊断（exit1仅新文件不同）。准确命令/日志见 [validation.json](../../architecture/runtime-review-20261016/D/artifacts/phase3-subagent-deadline-20261021/validation.json)。实际原工具→捕获Port/Fork验证start/followup/full/background四入口原deadline字符串、relative timeout并存、缺父期限严格省略、continuation缺timeout不注默认、timeout-only不反造absolute；agent原默认relative行为保留。夹具不模拟过期拒新或min/取消，未重跑drain；Builder及sidecar来源重建由B/E、真正deadline消费与子Session执行由B/A验收。所有本轮动态/strict进程已退出，无ledger/安装/远端provider/部署/shared dist。

E通道只读复签：实读 `src/agent/modules/transport/sidecarToolContext.ts:75–100` 及`:143–152`，Context顶层和oneShot.createForkApi绑定均只从闭包input.execution.identity.operationDeadline按非undefined复制，缺省无字段；remote只取已有白名单字段，期限不从remote context/arguments读取，亦不加入copyHookExecutionIdentity。D原agent full/background与continuation start/followup同名条件透传，接缝一致。实读hostToolPort.ts:435–456：原serializeExecutionContext已传期限，serializeToolContext不增加第二远端来源与宿主重建合同一致。未修改E/B代码或重跑动态。

已实读E新 `tests/agent/modules/E-phase3-operation-deadline.spec.ts` 四案与E.md执行记录：缺省/有效/非法原字符串分别核Context、execution及fork绑定，伪造2099不改变宿主绑定，Hook无期限；官方默认stdio真实子进程案model2/tool1，createForkApi与模型均fixture。E报告修前1/4、修后4/4与定向strict0，D接受其记录范围但不合并计数、不代签为D新动态。非法字符串透传仅证明不丢值，拒绝与更早期限选择、真实child过期/排空仍待B/A消费证据，不外推远端provider/Linux/冻结旧peer。

B消费接缝只读复签：实读原ToolContextBuilder.ts:60/101、SubagentContinuationPort.ts:34–48、OneShotSubagentPort.ts:83–122/166–189/249–250/357–358/436–437，以及Manager start:200–207、followup:355–378、cold/admit/narrowDeadline:691–805。Builder同源期限到Context/fork绑定，Port start/followup同名operationDeadline/timeoutMs均条件透传且父对象仍闭包绑定；与D四入口声明一致。OneShot绑定父/调用/相对timeout/配置timeout取min，background在launch前冻结并将绝对点带入queued run，observer沿已冻结点进入fork不能重新放宽；运行前复查、传SubAgentSession同一operationDeadline。无新增D生产修改。

Manager在await前冻结相对timeout并min父activation/调用execution期限，初始descriptor/子execution保存原最早点；warm narrowDeadline只收紧，cold从真实descriptor及同child原agent_turn_enqueued.execution期限取min，authorizeAdmission再次复查。原activation timer转入disposeActivation，finishActivationDisposal先停timer、等待owned children与原handle.dispose再读终态/释放；OneShot finally清理timer/listener，未把timer当资源已排空凭据。实读SubagentDeadline.ts：非undefined绝对字符串校验、非法拒绝、<=now过期拒绝、长timer分段与dispose移除原listener；withOperationDeadlineBudget同时保更早绝对值及原相对预算字段。已读B新deadline专项中绑定/延迟launch、warm/cold/原入队、queue复查、受控provider/sidechain drain断言，未执行动态/不重跑D旧drain/不新增合并计数。复签仅源码与本地fixture边界，B最终动态/strict记录及A真实Session消费证据各由原owner交付，不据此认证远端provider/Linux/累计树预算或阶段3通过。

## P0-24 continuation start身份透传登记（2026-10-21）

接续README `P0-24 continuation start幂等合同`；原来源仍为阶段0 P0-24与src-a-conformance-review-42/43/79及src-e-coverage-30/117/118，不新造D锚点。编辑前精确writer：本表、原 `src/tool/builtin/subagentContinuation.ts`（本地SubagentStartPortRequest类型和start调用）、新增独占 `tests/tool/D-phase3-continuation-start-identity.spec.ts`，工件 `docs/architecture/runtime-review-20261016/D/artifacts/phase3-continuation-start-identity-20261021/`。B独占原SubagentContinuationPort.ts/Manager与真正去重专项，D不跨写；原followup和旧drain不变。

唯一新增缺格是原工具将实际父调用稳定身份透传至原Port，重传保留原身份、不同调用/作用域不混同、缺身份不生成key。先消费B实际签名，再透传context.currentToolCallId及其所需可信父session/operation；不生成随机ID或prompt hash，不从工具输入接受owner身份。新专项只捕获原工具→Port请求，不用fixture模拟Manager去重冒充原admission复用或真实start次数证据。实际get_goal仍旧阶段1blocked，计数及updatedAt同前，不改goal；共享dirty保留，不提交推送/部署/安装/provider/shared dist，不进入4。

B精确签名已交接：`requestId?:string; requestScope?:{turnId:string;runId?:string;operationId?:string}`。D仅在currentToolCallId存在时带requestId和新scope副本，turn来自context.turnId，run/operation只复制context.execution现存字段；不传parentSessionId，B沿绑定exact parent取可信身份。无调用身份时两个字段均不带；id有值而scope缺/空的校验由B消费层拒绝。专项覆盖同调用重传、不同调用、不同turn/run/operation、无execution只带turn、无调用身份不造key，abortSignal仍原样透传；真正Manager并发去重/失败缓存由B原专项验证。

最终仅原builtin生产类型/execute新增上述字段；D新专项 **1/1**、受影响原builtin专项 **3/3**，同一动态入口 **4pass/0fail/0cancel/0skip、exit0**，新案2.12425ms/总687.157416ms。两测试根的递归依赖NodeNext strict noEmit **exit0**，tracked scoped diffcheck **exit0**；新文件no-index whitespace无诊断（exit1只表示与/dev/null不同）。准确命令和日志见 [validation.json](../../architecture/runtime-review-20261016/D/artifacts/phase3-continuation-start-identity-20261021/validation.json)。原Port捕获夹具接收8次调用，只验数据透传，不模拟去重或声称一次child start；同key重传scope独立副本、换signal不改变key；缺ID两次均无key/scope。既有admission/followup/rejection保持通过，旧drain未重跑。所有检查进程已退出，已交B/协调原owner消费；本地Manager幂等/失败与取消/typed结果及跨重启边界仍由对应端验收，不从此专项关闭24。

## P0-24启动登记（2026-10-21）

已实读acceptance最新24进入裁决：22/23对应本地前置具证，23/25仅最小合同限定收口；24启动，不进入4。来源阶段0 P0-24 L235–241、src-a-conformance-review-42/43/79与src-e-coverage-30/116/117/118原组合共同边；D附录没有独立P0-24行，不新造D锚点。权威ME479–494：子身份/原owner保存、借用资源不得释放、子权限不得以父确认冒替、取消排空并发项且不丢已完成结果、usage单一owner。

实际get_goal仍旧阶段1blocked，tokensUsed1905356/timeUsedSeconds3606/updatedAt1792473003，remainingTokens/completionBudgetReport=null；不假complete/新建替代/设预算。当前所有他组dirty保留。

编辑前精确writer：本表及新D `tests/tool/D-phase3-agent-resource-owner.spec.ts`，工件 `docs/architecture/runtime-review-20261016/D/artifacts/phase3-agent-resource-owner-20261021/`。D生产 `src/tool/builtin/agent.ts`、`src/tool/builtin/subagentContinuation.ts`、`src/tool/protocol/types.ts`、`src/tool/execution/ToolRuntime.ts`只读，尚无已定位独占缺陷。B原ConcurrentToolScheduler/OneShotSubagentPort及A原SubAgentSession/SubagentRuntimeComposition/Provider/SessionHost只消费不跨写；E manager/CLI/wire/SDK、C budget/usage原owner。

唯一新增缺格：真实agent builtin双并发在一项已完成、另一项取消后cleanup持门时，原scheduler不得提前返回或丢已完成结果，子实际文件效果一次、子句柄排空后才允许父批次结束，共享world保持可用且只由父owner释放。最小案用真实ToolRuntime/ConcurrentToolScheduler/agent/OneShotSubagentPort/SubAgentSession加受控provider handle及真实Node fs；不拿fixture provider当真实模型/sidecar/Linux。另核父agent允许不等子工具权限允许，不伪造父子等待路由认证。先只补该实际格；原单子取消/sidechain借用/childscope以及22/R1/R2不重跑。

### 24原接口与owner交接

- D `agent.ts` 的full fork调用 `fork({definitionId,directive,subagentId,toolCallId:context.currentToolCallId,abortSignal:context.abortSignal,timeoutMs})`；返回markdown/usage/turns/duration/可选childSession/path。原uuid提供新子ID，工具等待fork结算，取消后返回tool_aborted；不拥有provider/world/writer disposer，也不对工具调用重放提供去重承诺。fallback是单次模型调用，无子工具组合认证。
- D `subagentContinuation.ts` 的 `start({label,definitionId,prompt,abortSignal})` 与 `followup({childSessionId,message,abortSignal})` 返回childSessionId/itemId/turnId入队确认，不是子完成；agent background返回taskId也不证明drain。缺background launcher明确unsupported_tool。父agent checkPermissions allow只允许委派，不替子文件工具授权。
- B `ConcurrentToolScheduler.executeAll(calls,context)` 原Promise.all/finally allSettled等已启动调用，并按原索引返回；B `OneShotSubagentPort.createForkApi({sessionId,turnId,...})` 拥有sidechain resolver及最终dispose。A `SubAgentSession.run` 原provider.start→await handle.result→finally await handle.dispose，借用SidechainTranscriptWriter不得自行dispose。原SubagentRuntimeComposition仅自有child registry/context，ownedSubagentProvider/ownedLifecycle/ownedElicitation=false；world/provider/project lease仍原装配owner，子工具不得关闭共享实例。
- 原 `SubAgentSession.spec.ts` 的caller-owned sidechain用例与childscope独立释放、`OneShotSubagentPort.spec.ts` 的success/failure/timeout/parent-abort disposer用例只读复签，不新增动态计数。其mock router/provider边界保留；不拿文件/接口存在冒称远端验收。

### 24唯一新增案结果

新增D专项最终 **1pass/0fail/0cancel/0skip、exit0**，case29.395334ms/总1137.098625ms；同入口strict noEmit **exit0**，scoped diffcheck **exit0**。准确命令和失败保留见 [validation.json](../../architecture/runtime-review-20261016/D/artifacts/phase3-agent-resource-owner-20261021/validation.json)，实际身份/效果/disposal见同目录owner-drain.json。首轮动态0/1为fixture在child completion event而非父ToolRuntime已返回时取消，父fast尚在返回链因此合法tool_aborted；将gate置于真实父工具结果返回后再取消，未改生产。strict首轮exit2因fixture缺transcriptRelativePath，补字段后exit0。两次运行仍一个distinct输入，不累计案数。

实际链：父原ToolRuntime/PermissionRuntime放行两个agent调用→原OneShot/SubAgentSession选择受控provider.start，两子独立session/ID，parentSession/turn/call精确关联。每子经原child ToolRuntime/PermissionRuntime+内置write_file/Node world实际写fast或slow文件一次。fast先用default/canPrompt=false尝试denied文件，原permission_required且零写，再用显式bypass child context执行允许写；因此证明原child权限决定仍生效，不认证真实子等待/父回答路由，也不把fixture context当继承策略证据。

父fast ToolRuntime已返回success后取消父signal；slow已写真实bytes但run尚pending，收到原composed abort后进入handle.dispose gate。gate未释放时scheduler未完成、只fast handle/sidechain已释放、world/provider dispose均0，两文件bytes仍在。放行gate后返回原序 `[parent-fast success,parent-slow error/tool_aborted]`，fast结果不丢；slow底层已知write success不因父工具报告cancel而回滚或重执行。两handle/sidechain各1、子writes各1，父仍能用共享world写parent-still-live，最后外层owner显式provider/world dispose各1。无A/B生产改动、新catch/registry/scheduler/预算ledger。

本案只闭合该本地双并发工具/handle drain/borrowed world格。真实模型/sidecar/provider/Linux/远端/workflow、父子等待身份路由、重复start、续接完成与usage不重复仍由A/B/C/E原联合证据负责；不从report.usage复制推统计结算。原附录src-e-coverage-116仅P0-12借用资源相关参考，24直接沿src-a-conformance-review-42/43/79及src-e-coverage-30/117/118，不扩该116承接范围。所有进程退出，不进入4。

状态：首批已派，待实际get_goal及原来源登记。

## 第二批23权限等待只读复签（2026-10-20）

协调已将22 D能力限定验收纳入，明确启动23。本轮来源为阶段0 [P0-23](../phase-0-work-items.md#p0-23)、[src-d-coverage-92](../phase-0-work-items.md#src-d-coverage-92)，相关原57/161权限决定与关闭/替换；权威ME suspension L454–471（稳定等待身份/原operation/代次、接受与消费分开、重复同答原确认/冲突拒绝、取消唯一、声明恢复/不复活Promise）。原阶段1断连纠偏仍生效：交付断连不自动取消执行owner，未声明期限不隐式到期。24组合继续等待23相关门禁，不重跑22/R1/R2。

编辑前准确writer：本轮仅本表只读签证，无生产/测试编辑。D候选原owner路径 `src/permission/PermissionDecisionPort.ts`、`src/permission/protocol/types.ts`、`src/permission/decision/PermissionRuntime.ts`、`src/tool/execution/ToolRuntime.ts`；已有D测试 `tests/tool/D-phase1-tool-permission.spec.ts`、`tests/tool/D-phase1-tool-receipt-projection.spec.ts`、`tests/tool/D-phase1-gateway-permission-generation.spec.ts` 只读。E独占 `src/gateway/permission/GatewayPermissionBus.ts`、`createGatewayPermissionHook.ts`、`src/gateway/client/GatewayInteractionCoordinator.ts`、`src/interaction/InteractionReconnect.ts`、`src/cli/SessionInteractionBundle.ts` 及公开Gateway/wire/SDK，不跨写。无新D明确缺陷，不为已有充分证据制造新案；新跨端消费确认签名须先与E/协调锁定。

| 能力/身份 | 当前实际合同及可确认边界 |
|---|---|
| D决定Port | `decide(tool,input,context,toolCallId):Promise<PermissionDecision>`；allow/deny/cancel/ask，ask.request只有toolCallId/toolName/inputSummary/reason/options/metadata。PermissionRuntime只读策略，不持pending/request代次；无消费ack/restore接口 |
| D调用owner | ToolRuntime原sessionId/turnId/toolCallId与execution父身份绑定；permissionOperationId=call.id，ask调用原PermissionRequest lifecycle，消费原permission_request_result决定；recordPermission是授权audit，不是等待消费ack或工具完成收据。实际tool.execute前复查原abortSignal；执行后保留已知raw success，不因后到cancel/audit错误重做effect |
| E等待/连接 | hook生成UUID requestId，bus按sessionKey/requestId持pending并关联toolCallId；InteractionConnectionBinding的connectionId/generation是交付连接代次，不是execution owner代次。断连可保留同一进程原pending，新binding可重接；原signal/owner关闭/期限失效旧等待，不恢复旧Promise |
| 接受/消费/ack | Coordinator当前consume→resolve→delivered:true只证明答复已交付原callback，不证明工具执行/持久提交；consume移除后重复同答与冲突答都false，无原确认保留/终态查询/消费ack。权限Port也没有可声明的持久wait恢复。不能将request不存在推为未执行或允许重做工具 |

已有证据限定复签，不执行新动态：阶段1D.md L801–809及原 `phase1-permission-websocket-joint-20261020/results.json`，真实localhost WS断连重接仍同request、旧binding拒答、新bindingallow一次builtin写+remember一次，owner-close/timeout零写、零remember、迟答false，三案各原raw/step/message/receipt一次；原同文件L991–1001活跃ask经实际runtime退休后显式abort、runner/handle drain再新generation，旧请求多阶段拒答、新授权一次、writes=[0,1]。不把reload描述为自动cancel，也不外推Linux/重启。D原五案已验await decision/hook后late allow取消零execute、一次decide/record、缺交互fail-closed、实际文件成功后取消/audit异常不覆盖raw；不重跑这些不变green。

本轮结论已交E/协调：D原取消/迟答/一次效果边沿上述范围复签；P0-23尚缺消费后ack失败、同身份同内容重投返回原确认/冲突拒绝、可查询消费及重启恢复或明确不可恢复响应的新增联合证据。当前重复false是现行能力，不冒称满足目标同答原确认。E负责原pending/交付与公共能力，A原持久事实；D不新建第二pending/store/history，不发明request/执行代次。E如需D实际消费hook，须先给精确兼容签名和确认边界，再仅在D原owner实施必要连接。当前无新D生产缺陷/新测试或安装/远端provider/提交推送/shared dist/部署；不关闭23或启动24。

## 首批22实际登记（2026-10-20）

实际 `get_goal`：threadId=`01a1450c-8fca-7043-9edd-7090ee34713f`；objective仍为旧阶段1“完成D已分配阶段1P0-13–14、P0-07工具执行侧、P0-28已授权环境验证及D生产catch日志逐handler收口；保留Linux原LIFE两门禁失败，待B实际修复交接后按原入口复验；仅在指定worktree、按唯一writer及已批准合同实施和适用验证，不推进阶段2–5。”；status=`blocked`，tokensUsed=1905356，timeUsedSeconds=3606，createdAt=1792469397，updatedAt=1792473003，remainingTokens/completionBudgetReport=null。工具无恢复active/改objective入口；不假complete、不建替代goal，按本轮明确阶段3授权继续。

原附录锚点：[P0-22](../phase-0-work-items.md#p0-22)、[src-d-coverage-88](../phase-0-work-items.md#src-d-coverage-88)、[src-d-coverage-98](../phase-0-work-items.md#src-d-coverage-98)；权威 `module-entity-contract.zh.md#authority-persistence` 及 `extension-session-contract.zh.md` SESSION-01/03/04/05。D23对应src-d-coverage-92，24执行资源依22/23，25执行能力依22，仅登记后续依赖，本批不越门禁。

精确writer（编辑前）：本表；新增 D 独占 `tests/tool/D-phase3-fork-recovery.spec.ts`；工件 `docs/architecture/runtime-review-20261016/D/artifacts/phase3-fork-recovery-20261020/`。本批只读生产 `src/sandbox/nsjail/NsjailProvider.ts`、`src/sandbox/SessionExecutionForks.ts`、`src/sandbox/SessionExecutionProvider.ts`、`src/sandbox/SessionExecutionProviderHost.ts`、`src/sandbox/SessionExecutionStorage.ts`。若能力签名经协调统一，生产限原D Provider/Host/Nsjail/Tracking对应消费；A文件历史持久与E web/CLI/SDK不跨写。保留所有dirty及模型/catch语义，不安装/远端provider/提交推送/shared dist/部署。

实际原Port：Nsjail `forkSession({source,target})` 无历史位置/checkpoint输入，`forkSessionStorage`仅逐项读当下source bytes写target workspace/home/spill/artifact，跳过home/.pilotdeck/control与browser；commit只drain临时handles，rollback另删target。它不是历史文件checkpoint或旧执行环境恢复；新binding/handle不继承旧lease、iterator、process。R1/R2已验当前generation/partial failure不重跑。新增最小反例固定旧历史marker后更改实际source bytes，核fork复制current而非旧marker，源不变、新目标独立、无subprocess effect重放；不能把adapter视为Linux证据。

跨域已向协调交具体兼容建议：保留原fork transaction；若需要D能力query，`getForkCapabilities?(): {storage:'current';historicalFiles:false;executionState:false;copiedScopes:readonly ('workspace'|'home'|'spill'|'artifact')[]}`，Host按source owner选择、缺方法unknown；E映射公开恢复范围，禁止copied current→restored historical。公共形状尚未裁定，不先自行改wire或假设A/B历史合同。先完成上述独立动态证据，后续按协调签名消费。

协调随后批准最小getForkCapabilities领域签名，原transaction不变、缺方法unknown；当前copy不认证历史files/world。编辑前追加准确生产writer：`src/sandbox/SessionExecutionProvider.ts`、`src/sandbox/nsjail/NsjailProvider.ts`；Host透传涉及原D `src/sandbox/SessionExecutionProviderHost.ts`，已向协调列明并建议可选source参数来选择原owner；Tracking转发涉及原D `src/sandbox/SessionExecutionTracking.ts`。先落Provider/Nsjail本身，Host参数等待跨端明确，不自设第二registry或E DTO。最小能力定义是领域声明而非历史恢复实现。

首轮保留：新增动态0/1、strict exit2，fixture `disposed:string[]` 撞父类私有 `disposed:boolean`，导致truthy数组触发provider_unavailable；纯测试字段改为disposedHandles，无生产缺陷或断言弱化。原test-attempt1.log/strict-attempt1.log保留。

协调最终细化已实读README并收到明确授权：四个生产writer即Provider.ts、nsjail/NsjailProvider.ts、SessionExecutionProviderHost.ts、SessionExecutionTracking.ts。签名 `getForkCapabilities?(source?: TrustedSessionBinding): SessionExecutionForkCapabilities | undefined`；Host无source/无owners映射均undefined，禁止先前建议的current回退。原fork执行fallback不改；Tracking透传原source。新增专项同文件补真实Host owner换代/缺映射/旧provider无方法与Tracking无观测副作用。第二轮动态0/1由fixture control路径错误放guest home引发原validator拒绝，strict0；修fixture为原合法独立control/browser root，并保留guest .pilotdeck排除文件后第三轮1/1、strict0（仅bytes案）。两次失败均测试装配错误，未改生产validateBinding。

## 首批22交付与边界

已落四个批准生产文件：Provider领域可选query及能力类型；Nsjail声明 `storage:current/historicalFiles:false/executionState:false` 和四个复制root；Host只读既有owners map，source缺失/owner缺失/owner无方法均undefined，replace后旧source仍查询旧provider；Tracking只在原provider有方法时透传同一个source对象。query不emit、不创建handle、不修改transaction/fork fallback，不增加registry、catch或retry。类型当前描述原current-copy能力，不宣称未来provider统一false。

新增两个distinct case最终均通过，未凑数重跑R1/R2。bytes案第三轮 **1pass/0fail/0cancel/0skip、exit0**，case21.287375ms/总352.764291ms；增加owner案后第四轮bytes仍通过，owner因fixture漏query.sessionId失败（1pass/1fail），strict同时发现该缺参及assert空数组导致never收窄。仅修测试后按 `--test-name-pattern='fork capability queries'` 第五轮owner案 **1pass/0fail/0cancel/0skip、exit0**，case6.048791ms/总347.480333ms；最终整个新入口strict noEmit **exit0**。scoped diff check **exit0**，所有进程已退出。命令/退出值/失败记录见 [validation.json](../../architecture/runtime-review-20261016/D/artifacts/phase3-fork-recovery-20261020/validation.json)，同目录三份旧失败TAP/strict及最终两个证据JSON保留。

已向A交文件/world实际事实并收到其唯一 `ProjectSessionForkResult.recovery` 层形状；D不写A/E DTO。E应只在实际复制commit且能力已知时映射files current；historical files没有checkpoint证明，world明确unavailable，缺方法/owner为unknown reason而非false-success。能力query不是readiness或fork已提交收据。A/B历史/插件真实anchor和E公开层联合映射仍需对应端验收；D不据此关闭P0-22或进入23/24/25。

原四场景适用格：当前复制/卸载/替换的R1/R2阶段2证据原样复用，不重跑；本轮仅验证replacement查询选源owner、current-vs-history差异和zero subprocess fixture效果。初始化失败与cleanup的原R2记录不升格历史checkpoint失败认证；没有历史checkpoint能力时SESSION-04对应能力保持unavailable，不制造历史world。真实Linux/nsjail worker/cgroup、A真实历史点文件恢复、旧发行均未由此验证。源码只新增能力说明和源owner消费，未实施文件回滚或恢复旧lease。

有界任务：P0-22文件/world历史恢复能力；后续23权限、24资源、25执行能力。

唯一writer：src/sandbox/SessionExecutionForks.ts及原D NsjailProvider文件；A文件历史持久层不跨写。原阶段1/2整文件例外优先；新增tests内D-phase3-*仅本组写。本组只写本表，协调写README/acceptance。

首批动作：先给原fork实际复制当前状态与指定历史点的差别，明确可恢复/不可恢复能力；不伪造历史world、不复制lease、不重放effect。已有R1/R2复用，仅补22真正缺口，确定性与Linux分列。

门禁：先从phase-0-work-items的P0-22–25及本组附录登记精确锚点→代码/Port→最小反例→工件。保留历史失败，实际调用get_goal；无未完goal才create本组有界目标，不设预算；旧未完不可假complete，不能恢复/改目标则记原工具结果继续授权工作。新增catch保留等级/关联与原语义。

不新建第二store/registry/history/retry；不安装/部署/提交推送/共享dist/额外provider。先定向验证、对应端复签，阶段0四场景适用格保留但不重复完整全集。缺环境只阻断相关依赖，不标通过。
