# F2–F4功能交付与最终验收计划

2026-10-21。用户已明确范围；代码基线e109f3657，原pnpm-lock dirty保留。M1按调整范围通过；本文件不将尚未实现的功能记为已交付。

## 范围

- F1累计树tokens/cost预算不做，不作为最终验收门；原单次输出、deadline及已支持限制保持，未支持树预算继续明确拒绝。
- F2：ACP session/load及持久恢复。
- F3：可安装ACP命令与A2A公开SDK入口。UI和模型remote Provider不在本轮范围。
- F4：A2A流式、历史、更多内容及server全部需要。
- Windows及当前host→旧sidecar兼容仍暂缓，不算通过。发布到registry、推送、部署不由功能实施自动授权。

## 交付及门禁

| 包 | 交付 | 最小验收 |
| --- | --- | --- |
| F2 ACP恢复 | session/load沿原session/native事实恢复已保存对话；重建当前权限和MCP绑定；区分可读历史与可继续执行状态 | 官方SDK通过真实CLI创建/写入→进程退出→load→继续prompt；损坏/不兼容/错误project拒绝；旧副作用不重放；权限重新确认；失败清理 |
| F3a ACP命令 | 为现有pilotdeck-acp CLI提供包内bin、完整运行依赖和使用说明；复用原root/dispose与stderr日志 | 真实pack→独立安装→直接调用命令，无源码目录依赖；stdout纯协议；正常/拒绝/cancel/EOF退出；结合F2验load |
| F4a 内容与历史 | 按冻结A2A标准支持text、结构化data、file引用/内联内容等实际标准Part；status.message/artifact来源与持久视图一致；历史从原事实查询 | 各类型运行时校验、来源/顺序/坏内容拒绝；历史边界/条数语义、冷读一致；旧缺字段明确；不自动抓取URI、不伪造usage |
| F4b 流式 | 标准支持的流式发送、任务订阅/恢复订阅；背压、取消、终态和连接断开语义 | 参考SDK真实双端；多chunk/artifact追加或替换、顺序与终态；断连保持unknown、不重发业务；恢复订阅不冒任意历史重放 |
| F4c server | 真实可启动A2A服务入口、Agent Card及协议方法，沿原Gateway/运行owner执行；鉴权/project与skill scope绑定 | 官方参考client调用send/get/cancel/stream/subscribe及历史；错scope拒绝、同context多task隔离；权限等待/followup；重启查询与停止释放；无配置不开放能力 |
| F3b A2A SDK | 公开typed client与能力发现，暴露本轮实现的send/query/cancel/followup/stream/history；沿原transport与状态来源 | 真实pack→独立consumer类型与运行；对真实server验正常/拒绝/取消/断线unknown/冷恢复；缺能力明确拒绝，不公开内部存储细节 |
| 最终联合验收 | 按P0-31把阶段3/4及新F2–F4承诺归并，固定最终构建/包和支持profile | 复用未变证据，只重验新增/受影响项；从安装后的用户入口覆盖正常、拒绝、取消、重启；列明通过/失败/未支持/暂缓和工件 |

“更多内容”按当前冻结标准完整核Part和artifact/message语义，不以text+URL子集冒全部；不隐含新增OCR、音视频生成或媒体解码能力。若标准存在可选扩展，逐条列能力声明及不支持原因，不能将用户已选择的四类整体排除。

## 依赖与实现顺序

1. 核原ACP/A2A冻结标准与现有入口，形成方法/内容能力表及精确文件writer，锁定原存储与权限接缝。
2. F2与F4a并行；F3a可复用现有CLI先完成打包，再接F2。
3. F4b/F4c复用F4a原事实；先server基本send/get/cancel及历史，再流式与恢复订阅。
4. F3b同步冻结公开类型，以F4真实server做包外验证；不写第二套业务实现。
5. 最终P0-31归并：阶段3原支持范围＋阶段4完整本轮profile；Windows/旧sidecar明确暂缓，F1明确移出。

## 原owner分工原则

A负责原session/Transcript/ContextStore及冷恢复；B负责原运行/等待/取消/终态消费；C负责内容/usage与协议映射审查；D负责权限、MCP与原执行资源；E负责ACP/A2A适配、transport、SDK/CLI装配及互通验证。实施前将每个生产文件落实唯一writer；跨组直接交接，不逐小批等待协调补签，不为方便增加第二store/registry/retry/history。

## 验证与边界

使用已有授权独立构建与固定SDK环境，避免shared dist及原dirty安装；优先确定性模型核协议，真实provider只验证确有缺口的最小包，原累计100元预算与已发生用量保留。每个新增状态变更必须沿原commit/事实来源，不从观测副本恢复发送资格。旧Promise不复活，未知效果不盲重发；server/SDK故障不能吞原错误。原失败工件保留，目录存在不等于已运行。

当前状态：用户已明确派工，F2–F4实施已启动；任务与唯一writer规则见feature-completion/README.md及A–E组表。各组据实际代码先登记精确写集后在原归属内自主实现，不等待逐小批批准。
