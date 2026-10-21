# M1 E组执行交付

2026-10-21。本轮仅按README原P0-29六十来源及阶段1–2前置推进。起始get_goal=null后建立无预算有界goal；没有重开ACP旧缺陷、复跑SDK十场景或扩F/阶段3–5。最终M1判定见[matrix](matrix.md)：仍缺明确外部输入，不称整体通过。

## 真实基线与提交对应

指定worktree当前HEAD `a6f2fbcd8`，原pnpm-lock dirty保留未提交。新的独立根 `/tmp/pilotdeck-M1-a6f2fbcd8/source` 由该提交git archive提取；前缀`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`，Node22.23.3、pnpm10.32.1。独立frozen install、memory和SDK必要编译均实际exit0，日志同级`evidence/E-M1-{install,memory-build,sdk-build}.log`；未全build、未覆盖原安装/shared dist、未改变manifest/lock。memory闭包是动态Gateway所需，SDK构建为真实tarball所需，不将无理由全build当门禁。

`E-M1-baseline.spec.ts`逐文件读取Git对象及S1最终source：a6相对241改变的26个src/packages/tests路径全部与原S1最终overlay逐字节相同，四个生产路径准确为AcpGatewayAdapter/AgentSession/TurnRunner/ProjectSessionFactory；根package/committed lock/SDK manifest两提交相同。新M1根仅原E-sdk-provider-driver有本轮明确overlay，其余25仍与提交相同。原失败是比较器最初未排除这个已声明overlay，而非生产漂移；修后1/1 exit0，`E-M1-source-comparison.json`保存逐文件结果。本轮不计算完整性值，不以字节相同冒旧测试重新执行。

本轮新增写集：本E.md/matrix.md、`tests/gap-acceptance/E-M1-baseline.spec.ts`、`E-M1-package.spec.ts`、`E-M1-provider-protocol.spec.ts`；必要改动原E唯一公共driver `E-sdk-provider-driver.ts`。只读依赖C新增`C-M1-batch-admission.ts`，C自己的runner/合同四文件由C同步。没有生产修改；其余组文档/测试不跨写。

## 当前SDK真实包安装缺口已补

原P1只将包布局symlink到consumer，已验证exports但没有真正pack/install。本轮沿SDK原manifest/files及已编译当前源码，复制到独立包暂存目录，真实`pnpm pack --pack-destination`产出tarball，独立consumer通过`pnpm add --ignore-scripts --lockfile=false <tarball>`实际安装依赖；之后只从`@pilotdeck/sdk`与`@pilotdeck/sdk/embedded`编译公开类型并运行JS导入，runtime函数及两subpath均成立。没有symlink回仓库包、没有全build，没有模型请求，不称正式发布或旧版兼容。

原始失败：`E-M1-package-1.log` exit1，pnpm pack不认识ignore-scripts选项；删不适用选项（原SDK无pack生命周期脚本）后pack成功。`E-M1-package-baseline-2.log`两个fixture各失败：前述显式driver overlay比较、offline metadata缺失（ERR_PNPM_NO_OFFLINE_META）。未修改生产或锁定伪依赖，改授权内独立registry安装。最终`E-M1-package-baseline-3.log`2/2 exit0；包原件 `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-M1-package-8ienab/acceptance.json`保存pack/install/typecheck/runtime命令及输出，tarball同目录。此前失败目录PDrBVO/1Dj1rl及failure.json保留，不用安装成功掩盖原失败。

此证据关闭E141/E150当前包可安装/公开exports准确子义；SDK十场景已有原P2分批行为证据直接复用。正式发布及P0-31全包外场景不加M1门；上一支持SDK/Gateway仍待真实输入。

## 旧候选的实际能力与方向

只读GitHub release确认`v2026.10.20`非draft/prerelease，published_at `2026-10-20T03:25:16Z`，target commit `96226d85f8a21e9095427085e431488f3cdaed39`，桌面mac/windows/linux实物存在；元数据落`E-M1-release-candidate.json`，未下载桌面安装包。bare冻结根`/tmp/pilotdeck-M1-v2026.10.20.git`，定向源码`/tmp/pilotdeck-M1-v2026.10.20-source`。初次全archive触发LFS媒体下载后及时中止回收，改禁smudge只提取src/tests/docs/root manifest实际exit0，再向A/B交稳定信号，不以中途目录缺失断言tag缺源码。

真实tag根为private pilotdeck0.1.0，workspaces仅desktop/ui；无packages/sdk、无Module v2、无runtimeCommitReceipts、无descriptor reader。旧Gateway协议1.1，当前1.2；旧GatewayWsConnection精确版本不等即拒绝。旧内部GatewayWsClient不是公开旧SDK，旧Gateway1.1也不能冒Module2 peer。静态比较确认可比较能力，不把无机制判兼容运行FAIL或自行窗口外N/A。B.md给Git对象命令/退出和普通Transcript与descriptor差异。

A沿此真实源码完成5独立进程：旧writer原件→当前只读→升级rename失败原Error及backup清理→新进程reopen显式升级append→旧reader读取五条已知事件，1/1与strict0。原writer/reader/Entry与tag对象、当前执行源与a6对象逐字节相同。具体工件/限制见A.md；旧reader无format版本门，不保证future或新增domain语义。该候选格式输入已冻结并验证，正式支持窗口仍待用户，不替SDK/Module peer/两收据协商。

准确候选方向交协调：普通Transcript可采用A已证旧→新只读/升级及新已知事件→旧read；Gateway协议1.1/1.2可在明确支持后验协商拒绝或承诺兼容；SDK/Module peer方向需要包含目标机制的真实受支持实物。不能修改当前版本号/造旧mock充发行。

## Provider原driver最小准备

C定位真实候选为Anthropic profile，原E driver仅OpenAI且每run单独预算。本轮原driver增加显式ModelProtocol（live必填）、默认45s、live必需同授权共享C batch；实际fetch前以exact encoded body callback取上界再admit，text1/tool2/cancel1共四send累计，失败不退款且stop；第5send在实际fetch前拒绝。保原stats/native/trace/SDK DTO合同，不建立第二生产账。源参数只能显式调用，C `runAuthorizedM1`无top-level/默认环境触发。

新Anthropic SSE fixture内存fetch通过真实adapter/WS/default stdio/原工具，同一shared admission累计1/3/4及输出预留256/768/1024；mode=live仅走准入分支，**零网络/零真实provider**。fixture JSON.length只是synthetic上界，不当实际token数或服务认可bound。`E-M1-anthropic-1.log`2/2 exit0、protocol-strict-1 exit0，缺授权fetch0。selected key/url输出字段脱敏单项`E-M1-redact.log`1/1 exit0；原artifact身份保持。临时配置0600且外层finally删除（包括早期setup失败），补断言后的受影响Anthropic单项`E-M1-anthropic-cleanup-final.log`1/1 exit0，未重跑无变更缺授权/脱敏单项。最终strict-3实际exit0；C已窄复签原协议/准入/脱敏。三个JSON只在M1新evidence根，不覆盖旧S4目录，隔离均sharedContainsProject=false。

真实live仍未发送：C缺当前服务身份/版本/额度证据、固定4send总input批准与认可的exact-body上界。官方count/账单、多provider/Google SDK退出另沿原条款，不能由Anthropic单route或本fixture关闭。C.md精确列所需输入及成本来源限制。

## 矩阵与最后门禁

matrix逐行包含原标准/原锚点、已有证据、提交影响、唯一剩余/owner、状态；机器核原60/current60/unique60及顺序身份、列数均通过，`E-M1-matrix-check.log`。B126真实kill已闭，不再“待业务crash”；E242双进程等待本地子义已由S-A关闭，旧Promise/consumption unavailable保持；A2A Factory跨进程只是阶段4额外，不替跨host完整接管。当前目录/unknown/K1/K2/SDK十场景已闭，不再造104payload或Port×四场景全集。缺冻结before的历史不得补造。

剩余合并输入仅三类：C真实服务/额度/计数与适用官方profile；D合法专用delegated root及权威规范原件；支持owner明确旧SDK/peer窗口/方向及Windows适用profile（如适用需runner）。D.md已交唯一delegated测试的具体合法准备/运行命令，不擅改system delegation。这些输入待协调，E不反复询问、不无限active等待，也不把缺证改PASS。

所有本轮runner/typecheck会话实际已退出，新增E文件及driver scoped diff-check0；未改原dirty lock、未live/提交/推送/部署。最终goal实际状态与用量在交付消息报告；本组complete只表示以上可执行闭环交付，M1仍未通过。

## 最新授权续包：真实旧协议与首版依据

用户选定v2026.10.20后，新入口`tests/gap-acceptance/E-M1-old-protocol.spec.ts`直接动态导入冻结tag真实GatewayWsConnection/GatewayWsClient，与a6当前Gateway及当前SDK GatewayTransport通过localhost WebSocket交互。三方向：当前SDK1.2→旧Gateway1.1、旧内部客户端1.1→当前Gateway1.2均只有hello，以4001/protocol_mismatch关闭，describe及business均0；旧客户端→旧Gateway匹配控制实际执行旧`list_sessions`，describe1/business1。业务owner仅stub，无模型。旧源码运行复用a6独立根node_modules的symlink，未宣称旧依赖独立安装。

首跑`E-M1-old-protocol-1.log`失败是匹配控制误用当前`gateway.list_sessions`名称，修正为真实旧方法后`E-M1-old-protocol-2.log`1/1 exit0，`E-M1-old-protocol-strict.log`exit0；原失败保留。三个方向原始wire、close与计数在`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-old-protocol.json`。此证据满足明确版本拒绝子义，不能称跨版功能兼容通过。

首版史采用当前分支Git对象：`packages/sdk/package.json`首加提交f94ec5cf6e986414dddb1a2e375fc357ade99cd0（2026-09-11），其版本已为0.1.0-alpha.0，真实SDK transport默认协议1.1；模块协议历史首加e9f0cfb（2026-09-02）。另分支38129812的SDK未出现在任何本地tag中。这些源码早于桌面候选日期，却未包含于该tag，说明日期不能替代版本谱系；也不能由源码首加推出首次公开发行或支持窗口。SDK SOP 13.4要求当前/上一支持版本与显式协商失败，版本策略要求SDK声明支持协议范围；未找到可将本候选认定为上一受支持SDK/Module peer的权威窗口。因此K仍保留，不能凭缺包或首加历史自行N/A。

本续包用户已确认唯一凭据源`/Users/a1/Desktop/.env`；C核仓库既有验证引用及现route关联，选LLMCenter/qwen3.6-flash-distill OpenAI profile。前述Anthropic是历史准备fixture，不是本次真实路由。E仍唯一发送owner，固定最多4send/256输出/45s/retry0、累计100元上限；截至本节追加时真实发送0，C费用/体量准入待交，未知余额不作为额外机械阻塞。两个内部日志helper的批准为既有实现授权，不扩本M1生产写集。

## 本续包失败证据与费用交接

原driver新增catch失败工件，仅保存既有rawSends/terminals/facts、累计admission与原Error诊断，沿selected key/url脱敏；写工件失败不覆盖原异常，不退款、不自动重发，原finally仍清理临时配置。新增OpenAI内存fetch抛错反例只执行新单项：`E-M1-failed-send.log`1/1 exit0、`E-M1-failed-send-strict.log`exit0。断言实际fixture fetch1、已扣input100/output256/request1、batch stopped、失败工件无selected key/url且两临时配置均ENOENT。零网络，不冒真实provider失败，也不重跑无变化green。

C最终定位当前费用阻断：可读`/v1/models`metadata没有pricing，目标模型价格详情及API-key价格请求均401，不能用模型API key冒管理session，亦不能把仓库内置Qwen价当LLMCenter实际路由单价/倍率。协调已一次向用户收集本route价格、价格表引用或免费确认；E不重复提问、价格探针或读取其他账户。用户100元授权及桌面来源保持有效，余额不是阻断。真实发送仍0，待可信quote及C准入后在新live evidence子目录沿原driver执行唯一固定包；此前本节与测试为可独立交付部分，不称M1或live通过。

E已只读核C唯一writer的`C-M1-desktop-source.ts`：import不读凭据/不发送，显式调用才读取桌面.env唯一PILOTDECK_MODEL_API_KEY；固定上述OpenAI route，缺key不fallback。ServicePriceEvidence必须提供可信来源/时间、CNY输入/输出每百万单价上界、单请求固定费上界及含服务隐藏计费开销的encodedInputUpper；总预留公式为`totalInputUpper * inputPerMillionUpper / 1e6 + 1024 * outputPerMillionUpper / 1e6 + 4 * fixedPerRequestUpper <= 100`，再由共享batch逐次扣减input/output/send。remainingRequests=4仅用户授权发送cap，不是余额观测。当前无真实quote，E未调用此factory读取密钥或发送；不填假价换取准入。待输入续包时再叠加C文件到a6独立根，避免将未执行的factory说成真实验收。

## 用户接受未知费率后的真实固定包

最新README裁决覆盖前述费用禁止发送条件：用户明确“你就用吧，大大方方的用”，接受本route未知费率，保留100元预算意图及4send/256输出/45s/retry0硬限制。C原source增加显式AcceptedUnknownFee模式，未伪造报价；单body65536 UTF8 bytes、全包262144 bytes为工程限额，旧inputTokens字段此模式计字节，不冒服务token或费用上界。E实查原goal仍blocked，工具没有resume参数；依最新授权继续工作，未假complete腾位。

新增唯一显式执行入口`tests/gap-acceptance/E-M1-live.ts`，仅带`--execute-user-authorized-batch`才运行，调用C factory→原runAuthorizedM1→原driver，使用桌面唯一key/固定LLMCenter/qwen3.6-flash-distill OpenAI route。新a6独立根实际执行`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx tests/gap-acceptance/E-M1-live.ts --execute-user-authorized-batch`，session12045已收exit0；北京时间2026-10-21 15:14:44–15:14:52（8.092秒）。没有额外生成探针、其他账户、重试或第五发送。

工件独立目录`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-live-cYSYrV`，text/tool/cancel三个原driver JSON及summary；同级`E-M1-live-execution.log`保留原执行输出，strict日志`E-M1-live-strict.log`exit0。结果：text1 completed；tool2 completed，真实read_file读取1次且tool.completed1次；cancel1的SDK run aborted。共享累计requests1/3/4、输出预留256/768/1024、工程输入字节14943/45254/60202。每次输出配置256，retry0，45s；没有扩包。

四attempt服务报告usage均provider来源：text3926输入/27输出；tool3933/49、4005/65；cancel3928/36。合计输入15792、输出177、total15969。原发送/终态/trace/nativeHistory/stats/冷读/SDK查询均有同一原attempt ID，4个唯一；stats与cold逐值相同，共享账不含临时root。SDK accounting仍null是原DTO限制，未补造完整账。读取唯一key只作工件不存在该字符串的布尔断言，三个JSON均通过；三个root两份临时配置均已删除。只读核验exit0，未输出key或.env内容。

**取消边界仍缺证**：cancel run=aborted，但其provider attempt=completed、responseComplete=true并有完整usage。模型自然完成先于abort，不得称provider流中断/资源退出认证通过；不能为补证自动第五send。原fixture强制流取消及真实本包SDK abort分别列证。

费用分列：四attempt均无nativeCost；stats costSource=built_in_estimate，总本地估价USD0.0081615（源码估价口径），不是LLMCenter报价或实际账单，也不认证100元费用上界。summary最初将未报告费用的累计初值写0，已窄修amount=null/reportedAttempts0并附correction，原execution.log保留，不用0冒免费。actualBillVerified=false；无服务明确CNY/RMB报告可触发100元停止。本包已经达到4send硬上限并结束。后续未获新授权不继续发送。

M1仍缺多官方provider/官方count/实际账单/真实provider流中断及SDK释放等原适用子义，K支持窗口/真实SDK与Module peer、L/N/W平台输入亦保持。真实本route文本/工具/SDK abort同链包已交C与协调审核，不以进程exit0代全部M1通过。

C随后对三原JSON及修正summary完成一次有限独立只读断言，实际exit0（00af54），未另发请求。复核确认上述原身份、body每send256、usage合计、累计准入与清理。trace仍incomplete，三场景原因条目分别24/24/23；SDK查询虽durable仍incomplete（三原因）且accounting=null。同链ID存在不等于全世界追踪完整、SDK完整账或provider流取消认证。E最终入口修正summary后strict `E-M1-live-final-strict.log`exit0；60行矩阵unique/order/column检查exit0。全部实际执行会话已收取结束；不重跑绿、不追加发送、不提交推送部署。

## 继续授权：首内容定向取消与原门禁纠偏

最新README明确首4send是首批技术限制，不是100元授权总请求上限；允许先零网络冻结首实际内容增量abort及原transport/reader/socket证据，再最多2新增live，不重跑文本/工具、不换账户。旧blocked goal仍无恢复入口，按最新授权继续实际执行，不伪造complete。

原E driver只增加`cancelAtFirstContent`及原Response.body.getReader/undici socket只读观察：原native.stream首非空text_delta即发原SDK abort，待原signal已abort再消费下一增量。零网络新spec首轮失败`E-M1-first-content-fixture.log`揭示E包装层未向原iterator归还，transport facts缺失；加finally调用原iterator.return（生产代码不变）后`E-M1-first-content-fixture-2.log`1/1 exit0，原底层stream.cancel、reader.cancel1 settled1/release1、cancelled/responseComplete=false均断言。首次strict只因socket Set类型漏once失败，修后`E-M1-first-content-strict-2.log`exit0，session64141已收。保留两次原失败，不以修改fixture隐藏它们。

真实新增仅1send：`E-M1-live-cancel.ts --execute-authorized-cancellation`，仍固定桌面账户/LLMCenter Qwen OpenAI、256输出/45s/retry0。session4652已收exit0，`E-M1-live-cancel-execution.log`保留；独立工件`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-live-cancel-mxQMHt`。原attempt `77e84a40-b605-440f-a2a8-4cd2abbc559e`：首内容true、原signalAborted true、readerCancelCalls1/settled1/release1、socketObserved true/socketClosed true；SDK aborted、provider attempt cancelled、responseComplete=false。不是首包自然结束后的取消；不证明服务端计算终止。

本次usage={}、usageSource=unknown、costSource=unknown，无nativeCost/估价金额，不补零。原ID在raw/terminal/trace/nativeHistory/stats/cold/SDK查询同链，stats=cold、共享无root、两临时配置删除、selected key不在工件，E只读assert exit0。新工程输入14948字节/输出预留256。累计实际5send=首4+新1；已完成定向目标，不用第2名额盲试。已知provider usage仍首4的15792/177，新增取消usage不可见，故不是总消耗为15969。费用未知不写0。

C原条款核明确P0-17没有账户实扣账单独立门；A96原逐attempt投影/聚合/冷读、C90 count缺失来源/预算拒绝/rollback已可关闭，矩阵02/28据原子义闭合，11保各官方profile/canonical映射明确子义。官方count归22；原生产远端count仅Anthropic count_tokens或严格官方api.openai.com Responses，已选Qwen Chat仅local/calibrated exact=false，不造任意count路径。代理目录不代官方直连，20/29仍缺官方适用认证。本段覆盖历史“actualBill unknown阻断M1”的过宽表述。

只读GitHub现证：完整a6f2fbcd8f807c6678b41c55d7ba8c45e1298db9的`gh run list --commit ... --limit 20 --json ...`实际exit0返回[]，没有查得该提交现有CI run；不推整个仓库无Windows runner，不dispatch。`gh release list --limit30`及v2026.10.20 assets只读exit0，候选有Windows x64/arm64 installer与其他桌面发行物，无SDK命名资产；列表不是全历史/私有分发不存在证明，仍不能自行免旧SDK支持政策。D已核Windows支持承诺与runner入口，W保当前提交run/image及原X15/CLI/stdio/tree覆盖，N保准确专项规范原件/revision，L系统delegation不执行。

C对新增cancel原artifact/summary完成一次有限只读核，实际exit0（ffd5f4），确认客户端in-flight transport/reader/socket退出及原unknown事实，不另发请求。矩阵04及11按原子义闭合，其余汇总仍保真实其他官方profile/L/N/K/W各来源，不将本route关闭泛化全provider。官方count最小后续方案已由C给出：同桌面key/LLMCenter origin固定claude-sonnet-5目录记录CLAUDE_5x3ex6，走原TokenAccountingRuntime(cacheSize0, timeout<=45s)的countRequestInput短request和原signal；先1次真实count，404/405/权限失败保原estimatorError及local/calibrated来源后stop；成功才有后续取消意义。此代理count可核原路径和fallback，不能冒官方直连认证；不混入本轮取消包，未执行、未新增批准循环，交协调确定后续顺序。

## 同账户count原路径实际结果

协调随后明确直接继续首1次count，不等新增审批。新增唯一显式入口`E-M1-live-count.ts --execute-authorized-count`，固定桌面key/LLMCenter origin、目录记录CLAUDE_5x3ex6对应modelName claude-sonnet-5、Anthropic协议；原TokenAccountingRuntime cacheSize0/timeout45000、原countRequestInput及原signal，不发generation、不设fallback账户。fetch只允许一次POST并记录原body/path/HTTP，不篡改response。入口strict `E-M1-count-strict.log`exit0。

真实session37081已收exit0，2026-10-21北京时间15:32:40.032–15:32:40.450，原`/v1/messages/count_tokens`短输入“Count this short input.”返回HTTP404，服务body记录内部path `/llm/v1/messages/count_tokens`。工件`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-live-count-6BVGnj/count.json`及同级`E-M1-count-execution.log`保留。runtime result tokens9/source local/exact=false/localEstimateTokens9/estimatorError="Provider token count failed with HTTP 404."；9为本地估计，不是服务返回计数或usage。原signal存在但未abort。服务未提供count成功/取消证据，不能据404推所有账户/模型不支持。

按授权失败停止，不做第二count、不换路径/模型/账户，不为测试取消制造额外generation。累计5 generation发送+1 count POST=6实际POST；首4已知usage15792/177，后续取消/count usage及费用unknown，原100元与未知费率接受保持，不伪造0或新报价。C仅只读复核；官方count成功/失败/取消门仍缺真实官方适用证据，当前代理404只关闭原runtime失败来源保留/fallback子义。

C对count原JSON完成一次有限assert，实际exit0（02339e），无后续调用；matrix02/04/11/28及22原子义已复核。身份边界校正：catalogRecord=CLAUDE_5x3ex6仅目录引用，wire实际model=claude-sonnet-5，没有record ID锁上游channel；本次仅证明该账户/origin/modelName这次原count路径404，不能泛化为固定目录上游或全部服务不支持。无需为此重发或改生产。E最终只读验证工件无selected credential、HTTP404/local/exact=false/estimatorError及60行矩阵顺序/列数exit0；新文件whitespace检查无诊断。所有实际会话已退出，C已归并交协调，无待跑本地进程；不重复green、不提交推送部署。

## 最新用户范围与双协议实际失败

最新README裁决以LLMCenter Claude/Google原生协议测通为准，不再增加厂商直连身份、官方count成功或账户账单门。Windows用户暂缓；D已完成当前Linux资源enforcement/释放及历史规范定位，L/N不再缺外部授权或原件。此前相反描述仅保留历史时点。两个内部catch helper路径的批准收到，已有授权保持，不扩大本M1生产写集。

E沿同桌面凭据与原adapter/SDK→WS→default stdio执行每协议主选及唯一备选各1次，均输出256/retry0，配置timeout45000。主选Claude sonnet5在`E-M1-anthropic-live-uqpKJY`原HTTP429/SSE记录“当前项目全部项目 Key 合计每分钟请求数已达上限”；主选Google flash-lite在`E-M1-google-live-65yM9E`原native cold记录429/RESOURCE_EXHAUSTED及同项目RPM原因。冷却后备选Claude sonnet4-5日期版在`E-M1-anthropic-live-b1ATKz`原HTTP200 SSE api_error“渠道未启用”，不能当成功或限流解除证明；备选Google flash在`E-M1-google-live-xF71I2`仍原429/RESOURCE_EXHAUSTED。Google native-error-extract.json只从原冷存model_stream_event提取，不是新请求。四次均失败/不完整，usage/cost unknown；C主选/备选只读复核e86dbf/7e6cbd均exit0。重复项目级错误后全部停止，不试更多模型或换账户。

累计实际9 generation+1 count=10 POST。首4报告15792输入/177输出仍只是已知部分，后续未知不补零。Google原SDK使用global fetch，driver在原串行隔离范围临时观察并finally还原；原Google SDK零网络fixture1/1、协议strict均通过。Google生产会删除provider timeoutMs而用idle watchdog，当前45000配置不能冒已证明整体45s期限；未来执行包须先补原options.signal的整体deadline。没有运行Linux模型包，限流尚未解决。

## 指定分支真实SDK/Module双向证据与插件边界

用户指定`standalone_alpha1_lantay`已冻结commit `45838cf69f476edf8358617ab613698e0896fac5`，源码`/tmp/pilotdeck-M1-lantay-45838cf-source`，bare对象`/tmp/pilotdeck-M1-lantay-45838cf.git`。该分支就是本轮有效旧基线，不再等待发行SDK窗口。旧SDK实际tsc构建exit0，依赖复用a6独立安装，不冒旧lock独立install。真实旧SDK0.1.0-alpha.0/Gateway1.2、Module2.0；旧包无当前experimentalEntities/PilotDeckEntityQuery。真实pack/install成功，首次consumer错误要求新增API而typecheck失败保留；在原已安装consumer改为共同公开Options/createPilotDeckClient/createEmbeddedPilotDeckClient后tsc及运行exit0，无重复pack/install。工件`E-M1-package-RSD9JH/{failure,acceptance}.json`位于系统临时根，边界仅共同exports。

`E-M1-lantay-compat.spec.ts`真实当前SDK↔旧Gateway及旧SDK↔当前Gateway经localhost WS各listSessions一次成功；真实双方Module2 adapter原hello/capabilities/execute frames互经原validator通过，`E-M1-lantay-compat-1.log`2/2 exit0；不是全SDK十场景或持久收据证明。真实两侧car JSONL声明在`E-M1-lantay-capabilities.json`：旧无runtimeCommitReceipts/runtimeObservation/agentLoopPlugins，当前分别1/1/2，`E-M1-lantay-capabilities-2.log`exit0，未伪造旧flags。

原兼容承诺对应phase-0 `src-e-coverage-204`（MP-5）和`src-a-conformance-review-65`：旧端事件不能因宿主支持receipt而跳过保存，实际entry+receipt同写另需A原owner证据；SDK SOP13.4双向业务与能力拒绝分别判。真实跨版本侧车测试保留四次探索日志：首次揭露当前guard拒绝；第二/三次分别是测试未提供旧factory的capabilities.transport及误把新nested输入给旧flat AgentLoopInput，按真实旧入口修正，不改生产。`E-M1-lantay-turns-4.log`首先通过反向业务，最终`E-M1-lantay-turns-final.log`1/1 exit0含四配置：当前implicit默认/minimal空plugins/legacy三者→旧侧车均在execute前明确拒绝（send execute0/model0/event0/保存0）；旧宿主默认→当前默认侧车原Loop文本成功、model1、原onDurableMessage1且内容相符。完整双方sent/wire/result见`E-M1-lantay-turns.json`；内存回调不是Transcript同entry持久化认证。

准确代码边界：当前`agentLoopSidecarClient.ts:886`无条件要求agentLoopPlugins2，`:1350`未指定配置时发送minimal空plugins；`plugins/config.ts:5,22`明确minimal空、legacy展开8个恢复/压缩/校准/structured插件。旧`agentLoopSidecarServer.ts:764`默认仅streaming/cancel/status，旧CLI`:118`构建config不读agentLoop、`:198`直接创建旧AgentLoop；旧Loop`:631`自动compact、`:1174`large-file repair及`:1445`模型重试均固有启用。故legacy不是既有旧peer降级profile，直接跳过guard会将当前minimal策略变为旧固定策略，也无法支持插件状态/描述符；未找到已支持且可运行的当前宿主→旧侧车profile。结论为**当前宿主→旧侧车功能兼容失败、必需能力拒绝正确；反向文本业务通过**。不放宽guard，不以反向通过或Module2结构通过称K全通过。跨版本数据/收据及其他模型/工具方法仍依明确原子义保留。

## Linux整体deadline与原provider零live准备已交

E原driver增加每次原native.stream的独立AbortController截止，和原options.signal合并，finally清timer/原iterator.return；所有协议沿同一signal，不假Google timeoutMs等于整体期限。新Google原SDK挂起Response.body反例100ms触发、fetch1/原signal abort/无重试，`E-M1-google-deadline.log`1/1 exit0。因原driver接缝改变，受影响Google成功wire/挂起deadline及首内容取消三项同批`E-M1-driver-affected.log`3/3 exit0；非新live。`E-M1-linux-prep-strict.log`与同步共同exports后的`E-M1-lantay-compat-final-strict-2.log`均exit0。

driver新增可选executionProviderFactory，默认仍原Node world；Linux注入原NsjailSessionExecutionProvider，不替代world。trusted binding完全沿Gateway，输入改由原handle.world.fs.writeText写入，readFileInRange仅计次，stop/dispose调用原handle，provider.dispose保留。记录binding/generation及实际dispose次数，初始化写失败先归还原handle。新增显式零网络入口`E-M1-linux-world.ts --execute-zero-live-linux-fixture`，无live模式/凭据读取；原OpenAI adapter消耗两段内存SSE驱动一次真实read_file工具和文本结束。

远端新的独立根`/tmp/pilotdeck-M1-a6f2fbcd8-E-linux/{source,evidence}`包含当前a6生产source及E测试overlay，复用D已安装Linux node_modules（不是独立lock安装），原memory/SDK必要tsc均exit0，未复跑全build。首archive因不存在根tsconfig.base.json返回1，保留；纠正列出的实际输入后source-2 archive/复制/提取exit0，mac扩展header警告不作为构建失败，未带mac node_modules。Node22.13.0沿D既有nsjail/rootfs/LD_LIBRARY_PATH。

实际授权专用`pilotdeck-d-m1-20261021.service`经原delegated helper指定上述唯一入口，`E-M1-linux-world-1.log`exit0/service runtime9.732s。原SDK→localhost WS→Gateway→default stdio→原Nsjail world调用原read_file1，fixture fetch2、文本终态completed。绑定generation1/network deny，原文件bytes="fixed natural tool input\\n"，原handleDispose1/providerDispose1；实际generation session cgroup在dispose后ENOENT。后置只读原service=LoadState not-found/ActiveState inactive、父service cgroup不存在，命令exit0。没有修改父层持久配置、没有触其他任务。日志包含默认可选browser-use MCP缺失@playwright/mcp/cli.js而启动失败，工具read_file不依赖该MCP且本窄包成功；不能称browser/MCP可用。

原JSON含bindings/group路径与退出断言，工件已复制本地`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-linux-zero-live/{E-M1-linux-world.json,E-sdk-provider-tool.json,E-M1-linux-world-1.log,E-memory-build.log,E-sdk-build.log}`。这只完成真实jail接线/输入效果/清理的零网络准备，**19/33真实模型+jail组合尚未执行**。累计仍9generation+1count，项目429复现后未发探针、未传凭据远端；后续仅当前usable route成功后按协调最多2send包执行。当前10/48/56真实存储专项已直接交A原writer，新A-M1文件，不改E文件、不绕plugin guard、不造旧receipt。

A随后交真实持久专项1/1与两入口strict0，E只读核`A-M1-lantay-persistence-rHlP9l/process-evidence.json`：write PID41270原旧TurnRunner→JsonlTranscriptWriter model1/saves1/4entries，assistant sequence3原entryId；reader PID41277真旧+当前reader cold assistant1/result1、bytesUnchanged/model0，两进程exit0。旧writer返回void，无commitOperation/queryCommit/runtimeCommit字段，不造receipt；原wire/JSONL与首次fixture关联失败保留。matrix10/48/56据A原owner证据关闭实际legacy保存/冷读子义，不能称旧entry+receipt同写或当前host→旧sidecar功能通过。插件正向失败仍52，不重跑E四配置。最终60行order/columns/whitespace及LinuxJSON检查exit0，所有本次exec/ssh/scp会话均已收取，无待跑模型/远端service。

## 最新继续实测：Claude通过、Google限流、Linux真实效果后限流

用户最新“测吧，或者用桌面.env_deepseek那个key”，协调明确原双协议各1次冷却复测、Linux最多2send优先。C核新指定文件只有key无路由，后续用户明确仍LLMCenter；不凭文件名猜DeepSeek官方域名、不试发新key。原Claude primary这次已通，按协调沿原桌面.env可用route执行Linux，不等待备选或再探可用性；本轮新key模型POST0。原goal再次实查仍blocked且无resume工具入口，继续最新授权实际工作，未假complete。

Claude冷却复测session62340 exit0，工件`E-M1-anthropic-live-05rxRq`：attempt `ed2a0adb-e870-4f4e-8bed-03fedfde4577` completed/responseComplete=true、非空文本，provider usage input2/output20/cacheWrite6184/total6206。原SDK/WS/default stdio、native/stats/cold/SDK同ID与配置清理均driver通过；C58df1a只读复核exit0。这是LLMCenter Anthropic API测通，不冒厂商直连。Google本次唯一primary复测session38222 exit1，`E-M1-google-live-oX6yiF` attempt `dd5e0ea0-3cda-41a2-93a3-785538d71167`仍429/RESOURCE_EXHAUSTED同项目RPM，failed/unknown、deadline未触发；原native冷事件提取保留，Cdb141c exit0。没有继续试模型。

Linux入口仅新增显式`--execute-authorized-linux-live <private-json>`；0600文件只含最小序列化ProviderSource和2send/131072工程bytes/512输出预算、每次256/整体signal45000/retry0，不含完整.env。Node进程读取原C source后经ssh stdin写远端随机文件，标准输出只路径/协议/模型/传输成功，不输出key，不落本地含密钥文件；远端入口核mode0600、读后立即unlink、finally再次unlink。原C factory默认1send不改，只此明确Linux包覆盖auth2；source文件不含任何账户fallback。

远端原独立root/source运行同专用delegated unit，session85541实际exit1/service runtime26.258s，原run最终failed，失败工件保留。原SDK→WS→Gateway→default stdio→原Nsjail world：第一attempt `fe913705-163a-4a12-b375-da654dd14ce9` completed/responseComplete=true，原Claude tool_use read_file(input.txt)触发真实jail读取1次；provider usage input410/output14/cacheRead3350/cacheWrite742/total4516。原持久tool_result sequence23 success，content="1|fixed natural tool input\\n2|"，receipt owner transcript、原tool-result-message sequence25保留同toolCallId。第二attempt `40416d17-d312-41ac-b16a-cefa63f06d4d`返回项目RPM429、retryAfter41000，usage/cost unknown。两send已耗尽立即停止，不以未知补零、不新key自动续包；deadline未触发，失败不是45s timeout或jail read失败。

本地原件`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-linux-live-claude-1/`含failure JSON、execution.log、native-history-post.json、post-run.json/post-run.log、service-post.json。原failure在finally前保存，dispose counters0只保该时点，不能推最终没清理或造最终计数。后置独立只读入口`E-M1-linux-post.ts`实际exit0：原文件bytes精确相符、实际generation session group ENOENT、两临时runtime配置及远端private JSON均ENOENT；原SSH检查service not-found/inactive及父service cgroup不存在exit0。没有额外PID逐个观测，本包不冒PID级kill认证，D已有资源单项证据单列。原cold stats文件只读复制供C逐ID核，失败run未经过成功driver的SDK/cold全断言，不补造。selected credential在这批11工件中不存在的布尔检查exit0；最终三入口strict0。

累计实际13generation+1count=14POST：之前9gen+本次Claude文本1/Google1/Linux2，已知usage新增两成功attempt，失败仍unknown。C Linux provider有限核a8521e exit0，确认first completed/secondRPM、raw2/admission2/stopped、reads1、deadline未超；清理与原工具持久结果另只读核。当前真实model→jail工具效果/后置释放已交D按原19/33限定子义判，不将整run failed改PASS，也不以此替Google或正向plugin功能兼容。

D随后只读c1af16原owner复签，D.md末节“E Linux live失败包的D限定复签”：原tool_result_message恰1且有receipt，raw success同toolCallId/bytes实际进入第二请求；后置group/unit/config/文件bytes成立。原19/33限定当前model→SDK/WS/Gateway/default stdio→Nsjail实际效果及退出组合可闭，无新增最终文本completed门；整run failed/exit1、pre-finally counter0与无PID采样不改。协调明确采纳，矩阵19/33及共用此组合引用已归并关闭，P/K其他原门不自动关闭。C post原native/settlements9f2511与cold journal两ID51e23c只读核exit0，不冒fresh collector/最终SDK query认证。

协调继续明确备用key Google正式1send验收（非availability probe），用户已确认同LLMCenter，目录GEMINI_g5uc5u/gemini-2.5-flash-lite START。原`E-M1-live-protocols.ts google --specified-alternate-key`仅Google支持该flag，调用C显式route/source工厂读取唯一.env_deepseek PILOTDECK key；auth覆盖1send/65536工程bytes/256out、metadata准确改为Google备用key本包，不遗留Linux2send含义。原Google SDK/adapter不变，整体signal45000/retry0。新入口strict `E-M1-google-alternate-key-strict.log`exit0。

实际session54987 exit0，工件`E-M1-google-live-kPyYlq`：attempt `9c7186bd-ca10-44ad-b3ae-6755079a9738` completed/responseComplete=true，原文本非空、provider usage input3923/output12/total3935。原driver正常SDK→WS→Gateway/default stdio、native/stats/cold/SDK原ID与配置删除断言通过；global fetch恢复、deadline未expired。selected备用key不存在工件、两配置均删除及终态布尔复核修正一次纯shell JS括号后exit0；该语法失败无模型请求。已交C一次有限只读复核，不继续Claude/Linux/count或再探。

最终累计14generation+1count=15POST，7个known generation（首4+Claude复测+Linux首+备用Google）与7个unknown；服务未提供总费用不补0、不将内置估价当账单。Claude/Google用户接受原协议各已实际测通，Google旧key的所有429与Linux整run失败完整保留；新成功不代旧sidecar当前→旧plugin功能兼容。所有本次模型/远端/类型检查会话已收取结束。

## 最终原合同归并

C对备用Google原工件的有限只读复核880c97已exit0，确认原attempt、provider usage、冷热/SDK一致与配置清理；未追加请求。B.md末节“2026-10-21 原07/59有限合同复核”已交：07默认native原afterTurn同代准入/关闭排空已有原generation lease、工作完成屏障及后续Memory.close/controller证据，capture建议性且void非receipt，无另一个同次官方远端capture调用门；59已接纳Handle/父子rollback、title drain、原HTTP reader/socket及Linux资源退出分别有证据，按选定资源合同关闭，不拼成同案，不声称服务端计算停止或任意custom隐藏资源已认证。

E据原owner结论回填matrix07/59并消除已关闭P的汇总待办；05所引用20/29已闭，按原限定组合闭。其余跨版汇总仅共用52：当前host三配置→指定45838cf旧sidecar均在execute前因缺agentLoopPlugins2拒绝，功能兼容失败保留；正确拒绝与反向文本通过不替正向功能。故M1仍未通过，唯一当前未闭项为该K功能失败；W按用户暂缓，10/48/56旧保存/冷读不再列缺口。本次仅E文档归并，无生产改动、无模型请求、无新测试或全量验证。

协调随后明确采纳B原合同结论。最终仅文档结构检查exit0：60行唯一且顺序/列数正确，E与matrix无尾随空白；无待B/泛P残留。剩余混合行集合为06/08/09/13/14/17/18/21/24/31/36/44/45/46/52/53/55/57/60，其中52为“混合缺证（含功能失败）”，其余为共用52的“混合缺证”；这19个引用不计作19个独立问题。Windows仍暂缓另列，无模型或远端进程待收取。
