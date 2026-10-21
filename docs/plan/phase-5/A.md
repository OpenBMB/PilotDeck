# 阶段5 A组

职责：Factory/Transcript/ContextStore/恢复事实、实体身份与原commit、冷恢复与唯一状态owner。

状态：实查get_goal=null，已创建无预算阶段5有界goal，active。实际HEAD为`e109f365761270f87da7155adf3e1043ea366f94`，F2–F4仍是dirty源码，V0最终包对应由E冻结。

## 精确写集

本组表`docs/plan/phase-5/A.md`；生产修复仅原owner文件`src/cli/ProjectSessionFactory.ts`、`src/session/events/A2AObservation.ts`、`src/session/storage/ProjectSessionStorage.ts`、`src/session/resume/resumeAgentSession.ts`、`src/session/transcript/TranscriptEntry.ts`、`src/session/index.ts`及确有反例的原A Context/Commit文件。先只读定向核查后按具体发现登记实际改动；不扩大无关重构。

定向测试原入口`tests/session/A-feature-load.spec.ts`、`tests/session/A-feature-a2a-server.spec.ts`；如需新增跨边反例使用`tests/session/A-phase5-contract.spec.ts`。不跨写E Registry/adapter/mapper、B运行、D权限/MCP或总表。

## 复核顺序

1. 权威Runtime与entity合同、AGENTS及Google TS/Clean Code相关章节映射实际caller/owner/commit与恢复。
2. 原F2–F4事实/Factory新增状态容器及跨边：读取→原writer→receipt→projection→Gateway/SDK；缺失/未决/断连/释放失败定向核。
3. ContextStore/CommitReceipt沿原证据复用，核现dirty是否影响；只补真实缺口的最小反例与修复。已有green不重复全跑。
4. 记录原条款、实际符号、证据路径及未核范围；本组完成不代整体PASS。

先读主计划和README，登记精确写集、实际目标状态；逐项写原条款、实际符号/caller/owner、现有证据及有效性、发现/修复、最小验证与剩余。不以本组完成代整体通过。
