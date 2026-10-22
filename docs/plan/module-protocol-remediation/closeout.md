# 全模块协议审计后修复收口

2026-10-22，基线c2ce6d275之后的未提交修复。本轮原A–E按实际Port/装配边界完成已确认缺陷修复、目标manifest/entity适用接线及受影响验收，C最终有界独立复签无新增阻断。不是canonical46全认证；原46权威清单在checkout/可见历史中来源缺证，不凑数。各组维护卡数与重叠测试均不相加。

## 交付

- A：主会话未决恢复准入、Handle失败释放状态、文件checkpoint提交失败/ack-loss fence、查询副本、oversize/not-file恢复安全；原session事实投影与实际Port方法校验。C最终接受五行为及所读producer范围。旧聚合76pass1fail的builtin重复装配已E修，A独立file-history3/3复验关闭。
- B：Workflow确认结果/重复dispose、后台子任务取消、PlanTodo并发、Cron终态/unknown/持久化失败/stop drain、AlwaysOn异常与状态、task副本；原Context/Goal/PlanTodo/调度/任务/SOP事实经shared sink授权查询。三静态疑点已先复现再修。110/110、86/86、Loop query9/9及strict0，各批次重叠；C按实际Port/N/A及unknown/drain有限复签。
- C：模型装配身份/方法/version声明、owned/borrowed rollback和lease、可信同sink及query隔离；本域19/19、此前阻断的两入口bounded strict最终0，E反向有限复签。
- D：MCP写后盲重放、LSP创建中dispose、交互父turn/call身份、Tool替换别名、network body预算/取消；本域原producer与manifest before-create接线。59相关回归及后续22/10/6等实际0，A独立9/9；C五ID有界复签，不冒全部文件逐行。
- E：公共assembly/Gateway/telemetry生命周期、ACP早失败回收、SDK实体wire校验、HTTP discovery与body统一budget/unknown、渠道启动/关闭与持久化、UI init/drain、skill操作身份；公共manifest/entity/query和19渠道边界矩阵。原PluginRuntime合并同名builtin与独立skill贡献，避免静默覆盖/重复注册。C有限复签及旧红对应复验已闭。

## 最终候选

E candidate-01位于/Users/a1/.codex/artifacts/pilotdeck-module-protocol-remediation-20261022/E/candidate-01，工件位于同E目录。整个production src直接比较differences=[]。final-candidate-build实际0，final-candidate-regression30/30实际0（含history与automation sink），UI build0/types03 0/browser03双viewport0，SDK build/pack/包外消费0。browser仅真实Chromium/Vite前端lifecycle harness，无backend，不称真实端到端产品服务验收。

首红保留：ACP fixture、collector旧释放预期、UI AggregateError/lib以及各组fixture/依赖闭包失败，准确对应最终复验见A–E.md和C末节。UI lib改ES2022，target未改；旧UI types-final code2不是成功，最终以types03工件为准。生产emit/限定closure通过不代全仓旧测试类型通过。

## 合规结论与限制

已验证的实际Port/owner、manifest方法校验和原producer→shared sink→授权query范围可按组表接受。无自有领域事实的组合组件有依据N/A；注入实现内部未知、内存retention、旧历史缺口明确保留，不补造历史，不把观测当业务owner。typed plugin/fork事实查询不等价业务恢复。

官方ACP/A2A工具目录当前缺失，真实平台账号/provider、外部memory/SOP组合、旧sidecar、Windows/Linux/nsjail、跨进程完整历史和部署未验；渠道19表不能冒全平台真实账户认证。canonical46缺证仍保留，不能宣称46全部协议条款已证。本轮没有新增provider、安装新环境、提交、推送或部署；原dirty pnpm-lock与无关工作保留。

用户授权的本轮可执行缺陷修复和受影响复验已归并。半小时心跳停止；后续提交/推送或补外部验收需另行指令。各组详细关闭矩阵、精确写集和工件以本目录A–E.md为准。
