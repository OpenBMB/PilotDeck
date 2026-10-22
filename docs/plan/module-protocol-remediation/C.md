# C 组修复记录

## 生产写集

本轮 C 组只修改以下生产文件：

- `src/cli/ProjectModelRuntimeBundle.ts`
  - 将 M12 的本地 host 结构契约、provided port 和 registry dependency 从 `unversioned` 改为现有 `ModuleAssemblyRecord` 使用的 host contract version `1`。
  - 删除 `identity undeclared` 伪实现身份，保留 caller-supplied factory 这一真实 host 注入边界。
  - manifest 的方法列表与 `ModelRuntime`、`ModelInvocationProviderRegistry` 的实际公开方法对齐；factory/provider 仍在实际选择后先做方法与 route identity 校验，再注册或发布。
  - manifest observation producer 对齐已有 `RouterUsageObserver` / `RuntimeObservation` 链路；只有共享 sink 和可信 project scope 都存在时标记 `runtime-record`，否则保留 `incomplete`，不把可选 sink 或 custom usage observer 夸大成已闭合历史。
  - 增加可选 `entityObservationSink` 与可信 project scope 的 host 注入类型，仅复用现有 sink，不创建 store、registry、ledger 或 history。
- `src/cli/ProjectRuntimeResourcesBundle.ts`
  - 将既有 project entity sink/scope 传入 `ProjectModelRuntimeBundle`，与同一 generation 的 Router usage producer 使用同一 sink。

测试变更：

- `tests/cli/E-phase1-model-assembly.spec.ts` 更新 M12 manifest 断言，并增加 shared-sink projection 与 implementation identity 反例。

## 事实边界

`RuntimeObservation` 和 `EntityTracking` 公共接口、shared entity store/query、RouterRuntime 的公共装配接口均未由 C 修改。每个 provider attempt 的事实仍由 RouterRuntime 的 accounting callback 交给原有 `RouterUsageObserver.observeRequest`；缺 session/invocation/attempt/project identity 时继续记录 `model.stats.mapping_gap` 为 `result_unknown`，不伪造 `model.attempt`。memory retention、custom usage observer、跨进程 durable history、真实 provider、安装包、浏览器和 Linux/nsjail 未在本轮声称已验证。

Canonical 46 清单在当前 checkout 与可见历史中仍无可追溯证据，本轮不凑数。

## 验证

定向运行使用等价的 source runner，结果为 **19/19 passed, exit 0**：

```sh
pnpm exec tsx --test tests/cli/E-phase1-model-assembly.spec.ts tests/router/C-phase2-model-entity-producer.spec.ts
```

全仓 `pnpm exec tsc -p tsconfig.json --noEmit` 已尝试，但被同一 dirty 工作树中无关改动阻断；首批错误来自 `src/agent/sub/BackgroundSubagentRuntime.ts`、`src/always-on/runtime/DiscoveryFire.ts`、`src/task/runtime/BackgroundTaskRuntime.ts` 及多个已有 fixture/type mismatch，未指向本轮 C 文件。文档中原定的 `dist` 测试命令未执行，因为本轮不重建共享 dist；对两个入口做 bounded closure typecheck 也命中无关的 `src/task/runtime/BackgroundTaskRuntime.ts` `observation` 类型错误。没有调用真实 provider、没有安装或修改 lock/shared dist/node_modules。

E 已对本组 model manifest、local construction/lease/disposal、invalid pre-publication rejection、trusted sink 判定和 query isolation 做只读复签；其 source-final artifact 中本组 19 项源码测试实际全绿。该复签同样不包含真实 provider。

### 最终类型状态

上段全仓检查及两个入口闭包的失败为历史首轮结果，保留不覆盖。其他 owner 冻结后，仅重跑此前被阻断的两个 C 入口 strict dependency closure，实际 exit 0、无诊断；没有重复运行已绿的 19 项：

```sh
pnpm exec tsc --noEmit --target ES2022 --lib es2023,dom,dom.iterable --module NodeNext --moduleResolution NodeNext --strict --esModuleInterop --skipLibCheck --jsx react-jsx tests/cli/E-phase1-model-assembly.spec.ts tests/router/C-phase2-model-entity-producer.spec.ts
```

E 的隔离 candidate 最终生产 emit、30/30 相关回归、UI strict 03、UI build、browser 03、SDK 包外消费均有实际 exit 0 工件。其 source-parity.json 的比较范围为整个 production src，differences=[]；这使候选生产构建证据可对应当前冻结源码，但不等于全仓旧 tests 类型通过。C 本域修复及 E 反向有限复签已完成。

## 独立复签归并

- A：已实读恢复 admission、Handle cleanup failure、文件持久失败 fence、快照复制及 unavailable backup/replay 的生产改动；最终 registry required/requires 完整五方法、catalogue-only 早拒，typed plugin/fork 明示 persisted_fact_only_business_recovery_not_verified。五缺陷及所读 producer/manifest 范围无新增 finding；原生回归和日志支持有界接受，不把 persisted fact 当业务恢复证明。
- B：已实读 GatewayTurnOutcome、DomainModuleAssembly、Cron fire/runtime 及 Workflow cancel/dispose 相关改动，并核最终实际 Port/producer/N/A 矩阵。接受原 owner 的 terminal/unknown/stop/persistence 分类及组合/策略 N/A；已核 freeze-final-third 86/86、loop-query-final-second 9/9。此为所读代码与报告/工件的有限复签，不冒称所有 B 文件逐行重审或独立复跑 110 项。
- D：接受 application factory slot 身份政策及报告/原反例工件对应的五行为、manifest/entity 边界；范围限既已交付的 bounded review，不扩成全部文件逐行或真实 MCP/LSP 外部部署验收。
- E：三项证据归并意见已关闭：source-final 60/62 的 ACP fixture 失败由 source-corrections-03 37/37 supersede；lifecycle-adjacent 29/30 的旧 collector release 预期由 telemetry-channel-final 4/4 更正为保依赖；UI 首红由 candidate-ui-types-03 exit0 supersede。已核最终 candidate build/regression/UI/browser 工件及源码对应；公开 manifest/entity、channel/UI 的接受限已读实现和所列验证，不代替全文件逐行审查或官方 ACP/A2A SDK 兼容认证。

各组重叠测试不相加。原事实 owner 到同 shared sink/授权 query 的已验证适用边界接受；旧历史不可补造与无自有事实的内部组合 N/A 不另计为未实现 producer。官方 ACP/A2A 工具目录、真实平台账号/provider、旧 sidecar、Windows/Linux 隔离等未验项保持外部边界，不据此否定本轮已完成的有界修复，也不宣称 canonical 46 全认证。
