# 阶段5 D组

职责：权限/MCP/执行资源、scope绑定、资源释放与能力边界。

状态：get_goal 实查 null，已创建无预算有界目标“完成阶段5本组协议/实体/解耦唯一实现/AGENTS规范复核，具体缺口修复及最小验证交付”。未创建组级重复心跳；每10分钟心跳由协调唯一维护。

先读主计划和README，登记精确写集、实际目标状态；逐项写原条款、实际符号/caller/owner、现有证据及有效性、发现/修复、最小验证与剩余。不以本组完成代整体通过。

## 精确写集与方法

HEAD 实查 `e109f365761270f87da7155adf3e1043ea366f94`；F2–F4 为当前 dirty 源，原 lock/安装/shared dist 保留。V0 源/包总清单归 E，本表不以旧 HEAD 冒当前实现。应用 execution-discipline；已读根 AGENTS.md，读取 Google TypeScript 与 Clean Code TypeScript 当前文档相关章节。

本轮仅写本表与以下 D 原文件（有具体反例才改）：`src/permission/A2AServerScope.ts`、`src/permission/A2AServerPermissionBridge.ts`、`src/gateway/permission/GatewaySessionPermissionRuleSetRegistry.ts`、`src/mcp/runtime/SessionMcpRuntimeRegistry.ts`、`src/sandbox/SessionExecutionLease.ts`、`src/sandbox/SessionExecutionTracking.ts`。本组测试写集：`tests/permission/D-feature-server-{scope,permission}.spec.ts`、`tests/gateway/D-feature-load-permission.spec.ts`、`tests/mcp/D-feature-recovery-lifecycle.spec.ts`、`tests/cli/D-feature-acp-load-resources.spec.ts`、`tests/adapters/a2a/D-feature-server-resources.spec.ts`。不新增平行 store/registry/retry/history。

只读追踪对应 E `A2AServer`、`ProjectRuntimeRegistry`、`createLocalGateway`、`ProjectSessionRuntimeBundle` 与 A/B 原事实/运行入口；跨文件问题直接交原 writer。复用 `/tmp/pilotdeck-D-feature-20261021` 与原阶段收口的有效工件；先查依赖变化，再跑必要增量 strict/反例，不全仓扫描或全量重测。Windows/旧sidecar 用户暂缓，F1/UI/模型remote Provider 不纳入；真实 provider 仍仅 E 维护累计15 POST未知费用，本轮D零live。
