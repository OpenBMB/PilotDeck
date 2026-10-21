# 缺口补齐 B组

职责：原运行/Loop/等待/finite：实现普通输入等待与新turn消费/释放的真实接缝，区分旧run继续与新run；不自动重放unknown。负责P0-31挂起/组合/SOP运行入口证据。

状态：2026-10-21实查get_goal=null，已创建本轮无预算active有界目标，createdAt1792583280。沿execution-discipline技能及仓库AGENTS，保留cb71a0b68+阶段5dirty/原lock。原轮证据保留不覆盖；本轮目标为实现/验证剩余能力与逐条证据闭环，不代全局签收。

## 精确写集与已对齐的生产边界

本轮文档只写本文。新增B独占`tests/adapters/a2a/B-remediation-runtime-admission.spec.ts`，沿实际E server+D可信host policy+A原native wait/consume，不手工seed status：消费确认失败必须零prepare/submit，首次执行在途/cleanup持server dispose，执行unknown后原等待重答零重送。原`src/agent/runtime/GatewayTurnExecution.ts`仅必要具体反例才修，当前不为准入另加无意义透传API/DTO；E原server前置检查自然复用该原单run执行owner。若后续需改生产先补准确断言。原B第三案缺事实拒绝继续保留，不改成新能力正例。

已追原普通input真实入口`request_user_input`→`GatewayUserDialogChannel.requestInput`→`user_dialog_request.wait`，原`respondUserDialog`/registry recovery只能把冷答复保存为next-turn-context，旧工具Promise不能恢复，journal不证明整run释放。故首批与E/D同意真实host首次task admission input/permission/auth profile：原E newSession/admit后、任何prepare/submit前由D policy决定等待，A原commit保存完整descriptor/not_started；仅fresh一次消费确认后才首次新run。该profile不假称已执行旧run暂停/旧工具权限恢复。A已收到not_started实际源与验证约束，不凭status造资格；原warm permission继续原Bridge。

跨组原writer保持：A原Observation/Transcript/store及一次消费；D原Scope/Bridge和可信policy/auth verifier；E Gateway类型/server/CLI/SDK及包；C独立wire验证。B只核原执行/释放与新准入失败边，不造store/registry/retry/history，不从query恢复旧发送资格。

## P0-31原来源落实计划

按phase-0 P0-31及B附录承接逐行映射挂起、组合、SOP运行；先列原入口和有效工件，再补本轮真实剩余。已有green未变不重跑；不以“更广待验”总括替代逐来源结论。fork/格式/产物A、媒体C、平台D、外部示例/包及浏览器产品入口E保持实际owner，B给运行侧准确证据而不代签生产部署。

## 首批实际出口及继续②③

新增B独占准入专项已实际4/5通过；唯一unknown案首测在原released异步保存前读known，现改用fixture原append完成gate，定向1/1 exit0，故五distinct均通过（4+1，不冒完整重跑5/5）。同入口strict exit0。实际server+D policy+A native文件，覆盖consume保存前失败零prepare/submit、保存后丢确认重试零run、并发答复至多一prepare/submit、原iterator EOF和cancel cleanup双gate持dispose、unknown后零重送。原helper不需改。

E转协调追加②执行中INPUT_REQUIRED/工具权限冷恢复、③已执行task普通followup，B继续不以首批完成代整体。扩展B独占写集`tests/agent/runtime/B-remediation-input-release.spec.ts`：真实createLocalGateway/原request_user_input producer/默认stdio/native事实；原event准确捕获wait/toolCall/request后，onEvent返回，外部exact cancel并等原finished的terminal+EOF及normal_path_completed，核旧工具Promise已取消、旧terminal一次，Gateway重建后仅新的显式输入起新run。A提供candidate与terminal_drained原native验证，E接producer和实际server，D校验，B不代写A/E。不能在onEvent里await cancel（abort需原iterator排空）；crash/unknown未release禁止从status造资格。

P0-31本轮实跑两TCP SOP节点恢复均在重启前L168 assistant回放断言失败，原request/节点模型/两handshake/stream前置过，未冒恢复通过；A确认tool-only assistant应入回放，需核native producer/同turn result及stream完整性，不删除断言。真实本地StaffDeck-final-accepted HEAD aaca69504导入需原PYTHONPATH；正确导入成功。真实owner+Gateway+正式审批重启专项已运行，因shared better-sqlite3是Node ABI141而合规Node22需127，正式auth启动失败，exit1，所有fixture finally退出；不重编shared node_modules、不换不合规Node冒通过。日志分别`/tmp/B-remediation-sop-tcp.log`、`/tmp/B-remediation-staffdeck-restart.log`。

SOP必要生产写集追加`src/sop/staffdeck/SopAgentLoop.ts`与原`tests/composition/sop-node-session-e2e.spec.ts`（E已明确授权单文件诊断/最小修复，不删除原回放义务）。实查node native有success/completed turn_result.finalMessage的tool_call但无assistant_message，diagnostics=[]、无compact；原runnerInput.host.persistence继承parent全ports却仅覆盖node两个legacy callback，persistLoopMessage优先原commitMessage遂写父。修为完整使用nodeInput.host.persistence，保其他host。验证两TCP等待恢复、节点模型固定、父子历史不泄漏及原turn唯一，修前失败日志保留。

## 最终运行证据（继续更新，不提前签整体）

本轮B新增写集另包括`tests/adapters/a2a/B-remediation-input-server.spec.ts`、`tests/adapters/a2a/B-remediation-terminal-task.spec.ts`、`tests/agent/runtime/B-remediation-permission-release.spec.ts`。E已授权原HTTP测试`tests/sop/staffdeck-sop-gateway-http-e2e.spec.ts`仅修业务请求计数：前后均以带tools请求为agent口径，标题另保total diagnostic；无删业务/恢复断言。

| 定向入口 | 实际结果与证据 | 界限 |
| --- | --- | --- |
| B-remediation-runtime-admission | 最终完整**5/5**；`/tmp/B-remediation-admission-final.log`；strict0。原4/5及unknown单案1/1日志保留 | 实际HTTP server、D policy、A原native；Gateway命令为受控fixture，不称真实Loop。未知事实异步保存先读known的首测保留，不改生产来迎合时序 |
| B-remediation-input-release | 最终1/1，strict0；`/tmp/B-remediation-input-release-final.log`，`/tmp/B-remediation-runtime/B-remediation-input-release.json` | 真实LocalGateway/默认stdio/原request_user_input/native。exact runId=turnId，cancel requested/normal_path_completed，ledger cancelled，result aborted_streaming；冷旧答复false，只有显式新输入才model1→2；原turn entries不变 |
| B-remediation-input-server | 最终**2/2**，strict0；`/tmp/B-remediation-input-server-final.log` | 真实server/Registry/LocalGateway；pending gate重答拒绝，release保存前失败与保存后丢确认均unknown；完整root与server重建后冷重答仍拒绝，model/prepare各1不增、无consume，dispose保AggregateError。E原正例单独归E，不重复加总 |
| B-remediation-permission-release | 1/1，strict0；`/tmp/B-remediation-permission-release.log`，`/tmp/B-remediation-runtime/B-permission-release.json` | 真实write_file/M15/默认stdio/native；tool_call20、permission_started21、completed22=deny/Permission prompt cancelled.、tool_result_message23=permission_required、ledger24=cancelled、result26=aborted_streaming；write0/文件ENOENT，冷旧allow deliveredfalse，model1。仅原释放实证，不冒尚未接完的A2A权限冷消费 |
| B-remediation-terminal-task | 1/1，strict0；`/tmp/B-remediation-terminal-task.log` | ③依协调/C的A2A1.0 §3.1.1/3.1.2/3.3.3裁决：terminal旧task消息拒-32004，旧native深等/model不增；无taskId、同contextId+referenceTaskIds新SendMessage生成新task，model1→2，不隐式复制旧私有历史。原same-task run3实验为被标准否定证据，不作验收 |
| sop-node-session-e2e | 最终stdio/TCP × awaiting_user/handoff **4/4**；`/tmp/B-remediation-sop-all-final.log`；strict0 | 原Gateway、真实默认stdio/TCP、localhost可控SOP/model。原node消息与mapping同源、父raw无node tool-call/results、冷原wait/revision/节点model固定、旧node entries不变、最终唯一reply。不是外部StaffDeck审批或远端模型 |
| staffdeck-sop-gateway-http-e2e 单主流程 | 最终**1/1**；`/tmp/B-remediation-staffdeck-http-final.log`，strict0 | 真实本地StaffDeck portable_sop HTTP（HEAD aaca69504）、原工具+inherit节点+完整Gateway重建，localhost确定性模型。首败inherit旧mapping→补mapping后标题总数断言2≠1→修agent口径后通过；不掩历史失败 |
| B-remediation-plugin-skill | **1/1**，strict0；`/tmp/B-remediation-plugin-skill.log`、`/tmp/B-remediation-plugin-strict.log` | 真实LocalGateway/默认stdio/session plugin；提示中的B-plugin:demo经原read_skill读取B_PLUGIN_GENERATION_BODY，正文进入第二次模型请求，正常唯一completed |

SOP实际修复另含原runnerInput.turn的messageEntries/savedSteer均取nodeInput，不能消息是child而映射来自parent。原continueNodeInput及durable reply recovery更换messages时同步重建mapping：只保同位置同值的原entry，其余null明确gap，不凭finalMessage造entry。nodeInput.persistence由原node TurnRunner.runExecution必建整套ports，未fallback父owner。A已对整persistence归因有限复签，后续mapping细节已交A原事实owner。

### P0-31 原来源逐条

| 原来源 | B范围实际处置 | 剩余精确条件及原owner |
| --- | --- | --- |
| src-b-coverage-122 / ME conformance汇总 | 原phase5/B各runtime单run/finite/Context/插件/树释放引用保留；本轮补实际input/permission释放与SOP持久隔离，不重复生成任务 | 汇总行不代表全版本/全部provider。ME方法/包外consumer最终源码对应归E、独立wire归C；B按最终②实现复签 |
| src-b-coverage-204 / UNI08全环境 | 本轮原default stdio/TCP组合四案、native原input/permission取消、真实本地StaffDeck HTTP均有实际出口；原已证fork/continuation引用/owner-drain沿phase5/B复用 | Linux/nsjail当前源码及隔离归D；Windows/旧sidecar按冻结范围暂缓；官方多provider归C。不得从本地绿升级全环境认证 |
| src-b-coverage-221 / 旧AR原始台账 | 有界重查原B coverage/evidence和phase0承接，只找到原缺失登记；MC/TRACK/SEP/CG/CONTRACT保原链接，不伪造AR | 历史台账仍证据不足；已交协调/原台账owner给原始记录或精确路径。该项不是runtime代码缺陷，不能新造台账关闭 |
| src-b-coverage-222 / SOP运行 | 修复node writer及mapping，组合4/4、真实本地StaffDeck HTTP1/1；追加正式审批原重启场景1/1，见末节 | 原ABI失败及首次route503日志保留。追加沿E隔离Node22 addon和原正式服务，B未安装或重编shared outputs；不升级远端模型或生产部署 |
| src-b-coverage-222 / 真实浏览器 | E最终StaffDeck真实browser 1/1、实际exit0；B只读核最终log/report，见末节 | E原产品入口独立证据，不由B HTTP测试代替；单一staffdeck-routing-enabled状态，不升级全matrix或生产部署 |
| src-b-coverage-222 / 生产部署 | 本轮只实现及本地验证，无发布/部署 | 发布与应用维护者需实际部署环境和业务验收；未获授权的生产改动不自行执行，不能称已部署 |
| src-b-coverage-222 / 完整树 | phase5/B原A continuation-reference与D owner-drain工件存在且原有限范围保留，本轮node父子写入实证加强 | 不是F1树累计预算，不升级任意插件或远端资源终止保证；原D/E最终装配联合出口分别归原表 |
| src-b-coverage-130 / SDK SOP §1/4/12/13 | 原scope/唯一owner/Port、unknown禁止重放、停止排空语义保持；本轮先真实producer/native再加服务测试，不造store/Promise恢复 | SDK公开exports/build/包外consumer及parity最终范围归E和原parity owner；B生产变更仅SOP，不宣称完整SDK门槛已由本地专项替代 |

Node22全部清NODE_OPTIONS并显式PATH；未运行全仓suite。B外启StaffDeck uvicorn17050已SIGINT正常退出（Application shutdown complete），其余B测试/strict会话均已收实际exit。无模型外部POST、commit/push/deploy，共享dist/node_modules/原lock均未写。

P0-31 C包外plugins实测回交新缺陷（`/tmp/C-public-plugin-dialog.log`）：提示含session plugin skill，原read_skill却仍base lister，namespaced读取not found。E交回B原session装配owner，追加`src/cli/ProjectSessionRuntimeBundle.ts`准确写集：有sdkSessionPlugins时，沿原contributions.skills immutable generation的Map/lister重绑read_skill，skillsDisabled仍保持禁用，不另造registry。C原包外body断言保留，修后C复验；B定向源码实测和strict，不修改C原测试。首批因A/E后续改源码本轮已完整重跑5/5 exit0，替代上表4+1最终出口；release-failure增强完整root+新server冷重答仍2/2，日志`/tmp/B-remediation-input-server-final.log`。

插件定向测试准确写集为新增B独占`tests/sdk/B-remediation-plugin-skill.spec.ts`。C原公开plugins脚本包外复验亦1/1、实际exit0（`/tmp/C-public-plugin-pass.log`），保留精确C-example-plugin:demo与真实body断言，正文进入model2；该轮为旧stage5安装SDK加修后源码host，不冒最终新包。E正在刷新源码快照并重编，最终包对应及包外结果归E/C原owner。

## 权限冷续接的B有限复签

2026-10-21只读核对D原`tests/adapters/a2a/D-remediation-wait-resources.spec.ts`冷执行权限案、最终`/tmp/pilotdeck-D-remediation-cold-permission.log`（1/1）及`/tmp/pilotdeck-D-remediation-native/D-cold-tool-permission.json`，未重复运行D通过案。沿E原server与permission hook确认事件和bus使用同一toolCallId；onEvent发起exact cancel但不等待自身iterator，原finished/EOF和取消cleanup后才保存release。新turn仍沿原M15/Bridge授权，无第二授权store。

该实际工件旧run的tool_call22、permission_started23、deny25、permission_required工具结果26、cancelled ledger27、aborted_streaming turn_result29，与terminal_drained原entry引用一致，cancel为requested/normal_path_completed。完整root重建后旧allow返回deliveredfalse；cold allow只消费一次wait（sequence32）并启动显式新输入。新M15 requestId不同，在fresh Bridge allow前effect仍0；最终model3/prepare2/write1、provider creates4/disposals4、sessionLeases0，旧turn事实保持，terminal旧task重答拒绝。B对原run释放与新准入接缝有限复签通过；D案不并入B本地通过数量，不升级任意工具/任意provider认证。

本轮B自有运行、SOP与插件修复及上述定向检查已具备有限交接证据。P0-31旧AR原件、正式审批ABI、最终新包与浏览器、生产部署分别按上表原owner保留，不以B局部通过代全阶段完成。

E后续交回最终隔离包`/tmp/pilotdeck-remediation-E-yfX8pO/{source,consumer,evidence}`，build/install实际exit0。B只读核`evidence/source-package-correspondence.json`明确列出`src/cli/ProjectSessionRuntimeBundle.ts`与`src/sop/staffdeck/SopAgentLoop.ts`，mismatches=[]，两处生产修复的最终快照包含已确认。C已接最终安装SDK的media/12 examples/A2A复验，结果归C/E；E真实浏览器仍在诊断/api/auth/status等待超时，mock native1/1不能替代。B已将真实StaffDeck checkout、backend/.venv/bin/python及三段PYTHONPATH交E，B原uvicorn已正常退出。

## 追加：正式审批原重启场景

协调/E追加仅补此前ABI阻断的原`real StaffDeck and Gateway restart restore a node session and its original handoff`，未重跑其他已通过门禁。沿E隔离source与`/tmp/E-remediation-node22-native/node_modules/better-sqlite3`（E已安装Node22 addon），不改shared node_modules。StaffDeck沿原final-accepted checkout及backend/.venv/bin/python、三段PYTHONPATH；harness沿原默认`/Users/a1/Desktop/claw/openbmb/deepseek-harness-dsh-v0.1.2-alpha.2`，协调复核入口/元数据存在，不冒该runtime本身执行认证。仅设置独立审批端口24830-24849，portable owner自选端口，无预存服务终止。

第一轮越过ABI与真实auth/health/login/publish后，原本地planner缺transport accounting导致原PublicModel结算拒绝、SOP discovery503，actual exit1，日志`/tmp/B-remediation-staffdeck-approval-node22.log`。精确追加测试写集`tests/composition/formal-approval-fixture.ts`：仅本地固定planner分支报告`options?.onTransportAccounting?.([])`，表明无网络attempt；生产settlement及真实auth/discovery/host均不改。第二轮已走通重启审批与最终reply，旧测试把全部session_metadata数量当父绑定唯一，实际3≠1，actual exit1，日志`/tmp/B-remediation-staffdeck-approval-accounting.log`；原cleanup先删root再dispose亦触发ENOENT。

原HTTP测试仅该场景改为唯一parentSessionId绑定=main，并加强旧entries完整前缀deepEqual，保turn_started2、全same session、最终reply唯一；cleanup逆序、逐项收集失败后再删root。最终`/tmp/B-remediation-staffdeck-approval-final.log` **1/1、实际exit0**：真实portable owner、正式StaffDeck与Gateway重建，原wait/revision恢复，stale/wrong parent拒绝、同request批准duplicate、节点同历史续接与唯一最终reply均过；本轮fixture子进程随清理退出。模型仍是localhost确定性服务，不称远端provider验收。E已将两处测试追加到source快照，无生产变更，无需为测试修复重包产品。

追加两文件strict最终实际exit0，`/tmp/B-remediation-staffdeck-approval-strict-final.log`为空。前一strict只报cleanup同步void与Promise类型不兼容，改准确联合返回类型后通过，无运行行为变化，未重复已通过单案。原ABI阻断现已由该追加证据替代当前状态，失败历史保留；旧AR原件、最终包外/浏览器及生产部署仍按各自owner分别结论。

A随后只读核对原测试91-160、SopNodeSessions原owner34-89及最终TAP，有限复签通过：parentSessionId绑定恰1且为main符合仅缺绑定才写、冲突则拒绝语义，不应限制全部metadata数量；旧entries完整前缀、turn_started2、同node sessionId及唯一最终reply均保留，未削弱恢复契约。逆序local→approval→owner→provider→rm(root)且聚合失败的清理结构合理。A确认TAP tests1/pass1/fail0/cancelled0/skipped0，接收B实际exit0报告，无修改、无重复测试。

E最终另交StaffDeck真实浏览器1/1、实际exit0。B只读核`/tmp/pilotdeck-remediation-E-yfX8pO/evidence/browser-staffdeck-settled.log`及`browser-staffdeck-settled/report.json`：stateCount1、staffdeck-routing-enabled passed/real、mockBoundary=null、runtimeMismatches=[]，正式bootstrap/runtime及knowledge/SOP页面、settings/lifecycle由E验收；截图为同目录`staffdeck-routing-enabled/g3-browser.png`。E临时runner等待原testid visible以覆盖lazy250ms，强断言保留、生产无改；该最终出口替代前述浏览器排障中的历史状态，不升级任意配置/全matrix认证。E也已snapshot-only纳原审批test/fixture最新cleanup类型，不为测试变更重包。

## L268原ID既有证据回交

按协调/E追加仅回已有证据，不重跑。范围为本地冻结测试插件、Loop APIv2及各原记录的实际consumer，不以两个minor发行矩阵总括。EXT-01沿真实磁盘ESM入口测试及原`reproduce-plugin-loader.md`脚本；EXT-02沿重复plugin ID准入拒绝；EXT-03沿phase1生命周期11项、partial create及逆序dispose；EXT-04沿loader的id/version/APIv2匹配先于create/model，LoopPlugin未声明通用requiredCapabilities，不能当支持profile再添新门槛；EXT-05沿late create/handler禁迟到effects及E实际lease/drain，任意插件私有Promise不由有界cleanup代证。phase1原137/137含这些入口，准确出处`phase-1/B.md:61-63`，没有新造独立TAP路径。

STATE-01/02沿`B-phase3-plugin-state.spec.ts`副本、JSON、当前/相邻显式迁移、未来/非相邻/缺迁移与非法返回拒绝；phase3/B.md记录最终17/17 chunk3074df、四改变分支4/4 chunk04e47e、final strict chunk2ee5b3，原17项早轮chunk2d6745不累计。无现存独立B TAP文件。STATE-03/05沿现存`/tmp/pilotdeck-phase3-E-recovery-final-20261020.log`8/8：真实Loop→sidecar候选保存失败不发布、fresh一次、native三cut只恢复7/7/undefined而非later99且cold factory禁止run。STATE-04沿B error/aborted/snapshot-failure无candidate及phase1迟到effect禁入；旧run异步snapshot跨新scope持久竞态若无A对应原断言，不合并冒已验。

RESOURCE-01的Loop项目覆盖全局按包规则有loader源码，但原磁盘复现脚本没有同名覆盖动态；既有`/tmp/E-phase3-identity-final.log`31/31含command body快照、standalone skill precedence。RESOURCE-02同日志含显式空数组、包相对路径和native空skills禁read_skill；旧`/tmp/E-phase3-discovery-renderer.log`8/9失败不能当最终绿。RESOURCE-03当前本地id/version/APIv2不匹配先拒，通用插件必需Port及远端profile未声明，不擅增当前范围。RESOURCE-04/05及C-ACT沿现存`/tmp/E-phase3-activation-final.log`7/7、`/tmp/E-phase3-reload-regression.log`6/6：同次publication、stage失败旧model可调用、候选清理、retired provider lease/MCP旧新session代次及最后引用释放；project published不等于旧session自动切换或全扩展effective。UNI由E沿这些实际scope逐格映射，不另造总distinct数。以上准确出处和有限缺口已回E，未改E表或重跑green。
