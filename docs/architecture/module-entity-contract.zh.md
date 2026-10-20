# 模块、实体与 SDK 接入协议（实现试点与目标契约）

状态：部分实现；模块内与跨模块契约补充于 2026-10-16。下文历史试点证据不因规范补充而升级，不代表全模块迁移完成。

全局职责与问题台账见 [模块审核台账](module-responsibilities-review.zh.md)。本协议补充现有 [runtime 契约](agent-runtime-contract.zh.md)，不替代 Module Protocol v2，不更改 AgentEvent、Transcript 提交或完成事件顺序。


## 条款主题与唯一权威入口

本索引指定每个主题的规范正文；不按章节位置、追加日期或版本标题自动覆盖规则。历史试点、方法清单、维护卡和贯穿示例用于说明或收集证据，不构成另一套规范。目标合同不等于现有 wire 或实现能力；已发布协议继续按版本协商执行。

| 条款主题 | 唯一权威入口 | 其他章节的用途与边界 |
| --- | --- | --- |
| 状态所有权、Context/Transcript/Request、执行身份、提交与完成 | [Runtime 架构契约](agent-runtime-contract.zh.md) | 本文只作领域接入补充，不改变 owner 或完成顺序 |
| unit 阶段、effects、排序及控制决定 | [生命周期 unit 协议](lifecycle-units.zh.md) | Loop 插件的具体阶段另按插件协议，不新增调度 owner |
| Loop 插件 API 与默认策略 | [Loop 插件协议](agent-loop-plugins.zh.md) | 安装生效不代替阶段规则 |
| manifest、能力与依赖 | [模块声明](#authority-manifest) | “五项协议缺口”中的 manifest 是扩展目标，不是现有 schema 证明 |
| 方法主语义、顺序、短路、异常与取消 | [通信类型与扩展点语义](#authority-communication) | 方法表是适用性登记；模块内/跨模块补充用于细化前后置条件 |
| 缺失、断连、卸载、替换及资源排空 | [缺失、断连、拔除与替换](#authority-replacement) | 全局四场景矩阵是每模块证据，不自行改变默认规则 |
| 禁止重复 store/registry/retry/history | [UNI-01–08](#authority-reuse) | 各维护卡引用门禁，不复制判定规则 |
| 实体查询权限、持久性、分页与完整性 | [实体查询合同](#authority-entity-query) | v0.2 与试点章节是历史实现边界，不将 truncated 当通用缺口语义 |
| 持久事件迁移与重放 | [持久事件、迁移与重放](#authority-persistence) | 恢复不得重放外部副作用 |
| 模型请求来源与重建 | [模型请求可重建](#authority-request-reconstruction) | 普通关联日志不证明精确重建 |
| 类型来源与 wire 映射 | [类型权威与一致性闭环](#authority-types) | 较早“类型与 schema”章节按此划定范围：v2 schema 仅拥有其 wire，Gateway/ACP 各有协议来源 |
| A2A / 挂起恢复 / Agent 组合 | [A2A](#authority-a2a)、[挂起恢复](#authority-suspension)、[Agent 组合](#authority-agent-composition)（分别对应独立主题） | 外部框架只作参考，不产生 PilotDeck 能力声明 |
| 消息与事件投影 | [消息与事件投影契约](#authority-projection) | SDK/UI/adapter 不反向提交事实 |
| Memory provider | [Memory 生命周期](#authority-memory) | 后文“渠道与 Memory”中的 Memory 段落仅作应用说明；不得升级 capture 为必需 turn 提交 |
| 插件安装、启用与实际生效回执 | [插件兼容与生效合同](#authority-activation) | 管理回执不等于业务提交收据 |
| 渠道注册与投递 | [渠道领域合同](#authority-channels)（仅渠道段落） | Memory 部分引用前述唯一入口 |
| 扩展贡献、输入、插件状态、会话分支、展示、资源发现 | [扩展、输入与会话恢复契约](extension-session-contract.zh.md)第 2–7 节，各自负责对应主题 | 通用合同中的模板只引用专项规则 |
| ACP 映射 | [ACP 接入契约](acp-integration-contract.zh.md) | 与 A2A 分开；目标合同不证明 ACP 已接入 |
| 契约一致性验收 | [契约一致性验收契约](#authority-conformance) | 用例表是证据索引，不可降低验收要求 |
| 模块职责、内部卡、跨模块边卡与问题状态 | [全局职责台账](module-responsibilities-review.zh.md) | 本文多版模板为参考；执行时统一填台账“模块内部维护卡模板 / 跨模块交互卡模板” |
| Module Protocol v2 现行 wire | [通信约定](../pilotdeck-module-communication-sop.zh.md)与 [schema](../pilotdeck-module-protocol-v2.schema.json)（语义/结构分别负责） | 不把目标 manifest/lifecycle 自动视为已发布字段 |

### 冲突登记与裁决

冲突统一登记在[全局台账的文档裁决记录](module-responsibilities-review.zh.md#document-decisions)。每项包含两端条款链接、冲突主题、适用版本/scope、拟保留入口、裁决人或负责角色、结论及理由、受影响模块/测试、关闭证据。重复摘要引用该记录，不新建平行问题。

同义重复由文档维护者改为引用；涉及行为变化或不兼容的冲突，在裁决前保持 pending，相关审核不能判 PASS，也不得擅自改变当前公开行为。裁决须同步权威入口和冲突处，记录适用版本，并重审受影响调用双方；新协议版本或较晚日期本身不是裁决依据。已确认的文档范围澄清见 DOC-01；实现是否符合仍单独验收。

## 1. 通用约定

模块以代码中的公开 Port、注册与装配边界识别；目录和 M01–M21 审查单元不直接等同可插拔模块。每个模块维护：owner、scope、触发阶段、输入与能力、可修改状态、提交边界、取消/重试、观测字段、内部组件、依赖和验收证据。

每个实体的每类权威状态必须有唯一 owner。共同记录信封不意味着所有实体共用一个状态机：版本化状态、执行操作、资源 lease、队列交付、派生投影分别定义转换。跨模块通过公开 Port 传命令/查询，通过观测通道传诊断；观测不能充当命令或提交收据。

目标通用字段：schemaVersion、eventId、producerId/producerSequence、entityId/entityKind、owner/scope、operationId/parentOperationId/attempt、原因、来源、revision 或领域状态转换。业务 session/turn/run、trace/span 仅在实际存在时携带，不伪造。相同逻辑操作重试保留 operationId，新传输请求另分 requestId。试点字段子集见下文，未实现的通用字段不能视为已支持。

## 2. Session Execution Provider 模块契约

实际边界为 `src/sandbox/SessionExecutionProvider.ts`，描述与入口验证为 `SessionExecutionModule.ts`。保留 contractVersion 1、现有 registry、Host 和 Lease，不增加平行注册中心。

| 组件 | 权威职责 | 不拥有 |
| --- | --- | --- |
| SessionExecutionProviderHost | 配置选择、现有 provider 绑定、未来 lease 的替换 | provider 内部 OS 执行 |
| SessionExecutionLease | session handle 获取与释放门禁 | 工具调度、权限判断 |
| Provider / nsjail | 创建执行环境、停止、释放及内部资源 | Transcript、Context、Turn 最终结果 |
| ExecutionWorldBundle | 文件/进程能力及其资源排空 | SDK 请求授权、会话结算 |
| SessionExecutionTracking | 有界的进程内观测副本 | 业务状态、持久提交、失败恢复决策 |
| Gateway / SDK adapter | 能力协商、只读查询和 wire 校验 | 创建/替换 provider、暴露宿主目录 |

必需方法 probe/createSession/dispose；forkSession/deleteSessionStorage 是可选能力。不因缺少可选方法而模拟成功。配置替换只影响未来 lease，既有绑定不得热换。probe readiness 与实际隔离能力仍以 provider 报告为准；本地文件测试不代表沙盒隔离。

## 3. 实体试点与已实现范围

`SessionExecutionTracking` 在 createLocalGateway 装配 provider 时接入，不修改调用者 options 对象。无 session execution provider 时不公布查询能力。

第一轮只追踪执行环境实例：每次 createSession 分配 entityId；sessionKey/generation/providerId 标识宿主绑定。每次 create/stop/dispose 调用有独立 operationId；started 与确认或未知共用 operationId；并发重复 dispose 共享一个 Promise 和同一记录。producerSequence 是本进程顺序，不是跨进程全局顺序。事件没有原始目录、文件内容或异常文本。

成功返回记 confirmed，表示 provider 方法确认，不保证 fsync、历史持久化或消息保存。拒绝记 result_unknown 并原样抛出业务异常，因为旧 provider 的 Error 不足以判断是否已发生副作用；这是观测分类，不改变 runtime 的业务 result_unknown 状态。

默认总缓冲 1024 条。溢出丢弃最早条目，查询保守报告 truncated；未溢出也只报告 process_local，绝不报告完整历史。查询返回副本。重启丢失记录、fork/delete/provider 全局 dispose、文件变化、真实子进程内事件目前不在试点覆盖中。

## 4. SDK 接入目标（待实现）

当前只有 Gateway/runtime 的进程内实体查询试点；`experimentalExecutionEntities` 尚未有 SDK 源文件或公共导出，不能作为现有 API 使用。未来 SDK 接入需先通过既有 hello 的 capabilities 协商 `execution_entities_query`，再调用同名 Gateway 方法 `{sessionKey}`，并校验 schemaVersion、durability、completeness、记录身份、操作/阶段及请求 session 一致性。旧端缺能力直接报不支持，不推断空历史。

正常业务继续通过 SDK submit turn 进入既有工具/权限链。此查询不提供 SDK 选 provider、执行文件写入、恢复文件或内部 handle 的能力。当前查询覆盖 Gateway 当前进程缓冲，不提供历史持久化 SLA。WebSocket 沿用已有 Gateway 认证，未增加授权机制。

## 5. 验收与开发反馈

| 编号 | 要求 | 本轮状态 |
| --- | --- | --- |
| SEP-01 | 现有 Port 兼容、模块身份/版本/必需方法验证 | 已实现；类型检查及试点测试 |
| SEP-02 | 同实例身份、独立操作、重复 dispose 不重复执行 | 本地测试通过 |
| SEP-03 | 未知结果不盲目重试、不覆盖原异常 | 注入失败测试通过 |
| SEP-04 | 副本隔离、有界记录、缺口与非持久语义 | 测试通过 |
| SEP-05 | Gateway/runtime 能力协商、真实 WebSocket 查询 | Gateway 方法提供者为测试装配；SDK 公共导出待实现，不能宣称 SDK 验收通过 |
| SEP-06 | createLocalGateway 实际装配后的完整 SDK 提交工具链 | 待验收；不能以 SEP-05 替代 |
| SEP-07 | 本地和真实 Linux/nsjail 同契约验证 | 本地 FsPort 实测；真实 nsjail 阻塞，待主机/rootfs |
| SEP-08 | 全生命周期：fork/delete、创建中取消/排空、provider shutdown | 创建中 release 排空已修复并测试；其余待实现/审核 |
| SEP-09 | Write 权限、文件变化、快照、结果消息及提交收据因果关联 | 待实现；本轮仅环境生命周期 |
| SEP-10 | 跨 sidecar 的 parent/attempt/trace 关联和日志失败隔离 | 待实现；不继承旧证据 |

证据入口：`tests/tool/session-execution-entities.spec.ts`。这是实际 Node FsPort 写入、实际 WebSocket 与 SDK adapter 的集成测试；provider 生命周期采用测试装配，无真实模型、真实 nsjail 或完整 SDK turn 证明。

开发反馈：旧 provider 方法返回 void/Error，不能由日志推断持久确认；因此第一轮只声明方法确认和保守未知。下一轮先明确 operation-bound effect 结果与 lease 排空，再增加文件实体关联，不扩大为统一数据库或统一执行器。

验收通过要求上述适用项全部有最终代码证据；当前状态为部分实现，不可宣布完成。

## v0.2：统一实体追踪管线（2026-10-16）

本节替代 v0.1 的模块私有缓冲设计。`RuntimeEntityStore` 位于既有 runtime observation 模块，实现 `RuntimeObservationSink`；接收标准 RuntimeRecord，以 data.entityChange 表达开放的实体类型、ID、owner、scope、action、phase，以及可选 reason/revision/receiptId/related。实体状态机和提交仍由领域 owner 管理。

SessionExecutionTracking 现在仅为 provider 适配器，复用 RuntimeObservation 的 producer/sequence、trace/span、异常隔离；有当前异步作用域时保留 trace 和 parent operation。无独立日志格式或记录数组。createLocalGateway 创建共享实体 store，Session Execution 是首个真实接入源。其他实体可以使用同一 envelope；Context/Permission 测试样例不代表这些业务模块已自动迁移。

Gateway/runtime 试点提供 `entities_query`；`experimentalEntities(transport).query({sessionId, entityType?, entityId?, operationId?})` 仅是未来 SDK 目标，当前没有对应 SDK 源文件或公共导出。实现后应返回标准 RuntimeRecords、reasons、durability=memory、process_local/incomplete；旧 `execution_entities_query` 保留为同一 store 的兼容投影，不维护第二份事实。未接入的实体查不到记录不代表实体不存在。

统一 store 有界复制、重复记录去重、身份/序号冲突标记、序号缺口识别；乱序补齐后可恢复 process_local，但不宣称历史完整。丢弃和冲突保守影响共享 store 的完整性。可注入现有 JsonlRuntimeTraceSink，并隔离 downstream emit/flush 失败；JSONL 使用原 RuntimeRecord 格式。

范围限制：Gateway 默认仍是进程内查询，未自动为 session 生命周期伪造 turnId 或启用落盘。已有 TraceStore 查询侧含模型重建专用判定，尚未扩展成通用实体历史查询；持久历史、跨进程汇聚及全部领域自动接入仍待后续。不能据 JSONL 格式复用测试宣称生产历史追踪已完成。

验证：通用类型共存、嵌套副本隔离基础、去重、乱序/缺口、sink 失败隔离、真实 SDK/WebSocket 通用查询、原查询兼容和现有 JSONL sink 格式复用。具体最终测试结果见全局台账。

<a id="authority-reuse"></a>

## 统一机制复用审核门禁（UNI-01–UNI-08）

本节适用于试点及后续逐模块审核；是验收要求，不表示现有模块均已满足。单模块审核必须登记重复/冲突，相关两端审核后统一消解；存在未关闭的适用问题时，不得将该模块或全局标为验收通过。

“第二套”的判定是同一职责、同一实体范围存在独立权威状态或重复算法，不按类名、文件数量或服务进程数量判定。每个领域保留自己的状态机、必要私有状态和持久化 owner；不要求所有业务状态搬到追踪系统。

| 门禁 | 必须检查的实现证据 | 不通过的情形 |
| --- | --- | --- |
| UNI-01 机制归属 | 列出本模块使用的追踪、提交、调度、权限、重试、生命周期与查询机制，各自的现有 owner/Port/装配点 | 本模块自行接管另一模块的相同职责；仅列接口、不核对调用 |
| UNI-02 统一追踪 | 追踪适配器仅映射领域事实，经 RuntimeObservation/RuntimeObservationSink 接入共享记录链；列出所有 emit、写文件和缓冲创建点 | 另建模块私有事实数组、日志格式、事件 ID/序号生成器或独立查询数据库作为同类历史来源 |
| UNI-03 单一写入与提交 | 每类状态字段/副作用列出全部写入点、唯一 owner、命令端口和收据来源 | adapter/observer/SDK 重复保存、重新执行副作用、从日志生成提交成功事实 |
| UNI-04 装配与实例 | 核对 production factory、生命周期与注入路径；共享能力由对应 scope 的 composition root 提供 | 每个模块隐藏 new 一个 store/registry/scheduler，表面使用相同类却形成相互隔离的第二套 |
| UNI-05 身份与因果 | 既有事件跨进程转发保留 eventId/producer/sequence；新子操作关联父操作，重试保留逻辑身份和 attempt | 转发时重新编号、用局部 ID 冒充已有业务 ID、双层重试或双层终态提交 |
| UNI-06 查询与兼容 | SDK/CLI 和旧接口读取同一来源，兼容层只做映射；完整性与缺口沿统一查询结果传播 | 兼容接口另写一份历史、缓存冒充权威、模块各自推断“完整” |
| UNI-07 合理本地状态 | 对缓存、投影、outbox、传输缓冲逐项登记来源、作用域、保留/失效、重放去重、缺口与释放规则 | 本地副本可独立修改权威状态，或断连后成为另一历史权威 |
| UNI-08 行为证明 | 注入同一 sink 查询两个不同实体来源；核对记录/副作用不重复、失败隔离、查询同源及释放边界 | 只有 mock 接口测试、目录覆盖或名称一致，未证明实际接线；未接入模块冒充通过 |

### 允许的内部状态与不允许的重复系统

- 允许领域 owner 管理 Context revision、权限规则、工具调用状态、lease 或业务提交账本；追踪保存这些事实的引用/副本，不能替代 owner。
- 允许模块维护执行中 Promise、资源句柄和领域缓存。可重建投影必须注明上游事实与失效规则，不能反向写入另一个 owner。
- 允许跨进程使用有界传输缓冲/outbox，但沿用统一记录信封及身份，不成为第二套终态或完整性判断。不同进程可有自己的 producer；同一事件转发不得变成新事件。
- 允许公共机制有多个 scope 实例，但必须在装配表明确作用域、生命周期和查询路由。统一系统不等于一个全局单例。
- 测试和独立使用可在显式 composition root 创建内存 sink；生产模块不能通过隐式默认值悄悄创建独立 store。能力不足应扩展既有公共 Port，未迁移项登记缺口，不为过验收另建临时权威系统。

### 逐模块必填复用表

| 机制/实体及 scope | 权威 owner | 复用 Port 与实现 | 创建/注入点 | 本地字段及写入点 | 本地状态类别及来源 | 查询/兼容来源 | 适用 UNI 项 | 证据与问题 ID |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 每个机制分别填写，不能只填模块名称 | 明确到实现 | 公共入口 | production 与测试分别填 | 文件/符号/行 | 权威/投影/缓存/传输缓冲 | 唯一来源 | pass/fail/pending/N/A | N/A 须说明原因 |

审核顺序：追溯注册与 production 装配 → 列全状态字段和写入/提交/调度点 → 与公共机制及其他 owner 比对 → 检查所有调用分支 → 执行相关正反例。代码搜索只用于定位，不能据关键词缺失自动标通过。每条冲突记录两端证据、保留的 owner、迁移和兼容方式、重复路径移除证据及复验；改动后重审受影响行和两端接口。AR 问题沿用原记录并在全局台账引用，不另建同一问题的平行状态。

## v0.3 插件合同：依赖、通信、拔除与类型

本节是后续模块审核和接入的统一合同。它补充 Module Protocol v2 的业务方法和 wire 信封，不创建 v3，也不把 DSH 的动态插件树或 AgentScope 的可变 middleware state 直接引入 PilotDeck。

<a id="authority-manifest"></a>

### 模块声明

每个可替换模块必须提交一份 manifest 或等价的装配记录。字段含义固定如下：

| 字段 | 要求 |
| --- | --- |
| `moduleId` | 稳定的领域模块标识；同一模块的实现不得用厂商名替代领域身份 |
| `contract` / `contractVersion` | 领域契约和版本；与配置 schema、wire protocol version 分开记录 |
| `implementationId` | 本次选中的实现；只用于装配和观测，不能成为业务分支依据 |
| `scope` / `instancePolicy` | project、session、turn、operation 或 process；是否允许单例、并行实例及实例绑定 |
| `provides` / `requires` | 提供和依赖的 Port、方法及能力版本；依赖方向必须无环 |
| `requiredCapabilities` / `optionalCapabilities` | 缺失时分别阻止激活/拒绝调用，或按默认行为矩阵降级 |
| `safetyCapabilities` / `alternatives` | 安全边界能力及可替换实现；安全能力不得静默回退到宿主执行 |
| `owner` / `state` | 实体、权威字段、revision、持久化 owner、投影/缓存来源 |
| `lifecycle` | activate、ready、stop-accepting、drain、dispose 及初始化回滚 |
| `observation` | RuntimeRecord 接入点、producer、实体类型、查询范围和缺口语义 |

装配器必须先校验 manifest，再创建实例；缺少必需依赖、能力冲突、重复 owner、循环依赖或版本不兼容时失败并回滚已经完成的注册。manifest 不是授权文件，模型输入和 SDK 参数不能覆盖 host 绑定。

<a id="authority-communication"></a>

### 通信类型与扩展点语义

Port 或事件必须标注一种主语义；adapter 只能做序列化、传输和错误映射：

| 语义 | 是否修改权威状态 | 顺序/短路 | 失败与取消 |
| --- | --- | --- | --- |
| `command` | 可能；由声明的 owner 执行 | 单次调用；幂等性和收据必须声明 | 领域错误由 owner 返回，取消传到已启动操作并保留未知语义 |
| `query` | 否 | 可并行；返回快照或明确不完整 | 不得由 query 修复或补写事实 |
| `observation` | 否 | 有界、有序号；可丢失但必须报告缺口 | sink 失败不覆盖业务结果 |
| `event` | 持久事实时是；实时事件时否 | 持久事实按 owner 顺序；实时事件按 stream 序号 | 持久写失败影响提交；观察投递失败只产生诊断 |
| `waterfall` | 只能修改候选 | 必须调用 `next` 才进入下游；不调用即短路 | 异常按扩展点声明；不得重复调用下游 |
| `serial` | 依次执行 | 稳定注册顺序；一个失败是否阻断须声明 | 取消停止接纳后续项，已开始项排空 |
| `parallel` | 各自声明 | 允许并行；结果按输入位置归并 | 等待已启动项；错误聚合，不能提前伪造完成 |
| `bail` | 产生决定性结果 | 首个决定性结果结束后续 | 未决定前的取消/失败按 owner 规则处理 |

每个方法还必须声明：输入是否只读、输出是否候选、允许修改哪些实体、是否能短路、异常是否改变主流程、取消信号的接收方、重试责任、幂等键和提交收据。缺少声明时默认：输入只读、不可短路、失败传播、不可自动重试。

<a id="authority-replacement"></a>

### 缺失、断连、拔除与替换

“拔除”包括启动缺失、运行中断连、主动卸载和替换；四者分别记录，不得用一个 `disabled` 状态代替。

| 能力类别 | 启动缺失/失败 | 运行中断连 | 主动卸载 | 替换实现 |
| --- | --- | --- | --- | --- |
| 观察/遥测 | 业务继续，标记追踪不完整 | 保留业务结果并记 gap | 停止 emit、flush 并释放 sink | 新 scope 使用新实现 |
| 增强策略 | 使用声明的基础策略并记录降级 | 当前 operation 按原语义结束 | 新 operation 使用基础策略 | 不改动旧 operation |
| 必需执行 | 阻止激活或拒绝调用 | `failed` 或 `result_unknown` | 停止接单，排空后释放 | 只绑定新 scope |
| 安全隔离 | 激活失败 | 安全失败或未知 | 禁止切换宿主执行 | 新 scope 重新探测能力 |
| 已绑定 provider | 不影响其他 scope | 保持原绑定至终态/排空 | 先 drain，再 dispose | 禁止中途热切换 |

默认行为必须写到模块维护卡；没有明确 fallback 的模块不能自行回退。观察和增强能力的降级不能改变权限、持久化、Context owner 或终态提交语义。

生命周期统一为：`registered → dependencies_ready → activating → ready → stop_accepting → draining → disposed`。任何阶段失败都要记录阶段和原因；激活失败回滚已注册资源；`dispose` 幂等；draining 期间拒绝新命令但等待已开始操作，无法确认的副作用标记 `result_unknown`。provider、adapter、SDK 和 observer 不重复提交终态。

### 类型与 schema 合同

领域类型由领域模块拥有；Module Protocol schema 仅是其 v2 wire payload 的权威结构来源，Gateway 独有 wire 与 ACP 分别遵循对应协议，详见[类型权威入口](#authority-types)及 DOC-01；Gateway、SDK 和内部 TypeScript 类型只能生成或映射该事实，不能各自扩展另一份必需字段。新增字段默认可选；未知字段按下文统一兼容规则处理；新增必需字段、枚举删除、语义改变或 wire 变化必须提升对应 contract version。未知枚举、缺少必需能力、schema 不匹配和协议版本不兼容必须返回明确错误，不能当作空结果。

持久事件的格式迁移由相邻版本迁移器负责，投影只能从当前逻辑事件重建；兼容 adapter 不得写第二份历史。SDK 查询与 CLI 查询必须读取同一来源，兼容输出可以裁剪字段，但必须保留 `completeness`、`reasons` 和 `result_unknown` 语义。

### 统一实体接入卡

每个实体接入必须回答：`entityType/entityId/owner/scope` 如何分配；创建、变更、删除、恢复由谁执行；revision 或状态转换如何判旧；operation、parentOperation、attempt 如何关联；相关实体和因果来源是什么；提交收据在哪里；RuntimeRecord 是事实副本还是观察；保留、重启恢复和查询缺口如何表示。未接入 RuntimeEntityStore/RuntimeObservation 的实体必须标记 `tracking=incomplete`，不能以普通日志、缓存或测试事件代替。

允许领域 owner 维护缓存、投影、outbox、Promise 和资源句柄，但这些状态必须登记来源、作用域、失效、去重和释放规则；不得复制同类历史权威、提交账本、重试算法或完整性判断。

### 对照参考

DSH 的 typed service dependency、可撤销 effect、profile/bundle 装配和持久 session 事实与实时事件分离，可作为 PilotDeck 合同参考；AgentScope 的 middleware hook 链、标准 `Msg`、model/formatter/tool 抽象和 tracing middleware，可作为扩展点语义参考。PilotDeck 保留 host owner、sidecar wire、operation identity、receipt、`result_unknown` 和完成屏障；不承诺 DSH 的动态 HMR 插件树，也不把 AgentScope 的可变 state 当作共享权威状态。

## 五项协议缺口补充（v2）

### Manifest 与跨进程生命周期

**当前实现**：现有 schema 尚无 `moduleManifest`、`moduleLifecycle`、`moduleLifecycleState` 定义。
**规范要求／待实现**：这些名称表示拟补充的可选描述结构，须经 schema、协商与兼容验收后才能进入 wire；
此前只作装配记录要求，不得宣称旧 peer 已支持。目标是不改变旧 peer 的 execute/cancel/status/resume/ack。旧 peer 没有这些能力时，
host 必须报告 `unsupported` 或追踪不完整。跨进程状态转换按稳定顺序记录，失败包含回滚和
排空结果；`draining` 拒绝新命令，迟到结果按原 operation 标记，不得创建新终态。

### 方法级唯一维护表

以下是 v2 现有 Port 和 Gateway/SDK 方法的维护入口。未有实现证据的行保持 `pending`，不能由文档本身关闭审核。

| 入口 | 方法/范围 | 语义 | 权威修改 | 顺序 | 取消/重试/收据 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| context | `prepare_for_model`, `apply_tool_results`, `recover_from_model_error`, `capture_turn`, `try_auto_compact` | command | Context revision | serial | Loop owner；CommitReceipt | pending |
| model | `prepare`, `materialize_prepared_request`, `stream`, `stream_next`, `close_stream`, `settle_invocation`, `get_metadata` | command/query | provider invocation | stream serial | model owner；attempt receipt | pending |
| budget | `estimate_request_input`, `evaluate_request_budget`, `estimate_usage_cost` | query | 无 | parallel | 不自动重试；无提交收据 | pending |
| turn | `persist_message`, `commit_compaction`, `drain_steer`, `drain_or_close_steer`, `persist_steer`, `persist_compaction` | command | Transcript/turn owner | serial | host writer；持久收据 | pending |
| capability | `execute`, `execute_batch`, `list_tools`, `plan_todo` | command/query | tool/plan owner | batch 按声明 parallel | scheduler；工具收据 | pending |
| permission | `decide` | command | permission owner | serial | host decision；决定记录 | pending |
| lifecycle | `dispatch` | command/event | lifecycle owner | serial/bail 按事件 | drain/dispose 收据 | pending |
| event | `emit` | event/observation | 仅持久事实由 owner | serial | sink 失败只记 gap | pending |
| Gateway | `entities_query`, `execution_entities_query` | query | 不修改实体 | parallel | 目标分页 cursor 尚未实现；不自动补事实 | pending |
| Gateway | `submit_turn`, `steer_turn`, `abort_turn`, `close_session`, `delete_session` | command | session/turn owner | serial | host receipt；取消排空 | pending |
| SDK | 未来 `experimentalEntities.query` | query | 无 | parallel | 待实现后透传 completeness/reasons | pending |
| Session Execution Provider | `probe`, `createSession`, `stop`, `dispose`, `forkSession`, `deleteSessionStorage` | command/query | sandbox provider | serial；排空 | lease receipt；result_unknown | pilot pending |

默认规则：未登记方法不可短路、失败传播、不可自动重试；有副作用的方法不得因未登记而被归为 query。新增方法未登记不得激活，既有方法保持原语义并标记待审核。

<a id="authority-entity-query"></a>

### 实体查询合同

**当前实现**：Gateway/runtime 试点按 sessionId、entityType、entityId、operationId 过滤，返回 memory 和 process_local/incomplete；SDK 公共查询导出尚不存在，且尚无通用持久查询或 cursor/limit 分页。

**规范要求／待实现**：查询扩展须定义 actor/project/session 范围及 cursor、limit，字段与 wire 映射经版本协商后提供，不是当前 API 承诺。
Gateway 负责校验 host 绑定的 project/session；跨 session、project 或 tenant 默认拒绝，只有显式
host authorization 才能放行。返回必须声明 `durability`（`memory`/`durable`）、`completeness`
（`process_local`/`complete`/`incomplete`/`unavailable`）和 `reasons`；分页使用不透明 cursor，
重连可重复读取同一页，重复记录按 eventId/producerSequence 去重。默认脱敏宿主路径、凭据、token、
原始错误等字段。未启用持久化返回 `memory`，重启后不得宣称可恢复；`execution_entities_query`
只是兼容投影，必须保留缺口原因，不能把所有缺口写成 `truncated`。查询永远不改变 entity owner，
也不把 observation 当提交收据。

### 类型单一来源与检查

**目标要求**：领域模块拥有实体事实；Module Protocol v2 schema 拥有其 wire 字段和枚举；Gateway 对应类型是映射，SDK DTO
是显式映射。`RuntimeRecord`/`EntityHistory` 只有一个核心定义，兼容投影只能裁剪输出。破坏性字段必须
提升 contract version；可选未知字段可忽略，声明为透传的扩展字段必须保留但不得解释为能力。未知枚举、缺少 capability 和版本冲突必须返回明确错误。
**实现缺口**：当前不存在 `scripts/check-module-contract-consistency.mjs`；该名称仅为此前拟议入口。
**验收要求**：后续实现须检查 schema 可解析、方法和 Outcome/retryability 枚举与 TypeScript 常量对拍，
以及 SDK/Gateway entities capability 一致。本次仅补文档，不新增脚本，也不声称已执行该检查。


## 模块内与跨模块契约补全

本节为规范要求，覆盖身份装配、生命周期、方法语义、提交、类型、持久化、请求重建和实体查询；不是新增 wire 版本或实现声明。前文具体试点与本节目标冲突时，保留当前实现限制并登记差距，不得以目标改写历史证据。

每项维护记录分四栏：**当前实现**（代码入口及实际行为）、**规范要求**（应满足的不变量）、**实现缺口**（尚未接线或验证的差异）、**验收证据**（适用场景及结果）。未核实填“待核实”，无证据不能填通过；不适用须写明原因。

### 身份、依赖与装配

- 模块内：以公开 Port/注册/装配边界识别模块；为承担状态、资源、副作用或交接责任的组件登记职责、实例 scope、依赖方向和状态字段 owner。普通纯函数无需成为公共 Port；同一状态实例的写入入口唯一，独立领域保留自己的状态机。
- 跨模块：装配记录声明 provides/requires、必需/可选能力、领域契约版本、实例策略及所绑定实现。装配器在创建前检查必需依赖、能力版本、依赖环和同一状态的重复 owner。可选能力缺失仅采用已声明的基础行为，不自动换 provider。
- 验收：依赖不满足时无 ready 实例；初始化中途失败，由装配 owner 逆依赖顺序撤销已成功注册的资源，分别记录主失败和回滚失败。传输连接成功不等于领域能力 ready。

### 生命周期、资源与替换

- 模块内：维护父子资源树，列明句柄、订阅、队列、iterator 和后台任务的创建者、释放者及借用关系。ready 之前不接单；stop_accepting 后拒绝新工作。dispose 幂等，并发释放等待同一排空结果；父资源不得先于仍依赖它的子操作释放。
- 跨模块：调用方负责发送取消/关闭，提供方负责确认实际停止、在途操作排空和资源释放；取消请求或超时不等于副作用撤销。deadline 不在 adapter 中重新起算，跨进程需明确时钟/剩余预算映射。无停止确认时保留未知状态。
- 替换只影响新 scope；旧 operation、stream、lease 保持原 generation 绑定直到结算。迟到响应按原身份核对，不写入新 scope。卸载撤销注册须与在途资源保留分开，先停止接单再排空；失败不得伪造 disposed。
- 验收：启动缺失、初始化失败、创建中取消、运行断连、重复释放、主动卸载和替换均有独立结果；排空超时须报告残留与负责核对的 owner，不能以超时宣称释放成功。

### 方法、扩展点与并发

- 模块内：每个有状态或副作用的方法声明输入所有权、候选输出、允许写入的字段、前后置条件、重入能力、并发粒度和顺序。默认输入只读；异步等待后再次检查 revision/generation，不能凭旧快照覆盖新状态。
- 跨模块：每个方法选择前文主语义，声明错误是否影响主流程、deadline/取消接收方、重试 owner、幂等键和保留范围。transport 重发与业务重试分别登记；同一逻辑操作保留 operationId，尝试变化记录 attempt，不能由两端各自重试放大调用。
- waterfall 的下游最多调用一次；serial 明确稳定顺序及失败是否阻断；parallel 等待已启动项结算后归并成功/失败；bail 说明决定性结果。重试仅由指定 owner 在已知未执行或可证明幂等时发起；result_unknown 先查询原操作，不盲重试。
- 验收：重入、并发冲突、短路、异常和取消均遵守声明；adapter 只转换传输与错误表示，不复制领域调度、恢复或终态提交。

### 状态、提交与部分成功

- 模块内：逐项分类权威状态、派生投影、缓存、队列/outbox、临时候选及资源句柄；记录来源、作用域、revision、保留、失效和恢复方式。队列/outbox 可拥有交付状态，但不得成为第二份业务历史权威。
- 跨模块：提交命令关联 operation、实体及目标 revision；收据声明确认的是方法执行、业务持久提交还是资源排空，不以 void 返回或 observation 推断持久成功。跨 owner 操作默认不是原子事务，分别记录子操作及其收据，不承诺隐含的全局 exactly-once。
- 部分成功时保留已确认事实，由领域 owner 决定后续恢复或显式补偿；补偿是新的关联操作，不删除原成功事实。保存成功但投影失败保留原收据并重建投影，不重做保存。结果未知时由提交 owner 核对，观察者不能裁决成功或失败。
- 验收：提交前失败、提交中断连、保存后投影失败、多个子操作部分成功均能定位责任方；operation.applied、operation.committed、turn.settled 和 delivery.drained 不互相替代。

### 类型与版本边界

- 模块内：领域模块拥有事实类型和状态转换；公开类型不泄露可变内部对象或具体 provider 类。内部表示改变不自动改变 wire，领域契约、配置格式、持久格式与传输版本分别维护。
- 跨模块：以现有 wire schema 为运行时边界来源，Gateway/SDK 显式映射领域类型。可选未知字段可忽略，声明透传的扩展字段保留但不执行；未知枚举、必需字段缺失、版本冲突及必需能力缺失必须明确失败。破坏性语义或字段变更升级对应契约版本，不只改 TypeScript。
- 验收：新旧 peer 双向兼容、未知字段/枚举和能力不足均有预期响应；文档中的目标字段在实现协商之前不得进入现有必需输入。

<a id="authority-persistence"></a>

### 持久事件、迁移与重放

- 模块内：持久 owner 定义格式版本及相邻版本迁移链，校验后产出当前逻辑事件。只读打开只作内存转换；写入升级先完整验证，再独占发布新版本，保留原始历史。迁移失败不发布半成品，未来格式明确拒绝。
- 投影声明事件来源、定义版本、处理水位和缓存版本；定义或来源变化时失效并从权威事实重建，不能让缓存反写历史。迁移与中断尾部修复分别声明，查询不自动补写修复事实。
- 跨模块：导出声明逻辑格式和边界；恢复与 fork 明确已确认事件边界、父来源及新身份，不复制运行中的 lease/iterator。消费者必须使用对应投影定义，缺失时返回不支持或不完整，不能伪装空状态。
- 验收：旧格式读取/升级、迁移失败重开、未来版本拒绝、重复重放、投影失效、fork 后独立写入均有确定结果；本节是待逐模块实现/核实的要求，不宣称现有迁移链完整。

<a id="authority-request-reconstruction"></a>

### 模型请求可重建

- 模块内：沿用 runtime 契约的 Transcript/Context/Request 三层。临时提示不必伪装成 Transcript，但必须为要求精确重建的调用保存足够的初始快照、变换内容、来源和顺序；仅记录 ID 或长度不足以重建。
- 跨模块：请求构建、路由、媒体物化、压缩及 provider 转换须关联 contextId/revision、logicalCallId、attempt、canonical request 与实际发送请求。重试改变输入时生成独立 attempt 快照，不覆盖上次请求；重复读取不得再次执行模型调用。
- 验收：正常请求、临时注入、压缩、路由后转换、重试及恢复都能比对实际发送内容；缺少任一必要记录时返回不可重建及原因，不用观测序号完整替代请求内容完整。若产品要求强制持久重建，必须在调用接纳前声明该 profile 的必需能力；当前可选观测失败仍不能改写业务结果。

### 实体历史、查询与因果关联

- 模块内：实体 owner 定义创建/变更/删除/恢复和 revision，观测 sink 仅保存副本。记录缓冲容量、保留、去重与冲突策略；删实体、删历史和释放资源是不同操作。未接入追踪不能解释为实体不存在。
- 跨模块：producerSequence 只保证单 producer 顺序；跨进程按 parent operation、实体关联和收据建立因果，不按时间戳假定全局顺序。重启使用新 producer 身份；历史链断裂报告缺口。
- 目标分页绑定稳定查询范围与读取水位，cursor 不透明；重复页可去重，水位失效明确报告，不能静默漏项。持久读取、内存读取及不可用分别声明；兼容层保留 completeness/reasons，不把所有缺口写成 truncated。分页与持久读取仍属待实现要求。
- 验收：重复/乱序/冲突、缓冲溢出、跨进程缺口、重启、重复翻页和读取范围失效均有明确结果；SDK/CLI 使用相同来源与完整性判定。查询不补写业务事实，日志不能冒充收据。

### 三条贯穿示例（规范流程，非完成证明）

| 示例与步骤 | 模块内部责任 | 跨模块交接 | 失败与核对责任 |
| --- | --- | --- | --- |
| 工具 1：接纳与授权 | tool 绑定调用身份；scheduler 决定并发；permission 拥有决定 | Loop → ToolPort → permission/execution，传只读输入和取消预算 | 工具 owner 拒绝缺少必需能力的调用；adapter 不补授权 |
| 工具 2：文件副作用 | execution 绑定当前 lease；文件状态/快照由现有 checkpoint owner 维护 | 工具调用关联文件操作、快照来源及 provider 确认 | 写入后断连不盲重做；执行 owner 核对实际副作用，未知结果保留 |
| 工具 3：结果提交 | tool 产出结果；宿主 writer 保存；ContextStore 应用投影 | 工具执行确认与 Transcript 收据分别关联原 operation | 保存失败不否认已有文件副作用；保存后投影失败只修投影，清理由资源 owner 排空 |
| 模型 1：准备 | Context owner 提供版本快照；构建器产出候选 | Loop → model port，宿主选 provider 并返回绑定准备结果 | 准备失败不伪造已发送请求；记录失败阶段 |
| 模型 2：发送与重试 | provider adapter 固定实际请求；指定恢复 owner 决定重试 | canonical/实际请求按 logicalCallId 与 attempt 关联；stream 保持绑定 | 新 attempt 不覆盖旧记录；取消等待 iterator 关闭，未知调用不由 transport 自动重发 |
| 模型 3：结算 | 模型 owner 结算调用；宿主保存已接受消息 | usage、调用结算和消息保存是不同确认 | 缺实际请求记录返回不可重建；诊断失败不推翻已确认调用 |
| Session 1：保存 | writer 校验候选并保存事实；分配持久身份 | 提交方取得同 operation 收据后推进 Context | 结果未知由 writer 核对；调用方不得换 operation 再保存 |
| Session 2：投影 | projection 按确认事件与水位折叠，缓存可重建 | 读取方请求声明的投影定义/版本 | 投影失败不重复业务提交；缺定义明确失败 |
| Session 3：查询与恢复 | 持久 owner 解码/迁移；观察 store 声明读取范围 | SDK/Gateway 透传来源、完整性和缺口 | 内存查询重启后不宣称历史完整；迁移失败保留原历史，查询不补写 |

以上示例的实现与证据继续归入现有 AR/MC/SEP/TRACK 台账；示例本身不关闭任何问题。


## 模块内部与跨模块合同维护模板（目标补充，2026-10-16）

本节是后续实现的规范，不新增运行时 API、schema 或注册中心。六类具体合同见[扩展、输入与会话恢复契约](extension-session-contract.zh.md)。已有 owner、身份、收据、生命周期、UNI-01–08 和版本规则继续有效；以下维护卡引用它们，不复制另一份定义。

### 模块内部维护卡

每个提供者和消费者分别填写；同一目录不自动视为同一模块，内部组件也不自动成为远程 endpoint。

| 必填项 | 内容与判定要求 |
| --- | --- |
| 边界与证据 | 公开 Port、实际装配入口、内部组件及调用关系；区分类型声明、生产接线与测试装配 |
| 职责与权限 | 每类实体/状态的唯一 owner；组件可读、可计算候选、可提交的范围；不得以持有引用推断写权限 |
| 私有状态 | 来源、scope、缓存/投影/权威分类、版本、失效条件、恢复与释放；禁止缓存成为第二份历史权威 |
| 内部交互 | 每个方法的 command/query/event/observation 类别；只读输入与候选输出；短路、顺序、并发和重入规则 |
| 提交与失败 | 提交入口、收据保证、部分成功、取消与提交竞态、超时后排空、重试责任及 result_unknown 核对路径 |
| 生命周期 | 注册资源的 owner；激活失败逆序清理；停止接单、drain、幂等 dispose；旧 scope 与新 scope 隔离 |
| 恢复与兼容 | 支持版本、迁移责任、缺失/不兼容策略；明确内存恢复、历史恢复和外部资源恢复的区别 |
| 状态与验收 | 分列现有实现、目标契约、待实现/待验证；正常与失败时序、源码证据和未来验收案例 |

### 跨模块边维护卡

每条边由提供者和消费者共同维护；adapter 只转换表示，不接管领域状态机。

| 必填项 | 内容与判定要求 |
| --- | --- |
| 两端与位置 | 提供/消费 Port、owner、scope、宿主/sidecar/客户端位置及实际装配；函数只留在所属进程 |
| 方法语义 | command/query/event/observation；输入只读；输出为候选、确认或观察；允许短路的条件 |
| 身份映射 | 复用 session/turn/run、operation/attempt/request 身份；定义业务项身份及去重 scope，不伪造缺失身份 |
| 顺序与交付 | 串行化 owner、并发粒度、接纳/应用/持久提交/交付排空的区别；迟到与重复结果处理 |
| 失败与恢复 | signal/deadline 接收方；超时不证明取消；唯一重试方、幂等条件、未知结果查询及重连能力边界 |
| 版本与能力 | 复用现有协商通道；缺少能力返回明确不支持，不模拟空结果或成功；破坏性变化遵循既有版本规则 |
| 验收 | 两端正常与故障场景、生产接线证据；未验收项保持 pending，不继承其他模块的测试结论 |

目标语义接口仅表达行为，不是可调用的方法名或新增 wire 字段。其映射到现有 Port/Gateway/SDK 的位置必须登记；若需要新增 wire 能力，由后续实现另行完成 schema、类型、协商与兼容验收。本次文档不改变现有默认行为。

<a id="contract-gaps"></a>
## 契约缺口补充：模块内与跨模块（2026-10-16）

本节是新增要求的唯一规范正文，覆盖 A2A、挂起恢复、可组合 Agent、消息投影、Memory 和契约一致性验收。它不修改已发布 API、Module Protocol v2、JSON Schema 或实现版本。下文的等待身份、映射记录、能力描述等均为**语义草案**，不是已可调用的方法或 wire 字段。新增 wire 能力必须在后续实现时按既有版本规则协商，不能因本文存在而宣告支持。

状态按两个维度记录：**已有实现**仅指所引接口或行为有代码入口；**规范要求**指本节约束；实现缺口标**待实现**，行为证明标**待验收**。已有接口不等于满足新增规范；文档检查通过不关闭实现问题。统一状态和关闭条件维护在[职责审核台账](module-responsibilities-review.zh.md#contract-gap-ledger)。

继续遵守 [Runtime 契约](agent-runtime-contract.zh.md) 的状态所有权、提交与完成边界，以及[生命周期 unit 契约](lifecycle-units.zh.md)。本节不新建领域状态中心、调度器或观测权威；领域 owner 负责命令和事实，adapter 负责映射，observer 只保存副本。

### 双层契约维护格式

每项领域契约必须填写以下两张表。模块内部的组件是职责分解，不意味着另建插件或公共 Port；跨模块必须定位真实调用两端，不能只列目录。

| 模块内必填项 | 最低要求 |
| --- | --- |
| 入口与职责 | 公开 Port、内部组件、调用顺序、装配点；每个状态及资源的唯一 owner |
| 输入与输出 | 只读输入、候选结果、权威操作分别标记；不得共享可修改的上下文、Session 或资源容器 |
| 状态与并发 | 合法转换、终态、scope、revision/判旧依据、串并行规则及重复调用处理 |
| 提交与失败 | 方法返回、效果确认、持久收据分开；明确提交点、重试责任、unknown 核对入口 |
| 取消与释放 | 停止接单、已启动操作排空、资源借用/拥有、幂等释放；不能用取消请求冒充已取消 |
| 观测与证据 | 复用 RuntimeObservation 身份与关联；记录覆盖范围、缺口及内部行为证明 |

| 跨模块必填项 | 最低要求 |
| --- | --- |
| 调用边 | 调用方 → 接收 Port、command/query/event/observation 语义、可修改实体 |
| 身份与交接 | session/turn/run、operation/attempt 与领域身份的映射；快照复制、资源 lease 与结果接收方 |
| 确认与重试 | 谁确认接收、谁确认副作用、谁提交结果、谁核对未知；单一重试 owner |
| 能力与兼容 | 必需/可选能力、协商位置、版本、缺失行为；拟议字段不作为旧端必需字段 |
| 四种边界 | 分别写启动缺失、运行断连、主动卸载、实现替换；不得合并成 disabled |
| 验收 | 双方及生产装配的证据、正常/异常预期、待实现与待验收项 |

<a id="authority-a2a"></a>

### 1. A2A 适配契约

**当前基线：**已有 Module Protocol v2 和 SubagentProvider；本次静态检查的 src、SDK、docs 未定位 A2A/AgentCard 实现。以下适配规范待实现、待验收。内部 sidecar 协议不等于 A2A；MCP 工具发现也不能替代 Agent Card。客户端接入和对外服务端暴露分别声明能力，支持前者不表示支持后者。

**模块内：**适配器负责卡片解析、协议/端点选择、连接生命周期、远端身份映射和内容转换；远端服务仍拥有远端任务与副作用。卡片是发现描述，不是执行成功或权限批准。映射记录至少表达本地调用身份、远端端点及 context/task 身份、当前远端状态和最近确认来源。配置选择由宿主负责，不能以模型输入替换绑定。会话可关联多个 task，task 也可能跨多次本地调用，禁止按字符串或一对一假设推导。

本地请求内容复制后转换，禁止修改原 CanonicalMessage。远端文本、媒体、产物的转换须保留来源和增量语义；不支持的内容类型明确返回不支持，不能静默丢弃再宣称完整。流消费器和映射缓存属于适配器，远端任务不属于它；关闭连接不代表远端任务取消。每个逻辑发送由一个 owner 决定重试，有副作用且发送结果未知时先查询原任务，不能新建 task 重发。

| 调用方 → 接收方 | 语义与交接 | 确认、错误与能力边界 |
| --- | --- | --- |
| 宿主装配 → A2A adapter | query 发现卡片与能力；绑定端点、协议和 scope | 不兼容或缺必需能力时拒绝激活；旧端不得推断支持流、取消或状态查询 |
| 委派 owner → adapter → 远端 | command 发送任务；保存本地 operation 与远端身份映射 | 接收确认不等于完成；取消只在远端确认后投影为已取消，无法核对保持 unknown |
| 远端 → adapter → 结果 owner | event 传状态和产物；adapter 只转换，结果 owner 保存本地结果 | INPUT_REQUIRED/AUTH_REQUIRED 保留等待含义；流结束不改成远端任务成功，也不生成本地持久收据 |
| 状态调用方 → adapter → 远端 | query 核对原 task；返回来源、当前状态及可查询范围 | 查询失败不得修补成功事实；远端遗失任务不得自动重放可能已有的副作用 |

启动缺失时仅拒绝 A2A 能力；断连时保留已知身份并核对原任务；卸载先停止接单、排空本地交付并说明远端在途状态；替换仅作用于新绑定，已有任务不迁给另一端点。远端凭据或人工授权不通过普通任务文本冒充完成。

**验收条件：**正常任务产物可归属；同 context 多 task 不串线；重复/断连不重复发送未知副作用；等待输入不会变成功；无取消/查询能力明确报告；本地释放与远端终态分别证明。

<a id="authority-suspension"></a>

### 2. 挂起、答复与恢复契约

**当前基线：**permission、interaction、steer 和 session resume 已有入口；[SDK 恢复边界](../sdk/public/concepts/sessions-and-runs.zh.md) 明确重启不恢复 active turn/tool promise。统一的可序列化等待及跨模块恢复规范仍待实现、待验收，不能从 session resume 推导其已存在。

**模块内：**等待记录归原执行 owner；interaction 负责收发和关联答复，permission 负责授权决定，session 负责应持久化的事实。不得让 Gateway、UI 或等待记录另行接管业务终态。记录的最低语义包含：稳定等待身份、owner/scope、原 operation、等待原因、允许的输入类型、有效代次/判旧信息、是否到期、恢复能力及持久确认等级。等待原因区分用户输入、审批、外部执行；结果未知是原操作的核对状态，不能伪装成等待用户再次执行。

等待生命周期草案为“等待 → 答复已接受 → 已消费”，另有取消或到期终态。接受和消费分别确认；一个有效答复只消费一次。同身份同内容重复答复返回原确认，冲突内容拒绝；错误 scope、旧代次、到期或终态后的答复不改变状态。答复与取消竞争由原 owner 串行判定：先被接受的转换决定后续行为，若答复已消费并开始执行，后来的取消进入正常排空，不回退成从未执行。对已确认结果保留提交事实。

| 调用方 → 接收方 | 语义与交接 | 确认、错误与能力边界 |
| --- | --- | --- |
| 执行 owner → interaction/Gateway | event 发布等待及只读输入要求，保留父子执行身份 | 发布失败不产生虚假答复；允许重启恢复时须先由持久 owner 保存等待事实 |
| SDK/渠道 → interaction → 原 owner | command 提交带等待身份的答复；permission 决定仍走其原 Port | 接受确认不等于已消费或已执行；重复检测属于 owner，不由 UI 文本比较实现 |
| 恢复协调方 → session/原 owner | query 读取已确认等待与操作状态，再 command 继续 | 必须声明仅进程内或持久恢复；缺快照/依赖能力时返回不可恢复，不重建旧 Promise |
| 取消方 → 原 owner → 执行/交互资源 | command 停止接纳、失效未消费等待、排空已开始操作 | 外部效果未知时保留 result_unknown；释放运行占用仍遵守 turn.settled 边界 |

启动无交互能力时按原权限/工具规则拒绝或取消，不自动批准；断连只影响答复交付，等待是否继续由 owner 的期限规则决定；卸载须拒绝新答复并处理现存等待，不能默默丢弃；替换仅绑定新 scope，旧等待要有显式迁移与持久确认能力才可交接。未声明期限时不隐式到期。

**验收条件：**正确路由父子等待；重复、过期、冲突答复无重复效果；取消竞争结果唯一；重启后按声明恢复或明确不可恢复；原操作 unknown 不因一次答复被清除。

<a id="authority-agent-composition"></a>

### 3. 可组合 Agent 执行契约

**当前基线：**[SubagentProvider](../../src/agent/sub/SubagentProvider.ts) 已有 start/run、capabilities 和续接准备入口，其请求包含宿主内部 config/dependencies。以下是该边界的补充规范，不新建平行 provider 注册中心，不宣称现有对象可直接序列化；远程组合及统一验收待实现、待验收。

**模块内：**provider 负责所绑定执行实现；委派管理方负责子执行身份、启动去重和续接；子执行结果由其宿主保存，父执行只保存接收/引用及自己的后续结果，不重写子历史。装配方拥有 provider 生命周期，单次 handle 拥有运行资源；借用的 writer/连接不得由 provider 擅自释放。输入上下文和文件状态按既有快照规则复制，不共享父执行的可变容器。

最小语义视图为：任务输入及允许的上下文引用、调用身份与父子关系、预算/工具边界、事件出口、最终结果与能力描述。能力分别表达流、续接、取消、等待交互和状态查询；本地 Agent、sidecar、远端 Agent、workflow 只承诺各自支持的子集。内部 callbacks、AbortSignal、parentDependencies、Session/handle 不进入 wire；adapter 使用既有命令和标识映射它们。对已执行结果的适配不得再次执行任务。

| 调用方 → 接收方 | 语义与交接 | 确认、错误与能力边界 |
| --- | --- | --- |
| 委派管理方 → provider | command 启动/继续；复制任务输入并绑定子 execution 与父 operation | 重复启动返回原执行关联；缺续接能力明确拒绝，不伪装新任务为继续 |
| 子执行 → 父结果接收方 | event/结果返回内容、usage、产物引用及状态 | 子完成不等于父完成；等待及 unknown 不投影为普通成功；最终结果保存各归其 owner |
| 子执行 → interaction → 子 owner | event/command 关联交互请求和答复 | 通过子身份与等待身份路由，父代理不能把自己的确认冒充子工具授权 |
| 父取消方 → 委派管理方 → 子执行 | command 传播取消并排空已启动子运行 | 并发结果按委派身份归并；取消一项不丢弃其他已完成结果；不能提前释放共享 lease |

并发额度由既有调度 owner 分配，adapter 不另建竞争调度策略。预算须声明父级预留/额度传递和子 usage 汇总归属，同一用量不能在多个层级重复累计；子不可扩大父授予的边界。上下文继承、仅最终结果返回或活动透传必须由装配显式选择。

启动缺必需执行能力拒绝调用；断连向原执行 owner 查询，无法确认保持 unknown；卸载停止新委派并等待现存 handle 排空；替换只影响新执行，不热换活跃子运行。观测透传沿用原事件身份，新委派操作才生成新的子关联。

**验收条件：**各实现跑同一最小合同；父子上下文隔离、usage 不重复；并发失败仍排空已启动项；重复启动不双执行；交互与取消送达正确子 owner；不支持能力可被调用方区分。

<a id="authority-projection"></a>

### 4. 消息与事件投影契约

**当前基线：**已有 CanonicalMessage、AgentEvent、timeline/blockId、GatewayAgentEventProjector 及 session projection。以下补足消费与重建规则，不改变现有消息粒度、AgentEvent 名称或完成顺序；完整覆盖待验收，新增能力待实现。

**模块内：**model assembler 组装单次模型输出，Gateway projector 将业务事件转成客户端视图，session projection 从已保存事实恢复历史；三者都不接管 Transcript 写入。必须逐事件标注是否可重建消息、仅表示进度或只用于观测。例如 tool_progress 明确是瞬态，不要求从 Transcript 重放；RuntimeRecord 不补写缺失业务消息。block 的逻辑开始、增量、结束映射到现有事件，不强制新增三个公开事件名。

投影使用所属 stream/消息/block 身份判序和去重，不能用文本相等或时间戳去重。缺开始、重复结束、结束后增量及序号冲突须报告缺口/不一致，不能拼成看似完整的消息；允许乱序补齐的实现必须声明缓冲上限及结束条件。实际事件没有足够身份时声明不能保证重建，不能自行伪造已完整。

| 调用方 → 接收方 | 语义与交接 | 确认、错误与能力边界 |
| --- | --- | --- |
| model/Loop → Gateway projector | event 交付消息、工具结果及增量；复制输入，只更新视图 | 流消费 ack 不代表业务保存；已有 stream 游标与重放规则沿用 Module Protocol v2 |
| session 读取端 → projector/SDK/UI | query 返回已提交快照与可衔接的边界 | 先建立快照边界，再应用其后的事件；无法定位边界则重新取快照并标记未覆盖区间，不猜测拼接 |
| 结果 owner → Gateway → 客户端 | event/查询返回最终保存结果及相应确认范围 | 校对最终投影与持久消息；不一致时报告并从权威快照重建，不反向改 Transcript |
| 产物 owner → 消息投影/渠道 | event/query 传媒体类型、引用及来源 | 路径/URL/inline 数据不视为同一种可访问能力；不可解析或不支持的媒体明确标记，不能静默丢弃后宣称完整 |

启动缺可选进度能力仍可读取已保存结果，但不得声称完整流；断连从声明的游标/快照恢复；卸载排空已接受交付，未完成投影保持不完整；替换 projector 以同一事实源重建，不另写历史。终态与释放继续区分 loop.finished、turn.committed、turn.settled 和 delivery.drained。

**验收条件：**正常事件与权威消息一致；重复不重复追加；丢失/冲突可见；快照加增量不遗漏、不重复；瞬态缺失不伪造持久事实；媒体不可用有明确降级。

<a id="authority-memory"></a>

### 5. Memory provider 生命周期契约

**当前基线：**[MemoryResolver](../../src/context/memory/MemoryResolver.ts) 提供 retrieve/captureTurn，capture 返回 void，检索返回文本上下文、诊断及可选 metadata；[ContextRuntime](../../src/context/protocol/types.ts) 将 capture 定位为不破坏 turn 的建议性 hook。以下后台工作、确认与关闭能力为规范草案，待实现、待验收，不将现有捕获升级成必需业务事务。

**模块内：**memory provider 拥有记忆条目及其后端任务，context 策略决定候选注入，ContextStore 应用权威 Context 修改，宿主决定 provider scope 与生命周期。retrieve 返回只读候选，不能自行改 Context；capture 消费已确认的会话事实及其来源，不能另存一份权威 Transcript。记忆来源至少能表达所属项目/会话、原事实引用和条目身份；无法追溯时显式标记来源不足，不能编造稳定 ID。

异步检索结果只在声明的请求准备边界注入，关联本次检索身份与候选适用的上下文版本。到达过晚时跳过本次或在后续有效边界重新核对，不改已发送 Request。provider 须声明同 scope 写入排序、重复 capture 判定及并发检索可见性；重试身份取自原捕获操作/会话事实，不按内容相似度去重。

| 调用方 → 接收方 | 语义与交接 | 确认、错误与能力边界 |
| --- | --- | --- |
| context 策略 → memory provider | query 检索；传作用域、查询及只读事实 | 返回来源、条目或文本候选和能力范围；旧端只有文本时如实声明追溯不足 |
| context 策略 → ContextStore | command 应用选定候选，记录 memory 来源 | provider 不直接写入；注入失败不冒充 memory 保存失败，临时注入没有 Transcript 收据 |
| turn 捕获调用方 → provider | command 提交捕获；provider 管理写回任务 | 区分已接收、方法返回确认、持久确认、unknown；void 不证明持久化，不伪造 receipt |
| 装配/关闭 owner → provider | command 停止接单、flush/close，查询待处理范围 | 必需排空与允许丢弃的建议性工作分别声明；未提供能力时报告不足，不模拟已保存 |
| 记忆管理调用方 → provider | 可选 command 更新/删除 | 仅协商支持后调用；原 owner 处理条目身份与版本冲突，不能由缓存删掉记录冒充后端删除 |

捕获失败按现有建议性语义只诊断，不重写已提交 turn；若未来某 profile 要求持久写回，必须显式协商并定义独立确认边界，不能静默改变现有最终结果。必需资源清理仍等待排空；可降级任务必须说明超时/放弃后果，close 只证明已声明的资源释放和工作处理范围。

启动无可选 memory 时使用基础上下文并说明降级；断连检索可降级，写回结果未知不得盲重试；卸载停止新任务并按声明 flush/close；替换只影响新绑定，已有任务留在原 provider，记忆数据迁移另需显式能力，不能混用两个后端确认。

**验收条件：**候选注入不绕过 ContextStore；迟到结果不污染已发送 Request；重复捕获无重复写入或明确不具备幂等保证且禁止自动重试；写回失败不改 turn 成功事实；关闭范围、来源不足与不支持能力可见。

<a id="authority-conformance"></a>

### 6. 契约一致性验收契约

**当前基线：**已有 UNI-01–UNI-08、模块维护卡及 MC/TRACK/SEP 台账；统一 Port 行为认证尚未完成。本节定义未来验收要求，本次不创建或运行行为测试。

**模块内：**维护者为每个 Port 的实现列出状态转换、提交与资源释放路径，分别提供输入不可变、重复操作、并发排空和错误传播的证据。测试装配不得替代生产装配；覆盖范围、环境限制和未支持能力必须写入验收结果。验收记录是证据引用，不是新的运行时 ledger 或业务 owner。

| 交接双方 | 验收交接要求 | 关闭条件 |
| --- | --- | --- |
| 契约维护者 → 实现维护者 | 同一 Port 的共同场景与预期，附可选能力分支 | 各实现满足相同核心语义；能力缺失按合同明确拒绝/降级 |
| 调用方 → 接收方维护者 | 用真实公开入口验证身份、收据、取消和错误映射 | 两端加生产装配均有证据，不以单端 mock 或类型兼容通过 |
| 模块维护者 → 全局台账 | 提交已有问题 ID、证据、环境、适用项及剩余缺口 | 相关重复机制问题关闭且受影响双方复验；文档补齐不自动变 PASS |
| 旧实现 → 新实现 | 启动、断连、卸载、替换与兼容场景 | 活跃 scope 保持绑定，缺能力可区分，原终态及事实源不被替换实现改写 |

以下是共同验收场景，记录预期行为而非本次测试结果。适用性按领域填写；N/A 必须说明理由，不得以不支持某可选能力跳过“明确拒绝”的验证。

| 场景 | 预期结果 |
| --- | --- |
| 正常执行与提交 | 状态只由 owner 转换，结果和收据归属同一操作；观察成功不能替代提交 |
| 重复命令/答复/事件 | 依据原操作或事件身份返回原确认或去重；冲突拒绝，不产生第二次副作用 |
| 取消与完成竞争 | owner 决定顺序；已提交事实保留，已启动项排空，释放不提前 |
| 断连发生在副作用之后 | 查询原 owner；无法确认保留 result_unknown，不自动换身份重试 |
| 挂起、答复与父子路由 | 答复只到正确等待实例，旧代次/到期/终态答复拒绝，不误批准其他工具 |
| 重启恢复 | 仅恢复已声明且有持久证据的状态；不支持时明确不可恢复，不复活旧 Promise |
| 事件重复、乱序和缺口 | 只按声明范围重放/补齐；保留不完整原因，不生成虚假消息或提交 |
| 启动缺失或版本不兼容 | 必需能力拒绝激活，可选能力显式降级，不自动改变执行边界 |
| 主动卸载与实现替换 | stop accepting → drain → dispose；新 scope 才使用新绑定，旧操作仍能核对 |
| sink/诊断故障 | 业务结果保持原语义，观测降级及缺口可见，不重复保存业务事实 |
| 多模态或其他可选能力不足 | 明确拒绝/标记不可用，不静默丢弃后宣称完整成功 |

### AgentScope 参考与采纳边界

参考当前官方 [A2A](https://docs.agentscope.io/latest/en/building-blocks/a2a)、[TeamPipeline](https://docs.agentscope.io/latest/en/building-blocks/pipeline/team)、[Message & Event](https://docs.agentscope.io/latest/en/building-blocks/message-and-event)、[Long-Term Memory](https://docs.agentscope.io/latest/en/building-blocks/long-term-memory) 和 [Middleware](https://docs.agentscope.io/latest/en/building-blocks/middleware) 文档（2026-10-16 对照）。采纳可组合边界、显式交互路由、消息事件映射和后端生命周期的设计思路，不将其 API 或状态机直接移植。

特别保留 PilotDeck 的差异：远端等待不投影为任务成功；一次 turn 不强制对应一个消息；进程内暂停不等于跨重启恢复；共享 middleware 不获得可变 Context/Session；Memory 方法返回和流结束都不冒充持久收据。外部文档更新不自动改变本仓库合同。

<a id="hermes-contract-addendum"></a>

## 契约补充：模块内与跨模块（2026-10-16，目标合同）

本节是通用合同的唯一维护入口；领域文档只补专属规则并引用本节。**现有实现**必须附源码入口，**目标契约**表示后续实现要求，**待核验**表示尚缺调用链或行为证据。下列新增规则均为目标契约，不因文字存在关闭 pending/MC/TRACK/SEP 项；文档修订不升级 Module Protocol v2 或 Loop Plugin API v2。

### 模块内部边界与扩展点

公开 Port 是模块承诺，内部组件是实现分工；目录、类和每个函数都不自动成为独立模块或 RPC。内部重构不得改变公开行为。组件不得借共享对象直接修改其他 owner 的状态；纯计算返回候选，由原 owner 校验并应用。

| 必填项 | 模块内部合同 |
| --- | --- |
| 入口与作用域 | 公开 Port、装配点、内部组件、实例所属 project/session/run/operation；共享实例的并发约束 |
| 状态 | 字段、唯一写入 owner、持久或易失、revision/状态转换、读者；缓存/投影登记来源、失效与释放，不另建权威历史 |
| 扩展点 | 输入只读/隔离方式、候选输出、允许的 effects、实际应用者；复用 lifecycle unit 与 Loop effects，不发明另一套调度语义 |
| 顺序与重入 | 阶段内稳定顺序及 before/after；短路条件；同实例默认串行且不可重入，允许并发者必须声明隔离与合并规则 |
| 失败与取消 | 控制 hook 失败传播；observation 失败只降级追踪；取消后停止接纳，等待已启动副作用结算，不应用迟到候选 |
| 生命周期 | 初始化中逐项登记资源；失败逆序回滚，回滚失败单独记录；stop-accepting 后 drain，dispose 幂等且重复调用共享排空结果 |
| 恢复 | 快照版本、生成 owner、保存边界、迁移器、恢复后身份；不恢复 Promise/句柄，不把旧回调接到新实例 |

具体阶段和允许 effects 以[生命周期 unit](lifecycle-units.zh.md)与[Loop 插件](agent-loop-plugins.zh.md)为准；上表不改变现有明确声明的阶段规则。异步工作绑定实例 generation 和取消信号，旧 generation 的计算不能写入新实例；已经发生的副作用仍由旧 operation owner 核对。无法确认资源是否释放时保留未知和占用诊断，不伪造 disposed 成功。

### 跨模块调用边与完成边界

每条调用边维护下表；本地 Port 与远端 adapter 使用同一业务语义，传输层只序列化、关联请求和映射错误。

| 必填项 | 跨模块合同 |
| --- | --- |
| 两端 | 调用方、被调用公开 Port/方法、提供能力版本、required/optional、装配入口 |
| 语义与 owner | command/query/event/observation；输入快照、候选输出、可写实体、唯一执行/提交 owner |
| 身份 | session/run（存在时）、operation/parentOperation、每次 attempt/request 映射；转发不重编已有事实身份 |
| 时间与取消 | 端到端 deadline 和剩余预算；接收方及排空完成者；本地 timeout 不能证明远端副作用未发生 |
| 重试 | 唯一重试 owner、可重试条件、幂等键作用域和状态查询；adapter 不叠加业务重试，unknown 先查原操作 |
| 返回与收据 | 区分接收、执行返回、持久确认、最终结算和交付；明确 confirmation-only/not-persisted/unknown |
| 失败与恢复 | 错误类别、部分成功、补偿责任、断连后查询来源、旧端不支持及完整性缺口 |
| 证据 | 本地/远端相同场景的预期结果、源码/测试入口和状态；未运行写待验收 |

串行调用也不是跨模块事务。A 已提交而 B 失败时保留 A 的事实，整体报告部分完成或未知；只有领域 owner 已声明的补偿命令才能撤销业务效果，补偿是独立关联操作并可能失败。禁止 adapter 回滚 Transcript、重放工具或从观察日志合成收据。

完成事实沿用 runtime 合同：方法返回只证明该方法承诺的边界；`operation.committed` 需要对应保存确认；`turn.committed`、`turn.settled`、`delivery.drained` 分别证明最终保存、必需清理和 Gateway 交付排空。渠道发送成功不证明用户已读，Gateway 排空不证明外部平台最终送达。

<a id="authority-types"></a>

### 类型权威与一致性闭环

**现有基线**：Module Protocol 的实际类型/校验入口是 `src/agent/modules/protocol.ts`，Gateway 公共接口位于 `src/gateway/protocol/types.ts`，SDK 继续显式映射。当前多份定义不等于已具备自动生成闭环。

**目标契约**：领域模块维护业务事实和语义；Module Protocol schema 维护该 wire 的字段和枚举；Gateway 独有方法应有自己的权威合同，不能全部塞进 sidecar schema；SDK/UI 只生成或映射相应 wire。ACP wire 服从 ACP 官方规范，业务映射归[ACP 接入合同](acp-integration-contract.zh.md)。

新增/变更一个公开方法必须同步维护方法目录、输入、成功结果、错误、事件、能力门禁与兼容策略。未来检查须证明：生成产物未过期、TS/运行时 validator/schema 一致、方法有 handler、SDK/UI 映射保留未知/完整性语义。请求边界拒绝非法输入，错误结果不包装成空成功。开放 metadata 与封闭枚举分别声明，不用“忽略未知字段”放过未知操作或必需能力。

本轮不新增生成器或校验代码；机器校验和公开 API 发布均待实现验收。

<a id="authority-activation"></a>

### 插件兼容与生效回执

兼容面仅包含公开 Port、插件入口、文档列出的 hook/effects 和状态格式，不包含私有 import、具体类布局或 monkey patch。新增字段/参数默认可选且有默认行为；Provider 新可选能力有明确不支持/默认实现，不能突然增加旧实现必须提供的方法。新增必需字段或改变语义须走对应契约升级；不追加无关的全局版本号。

废弃须同时提供替代接口、迁移说明、每进程至多一次且含最早移除版本的告警，至少保留两个后续 minor release；窗口内以真实发现/装配路径加载冻结旧插件，验证行为和旧快照恢复。移除时提供持久状态迁移；不支持迁移的快照拒绝恢复并给出原因，不默默清空状态。此政策为后续变更要求，不追认历史 v1→v2 已兼容。

| 组合 | 目标处理 |
| --- | --- |
| 旧插件 + 新宿主，同公开契约 | 增量兼容；默认值维持旧行为，冻结样例验证 |
| 新插件 + 旧宿主，缺 required capability | 激活前拒绝，列缺失项；optional 按声明降级 |
| 宿主 + sidecar 插件版本/入口不匹配 | 执行前失败；不临时发送源码或替换运行中实例 |
| 旧插件状态 + 新实现 | 显式迁移再装配；失败保留原快照，不执行模型/工具 |

安装仅表示文件可发现；启用表示配置选择；装配表示依赖和实例绑定；生效表示某个 scope 开始使用；卸载表示停止新绑定并释放既有资源。回执是管理结果，不是业务 CommitReceipt。每份回执必须列出插件/实现身份、配置 generation、已生效贡献、延期贡献及其 next-turn/next-session/restart 边界、restartRequired、失败/降级原因和仍绑定的 scope。

默认不承诺热替换：既有 run 保留绑定；Loop 配置在后续 run 装配，代码替换需重启相应 sidecar；工具 schema/prompt 默认新 session 生效；MCP 显式重连须等待在途调用排空并重新发现。只有已声明且验证的能力才能立即生效。禁用、删除文件与运行中实例结束分开显示；不得以 installed/enabled 代替生效成功。

<a id="authority-channels"></a>

### 渠道与 Memory Provider 领域合同

**渠道现有实现**：`ChannelAdapter` 有 start/stop 与可选 deliverCronResult；原生平台由 ChannelAdapterBundle 装配。**目标契约**：提供渠道注册描述（ID、配置入口、能力和生命周期），由宿主装配，不要求新平台修改核心分支。媒体类型、长度限制、编辑/流式输出、交互答复和离线投递各自声明；不支持时返回明确原因或使用声明的文本降级，不悄悄丢失内容。

发送结果区分平台已接受、平台确认送达、失败和未知，附平台消息 ID（如有）；不把 boolean 当通用送达收据。入站以平台/账号/会话/消息 ID 去重，登记保留期限和重启保证；无稳定 ID 时标去重不足。cron 复用同一发送端口和交付记录，adapter 不重跑任务；仅由交付 owner 决定重试。stop 后不接新入站/投递，已接单项排空，未确认发送保留 unknown。

**Memory 现有实现**：`MemoryResolver` 提供 retrieve/captureTurn。**目标契约**：外层装配提供初始化、readiness、可选 prefetch、stop/drain/close 和版本迁移；方法命名与代码绑定待实现，不声称已有公开 API。状态按 provider/project/session scope 分隔，预取有请求身份与来源版本；迟到或过期结果丢弃。检索结果是候选，Context owner 决定注入；captureTurn 读取已确定的会话事实，以原 turn/operation 去重写入自己的记忆存储，不能另写 Transcript。

检索失败按配置声明无记忆降级或拒绝运行；不得用空成功掩盖不可用。捕获失败单独报告，不撤销已保存 turn；未确认写入先查询再决定重试。关闭等待已开始的捕获与迁移，跨 provider 替换仅影响新 scope。迁移保留来源版本、失败状态与原数据；记忆后端不接管 Context revision 或宿主最终结果。

### 配对维护卡示例（目标，非实现证据）

| 场景 | 模块内维护卡 | 跨模块调用卡 |
| --- | --- | --- |
| Loop 插件附加上下文 | 插件 run 实例只算 appendContext 候选；解释器校验 stage，ContextStore 应用；旧 generation 结果无效；snapshot 由宿主保存 | plugin→解释器→Context owner；command；沿用 operation/run，临时注入无持久收据；取消不再应用候选，不由插件重试保存 |
| 插件安装后启用 | loader 管文件发现，装配器管依赖和 generation；管理投影只读实际绑定 | 管理入口→装配 Port；返回已生效/延期回执；旧 run 不换实例；失败列缺失 capability，不能把安装成功当装配成功 |
| 渠道入站及回复 | adapter 管平台连接、消息去重表和发送句柄；去重表声明 TTL/重启保留；stop 排空 | adapter→Gateway.submitTurn 绑定 session/run；Gateway→交付端口携带原交付身份；交付 owner 重试，平台确认不冒充 turn 保存 |
| cron 渠道投递 | 渠道复用发送器；任务执行状态不归 adapter | cron owner→渠道发送 Port；原任务/run 与独立 delivery operation 关联；发送未知不重跑任务 |
| Memory 检索/捕获 | provider 拥有记忆及预取缓存；缓存按来源版本失效；close 等捕获排空 | Context→retrieve 为 query/candidate；宿主→capture 为 command；宿主供已保存 turn 身份，provider 去重自己的写入，不改 Transcript |
| sidecar 模型调用 | model 模块管理 prepared request/stream，显式 settle/close；transport 不保存模型业务状态副本 | Loop→model Port，经 module_call；logical operation 不随 request attempt 改变；取消传 owner、等 stream 清理，断连查状态，禁止双层重试 |

实际接入时将示例中的描述替换为准确方法、字段、版本、deadline、重试上限、资源限制与证据链接；未填项保持 pending，不默认继承其他模块 PASS。

### 后续验收场景（本轮未执行）

| 场景 | 模块内责任 | 跨模块责任 | 预期与未来证据 |
| --- | --- | --- | --- |
| 正常调用 | owner 应用/保存一次 | 身份及收据保持 | 本地/远端同输入同语义的行为测试 |
| 初始化失败 | 逆序回滚已获资源 | 不公布 ready；保留失败阶段 | 故障注入和资源计数，无模型/工具副作用 |
| 并发/重入 | 按声明串行或隔离合并 | expectedRevision/身份不冲突 | 并发调用测试，拒绝覆盖与重复提交 |
| 提交期间取消 | 已开始保存等待确认 | 取消到 owner、清理后结算 | 提交与取消交错测试，不能提前释放 |
| 断连未知 | 保留原操作状态 | 查询原 owner，不自动重放 | 断连前后故障注入，unknown 不变成功 |
| 重复投递 | 去重表与范围明确 | 同逻辑身份只执行一次或报未知 | 重送/重启用例及保证边界 |
| 版本冲突 | 激活前校验 | 两端 capability 不匹配拒绝 | 新旧 peer/插件矩阵 |
| 旧插件恢复 | 默认值及迁移不丢状态 | 宿主按公开合同装配 | 冻结插件从真实发现路径加载 |
| 卸载排空 | stop→drain→dispose | 在途保持原绑定，回执列延期 | 活跃操作卸载测试，不仅 mock dispose |
| 类型一致性 | 领域定义唯一 | wire/validator/SDK/UI 对照 | 未来生成检查、非法输入与映射测试 |

Hermes 参考：[插件兼容与生效](https://github.com/NousResearch/hermes-agent/blob/main/website/docs/developer-guide/plugins/index.md)、[渠道注册](https://github.com/NousResearch/hermes-agent/blob/main/gateway/platforms/ADDING_A_PLATFORM.md)、[Provider 合同](https://github.com/NousResearch/hermes-agent/blob/main/plugins/AGENTS.md)、[Gateway 类型生成](https://github.com/NousResearch/hermes-agent/blob/main/tui_gateway/AGENTS.md)。2026-10-16 读取 main，非固定提交；本节明确的 PilotDeck 规则为适配后的目标合同，不宣称 Hermes 原样使用相同 wire 或 owner。
