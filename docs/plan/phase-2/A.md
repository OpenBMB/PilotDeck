# 阶段2 A 组

状态：已派范围，待本组核实 goal/逐来源与首次交付。唯一 writer：原 A 会话。

有界目标：P0-32 产物归因与辅助存储；P0-20/21 宿主实体源及 P0-29 宿主交接。

沿阶段1 A 整文件 writer：session/storage/task/宿主 AgentSession、TurnRunner、metadata 与附属产物。实际 owner/来源归因或显式不完整；finish 一次、辅助/fork 失败不改主结果；向 E 提供原实体只读来源，不创建第二 store。

遵循 [总表](README.md)。开始前在此记录 get_goal 真实结果、原来源行、精确文件 writer、依赖与最小验证。无法恢复旧 goal 不伪 complete，不阻止已授权可执行工作。
