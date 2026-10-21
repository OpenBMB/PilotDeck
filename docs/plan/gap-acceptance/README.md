# R0基线与剩余证据盘点

> 2026-10-21修补最终状态：授权内可执行工作已限定收口，见[修补报告](closeout.md)。S1安装及各包结果以该报告为准；下文R0准备与在途记录保留为历史。整体部分验收，M1未通过。

> 最终状态：R0已归并完成，见[基线结论](baseline.md)与[缺口矩阵](matrix.md)。五组目标已回交complete；未运行后续验收，外部缺证保留。

2026-10-21 用户明确启动R0，原A–E各自goal自主完成，协调半小时心跳；覆盖gap-acceptance-plan.md的计划未启动状态，仅授权R0，不自动进入R1或F功能开发。

基线241246987；既有pnpm-lock.yaml独立dirty保留。原唯一生产writer不变；本批生产/测试写集为空，只读检查现有配置、版本、工具及原证据，不运行模型/互通/测试、不安装、不新建环境、不提交推送部署、不输出凭据。配置存在不能证明服务可用或额度充足。

| 组 | 唯一新文档writer | 有界任务 |
| --- | --- | --- |
| A | R0-A.md | G4恢复/持久与G6格式来源：原证据可定位性、真正进程重启缺口、旧格式/原件可用性；对应原来源行及最小待执行命令/断言 |
| B | R0-B.md | 父子/等待/finite及原M1前置证据：已闭合与剩余行，树预算未实现与补证分开；descriptor/旧reader候选与明确日志空格 |
| C | R0-C.md | G3已有provider/model/可见额度条件和request/usage来源缺口；只读脱敏盘点，禁止发请求或打印密钥；额度未知标阻断，不猜可用 |
| D | R0-D.md | G5现有Linux/nsjail/rootfs/cgroup/Windows及规范原件证据盘点；历史结果不冒当前环境；仅现有已授权环境只读，不安装或改变资源 |
| E | R0-E.md | G1/G2官方client/peer、G6旧SDK发行、P0-29 60原来源后续证据映射；核源码/构建/lock依赖差异与可复现入口，不变更lock或重建 |
| 协调 | baseline.md、matrix.md、README.md | 汇总精确来源、现存工件及证据强度；判定包级可执行/缺外部条件/未实现；R0报告与停止心跳 |

每组先真实get_goal；旧目标已complete或null才create本R0有界goal，不设预算，不重开已完成任务。工具异常如实报告不假complete。组内自主只读闭环，一次交付；不为保持active扩任务。交付须含当前工具结果、版本/环境/dirty、原来源条款、已有证据和原始工件是否仍存在、准确剩余缺口、候选执行入口/命令与预期断言、准备状态及需外部输入。原基线文档不跨写，不重复测试已green。

半小时监督仅查真实进展/阻塞并合并交付，不因idle催促。全部R0文档归并并报告后停止心跳；未具备的外部条件如实收口为缺证，不无限轮询。R1及F需用户后续启动。

## R0后续修补规划

见[缺口修补执行计划](remediation-plan.md)：S1独立基线、S2恢复与日志、S3官方互通、S4真实provider、S5平台、S6旧发行、S7合并。当前仅计划，未启动，不改变R0已收口状态。

## 2026-10-21 用户启动R0缺口修补（当前生效）

用户明确“把R0缺口修补吧，派工，10min心跳一次”。启动remediation-plan.md S1–S7，原A–E各自有界goal无预算，组内自主修复/最小验证/直接交接；协调只处理真实冲突和合并结果。覆盖此前仅计划及本批隔离安装/创建验收目录限制：允许S1冻结依赖、S3固定官方SDK/client/参考peer所必需的独立目录和安装，不改原安装或生产依赖，不覆盖原dirty lock/shared dist。既有生产文件writer保持。

生产修改仅限本包可复现反例的定向修复，新增测试/driver按下表独占；不开放搜bug、不实施F1–F4、不提交推送部署、不买资源、不超provider已有额度、不擅改系统delegation。真实provider额度未知时仅准备driver，不发live请求；旧发行/规范原件缺失不补造。S5仅现有授权环境，涉及新增系统权限由协调记录所需外部输入。

| 组 | 当前goal范围 | 唯一新增写集 |
| --- | --- | --- |
| A | S2四类实际业务跨进程恢复及A日志空格；S6格式准备 | docs/plan/gap-acceptance/S-A.md；tests/gap-acceptance/A-*；原A-owned生产文件仅具体反例修复 |
| B | S2两Manager caller日志/等待finite断言；S6 descriptor旧reader准备；给A原领域接缝 | docs/plan/gap-acceptance/S-B.md；tests/gap-acceptance/B-*；原B-owned生产同上 |
| C | S4真实provider来源/额度边界及同链断言；C已定位日志空格；live需可核额度 | docs/plan/gap-acceptance/S-C.md；tests/gap-acceptance/C-*；原C-owned生产同上 |
| D | S5合法平台准备、显式cgroup driver及现有授权条件下最小验证；缺权限保持外部阻断 | docs/plan/gap-acceptance/S-D.md；tests/gap-acceptance/D-*；原D-owned生产同上 |
| E | S1独立冻结环境→S3 ACP/A2A官方SDK互通；S4 SDK driver、S6实物准备及E日志定向余量 | docs/plan/gap-acceptance/S-E.md、S1-baseline.md；tests/gap-acceptance/E-*；独立环境/公共driver helper；原E-owned生产同上 |
| 协调 | S7合并、跨writer裁决、外部前置清单 | 本README、baseline.md、matrix.md、修补closeout.md |

先查实际goal，complete/null才create本次明确有界目标；不复活旧目标，不假complete。S1未交付时可开发driver，不能把原node_modules运行冒新冻结基线通过。E一次给各组准确Node/pnpm/安装根/构建入口与适用写集同步方式；组内独立输出，原writer保留。共享helper由E唯一维护，A Factory/事实、B RuntimeObservation/finite等不因driver需求转移。

10分钟心跳：只处理具体进展/阻塞/交接，不因idle催促。可执行授权内事项全部交付后，报告通过、失败、外部缺证及未实现，停止本轮心跳；不因外部条件无限探针，不自动阶段5。此处局部目标完成不代表整体里程碑通过。

### S1交付接收

协调已读取S1-baseline.md：241246987独立冻结安装及SDK/memory/ACP必要闭包编译按E原执行记录均exit0；官方SDK独立工具安装亦交付。已向A–D转交准确source、Node前缀及同步规则，后续使用commit+明确overlay，不复用原dirty安装。共享source需保各文件唯一writer，相关依赖同步期间直接交接稳定版本；新增衍生产物使用组内独立outDir。S1本机通过不代Linux远端同基线或官方互通动态通过；后续S包继续。

## 2026-10-21 收口后继续推进：ACP残余退出路径

用户在修补报告后明确“继续推”。当前优先处理已有两条ACP exit1反例，不重做S1/S2/S4已绿、不重开无任务组，不进入F功能/阶段5。A/E原会话各建无预算有界goal，原writer不变；生产写集限定A原TurnRunner标题清理及其必要原接口、E原ACP adapter/transport/CLI，只有具体反例需要才修改。新增测试各tests/gap-acceptance/A-*或E-*，组文档追加S-A/S-E；协调维护本表和closeout。

A：核标题取消的原reason身份与真正cleanup错误，若能可靠区分，仅让本turn预期取消不升级为session dispose失败，真实cleanup拒绝必须继续聚合。不能只按error.name/signal.aborted吞异常；保原title drain屏障。给出预期取消、非取消失败、取消叠cleanup失败三类反例及精确语义；原保守测试需按被证明的新合同定向更新并保历史失败。

E：配合A独立验证title在途cancel后的真实CLI退出；另核file_artifacts显式不支持为何导致binding uncertain，按原真实终态/资源清理证据区分内容投影拒绝与未知执行/未排空。若完整清理可证明则保持原应用错误而允许正常关闭；若不可证明必须继续unknown/非零退出，不伪造确认。不实现新artifact投影、load/server/streaming等F功能。不允许仅改测试期待来宣布问题修复。

继续S1冻结source+明确overlay，独立证据按attempt保留，不写共享stats；仅复验新增反例及受影响原测试。A/E直接交接，普通语义裁决协调负责；无法可靠区分时报告准确阻塞并继续另一独立路径。provider零live，系统delegation不改，旧发行不假造；无提交推送部署。暂不自动恢复定时心跳，本次派工结果由会话交付后归并。

### ACP取消reason创建点与writer裁决

核阶段4 README原取消批锁：GatewayTurnCompletionFence.ts明确为E唯一writer，维持不变。批准E仅在该原cancel创建abort reason的内部边界，将准确reason === "acp_cancel"转换为本次原controller持有的DOMException AbortError对象，再交A验证title实际抛出是否与该signal.reason严格同对象。Gateway/Router公开reason继续string，不扩协议/Port，不让A跨写Fence。

这只提供可追踪取消来源，不凭对象存在宣布cleanup成功；A须同时核title所接signal确为该被取消作用域且caught error===signal.reason，真实cleanup错误/聚合依旧传播。其他reason保原行为，runId mismatch不abort，重复cancel保原首reason身份。E补准确acp_cancel/非ACP/mismatch/重复取消最小断言；A补纯预期取消、同名但异对象错误、取消叠cleanup失败及原drain屏障。若底层重造异常丢身份，则该路径仍保守失败，不回退按name判断。不把caller可传acp_cancel当权限凭证或新的取消授权。

### 实际title取消链纠正

attempt17证实Fence.signal并非title实际信号来源；真实链为Router.abort→AgentHandle.abort→AgentSession.abort→state.abortController→TurnRunner。阶段1A文档及catch归属明确AgentSession.ts为A唯一writer，批准A在该原abort内部准确acp_cancel转换DOMException，公开reason:string不变，其他reason/首abort身份保持。A同步此唯一新增生产overlay并核同一signal到title；E验证真实CLI。前述Fence改动不能单独关闭title缺口；E须说明其是否仍有独立必要性，无独立消费者需要则撤回本轮Fence改动避免重复规范化。不得覆盖别组改动。attempt17失败保留；真实cleanup失败继续传播。

> 后续ACP title在途取消与file_artifacts明确拒绝后的正常关闭已获attempt22真实CLI exit0及定向负例验证，见closeout.md末节。原退出1保留历史，artifact功能仍不支持，整体外部缺证不变。
