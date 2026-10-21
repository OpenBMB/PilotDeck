# 集成验收矩阵（执行中）

基线8c3798390；源ce150d95a481f67f38d952d9a5182f45a3dd043d。真实merge进行中，当前没有合并完成/验收通过结论。初始冲突19项；未冲突的自动合并也须按受影响接缝检查，不能用git自动合并作为协议通过证据。

| 条款/接缝 | Owner | 必需场景/断言 | 状态 |
|---|---|---|---|
| 当前持久事实与源SOP实体接入 | A/B | Transcript联合类型、Factory真实装配；节点/父会话隔离；旧operation/receipt不复制、unknown不重放 | 在执行 |
| SOP原运行链及portable runtime | B | 启动、正常完成、等待/合法续接、取消/关闭、冷恢复；保原nodeInput.host.persistence和skill会话贡献 | 在执行 |
| KM Core原store与公开Port | D | 实际读写/检索入口、tenant/space/principal作用域、缺权限拒绝；不并存第二权威store | 在执行 |
| KM前端/原产品装配 | E | 源替代入口可达；删除旧vendor实现需确认调用迁移；既有入口真实浏览器验证 | 待冲突解决后执行 |
| Gateway/SDK/CLI安装接缝 | E | 原协议与源新增接口兼容；安装消费者真实调用、关闭释放；不回退fork查询与A2A终态规则 | 待联合构建 |
| parity与实体语义 | C | 保lifecycle_blocked事实门；源adapter隔离目录；严格结果/次数与状态位置比较；独立识别重复owner | 在执行 |
| 权限及资源生命周期 | D/A/B/E | 原许可/资源owner不绕过；SOP/KM错误与关闭有准确状态/释放，失败保留 | 在执行 |
| 合并产物与lock | 协调 | 所有冲突实际解决；准确stage/merge commit；原无关dirty lock单独恢复保留；无push/deploy | 待组交付 |

各组A–E.md记录精确文件、命令/实际退出、工件路径、失败及修复；协调依交付更新此表。未受影响历史green不重复跑；历史/tmp消失不声称原工件仍可读，新证据保存稳定目录。确定性fixture、真实本地协议/浏览器、provider与部署分别判断。

范围保持：F1不做，Windows与旧sidecar暂缓；不新增UI/模型remote Provider功能。源现有SOP/KM入口属于本次接入。未执行真实provider不记为通过，必要调用仅E统一沿原100元授权/累计15POST。当前无需用户操作。

## 21:49 联合验证状态

19处初始冲突已全部解决并由原writer精确stage，git未合并路径为空；merge仍未提交。A本组final-affected 8/8、fork-owner 3/3及owner-strict-final实际0，等B父子cold接缝只读回收。D本组goal实际complete：初始79/79，unknown修复后13/13，旧fixture单失败修复1/1，最终fixture3/3及focused strict实际0；这些批次有重叠，不累加为distinct总数。C trace60/60与Python v4两案2/2，已有限复签D单次fetch/unknown，等待B回执身份/GET会话校验最终专项。

E SDK build/pack/offline install及Registry2案通过；首轮root tsc发现A旧v4构造器与B字段类型接缝，A/B定向修复中/已交，首红保留。UI React类型环境和E可空引用正处理；旧tests错误须按实际来源区分，不能仅因tests归旧而排除本次回归。生产+受影响闭包通过不能冒全root tsc通过。真实KM wheel隔离安装/import已具备，SQLite重启/产品浏览器尚待交付。B managed runtime启动环境及真实SOP链仍在验证。当前均有明确owner自主推进，无用户输入阻塞。

## 21:59 owner闭环，产品验收继续

A/B/C/D均已交付各自限定接缝。A额外Factory structured-output插件缺口已独立goal实际complete：配置2/2与strict0，保原factory优先及完整输入。B最终core21/21、父子cold4/4、Python12/12、v4 Gateway→execute_code→隔离node→SDK1/1、managed1/1及strict0，A/C已只读复签；此前失败保留，受影响案已闭环，不累加重叠统计。C自身60/60与Python2/2及跨owner有限复签完成。D最终证据沿上节。

E生产闭包、SDK build/pack/offline install、UI按产品React18 override独立类型检查已报告通过；UI focused58/58与assembly4/4（更正早期手写11）。29个root旧测试诊断已从checkpoint8c3798390独立提取复现，比较notReproduced=[]，故明确为已有诊断，不冒全量root通过。新增测试问题由原writer修复。

E仍在执行：KM真实管理HTTP创建/上传/job/query已通；浏览器初轮profile未启用knowledge、后选择器匹配隐藏选项均保留失败，按实际启用profile与可见文档/查询强断言复验；SQLite冷恢复及最终安装SOP链待收。未完成产品验收前不提交merge或删除心跳。

协调实查未合并路径空；原dirty lock仍专用stash及字节备份保存。当前index的pnpm-lock变化是源merge新增22行，与原无关dirty未混合；最终merge提交后再单独恢复原用户delta并记录冲突处理，不能盲目覆盖源依赖新增。

## 最终收取

E最终生产/安装/真实KM SQLite与浏览器、SOP v3管理UI全部交付且停写；D独立签KM正常退出/同库恢复，C/A/B接缝签已收。上表各本轮适用可执行条款均已闭环，精确最终证据与保留边界见closeout.md。协调完成本地真实merge提交及恢复原无关lock dirty后停止本轮心跳，不push或部署。
