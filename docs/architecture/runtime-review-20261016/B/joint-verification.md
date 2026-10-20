# B 组双方符号与共同复验条件

## 审查交接与整改复验（2026-10-19）

当前审查结束标准见[README](README.md#当前审查目标与完成标准2026-10-19-修订)，全部X01–X15的B适用性、另一端owner、四态结论与修后条件见[完整矩阵](coverage.md#x01x15-双方与审查处置)。本页既有X02/03/04/08/09双端符号、前后置、取消/重试与失败证据继续有效；已读相邻台账与B独立复核只表示责任对齐，**没有取得所有相邻维护者共同签认**。该缺证明确保留，不以单侧审查宣告实现通过。

原partial/blocked、UNI pending和“尚需共同验收”是后续实现整改/补证条件。可依据反例完成“不满足”的审查，不要求本次写入生产修复。真实插件[三批状态证据](evidence.md#真实-provider-插件状态续传与冷重开2026-10-19)补B snapshot→D同Gateway缓存→A持久恢复消费边：同Gateway count1→2、冷1，durable terminal无pluginState；冷wire未捕获，未取得历史匹配/迁移共同验收，不升级STATE-03/UNI-07。

新增[同ID冲突真实消费者同链](evidence.md#默认-scheduler-结果边的同-id-冲突三态2026-10-19)：D原scheduler/ToolRuntime/Bash单执行，审计追加冲突结果后A domain按顺序首写/次拒，B仅投影module错误，C真实第二HTTP消费错误，E Gateway工具ok=false但run completed/15事件、SDK E-05与独立冷读保持。首项冲突与真实native结果明确对照；A-RECORDER-001/B-M16-001共同条件不因不同装配提前拒绝而关闭，未获相邻签认，全部状态保持。

新增[投影确认未知原server查询同链](evidence.md#投影确认未知终帧前的同实例控制查询2026-10-19)：A单success domain/projection与原receipt，B无下一prepare，C真实HTTP1，D同child final unknown及status resolving/result_unknown，E之后Host ledger unknown/Gateway interrupted8事件/SDK unknown同次关联。status/resume/ack/status不改原JSONL/effects，正常对照completed/completed；持久冷查不补D resolve调用或旧Context apply。verifier首轮状态/结果混淆已留档修正，无相邻签认，全部既定状态保持。

新增[原writer拒绝缓存与冷receipt同链](evidence.md#投影确认未知后的原-writer-缓存与持久查询2026-10-19)：A原writer native query读到success投影，原commit memo却返回同一unknown Error；B没有下一模型prepare/Context恢复，C真实HTTP1，D原ledger unknown，E原Gateway interrupted8事件/SDK unknown均保持。独立新writer查回entries receipt不回灌原memo/Loop。共同门禁须分清缓存查询、持久事实、Context apply与operation reconciliation；本轮直接诊断调用不新增协议能力或相邻签认，所有既定状态保持。

新增[投影确认未知后原路径恢复同链](evidence.md#成功工具投影确认未知后的原路径公开恢复2026-10-19)：A原success domain/projection/receipt未变，B公开恢复却排除未完成turn投影，C新真实HTTP仅两user，D旧ledger仍unknown而新execute completed，E旧Gateway interrupted/8事件和SDK unknown完整保持。正常对照带完整工具历史；原路径、零工具、原字节前缀及Registry/effects由独立核验关联。父runner exit1属跨进程Error比较，原失败保留；未获相邻签认，不以新turn完成替代旧operation仲裁，所有既定状态保持。

新增[成功projection确认未知的跨owner同链](evidence.md#成功工具投影保存后确认未知与原收据冷查2026-10-19)：A domain/projection success及原receipt、B未交付tool_results_projected/无第二prepare、C真实HTTP1、D原sidecar/Host ledger unknown、E Gateway interrupted8事件/SDK unknown同次关联。另一进程原native storage正式restore/配对和零save receipt查回后，旧Gateway查询未改变；说明持久投影、实际模型消费和旧operation结算是三项证明。相邻签认/原执行reconciliation仍缺，所有既定状态保持。

新增[原路径投影receipt与真实消费者](evidence.md#工具投影-receipt-原路径冷恢复与冲突控制2026-10-19)：A native writer原receipt/零save、B正常或错误tool投影、C真实HTTP2、D原stdio completed、E Gateway15事件冷读/SDK E-05在同次真实两态关联。独立reader与另native writer查回同receipt、同/新writer冲突拒绝，原JSONL/effects/Registry保持；只能确认投影提交身份，不确认原domain success语义恢复。相邻签认、Loop unknown清除、原owner仲裁及完整四场景/UNI仍缺，全部既定状态保持。

新增[新stdio旧身份与原持久读端](evidence.md#新默认-stdio-进程查询原业务身份与宿主持久冷读2026-10-19)：A原JSONL/单effect/Registry保持、B正常或错误投影、C原真实HTTP2、D旧server completed→新server UNKNOWN_REQUEST/unsupported、E原持久Gateway completed/15事件独立冷重放同次关联。仅新server无旧进程内索引，未将其当持久事实丢失或原未知已核定；新CLI无execute，双方owner证据不等于相邻签认，四场景/UNI和既有状态保持。

新增[默认stdio真实终帧与控制响应](evidence.md#默认-stdio-真实终帧前的-statusresumeack-控制请求2026-10-19)：A domain success/receipt、B正常或错误模型投影、C真实HTTP2、D同原server status completed与禁用resume/ack、E Gateway completed/15事件及SDK E-05同次关联。诊断暂存final、读取控制响应后原样交Host，无额外execute或副作用；正常及确认未知两态都status completed，不能替代结果事实仲裁。原游标限制与修正补跑分列，相邻签认/完整恢复和四场景/UNI状态保持。

新增[X08 sidecar死亡原路径全链](evidence.md#x08-sidecar-死亡后的原路径恢复与旧-gateway-独立冷读2026-10-19)：A原生storage/effects/receipt保留、B补旧call错误且后续配对、C canonical错误→实际HTTP占位、D旧unknown/新failed/再新completed、E原Registry/Gateway9事件与SDK E-05在同次运行关联。恢复后另一进程正式restore并重开旧WS/SDK，零创建/重执行且查询完整相等；原生路径缺口已补。相邻签认、原owner仲裁、全资源树释放及四场景/UNI整体仍未通过，全部既定状态保持。

新增[X08死亡历史resume与真实请求三层对照](evidence.md#x08-sidecar-死亡历史公开-resume-补偿与真实-http2026-10-19)：A原86条/domain success及原receipt精确保留，B新turn闭合旧call错误并正式配对，C prepared完整错误→实际OpenAI HTTP占位，D旧unknown/新failed/后续completed分别保留。同批独立verifier重建原生request转换、核对日志SSE及子进程清理；沿既有跨组问题。新路径未复制effects/Registry，未重查旧Gateway、未执行真实工具或原owner仲裁，不扩充E证据/相邻签认；四场景、UNI、X03/X08及既有状态保持。

新增[X08双结果保存后实际stdio死亡](evidence.md#x08-双成功结果保存后-sidecar-sigkill-与未配对恢复2026-10-18)：A native success2、D child SIGKILL/host ledger unknown、B无tool projection/正式Context pairing拒绝、E Gateway completed/model_error与9事件冷重放同批关联。实际发送在child退出后失败，sidecar无final；原domain保存不等于模型结果交付。两批保留/独立核验不代相邻签认或原unknown仲裁，全部状态保持。

新增[X08恢复后SDK新run/双run冷读](evidence.md#x08-原路径恢复后-sdk-提交新-run-与新旧-gateway-冷读2026-10-18)：A最终183条/两代receipt、B真实新任务执行/成功投影、D新operation completed与旧incomplete、E新Registry completed18事件/旧interrupted12事件、SDK live成功而新runs.result E-05同批关联。独立新旧读进程零Session creation/无新增副作用；跨owner真实接线不等于相邻签认或旧owner仲裁，全部既定状态保持。

新增[X08新执行后独立旧Gateway查询](evidence.md#x08-新-turn-真实重交完成后的独立-gateway-再查询2026-10-18)：A最终183条正式恢复/旧85条保持、B新run真实工具及provider completed、D旧ledger incomplete、E第三进程原Gateway get/reattach/events/SDK unknown和精确重放12事件同次核对，结果完整等于重交前。补前批未在新执行后查询的边界；无新run Gateway登记、相邻签认或原owner仲裁，全部既定状态保持。

新增[X08恢复后新turn真实重交](evidence.md#x08-宿主崩溃恢复后以新-turn-重交原任务的真实副作用2026-10-18)：A旧85条/原receipt保留、B新Context缺旧工具事实但新任务可真实执行、D新binding/新run completed而旧ledger incomplete、E恢复前冷查询旧interrupted/12事件/SDK unknown关联。新两call独立身份且effects2→4行，原Registry文本在直接Session新turn前后不变；无新Gateway run登记或新执行后再次旧run查询，不声称全链共同签认/旧未知仲裁，全部状态保持。

新增[X08第二真实HTTP完成后的host crash](evidence.md#x08-第二真实模型请求完成后宿主-sigkill-与恢复排除2026-10-18)：A原生domain2/projection receipt、B真实provider第二请求消费成功/响应完整、D旧ledger incomplete、E原Gateway12事件/SDK unknown在同批关联。宿主在审计缓冲交付前SIGKILL，原路径新请求仍排除旧工具事实；跨owner调用已复核但无相邻签认/旧owner仲裁，人工清理不计drain，全部状态保持。

新增[X08成功投影后host crash](evidence.md#x08-成功结果投影已保存后宿主-sigkill-与恢复排除2026-10-18)：A两domain success/单双结果projection receipt确认，B下一prepare候选已有两success；host SIGKILL后A conversation按无turn_result跳过旧消息，D ledger incomplete，E旧Gateway12事件保留工具success/SDK unknown，新真实HTTP却无旧工具事实。同次独立复验覆盖原路径与provider日志，不冒充原owner仲裁/相邻签认或自动释放；X03/X08及全部既定状态保持。

新增[X08部分保存切点host SIGKILL](evidence.md#x08-第一结果保存后宿主-sigkill-与原路径恢复2026-10-18)：A原生domain1/无projection、B恢复conversation跳过旧assistant/tool、D旧ledger incomplete、E原Registry死owner标interrupted/SDK result_unknown同次关联；独立原路径resume真实新HTTP无旧工具事实，旧incomplete保持。stdio/SSH实际存活后由监督进程手工SIGTERM，原资源Port释放未签认；沿A-RECORDER-001，X03/X08及既有问题状态保持。

新增[X08原路径公开恢复与旧Gateway](evidence.md#x08-部分保存后的原路径独立进程恢复与旧-registry-保留2026-10-18)：A原生storage/writer关闭后由独立进程原路径resume，B新Context/真实HTTP消费原错误projection，D旧ledger unknown与E Registry completed/model_error保持，原effects/Registry原文不变，旧事件精确重放。两份独立复验覆盖原业务与恢复身份/日志/旧持久状态；正常关闭非宿主崩溃、未作原owner仲裁或相邻签认，全部状态保持。

新增[X08部分保存历史公开resume](evidence.md#x08-部分保存历史的公开-resume-与旧-unknown-保留2026-10-18)：A原domain1/错误projection2及D原ledger unknown经公开恢复保留，B新Context/真实模型HTTP消费两个错误，新operation完成不结算旧operation。新provider日志request/response/逻辑调用与独立reader同次关联，三态125/114/114条正式恢复通过；无Gateway新turn、原路径/旧unknown仲裁或相邻签认，既定状态保持。

新增[X08真实部分结果保存三态](evidence.md#x08-真实双结果第二条保存前拒绝与-step-屏障2026-10-18)：A recorder/domain仅保存第一success，B整批错误projection和下一prepare已有两个错误，C模型账结算失败、D failed final缺result导致host ledger unknown，E Registry completed/model_error及15事件重放在同次核对。第二HTTP未发生，不能从公开model_request_started推导provider消费。沿A-RECORDER-001/E-05，无物理盘故障、原owner仲裁或相邻签认，全部既定状态保持。

新增[X08真实同批双结果](evidence.md#x08-真实同批双结果的第二条保存后确认未知2026-10-18)：A逐条recordToolResults两条success已存，第二确认unknown经D默认stdio缺outcome/final信封后由B整批转错；默认恢复策略为两条同类错误加repeatedFailure，模型第二真实HTTP和E Gateway18事件消费同错误，host/ledger/Registry completed。两态103条恢复及独立artifact核对通过，沿A-RECORDER-001/E-05；保存前部分写入、物理盘故障、原owner仲裁和相邻签认仍缺，全部既定状态保持。

新增[X08原始历史native resume](evidence.md#x08-确认未知原始历史的-native-resume-与新请求消费2026-10-18)：A原domain success、B错误投影经原生conversation replay进入恢复Context及真实新HTTP，原operation completed保持；同旧turn拒绝不触发模型/工具但metadata加1。独立reader确认旧前缀与receipt不变、新operation完成；仅导出导入新storage，不计原路径恢复或未知仲裁签认，所有状态保持。

新增[X08真实Gateway对外消费与cold replay](evidence.md#x08-真实-qwenbash-确认未知的-gateway-消费与独立进程重放2026-10-18)：A success fact、D丢unknown的module response、B错误projection及E live/Registry completed在同call/run核对，独立进程原15事件零执行重放。SDK get/observe可读，result沿E-05报run_not_found，未把它记作completed成功。补真实模型/WS/读盘边，不替代批量部分写入、未知仲裁、恢复执行或相邻owner签认；所有既定状态保持。

新增[X08真实Qwen/Bash确认未知](evidence.md#x08-真实-qwenbash-结果保存后确认未知的默认-stdio-传播2026-10-18)：A recorder保存success后注入unknown，D默认stdio response丢outcome/final，B hostToolPort/M16保存错误投影，第二真实模型请求消费错误、host/ledger completed。两态同链/独立reader及artifact复核补真实provider缺口，但仅单结果/无Gateway、批量部分写入、物理盘故障、恢复仲裁或双方签认；沿A-RECORDER-001，X08 blocked/UNI-03 partial与六项open保持。

新增[X04取消后的原消费者观察](evidence.md#x04-stdio-取消后的原-callmodule-拒绝与-loop-返回2026-10-18)：C hostModelInvokerPort省略close/settle的call级signal，D server factory仍强制绑定controller.signal；同preparation宿主成功账与child SidecarAbortError实测并存，B原Loop最终aborted/仅user。共同复验需分别断言host账、child消费、Loop/ledger与provider审计终态；本批未签认C/D职责、未覆盖恢复账或完整四场景，状态保持。

新增[X04 stream/settle消费者对照](evidence.md#x04-复制-prepared-的-stream-与账单消费者边2026-10-18)：同公开端口三态关联prepare/module ID、真实HTTP、独立日志及重复账单，浅复制成功执行不消除物化绑定失败；clone直接stream控制组与默认只读插件视图区分。B请求复制与C宿主preparation owner有局部共同边证据，尚无双方签认、取消/断连/真实超预算或Context来源恢复，既定partial/blocked/open保持。

基线为 `44440c9fd23eacc73d0826e662f746bd28da5aa1` 及当前保留的工作树改动；2026-10-18 实际 goal 查询为 active。仅写 B 目录，模块全部 partial、X08 blocked、五 P1/一 P2 open。双方符号已只读核对，不表示相邻 owner 已签认，也不将各组独立绿色结果拼成共同验收。矩阵本身不新增共同验收通过项。

新增[升级拒绝consumer证据](evidence.md#插件升级拒绝旧状态后的缓存替换2026-10-18)：同Gateway三个新stdio依次completed/failed/completed，v2拒绝旧v1后合法failed final携空state，下一次消费者收到空state。目标迁移失败保留原快照的门禁仍未满足；与factory unknown、冷重开重置及B-M07-001重入分别登记，不以第三次success关闭UNI-07或此前unknown。

## 共用身份与判定

每次共同复验保存适用的 `project/session/turn/run`、`operationId/requestId/attempt`、`moduleInstanceId/connectionGeneration`，关联 `receiptId/entryId/sequence`、`contextId/revision`、`toolCallId` 或 `itemId`。不适用字段明确省略，不用新 run 身份补旧 operation。比较执行事实、正式 JSONL/domain restore、Context、实际模型请求及 Gateway/client 投影；trace 用于关联和缺口，不生成提交事实。

确定未保存、已保存未投影、receipt unknown、无终态 incomplete、已知 cancelled/failed、result_unknown 分别保留。新请求成功、旧请求去重、read diagnostics=[]、domain restore 或 pairing 单项通过，均不能自行结算旧操作。下表是后续同一输入上的联合断言，当前未宣称通过。

## 五条 X 边

### X02 / Partial

新增[未注册插件子进程边](evidence.md#sidecar-退出后的插件普通子进程与人工清理边界2026-10-18)：普通Node spawn后代在产品dispose后仍PPID1/端口可达，直接stdio已退出且project disposed/lease0；人工清理不计产品排空。M07创建者与外层child owner需共同明确资源登记/子树边界，不外推为SessionExecutionProvider或内置工具失败，不关闭现有问题。

新增[生产SIGKILL升级](evidence.md#忽略-sigterm-后默认-stdio-升级-sigkill2026-10-18)：临时插件忽略SIGTERM后真实listener仍可达，默认第二段5002ms后SIGKILL；原cancelled/8条恢复保持，但未返回instance/未dispose。该child owner fallback与插件正常释放、跨signal反例和全树drain分别登记，不关闭门禁。

新增[create持续挂起的stdio关闭](evidence.md#create-持续不返回时的默认-stdio-终止边界2026-10-18)：合法cancelled后生产连接等待5000ms再SIGTERM；真实listener随child退出关闭、无returned/dispose marker。不同于正常迟到实例清理，不关闭同runtime重入、外部资源树/后代进程或E-04；作为主动卸载进程fallback局部证据。

新增[实际Gateway初始化中dispose控制](evidence.md#完整-gateway-初始化中-dispose-与迟到实例真实-listener-释放2026-10-18)：挂起create获取真实listener，abort后放行、迟到单dispose关闭端口且无hook，8条正式恢复accepted。与同runtime跨新signal漏清理反例不同；E-04维护拒绝及dispose返回时submit未完保留，不是全owner释放签认。

新增[计数状态consumer证据](artifacts/gateway-plugin-state-reopen.json)：同Gateway两run经两个stdio回传/续传count1→2，独立冷Gatewaycreate无旧state、count1。当前pluginState属于宿主Loop内存续传，持久operation terminal未含此字段；该实测不证明目标状态迁移，snapshot/dispose marker与三轮success都不能关闭UNI-07。

双方符号：B [LoopPluginRuntime](../../../../src/agent/loop/plugins/LoopPluginRuntime.ts):49-105,197-225,330-358 的 initialize/dispatch/finish/snapshot/dispose 产生候选并清理插件；[createLoopComposition](../../../../src/agent/loop/plugins/createLoopComposition.ts):60-75 每 run 创建 runtime。[ContextStore](../../../../src/agent/runtime/context/ContextStore.ts):88-145 的 validate/apply 独占 Context 变更；[loopContext](../../../../src/agent/runtime/context/loopContext.ts):16-72 关联原 receipt、恢复已保存投影。外层 Session/Loop/writer 生命周期沿 E [coverage](../E/coverage.md) 的 M21.a/b、E-11 核对，插件 dispose 不证明外层全部释放。

共同输入/条件：固定 run/generation、输入 revision、候选 operation 与 receipt；分别执行正常、hook 抛错、忽略 abort 的迟到 effect、create 未完成时 dispose、公开同 runtime 重入。比较创建/结束/释放次数、旧 effect 是否写入、新 run revision 与资源。已保存投影失败只用原 receipt 恢复，不再 save；未保存旧候选不得 apply。

已有[同实例三态](evidence.md#b-m07-001-同实例生命周期三态复跑2026-10-18)、[启动五态](artifacts/gateway-plugin-startup.json)及完整 Loop 局部证据；B-M07-001 重入/迟到 create 仍 open。production 每 run 新建不关闭公开 runtime 问题；全 owner teardown、目标 manifest/状态迁移未通过。

### X03 / Partial

双方符号：B [compactionSupport](../../../../src/agent/loop/compaction/compactionSupport.ts):14-62 的 persistCompactSnapshot 提交候选，[loopContext](../../../../src/agent/runtime/context/loopContext.ts):94-121 的 commitContextCompaction reserve→save→确认→apply。B/A [durableContextRuntime](../../../../src/agent/modules/context/durableContextRuntime.ts):68-115 打开/延迟结束 bracket；A [TurnRunner](../../../../src/agent/turn/TurnRunner.ts):483-514、[AgentSessionEventRecorder](../../../../src/agent/session/AgentSessionEventRecorder.ts):318-385 保存 replacement/关闭 bracket，[SessionDomainValidation](../../../../src/session/events/SessionDomainValidation.ts):326-335 拒绝 pending 下终态；[GatewayManualCompactionCoordinator](../../../../src/gateway/client/GatewayManualCompactionCoordinator.ts):34-65 消费 manual 返回/异常。

共同输入/条件：固定 compaction operation、原 revision 和 summary 候选；分别在 summary 前/中、save 前/后、receipt 返回前、apply 前取消/失联，正常 signal 与忽略 signal 分开。比较 boundary/原 receipt、Context、compaction 终态、turn result、manual run 与冷恢复模型请求。丢弃未保存候选须关闭对应 bracket；保存后 unknown 按原持久 owner 查询，不能改成确定 failed 或重复摘要。

真实取消、SIGKILL、snapshot/恢复 HTTP 有局部证据；迟到候选被丢弃但 bracket 未关是 B-X03-001。A-COMPACT-001 及 manual Gateway 接收端依 [A issues](../A/issues.md)。正常 signal 对照和独立新 turn 成功都不关闭旧 bracket。

### X04 / Partial

新增[Session/stdio unregister对照](evidence.md#x04-session-stdio-prepare-后撤销-provider-与重新注册2026-10-18)：旧prepared1无provider可acquire，HTTP0/合法failed final/原child failed估算账/14条正式历史成立；新register2后新turn成功，36条保留旧前缀。B消费者/A持久/C generation与账单/E trace在同次核对，旧trace明确缺attempt/log，不冒充相邻签认或冷恢复；replace静默转新代仍未通过，UNI-05/06/08保持partial。

新增[旧代disposer拒绝传播](evidence.md#x04-session-stdio-旧代清理拒绝的关闭结果传播2026-10-18)：实际Session/stdio原业务22条/completed、单receipt/provider/query正常，old disposer故障由retired rejected保留；首次/再次registry.dispose却fulfilled。B业务消费者/A持久/C资源owner需共同区分业务成功与清理失败；沿用C原P1，callback调用不算释放成功，不冒充相邻签认，UNI-06/07/08保持partial。

新增[实际Session/stdio在途旧代](evidence.md#x04-session-stdio-旧流退役与-registry-dispose-返回屏障2026-10-18)：首B后replace并关闭registry，新acquire拒绝而旧retired/原turn未完，JSONL10条incomplete；放行后原child/Loop/ledger completed、22条/单receipt/provider与query对齐。B消费者/A持久/C registry owner有同次证据，沿C原漏等P1而非新B项；显式owner动作/受控迭代，非project整体停机或相邻签认，UNI-05/07/08保持partial。

新增[实际Session/stdio replacement](evidence.md#x04-session-stdio-prepare-后替换-provider-generation2026-10-18)：原prepared在generation1准备、await旧retired后经原Loop由generation2发送，新turn为2→2；两轮43条正式恢复、单assistant receipt和完整provider/双producer查询同次核对。沿用C既有generation P2，未获相邻签认；借用registry归应用owner而非Session，显式替换/marker不等于project自动reload或冷结算，UNI-04/05/07/08保持partial。

新增[原生内存writer同实例对照](evidence.md#x04-原生内存-writer-下-dispose-后再次真实执行2026-10-18)：原turn cancelled后同Session再submit，第二默认stdio/execute/HTTP成功、内存14→36条及原receipt独立核对。B Session/runner停止接纳、A writer可选关闭与D sidecar新run连接共同边有直接反例；未签认相邻owner，不从审计导出声称持久/冷恢复。JSONL旧incomplete及所有门禁保持。

新增[dispose后同实例接纳](evidence.md#x04-dispose-后同-session-新-turn-的接纳与持久拒绝2026-10-18)：新turn已发started/setup/turn_started，再因closed writer失败；wire/HTTP/JSONL无增量。停止接纳条件未被明确关闭状态实现，仅writer阻断；B Session/TurnRunner与持久owner需联合核定，旧ledger仍incomplete，不以新轮无模型调用关闭active unload。

新增[dispose导出历史的高层resume](evidence.md#x04-dispose-原始历史的公开-resume-与新-turn-对照2026-10-18)：原始10条导入新临时native storage后，原turn重试duplicate_turn_start/execute0/HTTP0、metadata加1；新turn真实HTTP一次/单receipt/33条正式恢复，旧operation仍incomplete。补UNI-03/05/06/08局部重启消费，不替代原路径恢复、费用settlement或active unload旧操作收敛。

新增[真实流在途直接Session.dispose](evidence.md#x04-真实模型在途-sessiondispose-与持久终态屏障2026-10-18)：dispose返回时原submit未完/child活，随后wire cancelled/host账成功，但closed writer拒绝terminal commit、原10条ledger incomplete。B Loop终态、A writer receipt与M21 Session释放需要同输入核定先后屏障；该入口与E-11 handle漏调用Session.dispose不同，不冒充相邻签认或新增B编号。

新增[原server capability拒绝](evidence.md#x04-原-server-公告能力不兼容的真实-stdio-拒绝2026-10-18)：公告execute disabled/batch-only/plugins1，经真实stdio hello/capabilities后原client明确拒绝；原factory未执行，模型/HTTP0，各6条独立恢复、直接child退出。补startup协议分支，临时entry配置原server不是默认CLI配置，完整激活诊断/回滚与相邻签认仍缺。

新增[startup缺失/身份拒绝](evidence.md#x04-必需模型端口缺失与真实-stdio-身份拒绝2026-10-18)：在原factory输入显式移除model或execution，connect前TypeError；原default stdio配置expectedModuleId不符在hello后明确拒绝。三组无execute/模型/HTTP，各6条正式恢复；必需端口类型外故障注入、身份检查与目标结构化激活诊断分列，不升级完整startup门禁。

新增[同wrapper正常消费对照](evidence.md#x04-stdio-同观察包装的正常结算与正式恢复对照2026-10-18)：未取消时原child settle成功返回，单assistant receipt/Context0→1、22条恢复、双producer turn/model/message61/7/7均有完成provider关联。与取消组原call拒绝分别核对，正常轮不升级四场景；B提交、C账单与D/E终态投影/查询有同次局部证据，未作相邻owner签认。UNI-02/03/05/06/08所缺的默认物化、全部来源mapping、冷settlement及在途资源条件仍在。

新增[默认stdio消费者](evidence.md#x04-默认-stdio-首-delta-取消的双-producer-与持久终态2026-10-18)：原Session首delta取消，host成功账单response、child cancelled final、14条domain/Context/ledger恢复及两个producer在同次核对，provider pending缺口沿正式query保留。本次无部分assistant receipt，直接Loop保存B的组不追溯推广；补UNI-02/03/05/06/08局部真实传输边，旧账恢复/全部四场景及相邻签认仍缺。

新增[正式trace冷消费](evidence.md#x04-关闭与取消后的正式-trace-消费和-context-收据2026-10-18)：真实close/abort按turn、model及abort message查询，complete但provider_log_reference_missing/reconstructable=false；abort receipt与Context0→1/原value对齐。B提交/Context、C pending provider和E query分类同次核对，单producer不替代双producer，原账单/响应缺口和全部门禁保持；未获相邻签认。

新增[完整Loop关闭/取消消费者](evidence.md#x04-完整-loop-首-delta-后-return-与-abort-的账单和持久边2026-10-18)：受控cleanup gate释放前ending pending/settle未就绪，之后两组cancelled本地账一致；return无terminal/receipt，abort单文本receipt及aborted。独立pending2/完成provider日志0，沿用C early-close审计/冷结算边；这是active unload的消费前置条件，非生产Gateway卸载或所有资源drain，四场景/UNI状态保持。

双方符号：B [AgentLoopRequestPreparation](../../../../src/agent/loop/model/AgentLoopRequestPreparation.ts):54-77 prepare/复制及 canonical 记录；[LoopPluginRuntime](../../../../src/agent/loop/plugins/LoopPluginRuntime.ts):362-366、[policyPlugin](../../../../src/agent/loop/plugins/builtin/policyPlugin.ts):79-87 快照；[compactionPolicy](../../../../src/agent/loop/plugins/builtin/compactionPolicy.ts):84-103,146-150 消费 routed budget。C [hostModelInvokerPort](../../../../src/agent/modules/llm/hostModelInvokerPort.ts):84,115-145 绑定/物化 preparation；[sidecarDefaultModuleDispatcher](../../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts):110 起调用 model materialize；[routerModelInvokerAdapter](../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts):35-75、[RouterRuntime](../../../../src/router/RouterRuntime.ts) materialize/execute 与 [ModelInvocationProviderRegistry](../../../../src/model/providers/ModelInvocationProviderRegistry.ts) generation/lease 管实际模型。

共同输入/条件：固定 preparation、logical call/attempt、Context refs、provider generation；分别比较原对象/只读复制、无变换/opaque 替换、路由窗口变化、prepare→stream 间替换、materialize 前/中 cancel。默认 Loop 必须实际到达合法 materializer；canonical/provider bytes/invocation receipt 按同 attempt 对齐，缺 mapping 明确不可重建；取消候选不被后续消费，旧 generation lease 真正释放。

B-X04-001 复制绑定失败令默认 materializations=0，HTTP200 不补该路径；额外原对象 public-port 调用只是控制。C [issues](../C/issues.md) 的 opaque 来源、generation、materialize signal 是不同缺口；registry 退役 generation 与整个 project generation 替换分别验。以上只覆盖所列调用边。

#### X04 四场景证据对应

按[四场景维护门](../../module-responsibilities-review.zh.md#五项协议缺口的四场景维护门)逐格对应；正常成功和复制拒绝是控制输入，不能充作startup failure或replacement。以下均保持partial；78497三态、76623/68585和后续Loop/stdio各批独立登记，不视为同轮或同operation。新增正常stdio对照不新增故障场景通过项。

| 场景 | 当前证据与适用边界 | 仍缺的共同复验 |
| --- | --- | --- |
| startup缺失/失败 | [93433端口/身份三态](evidence.md#x04-必需模型端口缺失与真实-stdio-身份拒绝2026-10-18)及[94649公告三态](evidence.md#x04-原-server-公告能力不兼容的真实-stdio-拒绝2026-10-18)：前者connect前或hello后拒绝；后者原server公告disabled/batch-only/plugins1，capabilities后原client拒绝，factory0。均execute/模型/HTTP0、各6条正式恢复；clone不是startup故障 | 类型外端口注入/临时server entry不等于实际配置缺失路径；仍需结构化model/routing缺失诊断、全部装配资源回滚和相邻owner签认。所测streaming/plugins不兼容已明确拒绝，不再列为完全未运行 |
| runtime disconnect | [76623额外原对象TCP四态](evidence.md#x04-额外原对象-public-port-tcp-物化四态2026-10-18)观测成功response丢失重放不重复materialize；取消两态HTTP0/ledger cancelled。78497为直接bridge，没有传输断连 | 默认Loop实际进入合法materializer后的同消息重放、晚到候选不消费、原preparation/attempt/Context来源及账单共同核对；当前被B-X04-001阻断 |
| active unload | [97275原Session.dispose](evidence.md#x04-真实模型在途-sessiondispose-与持久终态屏障2026-10-18)：首B后dispose早于submit/child，wire cancelled但writer关闭、ledger incomplete；[4914内存writer对照](evidence.md#x04-原生内存-writer-下-dispose-后再次真实执行2026-10-18)旧turn cancelled后同Session新turn再起stdio/真实HTTP并completed；[258导出历史resume](evidence.md#x04-dispose-原始历史的公开-resume-与新-turn-对照2026-10-18)新turn成功仍不结算旧磁盘operation；[68585 generation对照](evidence.md#x04-真实-provider-generation退役与整体-dispose2026-10-18)registry.dispose早于旧retired | 原入口已有持久屏障及停止新接纳反例，writer差异已实测；仍需显式关闭接纳、当前和retiring流关闭、terminal/receipt在writer释放前确认，原settlement与完整资源树释放共同核对。内存审计副本、最终child退出或导出历史恢复不补旧磁盘operation |
| replacement | [实际Session/stdio替换](evidence.md#x04-session-stdio-prepare-后替换-provider-generation2026-10-18)原prepared在1准备/await retired后由2发送，新turn2→2；原Loop/child结算、43条持久历史和provider/trace已核对。此前[generation命令](reproduce-provider-generation.md)unregister对照HTTP0/provider_not_found仍分列 | 旧prepared未绑定旧实现或显式拒绝，故门禁未通过；新turn新代成功已有局部控制，仍需旧generation/缓存释放、自动project替换及冷查询合同共同核对。借用registry不归Session释放，clone不作为实现替换试验 |

#### X04 UNI 对应与本地状态

依据[UNI原规则](../../module-entity-contract.zh.md#统一机制复用审核门禁uni-01uni-08)，下面只细化X04，本组和相邻组门禁状态不变。

| 门禁 | 已核对与缺口 |
| --- | --- |
| UNI-01 | B RequestPreparation只复制请求；C host adapter绑定preparation，dispatcher持宿主prepared，Router/registry负责发送/generation。读取这些符号不是全部写点审查或双方签认 |
| UNI-02 | 78497原生日志reader之外，后续stdio正常对照已有同sink双producer/Context/provider三类正式查询；取消组仍保留provider缺口。探针markers/wire为观察，不替代产品事实源；完整来源mapping与共同验收仍缺 |
| UNI-03 | 78497重复settle不增加发送/日志；后续stdio正常对照单HTTP/单assistant durable receipt，取消组零assistant且known cancelled。没有工具副作用或所有重试单写证明 |
| UNI-04 | 直接bridge仍为审计装配；后续默认source stdio基线及委托原factory观察批次分别登记，显式空tools变换保留。75354复制物化反例、发行包/Gateway完整装配未通过，不能以正常consumer对照替代 |
| UNI-05 | 浅复制同preparationId到stream/settle；clone新ID被拒。logicalCallId关联HTTP日志，但accounting attemptId与requestLogId不同，未建立二者映射；不能声称全attempt因果链已闭合 |
| UNI-06 | 后续source CLI/真实stdio已有正常22条与取消14条正式恢复及独立query；正常child原settle返回、取消原settle拒绝分别证明。没有本条链的SDK/Gateway或冷settlement恢复，不将日志success当可恢复账单 |
| UNI-07 | host adapter的preparationContexts/preparationIds为端口内WeakMap，symbol为同进程关联；dispatcher的preparations/modelStreams/settled为每execution本地Map，settle删除prepared但保留settled直到dispose；dispose:227-232先清Map再等待stream关闭。78497只证明终态清理后无探针进程，不证明在途旧prepared/generation排空或WeakMap回收时点 |
| UNI-08 | 三态、直接Loop及source stdio正常/取消各有真实Qwen和独立核对；正常轮原runner失败但全部原artifact另经离线复核通过，双producer/Context/provider关联为局部证据。四场景同production composition、完整来源mapping、冷费用恢复和跨owner签认仍缺 |

跨组责任保持分开：B-X04-001由B请求复制/策略视图到C物化绑定共同复验；C原opaque来源P1需要M11逐输出mapping与TraceStore降级；C prepare/stream generation P2和registry.dispose漏等P1需要generation owner核定；C materialize signal P2要同时区分delegate无signal与server execution fallback可取消等待。C现有settlement invocation身份/冷恢复门禁也未由本次同identity重复settle覆盖。只引用[C现有台账](../C/issues.md)，不新增B编号、不修改C状态、不冒充C签认。

### X08 / Blocked

新增[投影确认后崩溃](evidence.md#x08-成功结果投影已保存后宿主-sigkill-与恢复排除2026-10-18)：domain2/projection2/receipt/下一prepare成功结果均在，原路径恢复仍按未完成turn跳过消息；Gateway12事件含两success而新HTTP只有user历史，旧ledger incomplete。此批排除“只是第二结果没落盘”的解释，但不单凭观察定义新根因；原owner事实、恢复Context和operation终态仍需共同仲裁，X08 blocked及X03/既有open保持。

新增[第一结果保存后host崩溃](evidence.md#x08-第一结果保存后宿主-sigkill-与原路径恢复2026-10-18)：两个真实effect但仅一个domain result、无projection/turn terminal；原Gateway interrupted/SDK result_unknown，原路径新HTTP只有user历史，旧ledger incomplete未结算。需A持久owner/D原operation/B消费/E恢复分类共同核定旧第二结果与副作用；手工清理和新operation完成不满足该门禁，X08仍blocked，X03及全部既有open保持。

新增[原storage路径独立进程resume](evidence.md#x08-部分保存后的原路径独立进程恢复与旧-registry-保留2026-10-18)：原关闭后恢复，两个故障旧unknown/domain1/projection2不变，新turn成功不改原Registry/副作用，旧Gateway15事件仍原样重放。补原路径消费者证据，但旧第二成功事实与旧operation终态仍未仲裁；正常关闭不可替代宿主崩溃、在途替换或四场景完整验收。

新增[部分保存后的真实新请求](evidence.md#x08-部分保存历史的公开-resume-与旧-unknown-保留2026-10-18)：两故障态公开resume从原92条conversation恢复两个错误投影，并实际发出一次新HTTP；原domain仍仅第一success，旧unknown/收据/全部旧条目不变，最终114条。旧turn重复提交零模型/工具但metadata新增，需与未知仲裁分列；原owner第二结果恢复与原operation终态共同条件仍未通过。

新增[第二保存前普通/typed拒绝](evidence.md#x08-真实双结果第二条保存前拒绝与-step-屏障2026-10-18)：两条合法真实call均已执行，仅第一domain success写入；完整错误投影不足关闭第二domain call。新模型prepare含两错误，但A recorder开新step时拒绝旧step completed，C accounting无该调用snapshot再拒settle，D发送无有效result的failed final；B/host未知与E model_error各自保留。与after-write批次的HTTP2/旧completed分列，保存前拒绝新证据不等于物理故障/unknown仲裁或四场景共同验收。

新增[同批第二结果after-write确认故障](evidence.md#x08-真实同批双结果的第二条保存后确认未知2026-10-18)：本次已覆盖两个合法真实provider call、原生scheduler/Bash和默认source stdio；原两条domain success与整批错误投影/下一请求/live重放逐call对齐。A recorder.ts:291-304的完成屏障、D client.ts:1247-1277的错误信封、B hostToolPort.ts:208-214的批量转换和恢复提示需共同核定；不能把批内repeatedFailure当作副作用重试，或以Registry completed关闭未知。未做保存前切断/物理故障、四场景完整装配或owner签认，X08仍blocked。

双方符号：D [ToolRuntime](../../../../src/tool/execution/ToolRuntime.ts) execute/permission、[ConcurrentToolScheduler](../../../../src/tool/scheduler/ConcurrentToolScheduler.ts) 产生执行事实，[hostToolPort](../../../../src/agent/modules/capability/hostToolPort.ts):194-210 交给调用方。B [toolBatchStages](../../../../src/agent/loop/tools/toolBatchStages.ts):67-126 配对/提交/中断补偿，[CommitLedger](../../../../src/agent/loop/CommitLedger.ts):14-61 记结果并 close，[TurnFinalizer](../../../../src/agent/loop/TurnFinalizer.ts):65-75 补悬空 call，[loopContext](../../../../src/agent/runtime/context/loopContext.ts):148-178 保存 projected message。A writer/receipt 与 [MessageProjector](../../../../src/context/projection/MessageProjector.ts):20-49,154-203 形成恢复输入，B Context 再校验。

共同输入/条件：固定 toolCall/执行 operation、真实结果原文和 receipt；分别执行 allow/deny/timeout、permission pending abort、副作用后 cancel、result 保存后 projection 前 replacement、orphan/duplicate results。比较副作用次数、domain tool_result、projected message/补偿、Context pairing、下一请求正文与原 ledger。真实结果与补偿必须单次仲裁，额外结果不得静默丢失；不能仅为配对覆盖已知成功或再执行工具。

B-M16-001/B-X08-001 open；[permission dispose](artifacts/permission-dispose.json) 两错误 receipt、[冷重开](artifacts/permission-dispose-cold-reopen.json) 连续新 operation unknown、[D 输入独立核对](verify-d-recovery-evidence.mjs) 的成功事实/占位/错误内容差异均保留。单副作用、deny/timeout 正控或 domain accepted 不关闭仲裁/恢复失败；D X07/X12、A 持久 owner 和 Linux/nsjail 仍需同链验收。

### X09 / Partial

双方符号：B [SteerMailbox](../../../../src/agent/session/SteerMailbox.ts):107-149 enqueue/claim/ack/close；[TurnSteerDelivery](../../../../src/agent/turn/TurnSteerDelivery.ts):32-59 claim→save、ack→project；[HostSteerCommit](../../../../src/agent/modules/steer/HostSteerCommit.ts):20-57 persist/confirm；[hostTurnCallbacks](../../../../src/agent/modules/turn/hostTurnCallbacks.ts):48-64 与 [loopContext](../../../../src/agent/runtime/context/loopContext.ts):74-92 保存/关联候选。A [SessionDomainValidation](../../../../src/session/events/SessionDomainValidation.ts):98-110,468-501 校验 inbox 消费，[TurnRunner](../../../../src/agent/turn/TurnRunner.ts):572-618 收尾，[AgentTranscriptProjections](../../../../src/session/projection/AgentTranscriptProjections.ts):168-178 过滤 incomplete turn。

共同输入/条件：固定 item、原 receipt/entry、revision、mailbox 与 durable inbox；保存前/后 cancel、receipt 响应丢失、ack 后 project 抛错、host SIGKILL/replacement、冷 reopen 分开。比较 claim/save/apply/ack/unapplied、旧 turn/operation、恢复模型请求原正文次数；不重存 item 补 applied，close 不得 discard 已消费项。按原身份确认交付或明确未交付/unknown。

B-X09-001 保存后取消/替换与 A-STEER-001 ack 后 project 异常不同；正常控制有单 receipt→apply→ack。host 存活写 error 后新 HTTP 原 Steer 一次，SIGKILL 无 turn_result 后新 HTTP 为0，分别保留。A [factory/source stdio/SDK 续证](../A/issues.md) 另有两 item 的 snapshot/history 分歧；receipt 可查和新成功不关闭旧交付。

## Factory Final 与真实断连

补[正式SDK start实际消费](evidence.md#正式-sdk-发起运行后的-unknown-消费与精确重试2026-10-18)：同request/operation的factory无有效result，handle failed/四事件、get completed/model_error/五事件、result scope报错及ledger unknown分别保留。精确SDK重试零执行零写，新控制run成功仍不settle原unknown；两失败轮及连接顺序限制不升级为共同验收。

同三类输入另补[正式SDK冷查询](artifacts/gateway-plugin-sdk-reopen.json)：get/observe与Gateway同源，旧run completed/model_error、新run completed；result旧/新均run_not_found，沿用E-05。SDK查询零transport执行/零写，原ledger unknown保持；result API的scope失败不能冒充unknown正确交付，仍未满足UNI-06全链。

三类输入追加[独立Gateway冷重开](artifacts/gateway-plugin-cold-reopen.json)：原local.dispose/WS关闭后，新进程读同持久目录，旧run/events查询及精确submit不启动transport/不写JSONL；新run新binding成功而旧unknown保持。该批原宿主进程仍等待child且持有HTTP tripwire，只证明Gateway consumer独立进程恢复，不补整宿主崩溃、旧operation协调或真实工具/模型任务条件。

新增[主动status批次](artifacts/gateway-plugin-drift-status.json)补齐两态原sidecar snapshot：failed final后按原requestId查得state/outcome failed、cancelRequested=false；同次host仍unknown、Gateway model_error。查询由B探针插入，默认host没有消费该诊断作为reconciliation；原被动wire批次未查询status的限制仍保持。该增量只补本行startup/disk故障两端状态，不关闭旧unknown或推广到实际工具effect/真实EOF。

共同边为 B M07 loader/Loop、E M17/X12 client/server、A Host/ledger，Gateway 投影沿 E 原责任。代码为 [server](../../../../src/agent/modules/transport/agentLoopSidecarServer.ts):259-270 accepted→311-320 factory→393-424 普通失败 final；[client](../../../../src/agent/modules/transport/agentLoopSidecarClient.ts):679-735 final 校验/异常协调、1020-1048/1348-1356 ledger/terminal 读取，再到 TurnRunner。沿用 [D issues](../D/issues.md) 原八项/X12作为共同复核证据，M17主责仍为E，D负责M14/M15执行/权限边；不建 B 重复 ID。

| 输入/切点 | 当前可确认事实 | 共同复验条件 |
| --- | --- | --- |
| factory 普通抛错：host describe 后临时插件版本变化/entry 删除 | 原[drift JSON](artifacts/gateway-plugin-drift.json)仅源码归因；新增[wire批次](artifacts/gateway-plugin-drift-wire.json)直接捕获同request/stream的execute→accepted→failed final(payload仅error)→host stdin-end→child exit0。零import/create/provider，host仍unknown/TRANSPORT_INTERRUPTED、Gateway model_error；未查询原sidecar实时status | wire缺口已局部补齐，仍需两端status/ledger及其他effect切点联合核对。声称已知failed须有原owner的有效终态；本批failed final未满足client AgentLoop result/messages，通用TRANSPORT_INTERRUPTED不证明socket/进程死亡 |
| accepted 后真实 EOF/进程死亡、无可信 final | 既有TCP/SIGKILL、D恢复输入之外，新增[完整Gateway/default stdio对照](artifacts/gateway-plugin-accepted-kill.json)：accepted后实际SIGKILL、stdout EOF、无原final，host unknown/lastAppliedSequence=-1、Gateway model_error；新binding成功旧unknown保持 | 同入口死亡次序已补；仍须执行后effect/原receipt和冷恢复的共同条件。死child无法查询实时status，不以新server查询替代；协调前不重execute，Host普通error/新Gateway event不替代原未知终态 |
| 显式 result_unknown final/协调失败 | 持久双入口复跑保留 typed unknown 与普通 error 分支 | 保留 unknown code、原 operation/attempt/receipt 和占用，在 client→TurnRunner→Gateway/SDK 逐端比较；迭代器自然结束不证明终态交付 |
| 恢复临时文件后新 binding 成功，再精确重试旧 run | drift 新 stdio/instance/generation 成功；旧5事件精确重放、旧JSONL前缀保持、旧operation仍unknown | 新旧 binding 独立核对；关闭旧 unknown 需要原 operation 的权威 reconciliation 和明确终态，新 run success/文件恢复/duplicate 不具该证明力 |

## 四场景的共同集合

外层释放双方符号另核对：[createAgentSession](../../../../src/agent/session/createAgentSession.ts):196-204,214-245 给 Handle 的 onDispose/失败回滚只装配 configuredDisposer 与 runtimeResources；[TurnRunner.dispose](../../../../src/agent/turn/TurnRunner.ts):711-719 才拥有后台标题失效、transcript.close 和 loop.dispose。这使 E-11 的“外层 disposed”与 B 插件释放不能互相替代。post-turn 边为 [InProcessGateway](../../../../src/gateway/client/InProcessGateway.ts):1788-1796 → [GatewayRuntimeRefreshBundle.afterTurnCompleted](../../../../src/cli/GatewayRuntimeRefreshBundle.ts):115-132 → [ProjectMemoryMaintenanceController.schedule](../../../../src/cli/ProjectMemoryMaintenanceController.ts):50-52；共同复验须同时保留业务结果、释放/交付屏障和未处理拒绝，而不只观察 project lease。

持久提交接收端为 [TurnRunner](../../../../src/agent/turn/TurnRunner.ts):386,483-514 → [CommitReceipt.commitTranscript](../../../../src/agent/runtime/context/CommitReceipt.ts) → 原 transcript writer/recorder，再由 loopContext 使用原 receipt；adapter 不另造持久 owner。跨进程 writer 归 A-PERSIST-001，审计矩阵不以 receipt 可查询替代正式恢复可读。

| 场景 | 同链输入与双方观察点 | 当前未通过项 |
| --- | --- | --- |
| 启动缺失/初始化失败 | missing/API/version、partial create、cycle/owner冲突；M07 loader/runtime 与宿主 factory/资源 owner 同时记 ready前后的创建/回滚。按[目标合同](../../module-entity-contract.zh.md):159-174 验 required/optional/safety、创建前依赖校验及640-649状态迁移/生效回执 | 现行 plugin.json 不是完整目标 manifest，cycle 在 create 后才检测。snapshot marker 不证明 durable migration，dispose marker 不证明全部 rollback；E-11 初始化失败清理仍开 |
| 运行断连/能力失败 | X03 summary、X08 effect/result、X09 receipt 各选保存前/后断连，做精确旧请求和新 operation 控制；比较 server/Host ledger/JSONL/Context/client | B取消缺陷、D unknown/恢复、C取消/generation 未通过；factory failed final 不替代真实断连 |
| 主动卸载 | [LocalGatewayLifecycleBundle](../../../../src/cli/LocalGatewayLifecycleBundle.ts):34-84 admission/各 owner drain 对照 B runtime/Context、D工具/权限/stdio、C active/retiring provider；观察子运行/MCP/writer/维护/client交付 | permission dispose 资源回调先返回而 submit 未完；首轮默认维护拒绝 exit1，带 rejection listener 的补证不证明默认存活。E-04/E-11/E-13/E-14/E-16、C退役generation保留，disposed/lease0不证明全树drain |
| 替换实现/跨重启 | 固定旧 operation/receipt 和两 binding/generation，保留旧结果/占用再接纳新 scope；独立 storage/domain/Context/SDK 重开、查旧请求 | 磁盘注入是受控时序；A多writer/domain、C generation/lease、D admission/reconciliation、E释放及B配对/Steer仍缺。旧owner存活顺序调度不证明默认Gateway多owner或全并发安全 |

## UNI 逐项共同条件

[逐机制复用表](mechanism-reuse.md)把当前Context、提交memo、插件/预算/恢复、mailbox/交付缓存、prepared、配对、scheduler及transport/observation的scope与查询来源分开；以下共同条件仍需真实双方行为证明，不能以源码字段登记关闭。

定义沿[目标合同](../../module-entity-contract.zh.md):126-133，本表细化复验入口，不另立机制。

| 门禁 | 双方符号/共同断言 | 当前限制与剩余项 |
| --- | --- | --- |
| UNI-01 机制归属 | ContextStore管运行Context，A writer/recorder产receipt，D ToolRuntime/scheduler/permission产执行裁决，C registry管generation；B插件/adapter交候选/映射，按X边核对实际调用 | 同名接口/目录/此表阅读不代替唯一owner证明，跨组签认与全部写点审查未完 |
| UNI-02 统一追踪 | B canonical/mutation与sidecar publisher→RuntimeObservation/同sink→TraceStore，按原producer/event/sequence查两来源，对比request/receipt | opaque可能仍complete/reconstructable，SIGKILL缺producer end；E trace gap/query沿原状态，不以日志补业务提交 |
| UNI-03 单一写入/提交 | X03/08/09同operation/receipt同时断言副作用、save、apply、终态，不以第二次save修投影 | 双结果、orphan静默丢失、A多writer重复sequence/保存后unknown阻止通过；无重复执行只是其中一项 |
| UNI-04 装配/实例 | createLoopComposition、default stdio factory/loader、hostModelInvokerPort、ProjectModelRuntimeBundle/registry与Session执行装配按scope/generation核对 | 五态/drift仅局部；runtime重入、默认prepared绑定、manifest/迁移、失败全资源回滚未过 |
| UNI-05 身份/因果 | 原run/operation/request/attempt→binding→receipt/entry→revision→toolCall/item全链对照，重放不重编号、不补旧终态 | 新binding成功/run去重不结算旧unknown，多owner/迟到响应全顺序未证明 |
| UNI-06 查询/兼容 | 同输入比较raw reader、正式domain restore、Context、Gateway events/result、SDK history及下一模型请求 | permission坏历史domain通过而Context失败；A重复sequence raw无diagnostic却restore拒绝；Steer snapshot/history、Gateway final/manual查询仍缺。读取同源不等于消费语义相同 |
| UNI-07 合理本地状态 | 核对loopContext pendingReceipts/failedProjections/unconfirmedCommits、CommitLedger pending/completed、mailbox claimed、HostSteerCommit durable/applied、client pending、plugin entries/state、provider lease的来源/失效/释放 | 本地副本不是另一durable权威；claimed清理、迟到create/旧hook、退役generation、writer/后台子运行有反例。PID退出/lease0不等于全树释放 |
| UNI-08 行为证明 | 原协议/production composition、同sink/真实事实同时核对X边及四场景，保存失败轮/正常控制/准确环境 | Qwen/macOS、deterministic tripwire、显式TCP/default stdio分开；Linux/nsjail依原组边界，不从旧FAIL或他组局部smoke推全通过；官方SDK/Responses、ACP adapter、部署无本轮验收 |

## 后续执行入口

可复用 [插件五态/drift](verify-gateway-plugin-startup.mjs)、[permission dispose](verify-permission-dispose.mjs)、[独立Gateway恢复](verify-permission-dispose-recovery.mjs)、[D恢复输入核对](verify-d-recovery-evidence.mjs)；真实TCP/summary/Steer切点保留在[process命令](reproduce-process-resume.md)、[host命令](reproduce-host-crash.md)、[Gateway命令](reproduce-local-gateway-compaction.md)。本次未再次启动已结束探针，脚本可运行不等于上述条件已通过。

当前只写B的范围可继续补证据/归因；生产修复、目标manifest/ACP实现、相邻状态改变不在写入范围。完整目标尚未达成，goal保持active，不因矩阵齐备complete，也没有据此改为blocked。
