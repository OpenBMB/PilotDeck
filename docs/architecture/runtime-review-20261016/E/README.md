# E 组 Runtime 审核

审查状态：**已完成本基线E组逐条符合性审查**。实现符合性：**不满足，另有证据不足项**；不能据本文宣布迁移完成或实现通过。goal工具实际仍为`paused`，旧objective未改动；本文件登记用户批准的替代目标及审查结果。

## 10-19 完成标准修正与工具状态

本次用户明确批准的新目标替代此前“有失败不得complete／须等待实现全部通过”的完成标准：完成E组适用协议的逐条符合性审查，映射实际模块、实体、类、函数及行覆盖，以“满足、不满足、证据不足、不适用”四态登记条款、证据、差距、双方责任与修后复验条件。审查完成不表示实现通过；本组不负责修复实现，已证实不符合的条款无需等待整改才能结束审查。停止开放式找bug和重复同类探针，先使用既有材料，补明确的漏审与条款判断。无法取得的环境证据必须记录尝试、限制、结论影响与补证条件；可补齐的代码漏读不能归为环境限制。

首次按本次指令调用get_goal，实际返回status=`paused`，objective仍为“完成E组M09、M17、M19–M21及X10/X11/X12/X13/X15的逐模块、逐类、逐函数、逐行审核与契约验收，登记真实覆盖、统一问题记录和可复核证据；只读生产代码及测试，审核文档限docs/architecture/runtime-review-20261016/E/，明确失败、阻塞及未验收项，不以盘点或局部测试替代完成。”工具仅支持状态更新，不支持原地修改objective或恢复paused。本组采用本README登记替代关系与交付标准的方式，未调用complete旧目标、未创建替代goal、未虚报工具状态。本次明确继续指令是当前审查工作的授权；工具仍paused与本文当前审查完成分别报告。

原分工/worktree/权威协议索引、63单元/126检查点、X01–X15、UNI-01–08及四场景保持。E负责范围外项目明确交由对应组，不能以不适用掩盖跨组端点。coverage.md保存符合性矩阵和覆盖处置，issues.md关联违反条款且保留全部26项及原证据，evidence.md区分stub、真实provider、传输、隔离、跨重启。本README分别报告审查完成状态与实现符合性。只有所有适用条款/代码覆盖有可复核处置、无未说明漏审、跨组责任对齐后，才能声明审查完成；不符合与证据不足允许作为最终审查结论。下方历史“active/未验收/需关闭finding”只描述当时实现验收标准，不再作为本次审查完成的前提，所有失败和原始证据仍有效保留。

## 10-19 本基线审查结果

当前判定入口为[coverage逐条矩阵](coverage.md#10-19-当前符合性判定入口)，依据ME唯一权威索引逐主题及细分字段/方法语义/查询/恢复/扩展/SDK条款登记实现、函数与行范围、四态、证据、责任和复验条件。63单元/126检查点保持：E为15单元/30检查点，其余48单元/96检查点明确分配A/B/C/D；E的30项为**满足9、不满足19、证据不足2**，满足只限行内命题。X01–X15全部有处置，E主责五边均不满足；非E主责边保留两端职责及E接线责任，没有代签他组。UNI的56格经本轮manifest复核后为满足13/不满足37/证据不足6；四场景28格为满足1/不满足21/证据不足5/不适用1（M20一次性CLI无长期service卸载）。这些是不同维度，不相加为通过率或测试总数。

协调复核修正：[A2A/manifest实质判定](coverage.md#协调复核目标与运行行为分开)现将ME:433–451的A2A目标实现判为不满足，并拆为T1–T5；只有当前未启用接口的在途运行行为R不适用。ME:157–175的C-MANIFEST及MF-01/02/03/05/06/07改判不满足，列出E七个装配边界实际记录、已有校验与缺失项，不再以“尚未联合认证”代替静态核查。HTTP binding已有contract/implementationId/必需method检查、D执行provider已有contractVersion等局部事实明确保留。两类目标差距登记[issues目标差距索引](issues.md#10-19-协调复核的目标差距)，不新增行为finding。审查完成声明以适用目标正文及所列代码范围实质处置为依据，计数/链接检查只验证文档一致性，不代替符合性判断；其余专项没有在本轮重审或升级。

[issues条款关联表](issues.md#10-19-条款关联与责任处置)覆盖E-01–E-26，全部confirmed/open原样保留；[evidence稳定目录](evidence.md#evidence-register)保留26项证据引用、原失败和fixture边界，另将真实provider、stdio/TCP/WS/HTTP、文件/worker、Linux/nsjail、cgroup和部署分别列出。E-22原输出在问题正文有记录，但独立完整脚本/原stdout未找到，已明确降低其行为复核强度，不补造原始工件。指定sandbox规范和旧AR/coverage/PARALLEL missing、完整built一致性/部署、部分联合行为与兼容组合均最终记证据不足及补证条件；SDK entities源码/导出缺失是目标能力未实现，不是环境skip。

历史“未读”已与后续EOF/符号覆盖逐项核对：SDK client、初始化server、Gateway/资源树、协议validator、public-host选中adapter等已读范围保持；E装配之外的M04/M05/M07/M12/M14/M15内部明确交原责任组，不随入口自动算E全文。全provider/冻结版本/完整动态矩阵的缺失明确列为证据不足，没有把可读代码漏审伪装成环境问题。本轮定向重读6个小入口及hook drain/registry片段，以核对满足命题和既有反例，未扩大找bug或重复suite。

本轮仅更新本目录四份Markdown；未修实现、测试、依赖、dist、公共规范，未构建、安装、启动探针、提交、推送或部署。HEAD仍`44440c9fd23eacc73d0826e662f746bd28da5aa1`，原dirty工作保留。文档计数/唯一ID/链接锚点/代码围栏/空白及核心EOF检查已执行，检查点计数30/30、问题26/26、证据目录26/26。这里的完成仅指在该dirty基线及明确缺证条件下的E组审查处置齐备；实现整改、产品验收、历史问题统一去重及部署补证均未完成，也不在本次自动执行范围。

## 边界与基线

- 唯一审核 checkout：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。
- 基线 HEAD：`44440c9fd23eacc73d0826e662f746bd28da5aa1`；实际审核对象是其上已有 dirty working tree，不是纯 HEAD。
- 范围：M09、M17、M19、M20、M21.a/b/c；X10/X11/X12/X13/X15。
- 生产代码、测试只读；本组写入仅限本目录四份 Markdown。未修复、提交、构建共享 dist、部署或清理工作区。
- 既有 staged/unstaged/untracked 工作均保留。恢复上下文后再次检查发现大量文件已由 untracked/unstaged 变为 staged，另有 `pnpm-lock.yaml` unstaged 修改、A/C 组文档新增；这些不是本组操作。提交状态变化本身不证明内容相同，受影响代码须在最终封板前重读。
- Node `v22.23.3`。早期本 checkout 无本地 node_modules，测试借用主 checkout 的依赖解析。10-17 续审时本地 node_modules 和 dist 已存在（目录/sidecar CLI mtime 分别为 15:28/15:48），并非本组创建；本批直接使用 pnpm exec tsx，未安装依赖或构建 dist。既有 built 产物与 dirty 源码的一致性未核实。

## 结论边界

初始批次已确认十四项：E-01 未知结果被宿主确定结算；E-02 async hook 旧句柄删除替代注册；E-03 sidecar 终态后同 operation 重复 execute 再执行；E-04 post-turn 回调抛错泄漏 workspace 占用；E-05 SDK runs.result 分页丢失 projectKey；E-06 SDK runs.result 静默吞掉 durable event gap 并返回 completed；E-07 sidecar accepted response 投递失败后 operation 残留为 running；E-08 SessionInteractionBundle 共享 event bus 被子 runtime dispose，主 runtime 的尾部观察事件丢失；E-09 HookRuntime 在取消后仍执行后续 callback hook；E-10 TraceStore flush 等待期间新增 overflow 范围被清空；E-11 session 工厂 handle 释放遗漏 Session/TurnRunner，关闭后仍保存迟到标题；E-12 失败 turn 的 Registry 结果被兼容 completion 覆盖，SDK 实时查询 failed、持久查询 completed；E-13 live dialog 消费后恢复确认失败，原生工具 Promise 悬空且重试无法交付；E-14 项目资源包同步disposer异常跳过后续释放，标disposed后旧model仍可接单。证据见 [issues.md](issues.md) 和 [evidence.md](evidence.md)。E-01 八项中没有自动重试；E-03 的已完成重复执行及 deadline failed 后再执行已复现；E-10 只证明追踪丢失证据不完整，未证明业务数据丢失或错误宣称可重建。

追加E-15/E-16后已确认共十六项：E-15会话执行句柄创建成功后generation marker写入失败，局部lease未释放；移除文件故障后同session仍被生产Host拒绝为session_conflict。E-16 LocalGateway先等待后台child持有的provider lease，给child发abort的项目shutdown却在后面，停机无法推进；公开stop-task取消后才完成。初始批次十四项全部保留，详见问题与复跑证据。

最新追加 E-17 后已确认共十七项：`ProjectSessionFactory.createSession()` 在 admission `storage.restore()` 失败时只释放 prepared resources，不释放已创建 storage；同一 storage 走普通 `resumeAgentSession()` restore 失败则会释放。E-17 是 M21.b 初始化回滚缺口，与 E-11 handle/Loop disposer 遗漏、E-15 execution lease marker 失败分别保留。

最新追加 E-18 后已确认共十八项：sidecar 输入 EOF 后只 detach transport，不 abort active operation 或收口 pending module call；等待 abort 的 Loop 使 `serve()` 悬挂且无 terminal。E-18 是 M17/X12 transport-to-owner drain 缺口，独立于 E-07 accepted-send failure、E-03 重复执行和 E-16 LocalGateway 停机顺序。

最新追加 E-19 后已确认共十九项：`queryRuntimeTrace()` 在省略 `workspaceId` 时扫描并合并同 `sessionId`/`turnId`/selector 的多个 workspace，完整记录仍可被错误报告为 `complete`/`reconstructable=true`。E-19 是 M19/M20/X13 的 workspace scope 隔离缺口，显式 workspace 查询仍保持各自边界。

最新追加 E-20 后已确认共二十项：生产 `RuntimeEntityStore` 以单个 Gateway 进程共享，`EntityQuery`/`entitiesQuery` 只按 `sessionId` 过滤；同一 Gateway 中两个 project 使用相同 session key 时，查询返回两个 project 的 execution entity history，记录没有 project/workspace 身份。E-20 是 M19/M21.c/X13 的 generic entity project-scope 缺口，独立于 E-19 的 TraceStore 跨 workspace 查询。

本轮续审新增 E-21：`RuntimeEntityStore.query()` 在按 `sessionId` 过滤记录前，先以整个进程级 store 的冲突、溢出和 producer sequence 状态构造 `reasons`；因此一个 session 的 entity conflict 或 buffer overflow 会使另一个无关 session 的查询返回 `incomplete`。E-21 是 E-20 scope 过滤问题之外的跨 session completeness 污染。

当前问题台账为 E-01–E-26，全部 confirmed/open；E-24 为 public-host 未启动 model stream lease 释放缺口，E-25 为 child/remote observation 共享 producer 却独立计 owner 导致提前 ended/complete，E-26 为 SDK 初始化停止后仍继续提交/晚发布 hook或MCP listener，详见本文末和 [issues.md](issues.md)。已读代码与未读范围见 [coverage.md](coverage.md)。函数体已读只代表静态覆盖，不等于所有契约通过。历史 728 测试、126 检查点和迁移文档中的历史已验证均不作为本轮 PASS。

本轮新增 E-22：`HookRuntime.dispose()` 先 dispose `AsyncHookRegistry`，已开始但尚未返回 async hook 输出的 `run()` 随后尝试注册 pending hook 并抛出 `Cannot register an async hook; registry is disposed.`；dispose 自身完成但在途 run 未排空。E-22 是 M09/X10 的 async-hook drain 顺序缺口，独立于 E-08 共享 observer bus 截断和 E-09 取消后继续接纳后续 callback。

旧 AR、旧 coverage/PARALLEL 原记录不可访问，延续 DOC-03；新发现暂用 E 本地定位，统一去重尚待可访问原台账。既有 MC/TRACK/SEP/CG/CONTRACT 状态不在本组变更。

## 尚需完成

已补读 transport client/composition/ledger、Gateway submit 及清理接线、hook executors 与 async registry，并复现 SDK durable gap 及 accepted-send cleanup；公开 replay/projector/artifact Port 和 SDK live transport 的 focused tests 亦已重跑。coverage.md 已按模块登记内部卡、UNI-01–08 和四种生命周期场景的现有证据与缺口，表格填完不等于行为验收。核心生产文件的静态范围已按实际 EOF 校准；剩余工作是各模块实际装配及四场景反例闭环、E-01–E-24 关闭/去重、受影响代码最终重读和外部门禁；指定sandbox规范仍missing。源码 stdio/TCP 子进程、TCP restart、RunRegistry 多进程已执行；built dist、真实 provider、nsjail、生产部署未整体验收，后文 Linux/provider 局部结果分别保留。

10-17 追加：X10 host lifecycle/dispatcher/HookRuntime 组合、X11 consumer close 排空、X12 TCP close 与既有 built restart、X13 flush 交错、X15 Registry 状态演进均已补证。既有 built TCP 套件通过不证明产物匹配当前源码，也不关闭 built 验收；Registry 三项直接 worker 测试仍缺编译文件。目标保持 active；四生命周期场景与五条 X 边均未整体通过。

续补：实际 LocalGateway sidecar 装配5/5、启动/停机清单与 session lease 回滚7/7、筛选真实工厂 generation/启动失败/清理失败3/3；另有 native command 取消探针通过。模型/provider 仍为 fixture。启动工厂异步发起 rollback 后立即抛原错误；稳态 dispose 对步骤错误 warn 后继续，不能把返回完成当成全部资源释放成功。E-10 完整可复跑命令已登记并再次复现，未增加 finding 数或沿用局部通过关闭验收。

继续补证：Gateway dispose等待project/reload/invalidated generation三项3/3；SessionRouter六项加lease/subagent bundle三项，组合9/9。HTTP真实localhost取消与agent/prompt注入runner取消结果已登记。迁移方案、lifecycle、ACP、AgentLoop开发SOP、module-entity和SDK SOP正文均已补读；仍缺指定 sandbox 规范、完整生产资源树、真实 provider 和既有 finding 的关闭条件。

本批续审：AgentSession 1–412、TurnRunner 1–961 和 completion fence 测试体1–157补齐；responsibilities 1–313全文已读。E-06追加六种分页故障，全部仍返回completed，重叠页还重复拼接文本；是注入协议响应，不声称FileRunRegistry实际产生这些页。E-11经真实createGateway默认工厂/SessionRouter/closeSession复现：handle与scope已disposed，transcript.close/loop.dispose仍为0，标题signal未abort，放行fixture标题后metadata从2增到3。只增加本地finding，未修复代码、关闭验收或累计探针为测试case。

门禁续补：E-11初始化回滚同样遗漏Loop/writer释放。runtime bundle+fence13/13、既有built stdio/TCP runtime-subprocess2/2通过；八个关键文件内存转译与既有JS文本一致，但完整传递依赖/产物仍未认证。真实provider已实际尝试，均未成功；正式Handle探针有跨进程producer/attempt记录，但HTTP200/incomplete并保存error，不能算成功重建或provider验收。nsjail三项全部因macOS skip，生产部署未执行；目标继续active/未验收。

本批续证：E-12经真实localhost WebSocket、生产Session工厂/TurnRunner、Gateway、FileRunRegistry和SDK复现。注入Loop抛错后Transcript结果为error，同run实时result=failed、durable result=completed/finishReason=model_error，第二个Registry实例重读文件仍completed；不是丢页或并发竞态。module-entity 1–690及SDK SOP 1–953正文阅读现已补齐；生产实现其余逐行覆盖、四场景和跨边联合复验仍未完成。探针不增加137历史case统计，也不关闭既有finding。

继续补证：E-12外部取消变体经生产源码stdio子进程确认，model Port收到abort、Transcript/Registry/durable=aborted，但live=completed/aborted_streaming；model仍fixture。InProcessGateway 1–3601、GatewayWsConnection 1–647、frames 1–166剩余阅读补齐，另补五个Gateway coordinator/observer及其Port；静态全文覆盖不代替行为通过。交互/替换/手动compaction/WS断连/dialog lease五文件10/10通过，未关闭E-12；完整工厂资源树、四场景和真实provider等门禁仍open。

10-18续证：E-13经createLocalGateway默认Session/AgentLoop及真实request_user_input工具复现；公开recovery-only store的list故障使响应reject、bus/store清空、重试delivered=false，工具仍等待。abort后300ms turn/abort未结束，dispose再观察300ms仍pending；探针显式退出，未声称正常排空。模型为fixture、未强制指定sidecar传输。既有正常输入对话测试1/1通过；M20真实sink/query临时文件11组失败分支均保守返回incomplete/unavailable、reconstructable=false。两者均不累计137历史case，也不关闭finding或外部门禁。ProjectSessionRuntimeBundle 1–891、dialog channel/journal/store正文已补齐；其余生产资源树和完整四场景仍未完成。

同批续补：ProjectSessionFactory1–361、SubagentSessionHost1–289全文已读，释放owner分析仍指向E-11。M20另补五组Context链/来源故障与九组CLI非法参数，均按对应reason拒绝重建/查询；Context链探针本身无provider，仅验证新增错误reason，不作为完整重建通过。producer ended水位尚无合法生产反例，保持pending。

10-18资源树续审：ProjectRuntimeRegistry1–1980、createLocalGateway1–2014、ProjectRuntimeResourcesBundle1–440及model/execution/router/memory/context五个子bundle全文补齐。公开custom-router同步dispose抛错复现E-14：world/model/memory释放计数0，重复关闭不补偿，直接local.dispose正常返回但runtime已标disposed、保留model registry还能产生stream event；异步拒绝对照则三项全部释放。模型/memory仍fixture，无外部调用；既有幂等与async失败测试2/2通过但不覆盖该反例。仅登记审计，不修复；后台subagent shutdown等资源树分支仍待生产链验证，整体未验收。

中断恢复续证：E-01–E-14及原证据全部保留，systemError/cyber policy 403不计通过或完成。本批公开createLocalGateway/Registry/SessionExecutionProviderHost装配，临时generation路径预建为目录，实际writeFile报EISDIR：create=1、handleDispose=0、project sessionLeases=0；删除目录后同session重试仍session_conflict。最终local.dispose通过fixture provider全局清理关闭该句柄，进程正常exit0；不将该清理冒充创建失败回滚成功。E-15与D/SEP-08全局Host停机分开登记。真实provider、built dist完整一致性、Linux/nsjail、deploy、四场景及X10/X11/X12/X13/X15仍未整体验收。

后台停机续证：E-16经生产LocalGateway/default Session/AgentLoop/agent工具和后台fork复现，模型仅fixture。父turn已完成，child正常等abort；local.dispose后300ms仍pending且child signal未abort；调用已有gateway.stopBackgroundTask后child退出、原dispose完成。OneShotSubagentPort1–545、SubAgentSession1–457、SubagentProviderRegistry1–473全文补齐，明确provider lease与后台controller的不同owner；静态/动态证据不关闭真实provider和全部四场景。E-11/E-06既有反例仍open，不以本批无关PASS覆盖。

E-11/E-06继续补证：实际LocalGateway项目session的handle重复dispose、项目lease归零及local.dispose后Loop.dispose仍0，手动Session.dispose才1（Loop为内部fixture、未执行turn）；生产FileRunRegistry正常保存的完整run在临时快照删seq1/删全events后，真实Gateway/SDK分别把tail/空输出仍报告completed（文件故障注入、内嵌transport）。不增加finding，E-11/E-06保持open，真实崩溃/网络链仍待验。

生产观测来源补证：公开execution_entities查询的正常路径为create started/confirmed+dispose started/confirmed，且仅标process_local；E-15 marker写失败路径只出现create started/confirmed，没有dispose，实际handle释放计数仍0，最终由全局provider.dispose清理。观测记录不替代lease/资源权威状态，X13只取得局部关联证据；真实跨进程持久观测、四场景和X10/X11/X12/X15仍未通过。

恢复后定向复跑：SessionRouter替换2/2、ProjectSessionFactory失败回滚2/2、SessionExecution registry/lease2/2、RuntimeObservation14/14、SDK gap/durable2/2、项目资源生命周期3/3均exit0。它们是局部对照，分别不覆盖E-11 Loop disposer遗漏、E-15 acquire后marker失败、E-06真实缺序、E-14同步disposer短路；完整验收状态保持未通过。

## 10-18 封板门禁补充

上述定向复跑全部 exit 0，但只验证局部合同，对照使用 fixture 或注入资源，不是 E 组整体验收。既有 `dist` 上的 built stdio/TCP fixture subprocess 检查为 2/2，未由本组构建，不能证明 dirty source 与完整依赖树一致，也不能升级为真实 provider、生产部署或完整 built acceptance。nsjail 检查为 0 pass、0 fail、2 skip，原因是当前环境 Darwin arm64 且未设置 `PILOTDECK_NSJAIL_ROOTFS`；skip 是环境阻塞，不是通过。

因此本组仍为 active / 未验收。真实 provider、完整 built 一致性、Linux/nsjail、生产部署、历史 AR 去重，以及四种生命周期和 X10/X11/X12/X13/X15 的整体闭环均未完成。

10-18 最后静态/观测补证：M19 producer-ended 水位在 bounded sink overflow 下可被一并丢失，M20 查询返回 `incomplete`/`reconstructable=false` 并报告 `producer_end_missing`；该结果支持 fail-closed 边界，不关闭 E-10。M21.c SDK public surface 的 index、embedded、session-store、hook/MCP server 与四类 dialog renderer 已读全文件，但它们不改变 E-05/E-06/E-12 的 durable run 缺口。四种生命周期及 X10/X11/X12/X13/X15 仍保持 active / 未验收。

10-18 最新局部复跑：sidecar 核心 5/5、RuntimeObservation/TraceStore 19/19、项目资源/ProviderRegistry/BackgroundTaskRuntime 39/39、AgentSession runtime bundle/Session factory 18/18 均通过源码模式局部测试。它们分别补充协议状态、观测完整性、generation/rollback/后台任务和注入资源回滚证据，但不覆盖 E-01/E-03/E-07/E-18/E-22/E-23、E-11/E-14/E-16 反例，也不改变真实 provider、完整 built、Linux/nsjail、部署和五条 X 边的未验收状态。

10-18 M21.c/X15 spot check 继续保持同一边界：SDK durable-result/Gateway facade 正常用例 `3/3` 通过；实体 SDK 测试仍因 `packages/sdk/src/entities.js` 缺失在收集阶段失败；源码模式 RunRegistry 的三个跨进程用例仍受 worker `.js`/ready-marker 前置限制。既有 loader 继承子进程 `12/12` 只属于 FileRunRegistry/Gateway 局部合同，不构成 SDK、整机崩溃恢复或 X15 整体验收。

10-18 SDK client 续审：围绕 `packages/sdk/src/client.ts` 的入口校验、Query/session 生命周期、run/resource facade 和 client-side renderer/MCP 边界完成定向复核；`packages/sdk/test/transport.test.ts` 全文件复跑为 `121/121`。生产 facade probe 还确认 `runs.abort` 的 wire 请求缺少 `projectKey`，但 Gateway `abortTurn` public contract/实现目前同样不消费该字段；因此只登记为 X15 scope 闭环待证，不新增 E finding。E-05/E-06/E-12 与实体 SDK 缺失阻塞保持；client.ts 全文件逐行封板仍未完成。

10-18 M17/E-23 终态分类复跑：sidecar focused suite `20/20` 通过，覆盖 failed、cancelled、result_unknown、deadline、pending module-call、replay 和 duplicate/identity fencing。该套件只断言 wire terminal/outcome，不检查 server 私有 retention maps；E-23 的 operations/requestOperations/streamDeliveryChains/replay 终态清理仍未验收。

10-18 M17 新增 E-23：20 个正常完成 execute 后，sidecar 的 operations、requestOperations、streamDeliveryChains 和 replay stream 均保留 20 项；EOF 只清理 streamConnections。该正常终态 retention 缺口独立于 E-03 重复执行、E-07 accepted-send failure 和 E-18 EOF 活跃 operation 不排空，M17/X12 的 retention/主动卸载仍未验收。

同批 M21.c/X13 SDK entity 阻塞复核：`packages/sdk/src/entities.ts` 与 `execution-entities.ts` 当前不存在，依赖它们的 `tests/tool/session-execution-entities.spec.ts` 在源码模式收集阶段以 `ERR_MODULE_NOT_FOUND` 退出（0 tests）。因此实体查询/执行历史的 SDK surface 尚未实现或可运行，不能把测试源码中的断言视为覆盖；该结果继续保留 M21.c/X13 未验收，不新增 E finding。

同批 M19/M20 并发 flush 续证：capacity=1 的两个 producer 交错写入并同时 flush，JSONL 重复写入同一 integrity gap；随后一个 producer 的 started/业务/ended 全部溢出，查询保守返回 `incomplete`/`reconstructable=false`，但不会为完全没有普通 record 的 producer 单独生成 `producer_end_missing`。该证据收窄 E-10 的 overflow/watermark 记账缺口，不新增 finding；M19/M20/X13 仍未验收。

同批 M17/X12 EOF 续证：pending `module_call` 在输入流关闭后没有被拒绝，`serve()` 300ms 内仍 pending，输出只有 accepted 与 module_call，无 terminal；这与 active Loop EOF 探针共同证明 transport EOF 不等于 operation/pending-call drain，继续保留主动卸载未验收。

同批完整 sidecar 局部套件为 `20/20` 通过；它覆盖显式 cancel、resume/status、重复 execute 和 deadline，但没有 EOF 自动 abort/pending-call 收口断言，故不覆盖上述反例。

10-18 M21.a scope/registry/router/continuation 窄复跑为 `43/43` 通过，覆盖 child-first disposal、lease/generation replacement、factory rollback、Router replacement/shutdown 和 continuable child drain。该结果只闭合 deterministic 局部合同；生产 `createAgentSession` 的 Session/TurnRunner/Loop disposer 仍落在 E-11 已确认缺口内，本轮不新增重复问题，真实 provider、完整 Gateway 资源树及 X10–X15 整体门禁继续未验收。

继续补读 M17 capability/context/event/LLM/permission/steer/turn 端口及适配器：相关生产文件已按实际 EOF 逐行覆盖；两批窄套件合计 `62/62` 与 `73/73` 通过，覆盖 host module method gating、batch/result identity、permission/plan state、model prepare/stream/close/settle、steer receipt 和 durable wrapper。`materialize_prepared_request` 与 `settle_invocation` 的 host call 没有 AbortSignal，但现有调用顺序把它们放在 stream 后的重物化/结算阶段；C 组已有取消/期限证据未证明由此造成整条取消链路失败，因此登记为 X12/X15 的未闭合语义边界，不新增 E finding。

10-18 M09/M21.b 生命周期组合续证：`gateway-runtime-refresh-bundle`、`project-router-runtime-bundle`、`project-session-runtime-bundle`、`local-gateway-lifecycle-bundle` 与 `plugin-registry-lifecycle` 定向执行 `20/20` 通过。结果覆盖 watcher/config subscription 释放、LocalGateway teardown 顺序与幂等、Router shutdown owner、session lease rollback、plugin generation replacement、same-name retirement 等局部合同；不覆盖生产 generation/resource-tree 的 E-11/E-14/E-15/E-16 反例，也不改变 X10/X15 的整体未验收状态。

同批补充 M09 interaction surface：SessionInteractionBundle、Gateway elicitation/permission channel、interaction profile/deadline 与权限生命周期定向执行 `35/35` 通过。结果覆盖 deterministic/disabled/Gateway provider 选择、scope attach rollback、pending request 在 dispose/timeout/abort 时的 fail-closed 收口、late answer 丢弃、reconnect payload 脱离 AbortSignal 及 exact registration handle；仍不覆盖共享 HookExecutionEventBus 截断、取消后的后续 callback admission、Gateway durable dialog ack 或跨进程真实取消，X10/X11/X15 继续未验收。

后续定向补证：M17 checkpoint/seed/budget、M21.c SDK session-store/embedded/hosted surface 与 M21.b/c MCP/hook projection 读取至实际 EOF。源码模式测试批次为 `32/32`（checkpoint、seed-read、预算、session-store、packed SDK LocalGateway/embedded/MCP/callback-hook、projection checkpoint）和 `12/12`（MCP runtime/registry/bundle、hook projection），均通过。packed SDK 可在真实本地 Gateway 上完成查询、embedded endpoint、MCP tool 与 callback hook；session-store 仍是 append-only mirror，Gateway 保持 transcript/结果权威。budget port 在 `evaluate_request_budget` 边界剥离 `AbortSignal`，登记为 X12/X15 提交后取消语义待闭合，不新增 E finding；E-05/E-06/E-12、E-13/E-14/E-16 与跨进程/生产门禁继续未验收。

M17 transport/observation 续证：`module-protocol`、`session-operation-ledger`、`stream-replay-store`、`runtime-observation` 与 `observation-transport` 定向批次 `27/27` 通过。覆盖 operation final/reconcile、deadline 前拒绝、status/resume/ack、durable terminal replay、binding/sequence/TTL、producer retain/release 以及 pending observation flush 不阻塞业务完成。`ModuleOperationHost.accept()` 与 `InProcessModuleAdapter.execute()` 仍允许同一 operation 再进入 handler，属于 E-03 已登记的重复副作用；终态 operation/replay retention 仍由 E-23 覆盖，未新增 finding。

M19/M20 trace/CLI/subprocess 续证：`E-observation-review`、`trace-store` 与 `runtime-subprocess` 共 `21/21` 通过。覆盖 built stdio/TCP subprocess 的 provider attempts、owner receipts、Context 与 CLI 查询关联，以及 snapshot/correlation/disabled storage、malformed Context、replay/order、producer end/loss、selector ambiguity 和 workspace identity。正常及 fail-closed 分支证据增加，但 E-10 flush 交错、E-19 省略 workspace scope 的聚合、dirty source 与 built 传递依赖一致性、真实 provider/deployment 门禁仍未验收。

同批 M17 EOF 探针补证：sidecar accepted 后关闭输入，active Loop 等待的 abort 未触发，`serve()` 在 250ms 内仍 pending；这确认 transport EOF 不等于 operation drain，继续保留 X12/M17 主动卸载 pending。

同批 M19/M20 scope 续证：两个 workspace 写入相同 `sessionId`/`turnId`/`logicalCallId` 的完整 snapshot/provider 记录时，显式 `workspaceId` 查询分别得到各自 `complete`/`reconstructable=true`；省略 `workspaceId` 的 turn/model 查询却合并两个 workspace 的记录与 provider log，仍返回 `complete`/`reconstructable=true`。该行为违反既有 workspace/session/turn 存储隔离，新增 E-19；M19/M20/X13 仍未验收。

## 10-18 远端门禁续证

在 `jinan40` 只读检查到一个可归属当前 HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1` 的 Linux x86_64 归档 `/tmp/pilotdeck-d-current-20261018-full-artifacts`。其 `summary.json` 为 `overall=FAIL`：68 个 mandatory case 中 `62 PASS/2 FAIL/3 NOT_RUN/1 N/A`；失败为 `LIFE-GATEWAY-CANCEL` 与 `LIFE-UNKNOWN-EFFECT`，均出现恢复时 `Unpaired tool result: command` / `agent_invalid_state`。这只能补充 Linux/nsjail 与当前基线的失败边界，不能关闭 E-11/E-12/E-16 或 X10–X15。

同一归档的 real-model smoke 明确为 1 skip，原因是未设置 `PILOTDECK_ACCEPTANCE_MODEL_URL`。本地 real-provider 相关环境变量均 absent；因此仍无真实外部 provider 结果。Infra `appctl auth status` 显示 `logged_in=false` 且 token 已于 2026-10-17 过期；未执行申请、构建、发布或线上修改。历史 AR/parallel 原始台账仍不可访问，不能用 A/B/C/D 文档或远端归档代替统一去重。

同一 Linux checkout 的只读定向复跑为 77 tests：75 pass、0 fail、2 skip；Session/lease、资源生命周期、Router replacement、RuntimeObservation/TraceStore、Gateway fence/registry、sidecar ledger/transport 均通过局部合同。两个 skip 是 nsjail 集成；即使设置远端已有 rootfs `/tmp/pilotdeck-rootfs-acceptance-20261007-v3` 后重跑，仍报告 `nsjail executable is unavailable: nsjail`。该结果不能关闭 E 的 nsjail、真实 provider、取消/unknown-effect 或四场景/X10–X15 门禁。

随后在同一远端 checkout 使用真实本地 vLLM provider `http://127.0.0.1:52009/v1`、模型 `qwen3.6-35b-a3b`、rootfs `/tmp/pilotdeck-rootfs-acceptance-20261007-v3` 和真实 nsjail（`LD_LIBRARY_PATH=/home/liyishan/.local/lib`）运行 model smoke：`MODEL-A`、`MODEL-B` 并发项目与 `MODEL-RESUME` 均 PASS，测试 1/1、exit 0。该 smoke 未配置 cgroup root，因为此前 delegated service 已结束并导致 `ENOENT`；所以只补足真实 provider/rootfs/session resume 局部证据，不关闭 cgroup、LIFE 失败、历史去重或部署门禁。

随后使用当前用户可写的 `app.slice` 作为 cgroup 父层重跑 nsjail 集成：文件/进程隔离与持久状态为 PASS，delegated cgroup 限额为 FAIL。失败原因为 nsjail 向临时子 cgroup 的 `cgroup.procs` 写入返回 `Permission denied`。因此 Linux nsjail 隔离路径已有真实 PASS，但 cgroup enforcement 仍未通过，完整 sandbox acceptance 继续未验收。

同一远端以显式 Node 22、真实 nsjail/rootfs 环境重跑 `tests/cli/session-sandbox-cancellation.spec.ts`，结果为 1 fail；`LIFE-GATEWAY-CANCEL` 与 `LIFE-UNKNOWN-EFFECT` 仍在恢复 turn 报 `agent_invalid_state` / `Unpaired tool result: command`。测试使用注入的 `CancellationModel` fixture，不能作为真实 provider 生命周期结果；该复现只加强 Linux/nsjail 边界证据，E 组仍 active / 未验收。

10-18 M09/M21.b 定向组合复跑：SessionInteractionBundle、callback/command hook、FileChanged、LocalGatewayLifecycle、GatewaySubagentRuntime、BackgroundTaskRuntime 共 `30 tests / 30 pass / 0 fail / 0 skip`。该批证明正常 attach、scope rollback、hook in-flight drain、FileChanged 投影及 watcher/provider teardown 的局部组合可运行；不覆盖 E-08 共享 HookExecutionEventBus 被子 runtime dispose 截断、E-09 取消后串行 hook admission 未停止，也不替代真实 provider/跨进程停机证据。

同批 M21.b 资源/执行提供方批次为 `39 tests / 36 pass / 1 fail / 2 skip`。失败项是 session-execution-provider 测试将异步 `fs.readFile()` 传给同步 `assert.throws()`，导致 `Missing expected exception` 并留下 unhandled rejection；按正确 await 语义重跑生产 createNodeSandboxedFsPort 后，越界读、越界写均被拒绝，工作区内写读通过。两个 skip 为本机 Darwin/nsjail 集成前置缺失。该批不新增 E finding，也不关闭 E-14/E-15/E-16。

最新跨边窄复跑再次确认 E-01：`D-sidecar-unknown-failures.spec.ts` 八项全部失败（`Missing expected rejection`），原因是当前 `TurnRunner.runExecution` 将 sidecar 的普通 transport/ledger Error 归一为 error turn_result 并发布 `turn_completed`；恢复前三项未重复 execute，其余模式各执行一次。同期 TCP/consumer-close/finalization/session-router 局部用例通过；RunRegistry 三项跨进程用例仍被缺失 `.js` worker 或 marker timeout 阻塞，另行归为构建前置，不作为产品失败。

通过子进程继承内存 ESM resolver/tsx loader 复跑 `tests/gateway/run-registry.spec.ts`：`12 tests / 12 pass / 0 fail / 0 skip`。该批恢复了 concurrent Gateway processes、dead-owner restart、live-owner handoff、late abort terminal、accepted replay、delivery failure、durable failure 和 paging 的源码 worker 证据；不等同整台 Gateway/真实 provider 部署验收，也不关闭 E-05/E-06/E-12 或 X15 的投影缺口。

X13/M19–M20 窄套件复跑为 27 个测试目标：26 pass、0 fail、0 skip；`tests/tool/session-execution-entities.spec.ts` 在收集阶段因 `packages/sdk/src/entities.js` 缺失退出 1。TraceStore、RuntimeObservation、observation transport 通过项继续证明 bounded overflow、producer release、identity/Context 缺口和 query fail-closed 的局部合同；SDK entity surface 仍未实现或可运行，不改变 M21.c/X13 未验收。

10-18 补齐遗漏入口逐文件复读：M09 executor/AsyncHookRegistry/parseHookOutput、M21.b interaction/compaction/replacement/elicitation coordinator、M17/M21.a runtime dependency/capability composition、M19/M20 Context/commit/checkpoint/interaction adapter 均按实际 EOF 登记到 coverage.md；对应源码定向组合 `24/24` 通过。该批只补齐静态函数覆盖和 deterministic/local composition 证据，不改变 E-01–E-23 的问题状态，也不关闭真实 provider、跨进程、Linux/nsjail、deployment 或 X10/X11/X12/X13/X15 整体门禁。

10-18 M17/X11 commit、Context 与终态合同补读：对应源码定向批次 `93 tests / 93 pass / 0 fail / 0 skipped`、exit 0，覆盖 receipt owner、候选隔离、Context revision/reservation、端口 identity、unknown capability、生命周期错误优先级、单次终态和有界 recovery。命令与静态范围见 evidence.md/coverage.md；该批仅补强 deterministic/local 合同，不关闭 E-01/E-03/E-12、真实 provider/跨进程 Gateway/SDK 或 X11/X15 整体验收。本组继续 active / 未验收。

10-19 storage flush/dispose、持久订阅、runtime、projection/checkpoint 与 writer 释放链已逐函数/行补读。E 独立内存探针确认 storage dispose 两次后 binding inactive，迟到 metadata 仍使 runtime=2/durable=1；补强 E-11，不新增 finding。只读对照 A-DISPOSE-001 的正式 factory/title 四案，区分 native 的 memory-only append 与显式 writer 的文件重建，不继承 A 通过数。Gateway 删除/替换、父子会话和完整 late-save drain 仍缺联合证据；coverage.md 已登记下一步未读行、四场景、UNI/X 门禁。此前八项 unknown 业务失败与 worker `.js`/marker 构建前置分别保留；本轮未重复已有套件，goal 继续 active / 未验收。

同轮补齐 runtime envelope/domain validator 126/694 行、provider lifecycle 测试 965 行、sidecar deployment 测试 777 行、real-compaction 472 行及 seven-slot 2011 行的函数/分支覆盖；均未据此新增测试通过。seven-slot 的 real-model 分支提前 return，不包含后续 deterministic SOP/compaction/restart，port-cleanup 不等于业务 owner 排空。入口与传递 fixture、四场景和 UNI/X 剩余门禁继续分开登记，E-01–E-23 保持 confirmed/open。

10-19 Router/native-storage 内存 probe 新增关闭、shutdown、dirty replacement 三路径与直接 Session 对照（exit 0，不计测试 case）：前三条返回后旧 handle/scope disposed、storage 释放一次，但 title 未 abort、writer.close/loop.dispose 均零；放行标题后旧 runtime 各多一条 metadata、durable 零条。replacement 新 runtime 仍空，未观察到新 generation 污染。直接 Session 对照取消 title 并关闭 writer/Loop，却不释放 handle/scope/storage，不能替代完整树。E-11 补证、未关闭；正式 Gateway delete、父子链和真实 provider 仍待验。另补齐 formal-approval/citation fixture 287/17 行及 public-host/admission/adapters；确认正式 Gateway 选中 runtime adapter，未将另一 native provider 的静态能力当已部署能力。本组继续 active / 未验收。

10-19 新增 E-24（P2，M21.b public-host ↔ M12 provider stream ownership）：active model adapter 创建 stream response 时已获取 provider lease；首次消费前关闭/return 不进入 generator finally。独立真实 localhost HTTP 断连确认 signal 已 abort、provider 尚未执行，但 registry.dispose 在 50ms 观察内未结算；手动 release 后才完成。已开始 stream 的 return 对照正常释放。记录完整脚本、时序与跨组责任，未修复、未外推整台 Gateway/真实 provider 部署停机。当前连续台账为 E-01–E-24 confirmed/open；历史 E-01–E-23 段落保留原批次含义，八项 unknown 业务失败与 worker 构建前置继续分列。

10-19 父子 owner 续证：生产 continuation manager/host/factory 的内存组合中，父关闭取消在跑 child 并清空 manager，父子 storage/scope 已释放，但父子 writer.close/loop.dispose 均零，补强 E-11。独立 production one-shot Port/provider/session 在 success、execution-throw、parent-abort 三态均先 loop.dispose，再 sidechain.dispose，最后父 completion，故不能将 continuable 缺口外推 one-shot。两命令 exit 0、不计测试 PASS；没有真实 sidecar/模型/磁盘或正式 Gateway delete。四场景/UNI/X 与 E-01–E-24 均保持未验收/open。

10-19 M09/X10 E-08 续证与限定：整体 scope teardown 会按设计停止 live admission，旧 scope-dispose probe 不能独立证明 Gateway 必须继续投递尾部。新生产投影组合在 native/SDK 两种格式中，分别只释放 ConfigChange/FileChanged exact owned effect；scope/liveBus 均仍 active，主 hook 两次都成功返回 started/response，但投影仅首次 started，对照组事件完整。attach 第二次 own 拒绝的回滚 probe 同样关闭共享 bus，主业务仍执行而投影为空。两条命令 exit 0，ShellPort/fetch 均受控、无文件或外部服务；没有正式 WebSocket/SDK Query 验收，不新增问题、不累计为测试 PASS。完整脚本和故障注入限制见 evidence.md，M09/UNI/X 与 E-01–E-24 保持 open/未验收。

同批补正式 async factory 回滚对照（第三条命令 exit 0）：await 创建错误后 scope/liveBus disposed、storage inactive、主 hook 后续 dispatch 拒绝，故不得将独立 attach stub 的 active 状态外推正式失败会话。已构造未发布 handle 仍 active、Loop/writer disposer 零，继续归 E-11。所有 fixture 已手动补清理；静态覆盖、完整脚本及输出同步入 coverage/evidence，本组 active / 未验收。

10-19 M19/M20/X13 新增 E-25（P2）：child/remote 和 root 共享 producer ID/sequence，owner 计数却各自独立。子对象先释放，父尚持有时已产生 ended，生产 query 在完整 Context + provider-log fixture 下返回 complete/reconstructable=true；父继续写入后退回 incomplete，父最终释放后才再次 complete。生产 AgentHandle 的 child/remote observation 注入亦复现 ended 早于外层 delivery.drained，同对象对照正常。三条内存 probe exit0、不计测试 PASS；query 的文件读口为进程内 fixture，没有写盘或真实 provider，默认 Gateway 当前传同一对象，未证默认链路触发。当前 E-01–E-25 均 confirmed/open；原 pending producer 水位条目由本项细化，batch-ended 充分性、完整四场景/UNI/X、历史去重及部署门禁仍未完成。

10-19 X15/E-04/E-12 收尾续证：SDK Query 收到已知success/error/unknown之后，stream尾部错误仍会覆盖finalResult。九场景公开SDK+transport fixture确认成功变failed、原业务错误码被替换、unknown recovery丢失；独立真实localhost WS+正式Session/TurnRunner/Gateway/SDK组合确认Transcript保存success、wire已交付turn_completed后，afterTurnCompleted同步抛错导致SDK返回failed/gateway_request_failed，正常对照completed。两命令exit0、Loop仅success fixture、内存Transcript，无FileRunRegistry/磁盘/真实provider，不新增编号、不计测试PASS。当前client.ts全文coverage已完成，旧段落“尚未封板”保留历史含义；本批仅定向重读和行为补证，不宣称全部X15或SDK验收。

10-19 新增 E-26（P2，M21.c/X15）：公开 Query/default transport + 真实localhost WS/HTTP probe在loadTimeoutMs返回timeout/result_unknown后放行async prompt，仍新建hook listener；重复next/result后真实POST两次200并执行callback，再次Query.close才能关闭。wire只有new_session，没有submit_turn。显式close对照也迟到start，但尚在途next捕获transport_error并清理；独立HostedHookServer start/close交错三次均在close返回后POST200、第二close后关闭。两条最终probe exit0，不计测试PASS；WS peer为最小协议fixture，无生产Gateway/Session/Registry、磁盘或真实provider。首轮fixture协议错误与完整脚本/输出已保留，hook-server403行全文覆盖已登记。当前E-01–E-26 confirmed/open；初始化其他await点/MCP/caller abort、完整四场景/UNI/X与既有外部门禁仍未验收，goal active。

10-19 E-26续证（不新增编号）：prompt等待中caller signal/abort方法两案，放行后默认SDK都先submit_turn再abort_turn；pre-aborted无连接。正式Session/Gateway/WS对照确认该提交次序，但Loop0/无保存结果，最终aborted，不声称工具或模型已执行。真实MCP四场景中timeout及strict-close会补偿关闭；non-strict close留下迟到可call的endpoint、重复Query.close仍未关闭，显式server.close关闭。直接MCP start/close也复现close返回后call成功。三条probe exit0、不计suite PASS，标准MCP handler仅内存计数、无磁盘/真实provider；首版并发消费假设失败保留。四文档已登记脚本、实际覆盖与反向边界，E-26和全部26项保持open，完整UNI/X/四场景与外部门禁未验收。
