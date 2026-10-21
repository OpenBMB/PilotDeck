# standalone_alpha1 集成收口

2026-10-21：本轮授权的SOP/KM集成及差异驱动本地验收完成。目标standalone_alpha1_clean_1009，集成前checkpoint 8c3798390，真实merge源ce150d95a481f67f38d952d9a5182f45a3dd043d。19处冲突由原A–E owner逐项解决；没有整边覆盖。最终merge提交见git历史。本次未push、发布或部署。

## 交付与实际修复

接入源portable SOP v3/v4、管理页面、独立Knowledge Core REST/产品装配。保现有Context/Transcript/permission/lease owner，KM继续使用独立wheel中的原KernelRuntime/SQLite，不复制第二知识store。删除源已替换的旧KM vendor入口，使用KnowledgeFrame与独立KM UI。

合并验证实际修复：Factory以原stdio/TCP factory承接v4完整输入并安装structured-output插件；SOP node不继承父commitMessage；Portable响应严格匹配requestId/session/revision，错误回执保原intent；KM写后断连保result_unknown且不重试；fresh admission按hostAdapter分流。原fork operation隔离、冷父Inbox一次消费、process-local Handle观测、skill贡献及unknown语义保留。详细写集与取舍见A–E.md。

## 验收结论

| 范围 | 实际证据 | 结论 |
|---|---|---|
| A持久化/Factory/fork | 新影响8/8、fork3/3、插件2/2、strict0；A/C有限复签 | 本轮适用接缝通过 |
| B SOP运行/冷恢复 | core21/21、node cold4/4、Python12/12、v4真实本地链1/1、managed1/1、strict0 | 本轮适用运行链通过 |
| C独立语义 | trace60/60、原Python SQLite v4隔离2/2；跨owner只读复签 | 有限范围通过 |
| D权限/KM传输 | 初始79/79；修复后13/13，单失败复验1/1、最终fixture3/3、strict0 | 单次dispatch/unknown及权限通过 |
| E生产/消费者 | 生产及受影响strict0、SDK build/pack/offline install0、Registry2/2、UI58/58与assembly4/4 | 受影响构建通过 |
| 安装SDK SOP v4 | 原Python Runtime→Gateway→execute_code→隔离node→安装SDK1/1，12文件sum78 | 确定性本地模型，非外部provider |
| SOP管理UI | 原v3 Python+SQLite/Web/Gateway；导入/发布/刷新/版本列表，桌面及移动；15请求200，无page errors | 实际浏览器通过 |
| KM真实产品 | 原supervisor+wheel，创建/上传/job/query，桌面/移动；同库重启、CLI复用、锁/进程正常清理；D读SQLite独立签 | 正常生命周期及持久恢复通过 |

批次有重叠，不相加为distinct总数。稳定E工件：/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/E；产品报告为sop-product-complete/report.json与km-product-complete/report.json。B/C部分原日志在/tmp，保存位置与实际退出见各组表。首次失败均保留，包括Factory接口/插件、fixture元数据、managed Python环境、前端profile/隐藏option与methods配置；最终受影响复验已闭环。最终候选源码直接比较3564文件无差/缺，两项生成profile与安装SDK测试import差异明示，无checksum计算。

## 保留边界

全仓root tsc仍有13个旧测试29条诊断，已在checkpoint独立逐path/line/TS-code复现，notReproduced=[]。生产及受影响闭包通过不等于全仓tsc通过。本轮无外部provider调用；历史15POST累计保持。KM查询use_model:false；不冒真实模型效果。正常退出/重启不外推强杀断电。F1不做、Windows/旧sidecar暂缓；无新增模型remote Provider或范围外UI功能，不宣布全平台/无bug认证。

所有writer已停写；A初集成goal末核null如实保留，后Factory具体goal实际complete；B/C/D/E完成交付。原用户pnpm-lock dirty通过专用stash及外部字节备份保留，源merge的22行依赖新增属于合并；原dirty patch已check可干净应用，merge后单独恢复为未提交改动，不混入本次提交。备份与stash保留供恢复，不盲pop。
