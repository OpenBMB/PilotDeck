# 阶段2 B 组

状态：执行中；P0-19 opaque gap producer 与 P0-20 scope/共享 owner 屏障已独立交付，整体及联合验收仍开放。唯一 writer：原 B 会话。

有界目标：P0-19 请求来源与精确重建牵头；P0-20 Loop producer；P0-29 Loop 交接。

沿阶段1 B 整文件 writer：Loop、Context/request preparation、compaction 与插件。canonical→Context→attempt 变换映射；opaque 无内容/映射明确 gap，不能由 refs 猜完整。provider 编码交 C、查询/公共传输交 E。

遵循 [总表](README.md)。开始前在此记录 get_goal 真实结果、原来源行、精确文件 writer、依赖与最小验证。无法恢复旧 goal 不伪 complete，不阻止已授权可执行工作。

## 2026-10-20 首轮登记

现场HEAD `7e491d138`，前一阶段1提交`43bc9a502`；仅已有pnpm-lock.yaml dirty，保留不写。Node v22.23.3。继续已读execution-discipline；本轮轻量memory registry关键词查询无命中，未使用历史memory事实。

get_goal原始结果：objective=`Advance P0-18 memory integration in the specified worktree: trace EdgeClawMemoryProvider through embedded extraction/heartbeat to actual model calls, wire only existing B-owned execution/stream/drain/settle contracts where valid, and document precise minimal parent-execution/CLI signatures for any blocked background path.`，status=`blocked`，tokensUsed=1997978，timeUsedSeconds=9804，createdAt=1792453520，updatedAt=1792463324，remainingTokens=null，completionBudgetReport=null。旧未完goal仍存在，工具没有resume/修改objective入口；不假complete、不create替代，不设预算。按本次用户明确授权继续阶段2具体实现，工具goal状态不冒充本阶段进度。

### 来源与writer

| 原来源 | B承接子义/当前边界 | 准确writer与依赖 |
| --- | --- | --- |
| 阶段0正文187–194；附录1064–1073（B coverage80/81、M11.b.2）及1174–1178（coverage114）；ME request-reconstruction337–339 | Context→canonical逐变换；opaque替换/注入/删除/重排不能据全Context refs报完整。首项直接补B producer的结构化gap/前后快照，规范化能证明的映射保持 | B AgentLoopRequestBuilder.ts、AgentLoopRequestPreparation.ts、modelRequestAssembly.ts、LoopPluginRuntime.ts、ContextStore.ts/loopContext.ts；C实际provider编码/attempt归C，E TraceStore/query归E |
| 阶段0正文197–204；附录1204–1208（coverage126/W4）、coverage189/X13、202/UNI06 | Loop producer正确来源/结束；SIGKILL/loss须显式gap，观测不改提交 | B RuntimeObservation.ts/ObservationBuffer.ts producer沿原owner；E TraceStore.ts明确整文件例外、根scope/汇聚/查询E；阶段1AgentLoopInput/AgentTurnCapabilities/plugins协议仍E，不抢公共字段 |
| 阶段0正文282–290；附录1159–1163（coverage111）、1179–1183（coverage115）、1199–1208（122/126）；原coverage UNI/四场景/X表 | P0-29只交本轮Loop源码与适用stdio/TCP/CLI/SDK联合边及缺证矩阵，不复用旧728 | B新增专属tests/agent/loop/B-phase2-*.spec.ts、仅本B.md；联合入口/SDK/transport E，宿主A、provider C、执行D。具体环境新证据按依赖交，不自动重复provider额度 |

本轮精确预登记写集：原B-owned `src/agent/loop/model/AgentLoopRequestBuilder.ts`、`AgentLoopRequestPreparation.ts`；必要时B `LoopPluginRuntime.ts`仅request效果观测；新增B测试`tests/agent/loop/B-phase2-request-provenance.spec.ts`；本组B.md。不写公共schema/TraceStore/model/SDK/A/D/E文件、共享lib/dist/lock，不提交推送部署或推进3–5。首个独立子项为**opaque来源结构化gap producer**，不是整条P0-19已完成；当前E query仍可能忽略B gap，需要准确交接E消费。emptytools普适/Responses身份政策只登记P0-30条件，不擅裁。

## P0-19 首个独立交付

两处 request preparation 现记录 normalize/context/policy-media/plugin/model-route 的有序输入输出与同一 logicalCallId/contextId/revision。canonical 原 `sources` 改为 `contextSources`，只表示 Context 基线；新增 `sourceMapping={status:"unavailable",scope:"context-to-canonical-messages",reasons:[...]}`。原因分别为 `context_preparation_output_mapping_unavailable`、`request_policy_and_media_output_mapping_unavailable`、`model_preparation_output_mapping_unavailable`，存在 plugin runtime 时另含 `plugin_output_mapping_unavailable`。不据内容相等或全 Context refs 伪造映射；已证明的 assistant normalize 保留精确有序来源组。

E 交接：TraceStore/query 必须消费 canonical.sourceMapping 与 request.transformed.mapping/reasons；canonical.contextSources 不等于输出逐消息来源。缺失/不可用映射即不能宣称 provenance 精确可重建。C 的实际 provider 编码/attempt 仍需其独立关联；本项不是整条 P0-19 完成。

验证历史保留：首次新测试 3/4，失败来自 fixture 未在 config.agentLoop.plugins 选中外部插件；首次 strict 仅 fixture DeepReadonly request 不可赋给 mutable request。已补 minimal preset/plugin 选择及 cloned request 类型，复验 `env -u NODE_OPTIONS node --import tsx --test tests/agent/loop/B-phase2-request-provenance.spec.ts` 4/4，聚焦 `tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck` 同测试文件 exit 0。观测 sink 抛错的 warn 为预期，模型仍发送一次且 turn success；均为本地 fixture，未调用真实 provider。

## P0-20 后续写集登记

按协调最新裁决，EntityTracking.ts 已正式转 E，B 不写；TraceStore.ts 仍 E。B 本项只写 RuntimeObservation.ts 与原 tests/agent/runtime/runtime-observation.spec.ts：把 owner 计数移入 child/remote 已共享的 producer 对象，所有已 retain owner 释放才 end，重复 release 幂等，不增加 store/registry 或新公共 barrier API。ObservationBuffer.ts 已读，目前未发现此屏障需要其改动。E.md 尚未给 scope correlation 精确签名/调用点，scope 扩展保持依赖待交，未自行定义公共字段。

### P0-20 获批接口已消费及确切结果

随后收到 E 准确接口及协调 README 批准：B 已在 RuntimeCorrelation 增加可选 readonly `projectId?: string`、`workspaceId?: string`、`actorId?: string`。child(fields)/remote(correlation,fields) 最后覆入原 observation 的三项可信 scope；嵌套派生不能取得对端或 fields 声称的其他 scope。root 未给的字段仍 undefined，旧无 scope 路径正常记录且不能由后代认领 scope。remote 原 trace/span 关联规则保留，未将 scope 与 transport trace identity 混为一项。

`retainProducer(): () => void` 未改签名；owners 与 id/sequence/lostRecords 同在原共享 producer。所有已 retain 的 root/child/remote owner 释放后仅发一次 ended/flush；重复 release 不减两次。record/sink schemaVersion 仍 1，不新增 registry。未写 TraceStore、EntityTracking、ObservationBuffer 或 E/D 调用点。

最小验证：最终 `env -u NODE_OPTIONS node --import tsx --test tests/agent/runtime/runtime-observation.spec.ts` **10/10、exit0**，聚焦同文件 strict noEmit **exit0**。新增用例覆盖三种最终 owner（root/child/remote）、释放交错/重复、同 producerId 与连续序列、仅最终 flush；可信三字段继承/fields 与 remote correlation 双路径拒绝覆盖、嵌套防覆盖；旧无 scope 正常记录与释放且拒绝后代认领。此前仅 barrier patch 联合原 `E-observation-review.spec.ts` **22/22**（其中原 review 14 项），包含 sink loss、cleanup yield/取消/error 及 buffer 合同；该结果早于 scope 三字段 patch，不冒充 E 最终联合验收。预期 sink 抛错 diagnostics 不改变业务异常，strict delivery 原拒绝语义保留。

准确剩余交接：E 在 createStoredRuntimeObservation 注入 workspaceId 与 identity.projectId/actorId，并负责 createLocalGateway root、无 scope query 的明确缺证；D 适配 SessionExecutionTracking。B producer 自身通过与 E trace 3/3 分开计，不将任一局部 green 宣称整个 P0-20/21/29 或阶段2完成。P0-19 query 对 sourceMapping 的消费、C 实际 attempt 编码映射及 P0-29 stdio/TCP/CLI/SDK 联合证据仍待各 owner，未用本地 fixture 替代真实 provider/Linux/冻结旧 peer/Windows 动态缺证。

### P0-19 TraceStore 原测试 writer 交接

确认 E 可独占迁移 `tests/agent/runtime/trace-store.spec.ts`，使其与 E-owned TraceStore 的新 provenance 合同一致；B 不并写该文件。旧 fixture 没有 mapping 时应明确 incomplete/reconstructable=false，不为保留旧 true 断言补造映射或用 contextSources 基线闭环。若另建 complete fixture，须实际具备新合同要求的映射和 stage 链。本次仅移交该 TraceStore 专属测试；RuntimeObservation/ObservationBuffer 原测试仍 B。E 新测试与迁移验证由 E 登记，本确认不宣称其消费实现或验证已通过。

### SDK 统计 projectRoot 类型交付

协调锁定的 B writer 已完成：`src/agent/runtime/AgentRuntimeConfig.ts` 新增可选 readonly `projectRoot?: string`，注释明确其为可信 host project identity，`cwd` 仍为 execution workspace。E 的 `SessionAgentConfigBundle` 注入及 A 的 `AgentSessionRuntimeBundle` native model port 消费均保留；B 未修改 E/A 文件。

实读 Loop 构造点 `src/agent/loop/AgentLoop.ts`：`ModelExecutionContext` 当前没有 `projectPath` 字段或实际消费者；模型统计身份已在 A-owned bundle 通过 `createRouterModelInvokerPort({ projectPath: config.projectRoot ?? config.cwd })` 传递，`isMainAgent: !config.isSubagent` 和 Router decision role 保留原语义。为避免新增无消费者的协议/wire 字段，B 未扩展 `ModelExecutionContext`、sidecar serialization 或 `hostModelServices` 的未使用 cwd 参数。旧缺字段调用继续由 A fallback 到 cwd，历史记录不重归属。

验证：`tests/agent/session/A-phase2-model-project-root.spec.ts` **3/3、exit0**（host root main/subagent 与 legacy cwd fallback，含 bound title、重复 settle、cwd/permissionContext 保持执行目录）；同测试 strict noEmit **exit0**；`src/agent/runtime/AgentRuntimeConfig.ts` 与 `src/agent/loop/AgentLoop.ts` 聚焦 strict noEmit **exit0**；diff-check **exit0**。这证明类型与已存在消费链可编译，不替代 E 原 SDK 三输入最终验收，也不改变 C 的 durable model/query gate。准确交接：A/E/C 可消费上述类型/现有 bundle 链继续各自复验；B Loop context 无新增字段待后续。

最终 Loop 消费信号：实读 `AgentLoop.ts:252-266` 的唯一主循环 model context 构造，以及 `modules/protocol.ts:476-492` 的 `ModelExecutionContext` 合同，均无 `projectPath` 字段；没有可落地的 B-owned projectPath consumer。实际统计路径是 `AgentSessionRuntimeBundle.ts:220-224` 注入 `config.projectRoot ?? config.cwd` 到 Router adapter options，再由 `routerModelInvokerAdapter.ts:205-212` 原样写入 Router execution context；role 仍由 `isMainAgent: !config.isSubagent` 与原 caller 决定。故 B 已完成唯一类型变更，未扩展无消费者的 Loop/wire 协议。E/C 当前已报告原 SDK/冻结专项通过，B 不重复运行；本信号只确认源码消费边界，不把跨组通过反推为 B 新测试覆盖。

### P0-29 B126 最小 SIGKILL 联合依赖与写集

已有 evidence.md:2258、2334、3832 等保留旧真实 sidecar SIGKILL 后缺 producer end/incomplete 事实，但不是阶段2修改后证据；当前 tests/agent/runtime 无实际 SIGKILL 用例，runtime-subprocess.spec.ts 依赖旧 dist 且只测正常 stdio/TCP，不重复运行。新增唯一 B 专项 `tests/agent/runtime/B-phase2-producer-sigkill.spec.ts`：本地 Node/tsx child 使用原 RuntimeObservation.retainProducer/record/flush 和 E-owned `new JsonlRuntimeTraceSink({root},scope,"snapshot")`，就绪后真实 SIGKILL；父进程只读调用原 `queryRuntimeTrace({root},scope)`，断言 `producer_end_missing:<原producerId>`、incomplete/reconstructable=false。scope 为必需 workspaceId/sessionId/turnId；不需 E 改签名、TraceStore 或其 spec。此为确切调用依赖交接，非远端 crash、业务恢复或掉电持久性验收。

本轮结果：`env -u NODE_OPTIONS PILOTDECK_B_SIGKILL_OUTPUT=/tmp/pilotdeck-B-phase2-sigkill-1792504978366 node --import tsx --test tests/agent/runtime/B-phase2-producer-sigkill.spec.ts` **1/1、exit0**；同文件聚焦 strict ES2022/NodeNext/noEmit **exit0**。工件 `/tmp/pilotdeck-B-phase2-sigkill-1792504978366/acceptance.json` 与该目录原 runtime JSONL 保留。child 在原 sink flush 完毕并发 IPC checkpoint 后才被 kill，exit code null/signal SIGKILL；原两条 producer.started/worker.checkpoint 序列1/2保留，finally/release 未运行，无 ended。两次原 query 相等、原 JSONL 字节不变，明确 `producer_end_missing:<原id>`、incomplete/reconstructable=false。无模型调用，故另有 canonical/provider snapshot 缺证原因及预期 provider log ENOENT；不把它们隐藏，也不据此声称完整请求重建。未重跑 scope/barrier 或旧 stdio/TCP 全测，未改 E 生产/spec。

### B197 新增写点只读复签

本轮仅复核当前 B 生产 diff，不重跑原42检查点目录。`AgentLoopRequestBuilder` 的 beforeContext/beforePolicy 为调用局部快照，normalize 来源读取原 ContextStore snapshot，仅写原 RuntimeObservation.record；`AgentLoopRequestPreparation` 的 correlation/前后 request 为调用局部副本，原 modelContext.runtimeCorrelation 仍为 invocation 关联，canonical/transform 走原 record/sink，不创建新 Context、provider registry、history 或 retry。`RuntimeObservation` 的 owners 从实例移入原 producer，与 sequence/lostRecords 同生命周期；三项 readonly scope 在原 correlation 复制，child/remote 复用原 producer/sink，trustedScope 无新 registry。`AgentRuntimeConfig.projectRoot` 仅可信配置声明，实际消费归 A/E/C 已交链，不新增 B 数据存储。ObservationBuffer 本轮未写；TraceStore/EntityTracking 整文件 owner 为 E，B 仅读上述 sink/query API。新增测试独立进程与临时 JSONL 是验证工件，不是生产权威副本。由此只复签 B 新增写点及既有 Port 归属；不代签 A/C/D/E 内部完整性，不将 B197 局部复签或 B126 本地 kill 识别提升为全 UNI/P0-29/阶段2验收。

### P0-29 single capability consumer 修复登记

协调交原 B writer `src/agent/modules/capability/hostToolPort.ts`：single fallback payload 缺 operation，E 默认 dispatcher 在入口强制 stringField(operation)，现声明/实现均有 `execute` 与 `execute_batch`。精确写集仅该文件 single payload 加 `operation:"execute"`、新增 `tests/agent/modules/B-phase2-single-capability.spec.ts`、本表。测试直接连接原 createHostCapabilityToolPort→createSidecarDefaultModuleDispatcher→执行端口，验证原 call ID/input/result/一次执行及取消/unknown，E dispatcher/D执行生产不写，不重跑 batch SDK。

### P0-29 single consumer 结果与 E 交接

生产仅在 single fallback payload 增加 `operation:"execute"`；batch 路径未改。最小动态命令 `env -u NODE_OPTIONS node --import tsx --test tests/agent/modules/B-phase2-single-capability.spec.ts` **5/5、exit0**，覆盖 success、执行后 cancelled、pre-aborted、unknown-response、unknown-throw。实接默认 dispatcher/原 module composition，保持原 call ID/name/input/result、cwd、run/operation/idempotency/signal；除 pre-aborted 零调用外均一次 module 调用/一次执行，无重试。unknown-throw 保留原 cause/code；取消及 unknown 维持既有拒绝/回调语义。一次预期 host-tool:transport warn 来自 unknown-throw。

修复前 success-only 回归测试因 payload.operation 为 undefined 失败（断言被原 adapter 转为错误结果），不是 dispatcher 接受了旧 payload。首次 strict 仅测试 observed 数组的 readonly/mutable 类型不匹配，改为 `Array<readonly PilotDeckToolResult[]>` 后，`env -u NODE_OPTIONS node node_modules/typescript/bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck tests/agent/modules/B-phase2-single-capability.spec.ts` **exit0**。类型修正无运行时行为变化，未重复动态或 batch SDK。

E 可将 consumer AST 从旧缺口固定断言更新为29项显式 consumer；旧缺 operation 拒例仍可保留作输入拒绝证据，不能继续将其写为当前 hostToolPort 行为。E 方法表及其测试仍由 E 唯一写；本结果只完成具体 single consumer 修复，不宣告整个 P0-29/阶段2完成。

### Context/Loop 方法边界与 B115/220 只读复签

已逐边实读 `modules/context/hostContextRuntime.ts`、`sidecarDefaultModuleDispatcher.ts` 的 dispatchContext/manifest，以及 `AgentLoopRequestBuilder`、`applyToolResultMessages`、`ModelRecoveryContext`/`ModelRecoveryState`、`TurnFinalizer`、内置 compactionPolicy 和 `DefaultContextRuntime` 对应实现。当前方法表五条 Context 边界可限定复签：prepare_for_model 是 consumer 必需方法，其余四项按 advertise/可选函数门禁；host adapter 单次 module 调用，无自动重试，结果不构成 CommitReceipt。apply_tool_results 消费已执行结果，处理投影/体积并交原 Loop persistence，不重新执行 tool；recover_from_model_error 返回恢复决策，额度仍由 B run 内原状态控制；capture_turn 返回 result:null，Loop 捕获失败只记录日志、不改已确定 turn 结果；try_auto_compact 经原预算投影/preparation 引用及 route 校验后调用原 compaction，持久化仍走既有 owner，不新造 receipt。

复签限制：上述是当前源码调用边及 E 方法表语义的只读核对，未跑五方法全部 payload/错误/版本组合；原 hostContextRuntime 的错误转换、可选回退与 Loop 各分支仍按现行实现，不借此宣称统一取消/unknown 全合同通过。`coverage.md:115` 的类型来源/一致性闭环与 `:220` 的全版本统一类型/行为认证，已有 E 当前方法目录/机器对拍可作为新增局部证据；本轮没有全量 schema-handler-TS-SDK 或冻结旧 peer/发行版本认证，原“证据不足”的完整目标判定保留。只复签 B Context/Loop 消费边，不代签 A/C/D/E 内部或全版本兼容，不修改 E 方法表或旧 coverage 基线。

### A judge preflight 既有接口回告

本次按新请求只读确认 `src/agent/runtime/observation/RuntimeObservation.ts:100` 已有 `hasDeliveryConsumer(): boolean { return typeof this.sink?.deliver === "function"; }`。精确原交付在 `docs/plan/phase-1/B.md` 的“A strict consumer 能力依赖交付”，专属 `tests/agent/runtime/B-phase1-delivery-consumer.spec.ts` 记录 **1/1、strict exit0**：无 sink/emit-only false，deliver 函数 true，child/remote 同能力，emit/deliver/flush 查询副作用均零。本次未重复实现或复跑，不把旧通过记录称为新一轮动态结果。A 可继续以本次原 observation 的该方法作发送前 preflight；true 只表示函数能力存在，不保证投递成功或持久化。A 无需跨写 RuntimeObservation。

### 22:30 A119 lifecycle entity 元数据写集登记

已实读阶段2 README97–101裁决。精确 B 写集：`src/agent/runtime/observation/RuntimeObservation.ts` 仅原 lifecycle 同一 record 的 data 增补兼容 entityChange；新增 `tests/agent/runtime/B-phase2-lifecycle-entity.spec.ts`；本 B.md。A 唯一写 CommitReceipt，E 唯一写共享root/EntityTracking/query联合验收，B不跨写。已向 E 原会话发出现有开放 EntityChange 字段/命名/phase 对齐请求，确认后实施。不新增 record/store/历史，不从cold source重emit，保留原 invocation 去重/span/producer屏障。B126 SIGKILL与B197不重跑。

本轮 get_goal 真实仍为旧 P0-18 objective、status blocked、tokensUsed1997978、timeUsedSeconds9804，remainingTokens/completionBudgetReport null；工具无恢复/改目标入口，未假complete或重建goal。共享dirty原样保留，本轮不提交/安装/调用远端provider或写shared dist。轻量 memory registry 仅提示观测不拥有业务收据，具体裁决已以当前 README/源码重新核实。

### A119 lifecycle entity 最小交付与精确字段

已与 E 原会话对齐开放 `EntityChange`，以最后回告为准：`entity={type:"host.unit.invocation",id:event.invocationId,owner:"host",scope:"session"}`；`related=[{type:"host.unit",id:event.unitId,owner:"host",scope:"session"}]`；action 为原 event.type。实际枚举为 started/completed/failed/cancelled/skipped，无 unknown 分支。phase 分别为 started/confirmed/failed/failed/failed；failed/cancelled 的 reason 为原类型，skipped 的 reason 为原 event.reason（retry/stop/failed/cancelled/precondition）。completed 的 confirmed 仅表示 unit 完成，不推导 turn 成功；skipped 保留未执行含义，不表示失败副作用或成功。具体 session 授权仍依原 record.correlation，不凭 scope 字符串。

生产仅给原 `this.record("lifecycle", unit.*, {...event})` 的同一 data 增加类型检查后的 entityChange；import 只为 type，无运行时 EntityTracking 依赖。原 event 全字段、invocationId/unitId/sessionId/turnId/runId/operationId/project correlation、span 与 `${invocationId}:${event.type}` 去重均不变，未新增 ID/record/emit/store/receipt，未改 producer retain/release。A CommitReceipt 与 E root/query 未跨写。

新增专项 `tests/agent/runtime/B-phase2-lifecycle-entity.spec.ts`：五事件及五种 skipped reason 保持原字段/身份/合法 entity 元数据；原 LifecycleUnitEvents 实调用重复 started/cancelled 仍仅两条 record、连续序列及同 invocation span；throwing sink 两条丢失计数、不重投终态、原订阅分发不变且原业务 Error 对象保留。命令 `env -u NODE_OPTIONS node --import tsx --test tests/agent/runtime/B-phase2-lifecycle-entity.spec.ts` 最终 **3/3、exit0、零skip/cancel/todo**；两条 runtime-observation:record warn 是 throwing sink 预期。专项 strict ES2022/NodeNext/noEmit **exit0**。首轮按 E 前一确认 owner host-runtime 同样3/3/strict0，随后 E 最后锁定 owner host 后仅同步该 literal 与断言并复验上述专项，不覆盖此前历史。未重跑 B126/197、scope/barrier 或 SDK十场景。

E 可消费最终 owner host 字段继续可信root共享sink/query、实际 HostTurnUnitRuntime→commit 正常/throwing/query不重emit/释放联合验收；B此处只有 lifecycle 元数据与局部3项证据，不代签 A119 联合验收或阶段2完成。

### 23:00 D73/97 四类 effects 拒例写集登记

已实读 D.md 顶部最新内置 prepareResults/raw/快照/receipt 同输入联合1/1交付，接受该证据不重跑。B 原 loop-plugins.spec.ts 仅有 hook失败仍保存结果、phase1-tool-results.spec.ts 是 pairing，不冒充 effects 四类负例。精确写集仅原 B `tests/agent/loop/loop-plugins.spec.ts` 和本表；如动态暴露原限制缺陷，才有界修改原 B `LoopPluginRuntime.ts`。参数化实际 dispatch beforeToolCommit，分别拒数量改变、顺序改变、lifecycle 改变和 Context effects，核原结果/Context snapshot/receipt不变、零持久化调用及后续hook不执行；不重复deny/cancel/unknown。与D真实工具/receipt案分开记，不据局部拒例认证所有扩展行为。

本轮 get_goal 再核仍原 P0-18 objective/status blocked/tokensUsed1997978/timeUsedSeconds9804，remainingTokens/completionBudgetReport null；工具不能恢复或改目标，未假complete/另建。所有他组及既有dirty保留，无远端provider/安装/提交/shared dist。

### D73/97 四类 effects 动态拒例结果

仅修改原 `tests/agent/loop/loop-plugins.spec.ts`，未暴露需修复的生产限制缺陷，`LoopPluginRuntime.ts` 未改。四个参数化测试合计9个输入变体，每次独立 runtime：原两条 success/read_file 结果（one/two、原内容/时间/lifecycle decision proceed），数量类分别删一条/增extra一条，顺序类反转两条，lifecycle类分别改stop/删元数据，Context类分别appendContext/replaceContext/commitMessage/compact。Context compact fixture为合法boundary，非法stage的effects只在测试入口明确按JavaScript插件返回越过TS阶段约束，以验证运行时门禁。

各输入实际 initialize→dispatch beforeToolCommit→耗尽原generator→dispose，拒绝返回原 stop/error并逐类匹配数量/顺序、lifecycle或禁止Context错误；原frame.results对象引用及全部原结果不变，原frame.messages/Context snapshot/revision不变，Context mutation receipts仍空，onDurableMessage/onCompactPersisted/emitStatus/后续hook计数全0，无AgentEvent效果。原unit lifecycle恰started/failed/skipped，前两者同invocation，后续skip reason failed。此为提交前裁决直接动态证据，不冒称独自覆盖D真实文件效果/raw/receipt；后者沿D顶部已交内置prepareResults联合1/1，不拼成同一测试输入或新增计数。

最小命令 `env -u NODE_OPTIONS node --import tsx --test --test-name-pattern='beforeToolCommit rejects' tests/agent/loop/loop-plugins.spec.ts` 最终 **4pass/0fail/0cancel/0skip、exit0**，总2566.854542ms（node82747，输出chunk2c59c1）；9条plugin-dispatch error日志为9个拒例预期，SQLite experimental warning非失败。原入口聚焦 `tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck` **exit0**（chunk6f2079）。tracked scoped diff-check **exit0**，全部测试/strict进程已退出。没有重跑deny/cancel/unknown或原全套。

失败历史保留：首轮动态4/4，strict exit2仅新增fixture两处：compact boundary误给message形状，及故意非法Context效果与beforeToolCommit静态StageAction不匹配。改为合法compact boundary与标明JavaScript非法返回的唯一LoopHandler类型边界后复验上述4/4+strict0；生产未改，不把两轮算8个distinct测试。B四类余量已有直接动态证据，D73/97整体及阶段2验收仍由协调核定。
