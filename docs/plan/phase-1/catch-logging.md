# 全项目生产代码 catch 日志补齐

2026-10-19 用户明确要求：所有 try/catch 都在 log 留记录，范围是整个项目生产代码。本项为新增横向实现工作，不受 P0-01–18 模块范围限制，但不授权其他功能扩展。当前状态：已声明生产清单合并及静态审阅收口，跨平台动态验收部分完成；见[最终报告](closeout.md)。保留原阶段1工作及所有dirty改动。

## 日志行为

- 每个 catch 执行路径留下可定位日志，包括空catch、降级、吞错、重抛、清理失败，以及同等用途的 Promise.catch。已有覆盖该路径的日志/helper复用，不重复追加同层相同记录。不能只假设上层最终会记。
- 复用各运行环境现有logger和输出约定。记录失败操作、可用的原session/run/operation关联字段和规范处理的错误；不伪造ID，不dump凭据、请求或完整业务输入。stdio协议不得混入stdout日志。
- 预期取消、正常探测按既有debug/info级别，异常降级/清理失败按warn/error；不要统一error。等级可过滤但路径须有明确日志调用。
- 保持原异常对象、返回值、fallback、取消排空、重试和提交语义。日志失败不能覆盖原错。日志设施自身防递归catch要明确记录替代输出或不可递归限制，禁止盲目调用自身；若需公共helper须由唯一owner先明确兼容与依赖。

## 唯一writer与盘点

先按下表盘点生产源码；已有阶段1文件级分配优先于目录默认归属，禁止抢写。例如invocationStorage已交C，CLI内ProjectModelRuntimeBundle仍E。组内先登记实际文件和catch位置再修改，无需逐文件等待新的批准。跨域已有owner文件只交需求。

| 组 | 目录默认归属（仅本日志任务） |
|---|---|
| A | src/session、src/storage（invocationStorage除外）、src/task、src/workflow、src/always-on、src/cron |
| B | src/agent（已有E传输/协议及A durableContextRuntime等文件除外）、src/context、src/sop、src/pilot |
| C | src/model、src/router、src/telemetry、src/storage/invocationStorage.ts、ui生产源码（含ui/server及已纳入项目维护的vendor源码；不改第三方生成物） |
| D | src/tool、src/sandbox、src/permission、src/mcp、src/lsp、src/network、apps/desktop生产源码与runtime |
| E | src/adapters、src/cli、src/composition、src/extension、src/lifecycle、src/gateway、src/web、packages/sdk生产源码，以及既有E文件 |

本协调会话负责全仓目录遗漏核对和冲突分配；上表外生产源码、运行时脚本或非JS/TS异常处理先登记，不默默排除。测试、fixture、示例、依赖、构建产物不作为生产补齐目标；测试仅随实现做必要定向验证。不修改shared dist/lock、历史审核、公共协议，不新增第二日志系统。

每组在自己的A.md–E.md维护本项清单：生产文件/位置、原行为、日志方式与级别、已覆盖/已补齐/剩余原因、验证结果。明确无catch的已盘点目录。不能用日志关键字存在证明所有路径覆盖。

## 完成标准

2026-10-20 18:43路径差集收口：C四个UI入口/维护配置已全读并以零handler纳入manual；E vendor一致性脚本按只读验证工具排除。协调更新catch-scope-reconciliation.json：1881唯一路径（A212/B226/C816/D245/E382），本次枚举的68候选已全部有纳入或排除去向、无owner交集。此为已枚举扩展名/根的路径完整性结果，不替代各handler等级、关联字段、原错/取消语义及平台限制的最终验收。Windows两脚本仍仅静态检查；阶段1和日志整体继续未宣布通过。

2026-10-20 17:43协调落盘[路径合并快照](catch-scope-reconciliation.json)：实际解析五组机器与人工输入，1877唯一路径、owner交集为空，列出每个path/owner。筛除测试/示例/fixture等目录后仍有68个分类候选，多数是验收脚本、证据工具和配置，不能直接计作生产遗漏。已定点读取parity runner、gateway-compact-preflight、discovery-chain和runtime-review源码确认其验收/审核用途；ui/composition.html仅载入已有TSX无内联handler。完整逐候选处置尚未结束，快照明确partial与扩展名筛选限制，不启动重复动态验证或扩大功能。

2026-10-20 17:13增量：C补充两个PowerShell生产路径及内嵌C#人工清单，日志失败保护已窄修，结构检查通过但Windows动态/编译未验；E三个实际构建/profile源已补机器表，无handler无需日志改动。当前按owner及manual去重为1877路径（A212/B226/C812/D245/E382）。旧1872为历史时点；完整排除与语义复核仍未结束，非完成声明。

2026-10-20 16:43协调合并进展：当前A212、B226、C810、D245（246中排除B仅枚举scheduler）、E机器与manual去重379，共1872个唯一路径。B scheduler已由其owner补入，实际为0 catch/rejection及1 finally allSettled纯排空点，不将D广义handler重复计数；E install/entrypoint/update等人工范围保留。路径并集不是完整覆盖证明。本轮全仓差集在排除tests/fixtures/examples/conformance/e2e及生成物后，发现C两项非AST生产源nativeFolderPicker.win.ps1/processJob.ps1尚缺人工清单，已交C含内嵌C#分支复核；E另核generate-frontend-modules/frontend-profile及render-limited profile的生产或实验分类。其余verification/evidence工具仍须按原排除理由核销，不能只凭文件名全判生产遗漏或全判排除。全量日志继续未验收。

当前收口分工增量：B已在制作本组逐handler机器附录及人工判读；D在Linux原失败交B定位后，独立收口D-owned全目录逐handler表（包括desktop/runtime、interaction、rootfs与随包skills维护源码）。沿原目录和整文件例外，不重扫其他owner、不重复旧green；新遗漏才修复/定向验证。每张表分别声明静态覆盖与动态验证限制，不能用局部表关闭全项目日志。

2026-10-20最新文件例外：`src/agent/modules/llm/hostModelInvokerPort.ts`随逐prepared协商由E整文件独占（覆盖历史C分工），其catch覆盖亦由E负责；`durableModelInvokerPort.ts`仍A，`accountingModelInvokerPort.ts`与`routerModelInvokerAdapter.ts`仍C。B生成盘点须按此显式排除/交接，不按llm目录整体归C。新增SessionJudgeAccountingBinding及其调用边由A同期纳入日志覆盖；机器handler附录不替代逐分支人工判读。

2026-10-20 06:14增量分配（以D.md第419节差集为具体位置来源）：A新增src/goal与src/plan-todo；E新增src/runtime、根install.sh/install.ps1、D清单内根运行/构建/安装脚本及products/pilotdeck-staffdeck-sop/scripts/export-composition.mjs；D新增src/interaction、scripts/session-sandbox-rootfs.mjs及仓库skills下随包维护源码（不执行安装/部署/技能任务，测试/生成物按D证据排除）；B新增src/status及embedded memory维护源码/ui-source。C保有ui/scripts。已有文件writer例外锁定：AgentHandle、SubAgentSession、SubagentRuntimeComposition、AgentSessionRuntimeBundle归A；BackgroundSubagentRuntime归E；AgentFactoryProvider、AgentRuntimeScope、SubagentContinuationManager/SubagentSessionHost/SubagentProviderRegistry/OneShotSubagentPort及D表其余B建议项归B。各组按差集修复本组现有/新增路径，不能跨写或以错误聚合/业务diagnostic当日志。D差集本身不是动态全量通过证据。

五组盘点覆盖全部生产目录，所有catch及同等吞错路径有日志或已明确交付的底层防递归处理；文件归属无冲突。定向验证日志实际发出，并保持原抛错/降级/取消行为；UI、SDK、桌面端分别使用其支持的工具链。协调会话最终复核剩余catch与范围排除，不把阶段1局部完成或新增文档称为全量日志完成。此项独立记录完成状态，半小时心跳共同监督。
