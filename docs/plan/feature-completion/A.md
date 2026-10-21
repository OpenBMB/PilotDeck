# A组 F2–F4任务

负责F2原session/load可恢复事实和冷启动，F4历史/内容/流事件所需原native持久与查询、server task/context身份映射。沿原Factory/Transcript/Observation/ContextStore，区分历史读取与新执行资格，权限/MCP由原owner重建，不重放副作用。与E直接锁load/history/server接缝，与B锁等待和终态。测试真实新旧进程load继续、损坏/跨project拒绝、历史顺序/冷热一致/重复终态。不得以旧Promise不可恢复取消F2交付。

## Writer 与接口

- A独写：`src/cli/ProjectSessionFactory.ts`、`src/session/storage/ProjectSessionStorage.ts`、`src/session/resume/resumeAgentSession.ts`、`src/session/transcript/TranscriptEntry.ts`、`src/session/events/A2AObservation.ts`、`src/session/index.ts`。
- A新增专项：`tests/session/A-feature-load.spec.ts`、`tests/session/fixtures/A-feature-load-worker.ts`、`tests/session/A-feature-a2a-server.spec.ts`。不写Registry/Bundle/mapper/RuntimeObservation。
- F2：原metadata新增`sessionScope:{version:1,projectRoot,workspaceCwd}`，只在新空log写；不补写旧历史。`validateAgentProjectSessionLoad(storage,expected)`纯读原backend，返回`messages/canContinue/unresolved`；损坏/未来版本/缺scope/错scope拒绝。原未终态turn/operation/排队输入只读，不恢复旧Promise、许可或MCP。Factory可选`requireExisting`在原restore后再次校验。
- E负责Registry/root/ACP load调用与当前MCP/权限重建；B沿原Handle验证恢复后prompt/cancel/等待/单终态；D验证当前权限与资源失败清理。
- F4按C/E冻结A2A 1.0 ProtoJSON；原Transcript追加`a2a_server_task_admitted/a2a_server_task_event`，`admitServerTask/appendServerTaskEvent/readServerTask`使用原persistence/transcript和operation-bound commit。恒定binding含初始runId，后续fact可记新runId；message/status/artifact及内部result_unknown分别保留。status无final，未知不伪造Task终态；history absent全部/0不含/N尾N保序，status.message按messageId一次，artifact按id追加或替换parts。
- Factory `registerServerTaskFacts(sessionKey,storage,handle):()=>void|Promise<void>`只注册原active writer；disposeStart同步注销并await已接纳tail后才释放原资源。E Registry仅受限lookup与串行调用，冷读只load，不新writer。A新事实函数需调用方沿原session写序列化，不接受并发第二writer。

## 分步验证与状态

1. 先实现F2只读恢复判定与Factory首次scope写入；专项覆盖跨进程冷读、继续资格、缺失/损坏/未来/错scope和未决事实。零live。
2. F4原事实/reader接E server与mapper，验证冷热一致、顺序、重复终态与commit失败。
3. 在独立冻结依赖环境只跑新增及受影响检查，记录命令、退出和工件；不修改原dirty锁文件/安装/shared dist。

## 已运行证据

- 独立快照`/tmp/pilotdeck-feature-A-UNBXnC`，Node22.23.3，复用M1冻结node_modules，不改原安装/shared dist。
- `node --import tsx --test tests/session/A-feature-load.spec.ts tests/session/A-feature-a2a-server.spec.ts tests/cli/project-session-factory.spec.ts`：本轮19/19，exit0。包含新进程冷读、不写历史、缺/错scope、损坏/未来、未决operation、原commit确认/ack loss、四Part、历史/终态/unknown、Factory unregister+drain。随后增加legacy accepted无terminal与messageId冲突断言待最后定向跑。
- 原`A-phase4-a2a-task-content.spec.ts`受影响回归7/7，exit0。旧无value的text/url事实仍可读；新value四Part及statusMessage/history沿原mapper校验。
- 最后追加断言复验：`A-feature-final-2.tap`记录A新增10+原content7共17/17、exit0，包含legacy accepted无terminal与同messageId冲突不写；随后新client mapped observation专项`A-feature-content-final.tap`4/4、exit0，覆盖history3 query admission→原receipt→cold事实reader，四Part含null/URLsafe unpadded raw、statusMessage/history完整保留。
- `A-feature-strict-final.log`为最终A写集strict noEmit，exit0；`git diff --check`本组文件exit0。send/followup admission直接引用E原request validator，query historyLength改省略/非负整数，已交E接完整Host测试。
- 独立`tsconfig.A-feature.json`仅A生产和新增测试入口，strict noEmit exit0；没有宣称全repo strict通过。
- 首轮A新增5测试3pass/2fail为fixture after先删目录后storage.dispose；已按正确dispose→rm修复，复验5/5。原Factory10测试首轮8/10因旧mock缺projectRoot/transcript，E原owner补真实shape后10/10。首轮全tsconfig因快照未带packages与他组/历史测试诊断失败，已保留事实，缩到A实际写集。
- C独立durable与真实HTTP/reference client cold query已报exit0；B原Handle恢复新input/取消/未决与单终态已报定向通过。真实安装CLI/SDK最终门仍E负责，A不代称全F2–F4交付。

当前：A原load与server事实、内容/history admission、Factory writer生命周期接缝已完成并定向通过。旧缺scope明确拒load；未决历史可纯读但不可新执行。公开安装CLI/SDK、真实server全方法联合门仍沿E/C/B/D证据归并，不能将本组通过扩大为全F2–F4通过。`RuntimeObservation.hasDeliveryConsumer()`经实查e109已存在，A保持文件范围，judge caller由原owner接入。零live，无commit/push/deploy。
