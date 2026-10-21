# 阶段5缺口补齐启动

2026-10-21 用户明确“补齐缺口，还是派工+心跳”。本次授权实施并验证原P0-27剩余续接能力及P0-31剩余适用验收，不仅记录unsupported。基线为cb71a0b68加已验收但未提交的阶段5增量，不能丢失已有修复。

## 合同与唯一writer

原A–E各实查get_goal，旧complete/null才create无预算新有界目标；未完成不得覆盖/假complete。协调不建goal。组内自主实现修复和最小验证，常规直接交接，无逐小批审批。先各自在本目录A–E.md登记精确写集，生产整文件owner沿原归属；C合同/独立验证不抢E mapper；共享协议文件先登记单一writer。协调写本README及最终矩阵/报告。

先由A/B/C/D/E直接对齐等待的真实producer、持久事实、原run是否结束/已释放、权限/auth证明、一次消费及重启策略，再沿原store/commit/registry实现。禁止用裸status造恢复资格、复制旧Promise、无限重试或第二ledger。旧无必要事实/unknown效果记录继续准确拒绝；新增完整事实支持实际安全续接。SUBMITTED/WORKING若无法证明旧副作用可安全处理，不伪造任意崩溃精确恢复。普通输入、权限决定、AUTH条件分别有实际入口及正例，不把测试手工seed冒生产producer。合同选择由原owner自主确定，真正冲突交协调。

## 验收

至少真实生产入口产生等待→原事实保存→当前进程普通文本/权限/auth合法续接；跨进程冷读→重建适用等待→一次消费→结果与资源释放；重复/过期/错误scope/unknown/保存失败零重放。类型与SDK、query/history、安装入口支持声明同步，保既有warm许可流程。复用未受影响green，仅补新增/受影响门禁，独立构建不写shared dist/原安装。

P0-31逐条以原来源映射满足/缺实现/缺证/不适用/用户暂缓，写明确依据。fork/挂起/多模态/外部示例/浏览器/StaffDeck/SOP/版本/发布维护不能留总括“更广待验”；实际可执行则执行。UI不新增功能，但已有相关入口可验；生产部署、发消息、购买资源不自动授权。外部依赖确缺则准确一次报告，不无限轮询或假PASS。

F1不做，Windows/旧sidecar暂缓，模型remote Provider/UI新增不做。保持原dirty lock与阶段5所有改动，不自动提交推送发布部署、不全仓搜bug/格式化/校验值计算。遵守AGENTS和最小验证。必要provider仅E唯一发送，原100元累计15POST/未知费用保持，优先确定性本地两端；不输出凭据。

每10分钟心跳监督，无变化静默；仅重要完成/真实阻塞/必须用户操作通知。授权可执行项真正闭环后归并总报告并删心跳；存在本地可执行缺口不得仅改unsupported就结束。

## 最终逐条核对追加：四项有界补齐

原owner源码核对已明确，本轮继续执行，不仅记录unsupported：

1. SESSION-04：E公开rewindFiles→A原FileHistoryStore→D目标Fs，补真实partial（一个backup缺失、另一个可恢复）/conflict/冷读及源child隔离所需最小证据。不默认fork时回滚文件，不新增历史world恢复。
2. SESSION-05：E Web/Gateway/SDK稳定fork operation身份及查询；A原fork持久事务固定source cut/target/payload/result，同身份同内容返回原target，冲突拒绝。ack丢失后fresh host查询原操作，不二次fork。先A/E登记精确签名与原持久写点，复用原operation/commit机制，不建第二业务store。
3. M21.a UNI-06：A原Handle生命周期实际转换emit原RuntimeObservation，E原root共享entity store/query接入。范围process-local，明确retention/incomplete/重启缺口，不称durable全历史。B提供原观测Port接缝，失败隔离不改变业务终态；创建/active/draining/disposed、scope、sink失败与冷缺口最小验证。
4. M21.a UNI-05：A/B现有父Inbox冷pending实际消费一次，核turn_started.inboxItemId/terminal及第二次cold不再pending，child不重执行。不新增独立业务ack/query/崩溃重投API，不许用只读cold证据替实际消费。

A/E原goal实查complete/null后创建本追加有界无预算goal；未完沿用，工具限制如实记录。B/C/D仅具体原owner交接或独立验证，不重启无关已绿范围。整文件writer沿原归属；原FileHistoryStore/Handle/Inbox归A，Manager/观测运行归B，公开Gateway/SDK/EntityQuery装配归E，D文件world，C独立验证。精确新增写集各组先登记直接协作，无逐批审批；协议/持久归属真正冲突交协调。四项闭环前不宣布本轮全部可执行项完成。

## 用户下班后授权的后续任务（2026-10-21）

用户明确：当前工作完成之后，将standalone_alpha1分支merge进来，重点接入其SOP和知识管理模块，确保符合当前协议并运行接入后验收矩阵。顺序不可颠倒：先完成本轮四项及相关包证据，再进行分支集成。目标仍当前standalone_alpha1_clean_1009工作树；源分支standalone_alpha1须读取远端实际ref并冻结commit，不能凭本地旧ref猜测。

集成授权包含必要本地提交/合并提交以保存当前已验代码和执行merge；原无关pnpm-lock dirty保留、不混入提交，不reset/clean或丢失他组改动。合并前先协调所有writer交付/停写并核当前差异，必要用隔离checkout验证，保持本工作树可恢复。未授权自动push/发布/部署/资源采购。必须完成真实合并，不能只摘模块文件并声称merge；若源有其他变更，逐项分析，按当前协议保留兼容实现并记录冲突决策，不盲目整边覆盖。

接入后沿唯一owner核SOP节点/父会话持久化隔离、KM存储/检索/权限/作用域、公开Port/能力声明、共享观测/实体查询、启动/取消/关闭/恢复；不引入第二store/registry/retry/history，不回退本轮SOP persistence/read_skill/receipt/unknown修复。依据实际diff建立合并前后条款—文件—owner—场景矩阵，跑必要新增/受影响SOP、KM、Gateway/SDK、冷恢复、权限及实际产品入口验收，复用未变有效证据。失败定向修复后复验，标准/本地mock/真实provider/browser/部署分别报告。

协调心跳持续到当前补齐及上述集成验收完成，不能在原四项收口时误删。原A–E按实际领域派工无预算有界goal，完成旧goal后才建立新集成goal；不提前并发合并正在写入的源码。用户无需在线逐批批准，普通技术裁决自主处理；只有不可逆、超授权或确需外部输入才询问。
