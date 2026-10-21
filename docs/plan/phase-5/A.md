# 阶段5 A组

职责：Factory/Transcript/ContextStore/恢复事实、实体身份与原commit、冷恢复与唯一状态owner。

状态：沿用已创建的无预算阶段5有界goal，本组复核/修复/验证与原owner交接完成，按下文限定范围收口。冻结提交结束并收到明确恢复通知，新基线为`cb71a0b68`；F2–F4已提交推送，原pnpm-lock dirty保留。V0最终包对应由E冻结，阶段5后续改动不自动提交推送。

## 精确写集

本组表`docs/plan/phase-5/A.md`；生产修复仅原owner文件`src/cli/ProjectSessionFactory.ts`、`src/session/events/A2AObservation.ts`、`src/session/storage/ProjectSessionStorage.ts`、`src/session/resume/resumeAgentSession.ts`、`src/session/transcript/TranscriptEntry.ts`、`src/session/index.ts`及确有反例的原A Context/Commit文件。先只读定向核查后按具体发现登记实际改动；不扩大无关重构。

定向测试原入口`tests/session/A-feature-load.spec.ts`、`tests/session/A-feature-a2a-server.spec.ts`；如需新增跨边反例使用`tests/session/A-phase5-contract.spec.ts`。不跨写E Registry/adapter/mapper、B运行、D权限/MCP或总表。

实际阶段5生产写集仅`src/session/events/A2AObservation.ts`：把两个纯request validator的runtime import从ClientAdapter切到原ContentMapper。E唯一移动原算法并保Client旧re-export；mapper对Client仅type-only依赖。该改动关闭Observation↔ClientAdapter运行依赖环，不改变公共签名或拒绝语义。用户明确要求保持文件范围；`RuntimeObservation.hasDeliveryConsumer()`由原owner交付，实查新基线已存在接口、B定向测试及runtime bundle caller，A不重复补实现。

## 复核顺序

1. 权威Runtime与entity合同、AGENTS及Google TS/Clean Code相关章节映射实际caller/owner/commit与恢复。
2. 原F2–F4事实/Factory新增状态容器及跨边：读取→原writer→receipt→projection→Gateway/SDK；缺失/未决/断连/释放失败定向核。
3. ContextStore/CommitReceipt沿原证据复用，核现dirty是否影响；只补真实缺口的最小反例与修复。已有green不重复全跑。
4. 记录原条款、实际符号、证据路径及未核范围；本组完成不代整体PASS。

先读主计划和README，登记精确写集、实际目标状态；逐项写原条款、实际符号/caller/owner、现有证据及有效性、发现/修复、最小验证与剩余。不以本组完成代整体通过。

## 原条款到实际实现

适用profile：native JSONL、Module Protocol v2、新operation-bound receipt；ACP当前连接重建；F4固定A2A 1.0 ProtoJSON。权威入口为[实体合同索引](../../architecture/module-entity-contract.zh.md)，不将其未来语义草案当已支持wire。下列“符合”仅覆盖所列子义；最终包与全阶段裁决沿E/协调。

| 包/原条款 | 实际入口、caller与唯一owner | 写入、查询及失败边界 | 证据、变更影响与结论 |
| --- | --- | --- | --- |
| V1/V2；F2、P0-03 A-RESTORE-002；Runtime §2/§3 | `ProjectRuntimeRegistry.loadAcpSession`→`validateAgentProjectSessionLoad`→`ProjectSessionFactory.createSession`→`resumeAgentSession(requireExisting)` | 第一次纯load校验history/domain/ledger/scope；Factory在真实writer restore后第二次相同校验。缺scope、坏/未来/混身份日志拒绝，未终态turn/queued_input/operation只读不可继续。第二检查在extendDependencies/session创建前，不恢复旧Promise、grants、MCP。 | 原`A-feature-load.spec.ts`及`A-feature-final-2.tap`存在，见证据节。五个未改A文件与独立旧快照逐文件cmp相同；本轮无该路径行为变化，复用，符合列明native准入。旧无scope明确不支持load，不补历史。当前权限/MCP重建由D/E证据签收。 |
| V1/V2；F4a/c；UNI-03/05/06、持久事件/迁移与重放 | E Server/Registry→A `admitServerTask`/`appendServerTaskEvent`→原`commitTranscript`/writer；`readA2AServerTask`→`readServerTask` | 原Transcript唯一保存`a2a_server_task_admitted/event`；scope锁project/session/task/context及初始binding。query确认原operation/receipt/entry/sequence/payload；同eventId只确认相同原保存。坏Part、冲突messageId、第二终态先拒绝，不由reader补写。 | 原server冷热/四Part/history/ack-loss/unknown四项本轮18项中重验。history省略全部、0省略、N尾N保序；status.message按messageId一次、artifact同id append/replace。符合原事实与投影子义，网络方法/鉴权/权限由C/D/E联合。 |
| V2；Runtime §3“保存和投影”、§5；P0-02 A-COMMIT-001/002 | A `commitTranscript`、`confirmTranscriptCommitEntries`；`JsonlTranscriptWriter.queryCommitEntries`；B `persistLoopMessage`/`commitContextCompaction`/`persistProjectedLoopMessage` | writer query await同writeTail再读原eventStore，diagnostic error不确认。完整有序descriptor与session/turn/op一致才entries；允许原owner补已确认prefix的suffix，不重做工具副作用；unknown不能由observation改成功。 | 原A commit/receipt/recorder20项及B Context12项按[阶段1A](../phase-1/A.md)P0-02、B:88复用，源无本轮diff。B保存后apply失败只`recoverCommittedProjection`应用原候选，无持久写能力；符合此跨边，未声称断电/fsync。 |
| V2/V3；Runtime §2/§3、UNI-01/03/04/07 | B `AgentLoop.createRunContext:470`创建每run唯一`ContextStore`；RunContext.state.messages getter只`context.messages()`；`bindLoopContext`关联原input | ContextStore独占revision、messageId/version与apply；先clone/validate/source/tool校验后同步发布state+mutation receipt。snapshot冻结，messages/receipts复制。请求/插件计算候选不另持可变Context。entry映射缺失标incomplete，新contextId不冒跨重启稳定身份。 | 实读ContextStore及loopContext全部、RunContext/createRunContext、原durable/host Context适配；本轮源无diff，B原`phase1-context-commits.spec.ts`12项及revision后续覆盖复用，未重跑。符合所列owner/保存投影顺序，B Loop/request全部责任不由A代签。 |
| V2/V3；F4有限消费、UNI-03/05/07；挂起恢复“仅原owner继续” | B `OneShotSubagentPort.consumeA2AObservation:98/100/121`→A `loadA2AObservationFacts`→`readA2ATaskContent`→`consumeA2ATerminal`；Factory SessionA2AHost.recover仅finite | exact source loader只原queryCommitEntries，cancel/followup补原targetSource；content纯view。消费重读known四终态，consumer+binding+task原operation提交一次；冲突/未确认返回unknown。prepareFresh仅本次fresh原保存成功后createLive，cold/ref/旧receipt均不mint。 | 原A terminal-consumption、B finite及content原证据复用；本轮只改validator来源，send/followup原14项验证cold不mint、冲突和ack loss。已直接向B有限复签，不重跑未影响green。continuation-reference原validation.json实存，真实Manager/Host/native child/stdio及父Inbox引用边界不变；不冒父消费ack。 |
| V3/V4；manifest provides/requires无环、UNI-01/03、AGENTS低耦合/去重 | 修前Observation runtime import Client validator，Client又runtime import Observation原facts。修后Observation/Client均用原Mapper两validator；Client旧export re-export | E移动原算法一次，保公共签名、四Part校验、1MiB/target/scope拒绝；Mapper仅type-only引用Client结构类型，运行无反向依赖。A仅改原Observation import。 | 本轮发现并修复。编译AST依赖图证实Mapper无runtime import、Observation不再Client，旧export与Mapper函数严格相等；18/18准入/server及最终scoped strict0，E Host接缝结果待并入。不是用旧green关闭该环。 |
| V4；实体合同类型权威、F4a；Runtime观测非权威 | 原`TranscriptEntry`判别联合→A facts validators/reader→E mapper/Client wire→B finite；query historyLength沿F4语义 | 持久draft版本1与A2A协议1.0分开。旧无value text/url事实仍读；新四Part、statusMessage/history保原来源。不能从原usage unavailable生成tokens/cost；不抓URI。RuntimeObservation能力接口不产生业务receipt。 | 原content7项与mapped4项工件实存，本轮server4项包括query原receipt/cold mapped四Part。B已复签`hasDeliveryConsumer()`原接口+child/remote+原测试不变；true仅sink有函数，deliver仍await且可失败，不证明持久化。符合该映射范围，包外types由E/C。 |

Server身份说明：`binding.runId`是原task admission的固定关联锚，原server事实descriptor以该锚保持一致，后续执行记录另存`fact.runId`；它不证明每条事实对应新的AgentTurn turnId。`view.execution.kind=known`只表示最后原事实可知，不代表当前存在live执行。

本轮跨边发现：E `sendMessage`原先在无active、known非终态时仍`prepare→append message→execute(followup=true)`，可凭cold状态创建新run。A原事实owner结论已直接交E及协调：SUBMITTED/WORKING无active不得mint执行资格；INPUT_REQUIRED当前唯一生产链是live permission_request，答复需原active.permission/Gateway pending，AUTH_REQUIRED仅识别枚举，未见原可恢复请求创建链。binding/status/fact.runId/receipt均无原pending恢复或释放证明，原native canContinue即使满足也不等于恢复permission请求。建议无active非终态普通followup准确拒绝，保留query；active合法permissionDecision继续原bridge。B原INPUT_REQUIRED受控新turn测试不冒实际cold权限恢复。E负责原Server fence及负例，A不跨写，正确拒绝不记为恢复成功。

协调已按A/D事实来源正式裁决该边界：无active的旧task非终态followup在prepare/append/execute前拒绝；query保持。冷未决任务续接属于明确支持缺口，不能把拒绝正确写成恢复成功。

## 状态容器与唯一实现

| 容器/真实写点 | 来源、scope、寿命与失效 | 归属判断 |
| --- | --- | --- |
| `ContextStore.state/appliedOperations/facts/reservation` | B每run创建，apply单一写入；facts为本Context mutation receipts，reservation跨原host save防revision越过，release finally/失败清理；随run释放 | 当前Context权威，非Transcript历史第二实现。snapshot只读/复制；observation仅副本。 |
| `loopContext`四WeakMap | contexts关联原input/store；pendingReceipt关联保存候选及reservation；failedProjection保原receipt/operation/revision；unconfirmed保原unknown。成功/恢复删除临时项，其余随input GC | 交接/失败栅栏，不能独立保存历史或重发副作用。recoverCommittedProjection无persistence能力。 |
| `CommitReceipt.ledgers` WeakMap及AsyncLocalStorage | 按原writer/session/turn/op登记同内容并发promise与失败状态；持久结论每次核原query。writer寿命结束可释放，cold以原runtimeCommit重建确认 | 原commit仲裁，不是观测成功账；没有第二writer或网络retry。 |
| `readServerTask`局部messages/artifacts/eventIds/history/events | 每次从原entries重建，messageId/eventId冲突拒绝，返回深隔离snapshot，调用结束即丢弃 | 纯投影及去重，不能修改原facts。load判定的operations/completedTurns等同属单次只读分类，不产生ledger终态。 |
| E `serverFactWriters` entry.storage/tail/active | Factory注册原active writer，Registry只把命令串入tail；disposeStart同步从Map删除、await已接纳tail后再释放资源。失败tail保持拒绝，不自动retry | 原writer访问与排空屏障，不存Task副本；cold分支只原persistence.load，finally dispose。已读两端接线。 |
| E `acpLoadRequirements`/serverPreparations | 当前一次prepare/load的临时准入配置，try/finally删除；scope来自trusted runtime/当前连接，不来自模型 | 非可恢复业务事实；第二次Factory校验实际持锁log，不能以Map替代durable身份。 |
| Factory `factsDrain/released/assembly` | 同配置调用内缓存同一unregister/drain promise，listener在finally移除；多个清理错误聚合，prepared资源只release一次 | 生命周期句柄/屏障，未复制task状态。assembly失败保原error并由原Handle清理，不能返回半ready端口。 |
| Factory `createSessionA2AHost.active/state/activation/draining/verified/logged` | 固定generation/selection，每session容量8；execute创建实际Client和controller，track在任何await前登记，settle释放Client及Set；stop先拒新操作并abort，drain同promise收齐错误；recover不创建Client | 连接/在途操作/诊断去重。binding不可改、generation lease原owner；没有原facts之外的task历史或第二终态提交。 |
| E Server active/subscribers/requests/releases/sessionClosures/blocks | 网络执行与订阅资源归E；Task原状态每次读A facts，blocks仅本次输出chunk关联；写后才publish | 已只读区分其作用，不能据这些Map存在判重复权威。权限followup事实/请求校验本轮由C/D/E修复并验，A不抢写或代签。 |

## AGENTS实际复核

已实读仓库`AGENTS.md`，按相关内容查[Google类型/非空断言](https://google.github.io/styleguide/tsguide.html#type-and-non-nullability-assertions)、[unknown](https://google.github.io/styleguide/tsguide.html#any-unknown)，以及Clean Code TS的[单一职责](https://github.com/labs42io/clean-code-typescript#functions-should-do-one-thing)、[去重](https://github.com/labs42io/clean-code-typescript#remove-duplicate-code)、[低耦合](https://github.com/labs42io/clean-code-typescript#high-cohesion-and-low-coupling)、[错误](https://github.com/labs42io/clean-code-typescript#dont-ignore-caught-errors)/rejected promises章节。临时阅读原件`/tmp/A-phase5-google-ts.html`、`/tmp/A-phase5-clean-code-ts.md`存在。

- 本轮A新增逻辑仅import调整，未引入any/断言/异步路径。F2/F4生产边界用unknown+shape/assert validators；server history/status的Record断言是在原isA2AMessage/isA2ATaskStatus及readServerTask构造后，实际查询不以TS断言代校验。
- `tests/session/A-feature-load.spec.ts:115`通过unknown读取私有composeDisposer是已有定向生命周期fixture例外，仅验证unregister/drain顺序，未升为生产接口；本轮未新增同类穿透。保留明确类型化公开load/server测试。
- 原Factory清理用finally注销、单promise排空、AggregateError聚合原失败；resume失败释放原storage/handle。server commit ack确认失败包装`CommitResultUnknownError`保cause；terminal消费明确unknown并记录，不静默成功。
- V3发现正是实际违反无环依赖/低耦合，修复复用唯一validator并保旧export。Client/Mapper的私有exact检查分别服务本模块response/content shape，不拥有第二request算法；不为消除几行纯shape函数引入新公共抽象。
- 按现有编译/格式配置，只做定向strict和diff-check；无工具链或全仓美化。判断基于实际符号/失败与清理路径，非仅tsc。

## 本轮证据及边界

执行快照`/tmp/pilotdeck-phase5-A-YTSzZ6`：`git archive cb71a0b68`原源+当前Observation/Client/Mapper三文件副本；复用`/tmp/pilotdeck-M1-a6f2fbcd8/source/node_modules`，Node22 PATH、`env -u NODE_OPTIONS`，不写原node_modules/shared dist。

1. `node --import tsx --test tests/session/A-phase4-a2a-first-send.spec.ts tests/session/A-phase4-a2a-followup-facts.spec.ts tests/session/A-feature-a2a-server.spec.ts`：`A-phase5-admission-current.tap` **18/18、exit0、0skip/cancel/todo**。仅受validator迁移影响的原准入/冷事实/server；非全suite。
2. `node node_modules/typescript/bin/tsc -p tsconfig.A-phase5.json --noEmit`：最终`A-phase5-strict-final.log` **exit0**，scoped入口为三生产和上述三测试。初次`A-phase5-strict-current.log` exit2发现Client response仍调用exact，E恢复原私有helper后复验；没有用动态green掩盖类型失败。
3. `node --import tsx verify-import-graph.mjs`：`A-phase5-import-graph-final.json` **exit0**。用TypeScript emit后AST读取runtime imports/reexports，断言Observation无Client、Mapper无Client/Observation，并实际导入断言两旧export与mapper函数`===`；mapper运行imports为空。脚本/配置只在独立快照，不进生产。
4. 初次rsync overlay受本机`setpgid: Operation not permitted`失败，初始`A-phase5-admission.tap`/strict只覆盖archive基线，不计当前修复证据；改用cp三文件后运行上述current/final。最后Client变化仅恢复exact helper，未改18项所走A准入算法；response行为门由E运行。
5. 复用原`/tmp/pilotdeck-feature-A-UNBXnC/{A-feature-final-2.tap,A-feature-content-final.tap,A-feature-strict-final.log}`，已实读17/17、4/4；五个未改A生产文件逐文件cmp相同。旧快照Observation仅本轮import变化，受影响准入已另验。F2真实子进程cold/缺错scope/未决、Factory原10测试证据详[feature A](../feature-completion/A.md)，不把旧总体结果算本轮新跑。
6. M1 process-evidence原件实存：`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/A-M1-lantay-persistence-rHlP9l/process-evidence.json`、`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/A/A-M1-format-CGRVGp/process-evidence.json`。原限定旧host事件保存/独立进程冷读与真实旧reader/writer格式范围按[M1 A](../m1-completion/A.md)复用，不扩为旧peer新receipt/双向全功能。
7. B原owner复签hasDeliveryConsumer：基线接口/测试无后续diff；原phase-1/B:380–382 1/1与strict0可复用，child/remote同sink。A未写该文件；没有发送模型、live provider、提交、推送或部署。
8. E双端`/tmp/E-phase5-permission-host-final.log`已实读 **4/4、exit0**，包含原Host四Part及权限拒绝/已交付但原commit失败的unknown处理；其原owner运行记录与A18项分别计，不相加为全链覆盖。恢复Client exact后真实Host响应路径已通过，关闭validator迁移遗漏；cold非终态新反例仍待E。
9. E随后回交cold fence：A已实读原Server decision分支后拒绝，无普通followup prepare/append/execute死路径；live permission决定仍先原bridge。`/tmp/E-phase5-permission-cold-final.log` **7/7、exit0**，四cold状态均拒且零prepare/submit、原native entries相同、GetTask仍回原status；另含原权限非法/过期及已交付后message/status保存失败unknown。`/tmp/E-phase5-permission-strict.log`原owner报告递归strict **exit0**且日志空，A未冒重跑；README准确列不支持cold/普通text/auth续接。此反例闭环为正确拒绝，不是恢复执行已实现。
10. E最终V0/V6包只读复签：`/tmp/pilotdeck-phase5-E-raCurj/snapshot.json`为`cb71a0b68` archive加所列9文件当前源；A六文件（Observation、Factory、Storage、resume、TranscriptEntry、session/index）逐文件cmp与该source相同。`evidence/source-package-correspondence.json`实读`mismatched=[]/packageMismatched=[]`；最终protocols/SDK离线安装结果由E原owner负责，A未重复构建安装。`evidence/installed-complete.log` **1/1、exit0**；结构化读取原`E-F234-installed.json`确认consumer根`/private/tmp/E-F234-installed-duh5U7`、四CLI进程exit0、localhost模型请求21次，ACP coldLoad/continued/denied/cancelled/EOF及A2A coldQuery/官方五方法/permissionFollowup/scopeRejection为true。原missing-sidecar失败独存，不将早期包工件当最终通过。包内README已将末句同步限于live原permissionDecision，明确旧无scope不能load、cold task不能恢复执行/等待。A有限签收恢复事实与原查询/拒绝边进入该冻结包；不代签真实远端provider、冷续接支持或发布部署。自身goal保持complete，无重跑green。

当前：A有界条款映射、状态容器/AGENTS复核、循环依赖两端修复/最小验证及cold fence原事实交接均完成，本组goal收口；整体V0/V6/V7仍E/协调负责，不以A完成代全阶段PASS。最终三文件逐文件cmp与A执行快照相同、定向diff-check0。未重开已验green；F1不纳入，Windows/旧sidecar暂缓，UI/模型remote Provider不纳入。实体追踪仍按原owner/capability与查询完整性声明，不将server facts/commit receipt存在外推为全部通用实体历史tracking完整。冷未决续接明确不支持，零外部模型请求，无新增提交推送部署，无未收取测试/strict进程。
