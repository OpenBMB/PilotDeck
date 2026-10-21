# 阶段3限定收口

2026-10-21 02:00（Asia/Shanghai）。P0-22–25本轮已分配本地实现及适用定向验证收口，整体部分验收，首里程碑未通过。依据本阶段README、acceptance及A–E原记录；历史失败保留，重叠测试不合计。

- 22：独立Transcript格式版本、严格读取与显式备份升级、插件版本迁移/成功快照双锚点、fork能力事实与官方stdio恢复已交；任意历史文件/执行世界恢复未认证。
- 23：原等待owner身份/代次/scope、终态有限窗口同答确认与冲突拒绝、原receipt冷确认、消费后ack失败不悬空已交；业务consumed、跨重启原Promise和窗口外exactly-once不可用或未认证。
- 24：独立Context/配置数据、原身份幂等、子原terminal引用与父Inbox持久、资源借用及并发drain、usage不重账、每run maxTurns、每请求显式output上限、绝对deadline均已交。B最终deadline13/13、strict0及相邻回归，A native入队冷读、D工具5/5、E stdio4/4分开采用；受控warm与native冷读不是一次native warm完整端到端。
- 25：原runtime publication回执、实际generation与延期/重启边界、空skills过滤、原renderer降级已交；冻结旧minor/任意renderer全集未认证。

C最后只读核对确认无已声明树累计tokens/cost入口被静默接受，旧maxBudgetUsd/taskBudget等在SDK/Gateway及组织入口已拒绝。累计预留/并发额度分配/退款仍unavailable，ME490不全量通过；无需为不存在的API添加泛化未知字段拒绝或第二ledger。

真实provider、Linux/cgroup、Windows、冻结旧peer/旧发行及前阶段外部缺证不继承为通过。新descriptor严格旧reader兼容未认证；局部测试不能升级为部署或完整迁移结论。旧goal blocked及工具不能恢复/改objective限制保留，不假complete。

允许阶段4不依赖上述缺证的版本/合同与原Port映射准备。涉及累计树预算、不可恢复等待或未支持远程执行的能力必须明确不可用，不能因进入4消除边界。阶段4实际实现先锁标准版本、精确writer及最小验证；不部署、不安装新环境、不自动提交推送、不进入5。
