# B 组问题台账

## 当前审查裁决与条款映射（2026-10-19）

本表沿用六个既有问题，不新增或关闭编号。四态符合性详见[42检查点及专项矩阵](coverage.md#b-内部-42-检查点符合性矩阵)；问题open表示实现尚待整改，不阻止依据[新标准](README.md#当前审查目标与完成标准2026-10-19-修订)完成审查。目标缺口与当前wire分别判断，不把本次文档整理当生产修复。

| 原问题/状态 | 对应原检查点 | 违反或未达到的权威要求 | 责任/修后复验 |
| --- | --- | --- | --- |
| B-M07-001 / P1 open | M07.a.2；M07.b.2缺证另列，不以create反例替代handler | 生命周期§4逆序有界清理；实体合同“模块内部边界”旧generation隔离、失败回滚及重入声明 | B/M07→M06；真实composition与公开runtime分开，重复initialize、失败重试、迟到create和原scope资源释放 |
| B-M16-001 / P1 open | M16.a.1 | Runtime§3工具配对与来源/事实保留；内部M16原始结果投影不能静默遗漏输入 | D/M14提供结果、B/M16显式拒绝/保留orphan及duplicate；原call单结果且零重复执行 |
| B-X08-001 / P1 open | M06.c.2、M16.a.2/b.2/c.1/c.2 | Runtime保存→投影及unknown；生命周期§4已发生工具副作用需结算；X08单call真实结果/补偿一次仲裁 | A保存、D执行、E/M17传输、B配对/apply；保存前后cancel、断连、迟到response、同receipt恢复与冷重开 |
| B-X03-001 / P1 open | M08.a.2；M08.a.1并发缺证另列 | Runtime owner/完成边界；生命周期取消后不应用迟到候选且完成已开始提交；X03原compaction bracket闭合 | A/M04及M03、C计算、B/M08与M07；正常signal/忽略取消对照、原compactionId/旧turn终态，不补第二summary |
| B-X09-001 / P1 open | M10.a.2/b.2/c.1 | 通信SOP§6先保存→Context→ack；生命周期commit-boundary；扩展输入IN-03及X09原item结算 | A domain、D pending、B mailbox/delivery；保存前后取消/replacement、同receipt投影/确认/关闭与原item唯一交付 |
| B-X04-001 / P2 open | M11.c.2 | Runtime Request交接、X04合法prepared绑定；实体合同调用边不得丢失原preparation/owner关联 | B/M11及M07→C/M12；默认Loop预算物化、复制边、取消/断连、实际provider bytes；保留canonical只读 |

相邻问题继续引用原owner：A-STEER-001（M10.c.2先ack后project）、A-COMPACT-001（manual unknown/恢复）、A-RECORDER-001（domain部分成功与错误投影）、A-PERSIST-001（多writer）；C来源/generation/usage、D unknown/排空、E查询scope/gap分别按[X01–X15矩阵](coverage.md#x01x15-双方与审查处置)交接，不复制编号、不代签关闭。manifest/状态迁移/ACP等目标缺口已经逐条判定，不将其伪装为这六个缺陷均已修复。

[真实同ID冲突首尾顺序](evidence.md#默认-scheduler-结果边的同-id-冲突三态2026-10-19)补A-RECORDER-001/B-M16-001装配差异：原生Bash后注入重复，durable先保存首项（duplicate-first为冲突内容）再拒第二项；原执行成功却向模型投影整批错误并completed。此路径尚未到M16静默丢弃或dispatcher数量门禁，不能关闭原P1；也未证明默认scheduler自然重复，不新增B编号。五P1/一P2 open、13模块partial、X03 partial及X08 blocked保持。

[投影确认未知原实例控制](evidence.md#投影确认未知终帧前的同实例控制查询2026-10-19)补X08查询条件：同sidecar对原request准确返回state resolving/outcome result_unknown，resume/ack按默认能力拒绝；原success投影/receipt保留、Host/Gateway仍unknown/interrupted。resolving为实现规定的状态标签，不据其推断自动仲裁任务或承诺恢复；不同于domain保存未知后completed的旧批。沿原共同门禁，不新增缺陷，五P1/一P2 open、X03 partial、X08 blocked保持。

[原writer拒绝缓存与持久查询](evidence.md#投影确认未知后的原-writer-缓存与持久查询2026-10-19)补X08/A-RECORDER-001共同条件：真实success投影保存后，原writer直接query可读原entry，但commitTranscript重复仍是原rejected Promise/unknown Error，未重新query/save；新writer可查同entries receipt。符合现行缓存unknown不重写的实现边界，不据此新建缺陷或把cold receipt回灌成已修复。B-X08-001/B-M16-001、五P1/一P2 open、X03 partial及X08 blocked保持。

[投影确认未知后原路径公开恢复](evidence.md#成功工具投影确认未知后的原路径公开恢复2026-10-19)补既有X08/A-RECORDER-001恢复共同条件：已保存success投影与receipt完整保留、冷配对通过，但旧turn未完成使公开恢复跳过两条durable消息，新HTTP仅两user。新turncompleted、旧operation unknown、旧Gateway interrupted/SDK unknown并存；没有重执行工具或结算旧事实。不新增B问题ID，父审计比较失败不归作生产缺陷；B-X08-001/B-M16-001、五P1/一P2 open、X03 partial及X08 blocked保持。

[投影自身保存后确认未知](evidence.md#成功工具投影保存后确认未知与原收据冷查2026-10-19)补X08/A-RECORDER-001共同条件的另一切点：原domain与tool投影均success，但persist_message确认未知阻止下一HTTP，旧operation unknown且无turn_result；独立恢复可配对/原receipt查回也不结算原执行。这与domain保存未知后生成error投影并completed的旧反例分别登记，本批未新增语义降级问题ID；B-X08-001/B-M16-001、五P1/一P2 open、X03现状及X08 blocked保持。

[工具投影receipt独立冷恢复](evidence.md#工具投影-receipt-原路径冷恢复与冲突控制2026-10-19)补A-RECORDER-001/B-X08共同条件：原投影operation/input可零save查回同receipt，冲突控制拒绝；正常receipt关联success投影，确认未知receipt关联tool_execution_failed投影，原domain仍success。准确查回已保存投影不纠正语义、不清除Loop unknown、不仲裁原执行事实，不关闭B-X08-001或B-M16-001；五P1/一P2 open、X03现状、X08 blocked保持。

[新stdio旧身份查询](evidence.md#新默认-stdio-进程查询原业务身份与宿主持久冷读2026-10-19)补跨重启查询归属：新server UNKNOWN_REQUEST而原ledger/Gateway completed及持久facts保持，属于所测进程内operation索引边界，不新增持久丢失或协议违约问题。确认未知态domain success与模型error差异仍在，新server拒绝resume/ack不解决原receipt语义；五P1/一P2 open、X03现状与X08 blocked保持。

[默认stdio终帧控制请求](evidence.md#默认-stdio-真实终帧前的-statusresumeack-控制请求2026-10-19)补A-RECORDER-001/B-X08共同查询边：保存后确认未知的原domain success经模型error projection仍完成，server status completed与Host/Gateway completed相符，却不表达这层事实差异；默认resume/ack明确unsupported且不改状态/历史。能力禁用与公告一致，不新增协议缺陷ID；status已完成不替代原事实/receipt仲裁，五P1/一P2 open、X03现状与X08 blocked保持。

[sidecar死亡后原路径恢复](evidence.md#x08-sidecar-死亡后的原路径恢复与旧-gateway-独立冷读2026-10-19)补原生恢复/旧run消费者边：旧success2、旧unknown保持，新turn补旧call普通错误后failed，再新turn真实成功仍仅向模型送占位；effects两行/Registry原文不变。独立冷读旧completed/model_error/9事件与SDK E-05未改变，不可用新Context配对或后续success关闭旧未知/事实语义门禁。沿既有ID，不新增B问题，五P1/一P2 open、X03现状/X08 blocked保持。

[sidecar死亡历史公开resume](evidence.md#x08-sidecar-死亡历史公开-resume-补偿与真实-http2026-10-19)补B-X08-001/B-M16-001及A/C/D共同条件：公开恢复先接受未配对历史，native新turn失败时对旧call持久补普通错误；再新turn真实成功、Context配对通过，但provider仅见两个旧ID的占位正文，原success及旧unknown仍保持。入口恢复、配对、原事实语义、模型消费与operation结算必须分别判定；沿既有ID，不新增B问题，五P1/一P2 open、X03原状态和X08 blocked保持。

[双success保存后sidecar SIGKILL](evidence.md#x08-双成功结果保存后-sidecar-sigkill-与未配对恢复2026-10-18)补B-X08-001/A-D恢复共同条件：宿主存活、两domain success已存，但无模型tool投影；host unknown与Gateway completed/model_error并存，正式Context因两unpaired call拒绝。reader诊断捕获错误后冷查询成功不算修复或恢复通过，不能以成功response的发送尝试推断交付；沿既有问题登记，不新增B ID，五P1/一P2 open与X08 blocked保持。

[恢复后SDK提交与冷查询](evidence.md#x08-原路径恢复后-sdk-提交新-run-与新旧-gateway-冷读2026-10-18)补新run登记缺口：SDK live completed、新Registry completed且18事件跨进程精确重放；新runs.result仍E-05 run_not_found，旧interrupted/SDK unknown/ledger incomplete保持。首批跨API重放漏SDK布尔字段被conflict拒绝属于探针请求不等值，修正后零重执行；不新增B问题或关闭既有问题，五P1/一P2 open/X08 blocked保持。

[新执行后独立旧run再查询](evidence.md#x08-新-turn-真实重交完成后的独立-gateway-再查询2026-10-18)实测仍interrupted/SDK result_unknown/原12事件不变，旧ledger incomplete；新run真实工具执行并completed不推动旧未知结算。精确旧请求重放无Session creation、无新增副作用或历史，不能归为同run去重失败，也不能关闭原owner仲裁/SDK completed分支E-05；全部既定问题和门禁状态保持。

[新turn重交原任务的副作用](evidence.md#x08-宿主崩溃恢复后以新-turn-重交原任务的真实副作用2026-10-18)补恢复/旧owner共同条件：旧run interrupted/SDK unknown、旧turn精确重试拒绝；显式新turn新run重交原请求后原命令再次真实执行，effects2→4行，旧ledger仍incomplete。不同operation不具备本探针要求的语义去重契约，不新增重复执行B问题；不能以“新turn成功”建议旧未知已安全解决。五P1/一P2 open、X03原状态及X08 blocked保持。

[第二真实HTTP完成后host crash](evidence.md#x08-第二真实模型请求完成后宿主-sigkill-与恢复排除2026-10-18)补恢复消费门禁：两个成功domain及projection receipt已存、真实provider已消费并完成响应，仍不形成旧turn终态；恢复排除旧工具历史且旧ledger incomplete保持。切点使用审计事件缓冲，不能称默认网络断连或无包装时序；沿既有恢复/owner共同条件，不新增B ID，X03/X08及五P1/一P2 open保持。

[成功投影后host SIGKILL](evidence.md#x08-成功结果投影已保存后宿主-sigkill-与恢复排除2026-10-18)补原恢复消费门禁：两条domain success及单双结果projection receipt已确认、下一prepare候选含成功结果，但无turn_result的恢复conversation仍跳过它们；Gateway可重放两工具success而新真实HTTP不含旧工具事实，旧ledger incomplete保持。原持久事实未删除，不能归因磁盘丢失或直接新增通用数据丢失问题；不新增B ID，不关闭A-RECORDER-001/X08共同条件，X03及五P1/一P2 open保持。

[部分保存后真实host SIGKILL](evidence.md#x08-第一结果保存后宿主-sigkill-与原路径恢复2026-10-18)补A-RECORDER-001：两副作用、第一domain success已存但无第二domain/projection/terminal，旧ledger incomplete；原路径新turn成功不结算旧operation，新HTTP不含任何旧工具事实。Gateway interrupted/SDK result_unknown是本切点已验证的消费者分类，不等于旧owner已仲裁，也不关闭completed分支的E-05。stdio/SSH在手工清理前存活，不能记产品释放；不新增B ID，X03/X08及五P1/一P2 open保持。

[原路径公开恢复](evidence.md#x08-部分保存后的原路径独立进程恢复与旧-registry-保留2026-10-18)补A-RECORDER-001：不复制历史、保留原effects/Registry后新turn真实成功，两个旧operation仍unknown、第二domain结果仍缺、错误投影继续消费。旧Gateway仍completed/model_error并重放原15事件；新成功和正常关闭恢复都不结算旧未知。不新增B ID或更改相邻状态，五P1/一P2 open、X08 blocked保持。

[部分保存历史公开resume](evidence.md#x08-部分保存历史的公开-resume-与旧-unknown-保留2026-10-18)补A-RECORDER-001的恢复后消费者边：两故障态旧success/domain1与错误projection2保持，两个错误正文经恢复Context进入新真实HTTP；新turn成功后旧operation仍result_unknown、第二domain result仍缺。旧turn重复拒绝和新请求可执行均不仲裁旧未知，不新增B ID或更改相邻状态，五P1/一P2 open、X08 blocked保持。

[保存前部分结果三态](evidence.md#x08-真实双结果第二条保存前拒绝与-step-屏障2026-10-18)补A-RECORDER-001：两工具实际成功、仅第一结果落盘，两个错误投影已提交，但第二模型请求因未结算domain call被step屏障拒绝，结算次生错误导致原ledger unknown/Gateway completed(model_error)。普通Error和typed unknown在本切点最终表现一致，不把TRANSPORT_INTERRUPTED诊断当真实断连或新增B编号。与上批两条均已落盘/HTTP2/completed分别登记；五P1/一P2 open、X08 blocked保持。

[真实同批双结果](evidence.md#x08-真实同批双结果的第二条保存后确认未知2026-10-18)补A-RECORDER-001的整批影响：第二条保存后确认未知时，连已确认的第一条success也变普通工具错误；两call批内同类错误触发默认repeatedFailure提示，未发生工具重试。两条domain success、两次副作用、错误receipt、第二真实HTTP及host/Registry completed同时成立。仅沿原跨组问题，不新增B ID、不改A/E台账；五P1/一P2 open、X08 blocked保持。

[原始历史native resume](evidence.md#x08-确认未知原始历史的-native-resume-与新请求消费2026-10-18)补A-RECORDER-001传播持续性：故障旧domain success与错误projection均不变，原生恢复采用错误投影并带入后续真实HTTP；旧turn拒绝/新turn成功均不重算旧completed。沿原ID、不新增B问题，X08 blocked、五P1/一P2 open保持。

[真实Gateway消费](evidence.md#x08-真实-qwenbash-确认未知的-gateway-消费与独立进程重放2026-10-18)补A-RECORDER-001：故障成功事实不变但live工具错误、host/Registry completed，原15事件持久重放保持该矛盾；零重执行不构成unknown仲裁。SDK result实际命中[E-05](../E/issues.md)项目scope缺失、get/observe正常；保留首失败批并单列完整补跑，不新增B问题或更改A/E台账，五P1/一P2 open、X08 blocked保持。

[真实Qwen/Bash确认未知](evidence.md#x08-真实-qwenbash-结果保存后确认未知的默认-stdio-传播2026-10-18)沿[A-RECORDER-001](../A/issues.md)补跨组反例：唯一domain success及副作用保持，AGENT_LOOP_RESULT_UNKNOWN响应缺outcome/final后成为同call的tool_execution_failed，第二真实HTTP消费该错误，旧operation仍completed。不是B-M16-001 orphan/duplicate或B-X08-001取消的修复，不新增B ID或修改A台账；五P1/一P2 open、X08 blocked保持。

[stdio unregister对照](evidence.md#x04-session-stdio-prepare-后撤销-provider-与重新注册2026-10-18)补C generation P2边：旧prepared在provider移除后明确failed/HTTP0，新代注册后仅新turn成功，旧14条failed历史保持。这个拒绝控制不关闭replace静默转新代；估算failed账/空assistant/trace缺口按原事实分列，不新增B项或改相邻状态，五P1/一P2 open保持。

[旧代清理故障传播](evidence.md#x04-session-stdio-旧代清理拒绝的关闭结果传播2026-10-18)补C既有retiring generation P1：old disposer注入拒绝由原retired可观察，原业务仍completed，但首次/再次registry.dispose fulfilled不聚合该拒绝。generation.disposed标记只记回调调用，不计成功释放；不新增B编号、不改C状态或把业务success当drain通过，五P1/一P2 open保持。

[原Session/stdio旧流退役](evidence.md#x04-session-stdio-旧流退役与-registry-dispose-返回屏障2026-10-18)补C既有registry.dispose漏等P1消费者边：dispose fulfilled时旧retired未完、持久operation incomplete，放行后原业务才completed。新acquire拒绝证明局部停止接纳，不证明旧流drain；同registry owner显式动作非Session借用资源泄漏，未改C状态/新增B ID，五P1/一P2 open保持。

[实际Session/stdio替换](evidence.md#x04-session-stdio-prepare-后替换-provider-generation2026-10-18)补C既有generation P2消费者边：旧代prepare后await retired，原prepared不变却由新代真实发送；完整success/receipt/trace不关闭代际绑定。新turn使用新代是控制，不代替旧调用绑定或明确拒绝；借用registry所有权不新增泄漏结论，不新增B ID或改相邻状态，五P1/一P2 open保持。

[原生内存writer对照](evidence.md#x04-原生内存-writer-下-dispose-后再次真实执行2026-10-18)把直接Session接纳边推进为真实执行反例：dispose后同实例新turn重新启动默认stdio/发送HTTP并success。与磁盘writer提前关闭造成旧ledger incomplete分别登记；内存审计副本不能修复磁盘历史，也不归并E-11或新增第七B编号。active unload停止接纳/资源释放联合门禁未通过，五P1/一P2 open保持。

[dispose后同实例提交](evidence.md#x04-dispose-后同-session-新-turn-的接纳与持久拒绝2026-10-18)补active unload停止接纳未通过：已发新turn started事件，再以agent_transcript_error/closed writer停止，零wire/HTTP不等于closed admission。暂不新增B ID或归并E-11根因，沿原释放/持久联合门禁登记；五P1/一P2 open保持。

[dispose历史冷恢复](evidence.md#x04-dispose-原始历史的公开-resume-与新-turn-对照2026-10-18)补旧incomplete的消费者边：公开resume旧turn被duplicate_turn_start拦截，新turn成功后旧operation仍未结算；metadata新增不称零写入。正常新请求不关闭原释放/持久屏障或六项B问题，两次探针错误保留不新增生产问题；五P1/一P2 open保持。

[Session.dispose在途模型](evidence.md#x04-真实模型在途-sessiondispose-与持久终态屏障2026-10-18)补主动卸载屏障缺口：dispose返回而submit/child仍活，writer关闭后terminal commit被拒，wire cancelled并未进入原ledger/turn_result。直接Session入口不同于E-11 handle绕过Session.dispose；不合并根因、不改E台账或新增第七B项。原六项open/全部门禁保持，本反例作为跨owner释放/持久联合验收未通过证据。

[能力协商三拒绝](evidence.md#x04-原-server-公告能力不兼容的真实-stdio-拒绝2026-10-18)中原client明确拒绝disabled/batch-only execute和plugins1，原错误以agent_invalid_state/model_error保存，不进入accepted operation或factory。该局部拒绝有效不关闭完整startup回滚/既有问题，不新增B ID；五P1/一P2 open保持。

[startup三态](evidence.md#x04-必需模型端口缺失与真实-stdio-身份拒绝2026-10-18)补执行前拒绝：缺失model/execution仅原TypeError，身份不符保留明确implementation错误，三组均known error而非已接受operation unknown。属于故障注入下的局部证据，不新增B问题或把零请求当完整激活诊断/回滚通过；五P1/一P2 open保持。

[同wrapper正常对照](evidence.md#x04-stdio-同观察包装的正常结算与正式恢复对照2026-10-18)证明未取消时原child可消费host账并提交完整文本，与取消组拒绝分列；未从正常成功推导所有竞态或关闭signal/settlement缺口。stdout截断与moduleId比较两次均属探针取证错误，原失败保留、离线复核通过，不增B问题；五P1/一P2 open保持。

[原callModule结算观察](evidence.md#x04-stdio-取消后的原-callmodule-拒绝与-loop-返回2026-10-18)明确本批host成功账未被child原settle返回：取消信号下SidecarAbortError，原Loop随后aborted/仅user。沿用C signal/settlement与D取消绑定共同责任，不新增第七项B问题，不从零assistant推导普遍正文丢失；五P1/一P2 open保持。

[默认stdio取消消费者](evidence.md#x04-默认-stdio-首-delta-取消的双-producer-与持久终态2026-10-18)补已知cancelled/原账单response/双producer与正式恢复，provider完成日志仍0/pending1。与直接Loop abort有文本receipt的组分开，不将本次零assistant直接立新缺陷或关闭B-X04-001/C审计账恢复；五P1/一P2 open保持。

[X04关闭后的trace消费](evidence.md#x04-关闭与取消后的正式-trace-消费和-context-收据2026-10-18)保留complete/reconstructable=false/provider_log_reference_missing，未把pending当成功日志；abort receipt/Context0→1成立不补provider终态或旧账恢复。单producer/显式tools变换不足关闭C来源或B-X04-001，不新增问题，五P1/一P2 open保持。

[Loop return/abort消费](evidence.md#x04-完整-loop-首-delta-后-return-与-abort-的账单和持久边2026-10-18)补C既有early-close审计终态边：同IDcancelled本地账均可查，但独立provider完成日志0/pending2。abort保存部分文本receipt，return无文本/终态，分别保留；探针错误三轮不是新生产问题，不增加或关闭六项B问题，五P1/一P2仍open。

[X04 prepared消费者三态](evidence.md#x04-复制-prepared-的-stream-与账单消费者边2026-10-18)解释B-X04-001的物化错误与模型成功可以并存：浅复制保留symbol供stream/settle，丢失WeakMap context使materialize提前失败。clone直接stream仅控制组，不作为默认Loop缺陷或新ID；账单/HTTP成功不关闭预算物化失败，原五P1/一P2 open保持。

[插件普通子进程残留](evidence.md#sidecar-退出后的插件普通子进程与人工清理边界2026-10-18)补既有全树drain缺口：直接stdio退出/project disposed/lease0后仍PPID1/端口可达，人工清理不算产品释放。该受控插件直接spawn未走资源Port，不新增内置工具/执行provider结论、不与B-M07-001跨signal根因合并或新增B ID；五P1/一P2保持open。

[忽略SIGTERM的关闭升级](evidence.md#忽略-sigterm-后默认-stdio-升级-sigkill2026-10-18)补生产SIGKILL fallback：cancelled已知终态保持，端口在child死亡后关闭，无instance dispose；不以强制终止关闭B-M07-001跨signal资源清理、E-04或全树drain。不新增B ID，五P1/一P2保持open。

[create不返回的stdio终止](evidence.md#create-持续不返回时的默认-stdio-终止边界2026-10-18)补正常迟到dispose的另一边：业务先cancelled，生产连接5000ms后SIGTERM终止进程，端口关闭但无instance dispose。该fallback不关闭B-M07-001跨signal清理、E-04或全资源drain，不新增B问题，五P1/一P2保持open。

[初始化中dispose控制](evidence.md#完整-gateway-初始化中-dispose-与迟到实例真实-listener-释放2026-10-18)将迟到create正常清理接到实际Gateway/default stdio与真实listener；单dispose/零hook/端口关闭不关闭B-M07-001同runtime跨signal反例。回调submit未完、E-04维护拒绝及监听器干预继续保留，不新增B问题或升级资源drain，五P1/一P2仍open。

[正式SDK start消费](evidence.md#正式-sdk-发起运行后的-unknown-消费与精确重试2026-10-18)补E-01/D X12：同operation持久unknown而SDK handle确定failed、get completed/model_error；runs.result继续E-05 scope报错。精确重试只复现原投影、不结算unknown；控制连接先提交导致的绑定拒绝另留失败轮，不新增B重复ID或一般绑定缺陷，五P1/一P2保持open。

[插件升级拒绝旧state](evidence.md#插件升级拒绝旧状态后的缓存替换2026-10-18)补目标兼容性缺口：v2显式拒绝v1后，合法failed final的空state替换宿主缓存，第三run空state成功；没有迁移或失败保留供下一run恢复。沿用M07/UNI-07未通过条件，不与B-M07-001同runtime重入根因合并、不新增ID；本批known failed及后续success不关闭旧unknown，五P1/一P2保持open。

[插件state-counter](artifacts/gateway-plugin-state-reopen.json)补M07状态边界：同Gatewaysnapshot回传并续传count1→2，独立冷Gatewaycreate(state)=null、count1。该行为沿用目标状态恢复/迁移尚未通过条件，不新增第七个B问题，也不与B-M07-001同runtime重入根因合并；五P1/一P2仍open。

[SDK三态冷查询](artifacts/gateway-plugin-sdk-reopen.json)在同一次旧unknown/新success输入中重现E-05：get/observe可读scoped记录，result旧/新均run_not_found；不新增B重复ID或修改E状态。旧get completed/model_error只是Gateway投影，SDK result报错不证明unknown交付或原operation已协调，六项B继续open。

[独立Gateway冷重开](artifacts/gateway-plugin-cold-reopen.json)在factory版本/entry失败与accepted SIGKILL三态均保持旧unknown，精确旧run重放不执行，新run成功不结算原操作；沿用D X12恢复/去重边，不新增B问题或关闭六项open。与permission坏历史新run仍失败的产物分别登记，不能从本批无tool历史恢复成功关闭X08。

[accepted后实际SIGKILL](artifacts/gateway-plugin-accepted-kill.json)补D X12共同边：无原final、exit signal SIGKILL且host error明确死亡；与有failed final/正常exit0的factory分支不同，但host仍unknown、Gateway model_error，恢复新binding后旧unknown不变。沿用D原问题与既有六项B责任，不新增/关闭ID，全部open保持。

[主动status批次](artifacts/gateway-plugin-drift-status.json)补齐原sidecar实时snapshot：两态state/outcome failed、cancelRequested=false、原requestIds关联成立，但host仍result_unknown/TRANSPORT_INTERRUPTED，Gateway model_error。查询不提供AgentLoop result/messages，也未成为默认host协调输入；沿用D X12，不关闭旧unknown或新增B问题，五P1/一P2 open。

插件漂移补[原wire](artifacts/gateway-plugin-drift-wire.json)确认server确实交付`failed`final但无result/messages，host拒绝后仍unknown；final后宿主主动关闭stdin、child正常exit0，不能归因为本轮真实EOF/崩溃。沿用D X12及既有六项责任边，不新增问题ID或关闭旧unknown；详见[evidence](evidence.md#插件漂移-failed-final-的实际-stdio-wire2026-10-18)。

六项既有问题的共同关闭条件已补到[双方符号矩阵](joint-verification.md)，分别关联A持久/compaction/Steer、C来源/generation/物化、D结果/unknown及E资源释放边。factory failed final与真实断连分别核对，新run成功不关闭旧unknown；没有新增/关闭问题，五P1/一P2均open。

B-X09-001真实TCP sidecar补证：`B_HOST_STEER=1` 在 `persist_steer` receipt 已写入、响应发送前 SIGKILL host；receipt `46a0965d-211f-42c3-a7ca-2133f28e065f`/entry `81b3ebf3-0c8c-45d1-902c-b5ff8aaa93be` 唯一保留，inbox 仅 insert/claim，旧 operation/turn_result 均未结算、ledger incomplete。原生 `resumeAgentSession` 旧 turn 在 execute/model/tool 前 `duplicate_turn_start`，raw 仅新增 metadata；两个后续新 operation 真实HTTP成功但 canonical/http/applied/unapplied 中原 Steer 均为0，旧 inbox/receipt保持。storage diagnostics[] 与高层 replay 两条 incomplete-turn warning 分开记录；新 turn 成功、receipt存在和真实 provider 不关闭旧交付或 admission 缺口。沿用既有 B-X09-001，不新建重复 ID，保持 P1/open，详见[evidence](evidence.md#x09-真实-tcp-sidecar-宿主崩溃后的-steer-保存与原生-session-admission2026-10-18)。

B-X09-001宿主崩溃恢复补78520：完整Gateway原Steer保存后、receipt返回前在途SIGKILL，独立storage仍查唯一receipt，但无旧turn_result时投影跳过原item，新turn实际HTTP正文0；旧ledger仍incomplete。Gateway旧run interrupted，仅重放12事件/模型日志0，服务端final result_unknown不进client事件迭代。与取消后宿主error已保存、恢复HTTP含Steer一次分别取证，未在本组运行close，不将缺失正文归因于未执行的非法discard。stdio孤儿5秒仍活由探针清理，不计自动drain。沿用既有问题/恢复缺口，不新增重复ID或关闭原两个P1，详见[evidence](evidence.md#x09-完整-gateway-steer-保存后宿主崩溃2026-10-18)。

B-X09-001完整Gateway主动卸载补23918/59240：原writer保存Steer后发起local.dispose且保持socket，原operation cancelled/aborted、宿主error两诊断、applied/unapplied0；client收到全部15事件。加强组resolve回调首次await前project disposed/lease0且stdio退出，独立Gateway精确重放旧失败/日志模型0，新turn实际HTTP带Steer一次并保持旧事实。资源释放、新turn成功均未收敛旧交付/非法discard，保持P1/open；首组仅延后资源采样，未追溯升级，详见[evidence](evidence.md#x09-完整-gateway-steer-保存后主动-dispose2026-10-18)。不新增重复问题，六项open及既定partial/blocked保持。

B-X09-001完整local Gateway公开入口补证：真实steerTurn在provider首delta accepted，原writer保存后关闭socket并延迟返回，默认stdio旧operation cancelled/aborted而宿主error、同文两诊断、applied/unapplied0；Gateway completed/finishReason model_error及15持久事件可重连/独立重启精确查询重放。原receipt可查、新turnHTTP含Steer一次且旧ledger/query/字节前缀保持，不恢复旧交付或修复非法discard。正常对照单applied/success/25事件；模型流terminated未触发Steer的失败另列，不计覆盖。详见[evidence](evidence.md#x09-完整-local-gateway-steer-保存后真实断连与重启2026-10-18)，六项B open和模块/UNI/X状态保持。

B-X09-001直接观测增量：49836保存后cancel/保留连接，原pending delete=true后SidecarAbortError、Loop aborted，迟到成功receipt同key get=false；Context最终rev1/messages2/steers0，唯一mutation是旧assistant。mailbox claim后ack0，单次close/discard被invalid_inbox_mutation拒绝；TurnRunner复用拒绝Promise产生同文两诊断，operation cancelled与宿主error分开。59247丢响应/重连同样未apply/ack，但没有cancel ack或迟到get记录；90214无取消对照原receipt关联单apply/rev1→2/ack=true。两取消组独立完整replay新turn实际HTTP带原Steer一次、原receipt/旧operation不变，不作旧交付恢复或关闭依据。三次探针失败及完整输出见[evidence](evidence.md#x09-保存后取消的-pendingcontext-与-mailbox-直接观测2026-10-18)，原五P1/一P2 open、13模块partial和X08 blocked保持。

旧 AR 原始记录未定位，以下为本轮新登记问题。既有 MC/TRACK/SEP/CG/CONTRACT 和其他组问题保持原 ID、原状态，不在此重复关闭或改状态。

2026-10-18增量：真实provider generation补证C既有“prepare与stream间替换热换”P2及“registry.dispose不等待已移出generation”P1，沿用C原问题，不增加B重复ID。manual维护followup/dispose四态通过不关闭B-X03-001；正常auto取消直接返回compacted/full但无result，completed记录不代表replacement boundary。详见evidence新增两节。

本次新增B-X04-001/P2 open：默认sidecar Loop复制prepared后丢失host port绑定，路由后预算物化未发出。现共六个B问题，五个P1及一个P2均open；C既有materialize signal缺口仍沿用C ID，二者分别发生在绑定检查前后。

| ID | 严重度/状态 | 责任边 | 证据与影响 | 关闭条件 |
| --- | --- | --- | --- | --- |
| B-X04-001 | P2 / open（默认sidecar Loop、真实provider） | M11 prepared复制 → M07 snapshot/policy → M12 host materializer；`AgentLoopRequestPreparation.ts:54-66`、`LoopPluginRuntime.ts:362-366`、`policyPlugin.ts:79-87`、`hostModelInvokerPort.ts:78-81,119-122`、`compactionPolicy.ts:84-103,146-150` | host port仅以原prepared对象WeakMap保存context；浅复制保留可枚举preparation symbol却失去context，structuredClone还丢symbol。公开端口原对象可物化，两种复制均在module call前报绑定错误。独立默认sidecar在routed窗口65536/原131072时命中同错，materializations=0；异常被post-routing catch后真实HTTP200、host success、trace complete/reconstructable。只证明预算物化被跳过，不证明实际token超限或Context变更。额外public-port四态可到达物化，不是默认路径修复。 | M11/M07与M12共同确定可跨只读快照保留的prepared绑定，在不传host-only对象或取消信号进wire snapshot的前提下，让默认Loop预算物化引用原合法preparation/context；分别复验原对象/复制边、routed窗口变化、预算物化成功及取消/断连，核对单execute、实际provider bytes与原operation终态。不得仅跳过预算、吞错或靠额外预调用使测试通过。 |
| B-X03-001 | P1 / open（真实summary；探针transport忽略取消） | M08 auto candidate → M07取消清理 → M04 deferred compaction → M03 turn terminal；`durableContextRuntime.ts:67-115`、`LoopPluginRuntime.ts:197-225`、`TurnRunner.ts:483-514`、`AgentSessionEventRecorder.ts:318-385`、`SessionDomainValidation.ts:326-335` | auto summary首delta后handle.abort；summary transport故意不传signal，真实normal/emergency summary继续完成。Loop丢弃迟到compact effect，没有replacement boundary，但durable owner已有compaction_started并defer completion；宿主终态触发turn_has_pending_compaction，worker非零退出。父62663严格失败、62849独立读盘29entries：operation cancelled，旧turn无turn_result/compaction终态。新进程可用原history继续，不代表旧turn收敛。正常signal取消对照63116返回aborted；不宣称默认provider必现。C既有late summary候选问题是上游，本项单列未保存候选后的durable bracket/host terminal后果。 | 丢弃取消后候选时，按原compaction operation关闭未持久化的pending bracket；不得把未保存候选标completed，不补写replacement或重复summary。共同复验signal正常/忽略取消、摘要前后cancel、late callback、原JSONL重开与旧/新turn终态；确认operation cancelled、compaction终态和宿主结果一致，无未处理拒绝。保存后unknown仍按原receipt核对，不用确定失败覆盖。 |
| B-X09-001 | P1 / open（真实provider、独立sidecar） | M10 mailbox/delivery → M04 durable inbox consumption → M05 apply/host terminal；`SessionDomainValidation.ts:98-109,468-501`、`SteerMailbox.ts:107-149`、`TurnSteerDelivery.ts:32-48,73-77`、`TurnRunner.ts:572-618` | persist_steer实际保存后、receipt响应前cancel，保留连接或丢响应重连均复现：durable save消费domain inbox，而内存mailbox仍claimed；close尝试discard被invalid_inbox_mutation拒绝。operation cancelled却host error，两次同文error、applied/unapplied均0。宿主保存error终态后独立新turn请求含原Steer一次；宿主SIGKILL无turn_result的另一路径则receipt可查、原Steer被replay跳过而未进入新turn，见后述对照，不归因于未执行的close。Steer replacement 81618/81626/81627 又在真实 TCP 上复现 durable `claim` 后无 Context apply/ack、mailbox discard 非法拒绝，旧 operation 为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`，新 operation HTTP 仅带原 Steer 一次；该新turn成功不结算旧 operation。与A-STEER-001的ack后project抛错不同，本例未注入project异常。 | 以原receipt核对已保存/已投影/未交付状态，取消或替换后收敛mailbox和domain inbox；清理不得非法discard已消费项，不得将取消/替换改写成普通error或重复消息。共同复验保存前/后cancel、响应丢失、reopen/进程恢复、单applied或明确未交付状态、Context与终态一致，禁止重存原item补事件。 |
| B-M16-001 | P1 / open | M16 `ensureToolResultPairing` ↔ M14 执行结果 ↔ M05 `validateToolProjection` | `src/agent/loop/tools/ensureToolResultPairing.ts:17-36` 只为 `calls` 逐一从 `resultsByCallId` 取一个结果；结果表中剩余的未知/重复 `toolCallId` 从未检查，也不返回给调用方。这样一个执行器/传输层误交 orphan result 时，M16 静默丢弃该事实，不能按 M05 配对契约显式失败或保留 `result_unknown` 证据；X08 的真实结果与补偿单次仲裁也无法覆盖这一输入。现有 123 个聚焦测试验证缺失结果补偿、重复调用保护和正常投影，但未覆盖额外 result。 | 对每个未消费 result 明确返回结构化错误/未知，保持原 `toolCallId`、operation/attempt 关联；补充 M14→M16→M05 双端测试，验证 orphan/duplicate 不被静默丢失、不会执行第二次工具，且真实结果与补偿只提交一次。 |
| B-M07-001 | P1 / open | M07 `LoopPluginRuntime.initialize/finish/dispose` ↔ M06 run lifecycle | `src/agent/loop/plugins/LoopPluginRuntime.ts:49-82,330-358` 初始化只 `units.clear()`，却没有清空 `entries`、重置 `finished`/`disposed`/`retries` 或 teardown deadline。带hook重入/失败重试在新create后报重复identity；无hook重入返回成功，新实例却先dispose、finish短路，observe访问旧/新实例。迟到create清理读取当前signal，原取消后重入新signal再返回的旧实例未被runtime释放。当前 AgentLoop 常规路径每 run 新建实例，但公开 runtime 的重入 admission/清理仍不满足 M07 生命周期重入/替换门禁。 | 明确 runtime 是否一次性；若允许重入，初始化前完整释放并重置 entries/状态、失败回滚半初始化绑定，且新 generation 不受旧回调影响；若禁止，增加显式 admission error 并证明 composition 不会重用。补充重复 initialize、失败后重试、dispose 后迟到 create 的测试。 |
| B-X08-001 | P1 / open（真实provider、默认scheduler/permission、内置write_file） | M14 capability取消 → M16补偿 → M04 receipt → M05恢复；`agentLoopSidecarServer.ts:486-512`、`hostToolPort.ts:194-210`、`toolBatchStages.ts:111-125`、`TurnFinalizer.ts:69-78`、`loopContext.ts:130-147` | 实际文件写完成后取消，独立sidecar仍在途。无断线保存两条同toolCallId错误补偿，各有独立receipt；第一次保存后Context apply因signal已取消的module call失败，run.state仍有pending call，finalizer再补一条，读盘后ContextStore拒绝`Unpaired tool result`。断线态cancelled/aborted却零结果，completed pairing拒绝pending call。父41197注入ToolPort、父55294默认scheduler自定义append、父58092内置write_file/default NodeFs均复现，实际执行/provider各1，trace complete。不是B-M16-001的剩余输入丢弃；内置写使用workspace acceptEdits规则allow，交互/撤销/nsjail未验收。 | 取消不得中断已执行工具的持久确认与投影结算；按原call/operation查询真实结果，保存后apply失败必须恢复原receipt而不生成第二补偿；未核定副作用保持unknown。共同复验cancel前/后追加、保存/投影间cancel、TCP断线、晚到host response、原JSONL重开和下一turn Context admission，保证单副作用、单结果及终态一致。与D的Gateway取消恢复失败并列核对，不直接认定同根因。 |

### 直接行为探针补充（2026-10-17）

- B-M16-001：直接函数探针输出2→1；后续[完整Loop四态](reproduce-extra-tool-results.md)经原ToolExecution、配对、JSONL receipt及Context投影，raw observer收到2条而beforeToolCommit只剩1条。orphan静默丢失；同ID冲突按数组首项取值，调换顺序改变落盘内容。实际追加一次、model fixture两次、turn success、独立replay仅选中项且无diagnostic/unknown。非默认scheduler/真实provider/TCP证据，P1继续open。
- B-M07-001：同一 runtime 首次初始化后再次初始化，稳定抛出 `Duplicate lifecycle unit identity in AgentLoop plugin ordering at beforeRequest`；带hook插件在`dispose()` 后再次初始化也抛出同一错误，且 `describeUnits()` 为空。后续[三态命令](reproduce-plugin-startup.md)补失败重试先create后重复身份、无hook重入成功却先dispose新实例/finish短路、旧create跨新signal返回漏清理。后者由探针手动dispose，不称runtime释放成功；新runtime对照正常，不能把带hook的重复identity错误概括为所有重入均显式拒绝。

上述探针是现象复现，不是修复或验收证据；两个问题继续 `P1 / open`。

### 真实 SIGKILL 后高层恢复的补偿与 provider 内容（2026-10-18）

[原生project storage/三个resume child](reproduce-process-resume.md)未注入cancel、orphan或completed核对结论。真实追加结果domain success已保存、capability响应交付前SIGKILL sidecar，旧operation unknown/host error。原turn submit先被duplicate_turn_start拒绝，尚未到ledger/reconciler；首个新turn因旧pending tool call在requestRouted失败，M16 finalizer给同call保存错误补偿，实际receipt可查。再次新turn真实HTTP200/success，但canonical错误结果与call之间夹有新user消息，OpenAI配对只接受紧邻tool，注入[result truncated]并丢弃后面的同call tool消息。原domain success、错误补偿receipt和旧unknown均保留。

默认ToolRuntime/PermissionRuntime/ConcurrentToolScheduler对照也复现同链，权限allow/实际追加各1、恢复工具0。自定义工具仅限临时路径；不是内置write_file/nsjail或完整generation/业务drain验收。

listener关闭后重开同instance查询仍running，并公开resume原pending capability；随后cancel令sidecar cancelled、deadline令resolving/result_unknown，Loop均可settled。但宿主已保存的unknown/host error、成功domain与零模型结果均不变。此为原卸载/UNI-07与X08跨owner门禁补证，不将sidecar status或producer end当M04业务核对，不新增B问题或关闭既有六项。

这是[D既有X12 full Session resume/admission与reconciliation authority](../D/issues.md)的真实provider/独立sidecar/原生storage补证，及B的M16/X08→M11/X04内容差异；不是旧operation结算成功，也不是B-X08-001取消两补偿或B-M16-001额外数组的相同触发。不新设重复ID，不据新turn成功关闭六项问题、manifest或生产持久恢复门禁，X08继续blocked。

完整Gateway auto summary首delta主动local.dispose补正常signal/仅省略底层signal两态：返回点单compaction_failed/session_shutdown、operation cancelled、唯一aborted/零boundary，stdio退出、project disposed/lease0，连接保留的client收到5事件。加强组跨进程完整query/disk及新turn后旧query/原字节前缀相等，同请求重放日志/模型0；新turn真实HTTP精确原history/input。初版22875误用断连6事件预期导致探针失败，修正及两态加强分别记录于[evidence](evidence.md#x03-完整-gateway-auto-summary-主动-dispose2026-10-18)。Router取消检查仍在，无完整迟到summary证据，不关闭B-X03-001或原B-M16-001/B-M07-001；只补主动卸载、X03及UNI局部事实，所有既定状态保持。

完整Gateway auto snapshot保存后/原writer返回前挂起再SIGKILL另补X03：独立restore后原boundary/receipt可查询，恢复真实HTTP精确采用三条snapshot加input；原请求只回放5展示事件、日志/模型0，新turn后原字节前缀和旧query保持。旧run interrupted、compaction仍无终态/ledger incomplete；两次未restore的探针失败单列。只补[D既有X12恢复边](../D/issues.md)及四场景/UNI局部证据，不以展示compact_completed/status success或新turn成功关闭旧操作、B-X03-001或原两个P1，六项open与既定状态保持，详见[evidence](evidence.md#x03-完整-gateway-auto-snapshot-保存后宿主崩溃2026-10-18)。

完整Gateway auto snapshot保存后真实断连再补X03：原writer正常返回后compaction_completed与原operation匹配、单boundary/receipt保留，turn唯一aborted；原client5事件、重连/独立Gateway完整重放7持久事件且日志模型0。恢复实际HTTP精确snapshot加input、新turn后旧query/字节前缀及原receipt不变；首轮已断开RemoteGateway查询错误单独保留，详见[evidence](evidence.md#x03-完整-gateway-auto-snapshot-保存后真实断连2026-10-18)。不把aborted当压缩未保存，也不把正常返回对照用于关闭B-X03-001迟到候选、typed unknown、原两个P1或其他open项；四场景/UNI/X状态保持。

## 跨组共同复验

| 边 | 两端事实 | 确认/失败/取消/重试责任 | 当前状态 |
| --- | --- | --- | --- |
| X02 | M07 effects → M05 mutation → M06 control | M07只提出；M05应用并返回mutation receipt；M06只裁决继续/停止 | JSONL六态、完整Loop/宿主五态及旧hook迟到effect隔离已有证据；同runtime重试/无hook重入/迟到create失败已复现，旧资源drain与共同验收未通过 |
| X03 | M08 candidate/reservation → M04 compaction receipt → M05 apply | M04保存确认；M05应用；unknown不重发；取消丢弃候选须关闭原bracket | 真实summary SIGKILL/admission/manual及auto取消有证据；首delta主动dispose两态单failed/aborted，5事件跨重启重放/日志模型0。保存后dispose81632直接观测同一commit pending取消删除、迟到成功响应查询无pending，Context未apply而宿主receipt/snapshot保留、恢复HTTP采用snapshot；与未保存候选区分。迟到auto导致pending bracket/宿主崩溃B-X03-001仍open；unknown、跨owner并发/重启投影及共同验收未通过 |
| X04 | M05 context revision → M11 canonical → M12 prepared/provider attempt | M11 固定来源；M12 固定 provider bytes/attempt；请求不得回写 Context | 默认Loop预算物化绑定失败B-X04-001；额外原对象public-port TCP四态仅补传输边，generation/source/materialize取消仍需共同复验 |
| X08 | M14 result → M16 pending/compensation → M04/M05 | M14 拥有执行事实；M16 仅投影/补偿；M04 收据；M05 配对 | 实际追加断线单执行；真实sidecar额外orphan被durable owner拒绝，合法domain success却有模型error且跨sidecar重启保留，补A-RECORDER-001；取消B-X08-001及直接Loop B-M16-001仍open，X08 blocked |
| X08 增量 | 默认 scheduler/permission → M14 effect → M16 cancel projection → M05 pairing/trace | permission 与真实 effect 各一次；取消终态单一；M16/M05 分别核对补偿、Context 配对和 trace | `abort_cancel_baseline` 保存两条同call错误补偿且 Context/pairing 拒绝；`abort_cancel_disconnect` 重连后无结果且 Context 保留 unpaired call；两态 trace 都 complete/reconstructable。补强共同边，不关闭 B-X08-001、B-M16-001 或 X08 blocked |
| X08 continuation 增量 | 取消后持久 JSONL/operation → 独立 child admission → M16/M05 重放边 | 新 child 不得重执工具；旧 operation 仍须独立结算或明确 unknown | default scheduler 无断线 retry 在 terminal payload 拒绝 unpaired result；断线 retry 在 requestRouted 拒绝 Context unpaired call；execute 各一次、tools/HTTP 0，未结算旧 cancelled operation。共同边仍 open |
| X09 | M10 mailbox item → M04 save receipt → M05 apply → M10 ack | M10保存/确认顺序；M05 revision；unknown不ack/不授权为目标合同，ack后project异常见A-STEER-001 | 真实Steer响应丢失单receipt/applied；保存后cancel或SIGKILL替换均触发B-X09-001，新进程真实续跑成功但旧turn未收敛；共同验收仍缺 |

### 验收状态

本组不能给出PASS。非幂等追加/Steer真实断线、真实summary SIGKILL/取消、同sink查询及局部JSONL恢复已补证；内置写取消B-X08-001、Steer保存后取消/替换B-X09-001、auto迟到summary未结算B-X03-001及原两个问题均P1/open，默认Loop物化绑定B-X04-001为P2/open。X04真实opaque反例引用C既有P1。D原Linux产物overallFAIL；旧operation完整结算、并发/generation、跨owner共同验收与部署仍未通过，goal active。

## X 边双端复验矩阵

| 边 | 左端事实与右端事实 | 确认/失败/取消/重试责任 | 当前可复验条件与缺口 |
| --- | --- | --- | --- |
| X02 | M07 `dispatch/applyEffect`产生并校验effect；M05写revision/receipt；M06接受retry/stop | M07只提出/校验；M05确认mutation；M06继续/停止，取消跳过未执行unit | JSONL六态、完整Loop/宿主五态和超时旧hook迟到effect隔离有证据；同runtime失败重试、无hook重入和旧create跨signal漏清理已有反例，旧资源drain和跨owner共同复验仍未通过。 |
| X03 | M08生成candidate/reservation；M04 commitCompaction返回receipt；M05 apply | M08不保存/替换；M04确认durable/unknown；M05确认后apply；M06处理fatal stop | 真实summary SIGKILL/admission/manual取消及维护slot复用有证据；auto迟到丢弃后pending bracket/宿主退出B-X03-001，正常signal取消另有终态。unknown、跨owner并发及failed projection未共同验收。 |
| X04 | M05 snapshot/source；M11 builder/preparation冻结；M12 prepare/stream拥有attempt | M11构建失败返回recovery/stop；M12固定bytes/attempt；M06裁决retry；请求不回写Context | 真实provider opaque反例引用C既有P1；默认Loop复制prepared致预算物化失败B-X04-001。额外原对象public-port TCP四态与同进程dispatcher取消已有局部证据，默认Loop物化、generation及共同验收未通过。 |
| X08 | M14 ToolPort/scheduler原始result；M16模型消息；M04保存；M05 apply/close-pairs | M14执行/排空；M16缺失才补偿一次；M04 receipt/unknown；M05配对；M06不得重执行 | 真实非幂等追加与内置write_file断线单执行/结果、deny执行0有证据；内置取消仍B-X08-001，完整JSONL新turn配对拒绝；B-M16-001/unknown及共同验收仍blocked。 |
| X09 | M10 mailbox/HostSteerCommit；M04 receipt；M05 apply；M10 ack | 目标为保存/投影/确认一致；ack后project异常见A-STEER-001，保存未ack清理见B-X09-001 | 真实断线单保存/applied，保存后cancel/替换反例与完整JSONL新进程真实新turn有证据；旧operation、revision/交付及共同验收未关闭。 |

## 续审状态更新

以下按追加顺序保留历史命令结果，后续 loader/handshake/resume/JSONL 补证用于细化归因，不重写原测试总数；当前状态以上方矩阵及末尾补证为准。

- `tcp-sidecar-transport.spec.ts` 的 13/13 通过只证明源码 fixture 下的 reconnect/restart 和 Steer transport 路径，不能关闭 X08 的真实 writer、迟到结果、重启竞争或跨组共同复验。
- compaction/transcript 批次为 22/23；native child-process recovery 在 `before.before-commit.ready.json` 等待阶段超时。该失败保留为重启证据缺口，不改写为 B 生产缺陷或验收通过。
- `agent-publication-rollback.spec.ts` 为 5/7；settled sidecar resume 与 result_unknown reconciliation 断言失败，unresolved/incomplete 两项原断言通过，但 helper 缺 `agentLoopPlugins: 2`，不能据此证明命中 ledger 分支。后续兼容握手四态探针另记，不关闭 B-M16-001/B-M07-001。
- 真实 provider 已有单 turn、native `read_file` 和 Gateway 重建 transcript 局部证据，尚无完整副作用/断连重放、Linux/nsjail 或生产部署证据；跨组 X02/X03/X04/X08/X09 仍需双方 owner 共同复验。

本轮单项复跑确认两个 sidecar resume 失败和 native compaction ready-file 超时均可稳定复现；它们是当前 checkout 的相邻 session/环境证据，不改变 B-M16-001、B-M07-001 的责任归属或 X08 blocked 状态。

追加的跨组探针：C 组合同侧 16 个测试和 D dispatcher drain 2 个测试通过，但 D-sidecar-unknown-failures 的 8 个 `result_unknown`/fail-closed 场景均以 `Missing expected rejection` 失败。该结果只证明部分相邻边界可执行，并保留 D unknown 语义的共同验收缺口；不关闭 X08，也不把失败归因或转移为 B-M16-001/B-M07-001 的修复证据。

2026-10-18 当前 checkout 复跑同一联合命令仍为 `18 passed / 8 failed`、exit 1：C-port/C-review 16 项和 D dispatcher drain 2 项通过，D-sidecar-unknown-failures 8 项均在 `assert.rejects` 处报 `Missing expected rejection`（期望 `AGENT_LOOP_RESULT_UNKNOWN`）。这是 D unknown/fail-closed 共同门禁的当前复核结果，不改变 B 问题归属；X08 继续 `blocked`，所有 B P1/P2 继续 `open`。

早期真实 provider 探针补充：当前 worktree 经 SSH 转发连接 `jinan40` 的真实 vLLM `Qwen3.5-27B`，13 个 Gateway 事件中 7 个流式 delta 拼接为 `REAL_PROVIDER_PILOTDECK_OK`，终态为 `turn_completed(completed)`；随后销毁并重建 Gateway 后，同一临时项目的两轮真实 turn 分别返回 `FIRST_REAL_RESTART_OK` 和 `SECOND_REAL_RESTART_OK`，JSONL transcript 读取 44 条记录且无 diagnostics。另一次真实 provider native `read_file` 产生了 `tool_call_started`、成功 `tool_call_finished` 和 `tool_result_detail_available`，第二次 model request 返回 `REAL_PROVIDER_TOOL_OK`。真实 provider + TCP sidecar 断连探针在首个 stream event 后主动关闭连接，第二次复跑均未进入 reconnect（`reconnects=0`），并以 `agent_invalid_state: Sidecar connection closed before execute reached a terminal event.` 结束。当时尚未取得成功重放/compaction SIGKILL 证据，远端 PATH 也未找到 nsjail；后续成功与绝对路径/rootfs/cgroup 复核另见下文，不沿用当时的缺失概括为当前结论。

### 断连反例归因限制与下一步

生产 CLI 实测默认禁用 resume/ack；显式启用 streaming/resume/ack 的 fixture 单项可重连。此前真实探针没有保留协商 payload，故 `reconnects=0` 只证明该次没有进入重连，不能证明已启用 resume 的实现失效。X08 继续 blocked，X09 继续 partial；需在真实 provider 探针记录 capabilities、stream/binding、execute 次数、原 operation ledger 和单终态，再区分未协商、重连失败、响应重放失败和 unknown reconciliation。

主动卸载方面，`AgentLoopSidecarTcpServer.close` 仅销毁 sockets/关闭 listener；`AgentLoopSidecarServer.detachConnection` 仅移除连接映射。不得把这些动作当作 provider、pending module call 和 active execution 已 drain 的证据。此处是联合复验缺口，未新增已确认缺陷或改变两个 B P1 状态。

### 显式 resume 真实模型响应探针

在明确启用 streaming/resume/ack 后，真实 vLLM 的首个含 text delta 的 `stream_next` host response 被主动丢弃；client 重连一次并复用缓存响应，provider 请求、model stream、sidecar execute/factory 各一次，唯一成功终态返回 `REAL_PROVIDER_EXPLICIT_RESUME_OK`。这是同进程 TCP、内存 transcript 的局部成功，不能覆盖 X08 工具结果/补偿、X09 Steer、进程重启或持久 writer，也不推翻此前未记录协商的断连失败。

首轮探针虽已协商 resume，却因真实请求包含空 `tools: []` 而被 vLLM 400 拒绝，`dropped=false`，因此不计为断连验证。后续探针声明一个只读工具、要求不调用，实际 tool execution=0 后才到达预定注入点。两个 B P1 仍 open，X08 blocked，其他既定状态不变；请求兼容性现象暂不归因为这两个 B 缺陷。

### X08 真实读取结果重放补证

后续注入只读文件 ToolPort 的探针在实际读取完成、capability 响应发出前断连：tool execution=1、reconnect=1、execute=1，缓存响应重放后两次真实 provider 请求完成工具前后两轮模型调用；唯一成功终态为 `REAL_TOOL_RESPONSE_RESUME_OK`。正常关闭后读回 86 条 JSONL、diagnostics=[]、仅一个 tool_result_message，工具 call/result ID 一致。首轮强制空参数工具调用被解析器判为截断、tool execution=0，失败完整保留于 evidence。

这是 X08 的局部读取结果链路，非内置工具/生产 scheduler/nsjail，也非非幂等写入或崩溃恢复。B-M16-001 的额外 orphan/duplicate 丢失与真实结果/补偿竞争仍未关闭；B-M07-001 不受此探针覆盖。X08 blocked、两个 P1 open 和其他 partial/blocked 状态保持。

### X03 迟到取消恢复后的原 ID 重试补证（2026-10-18）

完整Gateway真实auto summary首delta宿主SIGKILL另补两轮：旧compaction started/operation accepted、无terminal及boundary；独立Gateway原run interrupted/3事件，同请求去重不执行模型或写JSONL。新turn真实HTTP精确保留旧history/input并success，旧bracket仍无终态/ledger incomplete。服务端final/result_unknown由原client只作close，未作为error事件交付；stdio5秒存活后人工清理与业务恢复分开记录。该崩溃条件不同于B-X03-001迟到取消，沿用D既有X12边，不新增B ID或关闭原问题；详见[evidence](evidence.md#x03-完整-gateway-auto-summary-首-delta-宿主崩溃2026-10-18)。

完整createLocalGateway preset补证：默认minimal同小窗口普通模型首delta断连，无压缩事实；显式legacy真实summary首delta断连，正常signal及仅省略底层model signal（原Router仍检查取消）均保存匹配compaction_failed/唯一aborted/零replacement。同请求重连及独立恢复完整持久重放，日志/模型0，后续HTTP精确恢复原history和旧input。该取消闭合对照没有迟到summary完成，不关闭B-X03-001的native worker反例；原客户端仍未收到终帧，不能把持久终态与交付ack等同。各模型控制和结果见[evidence](evidence.md#gateway-minimallegacy-压缩配置与真实-websocket-断连2026-10-18)；五P1/一P2 open、13模块partial、X03 partial及X08 blocked保持。

沿用B-X03-001：真实summary transport显式忽略取消，原宿主仍因pending compaction退出1。独立resume公开handle.submit重试原auto-pressure/原输入，先发session_started，再抛duplicate_turn_start；prepare/HTTP0，但原raw29→30新增一条session_metadata，旧日志字节前缀不变。随后新turn真实HTTP非system18条精确匹配旧history/input及新input并成功，旧compaction仍started1/终态0、旧turn_result0/boundary0。首轮“事件0/日志完全不变”断言失败、一次生成脚本转义错误及最后加强通过分别保留于[evidence](evidence.md#x03-迟到-auto-summary-失败后的原-id-重试与旧-bracket2026-10-18)。metadata来自异常收尾reappendTail，不据此新增缺陷；模型前拒绝和新turn成功均不结算旧bracket。五P1/一P2 open、X03 partial及X08 blocked不变。

### X03 Worker 启动阻塞细化

原 native compaction ready-file 超时的直接原因已补获：父命令直接启动 `.js` worker，child 在本源码 checkout 以 MODULE_NOT_FOUND/exit=1 退出，未进入 SIGKILL 场景。通过 `NODE_OPTIONS='--import tsx'` 继承 loader 后，未修改的原测试 1/1 通过，完成 fixture 的提交前/后 SIGKILL、summary failure/cancel 与新进程恢复断言。此结果仅解除该 deterministic 子进程场景的启动阻塞；真实 provider compaction、并发 manual/auto、保存后 apply 失败和共同 owner 条件仍缺，X03 partial 与两个 B P1 open 不变。

### Session 恢复反例的门禁归因

原 settled/unknown 两项加 loader 仍 0/2；直接探针确认 helper 漏声明 `agentLoopPlugins: 2`，在 ledger recovery 之前即因能力不兼容失败。仅补该字段的对照中，settled 唯一 success、execute=0、operation 记录=3；unknown reconciler=1、execute=0、记录=4，完成事实保留旧 request/stream。原 unresolved/incomplete 两项仅断言 error/execute=0，绿色结果也可能来自同一握手拒绝；兼容握手探针已分别验证具体 unknown/incomplete 错误与记录数 3/2。

这些是同进程合成 seed 的 storage 重建证据；没有修改原测试或生产协议，也不把原两项失败归因为 B-M16-001/B-M07-001。原 5/7 不变，真实 provider/跨进程恢复和跨组共同复验仍缺，两个 P1 open、X08 blocked 不变。

### 已完成 turn 的跨进程历史恢复边界

后续真实 provider 探针使用两个独立 Node 进程，首进程正常退出后才启动第二进程。第二轮实际 HTTP 请求包含原 user/assistant，且新输入不含随机标记；两个进程均完成一次 turn，JSONL 54 条、diagnostics=[]。这补足正常退出后历史恢复的局部证据，不再笼统称全部真实 provider 跨进程恢复未执行；上节合成 ledger 探针所缺的真实在途 sidecar operation、崩溃恢复、副作用竞争、同 sink 与跨组共同复验仍缺。捕获 3 次 provider HTTP 请求，首轮非流式/流式各一次，未将非流式用途或总量解释为重执行。B-M16-001/B-M07-001 仍 P1 / open，X08 blocked，其他 M/UNI/X 不变。

### Gateway 崩溃后的重放与旧 operation 缺口

真实 provider 首 delta 后 SIGKILL 的新证据表明：旧 run 经新进程查询为 interrupted，相同 runId 重放五个已有事件，没有 completed/error、新 provider 请求或 transcript 写入；新 run 可保留原 user 历史继续，未完成 assistant 不进入请求。旧 operation 的 started/accepted 仍保留，未追加 terminal/unknown；仅新 operation 完成。应分别查询 Gateway run 与 operation ledger，不能将新 turn 成功或 replay 迭代结束认作旧操作恢复完成。此结果不新增 B P1 归因，不关闭 B-M16-001/B-M07-001 或 X08；旧流续接、工具写入、迟到结果/补偿、真实 compaction、provider 资源释放与跨组共同条件仍缺。

### 跨组阻塞引用与合同分歧

- X03 引用 A 组 `A-COMPACT-001`、`A-PERSIST-001`；X09 引用 `A-STEER-001`。这是相邻文档中的复现记录，本轮没有重跑其脚本，不新增编号或代替 A 关闭问题。
- X04 引用 C 组“host materialize prepared request 未传递 turn 取消信号”及其来源/generation 联合缺口；真实请求历史存在不证明候选取消或 prepared generation 一致。
- C 组将 unknown 八场景失败解释为 TurnRunner 降级未知；D 组认为 fixture 混用了不同错误边界，需先拆分合同。B 保留“8 个预期拒绝未发生”的运行事实，未以该事实裁定八项均为同一生产缺陷，也未接受为 fail-closed 通过。需以同一 operation 的 accepted 状态、可知/未知副作用、异常类型、durable terminal 与 host 输出逐项共同核对。
- X08 引用 D 组 X07 correlation 缺口：执行事实、M16 投影和 M04 receipt 尚无共同查询链。现有只读工具响应重放不能关闭 B-M16-001、迟到/补偿竞争或写副作用验收。
- Linux/nsjail 环境描述修正为“部分二进制/rootfs 存在，当前会话无可写 delegated cgroup、本基线 fresh acceptance 缺失”。版本探针失败仅是诊断，不单独裁定 overall。两个 B P1、X08 与所有 M/UNI 状态不变。

### C/D unknown 裁决补证

原八项本轮仍 0/8。逐态观测确认全部归为普通 `agent_invalid_state`、发布 error terminal 并写内存 turn_result，但 recover 三态 execute=0，发送/acceptance 丢失两态没有远端接收事实，后三态才有 accepted，不能据统一断言推出八个相同副作用缺陷。accepted EOF 核对无结果的对照仍被原 EOF error 覆盖；显式 unknown final 且写账成功/核对无结果则正确抛专用 unknown、无宿主 terminal/result。B 因此裁定：D 的阶段拆分成立，C 的 accepted/unknown 降级担忧也成立；任何一方的概括都不足以关闭共同验收。需保留当前 admission 与原 operation 不确定性的区别，逐项核对 typed error/持久事实/宿主投影；详见 evidence 的八态表及两项对照。没有变更双方台账或既有问题状态。

追加 JSONL/真实 session operation ledger 对照：accepted EOF 核对抛错后，独立读盘进程看到 operation outcome=result_unknown 与宿主 turn_result:error 同时存在（9 entries）；显式 unknown final、正常写账/无 resolution 时只有 unknown 而无宿主结果（7 entries）。两者 recover 均仍 result_unknown，原 request 保留。故当前证据支持“宿主终态与 operation 事实分歧”，不支持“原 unknown 被覆盖”；该表述适用于本次 synthetic connection 的两态探针，未证明真实远端副作用。首轮探针误按 type 排除所有 terminal 导致 0/2，修正为按 outcome 分类后 2/2；原 D 八项 0/8 不变，全部问题保持。

### X09 引用 A-STEER-001 的组合补证

真实 JSONL receipt 对照确认：delivery 在 ack 移除 item 后 project 抛错，HostSteerCommit 未记 applied；第二次 confirm 再 authorize，但 ack=false 跳过 project，随后却记 applied 并返回消息。保存仍一次、project 尝试一次但完成零次、close 无 unapplied；独立 child 查询仍找到唯一原收据。此为公开组合的故障注入，生产默认 project=messages.push 未被证明必现；authorization 计数也不代表真实授权副作用次数。不新增编号、不关闭 A-STEER-001 或 X09；关闭条件应包含投影异常后同 item 重试、原 receipt 恢复、ack/applied/unapplied 一致性及真实 sidecar authorize 的共同验证，禁止用重复保存补投影。

## 恢复续审增量（2026-10-18）

独立sidecar+真实Qwen+临时非幂等append：丢失完成响应后同进程resume保持追加一次/单结果；SIGKILL替换及listener关闭仍使原operation unknown与宿主普通error共存。独立恢复child拒绝旧execute，新scope可用；这推进C/D裁决到真实副作用，未证明unknown被覆盖或工具重复。listener关闭返回时active1/settled0，不足以验收主动卸载。失败接线与能力override的对照完整保留于evidence，不新增重复问题编号。

X09真实persist_steer响应丢失已有独立进程局部成功：单durable message/receipt、单applied、后续真实请求含原item；A-STEER-001投影异常/取消/重启未关闭。X03真实summary前后SIGKILL与独立恢复已实跑，原history/已存snapshot请求匹配；摘要质量、unknown、auto/manual并发及保存后apply异常不在成功断言内。M/UNI/X既定状态不变，B-M16-001与B-M07-001仍P1/open，原目标active。

### B-X08-001 恢复影响补证

独立retry child以完整原JSONL重放initialState、恢复writer序号并向同文件续写，新turn/operation。重复补偿态在sidecar中被ContextStore拒绝（execute1/model0/tools0）；零结果态能到model prepare（execute1/model1/tools0，探针主动抛错，不发provider）。两者不重追加，原文件各续写9条、diagnostics=[]。不能由operation cancelled或查询无diagnostics认定conversation可用。D本基线Linux Gateway cancel原产物也有Unpaired tool result恢复失败；本组已读原JSON，但尚未证明同根因，保持并列证据和原D问题状态。

### B-X09-001 恢复影响与归因边界

父44228首次保存后cancel/断线观察；父45799保留连接也复现，cancel ack明确cancelled=true，故断线不是必要条件。父46361/46480分别保留/丢失响应，两态均insert8、claim19、durable20、step failed23，25entries、diagnostics=[]，close的discard被校验拒绝而不落盘；单operation cancelled、单host error，applied/unapplied各0，trace82 complete。独立retry46391/46547完整恢复原JSONL并续写原文件至47条，真实HTTP各1、原Steer出现1、原receipt/旧operation不变，新turn成功B_STEER_RECOVERY_OK。

这些结果证明durable消息仍可恢复，不能认定旧turn交付已完成；当前未直接量测旧sidecar保存后Context revision或每条内部exception，未覆盖高层resumeAgentSession、host/sidecar SIGKILL和真实权限授权。正常断线无cancel已有单applied对照；本例不合并为A-STEER-001，也不改变其状态。

随后父47051在同一保存点SIGKILL sidecar47082，新instance47119；不发cancel也触发非法discard。原operation result_unknown与host普通error并存，reader47121仍recover unknown；retry47123完整JSONL新operation真实续跑成功、原Steer一次/receipt不变。trace因旧producer缺end为incomplete，不能沿用取消态complete。本次扩展B-X09-001触发条件至保存后未ack的进程替换；原unknown未结算，高层resume/host崩溃条件仍缺。

### M07 装配与替换的证据边界（2026-10-18）

磁盘插件默认factory探针已证明缺失/descriptor版本不匹配在import前拒绝、非法export在create前拒绝；同路径代码替换后新descriptor可与旧ESM缓存同时存在，重启child才加载新实现，符合当前文档要求的代码替换重启边界，不据此另列热替换缺陷。已装配后删除文件不取消当前实例，下一次装配报缺失。兼容state经探针磁盘快照显式传入fresh child可恢复，旧state由插件自行拒绝且磁盘原快照保留；这不证明生产session持久迁移或失败恢复已通过。未复用同一LoopPluginRuntime.initialize，不能关闭B-M07-001；六项问题、M/UNI/X及goal状态保持。

### X08 部分写入与 sidecar 结果映射（2026-10-18）

真实Qwen/独立TCP使用注入ToolPort返回合法success+orphan，durableToolPort逐条保存时合法结果先落盘、orphan被tool_result_without_call拒绝；dispatcher尚未返回或检查数组长度。client封装error，hostToolPort把整个batch错误映射给原call，模型error与已保存domain success共存。完整错误response断线重放不重复执行，真实后续HTTP确实含error。旧turncompleted后重启sidecar，独立恢复进程新turn仍含同error，原domain/receipt/operation未变。

此项沿用[A-RECORDER-001](../A/issues.md)部分写入责任边，不修改A的条件性状态或新增B ID；触发为恶构结果数组，不是两合法结果的磁盘故障或已证明默认scheduler行为。直接Loop绕过durable owner时仍有B-M16-001静默丢失；不同装配结果不能相互抵消。当前关闭条件仍须按原call查询真实成功、只补缺失未确认结果而不把整批错误覆盖已成功投影，复验partial-write/unknown/断线与恢复；没有生产修复或共同验收，X08 blocked及原六项open保持。

### 宿主 SIGKILL 的 incomplete 对照（2026-10-18）

[宿主独立进程命令](reproduce-host-crash.md)在真实追加domain成功已保存、响应未send时SIGKILL宿主，原文件没有旧turn_result或operation terminal。独立ledger为incomplete，原sidecar公开status仍running；随后替换sidecar，高层resume原turn因duplicate_turn_start拒绝，新turnHTTP200/success但replay warning明确跳过原未完成turn的assistant/tool历史，原domain成功和incomplete均保持。与宿主存活、保存error后恢复pending并补偿的路径不同；raw parse diagnostics=[]不等于高层无diagnostic。沿用D既有X12恢复/admission权威边界，不新增B ID或把新turn成功作为原业务结算，原六项open及X08 blocked保持。

### X09 宿主崩溃后的保存与交付差异（2026-10-18）

同命令B_HOST_STEER=1在persist_steer已保存、收据响应未send时SIGKILL宿主；完整原生storage恢复后原durable_message/receipt逐字段保留，三个新进程均可查询原唯一entry，领域inbox因durable save已消费。但原turn缺turn_result，replay跳过原assistant和Steer并给两条warning；新turn及再次新turn实际HTTP均不含该item，applied/unapplied均0，旧operation仍incomplete。不是原文或收据被删除，也不是证明旧Promise应跨重启恢复；合同允许按声明报告不可恢复，但不能把新turnsuccess或receipt存在当旧item已交付。台账B-X09-001原“新turn可见一次”只对应宿主存活并保存error终态的探针，不能外推本轮宿主崩溃。恢复/admission沿用D X12，不将SIGKILL未执行close归因为原invalid discard；X09 partial及原六项open保持。

### X03 保存后 apply 故障的已确认恢复边界（2026-10-18）

真实auto summary后M04保存单boundary/receipt，实际stdio sidecar的临时factory仅对第一次ContextStore.apply(compact)抛错；旧operation failed/turn error、原live Context revision0保留17消息。独立原生storage恢复读取保存的三条snapshot，下一真实请求四条非system消息与snapshot加新input一致，原receipt/entries未重写。此为已确认保存后的投影恢复证据，不是保存unknown、磁盘故障或原turn重试成功；没有触发B-X03-001迟到取消pending，也不消除A-COMPACT-001 manual unknown分类反例，不新增B ID。X03 partial、原六项open保持。

### X03 manual unknown 的真实保存对照（2026-10-18）

真实manual summary后通过原commitTranscript保存原生JSONL replacement并取得entries receipt，再注入typed unknown；manual返回failed，原文件追加compaction_failed和turn_result:error。独立resume新turn仍采用已存四条snapshot，实际请求五条非system消息与snapshot加新input逐项相同，原boundary/receipt可查询且旧22条entry不变。沿用[A-COMPACT-001](../A/issues.md)而不新增B ID或修改A状态；真实provider/native storage推进了保存与恢复证据，确认丢失仍为方法边界注入，不是实际磁盘/网络故障。当前运行未覆盖Gateway/RunRegistry，也未证明调用方保留unknown或旧maintenance终态已纠正。不同于B-X03-001迟到取消pending，六项B问题open、X03 partial及X08 blocked保持。

新增保存后abort对照同样落compaction_failed，但返回aborted并保存aborted_streaming；原snapshot/receipt继续用于真实重启请求，补A-COMPACT-001的abort分类条件。另在writer保存后尚未返回时真实SIGKILL宿主，原文件只有started/完整snapshot、无旧manual终态；独立resume新turn成功且实际请求采用snapshot，旧entries/receipt不变。它只证明完整snapshot跨未完成turn的投影分支可用，不证明unknown已核定、旧bracket结算、Gateway接受语义或可安全重做maintenance；不关闭原问题或新增B ID，状态保持。

原manual重入补证：完整resume后公开handle.compact原turn抛duplicate_turn_start、原文件20条不变/模型请求0；随后新turn成功。恢复后原compaction仍started1、completed/failed0、旧manual turn_result0，snapshot/receipt不变。引用[D既有恢复/admission边](../D/issues.md)，不把新turn成功推为旧maintenance已核定，不另建全session pending fence缺陷；B-X03-001与A-COMPACT-001原条件分别保持，六项B问题open。

真实summary/native storage之后通过显式router桥接实际GatewayManualCompactionCoordinator和FileRunRegistry：manual返回failed，coordinator投影turn_completed/model_error，registry state completed；独立新进程仍读到原三事件和completed/model_error，原snapshot/receipt用于新真实请求。补A-COMPACT-001已有下游后果，未运行完整默认Gateway/SessionRouter/WebSocket、未覆盖本桥接的timeout/abort；不把该局部证据称共同验收、不新增B ID或修改A状态。原六项B open保持。

### auto snapshot保存后主动dispose补证（2026-10-18）

79839/exit0在原writer已保存snapshot后发起local.dispose且writer正常返回：原compaction completed、单boundary/receipt保留，原operation cancelled、turn唯一aborted；client实际收到7事件，project disposed/lease0及已观察stdio退出。原/独立Gateway同请求完整重放原7事件、日志模型0；恢复HTTP精确snapshot三条加input，新turn不改旧query/字节前缀或原receipt。此时取消的是原turn，不能推导先前snapshot未保存；保存后socket断连仍project active/lease1，保存后SIGKILL旧bracket仍incomplete，三者不合并。该正常保存返回对照不关闭B-X03-001迟到取消后无boundary/pending反例，六项B问题open及全部门禁状态保持。详见[evidence](evidence.md#x03-完整-gateway-auto-snapshot-保存后主动-dispose2026-10-18)。

加强78147/exit0直接从原重连/独立恢复/新turn后的实际JSONL恢复operation ledger，三处terminal/cancelled/aborted；原snapshot/receipt与旧终态不变。ledger resolution仍17条旧history/input，独立Gateway新turn实际HTTP用snapshot3加input；两者owner/消费者分别核对，未运行高层同operation恢复，不据此关闭投影/恢复门禁或新增重复ID。B六项open与目标active保持。

65486/exit0进一步实际执行原sidecar runtime factory的terminal恢复分支：真实默认stdio CLI新实例握手后只查ledger，不发execute、模型工具0，输入snapshot3却返回原terminal17消息及aborted，JSONL不变/观察到的stdio退出。旧binding与新binding不同仍按原durable身份命中，符合ledger忽略attempt request/binding的查询边。此为直接runtime入口，Session重复turn admission未绕开后冒充通过；高层同operation恢复、取消后Context投影仍未验收，不新增B ID、不关闭六项open。详见[evidence](evidence.md#x03-保存后-dispose-的-ledger-runtime-消费2026-10-18)。

55610/exit0新增第三独立child原生resumeAgentSession对原turn重试，duplicate_turn_start在runtime run/连接/模型工具前拒绝，已yield session_started且只追加metadata58。原57条/字节前缀、snapshot/receipt、cancelled operation及唯一aborted保持；restore58通过。此为保存后cancelled终态的高层admission负向证据，与此前迟到summary pending旧turn拒绝分别登记，不能据直接runtime终态可读称Session可重放旧terminal，也不能说零写入。沿用原责任边，不新增重复B ID，六项open及模块/UNI/X状态保持，详见[evidence](evidence.md#x03-保存后-dispose-的原生-session-重试2026-10-18)。

90633/exit0不在旧turn拒绝后dispose，而是同一resumeAgentSession实例提交新turn，真实stdio/execute1/prepare1/HTTP200一次、单success；日志58→78、正式restore通过，实际HTTP6消息精确当前replay加input。旧57条及metadata58前缀、原receipt与cancelled/aborted保持，stdio退出。该局部新turn可用补齐前轮未测项，不把旧turn拒绝变为终态重放成功，也不关闭B-X03-001迟到pending、M07重入、X08/资源树或跨owner条件；五P1/一P2仍open，详见[evidence](evidence.md#x03-原生-session-拒绝旧-turn-后同实例续跑2026-10-18)。

50697/exit0直接观测所测保存后dispose的子进程Context：原compact validate1/apply0、Loop返回aborted/17消息、Context revision0及零mutation receipt；宿主snapshot3/receipt/compaction completed保留，恢复新turn实际HTTP采用snapshot3加input。所测旧ledger17与持久snapshot3差异不再只由源码推断；未把这一取消分支解释为所有保存后投影必失败，也未测同探针无取消正对照。沿用X03取消/保存/投影责任边，不新增B ID、不关闭B-X03-001迟到无boundary/pending反例或六项open，详见[evidence](evidence.md#x03-保存后-dispose-的-sidecar-context-观测2026-10-18)。

85734/exit0相同Context观测无取消正对照单apply/revision1/单mutation receipt精确关联已保存boundary，messages等于snapshot3；原turn error/prompt_too_long、Gateway completed仅表示终止，restore34通过。本组无跨重启业务验证，且真实summary内容未冻结；与取消组50697的validate1/apply0/revision0对照，支持该观测包装可见正常投影，不新增问题或升级六项open/UNI/X状态。详见[evidence](evidence.md#x03-context-观测无取消正对照2026-10-18)。

98001/exit0进一步直接观察原commit_compaction调用在session_shutdown后拒绝SidecarAbortError，随后Loop aborted；无commit-return/Context apply，commitOperationId关联实际已保存boundary receipt。此为保存成功而调用未返回的所测取消顺序，仍缺宿主response发送/接收证据，不能认定response被丢弃。原运行通过基础断言，时间线/身份另在保留完整输出追加断言通过，详见[evidence](evidence.md#x03-保存后-dispose-的-commit-调用取消时间线2026-10-18)。不关闭B-X03-001迟到取消无boundary/pending反例、原两个P1或六项open，不新增问题ID。

27864/exit0把该边推进至接收侧：原stdin成功commit响应到达记录晚于signal abort、SidecarAbortError和Loop返回，receiptId/operationId与宿主boundary一致。原Context无apply，恢复HTTP精确snapshot3加input；此组基础/TIMELINE内嵌断言通过，WIRE精确顺序另据完整输出追加断言。未直接检查server内部pending-map处理，不能将其等同实际分支执行或所有取消顺序；详见[evidence](evidence.md#x03-取消后-commit-响应到达-sidecar-stdin2026-10-18)。仍沿用X03责任边，不关闭迟到无boundary/pending反例、原两个P1或其他open。

81632/exit0已直接观测所测pending键在取消时delete true，成功响应到达后response分支get false；原pending request/messageId与响应inReplyTo精确相同，receipt与已保存boundary相同，Context未apply。全部新增断言本次内嵌执行，跨重启HTTP仍采用snapshot；详见[evidence](evidence.md#x03-取消后-pending-删除与迟到响应查询2026-10-18)。这是已保存commit的取消处理证据，与B-X03-001未保存迟到summary导致bracket pending反例不同；不新增ID，不关闭原两个P1或其余六项open。

72045/exit0相同wire/pending探针无取消组实际get true/delete true、commit-return后单次Context apply/revision1，receipt贯通boundary/mutation；该包装可观测正常确认路径。原turn error/prompt_too_long、Gateway completed不算success，只有restore34/无本组跨重启业务。23783同断言通过但stdout截断，分别登记于[evidence](evidence.md#x03-wirepending-同探针无取消对照2026-10-18)。真实summary未冻结，不能把局部正对照当全部取消因果证明，不新增ID或关闭原两个P1/六项open。

56456/exit0再补无取消组自己的独立Gateway恢复：原失败10事件完整重放且日志/模型0；真实新turn HTTP精确snapshot3加input、restore58，旧failed/error ledger/messages3、receipt/query/JSONL前缀不变。原pending命中及单apply亦通过，原prompt_too_long失败保留，见[evidence](evidence.md#x03-无取消正对照的独立-gateway-恢复2026-10-18)。这是settled后重启，不结算其他旧incomplete或关闭B-X03-001；原两个P1及其余open保持。

75566/exit0保存后真实socket断连直接复现同键pending取消删除、迟到成功receipt response查询无pending、Context无apply；取消原因aborted，project active/lease1，区别于dispose。宿主snapshot/receipt及completed保留，ledger cancelled/aborted/messages17、跨重启HTTP采用snapshot，新turn成功不改写旧终态。68056首轮client实际6与固定5预期不符为探针失败，未计pending/恢复通过；修正和完整复跑见[evidence](evidence.md#x03-保存后真实断连的-wirepending-context-观测2026-10-18)。沿用X03责任边，不关闭B-X03-001未保存候选/pending bracket反例、原两个P1或其余open。

### 默认 /compact 的 registry 适用范围（2026-10-18）

随后实际SessionRouter发布原native handle、默认InProcessGateway/coordinator执行/compact，真实summary保存后typed unknown仍被返回failed并输出model_error完成事件；但无探针accept/append时，配置的registry公开runGet空、runEvents RUN_NOT_FOUND，独立恢复进程重查相同。普通turn对照在同一registry经实际Gateway自动保存completed/38条事件，公开及监督进程独立查询可见；原manual仍无记录，原snapshot/receipt正常恢复。根因接线为/compact分支先return，未进入后面的普通run accept/event persist。

因此上段registry completed只限显式accept/append探针，不能外推默认/compact；A-COMPACT-001中controller unknown降级及Gateway model_error仍被本轮真实路径支持，registry后果须区分入口，不修改A台账或新增重复B ID。完整createLocalGateway/ws、命令级持久化合同与owner共同裁决仍缺；不把查无记录称replacement丢失，也不把普通turn成功当原maintenance结算。六项B问题open、X03 partial、X08 blocked保持。

无故障对照另证默认/compact的查询差异并不依赖typed unknown：原controller/writer真实summary后返回compacted，原文件compaction_completed/turn success，默认Gateway发completed完成事件但公开及跨进程run查询仍缺记录；同一registry普通turn自动保存41条事件/completed。原manual boundary无runtimeCommit，snapshot跨重启精确恢复；不借用探针附加收据或结果receipt证明replacement合同，也不把预算overflow标记下的success称预算满足。沿用本节责任边，不新增B ID或修改相邻台账，原六项open及门禁状态保持。

跨重启原runId命令重试补证：冷态Router无session，factory0，默认coordinator映射session_busy；完整原生resume后同runId /compact因Turn already started映射manual_compaction_failed，原22条entries不变/模型请求0，均不重放原完成事件。后续普通新turn仍成功并自动保存107条registry事件，原manual run仍无记录。busy文案来自正则归类，不能解释成原turn仍在运行；未重复summary只支持所测拒绝路径，不是全域幂等/原maintenance核对。沿用A-COMPACT-001与D恢复/admission边，原六项B open保持。

实际WebSocket/原RemoteGateway复验同样得到正常manual无registry、重启冷/热重试拒绝、原entries不变；普通Gateway同registry自动保存134事件且独立进程可查。终帧没有修复原命令持久化/重放缺口；连接均在终帧后关闭，不能据此关闭在途断连或完整装配门禁。仅补原责任边的网络证据，不新增B ID，原六项open保持。

随后真实summary首delta在途关闭client，正常signal及transport故意忽略signal两组均由实际断连取消原manual，保存failed bracket/aborted、无replacement；后者两次真实摘要迟到完成仍未保存。原宿主重连及跨进程恢复均不重放原命令终态，普通新turn精确采用原16条history加input、同registry134事件可独立读回。本manual bracket闭合不关闭auto迟到pending的B-X03-001，也不证明命令持久重放/unknown已核对；原六项open与X08 blocked保持。

保存成功后的真实结果交付丢失另有独立对照：原controller已返回compacted，首个Gateway结果帧send前terminate socket，client事件0/连接异常，磁盘仍单replacement/compaction_completed/manual success。同宿主重连及独立恢复run查询空、原runId重试拒绝且旧22条entries不变；新turn实际HTTP采用原snapshot，同registry普通85事件可查。保留原成功事实不等于公共终态恢复；此为网络结果丢失，不冒充typed commit unknown或replacement丢失，原责任边及六项open保持。

真实加强复跑进一步固定该边界：原首个 `agent_status` 帧在 socket terminate 时 `sent=false`，4个原结果帧均未发送，client事件为0；磁盘仍有唯一 boundary、`compaction_completed`、manual success。独立恢复普通 continuation 的实际 HTTP 精确采用保存 snapshot 加 input，并在同一 registry 生成 completed 记录；这证明业务保存可先于客户端交付完成，不证明原客户端终态可重放，也不关闭 X03、X08、B-X03-001 或其他 P1/P2。

主动Router shutdown补真实manual正常signal/忽略signal及加强返回点三组：首delta停止新装配、原handle draining拒followup，维护持久aborted/零replacement后handle disposed；加强组在shutdown Promise resolve回调读回唯一aborted终态receipt。跨进程恢复实际HTTP精确采用原16条history加input，但原manual公共查询/重放仍缺。此为所测Router所有权链排空，不关闭M07重入/auto迟到pending、完整业务资源树或命令持久化合同；六项B open及既有责任边保持。

真实summary期间dirty替换三组补证：原Router通过探针resume回调在旧终态前创建新handle，getOrCreate等待旧maintenance持久aborted及旧handle disposed后返回，独立恢复精确使用原history。加强组返回点新writer sequence19/磁盘尾21，为只读游标差异；新handle未写入。生产ProjectSessionFactory.recreateSession采用previous snapshot/writerState而非探针resume回调，本轮未执行其装配/后续写入，不能认定生产序号损坏或新增问题ID。该局部manual收敛不关闭auto B-X03-001、M07重入、替换写入/刷新门禁、公共终态重放或共同验收；原六项open保持。

后续执行原ProjectSessionFactory.recreateSession方法（prepare供给fixture依赖，完整生产装配未执行），新writer仍19/磁盘21。两次实际新handle.submit均真实provider success，但续写复用sequence20/21，独立原生resume均sequence_not_increasing/exit1且模型请求0。加强组raw旧21行不变，先旧failed20/aborted21，再新turn_started20/accepted_input21，reader diagnostics=[]不能覆盖事件日志验证。沿用[A-RESTORE-003/A-PERSIST-001](../A/issues.md)的restore/多writer责任边及D替换admission边，不改相邻台账或新增B重复ID。原B六项open保持；manual局部排空、新turn成功与跨重启可恢复性分别判定，X03/UNI/四场景仍partial/blocked。

正常signal对照进一步复现相同续写20/21和独立恢复exit1/HTTP0，旧21行不变；该方法/fixture依赖反例不依赖summary transport忽略signal。原factory prepare完整生产装配仍未运行，不能扩展为全部部署必现或修改A条件状态；B问题数与状态不变。

完整createLocalGateway公开入口对照补其可达限制：真实summary期间带SDK配置普通提交先被SESSION_BUSY拒绝、JSONL不变；维护后才执行真实ProjectRuntimeRegistry/ProjectSessionFactory/RuntimeBundle重建，旧/新writer22一致，独立Gateway重启后的重建writer44一致。真实HTTP历史精确匹配replay加input，raw22→44→65、正式restore通过。该路径未重现重复序号，上一节直接Router反例不能泛化为公开submitTurn必现；完整装配的所测正常路径已补，maintenance中实际替换/其他热变更及跨owner共同验收仍缺。沿用A原责任边、不改其条件状态，B六项open及模块/UNI/X既定状态不变。

完整local Gateway主动dispose补正常signal及强制真实迟到消费对照：返回回调读盘唯一manual aborted/零boundary，原native压缩记录completed/skipped；独立Gateway恢复精确17消息并成功。资源加强组同点project runtime disposed/sessionLeases0、registry拒绝新resolve。它支持所测manual/local装配关闭链，不关闭auto B-X03-001、M07重入、retiring provider资源树或公共manual查询/重放；原六项open保持。第一次HTTP历史断言误取附加请求而失败、早期省略signal未证明完整迟到，两类限制均保留于evidence。

完整local Gateway查询/重试进一步触达A-RESTORE-003的domain重置边：原manual成功、同handle拒重复；公开SDK配置普通turn触发原factory重建后，即使新旧writer均22，同runId /compact仍被再次接纳、真实summary保存第二boundary，随后原manual-local:result收据input冲突、无新turn_result。raw1至48严格递增但正式restore与独立Gateway加载均duplicate_turn_start。此为完整装配/公开入口的领域不变量反例，不是前段直接Router/fixture的重复sequence触发；原“正常匹配时未复现”仅限此前未重试路径。沿用[A-RESTORE-003](../A/issues.md)及原Gateway命令查询责任边，不修改A原条件状态或新增B ID。dispose跨重启对照重试无写入/模型调用、普通registry11事件可查，不消除重建后的反例。B六项open、X03 partial及X08 blocked保持。

完整local Gateway真实WebSocket在途断连补正常signal/强制迟到消费两组：manual客户端事件0，服务端唯一aborted21/零replacement，原4结果帧均未send；迟到组完整消费146 deltas，仍不保存候选。原宿主重连及独立重启run查询空、原runId拒绝且raw21不变/模型0；普通续跑真实HTTP精确原history、自动registry11事件/completed，不能替代原命令终态重放。结算点runtime active/lease1不等于资源卸载，manual闭合不关闭auto B-X03-001、A既有命令责任边或六项B问题。仅局部网络/恢复证据，X03 partial、X08 blocked保持。

完整local装配保存成功后结果帧丢失再补原责任边：真实summary已保存单boundary/原manual success，首结果send前terminate使客户端0事件；同宿主重连及独立恢复原run查询仍空、重试拒绝。原22行/结果receipt与boundary保留，新普通turn精确采用七消息snapshot加input且自动保存11 registry事件。这证明所测成功事实未被网络丢失撤销，不证明原命令公共终态可恢复；未注入typed unknown，不新增重复B ID、不关闭A-COMPACT-001或B六项open。

完整local普通模型流主动dispose补正常signal/显式迟到消费对照：返回回调原operation cancelled、唯一turn aborted、project disposed/lease0、已观察stdio子进程PID退出，原run aborted及5事件可查；独立恢复同请求含timeoutMs重放原终态，日志/模型0，新turn精确使用原history及已保存input。普通Gateway有持久重放的路径与manual缺记录分别保留；无工具/子运行/MCP/权限等待，不关闭B-X08-001、B-X03-001、M07重入、retiring provider或全部资源释放门禁。首轮不同request材料冲突不计同请求重放成功，六项B问题仍open。

完整local普通WebSocket首delta断连补正常signal/显式迟到消费两态：服务端保存唯一aborted及cancelled operation，stdio PID退出、project仍active/lease1。迟到组明确client收到4启动事件、未收到完成事件，完整消费290 deltas后仍无迟到正文保存；重连及独立恢复同请求重放原aborted，日志/模型0，完整record/events重试前后相等。新turn真实HTTP非system18消息精确匹配原history、旧accepted input和新input。仅推进四场景运行断连及UNI-03/05/06/07/08局部证据，不修复manual缺记录/SDK重建domain重置、auto B-X03-001、工具取消B-X08-001或Steer B-X09-001；13条M partial、X03 partial、X08 blocked、五P1/一P2 open及目标active保持。

普通turn保存成功后完成帧丢失另有完整local WebSocket对照：client收到正文及assistant_block但无完成事件，原JSONL单success/operation completed，stdio退出、project active/lease1。新binding及独立Gateway查询completed/revision298/297事件，同请求重放completed且完整record/events、日志与模型调用保持不变；新turn真实HTTP非system19消息精确包含原16history、旧input/成功答复及新input。首轮通过但输出截断，两次加强尝试HTTP200却零text delta/result_unknown、未触发断连，不计通过；最终加强组47269完整通过。普通成功/取消持久重放与manual缺记录分别保留，不关闭SDK重建domain重置、B-X03-001、X08、资源树或共同验收；13条M partial、X03 partial、X08 blocked、五P1/一P2 open及目标active保持。

完整local普通模型流宿主SIGKILL补真实Qwen/默认stdio/实际WebSocket两组：首text delta向Loop交付前挂起，raw28只有started/accepted、无operation或turn终态；重启原run由running/revision5变interrupted/revision6，仍4事件。相同请求仅回放4启动事件，日志28→28/模型0、完整record/events不变；服务端final/result_unknown而原GatewayWsClient仅关闭流，client无error/completed。新turn真实HTTP非system18消息精确匹配原history、旧accepted input加新input，raw28→50/restore通过，但旧ledger仍incomplete。已观察stdio在宿主退出5秒后仍存活，由探针SIGKILL清理，不称自动排空。沿用[D既有X12恢复边](../D/issues.md)，不新增B ID或修改相邻台账；13条M partial、X03 partial、X08 blocked、五P1/一P2 open、UNI partial/blocked及目标active保持。

完整local三宿主启动顺序对照补运行断连/替换：第二Gateway在原owner存活时启动，owner SIGKILL后runGet/runReattach及同请求重试仍running/revision5/4事件，日志与模型0；第三Gateway随后启动标记interrupted/revision6，第二Gateway不重启即可刷新到同记录，排除本地registry缓存不刷新解释。原operation始终incomplete，新turn真实HTTP精确原history/旧input加新input。加强失败保留模型选工具/权限等待/DEADLINE_EXCEEDED，最后显式toolChoice none控制组通过，不称默认工具选择验收。沿用[D既有X12](../D/issues.md)，仅登记启动孤儿扫描/查询边，不新增B ID；13条M partial、X03 partial、X08 blocked、五P1/一P2 open及目标active保持。

完整local宿主崩溃后stdio长窗观察新增真实provider对照：显式stream hook移除tools schema并设toolChoice none，首delta挂起后SIGKILL宿主；stdio PID的PPID1/STAT S在0至50秒采样均存在，宿主退出后53678ms自行消失，未向该PID发送清理信号。不能把此前5秒存在推为永久泄漏，也未捕获内部退出原因或进程exit code；时间与原60秒deadline接近，仅作相关观察。恢复原run interrupted/4事件、同请求日志/模型0，旧ledger仍incomplete；新turnHTTP精确匹配replay、restore通过。前一尝试即使HTTP tool_choice none仍返回tool事件/权限等待并超时，未触发崩溃，失败保留。13条M partial、X03 partial、X08 blocked、五P1/一P2 open与目标active保持，不新增B ID或修改相邻台账。

本轮跨组联合复验只补 X04 的 prepared generation + cancel 交界：旧 generation prepare 后 replace/retire，再以已 abort signal 进入 Router stream，结果为旧 generation 已 dispose、replacement 未产生 provider attempt、无事件。该事实不能推翻 C 已记录的未取消 prepared 热换，也不能推翻 materialize 未传 signal；因此 B-X04-001/P2 仍 open，X04/UNI 状态不升级。

### 2026-10-18 持久 unknown 复跑补证

双入口探针的结果与现有 `B-M16-001`/`B-M07-001` 记录一致：accepted EOF 在 reconciler 抛错时会写宿主 `agent_invalid_state`，但独立 JSONL ledger 仍恢复为 `result_unknown`；explicit unknown final 才由调用方抛 `AGENT_LOOP_RESULT_UNKNOWN`。该证据没有修复 orphan result、生命周期重入或跨 owner reconciliation，六项 B 问题继续 open。

### 2026-10-18 权限拒绝与 replacement 补证

真实默认 scheduler 中，permission deny 已形成持久 `permission_completed(deny)` 与 domain `tool_result(error)`，但 sidecar 在 projected tool message 形成前被替换，旧 operation 进入 `result_unknown/SIDECAR_INSTANCE_RESTARTED`；独立 retry 未执行，新 scope 无工具成功且无文件副作用。该结果补足 M15→M14→M10→M16 的交叉边，不能解释为 deny projection 已收敛，也不修复 B-X08-001、B-M16-001 或旧 operation settlement；不新增问题 ID，六项继续 open。

### 2026-10-18 内置 write_file replacement 补证

真实 NodeFs `write_file` 只执行一次并写入一行，workspace `acceptEdits` allow fact 与 domain success 已持久化；sidecar 在 projected tool message 前被替换，旧 operation 为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`，独立 retry 未执行，新 scope 成功。该结果证明副作用事实与模型投影可分离，不能当作单结果结算或旧 operation settlement；继续沿用 B-X08-001/B-M16-001，不新增 ID，六项问题保持 open。

原生 project storage / 高层 resume 复验进一步显示：旧 turn 以 `duplicate_turn_start` 拒绝；第一次新 turn 在未配对 call 处保存一条带 receipt 的错误补偿，第二次新 turn 才 HTTP 成功并使用 `[result truncated]`，三次均未重复 write_file，旧 operation 仍 `result_unknown`。这是跨重启 admission、补偿与真实 continuation 的局部证据，不是旧 operation settlement 或完整恢复通过；B-X08-001/B-M16-001 及其余问题继续 open。
### 权限 deny + 高层恢复复跑（2026-10-18）

deny 与 replacement 的原生 storage 复跑保持既有判断：`permission_completed(deny)` 和 domain `tool_result(error)` 已落盘，projected tool message 未形成；旧 operation 仍 `result_unknown/SIDECAR_INSTANCE_RESTARTED`。old/new/new_again 恢复分别为 duplicate、带 receipt 的错误补偿、HTTP success，均无工具执行，目标文件不存在。该证据补充 B-X08-001/B-M16-001 的交叉边，不关闭六项问题；B 模块仍 `partial`，X08 仍 `blocked`，所有问题继续 `open`。

### C 组真实 permission-abort 共同边（2026-10-18）

真实 Gateway permission-abort 中，迟到裁决已被抑制且工具无副作用，但同一 tool call 仍保存两条不同 receipt 的错误结果；独立 validate/Context replay 报 `Unpaired tool result`，下一 turn 与冷重开在 provider 前拒绝。该结果直接增强 B-X08-001/B-M16-001 的 M15→M14→M16→M05 交界证据，不改变问题关闭条件，不新增问题 ID；六项 B 问题继续 `open`，X08 继续 `blocked`。

2026-10-18 deny follow-up 对照：同一真实 Qwen/Gateway/default stdio 路径中，permission deny 一次、工具执行/文件副作用为 0，archive 只保存一条同 `toolCallId` 的错误结果及单一 receipt/operation；首 operation completed，100-entry 冷 reader 的 read/replay diagnostics 均为空。后续 turn 恰一次真实 HTTP 200 并 completed，迟到 allow `delivered=false`，三笔 receipt 与 122-entry replay usage 一致，原 turn 未被重写。该对照确认正常 deny 的单结果配对与 continuation 可以收敛，反向限定 abort 双结果反例的触发边界；它不证明取消补偿、orphan/duplicate 处理、旧 operation settlement 或恢复/资源 drain，故不关闭 B-X08-001/B-M16-001，也不新增问题。

2026-10-18 Responses protocol abort 对照：真实 `/v1/responses` 一次 HTTP 200，终帧 usage `3522/88/3610`；permission pending `1→0`，sidecar cancel ACK/`agent.execute.cancelled` 可查，迟到 allow `delivered=false`，工具副作用为 0。取消后同一内部 call 保存两条独立错误 receipt，生产 pairing/Context 报 `Unpaired tool result`，下一 turn 与冷重开均无 provider POST。该结果独立复现 Chat Completions abort 的双结果/恢复失败边界，增强 B-X08-001/B-M16-001 的跨协议证据；不新增问题，不证明官方 Responses/SDK、ACP、旧 operation settlement 或资源 drain。

2026-10-18 Responses deny 控制：同一真实 `openai-responses` 路径两笔 HTTP 200，permission deny 一次、工具/文件副作用为 0、operation completed；流 call id 与续接 output id 一致，archive 仅一条错误 result，211-entry 冷 replay diagnostics 为空，聚合 wire/live/durable usage `7203/199/7402`。该同协议正常控制限定 abort 双结果反例，不证明官方 Responses/SDK、ACP、结构化 settlement、取消补偿、旧 operation settlement 或资源 drain，故不关闭 B-X08-001/B-M16-001，也不新增问题。

2026-10-18 ACP permission 方向探针：client-to-agent `session/request_permission` 被 sidecar 以唯一 `INVALID_KIND` error 拒绝，非 JSON-RPC response，未启动执行。该结果只确认当前 Module Protocol 入口方向，不证明 ACP permission delivery/bridge；不新增问题，不改变六项既有 open 状态。

2026-10-18 B-M07-001 lifecycle 三态复跑：公开 `LoopPluginRuntime` child exit 0。失败 create 后 retry 先建立新 generation 再报重复 identity；dispose 后重入无 admission 错误但新实例先 dispose、finish 短路、observe 访问两代；迟到 create 在旧 signal 取消后返回，runtime 未自动 dispose 旧实例，探针仅手工 dispose 收尾。该 fixture 证据强化既有 P1，不改变关闭条件或新增问题；B-M07-001 及其余五项继续 `open`。

2026-10-18 B-X04-001 baseline 观察复跑：公开 host port 的原对象可 materialize，浅复制/structuredClone 均报 binding error；真实默认 sidecar routed 窗口 `65536` 却 `materializations=0`，post-routing 吞错后仍 HTTP200/success，compaction skipped、operation completed、trace complete/reconstructable。该结果不证明预算物化成功、取消/断连或修复，故 B-X04-001 继续 `P2 / open`，不新增问题。

2026-10-18 X09 replacement control 补记：新实例对旧 request status 返回 UNKNOWN_REQUEST，对旧 stream/binding/cursor resume 返回 CURSOR_EXPIRED；宿主 ledger 仍 result_unknown/SIDECAR_INSTANCE_RESTARTED。新 operation 真实 HTTP 一次并使用原 Steer 一次，不构成旧 operation settlement、mailbox ack 或旧 stream 恢复，B-X09-001 继续 P1/open。

### 原 owner 存活时不同 turn 的原生恢复（2026-10-18）

工具/Steer 两态的第二 `resumeAgentSession` owner 在原宿主 durable save 后暂停且存活时，使用不同 turn/run/operation 均真实 HTTP200/单 success；旧 entries 前缀、facts、receipt/inbox 和 operation 不变，旧 turn_result=0。独立正式 restore 89/38 entries 无诊断，但旧 ledger 仍 incomplete、原 sidecar 仍 running；新 HTTP 保留旧 accepted input，未携带旧 assistant/tool/已保存 Steer。故新 turn 可用不能关闭 B-X08-001/B-M16-001 的结果投影和取消恢复，亦不能关闭 B-X09-001 的旧 operation/Steer 交付条件。

该直接 Session 入口未执行 Gateway/router 并发策略，原 owner 未恢复写入，未发生竞争 append；不据此另建全 session fencing 缺陷或称多 writer 安全。沿用 [D 既有 X12 恢复/admission 边](../D/issues.md)，不改相邻台账；五 P1/一 P2 均 open、模块 partial、X08 blocked、UNI/X 状态与目标 active 保持。前置失败、首轮过时计数断言及两次加强运行详见 [evidence](evidence.md)。

### 旧 owner 放行后的持久恢复反例（2026-10-18）

`B_HOST_LIVE_RELEASE=1` 的真实 Qwen/TCP 工具/Steer 两态均在第二 owner success 后放行原 owner；原 owner 也 success，两 operation 均保存 completed，但旧 writer 续用原内存序号，物理日志 `89→69` / `38→18`，独立正式 restore 与冷 Session resume 均报 `sequence_not_increasing`（模型/runtime0）。工具只执行一次，原 projected result 已形成；Steer receipt未重复、原 owner报告applied一次。故正常业务终态/局部配对或Steer事件不能证明持久日志可恢复，也不能关闭六项 B 问题。

这是 [A-PERSIST-001](../A/issues.md) 的真实 provider/TCP、独立原生 Session owner 续写条件补证，兼及 [D X12](../D/issues.md) 的 admission/恢复责任；不新增 B 重复 ID，不改 A/D 台账状态或关闭条件。调度为新 owner 写完、旧 owner 再写，未测试同时 append，也未证明完整 Gateway 默认路径可达；所有 B partial/blocked/open 状态与目标 active 保持。

### D 实际断连恢复的结果内容共同核对（2026-10-18）

B独立只读核对D原始进程证据：故障A的旧success fact保持，而新模型请求只含raw-less占位，随后新turn补保存同call错误消息和receipt；旧ledger仍unknown。健康B保留原success raw且不补结果。两组恢复日志均通过domain/replay/completed pairing、新turn success、工具未重执行，仍不能把结构配对、receipt收到或新turn成功解释为旧执行事实已正确投影/结算。这为B-M16-001/B-X08-001与[D X07/X12](../D/issues.md)提供共同边反例，不直接宣称与取消双补偿或额外orphan同根因，不新增问题、不修改D台账。模型fixture与既有真实Qwen证据分开，六项B open、模块partial、X08 blocked、目标active保持。

2026-10-18实际CLI协议边界：Module hello成功，ACP initialize/new/prompt及正确无id cancel notification均返回Module INVALID_KIND；非ACP入口未声明JSON-RPC身份，因此不新增“notification响应”缺陷。ACP合同明确adapter未实现，标准client/update/permission/取消/MCP/恢复/停止验收仍缺。[协议门禁](protocol-gates.md)按四场景/UNI/X保留所有完成依赖，不把零execute的CLI EOF退出当业务drain，也不关闭六项B问题或修改相邻状态；目标active。

### 权限等待期间 local.dispose 共同边（2026-10-18）

真实Gateway/Qwen/default stdio主动卸载，在返回回调开始时project disposed/lease0、stdio已退出，late allow=false、工具0；但同call保存两error receipt，冷Context/completed pairing报Unpaired tool result，domain/read/replay和cancelled ledger通过不能代替有效投影。沿用B-X08-001/B-M16-001。另首轮默认post-turn rejected Promise令进程exit1，补证监听器捕获同错误后才能完成取证；该默认真实路径增强[E-04](../E/issues.md)异步拒绝证据，不新增B ID或修改E台账。wire完整usage与aborted空usage差异保留观察，未独立归因。六项继续open、X08 blocked、模块partial、目标active；细节与失败产物见[evidence](evidence.md)。

独立Gateway重开加强：同请求只重放旧9事件，零transport/JSONL写入；两次新run均因原双结果在provider前拒绝，各形成新result_unknown/TRANSPORT_INTERRUPTED，而Gateway仍completed/model_error。原cancelled ledger、34-entry前缀与旧invocation不变、工具0。由此不能用旧run可查/重放或新Gateway completed关闭B-X08-001/B-M16-001；原生结果未知与持久投影责任沿用现有D共同边，不新增问题。初次新增SDK配置导致conflict保留，不误称精确重放；全部状态保持。

### 实际 Gateway 磁盘插件启动补证（2026-10-18）

真实默认stdio五态确认：插件缺失/API1在import前拒绝；create中途失败清理已返回实例，order循环在两个create后检测并逆序dispose；正常对照显式stop成功。事件/JSONL/ledger可查、provider请求0，不证明真实模型任务、创建前依赖校验、required/optional/safety声明、状态迁移/生效回执或全资源回滚。B-M07-001的公开同runtime重入/迟到create条件未改变，继续P1/open；不新增重复ID或将目标manifest当现行schema。全部既定状态保持，详见[evidence](evidence.md)。

host describe后显式磁盘漂移补两态：版本不匹配/entry删除在插件import/create前拒绝，实际stream已accepted，原operation unknown而Gateway普通error/model_error；恢复文件后的新run成功不结算旧unknown，精确旧请求仅重放原5事件。沿用[D X12](../D/issues.md)的accepted错误/宿主归一化责任边，不新建B重复ID；observer磁盘注入、默认真实stdio与零provider任务分开。B-M07-001、其余五项和全部partial/blocked状态保持。
