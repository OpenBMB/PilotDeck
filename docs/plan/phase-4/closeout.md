# 阶段2–4最终限定收口报告

2026-10-21，协调最终归并。**已授权本地工作及A–E新有界goal均完成；整体仍为部分验收，首里程碑未通过。** 这不是全部P0-26/P0-27标准互通通过，也不是发布批准。阶段2与阶段3结论分别沿[阶段2收口](../phase-2/closeout.md)、[阶段3收口](../phase-3/closeout.md)，不因后续本地通过而升级。

## 实际交付与验收边界

ACP已实现本地受限profile，从原Gateway准备、内容投影、adapter、权限及取消到薄stdio transport和CLI。A2A实现固定绑定、client-only、可信程序宿主入口，经原Registry→Factory→同handle.a2a接通原native事实与finite消费。没有新增第二业务store/registry/retry/history，没有开放模型remote Provider、服务端入口或UI/SDK公开接口。未发布bin，未提交、推送或部署。

| ACP原十一类 | 本地交付/结论 | 保留边界 |
| --- | --- | --- |
| initialize | 固定版本/profile及能力声明、一次响应 | 官方client互通缺证 |
| session/new | 原Gateway准备、固定root与原session身份 | 不认证所有平台环境 |
| prompt | 正常submit、结果及清理屏障 | 真实生成provider缺证 |
| update | 有界投影、顺序发送并await callback | 不响应callback的有限排空无保证 |
| permission | 原真实request/tool关联、allow_once/reject_once及迟答拒绝 | 不支持remember；不冒全部SDK managed路径端到端 |
| cancel | 原确认接口，normal_path_completed与unknown分开 | 非全资源释放receipt |
| unknown | 超时/失败保持unknown；业务码1000及安全诊断 | 不用本地清理补成功事实 |
| load | session/load显式不支持、-32601 | 历史恢复未实现，不算load通过 |
| MCP | 原strict发现/readiness/schema及失败回滚 | 不是任意编辑器MCP互通证明 |
| 可选能力 | 不支持方法明确拒绝，notification不响应 | 不声明未实现能力 |
| dispose | active/prepare/callback等待、EOF与CLI root释放 | 实际子进程与注入root计数分列，非全平台full drain |

| A2A原验收项 | 已收本地范围 | 限制 |
| --- | --- | --- |
| T1 卡片与scope | 发布前同binding card GET、同skill模式匹配、显式各操作scope、失败不激活 | 卡片不授予业务权限；官方peer缺证 |
| T2 operation/task身份 | 原native fresh准入、一次live execute、send/query/cancel/followup观察；同context两task交错及冷读不串线 | cold/ref不能mint发送资格；受控localhost非远端效果exactly-once |
| T3 内容与usage | 四Task出口运行时校验→原观察同commit→exact cold read→finite saved view；原P2关闭 | text/URL引用；坏内容整批unsupported并保真state；旧缺字段not_recorded；usage unavailable，不读取URI |
| T4 retry owner | unknown/append失败零自动重发；原owner、稳定单终态消费；waiting不变成功 | 不新增轮询/retry；saved view不是外部内容交付exactly-once |
| T5 query/cancel及释放 | 准确原target、确认来源；真实CANCELED才取消；宿主early stop/abort后等完整prepare→execute→append→consume和IO再关storage | adapter.dispose仅IO；raw session/裸Factory dispose不据此获得等价证明 |

启动缺配置只关闭能力；断连保身份且不重发未知副作用；卸载先停接单并等原完整操作；替换等待旧drain后建新绑定。这四场景已有本地定向证据，不能冒标准远端两端或所有无响应资源的证明。可信程序宿主入口真实可达，但不等于模型remote Provider/业务公开产品入口已开放。streaming、history、status.message内容消费、A2A server均不在已实现profile内。

## 最终证据与goal

详细失败、修复和分批出口以[验收表](acceptance.md)及[A](A.md)、[B](B.md)、[C](C.md)、[D](D.md)、[E](E.md)为准。没有为收口重复运行已绿测试，也不把分批结果写为最终全套重跑。

- T3：A7/E3/B4 distinct分批，最终strict分别e6a059/f3c1a3/19c3e7；C实际内容/usage复核关闭具体P2。
- 最后T2：同context双task宿主/native/localhost新增1/1，67d289；Gateway两日志等级窄修新增3/3，28de56；联合strict9b5bc6通过。sink双失败动态仅pump分支。
- Trace fanout：新增2/2，a7fd81；strict fac036通过。双错误身份与双gate等待、消费者诊断及stderr失败隔离已验证。首次fixture类型失败保留。
- A/B/C/D/E新有界目标均经实际update_goal返回complete，分别记录tokensUsed 14220/16944/10461/26548/29049；均无预算。只代表本组最终交付核对目标达成，旧blocked记录不再代表当前，也不证明旧大目标或里程碑全部满足。

## catch日志归并结论

[最终归并清单](catch-delta-reconciliation.json)读取五组最终delta：102唯一路径，A26/B16/C5/D11/E44，无声明路径重叠、无源码路径缺失。沿原writer与阶段1基线核对，Factory属A、finite/RuntimeObservation属B、MCP属D、entity/trace/adapter属E；只读复签不转移writer。Host旧catch/Promise.catch标签差异已按原body澄清，不计新增。

这是声明增量的路径与owner归并，**不是全仓变更穷尽证明或所有handler动态认证**。新增/修改可能重叠，不能相加；C旧修改数null不转为0。A阶段3逐站点日志故障断言、B两个Manager handler独立sink断言、C全handler/Windows、E旧固定stderr字段及name-only取消等级未全量复验等限制保留。Trace具体本地验证缺口已关闭，E unresolved为空仅限已定位本地项。

## 未通过项与后续边界

| 证据层 | 当前结论 |
| --- | --- |
| stub/受控fixture | 已完成适用定向门禁，具体计数按原表；不等价真实服务 |
| 真实本地传输/native持久 | localhost、双向stream、真实CLI子进程及冷打开已限定验证；fixture与真实路径分列 |
| 官方ACP client/A2A peer及旧发行 | 未运行官方双端/冻结旧peer互通，标准参考版本不替代执行证据 |
| 真实provider | 不以stub或零provider请求测试替代，已有额度限制保持 |
| Linux/cgroup及Windows | 对应已有环境/实机缺证保留，不认证隔离或跨平台全通过 |
| 重启/恢复 | native冷打开及本地重建覆盖有限；不冒OS重启、旧发行或所有执行状态恢复 |
| 前阶段遗留 | 累计树预算unavailable、规范原件及其他原缺证沿阶段2/3收口，不豁免 |

最终组交接与本次清单归并未留下已定位、仍需执行的授权内本地修复项；上述未支持能力和外部/动态覆盖限制未被改写为通过。需要官方两端、真实provider或指定平台的后续验收，应在对应条件与授权具备后另行安排，不无限重复本地探针。

本轮协调收口完成，按用户约定停止心跳2；不归档原会话，不进入阶段5。保留dirty、历史失败及全部原证据。
