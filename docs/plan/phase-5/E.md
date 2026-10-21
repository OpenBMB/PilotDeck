# 阶段5 E组

职责：适配/SDK/CLI/Registry/Bundle/查询投影、V0源与包证据及V6联合入口。

状态：本组有界复核、具体修复与最后独立安装出口已交，准确范围和限制见下表；不代阶段5整体PASS。2026-10-21实际`get_goal`返回null，已创建无预算有界目标“完成阶段5本组协议/实体/解耦唯一实现/AGENTS规范复核，具体缺口修复及最小验证交付”。沿execution-discipline执行定向复核；心跳由协调维护，本组不重复创建。最终实际`update_goal(complete)`成功，非预算目标；所有E测试/build/install进程已收退出。A/B/C/D最终V0/V6有限复签均已收，E本表是其可归并交付，不重启他组goal或代整体通过。

## 精确写集

本轮文档只写`docs/plan/phase-5/E.md`。先只读核本组原生产文件：`src/adapters/acp/{AcpGatewayAdapter,AcpStdioTransport,GatewayAcpContentProjector}.ts`、`src/adapters/a2a/{A2AClientAdapter,A2AContentMapper,A2AServer}.ts`、`src/cli/{ProjectRuntimeRegistry,SessionA2AOperation,createLocalGateway,pilotdeck-acp,pilotdeck-a2a}.ts`、`packages/sdk/src/{a2a,index,catch-logging}.ts`、`src/composition/catchLogging.ts`、root/SDK manifests、`scripts/prepare-protocol-package.mjs`与`packages/protocols/README.md`。具体修复只在本表先登记后写；A Factory/原facts、B运行helper、D权限/MCP保持原writer，跨边只读后直接交接。

既有关键测试只读复用：`tests/adapters/acp/E-F2-load.spec.ts`、`tests/adapters/a2a/E-F4-cancel-unknown.spec.ts`、`tests/gap-acceptance/E-F234-installed.spec.ts`及A/B/C/D已签收证据。新增/修改测试如必要另列精确路径，不写shared dist、node_modules或原dirty lock。

冻结/恢复：协调要求停止写入后本组未改生产/测试，仅只读核源码/工件。协调已明确恢复，以实际HEAD `cb71a0b68`为新基线（F2–F4已提交推送，阶段5后续不自动提交推送），原dirty仅`pnpm-lock.yaml`。本表后续增量独立登记，旧`e109f3657`仅作F2–F4构建来源的父基线，不冒当前提交。

待证具体反例登记：E独写新增`tests/adapters/a2a/E-phase5-permission-facts.spec.ts`，核无效/过期permission followup不能先写Message/WORKING或重置等待。若证实，生产仅原E `src/adapters/a2a/A2AServer.ts`决策分支，D原`src/permission/A2AServerPermissionBridge.ts`接缝由D独写；不新增权限store/决策owner。

A已交具体V3依赖环：`A2AObservation.ts` runtime import `A2AClientAdapter.ts`的两个request validators，后者runtime import原Observation的prepare/append facts。修复写集追加E `src/adapters/a2a/{A2AClientAdapter,A2AContentMapper}.ts`：纯validators移mapper、Client保旧export re-export；A独写Observation import，保唯一实现。原相互类型引用type-only，不形成runtime环。最小验证原合法/坏request admission与完整Host四Part链，拒绝扩大为全仓图无环保证。

C已提交`tests/adapters/a2a/C-phase5-wire-validation.spec.ts`并真实证实17坏shape缺拒绝，E追加原writer修复`packages/sdk/src/a2a.ts`：Message/Status/Artifact/Task/Card及stream metadata的已声明字段narrowing、嵌套消息身份一致；保留合法JSON和opaque扩展。不新增host依赖。C独立验证。本轮搬移validator误删Client响应使用的私有exact helper，已定位真实Host失败，将恢复此响应辅助函数。

用户明确批准`src/composition/catchLogging.ts`与`packages/sdk/src/catch-logging.ts`两个内部helper路径；两者既有实现沿现有RuntimeObservation logger/console/stderr，非日志后端，不覆盖业务异常，非递归兜底。路径批准不替代实际行为验证。

协调已核准A指出的cold未决准入反例：同一`A2AServer.ts`及`E-phase5-permission-facts.spec.ts`追加无active旧task拒绝门。SUBMITTED/WORKING先实际red；A原facts与B原运行再次确认INPUT唯一生产来源live permission_request，B裸status fixture无旧run/terminal/drain/release，不构成普通输入恢复合同；AUTH无producer/consumer。协调裁决cold四非终态均拒，query保留/零prepare/零新facts；warm exact Bridge答复保原运行。追加`packages/protocols/README.md`准确声明冷态未决task续接不支持、恢复链未实现，不以正确拒绝冒恢复成功。B原writer更新原第3案。

先读主计划和README，登记精确写集、实际目标状态；逐项写原条款、实际符号/caller/owner、现有证据及有效性、发现/修复、最小验证与剩余。不以本组完成代整体通过。

## V0 当前源与实际包

实际工作树`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，HEAD=`cb71a0b68642c0c0ea2e7c532b96e83f03cfb8d3`，branch=`standalone_alpha1_clean_1009`。F2–F4已经协调提交推送；本阶段增量未提交。本轮保留原`pnpm-lock.yaml`及A/B/C/D各自产物，不写Desktop默认checkout/shared dist/node_modules。最终生产冻结为HEAD archive加9文件：`packages/protocols/README.md`、`packages/sdk/src/a2a.ts`、`src/adapters/a2a/{A2AClientAdapter,A2AContentMapper,A2AServer}.ts`、D原`src/permission/{A2AServerPermissionBridge,A2AServerScope}.ts`（只有注释）、`src/sandbox/SessionExecutionTracking.ts`、A原`src/session/events/A2AObservation.ts`。B只更新原测试与表，无生产diff。

最后隔离根`/tmp/pilotdeck-phase5-E-raCurj`，`source`为上述冻结源，`snapshot.json`列明全部覆盖文件与来源；node_modules只读指向既有冻结M1依赖。原dirty lock不带入archive。Node22清NODE_OPTIONS执行。原memory tsconfig build、原SDK tsconfig build、CLI传递strict build（四入口`pilotdeck-acp.ts`、`pilotdeck-a2a.ts`、`pilotdeck-agent-loop-sidecar.ts`、`pilotdeck-agent-loop-default-factory.ts`）全部实际exit0；日志在`evidence/{memory-build,sdk-build,cli-build-complete}.log`。不是root全suite或UI构建。

最终工件为`protocols-complete/pilotdeck-protocols-0.1.0.tgz`、根`pilotdeck-sdk-0.1.0-alpha.0.tgz`，通过原`scripts/prepare-protocol-package.mjs`和`npm pack --ignore-scripts`生成；`consumer`实际`npm install --ignore-scripts --offline --no-audit --no-fund --package-lock=false <两tgz>`退出0，见`evidence/install-complete.log`。正式包外`C-F3-types.mts`沿原公开types编译exit0，见`evidence/consumer-types-final.log`。未publish/install到原工作树，不称部署。

`evidence/source-package-correspondence.json`实际脚本exit0：当前9文件与隔离源直接逐字比较`mismatched=[]`；受影响compiled JS/两个动态入口、installed SDK a2a.js及最终README比较`packageMismatched=[]`。没有计算文件校验值。新包包含D领域投影和A import修复，非以旧包冒新源。旧`/tmp/pilotdeck-F234-e109-E`全部工件保留；此前24个生产TS与旧source逐字对应已核，但只作旧版证据。

## V1–V5 原条款到实际调用

权威沿`module-entity-contract.zh.md`主题索引的communication/replacement/entity-query/types/A2A/projection/UNI-01–08、ACP合同及phase0原来源。历史试点段落“SDK entities/A2A缺失”不覆盖后续原验收实现；SDK发行版本不冒协议版本。以下符合只限当前源码与列明profile。

| 原条款/范围 | 实际caller、owner、出口 | 本轮结论与证据/限制 |
| --- | --- | --- |
| P0-10/11/12，MF-01–11；M09、M17、M19–21；X10/11/12/15 | `createLocalGateway`原assembly records→`validateModuleAssembly`，`ProjectRuntimeResourcesBundle`在provider acquire前核依赖/必需能力，`ProjectRuntimeRegistry`管理project generation/lease，`LocalGatewayBootResources`管原root rollback/dispose；Hook bus订阅由原subscription.dispose移除 | 复用phase1对应capability/bail/serial/scope/drain门禁、phase2 O1原Gateway跨reload2/2、phase3 activation7/7及reload6/6。声明不提供任意活跃实例热替换；本轮CLI安装四进程正常退出。非全provider/全版本矩阵。 |
| P0-08/09，X12/15；原E01/03/05/06/07/12/18/23/26 | 原Gateway run/operation registry→SDK transport/client；SDK只映射原结果/recovery seq，`SessionA2AOperation`调用A原admit/append，B finite consumer，不自建业务history或二次重试 | phase1/2原scope/gap/尾错/unknown/初始化guard及SDK controls10/10原件复用；本轮A2A commit/cancel unknown保任务身份，cold已确认状态不mint执行。旧peer/非合作远端完整drain仍不据此通过。 |
| P0-20/21，UNI02/03/04/05/06/07/08；原E10/19/20/21/25 | root唯一`RuntimeEntityStore`注入原C RouterUsageObserver、D execution tracking；`createEntityQuery`逐页先authorizer，再scope-bound resolver；native source原storage load/dispose只读，stats source读C原journal，SDK `entities_query_v2`协商后同Gateway查询 | 已读真实装配/来源/授权/分页/缺源/cursor路径；复用phase2最终host-commit14/14、delivery5/5、C+D真实共享sink2/2，且本轮原日志存在。query保completeness/reasons，来源缺失明确unavailable、内存process_local、旧cursor进程重启不可用。不是所有实体已接入或完整历史SLA；D坏领域record查询保持incomplete由原D新2/2和strict0签收，SDK reasons:string[]兼容。 |
| P0-22/23/24/25，X09/14/15 | Registry→A原fork/load/commit与原dialog journal；SDK/web只透传分层恢复/activation；stdio传递原deadline和显式requestMaxOutputTokens，Loop执行/B预算与D world不由adapter接管 | 复用phase3 recovery8/8、dialog12/12、deadline4/4、output-cap5/5、activation7/7和reload6/6原log（当前均存在）；本轮未改这些算法。auxiliary files完整不等world恢复，旧permission Promise不恢复；累计树预算F1不纳入，冻结旧版本/Linux/Windows不据本地green认证。 |
| P0-26/F2/F3，ACP stable1；官方SDK2.0.0 | installed `pilotdeck-acp`→`AcpStdioTransport`→`AcpGatewayAdapter`→root load/prepare→Registry→A原native storage，单次submit，B Gateway原iterator耗尽/取消确认；projector只读Gateway内容 | F2冷load不model/tool重放、历史先通知后load response、缺失/未决/损坏拒绝；本轮实际安装官方client重新验证load/继续、权限deny、cancel/EOF。MCP baseline stdio沿D原strict prepare；media/client fs/terminal等能力未广告。无旧session无scope兼容保证。 |
| P0-27/F4，A2A native1.0 JSONRPC；官方SDK1.3.0 | installed server→原Scope→原GatewayTurnExecution→A原`admitServerTask/appendServerTaskEvent/readServerTask`；远端client→A原live admission/observation→B finite；mapper纯转换四Part不fetch/decode | 当前send/get/cancel/stream/subscribe五方法所选安装链通过；同context多task独立、historyLength、raw URLsafe不补padding/data null保留。permissions pending在D原Gateway，server不重建；未知效果不重发。冷未决task续接明确不支持，不能以拒绝正确记恢复成功。 |
| P0-27、V4、authority-types，SDK已声明字段 | public `createA2AClient`的getCard/send/get/cancel/stream→包内unknown type guards；metadata/strings/status/identity/Card全声明字段核验；未知index-signature扩展仍opaque | C17个真实坏shape反例+1合法保留正例修后独立18/18、strict0。getCard移除无证明as断言。合法数据不规范化，不将此局部核验扩为所有可选A2A语义/URL/时间格式认证。 |

## V3 状态容器与唯一实现

| 容器/写者/寿命 | 来源与用途、失效与清理 | 归属判断 |
| --- | --- | --- |
| ACP `bindings/preparing/permissions/seenPermissions`，adapter/transport | 单连接绑定/准备/权限交付Promise；prompt原Gateway，异常置uncertain；stop/dispose等待原handler/update/adapter清理，不缓存业务历史 | 合法连接状态。seenPermissions只防本连接重复答复；不是规则store/恢复请求。 |
| A2A `active/subscribers/requests/releases/sessionClosures/blocks`，server | active为本进程执行与Bridge句柄，finished后released清subscriber并原Bridge/session allSettled；blocks为单run Gateway文本投影；requests/release跟踪退出；sessionClosures按task memoize关闭Promise至server释放 | 不作为native任务权威。sessionClosures按进程保留是资源去重缓存，未声明无限请求下容量SLA；query永远读facts。原binding.runId为整task起源锚，后续fact.runId为实际事件run关联，不将二者冒同一turn。 |
| 新`decisionPending/eventGate/projectionFailure`，同Active | 同task并发决策同步占位；Bridge delivery前挡后续事件，facts成功才释放；失败先置projectionFailure再release，exact cancel后等released，finally移除gate | 仅原执行事件与事实顺序屏障，不新增决策队列/权限store；D原Bridge唯一验证shape/live/request/binding。 |
| Registry `serverFactWriters`及load/prepare Sets | Map指向A原Factory storage/writer和原tail，unregister删并等tail；Sets仅准备/验证暂态；generation/lease沿原Registry | 无第二storage/factory owner。cold read不acquire live资格；本轮删除server从cold status新造run的路径。 |
| Host client `pending/disposal`、SDK `controllers/card` | 在途IO句柄/timeout/listener/reader finally释放；card只作发现缓存，dispose关接单/abort；prepared live执行由A admission原closure共享一次 | 无自动resend或remote task库。remote结果未知与本地release未知分别保留。 |
| entity query cursor key、source aliases及root store | key仅当前root进程；每页授权并绑定project/session/actor/filter/source/limit；原source持有事实；store是原RuntimeRecord观测副本 | 不是业务commit/恢复账本，query不写回owner、不同source不静默合并。 |

A实际发现Observation→Client→Observation运行环，现两request validators唯一实现移纯Mapper，Client保旧re-export，Observation只runtime import Mapper；Mapper回Client全部type-only。A独立18/18、strict0、emit import图0，Mapper emitted runtime imports=[]且Client export===Mapper；E原Host响应四Part也实际通过。私有`exact`响应辅助函数恢复，未复制request校验算法。

## V5 规范与修复证据

已实际读仓库AGENTS、Google TS的unknown/any、类型断言与exception章节，以及Clean Code TS Error Handling（Always use Error、Don't ignore caught errors/rejected promises）。沿既有风格，不改工具链/全仓格式。当前生产差异无新any/ts-ignore；type-only import消环，未知wire先narrowing，custom Error/AggregateError保cause，原Promise屏障finally释放。两个已批准helper仍沿既有RuntimeObservation/logger/console/stderr，不新增日志后端；对外诊断脱敏与业务原异常对象分开，失败兜底非递归。现有协议测试partial Gateway fixture用unknown cast，因仅提供该入口所需Port且动态验证调用，非生产不安全断言。未对原全仓历史断言给无问题保证。

1. 权限答复原顺序先写message/WORKING再Bridge校验，真实首次新案exit1显示原native entries增加；修后invalid choice/live列表无该request（不是实际timer expiry）均零delivery/零新facts，waiting保留。新增并发busy也在delivery前拒、facts=before，合法deny仅delivery一次后完成。
2. delivery成功但message或WORKING提交失败：gate挡terminal先行，projectionFailure令原consumer unknown；先cancel后released分序allSettled，把原cause、cancel、cleanup错误统一保留并附taskId。D/B有限源码复签；新增两故障案含closeSession拒绝均wire/query unknown、Bridge disconnect/session close均尝试、retry拒绝不重发。
3. cold首fixture未realpath，因macOS/tmp与/private/tmp scope不符而失败，不作产品red；修fixture后SUBMITTED/WORKING真实反例0/2、exit1（`/tmp/E-phase5-cold-pending-red-valid.log`）。修后四coldstate零prepare/submit/append、原entries不变且GetTask保last-known；warm exact permission正例保留。A/B/D/协调按实际唯一permission producer及无普通等待consumer/释放事实确认支持边界，B旧裸INPUT fixture仅身份测试已由原writer改为拒绝，不保矛盾PASS。
4. SDK17个坏shape原缺拒绝（C首18项2pass16fail，stream修掉首事件假绿后单例仍真实red）；原E修validators后C独立18/18/strict0。未知扩展保留，不以更严格字段校验补造remote能力。

精确最终动态：`/tmp/E-phase5-permission-host-final.log`4/4 exit0（Host四Part+原权限三案）；后并发/helper专项`/tmp/E-phase5-permission-helper-final.log`4/4 exit0（含helper1案，非额外四个Host）；cold增加后`/tmp/E-phase5-permission-cold-final.log`7/7 exit0、`/tmp/E-phase5-permission-strict.log`递归strict exit0。不同轮不累加。B改原第三案参数化四cold状态，定向1/1 exit0、同入口strict0（B.md实际出口），不重跑原另两案。A/C/D各自门禁只按其原owner记录，不冒E自测。E scoped `git diff --check`exit0。

## V6 最后必要联合出口

实际命令：Node22清NODE_OPTIONS，`E_F234_CONSUMER=/tmp/pilotdeck-phase5-E-raCurj/consumer E_OFFICIAL_TOOLS_ROOT=/tmp/pilotdeck-gap-acceptance-20261021-E/tools E_ACCEPTANCE_EVIDENCE=/tmp/pilotdeck-phase5-E-raCurj/evidence node --import tsx --test tests/gap-acceptance/E-F234-installed.spec.ts`。

最后`evidence/installed-complete.log` **1/1、0fail/cancel/skip/todo、exit0**；`E-F234-installed.json`实际root=`/private/tmp/E-F234-installed-duh5U7`，2个ACP+2个A2A installed bin进程均code0，localhost确定性model21请求。官方ACP冷load/历史/继续/deny/cancel/EOF，官方A2A五方法、公开installed SDK、四Part、permission followup、scope拒绝、重启cold query均所选链通过。没有向外部模型发请求，历史外部累计15POST/费用unknown未重置。

保留首轮真实安装失败：本轮CLI build遗漏按路径动态启动的sidecar/default-factory（非TS静态import），实际首ACP prompt因MODULE_NOT_FOUND返回unknown，进程exit1；原现场`/private/tmp/E-F234-installed-3qgqfI`、`evidence/{installed-missing-sidecar.log,E-F234-installed-missing-sidecar.json}`完整保留。补**当前源码原两个入口**strict编译再prepare/pack/offline install后同driver通过，无生产侧绕过。首次consumer-types因临时证据脚本语法错误尚未复制输入而exit2，修证据脚本后同原公开types入口exit0；不把这些fixture/build失败登记成产品修复。

## 准确剩余与交接

本组有界源码/实体来源/唯一实现/AGENTS复核及必要本地安装验证已交；当前存在明确能力限制：冷态未决A2A task续接、普通text task followup、AUTH task continuation未实现；只查询last-known，不mint新run。新无旧taskId独立任务沿正常准入。此项不能记“恢复验收通过”，整体F4/阶段5结论归协调按原必需范围裁决。

原phase2/3日志在本轮已核存在并读实际末尾；空strict log仅配原owner实际exit复用，不伪称新执行。保留全provider/完整旧版本/自然crash与非合作远端drain/生产浏览器与StaffDeck服务/部署等原外部或更广证据边界，未重跑或扩大验收。F1不做、Windows/旧sidecar暂缓、UI/模型remote Provider不纳入本轮。A/B/C/D已直接收到最终source/包/退出工件，本组只写本表，协调归并总baseline/matrix/findings/closeout；不提交、推送、发布或部署。
