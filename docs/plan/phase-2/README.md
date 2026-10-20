# 阶段2执行总表

2026-10-20 用户明确确认阶段1交付收口，授权 commit 并推进阶段2。阶段1提交：`43bc9a502`；原缺证/失败见[收口报告](../phase-1/closeout.md)，不抹掉或自动认定通过。唯一总表 writer：协调。

## 范围与门禁

仅 P0-19/20/21/29/32，以及这些子项必需的 P0-28/30；不启动阶段3–5，不开放搜 bug。来源为[阶段0正文及逐行附录](../phase-0-work-items.md)、[权威合同](../../architecture/module-entity-contract.zh.md)及原阶段1 writer/裁决。

| 项 | 牵头 | 交付/验证门禁 | 依赖 |
|---|---|---|---|
| 19 | B；C provider 编码 | canonical/Context/实际 attempt 逐变换映射；opaque/no content 显式 gap；profile/emptytools/Responses 只按实际合同裁决与复验 | 15/16 已交，证据边界保留 |
| 20 | E；A–D producer | scope root 共享副本、双 project 同 ID 隔离、child/remote 结束屏障、flush loss、scope reasons；观测不得改变提交 | 10；领域 writer 交接 |
| 21 | E；各真实领域源 owner | SDK capability/export/cursor/授权scope/默认脱敏；至少两真实领域源同 sink；重启 gap/持久范围明确；缺源不能返回空历史冒充不存在 | 19/20；可先做独立能力/隔离部分 |
| 32 | A；D 执行 fork | 同 workspace 双 owner 不混归因；finish 一次；辅助存储/fork 失败不改主结果；title 沿18、drain沿12 | 03/12/13，MC-05 写点核对 |
| 29 | E 联合入口；各组分域 | 最终源码 stdio/TCP/CLI/SDK 同链；TS/schema/handler/SDK/新旧 peer；UNI01–08、X01–15、四场景及原十场景逐项证据，63/126 映射不丢 | 01–21/28/32；缺证不宣布里程碑通过 |

各组第一轮建立本组原来源逐项表与精确文件 writer 清单，然后直接实现第一个无依赖子项并定向验证，不只写计划。沿阶段1整文件 owner（例外优先于目录）；跨组先在本组文档列所需签名/文件交协调，禁止争抢写。公共传输/SDK E、模型 C、Loop B、宿主 A、执行 D。新增文件按所属领域登记后再写；无法确定 owner 的文件先读不写。

## 验证与完成

本地 stub、真实传输、真实 provider、Linux隔离、持久重启、旧发行兼容分别报告；不复用旧728或无原工件数字为通过。Node22、pnpm10.32.1，构建只写各组隔离目录。已授权现有环境可用；不买资源、安装/部署、不推送。上一批 provider 两次额度已耗尽，不自行新增调用额度。新改动维持 catch 日志与原错/fallback/取消语义。

P0-29 先建缺证矩阵，可独立补现有环境证据；失败回原条款，不自动扩开发。cgroup/规范原件/冻结旧peer/Windows 动态缺证继续保留，仅阻断适用项，不阻断全阶段独立工作。

## Goal 与协调

协调不创建自身 goal。A–E 各自调用 get_goal 并在组表记录真实 objective/status/工具结果；无未完目标时创建本组有界实现 goal（不设 token 预算）。旧未完目标不能假 complete；工具不支持恢复/改 objective 时记录限制并继续本次明确授权的可执行工作。完成仅以本组分配实现与适用验证为准。

阶段2未验收；阶段3–5未授权。每组更新自己的 A.md–E.md，协调维护总表/裁决和依赖。保留所有 dirty 与原失败；后续提交由协调按用户本次范围管理，不由组会话自动提交。
