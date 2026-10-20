# B 组协议覆盖与完成依赖

## 当前结束条件（2026-10-19）

本页原“完成依赖”是实现符合/产品验收门禁。依据[用户修订目标](README.md#当前审查目标与完成标准2026-10-19-修订)，本次审查以[coverage四态矩阵](coverage.md#符合性审查口径与范围2026-10-19)为结束依据：全部适用条款有来源、代码覆盖、证据/缺口、责任和复验条件即可审结；不要求本范围修复产品或替相邻组验收。Module stdio/TCP、Gateway、SDK、Chat/Responses及ACP的已有证据与反例仍按本页分层保存；不支持的可选resume/ack已核对明确拒绝，目标ACP未接入判不满足。真实插件状态新增见[三批原产物](evidence.md#真实-provider-插件状态续传与冷重开2026-10-19)，冷reset不等于持久恢复。

Module stdio/X08/UNI-03/05/06/08补[同ID冲突三态](evidence.md#默认-scheduler-结果边的同-id-冲突三态2026-10-19)：真实provider/default stdio/原生Bash后由审计改scheduler结果数组；domain仅首项，第二同ID拒绝，capability错误映射单模型error，第二HTTP消费错误，最终completed及15事件冷查询一致。duplicate-first可先保存冲突内容，故单副作用/Context配对/流终结不证明原结果语义正确；非默认scheduler自然产出重复、非M16直接静默丢弃修复，全部既定状态保持。

Module stdio/X08补[投影确认未知原实例控制](evidence.md#投影确认未知终帧前的同实例控制查询2026-10-19)：真实原unknown final已由child生成、尚未交Host时，同request status state=resolving/outcome=result_unknown，两次完整相等；按原binding/stream/连续cursor请求resume/ack均明确unsupported，公告一致，raw/effects不变。之后原Host ledger unknown/Gateway interrupted8事件、独立冷receipt与查询保持。对照completed/completed及15事件分列；不把resolving状态标签当自动reconciliation或默认Module恢复能力，全部既定状态保持。

X08/UNI-03/05/06/07/08补[真实原writer重复提交查询](evidence.md#投影确认未知后的原-writer-缓存与持久查询2026-10-19)：原success投影已存后，原提交端口仍缓存unknown拒绝、同Promise/同Error，原native query与新writer却能读取该事实/receipt；重复提交入口query/save均0，HTTP/wire/工具计数无新增，Gateway/SDK查询完整保持。是审计主动直接调用原writer端口，不是Module自动retry/resume/ack、Context repair或原operation仲裁；四场景与全部既定状态保持。

Module stdio/Gateway/SDK及X08补[投影确认未知后原路径恢复](evidence.md#成功工具投影确认未知后的原路径公开恢复2026-10-19)：旧turn拒绝且零wire/prepare/HTTP/工具，新turn经新default stdio真实HTTP1完成；故障新HTTP仅两user，旧unknown未结算。之后父进程及独立reader原WS/SDK查询/重放旧run仍interrupted/8事件，正常对照completed/15事件；冷查询Session创建0。父runner比较失败与独立核验通过分列，非Module resume/ack、旧执行恢复或完整四场景/UNI验收，全部既定状态保持。

Module stdio/X08/UNI-03/05/06/07/08补[投影提交确认未知](evidence.md#成功工具投影保存后确认未知与原收据冷查2026-10-19)：真实execute_batch成功→persist_message原生保存成功投影→原commitOperationId的AGENT_LOOP_RESULT_UNKNOWN响应→sidecar同身份unknown final→Host ledger unknown→Gateway interrupted/SDK unknown。故障HTTP1、无turn_result，独立原路径receipt save0、冷配对及8事件精确重放通过；原执行未恢复，非Module resume/ack或物理盘故障，全部既定状态保持。

X08/UNI-03/05/06/07/08补[原路径投影receipt查回](evidence.md#工具投影-receipt-原路径冷恢复与冲突控制2026-10-19)：原真实两态default stdio结束后，独立native storage正式restore，按投影operation/input查回同receipt，重复与新writer一致，冲突拒绝/save0。Gateway15事件冷重放与SDK E-05保持；这是宿主持久提交入口的查询控制，不是Module resume/ack、旧执行结果仲裁、Context repair或新协议能力。只补跨重启局部证据，四场景/UNI/全部既定状态保持。

Module stdio补[新CLI旧request/stream实测](evidence.md#新默认-stdio-进程查询原业务身份与宿主持久冷读2026-10-19)：原真实两态自然完成/旧child退出后，新默认CLI仅hello/capabilities/status/resume/ack/status，instance/generation均换，原request UNKNOWN_REQUEST、原stream resume/ack unsupported。原JSONL/effects/Registry无变，原Host ledger及Gateway独立冷读保持；只证明此跨进程控制边界，未自动恢复原server索引、未迁移stream或结算确认未知，不升级四场景/UNI/既定状态。

Module stdio补[真实终帧前status/resume/ack实测](evidence.md#默认-stdio-真实终帧前的-statusresumeack-控制请求2026-10-19)：正常与保存确认未知两态均以真实原binding/stream、连续已交付前置序号发控制；status completed前后相等，resume/ack明确RESUME_UNSUPPORTED/ACK_UNSUPPORTED，原raw/effects不变，原final原样继续交付/Host completed。默认公告和实际拒绝已同批核对，不能据此计resume/ack支持、自动reconnect、旧unknown仲裁或完整四场景通过；全部既定状态保持。

Module stdio/X08/UNI-03/05/06/08补[sidecar死亡后原路径恢复及旧Gateway冷读](evidence.md#x08-sidecar-死亡后的原路径恢复与旧-gateway-独立冷读2026-10-19)：同次真实两effect/domain2→child SIGKILL→host unknown/error→关闭旧writer→独立公开resume新binding→failed补偿→真实新completed→独立旧WS/SDK精确查询重放。原86条/两行effect/Registry保持，最终118条Context通过而HTTP仍仅占位、旧unknown不变；冷查询不创建Session/不重execute。只补原路径恢复与旧消费者先后顺序，默认Module resume/ack、旧owner仲裁、完整四场景/跨组签认和状态保持未通过。

Module stdio/X08/UNI-03/05/06/08补[死亡历史公开resume三态](evidence.md#x08-sidecar-死亡历史公开-resume-补偿与真实-http2026-10-19)：默认协议resume/ack仍未启用，实际调用是宿主公开resumeAgentSession与新execute。旧turn拒绝；guard failed final缺AgentLoop result导致新unknown，native failed final含合法error/messages且补旧call错误、host新failed；后续新execute completed/真实HTTP1。HTTP仅占位正文，旧unknown与两success未重新结算；该运行断连历史/新binding恢复局部证据不关闭四场景整体、主动卸载/替换资源屏障或相邻签认，全部既定状态保持。

Module stdio/X08/UNI-03/05/06/08补[双结果保存后实际SIGKILL](evidence.md#x08-双成功结果保存后-sidecar-sigkill-与未配对恢复2026-10-18)：宿主存活，两真实effect/domain success保存后杀默认child、原回调返回再发送失败；host ledger unknown/无原final、Gateway completed/model_error/9事件。正式Context pairing拒绝，两批原86条无projection；诊断cold Gateway重放零执行不证明Context恢复或未知结算，运行断连局部真实切点已补，四场景整体和既定状态保持。

X08/UNI-03/05/06/08补[恢复后SDK新run登记及双run冷读](evidence.md#x08-原路径恢复后-sdk-提交新-run-与新旧-gateway-冷读2026-10-18)：SDK runs.start实际WS提交新run，默认stdio/真实HTTP2/原生工具2，live completed与Registry completed18事件一致、精确请求跨进程重放无重执行。SDK get/observe通过而新runs.result E-05失败，旧run unknown/ledger incomplete保持；缺新run Gateway登记这一局部证据已补，完整查询/恢复仲裁/四场景及状态仍未通过。

X08/UNI-05/06/08补[重交后独立Gateway再查询](evidence.md#x08-新-turn-真实重交完成后的独立-gateway-再查询2026-10-18)：原路径新run完成、effects四行后，独立进程重开原Gateway/WS/SDK，旧get/reattach/events/result和12事件精确重放与重交前完整相等、Session creation0；最终183条/effects/Registry原文不变。查询消费已覆盖此先后顺序，旧ledger incomplete/SDK unknown未结算；新run Gateway登记、Module resume和全部门禁仍未通过。

X08/UNI-03/05/06/08补[新turn重交原任务](evidence.md#x08-宿主崩溃恢复后以新-turn-重交原任务的真实副作用2026-10-18)：旧turn精确retry在prepare/wire/HTTP/工具前拒绝；显式新turn新binding经默认stdio、真实HTTP2、原生Bash2，effects2→4行。旧85条/原receipt/ledger incomplete保持，新run completed不仲裁旧run。不同operation再执行与同run协议去重分别登记；未覆盖自主重试/Module resume或新Gateway run，四场景与门禁状态保持。

X08/UNI-03/05/06/07/08补[第二真实HTTP完成后host crash](evidence.md#x08-第二真实模型请求完成后宿主-sigkill-与恢复排除2026-10-18)：原HTTP2/完成日志2，第二请求含两success，原provider响应B_RECORDER_DONE已完整但审计缓冲未交sidecar；kill后原85条无terminal，恢复107条旧incomplete不变、新HTTP仅两user。该切点证明provider消费仍不足以结算宿主operation，不覆盖默认无包装交付/Module resume/全部四场景，全部既定状态保持。

X08/UNI-03/05/06/07/08补[成功projection后host crash](evidence.md#x08-成功结果投影已保存后宿主-sigkill-与恢复排除2026-10-18)：两success和双结果单receipt已存、下一prepare已见结果后kill，旧89条/ledger incomplete；Gateway原12事件含两success、SDK unknown，原路径新HTTP仅两user。结果receipt和live成功不证明恢复模型可消费，最终111条旧incomplete未结算；仅该crash切点，人工stdio/SSH清理不计drain，四场景整体与X03/X08/既有问题状态保持。

X08/UNI-03/05/06/07/08补[部分保存切点host SIGKILL](evidence.md#x08-第一结果保存后宿主-sigkill-与原路径恢复2026-10-18)：真实两effect/domain1后kill，原86条/ledger incomplete；冷Gateway按死owner标interrupted，SDK result_unknown且原6事件重放无完成事件。原路径resume新HTTP只含两user、最终108条旧incomplete未改；新成功不补工具事实/仲裁，存活stdio/SSH手工清理不算drain。补host crash/restart局部真实链，不扩为Module resume、全部runtime disconnect/主动卸载/替换、物理盘故障或完整四场景通过，既定状态保持。

X08/UNI-03/05/06/08补[原路径独立进程恢复](evidence.md#x08-部分保存后的原路径独立进程恢复与旧-registry-保留2026-10-18)：原Session/writer/stdio关闭→独立进程原storage路径resume→新HTTP/日志→原Gateway旧run查询重放同批完成；故障旧unknown/domain缺失及Registry completed/model_error保持，副作用与Registry原文不变。该局部原路径恢复补导出导入限制，不等于Module resume、宿主崩溃、在途替换或未知仲裁；四场景和UNI门禁保持。

X08/UNI-03/05/06/08补[部分保存历史公开resume](evidence.md#x08-部分保存历史的公开-resume-与旧-unknown-保留2026-10-18)：故障92→93（旧turn拒绝加metadata）→114条，新turn新binding/真实HTTP1/工具0，旧domain1/projection2和ledger unknown均保持；下一HTTP精确消费两个错误投影。新provider日志导出关联证明实际后续消费，不证明第二success事实恢复、未知结算或全部来源/费用/四场景验收。非Module resume/reconnect或原路径恢复，全部门禁保持。

X08/UNI-03/05/06/08补[保存前部分结果拒绝](evidence.md#x08-真实双结果第二条保存前拒绝与-step-屏障2026-10-18)：故障两态两次真实Bash但只存第一domain success，错误投影配对通过；第二prepare/公开model_request_started不等于第二HTTP，实际在旧step未结算屏障前停止，随后settlement failed/failed final无result，原ledger unknown而Gateway completed/model_error。92条正式恢复/15事件原样冷重放只复现分歧；不证明原unknown收敛或四场景startup/disconnect/unload/replacement已通过，全部门禁保持。

X08/UNI-03/05/06补[真实同批双结果第二确认未知](evidence.md#x08-真实同批双结果的第二条保存后确认未知2026-10-18)：真实provider同响应两call、默认stdio单execute_batch2、两条success持久事实被整批错误投影覆盖至模型请求和Gateway live；两态103条正式配对通过、18事件冷重放无重执行不证明语义一致或unknown收敛。首请求parallel/auto、第二none且无tools为明确控制，不属于自然重试策略验收；运行时确认失败局部反例不覆盖startup/disconnect/unload/replacement四场景，全部状态保持。

X08/UNI-03/05/06/08补[native resume真实新请求](evidence.md#x08-确认未知原始历史的-native-resume-与新请求消费2026-10-18)：70/71条原始JSONL保持，旧turn重试在prepare/stdio/HTTP前拒绝但各加metadata1；新turn各HTTP1/工具0，原成功或错误投影精确进入新请求。恢复后的可执行性和旧operation仲裁分列；无原路径恢复、Gateway新turn或旧unknown结算，状态不变。

X08/UNI-03/05/06补[Gateway与独立进程旧run重放](evidence.md#x08-真实-qwenbash-确认未知的-gateway-消费与独立进程重放2026-10-18)：两态真实单副作用、两HTTP，15个live/durable/replay事件精确相等；冷Gateway零Session creation、JSONL/副作用不变。故障原unknown已被投影为普通工具错误/host completed，重放只复现旧结算，不恢复未知；SDK get/observe通过而result受E-05失败分列。无实际恢复执行/物理崩溃或owner仲裁，四场景及门禁状态不变。

X08/UNI-03补[真实保存确认未知](evidence.md#x08-真实-qwenbash-结果保存后确认未知的默认-stdio-传播2026-10-18)：单次Bash副作用、单durable success及单错误投影receipt并存，不能以单写、正式配对accepted或真实第二模型/host成功通过unknown门禁。原module response缺outcome/final、原operation completed，无未知仲裁/旧operation恢复；运行失败传播局部反例不覆盖四场景，全部状态保持。

replacement补[stdio unregister控制](evidence.md#x04-session-stdio-prepare-后撤销-provider-与重新注册2026-10-18)：已prepare旧调用无HTTP明确failed，原child消费failed估算账、14条正式历史；新注册后新turn成功、最终36条保持旧前缀。旧trace缺attempt/log不是unknown业务终态，新trace完整也不关闭原replace代际绑定，四场景/UNI状态保持。

active unload补[退役清理拒绝传播](evidence.md#x04-session-stdio-旧代清理拒绝的关闭结果传播2026-10-18)：原Session/stdio旧流完成后old disposer故障使retired rejected，首次/重复registry.dispose仍fulfilled，业务22条/completed及provider/query可正常。业务终态、局部新接纳拒绝、清理结果与整体关闭Promise分别核对；本批未达到清理失败聚合门禁，状态保持。

active unload补[原Session/stdio退役流](evidence.md#x04-session-stdio-旧流退役与-registry-dispose-返回屏障2026-10-18)：首B后replace/registry.dispose返回，旧retired未完、原10条incomplete/stdio活，新acquire已拒绝；放行原流后22条/completed/单receipt和完整provider/trace成立。停止新接纳与旧代drain分列，显式registry owner不是project shutdown，四场景/UNI仍partial。

replacement补[实际Session/stdio generation切换](evidence.md#x04-session-stdio-prepare-后替换-provider-generation2026-10-18)：原prepare1→替换await retired→原prepared由stream2执行，新turn2→2。两次原child settle/Loop、43条正式恢复与双producer/provider日志同次核对；显式registry替换非自动project reload，借用registry不归Session释放，旧实现绑定/明确拒绝门禁仍未通过，状态保持。

active unload补[原生内存writer对照](evidence.md#x04-原生内存-writer-下-dispose-后再次真实执行2026-10-18)：直接Session.dispose后原turn cancelled、同Session新turn重新默认stdio/execute/HTTP并completed，14→36条内存记录独立核对。磁盘writer拒绝与Session停止接纳不同，内存成功不补持久屏障或旧incomplete；无Gateway/handle、第二轮provider日志或冷恢复验收，全部门禁保持。

active unload补[dispose后同Session新turn](evidence.md#x04-dispose-后同-session-新-turn-的接纳与持久拒绝2026-10-18)：原dispose后再次submit，started/setup/turn_started先交付，随后transcript error且无terminal；新增execute/wire/HTTP/JSONL均0。资源关闭造成写失败与显式停止接纳分列，不把后者计为通过；旧incomplete/全部门禁状态保持。

恢复入口补[dispose原JSONL公开resume](evidence.md#x04-dispose-原始历史的公开-resume-与新-turn-对照2026-10-18)：原turn在sidecar前拒绝，wire/HTTP0、只追加metadata；新turn单execute/真实HTTP/完整assistant，旧started/accepted没有新terminal。正式恢复和新trace可用不协调旧operation，不是Module resume/reconnect或原路径storage恢复，UNI/四场景状态保持。

Module stdio active unload补[原Session.dispose首delta](evidence.md#x04-真实模型在途-sessiondispose-与持久终态屏障2026-10-18)：cancel reason=session_closed且ack/合法cancelled final同原身份，host成功账仍在；Session消费者无terminal，writer关闭使持久提交拒绝，10条ledger incomplete。业务wire、消费者交付、持久终态与dispose返回四边分列，不从trace complete或最终child退出判定drain通过，四场景/UNI保持partial。

Module capabilities补[原server三态公告不兼容](evidence.md#x04-原-server-公告能力不兼容的真实-stdio-拒绝2026-10-18)：真实hello/capabilities各请求/响应共四帧，版本和binding合法，原client拒绝execute disabled、batch-only及plugins1；无execute/factory调用/模型/HTTP。三组6条正式恢复和直接child释放已测，临时入口非默认CLI，未验全部启动装配资源回滚或其他协议版本兼容。

Module startup补[缺失端口与真实stdio身份拒绝](evidence.md#x04-必需模型端口缺失与真实-stdio-身份拒绝2026-10-18)：运行时model/execution缺失在connect前失败，无wire；配置expectedModuleId不符时真实hello响应后拒绝，无capabilities/execute。各6条domain恢复accepted且没有operation_started，不能称accepted后取消/unknown协调或streaming能力不兼容验证；激活回滚与四场景门禁保持partial。

Module stdio补[相同factory观察的正常终态](evidence.md#x04-stdio-同观察包装的正常结算与正式恢复对照2026-10-18)：零cancel、原settle call.return与host response同账；原Loop/wire相等，宿主持久terminal只增加已核实moduleId，文本receipt仍原消息。三类双producer查询关联完成provider日志，但无账单冷恢复或完整来源mapping；正常对照不充四场景故障通过，门禁保持。

Module stdio补[取消后原消费者观察](evidence.md#x04-stdio-取消后的原-callmodule-拒绝与-loop-返回2026-10-18)：相同preparation的close/settle请求确实上wire且host成功响应，但原child callModule均SidecarAbortError；合法cancelled final与原Loop返回一致。临时factory仅委托/记录，未改变协议或取消策略；未包装基线、观察批次及正式恢复分列，不据账单response认证原消费者或持久费用交付，既定门禁保持。

Module默认source stdio补[首delta后公开session.abort](evidence.md#x04-默认-stdio-首-delta-取消的双-producer-与持久终态2026-10-18)：cancel ack/合法cancelled final、成功settle response与14条domain/ledger恢复共同核对；双producer查询complete但provider_log_reference_missing/不可重建。source/tsx、空工具与显式snapshot sink边界保留，零assistant与直接Loop文本提交不同；不认证发行包、Gateway/SDK、恢复执行或全树卸载。

Trace query补[真实Loop关闭/取消同sink](evidence.md#x04-关闭与取消后的正式-trace-消费和-context-收据2026-10-18)：独立turn/model/message查询保留provider日志缺口，abort原receipt关联单Context mutation；complete与reconstructable分类分列。单producer、直接模块bridge、显式snapshot sink不认证默认stdio/TCP、CLI/SDK或持久账恢复，X04与UNI仍partial。

模型消费补[完整Loop return/abort](evidence.md#x04-完整-loop-首-delta-后-return-与-abort-的账单和持久边2026-10-18)：真实首delta后两入口均等待受控cleanup，本地cancelled账重复可查，provider审计仍pending；abort有单文本receipt/唯一aborted，return无turn终态。直接bridge没有wire/Session恢复，不能冒充Gateway主动卸载、远端计算停止或持久账完成，X04/UNI仍partial。

Model公开端口补[prepared复制消费](evidence.md#x04-复制-prepared-的-stream-与账单消费者边2026-10-18)：原对象/浅复制stream_next及重复settle沿原preparationId成功，clone新ID被dispatcher拒绝且HTTP0；materialize另要求原对象context。调用直接进入原生dispatcher，无stdio/TCP线、默认Loop或重启证据；局部账单仍estimated，不升级X04/UNI-05/06/08或关闭B-X04-001。

该批已按[joint-verification的X04四场景/UNI逐项对应](joint-verification.md#x04-四场景证据对应)核定：clone不是startup/replacement，终态finally不是在途unload，历史额外TCP四态不是默认Loop物化。preparation WeakMap与dispatcher三Map的scope/settle删除/dispose清理分列，完整四场景与八项UNI仍未通过；C原来源/generation/signal/settlement责任不由B新编号代替。

默认stdio卸载补[普通后代进程](evidence.md#sidecar-退出后的插件普通子进程与人工清理边界2026-10-18)：直接child已终止，插件未注册Node子进程仍活且listener可连接，由探针人工清理。8条/cancelled保持不代表全树释放；资源Port/内置工具/执行provider/Linux边仍未验收，所有既定状态保持。

默认stdio关闭补[忽略SIGTERM后的SIGKILL](evidence.md#忽略-sigterm-后默认-stdio-升级-sigkill2026-10-18)：两个默认等待期限分别观测5000/5002ms，已知cancelled保持；SIGTERM后端口可达、SIGKILL后关闭。不是accepted无final的unknown，也不证明插件dispose/后代/外部资源排空，所有既定门禁状态保持。

默认stdio关闭补[create持续不返回](evidence.md#create-持续不返回时的默认-stdio-终止边界2026-10-18)：合法cancelled final后stdin关闭，5000ms后SIGTERM生效；端口退出式释放与插件dispose分别登记。未执行SIGKILL/整个资源树排空，已知E-04与submit交付屏障仍在，模块及UNI保持partial。

Module stdio初始化取消补[实际Gateway迟到create/listener](evidence.md#完整-gateway-初始化中-dispose-与迟到实例真实-listener-释放2026-10-18)：session_shutdown cancel与合法cancelled final身份一致，迟到实例释放真实listener后child正常exit0；无hook/provider/tool。dispose回调submit未完、E-04未处理拒绝仍在，不能以8条domain/Context accepted关闭主动卸载、全资源drain或M07重入门禁。

SDK运行入口补[真实start/handle链](evidence.md#正式-sdk-发起运行后的-unknown-消费与精确重试2026-10-18)：正式SDK→WebSocket→default stdio factory版本失败，handle failed与ledger unknown、get completed/model_error并存，result仍scope报错。精确SDK重试四事件相同、零执行零写；并非权威unknown恢复，不补冷重连/多客户端全顺序或ACP验收，UNI-05/06/08仍partial。

Module stdio pluginState补[升级拒绝链](evidence.md#插件升级拒绝旧状态后的缓存替换2026-10-18)：execute传旧v1、合法failed final含result/messages但state为空、下次execute为空。wire可表达known failed，与factory无有效result的unknown分开；这条链未实现目标迁移/失败保留旧缓存，无冷Gateway、真实模型或工具验收，M07/UNI-07继续partial。

Module stdio pluginState补[实际计数状态](artifacts/gateway-plugin-state-reopen.json)：final携snapshot、同Gateway后续execute续传成功；独立Gateway重开create无旧state、计数重置。wire可携带state不等于持久状态owner/迁移能力，不能以三轮success关闭M07替换与UNI-07。

SDK资源查询追加[真实三态冷重开](artifacts/gateway-plugin-sdk-reopen.json)：runs.get/observe按project scope读同源Gateway记录/events，runs.result旧/新都run_not_found，沿用E-05。使用正式仓库SDK及真实WebSocket，不是官方provider SDK认证；不绕过默认scope丢失，也不把查询失败当unknown已传播。

Gateway WebSocket/默认stdio追加[三态独立进程冷重开](artifacts/gateway-plugin-cold-reopen.json)：旧run/events同源、精确旧请求完整重放且零执行零写；新binding/run正常但旧unknown保持。该局部consumer恢复不认证SDK/ACP、默认module resume、执行后副作用恢复或旧operation reconciliation。

Module stdio补[accepted后SIGKILL实际对照](artifacts/gateway-plugin-accepted-kill.json)：同Gateway入口下原operation无final、stdout EOF及child signal SIGKILL，host unknown lastAppliedSequence=-1。该真实死亡与插件failed final/原server status failed批次分列，不以相同TRANSPORT_INTERRUPTED合并原因；无effect/provider的新binding成功不关闭旧unknown。

Module stdio默认启用的status补[主动诊断实测](artifacts/gateway-plugin-drift-status.json)：原requestId查询返回server failed，与同次host unknown/Gateway model_error并存。该控制响应不是完整AgentLoop terminal，也不证明默认client会协调或修复旧ledger；被动wire与主动status批次分开保留。

Module stdio补[两态failed final旁录](artifacts/gateway-plugin-drift-wire.json)：同operation/request的accepted与缺AgentLoop result/messages的failed final完整可查，host随后关闭stdin且child exit0；host durable unknown/Gateway普通error分离。该实测不替代sidecar status查询、真实EOF/SIGKILL或其他协议入口，也不关闭旧unknown/升级门禁。

双方实际符号、同身份输入和逐项联合断言见[joint-verification.md](joint-verification.md)。它细化下表的X边/四场景/UNI依赖，不增加协议通过项；factory failed final与真实EOF分开，新的binding/run成功不结算旧operation unknown。

本表根据当前工作树合同和已执行证据登记，不将传输、provider wire、Gateway、SDK、ACP 合并计分。模块保持 partial，X08 blocked，既有五 P1/一 P2 open；下述“局部证据”均不构成完整验收。

## 当前协议入口

| 面 | 当前可核对证据 | 未达到的完成条件 |
| --- | --- | --- |
| Module Protocol v2 / stdio | 实际默认源码CLI子进程Module hello成功；另有真实Qwen、默认stdio、Gateway保存/取消/崩溃/恢复证据，见[evidence](evidence.md) | 默认CLI未启用resume；B-X08/B-X09取消结果和交付、unknown结算及全资源drain未通过。握手成功不能证明执行、排空或恢复 |
| Module Protocol v2 / TCP | 显式协商resume/ack/receipts的独立sidecar真实Qwen；工具/Steer保存响应重放、替换旧stream拒绝、不同owner续写，见[进程命令](reproduce-process-resume.md)、[宿主命令](reproduce-host-crash.md) | 显式capabilities不能推广到默认CLI；旧unknown/incomplete、取消配对、mailbox和多writer恢复问题仍在 |
| Gateway WebSocket | 完整createLocalGateway实际socket断连、dispose、SIGKILL及独立重启；权限卸载后的精确旧请求重放零执行，新请求provider前拒绝并持久unknown，见[恢复产物](artifacts/permission-dispose-cold-reopen.json)与[Gateway命令](reproduce-local-gateway-compaction.md) | run interrupted/replay自然结束或completed/model_error不能等于operation已结算；manual查询/重放、旧final交付、全部交错时序未通过 |
| SDK / Gateway投影 | 已有公开SDK配置重建、run查询及游标重放共同边，见[README](README.md) | 配置重建后同manual run重试有domain重置反例；scoped query/取消终态与SDK实体门禁依原owner，不以Gateway fixture或源码存在替代完整SDK验收 |
| Provider OpenAI Chat Completions兼容wire | 远端Qwen真实HTTP、原request/canonical/provider bytes及取消/恢复局部证据 | 不证明官方provider/SDK通用兼容；费用settlement、opaque来源/generation/预算物化及旧operation恢复仍未通过 |
| Provider Responses兼容wire | C真实Qwen Responses allow/deny/abort；B已共同核对abort双结果与deny正常控制 | 该服务受限兼容分支不是官方Responses/SDK认证；ID快照/流映射、usage持久结算、旧unknown仍按C原门禁，不能扩大为ACP支持 |
| ACP JSON-RPC v1 | 本轮[实际CLI入口负向对照](artifacts/stdio-protocol-boundary.json)：Module hello成功，ACP initialize/new/prompt与无id cancel全部返回Module INVALID_KIND | [ACP合同](../../acp-integration-contract.zh.md)标注目标未实现；缺经生产Gateway装配的adapter/可调用入口、标准client往返、权限/取消/内容/MCP/历史/停止释放全部验收。当前负向请求不能覆盖agent→client update/permission |

### 实际CLI入口复跑

```sh
env -u NODE_OPTIONS node \
  docs/architecture/runtime-review-20261016/B/verify-stdio-protocol-boundary.mjs
```

脚本启动实际`src/cli/pilotdeck-agent-loop-sidecar.ts`，不注入factory，不调用execute或创建Gateway/session。按顺序发送Module hello及三个ACP请求、一个正确无id cancel notification，保存完整sent/received、进程exit与stderr。ACP new/prompt在同一未协商ACP连接上的负向请求，仅用于定位协议入口；不是合法ACP会话工作流。notification收到Module error不被新增为ACP notification违规，因为当前被测端点没有声明ACP身份。

既有C method-matrix探针把session/cancel、session/update均带id从client送入Module server；本轮只补正确cancel notification和真实CLI进程，仍不把反向update/request_permission测试当作agent→client交付。本轮未新增ACP标准依赖、adapter或public schema。

## 四场景与跨边依赖

| 门禁 | 已有决定性证据 | 尚需满足的条件与责任 |
| --- | --- | --- |
| 启动缺失/初始化失败 | 磁盘插件缺失/版本不匹配在import前拒绝，非法export/create故障有局部证据；新增[真实Gateway/default stdio五态](artifacts/gateway-plugin-startup.json)：missing/API1拒绝、partial create清理、cycle创建后检测与逆序dispose；ACP合同明示未实现且实际CLI为Module入口 | M07目标manifest required/optional/safety组合、创建前依赖校验、状态迁移/生效回执未通过，现行plugin.json不能替代；ACP需合同指定adapter实现后才可测ready/版本冲突/部分失败回滚 |
| 运行断连 | 显式TCP重放不重复工具、Gateway实际socket取消/持久重放；D实际进程死亡后模型占位与错误补偿可独立核对 | M16/M04/M05恢复必须使用正确原事实并保持单结果；M10取消/迟到receipt与mailbox闭合；不能把新的turn success算原operation结算 |
| 主动卸载 | handle/Router/local.dispose返回点局部终态与已观察stdio/project lease；新增真实permission pending卸载：late allow抑制/工具0，但两error receipt令冷pairing拒绝，默认post-turn拒绝使首轮exit1；旧hookdrained=false、retiring provider漏等反例保留 | 需工具/权限/子运行/MCP/退役provider全资源树stop-accepting→drain→dispose、有效结果投影与维护错误隔离；补证运行显式监听拒绝不证明默认进程存活，空协议CLI EOF不满足业务drain |
| 替换实现/跨重启 | 旧sidecar replacement拒旧stream、原生Session不同owner真实续写出现重复sequence；完整Gateway同manual run重建后有duplicate turn反例；[插件磁盘漂移](artifacts/gateway-plugin-drift.json)在host describe后拒绝版本/entry变化，新run恢复而旧unknown保留 | A持久owner/domain恢复、D admission/reconciliation、C generation与B Context/receipt/插件state联合复验；磁盘故障注入不等于自然热更/旧operation结算，不在B审计目录实现修复或改相邻状态 |
| X02 | 完整Loop/宿主故障、late effect隔离及同runtime三态反例 | B-M07-001重入/旧generation清理与真实composition、跨owner释放未通过 |
| X03 | 真实summary取消/SIGKILL/snapshot保存与HTTP恢复；迟到summary丢弃仍pending bracket | B-X03-001终态闭合、A-COMPACT-001 unknown与manual记录/重放、保存后apply/恢复须共同验收 |
| X04 | opaque来源反例、prepared复制绑定失败、真实generation替换局部对照 | B-X04-001默认Loop物化绑定与C source/generation/cancel语义未修复；额外public-port materialize不能代替默认链 |
| X08 | 内置写取消两补偿/零结果、orphan丢失、D恢复success→占位→error差异；真实Qwen同批两call第二保存后unknown令两success投影错误/HTTP2；保存前拒绝则domain1/projection2、step屏障/HTTP1/ledger unknown | B-X08-001/B-M16-001及A-RECORDER-001/A/D结果事实/receipt/投影仲裁；单副作用、配对绿色或冷重放不证明原结果已正确使用，保持blocked |
| X09 | 正常receipt/apply/ack控制；保存后cancel/replacement非法discard；无turn_result崩溃恢复跳过Steer | B-X09-001与A-STEER-001的保存/投影/确认/恢复需按同item/receipt核对，不能重存补applied |

## UNI 完成证据

[机制复用表](mechanism-reuse.md)补目标合同要求的逐机制scope/owner/Port/创建注入/本地字段写点/状态来源/查询来源，production与审计装配分列。它是下列门禁的索引与局部源码证据，不是行为证明或共同签认。

| 门禁 | 必需的证明与当前缺口 |
| --- | --- |
| UNI-01 机制归属 | 已有owner/Port接线；跨组实际调用与唯一职责尚需共同签认，不能以多个同名实例替代共享owner |
| UNI-02 统一追踪 | 已有双producer同sink；opaque来源错误仍complete、SIGKILL producer缺end，查询标记不等于可重建 |
| UNI-03 单一写入/提交 | 需单副作用且单准确结果/收据、保存与apply一致；取消补偿、D结果内容、多writer/domain重置反例阻止完成 |
| UNI-04 装配/实例 | 需实际production composition/generation/manifest与失败回滚；M07重入/迟到create、默认prepared绑定仍open |
| UNI-05 身份/因果 | 需跨stream/binding/operation/attempt保留身份且旧操作可核定；新turn成功、Gateway去重不补旧operation终态 |
| UNI-06 查询/兼容 | 需同源完整查询与正确消费者；raw reader无diagnostic却正式restore失败、SDK/Gateway终态及manual查询差异仍在 |
| UNI-07 本地状态 | 需逐项来源/失效/重放/释放；mailbox claimed、plugin state、retiring provider、旧writer与全资源树未通过 |
| UNI-08 行为证明 | 需原协议/真实provider/真实执行world及跨owner失效路径；现有fixture、真实Qwen/macOS、Linux原FAIL与部署必须分开。未接入ACP不能计通过 |

当前审计写入范围允许补证据、定位责任和保留失败，不能实现生产adapter、修改六项缺陷或相邻模块。上述实现验收条件仍未通过；已登记为不满足或证据不足的条款可结束本次审查，不因此宣告实现验收完成。实际goal工具仍为旧objective/paused，不虚报active或complete；后续整改复验按原问题与责任执行。
