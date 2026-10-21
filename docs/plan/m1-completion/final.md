# M1当前执行结论与唯一输入清单


## 最新用户范围裁决：旧sidecar暂缓，M1按调整范围通过

用户明确“先不管旧sidecar了，那个自带策略设计有问题”。当前host→指定旧sidecar的兼容实现与验收暂缓，不开发胶水层，不绕过插件能力检查。该方向真实功能失败及原证据保留，不能记作兼容通过；Windows也继续按此前要求暂缓。

此前唯一未闭问题为52及18个共享引用；在用户明确调整后的本轮范围内，已无剩余验收阻断，**M1按调整后的范围通过并收口**。这不是原全范围或全平台通过，也不取消旧侧车不兼容事实。已有Linux失败run、trace/SDK不完整和未知费用等证据边界保留。不启动后续阶段，不新增模型请求，不提交推送；心跳已停止。

## 历史判定（以下以当时范围为准）

## 当前最终判定：仅剩一个实质兼容失败

按用户本轮裁决及原60来源逐项归并，M1仍未通过；唯一实质未闭问题是52：当前host无法执行指定standalone_alpha1_lantay快照45838cf69f476edf8358617ab613698e0896fac5的旧sidecar，旧端缺agentLoopPlugins2。当前默认/minimal/legacy均在execute前正确拒绝；正确拒绝不是功能兼容通过。旧host→当前sidecar文本业务、真实旧writer保存与独立新旧reader冷读已通过。直接绕guard会改变插件/恢复/压缩策略语义，未作此降级。

关联未闭行06/08/09/13/14/17/18/21/24/31/36/44/45/46/52/53/55/57/60共19行，全共用上述一个问题，不是19个独立缺陷。其余原行在各自声明范围/用户裁决口径闭合，不泛化为所有custom实现、所有跨版payload或全平台认证。Windows用户暂缓，未验收。

已完成本轮LLMCenter Qwen/Claude/Google原协议真实验证、客户端取消与释放、Linux资源enforcement、真实模型→Nsjail工具效果及退出限定组合、规范回溯、旧SDK共同公开接口与双向Gateway/Module及legacy持久化。B复核后07原同源排空、59原选定资源退出及其派生P标签已关闭；无新增远端capture或服务端计算停止门。

Linux组合第二模型请求429导致原run failed/exit1仍保留；关闭的仅为实际工具效果及退出要求，不冒完整smoke或最终成功文本。trace/SDK incomplete与accounting null、旧void无receipt等边界照原工件保留。

累计14次generation+1次count=15次POST；7known/7unknown generation，已知provider total30626并非实际总消耗，费用unknown不补零。无新增调用、无本轮活动进程或远端残留。新增修改未提交，原dirty lock保留，无推送部署。

本轮验收与归并完成，删除验收心跳。后续工作是解决上述明确跨版策略/实现不兼容并按原真实peer复验；不能靠删门禁、伪造旧能力或重跑其他绿项宣布M1通过。

## 2026-10-21 16:47 当前收口（以下历史状态均以本节为准）

M1仍未通过。当前授权下已识别的独立准备、验证与有限重试已完成，无活跃测试、模型请求或本包service/cgroup。Windows按用户要求暂缓，不算通过。

已闭：jinan40 delegated memory/pids、CPU rlimit、kill/release与同级隔离；规范原件找回；当前a6独立构建的SDK→Gateway→stdio→Nsjail文件工具与清理零网络包；指定45838cf旧分支真实打包/共同公开exports、Gateway双向、Module已知帧、旧host→当前sidecar业务及原持久保存和第二进程新旧冷读。矩阵10/48/56按旧能力闭合，旧void不造receipt。历史性能不是新增重测门。

剩余三项：

1. LLMCenter Claude/Google尚未测通。主选均项目RPM429；冷却Claude备选返回渠道未启用，Google备选再次项目429。需要同账户渠道启用/限流解除后续测，不继续模型遍历。用户已接受代理API口径，官方直连/count/实账均非额外门。
2. 当前真实模型→Gateway/stdio→Nsjail组合（矩阵19/33同一案）。零网络真实工具/文件效果/清理已通过，真实模型包待可用路由，不能用分项或fixture冒过。
3. 当前host→指定旧sidecar功能兼容（52）。当前默认/minimal/legacy均因旧端缺必需plugin2在execute前拒绝；拒绝正确但业务不兼容。旧端固有恢复/压缩策略不等于当前minimal，不能跳过guard冒薄适配。反向成功不关闭正向失败；后续需明确兼容策略或完整实现与验证，当前无现成legacy降级profile。

累计9次generation+1次count POST；已知首4用量15792输入/177输出，其余5生成attempt及count用量/费用未知，不能补零。原失败保留。新增修改未提交，原dirty lock与共享安装保留，无推送部署。

本轮可执行交付均收取，停止心跳避免重复探针或已绿重跑；服务条件到位或兼容策略明确后续对应项。准确逐行证据见matrix与A/C/D/E组文档。

## 最新Linux与规范结果

jinan40 delegated专项1pass/0fail/0skip，memory/pids、CPU rlimit、真实PID kill和session group释放、创建失败回收及同级隔离通过；后置检查无本包残留，无sudo或父层持久变更。指定sandbox开发原件和配套验收规范已从git历史找回。因此下文L权限与N原件缺失标签已过时，按D.md最新证据关闭准确子义。旧规范完整性能/smoke历史失败不抹除，正按原60来源核实际剩余，不能冒全68项通过。用户指定LLMCenter Google/Claude测通及standalone_alpha1_lantay兼容对照仍由C/E推进，Windows暂缓。

## 当前最终续包结论（覆盖下方历史状态）

本次已完成所有已识别、当前账户与权限内可执行的定向provider项，M1仍未通过。累计5次generation及1次count POST，无重试扩探。已知服务usage为15792输入/177输出，另1个取消attempt的usage unknown；费用unknown，不补零，不将实扣账单作为额外M1门。

- 新增首内容后取消真实覆盖signal abort、reader cancel settled/release和socket关闭，C ffd5f4有限复核exit0。本route客户端取消/传输释放闭合，不证明服务端计算停止。
- 同账户原Anthropic count路径实际404，原runtime回退local9/exact=false并保留HTTP404；C 02339e有限核exit0。仅证明该次请求，wire只有modelName，不能将候选catalog record或本次404推广到所有channel。官方count成功/取消仍缺，停止重复探测。
- 矩阵02/A96、04/A121、11/A审190、28/C90已按原子义闭合。原20/25/29仅保官方identity/version及适用Google SDK环境等真实要求，不再挂价格、余额、实扣账单或首包4send上限。
- 完整a6提交CI查询无运行记录；旧候选仅桌面发行资料，不能证明不存在私发SDK，也不豁免旧SDK/Module兼容。

剩余确切条件：P为原适用官方服务身份/版本及对应count和SDK能力；L为专用memory/pids delegation与合法清理owner；N为被明确引用但缺失的docs/architecture/session-sandbox-development.zh.md原件/revision；K为受支持旧SDK/Module实物和支持窗口；W已有Windows承诺及CI入口，但缺当前M1提交实跑、runner image和对应原条款覆盖。详见C/D/E与matrix，不再把可执行首包技术限制冒外部阻塞。

本轮已识别独立可执行项均交付，停止监督心跳，输入或执行条件到位续对应包。不提交推送部署，原dirty保留；新增工作仍未提交。不宣布M1通过。

## 2026-10-21 15:14 真实provider包交付（最新）

用户明确接受未知费率后，E唯一执行真实小包，15:14:44–15:14:52 exit0：text 1发送完成、tool 2发送完成（read_file一次）、cancel 1发送SDK aborted；累计4发送，无重试或第五发送。服务报告输入15792、输出177，合计15969 tokens。四attempt在raw/terminal/trace/native/stats/冷读/SDK身份对应一致；C最终结构化只读审核已exit0，组文档已归并。工件位于 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-live-cYSYrV`。

取消时provider实际已completed且responseComplete=true，因此本次不证明真实流中断及资源释放。服务未报告nativeCost，实际账单unknown；本地估价0.0081615不是LLMCenter费用，不认证100元费用上界。summary缺费用已修为null而非0，原execution.log保留。临时配置删除与共享账隔离已核，详见E.md；trace/SDK incomplete边界沿C实际复核保留。

M1仍未通过：真实流取消、原适用多provider/官方count/账单，以及K/L/N/W外部缺证分别保留。下方“发送0”“等待报价”为历史状态，已由本节覆盖。C最终审核已落文：trace仍incomplete（各场景原因数24/24/23），SDK durable/incomplete且accounting null沿原DTO边界保留。固定包全部交付，停止本包心跳；不再自动发送或重跑本包。

## 2026-10-21 14:59 最新续包结论（覆盖下方历史输入状态）

用户已确认累计100元预算、桌面 `/Users/a1/Desktop/.env` 来源，以及旧版候选v2026.10.20；不再索要余额或重复确认候选。C已完成本次来源与费用准备goal；E本次实际goal为blocked，未假报完成。真实模型发送仍为0，M1仍未通过。

旧候选真实Gateway已完成双向协议不匹配拒绝及旧对旧业务控制，1/1、strict exit0；证明拒绝边界，不证明跨版功能兼容。原失败与证据详见E.md。provider固定小包driver的失败工件及清理反例已通过；选定LLMCenter路由价格接口401，模型目录不提供费率，内置估价不能充实际报价。已一次询问路由单价/倍率或免费依据，等待该输入后由C核费用、E唯一执行，继续最多4次发送、每次输出256、45秒、retry0及累计100元上限。

其余缺证仍为合法专用cgroup授权与规范原件、受支持旧SDK/Module peer及版本政策、Windows适用性与相应runner；单一路由成功亦不能自动关闭官方count、账单或多provider条款。当前可独立执行两包均已交付，只剩外部条件，停止m1-provider心跳，输入到位仅续相关包。未提交新增修改、未推送部署，原dirty保留。

## 历史首次收口记录（输入状态以上节为准）

2026-10-21。基线a6f2fbcd8。A–E本轮有界goal均实际complete；当前条件下可独立执行的新缺证已补，**M1未通过**。本轮新增测试/文档及driver修改未再提交，原pnpm-lock独立dirty保留。无真实模型请求、系统delegation修改、推送部署。

已新增：真实旧tag writer生成原件并经五业务进程完成新读/升级失败回滚/新进程升级追加/旧read，1/1及strict0；新提交独立frozen安装/必要构建；真正pnpm pack→独立consumer registry安装→两公开exports类型与runtime验证，包及基线专项2/2；Anthropic同链准入fixture、跨1+2+1共享发送上限、配置脱敏及finally清理均通过，零网络。原producer SIGKILL、等待恢复、方法目录及SDK本地十场景采用最终证据，不重复派工。

[60条矩阵](matrix.md)已按原身份逐行核对；当前闭合/混合缺证不换算百分比，不将阶段4新增能力作为M1额外门。剩余须以下输入：

| 输入类别 | 精确需要 | 输入后执行 |
| --- | --- | --- |
| P：真实服务与额度 | 确定service/version/route/model、当前可见额度或可核观察来源；批准固定小包最多4次发送、总输入上限、输出总预留1024/每次256、45s/retry0，并给服务认可exact-body输入保守上界口径。此为建议，尚未授权 | C/E沿已验证runner跑真实文本/工具/取消同次账、trace、冷读、SDK身份；官方count、真实账单、多provider条款各按实际服务能力补，单route不冒全通过 |
| L/N：平台与规范 | 专用于本包的合法delegated cgroup root、授权/父清理owner，或批准资源owner按D.md所列命令准备；sandbox权威原件及适用版本 | D单选尚未执行的memory/pids/PID kill/group release分支；CPU沿现rlimit，不新加cpu controller门槛；不重复四个无cgroup绿项 |
| K/W：支持范围与实物 | 确认候选v2026.10.20普通Transcript支持方向/窗口；另提供包含目标机制的实际旧SDK/Module peer及收据能力协商方向。明确M1产品profile是否含Windows，如含则指定授权runner/工具链 | A/E候选格式结果可按明确窗口采用；E/B核真实旧peer双向/拒绝行为。桌面tag没有SDK/Module2，不能替目标peer。Windows按适用实际条款验证，不泛化成全Windows产品全集 |

没有历史目标peer时应由支持owner明确首次发布/版本政策，并依权威条款判断哪些兼容项不适用；不能由测试组以“找不到”自行豁免。fixture JSON长度不是输入token上界，旧额度不能挪作新调用。已经存在的用户凭据不需重新发送，不在报告写密钥。

本轮各组依据见[A](A.md)、[B](B.md)、[C](C.md)、[D](D.md)、[E](E.md)。E实际goal complete报告150379 tokens/888秒，其他组实际结果已记录；协调未建goal。所有可执行项已交，剩余仅上述明确外部条件，停止M1定时心跳，避免无变化轮询。输入到位后只续对应包，不归档会话、不宣布M1通过、不自动进入阶段3–5/F功能。
