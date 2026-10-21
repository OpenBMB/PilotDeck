# P0-29 原来源证据矩阵

状态：执行中，未通过首里程碑验收。E唯一writer。基线阶段1 `43bc9a502`，阶段2计划 `7e491d138`，当前dirty源码；不把目录、旧总数或文档存在当通过。原审查不回写。

来源：[阶段0 P0-29](../phase-0-work-items.md#p0-29)、[UNI合同](../../architecture/module-entity-contract.zh.md)、[内部维护卡](../../architecture/agent-runtime-internals.zh.md)、[阶段1收口](../phase-1/closeout.md)、[阶段2分工](README.md)。这里“已交付”限原组工件注明的检查；“缺证”是尚未执行或尚未联合核验；“环境限制”是现有平台/冻结输入/额度不满足；不以本地可执行性冒充已执行。

## 当前可执行项与环境

| 范围 | 当前事实 | 下一项及责任 |
|---|---|---|
| P0-19 B→C→E | 实际AgentLoop准备→C complete本地fetch adapter→真实JSONL审计→TraceStore；E新provenance4项和integrity4项分别通过。mapping unavailable/reasons被消费，actual bytes/身份一致仅证明audit边界 | B/C opaque source mapping仍gap；Google SDK wire不可见。无真实provider调用 |
| P0-20 scope/loss | E write-tail/loss恢复/跨workspace已验；B producer barrier及真实SIGKILL缺end原query专项1/1、strict0已交 | 复用B原工件，不重跑SIGKILL；reload同输入归O1，自然远端crash另需服务 |
| P0-21 query | A持久source、C原stats journal、D live source同授权查询；SDK public index/本地WS、cursor、脱敏已交 | 同query不等同sink；C+D生产同sink本轮2/2通过，禁止A冷source回灌 |
| P0-32 | A Native三辅助范围与归因已交；E消费result、void/缺方法unavailable，Web live/history透传 | E实际SDK/Gateway wire定向验证结果记E.md；主错rollback保持 |
| SDK本地十场景 | 1/2/3/4/5/6/7/8/9/10均有固定输入分批证据，准确入口/失败/工件见下表与E.md | 不为一次全套重跑已交输入；只追加生产修复直接影响的最小检查 |
| 本地可执行 | Node22/pnpm10.32.1；逐方法schema/TS/handler/SDK机器对拍、unknown/control负例、各owner扩展点receipt与producer释放组合 | 60原来源逐行处置表列具体owner与动作；不称全部是环境限制，也未自动执行所有余量 |
| 环境限制 | 当前macOS；delegated cgroup/规范原件、冻结旧peer/SDK发行物、Windows缺证 | 各适用原行保持阻断；不安装/购买/部署，不扩新开发 |
| Provider额度 | 阶段1真实success/cancel各一次已耗尽，见closeout | 本轮fetch/Google SDK均local fixture，不新增远端调用 |

## 原逐行附录

以下为阶段0附录全部显式承接P0-29的原行。保留原文并给当前处理，链接固定原来源锚点；汇总行不新增问题或重复计数。

早期“当前状态”中的泛缺证或待补描述，以末尾60行具体处置及SDK十场景表为最新范围：D coverage L70原SDK同turn工具/权限/entities已由2/3/4+8补齐限定证据，E coverage L22的C+D实际同sink已通过2/2，E coverage L142十场景已有分批本地固定输入证据；这些局部不再列为未运行，也不扩张为原整行所有实现验收。

| 原来源 / 阶段0行 | 原条款与原结论 | 当前状态与证据 |
|---|---|---|
| [A/coverage.md:L34](../phase-0-work-items.md#src-a-coverage-34) / 363 | M02.a.2 / I57–65；S3  /  TurnInputProcessor.accept；GatewayAttachmentTurnComposer56–85/173–193；createLocalGateway1445–1463  /  **满足**于本检查点的文本/附件候选来源：registered path、native upload lease与world import路径逐层已核对；正式attachment/upload/import记录  /  A输入/D执行世界与M15；本行不判断授权或OS隔离。隔离与权限组合在正文矩阵保留证据不足；同版Linux/rootfs/provider补证，不扩张本行结论 | 已交付局部候选/导入证据；环境限制：同版 Linux 隔离与 provider 组合未认证。阶段1 P0-13/14。 |
| [A/coverage.md:L96](../phase-0-work-items.md#src-a-coverage-96) / 468 | X05 / session聚合边界  /  **证据不足**：C模型usage→turn，A-USAGE-001已判A投影不符合；未取得两端完整settlement逐attempt联合对照  /  C M12/M13、A M01/M04；补证原settlement/aggregate/cold账一致；C原证据与A nativeCost缺口分别保留 | 已交付限定用量对账；缺证：逐官方 provider/全部 attempt 联合账。阶段1 P0-04/17。 |
| [A/coverage.md:L119](../phase-0-work-items.md#src-a-coverage-119) / 548 | UNI-08  /  **证据不足**：本机source/stdout/TCP/真实Bash/跨进程已有多项；接线已核对，仍缺同sink两个A生产实体联合结果  /  A提供事实/E sink-query；现有fixture双实体与A真实业务证据各有范围，未拼成未运行的共同验收；补证条件已登记，无需重复已有反例 | 限定已补：真实 Gateway→HostTurnUnitRuntime→native commit 在同可信 root/store 查询，正常/两 sink 故障/ack loss、原身份、一次效果、重复 query/run 无重emit及 producer 释放已核；新7项与原query5/CD2组合14/14，最终增量5/5、strict0。只证明当前源码与本地模型fixture，非全部实现/平台认证；不从A冷source回灌。 |
| [A/coverage.md:L121](../phase-0-work-items.md#src-a-coverage-121) / 558 | 运行断连 / authority-replacement  /  **不满足**：run-wmeNXV实际TCP断链保存已完成仍host确定model_error；自然provider网络取消则证据不足  /  E transport/A提交/B消费；修后未知查询/禁止重做；真实provider能力另需相同source环境补证 | 阶段1 P0-08 已交付正常关闭后的未知恢复，零重执行；缺证：crash/自然远端停止。 |
| [A/conformance-review.md:L33](../phase-0-work-items.md#src-a-conformance-review-33) / 641 | replacement：观察/增强/必需执行/安全/绑定provider五类默认行为；四种边界与阶段原因  /  coverage能力矩阵；factory/router/registry；run-NBGOxw/JEaTbp  /  不满足：配置回执与运行generation可分叉；cursor回退、后台任务和dispose确认反例  /  A/E/D；声明降级/延后生效，原generation与事实保留；真实provider断链另缺证 | 部分交付：阶段1对应P0限定修复见closeout与原组原子表；缺证：该原行的全部实现/四场景/环境联合认证，不能由局部结果关闭。 |
| [A/conformance-review.md:L39](../phase-0-work-items.md#src-a-conformance-review-39) / 671 | types：领域事实、Module v2/Gateway/SDK/ACP来源分开；方法目录/输入/结果/错误/事件/能力/兼容同步  /  TranscriptEntry/CommitReceipt/SessionEventStore；sidecar协议与Gateway映射；DOC-01边界  /  不满足于A错误/事实映射：RECORDKIND及TCP unknown跨层失真。schema/TS自动对拍无完整证据，不因类型可编译判通过  /  A事实/E wire/B/D/C消费；新旧peer、未知枚举/字段、能力不足按各协议复验；ACP本体非A | 局部已交：operation/recordKind/unknown修复；缺证：全方法 schema/TS/handler/SDK 自动对拍及冻结旧 peer。 |
| [A/conformance-review.md:L45](../phase-0-work-items.md#src-a-conformance-review-45) / 696 | memory：候选不改Context、capture建议性/void非收据、晚到/关闭/替换与来源  /  ProjectMemoryMaintenanceController.schedule51调用runtime resolve；capture/检索本体归B与memory owner  /  不适用A memory后端内部；A afterTurn/关闭交接证据不足：已读resolve触发栈，未验memory任务排空/同源闭环  /  A host/E装配/B context；不能把afterTurn新provider误归status writer；capture不升级为turn必需提交 | 阶段1 P0-18 已交付本地任务排空/Memory.close；缺证：同次官方远端全链。 |
| [A/conformance-review.md:L48](../phase-0-work-items.md#src-a-conformance-review-48) / 711 | conformance：真实两端/生产装配、输入/重复/并发/错误、四场景、新旧实现及可选能力  /  全矩阵、issues/evidence、下方范围与跨组表  /  不满足实现验收：存在17不符合检查点及原26问题；另有联合证据不足  /  审查记录已可交付；修复责任不转给本次只读审核，不以文档完成宣告产品通过 | 部分交付：阶段1对应P0限定修复见closeout与原组原子表；缺证：该原行的全部实现/四场景/环境联合认证，不能由局部结果关闭。 |
| [A/conformance-review.md:L60](../phase-0-work-items.md#src-a-conformance-review-60) / 736 | L §6接入与§7六项验收  /  不满足实现验收：原owner/typed effects/正常传输已有证据，partial/unknown/释放反例及环境缺证保留  /  A/B/E各边；已有typecheck阻塞与聚焦测试见evidence，不为文档审查重跑全套 | 部分交付：阶段1对应P0限定修复见closeout与原组原子表；缺证：该原行的全部实现/四场景/环境联合认证，不能由局部结果关闭。 |
| [A/conformance-review.md:L65](../phase-0-work-items.md#src-a-conformance-review-65) / 751 | SOP第5项：runtimeCommitReceipts协商，旧端事件保存保留、同entry事实  /  不满足整体A收据语义：INPUT/COMMIT/RECORDKIND；协商正常分支有证据，不能只凭host支持跳过legacy保存  /  A writer/E dispatcher/B caller；两模式分别核对一次实际保存及精确refs | 阶段1 P0-01/02 限定验证已交；缺证：冻结旧端两能力模式同写联合工件。 |
| [A/conformance-review.md:L190](../phase-0-work-items.md#src-a-conformance-review-190) / 986 | C M12/M13  /  C attempt/usage settlement，A turn/session projection保存聚合  /  A-USAGE-001不满足；X05原生usage含nativeCost与各provider两端完整账对照证据不足。费用估算与持久结算分开 | 阶段1 P0-04/17 已交付；本轮19实际B+C联合明确来源gap，不提升成精确费用或官方provider认证。 |
| [B/coverage.md:L111](../phase-0-work-items.md#src-b-coverage-111) / 1159 | E replacement安全隔离  /  B不创建执行world；D执行Port调用侧、ENV  /  证据不足  /  本地Darwin不具Linux kernel条件；远端本基线D overall FAIL且MODEL未跑，dirty源码不等价；D给当前源码cgroup/rootfs/model证据，B核对取消结果消费 | 环境限制：阶段1有dirty Linux slice；delegated cgroup/官方完整组合仍缺，不能借macOS通过。 |
| [B/coverage.md:L115](../phase-0-work-items.md#src-b-coverage-115) / 1179 | E types来源/一致性闭环  /  protocol.ts/Loop API2/Gateway/SDK显式映射；ENV actual CLI与D/C合同证据  /  证据不足（自动闭环/全枚举兼容）  /  schema可读不等于handler/TS/SDK全量对拍；本组没有生成器，C/D/E须给相同版本全量机器证据；目标字段未冒充现行必需字段 | 缺证：全方法/枚举/版本自动闭环；本轮entities v2及fork真实WS仅覆盖各自增量。 |
| [B/coverage.md:L122](../phase-0-work-items.md#src-b-coverage-122) / 1199 | E conformance Port行为认证  /  D0+真实Qwen/TCP/stdio+ENV；见四场景、UNI表  /  证据不足（统一行为认证全环境）  /  已证明反例为不满足，其他provider/隔离/部署覆盖不足；可记录限制结束该条审查，不宣称产品验收 | 部分交付：阶段1对应P0限定修复见closeout与原组原子表；缺证：该原行的全部实现/四场景/环境联合认证，不能由局部结果关闭。 |
| [B/coverage.md:L126](../phase-0-work-items.md#src-b-coverage-126) / 1204 | W4 observation协商/身份/gap  /  EQ双producer、原wire与E query调用边  /  证据不足（B全部故障/重启查询）  /  正向保留身份，SIGKILL缺producer end不可重建；C opaque false-complete反例适用UNI-06不抹平；E负责统一gap | 本轮B producer barrier已交（B.md）；E integrity4项、B+C provenance4项分别通过；缺证：自然crash/全源。 |
| [B/coverage.md:L197](../phase-0-work-items.md#src-b-coverage-197) / 1419 | UNI-01  /  [机制表](../../architecture/runtime-review-20261016/B/mechanism-reuse.md) owner/Port/factory/写点；42检查点  /  满足（B职责登记及已读调用归属）  /  无另建B store/registry/retry/history；C/D/E/A内部完整性不代签，具体组合反例另行不满足 | B机制归属原满足保留；新增19/20行以B.md为当前实现依据，不代签外部owner。 |
| [B/coverage.md:L198](../phase-0-work-items.md#src-b-coverage-198) / 1424 | UNI-02  /  AgentLoop104-111/Loop unitEvents/runtime observe→E RuntimeObservation；EQ  /  证据不足（全部共享记录与故障查询）  /  双producer同sink有正向；缺全资源/全部版本/自然崩溃矩阵，E维护gap，B/C来源失真适用UNI-06 | 本轮B共享producer与E loss已交；全资源/全部版本仍缺证，精确来源保持incomplete。 |
| [B/coverage.md:L204](../phase-0-work-items.md#src-b-coverage-204) / 1454 | UNI-08  /  D0与EQ/真实provider/stdio/TCP、ENV分类  /  证据不足（所有适用实现/环境行为认证）  /  已确认不符合直接登记；Linux当前dirty证据/官方provider/ACP/全树缺少，责任按ENV，缺证不等代码漏审 | 部分交付：阶段1对应P0限定修复见closeout与原组原子表；缺证：该原行的全部实现/四场景/环境联合认证，不能由局部结果关闭。 |
| [B/coverage.md:L217](../phase-0-work-items.md#src-b-coverage-217) / 1479 | 当前dirty-source Linux/nsjail执行world  /  ENV：Darwin本地skip；远端绝对路径nsjail/rootfs存在，但SSH scope controls不可写；D本基线归档overall FAIL/model未跑且非当前dirty源码  /  隔离/UNI-08证据不足；不能称完全没有nsjail，也不能以旧归档验收。D提供当前源码/合法cgroup scope/模型/cleanup证据，B复核结果投影 | 环境限制：delegated cgroup仍缺；阶段1Linux slice不等完整规范验收。 |
| [B/coverage.md:L218](../phase-0-work-items.md#src-b-coverage-218) / 1484 | 官方provider/SDK通用wire  /  真实Qwen Chat/Responses兼容服务可达、原HTTP/SSE已保存；未取得官方多provider认证  /  限定真实provider结论，通用兼容证据不足；C提供正式版本与实际wire，B不重复兼容服务反例 | 环境限制：真实provider额度已耗尽；旧兼容服务工件不等官方多provider。 |
| [B/coverage.md:L220](../phase-0-work-items.md#src-b-coverage-220) / 1494 | 统一类型/行为认证全版本  /  当前schema/运行时/TS分别存在；无本组全量一致性闭环证明  /  证据不足，非“无法读取源码”；由D/C/E类型owner给全方法/枚举/兼容证据，B重核影响的消费行 | 缺证：全方法/枚举/兼容闭环；不得以clean tsc替代。 |
| [C/coverage.md:L28](../phase-0-work-items.md#src-c-coverage-28) / 1542 | M13.a.1；I:270，U:304-309，X05  /  token/cost/calibration；src/context/budget/TokenAccountingRuntime.ts:77-334；src/agent/loop/plugins/builtin/modelCalibrationPolicy.ts:15-23  /  真实local18/calibrated26/exactfalse；retry-calibration-real/session22917  /  不满足  /  跨retry usage被当单输入baseline；此格预算对照均19，未证明admission差值；外部精确count未验  /  C预算／B calibration policy  /  基线绑定实际attempt，区分estimated/provider；官方count成功/失败/取消补证 | 阶段1 P0-15/17 限定修复已交；环境限制：官方count成功/失败/取消完整组合。 |
| [C/coverage.md:L29](../phase-0-work-items.md#src-c-coverage-29) / 1547 | M13.a.2；I:270，U:178-193  /  budget authorization；src/agent/modules/budget/hostModelBudgetPort.ts:1-113 invoke/evaluate；src/context/budget/TokenBudgetManager.ts:189-254  /  budget-cancellation；真实Gateway/stdio42480零发送拒绝；owner cancel30539  /  不满足  /  方法级signal剥离，owner signal注入有局部控制；role/disabled政策待裁  /  C预算／B Loop、E M17  /  两类signal分别测试，原deadline不重置，预算返回不启动生成；政策先声明 | 阶段1 P0-15 方法signal/deadline已交；本轮无新增provider调用。 |
| [C/coverage.md:L51](../phase-0-work-items.md#src-c-coverage-51) / 1607 | U:318-323/621-629 类型/schema/旧新peer  /  src/agent/modules/protocol.ts:1-525；src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts:1-648；src/gateway/protocol/types.ts已读模型相邻端点  /  host invalidModelResponse/method capability、stdio/TCP真实wire；没有新增生成器  /  证据不足  /  当前校验不证明TS/validator/schema全部一致、未知枚举/字段及所有旧新peer双向兼容；目标字段未强加旧wire  /  E wire/SDK／C领域类型，B调用者  /  对应wire版本/方法目录/handler/SDK映射逐项一致与负向能力矩阵 | 缺证：全模型方法/枚举/旧新peer双向对拍；本地真实WS不覆盖全部wire。 |
| [C/coverage.md:L60](../phase-0-work-items.md#src-c-coverage-60) / 1652 | U:543-569 契约验收与证据范围  /  本文件所有实际读行与issues/evidence；production与fixture分别登记  /  本次文档审查及已有正反例  /  证据不足  /  完整行为认证/官方provider/部署未通过；文档完成不等于相关问题关闭  /  各实现维护者／C审查  /  产品整改后依共同场景验收；本次无需等待修复 | 部分交付：阶段1对应P0限定修复见closeout与原组原子表；缺证：该原行的全部实现/四场景/环境联合认证，不能由局部结果关闭。 |
| [C/coverage.md:L74](../phase-0-work-items.md#src-c-coverage-74) / 1692 | UNI-08  /  src/agent/runtime/observation/TraceStore.ts:196-254；src/agent/modules/llm/hostModelModule.ts:1-79  /  Context+provider同sink/独立CLI正向；各真实Gateway反例  /  证据不足  /  共同全部实体/实现与释放范围未有行为认证，局部正向不提升  /  C端点／A/B/D/E  /  同生产root两来源、失败隔离/不重复/同源/释放完整共同证据 | 本轮B+C provenance4项、integrity4项通过；C+D production同sink2项通过，完整全部实现仍缺证。 |
| [C/coverage.md:L86](../phase-0-work-items.md#src-c-coverage-86) / 1717 | M12 host/sidecar 启动缺失  /  hostModelInvokerPort.ts:88-113/dispatcher capability；stdio/TCP非法能力检查  /  证据不足  /  缺方法局部拒绝；所有旧peer/领域ready不足  /  C／E M17  /  版本/必需方法/初始化失败明确拒绝且回滚 | 阶段1 P0-10 局部能力缺失/初始化回滚已交；冻结全部旧peer缺证。 |
| [C/coverage.md:L90](../phase-0-work-items.md#src-c-coverage-90) / 1737 | M13 启动缺失  /  TokenAccountingRuntime.ts:159-285；stats constructor:99-129；405 fallback/schema bootstrap  /  证据不足  /  estimator标记与拒绝局部正向；完整rollback/官方count不足  /  C预算统计／E装配、B消费  /  count缺失来源明确、缺必需预算能力拒绝、失败清理 | 阶段1 P0-10/15 预算能力拒绝/回滚已交；官方count环境限制。 |
| [C/coverage.md:L156](../phase-0-work-items.md#src-c-coverage-156) / 1772 | 官方OpenAI/Anthropic/Google服务及真实Google SDK资源关闭  /  已有真实Qwen兼容Chat/Responses；Google关闭为stub，Anthropic为协议fixture，非官方live  /  证据不足；已有静态/fixture反例仍不满足，不被此限制冲销  /  C/provider维护者：具备服务环境后逐协议正常/取消/usage/关闭核对，不本轮重跑 | 环境限制：官方OpenAI/Anthropic/Google live与实际SDK关闭未验证；C新增本地四provider11项另计。 |
| [C/coverage.md:L159](../phase-0-work-items.md#src-c-coverage-159) / 1787 | Linux/nsjail/rootfs/cgroup与隔离  /  本地Darwin不能给出真实Linux隔离；D有其局部材料但不由C借用成全通过  /  证据不足；C模型侧结论不扩展到执行世界验收  /  D execution/Infra与C provider：相应环境真实运行，保留隔离/资源owner边界 | 环境限制：Linux/cgroup同根完整验收；不由C或E macOS代签。 |
| [D/coverage.md:L49](../phase-0-work-items.md#src-d-coverage-49) / 1863 | M14.a.2 / MI:286–290、X06  /  `ToolRuntime.execute:264–361`；`hostToolPort.ts:50–132,422–444` permission adapter/host context  /  descriptor + host scope → M15；M14 消费决定，不自造 allow；sidecar path 与 native ToolRuntime path 分别装配  /  **满足**：E1/E10 的受支持 stdio/TCP 装配每 call decide1、错 session 拒绝；全部 provider 组合另列 X06 证据不足  /  D M14/M15 ↔ E M17；同 operation 保留 host binding、deny 不启动，无双层授权 | 原D Port调用归属局部满足保留；阶段1 P0-14已交；所有provider组合缺证。 |
| [D/coverage.md:L70](../phase-0-work-items.md#src-d-coverage-70) / 1903 | SEP-06  /  **不满足**（目标完整链路所需公共实体入口缺失）：真实 Gateway/stdio 工具链 E1 不等于完整 SDK submit+entities  /  尚未验证的完整turn行为另为证据不足，但已确认的源码/导出缺失足以判本项不满足；不能由普通 query=function/clean tsc 推成满足；SDK/Gateway/M14/M15 同一 turn 联验 | 本轮SDK entities v2公开/真实WS已交；缺证：完整SDK submit+工具/权限同turn实体联合。 |
| [D/coverage.md:L71](../phase-0-work-items.md#src-d-coverage-71) / 1908 | SEP-07  /  **不满足**（完整同契约验收）：NsjailProvider.ts:71–721 及各 session ports/helper 已审；E9 完整 run FAIL  /  ENV-01/SEP-07，LIFE 两案失败；其他 nsjail/模型/隔离局部通过与 cgroup enforcement 缺证分开；需真实 Linux 完整适用 run | 阶段1 dirty Linux LIFE/import/fork局部已交；delegated cgroup/规范原件仍环境限制。 |
| [D/coverage.md:L73](../phase-0-work-items.md#src-d-coverage-73) / 1918 | SEP-09  /  **不满足**：ToolRuntime:44–659、toolBatchStages:29–127 与 M16/M04 边  /  E1/E6/E8；非取消四案消息收据 join 不补足 raw fact，取消重复保存/重启表达分歧；D/B/M04 共同核事实、文件快照、消息和 receipt | 阶段1 P0-02/07 B/D/A原提交链修复已交；全扩展点共同证据缺证。 |
| [D/coverage.md:L74](../phase-0-work-items.md#src-d-coverage-74) / 1923 | SEP-10  /  **证据不足**：Tracking.observe:81–108、ToolRuntime report605–626、hostToolPort/M17、RuntimeObservation  /  当前 trace 缺真实 provider attempt/log，不能证明跨 sidecar parent/attempt/trace 全链；D/E 与 provider 联验 sink 失败不改业务、身份保留 | E默认stdio自然read_file夹在两次实际localhost HTTP/audit之间，同turn原parent/attempt/requestLog/native settlement/trace normal及sink失败2/2、strict0；C/D只读窄复签。实际bytes相等不等来源mapping完整，原query仍incomplete/reconstructable=false；准确工件与失败历史见E.md。 |
| [D/coverage.md:L87](../phase-0-work-items.md#src-d-coverage-87) / 1953 | ME:275–283,621–631 类型权威  /  **满足**（D Port 类型来源）：Provider.ts、PermissionDecisionPort.ts、ExecutionWorldBundle.ts、hostToolPort 序列化复用既有类型；**证据不足**（自动一致性闭环）  /  未有全套生成/校验脚本证明；不存在该脚本本身不额外定违约。协议/Port/SDK owner 核 wire schema映射及负例；E4 缺实体类型出口另记 | D Port类型来源原满足保留；缺证：全wire/schema/SDK自动闭环。 |
| [D/coverage.md:L94](../phase-0-work-items.md#src-d-coverage-94) / 1983 | ME:543–569 契约一致性验收  /  **不满足**（实现验收）：E9完整FAIL、E5原八项0/8及 E2/E3/E6反例；本轮 review 完成另计  /  原失败不弱化、不合并不同 run；修后只重验受影响条款/双方及必要真实环境 | 部分交付：阶段1对应P0限定修复见closeout与原组原子表；缺证：该原行的全部实现/四场景/环境联合认证，不能由局部结果关闭。 |
| [D/coverage.md:L97](../phase-0-work-items.md#src-d-coverage-97) / 1998 | LU:15–31,65–75,136–169 阶段/固定提交/取消  /  **不满足**（D共同提交边）：toolBatchStages65–127及E6；取消先拒绝本地等待而Host仍保存，补偿再保存，违反开始提交须等确认的边界；**证据不足**（所有toolResults扩展点）  /  D/B/M04复验beforeToolCommit保留身份/数量/顺序/权限阻断、无直接Context写入、固定commit不重试；B拥有插件effects裁决内部。completed/取消事件不充当业务持久事实；LU不新增宿主崩溃exactly-once保证 | 阶段1 P0-07取消提交等确认/无重复已交；全toolResults扩展点缺证。 |
| [D/coverage.md:L126](../phase-0-work-items.md#src-d-coverage-126) / 2043 | UNI-08 行为证明  /  **证据不足**：SEP真实接线和M16/M04 message joins有证据；同sink两个真实领域实体来源/全release/缺口未完整证明，不能用测试Context/Permission样例冒充已迁移  /  D/E/第二领域owner；真实双来源、无重复效果、失败隔离、同源query和释放负例 | 本轮C+D生产同sink装配2/2通过，保留本地provider adapter边界；不能以样例emit或A冷源回灌代替。 |
| [D/coverage.md:L146](../phase-0-work-items.md#src-d-coverage-146) / 2083 | X13  /  **不满足**（TRACK-04共享；全链另有缺证）  /  D Tracking30–108/ToolRuntime report605–626 ↔ E M19/M20；incomplete兼容投影丢原因，SEP-10 provider日志缺证。修后保留producer/event/sequence/gap，同query/日志失败不改业务 | TRACK04理由/SDK兼容与scope已交；同D74新2/2保留原producer/event/sequence和sink_loss/sequence_gap:<producer>/provider_attempt_unobserved，实际效果/终态各一次、重复query无emit。C/D窄复签仅本地输入，非远端provider/完整来源重建。 |
| [D/coverage.md:L159](../phase-0-work-items.md#src-d-coverage-159) / 2103 | nsjail provider/各session port  /  **满足**（fail-closed代码/已有slice）：平台/rootfs/path/generation/capacity/cgroup依赖校验；完整环境验收另计  /  **证据不足**：stop/fence/cgroup kill已读，E9 LIFE失败但未证明远端同根因；Linux/model/cgroup证据分run  /  **证据不足**：handles/egress/cgroup/transport清理代码及局部Linux正例，完整acceptance仍FAIL，不能继承Host反例为nsjail泄漏  /  **证据不足**：binding/generation/fork/delete/新scope代码已审，真实全部替换/失败rollback/限额联验不足 | 阶段1Linux局部已交；环境限制：cgroup enforcement/所有失败rollback组合。 |
| [D/coverage.md:L160](../phase-0-work-items.md#src-d-coverage-160) / 2108 | native world/工具scheduler  /  **满足**（本地策略）：sandbox缺失拒绝，无静默fallback；端口兼容已读，BASE-02测试缺陷另存  /  **不满足**（资源整体）：scheduler finally/drain正例，但E3 draining仍准入；E6取消重复结果交接  /  **不满足**：E3 dispose后新subprocess及fs仍写入；D-WORLD-01  /  **证据不足**：通过bundle/handle注入新scope，旧world关闭缺口已知；无完整所有Port替换验收 | 阶段1 P0-07/12/13本地dispose/drain修复已交；所有Port替换验收缺证。 |
| [D/coverage.md:L162](../phase-0-work-items.md#src-d-coverage-162) / 2118 | tracking/observation/query  /  **不满足**（实例装配/查询scope）：生产共享store注入正例，隐式new TRACK-03；E-20/E-21既有查询范围/完整性反例  /  **不满足**（完整性投影）：incomplete→truncated TRACK-04；sink失败隔离局部成立，不改变业务  /  **证据不足**（D全部scope）：owner负责sink flush/dispose；E-25的child/remote producer释放已有**不满足**反例，默认Gateway不外推  /  **证据不足**：新producer/scope规则已读，真实双来源/更换sink/query路由未全证；不能声称旧memory历史迁移 | 本轮D固定handle scope/E可信root和共享store已交；同sink模型producer本地联合2/2通过，memory历史不迁移。 |
| [E/coverage.md:L22](../phase-0-work-items.md#src-e-coverage-22) / 2166 | C-UNI 公共机制复用  /  ME:126–141  /  不满足，另有证据不足  /  下方56格逐项；不能由文件同名或局部scope测试推定统一接线 | 本轮19/20/21增量已交见E.md；UNI08待C+D真实同sink；不合成56格全绿。 |
| [E/coverage.md:L27](../phase-0-work-items.md#src-e-coverage-27) / 2191 | C-TYPES 类型来源/显式映射/能力与错误闭环  /  ME:622–630  /  不满足：SDK丢scope/gap/unknown，entities导出缺失；自动一致性闭环未实现  /  E-01/E-05/E-06/E-12及EV-ENV；v2 protocol、Gateway types和SDK DTO各有来源，不能混称单一wire；复验schema/validator/handler/SDK语义 | 阶段1 scope/gap/unknown与本轮entities export/v2已交；全自动一致性及旧发行缺证。 |
| [E/coverage.md:L37](../phase-0-work-items.md#src-e-coverage-37) / 2236 | C-CONFORM 一致性验收/共同场景  /  ME:545–568；RC:203–220  /  不满足：实现存在26项反例；审查记录可完整登记而不等整改  /  本节30检查点/UNI/四场景/X、issues关联表、证据强度表；未具备所有Port实现共同认证，不能声明迁移通过 | 部分交付：阶段1对应P0限定修复见closeout与原组原子表；缺证：该原行的全部实现/四场景/环境联合认证，不能由局部结果关闭。 |
| [E/coverage.md:L96](../phase-0-work-items.md#src-e-coverage-96) / 2411 | CM-09 方法声明与默认（ME:193）  /  protocol、host ports、dispatcher全文，方法表ME:239–260  /  证据不足：参数/返回/门禁有实现，所有方法主语义/写权限/重试/收据声明未完整逐方法认证；E与各Port owner补目录，不隐式假定可重试 | 缺证：全方法主语义/重试/收据逐方法认证；可本地补目录，未完成。 |
| [E/coverage.md:L102](../phase-0-work-items.md#src-e-coverage-102) / 2431 | RC-RECEIPT 明确entry而非snapshot/void（RC:178–184）  /  dispatcher:292–419、hostTurnCallbacks:1–130、HostSteerCommit:1–58；93项局部批次  /  证据不足：所审新端收据验证/legacy确认分支有证据，所有旧端/全部owner同写未联合认证；A持久owner提供，E序列化保留，不造entryId | 阶段1新收据/legacy限定修复已交；冻结旧端所有owner联合仍缺证。 |
| [E/coverage.md:L137](../phase-0-work-items.md#src-e-coverage-137) / 2586 | SDK分层/非法身份/seq/未知event（SDK:481–513）  /  transport/client/gateway-protocol/types全文；transport121/121原批次  /  不满足：E-06 reader忽略gap/seq；未知可选事件兼容局部通过不覆盖未知终态，全部扩展字段透传矩阵证据不足；E维护显式映射 | 阶段1 E06 gap/seq修复已交；全部未知终态/扩展字段矩阵缺证。 |
| [E/coverage.md:L141](../phase-0-work-items.md#src-e-coverage-141) / 2606 | SDK类型/export与fake transport（SDK:620–644）  /  sdk types:1–1697、index:1–48；源码测试原记录  /  不满足：entities source/export缺失、E-06/E-26反例；完整自动typecheck/source-built一致性仍证据不足；E提供公开包验证，不修改原断言 | 本轮SDK独立编译/public entities/真实WS已交；完整发行包/冻结旧版缺证。 |
| [E/coverage.md:L142](../phase-0-work-items.md#src-e-coverage-142) / 2611 | SDK真实Gateway10场景（SDK:645–660）  /  已有packed/local Gateway正常文本、embedded/MCP/hook；WS/stdio/FileRegistry负例  /  不满足：E-05/E-06/E-12/E-26；真实Gateway不等真实provider，缺全十场景共同输入工件；E与A/B/C/D对应owner共同复验 | 见下方原十场景逐项表；未运行统一十场景全链。 |
| [E/coverage.md:L143](../phase-0-work-items.md#src-e-coverage-143) / 2616 | SDK新旧版本矩阵（SDK:662–670）  /  compat:1–24、protocol/transport全文  /  证据不足：当前版本局部不能认证上一受支持SDK/Gateway双向组合；E冻结旧包/peer并保留协商拒绝证据 | 环境输入限制：缺冻结上一支持SDK/Gateway发行物，不能以当前模拟旧能力替代。 |
| [E/coverage.md:L144](../phase-0-work-items.md#src-e-coverage-144) / 2621 | SDK PR边界/parity（SDK:672–708）  /  本次只写E四文档；没有SDK实现改动  /  不适用本次文档审查的变更前后parity/受限适配注入审批；实现整体parity证据不足，历史套件不替代未来修复的同输入比较 | 阶段1限定parity保留；本轮增量同输入校验分列，完整parity缺证。 |
| [E/coverage.md:L145](../phase-0-work-items.md#src-e-coverage-145) / 2626 | SDK query/Options/动态控制（SDK:715–718）  /  client:968–2025,2731–3888、types全文；control42项原批次  /  不满足：E-26初始化停止后继续；不支持字段/各控制所有capability组合另证据不足，E不能静默接受目标能力 | 阶段1 E26初始化停止修复已交；全部动态控制能力组合缺证。 |
| [E/coverage.md:L150](../phase-0-work-items.md#src-e-coverage-150) / 2651 | SDK打包黑盒/完成门槛（SDK:737–793,936–947）  /  packed SDK已有局部黑盒，当前完整pack/typecheck/全部场景未重跑；未构建dist  /  不满足：实现已存在明确失败；完整包外fixture/parity/版本组合证据不足；这些是产品交付门槛，不是要求本组为文档更改重建共享产物 | 缺证：当前完整pack/包外全场景/版本组合；仅独立输出compile非正式发行。 |
| [E/coverage.md:L204](../phase-0-work-items.md#src-e-coverage-204) / 2776 | MP-5 收据能力与旧端保存兼容  /  client:1–1812；dispatcher:1–648；TurnRunner:1–961  /  证据不足：新收据/legacy分支已读且93项局部覆盖，冻结旧端真实两种协商装配共同证据不足；A保留业务entry+receipt同写，E不能只见host端口就跳过旧事件保存 | 冻结旧peer输入缺失；当前模拟legacy证据不能替代。 |
| [E/coverage.md:L238](../phase-0-work-items.md#src-e-coverage-238) / 2821 | M17  /  满足：传输/原业务owner分开  /  证据不足：全owner同sink联合  /  不满足：E-01/E-03  /  不满足：目标manifest/等价记录与必需校验缺失，MF-01–11  /  不满足：E-03同operation重做  /  不满足：E-01状态映射  /  不满足：E-07/E-18/E-23 retention/drain  /  不满足：TCP重复/EOF反例 | 阶段1 P0-08/10局部交付；UNI08全owner同sink/冻结旧peer仍缺证。 |
| [E/coverage.md:L242](../phase-0-work-items.md#src-e-coverage-242) / 2841 | M21.b  /  满足：交付fence与业务结果分开  /  不满足：E-04跳过尾部释放  /  不满足：E-12结果投影改分类  /  不满足：E-14/E-15资源装配  /  证据不足：所有late run/代次窗口  /  不满足：E-12 live/durable  /  不满足：E-04/E-13/E-16/E-24  /  不满足：真实WS/释放链反例 | 阶段1 P0-09/12修复已交；P0-23未授权，不在本轮开发，仍缺等待恢复证据。 |
| [E/coverage.md:L257](../phase-0-work-items.md#src-e-coverage-257) / 2871 | M21.a  /  不满足：E-11未发布Handle/Loop回滚  /  证据不足：真实非合作资源实际退出；局部consumer close已证  /  不满足：E-11正式factory和父子释放  /  不满足：E-11 Router两代Loop/writer遗漏 | 阶段1 P0-12 factory回滚/释放限定已交；实际非合作远端退出仍缺证。 |
| [E/coverage.md:L259](../phase-0-work-items.md#src-e-coverage-259) / 2881 | M21.c  /  不满足：E-26停止初始化后迟到服务/submit  /  不满足：E-06/E-12 gap/终态  /  不满足：E-26 non-strict close迟到MCP  /  不满足：E-05/E-06/E-12重读/恢复投影；完整服务handoff证据不足 | 阶段1 P0-09/12 SDK停止/投影修复已交；冻结旧peer/完整handoff缺证。 |

## 63单元与126检查点

每行保留原.a/.b/.c以及.1/.2身份，不以63/126目录数量替代覆盖。当前状态必须回原组逐符号/逐行原子表；阶段1已交付的限定事实见closeout，本表未重审的检查点明确“未作阶段2联合复签”。下列63行各含两个检查点，不产生新身份。

| 单元 / 两检查点 | 原维护卡行 | 当前owner/证据 | 阶段2联合状态 |
|---|---|---|---|
| M01.a / M01.a.1 / M01.a.2 | [42](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M01.b / M01.b.1 / M01.b.2 | [43](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M01.c / M01.c.1 / M01.c.2 | [44](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M02.a / M02.a.1 / M02.a.2 | [61](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M02.b / M02.b.1 / M02.b.2 | [62](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M02.c / M02.c.1 / M02.c.2 | [63](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M03.a / M03.a.1 / M03.a.2 | [80](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M03.b / M03.b.1 / M03.b.2 | [81](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M03.c / M03.c.1 / M03.c.2 | [82](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M04.a / M04.a.1 / M04.a.2 | [99](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M04.b / M04.b.1 / M04.b.2 | [100](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M04.c / M04.c.1 / M04.c.2 | [101](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M05.a / M05.a.1 / M05.a.2 | [118](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M05.b / M05.b.1 / M05.b.2 | [119](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M05.c / M05.c.1 / M05.c.2 | [120](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M06.a / M06.a.1 / M06.a.2 | [137](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M06.b / M06.b.1 / M06.b.2 | [138](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M06.c / M06.c.1 / M06.c.2 | [139](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M07.a / M07.a.1 / M07.a.2 | [156](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M07.b / M07.b.1 / M07.b.2 | [157](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M07.c / M07.c.1 / M07.c.2 | [158](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M08.a / M08.a.1 / M08.a.2 | [175](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M08.b / M08.b.1 / M08.b.2 | [176](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M08.c / M08.c.1 / M08.c.2 | [177](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M09.a / M09.a.1 / M09.a.2 | [194](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M09.b / M09.b.1 / M09.b.2 | [195](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M09.c / M09.c.1 / M09.c.2 | [196](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M10.a / M10.a.1 / M10.a.2 | [213](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M10.b / M10.b.1 / M10.b.2 | [214](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M10.c / M10.c.1 / M10.c.2 | [215](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M11.a / M11.a.1 / M11.a.2 | [232](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M11.b / M11.b.1 / M11.b.2 | [233](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M11.c / M11.c.1 / M11.c.2 | [234](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M12.a / M12.a.1 / M12.a.2 | [251](../../architecture/agent-runtime-internals.zh.md) | [C阶段2](C.md)、[阶段1收口](../phase-1/closeout.md)；原C/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M12.b / M12.b.1 / M12.b.2 | [252](../../architecture/agent-runtime-internals.zh.md) | [C阶段2](C.md)、[阶段1收口](../phase-1/closeout.md)；原C/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M12.c / M12.c.1 / M12.c.2 | [253](../../architecture/agent-runtime-internals.zh.md) | [C阶段2](C.md)、[阶段1收口](../phase-1/closeout.md)；原C/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M13.a / M13.a.1 / M13.a.2 | [270](../../architecture/agent-runtime-internals.zh.md) | [C阶段2](C.md)、[阶段1收口](../phase-1/closeout.md)；原C/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M13.b / M13.b.1 / M13.b.2 | [271](../../architecture/agent-runtime-internals.zh.md) | [C阶段2](C.md)、[阶段1收口](../phase-1/closeout.md)；原C/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M13.c / M13.c.1 / M13.c.2 | [272](../../architecture/agent-runtime-internals.zh.md) | [C阶段2](C.md)、[阶段1收口](../phase-1/closeout.md)；原C/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M14.a / M14.a.1 / M14.a.2 | [289](../../architecture/agent-runtime-internals.zh.md) | [D阶段2](D.md)、[阶段1收口](../phase-1/closeout.md)；原D/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M14.b / M14.b.1 / M14.b.2 | [290](../../architecture/agent-runtime-internals.zh.md) | [D阶段2](D.md)、[阶段1收口](../phase-1/closeout.md)；原D/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M14.c / M14.c.1 / M14.c.2 | [291](../../architecture/agent-runtime-internals.zh.md) | [D阶段2](D.md)、[阶段1收口](../phase-1/closeout.md)；原D/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M15.a / M15.a.1 / M15.a.2 | [308](../../architecture/agent-runtime-internals.zh.md) | [D阶段2](D.md)、[阶段1收口](../phase-1/closeout.md)；原D/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M15.b / M15.b.1 / M15.b.2 | [309](../../architecture/agent-runtime-internals.zh.md) | [D阶段2](D.md)、[阶段1收口](../phase-1/closeout.md)；原D/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M15.c / M15.c.1 / M15.c.2 | [310](../../architecture/agent-runtime-internals.zh.md) | [D阶段2](D.md)、[阶段1收口](../phase-1/closeout.md)；原D/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M16.a / M16.a.1 / M16.a.2 | [327](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M16.b / M16.b.1 / M16.b.2 | [328](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M16.c / M16.c.1 / M16.c.2 | [329](../../architecture/agent-runtime-internals.zh.md) | [B阶段2](B.md)、[阶段1收口](../phase-1/closeout.md)；原B/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M17.a / M17.a.1 / M17.a.2 | [346](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M17.b / M17.b.1 / M17.b.2 | [347](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M17.c / M17.c.1 / M17.c.2 | [348](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M18.a / M18.a.1 / M18.a.2 | [365](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M18.b / M18.b.1 / M18.b.2 | [366](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M18.c / M18.c.1 / M18.c.2 | [367](../../architecture/agent-runtime-internals.zh.md) | [A阶段2](A.md)、[阶段1收口](../phase-1/closeout.md)；原A/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M19.a / M19.a.1 / M19.a.2 | [384](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M19.b / M19.b.1 / M19.b.2 | [385](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M19.c / M19.c.1 / M19.c.2 | [386](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M20.a / M20.a.1 / M20.a.2 | [403](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M20.b / M20.b.1 / M20.b.2 | [404](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M20.c / M20.c.1 / M20.c.2 | [405](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M21.a / M21.a.1 / M21.a.2 | [422](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M21.b / M21.b.1 / M21.b.2 | [423](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |
| M21.c / M21.c.1 / M21.c.2 | [424](../../architecture/agent-runtime-internals.zh.md) | [E阶段2](E.md)、[阶段1收口](../phase-1/closeout.md)；原E/coverage | 未作全检查点阶段2联合复签；本轮增量范围见组表 |

## X01–X15双方边

来源：原E/coverage 209–229与迁移台账X边；原问题及已交阶段1证据不抹除。

| 边 | 原owner/确认责任 | 当前证据与缺口 |
|---|---|---|
| X01 | A保存输入→B Context apply | 阶段1 P0-01/02/05已交；同输入最终源码联合全组合缺证 |
| X02 | B effects→Context/control | B原effect/控制归属；本轮未复签全插件 |
| X03 | B压缩预留→A保存→B应用 | 阶段1 P0-06已交；全provider/失败组合缺证 |
| X04 | B canonical→C attempt→E trace | 本轮真实local adapter+JSONL链已验；opaque来源及SDK wire明确gap |
| X05 | C逐attempt→A聚合→E投影 | 阶段1 P0-04/17限定对账已交；全部官方provider完整账缺证 |
| X06 | D permission/tool→B投影，E传输 | 阶段1 P0-07/14已交；SDK submit同turn entities组合缺证 |
| X07 | D/B事实→A writer | 阶段1原身份/数量已验；全部扩展点缺证 |
| X08 | B compensation→A确认 | 阶段1取消等确认/不双保存已交；crash不扩exactly-once |
| X09 | B checkpoint→A Context恢复 | 阶段1 P0-03/05/06限定已交；crash/共享后端缺证 |
| X10 | E Hook↔A/B caller | 阶段1 P0-11 scope/取消/代次已交；全贡献实现缺证 |
| X11 | B Loop→A result→E Handle | 阶段1 P0-12终态/drain已交；远端非合作资源实际退出缺证 |
| X12 | E transport↔A/B/C/D owners | 阶段1实际stdio/TCP unknown/重放已交；全方法及冻结旧peer缺证 |
| X13 | owner facts→B observation→E sink/query | 本轮scope/loss+P0-19已验；C+D production同sink2/2已验；不从日志生成业务确认 |
| X14 | A artifacts↔M03→E Web/SDK | 本轮P0-32辅助结果/归因字段透传；完整恢复非P0-32授权 |
| X15 | E Handle→Gateway→SDK | 阶段1释放/投影限定已交；旧发行/Windows/完整handoff缺证 |

## UNI-01–08

原E 56格、其他组适用格继续由原coverage逐格约束；本表新增一列当前增量，未提升成模块PASS。

| 规则 | 本轮当前事实 | 尚缺认证 |
|---|---|---|
| UNI-01 | 原机制owner/Port不转移；query只读 | 全跨域新增写点联合复签 |
| UNI-02 | B统一RuntimeRecord；C request和D实体来源可定位 | C模型实体production同sink已接且2/2通过；全owner未代签 |
| UNI-03 | A冷读不acquireWriter/不重emit；SDK不补业务保存 | 全owner/full turn一次副作用组合 |
| UNI-04 | E共享entityStore、D可信project-generation scope | C原observer注入同sink已验；caller observer保留由C专项核验，E未重跑 |
| UNI-05 | 跨project同producer/eventId不冲突；C原attempt audit匹配 | 冻结旧版本/全部转发身份 |
| UNI-06 | v2 capability、reasons、默认脱敏、fork旧void unavailable | 旧发行包双向/全方法未知枚举 |
| UNI-07 | cursor进程本地、store memory gap显式；不造历史权威 | 所有生产buffer释放/自然崩溃矩阵 |
| UNI-08 | A/C同query与D production scope分别已验 | C+D两真实领域producer同sink、无重复、失败隔离/释放2/2通过；全域/全平台仍缺证 |

## 四生命周期场景

保留原E七模块×四场景28格，各原行历史结论见E/coverage 247–259；“阶段1已交”只限closeout注明局部，不等全场景通过。

| 模块 | 初始化缺失/失败 | 运行断连/取消/能力失败 | 卸载 | 替换 |
|---|---|---|---|---|
| M09 | 阶段1能力/失败回滚已交；全激活组合缺证 | 阶段1取消/后续接纳已交 | 阶段1共享bus/drain已交 | 阶段1旧句柄代次已交；全插件缺证 |
| M17 | 阶段1握手/能力拒绝已交；旧peer缺证 | 阶段1TCP unknown/重复/EOF已交 | 阶段1drain已交；crash不认证 | 旧operation保留已交；冻结版本缺证 |
| M19 | 本轮缺config/scope明确unavailable；全源缺sink待验 | loss/observer失败已交 | B producer barrier/E flush已交 | child/remote scope已交；C模型sink本地已验 |
| M20 | 禁用/缺config/非法selector已交 | scope/cursor/source失败已交 | 不适用一次只读CLI无长期owner | 旧cursor明确unavailable；旧发行source版本缺证 |
| M21.a | 阶段1factory回滚已交 | 实际非合作远端退出缺证 | 阶段1Handle父子/drain已交 | 阶段1旧代释放已交；全部provider缺证 |
| M21.b | 阶段1lease/storage回滚已交 | 交付drained/detached已交；全部等待恢复缺证 | 阶段1admission/tail释放已交 | 阶段1旧generation拒绝已交 |
| M21.c | 阶段1SDK迟到初始化停止已交 | gap/unknown已交 | 阶段1SDK/MCP关闭已交 | 投影恢复限定已交；完整handoff/旧peer缺证 |

## SDK原十场景

来源：docs/sdk/pilotdeck-sdk-development-sop.zh.md:645–660。十个场景现均有当前阶段2源码的固定本地输入证据，分批最小验证而非同一次全套：2/3/4各一例并共同覆盖8，5/10/7/9/1/6各一例。真实Gateway不等真实provider；后续生产修复不倒推为旧工件已重跑，影响范围/strict见E.md。

| # | 原场景 | 当前证据 | 下一项/限制 |
|---|---|---|---|
| 1 | 创建session并完成纯文本turn | 新public SDK/WS/default stdio纯文本1/1；模型1/无tool效果、live与durable结果逐字相同、单终态、close dispose1 | 修复SDK同block delta/snapshot双拼；旧失败工件保留，本地fixture不追加provider额度 |
| 2 | 只读工具完整lifecycle | 本批SDK→localhost WS→默认stdio→原read_file读1、权限0、写0；原结果进入下轮模型及durable session query；修后durable model3条，冻结输入本地通过 | C执行E专项，E独立实读工件；本地模型fixture，不外推真实provider/发行版 |
| 3 | 写工具人工allow | 同输入SDK权限allow1→原write_file写1；决定前文件不存在；output.txt live/history一致、close dispose1；修后durable model3条，本地通过 | 旧records0失败工件保留；原严格项目过滤不变，不重归属旧历史 |
| 4 | 人工deny不误判成功 | 同输入SDK deny1、写0、tool.failed/permission_denied、模型tool_result.isError；修后durable model3条，本地通过 | 终轮文本成功不等工具成功；拒绝无写入，旧失败保留 |
| 5 | steer/cancel steer | 新public SDK/WS/default stdio同链1/1：两steer取消一项，原durable commit/applied及次模型保留项各1，取消项0，重复query零消费 | 固定模型fixture本地输入通过；发行物/平台组合另缺证 |
| 6 | abort运行turn | 新public SDK主动runs.abort于公开stream delta后1/1；原signal1、drain前promise未返回、drain后active0/单终态与原turn_result1、结果查询aborted、零重执行 | 独立于断线；本地fixture合作取消，不认证远端计算实际停止，无新增provider额度 |
| 7 | resume/fork | SDK重启后原持久源resume续问、默认fork+子续问最终1/1；原先读后写backup复制bytes一致、carried terminal/turn_result嵌套session均子身份 | 旧缺step_completed及nested result父身份两项失败保留；本次tool-results/subagents absent，D provider fork/全辅助组合另缺证 |
| 8 | transcript/usage/artifacts查询 | 本批真实SDK同turn session.entry durable35/38/35、execution2、allow artifact1；usage3含title1+agent2；修后每案live/durable model各3、host/main/唯一attempt门禁通过 | 仅上述三输入本地查询通过；模型统计incomplete/not_invocation_history、unknown来源保留，跨重启/旧发行另缺证 |
| 9 | MCP tool | 新public SDK/WS配置localhost endpoint→原MCP tool/permission链1/1：handler1/permission1/result进次模型/原实体查询/close dispose1 | 本地固定输入通过；全部贡献/旧发行/远端provider不外推 |
| 10 | 断线恢复或result_unknown | 新public SDK原write效果1后断submit WS，同run新连接先unknown后原aborted收据、顺序observe/越界gap明确，零重执行1/1 | 普通断线按原合同abort；冻结旧peer/crash/跨主机缺证 |

## 本地后续门禁

本批精确入口为`tests/sdk/E-phase2-tool-query-chain.spec.ts`，固定原工具名/参数、提示词、Node22、当前同一dirty源码及本地ModelRuntime fixture。实际public SDK/Gateway/stdio/权限/工具/Node world和持久查询均在同一session；执行provider为计数包装的Node world，不认证OS隔离。最终为C执行E冻结专项3/3、E独立结构化实读exit0，工件`/tmp/pilotdeck-phase2-C-sdk-final-gates-20261020/`及同名.log；E在B类型落盘后联合strict exit0。原失败工件`/tmp/pilotdeck-phase2-E-sdk-tool-query-isolated-20261020/`保留，准确历史记E.md；模型token/cost unknown保持unknown，不补造provider usage。

| 场景 | 已定位可复用入口 | 尚需同链输入/依赖及归属 |
|---|---|---|
| 5 steer/cancel | 新`tests/sdk/E-phase2-steer-reconnect.spec.ts` scenario5；原`tests/gateway/steer-turn.spec.ts:10`、`tests/agent/modules/sidecar-client.spec.ts:418`、SDK `client.ts:1427/1445` | 固定输入本地1/1；门闩、原durable/公开applied、模型消费及重复query工件见E.md；未改B生产 |
| 7 resume/fork | 新`tests/sdk/E-phase2-resume-mcp.spec.ts` scenario7；A新`tests/session/A-phase2-fork-step-closure.spec.ts`；原`tests/sdk/session-transcript-restore-e2e.spec.ts:89`、`tests/sdk/agents-e2e.spec.ts:6876/7166`；P0-32旧专项不重跑 | 原native host world/storage，无fixture provider fork；E修原fork精确step completion及carried nested result身份后默认SDK7最终1/1，实际file-history copied；tool-results/subagents未产生不冒称复制成功；D provider fork另需原能力，失败工件见E.md |
| 9 MCP tool | 新`tests/sdk/E-phase2-resume-mcp.spec.ts` scenario9；原`tests/sdk/agents-e2e.spec.ts:1965/6527`；SDK createSdkMcpServer/tool/client.mcp.setServers | 本地组合1/1，实际handler/permission/tool/result/原实体/close均有工件；非配置fragment，通过边界见E.md |
| 10 reconnect/unknown | 新`tests/sdk/E-phase2-steer-reconnect.spec.ts` scenario10；原`tests/gateway/run-registry.spec.ts:179/306/373`、`tests/agent/modules/E-phase1-process-owner-recovery.spec.ts:31`；SDK runs.reattach/observe/result | 普通断连本地1/1，原effect后unknown→原aborted收据、seq/gap及零重执行工件见E.md；crash/冻结旧peer/跨主机另列限制 |

原失败边界：同session journal的projectPath为execution workspace，C ModelStatsEntitySource绑定宿主projectRoot严格过滤后为空。现B可选readonly AgentRuntimeConfig.projectRoot类型、E可信root注入、A原native model port消费及C统计caller role修复均落盘；B核实Loop context没有projectPath消费点，未扩空协议。原严格过滤与execution cwd不变，旧历史不重归属。最终原三输入包括非空、host身份、main角色、唯一attempt及只读cwd门禁3/3；整个场景8的全部跨重启/发行组合仍未认证。

1/6精确入口`tests/sdk/E-phase2-text-abort.spec.ts`，1最终log`/tmp/pilotdeck-phase2-E-sdk-text-final-20261020.log`与工件`/tmp/pilotdeck-phase2-E-sdk-text-abort-final-20261020/pure-text.json`；6最终log`/tmp/pilotdeck-phase2-E-sdk-abort-second-20261020.log`与工件`/tmp/pilotdeck-phase2-E-sdk-text-abort-second-20261020/explicit-abort.json`。本地模型fixture、Node world计数包装、stats显式tmp。纯文本双拼生产修复及历史、主动取消初轮fixture超时另见E.md；没有用10断连代替6主动abort。

## 剩余逐行处置

下表逐一对应上方60条原来源，不新增审查身份。`L`是本地可执行但尚未组合/复签，`X`是确需外部输入，`M`同时包含两类，`S`是限定条款已有证据且只待原owner复签，`O`是后续阶段范围（原未授权，最新已授权但尚未启动）。每项列具体余量而非无限泛称全部缺证；分类不等于已执行。下表原余量及动作定义保留，执行进展以随后“本批执行结果”节为准。

23:00收敛后的解释以本节及随后有限动作表为准，前方逐行附录保留历史原结论，不把其中旧“待接/全量待验”再生成任务。S可包含本轮已获原owner限定复签者，最终采用范围仍归协调；X只表示该行具体外部子义，不将整个原行推成环境阻塞。

| 原来源简称 | 分类 | 具体剩余项、责任与所需输入 |
|---|---|---|
| A coverage L34 | X | D提供同版Linux/rootfs/cgroup与provider组合；本地候选导入已有证据 |
| A coverage L96 | X | A/C已只读复签原E-phase1-native-usage-projection五发送、单attempt、0.25/0.5/known0/fallback/unknown及冷账；无新增本地缺口。官方provider真实usage/多attempt外部边界保留 |
| A coverage L119 | S | A/B原producer与E可信root已接线；实际Gateway/host invocation/native commit同store联合已交，详见E.md A119。只读复签本地限定子义，不代签全实现/环境 |
| A coverage L121 | X | 原条款为运行TCP断链后unknown/查询/禁止重做，原owner recovery及SDK10已交；不新增业务crash恢复门禁，SIGKILL观测另归B126。自然远端停止需provider |
| A conformance L33 | M | 已有stage rollback/generation/cursor/dispose原证据沿S0只读签证，唯一跨代组合归R1/O1；provider实际停止外部输入 |
| A conformance L39 | M | 当前目录已交并限定复签；仅K1扩展映射、K2动态control、P1当前包验证按原子义补；冻结上一支持peer单列 |
| A conformance L45 | X | 本地memory排空已交，原条款剩同次官方远端capture/close完整链 |
| A conformance L48 | M | 汇总行：只读S0并引用R1/R2/O1/K1/K2/P1/P2适用子义，不另生四生命周期全集；Linux/provider/旧peer独立 |
| A conformance L60 | M | 汇总行：原typed effects/unknown/receipt已有证据只读S0；共用上述唯一动作，外部远端/cgroup/版本单列 |
| A conformance L65 | X | 冻结上一支持peer两协商模式及A原entry/receipt同写工件 |
| A conformance L190 | X | 同A96的原联合输入已由A/C复签，不再待做；官方精确费用/usage与未认证provider组合另需输入 |
| B coverage L111 | X | D/Infra提供合法delegated cgroup与当前源码同根执行环境 |
| B coverage L115 | M | [同一当前方法目录](current-method-map.md)：104 Gateway/96 SDK/64 capabilities、29 host结构对拍及各owner限定复签已交；B single修复5/5，冻结旧SDK/peer仍需输入 |
| B coverage L122 | M | 汇总行归S0和R1/R2/O1，不再为每Port重复全部四场景；Linux/官方provider输入另列 |
| B coverage L126 | S | 原B-phase2-producer-sigkill真实SIGKILL、flush后缺end、原query重复不改bytes，1/1 strict0已交；工件/tmp/pilotdeck-B-phase2-sigkill-1792504978366/acceptance.json；非业务crash恢复 |
| B coverage L197 | S | 原机制登记已满足，B只复签本轮新增写点/既有Port归属，无需重跑目录 |
| B coverage L198 | M | B共享producer barrier、E loss tail及A/C/D接线已交；只读S0核现有来源，唯一新reload组合O1；旧版本输入另列 |
| B coverage L204 | M | 汇总行沿S0和有限动作合并签证；Linux/provider/ACP外部合同输入另列，不另建通用实现全集 |
| B coverage L217 | X | D/Infra合法cgroup scope、规范原件及同源码rootfs执行权 |
| B coverage L218 | X | C官方多provider服务/版本/额度及实际wire，不用旧兼容服务代替 |
| B coverage L220 | M | 同一[current-method-map](current-method-map.md)当前结构/限定复签及single已交；K1/K2只补既有合同具体格，不要求每方法新payload测试；冻结旧版本另需输入 |
| C coverage L28 | X | 官方count成功/失败/取消服务与配额；本地baseline修复已交 |
| C coverage L29 | S | 方法signal/deadline限定修复已交，C/B/E核原两类signal本地证据；政策归协调 |
| C coverage L51 | M | 当前模型目录/Module未知方法及扩展负例已有证据；K1仅SDK可选事件/字段有限映射，冻结旧peer独立 |
| C coverage L60 | M | 原adapter取消/正常/释放证据只读S0，不重复原HTTP/Google取消两案；官方服务/部署另需输入 |
| C coverage L74 | L | C+D同sink正常/throwing/释放2/2与A119已交；只读S0核原producer，唯一reload同输入缺口O1 |
| C coverage L86 | M | 原model factory11/reload3、缺方法/required拒绝及returned rollback沿S0复签；不新建无具体反例的custom transaction，实际旧peer需输入 |
| C coverage L90 | X | 本地预算拒绝/rollback已交，原官方count与实际费用能力需provider |
| C coverage L156 | X | 官方OpenAI/Anthropic/Google live及真实SDK资源退出服务/版本/额度 |
| C coverage L159 | X | D/Infra当前源码Linux/cgroup/rootfs真实隔离执行权限 |
| D coverage L49 | M | SDK2/3/4+8与默认stdio D74/146沿S0限定签证；R1只补换代归属；其他执行provider需适用环境 |
| D coverage L70 | S | SDK2/3/4+8同turn原tool/permission/entities已补3/3；D核原条款限定接线，不再写未运行 |
| D coverage L71 | X | D/Infra delegated cgroup、规范原件与真实Linux完整run；旧失败保留 |
| D coverage L73 | S | D内置prepareResults→raw/文件快照/message/receipt1/1与B effects四类9变体4/4 strict0分别已交；不拼成同案，交协调原条款复签 |
| D coverage L74 | S | E新默认stdio自然tool→两真实localhost HTTP/audit/native settlement/原trace同turn，normal+sink故障2/2 strict0；C/D只读窄复签已回，准确工件及首次1/2历史见E.md |
| D coverage L87 | M | D/C/E本地wire/schema/SDK机器对拍；旧发行peer需实物 |
| D coverage L94 | M | D只读列R1/R2/O1三格，已有43方法关闭/drain及cancel/unknown不重跑；Linux/cgroup独立 |
| D coverage L97 | S | 与D73同一组原证据：D固定提交/权限/cancel/unknown已有，B新增数量/顺序/lifecycle/禁止Context直接拒例4/4 strict0；不另造全集 |
| D coverage L126 | S | C+D实际producer同sink正常/throwing及释放2/2已交，D/E复签限定双领域范围 |
| D coverage L146 | S | 同D74新2/2原query保留sink_loss/sequence_gap及mapping unavailable，不冒称reconstructable；C/D只读窄复签已回，不另跑同链 |
| D coverage L159 | M | R1限原支持Port适用部分，R2原Nsjail部分copy失败回滚；cgroup enforcement与真实Linux合法scope独立 |
| D coverage L160 | L | 唯一R1新旧generation归属组合；43方法close/drain已有不重跑 |
| D coverage L162 | L | 唯一O1原registry invalidate/reload观测与query组合；无setSink热切API，不新增、不迁移历史 |
| E coverage L22 | L | 56格为汇总引用：原C+D/A119/B barrier/E loss证据沿S0签证，增量只归O1/R1/R2/K1/K2/P1；不新增56套动态 |
| E coverage L27 | M | [当前方法目录](current-method-map.md)核实际schema/validator/handler/SDK，修3处既有漂移；非所有payload/旧发行认证，冻结包仍缺 |
| E coverage L37 | M | 七模块汇总行沿S0及有限动作，不新增七乘四矩阵；complete-only/custom隐藏资源与远端退出按原owner合同分列 |
| E coverage L96 | S | [当前方法目录](current-method-map.md)逐项登记主语义/owner/能力及默认重试/收据边界，A/B/C/D已只读限定复签；B single5/5，完整条款交协调裁决 |
| E coverage L102 | X | 原新收据/模拟legacy已交，上一支持真实peer与所有owner两模式同写需冻结输入 |
| E coverage L137 | S | unknown terminal/非法seq原证据复用，K1三真实localhost WS可选事件/known字段/terminal字段3/3、strict0已补；不扩大任意result字段透传 |
| E coverage L141 | M | P1最终SDK全源码tmp编译/原exports包外类型与import1/1、strict0已交；正式发行/旧SDK另需冻结物 |
| E coverage L142 | S | 十场景各固定本地输入已有证据，按下表限定复签；无需为凑一次全套重跑 |
| E coverage L143 | X | 协调提供上一支持SDK/Gateway冻结发行物，当前模拟旧能力不替代 |
| E coverage L144 | M | P2只读六组精确增量台账已交E.md，pureText/fork五工件结构复核exit0；原失败保留，不补造冻结before/整体版本parity |
| E coverage L145 | S | K2固定7控制8缺port分支+2迟到写入反例修后10/10、strict0；正常原3+1通过，guard只用timeout/abort，完成后rewind保持；无全状态矩阵 |
| E coverage L150 | M | 同P1当前源码原exports包外黑盒1/1已交；现package-install.spec.ts的shared build/npm install未运行，正式安装/发行及旧版独立输入 |
| E coverage L204 | X | 上一支持真实peer收据能力有/无两装配及原owner同写输入 |
| E coverage L238 | M | 原TCP EOF/ACK/TTL/capacity/cancel、manifest及方法目录沿S0只读复签；新组合只归R1/O1/K1/K2，旧peer实物单列 |
| E coverage L242 | O | P0-23等待身份/答复ack/持久恢复已获后续阶段授权、尚未启动；历史未授权措辞保留为当时范围，不当环境阻塞或本批已修 |
| E coverage L257 | M | 原父子孙/returned+registered rollback已有；S0仅核原句柄/资源义务。无句柄custom内部throw与complete-only非合作promise保留owner未认证，不新加无限强停测试；实际远端需provider |
| E coverage L259 | M | 原E26迟到Hook/MCP listener关闭、SDK9及本地handoff沿S0；只缺O1适用reload组合，冻结旧peer/跨host接管需实际输入 |

## 有限动作表

以下8项是上方L/M的去重处置单位，不是8个新增问题。S0/P2是只读登记；R1/R2/O1/K1/K2/P1共6个实际补证组合，R2真实Linux受原合法环境约束。初建本表时仅授权D74/146及收敛表；现acceptance最终有限动作授权已批准D做R1/R2、E顺序O1/K1/K2/P1/P2、协调S0。各准确writer按组登记，执行结果随后分列，不跨写其他owner或展开通用全集。

| 动作 | 唯一实际工作与结束条件 | 现成证据及准确责任/依赖 |
|---|---|---|
| S0 原证据限定复签 | 协调只读采用本表已定位的原owner签证，逐汇总行引用适用动作和外部边界；没有明确未覆盖格则不新增动态。A96/190、A119、B126/197、D70/126、E96/142及D73/97/D74/146按各自工件范围记，不把多案拼成一案 | A/C.md的96/190复签；B.md SIGKILL/197与effects4/4；D.md single1/1、43方法close/drain及R1/R2/O1；E.md对应专项/阶段1末尾接入收口；current-method-map当前结构与A–D签证。协调决定收口，E不代签各域；A121 crash及abort跨project门禁已从新增要求移除，后者沿阶段1协调原裁决 |
| R1 旧Port与新generation归属 | 一个replacement固定组合保留旧43个支持方法引用，持住一个已接纳调用；旧release前同key拒新，release后新binding/Port独立；旧调用不得进入新provider，旧cleanup只归旧owner。沿原8同步/35异步目录，不再重跑43项关闭/drain本身 | D唯一生产/原world矩阵与ProviderHost/Lease测试；原矩阵已证关闭准入/35异步drain，Gateway换代只证write_file/旧fs，故缺这一个跨代组合。E装配缺陷定向交E。D159仅适用实际nsjail部分；无新Port/OS全集 |
| R2 原fork部分复制失败 | 原Nsjail fork在至少一个目标文件已写后注入源read或目标write失败；核源bytes不变、source/target disposer应尝试、成功drain后target删除、原错保留且不返回transaction。附cleanup失败只核原AggregateError/占用合同，不新造补偿重试 | D唯一原NsjailProvider.forkSessionStorage及fork专项。既有normal commit/explicit rollback/closing-copy及host commit失败不能代替copy中途失败。先用既有可用adapter最小确定性输入，真实Linux只能在已有合法环境执行；本批不安装/新建基础设施，cgroupConfigured=false的旧fork不认证enforcement |
| O1 原reload的观测与查询归属 | 同一原registry.invalidate/reload输入：旧runtime原producer drain/end，新producer独立；旧记录scope不改、历史不重emit、query显式source/scope；旧sink失败不增加工具效果/terminal。一次normal与一次旧sink失败变体，不引入热setSink API | E负责原registry/TraceStore/EntityTracking组合测试，B/D只供原producer/Tracking接口与create/stop/dispose计数；现有双project/C+D2/2/A119/flush-loss足够作为基底，不重跑。共享store/downstream构造后固定，reload是既有可达路径 |
| K1 SDK可选事件与扩展边界 | 一个transport→SDK facade固定流，分别带未知可选非终态event、已知event的额外字段、terminal额外字段三个输入；沿现有wire/公开DTO显式映射核允许保留或忽略，终态结果及后续合法事件不失真。未声明公开透传的任意字段不升级为新功能；unknown终态仍复用原fail-closed分类证据 | E SDK/protocol测试。现有E-phase1-terminal-classification.test.ts含future resultType/冲突终态/live+durable；run-recovery含缺序/重叠/坏身份；transport.test.ts3365/3385/3405/3480已含gap/负seq/duplicate final/未知notification，method-map含Module扩展接受。不把notification通过当业务event通过，不重跑已验54+6分类 |
| K2 Query动态控制的有限合同 | 固定当前client.ts方法：setPermissionMode、setMcpPermissionModeOverride、setModel(set/clear)、setMaxThinkingTokens、applyFlagSettings、updateSettings、rewindFiles；只读映射各自Gateway port/参数/支持结果/缺port错误，再对未覆盖的缺port与初始化停止后续写入两类路径做参数化最小输入；每个原异构分支一输入，不做全状态笛卡尔积。明确拒绝unsupported字段、零迟到command/submit，不静默成功 | E SDK/wire writer，原领域port只读消费。原E26初始化timeout/close/abort+Hook/MCP迟到回滚、transport4433/4458 flag/thinking/rewind正常路径、unsupported Claude options及42项control历史复用；setModel依赖原catalog，缺port错误沿原handler，不发明新capability标记。若原共享guard已覆盖则只签证，不新增测试；发现缺陷再定位owner |
| P1 当前SDK包外入口 | 仅一次将最终packages/sdk源按原tsconfig输出到全新tmp，依据原package.json exports在临时包布局从包外import并typecheck公开index/其声明的subpath、entities函数及缺能力零request；用现有依赖，不install、不写shared dist/lib。保留实际出口映射和日志，不能称正式安装验收 | E独占SDK/package验证。早批tmp build及两个entities exports通过，但早于最后SDK修复；本动作只补最终源码包布局，不重跑本地十场景。tests/sdk/package-install.spec.ts目前会pnpm build及npm install，禁用该入口；正式pack/install/上一支持发行物在外部表独立 |
| P2 本轮增量parity台账 | 只读把E现有SDK修复的原失败输入与修后同输入逐对引用：scope/gap/terminal/初始化、纯文本双拼、fork step与嵌套result身份；标明生产适配批准边界和精确日志，不将不同输入的green冒充before/after。没有冻结before的项目明确无法作真实版本比较，不补造历史 | E原阶段1/2文档及保留失败工件，协调裁决产品交付范围。E-phase1-sdk-assembly-parity仅两装配输入，不等全部SDK parity。P2无需动态/安装/编译；正式版本比较依赖冻结baseline，不阻止可证当前修复结果 |

外部余量同样有限：① D/Infra合法Linux/rootfs/delegated cgroup与规范原件，证明真实enforcement/kill/release和适用provider；② C原官方provider成功/失败/取消/count/usage/费用及资源退出所需服务/版本/额度，Google SDK wire不可见保持gap；③ 协调提供上一支持SDK/Gateway/Module peer与真实receipt能力有/无冻结输入，正式包安装/发行边界独立；④ 原条款适用的跨host接管/非合作远端资源要原owner实际运行证据。任意caller factory返回前隐藏资源的清理义务仍属创建方，未认证也不虚构E已泄漏或扩建transaction factory。以上不要求“所有版本/所有平台/所有provider”泛全集。

P0-23等待身份/答复ack/持久恢复仅原E242的O行，已获后续阶段授权、尚未启动，按协调分表/writer/门禁留阶段3，不归外部环境、不在这8项扩实现。先前“未授权”是本表初建历史，不覆盖最新授权。memory dream staging已知ERR_INVALID_STATE保留原记录，不能被正常package exports或本表冲销。

## 本批执行结果

E O1/K1/K2/P1/P2按acceptance有限授权顺序完成；各项分批，不合成一次全套。最新进展覆盖上方动作定义中的将来时，原缺证/失败历史保留。R1/R2由D交付并由协调判定，E不据本表替D签证；S0仍由协调收口。

| 动作 | 准确E writer与结果 | 边界/保留记录 |
|---|---|---|
| O1 | 新tests/composition/E-phase2-reload-observation.spec.ts；原Gateway submit/close+registry.reload，旧public lease gate。normal/旧producer end sink失败2/2 exit0，最终联合strict60782 exit0；日志/tmp/pilotdeck-phase2-E-reload-final-20261020.log | 每案模型2/handle create2/dispose2、自然stop0、两turn各terminal1/tool0/error0；旧producer等lease后end、新producer独立、历史scope不变、显式source重复query无emit，保持incomplete。早router-only2/2不认证terminal；中间空world及stop误期望失败日志保留，最终以Gateway结果为准；无热setSink |
| K1 | 新tests/sdk/E-phase2-optional-events.spec.ts；localhost WS原Transport/public query三个输入3/3 exit0，当前protocol常量1.2；最终联合strict0，日志/tmp/pilotdeck-phase2-E-optional-final-20261020.log | 未知可选event映射pilotdeck.*，已知/terminal扩展保留public消息；result()沿既有DTO不返回任意extension，后续文本及结果正确。unknown terminal/seq旧证据只读复用，不重跑；首次误import失败保留 |
| K2 | 新tests/sdk/E-phase2-query-controls.spec.ts与原E client.ts；8缺port+2迟到写入10/10、strict5171 exit0，日志/tmp/pilotdeck-phase2-E-controls-final-20261020.log；原正常control3+settings1分别通过 | 原两个实缺陷close后catalog/connect返回继续写命令，第三轮8/10日志保留；仅7方法加timeout/abort guard，setModel额外await后guard，不以done判close，完成后rewind仍过。不新增capability、不跨领域writer、不扩其他API；首两轮握手fixture10cancel独立 |
| P1 | 新tests/sdk/E-phase2-package-exports.spec.ts；全SDK原tsconfig tmp build+consumer声明编译+独立Node原exports包外import1/1 exit0，入口strict0；日志/tmp/pilotdeck-phase2-E-package-first-20261020.log，工件/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-package-exports-MuM97k/acceptance.json | 包含最终K2生产源码，原exports仅`.`/`./embedded`，8公开函数、两entities缺能力request0。仅现有依赖symlink，无install/shared dist/lib；正式pack安装/发行与冻结旧peer未认证 |
| P2 | 只读E.md“P2本轮增量同输入台账”六组，pureText/fork五JSON本轮结构检查exit0 | 纯文本double→equal且request均1；fork completion0→1→1/nested mismatch3→3→0、failed→failed→completed、request4→4→5。scope/gap/terminal/初始化沿原失败/修后证据有限复签；不造冻结baseline或整体发行parity，无重跑 |

最新60行分类变化仅E137/E145由L到S：X17/S14/M24/L4/O1，仍60身份/唯一60，不是完成率。其余L/M对O1/K1/K2/P1/P2的引用沿上表本地子义收口，不能再生成重复本地测试；所指D R1/R2、协调S0与具体外部子义分别保留。

## 验证记录

本表初建仅从原文抽取来源身份与范围，不据抽取产生PASS。E动态/strict的准确入口、历史失败及修后结果记E.md。C原Google取消回归13通过/1失败保留；后续原Google/OpenAI两案已分别定向2/2及strict0，未改写原全套14/14，不能由本轮联合通过冲销。所有未执行的最终源码/环境项保持缺证，不以阶段1总数代替。

本轮60行结构化检查exit0：原身份60/唯一60，X17/S12/M24/L6/O1；8个去重动作中6个补证组合、2个只读登记，不把分类计数当完成率。E.md scoped whitespace0，新增本表/专项no-index --check无诊断（exit1仅新差异）。D74/146最终2/2 exit0、strict31761 exit0，C/D复签有范围，JSON不含原始Buffer及关闭后dispose计数，详见E.md证据边界。无新的生产修改/远端provider/安装/shared输出。
