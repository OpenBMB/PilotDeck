# 全局代码模块职责与审核台账

2026-10-16。以现有代码公开入口/装配为基线；不新增平行模块体系。协议：[实体、模块与 SDK 契约](module-entity-contract.zh.md)。本表是职责初始清单，不代表全文件、全符号或逐行审核完成。旧 runtime 逐行审核及 AR 原始记录在本 checkout 中未找到；可用入口与证据缺口见下方登记，不继承旧审核状态。

## 模块职责基线

| 代码模块/入口 | 当前职责与 owner | 对外依赖/接口 | 审核状态 |
| --- | --- | --- | --- |
| composition/contracts、registry、runtimePorts | 六个通用插槽与装配路由 | AgentLoop/Model/Tool/Context/Skills/Knowledge | 初查；MC-01 |
| agent/loop、runtime | Loop 状态、工作 ContextStore、执行编排 | model/tools/context 与宿主提交端口 | 初查；MC-04 |
| agent/modules | 宿主能力适配与 stdio/TCP 协议 | 领域 Port、Module Protocol v2 | 初查；非第二套领域 owner |
| session | Transcript、持久化、投影、文件历史 | writer/storage/read-side ports | 待逐模块审核 |
| context | 上下文准备、压缩、prompt、memory/instructions | ContextRuntime、CompactionPort | 初查；MC-04 |
| model | canonical 模型协议、provider 执行 | 模型 provider 与调用日志 | 待逐模块审核 |
| router | 模型路由 | model ports | 待逐模块审核 |
| tool | 工具定义/注册/执行/调度 | 权限、执行世界、领域工具能力 | 初查；MC-01/03/05 |
| sandbox | provider/lease/执行环境绑定与资源回收 | SessionExecutionProvider、ExecutionWorldBundle | 试点中；SEP-01–10 |
| permission | 授权规则和最终决定 | PermissionDecisionPort | 待逐模块审核 |
| interaction | 交互等待、请求与答复 | interaction channels | 待逐模块审核 |
| goal | session goal 更新及投影 | GoalPort/GoalSessionPort、transcript | 初查 |
| plan-todo | 计划/待办状态与投影 | PlanTodoPort、transcript | 初查；MC-02 |
| task | 后台执行任务、输出与恢复 | BackgroundTaskPort | 初查；MC-03 |
| workflow | 流程定义/节点执行状态 | WorkflowExecutionAdapter/EventStore | 初查 |
| sop | SOP 专用领域集成 | 专用 SOP/host 能力契约 | 待逐模块审核 |
| cron | 定时任务状态和触发 | CronControlPort/AgentGatewayPort | 初查 |
| always-on | 持续运行、计划和调度 | AlwaysOnControlPort/AgentGatewayPort | 初查 |
| extension | plugins/skills/hooks 发现与执行接入 | manifest、贡献能力接口 | 待逐模块审核 |
| mcp / lsp | MCP 工具/服务器；语言服务 | 各自协议及执行能力 | 待逐模块审核；分别建立维护卡 |
| gateway | 外部命令、会话路由、交付/订阅 | Gateway、WS、宿主能力 | 初查；本轮仅查询增量 |
| packages/sdk | 外部 TS 客户端及 transport | Gateway wire | 试点增量已测；模块整体未审 |
| cli/*Bundle | 应用装配与生命周期接线 | 各模块 Port | 初查；禁止隐藏领域算法 |
| adapters / web | 渠道与 web 接入 | Gateway/交付 | 待逐模块审核 |
| telemetry / agent/runtime/observation | 遥测与 runtime 观测 | sinks/query | 待审核二者职责关系 |
| pilot / storage / lifecycle / network / status / runtime | 配置、存储基础、生命周期及支持组件 | 以各公开入口继续核实 | 待盘点；不据目录推断独立插件 |

## 模块内维护卡与审核顺序

每个模块建立：入口与注册、owner/scope、内部组件及状态字段、文件/类/函数/行覆盖、提供/依赖端口、实体创建到释放、取消/重试、提交与观测、适用 AGENTS.md、验证证据。未检查的项标未审，修改后相关覆盖失效并重新审核。仅在原始逐行台账可定位且基线匹配时沿用；当前缺失状态见下方登记，不批量继承 PASS。

顺序：sandbox 试点 → tool/task/permission/interaction → agent/context/model/router/session → gateway/SDK/装配 → 上层业务与扩展 → 全局交互矩阵。逐模块核实两端后再消解重复与冲突；模块内必需修复可先做，跨模块变更记录调用方和兼容方案。

每条跨模块边至少记录：调用方、被调用 Port、实体 owner、状态可写范围、operation/attempt 映射、提交确认、取消排空、重试责任、错误传播、协议版本和证据。

## 统一问题清单

| ID | 证据与问题 | 涉及模块 | 状态/处理条件 |
| --- | --- | --- | --- |
| MC-01 | composition/runtimePorts.composeToolPorts 复制 ConcurrentToolScheduler 并发策略；前者 Promise.all 失败无相同 finally 排空 | composition/tool | 已证实静态差异；待两端行为验收后归一 |
| MC-02 | plan-todo 的状态/句柄类型定义在 tool/protocol/types，领域反向依赖工具类型 | plan-todo/tool | 已证实；审核调用方后迁回领域契约并兼容导出 |
| MC-03 | ExecutionWorldBundle 暴露 BackgroundTaskRuntime 具体类，已有 BackgroundTaskPort | tool/task/sandbox | 已证实；待核实所有 consumer 所需方法 |
| MC-04 | 工作 ContextStore 在 agent，context 插槽提供策略，名称易混淆 | agent/context | 边界说明不足；尚未证明双 owner |
| MC-05 | Tool runtime context 同时暴露领域能力和可变 readFileState/writeSnapshots | tool/session/context | 已证实暴露；待写入清单与 owner 核实 |
| SEP-11 | SessionExecutionLease.release 在 acquire pending 时可先返回；重复 release 不共享排空 Promise | sandbox/cli | 已修复：release 共享 Promise，等待 pending creation 后的 dispose；新增并发测试通过 |
| ENV-01 | 真实 nsjail Linux 主机/rootfs 未提供 | sandbox | 阻塞 SEP-07，不以 mock 替代 |
| BASE-01 | 原 D-sidecar-unknown-failures 与 E-observation-review 测试存在 TS 错误 | 原审查任务 | 本轮 typecheck 暴露；保留原修改，不静默修复 |
| BASE-02 | session-execution-provider.spec 的同步 assert.throws 检查当前异步 writeText 拒绝 | tool 原审查修改/测试 | 相关回归失败；不得报告全部通过 |

## 第一轮验证

Node 22.23.1。SDK tsc --noEmit 通过。新增 4 项试点测试通过；早一轮 3 项与已有 provider 测试合跑共 13 项：10 pass、1 fail（BASE-02）、2 skip（Linux/nsjail）。全仓 tsc --noEmit 被 BASE-01 阻塞。真实 SDK→Gateway→Loop→工具→nsjail 尚未验证。

不合并、不部署、不恢复已暂停的五个审查会话。完成所有模块审核和冲突消解是后续持续任务，不能以本轮试点通过替代。

## 第二轮：统一管线增量

RuntimeEntityStore 作为既有 RuntimeObservation 的通用 sink；SessionExecutionTracking 移除局部缓冲，仅适配领域事实。Gateway/SDK 新增 entities_query，旧查询为兼容投影。新增实体无需复制存储和查询实现；必须独立登记 owner 和接入覆盖。

| ID | 问题 | 状态 |
| --- | --- | --- |
| MC-06 | 试点最初存在模块私有追踪缓冲/格式，无法统一各实体 | 已消解：统一 RuntimeRecord + RuntimeEntityStore；旧格式只做兼容响应 |
| TRACK-01 | 通用持久历史查询、session 级无 turn 存储、跨进程汇聚 | 待实现；JSONL sink 格式可复用不等于已完成接线 |
| TRACK-02 | Context、Permission 等实际业务接入实体 envelope | 待逐模块接入；多类型测试不是业务覆盖 |

本轮新增/更新的 6 项试点测试通过；SDK 类型检查通过。全仓类型检查仍由 BASE-01 的原审查测试错误阻塞；未改动它们。

## 审核必需门禁：禁止模块维护第二套机制

逐模块维护卡必须附 [统一机制复用审核门禁及复用表](module-entity-contract.zh.md#统一机制复用审核门禁uni-01uni-08)，逐项填写 UNI-01–UNI-08。状态、缓存、投影和传输缓冲必须分类；production 装配实例与测试实例分别核对。通过要求包含相关冲突已消解及重复路径关闭证据，不能仅以“接口相同”或“单模块测试通过”关闭。

现有 MC-01/02/03/05/06、TRACK-01/02 保留原状态，不因新增规则自动通过。MC-06 的局部缓冲已移除仅证明该项修改，不代表统一管线所有门禁通过。

| ID | 新增审核发现 | 状态 |
| --- | --- | --- |
| TRACK-03 | SessionExecutionTracking 构造器仍接受容量并隐式创建 RuntimeEntityStore；生产 Gateway 当前显式注入，但其他调用可产生隔离 store | UNI-04 待消解：收窄为注入式依赖，测试/独立工厂显式装配，再核对所有调用方 |
| TRACK-04 | execution_entities_query 将统一 incomplete 一律投影为 truncated，不能区分冲突、缺口或 downstream 失败 | UNI-06 待消解：兼容响应保守保留不完整原因，不能伪称都为容量截断 |

这两项来自本轮协议对照代码的静态核查，未修改运行实现；相关试点尚不可按新门禁标为完整通过。

## 模块合同与拔除行为矩阵

以下矩阵是代码模块的合同审核入口。`required`、`optional`、`observation` 和 `safety` 是能力类别；“统一机制”指共享实现，“统一契约”指只共享字段/语义，“独立状态”指领域 owner 必须保留的状态机。当前状态均为初查或待逐模块审核，不能从表格存在推导已通过。

| 代码模块 | 必需/可选/观察/安全能力 | 提供与依赖 | 缺失/断连/卸载默认行为 | 统一机制 | 独立权威状态 | UNI-01–08 | 证据/问题 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| composition | 必需装配；观察诊断 | 提供模块绑定；依赖各 Port | 依赖校验失败回滚；不自行 fallback | 统一 manifest/生命周期 | 装配配置 | pending | MC-01/04 |
| agent/loop | 必需 model/tool/context；观察 runtime | 提供 Loop；依赖宿主提交与能力 Port | 必需缺失拒绝运行；观察降级 | 统一 operation/observation | Loop/turn 状态 | pending | AR 台账 |
| agent/modules | wire 必需；观察/事件可选 | 提供 hostModules/sidecar；依赖领域 Port | 协议不兼容拒绝；断连按 unknown | 统一 Module Protocol v2 | 操作 ledger 属传输域 | pending | M17 |
| session | 必需 Transcript/提交；观察可选 | 提供 writer/read/project；依赖存储 | 保存失败传播；投影失败诊断 | 统一 receipt/实体追踪 | Transcript 与投影 | pending | MC-04 |
| context | 核心能力必需；压缩为可选 | 提供 ContextRuntime；依赖模型预算/消息 | 缺策略用声明基础策略；不建第二 Context owner | 统一实体/版本/观测 | Context revision | pending | MC-04/05 |
| model/router | 模型执行必需；metadata 观察 | 提供 ModelInvoker；依赖 provider/budget | 无 provider 拒绝；重试按 logical operation | 统一 attempt/trace | provider 调用/usage | pending | M11–13 |
| tool | 工具调用必需；扩展工具可选 | 提供 ToolPort；依赖 permission/execution | 安全能力缺失拒绝；工具结果未知 | 统一调度/取消/实体追踪 | tool call/result | pending | MC-01/03/05 |
| permission/interaction | permission 必需；交互按能力 | 提供决定/答复 Port；依赖宿主策略 | 无交互能力 deny/cancel；不得放行 | 统一请求关联/生命周期 | 规则/决定 | pending | M15 |
| sandbox | 隔离 profile 必需；provider 可替换 | 提供 session execution；依赖 host binding | 无安全能力阻止激活；不回退宿主 | 统一 lease/drain/实体追踪 | lease/provider 资源 | pilot pending | SEP/ENV |
| goal/plan-todo | 业务可选；观察可选 | 提供 domain Port；依赖 transcript/projection | 未启用不创建；卸载不改 Loop 终态 | 统一 entity/revision/投影来源 | goal/todo 状态 | pending | MC-02 |
| task/workflow | 各自可选；执行安全能力按定义 | 提供 task/workflow Port；依赖 execution/event store | 缺执行器拒绝；在途先排空 | 统一 operation/cancel/receipt | task/workflow 状态 | pending | MC-03 |
| cron/always-on | 应用可选；观察可选 | 提供控制/调度 Port；依赖 Gateway/session | 禁用不启动；停止先 drain | 统一 lease/operation/observation | schedule/run 状态 | pending | 待审 |
| extension/mcp/lsp | 扩展能力可选；安全能力按工具 | 提供贡献/服务器 Port；依赖 tool/execution | 无能力隐藏或拒绝；卸载撤销注册 | 统一 manifest/disposer/trace | extension/server 状态 | pending | 待审 |
| gateway/sdk | 交付必需；查询观察可选 | 提供 wire/SDK；依赖各 owner | capability 缺失明确 unsupported | 统一 schema/query/completeness | 连接/交付状态 | pending | TRACK |
| telemetry/observation | 观察可选 | 提供 sink/query；依赖 RuntimeRecord | sink 失败不改业务，报告 gap | 统一 RuntimeObservation | 不拥有业务状态 | pending | TRACK-01/02 |

### 场景矩阵

每个模块维护卡必须分别填写启动缺失、运行断连、主动卸载和替换四列。默认规则：观察失败不覆盖业务结果；增强能力回到声明基础行为；必需能力失败或拒绝调用；安全能力 fail closed；已绑定 provider 排空后释放，替换只影响新 scope。

### 通信与类型审核矩阵

| 交互 | 主语义 | 输入/修改权 | 顺序/失败 | 类型来源 |
| --- | --- | --- | --- | --- |
| host → provider Port | command | binding 只读，provider 修改自身资源 | command 收据；取消排空 | SessionExecutionProvider 类型 |
| module → hostModules | command/query | host 明确列出可修改范围 | Module Protocol v2 方法规则 | `src/agent/modules/protocol.ts` + schema |
| RuntimeObservation → sink | observation | 深复制，不写业务 owner | 有界序号，sink 失败隔离 | RuntimeRecord |
| session events → projection | event | owner 提交，projection 只读折叠 | 持久顺序；投影失败诊断 | SessionEventStore/Projection |
| SDK/CLI → Gateway | query/command | SDK 不传内部对象 | wire 校验与 unsupported | Gateway protocol + SDK types |

每项必须补充具体文件、符号和行范围；空白项保持 pending。

## 合同问题登记格式

发现重复机制或边界冲突时，新增记录必须包含：问题 ID、两端代码证据、实体和作用域、当前两个 owner、保留 owner、移除/迁移路径、兼容期、失败/取消影响、复验命令和关闭条件。不得只写“职责重叠”。同一问题继续使用已有 AR/MC/TRACK ID，禁止另建平行状态。

## 五项协议缺口的四场景维护门

以下场景是逐代码模块的强制维护字段；在没有 startup/runtime/unload/replacement 实现证据前保持 `pending`。

| 模块 | startup 缺失/失败 | runtime disconnect | active unload | replacement | 状态 |
| --- | --- | --- | --- | --- | --- |
| composition | 依赖/manifest 校验失败则回滚 | 保留已绑定 scope | 停止装配并释放 | 仅新 scope | pending |
| agent/loop | 必需 Port 缺失拒绝运行 | 在途按原语义结束 | stop accepting 后 drain | 旧 operation 保持绑定 | pending |
| agent/modules | v2 不兼容拒绝激活 | failed/result_unknown | drain 后 dispose | generation 隔离 | pending |
| session | writer 缺失阻止激活 | 提交失败传播 | 排空提交 | 新 session 可替换 | pending |
| context | Context owner 缺失阻止激活 | 请求来源保持可诊断 | 先完成 revision | 新 scope | pending |
| model/router | 无 provider 拒绝调用 | provider 结果按 attempt | 关闭 stream 后释放 | 旧 invocation 不热切换 | pending |
| tool | 安全能力缺失拒绝 | 工具结果未知 | 等待已启动调用 | 新调用使用新实现 | pending |
| permission/interaction | 无决定能力 deny | 等待/取消按 host 规则 | 不再接收请求 | 新 scope | pending |
| sandbox | 无隔离能力 fail closed | result_unknown 或安全失败 | lease drain/dispose | 新 scope 探测 | pending |
| goal/plan-todo | 未启用不创建 | 保留领域状态 | 不改 Loop 终态 | 新 scope | pending |
| task/workflow | 无执行器拒绝 | 已开始项排空 | 停止接单 | 新任务使用替代 | pending |
| cron/always-on | 禁用不启动 | 当前 run 按原语义 | stop/drain | 新 schedule | pending |
| extension/mcp/lsp | 能力缺失隐藏/拒绝 | 断连记录缺口 | 撤销注册并释放 | 新实例重新协商 | pending |
| gateway/sdk | capability 缺失返回 unsupported | 保留 wire 缺口 | 连接排空 | 新连接协商 | pending |
| telemetry/observation | sink 缺失业务继续 | 记录 gap | flush 后释放 | 新 sink 只影响新 scope | pending |


## 模块内与跨模块维护卡补充（规范接入，未验收）

统一规则见 [模块内与跨模块契约补全](module-entity-contract.zh.md#模块内与跨模块契约补全)。本节只增加维护与验收要求，不重置现有 AR/MC/SEP/TRACK 问题，不将原 pending 升级为通过。

两类卡共用 `moduleId + contractVersion + Port/方法` 定位；内部组件用该模块下的组件标识关联。卡片必须填写当前实现、规范要求、实现缺口、验收证据四栏。模块不因填表成为可插拔插件；不要求所有内部函数建立卡片。

### 模块内部维护卡模板

| 必填项 | 记录内容 |
| --- | --- |
| 入口与组件 | 公开入口、注册/装配点；内部有状态、资源、副作用或交接责任的组件及代码依据 |
| 状态与写入 | 字段、实体、唯一 owner、scope、revision、可写范围；候选/缓存/投影/outbox/权威事实分类 |
| 调用与并发 | 内部依赖方向、前后置条件、顺序、重入、并发粒度、异步返回的旧版本检查 |
| 资源与生命周期 | 父子资源树、创建/借用/释放者；ready、停止接单、排空、释放和回滚 |
| 提交与恢复 | 提交点、确认能力、保存后投影失败、部分成功、未知结果核对、重启恢复 |
| 机制复用 | UNI-01–08 逐项来源、缓存失效/保留、重复机制及迁移责任 |
| 对外承诺 | 对应交互卡；内部实现如何满足外部取消、提交、兼容及完整性保证 |
| 四栏状态 | 当前实现 / 规范要求 / 实现缺口 / 验收证据；未核实保持待核实 |

### 跨模块交互卡模板

| 必填项 | 记录内容 |
| --- | --- |
| 两端与能力 | 调用方、提供方、Port/方法、契约版本、绑定 scope/generation、必需/可选能力 |
| 数据与语义 | 输入/输出及其类型 owner、command/query/event/observation 或扩展点语义、合法修改范围 |
| 身份与顺序 | operation/parent/attempt/request 映射；revision、水位、因果及顺序保证 |
| 确认与失败 | 收据确认范围、部分成功、未知结果、错误映射及保存后投影失败责任 |
| 取消与重试 | deadline 传递、取消发起/接收方、排空确认、重试 owner、幂等范围及保留期限 |
| 生命周期 | 启动缺失、初始化回滚、运行断连、卸载和替换；迟到结果与旧绑定处理 |
| 兼容与读取 | schema/SDK 映射、版本协商、迁移、完整性及缺口传播 |
| 四栏状态 | 当前实现 / 规范要求 / 实现缺口 / 验收证据；关联双方内部卡 |

两端承诺不一致时沿用对应现有问题 ID 记录双方证据、保留 owner、修复责任及关闭条件；只有确属新问题才按现有台账编号规则追加。adapter 不得通过隐藏调度、重试、存储或补偿掩盖冲突。

### 全模块契约适用性矩阵

每格“适用”表示需要核实，不表示通过；“条件适用”必须在维护卡说明实际能力与适用条件。所有行接入状态均为待核实。分类缩写只用于本表，不新增协议或问题编号。

A=身份装配，L=生命周期，M=方法语义，C=状态提交，V=类型版本，P=持久重放，R=请求重建，Q=实体追踪查询。

| 既有模块 | 适用合同 | 条件适用或不适用说明 | 接入状态 |
| --- | --- | --- | --- |
| composition | A/L/M/C/V/Q | P：若保存装配快照；R：绑定来源关联，不负责请求内容保存 | 待核实 |
| agent/loop、runtime | A/L/M/C/V/R/Q | P：运行快照恢复，不替代宿主持久 owner | 待核实 |
| agent/modules | A/L/M/C/V/R/Q | P：仅协议恢复/去重状态，不拥有领域历史 | 待核实 |
| session | A/L/M/C/V/P/R/Q | R：提供持久输入来源，不拥有 provider 转换 | 待核实 |
| context | A/L/M/C/V/P/R/Q | P：按其策略/快照能力；工作 Context owner 仍遵循 runtime 合同 | 待核实 |
| model | A/L/M/C/V/R/Q | P：调用日志及其恢复能力 | 待核实 |
| router | A/L/M/C/V/R/Q | P：若保存路由状态；不保存第二份模型历史 | 待核实 |
| tool | A/L/M/C/V/R/Q | P：工具状态恢复按实际工具声明；R：结果到模型输入的来源 | 待核实 |
| sandbox | A/L/M/C/V/Q | P：执行环境恢复/删除；R：仅执行来源关联 | 待核实 |
| permission | A/L/M/C/V/Q | P：持久规则/决定；R：若决定改变模型输入则关联变换 | 待核实 |
| interaction | A/L/M/C/V/Q | P：等待/答复恢复；R：答复作为模型输入时适用 | 待核实 |
| goal | A/L/M/C/V/P/Q | R：目标注入模型输入时适用 | 待核实 |
| plan-todo | A/L/M/C/V/P/Q | R：计划投影进入请求时适用 | 待核实 |
| task | A/L/M/C/V/P/Q | R：任务结果进入模型时适用 | 待核实 |
| workflow | A/L/M/C/V/P/Q | R：节点输入输出影响请求时适用 | 待核实 |
| sop | A/L/M/C/V/P/Q | R：SOP 上下文进入请求时适用 | 待核实 |
| cron | A/L/M/C/V/P/Q | R：仅触发输入来源，不拥有模型调用历史 | 待核实 |
| always-on | A/L/M/C/V/P/Q | R：仅调度/续接输入来源 | 待核实 |
| extension | A/L/M/C/V/Q | P/R：按贡献能力声明，卸载不删除已提交历史 | 待核实 |
| mcp | A/L/M/C/V/Q | P：服务器恢复能力；R：工具描述和结果来源 | 待核实 |
| lsp | A/L/M/C/V/Q | P：若有持久状态；R：诊断进入模型时适用 | 待核实 |
| gateway | A/L/M/C/V/P/Q | P：交付/恢复状态；R：输入接纳与请求关联，不改写请求 | 待核实 |
| packages/sdk | A/L/M/V/Q | C：消费收据；P/R：提供相应查询时适用，不拥有业务提交 | 待核实 |
| cli/*Bundle | A/L/M/C/V/Q | P/R：按所装配能力接线，不复制领域算法 | 待核实 |
| adapters / web | A/L/M/C/V/Q | P：交付缓存；R：输入与展示来源，不作为业务历史权威 | 待核实 |
| telemetry / agent/runtime/observation | A/L/M/V/Q | C：观察副本不提交业务；P/R：持久 sink/重建查询启用时适用 | 待核实 |
| pilot / storage / lifecycle / network / status / runtime | A/L/M/V | C/P/R/Q：须逐公开入口核实，不据支持目录推断领域 owner | 待核实 |

### 双层场景验收矩阵

以下为未来实现验收要求；本次文档修改不运行这些代码场景，也不继承历史 PASS。每行必须同时给出内部卡与交互卡证据。

| 场景 | 模块内判定条件 | 跨模块判定条件 |
| --- | --- | --- |
| 正常执行 | 合法状态转换，唯一写入 owner | 身份、输入输出及确认范围一致 |
| 启动缺失 | 必需依赖缺失不 ready；可选依赖按声明降级 | 能力协商明确拒绝或报告 unsupported |
| 初始化失败 | 已注册资源逆依赖回滚，主错误不被清理错误覆盖 | 不公布半初始化实例，报告回滚结果 |
| 取消 | 停止接单并等待已启动操作，重复取消幂等 | 取消发起与实际排空确认分开 |
| 断连 | 保留操作绑定和已知事实，不推断副作用未发生 | 核对原 operation，迟到响应不污染新 scope |
| 部分提交 | 分别保留成功、失败、未知子项和收据 | 无隐含原子事务；补偿由指定领域 owner 发起 |
| 结果未知 | 不伪造成功或重做副作用 | 原提交 owner 核对，重试责任唯一 |
| 保存后投影失败 | 收据保留，仅恢复投影 | 不重复业务保存，不把查询变成修复命令 |
| 主动卸载 | 先停接单、撤销注册，保留在途资源到排空 | 消费方明确失去能力，禁止未声明 fallback |
| 替换 | 旧实例排空、新实例独立 ready | 新 scope 使用新绑定，旧 operation 不热切换 |
| 重启恢复 | 迁移校验、缓存失效、恢复身份映射 | 缺历史报告不完整，未来格式拒绝，fork 不共享活动资源 |
| 查询/重放 | 无业务写入；缺口、冲突、缓存来源可判定 | 重复页去重，版本/水位有效，兼容映射保留原因 |

### 本次文档核对发现的实现边界

- Manifest/lifecycle 描述尚未进入现有 Module Protocol schema；统一契约中已改为目标要求。
- 通用实体查询当前为内存试点，持久历史与分页仍待实现；延续 TRACK-01，不以目标查询字段宣称已支持。
- 一致性检查脚本尚不存在；文档只规定后续检查内容，不提供虚假的已运行证据。
- 本节表格和三条规范示例不关闭 MC-01/02/03/05、TRACK-01/02/03/04 或 SEP 的待验收项；以既有台账后续实际证据为准。

<a id="contract-gap-ledger"></a>
## 六类契约缺口登记（2026-10-16，文档补充）

规范正文仅维护在[模块内与跨模块契约补充](module-entity-contract.zh.md#contract-gaps)。下列 CG ID 是新增契约的验收索引，不是同一实现问题的第二套状态；MC/TRACK/SEP/AR 仍在原位置维护，关闭必须引用原问题证据。本轮只补文档，所有新增行为均未通过本轮运行验收。

| 索引 | 涉及模块与已有入口 | 模块内缺口 / 跨模块缺口 | 关联原问题 | 验收与关闭条件 | 当前状态 |
| --- | --- | --- | --- | --- | --- |
| CG-01 A2A | agent/sub、agent/modules、gateway；SubagentProvider、Module Protocol v2；未定位 A2A 入口 | adapter 连接/映射 owner / 远端 context/task、状态和产物转换及能力协商 | 复用 M17 传输边界审核；不把 A2A 当现有 sidecar 能力 | 正常、多 task、等待输入、断连未知、取消不支持及卸载分别验证；远端终态与本地提交不混淆 | 规范要求已补；A2A 待实现、待验收 |
| CG-02 挂起恢复 | interaction、permission、agent/session、session、gateway/SDK；PermissionDecisionPort、现有交互和 session resume | 等待生命周期与接受/消费区分 / 答复路由、取消竞争、持久恢复能力 | 原 M15/M21、SEP-08 排空边界；具体缺陷仍归原台账 | 重复/冲突/到期答复、父子路由、取消竞争及重启场景通过；不恢复旧 Promise，不重放 unknown | 已有交互与会话恢复；统一等待合同待实现、待验收 |
| CG-03 可组合执行 | agent/sub、task、workflow、composition；SubagentProvider、BackgroundTaskPort、WorkflowExecutionAdapter | 执行/委派/保存/handle 分工 / 最小远程视图、预算归属和父子交接 | MC-01 调度重复、MC-03 具体类泄露、MC-05 可变状态；SEP-08 释放 | 各 provider 通过共同核心场景；并发排空、上下文隔离、usage 不重复、内部依赖不进入 wire | 已有 provider；组合扩展待实现，现有符合性待验收 |
| CG-04 消息投影 | model、agent、session、gateway、SDK/渠道；CanonicalMessage、AgentEvent、GatewayAgentEventProjector | assembler/projector 职责与块状态 / 流、快照、持久结果和媒体引用衔接 | TRACK-01/02 历史与业务覆盖、TRACK-04 缺口传播；不将实体观测当消息事实源 | 正常投影校对；重复/乱序/缺口可见；快照衔接和媒体降级验证；Transcript 不被投影反写 | 已有类型与投影；新增规则符合性待验收，缺失能力待实现 |
| CG-05 Memory | context/memory、context、agent/runtime、宿主装配；MemoryResolver.retrieve/captureTurn、ContextRuntime | 检索/写回/后台任务及关闭 / 注入时机、来源、确认等级和后端替换 | MC-04 Context 边界、TRACK-02 实体接入 | 迟到候选、重复捕获、写回失败、关闭和不支持能力验证；建议性 capture 不改 turn 结果 | 已有检索捕获；生命周期扩展待实现、待验收 |
| CG-06 一致性验收 | 所有公开 Port、调用方、adapter、composition；UNI-01–UNI-08 与方法维护表 | 内部状态/资源行为证明 / 两端及生产装配共同场景 | 引用所有适用原 MC/TRACK/SEP/AR，不重复登记缺陷 | 核心场景与四种边界均有证据；可选能力明确拒绝；原问题关闭并复验受影响边 | 验收合同已补；行为认证待实施、待验收 |

### 后续证据填写与状态门禁

每项验收附：实现及 contract 版本、实际装配入口、模块内状态/提交/释放证据、跨模块调用双方、共同场景编号或名称、验证环境、结果及限制。进程内、跨进程、真实 provider 和重启恢复分别声明；不得由 mock、类型检查、目录覆盖或历史测试自动推导通过。

六类契约均执行正文的共同场景表，并逐项说明启动缺失、断连、主动卸载和替换的行为。现有接口记录为“已有实现”只证明入口存在；“待实现”在代码及装配证据齐全后才可变更，“待验收”在适用行为证据和关联问题关闭后才可变更。本次文档链接、术语和 diff 检查不构成上述行为证据，不改变原台账状态。

## 文档契约缺口补充（2026-10-16，仅文档）

本轮完善[通用合同](module-entity-contract.zh.md)并新增[ACP 接入合同](acp-integration-contract.zh.md)。以下为未来实施/核验项，不修改既有 MC/TRACK/SEP/AR 状态，不继承历史测试 PASS。

| ID | 合同补充与实现边界 | 状态 |
| --- | --- | --- |
| CONTRACT-01 | moduleManifest/moduleLifecycle/moduleLifecycleState 尚未进入 schema；旧文档改为目标要求 | 待实现 |
| CONTRACT-02 | check-module-contract-consistency.mjs 不存在；类型/校验/SDK/UI 闭环仅为目标合同 | 待实现 |
| CONTRACT-03 | 模块内维护卡、跨模块调用卡、重入/排空/部分成功责任 | 合同已补；逐模块待核验 |
| CONTRACT-04 | 插件兼容窗口、状态迁移、冻结旧插件验收与生效回执 | 合同已补；实现待核验 |
| CONTRACT-05 | 渠道注册、能力与交付确认；Memory Provider 初始化/关闭/恢复 | 合同已补；现有 Port 仅部分覆盖 |
| CONTRACT-06 | ACP v1 方法/事件/权限/MCP 与 Gateway 映射 | 目标契约；adapter 和编辑器验收未实现 |

所有验收场景是后续实施清单，本轮仅检查文档差异与链接，不运行代码测试、不证明真实模型或部署表现。


<a id="review-evidence-locations"></a>

## 审查记录位置与并行启动门禁

2026-10-16 本 checkout 文档核对：`rg --files docs` 及 Git 跟踪路径中未找到旧 `docs/architecture/agent-runtime-review/` 的 README、PARALLEL、ledger、issues 或分片记录；未找到迁移后的逐行覆盖文件。这里只陈述当前不可定位，不推断历史记录不存在或问题已关闭，不自动恢复已删除资料。

| 记录种类 | 当前可用位置 | 证据状态 |
| --- | --- | --- |
| 全局职责、MC/TRACK/SEP/CG/CONTRACT 问题摘要 | 本文各问题表 | 可读；摘要不替代原始逐行证据 |
| Runtime 模块/交接验收与内部卡 | [迁移方案](agent-runtime-migration.zh.md)、[内部维护卡](agent-runtime-internals.zh.md) | 可读；M01–M21/X01–X15 不等于逐行覆盖 |
| 历史 runtime 验证说明 | [历史证据](agent-runtime-evidence.zh.md) | 仅供追溯；不继承为本轮 PASS |
| 文件/类/函数/行范围覆盖原始台账 | 未定位；旧路径 `agent-runtime-review/ledger.json` | unavailable；覆盖比例未知 |
| AR 原始问题与分片证据 | 未定位；旧路径 `agent-runtime-review/issues.json` 及 shards | unavailable；不得推断已闭环 |
| 并行文件归属、公共文件修改权及分片状态 | 未定位；旧路径 `agent-runtime-review/PARALLEL.md` | unavailable；旧分工不可直接复用 |

重新并行前，协调者必须在此登记实际可访问的覆盖、问题和分工文件路径，以及对应 checkout、基线、修改清单和负责人。恢复原记录须保留 ID/历史；若无法恢复，明确建立新一轮未审基线并保留旧证据缺口，不能据此关闭旧 AR 问题。一个文件仅一个修改负责人，跨模块边由双方审核并指定裁决 owner；共享文件改动后重审受影响覆盖。路径尚未确认时可只读定位问题，但不得宣称覆盖齐全或并行验收通过。

<a id="document-decisions"></a>

## 文档裁决记录

条款权威入口统一见[合同索引](module-entity-contract.zh.md#条款主题与唯一权威入口)。本表只维护文档冲突；原实现问题继续引用既有 ID。

| ID | 两端条款 / 主题 | 版本与范围 | 裁决与理由 | 负责角色 / 影响与关闭条件 | 状态 |
| --- | --- | --- | --- | --- | --- |
| DOC-01 | 通用合同“类型与 schema 合同”与“类型权威与一致性闭环” | v2；领域、Gateway、SDK、ACP | v2 schema 只负责其 wire；Gateway 独有 wire 与 ACP 分别依各自协议。前文宽泛表述不能授权把所有 payload 塞入 v2 | 本轮文档维护者澄清；索引及原段落同步。类型实现一致性仍待逐模块验证 | 文档澄清完成，非实现验收 |
| DOC-02 | 通用合同多版维护模板与本文“模块内部维护卡模板 / 跨模块交互卡模板” | 本轮及后续模块审查 | 本文两模板是执行入口，其他为参考；适用领域规则通过链接引用 | 本轮文档维护者；索引指定入口，不创建第二套审核状态 | 文档归口完成 |
| DOC-03 | 本文旧 agent-runtime-review 存在性陈述与当前路径核对 | 当前 checkout；旧逐行/AR/并行证据 | 删除“仍保留”断言，登记 unavailable，不继承 PASS | 后续审查协调者提供可访问原记录或新轮基线，并保留旧缺口 | 路径声明已修正；证据缺口 open |
