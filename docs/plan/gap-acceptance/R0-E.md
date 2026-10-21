# E R0 基线、原工件与剩余证据映射

2026-10-21，R0只读准备完成。依据本目录README及上级gap-acceptance-plan；唯一写本文件，不执行R1/R2/R3，不改变生产、测试、lock、环境或共享构建。用户再次批准的两个内部日志helper已存在，批准记录不触发本轮功能开发。

## 1. 当前现场与复现边界

| 项 | 本轮实际只读结果 | 对后续执行的意义 |
| --- | --- | --- |
| 工作树 | `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`；分支`standalone_alpha1_clean_1009`；HEAD `2412469877d8862fc5ae963590dc50cdb81ba257` | 不使用Desktop checkout；本轮未改HEAD |
| dirty | 原`pnpm-lock.yaml`独立dirty，419增/415删；另有本轮计划和gap-acceptance未跟踪文档 | 保留，不回退、不纳入基线提交、不重装 |
| Node | Darwin；实际`/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node`，`v22.23.3`；`/opt/homebrew/opt/node@22/bin/node`解析到同一文件 | 满足根与SDK的`>=22.13.0 <23` |
| pnpm | packageManager声明`pnpm@10.32.1`；现存缓存`/Users/a1/.cache/node/corepack/v1/pnpm/10.32.1/bin/pnpm.cjs --version`实际输出`10.32.1` | 仅运行版本查询，无安装/下载；后续可直接调用该缓存，不依赖隐式corepack下载 |
| 安装元数据 | `node_modules/.modules.yaml`记录`packageManager: pnpm@11.25.0`，mtime 2026-10-17T07:28:24Z | 现存安装不能表述为pnpm10.32.1从HEAD frozen lock生成 |
| lock结构对比 | HEAD/dirty/installed均lockfileVersion9.0、4 importers、1622 packages、1623 snapshots；YAML解析后dirty与`node_modules/.pnpm/lock.yaml`完整对象相等，HEAD与installed不等 | 现有测试历史基于这套安装环境；存在性/版本不证明HEAD可重复安装 |
| 具体差异 | HEAD overrides `@types/react:18.3.29`、`@types/react-dom:18.3.7`，dirty/installed无overrides；root React类型specifier/version由18.3.29变`^19.2.14`/19.3.0；MCP/genai增加supports-color7.2.0 peer解析；部分semver snapshot7.8.1到7.8.5 | 根package.json仍声明上述overrides。不能将同名顶层SDK版本相等推为整个依赖图相等；后续先裁决复用现存环境还是另行授权冻结安装 |
| 已安装版本 | MCP SDK1.29.0、Google genai2.10.0、ws8.21.0、tsx4.22.3、TypeScript5.9.3、yaml2.9.0，均直接读实际package.json/realpath | 无import应用模块、无服务请求；MCP只提供现有stdio framing，不是ACP官方client |
| 官方包 | 当前工作树node_modules无`@agentclientprotocol/sdk`、`@a2a-js/sdk`及其scope目录；root manifest无这两个依赖 | 没有可直接运行的官方client/peer，不把本地fixture充当互通 |
| 源码/构建 | `src/cli/pilotdeck-acp.ts`存在，mtime2026-10-21T01:52:17Z；`dist/src/cli/pilotdeck-acp.js`不存在；旧`dist/src/cli/pilotdeck.js`mtime2026-10-17T20:22:55Z | ACP只能定位到源码入口，不调用旧shared dist |
| SDK产物 | package `@pilotdeck/sdk@0.1.0-alpha.0`；`packages/sdk/dist/index.js`/client.js mtime2026-10-18T08:01Z，client源码mtime2026-10-20T16:43:22Z | shared dist早于最终修改，不证明匹配HEAD；旧tmp当前源码编译包不是冻结发行 |
| 发布入口 | root bin仅`pilotdeck`及`pilotdeck-agent-loop-sidecar`；SDK exports仅`.`和`./embedded` | 没有已发布ACP bin；A2A为可信host-only/client-only handle.a2a，无公开SDK/server入口 |
| helper | `src/composition/catchLogging.ts`2255字节、SDK `src/catch-logging.ts`1813字节，均存在 | 沿原批准复用。本轮未改helper、日志后端或caller |

本轮运行的命令仅为git、文件/JSON/YAML读取、版本查询和文档结构检查；无测试、编译、模型/provider、互通、安装、创建环境、提交、推送、部署。未探测provider配置或余额，G3以C原owner报告为准。

## 2. G1/G2/G6 准备结论

| 包/角色 | 冻结来源与现有物 | 真实支持范围、唯一剩余条件 | R0状态/责任 |
| --- | --- | --- | --- |
| G1 官方ACP client候选 | 阶段4 E§1/§29：`@agentclientprotocol/sdk@2.0.0`、gitHead `c2b1a8633745dd859a2732b4e17d5ed61e869bb6`；历史NPM发布时间2026-10-19T20:56:04.033Z | 这是SDK版本2，不是协议2；默认stable ACP协议1，experimental/v2不在profile。当前无已安装包、官方client executable或实际双端消息；需要一个该冻结版可运行client及其驱动入口、独立项目/确定性模型配置 | 外部缺证；E/协调取得既有可用client，安装/新环境不在R0 |
| G1 原规范 | `/tmp/E-acp-v1-schema.json`现存255170字节、JSON可解析，178个`$defs`；InitializeRequest必需protocolVersion，client fs/terminal默认false | 只读副本存在；提交出处沿原E记录，R0未联网重新认证远端。需要实际client协商消息证明十一类互通，不能拿schema替运行 | 待准备；E |
| G1 宿主profile | 原CLI `runAcpCli`及adapter/transport存在；参数仅`--project-root directory`；单连接真实Gateway、项目固定、stdout JSONRPC/stderr日志、停止await清理 | 本地已交initialize/new/text/update/allow_once/deny_once/cancel/EOF/dispose；load/resume/list/close/delete/fork/set_mode/set_config_option/authenticate等未发布方法为-32601，notification零响应；load实现归F2。MCP仅stdio准备，http/sse及client fs/terminal不支持 | 本地历史通过；官方互通外部缺证。完整包发布/ACP bin归F3 |
| G2 对端参考候选 | `@a2a-js/sdk@1.3.0`，gitHead `29417a5bb4038f804f310ce4fffd267a9375aa90`；历史发布时间2026-09-29T10:45:20.329Z；上游sample-agent/cancellable-agent仅候选 | 本地PilotDeck是client，实际需要运行server peer；不能将参考ClientFactory当已运行server。尚无现存peer发行/启动入口/地址/能力及调用计数工件，当前未安装SDK | 外部缺证；E/协调提供既有可运行peer和其server驱动 |
| G2 规范/codec | A2A v1.0.0 tag对应`173695755607e884aa9acf8ce4feed90e32727a1`；proto副本34461字节、generated30215字节、protojson71302字节均现存 | AgentInterface协商值`1.0`。原spec文本标Release Candidate v1.0，不能从tag名称推最新版正式发布。固定1.0 ProtoJSON/JSONRPC，无隐式0.3回退 | 待准备；源文本可读不是服务可用 |
| G2 宿主profile | Registry→Factory→handle.a2a，固定八字段binding；发布前card/文本模式门、SendMessage/GetTask/CancelTask及同task followup；finite单消费 | T1已交发布门；T2同context两task专项已交；T3 Task.artifacts P2已关闭；T4无自动重发；T5早stop/drain与replacement已交。仍无官方双端、远端effect/真实CANCELED资源释放证据。stream/history/status.message/server无实现，归F4 | 本地历史通过；官方互通外部缺证；F4未实现/显式不支持 |
| G6 冻结旧SDK/peer | 当前package版本0.1.0-alpha.0、当前protocol1.2、当前源码tmp build与结构legacy fixture均可定位 | 未发现原记录给出上一受支持SDK/Gateway/Module peer的冻结发行物路径、确切版本和承诺方向/支持窗口；不将本地当前编译输出或改版本号作为旧发行。规范1.0与候选SDK1.3也不能替PilotDeck旧peer | 外部缺证；协调提供明确支持窗口、旧包/旧peer及接入说明；A格式/B descriptor另交 |

固定外部来源仅供复核：[ACP SDK](https://github.com/agentclientprotocol/typescript-sdk/tree/c2b1a8633745dd859a2732b4e17d5ed61e869bb6)、[A2A SDK](https://github.com/a2aproject/a2a-js/tree/29417a5bb4038f804f310ce4fffd267a9375aa90)、[A2A规范](https://github.com/a2aproject/A2A/tree/173695755607e884aa9acf8ce4feed90e32727a1)。发布元数据为阶段4原观测，R0未刷新，不称当前最新。

## 3. 原工件存在性与证据强度

以下仅复读历史证据，无重新执行。存在工件与通过断言分列；原exit沿所属组记录，文件存在不产生新PASS。

| ID | 实际原路径/本轮存在性 | 可采用的历史范围与摘要 |
| --- | --- | --- |
| E0 | `docs/plan/phase-{1,2,3,4}/E.md`、各阶段closeout、阶段2`P0-29-evidence.md`/`current-method-map.md`存在 | 原来源、失败史和限定复签索引；不是全部行为通过证明 |
| E1 | `/tmp/E-process-owner-recovery.log`、`/tmp/E-process-owner-strict.log`及phase1/E-artifacts/process-owner-recovery三JSON现存 | 不同pid writer正常退出→successor，known/unknown/incomplete3项，零execute；不是活跃业务crash/跨host恢复 |
| E2 | `/tmp/pilotdeck-B-phase2-sigkill-1792504978366/acceptance.json`现存2147字节，含pid/code/signal/scope/producer/query/boundary | B真实SIGKILL观测flush后缺end1/1；不重开A121业务crash门禁 |
| E3 | `/tmp/pilotdeck-phase2-E-reload-final-20261020.log`26020字节，尾部tests2/pass2/fail0/cancelled0；`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-reload-observation-gfDuNb/acceptance.json`现存 | O1真实Gateway reload正常/旧producer sink失败2/2；旧scope/producer结束、新producer、query不重emit。本地fixture边界 |
| E4 | `/tmp/pilotdeck-phase2-E-optional-final-20261020.log`1073字节，tests3/pass3/fail0；controls-final同日期log3308字节，tests10/pass10/fail0 | K1三可选事件/扩展映射，K2八缺port+两迟到写入；不再待执行，无全状态/任意字段承诺 |
| E5 | `/tmp/pilotdeck-phase2-E-package-first-20261020.log`453字节，tests1/pass1/fail0；`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-package-exports-MuM97k/acceptance.json`1869字节 | P1最终源码独立编译、`.`/`./embedded`原exports包外import/typecheck、8函数/缺能力request0；不是正式安装/旧发行 |
| E6 | `/tmp/pilotdeck-phase2-E-method-map-20261020.json`及consumers-final.log921字节现存，tests2/pass2/fail0 | 104 Gateway/96 SDK/64 capabilities、29host结构及owner限定复签；single缺operation已由B修复，不拿旧缺陷做当前阻断 |
| E7 | `/tmp/pilotdeck-phase2-C-sdk-final-gates-20261020.log`35624字节，3pass/0fail；同目录read-only/write-allow/write-deny.json分别74079/83665/78230字节 | C执行E冻结SDK2/3/4+8三输入，真实WS/default stdio/原tool+permission+entities；模型fixture，usage unknown不提升 |
| E8 | `/tmp/pilotdeck-phase2-E-sdk-followup-final-20261020/{steer,reconnect}.json`、followup-first同日期`mcp.json`、followup-resume-final同日期`resume-fork.json`及各原log现存 | SDK5/10/9/7分别独立1/1；原fork失败与修后工件均现存；不拼一次十场景全套 |
| E9 | `/tmp/pilotdeck-phase2-E-sdk-text-abort-final-20261020/pure-text.json`、text-abort-second同日期`explicit-abort.json`及原log现存 | SDK1/6分别1/1；同block双拼修复、主动abort等待drain；修前pure-text工件仍在，合作取消不是远端强停 |
| E10 | `/tmp/pilotdeck-phase2-E-host-commit-final2-20261020.log`、host-commit-delivery-final、sdk-alias、strict-final4同日期log现存；tool-provider-second/strict-final同日期log及两个E-tool-provider-trace临时acceptance.json现存 | A119及D74/146同生产owner路径/本地HTTP审计、原trace及sink故障。mapping unavailable/incomplete保留，不认证官方provider |
| E11 | `docs/architecture/runtime-review-20261016/D/artifacts/phase2-R1-R2-20261020/validation.json`2217字节、同目录原TAP/JSON | D replacement1/1、copy失败/cleanup失败2/2与strict0；仅确定性adapter，不认证Linux/cgroup enforcement |
| E12 | `docs/plan/phase-4/E-catch-delta.json`44路径及reconciliation.json102路径现存；阶段4E§30–33最终记录存在 | Gateway等级3/3、Trace fanout2/2、T2双task1/1、Task.artifacts修后host1/1与strict等有原执行ID摘要。未给出对应磁盘raw日志路径，R0仅采用文档/执行引用摘要，不伪造历史raw文件；不重派已关闭项 |
| E13 | `/tmp/E-acp-v1-schema.json`及E-a2a三原件存在；阶段4prepare-tests/prepare-strict/cleanup-final及permission-sdk-check.log存在 | 规范/准备证据；不是官方client/peer运行。SDK官方包仍缺 |
| E14 | phase1/E-artifacts/public-model-operation原success/provider-error/timeout/修前反例、cancel-tool-drain/natural-tool-auxiliary事实JSON存在 | 保留失败→修复历史，本轮不重新判定模型/provider服务或Memory后端 |

本轮对phase1/E、phase2/E/P0-29、phase4/E中无花括号/通配符的98个显式`/tmp`或`/var/folders`字面路径作存在性核对：96现存，2缺失。缺失`/tmp/test-package`为历史示例，不能当实际工件；`/tmp/pilotdeck-E-catch-registry-final`旧构建目录缺失，对应历史只保摘要，后续unblocked日志现存。这不是全磁盘/所有历史工件完整性认证。包含`{...}`的SDK三工件及E8/E9关键路径另外展开核对；未列出raw路径的其他组历史结果仍以组文档摘要采用，不代签原工件保留。

Memory dream close原ERR_INVALID_STATE已由B后续修复及定向验证关闭；Task.artifacts P2已由阶段4后续收口关闭。旧E文档中的红/在途只保历史，不登记为当前缺陷。

## 4. P0-29 六十原来源的最终映射

来源身份沿`phase-2/P0-29-evidence.md`原60行，不新增身份。下表“通过”仅采用原范围，R0没有新动态通过；“外部缺证”只指列出的剩余子义，不抹除已通过局部。汇总行引用共同包，不再生成全Port/四场景笛卡尔积。E1–E14为上节原工件索引；其他组的最终语义以各自R0为准。G1/G2属于阶段4，不能冒M1额外门槛。

| # | 原来源 | 最终已有证据/原后续出口 | 唯一剩余项、owner及包 | 准备状态 |
| --- | --- | --- | --- | --- |
| 01 | A coverage L34 | 阶段1P0-13/14候选/导入局部 | D同版Linux/rootfs/cgroup与C provider组合，G5/G3 | 外部缺证 |
| 02 | A coverage L96 | A/C复签五发送、单attempt、known/fallback/unknown/冷账；E10及阶段1 | 官方provider usage/多attempt实账，A/C G3 | 外部缺证 |
| 03 | A coverage L119 | E10原Gateway/host/native commit同store、失败隔离/不重emit/释放；阶段2最终限定签 | 本地子义已闭；全环境只归具体G3/G5，不另造双源任务，A/E G8 | 通过（本地） |
| 04 | A coverage L121 | 原TCP unknown/恢复及SDK10，E1/E8 | 自然远端停止需C服务G3；不追加业务crash门槛，观测SIGKILL归15 | 外部缺证 |
| 05 | A conformance L33 | rollback/generation/cursor/dispose；D R1 E11、reload E3已交 | 原适用provider实际停止/隔离G3/G5，A/D/E汇总G8 | 外部缺证 |
| 06 | A conformance L39 | 方法目录E6、K1/K2 E4、当前包E5均交；operation/recordKind/unknown修复 | 冻结旧peer/支持窗口，A/E G6 | 外部缺证 |
| 07 | A conformance L45 | 本地memory排空及B后续Memory.close修复已闭；E14/阶段2closeout | 同次官方远端capture/close链，A/B/C G3 | 外部缺证 |
| 08 | A conformance L48 | S0及D R1/R2、E O1/K1/K2/P1/P2均有后续出口，E3–E11 | 汇总仅余G3/G5/G6适用外部子义；A/协调G8 | 外部缺证 |
| 09 | A conformance L60 | 原typed effects/unknown/receipt，有限动作同08已交 | 同08；不另生四场景全集，A/B/E G8 | 外部缺证 |
| 10 | A conformance L65 | 新收据/legacy本地P0-01/02已交 | 真实旧peer两协商模式与A entry/receipt同写，A/E G6 | 外部缺证 |
| 11 | A conformance L190 | 同02 A/C限定用量对账及P0-19来源gap | 官方精确费用/usage，A/C G3；估算/报告/账单分列 | 外部缺证 |
| 12 | B coverage L111 | dirty Linux slice只保原范围 | 合法delegated cgroup/当前同根源码，D/Infra G5 | 外部缺证 |
| 13 | B coverage L115 | 当前结构E6与B single5/5已交 | 冻结旧SDK/peer双向兼容，B/E G6 | 外部缺证 |
| 14 | B coverage L122 | 原有限S0/R1/R2/O1均有后续出口，E3/E11 | 同适用G3/G5/G6；B/协调G8，不重复Port全集 | 外部缺证 |
| 15 | B coverage L126 | E2真实SIGKILL缺end、重复query不改bytes1/1 | 原限定观测条款已交；不变成业务副作用恢复认证，B/E G8 | 通过（限定） |
| 16 | B coverage L197 | 原机制归属满足，新增producer/Port归属已签 | 原owner结论采用；无需重跑目录，B G8 | 通过（限定） |
| 17 | B coverage L198 | barrier/loss及A/C/D接线，reload E3已补 | 冻结版本/自然远端可见性按G6/G3，B/E | 外部缺证 |
| 18 | B coverage L204 | S0和有限动作已交 | 汇总余G3/G5/G6；ACP外部结果G1独立不代M1，B/协调G8 | 外部缺证 |
| 19 | B coverage L217 | Linux slice非全同根认证 | delegated cgroup/规范原件/rootfs权限，D/Infra G5 | 外部缺证 |
| 20 | B coverage L218 | 兼容服务原wire及本地provider测试保留 | 官方多provider版本/额度/实际wire，C G3 | 外部缺证 |
| 21 | B coverage L220 | E6当前目录、K1/K2 E4及single已交 | 冻结旧版本与承诺方向，B/C/D/E G6 | 外部缺证 |
| 22 | C coverage L28 | baseline/attempt校准本地修复已交 | 官方count成功/失败/取消与额度，C/B G3 | 外部缺证 |
| 23 | C coverage L29 | 两类signal/deadline本地证据与原政策已交 | 本地条款复用C/B/E原出口，G8；无新生成请求 | 通过（本地） |
| 24 | C coverage L51 | 当前模型目录/Module负例、E6与K1 E4 | 冻结旧peer模型方法/枚举兼容，C/E G6 | 外部缺证 |
| 25 | C coverage L60 | 原取消/正常/释放及后续HTTP/Google两案分别2/2；不改历史13/14 | 官方服务/SDK真实退出与部署边界，C G3 | 外部缺证 |
| 26 | C coverage L74 | C+D同sink及A119 E10；唯一reload E3已补 | 本地子义闭合，C/D/E G8；官方来源归G3 | 通过（本地） |
| 27 | C coverage L86 | factory11/reload3、缺方法/required/returned rollback，E6 | 实际冻结旧peer的初始化/拒绝，C/E G6；不造custom事务 | 外部缺证 |
| 28 | C coverage L90 | 本地预算拒绝/rollback已交 | 官方count/实际费用能力，C G3 | 外部缺证 |
| 29 | C coverage L156 | 本地四provider及原取消有限证据 | 官方OpenAI/Anthropic/Google live/真实SDK资源退出，C G3 | 外部缺证 |
| 30 | C coverage L159 | C不代签隔离 | 当前源码Linux/cgroup/rootfs，D/Infra G5 | 外部缺证 |
| 31 | D coverage L49 | SDK2/3/4+8 E7、D74 E10及replacement E11 | 其他适用执行provider环境，D G5；模型来源G3 | 外部缺证 |
| 32 | D coverage L70 | E7同turn tool/permission/entities三输入3/3已补 | 原缺公共出口/完整同turn本地子义已闭，D/E G8 | 通过（本地） |
| 33 | D coverage L71 | dirty Linux局部与E11确定性fork回滚分列 | delegated cgroup/规范原件/真实Linux完整适用run，D G5 | 外部缺证 |
| 34 | D coverage L73 | D prepareResults1/1、B effects四类9变体4/4分别已交 | 限定提交事实/数量/顺序/权限复签，不拼同案，D/B/A G8 | 通过（限定） |
| 35 | D coverage L74 | E10默认stdio自然工具→两次localhost HTTP/audit/trace2/2，C/D窄签 | 本地子义闭；官方来源可见性另归C G3 | 通过（本地） |
| 36 | D coverage L87 | D Port类型归属原满足；E6当前结构闭环 | 冻结旧wire/schema/SDK方向，D/C/E G6 | 外部缺证 |
| 37 | D coverage L94 | D R1/R2 E11、E O1 E3均交 | 原实际Linux/cgroup适用子义G5，D/协调G8；不重跑43方法 | 外部缺证 |
| 38 | D coverage L97 | 与34同组固定提交/cancel/unknown及B4/4 | 限定原条款采用，D/B/A G8，不新造toolResults全集 | 通过（限定） |
| 39 | D coverage L126 | C+D production同sink正常/throwing/释放2/2，E10索引 | 本地双领域子义闭合，D/E G8 | 通过（本地） |
| 40 | D coverage L146 | 同35原query保留sink_loss/sequence_gap/mapping unavailable | 本地子义闭；不称完整来源可重建，D/C/E G8/G3 | 通过（本地） |
| 41 | D coverage L159 | R1/R2 E11确定性适用Port/部分copy失败已补 | 真实Linux失败rollback/cgroup enforcement，D G5 | 外部缺证 |
| 42 | D coverage L160 | 原43方法close/drain与E11跨代归属已补 | 本地有限子义闭合；适用OS限制另归G5，D G8 | 通过（本地） |
| 43 | D coverage L162 | 固定scope/共享store、E3 reload同输入已补 | 本地子义闭合；无热setSink/历史迁移承诺，D/E G8 | 通过（本地） |
| 44 | E coverage L22 | 56格为引用，C+D/A119/B barrier/E loss及E3–E11已交 | 汇总按G3/G5/G6原子外部义裁决，E/协调G8；不造56套测试 | 外部缺证 |
| 45 | E coverage L27 | E6三处漂移修正、明确schema/validator/handler/DTO来源 | 冻结旧发行兼容，E G6；结构通过不冒全payload | 外部缺证 |
| 46 | E coverage L37 | 七模块有限S0/R1/R2/O1/K1/K2/P1及阶段3后续已交 | 远端退出/旧版/平台仅适用G3/G5/G6；隐藏资源属原创建方，E G8 | 外部缺证 |
| 47 | E coverage L96 | E6当前主语义/owner/能力/默认重试/收据目录，各owner窄签 | 原本地目录子义可采用，E/协调G8；不要求所有payload新增例 | 通过（限定） |
| 48 | E coverage L102 | 新收据/模拟legacy已交 | 旧peer与owner两模式同写实物，A/E G6 | 外部缺证 |
| 49 | E coverage L137 | unknown terminal/seq旧证据；K1三WS输入E4已补 | 原声明映射限定采用，E G8；任意result扩展不承诺 | 通过（本地） |
| 50 | E coverage L141 | E5最终SDK原exports包外类型/import1/1 | 正式安装/发行及旧SDK冻结物，E/协调G6 | 外部缺证 |
| 51 | E coverage L142 | E7/E8/E9十场景各固定本地输入已交 | 本地十场景通过分批采用；官方模型/版本/平台分别G3/G6/G5，E G8 | 通过（本地） |
| 52 | E coverage L143 | 当前结构legacy不代冻结版 | 上一受支持SDK/Gateway版本、发行物及支持窗口，协调/E G6 | 外部缺证 |
| 53 | E coverage L144 | P2六组同输入台账及纯文本/fork五工件，E8/E9保留失败 | 缺冻结before的整体版本parity不可补造，E G6；局部修复不重开 | 外部缺证 |
| 54 | E coverage L145 | K2 E4八缺port+两迟到写入10/10，正常3+1分批；完成后rewind保留 | 本地有限动态控制子义已闭，E G8；无全状态承诺 | 通过（本地） |
| 55 | E coverage L150 | E5包外黑盒1/1；没有运行shared build/npm install入口 | 正式pack/install/发行与旧版实际输入，协调/E G6 | 外部缺证 |
| 56 | E coverage L204 | 新收据/legacy当前fixture已交 | 真实旧peer能力有/无与A entry/receipt同写，A/E G6 | 外部缺证 |
| 57 | E coverage L238 | TCP EOF/ACK/TTL/capacity/cancel/manifest、E3/E4/E6均交 | 冻结旧peer与适用G3/G5；不重复本地组合，E G6/G8 | 外部缺证 |
| 58 | E coverage L242 | 阶段3P0-23身份/代次/scope、有限同答/冲突、原receipt冷确认、ack失败已交 | 真正双进程等待恢复G4（A/B/E）；原Promise/业务consumed跨进程恢复不可用，不用测试伪造 | 待准备；对应能力显式不支持 |
| 59 | E coverage L257 | 原父子孙/returned+registered rollback、阶段3组合/drain已交 | complete-only/隐藏资源由原owner承担；非合作远端实际退出G3/G5，E G8 | 外部缺证 |
| 60 | E coverage L259 | E26迟到Hook/MCP关闭、SDK9/handoff及E3 reload已交 | 冻结旧peer/跨host实际接管，E G6/G4；不声称完整handoff | 外部缺证 |

UNI-01–08、X01–15及七模块四场景继续由原矩阵精确条款约束：X04/X05的来源/usage外部义归G3，X06/X07/X08本地提交与SDK组合复用E7及原B/D证据，X09/X11/X15跨进程/旧发行边界归G4/G6，X12兼容归G6，X13复用E2/E3/E10并保incomplete，X14辅助结果不升级完整执行世界恢复。目录/测试总数不作M1完成率；M1仍未通过，协调在G8合并各组原子剩余项。

## 5. 后续候选入口与预期断言（本轮均未执行）

命令工作目录固定为本文件§1工作树，清`NODE_OPTIONS`并强制Node22 PATH。下列源码测试只供条件变化或具体缺失证据时使用，既有green不因本清单重跑。原命令存在不意味着G1/G2已可执行。

| ID | 候选命令/入口 | 必需输入、断言与准备状态 |
| --- | --- | --- |
| C1 | `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx src/cli/pilotdeck-acp.ts --project-root /absolute/isolated-project` | 真实源码CLI命令已确定；项目配置/确定性模型及冻结官方client executable/驱动尚缺，故G1待准备/外部缺证。必须由client spawn并保存双端wire，不向普通终端空跑；核十一类、一次响应/notification零响应、stdout纯协议、stderr、permission exact关联、cancel/EOF/drain及-32601拒绝 |
| C2 | `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test tests/adapters/acp/E-phase4-stdio-transport.spec.ts tests/cli/E-phase4-acp-cli.spec.ts` | 现成本地fixture入口，可定位但本轮未执行；只用于具体互通修复受影响回归，不能替C1官方client。应用错误1000+data.pilotdeck，标准四码、load专名拒绝已交，不重开旧-32000缺陷 |
| C3 | `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test tests/cli/E-phase4-a2a-task-content.spec.ts` | 现成真实Registry/Factory/handle装配但对端为受控localhost fixture；不能改称官方互通。G2还缺被冻结peer启动命令/调用计数/能力报告与独立互通driver，当前没有可诚实给出的官方peer执行命令。按T1–T5核card前publish门、同context两task、artifacts来源、等待followup、真实CancelTask确认、丢回包query/不重发、drain/替换 |
| C4 | `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test tests/sdk/E-phase2-package-exports.spec.ts` | E5旧独立输出和原exports命令已存在，可执行准备条件具备但未授权本轮运行；仅新源码依赖变化时重做当前包，不使用旧shared dist，不运行package-install.spec.ts。核8函数、两subpath、缺能力request0；仍不能认证冻结旧发行 |
| C5 | `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test tests/composition/E-phase2-reload-observation.spec.ts` | O1已通过E3；仅相关依赖/实现改变才运行。核旧producer真实drain/end、新scope独立、显式source query、零重emit、sink失败不增效果 |
| C6 | `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test tests/agent/modules/E-phase1-process-owner-recovery.spec.ts` | E1只证正常退出的不同进程恢复；不是G4所有新场景。真正等待/效果后确认丢失/终态消费重开由A/B锁定精确双进程入口，使用原持久owner、独立临时目录，不杀用户进程 |
| C7 | G6新SDK→旧peer、旧SDK→新peer（承诺方向） | 待提供冻结物、支持窗口、实际launch/exports及数据格式；无这些输入不给伪命令。至少核unknown method/enum、optional事件、receipt能力两模式；descriptor旧reader归B、Transcript只读/备份升级归A |
| C8 | G7原固定stderr/name-only分类 | 先消费E delta 44路径和具体原handler，若形成违反原合同的反例再锁原writer/最小新增断言；目前无新获批测试命令，待准备。Gateway两等级及Trace fanout不重派 |

## 6. G7 有限余量与三份结论

原helper的普通stderr分支带operation和过滤后的name/code/可用字符串关联；只有logger或格式化失败后退到固定`catch diagnostic unavailable`，末级stderr失败不递归。静态可确认它不抛出替换原异常；固定fallback本身不等于遗漏每个caller的operation义务，也不能据一个helper测试代签全部caller。E旧name-only取消分支须逐点证明是否误降级真实失败；阶段4ACP当前权限catch已使用同controller.signal及原reason身份，A2A使用同signal/deadline，不能继续泛称它们只按名字分类。R0未建立新的合同违反反例，G7保留待准备而非虚报失败；不改生产。

- M1：仍未通过；本地有限动作和十SDK场景已交，不再重复派；外部provider、实际隔离、冻结兼容与原适用恢复义仍由G3/G5/G6/G4逐条决定。
- 阶段3：原已支持恢复/等待/父子/扩展局部证据复用；累计树tokens/cost预算未实现，F1独立；原Promise不可跨进程复活。
- 阶段4：ACP受限协议1及A2A host-only/client-only本地profile有证据；官方双端仍缺G1/G2，load与公开入口、流式/history/server分别F2/F3/F4，不靠补验宣称实现。

## 7. 交付与目标状态

开始时真实get_goal返回null后创建本R0有界目标，无token预算；目标仅上述工作树/本文件和原证据映射。原阶段任务完成状态不重开。本文件结构核对完成后将该目标正常标complete；这只表示R0盘点交付完成，不表示G1–G8执行或M1通过。协调一次采用本文件及各组R0后，决定后续授权/外部输入，不自动进入R1。
