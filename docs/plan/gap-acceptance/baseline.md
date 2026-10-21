# R0最终基线与准备结论

> 2026-10-21修补最终状态：授权内可执行工作已限定收口，见[修补报告](closeout.md)。S1安装及各包结果以该报告为准；下文R0准备与在途记录保留为历史。整体部分验收，M1未通过。

2026-10-21（Asia/Shanghai）。R0只读盘点及协调归并完成，原A–E均回交本轮goal complete；不等于G1–G7执行通过，M1仍未通过。范围依据[计划](../gap-acceptance-plan.md)和[R0授权](README.md)。本轮没有测试、编译、模型请求、安装、生产改动、提交推送或部署。

## 基线与依赖裁定

代码基线`2412469877d8862fc5ae963590dc50cdb81ba257`，分支`standalone_alpha1_clean_1009`，工作树为`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。原pnpm-lock.yaml的419增/415删继续独立保留，不自动纳入提交。

本机Darwin arm64，Node22.23.3。声明及可调用pnpm版本为10.32.1，但安装元数据记pnpm11.25.0；这是“命令版本”和“生成现有安装的版本”两种事实，不是组间矛盾。E结构化核实dirty lock与installed lock相等、与HEAD lock不等。React类型/overrides、supports-color peer上下文及部分semver解析不同，不能因tsx/TS/SDK顶层版本相同就称依赖图一致。现有shared SDK dist早于最终源码，ACP shared dist入口不存在。

协调裁定：保留现有安装作为历史证据环境，不将其认证为提交的可复现安装。下一轮正式动态验收先建立HEAD manifest/lock对应的独立依赖与构建基线；若无法冻结安装，先明确具体冲突，不覆盖原dirty或直接更新依赖。安装/新环境仍须后续授权。可先做不执行代码的driver设计，但不能绕过此门宣布动态包可执行。

## 包级准备结论

| 包 | 当前状态 | 具体前置 |
| --- | --- | --- |
| G1 ACP | 外部缺证＋待准备 | 候选@agentclientprotocol/sdk2.0.0对应stable协议1；未安装、无可运行官方client及驱动。源码CLI可定位，不等于client可用 |
| G2 A2A | 外部缺证＋待准备 | 参考@a2a-js/sdk1.3.0与固定规范1.0已有来源；无运行server peer/驱动/能力工件，tag不推导最新正式发行 |
| G3 provider | 外部缺证＋待准备 | 配置/历史正常与取消证据存在；当前服务版本、可用性、剩余额度未知，原两次调用额度已用完；还需真实SDK→自然工具→trace→持久query同次driver |
| G4 恢复 | 待准备 | 已有真进程退出/继任及SIGKILL证据；新增业务commit/ack-loss、活跃写中断、等待退出、A2A同context两task在第二业务进程的driver尚未创建 |
| G5 平台 | 外部缺证 | jinan40只读可达，Linux5.15/Node22.13/nsjail/rootfs存在；缺合法专用delegated cgroup、规范原件及同基线产物；Windows runner/profile缺失 |
| G6 兼容 | 外部缺证 | 缺冻结旧SDK/peer发行、支持窗口及方向；当前源码build/legacy fixture不能代旧包 |
| G7 日志 | 待准备 | A保存/升级站点、B两个Manager caller等具体动态空格已定位；补测试入口需后续授权。未建立新生产缺陷，已关Gateway/Trace不重派 |
| G8 汇总 | R0准备归并完成 | 后续执行结果仍需按原条款回填，不能现在作最终动态验收通过 |

没有新增动态验收包已满足全部前置。下一步可优先授权独立基线准备和G4/G7具体driver；G1/G2需官方运行端，G3需可见额度及限定请求授权，G5/G6需对应外部输入。各包独立解阻，不要求全部条件齐备再工作。

## 证据纠正与保留

- 恢复不是从零开始：A阶段1有真子进程竞争/继任和残锁拒绝；E有三进程prepared/accepted恢复，但相关SIGKILL发生在writer释放后，不能代活跃写中断。B观测SIGKILL也不是业务副作用恢复。
- E核98个显式临时路径96存在、2缺失；其中一个是示例路径，一个是旧构建目录。不能概括为丢失两份实际测试日志。无raw路径的阶段4结果仅用原执行ID/组文档摘要，不补造raw。
- D原LIFE问题已有修后证据，不重列产品缺陷。旧import/fork测试硬写cgroup=false且未传cgroup，不能只加环境变量冒enforcement。
- Memory close、Task.artifacts、Gateway等级及Trace fanout具体缺口已关闭；历史红项保留但不重新派工。
- 累计树预算F1、ACP load F2、公开产品入口F3、选定A2A扩展F4均与补证分开；R0不启动开发。原Promise不能跨进程复活不是可用测试填平的功能。

## Goal与交付记录

| 组 | 本轮交付 | complete依据 |
| --- | --- | --- |
| A | [R0-A](R0-A.md) | 文档§7实际工具返回，updatedAt1792554701 |
| B | [R0-B](R0-B.md) | 原会话本轮最终交接报告complete，工具报告627521 tokens/486秒；文档尾部预留补记尚未更新，不将该历史将来时当新在途任务 |
| C | [R0-C](R0-C.md) | 文档§8实际工具返回updatedAt1792554843，本次wait快照completed/idle |
| D | [R0-D](R0-D.md) | 文档实际工具返回updatedAt1792554643 |
| E | [R0-E](R0-E.md) | 原会话本轮最终交接报告complete，工具报告499489 tokens/562秒；文档§7将来时未回填，最终消息覆盖，仅记录来源不代改组表 |

各组原工具用量保留其报告值，不用来推算测试成本。协调未创建goal、未为补文档将来时重开已完成组任务。原60来源映射及包级断言索引见[最终矩阵](matrix.md)。R0交付后删除本心跳，不进入R1/F/阶段5；M1、阶段3与阶段4原部分验收结论不变。

> 后续ACP title在途取消与file_artifacts明确拒绝后的正常关闭已获attempt22真实CLI exit0及定向负例验证，见closeout.md末节。原退出1保留历史，artifact功能仍不支持，整体外部缺证不变。
