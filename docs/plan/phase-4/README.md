# 阶段4计划：ACP与A2A标准接入

> 2026-10-21最终状态：已授权本地工作与A–E新有界goal限定收口；整体部分验收、首里程碑未通过。见[最终报告](closeout.md)。下文按时间保留计划、在途与失败历史，以最终收口及各项后续记录为准。

> 2026-10-20 最新无人值守授权：按[持续推进规则](../autonomous-continuation.md)自主决断，阶段2收口后推进3，3收口后推进4。此规则覆盖下文旧暂停/仅计划/另行授权条款；阶段4实际进度以交付与验收为准，外部缺证只阻断相关依赖，不伪报通过。

2026-10-20 按用户要求制定；状态：计划就绪，未启动。来源：[阶段0 P0-26/27及逐行附录](../phase-0-work-items.md)、[ACP合同](../../architecture/acp-integration-contract.zh.md)、[权威实体合同](../../architecture/module-entity-contract.zh.md)。只规划标准adapter与原领域Port接线，不替代核心运行时。

## 进入条件

ACP依赖09/12/14/21/23；A2A依赖08/21/23/24。阶段3对应等待/父子能力需先交付；可在启动授权后先核标准版本、已有client/peer和能力矩阵，不因资料准备宣称互通。标准版本/参考client必须在实施前记录到验收表，选现有可用版本，不虚构冻结发行物。

## 分工与交付

| 项 | 牵头与协作 | 交付及门禁 |
|---|---|---|
| P0-26 ACP | E唯一adapter/wire/SDK装配writer；A session/new/load与持久事实；B prompt/update与Loop取消；C模型事实；D permission/工具/MCP/资源排空 | 用实际标准client验证原合同十一类：initialize、session/new、prompt、update、permission、cancel、unknown、load、MCP、可选能力、dispose。逐项核消息方向、一次响应、scope、真实drain及不支持拒绝。Module负向拒绝不算ACP互通 |
| P0-27 A2A | E唯一adapter/card/task传输writer；A原Agent组合/操作身份；B实际执行/续接；C内容与usage来源；D权限/执行能力 | 按ME A2A-T1–T5原行逐项映射：卡片与scope、原operation↔远端task、内容来源、单retry owner、query/cancel确认与等待。标准两端证据，不能以sidecar/MCP/subagent代替A2A |

## 推进顺序

1. **版本与合同冻结。** E列标准client/peer版本、支持能力和现有Port映射，各领域核身份/副作用owner；只对真实协议冲突走30裁决，重试明确唯一owner。
2. **ACP最小纵向链。** initialize→new→prompt/update→结果；随后permission/cancel/unknown/load/MCP/卸载。用本地标准client可先验证协议，真实provider与平台证据单列。
3. **A2A最小纵向链。** card→task提交→查询/更新→终态；随后等待答复、取消、断线/重接与重复提交，保持原operation身份与不重复效果。ACP和A2A同为E新文件writer，按批次推进避免公共adapter接口竞争；领域端准备可并行。
4. **双端负例与收口。** 初始化能力缺失、运行断连/取消、卸载、替换四场景；错scope、重复/迟到响应、未知终态、旧peer能力拒绝。证明零重复执行、单终态与实际释放后才给通过。

## 退出门禁

ACP十一类与A2A-T1–T5逐原行给双端工件和具体能力状态。缺标准client/peer、真实远端或冻结旧版本时只报告对应缺证，不能以mock或“接口已存在”算完成。实际标准互通与部署分开，阶段4完成不授权发布，也不自动启动阶段5。

## 执行约束

本次仅制定计划，未授权启动本阶段实现。阶段2继续执行；阶段3、4需后续明确启动授权。进入阶段时协调建立验收表并核原A–E实际get_goal：不存在未完目标才创建组内有界goal，不设token预算；旧未完目标不得假complete，工具限制如实记录。协调不建自身goal。

文件writer沿阶段2精确例外，领域牵头不等于可跨写。每组启动前从阶段0逐行附录抽取对应来源、登记准确生产/测试文件及Port交接；新增adapter目录仅一个writer。公共类型由E统一写，现有A/B/C/D领域类型仍原owner，跨域先锁签名。不新增第二业务store/registry/retry/history。

每项先复现原缺口或确认缺能力，再实现最小闭环、运行适用定向验证、交另一端共同复验。新增catch沿既有日志约定，保留原异常/fallback/取消语义。stub、真实本地传输、provider、Linux隔离、重启、旧发行兼容分开记录；不重复无变化green，不凭目录或测试数量认定阶段完成。

只用已有已授权环境；不购买资源、安装部署、自动提交推送或写共享dist，不追加已耗尽provider额度。环境缺证只阻断适用子项，继续独立工作。历史失败及阶段1/2未认证边界保留，不能以启动下一阶段豁免。阶段5不在本计划授权范围。

## 2026-10-21 02:00 实际启动：首批版本与Port合同

阶段3限定收口见../phase-3/closeout.md，部分验收边界继续生效。本节覆盖上文历史“仅计划/未启动”。本批启动P0-26/27版本/现有能力及原Port映射，生产写集暂为空；A–E各唯一写本目录同名组表，协调唯一写README/acceptance。已有整文件writer不转移。

E先核现有安装/锁文件/仓内规范与实际client，给ACP十一类、A2A-T1–T5逐行版本依据及最小adapter拟定路径。A/B/C/D分别交原持久/执行/模型/权限可复用精确Port与不支持边界。生产实施前协调锁定具体新文件和现有文件owner，禁止各组先造平行adapter或先装依赖。缺标准原件只阻断相应协议互通，不阻断现有Port梳理。

各组有界任务见A.md–E.md；最小验收和退出条件见acceptance.md。真实get_goal结果写入本组表，无未完才create不设预算；旧blocked不能改/恢复时准确记录，继续已授权任务而不假complete。

## 首批实施裁决：Gateway准备与strict MCP

接受E.md固定来源：ACP SDK2.0.0固定commit对应stable v1；A2A spec v1.0.0及SDK1.3.0对应JSONRPC 1.0。这里只冻结参考合同，不表示已安装或互通。批准E.md §5.1/5.2/5.4本地准备小批，尚不开放新adapter/CLI/A2A consumer生产写入。

唯一writer：E写src/gateway/protocol/types.ts、src/gateway/client/InProcessGateway.ts、src/cli/createLocalGateway.ts、src/cli/ProjectRuntimeRegistry.ts、src/cli/SessionMcpRuntimeBundle.ts、src/cli/ProjectSessionRuntimeBundle.ts；测试tests/gateway/E-phase4-session-prepare.spec.ts、tests/cli/E-phase4-acp-mcp-prepare.spec.ts。D写src/mcp/runtime/McpRuntimePort.ts、src/mcp/runtime/McpRuntime.ts及tests/mcp/D-phase4-discovery-readiness.spec.ts。D可在src/mcp/runtime/PluginToToolBridge.ts仅抽取/复用已有tool spec纯映射以避免二次发现，不改普通调用、重连、Registry/Client策略。A/B/C只读复签。

锁Gateway.prepareSession可选签名及Registry.prepareAcpSession内部受限闭包如E.md §5.1，返回只是进程内已完成装配事实。锁D discoverTools可选签名如§5.2，每个请求server准确一条结果，成功零工具不同于错误；未ready/缺server/list失败明确error，取消沿原取消异常传播不得报告ready。error仅诊断不可含凭据。strict路径缺方法明确能力拒绝，普通MCP政策保持。发现结果用于原schema固定，不再发现一次以免事实漂移。

本批仅全新session，若key已经物化或有活动/配置冲突，在暂存前拒绝，不以旧handle冒本次ready。原owner管理ACP独立片段和perSession命名，保持宿主/SDK配置；全部server启动及发现成功才返回，失败await本次确切资源释放并撤销自己的配置，不能释放其他session或全局registry。若原六文件不足以证明回滚，报告准确缺失owner/接口，禁止悄悄扩大写集。cleanup失败保原错及清理错误并标unknown，不冒称回滚完成。

最小门禁：同名双session隔离、宿主工具保留、第二server启动/发现失败时本次全部资源回收且另session不受影响、合法零工具、缺discover能力、重复/已物化session拒绝、无model/tool副作用。原cwd/project授权先于配置副作用。原Factory/Handle仍资源owner，不dummy prompt，不新registry/事务账。完成后A复签原Session准备/清理、D/E互签发现到schema，B复签实际drain。标准client/peer尚不可用仍独立缺证。

### D发现取消精确写集补充

批准D追加原src/mcp/runtime/McpClient.ts，仅listTools(options:{signal?:AbortSignal}={})兼容参数传入已有SDK请求选项，调用前后检查取消，取消不更新缓存；无参数旧调用兼容。不改callTool、不增加重试或新Client/Registry。若物理路径不同先按现有原类路径登记，不新建同名实现。SDK abort只能证明发现请求取消，不能声称远端进程或全部资源已排空，资源释放仍E原装配门禁。

批准D在原PluginToToolBridge.ts提供同步createMcpToolDefinitionsFromSpecs(runtime,readonly specs,options?)，复用现有纯映射且复制spec，strict只消费本次发现结果不二次list。D专项验证in-flight signal实际传递、取消不缓存/不ready、无参数兼容、纯映射无额外发现；其余本批写集与E隔离/回滚门禁不变。

### A Factory显式准备策略接缝

批准A唯一写src/cli/ProjectSessionFactory.ts：Options新增可选getSessionMcpPreparation(sessionKey)，返回SessionMcpRuntimeBundleOptions['strictPreparation']，prepare将返回值有值时透传到ProjectSessionRuntimeBundle的可选strictMcpPreparation。上述两端类型由E在已锁bundle文件定义并交准确导出路径，A仅消费；不使用Symbol/伪server配置键藏策略。不改Router/Handle/原生命周期，不把普通Record解释成strict策略。默认缺省保持普通路径；strict策略与同次sessionKey绑定，准备结果回调仅该次配置owner消费，不另建状态store。A/E互签准确类型及调用链，定向类型验证并由E装配专项覆盖，不另跑全套。

## 02:30 独立内容投影小批

准备小批E9/9及strict已交，随后cleanup聚合限strict profile的增量仅受影响1/1与最终strict；普通profile只源码复签，不伪称最终全9重跑。A资源复签在途，不重复催促。

批准E独占新增src/adapters/acp/GatewayAcpContentProjector.ts及tests/adapters/acp/E-phase4-content-projection.spec.ts，先做固定ACP stable v1的纯输入/事件内容映射。不安装包、不新建JSON-RPC transport/CLI，不将本地映射称标准互通。源为原Gateway/Canonical事实，最小结构仅本文件内部表达已核schema的支持子集，不另造公共协议；原输入不可变，text顺序保留，resource_link只保引用不读URI，不支持media整批拒绝且不能部分提交。usage不推导stopReason，不将工具deny/内容猜refusal，unknown/缺终态不映end_turn。投影不调用模型/工具/submit/observe、不持有业务store。只映已锁来源，缺字段明确不可映射，不补造身份。C只读复签内容/usage来源；涉及最终终态/清理的adapter仍另锁，不提前实现。可独立于准备资源复签推进。

## 03:00 ACP进程内adapter第一纵向链

批准E独占src/adapters/acp/AcpGatewayAdapter.ts与tests/adapters/acp/E-phase4-gateway-adapter.spec.ts；必要纯投影修改仍E原writer。仅进程内方法adapter，注入原Gateway、已锁strict prepare闭包和awaitable update发送函数，不自建JSON-RPC、不安装依赖、不新增CLI/bin/SDK导出。按固定stable v1支持子集做initialize→new→一次prompt/update→正常结果，本地fixture明确非官方client互通。

adapter只有连接generation/session绑定及活跃prompt交付状态，不能成为业务历史或另造scheduler。借用Gateway不dispose root；new只在strict prepare成功后公开binding；输入整批校验前零submit，同session busy拒绝、不同session可独立。发送函数返回Promise必须顺序await，失败不补send/重submit。纯投影跨事件处理须保持真实run/block/timeline及有界状态，不以每事件孤立调用丢失offset/replay语义；若当前纯批函数需适配累计状态，先给精确有界方案，禁止无限保存事件历史。

首批仅正常结束能依据原submit iterator及其finally完成、发送队列清空并有明确宿主成功分类才end_turn。unknown/error/缺终态/取消/timeout不猜stopReason或以EOF确认排空。取消/permission完整桥接另锁，当前缺能力明确拒绝，不调用client权限能力、不能把工具deny当refusal。load/media/client执行等未验能力保持关闭；不对外宣称完整ACP server。adapter对取消/断连只能发原取消并等待已知原清理路径，若现有Gateway不足以确认就标unknown/能力限制，不Promise.race后遗弃仍活跃运行。

最小门禁：未初始化零submit、准备失败不发布binding、无效输入零submit、同session并发拒绝、一次真实Gateway提交、update阻塞时结果不先返回、发送失败无重提交、正常完成与unknown/错误分开、borrowed root不释放。E先定位正常submit实际finally边给B只读确认，若需原Gateway额外drain接口另提精确原writer，不跨改。C只读内容，A原准备绑定复签；不重复准备/MCP旧green。

### ACP正常终态与投影状态补充

批准E在原投影文件显式createGatewayContentProjectionState及projectGatewayContent可选state，默认纯批兼容。每活跃prompt独占finally释放；8192事件/4MiB UTF16文本与metadata等保留数据预算须包含seen保存内容，超限明确失败/停止输出并继续耗尽原iterator清理，不淘汰seen后遗漏重放、不存无限事件数组。session绑定亦有明确上限。

B正常submit复签指出：成功终态后pump异常可仅产生agent_status gateway_delivery_failed，之后自然耗尽；不能只检查type:error。E必须纳入失败状态，新增成功后交付失败反例且零重submit。end_turn限唯一同run真实success/completed、完整耗尽、无error/failure/unmappable/发送失败并await发送屏障；这仅原支持路径的清理完成，不是所有资源成功释放receipt。上传lease释放错误仅日志及timeout异步close/pump等仍不认证全排空；本批text/resource_link不读取URI、不开放依赖上传cleanup确认的profile。需要原Gateway额外确认接口须另锁，不扩大本轮writer。

## 03:30 下一小批：取消确认接口冻结

正常首链已收取；当前准确阻断为abortTurn Promise<void>及超时EOF不能证明活跃运行排空。E/B定向核原cancel→pump→Handle/completeSubmit路径，提出最小可选确认接口及精确writer，不新增独立取消registry或以Promise.race丢弃执行。B唯一文档B.md，E唯一文档E.md，生产写集本批空，已有已交付adapter保持。

E牵头列adapter session/cancel所需原run身份、无活跃no-op、通知无响应、等待原prompt结束、客户端取消与自然终态竞争；B交正常取消与timeout/断连各分支真实await链、吞错位置、是否能沿已有原run记录/活跃执行Promise暴露清理确认。确认应说明执行/交付/资源支持范围，不将abort请求已送达改名drained。给一个真实Gateway持门取消最小反例及最少改动文件；如果无法确认，明确unknown且绑定禁复用，不能用缺证宣布取消成功。

权限桥独立准备由D只读原permission_request payload→toolCall身份→permissionDecide拒绝/取消精确入口，列allow_once/reject_once选项、迟到答复失效与真实关联字段，缺关联不得猜工具名。不改权限owner或新增grant，不写生产；交D.md具体签名与最小测试建议即可。A/C无新增任务，不因idle催促。标准包未安装约束保持，先完成原可执行接口工作，不伪造标准transport。

### 取消确认实施锁定

批准E.md §10.2–10.4及B最新限定的可选abortTurnWithConfirmation签名：必填sessionKey/runId，返回同身份、request=requested|no_active_turn|turn_mismatch、cleanup=normal_path_completed|unknown。E唯一五生产：src/gateway/protocol/types.ts、src/gateway/client/InProcessGateway.ts、src/gateway/client/GatewayTurnCompletionFencePort.ts、src/gateway/client/GatewayTurnCompletionFence.ts、src/adapters/acp/AcpGatewayAdapter.ts。新增tests/gateway/E-phase4-cancel-confirmation.spec.ts、tests/adapters/acp/E-phase4-cancel.spec.ts。不扩Remote/WS/Loop/Factory/Handle。

复用原Fence同handle可选confirmation与resolver、capture/settleConfirmation，旧done/complete/abortTurn语义不变，无新map。完整fence生命周期必须finally兜底unknown，包含pump前throw/preflight/提前return；确认只针对同步捕获同run的handle，不await后按session重取。缺可选能力明确不可用/unknown，no_active/mismatch零abort，不伪确认。

normal仅自然耗尽、pump结束、非timeout、pump/lease/guard/registry/status无失败且原收尾成功。completeSubmit内部吞错未可证明，本批replacementClaim非none均unknown，不以函数返回推全资源释放。timeout恒unknown；不响应取消仍可能等待，不能Promise.race后遗弃运行或承诺有界远端排空。

Adapter原active slot保存runId/promise/同次cancel Promise，重复取消复用，原prompt仍唯一响应。只有requested+normal_path_completed、同run真实aborted_streaming/aborted_tools分类、无错误且消费/发送完成才cancelled。自然成功胜出保持end_turn；早窗零submit以明确错误结束、不造host取消；timeout/缺确认禁复用。无活跃通知no-op，本地void不算wire通知验收。active dispose/断连/permission仍独立未开放。

按E §10.4最小gate验证真实Gateway取消后session finally未释放时确认/prompt不结束，发送gate独立；覆盖重复/错run/无活跃/早窗/自然竞争/timeout/吞错/缺能力。B复签完整finally及marker，A/D核必要原owner，不重复旧green。保留全部原失败与catch语义，不安装或提交部署。

取消同步重入补充：fence.cancel可能同步触发AbortController listener并替换当前run；router.abort前必须再次核exact run。若已改变，不abort新run，返回准确mismatch/unknown，不能因无await假设无重入。E在已锁专项加同步换run零误abort反例；本五文件实施已批准，不再重复等待同一裁定。

## 04:00 权限桥本地小批

取消确认已限定收取。批准E唯一写src/adapters/acp/AcpGatewayAdapter.ts，必要共享真实tool ID编码时原GatewayAcpContentProjector.ts，以及新增tests/adapters/acp/E-phase4-permission-bridge.spec.ts；按D.md03:30提案实现可撤销requestPermission注入和原Gateway权限入口消费。无可响应callback/listPermissions/准确live关联/原答复能力时canPrompt=false并明确能力拒绝，不开放通用提问。组织/SDK禁用不能被adapter覆写。

准入前E先核真实prepare profile是否已装gateway answerer；callback存在不等profile具备能力。已具备路径可做实际Hook/Bus/ToolRuntime联合专项；实际生产profile若未接线，给准确原文件/字段缺口立即锁定，不假称正常装配可用，不借此改权限owner。可在不依赖该接缝部分先实现，其他文件不跨写。

requestId从事件取，toolCallId仅原listPermissions同session/当前run唯一live匹配，不信payload伪ID或工具名。allow_once->allow remember:false，reject_once->deny false；delivered不等effect或grant。client cancelled/非法选项/失败先失效本次回调并沿原deny收束，取消用已锁同run确认，不将deny推全prompt取消。使用原interactionBinding及generation隔离旧响应，无第二授权store；只本次prompt有界待答状态。

回调取消必须实际settle，不能race遗弃；取消时消费与答复不得互等死锁。迟答/重复/未知ID零allow，callback通道缺取消保证不宣称有限清理。stopReason仍唯一真实终态+确认/发送屏障，不从权限选项猜refusal/cancelled。active dispose/transport断连另批，别顺带开放。

最小验证：原Hook/Bus/ToolRuntime allow一次effect且无remember；reject零effect；同名调用真实ID隔离；缺/伪关联零客户端审批；未知option/迟答/重复/旧binding不授权；取消让回调和原工具等待均结束且原signal effect前复查。D复签权限归属，B仅必要取消/消费互等边，A如需profile接线先锁原writer。旧测试不重复，固定schema支持子集非标准互通。

### 权限准备事实与writer锁定

批准prepare结果可选permissionPrompt:{available:boolean}，来自实际SessionInteractionBundle gateway answerer装配事实与最终agentConfig.permissions.canPrompt===true的合取，不由adapter猜profile，不扩大组织/SDK权限。缺字段与false均不启用审批。

纠正拟分A写权：阶段1及本阶段既有SessionInteractionBundle.ts、ProjectSessionRuntimeBundle.ts、SessionMcpRuntimeBundle.ts均为E；三者继续E唯一writer，追加ProjectRuntimeRegistry.ts同entry结果回传亦E。A只读原Factory接缝，不并写。沿原strictPreparation类型追加独立可选onPermissionReady({available:boolean})回调，MCP onReady事实不混权限；在实际interaction及最终config就绪后由ProjectSessionRuntimeBundle调用，同次exact entry保存事实，准备全成功后返回副本。普通无回调路径兼容，无新store/Registry/授权规则。

SessionInteractionBundle暴露只读实际answerer事实，不能仅由profile字段复算成已安装；回调异常沿本次准备原失败清理。失败/缺回调不发布available=true。E在已有准备专项追加真实装配policy禁用/dontAsk/无answerer及可用正例，测试仍E独占；不重跑无关green。adapter同时要求可撤销callback、原查询答复能力和此事实才canPrompt。若Factory只透既有对象类型无需改A文件，确有新增缺口再锁。D复签事实不是grant/remember，A只读生命周期。

## 04:30 active dispose本地小批

权限桥已限定收取。批准E仅原src/adapters/acp/AcpGatewayAdapter.ts及新增tests/adapters/acp/E-phase4-dispose.spec.ts，使用已交原cancel确认/回调撤销机制实现本连接active dispose，不扩Gateway/原资源owner/标准transport。先同步停止接新请求并固定本次bindings/preparing边界；复用同一disposal Promise，所有调用者得到同一结束/错误。不得因closed使内部原cancel调用requireReady失败：内外准入分离，仅已捕获本连接原active可取消，不重新找新run。

先并行启动各原active取消/权限失效，避免一个gate挡住其他run收到取消，再实际await原prompt/callback/取消确认；收集所有失败不短路遗漏其他session。不能互等自身disposal或仅race后遗弃。正常已确认路径再await各exact session close；借用Gateway root不dispose，不误关别连接。若unknown/timeout/无法证明清理，返回准确unknown/聚合错误，不称资源全释放，不把已知在途session盲目当idle关闭。未响应abort或callback仍可能等待，不新增虚假有限保证。

准备中新session尚未公开binding，dispose不能仅看bindings而漏prepare：给出明确策略与原owner对应，若需跟踪仅本连接准备Promise有限集合，准备完成后不得发布新binding，须等待本次exact清理；失败沿原原错保留。不是业务registry/历史。现有准备函数若不能在已锁文件内完成安全收束，报准确缺口而不跨写。

最小验证两个active一项持门另一项仍收到cancel、权限callback实际退出/迟答失效、同次dispose并发与失败一致、prepare中dispose不泄漏新binding、未知确认不假成功、root dispose0及其他连接不受影响。B复签取消/消费/prepare互等边，A复签exact binding及原close范围，D只需权限新边有变时复签。真实transport断连映射与官方client仍另批，不能据本地dispose称断连互通。

## 05:00 下一独立小批与标准接线选择

批准E独占新增src/adapters/a2a/A2AContentMapper.ts及tests/adapters/a2a/E-phase4-content-mapping.spec.ts，按已冻结A2A1.0官方schema做纯不可变内容映射。首期明确支持text与URI引用（不读取URI），不支持媒体/内嵌数据显式拒绝；保真实message/part/artifact身份及append/last语义，不造task或把direct message硬变task。remote usage缺失保持unavailable，不补本地模型attempt、不stats.observe、不推终态/receipt。单次纯转换，不新历史/registry/累积存储；先核字段与原schema，最小顺序/不可变/未知媒体/真实身份/缺usage/增量语义验证。C只读复签。A2A send/query/cancel/持久consumer/授权scope仍未开放，不用内容mapper绕过这些门禁。

E同时仅文档给ACP标准transport下一实施的精确可行方案：当前官方SDK未安装且不允许安装新环境，不应静默安装或把自制探针称官方互通。核是否可在既有依赖中复用已有标准JSON-RPC/流处理而实现固定schema的薄transport（实现与官方client验收分开），给精确文件/依赖来源、stdout协议/stderr日志、request一次响应/notification零响应、断连到本连接dispose/权限callback结算的实际生命周期。不得直接新写transport/CLI；如无合理现有实现条件明确缺证，不无限重复盘点或请求用户普通技术裁决。CLI原宿主root取得/释放路径也须准确，不改已授权禁止安装边界。

## 05:30 ACP薄transport实施锁

批准E唯一新增src/adapters/acp/AcpStdioTransport.ts及tests/adapters/acp/E-phase4-stdio-transport.spec.ts，按E.md§15既有依赖最薄编解码方案。仅复用installed MCP1.29 shared/stdio编解码/JSONRPC基础类型，不用MCP Server/Protocol能力语义、不新增依赖或改lock。ACP固定stable v1参数/envelope自己严格核，MCP schema不覆盖id:null等差异；自有双向流验证不称官方client互通。CLI及bin暂不写，后续接线另锁。

transport借用一个adapter，本连接有界入站inflight/outbound审批关联及写队列；接收不能await长prompt阻挡cancel/审批response。先字节/行上限再进无界ReadBuffer，限制pending数量与总排队字节；超限明确结束或报错，不无限积累。合法request一次结果/error，notification零response；重复在途id不得再submit，不能令同一id出现两份无法关联的响应（选择拒绝该连接并清理，保原执行事实）。入站与出站请求关联分开，未知/重复/迟到response不能allow。

write按原顺序await真实callback/error/close，失败结算所有等待并停止新写，不向坏stdout递归发错误；stderr诊断。parse/invalid/method/params错误按JSON-RPC/ACP准确分类，id:null错误包只用于规范要求位置，不吞成通知。取消callback撤销ID/listener并实际settle，不能race遗弃。

EOF/输入输出错误/stop共用shutdown Promise，同步停接单并撤销本连接审批等待，调用adapter.dispose，await捕获handler/写等待实际结束，避免shutdown等待自己或callback反等shutdown。失败聚合保unknown，不释放借用root，不承诺不响应abort的有限排空。复用已交adapter close语义，若需改其方法签名另给准确缺口而不自行扩写。

最小双向stream门禁：分片/多帧/超限/坏包，单response与通知0，长prompt期间cancel/permission response可达，迟答无allow，更新写gate，broken pipe结算，EOF活跃/prepare与多连接隔离。B复签等待/关闭循环，D权限response失效，A准备/借用边仅新缺口。固定schema/本地传输/provider/官方client证据严格分开。

## 06:00 独立ACP CLI接线锁

批准E唯一新增src/cli/pilotdeck-acp.ts及tests/cli/E-phase4-acp-cli.spec.ts，沿E.md§15原root方案接已交adapter/transport；不改package.json bin、依赖、lock或其他原owner。可用既有tsx/独立编译输出运行新入口，不安装/写shared dist。入口在动态import宿主之前把console日志导stderr，stdout唯一协议writer；进程独占CLI修改console，作为库import不得启动/替换全局console或取得root。

固定宿主project root来自启动参数/cwd，严格校验且不由客户端提升范围。捕获createLocalGateway整个root及prepareAcpSession，adapter只借gateway。EOF/信号/输入输出失败统一停接并await本连接transport/adapter清理；CLI唯一owner在finally恰好一次await root.dispose，初始装配失败及接线中途失败也释放已取得root。stderr保持到清理结束，退出码保失败；不process.exit提前截断清理。root.dispose原吞错限制如实，不跨写扩大成全资源receipt。没有可响应abort的任务仍可能等待，不引入race强制假成功。

最小真实子进程验证：initialize/new及无provider副作用的输入拒绝，stdout逐行仅协议/stderr启动或迁移日志，stdin EOF正常退出、坏协议/输出失败、信号清理按实际可观测范围，临时宿主目录不碰用户会话。root exact一次可用注入root专项配合真实默认启动，两种证据分开，不能将注入计数说成默认全资源退出证明。模型生成不花真实provider额度，官方ACP client未安装仍缺证，不用自制client冒官方互通。E给原root生命周期接缝由A/B有限复签，发现需要transport可等待完成信号等准确接口缺口先报再锁，不擅自改已交其他文件。

### CLI所需transport完成接口

批准E追加原src/adapters/acp/AcpStdioTransport.ts只读completed:Promise<void>，constructor建立deferred并对原Promise挂handled catch避免尚无消费者时unhandled；不得用catch后的成功Promise替代公开completed。唯一原shutdown最终fulfilled/rejected时同结果settle，重复stop仍原共享Promise；completed在全部原清理等待后结束，不以EOF/stop调用发生提前结束。start/stop和资源owner不变，不另建生命周期。

E在原tests/adapters/acp/E-phase4-stdio-transport.spec.ts最小补成功与失败两分支：持清理gate时completed pending，释放后成功；在途新增cause/写失败原错误传播，stop与completed一致。CLI直接await completed，信号仅调用stop且处理其拒绝，finally root.dispose exact一次。禁止CLI再独立EOF/error决定完成。无重跑无关green。

## 06:30 A2A client-only原宿主授权接缝冻结

ACP本地CLI已限定收取；官方client因现有安装约束仍缺证，不反复探测或安装。推进P0-27剩余具体接口：E/A/D只读给现有原宿主配置→可信固定binding→A2A请求的最小可实施合同，B前期finite outcome候选继续采用，不重做泛化方案。首批本组三表文档writer，无新增生产；交付后协调锁具体文件立即实施。

选择client-only，首期仅宿主显式提供的固定endpoint/protocolVersion=1.0/JSONRPC及本地project/session/operation关联，不能把AgentCard地址或模型参数当授权。不得借PermissionContext/trustedContext principal伪造远端grant或tenant；不要求不存在的多租户体系。无凭据的已授权本地测试peer可先覆盖协议能力，远端需要凭据而宿主未供时明确不可用，AUTH_REQUIRED保等待，不从文本提取授权。不自动send/query重试，不重定向到未绑定endpoint，未知taskId不send探测。

E给A2AClientAdapter.ts候选构造/方法最小准确签名、固定v1 JSONRPC方法及现有fetch复用路径，先以受控localhost peer验证wire语义，不能冒官方peer。scope只表达现有宿主实际可证明授权范围及绑定，缺持久consumer能力不对SDK/AgentDefinition发布远端provider。A定位原配置/validated事实及原writer如何承接originSend/本次call/观察追加；D复签真实配置选择可授权什么、不能授权什么，给具体可实现缺口而非反复列缺shape。

下一实现优先冻结binding与无副作用card/query能力，再锁有副作用send的原准入/结果事实接口；不为了初始client primitive先跨改所有SubagentReport/Loop。原consumer最终仍需terminal/nonterminal/unknown，不把primitive单测当P0-27完整交付。保留所有部分验收及原owner，不建第二registry/history/ledger，测试不调用真实provider。

### A2A card/query primitive实施锁

批准E.md§18.1–18.4精确类型与两文件写集：E唯一新增src/adapters/a2a/A2AClientAdapter.ts、tests/adapters/a2a/E-phase4-client-primitives.spec.ts。采用固定v1 PascalCase GetTask及ProtoJSON，不0.3兼容回退；constructor无IO，宿主显式binding/scope/credentials深复制，card/query只单次请求，无send/cancel/自动重试/跳转。LocalIdentity四字段及FrozenBinding/CallScope按E/A同一导出类型，不另造scope。首primitive不验证持久出处，必须清楚标明host负责提供真实target，不能开放模型/SDK provider输入。

query exact call及完整target binding校验，originSend允许不同历史turn/operation但project/session相符；task/context响应核对、八态及unknown/401分开，unknown保同target旧confirmation。本地observedAt非远端顺序。只返回观察与localRelease，不写业务receipt/usage/append。card不能替换endpoint/授权/tenant，不从文本抽凭据；凭据不得进入结果或日志。

按§18.3上限：绝对deadline覆盖headers和body，响应1MiB/每实例8inflight，chunk先计界，真实await读取取消和reader释放，无race遗弃。dispose同步拒新并abort全部本地IO后allSettled，缓存同Promise，不发远端CancelTask。不配合signal的注入fetch不许冒有限释放保证。结果不持久缓存，无新task registry/history。

执行§18.4八组最小门禁与递归strict；localhost受控peer明确非官方互通。D复签scope/凭据来源，A复签identity/target归属，B仅取消/释放出现具体接缝时复签；未先锁的宿主配置、持久consumer、Provider/Loop均不改。后续send仍需原admitted确认及scope授权另锁。

## 07:00 A2A原query事实持久小批

批准A唯一新增src/session/events/A2AObservation.ts、修改原src/session/transcript/TranscriptEntry.ts、新增tests/session/A-phase4-a2a-facts.spec.ts。基于A.md06:30提案先限定action:'query'，不提前实现send/followup/cancel占位类型；沿E已真实导出LocalIdentity/FrozenBinding/RemoteTarget及QueryOutcome['observation'] type-only消费。首admission保存真实本次call、完整target、明确GetTask historyLength:0请求，不把宿主给定originSend称已由本项目执行或已存在send receipt。

原a2a_call_admitted/a2a_call_observed schemaVersion1，admit/append分别原commitTranscript单条expectedEntries完整确认；void/confirmation-only不成持久确认。借用原live writer，无新writer/store。追加观察须验证admission原ref及同call/target/binding，不能仅相信输入ref。unknown保旧confirmation，不能把观察持久化当远端成功、消费ack或授权。每次独立query call只能绑定其准确请求，冲突拒绝，重复同事实用原commit确认，不进行网络效果或业务终态消费。

readA2ATarget按明确admission/observation refs从validated原entries严格重建并核完整commit身份/输入/条目；多task不得取latest混用，缺/重复冲突/字段非法/跨binding拒绝。此恢复只证明原host已提供目标在本项目query事实中保存，不倒推本地send曾获授权；必须保存这一出处边界，不能产生send准入凭证。reader只读无新writer/恢复写，schema旧缺记录明确不可用，不自动迁移。

最小native JSONL保存→fresh reader精确同task恢复、两task不串线、同call重复/冲突、append ack丢失原完整entries确认、unknown保旧confirmation、伪ref/跨scope/缺条目拒绝、无模型/网络/业务消费。保存失败如实unknown不放宽原writer。A给精确最终输入/返回类型给E复签；如原commit接口不能在已锁文件满足引用验证，先报具体缺口，不跨写。E本批仅复签query类型/来源，不修改adapter或发布Provider；发送及业务终态消费仍下一批锁。

## 07:30 首次send合同冻结

A/E下一具体任务仅本组文档，立即对齐首次SendMessage（不含followup/cancel/Provider发布）的请求/结果类型、原send准入事实及live一次消费机制；沿原已冻结binding和准确v1 ProtoJSON，scope新增send须由host显式授予。B只复用finite outcome既有结论，当前不改SubagentReport/Loop。

采用宿主创建的一次live send执行闭包：原完整admitted确认后才能授予该次闭包调用资格，首次调用在任何await前同步标已使用，并返回同一执行Promise；同一live准入所有引用只能共享同一闭包，不能由可复制receipt重新构造闭包。cold admitted永不重建发送资格。若现有owner无法防同准入多闭包，须准确指出最小生命周期接缝，不把commit幂等称网络去重，不新建持久ledger。准入后到HTTP前再核原scope/binding/deadline/取消，未知发送及append失败零重发。

A只给原A2AObservation/TranscriptEntry精确send action兼容扩展方案，不改现query语义；E给SendMessage输入支持子集、task/message结果判别、观察来源/remote身份、direct message不造task、INPUT_REQUIRED/AUTH_REQUIRED保nonterminal，以及拟定live闭包所在原文件。请求有真实messageId、复制输入不存凭据/Signal；发送确认与观察append确认、本地release和业务消费独立。全网络结果无法确认时保原身份unknown，Task已知后后续显式query走已交能力，不自动查询/重发。

下一锁最小native准入→受控localhost单发送→原观察保存及冷读链，覆盖并发调用一次send、准入未知零send、效果后响应丢失/append ack未知零重发、cold无发送资格、direct message与等待不误终结。仅给精确签名/文件后锁实现，不重复泛化研究或旧green，不安装，不触真实provider或未授权远端。官方peer/业务consumer缺证独立，首send原语不能对外发布remote provider。

### 首次SendMessage实施锁定

批准E.md§21及A/D最终一致合同。E唯一原src/adapters/a2a/A2AClientAdapter.ts与新增tests/adapters/a2a/E-phase4-first-send.spec.ts；A唯一原src/session/events/A2AObservation.ts、src/session/transcript/TranscriptEntry.ts与新增tests/session/A-phase4-a2a-first-send.spec.ts。不得修改CommitReceipt、增map/ledger、宿主配置、Provider/Loop或SDK发布。

FirstSendRequest为E同文件导出的固定v1 text-only ROLE_USER/messageId/parts及acceptedOutputModes text/plain/historyLength0/returnImmediately true，A直接保存wire params无method wrapper；action send固定SendMessage，与旧query事件分支严格区分。A generic prepareLiveA2ASend<Live>(writer,A2ASendAdmission,createLive)只负责准入；本creator原save实际append成功fresh且完整entries+原read确认才createLive一次。pending/prior复用、cold、ack未知、creator抛错均不重建资格；同原live writer及native锁是适用前提，不以复制receipt/pre-read empty授予。

E唯一public prepareFirstSend(CallInput+writer+request)->{admission,execute}，private sendOnce；execute普通函数首次同步缓存含send+append的同Promise，失败不重置。A type-only引E类型，runtime单向；E负责一次观察append，A不再包装另一执行/追加循环。入口首await前快照call/binding/request/deadline/signal，HTTP前复核显式scope.send、closed、期限/取消和并发限额。无效或准入未知零HTTP，完整确认不保证远端副作用exactly-once。

FirstSendOutcome独立保存task八态/direct message无task/unknown、send_response确认来源、dispatch、本地release及observationPersistence。远端答复不是业务receipt，direct message不造task，等待不转成功报告；append未知保已获得send结果/身份及unknown，零重发或自动query。后续query仍显式原接口，不把send_response伪成task_query或未经锁定扩previous类型。冷read只事实不live；send与业务终态consumer分开。

最小联合门禁：native准入→localhost单次SendMessage→原观察冷读；并发prepare仅唯一fresh creator、同execute严格同Promise且1HTTP/1append；准入ack未知/cold/creator throw零新资格；输入变更与HTTP前过期/取消/closed拒绝；发后丢答/append失败原错及零重发；task/direct/等待/unknown准确、旧query适用回归最小。A/E互签事实与唯一执行边，D scope/凭据，B仅具体等待释放接缝。受控peer非官方互通，不发布remote provider，不安装或提交部署。

## 08:00 原task CancelTask合同与接缝冻结

首次send限定收取。下一有界批为显式远端CancelTask，不开放followup/Provider或业务consumer。依据权威module-entity-contract A2A取消仅远端确认才已取消，连接关闭仅本地释放。A/E本轮先各自组表给精确签名及判别联合，收到即锁生产；不重做已交首次send研究。E候选唯一原A2AClientAdapter.ts及新tests/adapters/a2a/E-phase4-cancel-task.spec.ts；A候选唯一原A2AObservation.ts、TranscriptEntry.ts及新tests/session/A-phase4-a2a-cancel-facts.spec.ts。其他原文件不扩写。

采用固定1.0 CancelTask、准确已知task及完整binding/context/originSend，不得以未知task探测或自动send/query/retry；host scope须显式cancel，不从card/query/send成功推出取消资格。准入/一次live闭包/观察沿首次send原native commit fresh creator与同Promise机制，冷admitted与可复制ref不得mint。A给最小复用原helper方案，禁止第二ledger或把独立取消call冒首次send。每个取消新call与目标出处准确关联；保存的host_query_fact仅证明host提供目标，local_send_observation也不得把not_sent/unknown无task伪成已知目标。给出接受出处的明确条件，不新造远端授权体系。

CancelTask成功响应只按实际固定规范task状态/身份确认；仅准确远端CANCELED标远端取消确认，其他终态保实际状态，不推已取消。请求拒绝/断答/超时/本地abort均保unknown及同target最近确认，来源cancel_response与send_response/task_query严格区分。不得把本地dispose发成远端CancelTask；dispose仍IO范围，writer等待另由execute承担。HTTP前复核显式scope、原binding/call、期限、signal/closed；发后响应或append未知零重发。保凭据安全日志与原有限IO上限。

最小门禁为native准入→受控localhost一次CancelTask→观察保存冷读，同execute并发仅一次HTTP/append；cold/准入未知零HTTP；task/context/binding不符拒绝；准确CANCELED、已completed/不可取消错误、发后断答、本地abort不误远端取消；append未知不重发；旧send/query仅受影响最小验证。A/E互签事实类型，D仅cancel scope/目标出处，B仅新增具体等待边。先在组表交准确签名，协调立即锁实施；官方peer与provider缺证不阻断该本地链，不安装、不部署。

### 08:00 CancelTask目标条件裁决及实施锁

裁决采用D.md08:00条件：validated host_query_fact经原完整commit与准确refs核读，保存准确host-provided target即可接受，即使query current unknown且没有lastConfirmation；不增加“必须曾获远端真实确认”前置门。理由：权威A2A契约把宿主固定scope/目标绑定与远端任务状态确认分开，原query事实已明确只证明宿主提供目标；取消成功与否由这次真实响应核对，任务不存在不构成重发或探测授权。cancel仍须本次host显式scope.cancel、四字段call及完整binding一致。previousConfirmation可选，有则必须准确同target并保真实来源，不能补造。local_send_observation仍仅current task/send_response可提目标，direct/unknown无task不接受；cold事实可供目标，cold取消准入不能mint live。

A/E已回交的固定CancelTask params={id}、result直Task、cancel_response独立来源、原fresh generic与同execute覆盖append合同批准实施；先将最终准确类型落各组表后直接开工，不再等待第二次启动批准。E唯一原src/adapters/a2a/A2AClientAdapter.ts与新增tests/adapters/a2a/E-phase4-cancel-task.spec.ts；A唯一原src/session/events/A2AObservation.ts、src/session/transcript/TranscriptEntry.ts与新增tests/session/A-phase4-a2a-cancel-facts.spec.ts。A仅type-only消费E导出类型，E runtime复用原A helper，无第二ledger/registry，不改CommitReceipt/配置/Provider/Loop。旧query/send接口及原operation key保持。

复验必须包含validated query unknown无lastConfirmation但有准确target仍能在显式cancel准入后单次请求，以及无scope/错误binding、send direct/unknown无task零请求。按上一节原native→受控peer→保存冷读门禁验证其余fresh/同Promise/取消确认/unknown/append边界，只跑新增与受影响最小旧例，保原失败。A/E互签来源与执行，D复签实际scope及目标条件，B按新增等待链有限复签；实现、动态、官方peer分别记，不提前认定通过。

## 08:30 followup及业务接入精确准备

CancelTask原事实及受控本地attempt限定收取，A/E/B/D最终签齐；验收表与E§24.3保留完整边界。下一实际缺口为同原task显式补充输入及原业务owner消费，禁止把primitive交付当P0-27完成。

A/E本轮仅各组表冻结followup最短准确签名：固定1.0 SendMessage带原task/context及新的真实messageId，text-only；显式host scope与本次call，不把INPUT_REQUIRED当发送授权，不以任务文本完成AUTH_REQUIRED。目标必须经原validated事实准确重建，不能以unknown无task造新任务。区分“发送至原task”与允许创建新task的协议语义；若规范允许响应不同task，明确首期如何拒绝/保unknown及原attempt身份，不静默改binding/originSend、不因拒绝结果而重发。准确八态/known terminal是否允许续接按已锁标准说明，普通选择在本组给具体建议，不向用户索取。

继续复用原fresh private核心/唯一execute含append，冷admitted不得mint，unknown/append未知零重发；每次新业务输入是显式新call，不是旧send重试。事实来源保send_response及真实目标/本次message身份，不扩旧query source以方便拼接。候选E仅原A2AClientAdapter.ts及新tests/adapters/a2a/E-phase4-followup.spec.ts，A仅原A2AObservation.ts、TranscriptEntry.ts及新tests/session/A-phase4-a2a-followup-facts.spec.ts；签名齐后协调立即锁实施。本轮生产尚不开放，无新ledger/registry。

B独立仅B.md将既有finite outcome提案收敛成真实最小接口/精确文件及测试路径，面向已交send/query/cancel结果和上述followup：INPUT_REQUIRED/AUTH_REQUIRED及unknown有限返回不触发成功report/observer/完成hook；真实终态只由原结果owner消费，重复查询/恢复不二次消费；remote结果、本地release、观察持久确认分别处理，缺usage不可补造。定位原SubAgentSession/OneShot/Provider及原持久消费接缝，不新建第二消费ledger，不扩大Loop重构。A同时给原host持writer覆盖prepare/execute生命周期与单次消费事实的准确接缝；E给固定binding宿主装配唯一owner候选。此准备是实际未完依赖，非泛化盘点，必须给可锁实施的短签名与原代码位置。

沿当前环境仅native/受控localhost验证，无真实provider支出或官方peer冒称；标准资料不足只挡对应能力。各组核实际goal状态，旧blocked不能恢复/修改时如实保留继续本次授权，不假complete。无新跨组公共文件写权；新catch沿已存在日志helper，不重复创建用户早已批准的helper。

### 08:30 followup实施锁

批准E.md§25已由A直接接受的最终类型、三个事实helper与prepareFollowup入口。E唯一原src/adapters/a2a/A2AClientAdapter.ts、新tests/adapters/a2a/E-phase4-followup.spec.ts及E表；A唯一原src/session/events/A2AObservation.ts、src/session/transcript/TranscriptEntry.ts、新tests/session/A-phase4-a2a-followup-facts.spec.ts及A表。A把已一致短合同补落组表后直接实施，不等待再批准。

独立followup scope；固定SendMessage带准确原taskId、已有context及host新messageId/text与固定configuration，禁止context-only创建路径。已知四终态（含unknown所保旧终态）零HTTP，query无确认host目标仍可显式attempt，不称远端存在。send/query source原refs完整核读，previous准确派生不可省略/改标；无context由同task实际响应学得。响应同task八态或同task关联message准确区分，message非终态；异task/context或无task直答为unknown，保原身份/旧确认零重发。首次send来源新messageId须不同，query无历史ID不冒全历史去重。

原prepareFresh与同execute包含HTTP/append继续复用，cold不mint，append未知不重发，dispose只IO。执行§25.3最小native/localhost/冷读、准入与终态负例、同Promise、快照/取消/期限/错响应及最小受影响回归和strict；A/E互签，新增scope由D有限复签，具体新等待边交B，不扩大旧green。源限制仅send/query，后续通过显式query获得下一准确来源，不增递归历史。

宿主装配及terminal consumer仍仅准备，不因本锁获得Factory/OneShot/消费事件生产写权。A/B对齐稳定消费身份和原commit后另锁；不伪造SubagentReport必需usage/turns/duration，不将持久消费事件当外部hook exactly-once。

### finite outcome与原终态消费实施锁

followup限定收取后，批准B.md08:30最终准确finite类型/consumeA2AObservation及A/B共同read/load/consume合同实施。B唯一原src/agent/sub/SubagentProvider.ts（只新增finite类型）、src/agent/sub/OneShotSubagentPort.ts（host-only独立消费入口）、新tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts及B表；A唯一原src/session/events/A2AObservation.ts、src/session/transcript/TranscriptEntry.ts、新tests/session/A-phase4-a2a-terminal-consumption.spec.ts及A表。followup已退出，无并发同文件writer切换。

四类原事实send/query/cancel/followup按准确source完整commit读回，不能凭confirmed标签直接消费。waiting/unknown/message均不进旧report/完成事件/hook/observer；当前真实四terminal且原观察已确认、本地release已确认才消费。旧confirmation不得冒当前terminal，remote validated事实与localRelease/消费unknown分开保留；usage unavailable，不造turns/duration。首批terminal同样零旧hook/observer，仅原权威a2a_terminal_consumed事实。

稳定consumer完整六字段含首host turnId、完整binding八字段及taskId按固定顺序canonical，后续call/ref/state/context不换键；同consumer/task跨query及恢复单消费，不称全局task一次。事件沿原commitTranscript完整entries/post-read，同state且context兼容的已存赢家返回already，已知context冲突或终态冲突unknown；并发payload争用后只读原完整赢家，不建第二ledger。非法source/身份拒绝，B有限unknown保安全日志；ack未知不派网络或hook。

执行B表列明的native新增门禁和A完整commit/竞争/冷读专项，包括多refs并发仅一事件、冷恢复、冲突、ack未知、读写gate未结束不先返回、原consumer字段及binding核对。只新增/受影响最小检查及strict，A/B互签；不重跑无关green。宿主Factory/active drain、Provider发布、旧run/result/fork/Registry/Loop/工具仍不写，另锁实际装配；借用writer不dispose，host必须prepare+execute+consume全部结束后才原storage close。本锁不宣称端到端装配或外部effect exactly-once。

## 09:00 宿主固定binding与完整执行drain接线准备

followup及finite消费本地批均已限定收取，下一具体未完项为真实宿主装配。A/E/B本轮仅各组表给最短可锁接口与精确writer；不重复协议设计/旧green。原ProjectSessionFactory.ts始终A唯一writer，E此前“宿主owner候选”不是文件writer转移；ProjectSessionRuntimeBundle/ProjectRuntimeRegistry及相关原装配文件保持E，OneShot/SubagentProvider保持B。任何新增helper先给路径owner，禁止同文件并写。

A主导原Factory createSession/recreateSession/composeDisposer与准确storage.transcript接缝，给宿主可调用的一次操作入口如何在原session生命周期注册：停止准入须同步，prepare→execute含观察append→finite consume全程实际await，最后才能原storage close。prepare未入writer、HTTP持门、append/consume持门和recreate/rollback均须有明确先后；adapter.dispose只是IO，不能据其返回就关闭writer。借原生命周期，仅有界活动Promise跟踪（如确有必要）不得演成业务registry/history。原session.dispose先于configuredDisposer的顺序是否导致等待环须实查，不能凭候选顺序声称安全。

E给可信host选项的固定endpoint/card/protocol/credentials/实际generation到Factory的准确类型与原注入路径，以及原adapter send/query/cancel/followup到OneShot finite的最薄组合；不从模型/card选择目标，不默转generation字符串为数字，不用第二registry。缺配置明确无能力，不影响普通session；冷恢复只核原facts，不重建旧live/自动send。query观察也必须原准入/append确认后交finite，不遗漏query当前只primitive这一接线差异。首批宿主程序接口可以保持host-only，需真实可达入口及完整本地链，不把测试私自拼接称实际装配。

B给已有finite方法的真实实例获取与原活动run/释放接缝，核A/E拟定stop/abort/await顺序不互等；保持旧report/hook/observer0、不公开远端Provider到模型或改工具。D仅在最终host选项/固定scope签名齐后复签实际授权来源，不重复泛化权限审核。普通技术选择由协调锁定，无需用户审批。

准备交付须列新增/原文件精确写集、create/recreate/失败rollback实际调用顺序及最小门禁：原Factory实例和native storage+受控peer正常send→有限结果；等待零完成；原task query终态单消费；持prepare/append/consume gate时close不得越过，dispose先拒新并让原IO取消实际结束；另一session隔离；缺配置；冷恢复零重发。不要求无响应peer的虚假有限排空、不安装或真实provider消耗。签名齐立即锁生产，仍未完成的外部互通单列。各组核真实goal工具限制继续原授权，不假complete。

### 09:00 A0900-final-1正式实施锁

A/E最终表及B原listener/finite接缝有限确认已齐，批准按A0900-final-1立即实施。精确写集：A原src/cli/ProjectSessionFactory.ts、新tests/cli/A-phase4-a2a-host-lifecycle.spec.ts及A表；E原src/cli/ProjectRuntimeRegistry.ts、src/cli/ProjectRuntimeResourcesBundle.ts、src/cli/ProjectSessionRuntimeBundle.ts，新src/cli/SessionA2AOperation.ts、新tests/cli/E-phase4-a2a-session-operation.spec.ts及E表。两表测试命名交叉由本节统一：A采用host-lifecycle，E采用session-operation，不另建同义专项。B/D仅相关有限复签，无生产写集。

固定selection回调由原Registry选入runtime.a2a，原UUID与safe integer generation同次分配，UUID进入bindingId；缺配置无能力，不parse UUID。E helper纯四操作到finite组合，query必须原admit→query→append→finite；凭据仅私有快照。A exact原writer/compose后真实OneShot实例，原Handle只读a2a交叉返回，无第二session registry。staged禁操作，原构造成功才publish/activate；活动execute/recover总上限8，首await前捕获输入并同步登记完整Promise，原signal/期限保持。recover必填真实localRelease，cold缺证unknown不消费终态，无网络。

早listener必须active期注册，同步stop→显式handle.abort→return完整drain，原Handle实际await后才session.dispose/TurnRunner transcript.close；不等待handle.run/maintenance/idle/dispose、不新增核心hook。configured不是早屏障。configure失败零active且原disposer不丢；发布失败先await原Handle.dispose再rollback；recreate旧release/drain结束才新storage。独立bounded在途集合只生命周期，settle删除，不成为结果/history/retry store；所有client释放和prepare/execute/append/consume真实结束才允许close。若原owner路径不能保证上述顺序，准确报缺口，不用吞错/race假排空。

执行两组最终表所列真实原Factory/native/localhost正常四操作与finite、waiting零旧完成、query单消费、各prepare/IO/append/consume gate关闭顺序、提前取消session/maintenance、缺配置/隔离、staged/发布/recreate失败回滚、冷recover零网络和新generation拒旧事实门禁。保失败与catch语义，仅新增/受影响最小验证及strict；A/E互签，B等待边及D可信选择/scope只读复签。不得把pure helper测试称Factory装配；官方peer/真实provider/SDK模型入口未认证仍单列，不安装/部署/提交。

## 09:32 条款与日志收口复核

A0900-final-1已限定收取。当前进入已授权阶段4逐条收口核对，非开放搜bug或新增阶段5。各组只写自身组表，将原阶段0来源/ACP十一类/ME A2A-T1–T5对应到实际符号、已有最小原出口、能力声明以及未完格；实现未完成、实现可用但外部缺证、显式不支持分别写，不能用测试数量或host-only接口覆盖缺失条款。发现可独立执行的具体缺口给最小修复/验证与准确writer，协调锁后继续；只依赖禁止安装/外部client/provider的格保缺证，不反复探测。

E负责完整ACP十一类与A2A-T1–T5映射，特别load/可选能力拒绝、card是否实际进入激活路径、四场景初始化/断连取消/卸载/替换及只支持client-only/host-only边界；不得把primitive有card与宿主已做card准入混为一谈。A复核原事实/恢复/单消费、Handle释放与raw路径的适用边界；B复核有限结果/原重试owner/等待及完成屏障；C复核最终内容和usage来源沿mapper→adapter→finite未发生扩大，不要求重跑旧green；D复核scope/MCP/资源原来源及外部Linux等缺证范围。

各组同时核本阶段新增/改动生产catch及Promise.catch，按原catch-logging.md writer纳入自身既有覆盖清单，给日志等级/关联字段/原取消fallback语义、底层防递归和stdio边界实际结论；旧全项目未收范围不能仅凭新增文件都覆盖宣布完成。A/B/D优先沿刚交源码只核增量，E含新CLI/adapter/host helper，C仅本组既有清单及内容链，无跨writer修改。记录准确未核/排除边界，禁止为补工件重跑已绿。

本轮仅文档复核，不启动全套验证/部署/安装/提交；有具体生产缺口另锁。核真实get_goal并保持旧blocked工具限制，不假complete。所有必要可执行缺口处理及总表逐条结论之后才阶段4限定收口、总报告并删除心跳；现阶段仍不宣布通过。

### 09:32复核缺口：D日志窄修与card激活准备

D两新增handler缺日志属已授权日志范围，批准D唯一修改src/mcp/runtime/McpRuntime.ts、src/mcp/client/McpClient.ts及新增tests/mcp/D-phase4-discovery-logging.spec.ts和D表。discoverTools取消在throwIfAborted前记录debug，listTools取消debug/其他异常warn且serverId准确；callWithReconnect仅实际signal.aborted时日志降debug的窄调整可同批，不改重连/timeout分类、缓存、等待、原reason或fallback。沿原安全日志helper，禁止日志失败覆盖业务错。最小两handler取消/故障日志等级关联、原错/reason及日志sink失败语义验证与入口strict；仅确有行为影响才补原SDK取消定向，不重跑整套。完成后更新D本阶段覆盖增补，旧全域计数不冒新全量认证。

另确认ME A2A-T1缺口：primitive.card存在但宿主激活未接card校验。E仅先在组表给现有card结果/固定selection必需能力/激活最小准确签名与写集；A只读协作Factory早发布/失败rollback接缝，原Factory仍A唯一writer。卡片只发现与兼容性判定，不赋scope、不重绑endpoint、不自动安装。缺卡/不兼容/缺真实必需能力须拒绝激活零send，不能要求标准未规定的自造能力位；使用已冻结版本准确能力字段，query/cancel标准基本方法与可选streaming区分。准备IO纳构造取消/清理，不能先发布可用host再异步校验。短合同齐立即锁实现，其他收口复核继续独立进行。

### 09:32 A/B增量catch日志实施锁

B唯一原src/agent/sub/OneShotSubagentPort.ts及原tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts和B表：两finite catch接原cause交既有safe helper，不造synthetic error代替；consumer验证后缓存准确sessionId/turnId等允许关联字段，验证前不凭未验证输入伪造ID。异常warn，只有可可靠识别原预期取消才debug，不按dispose情境猜。保invalid_source/append_unconfirmed与remote事实及零旧完成行为。仅增补受影响日志case、sink失败隔离及strict，不重跑完整九项。

A唯一原src/session/events/A2AObservation.ts、src/cli/ProjectSessionFactory.ts、新tests/cli/A-phase4-a2a-catch-logging.spec.ts及A表，按A.md09:32的13handler准确增补：每catch/Promise.catch明确日志，原cause及已验证原关联，删除active等清理catch也不得以不成立的上层免重复假设漏记。allSettled失败用原统一安全出口保每失败诊断但不新造业务错误/更改聚合。沿现有helper防递归，不写stdout、不泄凭据，不改原unknown/fallback/drain/聚合及原错误身份。测试只新增实际handler取消/异常/关联/日志sink失败与原返回/等待保持及入口strict，不重复全生命周期green。

A日志窄修与后续card Factory写入须同owner顺序进行，先完成日志改动再接card，测试路径独立；当前card仍仅合同准备，不借日志锁扩大接线。完成后各组更新本阶段原清单，旧全域未核边界保留，不把日志数量当全项目认证。

### A2A-T1发布前卡片校验实施锁

批准E§29.1准确verifySessionA2AActivation签名与A staged verify生命周期。E唯一原src/cli/SessionA2AOperation.ts、新tests/cli/E-phase4-a2a-card-activation.spec.ts；A唯一原src/cli/ProjectSessionFactory.ts、新tests/cli/A-phase4-a2a-card-activation.spec.ts；各自组表。A先结束已锁日志窄修再顺序接本批，不同owner不跨写。各自原host专项仅必要GET fixture调整及受影响定向，不另开全套。

同固定binding/credentials的card-only client一次GET，原readCard与独立localRelease均通过，文本profile满足真实模式兼容后才发布；query/cancel无自造能力位，不要求可选streaming/push/extended。空skills沿defaults，非空至少同一skill有效输入输出支持text/plain，override规则沿固定规范；非法模式拒绝，不以卡片扩大scope或换endpoint。行政call使用固定project/session、明确activation标记及新UUID，仅构造范围不写业务turn事实；私有30秒deadline与原host controller，不能声称外部caller取消接口已存在。

完整未发布Handle上staged校验task/client首await前纳原Set，early stop/abort/drain覆盖，校验与client.dispose结束并复查active/staged才publish。失败清IO后原Handle.dispose再rollback，无自身drain/Handle反等；recreate先旧释放才新GET。按§29.1真实原adapter/Factory/native/localhost好卡、缺卡/不兼容/模式拒绝零业务POST、持GET取消/期限/cleanup失败/替换顺序最小门禁及strict；A/E互签，B等待与D能力来源按新增边有限复签。未验收前不得将此前host批补称已做card准入。

### E阶段4日志与ACP业务错误码窄修锁

批准E§29.4已逐分支定位的日志修补：唯一原src/adapters/acp/AcpGatewayAdapter.ts、AcpStdioTransport.ts、src/adapters/a2a/A2AClientAdapter.ts、src/cli/pilotdeck-acp.ts、SessionA2AOperation.ts；新增tests/adapters/acp/E-phase4-catch-logging.spec.ts、tests/adapters/a2a/E-phase4-catch-logging.spec.ts、tests/cli/E-phase4-acp-cli-catch-logging.spec.ts及E表。逐handler/Promise拒绝/allSettled失败明确原cause安全日志、准确已有call/session/run/request关联，可靠signal取消debug，未知异常与cleanup失败warn；不dump payload/凭据，不改业务异常/unknown/同Promise/释放/重试/stdio语义。completed空catch等也明确路径，日志不能反等shutdown或递归。只新增遗漏路径定向与sink失败/原语义/strict，不重跑旧全套；原Gateway等级另给确切分支依据后单锁，不借本批跨写。旧机器表仅按本阶段增补，不能拿旧unresolved为空宣布新范围完成。

另批准E§29.5同原AcpStdioTransport.ts及原tests/adapters/acp/E-phase4-stdio-transport.spec.ts的业务错误码窄修，按顺序与日志同writer编辑：标准四错误码不变，普通业务1000+安全data.pilotdeck，真实缺认证才-32000，当前不从一般错误猜认证。只允许原code/已知runId/原合同宿主核对标记，不造身份不泄raw cause。新增/受影响分类例与session/load和已声明不支持方法-32601零业务调用矩阵，不打开load、不扩domain接口。日志与协议改动、验证分开记原出口，受影响后只作必要定向回归。

E§29.3已指出运行时Task.artifacts到finite交付未接，纯mapper不等实际交付。C本轮收口复核须具体判定原T3对当前非streaming profile的必需范围，给准确已有Task snapshot/内容来源与最小原owner接缝；不可直接以streaming不支持豁免非流式产物，也不默认要实现所有流。签名/必需范围明后协调另锁，暂不扩生产。

## 10:02 T3非流式产物闭环合同准备

采用C最终T3裁定：原Task快照保留不等内容校验/持久交付，非流式artifacts属必需本地缺口，继续修复，不因无官方peer停止。E/A/B仅组表对齐最小准确签名，C内容复签。E原A2AContentMapper一次Task产物投影、A2AClientAdapter四Task出口及SessionA2AOperation；A原Observation/Transcript；B原Provider finite类型/OneShot，各沿唯一writer，生产须签名齐再锁。

远端状态与内容支持/持久/交付分开，不将unsupported改成远端未完成、不重发；纯Task快照不是chunk，不造append/last/context/PartID。text及URL引用首期，保task/artifact/part index/call/source、顺序与输入隔离，零URI读取；非法或raw/data整批内容不支持，无部分成功。缺/空artifacts明确空快照，缺历史不冒全量。原观察commit保存准确内容及冷读，不能新建ledger。旧观察无内容字段保持明确unavailable兼容，不补造空成功。

特别给跨新query refs/冷恢复的内容重复与变更语义：原状态terminal_consumed不等内容交付；不能用已消费terminal吞掉后续实际新内容，也不能拿每个query ref当新内容重复交付。给现有原事实owner可实现的稳定内容身份/确认范围及冲突判定，禁止另造自动poll/retry/history。首批可返回不可变已保存内容视图，但必须准确区分视图读取与产生一次交付副作用，不能对零外部hook路径自称交付exactly-once。所有usage仍unavailable。

最小门禁须实际已装配handle/native/localhost两artifact重复文本+URL、冷load/finite正文、unsupported但保真远端终态、四Task出口共用、空/缺、重读/新refs不冒重复消费及metadata不计账；旧green不复跑，必要新日志同步。短合同给精确类型/写集/专项后立即锁实现；当前仅文档，不扩流式/history全部消费/模型Provider。

### T3非流式Task内容正式实施锁

C已实读E§30.1–30.4及A/B最终表并有限确认，批准三组立即按最终合同实施。E唯一原src/adapters/a2a/A2AContentMapper.ts、src/adapters/a2a/A2AClientAdapter.ts、src/cli/SessionA2AOperation.ts及新tests/cli/E-phase4-a2a-task-content.spec.ts；A唯一原src/session/events/A2AObservation.ts、src/session/transcript/TranscriptEntry.ts及新tests/session/A-phase4-a2a-task-content.spec.ts；B唯一原src/agent/sub/SubagentProvider.ts、src/agent/sub/OneShotSubagentPort.ts及原tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts增量pattern task content view。各组只写自身表，C仅内容复签。

唯一类型名A2ASavedTaskContentView，A readA2ATaskContent(facts,source)纯读，B必填contentView、Input不变；先原完整exact refs load再同captured source取view，位于release/current/consume分支前，后续unknown/already保持view。E mapper返回Result<A2ATaskContent>：身份不足外层失败，合法Task坏产物整批unsupported保真state；缺/空artifacts合法空快照，旧观察无字段not_recorded。四Task出口共用投影进入原observation.taskContent及同commit，snapshot.content必填。A保存严格校真实current/task/context、唯一artifactId/序号/part位置、完整JSON与usage unavailable，非只看union壳。

来源坐标不当版本，已知context冲突拒绝；新refs内容变化可见，旧refs/cold原文，同ref冲突原commit拒绝。不造hash/版本API/ledger、chunk标记/PartID/URI读取；saved view无内容交付副作用，terminal去重不吞新正文，不宣外部exactly-once。不扩streaming/history/status.message/旧report-hook。

按C最终门禁及三组短合同新增定向和strict：真实已装配handle/native/localhost有序两artifact/重复文本/URL、四Task出口、unsupported保状态且无部分内容、空/缺、原观察冷读、view在release/consume unknown及already时保留、新refs变化与旧refs不变、metadata不计账。只跑新增及具体受影响最小回归，新增catch同步日志；A/E/B互签、C最终内容复签，原T3 P2待完整实际证据再关闭。

## 10:32 剩余门禁与日志清单归并

T3具体P2已由C实际复核关闭，原表过时在途段保历史，以acceptance末节为当前。剩余可执行验证缺口为E§29.3 T2同context多task完整宿主交错；批准E仅原tests/cli/E-phase4-a2a-task-content.spec.ts新增一个有界集成场景和E表，无生产改动。实际Registry/Factory/handle/native/localhost，同context两task独立origin/call，交错query及内容快照、每task终态单消费与同consumer新refs重复、冷recover零业务HTTP；断言target/内容/确认不串线，context不能作唯一键。只跑该新场景及入口strict；若发现生产缺口先报原writer最小修复，不顺带开放功能。

日志最后归并沿phase1已声明静态收口作为历史基线，不重复审全部旧handler。A–E各自在phase4新增同名字母catch-delta.json（A-catch-delta.json等），仅汇总阶段2–4本组新增/改动生产路径相对原清单的去向：path、原writer、原基线清单指针、handler新增/修改/零增量、已有人工语义复核及原验证引用、排除理由/动态限制、已知未核具体点。未知不得填0或沿用旧unresolved空。C零生产阶段4仍核阶段2新增两catch有去向；各组只基于已掌握精确改动与记录补清单，不写他人文件，不重新跑generator覆盖历史。协调按这些可读增量与旧reconciliation做路径/owner合并，发现明确漏项再定向处理。

E同时给原Gateway两处guard/pump debug分支的实际错误/取消分类结论（§29.4此前未认证），仅只读本组表，必要原文件/符号准确后另锁。本轮其他生产不改，不重跑旧green。各组更新当前实现缺口/外部缺证结论，旧goal限制如实保留；该清单是静态覆盖证据而非全平台动态证明。

### Gateway两处日志等级窄修锁

E10:32定点核实原InProcessGateway.submitTurn的guardTripSettlement.catch与末await pump.catch可接持久/清理失败，固定debug不准确。批准E唯一原src/gateway/client/InProcessGateway.ts这两handler及新增tests/gateway/E-phase4-settlement-logging.spec.ts、E表和E-catch-delta.json。两处默认warn；只有能从当前作用域严格证明同一捕获取消reason的预期取消才可debug，不用AbortError名字或已有上层warn泛化豁免。若无可靠关联就保warn，不为分类另建取消状态。保原cause/runId/sessionId、confirmationFailed、返回undefined与实际await、失败隔离和原清理顺序，不扩其他Gateway逻辑。最小定向证明guard持久失败与pump finally失败为warn、安全关联准确、确认仍unknown及原等待不提前，sink失败不改变原结果；入口strict，不复跑Gateway全套。
