# D 协议修复

状态：本域生产修复和定向验证完成，交C/E候选复签。实际get_goal=null后创建新有界无预算修复goal；审计已交付，原audit不修改。基线c2ce6d275，初始tracked dirty仅原pnpm-lock.yaml，保留。

## 唯一写集与关闭条件

- D-MCP-01：src/mcp/client/McpClient.ts、runtime/PluginToToolBridge.ts及D定向测试。派发后异常不重发，保unknown；discovery查询重连与写调用分离，前置拒绝不冒unknown。
- D-LSP-01：src/lsp/provider/NodeStdioLspProvider.ts、runtime/LspService.ts及D定向测试。pre-spawn等待纳入drain，closed拒新进程，释放等待child close，dispose共用promise。
- D-INT-01：src/tool/elicitation/PilotDeckElicitationChannel.ts、builtin/askUserQuestion.ts、builtin/planMode.ts、src/agent/modules/interaction/durableElicitationChannel.ts及durable测试。父turn与真实callId独立传递，缺父turn不拿callId冒充；session类型/recorder保持A writer。
- D-TOOL-01：src/tool/registry/ToolRegistry.ts及D定向测试。replace先验证，冲突不改原目录/句柄，正常自有alias替换保持。
- D-NET-01：src/network/fetch.ts及D定向测试。JSON body包含于原deadline/abort scope，不新增body重放。
- D域manifest/entity：沿现有moduleAssembly、RuntimeObservation与原事实producer。新增写集为McpRuntime.ts、ProjectMcpRuntimeProvider.ts、ToolRuntime.ts、durablePermissionAudit.ts、ExecutionWorldBundle.ts、ProjectExecutionWorldBundle.ts、ProjectRuntimeResourcesBundle.ts、ProjectSessionRuntimeBundle.ts、SessionInteractionBundle.ts、SessionMcpRuntimeBundle.ts、SessionToolCompositionBundle.ts及既有LSP文件。domainPorts由E独占实现KM producer；A recorder/SessionBundle/ScopeBundle不由D写。不增store/registry/ledger/history。

最小验收：原反例修后断言+所改模块既有定向回归，稳定工件保首失败；C独立复签、E统一受影响产品。只已有环境，不provider/安装/commit/push/deploy，不修改dirty lock/shared dist/node_modules。Linux/nsjail/跨主机外部缺证分列，不用46身份缺证停具体修复。

## 实际修复

| ID | 修后行为与原反例验证 |
| --- | --- |
| D-MCP-01 | callTool只派发一次，派发后SDK失败携result_unknown，bridge/ToolRuntime保留同call身份。原SDK InMemory server先产生effect再报session-expired，修后effects=1且error.code=result_unknown；前置abort无额外effect。discovery保留独立重连。close封口并共用promise，等待连接、当前和retired transport清理；清理失败向owner拒绝。runtime stop等待所有client再聚合异常。 |
| D-LSP-01 | query的read/prepare全程纳入pending，dispose封口、等待pending，prepare后复查disposed；同promise且finally清理后才从active移除。实际child close纳入LspProcess.dispose。原gated prepare反例修后dispose保持pending，release后拒LSP_DISPOSED且spawns=0。既有真实Node LSP初始化/文档/位置/timeout回归通过。 |
| D-INT-01 | request新增turnId，builtin使用context.turnId和currentToolCallId分别传递；durable缺父turn拒绝。原ToolRuntime→ask_user_question→原recorder/transcript保parent-turn与actual-call，公开question查询同样保两者。失败receipt拒绝聚合上抛并观测unknown，不谎报已持久failed。 |
| D-TOOL-01 | replace在移除旧注册前核新alias与其他name/alias冲突。拒绝保持原definition、alias owner和registration.active；正常自有alias替换通过。 |
| D-NET-01 | JSON消费body位于原controller/deadline作用域；开始消费后不重试body。真实local HTTP先headers后gate body，headers后abort/timeout均及时reject。流式networkFetch仍只以headers返回，未把该结果声明为body完成。 |

## 原 Manifest 装配

所有本域新version=1均是此处明确的本地host Port合同版本，不从MCP/LSP/HTTP wire版本推导。仅记录选中的原owner，不建立新registry。

| 原装配点 | 实际记录和校验 | 边界 |
| --- | --- | --- |
| SessionInteractionBundle | 原构造前validate permission/profile policy/deadline/question；question有真实answerer才记录，显式依赖policy/deadline；与原hook records共同校验 | pure policy无独立实体；reconnect由A原ScopeBundle补effective port的8方法/owner records，pending bindings诚实incomplete |
| ProjectExecutionWorldBundle | 原stage前world+base registry records，registry依赖world；返回world原Port方法检查 | native标createNodeExecutionWorldBundle；application factory只标注入点身份，不冒第三方版本；内部fs/process/workspace等substrate不机械另造module/entity |
| SessionToolCompositionBundle | 原compose前session catalogue records；保final registry转移给Agent scope、失败释放intermediate的原owner | ToolRuntime/registry runtime依赖记录由A在原ScopeBundle补，不在D重复建owner |
| McpRuntime / ProjectMcpRuntimeProvider / SessionMcpRuntimeBundle | native client创建前验证server records；project/session factory调用前验证McpRuntimePort记录；返回对象检查真实必需方法，失败沿原stop清理 | custom factory标host注入点并保内部未声明gap，不伪造具体实现身份；原lease管理共享/会话生命周期 |
| LspService / native provider / Resources | service factory前validate service record；native provider factory前record；registration验证provider映射与真实方法；scope按原project/session | native createNodeStdioLspProvider身份明确；注入provider实例ID仅为注册ID，implementation用host-selected:LspProvider，不混作实现版本 |
| Network helper | 非注册式可替换module，fetchImpl是单次调用参数，N/A独立持久manifest | 网络事实由原helper emit，不增加网络registry |
| KM | E独占domainPorts的真实原factory records与knowledge.operation producer | D只交接，不越权写公共文件/外部KM，也不复制KM数据库/history |

injected world/MCP/LSP observation未证实则record.tracking=incomplete；native producer依赖可信同sink observation。内部执行substrate的存在不证明OS隔离。自定义factory的内部实现元数据和观测由该实现负责，host记录仅证明选型及Port兼容检查。

## Entity 接线

- 沿原RuntimeObservation.record(entityChange)进入E原RuntimeEntityStore及runtime-live source。ToolRuntime原execute中开启derived observation，真实MCP/network子operation保parentOperationId；不改变业务结果权威。
- 原durable permission/question在原recorder接受后emit，仍由session.transcript拥有事实。A将原SessionEntitySource投影为permission.decision/interaction.question，补cold读取，D不补造旧历史。
- 原McpRuntime emit mcp.call，派发异常unknown，明确isError返回failed；native LSP emit lsp.query并在进程清理后terminal；原network helper emit network.request；原world emit create/dispose聚合生命周期，不虚构每种OS handle历史。
- 原Resources stage使用现有entityObservationSink和可信scope建立同sink observation，project生命周期用`$project`查询namespace，非业务session。原LSP/world/Plugin/MCP创建在此scope；shared MCP provider保留此root后再创建runtime。
- 原ProjectSessionRuntimeBundle接A传入entityObservation，包启动compose并转FileHistory、PlanTodo/Goal。E确认真实turn由createLocalGateway→InProcessGateway→AgentSession options.observation→TraceStore→TurnRunner.observeGenerator进入同sink；D不另造turn sink。
- world原factory转B Task的entityObservationSink/projectId/observation，native session world也捕获原ambient root；Task各自真实session/actor/turn/call由B原entry持有，不使用`$project`冒业务session。
- 定向public query覆盖原permission/question/network/world producer，实际LSP子进程query→公开读取；Tool→MCP parent operation与unknown已断言。授权失败先拒绝且resolver不触发；throwing sink不改变成功工具结果，lostRecords保留。

## 当前验证

证据目录：`/Users/a1/.codex/artifacts/pilotdeck-module-protocol-remediation-20261022/D/`。原审计红反例目录保持不改；以下均为现有Node22/tsx、无provider。

- `behavior-first.log`保首失败：新增question夹具漏startTurn；fixture修正后`behavior-focused.log`6/6。`behavior-producers-first.log`25/25。
- `composition-first.log`和`composition-focused.log`保夹具/旧manifest期待失败；修正原transcript所需step/start bracket及hook子集断言后`producers-second.log`24/24。
- `assembly-producers.log`42/42，随后`final-focused.log`14个相关测试文件59/59 exit0，覆盖五反例、原world/MCP/interaction组合、真实LSP和网络、公开query、sink失败、transport close拒绝。各批有重叠，不能累加成总用例数。
- `factory-guards.log`保首失败：guard误写不存在的fs.writeFile，按原FsPort纠正；`factory-guards-final.log`5/5，`guard-integration-final.log`17/17 exit0。
- `type-first/second/third/fourth.log`保共享接口落地时序及新测试夹具type失败；`type-fifth.log`和`type-final.log`focused strict noEmit exit0。不生成shared dist，不运行安装或完整suite。
- 最后candidate的`candidate-focused.log`17/17与`type-final-candidate.log`focused strict actual0；`public-query-final.log`10/10包括MCP/tool公开unknown读取和project namespace隔离；`owner-failure-final.log`6/6包括MCP启动+cleanup失败聚合和LSP非法Port拒绝。`mcp-owner-final.log`对最终MCP handshake cleanup补丁再跑原相关回归通过。各文件以自身实际用例数为准，不与59叠加。
- `type-handoff.log`最终生产根及新增D/LSP/MCP测试focused strict noEmit exit0；`git diff --check`本域文件通过。
- A已独立执行D新增9项回归9/9 exit0；其日志为A remediation artifact `D-adjacent.log`，只算相邻consumer复核。C只读复核D.md的五项行为/原反例/证据引用，认为修后语义、定向回归及unknown/cleanup边界自洽，未发现具体finding；这是基于报告/日志的bounded复签，不冒充全部14文件逐行代码复跑。C另接受application factory slot身份策略，明确native实际函数/class、returned Port guard、injected tracking=incomplete政策一致。E整体candidate验收仍待，不宣称整组最终关闭。

## 剩余复签与外部边界

C已给上述bounded复签；完整跨域candidate代码/产品验收仍归E，需合并公开query、KM、Plugin、Gateway根与统一candidate验证。canonical46原始身份来源仍缺证，不用维护卡数量凑模块数。

未运行真实provider、Linux/nsjail隔离、Windows/旧sidecar、跨主机恢复或持久全历史验收；native helper记录是process-local，retention/drop/注入实现缺口仍由原shared query诚实返回。未commit/push/deploy，无安装，无shared dist/node_modules输出。原dirty pnpm-lock.yaml及其他组并发改动保留；当前HEAD仍c2ce6d275。
