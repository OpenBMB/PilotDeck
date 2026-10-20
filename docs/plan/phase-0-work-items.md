# 阶段 0 工作项与来源处置

状态：计划整理完成；下列任务均未启动，不表示问题关闭或实现通过。编制日期：2026-10-19。

以 A–E 当前矩阵为输入，正文专题和 ACP 目标同样纳入。计划 ID 仅用于排期；原 issue、MC/TRACK/SEP/CG/CONTRACT ID 和原状态保留。每个任务的“差距”是交付包摘要，附录逐行来源是其不可删减的子范围；同一行列多个任务表示不同故障分别交付，不表示可用其中一个成功覆盖整行。

## 来源与证据分级

权威入口：[module-entity-contract](../architecture/module-entity-contract.zh.md)。ME 指该文对应主题；Runtime 指 [runtime contract](../architecture/agent-runtime-contract.zh.md)；LU 指 [lifecycle units](../architecture/lifecycle-units.zh.md)；EXT/IN/STATE/SESSION/UI/RESOURCE 指 [专项合同](../architecture/extension-session-contract.zh.md)；ACP 指 [ACP合同](../architecture/acp-integration-contract.zh.md)；SDK 指 [开发SOP](../sdk/pilotdeck-sdk-development-sop.zh.md)。精确条款定位继承附录原行，不将内部卡或审核结论提升为规则权威。

证据强度逐子项保留：代码静态缺口、受控/stub反例、真实本地传输或文件、真实provider、真实隔离、持久跨重启、部署证据互不替代。包内不取“最强一次”代表所有成员。条件性Port反例仍为条件性；满足和不适用的限定范围不因本计划改变。原始运行工件未逐一重新打开，本轮不宣称已重新认证。

特别限制：C M13迁移实验原临时产物已删除，仅存工具摘要/断言（正常7088与重叠7076被seed8覆盖不可混同）；E-22完整独立脚本/stdout未找到；旧 agent-runtime-review 的AR/并行台账及旧728原证据不可定位。以上不能补写成原始证据；后续需要时按P0-28/29/31补证。D历史Linux结果与E独立真实模型结果不等于当前dirty-source联合通过。

## 可交付任务

每项类型是包的主要工作性质。附录每条来源的明确缺口是独立子项：只修已证明不满足的部分；证据不足先补证；多个任务分别承接所列子义。子项交付以原行具体条件验收，不允许用包名或另一故障的成功替代。协议裁决P0-30涉及的子项在裁决前停止实施，其余已明确条款可独立拆包。阶段1、2属于首里程碑；阶段3–5只冻结范围概要。

<a id="p0-01"></a>
### P0-01 冻结输入与元数据候选

- 类型／阶段：实现修复；包 1，阶段 1。牵头：**M02 输入接纳**；协作：M01/M04/M05/M18。
- 权威条款：Runtime §2/§3.5；IN-02。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A-INPUT-001、A-META-002；direct/synthetic嵌套别名及同ID输入重投返回缺口。四态与证据强度按附录原行分别保留。
- 实现/准备前置：无；可先整理。
- 交付与完成条件：保存候选、receipt、首次Context/request同值；同ID同内容返回原接纳，异内容拒绝；外部修改不改变事实。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-02"></a>
### P0-02 收据与部分批次确认

- 类型／阶段：实现修复；包 1，阶段 1。牵头：**M04 提交与Transcript**；协作：M14/M16/M17。
- 权威条款：Runtime §5；X07/X08。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A-COMMIT-001/002、A-RECORDER-001、A-RECORDKIND-001、A-SUBSCRIBER-001；部分集合被当完整、scope遗漏、记录分类不一；异步subscriber回入read/flush导致commitTail循环等待（条件性可复现，不外推内置生产路径）。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-01](#p0-01)。
- 交付与完成条件：按原operation/scope/recordKind核对全部entry；部分成功仅恢复未确认部分；同类记录一次，不删合法raw/message两类。subscriber回入须明确拒绝或安全完成，不能让append永久等待；复验async回调、failureMode、dispose及多subscriber顺序，保留原适用条件。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-03"></a>
### P0-03 持久owner、游标和恢复准入

- 类型／阶段：实现修复；包 1，阶段 1。牵头：**M04 持久恢复**；协作：M01/M17/M21。
- 权威条款：ME persistence；Runtime §3/§5。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A-PERSIST/CHAIN/SESSIONPATH/RESTORE-002/003/REPLACE/OPLEDGER；旧cursor回退、身份碰撞、坏历史发布ready。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-02](#p0-02)。
- 条件门禁：仅恢复型query写入语义子项待P0-30裁决；身份碰撞、坏日志准入、cursor回退不等待该裁决。
- 交付与完成条件：独占写入或明确拒绝竞争；live/cold同事实；坏历史、冲突ledger及替换失败不发布恢复成功；原文件保留。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-04"></a>
### P0-04 投影水位与metadata尾部

- 类型／阶段：实现修复；包 1，阶段 1。牵头：**M04 投影驱动**；协作：M01/M13/M18/M21。
- 权威条款：ME projection/persistence。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A-PROJ/REGISTRY/HYDRATE/RESTORE-001/USAGE/META-001；坏cell隔离、注册原子性、nativeCost及陈旧tail。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-02](#p0-02)。
- 交付与完成条件：每cell按来源/版本/水位重建；坏cell不阻断其余；hydrate失败无半发布；usage/nativeCost及metadata live/checkpoint/cold一致。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-05"></a>
### P0-05 输入消费与applied确认

- 类型／阶段：实现修复；包 1，阶段 1。牵头：**M10 Steer**；协作：M01/M04/M05/M17。
- 权威条款：IN-03/04/05；X09。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A-STEER-001、B-X09-001；先ack后project、取消丢receipt、claimed无法闭合。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-02](#p0-02)。
- 交付与完成条件：同item保存→apply→ack；取消、投影失败和重投有明确已应用/未应用/未知；恢复零重复保存/副作用；followup受占用屏障约束。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-06"></a>
### P0-06 压缩提交与迟到候选

- 类型／阶段：实现修复；包 1，阶段 1。牵头：**M08 压缩**；协作：M04/M05/M07/M12。
- 权威条款：X03；Runtime保存后投影失败。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A-COMPACT-001、B-X03-001、C:P27；重复保存、迟到pending不闭合。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-02](#p0-02)。
- 交付与完成条件：manual/auto同revision仲裁；已存receipt只恢复投影；迟到summary复查signal/revision；unknown不伪失败。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-07"></a>
### P0-07 工具结果配对与补偿

- 类型／阶段：实现修复；包 2，阶段 1。牵头：**M16 结果投影**；协作：M04/M05/M06/M14。
- 权威条款：X06/X07/X08；Runtime §3/§5。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：B-M16-001/B-X08-001、D E6/E8；orphan静默丢弃、双补偿、成功被改错。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-02](#p0-02)。
- 交付与完成条件：同toolCallId保存/投影各一次；orphan/duplicate显式处置；保存后apply失败不执行工具或新造错误结果；late结果不二次终结。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-08"></a>
### P0-08 unknown与原operation核对

- 类型／阶段：实现修复；包 2，阶段 1。牵头：**M17 传输**；协作：M03/M04/M12/M14/M21。
- 权威条款：Module v2 第7项；X12。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：E-01/03/07/18/23、C:P22/P26；unknown降级、TCP重复执行、EOF与retention。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-02](#p0-02)。
- 交付与完成条件：原owner查询；新requestId不新执行；unknown到Host/SDK保持分类；accepted EOF、ACK/TTL、terminal链保留/释放有界且可核对。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-09"></a>
### P0-09 终态与SDK查询一致

- 类型／阶段：实现修复；包 2，阶段 1。牵头：**M21 Gateway结果投影**；协作：M03/M04/M13/SDK。
- 权威条款：SDK结果/错误/恢复；X11/X15。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A-GATEWAY-001；E-05/06/12；scope丢失、gap静默、尾错覆盖终态。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-04](#p0-04)、[P0-07](#p0-07)、[P0-08](#p0-08)。
- 交付与完成条件：Registry/live/replay/SDK引用同业务事实；project参数保留；缺页/乱序显式gap；尾错不覆盖确定结果或unknown；不另立结果权威。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-10"></a>
### P0-10 模块声明与创建前能力校验

- 类型／阶段：目标能力补齐；包 3，阶段 1。牵头：**composition 装配模块**；协作：M01–M21各Port owner。
- 权威条款：ME manifest MF-01–11。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：B/D/E明确缺完整manifest或等价记录，A/C证据未全；wire/config不能代替领域版本。四态与证据强度按附录原行分别保留。
- 实现/准备前置：无。
- 条件门禁：MC-03/05与未明确安全规范只约束其涉及的Port字段；已明确MF-01–11声明校验不等待其他模型政策。
- 交付与完成条件：实际替换边登记身份、版本、scope、owner、能力、依赖、生命周期、观测；创建前拒环/重复owner/缺必需与安全能力；部分创建逆序回滚；不将每个M变插件。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-11"></a>
### P0-11 插件与hook代次生命周期

- 类型／阶段：实现修复；包 3，阶段 1。牵头：**M07 Loop插件运行时**；协作：M05/M06/M09/装配模块。
- 权威条款：LU §1–5；EXT-02/03/05。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：B-M07-001；E-02/08/09/22；重入、旧句柄删除新注册、共享bus误关、取消后接纳。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-10](#p0-10)。
- 交付与完成条件：旧generation不写新状态；未返回create资源也清理；serial取消停止后续项；共享bus由装配owner释放；补handler重入与hook一次性证据。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-12"></a>
### P0-12 关闭、回滚与完成屏障

- 类型／阶段：实现修复；包 3，阶段 1。牵头：**M21 Handle与资源装配**；协作：M01/M03/M09/M12/M18/执行Host。
- 权威条款：LU §4；X11/X14/X15。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A-DISPOSE/HOST-001；E-04/11/14/15/16/17/24/26；漏title/Loop、同步throw跳清理、初始化迟到提交。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-10](#p0-10)。
- 交付与完成条件：stop→取消/实际drain→dispose；generator/delivery/registry独立确认；rollback保留主错并聚合清理错；close后无新listener/MCP/submit；enabled异常有调用失败事实。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-13"></a>
### P0-13 执行世界停止接纳与排空

- 类型／阶段：实现修复；包 3，阶段 1。牵头：**SessionExecutionProviderHost**；协作：M14/M15/M21/ExecutionWorldBundle。
- 权威条款：SEP-08；ME执行provider；四场景。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：D-WORLD-01、SEP Host active/late handle；关闭后仍接单、旧import跨generation写。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-10](#p0-10)。
- 交付与完成条件：Host等待active及late handle；所有公开world Port停止接单；lease释放与实际进程/文件操作结束一致；旧代不能覆盖新代资源。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-14"></a>
### P0-14 断连权限失效与一次消费

- 类型／阶段：实现修复；包 3，阶段 1。牵头：**M15 权限决定**；协作：M14/M17/Gateway交互。
- 权威条款：ME suspension；X06。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：D M15.b.2/E10；断连旧ask迟到allow仍可消费。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-08](#p0-08)、[P0-13](#p0-13)。
- 交付与完成条件：原request/session/binding/generation断连失效；重复/错scope/late答复不复活旧执行；allow/deny/ask/timeout各一次裁决，缺交互能力fail-closed。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-15"></a>
### P0-15 prepared绑定与取消/期限

- 类型／阶段：实现修复；包 4，阶段 1。牵头：**M12 模型调用**；协作：M11/M13/M17。
- 权威条款：X04；ME replacement/communication。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：B-X04-001；C:P13/P16–19；WeakMap绑定丢失、热换provider、方法signal/deadline丢失。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-10](#p0-10)。
- 条件门禁：仅预算role/disabled与profile相关行为待裁；prepared绑定和signal/deadline缺陷独立推进。
- 交付与完成条件：原prepared绑定旧代或明确拒绝；materialize/judge/budget每层原signal/deadline；默认装配物化有效；取消不新增attempt。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-16"></a>
### P0-16 逐attempt审计与stream释放

- 类型／阶段：实现修复；包 4，阶段 1。牵头：**M12 调用事实**；协作：M13/M17/M21。
- 权威条款：ME身份/调用/生命周期；X05/X12。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：C:P01/03/06–09/11/12/15；漏terminal、重启去重、未启动lease、close吞错及重复pull。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-08](#p0-08)、[P0-15](#p0-15)。
- 条件门禁：retry owner、settlement身份子项待裁；已证关闭/lease/重复pull和漏terminal不依赖无关政策。
- 交付与完成条件：每次发送独立attempt且一个终态；sink与snapshot配置分离；return/abort/retired/未next都可drain；已结束pull不新发送；冷查保留未知与冲突。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-17"></a>
### P0-17 usage/cost、校准与持久迁移

- 类型／阶段：实现修复；包 4，阶段 1。牵头：**M13 用量结算**；协作：M12/M06/M04/M21。
- 权威条款：ME持久/投影；X05。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：C:P02/04/10/21及M13.b.2；未发送估费、Anthropic初值丢失、取消空usage、迁移覆盖新append。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-16](#p0-16)。
- 条件门禁：retry/settlement/统计scope/预算政策分别约束相应子项；已知usage丢失、native stats迁移覆盖和校准错误保留明确修复。
- 交付与完成条件：逐attempt保留provider/estimated/unknown来源；未发不虚构消耗；校准只用对应输入；一次结算；迁移独占发布保留新append；live/cold/取消结果一致。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-18"></a>
### P0-18 辅助调用进入统一调用账

- 类型／阶段：实现修复；包 4，阶段 1。牵头：**M12 模型服务入口**；协作：M08/M18/Memory provider/公开host。
- 权威条款：UNI-01/04/05；ME Memory。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：C:P14/P20/P23–25；judge/summary/title/suggestion/Memory/public host旁路。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-16](#p0-16)、[P0-17](#p0-17)。
- 交付与完成条件：每入口有call/attempt/usage及取消scope；capture仍建议性，title失败不重写主结果；统一模型事实owner，不复制账本或retry。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-19"></a>
### P0-19 请求来源与精确重建

- 类型／阶段：实现修复；包 5，阶段 2。牵头：**M11 请求构建**；协作：M05/M12/M19/M20。
- 权威条款：ME request-reconstruction。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：C:P05/P28、B M11.b.2、E R-CONTENT；opaque错报完整、服务profile/Responses政策待裁。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-15](#p0-15)、[P0-16](#p0-16)。
- 条件门禁：仅emptytools普适解释、Responses身份/终态相关子项待裁；opaque来源不足不得报完整是已明确要求。
- 交付与完成条件：Context/canonical/实际attempt逐变换映射；无内容或映射明确gap；多模态/空tools按已裁profile验证；不得以refs猜重建。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-20"></a>
### P0-20 scope、producer水位与完整性

- 类型／阶段：实现修复；包 5，阶段 2。牵头：**M19 观测与实体副本**；协作：M20/各领域producer/执行Tracking。
- 权威条款：UNI-02/04/05/06；X13。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：E-10/19/20/21/25；TRACK-03/04；隐式store、混workspace、loss丢失、提前end。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-10](#p0-10)。
- 交付与完成条件：scope root注入共享副本；双project同ID不合并；child/remote共享结束屏障；flush期间loss不丢；reasons按scope传播，观测不改提交。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-21"></a>
### P0-21 统一实体查询与历史能力

- 类型／阶段：目标能力补齐；包 5，阶段 2。牵头：**M20 实体查询**；协作：M19/Gateway/SDK/各实体owner。
- 权威条款：ME entity-query/entity-history；SEP-05/06。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：SDK entities源/export与通用cursor/durable未实现；不能由空集推不存在。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-19](#p0-19)、[P0-20](#p0-20)。
- 条件门禁：仅统计fallback及涉及恢复型query行为待裁；scope隔离、能力/export、分页和完整性目标不等待其他政策。
- 交付与完成条件：协议→领域实体→operation/来源→同源查询可追溯；至少两真实领域源；能力协商、授权scope、分页、默认脱敏、重启gap/持久范围明确；运行态副本不变成业务registry。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-22"></a>
### P0-22 版本迁移、插件状态与fork范围

- 类型／阶段：目标能力补齐；包 1，阶段 3。牵头：**M04 恢复与分支**；协作：M07/M05/M21/执行provider。
- 权威条款：ME persistence；STATE-01–05；SESSION-01–05。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A fork/aux残留、B冷state丢失/升级空覆盖；全历史位置恢复未闭环。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-03](#p0-03)、[P0-04](#p0-04)、[P0-11](#p0-11)。
- 条件门禁：仅恢复命令/查询边界等实际冲突待裁；已明确状态版本/历史位置差距独立拆包。
- 交付与完成条件：相邻/未来版本显式处理；旧快照失败保留；fork新身份/对应历史点状态；历史、插件、文件、world分别声明恢复程度；不复制lease或重放effect。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-23"></a>
### P0-23 等待身份与恢复

- 类型／阶段：目标能力补齐；包 6，阶段 3。牵头：**Gateway 挂起交互模块**；协作：M15/M04/M10/M21。
- 权威条款：ME suspension；UI交互。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：E-13及W-IDENT/W-RESTORE；消费后ack失败悬空，统一持久等待缺口。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-05](#p0-05)、[P0-14](#p0-14)、[P0-22](#p0-22)、[P0-30](#p0-30)。
- 交付与完成条件：接受/投递/消费分开；同wait/request/代次唯一裁决；重复冲突/取消/重启明确；不可恢复返回能力边界，不复活Promise。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-24"></a>
### P0-24 Agent组合与父子边界

- 类型／阶段：目标能力补齐；包 6，阶段 3。牵头：**Agent composition 模块**；协作：M01/M12/M13/M21/执行provider。
- 权威条款：ME agent-composition。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A/E父子资源、能力/预算/usage、远程实现等价证据不全。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-12](#p0-12)、[P0-17](#p0-17)、[P0-22](#p0-22)、[P0-23](#p0-23)。
- 交付与完成条件：父子独立身份与借用资源owner；并发子项排空、预算/usage不重算；续接/one-shot/远程/workflow按真实能力分别验证。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-25"></a>
### P0-25 扩展生效、发现与展示

- 类型／阶段：目标能力补齐；包 6，阶段 3。牵头：**extension activation 模块**；协作：M07/装配模块/M12/M21。
- 权威条款：ME activation；EXT/RESOURCE/UI；ME channels。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A-REPLACE生效边、B/E回执/冻结兼容/资源过滤/renderer目标缺口。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-10](#p0-10)、[P0-11](#p0-11)、[P0-12](#p0-12)、[P0-22](#p0-22)。
- 条件门禁：仅实际发现的版本/边界冲突转P0-30；生效回执与资源能力缺口不等待全部裁决。
- 交付与完成条件：安装/启用/绑定/生效分开；回执含实际generation/延期/restartRequired；失败保留旧绑定；空过滤/项目覆盖/相对路径/旧版本及renderer降级逐项；平台送达不冒充提交。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-26"></a>
### P0-26 ACP标准接入

- 类型／阶段：目标能力补齐；包 6，阶段 4。牵头：**ACP adapter 模块（待接入）**；协作：Gateway/M01/M12/M14/M15。
- 权威条款：ACP合同十一类门禁。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：C ACP 11行均缺实现，Module负向拒绝不是ACP互通。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-09](#p0-09)、[P0-12](#p0-12)、[P0-14](#p0-14)、[P0-21](#p0-21)、[P0-23](#p0-23)。
- 交付与完成条件：标准client验证initialize/session/new/prompt/update/permission/cancel/unknown/load/MCP/可选能力/dispose；方向、一次响应、scope及drain逐项；未支持明确拒绝。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-27"></a>
### P0-27 A2A目标能力

- 类型／阶段：目标能力补齐；包 6，阶段 4。牵头：**A2A adapter 模块（待接入）**；协作：M12/M17/Agent composition。
- 权威条款：ME A2A-T1–T5。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：无卡片/远端task映射；sidecar/MCP/subagent不等A2A。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-08](#p0-08)、[P0-21](#p0-21)、[P0-23](#p0-23)、[P0-24](#p0-24)。
- 条件门禁：仅A2A重试归属涉及的冲突待裁，不把其他领域预算政策当依赖。
- 交付与完成条件：卡片与scope、operation↔远端task、内容来源、单retry owner、query/cancel确认、等待及四场景均有两端证据。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-28"></a>
### P0-28 准备真实环境与证据基线

- 类型／阶段：验收补证；包 7，阶段 1。牵头：**执行环境装配模块**；协作：provider维护者/发布维护者/M14。
- 权威条款：SEP-07；ME conformance。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：Darwin不足；远端历史Linux有失败/未跑，当前dirty源码与built不一致；官方provider与发布工件缺证。四态与证据强度按附录原行分别保留。
- 实现/准备前置：无；可先整理。
- 交付与完成条件：准备Linux/nsjail/rootfs/cgroup、provider、旧peer/SDK及干净独立构建位置；登记源版本与未提交范围、工具链、命令/工件/限制；不覆盖共享dist、不自动部署。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-29"></a>
### P0-29 首里程碑联合验收

- 类型／阶段：验收补证；包 7，阶段 2。牵头：**M21 联合验收入口**；协作：M01–M20/SDK/各Port owner。
- 权威条款：UNI-01–08；四场景；X01–X15；SDK SOP。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：真实provider/transport/隔离/重启、方法目录/类型闭环及十场景存在证据不足。四态与证据强度按附录原行分别保留。
- 验收前置：[P0-01](#p0-01)、[P0-02](#p0-02)、[P0-03](#p0-03)、[P0-04](#p0-04)、[P0-05](#p0-05)、[P0-06](#p0-06)、[P0-07](#p0-07)、[P0-08](#p0-08)、[P0-09](#p0-09)、[P0-10](#p0-10)、[P0-11](#p0-11)、[P0-12](#p0-12)、[P0-13](#p0-13)、[P0-14](#p0-14)、[P0-15](#p0-15)、[P0-16](#p0-16)、[P0-17](#p0-17)、[P0-18](#p0-18)、[P0-19](#p0-19)、[P0-20](#p0-20)、[P0-21](#p0-21)、[P0-28](#p0-28)、[P0-32](#p0-32)。
- 交付与完成条件：最终被审代码真实stdio/TCP/CLI/SDK同链证据；TS/schema/handler/SDK与新旧peer一致；每条缺证明确补证结果，失败回原条款不自动开发；M1范围无未解释缺口；仅本次验收涉及的P0-30裁决须完成，不要求无关后续政策已裁。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-30"></a>
### P0-30 待裁语义与字段owner

- 类型／阶段：协议裁决（明确争议）及owner证据核对（MC-03/05）；包 7，阶段 1。牵头：**权威协议索引维护模块**；协作：M04/M06/M12/M13/M20/执行world owner。
- 权威条款：ME冲突登记；全局台账document-decisions。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：retry owner、settlement身份、session→project统计fallback、role/disabled预算、emptytools普适解释、Responses终态/快照ID、恢复型query写入边界；MC-03/05先作字段/Port owner核对，sandbox规范原件缺失归P0-28。四态与证据强度按附录原行分别保留。
- 实现/准备前置：无；可先整理。
- 交付与完成条件：分别记录两端条款/版本/scope/唯一负责角色/结论理由及影响；不以较新文本胜出；未裁决依赖项不进入实现，明确缺实现不借裁决无限挂起。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-31"></a>
### P0-31 全范围联合验收与交接

- 类型／阶段：验收补证；包 7，阶段 5。牵头：**M21 产品验收入口**；协作：全部领域owner/发布与应用维护者。
- 权威条款：ME conformance；SDK SOP；专项合同。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：完整新旧版本、fork/挂起/多模态、外部示例/发布/浏览器/StaffDeck/SOP尚缺证。四态与证据强度按附录原行分别保留。
- 验收前置：[P0-22](#p0-22)、[P0-23](#p0-23)、[P0-24](#p0-24)、[P0-25](#p0-25)、[P0-26](#p0-26)、[P0-27](#p0-27)、[P0-29](#p0-29)。
- 交付与完成条件：以最终代码与包外consumer逐条复验；列满足/不满足/不足及恢复限制；发布验收与实现验收分别签认，不因局部成功宣称全迁移通过。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。

<a id="p0-32"></a>
### P0-32 产物归因与辅助存储

- 类型／阶段：实现修复；包 1，阶段 2。牵头：**M18 附属产物**；协作：M03/M04/执行world/M21。
- 权威条款：X14；ME projection/SESSION。公共边界：牵头与协作模块现有 Port、事实/投影及能力声明边界；具体代码/符号/行继承附录来源。
- 当前结论与差距：A-ARTIFACT-001；同workspace双owner文件混归因、fork辅助能力丢失。四态与证据强度按附录原行分别保留。
- 实现/准备前置：[P0-03](#p0-03)、[P0-12](#p0-12)、[P0-13](#p0-13)。
- 条件门禁：MC-05写点/owner核对约束文件状态子项；同workspace错误归因与辅助存储已证缺口不等待无关政策。
- 交付与完成条件：产物按实际owner/来源归因或明确不完整；finish一次；辅助存储/fork失败保留范围且不改主结果；title用18接账，生命周期用12排空。交付包括范围内实现或裁决/补证材料、原条款映射和必要双端复验记录；不以目录/接口存在或局部测试通过代替。


## 独立子项的唯一牵头与工作性质

包牵头负责集成交付，不改变下表子项的唯一领域owner；协作者只提供/消费Port或共同复验。同一来源可包含多种性质，但每种性质分别完成，补证失败不自动开修复。

| 子项（原P0下划分，不替换问题ID） | 性质与唯一牵头 | 协作/公共边界 | 交付及可验证完成条件 |
| --- | --- | --- | --- |
| P0-01/输入；metadata；IN-02 | 输入修复：M02；metadata修复：M18；输入重投目标补齐：M01 Inbox | M04保存、M05消费 | 前两者同候选live/durable；IN-02 pending/started/discarded/cold同ID无新事实；三者分别完成 |
| P0-02/subscriber | 实现修复：M04 SessionRuntime | subscriber扩展/read/flush | A-SUBSCRIBER-001条件性反例不再循环等待，失败/关闭/顺序有界；非生产必现声明保持 |
| P0-04/usage及cells；metadata-tail | 前者修复：M04投影；后者修复：M18 metadata | M13只提供原usage；M04只保存metadata | A-USAGE-001只修字段/水位投影；两turn/fallback/checkpoint/cold相同；tail并发最后值由M18确认 |
| P0-05/Steer；输入交付查询 | Steer修复：M10；非Gateway输入查询补证：M01 Inbox | M04保存、M21路由/查询 | 原item receipt→apply→ack；查询覆盖范围明确，不能用runs.get替代所有item查询，缺证先补 |
| P0-11/Loop；Hook | Loop修复/补证：M07；Hook修复/补证：M09 | composition拥有共享bus；调用方提供invocation | B-M07-001重入与迟到资源；E-02/08/09/22注册/serial/drain分别复验；bail/全scope一次性先补证 |
| P0-12/Host异常；Handle；SDK初始化 | Host异常修复：M03；Handle/资源装配修复：M21；SDK迟到初始化修复：SDK Query | M01/M12/M18资源owner | enabled失败事实、实际退出和timeout/close后零迟到submit分别交付，不能相互抵消 |
| P0-13/Host；native world | Host修复：SessionExecutionProviderHost；world修复：ExecutionWorldBundle | Lease/M14/M21 | 各自stop/drain/dispose，通用Host反例不直接判为nsjail同根因 |
| P0-15/prepared；budget取消 | prepared修复：M12；budget方法signal修复：M13预算Port | M11及M17 | 原绑定/物化取消和预算count取消分别复验；预算政策待裁不阻断单纯signal传递修复 |
| P0-16/attempt与模型stream | 修复：M12；registry/sink为其内部明确owner | M17传输、M13结算 | 每次发送身份/一次terminal/旧代排空；Google真SDK另补证，不伪装stub为live |
| P0-17/结算及stats；取消结果 | 结算/stats修复：M13；取消结果保留usage修复：M06 | M12供事实、M04/SDK消费 | 两层分别按原attempt比较；M06仅聚合不再次计费；A-USAGE-001不在此重复修复 |
| P0-18/辅助入口 | 实现接线修复：各入口的唯一领域模块（M08 summary、M18 title/suggestion、Memory provider、public-host、Router judge） | M12统一提供调用服务，M13记账 | 每个入口独立call/attempt/usage与取消证据，入口不新建账本；P0-18由M12集成 |
| P0-19/来源；profile编码 | 来源修复/补证：M11；provider编码：M12 | M05原输入、M20消费 | opaque变换可映射或明确gap；emptytools/Responses仅裁定子义后修改 |
| P0-20/记录；trace查询；兼容映射 | 记录修复：M19；现有query修复：M20；TRACK-04映射修复：SessionExecutionTracking | scope root注入，不另new权威store | producer/loss与查询scope/reasons分别确认；P0-21不重复修已有trace漏洞 |
| P0-21/公开目标；接入证明 | 能力补齐：M20查询（SDK adapter由SDK模块负责）；真实领域源接入/补证：各原实体owner | Gateway/SDK只读副本 | capability/export/cursor/持久范围可查；至少两真实源同sink、失败隔离、无重复效果；缺源不解释为空历史 |
| P0-22/状态；fork；版本 | 插件状态：M07；历史/fork/格式：M04；文件world恢复：执行provider | M05消费、M21对外声明 | 对应历史点/版本/文件范围各自确认；已有明确缺口修复，未验证组合先补证 |
| P0-25/生效；资源；展示 | 生效：activation模块；资源：discovery模块；renderer：展示模块 | M07/SDK/领域贡献owner | 各自能力/范围和回执明确；不把SDK结果修复归展示补证 |
| P0-28/环境与规范原件 | 验收准备：执行环境装配模块 | provider/发布/协议维护者 | 取得或明确缺失规范/工件与环境；找不到原件是证据不足，不凭空发明规则 |
| P0-30/字段owner核对 | 证据核对：执行world装配模块，索引维护者协调 | fileHistory/task/session consumer | MC-03/05先列实际写点、Port、失效与释放；只有真实冲突才进入协议裁决 |

未列出的包按正文唯一牵头执行；附录的具体失败、条件范围与证据层级仍是子项验收依据，不将已证故障全部降成补证。

## 矩阵逐行归并索引

只截取当前生效矩阵区段，不从后续历史probe新增任务。为保留混合判断，凡当前矩阵行出现“不满足”或“证据不足”均收录（包括主判断满足但注明其他缺口的行）；因此行数不等于缺陷数。多列UNI/四场景行保留每格判断。来源链接打开原文件，L编号和条款首列用于定位；摘录保留原条件、问题ID、代码及证据引用。组合汇总行引用多个包，不能重复计为新故障。

### A / coverage.md（当前段 L1–L124）

<a id="src-a-coverage-32"></a>
- **A/coverage.md:L32** — [P0-04](#p0-04)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M01.c.2 / I38–46；U06  /  session/projection/AgentTranscriptProjections533–541；AgentSession363–391；AgentSessionState34–42  /  **不满足**：A-USAGE-001，durable nativeCost在会话聚合丢失；history与summary分叉  /  A投影/C M13用量；修后两turn累计、fallback、checkpoint/cold reopen与原usage同值
  - 承接子义：[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-33"></a>
- **A/coverage.md:L33** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M02.a.1 / I57–65；R3.5  /  TurnInputProcessor29–35；TurnRunner205–221  /  **不满足**：A-INPUT-001 direct候选嵌套别名可变；普通公开blocks深复制对照不抵消  /  A候选/B M05；修后输入含metadata/content非法类型、外部修改与history隔离，保存/首次Context同值
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-34"></a>
- **A/coverage.md:L34** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M02.a.2 / I57–65；S3  /  TurnInputProcessor.accept；GatewayAttachmentTurnComposer56–85/173–193；createLocalGateway1445–1463  /  **满足**于本检查点的文本/附件候选来源：registered path、native upload lease与world import路径逐层已核对；正式attachment/upload/import记录  /  A输入/D执行世界与M15；本行不判断授权或OS隔离。隔离与权限组合在正文矩阵保留证据不足；同版Linux/rootfs/provider补证，不扩张本行结论
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-35"></a>
- **A/coverage.md:L35** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M02.b.1 / I57–65  /  TurnRunner205–206/213–221  /  **满足**：先accepted、后synthetic，保存及初始工作集合沿该顺序；source host控制及run-x7W57l  /  A/M04/B Context；候选引用不稳定另由M02.a.1/c.1和R3.5判不满足，不重复将顺序正确写成顺序失败；改组合后复验两入口顺序
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-36"></a>
- **A/coverage.md:L36** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M02.b.2 / I57–65；X01  /  TurnRunner206/221；AgentHandle.followup；AgentTurnInbox恢复  /  **满足**：只拼接本轮候选，queued synthetic native深复制/历史续轮不再接纳同候选；现有selector及run-x7W57l  /  不包含direct别名问题，已由b.1判不满足；A/B，改replay后复验原input一次/历史不重复组合
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-37"></a>
- **A/coverage.md:L37** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M02.c.1 / I57–65；R3保存投影/R5  /  TurnRunner213–222；runtime/context/CommitReceipt35–82  /  **不满足**：payload固定与save闭包实际输入分叉，A-INPUT-001；native reopen无diagnostics不证明一致  /  A提交/B应用；修后receipt entry/ref、候选及首request同值，写前失败/写后unknown不应用
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-39"></a>
- **A/coverage.md:L39** — [P0-08](#p0-08)、[P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M03.a.1 / I76–84；R5/X11  /  TurnRunner320–328/584–607；agentLoopSidecarClient reconciliation681–736  /  **不满足**：run-wmeNXV成功save后丢TCP响应，ledger unknown而host转model_error/registry completed  /  A host/E transport/B消费；保留unknown且查原operation，修后重跑相同断链窗，禁止用成功completed替代核对
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-40"></a>
- **A/coverage.md:L40** — [P0-08](#p0-08)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M03.a.2 / I76–84；L13–33  /  TurnRunner246–264/320–328；HostTurnUnitRuntime56–61  /  **不满足**：主错误优先有正向控制，但enabled在try前抛错无该unit failed观测，A-HOST-001；unknown分类反例同上  /  A host/E lifecycle；direct自定义precondition反例不冒充内置factory复现；修后enabled/end-hook/诊断双失败与unknown优先
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-42"></a>
- **A/coverage.md:L42** — [P0-08](#p0-08)、[P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M03.b.2 / I76–84；R5  /  TurnRunner269–273/331–337；AgentSessionEventRecorder.completeTurn；Gateway terminal ack链  /  **不满足**：本地唯一保存成立；A-GATEWAY-001 registry持久失败与交付确认分叉、run-wmeNXV未知被确定化  /  A提交/E Gateway；两种持久owner分别确认，修后registry写前失败/写后ack-loss/冷replay无伪造确定终态
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-43"></a>
- **A/coverage.md:L43** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M03.c.1 / I76–84；X14/L13–33  /  TurnRunner243–280、finishArtifacts362–378、title723–824、suggestion836–862  /  **不满足**：title同步throw可进入主错误路径；suggestion等待影响terminal且dispose迟到；A-DISPOSE-001与metadata反例  /  A附属/E关闭；明确必需/可选任务及所有owner，修后optional失败不重写已确认result、取消排空旧任务
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-44"></a>
- **A/coverage.md:L44** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M03.c.2 / I76–84；R5/X15交接  /  TurnRunner287–290/finally；AgentSession284–286；Handle244–297  /  **不满足**：run-hh1XMk正常树成立，但factory遗漏runner title取消、cleanup失败仍disposed；run-dUqnGU/A-DISPOSE-001  /  A Session/E M21及E-11；修后主result保持、Handle实际退出/后台任务/交付屏障分别证实；无需等待修复才结束本条审查
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-45"></a>
- **A/coverage.md:L45** — [P0-01](#p0-01)、[P0-02](#p0-02)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M04.a.1 / I95–103；R5  /  CommitReceipt35–82；writer attribute/ack/query  /  **不满足**：A-COMMIT-002共享writer scope遗漏session/turn，A-INPUT-001候选分叉；保留conditional应用前提  /  A Port/B调用方；实际现有单事件caller与通用Port分别保留，修后session/turn/recordKind/payload冲突与原operation查询
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-47"></a>
- **A/coverage.md:L47** — [P0-03](#p0-03)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M04.b.1 / I95–103；R5/U03  /  session/events/SessionRuntime143–179；JsonlSessionPersistence20–69；ProjectSessionFactory166–180  /  **不满足**：A-PERSIST-001；run-9TCqEN双应用重复sequence；run-JEaTbp单应用已写17却restoreState16导致第二条17  /  A runtime/writer/E factory/业务owner；修后已确认事实不回退、原owner核对未知、竞争者在副作用前拒绝，cold恢复可继续
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-48"></a>
- **A/coverage.md:L48** — [P0-02](#p0-02)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M04.b.2 / I95–103；R5/X07  /  InMemoryTranscriptWriter66–68；JsonlTranscriptWriter116–121；recorder291–305  /  **不满足**：A-RECORDKIND-001分类不一致；A-RECORDER-001部分batch保存后恢复不完整  /  A writer/B M16/D M14；修后两合法recordKind来源、exact entry/ref、部分suffix查询、关闭后明确拒绝，不重执行工具
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-49"></a>
- **A/coverage.md:L49** — [P0-02](#p0-02)、[P0-03](#p0-03)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M04.c.1 / I95–103；R3保存投影/R5  /  CommitReceipt.queryCommitEntries73–80；sessionOperationLedger193–237  /  **不满足**：A-COMMIT-001任一entry被当完整operation；A-OPLEDGER-001冲突unknown恢复覆盖  /  A Port/E transport/B业务；repair按原operation验证完整集合，冲突终态显式unknown/error；真实caller范围仍按原conditional保留
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-50"></a>
- **A/coverage.md:L50** — [P0-03](#p0-03)、[P0-04](#p0-04)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M04.c.2 / I95–103；R2/U06  /  AgentTranscriptProjections；SessionProjectionDriver70–81/143–218；Registry16–43；ProjectSessionStorage337–365  /  **不满足**：A-PROJ/REGISTRY/HYDRATE/RESTORE/USAGE系列；run-jqHDrB正常codec/version/anchor控制不抵消  /  A projection/领域消费者；修后坏cell隔离、原子hydrate、每cell水位、诊断 admission/查询一致、cold reopen
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-51"></a>
- **A/coverage.md:L51** — [P0-32](#p0-32)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M18.a.1 / I361–369；X14  /  FileArtifactCollector177–228/308–343；TurnRunner362–378  /  **不满足**：run-sZF72G两个实际Gateway/Bash各自live/native/history均归入双方文件，归因不可靠；A-ARTIFACT-001条件保留  /  A附属/D workspace与工具；修后同workspace多owner归因或显式不完整、finish一次、主结果不重存
  - 承接子义：[P0-32](#p0-32)：产物归因及辅助存储/文件恢复差距。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-53"></a>
- **A/coverage.md:L53** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M18.b.1 / I361–369；X14  /  TurnRunner723–824/836–862；SessionTitlePort；project provider装配  /  **不满足**：run-VoXcGj/run-hh1XMk正式Handle关闭未取消父title；子isSubagent禁用title，不能假作子title通过  /  A任务/E lifecycle；修后title/suggestion所属scope、失败不重写主结果、旧generation保留与排空分别验证
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-54"></a>
- **A/coverage.md:L54** — [P0-03](#p0-03)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M18.b.2 / I361–369；R5/U07  /  TurnRunner773–785/dispose713–721；SessionMetadataStore；createAgentSession196–245  /  **不满足**：native释放后title写旧memory；run-JEaTbp ack/reload重复17，A-DISPOSE-001/A-PERSIST-001  /  A任务/M04/E Handle；修后开始保存须排空、关闭后拒绝新append、迟到guard与provider取消；syscall/自然磁盘fault证据未取得不影响已证不符合
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-55"></a>
- **A/coverage.md:L55** — [P0-01](#p0-01)、[P0-04](#p0-04)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M18.c.1 / I361–369；R3.5/U03  /  SessionMetadataStore.record96–111/reappendTail80–93  /  **不满足**：A-META-001/002，陈旧tail覆盖new及候选嵌套alias导致live/durable不同  /  A metadata/M04；修后串行或revision、候选冻结，native最后值/live/cold同值
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-56"></a>
- **A/coverage.md:L56** — [P0-04](#p0-04)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：M18.c.2 / I361–369；L13–33/X14  /  TurnRunner.finalizeSessionMetadata826–834；MetadataStore.tail  /  **满足**于独立尾部保存：失败被隔离，不重新调用host result提交；host finalization/metadata-tail控制  /  A metadata/E诊断消费者；版本回退另由c.1与A-META-001判不满足。改尾部后复验主result一次、尾部异常及finally仍结算；诊断完整性不由本行推定
  - 承接子义：[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-92"></a>
- **A/coverage.md:L92** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X01 / 主责  /  **不满足**：M01→M02→M04→M05；A-INPUT-001候选/receipt分叉，run-x7W57l保存input对照  /  A输入/提交、B Context；同candidate/entry来源、失败不应用，queued历史不重接纳
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-94"></a>
- **A/coverage.md:L94** — [P0-06](#p0-06)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X03 / M04边界  /  **不满足**：A-COMPACT-001保存成功投影失败后重复保存；ManualCompactionController118–156/compact writer  /  B M08/M05、A M04；保留原receipt只恢复投影，复验manual/auto同revision、取消/冷重开
  - 承接子义：[P0-06](#p0-06)：压缩revision/receipt和迟到候选闭合。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-96"></a>
- **A/coverage.md:L96** — [P0-04](#p0-04)、[P0-17](#p0-17)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X05 / session聚合边界  /  **证据不足**：C模型usage→turn，A-USAGE-001已判A投影不符合；未取得两端完整settlement逐attempt联合对照  /  C M12/M13、A M01/M04；补证原settlement/aggregate/cold账一致；C原证据与A nativeCost缺口分别保留
  - 承接子义：[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-98"></a>
- **A/coverage.md:L98** — [P0-02](#p0-02)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X07 / 主责提交端  /  **不满足**：A-RECORDKIND-001/A-RECORDER-001；执行fact、model message分类/partial batch不统一  /  D执行/B投影/A保存；复验两类来源、同类去重、写前失败/写后unknown/重开suffix，不重做工具
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-99"></a>
- **A/coverage.md:L99** — [P0-02](#p0-02)、[P0-07](#p0-07)、[P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X08 / 主责提交端  /  **不满足**：CommitReceipt多entry恢复缺口/A-COMMIT-001及TCP unknown；未声称已证全部补偿竞态  /  B M16/M05、A M04；修后同toolCallId真实/补偿互斥、持久部分成功查询，保留未知不盲补
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-100"></a>
- **A/coverage.md:L100** — [P0-05](#p0-05)、[P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X09 / 主责提交端  /  **不满足**：A-STEER-001先ack后projection；run-wmeNXV部分保存/丢响应跨层状态分叉  /  B M10/M05、A保存、E传输；同item receipt→mutation→ack，投影失败可查未应用项
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-101"></a>
- **A/coverage.md:L101** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X10 / host触发边界  /  **不满足**：HostTurnUnitRuntime.enabled在try前故障无该invocation失败事实，A-HOST-001；内置正常hook唯一控制保留  /  A M02/M03、E M09/B M07；修后scope/调用身份一次、异常诊断不盖主结果；自定义fixture范围明确
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-102"></a>
- **A/coverage.md:L102** — [P0-03](#p0-03)、[P0-09](#p0-09)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X11 / 主责  /  **不满足**：A-GATEWAY-001/A-PERSIST-001/A-DISPOSE-001及run-HPQTMs；host/operation/registry/资源四层不能互推  /  B M06、A M03/M04/M01、E M21；各自屏障/unknown/迟到隔离，修后同时验保存次数与实际退出
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-103"></a>
- **A/coverage.md:L103** — [P0-03](#p0-03)、[P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X12 / M04业务核对边界  /  **不满足**：run-wmeNXV实际TCP成功save丢响应后ledger unknown、host model_error；operation恢复冲突A-OPLEDGER-001  /  E M17、A原operation owner、B/D/C各业务端；修后原身份查询、未知不重试、一次实际副作用；A不覆盖全部wire方法
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-104"></a>
- **A/coverage.md:L104** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X13 / 发出owner facts边界  /  **证据不足**：公共RuntimeObservation及转发保留原record的接线已读，business receipt不查遥测；A host/commit trace未接Gateway实体store，两个A实体同sink查询未证明  /  A发出/B/C/D领域源、E M19/M20；可读发出/缓冲/查询点已在conformance-review逐项处置；缺生产联合行为证据，不是环境不可读或整体通过
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-105"></a>
- **A/coverage.md:L105** — [P0-01](#p0-01)、[P0-04](#p0-04)、[P0-12](#p0-12)、[P0-32](#p0-32)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X14 / 主责  /  **不满足**：A-META/ARTIFACT/DISPOSE，run-hh1XMk正常树不抵消title与tail问题  /  A M18/M03/M04、E lifecycle、D文件provider；修后task次数/版本/释放、主result不重写
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-32](#p0-32)：产物归因及辅助存储/文件恢复差距。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-106"></a>
- **A/coverage.md:L106** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：X15 / A关闭交接边界  /  **不满足**：正式factory遗漏runner/title，run-dUqnGU清理拒绝仍disposed；E-11只读关联  /  E M21主责、A factory/session；修后generator exit、background task、drain/detached、registry版本分别验证；A conditional/E confirmed不互换
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-113"></a>
- **A/coverage.md:L113** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：UNI-02  /  **证据不足**：沿用RuntimeObservation；发出/缓冲/文件/转发点已补读登记，但A领域实体未形成共享查询闭合证明  /  A producer/E M19；详见conformance-review接线表，区分统一trace与Gateway entityChange，缺口为当前接线/联合行为不足，不归环境
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-114"></a>
- **A/coverage.md:L114** — [P0-01](#p0-01)、[P0-03](#p0-03)、[P0-04](#p0-04)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：UNI-03  /  **不满足**：A-INPUT-001/A-PERSIST-001/A-META-001/002；候选/事实分叉与旧cursor重写  /  A提交/metadata、B应用/E factory；修后列全写点/收据、单operation与live/cold一致
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-115"></a>
- **A/coverage.md:L115** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：UNI-04  /  **不满足**：实际factory/lease已追踪，但sync candidate dispose跳过LSP、Handle遗漏title；run-1eln0L/run-hh1XMk  /  A composition/E lifecycle；正常scope实例合法，失败路径未闭合；修后初始化回滚/依赖顺序/实际资源释放
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-116"></a>
- **A/coverage.md:L116** — [P0-08](#p0-08)、[P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：UNI-05  /  **不满足**：原operation/entry及stdio/TCP转发身份已审并补完整表；run-wmeNXV同operation unknown与host/registry确定终态冲突  /  A原fact/E transport、C attempt；原record的accept不重编号是正向局部事实，不能抵消跨层终态冲突；修后原身份核对/恢复，不双重裁决
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-117"></a>
- **A/coverage.md:L117** — [P0-03](#p0-03)、[P0-04](#p0-04)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：UNI-06  /  **不满足**：A-USAGE-001/A-RESTORE-001/002/A-PROJ-001；兼容read/query和恢复/完整性分叉  /  A projection/兼容、E query、C usage；修后同源/缺口原因、cold/live/history/export一致
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-118"></a>
- **A/coverage.md:L118** — [P0-01](#p0-01)、[P0-04](#p0-04)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：UNI-07  /  **不满足**：metadata嵌套alias/陈旧tail、payload alias重分配、closed runtime memory迟到写  /  A副本/cache/M04、D文件世界；修后保留/失效/释放及canonical payload同源
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-119"></a>
- **A/coverage.md:L119** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：UNI-08  /  **证据不足**：本机source/stdout/TCP/真实Bash/跨进程已有多项；接线已核对，仍缺同sink两个A生产实体联合结果  /  A提供事实/E sink-query；现有fixture双实体与A真实业务证据各有范围，未拼成未运行的共同验收；补证条件已登记，无需重复已有反例
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-120"></a>
- **A/coverage.md:L120** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：启动缺失/失败 / authority-replacement  /  **不满足**：staged rollback正常可保持旧runtime，但sync title dispose使候选LSP清理跳过；run-1eln0L；required/optional默认见下方能力表  /  A装配/E资源；修后stage主错+清理双错全部保留且后续owner实际清理，不能将fallback计成功
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-121"></a>
- **A/coverage.md:L121** — [P0-08](#p0-08)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：运行断连 / authority-replacement  /  **不满足**：run-wmeNXV实际TCP断链保存已完成仍host确定model_error；自然provider网络取消则证据不足  /  E transport/A提交/B消费；修后未知查询/禁止重做；真实provider能力另需相同source环境补证
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-122"></a>
- **A/coverage.md:L122** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：主动卸载 / authority-replacement  /  **不满足**：run-VoXcGj/native应用delete及run-hh1XMk正常树，父title未取消、释放后仅memory；清理拒绝仍disposed  /  A/E；修后stop→drain→dispose、后台任务/实际子进程与writer接纳边界，不能以close成功覆盖
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-coverage-123"></a>
- **A/coverage.md:L123** — [P0-03](#p0-03)；[原矩阵](../architecture/runtime-review-20261016/A/coverage.md)
  - 原行：实现替换 / authority-replacement  /  **不满足**：run-JEaTbp已写title17被旧snapshot16覆盖，新completed duplicate17/cold失败；正常generation绑定控制保留  /  A factory/M04/E generation；修后先确认在途持久、禁止cursor倒退、旧scope迟到不污染新scope；watcher特有触发无证据单列限制
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。

### A / conformance-review.md（当前段 L1–L194）

<a id="src-a-conformance-review-19"></a>
- **A/conformance-review.md:L19** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：Runtime §2：Transcript/Context/Request、领域私有状态与观测各有owner；不得共享可变别名  /  TurnInputProcessor29–35；TurnRunner205–222；MetadataStore96–111；CommitReceipt35–95  /  不满足：A-INPUT-001/META-002候选与权威值分叉；三个消息集合及owner结构已读  /  A输入/metadata/M04，B Context；固定候选后核对receipt、首request及cold值
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-21"></a>
- **A/conformance-review.md:L21** — [P0-03](#p0-03)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：Runtime §3规则2/4：历史entry/位置来源、重开身份、不猜文本相等  /  AgentTranscriptProjections/replay；TurnRunner453–461；resumeAgentSession62–120  /  不满足于完整恢复：A-RESTORE-002错误日志仍发布可运行实例；正常entry来源对照保留  /  A持久/恢复、B Context；错误诊断、旧映射缺口及新context身份显式核对
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-22"></a>
- **A/conformance-review.md:L22** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：Runtime §3规则5：嵌套content/metadata隔离  /  输入、metadata写点同上；AgentTurnInbox.validateNew/restore  /  不满足：direct/synthetic与metadata别名反例；queued普通候选深复制正常  /  A/B；分别复验direct/queued/synthetic，不能用单一入口通过覆盖其余入口
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-23"></a>
- **A/conformance-review.md:L23** — [P0-02](#p0-02)、[P0-05](#p0-05)、[P0-06](#p0-06)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：Runtime §3规则6及保存投影：工具配对、先保存后apply、投影失败只修投影  /  CommitReceipt；ManualCompactionController118–156；TurnSteerDelivery24–62；recorder291–305  /  不满足：A-COMPACT/STEER/RECORDER/COMMIT-001；M16/M05全部算法不在A内部范围  /  A保存/B应用/D执行；原toolCallId/receipt、partial suffix及unknown核对，不重做工具
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-06](#p0-06)：压缩revision/receipt和迟到候选闭合；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-24"></a>
- **A/conformance-review.md:L24** — [P0-08](#p0-08)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：Runtime §4：身份语义、同事件转发、producer顺序/重启、sink副本与失败隔离  /  下方观测接线表；RuntimeObservation、LifecycleUnitEvents  /  不满足整体因果闭环：run-wmeNXV原operation unknown被host确定化；转发保留record与公共producer是正向局部证据  /  A/E与业务owner；身份不等于终态一致，补原operation核对；双实体查询另记证据不足
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-25"></a>
- **A/conformance-review.md:L25** — [P0-02](#p0-02)、[P0-03](#p0-03)、[P0-09](#p0-09)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：Runtime §5：六种完成事实、精确entry收据、confirmation-only/unknown不造exactly-once  /  TurnRunner269–337；Handle244–297；CommitReceipt；writers/runtime  /  不满足：A-GATEWAY/PERSIST/DISPOSE/COMMIT/RECORDKIND；operation、host、registry、drain各不互证  /  A/B/E；修后同时验原事实、各owner收据、实际退出与交付
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-26"></a>
- **A/conformance-review.md:L26** — [P0-08](#p0-08)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：Runtime §6正常/取消/断连/恢复示例；生命周期units Host与Loop分离、必需尾部finally  /  host units/TurnRunner；四场景表；run-HPQTMs/wmeNXV/hh1XMk  /  不满足：正常控制存在，断链unknown、title与清理反例保留  /  A/E；Loop units归B，不能以unit completed代表Handle或delivery排空
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-27"></a>
- **A/conformance-review.md:L27** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：manifest：moduleId、contract/version、implementationId、scope/instancePolicy  /  createAgentSession；ProjectSessionFactory125–201；ProjectRuntimeRegistry；sidecar binding  /  证据不足：现有binding/config记录可定位，但未取得A全部可替换Port对应这些字段的等价装配记录及校验联合证据  /  A装配/E资源；不要求每个M切片变插件；后续按真实Port提交记录，不能把目标manifest字段说成现有wire
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-28"></a>
- **A/conformance-review.md:L28** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：manifest：provides/requires、required/optional/safety capabilities与alternatives，激活前版本/环/重复owner校验  /  ProjectSessionRuntimeBundle；ProjectRuntimeResourcesBundle；外部loop conformance记录  /  证据不足：已证缺stream/identity在execute前拒绝，未证明跨A全部依赖图与能力组合；隔离无host fallback规则归D  /  A/E/D；列明确依赖与默认分支，生产缺失/冲突分别验证
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-29"></a>
- **A/conformance-review.md:L29** — [P0-12](#p0-12)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：manifest：owner/state、lifecycle、observation和初始化回滚  /  scope/resources/factory；run-1eln0L/hh1XMk；观测表  /  不满足：sync dispose跳过后续LSP清理、title未归Handle排空；A实体tracking闭环不足  /  A/E；主失败与全部rollback失败保留，实际资源排空后才确认
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-30"></a>
- **A/conformance-review.md:L30** — [P0-01](#p0-01)、[P0-08](#p0-08)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：communication：command输入/候选/可写字段，失败/取消/重试/幂等/收据  /  方法语义表；input/commit/metadata/close  /  不满足：候选别名、unknown确定化及清理确认反例  /  A各owner/E传输；修后方法返回与持久/资源确认分开
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-31"></a>
- **A/conformance-review.md:L31** — [P0-03](#p0-03)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：communication：query不修事实，observation不作提交  /  readAgentProjectSessionTranscript249–255；GatewaySessionHistoryBundle122–134；TraceStore  /  不满足于恢复型history query：读取前调用replacement recovery，可回滚/发布存储变更；纯trace查询仍只读  /  A读侧/E Gateway；应区分恢复command与snapshot query或明确协议差距，保留原日志/事务核对证据；不新增问题行
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-32"></a>
- **A/conformance-review.md:L32** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：communication：event持久与瞬态分开，serial稳定顺序，parallel排空并聚合，waterfall/bail声明  /  HostTurnUnitRuntime32–87；SessionRuntime115–179；resources416–425  /  不满足：enabled异常无调用失败事实；sync清理破坏parallel聚合。A宿主无waterfall/bail实现，扩展执行本体归B/E  /  A host/E composition；修后precondition/后续unit与同步/异步多清理失败复验
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-33"></a>
- **A/conformance-review.md:L33** — [P0-03](#p0-03)、[P0-12](#p0-12)、[P0-25](#p0-25)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：replacement：观察/增强/必需执行/安全/绑定provider五类默认行为；四种边界与阶段原因  /  coverage能力矩阵；factory/router/registry；run-NBGOxw/JEaTbp  /  不满足：配置回执与运行generation可分叉；cursor回退、后台任务和dispose确认反例  /  A/E/D；声明降级/延后生效，原generation与事实保留；真实provider断链另缺证
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-34"></a>
- **A/conformance-review.md:L34** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：persistence第1项：格式版本/相邻迁移、只读内存转换、独占升级、失败保留、未来拒绝  /  TranscriptReader15–114；TranscriptEntry；SessionEventLogValidation26–135；checkpoint parser50–99  /  不满足：原始Transcript没有覆盖全部事件的版本迁移/未来格式拒绝闭环，reader仅形状筛选；checkpoint版本拒绝不能代表Transcript迁移  /  A持久/恢复；需定义历史格式与显式迁移后复验旧/未来/半成品，原始历史不得删除；不以未运行迁移当通过
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-35"></a>
- **A/conformance-review.md:L35** — [P0-03](#p0-03)、[P0-04](#p0-04)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：persistence第2项：投影版本/水位/来源失效，cache不反写，迁移与尾部修复分开  /  registry/driver/codec/checkpoint；run-jqHDrB/4LDoTp  /  不满足：A-PROJ/HYDRATE/RESTORE-002；版本/anchor正常重建六案保留  /  A projection；每cell水位、decode失败、坏中段/尾部及cold/live查询共同核对
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-36"></a>
- **A/conformance-review.md:L36** — [P0-03](#p0-03)、[P0-22](#p0-22)、[P0-32](#p0-32)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：persistence第3/4项：导出边界、fork身份/确认点、缺能力不伪空、无外部副作用重放  /  forkSession420–472；storage child；export/native archive；run-KLtAFJ  /  不满足：child辅助能力丢失、部分fork残留、错误日志read/export不一致  /  A/D/E；分别报告历史/插件/文件/执行世界恢复范围，原session与effect保留
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合；[P0-32](#p0-32)：产物归因及辅助存储/文件恢复差距。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-37"></a>
- **A/conformance-review.md:L37** — [P0-19](#p0-19)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：request reconstruction：三层、临时提示、canonical/实际请求、logicalCallId/attempt、不可重建原因  /  A accepted_input/receipt与TraceStore projectRecord/query；请求构建/发送归B/C  /  证据不足于A提供的完整来源；正常保存/首request核对存在，真实请求全变换及attempt重建无A联合证据  /  A来源/B M11/C M12/E trace；correlation模式主动裁剪内容，不宣称精确可重建；snapshot profile另验
  - 承接子义：[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-38"></a>
- **A/conformance-review.md:L38** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：entity query/history：owner与副本、durability/completeness/reasons、分页、scope、重启gap及兼容  /  createLocalGateway591–595/1007；TraceStore；E/D公开查询  /  证据不足于A实体接入；现行entity store主要execution源，A host/commit trace不自动进入该查询；目标分页/持久读取未实现  /  A producer/E M19/20/D源；不把查询空集解释为实体不存在，两个A实体同sink仍未验
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-39"></a>
- **A/conformance-review.md:L39** — [P0-02](#p0-02)、[P0-08](#p0-08)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：types：领域事实、Module v2/Gateway/SDK/ACP来源分开；方法目录/输入/结果/错误/事件/能力/兼容同步  /  TranscriptEntry/CommitReceipt/SessionEventStore；sidecar协议与Gateway映射；DOC-01边界  /  不满足于A错误/事实映射：RECORDKIND及TCP unknown跨层失真。schema/TS自动对拍无完整证据，不因类型可编译判通过  /  A事实/E wire/B/D/C消费；新旧peer、未知枚举/字段、能力不足按各协议复验；ACP本体非A
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-41"></a>
- **A/conformance-review.md:L41** — [P0-03](#p0-03)、[P0-05](#p0-05)、[P0-23](#p0-23)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：suspension：原owner保存等待、接受/消费分离、重复/冲突/旧代次/取消、不可恢复明确  /  AgentSession/TurnSteerDelivery/operationLedger；permission/dialog归D/E；SDK恢复边界  /  不满足于A已有输入/恢复交接：STEER应用确认丢失、RESTORE诊断忽略；统一持久等待能力仍未实现，旧Promise不恢复  /  A输入/事实、D授权/E交互；别把unknown当再执行请求；未覆盖统一等待应答行为保留不足
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-42"></a>
- **A/conformance-review.md:L42** — [P0-12](#p0-12)、[P0-22](#p0-22)、[P0-24](#p0-24)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：composition：provider/委派/子历史/父引用owner，借用资源与输入快照  /  SubagentSessionHost74–269；SubagentRuntimeComposition30–218；continuation manager216–655  /  不满足整体：正常两层树/child-first成立，root title遗漏及shutdown内部followup接纳边界未闭合；辅助fork能力缺口保留  /  A子事实/E manager/D资源；remote wire组合本体不在A，真实provider父子usage不重复与远端实现等价仍缺证
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合；[P0-24](#p0-24)：Agent父子能力/预算/usage及远端组合合同。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-43"></a>
- **A/conformance-review.md:L43** — [P0-24](#p0-24)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：composition：能力子集、取消/续接/查询、父子工具/预算界限、重复启动和卸载/替换  /  下方application补读；run-hh1XMk；中止admission-race三轮  /  证据不足于全合同：正常取消/继承scope有证据，创建中rollback仅受控局部；远端/所有故障与预算累计未联合验  /  A/E/C/D；不把子isSubagent禁title说成子title取消已验；不追加开放式探针
  - 承接子义：[P0-24](#p0-24)：Agent父子能力/预算/usage及远端组合合同。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-44"></a>
- **A/conformance-review.md:L44** — [P0-04](#p0-04)、[P0-09](#p0-09)、[P0-32](#p0-32)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：projection：assembler/Gateway/session角色、stream身份、缺口、快照增量、媒体降级  /  AgentTranscriptProjections/driver/registry；Gateway投影为消费边  /  不满足：USAGE/PROJ/HYDRATE/RESTORE及artifact live/durable不一致；瞬态tool_progress不要求伪持久  /  A projection/E Gateway/C usage；原event/entry来源、丢失可见和重建范围分别复验
  - 承接子义：[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-32](#p0-32)：产物归因及辅助存储/文件恢复差距。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-45"></a>
- **A/conformance-review.md:L45** — [P0-18](#p0-18)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：memory：候选不改Context、capture建议性/void非收据、晚到/关闭/替换与来源  /  ProjectMemoryMaintenanceController.schedule51调用runtime resolve；capture/检索本体归B与memory owner  /  不适用A memory后端内部；A afterTurn/关闭交接证据不足：已读resolve触发栈，未验memory任务排空/同源闭环  /  A host/E装配/B context；不能把afterTurn新provider误归status writer；capture不升级为turn必需提交
  - 承接子义：[P0-18](#p0-18)：judge/summary/title/Memory/public-host辅助模型统一接账；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-46"></a>
- **A/conformance-review.md:L46** — [P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：activation：公开入口兼容、可选能力/版本、废弃窗口、安装/启用/绑定/生效分开及回执字段  /  GatewayRuntimeRefreshBundle85–131；Factory166–201；ConfigStore/config reload；run-NBGOxw  /  不满足于A生效交接：reloaded=true但old runtime、相同配置不重试；安装发现/废弃策略本体不在A  /  A/E extension composition；复验generation/延期scope/失败原因；冻结旧插件跨minor兼容无现有A证据
  - 承接子义：[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-47"></a>
- **A/conformance-review.md:L47** — [P0-09](#p0-09)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：channels：注册、媒体、平台送达收据/去重、停止接纳与排空  /  A不实现ChannelAdapter；会话保存/完成由A，投递归E/渠道owner  /  不适用渠道内部；A终态不能替代送达，X11/X15已判不满足  /  A/E；UI/SDK消费不反向补写、平台ACK非Transcript收据
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-48"></a>
- **A/conformance-review.md:L48** — [P0-29](#p0-29)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：conformance：真实两端/生产装配、输入/重复/并发/错误、四场景、新旧实现及可选能力  /  全矩阵、issues/evidence、下方范围与跨组表  /  不满足实现验收：存在17不符合检查点及原26问题；另有联合证据不足  /  审查记录已可交付；修复责任不转给本次只读审核，不以文档完成宣告产品通过
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-55"></a>
- **A/conformance-review.md:L55** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：L宿主顺序：start持久先行、queued不双写、accept→commit→metadata→inputHooks、end→result→tail→settle  /  满足该调用顺序：TurnRunner198–292、AgentSession167–205；host source/queue对照；收据内容分叉仍不满足M02.c.1  /  A/B/E；顺序正确不代表候选正确，失败不跳越依赖
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-56"></a>
- **A/conformance-review.md:L56** — [P0-08](#p0-08)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：L宿主异常/取消/提前关闭：主错优先、未知不确定化、保存一次、finally清理、无yield/无提前race  /  不满足整体：finalization单Promise成立，TCP unknown/Handle title与清理拒绝反例存在；run-wmeNXV/VoXcGj/dUqnGU  /  A/E；保存次数、错误类别与实际排空分别验
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-58"></a>
- **A/conformance-review.md:L58** — [P0-01](#p0-01)、[P0-02](#p0-02)、[P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：L §3/4：DeepReadonly、effects权限/阶段、Steer提交后应用、领域owner与固定策略  /  不满足A候选/Steer交接：INPUT/STEER/RECORDER；Loop effect解释、retry额度本体不适用A内部  /  A保存/B apply、D工具；无额外调度器/自动重做
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-59"></a>
- **A/conformance-review.md:L59** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：L §5：started唯一结束/skipped独立、未进入阶段不造记录、单调计时、observer失败隔离  /  不满足Host precondition异常路径（A-HOST-001）；公共LifecycleUnitEvents错误隔离、descriptor复制局部满足；崩溃不保证配对是协议明确限制  /  A/E observation；enabled失败需显式调用事实，不以SIGKILL缺尾误报必现bug
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-60"></a>
- **A/conformance-review.md:L60** — [P0-29](#p0-29)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：L §6接入与§7六项验收  /  不满足实现验收：原owner/typed effects/正常传输已有证据，partial/unknown/释放反例及环境缺证保留  /  A/B/E各边；已有typecheck阻塞与聚焦测试见evidence，不为文档审查重跑全套
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-62"></a>
- **A/conformance-review.md:L62** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：SOP第2项：stream/sequence去重，resume原游标，ack非持久确认  /  证据不足完整恢复：A原事实核对及E replay接线已读；默认source能力拒绝与恢复能力子集分别存在，不宣称所有端支持resume/ack  /  E transport/A durable owner；未支持明确拒绝，业务未知需原账本
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-64"></a>
- **A/conformance-review.md:L64** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：SOP第4项及结尾：observation协商、原producer/event、有界gap，不加入业务write chain  /  满足已读转发/缓冲机制，UNI-08双A实体生产查询仍证据不足；观测接线表给全部相关点  /  A producer/E transport；旧端标unsupported追踪，不能阻止业务或造receipt
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-65"></a>
- **A/conformance-review.md:L65** — [P0-01](#p0-01)、[P0-02](#p0-02)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：SOP第5项：runtimeCommitReceipts协商，旧端事件保存保留、同entry事实  /  不满足整体A收据语义：INPUT/COMMIT/RECORDKIND；协商正常分支有证据，不能只凭host支持跳过legacy保存  /  A writer/E dispatcher/B caller；两模式分别核对一次实际保存及精确refs
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-66"></a>
- **A/conformance-review.md:L66** — [P0-05](#p0-05)、[P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：SOP第6项：persist_steer canonical/receipt、保存与applied分开、不再普通persist  /  不满足：A-STEER-001/run-wmeNXV；正常两steer只保存一次对照保留  /  A/B/E；应用后ack及部分成功原item查询
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-67"></a>
- **A/conformance-review.md:L67** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：SOP第7项：断连查原owner、unknown保留、不从观测推提交/重放effect  /  不满足：run-wmeNXV/真实source child kill原ledger unknown而host确定model_error  /  A host/E传输/B消费；原operation查询并维持未知，不换身份重做
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-75"></a>
- **A/conformance-review.md:L75** — [P0-01](#p0-01)、[P0-02](#p0-02)、[P0-04](#p0-04)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：正常执行与提交  /  不满足通用保证：INPUT/USAGE/RECORDKIND仍有反例，正常factory/source/Bash控制保留  /  A/B/C/D/E同operation事实及各确认
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-76"></a>
- **A/conformance-review.md:L76** — [P0-01](#p0-01)、[P0-02](#p0-02)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：重复命令/答复/事件  /  不满足：COMMIT scope/partial及IN-02更强幂等返回缺口；正常Gateway duplicate不再执行有证据  /  A业务owner/E transport，答复本体D/E
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-77"></a>
- **A/conformance-review.md:L77** — [P0-12](#p0-12)、[P0-13](#p0-13)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：取消与完成竞争  /  不满足：title/import/drain与内部followup边界；正常树和claim对照保留  /  A/E/D区分取消请求/实际停止/已提交事实
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-78"></a>
- **A/conformance-review.md:L78** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：副作用之后断连  /  不满足：TCP/save receipt丢失被确定化  /  A/E原owner核对，不自动重做
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-79"></a>
- **A/conformance-review.md:L79** — [P0-23](#p0-23)、[P0-24](#p0-24)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：挂起/答复/父子路由  /  证据不足完整统一等待：正常两层子取消及现有permission/dialog范围可定位  /  A事实/E交互/D授权；重启恢复需持久依据，不恢复Promise
  - 承接子义：[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复；[P0-24](#p0-24)：Agent父子能力/预算/usage及远端组合合同。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-80"></a>
- **A/conformance-review.md:L80** — [P0-03](#p0-03)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：重启恢复  /  不满足：PERSIST/RESTORE/OPLEDGER，存在真实独立cold反例  /  A持久/E admission，不用registry replay代表native有效
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-81"></a>
- **A/conformance-review.md:L81** — [P0-03](#p0-03)、[P0-04](#p0-04)、[P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：事件重复/乱序/缺口  /  不满足整体查询：A-PROJ/RESTORE可隐藏缺口；观测buffer原身份/gap局部成立  /  A projection/E query；不从空集造完整
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-82"></a>
- **A/conformance-review.md:L82** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：启动缺失/版本不兼容  /  证据不足所有A Port组合；外部loop缺必需stream/identity执行前拒绝有正向证据  /  A/E/D composition，缺可选与缺安全能力分开
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-83"></a>
- **A/conformance-review.md:L83** — [P0-03](#p0-03)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：卸载/替换  /  不满足：title/cleanup/cursor/generation反例  /  A/E/D实际drain与原绑定
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-84"></a>
- **A/conformance-review.md:L84** — [P0-04](#p0-04)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：sink/诊断故障  /  不满足通用隔离：A-PROJ-001自定义onError抛错阻断其他cells；公共observation隔离正常  /  A projection/E observer，不泛化为默认factory必现
  - 承接子义：[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-85"></a>
- **A/conformance-review.md:L85** — [P0-19](#p0-19)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：多模态/可选能力不足  /  证据不足全部内容类型；A附件文本/upload/native来源有证据，实际发送与媒体降级由B/C/E负责  /  A candidate/B request/C provider/E presentation，不能静默伪完整
  - 承接子义：[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-94"></a>
- **A/conformance-review.md:L94** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：EXT-03  /  不满足A rollback消费端：run-1eln0L同步候选清理跳LSP，AggregateError仍保留  /  A/E资源；逆序及多失败后实际清理复验
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-96"></a>
- **A/conformance-review.md:L96** — [P0-03](#p0-03)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：EXT-05  /  不满足A scope交接：title/Handle释放遗漏与cursor回退  /  A/E；旧task、持久确认、新generation边界
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-98"></a>
- **A/conformance-review.md:L98** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：IN-02  /  不满足完整重投目标：AgentTurnInbox.validateNew同ID即拒绝，不返回同内容原接纳；异内容冲突正常  /  A队列；与M01.a.1身份校验满足不矛盾，目标幂等返回更强；复验活/冷同ID同/异内容
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-99"></a>
- **A/conformance-review.md:L99** — [P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：IN-03  /  不满足：A-STEER-001持久后ack/projection故障无applied/unapplied事实  /  A/B/E；取消/结束与应用裁决同owner
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-100"></a>
- **A/conformance-review.md:L100** — [P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：IN-04  /  证据不足：registry replay不是所有非Gateway队列项交付查询；run-x7W57l已定位查询覆盖边界  /  A/E；未来独立协商查询能力，不把run_not_found推未执行
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-101"></a>
- **A/conformance-review.md:L101** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：IN-05  /  不满足完整关闭目标：queued shutdown/正常树有证据，但内部followup与drain、后台任务遗漏未闭合  /  A/E；stop accepting覆盖内部入口、旧运行排空后消费
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-103"></a>
- **A/conformance-review.md:L103** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：STATE-01 / STATE-02  /  不适用A插件内部序列化/版本策略；A保存候选与返回副本适用通用M04，别名已不满足  /  B插件owner/A writer；旧快照不能仅靠TS版本当迁移
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-104"></a>
- **A/conformance-review.md:L104** — [P0-02](#p0-02)、[P0-03](#p0-03)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：STATE-03  /  不满足A保存/恢复边界：错误诊断仍ready、部分操作被当完整，A-RESTORE-002/COMMIT-001  /  A/B；原快照/entry位置和确认共同核对
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-105"></a>
- **A/conformance-review.md:L105** — [P0-04](#p0-04)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：STATE-04  /  不满足A旧scope写入边：title late memory-only及metadata旧tail  /  A/E；旧scope失效与writer停止接纳
  - 承接子义：[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-106"></a>
- **A/conformance-review.md:L106** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：STATE-05  /  证据不足A fork提供端：历史/压缩正常覆盖，插件快照与较早fork点的全组合不曾证明  /  A/B；按准确历史位置匹配，不能用较晚快照
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-107"></a>
- **A/conformance-review.md:L107** — [P0-03](#p0-03)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：SESSION-01  /  不满足完整独立性：native路径非单射/foreign identity；正常fork独立写控制存在  /  A/D；明确支持ID集合并碰撞前拒绝或隔离
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-108"></a>
- **A/conformance-review.md:L108** — [P0-02](#p0-02)、[P0-07](#p0-07)、[P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：SESSION-02  /  不满足：host kill后不完整turn消息被排除，其他partial recorder恢复会配对阻塞；不能宣称全部历史重建  /  A/B；只承诺确认且配对完整边界，失败应显式范围
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-109"></a>
- **A/conformance-review.md:L109** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：SESSION-03  /  证据不足：压缩/checkpoint anchor控制不是任意fork位置插件快照证明  /  A/B；历史/插件分别报告恢复范围
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-110"></a>
- **A/conformance-review.md:L110** — [P0-22](#p0-22)、[P0-32](#p0-32)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：SESSION-04  /  不满足：run-KLtAFJ child backup/payload丢失、rewind missing，fork仍成功  /  A/D；文件恢复独立确认，不合成全部恢复
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合；[P0-32](#p0-32)：产物归因及辅助存储/文件恢复差距。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-111"></a>
- **A/conformance-review.md:L111** — [P0-03](#p0-03)、[P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：SESSION-05  /  不满足：fork/delete部分成功残留与主文件缺失后不可继续cleanup；A-REPLACE-001错误提交推断  /  A/E/D；保留源/子操作收据、查原operation，不以新fork重试代恢复
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-113"></a>
- **A/conformance-review.md:L113** — [P0-09](#p0-09)、[P0-32](#p0-32)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：UI-05  /  不满足A持久结果/投影视图一致性：artifact与Gateway/history分叉，不能把展示当确认  /  A/E；标准结果降级与持久范围明确，renderer本体不在A
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-32](#p0-32)：产物归因及辅助存储/文件恢复差距。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-115"></a>
- **A/conformance-review.md:L115** — [P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：RESOURCE-04  /  不满足A生效回执：stage失败保留old runtime是正向，但ConfigStore已新值/相同配置不重试  /  A/E；显式报告未生效范围和重试条件
  - 承接子义：[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-116"></a>
- **A/conformance-review.md:L116** — [P0-03](#p0-03)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：RESOURCE-05  /  不满足：generation/title/task/持久cursor边界反例；lease2→1→0正常控制保留  /  A/E；最后引用释放不等于后台保存已排空
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-122"></a>
- **A/conformance-review.md:L122** — [P0-01](#p0-01)、[P0-03](#p0-03)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：AgentHandle.submit/followup；AgentSession.submitInternal/submitQueuedTurn；Inbox enqueue/start/discard  /  command；本session接纳/绑定，串行消费；候选只读  /  入队事实≠已应用。活实例身份/FIFO满足；IN同ID返回与跨owner持久不满足；abort传原controller，失败/unknown不由adapter重做
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-123"></a>
- **A/conformance-review.md:L123** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：TurnInputProcessor.accept / input组合  /  纯候选；不写历史；accepted后synthetic  /  顺序满足；嵌套引用隔离不满足，A-INPUT-001
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-125"></a>
- **A/conformance-review.md:L125** — [P0-02](#p0-02)、[P0-03](#p0-03)、[P0-04](#p0-04)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：queryCommitEntries / projections.snapshot / runtime.read  /  query；读取原事实或派生快照；不可当修复命令  /  COMMIT/PROJ/HYDRATE/RESTORE不满足；read/flush在subscriber重入可deadlock，A-SUBSCRIBER-001前提保留
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-126"></a>
- **A/conformance-review.md:L126** — [P0-03](#p0-03)、[P0-22](#p0-22)、[P0-32](#p0-32)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：restore/reload/fork/replace/delete  /  command；恢复/创建/发布/清理各由原owner；跨资源无隐含原子事务  /  输入/历史来源固定、独立身份与源保留；RESTORE/PERSIST/SESSIONPATH/REPLACE/ARTIFACT不满足；读前recovery不可称纯query
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认；[P0-32](#p0-32)：产物归因及辅助存储/文件恢复差距。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-127"></a>
- **A/conformance-review.md:L127** — [P0-01](#p0-01)、[P0-02](#p0-02)、[P0-05](#p0-05)、[P0-06](#p0-06)、[P0-07](#p0-07)、[P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：drain_steer/drain_or_close_steer/persist_steer/persist_message/commit_compaction/persist_compaction  /  turn Port command；宿主M04保存、B M05/M10应用/ack；单item/operation关联  /  X01/03/07/08/09不满足；未知先查宿主；模型/tool/budget/permission内部方法不由A重复实现
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-06](#p0-06)：压缩revision/receipt和迟到候选闭合；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-128"></a>
- **A/conformance-review.md:L128** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：HostTurnUnitRuntime.dispatch；hook转发  /  serial command/event编排，默认异常传播；observer只副本  /  生命周期enabled异常事实缺失不满足；hook实际执行与bail/waterfall属E/B；取消后必需提交/清理仍等待原操作
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-129"></a>
- **A/conformance-review.md:L129** — [P0-01](#p0-01)、[P0-04](#p0-04)、[P0-12](#p0-12)、[P0-32](#p0-32)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：title/suggestion/metadata/artifact finish  /  optional候选/command，各自owner保存；不能重写已确认主result  /  metadata与title/Handle、suggestion等待及artifact分叉不满足；provider void/返回不等于durable
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-32](#p0-32)：产物归因及辅助存储/文件恢复差距。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-130"></a>
- **A/conformance-review.md:L130** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：close/dispose/lease.release  /  command；stop→drain→资源owner，重复同Promise，子先父后  /  正常树/lease控制成立；sync throw跳清理、finally伪disposed、title遗漏不满足；不重执行provider只重观察缓存错误
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-131"></a>
- **A/conformance-review.md:L131** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：RuntimeObservation.record/accept / LifecycleUnitEvents.emit  /  observation；共享信封复制，新增事实生成ID，转发保留旧ID  /  业务不依赖sink；接线见下表，双A实体查询仍证据不足；不转为持久收据
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-140"></a>
- **A/conformance-review.md:L140** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：HostTurnUnitRuntime32–87 → lifecycleUnits34–58  /  Host定义/dispatch创建invocation，LifecycleUnitEvents订阅Set非事实历史；先转公共observation再复制给订阅者，sync/async订阅错误隔离  /  不满足enabled异常事实边（A-HOST-001）；已列全部Host emit分支，未把普通warn当实体查询
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-141"></a>
- **A/conformance-review.md:L141** — [P0-02](#p0-02)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：CommitReceipt35–95  /  writer WeakMap账本是业务去重owner；draft同entry runtimeCommit为持久事实；recovered/committed/unconfirmed走公共record  /  无私有追踪数组；receipt不从日志查询。业务账本问题仍不满足M04，不以trace覆盖
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-145"></a>
- **A/conformance-review.md:L145** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：client576–587/771/848；RuntimeObservation.accept  /  显式协商/run/operation校验后accept原eventId/producer/sequence；新增observation.batch诊断是新事件；execute传runtimeCorrelation  /  满足此转发身份；run-wmeNXV跨层unknown不满足UNI-05整体，不是假定转发重编号
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-147"></a>
- **A/conformance-review.md:L147** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：createLocalGateway591–595/1007  /  应用创建RuntimeEntityStore，仅显式SessionExecutionTracking注入该store；entitiesQuery直接读它。A turn trace由TraceStore路径创建，未自动共用entity sink  /  证据不足：缺两个A生产实体同store查询；这是已读接线缺口，不能用E fixture实体共存测试替代
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-148"></a>
- **A/conformance-review.md:L148** — [P0-01](#p0-01)、[P0-04](#p0-04)、[P0-12](#p0-12)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：SessionMetadataStore、title/suggestion、collector  /  本地候选/metadata/live缓存及文件派生状态已在owner表；普通console诊断不声明实体历史；无统一entityChange闭环证据  /  证据不足于tracking完整；metadata与迟到写入已判不满足UNI-03/07，不能因无日志就说实体不存在
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-189"></a>
- **A/conformance-review.md:L189** — [P0-01](#p0-01)、[P0-02](#p0-02)、[P0-05](#p0-05)、[P0-06](#p0-06)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：B M05–08/M10/M11/M16  /  A候选、receipt、partial保存与原operation查询；B Context应用/补偿/请求来源  /  X01/03/07/08/09/11不满足；B新增真实链路不能自动覆盖A自定义failure前提。修后两端同entry/toolCallId/Context核对
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投；[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-06](#p0-06)：压缩revision/receipt和迟到候选闭合；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-190"></a>
- **A/conformance-review.md:L190** — [P0-04](#p0-04)、[P0-17](#p0-17)、[P0-19](#p0-19)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：C M12/M13  /  C attempt/usage settlement，A turn/session projection保存聚合  /  A-USAGE-001不满足；X05原生usage含nativeCost与各provider两端完整账对照证据不足。费用估算与持久结算分开
  - 承接子义：[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-192"></a>
- **A/conformance-review.md:L192** — [P0-08](#p0-08)、[P0-09](#p0-09)、[P0-12](#p0-12)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：E M09/M17/M19–21  /  A host/保存事实与原身份；E hook/transport/entity query/registry/delivery  /  X10/11/12/14/15不满足，X13及双A实体sink不足；A-DISPOSE conditional不换成E-11 confirmed，归同ownership边
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-a-conformance-review-193"></a>
- **A/conformance-review.md:L193** — [P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/A/conformance-review.md)
  - 原行：StaffDeck/SOP/浏览器/部署  /  A只提供持久/恢复/完成端；外部应用与环境由各owner提供  /  现有SOP fixture失败、Python依赖/import阻塞及未运行浏览器记录保留；无当前完整跨应用部署验收，结论证据不足，不阻止只读审查处置
  - 承接子义：[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。

### B / coverage.md（当前段 L1–L222）

<a id="src-b-coverage-58"></a>
- **B/coverage.md:L58** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M06.c.1 / R§5 / L完成边界  /  `RunFinalization.ts:1-79` createRunResult/completeRunStop/completeAborted；`TurnFinalizer.ts:24-48` result构造  /  D0、E08；满足（只返回Loop候选，不保存宿主最终结果）  /  A/M03仍可能将transport unknown归普通error，X11/12不满足另记，不改本行主语
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-59"></a>
- **B/coverage.md:L59** — [P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M06.c.2 / R§3配对 / L§4  /  `TurnFinalizer.ts:59-86` complete→commitInterrupted；`AgentLoop.ts:173-190` finally close-pairs  /  E08；不满足  /  B-X08-001：取消后重复错误投影/缺结果，A/D/B复验单call/receipt、保存后apply及宿主终态；capture失败隔离局部成立
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-60"></a>
- **B/coverage.md:L60** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M07.a.1 / I descriptor版本/依赖/排序、L§1/2及P阶段  /  `assembly.ts:1-36`、`loader.ts:1-49`、`plugins/ordering.ts:1-6`→`agent/lifecycle/ordering.ts:1-22`；runtime initialize49-105  /  D0/EP；满足（当前descriptor校验、稳定拓扑、循环在ready前拒绝，P声明缺失可选排序目标忽略）  /  当前before/after不是required依赖声明；目标manifest创建前必需依赖检查另判不满足，不混改本检查点；失败反向释放由M07.a.2判定
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-61"></a>
- **B/coverage.md:L61** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M07.a.2 / L§4 / E生命周期  /  `LoopPluginRuntime.ts:49-105,330-389` initialize/finish/snapshot/dispose/abortable/bounded  /  E02/EP；不满足  /  B-M07-001同runtime重入/迟到create跨signal；局部逆序清理不代表无返回实例资源；B声明一次性admission或generation隔离，D外层清理核对
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-63"></a>
- **B/coverage.md:L63** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M07.b.2 / I候选收集、L§3/4  /  `LoopPluginRuntime.ts:197-225` handler/yield收集；`builtin/policyPlugin.ts:1-88`  /  D0/E02；证据不足（迟到handler跨generation的完整约束）  /  当前run候选收集/取消后忽略有正向；E02的旧create跨signal反例归M07.a.2，不代替handler重入证据。B须显式拒重入或证明旧handler不向新generation派发
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-66"></a>
- **B/coverage.md:L66** — [P0-06](#p0-06)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M08.a.1 / I/R§3 / X03  /  `builtin/compactionPolicy.ts:10-167` beforeRequest/requestRouted/modelError；`loopContext.ts:99-121`  /  E03；证据不足  /  输入revision与预留已读；manual/auto同revision全部并发交错没有完整共同证据，B/M08、A/controller确认冲突/原boundary，不再重复已知迟到反例
  - 承接子义：[P0-06](#p0-06)：压缩revision/receipt和迟到候选闭合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-67"></a>
- **B/coverage.md:L67** — [P0-06](#p0-06)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M08.a.2 / I/L取消  /  `compactionPolicy.ts:10-167`→context.tryAutoCompact；`durableContextRuntime.ts:67-115`调用边  /  E03；不满足  /  B-X03-001取消后summary迟到丢弃但pending bracket无终态；A/C计算端与B关闭责任按原compactionId复验
  - 承接子义：[P0-06](#p0-06)：压缩revision/receipt和迟到候选闭合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-71"></a>
- **B/coverage.md:L71** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M08.c.2 / R保存后投影失败  /  `loopContext.ts:60-68,99-121` failedProjections/recover；runtime compact分支227-329  /  E03；满足（保留原receipt、恢复仅apply）  /  自动重启/高层旧turn交付证据不满足整体恢复；A/B/D复验原receipt且save0、不创建第二summary
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-73"></a>
- **B/coverage.md:L73** — [P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M10.a.2 / S IN / L§4  /  `SteerMailbox.ts:127-156` close/finish；delivery73-77；`TurnRunner.ts:572-622`调用边  /  E09；不满足  /  B-X09-001已消费durable item仍claimed导致非法discard；B/A按保存前后cancel、关闭、replacement核对单未应用或applied
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-75"></a>
- **B/coverage.md:L75** — [P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M10.b.2 / L commit-boundary / W6  /  delivery32-48、`loopContext.ts:76-97` commitLoopSteer；server486-514取消调用边  /  E09；不满足  /  保存已发生但receipt等待被取消删除，未完成投影/确认且cleanup冲突；B-X09-001、A-STEER-001分别保留，D pending生命周期共同复验
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-76"></a>
- **B/coverage.md:L76** — [P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M10.c.1 / R保存→apply / W6  /  `SteerLifecycle.ts:3-32`、`applySteerMessages.ts:6-20`、runtime executeInternal；delivery58-62  /  E09；不满足（完整保存/应用/确认链）  /  正对照receipt/revision一次成立；cancel/replacement未apply，domain消费与内存不一致；B/A/D修后按同item/receipt验证
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-77"></a>
- **B/coverage.md:L77** — [P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M10.c.2 / I / L§3/4  /  `TurnSteerDelivery.ts:58-62` onSteerApplied先ack后project；`HostSteerCommit.ts:20-58`授权  /  D0/E09；不满足  /  A-STEER-001 project抛错后ack已移除，重试可漏project；授权后置局部成立不能覆盖ack顺序；B/A负责同步失败原子性
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-80"></a>
- **B/coverage.md:L80** — [P0-19](#p0-19)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M11.b.1 / P/R Request  /  builder80-127/176-236；assembly10-92系统/工具/media候选  /  D0/EP；满足（B装配职责及只读边界）  /  provider媒体支持/实际编码不在B内部认证；官方provider/SDK证据不足见协议表
  - 承接子义：[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-81"></a>
- **B/coverage.md:L81** — [P0-19](#p0-19)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M11.b.2 / E request-reconstruction  /  `AgentLoopRequestPreparation.ts:71-79` canonical sources/provenance；`modelRequestAssembly.ts:10-92`  /  E04、C来源反例；不满足  /  opaque替换/注入/删除/重排不能据全Context refs宣称可重建；B/M11映射、C/M12实际请求、E query完整性共同复验；不重复新开C问题
  - 承接子义：[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-83"></a>
- **B/coverage.md:L83** — [P0-15](#p0-15)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M11.c.2 / X04  /  preparation54-66复制prepared；runtime362-366 clone；`hostModelInvokerPort.ts:78-81,119-122`  /  E04；不满足  /  B-X04-001 WeakMap绑定丢失导致默认预算物化在module call前失败；B/C保持合法preparation绑定，复验单attempt真实bytes及取消/断连
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-84"></a>
- **B/coverage.md:L84** — [P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M16.a.1 / R配对 / P toolResults  /  `projectToolResults.ts:1-99`三转换函数；`ensureToolResultPairing.ts:10-36`  /  D0/E08；不满足（输入结果不应静默丢弃）  /  B-M16-001 orphan/duplicate剩余数组被丢弃；默认durable提前拒第二项是另一边，不证明M16修复；D/B显式保留错误/unknown
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-85"></a>
- **B/coverage.md:L85** — [P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M16.a.2 / R保存→apply  /  `applyToolResultMessages.ts:1-57`→`loopContext.ts:130-178`；toolBatchStages89-120  /  E08；不满足（取消/确认未知组合）  /  B-X08-001两receipt/零结果；持久success不应被新错误投影当确定失败；A-RECORDER-001和D错误映射共同复验
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-87"></a>
- **B/coverage.md:L87** — [P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M16.b.2 / R保存/配对  /  `CommitLedger.ts:15-25,31-47` recordResults/track；toolBatchStages  /  E08；不满足（完整真实结果确认/投影链）  /  实际执行、domain保存、projection保存与Context apply不一致时仍触发补偿；B-X08-001；修后按同call原receipt核定pending，不重执行工具
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-88"></a>
- **B/coverage.md:L88** — [P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M16.c.1 / I / X08  /  `CommitLedger.ts:49-58` close；`TurnFinalizer.ts:65-75`自行扫描pending  /  E08；不满足  /  两个关闭入口对保存后apply失败的“缺失”判断不一致；真实domain success可被错误补偿；A/B/D共同仲裁，保留原事实
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-89"></a>
- **B/coverage.md:L89** — [P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：M16.c.2 / R保存后失败 / L取消  /  `toolBatchStages.ts:119-127` interrupted补偿；finalizer65-78；ledger49-58  /  E08；不满足  /  B-X08-001同call两独立error receipt/取消零投影；必须单结果及原receipt恢复，晚到真实结果不能二次关闭配对
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-98"></a>
- **B/coverage.md:L98** — [P0-02](#p0-02)、[P0-05](#p0-05)、[P0-06](#p0-06)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：R§3 保存和投影 / §5 unknown  /  M08.c/M10.b/M16.a-c；E03/E08/E09  /  不满足（跨owner链）  /  B-X08/B-X09、A-RECORDER/A-COMPACT；由提交owner核定、B恢复原receipt，禁止盲补偿
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-06](#p0-06)：压缩revision/receipt和迟到候选闭合；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-100"></a>
- **B/coverage.md:L100** — [P0-07](#p0-07)、[P0-08](#p0-08)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：R§5 / L宿主完成边界  /  AgentLoop140-190、TurnFinalizer59-86→TurnRunner；E08/E09/D原八项  /  不满足（整体完成/unknown保持）  /  A宿主普通error与D unknown并存；E交付自然结束不证明结算；X11/12/15对齐复验
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-101"></a>
- **B/coverage.md:L101** — [P0-10](#p0-10)、[P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：L§1 身份/清单 / §2排序  /  runtime49-105/describe/subscription；D0、EP  /  满足（新runtime阶段内unit身份/稳定顺序与查询同源）  /  公开同runtime重入不满足单列M07.a.2；创建前目标依赖校验另判
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验；[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-102"></a>
- **B/coverage.md:L102** — [P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：L§3 effects/decision / P阶段  /  runtime107-329、protocol42-68；E02  /  满足（合法阶段、单解释器、短路与候选）  /  已发生工具结果的取消提交不满足另判M16；不增加新调度器
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-103"></a>
- **B/coverage.md:L103** — [P0-05](#p0-05)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：L§4 commit-boundary / P已执行先存  /  M10/M16；E08/E09  /  不满足  /  取消提前结束等待、重复补偿/claimed未闭合；B/A/D按同receipt/call/item修后复验
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-104"></a>
- **B/coverage.md:L104** — [P0-11](#p0-11)、[P0-13](#p0-13)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：L§4 bounded cleanup / P生命周期  /  runtime330-389、AgentLoop173-190；E02/EP  /  不满足（完整释放与generation隔离）  /  有界返回与反序调用成立，但旧hook未drain/迟到create漏清理/子进程残留；B插件、D连接各自资源，不能以PID0认全树
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-106"></a>
- **B/coverage.md:L106** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：P snapshot / E activation旧状态  /  runtime345-351→AgentLoop184→server741→client257/368/420；EP  /  不满足（目标跨重启/升级恢复）  /  同Gateway1→2、冷1；v2拒v1后空final覆盖缓存；B snapshot/D cache/A持久恢复职责，保留原快照并显式迁移/重置
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-107"></a>
- **B/coverage.md:L107** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E manifest字段/创建前校验  /  loader/protocol配置仅id/version/api/preset/options；initialize49-105；EP  /  不满足  /  缺required/optional/safety/owner/lifecycle等价装配与创建前依赖检查；B装配owner负责目标接线，D协议不能代替
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-108"></a>
- **B/coverage.md:L108** — [P0-05](#p0-05)、[P0-07](#p0-07)、[P0-08](#p0-08)、[P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E communication command/query/event/observation  /  机制表、loopContext、M10、M11与五X卡；E02/E08/E09  /  不满足（取消/未知和query语义整体）  /  query读端多数零写成立；命令部分成功被普通error表示、SDK缺scope沿A/D/E既有问题；失败传播与原owner复验
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-109"></a>
- **B/coverage.md:L109** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E replacement观察/增强默认  /  runtime observe、minimal及可选policy；D0/E02  /  满足（B声明内的基础策略选择、观察失败隔离）  /  仅已声明可选策略；不允许借此降级权限/持久/Context；资源和迟到generation另不满足
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-110"></a>
- **B/coverage.md:L110** — [P0-08](#p0-08)、[P0-15](#p0-15)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E replacement必需执行/已绑定provider  /  prepared复制与C generation、E/M17断连unknown（含D共同复核证据）；E04/E08  /  不满足  /  原prepared可由新generation实际发送，unknown被Host error；C绑定、E传输、B候选交接共同复验
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-111"></a>
- **B/coverage.md:L111** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E replacement安全隔离  /  B不创建执行world；D执行Port调用侧、ENV  /  证据不足  /  本地Darwin不具Linux kernel条件；远端本基线D overall FAIL且MODEL未跑，dirty源码不等价；D给当前源码cgroup/rootfs/model证据，B核对取消结果消费
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-112"></a>
- **B/coverage.md:L112** — [P0-09](#p0-09)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E entity-query范围/分页/完整性  /  B消费E RuntimeObservation/trace、Gateway/SDK旧run查询；EQ、E-05  /  不满足（完整query目标）  /  scoped runs.result缺project、complete不等于可重建；E/C负责查询映射，B提供canonical/receipt；不新增独立查询历史
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-113"></a>
- **B/coverage.md:L113** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E persistence格式/迁移/投影水位  /  B从A replay建立Context，loopContext failedProjection；EQ/EP及A覆盖  /  证据不足（B恢复消费者的全部版本组合）  /  正式JSONL恢复/未来坏格式边归A，B无迁移owner；缺插件状态与历史匹配版本/早期fork完整证据；A/B按源边界复验，不称环境不可读
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-114"></a>
- **B/coverage.md:L114** — [P0-15](#p0-15)、[P0-19](#p0-19)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E request-reconstruction / R Request  /  M11.b.2/c.2；E04、C来源反例  /  不满足  /  opaque变换无逐输出mapping、prepared物化绑定失败；B/C/E用实际HTTP与canonical/来源和gap核对
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline；[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-115"></a>
- **B/coverage.md:L115** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E types来源/一致性闭环  /  protocol.ts/Loop API2/Gateway/SDK显式映射；ENV actual CLI与D/C合同证据  /  证据不足（自动闭环/全枚举兼容）  /  schema可读不等于handler/TS/SDK全量对拍；本组没有生成器，C/D/E须给相同版本全量机器证据；目标字段未冒充现行必需字段
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-117"></a>
- **B/coverage.md:L117** — [P0-07](#p0-07)、[P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E projection消息/事件  /  M16.a-c与Gateway consumer；E08/E09  /  不满足  /  执行事实、模型投影与展示并非同语义；不得以配对/完整事件数掩盖success→error/占位，B/C/E/A各自投影复验
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-120"></a>
- **B/coverage.md:L120** — [P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E activation废弃窗口/管理生效回执  /  P兼容补充、loader实际API2身份及EP drift  /  不满足（目标回执/冻结兼容组合未接线）  /  现有版本拒绝满足现行API；不能追认v1→v2兼容。B插件/E管理界面给generation/延期/restartRequired及状态迁移证据
  - 承接子义：[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-121"></a>
- **B/coverage.md:L121** — [P0-05](#p0-05)、[P0-07](#p0-07)、[P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E internal边界/并发/资源 / cross边卡  /  机制表、42检查点及X表  /  不满足（实现生命周期/取消条件）  /  维护记录齐备不修复M07重入、M16配对、Steer；责任/修后复验已在各行，不等实现修复才结束审查
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-122"></a>
- **B/coverage.md:L122** — [P0-29](#p0-29)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：E conformance Port行为认证  /  D0+真实Qwen/TCP/stdio+ENV；见四场景、UNI表  /  证据不足（统一行为认证全环境）  /  已证明反例为不满足，其他provider/隔离/部署覆盖不足；可记录限制结束该条审查，不宣称产品验收
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-126"></a>
- **B/coverage.md:L126** — [P0-20](#p0-20)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：W4 observation协商/身份/gap  /  EQ双producer、原wire与E query调用边  /  证据不足（B全部故障/重启查询）  /  正向保留身份，SIGKILL缺producer end不可重建；C opaque false-complete反例适用UNI-06不抹平；E负责统一gap
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-127"></a>
- **B/coverage.md:L127** — [P0-02](#p0-02)、[P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：W5 receipt协商/同entry确认  /  loopContext1-187/LoopCommitUnitRuntime1-111、原receipt冷查  /  满足（协商后B命令入口与confirmation类别）  /  A持久部分写入未知、D信封丢unknown属组合不满足，不以此满足宣称exactly-once
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-128"></a>
- **B/coverage.md:L128** — [P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：W6 Steer保存/canonical/apply/ack  /  M10.b/c；E09  /  不满足  /  receipt后cancel与先ack后project沿B-X09/A-STEER-001；D/A/B共同复验
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-129"></a>
- **B/coverage.md:L129** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：W7 断连unknown/原owner查询  /  E08、D八项原始证据；client accepted EOF→Host普通error  /  不满足  /  不根据新成功结算旧unknown；D/A/B/E保持未知和消费者查询语义，原失败保留
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-130"></a>
- **B/coverage.md:L130** — [P0-08](#p0-08)、[P0-10](#p0-10)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：开发SOP §1/4/12/13适用规则  /  scope/owner/Port见机制表、W/UNI/四场景矩阵  /  不满足（目标实现装配/排空/unknown）  /  本审查只记录不整改；SOP要求开发失败测试/发布前构建不适用于本次文档交付，历史构建限制原样保留
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-131"></a>
- **B/coverage.md:L131** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：ACP接入目标与实际入口  /  ENV实际默认CLI；[ACP合同](../architecture/acp-integration-contract.zh.md)声明未实现  /  不满足（目标接入能力）；Module端拒ACP本身不构成违例  /  C/D/E负责生产Gateway adapter、标准client/permission/notification映射；B不得把Module负向请求当ACP互通
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-139"></a>
- **B/coverage.md:L139** — [P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：EXT-01  /  loader1-49/createLoopComposition1-86，EP真实磁盘Loop插件已消费  /  证据不足（统一外部贡献；仅Loop API2满足局部）  /  extension owner/E与B分别证明注册消费，不给JSON插件虚构函数能力
  - 承接子义：[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-140"></a>
- **B/coverage.md:L140** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：EXT-02  /  initialize49-105，EP cycle/重复身份；E02重入  /  不满足（重复后残留/旧entries）  /  B-M07-001；B装配/E注册核对无半清单及资源残留
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-141"></a>
- **B/coverage.md:L141** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：EXT-03  /  EP partial create、迟到create/后代资源  /  不满足（全失败逆序释放）  /  B创建者/D外层释放；未返回实例也需明确资源归属和失败清理
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-142"></a>
- **B/coverage.md:L142** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：EXT-04  /  loader/API2/host describe→sidecar drift；EP  /  满足（已声明Loop API2/id/version缺失执行前失败）  /  未支持target required/optional另不满足；远端按身份预装不发送源码
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-143"></a>
- **B/coverage.md:L143** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：EXT-05  /  E02重入、EP子进程/超时、E08/E09  /  不满足（在途排空与迟到generation）  /  B/D/E按旧scope停止/释放证据复验，不能把人工清理当dispose
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-144"></a>
- **B/coverage.md:L144** — [P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：IN-01  /  M10 steer安全阶段；普通/follow-up owner为A  /  证据不足（全部三类消费组合）  /  B本地Steer顺序满足；A/M01-02给busy显式路由/follow-up实际排空证据，不在B重复队列
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-146"></a>
- **B/coverage.md:L146** — [P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：IN-03  /  E09 claim后cancel/close非法discard  /  不满足  /  B-X09-001/A-STEER-001；A/B/D核对单应用/未应用/未知及终态
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-147"></a>
- **B/coverage.md:L147** — [P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：IN-04  /  Gateway精确旧run事件/SDK get、E09/EP  /  证据不足（原item交付查询及漏通知完整语义）  /  E SDK/query、A inbox/B ack应关联同item，run重放不等于item查询
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-148"></a>
- **B/coverage.md:L148** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：IN-05  /  B不拥有follow-up启动；M10关闭/迟到E09  /  证据不足（abort后follow-up真实排空组合）  /  A调度/E Handle给运行占用屏障；B提供已claimed item结果，不以new success代旧结算
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-151"></a>
- **B/coverage.md:L151** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：STATE-02  /  EP state-upgrade：拒v1后空final覆盖缓存，下一run空state  /  不满足  /  B runtime/D cache/A restore需显式可重置声明或迁移，失败保留旧快照
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-152"></a>
- **B/coverage.md:L152** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：STATE-03  /  client1084-1101/ledger316-323不存pluginState；EP真实三批cold reset  /  证据不足（原案例“保存失败不发布恢复成功”）  /  已确认目标持久恢复未接线，activation/P snapshot行另判不满足；本批未注入快照持久保存失败，不能用冷reset代替该反例。A/B/D需给真实保存失败及恢复能力不完整报告，业务success保留
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-153"></a>
- **B/coverage.md:L153** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：STATE-04  /  E02旧create跨新signal漏清理；新runtime正常隔离对照  /  不满足（scope隔离合取）  /  B-M07-001，B必须显式拒重入或隔离generation，不修后不升级实现
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-154"></a>
- **B/coverage.md:L154** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：STATE-05  /  当前冷链无历史位置匹配pluginState；fork未验  /  证据不足  /  A源历史/B快照恢复核对早fork不得用晚snapshot；非环境限制，属于未实现/未验证组合
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-155"></a>
- **B/coverage.md:L155** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：SESSION-01  /  B Context构造clone；Session fork内部A/E  /  证据不足（全会话共享状态）  /  B局部深隔离满足；A/E source/fork/执行world独立身份与写入证据需原owner提供
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-156"></a>
- **B/coverage.md:L156** — [P0-02](#p0-02)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：SESSION-02  /  E08完整JSONL→Context/new request、取消双结果冷拒绝  /  不满足（工具配对完整恢复）  /  B-X08/B-M16与A replay/D原结果仲裁，不能用新turn配对绿洗掉旧事实
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-157"></a>
- **B/coverage.md:L157** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：SESSION-03  /  pluginState无匹配历史恢复，EP/EQ  /  证据不足  /  A/B提供选定boundary、对应snapshot、早分支消费，无需再跑已证冷reset
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-159"></a>
- **B/coverage.md:L159** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：SESSION-05  /  EQ旧prefix/receipt不变、旧turn拒绝、工具0  /  证据不足（原案例超时核对/源历史/外部副作用合取）  /  已测原路径重试不重放工具及源prefix保持成立；fork创建超时后原operation查询/零重复分支未验证。A/E负责Session分支、D负责外部操作，B无补做旧工具，不用恢复旧turn对照替代fork超时
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-162"></a>
- **B/coverage.md:L162** — [P0-14](#p0-14)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：UI-03  /  B窄interaction/permission Port，能力不足受D拒绝  /  证据不足（全部必需问答组合）  /  D/M15/E dialog真实无能力/timeout结果；不以canPrompt=false当批准
  - 承接子义：[P0-14](#p0-14)：permission原request/binding失效及一次授权。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-165"></a>
- **B/coverage.md:L165** — [P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：RESOURCE-01  /  项目优先/manifest发现为loader调用输入；D0旧loader控制  /  证据不足（统一资源类别解析）  /  extension discovery/E与B loader核对同名覆盖，不将Loop单入口推广全MCP/skills
  - 承接子义：[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-166"></a>
- **B/coverage.md:L166** — [P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：RESOURCE-02  /  Loop entry按包解析，统一空过滤目标无消费者证据  /  证据不足  /  E资源解析+B实际入口给空集合/相对路径组合，不视为环境阻塞
  - 承接子义：[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-167"></a>
- **B/coverage.md:L167** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：RESOURCE-03  /  EP版本/entry漂移、API1拒绝，实际模型0  /  满足（Loop声明版本/入口不兼容明确拒绝）  /  target required capability矩阵另不满足；D远端装配/预装边界保持
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-168"></a>
- **B/coverage.md:L168** — [P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：RESOURCE-04  /  失败漂移后新run恢复、旧run unknown保留；无自然热reload  /  证据不足（全reload失败旧绑定保留）  /  E配置/B loader/D绑定分别给同scope新旧清单与失败原状态，现记录不是热更认证
  - 承接子义：[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-169"></a>
- **B/coverage.md:L169** — [P0-11](#p0-11)、[P0-22](#p0-22)、[P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：RESOURCE-05  /  EP同Gateway新stdio/冷state、E02旧runtime；全树残留  /  不满足（旧scope排空/状态恢复合取）  /  B/D/E按最后资源引用释放、原generation保持及新scope生效复验
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合；[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-177"></a>
- **B/coverage.md:L177** — [P0-01](#p0-01)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X01  /  AgentLoop440-453 Context初始化；A TurnInputProcessor/TurnRunner213-237；A-INPUT-001、D0  /  不满足（组合输入候选一致性）  /  A冻结accepted/synthetic候选，B只消费保存投影，核对entry/receipt与首次请求同值；B本地constructor仍满足
  - 承接子义：[P0-01](#p0-01)：输入/metadata候选隔离及输入重投。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-178"></a>
- **B/coverage.md:L178** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X02  /  runtime107-329→Context/AgentLoop；E02  /  不满足（生命周期合取）  /  B-M07-001，B解释/编排/M05写入分开，重入/迟到create/短路/释放按原scope复验
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-179"></a>
- **B/coverage.md:L179** — [P0-06](#p0-06)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X03  /  policy10-167/support1-113→A recorder318-385→loopContext99-121；E03  /  不满足（实现partial保留）  /  B-X03-001/A-COMPACT-001：原revision/boundary/receipt/迟到pending闭合，A/B/C共同；不等实现修复才结束审查
  - 承接子义：[P0-06](#p0-06)：压缩revision/receipt和迟到候选闭合。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-180"></a>
- **B/coverage.md:L180** — [P0-15](#p0-15)、[P0-19](#p0-19)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X04  /  M05→builder/preparation25-80→C prepare/materialize；E04  /  不满足  /  B-X04-001/C来源和generation：原合法prepared、逐输出mapping/gap、实际attempt bytes；B/C/E各自owner
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline；[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-181"></a>
- **B/coverage.md:L181** — [P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X05  /  AgentLoop266-288/mergeUsage1-22消费C settlement  /  不满足（组合usage合取，C原M13问题）  /  C/M12-13逐attempt结算，B按原confirmed usage聚合；E SDK/durable投影，不以B纯加法推完整费用账
  - 承接子义：[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-182"></a>
- **B/coverage.md:L182** — [P0-07](#p0-07)、[P0-13](#p0-13)、[P0-14](#p0-14)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X06  /  D permission/ToolRuntime→B toolExecution17-115/M16；E08/真实deny对照  /  不满足（取消后结果/排空）  /  D授权和worker、B保存/投影；deny工具0局部满足，cancel原call结果唯一/worker退出共同复验
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出；[P0-14](#p0-14)：permission原request/binding失效及一次授权。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-183"></a>
- **B/coverage.md:L183** — [P0-02](#p0-02)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X07  /  D durableToolPort4-23/A recorder292-304→B projected message；E08  /  不满足（部分成功/内容一致性）  /  A-RECORDER-001，原fact/model message各recordKind保留关联，部分batch查询不重执行，D/B核对原结果与错误映射
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-184"></a>
- **B/coverage.md:L184** — [P0-02](#p0-02)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X08  /  M16 ledger/pairing/finalizer→A writer→M05；E08  /  不满足（实现blocked保留）  /  B-X08/B-M16及A/D：单call单结果、原receipt恢复、旧unknown保留/核定；不能以新turn success结算旧operation
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-185"></a>
- **B/coverage.md:L185** — [P0-05](#p0-05)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X09  /  mailbox/delivery/HostSteerCommit→A recorder→M05→ack；E09  /  不满足  /  B-X09/A-STEER-001；同item保存一次、apply一次、ack后置或失败原子性，cancel/replacement/domain一致
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-186"></a>
- **B/coverage.md:L186** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X10  /  lifecycleDispatch1-69/hostAdapters1-76、E M09 hook调用；D0  /  证据不足（全部scope重复触发）  /  B只转换Loop payload，E登记host/Loop scope及invocation；已有本地顺序不代替全部真实hook并发/异常证据
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-187"></a>
- **B/coverage.md:L187** — [P0-08](#p0-08)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X11  /  TurnFinalizer59-86→A/M03 TurnRunner→E Handle/Gateway；E08/09  /  不满足  /  A/D typed unknown和宿主结果，B Loop只返回；E按真实退出/交付屏障，三层终态不可互代
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-188"></a>
- **B/coverage.md:L188** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X12  /  E M17 server/client/ledger→B异常/receipt消费者；D原八项共同复核证据、E08/EQ  /  不满足  /  E/M17与A/原业务owner协调typed unknown、B不盲补偿、E SDK保持unknown；D/M14–15负责执行/权限交接；复验按accepted前后/已写未确认分别，不要求所有阶段同错误
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-189"></a>
- **B/coverage.md:L189** — [P0-19](#p0-19)、[P0-20](#p0-20)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X13  /  AgentLoop104-111/runtime unitEvents→E M19/M20；EQ  /  不满足（查询重建语义组合）  /  B/C提供正确来源、E保持event/producer/sequence与gap；opaque false complete、SIGKILL无end分别复验，不由trace补事实
  - 承接子义：[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-191"></a>
- **B/coverage.md:L191** — [P0-09](#p0-09)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：X15  /  B run/finally→E AgentHandle73-92/运行投影/Gateway；EP资源及E08/09  /  不满足（完整排空合取）  /  E主责占用/交付、D子进程/B插件；直接PID退出不等完整资源树，人工清理明确排除产品drain
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-197"></a>
- **B/coverage.md:L197** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：UNI-01  /  [机制表](../architecture/runtime-review-20261016/B/mechanism-reuse.md) owner/Port/factory/写点；42检查点  /  满足（B职责登记及已读调用归属）  /  无另建B store/registry/retry/history；C/D/E/A内部完整性不代签，具体组合反例另行不满足
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-198"></a>
- **B/coverage.md:L198** — [P0-20](#p0-20)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：UNI-02  /  AgentLoop104-111/Loop unitEvents/runtime observe→E RuntimeObservation；EQ  /  证据不足（全部共享记录与故障查询）  /  双producer同sink有正向；缺全资源/全部版本/自然崩溃矩阵，E维护gap，B/C来源失真适用UNI-06
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-199"></a>
- **B/coverage.md:L199** — [P0-02](#p0-02)、[P0-03](#p0-03)、[P0-05](#p0-05)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：UNI-03  /  Context/桥/M16/M10所有写点见机制表；E08/E09/A多writer  /  不满足  /  单副作用不足，重复补偿/错误projection/domain竞争已证；A/B/D原receipt、单结果和跨owner写入复验
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-200"></a>
- **B/coverage.md:L200** — [P0-10](#p0-10)、[P0-11](#p0-11)、[P0-15](#p0-15)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：UNI-04  /  composition1-86/loader1-49/runtime49-105、EP/E04  /  不满足  /  目标manifest创建前检查、公开runtime重入、prepared绑定；B/C/D依原scope验证，无隐式第二实例解决问题
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验；[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-201"></a>
- **B/coverage.md:L201** — [P0-07](#p0-07)、[P0-08](#p0-08)、[P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：UNI-05  /  原wire/receipt/entry/context/run/stream身份链，E08/09/EQ  /  不满足（unknown/终态语义合取）  /  逻辑ID保留局部满足，但double terminal/error投影不代表原事实；A/B/D/E按同operation核对
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-202"></a>
- **B/coverage.md:L202** — [P0-03](#p0-03)、[P0-09](#p0-09)、[P0-19](#p0-19)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：UNI-06  /  EQ冷Gateway/SDK、C opaque、E-05、正式restore失败  /  不满足  /  查询不能以完整事件/无readDiagnostics冒充可重建；E/C/query与A replay/B来源保留缺口和unknown
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-203"></a>
- **B/coverage.md:L203** — [P0-05](#p0-05)、[P0-11](#p0-11)、[P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：UNI-07  /  机制表所有本地字段/缓存/Map/资源，EP/E09  /  不满足  /  claimed未闭合、state冷重置/拒旧覆盖、旧generation资源未drain；各创建owner清理，不能由observer裁决
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-204"></a>
- **B/coverage.md:L204** — [P0-29](#p0-29)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：UNI-08  /  D0与EQ/真实provider/stdio/TCP、ENV分类  /  证据不足（所有适用实现/环境行为认证）  /  已确认不符合直接登记；Linux当前dirty证据/官方provider/ACP/全树缺少，责任按ENV，缺证不等代码漏审
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-208"></a>
- **B/coverage.md:L208** — [P0-10](#p0-10)、[P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：启动缺失/初始化失败  /  EP五态/drift/API2能力三拒绝；loader/initialize/factory  /  不满足（目标装配合取）  /  B目标manifest/先校验后create/回滚，D能力协商；现行版本拒绝不被抹掉
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验；[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-209"></a>
- **B/coverage.md:L209** — [P0-02](#p0-02)、[P0-05](#p0-05)、[P0-07](#p0-07)、[P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：运行断连  /  E08/E09原stdio/TCP/WS、unknown/receipt/真实effects  /  不满足  /  B/A/D/E保存后确认、投影、原operation unknown和单结果；显式TCP replay成功不覆盖其他路径
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-210"></a>
- **B/coverage.md:L210** — [P0-11](#p0-11)、[P0-12](#p0-12)、[P0-13](#p0-13)、[P0-14](#p0-14)、[P0-16](#p0-16)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：主动卸载  /  实际Gateway/Session dispose、permission late allow、插件listener/后代、C退休provider  /  不满足  /  B插件、D执行、C generation、E生命周期各自stop→drain→dispose；捕获拒绝监听器及手工清理非默认存活/排空
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出；[P0-14](#p0-14)：permission原request/binding失效及一次授权；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-211"></a>
- **B/coverage.md:L211** — [P0-03](#p0-03)、[P0-05](#p0-05)、[P0-07](#p0-07)、[P0-15](#p0-15)、[P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：替换/重启  /  EP state/cold/upgrade、E04 generation、E08/E09原路径、A多owner  /  不满足  /  原scope固定绑定，恢复历史/状态匹配，旧receipt不重存；A/B/C/D/E均有明确提供方/消费者，不要求先修才能审结
  - 承接子义：[P0-03](#p0-03)：原事实/身份/游标校验及恢复准入；[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-217"></a>
- **B/coverage.md:L217** — [P0-28](#p0-28)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：当前dirty-source Linux/nsjail执行world  /  ENV：Darwin本地skip；远端绝对路径nsjail/rootfs存在，但SSH scope controls不可写；D本基线归档overall FAIL/model未跑且非当前dirty源码  /  隔离/UNI-08证据不足；不能称完全没有nsjail，也不能以旧归档验收。D提供当前源码/合法cgroup scope/模型/cleanup证据，B复核结果投影
  - 承接子义：[P0-28](#p0-28)：环境/规范原件与源码-built对应准备；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-218"></a>
- **B/coverage.md:L218** — [P0-28](#p0-28)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：官方provider/SDK通用wire  /  真实Qwen Chat/Responses兼容服务可达、原HTTP/SSE已保存；未取得官方多provider认证  /  限定真实provider结论，通用兼容证据不足；C提供正式版本与实际wire，B不重复兼容服务反例
  - 承接子义：[P0-28](#p0-28)：环境/规范原件与源码-built对应准备；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-219"></a>
- **B/coverage.md:L219** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：ACP adapter  /  合同明示未实现，实际CLI为Module且返回INVALID_KIND  /  目标不满足，不是环境阻塞；C/D/E实现后标准client/方向/权限/取消复验，B保持Module分工
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-220"></a>
- **B/coverage.md:L220** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：统一类型/行为认证全版本  /  当前schema/运行时/TS分别存在；无本组全量一致性闭环证明  /  证据不足，非“无法读取源码”；由D/C/E类型owner给全方法/枚举/兼容证据，B重核影响的消费行
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-221"></a>
- **B/coverage.md:L221** — [P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：旧AR原始台账  /  原evidence基线登记未定位；已有MC/TRACK/SEP/CG/CONTRACT引用保留  /  不恢复虚构AR，不影响已明确条款的当下判断；历史迁移闭环证据不足，台账owner提供原始记录后补链接
  - 承接子义：[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-b-coverage-222"></a>
- **B/coverage.md:L222** — [P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/B/coverage.md)
  - 原行：生产部署/真实浏览器/StaffDeck审批与完整树  /  本范围未部署/未做浏览器整体验收，既有本地/fixture/真实HTTP分类已列  /  部署验收证据不足；属于外部交付条件，审查可结束但不得宣告部署通过；原owner提交环境与业务证据
  - 承接子义：[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。

### C / coverage.md（当前段 L1–L161）

<a id="src-c-coverage-22"></a>
- **C/coverage.md:L22** — [P0-15](#p0-15)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12.a.1；I:251，U:197-211/299-302  /  provider generation/prepared；routerModelInvokerAdapter.ts:35-62（src/agent/modules/llm/）；ModelInvocationProviderRegistry.ts:80-157（src/model/providers/）prepare/acquire  /  静态全文；prepared-generation-real/session39509真实wire old64/new16  /  不满足  /  prepared在替换后发送到new，B默认物化绑定另有反例；非自动reload  /  C M12／B M11、E composition  /  原prepared保留旧generation或明确拒绝；默认装配、替换与卸载两端复验
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-23"></a>
- **C/coverage.md:L23** — [P0-19](#p0-19)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12.a.2；I:251，R:32-38，U:335-339  /  canonical/provider request；src/model/request/materializeMediaReferences.ts:1-121；四provider request全文区间见原表；src/agent/loop/model/AgentLoopRequestPreparation.ts:38-77、src/agent/runtime/observation/TraceStore.ts:196-254  /  来源三层/真实opaque matrix；图片22714/93034真实wire和冷读；empty-tools四格兼容对照  /  不满足  /  opaque缺mapping却可重建；图片仅局部正向，emptytools是当前Qwen服务profile差距，终态/快照ID政策待定  /  B M05/M11／C M12，E M20  /  每变换有内容/来源、revision/attempt，无法重建明确gap；声明服务profile后复验格式
  - 承接子义：[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-24"></a>
- **C/coverage.md:L24** — [P0-15](#p0-15)、[P0-16](#p0-16)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12.b.1；I:252，U:178-193/299  /  attempt/deadline；src/model/streaming/streamModel.ts:748-791,909-955 beginInvocation/sendProviderRequest；src/agent/modules/llm/routerModelInvokerAdapter.ts:75-90  /  stage barrier/expired stdio-TCP正向；operation-deadline/judge及sink-only真实对照  /  不满足  /  主发送stage可阻断，但模型端口不执行原期限、部分接线无审计/身份  /  C M12／E M17/M21  /  信号及剩余期限贯穿每调用，必需stage拒绝零发送，optional观测按声明降级
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-25"></a>
- **C/coverage.md:L25** — [P0-16](#p0-16)、[P0-17](#p0-17)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12.b.2；I:252，U:304-309，X04/05  /  logical call/发送attempt；src/model/streaming/streamModel.ts:168-379；src/router/RouterRuntime.ts:744-812,1137-1219  /  stream/非流式真实retry及stdio/TCP；memory真实404两次  /  不满足  /  内部发送与外层账粒度不一；retry owner文字冲突保留待裁，不能抹去已报告漏账  /  C M12/M13／B M06、Memory owner  /  按逐发送attempt核对；unknown先核对；统一重试声明后检验两层额度
  - 承接子义：[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-26"></a>
- **C/coverage.md:L26** — [P0-16](#p0-16)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12.c.1；I:253，U:297-302  /  stream/lease；src/model/streaming/streamModel.ts:398-532；src/agent/modules/llm/hostModelInvokerPort.ts:169-207；src/model/streaming/assembleModelMessage.ts:1-214  /  Google SDK stub；真实stdio/TCP首次close及注入失败对照  /  不满足  /  SDK提前关闭不return，close失败被吞，未启动lease/retired遗漏；官方SDK真机未验  /  C provider／E M17、E composition  /  return/abort/drain、失败和重复关闭保留确认，父资源等子项实际退出
  - 承接子义：[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-27"></a>
- **C/coverage.md:L27** — [P0-16](#p0-16)、[P0-18](#p0-18)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12.c.2；I:253，R:168-179，U:311-316  /  invocation audit/settlement；src/model/streaming/streamModel.ts:957-1003 finishInvocation；src/storage/invocationStorage.ts:87-139 stage/append  /  consumer-return真实缺terminal；append失败/前后SIGKILL、judge/辅助入口  /  不满足  /  已发送收据终态/确认缺失，不从旁录补提交；助手保存另归M04  /  C M12／A M04、E shutdown  /  每次发送有明确outcome、持久profile/诊断边界；关闭等待已声明工作，不混提交与排空
  - 承接子义：[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-18](#p0-18)：judge/summary/title/Memory/public-host辅助模型统一接账。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-28"></a>
- **C/coverage.md:L28** — [P0-15](#p0-15)、[P0-17](#p0-17)、[P0-29](#p0-29)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M13.a.1；I:270，U:304-309，X05  /  token/cost/calibration；src/context/budget/TokenAccountingRuntime.ts:77-334；src/agent/loop/plugins/builtin/modelCalibrationPolicy.ts:15-23  /  真实local18/calibrated26/exactfalse；retry-calibration-real/session22917  /  不满足  /  跨retry usage被当单输入baseline；此格预算对照均19，未证明admission差值；外部精确count未验  /  C预算／B calibration policy  /  基线绑定实际attempt，区分estimated/provider；官方count成功/失败/取消补证
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-29"></a>
- **C/coverage.md:L29** — [P0-15](#p0-15)、[P0-17](#p0-17)、[P0-29](#p0-29)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M13.a.2；I:270，U:178-193  /  budget authorization；src/agent/modules/budget/hostModelBudgetPort.ts:1-113 invoke/evaluate；src/context/budget/TokenBudgetManager.ts:189-254  /  budget-cancellation；真实Gateway/stdio42480零发送拒绝；owner cancel30539  /  不满足  /  方法级signal剥离，owner signal注入有局部控制；role/disabled政策待裁  /  C预算／B Loop、E M17  /  两类signal分别测试，原deadline不重置，预算返回不启动生成；政策先声明
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-30"></a>
- **C/coverage.md:L30** — [P0-17](#p0-17)、[P0-18](#p0-18)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M13.b.1；I:271，X05，U:304-316  /  attempt usage；src/router/RouterRuntime.ts:744-812；src/agent/modules/llm/accountingModelInvokerPort.ts:20-83；src/model/providers/anthropic/stream.ts:34-48  /  已报告retry .2+.3只收.3；Anthropic fixture；SDK正常77792；发送前拒绝对照  /  不满足  /  初始/cache丢失、retry/aux漏账、未发送被估算；已知未发/未知/已报告三类不得混称  /  C M12产事实／C M13结算，A/B/E调用者  /  每次发送/未发送阶段独立标识，完整usage与source，缺失不伪装已知零
  - 承接子义：[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-18](#p0-18)：judge/summary/title/Memory/public-host辅助模型统一接账。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-31"></a>
- **C/coverage.md:L31** — [P0-17](#p0-17)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M13.b.2；I:271，U:326-331，X05  /  prepared/settlement/journal；src/agent/modules/llm/accountingModelInvokerPort.ts:64-83；src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts:89-164；src/router/stats/TokenStatsCollector.ts:99-176,259-359,612-649  /  并发16查询正向/重执行反例；冷settle拒绝；[权限turn迁移](../architecture/runtime-review-20261016/C/evidence.md#2026-10-19-gateway-权限-turn-与迟到统计迁移写)53761/44903  /  不满足  /  control真实7088冷完整；overlap真实7076落盘被旧write覆盖仅seed8；原live/raw/业务不变；无新Gateway/旧settle恢复  /  C M13 stats与M12调用账／E scope、A持久投影  /  结算按逻辑身份唯一；迁移独占、保留已append数据；旧结算可查询或明确不支持，补写中断/未来版本
  - 承接子义：[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-32"></a>
- **C/coverage.md:L32** — [P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M13.c.1；I:272，X05，U:498-515  /  turn usage；src/agent/loop/AgentLoop.ts:265-288；src/agent/loop/completeAbortedResponse.ts:1-39；src/agent/modules/transport/agentLoopSidecarClient.ts:1366-1480  /  真实permission/retry取消；SDK53480；正常迁移两格业务7088/7076  /  不满足  /  已报告usage仍在raw/stats，取消turn结果空；正常业务聚合不关闭取消缺口  /  B Loop／C M13、E M17、A M03/04  /  所有终态保留已确认usage及来源，真正缺usage标不足；live/run/冷业务一致
  - 承接子义：[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-33"></a>
- **C/coverage.md:L33** — [P0-04](#p0-04)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M13.c.2；I:272，X05，U:311-316/498-515  /  session投影；src/session/projection/AgentTranscriptProjections.ts:280-332；mergeUsage.ts:1-22（src/agent/loop/model/）  /  A-USAGE-001原生冷证据及C session-native-cost；真实取消后新turn/replay  /  不满足  /  summary/checkpoint丢nativeCost，取消旧用量不被下turn补回；scope fallback政策待裁  /  A M04/projection／C M13，E Gateway/SDK  /  summary/checkpoint/hydrate同源保留字段；不从统计再次扣账，按scope报告不足
  - 承接子义：[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-34"></a>
- **C/coverage.md:L34** — [P0-15](#p0-15)、[P0-19](#p0-19)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：X04；X:141/165，R§2/4，U:335-339  /  M05→M11→M12；src/agent/loop/model/AgentLoopRequestPreparation.ts:38-77；src/agent/modules/llm/hostModelInvokerPort.ts:115-144；RouterRequestMaterializer.ts:1-74（src/router/policy/）  /  frozen input/request-projection正向；opaque、B-X04-001、generation、materialize cancel  /  不满足  /  来源/旧绑定/异步取消失配；默认同步物化无I/O，不推远端模型取消失败  /  B M05/M11／C M12，E trace  /  固定Context/canonical/实际attempt内容与来源；默认装配两端复验
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline；[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-35"></a>
- **C/coverage.md:L35** — [P0-16](#p0-16)、[P0-17](#p0-17)、[P0-04](#p0-04)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：X05；X:142/166，U:311-316/326-331  /  M12→M13→turn/session；上述b/c端点；RouterUsageObserver.ts:18-55（src/router/usage/）  /  retry/取消/raw与原生stats；权限迁移control7088/overlap7076→seed8  /  不满足  /  逐发送、一次结算、聚合、持久投影各有差距，不以任一局部正确替代其他账  /  C M12/M13／B Loop、A投影、E composition  /  逐层按call/attempt比较，重放零新增效果，取消/迁移/重启各自核对
  - 承接子义：[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-36"></a>
- **C/coverage.md:L36** — [P0-08](#p0-08)、[P0-16](#p0-16)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：X12模型端；X:149/173，R§5/6，U:304-316  /  operation/binding；src/agent/modules/transport/agentLoopSidecarClient.ts:624-736,1002-1047；agentLoopSidecarServer.ts:397-420,486-509；src/agent/turn/TurnRunner.ts:320-329,924-927  /  真实sidecar kill/ledger unknown；恢复副本72032/93464；M17 close/terminal reentry  /  不满足  /  unknown可降级普通error；ACK/Registry防重不等于owner核对；无旧result副本可保存aborted但ledger incomplete  /  E M17／C M12/M13、A M03、D外部效果  /  owner按operation核对未知、保留主事实/终态；新requestId不重做，确认关闭/排空
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-47"></a>
- **C/coverage.md:L47** — [P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:178-193 query不得执行/修复（已声明冷统计/receipt读取）  /  src/router/stats/TokenStatsCollector.ts:178-228；src/storage/invocationStorage.ts:146-148；Gateway run读取片段见原表  /  冷reader文件不变/fetch0；completed重放54126/55856  /  满足  /  限已存在journal的只读路径；constructor legacy迁移另判不满足  /  C stats／E Gateway、A reader  /  保留只读数据与零新效果对照；新迁移行为独立审
  - 承接子义：[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-48"></a>
- **C/coverage.md:L48** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:157-174/291-295 manifest、依赖、ready、回滚  /  src/cli/ProjectModelRuntimeBundle.ts:1-71；ProjectRouterRuntimeBundle.ts:1-91；src/agent/modules/llm/hostModelModule.ts:1-79  /  production接线全文；schema bootstrap失败/禁用对照  /  证据不足  /  旧装配不证明目标manifest的所有必需字段/环/重复owner检查与逆序回滚；仅定位缺口不凭关键词判全未实现  /  E composition／C provider/budget，B extension  /  共同manifest记录及失败前无ready、部分创建逆序清理的生产证据
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-49"></a>
- **C/coverage.md:L49** — [P0-15](#p0-15)、[P0-16](#p0-16)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:178-193/304-309 command、取消/重入/retry  /  hostModelInvokerPort.ts:88-207（src/agent/modules/llm/）；dispatcher:89-164,250-276（src/agent/modules/transport/）  /  P12/P15–19；三条主边  /  不满足  /  close/重复pull、方法signal、期限及retry均有反例；waterfall/serial/parallel/bail不由C provider端新增调度  /  C模型端／B调度、E传输  /  修后按主矩阵逐方法检验；阶段扩展点由B/E验收
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-50"></a>
- **C/coverage.md:L50** — [P0-08](#p0-08)、[P0-16](#p0-16)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:311-316，R§5部分成功与不同确认  /  src/model/streaming/streamModel.ts:957-1003；src/agent/turn/TurnRunner.ts:530-678；src/storage/invocationStorage.ts:87-139  /  append前后kill、pending、unknown/取消副本  /  不满足  /  调用成功、审计落盘、业务commit、delivery drain互不替代；owner确认链存在差距  /  C调用／A业务保存、E关闭  /  分别保留子收据、原失败/unknown、可诊断投影缺口；不隐含全局exactly-once
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-51"></a>
- **C/coverage.md:L51** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:318-323/621-629 类型/schema/旧新peer  /  src/agent/modules/protocol.ts:1-525；src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts:1-648；src/gateway/protocol/types.ts已读模型相邻端点  /  host invalidModelResponse/method capability、stdio/TCP真实wire；没有新增生成器  /  证据不足  /  当前校验不证明TS/validator/schema全部一致、未知枚举/字段及所有旧新peer双向兼容；目标字段未强加旧wire  /  E wire/SDK／C领域类型，B调用者  /  对应wire版本/方法目录/handler/SDK映射逐项一致与负向能力矩阵
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-52"></a>
- **C/coverage.md:L52** — [P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:326-331 迁移独占发布、旧历史保留  /  TokenStatsCollector.ts:259-359,612-649（src/router/stats/）  /  25513 synthetic、67000真实Router、44903真实权限turn  /  不满足  /  迟到迁移覆盖已append；retention/clear竞争另有证据；不是所有字段/所有后端失败  /  C stats／E scope/persistence消费者  /  独占发布与writer协调；失败重开、未来版本、尾修复、投影水位另补证
  - 承接子义：[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-53"></a>
- **C/coverage.md:L53** — [P0-17](#p0-17)、[P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:326-331 未来格式/相邻版本/fork全恢复  /  同上；src/storage/invocationStorage.ts:87-139；sessionOperationLedger.ts:1-215（src/agent/modules/transport/）  /  legacy四格、坏尾/缺usage schema、冷ledger  /  证据不足  /  已有迁移/坏尾反例不能覆盖未来版本拒绝和fork全部组合；可读代码均已处置，不称环境障碍  /  C调用统计／A历史、E恢复，B Context  /  版本链/校验失败不发布、fork独立身份且不重发的明确合同与实现证据
  - 承接子义：[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-54"></a>
- **C/coverage.md:L54** — [P0-09](#p0-09)、[P0-19](#p0-19)、[P0-20](#p0-20)、[P0-21](#p0-21)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:262-273/341-346 查询范围/完整性/分页  /  src/agent/runtime/observation/TraceStore.ts:196-254；src/router/usage/RouterUsageObserver.ts:18-55；InProcessGateway.ts:2335-2343（src/gateway/client/）  /  opaque误报；E-05/E-06/E-19/E-20；scope/home探针  /  不满足  /  trace可误报可重建；公共entity范围/SDK缺口由E主责；stats缺session回退project为政策待裁，不额外宣称越权  /  E M19/20/21／C trace/stats，B来源  /  scope/分页/gap在消费者映射保留；回退明示；未接入不等于实体不存在
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-55"></a>
- **C/coverage.md:L55** — [P0-04](#p0-04)、[P0-09](#p0-09)、[P0-17](#p0-17)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:498-515 事件/消息/最终结果投影  /  src/model/streaming/assembleModelMessage.ts:1-214；src/session/projection/AgentTranscriptProjections.ts:280-332；SDK client:1120-1238,1745-1804（packages/sdk/src/）  /  A-USAGE-001；SDK53480 abort后本地failed；E-06/E-12  /  不满足  /  终态/usage投影不一致；Responses流/快照ID与incomplete政策仍证据不足，不推恢复重执行  /  C assembler／A消息、E Gateway/SDK  /  正常/重复/冲突/结束后delta、快照边界和最终事实对照；相邻政策先裁决
  - 承接子义：[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-56"></a>
- **C/coverage.md:L56** — [P0-18](#p0-18)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:519-539 Memory候选/后台/关闭  /  src/context/memory/EdgeClawMemoryProvider.ts:68-154；llm-extraction.ts:2184-2450（src/context/memory/edgeclaw-memory-core/src/core/skills/）；DefaultContextRuntime.ts:474-487（src/context/）  /  P24真实recall/分类/HTTP404 retry、dispose窗口  /  不满足  /  模型调用绕M12/13与turn signal，后台drain缺口；capture仍建议性，不升级必需提交  /  B Context／C模型调用，E scope  /  单独调用身份/账/取消/close范围；候选由ContextStore应用，capture失败不改turn
  - 承接子义：[P0-18](#p0-18)：judge/summary/title/Memory/public-host辅助模型统一接账。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-57"></a>
- **C/coverage.md:L57** — [P0-15](#p0-15)、[P0-16](#p0-16)、[P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:633-648，EXT:24-38 注册/生效/旧绑定  /  src/model/providers/ModelInvocationProviderRegistry.ts:80-267；src/cli/ProjectModelRuntimeBundle.ts:1-71  /  P09/P11/P13，B-X04-001；无冻结旧外部插件全矩阵  /  不满足  /  旧prepared热换、retired drain遗漏已证；管理生效回执/两个minor兼容窗口另证据不足  /  E注册/装配／C provider、B插件  /  管理与业务回执分开、旧scope保留绑定；实际外部插件/回滚/版本窗口补证
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-58"></a>
- **C/coverage.md:L58** — [P0-08](#p0-08)、[P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：EXT:80-96 SESSION恢复不重放provider  /  sessionOperationLedger.ts:1-215；client:624-736（src/agent/modules/transport/）；RunRegistry.ts:205-279（src/gateway/run/）  /  新stdio拒绝incomplete/unknown；正常completed重放；72032/93464副本边界  /  不满足  /  局部不重发正向，恢复取消却与原incomplete分歧；完整fork状态归A/B/E  /  A Session／E M17、C模型，B Context  /  原operation核对与恢复范围显式；取消不改源历史；不复活旧Promise或补造费用
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-59"></a>
- **C/coverage.md:L59** — [P0-06](#p0-06)、[P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：生命周期unit阶段/effects/身份：[lifecycle-units](../architecture/lifecycle-units.zh.md):102-169；插件API/默认策略：[agent-loop-plugins](../architecture/agent-loop-plugins.zh.md):64-86  /  src/agent/loop/plugins/builtin/modelCalibrationPolicy.ts:1-28；src/agent/loop/plugins/builtin/compactionPolicy.ts:25-58；src/agent/loop/model/AgentLoopRequestPreparation.ts:38-77；RuntimeObservation.ts:1-173（src/agent/runtime/observation/）  /  P21 calibration retry；P27 summary迟到候选、Loop取消抑制；model identity/trace-roundtrip  /  不满足  /  calibration违反实际调用粒度/旧计算边界已归M13.a.1；Loop抑制迟到effect是局部正向，不能用候选接受推已commit；完整unit排序、effects解释/插件状态由B，host unit提交由A/E；旧unit invocation不改为模型ID  /  B M07/M08与A宿主／C模型预算、E观测  /  各owner分别核对实际attempt与stage、只读候选/效果/提交、取消迟到拒绝；不在C重造unit执行器
  - 承接子义：[P0-06](#p0-06)：压缩revision/receipt和迟到候选闭合；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-60"></a>
- **C/coverage.md:L60** — [P0-29](#p0-29)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：U:543-569 契约验收与证据范围  /  本文件所有实际读行与issues/evidence；production与fixture分别登记  /  本次文档审查及已有正反例  /  证据不足  /  完整行为认证/官方provider/部署未通过；文档完成不等于相关问题关闭  /  各实现维护者／C审查  /  产品整改后依共同场景验收；本次无需等待修复
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-67"></a>
- **C/coverage.md:L67** — [P0-16](#p0-16)、[P0-18](#p0-18)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：UNI-01  /  RouterRuntime.ts:360-999（src/router/）decide/execute；hostModelServices.ts:43-53（src/agent/modules/llm/）auxiliary  /  retry及aux/judge P03/P14/P20  /  不满足  /  双层attempt和绕审计接线，不能由同类名推统一owner  /  C模型／B Loop、E装配  /  列清retry/账/调度owner，逐入口不旁路
  - 承接子义：[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-18](#p0-18)：judge/summary/title/Memory/public-host辅助模型统一接账；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-68"></a>
- **C/coverage.md:L68** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：UNI-02  /  src/model/streaming/streamModel.ts:909-1003；src/agent/runtime/observation/TraceStore.ts:196-254  /  同sink Context/provider与trace-roundtrip局部正向  /  证据不足  /  audit是领域收据不自动构成违规第二历史；全部业务实体/emit链未有共同证明。opaque确证差距归请求重建/UNI06，不借它推定另建历史  /  C provider／E M19/20、B Context  /  两实体同sink/失败隔离、全部来源及释放；不把trace作账
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-69"></a>
- **C/coverage.md:L69** — [P0-07](#p0-07)、[P0-16](#p0-16)、[P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：UNI-03  /  src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts:89-164；TokenStatsCollector.ts:259-359,612-649（src/router/stats/）  /  terminal reentry、迁移44903、取消双commit  /  不满足  /  重执行/迟到覆盖/双终态交接存在；派生投影不修权威事实  /  C调用统计／A提交、B配对、E传输  /  逐状态写入口、operation去重与部分成功确认
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-70"></a>
- **C/coverage.md:L70** — [P0-10](#p0-10)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：UNI-04  /  src/cli/ProjectModelRuntimeBundle.ts:1-71；ProjectRouterRuntimeBundle.ts:1-91；RouterRuntime.ts:204-228（src/router/）  /  home/project scope与schema bootstrap；生产注入静态  /  证据不足  /  scope已列，完整激活rollback/实例替换不足；home查询政策未裁  /  E composition／C provider/stats  /  声明实例scope与查询路由，缺依赖/中途失败无ready残留
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-71"></a>
- **C/coverage.md:L71** — [P0-08](#p0-08)、[P0-16](#p0-16)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：UNI-05  /  src/router/RouterRuntime.ts:744-812；src/model/streaming/streamModel.ts:909-955；sidecar client:624-736  /  两发送/单账、真实unknown，观测86278  /  不满足  /  raw request身份可定位但未形成完整账因果；新transport身份不核对旧效果  /  C身份／E M17、B调用者  /  operation/attempt/请求/账关联，不再生成独立重试或终态
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-72"></a>
- **C/coverage.md:L72** — [P0-04](#p0-04)、[P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：UNI-06  /  src/router/stats/TokenStatsCollector.ts:178-228,612-649；src/session/projection/AgentTranscriptProjections.ts:280-332  /  迁移control7088/overlap7076→seed8；A-USAGE-001；公开统计对照  /  不满足  /  live/cache可保留而cold缺真实session；summary字段丢失；不能用一视图完整宣布全部完整  /  C stats／A summary、E SDK  /  同源查询保留缺口、水位/版本；新旧视图与冷读逐笔比较
  - 承接子义：[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-73"></a>
- **C/coverage.md:L73** — [P0-08](#p0-08)、[P0-16](#p0-16)、[P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：UNI-07  /  registry:116-267（src/model/providers/ModelInvocationProviderRegistry.ts）；host port:169-207；stats:230-359；server:648-671  /  unstarted/retired/close/delivery-chain；clear-retention竞争  /  不满足  /  缓存/lease/缓冲保留与释放已列但确认失败  /  C资源／E M17/M21、D执行  /  断连/关闭/替换分别核对实际drain、TTL/clear、旧调用可查询
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-74"></a>
- **C/coverage.md:L74** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：UNI-08  /  src/agent/runtime/observation/TraceStore.ts:196-254；src/agent/modules/llm/hostModelModule.ts:1-79  /  Context+provider同sink/独立CLI正向；各真实Gateway反例  /  证据不足  /  共同全部实体/实现与释放范围未有行为认证，局部正向不提升  /  C端点／A/B/D/E  /  同生产root两来源、失败隔离/不重复/同源/释放完整共同证据
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-82"></a>
- **C/coverage.md:L82** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12 registry 启动缺失  /  ModelInvocationProviderRegistry.ts:314-316 missingProvider；原missing-provider/capability tests  /  证据不足  /  当前缺provider明确拒绝正向；完整manifest/初始化回滚未证  /  C／E composition  /  缺必需/版本冲突及中途失败均无ready/残留
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-83"></a>
- **C/coverage.md:L83** — [P0-16](#p0-16)、[P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12 registry 运行断连  /  streamModel.ts:168-379/398-532；真实retry/abort、Google stub  /  不满足  /  原绑定资源/iterator/未知用量未闭合  /  C／E M17、D隔离  /  断连时保留原generation，owner确认停止或unknown
  - 承接子义：[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-84"></a>
- **C/coverage.md:L84** — [P0-16](#p0-16)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12 registry 主动卸载  /  Registry:116-267；P09/P11  /  不满足  /  unstarted lease、retired drain遗漏  /  C／E资源root  /  停新调用、全部旧lease退出、重复dispose共享结果
  - 承接子义：[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-85"></a>
- **C/coverage.md:L85** — [P0-15](#p0-15)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12 registry 替换  /  adapter:35-62/Registry:139-147；39509  /  不满足  /  原prepared64由new发送16  /  C／B M11、E绑定  /  旧调用不热换，新scope才选new
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-86"></a>
- **C/coverage.md:L86** — [P0-10](#p0-10)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12 host/sidecar 启动缺失  /  hostModelInvokerPort.ts:88-113/dispatcher capability；stdio/TCP非法能力检查  /  证据不足  /  缺方法局部拒绝；所有旧peer/领域ready不足  /  C／E M17  /  版本/必需方法/初始化失败明确拒绝且回滚
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-87"></a>
- **C/coverage.md:L87** — [P0-08](#p0-08)、[P0-16](#p0-16)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12 host/sidecar 运行断连  /  client:624-736,1002-1047；真实kill/ledger unknown  /  不满足  /  TurnRunner降级普通error、close未确认  /  E M17／C、A M03  /  operation核对并保持unknown，不以transport ACK结算
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-88"></a>
- **C/coverage.md:L88** — [P0-08](#p0-08)、[P0-16](#p0-16)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12 host/sidecar 主动卸载  /  host port:197-207/server:203-208,648-671；close/terminal矩阵  /  不满足  /  close失败吞掉、delivery链保留、pending不排空  /  C／E M17  /  停止接纳、pending失效、实际drain及残留可见
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-89"></a>
- **C/coverage.md:L89** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M12 host/sidecar 替换  /  sessionOperationLedger.ts:1-215；72032/93464/57776  /  不满足  /  新握手拒绝重做局部正向；取消返回与旧ledger可分歧  /  E M17／C owner、A结果  /  新request/binding核对原operation，保留旧终态
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-90"></a>
- **C/coverage.md:L90** — [P0-10](#p0-10)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M13 启动缺失  /  TokenAccountingRuntime.ts:159-285；stats constructor:99-129；405 fallback/schema bootstrap  /  证据不足  /  estimator标记与拒绝局部正向；完整rollback/官方count不足  /  C预算统计／E装配、B消费  /  count缺失来源明确、缺必需预算能力拒绝、失败清理
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-91"></a>
- **C/coverage.md:L91** — [P0-16](#p0-16)、[P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M13 运行断连  /  RouterRuntime.ts:744-812；取消/raw/stats/业务冷读  /  不满足  /  已知usage不进turn、逐发送账缺  /  C M13／B Loop、E transport  /  确认事实保留，未知单列，跨owner各子结果明确
  - 承接子义：[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-92"></a>
- **C/coverage.md:L92** — [P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M13 主动卸载  /  stats:230-359；accounting wrapper:20-83；clear竞争4808  /  不满足  /  flush无补写、清空后旧snapshot可写回、账/收据不等于drain  /  C统计调用账／E shutdown  /  已开始写入/clear/compaction与释放协调，失败可见
  - 承接子义：[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-93"></a>
- **C/coverage.md:L93** — [P0-17](#p0-17)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：M13 替换/重启  /  stats:612-649；旧settle冷查询及44903/67000  /  不满足  /  正常冷stats正向不补旧账查询；迁移覆盖两真实attempt  /  C统计账／E scope、A投影  /  原逻辑账可核对、迁移独占保留新记录、版本及水位一致
  - 承接子义：[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-128"></a>
- **C/coverage.md:L128** — [P0-15](#p0-15)、[P0-19](#p0-19)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：X04  /  C模型端不满足  /  B M05/M11↔C M12；主矩阵/opaque/B-X04-001，修后双方复验
  - 承接子义：[P0-15](#p0-15)：prepared绑定、请求物化signal及原deadline；[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-129"></a>
- **C/coverage.md:L129** — [P0-04](#p0-04)、[P0-16](#p0-16)、[P0-17](#p0-17)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：X05  /  C不满足  /  C M12↔M13，B Loop/A summary/E stats-query；迁移44903等，逐层账对照
  - 承接子义：[P0-04](#p0-04)：usage/nativeCost及metadata/投影水位一致性；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-136"></a>
- **C/coverage.md:L136** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：X12  /  C模型端不满足  /  E M17↔C模型账、A业务结果、D执行效果/B恢复；D真实native写后crash显示效果非零但receipt缺，不用C tool0替代
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-156"></a>
- **C/coverage.md:L156** — [P0-28](#p0-28)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：官方OpenAI/Anthropic/Google服务及真实Google SDK资源关闭  /  已有真实Qwen兼容Chat/Responses；Google关闭为stub，Anthropic为协议fixture，非官方live  /  证据不足；已有静态/fixture反例仍不满足，不被此限制冲销  /  C/provider维护者：具备服务环境后逐协议正常/取消/usage/关闭核对，不本轮重跑
  - 承接子义：[P0-28](#p0-28)：环境/规范原件与源码-built对应准备；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-157"></a>
- **C/coverage.md:L157** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：ACP标准client与十一类交互  /  当前Module入口负向拒绝；没有ACP adapter/CLI，负向报文存在方向限制  /  实现目标不满足；标准client运行证据不足，逐行见ACP矩阵  /  E adapter/Gateway与C模型端：实际adapter及正确方向client往返
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-158"></a>
- **C/coverage.md:L158** — [P0-28](#p0-28)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：built产物/线上Gateway/迁移/权限  /  既有appctl命令不存在exit1、kubectl current-context未设置exit1；本轮未重探/构建/部署  /  证据不足；本地source/HTTP不能证明线上状态  /  发布/Infra owner与A/B/C/D/E：指定部署/版本、真实请求及迁移证据后再验
  - 承接子义：[P0-28](#p0-28)：环境/规范原件与源码-built对应准备；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-159"></a>
- **C/coverage.md:L159** — [P0-28](#p0-28)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：Linux/nsjail/rootfs/cgroup与隔离  /  本地Darwin不能给出真实Linux隔离；D有其局部材料但不由C借用成全通过  /  证据不足；C模型侧结论不扩展到执行世界验收  /  D execution/Infra与C provider：相应环境真实运行，保留隔离/资源owner边界
  - 承接子义：[P0-28](#p0-28)：环境/规范原件与源码-built对应准备；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-160"></a>
- **C/coverage.md:L160** — [P0-17](#p0-17)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：自然故障频率、写中断/断电、所有存储后端  /  现有gate/注入/指定阶段SIGKILL；迁移44903未crash也未重开Gateway  /  证据不足；不影响已证迟到write覆盖的不满足判断  /  C持久stats与E scope/A历史：声明后端与故障阶段后验收，禁止将受控频率称生产发生率
  - 承接子义：[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-coverage-161"></a>
- **C/coverage.md:L161** — [P0-19](#p0-19)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/C/coverage.md)
  - 原行：scope/role/emptytools/Responses终态与快照ID、retry owner冲突  /  原问题与政策待裁定记录保留；未获唯一合同裁决  /  证据不足（普适规范解释）；当前Qwen emptytools兼容差距已证  /  合同维护者与C/B/E/profile owner：先裁定适用版本/能力/身份政策，再复验；不新增通用违例
  - 承接子义：[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。

### C / acp-acceptance-gaps.md（当前段 L1–L24）

<a id="src-c-acp-acceptance-gaps-14"></a>
- **C/acp-acceptance-gaps.md:L14** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/acp-acceptance-gaps.md)
  - 原行：11-13/36-37/130 initialize、stdio、能力  /  sidecarServer serve/dispatch上述行；acp-stdio-interoperability/INVALID_KIND  /  不满足  /  证据不足  /  自有Module入口无ACP JSON-RPC协商；负向不覆盖标准client  /  E adapter/CLI↔Gateway；实际stdio单响应、stderr隔离、版本/ready拒绝
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-acp-acceptance-gaps-15"></a>
- **C/acp-acceptance-gaps.md:L15** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/acp-acceptance-gaps.md)
  - 原行：20/26/38/131 session/new与回滚  /  InProcessGateway session端口及现有绑定；ACP mapping未实现  /  不满足  /  证据不足  /  sessionId/project/cwd/MCP就绪和部分失败回滚无ACP路径  /  E session adapter↔A/E Session；创建前验证、失败无ready残留
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-acp-acceptance-gaps-16"></a>
- **C/acp-acceptance-gaps.md:L16** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/acp-acceptance-gaps.md)
  - 原行：21/40/65-68/123/132-133/139 prompt输入唯一提交  /  Gateway WS submitTurn/真实allow/deny两请求  /  不满足  /  证据不足  /  模型内部两请求不证明prompt重复或幂等；text/resource_link映射缺  /  E adapter↔A输入、B request、C模型；正确输入/拒绝/same-session busy/跨session并发
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-acp-acceptance-gaps-17"></a>
- **C/acp-acceptance-gaps.md:L17** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/acp-acceptance-gaps.md)
  - 原行：23/42/69-80/132 update/tool投影  /  GatewayWsConnection事件/SDK Query游标及真实工具turn  /  不满足  /  证据不足  /  缺agent→client notification；反向update不覆盖  /  E projector↔B工具投影/C模型事件；tool/block ID、重复/缺口/结构diff
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-acp-acceptance-gaps-18"></a>
- **C/acp-acceptance-gaps.md:L18** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/acp-acceptance-gaps.md)
  - 原行：22/43/77/84-88/135 permission往返  /  SDK handlePermission与真实Gateway allow/deny/timeout/rebind；取消有反例  /  不满足  /  证据不足  /  没有ACP agent request→client selected/cancelled→host消费链  /  E ACP/Gateway↔D权限、C模型等待；optionId/重复/迟到/timer/单次副作用
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-acp-acceptance-gaps-19"></a>
- **C/acp-acceptance-gaps.md:L19** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/acp-acceptance-gaps.md)
  - 原行：28/41/88/111/134 cancel及完成  /  Gateway abort及hostModelInvokerPort close；取消空usage/双结果  /  不满足  /  证据不足  /  ACP notification无id/不响应、原prompt等待真实drain未实现  /  E adapter↔C iterator、A结果/D工具；正确通知及原owner关闭确认
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-acp-acceptance-gaps-20"></a>
- **C/acp-acceptance-gaps.md:L20** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/acp-acceptance-gaps.md)
  - 原行：26/28/59/112-117/136 failed/unknown断连  /  sidecarServer终态/client unknown、TurnRunner与真实SIGKILL/ledger  /  不满足  /  证据不足  /  Module unknown与公开model_error分歧，非ACP error映射证据  /  E adapter/M17↔C原操作、A宿主、D效果；旧generation失效、unknown不重做/不虚假end_turn
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-acp-acceptance-gaps-21"></a>
- **C/acp-acceptance-gaps.md:L21** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/acp-acceptance-gaps.md)
  - 原行：39/50/59/137 load/resume历史  /  InProcessGateway runGet/replay、独立冷reader和SDK Query  /  不满足  /  证据不足  /  历史读取不是活跃permission/settlement恢复；默认不公布可选能力也需明确拒绝  /  E adapter↔A历史/B Context/C账；恢复范围明确、零新增模型/工具/写入
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-acp-acceptance-gaps-22"></a>
- **C/acp-acceptance-gaps.md:L22** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/acp-acceptance-gaps.md)
  - 原行：24/94-100/126/138 session MCP  /  Gateway可选setMcpServers接口；原门禁静态接线  /  不满足  /  证据不足  /  无ACP session隔离/配置转换/失败回滚/重启lease行为证据  /  E MCP/composition↔D工具；两session同名、env/header数组、schema固定、最后lease释放
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-acp-acceptance-gaps-23"></a>
- **C/acp-acceptance-gaps.md:L23** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/acp-acceptance-gaps.md)
  - 原行：45-59/139 可选能力与客户端执行  /  当前契约默认不启用；Module capabilities不是ACP返回  /  不满足  /  证据不足  /  不要求凭空支持editor fs/terminal；必须正确协商/拒绝，不把elicitation当permission  /  E adapter↔D能力/C modality；仅公布已验证项，未支持输入明确拒绝
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-c-acp-acceptance-gaps-24"></a>
- **C/acp-acceptance-gaps.md:L24** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/C/acp-acceptance-gaps.md)
  - 原行：19/28/140 stop-accepting/drain/dispose  /  host close/sidecar pending/delivery-chain及Gateway dispose既有反例  /  不满足  /  证据不足  /  transport close不确认宿主模型/工具排空；ACP资源树未实现  /  E adapter/root↔C模型/D执行/A任务；停止接单、交互失效、旧项结算/释放、共享MCP不误关
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。

### D / coverage.md（当前段 L1–L162）

<a id="src-d-coverage-49"></a>
- **D/coverage.md:L49** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：M14.a.2 / MI:286–290、X06  /  `ToolRuntime.execute:264–361`；`hostToolPort.ts:50–132,422–444` permission adapter/host context  /  descriptor + host scope → M15；M14 消费决定，不自造 allow；sidecar path 与 native ToolRuntime path 分别装配  /  **满足**：E1/E10 的受支持 stdio/TCP 装配每 call decide1、错 session 拒绝；全部 provider 组合另列 X06 证据不足  /  D M14/M15 ↔ E M17；同 operation 保留 host binding、deny 不启动，无双层授权
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-51"></a>
- **D/coverage.md:L51** — [P0-13](#p0-13)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：M14.b.2 / MI:287–290、ME:197–211  /  schedulers finally drain；`toolExecution.ts:31–100`；`ExecutionWorldBundle.ts:112–253`；Host:34–78；Lease:22–56  /  取消等待已开始任务；world/handle 拥有进程释放，Lease 合并 release；不得以 dispose 返回代替全部排空  /  **不满足**：E2 Host 不排 active/late handle、E3 native world 关闭仍可接单；通用 scheduler 的 finally 等待不消除此反例  /  D world/SEP ↔ E M21/装配 owner；统一 stop_accepting→drain→dispose，实进程退出及全部公开 Port 拒绝新工作
  - 承接子义：[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-52"></a>
- **D/coverage.md:L52** — [P0-07](#p0-07)、[P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：M14.c.1 / MI:288–290、R:158–183  /  `ToolRuntime.ts:385–458,605–659`；`hostToolPort.ts:313–420` unknown/transport；M17 client catch 与 `TurnRunner.ts:584–607`（E01）  /  raw success/error/unknown → result 候选；报告错误不证明零效果；未知由原 owner 核对，不改成确定业务终态  /  **不满足**：局部 adapter 标 unsafe/unknown，但 E5/E7 的链路最终 ordinary Host error 与未知账本并存；E8 旧成功事实与模型结果分歧  /  D M14 ↔ B M16/A-C M04/E M17-M03；typed unknown 穿透、原效果可核对，禁止由 error receipt 推断未执行
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-53"></a>
- **D/coverage.md:L53** — [P0-02](#p0-02)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：M14.c.2 / MI:288–290、X07  /  `toolExecution.ts:31–100` pump/drain；`toolBatchStages.ts:29–127` execute/commit/compensate；`ToolRuntime.ts:472–626` audit/events  /  transient result/event queue 交 M16；观察异常隔离，finally 等已启动执行；M04 保存、M05 应用  /  **不满足**：单个 pump 的 tail drain/observer isolation 有代码支持，E1/E6 取消仍对同 call 保存两条结果；不能以局部 drain 当共同交接通过  /  D M14 ↔ B M16/A-C M04；raw recordKind 与 message 区分、保存各一次、保存成功投影失败不重做/重存
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-57"></a>
- **D/coverage.md:L57** — [P0-14](#p0-14)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：M15.b.2 / MI:307–310、ME:197–211,454–471  /  `GatewayPermissionBus.ts:98–179` invalidate/deny/dispose/reconnect；hook abort/timeout；M17 connection cancellation  /  本地 abort/timeout/teardown 无效化等待；连接死亡需要两端明确谁触发失效，迟到 answer 不复活旧执行  /  **不满足**（共同 disconnect 边）：本地取消有正证据；E10 SIGKILL 后250ms A ask 仍 pending、显式 late allow 仍 delivered并执行。不是无授权执行，不据此重开问题  /  D M15/M14 ↔ E M17/Gateway；连接结束传播取消、pending 清零/失效、迟到 allow 不启动，健康 B 不受影响
  - 承接子义：[P0-14](#p0-14)：permission原request/binding失效及一次授权。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-59"></a>
- **D/coverage.md:L59** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：M15.c.2 / MI:308–310、R:92–105  /  `ToolRuntime.ts:472–491,499–560,605–626` audit/lifecycle/report；`PermissionRuntime.ts:16–161` decision delivery  /  M15 决定、M14 audit adapter 交存储；诊断/审计不能授权或声明持久提交  /  **证据不足**：E1 有最终决定及审计/业务消息局部观测；完整 permission audit 的持久 owner/失败契约/重启查询未形成共同验收；不新增审计权威  /  D M15/M14 ↔ audit persistence/M04 owner；同 decision 身份、审计失败按声明传播，query 区分决定、投递、保存
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-68"></a>
- **D/coverage.md:L68** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：SEP-04  /  **不满足**：Tracking.query:40–51；副本/有界 store 复用已有机制，但 incomplete 一律变 truncated  /  TRACK-04；D tracking ↔ E store/query，保留 gap/conflict/downstream 原因并核对内外查询
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-69"></a>
- **D/coverage.md:L69** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：SEP-05  /  **不满足**（适用目标能力缺失）：Gateway/runtime 进程内查询试点；SDK index:1–48/package exports 无 entities；E4  /  D-ENT-LOAD、SEP-05/06 是已确认交付缺口；ME:75–80“待实现”说明不是现行公开SDK API，不豁免目标协议要求；SDK/Gateway owner 交付后核旧端 unsupported/session/schema/同源查询
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-70"></a>
- **D/coverage.md:L70** — [P0-21](#p0-21)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：SEP-06  /  **不满足**（目标完整链路所需公共实体入口缺失）：真实 Gateway/stdio 工具链 E1 不等于完整 SDK submit+entities  /  尚未验证的完整turn行为另为证据不足，但已确认的源码/导出缺失足以判本项不满足；不能由普通 query=function/clean tsc 推成满足；SDK/Gateway/M14/M15 同一 turn 联验
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-71"></a>
- **D/coverage.md:L71** — [P0-28](#p0-28)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：SEP-07  /  **不满足**（完整同契约验收）：NsjailProvider.ts:71–721 及各 session ports/helper 已审；E9 完整 run FAIL  /  ENV-01/SEP-07，LIFE 两案失败；其他 nsjail/模型/隔离局部通过与 cgroup enforcement 缺证分开；需真实 Linux 完整适用 run
  - 承接子义：[P0-28](#p0-28)：环境/规范原件与源码-built对应准备；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-72"></a>
- **D/coverage.md:L72** — [P0-13](#p0-13)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：SEP-08  /  **不满足**：Host:34–78、Lease:22–56、NsjailProvider:129–414、Storage:10–60  /  E2，直接 Host shutdown/late create 与 native world E3 反例；可选 fork/delete 有代码及历史测试，不能抹去整体生命周期缺口；明确 Host/provider/lease 唯一 drain 责任后联验
  - 承接子义：[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-73"></a>
- **D/coverage.md:L73** — [P0-02](#p0-02)、[P0-07](#p0-07)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：SEP-09  /  **不满足**：ToolRuntime:44–659、toolBatchStages:29–127 与 M16/M04 边  /  E1/E6/E8；非取消四案消息收据 join 不补足 raw fact，取消重复保存/重启表达分歧；D/B/M04 共同核事实、文件快照、消息和 receipt
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-74"></a>
- **D/coverage.md:L74** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：SEP-10  /  **证据不足**：Tracking.observe:81–108、ToolRuntime report605–626、hostToolPort/M17、RuntimeObservation  /  当前 trace 缺真实 provider attempt/log，不能证明跨 sidecar parent/attempt/trace 全链；D/E 与 provider 联验 sink 失败不改业务、身份保留
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-82"></a>
- **D/coverage.md:L82** — [P0-02](#p0-02)、[P0-07](#p0-07)、[P0-13](#p0-13)、[P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:42–73,285–324 领域 owner/身份/方法确认  /  **不满足**（完整边界）：Provider/Host/Lease/Tracking；ToolRuntime/PermissionRuntime；toolBatchStages；状态表见下节  /  基本领域分工成立，但 MC-05 owner 未闭环、SEP-08 生命周期反例、X07 同类重复写；D ↔ session/M04/B/E，需按字段/recordKind 核所有写点
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出；[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-83"></a>
- **D/coverage.md:L83** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:157–174 声明/依赖  /  **不满足**：Module contract4–13仅有identity/version/scope/methods/replacement/owner片段，validator15–24只校验provider.id、contractVersion和必需方法；createLocalGateway591–595在已传入provider实例上wrap；Host constructor21–24/replace26–30直接绑定，ProjectRuntimeResourcesBundle276–299只校验storageRoot/probe  /  缺完整manifest或等价装配记录中的依赖/能力版本、安全替代、state/lifecycle/observation等要求及创建实例前完整校验；现有局部校验/回滚不等价于能力冲突、重复owner、依赖环检查。D/装配owner须先校验完整声明再创建实例，失败回滚；无需为此新增v3 wire。MC-03原问题保留
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-84"></a>
- **D/coverage.md:L84** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:178–193,239–258 方法语义  /  **满足**（D 主路径）：ToolRuntime execute、scheduler executeAll、M15 decide、SEP create/stop/dispose；query 只读；hook 交 M09  /  command/query/observation 分工、顺序/并行与事件隔离已有代码证据；**证据不足**：所有扩展点 waterfall/bail/serial 的全局适用性由 E/M09 等审；D 不泛化
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-85"></a>
- **D/coverage.md:L85** — [P0-13](#p0-13)、[P0-14](#p0-14)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:197–211 生命周期  /  **不满足**：下方四场景表，Host/world 反例 E2/E3；权限 disconnect E10  /  D ↔ E M17/M21/Gateway及装配；停接单、在途排空、释放各有独立事实
  - 承接子义：[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出；[P0-14](#p0-14)：permission原request/binding失效及一次授权。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-86"></a>
- **D/coverage.md:L86** — [P0-20](#p0-20)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:262–273 实体 query  /  **不满足**（completeness及project/session范围）：Tracking.query40–51 TRACK-04；E既有E-20/E-21确认query缺project身份及完整性跨session污染；SDK目标入口缺失按SEP-05/06判**不满足**；**证据不足**（完整actor授权、分页行为）  /  当前 memory/process_local 试点无历史 SLA，未接入实体为空不表示不存在；D tracking ↔ E query/Gateway/SDK，校验 scope、reasons、同源、只读。目标未发布不免除适用要求；尚未核实的分页行为保持缺证，本轮不重跑E探针
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-87"></a>
- **D/coverage.md:L87** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:275–283,621–631 类型权威  /  **满足**（D Port 类型来源）：Provider.ts、PermissionDecisionPort.ts、ExecutionWorldBundle.ts、hostToolPort 序列化复用既有类型；**证据不足**（自动一致性闭环）  /  未有全套生成/校验脚本证明；不存在该脚本本身不额外定违约。协议/Port/SDK owner 核 wire schema映射及负例；E4 缺实体类型出口另记
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-88"></a>
- **D/coverage.md:L88** — [P0-02](#p0-02)、[P0-07](#p0-07)、[P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：R:19–38,92–105；ME:326–333 持久/恢复/fork  /  **不满足**（D 共同边）：Storage:10–60 generation/retarget、Nsjail fork326–381/delete383–402、toolBatchStages、M04/M16  /  E6/E7/E8：已保存未应用后的补偿重复，旧结果恢复缺口；fork/delete代码覆盖不等于全部 backend 持久场景；D/B/M04/E 联验 generation、同 operation、不重执行
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-89"></a>
- **D/coverage.md:L89** — [P0-19](#p0-19)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:335–339 请求来源/重建  /  **证据不足**（D 相关片段）：E1 比较同 call raw/message/下一模型，E8 实际请求暴露分歧；非 D 的 canonical/provider-attempt 算法归 B/C  /  没有逐 provider attempt 重建全证据；D 结果交 B M11/M16/C M12 后应按原 request snapshot 查询，不从关联日志猜精确请求
  - 承接子义：[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-90"></a>
- **D/coverage.md:L90** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:341–346 实体历史  /  **证据不足**：SEP lifecycle 已接 store；permission/tool 日志和消息不是所有实体统一历史  /  D/E 需同一 sink 的真实两来源、重启缺口/完整性证明；不把未接入实体空集当不存在或完整
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-92"></a>
- **D/coverage.md:L92** — [P0-14](#p0-14)、[P0-23](#p0-23)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:454–471 挂起/回答/恢复  /  **不满足**（permission disconnect 边）：Bus/Hooks/Interaction 全覆盖，M15.b.2/E10；本地 abort/timeout/错 scope 正例保留  /  accepted/delivered ≠ consumed/committed，D/E 对 request/generation/断连失效联合复验；“不得复活旧Promise”仍适用于D交互恢复，不能因未声明能力排除；A2A resume token专项移交对应owner，不作D内部判定
  - 承接子义：[P0-14](#p0-14)：permission原request/binding失效及一次授权；[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-93"></a>
- **D/coverage.md:L93** — [P0-02](#p0-02)、[P0-07](#p0-07)、[P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:498–516；R:158–183 投影/完成/未知  /  **不满足**：M14/M16/M04/M17/M03 边；E5/E6/E8  /  raw fact、event、model message、receipt 不能互替；unknown不得凭 error receipt变确定终态。D/B/M04/E 复验取消/restart下结果一致与各完成屏障
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-94"></a>
- **D/coverage.md:L94** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:543–569 契约一致性验收  /  **不满足**（实现验收）：E9完整FAIL、E5原八项0/8及 E2/E3/E6反例；本轮 review 完成另计  /  原失败不弱化、不合并不同 run；修后只重验受影响条款/双方及必要真实环境
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-95"></a>
- **D/coverage.md:L95** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：ME:633–648 插件安装/兼容/生效  /  **不适用**仅限本次未发生插件安装/启用/废弃/移除事务时的该事务回执与迁移条款；provider替换的公开契约兼容/能力检查仍适用且**不满足**（Host.replace26–30未经完整声明校验直接绑定，见ME:157–174）  /  事务触发型N/A不免除目标管理能力要求，也不把未发布能力排除；Host.replace future-scope绑定局部成立，旧scope drain仍有SEP-08反例。D/装配owner先验版本/能力/owner/依赖再创建绑定，管理回执不等于业务提交
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-96"></a>
- **D/coverage.md:L96** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：V2:3–13 hello/method/stream/obs/receipt/owner query  /  **满足**（D adapter 局部）：hostToolPort permission/batch/identity 与已宣告方法；**不满足**（unknown共同链）：E5/E7/E01  /  M17 handshake/ACK/dedup完整性归 E；D消费/原owner不可按ACK/observer重做；STEER条款6移交B/A/E，不以审查分工判N/A
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-97"></a>
- **D/coverage.md:L97** — [P0-02](#p0-02)、[P0-07](#p0-07)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：LU:15–31,65–75,136–169 阶段/固定提交/取消  /  **不满足**（D共同提交边）：toolBatchStages65–127及E6；取消先拒绝本地等待而Host仍保存，补偿再保存，违反开始提交须等确认的边界；**证据不足**（所有toolResults扩展点）  /  D/B/M04复验beforeToolCommit保留身份/数量/顺序/权限阻断、无直接Context写入、固定commit不重试；B拥有插件effects裁决内部。completed/取消事件不充当业务持久事实；LU不新增宿主崩溃exactly-once保证
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-98"></a>
- **D/coverage.md:L98** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：EXT SESSION:80–96、SESSION-01–05  /  **证据不足**（D执行环境/文件恢复片段）：Storage10–60、Nsjail fork326–381/delete383–402、E7/E8；历史新turn/局部fork不证明组合恢复  /  A Session固定源历史 ↔ B Context ↔ D provider/checkpoint；核新身份/generation、源历史不变、无外部效果重放，分别报告历史/文件/环境恢复范围。插件快照版本和任意历史点内部归A/B；不把未来组合恢复保证强加现有API
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-112"></a>
- **D/coverage.md:L112** — [P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：readFileState/writeSnapshots，调用context  /  ToolRuntime:44–65 创建/传递 Map，context业务字段在tool consumer维护  /  读取/写快照用于文件变更；本轮只核M14创建/注入及报告562–603；各文件工具写入/失效的领域owner未闭环，沿用MC-05  /  **证据不足**；明确非D业务工具内部审查边界，未把这些Map判为已证实第二数据库；D↔session/fileHistory owner须列全部consumer写点及失效
  - 承接子义：[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-119"></a>
- **D/coverage.md:L119** — [P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：UNI-01 机制归属  /  **证据不足**：上表已列owner/Port；MC-03具体class边界、MC-05文件状态owner仍待定  /  D tool/world ↔ task/session；形成唯一字段owner及全部consumer说明，不用目录名称替代
  - 承接子义：[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-121"></a>
- **D/coverage.md:L121** — [P0-02](#p0-02)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：UNI-03 单写/提交  /  **不满足**：E6同call两条M16结果经M04保存；原始fact与模型消息本是两类记录，未误删合法记录  /  D/B/M04；每recordKind保存一次，保存成功未apply时只修投影，保留原receipt
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-122"></a>
- **D/coverage.md:L122** — [P0-20](#p0-20)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：UNI-04 装配实例  /  **不满足**：TRACK-03 Tracking.constructor34–37隐式创建隔离store，生产显式注入正例不能抹去其他调用路径  /  D tracking ↔ E composition/query；显式scope root注入并核全部调用方同源
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-123"></a>
- **D/coverage.md:L123** — [P0-02](#p0-02)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：UNI-05 身份因果  /  **不满足**（共同结果边）：E6双终态补偿、E8 raw/model/synthetic分歧；provider方法独立operation与transport attempt区别已核  /  D/B/M04/E；保留原operation/父子attempt/producer身份，取消/restart不生成第二终态事实
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-124"></a>
- **D/coverage.md:L124** — [P0-20](#p0-20)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：UNI-06 查询兼容  /  **不满足**：TRACK-04；SDK实体接口缺失亦为目标不满足，未伪造为现有API  /  D tracking ↔ E query/SDK；同源读取、完整性原因保留、旧端明确unsupported
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-125"></a>
- **D/coverage.md:L125** — [P0-30](#p0-30)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：UNI-07 本地状态  /  **证据不足**：资源/Promise/transient队列已逐项分类，MC-05 readFileState/writeSnapshots全部consumer/失效未闭环  /  D↔session/file tools；区分缓存与领域权威、重建来源/失效/释放，不引入新存储
  - 承接子义：[P0-30](#p0-30)：仅对应未决条款解释或字段owner确认。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-126"></a>
- **D/coverage.md:L126** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：UNI-08 行为证明  /  **证据不足**：SEP真实接线和M16/M04 message joins有证据；同sink两个真实领域实体来源/全release/缺口未完整证明，不能用测试Context/Permission样例冒充已迁移  /  D/E/第二领域owner；真实双来源、无重复效果、失败隔离、同源query和释放负例
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-137"></a>
- **D/coverage.md:L137** — [P0-19](#p0-19)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：X04  /  **证据不足**（D结果到下一请求相关片段）  /  B M05/M11 ↔ C M12；E1实际model raw局部一致/E8分歧；D不能替代canonical/attempt重建全审
  - 承接子义：[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-139"></a>
- **D/coverage.md:L139** — [P0-07](#p0-07)、[P0-13](#p0-13)、[P0-14](#p0-14)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：X06  /  **不满足**（完整共同边，X06-D仍partial/open）  /  D M15 PermissionRuntime/Bus/hook ↔ D M14 ToolRuntime264–443 ↔ B M16；E1一次授权正例，E10 disconnect晚答仍执行，E2/E3资源排空反例；修后一次决定、deny/取消0effect、worker退出、真实provider与M17传播共同检查
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出；[P0-14](#p0-14)：permission原request/binding失效及一次授权。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-140"></a>
- **D/coverage.md:L140** — [P0-02](#p0-02)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：X07  /  **不满足**（X07-D pending）  /  D ToolRuntime385–626/hostToolPort135–420 ↔ B toolBatchStages65–127/applyToolResultMessages ↔ M04 persistLoopMessage；E1消息收据/M16 join成立，E6重复同类保存、E8结果分歧；按operation/toolCallId/recordKind查询原fact与message，各一次、重启一致
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-141"></a>
- **D/coverage.md:L141** — [P0-02](#p0-02)、[P0-07](#p0-07)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：X08  /  **不满足**（X07-D共享，不重开）  /  B M16配对/补偿 ↔ M04 writer/M05 Context；E6两次保存前均本地取消、零apply，finalizer再次补齐。修后保存成功保留receipt并恢复投影，迟到结果不二次关闭pending
  - 承接子义：[P0-02](#p0-02)：entry/recordKind/部分批次收据与subscriber提交等待；[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-143"></a>
- **D/coverage.md:L143** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：X10  /  **证据不足**（D调用端）  /  ToolRuntime lifecycle499–560 ↔ E M09；D已读pre/post hook分支，全部scope hook唯一触发与异步注册替换由E审；需相同scope/stage/invocation一次触发、observer失败隔离
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-144"></a>
- **D/coverage.md:L144** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：X11  /  **不满足**（E01共享）  /  D unknown结果边 ↔ E M17、M03 TurnRunner584–607 ↔ M04/M21；E5/E7未知被Host普通error终态；修后unknown不伪造确定结果，保存/结算/实际退出各有事实
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-145"></a>
- **D/coverage.md:L145** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：X12  /  **不满足**（X12-D pending）  /  D hostToolPort135–469 ↔ E M17 client/server ↔ 原M14/M04 owner；E5原八项、E7真实重启拒绝重做但typed unknown/旧协调缺口；同operation状态查询、late result、真实效果最多一次，不弱化原断言
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-146"></a>
- **D/coverage.md:L146** — [P0-20](#p0-20)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：X13  /  **不满足**（TRACK-04共享；全链另有缺证）  /  D Tracking30–108/ToolRuntime report605–626 ↔ E M19/M20；incomplete兼容投影丢原因，SEP-10 provider日志缺证。修后保留producer/event/sequence/gap，同query/日志失败不改业务
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-147"></a>
- **D/coverage.md:L147** — [P0-12](#p0-12)、[P0-13](#p0-13)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：X14  /  内部移交A/E；D相关关闭证据**不满足**  /  M18 ↔ E/M03；pending-provider-close中dispose后maintenance异常引用E-04，未推断该异步形态workspace泄漏；修后尾部失败不改主结果、释放不遗漏
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-148"></a>
- **D/coverage.md:L148** — [P0-12](#p0-12)、[P0-13](#p0-13)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：X15  /  **不满足**（D资源交接）  /  D Host/Lease/world ↔ E M21.a Handle，M21.b交付/M21.c registry仍分开；E2/E3证明Host返回/旧快照不足当drained，E-04关闭尾部未通过；实generator/worker退出、queued delivery与registry分别共验
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-158"></a>
- **D/coverage.md:L158** — [P0-10](#p0-10)、[P0-13](#p0-13)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：SEP Host/Lease/Registry  /  **不满足**（完整初始化合同）：ME:157–174完整声明/创建前校验缺失；validator/registry局部身份/方法/重复检查及probe拒绝不ready仍有满足证据，不能代表整体；真实环境见下行  /  **不满足**：E2 direct Host迟到返回handle，Lease release正例不覆盖Host全部路径  /  **不满足**：Host不排active handle；E2真实worker返回后有效果  /  **不满足**（完整生命周期）：Host.replace future-leases-only绑定代码成立；完整声明校验及旧/新provider整体cleanup缺口保留，同步throw注入边界单列
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验；[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-159"></a>
- **D/coverage.md:L159** — [P0-28](#p0-28)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：nsjail provider/各session port  /  **满足**（fail-closed代码/已有slice）：平台/rootfs/path/generation/capacity/cgroup依赖校验；完整环境验收另计  /  **证据不足**：stop/fence/cgroup kill已读，E9 LIFE失败但未证明远端同根因；Linux/model/cgroup证据分run  /  **证据不足**：handles/egress/cgroup/transport清理代码及局部Linux正例，完整acceptance仍FAIL，不能继承Host反例为nsjail泄漏  /  **证据不足**：binding/generation/fork/delete/新scope代码已审，真实全部替换/失败rollback/限额联验不足
  - 承接子义：[P0-28](#p0-28)：环境/规范原件与源码-built对应准备；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-160"></a>
- **D/coverage.md:L160** — [P0-07](#p0-07)、[P0-13](#p0-13)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：native world/工具scheduler  /  **满足**（本地策略）：sandbox缺失拒绝，无静默fallback；端口兼容已读，BASE-02测试缺陷另存  /  **不满足**（资源整体）：scheduler finally/drain正例，但E3 draining仍准入；E6取消重复结果交接  /  **不满足**：E3 dispose后新subprocess及fs仍写入；D-WORLD-01  /  **证据不足**：通过bundle/handle注入新scope，旧world关闭缺口已知；无完整所有Port替换验收
  - 承接子义：[P0-07](#p0-07)：toolCallId配对、结果投影与补偿互斥；[P0-13](#p0-13)：执行Host/world/lease停止接纳及资源退出；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-161"></a>
- **D/coverage.md:L161** — [P0-14](#p0-14)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：permission/rules/Gateway等待  /  **满足**：缺answerer/prompt能力fail-closed、注册回滚；历史权限/interaction及E1  /  **不满足**（disconnect）：本地abort/timeout正例，E10死sidecar仍pending且late allow可执行；显式授权，不是越权  /  **满足**（本地bus/hook边界）：Bus.dispose拒绝pending、hook清计时/监听；不能替代完整Gateway E-04  /  **满足**（本地binding）：旧binding回答不消费新request，profile/规则新scope；全连接替换失效仍属disconnect不满足
  - 承接子义：[P0-14](#p0-14)：permission原request/binding失效及一次授权。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-d-coverage-162"></a>
- **D/coverage.md:L162** — [P0-20](#p0-20)、[P0-21](#p0-21)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/D/coverage.md)
  - 原行：tracking/observation/query  /  **不满足**（实例装配/查询scope）：生产共享store注入正例，隐式new TRACK-03；E-20/E-21既有查询范围/完整性反例  /  **不满足**（完整性投影）：incomplete→truncated TRACK-04；sink失败隔离局部成立，不改变业务  /  **证据不足**（D全部scope）：owner负责sink flush/dispose；E-25的child/remote producer释放已有**不满足**反例，默认Gateway不外推  /  **证据不足**：新producer/scope规则已读，真实双来源/更换sink/query路由未全证；不能声称旧memory历史迁移
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。

### E / coverage.md（当前段 L1–L271）

<a id="src-e-coverage-13"></a>
- **E/coverage.md:L13** — [P0-08](#p0-08)、[P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-OWNER 状态、Context/Transcript/Request  /  RC:19–39,168–184  /  不满足：M17未知转确定终态；M21兼容终态覆盖  /  E-01/E-12；M03/A保留终态，M17/E传未知，M21/E保留结果；复验原operation与各投影一致
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-14"></a>
- **E/coverage.md:L14** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-IDENT 身份及观测因果  /  RC:107–157  /  不满足：scope混合、producer提前ended  /  E-19/E-20/E-25；M19/E隔离scope/共享owner水位，领域身份由原owner提供
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-15"></a>
- **E/coverage.md:L15** — [P0-09](#p0-09)、[P0-11](#p0-11)、[P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-FAIL 观测失败与业务隔离  /  RC:158–166  /  不满足：共享bus截断、loss丢失、尾部错误覆盖已知结果  /  E-08/E-10/E-12；分别复验active投影、flush交错、已知终态后失败
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-16"></a>
- **E/coverage.md:L16** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-COMPLETE 提交、结算、交付屏障  /  RC:168–184；LU:13–66  /  不满足：释放遗漏、交付尾部泄漏及provider lease停机死锁  /  E-04/E-11/E-16/E-24；A/M03与E/M21分别确认保存和资源排空
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-17"></a>
- **E/coverage.md:L17** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-UNIT unit阶段/effects/排序  /  LU:77–198  /  不满足：M09 serial取消后仍接纳；其余effects交owner局部满足见M09.b.2  /  E-09/E-22；M02/M03(A)、M07(B)拥有触发，E执行并排空；不用Loop插件行为代替host unit
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-19"></a>
- **E/coverage.md:L19** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-MANIFEST 模块身份、scope、能力、依赖、owner及生命周期声明  /  ME:157–175  /  不满足：已核对的sidecar manifest、CoreModuleBinding和E工厂不构成覆盖每个可替换模块的完整等价记录，缺失必需字段及创建前联合校验  /  见本文件“协调复核：目标与运行行为分开”逐模块记录和MF-01–11；已有HTTP契约/方法门禁保留，不以未联合认证降为证据不足。E装配与各领域owner补齐记录并修后验证
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-20"></a>
- **E/coverage.md:L20** — [P0-08](#p0-08)、[P0-11](#p0-11)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-METHOD 主语义、输入候选、顺序、异常、取消、重试/收据  /  ME:180–193  /  不满足：command重复、serial取消、parallel释放与错误处理反例  /  E-03/E-09/E-14；方法/两端范围见下方卡和MP表；各owner负责幂等/确认，adapter不自设重试
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-21"></a>
- **E/coverage.md:L21** — [P0-08](#p0-08)、[P0-11](#p0-11)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-LIFE 缺失/断连/卸载/替换  /  ME:199–211  /  不满足：四场景多项反例  /  下方28格；E-02/E-04/E-07/E-11/E-14–E-18/E-22–E-26；各声明scope分别复验
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-22"></a>
- **E/coverage.md:L22** — [P0-11](#p0-11)、[P0-12](#p0-12)、[P0-20](#p0-20)、[P0-21](#p0-21)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-UNI 公共机制复用  /  ME:126–141  /  不满足，另有证据不足  /  下方56格逐项；不能由文件同名或局部scope测试推定统一接线
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-23"></a>
- **E/coverage.md:L23** — [P0-20](#p0-20)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-QUERY 实体授权、durability、completeness、cursor及兼容  /  ME:262–273  /  不满足：项目/会话隔离与完整性污染；SDK通用查询/持久分页目标未实现  /  E-19–E-21；SDK entities collection失败为产品surface缺失，非环境skip；E/M19/M20/M21、D/execution projection联合修后复验
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-24"></a>
- **E/coverage.md:L24** — [P0-08](#p0-08)、[P0-09](#p0-09)、[P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-PERSIST 持久事件迁移/重放  /  ME:326–333  /  不满足：重复operation重执行、durable缺序仍completed  /  E-03/E-06；M04/A确认事实，M17/E只重放投递，M21/E读原记录；迁移兼容的全版本证据不足，不宣称已有
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-25"></a>
- **E/coverage.md:L25** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-REBUILD 精确请求来源与重建  /  ME:335–339  /  不满足：跨workspace合并或提前ended仍可重建  /  E-19/E-25；M11/B、M12/C供快照/请求正文，E只读关联；普通correlation不能证明精确请求
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-26"></a>
- **E/coverage.md:L26** — [P0-20](#p0-20)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-HISTORY 实体历史/因果  /  ME:341–347  /  不满足：无project身份、跨session完整性污染  /  E-20/E-21；RuntimeEntityStore:1–100，TraceStore:98–257；持久通用历史另为未实现目标
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-27"></a>
- **E/coverage.md:L27** — [P0-08](#p0-08)、[P0-09](#p0-09)、[P0-21](#p0-21)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-TYPES 类型来源/显式映射/能力与错误闭环  /  ME:622–630  /  不满足：SDK丢scope/gap/unknown，entities导出缺失；自动一致性闭环未实现  /  E-01/E-05/E-06/E-12及EV-ENV；v2 protocol、Gateway types和SDK DTO各有来源，不能混称单一wire；复验schema/validator/handler/SDK语义
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-28"></a>
- **E/coverage.md:L28** — [P0-27](#p0-27)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-A2A 卡片/远端task映射及取消  /  ME:433–451  /  不满足：目标要求的A2A adapter/AgentCard及身份映射等能力未实现；仅当前未启用接口的在途运行行为不适用  /  目标差距GAP-E-A2A保留在issues；ME基线、SubagentProvider/现有composition与SDK/Gateway能力面静态核对，不拿sidecar/MCP替代A2A；详见下方A2A-T/A2A-R分表
  - 承接子义：[P0-27](#p0-27)：A2A目标卡片/task/内容/重试及四场景。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-29"></a>
- **E/coverage.md:L29** — [P0-23](#p0-23)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-WAIT 挂起、答复、消费及恢复  /  ME:454–473  /  不满足：已消费答复ack失败使原Promise悬空  /  E-13四dialog kind及实际工具；Gateway/E保留消费和确认，permission/D保持授权；统一持久等待未实现，不从session resume推导
  - 承接子义：[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-30"></a>
- **E/coverage.md:L30** — [P0-12](#p0-12)、[P0-24](#p0-24)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-SUB Agent组合/父子身份、借用资源、取消和lease  /  ME:475–496  /  不满足：continuable释放遗漏、停机lease顺序  /  E-11/E-16；OneShot三个finally对照只满足已开始路径；A/session与E/handle/provider装配负责两端，M12/C管模型lease内部
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-24](#p0-24)：Agent父子能力/预算/usage及远端组合合同。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-31"></a>
- **E/coverage.md:L31** — [P0-09](#p0-09)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-PROJECT 消息/事件投影、快照边界、最终一致性  /  ME:498–516  /  不满足：live/durable/SDK不一致、缺页伪完整  /  E-05/E-06/E-12；projector:1–652、ActiveTimeline:1–38、SDK client全文已读；媒体全部协议/快照加增量仍证据不足
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-32"></a>
- **E/coverage.md:L32** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-MEM Memory生命周期  /  ME:519–542  /  不满足：E装配同步清理抛错可跳过memory disposer；provider内部不适用E  /  E-14；ProjectMemoryBundle:1–87已读；实际memory provider维护者负责后端，E负责stop/drain调用，不把void capture当持久收据
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-33"></a>
- **E/coverage.md:L33** — [P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-ACT 安装/启用/生效、旧scope绑定与兼容迁移  /  ME:634–650  /  证据不足：局部plugin/MCP generation证明不覆盖目标生效回执及冻结旧插件/旧状态全窗口  /  PluginRegistry/Runtime/ReloadPolicy、ProjectRuntimeRegistry全文已读；B插件实现与E装配分别补版本/迁移/贡献生效范围，现有配置结果不自动升级为CommitReceipt
  - 承接子义：[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-35"></a>
- **E/coverage.md:L35** — [P0-05](#p0-05)、[P0-22](#p0-22)、[P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-EXT 扩展贡献/输入/状态/会话/展示/资源发现  /  EX:24–135  /  证据不足：E已读plugin/session/SDK装配，但非专项所有入口全行为认证  /  EXT/RESOURCE的装配归E与B；IN/STATE/SESSION事实归A、Context归B；UI渲染专项不适用E，SDK结果适用C-PROJECT；冻结插件、分支/恢复版本及资源发现尚缺联合证据
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合；[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-36"></a>
- **E/coverage.md:L36** — [P0-26](#p0-26)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-ACP 外部ACP映射  /  ACP:5–129  /  不满足：目标adapter/stdio入口未实现；不适用现行v2 wire互通声明  /  C主责模型/外部协议，E提供Gateway端；没有标准ACP client证据，不以普通Gateway WS通过代替
  - 承接子义：[P0-26](#p0-26)：ACP十一类目标及对应标准client验证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-37"></a>
- **E/coverage.md:L37** — [P0-29](#p0-29)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-CONFORM 一致性验收/共同场景  /  ME:545–568；RC:203–220  /  不满足：实现存在26项反例；审查记录可完整登记而不等整改  /  本节30检查点/UNI/四场景/X、issues关联表、证据强度表；未具备所有Port实现共同认证，不能声明迁移通过
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-38"></a>
- **E/coverage.md:L38** — [P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-CARDS 模块卡/交互卡/问题状态  /  MR:160–241,288–313  /  证据不足：E卡与26项本地证据可复核，旧AR/coverage/PARALLEL原台账缺失  /  DOC-03保留；当前A/B/C/D职责已从各README核对，只对齐责任，不冒充联合签认/历史去重；补原台账后沿原ID归并
  - 承接子义：[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-39"></a>
- **E/coverage.md:L39** — [P0-09](#p0-09)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-SDK 生命周期、close/abort/result与hosted servers  /  SDK:516–551,591–608,717–724  /  不满足：初始化停止后迟到listener/submit，已知结果被尾错覆盖  /  E-26/E-12；client:968–2025、transport:1–348、hook-server:1–403、mcp-server:1–259；默认/strict、超时/abort/close分别复验
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-40"></a>
- **E/coverage.md:L40** — [P0-28](#p0-28)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：C-SANDBOX 指定sandbox专项规范  /  索引指定但文件missing  /  证据不足：不能以推测规范替代；E只负责lease装配，隔离实现归D  /  EV-ENV记录实际nsjail PASS/cgroup FAIL与缺文件；取得指定规范后核对E lease边，D负责world/权限/cgroup
  - 承接子义：[P0-28](#p0-28)：环境/规范原件与源码-built对应准备。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-50"></a>
- **E/coverage.md:L50** — [P0-27](#p0-27)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：A2A-T1 卡片发现、端点/协议/scope绑定，缺能力拒绝  /  ME:435明确未定位实现；composition/types.ts:1–92、contracts.ts:1–9、registry.ts:1–65没有A2A slot；既有SubagentProvider:1–152只表达内部provider  /  不满足：没有目标adapter/AgentCard能力和绑定确认；由协调者指定A2A领域实现owner，E负责装配/能力边，不擅自扩大C模型职责；实现后验证发现/版本/缺能力拒绝
  - 承接子义：[P0-27](#p0-27)：A2A目标卡片/task/内容/重试及四场景。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-51"></a>
- **E/coverage.md:L51** — [P0-27](#p0-27)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：A2A-T2 本地operation↔远端context/task多对多身份、状态与最近确认  /  同上及Gateway/SDK类型/导出既有全文覆盖；本轮所列范围A2A/AgentCard搜索无结果只作定位旁证  /  不满足：没有该映射实体/状态查询契约；任务owner保留远端事实，E adapter保留关联，复验同context多task/多本地调用
  - 承接子义：[P0-27](#p0-27)：A2A目标卡片/task/内容/重试及四场景。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-52"></a>
- **E/coverage.md:L52** — [P0-27](#p0-27)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：A2A-T3 不改CanonicalMessage、内容/产物来源与增量转换、不支持明确失败  /  现有sidecar/MCP实现不承担A2A内容转换  /  不满足：目标转换器未实现；不把MCP发现或普通Gateway mapper当A2A支持；实现后核对不可变输入/不支持媒体/增量
  - 承接子义：[P0-27](#p0-27)：A2A目标卡片/task/内容/重试及四场景。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-53"></a>
- **E/coverage.md:L53** — [P0-27](#p0-27)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：A2A-T4 单一重试owner、原task查询、取消远端确认及等待状态  /  现有operation ledger/subagent取消不是A2A task协议  /  不满足：目标发送/查询/取消/INPUT_REQUIRED/AUTH_REQUIRED映射未实现；领域owner确认远端状态，E不能把断连/流结束投影成功；实现后故障/重复/等待矩阵复验
  - 承接子义：[P0-27](#p0-27)：A2A目标卡片/task/内容/重试及四场景。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-54"></a>
- **E/coverage.md:L54** — [P0-27](#p0-27)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：A2A-T5 启动/断连/卸载/替换目标处理与两端完成证据  /  无A2A适配器/激活记录或两端资源owner  /  不满足：目标生命周期能力未实现，仍在GAP-E-A2A差距中；实现后stop/drain、本地释放及远端终态分别证明
  - 承接子义：[P0-27](#p0-27)：A2A目标卡片/task/内容/重试及四场景。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-55"></a>
- **E/coverage.md:L55** — [P0-27](#p0-27)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：A2A-R 当前未启用A2A接口的运行中断连/取消/卸载/替换结果  /  当前未绑定A2A端点，无活跃A2A task或adapter资源实例可审  /  不适用：仅此运行实例命题；不声称未实现能力已有拒绝响应/无重复副作用等行为保证，不抵消T1–T5不满足
  - 承接子义：[P0-27](#p0-27)：A2A目标卡片/task/内容/重试及四场景。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-61"></a>
- **E/coverage.md:L61** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M09 lifecycle provider/executors  /  AgentSessionRuntimeBundle:154–185选择scope/dependency lifecycle；SessionInteractionBundle:145–191创建三runtime；hostLifecycleRuntime:1–88映射；dispatcher:29–34,234–241记录  /  不满足：装配选择与host方法存在，但缺该选中模块contract/implementation/scope策略、requires/能力类别的完整等价记录及创建前校验；已有维护卡描述owner不能补造缺失校验
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-62"></a>
- **E/coverage.md:L62** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M17 transport/dispatcher  /  DeploymentProfile:14–25,44–133记录连接选项和外部binding implementationId；dispatcher:29–34,234–241,437–482记录tools/permissionContext/hostModules/interaction；composition/types:20–79  /  不满足：局部身份/方法门禁存在；默认profile无完整领域记录，所有入口未覆盖requires图、owner冲突、生命周期/观测能力声明和创建前验证。不要把wire v2/moduleId握手当全部manifest
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-63"></a>
- **E/coverage.md:L63** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M19 observation/sink/store  /  TraceStore:85–96直接选择Jsonl sink或undefined并new RuntimeObservation；createLocalGateway:591 new RuntimeEntityStore；RuntimeObservation:67–173；EntityTracking:1–100  /  不满足：scope/producer与类参数并不声明选中sink/store的contract/implementation、依赖版本/生命周期能力；无完整等价记录及相应校验。E-20/E-25另证实际scope/owner差距
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-64"></a>
- **E/coverage.md:L64** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M20 query source/CLI  /  traceCli:1–25读取config后query；TraceStore:98–305选择trace/invocation来源  /  不满足：一次查询可无长期dispose，但所选可替换数据源的契约/实现/查询能力、版本和scope约束记录未齐；“一次命令”只使长期service卸载不适用，不免除数据源装配声明
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-65"></a>
- **E/coverage.md:L65** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.a session/Handle  /  createAgentSession:26–66,113–245接受factory/依赖并compose/new；AgentSessionRuntimeBundle:54–107,154–185登记owned flags和Port选择  /  不满足：参数/owned flags确有等价信息，但不能表达每实现完整contract、requires/能力类别与创建前重复owner/环校验；E-11另证实际回滚/释放不满足
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-66"></a>
- **E/coverage.md:L66** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.b Gateway/project资源及安全provider边  /  ProjectRuntimeResourcesBundle:1–440、ProjectExecutionWorldBundle:1–134；SessionExecutionProvider:39–86有providerId/contractVersion/readiness；ProjectRuntimeRegistry全文  /  不满足：保留已有provider契约/probe事实，E装配记录仍无完整safetyCapabilities/alternatives、依赖图/owner状态等声明与校验；D负责隔离实现行为，不能用D环境缺证降级E声明缺失
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-67"></a>
- **E/coverage.md:L67** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.c Registry/SDK  /  RunRegistry:1–310、SDK client:1–4019/transport:1–348及types/index全文；Gateway factory装配已读  /  不满足：run schema/SDK wire和外部projection卡存在，未形成该替换边完整领域/实现/能力/依赖/生命周期/观测装配记录及创建前校验；已有E-05/06/12/26反例另保留
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-77"></a>
- **E/coverage.md:L77** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MF-01 moduleId（ME:163）  /  dispatcher:29–34,234–241；composition/types.ts:20–79；TraceStore:85–96  /  不满足：sidecar清单/NativeModuleBinding及M19/M20选中记录没有各模块稳定领域moduleId，外部slot和expectedModuleId不能补齐全部E模块；E与各owner补实际记录
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-78"></a>
- **E/coverage.md:L78** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MF-02 contract/version（ME:164）  /  composition/contracts.ts:1–9、registry.ts:32–64、types.ts:20–79；dispatcher:29–34  /  不满足：外部slot确有带/v1领域contract、D执行provider也有contractVersion；但M09/M19/M20/M21替换边无对应完整领域契约记录，wire v2不能填补。E按模块记录版本并校验，不能称所有契约版本都不存在
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-79"></a>
- **E/coverage.md:L79** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MF-03 implementationId（ME:165）  /  composition/types.ts:39–77；DeploymentProfile:104–133；TraceStore:85–96；createAgentSession:113–125  /  不满足：外部binding已声明implementationId，但默认profile/注入lifecycle、sink/query和Handle工厂没有等价选中实现记录；存在部分实现ID不满足每模块要求。E补选中记录，领域owner核对只用于装配/观测
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-80"></a>
- **E/coverage.md:L80** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MF-04 scope/instancePolicy（ME:166）  /  AgentRuntimeScope:1–357、ProjectSessionRuntimeBundle:1–891、EntityTracking:1–100  /  不满足：E-20项目实体共享store不保留scope；E需统一scope与查询路由，修后双项目同session验证
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-81"></a>
- **E/coverage.md:L81** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MF-05 provides/requires无环（ME:167）  /  dispatcher:29–34,437–482；composition/registry.ts:32–64、runtimePorts.ts:81–121；createAgentSession:113–125  /  不满足：现有method清单/requiredMethods没有模块依赖边/能力版本/环/重复owner的完整记录；选中工厂直接compose，缺ME要求的创建前依赖图校验。E/B/C/D补领域声明，E装配器校验并回滚
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-82"></a>
- **E/coverage.md:L82** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MF-06 required/optional（ME:168）  /  registry.ts:47–64；HttpModuleClient.ts:71–95；dispatcher:437–482；AgentSessionRuntimeBundle:154–185  /  不满足：必需method核对确实存在，但未声明每E模块required/optional能力类别及缺失默认；可选lifecycle/context直接选择不能替代声明。E补分类/缺失处理并创建前校验，保留原方法门禁
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-83"></a>
- **E/coverage.md:L83** — [P0-10](#p0-10)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MF-07 safety/alternatives（ME:169）  /  SessionExecutionProvider.ts:39–86；ProjectExecutionWorldBundle:1–134；composition/types.ts:20–79/registry.ts:32–64  /  不满足：provider readiness有capabilities，但E装配记录未表达safetyCapabilities/alternatives及其创建前核对；不能用“未见native fallback”认证声明要求。D隔离运行安全仍按原专项结论，E/D补声明并验证拒绝/替代边界
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-84"></a>
- **E/coverage.md:L84** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MF-08 owner/state（ME:170）  /  TraceStore:1–305、EntityTracking:1–100、RunRegistry:1–310  /  不满足：E-19/E-20/E-21的scope/完整性来源不一致；E原owner/副本/投影分别登记并复验
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-85"></a>
- **E/coverage.md:L85** — [P0-08](#p0-08)、[P0-11](#p0-11)、[P0-12](#p0-12)、[P0-16](#p0-16)、[P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MF-09 lifecycle（ME:171）  /  createAgentSession:1–245、资源包/SDK全文  /  不满足：E-11/E-14–E-18/E-22–E-26；显式stop/drain/rollback后再报disposed，原责任/复验见issues
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-16](#p0-16)：逐发送attempt身份/审计终态与模型stream释放；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-86"></a>
- **E/coverage.md:L86** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MF-10 observation（ME:172）  /  RuntimeObservation:1–173、TraceStore:1–305、EntityTracking:1–100  /  不满足：E-10/E-20/E-25；补producer/scope/gap可查询范围，不能以“使用同类sink”代完整接入
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-87"></a>
- **E/coverage.md:L87** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MF-11 创建前校验/回滚/host绑定不可覆盖（ME:174）  /  hostLifecycleRuntime:64–80、dispatcher:437–648、factory/resources全文  /  不满足：host身份映射局部满足，但E-11/E-15/E-17回滚反例；E装配/A storage/D execution边共同验证无半成品
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-88"></a>
- **E/coverage.md:L88** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：CM-01 command（ME:184）  /  server:210–448/moduleRuntime:22–118  /  不满足：E-03同operation重执行；幂等/收据由原owner，E不得另重试
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-89"></a>
- **E/coverage.md:L89** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：CM-02 query（ME:185）  /  TraceStore:98–305、traceCli:1–25  /  满足：所读查询只读，不补写；不保证scope/完整性正确，分别E-19/E-21不满足
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-90"></a>
- **E/coverage.md:L90** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：CM-03 observation（ME:186）  /  RuntimeObservation/Buffer、TraceStore全文  /  不满足：E-10新增loss记录丢失/E-25结束水位；普通sink异常隔离局部满足不能覆盖
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-91"></a>
- **E/coverage.md:L91** — [P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：CM-04 event持久/volatile区分（ME:187）  /  hostAgentEventBridge:1–61、SessionOperationLedger:1–389、RunRegistry:1–310  /  不满足：E-12兼容事件覆盖业务终态；E需保留事件来源/确认范围，A业务事实不由volatile事件替代
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-93"></a>
- **E/coverage.md:L93** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：CM-06 serial（ME:189）  /  HookRuntime:130–227  /  不满足：E-09/E-22；E等待已启动项并停止后续接纳
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-94"></a>
- **E/coverage.md:L94** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：CM-07 parallel（ME:190）  /  ProjectRuntimeResourcesBundle:1–440 dispose  /  不满足：E-14求值sync throw使后续释放未启动；E须收集同步/异步失败并等待启动项
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-95"></a>
- **E/coverage.md:L95** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：CM-08 bail（ME:191）  /  HookRuntime:130–209,283–335 matcher/outcome；lifecycleDispatch:1–69  /  证据不足：block映射已读，不等所有决定性结果后的短路/取消组合有证明；E与A/B调用方补决定结果/后续次数对照
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-96"></a>
- **E/coverage.md:L96** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：CM-09 方法声明与默认（ME:193）  /  protocol、host ports、dispatcher全文，方法表ME:239–260  /  证据不足：参数/返回/门禁有实现，所有方法主语义/写权限/重试/收据声明未完整逐方法认证；E与各Port owner补目录，不隐式假定可重试
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-97"></a>
- **E/coverage.md:L97** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：LU-01 身份/清单唯一（LU:77–101）  /  lifecycleUnits:1–56、HostTurnUnitRuntime:1–86、ordering:1–22  /  满足：限定host unit描述/调用identity，清单不是执行证明；Loop展开与实例状态归B，M09全scope一次另证据不足
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-100"></a>
- **E/coverage.md:L100** — [P0-08](#p0-08)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：LU-04 awaited取消/提交/宿主结算（LU:154–170）  /  TurnRunner:1–961、HostTurnUnitRuntime:1–86、AgentHandle:1–446  /  不满足：E-01/E-11；typed unknown分支局部正确不足覆盖普通error/factory释放；A/E共同复验
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-101"></a>
- **E/coverage.md:L101** — [P0-11](#p0-11)、[P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：LU-05 observation/时钟/配对/查询边界（LU:171–198）  /  RuntimeObservation:1–173、HookExecutionEventBus:1–99、sidecar observer:1–37  /  不满足：E-08/E-25诊断/结束不完整；不要求崩溃/主动退订后保证全配对；unit事件不当持久事实
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-102"></a>
- **E/coverage.md:L102** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：RC-RECEIPT 明确entry而非snapshot/void（RC:178–184）  /  dispatcher:292–419、hostTurnCallbacks:1–130、HostSteerCommit:1–58；93项局部批次  /  证据不足：所审新端收据验证/legacy确认分支有证据，所有旧端/全部owner同写未联合认证；A持久owner提供，E序列化保留，不造entryId
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-103"></a>
- **E/coverage.md:L103** — [P0-09](#p0-09)、[P0-20](#p0-20)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：Q-AUTH host project/session授权（ME:267–268）  /  EntityTracking:1–100、Gateway query/SDK映射全文  /  不满足：E-19/E-20/E-05；E缺scope时不得混合，显式host授权才跨域
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-104"></a>
- **E/coverage.md:L104** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：Q-DUR durability/重启能力（ME:268–272）  /  EntityTracking query，ME明确process_local；SDK entities文件缺失  /  不满足：通用持久查询目标未实现；当前memory不得声称重启恢复，E实现后与D源验证
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-105"></a>
- **E/coverage.md:L105** — [P0-09](#p0-09)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：Q-PAGE cursor/limit/重读去重（ME:269–270）  /  EntityTracking:1–100，无generic cursor；SDK durable reader:794–817  /  不满足：通用目标未实现且E-06重复/缺页；E统一能力声明与消费端，不将run seq分页冒充generic cursor
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-106"></a>
- **E/coverage.md:L106** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：Q-REDACT 默认脱敏（ME:270–271）  /  query与Gateway/SDK类型/mapper全文读取记录  /  证据不足：没有通用SDK实体surface及全字段脱敏结果矩阵；E需对宿主路径/token/错误字段逐项认证，不能用“无业务写入”推脱敏通过
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-107"></a>
- **E/coverage.md:L107** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：Q-COMPAT compatibility reasons/不改owner（ME:271–273）  /  execution tracking:1–108、Gateway execution_entities与EntityTracking全文  /  不满足：E-21 reasons跨session污染；D兼容源和E查询端共同核对缺口，不一律truncated
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-108"></a>
- **E/coverage.md:L108** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：P-VERSION 迁移链/原历史/未来格式（ME:328）  /  M04 writer归A；E读取RunRegistry:1–310、SDK session-store:1–602  /  证据不足：全相邻版本/失败重开未获认证；A持久事实与E投影版本分别供冻结样例，query不得自动修写
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-109"></a>
- **E/coverage.md:L109** — [P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：P-PROJECTION 定义/来源/水位/缓存失效（ME:329）  /  TraceStore/RunRegistry/projector:1–652；E-06/E-12  /  不满足：已有reader缺序/最终投影不一致；E持久投影修后按同源重建，不能反写Transcript
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-110"></a>
- **E/coverage.md:L110** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：P-FORK 导出边界/新身份/不复制lease（ME:330–331）  /  SDK fork/restore、InProcessGateway/CreateLocalGateway全文；A/M04源、B/Context  /  证据不足：列出已有fork不等所有历史/插件/checkpoint组合恢复；A固定原历史，E报告恢复程度，外部效果不重放
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-111"></a>
- **E/coverage.md:L111** — [P0-19](#p0-19)、[P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：R-CONTENT 快照/变更/实际请求与敏感信息（ME:335–339）  /  TraceStore:98–257、invocation读取；B/M11/C/M12提供请求来源  /  不满足：E-19/E-25假完整；另全provider正文精确复现/权限脱敏证据不足，由B/C来源与E查询共同补证
  - 承接子义：[P0-19](#p0-19)：canonical到实际请求来源、media/profile与重建缺口；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-112"></a>
- **E/coverage.md:L112** — [P0-20](#p0-20)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：H-ENTITY 事件/实体双身份与因果查询（ME:341–347）  /  EntityTracking:1–100，RuntimeObservation:1–173  /  不满足：E-20/E-21；通用durable/cursor目标缺失，不能拿execution特例冒充全实体历史
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-113"></a>
- **E/coverage.md:L113** — [P0-23](#p0-23)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：W-IDENT wait身份/类型/代次/确认等级（ME:458）  /  GatewayUserDialogChannel:1–264、Store:1–92、Journal:1–131  /  证据不足：现有dialog四kind/lease不等统一可序列化等待；E对parent/operation/恢复能力字段分别认证，permission owner归D
  - 承接子义：[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-114"></a>
- **E/coverage.md:L114** — [P0-23](#p0-23)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：W-ONCE 接受/消费/取消唯一裁决（ME:460）  /  dialog bus:1–252及正式工具E-13  /  不满足：消费后ack失败悬空，重复答复无法交付；E保持已确认事实并完成原owner结算
  - 承接子义：[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-115"></a>
- **E/coverage.md:L115** — [P0-23](#p0-23)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：W-RESTORE 重启声明/不复活Promise（ME:462–473）  /  File/HTTP dialog store:1–494/575；SDK恢复边界  /  证据不足：durable记录不是active turn恢复；不支持时须明确范围，E与A/D补重启能力/不可恢复响应；不把unknown变成再次用户执行
  - 承接子义：[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-116"></a>
- **E/coverage.md:L116** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：S-STATE 子owner/借用与副本（ME:479–481）  /  SubagentContinuationManager:1–762、SubagentSessionHost:1–289、SubAgentSession:1–457  /  不满足：E-11资源借用/释放树遗漏；one-shot已开始三态局部满足；A Session与E装配分别复验，模型wire不含callback/signal
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-117"></a>
- **E/coverage.md:L117** — [P0-12](#p0-12)、[P0-24](#p0-24)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：S-CANCEL 并发子项排空/lease（ME:483–494）  /  OneShotSubagentPort:1–545、ProviderRegistry:1–473、BackgroundRuntime:1–122  /  不满足：E-16先等provider再取消child；结果和usage不重复的全组合另由C/A与E补证
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-24](#p0-24)：Agent父子能力/预算/usage及远端组合合同。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-118"></a>
- **E/coverage.md:L118** — [P0-24](#p0-24)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：S-CAP 能力与最小合同（ME:481,496）  /  SubagentProvider:1–152/descriptor/composition全文  /  证据不足：本地/sidecar/远程/workflow全部实现不共享同一已认证集合；E按capabilities明确不支持，远程组合不冒充现有能力
  - 承接子义：[P0-24](#p0-24)：Agent父子能力/预算/usage及远端组合合同。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-119"></a>
- **E/coverage.md:L119** — [P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：V-ROLE assembler/projector/session projection（ME:502）  /  GatewayAgentEventProjector:1–652、SDK session-store:1–602  /  满足：限定已读mapper不接管Transcript写入，SDK mirror来源是Gateway；完整最终一致性另不满足
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-120"></a>
- **E/coverage.md:L120** — [P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：V-ORDER stream/block身份及缺口（ME:504）  /  ActiveTimeline:1–38、Gateway replay:1–136、SDK client/transport全文  /  不满足：E-06缺序/重叠静默消费；全部block结束后增量组合另证据不足；E按身份报告冲突而非文本拼接
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-121"></a>
- **E/coverage.md:L121** — [P0-09](#p0-09)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：V-SNAPSHOT 快照边界/重连/终态/媒体（ME:506–516）  /  InProcessGateway/SDK/projector全文；真实WS/FileRegistry反例  /  不满足：E-05/E-06/E-12；快照+增量和媒体不可访问全矩阵证据不足，E供公开协议边界、A供原消息
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-123"></a>
- **E/coverage.md:L123** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MEM-CONFIRM capture建议性/关闭（ME:527–542）  /  GatewayRuntimeRefreshBundle:1–160、ProjectRuntimeResourcesBundle:1–440  /  不满足：E-04尾错/E-14跳过释放；void capture不证明持久化，E需独立报告已提交结果与建议性任务失败
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-124"></a>
- **E/coverage.md:L124** — [P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：ACT-VERSION 可选/废弃窗口/冻结旧插件（ME:636–638）  /  插件registry/runtime/reload、SDK compat:1–24已读  /  证据不足：没有两minor窗口/每进程一次告警/冻结版本恢复联合证据；B插件与E发现/装配端补版本样例；不追认历史v1→v2兼容
  - 承接子义：[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-125"></a>
- **E/coverage.md:L125** — [P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：ACT-RECEIPT 五阶段与生效范围（ME:647–650）  /  ProjectRuntimeRegistry/CreateLocalGateway/SessionMcpRuntimeBundle全文  /  证据不足：现有reload结果不证明全部generation/延期贡献/restartRequired/仍绑定scope回执；E补实际绑定查询，B/C/D声明更新边界
  - 承接子义：[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-126"></a>
- **E/coverage.md:L126** — [P0-11](#p0-11)、[P0-12](#p0-12)、[P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：EXT-01–05（EX:24–38）  /  PluginRegistry/runtime、SessionInteractionBundle、default factory全文  /  不满足：EXT-03/05的E回滚/排空E-08/E-11/E-14；EXT-01/02/04全部外部发现/重名/远端缺能力组合证据不足，E/B共同补冻结样例
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-127"></a>
- **E/coverage.md:L127** — [P0-05](#p0-05)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：IN-01–06（EX:40–58）  /  SteerMailbox:1–200、HostSteerCommit:1–58、SDK/Session/TurnRunner全文  /  证据不足：E端MP-6有限满足，不认证follow-up/重连查询/全取消恢复；A/M01/M02与B/M10负责队列/应用，E只路由且不把ACK当应用
  - 承接子义：[P0-05](#p0-05)：输入项消费、applied确认及原item交付查询；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-128"></a>
- **E/coverage.md:L128** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：STATE-01–05（EX:60–78）  /  default factory/seed-state projection/SDK恢复全文  /  证据不足：可序列化快照类型不是版本迁移/历史fork匹配证明；B插件状态/A writer与E装配补旧scope late写隔离/失败不发布恢复成功
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-129"></a>
- **E/coverage.md:L129** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SESSION-01–05（EX:80–96）  /  SDK fork/restore、Gateway、ProjectSessionFactory全文  /  证据不足：源历史/checkpoint/插件组合恢复缺联合证据；E返回独立恢复范围，A源事实/B Context/D文件世界负责对应状态
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-130"></a>
- **E/coverage.md:L130** — [P0-09](#p0-09)、[P0-23](#p0-23)、[P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：UI-01–05（EX:98–114）  /  SDK四renderer全文已读、dialog/Gateway投影  /  不满足：E-12 UI/SDK结果尾错及E-13等待确认；UI-01/02/03/04各模式降级/未知renderer/重连全行为证据不足；通用renderer注册未实现，不由E虚报
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复；[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-131"></a>
- **E/coverage.md:L131** — [P0-25](#p0-25)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：RESOURCE-01–05（EX:116–135）  /  loader贡献由B、E default factory/DeploymentProfile/PluginReloadPolicy全文  /  证据不足：项目覆盖/空过滤/相对路径/远端版本/全旧run引用释放无统一矩阵；E/B按有效清单及source版本补证，不发送源码补远端安装
  - 承接子义：[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-135"></a>
- **E/coverage.md:L135** — [P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK职责/冻结ownership（SDK:38–61,340–373）  /  client:1–4019、session-store:1–602、transport:1–348  /  不满足：E-12/E-06客户端投影可覆盖结果/伪完整；E只保留服务端权威，不在SDK推断原操作终态
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-136"></a>
- **E/coverage.md:L136** — [P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK结果/错误/恢复hint（SDK:454–479）  /  client normalizers:130–719、Query:968–2025  /  不满足：E-01/E-12及尾错丢unknown recovery；E按原code/cause/identity保留分类，原事实owner核对状态
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-137"></a>
- **E/coverage.md:L137** — [P0-09](#p0-09)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK分层/非法身份/seq/未知event（SDK:481–513）  /  transport/client/gateway-protocol/types全文；transport121/121原批次  /  不满足：E-06 reader忽略gap/seq；未知可选事件兼容局部通过不覆盖未知终态，全部扩展字段透传矩阵证据不足；E维护显式映射
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-138"></a>
- **E/coverage.md:L138** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK连接/幂等close/握手/并发（SDK:517–551）  /  transport:1–348、client初始化/Query:968–2025，EV-E26  /  不满足：timeout/close后迟到listener/submit；E待await后重新核对事务状态，取消不等服务端已停止
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-139"></a>
- **E/coverage.md:L139** — [P0-14](#p0-14)、[P0-23](#p0-23)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK权限/elicitation（SDK:554–578）  /  canUseTool/permission控制及SDK renderer、Gateway bus/channel全文；35/35等局部批次  /  证据不足：局部fail-closed/decision绑定有证据，所有headless/mode/ask/timeout组合未联合认证；E转发、D/M15裁决policy。E-13等待消费反例另不满足，不能由renderer成功覆盖
  - 承接子义：[P0-14](#p0-14)：permission原request/binding失效及一次授权；[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-140"></a>
- **E/coverage.md:L140** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK tool/MCP行为API及endpoint（SDK:580–617）  /  mcp-server:1–259、embedded:1–604、client自定义tool/MCP facade全文；32/32与12/12原批次  /  不满足：E-26 non-strict close晚MCP endpoint可调用；正常真实localhost MCP可达局部满足；E管理endpoint，D/M14/M15保留执行/权限，不序列化function
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-141"></a>
- **E/coverage.md:L141** — [P0-09](#p0-09)、[P0-12](#p0-12)、[P0-21](#p0-21)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK类型/export与fake transport（SDK:620–644）  /  sdk types:1–1697、index:1–48；源码测试原记录  /  不满足：entities source/export缺失、E-06/E-26反例；完整自动typecheck/source-built一致性仍证据不足；E提供公开包验证，不修改原断言
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-142"></a>
- **E/coverage.md:L142** — [P0-09](#p0-09)、[P0-12](#p0-12)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK真实Gateway10场景（SDK:645–660）  /  已有packed/local Gateway正常文本、embedded/MCP/hook；WS/stdio/FileRegistry负例  /  不满足：E-05/E-06/E-12/E-26；真实Gateway不等真实provider，缺全十场景共同输入工件；E与A/B/C/D对应owner共同复验
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-143"></a>
- **E/coverage.md:L143** — [P0-29](#p0-29)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK新旧版本矩阵（SDK:662–670）  /  compat:1–24、protocol/transport全文  /  证据不足：当前版本局部不能认证上一受支持SDK/Gateway双向组合；E冻结旧包/peer并保留协商拒绝证据
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-144"></a>
- **E/coverage.md:L144** — [P0-29](#p0-29)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK PR边界/parity（SDK:672–708）  /  本次只写E四文档；没有SDK实现改动  /  不适用本次文档审查的变更前后parity/受限适配注入审批；实现整体parity证据不足，历史套件不替代未来修复的同输入比较
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-145"></a>
- **E/coverage.md:L145** — [P0-12](#p0-12)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK query/Options/动态控制（SDK:715–718）  /  client:968–2025,2731–3888、types全文；control42项原批次  /  不满足：E-26初始化停止后继续；不支持字段/各控制所有capability组合另证据不足，E不能静默接受目标能力
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-146"></a>
- **E/coverage.md:L146** — [P0-11](#p0-11)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK tool()/MCP/hook验收（SDK:719–722）  /  mcp-server/hook-server全文及SessionInteractionBundle/projection  /  不满足：E-08/E-26；schema/发现/调用正常局部不证明close/取消/旧scope释放；E/B/D按注册/解释/执行各负责
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-147"></a>
- **E/coverage.md:L147** — [P0-22](#p0-22)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK session helpers（SDK:721,公开矩阵session helpers行）  /  client session facade:2731–3220及Gateway/Router全文  /  证据不足：list/fork/resume路径存在，恢复范围/全状态/文件世界独立程度未联合证明；A事实/B Context/D checkpoint/E DTO分别报告，close不得当delete
  - 承接子义：[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-148"></a>
- **E/coverage.md:L148** — [P0-14](#p0-14)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK permissions（SDK:723）  /  canUseTool/Gateway permission/channel/renderer全文及既有局部批次  /  证据不足：SDK:554–578行的局部fail-closed证据不覆盖所有allow/deny/ask、取消/超时/重复回调；E维护回调与原request关联，D保留最终policy
  - 承接子义：[P0-14](#p0-14)：permission原request/binding失效及一次授权。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-149"></a>
- **E/coverage.md:L149** — [P0-09](#p0-09)、[P0-12](#p0-12)、[P0-17](#p0-17)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK result/usage/errors与新增扩展（SDK:724–725）  /  client resource/result/types全文；EV-E05/E06/E12/E26  /  不满足：现有终态/gap反例；usage费用归C，不以SDK空统计推无消费；新增entities目标未实现
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-17](#p0-17)：逐attempt用量结算、校准、取消聚合和统计持久迁移；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-150"></a>
- **E/coverage.md:L150** — [P0-29](#p0-29)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK打包黑盒/完成门槛（SDK:737–793,936–947）  /  packed SDK已有局部黑盒，当前完整pack/typecheck/全部场景未重跑；未构建dist  /  不满足：实现已存在明确失败；完整包外fixture/parity/版本组合证据不足；这些是产品交付门槛，不是要求本组为文档更改重建共享产物
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-151"></a>
- **E/coverage.md:L151** — [P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK文档/示例/版本/发布（SDK:794–929）  /  index/compat/types/client公共入口全文，现有文档原阅读记录  /  证据不足：未审核每份外部示例/冻结版本/实际consumer发布工件；发布操作不适用本次只读审查。E提供公开映射，发布维护者另行验证包/文档一致，不将代码存在等同稳定发布
  - 承接子义：[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-166"></a>
- **E/coverage.md:L166** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M09.a.2（194）invocation身份/一次  /  同上；src/extension/hooks/execution/HookRuntime.ts:116–209  /  证据不足：组合dispatch=1，不足证明全scope/真实丢回复不双触发  /  A/M02/M03、B/M07触发，E/M09执行；补全触发入口/同名不同scope及丢回复次数
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-167"></a>
- **E/coverage.md:L167** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M09.b.1（195）block/throw/取消  /  HookRuntime.ts:130–227,250–274；src/lifecycle/runtime/LifecycleRuntime.ts:1–89  /  不满足：[EV-E09/E22](../architecture/runtime-review-20261016/E/evidence.md#ev-e09)取消后仍启动后续项/在途async注册遇disposed  /  E修serial admission/drain；调用方保持原错误优先级后联合复验
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-169"></a>
- **E/coverage.md:L169** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M09.c.1（196）原outcome  /  src/extension/hooks/events/HookExecutionEventBus.ts:1–99；HookRuntime.ts:116–335  /  满足：subscriber异常隔离，E-08 active投影丢失时主业务仍返回原outcome  /  只判observer不覆盖业务；取消执行语义不满足见b.1
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-170"></a>
- **E/coverage.md:L170** — [P0-11](#p0-11)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M09.c.2（196）诊断接M19  /  同bus；src/cli/SessionInteractionBundle.ts:145–191,286–315  /  不满足：[EV-E08](../architecture/runtime-review-20261016/E/evidence.md#ev-e08)共享bus被子runtime关闭；全统一追踪另证据不足  /  E composition拥有共享bus；子effect卸载及主hook尾部复验
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-174"></a>
- **E/coverage.md:L174** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M17.b.2（347）重连投递去重  /  agentLoopSidecarServer.ts:210–448；transport/moduleRuntime.ts:22–118,140–399  /  不满足：[EV-E03](../architecture/runtime-review-20261016/E/evidence.md#ev-e03)实际TCP相同operation可执行两次  /  E admission依据旧状态重放/拒绝；C/D业务owner核对副作用；覆盖terminal/unknown/过期
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-175"></a>
- **E/coverage.md:L175** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M17.c.1（348）向原owner核对  /  agentLoopSidecarClient.ts:610–736；transport/sessionOperationLedger.ts:1–389  /  证据不足：status/ledger/reconcile入口存在，但无通用业务事实协调成功证明  /  E保留原operation，A/B/C/D按事实owner查询；不自动重execute；已知普通错误分类见c.2
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-176"></a>
- **E/coverage.md:L176** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M17.c.2（348）失败/unknown传递  /  agentLoopSidecarClient.ts:610–736；turn/TurnRunner.ts:320–341,584–607  /  不满足：[EV-E01](../architecture/runtime-review-20261016/E/evidence.md#ev-e01)8/8原断言失败，unknown转确定error  /  E传typed unknown、A/M03不造终态；真实transport部分成功/恢复后共同复验
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-177"></a>
- **E/coverage.md:L177** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M19.a.1（384）correlation  /  runtime/observation/RuntimeObservation.ts:1–173；src/sandbox/SessionExecutionTracking.ts:1–108  /  不满足：[EV-E20](../architecture/runtime-review-20261016/E/evidence.md#ev-e20)generic实体丢project/workspace；局部显式correlation通过不能覆盖  /  E定义/传递scope，D execution源提供真实身份；跨project同session查询复验
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-178"></a>
- **E/coverage.md:L178** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M19.a.2（384）producer/span  /  RuntimeObservation.ts:67–173 retain/release/child/remote  /  不满足：[EV-E25](../architecture/runtime-review-20261016/E/evidence.md#ev-e25)共享producer序号但owner计数分裂、提前ended  /  E共享owner屏障；复验child/remote与同对象control、delivery尾部
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-180"></a>
- **E/coverage.md:L180** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M19.b.2（385）落盘/gap  /  runtime/observation/TraceStore.ts:23–59 flush  /  不满足：[EV-E10](../architecture/runtime-review-20261016/E/evidence.md#ev-e10)await期间新增loss被clear  /  E sink分离本批/新批loss；真实文件交错、末尾水位、故障后重查
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-181"></a>
- **E/coverage.md:L181** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M19.c.1（386）去重/seq/end  /  TraceStore.ts:98–257；EntityTracking.ts:1–100  /  不满足：[EV-E25/E21](../architecture/runtime-review-20261016/E/evidence.md#ev-e25)提前end与非scope完整性依据  /  E统一scope水位；重复/乱序/多owner及独立session对照
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-182"></a>
- **E/coverage.md:L182** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M19.c.2（386）完整性依据  /  TraceStore.ts:98–257；EntityTracking.ts query  /  不满足：[EV-E19–E21](../architecture/runtime-review-20261016/E/evidence.md#ev-e19)混scope且错误complete/污染incomplete  /  E返回真实scope reasons，M20/SDK不重算成完整
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-183"></a>
- **E/coverage.md:L183** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M20.a.1（403）范围/能力/权限  /  src/cli/traceCli.ts:1–25；TraceStore.ts:98–257  /  不满足：[EV-E19](../architecture/runtime-review-20261016/E/evidence.md#ev-e19)省略workspace仍聚合完整记录  /  E在入口/查询明确唯一scope；非法参数负例只证明解析，不证明隔离
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-185"></a>
- **E/coverage.md:L185** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M20.b.1（404）身份关联  /  TraceStore.ts:98–257 selection/join  /  不满足：[EV-E19](../architecture/runtime-review-20261016/E/evidence.md#ev-e19)跨workspace相同ID合并  /  E索引包含scope，B/C提供原Context/request引用；同ID双workspace复验
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-186"></a>
- **E/coverage.md:L186** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M20.b.2（404）missing/gap  /  TraceStore.ts:98–257 reasons  /  不满足：[EV-E10/E21](../architecture/runtime-review-20261016/E/evidence.md#ev-e10)新增loss遗漏/无关store故障污染；多个文件读错负例仍保留  /  E保证收集与消费scope一致；不能只凭若干fail-closed测试通过
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-187"></a>
- **E/coverage.md:L187** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M20.c.1（405）可重建  /  TraceStore.ts:98–257 reconstructable  /  不满足：[EV-E19/E25](../architecture/runtime-review-20261016/E/evidence.md#ev-e25)混scope/提前ended仍true  /  E与B/M11、C/M12核对精确内容/来源；fixture provider日志不等真实provider全路径
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-189"></a>
- **E/coverage.md:L189** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.a.1（422）实际generator退出  /  scope/AgentHandle.ts:244–372；src/agent/session/createAgentSession.ts:192–245  /  不满足：[EV-E11](../architecture/runtime-review-20261016/E/evidence.md#ev-e11)handle释放未接Session/Loop/title owner  /  E handle装配、A Session/TurnRunner共同闭合；真实factory关闭/rollback/替换复验
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-190"></a>
- **E/coverage.md:L190** — [P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.a.2（422）release/idle  /  AgentHandle.ts:300–372；src/gateway/SessionRouter.ts:327–369,421–452  /  不满足：[EV-E11](../architecture/runtime-review-20261016/E/evidence.md#ev-e11)scope disposed不证明后台任务/Loop/writer已释放  /  区分activeRuns清空与资源树排空；父子continuable及one-shot分别复验
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-191"></a>
- **E/coverage.md:L191** — [P0-09](#p0-09)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.b.1（423）host final/queue  /  src/gateway/client/InProcessGateway.ts:1785–1796；GatewayTurnCompletionFence.ts:1–47  /  不满足：[EV-E04/E12](../architecture/runtime-review-20261016/E/evidence.md#ev-e04)post-turn throw跳过释放/已知final被尾错覆盖  /  E队列/SDK保留业务终态，A确认原提交；callback sync/async分别复验
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-192"></a>
- **E/coverage.md:L192** — [P0-12](#p0-12)、[P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.b.2（423）drained/detached  /  InProcessGateway.ts:1–3601 finally；AgentHandle.ts:244–372  /  不满足：[EV-E04/E25](../architecture/runtime-review-20261016/E/evidence.md#ev-e25)释放未达/producer先于外层delivery结束  /  E分别确认pump/producer/lease，不以terminal帧代drained；真实非合作取消证据不足保留
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-193"></a>
- **E/coverage.md:L193** — [P0-09](#p0-09)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.c.1（424）events/lease  /  src/gateway/run/RunRegistry.ts:110–310；InProcessGateway.ts:2475–2495  /  不满足：[EV-E06/E12](../architecture/runtime-review-20261016/E/evidence.md#ev-e06)durable缺序/投影终态错误；worker12/12只认证列出局部  /  E负责Registry mutation和Gateway投影；原文件读/第二实例/迟到event共同复验
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-194"></a>
- **E/coverage.md:L194** — [P0-09](#p0-09)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.c.2（424）外部/恢复  /  packages/sdk/src/client.ts:794–817,968–2025,3450–3470；RunRegistry.ts:1–310  /  不满足：[EV-E05/E06/E12/E26](../architecture/runtime-review-20261016/E/evidence.md#ev-e26)scope/gap/终态/初始化停止缺口  /  E SDK与Gateway两端；默认/显式project、分页、重连、close/abort/restart逐项复验
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-203"></a>
- **E/coverage.md:L203** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MP-4 observation协商/保身份/限额/gap/旧端  /  protocol:1–532；observer:1–37；RuntimeObservation:1–173；TraceStore:23–59  /  不满足：协商与有界转发局部通过，但E-10/E-25使gap/end不可靠；E修后与C/D源共同复验
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-204"></a>
- **E/coverage.md:L204** — [P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MP-5 收据能力与旧端保存兼容  /  client:1–1812；dispatcher:1–648；TurnRunner:1–961  /  证据不足：新收据/legacy分支已读且93项局部覆盖，冻结旧端真实两种协商装配共同证据不足；A保留业务entry+receipt同写，E不能只见host端口就跳过旧事件保存
  - 承接子义：[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-206"></a>
- **E/coverage.md:L206** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MP-7 原owner核对/unknown/禁止重做  /  client:610–736；server:210–448；TurnRunner:320–341,584–607  /  不满足：E-01/E-03；E传输与A/B/C/D原owner共同复验，observer completed不得裁决业务
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-207"></a>
- **E/coverage.md:L207** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：MP-尾段 观测不进业务write chain/缺尾降级  /  RuntimeObservation:1–173；TraceStore:1–305  /  不满足：普通失败隔离有局部对照，E-25提前ended仍错误完整；E-10新增loss丢失不被该对照覆盖
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-224"></a>
- **E/coverage.md:L224** — [P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：X10  /  不满足；E/M09 ↔ A/M02/M03、B/M07  /  hostLifecycleRuntime:39–53→dispatcher:421–435→LifecycleRuntime:1–89/HookRuntime:116–335；调用方触发/接收block/throw，E执行，不自动retry；E-02/E-08/E-09/E-22；补全scope invocation/取消/旧代及诊断源
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-225"></a>
- **E/coverage.md:L225** — [P0-08](#p0-08)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：X11  /  不满足；B/M06→A/M03/M04→E/M21  /  client:610–736→TurnRunner:320–341,584–607→Handle:244–372；A保存一次，E等实际退出；E-01/E-11，unknown不得finalize，清理不覆盖主结果；两端复验保存次数/占用时序
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-226"></a>
- **E/coverage.md:L226** — [P0-08](#p0-08)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：X12  /  不满足；E/M17 ↔ A/B/C/D业务owner  /  client:1–1812/server:1–830/dispatcher:1–648/ledger:1–389；binding/request只管传输，事实由原owner核对；E-01/E-03/E-07/E-18/E-23；禁止unknown自动execute；真实TCP重复/EOF、status/replay、owner副作用各自确认
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-227"></a>
- **E/coverage.md:L227** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：X13  /  不满足；各owner→E/M19→E/M20  /  RuntimeObservation:1–173→TraceStore:1–305/EntityTracking:1–100→traceCli:1–25；原owner建事实、E保ID/副本/reasons，query不修事实；E-10/E-19–E-21/E-25；补scope、gap、水位及精确内容联合复验
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-229"></a>
- **E/coverage.md:L229** — [P0-09](#p0-09)、[P0-12](#p0-12)、[P0-23](#p0-23)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：X15  /  不满足；E/M21.a→M21.b/c，A/Session提供generator  /  Handle:244–372→fence:1–47/InProcessGateway:1–3601→Registry:1–310/SDK:1–4019；generator、delivery、Registry各自确认；E-04–E-06/E-11–E-14/E-26，禁止尾部重写已知终态；drained/detached、旧run、新generation和初始化停止分别复验
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-237"></a>
- **E/coverage.md:L237** — [P0-11](#p0-11)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M09  /  满足：触发/执行/提交owner分开  /  不满足：E-08诊断截断  /  满足：所读effects只交owner  /  不满足：E-08共享bus拥有权  /  不满足：E-02旧句柄删新代  /  证据不足：统一实体诊断查询  /  不满足：E-02/E-22注册/drain  /  不满足：active投影/取消反例
  - 承接子义：[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-238"></a>
- **E/coverage.md:L238** — [P0-08](#p0-08)、[P0-10](#p0-10)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M17  /  满足：传输/原业务owner分开  /  证据不足：全owner同sink联合  /  不满足：E-01/E-03  /  不满足：目标manifest/等价记录与必需校验缺失，MF-01–11  /  不满足：E-03同operation重做  /  不满足：E-01状态映射  /  不满足：E-07/E-18/E-23 retention/drain  /  不满足：TCP重复/EOF反例
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-239"></a>
- **E/coverage.md:L239** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M19  /  满足：观测不拥有业务提交  /  不满足：E-10/E-25 loss/end  /  满足：所读sink只存副本  /  不满足：E-20进程store丢scope  /  不满足：E-20/E-25身份/owner  /  不满足：E-19/E-21  /  不满足：E-10/E-21完整性状态  /  不满足：跨scope/水位反例
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-240"></a>
- **E/coverage.md:L240** — [P0-20](#p0-20)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M20  /  满足：一次只读关联  /  满足：所读入口消费M19，不另emit  /  满足：无补写/调用provider  /  证据不足：全部持久source版本  /  不满足：E-19跨workspace  /  不满足：E-19/E-25伪完整  /  满足：per-query索引无历史权威  /  不满足：省略scope反例
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-241"></a>
- **E/coverage.md:L241** — [P0-12](#p0-12)、[P0-20](#p0-20)、[P0-21](#p0-21)、[P0-24](#p0-24)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.a  /  满足：Handle运行占用与提交分开  /  不满足：E-25 child/remote尾水位  /  满足：所读Handle不另存turn_result  /  不满足：E-11 factory遗漏owner  /  证据不足：全父子恢复代次  /  证据不足：通用Handle历史未接入  /  不满足：E-11 Loop/writer/title  /  不满足：生产factory释放反例
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证；[P0-24](#p0-24)：Agent父子能力/预算/usage及远端组合合同。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-242"></a>
- **E/coverage.md:L242** — [P0-09](#p0-09)、[P0-12](#p0-12)、[P0-23](#p0-23)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.b  /  满足：交付fence与业务结果分开  /  不满足：E-04跳过尾部释放  /  不满足：E-12结果投影改分类  /  不满足：E-14/E-15资源装配  /  证据不足：所有late run/代次窗口  /  不满足：E-12 live/durable  /  不满足：E-04/E-13/E-16/E-24  /  不满足：真实WS/释放链反例
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-243"></a>
- **E/coverage.md:L243** — [P0-09](#p0-09)、[P0-12](#p0-12)、[P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.c  /  满足：Registry只拥有外部run投影  /  不满足：E-20/E-21 entity scope  /  不满足：E-12兼容终态覆盖  /  不满足：E-20共享store无scope  /  不满足：E-05/E-06  /  不满足：E-05/E-06/E-12  /  不满足：E-26迟到listener  /  不满足：SDK+Gateway/文件反例
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-253"></a>
- **E/coverage.md:L253** — [P0-10](#p0-10)、[P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M09  /  证据不足：全部激活失败回滚的运行证据；required/optional声明缺失另已判不满足(MF-06)  /  不满足：E-09 serial后续接纳  /  不满足：E-08/E-22共享bus/async drain  /  不满足：E-02旧代registration
  - 承接子义：[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验；[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-254"></a>
- **E/coverage.md:L254** — [P0-08](#p0-08)、[P0-12](#p0-12)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M17  /  证据不足：完整deployment构造失败回滚；握手拒绝已证  /  不满足：E-01/E-03/E-07  /  不满足：E-18 EOF/在途未收口  /  不满足：E-03旧operation、E-23终态retention
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-255"></a>
- **E/coverage.md:L255** — [P0-20](#p0-20)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M19  /  证据不足：所有源实际装配的缺sink标记  /  不满足：E-10 loss记录  /  不满足：E-25提前ended/E-10 flush  /  不满足：E-25 child/remote owner分裂；默认Gateway同对象未证触发
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-256"></a>
- **E/coverage.md:L256** — [P0-20](#p0-20)、[P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M20  /  满足：禁用/缺config明确unavailable，非法selector拒绝  /  不满足：E-19省略workspace聚合；其他读错负例保留  /  不适用：一次只读命令无长期owner/dispose，不要求虚构service  /  证据不足：持久source版本/旧兼容切换
  - 承接子义：[P0-20](#p0-20)：既有观测/trace/query的scope、loss、水位与reasons修复；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-257"></a>
- **E/coverage.md:L257** — [P0-12](#p0-12)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.a  /  不满足：E-11未发布Handle/Loop回滚  /  证据不足：真实非合作资源实际退出；局部consumer close已证  /  不满足：E-11正式factory和父子释放  /  不满足：E-11 Router两代Loop/writer遗漏
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-258"></a>
- **E/coverage.md:L258** — [P0-12](#p0-12)、[P0-23](#p0-23)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.b  /  不满足：E-15/E-17 lease/storage回滚  /  不满足：E-13等待消费/ack；E-24 stream未消费lease  /  不满足：E-04/E-14/E-16  /  不满足：E-14旧generation标disposed仍可接单
  - 承接子义：[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-23](#p0-23)：等待身份、答复消费/ack及持久恢复。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-259"></a>
- **E/coverage.md:L259** — [P0-09](#p0-09)、[P0-12](#p0-12)、[P0-29](#p0-29)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：M21.c  /  不满足：E-26停止初始化后迟到服务/submit  /  不满足：E-06/E-12 gap/终态  /  不满足：E-26 non-strict close迟到MCP  /  不满足：E-05/E-06/E-12重读/恢复投影；完整服务handoff证据不足
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-12](#p0-12)：Host/Handle/SDK资源回滚、后台任务及实际排空；[P0-29](#p0-29)：首里程碑跨owner/类型/SDK/真实环境联合补证。汇总引用，不新增故障或重复计数；各子义沿下列明细任务处置。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-267"></a>
- **E/coverage.md:L267** — [P0-08](#p0-08)、[P0-10](#p0-10)、[P0-11](#p0-11)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：manifest完整字段/必需校验；M09全scope一次、M17各stage失败回滚  /  前者已静态确认不满足，见MF-01–11；后两者缺全触发/故障窗口动态证据  /  E装配与各owner补记录及验证；M09.a.2和生命周期运行缺证仍为证据不足，不能用它们稀释已确认的manifest差距
  - 承接子义：[P0-08](#p0-08)：传输operation核对、unknown传播与重放/retention；[P0-10](#p0-10)：实际替换边声明及创建前能力/依赖核验；[P0-11](#p0-11)：插件/hook代次、触发一次性、serial/bail与共享bus。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-268"></a>
- **E/coverage.md:L268** — [P0-09](#p0-09)、[P0-21](#p0-21)、[P0-22](#p0-22)、[P0-25](#p0-25)、[P0-31](#p0-31)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：两源同sink、全部projection/media快照+增量、旧插件/持久版本迁移  /  已读源/mapper且有多批正常/负例；并未覆盖全部实现/冻结版本组合  /  各owner供冻结样例、版本和输入边界，E核对scope/ID/reasons和结果；当前C-ACT/C-EXT与指定UNI格证据不足
  - 承接子义：[P0-09](#p0-09)：Gateway/SDK业务结果、scope与事件gap映射；[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证；[P0-22](#p0-22)：插件/历史版本、fork文件范围与恢复组合；[P0-25](#p0-25)：扩展发现、生效回执、版本窗口与renderer/资源能力；[P0-31](#p0-31)：后续组合/媒体/发布/部署及历史台账补证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。
<a id="src-e-coverage-271"></a>
- **E/coverage.md:L271** — [P0-21](#p0-21)；[原矩阵](../architecture/runtime-review-20261016/E/coverage.md)
  - 原行：SDK entities source/export和通用durable cursor  /  源码/dist缺失，collection退出1，ME明确现状；不能归因loader环境  /  E SDK与D execution实体兼容端实现目标后复验capability/export/query/reasons；当前不满足目标
  - 承接子义：[P0-21](#p0-21)：通用实体SDK/历史能力与真实来源接入、查询认证。分工只承接本原行明确差距，不扩展为关联任务的全包范围。
  - 处置性质：原行四态逐子义保留：不满足→修复/目标补齐；证据不足→该任务补证子项，不能直接推定缺实现；不适用/满足仅保留原限制。

## 原问题索引补充

A 的26个原ID和 C 的28个本地P定位逐项保留；其他组的原问题ID在上方逐行原文中保留，不以新计划ID覆盖。

| 原定位 | 原问题/范围 | 计划去向 |
| --- | --- | --- |
| [A/issues L9](../architecture/runtime-review-20261016/A/issues.md) | `A-INPUT-001` | [P0-01](#p0-01) |
| [A/issues L10](../architecture/runtime-review-20261016/A/issues.md) | `A-COMPACT-001` | [P0-06](#p0-06) |
| [A/issues L11](../architecture/runtime-review-20261016/A/issues.md) | `A-PERSIST-001` | [P0-03](#p0-03) |
| [A/issues L12](../architecture/runtime-review-20261016/A/issues.md) | `A-GATEWAY-001` | [P0-09](#p0-09) |
| [A/issues L13](../architecture/runtime-review-20261016/A/issues.md) | `A-SUBSCRIBER-001` | [P0-02](#p0-02)（条件性提交等待缺陷；不是仅待裁条款） |
| [A/issues L14](../architecture/runtime-review-20261016/A/issues.md) | `A-CHAIN-001` | [P0-03](#p0-03) |
| [A/issues L15](../architecture/runtime-review-20261016/A/issues.md) | `A-RESTORE-003` | [P0-03](#p0-03) |
| [A/issues L16](../architecture/runtime-review-20261016/A/issues.md) | `A-SESSIONPATH-001` | [P0-03](#p0-03) |
| [A/issues L17](../architecture/runtime-review-20261016/A/issues.md) | `A-META-001` | [P0-04](#p0-04) |
| [A/issues L18](../architecture/runtime-review-20261016/A/issues.md) | `A-META-002` | [P0-01](#p0-01) |
| [A/issues L19](../architecture/runtime-review-20261016/A/issues.md) | `A-USAGE-001` | [P0-04](#p0-04) |
| [A/issues L20](../architecture/runtime-review-20261016/A/issues.md) | `A-PROJ-001` | [P0-04](#p0-04) |
| [A/issues L21](../architecture/runtime-review-20261016/A/issues.md) | `A-REGISTRY-001` | [P0-04](#p0-04) |
| [A/issues L22](../architecture/runtime-review-20261016/A/issues.md) | `A-HYDRATE-001` | [P0-04](#p0-04) |
| [A/issues L23](../architecture/runtime-review-20261016/A/issues.md) | `A-RESTORE-001` | [P0-04](#p0-04) |
| [A/issues L24](../architecture/runtime-review-20261016/A/issues.md) | `A-RESTORE-002` | [P0-03](#p0-03) |
| [A/issues L25](../architecture/runtime-review-20261016/A/issues.md) | `A-COMMIT-001` | [P0-02](#p0-02) |
| [A/issues L26](../architecture/runtime-review-20261016/A/issues.md) | `A-COMMIT-002` | [P0-02](#p0-02) |
| [A/issues L27](../architecture/runtime-review-20261016/A/issues.md) | `A-RECORDKIND-001` | [P0-02](#p0-02) |
| [A/issues L28](../architecture/runtime-review-20261016/A/issues.md) | `A-STEER-001` | [P0-05](#p0-05) |
| [A/issues L29](../architecture/runtime-review-20261016/A/issues.md) | `A-DISPOSE-001` | [P0-12](#p0-12) |
| [A/issues L30](../architecture/runtime-review-20261016/A/issues.md) | `A-ARTIFACT-001` | [P0-32](#p0-32) |
| [A/issues L31](../architecture/runtime-review-20261016/A/issues.md) | `A-HOST-001` | [P0-12](#p0-12) |
| [A/issues L32](../architecture/runtime-review-20261016/A/issues.md) | `A-RECORDER-001` | [P0-02](#p0-02) |
| [A/issues L33](../architecture/runtime-review-20261016/A/issues.md) | `A-REPLACE-001` | [P0-03](#p0-03) |
| [A/issues L34](../architecture/runtime-review-20261016/A/issues.md) | `A-OPLEDGER-001` | [P0-03](#p0-03) |
| [C/issues L14](../architecture/runtime-review-20261016/C/issues.md) | P01 sink/snapshot身份 | [P0-16](#p0-16) |
| [C/issues L15](../architecture/runtime-review-20261016/C/issues.md) | P02 取消空usage | [P0-17](#p0-17) |
| [C/issues L16](../architecture/runtime-review-20261016/C/issues.md) | P03 retry单账 | [P0-16](#p0-16) |
| [C/issues L17](../architecture/runtime-review-20261016/C/issues.md) | P04 未发送估算费用 | [P0-17](#p0-17) |
| [C/issues L18](../architecture/runtime-review-20261016/C/issues.md) | P05 opaque可重建 | [P0-19](#p0-19) |
| [C/issues L19](../architecture/runtime-review-20261016/C/issues.md) | P06 Google提前关闭 | [P0-16](#p0-16) |
| [C/issues L20](../architecture/runtime-review-20261016/C/issues.md) | P07 缺审计终态 | [P0-16](#p0-16) |
| [C/issues L21](../architecture/runtime-review-20261016/C/issues.md) | P08 sink重启去重 | [P0-16](#p0-16) |
| [C/issues L22](../architecture/runtime-review-20261016/C/issues.md) | P09 未启动lease | [P0-16](#p0-16) |
| [C/issues L23](../architecture/runtime-review-20261016/C/issues.md) | P10 Anthropic初始usage | [P0-17](#p0-17) |
| [C/issues L24](../architecture/runtime-review-20261016/C/issues.md) | P11 retired drain | [P0-16](#p0-16) |
| [C/issues L25](../architecture/runtime-review-20261016/C/issues.md) | P12 close失败吞掉 | [P0-16](#p0-16) |
| [C/issues L26](../architecture/runtime-review-20261016/C/issues.md) | P13 prepared热换 | [P0-15](#p0-15) |
| [C/issues L27](../architecture/runtime-review-20261016/C/issues.md) | P14 judge旁路 | [P0-18](#p0-18) |
| [C/issues L28](../architecture/runtime-review-20261016/C/issues.md) | P15 终态pull重发 | [P0-16](#p0-16) |
| [C/issues L29](../architecture/runtime-review-20261016/C/issues.md) | P16 prepare丢signal | [P0-15](#p0-15) |
| [C/issues L30](../architecture/runtime-review-20261016/C/issues.md) | P17 operationDeadline | [P0-15](#p0-15) |
| [C/issues L31](../architecture/runtime-review-20261016/C/issues.md) | P18 materialize signal | [P0-15](#p0-15) |
| [C/issues L32](../architecture/runtime-review-20261016/C/issues.md) | P19 budget signal | [P0-15](#p0-15) |
| [C/issues L33](../architecture/runtime-review-20261016/C/issues.md) | P20 auxiliary旁路 | [P0-18](#p0-18) |
| [C/issues L34](../architecture/runtime-review-20261016/C/issues.md) | P21 calibration粒度 | [P0-17](#p0-17) |
| [C/issues L35](../architecture/runtime-review-20261016/C/issues.md) | P22 unknown降级 | [P0-08](#p0-08) |
| [C/issues L36](../architecture/runtime-review-20261016/C/issues.md) | P23 M18旁路 | [P0-18](#p0-18) |
| [C/issues L37](../architecture/runtime-review-20261016/C/issues.md) | P24 EdgeClaw旁路/取消 | [P0-18](#p0-18) |
| [C/issues L38](../architecture/runtime-review-20261016/C/issues.md) | P25 public host旁路 | [P0-18](#p0-18) |
| [C/issues L39](../architecture/runtime-review-20261016/C/issues.md) | P26 delivery-chain保留 | [P0-08](#p0-08) |
| [C/issues L40](../architecture/runtime-review-20261016/C/issues.md) | P27 compaction迟到候选 | [P0-06](#p0-06) |
| [C/issues L41](../architecture/runtime-review-20261016/C/issues.md) | P28 empty tools兼容 | [P0-19](#p0-19)、[P0-30](#p0-30) |

## 已满足与不适用的保留规则

全部当前矩阵中的“满足”作为按原行范围的回归约束，完整保留于以上源文件（包括本附录未重复抄录的纯满足行）。至少保持：ContextStore唯一写owner、Host Transcript、API v2、deny零执行、保存先于apply、原operation不盲重做、observer失败不改事实、固定生命周期顺序、单次finalization。

“不适用”继承原理由：非本组内部算法转交实际owner；M20一次性只读CLI无长期service卸载；未触发安装事务不要求该次回执；本轮文档交付无发布/代码parity操作。前者不是全项目N/A；未实现ACP/A2A、manifest、SDK实体目标均已列能力任务，不允许排除。

四场景为启动缺失/初始化失败、运行断连（含取消）、主动卸载、替换/重启；UNI-01–08逐条用于适用包的验收，不能用某一正常场景替代。所有补证的失败仅生成条款结论或回到既有任务，不自动授权开发。

## 2026-10-19 阶段0收尾核对

本次核对现行矩阵506条来源行（含满足行注明的其他缺口，不是506个缺陷），逐行收紧任务去向，修改417条映射。所有行增加承接子义与性质规则；UNI/四场景/跨组汇总仅引用明细，不新增故障。A-USAGE-001投影归P0-04；仅原行涉及独立模型结算时列P0-17。A-SUBSCRIBER-001归P0-02的条件性实现修复，保留未见内置回入caller限制。

来源内容、原问题状态和原始证据不变。阶段0完成仅表示已形成有责任、前置、交付与验证条件的范围；开发、协议裁决和产品验收未启动。P0-30未决语义按条件门禁阻断相关子项；缺原件、环境不足和可补齐的owner核对分别处理。
