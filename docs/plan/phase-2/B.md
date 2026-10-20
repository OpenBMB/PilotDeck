# 阶段2 B 组

状态：已派范围，待本组核实 goal/逐来源与首次交付。唯一 writer：原 B 会话。

有界目标：P0-19 请求来源与精确重建牵头；P0-20 Loop producer；P0-29 Loop 交接。

沿阶段1 B 整文件 writer：Loop、Context/request preparation、compaction 与插件。canonical→Context→attempt 变换映射；opaque 无内容/映射明确 gap，不能由 refs 猜完整。provider 编码交 C、查询/公共传输交 E。

遵循 [总表](README.md)。开始前在此记录 get_goal 真实结果、原来源行、精确文件 writer、依赖与最小验证。无法恢复旧 goal 不伪 complete，不阻止已授权可执行工作。
