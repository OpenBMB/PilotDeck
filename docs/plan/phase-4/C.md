# 阶段4 C组有界任务

状态：T3非流式Task产物实际内容/usage最终有限复签完成；原“Task.artifacts绕过校验且未进入原持久/finite内容出口”P2已按本文末实际实现与新增证据关闭。当前支持子集为原观察同commit保存、exact refs冷读及finite不可变saved view，不等于外部内容交付。原工具timeline重放P2保持关闭；消息正文/history/streaming消费不由本批证明，官方两端/真实provider等外部缺证及阶段4未完成保留。阶段3限定收口/整体部分验收沿phase-3/closeout保留。

任务：映射ACP/A2A内容与usage到原模型attempt/结算来源；给标准adapter可消费的精确原Port、归属字段及未知值策略，不新增计账或累计预算能力。

本批唯一writer：docs/plan/phase-4/C.md。生产/测试写集为空，先只读原对应文件，不开放搜bug。交付精确路径/符号、现有能力与缺口、真实版本或缺证、建议最小验证及后续writer；需要生产修复交协调锁文件再实施。已有阶段1–3整文件writer优先。

实际调用get_goal并登记原结果；无未完目标才create本组有界目标、不设预算。旧goal不能恢复或改objective则记限制继续本批，不假complete。保留dirty/失败；不重跑旧green，不安装/部署/提交推送、不写shared dist、不调用额外provider、不进5。既有本地/stub/真实传输/provider/Linux/冷恢复/旧发行证据分开。

## 实际goal、版本和本轮范围

实际get_goal返回threadId=`01a1450c-8473-7373-816d-060e675ec0f8`，status=`blocked`，tokensUsed=2308119，timeUsedSeconds=5291，createdAt=1792392446，updatedAt=1792398197；remainingTokens/completionBudgetReport均null。原objective仍为“完成 C 组阶段1 M12–13/P0-15–18 已分配模型事实与统计实现及适用定向验证，配套 P0-28 provider 准备/P0-30 相关裁决。仅在 /Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck 按 docs/plan/phase-1/C.md 逐文件唯一 writer 推进，保留既有 dirty；公共边界先协调，记录实际依赖与未完。保留 API v2、Host Transcript/ContextStore owner、unknown、实际 drain/单次终态，不建第二权威 store/registry/retry/history。仅所有已分配实现与适用验证完成才 complete，局部PASS/文档/依赖不代表完成；不启动阶段2/联合验收/开放搜bug，不写共享dist、不提交推送部署，完成后停止。”工具无resume/修改objective参数；未假complete、未另create，按最新阶段4授权继续本批文档工作。

实际checkout=`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，branch=`standalone_alpha1_clean_1009`，HEAD=`7e491d138400f6da9516d8dbaf35bc51faad9c52`。仅本表写入，生产/测试写集空，保留全部已有dirty。已读phase4 README/C/acceptance、phase3 closeout、下列准确合同及现有Port；未跑测试/构建/provider或安装。

版本事实：ACP合同`acp-integration-contract.zh.md:7`仅记2026-10-16在线基线`protocolVersion:1`，没有冻结规范提交或实际client发行；不能当本轮重新核过官方。A2A的ME:403/433–451是语义草案，没有标准协议版本。当前`src/agent/modules/protocol.ts:9`的`MODULE_PROTOCOL_VERSION="2.0"`、Loop Plugin API v2、根package 0.1.0、SDK 0.1.0-alpha.0均不是ACP/A2A版本。对根package、SDK package和pnpm-lock的精确常见标准包名前缀查询无声明命中，仅作这三文件旁证，不证明全机没client。实际标准版本、schema与可用client/peer仍归E冻结；C不重复E依赖盘点，不安装替代品。

## 原领域Port与来源

E首批交接只读复签：本轮已实读phase-4/E.md §2–6，E已提供ACP stable v1候选`@agentclientprotocol/sdk@2.0.0`、固定commit `c2b1a8633745dd859a2732b4e17d5ed61e869bb6`的README/schema；A2A spec v1.0.0固定commit `173695755607e884aa9acf8ce4feed90e32727a1`、协商值`1.0`及`@a2a-js/sdk@1.3.0`固定commit `29417a5bb4038f804f310ce4fffd267a9375aa90`的来源链接。此为E原owner网络读取结果，C仅核其表内来源/版本区分，未另取远端原件、未安装执行；标准版本候选已交协调，不再把“E尚未给版本来源”当当前缺口。真实client/peer互通仍未证。E采用本表两个纯投影路径，尚未创建/锁写；Gateway prepareSession+strict MCP六E文件/D discoverTools小批依原owner，不要求C模型生产变化。以下首批版本段保留为交接前历史事实，当前以本段为准。

E纠正的drain限制同时采用：其§3行19/24区分正常submit pump/completeSubmit清理与timeout分支异步close+pump。完整消费iterator和await update队列是必要条件，但timeout路径下iterator结束、volatile fence或abortTurn void都不能普遍证明实际资源排空；需原B/E/D/A事实确认，否则应用错误/unknown，不能cancelled。下表“终态后完整drain”只在实际已确认路径适用，不代签未核timeout清理。max_turns→max_turn_requests仍待B确认模型请求次数语义，不单凭同名直接开放。

| 原符号/准确路径 | 可给标准adapter消费的事实与边界 |
| --- | --- |
| `Gateway.submitTurn`、`GatewayEvent`，`src/gateway/protocol/types.ts:157/567/1510`；E `GatewayAgentEventProjector.project/mapModelEvent/mapTurnCompleted`，`src/gateway/client/GatewayAgentEventProjector.ts:37/527/564` | 标准入口复用Gateway，不直接创建模型Loop。assistant_text_delta、assistant_thinking_delta、assistant_block带原blockId/timeline/runId时按其身份转换；block可能是同一stream最终快照，不再追加一份相同delta；相同文本不是去重键。subagent_text_delta/agent_status有独立子来源，不能变父最终答复。tool preview不是完整参数、完整diff或执行收据。 |
| `CanonicalMessage/CanonicalContentBlock/CanonicalModelEvent/CanonicalUsage`，`src/model/protocol/canonical.ts:134/145/178/276–314`；`snapshotCanonicalModelRequest`，`src/model/protocol/clone.ts:64` | C拥有模型领域事实，标准Part/ContentBlock由E边界转换，不改Canonical union。转换前复制数据；原blockId、timeline、toolCallId、metadata.moduleId/model是已知来源，不冒充远端task/artifact身份。原cloneMessage只复制content且raw/metadata可能借用；A2A若改metadata应structuredClone协议数据，不能把浅副本称完全隔离。仅request snapshot现有实现是structuredClone+freeze。 |
| `ModelExecutionContext/ModelInvokerPort`，`src/agent/modules/protocol.ts:476–534` | host model调用原sessionId/turnId/runId/operationId/invocationId及deadline/signal，prepare→stream→settle。不是ACP/A2A发送Port，也不能用JSON-RPC id或远端taskId替代invocation/attemptId。标准adapter不为了查询/重接调用prepare/stream。 |
| `ModelInvocationIdentity/Accounting/SettlementPort`，`src/model/protocol/accounting.ts:4–44`；C `withInvocationAccounting`，`src/agent/modules/llm/accountingModelInvokerPort.ts:35/53/151–251`；C `createRouterModelInvokerPort`，`src/agent/modules/llm/routerModelInvokerAdapter.ts:57/168` | 结算按原五字段读，attempts含attemptId/provider/model/status/usage/usageSource/costUsd/costSource；knownCostUsd只为已知subtotal，completeness缺失是unknown。原iterator.return及后续清理被等待后再settle；settle只读关闭snapshot。adapter禁止对转发内容、远端费用metadata或重接响应另造native attempt、再stats.observe。snapshot/delta只在原模型producer/consumer协商并带真实attemptId时聚合，不能给无该能力的A2A task硬套模型usage事件。 |
| A原 `AgentSessionRuntimeBundle` nativeSettlementPort，`src/agent/session/AgentSessionRuntimeBundle.ts:202–208`；`AgentTranscriptWriter.queryInvocationAccounting`，`src/session/transcript/TranscriptWriter.ts:75` | 原record/query由A EventRecorder/Transcript确认。外部suppliedModelPort没有该native写入能力时不伪造可查；`queryInvocationAccounting`可缺，返回unknown不能触发重发。标准公共Gateway没有按invocation五字段公开查询Port，若adapter确需它由E/A锁精确只读接线，不能直接从stats反查生成收据。 |
| `Gateway.usageSnapshot/modelUsageSnapshot`，`src/gateway/protocol/types.ts:400–464/1558–1559`；C `createModelStatsEntitySource`，`src/router/stats/ModelStatsEntitySource.ts:11–80` | session/project聚合及来源/完整性可用于明确scope的展示；不是本次task精确账单。公开requests不含完整五字段/attempt identity，不用前后差值在并发下归属task。EntitySource始终incomplete，明列model_stats_not_invocation_history、operation_mapping_unavailable、trace_mapping_unavailable；不能据它证明外部任务完成或完整历史。 |
| `AgentTurnResult`，`src/agent/protocol/result.ts:10–34`；Gateway终态，`src/gateway/protocol/types.ts:777–786`；`InProcessGateway.submitTurn`，`src/gateway/client/InProcessGateway.ts:1657/1759–1789` | 已有resultType/finishReason/errors及usage，终态先defer，再等pump清理/持久append及队列结束。adapter须完整drain iterator并处理最后error，不能见第一个turn_completed立即答成功；abortTurn Promise<void>也不是drain证明。旧缺resultType保unknown能力边界。模型message_end仅单响应结束，不是turn/外部task完成。 |

## ACP十一类逐条映射与最小门禁

来源是phase0 `src-c-acp-acceptance-gaps-14`至`-24`（1805–1857），ACP合同对应原行；历史“不满足/证据不足”不因现有Port而改判互通成功。

| 精确条款/来源 | C提供/缺口 | 实现后最小验证与拟定writer |
| --- | --- | --- |
| ACP:11–13/36–37/130，原C行14 initialize | 领域model preparedUsageModes与Module v2只证明内部能力，不能变ACP promptCapabilities或protocolVersion | E真实标准client协商实际冻结版本，未ready零submit/model；E唯一dispatcher/CLI writer |
| ACP:20/26/38/131，行15 new | C不创建session、不从JSON-RPC id生成模型身份；new本身零模型请求 | A/E原session Port成功/回滚，E adapter调用边核零send |
| ACP:21/40/67–69/123/132–133/139，行16 prompt | text保序；resource_link是显式引用文本，不读取URL/冒trustedContext；未启用媒体整次拒绝，不能先发文本 | E input mapper加真实Gateway：一个prompt一次submit；不支持内容零model；模型多step不能误判多次prompt |
| ACP:23/42/70–80/132，行17 update | 消费上表Gateway已公开text/thinking范围；block/delta、tool/子来源按真实身份，timeline可缺，不猜完整性 | E projector最小案：相同文本两块保留、同block最终快照不双显、子报告不冒父、gap报错；C只读核来源 |
| ACP:22/43/77/84–88/135，行18 permission | C模型/usage不授予权限，也不因拒工具直接结束整turn；等待期间没有凭空新attempt | D/E原审批选项与真实host消费，允许/拒绝/迟答保原模型继续政策；C仅核既有结算身份，不新增provider |
| ACP:28/41/88/111/134，行19 cancel | 原iterator关闭/settle可复用，但adapter仍须等完整submit drain及D工具/A持久确认 | E notification零response、原prompt至drain后单response；C账保已发生attempt和unknown，abort ack不当cancelled成功 |
| ACP:26/28/59/112–117/136，行20 failed/unknown | Gateway error/result_unknown及原五字段query，断连/流结束不能重发或补end_turn | E只重查原run/cursor，A原query不执行；C核未知账不清零/重复observe |
| ACP:39/50/59/137，行21 load/resume | `readSessionMessages`/runGet/runEvents是A/E原query；C settlement query只读；活跃旧run不可凭消息历史恢复 | E/A历史投影不submit/prepare/stream/observe；缺可恢复范围明确拒绝 |
| ACP:24/94–100/126/138，行22 MCP | 固定schema后模型请求才可执行；C不复制MCP registry或关闭共享连接 | D/E session隔离和失败回滚，C只核调用使用已就绪schema；不用模型mock冒充MCP标准互通 |
| ACP:45–59/139，行23 optional | Canonical有image/audio/pdf不等ACP已支持物化；Module model capability也非editor fs/terminal授权 | E默认不公布未证media/client执行；整输入拒绝零send；D实际执行能力单列 |
| ACP:19/28/140，行24 dispose | C stream finally settle/lease drain只是一部分；connection close不代表模型/工具/任务释放 | E root stop→drain→dispose，A/D各原owner确认；C核账来源与晚回调不造新attempt |

终态精确限制（ACP:104–117）：Gateway projector.mapModelEvent当前只投text/thinking，未公开原CanonicalFinishReason.length/content_filter；AgentTurnResult也没有专用“token上限/agent refusal”分类。因此不能拿停止文本、usage达到cap、单工具拒绝或模型length/content_filter直接补`max_tokens/refusal`。已知`max_turns`可提议映射max_turn_requests，success/completed仅在完整drain且无后续unknown/error时映射end_turn；取消还要区分客户端请求与宿主timeout。其余先应用错误/unknown。需要扩大标准stopReason覆盖时由E先提出确切宿主事实及A/B/C原owner接线，不为凑五种枚举先改结果协议。此为适配能力限制，不是本轮定位的C算法缺陷。

## A2A-T1–T5映射与usage政策

准确来源：P0-27:263–269、phase0 `src-e-coverage-50`至`-54`（2255–2278）、ME:433–451；C协作只承内容/usage，不接管E远端task/card或A/B委派。

| 原条款 | 可复用Port/现行缺口 | 最小验证与拟定writer |
| --- | --- | --- |
| T1，ME435–443 | C模型provider registry/capabilities只描述模型，不是AgentCard/skills/endpoint/scope；标准A2A协议和client/peer未冻结 | E card/activation唯一writer核实际版本/缺能力拒绝；C没有需新增模型registry的修改 |
| T2，ME437/444 | 原ModelExecutionContext五字段、A原operation/委派身份可被关联，不能当远端contextId/taskId；当前无A2A身份映射Port | E adapter在原本地操作边保存remote endpoint/context/task及最近确认来源；A/B提供原operation owner。同context多task、同task多本地调用，禁止字符串推断 |
| T3，ME439/445，原E52 | 复用Canonical内容数据但不改其union；远端text/media/artifact先复制转换并保task/message/artifact/part来源与增量语义。当前无A2A Part→Canonical mapper；远端产物不能因长得像文本就标父model生成 | E内容转换器唯一writer；最小冻结输入前后相等、text/结构化data/未知media明确处理、artifact append/last标记按冻结标准核、重复/断线不双显示；未支持类型明确失败，不静默丢块 |
| T4，ME439/444–446，原E53 | A2A不是ModelInvokerPort，远端task query/cancel/wait必须由原远端事实确认；C内部安全transport retry政策不外推成A2A重发许可。INPUT_REQUIRED/AUTH_REQUIRED也不能变本地completed | E/A/B锁每个逻辑发送唯一retry owner；发送结果未知只query原task，不新task重放；cancel需远端确认，C不伪造cancelled model attempt；成本/usage如标准没有声明则unavailable |
| T5，ME448–450，原E54 | C原model provider generation/drain不证明A2A endpoint replacement/远端任务释放；现有registry不可当第二task registry | E adapter新绑定与在途映射按原owner生命周期，旧task保原endpoint；验证本地drain与远端终态分列，缺peer能力只阻断相关格 |

usage明确政策：远端A2A task是agent任务，不因其返回token/cost metadata就成为本地模型attempt。现有CanonicalUsage/attempt账仅描述真实模型调用；adapter若展示远端统计，应由E冻结标准字段/扩展命名空间并显式remote source、task scope、计量模式及未知完整性，**不调用C observeModelAttempt/stats.observe、不创建假attempt、不并入本地父turn usage**。若远端peer未声明usage，则unavailable，不能按正文长度估算后标provider；零是已报告数值，缺值不是零。标准没有usage字段时不为此新增C协议。相同任务多次query/stream重连只是同事实引用；树汇总也不把report再计量。阶段3三调用1/1只证明原本地不重账，不证明A2A计量或树预算；树累计tokens/cost保证继续unavailable。

## 交协调锁定的最小实施建议

本批未发现必须改C原生产文件才能完成最小text纵向链的缺陷。优先由E统一新adapter，拟定精确纯投影路径为 `src/adapters/acp/GatewayAcpContentProjector.ts`、`src/adapters/a2a/A2AContentMapper.ts`，对应E专项 `tests/adapters/acp/E-phase4-content-projection.spec.ts`、`tests/adapters/a2a/E-phase4-content-mapping.spec.ts`；**这些仅为待E/协调确认路径，尚未创建/授权写入，不与E最终目录竞争。** dispatcher/stdio/卡片/task映射/公共标准类型路径由E统一提案，C不自建平行adapter。

最小依赖：E冻结实际标准schema/client版本及其text/增量/optional字段；A/B确认结果/query与唯一retry；D确认permission/resource。若原Gateway不足以提供确切stopReason或per-invocation查询，先限定能力，再由协调锁E Gateway projector/types及A结算接线，C仅在出现准确模型事实缺陷时登记对应原文件。没有冻结标准或原事实不以新增mock/第二store补齐。

后续C验证拟定但本轮未运行：在E真实标准client/peer最小纵向链工件上只读核内容源、原run与原模型settlement/attempt关联、未知计量保留、取消drain后原账、重复query零send/零observe；已有同输入green复用不重跑。由E adapter测标准互通，C不把原native/test fixture当协议验收。所有历史失败、真实provider/Linux/冻结旧发行缺证保留，不进入阶段5。

本轮收尾：再次实际get_goal与上述原结果一致，未修改goal状态。新增本表执行`git diff --check --no-index /dev/null docs/plan/phase-4/C.md`无whitespace诊断（exit1仅表示新增内容差异，不记作exit0）。没有动态测试、strict、安装、构建、provider或其他组文档修改；生产/测试写集仍为空。

## 02:30锁后 ACP纯内容投影只读复签

本次以E补timeline-only offset后的最新两文件为准：实读`src/adapters/acp/GatewayAcpContentProjector.ts:1–157`与`tests/adapters/acp/E-phase4-content-projection.spec.ts:1–149`，并核原timeline生产/透传及ACP合同:80。前述“尚未创建/授权”的ACP路径提案仅为锁前历史；这两个文件当前唯一writer为E，C只写本表，不改生产/测试、不重跑green、不接终态或cleanup。

限定通过的内容/usage边界：projectAcpPrompt:22–45只从输入text/reference构造全新文本与Canonical块，顺序和分隔显式；引用不读取URI，坏结构/不支持媒体整次返回失败，无部分message。projectGatewayContent:78–120只消费Gateway公开的父text/thinking，按run/block或真实timeline身份处理文本，不按相同文本去重；timeline-only流的key:83–85及offset:108–111已补，专项:69–74有反例。tool ID:52–54按run+toolCallId编码；工具:127–142只沿原字段，预览显式标注，fullText不读path，progress/finished各自保留事实。子来源/permission/媒体/path-only明确unmappable。type-only imports及整个函数无submit/model/tool/observe/持久写，返回不含usage/stopReason；turn_completed/error在:152–153报告超出内容投影，不从拒绝正文、usage或unknown补终态。此为单批纯投影边界复签，不证明实际adapter零send、资源drain或标准互通。

| 局部缺口 | 精确触发与最小反例 | 交E最小处理 |
| --- | --- | --- |
| **P2：带真实timeline的工具事件未参与重放去重/冲突检查**，`GatewayAcpContentProjector.ts:127–140` | `seen`仅在助手分支:86–94使用。令`e={type:"tool_call_started",runId:"r",toolCallId:"t",name:"shell",argsPreview:"a",timeline:{version:1,turnId:"r",id:"tool:t",order:0,revision:1}}`；静态沿`projectGatewayContent([e, structuredClone(e)])`可见:131两次push相同toolCallId且unmappable为空；第二项仅将argsPreview改为`"b"`也两次输出，不报告同身份冲突。tool_call_finished:135–138同样绕过检查。该问题不依赖旧事件缺timeline，不被“无timeline旧事件不承诺replay去重”排除。 | 仅对具有真实timeline身份的工具事件应用同批精确replay去重/冲突报告，并补工具start/finished的重复与冲突反例。保留无身份progress的合法重复，不按文本去重。C未代改E文件。 |

工具身份确有原来源：`src/agent/stream/TurnTimeline.ts:81–85`为tool call/result分配位置，`src/gateway/client/GatewayAgentEventProjector.ts:37–46`透传event.timeline、:124–131透传call.timeline。因此不是要求新增宿主序号；ACP合同:80已有按宿主事件身份去重约束。当前专项工具段:100–120没有timeline重放/冲突断言，文本重放段:56–75不能覆盖这个分支。上述反例为静态控制流推演，本次未动态执行。

验证证据仅复用E回交及E.md §8：增量后同专项9/9 exit0（chunk85c234），首轮strict0 session35277；最新实读E.md已登记最终strict session37581收集exit0，更新此前“在途”状态。C未poll这些session、未重跑或独立见证exit，不将两轮同9例相加。该绿结果不覆盖上述缺口；工具replay项待E修复回交后再局部只读复签，内容/usage安全边界不升级为阶段4整体通过。

### 工具replay P2修后代码复签

上述P2表和行号保留为修前快照；当前结论以本段为准。已实读最新投影器:1–161和专项:1–158。`GatewayAcpContentProjector.ts:69/79–89`将seen改为本次调用内的`Map<string, GatewayEvent>`，用run/type/timeline turnId/id/revision组成身份；exact replay跳过，同身份不同事件通过`node:util.isDeepStrictEqual`报告冲突并跳过，不因普通对象字段插入顺序不同误报。助手:98及四类工具共同分支:126–131均调用同一guard，工具在任何push前检查；因此原start与finished重复/冲突路径均已修复，**原P2代码修复复签通过，本轮未发现新增局部阻断**。无timeline时helper返回false，仍保留合法重复，不按文本去重；seen不跨调用存活，无新业务store。

新增专项:122–129直接断言tool_call_started exact两次只出一条、同身份改name报告一个冲突；finished/progress/detail经过同一guard属代码复签，当前没有各自独立replay动态断言，不扩大所列覆盖。prompt/usage/stopReason/副作用边界沿原结论；当前新增运行时依赖仅node:util纯比较，旧段“type-only imports”描述仅适用修前快照。E本次通知将只跑受影响timeline/工具反例与strict，当前尚未回交结果；此前9/9与session37581 strict0均为修前证据，不代作修后通过。C未运行测试、strict或poll E进程，仅更新本表；标准client、transport、drain及阶段4整体仍未验收。

修后验证最终回交：E已收集`--test-name-pattern='timeline replay'`实际assistant与新tool两用例2/2 exit0（chunk66401d），最终递归strict exit0（session41515）。C再次只读核:79–89的isReplay及工具共用调用:130–131保持上述修复，结合E修后验证，**关闭该P2**。当前共10个不同case，证据是旧9例全跑及修后受影响2例复跑，不称最终全10重跑，不合计为11例。exit0来自E实际进程回交，C未独立执行或poll；本次文档no-index diffcheck无whitespace诊断、exit1表示新增差异。前段“尚未回交”是修复刚到时记录，由本段替代。

## 03:00增量cursor内容/usage限定复签

实读最新`GatewayAcpContentProjector.ts:1–179`、`AcpGatewayAdapter.ts:89–146`的prompt/cursor消费边及`E-phase4-gateway-adapter.spec.ts:133–144`增量反例；旧02:30“状态仅存单批”的描述保留为历史，当前支持调用方可选cursor。只读结论：**本增量内容/usage范围未发现局部阻断**，原工具replay P2保持关闭；C仍只改本表，无生产/测试写入，不代签adapter其余生命周期或标准互通。

| 复核点 | 当前事实及适用边界 |
| --- | --- |
| 容量与耗尽 | createGatewayContentProjectionState:58–65默认8192事件、4*1024*1024字符，limits复制并校验为正safe integer。:82–90按每次到达事件累计计数及`JSON.stringify(event).length`，exact replay也计容量；上限等值允许，超限置exhausted、清streams/seen/anonymousStreams/snapshotScopes并报告issue，后续非空调用在投影前报capacity。此为累计JSON UTF-16 code unit长度限制，不是UTF-8字节或堆内存精确上限；无保留事件数组，但有预算内的事件克隆与流文本。批内超限前updates仍可能返回，调用方须先处理issues；adapter:124–127先拒绝有issue的投影，不发送该次updates。 |
| 身份、顺序和隔离 | :91–100仍按真实run/type/timeline turnId/id/revision查重，seen存structuredClone，不借用调用方后续可改事件；助手:111、四工具:149共用guard。:107匿名scope按到达顺序加入，:112–120在匿名delta先于snapshot、snapshot先于匿名delta两方向显式报告歧义；已识别block的快照/offset检查保留。无timeline仍不承诺replay去重，容量与scope状态不构成完整性证明。 |
| prompt内接线 | adapter execute:105每次新建cursor，:123在同一submit迭代内跨事件复用，没有在binding存cursor或保存事件数组。prompt:97–100只保active promise、finally清active；execute结束后cursor随局部作用域释放，不是显式clear/finally资源清理，不能据此证明宿主资源drain。按当前默认限制，每个活跃prompt独立有界，不是整个连接共享的总内存预算。 |
| 内容与usage | prompt输入转换边界未变；projector:168–175不从usage/turn_completed/error推导终态，无新增模型调用、observe或结算写。adapter:112–120单独保原terminal/error事实，:141–145只在消费结束且无problem、唯一匹配run的success/completed且无errors时返回end_turn；不读usage、不按正文推refusal/max_tokens，不因投影器空updates/耗尽生成成功。此处仅核事实来源与投影错误门禁，不扩签timeout/cancel或所有宿主drain路径。 |

证据分层：E本次回交称状态重构后旧投影专项全10/10 exit0，更新前批“未全10重跑”的历史状态；该10例结果归E实际执行，C未重跑/独立poll，本次回交未附chunk/session，未自行补编号。增量cursor反例在adapter测试首轮通过按E回交登记；实读断言覆盖跨调用offset、exact replay、maxEvents超限清seen/streams及后续零updates，未直接断言maxChars、seen克隆后原输入变更、匿名/snapshot双向新分支或每prompt隔离，不扩大动态覆盖。03:00新递归strict结果尚未在本次回交提供，旧session41515 strict0不当本批strict。真实标准client/provider/transport及全生命周期验收继续分列未证；C仅执行本表whitespace检查，不重跑专项。

03:00最终验证补交（替代前段缺编号/strict待交状态）：E已收集双专项入口递归strict早前session37988 exit0，增量后最终session4514/chunk5351b7 exit0，交接确认无活动exec。投影专项全10/10 exit0对应chunkf6ffd4，单独登记。adapter首轮7例为6pass/1fail，real fixture修后仅定向1/1；另unknown定向1/1，A输入快照/dispose两新例2/2。保留首轮失败及修后定向边界，不改写成adapter最终全量重跑、不相加为新一轮总通过数；A两新例仅登记E执行交接，C本轮未读其新增断言，不追加相应代码复签。上述exit均来自E原进程退出回交，C未独立执行、读取进程输出或poll；不重复测试，内容/usage限定复签与标准互通/drain缺证边界不变。

## 05:00 A2A纯内容mapper限定复签

按README:143–145锁定范围，实读`src/adapters/a2a/A2AContentMapper.ts:1–117`及`tests/adapters/a2a/E-phase4-content-mapping.spec.ts:1–86`，C唯一写集仍为本表。结论：**本批内容/usage范围未发现具体P问题，限定复签通过**。前述“A2A mapper尚未创建”仅为锁前历史，当前已有纯转换；send/query/cancel、持久consumer与授权scope仍未开放，不提升为A2A互通或阶段4整体通过。

本轮另只读取得固定spec `173695755607e884aa9acf8ce4feed90e32727a1/specification/a2a.proto`、固定SDK `29417a5bb4038f804f310ce4fffd267a9375aa90/src/types/pb/a2a.ts`及`src/types/protojson.ts`正文（curl -fsSL均成功exit0），不是仅复述E来源。proto Part只有text/raw/url/data oneof及metadata/filename/media_type，没有part ID；SDK对象的content.$case与ProtoJSON的平铺text/url不同，codec toJSON输出camelCase、角色名及省略false flags。mapper明确只接受1.0 camelCase ProtoJSON支持子集，不宣称覆盖SDK对象、0.3、所有ProtoJSON别名/枚举表示或宽容解码。

| 复核项 | 精确代码与边界 |
| --- | --- |
| 内容与整体失败 | content:43–68保原parts顺序及相同文本，每块创建新Canonical text；text/url严格oneof，raw/data、多oneof、kind/content旧形态、不支持内容整次返回false，无部分value。URL:60–62仅生成显式Remote resource reference，不读取宿主文件或网络，不物化media、不标trustedContext。filename/mediaType独立保在parts来源，不造图片/附件。 |
| 真来源与副本 | mapA2AMessage:76–90保messageId、可选context/task/referenceTaskIds；ROLE_AGENT按proto要求context，direct user无task时不造task。mapA2AArtifactUpdate:99–116要求真实task/context/artifact身份。parts:64–66只保本条内index与内容种类，不造part ID，index不当跨chunk身份。envelope:29–40及json:18–26校验JSON metadata后structuredClone，extensions/referenceTaskIds另复制；Canonical不混入远端metadata或本地attempt来源。 |
| 增量与usage | artifact:103–113只接受boolean，缺省append/lastChunk为false，保本条artifact及事件metadata，未merge或缓存；lastChunk仅产物chunk标志，不推task终态/完整流/receipt。content:68恒定usage unavailable，即使metadata含tokens/cost也只作远端metadata副本，不估算/累计/补零，不创建native attempt或调用stats.observe。重复调用仍为相同事实转换，不承担消费去重；未来consumer须按原来源处理重放与合并。 |
| 无业务副作用 | 唯一import为CanonicalMessage类型，无send/query/cancel/model/tool/observe/持久写；局部blocks/parts及JSON祖先集合仅单次存活，无历史/store/registry/consumer/scope决策。Canonical assistant角色只是转换的内容形态，来源另在source，未接线成父助手最终答复。 |

专项实读覆盖6个不同case：顺序/引用/身份/冻结输入、direct user与metadata usage unavailable、unsupported整批失败、缺身份/坏role、artifact flags不merge/不终态、artifact/part metadata隔离及非法JSON拒绝。结果仅按E原进程回交登记：首6/6 exit0 chunkc4d2cf、递归strict exit0 chunk05a706；C未代跑、未poll或独立见证exit。eventMetadata/extensions的各独立修改路径及真实SDK/wire往返不扩大为专项动态覆盖；纯fixture不证明远端peer、标准transport、scope或持久consumer。仅本表whitespace检查，无生产/测试修改、安装、提交、推送或部署。

## 09:32 最终内容/usage条款与日志复核

按README:299–305，仅核既有内容链和C writer清单，未开放搜bug。实际再次get_goal仍为threadId `01a1450c-8473-7373-816d-060e675ec0f8`、旧阶段1objective、blocked、tokensUsed2308119/timeUsedSeconds5291/updatedAt1792398197，remainingTokens/completionBudgetReport为null；工具仍无resume/改objective接口，未假complete或新建目标，继续本次明确授权，未改模型。工作目录仍为本表所记clean_1009 checkout，保留全部shared dirty。

| 权威原条款 | 实际符号及已有原出口 | 当前状态/未完边界 |
| --- | --- | --- |
| ACP合同:67–80、104–117；P0-26内容/usage | `GatewayAcpContentProjector.projectAcpPrompt:23`、`projectGatewayContent:73`；最终`AcpGatewayAdapter:253–293`先核unmappable、await update，终态另核原terminal/取消确认。原投影10/10 f6ffd4及双入口strict5351b7、历史工具P2修后2/2已登记，不重跑。 | 已实现支持子集；无usage→stopReason、正文→refusal、工具deny→整turn成功推断。媒体/无法映射内容显式拒绝，max_tokens/refusal/max_turn_requests未接确切宿主事实不补枚举；完整ACP十一类及官方client由E逐条表判定，C不代签。 |
| ME:439/445/450、A2A-T3；不可变内容及真来源 | `A2AContentMapper.content:43–68/mapA2AMessage:72/mapA2AArtifactUpdate:94`，原6/6 c4d2cf、strict05a706。`A2AClientAdapter:306/382`仅用mapA2AMessage的ok校验followup/direct message，`:310/385`返回原message快照；`:103`复制冻结最终outcome。 | 纯mapper已实现text/URL引用/真实来源/metadata副本；raw/data和旧形态显式不支持。**不是Canonical内容贯通链**：adapter没有消费mapped.value，finite只接身份/状态事实。task响应的artifacts/history/status.message仅在原task快照中返回，未声明已转换或持久消费内容。 |
| ME:437/444–446、486；远端状态与内容/本地保存分别确认 | `SessionA2AOperation:39–67`四操作原append后把source refs与localRelease交finite；`OneShotSubagentPort.consumeA2AObservation:71–124`经A `loadA2AObservationFacts:629`读完整事实，waiting/message/unknown先返，terminal才await `consumeA2ATerminal:701`。Factory:389–391注入真实原OneShot receiver。 | 状态事实本地链已实现并限定收取；不是远端产物落父答复/普通report。原测试B:102–160及E host:116–159/194–215断言等待/message零消费、源/释放未知分离、原四terminal单消费及零subagent_completed；未以terminal_consumed冒任意hook exactly-once。 |
| ME:357/490/494及原C usage政策；缺值不造账 | mapper:68 `availability:unavailable`；`SubagentProvider.A2AFiniteFacts:26–40`、OneShot:72–76恒定`kind:unavailable`；adapter保原task/message metadata但无observe或模型attempt；host helper无usage换算。 | 已实现未知值隔离，整个所审链未把remote token/cost metadata、重复query/恢复计作native usage，也未造SubagentReport的usage/turns/duration。树累计预算仍unavailable；真实provider账及父子原native证据仅沿原阶段3范围，不升级为远端计量验收。 |
| ME:439/445/450正常产物归属与增量 | 定点查当前A2A目录及host helper：`mapA2AArtifactUpdate`仅定义，无生产调用方；finite类型不含Canonical/产物内容，A原消费事件仅保存consumer/target/source/confirmation。 | **未实现，非仅外部缺证**：任务产物/流增量到内容consumer、消息正文的持久归属/交付尚未接线；已保存身份/状态不等内容保存。不据此重开已关闭局部P2，也不宣布完整T3通过。 |
| ME:435/448/450及阶段4验收 | acceptance:75–81限定原Registry→Factory→handle.a2a、native/受控localhost四操作；E7 distinct分批（末e99c36/strict656824），A15 distinct按6+6+2+1及strict91571f，原退出由协调/A/E表收取。 | 本轮只沿内容/usage实读源码和指定断言，不重做A/B/D生命周期认证。官方ACP client/A2A peer、真实provider、SDK/模型remote Provider公开均非本轮证明；raw session/裸Factory dispose、无响应IO有限排空沿原排除，不把局部green当阶段4完成。 |

可执行缺口的最小后续锁建议：E仍为`A2AClientAdapter.ts`及内容mapper唯一writer，先提出Task快照/显式artifact update的统一内容结果（保task/context/artifact/part index、append/last、unsupported与不完整范围），只接已有query/send/followup返回，不增自动轮询/retry；A在原Observation/Transcript提出内容引用/保存的准确原出口，B在原finite/host消费接缝只接确认内容，保持usage unavailable与旧hook0。需要新增字段/文件先由协调锁，不擅写现事实union。最小验证应为受控localhost同task返回两产物/重复文本/URL引用/unsupported原始data，确认顺序与真归属、输入不变、metadata不计账；仅拟支持流时再测append/last及重放不双交，不能用纯mapper测试冒消费成功。max_tokens/refusal等ACP精确模型事实若要开放由E先锁Gateway/结果事实与C模型来源，缺证维持显式能力限制；官方peer/provider格只保外部缺证，不重复探测或安装。

### 本阶段C writer catch覆盖增量

依据`phase-1/catch-logging.md`唯一writer规则，本阶段C实际生产/测试写集为空，仅本表；新增/改动catch、Promise.catch、then拒绝分支均为0，没有需加入机器manifest的新生产路径。两个内容投影文件属E writer，即使C复签也不转归C；adapter/host helper日志归E、finite归B、Observation归A，本轮不跨writer补日志。旧C机器/人工清单只沿`phase-1/C.md:1041–1069`及阶段2C:184证据引用，不刷新旧计数或声称重审810生产路径。

| C既有清单/本次有限核点 | 日志/原语义及实际边界 |
| --- | --- |
| `ModelStatsEntitySource.ts:37–39/:57–60`，阶段2已登记的两catch，本次只读核无新改动 | 原logCatch分别warn `router.stats.entity_source.read`→unavailable及debug `router.stats.entity_source.parse`→记录gap/继续；传原error，没有新增retry/写账/取消。调用未附session/run字段，本表不虚构关联覆盖，不以当前内容链复核扩称整source所有失败动态均验。 |
| C原`telemetry/catchLog.ts:24–63`底层防递归，本次重读 | 规范化name/code不dump业务输入；context/getter保护及stderr fallback不重入logger，末级stderr也失效时承认不可输出。仅写stderr不混stdout，原异常/fallback不被日志抛错覆盖；本轮是源码边界核对，无stderr故障或stdio新动态。 |
| 其余C旧roots/manual与跨writer增量 | 阶段1机器/人工清单及Windows PowerShell/C#无运行环境、底层日志最终失效、未覆盖扩展名/外部工具边界继续沿原记录。阶段4非C writer catch只交原owner清单；本轮未重扫全项目、未复验UI/Windows/所有stdio transport，不凭零新增catch宣称全项目日志完成。 |

本轮没有动态测试/strict、安装、生产修复、提交推送部署或共享dist写入。仅本表no-index whitespace检查；无诊断的exit1表示新增差异而非test通过。所审内容/usage来源未见扩大；上述未实现与外部缺证供协调逐原条款另锁收口，不标阶段4或旧goal complete。

### T3非流式Task产物必需范围精确裁定

续读E§29.3及当前Task→finite源码后，明确：phase0 `src-e-coverage-52`（:2267）与ME:439/445/450要求内容/产物来源转换、不支持明确失败及正常任务产物可归属，**非流式Task.artifacts属于必需范围，当前未实现运行时闭环，T3该格不满足**。关闭artifact streaming只排除StreamResponse/artifactUpdate订阅与跨chunk合并，不能豁免一次SendMessage/GetTask/CancelTask响应已携带的Task.artifacts。不是要求每个Task必须非空artifacts，也不要求强行请求history（当前historyLength:0）；未返回的历史/产物不得补造或宣称完整。纯artifact mapper及有界原Task副本只证明局部能力，不能关闭该格。

| 实际非流式链 | 当前保留/校验/映射事实 | 准确结论 |
| --- | --- | --- |
| E `A2AClientAdapter.TaskSnapshot:27`；send:373–379、followup:294–303、cancel:337–341、query:441–452 | 校验Task ID、可用context及八态status；原task整体随最终copy(structuredClone+freeze)返回，受IO大小/深度限制。各Task分支未读artifacts、未校验artifactId/parts、未调用内容mapper。 | 内存原文未被删除，但没有产物语义校验或转换。直接message的mapA2AMessage校验不能覆盖Task分支；正常状态不是内容完整证明。 |
| E `SessionA2AOperation:79–102`；A `A2AObservation.ts:26–32/41–47/56–61/84–88`及`sendObservation:287–302` | host返回remote和finite两个独立结果；只把remote.observation写原事件，交finite的是release和原refs。观察保存requestMessageId、remote身份/state/source/time等，不含TaskSnapshot或artifact内容。 | 原Task snapshot停在remote内存结果，不进入原观察持久内容；冷load:639–648只能恢复所存身份/状态，不能从refs复原产物正文。 |
| B `SubagentProvider.A2AFiniteInput/Facts:19–40`；`OneShotSubagentPort:71–125` | finite从A准确refs读取facts；已确认release及当前四terminal后消费原terminal事实；没有TaskSnapshot/内容字段或mapper调用，usage仍unavailable，旧report/hook/observer0。 | 已实现状态单消费；**未实现非流式产物交付/内容确认**。例如静态构造合法COMPLETED Task带`artifacts:[{artifactId:"a",parts:[{data:{x:1}}]}]`，Task分支仍接受，观察/finite仍可terminal，而该data既未明确报内容不支持，也未映射/保存；text产物同样不能沿finite冷恢复。此为静态反例，未动态执行。 |

局部问题按**P2：Task.artifacts绕过内容校验且未进入原持久/finite内容出口**交协调，触发入口为`A2AClientAdapter.ts:373–379`（send；另三Task分支同上），丢失持久内容的接缝为`SessionA2AOperation.ts:79–102`。这不推翻准确远端COMPLETED状态/已有terminal_consumed事实；修复须将“远端状态确认”与“内容支持/保存/交付确认”分开，不把不支持产物改造成远端未完成，不在错误后重发，不能继续将状态消费称T3产物交付完成。

最小可锁写集/职责：E原`src/adapters/a2a/A2AContentMapper.ts`增加一次非流式Task产物投影入口，原`A2AClientAdapter.ts`四Task出口共用校验/映射，原`src/cli/SessionA2AOperation.ts`交付准确内容来源；A原`src/session/events/A2AObservation.ts`及`src/session/transcript/TranscriptEntry.ts`提供同一观察/原commit下的内容或内容引用保存与冷读；B原`src/agent/sub/SubagentProvider.ts`和`src/agent/sub/OneShotSubagentPort.ts`接确认内容及显式unsupported/unknown能力状态，usage保持unavailable、不转普通SubagentReport。由协调先锁最终最小签名，C不跨写。Task快照产物不是chunk事件，不可借纯event mapper时伪造append/lastChunk、contextId或Part ID；保真实task/artifact与part index、当前call/source及已有context，缺必要来源明确能力不足。未携带artifacts与合法空数组按明确空快照处理，不补产物；不扩大本批到流式订阅、全部history消费或新的store/ledger。

最小新增验证须经真实已装配handle.a2a/native writer+受控localhost：一次非流式Task含两个artifact、相同文本part及URL引用，保顺序/真实归属/输入隔离、零URI读取、冷load/finite实际读到相同受支持内容；raw/data或坏artifactId/parts整批明确内容不支持且无部分成功内容，不抹真实远端state/原身份；相同task新query refs与冷恢复不重复内容消费、不新增HTTP或本地attempt；缺/空artifacts合法、metadata token/cost仍unavailable。四Task响应出口共用逻辑可用最小受影响反例证明，不为凑计数重跑旧green。现有E宿主四操作/等待专项未出现artifacts断言，原mapper6/6不能替代该runtime门禁。此项是可在当前受控环境执行的实现缺口，非官方peer缺证；仍待协调另锁生产。

### 10:02 A/B已保存内容视图合同复签

已读README10:02及A/B直接交接，当前E准确类型与A contentView读回位置尚待定稿，生产未验。**所提合同符合T3最小修复方向，无需为本批新增交付ledger或进入旧report**：四Task observation可选taskContent随原commit完整保存，finite输入仍只接受原refs，完整load校验后构造独立不可变saved view；waiting/terminal/already_consumed及terminal消费unknown均保view。unsupported不改已确认远端state、不拦原状态消费，内容是否可用独立表达。新query refs可读新saved snapshot，旧refs/冷读固定对应原snapshot；这是只读内容视图，不产生外部delivery副作用或每query新交付确认，terminal_consumed也不得吞掉后续内容。原P2仅在运行接线与新增门禁通过后关闭，合同接受不作实现通过。

定稿须准确收敛以下来源/身份边界（对A/B提案的具体修订）：

1. 稳定来源键为完整binding+真实taskId，artifact层为真实artifactId，part仅该artifact内index；call/refs/state/time标记本次观察，不进入稳定内容键。**有序投影结构是snapshot等值的比较值，不是身份的一部分**，避免内容改变就被误当另一个artifact。不得hash或造Part ID，也不把同索引跨不同snapshot解释成append。
2. context不是稳定键，缺→已知context不使同内容变成新身份；仍须保存每次真实context provenance并按原target校验。两个已知context冲突不能因不入等值键而被忽略或称等值；报告内容/source冲突并保原真实remote状态。artifact同ID在不同snapshot内容变化是changed snapshot，既不自动append，也不以变化本身当非法冲突；单snapshot重复artifactId明确拒绝内容映射。
3. saved view至少区分available（完整有序投影）、unsupported（准确artifact/part路径及原因，无部分成功内容）、unavailable（旧观察未保存内容/本次持久未确认等）。新Task缺/空artifacts可保存明确空快照；**旧缺taskContent字段绝不补空available**。metadata/filename/mediaType等已声明保留字段参与内容比较，object字段顺序不制造差异，数组/part顺序必须保留；不能只比较可见text而漏掉URL或结构化来源变化。
4. A view必须从完整原commit及已验证refs取得保存值，不能重新映射网络、取latest或信caller内容。B在load成功后、localRelease/terminal消费分支前建立view；localRelease unknown或后续consume unknown保已验证view，load/source失败只能unavailable，不拿尚未验证内容冒saved。旧refs与cold对应原保存值；known unsupported保issue及真来源，不能变remote_unknown或请求重发。
5. 本批只承诺“非流式Task.artifacts支持子集已校验、可持久冷读、finite可见”，不承诺一次外部交付、全Task history/status.message正文消费、流式增量或普通SubagentReport。所有view均usage unavailable，不从metadata或读取次数计账；无新poll/retry/store。最小验证按前节正常两artifact+URL、unsupported保终态、旧缺字段/新空快照、新refs相同/changed及already_consumed仍有新view、cold旧refs固定、源/持久/本地release/消费unknown独立分层执行，新增原owner日志同步纳清单，不重跑旧green。

上述接受对象为A/B短合同，不代签尚未给出的E精确类型或A保存/reader实现。C仅本表，无生产/测试改动或验证执行；各原writer待协调锁定最终签名后实施，届时再核四Task出口→原commit→finite真实视图链。

### 10:02最终统一view签名及来源shape复签

A/B最新直接交接已统一为A导出`A2ATaskContentView`与`readA2ATaskContent(facts:A2AObservationFacts, source:A2AObservationSource):A2ATaskContentView`，替代B早先`A2ASavedTaskContentView`候选。view为`{kind:"snapshot",source,content:A2ATaskContent}`或`{kind:"unavailable",reason:"not_recorded"|"observation_unconfirmed"|"invalid_source"}`；E内容union的supported/unsupported只在snapshot.content表达，不在view再造第二支持分类。**该最薄签名与所交来源shape在C内容范围可接受，无新增签名阻断**；本次实际读取的A/E/B组表尚未落入该最终合同，以上依据最新直接交接登记，不冒称已读取其最终实现或正式落盘类型。

具体落实约束：E supported保真实taskId/context?、有序artifactId/index/Canonical/parts及usage unavailable，unsupported保同Task来源和准确issue；A原四observation的taskContent?只在真实Task响应时填写，保存校验必须核内容task/context与该条current/target真实来源兼容，不能仅因union shape合法就接受跨task内容。message/unknown不沿lastConfirmation填旧内容，旧无字段undefined读not_recorded；unsupported仍是已保存snapshot，不是unavailable。A reader仅在完整load成功且显式source与已核refs一致的前提下纯读，并返回隔离/深不可变的source和content；不取latest、不另读网络、不新建顶层facts.contentView或ledger。helper不是独立凭任意caller facts/source建立权威确认的接口。

B `A2AFiniteFacts.contentView`必填、`A2AFiniteInput`完全不变：初始invalid_source；持久unknown早返改observation_unconfirmed；load成功后同处设置remote validated和reader view，再判release/current/consume，后续consume异常仍保已取view。not_recorded不造空available，旧refs/cold固定原view；terminal already_consumed返回本次准确source view，不吞新snapshot。对身份/比较沿上节：完整binding来自已核facts/finite上下文，task/artifactId/part index为来源坐标；不同refs内容变化合法，不自动append；refs/call/state/time不当内容版本，已知context冲突不忽略，同refs篡改由原commit确认拒绝。无需新增等值API/交付ID或维护比较缓存来满足此只读view合同。

下一步仅待协调锁准确E/A/B写集及实施；原T3 P2仍待四Task出口/原commit冷读/finite新增门禁验证后关闭。C本轮只本表及whitespace检查，不代跑测试、不开生产写权，不将短合同接受升级为T3实现完成。

### E §30与A/B落盘最终合同复签

已实际读取E §30.1–30.4、A表10:02最终短合同及B表10:02最终签名。**内容/usage范围有限接受，无新增阻断修订。** 唯一最终名称为A owner的`A2ASavedTaskContentView`，`readA2ATaskContent(facts,source):A2ASavedTaskContentView`，B必填字段为`contentView`；覆盖本表上一节交叉消息所记`A2ATaskContentView`及“最终合同尚未落盘”的历史状态，不保留别名或第二套DTO。E入口准确返回`Result<A2ATaskContent>`；E §30.4覆盖§30.2在途的facts顶层view及B `content`字段候选，`A2AFiniteInput`不变。

本次接受的具体边界：合法Task的坏产物整批`unsupported`、不留部分成功内容，Task身份不足才外层失败；缺/空artifacts为本次明确空快照，旧缺字段仍`not_recorded`。同一投影深复制/冻结后沿四Task出口进入原观察同commit；保存校验核真实current Task、task/context、artifact唯一ID/原序index、part位置及完整JSON投影，不能只核union外形。URL只引用、不读取，metadata不计账，usage保持unavailable。

saved view只从原完整exact refs load成功后的facts及同一个captured source取得，helper本身不认证receipt；B在release/current/terminal分支前建立view，localRelease unknown、already_consumed或后续consume unknown均保已取得视图。unsupported保真实Task来源及issue，不抹远端终态；message/unknown不借lastConfirmation造正文。完整binding/task/artifact/part为来源坐标，有序结构是快照比较值；新refs同身份内容变化可读新snapshot，旧refs/cold固定原文，同refs篡改仍由原commit拒绝。已知context冲突不可忽略，不新增等值API、版本ID、比较缓存或内容ledger。

所签是不可变已保存内容视图合同，原terminal单消费与内容可见性分别确认；不承诺外部内容交付exactly-once，不扩到streaming/history/status.message消费或旧report/hook。当前仍为文档合同，协调生产锁与实际接线/新增门禁尚待收取；**原T3 P2保持打开**，须四Task出口→原commit冷读→finite实际视图及新refs/unknown边界证据后再关闭。C仅修改本表并检查空白，未改生产/测试、未执行或重跑测试，不据合同复签宣布实现或阶段4通过。

### B T3实际finite内容视图有限复签

收到B实施回交后，实际读取`SubagentProvider.ts:15–40`、`OneShotSubagentPort.ts:71–134`、原B专项fixture及末四个`task content view` case（:292–381），并读B表实施/最终strict记录。**B所审内容/usage接线未见具体阻断，有限实现复签通过。** Provider沿A唯一Saved类型新增必填contentView，Input不接正文；OneShot先原exact refs load，再以同captured source纯读view，与remote validated同处保存，随后才判release/current/consume。unknown/message不借旧确认补内容，unsupported不改真实终态；terminal already或后续消费unknown保本次视图。所读增量没有新增网络、内容ledger、消费owner或catch，原两安全warn保留，usage仍unavailable，没有转旧report/hook/observer。

四个新增case实读确认：两artifact/重复文本/URL与metadata副本、输入变更隔离及视图冻结；already后变化正文新refs可见、旧refs及dispose重开writer冷读保原文且仅一terminal事实；整批unsupported无部分artifacts仍COMPLETED、缺/空产物的waiting视图；旧缺字段/unknown/direct message为not_recorded，持久未确认及非法binding分别不可用；localRelease unknown、消费重读抛错和append后ack丢失仍保已加载view。fixture末尾核provider/旧effect为0。相同内容新refs用例直接断言already_consumed，正文精确相等的动态断言集中在首snapshot、变化snapshot与旧refs/cold；不扩大声称每个中间返回都有独立正文断言。B入口为native保存+真实OneShot，未发HTTP，不替代E实际装配宿主链或A四action内容保存专项。

验证只按B原执行者回交登记，C未代跑/代poll：首新增4/4为session33985/chunkb6c588 exit0；B fixture联合类型窄修后仅受影响1/1 chunk41ecfb exit0，不改写成最终full4。首strict session67230/chunk03e79c exit2含A两处narrowing及B fixture联合取值，B修后session4064/chunk1536ea exit2仅余A；A修后B入口最终recursive strict session19261/chunk19c3e7 exit0，保留失败历史。B所报A part extensions差异及E首host失败/首strict失败按跨组回交保留，修后A/E专项动态与最终出口仍待各owner交回，本轮不代签其消除。前节“尚待生产锁/接线”对B已由本次实际实现取代；**T3 P2仍待A/E实际链证据与最终内容复核后关闭**。C仅本表与空白检查，无生产/测试修改或测试执行，不升级为阶段4整体通过。

### T3实际内容/usage最终复核与原P2关闭

按原锁实际读取E mapper全文、adapter四Task分支及原prepare append、SessionA2AOperation原完整观察交接、新E专项；A原四观察checker、投影校验/snapshot、原commit/精确loader及readA2ATaskContent、TranscriptEntry原类型说明与新七项；B原Provider/OneShot和四项新增case已于前节实读。并实读A最终实施/互签、E §31.1–31.4及B最终出口/对E互签记录。**所审内容/usage链未发现具体阻断，最终有限复签通过；原P2“Task.artifacts绕过内容校验且未进入原持久/finite内容出口”关闭。** 此为实际实现与新增证据裁定，取代前文合同预签及等待A最终strict的历史状态，不以合同或状态单消费代替内容验收。

E mapA2ATaskArtifacts:88起复用原content/envelope，真实身份有效时坏产物整批unsupported，无部分artifacts；原序、重复文本、真实task/context/artifactId及part index、metadata/extensions均保留，缺/空产物为本次明确空snapshot。深复制/冻结隔离输入，URL仅显式引用，源码无URI读取；无append/lastChunk、虚构context或PartID。adapter send/followup/cancel/query各一次投影同时进入snapshot.content和当前observation.taskContent，unsupported不更改已验证远端状态。原prepare及host query均将完整observation交原append，无需额外SessionOperation生产修改，也未新增HTTP或重试。

A observationTaskContent:184起核当前Task身份/context、严格union、artifact唯一ID/连续原序index、part类型/位置及Canonical文本块对应shape、合法metadata/extensions和固定usage；snapshot:219起用JSON往返等值验证后冻结，整个taskContent进入同次原expectedEntries。精确entryAt/原commit确认包含完整观察payload，同refs篡改不覆盖，旧无字段不改旧commit。loadA2AObservationFacts:698起只读准确refs及必要原target事实；readA2ATaskContent:688起核action/call并深复制冻结同source保存值，不独立认证receipt、不取latest。B在该完整load后、release/current/consume前建立view，waiting/unsupported/terminal already/后续consume unknown均保当前saved view；无字段或非Task只not_recorded，未确认/非法来源独立unavailable。新refs变化正文可见、旧refs/cold保原文，不新增内容交付确认或ledger；原terminal仍只去重状态。metadata token/cost及重复读取不产生native attempt/observe或usage累计，finite usage保持unavailable。

| 原owner新增/受影响证据 | C准确收取范围（未代跑或独立poll） |
| --- | --- |
| A新7 distinct分批；最终strict session97918/e6a059 exit0，旧facts df08c7 2/2 | 首bb2d07为5过1败、018cc6再败，均原fixture缺previous/终态followup来源问题；修后e57694四action1/1，增量b52825三项含新context及两已有case补边。增量strict2d8f59 fixture类型失败后窄修，最终e6a059收口。非最终full7。真实dispose/重开writer四action exact refs读同正文且transcript字节不变；覆盖旧字段/新空、unsupported、身份/顺序/非法extensions、direct message拒绝、helper错action/call、同refs冲突及context新知/已知冲突、输入隔离/ack未知原commit恢复。 |
| E新3 distinct分批；host session39371/ac2d49 1/1，最终联合strict session76899/f3c1a3 exit0 | 首d0b5c7两过一败为A漏part extensions；20bb38 strict为A narrowing；A修后568858 host失败为E fixture漏previous，补该fixture后ac2d49通过。保留两次host失败，不冒最终full3。真实Registry→Factory→Handle.a2a/native/localhost四Task保存及各load view一致，changed/same query正文可见，terminal恰1/subagent_completed0；重开只有card GET1，recover旧cancel refs零额外HTTP且旧正文。unsupported query保COMPLETED、空/缺产物合法；旧logging3129db与mapperf16961各受影响1/1不计新增。 |
| B新4首b6c588 4/4，fixture受影响41ecfb 1/1，最终strict session19261/19c3e7 exit0 | 沿前节实际四case及两次strict失败/修后出口，不冒最终full4重跑；native真实OneShot明确保localRelease unknown、consume重读异常/ack未知视图，already后变化refs与旧cold分别可见、terminal仅一、provider/旧effect0。 |

上述结果来自原执行者已落盘出口，C依据实际源码/断言及准确回交有限接收；没有C自行运行的动态或strict。A extensions差异已有修后真实四action/host通过与最终strict，先前在途问题解除。随后再实际读取A表末收齐段及B表“T3 A最终出口及三组实际互签补齐”：A对E/B、E对A/B、B对A/E最终有限实现签已齐，准确接收A七项分批与e6a059/df08c7并保失败历史，不再列B对A为待补；C仍只签内容/usage，不代签各组其他生命周期或等待边。

本次只关闭非流式Task.artifacts支持子集的校验→原commit持久→exact refs/cold→finite saved view这一具体P2。不宣称外部delivery/exactly-once、message/history/status.message消费、流式订阅/合并、官方peer/client互通、真实provider/远端资源释放或阶段4整体完成。原usage不可用政策不变；本批未新增内容catch/日志handler，C仍零生产/测试写集。仅修改本表与空白检查，未跑旧green/新测试、安装、shared dist、提交推送部署或更改旧blocked goal；其余验收由协调按原边界收取。

### 10:32 阶段2–4 catch增量归并

按README10:32，仅新增`docs/plan/phase-4/C-catch-delta.json`及本表。沿阶段2/3/4精确writer记录和阶段1机器/人工清单、reconciliation逐路径对接，未重扫全仓或重跑generator。阶段2实际五条C生产变更路径为streamModel、RouterRuntime、RouterUsageObserver、TokenStatsCollector、ModelStatsEntitySource；阶段3仅新增父子usage专项、阶段4仅文档，两阶段C生产/handler增量均0。内容链所读A/B/E生产仍归各原writer，另列handoff，不能因C复签转成C日志写集。

新ModelStatsEntitySource不在phase1历史机器/reconciliation中，由本delta明确补入C路径：两catch分别read warn→unavailable与parse debug→gap/continue，传原error，均不带session/run关联参数，不伪造字段覆盖。原5/5 c357a2及最终strict90359只证明所列功能/类型范围；坏行/丢journal有断言，但没有逐条capture日志等级/字段或新增source日志sink故障注入，清单明确未核。其余三路径按原窄变更为handler零增量；streamModel原记录明确无新增catch，但未量化所有既有handler body是否改动，故modifiedExisting及总修改数记null，不能用“无新增”推成“无修改”。

原phase1 baseline仅作路径/handler历史指针，不刷新旧809/810/816时点数字或沿用旧needs-review/unresolved空；Windows静态人工范围、末级stderr不可保证输出、未动态穷举既有handler等限制继续保留。仅对新增JSON作解析/路径唯一/两handler数量/基线与记录指针存在及空白检查，不执行生产或旧green。旧blocked goal限制不变；交协调合并准确path/owner后，如有明确漏项再定向处理，不据本静态清单宣布全平台或全项目日志验收。

本轮实际结构检查chunk ea9b6d exit0：JSON可解析、五条准确生产路径存在且唯一、两条新增catch合计一致、基线文件指针存在、新source确实不在旧机器表、未知修改数保null。delta空白检查a25009及本表aa4e9a均exit1无诊断（no-index新增差异，不是测试失败或exit0）；未执行动态/strict或刷新旧清单。

### 自主执行方式与goal实际状态

收到最新明确派工后实际调用get_goal：threadId仍`01a1450c-8473-7373-816d-060e675ec0f8`，旧阶段1 objective、status blocked、tokensUsed2308119、timeUsedSeconds5291、updatedAt1792398197，remainingTokens/completionBudgetReport均null。当前工具不能恢复或修改objective，旧阶段1整体完成亦不能由本次局部结果证明；故未假complete、未create替代目标。此限制准确报告一次，继续最新阶段4授权，不以旧objective中的历史阶段禁令阻断当前工作，也不反复申请。

C后续在既有唯一writer及已授权阶段4/日志范围自行完成具体诊断、修复、受影响最小验证和原组接口对齐，不再逐小批等待协调锁或验收；只有跨writer新归属/实际协议冲突才交协调。当前C有界交付已包括T3实际内容/usage复核及P2关闭、阶段2–4 catch增量清单与结构检查；本轮所读README/acceptance没有新增C-owned生产缺口。清单内明确未核的全handler动态、Windows与末级stderr能力边界不自行扩成新任务，不无限搜bug或重复已绿。协调若合并后指出具体漏项，再沿准确路径独立处理并一次合并回交；当前不据C可交付收口宣布阶段4或旧goal完成。无新增生产/测试修改、动态执行、安装、阶段5或提交推送部署。

### 新goal与C组最终归并交接

用户删除旧goal后本轮重新实际get_goal返回`goal:null`，不再沿用上节旧blocked为当前状态。随即create_goal成功，status active，无token预算；准确objective为“完成 C 组阶段4及阶段2–4日志增量剩余交付核对与最终归并交接，按 autonomous-continuation 最新授权和原唯一 writer 自主处理已定位本地缺口及适用最小验证，保留外部缺证，向协调给一次最终可收口清单。复用已有实现、测试与清单，不重做已完成项、不搜新bug；仅写本组已授权文件，保留全部 dirty，不越权写其他组，不安装、购买、增加 provider 额度、提交推送部署或进入阶段5。”本轮已实际读取`docs/plan/autonomous-continuation.md`最新组内自主规则，保原writer边界。

最终可收取清单：

- T3内容/usage实际复核及具体P2关闭已在本表落盘并由acceptance限定收取；复用原A/E/B源码、专项与最终出口，不重复测试或要求补签。
- `C-catch-delta.json`已存在且可解析，阶段2五条路径、两个新增catch、三条已记录零handler增量路径及streamModel修改数null均明确；阶段3/4零生产增量按原记录保留。
- 最终只读检查chunk0e2f48 exit0：33个工件/源码/测试引用路径存在；五条变更路径唯一；历史reconciliation内已有路径owner均为C；12条A/B/E只读handoff路径唯一且与C生产增量不交叠，新增source明确待全局合并为C。没有跨owner冲突或新本地实现缺口。
- 未核项仍为清单已列的逐handler日志字段动态、source专属sink失败、Windows运行、末级stderr不可保证输出及外部peer/provider等边界，不写通过或未知为0；这些不属于本次全平台动态验收任务。全局清单合并和阶段4整体判定由协调承担。

本组本次有界objective的交付核对与归并交接已满足，按实际goal工具完成；此前旧blocked限制只保历史。仅更新本表与delta中旧goal说明，不新增生产/测试、不重扫generator/旧green、不写他组或共享产物、不安装/调用provider/提交推送部署。完成后停止本组当前工作，不为保持active虚构任务。

实际update_goal返回上述同一objective、status complete，tokensUsed10461、timeUsedSeconds77，无token预算。最终JSON结构检查69389d exit0，两文档空白检查1c23b4/73cb38均exit1无诊断（新增差异）；本段仅登记实际工具出口，不追加动态验证或全阶段完成声明。
