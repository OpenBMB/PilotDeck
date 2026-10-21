# M1 B组原来源闭环

2026-10-21。依据本目录 README 的用户授权，核原 P0-29 六十来源中的 B 十行及其阶段1–2 Loop/等待/消费前置。只新增本文；未新增测试、未运行模型或动态测试、未改生产/lock/安装/shared dist、未提交推送部署。没有发现尚缺且能独立运行的新 B 本地门禁，不以复跑原green冒推进。

## 基线与变化影响

实际HEAD `a6f2fbcd8`，主题 `fix(runtime): close scoped recovery and ACP cleanup gaps`；原 `pnpm-lock.yaml` dirty保留。该提交43文件，生产仅原A Factory/AgentSession/TurnRunner及E ACP adapter，B Loop、loopContext、RuntimeObservation、hostToolPort、default factory及SDK client均无本次提交diff。

阶段1–2的B evidence可沿原版本/限定范围复用，不称它们在本轮重新执行。新增A title取消会影响Host等待/close接缝，已由原A/E提供原title-drain受影响回归、严格错误身份/cleanup负例与实际CLI正常EOF证据；不用B再跑无变化Loop专项。Factory历史binding仅有限冷读，仍走原B finite source校验，B/E复签已收，不改变live execute资格。

实际 `get_goal` 起始null，create本轮无预算有界goal，createdAt `1792564127`；目标限定原十行消项、真正缺证与旧候选比较，完成本组可交付及交接，不将外部待输入冒整体完成。

## 十条原来源：当前子义判定

权威来源：[phase-0](../phase-0-work-items.md)精确锚点；[P0-29原矩阵](../phase-2/P0-29-evidence.md)39–48行与261行之后最终有限动作解释。后者覆盖前方旧“全量待验/在途”，S0、R1/R2、O1、K1/K2、P1/P2不得再拆为重复任务。下表“关闭”仅该列本地子义，不把整条含外部子义改PASS。

| 原行 / phase-0锚点 | 已关闭的准确门禁及证据 | 真正剩余必需项 / owner |
| --- | --- | --- |
| B111 / `src-b-coverage-111`，1159 | B不创建执行world，取消结果沿原D Port消费；本地cancel/drain已由原单工具及原生命周期证据覆盖。S5当前Linux无cgroup四项分批通过，更新了旧“无当前产物”状态 | 合法delegated cgroup的真实enforcement/资源清理及当前规范适用性；D/Infra。不能借本地或cgroup=false认通过 |
| B115 / `src-b-coverage-115`，1179 | 当前方法结构对拍关闭：104 Gateway/96 SDK/64能力/29 host；B五Context边界限定复签；single漏operation已修，实际consumer→默认dispatcher5/5 strict0；E K1/K2/P1最终出口复用 | 明确支持窗口/方向内真实旧SDK/peer兼容；E。不是逐104方法新增payload测试 |
| B122 / `src-b-coverage-122`，1199 | conformance汇总行，复用S0与R1/R2/O1适用子义；原SDK十场景已限定本地分批齐备 | 与B111/217/218及旧版本共用条件；C/D/E。无额外Port×四场景全集、无部署新门 |
| B126 / `src-b-coverage-126`，1204 | **本地W4缺end/gap门已关闭**：真实producer SIGKILL，flush后IPC屏障，query incomplete/reconstructable=false及原bytes不改，1/1 strict0；原矩阵最终分类S | 该明确子义没有新的B待执行项。不能再写“待业务crash”或“自然crash全集”；未知来源按原gap合同处理，真实provider来源另归C/E |
| B197 / `src-b-coverage-197`，1419 | UNI01 B机制归属及新增写点复签已关闭：Context/receipt/原producer同owner，无第二store/registry/retry/history；本次提交无B生产变更 | B本地无新增缺口；不代签其他owner内部完整性、不重跑42检查点目录 |
| B198 / `src-b-coverage-198`，1424 | 共享producer/root/child/remote barrier与可信scope已交，最终runtime-observation10/10 strict0；E loss tail、A/C/D同sink接线及最终真实Gateway O1正常/sink-fail reload2/2已交 | 只剩已承诺旧版本/真实来源适用条件；E/C。不得把“全部共享资源”展开成无边界新矩阵 |
| B204 / `src-b-coverage-204`，1454 | UNI08汇总沿S0有限动作合并；SDK十场景及本地stdio/TCP/CLI行为按原格复用 | 真实平台/provider/支持旧peer的共用条件；C/D/E。ACP/A2A后续profile证据不替M1，也不新增为M1通用门 |
| B217 / `src-b-coverage-217`，1479 | 当前源码Linux冻结安装/构建及无cgroup LIFE/import/fork局部验证已经S5补齐，不沿用旧“仅旧归档”措辞 | 专用合法cgroup scope/控制器/rootfs执行权及适用规范原件；D/Infra；Windows若原条款适用须D给原依据，B不自行豁免 |
| B218 / `src-b-coverage-218`，1484 | 旧Qwen兼容服务真实wire仅维持其原结论；S4 SDK同链fixture及最终隔离4/4已证明driver准备/来源计数，未冒live | 官方适用provider/SDK服务身份、版本、当前额度与本批发送/token上限及真实wire/usage/退出；C主责、E driver。用户额度答复前零live |
| B220 / `src-b-coverage-220`，1494 | 与B115共用当前目录、限定类型owner复签、single及K1/K2实际出口；当前结构缺口关闭 | 与B115同一真实旧SDK/peer支持窗口/方向/实物；E。clean tsc不替跨版行为 |

计数不作为完成率，mixed行不因本地消项全转PASS。本组剩余输入只有平台、provider及明确承诺的旧peer/SDK适用子义；没有独立于这些输入的新增B修复或测试入口。

## 阶段1–2等待、消费及Loop前置

依据[阶段1收口](../phase-1/closeout.md)、[阶段2收口](../phase-2/closeout.md)、[阶段1 B](../phase-1/B.md)、[阶段2 B](../phase-2/B.md)及各原owner表。不是用阶段3新承诺替原M1标准。

| 原门禁 | 可直接复用的最终出口 | M1解释 |
| --- | --- | --- |
| P0-05 saved/claimed/投影/applied区分 | A原entries/receipt cold seed→E native/default stdio→B最终Context组合1/1 strict0；B present gate5/5、最后strict0（phase1/B599–615），最终messages/messageEntries完整canonical含timeline核验，缺映射即send0；claim无saved仍unknown，不补旧ack | 原明确本地前置关闭；旧早期“待锁类型/接线/strict A错误”已被最终出口覆盖 |
| P0-06 compaction unknown与迟到revision | B迟到revision修复、原反例4项与A manual unknown4项；保存后只恢复投影，原error/unknown不抹掉 | 已关闭本地子义，不重开原manual错误 |
| P0-07 tool结果/取消后恢复 | 原TCP/default factory/native JSONL fixed-facts，effect2/model3、原工具不重执行；B effects4类9变体4/4 strict0与D原results证据分列 | 原结果引用/单效果/补偿互斥已交，不把不同case拼一案；不外推远端效果exactly-once |
| P0-08 operation unknown与恢复 | E原正常关闭后独立进程terminal/unknown/incomplete3/3、SDK断连/显式query；S2 ack-loss/半写/等待实际两进程补充准确子义 | 旧Promise不复活；原M1不新增所有crash/OS重启全集；S2等待只支持next_turn_context且consumption unavailable |
| P0-11 Hook/插件本地执行与取消 | 原自然Loop/本地工具与D五事件、E可信宿主身份证据；原串行/bail/取消排空及插件归属 | 当前限定前置已交；冻结旧插件/peer能力窗口另列，不生成每Hook新持久账 |
| P0-15 prepared/signal/deadline | C原代绑定、B请求准备和E默认装配/预算拒绝；原signal/deadline优先语义保持 | 不用fixture推广远端真正停止；真实provider由B218共用条件阻断 |
| P0-18 judge/auxiliary消费前置 | RuntimeObservation.hasDeliveryConsumer已在当前源码101；B原定向1/1 strict0；A bundle215/251实际发送前捕获该能力，原A/C/E judge同链出口已交。true仅函数能力，实际deliver仍await且保原错误 | 已实现且caller已接，不重复新API/旧测试，不再列B待办 |
| P0-19/20 provenance/scope | B来源4/4 strict0：contextSources不冒输出mapping；不可见变换保持unavailable；producer10/10 strict0及B126真实kill | 精确重建需实际mapping/wire；unavailable/incomplete是正确边界，不补造完整 |

S2 B terminal-inspect/deadline-dispose日志6/6 strict0、A八caller及C两source分支已关闭具体动态空格；这些属于限定新增caller，不由它们推全旧handler动态通过。F1树tokens/cost预留分配退款未实现、阶段3新descriptor字段/跨重启Promise、阶段4ACP load/公开入口等不加为原M1新门。

## 旧 v2026.10.20 候选：实际可比较对象

E冻结真实tag commit `96226d85f8a21e9095427085e431488f3cdaed39`；bare根 `/tmp/pilotdeck-M1-v2026.10.20.git`，定向源码 `/tmp/pilotdeck-M1-v2026.10.20-source`。release时间及非draft/prerelease来自E发行核查回交；B本轮直接读取真实Git对象，不把提取中暂缺目录判为tag缺src，也没有安装旧依赖。

| 本轮只读命令 / 原对象 | 实际结果与结论 |
| --- | --- |
| `git --git-dir=... ls-tree -r --name-only 96226d85... src/agent src/cli packages/sdk` | exit0；有旧AgentLoop/SubAgentSession，目标tree无packages/sdk、无src/agent/modules |
| `git --git-dir=... cat-file -e 96226d85...:src/agent/sub/SubagentDescriptor.ts` | exit128，真实tree无该reader；不是当前源码文件不可读 |
| `git --git-dir=... grep -n -e subagent_descriptor -e SubagentDescriptor -e runtimeCommitReceipts -e ModuleManifest 96226d85... -- src/agent src/session src/gateway` | exit1无匹配，范围明确；不把静态无匹配冒运行拒绝测试 |
| `git ... show 96226d85...:src/agent/sub/SubAgentSession.ts` | exit0；旧实现直接调用AgentLoop，SidechainTranscriptWriter只有recordAcceptedInput/recordDurableMessage，无当前descriptor读写/continuation恢复能力 |
| `git ... show 96226d85...:src/session/transcript/TranscriptEntry.ts` | exit0；旧union有subagent_started/completed，无subagent_descriptor；旧普通TranscriptReader存在，格式只读/升级由A负责，不与descriptor reader混称 |
| `git ... show 96226d85...:src/gateway/protocol/version.ts` | exit0，旧Gateway协议1.1；它不是Module v2能力声明，不能按相同“协议”字样替代 |

本轮准确关闭的是“该候选是否具备目标reader/peer”的准备判断：**不具备该目标机制**，不是“旧兼容运行失败”，也不是权威宣布窗口外不适用。当前v1/v2 descriptor的strict未知key、未来version及新可选limit/deadline风险不在这个不存在的旧reader上伪造测试。

剩余最小输入：由支持承诺owner明确旧peer/SDK窗口及新↔旧方向；如承诺Module v2/descriptor，提供真实包含该机制的已发布/受支持实物及入口。如该桌面tag仅承诺普通Transcript/Gateway旧能力，需明确这些能力的适用范围，按A/E原入口验证，不能据此关闭B115/220目标peer兼容。不能由B自行缩范围判PASS。

## 本轮退出与交接

已向E直接交十行消项与旧对象比较；最终本表供其原60来源矩阵回填。无测试命令被启动，无失败修补或新生产diff，原dirty lock不变。B本地Loop/等待/消费前置与当前类型结构没有新增可执行缺证；真正剩余门禁及其外部输入已在原行列清，**不宣称M1通过**。

goal最终工具状态与文档检查结果随一次合并交付回报。

## 2026-10-21 原07/59有限合同复核

本次仅只读原条款、当前调用边及已交证据，追加本文并交E/协调；不重跑测试、编译或live，不重开已完成goal，不改E矩阵。下列结论覆盖矩阵旧“P同次远端capture/close”及“P真实非合作远端资源退出”的泛化待办，不把不同case拼成同一次运行，也不据Claude/Google API连通签memory。

| 原来源 | 合同与实际证据对应 | B有限判定及E可回填措辞 |
| --- | --- | --- |
| 07 / `src-a-conformance-review-45`（phase-0:695–699） | 原缺口是afterTurn/关闭交接的memory任务排空、同源、晚到/替换；capture建议性且void非receipt，不是turn必需提交。当前`DefaultContextRuntime.captureTurn`等待原resolver；`EdgeClawMemoryProvider.captureTurn`调用原service，service的capture只归一化/本地入队，未发送模型。`GatewayRuntimeRefreshBundle.afterTurnCompleted`仅schedule(projectKey)，不把已完成run借作维护身份。controller以exact runtime WeakMap合并并捕获同代service，借同runtime的独立准入，abort清pending且拒本代再调度。A phase1:776–786的cell/Handle关闭门禁、B phase1:475的builder原Promise排空、E phase1:1173–1204的原generation lease与正常package exports 9/9分别覆盖其调用边；E专项明确持住原model cleanup、settlement、consumer、storage时资源/shutdown仍pending。B phase1:450新close幂等及新标准包真实controller heartbeat/dream 1/1补上后来stage-close修复，未把它冒称E9重跑。 | **原07已可按默认native、已声明owner范围关闭**；没有另一个原条款要求“同次官方远端capture→close完整链”。来源由实际准入/原settlement owner证明，排空由原工作完成屏障证明，不能把本地capture强制变远端调用或turn提交。建议回填“原afterTurn同代准入/关闭排空已交；capture建议性、void非receipt”。shared lib发布/部署、legacy direct-fetch/custom provider统一认证仍不在本结论内，不新增为07门禁。 |
| 59 / `src-e-coverage-257`（phase-0:2870起） | 原缺口是未发布Handle/Loop回滚、正式factory父子释放、Router两代Loop/writer，以及真实非合作资源实际退出。P0-29最终有限解释:308已限定原句柄/资源义务：returned+registered父子孙rollback已有；无句柄custom内部throw、complete-only非合作promise属原owner未认证，不新增无限强停。现父子/rollback、S-A原title关闭等待已交；D真实PID kill/group release与Linux原资源退出已交。E真实在途取消原产物`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-live-cancel-mxQMHt/summary.json`本次冷读确认：首content后原signal aborted，reader cancel调用/settled/release各1，socketObserved/socketClosed均true；原attempt `77e84a40-b605-440f-a2a8-4cd2abbc559e`为cancelled、responseComplete=false、usageSource=unknown。该证据证明选定HTTP客户端实际持有的reader/socket释放；A/B非合作gate则证明未完成时不先释放，不能称该promise已退出。D资源case、E HTTP case分别引用，不拼成同案。 | **原59在已选定Handle/父子、title、HTTP客户端及Linux资源范围已可关闭**；不再保留无具体对象的“P远端实际退出”。建议回填“原owner已接纳资源的rollback/drain及选定真实客户端/OS资源退出已交”。服务端计算停止不在可观察资源合同内，不能新增为门禁；任意custom隐藏资源/complete-only不合作promise仍未认证，若后续要验必须先指明原创建方、返回句柄及具体未覆盖断言，不能据泛称重开全行。 |

结论仅解除上述两个泛化P待办，不签全部provider/custom实现，不改变其他M1旧版本兼容条件。此次未发现需交原writer修复的具体本地缺陷；E独占矩阵回填，协调作最终行状态裁决。检查仅本文whitespace，不运行动态验证。
