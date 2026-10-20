# 阶段1 D：执行世界与权限

状态：2026-10-19启动，有界实现/定向验证进行中，未验收通过。目录 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，保留既有dirty工作。当前D派工范围为P0-13/14、07工具执行侧、28隔离环境准备及30适用owner核对；按2026-10-20最新覆盖指令，仅推进阶段1与既有catch日志任务，暂停阶段2–5自动推进，见[持续推进授权](../autonomous-continuation.md)。下文历史续推记录保留，不作为当前授权。不改历史审核、协议、共享dist，不提交部署。

## 实际goal与完成条件

### 持续推进授权与本轮实际状态（2026-10-19）

已读取持续推进授权和总表最新裁决：普通技术及公共兼容问题交协调裁决，不再以普通待用户选择为停止条件。下文各历史时点的“不启动阶段2”仅表示当时D未获后续writer，不再作为全项目后续推进限制。本轮核对尚无阶段2执行表，不自行扩大模块。

本轮get_goal实际返回null；随后按授权create_goal成功，status=active，无预算。当前objective为指定worktree内核对E装配与D声明，提交MC03/MC05具体兼容选项、唯一writer及最小复验条件，并更新本文件授权/未完状态。此为有界交接目标，不替代原阶段1完成条件；旧goal历史状态及既有失败证据保留，不虚报旧目标恢复或完成。

### 全项目catch日志新增任务（2026-10-19）

本次get_goal实返`goal:null`，没有重建/complete旧goal。日志工作独立新增授权，阶段1其余未完项保持。

唯一writer新增范围为`src/tool/**`、`src/sandbox/**`、`src/permission/**`、`src/mcp/**`、`src/lsp/**`、`src/network/**`及`apps/desktop`生产源码/runtime；先前文件级writer优先。E transport/Gateway/CLI/lifecycle、B agent loop、A session/storage及C model/router/telemetry不写。准确清单由本节后续逐文件盘点追加，不将首次只搜有参catch的42文件/80余处当完整AST结果。

内部唯一D适配入口登记`src/tool/catchLogging.ts`：复用RuntimeObservation.logger，缺scope时沿现有stderr约定输出，不新增sink/配置/公共barrel；只接收操作名、level、受限关联字段，错误只保留name/code/throw类型，避免任意message/stack泄露请求凭据。日志底层best-effort且不抛、不递归。C已经在其目录登记独立helper，D不改C helper，不把D内部helper扩为公共协议。desktop renderer不能引入node AsyncLocalStorage，沿现有console/主进程日志约定使用本地适配。新增D定向测试登记`tests/tool/D-catch-logging.spec.ts`，验证实际日志/分级/关联、原错误与fallback、stdout不受影响。

首调用get_goal：旧objective为“继续D组M14–M15、sandbox/Session Execution Provider/execution world与X06/X07/X12审核……未满足全部适用门禁前不得结束”，status=blocked。用户已将旧完成标准改为条款符合性审查；D已交付完整矩阵及本次SDK目标/manifest定向纠正，历史实现失败保留。因此本轮update_goal(complete)成功，非以实现通过关闭；旧工具累计tokensUsed=7598240、timeUsedSeconds=22976（约6小时23分），无预算。

随后create_goal成功，status=active：阶段1D域内P0-13停止接纳/实际排空、14权限断连失效、07工具执行侧、28真实隔离环境准备及30适用owner证据；先登记文件/来源/兼容/依赖，保持unknown、Host Transcript/ContextStore owner、单终态，无第二权威store。工具objective中的“完成须……或明确外部阻碍”在此按协调指示纠正：**仅全部分配实现、适用验证及交接实际达成才可complete；明确依赖/外部阻碍只登记阻塞，不是完成替代条件**。未决子项保持未完成，继续独立子项；不能以文档/局部PASS宣布全组通过。无需为此重建goal。无预算、未改模型。

停止条件：完成本组已分配实现及定向验证/交接后停止；外部前置只阻断关联子项，继续无依赖准备。需跨域/公共边界时先登记具体请求待协调，不自行设计多个Port/wire/持久格式。旧审核结论不改写为修复通过。

## 唯一writer文件登记

以下D域内文件登记后可实施；只修改与本子项相关代码，保留既有改动。不是声明全部必改。

| 文件 | 子项/用途 | 兼容与限制 |
|---|---|---|
| `src/sandbox/SessionExecutionProviderHost.ts` | 13 active/late handle排空、关闭准入、替换旧绑定 | 保持现有Port签名；生命周期资源集合不是新业务账本；创建后关闭迟到handle不得交付仍可运行资源 |
| `src/sandbox/SessionExecutionLease.ts` | 13 acquire/release/关闭竞争 | 保持既有Promise/错误语义与唯一释放，Host与lease不重复执行handle.dispose |
| `src/tool/execution-world/ExecutionWorldBundle.ts` | 13所有公开world Port停接单/在途操作排空 | 不改公共Port/wire；内部fence/track，资源由既有owner释放，保留具体类型兼容待30核对 |
| `src/tool/execution-world/NodeExecutionWorkspacePort.ts` | 13旧import/旧generation迟到文件写入（如定位必要） | 限内部实现；不改E装配或公共文件格式 |
| `src/sandbox/nsjail/NsjailProvider.ts` | 13 session替换Port的在途调用必须进入world drain | 已定位nativeWorld之上fs/attachment/contextStorage替换绕过active跟踪；仅D内部生命周期，不改E/公共Port |
| `src/tool/execution/ToolRuntime.ts` | 07/14执行前取消与权限交接（前置到位后按证据修改） | 不写B配对/补偿、A保存或E连接owner；不把错误报告当零效果 |
| `src/permission/decision/PermissionRuntime.ts` | 14域内决定/取消消费（前置到位后） | 不自行新增断连Port/公共scope字段；缺信号接入先请求E |
| `tests/tool/D-phase1-execution-lifecycle.spec.ts` | 13新增Host/world定向回归 | D独占新测试；真实child/fs与fixture provider明确分层，不依赖共享dist |
| `tests/tool/D-phase1-tool-permission.spec.ts` | 07/14工具执行侧定向回归（需要时） | 不修改B/E测试，验证一次决定/取消零启动/原结果不重执行 |
| `tests/tool/D-phase1-tool-receipt-projection.spec.ts` | 07/13/14本地内置工具副作用→A原receipt→B投影联合验证 | D独占新文件；真实Node world/fs与JSONL，故障切点显式注入；不改A/B/E实现或复跑既有26/8 |
| `tests/agent/modules/D-sidecar-unknown-failures.spec.ts` | 08/07本次指定八条原失败联验与fixture类型诊断 | D原测试唯一writer；仅改旧类型引用、显式undefined返回及event数组类型，不改八个失败注入/业务断言；传输生产归E |
| `docs/plan/phase-1/D.md` | 全部子项/证据/交接 | 仅本组状态，非共享总表或历史台账 |

2026-10-19协调解锁后，`src/gateway/permission/GatewayPermissionBus.ts`、`createGatewayPermissionHook.ts`及M17 connection既有取消信号接线由E唯一writer负责，D保持world/ToolRuntime/PermissionRuntime owner，不写这些E文件。`src/agent/modules/capability/hostToolPort.ts`的公共调用边若需改动仍须协调；B的toolBatchStages/applyToolResultMessages/CommitLedger、E的ProjectRuntimeResourcesBundle/createLocalGateway/manifest及公共类型不写。P0-10 host内部记录方案及moduleAssembly/index writer已确认归E；D提供下方真实声明，完整consumer验证待E实际交付。

## P0子义与来源

来源：[阶段1总表](README.md)、[阶段0任务](../phase-0-work-items.md)、[依赖](../phase-0-scope-and-dependencies.md)。全局63单元/126检查点不缩减；D主责M14/M15六单元12检查点，X06/07/12主交接及X08/11/13/15相关，UNI-01–08、初始化/取消断连/卸载/替换四场景继续按适用子项验证。

| 子义 | 阶段0来源锚点/原问题 | 交付/最小验证 | 前置与当前处置 |
|---|---|---|---|
| 13 Host/lease | `#p0-13`、`#src-d-coverage-51`、`#src-d-coverage-72`、`#src-d-coverage-148`、`#src-d-coverage-158`；SEP-08 | active/pending/late handle、repeat dispose、replacement、失败隔离；真实worker退出后Host才返回，拒新create；回归测试含正反例 | 消费10声明；内部关闭/排空无需变接口，先实现，完整装配验证待E |
| 13 native world | `#src-d-coverage-51`、`#src-d-coverage-85`、`#src-d-coverage-160`；D-WORLD-01 | 全公开Port关闭准入；在途fs/child/import排空；旧对象不写新generation；dispose幂等 | 内部修复先行；不改E资源树，旧import若需跨域改动先登记 |
| 14权限 | `#p0-14`、`#src-d-coverage-57`、`#src-d-coverage-92`、`#src-d-coverage-161`；X06-D/E10；ME:458–469 | owner cancel/到期/卸载/执行generation失效后迟到答复不复活；仅交付连接断开按原owner期限继续等待/重连，旧binding失效不等于permission owner失效；allow/deny/ask/timeout各一次，缺交互fail-closed | 08/13前置；E拥有Gateway接入，D消费原signal。不以阶段0摘要覆盖ME交互权威条款 |
| 07工具执行侧 | `#p0-07`、`#src-d-coverage-139`、`#src-d-coverage-140`、`#src-d-coverage-141`；X07-D/E6/E8 | 保留raw事实，取消后不重执行；同call fact/message/receipt一次、save后apply失败不改成功为错误 | 已消费A02/B07/E14交付；本地内置write_file→真实JSONL原receipt→B投影四条联合用例通过，见下方新节；不外推真实provider/nsjail |
| 28隔离准备 | `#p0-28`、`#src-d-coverage-71`、`#src-d-coverage-159`；ENV-01/SEP-07 | Node22/pnpm10、Linux/nsjail/rootfs/cgroup、源码dirty与独立built对应、规范原件及限制清单 | 无前置，先准备；不部署、不覆盖共享dist、不启动29联合验收；历史完整FAIL与另次model PASS分别保留 |
| 30字段owner | `#p0-30`、`#src-d-coverage-112`、`#src-d-coverage-119`、`#src-d-coverage-125`；MC-03/05 | 列BackgroundTaskRuntime/Port consumer及readFileState/writeSnapshots实际写点/失效；仅真实冲突上报裁决 | 无前置可补证；不为明确缺实现创建裁决，不启动32或task内部算法整改 |

## 验证与交接记录

已读适用`/Users/a1/.codex/AGENTS.md`及仓库AGENTS；采用execution-discipline技能。仓库只有根AGENTS，无相关更深指令。实现前还需查阅TS指南相关类型/异常/可读性章节。当前git status存在既有staged/unstaged，原样保留。

工具链已确认：Node v22.23.3、corepack pnpm 10.32.1，嵌套pnpm exec node同为v22.23.3。统一PATH为`/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/bin:/bin`。生产worker若需编译，独立outDir，禁止共享dist。stub/真实child/fs/传输/provider/nsjail/跨重启分别记录；P0-28环境缺证不改成通过。

### 本轮实际增量（2026-10-19）

- P0-13已改`SessionExecutionProviderHost.ts`：跟踪active/late handle，关闭时等待创建与handle真实dispose，再处理各provider；重复dispose共享Promise；同步provider清理异常不会跳过其他provider。迟到handle清理完成后才拒绝交付。
- P0-13已改`ExecutionWorldBundle.ts`：所有公开world能力统一关闭准入并跟踪已接纳Promise；同步接口保持同步，workspace清理和任务停止仍可用；provider清理与调用drain并行以解除waiter；native detached迟到start进入终止/退出drain。尚不能据此关闭完整P0-13，E P0-10声明/真实consumer接线及旧generation/import边仍需核对。
- 新增`D-phase1-execution-lifecycle.spec.ts`。初始5用例全部失败，分别捕获Host顺序/迟到交付/同步清理异常/world准入/清理短路；初始测试也有同步throw断言方式与批量拒绝处理问题，已单独修正。随后三文件联跑15例：14pass、0fail、1skip（Darwin不执行Linux/nsjail热更新）。
- 新增后台waiter/旧workspace及迟到detached start两用例；首轮17例15pass/1fail/1skip，失败为测试误用task.id（正确字段taskId），非新增生产失败。已修正，等待复验。类型检查首次发现fixture强转缺guestCwd/world，改为完整native world fixture；第二次只报上述task.id字段，已修正。未写共享dist。
- P0-14/07：已读D决定与执行链路；现有ToolRuntime在permission allow后、execute前检查原abortSignal，并保留执行成功后的原始结果。接下来验证取消期间迟到allow和执行后审计/Hook失败；尚未认领Gateway disconnect/scope owner，不自行添加公共字段。
- 工具状态说明：续接后`get_goal`返回goal=null，与前序成功create_goal记录不同。未为修正文案或工具状态重建goal，也未调用complete；任务仍按本文件未完成状态继续执行。

- 最新六文件联跑：`node --import tsx --test --test-timeout=15000 tests/tool/D-phase1-execution-lifecycle.spec.ts tests/tool/D-phase1-tool-permission.spec.ts tests/tool/session-provider-hot-update.spec.ts tests/tool/execution-world-bundle.spec.ts tests/session/permission-lifecycle.spec.ts tests/agent/modules/permission-decision-port.spec.ts`，Node22/PATH同上，exit0，31例30pass/0fail/1skip。新增权限测试首轮12pass/1fail，是fixture缺必需recordPermission，已补齐；未放宽断言。D侧迟到allow取消零启动、allow/deny/cancel/ask各消费一次、缺prompt fail-closed、真实fs成功后取消+post/audit失败保持raw success通过。此处重复finish仅Promise fixture，不能声称Gateway重复应答/错scope已验。
- Nsjail已定位并修改：原nativeWorld上替换fs/attachment/contextStorage不在native active集合中；现将最终session能力再经过同一world lifecycle，await原native owner和session transport清理，最终drain覆盖替换能力。最终采用同文件内部`createExecutionWorldBundleWithOwner`复用原owner，不从tool/index导出；原公开`createExecutionWorldBundle(parts)`签名保持。新增替换attachment延迟完成用例通过，仍不是Linux provider运行证据。
- 本批生命周期测试+NsjailProvider严格noEmit检查exit0。权限测试入口检查受当前C域`ModelInvocationProviderRegistry.ts:161`（AsyncIterable.next）和`streamModel.ts:463`（stream可能undefined）阻断；fixture自身类型问题已修正，稍后复验，不代写C。

### 当前交付快照

- 本轮生产增量限定4文件：SessionExecutionProviderHost、ExecutionWorldBundle、NodeExecutionWorkspacePort、nsjail/NsjailProvider；D两个新增测试及本文件。ToolRuntime/PermissionRuntime已有行为经回归验证，本轮未另改生产逻辑。SessionExecutionLease本轮只验证与Host的晚到release组合，不覆写其既有staged改动。
- Host/直接nsjail handle均仅在stop/drain成功后释放active sandbox key；失败保留关闭状态/占用，不让新generation跨过未排空旧资源。workspace.cleanup等待已接纳write；native detached强制终止定时器持续覆盖晚到handle，清理后clearInterval。
- 最新源码命令沿用上述六文件并加`tests/tool/execution-workspace-port.spec.ts`，共36例35pass/0fail/1skip，exit0。新增PermissionRequest lifecycle真实消费分支的迟到allow取消零启动回归也通过（仍非Gateway真实断连接线）。
- 最新独立编译命令：`env PATH=/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/bin:/bin node node_modules/typescript/bin/tsc --outDir /tmp/pilotdeck-phase1-D-focused --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck --strict tests/tool/D-phase1-execution-lifecycle.spec.ts tests/tool/D-phase1-tool-permission.spec.ts src/sandbox/nsjail/NsjailProvider.ts`，exit0。C并行修改后先前两条阻断已消失；本轮未代改C。此为本批依赖闭包，非全仓编译。
- 独立built命令`node --experimental-default-type=module --test --test-timeout=15000 /tmp/pilotdeck-phase1-D-focused/tests/tool/D-phase1-execution-lifecycle.spec.js /tmp/pilotdeck-phase1-D-focused/tests/tool/D-phase1-tool-permission.spec.js`：16pass/0fail/0skip，exit0；包括真实child退出/真实fs及fixture边界，非Linux/nsjail运行。无共享dist覆盖、无commit/push/deploy。
- 额外现有直接provider/workspace回归19例16pass/1fail/2skip：`session-execution-provider.spec.ts:289`用assert.throws检查当前异步readFile拒绝，产生Missing expected exception及未处理Promise拒绝。它未调用本轮Host/world变更路径；本轮保留原测试/FS实现不放宽断言，交原文件owner处理。不能将该命令报告通过。
- `git diff --check`对4个本轮生产文件exit0。branch与HEAD重核仍为本文件基线。

| 子项 | 当前状态及剩余实际工作 |
|---|---|
| P0-13 | 内部Host/world/workspace/native迟到排空实现与本地回归已交付；nsjail外层最终能力drain已接入。E10声明消费/MC03公共边界及Linux当前dirty源码实际复验未完成，不作整项PASS |
| P0-14 | 原signal取消→真实Gateway bus/hook→PermissionRuntime/ToolRuntime→零文件写入→JSONL原结果/receipt→B投影联合通过；此前WS旧binding拒答/新binding续答证据保持独立。其他owner/generation四场景不由该用例包办 |
| P0-07工具侧 | 内置write_file真实Node world/fs、A JSONL/recorder/commitTranscript与B executeToolBatch/CommitLedger/applyToolResultMessages联合四案通过；取消收尾保留success一次、保存后apply恢复原receipt零重存、ack-loss保留unknown并原owner查询。该本地工具共同链不再等待A/B接口 |
| P0-28 | 工具链/独立本地built/远端环境盘点已交付；当前delegated cgroup服务、dirty远端built、冻结旧peer/SDK与sandbox原件缺口未完成 |
| P0-30适用 | MC03/05实际owner证据已交协调；无新语义争议；正式公共边界/索引裁决由协调者推进，不宣称MC03已关闭 |

后续只消费上述具体交接推进适用子项，不开放搜bug、不启动阶段2/P0-29。当前没有可依据的全组complete；外部阻碍不替代实际完成。

### P0-28环境准备（只读，不是验收）

- 本地source为本文件基线HEAD加既有多组staged/unstaged及本轮D三个生产文件/两个新测试；未上传dirty source，远端历史built不等于本轮源码。D独立输出登记`/tmp/pilotdeck-phase1-D-focused`，只编译本批入口和依赖；不写共享dist、不执行全acceptance、不启动P0-29。
- `ssh -o BatchMode=yes -o ConnectTimeout=10 jinan40`只读检查：Linux x86_64；显式Node路径`/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node`为v22.13.0（默认非交互PATH无node）；nsjail `/home/liyishan/.local/bin/nsjail`可执行，配`LD_LIBRARY_PATH=/home/liyishan/.local/lib`可读help。
- rootfs `/tmp/pilotdeck-rootfs-acceptance-20261007-v3/pilotdeck-rootfs.json`存在且可读，guest Node存在；manifest image=`wildclawbench-ubuntu:v1.3-tavily-pipfix-browser`，createdAt=`2026-10-07T07:59:51.560Z`，含browser路径。仅存在/可启动help不证明隔离/限制通过。
- 当前SSH cgroup=`/user.slice/user-52005.slice/session-233917.scope`，root cgroup.procs不可写；controllers含cpu/memory/pids等。`app.slice/cgroup.procs`可写，但不证明临时子cgroup写入与enforcement；历史Permission denied仍保留。所查`pilotdeck-sandbox-delegated.service`及`pilotdeck-d-current-20261018.service`均not-found/inactive/Delegate=no，不能沿用历史delegated service。未创建服务/安装/运行隔离测试。
- 独立官方provider/旧冻结peer/SDK发行工件未提供，本轮只保留现有来源；sandbox原始规范原件未定位，阻断其未定义隔离语义，不阻断已知stop/drain整改。P0-28相关缺口未完成。

### 待协调的具体交接

- E P0-10：host内部方案已确认，D真实声明已交付至下节；E消费后由D核对实际provider/world绑定、生命周期及安全能力门禁。不再等待方案批准，仍等待公共实现和consumer接线实际交付。
- E P0-08/14：Gateway PermissionRequest/operation连接及bus/hook/connection writer归E。按总表15:42纠偏，明确owner cancel/到期/卸载/执行generation失效时传播原ToolRuntime context.abortSignal；普通交付连接disconnect仅使旧binding失效，等待按owner期限及已声明重连能力处理。D只消费原signal/decision，拒绝旧binding答复不推出取消全部pending；见下方共同验证及本次结果。
- A P0-02/B P0-07：已消费原raw recorder、commitTranscript descriptor/query及B原receipt恢复/unknown栅栏，本地工具共同链四案已实际验证；D不重执行工具、不改A/B实现。原“等待交付/共同链未完成”不再作为当前阻塞，适用范围与余项见下方新节。

### 给E的P0-10领域声明（已交付内容，待公共结构消费）

2026-10-19按总表15:10（Asia/Shanghai）协调解锁及本次定向指令更新。E host内部方案和permission bus/hook/connection writer已确认，不再登记为“等待writer批准”。本次get_goal仍返回null，未重建或complete。当前checkout未发现`src/composition/moduleAssembly.ts`，E.md尚无permission断连接线交付记录；以下是D交付的真实字段值/约束，供E在其唯一writer文件中消费。不是另造wire manifest、registry或公共版本，D不代写E/A接线。

| 实际替换记录及identity/version | scope/实例与消费位置 | provides/requires、缺失行为 |
|---|---|---|
| Session execution：已有`SESSION_EXECUTION_MODULE_CONTRACT.id=pilotdeck.session-execution`、version=1；implementationId取选中的provider.id，Host包装id=`session-execution-host`，nsjail id=`nsjail`；provider.contractVersion必须1 | 记录的业务scope为session；registry/Host实际容器为project/Gateway，handle固定sessionKey/sandboxKey/generation。Host.replace只影响future leases，既有handle不迁移provider。E `ProjectRuntimeResourcesBundle.stage/createSessionExecution`持有provider、构造`SessionExecutionLease`并向session交付handle | 必需probe/createSession/dispose；optional forkSession/deleteSessionStorage必须按真实方法存在声明，无方法显式provider_unavailable，不模拟成功。session provider在普通native profile可不选；一旦选中必须有sessionExecutionStorageRoot和host构造的TrustedSessionBinding、ready probe，拒绝降级到native world。依赖storage、OS provider、选中policy；不依赖模型提供身份 |
| Execution world：已有`ExecutionWorldBundle`/`ExecutionWorldBundleParts`及createExecutionWorldBundle/createNodeExecutionWorldBundle，**当前无独立公开contractVersion字段**；implementation由实际factory选择（native或provider handle.world），不得填成nsjail | 项目world由`ProjectExecutionWorldBundle.stage/createTools`消费；session world由provider handle提供，`createSessionTools(sessionWorld)`及`ProjectSessionRuntimeBundle`消费。每个实际generation各一owner，禁止project world冒充session world | 必需fs/subprocess/shell/detachedShell/attachmentDelivery/planStorage/executionWorkspace/codeRuntime/executionTransport/executeCodeSandbox/backgroundTasks；network/contextStorage可选，缺失表示未提供。原生project网络consumer存在现有宿主默认路径，不把network缺失解释为deny。隔离profile要求的network/storage必须显式提供，不能用这个可选默认通过安全门禁。sandboxPort为prepare能力，不替代process执行owner |
| Permission：已有`PermissionDecisionPort.decide`、`PermissionRuntime`，**当前无单独公开版本字段**；Module Protocol permission.decide继续API v2，不把2当本地Port版本 | `AgentSessionScopeBundle`接收dependencies.permission或构造PermissionRuntime并交ToolRuntime；`SessionInteractionBundle`的profiled permission为另一现有选择入口。请求由原session/turn/call context持有，非project全局授权 | 必需decide(tool,input,context,toolCallId)，结果allow/deny/cancel/ask；依赖当前permissionContext/rules/tool checks。ask由ToolRuntime→Lifecycle PermissionRequest→E gateway hook/bus消费；canPrompt=false时fail-closed。原abortSignal必须沿同一调用传播；D不提供第二pending-request或disconnect registry |
| Tool execution：已有ToolRuntime.execute(call,context)；外层既有ToolPort.list/executeAll、ToolAuthorizationPort.authorize，Module Protocol capability仍API v2；本地ToolRuntime无独立公开版本字段 | ToolRuntime由`AgentSessionScopeBundle`持有，使用registry、PermissionDecisionPort、可选LifecycleRuntime/eventEmitter；E external runtime及host capability adapter继续其原owner，B仅调度/结果投影 | tool.execute是单次实际副作用入口；执行前依赖权限/输入验证/原signal。Hook/audit/event为可选接入，缺失沿现有行为；不可用optional Hook伪造有UI答复能力。不存在D自动retry、补偿执行、保存后apply恢复能力。发生传输unknown交原operation owner处理，禁止新call重做 |

世界/权限/工具本地类型没有版本字段时，E可以将它们映射到已批准的**host内部装配记录版本**，但不能声称新增了provider/wire协商或安全认证。现有session contract中的session scope与project Host容器分别登记，不能合并为同一全局实例scope。

| owner/state与生命周期字段 | D的实际声明及E消费要求 |
|---|---|
| session owner/state | Gateway/A/E持有会话身份及generation分配；D Host保存provider选择/active与pending/owned handles，lease保存本session handle；provider拥有OS进程/cgroup/实际文件效果。Host active集合是准入索引，不是第二业务账本；持久generation/control属于原session storage owner |
| world owner/state | generic world只有closed/active Promise/disposal；native world持有detached handles并等待exit；nsjail最终world再跟踪替换fs/attachment/contextStorage。task entries/output/snapshot仍归BackgroundTaskRuntime；consumer-owned workspace/transport仍由consumer清理，nsjail session transport额外由原provider释放 |
| permission/tool owner/state | PermissionRuntime读策略并返回决定；Gateway bus持pending request与交付连接binding，E区分连接失效与permission owner失效并一次consume；ToolRuntime消费决定并执行一次。readFileState/writeSnapshots见下方MC-05，原始工具事实/Transcript/ContextStore不归permission或world |
| create/activate/ready | 可信host先校验选中provider id/version/method与声明依赖，再构造/探测，ready后lease acquire/createSession。world factory当前同步构造，禁止E把对象已构造等同隔离probe已通过；未选择的optional provider不得为“验证”而启动 |
| stop/drain/dispose | handle.stop使nsjail generation拒新调用、abort原controller、cgroup kill、world drain、egress清理；handle.dispose还release cgroup并在成功后释放active key。Host.dispose先封闭创建，await pending/late handle和所有owned handle，再清各provider，错误聚合；重复dispose共享Promise。world.dispose封闭公开能力并await已接纳Promise及原provider清理；provider关闭需与task wait并行，不能先等wait造成死锁。native无session controller时foreground按原timeout等待结束，不声明强制abort所有native foreground |
| rollback/replacement | E/A装配事务在每个成功create/acquire后立即登记原owner disposer，部分失败逆序await，不以throw替代清理。D提供handle.dispose/lease.release；fork事务仅provider真实实现才有commit/rollback。失败排空保留关闭/占用，禁止新generation覆盖；Host.replace只改变新lease选项，不立即dispose仍被旧handle使用的provider |
| observation/query/gap | `SessionExecutionTracking.wrap`→RuntimeObservation→已有RuntimeEntityStore，entity=session.execution，sessionKey/generation/providerId及每个create/stop/dispose operationId；phase started/confirmed/result_unknown。query为process_local或truncated、durability=memory，不是receipt，不证明跨重启/完整历史。task completion live-only；工具/权限audit沿现有recorder，不增加D history |

安全能力只按已知事实声明：nsjail probe成功时当前源码报告filesystemIsolation/processIsolation；probe=false返回ready而没有这些capabilities，不允许E补成true。本轮Linux仅环境盘点，没有当前dirty源码隔离/cgroup enforcement认证；native world、对象字段存在、Node22测试通过均不能替代。memory/pids限制需要delegated cgroup；workspaceBytes plain bind限制被provider显式拒绝。缺失sandbox规范原件、旧冻结peer和当前cgroup条件分别保留缺证；选中profile要求的安全能力缺失就拒绝该装配，不能选择native fallback。安全替代项当前D没有可声明的等价实现。

### P0-14/07交接后的联合验证约定

E交付需区分delivery connectionId/generation与permission/execution owner代次，给出原operation/session/abortSignal、terminal消费点和定向命令；D按实际交付联合验证，不主动跨聊。此前D将disconnect直接等同cancel的联验要求已在总表15:42纠偏后修正如下，保留历史失败，不改权威协议。

| 切点 | 两端需要共同证明的结果 |
|---|---|
| PermissionRequest pending时仅交付WebSocket断开 | 旧connection binding拒答，无答复不启动工具；原owner未取消且期限有效时可保留同一等待，由声明的进程内重连接受新binding答复。不要求掉线本身产生cancel或清空pending；未声明期限不隐式到期 |
| pending时原operation cancel、到期、卸载或permission/execution owner代次失效 | 原owner失效未消费等待并按原因传播原signal；工具execute计数0、实际文件/子进程零启动；一次终态、原pending释放。不能仅撤销旧交付binding就声称执行owner已取消 |
| allow已到但执行尚未开始，随后owner取消/失效 | 原signal在ToolRuntime最后检查生效；迟到/重复allow及错session/失效执行代次不得复活。仅交付断开不能抹掉原owner已合法接受/消费的答复；接受与执行状态分别证明 |
| 工具已执行，返回结果迟于owner cancel或传输断开 | 实际执行仅1次；已知raw success保留，未知则原operation保持unknown；B/A/E不得另造错误事实覆盖成功或重做副作用，single terminal及receipt/message归原owner。交付连接重绑不是迁移permission owner或恢复旧Promise |
| Gateway permission timeout/deny/ask/无交互、关闭或替换 | 一次决定/consume、无副作用、旧registration不影响新代；四场景原责任保留。已有D fixture allow/deny/cancel/ask及Hook迟到回归只是局部基础 |

最小入口复用D两个phase1测试和E的permission-hook-lifecycle/permission-roundtrip/connection适用测试；需要产品真实链路用例时D只在自己的已登记测试追加，E修改其owner文件和测试。socket断连、真实tool/fs、持久保存/投影证据分别标明，不用单侧mock关闭X06/X07/X12。Linux不部署、不复制源码、不建service、不自动启动隔离或P0-29验收。

### 15:42交接定向复核：unknown与permission语义

本次只改本文件和登记的`D-sidecar-unknown-failures.spec.ts` fixture类型；没有改传输生产、Gateway/interaction实现、协议或历史审核台账。

- 当前unknown源码边：`agentLoopSidecarClient.ts:613–652`在recover/start前标记checkingOperation，在send前标记executeStarted；735–746只要原操作尚未确认就抛typed `AgentLoopResultUnknownError`并保留cause，accepted stream先尝试原ledger/reconciler。于是recover incomplete/unknown/unavailable、send失败、accept丢失、reconcile失败、unknown/terminal保存失败八案不再被Session转成普通agent_invalid_state终态。D没有重做E实现。
- 原文件未改前Node22 `node --import tsx --test --test-timeout=15000 tests/agent/modules/D-sidecar-unknown-failures.spec.ts`：exit0，8/8 pass。八案仍检查AGENT_LOOP_RESULT_UNKNOWN、无turn_completed、无turn_result，以及recover三案execute0/其余execute1。历史2026-10-18原八0/8及原观察工件全部保留；**不再把该旧失败当当前源码阻塞**。此为fixture transport/ledger加实际Session包装，不是生产TCP/stdio/provider/隔离或持久冷恢复验收。
- 首轮本文件strict noEmit仍有4条fixture错误：ModuleRequest不再导出；reconcile隐式void不满足undefined返回；events隐式any两处。仅改用已收窄的execute message字段、显式return undefined、AgentEvent[]；八个模式、故障注入、计数及业务断言未改。相同strict入口复验exit0，不再保留该测试类型诊断为当前阻塞；不外推全仓typecheck通过。
- 最小联合命令：`env PATH=/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/bin:/bin node --import tsx --test --test-timeout=20000 tests/agent/modules/D-sidecar-unknown-failures.spec.ts tests/gateway/permission-hook-lifecycle.spec.ts tests/gateway/gateway-interaction-coordinator.spec.ts tests/gateway/bridge-interaction-reconnect.spec.ts tests/tool/D-phase1-tool-permission.spec.ts`，exit0，26pass/0fail/0skip。包含真实localhost WebSocket bridge重新绑定旧/新连接，permission迟到旧binding delivered=false、新binding delivered=true、同pending resolve1；E原signal取消后不得allow/remember及bus关闭准入，D取消零启动/raw成功保留局部回归。bridge运行是fixture turn/事件，不证明同一次产品工具文件副作用/持久收据共同闭合。

条款逐端对照：

| 原文/位置 | 适用结论 |
|---|---|
| ME `module-entity-contract.zh.md:469`：“断连只影响答复交付，等待是否继续由 owner 的期限规则决定”；“未声明期限时不隐式到期” | 交付socket丢失不自动取消业务等待，不可按D旧联验表要求全部drop/cancel |
| ME:458/460/467：“等待记录归原执行 owner”；“错误 scope、旧代次、到期或终态后的答复不改变状态”；“command 停止接纳、失效未消费等待、排空已开始操作” | 原owner决定取消/到期与消费竞争；连接binding旧代拒答和执行owner失效是不同层。已开始执行排空，保留已确认结果 |
| SDK专项 `docs/sdk/public/guides/permissions.zh.md:3/14/16`：“最终裁决由 Gateway/PermissionRuntime 完成”；“callback 缺失、抛错或超时必须 fail closed”；“permission request 与 dialog/elicitation 是不同通道” | 已确认callback缺失/失败/超时不能allow；不表示临时socket断开必然等于callback失败、超时或permission owner卸载。通道分离不产生强制掉线取消规则 |
| 职责专项卡 `module-responsibilities-review.zh.md:144`：permission/interaction runtime disconnect为“等待/取消按 host 规则” | 与ME469一致，不能从卡的简写反推全量取消 |
| E.md此前“建议仅permission在disconnect失效并取消原turn”及阶段0 P0-14摘要 | 是计划/建议，不是相反权威原文；按总表15:42纠偏不实施该建议。现未发现两份权威条款实际冲突，不提交伪冲突裁决；若E定位另一专项必须取消的原文，再带两端原文复核 |

当前实现核对：`InteractionReconnect.disconnect`清current binding及request.binding，保留pending；`GatewayInteractionCoordinator.disconnect`有pending时preserveTurn；重连按exact previousBinding和递增connection generation更新同request的交付binding。它不是跨permission owner迁移、不是持久恢复，重启不恢复active Promise。permission owner被取消/关闭/替换的未决实际边仍按适用交付继续验证，不因上述26pass宣布P0-14/X06/X07/X12完成。

### 本地工具副作用→原receipt→B投影联合验证（2026-10-19续派）

按协调续派先读A.md当前02提交/unknown与03原生恢复、B.md 05–07提交消费及取消/unknown、E.md当前交付纠偏/真实传输/permission binding与native consumer。A/B接口已可消费，E旧断连待裁已撤销；不把历史等待继续当当前阻塞。修改前登记D独占新`tests/tool/D-phase1-tool-receipt-projection.spec.ts`，本轮只写该文件和D.md；A/B/E生产、测试、公共协议及历史审核均未改。

真实连接点：内置`createWriteFileTool`→`ToolRuntime.execute`/`PermissionRuntime`→`createExecutionWorldBundleWithOwner`包裹native Node world/fs；B `executeToolBatch`/`ToolExecution`→A `AgentSessionEventRecorder.recordToolResults`（原operation `t:step:1:tool-results`，raw result与step_completed同receipt）→B `applyToolResultMessages`或取消收尾`CommitLedger.close`→A `commitTranscript`/真实`JsonlTranscriptWriter`→B `ContextStore`。消息提交与raw result提交分别属于原来的两个operation，测试不将它们伪称同一个receipt；Context只链接消息提交的原receipt/operation。

| 新增最小用例/子项 | 实际断言与结果 |
| --- | --- |
| pending permission原owner取消，P0-14/07 | 真实GatewayPermissionBus/createGatewayPermissionHook、HookRuntime/LifecycleRuntime、PermissionRuntime与内置工具相连；原signal abort释放pending，迟到consume为undefined、remember规则空；writeText0/实际文件ENOENT；原取消拒绝结果（现有code=permission_required/message含cancelled）只保存1份、step_completed1、B投影1份并链接原消息receipt |
| 实际写入后取消并关闭world，P0-13/07 | 在world fence内部、真实Node write完成后注入gate；关闭立即拒绝新write，gate未放时dispose未完成；放行后write1、execute batch1、raw success1。B实际取消close-pairs消费onCompleted保留的成功，消息1/receipt链接一致；world关闭后read拒绝，无错误补偿或工具重做 |
| 保存后Context apply失败，P0-07 | 实际文件内容已确认，raw成功/step保存；只在ContextStore.apply注入一次失败。消息已经带原receipt落JSONL、Context暂留call；recoverCommittedProjection只应用原候选，无持久能力；save总2（call+result消息）、write1、execute batch1、恢复Context receipt/operation与JSONL原件一致，close不补写 |
| 消息已保存但ack丢失，P0-07 unknown | 真实recordDurableMessage后抛确认丢失，得到原CommitResultUnknownError；B Context不加结果、后续save被栅栏拒绝、ledger不可close补偿。关闭/重开同JSONL writer并restore已读entries，原operation commitTranscript查询返回相同receipt/operation且save计数不变；raw success1、消息1、无turn_result、实际文件内容不变，不重做工具。原B context仍被unknown栅栏保护，查询不会隐式复活它 |

故障仅在本测试注入（文件已写后的gate、一次Context apply失败、消息保存后ack-loss），工具、文件写入、world准入/排空、A原receipt/原operation查询、B执行/收尾/投影均为当前生产源码。模型不参与，不宣称真实外部provider、nsjail/Linux、产品完整TurnRunner/AgentLoop终态、断电恢复或跨进程迁移。本次也没有把既有真实WS binding证据说成与上述文件操作同一条socket运行；该证据按E/D之前结果独立保留。

首轮4项3pass/1fail为新fixture误用不存在FsPort.readText；改为实际readFile后4/4。补强错误码断言首轮误期待permission_denied，实际源码将含prompt的runtime deny编码为permission_required；按源码及取消message保留精确断言后通过。这两次是fixture错误，不是生产修复，也未修改既有测试/故障模式。

验证命令：`env PATH=/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/bin:/bin node --import tsx --test --test-timeout=20000 tests/tool/D-phase1-tool-receipt-projection.spec.ts`。定向strict入口同文件：`node node_modules/typescript/bin/tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck --strict tests/tool/D-phase1-tool-receipt-projection.spec.ts`（同Node22 PATH）。最终结果见下条；未重跑既有26/8，无共享dist、Linux部署、commit/push。

最终当前文件复验：4pass/0fail/0cancel/0skip，exit0；上述strict noEmit exit0；scoped diff-check exit0。全部测试与编译进程已退出。本次仅新增这4项，不与既有26/8或其他组结果累计。

当前交接：本次有界本地工具→A原receipt→B投影联合验证无缺失接口，不再登记全包等待。若后续要将unknown已核对结果重新接纳到旧B输入，准确边为`loopContext.unconfirmedCommits`（按AgentLoopInput的私有栅栏）与`recoverCommittedProjection`（只消费已确认但apply失败的候选，不消费unknown）；本轮按原合同保留旧输入栅栏，不擅加清除/重试API。完整owner/generation生命周期、E装配消费者及Linux/nsjail等原未完范围继续分别登记，不能由四案宣布整个P0-07/13/14或D阶段1完成。

### P0-30实际owner证据

MC-03：`ExecutionWorldBundle.backgroundTasks`目前是具体`BackgroundTaskRuntime`类型，不能把类型存在当成边界已中立。实际调用及owner如下：

| 位置/符号 | 所需能力、状态与副作用owner |
|---|---|
| `src/cli/ProjectExecutionWorldBundle.ts:86` → `createBuiltinRegistry` → `src/tool/builtin/taskTools.ts` | 消费既有`BackgroundTaskPort` start/list/get/getOutput/wait/stop；工具不持有或重建任务状态机 |
| `src/cli/ProjectSessionRuntimeBundle.ts:675` → backgroundTaskCompletionEvents | 订阅completion（独立subscription disposer）；任务终态仍由BackgroundTaskRuntime产生，不是消息owner |
| `src/cli/ProjectRuntimeRegistry.ts:1507–1534` | get/stop/list运维消费；不另造任务副本权威 |
| `src/tool/execution-world/ExecutionWorldBundle.ts` | createNode创建runtime；world清理拥有dispose，native detached owner负责OS exit；本轮fence不接管runtime entries/输出/持久快照算法 |
| `src/sandbox/nsjail/NsjailBackgroundTasks.ts` | 将可信session/binding/generation固定到task访问；owners映射是执行绑定访问索引，不是任务状态机；richer subscription及owner清理仍需在E公共方案统一表达 |
| `src/task/runtime/BackgroundTaskPort.ts`、`BackgroundTaskCompletionEvents.ts` | 已有consumer task Port和独立completion能力，dispose/process ownership明确不在task工具Port |

交接建议：E公共装配表达task control、completion source、lifecycle owner三种现有能力；本轮不先改公开backgroundTasks字段或创建新任务执行器。当前未发现任务状态双写的条款冲突；E公共writer已确认，具体类暴露的边界调整待其结构消费和双方验证，不能据此判MC-03已关闭。

MC-05：字段的实际构造、写入、投影、失效/释放已核对：

| 字段/生命周期 | 实际owner与消费者 |
|---|---|
| 构造 | `HostToolCheckpoint.ts:20–27`持有本次Host sidecar turn的readFileState/writeSnapshots Map；constructor经projection解析复制seed，snapshot也复制；不是ContextStore/Transcript权威记录 |
| 工具消费 | `sidecarToolContext.ts:142–144`注入同一Host checkpoint maps；`ToolRuntime.ts:53–59`仅无executeTool的nested执行懒建/共享当前context maps，不为正常Host链建立另一持久store |
| readFileState写入 | `readFile.ts:174`懒建，228/307/367/409/451/514写各格式/range阅读缓存；`seedReadState.ts:73`在真实路径/文件检查后seed；用于mtime/range阅读缓存，不证明工具结果/提交已持久化 |
| writeSnapshots写入 | `readFile.ts:458/521`及seedReadState:77记录读到的可写快照；writeFile:178/editFile:219/editNotebook:308在实际写成功后更新；`writeSnapshots.ts:11–32`是get/set helper，mtime/content摘要是文件新鲜度，不是transcript权威 |
| 失效与新鲜度 | writeFile:177/editFile:218/editNotebook:307调用`invalidateReadFileState`按absolutePath前缀删除旧阅读缓存；`validateWriteSnapshotFresh`用实际fs stat及必要read核验外部改变；没有进程级watch全局失效，不能外推跨进程一致性 |
| 投影与fork | `seedStateProjection.ts:22–42/48–92`序列化/验证重建Map，来源是Host checkpoint；`contextInheritance.ts:30/35`创建新checkpoint复制父Map，`SubAgentSession.ts:182–183`接父来源，不共享跨子代理可变Map |
| 释放 | Map随原HostToolCheckpoint/context scope失去引用而释放，当前无独立全局registry/显式dispose；wire seed是兼容投影，不是sidecar第二文件状态。跨轮恢复来源由原Host持久流程负责，不能据此声称缓存历史持久化或新建恢复规则 |

结论：本轮补齐实际owner/consumer/写点/失效证据，没有发现需要D自行裁决的双权威冲突。缓存算法/通用实体归因P0-32未启动；MC-05正式裁决入口仍由协调者维护，D只交付此证据。


### Catch日志逐文件实施前登记

事件等价处理登记：apps/desktop/src/updateDownload.ts response.error→gate.destroy、updates error→recover、main端口探测；D现有NodeCodeRuntimePort输出截断fallback、DetachedShellPort/commandRunner/taskkill吞错，以及SessionEgressProxy响应/连接error与内嵌guest launcher error事件，均补同通道日志，保持原destroy/reject/resolve/exit顺序。单纯错误事件转交也明确留操作记录，不依赖消费者最终日志。

shell/NSIS补充登记：resources/rpm-after-remove.sh apparmor_parser remove的`|| true`清理吞错改为stderr warn且仍返回成功；resources/installer-payload.nsh PilotDeckCheckUninstall已有MessageBox/退出但无log，增加DetailPrint固定错误操作，不改条件/退出码。

非JS/TS生产登记：apps/desktop/resources/installer/InstallPayload.cs:145/191/201/295/300/308/326属于D桌面安装runtime，补retry终止、commit失败、rollback失败、取消与install-error.log写失败诊断；复用Console.Error/原Status与console输出，不改异常/retry/rollback/退出码。新增LogCatch仅输出操作、级别和异常类型，console失败防递归catch明确保留原错。桌面resources的NSIS/sh及scripts的ps1/sh无try/catch；shell错误分支复核独立于JS AST。

第二轮等价吞错登记：src/lsp/runtime/LspService.ts dispose、src/mcp/runtime/SessionMcpRuntimeRegistry.ts disposeEntries、src/sandbox/SessionExecutionProvider.ts registry.dispose、src/tool/builtin/grep.ts sortFilesByModifiedTime allSettled降级，以及既登记文件allSettled错误聚合分支；均补原通道日志后保留原reason/排序默认值/聚合语义。ConcurrentToolScheduler allSettled为已捕获任务的finally排空，不是新错误权威，本轮不改既有B owner scheduler。

补充实施登记：src/sandbox/SessionExecutionProviderHost.ts createSession rejection及pending清理、src/tool/execution-world/NodeExecutionWorkspacePort.ts cleanup rejection、ExecutionWorldBundle/NsjailProvider/elicitation pending rejection清理、McpClient withTimeout rejection转交、NodeCodeRuntimePort输出收集rejection均属于D现有writer。桌面生产脚本新增本地console适配apps/desktop/scripts/catch-logging.cjs；build-runtime.mjs:133/402（sqlite探测/目录探测）、set-ci-version.mjs:61（git fallback）、detect-release.mjs:14（非合法tag过滤）、after-pack.cjs:42/92（symlink降级/签名探测）；rebuild-icon.mjs:176、prepare-windows-installer.cjs:77已有console.error复用。NsjailFsPort内嵌worker stat ENOENT与最终协议错误额外记stderr。测试loader file-picker.test.mjs只增加新本地日志依赖解析，不改变断言。

D独占桌面本地适配新增 apps/desktop/src/catchLogging.ts；无Node导入，console失败不可递归，不覆盖原错。以下65文件/211处为实施前位置基线，不是最终总量；其中桌面既有console/reportError路径已去掉机械重复插入，保持原记录。生产脚本、等价rejection、非JS/TS及最终核对结果另见补充登记和收尾记录，不含fixture/test/generated runtime。

| 文件 | 本次原行catch/Promise.catch位置 | 原行为及日志 | 状态 |
|---|---|---|---|
| src/tool/builtin/agent.ts | 406, 487 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/bash/commandRunner.ts | 65, 67, 69, 136, 147 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/bash.ts | 142 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/editFile.ts | 109 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/editNotebook.ts | 173, 347, 362 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/executeCode.ts | 499, 588 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/filesystem/fileTypeSafety.ts | 175 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/filesystem/pathSafety.ts | 126, 140 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/filesystem/readNotebook.ts | 27, 43 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/filesystem/readTextFile.ts | 9 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/filesystem/ripgrep.ts | 47, 101 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/filesystem/ripgrepFiles.ts | 135 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/filesystem/syntaxDiagnostics.ts | 92, 135, 152, 259, 423, 463 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/filesystem/writeSnapshots.ts | 53, 106 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/getCurrentTime.ts | 58 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/goal.ts | 71, 104 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/planFile.ts | 77 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/readFile.ts | 690, 753, 763, 782, 857 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/sendAttachment.ts | 167 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/web/preapprovedHosts.ts | 204 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/web/urlValidation.ts | 18, 60 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/webFetch.ts | 304, 423 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/webSearch.ts | 326, 359, 435, 452, 524, 541, 641, 658, 724, 772, 789 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/builtin/writeFile.ts | 134 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/dialog/FormDialogSchema.ts | 158, 178, 263, 419, 646 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/execution/ToolRuntime.ts | 228, 299, 312, 427, 488, 594 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/execution-world/DetachedShellPort.ts | 61, 100, 138, 144, 153, 159 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/execution-world/ExecutionWorldBundle.ts | 119 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/execution-world/NodeCodeRuntimePort.ts | 63, 74, 93, 213, 219, 220 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/execution-world/NodeFsPort.ts | 43, 72, 86, 162 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/execution-world/NodeSandboxPort.ts | 85, 104 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/execution-world/SandboxedCodeRuntimePort.ts | 32 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/execution-world/SandboxedFsPort.ts | 87, 100 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/execution-world/SubprocessPort.ts | 66, 85, 87, 126, 133 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/registry/filterAvailableTools.ts | 67 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/registry/registerExtensionToolContributions.ts | 37, 83, 125 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/tool/userInteractionConstraints.ts | 16 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/sandbox/SessionExecutionLease.ts | 52 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/sandbox/SessionExecutionStorage.ts | 19 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/sandbox/SessionExecutionTracking.ts | 102 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/sandbox/egress/SessionEgressProxy.ts | 106, 176, 184, 210, 233 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/sandbox/nsjail/NsjailBackgroundTasks.ts | 52 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/sandbox/nsjail/NsjailCgroupLease.ts | 31, 40, 57, 61 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/sandbox/nsjail/NsjailFsPort.ts | 86, 90 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/sandbox/nsjail/NsjailProvider.ts | 90, 122, 176, 311, 335, 377, 395, 511, 514, 556, 584, 590, 687, 703 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/sandbox/nsjail/NsjailSessionPorts.ts | 20 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/permission/decision/PermissionRuntime.ts | 412 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/permission/settings.ts | 47 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/mcp/client/McpClient.ts | 111, 136, 274, 333, 339, 352, 364, 375 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/mcp/config/loadMcpServerConfig.ts | 47 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/mcp/runtime/McpRuntime.ts | 67, 123 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/mcp/runtime/PluginToToolBridge.ts | 99, 205 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/mcp/runtime/ProjectMcpRuntimeProvider.ts | 102, 104, 156 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/mcp/runtime/projectMcpSpec.ts | 14 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/lsp/provider/NodeStdioLspProvider.ts | 189, 219, 233, 234, 253, 262, 268, 324, 340, 342, 447 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| src/network/fetch.ts | 82, 88, 123 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| apps/desktop/src/desktopLifecycle.ts | 34, 45, 50, 83 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| apps/desktop/src/desktopTray.ts | 19, 46 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已有覆盖，复用console/reportError，无新增重复记录 |
| apps/desktop/src/filePicker.ts | 53 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| apps/desktop/src/linuxCaptionPopup.ts | 76, 83 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已有覆盖，复用console/reportError，无新增重复记录 |
| apps/desktop/src/main.ts | 218, 221, 331, 333, 345, 364, 410, 417, 497, 498, 587, 639, 673, 694, 792, 839, 914, 956, 994, 1001, 1037, 1043, 1073, 1120, 1224, 1239, 1241, 1284 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| apps/desktop/src/preloadChrome.ts | 74 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已有覆盖，复用console/reportError，无新增重复记录 |
| apps/desktop/src/rendererRecovery.ts | 38, 42 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| apps/desktop/src/updates.ts | 108, 114, 126, 174, 186, 201 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |
| apps/desktop/src/windowsCaptionMenu.ts | 100 | 原重抛/降级/清理不改；逐入口现有日志复用或补logCatch，探测/取消debug、异常warn | 已补齐；原日志路径复用 |

### Catch日志收尾记录（2026-10-19）

D授权实现已补齐并完成当前macOS定向验证；Windows C#编译/执行、真实Linux/nsjail验收仍未覆盖，不能据此宣布全仓或阶段1完成。checkout仍为standalone_alpha1_clean_1009 / 44440c9fd23eacc73d0826e662f746bd28da5aa1，get_goal实返null，无重建goal、commit、push或部署。

最终盘点166个生产TS文件：tool103、sandbox14、permission6、mcp15、lsp5、network1、desktop/src22。AST为162个CatchClause + 52个Promise.catch（含3个日志helper防递归catch），另12个双参数then rejection均已逐条查 handler。非内联updates.failure已补warn/取消debug；桌面reportError在main wiring走既有console.error，reportGatewayError/RuntimeManager.log及preloadChrome/linuxCaptionPopup既有console记录复用，不加同层重复日志。catch名称中的catchNNN是实施前位置标识，当前行号随新增代码移动，不表示动态行号。

| 补充生产文件/路径 | 原行为与最终日志 | 状态 |
|---|---|---|
| SessionExecutionProviderHost.ts createSession/settlePending/dispose | 保留原reason、active key释放、late handle dispose及AggregateError；create warn，pending清理debug，dispose warn；携原sessionKey/generation/providerId | 已补齐，生命周期11项通过 |
| SessionExecutionTracking.ts observe | 保留result_unknown和原Error；warn携原operationId/sessionKey/providerId/generation。实体专用sink拒绝普通diagnostic，故使用caller observation/stderr，避免给entity store插入无效记录 | 专项测试验证日志与原operation一致、history仍process_local |
| NodeExecutionWorkspacePort.ts cleanup/drainWrite | 清理失败warn后恢复原状态/重抛；写排空rejection warn，仍继续原rm | 已补齐，真实写排空测试通过 |
| ExecutionWorldBundle.ts / PilotDeckElicitationChannel.ts / NsjailProvider.ts pending rejection | 保持原Promise、delete/cleanup与排空顺序；warn记录，取消按debug | 已补齐 |
| LspService.ts / SessionMcpRuntimeRegistry.ts / SessionExecutionProvider.ts / ProjectMcpRuntimeProvider.ts allSettled聚合 | 每个rejected reason warn后保留原单错对象或AggregateError | 已补齐，定向LSP/MCP通过 |
| grep.ts sortFilesByModifiedTime | stat失败warn，原mtime=0排序fallback不改 | 已补齐，strict编译通过 |
| NodeCodeRuntimePort.ts / commandRunner.ts / DetachedShellPort.ts / SubprocessPort.ts error事件 | 原reject/onError/部分stdout fallback/进程清理不改；探测、EPIPE/取消debug，异常输出/清理warn | 已补齐，定向子进程测试通过 |
| SessionEgressProxy.ts / GUEST_PROXY_LAUNCHER | 原destroy/controller.error/reject/127退出不改；host logger及guest stderr固定操作warn | 已补齐，本地egress通过；真实nsjail跳过 |
| updateDownload.ts / updates.ts / main.ts事件 | 更新流error保留gate.destroy；仅native安装错误事件单独warn，其余check/download拒绝走原failure日志；端口探测debug、fallback失败warn | 已补齐，desktop tsc通过 |
| apps/desktop/scripts/after-pack.cjs:43/94 | symlink降级warn；签名探测debug，原删除/fallback不改 | 已补齐，node --check通过 |
| build-runtime.mjs:134/403 | 内嵌sqlite rejection debug后退出3；目录ENOENT/ENOTDIR探测debug、其他warn后[] | 已补齐，node --check通过 |
| detect-release.mjs:15 / set-ci-version.mjs:62 | tag过滤debug后[]；git失败warn后空commit | 已补齐，原脚本测试通过 |
| rebuild-icon.mjs:176 / prepare-windows-installer.cjs:77 | 已有console.error及原exit/exitCode | 已有覆盖，未新增重复日志 |
| src/tool/catchLogging.ts / desktop/src/catchLogging.ts / scripts/catch-logging.cjs | 原RuntimeObservation/console/stderr适配，未新增sink/配置；仅name/code/throw类型。日志错误不替换业务错；fd2或console完全不可用的末级catch明确不递归 | 已覆盖防递归，专项测试通过 |
| NsjailFsPort.ts内嵌WORKER | stat ENOENT debug；最终request失败warn；stdout原JSON协议不变，日志fd2，fd2失败明确不递归 | host worker执行测试通过；不冒充nsjail运行 |
| InstallPayload.cs:151/201/212/307/313/321/339 | retry终止warn、commit warn、rollback error、取消debug、错误文件失败warn；既有最终错误与临时文件记录复用；Console不可用防递归 | 已补齐；本机无dotnet/mono/mcs/csc，Windows编译/运行未验证 |
| resources/rpm-after-remove.sh / installer-payload.nsh | AppArmor吞错stderr warn仍成功；旧版uninstall失败DetailPrint后原弹窗/退出码 | 已补齐；RPM失败注入验证stderr及成功退出，NSIS原生编译未验证 |

明确无catch语法的已盘点子目录：src/tool/audit、src/tool/protocol、src/tool/scheduler、src/permission/policy、src/permission/protocol、src/mcp/protocol、src/lsp/protocol及各barrel。tool/elicitation、lsp/runtime虽无catch语法，其then/allSettled等价路径已经补齐，不能列作无处理路径。ConcurrentToolScheduler为既有B writer，原finally allSettled只是已捕获任务排空，D未改写。

桌面20个生产JS脚本均node --check通过；无catch的脚本为check-linux-build-host、check-windows-build-host、create-release-manifest、download-git-bash、download-node、download-playwright-browsers、download-sources、normalize-linux-rpm-artifact、normalize-linux-x64-artifact、rebuild-tray-icon、release-version、retry-release-build、windows-architecture。desktop/runtime仅package/lock；实际导入ui/server/utils/processTree.js归C，不把生成runtime/vendor/依赖列作D源码。scripts/verify-*、*.test.*、fixtures、installer-transaction-tests.cs为验证代码；新增测试仅D-catch-logging.spec.ts、D-catch-logging.test.mjs及两个原测试loader/脚本复制依赖的必要适配。resources的3个NSIS、2个shell和scripts的PS1/shell均已检查，AppArmor吞错与NSIS卸载失败记录见上，不默默排除非JS生产路径。

等级复核：取消码/AbortError debug；ENOENT/ENOTDIR/EEXIST不作全局降级，只在具体缺失探测/幂等创建路径显式指定。异常fallback/cleanup warn，C# rollback error；JSON/正则格式合法性探测debug。原错误不dump message/stack/请求/凭据；原返回payload内既有error文本未改。ToolRuntime携原call.id/toolName/session/turn，McpClient携原serverId，LSP请求携原requestId/method，网络携method/attempt。

验证（全部Node22 v22.23.3、无shared dist）：

- `node --import tsx --test --test-timeout=20000 tests/tool/D-catch-logging.spec.ts tests/network/fetch.spec.ts tests/tool/fs-port.spec.ts tests/tool/code-runtime-port.spec.ts tests/mcp/project-mcp-runtime-provider.spec.ts` 最终24/24通过；7项新增日志专项覆盖真实网络失败/取消/JSON原因、FS新建、关联字段、无scope stderr且无stdout、日志sink/getter失败不替换原错、内嵌worker JSON协议、provider原operation与实体store不受污染。
- `node --import tsx --test tests/tool/D-phase1-execution-lifecycle.spec.ts` 11/11通过；真实文件effect+取消+post/audit失败按名称只跑1项通过，原raw success与落盘内容保持。未重跑既有全部26/8。
- subprocess-port、bash-command-runner、session-egress、node-stdio-provider、lsp-service、session-mcp-runtime-registry共14pass/0fail/1skip（真实Linux/nsjail未启用）。
- 桌面file-picker、desktop-lifecycle、detect-release、set-ci-version共43/43通过；新增D-catch-logging最终4/4通过（logger失败、更新fallback单记录、filePicker清理失败保持赋值/解绑、RPM吞错stderr）；rpm-scriptlets+workflow-boundaries 7/7通过。分轮结果不重复累加。
- D全部六目录TS入口+新测试strict noEmit exit0；desktop tsconfig --noEmit exit0。此前C providerCredentialScope.ts:15错误已在同checkout消失，最终编译不再阻断。
- 原session-execution-entities.spec.ts额外尝试因缺packages/sdk/src/entities.js模块加载失败，没有执行其测试；不改E SDK文件、不算通过。D新增provider日志测试验证本次相关原对象/operation/history语义，但不替代其真实WS/SDK验收。
- D范围git diff --check exit0；20个生产脚本node --check exit0；shell sh -n结果见最后复验。所有测试/编译进程结束，无commit/push/deploy。
- shell `sh -n apps/desktop/resources/rpm-after-remove.sh apps/desktop/resources/rpm-posttrans.sh` exit0。最终分级精化将进程kill失败仅ESRCH记debug，其他warn；realpath/目录探测仅ENOENT/ENOTDIR记debug，其他warn；checker缺可执行文件ENOENT debug，其他运行异常warn，避免把EPERM等异常伪装成正常探测。
- 上述分级精化后日志专项+code-runtime复验11/11通过，scoped diff-check再次exit0；不与前述轮次重复累计。

### 持续推进后的D具体兼容交接（2026-10-19）

本轮修改前登记：仅本文件由D写入，来源为P0-10/13/30及既有MC-03/05条目；生产/测试文件只读消费。没有阶段2新writer；P0-32未实施。以下替代前文“E公共实现尚未交付”的当前状态描述，历史时点记录保留。

**E装配已交部分及尚缺边**

当前`src/composition/moduleAssembly.ts`已存在。`ProjectRuntimeResourcesBundle.stage`先校验所选provider identity/version/methods；`createSessionExecution`先probe，按原session/generation构造装配记录，再acquire原lease；marker发布失败释放原lease并保留原错误。`sessionExecutionAssemblyRecords`如实声明可选fork/delete、只纳入probe值为true的能力、区分provider OS effects与host lease，并明确观测不代表收据或Linux认证。故不再将以上实现整体列为等待E交付。

当前限制也明确：provider实例由调用方已构造，记录不认证其内部创建前检查；native `ProjectExecutionWorldBundle.stage`仍直接调用world factory；session记录的`requiredCapabilities`/`safetyCapabilities`为空。`SessionIsolationPolicy`现有字段是network及资源限额，没有通用隔离能力要求字段，不能从network=deny或provider.id猜出完整安全要求。因此本轮不能把“报告能力”升级为“已验证选中profile的安全门禁”。

最小复验已执行：Node22下按`--test-name-pattern='^execution assembly'`只运行`tests/cli/model-provider-runtime-lifecycle.spec.ts`已有两项，2/2通过、exit0。断言分别覆盖非法provider在项目资源factory前拒绝、报告能力与optional默认值；测试本身明确断言safetyCapabilities为空，不能认证缺失安全能力已被拒绝。没有改测试或重复原大批次。

**MC-03可直接裁决的选择**

推荐保留`backgroundTasks`字段及运行时对象，在`src/tool/execution-world/ExecutionWorldBundle.ts`声明结构能力，替代具体类类型：

```ts
type ExecutionWorldBackgroundTasks = BackgroundTaskPort & {
  subscribeCompletionEvents(handler: BackgroundTaskCompletionHandler): BackgroundTaskCompletionSubscription;
  dispose(): Promise<void>;
};
```

控制方法复用现有`src/task/runtime/BackgroundTaskPort.ts`，completion handler/subscription复用`BackgroundTaskCompletionEvents.ts`；不从具体class Pick私有状态。`dispose`仍仅world owner调用；completion只描述实时事件，不保证持久重放。已有`BackgroundTaskRuntime`结构满足，新provider不必继承其私有实现。`createExecutionWorldBundle`原fence、owner drain和native runtime构造保留。`bindNsjailBackgroundTasks`入参/返回及其Parameters引用跟随结构能力；原trusted binding/generation与owners访问索引保持，不新增任务状态。

另一选择是拆成`backgroundTasks`控制、独立completion字段和私有lifecycle owner，隔离更强，但需迁移`ProjectSessionRuntimeBundle`与world parts/factory和现有注入夹具。当前推荐前一选择，以较小兼容改动去除具体class依赖；若协调要求强制隐藏dispose，则采用后一选择并明确consumer迁移，不能声称二者等价。

建议唯一writer分配：D写上述`ExecutionWorldBundle.ts`、`src/sandbox/nsjail/NsjailBackgroundTasks.ts`及D专属结构provider测试；E保有`ProjectExecutionWorldBundle.ts`、`ProjectSessionRuntimeBundle.ts`、`ProjectRuntimeRegistry.ts`与公共装配记录/consumer测试。当前这些是准确实施方案，尚未按新边界改生产代码。最小验收为非class结构provider通过类型/装配；task control、completion取消订阅、world重复dispose及已接纳wait排空；nsjail旧generation拒绝及completion不越绑定。仅复用受影响已有测试加缺少的结构provider用例，不重跑全组。

**安全能力门禁的具体兼容方案**

建议E在原可信host装配options增加可选`requiredSessionExecutionCapabilities?: readonly string[]`，由已选择profile/宿主明确给出，不接受模型或业务payload生成。将这些要求映射到现有`ModuleAssemblyRecord.safetyCapabilities`，在probe后且lease.acquire前验证；缺失/false明确provider_unavailable，禁止native fallback。旧caller缺省为空保持旧行为且不认证强隔离；实际要求值须协调依既有profile或规范确定，D不能擅造要求。D提供probe事实及既有nsjail未探测时无capabilities的反例，E唯一writer仍为原`ProjectRuntimeResourcesBundle.ts`及其准确host option转发点/专属测试；转发文件由协调锁定后实施。复验只需true可接纳、false/缺失拒绝且createSession零次、旧无要求行为及取消/原lease排空不回归。此为P0-10/13原缺口方案，不是新wire或安全规范。

**MC-05建议结论与后续门禁**

建议协调按本文件既有逐写点证据确认：readFileState为原HostToolCheckpoint/context作用域的文件阅读缓存，writeSnapshots为同作用域写入新鲜度快照；工具域维护实际内容与失效，原Host负责seed projection及scope，Transcript/ContextStore保留原权威。现有scope释放及fs新鲜度核验如实保留，不增加全局watcher/store/dispose或冒充跨进程一致性。该owner核对可由协调记录结论，无需D为此改缓存算法。P0-32产物归因/辅助存储及跨轮恢复证明继续由后续执行表分配，不能用本结论关闭其实现。

本轮有界交接已实际完成；D阶段1整体仍未验收。原Linux当前dirty源码、delegated cgroup、规范原件、冻结旧peer及Windows原生编译缺证保持，不重跑无条件变化的环境探针。日志已交付不替代原P0任务。无生产/测试修改、shared dist、commit/push/deploy或跨聊发送。

有界交接目标实际update_goal(complete)成功，updatedAt=1792415658；tokensUsed=40875、timeUsedSeconds=166，无预算。仅上述交接objective完成，不把原D阶段1、全项目日志或阶段2–5标为完成。文档空白检查无诊断；本文件尚为untracked，另用`git diff --no-index --check /dev/null`检查，exit1表示存在新增内容，不是检查失败诊断。

### MC-03获批实施前登记（21:14总表）

实际get_goal为null，按当前授权create_goal成功、active、无预算；objective仅实施本次结构能力替换及指定定向验证/签名交接，不代替整个D阶段1。唯一生产writer为`src/tool/execution-world/ExecutionWorldBundle.ts`、`src/sandbox/nsjail/NsjailBackgroundTasks.ts`；新增专属`tests/tool/D-phase1-background-task-port.spec.ts`，既有D专属生命周期测试中waitFor便利调用改用原Port.wait，避免把class测试便利方法当consumer合同。E的CLI consumer不写。保留对象、字段、fence及world owner dispose；来源P0-10/13/30、MC-03，验证限定非class、订阅解除、重复dispose、在途wait与旧generation，不等待安全profile或Linux环境。

### MC-03实际交付与E签名交接

两处生产文件已按21:14批准实施，仅改变结构类型/类型导入，原任务对象、状态、访问索引、fence、provider创建和world dispose算法未改。`ExecutionWorldBundle.ts`直接导出：

```ts
export type ExecutionWorldBackgroundTasks = BackgroundTaskPort & {
  subscribeCompletionEvents(handler: BackgroundTaskCompletionHandler): BackgroundTaskCompletionSubscription;
  dispose(): Promise<void>;
};
```

`ExecutionWorldBundle.backgroundTasks: ExecutionWorldBackgroundTasks`；`bindNsjailBackgroundTasks(runtime: ExecutionWorldBackgroundTasks, binding: TrustedSessionBinding, assertActive: () => void): ExecutionWorldBackgroundTasks`。StartTaskSpec取自原BackgroundTaskPort；list/wait/stop参数均引用结构能力。completion类型取自原BackgroundTaskCompletionEvents，不新增订阅协议。dispose仅供world composition owner使用，不交工具consumer调用；该约束是原所有权合同，并非类型层私有化。原BackgroundTaskRuntime继续作为native默认实现。未改barrel，E若需显式引用新类型可从该原文件type import，不要求新入口。

E既有CLI三处只读核对仍消费控制/订阅形状，无需D改E文件：ProjectExecutionWorldBundle把对象交task tools；ProjectSessionRuntimeBundle交completion source；ProjectRuntimeRegistry只get/stop/list。类特有waitFor不是结构合同，D专属生命周期用例已改为wait及result.task；其他owner测试如需显式类型适配应消费原Port.wait，不能为测试便利把waitFor加回合同。

验证均Node22，进程已结束：新增D-phase1-background-task-port两项2/2通过，普通对象无需class/private状态；覆盖原task对象返回、订阅重复解除、world两次dispose同Promise且provider仅一次清理、provider清理已完成仍等待先接纳wait、关闭后新wait/订阅拒绝。nsjail绑定覆盖start内同步completion延期、固定可信session、foreign task及新generation看不到旧task、旧generation在途wait返回前拒绝、旧start/get/通知拒绝，未调用task consumer dispose。

原D-phase1-execution-lifecycle按名称仅跑“world shutdown settles an outstanding background waiter”1/1通过；其stderr已有kill路径EPERM诊断，故仅报告本地wait/关闭断言，不据此认证OS隔离或Linux。strict noEmit入口为两份D测试，首次发现Nsjail stop的Parameters残留具体类，已修正后exit0。生产两文件diff-check exit0；新增文档/测试另以no-index check核对，无空白诊断。不重跑无关测试/环境，不修改E CLI、安全profile或阶段2实现，不commit/push/deploy。

本次MC-03有界实施goal实际update_goal(complete)成功，updatedAt=1792415878，tokensUsed=25116、timeUsedSeconds=143，无预算。仅本次获批结构实现/定向验证/签名交接完成；正式MC-03总表核对、E consumer验证及整个D阶段1验收仍按原owner推进。

### 2026-10-20 05:44新增日志范围差集核对

来源为总表05:44及catch-logging.md。本轮实际get_goal为null，按授权create_goal成功、active、无预算，objective仅全项目生产根目录/运行脚本/非JS异常处理及A–E清单差集核对。生产源码全部只读；本文件D唯一写入，另有`/tmp/pilotdeck-D-log-scope-audit-20261020.mjs`临时只读AST探针，无shared dist/锁/依赖/部署改动。下列是当前指定worktree源码事实，不能用此前组完成声明覆盖这些残留；其他组仍在更新，行号为本轮读取位置，接管前按符号定位。

方法：读取根package.json、Dockerfile、desktop打包入口、ui package和A–E日志清单；`rg --files --hidden`枚举根目录与源码扩展，TypeScript AST列CatchClause、Promise.catch、then第二参数，回调非内联另查真实目标；跳过嵌套函数/catch，避免用内层日志认证外层。第一轮1915个JS/TS候选含生成lib/验收脚本，**不是最终生产文件数/覆盖认证**。关键词探针只作候选筛选；人工确认重抛、errors.push、业务状态/diagnostic对象、可选telemetry/observer回调和上层catch均不能代替本路径日志；明确底层防递归例外另列。Python用标准AST枚举ExceptHandler，shell/PowerShell/C#/NSIS/HTML与嵌入字符串另查。未运行应用/技能/安装器，不发送模型请求，不重复旧green/环境探针。

**默认表外的生产范围**

| 路径 | 实际异常处理/遗漏 | 建议唯一owner及依据 |
|---|---|---|
| `src/goal/runtime/NativeGoalRuntime.ts:115–116 enqueueMutation` | then(operation,operation)为同业务队列恢复；随后run.then第二参数`() => undefined`无日志，吞掉sentinel rejection | 建议A（goal状态持久/队列）；需协调补默认表，不自行写 |
| `src/runtime`、`src/interaction`、`src/plan-todo`、`src/status` | 本轮逐文件无catch/Promise.catch/then rejection；连同goal共23个TS源文件。无catch不等于默认owner已登记 | runtime建议E（CLI/update边），interaction建议D（交互策略），plan-todo/goal建议A（状态owner），status建议B（loop状态）；由协调锁定 |
| `scripts/dev-launcher.mjs:64 readYamlPortConfig` | YAML/read失败返回{}无日志；175顶层console.error只覆盖main拒绝，不能覆盖64降级 | 建议E（原启动/CLI装配） |
| `scripts/write-web-build-metadata.mjs:17` | git读取失败静默保留metadata默认值；根与ui的postbuild实际调用 | 建议E（构建入口）；不写生成web-build.json |
| `scripts/install-asr.mjs:42/54/69/92/138/141/151/160/162` | 配置解析/可选读取、stat false、下载临时文件与runtime staging/destination清理静默；138包装重抛、160仅errors.push并换下载源无本层日志；208既有fail输出另复用 | 建议E（funasr插件安装入口）；根install:asr显式使用，非测试 |
| `scripts/prepare-staffdeck-bindings.mjs:44` | URL解析后required抛业务错误，无本层日志 | 建议E（组合装配） |
| `scripts/compose-limited-staffdeck-profile.mjs:63/70` | manifest获取重抛、JSON解析handled-below均无本层日志 | 建议E；profile生成是实际启动工具，不因同目录有test排除 |
| `scripts/run-minimum-staffdeck-startup.mjs:19/49/77/119/135/136/186` | 路径/授权receipt冲突、bootstrap/auth token/Gateway准入包装重抛；136 JSON失败null，186保留旧receipt吞错 | 建议E（启动装配）；183顶层报告不认证内部fallback |
| `scripts/session-sandbox-rootfs.mjs:9/49/61` | ENOENT探测与失败staging清理/重抛无本层日志 | 建议D但**当前根scripts不在原D默认授权**，交协调先分配，未借sandbox名直接写 |
| `products/pilotdeck-staffdeck-sop/scripts/export-composition.mjs:101/254/322/512/526` | URL解析、缺目录、复制缺来源、代理来源解析fallback/重抛均无日志；500模板healthcheck Promise.catch直接exit1也未记日志 | 建议E（根export:staffdeck-sop生产命令）；模板源码应修，导出产物不直接改 |
| `ui/scripts/fix-node-pty.js:33/77` | require.resolve失败fallback无日志；77只在非ENOENT记warn，ENOENT路径静默。86console.error已覆盖最终拒绝但不覆盖上述路径 | C，ui postinstall与Docker安装实际执行；C原清单仅src/server/shared/public/vite未覆盖此脚本 |

`scripts/check-node-runtime.mjs:62`沿fail函数实际console.error/exit，`scripts/update-web.mjs:14`已有console.error；`scripts/update.sh`只是exec update-web，`docker-entrypoint.sh`为set-e及显式错误/exec，无本轮同类吞错遗漏。generate-frontend-modules/frontend-profile及product profile renderer本轮未发现catch/then拒绝，保留生产范围但不强加日志。

**根安装器及非JS随包代码**

| 路径/位置 | 已确认遗漏/已有覆盖 | 建议owner |
|---|---|---|
| `install.ps1:320 Test-PortFree`、`:523`生成启动脚本 | 两处catch返回false无日志；153与461已有Write-Step失败记录，不重复补。53嵌入sqlite import第二拒绝回调直接exit1且重定向输出 | 建议E（根安装/启动）；生成脚本模板须一并覆盖 |
| `install.ps1:173/176/178/179/276/278/281/282/379` | Remove-Item/Stop-Process的SilentlyContinue清理路径未记录错误，不能和Get-Command正常探测一概排除 | 建议E；仍需在唯一writer实施时区分正常缺失与异常清理 |
| `install.sh:191`、`:760`、`:1319/1321` | 配置备份、xcode启动、fnm/nvm use失败均重定向且`|| true`；`:387/1333`嵌入sqlite import拒绝直接exit且重定向。349/351/376/484/882/1282/1284/1291是同类正常能力/版本探测，仍需明确debug路径 | 建议E；脚本本身是用户安装入口，不是生成物 |
| `skills/pptx/scripts/lib/delivery.mjs:72`、`convert.mjs:95` | 临时文件清理Promise.catch空body | 建议E统筹bundled skill，需协调分配 |
| 同目录`paths.mjs:69`、`render.mjs:33/52/88`、`ooxml.mjs:81/147/413` | Promise拒绝返回false/[]、解码fallback、无日志包装重抛 | 同上；PPTX CLI自身最终错误响应不替代分层日志 |
| `skills/spreadsheets/scripts/spreadsheet_cli.mjs:129/224/234/257/332/463/710/786/1425` | 文件探测、替换回滚、ZIP/XML降级、编码fallback、缺converter与recalc fallback没有本层日志；1372起为commandSelfTest，1496以后故障注入catch不计生产缺口 | 建议E统筹skill，或明确交C文档工具writer；不凭扩展名排除 |
| `skills/docx/scripts/docxlib/delivery.py:27/72`、`core.py:58/145`、`annotations.py:78/171/228`、`common.py:65/67/183/368/382/418/452/468/481`、`render.py:236` | Python except返回false/默认值、路径/格式包装重抛、timeout转换；无本层stderr/logging调用。DOCX顶层CLI JSON响应不是这些路径的日志 | 建议E统筹bundled skill唯一writer |
| `skills/pdf/scripts/pdf_cli.py:61/97/117/211/243` | samefile不存在fallback、codec/工具失败转换等except无本层日志；729最终emit响应不替代内部日志 | 同上 |
| `skills/meeting-recorder-assistant/scripts/action_extractor.py:24`、`meeting_minutes.py:67`、`meeting_recorder.py:121/127/158/163` | except返回空结构/文本或识别fallback；53/82既有print另行复用，不重复计遗漏 | 同上；SKILL.md实际引用scripts，非只读示例 |
| `skills/skill-creator/scripts/run_eval.py:125`、`quick_validate.py:38`、`aggregate_benchmark.py:92/97/146` | JSON/YAML/OSError转continue/返回值无日志；quick_validate返回错误文本不是独立日志 | 同上；随包技能工具执行路径，不能因功能是eval便整体当仓库测试排除 |
| `skills/skill-creator/eval-viewer/generate_review.py:97/111/135/157/168/180/191/203/231/299/303/340/372/428/444`、`viewer.html:671/852/1018/1050` | Python except默认/跳过、HTTP viewer反馈/clipboard fallback缺本层日志；305/465既有print另复用 | 同上；HTML内联脚本须纳入，不只扫外部JS |
| `skills/frontend-slides/scripts/export-pdf.sh:178` | shell内嵌Node HTTP read失败只404，不记日志 | 同上；shell中的JS字符串不能被普通TS AST自动覆盖 |
| `skills/frontend-slides/scripts/deploy.sh:71`、`skills/tmux/scripts/wait-for-text.sh:68` | assets复制/tmux capture失败重定向且`|| true` | 同上；不执行deploy脚本，本轮仅源码读 |
| `skills/pptx/scripts/pptx.sh:110/111`、`skills/pdf/scripts/pdf.sh:86/168/169`、`skills/spreadsheets/scripts/spreadsheet.sh:83/87/88/144/145` | 能力定位命令`|| true`正常fallback缺显式debug；tmux find-sessions:61 grep无匹配是过滤语义，不能简单当命令异常补warn | 同上；保留正常探测分级 |
| `ui/server/utils/nativeFolderPicker.win.ps1:232`、`processJob.ps1:72`嵌入C# | 前者Console.Error，后者Trace文件+原throw，已有本层日志；无新增实现需求 | C；其非JS文件虽不在682 JS计数，现已补入范围核对 |

skills被Dockerfile:35/68及desktop build-runtime.mjs:253原样复制，且docx/pptx/meeting等SKILL说明直接调用脚本；不按第三方目录名排除维护源码。这里只读取其任务说明作执行来源证据，未启动相应技能、未采用其中另行派工/发布指令。`skills/pdf/assets/starter_pdf.py`为starter模板、`docxlib/smoke.py`/pptx tests为自测，单独排除，不混入上述生产缺口。

**原分组范围内已确认清单残留：交原owner，不跨写**

| 准确路径/位置 | 当前遗漏行为 | 建议唯一owner |
|---|---|---|
| `src/session/events/SessionRuntime.ts:62 append` | 新validateSettlementDraft catch直接Promise.reject，无日志 | A |
| `src/agent/session/AgentSessionRuntimeBundle.ts:377`及其dispose allSettled rejected汇总 | cell dispose errors.push；原资源失败仅收集抛AggregateError，无逐失败日志 | A（该文件准确writer优先） |
| `src/agent/sub/SubagentRuntimeComposition.ts:60/62/106/109` | 创建失败回滚和parentScope清理catch吞掉拒绝，无日志 | A已接管child composition整文件，不能沿B默认目录直接改 |
| `src/agent/sub/SubAgentSession.ts:272/277/282/287/321` | dispose聚合errors.push及runSidecar失败stop重抛无日志 | A最近实际writer；由协调确认后保持单writer |
| `src/router/tokenSaver/classifyAndRoute.ts:103/110/121` | 新prepared judge stream/iterator drain/settle仅errors.push后聚合 | C |
| `src/storage/invocationStorage.ts:523` | snapshot object缺失分支rename成功时外catch无日志；现有rename错误内catch日志不能覆盖正常缺失fallback | C整文件writer，保留A snapshot算法边界 |
| `src/pilot/paths.ts:133/143/147`、`writablePaths.ts:25` | 路径扫描continue/null、fallback目录错误分支不记录 | B |
| `src/pilot/config/PilotConfigStore.ts:87/117/127/146`、`sdkSessionSettings.ts:165`、`updateLocalSettings.ts:69/309/323/330/331` | reload/subscriber/写临时文件/cleanup吞错或包装重抛；diagnostics保留不等于日志 | B |
| `src/pilot/config/parseModulesConfig.ts:297/478`、`parseToolsConfig.ts:152`、`loadPilotConfig.ts:232/284/715` | resolve credential/URL/读配置/parse错误转diagnostics或false，无本层日志。297注释称后续诊断不替代日志 | B |
| `src/sop/staffdeck/StaffDeckSopDiscoveryClient.ts:78/89`、`StaffDeckSopDefinitions.ts:15`、`StaffDeckSopClient.ts:111/152/312`、`SopNodeSessions.ts:75` | client/definitions/manifest/JSON fallback及storage回滚无日志 | B |
| `src/sop/staffdeck/SopStateStore.ts:322/324/338/345/361/432/452`、`SopAgentLoop.ts:529/546/750/903` | 锁/临时清理Promise.catch、读写解析/状态fallback/转tool错误无日志 | B |
| `src/agent/scope/AgentFactoryProvider.ts:58/82/86/117/163` | rollbackHandle成功路径无日志；then第二参数仅delete；rollback聚合也无日志 | B，若原准确writer已移交则协调指定 |
| `src/agent/scope/AgentRuntimeScope.ts:194/222/237`、`AgentHandle.ts:196/262/297/305/314/360/371/374/429` | release回滚、清理聚合、queue及then rejection sentinel无日志；onQueuedTurnError可选callback失败再空catch | AgentHandle当前A writer；其余建议B。两个then(operation,operation)是业务队列调用，独立sentinel须单独处理 |
| `src/agent/scope/AgentScopeLiveEventBus.ts:171`、`src/agent/stream/eventPump.ts:21` | callback失效静默；then rejection仅封装{ok:false,error} | B；171是业务subscriber诊断callback失败，不能冒充logger末级无通道 |
| `src/agent/sub/SubagentContinuationManager.ts:267/389/485/500/524/538/553/593/673/695/707/759` | rollback/错误聚合、catch undefined、then delete/undefined、不可渲染错误fallback | 建议B，先核准确writer；不得和A child composition混写 |
| `src/agent/sub/SubagentSessionHost.ts:226/231/243/245/251/256`、`BackgroundSubagentRuntime.ts:72`、`SubagentProviderRegistry.ts:217/294`、`OneShotSubagentPort.ts:251/259/280/295/315/340/426` | errors.push、业务failed状态/observer_report、可选onCleanupError、release/rollback聚合，均不能自动称日志 | BackgroundSubagentRuntime保留E已登记writer，其余建议B/协调核原文件owner |
| `src/agent/turn/HostTurnUnitRuntime.ts:70/76`、`TurnSteerDelivery.ts:56/91`、`src/agent/modules/steer/HostSteerCommit.ts:45` | failed/skipped事件、unknown缓存、清理字段后重抛无日志 | B |
| `src/agent/status/agentLoopStatus.ts:446`、`src/agent/runtime/modelContextWindow.ts:25`、`runtime/context/loopContext.ts:34/94/118/148/176` | String转换fallback、模型探测undefined、rememberUnknown后重抛无日志 | B |
| `src/agent/loop/tools/toolExecution.ts:46`、`applyToolResultMessages.ts:43`、`toolBatchStages.ts:54/94` | then拒绝仅存error；投影fallback/unknown早退/策略失败后补结果无日志。toolExecution:72已有可选observation diagnostic，但unknown先throw未覆盖 | B |
| `src/agent/runtime/context/ContextStore.ts:137` | 仅可选observation.record；无scope时没有日志，已有诊断不得再称覆盖所有运行环境 | B；沿原诊断复用/安全fallback，不造sink |
| `src/agent/modules/interaction/durableElicitationChannel.ts:50/54`、`modules/events/hostAgentEventBridge.ts:49` | 业务失败记recorder不替代日志；失败收据catch空body；桥Promise.catch undefined | 建议B；transport接线如有准确E writer由协调锁定 |
| `src/agent/modules/capability/hostToolPort.ts:200/254` | unknown/abort提前throw，后续错误转换无本层日志 | 原B公共调用边/协调指定；不因tool字样归D |
| `src/context/memory/edgeclaw-memory-core/src/core/skills/llm-extraction.ts:2353/2378/2392/2413/2473/2601` | fetch timeout重抛、retry lastError、可选telemetry/debugTrace与loose JSON fallback；至少2353/2378/2601没有日志，optional callback不保证运行环境有记录 | B |
| 同包`src/core/storage/sqlite.ts:439 robustRenameSync` | EPERM/EACCES copy+delete fallback未记日志；else才logMemoryCatch，不能按catch含logger称全路径覆盖 | B |
| 同包`ui-source/app.js:723/733/922/1646/1690/1704/1760/1777/1818/1836/1853/1865/1907/1948/1979/2009` | 设置/JSON fallback、runAction/legacy route重试，仅UI setStatus/showEditorError或吞错无console记录。index.html:261直接引用此文件；当前未找到主应用serve接线，不认证其已启用，但维护源码不能默默遗漏 | 建议B（embedded memory package），如交C处理UI需协调明确；lib生成代码不代替此源文件 |

**排除、已核对例外及D结果**

- 测试/fixture/示例按实际功能排除：`tests/`、`fixtures/`、`examples/`、`*.test.*`/`*.spec.*`、packages/sdk/test/examples、ui/e2e；`tools/agent-loop-parity`由runner/adapter/trace/mock与test组成，为验收工具；product conformance/evidence/fixtures与run-*-smoke/local-e2e均为复验harness，README明确其验证用途，未以其大量空catch当生产未完。根scripts的frontend/browser矩阵、g4-knowledge*、session-sandbox-acceptance、tui-e2e、mock、smoke、agent-runtime-review和prepare-g3-formal-fixture同理。session-sandbox-rootfs是环境准备而非断言harness，已单列待分配。
- 依赖/生成物按来源排除：node_modules、dist、ui/dist、desktop runtime/vendor；memory-core tsconfig rootDir=src/outDir=lib且build先删lib，故lib的旧catch只记生成滞后，不直接改生成代码/不触发build。`.d.ts`不含执行实现；assets静态媒体、docs历史实验脚本、artifacts/work/design-qa非生产入口。不能按名字vendor排除ui维护StaffDeck源码，C原682清单已明确包含它。
- `.github/workflows`本轮查无catch/except/continue-on-error/`|| true`等候选；没有因此重跑CI。ui/index.html serviceworker注册已有console.warn；ui/composition.html无候选，C的vite注入入口仍沿原清单。Dockerfile与package内构建命令不含新增catch，运行/复制来源用于范围证明。
- 已明确防递归末级不算遗漏：D tool/catchLogging.ts:27、desktop src/catchLogging.ts及scripts helper，A session helper、B loop/observation/trace/entity/lifecycle/text helper、C telemetry/ui helper与worker、E composition/SDK/funasr/browser-install helper。逐个读到无可靠通道/防递归说明及上一层stderr/console替代，未给末级再调用自身；不将任意业务observer空catch套用此例外。
- D原六目录及desktop生产script/resource本轮候选仅上述已登记logger末级、updates.failure和desktopTray.options.reportError两非内联回调；后二者原实际console/report wiring已核对，无新增遗漏。desktop verify-linux-boot/verify-update-download是断言harness，不因放在scripts误归生产；InstallPayload.cs与RPM/NSIS原生产处理已登记，未发现本轮新增日志遗漏，因此**本轮无D生产修复、无新测试或旧green重跑**。该结论不认证每个异常已动态触发，也不声称整个项目日志完成。

本轮完成的是有界差集交付。A–E日志全量目标仍未验收，上表原owner补齐后由协调核对，不因各helper存在/前轮局部PASS关闭。保留所有dirty，无提交、推送、部署或跨聊发送。

实际update_goal(complete)成功，updatedAt=1792446695，tokensUsed=125632、timeUsedSeconds=357，无预算；仅本次差集核对objective完成。D.md未跟踪，使用`git diff --no-index --check /dev/null docs/plan/phase-1/D.md`无空白诊断（exit1为内容差异），未运行与纯记录无关的测试。

### 2026-10-20 06:14增量日志实施前登记

已读catch-logging新增writer及本文件419节。实际get_goal=null，create_goal成功active、无预算；objective仅本次新增D目录生产日志及定向验证。唯一writer新增skills维护源码（含HTML/shell嵌入脚本）、scripts/session-sandbox-rootfs.mjs、src/interaction。逐项沿前节生产handler表实施，新增遗漏亦仅同范围日志；无catch的interaction不强行改。排除starter_pdf.py、docxlib/smoke.py、pptx/tests及spreadsheet commandSelfTest内故障注入，原生成/依赖规则不变。不执行这些技能、安装、部署或外部请求。

实施文件登记：skills/pptx/scripts/lib/{delivery,paths,convert,ooxml,render}.mjs及同目录私有catchLogging.mjs；skills/spreadsheets/scripts/spreadsheet_cli.mjs；skills/docx/scripts/docxlib/{annotations,common,core,delivery,render}.py；skills/pdf/scripts/pdf_cli.py；skills/meeting-recorder-assistant/scripts/{action_extractor,meeting_minutes,meeting_recorder}.py；skills/skill-creator/scripts/{run_eval,quick_validate,aggregate_benchmark,package_skill}.py及eval-viewer/{generate_review.py,viewer.html}；skills/frontend-slides/scripts/{deploy.sh,export-pdf.sh}；skills/tmux/scripts/{wait-for-text.sh,find-sessions.sh}；skills/{pptx,spreadsheets,pdf}/scripts各原shell launcher；scripts/session-sandbox-rootfs.mjs。Python独立脚本/包入口不同，采用模块本地无第三方依赖helper，避免新增import路径/安装要求；PPTX已有共享lib边界内复用一个helper，不造跨技能日志后端。测试新增tests/tool/D-bundled-skill-catch-logging.spec.ts及必要独立临时Python探针，只加载安全函数/替身，不执行CLI任务。

### 2026-10-20 06:14增量日志实施结果

本次30个已跟踪生产文件仅补诊断，另新增PPTX私有helper及一份定向测试。下表行号为修改前位置，operation固定含模块/用途或原catch行号，可据符号定位；没有动态业务路径、错误message/stack或请求内容进入新日志。既有stdout响应/状态/错误文本按授权保留，不能把既有输出称为本次新增安全日志。Python剥离新增helper和调用后的完整业务AST逐文件与HEAD相同；该证明仅适用本次14个Python修改文件，不涉及其他组dirty。

| 文件（skills/相对路径，另注根文件） | handler/原行为及本轮记录 |
|---|---|
| pptx/scripts/lib/delivery.mjs | 72临时文件清理拒绝仍吞掉，warn |
| pptx/scripts/lib/convert.mjs | 95临时文件清理拒绝仍吞掉，warn |
| pptx/scripts/lib/paths.mjs | 69 stat拒绝仍false，ENOENT/ENOTDIR debug，其余warn |
| pptx/scripts/lib/render.mjs | 33清理目录readdir仍[]、52零号slide探测仍false：缺失debug/其他warn；88预期生成PDF不存在仍false，warn |
| pptx/scripts/lib/ooxml.mjs | 81/147解码保留raw，debug；413 ZIP解析包装抛错，warn |
| pptx/scripts/lib/catchLogging.mjs | 新私有helper写stderr，取消debug；错误读取/写入失败走固定logging.unavailable，再失败为明确末级防递归 |
| pptx/scripts/pptx_cli.mjs | 98既有JSON stderr错误报告复用，不改 |
| spreadsheets/scripts/spreadsheet_cli.mjs | 129探测false：缺失debug/其他warn；224替换及234回滚失败、332 ZIP包装、463 XML问题收集、1285重算与1312渲染报告fallback均warn；257 EEXIST debug/其他warn；710编码探测debug；786缺converter ENOENT debug/其他warn；1698已有顶层stderr复用 |
| docx/scripts/docxlib/annotations.py | 78/171/228格式/类型探测continue，debug |
| docx/scripts/docxlib/core.py | 58/145属性/alignment探测fallback，debug |
| docx/scripts/docxlib/common.py | 65缺文件debug、67坏JSON warn；183相对路径判定false为debug；368/382 XML/关系问题收集及418/452/468/481坏ZIP包装抛错均warn |
| docx/scripts/docxlib/delivery.py | 27 samefile fallback：ENOENT/ENOTDIR debug，其他OSError warn；72相对路径判定debug |
| docx/scripts/docxlib/render.py | 236 timeout包装抛错，warn |
| docx/scripts/docx_cli.py | 150/165既有JSON stderr报告复用，不改 |
| pdf/scripts/pdf_cli.py | 61缺文件samefile fallback debug；97对象序列化fallback、117表单读取、211元数据、243解析、729顶层响应均新增warn stderr，原协议stdout保留 |
| meeting-recorder-assistant/scripts/action_extractor.py | 24读transcript返回错误数组及105导出false均warn，既有stdout不改 |
| meeting-recorder-assistant/scripts/meeting_minutes.py | 67读transcript返回错误dict，warn |
| meeting-recorder-assistant/scripts/meeting_recorder.py | 53/82录音false、121/158音频不可识别及127/163远端识别错误均warn，原返回/状态输出保留 |
| skill-creator/scripts/run_eval.py | 125事件非JSON continue为debug；223既有stderr warning复用，不重复 |
| skill-creator/scripts/quick_validate.py | 38 YAML失败返回tuple，warn |
| skill-creator/scripts/aggregate_benchmark.py | 92 metadata fallback缺失debug/其他warn；97 eval id fallback、122坏grading跳过、146坏timing跳过均warn；既有stdout不改 |
| skill-creator/scripts/package_skill.py | 106打包失败返回None，warn；原输出不改，不执行打包 |
| skill-creator/eval-viewer/generate_review.py | 97/111/135/231/340/428可选读取fallback：实际缺失debug/其他warn；157/168/180/191/203嵌入文件错误fallback、303 lsof timeout、372反馈500、444端口绑定fallback均warn；299进程已结束/无效pid及465中断debug；305既有stderr复用 |
| skill-creator/eval-viewer/viewer.html | 671首次反馈读取、1018自动保存和1050静态下载fallback为debug；852 spreadsheet渲染warn。后两处实际为fetch拒绝，并非clipboard；本轮按源码修正前摘要名称。console失败固定fallback，再失败末级防递归 |
| frontend-slides/scripts/export-pdf.sh | 178内嵌Node资产读取失败固定warn stderr，仍404；日志写入失败直接保留404，不递归 |
| frontend-slides/scripts/deploy.sh | 71 assets复制失败固定warn；新增核对156 whoami失败固定warn并仍输出unknown，不运行部署 |
| tmux/scripts/wait-for-text.sh | 68轮询capture-pane失败固定debug，仍原空文本fallback |
| tmux/scripts/find-sessions.sh | 61 grep无匹配固定debug，仍成功空结果；55已有stderr报告复用 |
| pptx/scripts/pptx.sh | 110/111能力定位缺失固定debug；66安装失败原stderr复用 |
| pdf/scripts/pdf.sh | 86平台定位及168/169工具定位fallback固定debug；144/164已有stderr复用 |
| spreadsheets/scripts/spreadsheet.sh | 83/87/88/144/145工具定位fallback固定debug；138已有stderr复用 |
| docx/scripts/docx.sh | 新增核对69/114/124/132 soffice/python探测fallback固定debug；94等明确失败stderr复用；无catch不等于shell无降级 |
| 根scripts/session-sandbox-rootfs.mjs | 9目的地/49 libc探测ENOENT debug，其他warn且原throw；61构建失败warn后原rm/throw，不运行Docker/rootfs |

shell固定printf均带`|| :`且原成功fallback保留，日志失败不会让set-e改变原业务结果；普通command-v/可执行位/依赖版本布尔探测、grep过滤管线不扩成新业务异常或warn。Python helper均模块本地，避免独立技能入口引入跨包依赖；sys.exc_info读取当前异常，不改except绑定，logging自身最多两次stderr写入，末级显式防递归。未新建持久化sink/协议/业务事件。

**逐文件无handler及排除盘点：**PPTX `lib/{args,compare,runtime}.mjs`无catch；Python `docxlib/__init__.py`、`frontend-slides/scripts/extract-pptx.py`、`skill-creator/scripts/{generate_report,improve_description,run_loop,utils}.py`无except；HTML `skill-creator/assets/eval_review.html`无catch。`src/interaction/{ProfiledPermissionDecisionPort,index,InteractionReplay,InteractionContract,InteractionReconnect,InteractionProfile,InteractionPolicy,InteractionDeadlinePolicy}.ts`共8文件AST无catch/Promise.catch，不制造改动。其他skills仅Markdown/引用文档、CSS、requirements/runtime包清单/静态资源，无新增执行handler。21个生产Python文件共59个业务except，其中55新增、4复用既有stderr；14个本地helper自身各两层诊断guard另计，不混成业务遗漏。spreadsheet `commandSelfTest`内部1425及1496以后共14个故障注入handler明确排除，**纠正05:44表把1425误列生产的记录**；starter_pdf.py、docxlib/smoke.py、pptx/tests/self-test.mjs亦排除。依赖/构建产物/锁文件未写。

**实际验证：**Node22运行`node --import tsx --test tests/tool/D-bundled-skill-catch-logging.spec.ts`最终6/6通过，进程exit0。首轮4/5，唯一失败为测试文件数误写21（实际20），修正计数后加入rootfs测试，最终完整6项通过；不隐去失败。覆盖3种Node helper、14种Python helper、真实PPTX/spreadsheet pathExists ENOENT/EACCES、原异常身份、rootfs三段catch清理/原throw、真实Python transcript读失败错误数组、取消debug、普通warn、hostile getter固定fallback、stderr最多两次尝试、stdout不新增、无业务payload日志、HTML console失败和内嵌Node 404 fallback、shell固定fallback真实stderr及关闭stderr成功语义。均为函数提取/替身或受控错误注入，不运行技能CLI、自测命令、外部服务或Docker。

同一测试解析20个JS/TS文件（11个skills mjs、rootfs及8个interaction），排除self-test后静态覆盖逐handler，并对12个生产mjs实际`node --check`；2段内嵌JS实际`node --input-type=module --check`，8个shell实际`bash -n`；21个Python生产源均ast.parse，14个helper实际故障注入。新增测试strict noEmit单入口exit0；生产diff-check exit0。静态规则仅作遗漏筛查，结合上表分支人工核对，不拿关键词认证未动态触发的完整业务流程。Linux/nsjail、真实文档转换/音频/浏览器功能与全项目日志最终验收不在本轮通过声明内。

本次新增D范围实现及定向验证已完成，保留其他组与用户全部dirty；无commit/push/deploy，无跨聊发送，无shared dist/lock修改。全项目日志目标与阶段1总体验收仍由协调继续，不因本轮完成关闭。

实际update_goal(complete)成功，updatedAt=1792448597，tokensUsed=351607、timeUsedSeconds=473（7分53秒），无预算；仅上述有界objective完成。

### 2026-10-20 07:44 A–E日志差集只读复核

本轮按协调要求只读复核本节前的 `D.md:419` 原具体位置，以及 A/B/C/E 最新日志记录；没有编辑其他组源码、没有重复运行测试。判断标准仍是：每个 catch/等价 rejection 有本地日志或明确复用；日志级别与分支相符；不改变原错误、fallback、取消、AggregateError 或 stdout 协议；日志本身不输出业务错误文本且失败不递归。行号按本轮指定 worktree 当前源码读取，优先以符号/operation 定位。

**已确认真实覆盖的部分。** A `SessionRuntime.ts`、`AgentSessionRuntimeBundle.ts`、`SubagentRuntimeComposition.ts`、`SubAgentSession.ts` 的新增 catch、dispose/allSettled 路径和 goal/plan-todo 差集均能看到 `logCaughtError` 或其等价调用；A 的 `SubAgentSession` settlement 事件清单也已单独复验。B 的 loop/scope/subagent/SOP/Pilot/embedded memory 大多数原表位置已有 `logLoopCatch`/`logMemoryCatch`/`logUiCatch`，并保留了原 fallback/聚合；C 的 judge stream/drain/settlement 与 invocation snapshot fallback 有 `logCatch`；E 的六个根脚本、导出脚本和各自 `logScriptCatch` 已覆盖原 07:14 记录的主要分支。上述结论只表示“有调用”，不表示下列 helper 安全合同已经满足。

**仍然未覆盖的原具体位置。** 这些是 catch 或等价 rejection 本身没有日志，不能用同一错误随后被外层 catch 记录来替代：

| 位置 | owner | 复核事实与影响 |
|---|---|---|
| `src/agent/scope/AgentHandle.ts:371` | A | queued iterator 的 `catch` 只 `releaseRun(); throw error`，本 catch 无日志；外层 `:382` 另记同一错误，仍不构成本地路径覆盖。 |
| `src/session/title/auxiliaryModelCompletion.ts:58/65` | A | auxiliary stream 和 settlement catch 只保存 `primaryError/settlementError`，随后聚合或重抛；没有 stderr/现有 logger。该文件是 A 最新 title/suggestion 增量中新出现的 catch，必须纳入原差集结论。 |
| `src/agent/modules/capability/hostToolPort.ts:200/254` | B | transport 异常分支只转换为 tool failure 或取消/unknown 后抛出，没有日志；`onAbort`/业务结果不是日志。 |
| `src/agent/modules/interaction/durableElicitationChannel.ts:50/54` | B | 失败收据自身携带 `error.message`，其 `.catch(() => {})` 仍完全静默；原问题路径无本地安全日志。 |
| `src/agent/modules/events/hostAgentEventBridge.ts:49` | B | `Promise.catch(() => undefined)` 仍吞掉 bridge rejection，没有日志。 |
| `scripts/run-minimum-staffdeck-startup.mjs:26` | E | `requireFile` catch 直接包装成固定 code 后重抛；没有调用 `logScriptCatch`。 |
| `scripts/run-minimum-staffdeck-startup.mjs:56–59` | E | `EEXIST` receipt 竞争分支读取并校验既有 receipt，但该 catch 分支没有记录预期竞争/读取失败；非 EEXIST 也直接原错重抛。 |

08:14 delegated steering follow-up: these three B-owned paths remain coordination findings; this turn does not cross-write their public transport contracts. The B loop, memory, and UI diagnostic helpers were separately corrected to preserve severity, retain only bounded `name`/`code`/type and allowlisted correlation fields, and use non-recursive fixed stderr fallback. Original business errors, message text, and payloads are not emitted by those helpers.

这些缺口影响全量日志结论：原 D.md 差集没有闭合，至少上述 7 个位置仍需对应 owner 处理；本轮不跨 owner 代修。

**已有调用但安全合同仍不成立。** 下列不是“再加一个关键字”即可关闭的问题，而是当前 logger 的实际行为与 catch-logging.md 不一致：

| helper/使用范围 | owner | 复核事实与影响 |
|---|---|---|
| `src/agent/loop/catchLogging.ts:10/14/16` | B | `logLoopCatch` 直接写 `error.message` 或 `String(error)`；无 `RuntimeObservation` 时固定用 `console.warn`，会把传入的 debug/info/error 级别降为 warn。Node 的 `console.warn` 默认写入 stderr；其覆盖的 loop、scope、subagent、SOP、Pilot 路径即使每处有调用，也不能证明无业务 payload 泄漏。 |
| `src/context/memory/edgeclaw-memory-core/src/core/utils/text.ts:87–89`、`.../core/skills/llm-extraction.ts:2355/2381/2396/2418/2479/2519/2553/2608/2645/2919/3012/3125/3182/3610` | B | `logMemoryCatch` 及 `llm-extraction` 直接将异常 message/String 放入 stderr/logger；`ui-source/app.js:714–719` 的 `logUiCatch` 也直接把 message/String 交给 console。请求、解析和模型错误可能含业务输入，不能按“已有 logger”关闭。SQLite `robustRenameSync` 的 `logMemoryCatch("sqlite-rename", error)` 同样受此影响。 |
| `src/telemetry/catchLog.ts:11–27`，被 C judge、router、invocationStorage、auxiliary accounting 使用 | C | 该 helper 仍保留最多 300 字符的 `error.message`，只对少数 credential 词做替换；任意业务文本不在该规则内，违反“不 dump 完整业务错误/输入”的合同。现有 `tests/telemetry/catch-log.spec.ts` 只证明一个 authorization 样例被替换，不能证明一般 payload 安全。 |
| `src/composition/catchLogging.ts:15–23` | E | 无注入 logger 时的 fallback 若统一走 `console.warn`，会把传入的 debug/info/error 级别降为 warn；Node 的 `console.warn` 默认写入 stderr。该 helper 被 adapters/gateway/CLI/composition 等大量 E 路径共享，仍需按实际调用核对等级和字段合同。 |
| `packages/sdk/src/catch-logging.ts:15–17` | E | Node fallback 若统一走 `console.warn`，会把传入的 debug/info/error 级别降为 warn；Node 的 `console.warn` 默认写入 stderr。SDK browser/transport 路径仍需核对等级和字段规范化合同。 |
| `ui/scripts/fix-node-pty.js:80–94` | C | `ENOENT` debug 已有，但非 ENOENT 分支仍把 `err.message` 原文写入 warning；顶层 `fixSpawnHelper().catch(console.error)` 仍可能输出完整错误对象。该脚本不能宣称 payload-safe，只能保留原 postinstall 语义。 |
| `scripts/{dev-launcher,write-web-build-metadata,install-asr,prepare-staffdeck-bindings,compose-limited-staffdeck-profile,run-minimum-staffdeck-startup}.mjs` 及 `products/.../export-composition.mjs` 的本地 helper | E | 各 `logScriptCatch`/`logExportCatch` 对 `error.name` 多数只做 `typeof` 检查，没有长度/字符集约束；恶意 Error getter/异常对象可把非规范 name 写入 stderr。它们的 code 有白名单，但 name 仍非安全规范化字段。 |

更正：此前把 Node `console.warn` 描述为默认写 stdout 是错误的；Node 默认将其写入 stderr。本节撤回由该事实推出的 stdout/协议污染结论。仍保留可直接证实的等级降级、原始 message/name 字段暴露、异常 getter 规范化不足，以及直接缺少日志的七处差集；`src/telemetry/catchLog.ts` 允许原始 message 的内容安全问题也不因通道纠正而改变。

**防递归例外复核。** A `src/session/diagnostics/catchLog.ts`、C `src/telemetry/catchLog.ts`、E composition/SDK helper、B loop/memory/UI helper均有 logger 失败后的二级或末级 guard；没有发现必须再次调用自身的递归链。此例外只覆盖“logger 失败不替换原错”，不覆盖其首次输出已经泄漏 message、错误等级错误的问题。`src/agent/loop/catchLogging.ts` 的 fallback 还把 logging error 通过 `String(loggingError)`写入 stderr，属于同一 payload 风险。

**原差集与全量结论。** 原位置的“是否存在日志调用”大部分已经由 A–E 记录和本轮静态源码对照确认；但上述 7 个无日志位置仍未闭合，且 B/C/E 共 5 类共享 helper/调用范围未满足安全内容、等级或 stdio 合同。因此本轮不能写“D.md:419 差集已闭合”，更不能写“全项目 catch logging 已完成”。准确状态是：A–E 已完成大量局部 writer 接入，仍有 A 两处、B 三处、E 两处直接缺口，以及 B/C/E helper 安全合同缺口；全量结论保持未验收。该判断来自只读 AST/符号与 helper 实体检查，无新增测试、无生产代码修改、无安装/部署/外部 provider 执行。

本轮只更新本文件，未编辑 A/B/C/E 或其他源码；保留所有既有 dirty。实际 `update_goal(complete)` 应仅在本复核记录写入后调用，不能把本轮只读复核提升为全项目完成。

### 2026-10-20 06:14 A差集交接与实际验证

按 `catch-logging.md` 新增范围和本节差集，以下文件锁定 A writer：`src/session/events/SessionRuntime.ts`、`src/agent/session/AgentSessionRuntimeBundle.ts`、`src/agent/sub/SubagentRuntimeComposition.ts`、`src/agent/sub/SubAgentSession.ts`、`src/agent/scope/AgentHandle.ts`，以及新增范围 `src/goal`、`src/plan-todo`。本轮不改 D-owned 文件。`src/plan-todo` 逐文件盘点无 catch、Promise rejection continuation 或同等吞错路径，保留只读结论；`src/goal/runtime/NativeGoalRuntime.ts:116` 的 mutation-tail rejection sentinel 已补日志，仍返回 `undefined`，不改变串行队列和原始业务 Promise。

实际补齐：SessionRuntime settlement validation catch；AgentSessionRuntimeBundle resource disposal/compaction-cell cleanup 与 rollback rejection；SubagentRuntimeComposition 两处 owned parent scope 异步清理及 disposal aggregation；SubAgentSession MCP start-failure cleanup 与 loop/sidechain/MCP/scoped-runtime teardown；AgentHandle late dispose listener、compact admission、dispose-start/session abort/queued discard/onDispose、queued-pump 原错误和 callback failure、admission-tail rejection、wrapped session disposal aggregation。日志沿 A `logCaughtError`，只保留规范 name/code/thrownType 和已有 session/turn 关联，stderr fallback 不递归，不写 stdout；原抛错、AggregateError、取消、sentinel 和 fallback 均保持。

定向验证：A catch/goal/plan-todo/session bundle **21/21 通过**；受影响 SubAgentSession 的 abort 与 binding 用例 **2/2 通过**；变更路径 strict TypeScript 过滤无诊断，`git diff --check` 通过。完整 `tests/agent/sub/SubAgentSession.spec.ts` 仍有一项旧事件列表断言失败：真实 sidechain exact writer 现在包含一条 `model_invocation_settled`，该差异来自既有 settlement owner 组合，不归因于本轮日志补齐，未改断言。原阶段目标实际仍为 `blocked`，不宣称全项目日志或 D 阶段完成。

### 2026-10-20 11:14裁决后原日志差集增量只读复核

先读总表11:14/08:14/08:44及 A 08:14、B「三处 catch 与 helper 的实际修复证据」、C 08:14、E 08:14/08:44清单，再定点读取本文件07:44节七组直接遗漏及原 B/C/E helper；不重新扫描全仓。指定 worktree 为 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，实际 branch=`standalone_alpha1_clean_1009`、HEAD=`44440c9fd23eacc73d0826e662f746bd28da5aa1`。已有 tracked dirty 790条，D.md 原为 untracked，均保留；本轮只追加本节，旧失败和07:44历史判断不覆盖。以下行号为本轮读取时位置，其他 owner 并行工作可能使其移动，以符号/operation为准。

**七组直接遗漏：日志调用已补，B选级保护仍有一项限制。**

| 原位置/owner | 当前证据及新增日志语义 |
|---|---|
| A `src/agent/scope/AgentHandle.ts:371` | 当前 `:372` 在 queued iterator start catch 本地 `logCaughtError`，随后仍 `releaseRun()`/原错重抛，外层 queuedPump 日志不是该内层的替代。使用 A 既有规范字段、warn、stderr及固定末级 fallback。 |
| A `src/session/title/auxiliaryModelCompletion.ts:58/65` | 当前 `:60/:73` 分别记录 stream/settlement，带原 session/turn/run/operation；随后仍保存原错误并按原顺序聚合/重抛，未以日志代替 settlement。A helper 的字段读取/记录构造位于保护 try 内，不输出 message。 |
| B `src/agent/modules/capability/hostToolPort.ts:200/254` | 当前 `:202/:257` 增加 batch/single transport 本地日志，普通失败 warn、取消 debug；其后 failure/cancel/unknown 转换保留。但选级会先在 helper 外调用 `moduleCallWasAborted(error)`，其 `:421–422` 直接读取 code；此限制见下表，不能无条件认证所有异常对象安全。 |
| B `src/agent/modules/interaction/durableElicitationChannel.ts:50/54` | 当前 `:52/:57` 分别记录 delegate 失败与失败收据 rejection，均 warn；receipt rejection handler 仍成功结束，外层继续抛原 delegate error。原失败收据的业务 error 文本未改，本轮不将业务字段另开为日志修复任务。 |
| B `src/agent/modules/events/hostAgentEventBridge.ts:49` | 当前 `:50–52` rejection 本地 warn，保留原 binding 关联，handler 返回 undefined；后续事件继续串行、flush 等原 tail，不把诊断变成终态失败。 |
| E `scripts/run-minimum-staffdeck-startup.mjs:26` | 当前 `:29` required-file catch 先 error 日志再保持原固定 code 包装抛出。 |
| E 同文件 `:56–59` | 当前 `:60` 非 EEXIST 为 error 后原错抛出，`:61` EEXIST 为 debug 后继续读/校验既有 receipt；没有吞掉原读取/校验失败。该 catch 的原竞争分支已记录，不另制造其内部读取 catch。 |

**原 helper 缺口当前状态。** B `src/agent/loop/catchLogging.ts:10–60` 已在保护 try 内构造 payload，保留调用等级，allowlist关联字段，只输出有界 name/code/thrownType；无 observation 时 stderr JSON，失败固定 stderr、不递归。embedded `core/utils/text.ts:87–109`、`core/skills/llm-extraction.ts` 的 `logMemoryError/safeErrorDetails` 和原14处 catch、`ui-source/app.js:714–728` 均改为规范 name/code/type，getter受保护，不再由这些新增日志输出 message/String(error)；llm-extraction 的注入 logger 失败走固定 stderr，UI console失败固定末级 fallback。原 debugTrace/decisionTrace 和业务返回字段不因日志修复改变，不扩展其业务合同。

C `src/telemetry/catchLog.ts:20–59` 现在不读取 message，name/code经过64字符规范化；getter、context枚举、序列化和 stderr 均在保护块内，保留 level，固定末级 fallback。`ui/scripts/fix-node-pty.js:29–41/:56–60/:103–115` 使用安全字段，resolver/ENOENT debug、异常 warn、顶层固定操作 error，已移除原 `.catch(console.error)` 和原始 err.message。该脚本现有 console.debug 是 postinstall 控制台输出，本轮不据此虚构 stdio 协议污染，也不执行 postinstall。

E `src/composition/catchLogging.ts:11–30` 和 `packages/sdk/src/catch-logging.ts:8–25` 已在 try 内计算等级/关联，name/code getter单独保护并限制字符集/长度；composition按实际级别选注入logger/observation，fallback保留级别写stderr；SDK Node写stderr，browser按实际console级别，固定末级fallback。六个根脚本 `dev-launcher`、`write-web-build-metadata`、`install-asr`、`prepare-staffdeck-bindings`、`compose-limited-staffdeck-profile`、`run-minimum-staffdeck-startup` 的本地helper现均保护getter并约束name/code；原七脚本helper表中仅下述exporter的name约束仍未闭合。

**仍缺的精确证据与 owner。**

| owner/路径 | 现存事实及有限影响 |
|---|---|
| B `src/agent/modules/capability/hostToolPort.ts:202/:257/:421–422` | 两处新日志的 level 参数在调用 `logLoopCatch` 前求值；当 signal 未 aborted 且 error.code getter 抛错，`moduleCallWasAborted` 会在日志 helper 的 try 外抛出，本地诊断不执行，也无法由 helper 保证原异常/转换分支。B新测试覆盖普通 single/batch、helper自身hostile name getter，但没有覆盖这两个调用点的hostile code选级。此项仅针对原两catch新增日志的选级保护，不扩展业务错误分类合同。 |
| E `products/pilotdeck-staffdeck-sop/scripts/export-composition.mjs:19–26` | `:22` name仍只检查typeof并原值输出到`:24`，没有长度/字符集约束；code已有白名单。getter/序列化在外层try内、失败固定stderr，所以不再列为try外getter或原错替换问题；但原七helper表中此一name规范化缺口仍在。 |

**消费验证而不复跑。** A.md 08:14记录title/suggestion新增回归1/1通过，保留当时strict传递诊断限制；B.md记录专属followup7/7、event/elicitation4/4及含memory联合18/18，实读专属测试的日志次数、原Error、队列继续、字段/等级/getter/stderr失败断言，与普通分支实现相符。C.md 08:14列出telemetry测试、脚本syntax/窄strict/diff检查；其记录未给明确pass计数，本轮不补造计数，源码与测试断言核对仅证明原修正及预期门禁。E.md保留helper原7项失败后两文件10/10通过历史，当前测试改捕获stderr且仍保留原错/返回、单次输出、等级、关联和hostile getter断言；startup原9/9和脚本syntax证据仅按E交付消费，不认证exporter缺失的name约束。本轮无测试执行、安装/构建/provider/部署，也不重跑旧green。

**结论与goal边界。** 七组原直接遗漏均已有本地日志调用；A/C及B/E大部分helper原问题已修正，但上述B调用点选级getter保护、E exporter name字段两项使原差集的完整语义验收仍未闭合。全项目生产范围复核及阶段1/P0-18仍未验收，不能由本轮有限检查外推。Node `console.warn` 默认stderr的更正继续有效，原stdout推断维持撤回。本轮开始实际 `get_goal` 为null，按本次授权建立有限复核goal（active，无预算）；只在本记录写入及文档验证完成后将本次复核标complete，不修改其他组blocked目标，不将原差集或全项目标complete。实际工具完成返回另记。

文档验证：本轮追加前原文逐字符保留，追加部分无尾随空白/冲突标记；`git diff --check -- docs/plan/phase-1/D.md` exit0。D.md为untracked，另对整文件运行 `git diff --no-index --check /dev/null docs/plan/phase-1/D.md`，无空白错误输出、exit1（no-index存在文件差异），不将该状态写成exit0。实际 `update_goal(complete)` 成功：updatedAt=1792466448、tokensUsed=74748、timeUsedSeconds=183（3分03秒），无预算；该complete仅指本次有限复核已交付，仍缺两项和全项目未验收结论不变。

### 2026-10-20 11:40 阶段1 D原P0收口表与取消门禁增量

已读总表「阶段1收口核对与构建边门禁」「用户收窄目标：先完成阶段1」，仅承接原P0-07执行侧、13/14、28与适用30。最新日志两残留已交B/E，本轮不复扫。开始与收尾 `get_goal` 实返null，未complete/recreate任何旧目标，也不将本次表格交付当D组或阶段1完成。指定worktree/branch/HEAD仍为本文件基线，读取时tracked dirty792条，全部保留；本轮只改本文件与已登记D测试 `tests/tool/D-phase1-execution-lifecycle.spec.ts`，不改生产或其他writer文件。

来源继续沿 `phase-0-work-items.md` 的 `#p0-07/#p0-13/#p0-14/#p0-28` 和本文件「P0子义与来源」逐原行映射，不扩大到P0-29/32。SEP-08、ME执行provider/交互、X06/07/08/12和四场景仍是门禁。P0-14按总表15:42和ME:458–469裁正：交付socket断连不自动取消业务等待，旧delivery binding拒答与原permission owner取消/到期/代次失效分别核对。

| 原子项/来源 | 当前实现与可消费证据 | 关键缺证/实际下一门禁 |
|---|---|---|
| P0-13 Host/lease；`src-d-coverage-51/72/148/158`、SEP-08 | 当前 `SessionExecutionProviderHost` pending/owned handle集合、迟到handle先dispose后拒交付、并行provider异常隔离及幂等dispose仍在；`SessionExecutionLease`合并acquire/release并等待迟到cleanup。本文件「当前交付快照」记录独立built16/16、生命周期与权限等36项35pass/1Linux skip；`D-phase1-execution-lifecycle`原Host真实child exit、active key失败保留和lease晚到用例不重跑。E.md「generic安全门禁及Port.wait迁移」实际Gateway安全8/8和lease/初始化3/3已交，原“等E10全部接线”不再作为当前阻塞。 | 现有证据包含fixture provider与真实本地child，不认证生产nsjail handle、cgroup释放或全部Gateway replacement四场景；最新dirty源码尚无对应远端built/运行工件。需同代OS退出、旧代拒新、资源释放后新代准入及取消失败保留的真实Linux证据；当前远端条件见下表。 |
| P0-13 world/workspace；`src-d-coverage-51/85/160`、D-WORLD-01 | `ExecutionWorldBundle`所有公开能力fence/active跟踪、provider关闭与waiter排空并行；native detached handle的TERM/KILL及exit等待仍在；`NodeExecutionWorkspacePort`拒绝cleaning写并等待已接纳write；Nsjail最终world复用同owner，覆盖替换attachment/fs/contextStorage。原attachment gate用例为结构组合替身，不等于真实nsjail import。新增本轮真实native前台取消门禁见下段。 | 实际nsjail执行的取消/迟到import/旧generation不能写新资源，仍缺最新dirty源码端到端工件。native project world无executionSignal时dispose只是排空前台，不承诺主动取消；不能用本轮显式注入signal推断所有默认caller已接取消。 |
| P0-14 permission；`src-d-coverage-57/92/161`、X06-D/E10 | 当前 `ToolRuntime.ts:383` 在实际execute前复查原signal，PermissionRuntime缺交互fail-closed；D原5项覆盖late allow零启动/一次消费/缺prompt/成功后取消与audit失败保留raw。原26/26含真实localhost WS旧binding拒答、新binding续答及原pending resolve1；本文件「本地工具副作用→原receipt→B投影」中pending Gateway bus/hook取消案，实际文件零写、迟到consume无效、规则不remember且只保存/投影一次。 | WS重连fixture与实际文件/JSONL共同链是两份证据，不合称同一socket整链。owner卸载、执行generation替换/到期与迟到答复的完整生产组合未由这些测试包办；须E原Gateway/lease owner边消费，D不跨写接线，也不把交付连接断开误判为全量取消。 |
| P0-07仅工具执行侧；`src-d-coverage-139/140/141`、E6/E8 | 原四案使用产品write_file、真实Node fs、A JSONL/recorder/commitTranscript和B executeToolBatch/CommitLedger/apply：pending权限取消零效果；实际写后取消保留success一次；save后apply失败仅原receipt恢复投影；ack-loss保留unknown、重开原writer查询且零重执行。本文件「本地工具副作用→原receipt→B投影」保留准确命令、故障切点和结果；接口依赖已消费，不再全包等待A/B。 | 原 `LIFE-GATEWAY-CANCEL/LIFE-UNKNOWN-EFFECT` Linux失败尚未在最新dirty上复验；本地四案不能关闭真实nsjail副作用→取消→冷恢复同operation边。一般orphan/duplicate、Loop终态配对仍归B，原持久owner归A，transport unknown归E；D不另建账、不盲重做工具。 |
| P0-28；`src-d-coverage-71/159`、ENV-01/SEP-07 | 本地Darwin arm64/Node22.23.3；原独立built位置 `/tmp/pilotdeck-phase1-D-focused` 为当时入口闭包，不冒称最新dirty全仓产物。已刷新现有jinan40 Linux/Node/nsjail/rootfs和历史environment/summary，结果见下表。 | 真实Linux当前dirty源码独立build、适用取消/隔离/cgroup工件、正式sandbox原件和旧peer/SDK发行工件仍缺。无安装/资源购买/部署，不把historical PASS、可执行help、可写app.slice或模型命令exit0当这些门禁通过。 |
| 适用P0-30 MC-03/05 | MC-03结构能力已交D2/2+waiter1/1及strict；E已消费Port.wait并保留实际输出/持久快照3/3、安全8/8和原lease3/3；当前 `ProjectSessionRuntimeBundle.ts:225–229/:687` 消费handle.world及结构completion。MC-05仍按HostToolCheckpoint/context-scoped freshness maps归属，不造第二权威。 | 本文件早期“MC-03未实现/等E消费者”的描述是历史；本地结构迁移/consumer证据已交，不再等待旧签名。正式总表关闭由协调核对，不能由结构Port关闭nsjail/SDK实体/API或P0-32。 |

**本轮唯一新增动态门禁：native executionSignal真实前台取消。** 新增D既有专属测试`:283`：直接使用生产 `createNodeExecutionWorldBundle({sandboxMode:"danger-full-access", executionSignal})` 和真实Node子进程，无替换subprocess/provider。子进程先输出READY和PID，收到SIGTERM后输出STOPPING但等待临时release文件；在此屏障内验证原调用及world.dispose均未返回、PID仍存在，关闭后新execute被拒绝；放行后原调用以aborted结束，dispose完成时PID为ESRCH。原子进程由生产SubprocessPort的close完成屏障观察，不以signal发出视为已退出。测试finally释放gate、abort、await收尾并清除临时目录。

实际命令（Node22显式PATH、env -u NODE_OPTIONS）：`node --import tsx --test --test-timeout=15000 --test-name-pattern='execution signal cancellation waits for a real foreground child exit' tests/tool/D-phase1-execution-lifecycle.spec.ts`，exit0、**1pass/0fail/0skip**，约51ms；仅该新case执行，未重跑旧green。定向严格noEmit（ES2022/NodeNext/moduleResolution NodeNext/esModuleInterop/skipLibCheck/strict，入口同测试）exit0。两条生产settle warn是本例预期aborted诊断，没有隐藏失败。该证据是native Node真实OS进程退出与world fence，不是Linux/nsjail、cgroup enforcement、Gateway完整turn或远端provider认证；生产源码零修改。

**当前可用环境与不能外推的条件（本轮只读刷新）。**

| 条件 | 本轮实际结果/限制 |
|---|---|
| 现有jinan40连接 | BatchMode SSH成功，Linux x86_64；显式 `/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node` 为v22.13.0；`/home/liyishan/.local/bin/nsjail --help` 配原LD_LIBRARY_PATH可读。没有运行安装脚本/acceptance/provider任务。 |
| rootfs | `/tmp/pilotdeck-rootfs-acceptance-20261007-v3/pilotdeck-rootfs.json`可读，image=`wildclawbench-ubuntu:v1.3-tavily-pipfix-browser`、createdAt=`2026-10-07T07:59:51.560Z`、base=`/tmp/pilotdeck-rootfs-tools`。最初探测usr/bin/node不存在，随后按候选确认实际guest Node在usr/local/bin/node；不将错误候选路径当rootfs缺失。存在不等于当前运行可用或限制认证。 |
| cgroup | SSH当前为 `/user.slice/user-52005.slice/session-238030.scope`；root cgroup.procs不可写，controllers含memory/pids等；user app.slice/cgroup.procs可写。`pilotdeck-sandbox-delegated.service`、`pilotdeck-d-current-20261018.service`、`pilotdeck-d-current-full-20261018d.service`均not-found/inactive/Delegate=no。没有提供/选定当前专用delegated root，没有写controllers、创建service或执行cgroup.kill。app.slice写权限不证明专用子树/enforcement；此项阻断资源限制门禁，不将所有无cgroup的普通nsjail操作一概称不可运行。 |
| 历史真实Linux证据 | 当前远端仍可读取 `/tmp/pilotdeck-d-current-20261018-full-artifacts/environment.json`（commit=`44440c9fd23eacc73d0826e662f746bd28da5aa1`）和summary：overall=FAIL、68 mandatory=62PASS/2FAIL/3NOT_RUN/1N/A；build/performance/cleanup等PASS、focused FAIL。原两FAIL为LIFE-GATEWAY-CANCEL/LIFE-UNKNOWN-EFFECT，MODEL-A/B/RESUME未跑，完整细节沿 `docs/architecture/runtime-review-20261016/D/evidence.md`「Complete current-baseline acceptance run」。旧失败保留，不被本地新1/1覆盖；该提交归档不包含当前多组dirty。 |
| 最新源码到远端执行边 | 本轮未上传/构建当前dirty，不运行原安装/整套acceptance；现有本地历史built和远端历史归档不能相互拼成最新源码Linux通过。无明确当前独立源码/built及专用cgroup输入时，不拿旧产物补跑一次假冒当前门禁。准备路径与资源条件需准确交接后才做该边的定向复验；不是要求购买资源或开放后续阶段。 |
| 原件/旧SDK限制 | 原sandbox规范原件未定位、旧冻结peer/正式SDK实体入口与发行工件缺证沿原记录保留；E已记录entities source import缺失，未重复触发加载失败。普通工具主入口/结构对象通过不能替代SDK实体或规范未定义的隔离义务。 |

**当前收口结论。** D已交本地实现、原工具/收据/投影联合证据、MC-03及E消费边，本轮补齐一个native真实取消/exit门禁；P0-13/14/07适用完整组合和P0-28关键Linux当前源码/资源条件仍是部分完成/缺证，不能宣称D组或阶段1通过。无后续阶段、全量重扫、安装/部署、commit/push、shared dist/lib/lock或其他writer修改；日志两残留继续由B/E处理，不因本轮转任务标为关闭。goal实际null保持。

### 2026-10-20 11:51 阶段1 D有界Linux源码闭包与nsjail增量证据

按后续授权，仅在指定worktree准备D原P0-28/13/07所需测试与依赖源码闭包，上传到jinan40新独立临时目录并独立编译、执行不依赖cgroup的门禁。上节11:40「本轮未上传/构建当前dirty」是此前时点的历史事实；本节为新增执行证据，取代该子集仍无当前源码到Linux工件的状态，不覆盖其他未验收项。阶段2–5继续暂停；本轮无生产源码修改、其他owner写入、安装、服务创建、controller修改、部署、commit或push。

**源码、依赖与工件归属。** worktree=`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，branch=`standalone_alpha1_clean_1009`，基线HEAD=`44440c9fd23eacc73d0826e662f746bd28da5aa1`；执行输入包含当前dirty，不是HEAD-only。以两份测试为TypeScript program根，收集本地传递源码及package.json/tsconfig，共760文件，完整清单与dirty盘点保存在下述files.txt/snapshot.json；现有barrel造成闭包较大，不把文件数当功能覆盖数。其他owner可能并行修改，因此不宣称多次归档是同一瞬间的全仓快照。

- 本地打包目录：`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/pilotdeck-D-linux-20261020-dO5dNE`，保留source.tgz/source-v2.tgz与清单；第二次tar关闭macOS附加属性，首包Linux解包属性warning不是产品失败。
- 远端新根：`/tmp/pilotdeck-D-phase1-linux-20261020-KjwJMf`。`source`为首次闭包；`source-v2`为修正测试类型后按相同文件清单重新完整归档；`source-v3`为source-v2副本加生命周期测试修正，另留lifecycle-v3.ts。manifest.snapshots.overrides只登记显式测试修正，不能据此断言两次完整归档的其他dirty逐字相同。旧checkout和历史验收目录均未覆盖。
- 新目录的node_modules仅链接现有`/data2/liyishan/PilotDeck-OpenBMB/node_modules`；独立输出为built-v2/built-v3，无shared dist/lib写入。Linux x86_64，显式Node22.13.0；TypeScript5.9.3、@types/node25.9.1、ws8.21.0、yaml2.9.0、jsonrepair3.14.0、js-tiktoken1.0.21、MCP SDK1.29.0。17项依赖版本和realpath完整保存在dependencies.json。复用的`@pilotdeck/sdk`仍指向历史`/tmp/pilotdeck-d-current-20261018/packages/sdk`，不据此认证当前SDK实体或发行产物。
- nsjail=`/home/liyishan/.local/bin/nsjail`，LD_LIBRARY_PATH=`/home/liyishan/.local/lib`，rootfs=`/tmp/pilotdeck-rootfs-acceptance-20261007-v3`，guest Node实际为`/usr/local/bin/node`。没有配置cgroup或选择delegated root。
- 本地证据目录：[phase1-linux-20261020](../../architecture/runtime-review-20261016/D/artifacts/phase1-linux-20261020/)，含manifest.json、dependencies.json、files.txt、snapshot.json、三份build日志、三份TAP与cleanup.json；远端源码和built保留在上述新根。

**D测试增量与实际结果。** `tests/tool/D-phase1-tool-receipt-projection.spec.ts`新增可选`PILOTDECK_D_NSJAIL_JOINT=1`，实际probe/create生产NsjailSessionExecutionProvider并使用其world/workspace；默认native模式保留。原工具、A JSONL/recorder和B配对断言不降低；模型请求仍为fixture，写后取消及ack-loss仍为受控故障切点。新增`tests/tool/D-phase1-linux-nsjail.spec.ts`直接使用真实provider/world，未注入cgroup或替换子进程。

| 工件/门禁 | 实际结果与限制 |
|---|---|
| source首次strict build，build.log | FAIL：新测试native变量TS7034/TS7005 implicit any；补为ExecutionWorldBundle后重打包。不隐去首次失败。 |
| source-v2两测试strict独立build；source-v3生命周期strict独立build | 均exit0，build-v2.log/build-v3.log为空。是入口闭包编译，不是全仓构建。 |
| built-v2联合用例，nsjail-joint-v2.tap | 2pass/0fail/0cancelled/0skip，约2.985秒。真实nsjail文件写后取消仍保留原success、receipt与B消息各一次、无重执行；真实成功但durable-message ack丢失保持unknown/fenced，重开原JSONL owner查回同receipt/operation后恢复，saves=2、writes=1、executions=1，无turn_result。重开原writer不等于完整Gateway或sidecar进程重启。 |
| built-v2生命周期首次执行，nsjail-lifecycle-v2.tap | 0pass/0fail/1cancelled：Promise仍pending但event loop已结束。detached句柄unref导致测试缺少保活；这是该次测试harness限制，不能宣称生产取消缺陷已修复。 |
| built-v3生命周期，nsjail-lifecycle-v3.tap | 加测试专用keepAlive、阶段日志及READY/提前终止竞态诊断后，1pass/0fail/0cancelled/0skip，约1.101秒。真实前台READY后与detached、background task共同stop；前台拒绝、detached.exit与waiter均结束，detached PID查询ESRCH；旧world fs/shell拒绝，旧binding拒绝创建；新generation=2读取effect仍为once，旧task不可见；兄弟B仍能写入B active。readiness报告filesystemIsolation/processIsolation=true，只是probe与上述具体用例，不等于全隔离矩阵。 |
| 执行后独立进程检查，cleanup.json | 2026-10-20T03:48:45.866Z，pd-d-linux/pd-d-joint对应nsjail进程匹配为空。只说明该次匹配检查无残留，不外推为cgroup或任意后代进程穷尽认证。 |

**命令口径。** 以下为已执行编译参数和两次通过运行的等价复现命令；cwd分别为远端source-v2/source-v3、built-v2/built-v3。省略远端SSH包装，不以本地tsx代替远端独立built执行。source-v3编译只传生命周期入口并将outDir改为../built-v3；运行生命周期时不设置PILOTDECK_D_NSJAIL_JOINT，并设置PILOTDECK_D_LINUX_ARTIFACT_DIR以输出TAP诊断。

```sh
/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node node_modules/typescript/bin/tsc \
  --outDir ../built-v2 --rootDir . --target ES2022 --module NodeNext \
  --moduleResolution NodeNext --esModuleInterop --skipLibCheck --strict \
  --jsx react-jsx --noEmitOnError \
  tests/tool/D-phase1-linux-nsjail.spec.ts tests/tool/D-phase1-tool-receipt-projection.spec.ts

env -u NODE_OPTIONS LD_LIBRARY_PATH=/home/liyishan/.local/lib \
  PILOTDECK_NSJAIL_ROOTFS=/tmp/pilotdeck-rootfs-acceptance-20261007-v3 \
  PILOTDECK_NSJAIL_BIN=/home/liyishan/.local/bin/nsjail PILOTDECK_D_NSJAIL_JOINT=1 \
  /home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node \
  --experimental-default-type=module --test --test-timeout=30000 \
  --test-name-pattern='cancel after real file write|real success with lost durable-message' \
  tests/tool/D-phase1-tool-receipt-projection.spec.js

env -u NODE_OPTIONS LD_LIBRARY_PATH=/home/liyishan/.local/lib \
  PILOTDECK_NSJAIL_ROOTFS=/tmp/pilotdeck-rootfs-acceptance-20261007-v3 \
  PILOTDECK_NSJAIL_BIN=/home/liyishan/.local/bin/nsjail \
  PILOTDECK_D_LINUX_ARTIFACT_DIR=/tmp/pilotdeck-D-phase1-linux-20261020-KjwJMf/artifacts \
  /home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node \
  --experimental-default-type=module --test --test-timeout=30000 \
  tests/tool/D-phase1-linux-nsjail.spec.js
```

**阶段1结论更新。** P0-28对这两个入口的当前dirty闭包→Linux独立build→真实nsjail运行已有可归属工件；P0-13无cgroup的stop/exit、旧代拒新、新代文件及兄弟会话具体门禁，P0-07真实nsjail文件效果→取消/unknown→原owner查询具体边，最终新增3pass。它们是下层有限组合，不是历史`LIFE-GATEWAY-CANCEL/LIFE-UNKNOWN-EFFECT`原用例复跑，历史完整验收仍为FAIL（62PASS/2FAIL/3NOT_RUN/1N/A），两FAIL保留开放。cgroup memory/pids及资源回收enforcement、完整Gateway/sidecar取消替换与冷恢复、迟到import/完整隔离矩阵、真实模型、原sandbox规范/旧peer和SDK实体发行验收仍缺；P0-14 owner完整生产组合亦未由本轮关闭。D组、阶段1与全项目日志均不标通过，B/E最新两日志残留未重扫。开始/收尾get_goal实返null，保持不变。

文档收尾验证：D.md及两份D测试的`git diff --check -- ...` exit0；三文件均为untracked，逐文件另运行`git diff --no-index --check /dev/null PATH`，均无空白诊断、exit1仅表示存在文件差异。未重跑已通过用例，初次build失败与测试cancelled工件继续保留。

### 2026-10-20 原LIFE两门禁定向执行登记（执行前）

协调后续授权仅复核历史两FAIL原入口。`scripts/session-sandbox-acceptance.mjs:65`把`gateway-cancellation.json`映射到LIFE-GATEWAY-CANCEL/LIFE-UNKNOWN-EFFECT；二者由同一`tests/cli/session-sandbox-cancellation.spec.ts`测试及finally生成，不是两个独立测试。当前测试与历史归档`D/artifacts/remote-cancellation-source/source/tests/cli/session-sandbox-cancellation.spec.ts`实际cmp exit0，未编辑/替换断言。原断言为：观察A真实counter=1后abort；B正常完成、A非正常完成；close A再RECOVER完成且包含RECOVERED_ONCE；counter保持1、B文件仍B_UNAFFECTED。无memory/pids/cgroup断言；provider的cgroupV2Root是可选env，默认policy为network deny，无memory/pids限制，因此这两ID的原适用断言可在已授权无cgroup环境有界尝试。原整套脚本另有LIFE-FINAL-CGROUP-CLEANUP，仍缺专用delegation且本轮不运行；不把该整套条件移作本测试前置阻塞。

新增唯一writer依赖仅消费不改写：E的LocalGateway boot/config/registry/project/session组合、deployment与default factory、gateway/storage adapter及SOP host；A的session/subagent/goal/plan-todo owner；B的loop/module/tool投影及SOP loop；C原有model/router/telemetry闭包；D的nsjail/world/lease。D仅写打包/证据及本文件。因为sidecar路径通过import.meta URL解析、default factory动态import，显式编译根除原测试外加入`src/cli/pilotdeck-agent-loop-sidecar.ts`和`src/cli/pilotdeck-agent-loop-default-factory.ts`，不拿历史dist替代。TS program闭包837文件（含package.json/tsconfig），相对前次760清单新增79项，完整文件及dirty盘点登记manifest/added-files；包为新的完整当前dirty归档，不拼接两个不同时间旧built。

本地新包目录`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/pilotdeck-D-original-life-20261020-xzQRsG`；远端新独立根`/tmp/pilotdeck-D-original-life-20261020-ft9XIH`，计划source/built/artifacts均在其下，保留前次和历史所有目录。复用Node22.13.0、现有node_modules、nsjail、rootfs及LD_LIBRARY_PATH；明确unset cgroup、外部loop factory/transport覆盖，使用本闭包built sidecar，原CancellationModel仍为fixture，无真实模型/外部模型输入。不创建service、不写controllers/cgroup.kill、不安装/购买/部署，不运行整套acceptance或重跑刚通过三项。下步仅strict独立编译三根并运行原测试一次；新结果另追加，不改历史FAIL或harness失败。

### 2026-10-20 12:00 原LIFE首次复验与夹具诊断登记

837文件三根Linux strict独立编译exit0。未修改原测试首次执行0pass/1fail/0cancelled/0skip，总约31.786秒；首个断言失败为`A side effect did not start`，counter=null，原finally将两个ID均记FAIL。A/B均完成但无tool_call_started，未进入abort/close/RECOVER，故不能把本次提前失败说成历史Unpaired tool result已复现或修复。缺bundled skills/非Git临时目录有诊断，但未据此推断主因。

另建source-diagnostic/built-diagnostic/artifacts-diagnostic，原版保留；仅D新诊断测试副本增加安全标签计数和“已terminal但未写counter”早停，不等待同一30秒、不作门禁成绩。实际model-calls.jsonl顺序明确：同一fixture instance1，session_title_generation的LONG stage0、SHORT stage0先调用；随后主请求purpose=other_or_absent、tools=27，LONG/SHORT均stage1；A completed后早停，B亦completed。stream共4次，complete=0，无预发送拒绝/错误事件。原class提取探针也证明标题LONG消费stage0后主LONG不再产工具；以实际Gateway诊断为确认依据，不以静态猜测归因。

准确调用边：E `ProjectSessionRuntimeBundle.ts:505`构造默认title provider；A `TurnRunner.ts:806`起标题、`SessionTitleGenerator.ts:100`选择modelPort、`auxiliaryModelCompletion.ts:54`经统一stream执行；D原CancellationModel按messages标签共用stage、不识别辅助purpose。title走统一stream是已授权P0-18行为，不恢复complete旁路、不改任何生产caller。协调确认后批准最小D夹具兼容：原测试createLocalGateway增加既有`sessionTitleProviderFactory: () => ({ providerId: "fixture-null", generate: async () => null })`（同E-phase1-native-usage-projection模式）。原取消/B正常/close恢复/RECOVERED_ONCE/counter=1及90秒timeout全部不改，真实nsjail及stdio sidecar不改。

执行前登记：复验使用新source-v2（source副本仅覆盖该测试）、built-v2/artifacts-v2，同一远端独立根与依赖环境；先strict三根再原断言执行一次。旧source/built/artifacts、diagnostic、历史两FAIL与前次harness失败全部保留。当前本地证据目录`D/artifacts/phase1-linux-original-life-20261020/`留manifest/files/added-files及首轮与诊断工件；最终结果另记。

### 2026-10-20 12:03 原LIFE夹具兼容后原断言复验结果

source-v2只覆盖原测试上述一行，独立strict编译三根exit0。built-v2原测试 **0pass/1fail/0cancelled/0skip**，总约8.296秒（case约6.710秒），非timeout；原90秒及所有业务断言保留，未加入诊断早停。该版本已进入原适用路径：A发出bash、真实counter写成1后abort，A以aborted_streaming/aborted结束；B同轮正常completed/success，前两条A/B终态断言通过；close A后RECOVER发起，但“恢复turn_completed/completed”断言失败。RECOVER事件报`result_unknown`，原文为`Sidecar operation could not be confirmed: Sidecar terminal payload does not contain an AgentLoop result. Duplicate tool call: command`。finally实读counter=`"1"`，两个原case ID均记FAIL。RECOVERED_ONCE、最终counter断言和B最终文件断言因前一断言失败未执行，不将counter工件观察冒称这些后续断言通过。

这是真实nsjail/stdio下、**夹具兼容修正后原断言复验失败**；不是替代子集改名。历史归档原错误是Unpaired tool result: command，本轮为Duplicate tool call: command，不能视作同一根因已经证实，也不关闭历史两FAIL。cgroup在本测试没有配置、没有触发专用资源门禁；当前失败不归因于缺cgroup、rootfs、外部模型输入或类型编译。标题抢stage已由独立诊断确认并仅D夹具修正；主模型保持CancellationModel，生产title统一stream不变。

**跨writer准确交接，不代修。** D fixture的LONG与RECOVER均复用tool id=`command`；B `src/agent/runtime/context/ContextStore.ts:169`拒绝前一次call尚无result时再出现同id，`:173`为另一unpaired-result分支。B `AgentLoop.ts:458`初始化ContextStore，`:227`经appendLoopContext写assistant；`src/agent/runtime/context/loopContext.ts`执行append validate/apply。E transport `src/agent/modules/transport/agentLoopSidecarClient.ts:1365–1372`的readTerminal发现缺AgentLoop result并附带该duplicate错误，随后映射为unknown；A `src/agent/turn/TurnRunner.ts:586/611/636/334`与E Gateway pump日志保留AGENT_LOOP_RESULT_UNKNOWN。这些是当前源码的抛错/包装位置与实际事件相符的交接边，**不是完整调用栈或canonical history根因证明**。原测试finally删除pd-cancel目录，现有工件没有完整原writer历史，尚不能裁决旧call未结算、恢复seed重复或fixture跨turn id策略各自责任；不在无证据时修改A/B/E生产或再改fixture id取得green。后续应由原owner对取消时原call/result与恢复输入做同operation核对，D保留失败。

**工件与复现。** 本地目录[phase1-linux-original-life-20261020](../../architecture/runtime-review-20261016/D/artifacts/phase1-linux-original-life-20261020/)保存：manifest.json（837清单/79新增/dirty/owner依赖）、files.txt、added-files.txt；artifacts（未改原版build-result/run-result/environment/dependencies/TAP/gateway-cancellation）、artifacts-diagnostic（build/TAP/model-calls.jsonl/result）、原诊断测试副本、artifacts-v2（build.log/result.json/TAP/gateway-cancellation）、cancellation-fixture-v2.ts及cleanup记录。远端新根全部source/built版本继续保留；source.tgz保留原版输入，source-v2只覆写单行夹具。D打包/运行脚本位于前次phase1-linux-20261020目录下prepare-original-life.cjs、run-original-life.cjs、diagnose-original-life.cjs、run-original-life-v2.cjs、finalize-original-life.cjs、cleanup-original-life.cjs；有具体编译参数、env清理、cwd及输出目录，不依赖旧dist。

编译沿11:51 strict参数，入口替换为原测试、sidecar及default factory，outDir对应../built或../built-v2。运行使用显式Node22.13.0，`--experimental-default-type=module --test --test-timeout=100000 tests/cli/session-sandbox-cancellation.spec.js`；原case timeout仍90_000，外层exec仅115秒保险。rootfs/nsjail/LD_LIBRARY_PATH及现有node_modules同前，unset NODE_OPTIONS、cgroup root、外部factory/transport/sidecar覆盖；PILOTDECK_ACCEPTANCE_ARTIFACT_DIR分别指向全新artifacts/artifacts-v2。不运行session-sandbox-acceptance.mjs整套。

清理：首个cleanup-final.json的ps筛选误匹配读取命令自身，保留该诊断；改用独立脚本查询后，cleanup-final-v2.json于2026-10-20T04:02:29.103Z对新根及三个pd-cancel目录匹配的nsjail/sidecar进程为空。未kill其他任务、未写cgroup或服务。当前结论：可用无cgroup环境能够运行这两个ID的原适用断言，当前dirty加最小D夹具兼容后仍失败在恢复阶段；不是全Linux环境不可用。历史完整FAIL、首次harness/type失败及本轮原版/诊断/兼容后失败全部保留；无新增pass计入前次下层3pass，D组/阶段1不关闭。

协调后续要求的原native transcript摘要：2026-10-20T04:03:38.743Z只读确认v2临时根`/tmp/pd-cancel-B13B3w`及sessions均不存在；原测试finally已删除，artifacts-v2仅有build.log、gateway-cancellation.json、original-life.tap、result.json，没有另存native transcript。故A LONG取消后、close前、RECOVER前三时点的entry kind/sequence/turn/toolCallId/outcome及tool_result_message/compensation结构**原证据不可取**，不能从Gateway事件倒造native entry或断言没有result/compensation。准确机器记录为本地证据目录native-transcript-availability.json。当前只能消费已有Gateway终态、tool_call_started、counter=1和duplicate错误，尚不能区分pending缺result、hydrate重复call或固定command跨turn碰撞；不单为摘要重跑，不改fixture ID，不放宽恢复/counter断言。B已由协调接手原配对边，等待其实际定位/修复交接后再评估定向复验。

本轮收尾：tracked测试diff仅增加null标题provider一行；`git diff --check -- tests/cli/session-sandbox-cancellation.spec.ts docs/plan/phase-1/D.md`无诊断exit0；untracked D.md另作no-index空白检查无诊断exit1（存在文件差异）。所有SSH/build/test进程已返回，不保留运行中验证任务；get_goal实返null，未伪造complete。未跨聊发消息、未写其他owner生产，阶段2–5保持暂停。

### 2026-10-20 D-owned最终handler表实施前登记

按当前catch-logging.md仅核对D全部生产目录、interaction、rootfs与随包skills；src/runtime仍按06:14明确归E，只列例外不重扫；ConcurrentToolScheduler沿B原writer。当前机器定位附录`D/artifacts/D-catch-final-20261020/inventory.json`不设自动PASS，后续逐分支判读表另交。desktop/runtime仅package/lock，生成.runtime、vendor、依赖/测试/fixture/verify脚本和skills自测/starter明确排除。最近Linux工作没有生产接线修改，仅D测试；当前SessionExecutionLease/Host/Tracking/Module、world/ports等新增生产实体仍纳入本次盘点，不用旧行号替代。

本轮实际新增日志修正登记：executeCode.listen与SessionEgressProxy启动listen的error回调当前只reject；DetachedShellPort Windows taskkill error分支仅fallback再次失败才记，需本分支warn；desktop main.launchGateway旧进程已替换分支直接return，需debug。NsjailCgroupLease kill/remove幂等ENOENT与Provider generation首次缺失应debug，异常仍warn；desktop开发态check为预期debug。ToolRuntime四处日志把call.id伪填operationId，移除该字段（保留toolCallId，原RuntimeObservation关联继续由原scope提供）。本轮只改这些D文件日志，不改控制流、原错误、取消、聚合或功能。针对新增/改级别边做最小测试；旧green不重跑。其他owner生产不写。

实际get_goal返回null后，按用户最新分组目标create_goal成功：status=active、createdAt=1792469397、无token_budget，objective为D阶段1P0-13–14/07工具执行侧/28已授权验证及catch逐handler收口。不是仅文档goal；原Linux两FAIL与待B交接、cgroup/完整适用验收缺证均保留，不能因本轮日志表完成将组goal标complete。

逐handler核对进一步确认桌面既有reportError/console.error及Gateway文件日志会记录原Error/message；本轮在D的main、linuxCaptionPopup、preloadChrome和两个打包脚本把这些纯诊断改为既有本地安全helper（warn/error；renderer保留console渠道），业务status/dialog仍用原detail。不修改用户可见错误或技能CLI原结构化错误协议，不把协议输出算新增安全诊断。C#/Python既有用户状态文本单独在表中标明，不能由helper安全性外推。仅纯日志的最小字段修正，不开功能任务。

最后增量实施前登记：desktop main.findFreePort首次error当前只选备用端口，补EADDRINUSE debug/其他warn，原随机范围/递归resolve不改；logDesktopCatch支持可选原文件sink，main三处沿原this.log落盘，日志失败不覆盖业务路径。D-owned `src/lsp/provider/NodeStdioLspProvider.ts` handleMessage远端error响应目前只pending.reject，补warn及原requestId，保留同一新建LspError对象传递与原删除pending顺序。正常HTML/YAML parser诊断数组不作异常catch扩展，不写其他writer。

### 2026-10-20 D最终handler表交付与验证限制

交付：[coverage.md](../../architecture/runtime-review-20261016/D/artifacts/D-catch-final-20261020/coverage.md)、同目录inventory.json/handlers.txt/review.json及validation.json；枚举脚本与render脚本在D目录。229个JS/TS/HTML/Python维护文件（其中Python21）枚举408行：catch199、Promise.catch65、then.reject13、error.event25、allSettled19、Python except87；另16个非JS文件人工复核，附43行非JS/等价error/传播/正常业务排除说明，总表451行。数目是位置条目而非独立功能覆盖；B scheduler的1行仅盘点不写入，src/runtime仍归E不扫描。4处嵌入源码分别为guest launcher、Nsjail fs worker、sqlite probe及slides heredoc；String.raw正则不再误当程序。48项排除逐项列出；零handler文件单列。desktop/runtime实读只有package.json与pnpm-lock.yaml。

人工复核依据是handler本体、原重抛/返回/fallback/聚合消费和实际caller，不按日志关键字设置PASS。表中记录原function/当前行、日志调用及级别表达式、原可用字段、RuntimeObservation关联或无scope fd2、控制语句、guard和验证限制。main生命周期/tray的委托reportError已查实际main接线；updates的failure及listen的onError按命名回调实际函数体展开；allSettled逐个区分已有then拒绝记录、聚合日志和纯排空。原CLI stderr JSON、C#/meeting status、既有setGatewayState send失败文件日志保留并单独标明，不能由新增helper的字段限制外推为原输出全部相同。日志helper最后失败guard不递归。正常parser诊断不是吞错catch，未为此扩功能。

本轮新增生产修正仅本节及实施前登记的D文件日志：启动listen、taskkill fallback、superseded早返、首选端口、LSP响应error补漏；ENOENT/开发探测级别、ToolRuntime四处伪operation字段纠正；桌面纯诊断复用helper且三处旧文件日志沿原this.log sink。原业务detail、reject/throw对象、返回、fallback/取消/重试/聚合不改。没有跨owner写生产、写shared dist/lock或修改LIFE固定command ID。

**本批新增测试最终9个不同case分别通过，未重复整套或旧green。** 首轮5项4pass/1fail：updates测试loader缺node:crypto支持，修正createRequire后只跑失败项1/1；第二批3项2pass/1fail：测试误读data.toolCallId，实际logger合同为data.fields，修正后仅失败项1/1；新增LSP1/1。启动listen用实际RuntimeObservation核对原operation且同一错误reject、成功移除listener；taskkill callback保留fallback；superseded保持早返；development不访问provider；cgroup仅catch-body VM核对ENOENT debug/EACCES warn原重抛；桌面sink不丢原输出且sink失败隔离；首选端口保留备用范围/resolve；ToolRuntime四处保留真实scope operation及独立toolCallId；LSP原requestId/业务错误detail/reject语义保留且诊断不含响应文本。VM/模块mock不是Windows/cgroup/Electron/外部LSP实机认证。

desktop tsconfig noEmit最终exit0；新test与七个本轮src入口strict ES2022/NodeNext noEmit首次仅测试EventEmitter mock this.emit类型TS2339，补显式this:EventEmitter后exit0；最后新增LSP/test strict独立exit0。两个修改的desktop打包脚本node --check exit0。validation.json是实际工具返回摘要，不伪造首次失败TAP文件。没有重跑此前D-catch、skills、desktop或Linux green suites；静态451行不能称为451处故障注入通过。

最新只读消费B.md「P0-07 Duplicate原事实定位与E依赖交接」：B新本地TCP事实复现1/1证明原调用结果因已取消callModule边未送到配对/持久化，交E原transport owner处理；这是缺陷复现通过，不是产品修复或D Linux通过。当前E.md尚无该修复交付，D不盲跑原Linux，不用新fixture ID/放宽断言取green。历史62PASS/2FAIL/3NOT_RUN/1N/A、原版标题抢stage、兼容后Duplicate及缺native transcript证据均保留。待实际修复交接后按原LIFE入口独立打包/编译复验；cgroup资源enforcement、完整生产组合及其他适用验收仍开放，D实际goal保持active，阶段2–5未启动。

收尾实际检查：本轮13个tracked生产文件scoped git diff --check exit0；10个新增helper/test/脚本/文档/JSON/TXT逐文件no-index --check无空白诊断（exit1只表示新增差异）。451个review ID无重复，408个inventory ID逐个都有对应review行，121个已扫描文件无本表handler。branch=standalone_alpha1_clean_1009，HEAD=44440c9fd23eacc73d0826e662f746bd28da5aa1；保留其他writer dirty。get_goal实返active，无预算；没有update_goal complete或blocked。所有本轮验证进程均已结束，无commit/push/deploy。

### 2026-10-20 P0-14 同链WebSocket答复与工具收据门禁实施前登记

继续goal先核对B/E最新交接：B已定位取消恢复原transport缺口，E尚无修复交付，原Linux不重跑。本轮独立推进原P0-14/07缺证，只改D独占`tests/tool/D-phase1-tool-receipt-projection.spec.ts`及D记录。复用既有真实Node fs/内置write_file、HookRuntime/LifecycleRuntime、PermissionRuntime/ToolRuntime、A JSONL/receipt及B ContextStore/ledger组合；fixture允许注入实际GatewayInteractionCoordinator原bus，不改其生产owner。新门禁经真实localhost WebSocket/server/client/RemoteGateway完成原binding断连、reconnect pending replay与permissionDecide，分别验证新binding允许一次、owner关闭拒绝迟答、期限到期拒绝迟答。请求由原hook实际注册，pending通过reconnect响应送到客户端；不是完整submitTurn模型/事件流，不伪造生产turn终态或宣称完整Gateway生成/替换。旧green不复跑，固定timeout/清理和实际零写/一次写/原receipt配对断言不放宽；无新生产实现、wire或store。

### 2026-10-20 P0-14 WebSocket与实际工具收据同链结果

上一goal turn为生产日志修补/逐handler交付及验证进展；本轮继续补原P0-14/07已列缺证，不把等待交接称为verified wait。新测试三案最终均通过：allow、owner-close、timeout。实际命令`node --import tsx --test --test-timeout=15000 --test-name-pattern='WebSocket permission reconnect' tests/tool/D-phase1-tool-receipt-projection.spec.ts`第三轮3pass/0fail/0cancelled/0skip，约2.651秒；旧四案和Linux green未运行。随后仅给owner-close/timeout添加原错误分类与reason断言：timeout1/1通过；owner-close最初期待permission_required错误，实读ToolRuntime原分支按generation_retired为permission_denied，校正测试后只跑owner-close1/1通过。没有修改生产分类或降低零写/receipt断言。

首次0/3为新router fixture缺sessionCount，WS hello在describeServer失败；补最小sessionCount=0后第二轮0/3为测试把初始无pending绑定期待成reconnected，原InteractionReconnect明确no_pending且建立binding，修正该初始expectation。两次失败均发生实际工具前，不归因于生产权限实现。机器结果摘要[results.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-permission-websocket-joint-20261020/results.json)保留次数、原错误与限制，不倒造TAP。定向strict ES2022/NodeNext noEmit已通过（入口同测试），末轮类型/空白收尾另见下文。

同一测试链实际核对：真实localhost WS hello给原binding，断开后GatewayInteractionCoordinator清binding但原hook pending仍1、controller未abort且writes0；第二连接按previousBinding重连，原requestId/toolCallId经WS replay返回。原旧binding allow delivered=false。allow案新binding delivered=true、实际内置write_file写一次、remember规则一次；owner-close调用实际coordinator.closeSession后新binding迟答false、permission_denied/reason含generation_retired；deadline案原hook1秒到期后迟答false、permission_required/reason含timed out。两拒绝案无文件、零remember。三案均走原ToolExecution/CommitLedger/A writer，raw tool_result1、step_completed1、tool_result_message1、receipt与原operation关联、B ContextStore配对各一次，无重复结果或工具执行。

边界：router仅为WS hello提供sessionCount，hook emit为fixture成功，实际pending由reconnect响应传输；没有跑完整Gateway submitTurn/模型/生产CLI generation retire或unload/replace资源树。coordinator.closeSession虽使用generation_retired理由，其动作是实际interaction owner关闭，**不认证生产执行generation已被替换**。因此本轮关闭的是此前“WS答复和文件/receipt分离”的这条本地组合缺证，P0-14完整owner卸载/执行generation替换仍开放；原Linux两FAIL、cgroup enforcement、规范/旧peer/SDK限制不变。E尚未交付原LIFE transport修复，不盲重跑、不跨写生产。goal保持active。

本轮最终收尾：新断言完成后的同入口strict noEmit exit0，3个新增文件逐文件no-index空白检查无诊断（exit1表示差异），results JSON可解析；最后D.md追加另核对。所有测试/编译session均已结束。只有D测试/证据/本记录变更，无生产修改、commit/push/deploy；get_goal实际仍active，未调用complete/blocked。

### 2026-10-20 P0-14 真实session关闭与重建增量实施前登记

新增D独占`tests/tool/D-phase1-gateway-permission-generation.spec.ts`，来源仍为P0-13/14的owner关闭、执行generation失效及迟答门禁。消费E原createLocalGateway/SessionRouter/ProjectSessionRuntimeBundle的生产关闭与重建接线、原session permission/lifecycle/scheduler与内置write_file；测试AgentLoop runner只发起工具调用和返回fixture终态。注入host测试provider，以原generation binding创建真实native world并记录stop/dispose/write，不声明OS隔离能力。验证原pending关闭后迟答false、零写/remember、旧world拒绝调用；同session新generation独立pending，旧答复不能授权，新答复仅一次写入。只写D测试/证据/本文件，不写E/A/B生产；不以此代替模型、sidecar或Linux原LIFE。

增量登记：同一测试参数化实际Gateway.closeSession与closeProjectSessions两个入口；后者按原resume=true恢复项目后才重建session。首个session案动态1/1通过；首次strict发现canPrompt可选布尔及错误读取普通permission_request顶层toolCallId，修正为明确布尔、原result.toolCallId及事件toolName，不把两个undefined相等当关联证据。追加原关闭结果error/固定write ID断言后两案一起运行，此次重跑由新增断言覆盖而非重复旧green。

### 2026-10-20 P0-14 真实关闭及执行代次重建结果

新增两案实际最终通过：session close与project close/resume。原createLocalGateway.submitTurn建立真实session，原session scheduler→ToolRuntime→PermissionRuntime→lifecycle→Gateway hook/bus实际发出pending。两个原关闭入口均使原signal abort、原工具仅返回一个error、旧handle dispose一次，文件写0、remember0；保留旧world.fs引用调用被拒绝、无stale文件。再次submit同session时原持久generation分配递增1，新requestId独立，旧请求allow/remember迟答在重建前后均false；新原signal有效、零写/零继承write grant，答新请求allow后实际内置write_file写一次、原result success一次且toolCallId仍固定write，remember一次，重复新答复false，最终新handle dispose一次。

结果摘要[results.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-gateway-permission-generation-20261020/results.json)。首个动态1/1约1.346秒；增加project参数及原结果断言后2/2约2.155秒。第二次strict只报Gateway可选closeProjectSessions未收窄；捕获bind并assert.ok后strict ES2022/NodeNext noEmit exit0。该fixture实际调用方式变更后同两案dot reporter exit0（..），不同case仍仅2，不累计为5。此前首轮strict三条测试诊断全部保留，未修改生产方法或协议。没有重复旧WS/receipt/Linux green。

准确边界：runner是fixture，主动调用原session scheduler，返回success仅fixture控制输出，不认证生产取消终态。provider是host fixture，真实native world/fs具关闭准入但不声明OS隔离；持久workspace按原合同跨generation复用，不据此声称存储复制隔离。project close/resume认证原session控制路径，不等于ProjectRuntimeRegistry卸载/配置热替换；无模型、stdio sidecar、WS、Linux/cgroup或本案新receipt/ContextStore断言。此前WS+receipt同链证据保持自身边界，不能自动与本案合并为所有层单链。P0-13 late import/完整矩阵、P0-14 runtime热替换组合和P0-28限制仍开放。E最新原LIFE修复交接未出现，不重跑原两FAIL、不改变历史结果，不调用complete。

### 2026-10-20 P0-13 晚到import真实文件增量实施前登记

上一goal turn真实session/project关闭两案为进展。本轮核对B/E当前交接仍无原LIFE transport产品修复，不盲重跑。新增D独占`tests/tool/D-phase1-import-generation.spec.ts`，沿P0-13旧import不能跨代写来源，组合原createNsjailAttachmentDeliveryPort、fenceNsjailSessionPort、world owner、SessionExecutionProviderHost及SessionExecutionLease。host fixture provider用实际Node fs映射代替nsjail FS worker，仅在已完成mkdir/尚未write处设门；验证关闭在途成功复制与原写错两分支、Host拒同key新代、旧结果不重新交付、释放后新provider/新generation独立复制及旧引用拒新。只改D测试/证据/本记录；不变生产协议/所有权，不将fixture映射当Linux/nsjail运行。

### 2026-10-20 P0-13 晚到import文件与Host/lease组合结果

新入口首轮**2/2通过**，0fail/cancelled/skip，exit0约263.435ms；同入口依赖闭包strict ES2022/NodeNext noEmit首轮exit0。命令`node --import tsx --test --test-timeout=15000 tests/tool/D-phase1-import-generation.spec.ts`。两案复用原attachment adapter执行实际mkdir/writeFile；已mkdir后暂停，lease.release关闭原world而等待原import，Host.replace后同key generation2仍session_conflict且replacement create0，旧import新调用立即拒绝。释放门后成功案实际复制一次并在旧dispose前完成，但原session完成guard拒绝交付旧结果；失败案保留同一原Error且copied0。随后旧dispose先于新create，新generation实际导入新bytes到原UUID独立路径，旧引用拒新且目录/新文件内容不变，重复release不重复dispose。

工件[results.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-import-generation-20261020/results.json)。本案补足此前“只有延迟Promise、未写文件”的局部缺证；仍为host fixture provider+原attachment/fence/world/Host/lease组合，非NsjailProvider/FS worker/真实Linux。generation2由测试显式传入，不认证CLI原持久分配；CLI持久递增证据仍是上一独立入口。不是Gateway uploaded-attachment admission/lease全过程，也无模型、sidecar或receipt/ContextStore新断言。已接纳复制允许在release前完成，不伪称关闭瞬间回滚/删除。未发现需改本条生产实现的反例；本轮仅D测试/证据/记录，无生产代码、安装/commit/push/deploy或阶段2–5。原LIFE两FAIL与cgroup/完整矩阵限制不变，整体goal保持active。

### 2026-10-20 P0-13 Gateway上传导入关闭组合实施前登记

上一turn晚到import两案是实际进展。本轮新增D独占`tests/tool/D-phase1-gateway-import-drain.spec.ts`，消费E原createLocalGateway/uploadCreate/uploadPart/uploadComplete/submitTurn/closeSession与原上传lease编排，host fixture provider用原attachment adapter+session fence+world及真实Node文件。在原mkdir后write前设门，确认生产关闭等待实际导入排空、旧turn不会进入runner，随后同session原持久generation递增、新上传引用经原组合可读。runner/provider仍fixture，不改E/A/B生产，不认证Linux/sidecar或上传内部持久收据。B/E最新仍无原LIFE修复交接，历史两FAIL保持。

协调最新精确依赖回执已接收：E正式承接原callModule取消提前拒execute_batch及后续persist被abort门禁拒绝，尚无产品通过证据；继续本已登记组合，不重跑Linux。E实际交付后原入口复验必须保留native Transcript取消前/取消后/恢复后三时点，不让finally删除唯一证据。本新入口首轮动态1/1及strict exit0，但出现旧turn failure status写入writer.lock EEXIST及close诊断；仅将文件排空断言计局部通过，不把该日志吞成完整关闭成功。新增原UploadStore lease acquire/release计数与关闭中第三次submit拒绝/零新generation断言后再运行。

### 2026-10-20 P0-13 Gateway上传组合结果及准确剩余边

本新入口最终**1/1通过**，0fail/cancelled/skip，exit0约1.677秒；最终同入口strict ES2022/NodeNext noEmit exit0。三次运行分别为初始文件链1/1、补UploadStore lease计数/关闭中准入1/1、补真实lease文件存在/删除1/1；不同case仅1，不累加为3。原UploadStore通过host option注入，原acquireAttachmentLease只在test wrapper计数并委托，未使用替身上传或伪造lease释放。

实测：uploadCreate/Part/Complete后submit进入原session导入；实际mkdir后暂停，旧runner0/写0/lease release0。closeSession已进入handle.dispose但未返回；同期submit返回session_busy，generation仍1、acquire仍1、runner0。释放写门后原复制完成且内容可读，旧session完成guard拒绝结果，原turn返回gateway_submit_failed、runner仍0，旧handle dispose1，原upload lease release1且原lease文件ENOENT。随后同session原持久generation为2，原upload再次实际import至独立UUID路径，其内容经原attachment composition进入fixture runner一次；无error且turn_completed一次，新lease release1并实际删除，最终两handle各dispose一次。

**剩余准确交接（E/A，D未跨写）：**三次均观察旧import失败后原Gateway failure status持久化触发JsonlSessionPersistence.acquireLock EEXIST，随后GatewaySessionHistoryBundle.recordStatusMessage、persistence.close及InProcessGateway.recordGatewayStatusMessage记录失败。当前closeSession先router.close；pump catch并行走旧turn failure status，history在无live storage时新建storage.restore取writer。仅凭日志尚不能证明具体哪个owner持锁，不能断言是残留锁或直接删除/绕过原exclusive writer。E需核对Gateway/history实际关闭与写入顺序，A核对原writer lifetime；本用例保留该观察，不以文件/lease断言PASS宣布状态持久化或完整关闭验收通过。源位置与原操作名列于[results.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-gateway-import-drain-20261020/results.json)，为工具实返摘要，不倒造raw TAP/native Transcript。

本案仍是native provider/runner fixture加实际Gateway上传/关闭编排，无模型/stdio/WS/Linux/nsjail/cgroup；不替代LIFE或receipt/ContextStore联合验收。协调新回执已记录，待E实际transport产品修复再跑原Linux，必须留原Transcript三时点。没有新生产修改、跨聊消息、安装/commit/push/deploy或阶段2–5。所有本轮test/strict进程已结束，整体goal保持active，未complete。

### 2026-10-20 P0-13/14 原dirty recreate顺序定向事实复现登记

上一turn上传编排与lease删除门禁有进展，仍有E/A failure status锁边。本轮只在D原`tests/tool/D-phase1-gateway-permission-generation.spec.ts`增加`diagnostic records production dirty recreation conflict before old execution lease release`事实案，旧两案不重跑。原权限deny完成后保留live session，原reloadExtensions(project)退休project runtime并标dirty，下一submit触发原recreateSession。该函数当前先prepare取新execution lease，再调用releasePrevious；注入D原SessionExecutionProviderHost以执行真实同key双活保护，记录原error/handle/runners/write/dispose次数。若稳定复现，属于E原装配顺序缺口，不放宽Host/Nsjail拒双活或更换session key取green。此诊断PASS不代表replacement验收PASS；只写D测试/证据/本文件，不改E生产。

### 2026-10-20 P0-13/14 dirty recreate实际失败交接E

定向新诊断首轮**1/1通过**、0fail/cancelled/skip，exit0约2.894秒；同入口strict ES2022/NodeNext noEmit exit0。**产品replacement仍FAIL**：原permission deny delivered=true并完成旧turn后，reloadExtensions(project)原invalidate/markDirty；下一submit实际取generation2，原Host拒绝session_conflict，Gateway映射gateway_submit_failed/message=`Session already active`。provider create仅1、旧dispose0、runner仅原1、replacement permission0/terminal0、实际write0。旧request迟答allow仍false，最后显式close旧handle dispose1。旧session/project close两案未重跑，不将本案计为第三个替换PASS。

根因当前源码行已核对：`ProjectSessionFactory.ts:190`在releasePrevious:195前调用prepare；`ProjectSessionRuntimeBundle.ts:225–228`在prepare内取新session execution lease；`SessionExecutionProviderHost.ts:38`正确拒同key双活，`NsjailProvider.ts:149–151`同样拒绝但本次未运行Linux。来源仍原P0-13/14执行generation替换门禁，不是开放搜bug。工件[results.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-dirty-recreate-20261020/results.json)保留原错误与精确计数。

**交E唯一装配writer：**在原ProjectSessionFactory/RuntimeBundle/Router接线下，保留原snapshot、停止接纳/实际drain并释放旧execution owner后再为同sandbox key取新lease；保持原storage单writer、主错/rollback聚合，不让新prepare先撞旧active。D不改E文件，不削弱Host/Nsjail排他、不换session key或改错误为成功。E实际修复交付后，D将本诊断的缺陷期望替换为目标重建断言并验证old dispose→new create、新generation权限与effect一次、旧权限/能力拒绝及失败清理。本案旧permission已deny完成，不认证活跃ask被刷新时的所有权语义。

目前仍有三个独立未闭边：E原LIFE transport取消收尾修复（协调已正式交，未见产品交付）；本条E dirty recreation顺序；上一turn E/A旧upload failure status writer锁竞争。P0-28 cgroup enforcement/规范与旧peer/SDK适用限制保持，不能以本地诊断替代。无生产修改/跨聊消息/commit/push/deploy，无阶段2–5；整体goal active，未complete。所有本轮test/strict进程已结束。

### 2026-10-20 E取消排空交付后原Linux复验登记

协调最新正式交付E server修复，解除此前等待：已读E.md末节与callModule实际代码，已接纳execute/execute_batch等待原reply，仅同stream已返回toolCallId收尾persist跨取消，新业务仍拒绝，EOF/writer失败unknown。D继续原入口，不用E普通文本RECOVER代替真实Linux工具恢复。新增D独占`tests/tool/D-native-transcript-evidence.ts`及专项；原D cancellation测试只追加只读字节留证与异常清理保护，null title、command ID、90秒及原全部断言保持。采样before-abort、after-cancel-before-close、before-recovery、after-recovery，异常和finally dispose前后另存；不打开第二writer、不解析修补原JSONL，活跃采样不声称原子checkpoint，复制失败保留原临时根。独立新源码闭包/新built，不复用built-v2；历史失败保留。只运行原Linux入口，失败交具体第一差异，不扩资源/开发。

### 2026-10-20 12:52 E修复后原Linux两LIFE门禁复验通过

**本次实际结果：LIFE-GATEWAY-CANCEL=PASS，LIFE-UNKNOWN-EFFECT=PASS。** 两个原ID共用原`tests/cli/session-sandbox-cancellation.spec.ts`的一个TAP用例，实际1pass/0fail/0cancelled/0skip，exit0，总约10.537秒；不是两个独立测试运行。新独立strict三根build exit0，未复用旧built-v2。原assert调用AST与CancellationModel类逐字对HEAD核对一致，固定command ID、90_000 timeout及null title保留；没有换ID/放宽恢复或副作用断言。LONG真实counter=1后取消，A异常结束/B正常结束；原close后RECOVER实际执行bash并输出RECOVERED_ONCE，最终counter=1、B文件B_UNAFFECTED，全部原断言到达并通过。

**输入与工件。** 指定worktree/branch/HEAD不变，最新dirty闭包841文件，含E已交server及当前依赖。新本地根`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/pilotdeck-D-life-drain-20261020-iWT4sm`保留source.tgz；新远端根`/tmp/pilotdeck-D-life-drain-20261020-Lbc7a8`保留source、built、artifacts、打包manifest及runner。完整本地证据[phase1-linux-life-drain-20261020](../../architecture/runtime-review-20261016/D/artifacts/phase1-linux-life-drain-20261020/)，包括manifest/files、实际测试与server/helper输入副本、build.log、environment.json、原TAP、gateway-cancellation.json、native-summary.json及六份原chat字节副本。脚本为D/probes下prepare-original-life-drain.cjs、run-original-life-drain.cjs、finalize-original-life-drain.cjs；新代码手改均apply_patch。tar默认locale warning未影响归档/提取或exit0，不计产品失败。

**原native Transcript，不再被finally删除唯一证据。** before-abort/after-cancel-before-close/before-recovery/after-recovery/finally前后分别为19/24/24/58/58/58条A entries，B也同时按原chat树复制。LONG turn=`813f5250-da06-404f-bc53-06b40030a035`：seq16 assistant(command)、17 tool_call(command)、20 tool_result_message(command)，raw为原bash error `Subprocess execution was aborted.`，随后21 agent_loop_operation_terminal outcome=cancelled/result=aborted、22 step_completed、23 turn_result aborted。取消时没有独立raw tool_result entry，原结果在seq20 message.raw中，未补写entry/补偿。恢复turn=`267f9f1a-f3bd-4ccf-b3ef-be942233ad22`首个原model_request输入明确有旧command call/result各1；新seq40 tool_call仍command，43 raw tool_result success/exit0/stdout=RECOVERED_ONCE、45 tool_result_message，55 completed terminal、57 success turn_result。旧结果配对先落盘再恢复，不是普通文本RECOVER。原字节保留，无第二writer/历史修复；live采样只读复制不宣称原子checkpoint。

留证工具本地专项首次1/1通过及strict exit0，验证部分JSONL尾原字节、不覆盖前一时点、子目录与source删除后可读；远端原三根strict含实际测试/helper通过。六次复制evidenceErrors=[]。最终native-summary附加原JSONL解析核对、恢复实际输入配对与输出断言全部通过；进程只读检查该远端根及`/tmp/pd-cancel-HkeYI5`关联nsjail/sidecar为空，原临时根已删除，finally后副本无writer.lock。所有本轮SSH/test/build session均已返回，无kill其他任务。

**结果边界。** 历史62PASS/2FAIL/3NOT_RUN/1N/A、原标题夹具问题和兼容后Duplicate失败工件全部保留，不改写历史总表、不由本次定向两PASS推算全套新总数。本次只证明当前源码真实Linux/nsjail/stdio下原两个LIFE门禁，模型仍CancellationModel；无cgroup配置/enforcement、真实远端provider或阶段2–5。dirty recreate顺序及upload failure-status writer锁边仍独立未闭，不由LIFE通过覆盖。无生产新改、shared dist、安装/部署/commit/push或跨聊消息；整体D goal仍active，不complete。

### 2026-10-20 P0-13 真实nsjail晚到导入实施前登记

上一turn原两LIFE通过为实际进展；当前E记录与原Factory仍未交dirty recreate顺序修复，upload failure-status锁边无新交付，不重跑旧green。本轮沿P0-13 world/import原缺证新增D独占`tests/tool/D-phase1-linux-import-drain.spec.ts`。使用原NsjailProvider、nextSessionExecutionBinding、原最终world/attachment adapter和真实nsjail FS worker；测试子类只包原createSandboxPort.prepare，在本案第二个prepare（原mkdir已实际完成后、write worker启动前）设屏障，不替换worldFactory/FS/worker。验证dispose等待原import、同key新代拒绝、放行后关闭write不启动、实际原持久generation2导入/导出、新bytes及旧attachment/fs/contextStorage引用拒写。无Gateway/模型/stdio联验，不把准备门内取消当已启动worker中途写入；只用新独立闭包/build/工件，不写生产/shared dist，不触碰cgroup或阶段2–5。

### 2026-10-20 12:57 P0-13 真实nsjail晚到导入增量结果

新入口首轮**1pass/0fail/0cancelled/0skip**，exit0约1.290秒；本地定向strict与远端新闭包strict各首次exit0。独立闭包760文件；新本地根`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/pd-D-import-drain-20261020-S67ME6`，远端`/tmp/pd-D-import-drain-20261020-C14Ghd`，保留source.tgz/source/built与manifest，不复用LIFE或历史built。显式Node22.13.0、原现有node_modules/rootfs/nsjail与LD_LIBRARY_PATH，无cgroup配置。命令/strict参数见D/probes/linux-import-drain.cjs，run模式只执行本新入口；finalize-linux-import-drain.cjs核对原工件并归档。

真实原FS worker先建立UUID导入目录，屏障处目录实际为空；关闭后dispose仍pending，同key generation2实际被原provider以session_conflict拒绝，旧import新调用拒绝。放行后已接纳调用以原session_closed拒绝，dispose完成，旧目录仍空（write worker未启动）；原持久next binding=2随后成功创建。新代原adapter/FS worker实际导入9字节new bytes，原world.fs读取与host读取相同，原prepareFile真实导出副本相同；旧attachment导入、旧world.fs覆写、旧contextStorage.fileHistoryFs覆写均拒绝，新文件仍new bytes。trace明确old-write-prepare-entered→old-disposed→new-created，原generation2不是测试手填。

工件[phase1-linux-import-drain-20261020](../../architecture/runtime-review-20261016/D/artifacts/phase1-linux-import-drain-20261020/)含manifest/files、精确test-source、build.log、test.tap、result.json、import-drain.json及cleanup.json。独立只读ps匹配新远端根/本案`/tmp/pd-D-linux-import-R74poS`关联nsjail/sidecar为空，原临时根不存在；无kill其他进程。打包tar locale warning不影响exit0。新增测试no-index空白检查无诊断（exit1仅差异），所有test/build/SSH已结束。

本案补齐此前只有native映射fixture的真实Linux原provider导入/关闭/新代准入边，但受控门在write prepare中，不能认证已启动worker中途写入、Gateway上传lease、模型/stdio收尾或cgroup；Gateway旧上传status writer锁、dirty recreate仍独立未闭。本轮不重复原LIFE/下层3pass，不改历史结果或整体总数。D生产catch451行静态表/此前增量动态边界保持，不以本案代替全handler故障注入。当前P0-13完整公开Port矩阵、P0-14活跃ask热替换及已列P0-28外部边仍未达成；goal active，未complete/blocked，无生产修改、跨owner写、shared dist、安装/commit/push/deploy或阶段2–5。

### 2026-10-20 P0-13 公开Port完整关闭矩阵登记

上一turn真实Linux晚到import是实际进展；本轮仍无E dirty recreate/upload锁修复交付。新增D独占`tests/tool/D-phase1-world-port-matrix.spec.ts`，按当前ExecutionWorldBundle及各Port类型逐方法登记，mapped type要求新增方法成为显式覆盖决策。原world组合器对每个异步已接纳调用设独立provider gate，关闭中/关闭后每方法拒绝且底层计数不增，每个gate未放前dispose不得返回，原失败对象保留；同步方法、workspace迟到对象和合法cleanup例外单列。另用真实native文件及原context adapters验证零迟写，network仅发送计数fixture。此为原关闭/排空合同验证，不改生产；provider矩阵不是全方法真实OS认证，不以此覆盖Gateway热替换/资源cgroup或原独立Linux证据。

### 2026-10-20 P0-13 当前公开Port准入/排空矩阵结果

新两案首次动态**2/2通过**，exit0约295.912ms。首次strict为测试satisfies关键字跨换行语法TS1005，修正到同一行后exit0，不改生产。复核证明强度发现“多gate同时挂起”不足独证每方法跟踪，故追加35个异步方法逐一隔离：仅该调用未完成，原owner disposer已返回且经过setImmediate事件屏障，dispose仍不得完成；放行后才完成。只复验受影响矩阵案**1/1通过**exit0约347.752ms，未重跑真实文件已green案或任何旧套件；最终同入口strict exit0。不同case仅2，不累计为3。

工件[phase1-world-port-matrix-20261020/matrix.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-world-port-matrix-20261020/matrix.json)逐项列43个方法，35异步/8同步；另validation.json保存工具实返摘要/初次失败/命令/边界，不倒造原TAP。覆盖fs7、subprocess2、shell1、detached1、attachment4、plan2、workspace1、code2、transport1、sandbox1、policy1、task6、network1、fileHistory9、instruction2、spill2。关闭中/后全部拒绝且底层invoked保持43；35异步分别独证drain，8同步明确为已返回而非异步drain。network失败原Error对象同一；owner disposer1次、重复world.dispose仍1，cleanup四例及迟到workspace.cleanup仍合法，迟到workspace.write拒绝。真实native补案实际先写original，关闭后fileHistory/spill零新增文件、instruction拒读、network发送0，原bytes不变。

该矩阵关闭此前“当前公开方法未逐一测试”的本地组合器缺证；不把controlled provider返回undefined当每个真实provider成功运行，也不把它自动合并成全方法Linux/Gateway热替换验收。真实child退出、nsjail生命周期、导入新代与原LIFE沿各自独立工件引用。没有找到需改本条生产的反例。剩余重点是E dirty recreate原prepare-before-release缺陷、E/A upload失败状态writer锁、P0-14活跃ask原runtime替换以及P0-28 cgroup/原件/旧SDK适用边。catch静态451表和增量动态限制保留，不能由本矩阵提升为全handler注入。整体goal active，不complete；当前无运行中test/build，未跨owner/生产改动、shared dist、部署或阶段2–5。

### 2026-10-20 P0-13 Gateway上传failure-status writer事实登记

上一turn公开Port矩阵为实际进展。本轮沿已发现的upload失败状态锁竞争，只增D原`D-phase1-gateway-import-drain.spec.ts`环境可选诊断`PILOTDECK_D_IMPORT_WRITER_ARTIFACT_DIR`，通过原host storageProvider选项委托原nodeProjectSessionStorageProvider/JsonlSessionPersistence；记录实例创建、原acquireWriter/close及当时lock token与仍活跃实例对应。不修改A/E生产、不删锁、不换持久实现、原上传断言保留。补断言要求实际冲突时能唯一关联原live writer，且其关闭发生在拒绝后；诊断通过仅确认原缺陷事实，不把failure-status持久化报告通过。最终在local.dispose后、删除root前另存writer-facts。

### 2026-10-20 P0-13 上传状态writer锁持有者定向结果

第一轮观察**0pass/1fail**（exit1，总约1867.464ms）：包裹原acquire后读取锁增加I/O，原writer #1 close-start后，contender #2 acquire-start，#1 close-end恰好先于#2 acquired，未出现EEXIST；新增“必须观察冲突”断言失败。该时序不是产品通过，原事实保存在[ first-no-conflict-facts.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-upload-writer-facts-20261020/first-no-conflict-facts.json)。随后仅测试增加原首个acquired writer的close gate：先保持其原锁，原contender被拒绝后再放行原close；不修改原acquire/close实现、不制造第二锁、不改业务断言。

受控窗口最终**1pass/0fail/0cancelled/0skip**，exit0总约1409.642ms，strict ES2022/NodeNext/noEmit首次及最终均exit0。确定事实：实例#1已持有session.jsonl.writer.lock，pid73592/token=`eb71dd7d-e808-491c-aa1f-eeee94f4aaf6`；#1 close-start但原close未完成；原failure-status新实例#2 acquireWriter被原EEXIST拒绝，锁字节token与唯一未closed的#1完全相同；随后gate放行，#1 close-end。原JsonlSessionPersistence排他正确拒绝，非无依据认定残留锁。工件[writer-facts.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-upload-writer-facts-20261020/writer-facts.json)及同目录validation.json是实际观察与工具摘要，不倒造TAP或native entries。原上传准入session_busy、upload acquire/release各2、lease删除、新generation导入/runner及两handle各dispose断言仍全部通过。

**第一准确差异交E装配owner，A仅保有原持久排他。** 原Gateway close先router.close；旧import失败pump经emitGatewayFailureStatus→recordGatewayStatusMessage→原GatewaySessionHistoryBundle临时storage.restore，在旧session writer尚未释放期间启动新writer。新事实已经把此前“具体谁持锁未知”收窄为本session旧writer #1，与#2失败状态writer直接竞争；是否由history/close/drain顺序复用或等待原owner，必须E沿既有owner合同修复，D不自行新增队列/store/重试或绕锁。该close gate延长原合法异步释放窗口，是确定性复现控制，不宣称自然时序每次必现。failure-status持久化仍FAIL/未验收，诊断PASS不覆盖它。

本轮仅D测试/证据/本文件，无生产修改、跨聊/子agent、shared dist、部署或阶段2–5；所有test/strict session已返回。上一轮Port矩阵和原Linux两LIFE新PASS保留各自范围，不重复。剩余dirty recreate、活跃ask原runtime替换、P0-28 cgroup/原件/旧SDK与catch全项目最终验收仍开放，整体goal active，未complete/blocked。

### 2026-10-20 D当前交付与剩余门禁逐项核对

本节是阶段0原P0-13/14、07工具侧、28及已授权catch范围的当前收口索引，不覆盖早期快照。实际get_goal返回active、无预算，原objective仍含历史「保留Linux两失败、待修复」措辞；工具不能更新objective，当前结果以12:52原入口新证据为准。branch=`standalone_alpha1_clean_1009`、HEAD=`44440c9fd23eacc73d0826e662f746bd28da5aa1`；全部读取和本节追加均在指定worktree，保留其他writer dirty。

| 原子项/来源 | 当前已交与适用证据 | 当前未闭及继续入口 |
| --- | --- | --- |
| P0-13 Host/lease；SEP-08、src-d-coverage-51/72/148/158 | 原Host active/late handle、lease晚到释放及失败保留active key已由D生命周期入口覆盖；真实本地child退出、真实Linux/nsjail lifecycle和原LIFE独立证据保持。不是仅对象dispose返回。 | 同key生产dirty recreate仍FAIL，见下述E边；不由Host正确拒双活推断重建成功。cgroup资源退出/enforcement不在无cgroup运行范围内。 |
| P0-13公开world及旧import；D-WORLD-01、src-d-coverage-85/160 | 当前43公开方法矩阵：35异步逐一证明dispose等待、8同步明确已返回；真实native文件旧引用零迟写。`phase1-world-port-matrix-20261020/validation.json`保留增量与strict结果。真实Linux原provider/FS worker晚到import，原持久binding2导入/导出及旧引用拒写，`phase1-linux-import-drain-20261020/artifacts/result.json` build/run均0、cleanup无匹配进程。 | 43方法为原组合器+受控provider，不是43真实OS操作。Linux import门在write prepare、尚未启动write worker，不认证worker中途写入。Gateway上传文件/lease门禁通过但失败状态持久化仍FAIL，见下述E边。 |
| P0-14请求/binding/owner；X06-D/E10、src-d-coverage-57/92/161 | 原D权限5案及WS重连/receipt共同链覆盖一次决定、旧binding拒答、新binding续答、owner关闭/timeout零写、缺交互fail-closed。真实Gateway session close与project close/resume两案覆盖旧permission失效、旧world拒新、原持久generation递增及新授权一次实际write。 | 活跃ask的真实runtime卸载/热替换仍缺生产组合验收。既有dirty recreate诊断是旧ask已deny并完成后复现，不能冒称活跃ask替换。markDirty本身不是owner退休事件，不新立「reload立即cancel」要求。 |
| P0-07工具执行侧；src-d-coverage-139/140/141 | 原write_file→A receipt→B投影四案保持；E修复后原Linux `session-sandbox-cancellation.spec.ts`新独立build/run均0，同一个TAP case关闭本次两个原LIFE ID；counter1、真实RECOVERED_ONCE、B_UNAFFECTED、native原结果先于terminal和恢复配对均在`phase1-linux-life-drain-20261020/artifacts/native-summary.json`。 | 不代B全部配对/补偿、A全部耐久提交或E全部transport门禁。历史62PASS/2FAIL/3NOT_RUN/1N/A及Duplicate失败工件保留；不重算全套总数。 |
| P0-28；ENV-01/SEP-07、src-d-coverage-71/159 | 已有Linux/Node22/nsjail/rootfs；下层Linux、原LIFE和晚到import分别有最新当次dirty闭包清单、新独立source/built、命令/结果/清理工件。原「全部缺dirty远端built」只适用于早期快照，不再作为当前总体结论。 | 专用delegated cgroup未提供；现有services not-found且无指定root，不写controllers、不建service或执行cgroup.kill。正式sandbox规范原件、冻结旧peer/SDK发行/实体工件仍缺。无这些输入不认证相关门禁，也不把普通nsjail运行全部标不可用。 |
| D生产catch及适用MC-03/05 | `D-catch-final-20261020`保留451静态位置表/人工判读、9个不同增量case及strict/desktop/脚本语法结果；MC-03结构能力与E原wait consumer证据已交，MC-05保留原context scoped maps owner。 | 静态表不是451处动态注入；Windows/Electron/cgroup/外部LSP实机限制保留。全项目日志与公共边界总验收由协调汇总，D不据此关闭其他组或P0-32。 |

以上工件路径均相对`docs/architecture/runtime-review-20261016/D/artifacts/`。本轮只读解析原result/validation/native-summary及源码，不重复旧green、不把本轮读文件计作新的动态通过。

#### 两条E生产依赖的当前准确边

1. `ProjectSessionFactory.recreateSession`仍先`prepare(context)`再snapshot/releasePrevious；`ProjectSessionRuntimeBundle.prepare`在其中申请新execution lease。`SessionRouter.getOrCreateActive`仍经原AgentFactory.replace进入该函数。E.md末尾只有取消排空交付，无本条修复。已有`phase1-dirty-recreate-20261020/results.json`是产品FAIL诊断：新generation2撞原active key，旧dispose0、replacement pending0。需要E沿原snapshot/stop/drain/release→同key新lease顺序交付；D之后修改原诊断为目标重建断言，核对old-disposed先于new-created、权限/effect一次、旧能力拒新及失败清理，不削弱Host排他。
2. `InProcessGateway.closeSession`仍先await router.close；failure pump经`recordAgentStatusMessage`在无live owner时落入`GatewaySessionHistoryBundle.recordStatusMessage`，后者resolveStorage缺失则新建storage并restore。`phase1-upload-writer-facts-20261020/validation.json`已确定原旧writer#1 close未完成时，新status writer#2被原EEXIST拒绝，A排他有效；不是无主残锁。需要E修复原owner关闭/状态写入顺序或复用，使原失败状态由合法writer记录；D随后保留原close gate、上传lease/文件断言并核对原native状态确实落盘，不能仅删掉诊断的冲突断言取green。D不加queue/store/retry或删锁。

`GatewayRuntimeRefreshBundle.reloadExtensions`当前只是registry.invalidate和router.markProjectDirty/markAllDirty；`SessionRouter`的三种markDirty仅赋dirtyReason，实际重建在下一getOrCreateActive。源码未规定标dirty瞬间使仍live的permission owner失效，因此本轮不新增该假设测试。活跃ask热替换应在E明确实际owner退休/重建边并修复上述顺序后，按原signal和一次消费合同验证；不是要求用户重新批准既有范围。

#### 本轮退出状态

上一turn唯一writer精确定位属于实际进展；本轮未获新产品修复或环境输入，未新增动态证据。可由D独立推进的既定方法矩阵/真实Linux导入/原LIFE门禁已有对应交付，剩余依赖上述E代码交付与P0-28输入，不以更多fixture替代。此为自该阻塞集合明确后的**首次无新增可执行进展turn**，尚不满足连续三turn的blocked门槛；goal保持active，未调用complete/blocked，不创建替代goal。后续只核对依赖变化并在交付后按原入口增量复验；未推进阶段2–5、安装/部署/提交推送或跨聊消息。本轮仅追加D.md，无test/build/SSH运行中session。

### 2026-10-20 D依赖复核：连续第二轮无进展

上一goal turn只是已有证据的收口索引，按goal规则分类为no progress，不计实现进展或verified wait。本轮实际get_goal仍active；重新读取E.md末节、README相关派工、ProjectSessionFactory.recreateSession及GatewaySessionHistoryBundle.recordStatusMessage：E最新交付仍为已消费的取消排空修复，Factory仍prepare先于releasePrevious，history缺live storage仍新建restore。没有dirty recreate/upload status修复交付，也没有专用delegated cgroup或规范/冻结旧peer/SDK新输入。没有当前live进程/session/job句柄可供等待，不把文档意图计为verified wait。

同一阻塞集合连续第二turn成立，未到三turn门槛，goal保持active，未调用complete/blocked。下一可执行动作仍是E交付上述原owner顺序修复后，按原D诊断/上传close gate验证目标行为；环境输入到位后只跑适用门禁。D不能在唯一writer约束下代改E生产，也不删锁、放宽Host排他或重跑无变化green。本轮仅本记录，无新测试/生产修改、跨聊消息、部署或阶段2–5；既有Linux两LIFE PASS及历史失败分别保留。

### 2026-10-20 D连续第三轮阻塞审计与实际goal状态

前两goal turn均无新增实现或动态证据，分类no progress，不是verified wait。本轮再次实际读取E.md尾、README环境交接、Factory.recreateSession、GatewaySessionHistoryBundle.recordStatusMessage及InProcessGateway.closeSession：两条E生产顺序未变，E无新修复交付，环境无专用delegated cgroup/原件/冻结旧peer或SDK输入；没有可等待的当前live验证句柄。同一阻塞已连续三turn，D在唯一writer/环境授权内不能通过代改E、绕锁、弱化Host排他或重复旧green完成目标，满足blocked审计条件。

实际调用`update_goal({status:"blocked"})`成功，原goal现为blocked；未complete、未替换objective。恢复条件为E交付同key重建旧owner先drain/release和upload failure-status合法writer顺序修复，随后D按原诊断/close gate改为目标行为验收；P0-28相关门禁另需专用delegated root及适用规范/冻结发行工件。活跃ask真实热替换跟随实际owner边验证，不把markDirty当已退休。恢复后重新计blocked审计，不沿本次三turn直接再次blocked。

当前完整范围仍未完成；Linux原两LIFE新PASS、43方法矩阵/真实Linux导入和catch既有证据均保留，历史失败不重写。本轮只追加本记录和更新真实goal状态，无生产/测试改动、跨聊消息、安装部署/commit/push、shared dist或阶段2–5。无运行中test/build/SSH session；协调总验收表仍由协调唯一writer维护。

### 2026-10-20 E两修复交付后D原入口复验登记

协调已明确交付两条E修复并授权D原入口复验，旧三turn结论不沿用。实际get_goal仍blocked(updatedAt1792473003)；现有update_goal不能恢复active或修改objective，不虚假complete/创建替代goal，继续本次具体授权。已读E.md末节与Factory/Router生产代码：snapshot→await releasePrevious→prepare，状态写入await同key closingSessions，关闭失败保留屏障，status失败与submit主错聚合。

仅改D原`tests/tool/D-phase1-gateway-permission-generation.spec.ts`和`D-phase1-gateway-import-drain.spec.ts`，来源仍P0-13/14原dirty重建与上传关闭/writer门禁。dirty原缺陷期望改为真实文件读取在途阻止旧world dispose、新provider create，放行后核对旧disposed→新created及新generation权限/effect一次、旧能力拒新/最终清理。upload原close gate不再依赖contender reject释放，改为close-start后断言无新acquire/原turn未完成，再显式放行，核对原JSONL failure状态唯一/顺序与原lease/文件/generation断言。新工件使用独立phase1-gateway-owner-repair-20261020目录，旧失败结果不改。无E/A/B生产修改、删锁/改key、Linux LIFE重跑、cgroup/资源扩展或阶段2–5。

### 2026-10-20 D原dirty/upload入口修复后复验结果

**两个原入口现在分别产品行为PASS，distinct case=2，不是诊断复现PASS。** 仅本次已授权边收口，不宣称P0-13/14整体或阶段1完成。工件[validation.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-gateway-owner-repair-20261020/validation.json)保存命令、每次工具实返、失败修正及限制；同目录原TAP、strict日志、dirty-facts、writer-facts、原session.jsonl和inputs精确源码副本供协调读取。branch/HEAD仍为指定分支/44440c9；没有跨writer生产修改。

**dirty同key原入口：最终1pass/0fail/0cancelled/0skip，exit0，总约1975.471ms。** 原旧permission先deny并排空；随后在旧world原fs.readFile已读真实文件、返回前设gate。原reloadExtensions/下一submit进入原Factory释放：dispose-start:1已发生，新provider仍只有1、runner仍1、replacement pending未到、旧world新write拒绝，直到放行原读取。原读取返回`original file read`后trace严格为created:1→dispose-start:1→disposed:1→created:2→dispose-start:2→disposed:2。原持久generation为[1,2]；旧request allow/remember迟答false，新request独立且初始无allow规则，原新答复只消费一次，实际write_file写`replacement`一次、raw success/write ID保留，remember规则一次，重复答复false。两handle各dispose一次、writes=[0,1]；新Gateway流error0、turn_completed1，最终close完成，旧world在关闭中/新代后均拒写且无stale文件。

首次dirty test用了不存在的FsPort.readText，TypeError使read gate未进入，原15秒timeout/cancelled，strict也报告该测试错误；改用原readFile后1/1通过。后追加明确Gateway零error/唯一terminal断言，只复验该受影响case再次1/1通过（上段最终结果），不重复累计case。原session/project两个旧green案及Linux LIFE未重跑。旧`phase1-dirty-recreate-20261020/results.json`保持原FAIL历史；本次不再把prepare-before-release当当前未修复结论。

**upload原入口：最终1pass/0fail/0cancelled/0skip，exit0，总约2684.684ms。** 新gate在原writer#1 close-start等待；先经setImmediate屏障断言旧submit未完成、close未完成、原锁holder仍acquired/not-closed、foreign writer acquire0、rejected acquire0、old-import status append0，再显式释放原close。trace原#1 close-end index7，新status writer#2 acquire-start index9，原#2 append-end `agent_status_message/old-import`恰一次。原JSONL六条：seq1唯一gateway_submit_failed/text=`Original execution generation is closed`，seq2新代new-import turn_started，随后accepted_input/metadata/成功result/metadata；无old-import turn_started，因为上传import在原turn准入前失败，不补写该事实。readTranscript diagnostics=[]，sequence唯一，所有acquired writer最终closed，未删锁/绕锁/改key。

原上传业务断言保留并通过：during-close=session_busy，旧import关闭失败且runner0，旧已接纳copy1、原bytes不变，原upload lease释放后源文件ENOENT；新generation2成功导入另一UUID路径，runner1读到UNIQUE_D_UPLOAD_CONTENT，无error/唯一turn_completed，acquire/release各2、两handle dispose各1，最终旧/新leased源文件均删除。不是仅观察无EEXIST或删除冲突断言，原失败状态已由合法新writer单次落盘。

upload首轮错误把同一原writer的两次幂等acquire计为contender，0/1；其失败cleanup当时未等pump就删root，产生尾随异步错误，保留upload.tap/first-upload-facts。已将断言限定foreign instance，并在finally放gate后await原first/closing两Promise，保留实际原实现。第二轮writer/原上传全部断言已过，测试额外错误要求old-import turn_started而失败0/1，原状态已seq1；改为精确断言旧turn未准入、failure seq1先于新turn seq2，最终通过。second-upload-facts和第二轮TAP保留；不是产品回归或放宽失败状态持久化要求。

两个修改入口依赖闭包strict ES2022/NodeNext/noEmit最终exit0，日志strict-completion.log；原首次测试readText类型诊断保留。末次只有缩进和确保artifact目录存在的编辑，无业务断言变化。原始session.jsonl只读复制，原JSONL及trace复核再次确认failure1、oldClosed7<nextAcquire9、全部acquired closed。没有第二Transcript writer或历史修复。

**交协调的当前状态：**此前两条E具体产品阻塞已通过D原入口复验，不再沿用旧三turn阻塞结论；本轮是有实测证据的进展。实际get_goal仍blocked/updatedAt1792473003，工具不能恢复active，未虚假complete/创建替代或再次update blocked。剩余活跃ask真实runtime卸载/热替换不由本案旧ask先deny覆盖；规范/旧peer/SDK/cgroup及全项目最终验收仍按原范围分列，此次未请求新增资源。provider/AgentLoop runner为明确本地fixture，真实CLI/Router/Host/权限/文件与native JSONL均用原实现；不认证Linux/stdio/模型/隔离。旧Linux两LIFE PASS保留且未重跑。所有本轮test/strict session已收取退出，无commit/push/deploy、安装/shared dist、跨聊/子agent或阶段2–5。

### 2026-10-20 P0-14活跃ask实际runtime退休/替换实施前登记

来源为阶段0P0-14（ME suspension/X06、src-d-coverage-57/92/161）及P0-13实际drain/旧代不覆盖新代，协调明确要求补旧ask未deny时的组合。仅在D原`tests/tool/D-phase1-gateway-permission-generation.spec.ts`增加active-runtime-replace参数，不写E/A。准确入口：原Gateway.reloadExtensions(project)→GatewayRuntimeRefreshBundle.registry.invalidate→ProjectRuntimeRegistry.retireRuntime使原runtimeState=retired并停止其后台/公开模型准入；已有session lease按原合同持有资源。随后原Gateway.abortTurn精确取消仍pending的first调用，实际scheduler返回后由测试runner收尾gate证明abort未完成/新submit仍busy；放行原调用排空后，下一原submit进入SessionRouter→Factory.snapshot/releasePrevious→原execution lease及Registry session lease释放→prepare新代。provider.dispose返回前再设测试gate，确认旧runtime仍retired、旧late allow/remember无效、新provider/runner尚未发布；放行后原runtime disposed、新代独立pending/一次effect。检查原runtime对象来自公开registry.resolve，不调用私有retire/改state，不以markDirty单独代退休。runner/provider仍本地fixture，不把主动abort步骤描述为reload自动取消。工件独立phase1-active-ask-runtime-replacement-20261020，旧green/Linux LIFE不重跑。实际goal工具仍blocked且不能恢复，本具体授权继续，无complete/替代goal。

### 2026-10-20 P0-14活跃ask实际退休/取消/替换组合结果

新增原D参数case首轮 **1pass/0fail/0cancelled/0skip、exit0**，case约277.366ms、总约1378.023ms；同测试依赖闭包strict ES2022/NodeNext/noEmit首轮exit0。只运行`--test-name-pattern='production runtime replacement retires'`，旧session/project/dirty三案、upload和Linux LIFE均未复跑。准确命令与原TAP见[validation.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-active-ask-runtime-replacement-20261020/validation.json)、first.tap/strict.log；active-ask-facts与inputs源码副本同目录。

**实际覆盖链：**旧first工具停在原Gateway permission_request，未deny/allow，原scheduler results仍空且writes0；读取原registry.resolve返回的runtime为active/sessionLeases1。原reloadExtensions(project)之后该同一对象runtimeState=retired、sessionLeases仍1、publicModelAbort已abort，证明实际Registry退休而非仅markDirty。按已登记操作继续原abortTurn(first, runtime_replacement)，原signal aborted、原tool仅返回1个error/write ID且实际文件不存在；在测试runner原调用返回gate尚未放行时，abortTurn仍pending，新run精确session_busy，provider/runner仍各1、旧handle dispose0。此时迟到旧allow+remember delivered=false。

释放原runner gate并await旧submit及abort完整排空后，下一原submit触发原Factory释放旧lease。旧provider.dispose调用world.dispose拒新，但返回前第二gate保留旧执行owner：replacement permission尚未到、provider/runner仍1、旧runtime仍retired，旧allow+remember再次false，旧world写stale拒绝且无文件。第二gate放行后原旧runtime sessionLeases=0、state=disposed；registry.resolve得到不同新runtime、active/sessionLeases1，原执行binding generation从1到2。trace严格为created:1→runtime-retired-with-pending-ask→old-tool-returned→old-runner-drained→dispose-start:1→disposed:1→created:2→new-runtime-active-old-disposed→dispose-start:2→disposed:2。

新代pending requestId与旧不同，signal未abort、allow规则不含write_file、写0；在新代对旧请求allow/remember仍false，旧world覆写拒绝且无stale文件。原新请求allow/remember delivered=true后，实际内置write_file只写`replacement`一次、原result success/write ID一次、remember规则一次，重复新答复false，新Gateway剩余流error0/turn_completed1。旧写0/新写1，两handle最终各dispose1，runner共2。没有绕execution Host同key排他、换session key、强制改runtimeState、另造permission registry/状态机或新writer。

**准确收口与限制：**本例补齐的是「活跃ask尚未答复→原Registry实际退休→原Gateway显式取消→原调用实际排空→旧执行/项目lease释放→同key新代独立授权」这一最小适用组合，旧ask先deny证据不再被拿来代替它。测试没有要求或认证reloadExtensions本身自动取消，显式abort属于本组合真实操作。原Gateway/Registry/Factory/Router/Host/session/权限与真实Node文件用生产实现；execution provider和主动调scheduler的AgentLoop runner仍明确fixture，收尾/释放gate为测试控制，不认证远端模型/stdio、Linux/nsjail/cgroup、所有reload/unload入口或完整阶段1。该组合未发现需E补接线的反例，因此本轮无跨owner修复交接。

实际goal仍blocked/updatedAt1792473003，现工具无恢复active接口，本次授权已执行且有新进展，不沿用旧三turn结论、不调用complete/重建goal。未新增cgroup/资源、安装部署/commit/push、shared dist、跨聊/子agent或阶段2–5；所有test/strict session已结束。原dirty/upload修复结果、原Linux两LIFE PASS及历史失败工件保持各自边界。后续总验收由协调按本组合准确范围消费，不能把此单case扩为所有P0-14场景或D整体完成。

### 2026-10-20 D最终来源矩阵与catch合并清单登记

最新协调派工要求阶段1当前最终收口矩阵及完整D文件/非JS/排除清单。实际get_goal仍blocked/updatedAt1792473003，无恢复接口，继续具体授权，不假complete/替换goal。本轮仅追加D.md、D专属收口工件/脚本；现有D catch枚举器加可选输出路径，默认路径不变，新输出独立phase1-D-closure-20261020，不覆盖旧451行审核工件。按阶段0P0-13/14/28、ME/SEP原来源区分已实现证据、未实现、可执行缺证和环境/原件限制；核销dirty/upload及两Linux LIFE旧阻塞。当前源码重枚举与原handler body/位置/文件集合比较，非JS逐文件回看原分支，不把生成表当新动态故障注入。无变化green不重跑；不得为补表新造变体/扩大隔离验收，其他组和总表不写。

### 2026-10-20 D最终矩阵与完整文件清单交付

当前来源矩阵：[closure.md](../../architecture/runtime-review-20261016/D/artifacts/phase1-D-closure-20261020/closure.md)逐项列P0-13/14/07工具侧/28、原coverage行、已完成证据、待实现、可执行缺证与精确环境条款。dirty/upload两个E产品阻塞、原Linux两个LIFE ID及最新活跃ask具体缺证均按各自原入口PASS核销，不再沿用旧三turn结论；不改旧失败档案或重算完整62PASS/2FAIL/3NOT_RUN/1N/A。

**未闭范围已收窄。** P0-28原278行确实包含cgroup/provider/旧peer和SDK准备，当前专用delegated root/规范原件/冻结发行输入未齐，保持准备未全完成；cgroup只限制资源enforcement/回收门禁。依赖表108行仅将原件缺失关联29隔离认证及10/13中不明确部分，不阻断已知stop/drain。通用SDK entities的实现/export/query归阶段2 P0-21，不扩为D阶段1实现阻塞。SEP-08另有execution fork commit/rollback/关闭竞争缺证，现有web storage fork不能替代；本轮未找到可直接复跑的原execution fork专案，不为补表新造变体。已有delete/LIFE-RETENTION保留历史范围，不能从代码存在宣称最新dirty完整fork/delete认证。未发现其他当前授权且尚缺证、可直接执行的既有专案；本轮无动态test/build/SSH。

完整catch合并输入：[files.md](../../architecture/runtime-review-20261016/D/artifacts/phase1-D-closure-20261020/files.md)、[file-coverage.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-D-closure-20261020/file-coverage.json)、[validation.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-D-closure-20261020/validation.json)。229解析文件加16非JS共245生产路径，408自动位置加43人工位置共451；**450为D，1为B ConcurrentToolScheduler仅枚举**，src/runtime仍归E。自动handler ID/body及解析/非JS文件集合与原审核完全一致，人工分支当前回读并存context，不宣称整源byte相同。121解析文件无自动handler；16非JS均列明人工分支或零handler理由；4嵌入程序、48显式排除及79文档/配置/资产逐路径保留，desktop/runtime仅package/lock无额外执行源。静态表不是451处动态注入，旧9个不同增量case/strict/desktop/脚本语法与Windows/Electron/LSP限制不变。

新D reconcile脚本执行exit0，断言当前/旧文件集合、ID/body、旧review关联及未漏代码后缀；两D脚本node --check均0；JSON/count校验及矩阵11个工件链接存在检查0。无生产修复、shared dist或其他owner写入，无新增验收变体、子agent/跨聊、安装/部署/commit/push或阶段2–5。此为本次矩阵和合并清单交付，不宣布D全组/全项目通过。实际goal仍blocked/updatedAt1792473003，无恢复接口，未complete/替代goal；没有运行中session。

### 2026-10-20 自然Tool Hook与SEP-08 execution fork增量交付

最新协调授权明确允许为原execution fork缺证新增最小定向测试，取代上一节“无原专案故不新造”的本次行动限制；此前矩阵仍保留历史。继续原worktree、整文件writer/dirty及仅阶段1约束。实际goal仍blocked/updatedAt1792473003，不假complete/替换，具体授权正常执行。使用已读execution-discipline，按仓库AGENTS读取TS指南；未改其他owner生产/测试或跨聊/子agent。

**自然调用最小签名已实现。** 现场核实B.md:481准确：原ConcurrentToolScheduler原样把context交ToolRuntime，后者五类自然PreToolUse/PostToolUse/PostToolUseFailure/PermissionRequest/PermissionDenied缺execution。D在`src/tool/protocol/types.ts`给原context增加`execution?: HookExecutionIdentity`，复用E原唯一类型，无wire/schema/新ID。`ToolRuntime.execute`准入以原copyHookExecutionIdentity对host session/turn校验并冻结白名单副本；nested executeTool不接受contextPatch替换该parent；dispatchLifecycle转发context.execution，旧caller缺省兼容，不取toolInput/payload/观测身份、不造request/message/child。新D自然scheduler三案首轮3/3：成功/失败/deny自然五事件共9次真实Hook callback；原parent/signal、冻结隔离、伪造toolInput不升级、缺scope兼容、坏host scope零hook/effect、准入后原identity变更及nested覆盖不污染。共享信封是parent关联，不新增handler持久once。

**B/E构造端已消费当前交付。** 本轮期间B已在原ToolContextBuilder:40–54落原input parent白名单，并交本地自然Hook2/2及受影响auxiliary5/5、strict0（B.md:499–503）；E已在原sidecarToolContext可信host input/execution核对后接同字段，交原capability dispatcher→真实ToolRuntime三案3/3、strict0。D只读源码、测试及owner记录，未重复这些green或将其冒称D自测；当前不再留泛称“待B/E构造端”的旧阻塞。E全event TCP仍有自身scope，不用它替自然调用。

**SEP-08确定缺陷与修复。** 新`tests/tool/D-phase1-execution-fork.spec.ts`实际发现Host.dispose未等待pending fork、目标key未保留；修正fixture路径后，原Nsjail算法又证并发commit/rollback删除已提交目标、dispose在copy持门时已返回。D新增内部`src/sandbox/SessionExecutionForks.ts`供原Host/NsjailProvider共同管理资源生命周期：同步保留source/target，未完成事务随关闭rollback，已开始commit/rollback共用首次Promise；失败保留原错与占用，关闭等待；Host成功commit将target记录到原provider owner，不建业务账。Nsjail内部fork创建走原createSessionHandle，外部create/delete拒事务占用；绑定先快照；两handle disposer均尝试并聚合错误，只有实际drain后才删除目标，主错与cleanup错都保留。原可选fork/delete签名不变，模型/工具不能构造TrustedSessionBinding。

本地fork distinct共5项：初修4/4；最后release改动与新增failed settlement项仅受影响3/3，不累计成7案。覆盖pending late rollback等待、目标create/delete拒绝、重复/冲突结算一次、原Nsjail真实文件commit/rollback源不变、原provider关闭等copy与late target回滚、结算失败保留原Error/占用。Nsjail本地测试明确只替换handle创建，原fork算法/真实文件不替换；不是Darwin实际nsjail证据。新增测试最初TestContext/readonly字段/存储path错误与E同步runId narrowing诊断分开记录，不算产品失败或偷偷放宽合同。

**真实Linux原Host/provider专案已补。** 新`D-phase1-linux-execution-fork.spec.ts`经独立763文件dirty源码闭包→Linux Node22.13.0 strict新built→原nsjail/rootfs/FS workers，无cgroup/新资源。初轮1/1后，因release改为两disposer都尝试，按实际代码变化新独立目录构建，仅重验受影响同case：最终build0/run0、1pass/0fail/cancel/skip，约32.199秒。实际commit后文件/产物保留、target persisted generation2重开可读；rollback目标根删除、源bytes不变；copy prepare持门时原Host.dispose未完成，关闭后新fork拒绝，放行后迟到fork报session_closed、目标删除、旧world拒写。源码/built归档未复用，非mock worldFactory；prepare门不是任意worker中途取消或cgroup认证。

工件：[validation.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-execution-fork-hook-20261020/validation.json)，同目录linux/initial及linux/final均有原TAP/build/result/execution-fork/cleanup、源闭包manifest/files及关键源码inputs。两轮原session临时root已删除，匹配nsjail/sidecar进程为空。受影响原生命周期入口12/12、权限5/5均0；这次重验因Host/provider/ToolRuntime实现实际改变，不是无变化green。三新入口联合strict ES2022/NodeNext/noEmit最终0，未跑全仓suite/shared dist。

**最新catch增量供合并。** 本次生产新增fork helper/handler使上一245路径/451位置表成为历史快照。独立catch/inventory及[increment-review.json](../../architecture/runtime-review-20261016/D/artifacts/phase1-execution-fork-hook-20261020/catch/increment-review.json)登记最新230解析+16非JS=246生产路径，415自动+原43人工=458位置；D457、B scheduler仅枚举1。407自动body与旧表仍匹配，8新/改变body逐处人工说明：create/settle原错日志、两层fork disposal汇总、双handle allSettled及两层cleanup catch；不是8处全动态注入。16非JS/4嵌入/48排除不变，旧人工分支与非代码清单继续引用，整源相同不声称。D旧closure目录不覆盖，协调应消费本增量替代最新计数。

当前已补本次两个原缺证及确定D缺陷；不扩为所有SEP-08/全阶段1认证，P0-28专用cgroup/规范原件/冻结发行等精确限制仍按上矩阵保留。本轮无安装/部署/commit/push、服务/controller/cgroup.kill、新资源或阶段2–5；无其他owner写入。最终收取全部exec退出后收尾，未更新goal为complete/重建goal。
