# R0缺口修补限定收口

2026-10-21（Asia/Shanghai）。S1–S7本轮授权内可执行工作已完成，A–E均回交实际goal complete，协调已合并交付。**整体仍部分验收，M1未通过；不等于全部ACP/A2A、真实provider、平台与旧发行验收通过。** 本轮修改尚未提交、未推送部署。原pnpm-lock独立dirty保留。

## 已完成的修补

| 包 | 实际结果 | 验收边界 |
| --- | --- | --- |
| S1 | 提交241246987独立冻结安装，Node22/pnpm10.32.1及SDK/memory/ACP必要编译通过；Linux另行同提交冻结安装/构建 | 实际运行版本是基线＋各组明确overlay，原安装/shared dist未覆盖 |
| S2恢复 | 四类真实跨进程恢复分批验证，发现并修复A2A冷恢复受随机generation binding阻断的问题 | Factory可选历史binding只用于同project/session冷读；原source/refs/消费校验及live绑定保持，B/E有限复核齐；不实现旧Promise复活 |
| S2日志 | A八case分批、B两个caller六分支、C两个source caller动态空格补齐；E helper与诊断专项通过 | 原异常、等待、unknown与末级失败隔离按专项证明，非所有旧handler全动态认证 |
| S3 ACP | 官方SDK2.0.0 stable ClientApp→真实CLI协议1；修复正常hook/next_turn及权限拒绝诊断被误当内容失败 | 独立编辑器/成功MCP工具全链未验；三种CLI退出必须分列，见下文 |
| S3 A2A | 固定参考SDK1.3.0 server＋确定性executor，真实Registry/Factory/handle链1/1通过 | 覆盖等待followup、同context两task、活跃cancel、丢回包unknown/显式query、卸载/新binding；不是独立远端产品或真实provider |
| S4 | SDK WS→Gateway→stdio→自然工具→真实adapter＋fixture transport→原账/trace/冷读及SDK实体查询；最终隔离4/4、strict0，C有限复核 | SDK可裁剪accounting，核其承诺身份/source/completeness/reasons；未调用live，未认证实际账单 |
| S5 | Linux无cgroup模式4个distinct分批通过，delegated项未执行；mac拒绝分支通过 | 首fork超时保留，定向复验通过不归因为机器负载或产品缺陷；非enforcement通过 |
| S6 | 定位真实桌面历史发行候选，并给出兼容输入缺口 | 未取得受支持旧SDK/peer窗口/方向及旧writer格式原件，不拿桌面标签或legacy fixture代兼容 |

唯一生产修改为A-owned `src/cli/ProjectSessionFactory.ts`和E-owned `src/adapters/acp/AcpGatewayAdapter.ts`。旧E adapter/permission测试修正自等待及错误dispose预期；没有为了通过新测试改写生产清理合同。其他新增为组内测试/driver及交付文档。两个内部日志helper沿用既有代码，未新增后端。

## 必须保留的产品行为与失败

ACP三个最终唯一工件见[S-E](S-E.md)：

1. title已完成屏障后，文本/update、拒绝工具后继续、主动取消及EOF：CLI exit0。
2. title仍在途时取消：业务返回cancelled，原TurnRunner标题错误聚合使CLI exit1。观察测试通过只证明该行为被准确记录，**不代表正常退出问题已修复**。原title-drain保守合同不吞预期取消或真实cleanup错误；若产品要求取消后总能正常退出，需另定标题取消/cleanup失败区分合同及A定向修复。
3. allow实际写入后file_artifacts不在当前ACP投影profile：应用错误1000/CAPABILITY_UNAVAILABLE，binding uncertain使CLI exit1。此为内容能力未支持及保守清理结果，不能冒正常工具成功链。

早期ACP审计曾被last-attempt覆盖，缺原件部分只保摘要；最终三个attempt独立JSON/log及gateway记录存在。完整MCP成功互通仍缺证。A2A lost taskID的显式query来源为测试peer审计，不能推生产可从丢失回包自行恢复未知ID。

受影响旧回归原33项21pass/7fail/5cancel；HEAD adapter对照仅两文件19项7pass/7fail/5cancel，不冒全33对照。五cancel源于fixture先await dispose再release update的自等待；七权限负例误期待uncertain dispose成功。原E测试最小修正后仅12项复验12/12，其他21未重复。原失败保留，不称最终full33重跑。D首fork超时及延长测试观察上限后的通过亦分列，不制造资源SLA。

## S4共享日志副作用

早期S4 driver仅传Gateway.env，原collector仍读process.env，向`/Users/a1/.pilotdeck/router/stats.jsonl`追加19条本driver唯一测试记录。E的`E-early-shared-stats-audit.json`保存精确identity与attempt分布。**未删除或重写用户共享日志**；早期功能证据不能称隔离运行通过。

修复仅在driver：整个运行withPilotHome/finally恢复，driverTail串行与concurrency=false；成功及throw恢复均验。最终隔离4/4通过，三个唯一project各在临时账、共享账无本次ID，cold确读临时home。协调只读核最终TAP与三个JSON isolation字段，均sharedContainsProject=false；strict退出0沿E实际工具结果，不以空日志推断退出。该副作用已披露，未来统计分析应识别这些测试ID，不自动清理用户数据。

## 仍需条件或另行范围

- 真实provider服务身份/版本、当前额度及本批发送/token上限未知，live为零；count/真实账单与opaque SDK内部wire另列，不被fixture覆盖。
- 专用合法delegated cgroup及适用规范原件、Windows runner/profile缺失；Linux无cgroup结果不能代memory/pids enforcement。
- 有v2026.10.20/17/16真实桌面发行；缺的是受支持旧SDK/peer实物、支持窗口/方向和旧writer业务格式原件。public npm E404不证明私有发行不存在。
- F1累计树预算、F2 ACP load、F3公开入口、F4选定A2A扩展未启动；不以补证冒实现。
- 全旧handler动态/字段等级覆盖、独立官方应用及所有非合作远端有限排空均未认证；未知不填0。

## 原证据与收口动作

完整运行命令、overlay、原始失败与实际exit分别见[S1](S1-baseline.md)、[A](S-A.md)、[B](S-B.md)、[C](S-C.md)、[D](S-D.md)、[E](S-E.md)。本次协调只读复核A2A最终TAP1/1、旧失败回归12/12、S4隔离4/4及JSON，不重跑green。临时原件仍位于各表独立evidence目录，未承诺永久保留。

原60来源继续以[R0矩阵](matrix.md)和E原逐条映射定位：本次关闭/补证仅对应上表子义，外部G3/G5/G6及明确残余不得自动全关。M1未通过；阶段3、阶段4部分验收。A/B/C/D实际complete结果已收，E最终工具报告complete（637518 tokens/1996秒，无预算）；E表中完成措辞以最终交接为准，不开启新goal。

本轮全部授权内可执行事项复核交付完成，删除10分钟心跳，不归档会话、不进入阶段5；真实provider/平台/兼容输入到位后按对应包另续，ACP保守退出与未支持内容作为明确产品边界保留。

## 后续两条ACP退出路径已限定关闭

2026-10-21用户“继续推”后的A/E新有界目标均实际complete。本节覆盖前文“两类退出1尚未修复”的当前状态；原失败及原观察测试保留为历史。

A修复AgentSession仅acp_cancel内部创建DOMException，公开reason:string不变；TurnRunner只豁免同作用域signal.reason严格同对象的预期取消，排除AggregateError/native cleanup失败标记，原title pending实际等待不变。新增7类分批及原9项回归已有通过证据，最终真实AgentSession单项与两入口strict0。错误同名/异对象、真实cleanup失败继续传播。Fence不是title信号源，初始Fence尝试已撤回，attempt17退出1原反例保留。

E把file_artifacts明确投影拒绝与执行/清理未知分开：原应用错误CAPABILITY_UNAVAILABLE仍返回；只有唯一匹配正常终态、真实EOF、权限callback及已发取消的清理确认均满足，才不污染binding。次生status/error、终态错误/不匹配、迭代/cleanup失败仍unknown，保留原cause；closeSession仍await并传播错误。不新增artifact投影功能，不自动重试。

最终官方SDK2.0.0→真实CLI attempt22-final-inflight，runner1/1 exit0，子pid94888自然EOF code0/signal null；同时验证title在途cancelled与allow真实write_file后的明确产物拒绝，无title聚合。模型仍受控localhost，非live provider或独立编辑器。artifact最终14不同用例分批11+3通过；受影响26项首25pass/1fail，恢复未提交dispose原close行为后仅失败项1/1通过；最终strict27实际0。不是一次最终全套重跑。协调读取原JSON result与两份最终TAP，未重跑测试。

原S4共享19条测试记录副作用及最终隔离4/4保持；本次root无共享记录，零live。M1仍未通过，外部provider/cgroup/Windows/旧SDK支持窗口、成功MCP工具完整互通和F能力限制不变。后续新增生产只有AgentSession/TurnRunner及原adapter修正；原Factory修补仍保留。A/E进程已回收，修改未提交/推送部署。judge hasDeliveryConsumer接口及caller原基线已完成，不另建重复任务。无活跃心跳。
