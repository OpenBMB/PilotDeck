# D 固定候选全协议验收

最终有限回执：C已实读本报告13方法账本/16边及D-evidence.json，确认具名断言、R4原writer独立闭环与source-profile-mapped/PASS区分准确，未发现新增遗漏或误映射，授本域有限R5签收。195仅族索引；原08的cgroup环境缺证已由文末09实际限额补验更新，diskfull未注入，不授D全协议全绿。下文历史待核字样以具名最新补节为准。

状态：08本域具名R2/R3可执行项已完成；09补验原AlwaysOn真实Linux资源链及实际memory/pids/CPU限额，详见文末具名证据与C复核，不宣“D全部适用条款全绿”。下文08 source/build/installed 记录保持原时点；09追加使用E冻结产物，07→08唯一生产差异ToolRegistry.ts，R4-D04获C独立4/4。生产工作树为`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，基线c2ce6d275加未提交修复。生产变更按R4-D01/02/03/04原writer闭环；本组唯一报告本文件，新测试为`tests/full-protocol-acceptance/D-*`，另由E预登记并授权D唯一实现`E-always-on-resources.spec.ts`。原lock及他组改动保留。

## R0 真实边界清单

清单按公开Port/原生产装配，不把目录或M编号当独立模块。下列13个验收边界包含聚合和子Port，不表示全仓模块总数；C可核适用性。版本1均是已声明host领域合同，MCP/LSP wire另按实际SDK/握手，KM为knowledge-core/v1。

| ID | 公开边界/实际源码 | owner/消费者/支持scope | 实体与权威状态 | 旧映射/版本 |
| --- | --- | --- | --- | --- |
| D01 | ToolRegistry `src/tool/registry/ToolRegistry.ts` | 原registry；SessionToolCompositionBundle、ToolRuntime；project/session | definitions/aliases/registration，ephemeral capability catalogue；执行事实不归目录 | M14；host.tool-registry/1 |
| D02 | ToolRuntime.execute `src/tool/execution/ToolRuntime.ts` | ToolRuntime；AgentScope与capability adapter；session/turn/call | tool.execution观察；实际效果归工具provider，Transcript由A，消息投影由M16 | M14/capability；原ToolRuntime host contract |
| D03 | PermissionDecisionPort/durable audit `src/permission/PermissionDecisionPort.ts`、`src/agent/modules/permission/durablePermissionAudit.ts` | PermissionRuntime决定，session.transcript持久；ToolRuntime消费 | permission.decision，规则与决定分owner，不保存输入副本为权威 | M15/permission；host permission/1 |
| D04 | PilotDeckElicitationChannel `src/tool/elicitation/PilotDeckElicitationChannel.ts`、durable adapter | 原channel/答复bus，session.transcript持久；askUserQuestion/planMode消费 | interaction.question；parent turn与call独立，答案不另存历史 | interaction；host question/1 |
| D05 | InteractionPolicy `src/interaction/InteractionPolicy.ts` | 原profile选型；Permission/question消费；session | 无独立实体；纯decide，不取得权限owner | interaction；host policy/1 |
| D06 | InteractionDeadlinePolicy `src/interaction/InteractionDeadlinePolicy.ts` | 原profile；Gateway permission/question；session | 无独立实体；normalize/resolve预算 | interaction；host deadline/1 |
| D07 | ExecutionWorldBundle `src/tool/execution-world/ExecutionWorldBundle.ts` | world生命周期；ProjectExecutionWorldBundle/工具消费；project/session | execution.world聚合观察；fs/process/transport/workspace/task原owner资源树；Task领域归B | M14 substrate；host.execution-world/1 |
| D08 | SessionExecutionProvider/Lease/Host `src/sandbox/SessionExecutionProvider.ts`、Lease/Module/Host、nsjail/NsjailProvider.ts | 原provider/lease/host；Resources/SessionFactory；session+generation | session.execution观察；storage generation与OS资源由原owner，fork/delete只在声明能力时 | S06/SEP；SessionExecutionModule contractVersion1 |
| D09 | McpRuntimePort/McpClient/原project与session lease `src/mcp/runtime/McpRuntimePort.ts` | 原runtime/client/lease；PluginToToolBridge/SessionMcpRuntimeBundle；project/session | mcp.call观察；远端效果归server；local连接/cache/retired cleanup非业务历史 | MCP；host runtime/client1，wire SDK协商 |
| D10 | LspService/LspProvider `src/lsp/protocol/types.ts`、runtime/LspService.ts、provider/NodeStdioLspProvider.ts | service映射/provider进程；lsp工具/Session绑定；project/session | lsp.query观察；短进程/query lifecycle及extension catalogue | LSP；host service/provider1，LSP wire |
| D11 | networkFetch/Json/PostJson `src/network/fetch.ts` | 原helper controller/retry；MCP/KM/工具/模型adapter消费；operation | network.request观察；Response/body/controller临时状态；非可注册模块 | network helper；非独立wire |
| D12 | KnowledgeModulePort/operations `src/composition/domainPorts.ts`、knowledgeCoreOperations.mjs | E独占adapter writer，D核KM边；工具/SOP消费；host project/principal | knowledge.operation观察；document/job/revision事实归KM，adapter不得造第二历史 | knowledge slot；knowledge-core/v1 |
| D13 | managed local KM及外部原runtime `src/composition/localKnowledgeRuntime.mjs`；原StaffDeck/knowledge_core | 原启动owner管理自建child/lock；KM真实数据库API；project/dataDirectory | KM数据库document/job/revision；本地lock非业务历史；外部已有服务不被收养/停止 | KM data owner；knowledge-core/v1/原DB格式 |

D07内部fs/subprocess/shell/detachedShell/attachment/planStorage/workspace/codeRuntime/transport/contextStorage/network各Port属于同world资源树，逐能力验收但不另凑公共模块数。D05/06纯策略与D01目录无独立业务历史，不能伪造entity producer。

## R1 条款分母

权威入口为`docs/architecture/module-entity-contract.zh.md`主题索引及其链接的runtime/interaction专项；历史试点表不覆盖本轮要求。以下固定为15个条款族，每族列出全部本轮必须核实的子义务；分母为“边界×条款族”证据行，不声称自然语言原子条款只有15条。13×15=195行，N/A须逐行说明，适用行待C核实冻结；跨边另算，不能用一个测试总PASS抹掉行内缺口。

| 族 | 权威入口 | 必须核实的子义务 |
| --- | --- | --- |
| C01 | manifest/291 | 稳定领域/实现身份、领域版本非wire、scope实例绑定、实际Port方法 |
| C02 | manifest/291 | provides/requires、能力版本、缺能力/冲突/环/重复owner创建前拒绝、安全无silent fallback |
| C03 | replacement/297 | ready前拒接、初始化失败及逆序回滚、主/cleanup失败分别保留 |
| C04 | replacement/297 | stop_accepting、取消接收方、实际drain、父子资源、释放失败不假disposed、并发dispose同边界 |
| C05 | replacement/297 | 缺失/断连/卸载/替换分别结果；旧scope/generation保绑定，迟到不得污染新scope |
| C06 | communication/304 | command/query/event主语义、输入只读/快照、并发重入/排序/短路、异常传播 |
| C07 | communication/304 | deadline原预算、前置取消不派发、派发后unknown不盲重试、单一retry owner/逻辑身份 |
| C08 | UNI01/03/07、311 | 唯一权威字段/全部写点、缓存来源/失效、效果与方法/持久/排空receipt区分 |
| C09 | 311 | 保存前失败/写后断连/投影失败/部分成功，已确认事实不重做、无隐式全局事务 |
| C10 | UNI05、219/341 | entityId/owner/scope/operation/parent/call/attempt因果，重复与迟到不造新终态 |
| C11 | UNI02/04/06/08、entity-query | 原owner→producer→同sink→授权公开query，观察失败隔离、无第二store/history |
| C12 | entity-query/341 | actor/project/session负例、分页/去重/副本、retention/restart缺口与memory/durable真实声明 |
| C13 | types/318/621 | 领域类型唯一、实际wire/DTO映射、缺必需/未知枚举/旧版本/新可选字段、无能力不假空 |
| C14 | persistence/326 | 真实重启、旧格式/未来格式/失败重开/重复重放、投影失效、fork新身份且不重放副作用 |
| C15 | conformance/543 | 固定candidate、同条款不同实现/真实公开组合入口、资源/进程后置证据、失败保首红与独立复签 |

适用性登记初版：C01–C15默认适用；仅下列有据N/A。其余含缺证，不把不支持或incomplete直接判N/A：

- D05/D06：C04/C05中OS资源释放和provider generation为N/A（纯同步策略无资源）；C09/C10/C11/C12/C14业务实体/持久重放为N/A（没有实体、效果或持久状态）；仍核错误profile、预算、调用结果及真实消费者，不豁免C01/C02/C03/C06/C07/C08/C13/C15。
- D01：C07网络deadline/派发重试N/A（同步目录操作）；C09外部effect receipt、C14持久格式重放N/A（非持久目录）。C10/C11/C12对目录独立历史N/A，但须证实不伪造完整实体历史，Tool执行源转D02。
- D11：C01/C02独立注册manifest N/A（调用helper非注册module）；C05持久generation热替换N/A；C14无持久owner N/A；C12原helper无独立query，沿E共享query验观察缺口，不免同sink隔离。
- D09/D10：C14本地连接/短进程恢复不复活旧effect，远端业务持久格式不是PD adapter权限；本地cold启动/不重放及process-local gap仍适用，不能将全部C14删除。
- D07/D08：F1累计树预算、Windows/旧sidecar由用户暂缓，不计当前支持profile适用条款；Linux已有scope能力与资源限制按真实声明逐项验证，不以macOS通过替代。

## 跨模块边分母

初版14条为D主记边；后续新增X15请求来源/重建及X16原FileHistory冷恢复，最终16条，见R5联合表。联合owner需对应双方证据；边内C03–C15按实际方法适用，两个端点的局部mock不能关闭组合路径。

| 边ID | 实际两端与语义 | 原效果/取消/重试/提交owner | 待核闭环 |
| --- | --- | --- | --- |
| X01 | AgentScope/Turn→ToolRuntime.execute(command) | B调度、D执行，A transcript/M16投影 | 真实turn、权限前置、effect与结果/receipt因果 |
| X02 | ToolRuntime→PermissionDecisionPort/durable audit | 原permission决定，A durable recorder | deny/ask/cancel/失败写、错scope、重启query |
| X03 | builtin question/planMode→channel→Gateway bus→durable recorder | 原pending channel/answerer，A持久 | 同turn多call、并发/迟到/重复reply、断连恢复 |
| X04 | InteractionPolicy/Deadline→permission/question | 原profile同步决定；channel timer取消 | no-answerer、disabled、预算与race |
| X05 | SessionToolComposition/registry→ToolRuntime | 原contribution lease、registry目录、runtime执行 | alias冲突、替换旧call、borrowed world/registry释放 |
| X06 | Tools→ExecutionWorld各子Port | world/provider执行与drain | 真文件/进程、取消释放、partial effects |
| X07 | Factory→SessionExecutionLease→nsjail provider | host绑定/lease acquire/release，provider OS | generation/恢复/fork/delete/创建取消/无能力拒绝 |
| X08 | ToolRuntime→MCP bridge→McpRuntime→SDK server | D一次dispatch，server效果；discovery独立retry | stdio真实effect后断连、cancel/close、替换旧process |
| X09 | tool lsp→service→bound native provider→child | D query/process owner | 真实prepare取消/进程close、scope/path、extension冲突 |
| X10 | MCP/KM/tool→network helper→HTTP headers/body | 原caller预算；helper已声明retry | slow body、abort、POST断连一次、timeout无重算 |
| X11 | D producers→RuntimeObservation→shared sink→Gateway/SDK query | E store/query，领域事实owner不变 | 真实公共入口、wrong actor/project/session、cold/retention |
| X12 | knowledge tool/SOP→D12 adapter→真实KM API/DB | KM原数据owner，E transport适配，B SOP调度 | principal/space/version fence、真实持久重启、不重放写 |
| X13 | local KM launcher→child/lock/service readiness | launcher仅自身child，KM DB | 启动失败/重复/取消/退出/重启、外部服务不被停止 |
| X14 | world→BackgroundTaskPort→child settlement/observations | B task原entry，D world生命周期 | stop/drain/task waiter、真实session/actor/turn因果 |

## 已有证据映射与本轮缺口

旧证据只作可复用候选，全部未授本轮PASS。E冻结源码对应、断言等价且在同candidate执行后才转状态。

| 范围 | 已有原测试/断言索引 | 本轮未闭合 |
| --- | --- | --- |
| D01–04/X01–05 | tool/D-module-protocol-remediation、D-phase1-tool-permission、gateway/durable-elicitation-audit、permission lifecycle；alias atomic/真实call identity/receipt gate | 真实Gateway重启与重复/迟到答复、持久失败与公开cold query |
| D05/06/X04 | cli/session-interaction-bundle、interaction策略测试 | 所有声明profile的同预算/取消竞争，由真实consumer驱动 |
| D07/08/X06/07/14 | tool/execution-world-bundle、session-execution-provider、session-provider-hot-update、D-phase1-linux-nsjail、cli/session-sandbox-* | 当前candidate Linux真进程/隔离/恢复、当前后端入口非单fixture；资源限制只按probe能力 |
| D09/X08 | mcp/D-feature-recovery-lifecycle、D-module-protocol-remediation，真实stdio replacement PID/close与InMemory一次effect unknown | 新独立stdio mutation后断连+重启不重发+public query；全部transport按实际支持分层 |
| D10/X09 | lsp/node-stdio-provider、lsp-service，真child初始化/timeout；gated prepare不得late spawn | 两query并发、malformed wire/外路径、真实cancel/cleanup拒绝/公开入口 |
| D11/X10 | network/fetch及真实local body gate | 独立输入/状态矩阵、body/redirect/retry预算、streaming边界 |
| D12/13/X12/13 | composition/knowledge-core/operations/local-knowledge-runtime/knowledge-public-read等 | 本轮原KM数据库真重启和version冲突、principal/space、operator→adapter→sink→公开query |
| X11通用 | D public-query-final与A cold source；E实体query | 旧测试root scope不等于实际SDK入口；交E联合验证，D补原producer与不同实体同sink |

## R2 新验收测试登记

计划新增（实施时更新实际内容/命令/工件）：

- `tests/full-protocol-acceptance/D-state-matrix.spec.ts`：真实stdio MCP一次mutation后断连/关闭/重启、Tool/permission/question失败与并发身份、world drain/post-close、network body和非重放；同sink公开query正反例。
- `tests/full-protocol-acceptance/D-km-restart.spec.ts`：已有原KM Python runtime临时独立数据目录，真实API/DB写读、expected version冲突、进程stop/restart、旧结果不重放；不触发embedding/model。
- `tests/full-protocol-acceptance/D-linux.spec.ts`：仅Linux原nsjail/rootfs，真实scope隔离/stop child/新generation持久文件/无旧任务复活；资源后置证据。外部网络/模型不默认执行。
- `tests/full-protocol-acceptance/D-mcp-server.ts`：真实SDK stdio故障fixture；每次mutation先append本地effect文件再退出，marker仅返回PID，不承担生产owner。
- `tests/full-protocol-acceptance/D-conformance.spec.ts`：重新执行已冻结的原owner测试，显式导入permission取消/效果、交互profile/deadline/reconnect/bus、world/provider、MCP cleanup、LSP真child；只关闭测试明确断言，不继承旧结果。
- `tests/full-protocol-acceptance/D-boundaries.spec.ts`、`D-file-worker.ts`：原ToolRuntime→read/write_file→FileHistory→原transcript，新进程重建并rewind及同sink查询；独立await验证越界FsPort拒绝，替代旧测试错误sync断言，不改生产。
- `tests/full-protocol-acceptance/D-linux-run.cjs`：仅将E已emit的candidate02 dist-linux在jinan40新临时目录解包/运行，链接已有只读deps，输出本目录日志与退出码，不改共享依赖或系统权限。
- `tests/full-protocol-acceptance/D-lsp-server.mjs`、`D-lsp.spec.ts`：真实stdio LSP并发query独立PID、取消/乱码失败后的真实close、越界不spawn、同sink query；fixture只承担wire peer。
- `tests/full-protocol-acceptance/D-owner-conformance.spec.ts`：登记生产装配/工具贡献、真实receipt部分成功、Host/lease/fork、Gateway import drain、KM能力与launcher失败恢复的原owner focused测试，当前candidate实际执行；依赖built的入口由E提供candidate dist。
- `tests/full-protocol-acceptance/D-final-consumers.spec.ts`：05首次执行此前未在本轮候选执行的原D-remediation反例（sink隔离/alias原子替换/迟到prepare）及SessionInteractionBundle所有已声明profile、真实Gateway LSP工具消费；不重复已有全套。
- `tests/full-protocol-acceptance/D-evidence.mjs`：生成本域逐边界/逐族/子义务证据索引与版本复用依赖记录；只读取候选和工件，写D独立artifact，不修改生产或冻结候选。
- `tests/full-protocol-acceptance/D-persistence-matrix.spec.ts`：原recorder/原permission/question durable adapter，仅writer边注入start/completed/failed拒绝；检验answer不重派、主/cleanup失败保留、无伪confirmed/receipt、实际原transcript，不将内存writer注入故障冒充磁盘重启。
- `tests/full-protocol-acceptance/D-mcp-http.spec.ts`：本地官方SDK真Streamable HTTP/SSE peer与原McpRuntime；实际handshake/discovery/调用，前置取消不dispatch，mutation效果后丢答unknown/不重发/stop，补当前声明的两种transport。
- `tests/full-protocol-acceptance/D-composition.spec.ts`：本轮06首次执行原SessionToolCompositionBundle、ProjectExecutionWorldBundle、SessionMcpRuntimeBundle/Registry focused测试，原scope选型/失败rollback/borrowed owner/持久task恢复；D-lsp扩当前已声明四operation真实wire正例与每query PID后置检查。
- `tests/full-protocol-acceptance/D-interaction-cold.spec.ts`、`D-interaction-worker.ts`：原Transcript/recorder写question与permission生命周期后新PID只读原SessionEntitySource，经authorized entityQuery验原eventId/operation/turn/call、durable分页、错scope、无写/重答；runtime-live冷空仍process_local/memory，不造durable ledger。
- `tests/full-protocol-acceptance/D-method-contracts.spec.ts`：本轮06首次执行原KM ToolRuntime unknown映射（disconnect/body/timeout/abort/preabort/invalid）、ExecutionTracking trusted scope/compat映射/缺字段/冲突/retention、副本与unavailable/validation明确错误；补C06/07/10/11/12/13具名路径，非全套。
- `tests/full-protocol-acceptance/D-final-profile.spec.ts`：07补原registry deferred clone/诊断/独立释放、session绑定原native LSP真wire的guest→host位置映射与错workspace、原service清理失败聚合/同dispose边界；新增反例先留首红，不改冻结生产。
- `tests/full-protocol-acceptance/D-discovery-network.spec.ts`：仅补本轮未运行的原strict MCP discovery四项/日志隔离两项、原network helper七项；覆盖empty与unavailable分离、cancel无cache、输入/输出copy、旧no-arg兼容、原signal与bounded retry。
- `tests/full-protocol-acceptance/D-typecheck.cjs`：使用已有 TypeScript 对本轮新增具名测试 strict/noEmit，原始 diagnostics 全量保留；entry 与依赖诊断分别计数，不以entry0宣称整个closure通过。
- `tests/full-protocol-acceptance/D-storage-capabilities.spec.ts`：原nsjail provider声明的fork能力及原真实文件delete正例/重复/外部symlink拒绝，Host无fork/delete能力明确拒绝，避免把optional缺失当空成功。OS隔离仍由Linux05/08单独证实。

2026-10-22 E回执：固定候选`full-protocol-20261022-E-candidate-01`，路径`/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/E/candidate-01`。仅复制本节登记的D测试到同路径，生产源码及依赖不修改；复制时点及每次实际命令/退出码记入后续证据。

## R2/R4 首次执行

R4-D04：07新增 `D-final-profile.spec.ts` 原registry hidden→clone反例，`D/candidate-07-final-profile-first.log` actual1，clone.get(alias)为undefined。原clone说明只隔离lookup且共享definitions，但遍历list()排除了hidden definitions，随后复制hidden set无法恢复definition/alias。实际生产clone消费者为 `src/cli/SessionMcpRuntimeBundle.ts:68`（SessionToolCompositionBundle另经filterAvailableTools，不误写为clone直接消费者）。C已读原代码确证并同意原writer D 最小修复；唯一生产写集 `src/tool/registry/ToolRegistry.ts`，clone改遍历listAll，保持visibility set、共享definition与独立registration owner，待新候选与C独立复验。首红另含bound LSP /tmp→/private canonical fixture问题与cleanup1PASS，整日志不标绿。

candidate-01发布回执后复制`D-state-matrix.spec.ts`、`D-mcp-server.ts`；指定Node22/tsx/test-concurrency1/test-timeout60000执行，实际exit1，工件`/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/D/candidate-01-state-first.log`。4项中2PASS/2FAIL，无skip。PASS仅关闭对应具体断言：真实stdio effect后退出、ToolRuntime unknown及原operation、进程exit、新runtime不重放、composition query正负scope；真实HTTP partial body超时不重派、前置abort不派发。公共Gateway/SDK组合尚未覆盖。

R4-D01：原writer D，唯一生产写集`src/tool/elicitation/PilotDeckElicitationChannel.ts`。预取消question实际派发answerer一次（期望0）；并发dispose各返回独立promise；源码未发送接收方取消。对应C04/C07、X03/X04及合同297/299；先保首红并发送C独立复核，再定向修。新候选必须由E发布，candidate-01不覆盖。修复后失效相关交互证据，不拼不同源码版本的green。

R4-D01定向修复：前置abort不派发，逐请求controller转发parent/dispose取消，微任务派发前再检查，实际receiver结算后丢弃迟到答案，dispose缓存同一完成边界。工作树最小回归新增late-answer/drain断言后5/5、exit0，`D/worktree-R4-D01.log`仅局部修复证据；C独立复核和E新候选待回执。

R4-D02：candidate02 `D-state-matrix`新增原deadline跨retry反例，`D/candidate-02-network-budget-first.log`，exit1，110ms总预算的本地GET在两次各70ms后162ms成功，未按deadline拒绝。原writer D，生产写集`src/network/fetch.ts`，原每attempt重建controller/timer并且backoff只听parent，违反合同299原预算。拟同一logical request共用controller/timer，delay接同一signal；首红已保留，需新候选及C独立复核。

R4-D03/E-FPA02：E包外installed04真实ACP session/new因内置browser-use strict MCP preflight失败；原`projectMcpSpec.ts`只探固定层级node_modules，错误返回installed protocols/dist/node_modules/.../cli.js。首红E/E-F234-installed.json（含child actual1与MODULE_NOT_FOUND）已实读。原writer D唯一生产写集`src/mcp/runtime/projectMcpSpec.ts`，拟保留已声明desktop override优先，再由Node依赖解析读取@playwright/mcp公开package.json确定CLI。新增`tests/full-protocol-acceptance/D-installed.spec.ts`在临时nested installed布局编译该模块并调用实际CLI --help，不启动browser/provider；E新候选及真实installed ACP重新验。

新增`tests/full-protocol-acceptance/D-gateway-query.spec.ts`登记：实际createLocalGateway→原AgentLoop/ToolRuntime→文件/网络/MCP→原共享sink→原Gateway server WebSocket→SDK entities_query_v2。模型仅确定性驱动器，不外部provider；不替换生产owner或query源。负例wrong project/session、重复读无副作用与memory/process_local声明。

KM候选01真实原owner验证：`D-km-restart.spec.ts`复制后指定KM_LOCAL_PYTHON运行，exit0，1PASS/0skip，`D/candidate-01-km-first.log`。原runtime live核实clean HEAD`34ab3e0dff812d0c289726499613a055ffeed319`，已有`.venv/bin/python`editable导入原src。通过原launcher/CLI、原adapter、真实临时sqlite依次验证ready/重复managed拒绝/base/import job成功/词法query/foreign space403/update旧revision409/stop同边界/PID ESRCH/lock清除/新PID重开/原document内容与revision/单document单job且不重放，原knowledge.operation经同sink有confirmed/failed。未启用modelConfig，query显式use_model:false；这不是Web/SDK验收，E接X12真实产品入口。

C独立范围反馈已接受：195只作索引；C10必须逐核UNI05，C11逐列UNI02/04/06/08及其余八项，子项最差状态决定族状态。新增跨边X15：ToolRegistry/工具定义与附件媒体→B/C模型请求构建及重建（REQUEST1），D不造请求store；待B/C提供实际请求来源/重建证据。原14边分母更新15，不能遗漏此边后宣全绿。

所有新增测试先在E指定candidate运行；测试fixture可以门控故障，生产owner/SDK/进程/存储不被替换为假PASS。R4发现实际反例前不改生产。R3真实Gateway/SDK/浏览器跨边由E统一candidate驱动，D提供明确断言与Linux/KM数据证据，不能以联合owner忙为由豁免。

## 环境记录

2026-10-22首查jinan40为Linux/liyishan，已有rootfs与依赖目录存在；默认nsjail缺libprotobuf搜索路径、默认node不在PATH。下一步使用原`LD_LIBRARY_PATH=/home/liyishan/.local/lib`和已有Node22绝对路径复核，不安装、不改共享权限。此为环境可修正入口，不直接判Linux不可执行。

心跳由协调原总任务统一维护，D不另建重复自动化；本组持续交可执行证据，全部可执行项完成后准确列剩余外部必需输入。

## R5 候选08交证与有限签收

本节替代上文“待执行/待独立”的历史状态，不覆盖原首红。证据根目录 `/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022`。`D/D-evidence.json` 含每次实际工件/复现命令/wholeRunPass、13个methodLedger、UNI01–08和195条主题索引子义务。`bounded-pass`仅所列实际断言；`source-profile-mapped`表示原源码/能力/owner与具名证据已映射，不能当独立PASS计数，195从不作覆盖率分母。真实环境缺口另列，不让泛化“每optional组合/每payload”掩盖实际支持profile。

### 实际运行与首红保留

| 版本/工件（均D/，除注明） | 实际结果 | 精确范围 |
| --- | --- | --- |
| 02 `candidate-02-conformance-skip-legacy.log` | 64PASS/2平台skip，exit0 | permission/profile/deadline/reconnect、世界43方法+8同步、MCP生命周期、LSP；旧Fs错误同步断言显式排除，由05 FILE异步拒绝替代 |
| 03 `candidate-03-owner-conformance-first.log` | 129PASS/1平台skip，exit0 | assembly提前拒绝/逆序失败、Host/lease/fork、registry/贡献、KM全operation适配/原launcher；其中receipt/import真实consumer因05更改已单独重验，非129全体无条件继承 |
| 05 `candidate-05-state-lsp.log` | 7/7，exit0 | stdio mutation后丢答unknown一次、不重放、原deadline/slow body、answerer receiver drain、LSP当时具名范围 |
| 05 `candidate-05-receipt-consumers.log` | 10/10，exit0 | 原Tool真实文件effect、permission reconnect、已保存收据仅投影恢复/ack丢失unknown |
| 05 `candidate-05-installed-boundaries.log` | 3/3，exit0 | nested package真实CLI、原Tool/FileHistory/Transcript新PID恢复rewind、Fs越界异步拒绝 |
| 05 `candidate-05-durable-corrected.log` | 4/4，exit0 | 原question start/completed/failed持久失败、permission completed失败；无重答/无伪confirmed，主+receipt错误保留 |
| 05 `candidate-05-durable-entities.log` | 7PASS/3fixtureFAIL，exit1 | 原6条session.execution entities断言PASS；不能整log标绿，三fixture错误由corrected替代 |
| 05 `candidate-05-final-consumers.log` | 17PASS/1旧after-hookFAIL，exit1 | alias原子替换/sink故障/interaction全profile/gatedLSPprepare；旧LSP测试先rm后dispose，08真实Gateway及原生PID测试替代具名路径 |
| 05 `candidate-05-linux.log` | 1/1，exit0 | 真实nsjail siblings隔离/deny network/foreground+detached+task drain/ESRCH/stale拒绝/generation2文件保留无旧task；不是实际quota |
| 04 `candidate-04-km.log` + `candidate-04-km-auth-corrected.log` | 前2PASS/1fixtureFAIL exit1；后1/1 exit0 | 原KM两PID真实数据库/版本/词法query与auth/principal/space fences；不调用外部模型 |
| 06 `candidate-06-km-format.log` | 1/1，exit0 | 原schema1；0/999各拒绝且DB bytes不变/lock释放，恢复1可开；无虚构旧格式自动迁移 |
| 06 `candidate-06-composition-lsp.log` | 12/12，exit0 | 原11条Tool/world/MCP装配和四operationLSP；后加profile import不算此run内容 |
| 06 `candidate-06-method-contracts.log` + `candidate-06-eviction.log` | 前23PASS/1旧预期FAIL exit1；后1/1 exit0 | 原KM unknown、scope/compat query/copy/sink隔离；两producer记录都已到，eviction只有buffer_overflow，不伪造sequence_gap |
| 06 `candidate-06-cold-supported-source.log` | 1/1，exit0 | 原Transcript新PIDquestion/permission授权source、原IDs/receipt/分页/foreign拒绝/bytes不变；cold runtime-live明确unavailable |
| 08 `candidate-08-type-fixtures.log` | 9/9，exit0 | 最终clone+真实MCP消费、原NodeFs绑定LSP/cleanup、真实4sourceGateway、durable失败、coldsource |
| 08 `candidate-08-discovery-network.log` | 15/15，exit0 | strict discovery4+logging4+network7，empty与unavailable区分/cancel不cache/copy/旧noarg兼容/sinkthrow/原signal预算 |
| 08 `candidate-08-network-json-status.log` | 1/1，exit0 | localhost302→JSON、malformed显错、PostJson body/header/503 retry0一次；不等同远端效果持久commit |
| 08 `candidate-08-mcp-http-cancel-replacement.log` | 2/2，exit0 | HTTP/SSE各normal/preabort、mutation后显式abort unknown一次、另mutation丢答unknown、stop/newruntime marker，calls4/effects2不变 |
| 08 `candidate-08-storage-capabilities.log` | 2/2，exit0 | 原declared current-only fork能力；原owned delete正例/重复/外部symlink拒绝；Host无fork/delete明确拒绝 |
| 07 `candidate-07-linux-gateway-first.log` | 0PASS/1FAIL，exit1 | dist-linux漏sidecar入口，双方turnfailed而effect未启动；真实错误保留，不判nsjail生产缺陷 |
| 08 `candidate-08-linux-gateway.log` | 1/1，exit0 | 原Gateway→真实stdio sidecar→Tool/bash/nsjail，A counter1后abort/close/resume，B不受影响；RECOVERED_ONCE、counter仍1。原transcript各stage在`D/linux08-gateway-evidence` |
| 08 `candidate-08-types.json` → `candidate-08-types-corrected.json` | 首entry8/dep0 exit1；后entry0/dep0 exit0 | 7个新测试strict/noEmit及真实closure；只修测试必需method/async narrowing/Fs binding，未弱化生产合同 |

首红不删：01预取消/接收方drain，02跨retry原预算，04包外MCP路径，07hidden clone；另fixture的missing parent方法、config默认、publicId、runtime不可用原因、macOS canonical/tmp、types等原红均保留，并有精确替代工件。不以重命名绿log掩盖失败。

### 原writer R4独立闭环

| 问题 | 唯一生产写集 | C独立及后继证据 |
| --- | --- | --- |
| D01 question预取消仍dispatch/无receiver abort/不同dispose边界 | `src/tool/elicitation/PilotDeckElicitationChannel.ts` | E/C-independent-AD-02.log9/9中D-state5；05STATE及08FINAL再实际消费 |
| D02 retry/body/backoff重建预算 | `src/network/fetch.ts` | C03原deadline复验及E/C-independent-D-body-04.log1/1；05STATE、08DISCOVERY/JSONSTATUS |
| D03 包外Playwright CLI固定层级错误 | `src/mcp/runtime/projectMcpSpec.ts` | E/C-independent-D-installed-05.log1/1真实nested CLI/FunASR；E installed05与08 official ACP/A2A实际session链 |
| D04 clone漏hidden definition/alias | `src/tool/registry/ToolRegistry.ts` | E/C-independent-D-clone-08.log4/4，含实际SessionMcp compose、bound LSP与cleanup；D08 FINAL/真实Gateway/Linux/installed重新消费 |

C独立 `E/C-independent-D-Gateway-06.log`1/1仅关闭4原producer→同sink→原Gateway WebSocket→SDK query具名路径；`E/C-independent-D-cold-lsp-07.log`2/2关闭原冷durable source及四LSP wire/7PID；`E/C-independent-D-clone-08.log`4/4关闭R4-D04和bound/cleanup。不外推本域全签。

### 方法与状态账本

公开方法完整名单、写点、只读输入、生命周期、类型/peer适用性和持久profile逐项在生成JSON的methodLedger与每boundary.methods；以下为审核压缩索引。

| 边界 | 实际已验与状态/receipt owner | 具体残余或不适用 |
| --- | --- | --- |
| D01 register/registerOrReplace/replace/unregister/get/has/list/listAll/hide/reveal/isHidden/markUnavailable/getUnavailable/listUnavailable/listUnavailableEntries/toCanonicalSchemas/clone/createScopedView/dispose | 原maps/aliases/hidden/handle唯一写点；原子冲突、scope shadow、clone共享definition/独立map与visibility，08实际SessionMcp消费 | 同步目录无网络budget/业务历史/持久格式；模型request schema沿X15，不造独立实体 |
| D02 execute | 原tool效果；permission决定；A FileHistory/Transcript；B投影；验证错误paired不执行、unknown不重发、真实effect后取消保持原success | runtime-live是memory；冷查unavailable有据，不要求另造durable tool ledger |
| D03 decide + audit start/completed/failed/tool/unwrap | 原rules/decision、原session recorder保存后才observe/delegate；late allow/ownerclose/timeout/reconnect与持久失败、coldsource | 原operation/call/turn存在才绑定，不造run/attempt；无独立permission peer wire |
| D04 askUser/dispose | pending/controller只是资源；原Transcript存question lifecycle不存答案；预取消0dispatch/实receiver drain/晚答丢弃/同dispose，原冷source | bus重复ID/错binding显错；不伪造答案history或持久ledger |
| D05 decide；D06 resolve | 纯同步profile策略与不可变normalized budget；实际interactive/headless/disabled/noanswerer消费者与invalid config诊断 | 无peer wire、timer/drain/实体/持久格式角色N/A；timer与receiver归实际consumer |
| D07 world全子Port + dispose | 原43方法/8sync同active-drain机制、old方法绑定、optional存在/缺失各一次；真文件/进程/task/迟到workspace、Linux资源后置 | F1用户暂缓；不要求任意optional笛卡尔积；world非新持久owner |
| D08 probe/create/getForkCapabilities/fork/delete/replace/acquire/release/dispose | 原binding/policy快照、Host/lease/fork reservation、失败cleanup保reserved；实际Linux Gateway取消与generation；原fork复制算法/rollback partialfailure/owned delete与无能力拒绝 | cgroup quota真实执行环境未具备，不能宣limitsPASS；受控native fork算法与Linux隔离分开 |
| D09 start/stop/listAllTools/discoverTools/getServerInfo/callTool + leases | 三真实SDK transport；discovery empty/error/cancel/cache/copy/oldnoarg；一次effect unknown不重发；exact generation shared/per-session lease teardown | server是效果owner；local连接/cache/observations非持久业务史；SDK协商版本与host1分开 |
| D10 register/query/bindSession/dispose | 四实际wire operation、URI/position/refsflag/result；并发2hover+另3positive/stall/malformed共7PID退出；bound guest→host/foreign拒绝/cleanup双错误与同Promise | registry只持extension authority，短process/document缓存非历史；旧版本按实际SDK/LSP schema边界，不虚构peer版本 |
| D11 Fetch/Json/PostJson | controller/deadline跨attempt/body/backoff；preabort0dispatch/partialPOST1unknown；redirect/JSON/status/header/body正误映射；原错误reason保留 | rawResponse只确认获取/headers，body交caller；Json body在原预算内；confirmed非远端effect或durable commit |
| D12 capabilities/显式operation表 | 每operation adapter方法映射/requiredversion/scope、commonHTTP失败owner；原KMcreate/import/query/update/jobs+2PID/auth与E Web/SDK主链 | 无endpoint×所有故障组合要求；无embedding/provider效果主张 |
| D13 start/readiness/stop/API格式 | 原child/log/lock/stopPromise；startfail/cancel/occupied/external不收养、2PID/ESRCH/lock与bytes；core1只支持，0/999拒绝restore1 | 真实diskfull未注入，具体未验而非无限扩展必需；无虚构旧格式迁移 |

UNI01原owner/Port/装配见R0和ledger；UNI02原producer见ToolRuntime/durablepermission/question/world/Tracking/MCP/LSP/network；UNI03effect/receipt/observation区分由RECEIPT/DURABLE/KM证明；UNI04同sink真实注入由Gateway08；UNI05原ID与turn/call在STATE/COLD/installed08；UNI06授权公开query由Gateway08/COLD/installed08；UNI07所有本地map/cache/pending资源分类见ledger；UNI08四原source组合与sink失败隔离。父operation/run/attempt只在原类型存在时核验，transition可替revision；不补假字段。各项具体断言与源文件在JSON，非八个口号当全绿。

### 16条跨边联合回执

| 边 | 证据及关闭的具名路径 | 范围 |
| --- | --- | --- |
| X01 Turn→Tool | D08 Gateway4source、LinuxGateway真实stdio；E08 installed原HTTP→Tool→settlement；A/C sidecar原persist/ackloss/Handle drain | 真实owner消费，非模型provider计费验收 |
| X02 Tool→Permission/Audit | LOCAL/RECEIPT/DURABLE/COLD/C独立07 | deny/ask/cancel/late allow/保存失败/原冷source |
| X03 Question→GatewayBus→Transcript | LOCAL/STATE/DURABLE/CONSUMERS/COLD | duplicate/stalebinding/reconnect/lateanswer/drain、turn与call独立 |
| X04 Profile/Deadline→实际consumer | LOCAL/CONSUMERS/PROFILES/STATE | 三profile+noanswerer/预算与取消race；纯策略无额外wire |
| X05 Composition/Registry→Tool | COMPOSITION/FINAL/C08 clone；D08 Gateway、E08 installed | 实际SessionMcp clone、贡献/alias/policy/borrowed owner |
| X06 Tool→world子Port | LOCAL43+8/OWNER/FILE/LINUX05/LINUXGateway08 | 原world共同drain机制和真实资源后置 |
| X07 Factory→Lease→provider | OWNER/COMPOSITION/LINUXGateway08/STORAGE | 原create/drain/generation/fork/delete支持或拒绝；quota环境M |
| X08 Tool→bridge→MCP→peer | STATEstdio、HTTP05、HTTPCANCEL08、Gateway08 | 三真实transport；effect后丢答/cancel/重建无重发 |
| X09 Tool→LSP→native child | Gateway08、C07四wire、C08bound/cleanup | 同sink、scope/path/prepare/drain/7PID/位置映射 |
| X10 caller→network | STATEbudget/body、DISCOVERY、JSONSTATUS | 原预算/显式retryowner/POST不盲重发；raw body owner有界 |
| X11 producer→same sink→authorized Gateway/SDK | Gateway08/C06、coldsource/C07、E installed08与C独立08 | 四原source；repeat IDs/foreign scope、cold durable与livegap分开；不借第二store |
| X12 Tool/SOP→KM adapter→原API/DB | OWNERoperation表、KM04/KMAUTH04、E08 installed/SOP与WebKM08 | principal/space/version fence、2PID/同revision/job、不重放写 |
| X13 launcher→child/lock/readiness | OWNER/KM/KMAUTH/FORMAT | fail/cancel/occupied/externalnotadopt/stop/kill/PID/lock/schema |
| X14 world→B tasks | OWNER/COMPOSITION真实task snapshot恢复、LINUX05真child/waiter | B原task entry与snapshot，不复制task历史 |
| X15 ToolRegistry/media→B/C Request | B/request-08.log1/1actual0；原read_file PNG/ToolRegistry.list→production canonical→actuallocalhost bytes，4POST+1proven-unsent ECONNREFUSED；mutation nextrequest/frozenretry/503unknown | 已08真实复验，不推旧04/05等价；不可重建来源如实原因，非任意media durable可重建 |
| X16 Tool→A FileHistory→原Transcript→新PIDrewind | D05 installed-boundaries3/3；A AX4已收；08原生产/构建对应 | 原字节restore/receipt及新PID，无第二file history；不把installed1项等同全部FileHistory |

### 版本复用与剩余

E `final08-parity.json` 时点准确记录：03:51:30UTC原回执全部0；晚增B-state曾在03:52:59使acceptance差异1、生产/构建/安装仍0，不能拿前一时点冒充最终。D现已实读03:55:13UTC新回执：source2891、rootConfiguration4、packageBuild3301、SDK57、bundledSDK57、prepared3629、acceptance68直接bytes差异全部0；candidate/sdk/prepare/pack/offline consumer install全部actual0；E `installed08-final.log`6/6、`C-independent-E-installed-08.log`6/6；WebKM08/restartCLI actual0。D最终验收脚本已同步并直接比较相同，生产从未改冻结candidate。

04原KM direct launcher/adapter/API路径13个真实运行依赖（含HttpModuleClient/protocol/registry/sopauthority/assembly）到08直接bytes差异0，外部原KM clean HEAD34ab3e0dff812d0c289726499613a055ffeed319；不重跑无关绿。03registry到08有真实差异，已C08 clone+实际MCP和D08 Gateway/installed消费重验，Host/Lease/Forks/world对应无差异。05Linux原emit静态AST43文件依赖图与06/07/08变更intersection为空，type-only已擦除，不凭测试文件不变猜等价；08另实际原Gateway→stdio→nsjail，非direct owner复跑改标签。未推断动态未执行分支等价。

当前具体缺口：真实cgroup quota执行（无原delegated root，不改系统权限）；真实diskfull未注入但非命名主链必需。最终验收脚本parity已E重出且差异0，X15已B08真实复验。A联合回执：`E/C-independent-A-sidecar-06.log`3/3原persist normal/appendackloss与AS06实际pull/finalizer/Handle drain/lock释放、新PID/moduleInstanceId/generation无old值；`E/C-independent-AB-bounded-07.log`3/3含AS05cold2只hello/capabilities、0execute/model/persist；`E/C-independent-A-sidecar-compact-07.log`3/3及`E/C-independent-A-bundle-compact-08.log`5/5含AS07snapshot/receipt先save后model、ackloss unknown0model、legacy无伪wirereceipt。06/07原storage/wire空registry路径无clone，A确认08精确等价；D/E08真实Gateway/Tool另跑，不拿此equivalence替代。F1累计树预算、Windows、旧sidecar为用户暂缓；当前stdio sidecar已由Linux08实际消费，不能借旧sidecar暂缓排除。19渠道真实账号/外部provider费用属于E/C，不从D本地域PASS推断。不commit/push/deploy、不改共享install/lock；最终总体是否全协议验收由C/协调合并，D只签本报告具名断言和明确profile。

### 09 B16 AlwaysOn 真实 Linux 资源链补验

E 预登记 `tests/full-protocol-acceptance/E-always-on-resources.spec.ts`，D 唯一实现并冻结；单入口 strict/noEmit 最终 exit0、无诊断，证据 `D/always-on-resources09-strict.json/.log`。使用 E 冻结 candidate-09 完整 Linux 闭包；08→09 生产变更为 B 的 `AlwaysOnRuntime.ts` 精确 phase abort 和 Host 的 `SopExecutionHost.ts` 修复。本案不修改生产或共享依赖，不重复其他已绿组合。

| 执行 | 原始证据（基于 `/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/`） | 实际结果 |
| --- | --- | --- |
| 首跑，远端 `/tmp/pd-D-always09-20261022-xdNvPM` | `D/always-on-resources09-first-result.json`、`always-on-resources09-first.log`、原 `always-on-resources09-built.tgz` | exit1；导入前缺 `src/composition/knowledgeCoreOperations.mjs`，测试 body 未进入。保留加载失败，不判 AlwaysOn/nsjail 生产反例 |
| 同09资产补齐后新目录 `/tmp/pd-D-always09-assets-20261022-D0FmOa` | `D/always-on-resources09-assets-built.tgz`、`always-on-resources09-result.json`、`always-on-resources09.log`、`always-on-resources09-evidence/` | 2026-10-22T04:31:49.125Z，exit0，1/1、0fail、0skip；D 实际远端执行 |

真实入口为 original `runtime.rerunPlan` / `runtime.abortRun` → 只记录并委派的 actual Gateway Port → 原 stdio sidecar → 原 Tool/bash → actual NsjailSessionExecutionProvider。提交和取消均精确命中 `resource-rerun.execute`，各一次；原 execution close 一次、Gateway terminal 一次。原父 runId、plan/cycle/state/history 与原 Transcript input/assistant/tool-result/turn-result receipts 保留在 `always-on-resources09-evidence/always-on-resources.json`，原字节另存 `native-transcript/after-dispose/chat/` 和 `original-always-on/`；turn-result 和 model-settlement 各一次。

宿主 `/proc` 由 A 唯一 sandbox workspace bindmount 定位 nsjail，再递归捕获子进程：nsjail PID `3658787` / starttime `1927412230`，sh PID `3658808` / `1927412249`，sleep120 PID `3658833` / `1927412277`。取消后三个原身份均 current 缺失 / exited:true，且 A matching-mount 进程数为零；不是 guest PID 或 counter 代替退出证明。时间顺序为 capture `04:31:40.035Z` → receiver drain / abort return `43.708Z` → close `43.731Z` → rerun settle `43.739Z` → 原 host 身份全退出 `43.740Z` → 独立 B 完成 `48.588Z`。B 的真实 bash 在 A 取消期间等待，确认 A 退出后才放行并完成；A counter 始终为1。无 failure-only 精确 phase fallback，无 cleanupErrors。

本案实际为 Gateway `aborted_streaming` / `aborted`，原 AlwaysOn plan/state/history 对应 `failed`；不改称 `result_unknown`。未触发 unknown 分支，不据此声称验证了 unknown 重跑拦截。原 Transcript receipt 只确认保存的消息，不能当作外部 shell 效果的原子提交收据。`cgroupConfigured:false`，不扩展为 quota PASS；日志中可选 browser-use MCP 因共享依赖缺 Playwright CLI 启动失败，保留该环境事实，本案不验收 browser/MCP 链路。

C 已完整读冻结测试，并实读第二次 result/log/resources 原记录，接受此具名跨边 1/1、actual0、0skip；C 是证据复核者，未冒称独立远端执行。有限 R5 回执为此补验范围无新增本地 M；历史08、首红及本域其余未验证边界均保持，不把单案结果升级为全协议全绿。

### 09 Cgroup 实际限额补验登记

用户另行明确要求在 jinan40 补齐真实资源限额。`get_goal` 实查为 null，已创建本缺口有界、无预算 active goal；不重开已通过的 Gateway 取消链。D 唯一登记 test-only `tests/full-protocol-acceptance/D-cgroup09.mjs`，动态导入冻结09原生产 built，运行于现有权限创建的临时专用 systemd user service（`Delegate=yes`），只改变该专用 unit 内 supervisor/子树，禁止修改共享父层持久权限/限制或 sudo 扩权。

登记时发现现有 `user@52005.service` 已 Delegate=yes、controllers/subtree_control 为 memory pids；SSH session scope 本身不可据作 delegated 运行入口。历史 `/tmp/pilotdeck-d-current-20261018-full-artifacts/resource-limits.json` 有 memory 137/oom_kill1、pids PIDS_LIMIT、CPU137/timedOut:false，但它是旧基线，不替代本轮。新脚本核验09原 provider 的 memory.max / memory.events、pids.max / pids.events 和真实触限、CPU原 RLIMIT 合同、原 lease kill/release、原 provider stop/dispose 与最终空子树；拒绝缺配置和实际限额执行分开。此处保留执行前登记，最终结果与 C 签收见下节。

### 09 Cgroup 实际结果与清理

最终一次脚本运行包含5个具名checks，actual exit0、systemd `Result=success / ExecMainStatus=0`，不是5次独立TAP。2026-10-22 14:19:27至14:20:17（Asia/Shanghai），专用 `pd-d-cgroup09-cxcVEE.service`，原生产动态导入自 `/tmp/pd-D-always09-assets-20261022-D0FmOa/built`。运行命令为 `systemd-run --user --wait --pipe --unit=pd-d-cgroup09-cxcVEE --property=Delegate=yes --property=MemoryMax=768M --property=TasksMax=128 --property=RuntimeMaxSec=120`，后接原Node22/env与登记脚本；仅此临时unit内启用controllers、迁移supervisor，不修改共享父层权限/限额，不sudo/安装/emit，不重跑Gateway链。

全部工件基于 `/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/D/`：最终 `cgroup09-final/cgroup09.json`；六轮原脚本、结果、journal和回收后unit metadata在 `cgroup09-runs/{D0bQR3,9cHFQ9,s6XwOg,XizsAK,rULUEF,cxcVEE}/`；收集命令与结果为 `cgroup09-collect.mjs` / `cgroup09-collection.json`；独立退出后检查为 `cgroup09-postcleanup.json`。

| 具名check | 实际原生产与内核证据 |
| --- | --- |
| memory enforcement | 原policy `maxMemoryBytes=100663296`，原session `memory.max`对应；请求256MiB分配，exit137、timedOut:false、cancelled:false；`memory.events oom_kill` 0→1 |
| pids enforcement | 独立原session policy maxPids6；live `NSJAIL.425488` 子组 `pids.max=6 / pids.current=6 / pids.events max=1`，`cgroup.procs`保留6个host PID；fork20请求实际 errno11、4个children、exit0、非timeout。命中子组在nsjail结束后删除，父组events0保留，不拿父组0误判未触限 |
| CPU original limit | `resource.getrlimit(RLIMIT_CPU)=(1,1)`；busy loop exit137、非timeout/非cancel；原maxCpuSeconds合同是RLIMIT_CPU，不宣cgroup `cpu.max`带宽配额 |
| provider stop/dispose | 真实等待命令READY后原a.stop：populated1/pids1→0/0、receiver报aborted；重复dispose后原session目录不存在。B_ALIVE和B_STILL_ALIVE两次独立probe各exit0，不声称整个触限期间持续pending B工作 |
| original lease kill/release | 在原lease内workload叶子迁入sleep PID431939/starttime1928064226；原kill使其SIGKILL/current:null，populated1→0/current0；两次release为同Promise，原父/叶组全部删除 |

provider最终只剩运行中supervisor，cleanupErrors=[]。脚本退出后专用unit inactive、ControlGroup空；14:23:28（Asia/Shanghai）独立检查六个专用cgroup路径均消失，`remaining=[]`，共享app.slice controllers/subtree_control仍memory pids。六轮unit metadata保存后，仅reset本轮五个失败transient unit状态。成功unit已被systemd回收，后读metadata的Delegate/MemoryMax/TasksMax等显示默认值，不冒称是运行时配置；原进程`/proc/self/cgroup`、运行时root limits/controllers快照和原启动journal提供实际运行归属。

首五红均保留：D0bQR3 codeRuntime fork超时；9cHFQ9 shell已errno11但误读父events断言失败；s6XwOg与XizsAK分别PID/内存探针超时；rULUEF前四check已过、direct lease往启用controllers的internal组迁入触EBUSY。最后只修test-only观测/入口/叶子装配，增加预算适应真实nsjail启动耗时，未改生产或放宽真实触限/计数断言。最终PASS不抹去这些失败，旧08缺配置拒绝案仍只证明fail-closed。

C最终有限R5已写入 `C.md:372-386`：完整读test-only脚本/原09限额入口/final JSON、六轮结构化原件/meta/最终journal及原systemd --wait actual0；独立零网络结构化断言exit0，当前脚本与最终归档cmp0，final JSON与archive全等，首五红保留、cleanupErrors=[]、六专用路径postcleanup remaining=[]。C接受最终一次脚本的五具名checks并关闭本具体quota缺口，C为独立证据复核者而非远端执行者。无生产改动、新安装、远端重跑或provider发送；diskfull及未声明的CPU带宽配额不由本案扩展。本轮有界goal在实际限额/清理/归档/C复核全部完成后收口，不升级全协议通过。

协调最终回执核对：上一轮 `update_goal(complete)` 已返回本有界目标 status=complete；本次再查 `get_goal` 返回 null，无未完成目标，不重复创建或重跑。报告明确 CPU 仅 RLIMIT、B 仅前后独立探针、六轮原件及首五红保留；本轮无提交或部署。
