# 阶段5 C组

职责：内容/usage/类型映射、规范与实现语义、独立只读交叉复核；不写E的mapper。

状态：本组有界复核和具体SDK缺口独立验证已完成；不代阶段5整体通过。2026-10-21 冻结结束后实查 get_goal=null，已建原授权无预算有界目标；实际完成出口见末节。

## 基线与精确写集

- 基线：`cb71a0b68642c0c0ea2e7c532b96e83f03cfb8d3`。恢复时 `git status --short` 仅原 `pnpm-lock.yaml` dirty；本组保留。此次提交/推送授权已用完，本组不再自动提交推送。
- 当前唯一写集：`docs/plan/phase-5/C.md`。生产写集为空；独立新增测试写集暂空，只有具体行为缺口才先登记再增加。mapper/SDK/server 等生产修改交原 writer。
- 只读范围：原权威索引及 C 相关条款、F2–F4 C/E 验收记录、内容映射及其直接 Host/SDK/事实提交调用链、相关 AGENTS/Google TS/Clean Code 规则。
- 不重跑未受影响 green，不写原安装/shared dist，不发外部 provider 请求，不创建重复心跳。

## 具体缺口与最小验证登记

- `P0-27/F4`（沿原问题，不另建平行总台账）：SDK `message/status/artifact/task/getCard` 校验未覆盖已声明字段；如 `referenceTaskIds:7`、`timestamp:7`、`artifact.name:7`、`task.metadata:[]` 及缺 description/version/skills/default modes 的 Card 可被强类型成功返回。对应 ME `authority-types`、A2A 1.0 proto `Message/TaskStatus/Artifact/Task/AgentCard`，及 Google TS `type-and-non-nullability-assertions`。原 writer E 已接具体反例。
- 追加唯一独立测试写集：`tests/adapters/a2a/C-phase5-wire-validation.spec.ts`。只通过公开 SDK 注入确定性 fetch/Response，验强类型字段坏 shape 被拒、合法透传保留；不新建业务 store/history，不发网络/provider，不改 E 文件。

先读主计划和README，登记精确写集、实际目标状态；逐项写原条款、实际符号/caller/owner、现有证据及有效性、发现/修复、最小验证与剩余。不以本组完成代整体通过。

## 条款 → 符号 → caller → owner → 证据

以下源码均以本工作树为根；本节是有界实查，不将旧试点文字或目标字段视为已发布 wire。Module Protocol API v2、ACP stable protocol 1（SDK 2.0.0）、A2A native 1.0 JSONRPC（SDK 1.3.0）分别负责各自 wire；参考合同见 [C-protocol-contract](../feature-completion/C-protocol-contract.md)。A2A 原文固定 spec `173695755607e884aa9acf8ce4feed90e32727a1`/codec `29417a5bb4038f804f310ce4fffd267a9375aa90`，本轮实读 `/tmp/C-F4-a2a.proto` 的 Message/Part/Task/Artifact/TaskStatus/AgentCard；未用 0.3 final/compat 类型冒充 native 1.0。

| 原条款 / 适用范围 | 实际入口、调用方与提交/写出口 | owner 与结论 / 准确剩余 |
| --- | --- | --- |
| [P0-15](../phase-0-work-items.md#p0-15)、ME [通信](../../architecture/module-entity-contract.zh.md#authority-communication)/[替换](../../architecture/module-entity-contract.zh.md#authority-replacement)，M12/X04；v2 model.prepare/materialize/stream | `AgentSessionRuntimeBundle` 绑定原 `createRouterModelInvokerPort` → `routerModelInvokerAdapter.prepare` 捕获 provider/model/generation/usageMode → Router `prepareExecution`/Registry acquire；原 `modelExecutionDeadline` 和方法 context 沿传，物化/发送前复核 | C model Registry 是 provider generation/lease owner，Router 拥有路线和每次 attempt，B 拥有 Request/Loop。**符合**已有绑定/取消范围；无能力旧 provider 不能冒已认证，Windows/旧 sidecar 暂缓。证据复用 phase-1/C 的 prepared/registry/model-facts 定向测试及 phase-2/C 方法目录复签，未重跑。 |
| [P0-16/17](../phase-0-work-items.md#p0-16)、ME [持久/重放](../../architecture/module-entity-contract.zh.md#authority-persistence)、Runtime 提交/unknown；M12–13/X05/X12 | 原 Router `executePrepared.onAttemptAccounting` 按原 attempt 去重/冲突拒 → `observeAccountingRecord` → `RouterUsageObserver.observeRequest` → `TokenStatsCollector.observe`；`withInvocationAccounting` await iterator return/drain → delegate 原 accounting 或明确兼容估计 → `settlementPort.record`；`AgentSessionRuntimeBundle` 注入 `AgentSessionEventRecorder.recordModelInvocationSettlement/queryModelInvocationSettlement` → Transcript 原提交及 query | attempt 来源归 C，持久 settlement/幂等确认归 A，关闭 snapshot 不冒 Transcript receipt。usageSource/provider/estimated/unknown、costSource 与 completeness 保留。**符合**已选 native/兼容及冷热/取消证据范围；部分已知数是小计，不能证总额或实扣。真实 provider 本阶段零新增，旧 15 POST / 7 known+7 unknown generation / 1 count 的未知费用保留。 |
| [P0-18](../phase-0-work-items.md#p0-18)、UNI-01/04/05 | `IndependentMemoryOperation`、`PublicModelOperation`、`SessionJudgeAccountingBinding`、`SessionAuxiliaryModelOwner` 均经原五字段 settlement Port；C model adapter 不按 session 名反猜主子身份；原 `hostModelServices` 校验确认后返回 | 各入口 session 生命周期归 A/B/E；C 提供同一 model/usage 能力而非另造账。**符合**此前所列辅助入口装配证据；Memory capture 建议性失败不改原 turn，不能将本轮只读提升为外部 provider 或全 Memory 能力认证。 |
| [P0-19](../phase-0-work-items.md#p0-19)、ME [精确重建](../../architecture/module-entity-contract.zh.md#authority-request-reconstruction)，M11/M12/X04 | B canonical request → C `streamModel`/request builder 捕获 attempt requestBody/requestBytes，stage/audit/实际 HTTP body关联原 logicalCall/request/attempt；Google SDK 入口快照与实际 SDK wire区分 | **符合**原HTTP同body及已支持provider transform门禁，依据 phase-2/C 的 request-body 3项、provider-transform及真实 localhost tool-provider trace2项；完整 Context→canonical 来源/opaque gap 归B/E，**不据HTTP相等宣称所有请求可精确重建**。 |
| [P0-20/21](../phase-0-work-items.md#p0-20)、ME [实体查询](../../architecture/module-entity-contract.zh.md#authority-entity-query)/UNI-02/06/07/08 | Router 原 attempt → `RouterUsageObserver` 原共享 RuntimeObservation sink；`createModelStatsEntitySource.read` 直接读原 collector journal，scope/project 绑定、generation/anchor cursor、保留/坏行 reasons → E entity resolver/SDK；无第二次 stats.observe/模型调用 | C stats owner 是统计观察，不是 invocation durable settlement；RuntimeObservation 只有副本，查询 `durable/incomplete` 保留 `model_stats_not_invocation_history`、operation/trace mapping gap；缺 source `unavailable`。**符合**C source/producer及已交联合证据范围；不将缺 operation mapping、重启cursor失效或 retention冒完整历史。 |
| [P0-24](../phase-0-work-items.md#p0-24)、ME Agent composition/usage | 原父 Loop → builtin agent → OneShot/SubAgentSession → 原子Loop → 各自 settlement/journal；子report被父读取，不再次 `stats.observe`；父自身turn usage保持父scope | **符合**原本地 one-shot 父→子→父三attempt 1/1证据；父20/6、子11/3、各原scope且总stats3次。**用户暂缓/不纳入**F1树累计tokens/cost预留/退款，现无该公开能力；不得以单请求budget或展示总量冒树额度保证。 |
| [P0-27](../phase-0-work-items.md#p0-27)、ME [A2A](../../architecture/module-entity-contract.zh.md#authority-a2a)/[投影](../../architecture/module-entity-contract.zh.md#authority-projection)，F4 Part/usage | `A2AContentMapper.mapA2AMessage/mapA2ATaskArtifacts/mapA2AArtifactUpdate` 被Host adapter/server调用；text/url/raw/data原值及Part坐标保留，canonical为显式文本表示；status.message/history/artifacts分源，raw按ProtoJSON standard/URL-safe有无padding | 内容层 **符合**已选四Part/JSON null/metadata/顺序/不可变/append-replace/来源门禁。没有取URL、解码媒体或获得媒体推理能力；远端metadata中的usage/cost始终opaque，mapper usage unavailable，不接本地token账。Host finite消费仍非流式；public SDK/server承担stream。 |
| P0-27/F2–F4、ME persistence/UNI-03/06，A2A task实体 | E server `options.facts.admit/append/read` → A `admitServerTask/appendServerTaskEvent` → 原 `commitTranscript`/确认 → `readServerTask` 从原entries折叠；warm/GetTask/cold同源。status.message依messageId在history一次，artifactId在task内隔离，historyLength只是读裁剪 | A 是原事实owner，E server只管理活动连接/运行映射；query不mint执行许可。**符合**原 durable-content/server/installed证据范围。A/E正在消除 Observation→Client→Observation运行时依赖环；该改动需各原writer最小复验，不将旧green冒新依赖通过。 |
| [P0-26](../phase-0-work-items.md#p0-26)、[ACP合同§4](../../architecture/acp-integration-contract.zh.md#4-内容工具与权限)，F2 ACP stable1 | `projectAcpPrompt` 整批校验text/resource_link后才交Gateway；`projectGatewayContent`按run/block/timeline身份作bounded投影；`AcpGatewayAdapter.loadSession`用原Factory历史并await `sessionUpdate` | **符合**所选text/reference、load/continue、deny/cancel/EOF证据；image/audio/inline resource等 **明确不支持**，整批拒绝且不宣称promptCapabilities；历史无法表示则由上层拒绝，不伪造tool或旧run效果。 |
| P0-27/F4、ME [类型权威](../../architecture/module-entity-contract.zh.md#authority-types)、Google TS assertions | `packages/sdk/src/a2a.ts` 明确导出Card/Message/Task类型，`getCard/sendMessage/getTask/cancelTask/stream`是实际caller；runtime validators须校验这些已声明字段，未知index-signature扩展仍opaque | 原 **不符合** 已由E修复；C18/18及strict0，按本次已声明类型/shape范围 **符合**。`getCard` 已改用完整已声明字段type guard、移除无证明as断言。并非全A2A可选规范语义认证（例如任意扩展协议、所有URL/时间格式约束）。旧包外strict0或核心Part green不替代本次runtime门禁。 |

## 本地状态 / 唯一实现逐项登记

| 容器/写点及读取方 | 来源、scope、寿命与失效 | 判定 |
| --- | --- | --- |
| `routerModelInvokerAdapter` 的 `generations` WeakMap + capability symbol；prepare写、stream读 | 每port原prepared身份，捕获原Registry代次；prepare后provider替换即拒；GC随capability释放。真正注册/替换写点仍 `ModelInvocationProviderRegistry.register/replace` | generation绑定不是第二registry；无另一provider选择/热换owner。 |
| adapter `attempts` 与 accounting wrapper `snapshots/modes` WeakMap；onAttempt callback写、settle读 | 原prepared/invocation生命周期中的候选/已关闭结果副本；native delegate先返回原attempt账，wrapper只在缺native账时明确兼容估计。持久出口只有原settlementPort.record | 两处缓存不分别统计扣账；query只委托原settlement query。原cold与原父子不重账测试证明所选行为；不宣称跨进程exactly-once。 |
| Router `delivered` Map；onAttemptAccounting写、同attempt再来读冲突校验 | 单次execute，终止后释放；原attemptId去重，冲突throw；`usageObserver.observeRequest`是原唯一stats写出口 | 非另一个业务history/retry；不会从子report/查询追加stats。 |
| `TokenStatsCollector` journal / 内存summary / `SessionUsageCache` | journal是统计观察来源；summary/cache可丢弃重建，不认证provider成功/Transcript提交；retention与disabled显式改变查询能力；source不复制写journal | 与A settlement事实职责不同；不得用stats成功补造settlement。原迁移独占/append保留、冷读/unknown证据沿用，不重跑。 |
| `ModelStatsEntitySource` page records/cursor；read构造，E query读取 | 来源只有原journal；cursor绑定scope/filter/limit/generation/anchor；clear/重启/替换journal失效，旧cursor返回incomplete；不提供operation映射即gap | 合法只读投影，不是第二store。 |
| A `readServerTask` 的messages/artifacts/eventIds Map | 每次读从原confirmed entries折叠；eventId去重/冲突、messageId身份及artifactId append/replace；返回snapshot后临时Map释放，historyLength不trim storage | 是原事实的确定性投影，不是持久双写。 |
| SDK `card`、`controllers`；getCard写、stream门禁读；open/release/dispose维护controller | 每client连接缓存/在途取消句柄；card深复制，dispose停止接单并abort；reader finally release/timer/listener清理；无服务端task/history库 | 合法client状态。validator缺口仍需修复，不能据类型断言当正确cache。 |
| ACP projector `streams/seen/anonymousStreams/snapshotScopes` | 每prompt有界投递cursor，按原event身份去重，overflow清空并exhausted，gap/conflict报告unmappable；不反写Transcript | 合法交付投影；不能以文本去重/静默evict身份冒完整。 |

未发现两处真实写点同时争夺同一业务事实的本组新增第二store/retry/history；这一结论仅覆盖表中真实调用和旧有效行为证据，不是全仓不存在重复实现保证。A/E依赖环属于具体依赖方向问题，不能误写成两个owner重复提交。

## AGENTS 与独立验证状态

已实读 `/Users/a1/.codex/AGENTS.md`、根 `AGENTS.md`；相关src/packages/tests/docs无嵌套AGENTS。沿 execution-discipline，未全仓格式化/改工具链。Google TS实际读取 [assertions](https://google.github.io/styleguide/tsguide.html#type-and-non-nullability-assertions)、[unknown over any](https://google.github.io/styleguide/tsguide.html#any-unknown)、[catch/rethrow](https://google.github.io/styleguide/tsguide.html#catching-and-rethrowing)；Clean Code补充单一职责、错误/Promise不可忽略与独立可重复测试（本地原文 `/tmp/C-F4-tsguide.html`、`/tmp/C-F4-clean-code.md`）。

- 源码核对：mapper以unknown+判别Result验证并复制输入，转换不取网络；模型wrapper finally排空并保留primary+cleanup AggregateError/cause；entity source读/parse失败分别unavailable/gap且传原error日志，不以空成功掩盖。具体SDK断言缺少runtime覆盖已给反例，列不符合，不凭strict通过签收。
- C新增测试只import公开SDK，注入fetch/Response无网络，不构造第二运行事实库；t.after dispose，坏响应必须A2ARequestError unknown/Card rejected且1发送，合法opaque metadata仍deepEqual。首轮 chunk `e29aba`：18项2过16失败exit1。stream首版因首事件错误造成假绿，修成初Task+坏statusUpdate metadata后chunk `b686f6` 0/1 exit1；保留两轮事实，不能用假绿关闭缺口。
- 新测试定向strict：Node22 + 外部TypeScript，`--noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck --types node tests/adapters/a2a/C-phase5-wire-validation.spec.ts`，chunk `114388` exit0。该类型检查不替代运行时反例。
- 本阶段未新增C生产/catch handler；phase-4 `C-catch-delta.json`已有五路径/两新增catch及未核动态/Windows/末级stderr边界继续适用，无本轮新增handler需要伪造清单。

## V0 工件存在性与变更影响

E明确交付24生产TS与隔离 `source` 逐字比对missing/changed均空；此为E执行，C不冒本轮全源比对。C实读 `/tmp/pilotdeck-F234-e109-E/evidence/E-F234-installed.json` 仍在、root=`/private/tmp/E-F234-installed-i6XO0u`，最终日志准确名 `E-F234-installed-final.log`（非泛称final.log），1 tests/1 pass/0 fail。v5-success及首轮、subscribe/cancel/followup等失败JSON均保留。原包 `protocols-final`、consumer、包外types路径由E V0清单负责冻结。

复用源码未受影响的 C-F4 content/reference/Host/durable/server门禁、C包外types strict0与原phase-1/2/3模型/usage证据；本轮新增SDK反例所影响的runtime类型声明不能用旧安装1/1直接认证。E已修SDK/mapper、A已改Observation import；各自受影响Host/依赖图与安装包影响说明由A/E原owner收取；**不宣布F4或阶段5整体通过**。

## 修复闭环与本组交付

- E原SDK修复落盘后，C独立执行同一新增文件：chunk `9892d0` **18/18 PASS、0fail/cancel/skip/todo、exit0**；scoped strict chunk `8de979` **exit0**。17个坏shape/身份反例由实际失败转通过，合法metadata/optional/opaque扩展正例保留。无网络/provider。本轮无需重复旧green。
- 实读原E diff：message referenceTaskIds/extensions/metadata及ROLE_AGENT context，status timestamp已声明string，artifact name/description/metadata/extensions，task metadata/嵌套identity，Card声明字段/所有interfaces/skills/modes，stream metadata均有runtime覆盖。未知开放扩展仍保留；没有推成扩展执行能力或本地计账。
- 实读A/E依赖改动：request validators从Client搬到纯Mapper，Mapper回Client只有 `import type`，Observation runtime import仅Mapper；Client保留原validator再导出兼容入口，未引入另一校验业务owner。C只签静态依赖方向及独立SDK行为，A/E的emit/import图、Host准入与包级复验由原owner负责。
- 本组新增/修改仅本表和 `tests/adapters/a2a/C-phase5-wire-validation.spec.ts`，生产修改归E/A。26个引用工件/源码/测试存在性检查chunk `f31a9e` exit0、missing=[]；未将其当行为通过。原doc diff-check chunk `1ab30c` exit0，新测试no-index whitespace chunk `ed1cb5` exit1无诊断（仅新文件差异）。
- 可收取：原条款/版本/入口/owner/提交/实体/usage/状态容器/AGENTS映射、本轮真实失败与原writer修复独立验证。剩余为A/E本轮依赖及安装包、协调V6/V7归并；不要求C重复执行。F1、旧sidecar/Windows、UI/模型remote Provider及未公开媒体/树预算边界保持。C本阶段零新增provider、无活验证子进程、未写原安装/shared dist/lock，未提交推送部署。

本组有界目标的可执行工作已交付；仅在上述实际完成后调用目标complete，不将局部修复或C交付冒整体阶段5PASS。

实际 `update_goal` 返回同一objective、status=`complete`，tokensUsed=`154120`、timeUsedSeconds=`443`（7分23秒），无预算；不由created/updated时戳另推耗时。

## E 最终 V0/V6 有限收取

收到E最终交付后，仅追加本表，不重跑旧green、不新建已完成goal。最新根为 `/tmp/pilotdeck-phase5-E-raCurj`，替代前文旧包作为阶段5包证据：`snapshot.json` 明确 `cb71a0b68642c0c0ea2e7c532b96e83f03cfb8d3` archive + 所列README/8TS当前源，不声称dirty修复已经提交。C独立逐字读比这9文件，chunk `a76742` exit0、mismatched=[]；两tarball与consumer/C-F3-types.mts均存在、missing=[]。E的 `evidence/source-package-correspondence.json` 记录 source mismatched=[]、packageMismatched=[]，后者为E执行，C实读收取而未冒重新构建。

C实读 `evidence/installed-complete.log`：原实际安装driver 1/1 PASS、0fail/cancel/skip/todo；`E-F234-installed.json` root=`/private/tmp/E-F234-installed-duh5U7`，四bin全部code0/signal null；两个ACP stdout 4+16=20行逐行可解析JSONRPC；21个请求为localhost确定性model。原工件列ACP cold load/continue/deny/cancel/EOF、A2A官方五方法/permission followup/scope rejection/stream/cold query，和C已复验的SDK字段修复属于同一新snapshot。协议包 `protocols-complete/pilotdeck-protocols-0.1.0.tgz`、根SDK包 `pilotdeck-sdk-0.1.0-alpha.0.tgz` 已安装由E执行；consumer types strict0、SDK/memory/CLI含动态sidecar/default factory的strict build exit0按E原日志出口收取，非C重新运行。前次遗漏动态入口的 `installed-missing-sidecar.log`/JSON保留，不当生产缺陷或覆盖本次成功。

**有限签收：符合**上述版本/profile下的C内容/usage/公开类型及所选真实安装入口对应关系。原“等待E新包”已由本节收取；cold四state拒绝+warm正例7/7为E独立专项，包driver不冒cold续接成功。断连/冷非终态不复活执行，不把query或SDK强类型提升为恢复许可。A依赖图与各域生命周期专属结论仍归原owner，协调负责V7整体裁决。没有新增网络/provider/测试子进程、提交推送部署或扩大支持范围。
