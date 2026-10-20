# A 组 AST 符号覆盖协调台账

本台账由 `symbol-inventory.mjs` 的同一 86 文件/2,507 节点输入生成。它只核对确定性阅读边界，不把测试通过、索引存在或运行时注册数当作行为验收。每个 AST 节点恰好落入下列一种分类；同一函数中的局部变量、闭包和 catch/finally 沿其所在范围单独计数。

分类定义：`explicit-symbol-range` 是当前行为表明确点名并覆盖完整节点范围的符号；`grouped-range` 是行为表按同一文件/模块范围成组核对、但没有逐项单列的节点；`parent-covered-detail` 是字段、局部变量、闭包或 catch/finally，行为随已审父范围核对，不单独代表 owner；`read-but-not-behavior-reviewed` 是已经读过或列入索引、但当前没有可引用行为范围的节点；`outside-A-ownership` 是为交接或类型边界读取、其实现验收属于其他组的节点。后两类不能记为 PASS。

总计：86 文件 / 2507 节点。 explicit-symbol-range=251;  parent-covered-detail=1585;  grouped-range=671

## 文件级分类

| 文件 | AST 节点 | 文件边界 | 节点分类计数 |
| --- | ---: | --- | --- |
| `src/agent/session/AgentSession.ts` | 62 | partial-review | explicit-symbol-range=31, parent-covered-detail=31 |
| `src/agent/session/AgentTurnInbox.ts` | 31 | grouped-review | grouped-range=17, parent-covered-detail=14 |
| `src/agent/session/AgentSessionState.ts` | 8 | grouped-review | grouped-range=6, parent-covered-detail=2 |
| `src/agent/session/createAgentSession.ts` | 34 | partial-review | explicit-symbol-range=9, parent-covered-detail=25 |
| `src/agent/session/AgentSessionRuntimeBundle.ts` | 46 | partial-review | explicit-symbol-range=6, parent-covered-detail=40 |
| `src/agent/session/AgentSessionScopeBundle.ts` | 22 | partial-review | explicit-symbol-range=6, parent-covered-detail=16 |
| `src/agent/session/AgentSessionEventRecorder.ts` | 108 | grouped-review | grouped-range=15, explicit-symbol-range=40, parent-covered-detail=53 |
| `src/agent/session/ManualCompactionController.ts` | 38 | grouped-review | grouped-range=3, explicit-symbol-range=11, parent-covered-detail=24 |
| `src/agent/modules/context/durableContextRuntime.ts` | 25 | grouped-review | parent-covered-detail=21, grouped-range=4 |
| `src/agent/turn/TurnInputProcessor.ts` | 5 | grouped-review | grouped-range=4, parent-covered-detail=1 |
| `src/agent/turn/InputAdmission.ts` | 2 | grouped-review | grouped-range=2 |
| `src/agent/protocol/input.ts` | 7 | grouped-review | parent-covered-detail=2, grouped-range=5 |
| `src/agent/turn/TurnRunner.ts` | 212 | partial-review | explicit-symbol-range=38, parent-covered-detail=174 |
| `src/agent/turn/HostTurnUnitRuntime.ts` | 22 | grouped-review | grouped-range=8, parent-covered-detail=14 |
| `src/agent/turn/TurnEnvironment.ts` | 3 | grouped-review | grouped-range=2, parent-covered-detail=1 |
| `src/agent/turn/permissionOverrides.ts` | 6 | grouped-review | grouped-range=2, parent-covered-detail=4 |
| `src/agent/runtime/context/CommitReceipt.ts` | 29 | grouped-review | grouped-range=8, parent-covered-detail=21 |
| `src/session/transcript/TranscriptWriter.ts` | 3 | grouped-review | grouped-range=3 |
| `src/session/transcript/InMemoryTranscriptWriter.ts` | 34 | grouped-review | grouped-range=26, parent-covered-detail=8 |
| `src/session/transcript/JsonlTranscriptWriter.ts` | 56 | grouped-review | grouped-range=27, parent-covered-detail=29 |
| `src/session/transcript/TranscriptReader.ts` | 18 | grouped-review | parent-covered-detail=12, grouped-range=6 |
| `src/session/transcript/TranscriptReplay.ts` | 2 | grouped-review | grouped-range=2 |
| `src/session/transcript/TranscriptChain.ts` | 25 | grouped-review | grouped-range=4, parent-covered-detail=21 |
| `src/session/transcript/TranscriptEntry.ts` | 62 | grouped-review | grouped-range=55, parent-covered-detail=7 |
| `src/session/transcript/CompactSnapshot.ts` | 7 | grouped-review | grouped-range=4, parent-covered-detail=3 |
| `src/session/events/SessionRuntime.ts` | 51 | grouped-review | grouped-range=18, parent-covered-detail=33 |
| `src/session/events/SessionEventStore.ts` | 10 | grouped-review | grouped-range=10 |
| `src/session/events/InMemorySessionEventStore.ts` | 6 | grouped-review | grouped-range=4, parent-covered-detail=2 |
| `src/session/events/JsonlSessionEventStore.ts` | 5 | grouped-review | grouped-range=4, parent-covered-detail=1 |
| `src/session/events/SessionEventLogValidation.ts` | 12 | grouped-review | grouped-range=9, parent-covered-detail=3 |
| `src/session/events/SessionDomainValidation.ts` | 59 | grouped-review | grouped-range=33, parent-covered-detail=26 |
| `src/session/persistence/SessionPersistence.ts` | 2 | grouped-review | grouped-range=2 |
| `src/session/persistence/InMemorySessionPersistence.ts` | 6 | grouped-review | grouped-range=5, parent-covered-detail=1 |
| `src/session/persistence/JsonlSessionPersistence.ts` | 20 | grouped-review | grouped-range=7, parent-covered-detail=13 |
| `src/session/persistence/SessionPersistenceBinding.ts` | 3 | grouped-review | grouped-range=1, parent-covered-detail=2 |
| `src/session/projection/AgentTranscriptProjections.ts` | 92 | grouped-review | parent-covered-detail=62, grouped-range=30 |
| `src/session/projection/SessionProjectionDriver.ts` | 53 | grouped-review | grouped-range=18, parent-covered-detail=35 |
| `src/session/projection/SessionProjectionRegistry.ts` | 24 | grouped-review | grouped-range=12, parent-covered-detail=12 |
| `src/session/projection/SessionProjectionCheckpointCodec.ts` | 46 | grouped-review | grouped-range=15, parent-covered-detail=31 |
| `src/session/projection/SessionProjection.ts` | 13 | grouped-review | grouped-range=13 |
| `src/session/projection/BuiltinSessionProjections.ts` | 2 | grouped-review | grouped-range=1, parent-covered-detail=1 |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts` | 23 | grouped-review | parent-covered-detail=11, grouped-range=12 |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts` | 22 | grouped-review | grouped-range=9, parent-covered-detail=13 |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts` | 19 | grouped-review | grouped-range=7, parent-covered-detail=12 |
| `src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.ts` | 6 | grouped-review | grouped-range=3, parent-covered-detail=3 |
| `src/session/storage/ProjectSessionStorage.ts` | 57 | partial-review | explicit-symbol-range=25, parent-covered-detail=32 |
| `src/session/storage/ProjectSessionStorageProvider.ts` | 7 | grouped-review | grouped-range=6, parent-covered-detail=1 |
| `src/session/storage/ProjectSessionDataPlane.ts` | 24 | grouped-review | grouped-range=17, parent-covered-detail=7 |
| `src/session/storage/ProjectSessionWriteCoordinator.ts` | 10 | grouped-review | grouped-range=3, parent-covered-detail=7 |
| `src/session/storage/SessionList.ts` | 119 | grouped-review | parent-covered-detail=96, grouped-range=23 |
| `src/session/storage/SessionLiteReader.ts` | 14 | grouped-review | parent-covered-detail=12, grouped-range=2 |
| `src/session/catalog/SessionCatalogPort.ts` | 3 | grouped-review | grouped-range=3 |
| `src/session/catalog/ProjectSessionCatalog.ts` | 2 | grouped-review | grouped-range=2 |
| `src/session/catalog/NodeSessionCatalog.ts` | 2 | grouped-review | grouped-range=2 |
| `src/session/fork/ProjectSessionForkPort.ts` | 4 | grouped-review | grouped-range=4 |
| `src/session/fork/NodeProjectSessionForkPort.ts` | 48 | grouped-review | grouped-range=10, parent-covered-detail=38 |
| `src/session/replacement/ProjectSessionReplacementPort.ts` | 8 | grouped-review | grouped-range=8 |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts` | 84 | grouped-review | grouped-range=21, parent-covered-detail=63 |
| `src/session/search/SessionSearchPort.ts` | 5 | grouped-review | grouped-range=5 |
| `src/session/search/ProjectSessionSearchPort.ts` | 2 | grouped-review | grouped-range=2 |
| `src/session/search/ChatSearchArgs.ts` | 15 | grouped-review | parent-covered-detail=13, grouped-range=2 |
| `src/session/search/searchChatHistory.ts` | 5 | grouped-review | grouped-range=5 |
| `src/session/search/formatChatHistorySearch.ts` | 18 | grouped-review | grouped-range=6, parent-covered-detail=12 |
| `src/session/search/NodeSessionSearchPort.ts` | 66 | grouped-review | parent-covered-detail=50, grouped-range=16 |
| `src/session/history/SessionTranscriptReaderPort.ts` | 5 | grouped-review | grouped-range=5 |
| `src/session/history/ProjectSessionReadSideBundle.ts` | 4 | grouped-review | grouped-range=3, parent-covered-detail=1 |
| `src/session/history/ProjectSessionTranscriptReader.ts` | 23 | grouped-review | grouped-range=5, parent-covered-detail=18 |
| `src/session/resume/resumeAgentSession.ts` | 15 | grouped-review | grouped-range=5, parent-covered-detail=10 |
| `src/session/metadata/SessionMetadataStore.ts` | 20 | grouped-review | grouped-range=14, parent-covered-detail=6 |
| `src/session/title/SessionTitlePort.ts` | 3 | partial-review | explicit-symbol-range=3 |
| `src/session/title/SessionTitleGenerator.ts` | 42 | grouped-review | parent-covered-detail=30, grouped-range=12 |
| `src/session/prompt/PromptSuggestionGenerator.ts` | 30 | grouped-review | parent-covered-detail=22, grouped-range=8 |
| `src/session/artifacts/FileArtifactCollector.ts` | 102 | grouped-review | grouped-range=29, parent-covered-detail=73 |
| `src/session/artifacts/FileArtifact.ts` | 4 | grouped-review | grouped-range=4 |
| `src/session/artifacts/ToolResultArtifactStorage.ts` | 1 | grouped-review | grouped-range=1 |
| `src/session/artifacts/index.ts` | 0 | grouped-review |  |
| `src/agent/turn/TurnSteerDelivery.ts` | 21 | grouped-review | grouped-range=1, explicit-symbol-range=4, parent-covered-detail=16 |
| `src/agent/session/SteerMailbox.ts` | 49 | grouped-review | grouped-range=2, explicit-symbol-range=17, parent-covered-detail=30 |
| `src/agent/runtime/context/loopContext.ts` | 68 | grouped-review | parent-covered-detail=56, grouped-range=12 |
| `src/agent/loop/CommitLedger.ts` | 19 | grouped-review | explicit-symbol-range=6, parent-covered-detail=13 |
| `src/agent/loop/tools/applyToolResultMessages.ts` | 11 | grouped-review | grouped-range=1, parent-covered-detail=10 |
| `src/agent/loop/tools/toolExecution.ts` | 21 | grouped-review | grouped-range=7, parent-covered-detail=14 |
| `src/agent/scope/AgentHandle.ts` | 102 | partial-review | explicit-symbol-range=38, parent-covered-detail=64 |
| `src/gateway/client/GatewayManualCompactionCoordinator.ts` | 14 | partial-review | explicit-symbol-range=6, parent-covered-detail=8 |
| `src/gateway/client/GatewayTurnEventCoordinator.ts` | 13 | grouped-review | grouped-range=9, parent-covered-detail=4 |
| `src/gateway/storage/AsyncTranscriptStorageAdapter.ts` | 106 | partial-review | explicit-symbol-range=11, parent-covered-detail=95 |

## Grouped-range 节点

以下节点属于行为表已明确阅读的文件/模块范围，但未在行为表中逐项重复列出。它们不是未审节点；其状态判断由对应模块范围和 `behavior-review.md`/`m04-review.md` 的 grouped rows 承担。

| 位置 | 符号/节点 | 覆盖方式 |
| --- | --- | --- |
| `src/agent/session/AgentTurnInbox.ts:5-10` | AgentQueuedTurn | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:12-12` | AgentTurnDiscardReason | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:14-18` | AgentTurnInboxOptions | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:21-122` | AgentTurnInbox | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:26-28` | Constructor | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:30-32` | size | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:34-36` | snapshot | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:38-41` | peek | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:43-54` | enqueue | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:57-63` | markStarted | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:65-75` | discard | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:77-81` | discardAll | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:83-92` | validateNew | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:94-121` | restore | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:124-127` | snapshotQueuedTurn | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:129-158` | assertLosslessJson | grouped behavior range |
| `src/agent/session/AgentTurnInbox.ts:160-164` | deepFreeze | grouped behavior range |
| `src/agent/session/AgentSessionState.ts:5-14` | createInitialAgentSessionState | grouped behavior range |
| `src/agent/session/AgentSessionState.ts:16-23` | snapshotAgentSessionState | grouped behavior range |
| `src/agent/session/AgentSessionState.ts:25-32` | cloneSessionStateForRuntimeReload | grouped behavior range |
| `src/agent/session/AgentSessionState.ts:34-43` | mergeSessionUsage | grouped behavior range |
| `src/agent/session/AgentSessionState.ts:45-50` | appendPermissionDenials | grouped behavior range |
| `src/agent/session/AgentSessionState.ts:52-57` | add | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:29-34` | TurnRecordingState | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:36-41` | PendingCompaction | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:43-46` | AgentSessionEventRecorderOptions | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:48-51` | InboxMutationDraft | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:53-56` | CompactionStartedDraft | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:58-61` | CompactionCompletedDraft | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:63-66` | CompactionFailedDraft | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:68-71` | QuestionStartedDraft | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:73-76` | QuestionCompletedDraft | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:78-81` | QuestionFailedDraft | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:83-86` | PermissionStartedDraft | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:88-91` | PermissionCompletedDraft | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:93-96` | PermissionFailedDraft | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:98-101` | TurnEnqueuedDraft | grouped behavior range |
| `src/agent/session/AgentSessionEventRecorder.ts:103-106` | TurnDiscardedDraft | grouped behavior range |
| `src/agent/session/ManualCompactionController.ts:11-14` | ManualCompactionRequest | grouped behavior range |
| `src/agent/session/ManualCompactionController.ts:16-28` | ManualCompactionResult | grouped behavior range |
| `src/agent/session/ManualCompactionController.ts:30-38` | ManualCompactionControllerOptions | grouped behavior range |
| `src/agent/modules/context/durableContextRuntime.ts:11-21` | unwrapDurableContextRuntime | grouped behavior range |
| `src/agent/modules/context/durableContextRuntime.ts:23-121` | createDurableContextRuntime | grouped behavior range |
| `src/agent/modules/context/durableContextRuntime.ts:34-53` | prepareForModel | grouped behavior range |
| `src/agent/modules/context/durableContextRuntime.ts:123-125` | DurableContextRuntime | grouped behavior range |
| `src/agent/turn/TurnInputProcessor.ts:4-4` | TurnInputProcessorResult | grouped behavior range |
| `src/agent/turn/TurnInputProcessor.ts:6-39` | TurnInputProcessor | grouped behavior range |
| `src/agent/turn/TurnInputProcessor.ts:7-7` | Constructor | grouped behavior range |
| `src/agent/turn/TurnInputProcessor.ts:9-38` | accept | grouped behavior range |
| `src/agent/turn/InputAdmission.ts:9-12` | AgentInputAdmissionResult | grouped behavior range |
| `src/agent/turn/InputAdmission.ts:14-16` | AgentInputAdmission | grouped behavior range |
| `src/agent/protocol/input.ts:7-7` | AgentRunMode | grouped behavior range |
| `src/agent/protocol/input.ts:10-14` | parseAgentRunMode | grouped behavior range |
| `src/agent/protocol/input.ts:16-23` | AgentModelOverride | grouped behavior range |
| `src/agent/protocol/input.ts:25-27` | AgentInput | grouped behavior range |
| `src/agent/protocol/input.ts:29-62` | AgentSubmitOptions | grouped behavior range |
| `src/agent/turn/HostTurnUnitRuntime.ts:5-5` | HostTurnStage | grouped behavior range |
| `src/agent/turn/HostTurnUnitRuntime.ts:8-18` | HostTurnUnit | grouped behavior range |
| `src/agent/turn/HostTurnUnitRuntime.ts:20-23` | ResolvedHostTurnUnit | grouped behavior range |
| `src/agent/turn/HostTurnUnitRuntime.ts:25-86` | HostTurnUnitRuntime | grouped behavior range |
| `src/agent/turn/HostTurnUnitRuntime.ts:28-31` | Constructor | grouped behavior range |
| `src/agent/turn/HostTurnUnitRuntime.ts:33-50` | initialize | grouped behavior range |
| `src/agent/turn/HostTurnUnitRuntime.ts:52-54` | describeUnits | grouped behavior range |
| `src/agent/turn/HostTurnUnitRuntime.ts:56-85` | dispatch | grouped behavior range |
| `src/agent/turn/TurnEnvironment.ts:4-22` | buildTurnEnvironment | grouped behavior range |
| `src/agent/turn/TurnEnvironment.ts:24-27` | safeWorkPathSegment | grouped behavior range |
| `src/agent/turn/permissionOverrides.ts:5-24` | applyAgentPermissionOverrides | grouped behavior range |
| `src/agent/turn/permissionOverrides.ts:26-32` | replaceUserRules | grouped behavior range |
| `src/agent/runtime/context/CommitReceipt.ts:10-16` | CommitReceipt | grouped behavior range |
| `src/agent/runtime/context/CommitReceipt.ts:19-26` | CommitResultUnknownError | grouped behavior range |
| `src/agent/runtime/context/CommitReceipt.ts:22-25` | Constructor | grouped behavior range |
| `src/agent/runtime/context/CommitReceipt.ts:28-34` | CommitScope | grouped behavior range |
| `src/agent/runtime/context/CommitReceipt.ts:38-40` | rejectSkippedCommit | grouped behavior range |
| `src/agent/runtime/context/CommitReceipt.ts:43-46` | attributeCommitDraft | grouped behavior range |
| `src/agent/runtime/context/CommitReceipt.ts:48-51` | acknowledgeCommitEntry | grouped behavior range |
| `src/agent/runtime/context/CommitReceipt.ts:54-95` | commitTranscript | grouped behavior range |
| `src/session/transcript/TranscriptWriter.ts:14-17` | AgentStatusMessageInput | grouped behavior range |
| `src/session/transcript/TranscriptWriter.ts:19-22` | AgentTranscriptWriterState | grouped behavior range |
| `src/session/transcript/TranscriptWriter.ts:24-70` | AgentTranscriptWriter | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:25-25` | InMemoryTranscriptEntry | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:27-29` | InMemoryTranscriptWriterOptions | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:31-35` | InMemorySubagentTranscriptHandle | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:37-228` | InMemoryTranscriptWriter | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:41-43` | Constructor | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:45-47` | entries | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:49-51` | recordSessionEvent | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:53-64` | recordAcceptedInput | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:66-68` | recordDurableMessage | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:70-76` | recordAgentStatusMessage | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:78-80` | recordFileArtifacts | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:82-93` | recordFileHistorySnapshot | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:95-97` | recordTurnResult | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:99-105` | recordSessionMetadata | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:107-113` | recordControlBoundary | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:115-128` | recordCompactionReplacement | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:130-132` | recordEntry | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:134-140` | recordFileSnapshot | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:142-163` | recordSubagentStarted | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:165-190` | recordSubagentCompleted | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:196-207` | forSubagent | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:209-211` | relativeSubagentPath | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:213-215` | restoreState | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:217-219` | snapshotState | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:221-223` | queryCommitEntries | grouped behavior range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:225-227` | append | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:24-31` | SubagentTranscriptHandle | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:33-51` | JsonlTranscriptWriterOptions | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:53-323` | JsonlTranscriptWriter | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:59-77` | Constructor | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:85-87` | restoreState | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:89-91` | snapshotState | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:93-97` | queryCommitEntries | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:99-101` | recordSessionEvent | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:103-114` | recordAcceptedInput | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:116-122` | recordDurableMessage | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:124-136` | recordAgentStatusMessage | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:138-144` | recordFileArtifacts | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:146-157` | recordFileHistorySnapshot | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:159-164` | recordTurnResult | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:166-171` | recordSessionMetadata | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:173-182` | recordControlBoundary | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:184-197` | recordCompactionReplacement | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:199-202` | recordEntry | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:204-210` | recordFileSnapshot | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:212-216` | close | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:223-244` | recordSubagentStarted | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:247-272` | recordSubagentCompleted | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:279-290` | forSubagent | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:297-302` | relativeSubagentPath | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:304-309` | append | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:311-322` | enqueueWrite | grouped behavior range |
| `src/session/transcript/JsonlTranscriptWriter.ts:325-330` | defaultSubagentPath | grouped behavior range |
| `src/session/transcript/TranscriptReader.ts:6-9` | AgentTranscriptReadResult | grouped behavior range |
| `src/session/transcript/TranscriptReader.ts:11-13` | ReadTranscriptOptions | grouped behavior range |
| `src/session/transcript/TranscriptReader.ts:15-85` | readTranscript | grouped behavior range |
| `src/session/transcript/TranscriptReader.ts:87-98` | isTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptReader.ts:100-102` | isRecord | grouped behavior range |
| `src/session/transcript/TranscriptReader.ts:104-106` | isNotFoundError | grouped behavior range |
| `src/session/transcript/TranscriptReplay.ts:8-8` | AgentTranscriptReplayResult | grouped behavior range |
| `src/session/transcript/TranscriptReplay.ts:12-14` | replayTranscriptEntries | grouped behavior range |
| `src/session/transcript/TranscriptChain.ts:3-6` | TranscriptChainNode | grouped behavior range |
| `src/session/transcript/TranscriptChain.ts:8-18` | TranscriptChainResult | grouped behavior range |
| `src/session/transcript/TranscriptChain.ts:28-122` | buildConversationChain | grouped behavior range |
| `src/session/transcript/TranscriptChain.ts:124-136` | findLongestPath | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:19-60` | AgentTranscriptEntryType | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:62-71` | AgentTranscriptEntryBase | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:73-77` | AgentAcceptedInputTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:79-82` | AgentMessageTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:84-90` | AgentStatusMessageTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:92-95` | AgentTurnResultTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:98-101` | AgentLoopOperationBinding | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:103-110` | AgentLoopOperationStartedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:112-120` | AgentLoopOperationAcceptedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:127-143` | AgentLoopOperationTerminalTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:145-149` | AgentTurnStartedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:151-156` | AgentTurnEnqueuedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:158-162` | AgentTurnDiscardedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:164-167` | AgentStepStartedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:169-173` | AgentStepCompletedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:175-182` | AgentContextSnapshotTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:184-188` | AgentInstructionLayerSnapshot | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:190-195` | AgentInstructionChange | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:197-203` | AgentInstructionsTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:205-209` | AgentModelRequestTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:211-215` | AgentModelStreamEventTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:217-221` | AgentToolCallTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:223-227` | AgentToolResultTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:229-236` | AgentInboxMutationTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:239-245` | AgentCompactionStartedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:247-255` | AgentCompactionCompletedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:257-261` | AgentCompactionFailedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:264-270` | AgentQuestionStartedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:272-278` | AgentQuestionCompletedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:280-284` | AgentQuestionFailedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:287-294` | AgentPermissionStartedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:296-305` | AgentPermissionCompletedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:307-315` | AgentPermissionFailedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:317-320` | AgentFileArtifactsTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:322-335` | FileHistorySnapshotRecord | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:337-347` | AgentFileSnapshotRecordedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:349-380` | CompactBoundaryMetadata | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:382-386` | MicroCompactBoundaryMetadata | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:388-412` | AgentControlBoundaryTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:414-446` | SessionMetadataValue | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:448-451` | AgentSessionMetadataTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:461-466` | AgentOneShotSubagentDescriptorData | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:468-477` | AgentContinuableSubagentDescriptorData | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:479-481` | AgentSubagentDescriptorData | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:484-487` | AgentSubagentDescriptorTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:489-507` | AgentSubagentStartedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:509-530` | AgentSubagentCompletedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:533-536` | AgentPlanTodoPlanChangedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:539-546` | AgentPlanTodoWrittenTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:549-552` | AgentPlanTodoProgressedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:555-559` | AgentGoalChangedTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:561-600` | AgentTranscriptEntry | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:602-615` | truncatePreview | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:617-622` | AgentTranscriptDiagnostic | grouped behavior range |
| `src/session/transcript/TranscriptEntry.ts:624-634` | classifyDurableMessageEntry | grouped behavior range |
| `src/session/transcript/CompactSnapshot.ts:5-17` | readCompactSnapshot | grouped behavior range |
| `src/session/transcript/CompactSnapshot.ts:19-23` | isMessage | grouped behavior range |
| `src/session/transcript/CompactSnapshot.ts:25-54` | isContentBlock | grouped behavior range |
| `src/session/transcript/CompactSnapshot.ts:56-58` | isRecord | grouped behavior range |
| `src/session/events/SessionRuntime.ts:25-180` | SessionRuntime | grouped behavior range |
| `src/session/events/SessionRuntime.ts:40-44` | Constructor | grouped behavior range |
| `src/session/events/SessionRuntime.ts:46-72` | append | grouped behavior range |
| `src/session/events/SessionRuntime.ts:74-84` | appendRecorded | grouped behavior range |
| `src/session/events/SessionRuntime.ts:86-104` | subscribe | grouped behavior range |
| `src/session/events/SessionRuntime.ts:95-97` | active | grouped behavior range |
| `src/session/events/SessionRuntime.ts:106-115` | restore | grouped behavior range |
| `src/session/events/SessionRuntime.ts:117-122` | snapshotState | grouped behavior range |
| `src/session/events/SessionRuntime.ts:124-129` | restoreState | grouped behavior range |
| `src/session/events/SessionRuntime.ts:131-136` | flush | grouped behavior range |
| `src/session/events/SessionRuntime.ts:138-141` | read | grouped behavior range |
| `src/session/events/SessionRuntime.ts:143-152` | commit | grouped behavior range |
| `src/session/events/SessionRuntime.ts:154-170` | publish | grouped behavior range |
| `src/session/events/SessionRuntime.ts:172-179` | enqueue | grouped behavior range |
| `src/session/events/SessionRuntime.ts:183-183` | SequencedSessionEventStore | grouped behavior range |
| `src/session/events/SessionRuntime.ts:185-187` | materializeSessionEvent | grouped behavior range |
| `src/session/events/SessionRuntime.ts:189-195` | materializeJsonValue | grouped behavior range |
| `src/session/events/SessionRuntime.ts:197-203` | deepFreeze | grouped behavior range |
| `src/session/events/SessionEventStore.ts:4-10` | SessionEventIdentityKey | grouped behavior range |
| `src/session/events/SessionEventStore.ts:12-16` | SessionEventDraft | grouped behavior range |
| `src/session/events/SessionEventStore.ts:18-21` | SessionEventStoreState | grouped behavior range |
| `src/session/events/SessionEventStore.ts:23-23` | SessionEventReadResult | grouped behavior range |
| `src/session/events/SessionEventStore.ts:25-27` | SessionCommittedEventSubscriber | grouped behavior range |
| `src/session/events/SessionEventStore.ts:29-32` | SessionCommittedEventSubscription | grouped behavior range |
| `src/session/events/SessionEventStore.ts:34-37` | SessionCommittedEventSubscriptionOptions | grouped behavior range |
| `src/session/events/SessionEventStore.ts:39-51` | SessionEventStore | grouped behavior range |
| `src/session/events/SessionEventStore.ts:53-57` | SessionRuntimeOptions | grouped behavior range |
| `src/session/events/SessionEventStore.ts:59-59` | SequencedSessionEventStoreOptions | grouped behavior range |
| `src/session/events/InMemorySessionEventStore.ts:6-24` | InMemorySessionEventStore | grouped behavior range |
| `src/session/events/InMemorySessionEventStore.ts:9-14` | Constructor | grouped behavior range |
| `src/session/events/InMemorySessionEventStore.ts:16-18` | entries | grouped behavior range |
| `src/session/events/InMemorySessionEventStore.ts:20-23` | read | grouped behavior range |
| `src/session/events/JsonlSessionEventStore.ts:6-8` | JsonlSessionEventStoreOptions | grouped behavior range |
| `src/session/events/JsonlSessionEventStore.ts:10-27` | JsonlSessionEventStore | grouped behavior range |
| `src/session/events/JsonlSessionEventStore.ts:13-21` | Constructor | grouped behavior range |
| `src/session/events/JsonlSessionEventStore.ts:23-26` | read | grouped behavior range |
| `src/session/events/SessionEventLogValidation.ts:4-10` | SessionEventValidationErrorCode | grouped behavior range |
| `src/session/events/SessionEventLogValidation.ts:12-20` | SessionEventValidationError | grouped behavior range |
| `src/session/events/SessionEventLogValidation.ts:13-19` | Constructor | grouped behavior range |
| `src/session/events/SessionEventLogValidation.ts:22-24` | SessionEventLogValidationResult | grouped behavior range |
| `src/session/events/SessionEventLogValidation.ts:26-56` | validateSessionEventLog | grouped behavior range |
| `src/session/events/SessionEventLogValidation.ts:58-76` | validateSessionEventAppend | grouped behavior range |
| `src/session/events/SessionEventLogValidation.ts:78-91` | validateSessionEventStoreState | grouped behavior range |
| `src/session/events/SessionEventLogValidation.ts:93-122` | validateSessionEventEnvelope | grouped behavior range |
| `src/session/events/SessionEventLogValidation.ts:124-126` | isNonEmptyString | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:3-27` | SessionDomainValidationErrorCode | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:29-37` | SessionDomainValidationError | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:30-36` | Constructor | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:39-44` | StepState | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:46-54` | TurnState | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:56-63` | SessionDomainValidationState | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:65-74` | createSessionDomainValidationState | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:76-82` | validateSessionDomainLog | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:84-356` | validateSessionDomainEvent | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:358-368` | validateCompactionStarted | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:370-376` | validateCompactionCompleted | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:378-384` | validateCompactionFailed | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:386-393` | validateQuestionStarted | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:395-401` | validateQuestionCompleted | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:403-409` | validateQuestionFailed | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:411-418` | validatePermissionStarted | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:420-427` | validatePermissionCompleted | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:429-436` | validatePermissionFailed | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:438-452` | requirePermissionStep | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:454-464` | durableInboxItemId | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:466-499` | validateInboxMutation | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:501-507` | validatePlanTodoPlanChanged | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:509-536` | validatePlanTodoWritten | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:538-544` | validatePlanTodoProgressed | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:546-575` | validateGoalChanged | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:577-594` | validateTurnEnqueued | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:596-609` | validateTurnDiscarded | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:611-615` | isAgentInput | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:617-621` | isPlainRecord | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:623-634` | requireStep | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:636-660` | cloneState | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:662-687` | isDomainEntry | grouped behavior range |
| `src/session/events/SessionDomainValidation.ts:689-694` | domainError | grouped behavior range |
| `src/session/persistence/SessionPersistence.ts:6-9` | SessionPersistenceReadResult | grouped behavior range |
| `src/session/persistence/SessionPersistence.ts:11-18` | SessionPersistence | grouped behavior range |
| `src/session/persistence/InMemorySessionPersistence.ts:7-25` | InMemorySessionPersistence | grouped behavior range |
| `src/session/persistence/InMemorySessionPersistence.ts:10-12` | entries | grouped behavior range |
| `src/session/persistence/InMemorySessionPersistence.ts:14-16` | append | grouped behavior range |
| `src/session/persistence/InMemorySessionPersistence.ts:18-20` | load | grouped behavior range |
| `src/session/persistence/InMemorySessionPersistence.ts:22-24` | flush | grouped behavior range |
| `src/session/persistence/JsonlSessionPersistence.ts:10-12` | JsonlSessionPersistenceOptions | grouped behavior range |
| `src/session/persistence/JsonlSessionPersistence.ts:14-69` | JsonlSessionPersistence | grouped behavior range |
| `src/session/persistence/JsonlSessionPersistence.ts:18-18` | Constructor | grouped behavior range |
| `src/session/persistence/JsonlSessionPersistence.ts:20-40` | append | grouped behavior range |
| `src/session/persistence/JsonlSessionPersistence.ts:42-45` | load | grouped behavior range |
| `src/session/persistence/JsonlSessionPersistence.ts:47-49` | flush | grouped behavior range |
| `src/session/persistence/JsonlSessionPersistence.ts:51-68` | prepareTail | grouped behavior range |
| `src/session/persistence/SessionPersistenceBinding.ts:7-18` | attachSessionPersistence | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:35-44` | AgentTranscriptProjectionResult | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:46-56` | ConversationState | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:58-64` | AgentConversationProjectionResult | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:66-69` | AgentTurnSummaryProjectionResult | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:71-73` | CompactBoundaryState | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:75-80` | SubagentReferenceProjectionResult | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:89-138` | reduce | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:139-233` | finalize | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:250-296` | decode | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:304-310` | reduce | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:313-321` | decode | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:329-340` | reduce | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:351-362` | reduce | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:365-384` | decode | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:397-417` | reduce | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:420-439` | decode | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:443-449` | registerAgentTranscriptProjections | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:451-455` | createAgentTranscriptProjectionRegistry | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:457-465` | projectSubagentReferences | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:467-499` | projectAgentTranscriptEntries | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:501-515` | findLastCompactBoundaryIndex | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:517-522` | projectMessageEvent | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:524-531` | cloneTurnResult | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:533-541` | mergeUsage | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:543-546` | add | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:548-550` | hasSnapshotField | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:552-569` | insertBeforeLatestUserRequest | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:571-583` | isRealUserRequestMessage | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:585-592` | mergeMetadata | grouped behavior range |
| `src/session/projection/AgentTranscriptProjections.ts:594-656` | decodeSessionMetadata | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:19-23` | ProjectionCell | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:25-31` | SessionProjectionDriverOptions | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:33-230` | SessionProjectionDriver | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:44-68` | Constructor | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:70-81` | hydrate | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:83-87` | stateOf | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:89-98` | snapshot | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:100-113` | checkpoint | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:115-130` | subscribe | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:121-123` | active | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:132-139` | dispose | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:141-184` | drive | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:186-218` | buildCell | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:220-223` | viewCell | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:225-229` | assertActive | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:232-234` | lastSequence | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:236-238` | freezeEntries | grouped behavior range |
| `src/session/projection/SessionProjectionDriver.ts:240-242` | cloneValue | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:10-10` | AnySessionProjectionDefinition | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:12-97` | SessionProjectionRegistry | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:16-43` | register | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:31-33` | active | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:45-47` | list | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:49-51` | definitionsSnapshot | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:53-55` | resolve | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:57-73` | subscribe | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:64-66` | active | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:75-89` | project | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:92-96` | emit | grouped behavior range |
| `src/session/projection/SessionProjectionRegistry.ts:99-106` | validateDefinition | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:5-14` | checkpointRecord | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:16-21` | checkpointArray | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:23-29` | checkpointStringArray | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:31-36` | checkpointInteger | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:38-44` | checkpointJsonSnapshot | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:46-64` | checkpointTranscriptEntry | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:66-73` | checkpointTranscriptEntries | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:75-80` | checkpointOptionalRecord | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:82-98` | checkpointCanonicalUsage | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:100-115` | checkpointPermissionDenials | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:117-287` | validateTranscriptEntryPayload | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:289-292` | checkpointCanonicalMessages | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:294-309` | checkpointCanonicalMessage | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:311-315` | requireFields | grouped behavior range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:317-325` | requireNonEmptyFields | grouped behavior range |
| `src/session/projection/SessionProjection.ts:3-5` | SessionProjectionReplayContext | grouped behavior range |
| `src/session/projection/SessionProjection.ts:7-9` | SessionProjectionReduceContext | grouped behavior range |
| `src/session/projection/SessionProjection.ts:11-25` | SessionProjectionDefinition | grouped behavior range |
| `src/session/projection/SessionProjection.ts:27-30` | SessionProjectionDescriptor | grouped behavior range |
| `src/session/projection/SessionProjection.ts:32-35` | SessionProjectionRegistration | grouped behavior range |
| `src/session/projection/SessionProjection.ts:37-39` | SessionProjectionRegistryChange | grouped behavior range |
| `src/session/projection/SessionProjection.ts:41-44` | SessionProjectionRegistrySubscription | grouped behavior range |
| `src/session/projection/SessionProjection.ts:46-49` | SessionProjectionSnapshot | grouped behavior range |
| `src/session/projection/SessionProjection.ts:51-59` | requireSessionProjectionValue | grouped behavior range |
| `src/session/projection/SessionProjection.ts:61-66` | SessionProjectionChange | grouped behavior range |
| `src/session/projection/SessionProjection.ts:68-71` | SessionProjectionChangeSubscription | grouped behavior range |
| `src/session/projection/SessionProjection.ts:73-77` | SessionProjectionCheckpointRow | grouped behavior range |
| `src/session/projection/SessionProjection.ts:79-79` | SessionProjectionCheckpoint | grouped behavior range |
| `src/session/projection/BuiltinSessionProjections.ts:8-16` | createDefaultSessionProjectionRegistry | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:7-14` | SessionProjectionCheckpointAnchor | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:16-23` | SessionProjectionCheckpointEnvelope | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:25-28` | SessionProjectionCheckpointStore | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:30-49` | createSessionProjectionCheckpointEnvelope | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:51-100` | parseSessionProjectionCheckpointEnvelope | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:102-118` | checkpointMatchesLog | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:120-129` | checkpointAnchor | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:131-156` | parseAnchor | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:158-162` | isRecord | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:164-166` | isNullableString | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:168-170` | isSequence | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:172-178` | isJsonValue | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:9-15` | SessionProjectionCheckpointBindingOptions | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:17-75` | SessionProjectionCheckpointBinding | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:22-26` | Constructor | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:28-30` | active | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:32-36` | flush | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:38-43` | dispose | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:45-55` | schedule | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:57-74` | captureAndSave | grouped behavior range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:77-79` | lastSequence | grouped behavior range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:10-13` | JsonFileSessionProjectionCheckpointStoreOptions | grouped behavior range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:15-64` | JsonFileSessionProjectionCheckpointStore | grouped behavior range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:18-18` | Constructor | grouped behavior range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:20-29` | load | grouped behavior range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:31-55` | save | grouped behavior range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:57-63` | report | grouped behavior range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:66-73` | isNotFoundError | grouped behavior range |
| `src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.ts:7-24` | InMemorySessionProjectionCheckpointStore | grouped behavior range |
| `src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.ts:10-15` | load | grouped behavior range |
| `src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.ts:17-23` | save | grouped behavior range |
| `src/session/storage/ProjectSessionStorageProvider.ts:14-14` | ProjectSessionStorageKind | grouped behavior range |
| `src/session/storage/ProjectSessionStorageProvider.ts:17-23` | ProjectSessionStorageProviderInput | grouped behavior range |
| `src/session/storage/ProjectSessionStorageProvider.ts:26-29` | ProjectSessionStorageBackends | grouped behavior range |
| `src/session/storage/ProjectSessionStorageProvider.ts:37-39` | ProjectSessionPersistenceProvider | grouped behavior range |
| `src/session/storage/ProjectSessionStorageProvider.ts:45-72` | ProjectSessionStorageProvider | grouped behavior range |
| `src/session/storage/ProjectSessionStorageProvider.ts:76-83` | create | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:18-24` | ProjectSessionDataPlane | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:26-34` | CreateProjectSessionDataPlaneOptions | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:36-41` | ProjectSessionCatalogUnavailableError | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:37-40` | Constructor | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:43-48` | ProjectSessionForkUnavailableError | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:44-47` | Constructor | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:50-55` | ProjectSessionReplacementUnavailableError | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:51-54` | Constructor | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:57-62` | ProjectSessionSearchUnavailableError | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:58-61` | Constructor | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:65-92` | createProjectSessionDataPlane | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:95-97` | list | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:101-103` | fork | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:107-109` | prepare | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:110-112` | finalize | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:113-115` | recover | grouped behavior range |
| `src/session/storage/ProjectSessionDataPlane.ts:119-121` | search | grouped behavior range |
| `src/session/storage/ProjectSessionWriteCoordinator.ts:2-6` | ProjectSessionWriteScope | grouped behavior range |
| `src/session/storage/ProjectSessionWriteCoordinator.ts:16-35` | ProjectSessionWriteCoordinator | grouped behavior range |
| `src/session/storage/ProjectSessionWriteCoordinator.ts:19-34` | run | grouped behavior range |
| `src/session/storage/SessionList.ts:13-15` | isInternalSession | grouped behavior range |
| `src/session/storage/SessionList.ts:18-18` | ListProjectSessionsOptions | grouped behavior range |
| `src/session/storage/SessionList.ts:22-50` | listProjectSessions | grouped behavior range |
| `src/session/storage/SessionList.ts:52-76` | readSessionInfo | grouped behavior range |
| `src/session/storage/SessionList.ts:78-90` | mergeSessionInfo | grouped behavior range |
| `src/session/storage/SessionList.ts:92-121` | readLatestTailSnapshot | grouped behavior range |
| `src/session/storage/SessionList.ts:123-156` | parseSessionInfoFromLite | grouped behavior range |
| `src/session/storage/SessionList.ts:158-176` | firstAcceptedInputText | grouped behavior range |
| `src/session/storage/SessionList.ts:178-197` | lastAcceptedInputText | grouped behavior range |
| `src/session/storage/SessionList.ts:199-202` | firstJsonStringField | grouped behavior range |
| `src/session/storage/SessionList.ts:204-213` | lastJsonStringField | grouped behavior range |
| `src/session/storage/SessionList.ts:223-234` | lastMetadataStringField | grouped behavior range |
| `src/session/storage/SessionList.ts:236-238` | unescapeJsonString | grouped behavior range |
| `src/session/storage/SessionList.ts:240-242` | escapeRegExp | grouped behavior range |
| `src/session/storage/SessionList.ts:244-267` | parseSessionInfoFromMetadata | grouped behavior range |
| `src/session/storage/SessionList.ts:273-336` | readLastSessionMetadata | grouped behavior range |
| `src/session/storage/SessionList.ts:338-369` | parseSessionMetadataLine | grouped behavior range |
| `src/session/storage/SessionList.ts:371-373` | isRecord | grouped behavior range |
| `src/session/storage/SessionList.ts:375-377` | stringValue | grouped behavior range |
| `src/session/storage/SessionList.ts:380-385` | ListAllSessionsOptions | grouped behavior range |
| `src/session/storage/SessionList.ts:393-428` | listAllSessions | grouped behavior range |
| `src/session/storage/SessionList.ts:431-437` | SearchSessionsByTitleOptions | grouped behavior range |
| `src/session/storage/SessionList.ts:444-472` | searchSessionsByTitle | grouped behavior range |
| `src/session/storage/SessionLiteReader.ts:5-11` | SessionLiteFile | grouped behavior range |
| `src/session/storage/SessionLiteReader.ts:13-47` | readSessionLite | grouped behavior range |
| `src/session/catalog/SessionCatalogPort.ts:8-21` | SessionInfo | grouped behavior range |
| `src/session/catalog/SessionCatalogPort.ts:23-31` | SessionCatalogListInput | grouped behavior range |
| `src/session/catalog/SessionCatalogPort.ts:33-35` | SessionCatalogPort | grouped behavior range |
| `src/session/catalog/ProjectSessionCatalog.ts:7-10` | CreateProjectSessionCatalogOptions | grouped behavior range |
| `src/session/catalog/ProjectSessionCatalog.ts:24-28` | createProjectSessionCatalog | grouped behavior range |
| `src/session/catalog/NodeSessionCatalog.ts:5-11` | createNodeSessionCatalog | grouped behavior range |
| `src/session/catalog/NodeSessionCatalog.ts:7-9` | list | grouped behavior range |
| `src/session/fork/ProjectSessionForkPort.ts:7-16` | ProjectSessionForkInput | grouped behavior range |
| `src/session/fork/ProjectSessionForkPort.ts:25-27` | ProjectSessionForkPort | grouped behavior range |
| `src/session/fork/ProjectSessionForkPort.ts:29-31` | CreateProjectSessionForkPortOptions | grouped behavior range |
| `src/session/fork/ProjectSessionForkPort.ts:35-39` | createProjectSessionForkPort | grouped behavior range |
| `src/session/fork/NodeProjectSessionForkPort.ts:12-19` | isNotFoundError | grouped behavior range |
| `src/session/fork/NodeProjectSessionForkPort.ts:21-29` | pathExists | grouped behavior range |
| `src/session/fork/NodeProjectSessionForkPort.ts:31-38` | retargetAuxiliaryPath | grouped behavior range |
| `src/session/fork/NodeProjectSessionForkPort.ts:40-44` | retargetRelativeSessionPath | grouped behavior range |
| `src/session/fork/NodeProjectSessionForkPort.ts:46-58` | retargetContentBlock | grouped behavior range |
| `src/session/fork/NodeProjectSessionForkPort.ts:60-106` | retargetTranscriptEntryAuxiliaryPaths | grouped behavior range |
| `src/session/fork/NodeProjectSessionForkPort.ts:108-127` | retargetEntriesForNodeFork | grouped behavior range |
| `src/session/fork/NodeProjectSessionForkPort.ts:129-164` | retargetCopiedSubagentTranscripts | grouped behavior range |
| `src/session/fork/NodeProjectSessionForkPort.ts:166-176` | copySessionAuxDirs | grouped behavior range |
| `src/session/fork/NodeProjectSessionForkPort.ts:180-215` | fork | grouped behavior range |
| `src/session/replacement/ProjectSessionReplacementPort.ts:7-10` | ProjectSessionReplacementOwner | grouped behavior range |
| `src/session/replacement/ProjectSessionReplacementPort.ts:13-27` | ProjectSessionReplacementPrepareInput | grouped behavior range |
| `src/session/replacement/ProjectSessionReplacementPort.ts:29-37` | ProjectSessionReplacementFinalizeInput | grouped behavior range |
| `src/session/replacement/ProjectSessionReplacementPort.ts:39-41` | ProjectSessionReplacementRecoveryInput | grouped behavior range |
| `src/session/replacement/ProjectSessionReplacementPort.ts:43-49` | ProjectSessionReplacementRecoveryResult | grouped behavior range |
| `src/session/replacement/ProjectSessionReplacementPort.ts:58-63` | ProjectSessionReplacementPort | grouped behavior range |
| `src/session/replacement/ProjectSessionReplacementPort.ts:65-67` | CreateProjectSessionReplacementPortOptions | grouped behavior range |
| `src/session/replacement/ProjectSessionReplacementPort.ts:70-74` | createProjectSessionReplacementPort | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:22-29` | ReplacementJournal | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:31-37` | RecoverNodeProjectSessionReplacementsResult | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:39-44` | RecoverNodeProjectSessionReplacementsOptions | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:46-51` | NodeProjectSessionReplacementError | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:47-50` | Constructor | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:53-73` | replacementPaths | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:75-79` | validateTransactionId | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:81-83` | isTransactionId | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:85-119` | readReplacementJournalSync | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:121-135` | acceptedTurnIds | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:137-143` | readAcceptedTurnIdsSync | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:145-150` | ReplacementArtifact | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:152-157` | ReplacementArtifactState | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:159-165` | artifactMtimeMs | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:167-182` | replacementArtifactState | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:184-196` | isProcessAlive | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:199-309` | recoverNodeProjectSessionReplacements | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:311-320` | discoverProjectChatDirs | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:322-360` | prepareNodeProjectSessionReplacement | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:362-400` | finalizeNodeProjectSessionReplacement | grouped behavior range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:406-412` | recover | grouped behavior range |
| `src/session/search/SessionSearchPort.ts:7-7` | SessionSearchRole | grouped behavior range |
| `src/session/search/SessionSearchPort.ts:9-18` | SessionSearchMatch | grouped behavior range |
| `src/session/search/SessionSearchPort.ts:20-31` | SessionSearchInput | grouped behavior range |
| `src/session/search/SessionSearchPort.ts:33-38` | SessionSearchResult | grouped behavior range |
| `src/session/search/SessionSearchPort.ts:40-42` | SessionSearchPort | grouped behavior range |
| `src/session/search/ProjectSessionSearchPort.ts:7-10` | CreateProjectSessionSearchPortOptions | grouped behavior range |
| `src/session/search/ProjectSessionSearchPort.ts:19-23` | createProjectSessionSearchPort | grouped behavior range |
| `src/session/search/ChatSearchArgs.ts:5-13` | ParsedChatSearchArgs | grouped behavior range |
| `src/session/search/ChatSearchArgs.ts:16-58` | parseChatSearchArgs | grouped behavior range |
| `src/session/search/searchChatHistory.ts:11-11` | ChatHistorySearchRole | grouped behavior range |
| `src/session/search/searchChatHistory.ts:13-13` | ChatHistorySearchMatch | grouped behavior range |
| `src/session/search/searchChatHistory.ts:15-15` | SearchChatHistoryOptions | grouped behavior range |
| `src/session/search/searchChatHistory.ts:17-17` | SearchChatHistoryResult | grouped behavior range |
| `src/session/search/searchChatHistory.ts:25-27` | searchChatHistory | grouped behavior range |
| `src/session/search/formatChatHistorySearch.ts:3-6` | FormatChatHistorySearchOptions | grouped behavior range |
| `src/session/search/formatChatHistorySearch.ts:8-47` | formatChatHistorySearchResults | grouped behavior range |
| `src/session/search/formatChatHistorySearch.ts:49-68` | formatMatchLine | grouped behavior range |
| `src/session/search/formatChatHistorySearch.ts:70-73` | shortenId | grouped behavior range |
| `src/session/search/formatChatHistorySearch.ts:75-89` | formatWhen | grouped behavior range |
| `src/session/search/formatChatHistorySearch.ts:91-94` | basename | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:22-24` | createNodeSessionSearchPort | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:31-68` | searchNodeSessionHistory | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:70-70` | SessionFileTarget | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:72-76` | SearchableLine | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:78-81` | Matcher | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:83-101` | buildMatcher | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:103-145` | collectSessionFiles | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:147-165` | listJsonlFiles | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:167-177` | buildSessionTitleIndex | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:179-181` | formatSessionTitle | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:183-220` | searchSessionFile | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:222-233` | extractSearchableLines | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:235-245` | extractCanonicalText | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:247-254` | buildSnippet | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:256-258` | isInternalSession | grouped behavior range |
| `src/session/search/NodeSessionSearchPort.ts:260-262` | isRecord | grouped behavior range |
| `src/session/history/SessionTranscriptReaderPort.ts:7-11` | SessionTranscriptReadInput | grouped behavior range |
| `src/session/history/SessionTranscriptReaderPort.ts:14-17` | SessionTranscriptReadResult | grouped behavior range |
| `src/session/history/SessionTranscriptReaderPort.ts:20-23` | SessionUserPromptDigestInput | grouped behavior range |
| `src/session/history/SessionTranscriptReaderPort.ts:25-27` | SessionUserPromptDigestResult | grouped behavior range |
| `src/session/history/SessionTranscriptReaderPort.ts:36-39` | SessionTranscriptReaderPort | grouped behavior range |
| `src/session/history/ProjectSessionReadSideBundle.ts:12-15` | ProjectSessionReadSideBundle | grouped behavior range |
| `src/session/history/ProjectSessionReadSideBundle.ts:17-24` | CreateProjectSessionReadSideBundleOptions | grouped behavior range |
| `src/session/history/ProjectSessionReadSideBundle.ts:31-40` | createProjectSessionReadSideBundle | grouped behavior range |
| `src/session/history/ProjectSessionTranscriptReader.ts:20-23` | CreateProjectSessionTranscriptReaderOptions | grouped behavior range |
| `src/session/history/ProjectSessionTranscriptReader.ts:32-61` | createProjectSessionTranscriptReader | grouped behavior range |
| `src/session/history/ProjectSessionTranscriptReader.ts:51-59` | readUserPromptDigest | grouped behavior range |
| `src/session/history/ProjectSessionTranscriptReader.ts:63-82` | extractUserPromptsFromEntries | grouped behavior range |
| `src/session/history/ProjectSessionTranscriptReader.ts:84-109` | extractUserPromptsFromJsonl | grouped behavior range |
| `src/session/resume/resumeAgentSession.ts:33-42` | ResumeSessionDependencyExtension | grouped behavior range |
| `src/session/resume/resumeAgentSession.ts:44-52` | ResumeAgentSessionOptions | grouped behavior range |
| `src/session/resume/resumeAgentSession.ts:54-60` | ResumeAgentSessionResult | grouped behavior range |
| `src/session/resume/resumeAgentSession.ts:62-136` | resumeAgentSession | grouped behavior range |
| `src/session/resume/resumeAgentSession.ts:138-145` | requireProjectStorage | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:4-8` | SessionMetadataStoreOptions | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:10-103` | SessionMetadataStore | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:14-16` | Constructor | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:18-20` | getSnapshot | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:22-24` | saveTitle | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:26-48` | saveAiTitle | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:50-52` | saveTag | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:54-59` | savePullRequest | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:61-63` | saveMode | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:70-72` | restoreFromReplay | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:80-94` | reappendTail | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:96-102` | record | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:105-112` | mergeMetadata | grouped behavior range |
| `src/session/metadata/SessionMetadataStore.ts:114-121` | cloneMetadata | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:29-36` | SessionTitleGeneratorInput | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:38-38` | SessionTitleGenerator | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:40-46` | CreateSessionTitleGeneratorOptions | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:48-52` | createSessionTitleGenerator | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:55-102` | createNativeSessionTitleProvider | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:105-118` | resolveSystemLanguage | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:120-133` | normalizeLocale | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:135-148` | normalizeSessionTitleInput | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:150-178` | parseGeneratedTitle | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:180-183` | stripJsonFence | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:185-194` | sanitizeGeneratedTitle | grouped behavior range |
| `src/session/title/SessionTitleGenerator.ts:196-200` | logSessionTitleFailure | grouped behavior range |
| `src/session/prompt/PromptSuggestionGenerator.ts:12-18` | PromptSuggestionGeneratorInput | grouped behavior range |
| `src/session/prompt/PromptSuggestionGenerator.ts:25-25` | PromptSuggestionGenerator | grouped behavior range |
| `src/session/prompt/PromptSuggestionGenerator.ts:27-31` | CreatePromptSuggestionGeneratorOptions | grouped behavior range |
| `src/session/prompt/PromptSuggestionGenerator.ts:33-66` | createPromptSuggestionGenerator | grouped behavior range |
| `src/session/prompt/PromptSuggestionGenerator.ts:68-76` | normalizePromptSuggestionInput | grouped behavior range |
| `src/session/prompt/PromptSuggestionGenerator.ts:78-96` | sanitizePromptSuggestion | grouped behavior range |
| `src/session/prompt/PromptSuggestionGenerator.ts:98-105` | truncate | grouped behavior range |
| `src/session/prompt/PromptSuggestionGenerator.ts:107-111` | logPromptSuggestionFailure | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:13-19` | FileFingerprint | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:21-25` | ArtifactCandidate | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:27-33` | FileArtifactCollectorOptions | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:122-351` | FileArtifactCollector | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:134-144` | Constructor | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:146-158` | start | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:160-175` | observeToolResult | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:177-228` | finish | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:230-238` | dispose | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:240-244` | addExplicitPath | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:246-264` | register | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:266-291` | scanWorkspace | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:293-306` | captureAllowedInputFingerprints | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:308-343` | materialize | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:345-350` | isAllowedArtifactPath | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:356-379` | fingerprintFile | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:381-387` | readCachedWorkspaceFingerprints | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:411-413` | canToolMutateWorkspace | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:415-437` | toolResultCouldHaveMutatedWorkspace | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:439-447` | cacheWorkspaceFingerprints | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:449-458` | sha256File | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:460-473` | walk | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:475-483` | isInternalPath | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:485-489` | isSensitivePath | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:491-497` | isHardInternalPath | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:499-502` | isWithin | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:504-506` | normalizeRelativePath | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:508-510` | mimeTypeForPath | grouped behavior range |
| `src/session/artifacts/FileArtifactCollector.ts:512-528` | collectKnownFilePaths | grouped behavior range |
| `src/session/artifacts/FileArtifact.ts:1-1` | FileArtifactOperation | grouped behavior range |
| `src/session/artifacts/FileArtifact.ts:3-3` | FileArtifactSource | grouped behavior range |
| `src/session/artifacts/FileArtifact.ts:5-5` | FileArtifactStatus | grouped behavior range |
| `src/session/artifacts/FileArtifact.ts:14-25` | FileArtifact | grouped behavior range |
| `src/session/artifacts/ToolResultArtifactStorage.ts:9-14` | ToolResultArtifactStorage | grouped behavior range |
| `src/agent/turn/TurnSteerDelivery.ts:11-18` | TurnSteerPort | grouped behavior range |
| `src/agent/session/SteerMailbox.ts:5-7` | SteerMailboxOptions | grouped behavior range |
| `src/agent/session/SteerMailbox.ts:9-11` | PendingSteer | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:13-13` | bindLoopContext | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:14-14` | readLoopContext | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:16-41` | appendLoopContext | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:43-47` | rememberContextCommit | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:49-55` | requireConfirmedCommit | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:58-65` | recoverCommittedProjection | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:67-72` | assertProjectionReady | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:74-92` | commitLoopSteer | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:94-121` | commitContextCompaction | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:123-145` | persistLoopMessage | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:148-178` | persistProjectedLoopMessage | grouped behavior range |
| `src/agent/runtime/context/loopContext.ts:180-187` | replaceLoopContext | grouped behavior range |
| `src/agent/loop/tools/applyToolResultMessages.ts:11-57` | applyToolResultMessages | grouped behavior range |
| `src/agent/loop/tools/toolExecution.ts:18-18` | ToolBatchExecution | grouped behavior range |
| `src/agent/loop/tools/toolExecution.ts:20-99` | ToolExecution | grouped behavior range |
| `src/agent/loop/tools/toolExecution.ts:21-26` | Constructor | grouped behavior range |
| `src/agent/loop/tools/toolExecution.ts:31-83` | executeToolsWithEventPump | grouped behavior range |
| `src/agent/loop/tools/toolExecution.ts:86-98` | drainToolEventBufferForSubagentStatus | grouped behavior range |
| `src/agent/loop/tools/toolExecution.ts:101-107` | readRequestedMode | grouped behavior range |
| `src/agent/loop/tools/toolExecution.ts:109-115` | isPermissionMode | grouped behavior range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:10-12` | GatewayTurnEventCoordinatorOptions | grouped behavior range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:21-60` | GatewayTurnEventCoordinator | grouped behavior range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:25-27` | Constructor | grouped behavior range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:29-32` | start | grouped behavior range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:34-36` | record | grouped behavior range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:38-45` | emit | grouped behavior range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:47-50` | retainTerminal | grouped behavior range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:52-54` | snapshot | grouped behavior range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:56-59` | dispose | grouped behavior range |

## Executable-symbol Matrix

This matrix is the function/class-level reconciliation. Every executable AST node is classified as explicit or grouped; fields, locals, closures, and catch/finally blocks remain in the parent-detail category above.

| Location | Symbol | Classification |
| --- | --- | --- |
| `src/agent/session/AgentSession.ts:77-400` | AgentSession | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:83-95` | Constructor | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:97-99` | sessionId | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:101-103` | describeUnits | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:105-107` | subscribeUnitEvents | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:110-112` | recordAgentStatusMessage | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:114-116` | submit | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:118-138` | compact | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:140-142` | pendingTurnCount | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:144-146` | pendingTurns | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:148-150` | enqueueTurn | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:152-157` | recordSubagentDescriptor | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:159-161` | discardQueuedTurn | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:163-165` | discardQueuedTurns | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:167-178` | submitQueuedTurn | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:180-287` | submitInternal | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:289-292` | dispose | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:294-297` | abort | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:299-313` | steer | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:315-320` | cancelSteer | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:322-324` | snapshot | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:326-337` | snapshotForRuntimeReload | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:339-347` | seedReadState | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:349-353` | replay | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:355-357` | nextId | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:359-361` | projectedMessages | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:363-372` | snapshotFromProjection | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:374-399` | projectedDurableState | explicit-symbol-range |
| `src/agent/session/AgentSession.ts:402-412` | createAgentSessionStateFromReplay | explicit-symbol-range |
| `src/agent/session/AgentTurnInbox.ts:21-122` | AgentTurnInbox | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:26-28` | Constructor | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:30-32` | size | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:34-36` | snapshot | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:38-41` | peek | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:43-54` | enqueue | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:57-63` | markStarted | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:65-75` | discard | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:77-81` | discardAll | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:83-92` | validateNew | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:94-121` | restore | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:124-127` | snapshotQueuedTurn | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:129-158` | assertLosslessJson | grouped-range |
| `src/agent/session/AgentTurnInbox.ts:160-164` | deepFreeze | grouped-range |
| `src/agent/session/AgentSessionState.ts:5-14` | createInitialAgentSessionState | grouped-range |
| `src/agent/session/AgentSessionState.ts:16-23` | snapshotAgentSessionState | grouped-range |
| `src/agent/session/AgentSessionState.ts:25-32` | cloneSessionStateForRuntimeReload | grouped-range |
| `src/agent/session/AgentSessionState.ts:34-43` | mergeSessionUsage | grouped-range |
| `src/agent/session/AgentSessionState.ts:45-50` | appendPermissionDenials | grouped-range |
| `src/agent/session/AgentSessionState.ts:52-57` | add | grouped-range |
| `src/agent/session/createAgentSession.ts:73-75` | createAgentSession | explicit-symbol-range |
| `src/agent/session/createAgentSession.ts:83-85` | createAgentSessionWithStorage | explicit-symbol-range |
| `src/agent/session/createAgentSession.ts:87-108` | createAgentSessionWithStorageAsync | explicit-symbol-range |
| `src/agent/session/createAgentSession.ts:110-225` | buildAgentSession | explicit-symbol-range |
| `src/agent/session/createAgentSession.ts:227-245` | disposeAgentSessionLifecycle | explicit-symbol-range |
| `src/agent/session/AgentSessionRuntimeBundle.ts:99-314` | AgentSessionRuntimeBundle | explicit-symbol-range |
| `src/agent/session/AgentSessionRuntimeBundle.ts:100-100` | Constructor | explicit-symbol-range |
| `src/agent/session/AgentSessionRuntimeBundle.ts:102-313` | compose | explicit-symbol-range |
| `src/agent/session/AgentSessionRuntimeBundle.ts:316-336` | disposeAgentSessionRuntimeResources | explicit-symbol-range |
| `src/agent/session/AgentSessionScopeBundle.ts:49-134` | AgentSessionScopeBundle | explicit-symbol-range |
| `src/agent/session/AgentSessionScopeBundle.ts:50-50` | Constructor | explicit-symbol-range |
| `src/agent/session/AgentSessionScopeBundle.ts:52-133` | compose | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:108-561` | AgentSessionEventRecorder | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:116-122` | Constructor | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:124-126` | nextCompactionOperationId | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:128-137` | recordSubagentDescriptor | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:139-146` | startTurn | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:148-157` | recordTurnEnqueued | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:159-168` | recordTurnDiscarded | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:175-180` | peekAdmissionStep | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:183-187` | currentStep | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:189-206` | recordModelRequest | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:208-261` | recordContextMaterialization | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:263-274` | recordModelEvent | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:276-289` | recordToolCalls | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:291-305` | recordToolResults | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:307-316` | recordInboxMutation | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:318-331` | recordCompactionStarted | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:333-343` | recordCompactionCompleted | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:345-355` | recordCompactionFailed | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:362-369` | deferCompactionCompletion | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:371-375` | commitDeferredCompaction | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:377-384` | failDeferredCompaction | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:386-395` | recordQuestionStarted | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:397-406` | recordQuestionCompleted | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:408-417` | recordQuestionFailed | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:419-428` | recordPermissionStarted | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:430-439` | recordPermissionCompleted | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:441-450` | recordPermissionFailed | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:452-463` | findPendingCompaction | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:465-468` | findDeferredCompaction | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:470-477` | removePendingCompaction | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:479-492` | completeTurn | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:494-510` | completeStep | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:512-524` | openNextStep | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:526-548` | restoreInstructionState | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:550-554` | requireTurn | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:556-560` | requireOpenStep | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:563-565` | instructionLayerKey | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:567-569` | compactionKey | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:571-592` | diffInstructionLayers | explicit-symbol-range |
| `src/agent/session/AgentSessionEventRecorder.ts:594-602` | stripRawFields | explicit-symbol-range |
| `src/agent/session/ManualCompactionController.ts:47-159` | ManualCompactionController | explicit-symbol-range |
| `src/agent/session/ManualCompactionController.ts:52-58` | Constructor | explicit-symbol-range |
| `src/agent/session/ManualCompactionController.ts:60-133` | compact | explicit-symbol-range |
| `src/agent/session/ManualCompactionController.ts:135-158` | persistReplacement | explicit-symbol-range |
| `src/agent/session/ManualCompactionController.ts:161-193` | compactBoundary | explicit-symbol-range |
| `src/agent/session/ManualCompactionController.ts:195-204` | markCompactReplacementMessages | explicit-symbol-range |
| `src/agent/session/ManualCompactionController.ts:206-224` | successTurnResult | explicit-symbol-range |
| `src/agent/session/ManualCompactionController.ts:226-238` | abortedTurnResult | explicit-symbol-range |
| `src/agent/session/ManualCompactionController.ts:240-259` | failedTurnResult | explicit-symbol-range |
| `src/agent/session/ManualCompactionController.ts:261-264` | throwIfAborted | explicit-symbol-range |
| `src/agent/session/ManualCompactionController.ts:266-268` | errorMessage | explicit-symbol-range |
| `src/agent/modules/context/durableContextRuntime.ts:11-21` | unwrapDurableContextRuntime | grouped-range |
| `src/agent/modules/context/durableContextRuntime.ts:23-121` | createDurableContextRuntime | grouped-range |
| `src/agent/modules/context/durableContextRuntime.ts:34-53` | prepareForModel | grouped-range |
| `src/agent/turn/TurnInputProcessor.ts:6-39` | TurnInputProcessor | grouped-range |
| `src/agent/turn/TurnInputProcessor.ts:7-7` | Constructor | grouped-range |
| `src/agent/turn/TurnInputProcessor.ts:9-38` | accept | grouped-range |
| `src/agent/protocol/input.ts:10-14` | parseAgentRunMode | grouped-range |
| `src/agent/turn/TurnRunner.ts:135-885` | TurnRunner | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:142-155` | Constructor | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:162-170` | recordAgentStatusMessage | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:172-174` | describeUnits | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:176-178` | subscribeUnitEvents | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:180-185` | run | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:187-343` | runObserved | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:345-628` | runExecution | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:630-637` | persistCompaction | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:639-645` | snapshotForRuntimeReload | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:647-649` | snapshotFileState | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:651-658` | seedReadState | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:660-674` | createErrorResult | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:676-683` | recordTurnFailureStatus | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:685-698` | createTurnFailureStatus | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:700-710` | toAgentStatusEvent | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:713-721` | dispose | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:723-794` | maybeGenerateSessionTitle | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:796-824` | flushReadySessionTitle | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:826-834` | finalizeSessionMetadata | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:836-862` | generatePromptSuggestion | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:864-884` | persistListingPromptMetadata | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:887-889` | isVisibleFailureStatus | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:891-908` | acceptedInputMetadata | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:910-912` | emptyUsage | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:914-922` | inputToPromptText | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:924-927` | isUnknownExecutionResult | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:929-945` | allHumanText | explicit-symbol-range |
| `src/agent/turn/TurnRunner.ts:947-961` | linkAbortSignal | explicit-symbol-range |
| `src/agent/turn/HostTurnUnitRuntime.ts:25-86` | HostTurnUnitRuntime | grouped-range |
| `src/agent/turn/HostTurnUnitRuntime.ts:28-31` | Constructor | grouped-range |
| `src/agent/turn/HostTurnUnitRuntime.ts:33-50` | initialize | grouped-range |
| `src/agent/turn/HostTurnUnitRuntime.ts:52-54` | describeUnits | grouped-range |
| `src/agent/turn/HostTurnUnitRuntime.ts:56-85` | dispatch | grouped-range |
| `src/agent/turn/TurnEnvironment.ts:4-22` | buildTurnEnvironment | grouped-range |
| `src/agent/turn/TurnEnvironment.ts:24-27` | safeWorkPathSegment | grouped-range |
| `src/agent/turn/permissionOverrides.ts:5-24` | applyAgentPermissionOverrides | grouped-range |
| `src/agent/turn/permissionOverrides.ts:26-32` | replaceUserRules | grouped-range |
| `src/agent/runtime/context/CommitReceipt.ts:19-26` | CommitResultUnknownError | grouped-range |
| `src/agent/runtime/context/CommitReceipt.ts:22-25` | Constructor | grouped-range |
| `src/agent/runtime/context/CommitReceipt.ts:38-40` | rejectSkippedCommit | grouped-range |
| `src/agent/runtime/context/CommitReceipt.ts:43-46` | attributeCommitDraft | grouped-range |
| `src/agent/runtime/context/CommitReceipt.ts:48-51` | acknowledgeCommitEntry | grouped-range |
| `src/agent/runtime/context/CommitReceipt.ts:54-95` | commitTranscript | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:37-228` | InMemoryTranscriptWriter | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:41-43` | Constructor | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:45-47` | entries | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:49-51` | recordSessionEvent | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:53-64` | recordAcceptedInput | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:66-68` | recordDurableMessage | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:70-76` | recordAgentStatusMessage | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:78-80` | recordFileArtifacts | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:82-93` | recordFileHistorySnapshot | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:95-97` | recordTurnResult | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:99-105` | recordSessionMetadata | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:107-113` | recordControlBoundary | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:115-128` | recordCompactionReplacement | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:130-132` | recordEntry | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:134-140` | recordFileSnapshot | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:142-163` | recordSubagentStarted | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:165-190` | recordSubagentCompleted | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:196-207` | forSubagent | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:209-211` | relativeSubagentPath | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:213-215` | restoreState | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:217-219` | snapshotState | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:221-223` | queryCommitEntries | grouped-range |
| `src/session/transcript/InMemoryTranscriptWriter.ts:225-227` | append | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:53-323` | JsonlTranscriptWriter | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:59-77` | Constructor | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:85-87` | restoreState | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:89-91` | snapshotState | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:93-97` | queryCommitEntries | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:99-101` | recordSessionEvent | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:103-114` | recordAcceptedInput | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:116-122` | recordDurableMessage | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:124-136` | recordAgentStatusMessage | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:138-144` | recordFileArtifacts | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:146-157` | recordFileHistorySnapshot | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:159-164` | recordTurnResult | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:166-171` | recordSessionMetadata | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:173-182` | recordControlBoundary | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:184-197` | recordCompactionReplacement | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:199-202` | recordEntry | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:204-210` | recordFileSnapshot | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:212-216` | close | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:223-244` | recordSubagentStarted | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:247-272` | recordSubagentCompleted | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:279-290` | forSubagent | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:297-302` | relativeSubagentPath | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:304-309` | append | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:311-322` | enqueueWrite | grouped-range |
| `src/session/transcript/JsonlTranscriptWriter.ts:325-330` | defaultSubagentPath | grouped-range |
| `src/session/transcript/TranscriptReader.ts:15-85` | readTranscript | grouped-range |
| `src/session/transcript/TranscriptReader.ts:87-98` | isTranscriptEntry | grouped-range |
| `src/session/transcript/TranscriptReader.ts:100-102` | isRecord | grouped-range |
| `src/session/transcript/TranscriptReader.ts:104-106` | isNotFoundError | grouped-range |
| `src/session/transcript/TranscriptReplay.ts:12-14` | replayTranscriptEntries | grouped-range |
| `src/session/transcript/TranscriptChain.ts:28-122` | buildConversationChain | grouped-range |
| `src/session/transcript/TranscriptChain.ts:124-136` | findLongestPath | grouped-range |
| `src/session/transcript/TranscriptEntry.ts:602-615` | truncatePreview | grouped-range |
| `src/session/transcript/TranscriptEntry.ts:624-634` | classifyDurableMessageEntry | grouped-range |
| `src/session/transcript/CompactSnapshot.ts:5-17` | readCompactSnapshot | grouped-range |
| `src/session/transcript/CompactSnapshot.ts:19-23` | isMessage | grouped-range |
| `src/session/transcript/CompactSnapshot.ts:25-54` | isContentBlock | grouped-range |
| `src/session/transcript/CompactSnapshot.ts:56-58` | isRecord | grouped-range |
| `src/session/events/SessionRuntime.ts:25-180` | SessionRuntime | grouped-range |
| `src/session/events/SessionRuntime.ts:40-44` | Constructor | grouped-range |
| `src/session/events/SessionRuntime.ts:46-72` | append | grouped-range |
| `src/session/events/SessionRuntime.ts:74-84` | appendRecorded | grouped-range |
| `src/session/events/SessionRuntime.ts:86-104` | subscribe | grouped-range |
| `src/session/events/SessionRuntime.ts:95-97` | active | grouped-range |
| `src/session/events/SessionRuntime.ts:106-115` | restore | grouped-range |
| `src/session/events/SessionRuntime.ts:117-122` | snapshotState | grouped-range |
| `src/session/events/SessionRuntime.ts:124-129` | restoreState | grouped-range |
| `src/session/events/SessionRuntime.ts:131-136` | flush | grouped-range |
| `src/session/events/SessionRuntime.ts:138-141` | read | grouped-range |
| `src/session/events/SessionRuntime.ts:143-152` | commit | grouped-range |
| `src/session/events/SessionRuntime.ts:154-170` | publish | grouped-range |
| `src/session/events/SessionRuntime.ts:172-179` | enqueue | grouped-range |
| `src/session/events/SessionRuntime.ts:183-183` | SequencedSessionEventStore | grouped-range |
| `src/session/events/SessionRuntime.ts:185-187` | materializeSessionEvent | grouped-range |
| `src/session/events/SessionRuntime.ts:189-195` | materializeJsonValue | grouped-range |
| `src/session/events/SessionRuntime.ts:197-203` | deepFreeze | grouped-range |
| `src/session/events/InMemorySessionEventStore.ts:6-24` | InMemorySessionEventStore | grouped-range |
| `src/session/events/InMemorySessionEventStore.ts:9-14` | Constructor | grouped-range |
| `src/session/events/InMemorySessionEventStore.ts:16-18` | entries | grouped-range |
| `src/session/events/InMemorySessionEventStore.ts:20-23` | read | grouped-range |
| `src/session/events/JsonlSessionEventStore.ts:10-27` | JsonlSessionEventStore | grouped-range |
| `src/session/events/JsonlSessionEventStore.ts:13-21` | Constructor | grouped-range |
| `src/session/events/JsonlSessionEventStore.ts:23-26` | read | grouped-range |
| `src/session/events/SessionEventLogValidation.ts:12-20` | SessionEventValidationError | grouped-range |
| `src/session/events/SessionEventLogValidation.ts:13-19` | Constructor | grouped-range |
| `src/session/events/SessionEventLogValidation.ts:26-56` | validateSessionEventLog | grouped-range |
| `src/session/events/SessionEventLogValidation.ts:58-76` | validateSessionEventAppend | grouped-range |
| `src/session/events/SessionEventLogValidation.ts:78-91` | validateSessionEventStoreState | grouped-range |
| `src/session/events/SessionEventLogValidation.ts:93-122` | validateSessionEventEnvelope | grouped-range |
| `src/session/events/SessionEventLogValidation.ts:124-126` | isNonEmptyString | grouped-range |
| `src/session/events/SessionDomainValidation.ts:29-37` | SessionDomainValidationError | grouped-range |
| `src/session/events/SessionDomainValidation.ts:30-36` | Constructor | grouped-range |
| `src/session/events/SessionDomainValidation.ts:65-74` | createSessionDomainValidationState | grouped-range |
| `src/session/events/SessionDomainValidation.ts:76-82` | validateSessionDomainLog | grouped-range |
| `src/session/events/SessionDomainValidation.ts:84-356` | validateSessionDomainEvent | grouped-range |
| `src/session/events/SessionDomainValidation.ts:358-368` | validateCompactionStarted | grouped-range |
| `src/session/events/SessionDomainValidation.ts:370-376` | validateCompactionCompleted | grouped-range |
| `src/session/events/SessionDomainValidation.ts:378-384` | validateCompactionFailed | grouped-range |
| `src/session/events/SessionDomainValidation.ts:386-393` | validateQuestionStarted | grouped-range |
| `src/session/events/SessionDomainValidation.ts:395-401` | validateQuestionCompleted | grouped-range |
| `src/session/events/SessionDomainValidation.ts:403-409` | validateQuestionFailed | grouped-range |
| `src/session/events/SessionDomainValidation.ts:411-418` | validatePermissionStarted | grouped-range |
| `src/session/events/SessionDomainValidation.ts:420-427` | validatePermissionCompleted | grouped-range |
| `src/session/events/SessionDomainValidation.ts:429-436` | validatePermissionFailed | grouped-range |
| `src/session/events/SessionDomainValidation.ts:438-452` | requirePermissionStep | grouped-range |
| `src/session/events/SessionDomainValidation.ts:454-464` | durableInboxItemId | grouped-range |
| `src/session/events/SessionDomainValidation.ts:466-499` | validateInboxMutation | grouped-range |
| `src/session/events/SessionDomainValidation.ts:501-507` | validatePlanTodoPlanChanged | grouped-range |
| `src/session/events/SessionDomainValidation.ts:509-536` | validatePlanTodoWritten | grouped-range |
| `src/session/events/SessionDomainValidation.ts:538-544` | validatePlanTodoProgressed | grouped-range |
| `src/session/events/SessionDomainValidation.ts:546-575` | validateGoalChanged | grouped-range |
| `src/session/events/SessionDomainValidation.ts:577-594` | validateTurnEnqueued | grouped-range |
| `src/session/events/SessionDomainValidation.ts:596-609` | validateTurnDiscarded | grouped-range |
| `src/session/events/SessionDomainValidation.ts:611-615` | isAgentInput | grouped-range |
| `src/session/events/SessionDomainValidation.ts:617-621` | isPlainRecord | grouped-range |
| `src/session/events/SessionDomainValidation.ts:623-634` | requireStep | grouped-range |
| `src/session/events/SessionDomainValidation.ts:636-660` | cloneState | grouped-range |
| `src/session/events/SessionDomainValidation.ts:662-687` | isDomainEntry | grouped-range |
| `src/session/events/SessionDomainValidation.ts:689-694` | domainError | grouped-range |
| `src/session/persistence/InMemorySessionPersistence.ts:7-25` | InMemorySessionPersistence | grouped-range |
| `src/session/persistence/InMemorySessionPersistence.ts:10-12` | entries | grouped-range |
| `src/session/persistence/InMemorySessionPersistence.ts:14-16` | append | grouped-range |
| `src/session/persistence/InMemorySessionPersistence.ts:18-20` | load | grouped-range |
| `src/session/persistence/InMemorySessionPersistence.ts:22-24` | flush | grouped-range |
| `src/session/persistence/JsonlSessionPersistence.ts:14-69` | JsonlSessionPersistence | grouped-range |
| `src/session/persistence/JsonlSessionPersistence.ts:18-18` | Constructor | grouped-range |
| `src/session/persistence/JsonlSessionPersistence.ts:20-40` | append | grouped-range |
| `src/session/persistence/JsonlSessionPersistence.ts:42-45` | load | grouped-range |
| `src/session/persistence/JsonlSessionPersistence.ts:47-49` | flush | grouped-range |
| `src/session/persistence/JsonlSessionPersistence.ts:51-68` | prepareTail | grouped-range |
| `src/session/persistence/SessionPersistenceBinding.ts:7-18` | attachSessionPersistence | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:89-138` | reduce | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:139-233` | finalize | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:250-296` | decode | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:304-310` | reduce | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:313-321` | decode | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:329-340` | reduce | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:351-362` | reduce | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:365-384` | decode | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:397-417` | reduce | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:420-439` | decode | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:443-449` | registerAgentTranscriptProjections | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:451-455` | createAgentTranscriptProjectionRegistry | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:457-465` | projectSubagentReferences | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:467-499` | projectAgentTranscriptEntries | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:501-515` | findLastCompactBoundaryIndex | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:517-522` | projectMessageEvent | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:524-531` | cloneTurnResult | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:533-541` | mergeUsage | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:543-546` | add | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:548-550` | hasSnapshotField | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:552-569` | insertBeforeLatestUserRequest | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:571-583` | isRealUserRequestMessage | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:585-592` | mergeMetadata | grouped-range |
| `src/session/projection/AgentTranscriptProjections.ts:594-656` | decodeSessionMetadata | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:33-230` | SessionProjectionDriver | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:44-68` | Constructor | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:70-81` | hydrate | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:83-87` | stateOf | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:89-98` | snapshot | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:100-113` | checkpoint | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:115-130` | subscribe | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:121-123` | active | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:132-139` | dispose | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:141-184` | drive | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:186-218` | buildCell | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:220-223` | viewCell | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:225-229` | assertActive | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:232-234` | lastSequence | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:236-238` | freezeEntries | grouped-range |
| `src/session/projection/SessionProjectionDriver.ts:240-242` | cloneValue | grouped-range |
| `src/session/projection/SessionProjectionRegistry.ts:12-97` | SessionProjectionRegistry | grouped-range |
| `src/session/projection/SessionProjectionRegistry.ts:16-43` | register | grouped-range |
| `src/session/projection/SessionProjectionRegistry.ts:31-33` | active | grouped-range |
| `src/session/projection/SessionProjectionRegistry.ts:45-47` | list | grouped-range |
| `src/session/projection/SessionProjectionRegistry.ts:49-51` | definitionsSnapshot | grouped-range |
| `src/session/projection/SessionProjectionRegistry.ts:53-55` | resolve | grouped-range |
| `src/session/projection/SessionProjectionRegistry.ts:57-73` | subscribe | grouped-range |
| `src/session/projection/SessionProjectionRegistry.ts:64-66` | active | grouped-range |
| `src/session/projection/SessionProjectionRegistry.ts:75-89` | project | grouped-range |
| `src/session/projection/SessionProjectionRegistry.ts:92-96` | emit | grouped-range |
| `src/session/projection/SessionProjectionRegistry.ts:99-106` | validateDefinition | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:5-14` | checkpointRecord | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:16-21` | checkpointArray | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:23-29` | checkpointStringArray | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:31-36` | checkpointInteger | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:38-44` | checkpointJsonSnapshot | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:46-64` | checkpointTranscriptEntry | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:66-73` | checkpointTranscriptEntries | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:75-80` | checkpointOptionalRecord | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:82-98` | checkpointCanonicalUsage | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:100-115` | checkpointPermissionDenials | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:117-287` | validateTranscriptEntryPayload | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:289-292` | checkpointCanonicalMessages | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:294-309` | checkpointCanonicalMessage | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:311-315` | requireFields | grouped-range |
| `src/session/projection/SessionProjectionCheckpointCodec.ts:317-325` | requireNonEmptyFields | grouped-range |
| `src/session/projection/SessionProjection.ts:51-59` | requireSessionProjectionValue | grouped-range |
| `src/session/projection/BuiltinSessionProjections.ts:8-16` | createDefaultSessionProjectionRegistry | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:30-49` | createSessionProjectionCheckpointEnvelope | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:51-100` | parseSessionProjectionCheckpointEnvelope | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:102-118` | checkpointMatchesLog | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:120-129` | checkpointAnchor | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:131-156` | parseAnchor | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:158-162` | isRecord | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:164-166` | isNullableString | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:168-170` | isSequence | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts:172-178` | isJsonValue | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:17-75` | SessionProjectionCheckpointBinding | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:22-26` | Constructor | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:28-30` | active | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:32-36` | flush | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:38-43` | dispose | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:45-55` | schedule | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:57-74` | captureAndSave | grouped-range |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:77-79` | lastSequence | grouped-range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:15-64` | JsonFileSessionProjectionCheckpointStore | grouped-range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:18-18` | Constructor | grouped-range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:20-29` | load | grouped-range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:31-55` | save | grouped-range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:57-63` | report | grouped-range |
| `src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:66-73` | isNotFoundError | grouped-range |
| `src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.ts:7-24` | InMemorySessionProjectionCheckpointStore | grouped-range |
| `src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.ts:10-15` | load | grouped-range |
| `src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.ts:17-23` | save | grouped-range |
| `src/session/storage/ProjectSessionStorage.ts:239-245` | sanitizeSessionIdForPath | explicit-symbol-range |
| `src/session/storage/ProjectSessionStorage.ts:248-254` | readAgentProjectSessionTranscript | explicit-symbol-range |
| `src/session/storage/ProjectSessionStorage.ts:256-260` | createAgentProjectSessionStorage | explicit-symbol-range |
| `src/session/storage/ProjectSessionStorage.ts:267-275` | readAgentProjectSessionPersistence | explicit-symbol-range |
| `src/session/storage/ProjectSessionStorage.ts:278-287` | createSubagentProjectSessionStorage | explicit-symbol-range |
| `src/session/storage/ProjectSessionStorage.ts:290-299` | readSubagentProjectSessionPersistence | explicit-symbol-range |
| `src/session/storage/ProjectSessionStorage.ts:309-399` | createProjectSessionStorage | explicit-symbol-range |
| `src/session/storage/ProjectSessionStorage.ts:401-417` | agentSessionStoragePaths | explicit-symbol-range |
| `src/session/storage/ProjectSessionStorage.ts:419-440` | subagentSessionStoragePaths | explicit-symbol-range |
| `src/session/storage/ProjectSessionStorage.ts:442-459` | selectProjectSessionStorageBackends | explicit-symbol-range |
| `src/session/storage/ProjectSessionStorageProvider.ts:76-83` | create | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:36-41` | ProjectSessionCatalogUnavailableError | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:37-40` | Constructor | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:43-48` | ProjectSessionForkUnavailableError | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:44-47` | Constructor | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:50-55` | ProjectSessionReplacementUnavailableError | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:51-54` | Constructor | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:57-62` | ProjectSessionSearchUnavailableError | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:58-61` | Constructor | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:65-92` | createProjectSessionDataPlane | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:95-97` | list | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:101-103` | fork | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:107-109` | prepare | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:110-112` | finalize | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:113-115` | recover | grouped-range |
| `src/session/storage/ProjectSessionDataPlane.ts:119-121` | search | grouped-range |
| `src/session/storage/ProjectSessionWriteCoordinator.ts:16-35` | ProjectSessionWriteCoordinator | grouped-range |
| `src/session/storage/ProjectSessionWriteCoordinator.ts:19-34` | run | grouped-range |
| `src/session/storage/SessionList.ts:13-15` | isInternalSession | grouped-range |
| `src/session/storage/SessionList.ts:22-50` | listProjectSessions | grouped-range |
| `src/session/storage/SessionList.ts:52-76` | readSessionInfo | grouped-range |
| `src/session/storage/SessionList.ts:78-90` | mergeSessionInfo | grouped-range |
| `src/session/storage/SessionList.ts:92-121` | readLatestTailSnapshot | grouped-range |
| `src/session/storage/SessionList.ts:123-156` | parseSessionInfoFromLite | grouped-range |
| `src/session/storage/SessionList.ts:158-176` | firstAcceptedInputText | grouped-range |
| `src/session/storage/SessionList.ts:178-197` | lastAcceptedInputText | grouped-range |
| `src/session/storage/SessionList.ts:199-202` | firstJsonStringField | grouped-range |
| `src/session/storage/SessionList.ts:204-213` | lastJsonStringField | grouped-range |
| `src/session/storage/SessionList.ts:223-234` | lastMetadataStringField | grouped-range |
| `src/session/storage/SessionList.ts:236-238` | unescapeJsonString | grouped-range |
| `src/session/storage/SessionList.ts:240-242` | escapeRegExp | grouped-range |
| `src/session/storage/SessionList.ts:244-267` | parseSessionInfoFromMetadata | grouped-range |
| `src/session/storage/SessionList.ts:273-336` | readLastSessionMetadata | grouped-range |
| `src/session/storage/SessionList.ts:338-369` | parseSessionMetadataLine | grouped-range |
| `src/session/storage/SessionList.ts:371-373` | isRecord | grouped-range |
| `src/session/storage/SessionList.ts:375-377` | stringValue | grouped-range |
| `src/session/storage/SessionList.ts:393-428` | listAllSessions | grouped-range |
| `src/session/storage/SessionList.ts:444-472` | searchSessionsByTitle | grouped-range |
| `src/session/storage/SessionLiteReader.ts:13-47` | readSessionLite | grouped-range |
| `src/session/catalog/ProjectSessionCatalog.ts:24-28` | createProjectSessionCatalog | grouped-range |
| `src/session/catalog/NodeSessionCatalog.ts:5-11` | createNodeSessionCatalog | grouped-range |
| `src/session/catalog/NodeSessionCatalog.ts:7-9` | list | grouped-range |
| `src/session/fork/ProjectSessionForkPort.ts:35-39` | createProjectSessionForkPort | grouped-range |
| `src/session/fork/NodeProjectSessionForkPort.ts:12-19` | isNotFoundError | grouped-range |
| `src/session/fork/NodeProjectSessionForkPort.ts:21-29` | pathExists | grouped-range |
| `src/session/fork/NodeProjectSessionForkPort.ts:31-38` | retargetAuxiliaryPath | grouped-range |
| `src/session/fork/NodeProjectSessionForkPort.ts:40-44` | retargetRelativeSessionPath | grouped-range |
| `src/session/fork/NodeProjectSessionForkPort.ts:46-58` | retargetContentBlock | grouped-range |
| `src/session/fork/NodeProjectSessionForkPort.ts:60-106` | retargetTranscriptEntryAuxiliaryPaths | grouped-range |
| `src/session/fork/NodeProjectSessionForkPort.ts:108-127` | retargetEntriesForNodeFork | grouped-range |
| `src/session/fork/NodeProjectSessionForkPort.ts:129-164` | retargetCopiedSubagentTranscripts | grouped-range |
| `src/session/fork/NodeProjectSessionForkPort.ts:166-176` | copySessionAuxDirs | grouped-range |
| `src/session/fork/NodeProjectSessionForkPort.ts:180-215` | fork | grouped-range |
| `src/session/replacement/ProjectSessionReplacementPort.ts:70-74` | createProjectSessionReplacementPort | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:46-51` | NodeProjectSessionReplacementError | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:47-50` | Constructor | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:53-73` | replacementPaths | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:75-79` | validateTransactionId | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:81-83` | isTransactionId | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:85-119` | readReplacementJournalSync | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:121-135` | acceptedTurnIds | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:137-143` | readAcceptedTurnIdsSync | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:159-165` | artifactMtimeMs | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:167-182` | replacementArtifactState | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:184-196` | isProcessAlive | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:199-309` | recoverNodeProjectSessionReplacements | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:311-320` | discoverProjectChatDirs | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:322-360` | prepareNodeProjectSessionReplacement | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:362-400` | finalizeNodeProjectSessionReplacement | grouped-range |
| `src/session/replacement/NodeProjectSessionReplacementPort.ts:406-412` | recover | grouped-range |
| `src/session/search/ProjectSessionSearchPort.ts:19-23` | createProjectSessionSearchPort | grouped-range |
| `src/session/search/ChatSearchArgs.ts:16-58` | parseChatSearchArgs | grouped-range |
| `src/session/search/searchChatHistory.ts:25-27` | searchChatHistory | grouped-range |
| `src/session/search/formatChatHistorySearch.ts:8-47` | formatChatHistorySearchResults | grouped-range |
| `src/session/search/formatChatHistorySearch.ts:49-68` | formatMatchLine | grouped-range |
| `src/session/search/formatChatHistorySearch.ts:70-73` | shortenId | grouped-range |
| `src/session/search/formatChatHistorySearch.ts:75-89` | formatWhen | grouped-range |
| `src/session/search/formatChatHistorySearch.ts:91-94` | basename | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:22-24` | createNodeSessionSearchPort | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:31-68` | searchNodeSessionHistory | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:83-101` | buildMatcher | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:103-145` | collectSessionFiles | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:147-165` | listJsonlFiles | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:167-177` | buildSessionTitleIndex | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:179-181` | formatSessionTitle | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:183-220` | searchSessionFile | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:222-233` | extractSearchableLines | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:235-245` | extractCanonicalText | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:247-254` | buildSnippet | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:256-258` | isInternalSession | grouped-range |
| `src/session/search/NodeSessionSearchPort.ts:260-262` | isRecord | grouped-range |
| `src/session/history/ProjectSessionReadSideBundle.ts:31-40` | createProjectSessionReadSideBundle | grouped-range |
| `src/session/history/ProjectSessionTranscriptReader.ts:32-61` | createProjectSessionTranscriptReader | grouped-range |
| `src/session/history/ProjectSessionTranscriptReader.ts:51-59` | readUserPromptDigest | grouped-range |
| `src/session/history/ProjectSessionTranscriptReader.ts:63-82` | extractUserPromptsFromEntries | grouped-range |
| `src/session/history/ProjectSessionTranscriptReader.ts:84-109` | extractUserPromptsFromJsonl | grouped-range |
| `src/session/resume/resumeAgentSession.ts:62-136` | resumeAgentSession | grouped-range |
| `src/session/resume/resumeAgentSession.ts:138-145` | requireProjectStorage | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:10-103` | SessionMetadataStore | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:14-16` | Constructor | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:18-20` | getSnapshot | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:22-24` | saveTitle | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:26-48` | saveAiTitle | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:50-52` | saveTag | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:54-59` | savePullRequest | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:61-63` | saveMode | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:70-72` | restoreFromReplay | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:80-94` | reappendTail | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:96-102` | record | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:105-112` | mergeMetadata | grouped-range |
| `src/session/metadata/SessionMetadataStore.ts:114-121` | cloneMetadata | grouped-range |
| `src/session/title/SessionTitleGenerator.ts:48-52` | createSessionTitleGenerator | grouped-range |
| `src/session/title/SessionTitleGenerator.ts:55-102` | createNativeSessionTitleProvider | grouped-range |
| `src/session/title/SessionTitleGenerator.ts:105-118` | resolveSystemLanguage | grouped-range |
| `src/session/title/SessionTitleGenerator.ts:120-133` | normalizeLocale | grouped-range |
| `src/session/title/SessionTitleGenerator.ts:135-148` | normalizeSessionTitleInput | grouped-range |
| `src/session/title/SessionTitleGenerator.ts:150-178` | parseGeneratedTitle | grouped-range |
| `src/session/title/SessionTitleGenerator.ts:180-183` | stripJsonFence | grouped-range |
| `src/session/title/SessionTitleGenerator.ts:185-194` | sanitizeGeneratedTitle | grouped-range |
| `src/session/title/SessionTitleGenerator.ts:196-200` | logSessionTitleFailure | grouped-range |
| `src/session/prompt/PromptSuggestionGenerator.ts:33-66` | createPromptSuggestionGenerator | grouped-range |
| `src/session/prompt/PromptSuggestionGenerator.ts:68-76` | normalizePromptSuggestionInput | grouped-range |
| `src/session/prompt/PromptSuggestionGenerator.ts:78-96` | sanitizePromptSuggestion | grouped-range |
| `src/session/prompt/PromptSuggestionGenerator.ts:98-105` | truncate | grouped-range |
| `src/session/prompt/PromptSuggestionGenerator.ts:107-111` | logPromptSuggestionFailure | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:122-351` | FileArtifactCollector | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:134-144` | Constructor | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:146-158` | start | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:160-175` | observeToolResult | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:177-228` | finish | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:230-238` | dispose | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:240-244` | addExplicitPath | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:246-264` | register | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:266-291` | scanWorkspace | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:293-306` | captureAllowedInputFingerprints | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:308-343` | materialize | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:345-350` | isAllowedArtifactPath | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:356-379` | fingerprintFile | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:381-387` | readCachedWorkspaceFingerprints | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:411-413` | canToolMutateWorkspace | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:415-437` | toolResultCouldHaveMutatedWorkspace | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:439-447` | cacheWorkspaceFingerprints | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:449-458` | sha256File | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:460-473` | walk | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:475-483` | isInternalPath | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:485-489` | isSensitivePath | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:491-497` | isHardInternalPath | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:499-502` | isWithin | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:504-506` | normalizeRelativePath | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:508-510` | mimeTypeForPath | grouped-range |
| `src/session/artifacts/FileArtifactCollector.ts:512-528` | collectKnownFilePaths | grouped-range |
| `src/agent/turn/TurnSteerDelivery.ts:21-77` | TurnSteerDelivery | explicit-symbol-range |
| `src/agent/turn/TurnSteerDelivery.ts:24-62` | Constructor | explicit-symbol-range |
| `src/agent/turn/TurnSteerDelivery.ts:64-66` | open | explicit-symbol-range |
| `src/agent/turn/TurnSteerDelivery.ts:68-76` | close | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:14-192` | SteerMailbox | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:23-23` | Constructor | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:25-32` | start | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:34-66` | enqueue | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:68-87` | cancel | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:90-95` | drain | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:97-105` | drainOrClose | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:107-117` | claim | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:119-125` | ack | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:127-145` | close | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:147-156` | finish | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:158-166` | offerPending | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:168-171` | remove | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:173-178` | validateActiveTurn | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:180-182` | record | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:184-191` | serialize | explicit-symbol-range |
| `src/agent/session/SteerMailbox.ts:194-200` | toSteerMessage | explicit-symbol-range |
| `src/agent/runtime/context/loopContext.ts:13-13` | bindLoopContext | grouped-range |
| `src/agent/runtime/context/loopContext.ts:14-14` | readLoopContext | grouped-range |
| `src/agent/runtime/context/loopContext.ts:16-41` | appendLoopContext | grouped-range |
| `src/agent/runtime/context/loopContext.ts:43-47` | rememberContextCommit | grouped-range |
| `src/agent/runtime/context/loopContext.ts:49-55` | requireConfirmedCommit | grouped-range |
| `src/agent/runtime/context/loopContext.ts:58-65` | recoverCommittedProjection | grouped-range |
| `src/agent/runtime/context/loopContext.ts:67-72` | assertProjectionReady | grouped-range |
| `src/agent/runtime/context/loopContext.ts:74-92` | commitLoopSteer | grouped-range |
| `src/agent/runtime/context/loopContext.ts:94-121` | commitContextCompaction | grouped-range |
| `src/agent/runtime/context/loopContext.ts:123-145` | persistLoopMessage | grouped-range |
| `src/agent/runtime/context/loopContext.ts:148-178` | persistProjectedLoopMessage | grouped-range |
| `src/agent/runtime/context/loopContext.ts:180-187` | replaceLoopContext | grouped-range |
| `src/agent/loop/CommitLedger.ts:10-59` | CommitLedger | explicit-symbol-range |
| `src/agent/loop/CommitLedger.ts:14-14` | suppressCompensation | explicit-symbol-range |
| `src/agent/loop/CommitLedger.ts:15-17` | recordResults | explicit-symbol-range |
| `src/agent/loop/CommitLedger.ts:18-18` | canClose | explicit-symbol-range |
| `src/agent/loop/CommitLedger.ts:19-49` | wrap | explicit-symbol-range |
| `src/agent/loop/CommitLedger.ts:50-58` | close | explicit-symbol-range |
| `src/agent/loop/tools/applyToolResultMessages.ts:11-57` | applyToolResultMessages | grouped-range |
| `src/agent/loop/tools/toolExecution.ts:20-99` | ToolExecution | grouped-range |
| `src/agent/loop/tools/toolExecution.ts:21-26` | Constructor | grouped-range |
| `src/agent/loop/tools/toolExecution.ts:31-83` | executeToolsWithEventPump | grouped-range |
| `src/agent/loop/tools/toolExecution.ts:86-98` | drainToolEventBufferForSubagentStatus | grouped-range |
| `src/agent/loop/tools/toolExecution.ts:101-107` | readRequestedMode | grouped-range |
| `src/agent/loop/tools/toolExecution.ts:109-115` | isPermissionMode | grouped-range |
| `src/agent/scope/AgentHandle.ts:41-417` | AgentHandle | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:56-59` | Constructor | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:61-63` | state | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:65-67` | sessionId | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:69-71` | inFlight | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:73-93` | submit | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:99-125` | followup | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:127-129` | pendingTurns | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:137-164` | runMaintenance | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:167-175` | compact | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:177-180` | discardQueuedTurn | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:182-186` | abort | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:188-198` | steer | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:200-205` | cancelSteer | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:207-209` | snapshot | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:211-213` | snapshotForRuntimeReload | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:215-217` | replay | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:219-227` | whenIdle | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:235-242` | addDisposeStartListener | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:244-249` | dispose | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:251-298` | finishDispose | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:300-311` | startQueuedPump | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:313-362` | runQueuedPump | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:364-372` | releaseRun | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:374-382` | waitForNoActiveRun | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:384-389` | isIdle | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:391-393` | pendingTurnCount | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:395-400` | notifyIdle | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:402-406` | enqueueAdmission | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:408-410` | nextId | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:412-416` | assertActive | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:419-422` | throwIfAdmissionAborted | explicit-symbol-range |
| `src/agent/scope/AgentHandle.ts:424-446` | asAgentHandle | explicit-symbol-range |
| `src/gateway/client/GatewayManualCompactionCoordinator.ts:26-69` | GatewayManualCompactionCoordinator | explicit-symbol-range |
| `src/gateway/client/GatewayManualCompactionCoordinator.ts:27-27` | Constructor | explicit-symbol-range |
| `src/gateway/client/GatewayManualCompactionCoordinator.ts:29-68` | execute | explicit-symbol-range |
| `src/gateway/client/GatewayManualCompactionCoordinator.ts:71-84` | manualCompactionText | explicit-symbol-range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:21-60` | GatewayTurnEventCoordinator | grouped-range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:25-27` | Constructor | grouped-range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:29-32` | start | grouped-range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:34-36` | record | grouped-range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:38-45` | emit | grouped-range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:47-50` | retainTerminal | grouped-range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:52-54` | snapshot | grouped-range |
| `src/gateway/client/GatewayTurnEventCoordinator.ts:56-59` | dispose | grouped-range |
| `src/gateway/storage/AsyncTranscriptStorageAdapter.ts:120-414` | createGatewayAsyncTranscriptStorageAdapter | explicit-symbol-range |
| `src/gateway/storage/AsyncTranscriptStorageAdapter.ts:131-143` | create | explicit-symbol-range |
| `src/gateway/storage/AsyncTranscriptStorageAdapter.ts:387-390` | getProjectChatDir | explicit-symbol-range |
| `src/gateway/storage/AsyncTranscriptStorageAdapter.ts:416-435` | collectToolResultArtifactNames | explicit-symbol-range |
| `src/gateway/storage/AsyncTranscriptStorageAdapter.ts:437-442` | cloneReadResult | explicit-symbol-range |
| `src/gateway/storage/AsyncTranscriptStorageAdapter.ts:444-478` | projectSessionInfo | explicit-symbol-range |

## 未闭合或外组节点

以下是所有 `read-but-not-behavior-reviewed` 与 `outside-A-ownership` 节点的逐节点清单。它们是下一轮补审的确定入口；只要清单非空，A 组不能声称逐符号完整。`parent-covered-detail` 节点不重复列出，但保留在文件级计数中。

| 位置 | 符号/节点 | 分类 |
| --- | --- | --- |

## 复核命令

```sh
node docs/architecture/runtime-review-20261016/A/symbol-coverage-ledger.mjs
```

本台账不改生产代码、不重分类真实 provider、Linux/nsjail、外部工具、部署或跨进程证据；这些门禁仍按 coverage.md/evidence.md 保持 pending。
