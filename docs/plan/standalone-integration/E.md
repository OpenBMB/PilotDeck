# standalone集成 E

状态：实际get_goal=null后新建无预算集成goal，active。基线checkpoint `8c3798390`，merge源 `ce150d95a481f67f38d952d9a5182f45a3dd043d`，真实merge进行中。遵守execution-discipline，保原共享输出及协调独占lock/stash，不commit/merge/push。

精确冲突写集：`packages/sdk/src/client.ts`、`src/cli/ProjectRuntimeRegistry.ts`、`src/cli/createLocalGateway.ts`、`ui/server/routes/modules.js`、`ui/src/composition/runtime.ts`；删除源已移除的`ui/src/composition/modules/staffdeck/vendor/{FormalKnowledgeGraphModel.ts,KnowledgePage.tsx,knowledge-host-adapter.tsx}`。只git add本人明确路径。

决策：SDK冲突处保当前严格分页/终态身份/unknown校验，源新增其他方法保自动合入；Registry保a2a选择与扩大pilotDeckAdmission联合类型。Gateway同时保当前prepare/观测/entity/lease/receipt链和源ready/SOP execution/项目principal绑定，公共模型仍走当前原owner lease与invocation。modules config保现catch诊断及源命名读取入口/项目绑定。UI refresh采用源取消旧请求/清runtime，并保诊断。旧vendor三个modify/delete仅当前catch日志差异，源独立knowledge-core/KnowledgeFrame经core API及km-ui新入口替代，不并留旧store/UI。

验收计划：本组先语法/冲突/引用检查；全组生产冲突解决后独立TypeScript/SDK/UI构建，最小SOP/KM HTTP+Gateway/包外安装与真实浏览器。零live优先；仅E可执行必要provider，原上限不变。结果、限制及额外必要写集随执行登记。

A交接补齐：Registry原writeA2AServerFact fresh分支按`hostAdapter in admission`写pilotDeckAdmission或staffDeckAdmission，新增唯一测试`tests/cli/E-standalone-admission.spec.ts`经原Registry producer+native storage核两种fresh字段及第二次开writer不补写/同fact不重写。A的Factory测试另计，不重改。

初步检查：本人8冲突已精确stage；modules.js `node --check`实际0，旧vendor删除后相关真实import引用无残留，本人cached diffcheck0。稳定准备脚本`/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/E/prepare.mjs`拒绝在任何unmerged路径尚存时冻结candidate。独立native better-sqlite3 Node22安装0；shared ABI141与Node22需127不兼容，shared未动。KM从外部明确wheel独立安装实际0；import实查为E/km-venv/lib/python3.14/site-packages/knowledge_core，含内置UI，非StaffDeck backend运行时import。待最终candidate实际运行新数据目录才签store/产品验收。

## 最终候选与定向验证

稳定证据根目录：`/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/E`，下文相对工件均在该目录。全部Node命令使用`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`；candidate复制当前合并源码，依赖只读链接，UI的better-sqlite3唯一链接到独立E/native。编译/打包/页面生成均在candidate，不写共享dist或node_modules。snapshot.json登记checkpoint/mergeHead，candidate-updates.json登记后续精确同步，包含A最后withLoopPlugin Factory、B最终协议校验和v4强fixture、D最后HTTP断连unknown修复。

额外必要E写集：`ui/src/composition/assemble.test.tsx`将新合入的chatSurface函数fixture修为当前`{id,component}`接口，仍断言返回同一surface对象；`ui/src/composition/runtime.ts`在原可选capability迭代内加selection非空窄化。未改业务接口或放宽新测试。用户此次再次批准`src/composition/catchLogging.ts`与`packages/sdk/src/catch-logging.ts`，现场已有实现并沿用，没有新建第二helper或后端。

已收实际exit0：Registry fresh pilotdeck/staffdeck producer+真实native storage+第二writer冷开不改facts，`registry-admission.log`2/2；SDK独立tsc/build/pack及offline pnpm安装，`sdk-build.log`、`sdk-pack.log`、`sdk-install.log`；生产src TypeScript最新A插件版本，`core-production-final-plugin.log`；受影响E Registry/source portable/source KM closure strict，`affected-strict.log`；UI按仓库声明React18类型显式paths独立解析，`ui-typecheck-final.log`及实际产品profile的`ui-typecheck-final-profile.log`均0；UI定向7文件58/58，`ui-focused.log`，assembly fixture最后改后`ui-assembly-final.log`4/4。

初次root完整tsc实际2，保留`core-build.log`。A旧constructor/B host/D新增测试字段等合入问题已由原writer修复并同步。余13个旧测试29条诊断经`git archive HEAD=8c3798390`独立重现，不以文件年龄推断：`checkpoint-unchanged-tests-strict.log`实际2，`checkpoint-diagnostic-comparison.json`当前29/checkpoint29、逐path/line/TS code全复现、notReproduced=[]。因此只签生产与受影响strict通过，不宣称全仓tsc通过。初次UI共享React18/19解析报错保留`ui-typecheck.log`；独立paths使用package.json原pnpm override的18.3.29/18.3.7，无共享依赖或skipLibCheck新增变更。

安装消费：`consumer/public.mjs`仅从已安装tgz导出`@pilotdeck/sdk`。candidate原`tests/sop/sop-v4-execution.spec.ts`只将SDK import改为该consumer，原强断言不改。`installed-sop-v4.log`真实Python Runtime+Gateway+execute_code+安装SDK，1/1 actual0：12文件、并发3、12独立节点输入、sum78、sop_wait/result/events、15次确定性模型fixture请求。使用B已wheel安装的Python；不调用外部provider，不等同真实模型验证。A structured-output policy修复已在此产品链真实消费。

最终逐文件直接字节对比`final-source-comparison.json`：3564文件相同，differences=[]/missing=[]。排除node_modules/dist、Python缓存/egg-info、独立重编译的memory/lib产物；仅两项明确候选差异：原generator按实际runtime YAML生成的frontend-modules.ts，以及上项SDK安装import（脚本断言除该单行外逐字一致）。生产源码无overlay。此次没有执行checksum。

## KM真实产品链

`km-product-complete/report.json`actual passed，driver为`product-km.mjs`，1440x1000及390x844真实Playwright截图`km-desktop.png`/`km-mobile.png`已看图。原Web supervisor+Gateway管理独立wheel KM runtime，前端原KnowledgeFrame加载实际wheel内置UI；新数据目录创建space/base，经原PD代理导入markdown，job succeeded，query use_model:false有chunks，页面可见文档与成功任务，pageErrors=[]。配置methods使用原KNOWLEDGE_CORE_METHODS全表，未修改产品能力策略。

持久库`km-product-complete/instance-AIwgKb/data/knowledge.sqlite`，doc=`kdoc_fad4df8060cd4808804bb52e3539be85`。原startLocalKnowledgeRuntime第二managed owner被拒；supervisor退出KM health不再响应，原supervisor重启同doc，再CLI server同库同doc，均正常退出。D已只读签：wheel direct_url非editable、site-packages真实import，SQLite mode=ro实查doc ready/job succeeded，三个Python PID正常shutdown，运行锁消失，库保留；没有第二权威store。仅签正常退出/同库恢复，不外推强杀断电或生产部署。

失败工件保留：`km-product`缺local space的driver假设；`km-product-final`/`km-product-diagnostic`错误默认frontend profile导致composition mismatch；`km-product-profile`隐藏option选择器且methods漏list_jobs等导致UI400。最终driver显式创建缺失space、用原generator按相同YAML构建、使用原完整methods与可见文档断言后通过，没有绕过runtime mismatch或400。

## SOP原管理UI

v3产品管理页与上项v4后端执行分开验收。`product-sop.mjs`以B独立wheel Python启动原staffdeck_sop_runtime.api，再原Web supervisor/Gateway按同profile构建页面；原管理REST与真实SQLite，没有UI mock。`sop-product-complete/report.json`actual passed、`sop-product-complete.log`actual exit0：浏览器导入JSON，确认原编辑器工作流名称，点击Publish并收发布成功，reload后仍published1.0.0，点击Version查看版本列表，desktop1440/mobile390截图已看，页面errors=[]，15个管理/能力请求均200。独立库`sop-product-complete/instance-GpiOiU/runtime.sqlite`；driver退出Web/Gateway和Python，无cleanupError。

SOP前两轮driver失败保留`sop-product.log`/`sop-product-final.log`：首轮漏传随机端口的PILOTDECK_GATEWAY_URL，capabilities500；补真实Gateway地址后全部请求200，后因现有页面locale将按钮翻译为Publish/Version Details而中文selector超时。最终按实际可访问名称匹配，不改产品或跳过发布/版本断言。没有模型生成、外部provider或部署验收。

## 交付状态

本组原8冲突、Registry字段写入与测试、assembly fixture均精确stage，E.md最终精确stage；unmerged=[]，本组diffcheck0。所有验收进程已实际结束。E停止生产/测试写入，交协调方最终merge/commit。以上定向检查、安装、SOP v3真实管理浏览器、SOP v4真实本地Runtime+确定性模型、KM真实wheel/SQLite/browser边已完成；全仓旧29诊断、真实provider、强杀断电、Windows/旧sidecar及生产部署没有冒充通过。
