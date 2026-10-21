# 阶段5具体发现归并

复用原条款定位，不新增平行业务台账。各项详细符号、命令、失败与交叉签收见A–E.md。

| 原来源 | 发现与处理 | 当前结论 |
| --- | --- | --- |
| P0-27 / V3 类型权威 | Observation与Client互相runtime import；validator唯一移Mapper，保旧export | 已修；A18/18、strict0、emit图0，E Host路径通过 |
| P0-27 / F4 / V4 | SDK已声明字段缺runtime校验 | 已修；C独立17坏shape+1合法18/18与strict0 |
| P0-27 / UNI / 权限事实 | 无效答复先写facts，并发答复与保存失败/清理异常影响unknown | 已修；E真实失败后定向验证，原cause/taskId保留，B/D有限复核 |
| P0-20/21 / TRACK-04 / UNI-06 | 通用观测记录被无依据投影成强类型execution | 已修；D领域narrowing，坏记录incomplete，2/2与strict0 |
| P0-27 / F4 / 恢复准入 | cold known非终态被当作新run资格；旧fixture无真实producer/释放事实 | 错误准入已修，四态拒绝且query保留；cold续接功能仍未实现 |
| V0/V6 构建 | 隔离构建漏动态sidecar/default-factory | 构建命令补齐，重包安装1/1通过；不是生产功能修复 |

冷未决task续接、普通text task followup、AUTH task continuation均不能列完成。warm exact live permissionDecision可继续原run。正确拒绝只是防止错误副作用，不替代恢复实现。该限制已写公开protocols README。
