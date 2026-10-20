# B 组 Runtime 审核记录

## 当前审查目标与完成标准（2026-10-19 修订）

本次用户授权替代此前 heartbeat 中“存在失败不得完成／必须实现全部通过才能结束”的要求。当前目标是完成 **B 组适用协议的逐条符合性审查**，不负责修复实现。审查完成与实现符合性分别报告：每条要求依据现有实现、逐函数/行覆盖与证据判为“满足、不满足、证据不足、不适用”；已证实不符合可登记差距、责任和修后复验条件后完成该条审查，无须等待产品修复。原始失败、问题与实现侧 partial/blocked/open 状态均保留，不能据此直接推断审查未完成。

2026-10-19 本次首个 `get_goal` 实际返回 `status=paused`，objective 原文为：“恢复并继续 PilotDeck B 组运行时审核：仅更新 /Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/docs/architecture/runtime-review-20261016/B/，补齐尚未通过的真实链路、跨组共同复验、四场景/UNI/X 边界与协议覆盖；保持模块 partial、X08 blocked、现有 P1/P2 问题 open，不修改生产代码、测试或公共协议。”工具没有原地修改 objective 或设置 active 的接口；本段作为目标替代记录，未把旧目标虚假标记 complete。用户本次指令授权继续审查，工具状态与文档中的审查状态分别保留。

审查交付仍覆盖原分工、权威协议索引、63 单元/126 检查点、X01–X15、UNI-01–08和启动失败／运行断连／主动卸载／替换重启四场景。`coverage.md` 记录条款来源、实现位置/覆盖、证据、四态结论、限制与双方复验责任；`issues.md` 对齐违反条款；`evidence.md` 区分 stub、真实 provider、传输、隔离和跨重启。先用已有材料判定，只补未明确条款和未读代码，停止开放式找 bug 与重复同类探针。无法取得的环境证据须记录尝试、结论影响和补证条件，可读而未读的代码不得当作环境限制。

**审查状态：已完成本次指定基线的 B 组符合性审查。实现符合性：未通过，存在已确认不符合及证据不足。** [覆盖矩阵](coverage.md#符合性审查口径与范围2026-10-19)已对全部适用条款、B内部逐函数/行范围及消费边给出可复核处置，未保留未说明的B内部漏审；相邻内部42单元/84检查点明确归原owner，未代签其审查完成。跨组责任已登记，全部维护者共同签认尚未取得。下方历史“goal active／门禁未通过不得完成”等表述保留为当时记录；涉及本次审查结束条件时，以本节替代标准为准。工具旧目标仍paused，不标记其complete。

### 审结清单（2026-10-19）

| 判定范围 | 满足 | 不满足 | 证据不足 | 不适用 | 处置数 |
| --- | --- | --- | --- | --- | --- |
| B原始21单元/42检查点 | 26 | 14 | 2 | 0 | 42 |
| 权威主题细分行 | 11 | 17 | 5 | 2 | 35 |
| EXT/IN/STATE/SESSION/UI/RESOURCE原案例 | 7 | 8 | 13 | 3 | 31 |
| X01–X15 | 0 | 13 | 1 | 1 | 15 |
| UNI-01–08 | 1 | 5 | 2 | 0 | 8 |
| 启动失败/运行断连/主动卸载/替换重启 | 0 | 4 | 0 | 0 | 4 |

各表重叠引用同一规则/证据，不能合计为独立功能通过率。63单元/126检查点分工为A15/30、B21/42、C6/12、D6/12、E15/30；D为M14–15，E为M09/M17/M19–21，非B内部责任及B消费边均有说明。原13行代码范围`read / partial`、X03 partial、X08 blocked和五P1/一P2 open保持。六问题与违反条款/原检查点映射见[issues](issues.md#当前审查裁决与条款映射2026-10-19)，双方修后复验见[joint-verification](joint-verification.md#审查交接与整改复验2026-10-19)。已证实不符合不需要在本次只读审查中修好后才能审结。

分工勘误：此前汇总误将M17归D，导致D多计3单元/6点、E少计同数；M19未误归D。现按既定分工及D/E当前矩阵纠正相邻责任映射，D原八项仍作共同复核证据，不因此接管M17。仅为文档分工错误，B全部42检查点、四态计数及实质结论不变；未重跑测试或探针。

真实provider插件状态补证见[evidence](evidence.md#真实-provider-插件状态续传与冷重开2026-10-19)：前两批请求构造HTTP400保留，第三批3×HTTP200、同Gateway count1→2、冷1。原三批JSON经独立离线核验通过；冷wire未捕获、无持久状态迁移或历史fork匹配，不能以业务成功认证恢复。当前dirty-source Linux/nsjail、官方多provider/ACP、全部跨组签认、生产/浏览器及全资源树仍按coverage环境表保留影响和补证责任，未宣告产品验收。

封板使用`env -u NODE_OPTIONS`、Node22.23.3：三个本轮变更/新增mjs的`node --check`通过；21份B Markdown共1092个本地链接及锚点、152个围栏边界、无尾空白；42原ID恰各一次、31专项/15X/8UNI/四场景数量正确，99处显式源码范围对应58文件且未越EOF。核对24个本批业务/核验PID均不存在、三临时根删除，无本次运行session。`git diff --check`通过；另显式检查未跟踪B文档，未以git忽略未跟踪内容来冒充检查。HEAD仍为上述值，既有staged生产/测试/公共文档及unstaged lockfile保留；本次只写B，无生产/测试/公共协议改动、commit/push/部署或memory写入。封板未再运行业务探针或重复测试。

追加[默认scheduler结果边注入同ID冲突](evidence.md#默认-scheduler-结果边的同-id-冲突三态2026-10-19)：原生Bash实际各执行一次，审计在原scheduler返回后插入duplicate-first/last；durable只保存首项，第二项均被tool_result_without_call拒绝，模型收到错误且真实HTTP2/Host completed。三态各71条/Gateway15事件冷读相等；首项冲突可先入domain，区别直接M16静默丢弃与既有orphan路径。独立核验通过、首verifier预期错误留档，全部既定状态保持。

追加[投影确认未知的同实例控制查询](evidence.md#投影确认未知终帧前的同实例控制查询2026-10-19)：真实正常/故障原final分别completed/unknown，暂存final后同child status分别completed/completed与resolving/result_unknown；resume/ack均unsupported，前后完整status/原文/effect不变。原final随后原样交Host，71/60条及Gateway15/8事件冷读保持；业务exit0，verifier首轮状态预期错误留档、修正后独立核验通过，全部既定状态保持。

追加[原writer拒绝缓存与持久receipt查询](evidence.md#投影确认未知后的原-writer-缓存与持久查询2026-10-19)：真实两态71/60条、各单effect；原writer native query均能读取success投影，但故障commit入口重复返回同一rejected Promise及原unknown Error，query0/save0。独立新writer可查回同entries receipt，旧ledger/Gateway unknown仍保持。业务runner与独立核验exit0，不代表默认自动重试或未知结算，全部既定状态保持。

追加[投影确认未知后的原路径公开恢复](evidence.md#成功工具投影确认未知后的原路径公开恢复2026-10-19)：正常56→78条、新HTTP带完整工具历史；故障60→82条、新HTTP仅两user，成功投影仍存但被incomplete-turn replay排除。两态旧turn拒绝、各新HTTP1/工具0，原receipt/domain/ledger及effects/Registry保持，旧Gateway15/8事件完整冷读不变。父runner因Error实例/JSON比较exit1原样保留，独立离线核验通过、未重跑业务；新turn成功不结算旧unknown，全部既定状态保持。

追加[成功工具投影保存后确认未知](evidence.md#成功工具投影保存后确认未知与原收据冷查2026-10-19)：将故障从domain result移到tool_result_message原生保存返回点。真实正常71条/HTTP2，对照故障50条/HTTP1、单effect/domain success/projection success均保留，原sidecar及Host ledger result_unknown、无turn_result，Gateway interrupted/8事件且SDK明确unknown。独立原路径查回同success投影receipt、save0及配对通过，但未恢复原执行/模型消费；独立核验通过，所有既定状态保持。

追加[工具投影 receipt 原路径冷恢复](evidence.md#工具投影-receipt-原路径冷恢复与冲突控制2026-10-19)：真实Qwen/Bash正常及确认未知两态完成后，独立原路径native writer按原operation/input查回相同receipt，同writer重复及另一新writer结果一致；同/新writer冲突均拒绝，save调用0，JSONL/effects/Registry不变。61/71条与Gateway15事件冷读、独立核验通过；未知态查回的是错误投影receipt，不是原工具success确认或Loop unknown清除，全部既定状态保持。

追加[新默认stdio查询旧身份](evidence.md#新默认-stdio-进程查询原业务身份与宿主持久冷读2026-10-19)：原真实正常/确认未知两态结束并关闭writer后，启动新CLI，只握手和查询旧request/stream/binding；新instance返回UNKNOWN_REQUEST/RESUME_UNSUPPORTED/ACK_UNSUPPORTED，未execute。原71/69条、单effect、Registry原文保持，持久ledger仍completed/Gateway冷读15事件；独立核验通过。进程内索引缺失不等于持久事实丢失，也不证明恢复或未知仲裁，全部既定状态保持。

追加[默认stdio终帧前控制请求](evidence.md#默认-stdio-真实终帧前的-statusresumeack-控制请求2026-10-19)：真实Qwen/Bash正常与保存后确认未知两态，暂存原final后同child发送status/resume/ack/status；公告none/disabled与RESUME_UNSUPPORTED/ACK_UNSUPPORTED一致，两个status完整相等/completed，raw/effects无变。修正游标补跑两态各71条/HTTP2/单effect，独立核验及冷Gateway15事件通过；status不认证原success语义或未知仲裁，首轮探针游标限制留档，全部既定状态保持。

追加[sidecar死亡后的原路径resume与独立旧run冷读](evidence.md#x08-sidecar-死亡后的原路径恢复与旧-gateway-独立冷读2026-10-19)：本轮原生两Bash/default stdio SIGKILL后保留原storage/effects/Registry，独立进程公开resume，未导入日志。旧turn拒绝，首新turn补旧call错误后failed，后续真实HTTP1成功；86→118条原success/旧unknown保持，effects仍两行、Registry原文不变。再由独立reader冷读旧Gateway，原9事件/SDK E-05保持且零Session创建；独立核验通过，全部既定状态保持。

追加[sidecar死亡历史公开resume三态](evidence.md#x08-sidecar-死亡历史公开-resume-补偿与真实-http2026-10-19)：精确导入原86条，旧turn零wire/prepare/工具且duplicate_turn_start、metadata加1；guard新turn停prepare仍unknown/未配对，native新turn停requestRouted并将两个旧call补为错误、failed/97条。再新turn真实HTTP200/完成118条，但HTTP旧tool正文仅占位符，canonical完整错误未交付；旧success/domain及旧unknown完整保持。独立核验含原生转换重现和清理通过，全部既定状态保持。

追加[双结果保存后sidecar实际死亡](evidence.md#x08-双成功结果保存后-sidecar-sigkill-与未配对恢复2026-10-18)：宿主存活，两原生Bash副作用/两domain success保存后、回调返回前SIGKILL默认stdio；原86条无tool projection，ledger result_unknown而Gateway completed/model_error/9事件。正式Context配对拒绝，诊断reader继续冷查询仅重放原错误，零Session创建；首轮失败与补证分别保留，独立核验通过不等于产品恢复通过，全部既定状态保持。

追加[恢复后SDK新run与双run冷读](evidence.md#x08-原路径恢复后-sdk-提交新-run-与新旧-gateway-冷读2026-10-18)：公开SDK真实提交/原生工具2/HTTP2，live completed且新Registry completed/revision19/18事件；精确重放及独立冷读无重执行。旧run保持interrupted/12事件/SDK unknown，新run SDK get/observe通过但runs.result复现E-05 run_not_found；最终183条旧ledger incomplete。独立复验通过，首批请求material冲突与verifier解析失败保留，全部状态保持。

追加[新执行后独立Gateway再查询](evidence.md#x08-新-turn-真实重交完成后的独立-gateway-再查询2026-10-18)：在原路径重交原任务、effects2→4行/最终183条后，新reader再次正式恢复并经WS/SDK精确查询和重放旧run；仍interrupted/revision14/12事件/SDK unknown，完整查询与重交前相同，零Session creation且JSONL/effects/Registry不变。独立复验通过，旧ledger incomplete及全部既定状态保持。

追加[崩溃恢复后新turn重交原任务](evidence.md#x08-宿主崩溃恢复后以新-turn-重交原任务的真实副作用2026-10-18)：旧turn精确重试仍拒绝/工具0；新turn显式重交原请求且允许原生工具，真实HTTP2/两新call成功，effects两行→四行。最终183条旧85条前缀/原receipt/旧ledger incomplete保留，新run completed；独立复验通过。这是新任务再执行而非自动旧run重试，全部既定状态保持。

追加[真实第二HTTP消费后host crash](evidence.md#x08-第二真实模型请求完成后宿主-sigkill-与恢复排除2026-10-18)：两个成功结果进入第二HTTP，provider完成B_RECORDER_DONE后、审计缓冲尚未交付sidecar时kill；原85条/双success/单projection receipt保持。Gateway冷重放12事件/SDK unknown，原路径恢复新HTTP仍仅两user、最终107条旧ledger incomplete；独立复验通过，三轮失败保留，全部既定状态保持。

追加[成功投影已保存后的宿主SIGKILL](evidence.md#x08-成功结果投影已保存后宿主-sigkill-与恢复排除2026-10-18)：两domain success/step completed/双结果单receipt均已存，下一prepare输入含两success时kill，原89条无turn/operation terminal。Gateway冷重开interrupted并重放12事件（含两工具success）；原路径resume却跳过旧assistant及投影，真实新HTTP仅两user，最终111条旧ledger incomplete。独立复验通过，手工清理stdio/SSH不算产品释放；X03/X08及五P1/一P2 open/partial/blocked和goal active保持。

追加[部分保存切点的宿主SIGKILL](evidence.md#x08-第一结果保存后宿主-sigkill-与原路径恢复2026-10-18)：真实同批两Bash执行、第一domain success保存后/第二原生保存前kill隔离宿主，86条原历史无projection/terminal，ledger incomplete；原Gateway冷重开running→interrupted、6事件重放/SDK result_unknown。独立原路径resume新HTTP成功但仅两user、旧工具事实未入模型，最终108条旧ledger不变；存活stdio/SSH由探针手工清理单列。独立复验通过，X03/X08及既有五P1/一P2 open/partial/blocked状态保持，goal active。

追加[原路径独立进程resume](evidence.md#x08-部分保存后的原路径独立进程恢复与旧-registry-保留2026-10-18)：原Session/writer/stdio关闭后，三态由新进程在相同storageConfig/transcriptPath公开恢复，未复制JSONL；新turn真实HTTP1/工具0，effects与Registry原文不变。原103/90/92条最终125/112/114条、旧unknown及domain缺失保持，恢复后旧Gateway18/15/15事件仍精确重放；两份独立复验通过。正常关闭非宿主崩溃/未知仲裁，全部partial/blocked/open及goal active保持。

追加[部分保存历史的公开resume](evidence.md#x08-部分保存历史的公开-resume-与旧-unknown-保留2026-10-18)：三态原始103/92/92条精确导入新storage，旧turn均duplicate_turn_start/零HTTP但metadata加1；新turn各真实HTTP1、工具0，错误投影进入新请求。最终125/114/114条正式恢复，两个旧ledger仍unknown、缺失第二domain结果未补；新provider日志已导出关联，独立核验通过。非原路径恢复或旧unknown仲裁，全部partial/blocked/open与goal active保持。

追加[真实双结果第二条保存前拒绝](evidence.md#x08-真实双结果第二条保存前拒绝与-step-屏障2026-10-18)：normal及普通拒绝/typed unknown三态完成，故障两次Bash仅一条domain success、两个错误projection；第二prepare已含错误但实际HTTP仅1，原step拒绝后settlement再失败，ledger result_unknown而Gateway completed/model_error。故障各92条正式恢复、15事件冷重放及独立复验通过，属于注入保存前拒绝而非物理盘故障；沿A-RECORDER-001，全部partial/blocked/open与goal active保持。

追加[真实同批双结果的第二条确认未知](evidence.md#x08-真实同批双结果的第二条保存后确认未知2026-10-18)：真实Qwen一次返回两call、原生Bash各执行一次，两条domain success落盘后注入第二条确认未知，整批两call均变tool_execution_failed并附批内重复失败提示，第二真实HTTP消费两错误。两态各103条正式恢复、18事件Gateway重放/独立进程读取及独立复验通过；首失败批和verifier解析错误留档。沿A-RECORDER-001，非保存前部分写入/物理盘故障，模块partial、X08 blocked、五P1/一P2 open、goal active保持。

追加[原始Gateway历史的native resume](evidence.md#x08-确认未知原始历史的-native-resume-与新请求消费2026-10-18)：精确导入70/71条JSONL，旧turn重试duplicate_turn_start且metadata各加1/HTTP0；新turn真实HTTP各1、工具0，故障错误投影沿原call进入恢复Context和新请求，旧completed不变。最终92/93条正式恢复与独立复核通过，非原路径恢复或旧unknown仲裁，全部既定状态保持。

追加[真实Qwen/Bash的Gateway与独立进程重放](evidence.md#x08-真实-qwenbash-确认未知的-gateway-消费与独立进程重放2026-10-18)：故障组live工具ok=false/tool_execution_failed，durable success仍在、host及Registry completed；两态同run精确重放15事件、HTTP/工具零新增，独立进程不创建Session。SDK get/observe正常，result受E-05影响run_not_found，首失败业务批与完整补跑分别保留；独立复核通过，全部partial/blocked/open及goal active保持。

追加[真实Qwen/Bash保存确认未知](evidence.md#x08-真实-qwenbash-结果保存后确认未知的默认-stdio-传播2026-10-18)：默认source stdio/原生scheduler与storage两态各单副作用、两次HTTP。故障组同call的durable success被投影为tool_execution_failed，真实第二请求消费该错误，host success/operation completed；独立复核通过且三次复核脚本失败留档，业务未重跑。沿A-RECORDER-001补X08/UNI-03反例，模块partial、X08 blocked、五P1/一P2 open、goal active保持。

追加[Session/stdio prepare后unregister](evidence.md#x04-session-stdio-prepare-后撤销-provider-与重新注册2026-10-18)：旧prepared零HTTP明确failed/provider_not_found，原child消费failed估算账、14条含空assistant receipt；register新代后新turn真实成功，最终36条保留原14条不变。旧trace缺attempt/log而新trace完整，分列业务与查询；独立复核通过，原limits措辞修正另存，全部既定状态保持。

追加[旧代清理拒绝传播](evidence.md#x04-session-stdio-旧代清理拒绝的关闭结果传播2026-10-18)：实际Session/stdio旧流结束后old disposer注入拒绝，原retired保留错误，但首次/再次registry.dispose均fulfilled；原业务22条/completed、单receipt与provider/query正常。回调调用不计释放成功，沿C既有退役P1，不新增B问题或升级门禁，独立复核/清理通过。

追加[实际stdio旧流退役屏障](evidence.md#x04-session-stdio-旧流退役与-registry-dispose-返回屏障2026-10-18)：首真实B后replace/registry.dispose返回仅释放new，old retired未完成、Session10条/incomplete/stdio活；新acquire明确拒绝。放行旧流后22条/completed、原child结算/单receipt/provider与trace核对通过。沿用C退役generation P1，非project停机或完整drain，全部既定状态保持。

追加[实际Session/stdio generation替换](evidence.md#x04-session-stdio-prepare-后替换-provider-generation2026-10-18)：原prepare generation1，显式replace/await retired后原prepared不变，却由new/generation2真实发送并success；新turn为2→2对照。两轮43条正式恢复、单文本receipt、原child结算与双producer查询独立核对通过，补C既有generation P2，不称替换验收或registry泄漏，全部既定状态保持。

追加[原生内存writer的dispose后执行](evidence.md#x04-原生内存-writer-下-dispose-后再次真实执行2026-10-18)：原turn取消后14条内存记录可正式核对；同Session新turn启动第二默认stdio/真实HTTP并成功，记录增至36条。证实直接Session停止接纳缺口不只表现为closed writer报错；导出仅审计副本，第二轮未接provider日志sink，不称持久/冷恢复。独立复核与清理通过，全部既定状态保持。

追加[dispose后同Session新提交](evidence.md#x04-dispose-后同-session-新-turn-的接纳与持久拒绝2026-10-18)：新turn先started/setup/turn_started，再agent_transcript_error/closed-writer异常，wire/HTTP增量0、JSONL不变。属于writer阻断而非明确closed admission；原ledger incomplete保持，独立复核及清理通过，不升级任何既定状态。

追加[dispose导出历史冷恢复](evidence.md#x04-dispose-原始历史的公开-resume-与新-turn-对照2026-10-18)：完整原10条导入新临时native storage，公开resume原turn命中duplicate_turn_start、零wire/HTTP但metadata加1；新turn真实HTTP成功/单receipt，最终33条恢复、旧ledger仍incomplete。两次前置探针失败保留，独立reader通过；不是原路径恢复或旧operation结算，全部既定状态保持。

追加[X04真实流在途Session.dispose](evidence.md#x04-真实模型在途-sessiondispose-与持久终态屏障2026-10-18)：首B后dispose返回时submit未结束/child仍活；wire cancelled与成功账单随后到达，但writer已关闭，submit提交被拒，原10条ledger incomplete。原runner失败保留、独立离线验证通过；直接Session入口与Gateway/handle释放分列，六项问题及所有既定状态保持。

追加[X04真实能力协商拒绝](evidence.md#x04-原-server-公告能力不兼容的真实-stdio-拒绝2026-10-18)：原server options分别公告execute disabled/batch-only/plugins1，真实stdio四帧后原client拒绝，factory/execute/模型/HTTP0；三组各6条独立恢复，全部child清理。临时server入口与默认CLI分列，未证明完整激活回滚，全部既定状态保持。

追加[X04启动前拒绝三态](evidence.md#x04-必需模型端口缺失与真实-stdio-身份拒绝2026-10-18)：显式缺失model/execution均在连接前拒绝，真实default stdio身份不符只完成hello；三组execute/模型/HTTP均0，原错误保留为agent_invalid_state/model_error、各6条独立正式恢复。运行时必需端口故障注入不是正常配置路径，未证明结构化激活诊断/完整回滚；全部既定状态保持。

追加[同观察包装的不取消对照](evidence.md#x04-stdio-同观察包装的正常结算与正式恢复对照2026-10-18)：原child settle成功返回同账、完整assistant/receipt与Context0→1成立，22条正式恢复及turn/model/message双producer查询成立。两次探针失败原样保留，第二次仅moduleId投影比较错误，由独立离线复核通过；不称原runner通过或费用冷恢复/来源mapping验收，全部既定状态保持。

追加[stdio取消后的原消费者结算观察](evidence.md#x04-stdio-取消后的原-callmodule-拒绝与-loop-返回2026-10-18)：临时factory委托原实现，确认同preparation宿主成功账单与子进程SidecarAbortError并存，原Loop返回aborted/仅user。14条正式恢复及双producer缺口保持；观察包装与未包装基线分列，六项问题及全部既定状态不变。

追加[默认stdio首delta取消](evidence.md#x04-默认-stdio-首-delta-取消的双-producer-与持久终态2026-10-18)：真实Session/default factory、HTTP200、同IDcancelled账单response、14条正式恢复和双producer查询成立；本次无部分assistant提交，provider仍pending1/完成0、trace不可重建。与直接Loop abort保存B分别登记，不关闭任何问题或升级状态。

追加[X04正式trace消费者](evidence.md#x04-关闭与取消后的正式-trace-消费和-context-收据2026-10-18)：真实close/abort同sink按turn/model/message冷查询均complete但不可重建，明确provider_log_reference_missing；abort单receipt关联Context0→1/原文本，close无mutation。单producer/直接bridge与完整双producer、Session/SDK/生产卸载验收分开，全部既定状态保持。

追加[Loop首delta后return/abort](evidence.md#x04-完整-loop-首-delta-后-return-与-abort-的账单和持久边2026-10-18)：两组真实HTTP200、等待受控cleanup后同ID账单cancelled；return零文本提交/无terminal，abort单receipt保存部分文本并唯一aborted。独立provider日志仅pending2/完成0，失败三轮保留；无Gateway/sidecar或全资源卸载验收，全部既定状态保持。

追加[X04复制prepared消费者](evidence.md#x04-复制-prepared-的-stream-与账单消费者边2026-10-18)：公开host port→原生dispatcher/Router→真实Qwen三态，浅复制物化失败却保留原ID完成HTTP200/重复settle；clone新ID被宿主拒绝且HTTP0。独立日志body核对通过；无默认Loop/sidecar传输或真实超预算验收，B-X04-001及全部既定状态保持。

追加[插件普通子进程资源边界](artifacts/gateway-plugin-descendant.json)：产品dispose后sidecar已退出/project disposed/lease0，但同一插件子进程仍活、PPID1且端口可连接；最后由探针人工清理。插件直接Node spawn未走产品资源Port，不推广为内置工具/执行provider缺陷；详见[evidence](evidence.md#sidecar-退出后的插件普通子进程与人工清理边界2026-10-18)。六项问题及全部既定状态保持。

追加[忽略SIGTERM后的SIGKILL升级](artifacts/gateway-plugin-ignored-term.json)：cancelled final后默认等待5000ms发送SIGTERM，插件处理后端口/child仍活，再5002ms生产连接SIGKILL；原cancelled/8条恢复保持，无instance dispose。E-04及完整drain限制保留，详见[evidence](evidence.md#忽略-sigterm-后默认-stdio-升级-sigkill2026-10-18)，全部既定状态不变。

追加[create不返回的默认stdio关闭](artifacts/gateway-plugin-withheld-create.json)：合法cancelled final后stdin关闭，5000ms后生产连接发送SIGTERM、端口随进程退出关闭；没有迟到实例returned/dispose，不能称插件正常清理。8条正式恢复accepted、E-04拒绝仍保留，详见[evidence](evidence.md#create-持续不返回时的默认-stdio-终止边界2026-10-18)。全部既定状态保持。

追加[初始化中dispose与真实listener清理](artifacts/gateway-plugin-late-dispose.json)：实际Gateway/default stdio取消挂起create，放行后迟到实例单dispose/零hook、端口关闭；回调project disposed/lease0/stdio已退出但submit未完，8条恢复accepted。E-04维护拒绝仍被显式监听，不作默认存活/全树drain通过；首轮取证错误保留，详见[evidence](evidence.md#完整-gateway-初始化中-dispose-与迟到实例真实-listener-释放2026-10-18)。B-M07-001及所有既定状态保持。

追加[正式SDK实际发起运行](artifacts/gateway-plugin-sdk-start.json)：factory版本拒绝后，handle四事件/failed与持久五事件/completed/model_error、ledger unknown并存；同SDK精确重试零执行零写，旧unknown保持。runs.result仍run_not_found；输入与控制连接顺序两失败轮分别保留，详见[evidence](evidence.md#正式-sdk-发起运行后的-unknown-消费与精确重试2026-10-18)。不新增B ID或改变既定状态。

追加[插件升级状态拒绝实测](artifacts/gateway-plugin-state-upgrade.json)：同Gateway新stdio的v2收到v1状态后拒绝，合法failed terminal携空pluginState，下一run以空state成功/count1。不同于factory无有效result导致unknown；未执行迁移或保留旧缓存供下一run恢复。详见[evidence](evidence.md#插件升级拒绝旧状态后的缓存替换2026-10-18)，启动前探针失败另留档，六项问题及既定状态保持。

追加[插件计数状态实测](artifacts/gateway-plugin-state-reopen.json)：同Gateway两次独立stdio的create/state与wire证明count1→2，冷Gateway新进程create(state)=null、count回到1；三轮业务都success，不能由snapshot marker或success证明持久恢复/迁移。详见[evidence](evidence.md#插件状态同-gateway-续传与冷重开重置2026-10-18)，沿用M07/UNI-07未通过条件，六项问题及全部既定状态不变。

追加[三场景正式SDK冷查询](artifacts/gateway-plugin-sdk-reopen.json)：真实SDK/WebSocket的runs.get/observe保留同源旧completed/model_error及事件，新run completed；runs.result对旧/新都run_not_found，沿用E-05 scope丢失。查询零执行零写，原ledger仍unknown，不把查询错误当unknown正确交付。详见[evidence](evidence.md#三场景冷重开的正式-sdk-查询边2026-10-18)，全部既定状态保持。

追加[三场景独立Gateway冷重开](artifacts/gateway-plugin-cold-reopen.json)：版本漂移/entry缺失/accepted SIGKILL后，关闭原Gateway再启新进程；旧run查询/精确重放零transport/marker/JSONL新增，新run各18→27条并成功，原unknown保持。原宿主等待child、HTTP tripwire仍在，不能称整宿主死亡恢复；首轮marker断言失败保留，详见[evidence](evidence.md#插件失败与-sigkill-的独立-gateway-冷重开2026-10-18)。全部状态不变。

追加[accepted后真实SIGKILL对照](artifacts/gateway-plugin-accepted-kill.json)：完整Gateway/default stdio收到accepted后，仅终止探针创建的首child；实际EOF/exit signal=SIGKILL、原operation无final，host unknown/lastAppliedSequence=-1、Gateway model_error。与factory failed final后正常exit0分开；新binding成功及旧run零执行重放都未结算旧unknown，详见[evidence](evidence.md#完整-gateway-accepted-后真实-stdio-sigkill-对照2026-10-18)。所有既定状态保持。

追加[原sidecar实时status](artifacts/gateway-plugin-drift-status.json)：两态failed final后用原requestId主动诊断，server snapshot为failed/cancelRequested=false，host仍unknown、Gateway model_error。两次响应均先于默认stdin关闭，未触发探针延后关闭；该查询不是默认host reconciliation，新binding成功仍不结算旧unknown。详见[evidence](evidence.md#插件漂移原-sidecar-status-与宿主-ledger-共同核对2026-10-18)，全部状态保持。

插件漂移追加[实际stdio wire旁录](artifacts/gateway-plugin-drift-wire.json)：两态均同request/stream收到`agent.execute.failed`且payload只有error，随后才由宿主关闭stdin、child exit0；宿主仍unknown/TRANSPORT_INTERRUPTED、Gateway model_error。原先未捕获wire的缺口在本批补上，原批限制保留；没有查询原sidecar实时status，新binding成功不结算旧unknown。两次探针断言字段错误失败保留，详见[evidence](evidence.md#插件漂移-failed-final-的实际-stdio-wire2026-10-18)。全部既定状态不变。

新增[双方符号与共同复验矩阵](joint-verification.md)：X02/X03/X04/X08/X09、factory final/真实断连、四场景及 UNI-01–08 均列出同身份输入、双方职责与联合断言。本次为接线核对和证据整理，无新增运行通过项；模块 partial、X08 blocked、五 P1/一 P2 open，实际 goal active。

X09真实TCP sidecar/远端Qwen复验补 `B_HOST_STEER=1`：host在Steer receipt写入、响应发送前SIGKILL；receipt唯一可查，旧operation/turn_result未结算，原生Session旧turn `duplicate_turn_start`，新turn真实HTTP均不含原Steer。详见[evidence](evidence.md#x09-真实-tcp-sidecar-宿主崩溃后的-steer-保存与原生-session-admission2026-10-18)。这组补强跨重启/原turn admission，不关闭B-X09-001或升级任何partial/blocked状态。

X09 replacement 交叉复验进一步在同一真实 TCP sidecar 中观测 Context/mailbox：Steer 已 durable save 并 claim，原 sidecar 在响应发送前替换，Context 没有 Steer apply，mailbox close 的 discard 被 `invalid_inbox_mutation` 拒绝，旧 operation 为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`；新 instance 的真实新 turn 只把已保存 Steer 带入一次 HTTP。详见[evidence](evidence.md#x09-steer-保存后-sidecar-replacement-的-contextmailbox-交叉复验2026-10-18)。这补足 replacement 与内部投影的边界，不关闭 B-X09-001 或旧 operation/跨 owner 共同验收。

当前 C/D 联合合同复跑为 18 passed、8 failed：C 的权限/工具/工作区/Steer 16 项与 D dispatcher drain 2 项通过，D unknown/fail-closed 8 项仍因 `Missing expected rejection` 失败。该结果保留跨组 unknown 缺口，不升级模块状态，不关闭 X08 或任何 B P1/P2；完整命令和当前进程结果见[evidence](evidence.md#cd-联合合同测试当前复跑2026-10-18)。

持久 unknown 双入口复跑为 `2 passed / 0 failed`：accepted EOF + reconciler error 写宿主 `agent_invalid_state` 但独立恢复仍是 `result_unknown`；explicit unknown final 则调用方抛 `AGENT_LOOP_RESULT_UNKNOWN`，两者均保留原 operation identity。该批次只补 D fixture 的 JSONL/reader 边界，不等价于真实 sidecar、工具结果或跨 owner reconciliation，也不改变六项问题和既有门禁状态。详见[evidence](evidence.md#持久-result_unknown-双入口复跑2026-10-18)。

权限拒绝与 sidecar replacement 交叉复验补足一条真实 scheduler/TCP 边：deny 只执行一次且无文件副作用，deny fact 已持久化；replacement 在 projection 前发生，旧 operation 为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`，独立 retry fail-closed，新 scope 可无工具成功。该批次不把缺失 projected tool message 当权限事实丢失，也不关闭 B-X08-001/B-M16-001、四场景共同验收或六项问题。详见[evidence](evidence.md#权限拒绝与-sidecar-replacement-交叉复验2026-10-18)。

内置 `write_file` replacement 交叉复验进一步确认：NodeFs 文件实际只写一次，workspace allow 审计和 durable success fact 已保存，但 replacement 发生在 M16 projected message 前，旧 operation 仍 `result_unknown`，retry 不执行，新 scope 成功。该结果补足内置工具的替换边，不关闭 B-X08-001、旧 operation settlement 或共同验收。详见[evidence](evidence.md#内置-write_file-与-sidecar-replacement-交叉复验2026-10-18)。

同一内置工具链接入原生 project storage 和高层 `resumeAgentSession` 后，旧 turn 先 `duplicate_turn_start`，第一次新 turn 在未配对 call 处保存一次错误补偿，第二次新 turn 才真实 HTTP 成功并携带 `[result truncated]`；NodeFs 文件仍只写一次，旧 operation 继续 unknown。该结果补足 X08 的跨重启 admission/receipt 边，不把新 turn 成功或补偿 receipt 当旧 operation settlement。详见[evidence](evidence.md#内置-write_file-replacement-的原生-storage--高层-resume2026-10-18)。

同命令加 `B_HOST_LIVE_OWNER=1` 在原宿主仍暂停于 `persist_steer` 响应发送前时启动第二个 `resumeAgentSession` owner：原turn命中 `duplicate_turn_start`，execute/prepare/真实HTTP均为0，仅追加一条 `session_metadata`；第二 owner 读取到唯一 durable Steer、无新增 inbox mutation、重放 domain inbox 为空。该跨owner边界仍是局部证据，不关闭B-X09-001或共同验收门禁。

同一 `B_HOST_LIVE_OWNER=1` 复跑工具模式也通过：原宿主/真实 TCP sidecar/远端 Qwen 的 execute、工具和 provider HTTP 各1次，文件副作用仅写入一行 `B_HOST_ONCE\n`，持久 JSONL 中唯一 `tool_result` 的 tool call 为 `chatcmpl-tool-a660594008b72510`。原宿主暂停期间第二 owner 只追加一条 `session_metadata`（entries `66→67`），原turn仍 `duplicate_turn_start`，execute/prepare/HTTP/工具调用均0；无新增 inbox mutation，domain inbox为空。随后 old/new/new_again recovery 均通过且不重复工具副作用，原 operation 仍 `incomplete`。这是 X08/X09 的本地跨owner admission 与 durable-fact 证据，不证明旧 operation 结算、迟到 response/mailbox 收敛、工具交付或完整共同验收，故不关闭 B-X08-001/B-X09-001。

当前环境再次复跑工具模式：原工具调用 `chatcmpl-tool-9a0ad0573024168f` 唯一写入 `tool_result`，live owner 在 entries `67→68` 只追加 metadata 并命中 `duplicate_turn_start`；old/new/new_again recovery 为 `68→69→89→109`，没有重复工具副作用。该批次与上次 `66→67` 结果并列保留，未把高层 warning 或新 turn success 解释为旧 operation settlement。

Steer 正常对照另以 `B_PROCESS_MODES=steer B_STEER_CONTEXT_PROBE=1 B_STEER_NO_CANCEL_BASELINE=1` 通过：唯一 Steer receipt/entry 为 seq20、Context revision `1→2`，mailbox `claim→ack→close` 正常收敛，最终 revision3/messages4/steers1，pending `set→get→delete`，replay pairing accepted；这是取消组的正常局部基线，不关闭 B-X09-001 或完整 Gateway/生产共同验收。

X09完整Gateway保存后在途host SIGKILL补78520/exit0：唯一原receipt可查，但旧turn无result/ledger incomplete；独立恢复run interrupted，只重放12展示事件/模型日志0，服务端final result_unknown不进client事件迭代。新turn实际HTTP精确replay但Steer正文0，旧facts/query/receipt/字节前缀保持；stdio宿主死后5秒仍活，由探针清理。详见[evidence](evidence.md#x09-完整-gateway-steer-保存后宿主崩溃2026-10-18)。这与保存后取消并写error的恢复正文一次分别登记，不关闭B-X09-001或升级任何状态。

X09完整Gateway补保存后主动dispose两组：59240在resolve回调首次await前测得project disposed/lease0、已观察stdio退出；23918只在回调await后采样。保持连接的client收到全部15事件，原receipt保存但旧operation cancelled/宿主error、applied/unapplied0。独立恢复只精确重放旧失败，新turnHTTP精确replay并含Steer一次；资源释放不结算旧交付，B-X09-001及全部状态保持。详见[evidence](evidence.md#x09-完整-gateway-steer-保存后主动-dispose2026-10-18)。

完整local Gateway X09补公开steerTurn保存后真实WebSocket断连及正常对照：断连原receipt唯一保存，operation cancelled/宿主error而Gateway completed(model_error)，applied/unapplied0；正常单applied/success。重连及独立Gateway完整重放原15/25事件、日志模型0，新turn实际HTTP精确replay并含Steer一次，旧事实保持。本轮不含在途host崩溃或直接Context测量，详见[evidence](evidence.md#x09-完整-local-gateway-steer-保存后真实断连与重启2026-10-18)；B-X09-001及所有partial/blocked/open保持。

X09独立sidecar原pending/Context/mailbox三态直接观测：保存后取消的保留连接组原pending删除后迟到receipt同键get=false，Context含原input/assistant两消息、不含Steer；丢响应重连组同样无Steer apply/ack，close原discard被invalid_inbox_mutation拒绝。无取消对照原receipt关联单apply/revision1→2及ack=true。两取消组独立child真实新turn均带原Steer一次，旧cancelled operation/宿主error和唯一receipt保持；这是完整replay新turn，不是旧operation恢复。三次探针失败与完整通过分别见[evidence](evidence.md#x09-保存后取消的-pendingcontext-与-mailbox-直接观测2026-10-18)，B-X09-001及全部既定partial/blocked/open保持。

审核范围：M05–M08、M10–M11、M16；跨模块边重点为 X02、X03、X04、X08、X09，并只读核对相关 M14/M15/M12/M04 调用侧。覆盖 Context、Loop 编排、Loop 插件/策略、压缩、Steer mailbox/交付、请求构建/规范化、工具结果投影与配对。

实际 worktree：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。用户指定基线提交为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`；本轮启动时实际 `HEAD` 同为该提交，分支为 `standalone_alpha1_clean_1009`。启动时已有大量 staged/unstaged 和未跟踪代码、测试、协议文档改动，均保留；完整范围见 [evidence.md](evidence.md)。本轮未执行 reset、clean、commit、push 或部署，未修改生产代码和测试，仅写本目录审核文档及复跑说明。

权威依据按 `module-entity-contract.zh.md` 索引读取，并结合 `module-responsibilities-review.zh.md`、`agent-runtime-contract.zh.md`、`lifecycle-units.zh.md`、`agent-runtime-migration.zh.md`、`agent-runtime-internals.zh.md`、通信 SOP/v2 schema、AgentLoop development SOP、extension/session/sandbox/SDK/ACP 合同。目标合同和当前实现能力分开记录；旧 AR 原始记录未定位，不伪造恢复；既有 MC/TRACK/SEP/CG/CONTRACT 只引用原 ID。

结论：本组未达到验收通过。历史聚焦测试123/123、扩展108/108、fixture stdio/TCP子进程2/2分别保留。真实provider/独立sidecar追加、Steer断线/替换、真实summary SIGKILL、同sink查询及X02完整Loop/宿主故障有局部证据。内置write_file取消有B-X08-001两补偿/零结果；Steer保存后取消/替换有B-X09-001；auto迟到summary丢弃后pending compaction阻断宿主终态有B-X03-001。原B-M16-001/B-M07-001及新增三项均P1/open；默认sidecar Loop预算物化的prepared绑定失败新增B-X04-001/P2 open，共六项。真实provider opaque来源对照复现C既有P1，complete trace不等于来源可重建或预算物化成功。D原Linux产物overall=FAIL（62PASS/2FAIL/3NOT_RUN/1N/A）。unknown、取消/并发/generation、业务drain、共同验收与部署仍未通过，goal active。

X03最新恢复补证：迟到auto summary取消后原child仍turn_has_pending_compaction/exit1。独立resume重试原auto-pressure在模型prepare/HTTP前抛duplicate_turn_start，但先发session_started并追加一条session_metadata，不能称零写入；随后新turn实际HTTP精确匹配原history/旧input/新input且成功，旧compaction仍started1/终态0、旧turn_result0。只补跨重启、UNI-03/05/06/07/08局部证据，不关闭B-X03-001；两次失败及加强复跑见[evidence](evidence.md#x03-迟到-auto-summary-失败后的原-id-重试与旧-bracket2026-10-18)。

完整Gateway补默认minimal/显式legacy小窗口WebSocket对照：minimal普通模型首delta断连，没有压缩事实；legacy真实summary首delta断连，正常signal及仅省略底层provider signal两态均有匹配compaction_failed/唯一aborted/零boundary。原宿主及独立Gateway同请求完整重放持久终态、日志/模型0；恢复HTTP精确匹配原history/input。Router独立取消检查仍保留，省略signal组没有迟到summary完成证据，不能关闭native worker中的B-X03-001。相同无tools模型控制及原工具配置运行分别登记于[evidence](evidence.md#gateway-minimallegacy-压缩配置与真实-websocket-断连2026-10-18)，全部M/UNI/X状态不升级。

完整Gateway另在真实auto summary首delta、Router交付前SIGKILL宿主：原JSONL26条仅compaction started/operation accepted，恢复run interrupted，同请求只重放3启动/压缩开始事件，日志/模型0；新turn真实HTTP精确匹配旧history/input加新input且成功，但旧bracket无终态/ledger仍incomplete。加强组完整record/events、原字节前缀与新turn后旧查询均核对；服务端final/result_unknown未被原client push为事件。stdio5秒存活后由探针清理，不作自动排空，详见[evidence](evidence.md#x03-完整-gateway-auto-summary-首-delta-宿主崩溃2026-10-18)。X03及既有P1保持未验收。

完整Gateway主动卸载另补auto summary真实首delta的local.dispose：正常signal及仅省略底层provider signal两态，返回点均匹配compaction_failed/session_shutdown、operation cancelled、唯一aborted/零boundary，已观察stdio退出、project disposed/lease0。保持连接的client实际收到5事件；同请求重连/独立恢复仅重放，日志/模型0。加强组核对跨进程完整record/events/原日志及新turn后旧查询、原字节前缀不变，恢复HTTP精确使用旧history/input。首轮误沿用断连6事件断言失败单独保留，详见[evidence](evidence.md#x03-完整-gateway-auto-summary-主动-dispose2026-10-18)。Router仍检查取消，不能关闭B-X03-001；四场景主动卸载及UNI-03/05/06/07/08仅增局部证据，状态不升级。

完整Gateway再补auto snapshot保存后、writer返回前挂起并SIGKILL：原boundary/运行时receipt可独立恢复查询，实际新HTTP精确采用三条snapshot加input；旧run interrupted/只回放原5展示事件、旧compaction无终态/ledger incomplete。两次未restore的探针查询失败及修正加强组分别保留，见[evidence](evidence.md#x03-完整-gateway-auto-snapshot-保存后宿主崩溃2026-10-18)。补X03、替换/运行断连及UNI-03/05/06/07/08局部证据；保存后挂起注入、显式文本控制及未完成旧操作仍分别标明，不升级模块/跨边状态或关闭既有问题。

完整Gateway auto snapshot保存后另补真实WebSocket断连：writer正常返回，单boundary/原receipt保留、compaction completed，而原turn唯一aborted；原client收到5事件，重连及独立Gateway同请求完整重放7事件、日志/模型0。恢复实际HTTP精确snapshot加input，旧query/字节前缀不变。首轮用已断开RemoteGateway查询的探针失败单列，见[evidence](evidence.md#x03-完整-gateway-auto-snapshot-保存后真实断连2026-10-18)。与首delta取消零boundary和保存后SIGKILL旧bracket未结算分别登记，不据aborted推导“未保存压缩”，也不关闭原P1或升级X03/UNI状态。

完整Gateway auto snapshot保存后主动dispose另有79839/exit0对照：原writer正常返回，单boundary/receipt保留、compaction completed、operation cancelled及唯一aborted同时成立；保持连接的client实际收到全部7事件，返回点project disposed/lease0且已观察stdio退出。新binding及独立Gateway完整重放原7事件、日志/模型0，恢复HTTP精确三条snapshot加input，旧query/字节前缀不变。详见[evidence](evidence.md#x03-完整-gateway-auto-snapshot-保存后主动-dispose2026-10-18)。与保存后socket断连的project active/lease1、保存后SIGKILL的旧bracket incomplete分别登记；四场景主动卸载及UNI-03/05/06/07/08仅增局部证据，全部状态保持。

上述保存后dispose加强78147/exit0另在重连/独立恢复/新turn后三处直接ledger.recover为terminal/cancelled/aborted；但resolution仍17条旧history/input，Transcript snapshot3及新HTTP精确采用snapshot分别成立。后续65486/exit0直接runtime factory/真实默认stdio握手消费该ledger，只发hello/capabilities、零execute/模型工具调用，输入snapshot3却返回旧terminal17及aborted、日志不变、已观察stdio退出。此入口绕过Session admission，尚未运行高层同operation恢复或观察取消后的sidecar Context；不以ledger终态替代Context投影/共同验收，详见[evidence](evidence.md#x03-保存后-dispose-的-ledger-runtime-消费2026-10-18)。

保存后dispose的原生Session重试另补55610/exit0：第三独立child对同一真实JSONL调用resumeAgentSession，再按原turn/run/operation提交，抛duplicate_turn_start；先发session_started、追加一条metadata（57→58），runtime run/连接/模型工具0，原字节前缀、snapshot/receipt及cancelled/aborted保留、restore58通过。Gateway去重、直接runtime ledger消费、Session admission三入口分别取证，详见[evidence](evidence.md#x03-保存后-dispose-的原生-session-重试2026-10-18)。此为拒绝分支证据，不称Session重放旧terminal成功；Context投影/共同验收仍缺，原状态保持。

同一恢复Session继续使用补90633/exit0：旧turn拒绝/metadata57→58后不dispose，随后新turn真实stdio/execute1、prepare1、HTTP200一次、单success，日志58→78/正式restore通过；实际6消息精确当前replay加input，包含前一Gateway恢复turn的成功内容，不能简化成snapshot3加input。旧前缀/receipt及cancelled/aborted保持，stdio退出；详见[evidence](evidence.md#x03-原生-session-拒绝旧-turn-后同实例续跑2026-10-18)。只补高层新turn可用，不关闭原turn重放/Context投影、X03或共同验收。

保存后dispose的子进程Context新增直接观测50697/exit0：临时factory包原ContextStore/Loop且调用原实现，实际compact validate1/apply0；Loop返回aborted/17消息，唯一Context revision0/17消息/零mutation receipt。宿主同时保留snapshot3、原receipt及completed bracket，独立恢复HTTP精确snapshot3加input。详见[evidence](evidence.md#x03-保存后-dispose-的-sidecar-context-观测2026-10-18)。这解释所测旧ledger17与持久snapshot3的差异；同步观测影响时序、未测所有取消顺序或同探针无取消正对照，不升级X03/UNI或关闭问题。

同Context观测无取消对照85734/exit0：原factory/default stdio真实summary后单compact apply、revision1、snapshot3逐项相等，唯一mutation receipt精确关联宿主commit receipt；相同包装并非始终无法观测apply。原turn error/prompt_too_long、Gateway completed仅为流终止，未称任务成功/预算满足；该组只正式restore34，无跨重启业务组。详见[evidence](evidence.md#x03-context-观测无取消正对照2026-10-18)。与50697取消组分别登记，真实summary内容未冻结，不升级状态。

保存后dispose新增98001/exit0的子进程commit调用时间线：validate→commit-call→session_shutdown→SidecarAbortError→Loop aborted，未出现commit-return/apply；commitOperationId与磁盘boundary receipt精确对应。Context仍revision0/17消息/receipt0，宿主snapshot3/completed及恢复HTTP snapshot3加input分别成立。时间线/身份为保留完整输出上的追加断言，基础Context断言在原运行执行；详见[evidence](evidence.md#x03-保存后-dispose-的-commit-调用取消时间线2026-10-18)。尚无宿主响应发送/接收时点证据，不称响应丢弃，全部验收状态保持。

随后27864/exit0追加原stdin旁路观测：wire-cancel→signal-abort→commit-reject→Loop aborted返回→成功wire-commit-response，响应receiptId/operationId与宿主唯一boundary相等。时间线基础断言本次实跑通过，WIRE顺序/receipt另在完整输出追加断言；详见[evidence](evidence.md#x03-取消后-commit-响应到达-sidecar-stdin2026-10-18)。已补该组接收侧到达时点，未直接观测server内部pending-map处理，不把响应到达当Context apply、旧turn成功或共同验收；状态保持。

81632/exit0再补原server pending Map直接观测：commit pending-set→取消delete true→调用拒绝/Loop aborted→同键成功响应到达→response分支get false，原请求messageId精确等于响应inReplyTo，receipt对应实际已保存boundary。全部TIMELINE/WIRE/PENDING断言本次实跑执行，Context仍rev0/17/receipt0，跨重启HTTP精确snapshot3加input；详见[evidence](evidence.md#x03-取消后-pending-删除与迟到响应查询2026-10-18)。所测无pending响应处理已有直接证据，不推广其他调度或关闭B-X03-001迟到无boundary/pending反例；所有状态保持。

相同wire/pending包装无取消对照72045/exit0：成功响应命中pending/get true，再delete true、commit-return、单次apply/revision1，receipt精确关联宿主boundary及Context mutation。原turn仍error/prompt_too_long，Gateway completed仅表示终止，restore34通过，无本组跨重启业务。首轮23783 stdout截断单独保留；详见[evidence](evidence.md#x03-wirepending-同探针无取消对照2026-10-18)。与81632已保存后取消组分别取证，不关闭原问题或升级任何验收状态。

无取消组自身跨重启另有56456/exit0：原pending命中/删除、receipt返回和单apply通过；独立Gateway完整重放原10个失败事件，日志/模型0，新turn真实HTTP精确snapshot3加input、34→58/restore58通过，旧query/receipt/failed-error ledger及原字节前缀不变。详见[evidence](evidence.md#x03-无取消正对照的独立-gateway-恢复2026-10-18)。原prompt_too_long失败保持；不将此覆盖追溯给72045，也不当成在途崩溃或跨owner共同验收。

保存后真实socket断连新增75566/exit0同探针证据：wire-cancel/aborted→pending delete true→调用拒绝/Loop aborted→成功receipt response同键get false，Context rev0/17/receipt0；project仍active/lease1、stdio退出。原client5/持久7，重连与独立恢复完整重放，ledger cancelled/aborted/messages17、新HTTP精确snapshot3加input，旧事实不变。首轮68056固定5事件预期遇实际6而失败单列，详见[evidence](evidence.md#x03-保存后真实断连的-wirepending-context-观测2026-10-18)。不把回合取消当Gateway卸载，不关闭原问题或升级状态。

## 四类拔除场景

按权威合同分别核对启动缺失、运行断连、主动卸载和替换；当前记录的是实现责任与证据状态，不是把所有场景归并为 `disabled`。

| 场景 | B 组实际责任与当前行为 | 结果/缺口 |
| --- | --- | --- |
| 启动缺失/初始化失败 | M07 loader/assembly 在 plugin identity、apiVersion、依赖排序和 create 失败时拒绝 runtime；M10/M11/M16 的必需 host/port 缺失由调用侧抛错，安全/执行能力不由 B 静默换宿主。 | 独立sidecar缺能力在execute前拒绝；真实磁盘插件缺失/host版本不匹配在import前拒绝、非法export在create前拒绝，另有create中途回滚/迟到dispose。完整required/optional/safety manifest仍未验收。 |
| 运行中断连 | 显式协商streaming/resume/ack/receipts后，独立sidecar追加/Steer保存响应可缓存复用；默认scheduler自定义工具allow/deny、内置write_file正常/断线均有局部证据。额外原对象public-port物化调用也可单执行重放。实际WebSocket在真实manual summary首delta关闭client，正常/忽略signal两态均保存aborted、零replacement，跨宿主恢复精确采用原history。保存成功后首个结果帧前terminate则client事件0，磁盘success及snapshot仍保留并跨重启恢复。 普通turn真实WebSocket首delta断连两态均保存cancelled operation/唯一aborted；重连及独立恢复同请求重放原终态、日志/模型0。stdio退出但project仍active/lease1；迟到组client收到4启动事件、无完成事件，不是整个Gateway卸载或交付ack。 普通turn成功完成帧send前断连另有对照：原success保留，重连/跨重启同请求重放completed、完整record/events不变且日志/模型0。 | 默认CLI仍无resume，默认Loop预算物化另有B-X04-001绑定失败，额外调用不修复它。断连manual的run查询为空，重连同runId拒绝而不重放原终态；不与auto迟到pending混同。内置write_file取消有B-X08-001，Steer保存后取消/替换有B-X09-001；unknown、权限交互/撤销、nsjail及共同验收未关闭。 |
| 主动卸载 | TCP listener关闭仍active1/settled0、重开仍pending；后续cancel/deadline才使Loop退出。旧hook超时drained=false，M07无hook重入错误接受。真实summary中handle.dispose/Router.shutdown等待维护；完整local.dispose两态有manual aborted/零boundary、project disposed/lease0。普通turn另在真实provider delta中dispose：返回点operation cancelled/turn aborted、已观察stdio PID退出、project disposed/lease0；独立恢复完全相同请求重放原aborted且日志/模型0。provider registry仍漏等退役旧流。 | manual与普通turn路径分别取证；普通流新turn真实HTTP匹配原history及已保存input。未涉及工具/子运行/MCP/权限等待，不代表全部资源树、网络ack或retiring provider排空。sidecar旧unknown/零模型结果、B-M07-001、C既有retiring generation P1和完整释放门禁仍在。dispose步骤warn后继续，不能只看Promise返回。 |
| 替换实现 | sidecar SIGKILL新instance不接旧stream，高层恢复保留unknown/错误补偿缺口；manual保存后SIGKILL可恢复snapshot而旧维护无终态。直接Router维护中替换有stale writer重复20/21。完整local公开提交维护中SESSION_BUSY、结束后正常重建/续跑，但同runId /compact在SDK重建后再次保存boundary、结果receipt冲突，正式restore及独立Gateway均duplicate_turn_start；序号相同也未保留domain去重。provider prepare后热换、磁盘插件同路径旧ESM缓存仍在。 普通模型首delta宿主SIGKILL后原run interrupted、同请求仅回放4启动事件且无模型/日志增量；新turn成功不结算旧incomplete。stdio在宿主退出5秒后仍存活、由探针清理。 三宿主顺序对照中，先启动的第二Gateway在owner死亡后仍running；第三Gateway启动标interrupted后，第二Gateway无需重启即可读回更新，旧ledger仍incomplete。 另有显式无工具schema长窗对照：stdio在宿主死亡后PPID1/STAT S持续至50秒，约53.7秒自行消失且未手工清理，退出原因未捕获；旧operation仍incomplete。 | 沿用A-RESTORE-003/A-PERSIST-001，不新建B ID。未重试的公开正常路径与公开重试反例并存，不把直接Router序号反例泛化，也不以正常writer游标关闭domain恢复缺口。维护中其他热变更/并发重建、unknown核对、部署generation及共同验收仍缺。 |

主动卸载行新增auto summary对照：首delta local.dispose正常signal/省略底层signal两态均在返回点保存单failed/aborted、零boundary并释放已观察stdio与project租约；client收到5事件，跨重启原请求只重放。保存后dispose的79839/78147则单boundary/receipt及compaction completed保留、turn aborted，client与跨重启均7事件、project disposed/lease0及stdio退出；加强ledger终态cancelled，新HTTP精确snapshot3加input。运行断连行的保存后socket断连21927为client5/持久7及project active/lease1；替换行的保存后SIGKILL74519则旧bracket/ledger incomplete。上述均是有明确时点的局部证据，不改变各行未验收项、B-X03-001或全部资源树门禁。

X03当前四场景补充矩阵（保留上表其他模块/资源缺口）：

| 场景 | 已执行的具体证据 | 仍未证明 |
| --- | --- | --- |
| 启动缺失/初始化失败 | 独立sidecar握手缺能力在execute前拒绝；与恢复Session重复turn在admission拒绝分开 | manifest完整组合、M07重入/失败回滚共同验收 |
| 运行断连 | 21927保存后真实socket断连：client5/持久7，单boundary/receipt、compaction completed与turn aborted并存；75566另直接观测pending取消删除、迟到成功响应同键get false、Context rev0/17/receipt0。两组跨重启HTTP精确snapshot3加input；75566 ledger cancelled/aborted/messages17，project active/lease1 | 客户端ack、所有断连时点、unknown权威结算；68056固定client5预期遇实际6的探针失败另列 |
| 主动卸载 | 81632保存后dispose：原pending键取消delete true，迟到成功receipt响应到达后同键get false；Context rev0/17/receipt0，宿主snapshot3、project disposed/lease0及已观察stdio退出 | 完整工具/权限/子运行/MCP资源树、全部调度、B-X03-001未保存迟到候选收敛 |
| 替换实现/跨重启 | 74519保存后在途SIGKILL：snapshot/receipt恢复但旧ledger incomplete；90633原生Session旧turn拒绝后同实例新turn成功，81632独立Gateway新HTTP精确snapshot3加input | 旧turn在高层恢复交付、旧incomplete结算、生产generation共同验收 |

## UNI-01–UNI-08 复用登记

逐机制owner/Port、production与审计装配、本地字段/写点、scope/失效及查询来源见[机制复用表](mechanism-reuse.md)。该表补合同要求的逐机制登记，字段齐备不改变下列partial/pending状态。

此表按 `module-entity-contract.zh.md` 的统一门禁登记 B 组真实复用和未证明项。`partial`/`blocked` 不得升级为通过。

| 门禁 | B 组复用事实 | 状态/证据 |
| --- | --- | --- |
| UNI-01 机制归属 | M05 `ContextStore` 写 Context；M07 只产出 effect；M08 通过 M04 persistence commit 后由 M05 apply；M10 mailbox/host callback 负责 steer 保存与交付；M11 固定 canonical request；M16 负责 tool pairing/projection；M14 scheduler/provider 执行事实不在 B。 | partial；覆盖表和 X02/X03/X04/X08/X09 已列 owner，跨组共同调用未验收。 |
| UNI-02 统一追踪 | loop/plugin/sidecar使用RuntimeObservation/correlation；sidecar可replay；Context/receipt仍为领域事实来源。 | partial；双producer独立query有局部证据，但取消配对失败、SIGKILL缺producer end、opaque来源不足仍可能complete。不能单凭查询标记验收。 |
| UNI-03 单一写入与提交 | `ContextStore.apply`、host persistence receipt、`SteerMailbox.record`、M16 projection各有入口。sidecar错误补偿与原domain成功并存；直接Router维护中重建有重复sequence。完整local普通公开重建正常，但重建后同runId /compact新增第二boundary、结果冲突，序号单调仍duplicate_turn_start。普通turn主动关闭的原aborted/receipt在独立恢复保留，同请求重试仅重放、日志/模型0。 普通turn成功完成帧send前断连另有对照：原success保留，重连/跨重启同请求重放completed、完整record/events不变且日志/模型0。 | partial；沿用A-RESTORE-003/A-PERSIST-001，公开正常对照不关闭domain重置反例。B-M16-001、B-X08-001与A-RECORDER-001均未关闭；局部单次提交/重放不证明全部恢复及旧未知事实结算。 |
| UNI-04 装配与实例 | `createLoopComposition`/`assembleLoopPlugins`为Loop composition root，transport注入host/sidecar。默认scope及自定义工具已有复验；完整createLocalGateway经公开SDK配置提交执行原registry/factory/runtime bundle正常重建，跨进程新旧writer/HTTP历史匹配。 | partial；B-M07-001重入/失败重试及旧create漏清理、B-X04-001 prepared绑定与B-X08-001取消仍在。维护中实际替换/其他热变更、scope复用与跨owner门禁未关闭。 |
| UNI-05 身份与因果 | 显式 resume 的实际追加/Steer 保留 run/operation/request/stream/binding；SIGKILL 替换与独立恢复拒绝旧 execute；高层resume原turn在admission前拒绝，新turn不结算旧unknown。真实 Gateway 重启查询不重发 provider。原生provider/Router真实HTTP区分prepare后替换与已开始流替换。 普通WebSocket断连后新binding及独立恢复同请求重放原aborted记录/5事件，无日志或模型增量。 完整local宿主SIGKILL后同请求被registry去重，原operation仍incomplete；新turn成功未改写旧身份或终态。 | partial；C既有prepared generation热换已真实复现，旧 operation 未结算，迟到/补偿、取消和部署 generation 未共同验收。 |
| UNI-06 查询与兼容 | host adapters 仅映射 Module Protocol payload；Context snapshot、receipt、operation ledger 分别回到各自 owner，未以 telemetry 代替查询。 普通WebSocket断连的原RemoteGateway及独立恢复均查得aborted/revision6/lastSeq5；迟到组两处重试前后完整record/events相等。 普通turn成功完成帧send前断连另有对照：原success保留，重连/跨重启同请求重放completed、完整record/events不变且日志/模型0。 宿主崩溃重启可查interrupted/4事件，但同请求client只收到4启动事件；服务端final/result_unknown被原客户端作为流结束处理，未交付error/completed。 三宿主顺序对照中，先启动的第二Gateway在owner死亡后仍running；第三Gateway启动标interrupted后，第二Gateway无需重启即可读回更新，旧ledger仍incomplete。 | partial；Gateway run、JSONL operation unknown/receipt及双进程trace/provider log独立查询有局部证据。manual保存后unknown/abort与返回前SIGKILL可恢复snapshot并查询探针附加的唯一receipt；无writer包装的正常manual boundary无runtimeCommit，只按entry/snapshot核对。默认/compact无故障及unknown态均无registry记录，同一registry普通turn有持久事件对照；实际WebSocket在途断连manual持久aborted，保存成功后结果交付丢失则保留success，两者同宿主/跨重启均不重放原终态，查询仍空。旧maintenance结算仍缺。SDK/Gateway完整查询、取消/generation及unknown宿主终态使用仍未共同验收。 |
| UNI-07 合理本地状态 | mailbox/plugin/replay/scheduler状态来源与清理已读；真实FIFO/dispose及旧hook超时有局部证据。直接Router替换有stale writer，完整公开SDK重建后同ID重试有domain重置/恢复失败。完整local.dispose返回点manual闭合；普通turn另有operation cancelled、持久aborted、已观察stdio PID退出/project disposed/lease0，迟到消费后原终态可查询/跨重启重放。listener重开仍pending、宿主unknown未结算。 普通WebSocket断连两态stdio退出而project仍active/lease1，回合取消与整个Gateway释放分别核对。 宿主SIGKILL后已观察stdio PID在5秒窗口仍存活；探针手动清理，仅为有界观察，不证明永久存活或自动排空。 另有显式无工具schema长窗对照：stdio在宿主死亡后PPID1/STAT S持续至50秒，约53.7秒自行消失且未手工清理，退出原因未捕获；旧operation仍incomplete。 | partial；维护中其他热变更/缓存规则仍缺；provider registry漏等退役旧流。所测stdio子进程及project状态不证明全部资源树，M07重入、插件state迁移、Steer非法discard与跨owner释放仍未验收。 |
| UNI-08 行为证明 | 真实 vLLM/独立 sidecar 追加与 Steer 断线、替换/卸载、真实 summary 前后 SIGKILL、双 producer 同 sink 独立查询及 JSONL 投影恢复均有局部证据；历史测试结果分别保留。完整Gateway auto summary主动dispose两态有实际client完成、原5事件跨进程重放和已观察资源释放。 | blocked/partial；在途 operation 完整结算、迟到/补偿、并发/取消/generation、完整生命周期与跨 owner 共同验收、nsjail 和部署仍未通过。 |

X03保存后取消的当前UNI增量以81632原运行断言为准；75566补真实socket断连同探针pending/Context/ledger与跨重启证据，取消原因为aborted、project active/lease1，区别于dispose。72045无取消正对照证明pending命中/删除、receipt返回及单次Context apply，仅本组restore；56456另完成无取消组独立Gateway恢复：10个失败事件重放/模型日志0、新HTTP精确snapshot加input，原failed/error事实保持。未改变上表状态：

| 门禁 | 本次直接证明 | 保留的验收缺口 |
| --- | --- | --- |
| UNI-03 | 单boundary/receipt与取消terminal分别保存；取消子进程无Context apply，恢复HTTP采用持久snapshot | 保存与投影的全失败/unknown结算、X08单结果仲裁 |
| UNI-05 | commitOperationId贯通call/pending request/boundary/response；原messageId等于迟到response.inReplyTo | 跨generation、并发/重连全部顺序、旧incomplete结算 |
| UNI-06 | 原receipt独立恢复可查，Gateway原7事件完整重放；Context17/ledger17/snapshot3分入口记录 | 高层旧turn交付、unknown查询后的权威使用 |
| UNI-07 | 原pending set→取消delete true→响应get false；原stdio退出及project disposed/lease0 | 全资源树drain、retiring provider、M07/Steer状态缺口 |
| UNI-08 | 真实provider/stdio/WebSocket、原生JSONL、独立恢复HTTP精确历史和内嵌断言均已执行 | 跨owner共同验收、并发generation、Linux/nsjail及部署 |


### X09 完整 Gateway 对四场景与 UNI 的增量

以下登记45493/90947正常/保存后断连、23918/59240保存后主动dispose及78520保存后在途host SIGKILL，状态不升级，详细证据见[断连对照](evidence.md#x09-完整-local-gateway-steer-保存后真实断连与重启2026-10-18)、[主动卸载](evidence.md#x09-完整-gateway-steer-保存后主动-dispose2026-10-18)与[在途宿主崩溃](evidence.md#x09-完整-gateway-steer-保存后宿主崩溃2026-10-18)。

| 门禁 | 本轮事实 | 未覆盖/结论 |
| --- | --- | --- |
| 初始化 | 原local装配/default stdio、真实WebSocket握手及公开steerTurn accepted；SDK大窗口配置执行原factory重建 | partial；不含插件manifest/失败重试、全部generation |
| 运行断连 | 原writer保存后关闭socket；原receipt保持，cancelled ledger/宿主error，client无完成；重连15事件精确持久重放 | partial；B-X09-001清理/交付未收敛，不能把registry completed(model_error)称success |
| 主动卸载 | 保存后local.dispose、socket保持；59240 resolve回调首次await前project disposed/lease0、stdio退出；client收到全部15个失败事件。23918仅延后资源采样 | partial；原Steer仍无applied/unapplied，未覆盖完整业务资源树、retiring provider和权限/子运行 |
| 替换/重启 | 78520 Gateway保存后/receipt返回前在途SIGKILL，恢复interrupted/12事件重放/模型日志0，新HTTP精确replay但Steer正文0；新增真实TCP `B_HOST_STEER` receipt seq17、旧Session admission拒绝、两个新operation HTTP均无Steer；旧receipt及incomplete保持。Steer sidecar replacement 81618/81626/81627 进一步见旧operation `result_unknown/SIDECAR_INSTANCE_RESTARTED`、Context 无 Steer apply、mailbox discard 非法拒绝，新operation HTTP 恰有一次 Steer；其余组在业务settled后才终止 | partial；dirty替换、旧Steer高层重新交付、Context/mailbox收敛及unknown权威结算仍缺 |
| UNI-03 | 单item/receipt，原请求重试JSONL不变，原字节前缀及全部旧facts保持 | partial；未修复保存/确认分歧 |
| UNI-05 | 原run/item/commit身份贯通，跨binding/独立宿主完整query保持；真实TCP崩溃组 receipt/entry/operation/inbox 身份跨三个恢复child保持 | partial；无并发/generation全顺序证明 |
| UNI-06 | 原receipt独立storage restore/query一条；Gateway15/25完整事件精确比较；崩溃组12事件重放、final result_unknown但新HTTP无Steer；TCP组高层旧turn拒绝且新HTTP仍无Steer；replacement 组旧 operation/receipt 可查且新 operation HTTP 只含一次 Steer | partial；保存/展示重放不等于原Steer可恢复交付，旧ledger incomplete，Context/mailbox ack仍缺 |
| UNI-07 | 断连时stdio退出/runtime active/lease1；主动dispose加强组resolve回调首次await前stdio退出/disposed/lease0；host崩溃stdio孤儿5秒仍活后探针清理；replacement 组 sidecar producer 缺 end、旧 mailbox claimed 且未 ack | partial；清理不算自动drain，不能拼接上一节独立探针为本次Context直接观测或全树释放 |
| UNI-08 / X09 | 真实Qwen/stdio/WebSocket/native JSONL/独立恢复实际HTTP精确replay | partial/blocked保持；跨owner共同验收、unknown/并发、Linux/nsjail/部署未完成 |


## 阶段性续审（2026-10-17）

本轮只扩充证据，不改变模块或跨边验收状态。以下按追加顺序保留各轮结果，当前结论以首段、四场景/UNI 表和 evidence 的交接矩阵及后续补证为准。native compaction 原失败已定位到 child loader，继承 loader 后原单项通过；session resume 原 5/7 及握手门禁限制继续保留，不追溯改写历史总数。

| 证据面 | 当前结果 | 对 B 的影响 |
| --- | --- | --- |
| TCP sidecar reconnect/restart | `tests/agent/modules/tcp-sidecar-transport.spec.ts`：13/13 通过；覆盖同进程 stream resume、deadline `result_unknown`、源码 CLI 子进程 restart before/after effect、stdio/TCP Steer | 只支持 X09/X08 的局部 transport 身份和不重放 execute 证据；X08 仍 blocked，真实 writer/迟到结果/部署未验收 |
| Transcript/compaction restart | 原批次 22/23，native worker ready 超时；本轮确认直接启动 `.js` child 因 MODULE_NOT_FOUND 退出。继承 `NODE_OPTIONS='--import tsx'` 后，原 native recovery 单项 1/1 通过 | deterministic fixture 的提交前/后 SIGKILL、summary failure/cancel 及新进程历史恢复已有证据；真实 provider、并发/投影失败及跨组共同条件仍缺，X03 仍 partial |
| Session sidecar resume | 原文件 5/7；本轮确认 helper 缺 `agentLoopPlugins: 2`，恢复前握手即拒绝。仅在探针补该声明后 settled/unknown 可恢复、unresolved/incomplete 分别命中特定 ledger 拒绝 | 原负向测试绿色不能单独证明 ledger 分支；新探针为合成 seed/同进程 storage 重建，未改原测试结果，不改变 X08/X09 状态 |
| 外部 provider / sandbox | 已有真实 vLLM 单 turn、只读工具、正常/异常 Gateway 重启和显式 TCP resume 局部证据；本地 Darwin，远端 nsjail 绝对路径/rootfs 存在但当前 SSH cgroup 不可写 | 非幂等写入、Linux/nsjail fresh acceptance、权限边界和完整 provider/sidecar 验收继续 blocked |

早期独立复跑确认 session resume 的两个相邻测试失败、native compaction worker ready-file 超时；后续 loader/handshake 对照见下文。Docker 可用性不能替代 Linux kernel 隔离证据。各轮原结果保留，不改变任何模块、UNI 或 X 边状态。

追加的本地证据：文件历史/SDK transcript restart 4/4、model-selection/Gateway restart 23 个相关测试、provider-generation lifecycle 20/20 通过；C 组合同侧 16 个门禁和 D dispatcher drain 2 个通过，但 D `result_unknown` 8 个 fail-closed 场景均未产生预期拒绝。以上均为测试 provider 或相邻组本地合同探针，不能替代真实 provider、Linux/nsjail 或 X02/X03/X04/X08/X09 双端共同验收；既定 `partial`/`blocked`/`open` 状态保持不变。

本轮另通过临时 SSH 转发用当前 worktree 连接 `jinan40` 的真实 vLLM `Qwen3.5-27B`：Gateway 13 事件、7 个流式 delta 拼接为 `REAL_PROVIDER_PILOTDECK_OK`，并以 `turn_completed(completed)` 结束。这只补充 M11/M12/X04 的真实 provider 局部证据；当时远端 PATH 未找到 `nsjail`，后续已确认绝对路径二进制/rootfs，但未形成当前基线 fresh acceptance，故不改变 X08、UNI 或两个 P1 open 状态。

随后在同一真实 vLLM provider 上完成临时项目的 Gateway 重启续接：第一轮返回 `FIRST_REAL_RESTART_OK`，重建 Gateway 后第二轮返回 `SECOND_REAL_RESTART_OK`；同一 JSONL transcript 重放得到 44 条记录且无 diagnostics。该证据只补充真实 provider 下 X03/X04 的 transcript 连续性，不覆盖 sidecar/SIGKILL、工具副作用、迟到结果或跨组共同验收。

同一真实 provider 的临时 native tool 探针也完成一次 `read_file`：`tool_call_started` → `tool_call_finished(ok=true)` → `tool_result_detail_available` 后，第二次 model request 返回 `REAL_PROVIDER_TOOL_OK` 并完成 turn。该结果只补充 M16 真实结果投影局部路径；未使用 nsjail，不能关闭 X08 或 UNI-08。

本轮握手复核：生产 CLI 子进程和默认 TCP server 均声明 `resumeSupport=none`、`resume=false`、`ack=false`；显式配置 server 才声明 streaming/resume/ack。默认 capability 与显式 reconnect 各一项现有测试分别 1/1 通过，仅为配置/fixture 证据。四场景中的卸载仍缺 stop-accepting→业务 drain→资源释放的联合证据，替换仍缺真实旧 operation/迟到响应核对。UNI-02/05/06/07/08 的 sink、身份、同源查询和释放条件，以及 X02/X03/X04/X08/X09 双端条件均未关闭，见 evidence 的本轮缺口表。

随后在显式 `streaming/resume/ack`、真实 vLLM 和真实 TCP 上完成一次模型 `stream_next` 响应丢失恢复：`dropped=true`、reconnect 1 次、provider request/model stream/execute/factory 各 1 次、tool execution 0 次；缓存响应重放后唯一成功终态返回 `REAL_PROVIDER_EXPLICIT_RESUME_OK`。该探针使用同进程 sidecar 和内存 transcript，只补充 M11/M12/UNI-05 的局部行为；X08 工具副作用、X09 Steer、持久恢复和跨组共同验收仍未关闭。首轮 `tools: []` 被 vLLM 400 拒绝、未触发断连，失败也保留在 evidence。

工具结果探针进一步完成真实文件读取后响应丢失恢复：注入 ToolPort 的 `fs.readFile` 只执行一次、TCP reconnect 一次、capability 缓存响应重放，两个真实 provider 请求分别生成调用与最终答复，唯一成功终态返回 `REAL_TOOL_RESPONSE_RESUME_OK`。正常关闭后读回 86 条 JSONL、diagnostics=[]，仅一个 tool_result_message。首轮截断工具调用失败另行保留。该路径未使用内置文件工具、生产 scheduler 或 nsjail，未覆盖写副作用、补偿/迟到竞争或崩溃恢复，故 X08 仍 blocked、两个 P1 仍 open。

Native compaction 原 ready-file 超时已定位为 child 缺少源码 loader；加可继承的 `NODE_OPTIONS='--import tsx'` 后原测试 1/1 通过，覆盖 fixture summary failure/cancel、提交前/后 SIGKILL 和新进程恢复。保留原命令失败，不追溯改写历史测试总数；真实 provider compaction、并发与跨组共同验收仍缺，所有既定状态不升级。

Session resume 两个失败另已定位为合成 handshake 缺 `agentLoopPlugins: 2`，不是 loader。仅补此声明的四态探针证明 settled 不重执行、unknown 只显式核对一次后写 completed、未核对 unknown/incomplete 分别拒绝；落盘 operation 条数为 3/4/3/2、diagnostics=[]。原 5/7 记录保留；该探针为同进程合成 seed，不能替代真实跨重启副作用验收。

独立进程真实 provider 续接已补证：第一 Node 进程正常退出后，第二进程复用同一临时项目/session；转发边界捕获的第二轮请求含原 user、原 assistant 和新 user，新输入不含随机标记，最终仍精确返回原标记。两进程各一个 completed，JSONL 54 条、diagnostics=[]；实际捕获 3 个 HTTP 请求（首轮非流式/流式各一，次轮流式一），不将总请求数称为两次或推断非流式请求用途。首个探针因错误假设首轮仅一次 HTTP 请求而中止，失败保留。此证据覆盖已完成 turn 的正常退出后历史恢复，不覆盖 sidecar 在途 operation、崩溃/compaction、工具写入或同 sink 双实体共同验收；M/UNI/X 和两个 P1 状态不变。

随后在真实 provider 首个文本 delta 后 SIGKILL Gateway 进程。新进程 `runGet` 显示旧 run 为 interrupted；相同 runId 仅重放既有五事件，没有 terminal/error、新 provider 请求或 transcript 写入。同 session 的新 run 完成，实际请求 role 为 `system,user,user`，保留原用户标记输入且没有未完成 assistant 历史。JSONL 从 13 条到 39 条、diagnostics=[]；旧 operation 仍只有 started/accepted，新 operation 才有 completed。这证明此次崩溃后的查询、去重与历史恢复局部路径，未恢复旧流或结算旧 operation；工具写入、compaction、provider 资源取消、nsjail 和共同 sink 仍未验收，状态不变。

当前环境/跨组交接复核：远端 PATH 查不到 nsjail 不代表没有二进制；绝对路径 `/home/liyishan/.local/bin/nsjail` 和三个 rootfs manifest 已现场确认。补库路径后的 `--version` 返回 255，但脚本仅将该探针写入 environment，不能单凭版本探针宣称 acceptance 必然失败。当前 SSH session scope 的 cgroup 控制文件不可写，且没有本基线 fresh acceptance，因此 Linux/nsjail 仍 blocked。A 的 compaction unknown、Steer ack/projection 及 C 的 materialize cancellation 等相邻问题尚未关闭；C/D 对 unknown 八场景的合同解释存在分歧，不能将 B 的单边测试当共同签认。五条 X 边的当前证据/阻塞见 evidence 末尾矩阵；所有既定状态及 goal active 不变。

C/D 分歧已补逐态裁决：原八项仍 0/8；观察到全部普通 error/turn_result，但三类 recover 未执行、两类发送故障缺远端接受证据、三类已有 accepted，不能统一归因。accepted EOF 无核对结果仍降级，显式 unknown final 写账成功时能正确 fail-closed。B 同时保留 D 的分阶段要求与 C 的 accepted/unknown 降级证据，要求按原 operation 与宿主终态逐项复验；未改 C/D 台账或关闭任何问题。

真实 JSONL owner 的两态对照进一步确认：独立 child 读盘时，accepted EOF 核对失败留下 operation unknown 与宿主 error result（9 条）；显式 unknown final 正常写账/无 resolution 留下 unknown 而无宿主结果（7 条）。两者 ledger recover 都仍 unknown，原 request 未变；这是终态投影分歧，未证明原 ledger unknown 被覆盖。探针分类断言首轮 0/2、修正 outcome 分类后 2/2，分别保留；不改变原 D 八项结果、M/UNI/X 或问题状态。

两态持久对照现有可直接复跑的 [命令与查询解释](reproduce-unknown.md)。本轮从 Markdown 抽取原命令执行，2/2、exit=0，独立读盘仍为 9/7 条；它固定当前反例与正常对照，不是修复验收测试，也不改变原八项 0/8 或任何状态。

X09 另补 A-STEER-001 的组合证据：真实收据保存后注入宿主 project 异常，ack 已移除 item；再次 HostSteerCommit.confirm 返回消息并记 applied，却不再投影，close 也没有 unapplied。独立进程仍可查询原唯一 receipt，因此是投影/确认恢复缺口，未证明保存丢失或生产默认 messages.push 必现。正常/故障对照及首轮缺 turn_started 的失败分别保留；不新增问题、不关闭 X09，状态不变。

## 历史阶段性交接（2026-10-17，已恢复续审）

此前曾按“补充当前证据或明确阻塞”结束阶段交接；用户于 2026-10-18 明确该交接未通过并要求恢复原目标，现已恢复 active。下列历史记录不构成结束或验收依据。真实 provider、显式断连重放、跨重启 transcript、Linux/nsjail 和五条 X 边仍需持续补验，不能以记录齐备代替行为通过。

当前摘要已与后续证据对齐，历史失败和原测试总数保留。M05–M08/M10–M11/M16 保持 `read / partial`，X08 保持 `read / blocked`、X09 保持 `read / partial`，UNI-01–08 保持 partial/blocked，B-M16-001、B-M07-001 保持 `P1 / open`。后续应按问题关闭条件另行修复及共同复验，不能以本次阶段完成代替模块验收。

## 恢复续审（2026-10-18）

新增 [独立 sidecar 四场景命令](reproduce-process-resume.md)：真实 Qwen 生成工具调用，注入 ToolPort 对临时文件执行一次非幂等追加；host、sidecar、读盘与恢复查询分属独立进程。显式 resume/收据能力下，无断线和断线对照均成功，追加一次、工具结果一次；SIGKILL 替换后原 operation 保持 unknown，独立恢复进程不重发 execute，替换实例接受新 scope。listener close 则观察到 active=1、settled=0，不能称业务排空。

替换与卸载均出现 operation unknown 与宿主普通 error 共存，补强此前 C/D 分歧的真实副作用证据；不是 unknown 已覆盖，也不是工具重复执行。启动能力缺失在执行/provider/tool 前拒绝。失败尝试、能力声明差异和当前完整边界见 evidence 末节。X08 继续 blocked、所有 M/UNI/X/P1 状态不升级，goal active，不再次以阶段性交接结束原目标。

继续补得X09真实persist_steer响应丢失后单保存/单applied、第二模型请求含原item；X03真实summary提交前后SIGKILL后的独立恢复请求分别匹配原history/已存snapshot。独立sidecar的append/Steer两条路径另启原生trace和invocation sink，同一磁盘sink含两个producer，独立子进程按turn/modelCall查询均complete/reconstructable=true，receipt与实际entryId吻合。仅支持本次局部路径，摘要质量、unknown/投影异常、取消/并发/generation与共同验收仍未关闭；详见evidence末节。

新增 [JSONL故障/投影恢复](reproduce-commit-projection.md) 六态和 [实际追加迟到结果](reproduce-late-tool.md) close/abort两态均通过。随后真实provider/独立sidecar显式cancel暴露B-X08-001：无断线写两条同call错误补偿并使重放Context拒绝，断线则零结果、completed pairing拒绝；副作用均实际一次，trace却均complete。观察命令的绿色不是领域验收。D原Linux产物的Gateway取消恢复也有Unpaired tool result失败，但尚未证明同根因。当前仍只写B目录，不修生产代码，继续原目标。

X09保存后cancel两态继续补证：保留连接或丢响应均出现B-X09-001/P1 open，durable inbox已消费而mailbox仍claimed，close非法discard导致operation cancelled/host error且applied/unapplied均0。完整原JSONL独立child续写的新turn真实请求含旧Steer一次并成功，原receipt/旧operation不变；这证明消息可恢复，不关闭原turn交付缺口或A-STEER-001。所有M/UNI/X状态保持，goal active。

同保存点SIGKILL替换sidecar、不发cancel仍触发B-X09-001；旧operation保留unknown、host为error，新instance的新operation可读取原Steer继续。原trace因producer缺end为incomplete，不沿用取消态complete。具体进程、收据、请求与清理见evidence末节，未改生产代码或验收状态。

X03进一步补真实manual/auto summary首delta的三入口admission：同handle第二manual、直接session.compact及handle.submit均拒绝，单boundary后SIGKILL的独立恢复请求匹配快照。auto原turn为prompt_too_long，未称任务成功；前置脚本及未触发压缩的失败保留。unknown、跨owner并发和跨重启投影恢复仍缺，X03保持partial。

X02新增[完整Loop五态](reproduce-loop-effect.md)：保存前/后抛错、unknown和apply故障均停止后续effect/hook/模型，异常向调用方传播，finish/dispose各一次。独立读盘保留原receipt，但标准replay跳过未完成turn；未编造turn_result以通过。宿主终态及跨owner仍需核对，X02保持partial。

后续宿主五态显示typed unknown不发布结果，普通故障形成单error且重放可见已存候选；原Context投影与磁盘重放不混同。[启动两态](reproduce-plugin-startup.md)补create中途失败回滚、取消后迟到create单dispose与新run可用。不是同runtime重入修复，B-M07-001保持P1/open；X02/四场景/UNI仍partial/blocked。

同命令补旧hook超时与新run重叠：cleanup-incomplete/drained=false保留，新run后释放旧gate未保存迟到effect。默认ToolRegistry/ToolRuntime/PermissionRuntime/ConcurrentToolScheduler的真实追加正常/断线对照成功，但取消仍复现两补偿/零结果，B-X08-001并非仅注入ToolPort反例。自定义工具显式allow不覆盖内置工具、权限deny/交互或nsjail；四个P1仍open、X08 blocked，原目标active。

默认scheduler另补启动能力缺失、SIGKILL替换和listener关闭：已有domain成功result，模型历史仍pending、旧operation unknown；独立旧retry不重执行，listener仍未drain。自定义工具显式deny两态检查一次、执行/追加0、单错误结果与deny审计，断线缓存复用后真实provider完成拒绝答复，JSONL/Context配对和独立trace查询通过。权限交互/撤销、内置执行world/nsjail与跨owner共同验收仍缺，状态保持。

默认 scheduler 的当前替换复跑进一步确认：真实 permission/effect/tool 各一次后 sidecar replacement 生成旧 operation `result_unknown`；old retry 零执行并 `duplicate_turn_start`，new retry 在 unpaired tool call 处保存一次错误补偿，new_again 才 HTTP200/success 且不重复工具。该链仍是 X08 的 continuation/unknown 反例与局部不重复证据，不关闭 B-X08-001、B-M16-001 或共同验收。

listener close/reopen 的默认 scheduler 复跑也已完成：cancel 态在同一 sidecar listener 重开后公开 `resume` 重放 pending module call，cancel 后 sidecar `settled=1`、最终 `cancelled`，但 host operation 仍 `result_unknown`，Context completed pairing 仍拒绝未配对 call；deadline 态在相同 close/reopen 后等待原 execute deadline，最终 `DEADLINE_EXCEEDED`，公开 status 仍为 `resolving`，host operation 仍 `result_unknown`。两态均真实 permission/effect/provider 各一次、文件只写一行、无重复工具，且 trace 因被中断 producer 缺 end 而不可重建。它们补足 transport listener、sidecar pending 和 host settlement 的边界，不关闭 X08 或任何既有问题。

内置write_file/default NodeFs四态随后补证：正常/断线单execute单结果；原写成功后取消，无断线仍两条同call补偿、断线零结果。权限由workspace acceptEdits规则allow并有审计，不是bypass或自定义执行替身。B-X08-001覆盖范围推进至内置文件工具，但取消结算、nsjail及共同验收仍未通过；四个P1 open、M partial、X08 blocked保持。

内置写取消后的完整JSONL独立续跑：重复结果在prepare前拒绝，pending call经prepare后于requestRouted配对拒绝，均HTTP0，未称真实provider续跑通过。[X04真实来源对照](reproduce-request-source.md)则实际HTTP200：opaque变换后三份请求一致、Context保留原文，但sources仍指原消息且query报complete/reconstructable。无变换对照相符；引用C既有来源P1，X04与UNI仍partial/blocked。

X03真实manual summary取消及迟到完成均未保存boundary，同handle后续真实turn成功、独立恢复匹配原history。auto正常signal取消也可恢复；但summary transport故意忽略取消时，迟到候选虽未保存，compaction_started未结算导致turn_has_pending_compaction、worker退出1，独立新turn可用不解除旧pending。新增B-X03-001/P1 open，现五个B P1/open，原B-M16-001/B-M07-001不变；原目标active，所有模块及跨边状态不升级。

本轮再补manual真实summary期间两followup的延迟admission/FIFO与handle.dispose先draining后排空，各含原signal/transport忽略signal对照，四次独立恢复请求精确匹配历史。auto正常取消实际返回compacted/full、hasResult=false、aborted=true，解释completed记录不等于boundary。[真实provider generation四态](reproduce-provider-generation.md)补C既有prepare后热换P2和registry.dispose漏等retiring旧流P1；已开始旧流仍用旧代。命令绿色仅验证上述现象，五个B P1/open、M partial、X08 blocked及原目标active保持，未作为阶段完成或共同验收。

同命令后加原生dispatcher物化正常/取消两态：正常真实HTTP200；等待期间cancel后物化仍返回，随后stream正常结束、events空且HTTP0。补C既有materialize signal缺口，未证明Loop接受迟到候选。首轮过强异常断言失败与修正后的独立读盘结果均保留，所有既定状态不变。

[默认sidecar物化反例及额外TCP四态](reproduce-sidecar-materialize.md)已补证：默认Loop复制prepared后失去host port绑定，routed预算物化未发出，却可继续HTTP200/host success、trace complete/reconstructable，新增B-X04-001/P2 open。额外public-port原对象调用的正常/断线态各单物化单execute；取消两态HTTP0/独立scope provider日志0、ledger cancelled。额外操作不修复默认Loop，host迟到物化仍会返回；reader首版混读不同session日志的探针错误及前置失败保留在evidence。现五个P1加一个P2均open，M partial、X08 blocked、UNI partial/blocked、原目标active保持。

[磁盘插件默认装配探针](reproduce-plugin-loader.md)补未选中/缺失/版本不匹配/非法export/旧状态拒绝、同路径替换及fresh child新实现、已装配后删除、兼容快照跨进程恢复。版本不匹配在import前拒绝；同路径重装配descriptor虽为2仍运行旧代码，fresh child才加载新代码。显式旧state拒绝后磁盘原快照保留，兼容state计数1→2；探针手动保存/传入快照，不代表生产持久化或迁移验收，也不新增问题或关闭原六项。首轮生成ESM转义错误保留，所有模块/UNI/X状态和goal active不变。

[M16完整Loop额外结果四态](reproduce-extra-tool-results.md)推进B-M16-001：raw observer有两条结果，beforeToolCommit/下一模型请求/JSONL重放仅剩一条；orphan被丢，同ID冲突按输入首项取值，调换顺序改变保存内容。每态实际追加一次、单success、无diagnostic/unknown；该绿色表示反例稳定，非配对修复验收。固定模型/注入ToolPort与默认scheduler、真实provider或TCP证据分开，manifest/生产持久恢复及所有M/UNI/X门禁仍未通过，仅B文档更新。

同[真实Qwen/TCP命令](reproduce-process-resume.md)新增额外orphan两态及独立恢复：durable owner先保存合法domain success，再拒绝orphan；module错误被转成原call的模型error，真实HTTP和独立重放均保留该差异。断连重放完整error响应、追加仅一次；旧turn完成后SIGKILL sidecar，新instance/独立恢复child真实新turn仍携带旧error，原success/receipt/operation不变。这补A-RECORDER-001跨边条件，不与B-M16-001直接路径混同；两者均未关闭，生产默认scheduler产生额外结果、host崩溃/在途unknown及共同验收仍缺，goal active。

[同runtime三态](reproduce-plugin-startup.md)继续补B-M07-001：create失败后重试先创建新实例再报重复identity；无hook插件dispose后重入无admission错误，但新实例先被dispose、finish短路，observe仍调用两代；旧create取消后换新signal再返回，runtime未dispose旧实例，最后由探针手工清理。新runtime对照正常。该反例不外推默认AgentLoop每run新建runtime路径，也不关闭manifest/生产持久恢复、四场景/UNI/X共同验收或六项open问题。

[原生storage/高层resume](reproduce-process-resume.md)增加真实追加后SIGKILL替换：三个独立child依次尝试原turn、新turn、再次新turn。原turn报duplicate_turn_start、reconciler0；新turn因旧pending call在HTTP前失败，M16保存同call错误补偿且receipt可独立查询；再次新turnHTTP200/success，但实际provider tool内容为[result truncated]。注入ToolPort和默认ToolRuntime/PermissionRuntime/ConcurrentToolScheduler均复现，原domain success与旧operation unknown全程不变，追加一次。该路径不含cancel/orphan，与原反例分别记录；补D既有X12恢复/admission缺口，不把第三turn成功、收据可查或无重复副作用当生产恢复通过，goal active。

同命令补listener关闭后重开查询及cancel/deadline：同instance新connection可resume旧stream，原pending capability仍在；不回复该请求、不重发execute，公开cancel后cancelled，原deadline后result_unknown/DEADLINE_EXCEEDED且status resolving。两态Loop最终settled不改变宿主旧unknown/成功domain/零模型结果。终态后resume与producer结束仅是传输/Loop局部证据，不关闭四场景卸载、UNI-07、X08或生产业务drain。

[独立宿主SIGKILL对照](reproduce-host-crash.md)补全另一崩溃边界：domain成功保存、响应未发送时杀宿主，磁盘只有started/accepted而无operation/turn终态，ledger为incomplete，原sidecar公开status仍running。更换sidecar后完整原生storage恢复原turn被admission拒绝，新turn虽HTTP200/success，replay却跳过原未完成turn的assistant/tool消息；成功事实仍在磁盘、旧operation始终incomplete。它不同于宿主存活时已记录unknown/error的补偿路径，引用D既有X12，不新增或关闭B问题；M/UNI/X状态及goal active保持。

同命令B_HOST_STEER=1补X09宿主SIGKILL：persist_steer已保存且独立storage可查询原唯一receipt，原turn无终态、领域inbox已消费；恢复原turn仍拒绝，新turn及再次新turnHTTP成功却均不含原Steer，applied/unapplied为0。原文/收据未丢，恢复可见性与交付尚未证明；区别于宿主存活并保存error时原Steer可进入新turn的既有证据。X09 partial、六项open与原目标active保持。

[真实压缩命令](reproduce-real-compaction.md)补X03保存后apply异常：临时factory在实际stdio sidecar内一次性抛错，M04单boundary/receipt已确认、旧turn为error；独立原生storage恢复采用保存的三条snapshot，实际HTTP四条非system消息精确匹配snapshot加新输入，原receipt可查且未重写。只补注入故障下的投影恢复，不关闭unknown、B-X03-001取消pending或共同验收；X03 partial、X08 blocked与六项open保持。

同命令B_COMPACT_SAVE_UNKNOWN补真实manual summary后的保存确认丢失：原生JSONL replacement/entries receipt先保存，再注入typed unknown，manual仍返回failed并保存compaction_failed/error。独立高层resume采用已存四条snapshot，实际请求五条非system消息精确匹配snapshot加新输入，原receipt可查、旧entries未改。该证据引用[A-COMPACT-001](../A/issues.md)，不重复开B问题；未经过Gateway，未观测真实磁盘故障或完成unknown权威结算，X03 partial、X08 blocked、六项open及goal active保持。

随后补保存后abort及保存后返回前SIGKILL两态：前者typed unknown被manual归为aborted并保存取消终态；后者真实宿主崩溃只留下started/完整snapshot，无旧manual终态。两态各自独立高层resume，真实HTTP均精确采用原四消息snapshot加新input，原receipt/旧entries保留。完整compact snapshot允许未完成turn重放，不能套用普通工具/Steer过滤结论；新turnsuccess也未结算旧maintenance。仍只更新B文档，四场景/UNI/X共同验收未完成，既定状态保持。

SAVE_CRASH再补恢复后的原manual公开重试：duplicate_turn_start、模型请求0、原20条entries不变；随后新turn真实HTTP成功，但显式查询旧compaction仍started1/completed与failed0、旧manual终态0。原snapshot与唯一receipt可恢复，不等于旧maintenance已结算；此处新turn可执行，未另立全session fence要求。D既有恢复/admission边按原ID引用，模块partial、X08 blocked、六项open与goal active保持。

SAVE_UNKNOWN再加实际Gateway coordinator/FileRunRegistry显式桥接：真实保存后manual返回failed，coordinator发turn_completed/model_error，registry记completed；宿主退出后独立进程读回原completed记录和三条事件，原snapshot仍用于真实新请求。此为A-COMPACT-001既有下游后果补证，router与事件append循环是探针接线，未运行完整InProcessGateway/SessionRouter/WebSocket入口。unknown权威结算及共同验收仍缺，模块partial、X08 blocked和六项open保持。

默认入口随后实测：实际SessionRouter发布native handle，默认InProcessGateway/coordinator执行/compact后有model_error完成事件，却绕过普通registry accept/persist，runGet空/runEvents RUN_NOT_FOUND，独立进程重查相同。恢复continuation走同一registry的普通Gateway入口则自动保存completed/38事件，公开及独立查询可见；原snapshot/receipt保留且真实HTTP匹配。前段registry completed仅适用于显式accept/append桥接，不代表默认/compact。沿用A-COMPACT-001责任边记录差异，不改相邻台账；四场景/UNI/X共同验收及旧maintenance结算仍缺，原六项open、M partial、X08 blocked与goal active保持。

无故障真实summary对照同样经过默认/compact：原writer/controller返回compacted并保存compaction_completed/turn success，但runGet空、runEvents RUN_NOT_FOUND，独立进程重查一致；普通Gateway同registry自动保存41事件/completed。原manual boundary无runtimeCommit，本次按entryId/完整snapshot核对恢复，未附加保存包装或把结果receipt当replacement receipt。查询差异独立于unknown注入，预算overflow仍在；只补证据，不升级模块、UNI/X或问题状态。

重启后原runId /compact再补冷/热两态：无live session时factory0、公开错误映射session_busy；完整resume发布handle后映射manual_compaction_failed/Turn already started，原22条entries不变、模型请求0，均没有重放原完成事件。随后普通Gateway新turn成功并保存107条registry事件，原manual仍无记录。未重做summary不等于原命令可恢复，busy文案也不证明有active turn；模块partial、X08 blocked、六项open与goal active保持。

同组合通过实际GatewayWsConnection/GatewayWsClient/RemoteGateway网络入口复验：正常manual完成后run查询仍空，重启冷/热重试错误及原entries不变均复现；普通续跑在同registry自动保存134事件/completed，独立进程读回一致。三次连接均握手且在终帧后关闭，不作在途断连或createLocalGateway/生产upgrade验收。仅补X03/UNI局部证据，六项open及全部门禁状态保持。

进一步补真实summary首delta在途WebSocket断连，正常signal与transport忽略signal各一组：原client事件0，实际断连取消manual并保存compaction_failed/aborted、零replacement；忽略signal组两次真实summary迟到完成也未保存。原宿主重连及跨重启均不重放原命令终态；独立恢复真实HTTP精确采用原16条history加新input，普通Gateway同registry自动保存134事件。两次探针断言失败保留；manual闭合不替代auto B-X03-001、命令持久重放或完整四场景/UNI/X共同验收，状态保持。

保存成功后首个Gateway结果帧send前terminate真实socket对照也已完成：client事件0/连接异常，磁盘仍保留单replacement及manual success；同宿主重连/独立恢复原runId拒绝且run查询空，旧entries不变。恢复真实HTTP精确采用原snapshot，普通Gateway同registry85事件可独立读回。该证据区分业务保存与结果交付，不将传输异常冒充typed commit unknown或公共结果已恢复，门禁与问题状态保持。

补充的真实 `/compact` 结果帧丢失组合：首个 `agent_status` 帧发送前终止 WebSocket，原 manual 仍保留单 boundary、`compaction_completed` 与 success，但 client 事件为零、4 个原结果帧均未发送。独立恢复保留原 snapshot，普通 continuation 真实 HTTP 精确采用 snapshot 加新 input，并由同一 registry 保存 completed 事件。该结果只补业务保存与客户端交付的分离，不关闭 X03、X08 或任何 P1/P2。

真实summary首delta的实际Router.shutdown补正常signal/忽略signal及返回点加强三组：停止新装配并拒原handle followup，维护持久aborted后handle disposed；加强组直接在shutdown resolve回调查到唯一终态及receipt。三组独立恢复HTTP均精确采用原16条history加input，普通registry107/133/134事件独立可查。所测维护排空不等于完整资源树drain，原manual公共查询/重放、M07重入及auto迟到pending仍缺，原状态保持。

[完整local Gateway查询/重试](reproduce-local-gateway-compaction.md)发现公开SDK配置重建后的差异：同handle原runId拒绝且无写入，重建后却再次执行真实summary并保存第二boundary，随后Commit operation payload conflict；raw序号递增但正式restore及独立Gateway加载均duplicate_turn_start失败。沿用A-RESTORE-003的domain重置责任边，不改A条件状态或新增B ID。dispose后的独立恢复对照冷/加载重试均无写入/模型调用，普通turn真实HTTP匹配原history、自动registry11事件/completed，原manual始终查无记录。反例通过不称恢复验收，六项open、13条M partial、X03 partial、X08 blocked及目标active保持。

同完整local装配再补真实WebSocket在途断连，正常signal/强制迟到消费两组均客户端manual事件0、服务端持久唯一aborted/零replacement、4个原结果帧未发送。重连及独立重启的原run查询仍空、重试拒绝且无写入/模型调用；恢复普通HTTP精确17消息、raw21→44及正式restore通过，同registry自动11事件。断连结算点runtime仍active/lease1，不能冒充整个Gateway卸载或命令结果已恢复；前置探针误配终帧失败保留。全部既定partial/blocked/open与目标active保持。

完整local装配的保存成功后结果丢失另已实跑：首manual结果帧send前terminate真实socket，client事件0/4帧未发送；JSONL保留单boundary20/七消息snapshot、manual success22，boundary无runtimeCommit。重连与独立恢复原run查询空、同ID重试拒绝且raw22不变/模型0；普通续跑实际HTTP精确采用原snapshot加input八消息，raw22→45/正式restore通过，自动registry11事件/completed。保留业务成功不等于原客户端终态恢复，六项open及全部门禁状态不升级。

X08 default scheduler 取消竞争补证：`B_NATIVE_SCHEDULER=1` 的无断线与响应丢失/重连两态均真实经过 permission allow、工具追加和 provider 请求各一次；无断线保存两条同 call 错误补偿，断线保存零结果，均为单 `cancelled` operation 与 `aborted` host。独立 JSONL diagnostics 为空，但 Context/completed pairing 仍拒绝或保留未配对 call；runtime trace 两态均 `complete/reconstructable=true`。该证据把执行事实、补偿投影、Context 配对和 trace 完整性分开记录，推进 X08/UNI 局部边，不关闭 B-X08-001、两个原 P1 或其他既有问题，X08 继续 blocked。

同一 default scheduler 取消双态继续做独立 continuation：无断线 child 在 sidecar terminal payload 阶段以 `Unpaired tool result` 拒绝，断线重连 child 在 `requestRouted` 以 `Context contains unpaired tool calls` 拒绝；两者均未再次执行工具，HTTP 分别为 0，原 cancelled operation 保持不变。该结果补上跨进程 admission 边，不能把新 turn 的拒绝或模型前失败解释为旧 operation 结算，X08 仍 blocked、模块仍 partial、问题台账保持 open。

X04 联合边再补一条最小控制事实：旧 generation 完成 prepared 后被替换并排空，再以已取消 signal 进入 stream 时，旧 generation dispose=1、replacement provider attempt=0、events=0。该结果只说明已取消入口短路，不关闭默认 Loop prepared 绑定失败或 materialize 取消信号缺口；B-X04-001/P2、X04/UNI partial/blocked、五个 P1 open 与 goal active 保持。
权限 deny 组合进一步接入原生 project storage 和三个 `resumeAgentSession` recovery child：原链路只做一次 permission check，实际 execute/文件副作用为 0，持久 deny audit 与 domain `tool_result(error)` 均保留；replacement 早于 projected tool message，旧 operation 为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`。old/new/new_again 分别为 `duplicate_turn_start`、带 receipt 的同 call 错误补偿、真实 HTTP success，三个恢复均不执行工具，目标文件始终不存在；新请求的 tool 内容为 `[result truncated]`。这只补 X08 的 deny/admission/补偿边，不关闭 B-X08-001、B-M16-001、旧 operation settlement 或共同验收。

C 组真实 permission-abort 复验进一步确认：真实 provider/Gateway 的 permission pending 在 abort 后由 `1→0`，迟到 allow `delivered=false`，工具副作用为 0；同一 tool call 却持久化两条带独立 receipt 的错误结果，Context/生产 pairing 拒绝第二条，下一 turn 与冷重开均在 provider 前以 `agent_invalid_state`/`Unpaired tool result` 终止。该链增强 B-X08-001/B-M16-001 的跨组共同证据，不关闭旧 operation settlement、取消单结果结算或 X08 的 blocked 状态。详见 [evidence](evidence.md#c-组真实-permission-abort-与下一-turn-配对复验2026-10-18)。

### C 组真实 permission-deny 后续 turn 对照（2026-10-18）

真实 Qwen/Gateway/default stdio 的 deny follow-up 复跑中，首 turn permission 一次、工具执行 0、持久错误结果恰一条且带单一 receipt/operation；首 operation completed，冷 reader 的 read/replay diagnostics 均为空。下一 turn 真实 HTTP 恰一次并 completed，迟到 allow 为 `delivered=false`，三笔 receipt、usage 和 122-entry 冷重放逐笔一致。该正常对照说明 deny 的单结果投影和 continuation 可收敛，与 abort 的同 call 双错误结果及下一 turn `Unpaired tool result` 形成明确边界；不关闭 B-X08-001/B-M16-001 的取消、orphan/duplicate、旧 operation settlement、崩溃恢复或资源 drain 缺口。

### C 组真实 Responses permission-abort 协议共同边（2026-10-18）

受限 `openai-responses` 真实 provider 路径也复现同一边界：一笔 `/v1/responses` HTTP 200、终帧 usage `3522/88/3610`，permission pending `1→0`，sidecar cancel ACK 与 `agent.execute.cancelled` terminal 均可观测，迟到 allow 为 `delivered=false`，工具副作用为 0。取消后 archive 只有一个 call 却保存两条独立错误 receipt，生产 pairing/Context 报 `Unpaired tool result`；下一 turn 与冷重开均在 provider 前拒绝。该协议结果增强跨协议 B-X08-001/B-M16-001 证据，但不扩展为官方 Responses/SDK、ACP、旧 operation settlement 或资源 drain 通过。

### C 组真实 Responses permission-deny 后续 turn 对照（2026-10-18）

同一 `openai-responses` 真实 deny 控制产生两笔 HTTP 200、一次 permission deny、零工具副作用和一个 completed operation；流 call id 与续接 `function_call_output` 一致，archive 只有一个 error result，211-entry 冷 replay 的 read/replay diagnostics 为空。聚合 usage 为 `7203/199/7402`，仅作为 wire/live/durable 对照，不当作结构化费用结算。该控制为 Responses abort 双结果反例提供同协议正常边界，不关闭 B-X08-001/B-M16-001 或官方协议/SDK、ACP、旧 operation settlement、SIGKILL、nsjail、完整 drain 缺口。

### C 组 ACP permission 方向边界（2026-10-18）

ACP 方向探针 exit 0：向当前 sidecar 发送 client-to-agent `session/request_permission` 后，仅收到 `INVALID_KIND` error，未启动 Module Protocol execution。该结果只确认当前入口不接受此请求方向，不能当作 agent-to-client permission delivery 或 ACP 验收；ACP bridge、双向 permission、Gateway/SDK、真实副作用和部署缺口保持未通过，不改变 B 问题状态。

### B-M07-001 同实例生命周期三态复跑（2026-10-18）

公开 `LoopPluginRuntime` 三态探针新 child exit 0：失败 create 后同实例 retry 仍先创建新 generation 再报重复 identity；dispose 后重入无 admission 错误，却 dispose 新实例、短路 finish，并让 observe 访问两代；旧 create 取消后换新 signal 返回时，旧实例未被 runtime dispose，最终只能由探针手工清理。fresh runtime 对照正常。该复跑只增强 B-M07-001 的 fixture 生命周期证据，不是生产 composition、四场景卸载、UNI-07 资源 drain 或真实 provider 验收；B-M07-001 继续 `P1 / open`，所有既定 partial/blocked/open 状态保持。

### B-X04-001 默认 sidecar 物化绑定观察复跑（2026-10-18）

物化观察复跑的公开端口对照中，原 prepared 可物化，浅复制和 `structuredClone` 均报 host binding error。独立默认 sidecar 的 routed 窗口为 `65536`，但实际 `materializations=0`；post-routing 记录 `Prepared invocation is not bound to a host model request.` 后仍完成一次真实 Qwen HTTP 200、`success/completed`，compaction 为 `skipped`，trace 为 complete/reconstructable。该结果只强化 B-X04-001 的默认路径反例，不证明预算物化、取消/断连或修复；B-X04-001 继续 `P2 / open`。
X09 replacement 控制面再补：Steer durable save/claim 后原 sidecar 被 SIGKILL，新实例对旧 `requestId` 的 `status` 返回 `UNKNOWN_REQUEST`，对原 `streamId`/binding 的 `resume` 返回 `CURSOR_EXPIRED`；宿主 durable ledger 仍为 `result_unknown/SIDECAR_INSTANCE_RESTARTED`。新 operation 真实 HTTP 仅一次且原 Steer 恰一次进入请求，不能当旧 operation settlement、mailbox ack 或旧 stream 恢复；B-X09-001 继续 P1/open。

### 原 owner 存活时独立恢复的新 turn（2026-10-18）

[宿主崩溃命令](reproduce-host-crash.md)新增 `B_HOST_LIVE_OWNER=1 B_HOST_LIVE_NEW_SCOPE=1`，工具与 Steer 两态均 exit 0：原宿主暂停于 durable save 后、module 响应发送前，第二个原生 `resumeAgentSession` owner 对同一 session 提交不同 turn/run/operation，均单次 execute/prepare/真实 Qwen HTTP200、单 success。JSONL 分别 `68→89`、`17→38`，独立正式 restore diagnostics 为空；原 facts/operation/entries 前缀不变，旧 ledger 仍 incomplete，原 sidecar 仍 running。实际新请求保留旧 accepted input，却不含旧 assistant/tool 或已保存 Steer，不能以新 success 证明旧结果投影、Steer 交付或 operation settlement。前置提取失败与首轮过时计数断言失败均记入 [evidence](evidence.md)。

这补充直接原生 Session 入口在原 owner 死亡前的 admission/投影边界；未运行 Gateway/router 并发裁决，也未让原 owner 恢复写入，不能推为多 writer 安全或全 session fencing 缺陷。沿用 D 的 X12 恢复/admission 与 B-X08/B-X09 责任边，不新增问题；模块 `partial`、X08 `blocked`、五项 P1 与一项 P2 `open`、原目标 active 保持。

### 第二 owner 完成后放行原 owner（2026-10-18）

同一命令再加 `B_HOST_LIVE_RELEASE=1`，工具/Steer 两态均确认：第二 owner 完成新 turn 后，原 owner 继续执行并 success，两笔 operation 均保存 completed；但原 writer 未吸收第二 owner 的新序号，物理 JSONL 分别出现 `89→69`、`38→18` 回退。reader 无诊断，独立正式 restore 与冷 `resumeAgentSession` 均以 `sequence_not_increasing` 拒绝，模型/runtime 调用为 0。工具只执行一次且补出原结果投影；Steer 原 receipt 仅一份、原 owner 报一次 applied。这些局部成功不能替代持久恢复，详见 [evidence](evidence.md)。

这将上一节未放行 owner 的观察推进到真实 provider/TCP 下的旧 writer 续写反例，沿用 [A-PERSIST-001](../A/issues.md) 与 D X12，不新增 B 问题、不修改相邻台账；直接 Session 多 owner 的人为调度不能当作公开 Gateway 默认可达或同时 append 已验收。模块/UNI/X 和六项问题状态保持，目标 active。

### D 组实际进程死亡后的结果内容共同核对（2026-10-18）

新增 [只读核对脚本](verify-d-recovery-evidence.mjs) 和 [独立结果](artifacts/d-recovery-independent-query.json)，直接检查 D 已保存的原 session/前后快照、模型请求、stdio module 收据与实际文件。故障组旧 success fact seq21 保留，模型只收到 `[result truncated]`；新请求 seq34 后 seq40 保存同 call 的 error 补偿、child 收到对应 receipt，旧 ledger 仍 unknown。健康组模型收到原 success raw、无新增补偿；两组新 turn success、domain/replay/pairing 均通过，文件均未重写。该结果补 M16/M05 与 D X07/X12 的内容一致性边界，不能只以配对或 receipt 存在称恢复通过。

本轮是独立进程只读复核已保存的实际 Gateway/stdio/内置工具证据，模型为 deterministic fixture，未新发 provider HTTP 或重跑 D 恢复/修改 D 原 session。沿用既有问题和责任边，不新增 B ID；模块 partial、X08 blocked、六项 open 与完整目标 active 保持。

### 实际 CLI 协议入口与剩余门禁（2026-10-18）

[实际stdio CLI探针](verify-stdio-protocol-boundary.mjs)父29451/child29461 exit0：默认factory无注入，Module hello成功；ACP initialize/new/prompt与正确无id cancel notification均仅返回Module INVALID_KIND，非JSON-RPC response。这将C同进程server负向证据推进到实际CLI，但不是ACP交互、取消或drain验收；当前ACP合同明确adapter未实现，不新增协议缺陷ID。

[协议及完成依赖矩阵](protocol-gates.md)分别列明Module stdio/TCP、Gateway、SDK、两类provider wire和ACP，并逐项关联四场景、X02/X03/X04/X08/X09及UNI-01–08的直接证据与剩余条件。它不把登记齐备当完成；六项open及所有既定partial/blocked状态保持，目标active。

### 权限等待期间主动卸载（2026-10-18）

[真实Gateway/default stdio探针](verify-permission-dispose.mjs)在Qwen权限pending时调用原local.dispose并保持WS：返回回调首次await前project disposed/lease0、已观察stdio退出，pending1→0、迟到allow=false、工具0。但同call保存两条不同receipt的错误结果，冷reader domain通过而Context/completed pairing拒绝；operation cancelled与唯一aborted终态不能证明结果投影有效。wire HTTP200/usage3477/28/3505，aborted usage{}。

首轮无拒绝监听器时默认post-turn维护访问disposed registry导致父32160 exit1；[失败记录](artifacts/permission-dispose-first-failure.txt)及原始归档保留。补证父32611/stdio32641/reader32657 exit0依赖显式unhandledRejection监听器，仅用于保留[完整观察](artifacts/permission-dispose.json)，不能称默认进程存活通过。沿用B-X08-001/B-M16-001与E-04共同边；资源树/恢复/全部协议未验收，六项open、模块partial、X08 blocked与目标active保持。

追加`--cold-reopen`，[独立实际Gateway恢复](verify-permission-dispose-recovery.mjs)精确重试原run时只重放9个旧事件，JSONL/旧run/events不变且无transport；新增SDK配置的冲突另作负向控制。两次新run均在provider前报Unpaired tool result，各追加9条；Gateway completed/model_error而ledger均result_unknown/TRANSPORT_INTERRUPTED，原cancelled ledger保持，34→52条原prefix/旧invocation不变、工具0。完整[加强产物](artifacts/permission-dispose-cold-reopen.json)与初次不精确重试记录均保留，不能把旧事件重放或外层completed算恢复成功，状态不升级。

### 实际 Gateway 磁盘插件启动五态（2026-10-18）

[新探针](verify-gateway-plugin-startup.mjs)以独立宿主、真实WebSocket与默认stdio CLI加载临时ESM插件：healthy显式stop成功；missing/API1在import前拒绝；第二create失败清理第一实例；排序循环在两create后检测并逆序dispose。五态JSONL/domain/Context/pairing和client/durable事件一致，provider tripwire0，结果与PID见[产物](artifacts/gateway-plugin-startup.json)。这是实际装配加确定性停止策略，未请求模型，不作真实provider验收。

现行plugin.json身份/API/entry不等于目标required/optional/safety manifest；循环检测发生在create后，局部dispose也不证明外部资源回滚、持久状态迁移或生效回执。该证据增强启动/UNI-04调用边，仍不关闭B-M07-001或升级任何partial/blocked/open，目标active。

追加`--drift`两态：host describe后、握手observer内显式修改临时manifest版本或删除entry，实际child均在插件import/create前拒绝；已accepted的operation落result_unknown/TRANSPORT_INTERRUPTED，Gateway则completed/model_error。恢复文件后新run用新stdio/binding显式stop成功，旧unknown保持；精确旧请求仅重放原5事件，日志/marker不变。初次与[加强产物](artifacts/gateway-plugin-drift.json)保留，后者记录失败marker为空、两代PID退出、9→18条旧prefix不变。该人为磁盘时序补装配/替换与D X12共同边，不是自然热更或旧operation已结算，状态保持。
