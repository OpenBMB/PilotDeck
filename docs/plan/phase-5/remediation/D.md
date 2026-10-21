# 缺口补齐 D组

职责：原permission/scope/MCP/执行资源：实现可恢复权限/认证等待所需原owner接缝，真实验证不能以Bearer替任务授权；负责P0-31平台与服务前置适用性。

状态：实际get_goal=null后创建无预算新有界goal，status=active。执行execution-discipline，保留cb71a0b68及阶段5全部dirty；旧轮goal不改。本轮实现/验证剩余能力与逐条证据闭环，不代全局签收。

## 精确写集（实施前）

原D生产候选仅`src/permission/A2AServerPermissionBridge.ts`、`src/permission/A2AServerScope.ts`及确需的同目录等待授权helper（新增路径先另登记）；原Gateway bus/coordinator writer为E，不跨写。D测试为`tests/permission/D-remediation-continuation.spec.ts`、`tests/adapters/a2a/D-remediation-wait-resources.spec.ts`；文档只写本表。先与A/B/C/E对齐生产等待描述、一次消费及权限/auth证明，不以裸status/持久notice重建执行资格，不实现第二pending store/ledger。

P0-31负责平台/服务前置逐行适用性及可执行证据，仅读对应入口/原工件，不开放全仓排查。MCP/执行world原所有权与已有绿证保留，新增续接资源分支才定向验证；原安装/shared dist/dirty lock不写。无需新增远端provider，必要live只E按原额度执行。

新增生产精确路径：`src/permission/A2AServerContinuationPolicy.ts`，仅可信host task准入策略及无状态续接校验；不改原工具permission bus、不持待办/consume历史。AUTH使用host注入out-of-band verifier，不把proof放SendMessage/history，metadata只challenge引用。事实/原子consume由A原Transcript，真实producer/调用与包公开由E，原run释放由B；合同确认后按此接线。

## 已实施合同与验证

A/B/C/E已确认首批三类均为host选定、首次prepare/submit之前的`not_started`准入等待。D policy真实落盘；A原`A2AServerWait`为ISO时间串，原fact外层固定binding，A原commit核sourceMessage/此前无native执行并拥有唯一consume。E仅在本次返回`kind=consumed`后首次prepare/submit；已有consume/未知确认不再发。permission deny同样先consume，然后REJECTED且零prepare/submit。旧缺完整事实、unknown效果以及已执行工具的Promise不据status恢复。普通工具ask仍由原Bridge及M15；task准入allow不提供工具session allow规则。

公开D签名为`createA2AServerContinuationPolicy({kind,prompt,ttlMs?,authVerifier?})`，返回`produce({binding,message}):A2AServerWait`及`validate({binding,wait,message,metadata?,authProof?}):Promise<{action:run|reject}>`。默认15分钟；permission严格`permissionDecision={requestId,decision:allow|deny}`且不接受remember；AUTH必须exact challenge引用及独立带外proof，`createA2AServerTaskTokenVerifier`用于host独立凭据。输入/等待kind、task/context/sourceRun、期限均校验。scope Bearer仍由原E每请求入口校验，不能替task凭据。策略无pending表/消费账本。

`tests/permission/D-remediation-continuation.spec.ts`实际4/4 pass（`b37a7e` exit0）；涵盖allow/deny、错误/remember决定、task/context/run不匹配、过期/错误profile、非空text、Bearer/错误proof/挑战引用不足、verifier异常不泄密、host配置快照。该文件focused strict TS（`dfd1ff`）exit0。真实HTTP producer/冷启动/原world释放测试尚在接E入口，未将unit正例冒端到端验收。

## P0-31 平台及服务前置逐来源映射

原来源为[phase-0-work-items](../../phase-0-work-items.md#p0-31)，以下状态仅D子义，不代其他组或发布签收。只读现有证据，不复跑未变化Linux绿例。

| 原来源/子义 | 本轮适用性、实际证据及准确结论 |
| --- | --- |
| B217、C159：当前Linux/nsjail/rootfs/cgroup隔离与资源 | 满足D限定子义。沿[m1 D](../../m1-completion/D.md)的实际delegated 1/1及此前distinct4项；memory96MiB/pids6/CPU rlimit、真实PID退出、group删除、失败回收/sibling隔离已验。本轮policy不改world/provider/cgroup原实现，不重复远端测试。 |
| B217/C159共同模型→jail→实际效果链 | 同上D末节已限定签收：`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-linux-live-claude-1/`第一真实HTTP200→read_file jailed成功→原tool identity/receipt及下一请求结果；第二HTTP429整run失败，post-run group/service退出。满足D效果/退出子义，不能称模型整run成功或全部官方provider通过。 |
| B222：生产部署 | 发布/线上证据不足。用户未授权部署；当前未指定目标部署/版本/线上迁移或发布窗口。实现及包安装由E补，不能推定已上线。 |
| B222：真实浏览器、StaffDeck审批与完整树 | 由E产品入口及B业务/SOP owner给适用入口和业务结果；D不以本地HTTP资源断言替真实浏览器或审批。F1已明确不做，若原行引用其能力则用户排除，不伪造不适用整个StaffDeck。 |
| C158：built产物 | 旧阶段5包外证据见[原D](../D.md)，本轮policy新增后必须由E新source/package consumer验收才能继承；D等待受影响新包有限复签。旧包不声明含本轮功能。 |
| C158：Infra工具/线上Gateway/迁移/权限前置 | 已更新历史工具事实：`31d327`当前appctl路径`/Users/a1/.local/bin/appctl`、kubectl路径`/usr/local/bin/kubectl`；`00f64c` appctl2.1.0/spec MB-ANC-1.0 exit0。`c42022` kubectl current-context exit1、未设置。仅工具存在不证明可部署/已部署；未使用任何生产写操作。线上Gateway、真实迁移/权限仍需指定版本/目标及原owner线上请求证据。不能再称appctl不存在。 |
| C160：自然故障频率 | 缺真实生产样本和时间窗口，不能用测试注入比例作自然频率；无需为本条新增模拟平台故障。原stats owner C/E给事实及限定。 |
| C160：写中断/断电、所有存储后端 | 范围须按原owner实际声明后端和故障阶段分别验收。现有受控gate/SIGKILL不代表断电或所有后端。D不制造系统断电，A/C各自原持久事实证据不由world资源测试代签。 |
| E150/E151：SDK外部示例、版本/发布 | E原writer负责新示例、packed黑盒及兼容声明；D提供policy/resource子义复签。安装通过与发布维护是不同事实；不执行publish。 |
| Windows/旧sidecar | 用户明确暂缓，保留未验状态，不用Darwin/Node fixture替Windows实机，不因暂缓称全平台通过。 |

本机只读平台观察为Darwin、Node v22.23.3（`31d327`）；本轮命令均用Node22并清除失效NODE_OPTIONS。不将本机观察冒Linux隔离证明，不新发模型或采购资源。

C160已收C原owner逐子义交接并只读核原文：现选后端为native JSONL stats，Transcript settlement另属原事实。`phase-1/C.md:44–48/65–69/132/176/200`登记stats persistence最终15项（独立进程迁移/lock竞争、retention、IO失败与解除后重试）；raw sink39项另属发送观察，不能当冷结算。`phase-1/C.md:637/643`明确断电/fsync/遗留锁接管未承诺、外部backend/旧reader未认证。`phase-2/C.md:65`原native SSE五send/冷query与fresh collector0.75是受控限定证据。故C160受控失败/冷读子义有既有证据；生产自然频率、断电、所有后端仍分别不足，无可用生产样本/授权平台实验，不将缺证改成实现PASS或新造无限backend任务。

真实资源门首轮已红：`8d23da` exit1、0/2。两例均由HTTP实际生产wait并保存原事实，等待期prepare/world/loop/effect全0，销毁完整LocalGateway后用新root对象同盘cold读取，合法准入已成功开始首run并产生原M15 tool ask；随后原tool decision被E新增准入分支错误截获。已交原E修复，仅重跑受影响2例。此前strict两文件`0a8e4d` exit0；这不代运行门通过。

## 真实资源门最终闭环

E已修为仅未消费wait进准入校验；精确已消费消息返回当前query，其他请求在有live run时仍走原Bridge。consume后prepare/execute异常原owner追加unknown并关闭原session，保留失败。

`tests/adapters/a2a/D-remediation-wait-resources.spec.ts`最终 **2/2 pass、0fail/0skip**，命令`07a0e7` exit0，原日志`/tmp/pilotdeck-D-remediation-resources-final.log`，1225.88825ms。两例分别permission与AUTH，均使用实际HTTP server、LocalGateway、Registry、Transcript、ToolScheduler和Node world，仅AgentLoop/provider响应采用确定性fixture、无真实模型请求：

- 首次SendMessage真正产生并原commit保存host wait/not_started；prepare/world创建/loop/effect均0，关闭server/root没有待释放world。
- 完整销毁旧server/LocalGateway后，新建server/root同盘冷读保留task/context；错误context、仅Bearer或错误task proof仍0资源/效果，真实合法proof独立header传入。
- 新消费只启动首run一次；task批准后仍产生独立M15工具ask，效果仍0。原Bridge用真实原request决定后，工具effect恰1、原world创建/释放各1、sessionLeases=0且task completed。
- 原native恰1条wait_consumed，原entries没有task凭据/错误proof/header。最终终态规则见下方追加复验：completed后所有SendMessage（含精确消费消息重投）均拒绝，仅GetTask查询，不增prepare/world/loop/effect。

第二轮唯一红是D仍期望精确重投报错（`21cfc3`），当时A/E采用幂等query合同，D曾据此调整并通过。C后续核A2A标准明确终态不可再accept，故该“completed精确重投可query”历史合同已撤回，不能沿用为当前支持声明。首轮生产反例、第二轮合同与最终终态复验分别保留，不叠加PASS数。

最终两新测试focused strict TS `4f6d64` exit0、D精确写集diff whitespace `133f18` exit0。实现与D定向门合计6个distinct新例通过。此处为同OS进程中完整owner对象销毁/重建的cold路径，不伪称跨OS进程或任意执行中工具恢复；C/B独立流程与E新包/CLI联合验证由原owner另交。原先不带完整wait/consume事实的旧task及unknown继续拒绝执行恢复，MCP/Linux既有绿不重跑。

D本轮实现/验证及P0-31平台服务逐来源映射已交A/B/C/E/协调。新source/package consumer验收属于E本轮交付，D不以旧包代新增policy发布认证；生产部署、发布维护、自然故障/断电/任意后端实证和用户暂缓Windows仍按表逐项保留，均未据本D通过变成全范围验收。

## 追加②执行中输入等待校验（实施登记）

E新授权接真实`request_user_input` producer，A原fact新增pending→terminal_drained及currentRunId，B核exact cancel/terminal/EOF。D本次仅续写已有`src/permission/A2AServerContinuationPolicy.ts`及`tests/permission/D-remediation-continuation.spec.ts`和本表。新增独立`validateA2AServerExecutingInputContinuation({binding,sourceRunId,wait,message})`，sourceRunId必须取A原view.currentRunId；不扩大host_admission配置，也不把原permission/auth Promise冒执行中可冷恢复。D校验descriptor/input；原真实tool_call、terminal/ledger/drain和once执行资格仍由A/B/E原owner验证，不能用D策略返回值独自准入。

该独立函数已落盘，返回`Promise<{action:'run'}>`；共享私有`validateWait`只复用绑定/来源/ISO期限检查。新增2个distinct策略例：currentRunId不同于初始binding anchor可接受、错误run拒绝、host/executing profile互拒；permission/auth kind、错toolName、缺toolCallId、错task/context/旧消息、空输入与过期均拒绝。`b1c4fd`实际6/6 pass（原4+新增2，非新增6）；D写集whitespace `a98772` exit0。已将真实函数及原owner责任交E/A/B，②真实producer/terminal+EOF/消费端联合验收仍由A/B/E各自原入口补齐，D本策略测试不冒其通过。③completed后next-input只消费A原terminal once commit，不从状态赋权限，原warm tool权限仍走Bridge。

focused strict TS `078313` exit0，E实际server已import并传`sourceRunId:view.currentRunId`（`a50299`源码核）；本次未重复平台/模型/资源已绿门，D新增校验接缝与定向验证交付完成，不代②/③整体真实链验收。

## 终态规则修正复验

C核标准后E改为终态先拒SendMessage，D同步两资源例：精确重投及相同messageId不同内容均拒绝，GetTask仍completed，prepare/world/loop/effect/dispose计数不变。`284428` exit0、2/2 pass、0fail/0skip；日志`/tmp/pilotdeck-D-remediation-terminal-resources.log`（1476.271833ms），whitespace `df9fb4` exit0。仅替换终态重投断言，首批准入/原M15工具权限/释放正例不变。

## 追加②工具权限冷等待（实施登记）

E/B新交接单独补真实permission producer，不以普通input代签。D精确写集仍仅policy、policy测试及本表。新增独立`validateA2AServerExecutingPermissionContinuation({binding,sourceRunId,wait,message,metadata})`，严格permission/executing_permission/原toolName+toolCallId/currentRun/task-context/期限及原requestId allow|deny，无remember。allow仅准入新的显式text turn，再次经过M15；不消费旧bus、不恢复Promise或session allow规则。deny consume后REJECTED零新run。

原ToolRuntime已核：permission_started在实际hook ask前，tool.execute在permission完成且allow以及再次abort检查之后。E原writer补permission_request.toolCallId；A发布核原tool_call/permission_started且target未terminal，release核exact cancel/terminal/ledger及target非allow权限错误结果，B用真实write_file取消验证effect0/旧decision不可送。这里只证明目标待批准调用未执行；其他原run工具可能已有真实效果，不自动重放整run或旧调用。新run是新显式输入，由原M15自行决定，不承诺模型不选择重复操作。

已核B真实`/tmp/B-remediation-runtime/B-permission-release.json`：seq20 tool_call、seq21 permission_started，原id/operationId=`followup-fixed-tool`、toolName=`write_file`；seq22 permission_completed明确deny，reason runtime `Permission prompt cancelled.`；seq23原tool_result_message有runtimeCommit，exact tool_result.raw.type=error/error.code=permission_required且isError=true；seq24原operation terminal outcome cancelled、seq26原turn_result aborted/aborted_streaming。B实际断言write计数0、目标ENOENT、pending0、exact cancel normal_path_completed+finished terminal/EOF，完整root重启旧allow deliveredfalse。A已接受仅明确deny+原权限错误结果强路径，不将permission_failed或任意执行错误泛化成effect前证明；E真实hook已补原toolCallId（类型optional保旧fixture，真实producer携id）。D没有重跑B已绿，源文件与原工件核对后沿原owner复用。

D独立权限validator已落盘；`c7f3fe`实际8/8 pass（此前6+新增2），覆盖新text allow、deny零run、source当前run、原requestId错误、remember/错误decision、其他kind/profile、缺tool身份、scope、过期和空allow文本拒绝；host/executing input均不接受此profile。只读原工件命令`748758` exit0，精确API已交E/A/B。真实permission producer→原发布/释放/消费→新turn+新M15的Server联合门仍E/A/B负责，不用D unit或普通input代签。

本次focused strict `568081` exit0、D写集whitespace `024124` exit0。D有界交付为policy接缝/效果前围栏合同和定向验证，已完成；原ownerServer/包联合验收不能由此升级为通过，后续实际反例继续交原writer修复。

## 追加②真实工具冷等待资源验收（已完成）

E后续要求D独立实际Server正例，沿原D资源测试文件追加1例，不新生产写集。用原ChainModel只替模型响应，真实默认stdio/AgentLoop/ToolRuntime/M15/write_file/Node provider/Registry/Transcript；facts.release启用。目标链为原permission wait→cancel/drain原释放→旧effect0/world释放→完整root重建→旧bus allow deliveredfalse→cold allow新显式text→新M15 live ask（不再次自动挂起）→fresh Bridge allow→effect1/leases0；terminal重复拒绝且只query。

首轮`f74521` exit1/0pass：SendMessage返回INPUT_REQUIRED但没有持久wait。D追原ToolRuntime.dispatchLifecycle传toolUseId、原hook已计算toolCallId fallback，而E新增emit只查hookInput.toolCallId，实际丢失id落warm分支。已交E原writer改为与原bus.register同一computed toolCallId，非按toolName猜身份；正在仅重跑该新例。首次focused strict `998596` exit0。原host-admission资源2例未开release，warm语义不被此新profile替换。

E修真实ID后，第二轮`076320`仍红但已正确产wait/release；原因是D测试假定prepare只create1，原真实生命周期实际create2/dispose2，非资源泄露。D改核每阶段所有原handle都释放、记录旧基数，新turn必须新增handle且最终dispose=create；模型/prepare/write计数保持严格，不将资源数量猜测作合同。

最终当前source `023d87` exit0，新例**1/1 pass、0fail/0skip**，日志`/tmp/pilotdeck-D-remediation-cold-permission.log`（case5173.779166ms，总7031.232083ms）；原结构化工件`/tmp/pilotdeck-D-remediation-native/D-cold-tool-permission.json`。`5c5c0e`结构化复读exit0确认executing_permission/terminal_drained、modelCalls3、writes1、creates4/disposals4、新旧requestId不同、native wait_consumed恰1，旧turn aborted/aborted_streaming且permission deny，新turn success/completed且permission allow。

实际HTTP链已全部执行：原write_file等许可→原pending→exact cancel/drain与A原release；旧write0、文件ENOENT、原handles全部释放、lease0；server和LocalGateway完整销毁重建后旧bus allow deliveredfalse；冷allow的新text进入新turn并再次M15 ask，仍write0且新requestId；fresh Bridge allow后真实write_file成功写入指定bytes一次、所有handles释放、lease0。原旧run native前缀保持，终态重投SendMessage拒绝、GetTask仍completed，duplicate不增write。E对新turn保live ask而非再次自动挂起，未自动grant或记remember规则。

这1例独立补齐D真实工具冷等待的资源正例，不以普通input或host-admission资源例代替；原首轮producer缺陷与第二轮测试计数假设红均保留，不叠加通过数。真实模型响应仍为确定性ChainModel，生产stdio/AgentLoop/ToolRuntime/权限/文件效果及原持久链实际执行；不是外部provider或跨OS进程认证。C已收日志/原工件只读复签，E/协调已收实际计数，原新包验收另行完成。D写集whitespace `46594d` exit0。

最终focused strict `49a56a` exit0。C后续已只读D原代码/日志/结构化工件复签（其命令`7efd0b`），确认model3/prepare2/write1/consume1、create4=dispose4、旧deny/abort与新allow/success，未重复D实际fresh M15 effect测试。C另有独立pending-release反例`9815d2` exit0，日志`/tmp/C-executing-permission.log`；D只读TAP `977c6e`确认1pass/0fail/0skip。该例实际release原commit gate前followup拒绝且事实不变/model1/write0，完整cold root旧permissionDecide deliveredfalse，之后一次consume新turn/model2/write0及terminal拒重开/同context新task model3。C反例与D原许可后真实写入/资源释放为不同命题，分别引用，不将C write0当实际工具效果正例，也不将D事后effect1代pending阶段拒绝证明。

B亦已只读D日志/原native/测试作运行边界有限复签，未重跑：旧run permission deny seq25、permission_required结果seq26、operation cancelled seq27、turn aborted seq29及release引用匹配；新显式turn消费seq32，旧allow deliveredfalse、新requestId重走M15、write1、create4/dispose4、leases0、consume1。该复签只覆盖原run取消释放/新turn消费边界，不覆盖正式StaffDeck审批；B的StaffDeck approval SQLite ABI127/141环境阻塞仍独立保留，不能由此权限链通过冲销。

## SESSION04目标文件恢复只读交接

E要求核查选定fork cut/checkpoint后的独立target restore，D只读原所有权链，无新增生产写集、无复跑既有green。结论是已有Fs接口可复用，需E原装配选择target能力，A原checkpoint/partial结果；无需D新增第二Fs或provider注册入口。

- `src/sandbox/SessionExecutionStorage.ts:32`的`retargetExecutionSnapshot`已映射file_snapshot_recorded的trackedFileBackups/expectedFileStates路径键到target sessionRoot；`createLocalGateway.ts:942`原fork配置已接。不能用未retarget的source绝对路径恢复target。
- `NsjailProvider.ts:332/339`声明storage=current、historicalFiles=false、executionState=false；原fork复制workspace/home/spill/artifact，home包括target.home/.pilotdeck/history备份bytes，backupFileName不改仍可引用。这只证明当前存储copy，不是历史checkpoint恢复或运行状态恢复。
- target handle已有`world.contextStorage.fileHistoryFs/fileHistoryRoot`（NsjailProvider:249），通过session namespace执行实际I/O；source根不在target映射会拒绝。`SessionFileHistoryBundle.ts:29`原组合及`FileHistoryStore.replayFromTranscript/rewind`可直接复用：使用target Fs、target backup root、不混入host backupStorage；原lease acquire/release沿ProjectSessionRuntimeBundle:228/231的owner，显式恢复结束finally释放。
- 当前`ProjectRuntimeRegistry.rewindFilesForSdk:1367`仅传storage.fileHistoryDir/backupStorage，默认宿主Fs，不是独立target world恢复入口。E须给显式restore选定target port/root，缺能力返回partial/unavailable；无独立provider的Node共享projectRoot restore会改source files，不允许作为本profile fallback。D未修改此E文件。
- A原`nodeProjectSessionForkPort.copySessionAuxDirs:178`复制chat session/file-history辅助存储，与Nsjail home内备份是不同backend，不能混合路径。provider自定义实现须实际声明并交付target Fs/备份，不由接口存在推断。
- snapshot只涵盖tracked文件，current树复制后即使rewind成功也不能证明任意untracked/已删除文件完整历史树已恢复。保留missing/conflicts/能力缺失以及未追踪覆盖未知的分层partial；不绕开原expected-state冲突，不把files局部成功或模型未启动冒world restored或整体ready。

上述具体接口/路径与限制已交E/A，不需要新D生产实现。本节只是当前源码只读接缝核查，不是SESSION04真实恢复验收；该实际fork→恢复→source不变/target bytes/partial行为仍由A/E新增门验证。

## SESSION04长session执行存储标识缺陷（实施登记）

E真实默认Gateway/SDK restore暴露Invalid sandbox key。D核默认session包含projectRoot，原base64url标识无界，而Nsjail限制128字符；真实创建与fork共享此不兼容。D本轮唯一生产写集登记`src/sandbox/SessionExecutionStorage.ts`、`src/sandbox/SessionExecutionProviderHost.ts`、`src/sandbox/nsjail/NsjailProvider.ts`，测试`tests/tool/D-remediation-session-key.spec.ts`，文档本表；E唯一writer改`ProjectRuntimeResourcesBundle.ts`原创建点复用D导出helper。统一create/fork/retarget/delete，不只修fork或放宽文件名到无界，不修改source业务session身份。已有效短key保原布局；旧长key从未通过Nsjail准入，明确原先非Nsjail长路径不自动迁移。

已实际实现统一`sessionExecutionSandboxKey(sessionKey)`：编码长度<=128保持旧base64url布局；更长身份生成有界opaque storage key，`session_`前缀与合法UTF-8短身份的编码空间分离，保留完整业务sessionKey供原binding/权限/来源核对。next binding、fork snapshot retarget、Host delete provider路由、Nsjail冷delete fallback均复用；E原Resources创建点已import同helper，不另生成一套身份。未改Nsjail最大128合同、目录内容或旧路径迁移。

定向`033179` exit0新增3/3：短key及128边界兼容、长key分离/确定性、generation7→8、fork snapshot与expected路径target化/source不变、Host active删除拒绝且替换后仍原owner删除、原Nsjail binding校验/fork实际文件复制/commit/冷delete同根。Nsjail用例只替OS handle创建，原validation/copy/transaction/delete实际执行，不冒Linux隔离。受影响原fork7例加新3例`a7f430` exit0共10/10、0skip；不叠计新增。strict先有测试fixture缺字段类型错误（`b33ec4`/`4508fa`），已补真实类型必需backupTime/turnId/sequence/createdAt，未改生产规避检查。

新日志已复制稳定位置`/Users/a1/.codex/artifacts/pilotdeck-four-gaps-20261021/D/D-remediation-session-key.log`及`D-remediation-session-key-regression.log`。较早cold权限/tmp日志和原JSON在本次复制时已ENOENT，未伪称已保存稳定副本；已有各组只读复签与当时执行结果保留，若其他owner持既存原副本则直接复用，不为复制工件重跑green。E正回默认SDK长sessionId作真实target restore验证，先前短fixture推进不作为本缺陷关闭证据。

最终focused strict包含新测试及E Resources实际`72ea62` exit0，稳定日志`/Users/a1/.codex/artifacts/pilotdeck-four-gaps-20261021/D/session-key-strict.log`；D精确写集whitespace `1cd410` exit0。本组生成/重定向/删除映射缺陷修复与定向回归完成；E默认SDK长ID target restore结果属于真实入口联合证据，另由E交付，不将本native adapter通过称真实Linux隔离或SESSION04整体恢复通过。

## SESSION04 mode冲突只读归因

E默认长SDK已越过key校验进入copy/restore，首次target bytes与source当前bytes相同但checkpoint报mode冲突。D只读核：`NodeFsPort.ts:15`的stat返回kind/size/mtimeMs，未提供可选mode；native handle adapter沿该port时，Nsjail原copy的`info.mode ?? 0o600`会把target设为0600，而checkpoint记录0644，故原guard准确报冲突。真实`NsjailFsPort.ts:115` worker stat明确返回`mode:s.mode`，生产`NsjailProvider.ts:256`的world.fs实际接sessionFs，不沿Node port，原copy会保留该mode。本案不能据native adapter缺字段宣布真实Nsjail生产缺陷。

已交E在其fixture adapter补真实stat mode后继续默认长ID恢复，不改生产Nsjail、不跳过expected-state冲突。自定义provider/worldFactory未提供mode时不能推定完整文件元数据恢复，仍按能力/partial限定；本次仅读源码并更新本表，不重跑green或宣称SESSION04恢复已验。

## SESSION04目标恢复有限复签

D只读核最终`createLocalGateway.ts`目标恢复回调、`forkSession.ts`checkpoint选择/retarget调用、`SessionExecutionStorage.ts`及`ProjectRuntimeResourcesBundle.ts`统一key映射、原Nsjail copy和`tests/gap-acceptance/E-remediation-fork-files.spec.ts`，未重跑或修改生产代码。target由原runtime创建lease；回调使用target contextStorage.fileHistoryFs/fileHistoryRoot，校验source/target realpath互不包含、选中tracked路径位于target，再replay/rewind，finally释放lease。Web单独选择before-turn checkpoint并retarget tracked/expected路径，不拿source绝对路径恢复。

稳定根`/Users/a1/.codex/artifacts/pilotdeck-four-gaps-20261021/E/`中，源码`fork-files-final.log`为1/1、0fail/0skip，默认source日志身份为`api_server:project=...E-sdk-fork-files-u2Sqb5:s_...`，并非短fixture覆盖。当前`fork-files.json`已被后续installed SDK同名工件覆盖，其根`E-sdk-fork-files-3sDAeo`与`installed-four-gaps.log`匹配；后者4/4、0fail/0skip，其中恢复用例为第1例。两次运行分别引用，不能把当前JSON当源码日志同次原件。当前JSON三分支均tracked_only/complete=false，成功untracked_history_unknown、缺备份checkpoint_backup_missing、冲突checkpoint_conflict，creates=disposals=10/modelCalls=3。

成功分支实际断言target tracked bytes回到before、source保持after、target untracked保留当前bytes，且filesChanged仅target；冲突分支断言source external edit不变、filesChanged为空。缺备份分支断言missing一项/filesChanged为空，未单独断言source bytes，故不扩大声称该分支额外覆盖。每分支检查creates=disposals，配合回调finally支持本例lease释放。adapter已补stat mode，原Nsjail validation/copy/transaction与实际恢复链执行，OS handle仍由native adapter替代；本复签不证明Linux namespace隔离、不证明完整历史树或world恢复，也不签收其他三个installed入口。D在上述范围未发现阻止签收的问题，可作为默认长SDK身份下独立target tracked恢复的联合证据；整体四缺口交付仍由A/E原owner汇总。
