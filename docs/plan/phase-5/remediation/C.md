# 缺口补齐 C组

职责：冻结A2A普通输入/权限/认证/冷恢复合同与类型来源，独立反例及端到端复核；核多模态和公开外部示例原条款。合同可执行后直接交原owner，不只停在设计。

状态：C本轮交付完成。2026-10-21 实查get_goal=null后创建本轮无预算有界目标；当前已完成独立反例、原owner修复复核和最终安装SDK范围验收，不代全局签收。沿execution-discipline执行，原轮失败和中间证据保留；最终结论见末节。

## 编辑前精确写集

- 文档唯一写集：本表 `docs/plan/phase-5/remediation/C.md`；冻结合同写在本表，不新建平行总台账。
- 新增独立测试写集：`tests/adapters/a2a/C-remediation-continuation.spec.ts`（真实生产producer/SDK/server/原facts链，覆盖普通输入、权限、AUTH、冷恢复及反例）；具体入口锁定后实施，不手工seed伪造producer。
- 只读P0-31原条款、多模态与公开外部示例及直接相关入口；必要的新独立验证另在本表先登记准确路径。
- C生产写集暂空；E adapter/mapper/server/SDK、A原facts/恢复、B运行等待、D权限/auth由原整文件writer实施。常规交接直接进行，不逐批待协调。
- 保留cb71a0b68和阶段5未提交修复、dirty lock，不写原安装/shared dist，不提交推送部署或新增provider；E唯一必要live沿原预算。

追加独立测试写集：`tests/sdk/C-remediation-multimodal.spec.ts`。实际公开SDK→WS→默认Gateway/Loop→原model parser，注入确定性fetch观察image/text与PDF/audio准确支持边界及原持久输入；支持显式 `C_REMEDIATION_SDK_ROOT` 经installed package exports解析运行，不绕私有SDK源码。不重跑已通过provider-transform子集。

追加独立测试写集：`tests/sdk/C-remediation-public-examples.spec.ts`。复制现有公开示例到外部consumer目录，从其安装包解析公共exports，连接真实默认Gateway执行；模型使用本地确定性注入，不产生live费用。E保留示例和README唯一生产writer。

## 冻结协议与最小合同

- A2A 1.0 JSONRPC；参考规范commit `173695755607e884aa9acf8ce4feed90e32727a1`，官方SDK `@a2a-js/sdk@1.3.0`。§3.4 followup是`SendMessage.message.taskId`，context可推断但显式错配拒绝，没有额外Followup RPC。
- §7.6 AUTH_REQUIRED返回Task及说明性status.message；普通Bearer仅服务器scope，task proof走带外`X-PilotDeck-Task-Credential`，不得混入原history。metadata只传challenge引用。
- 首批真实producer是D固定host policy→E首次submit前准入分支→A原facts原子发布wait；release仅`not_started`。首次请求零prepare/submit；冷恢复在A原wait一次fresh consume提交后才首次prepare/submit。不能据此宣称恢复旧tool Promise或重放已执行/unknown run。
- A唯一持久owner：`publishServerTaskWait`/`consumeServerTaskWait`；DTO含waitId/kind/requestId/sourceMessageId/sourceRunId/createdAt/expiresAt/request，日期以A实际ISO string为准。同message完整重投返回already_consumed及原runId，不能再grant；ack unknown不mint。
- D唯一验证owner：`createA2AServerContinuationPolicy`；普通input非空text、permission精确allow/deny且requestId匹配、AUTH独立verifier。E先scope检查，再D验证，再A消费；deny零submit。B原run内warm权限仍原Bridge。

## 已执行的独立证据

- 多模态source公开SDK→WS→默认Gateway/Loop→native HTTP parser→原`accepted_input`：1/1 exit0（chunk `d64622`）；focused strict TypeScript exit0（chunk `640c4d`）。artifact：`/private/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-remediation-media-2dMJIi/acceptance.json`。
- image/text确实进入模型HTTP body；PDF/audio是注册项目tool reference，不冒native PDF/audio推理。两轮共2个确定性模型请求，第二轮新accepted_input无旧image。无远程provider或媒体理解质量声明。installed consumer待最终新包复核。
- 公开预算README与实际caller-owned single-session hook不符，已交E原writer修正；不把该例计作tree/project budget。

## 首批continuation独立复核

`tests/adapters/a2a/C-remediation-continuation.spec.ts`：真实D policy→HTTP server→公开SDK→原Registry短writer/Transcript→默认Gateway/Loop。input、permission、auth × warm/cold共6/6 PASS、exit0（日志`/tmp/C-continuation-final.log`；chunk `1fbe0f`），strict0（`7ca044`）。每案首请求prepare/submit/model均0；cold案销毁完整server/root并新建同盘root，真实wait可查。并发同message仅原wait_consumed1、prepare1、submit1、model1、accepted_input1；同task/context不变，后续异message重放拒绝。scope/context错配、permission过期requestId、AUTH仅Bearer或错proof均原facts不变且零执行。proof不入原native历史。

真实失败历史：首6案0/6，prepare1/submit0，根因为C fixture的`/var`/`/private`项目注册和host env未一致；改C测试为canonical project注册、显式PILOT_HOME和interactive profile后复核通过。没有据此修改生产或seed事实。原失败日志`/tmp/C-continuation-run.log`及`/tmp/C-continuation-debug.log`保留。

反例同文件追加：expired、原consume保存前拒绝、原commit后ack丢失并重建HTTP owner、prepare失败unknown四案已分别PASS（`/tmp/C-continuation-negatives.log`的2–5案），均accepted_input0/model0，ack丢失后原consume1但不再次grant。deny首轮测试误期待相同拒绝消息重投throw，A实际合法返回原REJECTED且零执行；改为断言幂等原终态，单案复核结果待收。此处controlled failure不冒生产自然故障或断电。

## P0-31与SOP逐项边界

| 原条款 | C实际动作/证据 | 结论与限制 |
| --- | --- | --- |
| P0-31多模态；P0-19媒体到模型请求 | 本表新SDK multimodal实际HTTP body和原accepted_input；最终安装SDK1/1 exit0 `7cb3c8` | inline image/text及PDF/audio引用已验；不是PDF/audio native推理或真实媒体质量 |
| P0-31外部示例；SOP§14/16.3 | 新`C-remediation-public-examples.spec.ts`复制现有脚本至已安装consumer，只读公共exports；basic/streaming/resume-fork/structured-output实际exit0 | 原4例已执行。structured-output结果可为JSON string，按真实输出再parse；fork明确保留plugin/files/world unavailable，不能冒完整fork状态恢复 |
| SOP§14 last-turn replacement示例 | 包外依次发现turnId选择、原raw/logical比较、原settlement retention问题，沿E/A原writer修复；最终脚本1/1 exit0 `4568c6` | 原失败日志保留，最终工件见后节；最终新包另收 |
| SOP§14 task-budget示例 | 实读调用方单session、PostModelInvocation后计费；E修README与finally close，原包外正常exit0 | 不是project/tree ceiling；F1仍暂缓；最终新包另收 |
| SOP§14 MCP/plugin/terminal/browser例 | permission真实read、MCP两handler、plugin真实skill body、terminal stdin链均包外exit0；browser过期事件名由E修复 | 详见后节实际修复/工件；browser UI及terminal全部form/confirm/select未由C实测，不以源码存在记PASS |
| SOP§15/16.4–9；P0-31发布 | 原stage5包保留为中间证据；remediation最终consumer/source及E构建/重pack对应记录mismatches=[]，C实际公共ESM/子进程入口通过 | 实现/安装验收与发布验收分列；无prerelease/stable发布/回滚演练，本轮不发布 |
| P0-31浏览器/StaffDeck/SOP/新旧版本；SOP§17/18 | 浏览器/StaffDeck归D/E及原writer；C只交上述精确子项与证据 | 不代全局验收；Windows/旧sidecar及未公开能力不扩大 |
| C coverage160自然故障频率/断电/所有后端 | 已向D交原stats15项迁移/append/锁/受控IO回归、raw sink39项与native usage五send冷query路径 | 无本轮生产自然故障样本、断电/fsync/任意backend证据；原native JSONL受控验证不可升级为全称 |

协调新增②已执行run input→terminal_drained与③completed followup合同由A/B/E继续实现；首批not_started测试保留，不据此关闭这两项。C待真实入口落盘后仅补受影响独立反例。

### 新增②与③标准门实际收取

冻结A2A1.0 commit `173695755607e884aa9acf8ce4feed90e32727a1`：§3.1.1/3.1.2 Errors明确terminal Tasks不能accept further messages（`/tmp/C-F4-a2a-spec.md:177/202`）；§3.3.3只允许non-terminal追加；§3.4允许same context新Tasks继承及referenceTaskIds。C已直接向协调/A/B/E交接，E撤回same completed task重开入口。原E自家“completed→next_input成功”测试不能用于标准PASS。

C新独立同文件`C executing input...` **1/1 PASS exit0**（`b2a872`；`/tmp/C-executing-standard.log`）：真实request_user_input producer→原pending wait；人为gate原release提交前，followup拒绝、原facts不变、model1；放行后原cancel/helper EOF/close与native turn_result/agent_loop_operation_terminal→terminal_drained；完整server/root销毁重建后同task继续一次model2；completed同id新message拒且旧task事实不变；不带taskId、same contextId+referenceTaskIds的新SendMessage创建不同task并完成model3。artifact：`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-executing-input-96LdfO/acceptance.json`。不冒跨OS进程、旧工具Promise恢复或跨Task native历史复制。

首批deny单案最终 **1/1 exit0**（`f7f0f8`；`/tmp/C-continuation-deny.log`），五反例均已闭环；后加例子/②前scoped strict0（`99934e`）。最终受影响strict待本轮收取。

公开A2A新例子`a2a-continuation.mjs`发现close/dispose不符已交E修；修后复制原脚本到已安装consumer，从`@pilotdeck/sdk/a2a`公共subpath启动真实子进程，input/permission/auth三分支均exit0、各model1（专项1/1，chunk `328836`；`/tmp/C-a2a-public-example.log`）。artifact：`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-a2a-example-SaiMm0/examples.json`。SDK使用stage5已安装旧alpha包，host是remediation当前源码；不是最终新包签收。

公开例子额外真实发现并交原writer：browser `assistant`改为`assistant.message`；task-budget缺run.close造成输出后10秒不退出，E加finally后真实包外exit0；permission实际read_file及MCP-tool实际handler回传均两次model、exit0。MCP-resource虽status configured却原request无任何mcp工具，真实断言未通过，交E沿setServers/runs.start装配追查。replacement依次保留误选entryId、raw格式字段比较、原settlement retention三层失败；A修原parser后第三门`replace_settlement_lost`仍待修，C不放宽原门或伪造成功。

### 示例后续实际修复与复验

- replacement：E原plan保留被替换轮原model_invocation_settled，A原raw/logical比较修复与settlement retention门继续有效；C原包外脚本 **1/1 exit0**（`4568c6`；`/tmp/C-public-replacement-pass.log`；artifact `.../C-public-examples-Ed86GT/examples.json`，前缀均`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/`）。原三层失败均保留。
- abort：原脚本真实模型开始后SIGINT→AbortController→原Gateway取消，结果aborted且正常exit0（`fa8514`；`/tmp/C-public-abort.log`；artifact同前缀`C-public-examples-LWwYdw/examples.json`）。
- terminal-dialog：原request_user_input→实际stdout prompt→child stdin回答→原model2看到回答；原例输出completed后不退出，E加finally close后 **1/1 exit0**（`8047c5`；`/tmp/C-public-terminal-fixed.log`；artifact同前缀`C-public-examples-jSnkO5/examples.json`）。本例仅input交互，不冒全部form/confirm/select或browser UI。
- plugin：首轮C误用未namespaced名称，改为prompt实际`C-example-plugin:demo`后仍not found；system prompt有该session skill，原工具available列表却缺它。定位原ProjectSessionRuntimeBundle仅externalSkillPort/显式skills数组时重绑read_skill，plugins-only仍全局旧闭包，已交E原装配writer。严格断言原tool_result含真实body；不能把child exit0但result_unknown算通过。原失败`/tmp/C-public-plugin-fixed.log`及artifact同前缀`C-public-examples-BqzHDp/examples.json`。
- MCP-resource：已定位原例`tool(...,{key:"string"},...)`不是原MCP要求的object JSON schema，原asMcpInputSchema在tools/list抛，日志`mcp.client.listTools.failed`；已交E修为完整schema并配置实际permission处理，不扩SDK接受非法schema。原成功MCP-tool不受影响。
- 标准终态门后deny exact message重投改为网络拒绝，原facts helper幂等不能代网络terminal可重开。受影响deny单案 **1/1 exit0**（`349079`；`/tmp/C-deny-standard.log`），scoped strict **exit0**（`1d7623`）。

### 插件、MCP与执行中权限最终源码复核

- MCP-resource原例完整object schema及精确`mcp__tickets__lookup_ticket`授权修后，原包外脚本 **1/1 exit0**（`ebec99`；`/tmp/C-public-mcp-fixed.log`）；真实handler返回`Ticket PDX-123`进入model2，正常completed。artifact：`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-public-examples-vYXby9/examples.json`。
- plugin由B原`ProjectSessionRuntimeBundle`整文件writer最小修复：未disabled且session plugins非空时沿同一`contributions.skills` generation重绑原read_skill。C原脚本、namespaced名称和真实body断言不降，包外专项 **1/1 exit0**（`e4fd33`；`/tmp/C-public-plugin-pass.log`）；model2实际含`C_PLUGIN_ACTUAL_CONTENT`且正常完成退出。artifact：`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-public-examples-BrIz1Q/examples.json`。本节仍是旧安装SDK+当前源码host，非最终新包。
- D原`tests/adapters/a2a/D-remediation-wait-resources.spec.ts`新增cold executed permission完整HTTP链 **1/1 exit0**（D `023d87`，`/tmp/pilotdeck-D-remediation-cold-permission.log`），D报告focused strict0。C实际只读原测试和`/tmp/pilotdeck-D-remediation-native/D-cold-tool-permission.json`（复读`7efd0b`）：真实write_file→executing_permission/terminal_drained，旧deny+aborted；完整root重建旧permissionDecide delivered:false，新显式text仅启动新轮，新requestId仍需fresh M15，fresh allow后success。model3/prepare2/write1/consume1，creates4=disposals4且lease0，原run前缀保留。属于D原执行证据+C只读复核，不伪称C独立重跑。
- C独立同一续接文件追加真实executing_permission **1/1 exit0**（`9815d2`；`/tmp/C-executing-permission.log`）：gate原release提交，pending时followup拒、原facts不变/model1/write0；放行terminal_drained后完整server/root重建，旧permissionDecide delivered:false；原wait仅消费1，新轮model2/write0；终态拒重开，新同context/ref task完成model3。artifact：`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-executing-permission-OFSTLp/acceptance.json`。D已覆盖fresh M15实际效果，C不重复其green。
- 为最终安装包复验，C的executing input/permission测试均可经`C_REMEDIATION_SDK_ROOT`解析公开安装exports。三份C测试focused strict **exit0**（`248cb2`；`/tmp/C-remediation-final-strict.log`）。最终包由E原owner刷新隔离构建，C等冻结通知，不修改共享dist或安装。
- D已只读反签C pending-release日志（D `977c6e`），其资源focused strict最终`49a56a` exit0。C四文件scope diff-check **exit0**（`2ae274`）。

### 最终安装SDK复验

E冻结`/tmp/pilotdeck-remediation-E-yfX8pO/consumer`，同根source，`evidence/package-final.log` exit0及`source-package-correspondence.json`为mismatches=[]；C实际复读`c15ba4`/`9ab84a`。安装SDK经外部`.mjs`正常ESM公共import解析，host仍为当前source默认Gateway；E另负责完整安装CLI跨OS进程测试。

首轮真实失败保留：C原`createRequire.resolve`不兼容最终SDK只有import条件的exports，media与host continuation在解析阶段失败、未执行请求；公开`.mjs`可正常导入。C改外部consumer `.mjs` re-export公共`@pilotdeck/sdk`，不读私有dist路径；失败后遗留两测试进程由C精确PID终止，旧日志`/tmp/C-final-installed-media.log`和`/tmp/C-final-installed-a2a.log`保留。该A2A首轮中的公开子进程三kind实际已通过，artifact `.../C-a2a-example-z5dpr5/examples.json`。

修后安装SDK多模态 **1/1 exit0**（`7cb3c8`，`/tmp/C-final-installed-media-fixed.log`），artifact `/private/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-remediation-media-5GACmU/acceptance.json`；原image/text真实HTTP body、PDF/audio引用、两次原accepted_input边界保持。

安装SDK三kind×warm/cold六案+executing input/permission两案 **8/8 exit0**（`582c46`，`/tmp/C-final-installed-a2a-fixed.log`）。公开A2A脚本三kind见首轮已过专项；不重复green。C三文件修改后focused strict **exit0**（`0d9eee`，`/tmp/C-remediation-final-strict2.log`），scope whitespace0（`f1d445`）。

公开12例分段收取：首轮basic-run/streaming/resume-fork/structured-output/last-turn-replacement均正常完成exit0，artifact `.../C-public-examples-FhlN8i/examples.json`。task-budget最终真实hook按示例明确策略因unknown invocation cost fail-closed；C改为精确断言`agent_unsupported_feature`+`Invocation cost is unknown.`+failed及仅model1/正常exit0，不把任意failed记PASS，不冒已知价格扣费验收。第二段budget与permission已按强断言通过；mcp-tool原例无canUseTool，真实tool_result为permission_required而非handler body，强断言失败；日志`/tmp/C-final-installed-examples-remaining.log`、artifact `.../C-public-examples-8aU6aY/examples.json`保留。已交E原示例writer修精确单工具授权，不放宽原权限默认。

最终分段结果：12个Node公开例均已按各自预期验收；其中11例为成功/取消等相应结果，task-budget为精确unknown-cost fail-closed，全部子进程exit0。不把三段TAP总和伪称单次12/12测试。

- 前5例：`/tmp/C-final-installed-examples.log`先执行通过，后停在旧budget断言；逐例exit/stdout及强断言保存在`.../C-public-examples-FhlN8i/examples.json`。
- budget+permission：`/tmp/C-final-installed-examples-remaining.log`先通过，后停在未修mcp-tool；逐例及模型工件`.../C-public-examples-8aU6aY/examples.json`。预算只验unknown-cost停止策略，不验已知价格限额。
- mcp-resource/abort/plugins/terminal-dialog：专项 **1/1 exit0**（`075cd8`；`/tmp/C-final-installed-examples-tail.log`），4脚本各exit0，真实MCP Ticket正文、SIGINT取消、skill正文和stdin回答均强断言通过。artifact `.../C-public-examples-pHxC3C/examples.json`。
- mcp-tool：E原脚本增加精确`mcp__example-tools__lookup_status`授权与finally await close后，最终专项 **1/1 exit0**（`d6aa9a`；`/tmp/C-final-installed-mcp-tool.log`），handler实际`status:PDX-123`进入model2。artifact `.../C-public-examples-YEdD28/examples.json`。
- E最后仅文档/示例重pack完成，C实际复读`evidence/package-repack.log`（`9cacf2`）及其mismatches=[]；consumer路径不变，生产dist冻结。C未重跑未受影响green。

本节所有`.../C-*`工件前缀均为`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/`。最终scoped strict0 `0d9eee`、四文件diff-check0 `aa8531`；无仍运行的C命令会话。

## C最终交付边界

C已完成冻结标准1.0终态门/独立AUTH proof合同、真实host及executing input/permission producer原facts一次消费/释放反例、原writer实际修复复验，以及最终安装SDK多模态与公开示例证据。C生产改动为零，写集仅本表和三份独立测试；保留dirty/lock/shared输出，零live、无提交/推送/部署/发布、无重复心跳。

不代全局迁移PASS。source-host与安装SDK联合证据不冒完整安装host，full-root重建不冒跨OS进程；E负责实际安装CLI不同PID/browser/StaffDeck，D负责原权限与资源签收。PDF/audio native推理质量、所有terminal表单、Windows/旧sidecar版本、自然故障频率/断电/fsync/任意backend以及发布/回滚未由C验收。上述限制已逐条保留在P0-31/SOP表与本节，不以unsupported代替本轮已修的原入口。
