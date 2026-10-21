# M1原60来源门禁矩阵

## 最新用户范围裁决：旧sidecar暂缓，M1按调整范围通过

用户明确“先不管旧sidecar了，那个自带策略设计有问题”。当前host→指定旧sidecar的兼容实现与验收暂缓，不开发胶水层，不绕过插件能力检查。该方向真实功能失败及原证据保留，不能记作兼容通过；Windows也继续按此前要求暂缓。

此前唯一未闭问题为52及18个共享引用；在用户明确调整后的本轮范围内，已无剩余验收阻断，**M1按调整后的范围通过并收口**。这不是原全范围或全平台通过，也不取消旧侧车不兼容事实。已有Linux失败run、trace/SDK不完整和未知费用等证据边界保留。不启动后续阶段，不新增模型请求，不提交推送；心跳已停止。



2026-10-21。当前提交`a6f2fbcd8`，原dirty lock保留。身份逐一继承[原60来源](../phase-2/P0-29-evidence.md)及[R0-E编号](../gap-acceptance/R0-E.md)，不增加来源、不按测试数算完成率。原逐字条款沿每行phase-0锚点，下面“原标准”仅摘要。阶段1–2、UNI/X/四场景及SDK十场景仍为必需；阶段3–5、ACP/A2A新功能不自动变M1门。

状态：**闭合**仅所列原本地命题已有证据；**混合缺证**表示本地已闭但列明外部子义未闭；**缺输入**表示剩余本身需外部输入。没有把mixed行全改PASS。原实际失败沿原工件保留。S1最终overlay与提交逐文件相同的范围、新包验证和新driver结果见[E](E.md)，不把字节相同冒重新运行历史测试。

证据简称：[P1](../phase-1/closeout.md)、[P2](../phase-2/closeout.md)、[MAP](../phase-2/current-method-map.md)、[S-A](../gap-acceptance/S-A.md)、[S-E](../gap-acceptance/S-E.md)、[S-D](../gap-acceptance/S-D.md)，以及本轮[A](A.md)、[B](B.md)、[C](C.md)、[D](D.md)、[E](E.md)。R0-E E1–E14的原工件索引仍可追溯，原存在性不替行为断言。

提交影响代码：`T`=AgentSession/TurnRunner标题取消与清理，`R`=Factory历史binding限定冷读，`Q`=ACP adapter（阶段4补充）；`—`=该来源对应实现未变。T/R实际受影响最小验证已经S-A/S-E覆盖，不重跑无变更原绿；本轮E没有新增生产修改。

当前代码：`P`双API测通已具实际成功：Claude原key冷却completed、Google指定.env_deepseek备用key正式1send completed，原ID/usage/冷热/SDK/配置清理均driver通过；历史全部429保留。Linux两send首tool成功/次RPM429整run failed，D c1af16关闭限定真实model→jail效果/退出，不冒整run成功。累计14generation+1count=15POST，7known/7unknown，费用unknown不补0；不加官方count/身份/账单门。B原07/59有限合同复核已关闭同代memory排空及选定客户端/OS资源退出，当前接受范围的P子义已闭。`K`指定45838cf共同SDK/Gateway/Module2及反向保存冷读已验；当前host→旧sidecar缺plugin2功能失败保留，汇总引用统一归52。`L/N`已闭，`W`用户暂缓/未验收。详E/C/D/A/B最新节。

| # / 原来源与标准 | 已有证据、已关闭子义 | 提交影响 | 唯一剩余 / owner | 状态 |
| --- | --- | --- | --- | --- |
| 01 [A34](../phase-0-work-items.md#src-a-coverage-34) 输入附件候选/导入与隔离组合 | P1候选、S-D import/导出、D资源/规范；当前真实provider→jail文件效果/退出19/33由D c1af16限定复签 | — | 原组合子义已闭；候选不当授权，不冒完整附件/fullsmoke全集；A/E/D | 闭合（限定原组合） |
| 02 [A96](../phase-0-work-items.md#src-a-coverage-96) X05 attempt→turn/session账 | 原五attempt/nativeCost投影fixture；本轮真实provider usage→native settlement→run聚合→stats/cold一致，text3926/27、tool7938/114、首包cancel3928/36 | — | 本行原settlement/aggregate/cold子义已闭；各官方profile认证统一归29，不重复挂实账；C/A | 闭合 |
| 03 [A119](../phase-0-work-items.md#src-a-coverage-119) UNI08双业务来源同sink | P2真实Gateway→HostTurnUnitRuntime→native commit同store，sink失败/ack-loss/零重emit/释放；A本轮复签 | T边界已验 | 本地明确命题无剩余；A/E。适用P/L只归各明细 | 闭合 |
| 04 [A121](../phase-0-work-items.md#src-a-coverage-121) 断连unknown/禁止重做/恢复 | P1 TCP unknown；SDK10；S-A效果后ack-loss/半写不同进程及查询拒绝；本route真实首内容取消/原reader释放/socket退出，unknown不补零 | T/R已验 | 本行原本地及已选route停止子义已闭；其他官方profile归20/29，不冒服务端强停；C/E | 闭合 |
| 05 [A审33](../phase-0-work-items.md#src-a-conformance-review-33) replacement五类/四边界 | P1/R1/R2/O1/T与D资源、19/33真实组合均已验；20/29用户双API范围已闭 | T/R已验 | 原限定组合无剩余；A/C/E，不重跑replacement全集 | 闭合（限定原组合） |
| 06 [A审39](../phase-0-work-items.md#src-a-conformance-review-39) 类型来源/目录/兼容 | MAP/K1/K2；新旧真实tarball共同exports；双方Module2原帧验证与SDK/Gateway双向业务、10/48/56旧保存冷读已验 | — | K仅共用52当前host→旧sidecar缺plugin2功能失败；E/A | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 07 [A审45](../phase-0-work-items.md#src-a-conformance-review-45) afterTurn memory排空/同源 | P1原generation lease/工作完成屏障及B后续Memory.close/controller，B末节原合同复核接纳 | T邻接已验 | 原afterTurn同代准入/关闭排空已交；capture建议性、void非receipt，无另加远端capture调用门；A/B/E | 闭合（限定原owner） |
| 08 [A审48](../phase-0-work-items.md#src-a-conformance-review-48) conformance汇总 | S0/R1/R2/O1/K1/K2/P1/P2/S2、D资源/规范与19/33限定组合已交 | T/R已验 | K仅共用52正向旧peer插件功能失败；协调/A，不造Port×场景或full68全集 | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 09 [A审60](../phase-0-work-items.md#src-a-conformance-review-60) 接入/typed effects/unknown/receipt | 原effects及P2有限动作、S-A ack-loss同写；同08合并 | T/R已验 | K仅共用52正向旧peer插件功能失败；A/B/E，不新增四场景全集 | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 10 [A审65](../phase-0-work-items.md#src-a-conformance-review-65) 两收据能力模式同entry保存 | P1当前receipt模式；A专项真实45838cf TurnRunner→旧JsonlTranscriptWriter保存1，第二进程旧/新reader冷读assistant1/result1、bytes不变/model0；旧void合同无receipt不补造 | — | 本行真实legacy保存/冷读子义闭；当前→旧插件功能拒绝仅归52，不将旧无能力误称entry+receipt同写；E/A | 闭合（限定原能力） |
| 11 [A审190](../phase-0-work-items.md#src-a-conformance-review-190) usage/nativeCost/settlement | 原known0/.25/.5/fallback/unknown；真实无nativeCost如实built_in_estimate，新增取消usage/cost unknown；原来源/投影/冷热子义已闭 | — | 本行来源/聚合子义已闭；各官方profile归20/29、原canonical映射归P0-19；不加实账门，C/A | 闭合 |
| 12 [B111](../phase-0-work-items.md#src-b-coverage-111) execution replacement隔离 | S-D/R1/R2/D delegated资源与规范、原B取消消费，当前model→jail效果/退出D c1af16闭 | — | 本行限定组合无剩余，不冒成功smoke；E/C/D/B | 闭合（限定原组合） |
| 13 [B115](../phase-0-work-items.md#src-b-coverage-115) 类型全方法一致/旧peer | MAP/dispatcher/K1/K2及真实新旧SDK共同exports/Module2已验 | — | K仅共用52当前host→指定旧peer插件功能失败；不重索支持窗口或基线；E/B | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 14 [B122](../phase-0-work-items.md#src-b-coverage-122) Port四场景conformance汇总 | S0/R1/R2/O1/SDK十场景及D资源/规范、19/33组合已交 | — | K仅共用52正向旧peer插件功能失败；C/D/E，无ACP新增门 | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 15 [B126](../phase-0-work-items.md#src-b-coverage-126) W4 producer缺end/gap | 原真实SIGKILL/flush IPC屏障1/1 strict0；query incomplete/原bytes不改 | — | 无新B本地门；B/E，不改成业务crash全集 | 闭合 |
| 16 [B197](../phase-0-work-items.md#src-b-coverage-197) UNI01机制owner | B机制归属及新增写点复签；本提交无B生产变更 | — | 原B命题无剩余，不代签其他owner | 闭合 |
| 17 [B198](../phase-0-work-items.md#src-b-coverage-198) UNI02共享producer/root/故障查询 | B10/10 barrier/E loss/A/C/D/O1、三原provider实际来源已交，trace不可见仍incomplete | — | K仅共用52正向旧peer功能失败；E/C，无全资源新矩阵 | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 18 [B204](../phase-0-work-items.md#src-b-coverage-204) UNI08汇总 | S0/stdio/TCP/CLI/SDK十场景/T、D资源及19/33组合已验 | T已验 | K仅共用52正向旧peer插件功能失败；C/D/E，ACP/A2A不替M1 | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 19 [B217](../phase-0-work-items.md#src-b-coverage-217) 同源码Linux/nsjail/rootfs/cgroup | 当前原SDK/WS/Gateway/stdio/Nsjail真实Claude→read_file1、结果持久且bytes进入第二实际request；后置group/config/service退出，D.md末节c1af16原owner复签 | — | 原model→jail效果/退出限定组合闭；第二RPM429整run failed/exit1不改成功，完整smoke/SDK终态不代签；W暂缓 | 闭合（限定原组合） |
| 20 [B218](../phase-0-work-items.md#src-b-coverage-218) 官方provider/SDK wire | Qwen已验；Claude原key复测与Google指定备用key正式1send均completed/非空文本/provider usage，原SDK/adapter/WS/stdio/冷热同ID及配置清理已验 | — | 用户接受LLMCenter双API测通子义闭；历史429不改写，不称厂商直连/服务端强停；C/E | 闭合（用户双API口径） |
| 21 [B220](../phase-0-work-items.md#src-b-coverage-220) 类型行为全版本 | MAP/single/K1/K2与新旧共同exports及Gateway业务已验 | — | K共用52实际正向plugin功能失败，不逐方法重造payload测试；E/B | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 22 [C28](../phase-0-work-items.md#src-c-coverage-28) calibration实际attempt/count | P1 baseline/attempt；Chat local/calibrated；同账户Claude原count_tokens 404、local9/exact=false/estimatorError保留后停止 | — | 最新用户双API测通裁决不再以官方count作独立当前门；历史count未成功不改写，C/B | 闭合（按用户范围） |
| 23 [C29](../phase-0-work-items.md#src-c-coverage-29) 两signal/deadline/预算拒绝 | P1方法signal及owner signal分测、deadline不重置/预算send0、政策已交 | — | 原本地合同无剩余；C/B/E，不冒远端强停 | 闭合 |
| 24 [C51](../phase-0-work-items.md#src-c-coverage-51) 模型类型/schema/旧新peer | MAP29/模型负例/K1与指定旧Module2已验；反向旧host调用当前model模块文本成功 | — | K共用52当前→旧plugin能力不匹配，未执行方向不冒全部模型方法通过；C/E | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 25 [C60](../phase-0-work-items.md#src-c-coverage-60) provider正常/取消/释放认证 | 原HTTP/Google取消fixture、Qwen真实首内容signal/reader/socket释放；Claude与备用Google正常原SDK同链/配置清理均完成 | — | 原限定正常/取消/资源退出按既有分批证据闭；不冒每profile额外live取消或服务端计算停；C/E | 闭合（限定原证据） |
| 26 [C74](../phase-0-work-items.md#src-c-coverage-74) UNI08同sink/身份/隔离 | C+D同sink2/2、A119及O1，sink故障不改业务/原producer释放 | — | 本地双领域命题无剩余；P只归20/29明细，C/D/E | 闭合 |
| 27 [C86](../phase-0-work-items.md#src-c-coverage-86) model缺必需能力/初始化rollback | factory11/reload3；指定分支真实Module2侧车缺plugin2时默认/minimal/legacy均execute0/model0/保存0明确拒绝 | — | 本行缺能力拒绝子义已验；跨版功能失败另归52/56，C/E | 闭合 |
| 28 [C90](../phase-0-work-items.md#src-c-coverage-90) budget启动/count缺失/rollback | 原count缺失来源/预算拒绝/rollback已交；已选Chat原dispatch无远端count，仅local/calibrated exact=false | — | 本行原本地子义已闭；真实官方count归22，不重复挂缺证；C | 闭合 |
| 29 [C156](../phase-0-work-items.md#src-c-coverage-156) OpenAI/Anthropic/Google官方与SDK关闭 | Qwen/OpenAI、Claude/Anthropic、指定备用Google原SDK实际均测通，whole signal反例/原配置清理与正常冷热查询分列；历史失败保留 | — | 用户接受代理双API及原SDK有限关闭子义闭；不增加官方身份/count/账单门，C/E | 闭合（用户双API口径） |
| 30 [C159](../phase-0-work-items.md#src-c-coverage-159) Linux隔离环境 | S-D/D delegated资源/规范，当前model→jail效果与退出由D c1af16复签；C provider签证分列 | — | 原相应环境组合闭，不增性能门或成功smoke要求；C/D/E | 闭合（限定原组合） |
| 31 [D49](../phase-0-work-items.md#src-d-coverage-49) execution provider与SDK组合 | SDK2/3/4+8/D74/R1/R2/S-D/D资源与19/33组合已交，20/29原范围已闭 | — | K仅共用52正向旧peer插件功能失败；D/C/E，不加全provider×OS全集 | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 32 [D70](../phase-0-work-items.md#src-d-coverage-70) 同turn工具/permission/entities | SDK只读/allow/deny三输入3/3，原效果/原实体/后轮模型一致 | — | 原缺公共同链子义无剩余；D/E | 闭合 |
| 33 [D71](../phase-0-work-items.md#src-d-coverage-71) SEP07实际隔离/rollback | LIFE/R1/R2/S-D/D资源，当前真实Claude→jail read1/同ID原bytes持久并进入后轮request/失败后group及unit退出由D c1af16复签 | — | 同19限定组合闭，无最终文本completed新门；保第二429/run failed/exit1、pre-finally counter0/无PID采样边界；E/C/D | 闭合（限定原组合） |
| 34 [D73](../phase-0-work-items.md#src-d-coverage-73) 结果事实/数量/顺序/权限 | D prepareResults1/1及B effects4类9变体4/4，原owner窄签，不拼同案 | — | 本地准确命题无剩余；D/B/A | 闭合 |
| 35 [D74](../phase-0-work-items.md#src-d-coverage-74) SEP10工具→provider/audit/trace | 默认stdio自然工具夹两localhost HTTP/原audit/trace2/2，sink失败隔离，C/D复签 | — | 本地来源链闭；P归20/29，不冒完整重建；D/E | 闭合 |
| 36 [D87](../phase-0-work-items.md#src-d-coverage-87) Port类型/schema/wire/SDK | D Port/MAP与真实新旧包共同exports/Module2帧交集已验 | — | K共用52实际正向plugin功能失败，不冒全部payload跨版；D/C/E | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 37 [D94](../phase-0-work-items.md#src-d-coverage-94) execution四场景汇总 | R1/R2/O1/LIFE/S-D/D资源与33限定真实组合均闭 | — | 原D有限汇总无剩余，不加第二套OS/full68测试；D/E | 闭合（限定原组合） |
| 38 [D97](../phase-0-work-items.md#src-d-coverage-97) 提交/cancel/unknown | 同34原结果ref/顺序/一次保存与B有限effects；保原不确定 | — | 本地限定命题无剩余；D/B/A | 闭合 |
| 39 [D126](../phase-0-work-items.md#src-d-coverage-126) UNI08双实体同sink | C+D正常/throwing/释放2/2与A119，不从observer判业务 | — | 本地命题无剩余；D/E | 闭合 |
| 40 [D146](../phase-0-work-items.md#src-d-coverage-146) X13 reasons/SDK兼容 | D74同案保原producer/event/seq/sink_loss/sequence_gap/mapping unavailable | — | 本地命题无剩余；P另列，不造reconstructable；D/C/E | 闭合 |
| 41 [D159](../phase-0-work-items.md#src-d-coverage-159) SEP08创建失败/stop/drain隔离 | R1/R2、S-D及delegated group创建rollback/kill/release、同级隔离全部已验；规范与现合同一致 | — | 当前冻结D剩余已闭；可选delete明确拒绝/retention，不新增model门；D | 闭合 |
| 42 [D160](../phase-0-work-items.md#src-d-coverage-160) native scheduler/drain/关闭拒绝 | 43方法/R1跨代及delegated OS资源已验 | — | 本地有限命题无剩余；D，不加model或性能门 | 闭合 |
| 43 [D162](../phase-0-work-items.md#src-d-coverage-162) 固定scope/共享store/reload | E O1 Gateway同输入2/2，旧producer drain/new scope/原query不重emit | — | 本地命题无剩余；不承诺热setSink/历史迁移，D/E | 闭合 |
| 44 [E22](../phase-0-work-items.md#src-e-coverage-22) 56格UNI汇总 | A119/C+D/B barrier/E loss/O1、D资源/规范与19/33组合闭；不造56套 | T/R已验 | K仅共用52正向旧peer插件功能失败；协调/E | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 45 [E27](../phase-0-work-items.md#src-e-coverage-27) 类型来源/方法/schema/DTO | MAP104/96/64/29、新旧包共同exports与Module2 known帧已验 | — | K共用52正向旧peer功能失败，结构交集不冒任意payload/未知枚举行为；E | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 46 [E37](../phase-0-work-items.md#src-e-coverage-37) 七模块生命周期/资源owner | S0/R1/R2/O1/K1/K2/P1/drain/title、D资源与19/33组合已交，B原07/59有限合同闭 | T/R已验 | K仅共用52正向旧peer插件功能失败；E，隐藏资源归创建方 | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 47 [E96](../phase-0-work-items.md#src-e-coverage-96) 方法语义/owner/retry/receipt | MAP逐行操作分类、一次发送/非自动重试/原owner收据，原领域窄签 | — | 原当前目录命题无剩余，不新增104payload；E | 闭合 |
| 48 [E102](../phase-0-work-items.md#src-e-coverage-102) 事件保存与receipt协商 | P1当前收据；真实旧无receipt声明，A原TurnRunner/writer保存一次及独立旧/新reader冷读不重发已验 | — | 同10原legacy保存/冷读子义闭；无旧receipt/query接口如实unavailable，功能拒绝归52；E/A | 闭合（限定原能力） |
| 49 [E137](../phase-0-work-items.md#src-e-coverage-137) unknown/terminal/seq/可选事件 | K1当前协议三WS输入3/3；原unknown/seq；任意result扩展不承诺 | — | 本地声明映射无剩余；E | 闭合 |
| 50 [E141](../phase-0-work-items.md#src-e-coverage-141) SDK public exports/source-built | 当前真pack/install/types/import通过；指定旧分支实际build/pack/install，共同root/embedded exports类型运行通过，新增entities API未存在如实保留 | — | 本行包布局/共同exports闭；兼容功能边界归52/55，不加正式发行门；E | 闭合 |
| 51 [E142](../phase-0-work-items.md#src-e-coverage-142) SDK十场景 | 原1–10固定输入分批齐；S4/D资源及19/33组合分列已交 | T/R相关已验 | 原本地十场景闭；跨版功能只归52，不用429包冒正常SDK成功；不重跑十场景 | 闭合 |
| 52 [E143](../phase-0-work-items.md#src-e-coverage-143) 当前/上一支持SDK Gateway双向 | 指定45838cf旧SDK/Gateway1.2真实双向WS listSessions成功；旧host→当前sidecar文本success/保存回调1；当前三配置→旧sidecar execute前拒绝 | — | K共同Gateway业务通过；sidecar正向功能失败/正确拒绝通过，未覆盖全部SDK跨版行为；协调/E | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 53 [E144](../phase-0-work-items.md#src-e-coverage-144) 新旧/迁移前后parity | P2六组/纯文本/fork及A真实旧writer/read保存；指定45838cf已冻结 | T/R增量已验 | K共用52当前→旧plugin功能失败，已过反向交集不冒全方向parity；E | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 54 [E145](../phase-0-work-items.md#src-e-coverage-145) dynamic controls/迟到拒绝 | K2八缺port+两迟到写10/10，正常3+1分批；自然done后rewind可用 | — | 原有限动态控制无剩余；E | 闭合 |
| 55 [E150](../phase-0-work-items.md#src-e-coverage-150) 打包黑盒/包外类型与版本 | 当前及指定旧分支真tarball/install；共同两exports类型运行均通过，旧entities缺失有实证；56旧保存已闭 | — | K仅共用52实际正向plugin功能失败；不新增全发布/全包外场景；E | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 56 [E204](../phase-0-work-items.md#src-e-coverage-204) receipt协商/原owner同写 | 真实旧无receipt/新1；A原TurnRunner→旧writer await内确认assistant entry1、结果成功一次；第二进程冷读不变/模型0 | — | 同10/48原保存子义闭，旧void不冒收据；当前→旧plugin2功能失败保52；E/A | 闭合（限定原能力） |
| 57 [E238](../phase-0-work-items.md#src-e-coverage-238) M17 unknown/replay/retention/drain汇总 | TCP EOF/ACK/TTL/capacity/cancel/manifest、MAP/O1/K1/K2/D资源与19/33组合已交 | T邻接已验 | K仅共用52正向旧peer插件功能失败；E，不复跑本地笛卡尔积 | 用户暂缓旧sidecar子项（其余限定项闭合） |
| 58 [E242](../phase-0-work-items.md#src-e-coverage-242) M21.b等待/收据/恢复 | S-A pid74800 SIGKILL→74805原wait代次scope/两entry receipt/durable-context-only/model0；旧Promise/consumption显式unavailable | R已验 | M1本地恢复子义已闭；阶段3更强消费恢复非新门，A/B/E | 闭合 |
| 59 [E257](../phase-0-work-items.md#src-e-coverage-257) Handle父子/rollback/drain汇总 | 父子孙returned/registered rollback/drain、T title、E原signal/reader/socket释放及D实际PID kill/group release，B末节原合同复核接纳 | T已验 | 原owner已接纳资源的rollback/drain及选定真实客户端/OS资源退出已交；任意custom隐藏资源未认证，服务端计算停不另加门；E/B/D | 闭合（限定原资源） |
| 60 [E259](../phase-0-work-items.md#src-e-coverage-259) SDK迟到/关闭/handoff汇总 | E26/SDK9/O1；S-A A2A仅阶段4补充；指定旧分支及共同SDK业务已验 | T/R已验 | K仅共用52正向旧peerplugin功能失败；W暂缓不阻当前，跨host完整handoff归后续；E | 用户暂缓旧sidecar子项（其余限定项闭合） |

## 最新L/N交付（覆盖上表历史缺输入描述）

D已在jinan40完成资源enforcement/kill/release及规范定位，随后c1af16原owner对E当前model→jail工具真实效果/失败后退出限定复签。19/33及共用该组合引用已闭，整run第二429/exit1不改。41闭、42/51保闭；B原59复核已按选定客户端/OS资源合同关闭，不再索L/N。旧性能FAIL有后续D E9 PASS且原60无独立数值门，不重测性能/full68；旧run状态保留。

## UNI、X与生命周期解释

UNI01–04原owner/共享sink/query只读/无重emit沿原窄签已闭；UNI05/06当前MAP/K1/unknown已闭，K仅共用52实际正向旧peerplugin功能失败。UNI07原kill/tail与本route首内容reader/socket释放、D/Linux限定退出分列；B原59复核已闭。UNI08本地双领域与当前model/jail组合均有准确证据，不替全K或全世界可重建。

X01/02/03/06/07/08/09原分批证据复用；X04/05本地audit/账及三实际协议原来源已验，未知usage/cost保unknown。X10原scope/取消/代次闭；X11/15各generator/delivery/Registry屏障/T增量及D/Linux退出分列，B原59合同复核已闭。X12当前stdio/TCP/unknown已闭，K实际功能失败非缺实物；X13同sink/seq/reasons闭且trace/SDK incomplete/null accounting边界保留；X14辅助结果不升级完整世界恢复。

四场景沿原S0/R1/R2/O1/cancel/unload/drain/K2；M20只读CLI无长期owner的卸载N/A沿原表，不新增豁免。不新增全插件/全资源/所有payload全集；07/59已按B原合同复核关闭，当前只剩K正向实际功能失败，W用户暂缓，不能继续机械挂Linux权限/规范或双API未通。

SDK十场景原逐项表保持：1纯文本、2只读lifecycle、3allow、4deny、5steer/cancel、6abort、7resume/fork、8transcript/usage/artifacts、9MCP、10断线恢复/unknown。十项本地已分批交；本轮不复跑。新包安装只补原包布局验证未包含的实际tarball安装，不代十场景/真实provider/跨版。

## 历史判定（最新范围见文首）

M1 **尚未通过**。Claude与备用Google已实际测通，19/33真实model→jail限定效果/退出已D原owner关闭，原第二RPM失败整run仍保留。B原07/59合同复核已采纳；当前唯一未闭项为52的当前host→指定旧sidecar插件必需能力功能不匹配，其他K汇总行共用此失败。W暂缓；10/48/56旧能力保存冷读已闭，不造receipt。实际15POST后停止本包，不再索旧SDK发行物/Linux权限/规范或新增账单/count门。
