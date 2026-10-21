# M1 A组恢复、收据与格式交付

2026-10-21，按[本轮范围](README.md)执行。当前提交`a6f2fbcd8`；原dirty `pnpm-lock.yaml`保留，其他组新增driver不归A。实际get_goal返回null后创建无预算有界目标，createdAt1792564121。本轮不重开已complete的S2/title目标，不复跑既有四/七恢复或格式六项全集。

## 1. 原门禁与准确关闭范围

M1以[原P0-29](../phase-0-work-items.md#p0-29)及[原60来源](../phase-2/P0-29-evidence.md)判断；以下编号仅引用[E原60表](../gap-acceptance/R0-E.md#4-p0-29-六十原来源的最终映射)，不新增来源。P0-22/23本身是阶段3，既有后续能力可作相关前置证据，不把其全部目标强加M1。S2结果按[S-A第2节](../gap-acceptance/S-A.md)与本轮实读保留工件采用，不当本轮新测试。

| 原来源身份 | 可以关闭的准确子义 | 仍缺的唯一相关输入/责任 |
| --- | --- | --- |
| #03 A coverage L119 | 原Gateway→HostTurnUnitRuntime→native commit同store、sink故障隔离/不重emit/释放已闭；不重造双source任务 | provider/平台仅回具体C/D条款，不阻断该本地子义 |
| #04 A coverage L121 | TCP unknown/只读核对原operation及S2完整业务commit后确认丢失已闭；真实两个业务进程、同receipt/effect一次 | 自然远端provider停止/最终结算仍C；本地ack-loss不替代远端停止 |
| #05 A conformance L33 | 原generation/cursor/rollback及title真实cleanup排空已交，S2残锁拒绝保留原件 | 适用provider实际停止/OS隔离归C/D，不重复本地replacement |
| #06 A conformance L39 | 当前operation/recordKind/unknown、方法目录与类型本地证据采用；本轮补真实旧tag Transcript有限方向 | 旧tag缺Module peer/SDK，不能替代同协议旧peer的新旧类型/枚举/能力验证，E/协调 |
| #07 A conformance L45 | 原本地memory关闭与排空已闭，不以capture重建Transcript | 官方远端capture/close链归B/C |
| #08 A conformance L48、#09 L60 | 原S0/R1/R2/O1/K1/K2/P1/P2及typed effect/receipt既有出口复用；无新增本地全集 | 仅汇总适用C/D/E外部子义，不为汇总行另造Port×四场景全集 |
| #10 A conformance L65；#48 E coverage L102；#56 E L204 | 当前新收据/legacy模拟两模式原P0-01/02证据复用；S2完整receipt实际冷核对已闭 | **真实旧Module peer具备/缺runtimeCommitReceipts两协商模式及同entry/receipt实际同写**仍需E冻结可执行对象。Transcript writer并非该peer，不能替代 |
| #02 A coverage L96、#11 A conformance L190 | A/C原单attempt及known/fallback/unknown、冷账限定对账已交 | 官方provider usage/多attempt实账/精确费用归C，估算与账单不混同 |
| #58 E coverage L242 | S2真正双进程等待退出→durable-context恢复、原wait/request/scope/generation与答复receipt验证已闭；不再标driver待准备 | 原Promise/业务consumed恢复明确unavailable，不能声称已恢复活跃Loop；该能力不支持不是一次未执行测试 |
| #60 E coverage L259 | S2 Factory A2A双task第二进程准确冷refs/单消费已闭，仅后续阶段补充证据 | 不替代真实跨host接管/冻结旧peer，不向M1额外增加A2A server功能 |

## 2. S2保留工件本轮实核

共同根`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/A/`；本轮实读以下process-evidence和原TAP，没有重跑。

| 子义与工件目录 | 实际进程与确定结果 | 边界 |
| --- | --- | --- |
| 完整commit/ack丢失，`A-recovery-TcRQM1/` | pid74783→74785，均code0；同receipt9d8dedd6-48d1-4910-bc35-362a13d6c745、2entries、replayedEffects0 | effect为受控本地文件，不证明远端effect exactly-once |
| 活跃半行append，`A-recovery-b4kxlN/` | pid74786于partial-append-durable屏障后SIGKILL；74799 code0，entry1/line_invalid、lockRetained true，原bytes保持 | 明确拒绝残锁准入，无自动接管/删锁；不是断电/fsync保证 |
| 等待退出，`A-recovery-CYAkFD/` | 74800 waiting/resumed0后SIGKILL；74805 code0，原generation/request/scope、durable-context accepted true、entries2/model0 | handoff/consumption unavailable；旧Promise不会复活；原GatewayUserDialogBus/journal受控等待，不冒自然模型工具等待 |
| 双task冷读，`A-recovery-tnGxBh/` | 75980→76015均code0，2terminal，各原refs/read，第二进程业务HTTP0、仅card GET1 | 可选历史binding只同project/session，live仍current generation；阶段4限定补充 |

原`process-first.log`3pass/1fail（A2A invalid_source），修后`process-a2a-second.log`1/1均保留。不是一次四项最终联合全绿；原Factory具体窄修已提交a6f2fbcd8，不能把历史失败登记为当前缺陷。

## 3. 本轮新格式证据

E冻结真实GitHub release候选v2026.10.20：tag commit`96226d85f8a21e9095427085e431488f3cdaed39`，发布元数据2026-10-20T03:25:16Z、非draft/prerelease（E原owner交付，A未再请求服务）。旧bare根`/tmp/pilotdeck-M1-v2026.10.20.git`，定向archive根`/tmp/pilotdeck-M1-v2026.10.20-source`。第一次全archive被LFS图片下载阻塞后E已中止回收；A初读不完整目录失败，随后E明确稳定完成，A直接读git对象及最终src确认真实入口，未将早期目录存在当就绪。

旧生产入口为`src/session/transcript/JsonlTranscriptWriter.ts`，运行时仅依赖Node builtins及同tag TranscriptEntry helpers；业务入口ProjectSessionStorage直接构造它。旧reader为同目录TranscriptReader.ts，只校验type/session/turn/sequence/createdAt，不检查格式版本。旧tag没有当前JsonlSessionPersistence/TranscriptFormat或Module peer/SDK；这不是安装故障，也不能通过改当前版本号制造旧实现。

A新增且唯一写集：

- `tests/gap-acceptance/A-M1-format.spec.ts`：五独立业务进程driver；spawn立即注册exit/error，逐进程退出/IPC身份检查，保留工件，超时只kill自有child。
- `tests/gap-acceptance/A-M1-format-worker.ts`：动态加载上述实际旧源码writer/reader；当前路径用原JsonlSessionPersistence/TranscriptReader，不复制算法或新建迁移器。
- 本文。无生产改动、依赖安装、原lock/shared dist改动、live请求、提交推送部署。

实际运行仍在S1 Node22.23.3/pnpm10.32.1冻结source，新增两个A测试按原相对路径overlay；当前格式执行闭包5文件（Persistence/Reader/Format/EventLogValidation/DomainValidation）已逐文件与`git show a6f2fbcd8:<path>`比较相同，exit0工具chunk386007。旧实现直接来自E冻结tag source，未安装旧production依赖；这是源码真实reader/writer格式检查，非桌面包安装认证。

最终保留目录`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/A/A-M1-format-CGRVGp/`：`original.jsonl`1253bytes、`old-reader.json`、升级后history、两份原bytes备份、各进程stdout/stderr及process-evidence.json。

| 顺序/真实PID | 确定断言 | 结果 |
| --- | --- | --- |
| old-write /794 | 真旧writer原API依次保存metadata/accepted_input/assistant_message/turn_result共4条；旧reader无diagnostics，无格式marker | code0 |
| new-read /797 | 新reader与旧reader完整逻辑输出相同；原bytes和读前后目录不改，不建writer锁 | code0 |
| new-fail /798 | 原upgrade rename受控抛同一Error；不发布新文件，原bytes与backup完全相同，无tmp/残锁 | code0 |
| new-upgrade /799 | 前进程结束后独立新owner打开原件，先确认逻辑/bytes；显式升级0→1、backup原bytes；重复升级unchanged；追加新metadata，原4条逻辑/身份不变、总5条marker1 | code0 |
| old-read /800 | 真旧reader读取升级+追加后的5条已知事件，去格式marker后与新逻辑相同，原bytes不改 | code0 |

最后一行只证明旧reader接受本次已知事件和附加marker，**不保证未来版本拒绝或新增domain事件语义**。旧reader根本无版本门禁，不能把其宽松shape解析叫全格式安全兼容。当前reader未来格式整份拒绝已有原6项证据，此次无变化不重跑。

首`M1-format-first.log`0/1 exit1是fixture把driver已保存的old-write日志误认为reader新文件；改为实际读前后目录比较。首strict exit2因child类型推断循环导致implicit-any，显式ChildProcess类型修复。失败目录`A-M1-format-DOlbRU/`及日志保留，没有修改生产迁就fixture。

最终`M1-format-second.log` **1/1 exit0**（chunk0fd993），strict `M1-format-second-strict.log` **exit0**（chunke60012）。命令均cwd S1 source：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH A_M1_OLD_SOURCE=/tmp/pilotdeck-M1-v2026.10.20-source A_M1_ARTIFACT_ROOT=/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/A node --import tsx --test --test-timeout=60000 tests/gap-acceptance/A-M1-format.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/gap-acceptance/A-M1-format.spec.ts tests/gap-acceptance/A-M1-format-worker.ts
```

stdout/stderr重定向至上述evidence/A日志；空strict日志以工具实际exit0为据。尝试对S1 archive执行git diff返回129（非git checkout），随后用原worktree `git show`对所需执行源比较完成，不伪称S1有git HEAD。

## 4. 门禁裁决及真正剩余输入

**已关闭：** A本地恢复/receipt核对及显式不支持义；真实候选旧writer→新reader只读/显式备份升级/失败后新进程重开；新marker加已知事件→该旧reader的有限读取方向。候选格式缺证已由可重现运行补齐，不再笼统要求“旧writer原件未取得”。

**仍待权威确认：** v2026.10.20是否正式支持及方向/窗口；本轮可以给该候选的已测结论，不能代用户作发布承诺。即使选择它，本次也只认证已知Transcript事件方向，不含旧版恢复当前新增domain语义。

**仍需E冻结可执行对象：** 原#06/#10/#48/#56等旧Module peer/SDK的实际发行版本和启动入口、runtimeCommitReceipts能力有/无两模式；该桌面tag确实没有这些模块，格式通过不能关闭此wire/receipt门。若不存在历史发行，应由协调明确未来支持基线/原M1适用性，而不是A自行豁免或伪造旧包。

provider的额度/原wire及自然停止归C，平台/cgroup/Windows/规范归D，不重复列成本组等待理由。A已将新证据与这两项准确外部输入直接交E/协调；仅外部条件不空等，不宣称整体M1通过。

## 5. 本轮目标状态

新增两测试的手工空白/冲突检查及本文本地链接存在检查exit0（chunkf20d6f）；旧writer/reader/Entry三执行文件与冻结tag对象相同（ef28cc）。未重复运行已绿测试，无测试/strict子进程待收。

实际`update_goal({status:"complete"})`返回complete：createdAt1792564121、updatedAt1792564575，tokensUsed **102516**、timeUsedSeconds **453**（7分33秒），无tokenBudget。该状态表示A授权可执行闭环已交付，不表示所有M1必需门禁已通过。

## 6. 16:37续包：指定旧分支真实事件保存与跨进程冷读

本节覆盖前节当时“旧peer未取得/窗口待确认”的历史状态：用户已指定`standalone_alpha1_lantay`作为本轮有效旧兼容基线，E冻结`45838cf69f476edf8358617ab613698e0896fac5`，原源码`/tmp/pilotdeck-M1-lantay-45838cf-source`、bare根同名`.git`。按README16:37原owner续派，实际get_goal返回null，新建无预算有界goal，createdAt1792571939；不重开上一complete，不重复E已绿四配置。

范围为原60表 **10/48/56**（A审65/E102/E204）仍缺的事件保存到原Transcript及冷读。原[SOP第5条](../../pilotdeck-module-communication-sop.zh.md)要求旧端继续原事件驱动保存，不能凭host存在收据端口跳过；这并不授权向没有receipt能力的旧writer造字段。原P0-01/02的新operation-bound entry/receipt同写与冷恢复证据继续采用[阶段1A](../phase-1/A.md)及`tests/agent/runtime/{commit-receipt,A-phase1-commit,A-commit-owner}.spec.ts`，不重跑；本次仅补此前真实跨版runner的内存回调缺口。

E直接交接原`E-M1-lantay-compat.spec.ts`反向成功构造：真旧flat AgentLoopInput/oldClient/oldPorts→当前AgentLoopSidecarServer(createSidecarExecution)，PassThrough原JSON-lines连接，原canonical内存模型。A未改E文件，新增A唯一：`tests/gap-acceptance/A-M1-lantay-persistence.spec.ts`和`A-M1-lantay-persistence-worker.ts`，本文追加；无生产修改。执行根改用E当前独立`/tmp/pilotdeck-M1-a6f2fbcd8/source`，依赖为其冻结安装，Node22前缀不变。两个测试按原相对路径overlay；未安装旧依赖/写shared dist/改dirty lock/发live模型/提交推送。

**准确旧合同：** 旧TurnRunner.ts:327–330的正式onDurableMessage调用原writer.recordDurableMessage并await；旧JsonlTranscriptWriter经原SessionRuntime/JsonlSessionPersistence追加JSONL，返回Promise<void>。原writer没有commitOperation/queryCommit；旧entry没有runtimeCommit，不能称operation-bound receipt confirmed或可查receipt。同版本当前sidecar虽声明runtimeCommitReceipts1，旧host hello/capabilities payload并未协商它，本次没有persist_message调用，正常走原事件保存。当前host→旧sidecar仍因必需agentLoopPlugins2在execute前明确拒绝，沿E原日志采用，不绕guard，不把拒绝改成保存成功。

新增1个测试含两个真正独立业务进程，保留根：`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/A-M1-lantay-persistence-rHlP9l/`。

| 进程/屏障 | 实际断言与结果 |
| --- | --- |
| write，pid41270，code0 | 真旧TurnRunner+真旧JsonlTranscriptWriter运行反向真实侧车链；模型1，原recordDurableMessage恰1，await原方法返回undefined后立即用旧reader读到同message的唯一assistant entry。原成功result、无turn_failed、execute1；最终4条原entry含assistant1/result1，无runtimeCommit。assistant entryId c30d81b9-eeca-4577-a9a1-f466ad302d00、sequence3、原session/turn/parent均保留 |
| read，pid41277，code0 | 第一进程完全退出后，真旧reader与当前reader分别读取同原JSONL，完整history相等；重复读不改bytes，assistant1/result1、模型0，无补写收据字段 |

`process-evidence.json`保真实PID/code及原entry引用；`history.jsonl`、`saved-history.json`、`raw-wire.json`、`wire.json`和每进程stdout/stderr均保留。host与sidecar本身位于write进程内，经真实JSON-lines/原dispatcher执行，不冒OS stdio子进程或live provider；独立进程用于验证存储冷读，不以新writer对象替代进程退出。

首`A-M1-lantay-persistence-first.log` **0/1 exit1**，fixture错误用response.method寻找capabilities；正式协议以inReplyTo关联原request，修正测试后通过，不改生产。首失败目录`A-M1-lantay-persistence-qqgLjD/`、原history/进程日志保留；当时尚未写raw-wire工件，不伪造历史。首strict已exit0。最终`A-M1-lantay-persistence-second.log` **1/1 exit0**（chunk72d291），`A-M1-lantay-persistence-second-strict.log` **exit0**（chunk5c3d98）。只运行新增入口：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH A_M1_ARTIFACT_ROOT=/tmp/pilotdeck-M1-a6f2fbcd8/evidence node --import tsx --test --test-timeout=60000 tests/gap-acceptance/A-M1-lantay-persistence.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/gap-acceptance/A-M1-lantay-persistence.spec.ts tests/gap-acceptance/A-M1-lantay-persistence-worker.ts
```

旧执行源TurnRunner/JsonlTranscriptWriter/TranscriptReader/SessionRuntime/JsonlSessionPersistence/sidecarClient六文件逐个与45838cf git对象相同；当前sidecarServer/defaultFactory两文件与a6f2fbcd8相同，工具chunkd11043 exit0。旧source的依赖复用E当前安装，不冒旧lock独立install。

**门禁交付：** 10/48/56的真实旧host事件保存一次与原Transcript跨进程冷读缺证已补；旧无receipt准确记unavailable/void，不再将裸回调数当持久证据。原新模式entry+receipt同写复用原P0-01/02；本次不认证旧host持有新receipt，也不把两个方向拼为双向功能兼容。当前host→旧peer的plugin2功能不兼容及其正确拒绝仍保留E原结论，原行整体归并由E/协调裁决。A已直接交E最终工件与此准确边界。

E随后只读核原process-evidence.json并采纳：matrix10/48/56关闭限定旧能力的真实legacy保存/冷读，正向plugin2功能失败仅归52；未重跑四配置或修改A文件。A两个测试overlay与独立执行副本逐文件相同（chunk41e992），定向diff-check0（2ae5c3），无测试/strict子进程待收。

本次实际`update_goal({status:"complete"})`返回complete：createdAt1792571939、updatedAt1792572341，tokensUsed **70833**、timeUsedSeconds **401**（6分41秒），无tokenBudget。仅本次持久性补包完成，不声明整体M1通过。
