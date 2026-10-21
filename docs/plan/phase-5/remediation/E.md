# 缺口补齐 E组

职责：原server/client/SDK/Registry/CLI/打包：接A/B/D真实等待producer/消费与恢复准入，完成普通text followup、AUTH continuation和可恢复冷等待；公开例子与新安装联合验收、P0-31产品入口/发布证据映射。

状态：原E A2A有界实现与验收已交付；本轮追加四项已实现，新增安装SDK四入口4/4、定向strict0与原fork受影响5/5已收实际exit0，最终来源隔离复验1/1/strict0且A/D原owner只读有限复签已收，E写入冻结交协调。这里逐条闭合记录满足/不足/限制及负责角色，不将全版本/发行等不足写成满足，不代全局签收。沿execution-discipline，保留cb71+阶段5dirty、原lock/shared输出。

## 精确写集

追加目标（2026-10-21）：实查goal=null后创建无预算active有界目标；中断后实查工具为paused，本次协调明确继续，未造替代goal。准确追加生产写集：`src/web/{client/protocol.ts,server/forkSession.ts}`、`src/cli/{GatewaySessionHistoryBundle,createLocalGateway,ProjectSessionFactory,ProjectRuntimeRegistry,ProjectRuntimeResourcesBundle}.ts`、`src/gateway/{protocol/{types,frames}.ts,server/GatewayWsConnection.ts,client/{InProcessGateway,RemoteGateway}.ts}`、`packages/sdk/src/{types,client,index}.ts`及`src/agent/runtime/observation/EntityTracking.ts`；`packages/sdk/README.md`同步公开边界。`ProjectSessionRuntimeBundle.ts`为原轮写集，本追加未改它。新增`tests/session/E-remediation-rewind-partial.spec.ts`、`tests/gap-acceptance/E-remediation-{fork-files,fork-operation,handle-source}.spec.ts`及原chain fixture的独立provider/真实WS丢响应/installed SDK选择。A唯一原fork Port/Node及SessionForkOperation原transcript事实、ForkFileCheckpoint与Handle/createAgentSession producer，D唯一bounded sandbox key及Host/Nsjail消费者；E只在Resources调用D helper。Handle只process-local agent.handle，不加私有store或durable全历史；cold父消费专项归A。旧green安装/browser不重跑。

稳定追加工件目录：`/Users/a1/.codex/artifacts/pilotdeck-four-gaps-20261021/E`。此前`/tmp/pilotdeck-remediation-E-yfX8pO`及script在追加期间外部消失，原因未知；上文旧包/browser日志是此前实际执行并已读取的历史证据，现不可读，不能声称已搬迁或重建原件。本追加独立SDK build/pack/offline install产生新包与四项受影响入口证据，不代替整产品CLI/browser重新认证。

补登公开示例修复：`packages/sdk/examples/{README.md,last-turn-replacement.mjs,a2a-continuation.mjs}`，前两处修C实际包外失败与过期说明。两个catch helper路径获用户明确批准，当前已存在；实查宿主沿已有RuntimeObservation/injected logger或stderr，SDK包内独立stderr/browser console，均不新增日志后端且logger失败非递归兜底。本追加未改helper。

补登`packages/sdk/examples/browser-dialog.mjs`：C只读发现其过滤过期assistant事件名，沿公开SDK声明修为assistant.message；不称已完成真实浏览器验收。

补登`packages/sdk/examples/task-budget.mjs`：C包外脚本完成模型后10s仍不退出，补原run.close的finally释放hook资源，保持原budget语义。

补登`src/web/server/replaceLastTurn.ts`：C真实公开replacement例触发原settlement retention拒绝，A定位plan丢旧轮已结算事实，由E保留原settlement身份与payload后按原rewrite链排列，A原guard不放宽。

补登`src/gateway/permission/createGatewayPermissionHook.ts`及原`src/gateway/protocol/types.ts`唯一writer：只把原hookInput.toolCallId投影到permission_request，供执行中permission候选精确绑定原tool_call，不按toolName推断。

补登`packages/sdk/examples/terminal-dialog.mjs`：真实stdin回答后已completed但hook资源仍留活，补finally关闭原run，C复验退出。

补登`packages/sdk/examples/mcp-resource.mjs`：非法简写schema导致真实tools/list抛，改原MCP要求object JSON schema；auto仍保守ask，示例显式仅准ticket工具回调，未改SDK接受非法输入。

验收界限更新：①首次prepare/submit前not_started等待冷恢复→首次执行已实现；②执行中INPUT_REQUIRED/工具权限等待已由真实producer和原native release证据闭合所选路径；③A2A 1.0终态task不得继续收消息，原COMPLETED→新run试验撤销，不记规范PASS。后续请求保留contextId并referenceTaskIds关联旧task，创建独立task/session；不自动复制历史或重放效果。旧无descriptor或unknown仍拒绝。

文档仅本E.md；原E生产候选为`src/adapters/a2a/A2AServer.ts`、`src/cli/{ProjectRuntimeRegistry,createLocalGateway,pilotdeck-a2a}.ts`、`src/gateway/protocol/types.ts`、`packages/sdk/src/a2a.ts`、`packages/protocols/README.md`，依实际合同必要才改，不提前扩面。新增定向测试`tests/adapters/a2a/E-remediation-continuation.spec.ts`及受影响安装driver`tests/gap-acceptance/E-F234-installed.spec.ts`，新增公开例子`packages/sdk/examples/a2a-continuation.ts`。A原持久facts/commit、B原执行/等待producer、D原权限/auth owner均只读对齐后由原writer实现；共享协议原types由E唯一写，先准确签名后动。打包沿原script，所有编译/安装tmp，不写shared dist/node_modules。P0-31先原来源逐行列证据，不改总矩阵/closeout。

## 最终实现与验收边界

最终源码包根为`/tmp/pilotdeck-remediation-E-yfX8pO`，HEAD `cb71a0b68642c0c0ea2e7c532b96e83f03cfb8d3`加`snapshot.json`所列dirty源码，未包含dirty lock。`source`独立编译memory/SDK/四个CLI动态入口，原prepare脚本生成protocols包，两个tgz在`consumer`实际offline安装。`evidence/package-final.log`和`package-repack.log`均exit0，`source-package-correspondence.json`逐文件直接对照`mismatches=[]`。包含A最终非终态publish guard、B插件read_skill绑定及SOP node持久owner修复。最后重pack仅README、MCP示例和验收driver更新，生产dist保持该轮编译结果；没有发布或部署。

E server仅消费A原事实：首次等待在prepare前写入；执行中input/permission先publish pending，再exact cancel、耗尽、close、由A核验原native terminal事实后release。仅fresh consume可prepare新run。Registry短写复用原storage的restore/commit/dispose及串行tail，不建第二账本；鲜session先初始化可信project scope并保留原admission。D策略验证input/permission/auth，AUTH独立header proof不入history。permission release要求原目标deny、permission_required error、aborted及cancelled闭合；冷allow只授权新文本turn，新M15仍需全新决定。

本轮定向证据：

- E `E-phase5-permission-facts` 7/7；`E-remediation-continuation`实际input→pending→cancel/EOF/release→root冷重建→consume一次→completed、终态拒绝、新context task 1/1，`/tmp/E-remediation-executing-standard.log`。replacement保留原settlement identities的provider测试3/3，`/tmp/E-remediation-replacement-provider.log`。
- A原input facts 11/11、permission facts及缺result零append负例；最终受影响2/2+strict0，`/tmp/pilotdeck-phase5-A-YTSzZ6/A-remediation-final-affected.tap`。A已实读D真实cold工具工件与replacement例，不代签最终包。
- B admission5/5；before_save/after_save release失败2/2保留unknown且零新send；原runtime input1/1、permission1/1；terminal固定/new task1/1。B实际StaffDeck HTTP1/1、SOP TCP2/2及composition4/4；正式审批ABI为历史已解阻，最终审批restart1/1及strict0见下，不再列当前阻塞。
- D真实cold permission1/1，`/tmp/pilotdeck-D-remediation-cold-permission.log`及`/tmp/pilotdeck-D-remediation-native/D-cold-tool-permission.json`：旧wait terminal_drained、writes0，cold新turn重新M15后writes1、model3/prepares2、creates4/disposals4、lease0、consume1，旧run不改。A/B均只读有限复签。
- 最终安装`E-F234-installed.spec.ts`1/1，`evidence/installed-final.log`及`E-F234-installed.json`：实际installed bins、官方ACP/A2A SDK和installed public SDK；ACP冷load/history/continue/deny/cancel/EOF；A2A五方法、四Part、scope/权限拒绝、冷查询；新增input/permission/auth各实际不同PID冷启动，等待与冷查询零model，续接completed，终态重复拒绝。AUTH仅server bearer负例零执行；独立proof才消费。
- C最终consumer媒体1/1（`/tmp/C-final-installed-media-fixed.log`）、host等待6项+executing input/permission2项共8/8（`/tmp/C-final-installed-a2a-fixed.log`）、A2A三kind公开子进程1/1已回报。12个Node例按前5、budget+permission、后4、MCP单例分段验收，各子进程exit0；不是一次TAP 12/12。最终MCP例`/tmp/C-final-installed-mcp-tool.log`1/1，真实handler正文进入model2；budget精确unknown-cost/agent_unsupported_feature/model1停止，不冒已知价格计费通过。C最终详情与工件前缀见`C.md`。
- 真实Native浏览器1/1，`evidence/browser-native-node22.log`与同名目录report/screenshot。首轮`browser-native-diagnostic.log:24-40`明确shared better-sqlite3 ABI141/Node22需要127；独立`/tmp/E-remediation-node22-native`安装后只将隔离UI deps指向匹配版本，原shared依赖未重建。StaffDeck真实browser最终结果见下。
- B用该Node22 addon补原正式审批restart单案最终1/1、exit0，`/tmp/B-remediation-staffdeck-approval-final.log`：正式auth/bootstrap/publish、portable owner+正式StaffDeck+Gateway restart、same wait/revision、stale/wrong parent拒绝、duplicate批准、原node session及旧entries前缀保留、最终reply唯一。首轮503为fixture本地planner遗漏accounting([])，不是生产harness失败；另修旧metadata总数断言和cleanup。仅原fixture/test改动，snapshot-only追加两文件，不因测试重包产品。
- 正式审批最终strict0为`/tmp/B-remediation-staffdeck-approval-strict-final.log`。StaffDeck真实browser最终1/1、actual exit0，`evidence/browser-staffdeck-settled.log`及同目录report.json/result.json/g3-browser.png：真实formal账号/credential bootstrap、服务重启、runtime投影、知识库/SOP页面与设置、路由、卸载生命周期所选断言。StaffDeck checkout=`/Users/a1/Desktop/claw/openbmb/StaffDeck-final-accepted`、其backend/.venv/bin/python、原harness路径=`/Users/a1/Desktop/claw/openbmb/deepseek-harness-dsh-v0.1.2-alpha.2`；不据入口存在或本案通过认证harness本身执行、远端provider或完整版本。

browser诊断全过程保留：18790/18890是预存服务，PID3183/3065确认早于本轮，未停止；其HTML/health结果不归产品。后续先确认251xx等端口空闲；真实服务启动后原15s runtime Promise未及时处理触发runner退出，临时runner加显式catch/60s；原250ms settings计数对lazy挂载过早，改等待同testid visible 15s，保全部原强断言后通过。临时`/tmp/E-run-g3-browser.mjs`仅适配Playwright import、错误输出与等待，不改生产源码。最后本轮启动进程均收实际退出，首次runner遗留的准确PGID33164已TERM；未操作预存服务。截图只签所选自动断言，StaffDeck首页仍可见重复工作流/知识库入口，未纳入本轮A2A修复也未声称全UI无缺陷。

## P0-31逐来源

| 来源 | 当前证据与结论 | 尚缺边界/负责角色 |
| --- | --- | --- |
| 总项P0-31（phase0:300-307） | 最终源码/安装出口及所选A2A/ACP、真实Native/StaffDeck browser、正式审批restart已复验；以下子项逐条保留强度 | 不将部分组合PASS签为全迁移；发布维护者另签实际发行/部署 |
| E L121（phase0:2526） | ME authority-projection:506–516；下表V1–V4列当前SDK run序号边界、ACP/A2A block身份、不可用媒体逐项证据 | 删除无定义的媒体×事件笛卡尔积；当前支持profile缺省不是任意URL抓取/媒体原生理解，具体未支持见V4 |
| E L143（phase0:2616） | SDK SOP§13.4；旧端固定用户指定branch `standalone_alpha1_lantay@45838cf69f476edf8358617ab613698e0896fac5`。原双向握手/查询1/1；本次补真实默认Gateway文本执行双向2/2，`evidence/version-text-profile.log`及两方向JSON | 该指定branch即本轮旧端，不再索其他旧SDK。当前文本profile已验；新增可选事件沿K1及能力缺失拒绝沿原旧branch工件分别记，不冒跨版本所有方法。未另指定公开发行窗口，发行操作单列L151 |
| E L144（phase0:2621） | 原公开例同输入失败后修复：replacement runId/settlement、MCP schema/权限、terminal/budget close；原日志保留；等待release前后门禁和unknown负例 | 仅受影响回归，不声称全部实现整体parity；既有文档只读“不适用”不覆盖此次实现 |
| E L150（phase0:2651） | SDK SOP§13.3原十场景均已有阶段2分批固定输入，见`phase-2/P0-29-evidence.md:210–225`；本轮最终build/installed SDK/官方client/公开例及受影响回归另列 | 不要求为一次全套重新跑无影响green；§13.5同输入的比较限定原台账与本轮受影响合同，未声称一次覆盖所有原生算法。无泛称“全部fixture待验” |
| E L151（phase0:2656） | 原12个Node公开脚本已按各自预期实际执行，修复与当前README对应；SDK0.1.0-alpha.0/protocols0.1.0冻结于本地tgz。`package-repack-verified.log`exit0，新增直接比较installed examples及protocol README仍mismatches=[]，MCP末改确实在包内；C复制脚本到外部consumer再import公共SDK出口 | 浏览器dialog例单独由实际browser合同界定；未publish、未稳定发行认证、未deploy，实际发布单独验收 |
| E L268（phase0:2891） | C-ACT=ME:634–650；C-EXT=EX:24–135；UNI=ME:126–141。下表逐ID列已支持本地profile与未实现能力 | 不再保留“指定UNI格”等泛称；当前明确能力缺口与owner见末表，不从包安装成功改判能力支持 |

补登实际文件名为`packages/sdk/examples/a2a-continuation.mjs`（上文早期`.ts`为计划名）；MCP工具示例`mcp-tool.mjs`补精确lookup_status权限与finally await run.close，保持原生产权限默认。

## 收口逐断言核对

2026-10-21协调收口要求后再次实查`get_goal`返回`goal:null`；此前complete回执仅作历史，不写成当前active/blocked。未为只读映射新建替代goal。为确切本地缺证追加三个测试入口及原chain fixture公开`gatewayUrl`一字段，未改生产/包：`E-remediation-version-profile.spec.ts`双向2/2、`E-remediation-media-boundary.spec.ts`1/1、`E-remediation-loop-source.spec.ts`1/1，定向递归strict0。日志均在最终根`evidence/{version-text-profile,media-boundary,closeout-specific-strict,loop-source-profile,loop-source-profile-strict}.log`，实际exit0。media首次仅fixture limit1000违反SDK最大500，保留`media-boundary-fixture-limit.log`；Loop首次仅fixture manifest遗漏API2，保留`loop-source-profile-fixture-manifest.log`；修正后原强断言全过，不归产品缺陷。

| ID/原条款 | 当前适用profile及已有证据 | 确切尚未验断言/负责owner/本轮处置 |
| --- | --- | --- |
| V1：ME:506–516 快照边界 | 当前installed SDK→真实WS/default Gateway/native：新media-boundary案读`run_get.lastSeq`，`run_events(afterSeq=lastSeq)`空tail；从0重读连续1..lastSeq，唯一turn_completed，durable output=live；重复query model仍1 | 该API是run快照+分页事件，未承诺原子“session快照+watch”；不把不存在的watch能力当漏测。已实现run边界本轮已补，无待执行项，E |
| V2：ME:506–516 身份/冲突/终态 | 原SDK `E-phase1-run-recovery` scope/gap/冲突overlap/lastSeq，`E-phase2-run-output`5案同block snapshot替换；阶段2SDK10真实write1后断线→同run reattach，连续seq/越界gap/零重执行；ACP content10/10核相同文本异block、late delta、anonymous身份不足；A2A原artifact/eventId append-replace及cold query | 三个协议分别有边界，不能相互冒认证。本轮server终态固定/冷续接已另8项+installed进程链；无具体未覆盖且因本轮改动新增的身份分支，E/A |
| V3：ME:512 媒体不可用明确降级 | 最终C-media正向image/text/现存PDF/audio；新installed media-boundary负向missing text、missing image在原输入/模型请求出现Attachment diagnostics；opaque docx是注册path且明确需conversion，零read_file。缺文件不声称已解析/已检查 | 未认证模型回答质量；attachment的缺失诊断已在实际支持profile补齐，无需媒体×每类事件重跑，E，原resolver D/B |
| V4：媒体URL/不可支持类别 | A2A四Part URL仅原值reference、ACP URI不open，ACP media/path-only明确unsupported（原content10/10）；SDK附件公开类型为本地path或inline content，没有URL fetch参数 | SDK任意URL下载、PDF/audio native推理、操作系统EACCES自然权限失败均未由此测试承诺；前两是未提供能力，后者仅本轮缺文件同stat失败分支，未造EACCES自然故障认证。非本轮新增下载/推理目标，E/C |
| SDK§13.4 版本 | 指定旧branch双向真实默认Gateway/native文本模型1、工具0、history含question/answer且query无新model，2/2；原K1可选事件3/3；旧sidecar缺plugins/receipt能力先拒原工件仍保留 | optional事件测试是当前wire允许范围，不伪装旧端全部RPC。没有指定本轮必验但尚未执行的旧branch文本断言，不再要求另一个旧发行；E |
| SDK§13.3/§13.5（L144/150） | 原十场景逐项见阶段2表；同输入前后实际失败/修复台账P2，以及本轮replacement/permission/unknown/资源回归。最终SDK type/declaration build与公开exports/consumer已验 | 未执行“任意所有算法”全称无意义。当前协议修复没有改compaction算法，沿A既有原生证据；发行版/平台未授权扩大，E协调原A/B/C/D |
| C-ACT（ME:634–650） | project reload activation7/7（`/tmp/E-phase3-activation-final.log`）：published generation只在原stage完成后；失败保旧model；延期/restart/unchanged；reload6/6原lease与MCP代次。installed plugin例真skill正文model2 | 回执只project generation，不能把旧session自动切换或全部贡献effective标满足；本轮未新建这种能力，原B/E；两minor告警窗口仅未来废弃时适用，本轮无新增废弃，不作为待跑发行矩阵 |
| EXT-01 | 磁盘ESM plugin实际loader/Loop消费（`loop-plugins.spec.ts:134/217`）；最终公开plugins例真namespaced skill正文 | skills不是统一全部贡献事务；当前磁盘manifest/Loop APIv2 profile已具证，B，E消费 |
| EXT-02 | Loop重复plugin ID admission拒绝；原phase1/B 137/137含loop/lifecycle | 所有工具/命令贡献统一复合键事务尚非当前统一API；缺的是“不同类别同名与部分注册零残留”的统一入口能力，不是假定已有入口的漏测，B |
| EXT-03 | 部分create失败/逆序dispose原phase1 lifecycle11及loop；项目候选stage失败清理reload6/6 | factory返回前私有资源不可观察，不承诺任意插件私有网络资源；已返回owner资源范围已验，B/E |
| EXT-04；RESOURCE-03 | 本地host/sidecar选中id/version/API2 mismatch在model前拒绝；旧branch缺plugin能力原执行前拒 | 当前LoopPlugin协议没有required Port声明；本轮不从该条反向新增通用required Port schema。现有选中身份/API拒绝具证，未提供的通用必需Port协商单列为能力边界，不将不存在的声明当作漏测或必补实现；B协议/loader、E装配，不用ModuleAssembly冒签 |
| EXT-05 | phase1 late create/handler effect拒绝、dispose一次；reload旧lease/MCP隔离 | 1000ms bounded finish不证明任意外部Promise drained；当前声明的合作owner边界具证，非本轮新支持不合作私有网络；B/E |
| STATE-01 | A native JSONL→fresh storage/Factory副本；B最终17身份/受影响4项，JSON候选隔离 | 仅显式snapshot profile，不承诺插件隐藏句柄/Context别名。A/B |
| STATE-02 | B声明正safe version、相邻显式migrate/恰目标；future/非相邻/无迁移/非JSON在create前拒；A格式进程五案另属transcript | 当前显式迁移已验；无声明旧插件自校验，通用可选reset未提供。不另索冻结发行，B/A |
| STATE-03 | A原turn_result confirmed先于snapshot、save failure不发布；E recovery8/8真实Loop snapshot throw业务success/candidate0/save0，fresh一次 | 原生成功与恢复不完整明确分开，无本轮可执行漏项，A/B/E |
| STATE-04 | A listing metadata不能reappend旧snapshot位置；B error/abort/early close/快照失败无fresh；E旧peer缺candidate不重绑 | 未验“旧run异步snapshot候选在新scope提交后迟到”的跨owner持久race；当前同步snapshot生成+原writer关闭fence不提供该异步发布入口，不为假接口造测。若开放异步候选必须先由A/B定义身份/保存准入 |
| STATE-05；SESSION-03 | `/tmp/pilotdeck-phase3-E-recovery-final-20261020.log`8/8：state7/99，三个cut冷Factory=7/7/undefined、晚99不泄漏、run assert.fail、源不变 | 本地已支持三cut已验，不推任意世界/所有历史点；A持久/B插件/E fork消费 |
| SESSION-01/02 | E native fork新身份/副本/源不变；A原native compaction/cold Context26+recorder4、phase2 step closure3+增量1，各按原工件独立 | 不把插件8项称压缩全工具批次组合；当前默认完整配对位置沿原guard，A/B/E |
| SESSION-04 | EX:84–96；公开Query.rewindFiles冷Gateway实际conflict不覆盖、missing一份而另一份成功；显式fork restoreFiles消费A精确before-user-turn checkpoint，沿D原目标lease/Fs/FileHistoryStore独立恢复。新installed四案中对应两案通过，源码各1/1；D已只读有限签认 | 结果明确partial/tracked_only/complete=false，untracked历史未知、world unavailable；assistant/resumeAt位置拒用before快照，shared folder拒恢复。fork成功断言target before/source after/untracked current；conflict断言source external edit不变；missing仅断言missing1/filesChanged=[]，未额外断言source bytes。native adapter替OS handle，不签真实Linux namespace或完整历史树 |
| SESSION-05 | EX:88/90/94–96；SDK/Web/Gateway稳定operationId及queryForkOperation接A原source transcript planned/completed事实。真实WS完成后断开丢响应，fresh Gateway冷query原target、同payload返回同target、冲突拒绝、无第二目录。installed四案对应1案通过；新增更晚cut隔离复验1/1与strict0 | A复签发现metadata删后runtimeCommit.input仍带源fact，E已修纯operation entry drop、mixed保业务删receipt及同来源receipt清理，parent接回删除祖先；raw target断言无源operation/receipt、业务metadata在、其他commit在、source bytes不变。pending/unknown不重执行；A最终只读复签确认此缺口闭合。不建第二store，不把文件/world分层不足称全恢复 |
| RESOURCE-01/02 | `/tmp/E-phase3-identity-final.log`31/31证明commands/skills的project覆盖与body快照、空数组/relative路径/native空筛选；新`loop-source-profile.log`1/1真实全局same1.0/项目same2.0磁盘manifest→resolve→ESM load/create只选项目entry | 新案补此前Loop同名选择独立证据空缺，strict0；B旧复现脚本不能代本案执行。仍不冒统一所有贡献清单；旧discovery8/9失败日志不作最终绿，B/E |
| RESOURCE-04/05 | activation7/reload6：stage失败旧model可调用、retired lease原绑定、MCP旧/新session代次、最后lease释放；command旧body snapshot沿identity31 | 当前三个实际consumer已验；任意插件私有网络Promise不属声明可drain资源，B/E |

### UNI原格明确映射

原格来自E coverage:235–243（phase0对应各模块原行），规则ME:126–141；以下只补原有证据不足列，不将模块合成PASS。已定位E-01..26由阶段1/2原finding对应处置，不能把旧表FAIL当本轮新漏测重复跑。

| 原格 | 当前证据/实际scope | 确切未覆盖与处置 |
| --- | --- | --- |
| M17 UNI-02/08 | C stats+D execution同sink2/2；A119原Gateway→host unit+native commit同store14项，normal/entity sink throw/trace throw/ack-loss写1，E `E-phase2-host-commit-entity.spec.ts`；A已回收实读 | “全owner”删除；此三领域明确scope已有证，不宣称其他未声明source自动接线，E/A/C/D |
| M20 UNI-04 | 现sourceId选择native durable/session、C stats、process live；caller cursor限定进程，缺source unavailable。旧branch双向查询/文本2/2本轮补 | 未给旧branch造新entities_v2能力；无capability先拒是合同，不是假历史。未指定其他旧source版本，E各source owner |
| M21.a UNI-05（非M21.a.1/.2） | A新增真实Manager/Host/stdio child入父Inbox，claim前退出后fresh父实际消费原pending，turn_started.inboxItemId及父result各1、二次cold无pending、child bytes/effects不变；稳定A/parent-cold.tap实际1/1，E已读 | 补齐原cold只读不能代消费的缺证。没有新增独立子通知业务ack/query/跨重启重投协议；本例仅签原父Inbox支持的cold消费一次，A原owner |
| M21.a UNI-06 | ME:130–131/343–344；A Handle真实created/draining/disposed emit原RuntimeObservation，E Factory/root共享RuntimeEntityStore及原公开query接agent.handle。installed实际三事件同producer/handle，scope受原公开投影；fresh Gateway无历史且明确unavailable | 明确memory/process_local及memory_history_process_local；A原owner测试另验retention、sink失败、同session新Handle不同身份。非durable全历史，cold回entity_history_unavailable，不建私有store、不冒无限历史SLA |
| M21.b UNI-05/06/07/08 | 原native run身份、lease/drain；本轮executing input/permission pending→exact cancel/EOF→terminal_drained→fresh consume/unknown；最终installed跨PID三kind及正式审批restart原wait/revision | 这些当前profile已验；不把普通native工具Promise在自然crash后继续恢复计支持。无本轮待执行的已声明等待路径，A/B/D/E |

### 明确本地剩余清单

本次三个定向补证已完成：指定旧branch真实文本双向2/2、installed SDK不可用附件及run序号边界1/1、Loop同名磁盘ESM选择1/1，dynamic/strict均实际exit0；其余green不重跑，测试只登记snapshot、不重编生产包。

A核原文指出的四项本地缺口已按原owner实现并补证，依据remediation/README:3/15/17/19继续执行而非仅改unsupported。新SDK独立build/pack/offline install均实际exit0，`installed-four-gaps.log`四案4/4、`strict-delivery.log`0、`fork-affected-regression.log`5/5；A cold父实际消费专项另1/1。最终Web operation来源隔离修改后只重验`installed-operation-isolation-final.log`1/1及`strict-operation-isolation-final.log`0，SDK源码未变所以复用原安装包，Gateway/Web为当前源码，不称新整产品包或browser认证。A/D只读有限复签按各自边界登记，不宣告E全项或P0-31完成。通用required Port声明及独立通知业务ack未由原profile反向新增；发行/publish/deploy、Windows/用户暂缓旧sidecar、真实远端provider另列。首页重复入口保范围外UI残余。

最终追加证据：稳定E根的`sdk-build.log`/`sdk-pack.log`/`sdk-install.log`对应`pilotdeck-sdk-0.1.0-alpha.0.tgz`及`consumer/public.mjs`。`fork-files.json`现由installed四案运行覆盖（3sDAeo根），与`fork-files-final.log`源码u2Sqb5根不是同次；creates10=disposals10/model3。`fork-operation.json`现由最后隔离1/1运行覆盖，新增真实第二轮后model2；不可仍称该JSON model1。`handle-source.json`和`rewind-partial.json`对应installed四案。隔离首轮red为测试after清理早于storage.dispose及TS窄化，原`installed-operation-isolation.log`/`strict-operation-isolation.log`保留；修正fixture后最终1/1和strict0。D长key定向3/3及含原回归10/10、strict0由D稳定目录另出，未混算入E四案。旧/tmp工件消失的事实不以新工件替代或伪造复制。

A最终只读有限复签（无编辑/重跑）：实读Web投影与原saveFact、最终1/1 TAP并独立解析本次JSON，cold completed/duplicate同target、planned/completed各1，目标operation metadata0及源receipt/operationId均不在，mixed业务metadata在且无receipt，其他commit7条，model2。确认当前before-user checkpoint独立plan/partial、原持久operation+WS ack-loss冷query、Handle root共享sink/process-local三接缝无阻止本profile签收的问题。strict0依据E已收实际进程exit，不以空日志推断。D有限签认仍仅目标tracked恢复，不扩大Linux/nsjail、完整历史树/world、远端provider或发行部署。E已停写，后续用户授权集成由协调按其顺序执行，本聊天未commit/merge/push/publish/deploy。
