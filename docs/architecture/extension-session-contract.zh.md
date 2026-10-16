# 扩展、输入与会话恢复契约

状态：目标契约补充，2026-10-16；仅文档，未新增 API 或实现。适用于模块内部及跨模块接入。

本文继承[模块实体合同](module-entity-contract.zh.md)、[Runtime 契约](agent-runtime-contract.zh.md)与[Module Protocol v2](../pilotdeck-module-communication-sop.zh.md)。ContextStore、Transcript writer、领域 owner、CommitReceipt、result_unknown 及完成屏障仍是唯一对应机制。文中的“必须”约束后续实现，不代表当前已支持。

## 1. 共同规则与缺口追踪

现有实现表示可定位的代码能力；目标契约表示待遵守的行为；待验证表示仍需实际接线及行为证据。代码类型、文档和测试装配不能证明生产能力。以下语义接口名称不是公开 API，不应直接作为 SDK 或 wire 方法调用。

所有调用输入只读；调用方只提交候选，领域 owner 才应用和提交。查询不修改状态；事件传递 owner 已确认的事实，观测仅作诊断。跨进程只传可序列化数据及能力身份，不传函数、闭包、句柄或可变对象别名。各模块按[维护模板](module-entity-contract.zh.md#模块内部与跨模块合同维护模板目标补充2026-10-16)登记私有状态与跨模块边。

命令超时不证明操作未发生，取消不证明资源已排空；只有 owner 能给出确认或 result_unknown。未知结果先核对原 operation，不自动重放有副作用的命令。观察失败只报告 gap；必需提交失败阻止依赖它的下一阶段。已有版本、错误与完成语义不在本文重新定义。

| 缺口 | 模块内部责任 | 跨模块目标语义接口 | 现有证据 | 状态 |
| --- | --- | --- | --- | --- |
| EXT 扩展贡献 | extension 注册/释放；贡献模块拥有执行状态 | 贡献描述、绑定、撤销 | [manifest](../../src/extension/plugins/protocol/manifest.ts)、[loaded plugin](../../src/extension/plugins/protocol/plugin.ts)、[Loop API](../../src/agent/loop/plugins/protocol.ts) | 部分实现；外部统一入口与完整排空待实现/待验证 |
| IN 输入交付 | Session 接纳与队列；Loop 安全消费 | 提交输入、查询交付、取消输入 | [SteerMailbox](../../src/agent/session/SteerMailbox.ts)、[SDK types](../../packages/sdk/src/types.ts) | steer 已有；follow-up 统一语义与恢复保证待实现/待验证 |
| STATE 状态恢复 | 插件私有状态；Session 保存恢复依据 | 提交状态候选、读取恢复投影 | [Loop API](../../src/agent/loop/plugins/protocol.ts)、[插件运行时](../../src/agent/loop/plugins/LoopPluginRuntime.ts) | snapshot 已有；版本及分叉恢复统一规则待实现/待验证 |
| SESSION 分支重建 | Session 选择历史；Context 重建工作窗口 | 分叉、恢复、查询恢复结果 | [TranscriptEntry](../../src/session/transcript/TranscriptEntry.ts)、[SDK session](../sdk/public/guides/sessions.zh.md) | fork/导出恢复已有；组合一致性待验证 |
| UI 展示与交互 | renderer 展示；interaction 管理请求 | 声明展示能力、投影展示、交互应答 | [Dialog 合同](../sdk/public/guides/dialogs.zh.md) | dialog 已有；统一扩展渲染能力待实现/待验证 |
| RESOURCE 资源解析 | discovery 发现；loader 解析；runtime 绑定 | 读取有效清单、装配资源快照 | [目录解析](../../src/extension/plugins/discovery/PluginDirectoryResolver.ts)、[manifest](../../src/extension/plugins/protocol/manifest.ts)、[reload policy](../../src/extension/plugins/runtime/PluginReloadPolicy.ts) | 多来源已有；统一清单及跨进程一致性待实现/待验证 |

## 2. EXT：扩展贡献与注册

**现有实现与边界。** manifest 包含 commands、skills、hooks、MCP/LSP、outputStyles 和 Loop 入口。loaded plugin 的程序化贡献明确限于 builtin/test 注入；磁盘 JSON 插件不能提供函数。Loop API v2 开放阶段效果和快照，不等于统一外部 extension API。

**提供者与消费者。** extension loader 提供贡献描述，composition 绑定到 tool/model/hooks 等既有注册入口；Loop 只消费所属阶段策略，Gateway/SDK 只消费可公开的能力描述。工具与模型模块拥有执行，extension runtime 拥有注册资源，Session/Loop scope 拥有绑定实例。

**模块内目标契约。** manifest 是静态声明，贡献实例是 scope 内资源，二者不可混同。注册键由插件身份、贡献类别和类别内名称确定；同 scope 重复键拒绝，公共工具/命令重名也拒绝，除非既有显式覆盖机制已在装配前解析。准备阶段不公开半成品；所需贡献全部验证后才进入 ready。激活失败逆序撤销本次注册并释放资源，不影响其他 scope。撤销后拒绝新调用，等待在途操作后幂等释放；无法排空不能报告 disposed 成功。

**跨模块目标契约。** “绑定/撤销贡献”为 command，返回绑定确认而非业务执行完成；“能力描述”为只读 query；生命周期通知为 event，诊断为 observation。composition 串行完成同 scope 的注册事务，不承担工具/模型重试。宿主贡献留在宿主，Loop ESM 在 sidecar；远端预装入口只按已协商身份装配。失败由资源 owner 清理；断连使在途业务结果不确定时由业务 owner 保留 result_unknown，不能以插件卸载覆盖业务终态。

**时序。** 正常：发现 → 校验 → 各 owner 准备贡献 → composition 绑定 → ready → 消费。失败/取消：部分注册成功 → 后续激活失败或取消 → 停止公开 → 逆序撤销 → 排空 → 释放/报告未完成资源。

**兼容与待办。** 保留 JSON manifest 和 Loop API v2；旧插件不因新合同获得程序化能力。统一外部入口、贡献撤销与跨进程能力清单仍待实现/验证，不默认支持热替换。

**未来验收。** EXT-01 外部插件实际注册与消费；EXT-02 重名拒绝且无残留；EXT-03 部分失败逆序释放；EXT-04 sidecar 缺能力在执行前失败；EXT-05 卸载时在途执行排空、迟到结果不进入新 scope。

## 3. IN：输入接纳与交付

**现有实现与边界。** SteerMailbox 已有 turn scope、串行 mutation、itemId 去重及取消；SDK 已有 steer/cancel。当前公开接口不应被宣称已有 Pi 式独立 follow-up 队列和其重启恢复保证。

**提供者与消费者。** SDK 发起，Gateway 路由，Session 拥有输入接纳、队列和持久事实，Loop 在安全边界消费。不得在 SDK、Gateway 和 Loop 各维护一个权威队列。

**模块内目标契约。** 普通输入发起新 turn；忙时必须明确指定 steer 或 follow-up，未指定则拒绝，不猜测。steer 绑定当前 turn，在既有可提交的安全边界注入；follow-up 归 Session，在当前宿主结算且运行占用排空后启动新 turn，不插入当前工具批次。每类按接纳顺序 FIFO；默认 follow-up 每次启动一个新 turn，steer 保持既有 drain 批次语义。接纳只说明 owner 收到并按声明保存，不说明模型已看到。

输入生命周期区分待交付、已应用、已取消、未应用及未知；这些是目标语义状态，不新增现有枚举。取消与应用由同一 owner 串行裁决，已应用输入不能通过取消撤回历史。当前 turn 关闭后未应用 steer 标明原因，不自动转 follow-up；Session 关闭时剩余 follow-up 标记未应用。abort 当前 turn 不自动删除已接纳 follow-up，但必须等待旧运行排空才可消费。

**跨模块目标契约。** “提交/取消输入”为 command，“查询交付”为 query，“应用/未应用通知”为 event。复用现有 itemId 与 session/turn 身份；相同 scope、相同 ID、相同内容返回原接纳事实，不重复应用；同 ID 异内容冲突。Gateway 不能把 transport ACK 映射成应用确认。提交候选经 Session 持久化入口确认后才进入依赖该事实的消费路径；Loop 应用结果按既有 Context/Transcript 提交规则确认。

通知可丢失，重连以 owner 查询为准。查询不可用或历史不完整时明确说明，不推断未提交；客户端遇到超时先查询，不能更换 ID 盲目重提。重启恢复队列必须有持久事实和消费去重依据，不能仅恢复旧 Promise；未支持恢复时报告不可恢复，不自动重启工作。

**时序。** 正常：SDK 提交 → Session 接纳并保存 → 返回接纳事实 → Loop/下一 turn 消费 → owner 提交应用事实 → 通知。失败/取消：提交与 turn 关闭并发 → owner 串行裁决 → 已接纳但未消费则标未应用；取消若晚于应用则返回不可撤回；传输超时则查询原项。

**兼容与待办。** 既有 steer 行为和响应保留；follow-up 与交付查询必须单独协商，旧端明确不支持。未来新增能力不得改变旧 submit 的行为而不版本化。

**未来验收。** IN-01 三类输入消费边界；IN-02 相同 ID 重投与异内容冲突；IN-03 接纳/应用/取消/结束竞态；IN-04 重连漏通知后查询；IN-05 abort 与 follow-up 排空；IN-06 无恢复依据不自动续跑。

## 4. STATE：插件持久状态与恢复

**现有实现与边界。** Loop 插件已有按插件 ID 保存的 `{version,value}` snapshot，create 接收恢复 state。类型版本字段不证明已有通用迁移或分叉恢复算法。

**提供者与消费者。** 插件拥有私有业务状态与候选序列化；Session writer 拥有持久提交；恢复投影提供给新 scope；Loop runtime 校验与装配，不另建历史仓库。

**模块内目标契约。** 明确四类数据：run 易失状态、可恢复私有快照、不进入模型的持久扩展数据、模型可见消息。快照只含可序列化自有数据，不含 Context 别名、句柄或 Promise；模型可见消息仍通过现有 effects 和 owner 提交。每插件声明 snapshot version、适用 scope、必需/可选恢复及与历史边界的关联。

恢复先校验插件身份与版本，再建立独立状态，再激活资源。默认不自动迁移；仅显式迁移器可生成新版候选，原历史保留。必需状态不兼容则阻止插件激活；可选状态仅在插件明确声明可重置时初始化，并报告重置，不能说恢复成功。取消后的旧 scope 不得写入新实例。

**跨模块目标契约。** “提交快照候选”为 command，“读取恢复投影”为 query，“提交确认”为 event。宿主在运行快照保存边界收集候选，并关联其对应的已确认历史位置；若保存失败，不把候选标记为可恢复。不得用较晚快照匹配较早 fork 点。各插件可独立计算快照，提交由现有 writer 串行化；没有原子组合提交保证时，恢复端必须验证匹配并报告缺口，不能虚构原子性。

宿主向 sidecar 发送副本与身份，不交出持久化 owner。已确认业务结果不因随后快照失败被重写；另行报告恢复能力不完整。快照命令超时先核对提交事实，不以重新调用插件 create 代替核对。

**时序。** 正常：插件计算候选 → 宿主关联历史位置并保存 → 确认可恢复 → 新 scope 校验投影 → create → 激活。失败/取消：候选生成后保存失败或版本不兼容 → 保留原事实 → 阻止必需恢复/显式重置可选状态 → 清理未激活资源。

**兼容与待办。** 保留 API v2 snapshot；无 snapshot 的插件仍可运行，但不承诺私有状态恢复。通用扩展持久数据入口、版本策略接线及跨进程恢复一致性待实现/验证。

**未来验收。** STATE-01 可序列化副本隔离；STATE-02 版本不兼容与显式重置；STATE-03 保存失败不发布恢复成功；STATE-04 旧 run 迟到写入隔离；STATE-05 fork 只继承对应历史位置的状态。

## 5. SESSION：会话分支与上下文重建

**现有实现与边界。** SDK 支持 fork、导出与恢复，TranscriptEntry 有父会话和分叉来源；ContextStore 与压缩边界已有合同。这不意味着已支持 Pi 式单文件树或任意历史位置的全状态恢复。

**提供者与消费者。** Session 选择并提交历史来源；Context 从选定历史重建工作窗口；插件消费匹配状态；文件 checkpoint/provider 各自负责文件或执行环境，SDK 仅请求和展示结果。

**模块内目标契约。** fork 创建独立 session 身份，源历史不变；恢复加载已确认历史，不恢复旧运行占用。默认选择已确认且工具配对完整的可分叉位置；部分工具批次中间位置不支持时明确拒绝。按“选定历史 → 校验压缩/修订引用 → 还原逻辑消息 → 建立 Context → 恢复匹配插件状态 → 新请求投影”的顺序重建。不得把旧 provider 请求或 Context 缓存当作历史权威。

**跨模块目标契约。** “fork/恢复”为 command，“恢复结果”为 query，owner 确认后的通知为 event。Session 串行固定源位置，各消费者读取不可变投影。新会话返回新身份、来源位置及恢复范围；历史、插件状态、文件 checkpoint、执行环境分别报告恢复程度，不合成未经证明的“全部恢复”。文件恢复为显式能力与独立操作，不随历史 fork 默认执行；支付、网络请求等外部副作用绝不因历史分叉自动回滚。

恢复未完成前不接纳依赖完整状态的新执行；失败后由 Session 标记不可运行或明确降级范围并清理新资源。取消不删除源历史，已提交的新身份保留其失败/取消事实；客户端超时核对原 operation，不重复创建分支。

**时序。** 正常：选定源位置 → 固定历史投影 → 创建新身份 → 重建 Context → 恢复可匹配状态 → 返回恢复范围 → 允许运行。失败/取消：历史已建但 checkpoint 或必需插件失败 → 保留源会话 → 新会话不进入 ready → 报告部分结果并释放已创建资源。

**兼容与待办。** 保持现有 fork/restore API，新增恢复范围信息需后续兼容设计；不要求修改 JSONL 为树。旧接口成功不自动意味着新增的组合恢复保证。

**未来验收。** SESSION-01 fork 后无可变状态共享；SESSION-02 压缩后消息与工具配对重建；SESSION-03 较晚快照不泄漏到较早分支；SESSION-04 文件恢复失败的部分结果；SESSION-05 超时核对、源历史不变、外部副作用不重放。

## 6. UI：扩展展示与运行模式

**现有实现与边界。** Dialog 已区分 user input 与 permission，有 claim/respond/release、服务端校验和 recovery record；这不等于通用插件 renderer 已对 Web/CLI/SDK 开放。

**提供者与消费者。** 工具/扩展提供语义结果，客户端 renderer 展示；interaction owner 管理交互等待，permission owner 管理授权，Gateway 转发，SDK 适配能力。

**模块内目标契约。** 工具结果、自定义消息、非持久状态展示、需要回答的交互分别建模。renderer 不拥有业务结果或提交权；按客户端连接/scope 释放订阅与展示资源。渲染失败不能改变工具成功/失败；以标准文本/结构化结果降级，并报告展示不可用。必需交互无法完成时不得伪造用户答复。

**跨模块目标契约。** “能力声明/读取”为 query/协商，“展示投影”为 event，“回答”为 command。能力至少区分标准消息、扩展 renderer 和已有 dialog kinds；各 mode 只承诺明确声明的能力。无 UI 时非交互任务继续，非必需展示降级；必需问答通过已有通道返回不支持/取消，owner 决定任务结果。不得把问答转权限，或将没有界面当作批准。

结果事件按原业务顺序投影，展示可异步但不能阻塞终态提交；问答等待由 interaction owner 维护 deadline、lease 和唯一回答裁决，复用现有校验。断连后客户端重新 list 并 claim，不凭 watch 通知推断仍可回答；重复/过期响应拒绝。重启可恢复记录不代表旧工具 Promise 或 AgentLoop 恢复。

**时序。** 正常：客户端声明能力 → 扩展发布语义结果 → renderer 展示；需问答时创建 dialog → claim → respond → owner 校验完成。失败/取消：renderer 不可用则标准展示；必需 dialog 超时/断连则由 owner 结算等待，迟到应答拒绝。

**兼容与待办。** 保留现有 dialog 和 permission 合同；未知 renderer 不阻止读取标准结果。统一渲染注册、能力协商和不同 mode 行为待实现/验证，不传递终端组件到 Web。

**未来验收。** UI-01 同一工具无 UI 仍可执行；UI-02 未知 renderer 降级；UI-03 必需问答无能力明确失败；UI-04 重连 claim、重复及迟到回答；UI-05 展示失败不重写业务终态。

## 7. RESOURCE：资源发现与包解析

**现有实现与边界。** 已有 builtin/global/project 来源、manifest 和 reload policy；不同资源 loader 的存在不证明已有统一解析清单。Loop 文档规定项目同名插件优先、安装不自动启用以及远端预装要求。

**提供者与消费者。** discovery 提供候选，loader 解析资源，composition 固定有效清单，runtime 在 scope 内绑定；宿主与 sidecar 分别加载各自可执行入口。

**模块内目标契约。** 区分包身份、来源位置、版本、资源类别与贡献名称。沿用现有来源规则；目标默认项目覆盖全局同名插件，builtin 保留独立身份，冲突必须显式处理，不静默覆盖。覆盖先选定包，再在该包已声明资源内过滤；不把两个同名包的资源意外拼合。未声明过滤时保留既有加载行为；显式空集合不加载该类资源。资源路径以声明所属包解析，不随消费者 cwd 改变。

loader 产生不可变有效清单，记录选择/遮蔽/过滤原因、运行位置及兼容要求；清单不是第二个业务注册中心。解析失败不发布半套新清单。缓存按来源、版本和解析配置失效；旧 scope 保留自己的清单与资源引用直至排空。

**跨模块目标契约。** “有效清单”为 query，“装配/重载”为 command，“绑定完成”为 event，解析诊断为 observation。同 scope 装配串行；资源读取可并行，但全部必需资源校验后才激活。远端按身份、版本和所需能力核对，不把宿主路径当远端路径，不发送函数或源码来隐式补齐安装。

重载只影响后续装配，新清单不能中途改变既有 run；旧资源实际释放需等所有绑定 scope 排空，registry 剪除不等于执行资源已释放。缺少可选资源必须显式降级，缺少必需资源则拒绝激活；失败重载保留既有绑定，不以静默回退宣称新配置生效。

**时序。** 正常：发现 → 按来源解析 → 过滤并校验 → 固定有效清单 → 宿主/sidecar 核对 → 新 scope 激活。失败/取消：新版本缺必需资源或远端能力不足 → 新装配失败并清理 → 旧 scope 按原清单完成 → 无引用后释放旧资源。

**兼容与待办。** 现有资源默认解析保持不变；新增统一过滤/清单能力须显式启用与协商。既有 reload policy 不能单独证明所有运行引用都安全排空，需逐消费者验收。不新增安装器或自动更新机制。

**未来验收。** RESOURCE-01 项目/全局覆盖及重名；RESOURCE-02 空过滤与相对路径；RESOURCE-03 远端缺版本/能力；RESOURCE-04 reload 失败保留旧绑定；RESOURCE-05 旧 run 不变、新 scope 使用新清单、最后引用释放。

## 8. 落地门禁与参考

上述 EXT/IN/STATE/SESSION/UI/RESOURCE 案例全部是未来实现验收要求，本次未执行。每项后续附提供者/消费者真实装配、正常与故障测试证据，才可把对应“待实现/待验证”改成已完成；只通过本地插件测试不能代替跨 sidecar 或 SDK 验收。优先推进 EXT、IN、STATE，再验证 SESSION/UI/RESOURCE 的组合行为。

对照 Pi 的行为契约，不要求 API、存储格式或 TUI 兼容；同文件会话树、热替换及自动状态迁移不作默认承诺。参考为公开 main 文档，可能继续变化，不能作为 PilotDeck 已实现证据：

- [Pi Extensions](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/extensions.md)
- [Pi RPC Commands](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/rpc-commands.md)
- [Pi Session Format](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/session-format.md)
- [Pi RPC Extension UI](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/rpc-extension-ui.md)
- [Pi Packages](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/packages.md)
