# A Complete Handler Inventory

Generated from the named worktree. Static enumeration does not certify every branch dynamically. See A.md for original semantics, levels, correlations, exceptions and validation limits.

## File Manifest

| File | Handlers | allSettled | Error Callbacks |
| --- | --- | --- | --- |
| src/agent/index.ts | 0 | 0 | 0 |
| src/agent/modules/context/durableContextRuntime.ts | 1 | 0 | 0 |
| src/agent/modules/llm/durableModelInvokerPort.ts | 0 | 0 | 0 |
| src/agent/modules/transport/sessionOperationLedger.ts | 1 | 0 | 0 |
| src/agent/runtime/AgentRuntimeDependencies.ts | 0 | 0 | 0 |
| src/agent/runtime/context/CommitReceipt.ts | 5 | 0 | 0 |
| src/agent/scope/AgentHandle.ts | 10 | 2 | 0 |
| src/agent/session/AgentSession.ts | 0 | 0 | 0 |
| src/agent/session/AgentSessionEventRecorder.ts | 0 | 0 | 0 |
| src/agent/session/AgentSessionRuntimeBundle.ts | 6 | 1 | 0 |
| src/agent/session/AgentSessionScopeBundle.ts | 0 | 0 | 0 |
| src/agent/session/AgentSessionState.ts | 0 | 0 | 0 |
| src/agent/session/AgentTurnInbox.ts | 1 | 0 | 0 |
| src/agent/session/ColdSteerRecovery.ts | 0 | 0 | 0 |
| src/agent/session/IndependentMemoryOperation.ts | 9 | 2 | 0 |
| src/agent/session/ManualCompactionController.ts | 5 | 0 | 0 |
| src/agent/session/PublicModelOperation.ts | 12 | 1 | 0 |
| src/agent/session/SessionAuxiliaryModelOwner.ts | 0 | 0 | 0 |
| src/agent/session/SessionCompactionModelBinding.ts | 0 | 0 | 0 |
| src/agent/session/SessionJudgeAccountingBinding.ts | 0 | 0 | 0 |
| src/agent/session/SessionMemoryModelBinding.ts | 3 | 1 | 0 |
| src/agent/session/createAgentSession.ts | 8 | 0 | 0 |
| src/agent/sub/SubAgentSession.ts | 6 | 0 | 0 |
| src/agent/sub/SubagentRuntimeComposition.ts | 5 | 1 | 0 |
| src/agent/turn/InputAdmission.ts | 0 | 0 | 0 |
| src/agent/turn/TurnEnvironment.ts | 0 | 0 | 0 |
| src/agent/turn/TurnInputProcessor.ts | 0 | 0 | 0 |
| src/agent/turn/TurnRunner.ts | 21 | 0 | 1 |
| src/always-on/config/parseAlwaysOnConfig.ts | 0 | 0 | 0 |
| src/always-on/context/ChatDigestBuilder.ts | 0 | 0 | 0 |
| src/always-on/contracts/PlanContract.ts | 0 | 0 | 0 |
| src/always-on/contracts/ReportContract.ts | 0 | 0 | 0 |
| src/always-on/index.ts | 0 | 0 | 0 |
| src/always-on/protocol/AlwaysOnControlPort.ts | 0 | 0 | 0 |
| src/always-on/protocol/errors.ts | 0 | 0 | 0 |
| src/always-on/protocol/types.ts | 0 | 0 | 0 |
| src/always-on/runtime/AlwaysOnAgentGatewayPort.ts | 0 | 0 | 0 |
| src/always-on/runtime/AlwaysOnManager.ts | 0 | 0 | 0 |
| src/always-on/runtime/AlwaysOnProjectStorageProvider.ts | 0 | 0 | 0 |
| src/always-on/runtime/AlwaysOnRunContextRegistry.ts | 0 | 0 | 0 |
| src/always-on/runtime/AlwaysOnRuntime.ts | 2 | 1 | 0 |
| src/always-on/runtime/ChannelLeaseRegistry.ts | 0 | 0 | 0 |
| src/always-on/runtime/DiscoveryFire.ts | 13 | 0 | 0 |
| src/always-on/runtime/DiscoveryGates.ts | 0 | 0 | 0 |
| src/always-on/runtime/DiscoveryScheduler.ts | 3 | 0 | 1 |
| src/always-on/runtime/SessionConfigOverrides.ts | 0 | 0 | 0 |
| src/always-on/runtime/SignalWatcher.ts | 2 | 0 | 0 |
| src/always-on/runtime/createApplyHandler.ts | 0 | 0 | 0 |
| src/always-on/runtime/discoveryPrompts.ts | 0 | 0 | 0 |
| src/always-on/runtime/discoveryPrompts.zh.ts | 0 | 0 | 0 |
| src/always-on/storage/AlwaysOnEventStore.ts | 2 | 0 | 0 |
| src/always-on/storage/AlwaysOnPaths.ts | 0 | 0 | 0 |
| src/always-on/storage/DiscoveryPlanStore.ts | 3 | 0 | 0 |
| src/always-on/storage/DiscoveryReportStore.ts | 0 | 0 | 0 |
| src/always-on/storage/DiscoveryStateStore.ts | 2 | 0 | 0 |
| src/always-on/storage/WorkCycleStore.ts | 6 | 0 | 0 |
| src/always-on/tool/AlwaysOnChatHistoryTool.ts | 0 | 0 | 0 |
| src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts | 1 | 0 | 0 |
| src/always-on/tool/AlwaysOnReportTool.ts | 0 | 0 | 0 |
| src/always-on/tool/AlwaysOnWorkspaceTool.ts | 0 | 0 | 0 |
| src/always-on/web/AlwaysOnRunHistoryService.ts | 8 | 0 | 0 |
| src/always-on/web/DiscoveryPlanContext.ts | 5 | 0 | 0 |
| src/always-on/web/DiscoveryPlanService.ts | 9 | 0 | 0 |
| src/always-on/web/DiscoveryPlanStatus.ts | 0 | 0 | 0 |
| src/always-on/workspace/GitWorktreeProvider.ts | 6 | 0 | 0 |
| src/always-on/workspace/SnapshotCopyProvider.ts | 8 | 0 | 0 |
| src/always-on/workspace/WorkspaceApply.ts | 2 | 0 | 0 |
| src/always-on/workspace/WorkspaceProvider.ts | 0 | 0 | 0 |
| src/always-on/workspace/WorkspaceProviderRegistry.ts | 1 | 0 | 0 |
| src/cron/CronTimezone.ts | 1 | 0 | 0 |
| src/cron/config/parseCronConfig.ts | 0 | 0 | 0 |
| src/cron/index.ts | 0 | 0 | 0 |
| src/cron/protocol/types.ts | 0 | 0 | 0 |
| src/cron/runtime/CronAgentGatewayPort.ts | 0 | 0 | 0 |
| src/cron/runtime/CronControlPort.ts | 0 | 0 | 0 |
| src/cron/runtime/CronFire.ts | 6 | 0 | 0 |
| src/cron/runtime/CronManager.ts | 1 | 0 | 0 |
| src/cron/runtime/CronProjectStorageProvider.ts | 5 | 0 | 0 |
| src/cron/runtime/CronRuntime.ts | 6 | 0 | 0 |
| src/cron/runtime/CronSchedule.ts | 0 | 0 | 0 |
| src/cron/runtime/CronScheduler.ts | 3 | 0 | 0 |
| src/cron/storage/CronPaths.ts | 0 | 0 | 0 |
| src/cron/storage/CronStoreMigration.ts | 11 | 0 | 0 |
| src/cron/storage/CronTaskStore.ts | 8 | 0 | 0 |
| src/cron/tool/CronCreateTool.ts | 0 | 0 | 0 |
| src/cron/tool/CronDeleteTool.ts | 0 | 0 | 0 |
| src/cron/tool/CronListTool.ts | 0 | 0 | 0 |
| src/cron/tool/CronRunNowTool.ts | 0 | 0 | 0 |
| src/cron/tool/CronSchemas.ts | 0 | 0 | 0 |
| src/cron/tool/CronStopTool.ts | 0 | 0 | 0 |
| src/cron/tool/CronToolRuntime.ts | 0 | 0 | 0 |
| src/cron/tool/CronUpdateTool.ts | 0 | 0 | 0 |
| src/cron/tool/createCronToolDefinitions.ts | 0 | 0 | 0 |
| src/cron/tool/index.ts | 0 | 0 | 0 |
| src/gateway/dialog/modelCatalog.ts | 0 | 0 | 0 |
| src/goal/index.ts | 0 | 0 | 0 |
| src/goal/projection/GoalProjection.ts | 0 | 0 | 0 |
| src/goal/protocol/errors.ts | 0 | 0 | 0 |
| src/goal/protocol/types.ts | 0 | 0 | 0 |
| src/goal/runtime/GoalPort.ts | 0 | 0 | 0 |
| src/goal/runtime/NativeGoalRuntime.ts | 2 | 0 | 0 |
| src/plan-todo/index.ts | 0 | 0 | 0 |
| src/plan-todo/projection/PlanTodoProjection.ts | 0 | 0 | 0 |
| src/plan-todo/runtime/NativePlanTodoRuntime.ts | 0 | 0 | 0 |
| src/plan-todo/runtime/PlanTodoPort.ts | 0 | 0 | 0 |
| src/plan-todo/runtime/planRequestPolicy.ts | 0 | 0 | 0 |
| src/plan-todo/runtime/planTodoStateHelpers.ts | 0 | 0 | 0 |
| src/plan-todo/runtime/runModePolicy.ts | 0 | 0 | 0 |
| src/session/artifacts/FileArtifact.ts | 0 | 0 | 0 |
| src/session/artifacts/FileArtifactCollector.ts | 5 | 0 | 0 |
| src/session/artifacts/ToolResultArtifactStorage.ts | 0 | 0 | 0 |
| src/session/artifacts/index.ts | 0 | 0 | 0 |
| src/session/catalog/NodeSessionCatalog.ts | 0 | 0 | 0 |
| src/session/catalog/ProjectSessionCatalog.ts | 0 | 0 | 0 |
| src/session/catalog/SessionCatalogPort.ts | 0 | 0 | 0 |
| src/session/catalog/index.ts | 0 | 0 | 0 |
| src/session/diagnostics/catchLog.ts | 2 | 0 | 0 |
| src/session/events/InMemorySessionEventStore.ts | 0 | 0 | 0 |
| src/session/events/JsonlSessionEventStore.ts | 0 | 0 | 0 |
| src/session/events/ModelInvocationSettlement.ts | 0 | 0 | 0 |
| src/session/events/SessionDomainValidation.ts | 0 | 0 | 0 |
| src/session/events/SessionEventLogValidation.ts | 0 | 0 | 0 |
| src/session/events/SessionEventStore.ts | 0 | 0 | 0 |
| src/session/events/SessionRuntime.ts | 8 | 0 | 0 |
| src/session/events/index.ts | 0 | 0 | 0 |
| src/session/filesystem/FileHistoryFsPort.ts | 0 | 0 | 0 |
| src/session/filesystem/FileHistoryStore.ts | 7 | 0 | 0 |
| src/session/filesystem/backupNaming.ts | 0 | 0 | 0 |
| src/session/filesystem/createBackup.ts | 1 | 0 | 0 |
| src/session/filesystem/index.ts | 0 | 0 | 0 |
| src/session/filesystem/restoreBackup.ts | 3 | 0 | 0 |
| src/session/filesystem/types.ts | 0 | 0 | 0 |
| src/session/fork/NodeProjectSessionForkPort.ts | 6 | 0 | 0 |
| src/session/fork/ProjectSessionForkPort.ts | 0 | 0 | 0 |
| src/session/fork/index.ts | 0 | 0 | 0 |
| src/session/history/ProjectSessionReadSideBundle.ts | 0 | 0 | 0 |
| src/session/history/ProjectSessionTranscriptReader.ts | 1 | 0 | 0 |
| src/session/history/SessionTranscriptReaderPort.ts | 0 | 0 | 0 |
| src/session/index.ts | 0 | 0 | 0 |
| src/session/metadata/SessionMetadataStore.ts | 1 | 0 | 0 |
| src/session/metadata/snapshotCandidate.ts | 0 | 0 | 0 |
| src/session/persistence/InMemorySessionPersistence.ts | 0 | 0 | 0 |
| src/session/persistence/JsonlSessionPersistence.ts | 6 | 0 | 0 |
| src/session/persistence/SessionPersistence.ts | 0 | 0 | 0 |
| src/session/persistence/SessionPersistenceBinding.ts | 0 | 0 | 0 |
| src/session/persistence/index.ts | 0 | 0 | 0 |
| src/session/projection/AgentTranscriptProjections.ts | 0 | 0 | 0 |
| src/session/projection/BuiltinSessionProjections.ts | 0 | 0 | 0 |
| src/session/projection/FileHistoryProjection.ts | 0 | 0 | 0 |
| src/session/projection/SessionProjection.ts | 0 | 0 | 0 |
| src/session/projection/SessionProjectionCheckpointCodec.ts | 0 | 0 | 0 |
| src/session/projection/SessionProjectionDriver.ts | 8 | 0 | 0 |
| src/session/projection/SessionProjectionRegistry.ts | 1 | 0 | 0 |
| src/session/projection/WebHistoryProjections.ts | 0 | 0 | 0 |
| src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.ts | 0 | 0 | 0 |
| src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts | 5 | 0 | 0 |
| src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts | 2 | 0 | 0 |
| src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts | 0 | 0 | 0 |
| src/session/projection/checkpoint/index.ts | 0 | 0 | 0 |
| src/session/projection/index.ts | 0 | 0 | 0 |
| src/session/prompt/PromptSuggestionGenerator.ts | 1 | 0 | 0 |
| src/session/replacement/NodeProjectSessionReplacementPort.ts | 15 | 0 | 0 |
| src/session/replacement/ProjectSessionReplacementPort.ts | 0 | 0 | 0 |
| src/session/replacement/index.ts | 0 | 0 | 0 |
| src/session/resume/resumeAgentSession.ts | 2 | 0 | 0 |
| src/session/search/ChatSearchArgs.ts | 0 | 0 | 0 |
| src/session/search/NodeSessionSearchPort.ts | 3 | 0 | 0 |
| src/session/search/ProjectSessionSearchPort.ts | 0 | 0 | 0 |
| src/session/search/SessionSearchPort.ts | 0 | 0 | 0 |
| src/session/search/formatChatHistorySearch.ts | 0 | 0 | 0 |
| src/session/search/searchChatHistory.ts | 0 | 0 | 0 |
| src/session/storage/ProjectSessionDataPlane.ts | 0 | 0 | 0 |
| src/session/storage/ProjectSessionStorage.ts | 2 | 0 | 0 |
| src/session/storage/ProjectSessionStorageProvider.ts | 0 | 0 | 0 |
| src/session/storage/ProjectSessionWriteCoordinator.ts | 0 | 0 | 0 |
| src/session/storage/SessionList.ts | 10 | 0 | 0 |
| src/session/storage/SessionLiteReader.ts | 1 | 0 | 0 |
| src/session/title/SessionTitleGenerator.ts | 3 | 0 | 0 |
| src/session/title/SessionTitlePort.ts | 0 | 0 | 0 |
| src/session/title/auxiliaryModelCompletion.ts | 2 | 0 | 0 |
| src/session/transcript/CompactSnapshot.ts | 0 | 0 | 0 |
| src/session/transcript/InMemoryTranscriptWriter.ts | 0 | 0 | 0 |
| src/session/transcript/JsonlTranscriptWriter.ts | 3 | 0 | 0 |
| src/session/transcript/TranscriptChain.ts | 1 | 0 | 0 |
| src/session/transcript/TranscriptEntry.ts | 0 | 0 | 0 |
| src/session/transcript/TranscriptReader.ts | 2 | 0 | 0 |
| src/session/transcript/TranscriptReplay.ts | 0 | 0 | 0 |
| src/session/transcript/TranscriptWriter.ts | 0 | 0 | 0 |
| src/session/transcript/replaySubagentTranscript.ts | 0 | 0 | 0 |
| src/session/worktree/LRUMap.ts | 0 | 0 | 0 |
| src/session/worktree/findCanonicalProjectRoot.ts | 0 | 0 | 0 |
| src/session/worktree/findGitRoot.ts | 1 | 0 | 0 |
| src/session/worktree/index.ts | 0 | 0 | 0 |
| src/session/worktree/resolveCanonicalRoot.ts | 5 | 0 | 0 |
| src/storage/index.ts | 0 | 0 | 0 |
| src/storage/legalDataStorage.ts | 14 | 0 | 0 |
| src/storage/workspaceSnapshot.ts | 13 | 0 | 0 |
| src/task/index.ts | 0 | 0 | 0 |
| src/task/protocol/types.ts | 0 | 0 | 0 |
| src/task/runtime/BackgroundTaskCompletionEvents.ts | 2 | 0 | 0 |
| src/task/runtime/BackgroundTaskPort.ts | 0 | 0 | 0 |
| src/task/runtime/BackgroundTaskRuntime.ts | 12 | 0 | 1 |
| src/task/storage/BackgroundTaskSnapshotStore.ts | 4 | 0 | 0 |
| src/task/storage/TaskOutputStore.ts | 4 | 0 | 0 |
| src/workflow/index.ts | 0 | 0 | 0 |
| src/workflow/protocol/types.ts | 0 | 0 | 0 |
| src/workflow/runtime/WorkflowComposition.ts | 0 | 0 | 0 |
| src/workflow/runtime/WorkflowControl.ts | 0 | 0 | 0 |
| src/workflow/runtime/WorkflowDefinition.ts | 0 | 0 | 0 |
| src/workflow/runtime/WorkflowRun.ts | 8 | 0 | 0 |
| src/workflow/storage/InMemoryWorkflowEventStore.ts | 0 | 0 | 0 |
| src/workflow/storage/JsonlWorkflowEventStore.ts | 4 | 0 | 0 |

## Explicit Exclusions

- src/storage/invocationStorage.ts: C; Original whole-file owner.
- src/agent/session/SteerMailbox.ts: B; Original whole-file owner.

Tests, fixtures, examples, dependencies, build outputs and declaration files are excluded. Other owner files outside the manifest remain with their original owners.

## Handlers

| Location | Kind | Disposition | Local Diagnostic |
| --- | --- | --- | --- |
| src/agent/modules/context/durableContextRuntime.ts:126 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/modules/context/durableContextRuntime.ts:112 createDurableContextRuntime", error, { sessionId: sessionId, turnId: turnId, operationId: operationId }) |
| src/agent/modules/transport/sessionOperationLedger.ts:196 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("SessionAgentLoopOperationLedger.enqueue rejection continuation", error, { sessionId: this.options.sessionId }) |
| src/agent/runtime/context/CommitReceipt.ts:96 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/runtime/context/CommitReceipt.ts:95 commitTranscript", error, { operationId: operationId }) |
| src/agent/runtime/context/CommitReceipt.ts:117 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/runtime/context/CommitReceipt.ts:115 commitTranscript.promise", error, { operationId: operationId }) |
| src/agent/runtime/context/CommitReceipt.ts:126 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/runtime/context/CommitReceipt.ts:123 commitTranscript.promise", error, { operationId: operationId }) |
| src/agent/runtime/context/CommitReceipt.ts:136 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/runtime/context/CommitReceipt.ts:132 commitTranscript.promise", error, { operationId: operationId }) |
| src/agent/runtime/context/CommitReceipt.ts:151 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/runtime/context/CommitReceipt.ts:146 commitTranscript.promise", error, { operationId: operationId }) |
| src/agent/scope/AgentHandle.ts:197 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/scope/AgentHandle.ts:197 compact admission", error, { sessionId: this.sessionId, turnId }) |
| src/agent/scope/AgentHandle.ts:264 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/scope/AgentHandle.ts:262 disposeStartListener", caughtError, { sessionId: this.sessionId }) |
| src/agent/scope/AgentHandle.ts:305 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/scope/AgentHandle.ts:297 session.abort", error, { sessionId: this.sessionId }) |
| src/agent/scope/AgentHandle.ts:314 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/scope/AgentHandle.ts:305 session.discardQueuedTurns", error, { sessionId: this.sessionId }) |
| src/agent/scope/AgentHandle.ts:324 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/scope/AgentHandle.ts:314 onDispose", error, { sessionId: this.sessionId }) |
| src/agent/scope/AgentHandle.ts:371 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/scope/AgentHandle.ts:371 queued iterator start", error, { sessionId: this.sessionId, turnId: turn?.turnId }) |
| src/agent/scope/AgentHandle.ts:383 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/scope/AgentHandle.ts:371 queuedPump", error, { sessionId: this.sessionId, turnId: turn?.turnId }) |
| src/agent/scope/AgentHandle.ts:387 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/scope/AgentHandle.ts:374 onQueuedTurnError", caughtError, { sessionId: this.sessionId, turnId: turn?.turnId }) |
| src/agent/scope/AgentHandle.ts:442 | then rejection | serialized recovery continuation; returned promise rejection has its own local diagnostic |  |
| src/agent/scope/AgentHandle.ts:443 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/scope/AgentHandle.ts:438 admissionTail rejection", error, { sessionId: this.sessionId }) |
| src/agent/session/AgentSessionRuntimeBundle.ts:378 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/AgentSessionRuntimeBundle.ts:303 AgentSessionRuntimeBundle.compose", error, { sessionId: this.options.sessionId }) |
| src/agent/session/AgentSessionRuntimeBundle.ts:395 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/AgentSessionRuntimeBundle.ts:314 AgentSessionRuntimeBundle.compose", caughtError, { sessionId: this.options.sessionId }) |
| src/agent/session/AgentSessionRuntimeBundle.ts:418 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("AgentSessionRuntimeBundle.dispose auxiliary calls", error, { sessionId: input.sessionId }) |
| src/agent/session/AgentSessionRuntimeBundle.ts:423 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("AgentSessionRuntimeBundle.dispose judge calls", error, { sessionId: input.sessionId }) |
| src/agent/session/AgentSessionRuntimeBundle.ts:430 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("AgentSessionRuntimeBundle.dispose memory calls", error, { sessionId: input.sessionId }) |
| src/agent/session/AgentSessionRuntimeBundle.ts:449 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/AgentSessionRuntimeBundle.ts:377 disposeAgentSessionRuntimeResources.compactionBinding", error, { sessionId: input.sessionId }) |
| src/agent/session/AgentTurnInbox.ts:64 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/AgentTurnInbox.ts:63 AgentTurnInbox.enqueue", caughtError, { turnId: turn.turnId, sessionId: this.options.sessionId }) |
| src/agent/session/IndependentMemoryOperation.ts:119 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "modelCall") |
| src/agent/session/IndependentMemoryOperation.ts:122 | then rejection | bounded removal of promise whose rejection was already logged by local remember |  |
| src/agent/session/IndependentMemoryOperation.ts:138 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "run") |
| src/agent/session/IndependentMemoryOperation.ts:143 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "drain") |
| src/agent/session/IndependentMemoryOperation.ts:147 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "cancel") |
| src/agent/session/IndependentMemoryOperation.ts:158 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "terminal") |
| src/agent/session/IndependentMemoryOperation.ts:161 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "producer") |
| src/agent/session/IndependentMemoryOperation.ts:164 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "observationFlush") |
| src/agent/session/IndependentMemoryOperation.ts:166 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "storageDispose") |
| src/agent/session/ManualCompactionController.ts:137 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/ManualCompactionController.ts:118 ManualCompactionController.compact", error, { turnId: turnId, sessionId: this.options.sessionId }) |
| src/agent/session/ManualCompactionController.ts:145 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/ManualCompactionController.ts:124 ManualCompactionController.compact", caughtError, { turnId: turnId, sessionId: this.options.sessionId }) |
| src/agent/session/ManualCompactionController.ts:164 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/ManualCompactionController.ts:142 ManualCompactionController.persistReplacement", caughtError, { turnId: turnId, sessionId: this.options.sessionId }) |
| src/agent/session/ManualCompactionController.ts:177 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/ManualCompactionController.ts:154 ManualCompactionController.persistReplacement", error, { turnId: turnId, sessionId: this.options.sessionId }) |
| src/agent/session/ManualCompactionController.ts:180 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/ManualCompactionController.ts:155 ManualCompactionController.persistReplacement", caughtError, { turnId: turnId, sessionId: this.options.sessionId }) |
| src/agent/session/PublicModelOperation.ts:68 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, phase) |
| src/agent/session/PublicModelOperation.ts:71 | then rejection | bounded removal of promise whose rejection was already logged by local remember |  |
| src/agent/session/PublicModelOperation.ts:193 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "stream") |
| src/agent/session/PublicModelOperation.ts:202 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "streamDrain") |
| src/agent/session/PublicModelOperation.ts:228 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "run") |
| src/agent/session/PublicModelOperation.ts:234 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "drain") |
| src/agent/session/PublicModelOperation.ts:242 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "finalAccounting") |
| src/agent/session/PublicModelOperation.ts:246 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "cancel") |
| src/agent/session/PublicModelOperation.ts:256 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "terminal") |
| src/agent/session/PublicModelOperation.ts:259 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "producer") |
| src/agent/session/PublicModelOperation.ts:261 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "flush") |
| src/agent/session/PublicModelOperation.ts:263 | catch | local diagnostic; branch behavior reviewed in A.md | remember(error, "storageClose") |
| src/agent/session/SessionMemoryModelBinding.ts:136 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("SessionMemoryModelBinding.stream", error, execution, { expected: execution.abortSignal?.aborted }) |
| src/agent/session/SessionMemoryModelBinding.ts:144 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("SessionMemoryModelBinding.drain", error, execution) |
| src/agent/session/SessionMemoryModelBinding.ts:159 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("SessionMemoryModelBinding.accounting", error, execution) |
| src/agent/session/createAgentSession.ts:98 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/createAgentSession.ts:95 createAgentSessionWithStorageAsync", error, { sessionId: options.sessionId }) |
| src/agent/session/createAgentSession.ts:103 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/createAgentSession.ts:99 createAgentSessionWithStorageAsync", rollbackError, { sessionId: options.sessionId }) |
| src/agent/session/createAgentSession.ts:230 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/createAgentSession.ts:218 buildAgentSession", error, { sessionId: options.sessionId }) |
| src/agent/session/createAgentSession.ts:237 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/createAgentSession.ts:224 buildAgentSession", caughtError, { sessionId: options.sessionId }) |
| src/agent/session/createAgentSession.ts:253 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("createAgentSession.dispose memory calls", error, {}) |
| src/agent/session/createAgentSession.ts:259 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/createAgentSession.ts:239 disposeAgentSessionLifecycle", error, { }) |
| src/agent/session/createAgentSession.ts:265 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/createAgentSession.ts:244 disposeAgentSessionLifecycle", error, { }) |
| src/agent/session/createAgentSession.ts:271 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/session/createAgentSession.ts:249 disposeAgentSessionLifecycle", error, { }) |
| src/agent/sub/SubAgentSession.ts:273 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/sub/SubAgentSession.ts:272 loop.dispose", error, { sessionId: this.options.subagentSessionId, turnId: `${this.options.subagentId}-t0` }) |
| src/agent/sub/SubAgentSession.ts:279 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/sub/SubAgentSession.ts:277 sidechainRuntime.dispose", error, { sessionId: this.options.subagentSessionId, turnId: `${this.options.subagentId}-t0` }) |
| src/agent/sub/SubAgentSession.ts:285 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/sub/SubAgentSession.ts:282 definitionMcp.stop", error, { sessionId: this.options.subagentSessionId }) |
| src/agent/sub/SubAgentSession.ts:291 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/sub/SubAgentSession.ts:287 scopedRuntime.dispose", error, { sessionId: this.options.subagentSessionId }) |
| src/agent/sub/SubAgentSession.ts:326 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("SubAgentSession.definitionMcp.startOrAttach", error, { sessionId: this.options.subagentSessionId }) |
| src/agent/sub/SubAgentSession.ts:330 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/sub/SubAgentSession.ts:322 definitionMcp.stopAfterStartFailure", cleanupError, { sessionId: this.options.subagentSessionId }) |
| src/agent/sub/SubagentRuntimeComposition.ts:64 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("SubagentRuntimeComposition.createContext", error, { sessionId: options.parentSessionId }) |
| src/agent/sub/SubagentRuntimeComposition.ts:68 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/sub/SubagentRuntimeComposition.ts:62 parentScope.dispose", caughtError, { sessionId: options.parentSessionId }) |
| src/agent/sub/SubagentRuntimeComposition.ts:115 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("SubagentRuntimeComposition.createChild", error, { sessionId: options.parentSessionId }) |
| src/agent/sub/SubagentRuntimeComposition.ts:120 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/sub/SubagentRuntimeComposition.ts:109 parentScope.dispose", caughtError, { sessionId: options.parentSessionId }) |
| src/agent/sub/SubagentRuntimeComposition.ts:172 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("SubagentRuntimeComposition.dispose memory calls", error, { sessionId: options.parentSessionId }) |
| src/agent/turn/TurnRunner.ts:233 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:231 TurnRunner.runObserved", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:350 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:334 TurnRunner.runObserved", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:396 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:379 TurnRunner.runExecution.finishArtifacts.artifacts", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:400 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:383 TurnRunner.runExecution.finishArtifacts", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:433 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:415 TurnRunner.runExecution", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:531 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:512 TurnRunner.runExecution.generator", error, { operationId: operationId, sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId }) |
| src/agent/turn/TurnRunner.ts:534 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:514 TurnRunner.runExecution.generator", caughtError, { operationId: operationId, sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId }) |
| src/agent/turn/TurnRunner.ts:550 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:529 TurnRunner.runExecution.generator", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:558 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:536 TurnRunner.runExecution.generator", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:609 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:586 TurnRunner.runExecution", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:617 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:593 TurnRunner.runExecution", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:636 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:611 TurnRunner.runExecution", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }); remember({ result, messages }) |
| src/agent/turn/TurnRunner.ts:639 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:613 TurnRunner.runExecution.unappliedSteers", cleanupError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:663 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:636 TurnRunner.runExecution", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:670 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:642 TurnRunner.runExecution", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:737 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:708 TurnRunner.recordTurnFailureStatus", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:791 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:761 TurnRunner.dispose", error, { }) |
| src/agent/turn/TurnRunner.ts:840 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:809 TurnRunner.maybeGenerateSessionTitle.pending", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:913 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:880 TurnRunner.finalizeSessionMetadata", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:941 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:904 TurnRunner.generatePromptSuggestion", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/agent/turn/TurnRunner.ts:959 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/agent/turn/TurnRunner.ts:923 TurnRunner.persistListingPromptMetadata", caughtError, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId }) |
| src/always-on/runtime/AlwaysOnRuntime.ts:394 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/AlwaysOnRuntime.ts:393 AlwaysOnRuntime.abortRun", error, { runId: runId, sessionKey: input.sessionKey, projectKey: input.projectKey }, { logger: this.logger }) |
| src/always-on/runtime/AlwaysOnRuntime.ts:418 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/AlwaysOnRuntime.ts:418 AlwaysOnRuntime.trackControlRun rejection continuation", caughtError, { runId: input.runId }, { logger: this.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:232 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:231 DiscoveryFire.emitEvent", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:327 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:326 DiscoveryFire.runApplyPhase", caughtError, { sessionKey: sessionKey, runId: input.runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:387 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:386 DiscoveryFire.rerunPlan", error, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:445 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:443 DiscoveryFire.rerunPlan", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:493 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:491 DiscoveryFire.rerunPlan", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:623 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:621 DiscoveryFire.run", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:682 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:680 DiscoveryFire.run", error, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:768 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:765 DiscoveryFire.run", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:864 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:861 DiscoveryFire.run", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:1018 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:1015 DiscoveryFire.runWorkspacePhase", caughtError, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:1094 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:1091 DiscoveryFire.drainTurn", caughtError, { sessionKey: input.sessionKey, runId: input.runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryFire.ts:1156 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:1153 acquireDiscoveryLock", error, { }) |
| src/always-on/runtime/DiscoveryFire.ts:1166 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryFire.ts:1162 releaseDiscoveryLock", caughtError, { }) |
| src/always-on/runtime/DiscoveryScheduler.ts:66 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryScheduler.ts:65 DiscoveryScheduler.stop", caughtError, { projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryScheduler.ts:81 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryScheduler.ts:80 DiscoveryScheduler.scheduleNextTick", error, { projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/DiscoveryScheduler.ts:158 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/DiscoveryScheduler.ts:158 DiscoveryScheduler.tick", error, { runId: runId, projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/always-on/runtime/SignalWatcher.ts:54 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/SignalWatcher.ts:53 SignalWatcher.start", error, { }) |
| src/always-on/runtime/SignalWatcher.ts:70 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/runtime/SignalWatcher.ts:68 SignalWatcher.stop", caughtError, { }) |
| src/always-on/storage/AlwaysOnEventStore.ts:19 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/AlwaysOnEventStore.ts:18 AlwaysOnEventStore.readEvents", err, { }, { expected: (err as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/always-on/storage/AlwaysOnEventStore.ts:30 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/AlwaysOnEventStore.ts:28 AlwaysOnEventStore.readEvents", caughtError, { }) |
| src/always-on/storage/DiscoveryPlanStore.ts:16 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/DiscoveryPlanStore.ts:15 DiscoveryPlanStore.readIndex", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/always-on/storage/DiscoveryPlanStore.ts:28 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/DiscoveryPlanStore.ts:26 DiscoveryPlanStore.readIndex", caughtError, { }) |
| src/always-on/storage/DiscoveryPlanStore.ts:51 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/DiscoveryPlanStore.ts:48 DiscoveryPlanStore.readPlanMarkdown", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/always-on/storage/DiscoveryStateStore.ts:32 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/DiscoveryStateStore.ts:31 DiscoveryStateStore.read", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/always-on/storage/DiscoveryStateStore.ts:42 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/DiscoveryStateStore.ts:40 DiscoveryStateStore.read", caughtError, { }) |
| src/always-on/storage/WorkCycleStore.ts:25 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/WorkCycleStore.ts:24 WorkCycleStore.readIndex", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/always-on/storage/WorkCycleStore.ts:42 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/WorkCycleStore.ts:40 WorkCycleStore.readIndex", caughtError, { }) |
| src/always-on/storage/WorkCycleStore.ts:116 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/WorkCycleStore.ts:113 WorkCycleStore.migrateFromLegacy", caughtError, { }) |
| src/always-on/storage/WorkCycleStore.ts:140 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/WorkCycleStore.ts:136 WorkCycleStore.migrateFromLegacy", caughtError, { }) |
| src/always-on/storage/WorkCycleStore.ts:168 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/WorkCycleStore.ts:163 WorkCycleStore.migrateFromLegacy", caughtError, { projectKey: record.projectKey }) |
| src/always-on/storage/WorkCycleStore.ts:185 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/storage/WorkCycleStore.ts:179 WorkCycleStore.migrateFromLegacy", caughtError, { projectKey: record.projectKey }) |
| src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts:81 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts:80 createAlwaysOnDiscoveryPlanTool", error, { sessionId: context.sessionId, turnId: context.turnId }) |
| src/always-on/web/AlwaysOnRunHistoryService.ts:133 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:132 readJsonlEntries", caughtError, { }) |
| src/always-on/web/AlwaysOnRunHistoryService.ts:143 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:141 readJsonlEntries", caughtError, { }) |
| src/always-on/web/AlwaysOnRunHistoryService.ts:376 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:373 recoverFromTaskNotification", caughtError, { sessionId: record.sessionId, runId: record.runId }) |
| src/always-on/web/AlwaysOnRunHistoryService.ts:383 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:379 recoverFromTaskNotification.realTranscriptPath", caughtError, { sessionId: record.sessionId, runId: record.runId }) |
| src/always-on/web/AlwaysOnRunHistoryService.ts:419 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:415 recoverFromSubagents", caughtError, { sessionId: record.sessionId, runId: record.runId }) |
| src/always-on/web/AlwaysOnRunHistoryService.ts:509 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:504 buildSessionOutputLog", caughtError, { sessionId: sessionId, runId: record.runId }) |
| src/always-on/web/AlwaysOnRunHistoryService.ts:554 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:548 AlwaysOnRunHistoryService.readRecords", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/always-on/web/AlwaysOnRunHistoryService.ts:570 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:563 AlwaysOnRunHistoryService.readRecords", caughtError, { }) |
| src/always-on/web/DiscoveryPlanContext.ts:84 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanContext.ts:83 buildDiscoveryContext", caughtError, { }) |
| src/always-on/web/DiscoveryPlanContext.ts:85 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanContext.ts:84 buildDiscoveryContext", caughtError, { }) |
| src/always-on/web/DiscoveryPlanContext.ts:167 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanContext.ts:166 walkDirectory", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/always-on/web/DiscoveryPlanContext.ts:199 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanContext.ts:197 collectMemorySignals", caughtError, { }) |
| src/always-on/web/DiscoveryPlanContext.ts:212 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanContext.ts:209 collectMemorySignals.raw", caughtError, { }) |
| src/always-on/web/DiscoveryPlanService.ts:244 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanService.ts:243 readPlanStore", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/always-on/web/DiscoveryPlanService.ts:266 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanService.ts:264 readPlanBody", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/always-on/web/DiscoveryPlanService.ts:279 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanService.ts:276 readRawPlanRecord", caughtError, { }) |
| src/always-on/web/DiscoveryPlanService.ts:334 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanService.ts:330 DiscoveryPlanService.getPlansOverview.sessionResult", caughtError, { }) |
| src/always-on/web/DiscoveryPlanService.ts:388 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanService.ts:384 DiscoveryPlanService.archiveCycle", caughtError, { }) |
| src/always-on/web/DiscoveryPlanService.ts:411 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanService.ts:406 DiscoveryPlanService.archiveCycle", caughtError, { }) |
| src/always-on/web/DiscoveryPlanService.ts:506 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanService.ts:500 DiscoveryPlanService.updateCycleExecution", caughtError, { }) |
| src/always-on/web/DiscoveryPlanService.ts:529 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanService.ts:522 DiscoveryPlanService.updateCycleExecution", caughtError, { }) |
| src/always-on/web/DiscoveryPlanService.ts:623 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/web/DiscoveryPlanService.ts:615 readCycleIndex", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/always-on/workspace/GitWorktreeProvider.ts:26 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/GitWorktreeProvider.ts:25 GitWorktreeProvider.isApplicable.top", caughtError, { }) |
| src/always-on/workspace/GitWorktreeProvider.ts:28 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/GitWorktreeProvider.ts:27 GitWorktreeProvider.isApplicable.head", caughtError, { }) |
| src/always-on/workspace/GitWorktreeProvider.ts:78 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/GitWorktreeProvider.ts:77 GitWorktreeProvider.publish.diff", caughtError, { }) |
| src/always-on/workspace/GitWorktreeProvider.ts:91 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/GitWorktreeProvider.ts:90 GitWorktreeProvider.dispose.remove", caughtError, { }) |
| src/always-on/workspace/GitWorktreeProvider.ts:101 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/GitWorktreeProvider.ts:100 GitWorktreeProvider.dispose", caughtError, { }) |
| src/always-on/workspace/GitWorktreeProvider.ts:105 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/GitWorktreeProvider.ts:104 GitWorktreeProvider.dispose", caughtError, { }) |
| src/always-on/workspace/SnapshotCopyProvider.ts:37 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/SnapshotCopyProvider.ts:36 SnapshotCopyProvider.isApplicable", caughtError, { }) |
| src/always-on/workspace/SnapshotCopyProvider.ts:87 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/SnapshotCopyProvider.ts:85 SnapshotCopyProvider.copy", caughtError, { }) |
| src/always-on/workspace/SnapshotCopyProvider.ts:93 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/SnapshotCopyProvider.ts:91 SnapshotCopyProvider.copy", caughtError, { }) |
| src/always-on/workspace/SnapshotCopyProvider.ts:108 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/SnapshotCopyProvider.ts:106 tryClonefile", caughtError, { }, { expected: true }) |
| src/always-on/workspace/SnapshotCopyProvider.ts:114 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/SnapshotCopyProvider.ts:112 tryReflinkCopy", caughtError, { }, { expected: true }) |
| src/always-on/workspace/SnapshotCopyProvider.ts:131 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/SnapshotCopyProvider.ts:129 pruneIgnored", caughtError, { }) |
| src/always-on/workspace/SnapshotCopyProvider.ts:141 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/SnapshotCopyProvider.ts:139 estimateSize", caughtError, { }) |
| src/always-on/workspace/SnapshotCopyProvider.ts:153 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/SnapshotCopyProvider.ts:151 estimateSizeWindows", caughtError, { }) |
| src/always-on/workspace/WorkspaceApply.ts:208 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/WorkspaceApply.ts:207 disposeWorkspace.remove", caughtError, { }) |
| src/always-on/workspace/WorkspaceApply.ts:215 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/WorkspaceApply.ts:214 disposeWorkspace", caughtError, { }) |
| src/always-on/workspace/WorkspaceProviderRegistry.ts:29 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/always-on/workspace/WorkspaceProviderRegistry.ts:28 WorkspaceProviderRegistry.resolve", caughtError, { }) |
| src/cron/CronTimezone.ts:6 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/CronTimezone.ts:5 isValidCronTimezone", caughtError, {}, { expected: true }) |
| src/cron/runtime/CronFire.ts:120 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronFire.ts:119 CronFire.runTask", caughtError, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger }) |
| src/cron/runtime/CronFire.ts:143 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronFire.ts:142 CronFire.runTask", caught, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger }) |
| src/cron/runtime/CronFire.ts:162 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronFire.ts:160 CronFire.runTask", persistError, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger }) |
| src/cron/runtime/CronFire.ts:187 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronFire.ts:188 CronFire.runTask", deliveryError, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger }) |
| src/cron/runtime/CronFire.ts:191 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronFire.ts:195 CronFire.runTask", updateError, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger }) |
| src/cron/runtime/CronFire.ts:201 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronFire.ts:208 CronFire.forwardTurnEvent", error, { sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger }) |
| src/cron/runtime/CronManager.ts:108 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronManager.ts:107 CronManager.stop", caughtError, { }, { logger: this.options.logger }) |
| src/cron/runtime/CronProjectStorageProvider.ts:79 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronProjectStorageProvider.ts:78 discoverNativeCronProjectKeys", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT", logger: logger }) |
| src/cron/runtime/CronProjectStorageProvider.ts:93 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronProjectStorageProvider.ts:91 discoverNativeCronProjectKeys", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT", logger: logger }) |
| src/cron/runtime/CronProjectStorageProvider.ts:114 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronProjectStorageProvider.ts:111 collectProjectKeysFromTasks", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT", logger: logger }) |
| src/cron/runtime/CronProjectStorageProvider.ts:136 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronProjectStorageProvider.ts:135 collectProjectKeysFromRuns", caughtError, { }, { logger: logger }) |
| src/cron/runtime/CronProjectStorageProvider.ts:141 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronProjectStorageProvider.ts:139 collectProjectKeysFromRuns", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT", logger: logger }) |
| src/cron/runtime/CronRuntime.ts:207 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronRuntime.ts:206 CronRuntime.stop", caughtError, { }, { logger: this.logger }) |
| src/cron/runtime/CronRuntime.ts:263 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronRuntime.ts:262 CronRuntime.createTask", error, { sessionKey: sessionKey, taskId: taskId, projectKey: input.projectKey }, { logger: this.logger }) |
| src/cron/runtime/CronRuntime.ts:454 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronRuntime.ts:452 CronRuntime.migrateLegacyTaskSessions", caughtError, { sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.logger }) |
| src/cron/runtime/CronRuntime.ts:483 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronRuntime.ts:481 CronRuntime.prepareTaskSessions", caughtError, { sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.logger }) |
| src/cron/runtime/CronRuntime.ts:491 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronRuntime.ts:489 CronRuntime.releaseTaskSession", caughtError, { sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.logger }) |
| src/cron/runtime/CronRuntime.ts:499 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronRuntime.ts:497 CronRuntime.releaseTaskSessionById", caughtError, { sessionKey: sessionKey, taskId: taskId }, { logger: this.logger }) |
| src/cron/runtime/CronScheduler.ts:52 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronScheduler.ts:51 CronScheduler.stop", caughtError, { }, { logger: this.deps.logger }) |
| src/cron/runtime/CronScheduler.ts:77 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronScheduler.ts:76 CronScheduler.scheduleNextTick", error, { }, { logger: this.deps.logger }) |
| src/cron/runtime/CronScheduler.ts:102 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/runtime/CronScheduler.ts:102 CronScheduler.tick", error, { runId: runId, sessionKey: task.sessionKey, taskId: task.taskId, projectKey: task.projectKey }, { logger: this.deps.logger }) |
| src/cron/storage/CronStoreMigration.ts:113 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronStoreMigration.ts:112 readSnapshots", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/cron/storage/CronStoreMigration.ts:140 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronStoreMigration.ts:138 readTasks", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/cron/storage/CronStoreMigration.ts:153 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronStoreMigration.ts:150 readRuns", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/cron/storage/CronStoreMigration.ts:171 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronStoreMigration.ts:167 readRuns", caughtError, { }) |
| src/cron/storage/CronStoreMigration.ts:305 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronStoreMigration.ts:300 migrateRunEvents", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT", logger: logger }) |
| src/cron/storage/CronStoreMigration.ts:313 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronStoreMigration.ts:307 migrateRunEvents", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT", logger: logger }) |
| src/cron/storage/CronStoreMigration.ts:319 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronStoreMigration.ts:312 migrateRunEvents", error, { }, { logger: logger }) |
| src/cron/storage/CronStoreMigration.ts:411 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronStoreMigration.ts:406 atomicWrite", error, { }) |
| src/cron/storage/CronStoreMigration.ts:416 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronStoreMigration.ts:410 atomicWrite", caughtError, { }) |
| src/cron/storage/CronStoreMigration.ts:437 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronStoreMigration.ts:431 acquireMigrationLock", error, { }, { logger: logger }) |
| src/cron/storage/CronStoreMigration.ts:443 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronStoreMigration.ts:436 acquireMigrationLock", statError, { }, { expected: (statError as NodeJS.ErrnoException \| null)?.code === "ENOENT", logger: logger }) |
| src/cron/storage/CronTaskStore.ts:88 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronTaskStore.ts:87 CronTaskStore.listRuns", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/cron/storage/CronTaskStore.ts:102 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronTaskStore.ts:100 CronTaskStore.listRuns.records", caughtError, { }) |
| src/cron/storage/CronTaskStore.ts:120 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronTaskStore.ts:117 CronTaskStore.readTaskFile", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/cron/storage/CronTaskStore.ts:137 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronTaskStore.ts:133 CronTaskStore.readTaskFile", caughtError, { }) |
| src/cron/storage/CronTaskStore.ts:150 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronTaskStore.ts:145 CronTaskStore.writeTaskFile", err, { }) |
| src/cron/storage/CronTaskStore.ts:160 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronTaskStore.ts:154 CronTaskStore.writeTaskFile", caughtError, { }) |
| src/cron/storage/CronTaskStore.ts:168 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronTaskStore.ts:161 CronTaskStore.mutateTaskFile.operation", caughtError, { }) |
| src/cron/storage/CronTaskStore.ts:171 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/cron/storage/CronTaskStore.ts:171 CronTaskStore.mutateTaskFile.tail rejection continuation", caughtError, { }) |
| src/goal/runtime/NativeGoalRuntime.ts:116 | then rejection | serialized recovery continuation; returned promise rejection has its own local diagnostic |  |
| src/goal/runtime/NativeGoalRuntime.ts:117 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/goal/runtime/NativeGoalRuntime.ts:116 mutationTail rejection", error, { sessionId: this.options.sessionId }) |
| src/session/artifacts/FileArtifactCollector.ts:149 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/artifacts/FileArtifactCollector.ts:148 FileArtifactCollector.start", caughtError, { }) |
| src/session/artifacts/FileArtifactCollector.ts:279 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/artifacts/FileArtifactCollector.ts:278 FileArtifactCollector.scanWorkspace.batch.fingerprint", caughtError, { }) |
| src/session/artifacts/FileArtifactCollector.ts:299 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/artifacts/FileArtifactCollector.ts:298 FileArtifactCollector.captureAllowedInputFingerprints.fingerprint", caughtError, { }) |
| src/session/artifacts/FileArtifactCollector.ts:317 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/artifacts/FileArtifactCollector.ts:316 FileArtifactCollector.materialize.fingerprint", caughtError, { }) |
| src/session/artifacts/FileArtifactCollector.ts:462 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/artifacts/FileArtifactCollector.ts:461 walk.directory", caughtError, { }) |
| src/session/diagnostics/catchLog.ts:30 | catch | local diagnostic; branch behavior reviewed in A.md | writeSync(2, "[catch-log] diagnostic output failed\n") |
| src/session/diagnostics/catchLog.ts:33 | catch | terminal fd2 failure; no reliable output remains; no recursive logger call |  |
| src/session/events/SessionRuntime.ts:62 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/events/SessionRuntime.ts:61 SessionRuntime.append.validateSettlement", error, { sessionId, turnId }) |
| src/session/events/SessionRuntime.ts:69 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/events/SessionRuntime.ts:61 SessionRuntime.append", error, { sessionId: sessionId, turnId: turnId }) |
| src/session/events/SessionRuntime.ts:95 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/events/SessionRuntime.ts:85 SessionRuntime.appendRecorded", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }) |
| src/session/events/SessionRuntime.ts:179 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/events/SessionRuntime.ts:168 SessionRuntime.commit", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }) |
| src/session/events/SessionRuntime.ts:196 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/events/SessionRuntime.ts:184 SessionRuntime.publish", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }) |
| src/session/events/SessionRuntime.ts:203 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/events/SessionRuntime.ts:190 SessionRuntime.publish", caughtError, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }) |
| src/session/events/SessionRuntime.ts:217 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/events/SessionRuntime.ts:209 SessionRuntime.enqueue rejection continuation", caughtError, { }) |
| src/session/events/SessionRuntime.ts:258 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/events/SessionRuntime.ts:244 SessionRuntime.inSubscriber", error, { }) |
| src/session/filesystem/FileHistoryStore.ts:190 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/filesystem/FileHistoryStore.ts:189 FileHistoryStore.makeSnapshot", err, { }, { expected: isNotFoundError(err) }) |
| src/session/filesystem/FileHistoryStore.ts:411 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/filesystem/FileHistoryStore.ts:409 FileHistoryStore.cacheMtime", caughtError, { }) |
| src/session/filesystem/FileHistoryStore.ts:467 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/filesystem/FileHistoryStore.ts:464 FileHistoryStore.evictIfNeeded", err, {}, { ...(!isNotFoundError(err) && warn ? { logger: { warn: (message, data) => warn(`${message} ${JSON.stringify(data)}`) }, } : {}), }) |
| src/session/filesystem/FileHistoryStore.ts:480 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/filesystem/FileHistoryStore.ts:478 FileHistoryStore.run.next rejection continuation", caughtError, { }) |
| src/session/filesystem/FileHistoryStore.ts:481 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/filesystem/FileHistoryStore.ts:479 FileHistoryStore.run rejection continuation", caughtError, { }) |
| src/session/filesystem/FileHistoryStore.ts:512 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/filesystem/FileHistoryStore.ts:506 readExpectedFileState", error, { }, { expected: isNotFoundError(error) }) |
| src/session/filesystem/FileHistoryStore.ts:531 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/filesystem/FileHistoryStore.ts:524 safeReadText", err, { }, { expected: isNotFoundError(err) }) |
| src/session/filesystem/createBackup.ts:47 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/filesystem/createBackup.ts:46 createBackup", err, { }, { expected: isNotFoundError(err) }) |
| src/session/filesystem/restoreBackup.ts:42 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/filesystem/restoreBackup.ts:41 restoreBackup", err, { }, { expected: isNotFoundError(err) }) |
| src/session/filesystem/restoreBackup.ts:57 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/filesystem/restoreBackup.ts:55 restoreBackup", err, { }, { expected: isNotFoundError(err) }) |
| src/session/filesystem/restoreBackup.ts:80 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/filesystem/restoreBackup.ts:77 restoreBackup", error, { }, { expected: isNotFoundError(error) }) |
| src/session/fork/NodeProjectSessionForkPort.ts:26 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:25 pathExists", error, { }, { expected: isNotFoundError(error) }) |
| src/session/fork/NodeProjectSessionForkPort.ts:140 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:138 retargetCopiedSubagentTranscripts", error, { }, { expected: isNotFoundError(error) }) |
| src/session/fork/NodeProjectSessionForkPort.ts:160 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:157 retargetCopiedSubagentTranscripts.rewritten", caughtError, { }) |
| src/session/fork/NodeProjectSessionForkPort.ts:214 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:210 nodeProjectSessionForkPort.fork", error, { }) |
| src/session/fork/NodeProjectSessionForkPort.ts:216 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:211 nodeProjectSessionForkPort.fork", caughtError, { }) |
| src/session/fork/NodeProjectSessionForkPort.ts:217 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/fork/NodeProjectSessionForkPort.ts:212 nodeProjectSessionForkPort.fork", caughtError, { }) |
| src/session/history/ProjectSessionTranscriptReader.ts:90 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/history/ProjectSessionTranscriptReader.ts:89 extractUserPromptsFromJsonl", caughtError, { }) |
| src/session/metadata/SessionMetadataStore.ts:115 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/metadata/SessionMetadataStore.ts:114 SessionMetadataStore.enqueue", caughtError, { sessionId: this.options.sessionId }) |
| src/session/persistence/JsonlSessionPersistence.ts:41 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:40 JsonlSessionPersistence.acquireLock", error, { }) |
| src/session/persistence/JsonlSessionPersistence.ts:56 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:54 JsonlSessionPersistence.close", caughtError, { }) |
| src/session/persistence/JsonlSessionPersistence.ts:70 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:67 JsonlSessionPersistence.append", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }) |
| src/session/persistence/JsonlSessionPersistence.ts:76 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:72 JsonlSessionPersistence.append", caughtError, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }) |
| src/session/persistence/JsonlSessionPersistence.ts:93 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:89 JsonlSessionPersistence.append.write", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }) |
| src/session/persistence/JsonlSessionPersistence.ts:103 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/persistence/JsonlSessionPersistence.ts:103 JsonlSessionPersistence.append rejection continuation", caughtError, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }) |
| src/session/projection/SessionProjectionDriver.ts:58 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/SessionProjectionDriver.ts:57 SessionProjectionDriver", error, { }) |
| src/session/projection/SessionProjectionDriver.ts:102 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/SessionProjectionDriver.ts:100 SessionProjectionDriver.snapshot", error, { }) |
| src/session/projection/SessionProjectionDriver.ts:123 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/SessionProjectionDriver.ts:120 SessionProjectionDriver.checkpoint", error, { }) |
| src/session/projection/SessionProjectionDriver.ts:180 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/SessionProjectionDriver.ts:176 SessionProjectionDriver.drive", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }) |
| src/session/projection/SessionProjectionDriver.ts:185 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/SessionProjectionDriver.ts:180 SessionProjectionDriver.drive", rebuildError, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }) |
| src/session/projection/SessionProjectionDriver.ts:197 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/SessionProjectionDriver.ts:191 SessionProjectionDriver.drive", error, { sessionId: entry.sessionId, turnId: entry.turnId, entryId: entry.entryId, sequence: entry.sequence }) |
| src/session/projection/SessionProjectionDriver.ts:225 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/SessionProjectionDriver.ts:218 SessionProjectionDriver.buildCell", error, { }) |
| src/session/projection/SessionProjectionDriver.ts:249 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/SessionProjectionDriver.ts:241 SessionProjectionDriver.reportError", caughtError, { sessionId: entry?.sessionId, turnId: entry?.turnId, entryId: entry?.entryId, sequence: entry?.sequence }) |
| src/session/projection/SessionProjectionRegistry.ts:98 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/SessionProjectionRegistry.ts:97 SessionProjectionRegistry.emit", caughtError, { }) |
| src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:26 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:25 JsonFileSessionProjectionCheckpointStore.load", error, { sessionId: sessionId }, { expected: isNotFoundError(error) }) |
| src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:47 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:45 JsonFileSessionProjectionCheckpointStore.save.write", error, { }) |
| src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:49 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:46 JsonFileSessionProjectionCheckpointStore.save.write", caughtError, { }) |
| src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:54 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:54 JsonFileSessionProjectionCheckpointStore.save rejection continuation", caughtError, { }) |
| src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:64 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:60 JsonFileSessionProjectionCheckpointStore.report", caughtError, { }) |
| src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:49 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:48 SessionProjectionCheckpointBinding.schedule", error, { sessionId: this.options.sessionId }) |
| src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:53 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:51 SessionProjectionCheckpointBinding.schedule", caughtError, { sessionId: this.options.sessionId }) |
| src/session/prompt/PromptSuggestionGenerator.ts:71 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/prompt/PromptSuggestionGenerator.ts:61 createPromptSuggestionGenerator", error, { sessionId: sessionId, turnId: turnId }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:124 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:122 readReplacementJournalSync", error, { }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:177 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:148 readAcceptedTurnIdsSync", error, { sessionId: sessionId }, { expected: (error as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:201 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:171 artifactMtimeMs", caughtError, { }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:231 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:200 isProcessAlive", error, {}, { expected: ["ESRCH", "EPERM"].includes((error as NodeJS.ErrnoException \| null)?.code ?? "") }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:264 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:231 recoverNodeProjectSessionReplacements", caughtError, { }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:348 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:314 recoverNodeProjectSessionReplacements", error, { }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:355 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:320 recoverNodeProjectSessionReplacements", error, { }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:384 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:348 discoverProjectChatDirs", caughtError, { }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:434 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:396 prepareNodeProjectSessionReplacement", error, { sessionId: input.sessionId }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:436 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:397 prepareNodeProjectSessionReplacement", caughtError, { sessionId: input.sessionId }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:437 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:398 prepareNodeProjectSessionReplacement", caughtError, { sessionId: input.sessionId }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:438 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:399 prepareNodeProjectSessionReplacement", caughtError, { sessionId: input.sessionId }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:471 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:432 finalizeNodeProjectSessionReplacement", error, { sessionId: input.sessionId }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:485 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:445 finalizeNodeProjectSessionReplacement", error, { sessionId: input.sessionId }) |
| src/session/replacement/NodeProjectSessionReplacementPort.ts:487 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/replacement/NodeProjectSessionReplacementPort.ts:446 finalizeNodeProjectSessionReplacement", caughtError, { sessionId: input.sessionId }) |
| src/session/resume/resumeAgentSession.ts:122 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/resume/resumeAgentSession.ts:121 resumeAgentSession", error, { sessionId: options.sessionId }) |
| src/session/resume/resumeAgentSession.ts:130 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/resume/resumeAgentSession.ts:128 resumeAgentSession", rollbackError, { sessionId: options.sessionId }) |
| src/session/search/NodeSessionSearchPort.ts:134 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/search/NodeSessionSearchPort.ts:133 collectSessionFiles", caughtError, { sessionId: options.sessionId }) |
| src/session/search/NodeSessionSearchPort.ts:158 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/search/NodeSessionSearchPort.ts:156 listJsonlFiles", caughtError, { projectKey: projectKey }) |
| src/session/search/NodeSessionSearchPort.ts:204 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/search/NodeSessionSearchPort.ts:201 searchSessionFile", caughtError, { }) |
| src/session/storage/ProjectSessionStorage.ts:414 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/ProjectSessionStorage.ts:405 createProjectSessionStorage.dispose", error, { sessionId: options.sessionId }) |
| src/session/storage/ProjectSessionStorage.ts:423 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/ProjectSessionStorage.ts:413 createProjectSessionStorage.dispose", error, { sessionId: options.sessionId }) |
| src/session/storage/SessionList.ts:32 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/SessionList.ts:31 listProjectSessions", caughtError, { }) |
| src/session/storage/SessionList.ts:72 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/SessionList.ts:70 readSessionInfo", caughtError, { sessionId: sessionId }) |
| src/session/storage/SessionList.ts:189 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/SessionList.ts:186 firstAcceptedInputText", caughtError, { }, { expected: true }) |
| src/session/storage/SessionList.ts:211 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/SessionList.ts:207 lastAcceptedInputText", caughtError, { }, { expected: true }) |
| src/session/storage/SessionList.ts:351 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/SessionList.ts:346 readLastSessionMetadata", caughtError, {}, { expected: (caughtError as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/session/storage/SessionList.ts:356 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/SessionList.ts:349 readLastSessionMetadata", caughtError, {}) |
| src/session/storage/SessionList.ts:389 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/SessionList.ts:381 parseSessionMetadataLine", caughtError, { }, { expected: true }) |
| src/session/storage/SessionList.ts:422 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/SessionList.ts:413 listAllSessions", caughtError, { }) |
| src/session/storage/SessionList.ts:433 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/SessionList.ts:423 listAllSessions", caughtError, { }) |
| src/session/storage/SessionList.ts:475 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/SessionList.ts:464 searchSessionsByTitle", caughtError, { }) |
| src/session/storage/SessionLiteReader.ts:45 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/storage/SessionLiteReader.ts:44 readSessionLite", caughtError, { }) |
| src/session/title/SessionTitleGenerator.ts:113 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/title/SessionTitleGenerator.ts:96 createNativeSessionTitleProvider", error, { sessionId, turnId }, { expected: combinedSignal.aborted && !cleanupFailed }) |
| src/session/title/SessionTitleGenerator.ts:160 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/title/SessionTitleGenerator.ts:131 normalizeLocale", caughtError, { }, { expected: true }) |
| src/session/title/SessionTitleGenerator.ts:195 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/title/SessionTitleGenerator.ts:165 parseGeneratedTitle", error, { }) |
| src/session/title/auxiliaryModelCompletion.ts:59 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/title/auxiliaryModelCompletion.ts:58 stream", error, { sessionId: input.sessionId, turnId: input.turnId, runId: execution.runId, operationId: execution.operationId, }) |
| src/session/title/auxiliaryModelCompletion.ts:72 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/title/auxiliaryModelCompletion.ts:65 settleInvocation", error, { sessionId: input.sessionId, turnId: input.turnId, runId: execution.runId, operationId: execution.operationId, }) |
| src/session/transcript/JsonlTranscriptWriter.ts:237 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/transcript/JsonlTranscriptWriter.ts:217 JsonlTranscriptWriter.close", caughtError, { }) |
| src/session/transcript/JsonlTranscriptWriter.ts:338 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/transcript/JsonlTranscriptWriter.ts:318 JsonlTranscriptWriter.enqueueWrite", error, { }) |
| src/session/transcript/JsonlTranscriptWriter.ts:345 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/transcript/JsonlTranscriptWriter.ts:326 JsonlTranscriptWriter.enqueueWrite rejection continuation", caughtError, { }) |
| src/session/transcript/TranscriptChain.ts:34 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/transcript/TranscriptChain.ts:33 buildConversationChain", error, { }) |
| src/session/transcript/TranscriptReader.ts:34 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/transcript/TranscriptReader.ts:33 readTranscript", error, { }, { expected: isNotFoundError(error) }) |
| src/session/transcript/TranscriptReader.ts:72 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/transcript/TranscriptReader.ts:70 readTranscript", error, { }) |
| src/session/worktree/findGitRoot.ts:66 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/worktree/findGitRoot.ts:65 hasGit", caughtError, {}, { expected: ["ENOENT", "ENOTDIR"].includes((caughtError as NodeJS.ErrnoException \| null)?.code ?? "") }) |
| src/session/worktree/resolveCanonicalRoot.ts:52 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/worktree/resolveCanonicalRoot.ts:51 resolveImpl", caughtError, {}, { expected: ["ENOENT", "ENOTDIR", "EISDIR"].includes((caughtError as NodeJS.ErrnoException \| null)?.code ?? "") }) |
| src/session/worktree/resolveCanonicalRoot.ts:67 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/worktree/resolveCanonicalRoot.ts:64 resolveImpl", caughtError, {}, { expected: (caughtError as NodeJS.ErrnoException \| null)?.code === "ENOENT" }) |
| src/session/worktree/resolveCanonicalRoot.ts:91 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/worktree/resolveCanonicalRoot.ts:86 resolveImpl", caughtError, {}) |
| src/session/worktree/resolveCanonicalRoot.ts:100 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/worktree/resolveCanonicalRoot.ts:94 resolveImpl", caughtError, {}) |
| src/session/worktree/resolveCanonicalRoot.ts:133 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/session/worktree/resolveCanonicalRoot.ts:126 canonicalize", caughtError, {}) |
| src/storage/legalDataStorage.ts:112 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:111 JsonlInvocationLogSink.stage", error, { sessionId: record.sessionId, turnId: record.turnId, runId: record.runId, requestId: record.requestId }) |
| src/storage/legalDataStorage.ts:117 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:115 JsonlInvocationLogSink.stage", caughtError, { sessionId: record.sessionId, turnId: record.turnId, runId: record.runId, requestId: record.requestId }) |
| src/storage/legalDataStorage.ts:131 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:128 JsonlInvocationLogSink.append", caughtError, { sessionId: record.sessionId, turnId: record.turnId, runId: record.runId, requestId: record.requestId }) |
| src/storage/legalDataStorage.ts:138 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:135 JsonlInvocationLogSink.enqueue", caughtError, { }) |
| src/storage/legalDataStorage.ts:281 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:278 ContentAddressedWorkspaceSnapshotRecorder.captureOnce", error, { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId }) |
| src/storage/legalDataStorage.ts:284 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:280 ContentAddressedWorkspaceSnapshotRecorder.captureOnce", caughtError, { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId }) |
| src/storage/legalDataStorage.ts:285 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:281 ContentAddressedWorkspaceSnapshotRecorder.captureOnce", caughtError, { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId }) |
| src/storage/legalDataStorage.ts:325 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:321 ContentAddressedWorkspaceSnapshotRecorder.writeFailureMarker", caughtError, { }) |
| src/storage/legalDataStorage.ts:327 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:322 ContentAddressedWorkspaceSnapshotRecorder.writeFailureMarker", caughtError, { }) |
| src/storage/legalDataStorage.ts:397 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:392 storeContentAddressedFile", error, { }) |
| src/storage/legalDataStorage.ts:402 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:396 storeContentAddressedFile", renameError, { }) |
| src/storage/legalDataStorage.ts:410 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:403 storeContentAddressedFile", verificationError, { }) |
| src/storage/legalDataStorage.ts:420 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:412 storeContentAddressedFile", error, { }) |
| src/storage/legalDataStorage.ts:422 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/legalDataStorage.ts:413 storeContentAddressedFile", caughtError, { }) |
| src/storage/workspaceSnapshot.ts:127 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:126 createWorkspaceSnapshotProvider.restore", caughtError, { }) |
| src/storage/workspaceSnapshot.ts:140 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:139 walkSnapshotManifests.names", caughtError, { }) |
| src/storage/workspaceSnapshot.ts:143 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:142 walkSnapshotManifests.info", caughtError, { }) |
| src/storage/workspaceSnapshot.ts:261 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:260 ContentAddressedWorkspaceSnapshotRecorder.captureOnce", error, { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId }) |
| src/storage/workspaceSnapshot.ts:264 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:262 ContentAddressedWorkspaceSnapshotRecorder.captureOnce", caughtError, { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId }) |
| src/storage/workspaceSnapshot.ts:265 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:263 ContentAddressedWorkspaceSnapshotRecorder.captureOnce", caughtError, { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId }) |
| src/storage/workspaceSnapshot.ts:266 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:264 ContentAddressedWorkspaceSnapshotRecorder.captureOnce", caughtError, { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId }) |
| src/storage/workspaceSnapshot.ts:350 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:348 ContentAddressedWorkspaceSnapshotRecorder.storeFile", error, { }) |
| src/storage/workspaceSnapshot.ts:353 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:350 ContentAddressedWorkspaceSnapshotRecorder.storeFile", caughtError, { }) |
| src/storage/workspaceSnapshot.ts:356 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:353 ContentAddressedWorkspaceSnapshotRecorder.storeFile", error, { }) |
| src/storage/workspaceSnapshot.ts:358 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:354 ContentAddressedWorkspaceSnapshotRecorder.storeFile", caughtError, { }) |
| src/storage/workspaceSnapshot.ts:374 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:370 readFailureMessage", caughtError, { }) |
| src/storage/workspaceSnapshot.ts:381 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/storage/workspaceSnapshot.ts:381 exists rejection continuation", caughtError, { }) |
| src/task/runtime/BackgroundTaskCompletionEvents.ts:50 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskCompletionEvents.ts:49 BackgroundTaskCompletionEventBus.emit", error, { }) |
| src/task/runtime/BackgroundTaskCompletionEvents.ts:54 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskCompletionEvents.ts:52 BackgroundTaskCompletionEventBus.emit", caughtError, { }) |
| src/task/runtime/BackgroundTaskRuntime.ts:301 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:300 BackgroundTaskRuntime.startTask", error, { taskId: taskId, sessionId: task.sessionId }) |
| src/task/runtime/BackgroundTaskRuntime.ts:322 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:316 BackgroundTaskRuntime.startTask", err, { taskId: taskId, sessionId: task.sessionId }) |
| src/task/runtime/BackgroundTaskRuntime.ts:338 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:334 BackgroundTaskRuntime.startTask rejection continuation", error, { taskId: taskId, sessionId: task.sessionId }) |
| src/task/runtime/BackgroundTaskRuntime.ts:368 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:360 BackgroundTaskRuntime.startTask", error, { taskId: taskId, sessionId: task.sessionId }) |
| src/task/runtime/BackgroundTaskRuntime.ts:374 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:365 BackgroundTaskRuntime.startTask", caughtError, { taskId: taskId, sessionId: task.sessionId }) |
| src/task/runtime/BackgroundTaskRuntime.ts:406 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:396 BackgroundTaskRuntime.stop", caughtError, { taskId: taskId, sessionId: task.sessionId }) |
| src/task/runtime/BackgroundTaskRuntime.ts:418 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:407 BackgroundTaskRuntime.stop", caughtError, { taskId: taskId, sessionId: task.sessionId }) |
| src/task/runtime/BackgroundTaskRuntime.ts:522 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:510 BackgroundTaskRuntime.restoreSnapshots", error, { sessionId: task.sessionId, taskId: task.taskId }) |
| src/task/runtime/BackgroundTaskRuntime.ts:530 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:518 BackgroundTaskRuntime.appendOutput", error, { }) |
| src/task/runtime/BackgroundTaskRuntime.ts:537 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:525 BackgroundTaskRuntime.settleEntry", error, { }) |
| src/task/runtime/BackgroundTaskRuntime.ts:565 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:552 BackgroundTaskRuntime.reportDiagnostic", caughtError, { }) |
| src/task/runtime/BackgroundTaskRuntime.ts:588 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/runtime/BackgroundTaskRuntime.ts:574 BackgroundTaskRuntime.notifyCompletion", caughtError, { sessionId: task.sessionId, taskId: task.taskId }) |
| src/task/storage/BackgroundTaskSnapshotStore.ts:73 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/storage/BackgroundTaskSnapshotStore.ts:72 JsonFileBackgroundTaskSnapshotStore.write", caughtError, { }) |
| src/task/storage/BackgroundTaskSnapshotStore.ts:97 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/storage/BackgroundTaskSnapshotStore.ts:96 loadSnapshotFile", error, { }, { expected: isMissingFile(error) }) |
| src/task/storage/BackgroundTaskSnapshotStore.ts:109 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/storage/BackgroundTaskSnapshotStore.ts:107 loadSnapshotFile", error, { }) |
| src/task/storage/BackgroundTaskSnapshotStore.ts:127 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/storage/BackgroundTaskSnapshotStore.ts:124 loadSnapshotFile", error, { }) |
| src/task/storage/TaskOutputStore.ts:211 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/storage/TaskOutputStore.ts:210 TaskOutputStore.writeSpill", caughtError, { taskId: this.options.taskId }) |
| src/task/storage/TaskOutputStore.ts:229 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/storage/TaskOutputStore.ts:227 TaskOutputStore.restoreFromSpill", error, { taskId: this.options.taskId }, { expected: expectedTotalBytes === 0 && isMissingFile(error) }) |
| src/task/storage/TaskOutputStore.ts:256 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/storage/TaskOutputStore.ts:253 TaskOutputStore.readDiskSlice", caughtError, { taskId: this.options.taskId }) |
| src/task/storage/TaskOutputStore.ts:270 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/task/storage/TaskOutputStore.ts:266 TaskOutputStore.readDiskSlice", caughtError, { taskId: this.options.taskId }) |
| src/workflow/runtime/WorkflowRun.ts:148 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/runtime/WorkflowRun.ts:147 WorkflowRun.start.start", error, { runId: this.options.runId }) |
| src/workflow/runtime/WorkflowRun.ts:155 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/runtime/WorkflowRun.ts:153 WorkflowRun.start", caughtError, { runId: this.options.runId }) |
| src/workflow/runtime/WorkflowRun.ts:194 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/runtime/WorkflowRun.ts:192 WorkflowRun.cancel", error, { runId: this.options.runId }) |
| src/workflow/runtime/WorkflowRun.ts:226 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/runtime/WorkflowRun.ts:223 WorkflowRun.executeLoop", error, { runId: this.options.runId }) |
| src/workflow/runtime/WorkflowRun.ts:265 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/runtime/WorkflowRun.ts:261 WorkflowRun.executeLoop", error, { runId: this.options.runId }) |
| src/workflow/runtime/WorkflowRun.ts:315 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/runtime/WorkflowRun.ts:310 WorkflowRun.append", caughtError, { runId: this.options.runId }) |
| src/workflow/runtime/WorkflowRun.ts:323 | Promise.catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/runtime/WorkflowRun.ts:318 WorkflowRun.notify", caughtError, { runId: this.options.runId }) |
| src/workflow/runtime/WorkflowRun.ts:324 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/runtime/WorkflowRun.ts:319 WorkflowRun.notify", caughtError, { runId: this.options.runId }) |
| src/workflow/storage/JsonlWorkflowEventStore.ts:49 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/storage/JsonlWorkflowEventStore.ts:48 JsonlWorkflowEventStore.create", error, { }) |
| src/workflow/storage/JsonlWorkflowEventStore.ts:85 | then rejection | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/storage/JsonlWorkflowEventStore.ts:85 JsonlWorkflowEventStore.serialize rejection continuation", caughtError, { runId: runId }) |
| src/workflow/storage/JsonlWorkflowEventStore.ts:93 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/storage/JsonlWorkflowEventStore.ts:91 JsonlWorkflowEventStore.readUnchecked", error, { runId: runId }, { expected: isMissing(error) }) |
| src/workflow/storage/JsonlWorkflowEventStore.ts:113 | catch | local diagnostic; branch behavior reviewed in A.md | logCaughtError("src/workflow/storage/JsonlWorkflowEventStore.ts:110 parseEvent", error, { }) |

## allSettled Consumers

| Location | Statement |
| --- | --- |
| src/agent/scope/AgentHandle.ts:291 | const startResults = await Promise.allSettled(disposeStart.map(async (listener) => listener(reason))); |
| src/agent/scope/AgentHandle.ts:474 | const results = await Promise.allSettled([ typeof (session as { dispose?: unknown }).dispose === "function" ? session.dispose() : Promise.resolve(), options.onDispose?.() ?? Promise.resolve(), ]); |
| src/agent/session/AgentSessionRuntimeBundle.ts:434 | const results = await Promise.allSettled([ async () => { await input.storage?.dispose(); }, async () => { if (input.ownsScope) await input.scope?.dispose(); }, async () => { if (input.ownsProjections) input.projections?.dispose(); }, ].map(dispose => dispose())); |
| src/agent/session/IndependentMemoryOperation.ts:141 | await Promise.allSettled([...admittedCalls]); |
| src/agent/session/IndependentMemoryOperation.ts:144 | await Promise.allSettled([...admittedCalls]); |
| src/agent/session/PublicModelOperation.ts:236 | await Promise.allSettled([...pending]); |
| src/agent/session/SessionMemoryModelBinding.ts:75 | const results = await Promise.allSettled(pending); |
| src/agent/sub/SubagentRuntimeComposition.ts:176 | const results = await Promise.allSettled([ childScope.dispose(), ownedParentScope?.dispose() ?? Promise.resolve(), ]); |
| src/always-on/runtime/AlwaysOnRuntime.ts:302 | await Promise.allSettled([...this.activeControlRuns.values()].map((run) => run.promise)); |

## Error Callbacks

| Location | Kind | Local Diagnostic |
| --- | --- | --- |
| src/agent/turn/TurnRunner.ts:272 | onFailure | logCaughtError("TurnRunner SessionEnd failure", error, { sessionId: options.sessionId, turnId: options.turnId, runId: options.execution?.runId, operationId: options.execution?.operationId, }) |
| src/always-on/runtime/DiscoveryScheduler.ts:182 | onError | logCaughtError("DiscoveryScheduler signal watcher error", error, { projectKey: this.deps.projectKey }, { logger: this.deps.logger }) |
| src/task/runtime/BackgroundTaskRuntime.ts:316 | onError | logCaughtError("BackgroundTaskRuntime detached shell error", err, { taskId, sessionId: task.sessionId }) |
