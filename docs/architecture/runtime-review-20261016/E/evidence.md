# E 组证据

## 10-19 协调复核：A2A与manifest静态依据

按协调指令仅复核这两类判定及适用性理由，未执行任何新探针、测试、provider请求、构建或线上操作。规范重读ME:157–175、433–451；A2A未实现的目标基线是明确正文，不因未发布而免于判不满足。定向搜索`src/composition`、`src/agent/modules`、`src/agent/sub`及SDK index/types、Gateway types的A2A/AgentCard无命中仅作定位旁证，不单凭关键词断言全仓库不存在实现；结合已读provider、composition/types/contracts、Gateway/SDK能力面，确认E装配没有A2A实现/绑定目标能力。具体运行实例不适用另列，不冒充已实现的能力拒绝。

本轮静态新增/定向核对范围：`src/composition/types.ts:1–92`（四类binding/type guards）、`contracts.ts:1–9`（六slot契约ID）、`registry.ts:1–65`（methods、slot contract/transport/必需方法校验）、`runtimePorts.ts:1–143`（Port选择/创建、工具组合/冲突/映射）、`index.ts:1–32`（实际导出）；`HttpModuleClient.ts:1–170`（manifest声明、首次call加载、身份/方法检查、request及错误校验）；`AgentLoopDeploymentProfile.ts:1–162`（profile、两transport factory与external binding）；`sidecarDefaultModuleDispatcher.ts:1–110,219–244,437–482`（manifest形状、构造前bind、构造后导出清单及方法广告）；`createAgentSession.ts:1–125`（选中factory并直接compose）；`AgentSessionRuntimeBundle.ts:1–196`（options/owned flags及Port选择/构造）；`TraceStore.ts:65–104`（sink/observation选择和query入口）；`SessionExecutionProvider.ts:1–141`（providerId/contractVersion/readiness及registry）；`PluginRegistry.ts:1–100`（generation/lease/replace）；其余资源树/完整文件沿用既有覆盖，不将本轮片段虚称全文。

实质对照：HTTP`ModuleManifest`只有protocolVersion/implementationId/contract/transport/methods，`loadManifest`明确核对绑定与必需方法；`CoreModuleBinding`外部类型有contract/implementationId而native类型仅enabled/provider。dispatcher名为manifest的对象只有tools/permissionContext/hostModules/interactionCapabilities；它在runtimeContext等已bind、handlers已创建后返回，不是ME目标声明的创建前校验。`registry.validateExternalContract`只接收slot/contract/transport/methods，未覆盖依赖图、重复owner、scope及安全/可选能力分类。`createAgentSession`直接选择factory并compose；M19/M20直接选择sink/数据源；这些正向读取支持“部分机制已存在但目标等价记录/校验不齐”的不满足结论。没有声称所有领域contract/version均不存在，也没有要求给现行wire添加目标字段。

初始定位一次shell glob没有匹配`*Binding*`，另两次rg指定不存在`src/config/schema`/`src/config`返回错误；未将错误当搜索阴性或阅读覆盖。随后通过`composition/index.ts`实际导出定位types/registry/contracts并完成上述读取。该复核只修正审查四文档，E-01–E-26原始失败/状态不变；GAP-E-A2A/GAP-E-MANIFEST为目标差距索引，不是新增同类行为探针或新E编号。

<a id="evidence-register"></a>
## 10-19 当前证据目录与强度边界

本次仅整理已存在证据以完成符合性判定，没有重跑行为探针/测试、修实现或改变原结果。get_goal实际仍paused/旧objective；README登记新标准。下表是稳定引用目录，原命令、退出码、失败首轮、fixture和清理说明全部保留在正文。exit0探针不是suite PASS，多个重复批次不相加为唯一case总数。条款“不满足”可由公开生产对象的受控反例确定，不需等真实provider所有配置失败；“满足”只在coverage明确限定的命题有效。

| 证据ID | 原始章节/可复核内容 | 类型、证明及边界 |
| --- | --- | --- |
| <a id="ev-e01"></a>EV-E01 | [8项断言之外的探针](#e-01-断言之外的探针)；正文“X11/X12/X15 窄复跑与 E-01 重现” | 当前源码+fixture connection/ledger，8项Missing expected rejection；普通error已确定结算。无实际provider效果证明 |
| <a id="ev-e02"></a>EV-E02 | [E02/03/04/05完整命令](#e-02--e-03--e-04--e-05-可复跑探针) | 生产AsyncHookRegistry旧句柄删新代；公开重复注册，HookRuntime内部递增ID未证可达 |
| <a id="ev-e03"></a>EV-E03 | 同一完整命令章节及后续真实TCP重发 | 真实localhost TCP/server/operation host，factory计数2；模型/工具是计数fixture，不声称真实外部工具重复 |
| <a id="ev-e04"></a>EV-E04 | 同一完整命令章节；[已知结果与交付尾部](#10-19-x15e-04e-12-sdk-已知结果与交付尾部) | Gateway公开callback同步故障、真实WS正式Session/TurnRunner；内存Transcript/Loop success fixture，证明尾错/释放问题；默认async维护不同 |
| <a id="ev-e05"></a>EV-E05 | E02/03/04/05完整命令及正文真实FileRegistry/WS project-scope变体 | 生产SDK→真实localhost WS→Gateway/Registry；丢project读不到或读到unscoped答案；非实际部署 |
| <a id="ev-e06"></a>EV-E06 | [durable gap](#e-06-durable-event-gap-探针exit0不计入测试-case)、六种分页、[生产文件缺序](#e-06-生产文件读取链缺序补证10-18exit0) | 分页fixture与真实临时JSON文件损坏注入分开；真实reader链仍completed。不证明正常writer/断电必然产出缺口 |
| <a id="ev-e07"></a>EV-E07 | [accepted delivery failure](#e-07-accepted-response-delivery-failure-探针exit0不计入测试-case) | 生产server+故障Writable，execution0/running残留/unhandled rejection；非真实网络故障统计 |
| <a id="ev-e08"></a>EV-E08 | [active projection与attach rollback](#10-19-e-08-active-gateway-projection-与-attach-rollback)及正式async factory反向对照 | production组件+受控ShellPort/fetch，active native/SDK projection丢尾；整体scope停止不要求继续投递，正式失败factory销毁scope，不外推active stub |
| <a id="ev-e09"></a>EV-E09 | [取消后接纳](#e-09-hookruntime-cancellation-admission-探针exit0不计入-test-case)及host dispatcher/各executor对照 | production callback/host组合；真实localhost HTTP及native command取消局部；agent/prompt runner fixture，不是模型外部效果撤销 |
| <a id="ev-e10"></a>EV-E10 | [完整flush脚本](#e-10-完整可复跑命令追加-exit0) | 真实临时文件/受控append等待，新增overflow被clear；未证明业务数据损坏，已有producer_end_missing仍保守降级 |
| <a id="ev-e11"></a>EV-E11 | [默认Gateway关闭](#e-11-默认gateway关闭后仍写标题exit0不计test-case)、初始化回滚、storage/Router、[父子对照](#10-19-e-11-父子-continuable-与-one-shot-独立对照) | 正式factory/Router及production continuation组合，title/Loop计数fixture；native memory与显式writer文件证据分别保留。迟到写旧memory不自动等于新generation污染；one-shot三个已开始路径正常 |
| <a id="ev-e12"></a>EV-E12 | [同run实时/持久分歧](#e-12-同run实时failed持久completedexit0)、source-stdio取消及已知结果尾错 | 真实WS+Session/TurnRunner/FileRunRegistry/第二reader；Loop/model为fixture；取消实际到model Port，不证明远端计算停止 |
| <a id="ev-e13"></a>EV-E13 | [原生工具悬空](#e-13-live答复确认失败使原生工具悬空10-18续审)、four native dialog kinds | 正式LocalGateway/request_user_input、支持的recovery-only store故障注入；input/select/confirm/form channel均复现，业务实际工具重点input；显式退出不冒充drain |
| <a id="ev-e14"></a>EV-E14 | [同步清理短路](#e-14-项目资源包同步清理短路10-18exit0) | 公开custom router sync throw与async reject对照，model/memory fixture；外层disposed但后项未清理，未声称真实外部provider泄漏 |
| <a id="ev-e15"></a>EV-E15 | [创建后marker故障](#e-15-会话创建失败后执行lease未回滚中断恢复10-18) | 真实临时generation路径EISDIR+production SessionExecutionHost，world为Node fixture非nsjail；同session后续conflict |
| <a id="ev-e16"></a>EV-E16 | [后台run停机顺序](#e-16-localgateway后台运行停机取消顺序10-18exit0) | production LocalGateway/subagent provider lease，受控model等待；人工stop后解阻只定位死锁，不算自动停机成功 |
| <a id="ev-e17"></a>EV-E17 | 正文“createSession admission storage rollback 复现（E-17）” | production factory+restore拒绝storage，与普通resume对照；prepared释放而storage未释放 |
| <a id="ev-e18"></a>EV-E18 | 正文“sidecar EOF operation drain 复现（E-18）” | production server真实流EOF，active Loop/pending module-call fixture等待；250ms窗口pending，不把socket关闭当业务终态 |
| <a id="ev-e19"></a>EV-E19 | 正文“cross-workspace query scope probe (E-19)” | 真实文件记录/生产query，显式workspace对照正确、省略scope错误混合complete/reconstructable；非真实provider请求正文 |
| <a id="ev-e20"></a>EV-E20 | 正文“generic entity project-scope probe (E-20)” | production Gateway共享store、双project同session实体输入；没有project/workspace身份；通用SDK source另缺失 |
| <a id="ev-e21"></a>EV-E21 | 正文“generic entity query cross-session completeness probe (E-21)”与本文件原顶部摘要 | production entity store/observation，conflict/overflow/sequence局部注入；无关session reasons被污染，非业务状态损坏 |
| <a id="ev-e22"></a>EV-E22 | [issues E-22原始观测记录](issues.md#e-22--p1--confirmed--m09--x10-async-hook-drain-ordering)与本轮定向静态核对 | 原问题正文保留run rejected/dispose fulfilled和错误文本；本文件未找到独立完整probe脚本/原stdout，行为复核强度受限，不虚构脚本。源码HookRuntime:94–128,166–186与AsyncHookRegistry:65–69直接支持drain顺序差距；原confirmed状态保留，不能称完整行为工件齐全 |
| <a id="ev-e23"></a>EV-E23 | 正文“terminal retention probe (E-23)”/“terminal outcome retention matrix” | production operation/request/delivery maps与可控时钟；replay到期≠server maps释放。未推导内存增长的部署速率 |
| <a id="ev-e24"></a>EV-E24 | [未启动model stream/HTTP close](#10-19-e-24-未启动-model-stream-lease-与真实-http-close) | production registry+真实localhost HTTP close，signal aborted/provider0，lease未释放；已消费return对照成功，无真实模型请求 |
| <a id="ev-e25"></a>EV-E25 | [shared producer/owner计数](#10-19-e-25-shared-producer-与独立-owner-计数) | production child/remote/AgentHandle，内存fs口模拟Context/provider日志；提前ended错误complete。默认Gateway共享同一observation对象，未证默认触发 |
| <a id="ev-e26"></a>EV-E26 | [caller abort/MCP/正式Gateway](#10-19-e-26-caller-abortmcp-与正式-gateway-反向边界)、[hook迟到listener](#10-19-e-26-sdk-初始化超时与迟到-hook-listener) | SDK/default transport真实localhost WS/HTTP/MCP；peer fixture与正式Gateway对照分开。正式Gateway晚submit但Loop0/无保存结果；strict/timeout清MCP，non-strict残留；首轮错误协议/并发消费假设失败保留 |

<a id="ev-env"></a>
### EV-ENV 环境、真实边界与补证条件

| 边界 | 实际尝试及保留结果 | 对结论的影响/责任/补证条件 |
| --- | --- | --- |
| fixture/source local | 正文各套件/内存probe，包含业务assert失败、probe首轮失败和exit0；主checkout借依赖/本地后有node_modules历史分别记载 | 可证明明确反例/限定函数语义；不能合并为唯一case总数或真实provider整体验收 |
| stdio/TCP/WS/HTTP | 源码child、真实localhost TCP/WS、built runtime-subprocess2/2均有原命令；E-03真实TCP重复、E-12真实WS/FileRegistry、E-26真实HTTP listener | 是实际传输证据；受控Loop/model仍fixture，单网络连接不证明owner效果/持久恢复 |
| 文件/跨重启 | E-06临时文件损坏、E-12第二Registry reader；RunRegistry内存loader子进程12/12；原直接worker因.js缺失/marker超时失败保留 | 证明各列文件reader/worker合同；不等整Gateway/OS断电/所有副作用恢复。E/A需提供原事实/旧operation与新实例共同核对 |
| built parity | built子进程2/2、8文件内存转译文本局部一致；未构建共享dist | 证据不足：完整传递依赖/dirty-source一致性未证明。有权构建方提供匹配产物后复验，不把源码结果冒充built |
| 真实provider | 先前本地尝试HTTP200但incomplete/保存error；随后jinan40真实vLLM qwen3.6-35b-a3b+nsjail/rootfs的MODEL-A/B/RESUME三场景PASS（1/1测试） | 局部真实模型/并发项目/resume证据有效；不覆盖全provider、不合作取消/未知效果或E26。C供实际请求/usage，E供生命周期/投影补证 |
| Linux/nsjail隔离 | 实际rootfs文件/进程隔离和持久状态PASS；最初PATH不可用skip仍保留 | D负责隔离语义，E只验lease装配；PATH修复后的PASS不能删除早期skip或升级所有sandbox能力 |
| cgroup | service结束曾ENOENT，改可写app.slice后cgroup.procs Permission denied，限额FAIL | 证据不足以证明完整限额。D在有效delegation下验证实际限制；现有FAIL保留，不要求E修改宿主 |
| Linux lifecycle | 当前HEAD归档mandatory 62 PASS/2 FAIL/3 NOT_RUN/1 N/A；显式Node22/rootfs/nsjail重跑LIFE-GATEWAY-CANCEL/UNKNOWN-EFFECT仍Unpaired tool result/agent_invalid_state | 确定场景不满足；CancellationModel是fixture。A/B/D原配对/执行owner与E终态端联合复验；不靠真实provider smoke覆盖 |
| SDK entities | source/dist entities/execution-entities缺失，测试collection退出1；ME明确未有公开导出/持久cursor | 实现目标不满足，不列环境不可得或skip；E与D完成source/export/capability/DTO后复验 |
| 正式delete/全资源树非合作取消 | E已读生产delete/Router/child装配；本轮只写四文档，未构造真实磁盘删除；内存组合/one-shot对照不冒充该路径 | 动态证据不足；另行授权的隔离工件中A/E/C/D按各owner测实际退出，不能当作可读代码漏审 |
| 部署 | 已查appctl logged_in=false/token于10-17过期；未执行申请/构建/发布；不尝试重新认证或线上修改 | 证据不足：源码/localhost/远端smoke均不是生产部署。有权发布方提供部署版本/业务请求/生命周期证据 |
| 指定sandbox规范/旧台账 | 指定规范missing；旧AR/coverage/PARALLEL不可访问，DOC-03；当前各组README分工只读核对 | C-SANDBOX/C-CARDS证据不足；取得准确原文件再对照/沿原ID去重，当前26本地问题和所有原始失败保留 |

本轮目录/矩阵整理没有新增外部请求或写删工件；上述时间/结果均为原批次证据，不描述为本轮重新实测。全部适用项仍须以coverage明确四态及责任处置为准。

10-19文档收尾核对：E检查点30唯一、问题标题26唯一、证据目录26唯一，UNI7×8=56、四场景7×4=28；已验证当前新增相对链接/锚点、围栏配对与无行尾空白。七个关键源码EOF与记录一致，HEAD不变；这只证明索引/计数与静态记录一致，不证明dirty源码未发生等长变更或built依赖一致。本轮定向重读hostLifecycleRuntime:1–88、hostAdapters:1–76、LifecycleRuntime:1–89、traceCli:1–25、HookExecutionEventBus:1–99、HostTurnUnitRuntime:1–86，以及HookRuntime dispose/run/async registration和AsyncHookRegistry注册片段，核对限定满足命题/既有问题，没有重跑行为测试。第一次自动生成行号修正patch使用相对路径，被apply_patch以主checkout不存在该文件拒绝；无写入，随后改绝对指定worktree路径成功。所有本轮写入仍仅为E四文档。


### 10-18 M21.b/c Gateway dialog, attachment, permission and elicitation batch

在当前 dirty audit checkout 使用源码模式执行 13 个定向测试文件。Observed TAP result: `55 tests / 55 pass / 0 fail / 0 cancelled / 0 skipped`, exit 0。覆盖 attachment composition and registered-path authorization、upload manifest/path validation and streamed resolution、per-project upload admission、artifact lease release/reclaim、project file cursor and symlink boundaries、project registry normalization、model catalog selection、permission and elicitation duplicate/deadline/abort/teardown、durable elicitation crash-tail validation，以及 Gateway dialog/provider ownership。生产文件已读至 EOF；未修改生产代码、测试、依赖、dist 或部署。该 deterministic/local 批次不关闭 E-04 post-turn cleanup、E-13 consume-after-ack/native Promise hang、E-16 provider shutdown ordering、SDK entity 缺失或 X10/X11/X12/X13/X15 整体验收。

### 10-18 M21.a/X11 session and turn ownership batch

在当前 dirty audit checkout 使用源码模式执行 10 个定向测试文件：`agent-turn-inbox.spec.ts`、`host-turn-units.spec.ts`、`manual-compaction-controller.spec.ts`、`turn-steer-delivery.spec.ts`、`turn-environment.spec.ts`、`permission-overrides.spec.ts`、`gateway-manual-compaction-coordinator.spec.ts`、`manual-compaction-command.spec.ts`、`turn-metadata-tail.spec.ts`、`model-session-state.spec.ts`。Observed TAP result: `78 tests / 78 pass / 0 fail / 0 cancelled / 0 skipped`, exit 0。覆盖 durable FIFO admission/restore/discard、host unit ordering and failure continuation、manual compaction standalone/atomic replacement/abort/restart、steer durable-first claim/ack/failure、isolated turn environment、permission overrides、manual compaction Gateway projection、session metadata/title persistence and transcript reopen，以及 model-session caps/state projection。生产文件已读至 EOF，未修改生产代码、测试、依赖、dist 或部署。该批只提供 deterministic/local ownership evidence，不关闭 E-11 production Session/TurnRunner/Loop disposer、E-12 live/durable terminal mismatch、E-13 Gateway dialog ack failure 或 X11/X15 整体门禁。

### 10-18 M19/M20/E-21 cross-session entity integrity probe

使用当前生产 `RuntimeEntityStore` 与 `RuntimeObservation`，仅通过源码 `tsx` 注入两个 session 的 entity record：先在 `session-a` 写入一条记录并提交同一 event identity 的冲突副本，再写入干净的 `session-b` 记录，最后分别查询两个 session。退出码为 `0`，输出为 `records=1, completeness=incomplete, reasons=[record_conflict], sessionA=[record_conflict]`。干净的 `session-b` 只含一条自身记录，却继承了 `session-a` 的 `record_conflict`，确认 `RuntimeEntityStore.query()` 在按 `sessionId` 过滤记录前就汇总全局 conflict reason。该探针只覆盖进程内 entity store 的 conflict 污染；overflow、sequence gap、provider/workspace scope 与缺失的 SDK entity source 仍未闭合，因此不升级 E-21 之外的问题，也不改变 X13/X15 的未验收状态。未修改生产代码、测试、依赖或产物。

全部命令在指定 worktree 执行。未构建、写共享 dist、改源代码或测试。测试来源均为已有文件，不是本组新增。

## 环境与历史尝试

1. Node `v22.23.3`；本 checkout `node --import tsx` 直接运行四个 observation 文件：4 个 load failure，tsx 缺失，无断言执行。
2. 使用主 checkout 的绝对 tsx loader：26 项中 25 pass、1 import yaml 失败；其中 E-observation-review 14/14、runtime-observation 5/5、trace-store 5/5、observation-transport 1/2。该失败是环境，不是业务断言。
3. NODE_PATH 不解决 ESM yaml/jsonrepair；追加只在内存注册的 ESM resolver fallback，并为 CJS 设置 NODE_PATH 后，observation-transport 2/2、gateway-turn-completion-fence 5/5、D-handle-disposal 1/1、D-event-coordinator 1/1、D-sidecar-unknown-failures 0/8。共 17 项：9 pass、8 fail。SQLite experimental warning 不作失败。

以上有重跑，不相加为唯一测试总数。初步去重为 41 个 case：33 pass、8 fail；只表示列出的文件，本组尚未完成 test body 全覆盖。

## 可复跑测试入口

依赖解析借用 `/Users/a1/Desktop/claw/openbmb/PilotDeck/node_modules`，生产模块仍来自指定 worktree。脚本只在内存生成 loader，未落地文件。

```sh
NODE_PATH=/Users/a1/Desktop/claw/openbmb/PilotDeck/node_modules node <<'NODE'
const {spawnSync}=require('node:child_process');
const hook='export async function resolve(s,c,n){try{return await n(s,c)}catch(e){if(!s.startsWith(".")&&!s.startsWith("/")&&!s.startsWith("node:"))return n(s,{...c,parentURL:"file:///Users/a1/Desktop/claw/openbmb/PilotDeck/package.json"});throw e}}';
const bootstrap='data:text/javascript,'+encodeURIComponent('import {register} from "node:module";register('+JSON.stringify('data:text/javascript,'+encodeURIComponent(hook))+',import.meta.url)');
const files=[
 'tests/agent/runtime/runtime-observation.spec.ts',
 'tests/agent/runtime/trace-store.spec.ts',
 'tests/agent/runtime/E-observation-review.spec.ts',
 'tests/agent/runtime/observation-transport.spec.ts',
 'tests/gateway/gateway-turn-completion-fence.spec.ts',
 'tests/agent/scope/D-handle-disposal.spec.ts',
 'tests/gateway/D-event-coordinator.spec.ts',
 'tests/agent/modules/D-sidecar-unknown-failures.spec.ts',
];
const r=spawnSync(process.execPath,['--import',bootstrap,'--import','/Users/a1/Desktop/claw/openbmb/PilotDeck/node_modules/tsx/dist/loader.mjs','--test','--test-timeout=60000',...files],{stdio:'inherit'});
process.exit(r.status??1);
NODE
```

## E-01 断言之外的探针

2026-10-16 本轮使用 typescript.transpileModule 在内存加载已有 D-sidecar-unknown-failures fixture，仅将 test 注册器改为顺序收集，将 assert.rejects 改为 try/catch 和结果打印，并在后续 assertions 前 return。未改文件和生产代码。初次探针因外层模板换行转义 SyntaxError 没有运行；改 String.raw 后八项执行成功。

| mode | rejected | executeCalls | turn_completed | error turn_result |
| --- | --- | --- | --- | --- |
| recovered incomplete | false | 0 | 1 | 1，agent_invalid_state，incomplete |
| recovered unknown | false | 0 | 1 | 1，agent_invalid_state，unknown terminal |
| recovery unavailable | false | 0 | 1 | 1，agent_invalid_state，ledger unavailable |
| execute send failed | false | 1 | 1 | 1，agent_invalid_state，send acknowledgement lost |
| acceptance lost | false | 1 | 1 | 1，agent_invalid_state，connection closed |
| reconciliation failed | false | 1 | 1 | 1，agent_invalid_state，connection closed |
| unknown write failed | false | 1 | 1 | 1，agent_invalid_state，unknown write failed |
| terminal write failed | false | 1 | 1 | 1，agent_invalid_state，terminal write failed |

每项 eventTypes 相同：session_started、setup_completed、turn_started、input_accepted、user_prompt_submitted、agent_status、turn_failed、turn_completed、session_ended。每项 turn_result 包含 owner=transcript、operationId=D-turn:result 的 runtimeCommit。接线使用 createAgentSession 和 InMemoryTranscriptWriter；远端连接及 ledger 为注入 fixture，不能声称 real subprocess、真实 provider 或持久重启。

## 后续批次与证据边界

- host-lifecycle-runtime 2、callback-hook-executor 7、command-hook-executor 2、module-protocol 12、stream-replay-store 4：27/27 pass，测试命令使用上述 loader/解析回退，仅替换 files。
- 早一批 `run-registry.spec.ts`：12/12 pass。将 loader 放入 NODE_OPTIONS，让原 worker spawn 继承，tsx 把测试请求的 `.js` 路径解析到本工作树 `.ts`，未改测试。包含真实多进程并发 snapshot、真实 owner 退出后 interrupted、活跃 owner 交接。其他 Gateway 部分使用注入 session/registry；disk-full 和缺少 recordAgentStatusMessage 的 warning 为 fixture 触发，断言通过。不是整台 Gateway 进程重启验收；后续直接重跑结果见 2026-10-17 批次。
- runtime-subprocess.spec.ts：将两处 dist CLI 路径在内存替换为对应 src/*.ts，以 transpileModule 加载；NODE_OPTIONS 继承上述 loader。2/2 pass，stdio 和 TCP 都启动真实源码 CLI 子进程，三个 trace CLI query 也为真实子进程。provider fetch 是 503→SSE 的 fixture，每 transport sends=2，owner receipts/Context/reconstructable=true 断言通过。TAP 名称仍含 built，实际没有使用 built dist，严禁按名称误报。
- tcp-sidecar-transport.spec.ts：相同内存路径替换，把 builtSidecarPath 指向 src CLI，13/13 pass。前7个 reconnect/deadline 使用同进程 server + 实际 socket；第8为真实 CLI 子进程 hello，第9/10为真实源码子进程 restart before_effect/after_effect 和本地文件副作用；最后 steer stdio 为真实子进程、tcp 为同进程 server。真实 provider/nsjail 仍未验收。
- 截至此批，已有测试 case 去重 95：87 pass、8 fail（E-01）；另有 E-02/03/04 三个源码探针反例。通过数不是逐行或全部场景验收。

## 未执行 / 不可继承

- 早期批次未执行原始 built dist 版本 runtime-subprocess/tcp-sidecar；以上是源码路径变体。10-17 后续直接执行了既有 built TCP 产物，见下方追加批次；未由本组构建或写共享 dist，产物与审核源码的一致性仍未核实。
- 真实 provider、nsjail、生产部署未验收；SIGKILL/系统崩溃持久性不能从正常退出 worker 自动推断。
- 旧 AR/coverage/PARALLEL 不可用，DOC-03 不关闭。
- Typecheck/build 未运行；既有 BASE-01 不由本组修复或关闭。

## 续审批次：2026-10-16 至 10-17

host-turn-finalization.spec.ts 16、hook-execution-projection.spec.ts 2、permission-hook-lifecycle.spec.ts 7：25/25 pass，exit0。用前述loader，仅替换files列表。三份测试体已完整阅读。host fixture是实际Session/TurnRunner/Handle/内存writer，loop/hook错误注入；hook projection第二项启动实际createLocalGateway，但loop是注入runner。该项session-title曾向127.0.0.1:1尝试请求并重试两次后跳过，非真实provider成功证据。权限hook为实际bus/callback+注入emit，覆盖timeout/abort/late answer/teardown，非完整工具链。

唯一已有测试case累计137：129 pass、8 fail（E-01），没有把探针或重跑增加到该计数。新增的17项来自 agent-runtime-scope.spec.ts；探针不计入测试case。所有进程已退出；未写生产代码、测试或dist。

### 公开 Port / projector / SDK transport focused rerun（2026-10-17）

使用同一内存 ESM resolver 与主 checkout 的 `tsx` loader，在指定审核 worktree 执行；未修改测试或生产文件。

- `active-turn-snapshot.spec.ts`、`gateway-agent-event-projector.spec.ts`、`gateway-tool-result-artifact-store.spec.ts`、`gateway-turn-event-coordinator.spec.ts`：21/21 pass，exit0。覆盖 bounded volatile replay、terminal retention/replacement、status-only snapshot、注入 coordinator/projector、assistant/tool-result 映射及 advisory artifact 写入。工具 artifact 写入失败仍是非阻塞 preview 语义；这些测试不证明 durable transcript 或跨进程 replay。
- `packages/sdk/test/transport.test.ts` 的三个 focused case：3/3 pass，exit0。live stream sequence gap 被 `validation_error` 拒绝，无 terminal frame 返回 `result_unknown`，正常 durable 多页事件重建返回完整文本。该批与前述累计 case 有重叠，不增加 137 的去重计数。
- 本轮再次直接运行 `tests/agent/runtime/trace-store.spec.ts` 与 `tests/gateway/run-registry.spec.ts`：TraceStore 5/5 pass；RunRegistry/Gateway 14/17 pass。3 个失败均为环境/构建前置：测试通过 `run-registry-*.js` spawn worker，但当前 checkout 只有对应 `.ts` 文件，导致两个 marker timeout 和一个 `MODULE_NOT_FOUND`，不是生产断言失败。其余 9 个 RunRegistry/Gateway 用例（包括 accepted replay、late aborted terminal、delivery failure、result_unknown 和 paging）通过。

这批结果补齐了公开 Port 和 SDK live transport 的局部行为证据，但不改变既有 finding 状态；E-06 的 durable `run_events {gap:true}` 路径、E-07 的 accepted-send cleanup 路径、E-08 的 shared event-bus teardown 路径和 E-09 的 cancellation admission 路径仍由故障注入/生产 composition 探针单独复现。

### M19 TraceStore 并发 flush 探针（exit0；pending，不新增 finding）

早期生产 `JsonlRuntimeTraceSink` 在 capacity=1、存在 dropped range 时并发调用两次 `flush()`，稳定写出两条相同的 `integrity` JSONL 行；重复行本身不足以登记 finding。10-17 通过 `syncBuiltinESMExports()` 受控延迟 integrity appendFile，已证明 flush 等待期间新增 gap 被清空，升级为 E-10，详见下方；没有证明 reconstructable=true。

### M21.c failed 状态演进探针（早期exit0/pending；后续升级E-12）

直接调用生产 `FileRunRegistry` 可观察 `error(provider_error)` 后追加 `turn_completed` 将 `failed` 改为 `completed`。规范和 Gateway 路径要求迟到已确认结果不覆盖终态，但正常 Gateway 会把 host terminal 缓冲到 deferred delivery，并在交付失败时写 `gateway_delivery_failed`，未复现生产路径中的 `failed → completed`。该探针只证明公开 append API 的边界，尚不足单独立项；需真实 delayed terminal/registry writer 交错和统一 admission 复验。

10-17 再次实际文件探针：accepted revision=1/lastSeq=0 → error(provider_error) failed revision=2/lastSeq=1 → turn_completed completed revision=3/lastSeq=2；两个事件均持久保留，result 投影由 error 改为 turn_completed。Gateway 的 trailing delivery throw 既有测试保留 completed、只发 gateway_delivery_failed status，未走先 error 后 terminal 的路径；因此继续 pending，不把公开 API 序列当作完整生产竞态。

后续状态更正：下方E-12通过真实Gateway/Session/SDK链复现普通执行失败产生该序列，无需delayed terminal竞态；该确定失败投影问题已confirmed。早期探针及当时pending判断保留，不能继续把E-12写成仅公开API线索。

### 生命周期与五条 X 边追加批次（2026-10-17）

当前 worktree 已存在 node_modules、dist，均非本组创建。直接 `pnpm exec tsx --test <files>` 执行，未安装/构建/修改任何测试；以下按批报告，存在重叠，不累加到此前 137 的历史去重统计。

- sidecar.spec + module-protocol：32/32；callback-hook-executor + host-lifecycle-runtime + session-interaction-bundle：14/14。不能关闭 E-03/E-08/E-09。
- agent-registry + scoped-service-registry + agent-runtime-scope：26/26，覆盖 admission cutoff、abort/drain、子 scope/继承 lease、generation replacement、live delivery 排空与错误聚合。服务 fixture 不等于完整生产资源树。
- trace-store + runtime-observation + observation-transport + E-observation-review：26/26，覆盖 sink 失败/挂起、producer release、旧端/溢出/乱序/缺尾、query selector 和 CLI 非法参数；不覆盖 E-10 的新增 interleaving。
- gateway-turn-completion-fence + gateway-turn-event-coordinator + gateway-turn-replacement-coordinator + run-registry：19/22。三项失败仍为缺 `.js` worker 的 marker timeout/MODULE_NOT_FOUND，非产品断言；已通过的 Gateway fixture 覆盖旧 run fencing、终态缓冲、durable write failure 和分页。
- session-operation-ledger + tcp-sidecar-transport + observation-transport：19/19。TCP 文件未改路径，实际使用既有 dist/src/cli/pilotdeck-agent-loop-sidecar.js；覆盖 built hello/restart before_effect/after_effect、源码同进程 reconnect/deadline、stdio/TCP steer。built 产物存在且可运行不证明它匹配 dirty 源码；真实 provider、nsjail、部署均未通过。
- agent-publication-rollback 仅筛选 construction rollback、restore failure、elicitation ownership：3/3。真实临时 storage/projection 被回滚，elicitation 是计数 fixture；未重跑该文件另两项 recovery handshake case，不沿用其历史失败来否定本批。
- host-turn-finalization + D-consumer-close-drain + D-dispatcher-drain：19/19，X11 原 owner result 保存一次、typed unknown 不保存、SessionEnd 优先级和 return 后 yielding cleanup 排空通过局部。Loop/provider 是注入 generator，不代表真实不合作进程。

### TCP close 与 X10 composition 探针（exit0）

生产 AgentLoopSidecarTcpServer + 实际 localhost socket，在 loop.run 阻塞 gate 后调用 close：`closeReturned=true, aborted=false, finished=false`；释放 gate 后 `finished=true, aborted=false`。socket owner 的 close 不确认 operation drain，完整 sidecar shutdown 仍 pending；未把这个明确的所有权边界单列 bug。

生产 HostLifecycleRuntime → createSidecarDefaultModuleDispatcher.handlers.lifecycle → LifecycleRuntime → HookRuntime，两个注入 callback，分别运行 block/throw/abort：每项 dispatches=1，first hook 的 sessionId=host-session（覆盖 sidecar 提供的不同身份）；block 返回 effects=[block]，throw 返回一个 nonBlockingError；abort 后 second 仍执行且 aborted=true。这是 E-09 的 X10 组合证据，未验证真实跨进程 lost reply、全 scope 精确一次或 block 是否应短路后续 hook。

### E-10 flush 期间新增 overflow 丢失（两次 exit0）

在独立进程中临时包装 Node 内置 fs/promises 默认对象的 appendFile，使用 syncBuiltinESMExports 同步命名导出，仅第一次 integrity 写入等待 gate；真实生产 sink/observation 和真实临时 JSONL 不替换。capacity=1；emit 1/2 → flush snapshot gap 2 并阻塞 → emit 3/4 → 放行 → 再 flush。输出 records=[{seq:1},{seq:3}]，integrity.gaps=[{from:2,through:2}]，missingGap4=true。finally 恢复内置函数并删除临时目录，未写仓库代码/测试。

独立重复探针追加 queryRuntimeTrace，输出 completeness=incomplete、reconstructable=false，reasons 包含 collector_loss、sequence_gap、producer_end_missing、canonical_snapshot_missing、provider_log_reference_missing。因此 confirmed 边界是 overflow 范围记账遗漏；不能宣称丢失业务数据或出现虚假的可重建结果。生产 flush 在等待时发出的新 record/loss 没有被隔离，见 issues.md E-10。

### LocalGateway 实际装配与资源生命周期（2026-10-17）

直接执行，全部 exit0，按批报告，不并入历史137唯一case计数：

```sh
pnpm exec tsx --test tests/cli/local-gateway-agent-loop-deployment.spec.ts
pnpm exec tsx --test tests/cli/local-gateway-lifecycle-bundle.spec.ts tests/cli/local-gateway-bootstrap-bundle.spec.ts tests/cli/local-gateway-boot-resources.spec.ts tests/cli/project-session-runtime-bundle.spec.ts
pnpm exec tsx --test --test-name-pattern='retired project runtime keeps provider alive|local Gateway boot rolls back|project runtime shutdown clears' tests/cli/model-provider-runtime-lifecycle.spec.ts
```

- 实际 LocalGateway 装配5/5：TCP profile的模型/工具留在host、host one-shot子agent、TCP/stdio父abort传给child、TCP重连不重复工具/Session终态。临时project/storage与Gateway/Session组合真实，model是注入fixture；stdio使用已存在dist，未核实与当前源码一致性；无真实provider/nsjail/部署验收。
- 生命周期四文件7/7：watcher先停、逆序rollback、聚合清理错误、commit转移所有权、重复dispose复用promise、manager gate期间停止watcher、前步失败后继续所有后续步骤、重复/缺失inventory拒绝、plugin refresh失败逆序释放permission/project lease。各资源多为计数/gate fixture，不能推出真实资源树全部排空。
- 工厂三项3/3：真实createLocalGateway/ProjectRuntimeRegistry/临时配置与storage；provider和失败execution-world为fixture。旧generation在stream结束后仍被session lease保留，handle.dispose后provider恰好销毁一次；watcher后构造失败，工厂同步抛原错误后waitFor观察provider最终dispose一次；execution-world dispose抛错，registry仍清空shared Router state。TAP中的execution-world cleanup warning为预期注入，非该测试失败。

静态边界：LocalGatewayBootstrapBundle逆序rollback会聚合错误；createLocalGateway:1541–1546用void发起rollback并catch warning，工厂抛错本身没有回滚完成屏障。稳态LocalGatewayLifecycleBundle先gateway停接单、manager drain，与watcher停止交错，再providers/router/session MCP/project/provider/telemetry；各步骤错误只warn并继续。ProjectRuntimeRegistry将有session lease的generation留至release，SessionRouter负责先停新session并等pending creation/eviction/agent registry。以上不单独登记新finding，完整资源树、清理失败的剩余资源和不合作进程仍pending。

M09 native command取消探针：生产CommandHookExecutor默认native ShellPort执行`exec sleep 10`，100ms后AbortController.abort；返回`outcome=cancelled, aborted=true, elapsedMs=103`。它只证明当前macOS进程取消返回，不证明所有派生进程、HTTP/provider或nsjail取消，不消除E-09后续hook admission反例。

后续两批同样exit0：

```sh
pnpm exec tsx --test --test-name-pattern='local Gateway disposal' tests/cli/model-provider-runtime-lifecycle.spec.ts
pnpm exec tsx --test --test-name-pattern='session router close|session router shutdown|session router drains a session publication|dirty session recreation|failed dirty recreation|dirty recreation drains|Gateway session resources|gateway subagent runtime bundle' tests/gateway/session-router-lifecycle.spec.ts tests/cli/gateway-session-resource-lease-bundle.spec.ts tests/cli/gateway-subagent-runtime-bundle.spec.ts
```

第一批3/3：实际createLocalGateway/registry等provider cleanup gate、已接纳reload失败后的candidate cleanup、已invalidate且离开map的旧generation cleanup，然后才完成dispose。provider仍为fixture；证明等待次序，不证明真实provider进程已退出。

第二批9/9：六项生产SessionRouter/AgentHandle/AgentRegistry测试覆盖close abort+drain、shutdown幂等+拒新、shutdown等已接纳publication、dirty recreation替换与旧handle销毁、setup失败保留旧handle并销毁candidate、exact parent的continuable child清理；session/child为fixture。另两项lease逆序/幂等/失败继续和一项空闲subagent bundle disposal通过。该批并非十项router全文件执行，也未覆盖完整生产父子资源树。

M09 HTTP/agent/prompt取消追加（独立进程exit0；不计test case）：生产HttpHookExecutor默认fetch连接真实Node localhost HTTP server；server收到完整POST body后外部abort，返回outcome=non_blocking_error，server response的close事件已到达。finally销毁socket并等server.close，未留后台服务。AgentHookExecutor/PromptHookExecutor使用gate runner fixture，开始后abort再允许runner返回`{}`；两者runner均收到aborted signal，最终outcome=success。executor没有把abort自动当成副作用已撤销，真实agent/model provider仍未验收；这些结果不关闭HookRuntime取消后继续开始下一hook的E-09。

### E-10 完整可复跑命令（追加 exit0）

下面命令只在独立进程包装内置appendFile并创建/删除临时目录；不写仓库代码、测试或dist。输出records=[1,3]、gaps=[{from:2,through:2}]、missingGap4=true；query仍incomplete/reconstructable=false。

```sh
node --import tsx --input-type=module <<'NODE'
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from './src/agent/runtime/observation/TraceStore.ts';
import { RuntimeObservation } from './src/agent/runtime/observation/RuntimeObservation.ts';
const root = await fs.mkdtemp(join(tmpdir(), 'E10-flush-'));
const original = fs.appendFile;
let release, entered;
const gate = new Promise(resolve => { release = resolve; });
const blocked = new Promise(resolve => { entered = resolve; });
let delayed = false;
fs.appendFile = async function(path, data, ...args) {
  if (!delayed && String(data).includes('"type":"integrity"')) {
    delayed = true;
    entered();
    await gate;
  }
  return original.call(this, path, data, ...args);
};
syncBuiltinESMExports();
try {
  const sink = new JsonlRuntimeTraceSink({root}, {workspaceId:'w', sessionId:'s', turnId:'t'}, 'snapshot', 1);
  const observation = new RuntimeObservation({sessionId:'s', turnId:'t'}, sink);
  observation.record('diagnostic', 'one');
  observation.record('diagnostic', 'two');
  const flushing = sink.flush();
  await blocked;
  observation.record('diagnostic', 'three');
  observation.record('diagnostic', 'four');
  release();
  await flushing;
  await sink.flush();
  const lines = (await fs.readFile(sink.path, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  const records = lines.filter(line => line.type === 'record').map(line => line.record.producerSequence);
  const gaps = lines.filter(line => line.type === 'integrity').flatMap(line => line.gaps).map(({from,through}) => ({from,through}));
  assert.deepEqual(records, [1,3]);
  assert.deepEqual(gaps, [{from:2,through:2}]);
  const query = await queryRuntimeTrace({root}, {workspaceId:'w',sessionId:'s',turnId:'t'});
  assert.equal(query.completeness, 'incomplete');
  assert.equal(query.reconstructable, false);
  console.log(JSON.stringify({records,gaps,missingGap4:true,completeness:query.completeness,reconstructable:query.reconstructable,reasons:query.reasons}));
} finally {
  release();
  fs.appendFile = original;
  syncBuiltinESMExports();
  await fs.rm(root, {recursive:true,force:true});
}
NODE
```

### E-02 / E-03 / E-04 / E-05 可复跑探针

下面payload放进既有loader启动器的 `--input-type=module -e` 参数运行；全部import以本worktree为cwd。也可在node stdin入口先register前述resolver和tsx，再dynamic import。探针不是新增test文件。

公共启动器（将各段payload作为 `script`，不要写生产文件）：

```js
const {spawnSync} = require('node:child_process');
const hook = 'export async function resolve(s,c,n){try{return await n(s,c)}catch(e){if(!s.startsWith(".")&&!s.startsWith("/")&&!s.startsWith("node:"))return n(s,{...c,parentURL:"file:///Users/a1/Desktop/claw/openbmb/PilotDeck/package.json"});throw e}}';
const bootstrap = 'data:text/javascript,' + encodeURIComponent('import {register} from "node:module";register(' + JSON.stringify('data:text/javascript,' + encodeURIComponent(hook)) + ',import.meta.url)');
// script为以下String.raw payload；shell前缀沿用NODE_PATH。
const r = spawnSync(process.execPath, ['--import', bootstrap, '--import', '/Users/a1/Desktop/claw/openbmb/PilotDeck/node_modules/tsx/dist/loader.mjs', '--input-type=module', '-e', script], {stdio:'inherit', timeout:10000});
process.exit(r.status ?? 1);
```

E-02与E-04（本轮再次exit0）：

```js
const script = String.raw`
const {AsyncHookRegistry}=await import('./src/extension/hooks/execution/AsyncHookRegistry.ts');
const registry=new AsyncHookRegistry();
const input=()=>({id:'same',startedAt:new Date(),hookName:'h',hookEvent:'SessionStart',stdout:'',stderr:'',responseDelivered:false});
const old=registry.register(input()),current=registry.register(input());
console.log({phase:'replaced',oldActive:old.active,currentActive:current.active,count:registry.list().length});
old.dispose();
console.log({phase:'oldDisposed',currentActive:current.active,count:registry.list().length,completionAccepted:registry.complete('same')});
const {InProcessGateway}=await import('./src/gateway/client/InProcessGateway.ts');
const active=new Map();
const session={async *submit(input,options){yield {type:'turn_completed',sessionId:'s',turnId:options.turnId,result:{type:'success',sessionId:'s',turnId:options.turnId,stopReason:'completed',usage:{},permissionDenials:[],turns:1,startedAt:'now',completedAt:'now'}};}};
const router={beginTurn:(s,r)=>{if(active.has(s))return false;active.set(s,r);return true;},endTurn:s=>active.delete(s),activeTurnRunId:s=>active.get(s),getOrCreate:async()=>session,abort:async()=>{}};
const gateway=new InProcessGateway(router,{workspaceId:'same-workspace',afterTurnCompleted:()=>{throw new Error('maintenance failed');}});
for(const [sessionKey,runId] of [['s','r1'],['s2','r2']]){
 const events=[];let error;
 try{for await(const e of gateway.submitTurn({sessionKey,runId,channelKey:'test',message:'go'}))events.push({type:e.type,...(e.code?{code:e.code}:{})});}catch(e){error=e.message;}
 console.log({sessionKey,events,error});
}
`;
```

输出：replaced oldActive=false/currentActive=true/count=1；oldDisposed currentActive=false/count=0/completionAccepted=false。E-04第一轮events=[turn_completed]、error=maintenance failed；第二轮events=[error code=workspace_busy]。session/router为注入fixture，Gateway和Registry为生产类；不代表真实远端效果。

E-03实际TCP（exit0；只有factory计数是注入效果）：

```js
const script = String.raw`
import {createConnection} from 'node:net';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
const {AgentLoopSidecarServer}=await import('./src/agent/modules/transport/agentLoopSidecarServer.ts');
const {AgentLoopSidecarTcpServer}=await import('./src/agent/modules/transport/tcpAgentLoopSidecarServer.ts');
let executions=0,finals=0;
const tcp=new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(()=>({loop:{async *run(){executions++;return {result:{type:'success',sessionId:'s',turnId:'t',usage:{inputTokens:0,outputTokens:0},finishReason:'completed'},messages:[]};}},input:{}})));
const address=await tcp.listen({port:0});
const socket=createConnection(address);await once(socket,'connect');
const lines=createInterface({input:socket,crlfDelay:Infinity})[Symbol.asyncIterator]();
const send=m=>socket.write(JSON.stringify(m)+'\n');
async function until(pred){for(;;){const next=await Promise.race([lines.next(),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(new Error('timeout')),3000);timer.unref();})]);if(next.done)throw new Error('closed');const m=JSON.parse(next.value);if(m.final)finals++;if(pred(m))return m;}}
try{
 send({kind:'request',messageId:'h',method:'hello',payload:{}});await until(m=>m.inReplyTo==='h');
 const request={kind:'request',messageId:'e1',method:'execute',runId:'r',operationId:'o',requestId:'q',sessionId:'s',turnId:'t',idempotencyKey:'same',payload:{}};
 send(request);await until(m=>m.final===true);await new Promise(r=>setImmediate(r));
 send({...request,messageId:'e2'});await until(m=>m.final===true);
 console.log({executions,finals});
}finally{socket.destroy();await tcp.close();}
`;
```

输出executions=2、finals=2。此前PassThrough首轮过早重发命中active拒绝而exit13，不计通过；清理后重发的PassThrough和实际TCP都确认重复执行。未验证真实模型/非幂等工具。

过期 deadline 的同 operation 入口（生产 AgentLoopSidecarServer + PassThrough，状态查询夹在两次 execute 之间）输出：`factoryCalls=1`；首个请求 `final failed DEADLINE_EXCEEDED`；`status(requestId=q1)` 为 `state=failed, outcome=failed, requestIds=[q1]`；重试使用同一 `operationId=o`、新 `requestId=q2` 和未过期 deadline，先返回 accepted，随后 `final completed`。这与 E-03 相同，说明 `handleExecute` 忽略 `operations.accept` 返回的已结算 snapshot，不另立问题。

E-05实际WebSocket + SDK + 文件Registry（exit0）：

```js
const script = String.raw`
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {once} from 'node:events';import {WebSocketServer} from 'ws';
const {createPilotDeckClient}=await import('./packages/sdk/src/client.ts');
const {FileRunRegistry}=await import('./src/gateway/run/RunRegistry.ts');
const {InProcessGateway}=await import('./src/gateway/client/InProcessGateway.ts');
const {GatewayWsConnection}=await import('./src/gateway/server/GatewayWsConnection.ts');
const root=await mkdtemp(join(tmpdir(),'E-sdk-wire-'));let server;const sockets=new Set();
try{
 const registry=new FileRunRegistry(join(root,'registry.json'));
 const scoped={projectKey:'project-a',sessionKey:'s',runId:'r'};
 await registry.accept({...scoped,requestMaterial:'original'});
 for(const event of [{type:'assistant_text_delta',runId:'r',text:'project-a-answer'},{type:'turn_completed',runId:'r',finishReason:'completed'}])await registry.append({...scoped,event});
 const gateway=new InProcessGateway({sessionCount:()=>0},{runRegistry:registry});
 server=new WebSocketServer({host:'127.0.0.1',port:0});
 server.on('connection',socket=>{
  sockets.add(socket);socket.on('close',()=>sockets.delete(socket));
  new GatewayWsConnection({onMessage:h=>socket.on('message',d=>h(d.toString())),onClose:h=>socket.on('close',h),sendText:m=>socket.send(m),close:(c,r)=>socket.close(c,r)},{token:'pilot',serverVersion:'E-probe',gateway});
 });
 await once(server,'listening');
 const defaults={gatewayUrl:'ws://127.0.0.1:'+server.address().port,authToken:'pilot',projectKey:'project-a'};
 for(const variant of ['scoped-only','same-name-unscoped']){
  if(variant==='same-name-unscoped'){
   await registry.accept({sessionKey:'s',runId:'r',requestMaterial:'other'});
   for(const event of [{type:'assistant_text_delta',runId:'r',text:'unscoped-answer'},{type:'turn_completed',runId:'r',finishReason:'completed'}])await registry.append({sessionKey:'s',runId:'r',event});
  }
  const client=createPilotDeckClient(defaults);
  try{let outcome;try{outcome=await client.runs.result({sessionId:'s',runId:'r'});}catch(e){outcome={error:e.code,message:e.message};}console.log({variant,outcome});}
  finally{await client.close();}
 }
}finally{for(const s of sockets)s.terminate();if(server)await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true});}
`;
```

输出scoped-only: error=run_not_found、Run r is not registered；same-name-unscoped: status=completed、output=unscoped-answer、finishReason=completed。首轮router空fixture缺sessionCount，hello阶段TypeError导致exit1；补齐该方法后上述两场景exit0，不将首轮失败视为业务断言。此前内嵌transport分别验证default和explicit projectKey均丢失，实际Gateway/Registry也确认两者RUN_NOT_FOUND。无真实模型、完整session业务或生产部署。

E-04 async callback 追加探针（exit0，`--unhandled-rejections=warn`）：生产 InProcessGateway + 注入 session/router/workspaceId，`afterTurnCompleted` 为 async rejection。两轮输出均为 `turn_completed`，`active=[]`；捕获的 process `unhandledRejection` 为 `["async maintenance failed", "async maintenance failed"]`。这与同步 throw 分支不同：workspace 已释放，但默认异步维护 rejection 未进入 Gateway 错误隔离路径。未改变唯一测试 case 计数，未使用真实默认 provider。

## E-06 durable event gap 探针（exit0；不计入测试 case）

探针只替换 `globalThis.WebSocket`，生产 `createPilotDeckClient`/`runs.result` 入口不变。Gateway `run_get` 返回 `state=completed`、`lastSeq=3`、`turn_completed`；随后 `run_events` 故意返回 gap。

```text
empty-gap:   {events: [], nextSeq: 0, gap: true}
result:      {status: "completed", usage: {}, finishReason: "stop"}

partial-gap: {events: [{seq: 1, assistant_text_delta: "partial"}], nextSeq: 1, gap: true}
result:      {status: "completed", output: "partial", usage: {}, finishReason: "stop"}
```

`packages/sdk/src/client.ts:794–817` 的读取循环在空页直接 `break`，未读取 `gap`；在部分页也按 `nextSeq` 继续返回已收集文本。该行为违反 SDK SOP `docs/sdk/pilotdeck-sdk-development-sop.zh.md:541–551` 的“sequence gap 不得静默忽略、无法证明最终状态返回 result_unknown”要求，也违反 ACP `docs/architecture/acp-integration-contract.zh.md:59` 的历史 gap 不可恢复/未知要求。该探针不使用真实 provider，不修改生产代码或测试；E-06 计为独立 finding，测试总数仍为 137（129 pass、8 fail，E-01）。

## E-07 accepted response delivery failure 探针（exit0；不计入测试 case）

探针使用生产 `AgentLoopSidecarServer`、真实 `PassThrough` 输入和第二条生产 server connection；只替换输出为会在 accepted response 的 write callback 报错的 `Writable`，factory 仅用于计数，不代表真实模型副作用。

```text
executionCalls=0
status(requestId=req-1) -> state="running", requestIds=["req-1"]
retry(same operationId, requestId=req-2) -> OPERATION_ALREADY_ACTIVE
unhandledRejection -> "accepted delivery lost"
```

故障发生在 `handleExecute` 进入执行体 `try/finally` 之前，因此没有 final event 或统一 cleanup；`operations.accept`、controller、requestOperations、stream/replay 状态被保留。首次探针在等待两个 `serve` 自然结束时因主动销毁输入产生 exit13；随后以明确 `process.exit(0)` 重跑，输出相同且 exit0，前次不计入证据。未使用真实 provider、非幂等工具或持久重启。

### 10-18 E-07/E-23 terminal delivery failure 后续 operation probe（exit0；不计入测试 case）

使用生产 `AgentLoopSidecarServer`、真实 `PassThrough` 输入和内存 `Writable` 输出；输出在 terminal event 的一次 write callback 注入失败，factory 只计数并返回确定性 success Loop。首次 operation 的 accepted 与非终态 event 已写出，terminal delivery failure 后 Loop 仍只执行一次并完成 cleanup 中的 controller 删除；随后在同一 server 上提交第二个 operation，第二个 operation 正常执行并收到 terminal event。

故障后的实例私有状态为：`abortControllers=0`、`streamConnections=0`，但 `requestOperations=1`、`streamDeliveryChains=1`，replay store 仍保留首个 stream；第二个 operation 之后这些 request/delivery map 分别增至 `2/2`。探针同时观察到注入 error 的 unhandled rejection；它没有阻断后续 operation，但证明 terminal delivery failure 只释放 active connection/controller，不释放 request/delivery/replay retention。该结果加强 E-07 的 accepted/delivery cleanup 边界与 E-23 的 retention 证据，不新增问题编号；未使用真实 provider、非幂等工具或持久重启。

## E-08 shared HookExecutionEventBus teardown 探针（exit0；不计入 test case）

探针使用生产 `SessionInteractionBundle`、`AgentRuntimeScope`、`LifecycleRuntime`、`HookRuntime` 和 `HookExecutionEventBus`。主 `SessionStart` command hook 的 ShellPort 被故意挂起；随后触发已装配的 ConfigChange runtime，再开始真实 scope dispose，最后释放主/ConfigChange 两个 Shell 操作。主 hook 业务 dispatch 正常完成，但其共享 observer 事件被子 runtime 的 dispose 截断：

```text
observed = ["SessionStart:started", "ConfigChange:started"]
mainEvents = ["started", "response"]
runError = undefined
disposeError = undefined
```

`SessionInteractionBundle:145–191` 创建三个 runtime 共用一个 bus，`attach:286–315` 将 ConfigChange/FileChanged runtime 的 dispose 绑定到 scope；`HookRuntime.dispose:97–99` 会直接 dispose 该共享 bus。故障注入只证明 volatile hook projection 丢失，不证明业务 hook result 或 durable transcript 丢失，也未使用真实 provider；E-08 因此是独立 P2 finding，不与 E-02 合并。

## E-09 HookRuntime cancellation admission 探针（exit0；不计入 test case）

探针使用生产 `HookRuntime`、`CallbackHookExecutor` 和 `HookExecutionEventBus`，配置两个串行 callback hook。第一个 callback 阻塞，外部 `AbortController` 先 abort 后释放第一个 callback；第二个 callback 仍被生产 runtime 调用：

```text
calls = [
  ["first-start", false],
  ["first-end", true],
  ["second", true]
]
result.events = ["started:callback", "response:callback", "started:callback", "response:callback"]
```

没有异常，第二个 callback 明确看到 `signal.aborted=true`。`HookRuntime.runActive:137–208` 在 matcher 循环之间没有取消 admission 检查；该探针证明未开始 hook 在取消后仍执行，违反 serial cancellation 语义。它只使用注入 callback，不证明外部 provider 的副作用结果；E-09 是独立 P1 finding，不与 E-08 合并。

## 基线漂移

启动时已有大量 dirty/untracked 文件；恢复后 status 显示这些文件多数已 staged、pnpm-lock.yaml unstaged 修改、A/C 审核目录存在。所有这些均非本组修改。本组文档不依据 stage 状态证明内容稳定；最终结论须重读受影响函数并登记封板时 status/HEAD。当前仍进行中。

10-17 本批检查点：HEAD仍为44440c9fd23eacc73d0826e662f746bd28da5aa1，branch=standalone_alpha1_clean_1009；前后status条目一致，既有staged生产/测试/规范文件和unstaged pnpm-lock.yaml保留。仅本E目录四份文档由本组编辑；目录仍untracked，git diff --check对此不提供内容覆盖，另用Node直接读取四文件检查行尾空白、fence成对、本地链接和E-01–E-10唯一编号，全部通过。测试批次5/5、7/7、3/3、3/3、9/9已退出，HTTP/probe临时服务与目录已清理。未做全量typecheck/build、提交或部署；这不是最终封板，目标保持active/未验收。

## E-06 六种分页异常追加（exit0；不计test case）

当前checkout运行；只注入transport响应，生产SDK读取逻辑不变。六项均返回completed；不证明FileRunRegistry实际产生这些页。

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {createPilotDeckClientWithTransportFactory} from './packages/sdk/src/client.ts';
const event=(seq,text)=>({seq,event:{type:'assistant_text_delta',text}});
for(const variant of ['middle-gap','empty-no-gap','stalled-cursor','regressed-cursor','missing-sequence','overlapping-pages']){
 const requests=[];
 const transport={connect:async()=>({mode:'remote',protocolVersion:'test',serverVersion:'test'}),close(){},async *stream(){},async request(method,params){
  if(method==='run_get')return {state:'completed',sessionKey:'s',runId:'r',lastSeq:3,result:{type:'turn_completed',usage:{},finishReason:'stop'}};
  assert.equal(method,'run_events');requests.push(params.afterSeq);
  if(variant==='empty-no-gap')return {events:[],nextSeq:0,gap:false};
  if(variant==='stalled-cursor')return {events:[event(1,'partial')],nextSeq:0};
  if(variant==='regressed-cursor')return params.afterSeq===0?{events:[event(1,'one')],nextSeq:1}:{events:[event(2,'two')],nextSeq:0};
  if(variant==='missing-sequence')return {events:[event(3,'tail')],nextSeq:3,gap:false};
  if(variant==='overlapping-pages')return params.afterSeq===0?{events:[event(1,'one')],nextSeq:1}:{events:[event(1,'one'),event(2,'two'),event(3,'three')],nextSeq:3};
  return params.afterSeq===0?{events:[event(1,'one')],nextSeq:1}:{events:[event(3,'three')],nextSeq:3,gap:true};
 }};
 const client=createPilotDeckClientWithTransportFactory({},()=>transport);
 try{const result=await client.runs.result({sessionId:'s',runId:'r'});assert.equal(result.status,'completed');console.log(JSON.stringify({variant,afterSeq:requests,result}));}finally{await client.close();}
}
NODE
```

| variant | afterSeq请求 | output（全部status=completed） |
| --- | --- | --- |
| middle-gap | 0,1 | onethree |
| empty-no-gap | 0 | 无output |
| stalled-cursor | 0 | partial |
| regressed-cursor | 0,1 | onetwo |
| missing-sequence | 0 | tail |
| overlapping-pages | 0,1 | oneonetwothree |

读取`client.ts:794–817`在验证cursor之前append，不校验事件序号连续、去重或是否达到run_get.lastSeq。规范responsibilities:241要求重复页去重、版本/水位有效；与原E-06同一循环，沿用ID。

## E-11 默认Gateway关闭后仍写标题（exit0；不计test case）

真实createGateway/defaultFactory/SessionRouter/closeSession及生产内存writer；loop与title generator是注入fixture，没有真实模型或磁盘删除。完整命令：

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {createGateway} from './src/gateway/Gateway.ts';
import {InMemoryTranscriptWriter} from './src/session/transcript/InMemoryTranscriptWriter.ts';
const config={provider:'test',model:'test',cwd:process.cwd(),permissionMode:'default',permissionContext:{mode:'default',cwd:process.cwd(),additionalWorkingDirectories:[],canPrompt:false,bypassAvailable:false,rules:{allow:[],deny:[],ask:[]}}};
let releaseTitle,titleSignal,handle,scope;const titleGate=new Promise(resolve=>{releaseTitle=resolve;});let closes=0,loopDisposes=0;
class Writer extends InMemoryTranscriptWriter {async close(){closes++;}}
const transcript=new Writer();const gateway=createGateway({agent:{config,transcript,dependencies:{router:{},tools:{registry:{list:()=>[]}}},collectFileArtifacts:false,agentLoopFactory:()=>({snapshotFileState:()=>({}),async dispose(){loopDisposes++;},async *run(input){const {sessionId,turnId}=input.turn;const result={type:'success',sessionId,turnId,stopReason:'completed',usage:{},permissionDenials:[],turns:1,startedAt:'now',completedAt:'now'};yield {type:'turn_completed',sessionId,turnId,result};return {result,messages:input.turn.messages};}}),sessionTitleGenerator:async input=>{titleSignal=input.signal;return titleGate;},__configure:input=>{handle=input.handle;scope=input.scope;}}});
try{
 const events=[];for await(const e of gateway.submitTurn({sessionKey:'e-gateway-dispose',channelKey:'test',message:'hello',runId:'r'})){events.push(e.type);}
 assert.ok(events.includes('turn_completed'));assert.ok(titleSignal);
 await gateway.closeSession({sessionKey:'e-gateway-dispose'});
 const count=()=>transcript.entries.filter(e=>e.type==='session_metadata').length;
 const before={handle:handle.state,scope:scope.state,aborted:titleSignal.aborted,closes,loopDisposes,metadata:count()};
 releaseTitle('late gateway title');await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));
 const after={handle:handle.state,scope:scope.state,aborted:titleSignal.aborted,closes,loopDisposes,metadata:count()};
 assert.equal(before.handle,'disposed');assert.equal(before.scope,'disposed');assert.equal(after.metadata,before.metadata+1);assert.equal(after.aborted,false);assert.equal(closes,0);assert.equal(loopDisposes,0);
 console.log(JSON.stringify({path:'createGateway/defaultFactory/SessionRouter/closeSession',before,after}));
}finally{releaseTitle(null);await handle?.session.dispose();gateway.dispose();}
NODE
```

输出before={handle:disposed,scope:disposed,aborted:false,closes:0,loopDisposes:0,metadata:2}；after同前，仅metadata=3。生产SessionMetadataStore.saveAiTitle写出aiTitle=late gateway title。额外直接工厂探针（exit0）handle.dispose两次只调用configured.dispose，另行session.dispose才调用transcript.close/loop.dispose；直接TurnRunner.dispose（exit0）writer.close抛close failed时loop.dispose计数0，错误正常传播。后者是同一链的附加边界，不增加finding。

首轮迟到标题探针错误假设初始metadata为0，实际2，断言exit1；随后按差值before+1重跑exit0，默认Gateway组合再次exit0。保留首轮失败，不将其算作通过；探针结束均手动session.dispose，无后台gate或服务残留。

本批静态追加：AgentSession 1–412、TurnRunner 1–961、Gateway 1–102、SessionMetadataStore 1–121、responsibilities 1–313均全文补齐；createAgentSession当前EOF245（旧248更正）。completion-fence测试体1–157补齐但未重跑。另有ProjectSessionFactory160–250、SubagentSessionHost180–270实际工厂接线阅读。当时只证明登记范围；规范正文后续已补齐，但 production 资源树门禁仍 open。

## E-11 初始化失败回滚追加（exit0）

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {createAgentSessionWithStorageAsync} from './src/agent/session/createAgentSession.ts';
import {InMemoryTranscriptWriter} from './src/session/transcript/InMemoryTranscriptWriter.ts';
const config={provider:'test',model:'test',cwd:process.cwd(),permissionMode:'default',permissionContext:{mode:'default',cwd:process.cwd(),additionalWorkingDirectories:[],canPrompt:false,bypassAvailable:false,rules:{allow:[],deny:[],ask:[]}}};
let closes=0,loopDisposes=0,handle,scope;
class Writer extends InMemoryTranscriptWriter {async close(){closes++;}}
await assert.rejects(createAgentSessionWithStorageAsync({sessionId:'E-factory-rollback',config,transcript:new Writer(),dependencies:{router:{},tools:{registry:{list:()=>[]}}},agentLoopFactory:()=>({snapshotFileState:()=>({}),async *run(){throw new Error('unused');},async dispose(){loopDisposes++;}}),__configure:input=>{handle=input.handle;scope=input.scope;throw new Error('configure failed after loop construction');}}),/configure failed after loop construction/);
assert.equal(scope.state,'disposed');assert.equal(loopDisposes,0);assert.equal(closes,0);
console.log(JSON.stringify({path:'async-factory-configuration-rollback',scope:scope.state,unpublishedHandle:handle.state,closes,loopDisposes}));
await handle.dispose();await handle.session.dispose();
NODE
```

结果scope=disposed、unpublishedHandle=active、closes=0、loopDisposes=0；工厂已等待runtime资源回滚，仍未调用已创建Loop的disposer。未公布handle由测试__configure捕获，不能据此声称API返回了半初始化实例。结束手动dispose。

## Built 与运行环境门禁追加

直接执行原路径，未内存替换测试、未构建或写dist：

```sh
node --test dist/tests/agent/runtime/runtime-subprocess.spec.js
node --test dist/tests/tool/nsjail-isolation.spec.js dist/tests/cli/session-sandbox-gateway-e2e.spec.js
pnpm exec tsx --test tests/agent/session/agent-session-runtime-bundle.spec.ts tests/gateway/gateway-turn-completion-fence.spec.ts
```

第一项2/2 pass（exit0）：既有built stdio/TCP CLI和trace query真实子进程，真实临时Transcript/Trace/Invocation JSONL，2个fixture provider attempt（503后SSE成功），收据/Context/CLI reconstructable断言通过；不是真实provider。第二项0 pass、0 fail、3 skip（exit0）：Gateway隔离一项、nsjail隔离与cgroup两项均requires Linux。当前darwin/arm64、Node22.23.3，未设置PILOTDECK_NSJAIL_ROOTFS。第三项13/13 pass（8 bundle+5 fence，exit0）；测试体runtime-bundle已补齐1–313全文。上述是批次计数，不累加137。

Built局部文本一致性检查（只读，exit0）：读取tsconfig.json后以本地typescript.transpileModule、target ES2022/module ESNext在内存转译当前TS，移除双方sourceMappingURL行和尾空白再比较。createAgentSession、AgentSession、TurnRunner、agentLoopSidecarClient、agentLoopSidecarServer、TraceStore、Gateway及runtime-subprocess测试8/8文本相同。首次直接使用NodeNext选项孤立transpile被解释为CommonJS，8项首行不同；修正模块模式后才得到上述结果，不将首轮差异当作真实dist过期证据。未使用文件摘要；未验证所有传递依赖、声明或完整发布包，完整built门禁仍open。

package.json声明e2e:real-agent-lifecycle-hooks，但tests/agent/e2e/run-real-agent-lifecycle-hooks.ts与对应dist JS均不存在；本批未运行该缺失入口。read-only前置检查发现用户全局pilotdeck.yaml存在，所选provider/endpoint/credential均已配置，无环境占位缺失；只报告配置存在，不输出密钥/地址。未修改用户配置、运行大型compaction/seven-slot或部署。

## 真实 Provider 最小探针（未通过）

使用全局YAML中当前选择的provider2/CLAUDE_5boy00，parseModelConfig与createModelRuntime默认网络；仅发送固定文本Reply exactly E_RUNTIME_OK.，无工具、无仓库内容，retry maxRetries=0。生产stdio sidecar、host ModelInvokerPort、内存Transcript和临时内存日志收集；不持久保存请求或响应正文。

首批createGateway→submitTurn两项（maxOutputTokens64，源码stdio和既有built stdio）均断言exit1：各只有1次attempt和1次error turn_result、2份receipt；source为transport_error/responseComplete=false，built为HTTP200/incomplete/responseComplete=false。该批把observation当GatewaySubmitTurnInput额外字段传入，Gateway实际自行createTurnObservation，故外部收集数组为空；这是探针接线错误，不作为观测模块失败。

修正为正式Handle.submit(...,{observation,execution})后source-stdio再执行一次（maxOutputTokens512，外部35s abort、streamTimeout30s，exit1）。核心装配与输出如下，可据相同全局配置复跑；生产Factory/Loop/ModelRuntime均未改动：

```js
const raw = parseDocument(readFileSync(join(homedir(), '.pilotdeck/pilotdeck.yaml'), 'utf8')).toJS();
const selected = raw.agent.model;
const slash = selected.indexOf('/');
const provider = selected.slice(0, slash), model = selected.slice(slash + 1);
const modelConfig = parseModelConfig({providers: {[provider]: raw.model.providers[provider]}});
const runtime = createModelRuntime(modelConfig);
// prepare保留Loop request，仅覆盖maxOutputTokens512和thinking off；stream调用下面生产API。
yield* runtime.stream(prepared.request, {
  signal: context.abortSignal, streamTimeoutMs: 30000,
  retryPolicy: {decide: () => ({maxRetries: 0, delayMs: 0})},
  invocation: {context: {workspaceId: 'E-real', sessionId, turnId: 't', runId: 'r',
    logicalCallId: context.invocationId, caller: 'agent', runtimeCorrelation: context.runtimeCorrelation},
    sink: {stage() {}, append: async record => {attempts.push(record);}}},
});
// createAgentSessionWithStorage: minimal preset, isSubagent=true禁用标题，正式source-stdio factory；
// 注入上述model Port和空tools；InMemoryTranscriptWriter；timeout后abort。
for await (const event of created.handle.submit({type: 'text', text: 'Reply exactly E_RUNTIME_OK.'}, {
  turnId: 't', execution: {runId: 'r', operationId: 'o'}, observation, abortSignal: controller.signal,
})) events.push(event);
```

结果：eventTypes=session_started/setup_completed/turn_started/input_accepted/user_prompt_submitted/instructions_loaded/model_request_started/model_event/model_event/agent_status/turn_failed/turn_completed/session_ended；terminalTypes=[error]；turnResultCount=1、receipts=2、producers=2、producerEnds=2、observationBatches=5、providerStarts=1；attempts=[{outcome:incomplete,httpStatus:200,responseComplete:false}]。生产stream以事件结束，没有抛给Port catch的异常；成功断言error!==success失败。暂未进一步确诊HTTP200/incomplete的响应语义，不据此新增生产finding。

结论只限真实外部调用已发生、错误结果和跨进程观测有接线。没有真实provider成功、持久请求重建、provider取消/丢回复核对或部署证明。三个真实attempt均未通过，未改称stub通过或自动重试；所有探针session手动dispose，业务数据只在内存，无后台服务残留。

本次续审检查点：branch仍standalone_alpha1_clean_1009，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；git status条目与本批开始相同，既有dirty工作均保留。本组仅编辑E四份Markdown，未写生产/测试/依赖/dist，未提交、安装、构建或部署。直接Node校验四份文档行尾空白/fence/本地链接及E-01–E-11唯一且连续编号通过，git diff --check也通过（不覆盖untracked文档，故保留直接检查）。所有命令session已退出；目标仍active，五条X边与四场景未整体通过。待继续：producer ended水位合法wire反例、规范401–620/SDK未读区间、完整生产资源树与替换、真实provider成功和故障核对、完整built依赖、Linux/nsjail及部署证据；不因本批局部通过关闭任何finding。

## E-12 同run实时failed、持久completed（exit0）

当前dirty源码，`node --import tsx --input-type=module` stdin执行以下探针。生产Session工厂、TurnRunner、内存Transcript、Gateway、FileRunRegistry、真实localhost WebSocket、GatewayWsConnection与SDK；唯一执行故障由Loop fixture抛错注入，没有mock Registry/协议响应。使用源码SDK，不是打包黑盒验收。

```js
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {WebSocketServer} from 'ws';
import {FileRunRegistry} from './src/gateway/run/RunRegistry.ts';
import {SessionRouter} from './src/gateway/SessionRouter.ts';
import {InProcessGateway} from './src/gateway/client/InProcessGateway.ts';
import {GatewayWsConnection} from './src/gateway/server/GatewayWsConnection.ts';
import {createAgentSessionWithStorageAsync} from './src/agent/session/createAgentSession.ts';
import {InMemoryTranscriptWriter} from './src/session/transcript/InMemoryTranscriptWriter.ts';
import {createPilotDeckClient} from './packages/sdk/src/client.ts';
const root = await mkdtemp(join(tmpdir(), 'E-live-durable-failure-'));
let server, created, router, gateway, client;
const sockets = new Set();
try {
  const transcript = new InMemoryTranscriptWriter();
  const registry = new FileRunRegistry(join(root, 'registry.json'));
  const config = {provider:'test', model:'test', cwd:root, isSubagent:true,
    permissionMode:'default', permissionContext:{mode:'default', cwd:root,
      additionalWorkingDirectories:[], canPrompt:false, bypassAvailable:false,
      rules:{allow:[], deny:[], ask:[]}}};
  router = new SessionRouter({createSession:async ({sessionKey}) => {
    created = await createAgentSessionWithStorageAsync({sessionId:sessionKey,
      config, transcript, collectFileArtifacts:false,
      dependencies:{router:{}, tools:{registry:{list:()=>[]}}},
      agentLoopFactory:()=>({snapshotFileState:()=>({}),
        async *run() { throw new Error('injected execution failure'); }})});
    return created.handle;
  }});
  gateway = new InProcessGateway(router, {runRegistry:registry});
  server = new WebSocketServer({host:'127.0.0.1', port:0});
  server.on('connection', socket => {
    sockets.add(socket); socket.on('close', ()=>sockets.delete(socket));
    new GatewayWsConnection({
      onMessage:h=>socket.on('message', d=>h(d.toString())),
      onClose:h=>socket.on('close', h), sendText:m=>socket.send(m),
      close:(c,r)=>socket.close(c,r),
    }, {token:'pilot', serverVersion:'E-probe', gateway});
  });
  await once(server, 'listening');
  client = createPilotDeckClient({
    gatewayUrl:'ws://127.0.0.1:'+server.address().port, authToken:'pilot'});
  const run = client.runs.start({sessionId:'s', runId:'r',
    input:{type:'text', text:'fail'}});
  const live = await run.result();
  const durable = await client.runs.result({sessionId:'s', runId:'r'});
  const record = await registry.get({sessionKey:'s', runId:'r'});
  const events = await registry.events({sessionKey:'s', runId:'r'});
  const reloaded = await new FileRunRegistry(join(root, 'registry.json'))
    .get({sessionKey:'s', runId:'r'});
  const result = transcript.entries.find(e=>e.type==='turn_result');
  console.log(JSON.stringify({transcriptResult:result?.result?.type,
    live:{status:live.status, code:live.error?.code},
    registry:{state:record.state, result:record.result},
    reloadedState:reloaded.state, events, sdkDurable:durable}));
  assert.equal(result.result.type, 'error');
  assert.equal(live.status, 'failed');
  assert.equal(record.state, 'completed');
  assert.equal(durable.status, 'completed');
  assert.equal(reloaded.state, 'completed');
} finally {
  await client?.close(); await router?.shutdown(); gateway?.dispose();
  await created?.session.dispose();
  for (const socket of sockets) socket.terminate();
  if (server) await new Promise(resolve=>server.close(resolve));
  await rm(root, {recursive:true, force:true});
}
```

结果（exit0）：Transcript result=error；live={status:failed,code:agent_invalid_state}；durable seq1=turn_started、seq2=input_accepted、seq3=agent_status/turn_failed、seq4=error/agent_invalid_state、seq5=turn_completed/finishReason=model_error；record={state:completed,result:turn_completed}；reloadedState=completed；SDK durable={status:completed,usage:{},finishReason:model_error}。不是历史缺口，也没有并发或重复提交；确定失败经兼容completion变成成功分类。

失败记录保留：首轮live探针错误地以字符串传runs.start.input，SDK正常拒绝validation_error，exit1且finally清理；第二轮已得到上述live/durable矛盾，但finally误调公开run handle不存在的close导致exit1。createRunHandle:3120–3126实际在result结束后自行关闭观察transport；第三轮删除错误cleanup调用，并增加文件重读断言，exit0。第二轮遗留的本批临时目录随后删除，所有进程和socket均已退出。此前直接gateway.submitTurn后再经WS查询的独立探针亦exit0，只证明durable错误；以上以第三轮同run live对比作为主证据。不把失败探针计入pass，不增加137历史case。

静态链：TurnRunner584–607生成确定error；projector215–225/563–567分别投影error与兼容completion；Gateway1155–1183/1623–1628/1718–1727先存error后排空completion；Registry242–260把failed覆成completed；WS157按lastError决定final，SDK1208–1221保留failed，而3450–3478的durable结果分支直接认completion。现有durable fixture3690–3755只模拟孤立failed+error。联合owner、目标合同和关闭条件见issues.md E-12。

本批规范覆盖更正：module-entity401–620已clean补齐，与既有范围合为1–690全文；SDK SOP1–672前批补齐，本批673–953分三段读取，现1–953全文。一次整篇nl输出截断不计额外证据。规范覆盖不等于生产逐行审完；真实provider成功、完整资源树、producer结束水位、全传递built、Linux/nsjail、部署及原台账去重仍open。

本批最终检查点：现有durable测试通过1/1，命令为`node --import tsx --test --test-name-pattern='runs.result reconstructs durable output across paged event history' packages/sdk/test/transport.test.ts`；该fixture未覆盖E-12，不能关闭反例。Node直接读取四份文档的行尾空白、fence、本地链接和E-01–E-12唯一连续编号全部通过；git diff --check通过（不覆盖untracked文档）。branch/HEAD与本批开始一致，git status条目一致，生产/测试/依赖/dist只读，未安装、构建、提交或部署。本批所有命令已退出；目标active，未整体验收。

## E-12 外部取消的实时成功误分类（source-stdio，exit0）

先用公开agentLoopFactory注入等待abort的Loop fixture，真实WS control连接调用client.runs.abort；Transcript=aborted，live=completed/aborted_streaming，durable=aborted，exit0。随后去掉Loop fixture，改用生产createAgentLoopDeploymentFactory/source stdio及minimal preset；model Port仍fixture，取消传播、Loop收尾、Transcript提交和跨进程传输均生产实现。stdin执行`node --import tsx --input-type=module`，可复跑主体如下：

```js
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {WebSocketServer} from 'ws';
import {FileRunRegistry} from './src/gateway/run/RunRegistry.ts';
import {SessionRouter} from './src/gateway/SessionRouter.ts';
import {InProcessGateway} from './src/gateway/client/InProcessGateway.ts';
import {GatewayWsConnection} from './src/gateway/server/GatewayWsConnection.ts';
import {createAgentSessionWithStorageAsync} from './src/agent/session/createAgentSession.ts';
import {InMemoryTranscriptWriter} from './src/session/transcript/InMemoryTranscriptWriter.ts';
import {createPilotDeckClient} from './packages/sdk/src/client.ts';
import {createAgentLoopDeploymentFactory,resolveAgentLoopDeploymentProfile}
  from './src/agent/modules/transport/AgentLoopDeploymentProfile.ts';
const root=await mkdtemp(join(tmpdir(),'E-source-stdio-abort-'));
let server,client,gateway,router;
const created=[],sockets=new Set();
let entered;
const started=new Promise(r=>entered=r);
let modelAborted=false;
const deadline=setTimeout(()=>{console.error('probe deadline');process.exit(2);},15000);
try {
  const transcript=new InMemoryTranscriptWriter();
  const registry=new FileRunRegistry(join(root,'registry.json'));
  const model={
    async prepare({request}) {
      return {request,provider:request.provider,model:request.model};
    },
    async *stream({context}) {
      entered();
      const signal=context.abortSignal;
      if(!signal.aborted) await new Promise(resolve=>
        signal.addEventListener('abort',resolve,{once:true}));
      modelAborted=signal.aborted;
      yield {type:'message_end',finishReason:'aborted'};
    },
  };
  const config={agentLoop:{preset:'minimal'},provider:'test',model:'fixture',
    cwd:root,isSubagent:true,permissionMode:'default',
    permissionContext:{mode:'default',cwd:root,additionalWorkingDirectories:[],
      canPrompt:false,bypassAvailable:false,rules:{allow:[],deny:[],ask:[]}}};
  router=new SessionRouter({createSession:async({sessionKey})=>{
    const bundle=await createAgentSessionWithStorageAsync({sessionId:sessionKey,
      config,transcript,collectFileArtifacts:false,dependencies:{router:{},
        ports:{model,tools:{list:()=>[],executeAll:async()=>[]}},
        tools:{registry:{list:()=>[]},scheduler:{executeAll:async()=>[]}}},
      agentLoopFactory:createAgentLoopDeploymentFactory(
        resolveAgentLoopDeploymentProfile({env:{...process.env,
          PILOTDECK_AGENT_LOOP_TRANSPORT:'stdio'},cwd:root}))});
    created.push(bundle);
    return bundle.handle;
  }});
  gateway=new InProcessGateway(router,{runRegistry:registry});
  server=new WebSocketServer({host:'127.0.0.1',port:0});
  server.on('connection',socket=>{
    sockets.add(socket);socket.on('close',()=>sockets.delete(socket));
    new GatewayWsConnection({
      onMessage:h=>socket.on('message',d=>h(d.toString())),
      onClose:h=>socket.on('close',h),sendText:m=>socket.send(m),
      close:(c,r)=>socket.close(c,r),
    },{token:'pilot',serverVersion:'E-probe',gateway});
  });
  await once(server,'listening');
  client=createPilotDeckClient({gatewayUrl:'ws://127.0.0.1:'+server.address().port,
    authToken:'pilot',timeoutMs:10000});
  const run=client.runs.start({sessionId:'s',runId:'r',input:{type:'text',text:'wait'}});
  const observing=run.result();
  await started;
  await client.runs.abort({sessionId:'s',runId:'r',reason:'external stop'});
  const live=await observing;
  const durable=await client.runs.result({sessionId:'s',runId:'r'});
  const record=await registry.get({sessionKey:'s',runId:'r'});
  const result=transcript.entries.find(e=>e.type==='turn_result');
  console.log(JSON.stringify({modelAborted,transcript:result?.result,
    live,durable,state:record.state,
    events:(await registry.events({sessionKey:'s',runId:'r'})).map(e=>e.event)}));
  assert.equal(modelAborted,true);
  assert.equal(result.result.type,'aborted');
  assert.equal(record.state,'aborted');
  assert.equal(durable.status,'aborted');
  assert.equal(live.status,'completed');
} finally {
  clearTimeout(deadline);
  await client?.close();await router?.shutdown();gateway?.dispose();
  for(const bundle of created) await bundle.session.dispose();
  for(const socket of sockets) socket.terminate();
  if(server) await new Promise(resolve=>server.close(resolve));
  await rm(root,{recursive:true,force:true});
}
```

结果：modelAborted=true；Transcript result={type:aborted,stopReason:aborted_streaming,turns:1}；Registry=aborted；durable={status:aborted,reason:gateway_abort}；live={status:completed,usage:{},finishReason:aborted_streaming}。durable事件只有turn_started/input_accepted/model_request_started/turn_completed，最后没有error可触发SDK failed分支；Query.next把result无条件归completed。Gateway abortTurn1941–1961等待取消及fence unwind，控制RPC返回不代表实时SDK分类正确；它与调用Query自身abort时本地赋aborted是不同路径。

失败记录：首个source-stdio探针误写model.stream(_prepared,context)，而Port实际接收单个{prepared,context}；fixture报Cannot read properties of undefined (reading abortSignal)，Transcript保存agent_model_error，取消断言exit1。该次不是取消证据，恰好再次显示失败durable=completed，仍不单独计数；修正stream({context})后同链exit0。两次均finally关闭服务/session并删除临时目录，未写仓库代码、测试或dist，未使用外部provider。明确保存失败记录，不能将其计为取消通过。

## Gateway剩余正文与聚焦批次

本批分段补读InProcessGateway：1–106/107–212、2011–2140/2141–2260/2261–2380/2381–2467、2497–2610/2611–2730/2731–2751、2766–2875/2876–2982、3095–3210/3211–3330/3331–3450。与既有范围衔接至1–3601全文。GatewayWsConnection171–286/287–406/407–526/527–647补齐全文，frames151–166补齐全文。无截断输出据此计覆盖；方法委托到的所有领域实现不自动算已审。

五个coordinator/observer及其Port全文已读，GatewayUserDialogBus1–252亦补齐（读取请求至292，实际EOF252），符号/边界见coverage。replacement的close-before-rewrite依赖E-11释放链，源码注释本身不是后台writer已停止证据；telemetry观察不升级为权威结果。respondUserDialog在消费后等待recovered ack的失败路径尚未验证合法生产反例，保持pending。

原样执行：

```sh
node --import tsx --test tests/gateway/gateway-turn-replacement-coordinator.spec.ts tests/gateway/gateway-manual-compaction-coordinator.spec.ts tests/gateway/gateway-interaction-coordinator.spec.ts tests/gateway/gateway-ws-client-disconnect.spec.ts tests/gateway/user-dialog-lease.spec.ts
```

结果exit0，10/10 pass，无skip。测试体已逐行读；替换/交互/compaction是fixture Port，WS disconnect用真实localhost socket；不覆盖E-12外部取消、replacement全竞态、真实provider或完整资源释放树。不累计历史137唯一case。

本批结束检查点：branch仍standalone_alpha1_clean_1009，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1；status条目与开始一致，既有staged/unstaged/untracked工作保留。四份E文档直接空白/fence/本地链接与12个唯一编号检查通过，git diff --check通过；untracked内容由直接检查覆盖。stdio探针及10项测试session均已退出，无待轮询命令。本组仅写E四份文档，未改生产/测试/依赖/dist、未构建/安装/提交/部署。目标继续active，本批有新取消反例与逐行覆盖进展，不是blocked。

当时下一批缺口：GatewayUserDialogChannel只读180–246、Registry仅部分范围，respondUserDialog消费后ack失败尚无完整生产证据。该线索在下方续审升级为E-13；旧pending判断保留为时间点记录。余下生产资源树与替换、producer ended水位、真实provider成功、Linux/nsjail和原台账仍未关闭。

## E-13 live答复确认失败使原生工具悬空（10-18续审）

当前dirty源码执行，生产createLocalGateway、默认Session/AgentLoop、原生request_user_input、channel/journal/bus和Registry。仅model用固定tool-call fixture，公开recovery-only store注入list故障；未强制指定sidecar传输，不冒充真实provider或stdio/TCP验收。以下stdin命令exit0；有20s失败deadline，正常输出后主动process.exit，未等待悬空任务自然排空。

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalGateway} from './src/cli/createLocalGateway.ts';
import {DEFAULT_MODEL_CAPABILITIES} from './src/model/protocol/capabilities.ts';
const deadline=setTimeout(()=>{console.error('probe deadline');process.exit(2);},20000);
const root=await mkdtemp(join(tmpdir(),'E-dialog-real-tool-'));
let local;
try {
 await writeFile(join(root,'pilotdeck.yaml'),'schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models:\n        test: {}\n');
 let failList=false;const calls=[];const stored=new Map();
 const store={put(_key,d){calls.push('put');stored.set(d.request.requestId,d);},list(){calls.push('list');if(failList)throw new Error('injected recovery store read failure');return [...stored.values()];},remove(_key,id){calls.push('remove');stored.delete(id);}};
 let modelCalls=0;
 const model={async *stream(request){modelCalls++;yield {type:'request_started',provider:'test',model:'test'};yield {type:'message_start',role:'assistant'};if(!request.messages.some(m=>m.content.some(b=>b.type==='tool_result'))){assert.ok(request.tools.some(t=>t.name==='request_user_input'));yield {type:'tool_call_start',id:'input-1',name:'request_user_input'};yield {type:'tool_call_end',toolCall:{id:'input-1',name:'request_user_input',input:{prompt:'value'}}};yield {type:'message_end',finishReason:'tool_call'};return;}yield {type:'text_delta',text:'answer consumed'};yield {type:'message_end',finishReason:'stop'};},async complete(){return {role:'assistant',content:[{type:'text',text:'title'}],finishReason:'stop'};},getCapabilities(){return DEFAULT_MODEL_CAPABILITIES;},getMultimodal(){return {input:['text']};},getProviderProtocol(){return 'openai';},getProviderBaseUrl(){return undefined;}};
 local=createLocalGateway({projectRoot:root,pilotHome:root,fallbackProjectRoot:root,permissionMode:'bypassPermissions',userDialogStore:store,__testModelFactory:()=>model});
 const sessionKey='sdk:E-dialog';const events=[];let turnState='running';let readyResolve;const ready=new Promise(r=>readyResolve=r);
 const turn=(async()=>{try{for await(const e of local.gateway.submitTurn({sessionKey,workspaceCwd:root,channelKey:'test',message:'Ask for value.',mode:'bypassPermissions',sdkSessionConfig:{userDialogKinds:['input']}})){events.push(e);if(e.type==='user_dialog_request')readyResolve(e);}turnState='completed';}catch(e){turnState='rejected:'+e.message;}})();
 const request=await ready;failList=true;
 await assert.rejects(local.gateway.respondUserDialog({sessionKey,projectKey:root,requestId:request.requestId,result:{behavior:'answered',value:'ok'}}),/injected recovery store/);
 await new Promise(r=>setImmediate(r));
 const bus=local.gateway.getUserDialogBus();const afterFailure={pending:bus.pendingCount(sessionKey),stored:stored.size,turnState,modelCalls};
 failList=false;const retry=await local.gateway.respondUserDialog({sessionKey,projectKey:root,requestId:request.requestId,result:{behavior:'answered',value:'ok'}});
 let abortState='pending';const abort=local.gateway.abortTurn({sessionKey,reason:'probe cleanup'}).then(()=>abortState='resolved',e=>abortState='rejected:'+e.message);
 await new Promise(r=>setTimeout(r,300));
 const afterAbort={turnState,abortState,pending:bus.pendingCount(sessionKey),modelCalls,terminal:events.filter(e=>e.type==='turn_completed'||e.type==='error').map(e=>e.type),cancelled:events.filter(e=>e.type==='user_dialog_cancelled').length};
 let disposeState='pending';void local.dispose().then(()=>disposeState='resolved',e=>disposeState='rejected:'+e.message);
 await new Promise(r=>setTimeout(r,300));
 console.log(JSON.stringify({afterFailure,retry,afterAbort,disposeState,calls}));
 assert.deepEqual(afterFailure,{pending:0,stored:0,turnState:'running',modelCalls:1});assert.equal(retry.delivered,false);
 await rm(root,{recursive:true,force:true});clearTimeout(deadline);
 if(disposeState==='pending'){console.log('probe explicitly exits after bounded observation; normal disposal not established');process.exit(0);}
 await turn;await abort;
} catch(e){console.error(e);await rm(root,{recursive:true,force:true});clearTimeout(deadline);process.exit(1);}
NODE
```

输出：

```json
{"afterFailure":{"pending":0,"stored":0,"turnState":"running","modelCalls":1},"retry":{"delivered":false},"afterAbort":{"turnState":"running","abortState":"pending","pending":0,"modelCalls":1,"terminal":[],"cancelled":1},"disposeState":"pending","calls":["put","remove","list","list","list"]}
```

另有非断言性session-title invalid_json警告，来自fixture返回title文本，不是本例失败条件。abort后和dispose后分别只观察300ms，未测量无限等待；明确打印显式退出行。临时project删除，进程退出，无后台探针session；不能把exit0当正常dispose通过。

此前直接channel探针（同生产createLocalGateway/Registry，手工构造生产GatewayUserDialogChannel）输出afterFailure={pending:0,settlement:pending,stored:0}，retry={delivered:false}，controller.abort及bus.rejectSession后settlement仍pending，calls同为put/remove/list/list/list，exit0。它验证独立native Promise，生产工具探针进一步补齐实际Session装配；二者不重复算case。静态链及关闭条件见issues E-13。

正常路径对照命令：

```sh
node --import tsx --test --test-name-pattern='Gateway exposes the opt-in input dialog only to the owning SDK session' tests/sdk/agents-e2e.spec.ts
```

exit0，1/1 pass；只执行命名test，非全SDK测试。InputDialogModel418–462及该test4325–4407正文已读，无store故障。GatewayUserDialogChannel1–264（实际EOF264，不能按早期261请求边界记全文）、Journal1–131、Store1–92、requestUserInput1–101、ProjectSessionRuntimeBundle1–891补齐；Registry本批490–750连续正文、createLocalGateway1385–1438已读。journal测试1–54和HTTP store测试1–112全文已读，本批未执行。

## M20真实文件失败分支矩阵（exit0）

使用生产ContextStore/RuntimeObservation/JsonlRuntimeTraceSink和JsonlInvocationLogSink先生成可重建基线（complete/true），再只改临时目录的JSONL。无外部provider请求，不改仓库测试文件。执行以下stdin脚本，11组各自断言reconstructable=false及对应reason；不累计历史137，不代表全部失败分支或producer ended水位通过。

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {JsonlRuntimeTraceSink,queryRuntimeTrace} from './src/agent/runtime/observation/TraceStore.ts';
import {RuntimeObservation} from './src/agent/runtime/observation/RuntimeObservation.ts';
import {ContextStore} from './src/agent/runtime/context/ContextStore.ts';
import {JsonlInvocationLogSink,invocationLogPath} from './src/storage/invocationStorage.ts';
const root=await mkdtemp(join(tmpdir(),'E-trace-branches-'));
try {
 const scope={workspaceId:'w',sessionId:'s',turnId:'t'};const config={root};
 const sink=new JsonlRuntimeTraceSink(config,scope,'snapshot');const observation=new RuntimeObservation(scope,sink);
 observation.run(()=>{observation.record('lifecycle','producer.started');const context=new ContextStore([{role:'user',content:[{type:'text',text:'hello'}]}]);const call=observation.child({logicalCallId:'call',contextId:context.snapshot().contextId});call.record('request','request.canonical',{request:{messages:context.messages()},contextId:context.snapshot().contextId,revision:0});call.record('request','provider.attempt.started',{requestLogId:'log',logicalCallId:'call'},{...call.correlation,requestId:'request',attempt:1});observation.record('lifecycle','producer.ended');});
 await sink.flush();
 await new JsonlInvocationLogSink(config).append({...scope,runId:'run',caller:'agent',logicalCallId:'call',requestLogId:'log',requestId:'request',attempt:1,provider:'test',protocol:'openai',model:'test',stream:false,requestBody:'{}',requestBytes:0,outcome:'success',responseComplete:true,startedAt:new Date().toISOString(),completedAt:new Date().toISOString()});
 const base=await readFile(sink.path,'utf8');const rows=base.trim().split('\n').map(JSON.parse);const providerPath=invocationLogPath(config,'w','s');const providerBase=await readFile(providerPath,'utf8');
 const baseline=await queryRuntimeTrace(config,scope);assert.equal(baseline.reconstructable,true,JSON.stringify(baseline.reasons));const results=[];
 const cases=[
 ['invalid-json','invalid_trace_entry',r=>r,'{\n'],
 ['unknown-entry','unknown_trace_entry',r=>r,'{"type":"future_entry"}\n'],
 ['invalid-record','unknown_trace_entry',r=>r,'{"type":"record","record":{}}\n'],
 ['event-conflict','event_identity_conflict',r=>[...r,{...r[0],record:{...r[0].record,name:'changed'}}]],
 ['sequence-conflict','producer_sequence_conflict',r=>[...r,{...r[0],record:{...r[0].record,eventId:'other'}}]],
 ['missing-snapshot','context_snapshot_missing:',r=>r.map(x=>x.record.name==='context.initialized'?{...x,record:{...x.record,name:'hidden.initial'}}:x)],
 ['missing-revision','context_revision_missing:',r=>r.map(x=>x.record.name==='request.canonical'?{...x,record:{...x.record,data:{...x.record.data,revision:2}}}:x)],
 ['initial-conflict','context_initial_conflict:',r=>{const x=r.find(x=>x.record.name==='context.initialized');return [...r,{...x,record:{...x.record,eventId:'initial-other',producerId:'other',producerSequence:1,data:{snapshot:{...x.record.data.snapshot,messages:[]}}}}];}],
 ['invalid-batch','invalid_observation_batch',r=>r.map((x,i)=>i===0?{...x,record:{...x.record,name:'observation.batch',data:{gaps:'bad'}}}:x)]
 ];
 for(const [name,expected,change,extra=''] of cases){await writeFile(sink.path,change(structuredClone(rows)).map(JSON.stringify).join('\n')+'\n'+extra);const q=await queryRuntimeTrace(config,scope);assert.equal(q.reconstructable,false,name);assert.ok(q.reasons.some(r=>r.startsWith(expected)),name+JSON.stringify(q.reasons));results.push({name,completeness:q.completeness,expected});}
 await writeFile(sink.path,base);await writeFile(providerPath,'{\n'+providerBase);let q=await queryRuntimeTrace(config,scope);assert.ok(q.reasons.includes('provider_log_read_failed'));assert.equal(q.reconstructable,false);results.push({name:'provider-invalid-json',completeness:q.completeness,expected:'provider_log_read_failed'});
 await writeFile(providerPath,providerBase);await rm(sink.path);await mkdir(sink.path);q=await queryRuntimeTrace(config,scope);assert.ok(q.reasons.includes('storage_read_failed'));assert.equal(q.reconstructable,false);results.push({name:'runtime-read-EISDIR',completeness:q.completeness,expected:'storage_read_failed'});
 console.log(JSON.stringify({baseline:{completeness:baseline.completeness,reconstructable:baseline.reconstructable},branches:results}));
}finally{await rm(root,{recursive:true,force:true});}
NODE
```

结果：前10组completeness=incomplete，第11组runtime EISDIR=unavailable；11组均false并包含表中expected reason。initial-conflict额外引入other producer未结束，因此该组不主张唯一失败原因；只确认冲突reason出现和不能重建。无新finding；查询未越权修复历史。目录枚举非ENOENT异常、更多malformed operation数据、selector坏页与CLI参数负例尚未全验。

### CLI参数与Context链补证（各exit0）

以下九项调用生产runTraceCli，均在参数检查阶段reject；没有进入resolveInvocationStorageConfig/query，也未访问全局日志目录。不是CLI独立进程/打包入口验收。

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {runTraceCli} from './src/cli/traceCli.ts';
const cases=[
 [[],/Expected trace query/],
 [['query','--other','x'],/Invalid trace option/],
 [['query','--session'],/Invalid trace option/],
 [['query','--session','--turn'],/Invalid trace option/],
 [['query','--session','s','--session','s'],/Invalid trace option/],
 [['query','--turn','t'],/requires --session/],
 [['query','--session','s'],/Choose one/],
 [['query','--session','s','--turn','t','--message','m'],/Choose one/],
 [['query','--session','s','--turn','t','--format','xml'],/format must be/]
];
for(const [args,error] of cases)await assert.rejects(runTraceCli(args),error);
console.log(JSON.stringify({invalidArguments:cases.length,rejected:cases.length,queryStorageReached:false}));
NODE
```

输出invalidArguments=9、rejected=9、queryStorageReached=false。后一字段由已读控制流推导，不是storage spy计数。未测试参数合法后的所有环境解析及text/json输出组合。

Context链脚本通过生产sink保存人工构造的合法RuntimeRecord数据，再修改临时文件。基线只检查Context链未报错，没有provider记录，本身reconstructable=false（reasons=[provider_attempt_missing,provider_log_reference_missing]），不能冒充完整重建基线。前一11组矩阵另有完整complete/true基线。

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {RuntimeObservation} from './src/agent/runtime/observation/RuntimeObservation.ts';
import {JsonlRuntimeTraceSink,queryRuntimeTrace} from './src/agent/runtime/observation/TraceStore.ts';
const root=await mkdtemp(join(tmpdir(),'E-trace-chain-'));
try {
 const scope={workspaceId:'w',sessionId:'s',turnId:'t'};const sink=new JsonlRuntimeTraceSink({root},scope,'snapshot');const o=new RuntimeObservation(scope,sink);
 const before=[{messageId:'m1',version:1,value:{role:'user',content:[{type:'text',text:'hi'}]}}];
 const appended={role:'assistant',content:[{type:'text',text:'ok'}]};const after=[...before,{messageId:'m2',version:1,value:appended}];
 o.record('mutation','context.initialized',{snapshot:{contextId:'c',revision:0,messages:before}});
 o.record('mutation','operation.applied',{receipt:{contextId:'c',beforeRevision:0,afterRevision:1},operation:{type:'append',messages:[appended]},snapshot:{contextId:'c',revision:1,messages:after}});
 o.record('request','request.canonical',{request:{messages:after.map(m=>m.value)},contextId:'c',revision:1,sources:after.map(({messageId,version})=>({messageId,version}))});o.record('lifecycle','producer.ended');await sink.flush();
 const base=await readFile(sink.path,'utf8');const rows=base.trim().split('\n').map(JSON.parse);const baseline=await queryRuntimeTrace({root},scope);
 assert.ok(!baseline.reasons.some(r=>/context_chain|context_snapshot|context_revision|canonical_context/.test(r)),JSON.stringify(baseline.reasons));
 const cases=[['receipt-before',r=>r.data.receipt.beforeRevision=2,'context_chain_broken:c'],['missing-operation',r=>delete r.data.operation,'context_chain_broken:c'],['applied-revision',r=>r.data.snapshot.revision=9,'context_chain_broken:c'],['applied-values',r=>r.data.snapshot.messages[1].value.content[0].text='different','context_chain_broken:c']];
 const output=[];
 for(const [name,change,reason] of cases){const copy=structuredClone(rows);change(copy.find(x=>x.record.name==='operation.applied').record);await writeFile(sink.path,copy.map(JSON.stringify).join('\n')+'\n');const q=await queryRuntimeTrace({root},scope);assert.ok(q.reasons.includes(reason),name);assert.equal(q.reconstructable,false);output.push({name,reason,completeness:q.completeness});}
 const copy=structuredClone(rows);copy.find(x=>x.record.name==='request.canonical').record.data.sources=[{messageId:'wrong',version:1}];await writeFile(sink.path,copy.map(JSON.stringify).join('\n')+'\n');const q=await queryRuntimeTrace({root},scope);assert.ok(q.reasons.includes('canonical_context_mismatch:c'));assert.equal(q.reconstructable,false);output.push({name:'canonical-sources',reason:'canonical_context_mismatch:c',completeness:q.completeness});
 console.log(JSON.stringify({baselineReasons:baseline.reasons,branches:output}));
}finally{await rm(root,{recursive:true,force:true});}
NODE
```

五组均incomplete，前四组context_chain_broken:c，最后一组canonical_context_mismatch:c。query仍保留provider缺失reason，未宣称单一原因。上述CLI九项、Context五项均为探针分支计数，不增加历史case或finding数。

静态收口补读：ProjectSessionFactory1–361、SubagentSessionHost1–289全文，含各自imports/options、create/recreate/resume、prepare/merge、bind identity、seed验证、abort和rollback；tests/cli/project-session-factory.spec.ts1–60全文已读，本批未运行（其prepare被fixture替换，不能认证生产装配）。父工厂composeDisposer在finally释放prepared resources，但不额外补Session.dispose；子宿主交handle给manager，配置失败后分别诊断composition/storage清理错误，E-11不关闭。server270–350/385–451重读确认ended在正常flush后或catch前发布，未得到合法生产watermark丢失反例，继续pending。误查不存在的tests/agent/modules/sidecar-observation.spec.ts只返回文件不存在，不计阅读或测试。

本批检查点：四份E文档直接检查空白/fence/本地链接、E-01–E-13唯一连续编号及新增stdin脚本语法；git diff --check通过。branch保持standalone_alpha1_clean_1009，HEAD保持44440c9fd23eacc73d0826e662f746bd28da5aa1，status条目与开始相同；只修改四份E文档，既有生产/测试/lock/dist未写，未安装/构建/提交/部署。所有命令进程退出，E-13探针为显式退出且正常dispose未证；目标active，四场景/五条跨边、完整资源树、真实provider/Linux/nsjail/原台账门禁仍open。

## E-14 项目资源包同步清理短路（10-18，exit0）

真实createLocalGateway→Registry→ProjectRuntimeResourcesBundle，仅通过公开provider factory注入custom-router同步失败、无网络model及memory fixture；execution world为生产Node实现附计数。复现不依赖Session/Loop、没有借用私有字段。下列对照：sync-throw后world/model/memory均0，重复bundle与外层local.dispose后不变，model registry仍接受新stream；async-reject后三项均1且registry拒绝新stream。Registry两者均标disposed，外层warn后返回。正常退出前手动释放遗留资源，不能算产品清理成功。

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalGateway} from './src/cli/createLocalGateway.ts';
import {createNodeExecutionWorldBundle} from './src/tool/execution-world/ExecutionWorldBundle.ts';
import {createNativeRouterSessionCustomRouterPort} from './src/router/session/RouterSessionCustomRouterPort.ts';
import {DEFAULT_MODEL_CAPABILITIES} from './src/model/protocol/capabilities.ts';
const results=[];
for(const mode of ['sync-throw','async-reject']) {
 const root=await mkdtemp(join(tmpdir(),'E-project-dispose-'));let local,nativeWorld,runtime;const calls={custom:0,world:0,model:0,memory:0};
 const closeMemory=()=>{calls.memory++;};
 try {
  await writeFile(join(root,'pilotdeck.yaml'),'schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models:\n        test: {}\n');
  const nativeRouter=createNativeRouterSessionCustomRouterPort();
  const provider={providerId:'test',async *stream(){yield {type:'text_delta',text:'still callable'};},async complete(){return {role:'assistant',content:[],finishReason:'stop'};},getCapabilities(){return DEFAULT_MODEL_CAPABILITIES;},getMultimodal(){return {input:['text']};},getProviderProtocol(){return 'openai';},getProviderBaseUrl(){return undefined;},dispose(){calls.model++;}};
  local=createLocalGateway({projectRoot:root,pilotHome:root,modelInvocationProviderFactory:()=>[provider],routerSessionCustomRouterFactory:()=>({register:(...args)=>nativeRouter.register(...args),lookupRouter:(...args)=>nativeRouter.lookupRouter(...args),clear:()=>nativeRouter.clear(),dispose(){calls.custom++;nativeRouter.dispose();if(mode==='sync-throw')throw new Error('custom cleanup failed');return Promise.reject(new Error('custom cleanup failed'));}}),executionWorldBundleFactory:options=>{nativeWorld=createNodeExecutionWorldBundle(options);return {...nativeWorld,async dispose(){calls.world++;await nativeWorld.dispose();}};},memoryProviderFactory:()=>({memory:{async retrieve(){return {diagnostics:[]};},async captureTurn(){}},dispose:closeMemory})});
  runtime=local.registry.resolve(root);
  await assert.rejects(local.registry.disposeProjectRuntimes(),/custom cleanup failed/);
  const afterFirst={...calls};await assert.rejects(runtime.resourcesBundle.dispose(),/custom cleanup failed/);const afterRepeat={...calls};
  await local.dispose();const afterLocalDispose={...calls};
  let streamEvents=0;let streamError=false;try{for await(const event of runtime.modelProviders.stream({provider:'test',model:'test',messages:[]}))streamEvents++;}catch{streamError=true;}
  results.push({mode,runtimeState:runtime.runtimeState,afterFirst,afterRepeat,afterLocalDispose,streamEvents,streamError});
  if(mode==='sync-throw'){assert.deepEqual(afterFirst,{custom:1,world:0,model:0,memory:0});assert.equal(streamEvents,1);assert.equal(streamError,false);}else assert.deepEqual(afterFirst,{custom:1,world:1,model:1,memory:1});
  assert.deepEqual(afterRepeat,afterFirst);assert.deepEqual(afterLocalDispose,afterFirst);
 }finally {
  await runtime?.modelProviders.dispose();await nativeWorld?.dispose();await runtime?.router.shutdown();await runtime?.lsp.dispose();
  if(calls.memory===0)closeMemory();
  await local?.dispose();await rm(root,{recursive:true,force:true});
 }
}
console.log(JSON.stringify(results));
NODE
```

输出：

```json
[{"mode":"sync-throw","runtimeState":"disposed","afterFirst":{"custom":1,"world":0,"model":0,"memory":0},"afterRepeat":{"custom":1,"world":0,"model":0,"memory":0},"afterLocalDispose":{"custom":1,"world":0,"model":0,"memory":0},"streamEvents":1,"streamError":false},{"mode":"async-reject","runtimeState":"disposed","afterFirst":{"custom":1,"world":1,"model":1,"memory":1},"afterRepeat":{"custom":1,"world":1,"model":1,"memory":1},"afterLocalDispose":{"custom":1,"world":1,"model":1,"memory":1},"streamEvents":0,"streamError":true}]
```

async-reject对照仅比较实现接受一个rejected Promise时的控制流；其公开custom-router类型实际为dispose(): void，不将异步返回宣称成该Port新增能力。同步throw是原类型允许的失败。首次同类探针也exit0，但memory.retrieve fixture曾返回{attachments:[]}、finally只手工调整计数，虽从未调用retrieve且结论相同，仍以此修正为{diagnostics:[]}并真实调用closeMemory、补Router/LSP清理的重跑为有效证据。原首次输出计数保留在工具记录，不另计case。

另从正常运行直接local.dispose的独立命令，无先行Registry或bundle关闭：

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalGateway} from './src/cli/createLocalGateway.ts';
import {createNativeRouterSessionCustomRouterPort} from './src/router/session/RouterSessionCustomRouterPort.ts';
import {DEFAULT_MODEL_CAPABILITIES} from './src/model/protocol/capabilities.ts';
const root=await mkdtemp(join(tmpdir(),'E-direct-local-dispose-'));let local,runtime;let providerDisposed=0;
try{
 await writeFile(join(root,'pilotdeck.yaml'),'schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models:\n        test: {}\n');
 const native=createNativeRouterSessionCustomRouterPort();
 local=createLocalGateway({projectRoot:root,pilotHome:root,routerSessionCustomRouterFactory:()=>({register:(...a)=>native.register(...a),lookupRouter:(...a)=>native.lookupRouter(...a),clear:()=>native.clear(),dispose(){native.dispose();throw new Error('sync custom close');}}),modelInvocationProviderFactory:()=>[{providerId:'test',async *stream(){yield {type:'text_delta',text:'after-close'};},async complete(){return {role:'assistant',content:[],finishReason:'stop'};},getCapabilities(){return DEFAULT_MODEL_CAPABILITIES;},getMultimodal(){return {input:['text']};},getProviderProtocol(){return 'openai';},getProviderBaseUrl(){return undefined;},dispose(){providerDisposed++;}}]});
 runtime=local.registry.resolve(root);await local.dispose();let streamed=0;for await(const _ of runtime.modelProviders.stream({provider:'test',model:'test',messages:[]}))streamed++;
 console.log(JSON.stringify({localDispose:'resolved',runtimeState:runtime.runtimeState,providerDisposed,postDisposeStreamed:streamed}));
 assert.equal(providerDisposed,0);assert.equal(streamed,1);assert.equal(runtime.runtimeState,'disposed');
}finally{await runtime?.modelProviders.dispose();await runtime?.executionWorld.dispose();await runtime?.router.shutdown();await runtime?.lsp.dispose();await local?.dispose();await rm(root,{recursive:true,force:true});}
NODE
```

输出localDispose=resolved、runtimeState=disposed、providerDisposed=0、postDisposeStreamed=1；warn包含sync custom close，exit0。使用留存runtime引用直接调用其生产model registry，不声称Gateway停止后仍接受submitTurn；问题是provider owner实际未停止/释放，不是Gateway admission本身失效。

聚焦对照测试：

```sh
node --import tsx --test --test-name-pattern='project runtime resource bundle disposes a provider generation only once|project runtime shutdown clears shared Router state even when resource cleanup fails' tests/cli/model-provider-runtime-lifecycle.spec.ts
```

exit0，2/2 pass。测试420–437正常provider幂等释放，798–830注入async world disposer拒绝只断言shared state清空；二者不覆盖E-14同步custom-router故障。测试体上述两区间全文复核；1–107、660–722、871–930为fixture/Port补读，不宣称全985行测试体覆盖。不累计137历史唯一case。

本批源码覆盖按EOF核验：ProjectRuntimeRegistry1–1980、createLocalGateway1–2014、ProjectRuntimeResourcesBundle1–440全部；五个子bundleModel/ExecutionWorld/Router/Memory/ContextStorage分别1–71/134/91/87/38；RouterSessionCustomRouterPort1–91、ModelInvocationProviderRegistry1–316、BackgroundSubagentRuntime1–122。Registry构造/状态map/generation/SDK settings/MCP/恢复和createLocalGateway所有委托/辅助函数已逐段无截断阅读；不将委托端或整个子领域计成全审。model registry只在本层provider lease/drain、非真实网络。

新增待证边界：BackgroundSubagentRuntime.shutdown只abort而不等待done，Registry disposeRuntime随后释放generation；尚需确认生产背景子运行是否另有session/model lease排空，不凭直接start fixture立新finding。createSessionExecution在lease.acquire后写generation marker，无局部finally；marker失败时原lease如何撤销仍待实际provider装配复验。真实provider/Linux/nsjail/部署、完整四场景和producer ended水位继续open。不存在的project-runtime-resources-bundle测试及误猜model registry路径只返回missing，均未计覆盖或执行。

## E-15 会话创建失败后执行lease未回滚（中断恢复，10-18）

前段marker线索由下列生产装配探针取代为confirmed。systemError/403中断不计测试失败、通过或目标完成，E-01–E-14及历史证据保留。命令从唯一审核checkout运行；生产与测试文件不改，无build/install。文件错误来自临时目录，未替换fs API或私有方法。provider经公开Host/Tracking包裹，返回真实Node execution world，但provider创建/全局释放策略是fixture；未启动模型或nsjail。

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLocalGateway} from './src/cli/createLocalGateway.ts';
import {SessionExecutionProviderHost} from './src/sandbox/SessionExecutionProviderHost.ts';
import {createNodeExecutionWorldBundle} from './src/tool/execution-world/ExecutionWorldBundle.ts';
const root=await mkdtemp(join(tmpdir(),'E-session-marker-'));let local;const handles=[];const calls={create:0,handleDispose:0,providerDispose:0};
try{
 await writeFile(join(root,'pilotdeck.yaml'),'schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models:\n        test: {}\n');
 const key='marker-failure';const storageRoot=join(root,'execution');const marker=join(storageRoot,Buffer.from(key).toString('base64url'),'.pilotdeck','control','generation');
 await mkdir(marker,{recursive:true});
 const provider={id:'node-fixture',contractVersion:1,async probe(){return {ready:true,providerId:this.id};},async createSession(binding){calls.create++;await mkdir(binding.storage.workspace,{recursive:true});const world=createNodeExecutionWorldBundle({projectRoot:root,workspaceRoot:binding.storage.workspace,backgroundTaskStateDir:join(binding.storage.control,'tasks')});let disposed=false;const handle={sandboxKey:binding.sandboxKey,generation:binding.generation,guestCwd:'/workspace',hostWorkspaceRoot:binding.storage.workspace,world,async stop(){},async dispose(){if(disposed)return;disposed=true;calls.handleDispose++;await world.dispose();}};handles.push(handle);return handle;},async dispose(){calls.providerDispose++;await Promise.all(handles.map(h=>h.dispose()));}};
 const host=new SessionExecutionProviderHost(provider,{network:'deny'});
 local=createLocalGateway({projectRoot:root,pilotHome:root,sessionExecutionProvider:host,sessionExecutionStorageRoot:storageRoot});
 const runtime=local.registry.resolve(root);const context={sessionKey:key,projectKey:root,channelKey:'test'};
 await assert.rejects(local.registry.createSession(context),e=>e.code==='EISDIR');
 const afterFailure={...calls,sessionLeases:runtime.sessionLeases};
 assert.deepEqual(afterFailure,{create:1,handleDispose:0,providerDispose:0,sessionLeases:0});
 await rm(marker,{recursive:true});let retryCode;
 await assert.rejects(local.registry.createSession(context),e=>{retryCode=e.code;return retryCode==='session_conflict';});
 const afterRetry={...calls,sessionLeases:runtime.sessionLeases};assert.deepEqual(afterRetry,afterFailure);
 await local.dispose();assert.deepEqual(calls,{create:1,handleDispose:1,providerDispose:1});
 console.log(JSON.stringify({firstError:'EISDIR',afterFailure,markerRemoved:true,retryCode,afterRetry,afterLocalDispose:{...calls}}));
}finally{await local?.dispose();await Promise.all(handles.map(h=>h.dispose()));await rm(root,{recursive:true,force:true});}
NODE
```

exit0，输出：

```json
{"firstError":"EISDIR","afterFailure":{"create":1,"handleDispose":0,"providerDispose":0,"sessionLeases":0},"markerRemoved":true,"retryCode":"session_conflict","afterRetry":{"create":1,"handleDispose":0,"providerDispose":0,"sessionLeases":0},"afterLocalDispose":{"create":1,"handleDispose":1,"providerDispose":1}}
```

探针故意在provider全局dispose中真实关闭每个handle，因此不依赖D/SEP-08的全局排空缺陷；它证明运行中失败创建的本地回滚与重试问题。不会把最后local.dispose成功当首次创建回滚成功。lease和module full-read此前摘要行数偏大，当前wc+EOF核准Provider141/Lease62/Module24/Host83/Tracking108，按coverage更新，不把不存在的行算已读。误猜tests/cli/session-execution-provider.spec.ts返回missing，正确文件是tests/tool/session-execution-provider.spec.ts，本批仅阅读其1–180，不算全文件测试覆盖。

对照最小正常lease测试：`node --import tsx --test --test-name-pattern='session lease coalesces concurrent acquire and releases one handle' tests/tool/session-execution-provider.spec.ts`，exit0、1/1 pass；测试79–89只证明显式release幂等/coalescing，不含上层marker故障，不关闭E-15，不增加历史137 case。

## E-16 LocalGateway后台运行停机取消顺序（10-18，exit0）

静态补齐OneShotSubagentPort1–545、SubAgentSession1–457、SubagentProviderRegistry1–473，复核ProjectSessionRuntimeBundle435–464、Registry439–448/1496–1513及LocalGatewayLifecycleBundle42–68。后台run确实持有provider lease，subagent provider drain不负责发送后台controller的abort，取消却安排在后面的project shutdown；不是仅凭BackgroundSubagentRuntime.shutdown单方法立项。

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createLocalGateway} from './src/cli/createLocalGateway.ts';
import {DEFAULT_MODEL_CAPABILITIES} from './src/model/protocol/capabilities.ts';
const root=await mkdtemp(join(tmpdir(),'E-background-shutdown-'));let local,childSignal,releaseChild;let childExited=false;let shutdownResolved=false;
const childGate=new Promise(r=>{releaseChild=r;});
const model={async *stream(request,options){yield {type:'request_started',provider:'test',model:'test'};yield {type:'message_start',role:'assistant'};
 if(request.systemPrompt?.includes('E BACKGROUND MARKER')){childSignal=options?.signal;await new Promise(resolve=>{if(!childSignal||childSignal.aborted)resolve();else childSignal.addEventListener('abort',resolve,{once:true});void childGate.then(resolve);});childExited=true;return;}
 const hasResult=request.messages.some(m=>m.content.some(b=>b.type==='tool_result'));
 if(!hasResult){yield {type:'tool_call_start',id:'background',name:'agent'};yield {type:'tool_call_end',toolCall:{id:'background',name:'agent',input:{description:'Review',prompt:'E BACKGROUND MARKER',subagent_type:'reviewer'}}};yield {type:'message_end',finishReason:'tool_call'};return;}
 yield {type:'text_delta',text:'parent done'};yield {type:'message_end',finishReason:'stop'};},async complete(){return {role:'assistant',content:[],finishReason:'stop'};},getCapabilities(){return DEFAULT_MODEL_CAPABILITIES;},getMultimodal(){return {input:['text']};},getProviderProtocol(){return 'openai';},getProviderBaseUrl(){return undefined;}};
try{
 await writeFile(join(root,'pilotdeck.yaml'),'schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models:\n        test: {}\n');
 local=createLocalGateway({projectRoot:root,pilotHome:root,fallbackProjectRoot:root,permissionMode:'bypassPermissions',__testModelFactory:()=>model});
 const events=[];for await(const event of local.gateway.submitTurn({sessionKey:'background-shutdown',workspaceCwd:root,channelKey:'test',message:'review',mode:'bypassPermissions',sdkSessionConfig:{agents:{reviewer:{description:'Background',prompt:'E BACKGROUND MARKER',background:true,tools:[]}}}}))events.push(event);
 assert.ok(events.some(e=>e.type==='turn_completed'));
 for(let i=0;i<100&&!childSignal;i++)await delay(10);assert.ok(childSignal,'child entered model');
 const runtime=local.registry.resolve(root);const tasks=runtime.backgroundSubagents.list();assert.equal(tasks.length,1);
 const shutdown=local.dispose().then(()=>{shutdownResolved=true;});await delay(300);
 const beforeManualStop={shutdownResolved,childAborted:childSignal.aborted,childExited,taskStatus:tasks[0].status,runtimeState:runtime.runtimeState};
 assert.equal(shutdownResolved,false);assert.equal(childSignal.aborted,false);assert.equal(childExited,false);
 const stopped=await local.gateway.stopBackgroundTask({sessionKey:'background-shutdown',projectKey:root,taskId:tasks[0].taskId});
 await shutdown;
 console.log(JSON.stringify({parentCompleted:true,beforeManualStop,manualStop:stopped,afterManualStop:{shutdownResolved,childAborted:childSignal.aborted,childExited,runtimeState:runtime.runtimeState}}));
}finally{releaseChild();await local?.dispose();await rm(root,{recursive:true,force:true});}
NODE
```

```json
{"parentCompleted":true,"beforeManualStop":{"shutdownResolved":false,"childAborted":false,"childExited":false,"taskStatus":"running","runtimeState":"active"},"manualStop":{"stopped":true,"status":"cancelled"},"afterManualStop":{"shutdownResolved":true,"childAborted":true,"childExited":true,"runtimeState":"disposed"}}
```

模型fixture不访问网络，使用生产默认deployment选择，未强制指定stdio/TCP，不宣称真实外部provider或built dist验收。首次探针误调用不存在的registry.stopBackgroundTask，exit1；finally先release fixture gate再await local.dispose并清临时目录，未遗留运行进程。修正为公开gateway.stopBackgroundTask后以上exit0有效；不将前次错误计case/PASS。300ms只是观察窗口，真正依赖环见issues E-16，手动stop释放它；不能把显式stop后的正常结束当自动shutdown通过。

既有对照：

```sh
node --import tsx --test --test-name-pattern='createLocalGateway runs SDK background AgentDefinitions after the parent turn and lets the owner stop them|createLocalGateway runs AgentDefinition observers in a detached read-only sidechain' tests/sdk/agents-e2e.spec.ts
```

exit0、2/2 pass。background体2840–2913先stopBackgroundTask再finally dispose；observer体2914–2998先model.release再dispose，两者均未覆盖停机主动取消在途child。background fixture1230–1288已读，observer fixture本批未全文读，不把全测试文件计覆盖。stdout session-title invalid_json为fixture返回普通文本导致的已有诊断，不是本次失败。此批1+2正常对照不累计137历史唯一case，不关闭E-11/E-06或任何外部门禁。

## E-06 生产文件读取链缺序补证（10-18，exit0）

先用真实Registry生成完整合法文件并验证baseline，再只修改临时快照，保留record.lastSeq/result而删除events。transport只是公开request适配生产Gateway，无协议响应fixture；未使用WebSocket、不证明正常writer产生坏文件。

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {FileRunRegistry} from './src/gateway/run/RunRegistry.ts';
import {InProcessGateway} from './src/gateway/client/InProcessGateway.ts';
import {createPilotDeckClientWithTransportFactory} from './packages/sdk/src/client.ts';
const root=await mkdtemp(join(tmpdir(),'E-durable-file-gap-'));let client,gateway;
try{
 const path=join(root,'runs.json');const registry=new FileRunRegistry(path);const ref={sessionKey:'s',runId:'r'};
 await registry.accept({...ref,requestMaterial:'fixed'});
 await registry.append({...ref,event:{type:'assistant_text_delta',text:'missing-'}});
 await registry.append({...ref,event:{type:'assistant_text_delta',text:'tail'}});
 await registry.append({...ref,event:{type:'turn_completed',usage:{},finishReason:'stop'}});
 const original=JSON.parse(await readFile(path,'utf8'));const key=Object.keys(original.events)[0];
 gateway=new InProcessGateway({sessionCount:()=>0},{runRegistry:registry});
 const replies=[];const transport={async connect(){return {mode:'remote',protocolVersion:'test',serverVersion:'test'};},close(){},async *stream(){},async request(method,params){if(method==='run_get')return gateway.runGet(params);assert.equal(method,'run_events');const reply=await gateway.runEvents(params);replies.push(reply);return reply;}};
 client=createPilotDeckClientWithTransportFactory({},()=>transport);
 const baseline=await client.runs.result({sessionId:'s',runId:'r'});assert.equal(baseline.output,'missing-tail');
 const results=[];
 for(const mode of ['missing-prefix','missing-all']){const snapshot=structuredClone(original);snapshot.events[key]=mode==='missing-all'?[]:snapshot.events[key].filter(e=>e.seq!==1);await writeFile(path,JSON.stringify(snapshot));replies.length=0;const result=await client.runs.result({sessionId:'s',runId:'r'});assert.equal(result.status,'completed');if(mode==='missing-prefix')assert.equal(result.output,'tail');else assert.equal(result.output,undefined);results.push({mode,recordLastSeq:(await registry.get(ref)).lastSeq,pages:structuredClone(replies),result});}
 console.log(JSON.stringify({baseline:{status:baseline.status,output:baseline.output},results}));
}finally{await client?.close();gateway?.dispose();await rm(root,{recursive:true,force:true});}
NODE
```

baseline completed/missing-tail；missing-prefix page seq2、seq3/nextSeq3、无gap，SDK completed/tail；missing-all page events=[]、无gap，SDK completed/无output。两次recordLastSeq=3。生产Gateway只判断afterSeq>lastSeq；没有内部序列/记录水位一致性校验，SDK也不检查收集覆盖。保留正常writer、真实crash与网络组合缺口，沿用E-06。

## E-11 实际项目session disposer补证（10-18，exit0）

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalGateway} from './src/cli/createLocalGateway.ts';
const root=await mkdtemp(join(tmpdir(),'E-project-handle-dispose-'));let local,handle;let loopDisposes=0;
try{
 await writeFile(join(root,'pilotdeck.yaml'),'schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models:\n        test: {}\n');
 local=createLocalGateway({projectRoot:root,pilotHome:root,__testAgentLoopFactory:()=>({snapshotFileState:()=>({}),async *run(){throw new Error('not run');},async dispose(){loopDisposes++;}})});
 const runtime=local.registry.resolve(root);handle=await local.registry.createSession({sessionKey:'dispose-project-session',projectKey:root,channelKey:'test'});
 assert.equal(runtime.sessionLeases,1);await handle.dispose('audit');await handle.dispose('audit-repeat');
 const afterHandle={handleState:handle.state,sessionLeases:runtime.sessionLeases,loopDisposes};assert.equal(loopDisposes,0);assert.equal(runtime.sessionLeases,0);
 await local.dispose();const afterLocal={runtimeState:runtime.runtimeState,loopDisposes};assert.equal(loopDisposes,0);
 await handle.session.dispose();assert.equal(loopDisposes,1);
 console.log(JSON.stringify({afterHandle,afterLocal,afterManualSessionDispose:{loopDisposes}}));
}finally{await handle?.session.dispose();await local?.dispose();await rm(root,{recursive:true,force:true});}
NODE
```

输出afterHandle={handleState:disposed,sessionLeases:0,loopDisposes:0}、afterLocal={runtimeState:disposed,loopDisposes:0}、afterManualSessionDispose.loopDisposes=1。使用内部__testAgentLoopFactory，仅跟踪装配出的Loop资源释放、run未调用，没有模型/工具/网络/标题行为，不替代既有Gateway迟到标题动态证据。首次探针误读不存在的handle.scope.state而exit1；finally确实Session.dispose/local.dispose并删临时目录，修正版去掉该字段后exit0。不声称本批scope计数，不增加finding/case。

## X13 / E-15 execution_entities观测与资源权威分叉（10-18，exit0）

公开`createLocalGateway`装配的`SessionExecutionTracking`写入共享`RuntimeEntityStore`，但查询返回的是有界进程内副本。正常创建/释放与marker故障各做一条生产链探针：

```sh
node --import tsx --input-type=module <<'NODE'
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {createLocalGateway} from './src/cli/createLocalGateway.ts';import {SessionExecutionProviderHost} from './src/sandbox/SessionExecutionProviderHost.ts';import {createNodeExecutionWorldBundle} from './src/tool/execution-world/ExecutionWorldBundle.ts';
const root=await mkdtemp(join(tmpdir(),'E-execution-entities-failure-'));let local;const handles=[];const calls={create:0,dispose:0,provider:0};
try{await writeFile(join(root,'pilotdeck.yaml'),'schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test-only\n      models:\n        test: {}\n');const sessionKey='entities-failure';const storageRoot=join(root,'exec');const marker=join(storageRoot,Buffer.from(sessionKey).toString('base64url'),'.pilotdeck','control','generation');await mkdir(marker,{recursive:true});
 const provider={id:'entity-failure-fixture',contractVersion:1,async probe(){return {ready:true,providerId:this.id};},async createSession(binding){calls.create++;const world=createNodeExecutionWorldBundle({projectRoot:root,workspaceRoot:binding.storage.workspace,backgroundTaskStateDir:join(binding.storage.control,'tasks')});let disposed=false;const h={sandboxKey:binding.sandboxKey,generation:binding.generation,guestCwd:'/workspace',world,async stop(){},async dispose(){if(disposed)return;disposed=true;calls.dispose++;await world.dispose();}};handles.push(h);return h;},async dispose(){calls.provider++;}};
 const host=new SessionExecutionProviderHost(provider,{network:'deny'});local=createLocalGateway({projectRoot:root,pilotHome:root,sessionExecutionProvider:host,sessionExecutionStorageRoot:storageRoot});
 await assert.rejects(local.registry.createSession({sessionKey,projectKey:root,channelKey:'test'}),e=>e.code==='EISDIR');const observed=await local.gateway.executionEntitiesQuery({sessionKey});assert.deepEqual(observed.records.map(r=>[r.operation,r.phase]),[['create','started'],['create','confirmed']]);assert.equal(calls.dispose,0);await local.dispose();console.log(JSON.stringify({observed:{completeness:observed.completeness,records:observed.records.map(r=>({operation:r.operation,phase:r.phase,generation:r.generation,provider:r.providerId}))},calls}));
}finally{await local?.dispose();await Promise.all(handles.map(h=>h.dispose()));await rm(root,{recursive:true,force:true});}
NODE
```

输出`observed.completeness=process_local`，records仅`create started/confirmed`，`calls={create:1,dispose:0,provider:1}`；finally手动关闭fixture handle仅用于无泄漏退出，不能算产品回滚。正常路径另测到create started/confirmed后dispose started/confirmed，状态仍process_local。此证据证明观测投影不拥有lease、也不会自动补写失败dispose；X13不能用execution_entities查询替代资源权威状态或跨进程持久事实。与E-15共用失败触发点，不新增finding。

## 恢复后定向测试复跑（10-18，均 exit0）

以下只验证局部合同，不改变 E-01–E-16 状态或四场景/X边验收：

```sh
node --import tsx --test --test-name-pattern='dirty session recreation publishes the replacement and disposes the previous handle|failed dirty recreation keeps the previous published handle' tests/gateway/session-router-lifecycle.spec.ts
# 2/2 pass

node --import tsx --test --test-name-pattern='ProjectSessionFactory releases prepared resources when storage creation fails|ProjectSessionFactory releases prepared resources when reload snapshot fails' tests/cli/project-session-factory.spec.ts
# 2/2 pass

node --import tsx --test --test-name-pattern='provider registry rejects duplicate ids and disposes providers once|session lease coalesces concurrent acquire and releases one handle' tests/tool/session-execution-provider.spec.ts
# 2/2 pass

node --import tsx --test tests/agent/runtime/E-observation-review.spec.ts
# 14/14 pass

node --import tsx --test --test-name-pattern='transport rejects stream sequence gaps|runs.result reconstructs durable output across paged event history' packages/sdk/test/transport.test.ts
# 2/2 pass

node --import tsx --test --test-name-pattern='project runtime resource bundle disposes a provider generation only once|project runtime shutdown clears shared Router state even when resource cleanup fails|local Gateway disposal awaits project runtime cleanup and rejects new runtime construction' tests/cli/model-provider-runtime-lifecycle.spec.ts
# 3/3 pass
```

SessionRouter/ProjectSessionFactory 的测试使用 fake handle 或 prepared-resource fixture；它们验证正常 replacement/rollback 顺序，不覆盖已复现的项目工厂 Loop 遗漏或 marker 写失败窗口。SessionExecution 测试覆盖显式 `lease.release()`，不覆盖 E-15 的 acquire 后未交付 release。E-observation 与 SDK focused 测试分别证明保守查询和正常分页，不关闭 E-06 的真实缺序/重连反例。资源生命周期 3/3 中有预期的 cleanup warning，仍不覆盖 E-14 同步 disposer 求值短路。

本批所有命令均已退出。验证仍只使用当前 dirty checkout 与已有依赖；没有构建、安装、提交、部署或修改生产/测试文件。真实 provider、built dist 全链一致性、Linux/nsjail、生产部署、历史 AR 去重及四场景/X10/X11/X12/X13/X15 整体验收继续缺失。

## 10-18 M09/M17/M21 静态边界与定向合同复跑

本批只读取当前 dirty checkout 的生产源码与对应测试，不修改生产代码、测试、dist 或锁文件。补齐的源码范围为：

- M17 transport composition：`src/agent/modules/transport/AgentLoopDeploymentProfile.ts:1–162`、`agentLoopExtensions.ts:1–94`、`agentLoopModelStateProjection.ts:1–74`、`sidecarHostModulePorts.ts:1–231`、`sidecarToolContext.ts:1–200`、`sidecarTurnComposition.ts:1–98`。这些入口分别负责 stdio/TCP profile、每 turn extension 解析与逆序清理、JSON-safe model state，以及 host-owned module/context handler composition；不改变 E-01/E-03/E-07 或真实 provider 门禁。
- M21.a scope/subagent：`AgentFactoryProvider.ts:1–170`、`AgentRegistry.ts:1–108`、`SubagentContinuationManager.ts:1–762`、`SubagentContinuationPort.ts:1–48`、`SubagentDescriptor.ts:1–137`、`SubagentDescriptorPersistence.ts:1–37`、`SubagentProvider.ts:1–152`、`SubagentRuntimeComposition.ts:1–227`。静态边界确认 publication transaction、精确 handle identity、child-first continuation drain、descriptor version/parent authorization 与 child scope owner；不替代生产 Gateway 全资源树验收。
- M09 hook config/protocol：`src/extension/hooks/config/matchHook.ts:1–23`、`matchHookCondition.ts:1–32`、`parseHooksConfig.ts:1–158` 及 `hooks/protocol/{events,input,output,settings}.ts` 全文。持久 callback hook 被拒绝，matcher/input/output 类型边界明确；不关闭 E-02/E-08/E-09。
- M21.b stores/bundles：`FileGatewayUserDialogStore.ts:1–494`、`HttpGatewayUserDialogStore.ts:1–575`、`reloadConfigResult.ts:1–35`、`ProjectAutomationBundle.ts:1–417`、`ProjectMemoryMaintenanceController.ts:1–109`、`ProjectRouterEventBusProvider.ts:1–56`、`ProjectRouterRuntimeBundle.ts:1–91`、`ProjectContextStorageBundle.ts:1–38`、`ProjectExecutionWorldBundle.ts:1–134`、`ProjectMemoryBundle.ts:1–87`。文件/HTTP dialog store、automation/router/provider selection contract 已读；E-13 的 Gateway consume/ack 悬空和 E-14 的同步 disposer 短路仍保留。

针对上述新增范围运行窄测试批次：

```text
pnpm exec tsx --test \
  tests/agent/modules/agent-loop-extensions.spec.ts \
  tests/cli/agent-loop-deployment-profile.spec.ts \
  tests/agent/scope/agent-factory-provider.spec.ts \
  tests/agent/scope/agent-registry.spec.ts \
  tests/agent/sub/SubagentContinuationManager.spec.ts \
  tests/gateway/file-user-dialog-store.spec.ts \
  tests/gateway/http-user-dialog-store.spec.ts \
  tests/cli/project-automation-bundle.spec.ts \
  tests/cli/project-router-runtime-bundle.spec.ts
```

结果为 `64 tests / 64 pass / 0 fail / 0 skip`、exit 0。该批使用 fixture、注入 provider 或本地 file/HTTP store；它只补充局部合同证据，不累计历史 137 case，不关闭 E-01–E-16、四种生命周期或 X10/X11/X12/X13/X15 的整体门禁。

## 10-18 最新门禁记录

以下定向复跑均在指定 dirty checkout 运行并正常退出：SessionRouter 2/2、ProjectSessionFactory 2/2、SessionExecution 2/2、RuntimeObservation 14/14、SDK stream-gap/durable 2/2、Project runtime lifecycle 3/3。它们只覆盖局部合同，不覆盖 E-11 的 Loop/writer disposer 遗漏、E-15 的 acquire 后 marker 写失败、E-06 的真实文件缺序或 E-14 的同步 disposer 求值短路。

既有 dist 的 built runtime-subprocess fixture 为 2/2 pass。该 dist 未由本组构建，provider 为 503→SSE fixture；结果不能证明 dirty source 与完整传递依赖或发布包一致，也不能证明真实 provider、生产部署或完整 built acceptance。既有 nsjail 检查为 0 pass、0 fail、2 skip，当前运行环境为 Darwin arm64，`PILOTDECK_NSJAIL_ROOTFS` 未设置，故 Linux/nsjail 证据仍缺。

本批没有安装依赖、构建或写入 dist，没有修改生产代码、测试或锁文件；所有探针和测试进程已退出。真实 provider、Linux/nsjail、生产部署、历史 AR 统一去重及四种生命周期/X10–X15 整体验收继续未完成。

## 10-18 远端 Linux/nsjail 与部署边界

只读检查 `jinan40:/tmp/pilotdeck-d-current-20261018-full-artifacts`：

```text
commit: 44440c9fd23eacc73d0826e662f746bd28da5aa1
platform: linux/x64, Node v22.13.0
summary: overall=FAIL
mandatory: 62 PASS / 2 FAIL / 3 NOT_RUN / 1 N/A
focused: FAIL
failed: LIFE-GATEWAY-CANCEL, LIFE-UNKNOWN-EFFECT
model smoke: 1 skip (PILOTDECK_ACCEPTANCE_MODEL_URL missing)
```

`nsjail-isolation.json` 与 `gateway-e2e.json` 提供了同一基线的 Linux/rootfs/隔离 cases，但这份归档属于 D 组远端验收边界，且总体失败。两个失败恢复场景都出现 `Unpaired tool result: command` 与 `agent_invalid_state`；因此不能用其 Linux PASS 部分关闭 E-11/E-12/E-16 或 X10–X15，也不能把 model skip 当真实 provider 结果。

部署与 provider 只做了状态检查：本机 `appctl auth status` 为 `logged_in=false`，token 已过期；未执行 Infra 申请、审批、构建或发布。`PILOTDECK_REAL_MODEL_*`、`PILOTDECK_LLM_CENTER_*` 环境变量均 absent，未运行真实外部 provider。历史 AR/parallel 原始台账仍不可访问，远端 D 归档及 A/B/C 文档不作为 E 的统一去重台账。

### 10-18 远端当前 checkout 定向复跑

命令在 `jinan40:/tmp/pilotdeck-d-current-20261018` 运行，使用其已有 Node `v22.13.0`、`node_modules` 和 `dist`，未写远端源码或测试：

```text
tests: 77
pass: 75
fail: 0
skip: 2
exit: 0
```

覆盖的局部合同包括 session operation ledger、TCP sidecar reconnect/restart、RuntimeObservation/TraceStore、project runtime lifecycle、ProjectSessionFactory、Gateway completion fence/event coordinator、SessionRouter replacement、provider lease，以及 nsjail provider 的固定命令和路径拒绝规则。局部通过不关闭 E-06/E-11/E-14/E-15/E-16，也不替代真实 provider 或完整四场景/X10–X15。

随后设置 `PILOTDECK_NSJAIL_ROOTFS=/tmp/pilotdeck-rootfs-acceptance-20261007-v3` 单独重跑 `tests/tool/nsjail-isolation.spec.ts`，结果仍为 `0 pass / 0 fail / 2 skip`，每项原因均为 `nsjail executable is unavailable: nsjail`。已有 rootfs 目录不能替代 nsjail executable；Linux isolation/cgroup 仍是 blocked。远端同基线归档中的 `LIFE-GATEWAY-CANCEL` 与 `LIFE-UNKNOWN-EFFECT` FAIL、real-model smoke skip 继续有效。

### 10-18 真实 provider + rootfs smoke

先尝试使用远端已结束的 delegated cgroup service，两个 turn 在提交前因 cgroup 路径不存在而失败：`ENOENT ... /pilotdeck-d-current-full-20261018d.service`。该失败工件保留在远端 `/tmp/pilotdeck-e-real-model-20261018` 和 `...-r2`，不计为 provider 失败。

随后省略已结束的 cgroup root，仅保留真实 rootfs/nsjail/provider：

```text
checkout: /tmp/pilotdeck-d-current-20261018
commit: 44440c9fd23eacc73d0826e662f746bd28da5aa1
provider: http://127.0.0.1:52009/v1 (local vLLM)
model: qwen3.6-35b-a3b
nsjail: /home/liyishan/.local/bin/nsjail
rootfs: /tmp/pilotdeck-rootfs-acceptance-20261007-v3
LD_LIBRARY_PATH: /home/liyishan/.local/lib
test: tests/cli/session-sandbox-model-smoke.spec.ts
result: 1 pass / 0 fail / 0 skip, exit 0
cases: MODEL-A PASS, MODEL-B PASS, MODEL-RESUME PASS
```

三项均经过真实模型请求；A/B 并发项目完成 bash 项目测试和 artifact 交付，A 关闭 session 后恢复到 generation 2 并重新读取/测试/交付 artifact。该结果补足真实 provider/rootfs/session-resume 局部证据，但没有 delegated cgroup 限额证据，也不能关闭远端归档的 `LIFE-GATEWAY-CANCEL`、`LIFE-UNKNOWN-EFFECT`，或 E-01–E-23/X10–X15 整体验收。

### 10-18 nsjail 与 delegated cgroup 续证

远端当前用户的 `app.slice` 可写，且 `/home/liyishan/.local/bin/nsjail` 在 `LD_LIBRARY_PATH=/home/liyishan/.local/lib` 下可加载。使用：

```text
PILOTDECK_NSJAIL_BIN=/home/liyishan/.local/bin/nsjail
PILOTDECK_NSJAIL_ROOTFS=/tmp/pilotdeck-rootfs-acceptance-20261007-v3
PILOTDECK_NSJAIL_CGROUP_ROOT=/sys/fs/cgroup/user.slice/user-52005.slice/user@52005.service/app.slice
```

运行 `tests/tool/nsjail-isolation.spec.ts` 的结果为 `1 pass / 1 fail / 0 skip, exit 1`。第一项“real nsjail isolates concurrent sessions and resumes persistent state”通过；第二项 delegated cgroup v2 限额失败，nsjail 日志为：

```text
Couldn't write '7' bytes to .../session-64768-15057803-limits-a-1/NSJAIL.3871698/cgroup.procs: Permission denied
Could not update cgroup.procs
Couldn't initialize cgroup 2 user namespace
```

该结果确认真实 Linux/rootfs/nsjail 隔离路径可运行，但 delegated cgroup memory/pids/CPU enforcement 仍被权限阻塞。它不能关闭完整 sandbox acceptance，也不改变 `LIFE-GATEWAY-CANCEL`、`LIFE-UNKNOWN-EFFECT`、真实部署和历史去重缺口。

### 10-18 生命周期失败在真实 Linux/nsjail 边界复现

在 `jinan40:/tmp/pilotdeck-d-current-20261018` 使用显式 Node `v22.13.0`、`PILOTDECK_NSJAIL_BIN=/home/liyishan/.local/bin/nsjail`、`LD_LIBRARY_PATH=/home/liyishan/.local/lib` 和 rootfs `/tmp/pilotdeck-rootfs-acceptance-20261007-v3` 重跑 `tests/cli/session-sandbox-cancellation.spec.ts`。命令结果为 `1 test / 0 pass / 1 fail / 0 skip`、exit 1；`gateway-cancellation.json` 的 `LIFE-GATEWAY-CANCEL` 与 `LIFE-UNKNOWN-EFFECT` 均为 FAIL，观察到 `counter=1`，恢复 turn 返回 `agent_invalid_state`，消息为 `Unpaired tool result: command`，`finishReason=model_error`。

该测试体通过 `__testModelFactory` 注入 `CancellationModel`，配置的 `test` provider URL 为 `127.0.0.1:1`；即使同时设置 vLLM 变量，本次也不是真实 provider 运行。结果证明既有取消/恢复反例可在真实 Linux/rootfs/nsjail 进程边界重现，不能升级为真实 provider 生命周期证据，也不改变两个 LIFE gate、四场景、X10–X15 或 E-01–E-23 的未验收状态。首次未显式设置远端 Node PATH 的尝试仅得到 `node: command not found`，不计入测试结果。

### 取消恢复的源码边界（静态归因仍保守）

当前源码能确认以下顺序，但不能从已保留工件反推出原始 transcript 的精确损坏形态：`src/agent/loop/AgentLoop.ts:335–342` 在进入工具执行前先持久化含 `tool_call` 的 assistant 消息；`src/agent/loop/TurnFinalizer.ts:65–75` 在终态收尾扫描仍未配对的调用并尝试写入 synthetic error `tool_result`；`src/agent/runtime/context/ContextStore.ts:162–180` 的 `validateToolProjection` 对没有先前 `tool_call` 的结果抛出 `Unpaired tool result`；`src/agent/modules/transport/agentLoopSidecarClient.ts:1347–1355` 对缺少合法 `AgentLoop` result 的终态 payload 抛出 `Sidecar terminal payload does not contain an AgentLoop result`。

恢复使用 `src/session/resume/resumeAgentSession.ts:70–78` 的 transcript replay，随后由 `src/agent/session/AgentSession.ts:250–254` 将投影消息送回 Loop；`src/session/projection/AgentTranscriptProjections.ts:168–177` 只把已完成 turn 的 durable message 放入恢复上下文。因此现有证据支持“取消后的工具调用/结果配对与 sidecar 终态投影之间存在失败边界”，但远端原始临时 session 在测试 finally 中已删除，不能断言究竟是结果遗漏、结果错序、终态 payload 缺失，还是这些边界的组合。保留 `LIFE-GATEWAY-CANCEL`、`LIFE-UNKNOWN-EFFECT` FAIL，不新增根因 finding。

恢复批次历史检查点：四份E文档本地相对链接存在、fence平衡、无行尾空白，issues 当时的 E-01–E-16 编号连续；新增四段stdin复跑脚本通过node --check语法检查。git diff --check通过，HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1、branch仍standalone_alpha1_clean_1009，git status条目与批次开始一致。E目录整体untracked，普通git diff不展示其文本，因此另做四文件直接检查。仅写E四份Markdown，生产/测试/dist/lock未写，无安装/构建/提交/部署；所有探针与test进程已退出。初始化/取消或断连/主动卸载/替换四场景及X10/X11/X12/X13/X15未整体通过；真实provider、完整built产物、Linux/nsjail、deploy、原AR去重门禁均保留，不将恢复执行、systemError或403记成完成。

10-18 producer-ended 水位与 SDK public surface 补证：`RuntimeObservation.retainProducer()` 将 `producer.ended` 通过与普通记录相同的有界 sink 写入。`JsonlRuntimeTraceSink` capacity=1 时，先记录 `producer.started`，随后两条业务记录和 `producer.ended` 均进入 overflow；两次 `flush()` 产生重复 integrity 行但没有 ended 记录。`queryRuntimeTrace()` 返回 `completeness="incomplete"`、`reconstructable=false`，原因含 `collector_loss`、`producer_end_missing:<producerId>`、`canonical_snapshot_missing` 与 `provider_log_reference_missing`。这确认 terminal watermark 丢失时查询会保守拒绝重建，但未证明跨进程 producer 结束交付、并发 flush 或修复后的保留语义；不新增 finding，E-10/M19-M20/X13 继续未验收。

`packages/sdk/src/index.ts:1–48`、`compat.ts:1–24`、`gateway-protocol.ts:1`、`embedded.ts:1–604`、`session-store.ts:1–602`、`hook-server.ts:1–403`、`mcp-server.ts:1–259`、`browser-dialog.ts:1–262`、`browser-dom-dialog.ts:1–1026`、`manual-dialog-renderer.ts:1–193`、`terminal-dialog.ts:1–579` 已逐段读取。它们分别负责导出/兼容 facade、embedded endpoint ownership and sequence fencing、session adapter、HTTP hook/MCP server shutdown、以及 client-side dialog rendering；这些边界不改变 E-05/E-06/E-12 durable run 缺口或 E-13 Gateway consume/ack 失败，也不构成真实 provider、网络重连或部署验收。

## 10-18 最新局部合同复跑

在同一 dirty audit checkout 使用源码模式 `node --import tsx --test`，没有构建、安装或写入 `dist`。以下结果均为局部合同，不改变 E-01–E-23 或四场景/X10–X15 的整体状态：

```text
sidecar selected core cases: 5 pass / 0 fail / 0 skip
RuntimeObservation + TraceStore: 19 pass / 0 fail / 0 skip
project runtime lifecycle + provider registry + BackgroundTaskRuntime: 39 pass / 0 fail / 0 skip
AgentSession runtime bundle + session factory: 18 pass / 0 fail / 0 skip
```

sidecar 5 项覆盖 capabilities、resume/status、terminal error、pending module-call abort；未覆盖 E-01 unknown 传播、E-03 终态重复 execute、E-07 accepted-send failure 或完整 server close/drain。RuntimeObservation/TraceStore 19 项覆盖 generator finally、producer loss、malformed/identity conflict、Context reconstruction、CLI selector 与 bounded producer buffer；仍不覆盖跨进程 durable producer-end 交付或 E-10 flush 竞态。项目资源批次的 39 项含 staged reload/rollback、generation lease、provider replacement、cleanup failure aggregation 与 background task stop；清理失败测试验证错误聚合和 Router state 清除，不关闭 E-14 同步 disposer 短路或 E-16 自动停机顺序。Session bundle/factory 18 项验证注入 Loop、owned scope/provider、storage/reload 失败回滚；仍不覆盖 E-11 工厂遗漏 Session/TurnRunner disposer。

上述四批测试进程均已退出；模型、工具和 MCP 均为 fixture 或本地注入。没有将这些数量并入历史 137 case，也没有把局部绿色结果升级为真实 provider、完整 built、Linux/nsjail、生产部署或跨模块验收。

### M17 sidecar EOF stop/drain 边界（源码探针，exit0）

生产 `AgentLoopSidecarServer` 使用等待 abort 的注入 Loop：execute 已收到 accepted、Loop 已开始运行，随后关闭输入流触发 `serve()` 的 EOF/finally。250ms 观察输出为 `accepted=true`、`started=true`、`serveSettled=false`；运行体等待的 `abortSignal` 未因 EOF 触发。源码对应 `serve:203–208` 只标记/解绑 connection 后等待 `activeExecutions`，`handleExecute:240–247` 的 controller 仍由 execute 身份控制，未由 EOF 统一 abort；`pendingCalls` 也没有在 serve finally 中拒绝。该探针只证明 sidecar server 本身没有主动 stop/drain active operation，不把 transport EOF 等同于业务 owner 的完整停机；与已有 TCP `close()` 只拥有 socket 的证据合并，X12/M17 主动卸载仍 pending，未新增 E finding。

### M21.c SDK entity surface 当前源码阻塞（exit1）

当前 checkout 中 `packages/sdk/src/entities.ts` 与 `packages/sdk/src/execution-entities.ts` 均不存在；`packages/sdk/src/index.ts` 也没有导出这两个模块，`packages/sdk/dist` 同样没有对应 JS/declaration。现有 `tests/tool/session-execution-entities.spec.ts:14–15` 仍从这两个 `.js` 路径导入。源码模式执行 `pnpm exec node --import tsx --test tests/tool/session-execution-entities.spec.ts` 在测试收集阶段失败：`ERR_MODULE_NOT_FOUND`，`packages/sdk/src/entities.js`；TAP 结果为 `0 tests`、子测试 exit 1。直接 TypeScript 编译该测试又报两项 `TS2307` 缺失模块，并因导入类型缺失连带出现三项隐式 `any`。故该测试没有验证实体查询、execution history、capability negotiation 或 websocket 行为，不能作为 M21.c/X13 的局部 PASS；coverage 中的“文件缺失”是当前实现阻塞而非仅未读区间。该证据不新增 E 编号，沿用 M21.c 的 SDK/实体追踪未验收状态。

### M19/M20 并发 flush 与全 producer overflow（源码探针，exit0）

使用生产 `JsonlRuntimeTraceSink`（capacity=1）和两个独立 `RuntimeObservation` 交错写入后，同时启动两个 `flush()`，再写入各自 `producer.ended` 并收尾。实际 JSONL 含两条相同的 integrity gap 快照；第二次收尾只为仍可入队的 producer 写入新的 gap。另一个 producer 的 `producer.started`、业务记录和 `producer.ended` 全部溢出，因此文件没有该 producer 的普通 record，查询结果为 `completeness="incomplete"`、`reconstructable=false`，原因含 `collector_loss` 与另一 producer 的 `sequence_gap`，但没有该完全丢失 producer 的 `producer_end_missing`。这不是业务事实被误报为可重建，反而说明查询无法从 integrity gap 中建立“已知 producer 必须结束”的索引；并发 flush 的重复 integrity 行与全 producer overflow 均属于 E-10 既有 overflow/watermark 记账缺口，不新增 finding。关闭条件仍需证明并发 flush 不重复或丢失范围，并能保留新 producer 的终态缺口诊断。

### M17 EOF 后 pending module-call 不排空（源码探针，exit0）

生产 `AgentLoopSidecarServer` 注入等待 host response 的 `callModule`：execute 先返回 accepted，再发出一个 `module_call`；随后关闭输入流。300ms 观察输出为 `moduleCallSeen=true`、`serveSettled=false`，输出只含 accepted 与 module_call，没有 pending-call rejection、terminal event 或 abort。对应 `callModule:495–514` 只在 abort signal 触发时删除/拒绝 pending entry；`serve:203–208` 的 EOF finally 只 detach connection，之后等待 `activeExecutions`，没有统一拒绝 `pendingCalls` 或 abort active controller。该探针不声称永久挂死，但证明 EOF stop/drain 在 pending host call 边界仍未完成；与已有 active Loop EOF、TCP socket close 证据合并，继续保留 M17/X12 主动卸载未验收，不新增 E finding。

同批完整 `tests/agent/modules/sidecar.spec.ts` 复跑为 `20 tests / 20 pass / 0 fail / 0 skip`、exit 0，覆盖 capabilities、resume/status、显式 pending module-call cancel、重复 execute、deadline 与 terminal mapping。该套件没有 EOF 自动 abort 或 serve finally 拒绝 pending-call 的断言，不能覆盖上面的 `serveSettled=false` 反例；局部绿色结果不改变 M17/X12 主动卸载未验收。

### 10-18 M09 正常组合与 M21.b 测试前置边界

在当前 dirty audit checkout 运行局部批次：

```text
session-interaction-bundle + callback/command hook + FileChanged + LocalGatewayLifecycle + GatewaySubagentRuntime + BackgroundTaskRuntime
result: 30 tests / 30 pass / 0 fail / 0 skip, exit 0
```

该批使用本地 shell、Gateway bus 和 lifecycle fixture，覆盖 interaction composition、scope attachment rollback、callback replacement/dispose、in-flight hook drain、FileChanged notifier、watcher/provider teardown 和 one-shot task stop。它证明正常组合路径的局部合同，不覆盖 E-08 的共享 HookExecutionEventBus 截断，也不覆盖 E-09 取消后 `HookRuntime.runActive()` 继续 admission 后续 callback；真实 provider、跨进程 reply 和完整停机仍未验收。

资源/执行提供方批次结果为 `39 tests / 36 pass / 1 fail / 2 skip`。失败项是测试把异步 `fs.readFile()` 传入同步 `assert.throws()`，故报告 `Missing expected exception` 并留下异步 rejection；该输出不能作为生产越界校验失败。用正确 await 语义直接调用生产 `createNodeSandboxedFsPort` 得到越界读和越界写均拒绝，工作区内写入后读取为 `ok`。两个 skip 是 Darwin/nsjail 集成前置缺失。该批不新增 E 编号，不关闭 E-14/E-15/E-16 或 M21.b 的 sandbox/停机门禁。

### 10-18 X11/X12/X15 窄复跑与 E-01 重现

在当前 dirty checkout 运行：

```text
tests/agent/session/D-consumer-close-drain.spec.ts
tests/agent/session/host-turn-finalization.spec.ts
tests/agent/modules/D-sidecar-unknown-failures.spec.ts
tests/agent/modules/tcp-sidecar-transport.spec.ts
tests/gateway/run-registry.spec.ts
tests/gateway/session-router-lifecycle.spec.ts
result: 60 tests / 49 pass / 11 fail / 0 skip
```

其中 `D-sidecar-unknown-failures.spec.ts` 的八项均为 `Missing expected rejection`：恢复前三项 `executeCalls=0`，其余模式各执行一次；消费流关闭、host finalization、TCP reconnect/restart、SessionRouter 和其余 Gateway registry 用例通过。该八项的失败不是测试 loader 问题：生产 `TurnRunner.runExecution` 在 `isUnknownExecutionResult` 只识别 typed `AGENT_LOOP_RESULT_UNKNOWN`，普通 sidecar/ledger Error 进入 `createErrorResult`，写入确定性错误并发布 `turn_completed`，因此继续作为 E-01 的直接重现。

RunRegistry 的三个失败是跨进程测试启动 `run-registry-*.js` 不存在或 ready marker timeout；同批其它 Registry/Gateway 用例通过。该环境缺口不能作为 M21.c 跨进程崩溃恢复通过或失败，保留为构建/loader 前置阻塞。

### 10-18 M21.c RunRegistry worker 前置修正复跑

原始 `tests/gateway/run-registry.spec.ts` 直接 spawn `run-registry-*.js`，在源码 checkout 中会造成 worker 缺失。保持测试和生产文件不变，仅在父 Node 进程环境中注入内存 ESM resolver 与 tsx loader，使子进程将同目录 `.js` 请求映射到既有 `.ts`：

```text
tests/gateway/run-registry.spec.ts
result: 12 tests / 12 pass / 0 fail / 0 skip, exit 0
```

通过项包含跨进程并发 mutation、Gateway restart 后 interrupted、活跃 owner handoff 不误 fence、late aborted terminal、accepted replay、trailing delivery failure、durable registry failure、accept persistence failure 和独立 observer paging。输出中的 `recordAgentStatusMessage is not a function` 与 `disk full` 是测试注入 fixture 的预期 warning，相关断言仍通过。该批只证明 FileRunRegistry/Gateway 局部源码合同；不覆盖 SDK entity surface、真实网络重连、整台 Gateway 崩溃或 E-05/E-06/E-12 的投影一致性。

### 10-18 X13/M19–M20 observation 窄套件

命令：

```text
pnpm exec tsx --test \
  tests/agent/runtime/trace-store.spec.ts \
  tests/agent/runtime/runtime-observation.spec.ts \
  tests/agent/runtime/observation-transport.spec.ts \
  tests/agent/runtime/E-observation-review.spec.ts \
  tests/tool/session-execution-entities.spec.ts
result: 27 test targets / 26 pass / 0 fail / 0 skip; entity target collection exit 1
```

26 项通过覆盖 generator cleanup、producer ended/loss、bounded replay、identity conflict、Context revision/provider log 缺口、correlation mode、disabled storage 和 CLI selector。实体测试没有开始执行：`packages/sdk/src/entities.js` 在源码模式不存在，Node 在收集阶段报告 `ERR_MODULE_NOT_FOUND`。因此该批增强 M19/M20 的局部 observation/query 证据，但不能证明 M21.c 的 SDK entity surface、跨进程持久化或真实 producer/query 全链路；E-10 与 X13 仍未验收。

### 10-18 M21.b createSession admission storage rollback 复现（E-17）

静态路径：`src/cli/ProjectSessionFactory.ts:125–164` 的 `createSession()` 先调用 `createStorage()`，再在 `:133–139` 读取 admission 所需的 `storage.restore()`；其 `:160–163` catch 只调用 `releasePreparedResources(prepared)`。对照 `:166–215` 的 `recreateSession()` 将 storage 保存在外层变量，并在 `:207–213` catch 显式 dispose；`src/session/resume/resumeAgentSession.ts:62–132` 也在普通 restore 失败且尚无 handle 时调用 `storage.dispose()`。

生产源码最小探针输出：

```text
ProjectSessionFactory.createSession({ sessionKey: "create-admission-failure", channelKey: "test" })
storage.restore() -> Error("admission restore failed")
{"message":"admission restore failed","storageDispose":0,"preparedRelease":1}
```

同一 storage fixture 放到普通 `resumeAgentSession()` 的 restore 失败路径，对照输出：

```text
{"message":"restore failed","storageDispose":1,"preparedRelease":1}
```

同一 factory 探针让 admission metadata 写入失败：

```text
storage.restore() -> {entries: [], diagnostics: [{code: "transcript_missing"}]}
storage.transcript.recordSessionMetadata() -> Error("metadata write failed")
{"message":"metadata write failed","metadataCalls":1,"storageDispose":0,"preparedRelease":1}
```

普通 `resumeAgentSession()` 的 loop construction failure 对照会进入内部 rollback；计数 fixture 得到 `storageDispose=2`（内部 AgentSession runtime rollback 一次，外层 resume rollback 一次），没有出现 create admission 分支的 `storageDispose=0`。

这证明触发点是 factory admission 前置阶段，而不是 storage 本身不可释放或普通 resume 的既有 rollback。探针没有构造 AgentSession/Loop/provider，也没有把计数 fixture 外推为磁盘或跨进程泄漏；E-17 与 E-11、E-15 分别保留。

当前封板台账为 E-01–E-23 连续；文档中较早的 E-01–E-16 表述保留为对应历史批次的状态快照，不表示 E-17、E-18、E-19、E-20、E-21、E-22 或 E-23 被撤销。

### 10-18 M17/X12 sidecar EOF operation drain 复现（E-18）

生产源码探针使用 `AgentLoopSidecarServer`、`PassThrough` transport 和一个只在 `abortSignal` 触发后结束的 Loop。发送 hello、capabilities、execute，等待 accepted response 成功写出后结束输入；不主动发送 cancel，也不调用私有字段：

```text
settledWithin250ms=false
aborted=false
lines=[hello response, capabilities response, execute accepted response]
final event: none
```

源码边界为 `agentLoopSidecarServer.ts:107–208`：execute promise 进入 `activeExecutions`，输入循环 finally `:203–206` 只标记 closed/detach，`:207` 再等待 active executions；`callModule():486–514` 在 send 失败后保留 pending call，等待 abort 或 reconnect。`tcpAgentLoopSidecarServer.ts:62–70` 只销毁 socket/等待 listener close，不负责业务 operation drain。

该探针中 accepted 已成功发送，因此不是 E-07 的 accepted response delivery failure；也没有真实 provider、非幂等工具或跨进程部署。E-18 证明 EOF 到 operation owner 的取消/unknown 收口缺失，继续保持 M17/X12 主动卸载未验收。

### 10-18 M19/M20 cross-workspace query scope probe (E-19)

Probe command (source-only, temporary storage, no repository writes):

```sh
node --import tsx --input-type=module - <<'EOF'
// create workspace-a and workspace-b with the same session/turn/logicalCall,
// each with snapshot canonical/provider records, producer.ended, and an invocation log;
// query explicit workspace, omitted workspace, and omitted workspace model selector.
EOF
```

Observed output:

```text
explicit workspace-a: completeness=complete reconstructable=true records=workspace-a only reasons=[]
explicit workspace-b: completeness=complete reconstructable=true records=workspace-b only reasons=[]
omitted workspace, turn=same-turn: completeness=complete reconstructable=true records=[workspace-b, workspace-a] reasons=[]
omitted workspace, modelCall=call: completeness=complete reconstructable=true records=[workspace-b, workspace-a] reasons=[]
```

The records in each explicit result had the expected independent Context snapshot, canonical request, provider attempt and terminal producer record. The omitted turn query merged ten records from both producers; the omitted model query selected both canonical/provider chains and joined both invocation log files. No `workspace_ambiguous`, conflict or incomplete reason was emitted. This directly exercises `TraceStore.ts:103–104` (all-workspace directory scan), `:126–166` (shared query indexes), `:221–229` (all-workspace provider-log join) and `traceCli.ts:17–18` (optional `--workspace`). It confirms E-19 while preserving the fail-closed findings for malformed/overflow data; no production or test file was changed.

### 10-18 M19/M21.c generic entity project-scope probe (E-20)

Production source probe setup: two independent project roots each contained a valid minimal `pilotdeck.yaml`; one `createLocalGateway` was created with a session execution provider. The probe then called the production registry twice with the same `sessionKey="same-session"` and different `projectKey` values, and disposed both returned handles.

Observed output:

```text
results=[A:created, B:created]
completeness=process_local reasons=[] records=8
records: A create started/confirmed, A dispose started/confirmed,
         B create started/confirmed, B dispose started/confirmed
```

The query was `local.gateway.entitiesQuery({sessionId:"same-session", entityType:"session.execution"})`. All returned entity scopes and correlation session IDs were `same-session`; no project/workspace identity, ambiguity reason, or rejection was returned. This exercises `createLocalGateway.ts:591–594,1006–1008`, `EntityTracking.ts:74–94`, and `SessionExecutionTracking.ts:65–95` through production `ProjectRuntimeRegistry` and `InProcessGateway`. The probe used temporary directories and removed them after the process; no production or test file was changed. E-20 is distinct from E-19 because it is the process-local generic entity query path, not TraceStore JSONL/queryRuntimeTrace.

### 10-18 M19/M21.c generic entity query cross-session completeness probe (E-21)

Production class probe 1 used one `RuntimeEntityStore` and two independent `RuntimeObservation` producers. Session B first emitted an entity record; a second record with the same event identity but a changed entity phase produced `record_conflict`. Session A then queried its own intact record:

```text
session-a: completeness=incomplete reasons=[record_conflict] records=1
session-b: completeness=incomplete reasons=[record_conflict] records=1
```

Production class probe 2 used `RuntimeEntityStore(2)`: two session-B records were emitted, followed by one session-A record, causing the bounded store to mark `buffer_overflow`. Both queries inherited that global reason:

```text
session-a: completeness=incomplete reasons=[buffer_overflow] records=[session-a]
session-b: completeness=incomplete reasons=[buffer_overflow] records=[session-b]
```

The probes call `RuntimeEntityStore.emit/query()` through current source `EntityTracking.ts:40–94`; no files outside the E audit documents were changed. The returned records remain session-filtered, so this is not E-20's cross-project record merge. E-21 is the separate failure that store-wide conflict/overflow reasons are calculated before session filtering and contaminate unrelated session completeness.

### 10-18 current source-mode focused contract batch

Command, run from the audit checkout without building or installing:

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 4 --test-timeout 120000 \
  tests/agent/modules/host-lifecycle-runtime.spec.ts \
  tests/agent/modules/sidecar-client.spec.ts \
  tests/agent/modules/tcp-sidecar-transport.spec.ts \
  tests/agent/runtime/runtime-observation.spec.ts \
  tests/agent/runtime/trace-store.spec.ts \
  tests/agent/runtime/observation-transport.spec.ts \
  tests/extension/callback-hook-executor.spec.ts \
  tests/extension/command-hook-executor.spec.ts \
  tests/gateway/gateway-turn-completion-fence.spec.ts \
  tests/gateway/session-router-lifecycle.spec.ts \
  tests/cli/project-session-factory.spec.ts \
  tests/cli/local-gateway-lifecycle-bundle.spec.ts \
  tests/gateway/run-registry.spec.ts
```

Observed TAP result: `124 tests / 120 pass / 4 fail / 0 skip`, exit 1.

The passing cases cover host lifecycle validation, sidecar capability/terminal/unknown handling, stdio and TCP replay/restart, pending module-call replay, deadline fail-closed behavior, RuntimeObservation producer ownership, TraceStore malformed/gap/replay handling, hook replacement and drain, Gateway completion fences, SessionRouter replacement/drain, LocalGateway teardown, ProjectSessionFactory prepared-resource rollback, and local FileRunRegistry persistence/replay/failure/paging. Per-file totals were: host lifecycle 2; sidecar client 57 (56 pass, 1 fail); TCP transport 13; RuntimeObservation 5; TraceStore 5; observation transport 2; callback hooks 7; command hooks 2; completion fence 5; SessionRouter 10; ProjectSessionFactory 2; LocalGateway lifecycle 2; RunRegistry 12 (9 pass, 3 fail).

The four failures are retained as environment/build evidence. One `sidecar-client.spec.ts` case fails during dynamic import because `dist/ui/server/routes/messages.js` is absent. Three `run-registry.spec.ts` cases fail before their cross-process assertions because worker `.js` files are absent or a ready marker times out. The remaining RunRegistry local cases pass. These failures do not establish a new product finding, and the passing subset does not close E-01/E-03/E-07/E-18, E-06/E-11/E-12, or the X10–X15 lifecycle gates. No production or test file was modified by this batch.

### 10-18 Gateway remote and embedded boundary batch

Command, run separately from the source-mode batch:

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/gateway/gateway-ws-client-disconnect.spec.ts \
  tests/gateway/gateway-server-binding.spec.ts \
  tests/gateway/embedded-gateway-endpoint.spec.ts \
  tests/gateway/capabilities.spec.ts
```

Observed TAP result: `28 tests / 28 pass / 0 fail / 0 skip`, exit 0. The cases exercise `GatewayWsClient` pending request/stream rejection on close, late disconnect observers, `GatewayServer` non-loopback opt-in and explicit token requirements, authenticated `RemoteGateway` WebSocket binding, embedded endpoint close behavior, and capability/delegation gates. This is local/localhost protocol evidence; it does not prove sidecar operation drain, durable/live result agreement, or X12/X15 overall acceptance. No production or test file was modified.

### 10-18 sidecar composition/deployment/projection batch

Command:

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/modules/sidecar-turn-composition.spec.ts \
  tests/cli/local-gateway-agent-loop-deployment.spec.ts \
  tests/agent/modules/loop-plugin-transport.spec.ts \
  tests/gateway/gateway-turn-replacement-coordinator.spec.ts \
  tests/gateway/gateway-tool-result-artifact-store.spec.ts \
  tests/gateway/gateway-agent-event-projector.spec.ts
```

Observed TAP result: `22 tests / 22 pass / 0 fail / 0 skip`, exit 0. The batch covers stdio/TCP plugin state continuity, narrow per-module handler ports, LocalGateway sidecar profile selection, host-owned agent-tool cancellation, replay without duplicate host/session terminals, replacement coordinator reservations, advisory artifact persistence, and Gateway agent-event projection. It is local/fixture and built-sidecar evidence; it does not close E-01/E-03/E-07/E-18 or durable E-12/X15.

### 10-18 replay/live projection/catalog/timeline batch

Command:

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/gateway/active-turn-snapshot.spec.ts \
  tests/gateway/gateway-session-live-projection-bundle.spec.ts \
  tests/gateway/background-task-completion-projection.spec.ts \
  tests/model/streaming/timeline.spec.ts \
  tests/gateway/session-catalog-port.spec.ts
```

Observed TAP result: `31 tests / 31 pass / 0 fail / 0 skip`, exit 0. The cases cover bounded active-turn replay and terminal retention, includeEvents/reconnect binding, session-filtered background completion, exact-scope subscription rollback, catalog cursor/provider selection, and contiguous live/durable timeline ordering. These are volatile projection and adapter contracts; they do not prove durable run projection, provider restart recovery, or full X11/X15 acceptance. No production or test file was modified.

### 10-18 session publication/recovery rollback batch (30 targets; fixture-blocked recovery cases)

Command:

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/modules/module-protocol.spec.ts \
  tests/agent/modules/session-operation-ledger.spec.ts \
  tests/agent/modules/stream-replay-store.spec.ts \
  tests/session/agent-publication-rollback.spec.ts \
  tests/tool/session-egress.spec.ts
```

Observed result: `30 tests / 27 pass / 2 fail / 1 skip`, exit 1. The pass set covers module protocol normalization, operation-ledger terminal/recovery behavior, bounded replay, construction/storage rollback, elicitation ownership, and session egress validation. The skip is the environment-dependent real-nsjail egress case.

The two failures are `resume restores a settled sidecar operation without re-executing it` and `resume reconciles a result_unknown sidecar operation without re-executing it` in `tests/session/agent-publication-rollback.spec.ts:92–237`. Both use `recoveryHandshakeConnection()`, whose capabilities payload advertises streaming execute but omits `agentLoopPlugins: 2`. `src/agent/modules/transport/agentLoopSidecarClient.ts:851–856` rejects that handshake before `SessionAgentLoopOperationLedger.recover()` or the injected `reconcileResultUnknown()` can run. The isolated rerun reproduces the same rejection (`Sidecar does not support AgentLoop plugins v1/minimal defaults; upgrade the sidecar.`); `executeCalls` remains zero and reconciliation remains zero. This is a fixture/handshake-contract mismatch, not a new E finding and not evidence against E-01. The test helper or built sidecar capability should be corrected before treating either recovery assertion as product evidence; no production or test file was changed in this audit.

An ephemeral source probe corrected only that capability field in the in-memory handshake and reran both scenarios without editing the fixture. The settled durable terminal resumed as `success` with `executeCalls=0`; the `result_unknown` durable terminal invoked the injected reconciler once (`reconciliations=1`), resumed as `success`, and also kept `executeCalls=0`. This confirms the ledger/reconciler implementation for these two paths; the checked-in test failures remain fixture-only and are not product evidence.

### 10-18 M09 executor cancellation boundary probe

One shared already-running abort was delivered to production `CommandHookExecutor`, `HttpHookExecutor`, `AgentHookExecutor`, and `PromptHookExecutor` with injected operations that reject on `AbortSignal`. The observed outcomes were:

```text
command=cancelled
http=non_blocking_error
agent=non_blocking_error
prompt=non_blocking_error
```

`CommandHookExecutor.ts:42–64` explicitly maps an aborted signal to `cancelled`; the other three executors catch the abort rejection at `HttpHookExecutor.ts:37–43`, `AgentHookExecutor.ts:37–43`, and `PromptHookExecutor.ts:37–43` and map it to `non_blocking_error` (an already-successful agent/prompt runner remains `success` after the signal is aborted). This is a real cross-executor semantic difference, but the current E-09 contract permits executor-specific handling for an already-started side effect while requiring stop-admission for later serial hooks. It therefore does not create E-22. The result is closure evidence still missing for E-09: a unified caller must document whether abort-rejected HTTP/agent/prompt hooks are intentionally non-blocking failures or must be normalized to `hook_cancelled`, and must cover the same distinction through Gateway projection. No production or test file was changed.

### 10-18 M21.c/X15 SDK durable-result and registry spot check

源码模式下重新执行 SDK durable-result 及 Gateway facade 的三个既有用例：

```text
3 tests / 3 pass / 0 fail / 0 skip, exit 0
```

`runs.result` 的正常分页重建、无终态 live stream 的 `result_unknown`，以及 Gateway-authoritative run facade 均通过。该结果只覆盖正常/已知 fixture 响应；E-06 的 gap、停滞游标、重叠页和文件缺序反例仍保持 confirmed，不能由正常页测试关闭。

同批直接执行 `tests/tool/session-execution-entities.spec.ts` 仍在收集阶段失败：`packages/sdk/src/entities.js` 缺失，TAP 为 `0 tests`、exit 1。该失败与前述 M21.c SDK public-surface 阻塞一致，不是新的行为 finding。

源码模式下执行 `tests/gateway/run-registry.spec.ts` 的本地/网关筛选用例得到 `5 pass`；三个跨进程用例仍因 worker `.js` 缺失或 ready marker timeout 失败。该结果保留为构建/loader 前置限制；此前在继承 `tsx` loader 的只读子进程探针中得到的 `12/12` 仍只证明 FileRunRegistry/Gateway 局部合同，不升级为整机崩溃、SDK 重连或 X15 整体验收。

本轮未修改生产代码、测试、依赖或产物；没有新增 E 编号。E-06、E-18、E-20/E-21 及 M21.c/X13 的既有边界继续有效。

### 10-18 M17 terminal retention probe (E-23)

使用当前生产 `AgentLoopSidecarServer`、`PassThrough` 输入输出和确定性 fixture Loop，连续提交 20 个不同 `runId`/`operationId`/`requestId` 的 execute，等待每个 terminal event 后结束输入。探针只读取生产实例的进程内 Map，不修改源码或测试。结果：

```json
{"completed":20,"before":{"operations":20,"requestOperations":20,"streamConnections":20,"streamDeliveryChains":20,"replayStreams":20},"after":{"operations":20,"requestOperations":20,"streamConnections":0,"streamDeliveryChains":20,"replayStreams":20}}
```

`handleExecute` finally 删除了 `abortControllers`，但没有删除 `ModuleOperationHost.operations`、`requestOperations`、`streamDeliveryChains` 或 replay store 的终态 stream；EOF 的 `detachConnection()` 仅删除 `streamConnections`。该结果证明正常 terminal/EOF 后 retention 随 operation 历史增长，新增 E-23；它不依赖真实 provider，也不与 E-18 的活跃 operation/pending-call EOF 悬挂混淆。关闭条件需覆盖终态分类、TTL/ack、reconnect、accepted-send failure、重复 close 和后续 operation 的有界清理。

补充可控时钟 probe：使用生产 `AgentLoopSidecarServer`、注入 `SidecarStreamReplayStore({ ttlMs: 30, now })` 和确定性 Loop，完成一个 terminal stream 后将时钟推进 31ms，再调用 replay `resume()` 触发 prune。结果为 `resume={ok:false,code:"CURSOR_EXPIRED"}`，`replayStreams` 从 1 变为 0；同一 server 的 `operations=1`、`requestOperations=1`、`streamDeliveryChains=1` 均保持不变。该结果把 E-23 收窄为 replay TTL 与 server operation/request/delivery ownership 未联动，不能以 replay TTL 单独宣称 retention 已有界。

在同一工作树重跑现有终态分类套件（`tests/agent/modules/sidecar.spec.ts --test-name-pattern='terminal failure|cancel|deadline|result_unknown'`），结果为 `20 tests / 20 pass / 0 fail / 0 skip`、exit 0。该批覆盖 wire terminal outcome、pending module-call abort、stale cancel、duplicate execute、deadline/result_unknown 和 host capability failure；仍未读取 server 私有 retention maps，因此只确认终态协议局部合同，不关闭 E-23。

### 10-18 M21.c/X15 SDK client facade scope probe

围绕 `packages/sdk/src/client.ts` 定向复核入口校验、Query 初始化/终止、run handle、session/run/resource facade、MCP/dialog/permission、memory/snapshot/manager/archive/cron/settings 与 hosted hook/tool 边界；未将 client.ts 全文件逐行封板宣称为完成。该复核不把方法体阅读等同于跨模块行为验收。

生产 SDK facade probe 使用 `createPilotDeckClientWithTransportFactory` 与确定性 Gateway transport，调用：

```json
{"method":"abort_turn","params":{"sessionKey":"same-session","runId":"run-1","reason":"test"}}
```

`runs.get/observe/result/reattach` 的相邻实现会发送 `projectKey`，但 `runs.abort` (`packages/sdk/src/client.ts:3498–3500`) 不发送；`PilotDeckClient` 类型与 Gateway `abortTurn` (`packages/sdk/src/types.ts:1462`) 也没有 project scope。当前 `InProcessGateway.abortTurn` (`src/gateway/client/InProcessGateway.ts:1941–1960`) 不读取该字段，因此 probe 证明的是 public contract 的 scope 不一致，尚未证明跨项目 abort 会误操作或拒绝错误。该边界归入 X15 未验收项，不新增 E finding；关闭需先明确 abort 的 scope owner，再用相同 session/run、不同 projectKey 的真实 Gateway/SDK 对照验证。

同批复跑 `packages/sdk/test/transport.test.ts` 全文件，结果为 `121 tests / 121 pass / 0 fail / 0 skip`、exit 0。该绿色结果包含正常 durable result 分页和 Gateway facade，但不覆盖 E-05 project scope 丢失、E-06 gap/缺序 fail-closed、E-12 live/durable 终态不一致、实体 SDK 缺失或跨项目 abort scope；不能升级 X15 整体验收。

### 10-18 M17/E-23 terminal-category sidecar suite

命令：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/modules/sidecar.spec.ts --test-name-pattern='terminal failure|cancel|deadline|result_unknown'
```

结果为 `20 tests / 20 pass / 0 fail / 0 skip`、exit 0。选中的生产 `AgentLoopSidecarServer` 测试覆盖 host terminal failure、显式 cancel、cancel 后 pending module call、host acknowledgement `result_unknown`、deadline 前拒绝与 active deadline `result_unknown`，并同时覆盖 replay、stale cancel、duplicate execute 和 terminal event mapping。它们证明各终态 wire outcome 与 pending-call/identity 行为的局部合同；测试没有读取 server 的 `operations`、`requestOperations`、`streamDeliveryChains` 或 replay store map，也没有断言终态/EOF/TTL 后有界移除，因此不能关闭 E-23。无生产代码、测试、依赖或产物被修改。

### 10-18 M21.a scope/registry/router lifecycle narrow rerun

在当前 dirty audit checkout 使用源码 `tsx` 运行 M21.a 的 scope、registry、factory、SessionRouter 与 continuable-subagent 窄套件：

```text
43 tests / 43 pass / 0 fail / 0 skip, exit 0
```

覆盖内容包括 child scope 的继承与 blocked capability、child-first disposal、in-flight lease drain、service generation replacement、factory publication/rollback、Router replacement/shutdown，以及父 session 关闭时 continuable child 的排空。结果只证明这些局部 ownership/lease 合同在 deterministic fixture 下成立。

生产装配复核仍显示 `createAgentSession.ts:196–204,227–245` 注入的 `AgentHandle.onDispose` 只调用 configured disposer 与 `AgentSessionRuntimeBundle.dispose()`；`AgentSession.dispose()`/`TurnRunner.dispose()`/创建出的 Loop 不在该 disposer 树中。`AgentSessionScopeBundle`、`SubagentRuntimeComposition` 与 `SubagentSessionHost` 的 child scope ownership 和 replacement identity 与上述局部合同一致，但不能补上生产 session/Loop disposer 遗漏。该边界已由 E-11 记录，本轮不新增重复 finding；真实 provider、完整 Gateway 资源树、跨项目 shutdown/replacement 与四生命周期/X10–X15 整体验收仍未完成。

### 10-18 M17 module port/adapter source and focused rerun

本轮补读并按实际 EOF 逐函数复核 M17 capability、context、event、LLM、permission、steer、turn 端口及适配器：

```text
capability/context/event/permission/plan-todo/model/steer/composition batch: 62 tests / 62 pass / 0 fail / 0 skip
ports-adapter/default-factory/extensions/loop-plugin/protocol/TCP batch: 73 tests / 73 pass / 0 fail / 0 skip
```

源码边界如下：`hostToolPort` 保留并行/顺序阶段的原始 call 顺序，批量响应必须与 `toolCallId` 一一对应；transport 异常返回带 `outcome=result_unknown` 的工具错误，显式 unknown response 则抛出 `RESULT_UNKNOWN`。`hostContextRuntime` 只暴露 advertised method，并剥离 `AbortSignal`、budget evaluator 等本地对象；`createDurableContextRuntime` 只在 `prepareForModel`/compaction boundary 写 session recorder。`hostAgentEventBridge` 串行化 event module call，底层失败被 bridge 吞掉并继续 flush，因而不把 volatile event delivery 当业务终态。

LLM adapter 的 `prepare` 和 `stream` call 会传递执行 `AbortSignal`；`materialize_prepared_request` 与 `settle_invocation` 使用保存的 execution context，但当前 `HostModelInvokerPort` 没有向这两个 call 传 signal。生产 `AgentLoop` 在 stream 返回后才调用 settle，compaction 重物化发生在已路由 request 的重建阶段；C 组已有期限/取消证据未证明这两个提交后阶段造成完整取消链路失败。该项记录为 X12/X15 的静态未闭合边界，保留“需明确提交后取消合同并补真实对照”的状态，不新增 E 编号。

`HostPermissionModeState` 只接受成功 capability result 的 `requestedMode`，plan 模式退出恢复此前 mode；`HostSteerCommit` 以 item identity 去重、冻结 durable message、未知 receipt 不进入 durable/applied 状态；`createHostTurnCallbacks` 对 receipt operation identity、canonical message、steer list 和 closed flag 做 fail-closed 校验。局部绿色结果不关闭 E-01/E-03/E-07/E-18/E-23，也不提供真实 provider、跨进程取消、部署或 X10–X15 整体验收。

### 10-18 M09/M21.b lifecycle refresh and plugin generation batch

在当前 dirty audit checkout 使用源码 `tsx` 定向执行：

```text
tests/cli/gateway-runtime-refresh-bundle.spec.ts
tests/cli/project-router-runtime-bundle.spec.ts
tests/cli/project-session-runtime-bundle.spec.ts
tests/cli/local-gateway-lifecycle-bundle.spec.ts
tests/extension/plugin-registry-lifecycle.spec.ts

20 tests / 20 pass / 0 fail / 0 skip, exit 0
```

`GatewayRuntimeRefreshBundle` 的 config subscription 在 dispose 后不再触发 reload；`LocalGatewayLifecycleBundle` 在 Gateway admission stop 后继续执行 watcher、subagent、router、MCP、project-runtime、execution-provider 与 telemetry teardown，并保持重复 dispose 共享同一 promise。`ProjectRouterRuntimeBundle` 只拥有 RouterRuntime shutdown；`ProjectSessionRuntimeBundle` 在 plugin refresh 失败时释放已取得的 permission/runtime leases。`PluginRegistry` 的 generation replacement、same-name instance retirement、lease drain、staged refresh failure retention、disposal 与 late replacement rejection 均通过局部断言。

这些结果是 deterministic local ownership evidence。它们不能覆盖生产默认 session/Loop disposer 遗漏（E-11）、同步 disposer 短路（E-14）、execution marker/admission 回滚（E-15）或后台 provider lease 停机顺序（E-16），也不能把 M09 的共享 HookExecutionEventBus、取消后 callback admission 或 async late declaration（E-08/E-09/E-22）升级为通过。未修改生产代码、测试、依赖或产物。

### 10-18 M09 interaction and permission lifecycle batch

在当前 dirty audit checkout 使用源码 `tsx` 定向执行：

```text
tests/cli/session-interaction-bundle.spec.ts
tests/gateway/elicitation-channel-lifecycle.spec.ts
tests/gateway/interaction-contract.spec.ts
tests/gateway/interaction-profile-composition.spec.ts
tests/interaction/interaction-deadline-policy.spec.ts
tests/interaction/interaction-profile.spec.ts
tests/gateway/permission-hook-lifecycle.spec.ts

35 tests / 35 pass / 0 fail / 0 skip, exit 0
```

`SessionInteractionBundle` 的 deterministic、disabled 与 Gateway profile 选择通过；scope attach 失败会回滚 permission callback。Gateway elicitation/permission channel 在 dispose、deadline、abort 和 delivery failure 时拒绝 pending request、删除 pending entry 并丢弃迟到答案；reconnect payload 不携带 `AbortSignal`，observer 失败不改变 host round-trip。Permission/elicitation bus 的重复 request-id 被拒绝，exact registration handle 可释放，child scope 不误 dispose parent-owned channel。

这些是局部 interaction ownership/contract 证据。它们不覆盖共享 `HookExecutionEventBus` 在子 runtime dispose 时被截断（E-08）、取消后串行 callback 仍被接纳（E-09）、Gateway durable dialog ack 悬空（E-13）或真实跨进程 provider cancellation；因此不关闭 X10/X11/X15 的整体门禁。未修改生产代码、测试、依赖或产物。

### 10-18 M17 checkpoint/budget and M21.c SDK surface batch

在当前 dirty audit checkout 使用源码 `tsx` 定向执行 checkpoint、seed-read、预算、session-store、SDK package/install、embedded/hosted SDK 与 projection-checkpoint 相关测试，结果：

```text
32 tests / 32 pass / 0 fail / 0 skip, exit 0
```

覆盖结果包括：`HostToolCheckpoint` 的 parent/child/export snapshot 隔离与 allowed-read 累积；seed projection 对数组、Map、read/write entries 的复制与 malformed field 拒绝；seed-read-state 对 mtime、workspace boundary 和 write freshness 的 fail-closed 判断；TokenBudgetManager 的 raw token/输出 reserve/reasoning 计算；SDK InMemory/File SessionStore 的去重、版本化 snapshot、冲突策略、损坏快照拒绝与 append-only mirror 语义；projection checkpoint 的原子 JSON 替换、坏缓存 miss、log-cut/session 校验、tail replay 等；packed SDK 在真实本地 Gateway 上的查询、embedded endpoint、MCP tool、callback hook 与显式空 tool allow-list 路径。

源码复核还确认 `createHostModelBudgetPort` 按 advertised methods 暴露能力，序列化 canonical request，并在 `evaluate_request_budget` 中剥离 `AbortSignal` 后再跨模块调用；响应 snapshot、token、ratio、state 做 fail-closed 校验。这是与前述 model `materialize`/`settle` 一致的提交后取消语义边界，尚无证据说明它单独破坏整条取消链，因此不新增 E finding。

### 10-18 M21.b/c MCP generation and hook projection batch

定向执行 MCP runtime port、session MCP bundle/registry、project MCP provider 与 Gateway hook projection 测试，结果：

```text
12 tests / 12 pass / 0 fail / 0 skip, exit 0
```

局部合同覆盖 MCP tool bridge 在 unavailable server 前 fail-fast；shared/per-session MCP generation 的 exact lease、plugin reload 旧代保留、不可用替代代不打断仍租用的旧代、dirty recreation 的旧 registration 不误停新代；global cleanup 的 exact-once drain 与停止新 registration；Gateway hook projection 的 session filtering 和不暴露 hook output。它们补强 M21.b/c owner/replacement 证据，但不证明生产 provider drain、Gateway durable dialog ack、真实跨进程重连或 X15 live/durable 终态一致性。未修改生产代码、测试、依赖或产物。

### 10-18 M17 operation/replay/observation contract batch

在当前 dirty audit checkout 使用源码 `tsx` 定向执行：

```text
tests/agent/modules/module-protocol.spec.ts
tests/agent/modules/session-operation-ledger.spec.ts
tests/agent/modules/stream-replay-store.spec.ts
tests/agent/runtime/runtime-observation.spec.ts
tests/agent/runtime/observation-transport.spec.ts

27 tests / 27 pass / 0 fail / 0 skip, exit 0
```

`module-protocol` 覆盖 host module method normalization、execute/event/control/handshake/response/error validation；`ModuleOperationHost` 覆盖 final outcome 单写、`result_unknown` reconciliation、stream sequence gap 与 premature resolve；`InProcessModuleAdapter` 覆盖 streaming/unary terminal、expired deadline、status/resume/ack 和 immutable completion。`SessionAgentLoopOperationLedger` 覆盖 durable start/accept/terminal、unknown fail-closed、JSONL restore 与跨 transport binding recovery。`SidecarStreamReplayStore` 覆盖 binding mismatch、cursor expiry、bounded trim、ack、active quiet interval 与 terminal TTL。RuntimeObservation/transport 覆盖 optional negotiation、producer retain/release、bounded replay、sink failure isolation 和 pending flush 不阻塞 Loop completion。

静态交叉检查仍显示 `ModuleOperationHost.accept()` 只更新 operation snapshot，`InProcessModuleAdapter.execute()` 没有以 operation identity 抑制再次调用 handler；因此这批不能关闭 E-03 的实际 TCP 重执行反例。终态 server maps/replay streams 的生产 retention 也未被这些测试断言，E-23 继续有效；没有新增 E 编号，未修改生产代码、测试、依赖或产物。

### 10-18 M19/M20 trace query, CLI and built subprocess batch

在当前 dirty audit checkout 使用源码 `tsx` 定向执行：

```text
tests/agent/runtime/E-observation-review.spec.ts
tests/agent/runtime/trace-store.spec.ts
tests/agent/runtime/runtime-subprocess.spec.ts

21 tests / 21 pass / 0 fail / 0 skip, exit 0
```

`E-observation-review` 覆盖 generator closure/cleanup error、child/remote producer loss、invocation append ordering、malformed event、correlation redaction、Context revision reconstruction、identity/producer conflict、producer-ended tail、workspace-aware snapshot cache、CLI ambiguous selector/disabled storage 与 alternating producer bounded metadata。`trace-store` 覆盖 Context + provider log join、missing target、correlation mode、disabled storage、malformed snapshot、replay/reorder dedup 与 collector loss。`runtime-subprocess` 的 built stdio/TCP 两项通过，能在既有产物中关联 provider attempt、owner receipt、Context 和 CLI query。

这批证明正常查询与多类 fail-closed 分支的具体行为；它没有覆盖 E-10 的 flush 等待期间新增 dropped range 被 clear 的生产交错、E-19 的省略 `workspaceId` 跨 workspace 合并反例，也不能证明 dirty source 与 built 传递依赖/部署包一致。既有真实 provider、Linux/nsjail、生产部署和 X13 整体验收门禁保持未通过。未修改生产代码、测试、依赖或产物。

### 10-18 M09/M21.b/c Gateway UserDialog and RunRegistry narrow batch

在当前 dirty audit checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/gateway/file-user-dialog-store.spec.ts \
  tests/gateway/http-user-dialog-store.spec.ts \
  tests/gateway/user-dialog-journal.spec.ts \
  tests/gateway/user-dialog-lease.spec.ts \
  tests/gateway/gateway-turn-completion-fence.spec.ts \
  tests/gateway/run-registry.spec.ts
```

结果为 `25 tests / 22 pass / 3 fail / 0 cancelled / 0 skipped`、exit 1。通过项覆盖 File/HTTP UserDialog store 的 durable handoff、expired lease reclaim、owner heartbeat expiry、journal recovery/settlement、lease renewal/expiry、observation hint isolation；GatewayTurnCompletionFence 的 exact-run wait/cancel 与 stale-run protection；late terminal fencing；FileRunRegistry accepted-run/event ordering、same-run accept serialization、late terminal after abort、accepted replay without duplicate execution、committed host result 在 trailing delivery failure 后保留、acceptance/registry persistence failure 的 `result_unknown` 投影，以及独立 observer paging。

三个失败均在 `run-registry.spec.ts` 的跨进程 worker 路径：并发进程与 live-owner handoff 用例等待 `.ready` marker 超时，restart 用例直接找不到 `run-registry-restart-worker.js`。本批保留这些 source/build/loader 前置失败，不将跨进程断言计为通过；此前继承内存 loader 的 `12/12` 局部证据单独保留。

这批只补 M09/M21.b/c 的 deterministic/source 局部合同，不覆盖 E-05 project scope、E-06 gap/缺序、E-12 live/durable 终态不一致、E-13 consume/ack failure 或 E-23 terminal retention，不改变 X10/X11/X12/X13/X15 的 `active / partial / 未验收` 状态。未修改生产代码、测试、依赖或产物。

### 10-18 M09/M21.b/c control, deadline, reconnect and session bundle batch

在当前 dirty audit checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/gateway/sdk-controls.spec.ts \
  tests/gateway/operation-deadline.spec.ts \
  tests/gateway/bridge-interaction-reconnect.spec.ts \
  tests/gateway/send-after-tools.spec.ts \
  tests/cli/gateway-session-history-bundle.spec.ts \
  tests/cli/gateway-session-model-bundle.spec.ts
```

结果为 `42 tests / 42 pass / 0 fail / 0 cancelled / 0 skipped`、exit 0。覆盖真实 WebSocket 交互重连后 terminal question/permission replay 的消费；Gateway deadline 计算、异步 admission 超时拒绝、timeout status 先持久化再发布、status writer 失败时的 `turn_timeout` 收口；SDK thinking/rewind/settings/output-style/usage/background/MCP/seed controls 的校验、active-turn admission、缓存淘汰和 RemoteGateway wire forwarding；submit/abort 在 session config、attachment、model selection 等 pending admission 期间的阻断与取消传播；session history/model bundle 的 transcript-backed ownership 与共享 writer coordinator；tool task 后 explicit model/Auto 的单次 acceptance 和 session release。

这些结果补强 X10/X11/X12/X15 的控制面、deadline、reconnect 和 session bundle 局部合同，也证明本批没有新的 deterministic 回归。它们仍不覆盖 E-01 unknown normalization、E-04 post-turn cleanup、E-05/E-06/E-12 durable scope/gap/live-result 反例、E-13 consume/ack 悬空、E-18 EOF drain、E-23 sidecar retention，不能将 X10/X11/X12/X15 整体标为通过。未修改生产代码、测试、依赖或产物。

### 10-18 M19/M20/X13 observation, trace and entity SDK recheck

在当前 dirty audit checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/runtime/runtime-observation.spec.ts \
  tests/agent/runtime/observation-transport.spec.ts \
  tests/agent/runtime/trace-store.spec.ts \
  tests/agent/runtime/E-observation-review.spec.ts \
  tests/agent/runtime/runtime-subprocess.spec.ts \
  tests/tool/session-execution-entities.spec.ts
```

TAP 结果为 `29 tests / 28 pass / 1 fail / 0 cancelled / 0 skipped`、exit 1。通过项覆盖 generator cleanup、child/remote producer loss、invocation append ordering、malformed event、identity/conflict、producer end、bounded replay/overflow、pending observation flush 不阻塞 Loop、Context/provider-log join、workspace-aware snapshot cache、reordered/replayed observation dedup、disabled/malformed query，以及既有 built stdio/TCP subprocess 的 provider-attempt/receipt/Context/CLI 关联。

唯一失败发生在 `tests/tool/session-execution-entities.spec.ts` 收集阶段：`packages/sdk/src/entities.js` 不存在，Node 报 `ERR_MODULE_NOT_FOUND`，该文件中的实体查询、execution history、capability negotiation 和 WebSocket assertions 均未执行。当前 `packages/sdk/src/entities.ts`、`packages/sdk/src/execution-entities.ts`、对应 `packages/sdk/dist` 文件以及 `packages/sdk/src/index.ts` 公共导出仍缺失；这是 M21.c/X13 SDK surface 的实现阻塞，不是通过项，也不新增 E 编号。

本批再次证明正常 observation/trace 与多类 fail-closed 查询行为，但不能关闭 E-10 flush 交错、E-19 workspace scope、E-20/E-21 entity scope/completeness、E-23 sidecar retention，不能替代 SDK entity source/export，也不能将 X13 或 M19/M20 整体验收标为通过。未修改生产代码、测试、依赖或产物。

### 10-18 M21.c/X15 SDK run-control scope wire probe

使用 `createPilotDeckClientWithTransportFactory` 注入只记录请求的 deterministic transport，对同一 `sessionId=\"s\"`、`runId=\"r\"`、`projectKey=\"project-a\"` 依次调用 `sessions.get/resume/close` 与 `runs.get/observe/result/reattach/abort`。请求记录如下：

```json
[
  {"method":"list_sessions","input":{"projectKey":"project-a"}},
  {"method":"resume_session","input":{"sessionKey":"s"}},
  {"method":"close_session","input":{"sessionKey":"s","reason":"probe"}},
  {"method":"run_get","input":{"sessionKey":"s","runId":"r","projectKey":"project-a"}},
  {"method":"run_events","input":{"sessionKey":"s","runId":"r","projectKey":"project-a"}},
  {"method":"run_get","input":{"sessionKey":"s","runId":"r","projectKey":"project-a"}},
  {"method":"run_reattach","input":{"sessionKey":"s","runId":"r","projectKey":"project-a"}},
  {"method":"abort_turn","input":{"sessionKey":"s","runId":"r","reason":"probe"}}
]
```

该 probe 只证明 public SDK facade 的 wire shape：`runs.get/observe/result/reattach` 发送 project scope，而 `sessions.resume/close` 与 `runs.abort` 不发送。Gateway 协议类型与 `InProcessGateway.resumeSession/closeSession/abortTurn` 当前也不接收/读取 projectKey，因此尚不能把这个差异升级为新的 confirmed E finding；它保留为 X15 未验收边界。关闭需明确 session resume/close/abort 的 scope owner，并用同名 session/run 的多 project 真实 Gateway/SDK 对照证明不会跨项目恢复、关闭或中止。未修改生产代码、测试、依赖或产物。

### 10-18 M21.b/M09 完整 provider-runtime lifecycle 复跑

在同一 dirty audit checkout 使用源码 `tsx`，未构建、安装或写入 `dist`：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/cli/model-provider-runtime-lifecycle.spec.ts
```

结果为 `20 tests / 20 pass / 0 fail / 0 cancelled / 0 skipped`、exit 0。该完整文件覆盖 provider generation 的 session/stream lease drain、shared 与 per-session MCP teardown、plugin generation replacement、staged project-runtime reload failure retention、已注册 provider 的 staging rollback、并发 reload cleanup ordering、execution-world bundle rollback、generation disposer exact-once、LocalGateway project-runtime shutdown/admission rejection、shared Router state cleanup、watcher bootstrap rollback 和 sandbox-mode forwarding。

其中 `project runtime shutdown clears shared Router state even when resource cleanup fails` 仍按预期输出注入的 `execution-world cleanup failed` warning 后通过，说明测试验证了错误聚合与 Router state 清理；它不证明生产同步 disposer 求值短路已修复，也不覆盖 E-11 session/Loop disposer 遗漏、E-14 资源释放短路、E-15 marker failure lease 残留或 E-16 后台 provider lease 停机顺序。所有 model/tool/MCP 均为 fixture 或本地注入，没有真实 provider、Linux/nsjail、跨进程崩溃或部署证据。

### 10-18 M21.a scope/provider/replacement lifecycle batch

源码模式定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/scope/agent-runtime-scope.spec.ts \
  tests/agent/scope/agent-factory-provider.spec.ts \
  tests/agent/scope/agent-registry.spec.ts \
  tests/agent/scope/scoped-service-registry.spec.ts \
  tests/agent/scope/D-handle-disposal.spec.ts \
  tests/tool/session-provider-hot-update.spec.ts \
  tests/tool/session-worker-crash.spec.ts
```

TAP 结果为 `34 tests / 32 pass / 0 fail / 2 skipped`、exit 0。通过项覆盖 child-first scope teardown、继承/覆盖/阻断 capability、scope-owned effect exact release、live event drain、generation replacement lease、factory publication/rollback、AgentHandle active-turn abort/drain、registry replacement/removal、provider unload、同步启动失败释放以及 provider/profile update 的局部合同。两个 skip 是 `host provider/profile update preserves active A and applies the new provider to B` 与 `killing an nsjail command supervisor reaps its descendants and leaves B alive`，均受当前 Darwin/nsjail 前置限制；未将 skip 当作 PASS。

该批是 M21.a 的 deterministic ownership evidence，不能替代真实 Gateway project resource tree、跨项目旧/新 generation shutdown、真实 provider lease 或 Linux process isolation。它不改变 E-11、E-14、E-15、E-16、E-22、E-23 的已确认问题，也不关闭 X10/X11/X12/X13/X15 的整体门禁；未修改生产代码、测试、依赖或产物。

### 10-18 M21.a/b subagent and background shutdown batch

在同一 dirty audit checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/cli/gateway-subagent-runtime-bundle.spec.ts \
  tests/cli/session-subagent-transcript-bundle.spec.ts \
  tests/gateway/subagent-continuation.spec.ts \
  tests/tool/builtin/subagent-continuation.spec.ts \
  tests/task/background-task-runtime.spec.ts \
  tests/tool/detached-shell-port.spec.ts
```

结果为 `34 tests / 34 pass / 0 fail / 0 cancelled / 0 skipped`、exit 0。覆盖 Gateway parent close 的 running continuable child drain、live/cold follow-up、depth-authorized sidecar child binding、parent/child transcript sidechain storage、BackgroundTaskRuntime 的 output/completion/abort/kill-all、provider-owned child termination、slot reuse、durable restore、unresolved-work 到 unknown、snapshot/output metadata fail-closed、output spill flush，以及 sandboxed detached shell 的 argv/path policy。

其中 continuation 场景使用本地失效 provider URL，stdout 记录两次 `complete()` retry 和 `session-title` provider-error skip；这些是测试 fixture 的诊断，不改变 34 项断言通过状态，也不构成真实 provider 证据。该批补强 M21.a/b 的 child ownership 和局部 drain 合同，但不能替代生产 LocalGateway 的后台 provider lease 自动取消顺序（E-16）、默认 session/Loop disposer（E-11）、真实跨进程 shutdown、Linux process isolation 或部署验收。未修改生产代码、测试、依赖或产物。

### 10-18 SessionRouter and Gateway session-resource lease recheck

源码模式执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/gateway/session-router-lifecycle.spec.ts \
  tests/cli/gateway-session-resource-lease-bundle.spec.ts
```

结果为 `12 tests / 12 pass / 0 fail / 0 cancelled / 0 skipped`、exit 0。SessionRouter 的 10 项覆盖 close/shutdown 等待 active handle、停止新 publication、exact-agent directory、status writer、idle-only compaction、maintenance admission、dirty recreation、失败保留旧 handle 和被替换 handle 的 continuable-child drain；Gateway session resource lease 的 2 项覆盖逆序释放、幂等关闭以及单个 provider cleanup 失败后继续释放后续资源。

通过项仍是 deterministic/fixture ownership evidence；不能关闭 E-11 的生产 Session/TurnRunner/Loop disposer 遗漏、E-14 项目资源同步短路、E-16 后台 lease 停机顺序或完整 Gateway 资源树/真实 provider 门禁。未修改生产代码、测试、依赖或产物。

### 10-18 X11/X12/X15 restart and shutdown batch

在当前 dirty checkout 使用 Node 22.23.3 的源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/cli/pilotdeck-server-shutdown-bundle.spec.ts \
  tests/session/file-history-restart.spec.ts \
  tests/session/agent-publication-rollback.spec.ts \
  tests/tool/session-worker-crash.spec.ts \
  tests/cli/session-sandbox-crash.spec.ts
```

TAP 结果为 `14 tests / 10 pass / 2 fail / 2 skipped`、exit 1。`PilotDeckServerShutdownBundle` 的 2 项通过依赖顺序、stop 幂等和下游继续清理并聚合全部 failure；`file-history-restart` 的 3 项通过 transcript replay 恢复 checkpoint index、拒绝外部编辑覆盖、缺失 backup 时保持 workspace 不变；`agent-publication-rollback` 的 construction rollback、restore failure、elicitation ownership、unresolved/incomplete sidecar recovery fail-closed 共 4 项通过。

两项失败是 settled sidecar operation restore 与 `result_unknown` reconciliation。两者均在 `agentLoopSidecarClient` handshake capability 检查阶段被拒绝，因为测试 helper 的 payload 没有声明 `agentLoopPlugins: 2`；因此没有进入 `SessionAgentLoopOperationLedger.recover()` 或 `reconcileResultUnknown()`，失败不构成新的产品 finding，也不能作为 recovery 通过或失败的业务证据。两个 crash 用例均因当前 Darwin 环境缺少 Linux nsjail/cgroup 前置而 skip。

该批补强 X11 shutdown、file/session restart 和 fail-closed recovery 的局部合同，但不能关闭 E-06 durable gap、E-11 Session/Loop disposer、E-16 后台 lease 停机顺序、E-18 EOF operation drain 或 X11/X12/X15 的整体验收。未修改生产代码、测试、依赖或产物。

### 10-18 M21.b/c durable persistence, event, projection and checkpoint batch

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/session/A-persistence-contract.spec.ts \
  tests/session/session-persistence.spec.ts \
  tests/session/session-event-store.spec.ts \
  tests/session/durable-session-events.spec.ts \
  tests/session/session-projection-driver.spec.ts \
  tests/session/session-projection-registry.spec.ts \
  tests/session/session-projection-checkpoint.spec.ts \
  tests/session/project-session-storage-provider.spec.ts \
  tests/session/project-session-write-coordinator.spec.ts
```

结果为 `41 tests / 41 pass / 0 fail / 0 cancelled / 0 skipped`、exit 0。通过项覆盖 memory/JSONL persistence 的 append/load/flush/restart、ordered event materialization、required persistence failure 后不推进 sequence 且后续 append 可重试、storage provider-owned catalog 与 non-native provider fail-closed、per-session writer serialization、checkpoint atomic replacement/corrupt-cache fallback、live/cold projection equivalence、projection registration/disposal 及 typed transcript replay。

这些结果证明 M21.b 的 durable substrate 和 projection cache 局部合同，但 RunRegistry/Gateway 仍是 run/result 的权威 owner；本批没有验证 project scope、durable event gap 被发现、live/durable terminal 一致性、跨进程 Gateway crash 或 SDK 网络重连。因此 E-05/E-06/E-12 与 X15 仍未验收。未修改生产代码、测试、依赖或产物。

### 10-18 M21.b dialog, attachment and model-selection lifecycle batch

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/cli/gateway-dialog-bundle.spec.ts \
  tests/gateway/file-user-dialog-store.spec.ts \
  tests/gateway/http-user-dialog-store.spec.ts \
  tests/gateway/user-dialog-journal.spec.ts \
  tests/gateway/user-dialog-lease.spec.ts \
  tests/gateway/uploaded-attachment-lease-lifecycle.spec.ts \
  tests/gateway/dialog-project-registry.spec.ts \
  tests/gateway/dialog-model-selection.spec.ts
```

结果为 `36 tests / 36 pass / 0 fail / 0 cancelled / 0 skipped`、exit 0。覆盖 Gateway dialog bundle 的 project lookup、upload/artifact lease owner、真实临时 Gateway turn 的 attachment provider 传递；file/HTTP UserDialog store 的跨实例 durable live-answer handoff、expired renderer lease reclaim、owner heartbeat expiry；journal pending-retention/recovery settle；lease renewal/expiry；dialog project boundary；model selection 的 persisted choice、restart restore、Auto/concrete validation、thinking-effort migration 和 live config reload。

本批证明正常 dialog/attachment/model-selection ownership 与 durable handoff；日志中的 empty title、missing bundled skills migration 和 token-saver retry 是 fixture/config 诊断，未改变测试结果。它不覆盖 E-13 consume 后 durable recovery ack 失败导致 native Promise 悬空、E-05/E-06/E-12 run projection 缺口、真实 provider 或跨进程部署。未修改生产代码、测试、依赖或产物。

### 10-18 M09 hook and lifecycle composition batch

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/extension/callback-hook-executor.spec.ts \
  tests/extension/command-hook-executor.spec.ts \
  tests/tool/file-changed-hook.spec.ts \
  tests/gateway/hook-execution-projection.spec.ts \
  tests/gateway/permission-hook-lifecycle.spec.ts \
  tests/extension/plugin-registry-lifecycle.spec.ts \
  tests/agent/modules/host-lifecycle-runtime.spec.ts \
  tests/agent/session/host-turn-finalization.spec.ts
```

结果为 `54 tests / 54 pass / 0 fail / 0 cancelled / 0 skipped`、exit 0。覆盖 host turn SessionStart/End/setup failure、unknown/cancelled finalization、callback/command hook registration/replacement/drain、async registry completion/cancel、plugin generation replacement/lease retirement/refresh rollback、session-filtered hook projection、permission duplicate/timeout/abort/session teardown、FileChanged canonical path and committed-tool isolation。

该批是 M09 的正常 deterministic composition evidence。`host-turn-finalization` 的 unknown cases 保持 unknown 不提交 definitive result，但不反驳 E-01 普通 sidecar Error 的确定性归一化；本批也没有覆盖 E-08 shared `HookExecutionEventBus` 被子 runtime dispose 截断、E-09 取消后继续接纳未开始 callback、E-22 in-flight late async declaration。因此 E-08/E-09/E-22 与 X10 仍未验收。测试中 Gateway hook projection 使用 fixture provider，未提供真实 provider、跨进程或部署证据。未修改生产代码、测试、依赖或产物。

### 10-18 M17 sidecar source and transport recheck

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/modules/sidecar-client.spec.ts \
  tests/agent/modules/tcp-sidecar-transport.spec.ts \
  tests/agent/modules/sidecar-turn-composition.spec.ts \
  tests/agent/modules/sidecar.spec.ts
```

结果为 `94 tests / 93 pass / 1 fail / 0 cancelled / 0 skipped`、exit 1。通过项覆盖 sidecar extension validation/release、host-owned model/tool/lifecycle/permission/compaction/steer composition、unknown/terminal fencing、pending module-call abort/replay、stream reconnect/process restart、deadline、TCP interaction reconnect，以及既有 built stdio/TCP subprocess checks。

唯一失败是 `tests/agent/modules/sidecar-client.spec.ts` 的 `sidecar runner reprojects child and host events onto one visible timeline`，动态导入 `dist/ui/server/routes/messages.js` 时得到 `ERR_MODULE_NOT_FOUND`。这是当前 checkout 的 build/loader 前置缺口；测试未进入该断言，不计为产品行为失败。通过项仍不能关闭 E-01 普通 Error unknown 归一化、E-03 重复 execute、E-07 accepted-send cleanup、E-18 EOF operation drain 或 E-23 terminal retention。built subprocess 结果来自既有 dist，未由本组构建，不能证明 dirty source 与完整产物一致。未修改生产代码、测试、依赖或产物。

### 10-18 Gateway projection, binding and embedded endpoint batch

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/gateway/gateway-session-live-projection-bundle.spec.ts \
  tests/gateway/gateway-ws-client-disconnect.spec.ts \
  tests/gateway/gateway-server-binding.spec.ts \
  tests/gateway/embedded-gateway-endpoint.spec.ts \
  tests/gateway/capabilities.spec.ts \
  tests/gateway/gateway-turn-completion-fence.spec.ts \
  tests/gateway/gateway-agent-event-projector.spec.ts
```

结果为 `40 tests / 40 pass / 0 fail / 0 cancelled / 0 skipped`、exit 0。覆盖 project-scoped archive/snapshot and active-turn admission、Gateway remote binding 的 loopback/explicit-token/health/WS authentication、session live projection 的 exact-scope attach/rollback/dispose、Gateway completion fence 的 exact-run wait/stale abort/late terminal fencing、Agent event projector 与 advisory artifact ownership。

这些结果是 volatile/connection 局部合同。它们不证明 durable run projection、provider restart recovery、E-12 live/durable 终态一致性、E-13 durable dialog ack、E-18 EOF operation drain 或 X11/X15 整体验收。未修改生产代码、测试、依赖或产物。

### 10-18 M19/M20/X13 observation, boundary and artifact recheck

源码模式并发执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/tool/session-boundary-matrix.spec.ts \
  tests/tool/session-egress.spec.ts \
  tests/tool/session-module-boundary.spec.ts \
  tests/session/file-artifact-collector.spec.ts \
  tests/session/turn-file-artifacts.spec.ts \
  tests/gateway/gateway-tool-result-artifact-store.spec.ts \
  tests/agent/runtime/E-observation-review.spec.ts \
  tests/agent/runtime/trace-store.spec.ts \
  tests/agent/runtime/observation-transport.spec.ts
```

首次 TAP 为 `43 tests / 40 pass / 1 fail / 2 skipped`、exit 1。通过项覆盖 observation generator/producer end/loss、malformed/context/provider-log query、workspace identity、artifact collector ownership and turn ordering、session egress rejection、core import boundary。两个 skip 是 Darwin 环境下 Linux nsjail boundary cases。

唯一失败为 `gateway-tool-result-artifact-store.spec.ts` 的 streamed tool-result path：并发批次中 `readEventually(resultPath)` 读到空文本。随后仅隔离该文件以 `--test-concurrency 1` 重跑，结果 `3/3 pass`，同一 artifact projector/store 生产路径未复现失败；因此保留为并发/fixture-sensitive recheck，不登记新的产品 finding。该批仍不能关闭 E-10 flush/watermark、E-19 workspace aggregation、E-20/E-21 entity scope/completeness 或缺失的 SDK entity public surface。

### 10-18 M21.b/c durable session restore, replay and fork batch

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 4 --test-timeout 120000 \
  tests/sdk/session-transcript-restore-e2e.spec.ts \
  tests/session/project-session-transcript-reader.spec.ts \
  tests/session/project-session-read-side-bundle.spec.ts \
  tests/session/transcript-replay-compaction.spec.ts \
  tests/session/compact-snapshot-crash.spec.ts \
  tests/web/fork-session-projection.spec.ts \
  tests/web/fork-session-storage-provider.spec.ts
```

结果为 `21 tests / 21 pass / 0 fail / 0 skipped`、exit 0。通过项覆盖 portable history restore、compact snapshot replay 与 crash tail、provider-backed read-side bundle、transcript replay、native/web fork 以及 artifact retargeting。该批补强 M21.b/c durable session 与 fork 的局部合同，但不覆盖 E-05 project scope、E-06 durable gap/缺序、E-12 live/durable terminal consistency 或缺失的 SDK entity public surface；因此不能提升 X15 或 M21.c 的整体状态。session-title `invalid_json` 仅是 fixture model response 诊断，未改变断言结果；未修改生产代码、测试、依赖或产物。

### 10-18 最终环境与 SDK entity 门禁复核

当前 checkout 的环境复核为 Darwin arm64、Node `v22.23.3`；`PILOTDECK_REAL_MODEL_URL` 与 `PILOTDECK_LLM_CENTER_URL` 均未设置，`nsjail` 不在 PATH，`appctl` 在当前环境不可用。单独执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 1 --test-timeout 120000 \
  tests/tool/session-execution-entities.spec.ts
```

结果为收集阶段失败、`0 tests`：缺少 `packages/sdk/src/entities.js`。这是既有 SDK entity source/export 与真实 provider、Linux/nsjail、部署前置阻塞的精确复核，不是新的产品 finding；不改变 E-01–E-23、四生命周期或 X10/X11/X12/X13/X15 的未验收状态。未修改生产代码、测试、依赖或产物。

### 10-18 M17/E-01 and Gateway projection narrow rerun

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/gateway/gateway-agent-event-projector.spec.ts \
  tests/gateway/gateway-tool-result-artifact-store.spec.ts \
  tests/agent/modules/D-sidecar-unknown-failures.spec.ts \
  tests/agent/modules/tcp-sidecar-transport.spec.ts
```

结果为 `27 tests / 19 pass / 8 fail / 0 skipped`、exit 1。`D-sidecar-unknown-failures.spec.ts` 的 8 项均在 `assert.rejects` 处得到 `Missing expected rejection`，失败发生在业务断言而非 loader/worker 前置；实际路径仍发布确定性 `turn_completed`/`turn_result`，继续支持 E-01。TCP sidecar 的 13 项全部通过，覆盖 live reconnect、process restart、pending permission/capability replay、plan transition replay、active deadline `result_unknown`、late host result fencing 以及既有 built TCP restart；Gateway projector 3 项与 artifact store 3 项全部通过，覆盖 live event projection、durable assistant text、injected projector wiring、large tool-result advisory write 和 `toolResultsDir` 路径委托。

该批不新增 E 编号。通过项不能关闭 E-03 duplicate execute、E-07 accepted-send cleanup、E-18 transport EOF operation drain 或 E-23 terminal retention；失败项也不等同真实 provider、Linux/nsjail、跨进程部署或 X10/X11/X12/X13/X15 整体验收。未修改生产代码、测试、依赖或产物。

### 10-18 M09/M21.a/M19/M20 lifecycle and observation focused recheck

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/extension/callback-hook-executor.spec.ts \
  tests/extension/command-hook-executor.spec.ts \
  tests/gateway/permission-hook-lifecycle.spec.ts \
  tests/agent/scope/D-handle-disposal.spec.ts \
  tests/agent/session/agent-session-runtime-bundle.spec.ts \
  tests/agent/runtime/E-observation-review.spec.ts \
  tests/agent/runtime/trace-store.spec.ts
```

结果为 `44 tests / 44 pass / 0 fail / 0 skipped`、exit 0。通过项覆盖 callback replacement/dispose/in-flight drain、HookRuntime draining、AsyncHookRegistry completion/cancel、permission timeout/abort/session teardown、同步 disposer failure continuation、session runtime fallback 与 injected provider ownership、producer-end/loss、malformed Context/provider join、identity conflict、disabled storage 和 reconstruction fail-closed。该批为 deterministic/local ownership evidence；不关闭 E-08 shared bus teardown、E-09 cancellation admission、E-11 production Session/TurnRunner/Loop disposer、E-13 dialog ack、E-14 resource-tree short-circuit 或 E-10/E-19/E-20/E-21 scope/integrity 反例，也不改变 X10/X11/X12/X13/X15 整体状态。未修改生产代码、测试、依赖或产物。

### 10-18 M21.c/E-11 recovery and metadata/registry recheck

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/session/turn-metadata-tail.spec.ts \
  tests/cli/project-session-factory.spec.ts \
  tests/session/agent-publication-rollback.spec.ts \
  tests/gateway/run-registry.spec.ts
```

结果为 `42 tests / 37 pass / 5 fail / 0 skipped`、exit 1。`turn-metadata-tail` 的 21 项、`project-session-factory` 的 2 项，以及 RunRegistry/Gateway 本地合同项通过，覆盖 late-title deletion/replacement fencing、metadata persistence failure、prepared-resource rollback、accepted/event ordering、late aborted terminal、accepted replay、delivery/durable failure 与 paging。RunRegistry 的 3 项跨进程用例因测试 spawn 的 `.js` worker 不存在或 ready marker timeout 失败，属于 loader/build 前置。

`agent-publication-rollback.spec.ts` 的两个 recovery 用例仍失败，但本次失败已到达 session 结果断言：`recoveryHandshakeConnection()` 的 capabilities payload 缺少 `agentLoopPlugins: 2`，`agentLoopSidecarClient.ts:851–856` 拒绝 handshake，session submit 将该拒绝投影为普通 `error`；因此 settled recovery 预期 `success` 未取得，`reconcileResultUnknown` 回调计数保持 `0`。两项仍未执行 `SessionAgentLoopOperationLedger.recover()` 或 `reconcileResultUnknown()`，是 fixture/handshake 前置阻塞，不构成新产品 finding，也不证明恢复实现通过或失败。未修改生产代码、测试、依赖或产物。

### 10-18 M21.b/M21.a background and dialog lifecycle focused recheck

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/gateway/durable-elicitation-audit.spec.ts \
  tests/cli/project-router-runtime-bundle.spec.ts \
  tests/cli/gateway-session-resource-lease-bundle.spec.ts \
  tests/cli/gateway-subagent-runtime-bundle.spec.ts \
  tests/task/background-task-runtime.spec.ts \
  tests/tool/detached-shell-port.spec.ts
```

结果为 `32 tests / 32 pass / 0 fail / 0 skipped`、exit 0。通过项覆盖 durable elicitation lifecycle/cancel/crash-tail validation、Router/session resource reverse-order and cleanup-failure continuation、subagent provider family drain、background task completion/abort/kill-all/slot reuse/durable restore/unknown recovery/output spill，以及 detached shell ownership and workspace policy。该批是 local/deterministic ownership evidence；不关闭 E-13 consume-after-ack failure、E-16 LocalGateway child provider lease shutdown ordering、E-11 production Session/TurnRunner/Loop disposer 或真实 provider/Linux/nsjail/deployment 门禁。未修改生产代码、测试、依赖或产物。

### 10-18 M21.b/X10/X11/X15 session runtime, elicitation and SDK control recheck

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/cli/project-session-runtime-bundle.spec.ts \
  tests/cli/local-gateway-lifecycle-bundle.spec.ts \
  tests/gateway/elicitation-channel-lifecycle.spec.ts \
  tests/gateway/sdk-controls.spec.ts
```

结果为 `42 tests / 42 pass / 0 fail / 0 skipped`、exit 0。通过项覆盖 plugin-refresh admission rollback、LocalGateway watcher/provider teardown continuation、headless/Gateway elicitation duplicate/deadline/abort/delivery/reconnect/ownership、SDK thinking/rewind/output-style/settings/model/MCP/background controls、submit admission reservation，以及 abort 等待配置/创建/附件/模型阶段并阻止新 submit。该批是局部控制面和资源 ownership 证据；不关闭 E-04 post-turn workspace leak、E-13 durable dialog ack 悬空、E-16 后台 provider lease 停机顺序、E-05/E-06/E-12 durable scope/gap/live-result 反例，也不改变 X10/X11/X15 整体未验收状态。未修改生产代码、测试、依赖或产物。

### 10-18 M17 operation/protocol/replay/observation contract recheck

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/modules/module-protocol.spec.ts \
  tests/agent/modules/session-operation-ledger.spec.ts \
  tests/agent/modules/stream-replay-store.spec.ts \
  tests/agent/runtime/observation-transport.spec.ts \
  tests/agent/runtime/runtime-observation.spec.ts
```

结果为 `27 tests / 27 pass / 0 fail / 0 skipped`、exit 0。通过项覆盖 protocol v2 method/handshake/response/error validation、ModuleOperationHost single outcome/stream gap/result_unknown reconciliation、InProcessModuleAdapter deadline/status/resume/ack、durable session ledger restore/recovery across transport bindings、replay binding/cursor/ack/bounded trim/terminal TTL、optional observation negotiation、producer retain/release 与 pending flush non-blocking。该批证明局部协议合同；静态与既有生产探针仍显示 `ModuleOperationHost.accept()` 未抑制同 operation 的重复 handler 执行，server-side terminal maps/replay retention 与 EOF owner drain 未闭合，因此不关闭 E-03/E-07/E-18/E-23 或 X12/X13 整体验收。未修改生产代码、测试、依赖或产物。

### 10-18 X11/M21.b/c finalization, coordination and data-plane recheck

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/session/host-turn-finalization.spec.ts \
  tests/agent/session/D-consumer-close-drain.spec.ts \
  tests/gateway/gateway-turn-completion-fence.spec.ts \
  tests/gateway/gateway-turn-replacement-coordinator.spec.ts \
  tests/gateway/gateway-interaction-coordinator.spec.ts \
  tests/session/compaction-lifecycle.spec.ts \
  tests/session/permission-lifecycle.spec.ts \
  tests/session/project-session-data-plane.spec.ts \
  tests/session/project-session-search-port.spec.ts \
  tests/cli/gateway-session-history-bundle.spec.ts
```

结果为 `44 tests / 44 pass / 0 fail / 0 skipped`、exit 0。通过项覆盖 consumer-close generator drain、SessionStart/Setup/End failure precedence、unknown/cancelled single commit、completion fence exact-run/stale abort/late terminal、replacement/interaction ownership、durable compaction and permission crash tails、session data-plane/search provider ownership，以及 Gateway history mapping。该批补强正常 X11/M21.b/c 合同，不关闭 E-01 unknown normalization、E-04 post-turn cleanup、E-11 production Session/TurnRunner/Loop disposer、E-12 live/durable mismatch、E-13 dialog ack 或 X11/X12/X15 整体验收。未修改生产代码、测试、依赖或产物。

### 10-18 M21.b/c SDK, storage, projection and session-store broad recheck

在当前 dirty checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  packages/sdk/test/transport.test.ts \
  packages/sdk/test/session-store.test.ts \
  tests/session/A-persistence-contract.spec.ts \
  tests/session/session-persistence.spec.ts \
  tests/session/session-event-store.spec.ts \
  tests/session/session-projection-driver.spec.ts \
  tests/session/session-projection-registry.spec.ts \
  tests/session/session-projection-checkpoint.spec.ts \
  tests/session/project-session-storage-provider.spec.ts \
  tests/session/project-session-write-coordinator.spec.ts
```

结果为 `169 tests / 169 pass / 0 fail / 0 skipped`、exit 0。通过项覆盖 SDK transport hello/auth/retry/out-of-order/sequence-gap/duplicate-final/close fencing、embedded endpoint ownership、Gateway-authoritative run/result/session/resource facades、dialog/hook/MCP/background controls、portable archive/fork and renderer paths、memory/JSONL persistence restart/retry、provider-owned catalog/data-plane/search、write serialization、projection live/cold equivalence、checkpoint atomic replacement/corrupt-cache fallback、typed transcript replay 与 disposable registry。该批是 deterministic/public-surface 与 durable substrate 证据，不实现或验证缺失的 SDK entity source；也不关闭 E-05 project scope、E-06 durable gap/缺序、E-12 live/durable terminal consistency、E-13 recovery ack 或 X15 整体验收。未修改生产代码、测试、依赖或产物。

### 10-18 M21.c/X15 protocol and SDK public-surface recheck

源码按实际 EOF 阅读 `src/gateway/protocol/types.ts:1–1656` 与 `packages/sdk/src/types.ts:1–1697`。静态合同确认：`GatewayRunRefInput` 和 SDK `runs.get/observe/result/reattach` 带 `projectKey`；`Gateway.abortTurn`（types.ts:1462）、SDK `runs.abort`（types.ts:1545）及 `PilotDeckRunHandle.abort`（types.ts:1396）均未携带该字段，`packages/sdk/src/client.ts:1334,3500` 发出的 `abort_turn` 也只有 `sessionKey/runId/reason`。因此这是 X15 的 project-scope closure gap；未复现多项目误取消，不新增 E finding。

定向公共表面批次：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  packages/sdk/test/transport.test.ts \
  tests/gateway/protocol-version-sync.spec.ts \
  tests/gateway/capabilities.spec.ts \
  tests/gateway/sdk-controls.spec.ts
```

TAP 结果为 `174 tests / 174 pass / 0 fail / 0 skipped`、exit 0。覆盖 SDK transport hello/auth/retry/out-of-order/sequence-gap/duplicate-final/close、protocol version/browser parity、Gateway capability gating、run control validation、session/resource facade、dialog/permission/MCP/hook controls、settings/model/usage/background/attachment/archive and abort admission fencing。该结果只证明 deterministic public-surface/control contracts；不覆盖真实跨项目 abort routing、E-05/E-06/E-12 durable scope/gap/live-result 反例、缺失的 SDK entity source、真实 provider、Linux/nsjail、跨进程 deployment 或 X10/X11/X12/X13/X15 整体验收。

### 10-18 X15 abort project-scope production probe（exit0；不计入测试 case）

使用生产 `InProcessGateway` 与记录型 `SessionRouter`，对同一 `sessionKey="shared-session"`、`runId="run-shared"` 分别传入 `projectKey="/project-a"` 和 `projectKey="/project-b"` 调用 `abortTurn()`。两次调用的记录均为：

```text
activeTurnRunId(shared-session)
activeTurnRunId(shared-session)
abort(shared-session, project-a-stop)
activeTurnRunId(shared-session)
activeTurnRunId(shared-session)
abort(shared-session, project-b-stop)
```

`InProcessGateway.abortTurn()` 与 `SessionRouter.abort()` 均只按 `sessionKey`/`runId` 判定和转发，额外的 `projectKey` 不进入 owner 选择。该 probe 直接确认当前生产实现的 scope 边界，但没有构造两个真实 project owner，因此不能宣称已复现跨项目误取消；X15 仍需先明确 abort 的 project-scope contract，再用同名 session/run 的多项目 Gateway/SDK 对照验收。本组未修改生产代码、测试或协议。

同一生产 `SessionRouter` 的 publication probe 进一步使用同一 `sessionKey="same-session"` 先以 `/project-a` 调用 `getOrCreate()`，再以 `/project-b` 调用。结果为 `sameHandle=true, creates=1, cached=1`；缓存 context 仍保留首次的 `projectKey="/project-a"`，shutdown 只 dispose 一次。该结果证明 Router 的 live identity 是 `sessionKey`，projectKey 不参与已发布 handle 的复用判定；它支持 X15/M21.c 的 scope contract 缺口，但 sessionKey 全局唯一是否为上层不变量仍未由本 probe 证明，不新增 E finding。

### 10-18 M17 bridge, Steer commit and turn callback recheck

源码按实际 EOF 阅读 `src/agent/modules/events/hostAgentEventBridge.ts:1–61`、`src/agent/modules/steer/HostSteerCommit.ts:1–58`、`SteerLifecycle.ts:1–32`、`applySteerMessages.ts:1–20`、`src/agent/modules/turn/hostTurnCallbacks.ts:1–130`。核对结果：event bridge 以单一 promise tail 保持事件顺序，模块交付失败被隔离且不改变 AgentLoop terminal；HostSteerCommit 按 itemId 复用进行中的提交、拒绝 payload conflict、冻结 durable message/receipt，只有持久确认后允许 apply；SteerLifecycle 在 before-request/before-complete 消费边界提交并在 completion 有新 steer 时返回 retry；turn callback 只暴露 advertised methods，并验证 canonical message、steer 数组、receipt identity 与 module failure code。

定向源码模式批次：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/modules/host-agent-event-bridge.spec.ts \
  tests/agent/modules/steer-commit.spec.ts \
  tests/agent/modules/D-dispatcher-drain.spec.ts \
  tests/agent/modules/C-review-boundaries.spec.ts \
  tests/agent/modules/sidecar-turn-composition.spec.ts \
  tests/agent/loop/loop-plugins.spec.ts \
  tests/agent/session/turn-steer-delivery.spec.ts \
  tests/agent/session/steer-terminal.spec.ts \
  tests/agent/loop/user-steer.spec.ts
```

TAP 结果为 `69 tests / 69 pass / 0 fail / 0 skipped`、exit 0。覆盖 event ordering/non-terminal failure isolation、Steer persistence-before-apply、duplicate/replay/conflict fencing、receipt and canonical-message immutability、handler module isolation、plugin stage ordering、consumer close/partial batch/terminal guidance and retry. 该批补充 M17/M09 的 local deterministic bridge contracts，不关闭 E-01 ordinary-error normalization、E-03 duplicate operation execution、E-18 EOF active owner drain、E-23 retention、E-11/E-12 production owner/projection，或 X10/X11/X12/X15 整体验收。

### 10-18 M21.b/X12 Gateway server transport helper recheck

源码按实际 EOF 阅读 `src/gateway/server/authToken.ts:1–40`、`websocket.ts:1–148`、`staticAssets.ts:1–28` 与 `protocol/version.ts:1`。认证 helper 从 resolved PilotHome 读取或生成 32-byte base64url token，并以目录 0700、文件 0600 写入；WebSocket helper 只接受 masked client frames，解码 text/ping/close，socket error/close 统一一次性触发 close handlers；静态文件 helper 将请求解析到 resolved root 并拒绝越界路径，缺失文件回退 index.html。它们不拥有 Gateway 业务 operation、sidecar pending calls 或 provider lease。

本轮实际重跑 `tests/gateway/capabilities.spec.ts`、`gateway-server-binding.spec.ts`、`gateway-ws-client-disconnect.spec.ts`、`protocol-version-sync.spec.ts`，结果为 `30 tests / 30 pass / 0 fail / 0 skipped`、exit 0。覆盖非 loopback 显式 opt-in/token、loopback token endpoint 隔离、认证/错误 token、pending request/stream disconnect 与 late observer、protocol-version parity 和 capability/delegation gating；仓库没有独立的 embedded endpoint 测试文件，已有 SDK embedded 证据另行登记。该证据只证明 HTTP/WebSocket/auth/embedded 边界；WebSocket close 不等同 active turn abort/drain，仍不关闭 E-07/E-18/E-23、E-12 live/durable projection 或 X12/X15 整体验收。

### 10-18 M21.b/c native storage, permission and dialog projection recheck

源码按实际 EOF 阅读 `NativeSessionStorageAdapter.ts:1–145`、`GatewayUserDialogBus.ts:1–252`、`GatewaySessionPermissionModeRegistry.ts:1–55`、`GatewaySessionPermissionRuleSetRegistry.ts:1–135`、`createGatewayPermissionHook.ts:1–229` 与 `GatewayHookExecutionProjection.ts:1–76`。Native storage adapter 冻结 Gateway 选择的 project/pilotHome，要求 absolute chat/transcript/tool/file-history/subagent paths 和完整 JsonlTranscriptWriter-compatible API；非 native provider 缺 catalog 时拒绝回退扫描。Dialog bus 按 session 保存 pending entries，lease claim/renew/expiry 与 response consume 分离，renderer change 只做 best-effort hint；session reject 会 deny/release pending。Permission mode 是 volatile state，rule-set registry 以 exact retain/pin 保持 dirty recreate 共享数组并在最后 release 清除；permission hook 对 policy deny、无 sink、timeout、abort、delivery error 均 fail-closed，并在 remember allow 后更新 live allow rules；hook projection 严格按 session 过滤且不暴露 stdout/stderr。

定向源码模式批次：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/gateway/gateway-session-permission-mode-registry.spec.ts \
  tests/gateway/gateway-session-permission-rule-set-registry.spec.ts \
  tests/gateway/hook-execution-projection.spec.ts \
  tests/gateway/permission-hook-lifecycle.spec.ts \
  tests/gateway/user-dialog-lease.spec.ts \
  tests/session/project-session-storage-provider.spec.ts
```

TAP 结果为 `26 tests / 26 pass / 0 fail / 0 skipped`、exit 0。覆盖 plan mode/base mode 迁移与清理、permission rule-set exact retain/pin/release、session-filtered hook projection、permission duplicate/timeout/abort/missing-sink/teardown、dialog lease renewal/expiry and hint isolation、provider-owned session storage/catalog selection and fail-closed fallback。local Gateway hook case 中 session-title provider 使用失效 URL，重试后按 provider_error 跳过标题生成；该情形不构成真实 provider 成功证据。该批只补 deterministic storage/permission/dialog ownership，不关闭 E-04/E-13/E-16、E-05/E-06/E-12、SDK entity 缺失或 X10/X11/X12/X13/X15 整体验收。

### 10-18 M21.b/c telemetry, active snapshot and projector recheck

在当前 dirty audit checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/gateway/gateway-agent-event-telemetry-observer.spec.ts \
  tests/gateway/gateway-turn-telemetry-context-resolver.spec.ts \
  tests/cli/local-gateway-tool-result-artifact-provider.spec.ts \
  tests/gateway/active-turn-snapshot.spec.ts \
  tests/gateway/gateway-agent-event-projector.spec.ts
```

结果为 `19 tests / 19 pass / 0 fail / 0 skipped`、exit 0。覆盖 Gateway telemetry observer 对 model/tool/permission/turn/subagent event 的映射、telemetry context attribution 与 always-on phase 派生、advisory tool-result artifact provider、active-turn snapshot 与 volatile replay 注入，以及 Gateway agent event projector 的 live/durable projection 边界；active snapshot 用例同时覆盖 interaction reconnect 与 permission control。该批只证明 observational/volatile projection contracts：telemetry 不拥有 lifecycle 或 terminal result，replay/artifact store 不提供 durable history 或成功持久化证明，因此不关闭 E-12 live/durable agreement、E-19–E-23 或 X12/X15 整体验收。未修改生产代码、测试、依赖、dist 或部署。

### 10-18 E-13 four native dialog kinds ack-failure probe

使用当前生产 `GatewayUserDialogChannel`、`GatewayUserDialogBus` 和 `InProcessGateway.respondUserDialog()` 做内存探针，未修改测试或生产文件。对 `input`、`select`、`confirm`、`form` 各建立一个公开 recovery-only store（`put/list/remove`），使 `list()` 读故障并令 `acknowledgeRecoveredUserDialog()` 抛出 `recovery ack unavailable`；随后提交合法答复并观察原生 channel Promise。

结果为 exit 0：四类均为 `status=pending`，而 `pendingAfterResponse=false`，四个 session 的 bus `pendingCount` 均为 `0`。这直接复现 `respondUserDialog()` 在 `consumeForResponse()` 后等待 ack、ack 抛错而未进入 `consumed.entry.resolve()` 的行为；channel 的 pending entry 已移除，后续重试找不到 owner，和既有 abort/300ms 生产工具探针一致。该批补足 E-13 的四种 dialog contract，不新增问题编号，也不关闭 E-13、X11 或 X10/X11/X12/X15 整体验收。

同一生产 channel 的 owner-lease 分支另行探针：`claimStoredOwner()` 返回 `false` 时，`persist()` 抛出 owner lease unavailable，原生 Promise 明确 `rejected`，bus pending count 为 `0`；但已写入的 Gateway journal 仍保留该 request。该结果与 ack-failure 的悬空 Promise 不同，暂按 recovery/lease 语义边界记录；E-13 关闭仍需证明保留记录可由另一 Gateway 安全恢复、不会重复暴露或留下无主记录。

随后执行现有 dialog/recovery 正常合同批次：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/gateway/user-dialog-journal.spec.ts \
  tests/gateway/file-user-dialog-store.spec.ts \
  tests/gateway/http-user-dialog-store.spec.ts \
  tests/gateway/user-dialog-lease.spec.ts \
  tests/gateway/durable-elicitation-audit.spec.ts \
  tests/gateway/elicitation-channel-lifecycle.spec.ts
```

结果为 `21 tests / 21 pass / 0 fail / 0 skipped`、exit 0。通过项覆盖 journal 正常保留/清理与 recovery tail、File/HTTP store 的 live answer handoff、renderer lease expiry/owner heartbeat、durable elicitation cancellation/crash-tail、channel deadline/delivery failure/reconnect 和 observer isolation。该批证明正常 recovery-only 与完整 live-store 合同，不覆盖 `respondUserDialog()` consume 后 ack 抛错的悬空 Promise；E-13、X11 及 X10/X11/X12/X15 整体状态不变。
### 10-18 E-23 terminal outcome retention matrix（exit0；不计入测试 case）

使用生产 `AgentLoopSidecarServer`、临时 `PassThrough` transport 和确定性 factory，分别执行 `completed`、`failed`、`cancelled`、`result_unknown` 四种终态；每项在收到 final event 后结束输入，再读取 server 私有 retention 状态。四项均只执行一次，cancelled 项由生产 cancel request 触发 `AbortSignal`，unknown 项由 `AgentLoopResultUnknownError` 触发协议 `result_unknown` terminal。

```text
completed:      requestOperations=1 abortControllers=0 streamConnections=0 streamDeliveryChains=1
failed:         requestOperations=1 abortControllers=0 streamConnections=0 streamDeliveryChains=1
cancelled:      requestOperations=1 abortControllers=0 streamConnections=0 streamDeliveryChains=1 aborted=true
result_unknown: requestOperations=1 abortControllers=0 streamConnections=0 streamDeliveryChains=1
```

四种终态的 replay stream 和 `ModuleOperationHost.operations` 记录也继续保留。该矩阵补足 E-23 关闭条件中 failed/cancelled/result_unknown 的终态分类；它不把终态 wire 正确发送误报为 retention 通过，也未使用真实 provider、非幂等工具或持久重启。
### 10-18 M21.c/X15 FileRunRegistry lifecycle-owner probe（exit0；不计入测试 case）

源码按实际 EOF 核对 `src/cli/createLocalGateway.ts:981–1011,1489–1497`、`src/cli/LocalGatewayBootResources.ts:1–155`、`src/cli/LocalGatewayLifecycleBundle.ts:1–105`、`src/gateway/run/RunRegistry.ts:54–310` 与 `src/gateway/client/InProcessGateway.ts:2002–2008`。`createLocalGateway()` 在本地 Gateway 内创建 `FileRunRegistry` 并把它注入 `InProcessGateway`；boot/lifecycle owned inventory 未登记该 registry，`LocalGatewayLifecycleBundle` 的 shutdown 也没有 registry close/fence，且 `FileRunRegistry` 没有 `dispose()`、close fence 或 mutation drain API。

同一生产对象的临时 probe 在 `local.dispose()` 完成后执行一次已接受 run 的 `append(turn_completed)`，结果为：

```json
{"hasDispose":false,"beforeState":"accepted","appendAfterGatewayDispose":"succeeded","afterState":"completed","afterRevision":2}
```

该结果确认 Gateway shutdown 返回并不阻止已持有 `FileRunRegistry` 的后续 mutation。当前代码没有声明 registry 是 Gateway-owned、process-owned 还是外部 durable owner，因此不能仅凭该行为新增 E finding；它登记为 M21.c/X15 的 lifecycle-owner closure gap。关闭需明确 owner、停止新 append 的 fence、在途 mutation drain 与 `markOrphansInterrupted()`/重启恢复边界，并用 local Gateway dispose、跨进程 handoff 和 shutdown 竞态对照证明。未修改生产代码、测试、依赖或产物。

### 10-18 四生命周期场景 focused rerun（35 pass / 0 fail / 1 skip；exit0）

在当前 authoritative checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/cli/session-sandbox-cancellation.spec.ts \
  tests/cli/model-provider-runtime-lifecycle.spec.ts \
  tests/cli/gateway-runtime-refresh-bundle.spec.ts \
  tests/cli/local-gateway-lifecycle-bundle.spec.ts \
  tests/gateway/session-router-lifecycle.spec.ts \
  tests/cli/project-session-runtime-bundle.spec.ts
```

结果为 `36 tests / 35 pass / 0 fail / 1 skipped`、exit 0。`session-sandbox-cancellation.spec.ts` 的 Linux/nsjail 取消场景因当前 Darwin 环境条件跳过；这不是通过。通过项覆盖：

- 启动缺失/失败：watcher 启动后 Gateway 构造失败回滚、项目 runtime 构造失败释放 execution world、候选 provider staging 失败回滚与失败清理继续；
- 正常完成/卸载：Gateway watcher/provider/session/router 顺序清理、重复 dispose、session close 等待 active handle、项目 runtime shutdown 等待 generation cleanup；
- 运行能力失败的局部边界：failed staging 保留已发布 generation，resource cleanup 失败后继续 Router state cleanup，旧 generation 的 session/stream lease 排空后再 dispose；
- 主动替换：dirty session recreation 发布 replacement 并排空旧 handle，plugin/MCP 和 provider generation replacement 保留旧 lease，reload 失败不替换已发布 runtime。

这些是 deterministic/local fixture 与注入 provider 证据；没有覆盖真实 provider 的 active disconnect/capability failure、Linux/nsjail cancellation、完整生产 Gateway 资源树或四场景联合验收。因此四生命周期和 X10/X11/X12/X15 仍保持 active / 未验收；已有 E-11、E-14、E-16、E-23 等反例不因本批通过项关闭。

### 10-18 运行断连/能力失败 focused rerun（62 pass / 0 fail / 0 skip；exit0）

在同一 authoritative checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/modules/llm-model-port.spec.ts \
  tests/gateway/gateway-ws-client-disconnect.spec.ts \
  tests/gateway/operation-deadline.spec.ts \
  tests/gateway/gateway-turn-completion-fence.spec.ts \
  tests/agent/loop/recovery-contract.spec.ts
```

结果为 `62 tests / 62 pass / 0 fail / 0 skipped`、exit 0。覆盖范围包括：模型流已产生 prefix 后 provider error 的保留与 canonical error 映射；未完成 host model stream 的 `close_stream`；Gateway timeout admission、deadline abort、timeout status persistence failure；WebSocket disconnect 的 existing/late observer；exact-run abort、stale run fencing、late terminal 隔离；AgentLoop 的 thrown model failure、provider error、cancel precedence、stop/finalization ordering。

这些断言证明了 module/Gateway/transport 的局部 active failure 和 disconnect contracts，但大部分使用 deterministic module/session fixtures，不是生产 Gateway 与真实 provider 的跨进程断连；`session-sandbox-cancellation.spec.ts` 的 Linux/nsjail 场景仍受 Darwin 条件 skip，远端既有 cancellation/unknown-effect FAIL 仍有效。因此该批不关闭 E-01/E-07/E-18/E-23，也不把“运行断连/能力失败”生命周期列标为通过。

### 10-18 M21.c/X13 SDK entity surface collection recheck（0 assertions；exit1）

当前 checkout 直接执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-timeout 120000 tests/tool/session-execution-entities.spec.ts
```

TAP 在收集阶段失败：`ERR_MODULE_NOT_FOUND: packages/sdk/src/entities.js`，测试结果为 `1 test / 0 pass / 1 fail / 0 skipped`，实体 SDK 的任何 assertion 都未执行。当前 `packages/sdk/src/entities.ts`、`packages/sdk/src/execution-entities.ts`、对应 `packages/sdk/dist` 文件以及 `packages/sdk/src/index.ts` export 均不存在。该结果是 M21.c/X13 public-surface implementation blocker，不是行为通过或新的 E 编号；RuntimeEntityStore/SessionExecutionTracking 的内部证据不能替代缺失的 SDK module、execution history、capability negotiation 与 WebSocket surface。

### 10-18 M19/M20 producer terminal-overflow probe（exit0；不计入测试 case）

使用生产 `RuntimeObservation`、`JsonlRuntimeTraceSink`（capacity=1）和 `queryRuntimeTrace()` 做临时探针：retain producer 后写入 `producer.started`、一条普通 diagnostic，再释放 producer，使 `producer.ended` 与普通记录在 sink 队列交错时发生 overflow。结果为：

```json
{"completeness":"incomplete","reconstructable":false,"reasons":["collector_loss","producer_end_missing:<producerId>","canonical_snapshot_missing","provider_log_reference_missing"],"records":["producer.started"]}
```

原始 JSONL 只保留 `producer.started` 和一条 `integrity` gap（范围 2–3），未伪造终态；查询明确报告 `producer_end_missing`。该 probe 证明 producer 终态丢失会 fail-closed，而不是静默 complete；它补强 E-10 的 watermark/flush 记账缺口，不关闭 E-10，也不新增 finding。未修改生产代码、测试、依赖或产物。

### 10-18 M19/M20 observation and M21.a session ownership rerun（60 pass / 0 fail / 0 skip；exit0）

在当前 checkout 使用源码 `tsx` 定向执行两组已有测试：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/runtime/trace-store.spec.ts \
  tests/agent/runtime/E-observation-review.spec.ts \
  tests/agent/runtime/runtime-observation.spec.ts \
  tests/agent/runtime/observation-transport.spec.ts \
  tests/agent/session/agent-loop-factory.spec.ts \
  tests/agent/session/agent-session-runtime-bundle.spec.ts \
  tests/agent/session/host-turn-finalization.spec.ts \
  tests/cli/project-session-factory.spec.ts
```

结果合计 `60 tests / 60 pass / 0 fail / 0 skipped`。其中 observation/trace 26 项覆盖 generator cleanup、producer retain/release、bounded overflow、malformed trace/context、identity conflict、reconstruction and selector boundaries；session/turn 34 项覆盖 injected loop execution、storage-backed handle cleanup、unknown/cancelled/single finalization、cleanup failure continuation、session runtime ownership and ProjectSessionFactory rollback。

这些结果是 deterministic/local owner evidence。它们证明注入资源和局部 runtime bundle 的清理合同，但不替代默认 `createAgentSession`/Gateway 装配反例：E-11 的生产 probe 仍显示 Gateway close 后 Session/TurnRunner/Loop disposer 未被 factory-owned handle 调用，迟到 title/metadata 仍可写；E-10/E-19–E-21 及 X10/X11/X13/X15 的跨边验收也不因本批通过关闭。

### 10-18 M09/M17 HookRuntime 与 sidecar narrow rerun（31 pass / 0 fail / 0 skipped；exit0）

在当前 authoritative checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/extension/callback-hook-executor.spec.ts \
  tests/agent/modules/sidecar.spec.ts \
  tests/agent/modules/stream-replay-store.spec.ts
```

结果为 `31 tests / 31 pass / 0 fail / 0 skipped`、exit 0。覆盖 callback registration replacement、in-flight callback drain、HookRuntime draining、AsyncHookRegistry completion/cancel、session-aware hook event isolation、sidecar host-call round-trip、result_unknown/cancel/deadline/duplicate fencing、pending module-call abort、stream resume/replay binding、cursor/expiry 与终态 replay retention 的局部合同。

这些是 deterministic/local unit evidence。它们不覆盖生产 `SessionInteractionBundle` 中共享 `HookExecutionEventBus` 的子 runtime dispose（E-08）、取消后 `HookRuntime` 继续接纳未开始 callback（E-09）、`HookRuntime.dispose()` 与在途 async declaration 的竞态（E-22），也不检查 sidecar `operations`/`requestOperations`/`streamDeliveryChains` 在正常终态后的 owner 清理（E-23）。因此 M09/M17、X10/X12 仍为 partial/未验收，既有 E-08/E-09/E-22/E-23 保持 open；未修改生产代码、测试、依赖或产物。

### 10-18 M17 operation/dispatcher/ledger composition rerun（41 pass / 0 fail / 0 skipped；exit0）

在当前 authoritative checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/modules/module-protocol.spec.ts \
  tests/agent/modules/D-dispatcher-drain.spec.ts \
  tests/agent/modules/invocation-accounting.spec.ts \
  tests/agent/modules/session-operation-ledger.spec.ts \
  tests/agent/modules/sidecar-turn-composition.spec.ts \
  tests/agent/modules/ports-adapter.spec.ts
```

结果为 `41 tests / 41 pass / 0 fail / 0 skipped`、exit 0。覆盖 protocol v2 validation、`ModuleOperationHost` 单终态/序列缺口/result_unknown reconciliation、dispatcher close/dispose 排空 provider cleanup、model accounting repeated settlement、session ledger durable restore/recovery、sidecar turn composition、capability/port narrowing 和 injected AgentLoop execution。

这些是 deterministic/local adapter 与 session-ledger evidence；不能替代生产 sidecar 的 duplicate handler admission、accepted-send failure cleanup、EOF 到 active owner/pending call drain 或 terminal owner-map retention。因此 E-03/E-07/E-18/E-23 以及 X12 整体验收继续保持 open；未修改生产代码、测试、依赖或产物。

同批独立执行 `tests/tool/session-execution-entities.spec.ts`，收集阶段以 `ERR_MODULE_NOT_FOUND: packages/sdk/src/entities.js` 退出，TAP 为 `1 test / 0 pass / 1 fail / 0 skipped`，实体 assertion 数为 0。当前仍不存在 `packages/sdk/src/entities.ts`、`execution-entities.ts`、对应 `packages/sdk/dist` 文件及 `packages/sdk/src/index.ts` exports；该结果继续确认 M21.c/X13 SDK entity public-surface blocker，不新增 E 编号，也不把内部 `RuntimeEntityStore`/`SessionExecutionTracking` 证据升级为 SDK acceptance。

### 10-18 M09 executor cancellation policy recheck（16 pass / 0 fail / 0 skipped；exit0）

在当前 authoritative checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/extension/callback-hook-executor.spec.ts \
  tests/extension/command-hook-executor.spec.ts \
  tests/gateway/permission-hook-lifecycle.spec.ts \
  tests/extension/hook-execution-projection.spec.ts
```

结果为 `16 tests / 16 pass / 0 fail / 0 skipped`、exit 0。通过项覆盖 callback/async registry drain、command outcome/timeout、permission timeout/abort/session teardown 与 hook projection 的局部合同。另以生产四类 executor 和同一已 abort `AbortSignal` 做临时 in-memory 对照，输出为：

```json
{"command":"cancelled","http":"non_blocking_error","agent":"success","prompt":"success"}
```

其中 HTTP 的 fetch rejection 被映射为 `non_blocking_error`；Agent/Prompt runner 在收到已 abort signal 后仍成功返回，因此 executor 保留 `success`；Command 明确映射为 `cancelled`。这是已开始副作用的 executor policy 差异，不新增 E 编号，也不把 abort 信号本身解释为副作用已撤销。它补充 E-09 的关闭条件：统一 caller/projection 语义仍需明确，并与“取消后不再接纳未开始 serial hook”分开验证；生产共享 bus 截断（E-08）、late async declaration（E-22）和真实 provider/跨进程取消仍未验收。未修改生产代码、测试、依赖或产物。

### 10-18 M19/M20 observation and trace source rerun（28 pass / 0 fail / 0 skipped；exit0）

在当前 authoritative checkout 使用源码 `tsx` 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/runtime/runtime-observation.spec.ts \
  tests/agent/runtime/trace-store.spec.ts \
  tests/agent/runtime/E-observation-review.spec.ts \
  tests/agent/runtime/observation-transport.spec.ts \
  tests/agent/runtime/runtime-subprocess.spec.ts
```

结果为 `28 tests / 28 pass / 0 fail / 0 skipped`、exit 0。覆盖 generator finally cleanup、child/remote producer end and loss、invocation append ordering、malformed observation、correlation/snapshot mode、identity/conflict、Context revision/provider-log joins、producer bounded buffer、pending flush 不阻塞 Loop、workspace-aware selectors、disabled storage、CLI 查询与 built stdio/TCP subprocess 的 provider-attempt/receipt/Context 关联。

这批是 observation/query 的 deterministic 与既有 built subprocess 局部证据；不覆盖 E-10 已复现的 flush 等待期间新增 overflow range 丢失、并发 flush 重复 integrity 行、全 producer overflow 的 ended watermark 记账，不覆盖 E-19 省略 workspace 的跨 workspace 合并，也不能替代 E-20/E-21 generic entity scope/completeness 或缺失的 SDK entity public surface。X13、M19/M20 仍为 partial/未验收；未修改生产代码、测试、依赖或产物。

同批独立执行 `tests/tool/session-execution-entities.spec.ts` 仍在收集阶段以 `ERR_MODULE_NOT_FOUND: packages/sdk/src/entities.js` 失败，TAP 为 `1 test / 0 pass / 1 fail / 0 skipped`，实体 assertion 为 0；该既有 M21.c/X13 blocker 保持，不新增 E 编号。

### 10-18 M21.c/X15 RunRegistry and SDK transport current rerun（9/12 RunRegistry pass；121/121 SDK pass）

当前 checkout 定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 1 --test-timeout 120000 \
  tests/gateway/run-registry.spec.ts
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  packages/sdk/test/transport.test.ts
```

`tests/gateway/run-registry.spec.ts` 结果为 `12 tests / 9 pass / 3 fail / 0 skipped`。通过项覆盖 FileRunRegistry accepted/ordered events/conflict、同 run 并发 accept、late terminal abort fence、Gateway accepted-run replay without double execution、trailing delivery failure 后保留 committed host result、registry append/accept failure 的 `result_unknown` 收口，以及独立 observer paging。3 个失败均为跨进程 worker 前置：`run-registry-process-worker.js`/ready marker 超时和 `run-registry-restart-worker.js` 缺失；没有把它们计为跨进程 acceptance，也没有新增 E 编号。

`packages/sdk/test/transport.test.ts` 结果为 `121 tests / 121 pass / 0 fail / 0 skipped`，覆盖 SDK/transport hello、认证、重试、乱序响应、stream sequence gap、duplicate final、close fencing、embedded endpoint、正常 durable result 分页、Gateway facade、dialog/permission/MCP/session controls 与 abort admission。该绿色结果只证明正常 public transport/control contracts；不覆盖 E-05 projectKey 丢失、E-06 文件/分页缺序 fail-closed、E-12 live/durable failed/aborted 投影不一致、缺失 entity SDK source 或真实跨项目 X15 scope。未修改生产代码、测试、依赖或产物。

### 10-18 M09/M17/M19-M21 omitted-entry source coverage and composition rerun（24 pass / 0 fail / 0 skipped）

本轮补读当前 authoritative checkout 中此前覆盖表未逐文件列出的入口：

- M09 hook executors：`AgentHookExecutor.ts` 53 行、`CallbackHookExecutor.ts` 157 行、`CommandHookExecutor.ts` 68 行、`HttpHookExecutor.ts` 60 行、`PromptHookExecutor.ts` 53 行；分别核对 `execute`、callback registration/unregister/dispose、command timeout/outcome、HTTP headers/fetch、prompt evaluator 边界。
- M09 async/output：`AsyncHookRegistry.ts` 170 行的 register/list/describe/complete/cancel/collect/remove/clear/dispose，`parseHookOutput.ts` 113 行的 first-line JSON、specific output、permission/decision 解析与 primitive guards。
- M21.b interaction/control：`GatewayInteractionCoordinator.ts` 145 行、`GatewayManualCompactionCoordinator.ts` 84 行、`GatewayTurnReplacementCoordinator.ts` 294 行、`GatewayElicitationBus.ts` 172 行，核对 reconnect/disconnect、pending rejection、compaction、transcript reservation/claim/finalize、exact registration 和 dispose。
- M17/M21.a runtime composition：`AgentLoopRuntimeFactory.ts` 30 行、`AgentRuntimeConfig.ts` 94 行、`AgentRuntimeDependencies.ts` 258 行、`createSidecarAgentTurnCapabilities.ts` 243 行，核对 dependency/type boundary、capability construction、context/lifecycle port adapters。
- M19/M20 context/checkpoint/interaction：`CommitReceipt.ts` 95 行、`ContextStore.ts` 185 行、`loopContext.ts` 187 行、`ToolCheckpointState.ts` 8 行、`hostToolCheckpoint.ts` 73 行、`seedStateProjection.ts` 116 行、`deterministicElicitationAnswerer.ts` 23 行、`durableElicitationChannel.ts` 68 行，核对 commit unknown、projection validation、seed/read/write state 与 durable interaction adapter。

源码定向执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/extension/callback-hook-executor.spec.ts \
  tests/extension/command-hook-executor.spec.ts \
  tests/extension/hook-execution-projection.spec.ts \
  tests/extension/prompt-hook-executor.spec.ts \
  tests/gateway/elicitation-channel-lifecycle.spec.ts \
  tests/gateway/gateway-interaction-coordinator.spec.ts \
  tests/gateway/gateway-turn-replacement-coordinator.spec.ts \
  tests/agent/modules/checkpoint.spec.ts \
  tests/agent/modules/interaction.spec.ts
```

TAP 结果为 `24 tests / 24 pass / 0 fail / 0 skipped`、exit 0。该批证明 deterministic/local executor、interaction、checkpoint 和 coordinator 组合边界；它不关闭 E-02/E-08/E-09/E-22 的生产 hook 生命周期反例，不关闭 E-04/E-13 的 Gateway release/ack 反例，不证明默认 Session/TurnRunner/Loop disposer（E-11）、sidecar EOF/retention（E-18/E-23）、实体 SDK 缺失或 X10/X11/X12/X13/X15 的跨进程/真实 provider 验收。未修改生产代码、测试、依赖或产物。

### 10-18 M17/X11 commit、Context 与终态合同补读（93 pass / 0 fail / 0 skipped）

本轮源码模式执行：

```sh
pnpm exec node --import tsx --test --test-force-exit --test-concurrency 2 --test-timeout 120000 \
  tests/agent/runtime/A-commit-owner.spec.ts \
  tests/agent/runtime/commit-candidate-isolation.spec.ts \
  tests/agent/runtime/context-store.spec.ts \
  tests/agent/modules/B-model-contract.spec.ts \
  tests/agent/modules/C-port-contract.spec.ts \
  tests/agent/modules/C-review-boundaries.spec.ts \
  tests/agent/session/D-host-unknown-admission.spec.ts \
  tests/agent/session/host-turn-finalization.spec.ts \
  tests/agent/loop/recovery-contract.spec.ts
```

TAP 结果为 `93 tests / 93 pass / 0 fail / 0 skipped`、exit 0。通过项覆盖 commit receipt owner scope、pending candidate 隔离、Context revision/reservation 与 tool-call/result 配对、模型/工具/权限端口 identity、uncertain capability unknown、SessionStart/Setup/End failure precedence、cancelled/unknown/close single finalization、failed persistence 不发布 confirmed completion，以及 recovery repair 优先级和有界重试。

该批是 deterministic/local commit、Context、port 和 finalization evidence：它增强 X11/M17 的局部合同，但不关闭 E-01 普通 sidecar 错误归一化、E-03 duplicate handler、E-12 live/durable 投影不一致，也不证明真实 provider、跨进程 Gateway/SDK 或 X11/X15 整体验收。未修改生产代码、测试、依赖或产物。

### 10-19 storage dispose / persistence subscription 独立探针与 A-DISPOSE-001 对照

当前 authoritative checkout HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，Node `v22.23.3`。本批先逐行读取 storage/runtime/persistence/checkpoint/writer 的函数和 finally，范围已登记 coverage.md；未运行共享构建、安装、测试写入或 A probe。下列内存 provider 探针直接调用生产 storage/runtime/writer，原运行以 `node --import tsx --input-type=module -e` 传入相同脚本；可从仓库根以 stdin 等价复跑，无文件写入：

```sh
node --import tsx --input-type=module <<'JS'
import assert from "node:assert/strict";
import { createAgentProjectSessionStorage } from "./src/session/storage/ProjectSessionStorage.ts";
const durable = [];
let flushes = 0, checkpoints = 0;
const storage = createAgentProjectSessionStorage({
  projectRoot: process.cwd(), pilotHome: "/tmp/e-readonly-storage-owner", sessionId: "e-storage-detach",
  storageProvider: { create() { return {
    persistence: {
      async append(entry) { durable.push(structuredClone(entry)); },
      async load() { return { entries: structuredClone(durable), diagnostics: [] }; },
      async flush() { flushes++; },
    },
    projectionCheckpointStore: { async load() { return undefined; }, async save() { checkpoints++; } },
  }; } },
});
await storage.transcript.recordSessionMetadata("e-storage-detach", "before", { title: "before dispose" });
await storage.dispose();
await storage.dispose();
const bindingsAfterDispose = {
  persistence: storage.persistenceBinding.active, checkpoint: storage.projectionCheckpointBinding.active,
};
await storage.transcript.recordSessionMetadata("e-storage-detach", "after", { aiTitle: "late title" });
const runtime = await storage.events.read();
assert.equal(durable.length, 1);
assert.equal(runtime.entries.length, 2);
assert.equal(runtime.entries[1].sequence, runtime.entries[0].sequence + 1);
assert.equal(runtime.entries[1].parentEntryId, runtime.entries[0].entryId);
assert.deepEqual(bindingsAfterDispose, { persistence: false, checkpoint: false });
let projectionRejected = false;
try { storage.projections.snapshot(); } catch { projectionRejected = true; }
assert.equal(projectionRejected, true);
await storage.transcript.close();
await storage.transcript.recordSessionMetadata("e-storage-detach", "closed", { aiTitle: "closed no-op" });
assert.equal((await storage.events.read()).entries.length, 2);
console.log(JSON.stringify({ bindingsAfterDispose, durableEntries: durable.length,
  runtimeEntries: runtime.entries.length, lateMetadata: runtime.entries[1].metadata,
  sequenceAndParentPreserved: true, projectionRejected,
  appendAfterWriterClose: "no new entry (outside commit scope)", flushes, checkpoints,
  backend: "in-memory injected persistence; no filesystem writes" }));
JS
```

实际输出（exit 0；probe 不计测试 case）：

```json
{"bindingsAfterDispose":{"persistence":false,"checkpoint":false},"durableEntries":1,"runtimeEntries":2,"lateMetadata":{"aiTitle":"late title"},"sequenceAndParentPreserved":true,"projectionRejected":true,"appendAfterWriterClose":"no new entry (outside commit scope)","flushes":2,"checkpoints":1,"backend":"in-memory injected persistence; no filesystem writes"}
```

生产链为 storage `flush:349–352` 等 events/checkpoint，然后 `dispose:353–364` 拆 subscription/projection；persistence binding 只是 `SessionRuntime.subscribe` 的 append+flush 回调。runtime dispose subscription `98–102` 不禁止 `commit:143–169`，writer `close:212–216` 则需另外调用。checkpoint save 错误被 writeTail catch 隔离，不把 cache flush/dispose 成功当持久 cache 必然保存。此 probe 无在途 filesystem IO、真实 provider、Gateway delete/replacement 或父子 owner；它只补充 E-11 的 memory-only late-append 分支，不新增 finding，也不关闭 UNI/X。

只读 A 对照：读取 [A evidence 10-19 正式工厂四案](../A/evidence.md#2026-10-19-formal-factory-title-disposal-and-in-flight-save)、`A/title-factory-disposal.mjs:1–151` 与 `A/artifacts/title-factory-disposal/run-VoXcGj/{provenance,verification}.json` 及四个 `report.json`。provenance HEAD 与当前相同、Node22.23.3；stored verification 记录 pass/cases=4/sourceStatusUnchanged，但 E 没有执行该 verifier，也没有把同 HEAD 当 dirty source 内容相同的证明。

| A 已存 case | title signal | late metadata | 显式 unlink 后文件 | E 使用方式 |
| --- | --- | --- | --- | --- |
| session-native | aborted | 0 | absent | direct Session disposer 对照，非 Handle/Gateway 通过 |
| handle-native | 未 abort | 1，内存 | absent | 与 E storage detach probe 一致 |
| handle-transcript | 未 abort | 1 | recreated | 无 storage 时显式 JSONL writer 仍活跃；非默认 Gateway 删除结果 |
| handle-native-inflight | 未 abort | 1，内存 | absent | gate 在 save 入口，不是 filesystem syscall；不证明真实非合作 provider 排空 |

A reports 均保留原 success、modelCalls=1 和 sidecarsGone；这些事实不证明 title owner 已关闭。A-DISPOSE-001 与 E-11 交叉引用但不合并历史台账，不继承 4/4 为 E 通过。Gateway delete（`createLocalGateway:1128–1146` 的 router.close→delete storage）、Router replacement（`SessionRouter:130–168` 的 previousDisposed）、continuable child（`SubagentSessionHost:199–242` 同一 factory）已只读复核，完整 production 动态联合证据仍缺；one-shot 的自有 finally 也不能由父 Session 结论推断。

本批另补齐 `tests/cli/model-provider-runtime-lifecycle.spec.ts:1–965` 全文，明确 20 个测试的 fake provider/MCP/world、无 turn lease 案和正常/异步故障断言。本批未执行该套件；未把现有 provider drain 对照升级为 Session/TurnRunner/Loop/title teardown。八项 unknown 业务失败、worker 构建前置、实体 SDK 缺失、Linux LIFE/cgroup 失败及其他门禁全部保留。

后续同轮静态补读：`SessionEventLogValidation.ts:1–126` 与 `SessionDomainValidation.ts:1–694` 均全文读取。metadata 不属于 domain entry，turn.closed 只拦 domain event，解释了 E 的 late metadata 为何仍可提交；sequence validator 仅要求递增、不检查连续 seq/上一条 parent，因此本轮 probe 的连续 parent 是实际观测，不是全局 validator 不变量。没有基于此新增 finding或关闭 domain/owner 合同。

`tests/cli/local-gateway-agent-loop-deployment.spec.ts:1–777` 按四个不超过 200 行的片段完整读取，补齐此前只读关键段的缺口。五案分别为 host model/tool TCP、one-shot delegation、TCP child abort、stdio child abort 和 controlled TCP reconnect；reconnect 案显式注入 sidecar loop，不能与前四案 default factory 视作同一覆盖。父子取消案断言 child signal=1、terminal=cancelled 和 no completed tool result，但没有 close 后 writer/title/Loop disposer 或 retention assertions；本批不运行五案、不累计历史5/5，也不关闭 X11/X12/X15 或 E-11/E-18/E-23。

`tests/agent/e2e/run-real-compaction.ts:1–472` 已按三段全文补读，替代此前只读 1–205 的状态。脚本 opt-in 后读取实际模型配置与 repo 内容，seed 临时 native transcript，执行两次 session.submit 并检查 summary 调用、boundary、token budget 和 replay，然后写临时 report；显式 shutdown 仅为 router，没有 Handle/session/storage disposer 断言。该静态结果说明它可针对压缩连续性补证，不能拿它补 E-11 所有权、Gateway delete/replacement、四场景或 X15 的剩余门禁。本批未执行该真实 provider 脚本。

`tests/composition/real-staffdeck-seven-slot-e2e.spec.ts:1–2011` 已补齐全文阅读。分段 1–200/201–400/401–600/601–800/801–1000/1001–1200/1201–1400/1401–1588/1589–1774/1775–1895/1896–2011；合并输出在 967 附近与 1001–1200 曾截断，已额外以 951–1075/1076–1200 clean 重读，不将截断输出当覆盖。函数/分支范围见 coverage.md。

该测试第一案用真实 StaffDeck Knowledge/SOP 进程，但其余 slot 是 HTTP fixture（context compaction 为合成 summary）；第二案默认使用 deterministic native model。第二案 real-model 分支在 620–697 做两次知识更新前后查询后 return，后续 SOP 完成、自动压缩/restart、manual compaction 与 disabled-module 案只在 deterministic 分支。Gateway 重建是同一 Node process 内的 dispose/new instance，port cleanup 是本地 set 的计算值，不证明业务 owner/pending-call/Loop/title 全释放。没有据此将任何历史 seven-slot PASS 继承为 E PASS；本轮仅静态阅读，没有启动 Python/StaffDeck、调用模型或写 E 外工件。formal-approval/citation fixture 传递函数仍需按本组实际覆盖单独核对。

文档检查时遇到继承的 Node preload 路径 `/Users/a1/.openclaw/proxy-preload.mjs` 缺失，导致离线检查在启动阶段退出，未执行任何文档断言。仅对该离线检查使用 `env -u NODE_OPTIONS node ...` 后通过：E 目录仍四份 Markdown、E-01–E-23 连续、无尾随空白/冲突标记/不配对 fenced code blocks、README 八项 unknown 业务失败及 worker 构建前置均保留；没有修改环境配置，不将启动错误计为产品 failure 或通过。

## 10-19 E 独立 Router/native-storage 四分支补证

前一 goal turn 取得动态结果而被中断，尚未落文档；该轮分类为 progress（生成新的三路径 owner 反例和直接 Session 对照），不是 verified wait。所有命令已返回 exit 0、没有待观察的 exec handle。本轮复核 branch/HEAD 仍 `standalone_alpha1_clean_1009` / `44440c9fd23eacc73d0826e662f746bd28da5aa1`，goal active，未重新执行同一 probe。

使用生产 factory、native storage/runtime/writer、Router 和 InProcessGateway；选中 `agentLoopFactory` 返回 synthetic Loop，title provider 只等待手动 gate。persistence/checkpoint 为内存 provider，不调用模型、不写 transcript/cache/临时脚本、不启动服务；`TSX_DISABLE_CACHE=1` 禁用 loader cache，`env -u NODE_OPTIONS` 仅避开既有缺失 preload。下面是实际执行脚本（仓库根、Node 22.23.3、exit 0），不计测试 case：

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { createAgentSessionWithStorage } from './src/agent/session/createAgentSession.ts';
import { createAgentProjectSessionStorage } from './src/session/storage/ProjectSessionStorage.ts';
import { SessionRouter } from './src/gateway/SessionRouter.ts';
import { InProcessGateway } from './src/gateway/client/InProcessGateway.ts';
import { ToolRegistry } from './src/tool/registry/ToolRegistry.ts';
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise(done => setImmediate(done));
const reports = [];
for (const action of ['gateway-close', 'router-shutdown', 'router-replace', 'direct-session-control']) {
  const generations = [];
  const make = () => {
    const number = generations.length + 1, title = deferred(), durable = [];
    const row = { number, title, durable, writerCloses: 0, loopDisposes: 0, storageDisposes: 0, signal: undefined, scope: undefined };
    const storage = createAgentProjectSessionStorage({ projectRoot: process.cwd(), pilotHome: '/tmp/e-router-owner-memory', sessionId: 'e-router-title',
      storageProvider: { create: () => ({ persistence: { async append(entry) { durable.push(structuredClone(entry)); }, async load() { return { entries: structuredClone(durable), diagnostics: [] }; }, async flush() {} }, projectionCheckpointStore: { async load() {}, async save() {} } }) } });
    const originalClose = storage.transcript.close.bind(storage.transcript), originalDispose = storage.dispose.bind(storage);
    storage.transcript.close = async () => { row.writerCloses++; await originalClose(); };
    storage.dispose = async () => { row.storageDisposes++; await originalDispose(); };
    const created = createAgentSessionWithStorage({ sessionId: 'e-router-title', storage, collectFileArtifacts: false,
      config: { cwd: process.cwd(), provider: 'fixture', model: 'fixture', permissionMode: 'default' },
      dependencies: { router: {}, tools: { registry: new ToolRegistry() }, ports: { model: { async prepare({request}) { return {request, provider:'fixture', model:'fixture'}; }, async *stream() { throw new Error('fixture loop must not call model'); } } } },
      sessionTitleProvider: { providerId: 'E-gated-title', async generate(input) { row.signal = input.signal; return title.promise; } },
      agentLoopFactory: () => ({ snapshotFileState: () => ({}), async *run(input) { const result = { type: 'success', sessionId: input.turn.sessionId, turnId: input.turn.turnId, stopReason: 'completed', usage: {}, permissionDenials: [], turns: 1, startedAt: 'now', completedAt: 'now' }; yield { type: 'turn_completed', sessionId: result.sessionId, turnId: result.turnId, result }; return { result, messages: input.turn.messages }; }, async dispose() { row.loopDisposes++; } }),
      __configure({scope}) { row.scope = scope; },
    });
    Object.assign(row, { created, storage }); generations.push(row); return created.handle;
  };
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: make, recreateSession: make });
  const gateway = new InProcessGateway(router);
  try {
    const context = { sessionKey: 'e-router-title', channelKey: 'test', projectKey: process.cwd() };
    const old = await router.getOrCreate(context);
    const events = [];
    for await (const event of old.submit({type:'text',text:'title owner probe'}, {turnId:'old-turn'})) events.push(event);
    assert.equal(events.find(event => event.type === 'turn_completed')?.result.type, 'success');
    const row = generations[0]; assert.ok(row.signal);
    const beforeRuntime = (await row.storage.events.read()).entries.length;
    if (action === 'gateway-close') await gateway.closeSession({sessionKey:context.sessionKey});
    if (action === 'router-shutdown') await router.shutdown();
    if (action === 'router-replace') { router.markSessionDirty(context.sessionKey); const replacement = await router.getOrCreate(context); assert.notEqual(replacement, old); assert.equal(replacement.state, 'active'); }
    if (action === 'direct-session-control') await old.session.dispose();
    const beforeRelease = { handle: old.state, scope: row.scope.state, titleAborted: row.signal.aborted, writerCloses: row.writerCloses, loopDisposes: row.loopDisposes, storageDisposes: row.storageDisposes, persistenceActive: row.storage.persistenceBinding.active };
    row.title.resolve('late old generation title');
    for (let i=0; i<5; i++) await tick();
    const entries = (await row.storage.events.read()).entries;
    const lateMetadata = entries.filter(entry => entry.type === 'session_metadata' && entry.metadata.aiTitle === 'late old generation title').length;
    const durableLateMetadata = row.durable.filter(entry => entry.type === 'session_metadata' && entry.metadata.aiTitle === 'late old generation title').length;
    const replacementEntries = generations[1] ? (await generations[1].storage.events.read()).entries.length : null;
    const control = action === 'direct-session-control';
    assert.equal(beforeRelease.titleAborted, control); assert.equal(beforeRelease.writerCloses, control ? 1 : 0); assert.equal(beforeRelease.loopDisposes, control ? 1 : 0);
    assert.equal(lateMetadata, control ? 0 : 1); assert.equal(durableLateMetadata, 0); assert.equal(entries.length - beforeRuntime, control ? 0 : 1);
    if (!control) { assert.equal(beforeRelease.handle, 'disposed'); assert.equal(beforeRelease.persistenceActive, false); }
    if (action === 'router-replace') assert.equal(replacementEntries, 0);
    reports.push({action, beforeRelease, lateMetadata, durableLateMetadata, replacementEntries});
  } finally {
    for (const row of generations) row.title.resolve(null);
    await router.shutdown(); gateway.dispose();
    for (const row of generations) { await row.created.session.dispose(); await row.created.handle.dispose(); await row.storage.dispose(); }
  }
}
console.log(JSON.stringify({backend:'in-memory injected persistence; no filesystem writes; synthetic loop; no provider calls', reports}));
JS
```

实际输出（SQLite ExperimentalWarning 不影响断言/退出）：

```json
{"backend":"in-memory injected persistence; no filesystem writes; synthetic loop; no provider calls","reports":[{"action":"gateway-close","beforeRelease":{"handle":"disposed","scope":"disposed","titleAborted":false,"writerCloses":0,"loopDisposes":0,"storageDisposes":1,"persistenceActive":false},"lateMetadata":1,"durableLateMetadata":0,"replacementEntries":null},{"action":"router-shutdown","beforeRelease":{"handle":"disposed","scope":"disposed","titleAborted":false,"writerCloses":0,"loopDisposes":0,"storageDisposes":1,"persistenceActive":false},"lateMetadata":1,"durableLateMetadata":0,"replacementEntries":null},{"action":"router-replace","beforeRelease":{"handle":"disposed","scope":"disposed","titleAborted":false,"writerCloses":0,"loopDisposes":0,"storageDisposes":1,"persistenceActive":false},"lateMetadata":1,"durableLateMetadata":0,"replacementEntries":0},{"action":"direct-session-control","beforeRelease":{"handle":"active","scope":"active","titleAborted":true,"writerCloses":1,"loopDisposes":1,"storageDisposes":0,"persistenceActive":true},"lateMetadata":0,"durableLateMetadata":0,"replacementEntries":null}]}
```

解释：Router replacement 确实等待 previousDisposed，但该 Promise 只覆盖 factory 注册的 disposer；没有因等待它而补上 Session/TurnRunner owner。三路径相同反例扩展 E-11，不新增 finding。replacement 使用独立内存 backend，新的 runtime=0 仅为本案隔离对照，不能外推共享持久路径旧/新 writer 竞争安全。直接 Session 对照只说明 title fence/writer/Loop 那一侧有效，handle/scope/storage 仍需 caller 释放；finally 已显式补释放所有生成对象。未执行正式 createLocalGateway delete、磁盘 unlink、跨进程 sidecar/provider 或父子链，完整 X15/四场景保持未验收。

### Fixture 与 Public-Host 传递函数静态补读

`formal-approval-fixture.ts:1–287`、`citation-lifecycle-observation.ts:1–17` 已逐函数全文读取，未 import/执行。前者 module-load patch 更换全局 readFileSync，cleanup 只删本 profile key，不恢复函数；服务 teardown 等 child exit/关闭连接，所 attach LocalGateway 仍由 caller 释放。routingModel 默认只替换 planner，realRouting 必须 delegate。后者只认精确 stale citation 404，不吞掉其他错误；没有把函数体中的 PASS log 当本轮运行结果。

实际依赖补读 `publicHostHttpTransport.ts:1–72`、`publicHostWire.ts:1–35`、`nativeApprovalSessionResolver.ts:1–115`、`nativeHostCapabilityProvider.ts:1–280`、`publicHostRuntimeAdapter.ts:1–191`。正式 `createLocalGateway.ts:1504–1534` 使用 runtime adapter，native provider 只是另一个实现，不因有更大 supported list 就当正式能力。HTTP 层将 request abort/response close 传给 provider 并等待 pipeline，但 transport/adapter 本身无 generation lease/disposer；选中 active model/text parser 等 Port 的真正 owner、替换与 stream drain 尚须继续核对。admission resolver 的唯一项目/原始 metadata/只读 SQLite 和 formal auth 路径仅静态覆盖，没有数据库/StaffDeck 请求结果。行范围及函数分段见 coverage.md，本批不执行具外部副作用的 fixture。

## 10-19 E-24 未启动 Model Stream Lease 与真实 HTTP Close

新增静态实际覆盖：`activeRuntimeModelPorts.ts:1–161`、`activeRuntimeTextParsing.ts:1–66`、`nativeSopAuthority.ts:1–34`、`ModelInvocationProviderRegistry.ts:1–316`、`ProjectModelRuntimeBundle.ts:1–71`；`ProjectRuntimeRegistry.ts:390–452,1330–1381` 和 `createLocalGateway.ts:932–977` 只按所列 owner 范围计入。三份相关测试体 160/35/16 行已读未执行。原先 E-01–E-23 为历史批次，本轮新增 E-24 后为连续 24 项 confirmed/open，不改历史测试计数。

问题时序：registry.stream 在 generator 之外 acquire，generator finally 才 release；active model adapter 创建 response.body 时已 acquire，HTTP transport 随后才消费。三个内存对照分支实际命令如下（Node 22.23.3，exit 0；第三方 provider 仅本地 fixture；无网络/文件 IO）：

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { ModelInvocationProviderRegistry, createModelRuntimeFromProviderRegistry } from './src/model/providers/ModelInvocationProviderRegistry.ts';
import { parseModelConfig } from './src/model/config/parseModelConfig.ts';
import { createActiveRuntimeModelPorts } from './src/composition/activeRuntimeModelPorts.ts';
import { createRuntimeHostCapabilityProvider } from './src/composition/publicHostRuntimeAdapter.ts';
import { handlePublicHostHttpRequest } from './src/composition/publicHostHttpTransport.ts';
const config = parseModelConfig({providers:{p:{protocol:'openai',url:'https://fixture.invalid/v1',apiKey:'fixture',models:{m:{}}}}});
const reports=[];
for (const action of ['return-before-first-next','http-close-before-pipeline','started-stream-control']) {
 const registry=new ModelInvocationProviderRegistry(); let enters=0,disposes=0,signal,held;
 const acquire=registry.acquire.bind(registry); registry.acquire=(id)=>{const lease=acquire(id); held=lease; return lease;};
 registry.register({providerId:'p',async *stream(_request,options){enters++;signal=options?.signal;yield {type:'text_delta',text:'fixture'};},async complete(){throw new Error('unused');},getCapabilities:()=>config.providers.p.models.m.capabilities,getMultimodal:()=>({input:['text']}),getProviderProtocol:()=> 'openai',getProviderBaseUrl:()=>undefined,dispose(){disposes++;}});
 const ports=createActiveRuntimeModelPorts({config,model:createModelRuntimeFromProviderRegistry(registry),catalog:async()=>({items:[{id:'p/m',provider:'p',model:'m',available:true}]})});
 const provider=createRuntimeHostCapabilityProvider({profile:{id:'fixture'},model:ports,tools:{},skills:{},context:{forTool(){throw new Error('unused');}}});
 const principal={pilotDeckUserId:'owner',tenantId:'tenant',actorUserId:'actor',agentId:'agent'};
 const input={requestId:'r',modelId:'p/m',request:{provider:'p',model:'m',messages:[{role:'user',content:[{type:'text',text:'hello'}]}]}};
 let responseClosed=false;
 try {
  if(action==='http-close-before-pipeline'){
   const req=Readable.from([Buffer.from(JSON.stringify({principal,operation:'model_stream',input}))]);req.url='/api/module-host/call';req.method='POST';req.headers={authorization:'Bearer fixture'};
   const res=new EventEmitter();res.headersSent=false;res.destroyed=false;res.setHeader=()=>{};res.writeHead=()=>{throw new Error('unexpected JSON response');};res.end=()=>{};res.destroy=()=>{res.destroyed=true;};res.flushHeaders=()=>{res.headersSent=true;responseClosed=true;res.emit('close');throw new Error('injected response close before pipeline');};
   assert.equal(await handlePublicHostHttpRequest(req,res,{token:'fixture',resolve:()=>provider}),true);
  } else {
   const response=await provider.call('model_stream',input,{principal});assert.equal(response.status,200);
   const iterator=response.body[Symbol.asyncIterator]();
   if(action==='started-stream-control') await iterator.next();
   await iterator.return();
  }
  let settled=false;const pending=registry.dispose().then(()=>{settled=true;});
  await new Promise(done=>setTimeout(done,50));
  const observed={action,providerEntered:enters,providerDisposes:disposes,disposeSettledWithin50ms:settled,responseClosed,providerSignalObserved:signal!==undefined};
  assert.equal(settled,action==='started-stream-control');assert.equal(enters,action==='started-stream-control'?1:0);
  reports.push(observed);
  held?.release();await pending;
 } finally {held?.release();await registry.dispose();}
}
console.log(JSON.stringify({backend:'in-memory production adapter/transport/provider registry; synthetic response-close injection; no network or files',reports}));
JS
```

实际输出：

```json
{"backend":"in-memory production adapter/transport/provider registry; synthetic response-close injection; no network or files","reports":[{"action":"return-before-first-next","providerEntered":0,"providerDisposes":0,"disposeSettledWithin50ms":false,"responseClosed":false,"providerSignalObserved":false},{"action":"http-close-before-pipeline","providerEntered":0,"providerDisposes":0,"disposeSettledWithin50ms":false,"responseClosed":true,"providerSignalObserved":false},{"action":"started-stream-control","providerEntered":1,"providerDisposes":1,"disposeSettledWithin50ms":true,"responseClosed":false,"providerSignalObserved":false}]}
```

为避免用合成 response 替代真实 transport，另执行独立 localhost HTTP 断连探针。gate 包裹 provider.call 的返回时序；底层 selected adapter/registry stream 不替换。客户端完整 POST 后，待 body 已创建再 destroy；等待真实服务端 close 确认 signal.aborted 后放行 response。provider acquire wrapper 只捕获原 lease 供最终解除等待，所有 acquire/release 原实现保留。命令 exit 0、服务端/客户端已关闭：

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {once} from 'node:events';
import {ModelInvocationProviderRegistry,createModelRuntimeFromProviderRegistry} from './src/model/providers/ModelInvocationProviderRegistry.ts';
import {parseModelConfig} from './src/model/config/parseModelConfig.ts';
import {createActiveRuntimeModelPorts} from './src/composition/activeRuntimeModelPorts.ts';
import {createRuntimeHostCapabilityProvider} from './src/composition/publicHostRuntimeAdapter.ts';
import {handlePublicHostHttpRequest} from './src/composition/publicHostHttpTransport.ts';
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const entered=deferred(),release=deferred(),closed=deferred(),handled=deferred();
const config=parseModelConfig({providers:{p:{protocol:'openai',url:'https://fixture.invalid/v1',apiKey:'fixture',models:{m:{}}}}});
const registry=new ModelInvocationProviderRegistry();let held,providerEntered=0,providerDisposes=0,passedSignal;
const acquire=registry.acquire.bind(registry);registry.acquire=id=>{const lease=acquire(id);held=lease;return lease;};
registry.register({providerId:'p',async *stream(){providerEntered++;yield {type:'text_delta',text:'fixture'};},async complete(){throw new Error('unused');},getCapabilities:()=>config.providers.p.models.m.capabilities,getMultimodal:()=>({input:['text']}),getProviderProtocol:()=> 'openai',getProviderBaseUrl:()=>undefined,dispose(){providerDisposes++;}});
const ports=createActiveRuntimeModelPorts({config,model:createModelRuntimeFromProviderRegistry(registry),catalog:async()=>({items:[{id:'p/m',provider:'p',model:'m',available:true}]})});
const selected=createRuntimeHostCapabilityProvider({profile:{id:'fixture'},model:ports,tools:{},skills:{},context:{forTool(){throw new Error('unused');}}});
const gated={operations:selected.operations,async call(...args){const response=await selected.call(...args);passedSignal=args[2].signal;entered.resolve();await release.promise;return response;}};
const server=createServer(async(req,res)=>{res.once('close',()=>closed.resolve());try{await handlePublicHostHttpRequest(req,res,{token:'fixture',resolve:()=>gated});}finally{handled.resolve();}});
let client;
try{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const body=JSON.stringify({principal:{pilotDeckUserId:'owner',tenantId:'tenant',actorUserId:'actor',agentId:'agent'},operation:'model_stream',input:{requestId:'r',modelId:'p/m',request:{provider:'p',model:'m',messages:[{role:'user',content:[{type:'text',text:'hello'}]}]}}});
 client=request({hostname:'127.0.0.1',port:server.address().port,path:'/api/module-host/call',method:'POST',headers:{authorization:'Bearer fixture','content-type':'application/json','content-length':Buffer.byteLength(body)}});client.on('error',()=>{});client.end(body);
 await entered.promise;client.destroy();await closed.promise;assert.equal(passedSignal.aborted,true);
 release.resolve();await handled.promise;
 let settled=false;const draining=registry.dispose().then(()=>{settled=true;});await new Promise(done=>setTimeout(done,50));
 const report={transport:'real localhost HTTP client disconnect after model_stream response created, before provider.call returns',signalAborted:passedSignal.aborted,providerEntered,providerDisposes,disposeSettledWithin50ms:settled};
 assert.equal(providerEntered,0);assert.equal(providerDisposes,0);assert.equal(settled,false);
 held.release();await draining;assert.equal(providerDisposes,1);
 console.log(JSON.stringify({...report,manualLeaseReleaseUnblocks:true,externalProviderCalls:0,filesystemWrites:0}));
}finally{release.resolve();client?.destroy();held?.release();await registry.dispose();server.closeAllConnections();await new Promise(done=>server.close(done));}
JS
```

实际输出：

```json
{"transport":"real localhost HTTP client disconnect after model_stream response created, before provider.call returns","signalAborted":true,"providerEntered":0,"providerDisposes":0,"disposeSettledWithin50ms":false,"manualLeaseReleaseUnblocks":true,"externalProviderCalls":0,"filesystemWrites":0}
```

50ms 是受控观察窗口，不是永久等待测量；等待依赖由 activeLeases/whenDrained 代码与原 lease 手动 release 后确实 dispose 的对照支持。尚未有正式整台 LocalGateway reload/shutdown、真实 provider 或部署验收。本例不是 provider 忽略取消，provider body 从未执行；M21 public-host 消费者与 M12 provider registry 必须共同声明未启动 iterator 的关闭/lease责任，并保留原 generation 绑定。A/B/D 当前 issue 文本定向检索未见同触发点，历史统一 AR 台账仍缺；沿新 E-24 记录共同关闭条件，不宣称跨组去重完成，也不从源码 probe 升级四场景/UNI/X 为 PASS。

本批收尾验证：`git diff --check` exit 0；另以 `env -u NODE_OPTIONS node --input-type=module` 直接读四份 untracked Markdown，确认目录恰四文件、E-01–E-24 headings 唯一且连续、每份包含 E-24、无尾随空白/冲突标记/不配对 code fences、README 保留八项 unknown 业务失败与单列 worker 前置、active/未验收状态，全部断言 exit 0。实际 EOF 以 wc 校正 provider registry 316、model bundle 71、三份测试 160/35/16 行后再登记，未把超 EOF 区间当覆盖。git status 与批初相同路径/状态清单，既有 staged 源码/测试及 unstaged lockfile 保留；本组只用 apply_patch 编辑 E 四份文档，未构建/安装/提交/部署。所有探针和检查均已终止，无待观察 exec session；goal 保持 active，不调用 complete/blocked。

## 10-19 E-11 父子 Continuable 与 One-Shot 独立对照

上一轮 E-24 已落四文档，分类为 progress；本轮再次实查 HEAD 为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`、goal active。两个新命令均 Node 22.23.3、exit 0，无临时脚本、磁盘 backend、网络模型或真实 sidecar。相应 factory/manager/host/scope/Port 按 coverage.md 逐函数范围重读，未重跑原绿色 suites。

### Continuable 父关闭、在跑子取消与 Disposer 计数

下列 probe 使用 production GatewaySubagentRuntimeBundle、SessionSubagentContinuationBundle、SubagentContinuationManager、SubagentSessionHost、createAgentSessionWithStorage、native storage/runtime/writer。只有 backend/Loop 为 fixture；childConfigurator 捕获实际 child handle/storage 后仍委托 production attach。parentDependencies 传实际 parent scope，child scoped composition 与 parent exact registry identity 均走生产代码：

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {GatewaySubagentRuntimeBundle} from './src/cli/GatewaySubagentRuntimeBundle.ts';
import {SessionSubagentContinuationBundle} from './src/cli/SessionSubagentContinuationBundle.ts';
import {createAgentSessionWithStorage} from './src/agent/session/createAgentSession.ts';
import {createAgentProjectSessionStorage} from './src/session/storage/ProjectSessionStorage.ts';
import {getSubagentDefinition} from './src/agent/sub/builtinSubagentTypes.ts';
import {ToolRegistry} from './src/tool/registry/ToolRegistry.ts';
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const entered=deferred();let childSignal,childHandle,parent;const rows=[];
const bundle=new GatewaySubagentRuntimeBundle();const consumer=new SessionSubagentContinuationBundle({runtime:bundle.continuations});
const backend={create(input){const durable=[];return {persistence:{async append(entry){durable.push(structuredClone(entry));},async load(){return {entries:structuredClone(durable),diagnostics:[]};},async flush(){}},projectionCheckpointStore:{async load(){},async save(){}}};}};
const projectStorage={projectRoot:process.cwd(),pilotHome:'/tmp/e-parent-child-memory',storageProvider:backend};
const config={cwd:process.cwd(),provider:'fixture',model:'fixture',permissionMode:'default',permissionContext:{mode:'default',cwd:process.cwd(),additionalWorkingDirectories:[],canPrompt:false,bypassAvailable:false,rules:{allow:[],deny:[],ask:[]}}};
const dependencies={router:{},tools:{registry:new ToolRegistry()}};
function capture(input){const row={id:input.handle.sessionId,handle:input.handle,scope:input.scope,storage:input.storage,storageDisposes:0,writerCloses:0,loopDisposes:0};rows.push(row);const close=input.storage.transcript.close.bind(input.storage.transcript),dispose=input.storage.dispose.bind(input.storage);input.storage.transcript.close=async()=>{row.writerCloses++;await close();};input.storage.dispose=async()=>{row.storageDisposes++;await dispose();};return row;}
const loopFactory=()=>{let id;return {snapshotFileState:()=>({}),async *run(input){id=input.turn.sessionId;childSignal=input.execution.abortSignal;entered.resolve();if(!childSignal.aborted)await new Promise(done=>childSignal.addEventListener('abort',done,{once:true}));const result={type:'aborted',sessionId:id,turnId:input.turn.turnId,stopReason:'aborted_streaming',usage:{},permissionDenials:[],turns:1,startedAt:'now',completedAt:'now'};yield {type:'turn_completed',sessionId:id,turnId:input.turn.turnId,result};return {result,messages:input.turn.messages};},async dispose(){const row=rows.find(row=>row.id===(id??'parent'));if(row)row.loopDisposes++;}};};
bundle.host.setChildConfigurator(input=>{capture(input);childHandle=input.handle;return consumer.attach(input);});
try{
 const storage=createAgentProjectSessionStorage({...projectStorage,sessionId:'parent'});
 parent=createAgentSessionWithStorage({sessionId:'parent',storage,config,dependencies,agentLoopFactory:loopFactory,collectFileArtifacts:false,__configure(input){capture(input);return consumer.attach({...input,projectStorage,agentLoopFactory:loopFactory,collectFileArtifacts:false});}});
 bundle.agents.register('parent',parent.handle);
 const admission=await bundle.manager.start({provider:bundle.continuations.provider,label:'child drain',childSessionId:'child',parent:parent.handle,definition:getSubagentDefinition('explore'),parentConfig:config,parentDependencies:{...dependencies,scope:rows[0].scope},input:{type:'text',text:'wait for parent cancellation'}});
 await entered.promise;assert.equal(bundle.manager.size,1);
 await parent.handle.dispose('E-parent-close');
 const report={admitted:admission.childSessionId,childSignalAborted:childSignal.aborted,managerSize:bundle.manager.size,rows:rows.map(row=>({id:row.id,handle:row.handle.state,scope:row.scope.state,storageDisposes:row.storageDisposes,writerCloses:row.writerCloses,loopDisposes:row.loopDisposes,persistenceActive:row.storage.persistenceBinding.active}))};
 assert.equal(childSignal.aborted,true);assert.equal(bundle.manager.size,0);assert.equal(childHandle.state,'disposed');
 for(const row of report.rows){assert.equal(row.handle,'disposed');assert.equal(row.scope,'disposed');assert.equal(row.storageDisposes,1);assert.equal(row.writerCloses,0);assert.equal(row.loopDisposes,0);assert.equal(row.persistenceActive,false);}
 console.log(JSON.stringify({backend:'in-memory persistence; production continuation manager/host/factories; synthetic abort-cooperative loop; no external model/files',...report}));
}finally{parent?.handle.abort('cleanup');childHandle?.abort('cleanup');await bundle.dispose();for(const row of rows){await row.handle.session.dispose();await row.handle.dispose();await row.storage.dispose();}await parent?.session.dispose();}
JS
```

实际输出（exit 0，SQLite ExperimentalWarning 仅诊断）：

```json
{"backend":"in-memory persistence; production continuation manager/host/factories; synthetic abort-cooperative loop; no external model/files","admitted":"child","childSignalAborted":true,"managerSize":0,"rows":[{"id":"parent","handle":"disposed","scope":"disposed","storageDisposes":1,"writerCloses":0,"loopDisposes":0,"persistenceActive":false},{"id":"child","handle":"disposed","scope":"disposed","storageDisposes":1,"writerCloses":0,"loopDisposes":0,"persistenceActive":false}]}
```

该结果说明 child-first cancellation/handle drain 有生产组合实证，同时父子仍遗漏 Session/TurnRunner 的 writer/Loop disposer。parent Loop 本案仅构造未执行，child Loop 实际开始并收到取消；不能把父计数0写成父 active-turn drain 反例。finally 手动 Session.dispose 补清理，不计产品释放成功。保留 E-11 编号，不新增 finding，不以 manager.size0、scope disposed 或 storage binding inactive 关闭资源树验收。

### One-Shot 成功、执行抛错与父取消对照

下列独立 probe 穿过生产 one-shot Port→fallback sidecar provider→SubAgentSession.runSidecar，但 Loop 为 injected synthetic runtime，无真实子进程；sidechain 为借用的内存 writer，dispose 由 one-shot Port 唯一调用。执行分支三态直接比较顺序，不从前例推断：

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {createOneShotSubagentPort} from './src/agent/sub/OneShotSubagentPort.ts';
import {InMemoryTranscriptWriter} from './src/session/transcript/InMemoryTranscriptWriter.ts';
import {ToolRegistry} from './src/tool/registry/ToolRegistry.ts';
const reports=[];
for(const mode of ['success','execution-throw','parent-abort']){
 const calls=[];let signal;const writer=new InMemoryTranscriptWriter();const controller=new AbortController();let entered;const started=new Promise(done=>{entered=done;});
 const config={cwd:process.cwd(),provider:'fixture',model:'fixture',permissionMode:'default',permissionContext:{mode:'default',cwd:process.cwd(),additionalWorkingDirectories:[],canPrompt:false,bypassAvailable:false,rules:{allow:[],deny:[],ask:[]}}};
 const sidechain={recordSessionEvent:writer.recordSessionEvent.bind(writer),recordAcceptedInput:writer.recordAcceptedInput.bind(writer),recordDurableMessage:writer.recordDurableMessage.bind(writer),recordTurnResult:writer.recordTurnResult.bind(writer),async dispose(){calls.push('sidechain.dispose');}};
 const dependencies={router:{},tools:{registry:new ToolRegistry()},subagentTranscript:{subagentTranscriptResolver:()=>sidechain,async recordSubagentStarted(){calls.push('parent.started');},async recordSubagentCompleted(input){calls.push(`parent.completed:${input.errored}`);}},agentLoopFactory:()=>({snapshotFileState:()=>({}),async *run(input){calls.push('loop.run');signal=input.execution.abortSignal;entered();if(mode==='execution-throw')throw new Error('injected loop failure');if(mode==='parent-abort'&&!signal.aborted)await new Promise(done=>signal.addEventListener('abort',done,{once:true}));const result={type:mode==='parent-abort'?'aborted':'success',sessionId:input.turn.sessionId,turnId:input.turn.turnId,stopReason:mode==='parent-abort'?'aborted_streaming':'completed',usage:{},permissionDenials:[],turns:1,startedAt:'now',completedAt:'now'};return {result,messages:[...input.turn.messages,{role:'assistant',content:[{type:'text',text:'one-shot completed'}]}]};},async dispose(){calls.push('loop.dispose');}})};
 const port=createOneShotSubagentPort({config,dependencies});const api=port.createForkApi({sessionId:'parent',turnId:'parent-turn'});
 const pending=api.fork({definitionId:'explore',directive:'one-shot ownership',subagentId:`child-${mode}`,toolCallId:'call',abortSignal:controller.signal,timeoutMs:10000});
 const outcome=pending.then(value=>({status:'fulfilled',value}),error=>({status:'rejected',message:error.message}));
 await started;if(mode==='parent-abort')controller.abort('E-parent-abort');const result=await outcome;
 assert.equal(result.status,mode==='success'?'fulfilled':'rejected');assert.equal(calls.filter(c=>c==='loop.dispose').length,1);assert.equal(calls.filter(c=>c==='sidechain.dispose').length,1);
 assert.ok(calls.indexOf('loop.dispose')<calls.indexOf('sidechain.dispose'));assert.ok(calls.indexOf('sidechain.dispose')<calls.findIndex(c=>c.startsWith('parent.completed:')));
 reports.push({mode,status:result.status,signalAborted:signal.aborted,calls,childTurnResults:writer.entries.filter(e=>e.type==='turn_result').map(e=>e.result.type)});
}
console.log(JSON.stringify({backend:'production one-shot port/provider/session; synthetic loop and in-memory borrowed sidechain; no external model/files',reports}));
JS
```

实际输出（exit 0，SQLite ExperimentalWarning 仅诊断）：

```json
{"backend":"production one-shot port/provider/session; synthetic loop and in-memory borrowed sidechain; no external model/files","reports":[{"mode":"success","status":"fulfilled","signalAborted":false,"calls":["parent.started","loop.run","loop.dispose","sidechain.dispose","parent.completed:false"],"childTurnResults":["success"]},{"mode":"execution-throw","status":"rejected","signalAborted":false,"calls":["parent.started","loop.run","loop.dispose","sidechain.dispose","parent.completed:true"],"childTurnResults":[]},{"mode":"parent-abort","status":"rejected","signalAborted":true,"calls":["parent.started","loop.run","loop.dispose","sidechain.dispose","parent.completed:true"],"childTurnResults":["aborted"]}]}
```

one-shot 三态证明所测路径均调用 Loop disposer 和 sidechain owner，success/abort 的 child terminal 分别保存；throw 分支没有 child turn result，不能将父 errored completion 说成 child terminal 已持久化。是否应以明确 failed/unknown 表达直接 throw，需要结合该 provider 的结果契约另审，当前不为这一个计数追加 finding。该 probe 不含 MCP 实例、observer/background launcher、非合作 provider 或真实磁盘 drain；不能关闭 E-16、完整四场景或 X11/X12/X15，也不把 continuable factory 缺口外推到此独立 finally。

正式 Gateway delete 本轮只读 `createLocalGateway:1128–1146`：router.close 后另建 storage、delete transcript/backups/artifacts/subagentsDir；未有完整动态结果。没有在四文档之外写删 fixture 文件，也未用自定义 delete callback 代替正式删除路径。本轮仍有 manager/Port 的 UNI 与 X 依赖可推进，因此 goal 保持 active，不标 complete/blocked。

删除依赖补读 `NativeSessionStorageAdapter.ts:1–145` 与 `ProjectSessionDataPlane.ts:1–122` 全文；`ProjectRuntimeRegistry.ts:507–519,840–882` 定向阅读。前者是 native layout/writer contract，data-plane 没有 delete Port；persistent delete 的 cold storage 没有 finally dispose，而 ephemeral delete 先 dispose 再删 root，差异作为 E-11 caller-side 待证线索，不新增 confirmed leak。没有用已有 storage/catalog 套件的历史通过数填补删除验收。

本轮收尾：`git diff --check` exit 0，另对 untracked E 四文档直接 Node 校验，确认目录仍恰四文件、24 个问题标题连续唯一、无尾随空白/冲突标记/不配对 fence，父子与 one-shot 原输出/脚本齐备，README 保留 active/未验收、八项 unknown 业务失败和独立 worker 前置，exit 0。wc 已核对 host289/manager762/composition227/consumer83/Gateway bundle100，符号行号已按 rg 结果校正。git status 路径/状态清单与本轮开始一致；本组仅编辑四份 E 文档，未修改源码/测试/依赖/dist，未运行构建、安装、提交、部署。两个新 probe 均已退出，全部内存 fixture 释放、无后台 exec handle；goal 继续 active，E-01–E-24 仍 confirmed/open，不把新局部对照当完整四场景或 UNI/X 验收。

## 10-19 E-08 Active Gateway Projection 与 Attach Rollback

当前 authoritative checkout/HEAD 不变。此次不复跑绿色套件；通过实际 SessionInteractionBundle、AgentRuntimeScope、GatewaySessionLiveProjectionBundle 和 HookRuntime/生命周期 executor 补 active observer 窗口。ShellPort 和 fetch 为受控内存 gate，没有文件、真实 shell、外部 HTTP/model 或 WebSocket/SDK Query。生产选中路径 ProjectSessionRuntimeBundle:669–679 同样将 lifecycle 交投影，并以 includeHookEvents 选择 native/SDK mapper。

原 scope-dispose 证据的限定：AgentRuntimeScope:201–209 在卸载开始主动停止 live bus admission，scope registry state 此时仍可能 active。因此整体卸载后无 Gateway 尾部事件不单独构成 active consumer 丢事件；本次分别释放子 runtime exact owned effect，保持 scope 与 liveBus active，才隔离共享 HookExecutionEventBus 的生命周期责任。该 effect 是 attach 经生产 scope.own 注册的返回句柄；本 probe 捕获句柄以控制时序，不宣称主机提供对应的独立卸载公开命令。

首次 harness 尝试在同一个 scope 同时 attach native 和 SDK 两个投影 bundle，两个订阅向同一 live bus 重复 publish，相应每个 projection 被调用两次，control assertion exit 1。该装配与生产每 session 单 bundle 不同，不能把重复输出认作产品新 finding。随后改为每 scope 只安装一种 format，以下完整脚本八场景 exit 0；两次命令只在内存运行，未编辑源文件。

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { AgentRuntimeScope } from './src/agent/scope/AgentRuntimeScope.ts';
import { SessionInteractionBundle } from './src/cli/SessionInteractionBundle.ts';
import { GatewaySessionLiveProjectionBundle } from './src/gateway/GatewaySessionLiveProjectionBundle.ts';
import { resolveInteractionProfile } from './src/interaction/InteractionProfile.ts';
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
for (const format of ['agent_status', 'sdk']) {
 for (const mode of ['control', 'config-first', 'file-first', 'scope-dispose']) {
  const mainEntered = deferred(), mainRelease = deferred();
  const configEntered = deferred(), fileEntered = deferred(), childrenRelease = deferred();
  let configHandler, shellCalls = 0;
  const scope = AgentRuntimeScope.createRoot({});
  const bundle = new SessionInteractionBundle({
    sessionKey: 'e08', projectRoot: '/virtual', profile: resolveInteractionProfile('disabled'),
    canPrompt: false, permissionRules: [],
    hookSettings: { SessionStart: [{ hooks: [{ type: 'command', command: 'synthetic-main' }] }] },
    shell: { async execute() {
      shellCalls++; mainEntered.resolve(); await mainRelease.promise;
      return { exitCode: 0, stdout: '{}', stderr: '', timedOut: false, durationMs: 0 };
    } },
    sdkHooks: { url: 'https://unused.invalid/hooks', events: { ConfigChange: [{}], FileChanged: [{}] } },
    networkFetch: async url => {
      const event = new URL(url).searchParams.get('event');
      (event === 'ConfigChange' ? configEntered : fileEntered).resolve();
      await childrenRelease.promise;
      return new Response('{}', { status: 200 });
    },
    gateway: {
      emit: () => true,
      registerConfigChangeHandler(handler) { configHandler = handler; return () => { configHandler = undefined; }; },
    },
  });
  const observed = [], projected = [];
  const observer = bundle.lifecycle.subscribeHookExecutionEvents(e => observed.push(e.hookEvent + ':' + e.type));
  new GatewaySessionLiveProjectionBundle({
    scope, sessionKey: 'e08', hookExecutionEvents: bundle.lifecycle, hookEventFormat: format,
    backgroundTaskCompletionEvents: { subscribeCompletionEvents() { return { active: true, dispose() {} }; } },
    emit(event) { projected.push(event); return true; },
  }).attach();
  const owned = [];
  bundle.attach({ own(dispose) { const effect = scope.own(dispose); owned.push(effect); return effect; } });
  assert.equal(owned.length, 3);
  const dispatch = () => bundle.lifecycle.dispatch({
    event: 'SessionStart', baseInput: { sessionId: 'e08', transcriptPath: '', cwd: '/virtual' }, payload: {},
  });
  const main = dispatch(); await mainEntered.promise;
  configHandler({ changedPaths: [], changeClasses: [] });
  const file = bundle.fileUpdateNotifier.didSave({
    relativePath: 'a.txt', absolutePath: '/virtual/a.txt', root: '/virtual', previousContent: null, content: 'x',
  });
  await Promise.all([configEntered.promise, fileEntered.promise]);
  let disposing;
  if (mode === 'config-first') disposing = owned[1].dispose();
  if (mode === 'file-first') disposing = owned[2].dispose();
  if (mode === 'scope-dispose') disposing = scope.dispose();
  await new Promise(resolve => setImmediate(resolve));
  const beforeRelease = { scope: scope.state, liveBus: scope.liveEvents.state, observerActive: observer.active };
  mainRelease.resolve(); childrenRelease.resolve();
  const mainResult = await main;
  await file;
  if (disposing) await disposing;
  await new Promise(resolve => setImmediate(resolve));
  let secondResult;
  if (mode !== 'scope-dispose') secondResult = await dispatch();
  const mainProjection = projected
    .filter(e => (e.detail?.hookEvent ?? e.hookEvent) === 'SessionStart')
    .map(e => format === 'sdk' ? e.type : e.event);
  const row = { format, mode, beforeRelease, mainResult: mainResult.events.map(e => e.type),
    secondResult: secondResult?.events.map(e => e.type), shellCalls, observed, mainProjection };
  assert.deepEqual(row.mainResult, ['started', 'response']);
  const started = format === 'sdk' ? 'hook_started' : 'hook_execution_started';
  const completed = format === 'sdk' ? 'hook_response' : 'hook_execution_completed';
  assert.deepEqual(mainProjection, mode === 'control' ? [started, completed, started, completed] : [started]);
  assert.equal(beforeRelease.observerActive, mode === 'control');
  if (mode === 'config-first' || mode === 'file-first') {
    assert.equal(beforeRelease.scope, 'active'); assert.equal(beforeRelease.liveBus, 'active');
    assert.deepEqual(row.secondResult, ['started', 'response']);
  }
  console.log(JSON.stringify(row));
  await bundle.lifecycle.dispose(); await scope.dispose();
 }
}
JS
```

Observed stdout（SQLite experimental warning 不作失败）：

```json
{"format":"agent_status","mode":"control","beforeRelease":{"scope":"active","liveBus":"active","observerActive":true},"mainResult":["started","response"],"secondResult":["started","response"],"shellCalls":2,"observed":["SessionStart:started","ConfigChange:started","FileChanged:started","SessionStart:response","ConfigChange:response","FileChanged:response","SessionStart:started","SessionStart:response"],"mainProjection":["hook_execution_started","hook_execution_completed","hook_execution_started","hook_execution_completed"]}
{"format":"agent_status","mode":"config-first","beforeRelease":{"scope":"active","liveBus":"active","observerActive":false},"mainResult":["started","response"],"secondResult":["started","response"],"shellCalls":2,"observed":["SessionStart:started","ConfigChange:started","FileChanged:started"],"mainProjection":["hook_execution_started"]}
{"format":"agent_status","mode":"file-first","beforeRelease":{"scope":"active","liveBus":"active","observerActive":false},"mainResult":["started","response"],"secondResult":["started","response"],"shellCalls":2,"observed":["SessionStart:started","ConfigChange:started","FileChanged:started"],"mainProjection":["hook_execution_started"]}
{"format":"agent_status","mode":"scope-dispose","beforeRelease":{"scope":"active","liveBus":"disposed","observerActive":false},"mainResult":["started","response"],"shellCalls":1,"observed":["SessionStart:started","ConfigChange:started","FileChanged:started"],"mainProjection":["hook_execution_started"]}
{"format":"sdk","mode":"control","beforeRelease":{"scope":"active","liveBus":"active","observerActive":true},"mainResult":["started","response"],"secondResult":["started","response"],"shellCalls":2,"observed":["SessionStart:started","ConfigChange:started","FileChanged:started","SessionStart:response","ConfigChange:response","FileChanged:response","SessionStart:started","SessionStart:response"],"mainProjection":["hook_started","hook_response","hook_started","hook_response"]}
{"format":"sdk","mode":"config-first","beforeRelease":{"scope":"active","liveBus":"active","observerActive":false},"mainResult":["started","response"],"secondResult":["started","response"],"shellCalls":2,"observed":["SessionStart:started","ConfigChange:started","FileChanged:started"],"mainProjection":["hook_started"]}
{"format":"sdk","mode":"file-first","beforeRelease":{"scope":"active","liveBus":"active","observerActive":false},"mainResult":["started","response"],"secondResult":["started","response"],"shellCalls":2,"observed":["SessionStart:started","ConfigChange:started","FileChanged:started"],"mainProjection":["hook_started"]}
{"format":"sdk","mode":"scope-dispose","beforeRelease":{"scope":"active","liveBus":"disposed","observerActive":false},"mainResult":["started","response"],"shellCalls":1,"observed":["SessionStart:started","ConfigChange:started","FileChanged:started"],"mainProjection":["hook_started"]}
```

独立 attach failure 窗口，显式模拟第二次 own 失败，exit 0：

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { AgentRuntimeScope } from './src/agent/scope/AgentRuntimeScope.ts';
import { SessionInteractionBundle } from './src/cli/SessionInteractionBundle.ts';
import { GatewaySessionLiveProjectionBundle } from './src/gateway/GatewaySessionLiveProjectionBundle.ts';
import { resolveInteractionProfile } from './src/interaction/InteractionProfile.ts';
const scope = AgentRuntimeScope.createRoot({});
let unregisters = 0, ownCalls = 0, shellCalls = 0;
const bundle = new SessionInteractionBundle({
  sessionKey: 'rollback', projectRoot: '/virtual', profile: resolveInteractionProfile('disabled'),
  canPrompt: false, permissionRules: [],
  hookSettings: { SessionStart: [{ hooks: [{ type: 'command', command: 'synthetic' }] }] },
  sdkHooks: { url: 'https://unused.invalid', events: { ConfigChange: [{}], FileChanged: [{}] } },
  networkFetch: async () => { throw new Error('unexpected fetch'); },
  shell: { async execute() {
    shellCalls++; return { exitCode: 0, stdout: '{}', stderr: '', timedOut: false, durationMs: 0 };
  } },
  gateway: { emit: () => true, registerConfigChangeHandler() { return () => { unregisters++; }; } },
});
const observed = [], projected = [];
const observer = bundle.lifecycle.subscribeHookExecutionEvents(e => observed.push(e.type));
new GatewaySessionLiveProjectionBundle({
  scope, sessionKey: 'rollback', hookExecutionEvents: bundle.lifecycle, hookEventFormat: 'sdk',
  backgroundTaskCompletionEvents: { subscribeCompletionEvents() { return { active: true, dispose() {} }; } },
  emit(e) { projected.push(e.type); return true; },
}).attach();
assert.throws(() => bundle.attach({ own(dispose) {
  if (++ownCalls === 2) throw new Error('injected ownership rejection');
  return scope.own(dispose);
} }), /injected ownership rejection/);
await new Promise(resolve => setImmediate(resolve));
const result = await bundle.lifecycle.dispatch({
  event: 'SessionStart', baseInput: { sessionId: 'rollback', transcriptPath: '', cwd: '/virtual' }, payload: {},
});
const row = { ownCalls, unregisters, scope: scope.state, liveBus: scope.liveEvents.state,
  observerActive: observer.active, shellCalls, result: result.events.map(e => e.type), observed, projected };
assert.deepEqual(row.result, ['started', 'response']);
assert.deepEqual(projected, []);
assert.equal(scope.liveEvents.state, 'active');
assert.equal(observer.active, false);
console.log(JSON.stringify(row));
await bundle.lifecycle.dispose(); await scope.dispose();
JS
```

```json
{"ownCalls":2,"unregisters":1,"scope":"active","liveBus":"active","observerActive":false,"shellCalls":1,"result":["started","response"],"observed":[],"projected":[]}
```

故障注入只证明 attach reverse rollback 会关闭主共享 observer，不把 active scope 的真实 own 实现说成可自发拒绝，也不证明正式 Session factory 回滚后继续复用已失败对象。两命令未开启真实服务器或执行源码测试，不计9 tests PASS，不关闭 E-08/E-09/E-22 或整体 X10/UNI。初次定向搜索 `src/cli/createAgentSession.ts` 返回不存在；以 rg --files 定位后才核对真实 factory，未把错误路径计作阅读。

### 正式 Async Factory 回滚反向对照

随后核对真实 `createAgentSession.ts:1–245`、runtime resources:265–334、scope bundle:1–134 与 Project composition:458–463,669–679。Project 传 ownedLifecycle=true；factory __configure 抛错后 catch 调 resources.dispose，async 入口等待该 rollback。新独立 probe 不改源码，正式 native storage 注入 memory persistence/checkpoint、选中 synthetic Loop（未 run），在 configure 中按生产先 live projection 后 interaction attach，第二 own 显式注入失败。命令 exit 0：

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { createAgentSessionWithStorageAsync } from './src/agent/session/createAgentSession.ts';
import { createAgentProjectSessionStorage } from './src/session/storage/ProjectSessionStorage.ts';
import { ToolRegistry } from './src/tool/registry/ToolRegistry.ts';
import { SessionInteractionBundle } from './src/cli/SessionInteractionBundle.ts';
import { GatewaySessionLiveProjectionBundle } from './src/gateway/GatewaySessionLiveProjectionBundle.ts';
import { resolveInteractionProfile } from './src/interaction/InteractionProfile.ts';
let context, ownCalls = 0, loopDisposes = 0, writerCloses = 0;
const storage = createAgentProjectSessionStorage({ projectRoot: process.cwd(), pilotHome: '/virtual/e08', sessionId: 'e08-factory',
  storageProvider: { create: () => ({ persistence: { async append() {}, async load() { return {entries:[],diagnostics:[]}; }, async flush() {} }, projectionCheckpointStore: { async load() {}, async save() {} } }) } });
const originalClose = storage.transcript.close.bind(storage.transcript);
storage.transcript.close = async () => { writerCloses++; await originalClose(); };
const bundle = new SessionInteractionBundle({
  sessionKey: 'e08-factory', projectRoot: process.cwd(), profile: resolveInteractionProfile('disabled'),
  canPrompt: false, permissionRules: [], hookSettings: {},
  shell: { async execute() { throw new Error('not run'); } },
  sdkHooks: {url:'https://unused.invalid',events:{ConfigChange:[{}],FileChanged:[{}]}},
  gateway: {emit:()=>true,registerConfigChangeHandler(){return ()=>{};}},
});
const projected = [];
let caught;
try {
  await createAgentSessionWithStorageAsync({ sessionId:'e08-factory',storage,
    config:{cwd:process.cwd(),provider:'fixture',model:'fixture',permissionMode:'default'},
    dependencies:{ router:{},tools:{registry:new ToolRegistry()},lifecycle:bundle.lifecycle,ownedLifecycle:true,
      ports:{model:{async prepare({request}){return {request,provider:'fixture',model:'fixture'};},async *stream(){throw new Error('not run');}}}},
    agentLoopFactory:()=>({async *run(){throw new Error('not run');},async dispose(){loopDisposes++;}}),
    __configure(input){
      context=input;
      new GatewaySessionLiveProjectionBundle({scope:input.scope,sessionKey:'e08-factory',hookExecutionEvents:bundle.lifecycle,
        hookEventFormat:'sdk',backgroundTaskCompletionEvents:{subscribeCompletionEvents(){return {active:true,dispose(){}};}},
        emit(event){projected.push(event);return true;}}).attach();
      bundle.attach({own(dispose){if(++ownCalls===2)throw new Error('injected configure own failure');return input.scope.own(dispose);}});
    },
  });
} catch(error){caught=error;}
assert.match(caught?.message ?? '',/injected configure own failure/);
let lateDispatch;
try { await bundle.lifecycle.dispatch({event:'SessionStart',baseInput:{sessionId:'e08-factory',transcriptPath:'',cwd:process.cwd()},payload:{}}); lateDispatch='fulfilled'; }
catch(error){lateDispatch=error.message;}
const row={error:caught.message,ownCalls,scope:context.scope.state,liveBus:context.scope.liveEvents.state,
  persistenceActive:storage.persistenceBinding.active,lateDispatch,handle:context.handle.state,loopDisposes,writerCloses,projected:projected.length};
assert.equal(row.scope,'disposed');assert.equal(row.liveBus,'disposed');assert.equal(row.persistenceActive,false);
assert.match(lateDispatch,/disposed/);assert.equal(loopDisposes,0);assert.equal(writerCloses,0);
console.log(JSON.stringify(row));
await context.session.dispose();await context.handle.dispose();await storage.dispose();
JS
```

```json
{"error":"injected configure own failure","ownCalls":2,"scope":"disposed","liveBus":"disposed","persistenceActive":false,"lateDispatch":"Cannot run hooks; hook runtime is disposed.","handle":"active","loopDisposes":0,"writerCloses":0,"projected":0}
```

该正式 factory 结果排除了由 standalone attach stub 推断失败会话继续运行；E-08 的 active exact-effect 反例仍单独成立，整体 scope teardown 不要求继续广播。未公布 handle 仍 active、Loop/writer 零释放与既有 E-11 初始化反例相同，补强该 finding而不新增。最后显式释放 captured Session/handle/storage，未让未发布实例残留；这是内存 fixture，没有磁盘、真实 provider、主机 reload/delete、SDK Query 或部署验收。三条成功 probe 均不计测试 PASS，之前 harness exit1 保留其原因。

## 10-19 X15/E-04/E-12 SDK 已知结果与交付尾部

本批HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，dirty路径/状态与上批相同，Node22.23.3。上批E-25新增反例和四文档为progress。本批先核对实际coverage:107，确认client.ts全文1–4019已完成，旧“SDK尚未封板”的摘要/历史段落不作为当前缺口；此次定向重读范围见coverage，不重跑旧121项测试。首次猜测tests/gateway/gateway-ws-connection.spec.ts不存在，不计test阅读。只读生产/测试/依赖，写入仍仅四文档。

代码时序：Query.next:1208–1221对首个result/error设置terminalSeen与finalResult，仍继续消费SessionEnd等尾部；stream.next抛错时catch:1224–1234对terminalSeen=true无条件写failed，result:1237–1248捕获iterator错误后返回被覆盖状态。WS:137–171逐事件先发final=false，正常完成才补final=true；tail异常由188–256写error response。SDK transport:250–263将对应stream fail；queue先drain values再抛保存error。该序列不涉及重复保存或业务重执行。

### 九场景公开 SDK 组合

实际命令exit0，transport为显式注入fixture；SDK Query/mapper/result是生产源码。没有服务器、Session/Transcript、文件或模型，单独不证明真实wire可达。成功/业务失败/unknown各配正常及两种尾部error，确认finalResult覆盖而非只抛iterator异常。

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {createQueryWithTransport} from './packages/sdk/src/client.ts';
import {PilotDeckError} from './packages/sdk/src/types.ts';
for(const terminal of ['success','business-error','unknown']){
 for(const tail of ['normal','transport_error','server_error']){
  const transport={async connect(){return {capabilities:[]};},async request(method){if(method==='new_session')return {sessionKey:'s'};return {};},
   async *stream(){yield {type:'turn_started',runId:'r'};
    if(terminal==='success'){yield {type:'assistant_text_delta',text:'confirmed'};yield {type:'turn_completed',finishReason:'stop'};}
    else yield {type:'error',code:terminal==='unknown'?'result_unknown':'business_failed',message:'original owner error'};
    if(tail!=='normal')throw new PilotDeckError({code:tail,message:'delivery tail failed'});
   },close(){}};
  const query=createQueryWithTransport('x',{},transport);const events=[];
  let iteratorError;
  try{for await(const event of query)events.push(event.type);}catch(error){iteratorError=error.code;}
  const result=await query.result();
  const expected=tail==='normal'?(terminal==='success'?'completed':terminal==='unknown'?'result_unknown':'failed'):'failed';
  assert.equal(result.status,expected);
  if(tail!=='normal')assert.equal(result.error.code,tail);
  console.log(JSON.stringify({terminal,tail,events,iteratorError,result:{status:result.status,code:result.error?.code,message:result.error?.message,output:result.output,recovery:result.recovery}}));
  query.close();
 }
}
JS
```

```json
{"terminal":"success","tail":"normal","events":["turn.started","result"],"result":{"status":"completed","output":"confirmed"}}
{"terminal":"success","tail":"transport_error","events":["turn.started","result"],"iteratorError":"transport_error","result":{"status":"failed","code":"transport_error","message":"delivery tail failed"}}
{"terminal":"success","tail":"server_error","events":["turn.started","result"],"iteratorError":"server_error","result":{"status":"failed","code":"server_error","message":"delivery tail failed"}}
{"terminal":"business-error","tail":"normal","events":["turn.started","error"],"result":{"status":"failed","code":"business_failed","message":"original owner error"}}
{"terminal":"business-error","tail":"transport_error","events":["turn.started","error"],"iteratorError":"transport_error","result":{"status":"failed","code":"transport_error","message":"delivery tail failed"}}
{"terminal":"business-error","tail":"server_error","events":["turn.started","error"],"iteratorError":"server_error","result":{"status":"failed","code":"server_error","message":"delivery tail failed"}}
{"terminal":"unknown","tail":"normal","events":["turn.started","error"],"result":{"status":"result_unknown","recovery":{"sessionId":"s","runId":"r"}}}
{"terminal":"unknown","tail":"transport_error","events":["turn.started","error"],"iteratorError":"transport_error","result":{"status":"failed","code":"transport_error","message":"delivery tail failed"}}
{"terminal":"unknown","tail":"server_error","events":["turn.started","error"],"iteratorError":"server_error","result":{"status":"failed","code":"server_error","message":"delivery tail failed"}}
```

### 正式 Session/Gateway 与真实 Localhost WebSocket

另一个独立命令exit0，生产Session factory/TurnRunner/内存Transcript、Router/Gateway/WS/SDK，Loop只注入success generator。公开afterTurnCompleted同步throw是E-04原触发，不是默认async维护实现；没有FileRunRegistry/磁盘/外部provider或打包产物。真实WS由GatewayWsConnection发送帧，未模拟response/error帧。端口0由系统分配，finally终止socket/关闭listener并释放Session/Router。

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {WebSocketServer} from 'ws';
import {SessionRouter} from './src/gateway/SessionRouter.ts';
import {InProcessGateway} from './src/gateway/client/InProcessGateway.ts';
import {GatewayWsConnection} from './src/gateway/server/GatewayWsConnection.ts';
import {createAgentSessionWithStorageAsync} from './src/agent/session/createAgentSession.ts';
import {InMemoryTranscriptWriter} from './src/session/transcript/InMemoryTranscriptWriter.ts';
import {ToolRegistry} from './src/tool/registry/ToolRegistry.ts';
import {createPilotDeckClient} from './packages/sdk/src/client.ts';
for(const tail of ['normal','post-turn-throw']){
 let created,client,server;
 const sockets=new Set(),frames=[];
 const transcript=new InMemoryTranscriptWriter();
 const router=new SessionRouter({idleSweepIntervalMs:0,createSession:async({sessionKey})=>{
  created=await createAgentSessionWithStorageAsync({sessionId:sessionKey,transcript,collectFileArtifacts:false,
   config:{provider:'fixture',model:'fixture',cwd:process.cwd(),permissionMode:'default',isSubagent:true},
   dependencies:{router:{},tools:{registry:new ToolRegistry()},ports:{model:{async prepare({request}){return {request,provider:'fixture',model:'fixture'};},async *stream(){throw new Error('not called');}}}},
   agentLoopFactory:()=>({snapshotFileState:()=>({}),async *run(input){
    const result={type:'success',sessionId:input.turn.sessionId,turnId:input.turn.turnId,stopReason:'completed',usage:{},permissionDenials:[],turns:1,startedAt:'now',completedAt:'now'};
    yield {type:'turn_completed',sessionId:result.sessionId,turnId:result.turnId,result};return {result,messages:input.turn.messages};
   }}),
  });return created.handle;
 }});
 const gateway=new InProcessGateway(router,{...(tail==='post-turn-throw'?{afterTurnCompleted(){throw new Error('post-turn tail failure');}}:{})});
 try{
  server=new WebSocketServer({host:'127.0.0.1',port:0});
  server.on('connection',socket=>{
   sockets.add(socket);socket.on('close',()=>sockets.delete(socket));
   new GatewayWsConnection({onMessage:h=>socket.on('message',d=>h(d.toString())),onClose:h=>socket.on('close',h),
    sendText(message){frames.push(JSON.parse(message));socket.send(message);},close:(c,r)=>socket.close(c,r)},
    {token:'fixture',serverVersion:'E-read-only-probe',gateway});
  });
  await once(server,'listening');
  client=createPilotDeckClient({gatewayUrl:'ws://127.0.0.1:'+server.address().port,authToken:'fixture'});
  const run=client.runs.start({sessionId:'s',runId:'r',input:{type:'text',text:'complete'}});
  const result=await run.result();
  const saved=transcript.entries.filter(e=>e.type==='turn_result').map(e=>e.result.type);
  const wire=frames.filter(f=>f.type!=='hello_ok').map(f=>({type:f.type,ok:f.ok,event:f.event?.type,final:f.final,code:f.error?.code}));
  assert.deepEqual(saved,['success']);assert.equal(result.status,tail==='normal'?'completed':'failed');
  console.log(JSON.stringify({tail,saved,result:{status:result.status,code:result.error?.code,message:result.error?.message},wire}));
 }finally{
  await client?.close();await router.shutdown();gateway.dispose();await created?.session.dispose();
  for(const socket of sockets)socket.terminate();if(server)await new Promise(r=>server.close(r));
 }
}
JS
```

```json
{"tail":"normal","saved":["success"],"result":{"status":"completed"},"wire":[{"type":"response","ok":true},{"type":"event","event":"turn_started","final":false},{"type":"event","event":"input_accepted","final":false},{"type":"event","event":"turn_completed","final":false},{"type":"event","event":"turn_completed","final":true}]}
{"tail":"post-turn-throw","saved":["success"],"result":{"status":"failed","code":"gateway_request_failed","message":"post-turn tail failure"},"wire":[{"type":"response","ok":true},{"type":"event","event":"turn_started","final":false},{"type":"event","event":"input_accepted","final":false},{"type":"event","event":"turn_completed","final":false},{"type":"response","ok":false,"code":"gateway_request_failed"}]}
```

SQLite experimental warning不作失败。已保存success与已交付completion可由真实Transcript/wire同时核对，但末尾delivery没有成功，不能把SDK错误吞掉或提前关闭stream作为验收：须保留业务已知结果与独立交付失败，并继续处理已接纳的SessionEnd/hook。该共同窗口沿E-04/E-12，不新增E-26、不改变当前25项open。fixture九案的原错误/unknown recovery丢失仅为SDK消费证据，网络案证明success分支实际可达；未验证durable Registry、崩溃重读、真实provider或默认async维护拒绝的该序列。源码及具体关闭条件已同步issues/coverage；本批两命令退出，网络/Session fixture均完成显式清理。

本批校验：首次直接文档检查发现coverage:505新增尾随空格，修正后四文档/25个连续唯一heading/fence/空白/冲突及README unknown八项业务失败、worker前置、active未验收均通过；两段存档脚本仅node --input-type=module --check，exit0，不复跑行为。git diff --check exit0。wc实查transport348、GatewayWsConnection647，修正初记超EOF范围及AsyncEventQueue定位为339–348。未改生产/测试/依赖/dist，未build/install/commit/push/deploy，status原改动保留。当前goal仍active，无待观察的exec/session/server handle；E-04/E-12、完整UNI/X15、四场景及外部门禁未关闭。

## 10-19 E-25 Shared Producer 与独立 Owner 计数

本批重新核对 HEAD=44440c9fd23eacc73d0826e662f746bd28da5aa1，工作区 status 路径/状态未变。上一批 E-08/factory 已写四文档，归 progress。本批按 producer owner pending 继续：RuntimeObservation:1–173、TraceStore:1–305、ObservationBuffer:1–38 与 EntityTracking:1–100 全文重读；server/client/protocol 两端范围和测试体范围见 coverage.md。初读 RuntimeEntityStore.ts、observation/traceCli.ts 路径不存在，之后依现有导入定位 EntityTracking 与 src/cli/traceCli，不将不存在文件计覆盖。未运行后者 CLI。四文档之外没有写入。

静态触发：owners 是 observation 对象字段，child/remote 只传共享 producer 对象，因此两对象可对同一 producer 写两组 started/ended。query 以该 producer 当前最后 sequence 的 ended 为终态证据。初步独立 probe（exit0）未构造 Context/provider，仅生成 diagnostic：same-object inner release 后 incomplete，child/remote inner release 后 complete，但三者 reconstructable=false（缺 canonical_snapshot/provider_log）。本初步输出不当作可重建证明；随后用下面完整 Context/provider-log fixture 补齐原因链。

本命令只在进程内映射 fs/promises.readFile，生产 query 仍执行 JSONL parse、身份序号、终态、Context 与 provider join；finally 恢复 builtin 函数并 syncBuiltinESMExports。`/virtual` 没有实际目录/文件，provider invocation 只是JSON fixture；不能称实际存储、真实 provider 或跨进程结果。ContextStore 是生产对象，日志的 requestBody 只用于当前 validJson/identity join，不代表已真实执行 canonical request。执行 exit0：

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import fsPromises from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {RuntimeObservation} from './src/agent/runtime/observation/RuntimeObservation.ts';
import {ContextStore} from './src/agent/runtime/context/ContextStore.ts';
const readOriginal=fsPromises.readFile;
let trace='',invocations='';
fsPromises.readFile=async path=>String(path).includes('/runtime/')?trace:invocations;
syncBuiltinESMExports();
try{
 const {queryRuntimeTrace}=await import('./src/agent/runtime/observation/TraceStore.ts');
 for(const mode of ['same-object','child','remote']){
  const records=[];
  const root=new RuntimeObservation({sessionId:'s',turnId:'t'},{emit:r=>records.push(r)});
  const outer=root.retainProducer();
  const child=mode==='same-object'?root:mode==='child'?root.child():root.remote(root.correlation);
  const inner=child.retainProducer();
  const context=root.run(()=>new ContextStore([{role:'user',content:[{type:'text',text:'hello'}]}]));
  const snapshot=context.snapshot();
  const call=child.child({logicalCallId:'call',contextId:snapshot.contextId,contextRevision:0});
  call.record('request','request.canonical',{request:{messages:context.messages()},contextId:snapshot.contextId,revision:0});
  call.record('request','provider.attempt.started',{requestLogId:'log',logicalCallId:'call'},
   {...call.correlation,requestId:'request',requestDomain:'provider',attempt:1});
  invocations=JSON.stringify({sessionId:'s',logicalCallId:'call',requestLogId:'log',requestId:'request',attempt:1,requestBody:'{"messages":[]}'});
  inner();inner();
  const query=async()=>{
   trace=records.map(record=>JSON.stringify({type:'record',mode:'snapshot',record})).join('\n');
   return queryRuntimeTrace({root:'/virtual'},{workspaceId:'w',sessionId:'s',turnId:'t'});
  };
  const early=await query();
  root.record('diagnostic','outer.still-active');
  const afterLate=await query();
  outer();await root.flush();
  const final=await query();
  assert.equal(early.reconstructable,mode!=='same-object');
  assert.equal(afterLate.completeness,'incomplete');assert.equal(final.reconstructable,true);
  console.log(JSON.stringify({mode,early:{completeness:early.completeness,reconstructable:early.reconstructable,reasons:early.reasons},
   afterLate:{completeness:afterLate.completeness,reconstructable:afterLate.reconstructable,reasons:afterLate.reasons},
   final:{completeness:final.completeness,reconstructable:final.reconstructable,reasons:final.reasons},
   producerCount:new Set(records.map(r=>r.producerId)).size,starts:records.filter(r=>r.name==='producer.started').length,ends:records.filter(r=>r.name==='producer.ended').length}));
 }
}finally{fsPromises.readFile=readOriginal;syncBuiltinESMExports();}
JS
```

stdout（随机 producerId 为实际输出，非稳定 fixture 常量）：

```json
{"mode":"same-object","early":{"completeness":"incomplete","reconstructable":false,"reasons":["producer_end_missing:runtime-18746-5ddf00c8-9639-4e76-8caf-606df88238c2-55aa9a0a-f252-4bdb-b997-dfa34c788c5e"]},"afterLate":{"completeness":"incomplete","reconstructable":false,"reasons":["producer_end_missing:runtime-18746-5ddf00c8-9639-4e76-8caf-606df88238c2-55aa9a0a-f252-4bdb-b997-dfa34c788c5e"]},"final":{"completeness":"complete","reconstructable":true,"reasons":[]},"producerCount":1,"starts":1,"ends":1}
{"mode":"child","early":{"completeness":"complete","reconstructable":true,"reasons":[]},"afterLate":{"completeness":"incomplete","reconstructable":false,"reasons":["producer_end_missing:runtime-18746-5ddf00c8-9639-4e76-8caf-606df88238c2-a473b2c0-3baa-446f-99bb-234e71e53e4a"]},"final":{"completeness":"complete","reconstructable":true,"reasons":[]},"producerCount":1,"starts":2,"ends":2}
{"mode":"remote","early":{"completeness":"complete","reconstructable":true,"reasons":[]},"afterLate":{"completeness":"incomplete","reconstructable":false,"reasons":["producer_end_missing:runtime-18746-5ddf00c8-9639-4e76-8caf-606df88238c2-01334156-621e-4f14-916d-5a6ba4f1c119"]},"final":{"completeness":"complete","reconstructable":true,"reasons":[]},"producerCount":1,"starts":2,"ends":2}
```

独立生产 AgentHandle.submit owner 消费路径（Session 为最小 synthetic generator，不是默认 AgentSession/Loop/模型/持久存储），exit0：

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import {RuntimeObservation} from './src/agent/runtime/observation/RuntimeObservation.ts';
import {AgentHandle} from './src/agent/scope/AgentHandle.ts';
for(const mode of ['same-object','child','remote']){
 const records=[];
 const root=new RuntimeObservation({sessionId:'s',turnId:'t'},{emit:r=>records.push(r)});
 const outer=root.retainProducer();
 const observation=mode==='same-object'?root:mode==='child'?root.child():root.remote(root.correlation);
 const session={sessionId:'s',async *submit(input,options){options.observation.record('diagnostic','session.work');yield {type:'fixture'};}};
 const handle=new AgentHandle(session);
 for await(const event of handle.submit({type:'text',text:'x'},{turnId:'t',observation})){}
 const beforeOuterRelease={handle:handle.state,inFlight:handle.inFlight,names:records.map(r=>r.name),ends:records.filter(r=>r.name==='producer.ended').length};
 assert.equal(beforeOuterRelease.ends,mode==='same-object'?0:1);
 root.record('lifecycle','delivery.drained');outer();
 const row={mode,beforeOuterRelease,finalNames:records.map(r=>r.name),producerCount:new Set(records.map(r=>r.producerId)).size};
 console.log(JSON.stringify(row));await handle.dispose();
}
JS
```

```json
{"mode":"same-object","beforeOuterRelease":{"handle":"active","inFlight":0,"names":["producer.started","session.work","turn.settled"],"ends":0},"finalNames":["producer.started","session.work","turn.settled","delivery.drained","producer.ended"],"producerCount":1}
{"mode":"child","beforeOuterRelease":{"handle":"active","inFlight":0,"names":["producer.started","producer.started","session.work","turn.settled","producer.ended"],"ends":1},"finalNames":["producer.started","producer.started","session.work","turn.settled","producer.ended","delivery.drained","producer.ended"],"producerCount":1}
{"mode":"remote","beforeOuterRelease":{"handle":"active","inFlight":0,"names":["producer.started","producer.started","session.work","turn.settled","producer.ended"],"ends":1},"finalNames":["producer.started","producer.started","session.work","turn.settled","producer.ended","delivery.drained","producer.ended"],"producerCount":1}
```

root 的 delivery.drained 是 probe 模拟外层 owner 写出的事件，非真实 Gateway 交付。默认 Gateway:1145–1146,1487 传同一个 observation，当前没有默认链自动分离 child owner 的证据；本批不宣称默认 Gateway 全部出现提前 ended，也不改业务结果。公开 child/remote + Handle 的组合触发、查询 false complete 则已经独立复现。没有 overflow/存储故障，与 E-10 不同；child/remote 共用 identity 和 lostRecords 是既有设计，不能将计数不共享简化为 query 应忽略 ended。M19 producer owner 与 M20 watermarks/消费者共同关闭，范围/关闭条件见 E-25。batch-ended OR 分支合法 wire 的尾部充分性仍 pending，未用此反例代替。

A/B/C/D 问题文本定向检索未见相同 producerOwners/retainProducer 提前 ended trigger，旧 AR/parallel 原台账仍不可访问，只能声明本地新增 E-25、未完成历史统一去重。本批三条 probe（初步/完整 fixture/Handle）均 exit0，不计 suite PASS；完整两条脚本如上。首次 evidence append patch 因上下文中单字误写未命中，未变文件，改用已读精确 context 后成功；无生产/测试/依赖/dist 或四文档外写入。


## 10-19 E-26 Caller Abort、MCP 与正式 Gateway 反向边界

上一批新增E-26与存档脚本是progress。本批HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1和dirty路径/状态与前批一致；Node v22.23.3。没有后台exec/session需要等待。只读SDK/MCP/类型/既有测试与规范正文片段，精确范围在coverage。三条最终探针退出0，不计suite PASS，不增加问题编号；只写本组四文档，没有任何临时文件、生产/测试/dist/依赖写入。

### Caller Signal/Abort 在 Async Prompt 等待中

初版额外同时调用run.next()和run.result()消费同一Query：pre-aborted对照正常，signal案最终status='failed'而脚本假定'aborted'，assertion exit1，错误为actual failed/expected aborted（eval1:75）。这一输出未包含error.code或完整wire，**不能据此判定精确并发根因**。finally关闭listener/socket恢复prototype。为隔离“取消后初始化是否仍提交”这一问题，最终版只等待既有next、用next settled状态采样，取消结算后才调用result；没有改生产实现、也没有宣布并发消费支持/不支持。最终脚本：

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';
import { createQuery } from './packages/sdk/src/client.ts';
import { HostedHookServer } from './packages/sdk/src/hook-server.ts';
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from './packages/sdk/src/gateway-protocol.ts';
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
const originalStart = HostedHookServer.prototype.start;
let current;
HostedHookServer.prototype.start = async function (...args) {
  current.owners.push(this);
  const endpoint = await originalStart.apply(this, args);
  current.hookStartedAfterAbort = current.controller.signal.aborted;
  return endpoint;
};
try {
  for (const mode of ['pre-aborted', 'signal-during-prompt', 'method-during-prompt']) {
    const state = { controller: new AbortController(), entered: deferred(), release: deferred(), wire: [],
      owners: [], hookStartedAfterAbort: false, promptFinished: false };
    current = state;
    const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    await once(wss, 'listening');
    let run;
    wss.on('connection', (socket) => socket.on('message', (raw) => {
      const frame = JSON.parse(String(raw));
      if (frame.type === 'hello') {
        socket.send(JSON.stringify({ type: 'hello_ok', protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION,
          serverVersion: 'audit-fixture', serverInfo: { mode: 'remote', capabilities: [] } }));
      } else if (frame.type === 'request') {
        state.wire.push(frame.method);
        if (frame.method === 'submit_turn') {
          socket.send(JSON.stringify({ type: 'event', id: frame.id, seq: 0,
            final: false, event: { type: 'turn_started', runId: 'r' } }));
        } else {
          socket.send(JSON.stringify({ type: 'response', id: frame.id, ok: true,
            result: frame.method === 'new_session' ? { sessionKey: 's' } : {} }));
        }
      }
    }));
    try {
      if (mode === 'pre-aborted') state.controller.abort('audit');
      async function* prompt() {
        state.entered.resolve();
        await state.release.promise;
        state.promptFinished = true;
        yield { type: 'text', text: 'audit prompt' };
      }
      run = createQuery(prompt(), { gatewayUrl: 'ws://127.0.0.1:' + wss.address().port,
        authToken: 'local-fixture', abortController: state.controller,
        hooks: { SessionStart: [{ hooks: [async () => ({})] }] } });
      if (mode === 'pre-aborted') {
        assert.equal((await run.result()).status, 'aborted');
        assert.equal(state.wire.length, 0);
        console.log(JSON.stringify({ mode, status: 'aborted', wire: state.wire, hookStarts: state.owners.length }));
        continue;
      }
      const next = run.next().then((item) => ({ done: item.done }), (error) => ({ error: error.code }));
      await state.entered.promise;
      let abortCall;
      if (mode === 'signal-during-prompt') state.controller.abort('audit');
      else abortCall = run.abort('audit-method');
      let nextSettled = false;
      void next.then(() => { nextSettled = true; });
      await delay(30);
      const pendingBeforeRelease = !nextSettled;
      const wireBeforeRelease = [...state.wire];
      assert.equal(pendingBeforeRelease, true);
      assert.deepEqual(wireBeforeRelease, ['new_session']);
      state.release.resolve();
      await next;
      await abortCall;
      await delay(30);
      const outcome = await run.result();
      assert.equal(outcome.status, 'aborted');
      assert.deepEqual(state.wire, ['new_session', 'submit_turn', 'abort_turn']);
      console.log(JSON.stringify({ mode, pendingBeforeRelease, wireBeforeRelease, wire: state.wire,
        promptFinished: state.promptFinished, hookStarts: state.owners.length,
        hookStartedAfterAbort: state.hookStartedAfterAbort, status: outcome.status, reason: outcome.reason }));
    } finally {
      state.release.resolve();
      run?.close();
      for (const owner of state.owners) await owner.close();
      for (const socket of wss.clients) socket.terminate();
      await new Promise((resolve) => wss.close(resolve));
    }
  }
} finally { HostedHookServer.prototype.start = originalStart; }
JS
```

exit0：
```json
{"mode":"pre-aborted","status":"aborted","wire":[],"hookStarts":0}
{"mode":"signal-during-prompt","pendingBeforeRelease":true,"wireBeforeRelease":["new_session"],"wire":["new_session","submit_turn","abort_turn"],"promptFinished":true,"hookStarts":1,"hookStartedAfterAbort":true,"status":"aborted","reason":"interrupt"}
{"mode":"method-during-prompt","pendingBeforeRelease":true,"wireBeforeRelease":["new_session"],"wire":["new_session","submit_turn","abort_turn"],"promptFinished":true,"hookStarts":1,"hookStartedAfterAbort":false,"status":"aborted","reason":"audit-method"}
```

30ms只是采样窗口；prompt未被强制return，放行后正常完成。signal案在已aborted后仍实际生产HookServer.start；method案不手动abort caller signal，所以hookStartedAfterAbort=false不能当成没有收到abort方法。两案wire都先submit再abort，最终aborted；WS peer为最小协议fixture，不代表工具/模型已执行。

### SDK MCP Start/Close 与 Timeout/Strict 补偿对照

使用生产createPilotDeckMcpServer、标准MCP Client/StreamableHTTPClientTransport、真实localhost HTTP。直接start/close无延时注入；Query组合只在server.start入口加显式gate，gate后调用原start，不替换server/协议/工具调用。timeout以loadTimeoutMs200确定，关闭transport后才放行；以非strict和strict对照验证newlyStarted补偿。server由caller显式创建，不能从本例推导所有已运行caller-owned endpoint都应随Query关闭；本例只针对Query关闭后迟到启动且配置失败的回滚。

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createQuery, createPilotDeckMcpServer } from './packages/sdk/src/client.ts';
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from './packages/sdk/src/gateway-protocol.ts';
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
function makeServer(state) {
  return createPilotDeckMcpServer({ name: 'audit-tools', tools: [{
    name: 'ping', description: 'In-memory counter', inputSchema: { type: 'object' },
    handler: async () => { state.calls += 1; return { content: [{ type: 'text', text: 'pong' }] }; },
  }] });
}
async function call(endpoint) {
  const client = new Client({ name: 'audit-client', version: '1' });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(endpoint.url)));
    const result = await client.callTool({ name: 'ping', arguments: {} });
    assert.equal(result.content[0].text, 'pong');
    return 'pong';
  } finally { await client.close(); }
}
async function isClosed(endpoint) {
  try { await fetch(endpoint.url, { signal: AbortSignal.timeout(500) }); return false; }
  catch { return true; }
}
for (const mode of ['direct-start-close', 'query-timeout', 'query-close-default', 'query-close-strict']) {
  const state = { calls: 0, wire: [], entered: deferred(), release: deferred(), started: deferred() };
  const server = makeServer(state);
  let run;
  let wss;
  let endpoint;
  try {
    if (mode === 'direct-start-close') {
      const starting = server.start();
      await server.close();
      endpoint = await starting;
      assert.equal(await call(endpoint), 'pong');
      await server.close();
      assert.equal(await isClosed(endpoint), true);
      console.log(JSON.stringify({ mode, closeReturnedBeforeStart: true, callsAfterClose: state.calls,
        secondCloseShutsListener: true }));
      continue;
    }
    const originalStart = server.start.bind(server);
    server.start = async (...args) => {
      state.entered.resolve();
      await state.release.promise;
      endpoint = await originalStart(...args);
      state.started.resolve();
      return endpoint;
    };
    wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    await once(wss, 'listening');
    wss.on('connection', (socket) => socket.on('message', (raw) => {
      const frame = JSON.parse(String(raw));
      if (frame.type === 'hello') socket.send(JSON.stringify({ type: 'hello_ok',
        protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION, serverVersion: 'audit-fixture',
        serverInfo: { mode: 'remote', capabilities: [] } }));
      else if (frame.type === 'request') {
        state.wire.push(frame.method);
        socket.send(JSON.stringify({ type: 'response', id: frame.id, ok: true,
          result: frame.method === 'new_session' ? { sessionKey: 's' } : {} }));
      }
    }));
    run = createQuery('audit prompt', { gatewayUrl: 'ws://127.0.0.1:' + wss.address().port,
      authToken: 'local-fixture', mcpServers: { audit: server },
      ...(mode === 'query-timeout' ? { loadTimeoutMs: 200 } : {}),
      ...(mode === 'query-close-strict' ? { strictMcpConfig: true } : {}),
    });
    const next = run.next().then(() => ({ type: 'item' }), (error) => ({ type: 'error', code: error.code }));
    await state.entered.promise;
    let nextOutcome;
    if (mode === 'query-timeout') {
      nextOutcome = await next;
      assert.equal(nextOutcome.code, 'timeout');
      assert.equal((await run.result()).status, 'result_unknown');
    } else run.close();
    state.release.resolve();
    await state.started.promise;
    if (mode !== 'query-timeout') nextOutcome = await next;
    await delay(30);
    const configPresent = server.config !== undefined;
    const closedBeforeExplicitServerClose = await isClosed(endpoint);
    if (mode === 'query-close-default') {
      assert.equal(configPresent, true);
      assert.equal(closedBeforeExplicitServerClose, false);
      assert.equal(await call(endpoint), 'pong');
      run.close();
      await delay(20);
      assert.equal(await isClosed(endpoint), false);
    } else {
      assert.equal(configPresent, false);
      assert.equal(closedBeforeExplicitServerClose, true);
    }
    assert.deepEqual(state.wire, ['new_session']);
    await server.close();
    assert.equal(await isClosed(endpoint), true);
    console.log(JSON.stringify({ mode, nextOutcome, wire: state.wire, configPresent,
      closedBeforeExplicitServerClose, calls: state.calls, explicitServerCloseShutsListener: true }));
  } finally {
    state.release.resolve();
    run?.close();
    await server.close();
    if (wss) {
      for (const socket of wss.clients) socket.terminate();
      await new Promise((resolve) => wss.close(resolve));
    }
  }
}
JS
```

exit0：
```json
{"mode":"direct-start-close","closeReturnedBeforeStart":true,"callsAfterClose":1,"secondCloseShutsListener":true}
{"mode":"query-timeout","nextOutcome":{"type":"error","code":"timeout"},"wire":["new_session"],"configPresent":false,"closedBeforeExplicitServerClose":true,"calls":0,"explicitServerCloseShutsListener":true}
{"mode":"query-close-default","nextOutcome":{"type":"error","code":"transport_error"},"wire":["new_session"],"configPresent":true,"closedBeforeExplicitServerClose":false,"calls":1,"explicitServerCloseShutsListener":true}
{"mode":"query-close-strict","nextOutcome":{"type":"error","code":"transport_error"},"wire":["new_session"],"configPresent":false,"closedBeforeExplicitServerClose":true,"calls":0,"explicitServerCloseShutsListener":true}
```

timeout/strict-close对照server.config为空且HTTP已关闭；non-strict close配置仍存在、标准Client实际执行ping一次；脚本又调用Query.close并再次检查HTTP仍可连接，最后server.close才关闭。Query三案wire都只有new_session，没有set_mcp_servers或submit_turn，故不称Gateway注册工具或实际执行turn。direct案close返回后原start完成、Client成功call；第二close关闭，符合代码await listen后晚发布问题。MCP handler只内存计数，不读写文件、不调用provider。

### 正式 Session/Gateway 与真实 WebSocket 的取消边界

复用前批正式工厂接线，生产Session factory/TurnRunner/Router/InProcessGateway/GatewayWsConnection/Query与内存Transcript，Loop为synthetic success。没有生产MCP装配/hook、FileRunRegistry/磁盘或真实provider。本批进一步验证fixture中先submit后abort的次序在正式Gateway是否会执行Loop：

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';
import { SessionRouter } from './src/gateway/SessionRouter.ts';
import { InProcessGateway } from './src/gateway/client/InProcessGateway.ts';
import { GatewayWsConnection } from './src/gateway/server/GatewayWsConnection.ts';
import { createAgentSessionWithStorageAsync } from './src/agent/session/createAgentSession.ts';
import { InMemoryTranscriptWriter } from './src/session/transcript/InMemoryTranscriptWriter.ts';
import { ToolRegistry } from './src/tool/registry/ToolRegistry.ts';
import { createQuery } from './packages/sdk/src/client.ts';
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
for (const mode of ['control', 'signal-during-prompt']) {
  const entered = deferred(), release = deferred(), controller = new AbortController();
  const transcript = new InMemoryTranscriptWriter();
  const wire = [], calls = [], sockets = new Set();
  let loopStarts = 0, created, server, run;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: async ({ sessionKey }) => {
    created = await createAgentSessionWithStorageAsync({
      sessionId: sessionKey, transcript, collectFileArtifacts: false,
      config: { provider: 'fixture', model: 'fixture', cwd: process.cwd(), permissionMode: 'default', isSubagent: true },
      dependencies: { router: {}, tools: { registry: new ToolRegistry() },
        ports: { model: { async prepare({ request }) { return { request, provider: 'fixture', model: 'fixture' }; },
          async *stream() { throw new Error('not called'); } } } },
      agentLoopFactory: () => ({ snapshotFileState: () => ({}), async *run(input) {
        loopStarts += 1;
        const result = { type: 'success', sessionId: input.turn.sessionId, turnId: input.turn.turnId,
          stopReason: 'completed', usage: {}, permissionDenials: [], turns: 1, startedAt: 'now', completedAt: 'now' };
        yield { type: 'turn_completed', sessionId: result.sessionId, turnId: result.turnId, result };
        return { result, messages: input.turn.messages };
      } }),
    });
    return created.handle;
  } });
  const gateway = new InProcessGateway(router);
  try {
    server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    server.on('connection', (socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
      new GatewayWsConnection({
        onMessage: (handler) => socket.on('message', (raw) => {
          const frame = JSON.parse(String(raw));
          if (frame.type === 'request') calls.push(frame.method);
          handler(String(raw));
        }),
        onClose: (handler) => socket.on('close', handler),
        sendText: (message) => { wire.push(JSON.parse(message)); socket.send(message); },
        close: (code, reason) => socket.close(code, reason),
      }, { token: 'fixture', serverVersion: 'audit', gateway });
    });
    await once(server, 'listening');
    async function* prompt() { entered.resolve(); await release.promise; yield { type: 'text', text: 'audit' }; }
    run = createQuery(prompt(), { gatewayUrl: 'ws://127.0.0.1:' + server.address().port,
      authToken: 'fixture', sessionId: 's', abortController: controller });
    const next = run.next().then((item) => ({ done: item.done, type: item.value?.type }), (error) => ({ error: error.code }));
    await entered.promise;
    if (mode !== 'control') controller.abort('audit');
    await delay(20);
    release.resolve();
    const first = await next;
    await delay(30);
    const result = await run.result();
    const saved = transcript.entries.filter((entry) => entry.type === 'turn_result').map((entry) => entry.result.type);
    console.log(JSON.stringify({ mode, first, calls, loopStarts, saved, status: result.status, reason: result.reason,
      errors: wire.filter((frame) => frame.ok === false).map((frame) => frame.error?.code) }));
    assert.equal(result.status, mode === 'control' ? 'completed' : 'aborted');
    assert.ok(calls.includes('submit_turn'));
  } finally {
    release.resolve(); run?.close();
    await router.shutdown(); gateway.dispose(); await created?.session.dispose();
    for (const socket of sockets) socket.terminate();
    if (server) await new Promise((resolve) => server.close(resolve));
  }
}
JS
```

exit0（SQLite experimental warning不计失败）：
```json
{"mode":"control","first":{"done":false,"type":"turn.started"},"calls":["resume_session","submit_turn"],"loopStarts":1,"saved":["success"],"status":"completed","errors":[]}
{"mode":"signal-during-prompt","first":{"done":true},"calls":["resume_session","submit_turn","abort_turn"],"loopStarts":0,"saved":[],"status":"aborted","reason":"interrupt","errors":[]}
```

正式Gateway确实收到取消后的submit_turn、随后abort_turn；该调度中Loop starts0、Transcript无turn_result，SDKaborted。正常对照Loop1/保存success/completed。因此只把SDK未阻止新提交列为FAIL，**没有观察到取消后工具/模型副作用**。这不证明所有初始化await、网络/调度延迟或真实provider时序都被服务端截住，也不把client原本应阻止的submit视作通过。

### 责任与剩余门禁

client1014–1023/1332–1345的abort等待初始化、1668–1701的MCP timeout/strict-only补偿、2602–2638的prepare/start、mcp-server69–133的晚发布是本批具体owner边界；types940–946的close明确停止endpoint，SDK SOP516–534与717–724区分close/abort/result。MCP源码1–259全文重读并wc核对EOF，existing tests只读、不继承旧121/169通过数。本批A/B/C/D Markdown定向检索发现C已有permission callback取消后结果漂移，trigger不同；搜索输出过长的部分不当作全组已读或统一去重。历史AR仍missing。

沿E-26/P2/confirmed/open，不新编号；M21.c UNI-04/07/08与X15保持FAIL/未验收。caller signal/abort与MCP晚启动原pending由具体反例和反向对照细化；生产Gateway SessionEnd/hook+MCP组合、多start并发、其余初始化await点、完整四场景/UNI/X、既有E-01业务失败/worker前置/entity缺失/Linux LIFE/cgroup/部署历史去重均未闭环。

续证批次校验：Node直接检查目录恰四文档、26个连续唯一issue heading、fence/空白/冲突及README八项业务FAIL、独立worker和active标记均通过；从本节提取三条完整脚本，仅node --input-type=module --check，均syntax PASS，不再次执行行为。git diff --check exit0；批次只编辑四文档，未运行build/install/commit/push/deploy。三条行为命令和失败初版均已finally清理退出，无运行中exec/socket/server待观察；HEAD/dirty路径状态沿批次起点，本组未改生产/测试/依赖/dist。goal保持active，本轮为补齐caller取消/MCP反例和正式Gateway反向证据的progress，不能标整体complete。

## 10-19 E-26 SDK 初始化超时与迟到 Hook Listener

基线HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1、Node v22.23.3、dirty路径/状态与前批一致。读取client初始化/关闭链、完整hook-server1–403和默认transport后，新增E-26/P2/confirmed/open。仅下面四文档允许写入；两条命令均stdin执行、TSX_DISABLE_CACHE=1，无临时文件、生产改动、真实provider或部署。

### 首轮fixture错误与修正

最初网络脚本在每个request都回复ok=true response，然后给submit_turn发seq1非final event。生产GatewayTransport:250–263对stream成功response按协议关queue，因此control next得到done=true、正常清理hook，HTTP='closed'。首次exit1是assert 'closed' !== 200；第二次仅增加diagnostic输出后再次exit1，输出：
```json
{"diagnostic":"control","nextOutcome":{"type":"item","done":true},"wire":["new_session","submit_turn"],"httpAfterSettle":"closed"}
```
这两次没有到达timeout案，不能作为产品失败。修正两点：submit_turn不发成功response，仅发首个seq0/nonfinal turn_started；new_session等普通request仍返回response。修正版本先exit0，后增加单独的Query.close检查（在手动owner.close之前）再次exit0，最终完整脚本/输出如下。finally在失败和成功中都关闭已捕获listener/socket/WS server并恢复prototype；未输出endpoint/token。

### 公开Query + 默认Transport + 真实WS/HTTP

在权威checkout执行：
```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { WebSocketServer } from 'ws';
import { once } from 'node:events';
import { createQuery } from './packages/sdk/src/client.ts';
import { GatewayTransport } from './packages/sdk/src/transport.ts';
import { HostedHookServer } from './packages/sdk/src/hook-server.ts';
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from './packages/sdk/src/gateway-protocol.ts';
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
const originalStart = HostedHookServer.prototype.start;
const originalStream = GatewayTransport.prototype.stream;
let state;
HostedHookServer.prototype.start = async function (...args) {
  state.owners.push(this);
  const endpoint = await originalStart.apply(this, args);
  state.endpoint = endpoint;
  state.startedAfterStop = state.stopped;
  state.started.resolve();
  return endpoint;
};
GatewayTransport.prototype.stream = function (...args) {
  state.streamAfterStop = state.stopped;
  state.streamCalls += 1;
  return originalStream.apply(this, args);
};
async function post(endpoint) {
  try {
    const response = await fetch(endpoint.url + '?event=SessionStart&matcher=0', {
      method: 'POST', headers: { ...endpoint.headers, 'content-type': 'application/json' },
      body: JSON.stringify({ hookEventName: 'SessionStart', sessionId: 's', transcriptPath: '/virtual', cwd: '/virtual' }),
      signal: AbortSignal.timeout(500),
    });
    await response.text();
    return response.status;
  } catch { return 'closed'; }
}
try {
  for (const mode of ['control', 'timeout', 'close']) {
    state = { owners: [], started: deferred(), entered: deferred(), release: deferred(),
      stopped: false, startedAfterStop: false, streamAfterStop: false, streamCalls: 0, callbacks: 0, wire: [] };
    const current = state;
    const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    await once(wss, 'listening');
    let run;
    wss.on('connection', (socket) => socket.on('message', (raw) => {
      const frame = JSON.parse(String(raw));
      if (frame.type === 'hello') {
        socket.send(JSON.stringify({ type: 'hello_ok', protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION,
          serverVersion: 'audit-fixture', serverInfo: { mode: 'remote', capabilities: [] } }));
      } else if (frame.type === 'request') {
        current.wire.push(frame.method);
        if (frame.method !== 'submit_turn') socket.send(JSON.stringify({ type: 'response', id: frame.id, ok: true,
          result: frame.method === 'new_session' ? { sessionKey: 's' } : {} }));
        if (frame.method === 'submit_turn') socket.send(JSON.stringify({ type: 'event', id: frame.id,
          seq: 0, final: false, event: { type: 'turn_started', runId: 'r' } }));
      }
    }));
    try {
      async function* prompt() {
        current.entered.resolve();
        await current.release.promise;
        yield { type: 'text', text: 'audit prompt' };
      }
      run = createQuery(prompt(), { gatewayUrl: 'ws://127.0.0.1:' + wss.address().port,
        authToken: 'local-fixture', ...(mode === 'timeout' ? { loadTimeoutMs: 200 } : {}),
        hooks: { SessionStart: [{ hooks: [async () => { current.callbacks += 1; return {}; }] }] } });
      const next = run.next().then((item) => ({ type: 'item', done: item.done }),
        (error) => ({ type: 'error', code: error.code }));
      await current.entered.promise;
      let nextOutcome;
      let beforeReleaseResult;
      if (mode === 'timeout') {
        nextOutcome = await next;
        assert.equal(nextOutcome.code, 'timeout');
        beforeReleaseResult = (await run.result()).status;
        assert.equal(beforeReleaseResult, 'result_unknown');
        current.stopped = true;
      } else if (mode === 'close') {
        current.stopped = true;
        run.close();
      }
      assert.equal(current.endpoint, undefined);
      current.release.resolve();
      await current.started.promise;
      await delay(30);
      if (mode !== 'timeout') nextOutcome = await next;
      const httpAfterSettle = await post(current.endpoint);
      let repeatedResult;
      let httpAfterRepeatedCalls;
      if (mode === 'timeout') {
        assert.equal(httpAfterSettle, 200);
        repeatedResult = (await run.result()).status;
        assert.equal((await run.next()).done, true);
        httpAfterRepeatedCalls = await post(current.endpoint);
        assert.equal(httpAfterRepeatedCalls, 200);
        assert.equal(current.wire.includes('submit_turn'), false);
      } else if (mode === 'close') {
        assert.equal(httpAfterSettle, 'closed');
        assert.equal(current.wire.includes('submit_turn'), false);
      } else {
        assert.equal(httpAfterSettle, 200);
        assert.equal(current.wire.includes('submit_turn'), true);
        current.stopped = true;
      }
      run.close();
      await delay(30);
      const httpAfterQueryClose = await post(current.endpoint);
      assert.equal(httpAfterQueryClose, 'closed');
      for (const owner of current.owners) await owner.close();
      const httpAfterExplicitCleanup = await post(current.endpoint);
      assert.equal(httpAfterExplicitCleanup, 'closed');
      console.log(JSON.stringify({ mode, nextOutcome, beforeReleaseResult,
        startedAfterStop: current.startedAfterStop, streamCalls: current.streamCalls,
        streamAfterStop: current.streamAfterStop, wire: current.wire, httpAfterSettle,
        repeatedResult, httpAfterRepeatedCalls, callbacks: current.callbacks, httpAfterQueryClose, httpAfterExplicitCleanup }));
    } finally {
      current.release.resolve();
      run?.close();
      for (const owner of current.owners) await owner.close();
      for (const socket of wss.clients) socket.terminate();
      await new Promise((resolve) => wss.close(resolve));
    }
  }
} finally {
  HostedHookServer.prototype.start = originalStart;
  GatewayTransport.prototype.stream = originalStream;
}
JS
```

exit0，输出：
```json
{"mode":"control","nextOutcome":{"type":"item","done":false},"startedAfterStop":false,"streamCalls":1,"streamAfterStop":false,"wire":["new_session","submit_turn"],"httpAfterSettle":200,"callbacks":1,"httpAfterQueryClose":"closed","httpAfterExplicitCleanup":"closed"}
{"mode":"timeout","nextOutcome":{"type":"error","code":"timeout"},"beforeReleaseResult":"result_unknown","startedAfterStop":true,"streamCalls":1,"streamAfterStop":true,"wire":["new_session"],"httpAfterSettle":200,"repeatedResult":"result_unknown","httpAfterRepeatedCalls":200,"callbacks":2,"httpAfterQueryClose":"closed","httpAfterExplicitCleanup":"closed"}
{"mode":"close","nextOutcome":{"type":"error","code":"transport_error"},"startedAfterStop":true,"streamCalls":1,"streamAfterStop":true,"wire":["new_session"],"httpAfterSettle":"closed","callbacks":0,"httpAfterQueryClose":"closed","httpAfterExplicitCleanup":"closed"}
```

判定：timeout在collectPrompt gate期间已对外结算，hook当时未创建；放行之后start/stream仍执行。重复next/result后两次真实HTTP200证明迟到server未被原timeout/catch释放；再次Query.close会释放，不能声称永久泄漏。explicit-close案有同样迟到start，但原next尚在等待并于closed transport error收口，因此HTTP已关闭。默认transport在两种stop后都拒绝发送，wire没有submit_turn：没有业务turn在超时后执行的证据。正常control有submit_turn且hook可用，close后关闭。30ms仅是采样settle窗口；callback实际HTTP200和源码缺少后续cleanup共同支撑本项，不用等待时长推断永久状态。

WS peer仅实现hello/new_session/turn_started，非生产Gateway；Query/transport/hook HTTP server为未改实现，prototype仅记录调用并await原start/原stream。hooks只有内存计数，payload虚拟路径未读写；没有Session/Loop/FileRunRegistry/实际模型。

### 独立HostedHookServer start/close交错

```sh
env -u NODE_OPTIONS TSX_DISABLE_CACHE=1 node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { HostedHookServer } from './packages/sdk/src/hook-server.ts';
for (let iteration = 1; iteration <= 3; iteration += 1) {
  let callbacks = 0;
  const server = new HostedHookServer({ SessionStart: [{ hooks: [async () => { callbacks += 1; return {}; }] }] });
  try {
    const starting = server.start();
    await server.close();
    const endpoint = await starting;
    const response = await fetch(endpoint.url + '?event=SessionStart&matcher=0', {
      method: 'POST', headers: { ...endpoint.headers, 'content-type': 'application/json' },
      body: JSON.stringify({ hookEventName: 'SessionStart', sessionId: 's', transcriptPath: '/virtual', cwd: '/virtual' }),
      signal: AbortSignal.timeout(500),
    });
    await response.text();
    assert.equal(response.status, 200);
    assert.equal(callbacks, 1);
    await server.close();
    let closed = false;
    try { await fetch(endpoint.url, { signal: AbortSignal.timeout(500) }); } catch { closed = true; }
    assert.equal(closed, true);
    console.log(JSON.stringify({ iteration, closeReturnedBeforeStart: true, httpAfterClose: response.status,
      callbacks, secondCloseShutsListener: closed }));
  } finally { await server.close(); }
}
JS
```

exit0，输出：
```json
{"iteration":1,"closeReturnedBeforeStart":true,"httpAfterClose":200,"callbacks":1,"secondCloseShutsListener":true}
{"iteration":2,"closeReturnedBeforeStart":true,"httpAfterClose":200,"callbacks":1,"secondCloseShutsListener":true}
{"iteration":3,"closeReturnedBeforeStart":true,"httpAfterClose":200,"callbacks":1,"secondCloseShutsListener":true}
```

没有补丁、延迟listen或自定义server。start()在await listen前尚未发布httpServer，close()捕获undefined即返回；原start晚到后赋值，真实POST能执行callback。第二close确实关闭listener。此相邻owner窗口归同一E-26，不累计为三个case PASS。

### 覆盖、去重与未验收

client1034–1054/1126–1168/1171–1248/1729–1758、withTimeout2679–2688及hook-server70–128是双方停止/发布责任；hook-server全文件403行本批分段读至EOF，transport本批1–295，SDK既有loadTimeout测试4669–4683只卡hello后主动close。A/B/C/D组Markdown定向搜索loadTimeout/HostedHookServer/SDK初始化超时无相同trigger；首次误向整个目录搜索导致artifact长行截断，只将随后四组*.md定向检索作为该有限去重证据。旧AR/parallel台账仍missing。一次误用nl输出整个types.ts被截断，只把后来精确读取300–317登记为本批覆盖；不存在SDK通配文件的zsh搜索失败不计阅读。

E-26独立于服务端E-11、provider lease E-24、hook bus E-08/async registry E-22；current count26 confirmed/open，不修复、不升UNI/X/四场景为PASS。MCP晚启动、caller AbortController、真实Gateway/SessionEnd、连接/模型/各初始化await点及重复start仍待联合验。E-01八个unknown业务断言FAIL、worker .js/marker构建前置、SDK entity surface缺失、Linux LIFE/cgroup失败、真实provider局部smoke与部署/历史去重边界沿原记录保留。

本批校验：git diff --check exit0；由于四文档仍为untracked，另用Node直接验证目录恰四文件、26个连续唯一issue heading、fence配对、无尾随空白/冲突、README保留八项业务失败/worker/active。首次直接校验找到新增coverage表格行尾一个空格，exit1，apply_patch去掉并校正hook-server符号行号后重跑通过；两条存档脚本从evidence提取，以node --input-type=module --check检查均通过，未为语法校验再执行行为probe。所有探针均finally关闭实际listener/socket、恢复prototype后退出，无running exec/session；只编辑本组四文档，未build/install/commit/push/deploy，goal保持active/未验收。本轮为新增可复核反例的progress，后续从MCP/caller abort及生产Gateway/SessionEnd的初始化交错继续，不能将该进展标为整体complete。


E-25批次校验：Node直接检查四文档、连续唯一25个issue heading、fence/尾随空白/冲突、README八项unknown业务失败与独立worker前置均通过；从本节提取两条完整脚本仅执行node --input-type=module --check，均语法通过，不重跑行为probe。git diff --check exit0；所有probe已退出，无仍运行的exec/session handle。当前goal active/未验收，三条内存结果只将producer ownership pending细化为FAIL/open，不关闭完整UNI/X/四场景、历史去重、真实provider或部署门禁。下面保留的E-01–E-24收尾属于前一E-08批次，不是当前issue总数。

本批收尾：git diff --check exit 0；untracked 四文档另用 Node 直接检查，目录恰四文件、E-01–E-24 标题连续唯一、fence 配对、无尾随空白/冲突，README 保留八项 unknown 失败与独立 worker 前置。首次纯语法校验误用未启用 experimental-vm-modules 的 vm.SourceTextModule，exit1，未执行 embedded probe；改用 node --input-type=module --check 从 stdin 检查三段存档脚本，连同直接文档检查 exit0。未因该校验重跑行为 probe。wc 实查 scope bundle134、background completion mapper37（旧coverage36已于本批行登记纠正）、hook bus99、native/SDK mapper76、HTTP executor60、command executor68、live bundle175、lifecycle89。工作区 git status 路径/状态与批次开始一致，pnpm-lock 原改动保留；本组仅编辑四份 E 文档，未改生产/测试/依赖/dist，未 build/install/commit/push/deploy。全部 probe 已退出、无待轮询 handle。goal 保持 active，完整四场景、UNI01–08、X10/X11/X12/X13/X15 与真实边界仍未验收，不能将本批 progress 标 complete。
