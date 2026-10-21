# SOP / KM 独立协议审查总报告

基线7246f44ea；本报告由协调归并原A–E正式独立审查，不以协调先前protocol-review.md替代组审。结论：不符合完整协议验收条件。去重后12项：7项P1、5项P2，其中1项P2属于外部安装KM runtime。两项C P1与B完全合并；A/C/D跨组引用不重复计数。全部仅审查，未修生产、旧测试或提交推送；原dirty lock保留。

| 级别 | 原问题ID/审查owner | 独立缺口 | 证据边界 |
|---|---|---|---|
| P1 | A-INT-RECOVERY-01 | SOP节点冷恢复绕过未结算历史准入 | native storage+真实Session/TurnRunner、计数runner；非真实provider重复 |
| P1 | B-P1-01（并C-P1-01） | 取消未排空就终态，迟到真实结果因stale lease丢弃 | 原Runtime HTTP+Host受控执行；取消后effect1 |
| P1 | B-P1-02（并C-P1-02） | executor忽略宿主终态，error误成功、aborted误可重试failed | 原TurnRunner SessionEnd故障及原executor/Runtime反例；同根因不拆计 |
| P1 | D-P1-01 | KM Port unknown被ToolRuntime降为普通失败并给重试方向 | 真实本地socket收body后断连；未证明自动重放 |
| P1 | E-P1-01 | legacy KM被声明兼容新前端，但必需core接口501 | 原生成器/装配/路由；非完整浏览器故障验收 |
| P1 | E-P1-02 | KM Web出口丢写后unknown，与发送前失败同503 | 三类socket断连，fixture owner事实；非真实engine故障收据 |
| P1 | E-P1-03 | SOP写后断连经Gateway/SDK丢unknown | 原Client→WS→SDK，fixture落盘且原owner可查；retryable=false |
| P2 | A-INT-DISPOSE-01 | 首节点清理失败短路其storage及后续节点/runner释放 | 定向dispose故障；非OS泄漏实证 |
| P2 | B-P2-03 | v3同幂等键换requestId得到旧响应身份，被client拒绝 | 内置同request路径不受；未重复状态迁移 |
| P2 | C-P2-03 | legacy KM不同import复用operationId=knowledge | 原Port真实HTTP；未证明backend丢写 |
| P2 | D-P2-01 | Web能力发现/业务请求各重起timeout | 250ms预算下160+160ms约334ms仍200 |
| P2 | D-P2-02 | 外部KM先标cancelled/finished_at，parser仍运行 | 原wheel/SQLite；最终documents=[]，取消写入guard有效 |

## 有限符合与缺证

SOP Runtime/SQLite、KM KernelRuntime/SQLite各有领域权威owner；在已审路径未认定重复业务store。v3原intent恢复、响应scope/revision检查、v4 lease过期unknown拒retry、KM绑定身份与space限制等有有限符合证据，详见组表。不能把多个领域store本身当作第二实现。

完整manifest登记、领域entity→共享sink→统一查询闭环仍有缺证，不记PASS；多租户完整矩阵、强杀/断电、全资源故障排空及真实provider重复不在本轮已证范围。此前正常产品/安装验收有效，但不涵盖上述异常反例，不能据此宣告全面协议合规。

## 修复建议顺序（未启动）

先沿原owner修复宿主终态映射、冷恢复准入及取消/排空；再分别保住ToolRuntime、Web、SDK三条unknown出口。随后处理legacy装配/operation身份、v3幂等响应、deadline与失败清理；外部KM取消需在其原runtime单独修复。所有修复复用原store/receipt/生命周期，不能另建账本或放松身份校验。每项以原反例失败→修复后通过和受影响最小回归作为验收，不重复无关green。

详细合同条款、代码行、命令和原始证据分别见protocol-audit-A.md至E.md。本次审查已完成，心跳停止；修复尚未实施。
