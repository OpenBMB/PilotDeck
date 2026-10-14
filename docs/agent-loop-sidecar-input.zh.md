# AgentLoop sidecar 扩展输入

生产执行仅使用 sidecar，默认 stdio，可选 TCP；native 配置会报错。
宿主保留 session、checkpoint、模型状态、权限与持久化 ownership。

## 输入边界

`AgentLoopInput<E>` 保留目标工作区既有的 `turn`、`policy`、
`execution` 和分组 `host`。模型覆盖位于 `policy.modelOverride`；
workspace/storage 元数据位于 `execution`。
`extensions?: Readonly<Partial<E>>` 承载动态业务字段，
运行时边界使用 `AgentLoopRuntimeInput`，由注册的 parser 收窄 unknown。

## 注册与调用

```ts
const retrieval = defineAgentLoopExtension({
  key: "app.retrieval",
  parseInput(raw: unknown) {
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw <= 0) {
      throw new Error("topK must be a positive integer");
    }
    return raw;
  },
  bindTurn(topK, context) {
    return {
      modules: { ...context.modules, context: createRetrievalPort(topK) },
      dispose() { /* release turn-owned resources */ },
    };
  },
});
const factory = createAgentLoopSidecarRuntimeFactory({
  connect,
  extensions: [retrieval],
});
const runner = factory(runtime);
runner.run({
  turn: { sessionId, turnId, messages },
  extensions: { "app.retrieval": 5 },
});
```

上述 `createRetrievalPort` 为应用提供的适配函数。
从数组注册推导 key/value 类型；也可显式使用
`AgentLoopExtensionInputs<typeof definitions>`。
经 TurnRunner 调用时由 `TurnRunnerOptions.extensions` 传递本轮参数。

## 生命周期与失败

注册时拒绝空或重复 key，执行时拒绝未知 key。
先解析全部本轮参数，再按注册顺序绑定；未提供参数的扩展不启用。
每个绑定看到上一绑定的只读模块视图，扩展不得修改共享 port 或配置。
模块视图为浅冻结，扩展负责本轮私有状态及其资源。
正常结束、取消、迭代器提前关闭和部分绑定失败均逆序清理，
单个清理失败不会阻止其他资源释放。

扩展参数、AbortSignal 和 host callbacks 不序列化到 sidecar wire。
扩展在宿主装配现有协议模块，不增加 Gateway/SDK 字段。
子代理继承部署工厂和扩展定义，本轮参数由子轮显式提供，
不自动继承父轮参数或可变绑定。
