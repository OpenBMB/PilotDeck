# ACP 接入契约：模块内职责与 Gateway 映射

状态：**目标契约，未实现、未验收**。2026-10-16。本文只定义接入；现有 Gateway/SDK 接口不等于已提供 ACP server。通用模块规则归[模块、实体与 SDK 合同](module-entity-contract.zh.md)，运行提交语义归[Runtime 合同](agent-runtime-contract.zh.md)。不修改 Module Protocol v2、Loop Plugin API v2 或公开 AgentEvent。

## 1. 规范来源与接入基线

按 2026-10-16 读取的 ACP 官方稳定文档定义，`protocolVersion: 1`；能力可增量演进，不能只凭版本号认定所有可选方法受支持。来源为官方 [Schema](https://agentclientprotocol.com/protocol/schema)、[初始化](https://agentclientprotocol.com/protocol/initialization)、[会话](https://agentclientprotocol.com/protocol/session-setup)、[Prompt turn](https://agentclientprotocol.com/protocol/prompt-turn)、[工具与权限](https://agentclientprotocol.com/protocol/tool-calls)。这些是日期标记的在线基线，未固定规范仓库提交；未来实现时须再次核对该稳定版本及能力字段，并记录依赖版本，不自动追随草案。

[Hermes ACP](https://github.com/NousResearch/hermes-agent/blob/main/website/docs/user-guide/features/acp.md)仅作为实现参考；它的工具集、session MCP 策略和自定义行为不是 ACP 标准。

默认拓扑：编辑器 ACP client ⇄ stdio ACP adapter ⇄ 现有 Gateway ⇄ Session/Turn/Permission/MCP owners。adapter 使用进程内 Gateway Port 或现有 Gateway client，不绕过生产装配直接创建 Loop。JSON-RPC 2.0 单行消息走 stdout/stdin，日志走 stderr；一次 request 只返回一个 result/error，notification 不返回响应。

初期目标支持 initialize、session/new、session/prompt、session/cancel、session/update 和 session/request_permission；load 只有历史映射验收后才公布。输入先支持 text 与规范要求的 resource_link；image/audio/embeddedContext 默认不公布，未来完成附件物化和验证后才启用。stdio MCP 是基线接入要求，HTTP/SSE 需逐项协商。本文的“支持”均指后续实现目标，当前不能发布任何 ACP 能力声明。

## 2. 模块内维护卡与身份

| 内部组件 | owner/允许状态 | 禁止与释放规则 |
| --- | --- | --- |
| 协议 dispatcher | connection、JSON-RPC pending request、已协商版本/能力 | 不保存第二份会话历史；连接结束清理 pending 并停止新请求 |
| 会话绑定器 | ACP sessionId→宿主 sessionKey/projectKey/cwd；连接 generation | 持久映射由宿主 session 元数据或可逆的不透明标识提供，不另建会话数据库；不得根据客户端任意 ID 猜 project |
| turn bridge | 当前 prompt 请求↔runId、事件游标及 toolCall 映射 | 同 session 只允许一个活跃 prompt；并发请求拒绝为忙，不偷偷改成 steer；不同 session 可并行 |
| 交互桥 | ACP request ID↔Gateway permission requestId、选项及有效期 | 不成为授权 owner；关闭/取消后失效，迟到答复不能放行 |
| 内容投影器 | Gateway 事件到 ACP update 的纯转换和有界去重缓存 | 不生成 Transcript/最终结果；不得从文本猜 diff、工具成功或提交 |
| MCP 绑定器 | 编辑器 server 配置的 session 绑定与就绪状态 | 实际连接/工具执行归 Session MCP runtime；不得关闭其他 session 资源 |

ACP JSON-RPC id 只标识本连接请求，不能当 operationId、runId 或重试幂等键。`sessionId` 与 `sessionKey` 一对一绑定；turn/run 取宿主接受结果，adapter 可按 Gateway 已支持输入预分配 runId，但不得伪造 accepted。`toolCallId` 来自宿主；同会话多 run 若可能重号，投影使用稳定的 run+toolCall 不透明映射。审批 request ID 与 toolCall ID 分开，只有宿主明确关联时才绑定，禁止按工具名猜测。

初始化部分失败回滚本连接取得的资源；ready 前不接 prompt。停止接单后请求取消当前 prompt，等宿主结算/资源排空；必要时报告结果未知，不能把 transport close 当清理完成。旧 connection generation 的回调不写新桥接状态，宿主已提交事实仍可由新连接查询。

## 3. 方法与能力映射

表中 Gateway 名称是现有 TypeScript Port，不能直接当作其远程 wire 方法名；远程接入必须经已有 client 映射。源码入口：[Gateway](../../src/gateway/protocol/types.ts)。

| ACP 方法/方向 | 标准输入/输出要点 | Gateway 映射与目标处理 |
| --- | --- | --- |
| initialize，client→agent | 输入 protocolVersion/clientCapabilities，返回 protocolVersion/agentCapabilities/authMethods，可含 agentInfo | 读取实际宿主能力；选择双方可用版本，不兼容不进入 ready；不能复制静态“全支持”清单 |
| authenticate，client→agent | methodId，对应已公布 authMethods | 默认本地受信 stdio profile 不提供 ACP 登录，authMethods=[]；远程 Gateway 凭据由宿主预配置，失败在接入阶段报告；无支持的 methodId 拒绝 |
| session/new，client→agent | cwd（绝对路径）、mcpServers；返回 sessionId | 校验宿主可用项目/执行目录→newSession→session MCP 就绪→返回绑定；失败清理新建临时资源，不遗留可执行的半装配 session |
| session/load，client→agent | sessionId/cwd/mcpServers；loadSession=true 才可用 | resumeSession + readSessionMessages；先核对绑定/MCP，再按历史顺序发送 session/update，全部发送后返回；不调用 submitTurn、不重放工具副作用 |
| session/prompt，client→agent | sessionId、prompt: ContentBlock[]；返回 stopReason | 校验/物化全部输入后调用一次 submitTurn；传真实交互能力；先发更新，等确定宿主结果与交付屏障后回复，不因 assistant_stream_end 提前成功 |
| session/cancel，client→agent notification | sessionId | 找当前 run，调用 abortTurn({sessionKey,runId})；无活跃 run 为无副作用 no-op；不响应 notification，原 prompt 待宿主确认后才返回 cancelled |
| session/update，agent→client notification | sessionId、update（sessionUpdate 判别字段） | 消费 Gateway 事件/历史只读投影；不向宿主反向提交同一消息 |
| session/request_permission，agent→client | sessionId/toolCall/options；返回 outcome | permission_request→审批桥→permissionDecide；selected.optionId 只能选本次提供项，cancelled 不授权；详见下节 |

### 可选方法及能力门禁

| 可选能力 | 标准/现状 | 目标默认与启用条件 |
| --- | --- | --- |
| session/list | 官方 schema 有 sessionCapabilities.list，输入可含 cwd/cursor | 默认不公布；listSessions 映射 sessionId/cwd/title/updatedAt/nextCursor，范围与分页一致后启用，不泄漏其他 project |
| session/resume | 官方 schema 有 sessionCapabilities.resume；不重放历史 | 默认不公布；resumeSession + 绑定/MCP 恢复就绪后返回，不能拿 resumeSession 返回值证明旧 run 在执行 |
| session/close | 官方 schema 有 sessionCapabilities.close | 默认不公布；明确连接解绑与 closeSession 业务关闭区别、取消排空后启用；不删除历史 |
| session/delete | 官方 schema 有 sessionCapabilities.delete | 默认不公布；必须另验 deleteSession 的数据与活跃 run 处理，不通过 close 模拟删除 |
| session/fork | 本次稳定 schema 未列此方法；Gateway 已有 forkSession | 不发送/公布假标准方法；如未来需要须另立协商扩展或等待标准，不因 Gateway 有能力就开放 |
| session/set_mode、session/set_config_option | 官方 schema 有方法及对应 modes/configOptions 返回结构 | 默认不返回可切换配置；完成逐值映射后才暴露，不能把客户端 mode 当权限提升 |
| 客户端 fs/read_text_file、fs/write_text_file、terminal/* | 属客户端执行能力 | 初期不调用；复用宿主执行世界和权限链。未来需独立执行 provider 合同，不自动从客户端 capabilities 选择替代宿主 |
| elicitation/create、elicitation/complete | 当前官方 schema 有交互能力 | 初期不调用/协商。普通 user dialog/elicitation 不转换成 permission；未来单独验证题型、取消和答复映射 |
| additionalDirectories、扩展认证与其他未列方法 | 稳定规范仍有其他可选项 | 本接入 profile 默认不启用；请求不得隐式扩展执行范围，按能力/输入校验拒绝 |

`load` 重建历史视图；`resume` 恢复 session 而不重放历史；二者均不自动重发原 prompt。活跃 run 的内部恢复须用 Gateway runGet/runReattach/runEvents（均为可选 Port），保留原 runId/游标；不存在、历史 gap 或跨重启丢失时报告不可恢复/未知。旧连接的 JSON-RPC response 不能发给新连接的同号请求。初期恢复能力只开放无活跃 run 的会话；发现运行中则明确拒绝忙或不可恢复，直到活跃重连映射单独验收。

## 4. 内容、工具与权限

### 内容和事件投影

| 来源 | ACP 投影 | 约束 |
| --- | --- | --- |
| prompt text | Gateway message | 保留顺序；多个文本块按明确分隔拼接，不能吞掉非文本块 |
| prompt resource_link | 有标识的用户资源引用文本（uri/name/description） | 接受引用不等于读取其内容；不自动抓取 URL，不把 editor URI 当宿主路径；需内容时经宿主工具和权限链 |
| image/audio/resource 内嵌内容 | 未来 Gateway attachments/uploadedAttachments | 对应 promptCapabilities 未启用时整次输入拒绝，不先提交文本再丢附件；不能把资源标为 trustedContext |
| assistant_text_delta / thinking_delta | agent_message_chunk / agent_thought_chunk，content 为 text | 尊重宿主可公开范围；无流式路径才用 assistant_block，避免 block 与 delta 重复显示 |
| 历史用户/助手消息 | user_message_chunk / agent_message_chunk | 保留顺序、工具关联；无法完整表达时 load 不宣称完整，返回明确错误 |
| tool_call_started | tool_call：toolCallId/title/status=in_progress，kind 按已知工具映射，否则 other | 只将已有参数作 rawInput；预览标为预览，不伪造完整参数 |
| tool_progress | tool_call_update | 保留原 toolCallId，只更新已有进度；进度不当作结果 |
| tool_call_finished | tool_call_update：completed/failed | 按 ok 映射；resultPreview 仅作为预览 content；没有可证实终态时不生成 completed |
| 已知文件改动 | tool content 的 diff（path/newText，可有 oldText） | 只有结构化完整 diff 才输出；仅路径或摘要时使用文本，不猜旧文件内容 |
| 宿主终端命令 | 工具文本/结构化可支持的结果 | 未创建 ACP client terminal 时不伪造 terminalId |
| permission_request | session/request_permission | 必须有准确 toolCall 关联和本次 options；缺关联属于适配能力不足，不按工具名合并 |
| tool detail、附件、子代理输出、内部观测 | 支持的 content 或明确文本说明；其余保留宿主诊断 | 不把子代理输出冒充父助手最终答复；无法表达不伪造标准枚举 |

投影使用宿主序号/事件身份去重，不能按相同文本去重（重复文本可能合法）。buffer 溢出或历史 gap 不能静默继续宣称完整；停止该投影并报告错误，由宿主查询路径恢复。

### 权限答复

初期只提供 `allow_once`、`reject_once` 两类 PermissionOption，每项含 optionId/name/kind。响应为 `outcome: {outcome: "selected", optionId}` 或 `{outcome: "cancelled"}`。`allow_always`/`reject_always` 只有持久授权范围与撤销合同完成后才能提供；不把 allow_always 偷换成 session grant，也不自造 allow_session 标准枚举。

adapter 只传递选择，最终决定仍归 Permission owner；`permissionDecide` 的 delivered=true 表示答复交付，不表示工具已执行。用户拒绝仅使对应工具拒绝，不能直接把整个 prompt 标 completed 或 cancelled；模型是否继续由宿主决定。重复、过期、未知 optionId 不授权，迟到回调失效并记录原因。

session/cancel 撤销当前审批等待；符合规范的客户端应返回 cancelled，adapter 同时推进宿主取消并等结果。审批超时或连接断开走宿主拒绝/取消处理，不能默认允许。无可响应审批通道时传 canPrompt=false；初期通用提问不支持，传 canElicit=false，并核对原生 user-dialog 是否另需门禁；未完成门禁不得宣称交互兼容。缺少准确工具关联、答复路径或宿主拒绝能力时，该工具交互路径不允许启用。

## 5. MCP、错误与终态

### 编辑器 MCP 生命周期

session/new/load/resume 的 mcpServers 属于该 session，使用独立于宿主配置的命名空间；同名不能覆盖系统 server 或其他 session。stdio 的 name/command/args/env（name/value 项）映射 Gateway stdio 配置；HTTP/SSE 的 url/headers（name/value 项）分别映射 streamable_http/sse，仅在 mcpCapabilities.http/sse 已公布时接收。映射不得把数组原样当宿主 Record。

在模型首次执行前完成有界发现并固定本会话工具 schema；发现失败返回明确 server 错误，不能假装零工具成功。setMcpServers 的 added/removed/errors 不是原子事务证明：宿主必须支持隔离配置合并与失败回滚才能启用该路径，不能替换全部 server 导致宿主配置丢失。

运行期间不热换工具 schema，配置变化要求新 session；连接池可复用但按 session lease 释放，关闭一个编辑器不得停止其他 session MCP。配置和凭据存于宿主 session runtime 的内存绑定；持久元数据只记录非敏感身份、schema 和绑定状态。重启后执行前须由编辑器重新提供配置并经宿主校验，无法核对旧绑定时拒绝恢复并要求新 session，不假称恢复成功。客户端提供命令不等于已获执行授权，仍受宿主策略。

上述 schema 固定、命名空间和重启恢复是 PilotDeck 目标政策，不宣称现有 setMcpServers 已具备全部保证。

### 终态与错误映射

ACP PromptResponse 的标准 stopReason 仅使用 `end_turn`、`max_tokens`、`max_turn_requests`、`refusal`、`cancelled`。具体映射依据宿主结果语义，不凭字符串相近猜测。

| 宿主事实 | ACP 处理 |
| --- | --- |
| 确认正常完成，交付已排空 | end_turn |
| 确认达到输出 token / 模型请求次数上限 | max_tokens / max_turn_requests；不把任意费用或墙钟预算混作这两类 |
| 确认 Agent 拒绝继续 | refusal；单工具拒绝不自动等同此结果 |
| 客户端取消，宿主确认取消并完成必需清理 | cancelled；abortTurn 返回 void 本身不证明全部完成 |
| failed、未知原因、非客户端超时且无标准对应 | JSON-RPC 应用错误，不返回成功 PromptResponse |
| result_unknown、断连未确认提交 | 可用连接返回应用错误及诊断；断开的连接只保留宿主未知结果，不发虚假 response，不重发 prompt |

采用 JSON-RPC 标准错误码表示解析错误、无效请求、方法不存在和参数非法；应用错误沿用 ACP 官方定义中适用项，未有对应项时使用应用自定义码 `1000`（避开 JSON-RPC/ACP 保留码；`-32000` 在 ACP 中表示需要认证）。其 `error.data` 采用本适配器的命名空间 `pilotdeck`，携带 code（如 result_unknown/session_busy/unsupported_content）、可用 runId 和是否需核对宿主；该数据是自定义诊断而非 ACP 标准字段，客户端可忽略，不能成为成功或自动重试的必要机制。不得添加自定义 stopReason 或 tool status。业务未知不自动可重试。

事件流自然结束、assistant_stream_end、tool completed 都不充分证明 turn 完成；须核实 Gateway 最终结算与排空结果。若接口未暴露足够事实，映射保持待实现，不能根据观测 completed 补成功。

## 6. 配对维护卡及验收

| 调用边 | 模块内责任 | 跨模块合同 |
| --- | --- | --- |
| ACP prompt→Gateway.submitTurn | dispatcher 校验全输入，turn bridge 独占本 session prompt | command；宿主 owner 接受/执行/保存；JSON-RPC id≠runId；唯一一次提交，超时先取消/查原 run |
| permission bridge→permissionDecide | 保存本次 optionId 映射和过期状态，不保存授权规则 | command；权限 owner 决定；重复答复不重执行；delivered 与执行结果分离 |
| load→readSessionMessages | 纯投影历史，不修改 transcript | query；宿主历史权威；有缺口不报告完整，不重发工具或 prompt |
| session MCP→setMcpServers | session 命名空间及装配失败回滚 | command；MCP runtime 拥有连接；schema 就绪后才执行，共享资源 lease 隔离 |

| 场景（全部待验收） | 模块内检查 | 跨模块预期/未来证据 |
| --- | --- | --- |
| 初始化/版本冲突 | dispatcher 不提前 ready，stdout 无日志 | 实际 stdio client 协商与错误验证 |
| 创建会话部分失败 | 绑定及 MCP 回滚 | 宿主无可执行半成品；故障注入 |
| 正常 prompt/工具/完成 | 不重复显示 block/delta，tool ID 稳定 | 真实 Gateway 链事件顺序与标准 schema 验证 |
| 同 session 并发 | 后一个请求明确 busy | 不偷偷 steer；不同 session 不互相取消 |
| 提交期间取消 | 原 prompt 保持等待 | 保存/排空完成才 cancelled，验证交错顺序 |
| 审批允许/拒绝/超时/迟到 | option 与请求严格关联 | Permission owner 最终裁决，拒绝后无该工具副作用 |
| 断连及未知结果 | pending 释放、旧 generation 失效 | run 查询不触发重新执行；unknown 不变成功 |
| load 与 resume | load 顺序重放，resume 不重放 | 历史恢复不重复持久化；活跃 run 按门禁拒绝 |
| MCP 同名/重启/发现失败 | 独立 namespace、配置核对、回滚 | 两 session 隔离，缺凭据不运行，原宿主 server 不被覆盖 |
| 不支持内容/客户端能力 | 整次输入验证后再提交 | 不静默丢附件、不调用 editor fs/terminal、不伪装提问为审批 |
| 停止与释放 | stop-accepting→drain→dispose | 无遗留交互；资源未知如实报告 |

未来实现证据必须包括标准 client/stdin-stdout、Gateway 集成和错误路径；仅类型定义或 stub 用例不证明编辑器兼容。当前没有 ACP 运行验收结果。
