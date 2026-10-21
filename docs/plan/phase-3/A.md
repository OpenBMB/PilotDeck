# 阶段3 A组

状态：P0-22首批A有界实现及本地定向验证完成，已交协调统一收口；不代表P0-22整体或阶段3通过。

## 首批执行登记

已实读阶段3README/A/acceptance、阶段2closeout及阶段0P0-22正文216–223。实际get_goal仍原阶段1objective/status blocked、updatedAt=1792393198、tokensUsed=219828/timeUsedSeconds=1025；无resume/改目标工具，不假complete或另建替代goal，沿最新授权执行。指定worktree为`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`、branch standalone_alpha1_clean_1009；保留阶段1/2全部dirty及pnpm-lock，阶段2整体部分验收不改判。

首批准确来源：`src-a-conformance-review-34`格式相邻迁移/只读转换/独占升级/失败保留/未来拒绝；`src-a-conformance-review-36`分层恢复范围；`src-a-conformance-review-106/109` STATE05/SESSION03历史点匹配；`src-a-conformance-review-110/111`文件部分结果/源历史及副作用边。权威正文module-entity-contract持久化328–331及extension-session-contract STATE/SESSION58–96。本次先完成34的A持久独立包，不以版本fixture代签冻结旧发行或插件/world恢复。

编辑前精确生产writer：`src/session/transcript/TranscriptReader.ts`、新增`src/session/transcript/TranscriptFormat.ts`、`src/session/persistence/JsonlSessionPersistence.ts`、`src/session/persistence/SessionPersistence.ts`；测试新增`tests/session/A-phase3-transcript-format.spec.ts`；文档仅本表。TranscriptReader仅形状筛选，当前没有通用格式版本；schemaVersion1仅业务usage事件，不能混作历史格式。拟raw行独立transcriptFormatVersion1，缺标记legacy0→当前1内存转换，logical entry不携该存储标记，未来版本明确拒绝。显式可选upgradeFormat沿原writer锁串行，全日志验证/保留原bytes备份/原子发布，与尾部修复分开；load/query不自动写。签名已交协调/E，B插件state与D文件能力由各原owner交接后再组合，不抢23/24/25。

原诊断union所在`src/session/transcript/TranscriptEntry.ts`同时列入本包A准确writer，只追加transcript_format_unsupported诊断码。协调已锁README版本合同；缺标记只识别原legacy形状，不声称真实v0发行。新专项首轮 **0/4 exit1** 复现未来可读、格式标记泄漏logical entry及缺显式upgrade能力；保留原失败，开始最小实现。

按协调/E新增精确writer `src/session/fork/ProjectSessionForkPort.ts`，只扩原结果可选recovery，不造第二DTO：history/plugins各status restored/unavailable及可选entryId/sequence/reason，files current/unavailable及reason，world固定unavailable及reason。anchor只在原owner确认后填写；files current仅当前存储复制、不是历史恢复，world缺能力原因显式，不由auxiliary complete推定。E负责公开映射/旧缺字段unavailable；A Node目前不伪造插件/world恢复，后续原owner事实接线另记。

格式包新增六项与原session-persistence/A-persistence-contract六项联合 **12/12 exit0**；新增包括rename发布失败保原bytes及backup/无tmp、原writer锁竞争、upgrade与append同tail排序、业务schemaVersion保持。首次strict exit2仅A测试两处bytes推断TS7022，显式string后strict0；后加domain全量验证待最后受影响收取，原0/4保留。

插件接线编辑前追加A精确writer：新增`src/session/plugins/LoopPluginStateHistory.ts`、原`TurnRunner.ts`、`createAgentSession.ts`、`AgentLoopRuntimeFactory.ts`及已有TranscriptEntry.ts；新增A-phase3-plugin-state-history专项。B AgentLoop/Runtime与E protocol/sidecar各原owner写，不跨写。已接真实pluginStateCandidate独立候选口，缺失/旧缓存不保存；原completeTurn先提交turn_result，A queryCommitEntries确认原entry后原commitTranscript/recordSessionEvent保存锚定snapshot；保存异常仅warn及incomplete观测，不重写已提交turn。恢复读取options.restoredEntries内真实历史，验证后FactoryInput.pluginState供B/E，terminal不是收据。

新增原`src/session/metadata/SessionMetadataStore.ts`精确writer：普通listing metadata merge剔除loopPluginStateHistory，不让冷投影/reappendTail将旧snapshot复制成新权威保存点；唯一恢复来源仍原有runtimeCommit绑定的Transcript事件。原NodeProjectSessionForkPort已接sourcePosition与分层recovery，原点不由尾closure推高；helper retarget只同步source-matching内层session及相等runtimeCommit.input，不改receipt/entryId/sequence。所有A变更已交E运行原中段fork联合案，A不另跑重复。

## P0-22 首批最终交付与边界

格式包最终采用raw行`transcriptFormatVersion:1`；缺标记/显式0为原logical shape的legacy识别，不是冻结真实v0发行认证。业务`schemaVersion`不解释为存储版本。未来/非法格式返回error诊断且整份entries为空，不接受有效前缀；read/load不写。显式可选upgradeFormat在原writer lock与writeTail内验证event/domain及身份，先wx备份原bytes再临时写入/rename；失败保留源与备份、清理临时文件。补domain验证后仅重跑受影响格式专项，**6/6 exit0**，原联合12/12保留为此前结果，不冒充全量重跑。

插件state沿唯一原Transcript：B/E只提供独立新鲜`pluginStateCandidate`；旧snapshotPluginState缓存/旧peer缺字段不构成保存资格。A原completeTurn已确认成功turn_result后，以原receipt/entryId/sequence为anchor追加一条session_metadata快照；同operation仍沿原幂等提交。空对象是有效候选，缺候选零保存；保存失败保留原成功终态并记录incomplete，不重试模型。reader同时要求原cut、快照保存条目及其真实成功anchor存在且均不越cut，验证原runtimeCommit.input，返回独立副本；不以较晚或不匹配快照回退冒充恢复。冷createAgentSession只将验证state交原FactoryInput，不执行模型。

Node fork新增可选sourcePosition为原逻辑cut；验证源/目标event/domain及session身份，要求源/目标所选快照保存位置、anchor和state一致，拒绝携带cut之后的快照。history/plugins/files/world分别报告；无sourcePosition旧调用不猜恢复事实。retarget保留原receipt/entryId/sequence，仅同步匹配源session的snapshot及相等runtimeCommit.input。A已只读复签E源cut选取及retarget调用顺序：assistant/resume取原目标，before-user取原accepted_input前原entry；尾closure不会抬高cut。

A插件专项共有6个测试身份。先5/5通过；加入metadata投影隔离及真实createAgentSession冷恢复输入后联合**5/6 exit1**，失败为首案fixture缺router。修复后首案**1/1 exit0**；strict随后发现fixture缺execute及误用Promise返回，改为不允许调用的async generator后，最终只重跑受影响首案**1/1 exit0**，其余5案此前通过。本轮最终strict覆盖两个A-phase3专项及NodeProjectSessionForkPort，**exit0**。失败均保留为fixture失败，不改写成一次6/6最终联合通过。tracked A生产写集diff-check exit0；新增文件另作whitespace检查，无共享dist/安装/提交/推送。

E最终联合结果由原owner回报：`/tmp/pilotdeck-phase3-E-recovery-final-20261020.log`，两spec合计**8/8 exit0**，同两spec加createLocalGateway定向strict **exit0**。真实Loop snapshot抛错经真实server/client及TurnRunner后turn_result为1、state append为0；新鲜候选只保存一次。真实两轮Node fork在second assistant及second before-user恢复第一份state7，first assistant因保存条目在cut后为unavailable，不携较晚99；冷restore及真实createAgentSession factory输入7/7/undefined，run禁止。E此前未接Node映射时native案失败保留；A仅复签自有cut/retarget接口和调用链，不重复E测试、不代签D执行世界。

用户对judge能力查询明确裁定“保持文件范围，交该文件owner补接口”。已交原B owner；B只读确认`RuntimeObservation.hasDeliveryConsumer():boolean`及`B-phase1-delivery-consumer.spec.ts`为既有交付，原动态1/1及strict0见阶段1/B.md:378–382。本轮未重跑该旧测试，A不写RuntimeObservation或读取内部sink。true仅说明具有deliver函数，不是投递成功或持久收据。

仍未认证：真实冻结旧发行迁移、历史文件快照、运行world/lease/process重放、Linux/nsjail、远端真实provider及部署。D当前copy仅调用时workspace/home/spill/artifact；files current仅其原owner明确成功copy时成立，不能作为历史恢复。P0-22整体门禁及后续23/24/25由协调逐项核对，本批不抢跑。旧阶段1goal仍blocked，本次未假complete或另建替代goal。

有界任务：P0-22历史版本、持久恢复与原历史点fork；后续23持久事实、24父子宿主、25替换。

## P0-23 原持久事实支持登记

协调已接收22本地前置限定收口，授权推进23。再次实际get_goal仍原阶段1blocked及tokens219828/time1025，未改目标或假complete。准确来源为phase0 `src-a-conformance-review-41`、ME suspension458–471及UI原owner边；A只承接原Transcript事实/receipt，generic dialog由E GatewayUserDialogChannel/Bus/Journal/File或HTTP Store持有，permission由D/E原owner、Steer消费由B原owner。accepted、delivered、consumed、ack不互换；冷恢复不复活旧Promise。22不重跑，6身份分批记录不改。

E确认需要next_turn_context原两事件恢复答复批次：当前Registry仅purpose去重、随机turnId裸写message/result，同答异答及ack-loss无法核完整receipt。原`commitTranscript`及`confirmTranscriptCommitEntries`已有完整scope/input/descriptor与缺suffix支持，无需新增wait store或生产helper。本轮A准确写集仅新增`tests/agent/runtime/A-phase3-dialog-recovery-receipt.spec.ts`及本表；原生产API只读核对、不改生产代码。E独占ProjectRuntimeRegistry/Gateway调用与公共形状。拟稳定operationId/turnId均`gateway:dialog-recovery:${requestId}`，input绑定原session/requestId/request/result；message+原aborted turn_result完整descriptor，时间由首保存事实稳定重建。query只核对事实，missing或legacy无receipt不推断消费；冷恢复仅供新turn上下文。

P0-25独立依赖已交E：原A conformance33/46/115映射GatewayRuntimeRefreshBundle.reloadConfig/onConfigChange与ProjectRuntimeRegistry.performReload，均E原整文件writer。前者未await实际runtime生效、失败只warn，后者stage后publish/失败保旧runtime；A无需新增Host接口，待E原回执修复后只读复签原session绑定/drain。24仍等23对应前置，不提前执行。

A23首次定向实际结果：新增原生专项**3/3 exit0**、同文件ES2022/NodeNext/strict/noEmit **exit0**。真实createAgentProjectSessionStorage/JSONL保存首message或完整message+aborted result后受控抛ack-loss，原CommitResultUnknownError保cause/receipt；关闭后新storage.restore，前缀纯confirm拒绝、完整两事件确认原receipt，query前后原bytes不变。原commit显式owner恢复仅补缺turn_result，完整两事件不调用save；同答返回原receipt零append、live异答拒绝，第二次冷restore异答为unknown且cause冲突、零append。旧purpose裸两事件无runtimeCommit及缺operation不能证明receipt。只有原持久事实支持，无模型/工具效果/旧Promise执行，测试不代签E Gateway接线与消费ack。原API/准确测试已交E及协调；无生产改动、无重复22/旧green。timestamp及完整descriptor重建必须来自首保存事实，不能重试时重新取now造成冲突。

E接线中A只读复签发现时间重建接缝：原writer.firstEntry.createdAt不保证等首写aborted result.startedAt（两个owner取now的时点不同）；完整批次须取原turn_result保存时间/整个原result验证，message-only前缀才从首保存entry固定时间补suffix。已交E用递增clock定向复现/修正，A未跨写Registry，A固定descriptor专项不冒称覆盖E动态重建逻辑。E消费/ack、冷重复与冲突联合结果未交前仍待验，23整体不标完成。

E回告采纳后，A再次只读当前Registry源码确认：savedTerminal优先原turn_result.startedAt，否则首entry.createdAt，再否则首写now；完整两事件仍由confirmTranscriptCommitEntries校验完整descriptor（包括completedAt），input仍绑定原request/result。时间接缝的接口实现复签通过，未运行E专项；递增now、cold同/异答、ack失败、prefix/legacy/inFlight动态结果由E继续提供，不能用本次只读确认代签。

B23交接收到：新增`tests/agent/session/B-phase3-steer-ack.spec.ts`由B回报2/2，A只读源码及B登记，不重复运行。该专项真实SteerMailbox/TurnSteerDelivery/HostSteerCommit，receipt为fixture提供的进程内confirmation-only（无entries），不是native持久ack。ack移除前throw保留原Error，修复后同item仅消费一次；移除后throw首次仍原Error，重答及close为原receipt的CommitResultUnknownError，保存/投影/授权均一次。A接受此消费端交接，无持久层修改需求；原saved receipt及cold Context seed不提升为持久ack或旧Promise恢复，无wait/request/generation字段新增，23整体仍沿E/D/B/A适用子义分别验收。

B补充最终验证：三条生产路径及新专项的递归依赖NodeNext/noEmit/strict exit0，由B原owner回报，本轮A未重跑。三条生产路径只是检查范围，实际生产diff为空；B本批仅新增专项及B.md记录。confirmation-only/entries=[]夹具限制不变，不认证native持久ack或冷恢复。

## P0-25 宿主替换依赖只读复签

E告协调已批准原writer及可选activation，提议Registry.reload返回本次performReload发布时捕获的`{projectKey,generationId}[]`，generationId每runtime创建一次，不从后续current map查询。A实读Registry原reload/performReload/buildRuntime、acquireRuntimeLease/retireRuntime/disposeRuntime及Factory→ProjectSessionRuntimeBundle lease捕获边：全部staged构建成功才发布map；失败只清理候选并throw，不retire旧current；成功发布后才retire旧runtime。lease闭包持有原runtime对象，新lease拒绝retired；原session资源释放使其计数归零，dispose再shutdown/background/resources。此为方案及原路径复签，读取时尚未落generationId或返回字段，不声称新实现/动态通过。

已交E最小约束：reload自身返回本次queued结果，reloadTail仍Promise<void>可用queued.then(()=>undefined)保留原拒绝供原catch；发布同一同步段固定回执，不返回失败候选、不在后续map猜身份。回执只证新project generation发布，不能代替旧session切换、lease排空、所有扩展effective或执行world代次。A不新增Host Port/registry/history，不跨写E文件；实际新实现及并发refresh/stage失败/旧lease定向验证待E交付后复签，24仍未启动。

E告源码落盘后，A只读复签新实现通过（限定原stage/lease及本次发布身份）：buildRuntime为每runtime创建一次randomUUID generationId；performReload全stage成功才同步publish/retire，并从该次局部staged构造返回身份，不事后读取current map。失败分支只清候选并抛错，旧current不retire；reload返回本次queued，reloadTail=queued.then(()=>undefined)保留原拒绝。原lease闭包捕获对象、retired拒新lease及归零后background/resources释放保持。Refresh同event WeakMap共享Promise与原PilotConfigStore同步listener(event)匹配，dispatch/dirty/notify在await Registry发布之后；含restart-required的混合事件提前报告重启，无代次及extensions仅报deferred，不报published。

本次无生产写入或动态重跑；E回报新专项首轮5/6为lease夹具把AbortSignal当runtime，修为实际modelProviders后尚在验证，A不把该结果记为已绿。同配置失败后的显式重试、完整扩展effective、旧session切换/排空及全部平台认证不由本次源码复签外推，仍沿原owner后续证据分别收口。

## P0-23/25 对端最终结果接收

E最终回报已读其本表顶部及当前源码：23合计12/12 exit0（四kind4、Registry移动时钟/cold同异答/prefix/legacy/inFlight/cancel5、正式工具ack/abort/close3），日志`/tmp/E-phase3-dialog-final.log`；25新专项5含公开SDK localhost WS加原refresh2合计7/7，日志`/tmp/E-phase3-activation-final.log`；原reload/lease回归6/6，日志`/tmp/E-phase3-reload-regression.log`。五入口strict及SDK独立typecheck均exit0。均为E原owner执行结果，A未重跑；本节替代此前“尚在验证”的当前状态，原失败记录保留。

A只读复签动态修复后的reloadTail：派生void tail即时挂diagnostic catch，但未把catch返回值赋回原tail，原拒绝及RPC返回queued原错保持；Refresh告警改为通用refresh failed，不在发布后尾错时谎称旧绑定。E已记录首轮夹具失败、派生tail真实unhandled rejection及修复，A不删除/重解释历史。原stage/lease/本次staged身份及23 receipt/timestamp接口复签结论保持。

仍不提升为23/25整体完成：统一operation/wait/generation、活态答复receipt查询、跨重启原等待消费尚未实现，cold仅next_turn_context；25同配置失败自动重试未加，discovery过滤/覆盖/相对路径、远端/冻结版本窗口及通用renderer缺联合证据。generation published不等于旧session切换、drained或全部effective；24等待23对应门禁。A本批生产diff为空，新增A原生receipt专项3/3及strict0保持为本组证据，不与E/B合算成一次联合运行。

## P0-23 后续可选等待确认边界复签

协调批准generic最小wait/confirmation合同后，A只读当前Registry receipt入口、createLocalGateway及InProcessGateway映射、原types和README79–87：旧recoverUserDialogForSdk保boolean wrapper，新receipt入口完整/补suffix均取A原commit receipt；有request.wait才返回confirmation，id严格原receiptId，level=durable-context，accepted=true而handoff/consumption均unavailable。旧无wait记录省略confirmation，不将其升级已确认；公开Gateway保旧boolean兼容并透传新对象。inFlight在入口structuredClone完整input并深等比较，不只比result。此receipt主体复签通过，无A生产修改/动态重跑；E回报27/27及公开WS cold新增仍在验证，不作为最终交付或A重跑。

scope子义暂待E核：writeRecoveredUserDialogAnswer/submitHostedUserDialogAnswerForSdk只在input.projectKey提供时比较wait.scope.projectKey与它，未与本函数实际已resolve的projectRoot比较；createLocalGateway先resolve得到真实project但原input仍可能省projectKey。若保存request.wait携另一project而session相同，当前检查不能证明它属于实际project。已交E加“省input.projectKey、原wait project错误”定向断言并按可信project规范化核对；该子义未复签，不以原request/input.wait深等替代actual scope检查。旧字段缺失仍沿unknown兼容，不新增A接口或跨写。

E修正后A再次只读两处actual root判定及新增测试，scope源码复签通过：原request.wait.scope.projectKey存在时均须等实际projectRoot，并另核显式input.projectKey；省selector不跳过，原session及完整input.wait深等校验保持。新增cold journal foreign project/省selector断言identity mismatch且entries0；hosted listLive foreign project断言submissions0/entries0，改同实际root后submit1。A未运行测试；E说明前组合在收日志、新hosted案待验，动态结果尚不标通过。本条取代上一段“scope源码待复签”的当前状态，保留原发现记录。

## P0-24 启动与精确写集

实读最新acceptance“24进入裁决”、ME479–494及phase0 `src-a-conformance-review-42/43/79`，22/23本地前置可用，外部限制保留；24本轮授权不进入4。实际get_goal仍原阶段1blocked、tokens219828/time1025，无resume/改objective工具，未假complete/新goal或预算。整文件owner以阶段1README187/301为准：A唯一写`src/agent/sub/SubagentRuntimeComposition.ts`、`src/agent/runtime/AgentRuntimeDependencies.ts`，新增`tests/agent/sub/A-phase3-subagent-composition.spec.ts`及本表。先锁独立Context/配置快照与borrowed资源唯一缺格；SubAgentSession/OneShot/Provider/Manager/Host/CLI各原owner只读，不按牵头抢写。

原链已交B/E：one-shot工具→OneShotSubagentPort.createForkApi→SubAgentSession.run→ProviderRegistry/start/run→native runSidecar→A composition；continuable bindSubagentContinuationPort.start/followup→Manager→provider.prepareContinuable→SubagentSessionHost.create/resume→A composition→createAgentSessionWithStorageAsync，返回原childSessionId/itemId/turnId。子自己保存input/result，父只存started/completed引用；sidechain writer借用不由provider关闭。E已核Manager同active childID仅拒重并非原admission幂等，交B/协调原委派身份合同，不新建第二ledger。两层close/shutdown原阶段1证据不重跑。

待定向反例：buildSubagentRuntimeConfig.permissionContext.rules三数组及additionalWorkingDirectories直接引用parent；无createContext/返回undefined时childScope继承父Context service。先运行隔离/borrowed释放最小案，配置只复制值数据、不structuredClone服务对象。Context隔离能力策略已交协调具体提案，未锁前不自行静默Null降级或新增共享能力。后续改动只对原缺格，不重测22/23或全套父子树。

协调后续已锁精确Context策略：有效parentScope.services.context存在时，factory缺失/undefined/同父对象均同步throw Error("Subagent context isolation is unavailable")，发生在子registry/模型/工具效果之前；无parent context仍允许缺factory。原factory抛错继续保原错。无新stateless豁免、Null降级或Context Port。追加准确A writer `tests/agent/session/A-phase1-memory-binding.spec.ts`仅main/child案factory改为真实独立NullContextRuntime并保原cell/身份/drain断言。E负责CLI真实factory早退反例及独立Context修复。D已交唯一并发owner/drain案1/1 strict0，本组不重跑；仅核composition临时parent scope不能接管parent既有ownedLifecycle/ownedElicitation的销毁责任。

新增专项首轮**1/4 exit1**：配置共享、缺Context仍创建、子dispose关闭父lifecycle三案真实失败；无parent Context缺factory兼容案通过。开始原composition最小修复，临时scope所有parent服务均borrowed，独立child Context仍owned；config只复制数组/plain data容器（含typed module binding配置），callback及非plain实例保引用，不复制dependencies/Port服务。

A旧登记确认`tests/agent/sub/SubAgentSession.spec.ts`一直为A writer（phase1/A.md676/1170），追加本轮精确写集，仅原scope案适配独立Context，保router/permission/registry晚注册/独立dispose断言。新策略下原案先实际**0/1 exit1**（缺factory能力拒绝），不是无关失败；不修改生产SubAgentSession。首次新专项4/4、旧memory1/1、legacy compaction/config2/2均exit0；strict首轮仅新测试child.env可空诊断，修显式非空后strict exit0。

## P0-24 子结果事实引用追加

协调曾授权A原Host/inspect有界查询；A准备新增两案，首次动态0/2因原API无typed result，未写Host生产。随后最新裁定采用原Host.inspect.entries，不扩request/result/Host API，由B在Manager保存原admission并直接按同child同turn核事实。按新裁定移除本轮未交付的实验测试，保留此失败记录；A不修改Host/reader生产、不计新测试交付，仅待B原实现只读复签。缺格仍为Manager原terminalFor只看idle不能证明child持久completed，notifySettlement文本不是typed引用；B以drain后原validated entries核唯一turn_result/内外身份/真实entryId/sequence，缺失或冲突unknown，typed ref进原followup metadata由agent_turn_enqueued保存，不声称accepted_input字段或receipt。

Composition最终新专项**4/4 exit0**，补三权限数组/规则对象、双向env/nested数据及plain Port引用断言后通过；旧memory功能**1/1**、原scope功能**1/1**、legacy compaction/config**2/2**均各次定向exit0，非一次全套。三测试入口递归strict **exit0**；tracked diff-check0、新文件whitespace无命中。临时root不own父lifecycle/elicitation，独立child Context own/dispose一次，sibling仍可prepare；未认证跨factory隐藏共享状态。E CLI无options factory每次new Context及WS真实子JSONL引用测试已源码复签，E回报4/4 strict0，本组未重跑。D并发owner/drain只接其原证据。P0-24整体和4未关闭。

## P0-24 B续接结果引用源码复签

收到B Manager/Port最小实现后只读核对，未重跑B动态或strict，未改Host/reader/Manager生产。初始start保存handle.followup实际返回admission；后续及cold resume均经admit成功后更新activation.admission。finishActivationDisposal先await child handle.dispose，再原Host.inspect；唯一目标turn_result须外层turnId或内层result.turnId命中实际admission.turnId，并最终核内外child session/turn、非空entryId、非负安全整数sequence。success/aborted/error|max_turns映射completed/aborted/failed；缺、多、错身份、无entryId、坏sequence、读取异常均unknown且无引用，异常沿新warn带child session，不从idle/text/latest推终态。

原Host.inspect.requireBinding核exact parent对象，readSubagentProjectSessionPersistence沿parentSessionId+childSessionId选原backend，validateSessionHistory拒error diagnostic/异session及非法event/domain；不构建session或执行模型。父notifySettlement只把真实reference放followup第二参metadata.subagentResultReference；AgentHandle.followup→AgentSession.enqueueTurn→AgentTurnInbox在await recorder.recordTurnEnqueued成功后才push/wake，原Recorder→JsonlTranscriptWriter.recordSessionEvent→eventStore追加agent_turn_enqueued，submitOptions.metadata随原JSON快照持久并由restore保留。父仅收{childSessionId,turnId,entryId,sequence}，不复制子turn_result或新history。

限定源码复签通过：引用是该子turn原持久条目位置，不是完整commit receipt、父accepted_input字段、父消费ack或清理成功证明。handle.dispose失败仍聚合原错误，可同时读到真实成功turn_result，不能把文本completed当资源已成功释放；parent非live/无followup或followup失败不证明父已收到，原warn无新重试/持久通知幂等。只引用最新成功admission，不声称每个历史turn都有独立通知或跨重启原关联恢复。B回报受控Host fixture **19/19首轮**，strict当时仍收取；本次无真实JSONL组合动态证据，不用E one-shot案代签continuation完整链，P0-24整体仍协调验收。

## P0-24 正常续接持久闭环登记

协调授权新增唯一测试writer `tests/agent/sub/A-phase3-continuation-reference.spec.ts`及本表，必要原工件仅本案验证日志/结论；无生产writer扩展。最小案复用实际Manager+SubagentSessionHost、官方sidecar loop/native child JSONL、真实父AgentHandle/Session/Inbox/Recorder/native JSONL；首轮本地router模型fixture持门时接纳followup，然后两轮正常结束并由Manager发送真实终态位置引用。父原maintenance暂缓消费，冷reader+新AgentTurnInbox只读重建该input/metadata，核同child/实际followup turn/entryId/sequence、父仅引用、重复读取零模型/零entry/原bytes不变。只认证本地正常持久链，不重复B缺/冲突/IO矩阵，不认证远端provider、receipt、父消费ack、cleanup成功或阶段4。

首次本案**0/1 exit1**在子admission前实际拒绝：`queued turn.submitOptions.observation contains a non-JSON value`。B新snapshotStartRequest对默认缺submitOptions仍显式构造observation/ invocationLogSink为undefined，原AgentTurnInbox无损JSON检查拒绝；尚未执行模型/终态引用。已交B只在有值时保留transient字段，不跨写Manager、不放宽Inbox、不改测试掩盖。新案递归ES2022/NodeNext/strict/noEmit首次**exit0**，动态失败保留并等B实际修复后最小复验。

B原helper条件spread落盘后，首次复验1案cancelled：父maintenance占住admissionTail，子已执行两次/已dispose但父通知等待入队；补有时限phase gate后精确复现`notice-saved`超时、modelCalls2/parentRuns0/child disposed/parentPending[]。这是A夹具互等，不是产品通知失败；改为真实父submit普通turn持门（原admission队列仍可接收通知、消费暂缓），不改变Manager/Host/Inbox。最终本案 **1/1 exit0**（node33583，总3188.973042ms），同新入口递归strict **exit0**；原undefined失败及夹具失败保留。未重复B20/旧usage/隔离专项。

最终链为原Manager→原Host.create→官方stdio sidecar loop→本地router.execute模型fixture，首轮gate前接纳followup，共两次模型执行/两个child turn_result；Manager自动drain/dispose后原Host.inspect生成第二轮真实ref，父原AgentHandle.followup/Session/Inbox/Recorder/native JSONL恰一条agent_turn_enqueued.metadata引用。父原turn仍持门（parentRuns1），无父turn_result冒充子结果。冷fresh parent reader+新AgentTurnInbox恢复同itemId/turnId/input/submitOptions.metadata；两轮重复child/parent reader与Host.inspect返回原entry集合，原child/parent bytes均不变，modelCalls仍2、parentRuns仍1。test teardown才释放父，不计入只读断言。官方loop为真实本机stdio子进程，模型为本地fixture，非真实远端provider；ref不是receipt/父消费ack/清理成功认证。原工件 `docs/architecture/runtime-review-20261016/A/artifacts/phase3-continuation-reference-20261021/validation.json`。

工件目录命中原.gitignore148 `artifacts/`，文件已落盘但不在git普通status中；未改ignore/未stage，交付时须区分本地工件与已跟踪源码。新增测试及validation无尾空白，scoped diff-check0，所有动态/strict进程已退出。

## P0-24 ME490预算余量定位

协调要求与B只核原字段，不并跑旧usage/隔离。A只读SessionAgentConfigBundle74–90确认top-level maxContext/maxOutput已合并模型caps与显式SDK/agent/env/organization cap，单靠值无法判来源；同bundle110–126 child subagentModel基线为模型caps加env，未携SDK/agent/org限额来源。A composition selected时移除parent top-level caps原本用于模型切换，但不能因此证明未丢显式授权。AgentLoopModelState126–190还在isSubagent&&subagentModel主动忽略config top-level，按subagent基线/metadata计算；仅A composition塞回父值不足约束该路径/回退模型。maxTurns仅definition/submitOptions、deadline在execution.operationDeadline，不属config。已交B原透传核对及协调：需由原CLI/policy owner先区分明确授权来源，再锁最小可选字段/原执行消费，不默认所有父capacity不可变；A未新增Grant对象、累计预留账或跨写CLI/ModelState，此余量尚待裁定。

后续协调已锁`requestMaxOutputTokens?:number`为显式每请求输出上限，AgentRuntimeConfig.ts按阶段2原writer归B，A不写类型。A精确写集仅已有`tests/agent/sub/A-phase3-subagent-composition.spec.ts`新增一项透传断言及本表；原composition parent spread已保新字段，selected仅剔除混合maxOutput/maxContext，不需生产修改。断言覆盖父显式上限在default/override子模型及再派生保留，纯capacity不生成该field；不重跑旧隔离/usage，无独立subagentModel grant来源不造字段。

协调批准冷每run轮数三态，准确追加A生产writer `src/session/transcript/TranscriptEntry.ts`、`src/agent/sub/SubagentDescriptor.ts`、`src/agent/sub/SubagentSessionHost.ts`及新增`tests/agent/sub/A-phase3-definition-turn-limit.spec.ts`。原v2 descriptor可选`readonly definitionMaxTurns?:number|null`：正安全integer为原定义上限，null原未配置，undefined旧未知；snapshot/parse严格核值，旧缺字段只读兼容。Host.resume在执行/storage创建前拒旧缺字段，有快照时覆盖当前同名定义maxTurns为原值或undefined；B原Manager start保存/activation/admit消费，不跨写。原严格旧reader拒新字段限制保留，不自动迁移旧记录、不声称冻结旧minor通过。

三态新案首轮**0/2 exit1**：snapshot丢3、旧缺字段resume继续进入composition（fixture缺tools报TypeError）而非能力拒绝；保留该失败。新增一个Host原createChild边界捕获案只核传入定义上限，不声称执行；原`tests/agent/sub/SubagentSessionHost.spec.ts`为A实现测试owner，本轮精确追加仅首个sidecar冷续接案descriptor加null，保原真实创建/冷续接功能断言，避免新合同让旧新建fixture误充legacy。output透传新单项**1/1 exit0**，B类型已落后收strict。

三态实现后新专项先**3/3 exit0**，原真实stdio Host冷续接功能**1/1 exit0**；strict首轮唯一新夹具不完整dependencies断言TS2352，改显式unknown后最终三入口递归strict **exit0**。追加number/null native JSONL关闭后Host.inspect/fold原值回读及bytes不变，仅复验受影响legacy/native读案**1/1 exit0**，不冒称再次完整3/3。旧缺字段真实日志仍可inspect/fold、resume效果前拒绝且context0/原bytes不变；Host边界捕获案分别传入3/undefined，不声称真实模型轮数执行。B负责每run实际min初始/warm/cold及模型最终output min，本组不代签其动态。scoped生产/旧测试diff-check0，所有验证进程退出。新v2字段可能被旧严格parser拒绝，兼容限定新reader读旧事实，旧缺执行拒绝；未改版本号、不批量迁移、不认证冻结旧minor或父树累计预算。

B最终交接后A仅源码复签：Manager start从真实definition.maxTurns取number/null并写descriptor/activation，初始followup传childRunMaxTurns结果；warm/cold admit从activation原快照与调用policy取min，cold原descriptor缺字段在host.resume前拒绝，未从当前同名定义补。B原owner回报初始/warm/cold三态5/5、补更严初始policy/null保存单项1/1、原cold/父替换/失败/并发FIFO五项5/5，最终包含A新类型依赖递归strict exit0（9f46ae）；A未重跑，不合算成A动态或一次联合验证。每run轮数子义源码复签通过；deadline队列/延迟启动/续接绝对时间贯通与累计tokens/cost仍未认证，E原stdio output白名单/发送验证另交，不能由本次结果关闭ME490整体。

## P0-24 E显式输出上限源码复签

A只读核对E三处原writer：SessionAgentConfigBundle按有效env > SDK > resolved agent选显式来源，再min组织cap；选中来源与组织值均先校验正安全整数，组织单独生成字段，纯模型capacity不生成字段。原env parseInt兼容语义保持。agentLoopSidecarClient.serializeAgentConfig非undefined时传requestMaxOutputTokens；官方default factory从agent配置读取同字段、严格校验后恢复，未增加另一来源或wire DTO。A未改上述生产/测试文件。

实读E新专项：CLI SDK73经A原child composition保持config.requestMaxOutputTokens=73，进入正式AgentSession/native storage及官方默认stdio子进程，宿主Router.execute实际request.maxOutputTokens为73且仅调用一次；模型为本地fixture。按E原owner记录接收新2项加原CLI3项最终5/5、strict exit0（session88799），A不重复动态/strict、不合并测试计数。E原CLI-only1/2、client-only4/5及夹具误读失败保持原记录。本地显式每请求上限透传源码复签通过；旧peer、冻结旧minor、真实provider/Linux、绝对deadline及累计树tokens/cost仍未认证，不关闭P0-24或阶段3。

## P0-24 绝对deadline接口核对与待锁写集

协调随后锁定实施：纠正前述SubagentProvider.ts请求类型归属，本轮B唯一写，A不改；A准确生产写集仅SubAgentSession.ts、TranscriptEntry.ts、SubagentDescriptor.ts，新增`tests/agent/sub/A-phase3-operation-deadline.spec.ts`及本表。Host仅materialize，实际execution由B Manager的handle.followup提交，无新增Host接口。B从validated同child原agent_turn_enqueued.submitOptions.execution.operationDeadline合并descriptor最早期限，覆盖更严followup跨cold恢复，不更新首次descriptor、不新store。A开始原字段透传/严格parser及native持久只读定向验证，带时区ISO且Date.parse有限，旧缺省兼容、过期历史可读而执行门禁由B。

三A生产已落：descriptor原可选readonly operationDeadline在snapshot/parse严格白名单保留原字符串，格式为带时区ISO且Date.parse有限；无字段继续省略，合法过期历史仍可读。Session原loop.run.execution.identity在deadline有值时放原值及child自己的`${subagentSessionId}:${turnId}:run`，不复制父run/operation/idempotency；旧无deadline不新增identity。原AgentSubmitOptions.execution已能携deadline但要求runId；原Inbox/Recorder/JSONL/Reader无新增字段或修改即可完整恢复这一事实。Host不提交execution，本次保持无改动。

新专项首轮**1/3 exit1**：descriptor通过，stdio夹具误读RouterExecuteContext.operationDeadline（原类型并无此字段），native假父缺state active导致授权拒绝；保留夹具失败。strict首轮同时发现A Session与B Manager构造execution缺必须runId；A按子真实session/turn生成，B原owner独立修复，不放宽公共Pick。stdio案改为包装官方真实runner入口核deadline/child identity，仍执行官方stdio子进程及本地Router模型fixture两轮；不声称Router context有该字段。随后新专项**3/3 exit0**（session35838）；strict再发现仅测试包装dispose返回Promise|undefined，改async后受影响stdio单项**1/1 exit0**（session69540），最终新入口递归strict **exit0**（session88499）。非再次完整3/3，不合并B测试计数。

native案用真实AgentTurnInbox→AgentSessionEventRecorder→child JSONL保存更严deadline，关闭writer后fresh Host.inspect和新Inbox恢复相同admission，包括descriptor有2099期限及旧缺deadline两种；真实冷Manager再收到2099更晚值仍从原2000入队期限拒绝，resume0、原entries/bytes均不变。该案证明原事实可承载并被cold消费；不宣称从真实运行中的Manager warm followup端到端收紧，此格由B原专项补证。stdio案仅认证Session交官方runner原值及实际fixture执行，无真实provider/Linux或跨重启进程认证。原取消timer/drain执行门禁归B；累计tree tokens/cost不实现，P0-24/阶段3仍开放。scoped diff-check0，全部所需验证进程已退出。

## P0-24 B deadline消费源码复签

A只读实核Manager start/initial admission、warm admit、coldResume、narrowDeadline/finishActivationDisposal，以及原Port/Builder/OneShot/helper；不修改B文件或重复动态。start入口先快照，再冻结可信请求/父activation/submit execution/明确timeout与config timeout的最早绝对值，provider前及prepare/create等待后重新核验；首次descriptor仅保存当时期限。warm沿原activation取min并传原handle.followup.execution，child新runId仅缺原值时取该次turn派生；首次descriptor不重写。AgentHandle.followup在原admission边界重验，await session.enqueueTurn→Inbox await recorder.recordTurnEnqueued→原JSONL成功后才返回。故warm内存timer可先收紧，只有原admission成功才能证明该期限已持久；失败不被本复签当持久收紧。

cold先原Host.inspect的父授权/backend校验，fold与deadline扫描均只取同child；原descriptor加所有同child agent_turn_enqueued.submitOptions.execution期限取min，已执行/丢弃入队事实仍保持child约束，其他child不参与。严格日期规则与A一致；原记录无该字段保旧兼容，非法存在值拒绝，过期在host.resume前拒绝；resume等待后再核，实际execution由原followup提交，Host无需新增接口。timer按不超过2147483647ms分段，操作finally清timer/listener，activation到期调用原disposeActivation，原finish先清timer再等待子树及handle.dispose，保原终态读取/通知与错误聚合，不能把触发取消当drain完成。Builder/Port同名原值透传，OneShot/background/observer继续取原绝对值与更早timeout，不延长已冻结值。

B先前报告专项12/12（6a4440）仅原owner证据；当前源码新增cold inspect等待取消项，最终验证仍由B收取，A不把源码用例数量当最终通过计数。实读B warm→cold专项使用受控Host/admission entries fixture；A前述native专项补原Inbox/Recorder/JSONL冷读取及过期消费，不将两者合称一次真实Manager warm→native→cold联合动态。A接口/原持久链限定源码复签通过；真实provider/Linux、冻结旧minor、累计树预算及阶段3整体仍不由此认证。

B最终交接已收并实读B.md109–117：含cold inspect等待取消的新专项最终**13/13 exit0**（6e4b4d，1785.693834ms）、最终递归strict **exit0**（815399），全部验证session退出，前述“最终待收”仅为历史时点。A仅接原owner结果、不重复动态、不累加旧12项或A专项。B已明确受控warm→cold与A native原入队/cold分列，warm失败仅内存约束无新增持久证明；限定源码复签无新增A接口/Host事项，P0-24及阶段3整体仍由协调验收。

按B交接先只读核A接口，未实现生产或新增测试。`src/agent/sub/SubagentProvider.ts`的SubagentRunRequest拟加`readonly operationDeadline?:string`；SubAgentSessionOptions原Omit自动继承，`src/agent/sub/SubAgentSession.ts`在runSidecar的loop.run.execution.identity仅有值时放同一operationDeadline，不复制父runId/operationId/idempotencyKey、不从相对timeout反造父绝对身份。SubAgentSession.run的原request spread及sidecar provider原spread已可携字段，不需另一个请求DTO。SubagentProviderRegistry原resolved request沿原请求透传，是否需要过期门禁由其原执行owner接。

续接拟在`src/session/transcript/TranscriptEntry.ts`原AgentContinuableSubagentDescriptorData及`src/agent/sub/SubagentDescriptor.ts`原ContinuableSubagentDescriptorInput/snapshot/parse白名单增加同名`readonly operationDeadline?:string`，只保存新start当时已知的最早绝对约束；有值须为Date.parse有限的字符串，保留原绝对值而非每次恢复Date.now()+timeout。缺字段按旧无已知期限兼容，不创建默认值；非法不能当缺省。此兼容不同于definitionMaxTurns旧未知执行拒绝，不混用三态。原严格旧reader可能拒新字段限制继续保留。

Host.create/resume只materialize child，不提交followup；现有接口无需新增deadline。B Manager负责从descriptor原值、可信父调用和本次更严约束取min并提交原execution，过期新效果前拒绝，已启动按原取消/dispose/drain。descriptor仅创建时事实，不能据此声称较晚followup更严限制已持久、跨cold完整保留，若需该保证须先核原入队事实而非改写首descriptor。协调README已锁B OneShot/Manager/Port、B ToolContextBuilder、D工具类型/调用、E sidecar接线；A不跨写。本段仅提出A上述四文件准确写集与后续A独占专项，待协调锁签名/写权，不实现累计树ledger、不关闭ME490或阶段3。

唯一writer：src/session/persistence/SessionPersistence.ts、JsonlSessionPersistence.ts、src/session/fork/NodeProjectSessionForkPort.ts、ProjectSessionForkPort.ts；其余A原宿主文件先列准确路径。原阶段1/2整文件例外优先；新增tests内A-phase3-*仅本组写。本组只写本表，协调写README/acceptance。

首批动作：先核原STATE/SESSION及A附录缺口，锁定版本/历史点含义；失败保留原快照、未来版本拒绝、fork新身份且对应原点；与B交插件state接口，与D交文件/world能力，与E交公开恢复程度。

门禁：先从phase-0-work-items的P0-22–25及本组附录登记精确锚点→代码/Port→最小反例→工件。保留历史失败，实际调用get_goal；无未完goal才create本组有界目标，不设预算；旧未完不可假complete，不能恢复/改目标则记原工具结果继续授权工作。新增catch保留等级/关联与原语义。

不新建第二store/registry/history/retry；不安装/部署/提交推送/共享dist/额外provider。先定向验证、对应端复签，阶段0四场景适用格保留但不重复完整全集。缺环境只阻断相关依赖，不标通过。
