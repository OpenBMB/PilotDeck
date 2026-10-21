# 缺口补齐 A组

职责：原Factory/Transcript/Observation/Storage：持久等待原因、可恢复描述及原commit准入；冷读必须有真实producer与释放/效果事实。另负责P0-31 fork/恢复/辅助产物原来源逐项证据。

状态：本组有界目标已实际update_goal(complete)，无预算。基线cb71a0b68加阶段5现有dirty全部保留，原轮证据不覆盖；本轮实现、生产接缝有限复签与逐来源证据已收齐，不代全局签收或E最终包验收。

## 精确写集

本表；原A生产`src/session/events/A2AObservation.ts`、`src/session/transcript/TranscriptEntry.ts`、`src/session/events/SessionEventDomainValidation.ts`（若原实际文件同责校验需改）、`src/session/storage/ProjectSessionStorage.ts`、`src/session/resume/resumeAgentSession.ts`、`src/session/index.ts`及`src/cli/ProjectSessionFactory.ts`。先锁真实producer/释放/权限auth合同，仅修改落实该合同必需入口；原B运行/E Server Registry/D权限各自writer，不抢写。具体新增事实名称/准确校验文件在实读后补记。

首批已与B/C/D/E锁定真实pre-submit host admission profile；实际生产写集仅原`A2AObservation.ts`扩展原server event联合和publish/consume/view，TranscriptEntry已经type-only引用该联合，无需重复DTO或改schema switch。实际domain校验文件为`SessionDomainValidation.ts`，只复用不写。wait含waitId/kind/requestId/sourceMessageId/sourceRunId/createdAt/expiresAt/request，release仅`not_started`；原admit后、任何prepare/submit前真实host policy产生，A核原history source及此前无native执行。原工具warm许可不变，不冒已执行run的跨重启恢复。消费原commit固定wait operation、同消息幂等、一次fresh可启动；proof由D在消费前验证且不落盘。

专项新增`tests/session/A-remediation-wait-facts.spec.ts`及必要`tests/session/fixtures/A-remediation-wait-worker.ts`；P0-31 fork/恢复/辅助产物只复用未变工件，缺具体反例/入口时新增A原owner测试并先登记。独立/tmp执行，不写原安装/shared dist，不自动提交推送部署。

## 顺序

1. 与B/E/D/C锁真实普通input、permission、AUTH producer、旧run结束/释放证明、冷恢复与新一次消费合同。
2. 沿原Transcript/commit实现新增完整wait/消费事实；旧无事实、unknown继续拒绝；串行化仍沿原session writer，不加第二ledger。
3. 原事实正负/跨进程冷读验证；两端真实producer由原owner执行并交A复签，类型与公开SDK沿E/C。
4. 原P0-31 fork/恢复/辅助产物逐来源对到实际可执行证据和准确限制，完成有界目标后才complete。

## 追加真实执行等待与完成后输入

协调确认沿本轮原A2AObservation和已登记专项继续最小扩展。②原wait新增pending候选，不授consume；独立wait_released事件由releaseServerTaskWait核真实native turn_result、原operation ledger终态及无开放执行，再保存terminal_drained引用；消费重核原引用。③admitServerTaskNextInput独立一次commit绑定上一completed native run，非旧run重试，failed/cancelled不作completed。准确native run/turn/operation来源先与B/E对齐，不以server status替代。读/写/幂等仍原Transcript和Registry writer，无第二资格store。

本轮pre-submit原事实及scope受影响联合29/29、strict0；随后修复consume在原terminal/unknown后仍可查询完全相同消费commit（only already_consumed原run/receipt，绝不fresh），新增专项后9/9、strict0。日志在`/tmp/pilotdeck-phase5-A-YTSzZ6/A-remediation-facts-scope-final.tap`、`A-remediation-facts-scope-strict.log`、`A-remediation-wait-terminal.tap`、`A-remediation-wait-terminal-strict.log`；不合算成一轮38测试。

C包外原last-turn-replacement示例确认新raw格式与logical原entries比较失败；协调批准最小追加原A `src/session/replacement/NodeProjectSessionReplacementPort.ts`及现有`tests/session/A-phase1-native-recovery.spec.ts`。复用原TranscriptFormat decode统一raw/logical，只移除已知存储格式字段；未来格式/parse错误不吞，真实内容变化继续拒绝，原backup保持原bytes。

## 当前事实合同与定向结果

执行中真实input候选`release:{kind:"pending"}`先持久，原同run/tool_call必须存在且无turn_result；不可consume。E只在原exact cancel正常确认、GatewayTurnExecution.finished为terminal且EOF、bridge/session清理均成功后调用`releaseServerTaskWait`。A从原日志derive唯一turn_result entryId及同run原operation terminal entryIds；复用原domain/SessionAgentLoopOperationLedger核所有turn closed、无pending Inbox、原ledger全部known terminal，目标aborted_streaming/aborted_tools且cancelled。保存独立`wait_released`的terminal_drained及exact cancellation。read按release发生的原前缀重核；fresh consume核当前原日志，旧状态不授资格。currentRunId/currentMessageId仅原admit/consume投影，无第二ledger或执行资格缓存。

执行中permission追加同一pending/release API：publish核原tool_call与permission_started的toolCallId/toolName/operationId，且目标尚无permission_completed/failed/tool_result或tool_result_message。release仅接受唯一原permission_completed.decision=deny、无permission_failed，匹配原tool_result_message目标isError/raw.type=error/raw.error.code=permission_required，再核上述native取消终态。allow只表示新输入重新走M15，不恢复旧bus/Promise/rule/grant；D校验原requestId，A不持久proof。原B真实工件`/tmp/B-remediation-runtime/B-permission-release.json`已实读核对上述字段，不扩大未证error code。

标准纠正：原③同terminal task的next_input实验曾本地13/13/strict0，但C核冻结A2A1.0 §3.1.1/3.1.2后协调否决。A已删除该尚未交付event/API/reader推进及两专属测试；不当成标准支持或当前最终green。终态新问题由E原new task admit，客户端不带taskId、保contextId/referenceTaskIds；不自动复制其他session transcript或推断授权历史。共享currentRunId/currentMessageId仅②需要而保留。

当前最终A专项`A-remediation-standard-final.tap` **11/11 exit0**，`A-remediation-standard-final-strict.log` **exit0**，包含原not_started/幂等/跨进程/失败、terminal/unknown原commit只读already、pending取消释放后cold consume、未知ledger/错误cancel拒绝。追加permission定向`A-remediation-permission-first.tap` **1/1 exit0**、`A-remediation-permission-strict.log` **exit0**，denied通过、allowed及缺result拒绝且不追加资格。12个当前测试身份分批11+1，不冒一次全套；首次permission之前11项的严格检查失败仅测试tool call误用arguments，改原input后通过，生产首轮strict0保留。全部路径是本地原native事实测试，无外部模型调用。

replacement专项`A-remediation-replacement-format.tap` **2/2 exit0**、`A-remediation-drained-replacement-strict.log` **exit0**：原writer释放/rollback、同盘新format规范化、backup原bytes、内容改变拒绝。C公开例越过format门后第三门发现原E createReplacementPlan截断费用settlement；A原validateSettlementRetention正确拒绝。E现保留原settlement身份/accounting/entryId仅重排sequence/parentEntryId，A实读原domain在active-turn检查前独立校验settlement，有限源码复签；公开例最终动态待C原入口，不放宽保账门。

## 跨Owner生产入口复签

| 入口 | 实际证据与A复签 | 界限 |
|---|---|---|
| 三种真实pre-submit producer | C `tests/adapters/a2a/C-remediation-continuation.spec.ts`真实createLocalGateway→D policy→Registry原writer→HTTP/SDK；`/tmp/C-continuation-final.log`6/6，A实读日志及测试。warm/cold input/permission/auth首请求零prepare/submit，consume后原native首次执行，并发同message一次 | 本机模型fixture，不是旧已执行工具Promise恢复 |
| pre-submit拒绝/unknown | C negatives log四正例（expired/consume_rejected/ack_unknown/prepare_unknown），deny在独立`/tmp/C-continuation-deny.log`1/1；A实读。原negatives首deny误期throw导致4/5，不改写为首轮5/5；重建后ack_unknown只already零run | 不把未知自动重发，不将deny消费当执行 |
| 执行中input/标准终态 | C `/tmp/C-executing-standard.log`1/1，E `/tmp/E-remediation-executing-standard.log`1/1；A实读C测试/日志及E生产链：pending gate拒、原release、完整root冷重建、同task消费一次，terminal新message拒/原facts不变，同context/ref新task正常 | 两次运行重叠不累计，未自动跨task复制历史 |
| 执行中permission | B原write_file取消工件原deny/permission_required/aborted/cancelled、writes0、旧allow冷投递false；A事实新增定向1/1。E/D/C真实server冷继续联合待原owner回收 | 不能以原bus取消或A事实单测替代Server正例 |
| scope/原writer | E Registry writeA2AServerFact原tail；无active时原storage.restore/initialize scope、原staffDeckAdmission初始化并finally dispose，有active复用原writer；A实读，未建第二store | helper不补写旧非空无scope历史，真实load继续原拒绝 |

## P0-31逐来源与前置证据

本轮核对下列源码/测试均在当前HEAD已有且相关路径git diff为空，未因重列证据重跑green；以下旧结果明确为阶段2/3已记录，不伪称本轮动态。原工件存在性及所述JSON/log本轮已实读。当前新增续接不改变fork/artifact实现。

| 原来源 | 处置/实际证据 | 未覆盖部分及责任 |
|---|---|---|
| A conformance48（phase0原锚src-a-conformance-review-48）真实两端/生产装配/并发/错误/新旧可选能力 | A适用持久侧有上述C真实3-kind warm/cold及pending/unknown、E Registry原writer；fork有原阶段3E recovery-final日志8/8（native准确历史点+SDK WS分层恢复），本轮实读8条PASS | 不把这些等价全部模块组合/远端provider；发布与浏览器入口由E、平台D，各自逐来源裁决 |
| A conformance60（src-a-conformance-review-60）L§6/§7正常/partial/unknown/释放 | 原持久事实/unknown/pending/cancel由当前11+1；独立实际host保存→新进程冷读工件`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/A-M1-lantay-persistence-rHlP9l/process-evidence.json`本轮实读：write/read进程各exit0、model1/0、原4entries bytes不变、旧host receipt unavailable | 不把receipt unavailable升级收据；各lifecycle/plugin/真实OS全矩阵归B/D/E，不由A吞并 |
| A conformance85（src-a-conformance-review-85）附件/媒体可选能力 | A候选/原history边只签原内容不静默更写；当前真实发送/媒体降级由C本轮multimodal专项，A不自签provider | 逐内容类型/请求保真准确结果归C/E，不能以附件存在证明实际发送 |
| A conformance193（src-a-conformance-review-193）StaffDeck/SOP/浏览器/部署 | A实读原projection确认tool-only不会按text过滤；B已定位SOP继承parent.commitMessage导致写错owner并在原SopAgentLoop修。B交stdio/TCP4/4及真实StaffDeck HTTP1/1，A只接受原持久/恢复边，准确日志待B表 | 正式审批重启ABI阻塞与浏览器/生产部署不由HTTP替代；原应用/浏览器E、正式审批B/D及协调明确裁决 |
| 前置conformance36/110（fork辅助/SESSION04，P0-22/32） | 原NodeProjectSessionForkPort逐tool-results/file-history/subagents复制/absent/incomplete；A-phase2-fork-auxiliary 3项原联合4/4中（含归因1），真实bytes、坏child行保留且incomplete、transform错误源保持/target不发布。当前源码195–260实读，未变 | auxiliary complete仅三个列明范围；files历史快照/world仍显式unavailable，D当时copy只当前workspace/home/spill/artifact；不冒历史字节恢复 |
| 前置STATE05/SESSION03（src-a-conformance-review-106/109） | 原LoopPluginStateHistory confirmed原成功result锚+snapshot append均在cut；A-phase3-plugin-state-history六身份（最终受影响首案1/1，其余5此前通过）及E recovery-final8/8中的middle-history真实Node fork，取早期state7、排除后99，cold Factory输入匹配；本轮实读原源码/最终E日志 | 不是任意时点外部插件/world重放；cut前无snapshot明确unavailable |
| 前置SESSION05（src-a-conformance-review-111）部分fork/cleanup | A-phase2-fork-step-closure原3/3+第4单项1/1，原completion保留、排除未来step、nested terminal session身份与cold ledger正确，crash tail不造completion；aux transform失败不发布源不变。current测试及阶段2最终记录本轮实读 | delete主文件缺失后续cleanup不由fork案证明，原E/D操作收据边单列；无新fork重试冒恢复 |
| composition42（子历史引用与辅助fork） | 原`A-phase3-continuation-reference.spec.ts`真实Manager/Host/官方stdio/native子两轮→父原Inbox持久一条引用；工件`docs/architecture/runtime-review-20261016/A/artifacts/phase3-continuation-reference-20261021/validation.json`本轮实读1/1、strict0，cold reader/新Inbox重建，重复读bytes不变 | ref不是receipt/父消费ack/cleanup成功；工件被artifacts ignore，已本地落盘未stage，不称已跟踪提交 |
| 格式/旧来源窗口（P0-22/31） | M1 format工件`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/A/A-M1-format-CGRVGp/process-evidence.json`五子进程均exit0，旧write→新只读→发布失败保留→显式upgrade+append→旧reader读已知事件；本轮实读 | 旧reader不核新格式/新event语义，限定已知事件窗口，非任意旧发行兼容；Windows/旧sidecar按用户暂缓 |
| 产物辅助前置（P0-32） | 原artifact finish2身份各1/1，归因/辅助六身份分批4+2，native冷读/WebHistory保字段；E live/history原同输入链已阶段2回收；A实读原表及当前专项断言，source无变不重跑 | status complete不是实际writer归因，跨进程unknown owner显式incomplete，辅助失败不重存主result；不声称跨进程实际归因 |

本表的缺证/不适用/暂缓不等于项目PASS。A当前必要剩余为执行中permission真实E/C入口回收、replacement公开原例最终、B本轮SOP准确日志；其余非A子义已交原owner，不用总括“更广待验”替代上述逐来源处置。

B本轮最终SOP日志已回收并实读：`/tmp/B-remediation-sop-all-final.log` stdio/TCP×awaiting_user/handoff **4/4 exit0**，新增parent raw无node toolcall/result、child回放和旧A entries不变/model pin原断言；`/tmp/B-remediation-staffdeck-http-final.log`真实本地StaffDeck HTTP/tools/inherit/完整Gateway重建 **1/1 exit0**。七入口最终strict沿B明确已退出exit0交接，空`/tmp/B-remediation-strict-final.log`不单独推定成功。正式approval `/tmp/B-remediation-staffdeck-restart.log`仍ABI141≠Node22需127阻塞；uvicorn已停。此更新替代上表“准确日志待B”当前状态，保原SOP失败及owner修复经过；不提升正式审批/浏览器/部署。

## 最终有限收口

上述必要剩余已由原owner交付替代当前待办，历史失败和待办保留以说明时点：

- D真实执行中permission冷恢复专项`tests/adapters/a2a/D-remediation-wait-resources.spec.ts`最后一项，`/tmp/pilotdeck-D-remediation-cold-permission.log` **1/1 exit0**；A实读log、测试180–237及`/tmp/pilotdeck-D-remediation-native/D-cold-tool-permission.json`。原candidate/release绑定same run/toolCall，permission_completed deny与原permission_required result、native aborted/cancelled成立；旧run entries冷后不变。原pending bus失效，冷答仅一次consume后新text run，新M15还需独立allow，最终writes1、modelCalls3、creates4/disposals4。不把新M15授权等价旧grant恢复，不扩执行失败/permission_failed/其他error code强路径。
- C原公开last-turn-replacement包外例`/tmp/C-public-replacement-pass.log` **1/1 exit0**；A实读PASS和工件`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-public-examples-Ed86GT/examples.json`首record name/exitCode0。原format冲突及原plan丢settlement两个生产失败经过保留；E保账plan+A原decode修复后公开例完成。使用已装SDK公开exports+当前Gateway源、本地fixture模型，不冒E正在重建的最终新包或远端验收。
- A最后影响2项`A-remediation-final-affected.tap` **2/2 exit0**，原事实/Factory/replacement依赖闭包`A-remediation-final-affected-strict.log` **exit0**，包括publish非terminal前置及permission强路径；最终scoped diff-check0。与此前11+1为重叠验证不相加。A所有exec已收取，无在途。

A本轮实际生产写集最终为`A2AObservation.ts`、`ProjectSessionStorage.ts`、`session/index.ts`、`ProjectSessionFactory.ts`及`NodeProjectSessionReplacementPort.ts`，新增wait专项/worker、现有native-recovery专项一项及本表；未修改RuntimeObservation、TranscriptEntry/schema或domain validator。用户要求RuntimeObservation接口交原owner：现有hasDeliveryConsumer已经存在，E只读核并回归原B测试，A不读内部sink或跨写。E最终安装包及全局阶段5/P0-31裁决继续归其原owner/协调；正式审批ABI、浏览器、部署、Windows/旧sidecar等非A缺证/暂缓保持上述逐来源状态。本组有界实现/生产接缝复签及逐来源证据已完成，未commit/push/deploy，原lock和无关dirty保留。

C追加独立执行permission gate反例已回收：`/tmp/C-executing-permission.log` **1/1 exit0**（A实读TAP），工件`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-executing-permission-OFSTLp/acceptance.json`由C交接。真实write_file pending release gate拒答、facts不变/model1/prepare1/write0；原terminal_drained后root重建旧permission deliveredfalse，fresh consume1新turn完成/model2/write0；终态拒事实不变，同context/reference新task model3。与D fresh M15 effect1证据互补，不将两案相加为一次联合测试。C三入口strict0及diff-check0沿C明确退出结果交接。

## 四项追加实施登记

协调明确授权后实查get_goal为null，已创建无预算追加有界goal，原完成结论保留为历史。准确生产候选写集：`src/session/fork/ProjectSessionForkPort.ts`、`NodeProjectSessionForkPort.ts`、必要新增原fork持久事实helper（先与E锁原Transcript commit落点）、`src/agent/scope/AgentHandle.ts`、`src/agent/session/createAgentSession.ts`，必要原`AgentTurnInbox.ts`及`src/session/filesystem/FileHistoryStore.ts`。新增A专项独占`tests/agent/session/A-remediation-handle-history.spec.ts`、`tests/agent/sub/A-remediation-parent-cold-consumption.spec.ts`、`tests/session/A-remediation-fork-operation.spec.ts`。不修改B Manager/RuntimeObservation、E Web/Gateway/SDK/装配或D目标Fs；公开rewind partial/conflict/cold专项由E独占，A仅实际缺陷才改原store。

四项范围沿remediation/README末节：显式选定fork cut匹配文件checkpoint与独立目标恢复/分层部分结果（不自动world回滚）；稳定fork operation固定源cut/目标/输入/结果及ack-loss冷查零第二fork；Handle统一共享观测process-local及retention/重启缺口；父原Inbox冷pending实际消费一次及二次cold无pending/child零重执行。后两项无独立业务ack/私有历史store。签名直接交原owner对齐，不再循环范围审批；未commit/push/deploy，独立tmp验证。

追加精确写集：`src/session/fork/SessionForkOperation.ts`、原`TranscriptEntry.ts`可选forkOperation事实及`SessionMetadataStore.ts`listing剔除；新增`tests/agent/sub/fixtures/A-remediation-parent-worker.ts`供真实独立进程producer。父案使用原Manager/Host/stdio/native child，原Handle跟进通知保存后、claim前夹具gate暂停再终止进程；新Host按原pending完整identity确认并消费，非重发子任务。稳定输出目录`/Users/a1/.codex/artifacts/A-phase5-append-20261021`。原`/tmp/pilotdeck-phase5-A-YTSzZ6`与E旧包根当前已消失，前文工件“本轮已实读”是清理前历史，不继续宣称现仍可读；不重跑无关旧green。

SESSION04精确新增原文件历史owner helper `src/session/filesystem/ForkFileCheckpoint.ts`与专项`tests/session/A-remediation-fork-checkpoint.spec.ts`：仅验证原accepted-input identity的before-turn恢复计划，逐文件选该turn首次v1备份，保后续expected状态作冲突guard；不将same-turn pre-edit备份说成assistant cut后文件。不继承晚业务/plugin记录，不新增Fs/store。
