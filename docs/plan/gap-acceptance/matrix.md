# R0最终缺口矩阵

> 2026-10-21修补最终状态：授权内可执行工作已限定收口，见[修补报告](closeout.md)。S1安装及各包结果以该报告为准；下文R0准备与在途记录保留为历史。整体部分验收，M1未通过。

2026-10-21。下表归并A–E准备结论，不新增动态PASS。P0-29全部60个唯一原来源的逐行“已有证据/原后续出口/唯一剩余项/owner/包/状态”采用[E表§4](R0-E.md#4-p0-29-六十原来源的最终映射)，原身份不重编号、不按测试数量计算完成率；各领域以[A](R0-A.md)、[B](R0-B.md)、[C](R0-C.md)、[D](R0-D.md)精确边界补充。下列包共用证据，不能按汇总行重复执行。

| 包/原来源 | 已有证据及存续 | 唯一剩余项与owner | 前置/状态 | 候选入口与通过断言索引 |
| --- | --- | --- | --- | --- |
| G0/P0-28 | 五组HEAD一致，E安装lock结构比对；源码及版本元数据存在 | 协调/E：独立可复现依赖和构建基线 | R0盘点完成；动态基线待准备，安装另授权 | baseline.md；E§1，HEAD lock与manifest匹配、独立产物不复用shared dist |
| G1/P0-26十一类 | ACP本地分批记录；规范副本可读；后期部分只有工具摘要 | E；官方client双端实际运行 | client/驱动缺失，外部缺证 | E§5 C1源码CLI命令已给，必须由client spawn；核十一类/一次响应/权限/取消与拒绝，不用C2 fixture替互通 |
| G2/P0-27 T1–T5 | 真实host/native/localhost、内容/单消费本地证据，固定规范副本 | E＋A/B/C/D；独立peer双端 | server peer启动入口及driver缺失，外部缺证 | E§5 C3只是旧fixture；待固定真正peer命令，核task/context、状态、内容、unknown零重发、真实取消与本地释放分层 |
| G3/P0-04/15–19、A96/190、C28/60/90/156、B218等 | 历史真实正常/取消audit/stats/transcript仍在；SDK工具同链raw/JSON仍在但模型为fixture | C主责，E/B/A装配真实SDK与自然工具同次链；官方count/账单另列 | 当前服务版本/额度未知，原额度用完；外部缺证＋driver待准备 | C§6候选入口、请求上限与断言；先明确本批额度，不重用旧脚本冒全链；单attempt/统计/冷读身份一致、估费不冒账单 |
| G4/P0-03/22/23/24，适用X09/X11/X15及E242/259 | 已有进程恢复，部分原raw仍在；A continuation为结构化摘要 | A主责/B/E；活跃写、ack-loss、等待及A2A第二业务进程四格 | 新driver未创建；待准备，不是已有行为失败 | A§4–5逐项入口/断言；必须不同业务pid，完整commit/unknown/不重发/单消费；旧Promise恢复不支持明确拒绝 |
| G5/P0-28 SEP07 D71/B217；P0-13 SEP08 D159/B111/C159/A34 | D旧LIFE/import/fork/R1/R2关键raw仍在；jinan40只读可达 | D；当前基线实际隔离/rollback/enforcement，Windows另列 | 缺delegated root、规范原件、独立同基线产物和Windows runner；外部缺证 | D候选命令/原断言节；显式cgroup参数与真实资源证据，不将app.slice文件可写或cgroup=false测试冒delegation |
| G6/P0-22/25/29，A39/65、B115/220、C51/86、D87、E143等 | 当前类型/目录/包外import、legacy fixture已有；冻结旧发行未定位 | E牵头/A格式/B descriptor | 支持窗口/方向、旧SDK/peer实物缺失；外部缺证 | E§5、A§5、B§5；旧reader/可选事件/收据两模式/只读与升级。当前源码改版本号不是旧版 |
| G7/阶段2–4原日志增量 | 102路径清单存在；Gateway两handler及Trace具体缺口已关 | A五保存/升级站点、B terminal-inspect/deadline-dispose；C/E已列分支 | 具体新增动态入口待准备；无新已证生产失败 | A§6/B§5/C§7/E§6；原cause/operation/可信关联、sink失败不改结果或提前释放；fixed fallback与name-only分类先按原合同判定 |
| G8/P0-29 UNI/X/四场景/十SDK场景 | E60/60原来源映射、各组原证据与最终解释 | 协调/E；按实际执行结果回填 | R0归并完成，整体动态验收未通过 | 原矩阵逐条判定，不造Port×场景全集；G1/G2不新增为M1门槛，F1不以阶段3能力阻塞无关M1条款 |

## 功能项与外部输入

F1累计树预算未实现；F2 ACP load未实现；F3公开入口需选具体产品形态；F4流式/history/server等按选定范围开发。它们不由G包测试自动关闭。对应设计与开发前置沿[计划§4](../gap-acceptance-plan.md#4-功能建设清单不能靠补验关闭)。

后续外部输入清单：官方client/peer可运行来源或安装授权；provider/model明确身份、当前额度及本批请求/token上限；专用delegated cgroup与规范原件；Windows runner/profile；冻结旧发行及支持窗口。依赖基线需独立安装授权或先解释冻结安装障碍；现有dirty保持。

## R0收口结论

R0的准备与原来源去重完成。可继续的下一动作是针对上述精确前置做准备及创建G4/G7缺失driver，须后续启动；目前没有新增动态验收包可以直接宣称全部条件具备。M1未通过；阶段3部分验收；阶段4本地受限profile部分验收。不会因R0所有goal complete把这些结论改成通过。

## 2026-10-21 13:31 修补执行增量（覆盖上述R0准备状态，非最终收口）

- S1/G0：E已交独立冻结安装、SDK/memory/ACP必要闭包编译exit0，官方工具独立安装完成；原dirty保留。动态版本为241246987＋明确组内overlay，见S1-baseline.md，不再把安装条件列为全部本地包阻塞。
- A S2/G4：四类恢复分批通过，A2A第二进程generation导致invalid_source反例由原Factory owner窄修；可选历史binding仅同scope冷读，live不变。B有限复核已交；最终strict0。A日志8 distinct分批，非修后full8；goal complete。E最终复核仍待交，不预记完成。
- B S2/G7：两个Manager caller六个sink分支6/6及strict0；fixture失败保留，生产0，goal complete。
- C S2/G7及S4：两个source caller日志空格与live准入/identity/usage及collector冷热查询通过，生产0、零live，goal complete。E SDK实际同链接线仍待交，不能以C断言通过关闭G3。
- D S5：当前active。独立Linux同提交冻结安装及构建已交；无cgroup分支首轮三项通过、fork超时、delegated跳过。最新会话报告fork定向复验通过，最终证据归档/退出清理仍在进行；原超时原因未确定，不升级全平台通过。合法delegation/Windows/规范原件仍缺。
- E S3/S4：当前active，S-E尚未落盘。官方ACP SDK驱动权限场景发现正常hook状态被adapter视为失败，正在原owner定向修复；当前diff不等于修复已验收。A2A官方互通与SDK同链最终证据待交，不能宣布阶段或整体完成。

本轮只核现存交付/实际会话，无新增动态运行或重复催促。继续10分钟心跳；S6冻结旧发行及F功能边界不变。

### 13:41交付状态续记

A的Factory历史binding冷读已获B/E有限源码复核，最终strict已通过，无需重开A目标。D已最终complete：Linux5 distinct中4分批通过、delegated未执行；首fork超时及定向复验33.173s通过均保留。本轮遗留根先归档后定向清理，最终remaining空；无cgroup证据不认证enforcement。

E仍active：A2A参考SDK主链报告1/1通过，尚待最终完整交付；ACP业务取消与title并发取消导致EOF1分列，已有保守title-drain合同不以吞异常改写；缺失旧审计只保执行摘要，后续按attempt独立留证。S4 fixture链已到SDK/adapter/自然工具/冷账，SDK DTO缺完整accounting的断言失败尚待按原接口合同裁定；不能用host stats替代SDK或强行要求五层DTO同构。已定向交E判定原必需字段/支持范围，未重复派已完成组。

### 13:51交付状态续记

E仍active，最终S-E未落盘，不能收口。已交新增A2A参考SDK主链1/1、S4 fixture最终3/3与strict0，C有限复核闭合；SDK原DTO允许裁剪，不再把完整accounting缺失误判接口缺陷。ACP受影响旧回归原33项21pass/7fail/5cancel、HEAD仅两文件对照19项7pass/7fail/5cancel均保留；原自等待fixture及权限unknown dispose预期修正后，只复验12项通过，最终结果以E最终文档为准。

S4早期driver向用户共享stats追加19条唯一测试记录，已要求不重写共享日志；修后需临时账/共享无本次ID及环境恢复的实际隔离证据，不能用此前3/3直接覆盖此门。当前仅收到正在最终整理状态，不重复催促；待最终工件及goal结果。

S6现有真实非draft/prerelease桌面发行v2026.10.20/17/16，缺口精确为旧SDK/peer支持承诺、窗口/方向及旧writer业务格式原件；不再笼统写没有历史发行。ACP title在途EOF1、artifact uncertain EOF1分别保留，不以观察测试exit0冒正常CLI退出。

### 最终结果

S1通过；S2恢复与明确日志空格分批关闭；S3官方SDK支持范围限定通过，但ACP title在途及artifact拒绝仍CLI exit1、成功MCP工具/独立应用缺证；S4 fixture及最终隔离4/4通过、真实provider未验；S5无cgroup四项分批通过、enforcement未验；S6桌面候选已定位但旧SDK支持窗口/实物缺证。完整失败史、19条共享测试记录副作用及goal完成依据见closeout.md，覆盖13:51及更早在途状态。

> 后续ACP title在途取消与file_artifacts明确拒绝后的正常关闭已获attempt22真实CLI exit0及定向负例验证，见closeout.md末节。原退出1保留历史，artifact功能仍不支持，整体外部缺证不变。
