# SOP/KM 协议缺口修复启动

用户2026-10-22明确授权原会话修复并启用心跳。基线7246f44ea，依据protocol-audit-summary.md去重12项。各组实际get_goal，旧实质完成才complete，complete/null才创建新有界无预算goal；协调不建goal。自主修复、最小反例回归、具体跨组交接；不逐批批准。

## 唯一writer与任务

- A：A-INT-RECOVERY-01、A-INT-DISPOSE-01。SopNodeSessions及原session/Factory/恢复owner；SopAgentLoop整文件仍B唯一writer，外层dispose修复直接交B。报告A.md。
- B：B-P1-01、B-P1-02、B-P2-03及A交接的SopAgentLoop外层清理。原src/sop与packages/sop-runtime（SopNodeSessions除外）、SopExecutionClient归B，E所需发送后unknown字段由B实现再交E。报告B.md。
- D：D-P1-01工具unknown（本轮明确授权ToolRuntime及tool/protocol/errors唯一writer），C-P2-03原domainPorts legacy operation身份，以及D-P2-02外部KM取消原runtime。外部源码先登记准确root/HEAD/dirty/精确文件，保无关改动；只沿既存KM源修并隔离wheel验证，禁止改共享安装。报告D.md。
- E：E-P1-01、E-P1-02、E-P1-03及D-P2-01。原UI装配/Web router/Gateway/SDK唯一writer，SOP Client由B写。legacy兼容须实接通原承诺，不能仅移除声明当修复完成。统一产品/安装/浏览器受影响验收。报告E.md。
- C：独立合同复核、原反例移为独立专项及跨组复签，唯一新增测试先登记名称，不抢A/B/D/E生产。核12项关闭和manifest/实体观测缺证是否因本次变更受影响，不无限扩展审查。报告C.md。

先各组登记精确写集及协议方案；交叉文件以以上整文件writer为准，直接交接。取消需停止接纳、排空及unknown，不能伪造已停止；冷未决不得重放；终态映射以真实host结果为准；unknown在工具/Web/SDK均保留且不建议盲重试。保身份校验和原store/ledger，不第二实现。外部KM取消写入guard保留。每项原反例修复后复验及受影响最小回归，保首失败；临时证据改稳定artifact目录。C独立签；E产品候选含最终修复，不用旧green代新路径。

本轮不commit/push/deploy、不provider调用，不动原dirty pnpm-lock/shared dist/node_modules，不采购。允许外部原KM源精确修复、独立构建/wheel安装（既有隔离环境范围），不改系统配置。F1/Windows/旧sidecar原排除保持。只因明确外部条件阻相关项，不无限轮询。每10分钟监督，无变化静默；12项与受影响验收闭环后协调总报删心跳，未完成/缺证不得PASS。
