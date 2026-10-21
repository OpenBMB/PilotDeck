# 阶段3 B组

状态：首批P0-22已启动，旧goal工具限制照实保留；未验收。

有界任务：P0-22插件state冷恢复/迁移/历史点；后续23 Steer、24 scope、25插件生效。

唯一writer：原B LoopPluginRuntime及插件状态消费文件（编辑前登记精确路径）；不得写E公共协议或A持久层。原阶段1/2整文件例外优先；新增tests内B-phase3-*仅本组写。本组只写本表，协调写README/acceptance。

首批动作：先复现冷state丢失/升级空覆盖，按原snapshot owner提出最小兼容合同并修明确内部缺陷；当前/相邻/未来版本、迁移失败旧值不丢、历史点state双端验证。

门禁：先从phase-0-work-items的P0-22–25及本组附录登记精确锚点→代码/Port→最小反例→工件。保留历史失败，实际调用get_goal；无未完goal才create本组有界目标，不设预算；旧未完不可假complete，不能恢复/改目标则记原工具结果继续授权工作。新增catch保留等级/关联与原语义。

不新建第二store/registry/history/retry；不安装/部署/提交推送/共享dist/额外provider。先定向验证、对应端复签，阶段0四场景适用格保留但不重复完整全集。缺环境只阻断相关依赖，不标通过。

## 首批来源、writer与实际goal

实读阶段2closeout的部分验收/首里程碑未通过，不将阶段3启动提升为历史通过。当前首批只做22，不越过23/24/25门禁。实际get_goal仍objective=`Advance P0-18 memory integration in the specified worktree: trace EdgeClawMemoryProvider through embedded extraction/heartbeat to actual model calls, wire only existing B-owned execution/stream/drain/settle contracts where valid, and document precise minimal parent-execution/CLI signatures for any blocked background path.`、status blocked、tokensUsed1997978、timeUsedSeconds9804、createdAt1792453520、updatedAt1792463324，remainingTokens/completionBudgetReport null。工具无恢复/改目标入口，不假complete/create替代；按当前授权继续。

来源：phase-0-work-items.md:216–224/P0-22、附录`src-b-coverage-106`(:1134)、`src-b-coverage-151`(:1279)、`src-b-coverage-152`(:1284)、`src-b-coverage-154`(:1294)，及71/113/155各自保持局部限制。权威extension-session-contract.zh.md:60–78 STATE01–05、:80–96 SESSION01–05；module-entity-contract.zh.md:633–644旧快照拒绝/显式迁移/失败保留。当前具体缺陷为LoopPluginRuntime.snapshot从{}重建，初始化失败后AgentLoop finally仍写snapshot，导致拒旧版本时空/部分覆盖原恢复值。先以新B专项复现，再仅补初始化未成功时返回原restored副本，不迁就失败删除原值。

首项精确写集：`src/agent/loop/plugins/LoopPluginRuntime.ts` snapshot失败保留；必要消费`src/agent/loop/AgentLoop.ts`（当前先不改）；新增`tests/agent/loop/B-phase3-plugin-state.spec.ts`；本表。公开`plugins/protocol.ts`及sidecar client/server由E原writer，A持久层/历史anchor不跨写。显式迁移可选签名和历史点state候选已交协调/E/A对齐，未擅加公开字段。现有消费链：AgentLoop构造参数pluginState→createLoopComposition→LoopPluginRuntime restored→create({state})→finish/snapshot→AgentLoop.pluginState→snapshotPluginState→sidecar server terminal→client缓存；冷保存/历史点恢复未接，不冒充现有能力。

## 首批内部迁移与失败保留交付

已消费协调README“首批22版本与恢复合同”和E落盘可选`LoopPlugin.state`，未写公共protocol。准确生产写集最终为原B `LoopPluginRuntime.ts`及`AgentLoop.ts`，新增上述B专项：runtime/Loop接收原state各自复制；声明version须正安全整数，原snapshot/迁移返回须JSON数据及有效version；当前版本直接副本，仅相邻旧版可用显式同步migrate，返回须恰目标；未来、非相邻、缺迁移、非法声明/返回在该插件create前拒绝。迁移异常沿原plugin-create catch记录且原Error保留cause；没有新增catch/第二store。无声明旧插件仍自行校验，不能称已有框架迁移。

runtime未完成初始化或signal取消时snapshot返回完整原restored副本；成功snapshot从原restored复制后覆盖实际有效候选，未激活插件和无新snapshot的旧值不被静默删除，显式迁移后无snapshot函数仍保留迁移候选。成功snapshot须匹配声明version。AgentLoop finally仅terminal.type success才尝试发布新state；error/aborted/提前关闭保留原值，snapshot失败沿原warn保留原值与业务结果。原finish/dispose及原主业务执行/异常语义保留。此是本地state候选与缓存，非持久提交或新历史点成功凭据。

最小复现历史：第一次4项1pass/3fail，其中两项夹具误匹配原wrapper message；修为验证wrapper及原cause后，生产未修仍1pass/3fail，直接复现无部分绑定时{}、部分绑定时first v2/count100覆盖且丢second、AgentLoop finally变{}。保留该红结果，不将fixture失配当生产证据。随后最小snapshot修复4/4+strict0，扩展版本合同13/13+strict0；最后补AgentLoop success/error/aborted/snapshot failure四分支与输入副本隔离，最终同一专项 **17pass/0fail/0cancel/0skip、exit0**（node95283，总1888.265292ms，chunk2d6745），不是各轮累计34个distinct。命令`env -u NODE_OPTIONS node --import tsx --test tests/agent/loop/B-phase3-plugin-state.spec.ts`；原插件拒绝诊断及SQLite experimental warning为预期。专项`tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck` **exit0**（chunk92e632）。17项含部分初始化释放一次、当前/相邻/未来/非相邻/缺迁移、非法声明/错目标/非JSON返回、原迁移cause、无额外model/tool（拒绝升级0/0）、成功/失败/取消/快照失败的原结果与state保持。本地模型为in-process fixture，未调用远端provider。

交A/E准确边界：LoopPluginState仍原`plugins/protocol.ts`导出`Record<id,{version,value}>`，E新增只读LoopPluginStateHistory按README锁定version1/sessionId/anchor{entryId,sequence}/state；A唯一解释原确认历史anchor并保存/读取，B不解释Transcript业务版本。不匹配/缺snapshot/晚于cut必须unavailable，不能用较晚state恢复早fork。E已负责原sidecar client缺字段保留与clone。特别是失败/取消或snapshot失败保留的旧state不能因terminal里仍有值就重新绑定新anchor；terminal/state值不是receipt，需A/E给实际候选与确认边界后联合验证。原state保存失败不撤销已确认业务结果，历史点/冷重启/冻结旧发行/外部world恢复当前未由本B专项认证，P0-22与阶段3整体保持开放。

受影响原回归仅`--test-name-pattern='each run gets independent state' tests/agent/loop/loop-plugins.spec.ts` **1/1、exit0**（node95827，总1145.168458ms，chunk4d39a8），正常跨run快照计数0→1→2保持。scoped diff-check exit0、新B专项no-index check无空白诊断（exit1只表示新文件），所有动态/strict进程已收退出。未重复原stage2拒例或全套。

## 本次新候选与兼容缓存分离

按A/E/协调后续对齐，准确内部结果为原`AgentLoopRunResult.pluginStateCandidate?:LoopPluginState`，不是pluginState。E独占wire同名candidate，旧wire pluginState与snapshotPluginState()保留缓存语义；旧peer无candidate必须unavailable，不能从success+旧cache字段或内容相等推fresh。B在每次执行新建returned对象，finally仅已初始化/terminal success/未abort且run.plugins.snapshot完整成功后，给cache及returned.pluginStateCandidate各写独立副本。初始化失败、业务error/aborted、snapshot抛错、提前return均无本次candidate。业务success但snapshot抛错仍success且保留cache，结果严格缺字段；{}是有效空candidate，非缺失。没有用terminal生成提交receipt。

新17项加入candidate存在/缺失及消费副本不污染cache断言后动态 **17/17、exit0**（node96479，总1865.634167ms，chunk3074df）；该轮strict exit2仅assert.deepEqual收窄测试对象后将count对象赋string的夹具错误，改为修改同类型count字段，未改生产或弱化副本隔离断言。A将独占TurnRunnerResult同名/FactoryInput.pluginState恢复输入与commitLoopPluginStateHistory/readLoopPluginStateHistory；确认原本session成功turn_result entry anchor及state metadata保存entry均不晚于cut，B不写A helper。snapshot-failure→新anchor零保存与历史点/冷恢复由A/E后续联合证明，本地B17项不冒充该持久结论。

夹具修正后仅复验四个AgentLoop分支 **4/4、exit0**（node97086，总1668.349917ms，chunk04e47e）；新候选成功分支修改consumer count副本，cache仍原count8，snapshot failure仍严格无candidate。同期strict exit2唯一错误为E在途`agentLoopSidecarClient.ts:236`消费`AgentLoopRuntimeFactoryInput.pluginState`而A类型当时未落盘（TS2339）；已交A/E，未跨写，不将此前strict0冒充当前候选最终strict通过。所有已启动进程已收退出。

A随后交原`AgentLoopRuntimeFactoryInput.pluginState`及`TurnRunnerResult.pluginStateCandidate`实际落盘；B仅重收新专项同一strict依赖闭包，最终 **exit0**（chunk2ee5b3），未重复无变化动态。B内部版本/失败保留及fresh candidate接口首批已交A/E/协调；持久保存、历史点和冷恢复的双端证据仍待对应owner，不结束P0-22或阶段3。最终tracked scoped whitespace exit0、新专项no-index check无诊断；旧goal保持真实blocked，无在跑验证进程。

## P0-23 Steer 消费/ack 定向检查登记

本项仅登记并验证 B 所有的消费链，不写 A 持久层或 E 公共协议。精确生产写集为 `src/agent/turn/TurnSteerDelivery.ts`（保存、投影、ack 与 receipt 绑定）和 `src/agent/modules/steer/HostSteerCommit.ts`（sidecar 确认与授权去重）；消息状态事实仍由原 `src/agent/session/SteerMailbox.ts` 持有。新增测试写集为 `tests/agent/session/B-phase3-steer-ack.spec.ts`，本表为唯一文档写集。

来源与锚点：`docs/plan/phase-0-work-items.md:226–233` P0-23；`docs/architecture/module-entity-contract.zh.md:454–473` 等待/答复/消费与 unknown 合同；`src/agent/modules/steer/README.md:1–18` 保存、`steer_applied`、确认和进程内 receipt 边界。最小反例分两种顺序：ack 在消费前抛出时保留原异常，修复 ack 后只消费一次；ack 在 mailbox 已移除后抛出时保留第一次原异常，重答只返回原 receipt 对应的 `CommitResultUnknownError`，不重复保存、投影、授权或消费。重复确认验证同一 item 的 receipt 和授权身份保持不变；不增加 wait/request/generation 字段，也不声称冷重启恢复旧 Promise 或持久 ack。

本次实际 diff 只有本表和 `tests/agent/session/B-phase3-steer-ack.spec.ts`；三条生产路径是检查范围，`src/agent/turn/TurnSteerDelivery.ts`、`src/agent/modules/steer/HostSteerCommit.ts`、`src/agent/session/SteerMailbox.ts` 均未修改。动态专项 **2/2、exit0**。递归依赖定向 strict 也通过 **exit0**，命令为：`env -u NODE_OPTIONS node_modules/.bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck src/agent/turn/TurnSteerDelivery.ts src/agent/modules/steer/HostSteerCommit.ts src/agent/session/SteerMailbox.ts tests/agent/session/B-phase3-steer-ack.spec.ts`。测试 receipt 是确定性 `confirmation-only` 且 `entries: []` 夹具收据，只证明进程内消费边界，不证明 native 持久 ack 或冷恢复；A 无需持久层改动，P0-23 整体仍由协调核验。

## P0-24 Agent 组合定向登记

本批最初登记的生产路径是检查范围，不代表取得所有文件写权。按协调最新精确裁决，B 实际可编辑生产写集仅 `src/agent/sub/SubagentContinuationManager.ts`、`src/agent/sub/SubagentContinuationPort.ts`；测试为新增 `tests/agent/sub/B-phase3-*`。`src/tool/builtin/subagentContinuation.ts` 的声明与工具调用由 D 唯一写，B 不写；`SubAgentSession.ts`/`SubagentProvider.ts`/`SubagentRuntimeComposition.ts`/`SubagentSessionHost.ts`/`AgentRuntimeDependencies.ts` 保留原 A writer，本批只读。OneShot/Registry 与 E SDK/Gateway/Remote 亦仅检查，不改。

来源：`docs/plan/phase-0-work-items.md:2500–2518` S-STATE/S-CANCEL/S-CAP，`docs/plan/phase-0-work-items.md:681–687` A composition/P0-24 原行，及 `docs/architecture/module-entity-contract.zh.md:479–494` 父子身份、借用资源、取消排空与结果引用。已有 green 只读复用：continuation manager 的显式 child ID 冲突拒绝、per-child FIFO、cold resume、child-first drain/settlement；D 已提供并发取消实际 write/drain/borrowed-resource 证据，本批不重复。

唯一未完接口缺口是重复启动关联：`SubagentStartPortRequest` 只有 label/definition/prompt，`bindSubagentContinuationPort.start` 不携带稳定 child/request/operation 关联，manager 在 child ID 缺省时每次生成新 UUID；相同工具重发因此会得到两个 child/admission。已有显式 child ID 冲突拒绝不能覆盖该入口。续接有稳定 `childSessionId`，但子终态由 `notifySettlement` 以 parent followup 文本发送，当前没有 typed child-result reference/query。两项都需要跨域签名或持久事实裁决，B 不擅造第二 registry/store；本批专项只固定接口事实与准确交接，不宣称远程/workflow或跨重启能力。

新增 `tests/agent/sub/B-phase3-subagent-composition.spec.ts` **1/1、exit0**，只验证 B→E 的真实 Port 形状：重复 `start` 请求没有 request/operation 关联而产生两个独立 admission；`followup` 则按既有 `childSessionId` 绑定。递归依赖定向 strict **exit0**，命令为：`env -u NODE_OPTIONS node_modules/.bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck src/agent/sub/SubAgentSession.ts src/agent/sub/OneShotSubagentPort.ts src/agent/sub/SubagentProvider.ts src/agent/sub/SubagentProviderRegistry.ts src/agent/sub/SubagentContinuationManager.ts src/agent/sub/SubagentContinuationPort.ts src/tool/builtin/subagentContinuation.ts tests/agent/sub/B-phase3-subagent-composition.spec.ts`。本项未修改任何生产文件；A 的 composition/host/dependencies、E 的 SDK/Remote 传输和 D 的并发 drain 证据保持原 owner。具体跨域提案：为 start 增加可选稳定 `requestId`/幂等键，按 exact parent + key + canonical payload 复用原 admission、冲突拒绝；无键保持现有独立启动。子终态需另由 A/E 裁决 typed result reference/query，不能把当前 parent followup 文本升级为持久结果事实。

后续授权实施登记：原 Port→Manager 加 `requestId?:string; requestScope?:{turnId:string;runId?:string;operationId?:string}`，D 从真实 tool context 复制 scope，父身份仅取 Port 的 exact parent。B 在原 Manager 生命周期内保留每个 exact parent 的 scoped start Promise/输入副本；并发首次 await 前发布归属，同键等值复用，冲突拒绝，失败复用原拒绝而非重启，无键仍独立；不认证冷重启原关联。activation 保留最新成功 admission，排空后调用既有 Host.inspect 读 entries，唯一同 child/turn 且内外身份/entryId/sequence 均有效才形成引用，经 parent.followup metadata.subagentResultReference 保存。缺或冲突 unknown，不用 snapshot idle 证明完成；A Host 不改，不新增 inspect 字段或公共 query。专项沿上述 B 文件扩展最小红/绿，不重跑 D drain。

受影响原回归精确追加写集：`tests/agent/sub/SubagentContinuationManager.spec.ts` 的 failed/aborted 通知用例。定向四项首次3/4，唯一失败为旧 fixture 仅 snapshot、Host.inspect 直接抛错却期望持久失败/取消；保留该失败，现补真实形状同 child/turn 的 turn_result，仍断言失败/取消不映射成功，不改生产来兼容 snapshot 充当确认。

### P0-24 本批实际交付

实际生产 diff 仅原 B `SubagentContinuationManager.ts` 和 `SubagentContinuationPort.ts`。前者用 exact parent WeakMap 内的 scoped start 记录保留原 Promise 和独立有效数据副本，key 为 `[turnId,runId,operationId,requestId]`；同键深语义相等复用原 admission 副本、冲突拒绝。provider/host await 前发布归属；原失败拒绝保持，不盲目重新 prepare/create；缺 requestId 保留独立启动。请求 definition/input/config/submit 数据复制，observation/log sink/parent/dependencies/signal 仍原服务引用不复制。记录归原 Manager 进程内生命周期，parent dispose/manager dispose 清理，无磁盘历史或第二调度器；不认证跨重启同关联。

activation 保存初始及 warm/cold followup 实际成功 admission。完成路径先 await 原 handle.dispose，再以原 Host.inspect.entries 核最后 admitted turn 唯一 turn_result；外层和 result 内 session/turn 一致、entryId 非空且 sequence 合法才将真实 success/aborted/error|max_turns 分类为 completed/aborted/failed 并携原坐标。缺/冲突/错 turn/无效坐标/读取故障均 unknown、无引用，新读取 catch 用原 warn+child session，不改业务 receipt 或执行 child。父通知经原 parent.followup 第二参 metadata.subagentResultReference 持久链保存；不是 accepted_input 自由 metadata、父消费 ack、cleanup 成功或新公共 query。真实已确认 success 可与原 dispose AggregateError 并存，不把 cleanup 错误重写子历史。

新增 B 专项最终 **20/20、exit0**（6 个顶层含 14 子案，非 20 个顶层场景；chunk d432d3）。覆盖 keyed 并发/重答/冲突、副本隔离、不同父/key/turn/run/operation、无 key、Port→真实 Manager、prepare/入队失败/prepare 中取消不重启，以及缺 terminal/四种真实类型/错 turn/冲突/身份不符/无 ID/非法序号/IO。受控 Host fixture，非真实 JSONL/远端/provider。首次实现轮 19/19 是同专项子集，最终不累计。原受影响四项首次3/4；只修失败/取消用例 Host fixture 的真实 terminal 后该项 **1/1、exit0**（chunk38909e），未重跑另三项。未做生产回滚式红测，不把旧 fixture 红色当生产新缺陷。

最终递归 strict **exit0**（chunk3ef61b），准确命令：`env -u NODE_OPTIONS node_modules/.bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck src/agent/sub/SubagentContinuationManager.ts src/agent/sub/SubagentContinuationPort.ts tests/agent/sub/B-phase3-subagent-composition.spec.ts tests/agent/sub/SubagentContinuationManager.spec.ts`。生产/原回归 scoped diff-check **exit0**。A/E 已只读复签源码与 A 原 Host→validated child backend、parent agent_turn_enqueued→restore metadata 链，未重跑、不代签 native JSONL continuation；D 原并发 drain 工件只读复签，cleanupGateBlockedBatch=true、fast成功/slow错误、各 writer/handle/sidechain 一次及借用资源保留均沿其范围，不新增动态计数。所有本批验证进程已收退出。

本批实际 get_goal 仍旧 P0-18 blocked，tokensUsed1997978/timeUsedSeconds9804/updatedAt1792463324，remainingTokens/completionBudgetReport=null；不假 complete/新建替代/设预算。A Host/Composition/Dependencies、D builtin 类型和 scope 透传、E SDK/Remote 均无 B 跨写；阶段3/P0-24整体待协调核验，不进入4。

### P0-24 原生入队反例与修复

A 真实链首次在模型调用前失败：B 的 `snapshotStartRequest` 对缺省 submitOptions 仍显式加入 `observation: undefined` 和 `invocationLogSink: undefined`，原 AgentTurnInbox.assertLosslessJson 因非 JSON 值拒绝。B 新增同专项用例 `default start submit options do not acquire undefined transient fields`，修前 **0/1、exit1**（chunk66cdb5）；唯一生产修复是在原 helper 用条件 spread，仅当瞬时引用实际提供时保留原引用，不放宽 Inbox。最终用真实 bindSubagentContinuationPort→Manager→受控 child handle 验证两字段 Object.hasOwn 均为 false，**1/1、exit0**（chunk54ed4a，212.808083ms）。仅 Manager 与该专项递归 strict **exit0**（chunk643d93），scoped diff-check exit0；未重复旧20项或 drain。

A 独占原生补证已只读核对 `docs/architecture/runtime-review-20261016/A/artifacts/phase3-continuation-reference-20261021/validation.json`：其专项 **1/1、strict exit0**，实际 Manager/Host/native child JSONL/官方 stdio sidecar 执行两轮本地 Router model fixture；引用指向实际 followup admission 的唯一原 turn_result entryId/sequence，经原父 Handle→Inbox→Recorder 写 JSONL。fresh reader 与新 Inbox 冷重建相同 input/metadata，重复只读不增加模型调用、entry 或日志 bytes。A 的 maintenance 占 admissionTail 夹具失败及改普通父 submit 持门的历史留在 A 表；B 未重跑或跨写。此证据不包含恢复后父执行、远端模型、Linux sandbox、部署或阶段4验收，也不把引用升级为消费 ack/cleanup 成功/完整 receipt。

### ME490 显式每请求输出与每 run 轮数

按协调最终锁名及阶段2原 writer 裁决，B 追加准确生产写集：`src/agent/runtime/AgentRuntimeConfig.ts` 的 `readonly requestMaxOutputTokens?:number`；`src/agent/loop/model/AgentLoopModelState.ts` 构造 Pick/正安全整数校验/所有路由最终 min；`src/agent/loop/model/AgentLoopRequestPreparation.ts` constructor 第五可选 number 及 requestRouted 所有效果后最终 request 钳制；`src/agent/loop/plugins/createLoopComposition.ts` 传该原配置字段。新增专项 `tests/agent/loop/B-phase3-request-output-cap.spec.ts`，不新增 Builder 公共接口。E 唯一解析 env > SDK > resolved agent 后 min org（org 独立亦设）的显式来源，纯模型 capacity 不设字段；A 原 composition spread 已保该字段，B 不跨写 CLI/composition/descriptor/parser。

ModelState 每次请求对 selected/fallback、attempt/requested/session/restored hard 取该明确 cap 与实际模型更严格值，不能被恢复额度扩大。Preparation 在端口 prepare 和全部 requestRouted 效果之后再 min 显式 cap、最终 request 已有较严 cap、prepared/实际路由模型上限，插件删除额度仍落显式值；之后原 canonical observation 与实际 stream 使用同一 prepared.request。无字段保持原行为，无额外模型发送/重试、无新状态账。新专项首次 **2pass/7fail、exit1**（chunkcb1b21），实际复现 child900/插件900/删除undefined/fallback800 绕过120；首修9/9，补无字段实际发送后新专项10个计数项+原 `model-session-state.spec.ts` 三项合计 **13/13、exit0**（chunk19a6b6，2182.371042ms）。再补非法0/负数/小数/Infinity/unsafe数拒绝的单项 **1/1、exit0**（chunk1e945b）；最终专项共有11个计数项，不把重跑累加。模型为 in-process fixture，minimal/legacy、selected/fallback、插件扩大/删除/更严、模型更严、canonical=send、每案单 prepare/单 stream 已覆盖，真实默认 stdio 最终发送由 E 独占补证。

轮数缺陷来源：OneShot 已将 definition.maxTurns 经 SubAgentSession 传 policy；Continuation 原 start/admit 仅 spread submitOptions，忽略定义上限。B 原 Manager 现从真实 definition.maxTurns 写入 A 已锁 descriptor.definitionMaxTurns（number 或 null），activation 保原快照，初始/warm/cold 每次 child run 与调用 submitOptions.maxTurns 取 min，正安全整数校验；不扣父已消耗 step。cold 只读原 descriptor，undefined 旧未知在 host.resume 前能力拒绝，null 只表示当时无此定义上限，仍受调用 policy；不从当前同名定义猜旧授权。A 唯一写 TranscriptEntry/SubagentDescriptor/Host 的三态保存/读取与装配，本 B 只消费。

初始/warm 真实反例 **0/1、exit1**（chunked8b31，9!=4）→修后1/1；新初始/warm+cold number/null/undefined 定向 **5/5、exit0**（chunk4db116，794.418417ms），含 warm 不被调用者后改 definition 放宽、冷旧缺零 resume/零 admission。追加新 start 无定义 cap 保存 null、较严初始 policy2 保持的同用例 **1/1、exit0**（chunkda71ae）。原 Manager cold fixture 旧缺字段被新边界拒绝 **0/1、exit1**（chunke4108b），仅将本来代表新建已知无定义 cap 的共享 descriptor fixture 加 null，保原业务断言；原冷恢复/父替换 inspection与resume/入队失败/并发 FIFO 五项 **5/5、exit0**（chunkc24a7c，1746.259625ms）。未重跑旧 B20 或 D drain。新专项首 strict exit2 仅 metadata fixture 缺 maxContextTokens 与 tuple spread 类型，修夹具后递归 strict **exit0**（chunk542cfc）；最终包含受影响原回归的 strict 在收，不将历史结果替代最终闭包。

deadline 精确缺口保留：`toolSchedulerAdapter.ts`→`withOperationDeadlineBudget` 把原 execution.operationDeadline 剩余毫秒收紧 context.subagentTimeoutMs，`agent` tool 经 timeoutMs 到 OneShot composeAbortSignal；但 ToolContextBuilder/sidecarToolContext 的 createForkApi 不携原绝对 deadline，HookExecutionIdentity 本身无该字段，continuation builtin 亦未消费 timeout。故不能认证父绝对 deadline 经队列/延迟启动/续接贯通，本次未扩公共 execution 字段或重写该链。累计 tokens/cost 没有树预留能力，显式要求应能力拒绝，未实现总额保证/退款/新 ledger；每请求 output 与每 run maxTurns 通过不代表 ME490 全量或阶段3通过。

最终 B 递归 strict 包含本批五生产路径、新输出专项、新 continuation 专项及受影响原 Manager 回归，**exit0**（chunk9f46ae）；tracked scoped whitespace **exit0**（chunkc7ada9）。所有 B 验证进程已收退出。实际 get_goal 仍上述原 P0-18 blocked、tokensUsed1997978/timeUsedSeconds9804，remainingTokens/completionBudgetReport null；不假完成。E 正在独占验证/修复 sidecar 原配置白名单未携新字段的真实 stdio 反例，该链未由 B in-process green 代签。

E 后续真实 stdio 补证已接并只读复签三生产接缝：`SessionAgentConfigBundle.ts:84–96,168` 从原有效 env > SDK > resolved agent 选显式值，选中值与 org 分别校验正安全整数后 min，org 单独亦设、纯 capacity 不设；保留原 env parseInt/fallback 语义。`agentLoopSidecarClient.ts:1359` 按非 undefined 序列化同名字段；`pilotdeck-agent-loop-default-factory.ts:125–142` 严格校验并装回同名 config，不转成混合 capacity。实读 E 新专项，CLI SDK73→A child.config73→正式 Session/native storage→官方默认 stdio 子进程→宿主 Router.execute 最终 request.maxOutputTokens=73、一次调用断言成立。E 原报告新两项+原 CLI 三项 **5/5、exit0**（session11680），含 factory/两测试入口 strict **exit0**（session88799）；B 只读接收，不重复动态、不合并为 B 测试数。E 表保留误读 maxTokens 夹具失败、修正后 CLI-only1/2 真红、仅 client 后4/5 真红及补 factory 后5/5。此前 stdio 字段丢失缺口按该本地范围补齐；模型 Port 仍 fixture，旧 peer/真实 provider/Linux/累计树预算与绝对 deadline 不由此认证，P0-24/阶段3保持开放。

### ME490 绝对 deadline 本轮实施与证据

后续协调明确要求继续原 deadline 断点并锁定同名 `operationDeadline?:string`，不再仅登记缺口。准确 B 生产写集：`src/agent/tools/ToolContextBuilder.ts` 顶层工具 Context 与 createForkApi 绑定原 input.execution.identity.operationDeadline；`src/agent/modules/capability/executionDeadline.ts` 在原相对 timeout 收紧时保留绝对值、非法拒绝；`src/agent/sub/OneShotSubagentPort.ts` 的绑定输入及实际 fork/background/observer 最早期限、取消 timer；`src/agent/sub/SubagentProvider.ts` 原 SubagentRunRequest 只读可选字段；原 `SubagentContinuationManager.ts`/`SubagentContinuationPort.ts` 消费与入队；新增内部纯 helper `src/agent/sub/SubagentDeadline.ts`，只做 ISO+时区/有限 Date.parse 校验、min、入口冻结 timeout、分段 timer 与清理，不新增 registry/history/ledger。新增 B 专项 `tests/agent/sub/B-phase3-subagent-deadline.spec.ts`；受影响原回归仅改 `tests/agent/modules/capability-tool-port.spec.ts` 一项，从旧引用相等/非法忽略改为绝对字段存在/非法拒绝，保原 timeout 数值断言。D 唯一写工具 Context/ForkApi/continuation request 与四入口条件透传，E 唯一写 sidecarToolContext，A 唯一写 Session 与原 descriptor 类型/parser，本组不跨写。

实际来源仍父 `AgentLoopInput.execution.identity.operationDeadline`，经本地 Builder 或 E 宿主绑定重建送达工具，不从工具 arguments/remote payload 取值，不放进 HookExecutionIdentity。子约束取已有 child 期限、真实父期限与显式 timeout 对应绝对点的更早者；相对 timeout 在 Manager/start/followup 或 background launch 入口固定，排队不滑动延长。嵌套 continuation 还从原 exact parent activation 读其既有期限，直接调用不能绕过已知父约束。OneShot 保原默认相对 timeout 行为，并与 config 中实际配置更严值及绑定父 deadline 取 min；continuation 缺父 deadline/显式 timeout 不造默认期限。新 start descriptor 仅保存首次期限；warm 每次通过原 followup 的 submitOptions.execution.operationDeadline 保存收紧值，cold 只从 validated 同 child descriptor 和原 agent_turn_enqueued 取最早，不采其他 child，不改写首 descriptor、不新增持久入口。旧无 deadline 兼容，非法值拒绝；合法过期历史仍可读，执行前拒绝。

Manager 在入口、锁后、prepare 后、host 后及原 authorizeAdmission 重检；prepare/followup inspect/host 等待接收同绝对期限合并 abort。activation timer 到期调用原 disposeActivation，先取消/排空 handle/descendants 再释放归属和通知；正常释放、rollback、Manager dispose 清 timer/listener。timer 每段不超过 2^31-1，长未来日期不因 Node timeout overflow 立即取消。实际 child execution 必须原类型所需 runId，Manager 用本次 child admission turn 派生新身份（已有明确 child execution 则保留），A Session 用 child session/turn 自己的 runId；不复制工具父 run/operation/idempotency。

新 B 专项最终 **13/13、exit0**（chunk6e4b4d，1785.693834ms）：非法/过期零 prepare/create、缺 deadline 兼容；keyed 重答一次 prepare；warm 不放宽；prepare 超时 abort 后零 create；cold inspect 等待取消零 resume；active deadline 的 dispose gate 未放归属/父通知不释放；cold 从原入队最早恢复并拒过期；真实 Manager warm 收紧→受控 Host 记录原形状入队→cold 同 child 恢复且忽略其他 child；queued admission 过期零新 admission 且等 drain；Builder/scheduler 保绝对值与更短 timeout；长 timer 清理；OneShot 绑定父期限与延后启动拒绝；OneShot provider/sidechain gate 排空后才拒绝；background timeout 在 launch 固定。此是实际 Manager/OneShot 加受控 provider/Host 的本地反例，不是 native warm 端到端或真实远端 provider。前 6/10/12 项各轮是同专项逐步扩展，不累计为额外 distinct。

保留实施失败：首专项 3pass/3cancel（chunkb0041c），timer unref 且测试仅等 Promise 令事件循环结束；改有界观察后6/6、再10/10。原 OneShot 全文件回归首3pass/2cancel（chunkf94a98）进一步证实 unref 改变旧 timeout 存活语义，已移除 unref；其 timeout 子案过、parent_abort 子案因新提前门禁抹原 `parent closed` 原因失败（chunk7dd175），生产改为抛原 abort reason，原受影响 timeout/parent_abort 顶层及两子案最终 **3/3、exit0**（chunk6c135d），未重跑前三个已过案。原 capability 单项首次因旧 reference-equal 断言失败，改断言后因 assert.rejects 未包装同步 throw 再失败；仅修 fixture 后 **1/1、exit0**（chunk462679），未将夹具失败冒称生产基线红。生产未回滚做整轮修前 red；明确原代码断点及新增实际约束断言，不伪造红绿历史。

新 strict 首轮发现 A Session/B Manager 构造 execution 缺必须 runId、B 闭包 TDZ，均已修真实子身份/变量；随后仅新 fixture 缺完整 PermissionContext/AgentRuntimeConfig 两次类型错误，修合法夹具，最终包含本批 B 六原生产入口、B新专项及原 capability 回归的递归 strict **exit0**（chunk815399）。相邻 scoped keyed start/maxTurns/cold 三顶层六计数项 **6/6、exit0**（chunke58c49）；未重跑旧 B20、D drain、usage 或完整全集。tracked scoped whitespace **exit0**（chunkc1d951），全部 B 验证进程退出。

对端只读复签与引用：D 原工具 Context/ForkApi/start/followup 四入口只传实际 context.deadline/timeout，无字段省略、continuation不注默认，新2项+原3项 **5/5、strict0** 按其原 `phase3-subagent-deadline-20261021/validation.json` 接收，不重跑。E `sidecarToolContext.ts:90,150` 两处仅宿主 input.identity 原值，execution/wire原字段已在，E修前1/4→最终 **4/4、strict0** 原范围含官方 stdio model2/tool1，fork/model fixture 不代签实际 child；B实读接线通过。A descriptor ISO严格保值、Session own child identity及原 Inbox→Recorder/native JSONL→fresh Host/Inbox→真实cold Manager拒更严过期/resume0/bytes不变，新 **3/3** 后修dispose测试包装受影响stdio **1/1**、最终 strict0（session88499）按 A.md 接收；不合并为 B 动态，不宣称 RouterExecuteContext 有 deadline。上述分别补齐本地透传、执行与持久事实子义；旧 peer/真实 provider/Linux、累计树 tokens/cost 预留/退款仍单列缺能力，P0-24/阶段3由协调核验，本组不进入4。

D/E 已回交对本 B 最终实现的只读复签：Builder、Port、OneShot/background/observer、Manager start/followup/cold/admit/narrowDeadline 与 helper/scheduler 字段及最早期限一致；E 确认与既有 client execute/factory 原字段一致，无新增 DTO/白名单需求。两组未发现此次接口接线阻断，未重复动态/drain、不合并计数。A 只读持久链核对亦确认 warm 原 followup 必须实际入队成功返回后才可声称 cold 恢复；内存提前收紧但 admission 失败不作为新持久期限事实。最终 scoped diff-check exit0（chunkd688e6），原 goal 状态不变。
