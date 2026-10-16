# Agent Runtime 架构契约

状态：四阶段实现已接入（2026-10-15）。ContextStore、逐操作收据、可协商观测与 trace CLI 的实际验收和限制见[实施证据](agent-runtime-evidence.zh.md)。

本文规定 Agent Runtime 的状态所有权、消息变更、执行身份和完成边界。[迁移方案](agent-runtime-migration.zh.md) 定义落地次序与验收门槛；[生命周期 unit 协议](lifecycle-units.zh.md) 继续描述当前执行器。本文不改变外部插件 API v2、公开 AgentEvent 或现有模块 wire protocol。

## 1. 当前基线与目标边界

| 方面 | 当前实现 | 目标 |
| --- | --- | --- |
| 生命周期 | Loop 插件、Steer、固定提交与宿主 units 已有进程内清单和订阅 | 沿用执行器，关联状态变更及跨进程日志 |
| 消息修改 | ContextStore 统一应用；插件与恢复只计算候选 | 每个 Loop Context 实例只有一个逻辑写入 owner |
| 持久化 | 宿主 writer/端口保存，commitTranscript 关联同 entry 事实与收据 | 旧 void callback 保留 confirmation-only 兼容 |
| 模型日志 | 已有 logicalCallId、requestLogId、requestId、attempt 和请求/响应记录 | 将现有记录关联到 Context 版本与实际变更 |
| 传输观测 | 协商 runtimeObservation v1，独立有界信封与 JSONL collector | CLI 分别报告关联完整性与可重建性 |

当前事实依据：[Loop 输入和持久化端口](../../src/agent/loop/AgentLoopInput.ts)、[writer](../../src/session/transcript/TranscriptWriter.ts)、[生命周期事件](../../src/agent/lifecycle/lifecycleUnits.ts)、[模型日志](../../src/storage/invocationStorage.ts)、[传输观察器](../../src/agent/modules/transport/sidecarTransportObserver.ts)。观察器不承担业务保存或运行调度。

## 2. 状态所有权

| 状态 | 写入 owner | 其他模块权限 |
| --- | --- | --- |
| Transcript、输入接受事实、最终结果 | 宿主 recorder/writer | 提交命令并取得确认，不能直接修改历史 |
| Context | 每个运行的 ContextStore | 深只读快照、类型化操作 |
| Request | 请求构建器及 provider 适配器 | 每个实际调用 attempt 固定自己的输入快照 |
| Turn 执行与结算 | TurnRunner / AgentSession；运行占用由现有 Handle 管理 | 使用窄能力，不持有可变 Session |
| 模块私有状态 | 模块本身 | 通过版本化 snapshot 恢复 |
| 观测记录 | 运行时观测服务 | 使用注入 logger/span/sink，不修改业务状态 |

“唯一 owner”指每个状态实例的逻辑写入入口，不要求跨进程共享对象或设置全局单例。模块可纯函数计算候选消息，但应用到权威 Context 必须通过 store。私有状态快照不能包含可修改的 Context 别名。

### 三种消息集合

- **Transcript** 是已接受、已保存的会话事实。修订与压缩保存新的事实/边界，不静默重写历史。
- **Context** 是 Loop 当前工作上下文，可以含未写入 Transcript 的临时提示；追加、替换、压缩均需记录来源。
- **Request** 是某次模型调用的输入投影。规范化、消息合并、媒体物化和 provider 转换均属请求变换，不因此反向修改 Context。

请求绑定 `(contextId, revision)`；请求级插件修改也记录变换来源。canonical request 与 provider 实际请求分别固定并关联。重试若修改请求，生成新的 attempt 快照，不覆盖上一次实际发送内容。Context 版本不能单独重建 provider 请求，需同时保存请求变换和实际请求记录。

## 3. Context 修改契约

以下 TypeScript 为契约摘要；实际类型见 `src/agent/runtime/context/ContextStore.ts`。`CanonicalMessage` 沿用现有类型。DeepReadonly 指递归只读，运行时复制/冻结隔离，不能仅依赖 TS 修饰符。

```ts
type DeepReadonly<T> = T extends object
  ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

type MessageRef = { messageId: string; version: number };
type ContextMessage = MessageRef & {
  value: DeepReadonly<CanonicalMessage>;
};
type ContextSnapshot = {
  contextId: string;
  revision: number;
  messages: readonly ContextMessage[];
};
type SourceMapping = {
  outputIndex: number;
  sources: readonly MessageRef[];
};
type ContextOperation =
  | { type: "append"; messages: readonly CanonicalMessage[] }
  | { type: "replace"; messages: readonly CanonicalMessage[];
      sources: readonly SourceMapping[] }
  | { type: "compact"; messages: readonly CanonicalMessage[];
      sources: readonly SourceMapping[]; commitReceiptId: string };
type MutationAttribution = {
  operationId: string;
  parentOperationId?: string;
  unitInvocationId?: string;
  actor: string;
  reason: string;
};
type MutationReceipt = {
  mutationId: string;
  contextId: string;
  operationId: string;
  beforeRevision: number;
  afterRevision: number;
  added: readonly MessageRef[];
  removed: readonly MessageRef[];
  updated: readonly { before: MessageRef; after: MessageRef }[];
  commitReceiptId?: string;
};
interface ContextStore {
  snapshot(): DeepReadonly<ContextSnapshot>;
  apply(operation: ContextOperation, attribution: MutationAttribution,
    expectedRevision: number): MutationReceipt;
}
```

### 应用和身份规则

1. store 独占 revision 分配；校验、记录内存变更事实与状态替换作为一次同步应用完成。每个成功操作增加一次 revision，失败不改变 revision，记录独立失败事实。expectedRevision 不匹配拒绝应用，不能静默覆盖并发变更。
2. 消息身份放在运行时跟踪信息中，不加入模型可见文本。载入已有历史时，以 entry 身份及 entry 内位置记录到 messageId 的映射；没有持久身份的输入使用 context 实例与位置分配身份。重复内容分别编号，不按文本内容合并。
3. 单一来源且确认为同一逻辑消息时，保留 messageId；内容变化增加 version，不变则沿用。一个来源生成多个输出、多个来源合并、压缩摘要均创建新身份并记录来源边。没有明确映射的替换按移除与新增处理，不通过对象引用或文本相似度猜测。
4. contextId 标识本次上下文实例；revision 只在该实例内有序。恢复时记录与旧快照的映射；缺少原映射时创建新实例并标记历史链不完整，不宣称跨重启身份稳定。
5. 输入操作和快照均隔离嵌套数组、content block、metadata，禁止外部修改绕过 store。追踪包含消息顺序和来源；纯请求变换不得冒充 Context mutation。
6. 配对规则按边界校验：拒绝无对应调用的工具结果、重复结果等非法投影，但允许已提交调用尚待执行/确认的中间状态。工具批次收尾或确定终态时检查应有结果；取消补偿经同一修改入口执行，不强制每次 append 都已完全配对。

### 保存和投影

持久操作按“校验候选 → 调用宿主保存 → 确认收据 → 应用 Context → 发布对应事实”推进，等待保存期间不能让其他写入越过该操作。`apply` 不负责发起网络保存。临时上下文注入没有 commitReceiptId，不能显示成已落盘。

若保存成功后投影失败，记录 `committed_projection_failed`，保留收据与目标版本，由 owner 恢复/核对投影；不因投影失败再次保存。若保存结果未知，保持 unknown，查询原操作状态，不生成 applied/committed 成功事实。压缩先保存替换边界与替换内容，再替换工作上下文。

## 4. 身份与统一观测

| 身份 | 含义与兼容要求 |
| --- | --- |
| sessionId / turnId | 沿用宿主会话和用户轮次，不把模型迭代当成 turn |
| runId | 沿用宿主传给 sidecar 的执行身份；宿主缺省观测 ID 不擅自覆盖它 |
| operationId / parentOperationId | 逻辑操作及父操作；子操作有自己的 ID，重试不更换逻辑 ID |
| requestId / attempt | 沿用现有请求域含义；注明属于模块 RPC 还是 provider 请求，不能混用 |
| unitId / unitInvocationId | 行为定义与单次执行；旧 unit 事件的 invocationId 映射到 unitInvocationId |
| modelInvocationId / logicalCallId | 旧模型 invocationId 保持模型调用含义；与日志 logicalCallId 建立显式映射，不假定相等 |
| traceId / spanId / parentSpanId | 调用关系；业务 ID 不直接用作 span ID |
| eventId / producerId / producerSequence | 事件去重及单生产者顺序；producerId 包含进程实例身份，重启使用新身份 |

身份来源以[模块协议](../../src/agent/modules/protocol.ts)为准。run 可以有多个并列操作；关联关系是父子图，不通过字符串前缀推断。旧记录保留原字段及来源，适配器新增规范化字段。

```ts
// 实际接口摘要；字段按边界存在，不制造虚假 unit 或业务身份。
type RuntimeCorrelation = {
  traceId: string; spanId: string; parentSpanId?: string;
  sessionId?: string; turnId?: string; runId?: string;
  operationId?: string; parentOperationId?: string; attempt?: number;
  unitId?: string; unitInvocationId?: string;
  modelInvocationId?: string; logicalCallId?: string;
  requestId?: string; requestDomain?: "module" | "provider";
  contextId?: string; contextRevision?: number;
};
type RuntimeRecord = {
  schemaVersion: 1;
  eventId: string; producerId: string; producerSequence: number;
  timestamp: string;
  kind: "lifecycle" | "mutation" | "commit" | "diagnostic" | "request";
  name: string;
  correlation: RuntimeCorrelation;
  data: Readonly<Record<string, unknown>>;
};
interface RuntimeLogger {
  log(level: "debug" | "info" | "warn" | "error",
    name: string, fields?: Readonly<Record<string, unknown>>): void;
}
interface RuntimeSpan {
  correlation: Readonly<RuntimeCorrelation>;
  end(outcome: "completed" | "failed" | "cancelled" | "unknown"): void;
}
interface RuntimeObservationSink {
  emit(record: RuntimeRecord): void;
  flush?(): Promise<void>;
}
```

运行时创建关联上下文、span 与 logger，模块只提交名称及业务字段；禁止业务字段覆盖身份。可用 AsyncLocalStorage 辅助继承，但 sidecar 必须显式传递。耗时使用本地单调时钟；跨进程依靠父子关系、producerSequence 和提交事实定位顺序，时间戳仅辅助展示。

### 三类证据的保证

| 记录 | 创建者与用途 | 失败边界 |
| --- | --- | --- |
| 生命周期观察 | 执行器生成 started/结束/skipped | sink 或订阅者异常隔离，不改变执行结果 |
| 修改与提交事实 | Context owner / 持久化 owner 生成 | 内存修改与其内存记录共同应用；必需持久提交事实进入 owner 的保存契约 |
| 诊断日志 | 注入 logger 生成 | 输出失败不覆盖主错误，记录丢失/降级状态 |

RuntimeObservationSink 只负责事实的观测副本，不是业务事务提交端口。统一格式不意味着统一失败策略。精确恢复所必需的提交事实不能靠异步监听补写；若无法与业务保存共同确认，该能力必须标记不足。

## 5. 提交与完成契约

| 事实名称（内部观测词汇） | 可证明的边界 |
| --- | --- |
| operation.applied | 指定 Context revision 已应用，不证明保存 |
| operation.committed | 指定逻辑操作保存成功，取得对应收据 |
| loop.finished | Loop 返回确定结果，不证明宿主最终保存 |
| turn.committed | 宿主最终结果已保存 |
| turn.settled | 必需清理退出、实际运行占用可释放；不能提前在 unit 结算闭包返回时冒认 |
| delivery.drained | Gateway 自有持久化与交付已排空 |

这些名称不新增或重命名公开 AgentEvent。现有 `turn_completed → session_ended` 顺序和 Gateway 完成屏障保持不变。unit completed 只说明该操作完成；取消请求不说明资源已排空；结果提交最多尝试一次，unknown 不转换为确定终态。确认后交付失败仍单独诊断，不重写已保存结果。

提交收据包含 receiptId、operationId、提交 owner、明确的持久 entry 引用及确认状态。原 writer 方法保留 void；适配器通过本次 append 的 entry 确认，必要事实随同一 entry 保存。`snapshotState()` 是整个 writer 的当前状态，不能在并发写入时冒充本次操作收据。

适配器优先使用 owner 返回的明确收据。旧端标记 `confirmation-only`（确认返回但无逐操作收据）或 `unknown`，不得伪造 entryId/序号；无持久化能力的路径标记 `not-persisted`。收据不是自动 exactly-once 保证，去重和状态查询仍由原 operation owner 负责。

## 6. 四个贯穿示例

### 正常请求

宿主接受输入 → 保存 accepted_input 并记录收据 → 初始化/更新 Context → 执行插件 → 固定 Context revision → 请求构建和 provider attempt 日志 → 保存助手消息 → 更新 Context → Loop 返回 → 宿主保存最终结果 → 必需清理退出 → Gateway 排空。每个业务保存只由一个 owner 执行，观测服务复制其事实。

### 临时提示与压缩

插件 appendContext 产生 mutation A，无持久收据；模型请求关联 revision A。压缩生成候选及来源边，宿主保存压缩边界和替换内容，成功后产生 mutation B 与对应收据。下一请求指向 revision B。请求合并消息只产生请求变换记录，不能反向覆盖 A/B；查询展示哪些变化仅用于上下文、哪些已保存。

### 提交期间取消

开始保存工具结果后收到取消：记录取消请求，继续等待已有保存完成。成功则应用对应 Context、记录 committed/applied，再执行必要补偿与清理；结果不确定则保留 unknown。不 race 提前释放 writer、Turn 或运行占用，不重试已成功保存的结果。日志 sink 失败仅使追踪降级。

### sidecar 断连

同一 operation 等待宿主提交响应时断连：查询宿主 operation ledger 的原逻辑身份。已确认可恢复收据和投影，无法确认则保持 result_unknown。观测通道恢复按 producerSequence 去重/标缺口；收到 completed 日志不能替代持久化查询。最终查询同时显示业务结果状态与追踪完整性，两者互不推导。

## 7. 模块接入模板与验收

逐模块唯一 owner、内部单元、跨模块交接与验收状态统一维护在[迁移方案模块台账](agent-runtime-migration.zh.md#4-逐模块边界与验收台账)，使用稳定 M/X ID。新增职责先登记，不能另建相互冲突的责任表。模块内部须逐项填写维护卡，明确状态权限、输入输出和异常清理；未完成唯一 owner 与交接门禁不得标记已验证。

每个新模块填表，既有执行器不必合并：

| 项目 | 必填内容 |
| --- | --- |
| Owner / scope | 状态唯一 owner，session/turn/iteration 或明确私有作用域 |
| Trigger | 阶段、调用入口及排序要求 |
| Inputs / capabilities | 只读输入及允许调用的窄能力 |
| Mutations | Context 操作、Transcript 提交、Request 变换及私有状态 |
| Commit boundary | 保存事实、收据能力、投影顺序 |
| Cancellation / retry | 排空方式、幂等身份、未知结果核对 owner |
| Observability | unit/model 身份映射、span、变更/提交事件、日志及完整性 |

验收必须证明：消息变更可归因、修改不绕过 owner、请求版本可定位、提交与清理不混淆、跨进程日志可关联。精确重建需要初始快照、变更内容/顺序及请求快照；仅有 ID、长度或诊断日志不满足重建要求。迁移测试与兼容策略见[迁移方案](agent-runtime-migration.zh.md)。

## 模块与实体协议试点

全局代码模块职责、审核状态和冲突登记见 [模块台账](module-responsibilities-review.zh.md)；Session Execution Provider 的增量试点见 [实体/模块/SDK 契约](module-entity-contract.zh.md)。试点尚未完成全生命周期及真实 nsjail 验收，不代表四阶段迁移或逐模块审查完成。


## 模块内与跨模块合同的适用边界

[模块内与跨模块契约补全](module-entity-contract.zh.md#模块内与跨模块契约补全) 规定组件 owner、依赖与资源树、方法语义、版本迁移、请求重建及实体查询；[维护卡与双层验收矩阵](module-responsibilities-review.zh.md#模块内与跨模块维护卡补充规范接入未验收) 将内部组件承诺与跨模块 Port 承诺对应。两份规范均不改变本文件的 ContextStore、宿主持久 owner、operation-bound receipt 和完成屏障。

模块内部实现必须能兑现对外合同：候选不能直接写权威状态，借用句柄不能由消费者提前释放，内部并发失败不能让外部提前收到排空成功。跨模块命令的结果确认、持久提交与观测副本分别解释；部分成功和未知结果由原 owner 核对，不由 adapter 或 SDK 补业务状态机。

临时 Context 不强制写成 Transcript；若要声明请求可精确重建，必须保存对应来源、变换、canonical request 和 provider attempt 的实际输入。记录缺失返回不可重建，不能由观测完整推导业务完整。强制持久重建能力须由 profile 明确声明，不能把现有可选观测隐式改成提交前置条件。

上述内容是新增规范及后续验收要求，不表示 schema、持久迁移、实体分页或全模块接入已经实现。本次仅更新 Markdown，既有试点证据和未完成项保持原状态。
