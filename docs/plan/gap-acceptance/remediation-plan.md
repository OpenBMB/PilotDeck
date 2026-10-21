# R0缺口修补执行计划

2026-10-21。状态：计划就绪，尚未派工或执行。依据[基线结论](baseline.md)、[缺口矩阵](matrix.md)及[总验收计划](../gap-acceptance-plan.md)。R0已完成，本计划修补的是R0发现的执行前置和具体证据空格，不重新盘点全仓。

当前代码基线241246987。原pnpm-lock独立dirty与现有安装保留；本计划不自动批准安装、新环境、付费调用、系统权限变更、提交推送部署或阶段5。下一次用户启动时可按以下任务包给原A–E新有界goal，不复活已complete的R0目标，不设预算。协调不建goal、不恢复逐小批补签。

## 1. 顺序与依赖

1. **S1独立基线先行**：E统一给出唯一源码/manifest/lock/工具链/独立构建组合。A/B/C/D同时可写各自测试driver和准备材料，动态结论必须绑定S1结果。
2. **S2恢复与日志并行**：A/B主责，补已有明确缺口。C/D可准备S4/S5；E完成S1后顺序推进ACP、A2A运行端，避免公共文件双writer。
3. **S3官方互通、S4真实provider、S5平台、S6旧版兼容按条件独立启动**：某包缺外部条件只阻断该包。不等全部条件齐备，不用本地fixture替它通过。
4. **S7合并结果**：依原60来源回填，分别判断M1、阶段3和阶段4，不把测试数当完成率。

每组一个涵盖本组已获授权子包的goal，自主实现driver、执行最小验证、修复具体反例并直接交接。只有共享文件归属/协议冲突/真实外部阻塞升级协调。组已完成可交付部分且仅剩无授权外部动作时，交清楚边界，不为保持active搜新问题；goal完成条件必须从开始就限定到可交付范围。

## 2. 任务包与关闭标准

### S1：独立可复现依赖与构建（E牵头，协调裁定基线）

**问题**：pnpm命令可用10.32.1，旧安装记录11.25.0；dirty lock与installed lock相同，但不同于HEAD。旧shared dist早于最终源码。

**动作**：

- 从241246987创建独立验收目录，使用其manifest/lock和Node22、pnpm10.32.1，不拷贝旧node_modules，不覆盖原checkout的lock或shared dist。目录创建/依赖安装在用户启动并解除对应旧限制后执行。
- 在独立目录尝试`pnpm install --frozen-lockfile`。失败先保留原输出并定位manifest/lock或缓存/网络原因；禁止自动改为非冻结安装。
- 若提交本身manifest与lock不匹配，仅对确定差异提出/执行被授权的最小修复；不把旧419/415改动整包带入。新的依赖基线需重新登记，后续测试绑定它。
- 用实际包导出和已有构建配置生成独立输出；只检查ACP源码入口、SDK导出及后续driver依赖所需范围。真实package install验收归S6，不在此假称正式发布通过。

**关闭**：冻结安装成功、使用的源码与依赖版本准确、必要入口编译/加载通过且输出独立；未改变原dirty。产物为`S1-baseline.md`，记录具体命令、退出、目录和范围。若冻结安装失败则保持S1失败/阻塞，不让其他包使用未解释安装宣布通过。

### S2：四类业务跨进程恢复＋已定位日志空格（A/B牵头，E协作）

**恢复driver由A唯一writer**，用独立测试目录与两个真实业务进程，明确屏障和进程退出；沿原事实/存储/Factory入口，不能用同进程new writer代替。四类：

| 场景 | 必须证明 |
| --- | --- |
| commit成功但ack丢失 | 第二进程读原完整事实；返回未知或已确认符合原契约，业务效果不重复 |
| 活跃写入中进程被终止 | 完整commit与部分写入可区分；损坏/残锁明确拒绝或gap，不补造成功 |
| 等待答复期间退出 | 原receipt/identity正确；旧Promise不复活，不支持恢复明确可见，不悬空伪成功 |
| A2A单终态及同context两task冷恢复 | 第二业务进程按准确refs/task读取；零重新发送，消费不重复，内容不串线；card GET与业务请求分开计数 |

已存在的真实进程继任和SIGKILL观测证据复用，不重跑证明同一事实。driver用受控本地peer，不花真实provider额度；本地通过不认证官方远端。

**日志分工**：A补Jsonl升级publication/cleanup/tail、插件历史读取和TurnRunner保存的准确caller断言；B补terminal-inspect/deadline-dispose；C/E先收敛其delta已指明分支，有具体违反合同反例才改生产。原异常、operation/可信关联、等待及fallback保持；logger/stderr失败不覆盖业务结果、不递归。Gateway两等级、Trace fanout已关闭，不重派。

**关闭**：四类恢复各有真实pid/屏障/退出/冷读证据，明确不支持项只通过拒绝义；日志每个已指明空格有断言或准确“不适用”依据。失败归原生产文件writer修复，仅复验失败及受影响回归。A2A组装接缝归E，Factory/原事实归A，RuntimeObservation/finite归B，不跨写。

### S3：准备官方运行端并验ACP/A2A（E牵头）

**动作**：在隔离验收工具目录取得冻结版本，不加入生产依赖；需安装授权。ACP候选SDK2.0.0对应stable协议1，A2A参考SDK1.3.0对应原固定1.0 profile；实际执行前核版本/接口与原规范，不自动追latest。

- ACP：基于官方SDK构造独立client driver，spawn真实pilotdeck-acp CLI，核十一类。称“官方SDK驱动互通”；若未运行独立官方编辑器client，不扩大名称。
- A2A：运行固定参考server/sample，连接真实Registry→Factory→handle.a2a。核card、正常task/产物、等待/followup、同context两task、CancelTask、丢回包/显式query、卸载/替换。参考peer不支持某格则记录缺证，不能改自有fixture冒参考peer。
- 所有工具响应和模型输出先用确定性输入，隔离协议问题，不混入付费调用。保存两端消息及实际调用计数；业务unknown不自动重发。

**关闭**：给出每格运行端身份、协议版本、命令、期望/实际消息和退出；支持项通过，未支持项明确拒绝。SDK互通、独立应用互通、真实provider是不同证据层。不能以load拒绝关闭F2、以client-only关闭server能力。

### S4：真实provider完整链（C牵头，E负责SDK driver，B/A领域交接）

**先做本地**：复用现有SDK工具同链入口，把provider来源参数化为显式live配置；保留fixture模式用于验证driver计数和断言。禁止默认配置触发真实服务，禁止绕过SDK用direct helper冒全链。每次运行贯通SDK→真实模型attempt→自然工具→trace→原usage/持久query；自然工具可能有多次发送，不能把三个场景误当三次请求。

**外部条件**：用户确定服务身份/model、当前可用额度及本批最大请求数、总输入/输出token或费用上限。额度可见性不足时须明确仍不能认证什么；不沿用耗尽的旧两次授权，不自动调用余额/count接口。官方count、实际账单另需能力/授权，不默认包含。

**执行**：正常文本、自然工具、显式取消各一个固定小输入；逐次计实际发送，禁止不受限retry与批量试模型；下一请求可能越限时停止。硬预算仅在真实provider/执行入口能保证时承诺，token输出上限不等价全树费用硬限。

**关闭**：同次全链身份/数据来源一致、实际usage不重账、取消与unknown不伪造完成；配置或路由成功不冒官方多provider认证。估费、服务报告、账单三列；未知保持unknown。若真实模型未按预期调用工具，保留失败并计费，不能无预算重试。

### S5：合法平台执行条件与enforcement（D牵头）

- 给出专用delegated cgroup所需路径、控制器、权限、清理归属及隔离测试边界，交具权限者准备；不复用无授权systemd scope，不因app.slice单文件可写宣称delegation。
- 取得适用规范原件/版本及Windows runner/profile。Linux与Windows分开，某一平台缺失不阻断另一平台。
- 将S1确定版本用于独立远端构建；原Linux import/fork driver须显式传cgroup并核enforcement，禁止只加环境变量而仍执行cgroup=false。
- 验正常、创建失败rollback、deadline/cancel、子进程树退出、并发借用与替换；查真实pid/cgroup资源，不只查signal返回。

**关闭**：同基线真实平台证据与原SEP条款相符，非合作资源保unknown。Windows限定真实stdio/CLI/清理适用项；不扩大至全Windows产品支持。不新增未经原合同要求的回收SLA。

### S6：冻结兼容对象并运行方向矩阵（E牵头，A格式/B descriptor）

先列可取得的旧发行候选、来源与版本，建议选择最近一个实际承诺支持的旧发行；由产品支持承诺决定窗口，不能用当前commit父版本自行充当旧发行。若历史从未发布，明确该事实并制定未来支持基线，不声称旧兼容已通过。

取得实物后分别核新SDK→旧peer、旧SDK→新peer的承诺方向，收据协商、可选事件、descriptor旧reader、Transcript只读与显式备份升级、renderer降级。只测有承诺的组合；支持窗口外明确拒绝。

**关闭**：冻结发行身份/支持方向、隔离安装和真实运行证据齐；旧文件生成来源可定位，失败保原数据。找不到旧包保持外部缺证，禁止改版本号或拿legacy fixture代替。

### S7：原矩阵回填与收口（协调＋E）

每个S包输出一个合并交付表，含原来源行、文件writer、版本/环境、命令/真实exit、工件、支持范围、残余限制。归并至matrix.md并保历史R0结论。对有代码/依赖变化的旧证据按影响重验，不默认全套复跑；同输入重复不累计distinct。

分别给出M1、阶段3、阶段4结果；仍有必需失败/缺证则部分验收。F1–F4不自动实施；原Promise跨进程复活、任意远端exactly-once及任意不合作callback有限排空不作为无限修补目标。

## 3. 启动时的分工及唯一写集

| 组 | 新goal建议范围 | 独占产物与交接 |
| --- | --- | --- |
| A | S2恢复driver、A日志空格、S6格式候选准备 | 新恢复测试/driver、A组进度文档；原Transcript/Factory等仍A |
| B | S2两caller日志、等待/finite接口支持、S6旧reader条件 | 新B专项及B组文档；原Loop/RuntimeObservation/finite仍B |
| C | S4来源/额度合同、provider统计断言、C日志具体空格 | C组driver断言/文档；SDK driver由E写，不能另建替代执行链 |
| D | S5 delegation/规范/runner准备，获授权后平台driver及验证 | D独占新平台专项/文档；不改他组host工具文件 |
| E | S1→S3 ACP→S3 A2A；S4 SDK接线和S6发行准备按依赖交接 | 独立环境与运行端脚本、E组文档；公共driver helpers由E唯一writer |

实际启动时一次性登记新测试/driver准确路径及原生产writer；此表不以目录名授予跨文件改动权。普通组内修复不再逐项申请。新增生产修复仅限被本包反例证明的问题，并维护既有catch语义。

## 4. 外部输入与批准边界

| 输入 | 推荐处理 | 不具备时仍可做 |
| --- | --- | --- |
| 独立依赖/官方SDK安装、新验收目录授权 | 一次批准S1及S3隔离安装；不改生产依赖、不覆盖原环境 | 编写driver/断言与精确命令，暂不出动态结论 |
| provider可用额度及本批上限 | 明确provider/model、实际发送数与token/费用边界，再开启live | 本地fixture验证同链driver和计数 |
| Linux delegated root及规范原件 | 指定已获授权资源与清理owner；D验证实际控制器 | 本地平台driver参数化和原证据复用 |
| Windows runner/profile | 提供已有可运行环境及适用范围 | Linux包独立推进 |
| 旧发行/兼容支持窗口 | 选具体已发布版本与承诺方向 | 当前reader负例与拒绝边界设计，不能认证旧发行 |

这些条件来自R0实查缺失和此前用户“禁止安装/新环境/额度超用”等约束；本次计划没有悄然解除。后续启动时一次说明需要解除的精确限制，不反复逐小项询问，不要求用户重新提供已有凭据。

## 5. 建议首批

建议先启动S1＋S2，允许E隔离安装冻结依赖，同时A/B补明确恢复/日志driver；C/D准备S4/S5所需输入。S1通过后即运行S2。官方SDK隔离安装若同时获授权，E接着推进S3。provider、系统delegation及旧发行按各自条件开门，不阻塞本地链路收口。

完成目标是让具体缺口有实现或可复核运行结果，不是再产出一轮大范围盘点。计划编写本轮仅新增本文件与README索引，未派工、未运行验证、未恢复心跳、未提交。
