# 阶段2 E 组

状态：已派范围，待本组核实 goal/逐来源与首次交付。唯一 writer：原 E 会话。

有界目标：P0-20 观测/trace/query 牵头；P0-21 统一实体查询/SDK 牵头；P0-29 联合入口牵头。

沿阶段1 E 整文件 writer：RuntimeObservation/TraceStore/EntityTracking 等既有 M19/M20 owner、transport/composition/Gateway/SDK。先核旧 writer 例外，再改动。scope root 注入共享副本、双 project 同 ID 隔离、flush loss 不丢/child remote barrier；查询能力/export/cursor/授权/默认脱敏/重启 gap，至少两真实领域源。同一共享文件始终 E，领域 producer 交 A–D。

遵循 [总表](README.md)。开始前在此记录 get_goal 真实结果、原来源行、精确文件 writer、依赖与最小验证。无法恢复旧 goal 不伪 complete，不阻止已授权可执行工作。
