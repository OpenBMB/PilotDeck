# 阶段5 E组

职责：适配/SDK/CLI/Registry/Bundle/查询投影、V0源与包证据及V6联合入口。

状态：执行中。2026-10-21实际`get_goal`返回null，已创建无预算有界目标“完成阶段5本组协议/实体/解耦唯一实现/AGENTS规范复核，具体缺口修复及最小验证交付”。沿execution-discipline执行定向复核；心跳由协调维护，本组不重复创建。

## 精确写集

本轮文档只写`docs/plan/phase-5/E.md`。先只读核本组原生产文件：`src/adapters/acp/{AcpGatewayAdapter,AcpStdioTransport,GatewayAcpContentProjector}.ts`、`src/adapters/a2a/{A2AClientAdapter,A2AContentMapper,A2AServer}.ts`、`src/cli/{ProjectRuntimeRegistry,SessionA2AOperation,createLocalGateway,pilotdeck-acp,pilotdeck-a2a}.ts`、`packages/sdk/src/{a2a,index,catch-logging}.ts`、`src/composition/catchLogging.ts`、root/SDK manifests、`scripts/prepare-protocol-package.mjs`与`packages/protocols/README.md`。具体修复只在本表先登记后写；A Factory/原facts、B运行helper、D权限/MCP保持原writer，跨边只读后直接交接。

既有关键测试只读复用：`tests/adapters/acp/E-F2-load.spec.ts`、`tests/adapters/a2a/E-F4-cancel-unknown.spec.ts`、`tests/gap-acceptance/E-F234-installed.spec.ts`及A/B/C/D已签收证据。新增/修改测试如必要另列精确路径，不写shared dist、node_modules或原dirty lock。

先读主计划和README，登记精确写集、实际目标状态；逐项写原条款、实际符号/caller/owner、现有证据及有效性、发现/修复、最小验证与剩余。不以本组完成代整体通过。
