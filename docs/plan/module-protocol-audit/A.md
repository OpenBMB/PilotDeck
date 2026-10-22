# A 当前版本模块协议审查

结论：**不符合，不能声明 A 域或全部模块协议通过**。本轮完成按实际公开边界的适用条款审查与最小反例，未修生产代码。A 记录两项 P1、五项 P2 观察，其中恢复问题沿用原 `A-INT-RECOVERY-01`；manifest/entity 两项归入 E 的全局 ID，全球不重复计数。原节点恢复修复仍有效，本轮发现的是主会话默认恢复入口残余。

## 基线与写集

- 2026-10-22，HEAD `c2ce6d275164bc1224d0b53df6acb64ddaf0f1c3`，分支 `standalone_alpha1_clean_1009`，ahead 37。
- 实际工作树 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`；开始及收尾原 dirty 为 `pnpm-lock.yaml`，新增审查报告目录由各组写入。A 唯一 repo 写集为本文件。
- 外部反例与日志：`/Users/a1/.codex/artifacts/pilotdeck-module-protocol-audit-20261022/A/`。保留 native JSONL 反例目录 `recovery-h7vDBj`；不触用户文件、不 provider、不安装、不共享 dist/node_modules、不 commit/push/deploy、不计算校验和。
- C 已完成来源核对，结论见 `C.md:5–21`：当前 checkout 与可见历史不能证明原 canonical 46 清单，保持**来源缺证**。A 已核实装配身份为 `AgentSessionRuntimeBundle.ts:458–495` 的 M04 transcript/M18 metadata；Handle、FileHistory、Storage 按真实边界由 A 审查。以下**不是新的模块计数，也不把 M04/M18、七槽、目录数当 46**，不能相加推算数量。
- 本轮 manifest 和实体 producer→共享 sink→公开 query 均为适用项，不沿用旧报告“范围外”。审查完成不表示实现验收完成；用户追加修复授权由协调去重、锁定唯一 writer 后派发，本轮不抢修。

## 权威与判定

| 代号 | 权威及适用条款 |
| --- | --- |
| I/S | `docs/architecture/module-entity-contract.zh.md:44–48,118–141,285–295`：真实公开边界、唯一状态 owner、UNI-01–08、依赖与 ready |
| M | 同文 `157–174`：manifest/等价记录、contractVersion、implementation、scope、provides/requires、能力及构造前验证 |
| R | 同文 `178–193,304–316`；`agent-runtime-contract.zh.md:158–181,195–201`：命令/查询/观测、操作身份、原收据、unknown、幂等及部分成功 |
| L | `module-entity-contract.zh.md:197–211,297–302`；`lifecycle-units.zh.md:13–33,51–75`：停止接单、实际排空、重复 dispose、原 generation、完成屏障 |
| P | `module-entity-contract.zh.md:326–339`；`extension-session-contract.zh.md:60–96`：只读迁移、投影失效、恢复/fork、新身份、插件/文件/world分别报告 |
| Q | `module-entity-contract.zh.md:262–273,341–346` 和 UNI-02/05/06/08：producer/sink/query、原身份、保留/缺口、完整性与业务确认分离 |
| T | `module-entity-contract.zh.md:623–648`；`docs/pilotdeck-module-communication-sop.zh.md:3–17`：领域类型权威、兼容、生效边界、原 v2 wire |

四类判定为符合、不符合、缺证、不适用。“符合”只表示表中具体条款与实现范围；不覆盖同一行其他缺口。同步纯 query 的业务重试、外部网络断连和独立资源释放不适用时明列理由。未给所有 helper 机械标 PASS，也不宣称全仓逐行风格通过。

## 实际边界与逐条矩阵

| 实际边界/入口与 owner/scope | M 声明/依赖 | S 唯一写入与 R 收据/重试 | L 取消/排空/替换 | P 恢复/版本/投影 | Q 实体链 | T 兼容/当前证据 |
| --- | --- | --- | --- | --- | --- | --- |
| AgentSession/Handle；`src/agent/session/AgentSession.ts:87–98,190–321,357–446`、`src/agent/scope/AgentHandle.ts:48–505`；Session持有turn状态/inbox，Handle持有活跃占用、准入和dispose Promise，session scope | **不符合**：公开生命周期边界没有自身等价装配记录，见 MANIFEST-01；M04不能代替Handle | **符合**：Handle admissionTail、activeRuns与Session projection不另建业务历史；submit finally才releaseRun，followup只确认准入。completedTurn由原recorder提交。**缺证**：直接裸Session并发submit不由Handle保护，不能把Handle保证外推所有裸调用 | **不符合** HANDLE-01；正常路径停止接单、等待admission/active iterator、同一dispose Promise符合。不是“有异常也确认资源释放” | **不符合** 原 RECOVERY-01 的默认resume入口；已有projection读取与新runtime身份不恢复旧Promise符合 | **符合** Handle producer→RuntimeObservation→共享RuntimeEntityStore→E query的process_local接线；**不符合**失败时confirmed disposed | **符合** 21项中Handle三项；无真实provider/远端释放证明。D已确认Handle状态唯一finding归A |
| AgentSessionEventRecorder/Transcript writer；`AgentSessionEventRecorder.ts:113–194,535–549,608–635`，`JsonlTranscriptWriter.ts:56–123,328–346`；每session recorder，原writer独占append | **符合** M04记录 `AgentSessionRuntimeBundle.ts:458–482`包含版本/scope/state/lifecycle并在constructor:114校验；**缺证**：所选注入writer实际方法/版本未与静态字符串表绑定，未认证任意外部writer | **符合**：SessionRuntime串行分配sequence；writer先拷贝输入，同entry attribution/ack；completeTurn仅原recorder；unknown不由observation裁决。**缺证**：所有recordKind及外部backend完整矩阵非本次定向21项 | **符合** close链与Handle drain的正式接线 `createAgentSession.ts:219–229,254–286`；**缺证**异常关闭所有外部backend语义 | **符合** 原log重放、receipt query走持久owner；未来格式拒绝；不保证 arbitrary full-state fork | **符合** durable SessionEntitySource泛型entry/turn读取；**不符合**领域全覆盖见 ENTITY-01 | **符合** 保留void/confirmation-only兼容与v2 owner；只读核当前源码，不提升历史全套结果 |
| CommitReceipt/commitTranscript；`src/agent/runtime/context/CommitReceipt.ts:60–172,179–213`；原writer为键的操作memo，不是第二份持久账本 | **缺证** 独立可替换模块身份：当前是宿主原提交helper；不将其强行算原46独立模块 | **符合**：descriptor绑定session/turn/operation/完整entry集合；payload冲突拒绝；先query原事实，只补已证明缺失后缀；失败无事实保持unknown，receipt来自同entry，不用snapshotState推收据 | **符合**：save被await，无abort race提前释放；**不适用**独立模块卸载/连接重建，本helper不拥有连接/资源树 | **符合** 通过writer.queryCommitEntries读取原历史，冷恢复不重跑业务effect；无descriptor旧void仅confirmation-only | **符合** `session.commit`经current RuntimeObservation到live source；**缺证**不在observation scope内调用时没有记录，完整历史不能承诺；见ENTITY-01 | **符合** 原code/outcome unknown类型；ContextStore apply端由B主审，A不重复认证 |
| ProjectSessionPersistenceProvider/SessionPersistence；`ProjectSessionStorageProvider.ts:15–88`、`JsonlSessionPersistence.ts:20–179`；backend拥有durable bytes/写锁 | **不符合** MANIFEST-01：可注入create不声明实际provider契约版本/能力/资源依赖记录 | **符合** native wx pid/token独占、append串行、外来session拒绝、ack不确定后cursor失效；lock残留明确拒绝，无暗中TTL重抢 | **符合** close同一Promise，await writeTail/lock并核token释放；**缺证**外部provider acquire/close可选，未证实其跨进程排他 | **符合** read不升级；显式upgrade验证→原始backup→临时文件→rename，未来格式拒绝；未实施任意相邻版本迁移 | **不符合** ENTITY-01：持久事实可查，backend/lock/upgrade生命周期无独立实体追踪 | **符合** native格式定向测试；**不适用**本地JSONL网络重连，远端provider不由native结论覆盖 |
| ProjectSessionStorage/Runtime；`ProjectSessionStorage.ts:420–589`、`SessionRuntime.ts:124–221`、`SessionPersistenceBinding.ts:7–18`；Runtime为序列/domain owner，binding调用唯一backend | **不符合** MANIFEST-01：provider/checkpoint/projection依赖未纳入完整实例记录；M04只说明writer选择 | **符合**：persistence failure propagate后Runtime fence；restore时hold writer、validate log/domain/ledger再发布projection与runtime；queryCommitEntries读原backend；投影不反写历史 | **符合**：restore/append互斥门禁、dispose缓存Promise、finally完整尝试checkpoint/projection/binding/backend并aggregate；**缺证**restore中取消/所有外部cleanup真实资源行为 | **符合**：checkpoint匹配原log才复用，不匹配重建；冷history可读不等于可运行（默认resume残余另列） | **符合** 泛型durable entry source；**不符合** ENTITY-01全实体覆盖 | **符合** 当前selected backend无JSONL fallback；兼容deprecated read能力仍需调用方准确选择 |
| SessionProjectionRegistry/Driver/Checkpoint；`SessionProjectionRegistry.ts:17–89`、`SessionProjectionDriver.ts:45–155,157–235`、`checkpoint/SessionProjectionCheckpointStore.ts:30–99`、`SessionProjectionCheckpointBinding.ts:23–76`；可重建cache/definition owner | **不符合** MANIFEST-01；**符合**局部definition name/version、重复名拒绝、checkpoint envelope版本/水位验证 | **符合** snapshot/stateOf克隆，注册重复拒绝；checkpoint只派生缓存，失败不改变持久业务；**不适用**业务operation receipt，此层不确认业务副作用 | **符合** subscription/driver释放、缓存写尾等待；**缺证**直接CheckpointBinding并发dispose第二次提前返回（39–43）的独立公共排空语义，storage层已有同Promise wrapper，未将该内部路径另计confirmed bug | **符合**定义version/source anchor不匹配重建；missing required projection通过require拒绝而非空状态 | **不符合** ENTITY-01：definition/cache生命周期无共享source；不是要求cache成为业务权威 | **符合** 本轮checkpoint测试；**不适用**同步registry网络wire，remote query归E |
| SessionMetadataStore；`SessionMetadataStore.ts:12–125`，M18 entry `AgentSessionRuntimeBundle.ts:484–494`；session私有projection、原Transcript持久 | **符合** M18等价记录与M04 dependency；**缺证**记录声明的实际backend能力/版本一致性 | **符合** snapshotCandidate/clone隔离、writeTail串行、persist成功才merge、用户标题pin；merge排除forkOperation/plugin history，不重复发布事实 | **符合**closed拒绝新record，close等writeTail；**不适用**独立网络取消，此owner仅writer命令队列 | **符合**restoreFromReplay只投影、reappendTail不混入专有fork/plugin事实；**缺证**所有title/model迟到跨代行为不由本次21项认证 | **不符合** ENTITY-01：仅generic entry，session.metadata实体查询不可用 | **符合**现有JSONL元数据兼容；未重复本轮旧title专项 |
| Resume/load/Factory持久装配；`resumeAgentSession.ts:67–150`、`ProjectSessionStorage.ts:309–383`、`ProjectSessionFactory.ts:159–235,238–306,422–493`；Factory临时装配/回滚，registry持generation | **不符合** MANIFEST-01完整能力预检；required load语义有显式选项 | **符合** 显式load检查exact project/workspace/session与未决；**不符合** RECOVERY-01普通resume省略门禁，不能由ledger同ID拒绝推新ID安全 | **符合** recreate必须原Handle release，随后restore新storage、不回填旧writer cursor；assembly error与rollback聚合；**缺证**所有外部初始化/cleanup组合 | **不符合**主session cold admission；**符合**SopNodeSessions当前复用recovery分类与原unknown，原节点修复不撤销 | **不符合** ENTITY-01：恢复范围/装配失败未有完整共享实体链 | **符合**Factory source/业务owner分离；E负责registry/adapter/SDK最终边界，B负责SOP运行时 |
| ProjectSessionForkPort/SessionForkOperation/native；`ProjectSessionForkPort.ts:1–95`、`SessionForkOperation.ts:14–135`、`NodeProjectSessionForkPort.ts:197–267`；源writer保存plan/result，backend发布目标 | **不符合** MANIFEST-01所选fork提供者契约/能力版本缺记录；optional prepare/query必须显式能力，不能猜支持 | **符合** source operation/payload/target/receipt校验、只读query、重复prepare只有一次created，ack-loss冷query原结果；不另建ledger | **符合**临时发布rename/失败清理；**缺证**rename后cleanup失败及owner失败组合不具全局原子保证；query不自动retry fork | **符合**已选sourcePosition、目标新session、禁止晚plugin快照、aux/history/plugin/files/world分列，文件不默认restore，world unavailable；没有原子全状态承诺 | **不符合** ENTITY-01：fork fact只generic entry，fork operation实体生命周期source缺失 | **符合** 本轮fork op1项含ack-loss/cold原history不变；外部backend/real sidecar/跨主机不在证明内 |
| ProjectSessionReplacementPort/native；`ProjectSessionReplacementPort.ts:12–63`、`NodeProjectSessionReplacementPort.ts:245–376,391–518`；backend拥有backup/journal/rewrite/recover，Gateway拥有reservation | **不符合** MANIFEST-01；journal v1/v2不等于module contractVersion | **符合**original bytes/identity/domain验证、settlement retention、固定transaction ID、finalize commit须accepted input、rollback保原body；**缺证**所有ack-loss prepare/finalize可查询幂等，Port无原operation query，不能承诺无条件重试 | **符合**native withReplacementWriter独占并finally close；live owner跳过recovery；**缺证**SIGKILL残锁后recovery路径和外部provider真正释放，不按历史green推PASS | **符合**startup recovery分别committed/rollback/skipped/failures；**缺证**discoverProjectChatDirs:379–387/readdir:263–267吞I/O失败缺诊断，未跑故障counterexample，不新增confirmed项 | **不符合** ENTITY-01：journal transaction/恢复没有共享实体source | **缺证**本轮仅静态核真实入口，不宣称replacement全验；Gateway stale-turn/drain归E |
| FileHistoryStore/FsPort/BackupStorage/Bundle；`FileHistoryStore.ts:107–163,171–289,339–485`、`FileHistoryFsPort.ts:2–13`、`types.ts:60–64`、`SessionFileHistoryBundle.ts:28–54`；session owner管理snapshot/backups，Fs只执行I/O | **不符合** MANIFEST-01：可替换Fs/blob能力未声明scope/版本/依赖/lifecycle记录 | **不符合** FILE-01提交前污染去重、FILE-02可变getState别名；**符合**mutex串行、原Transcript callback、不建第二份持久历史 | **缺证**没有独立stop/drain/dispose Port，Bundle仅返回store，writer关闭后future admitted工作及资源生命周期不能认证；**不适用**Fs port连接断连协议，本地注入Fs无连接 | **不符合** FILE-03 oversize→null→rewind删除；**符合**普通missing/conflicts分别返回、逐文件atomic rename不承诺多文件原子、before_turn checkpoint独立选择 | **不符合** ENTITY-01：snapshot generic entry可读，file snapshot/backup/rewind实体无完整共享链 | **不符合**当前文件恢复保护；外部受控Fs反例，未Linux/Windows、真实用户文件或全产品UI验收 |
| DataPlane/ReadSide/catalog/search/transcript reader；`ProjectSessionDataPlane.ts:64–122`、`ProjectSessionReadSideBundle.ts:31–39`、`ProjectSessionTranscriptReader.ts:24–46`、`SessionList.ts:27–93`、`NodeSessionSearchPort.ts:32–69,187–229`；application选backend，read-side不写权威 | **不符合** MANIFEST-01：catalog/search/fork/replacement选中实现无独立版本记录；**符合**non-native缺能力用unavailable Port，无暗中JSONL fallback | **符合**exact transcript/digest走同selected provider+完整history验证，无写/模型调用；**缺证**catalog I/O错误返回空数组、search malformed行skip且Result无completeness/reasons，不能认证完整读取 | **不适用**纯catalog/search query不持有业务运行资源，无需虚构abort业务receipt；底层reader失败归调用owner | **符合**transcript复制输出；**缺证**search:203仅JSON.parse未走decodeTranscriptEntry，未来格式/search与history读取一致性未有本轮counterexample | **符合**不冒充独立entity sink；**缺证**read-side旧API对缺口表达不足，不据空结果推无实体 | **符合**data-plane定向回归；旧aggregate deprecated保留。catalog/search缺口如全局修复需E确认消费映射 |

上述“缺证”是明确的实现/验证边界，不自动按新缺陷修复；尤其注入provider能力、独立内部组件dispose、search/cat缺口需要先锁定适用公共合同与最小验收。没有用“目标文档尚未落地”规避 manifest/Q 的明确审查要求。

## 可复现问题

### A-INT-RECOVERY-01：默认主会话恢复绕过未决准入（P1，残余范围）

- **不符合** extension-session `90–92`、UNI-03/05、未知结果先核原操作要求。原 ID 保留；上一轮节点 `SopNodeSessions` 修复仍有效。
- 位置：`src/session/resume/resumeAgentSession.ts:75–83` 只有 `requireExisting` 才执行recovery admission；`src/cli/ProjectSessionFactory.ts:171–188` 普通create默认省略它。`initializeAgentProjectSessionScope` 对已有history只返回false，不拒未决。
- 触发：原history存在open turn和`agent_loop_operation_terminal/result_unknown`，默认resume不带requireExisting，再以新turn/operation提交。
- 当前反例：`recovery-and-query.mts`，native JSONL→关闭原writer→生产resume/Session/Handle/TurnRunner→计数loop。原classifier `canContinue=false`、unresolved turn+operation；仍发布Handle、runnerCalls=1，新turn_result实际持久，旧unknown保留，exit0。
- 影响：可能在原effect未确认时接纳新工作；同operation ledger的防重不能覆盖换新逻辑身份的工作。不声称已真实provider重复副作用。
- owner：A `resumeAgentSession`/Factory持久准入；B已确认报告交叉引用且不撤销节点修复；E若不同入口需要显式区分“仅只读恢复/允许运行”则负责消费者映射。最小验收应分别覆盖默认resume、显式load、reload、新建空history及queued/incomplete/unknown，模型前拒绝且不添新事实。

### A-MPA-FILE-03：超限既有文件被当作原本不存在并删除（P1）

- **不符合**状态/部分成功 `313–315`、SESSION显式文件恢复和缺口报告。位置：`src/session/filesystem/createBackup.ts:61–66` 对超限文件返回`backupFileName:null`；`FileHistoryStore.ts:154–162`只warn后保存；`restoreBackup.ts:39–46`将null解释为原文件不存在并unlink。
- 反例：`probes.mts`中受控Fs报告existing file size6、maxFileBytes1；trackEdit成功，rewind调用unlink，返回filesChanged1/missing0/conflicts0，exit0。没有真实删除用户文件。
- 影响：用户显式rewind/restoreFiles可能删除原本存在但未备份的文件，而不报告无法恢复。`warn`不改变被持久化的歧义null语义。
- owner：A FileHistory类型/backup/store/restore；E已收到公开文件恢复验收边。最小验收为oversize与真正ENOENT必须不同语义，cold replay同样不能删除未证明原不存在的文件。

### A-MPA-HANDLE-01：释放失败仍确认 disposed（P2）

- **不符合** lifecycle `299–302`，失败不得伪造disposed。位置：`src/agent/scope/AgentHandle.ts:335–346`，onDispose失败记录error，finally仍state=disposed和recordState；`:71–75`固定phase=confirmed。
- 反例：原AgentSession+TurnRunner，onDispose在受控resource仍live时reject。dispose正确AggregateError、重复同Promise，但public state=disposed，sink收到`agent.handle.disposed/confirmed`，exit0。
- 影响：查询与state误称释放完成，可能触发依赖释放成功的接管逻辑；不是“错误被吞”，Promise错误确实保留。现有`tests/agent/scope/D-handle-disposal.spec.ts:27`期待disposed，不能作为合同成立依据，也未改该测试。
- owner：A Handle状态/观测，D确认不重复计资源provider项。验收须区分不可接单与已释放，失败查询保原因，重复dispose等待原结算，不从失败伪造确认。

### A-MPA-FILE-01：快照保存失败后重投被内存去重误确认（P2）

- **不符合**先确认再投影/unknown核对 `agent-runtime-contract:103–105`、UNI-03/07。
- 位置：`FileHistoryStore.ts:136–162`先trackedFiles/openSnapshot/backup赋值再await onSnapshotRecorded；`:138–141`重复file/message直接return；`run:479–485`失败后仍允许下个任务。
- 反例：callback第一次拒绝，首trackEdit reject；同file/message第二次trackEdit resolved且saveCalls仍1、durableRecords0，exit0。
- 影响：调用方可继续文件修改，但恢复历史缺该备份；不能把重投resolved当持久确认。生产Bundle `SessionFileHistoryBundle.ts:34–40`明确接原Transcript callback，因此不是仅测试假能力。
- owner：A原store提交/投影。验收须区分known failure与ack-loss，核原事实或保unknown，不重复外部effect、不让候选去重冒充确认。

### A-MPA-FILE-02：getState 暴露可变 owner 别名（P2）

- **不符合** UNI-03/07及方法输入输出owner规则。位置：`FileHistoryStore.ts:120–122`直接返回`this.state`，`filesystem/types.ts:36–45`是可变Array/Set/Record/Date。
- 反例：取getState结果后splice snapshots/clear trackedFiles，再次query立即变空；没有调用owner mutation/Transcript。与FILE-01同外部脚本独立断言成立。
- 影响：持有公开query结果的consumer能改变后续rewind/backup保留及snapshot状态，绕过mutex/持久写入，不是合法的只读projection。
- owner：A store public query。最小验收为所有嵌套snapshot/backups/expected state/Date/Set隔离，修改返回值不能改变owner，保持既有读取兼容。

### A-MPA-MANIFEST-01：A 域声明只覆盖 M04/M18，未绑定实际可替换能力（P2）

- 全局归并 ID：`E-MPA-MANIFEST-01`，本节是 A 领域子项，不新增全局缺陷计数。
- **不符合** module声明 `159–174`、UNI-04；不是仅找不到一个manifest文件。
- 实读`AgentSessionRuntimeBundle.ts:111–114,458–495`：只有M04 transcript和M18 metadata两条static assembly record。M04实现名由options是否有transcript/storage决定，provides方法是固定字符串；`compose:130–173`随后直接选择storage/transcript与其他Ports。
- `ProjectSessionDataPlane.ts:64–91`、`ProjectSessionStorageProvider.ts:31–36`、Factory:159–203与FileHistory Bundle:28–41实际提供多种可替换persistence/catalog/search/fork/replacement/checkpoint/Fs/blob能力，但所选实现无完整契约版本、requires/safety/default/资源owner/activation记录，也未把实际返回对象的方法与record方法能力核对。Projection definition/journal/JSONL version不能充当这些module版本。
- 影响：可以静态通过M04/M18验证，却未证明所选backend提供所有依赖或其资源语义；不能据两条记录推全A模块可替换协议合格。未主张当前native必然启动错误。
- owner：A原SessionRuntimeBundle/DataPlane/Factory持久装配；E拥有共享validator/全局composition，C负责canonical模块身份。建议复用现有record机制并先确定每个公开边界映射，不新建第二份registry，不要求每个helper成为module。
- **缺证边界**：未发现其他位置的等价完整A装配记录；已查A实际生产入口和上述文件，未无界扫全仓。若其他owner提供准确等价记录可重新判定。

### A-MPA-ENTITY-01：泛型 entry 不能证明 A 域全部实体追踪查询（P2）

- 全局归并 ID：`E-MPA-ENTITY-01`，本节是 A 领域子项，不新增全局缺陷计数。
- **不符合**UNI-02/05/06/08和`341–346`完整接线；**符合**已有unavailable/process_local如实表达，不把缺记录说成实体不存在。
- producer现状：Handle `AgentHandle.ts:71–75`、commit `CommitReceipt.ts:150–165`接共享RuntimeObservation；`SessionEntitySource.ts:19,70–81`只advertise`session.entry/session.turn`，所有metadata/file/plugin/fork条目折为entry。`RuntimeEntityStore.source:171`只列live已支持类型，不包含metadata/fork/replacement/file snapshot等生命周期。
- production sink/query：`createLocalGateway.ts:1243–1248,1260–1276`同entityStore与selected storage source；`composition/entityQuery.ts:39–46`按advertised类型选择，`:78–92`只投影entity change，不将generic entry的metadata数据暴露成领域实体。
- 反例：原SessionRuntime持久形状metadata entry→SessionEntitySource→实际createEntityQuery；generic entry返回1条，`session.metadata`返回unavailable/entity_source_unavailable，exit0。不是UI问题，也没有创建新业务store。
- 不完整清单：metadata实体创建/变更/恢复、fork operation planned/completed/unknown、replacement transaction/恢复、file snapshot/backup/rewind、storage/lock/format升级、projection definition/cache生命周期。泛型entry可保留原事实，但不等价这些领域的实体查询与revision/cause链。session.commit目前仅live，冷durable source不能按该entityType恢复其完整历史。
- owner：A领域producer/source；E共享query/sink/public adapter主审，双方已经直接交接去重。最小验收要用真实生产共享sink与至少两个A实体来源验证scope、原ID/sequence、operation因果、cold gaps、分页/retention和无业务副作用，不靠加类型名即判PASS。

## 跨组交接与不重复计数

| 边 | 唯一 finding owner / 本组结论 | 共同验收要求 |
| --- | --- | --- |
| D interaction→A recorder→SessionEntitySource | D `D-INT-01`。D artifact `D/identity-probe.ts/.log` exit0：实际ask工具将parent-turn填入toolCallId，导致toolCallId丢失，父turn当前仍正确；按Channel契约传真实toolCallId时durable adapter又将它当turn。A源码确认query直接沿entry.turnId，不修正因果。**不能写成当前ask_user_question已经写错父turn** | D请求/adapter保留两字段，A原recorder与持久query同时核父turn和callId；不以修generic projection掩盖源字段错误 |
| B PlanTodo并发merge→A异步writer | B主记领域读改写缺陷，B已报告两个gate后的并发merge均ack但最终只b。A writer允许异步并串行append，不替领域算merge | B按owner串行读改写、原Transcript/冷projection保全部确认项；A不抢同字段writer |
| B SOP节点恢复→A recovery classifier | 原A-INT-RECOVERY-01节点修复有效；B本轮引用主session残余 | 节点和主session准入分别验证，新turn不能绕过旧unknown；不把旧修复报告改成未实施 |
| A Factory/Handle→E registry/SDK/query | A只持久装配与Handle状态；E共享查询和registry generation。HANDLE-01、ENTITY-01已直接交接 | 两端分别确认资源drain和generation发布、错误及completeness保真；mock单端不代表全产品 |
| judge consumer capability | 用户答复保持原文件范围，接口交RuntimeObservation owner；当前HEAD `RuntimeObservation.ts:100–101`已有hasDeliveryConsumer、Bundle:249–252已调用 | 本轮不再扩文件或重复补接口，不把旧答复当新生产修改授权 |

## 证据与限制

1. `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx .../A/probes.mts`，最终actual exit0；`probes.log`确认Handle false disposed、file保存失败重投、getState外部mutation及oversize删除。所有资源失败/Fs均受控注入，不冒充真实磁盘故障/外部provider。
2. 同环境执行 `.../A/recovery-and-query.mts` actual exit0；`recovery-and-query.log`确认native JSONL cold reopen、生产Session/Handle/TurnRunner新turn实际落盘及generic/shared query缺实体。Loop为计数实现，不联网、不真实provider。
3. 最小相关现有回归：`node --import tsx --test tests/session/project-session-data-plane.spec.ts tests/session/A-remediation-fork-operation.spec.ts tests/session/A-phase3-transcript-format.spec.ts tests/session/session-projection-checkpoint.spec.ts tests/agent/session/A-remediation-handle-history.spec.ts`，`focused.log`实际21/21、fail0/cancelled0/skipped0、exit0。只证明这些正常/已覆盖失败分支，不反证上面的新counterexample。
4. 前轮 `A-sop-node-recovery`修复证据仅用于定位已改源码与恢复准入边界；本轮未重复历史全绿，不把旧真实stdio/TCP deterministic证据改称本轮已跑。
5. 无全仓build/tsc、无provider、无Linux/nsjail/Windows、无真实外部DB/OBS、无整产品浏览器/SDK/部署验收。F1树累计预算、Windows/旧sidecar原排除仍保留，不记PASS。
6. C 已锁定原46清单来源缺证，并确认本组 M04/M18 实际装配映射；C 仅复核 model/receipt，不重复 A 的 Handle/FileHistory/恢复问题。其他组相邻Port、manifest全局重叠仍由C/E汇总。新修复须在协调去重并锁定writer后另建修复goal，不能由本审查的goal complete推实现完成。

本轮A审查交付完成，结果为不符合；所有列出的实际边界已有条款判定、来源/反例和限定，不宣称原46口径已确认或全仓实现验收通过。
