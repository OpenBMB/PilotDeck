# B Catch Handler Appendix

机械生成逐条源码附录；人工判读、helper等级/关联字段与例外见 B-catch-inventory.md。body 为当前 handler 精确源码（仅压缩空白），直接保留 return/rethrow/fallback/drain 分支，不能将 calls 非空自动当作全分支覆盖证明。

## src/agent/lifecycle/lifecycleUnits.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 49 catch | this.warn(error, event) | warn | sessionId, turnId, runId, unitId, stage, invocationId, path=fixed observer prefix | <code>this.warn(error, event)</code> |
| 50 catch | this.warn(error, event) | warn | sessionId, turnId, runId, unitId, stage, invocationId, path=fixed observer prefix | <code>{ this.warn(error, event); }</code> |

## src/agent/loop/AgentLoop.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 163 catch | logLoopCatch("agent-loop:run", error, "error", { runId: run.executionRunId, sessionId: input.turn.sessionId, turnId: input.turn.turnId }) | "error" | sessionId, turnId, runId | <code>{ logLoopCatch("agent-loop:run", error, "error", { runId: run.executionRunId, sessionId: input.turn.sessionId, turnId: input.turn.turnId }); if (isTerminalToolError(error)) { commits.suppressCompensation(); throw error; } if (isAgentLoopResultUnknownError(error) &#124;&#124; isModelResultUnknown(error)) { commits.suppressCompensation(); throw error; } if (error &amp;&amp; typeof error === "object" &amp;&amp; "code" in error &amp;&amp; error.code === "INVALID_SAVED_STEER_INPUT") throw error; if (!(error instanceof LoopPluginError) &amp;&amp; !input.execution?.abortSignal?.aborted) throw error; const completion = input.execution?.abortSignal?.aborted ? completeAborted(run) : completeRunStop(run, run.plugins.stop({ input: orderedInput, messages: run.state.messages, finalMessage: run.state.finalMessage }, error instanceof Error ? error.message : String(error))); while (true) { const next = await completion.next(); if (next.done) { terminal = next.value.result; return next.value; } if (next.value.type === "turn_completed") terminal = next.value.result; await run.plugins.observe(next.value); yield timeline.event(next.value); } }</code> |
| 189 catch | logLoopCatch("agent-loop:generator-cleanup", error, "error", { runId: run.executionRunId, sessionId: input.turn.sessionId, turnId: input.turn.turnId }) | "error" | sessionId, turnId, runId | <code>{ logLoopCatch("agent-loop:generator-cleanup", error, "error", { runId: run.executionRunId, sessionId: input.turn.sessionId, turnId: input.turn.turnId }); if (isTerminalToolError(error) &#124;&#124; isAgentLoopResultUnknownError(error) &#124;&#124; isModelResultUnknown(error)) commits.suppressCompensation(); throw error; }</code> |
| 200 catch | logLoopCatch("agent-loop:state", error, "warn", { runId: run.executionRunId, sessionId: input.turn.sessionId, turnId: input.turn.turnId }) | "warn" | sessionId, turnId, runId | <code>{ logLoopCatch("agent-loop:state", error, "warn", { runId: run.executionRunId, sessionId: input.turn.sessionId, turnId: input.turn.turnId }); }</code> |

## src/agent/loop/CommitLedger.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 42 catch | logLoopCatch("agent-loop:ledger-commit", error, "error") | "error" | none retained | <code>{ this.persistenceFailed = true; logLoopCatch("agent-loop:ledger-commit", error, "error"); throw error; }</code> |
| 46 catch | logLoopCatch("agent-loop:ledger-message", error, "error") | "error" | none retained | <code>{ this.persistenceFailed = true; logLoopCatch("agent-loop:ledger-message", error, "error"); throw error; }</code> |

## src/agent/loop/LoopCommitUnitRuntime.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 82 catch | logLoopCatch("agent-loop:commit-receipt", error, "error", { ...this.identity, unitId: id }) | "error" | unitId, sessionId, turnId, runId | <code>{ logLoopCatch("agent-loop:commit-receipt", error, "error", { ...this.identity, unitId: id }); this.events.emit({ ...invocation, type: "failed", durationMs: performance.now() - started, error: error instanceof Error ? error.message : String(error) }); throw error; }</code> |
| 102 catch | logLoopCatch("agent-loop:commit-unit", error, "error", { ...this.identity, unitId: id }) | "error" | unitId, sessionId, turnId, runId | <code>{ logLoopCatch("agent-loop:commit-unit", error, "error", { ...this.identity, unitId: id }); this.events.emit({ ...invocation, type: "failed", durationMs: performance.now() - startedAt, error: error instanceof Error ? error.message : String(error) }); throw error; }</code> |

## src/agent/loop/TurnFinalizer.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 81 catch | logLoopCatch("agent-loop:turn-capture", error, "warn", { sessionId, turnId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("agent-loop:turn-capture", error, "warn", { sessionId, turnId }); // 附加捕获失败不改变已确定结果；持久化与其他必需回调不在此处吞错。 }</code> |

## src/agent/loop/catchLogging.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 20 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ try { process.stderr.write("pilotdeck.loop logging failed\n"); } catch { /* Diagnostic failure must not recurse. */ } }</code> |
| 22 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ /* Diagnostic failure must not recurse. */ }</code> |
| 32 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ rawName = undefined; }</code> |
| 33 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ rawCode = undefined; }</code> |
| 53 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ return {}; }</code> |

## src/agent/loop/compaction/compactionSupport.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 59 catch | logLoopCatch("agent-loop:compaction-persist", error, "error", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId }) | "error" | sessionId, turnId, operationId | <code>{ logLoopCatch("agent-loop:compaction-persist", error, "error", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId }); if (isAgentLoopResultUnknownError(error)) throw error; throw new CompactionPersistenceError(error); }</code> |

## src/agent/loop/model/streamModelResponse.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 90 catch | logLoopCatch("agent-loop:model-stream", error, "error", { sessionId: context.sessionId, turnId: context.turnId, runId: context.runId }) | "error" | sessionId, turnId, runId | <code>{ logLoopCatch("agent-loop:model-stream", error, "error", { sessionId: context.sessionId, turnId: context.turnId, runId: context.runId }); return { type: "thrown", error, assembled: assembleAssistantMessage(assembler), executedRequest }; }</code> |

## src/agent/loop/plugins/LoopPluginRuntime.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 78 catch | logLoopCatch("agent-loop:plugin-late-dispose", error, "warn", { pluginId: entry.id }) | "warn" | pluginId | <code>{ logLoopCatch("agent-loop:plugin-late-dispose", error, "warn", { pluginId: entry.id }); }</code> |
| 99 catch | logLoopCatch("agent-loop:plugin-create", cause, "error", { pluginId: entry.id }) | "error" | pluginId | <code>{ logLoopCatch("agent-loop:plugin-create", cause, "error", { pluginId: entry.id }); throw new LoopPluginError(&#96;AgentLoop plugin ${entry.id} failed during create&#96;, { cause }); }</code> |
| 114 catch | logLoopCatch("agent-loop:plugin-order", cause, "error", { stage }) | "error" | stage | <code>{ logLoopCatch("agent-loop:plugin-order", cause, "error", { stage }); throw new LoopPluginError(String(cause), { cause }); }</code> |
| 182 catch | logLoopCatch("agent-loop:plugin-dispatch", error, "error", { ...identity(frame), stage, unitId: unit.descriptor.id }) | "error" | unitId, stage, sessionId, turnId | <code>{ logLoopCatch("agent-loop:plugin-dispatch", error, "error", { ...identity(frame), stage, unitId: unit.descriptor.id }); end(this.signal?.aborted &amp;&amp; !unit.internal ? { ...invocation, type: "cancelled", durationMs: performance.now() - startedAt } : { ...invocation, type: "failed", durationMs: performance.now() - startedAt, error: error instanceof Error ? error.message : String(error) }); for (const remaining of units.slice(units.indexOf(unit) + 1)) { this.unitEvents.emit({ ...invocation, unitId: remaining.descriptor.id, invocationId: randomUUID(), type: "skipped", durationMs: 0, reason: this.signal?.aborted ? "cancelled" : "failed" }); } if (unit.internal?.policy.failure !== "propagate" &amp;&amp; error instanceof LoopPluginError) { return this.signal?.aborted ? proceed(frame) : this.stageStop(stage, frame, error.message); } throw error; }</code> |
| 266 catch | logLoopCatch("agent-loop:plugin-execute", cause, "error", { ...identity(frame), stage, pluginId: entry.id }) | "error" | pluginId, stage, sessionId, turnId | <code>{ logLoopCatch("agent-loop:plugin-execute", cause, "error", { ...identity(frame), stage, pluginId: entry.id }); if (isAgentLoopResultUnknownError(cause) &#124;&#124; isFatalCompactionError(cause) &#124;&#124; cause instanceof LoopPersistenceError) throw cause; throw new LoopPluginError(&#96;AgentLoop plugin ${entry.id} failed at ${stage}: ${cause instanceof Error ? cause.message : String(cause)}&#96;, { cause }); }</code> |
| 279 catch | logLoopCatch("agent-loop:plugin-generator-cleanup", error, "warn", { pluginId: entry.id, stage }) | "warn" | pluginId, stage | <code>{ logLoopCatch("agent-loop:plugin-generator-cleanup", error, "warn", { pluginId: entry.id, stage }); RuntimeObservation.current()?.record("diagnostic", "plugin.cleanup-incomplete", { pluginId: entry.id, error: error instanceof Error ? error.message : String(error), drained: false }); }</code> |
| 337 catch | logLoopCatch("agent-loop:plugin-commit-message", cause, "error", { ...identity(frame), stage }) | "error" | stage, sessionId, turnId | <code>{ logLoopCatch("agent-loop:plugin-commit-message", cause, "error", { ...identity(frame), stage }); if (isAgentLoopResultUnknownError(cause)) throw cause; throw new LoopPersistenceError(cause instanceof Error ? cause.message : String(cause), { cause }); }</code> |
| 362 catch | logLoopCatch("agent-loop:plugin-commit-compaction", cause, "error", { ...identity(frame), stage }) | "error" | stage, sessionId, turnId | <code>{ logLoopCatch("agent-loop:plugin-commit-compaction", cause, "error", { ...identity(frame), stage }); if (isAgentLoopResultUnknownError(cause)) throw cause; throw new LoopPersistenceError(cause instanceof Error ? cause.message : String(cause), { cause }); }</code> |
| 406 catch | logLoopCatch("agent-loop:plugin-observe", error, this.signal?.aborted ? "debug" : "warn", { pluginId: entry.id }) | this.signal?.aborted ? "debug" : "warn" | pluginId | <code>{ logLoopCatch("agent-loop:plugin-observe", error, this.signal?.aborted ? "debug" : "warn", { pluginId: entry.id }); }</code> |
| 415 catch | logLoopCatch("agent-loop:plugin-finish", error, "warn", { pluginId: entry.id }) | "warn" | pluginId | <code>{ logLoopCatch("agent-loop:plugin-finish", error, "warn", { pluginId: entry.id }); }</code> |
| 431 catch | logLoopCatch("agent-loop:plugin-dispose", error, "warn", { pluginId: entry.id }) | "warn" | pluginId | <code>{ logLoopCatch("agent-loop:plugin-dispose", error, "warn", { pluginId: entry.id }); }</code> |
| 451 catch | logLoopCatch("agent-loop:plugin-pair-validation", cause, "error") | "error" | none retained | <code>{ logLoopCatch("agent-loop:plugin-pair-validation", cause, "error"); throw new LoopPluginError(cause instanceof Error ? cause.message : String(cause)); }</code> |
| 459 catch | logLoopCatch("agent-loop:plugin-cancelled-promise", error, "debug") | "debug" | none retained | <code>logLoopCatch("agent-loop:plugin-cancelled-promise", error, "debug")</code> |

## src/agent/loop/plugins/builtin/compactionPolicy.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 68 catch | logAutoCompactFailure("pre-routing", input.turn, error) | warn | sessionId, turnId, stage | <code>{ logAutoCompactFailure("pre-routing", input.turn, error); if (isFatalCompactionError(error) &#124;&#124; isModelDeadlineError(error) &#124;&#124; isAgentLoopResultUnknownError(error)) throw error; // Auto-compaction must never block the model call — proceed with // the original messages if evaluation or summarization fails. }</code> |
| 152 catch | logAutoCompactFailure("post-routing", input.turn, error) | warn | sessionId, turnId, stage | <code>{ logAutoCompactFailure("post-routing", input.turn, error); if (isFatalCompactionError(error) &#124;&#124; isModelDeadlineError(error) &#124;&#124; isAgentLoopResultUnknownError(error)) throw error; // Post-routing compaction must never block the model call. }</code> |

## src/agent/loop/plugins/loader.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 24 catch | logLoopCatch("agent-loop:plugin-manifest-read", error, "debug", { path: resolve(candidate.path, "plugin.json") }) | "debug" | path | <code>{ logLoopCatch("agent-loop:plugin-manifest-read", error, "debug", { path: resolve(candidate.path, "plugin.json") }); continue; }</code> |

## src/agent/loop/recovery/ModelRecoveryContext.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 67 catch | logLoopCatch("agent-loop:context-recovery-probe", error, "info", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }) | "info" | sessionId, turnId | <code>{ logLoopCatch("agent-loop:context-recovery-probe", error, "info", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }); // 恢复探测失败沿用不可恢复分支；压缩持久化失败不在这里处理。 return undefined; }</code> |

## src/agent/loop/recovery/modelErrorRecovery.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 193 catch | logAutoCompactFailure("model-error-recovery", input.turn, error) | warn | sessionId, turnId, stage | <code>{ logAutoCompactFailure("model-error-recovery", input.turn, error); if (isFatalCompactionError(error)) throw error; messages = truncateHeadKeepRatio(messages, 0.5); env.modelState.clearCalibration(); }</code> |

## src/agent/loop/tools/applyToolResultMessages.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 44 catch | logLoopCatch("agent-loop:tool-result-apply", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("agent-loop:tool-result-apply", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }); if (isAgentLoopResultUnknownError(error)) throw error; // 结果体积处理失败时仍保留调用与结果配对；工具已执行，不能因此丢弃其结果。 }</code> |

## src/agent/loop/tools/toolBatchStages.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 55 catch | logLoopCatch("agent-loop:tool-batch", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("agent-loop:tool-batch", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }); if (isTerminalToolError(error) &#124;&#124; isAgentLoopResultUnknownError(error)) throw error; results = toolCalls.map((call) =&gt; createMissingToolResult( call, dependencies.now, error instanceof Error ? error.message : String(error), { cwd: dependencies.config.cwd, permissionMode: dependencies.config.permissionMode }, ), ); }</code> |
| 96 catch | logLoopCatch("agent-loop:before-tool-commit", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("agent-loop:before-tool-commit", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }); if (!(error instanceof LoopPluginError)) throw error; // 工具已执行；策略异常必须先保存原始结果，不能留下悬空的 tool_call。 frame.results = toolBatch.results; beforeCommit = recovery.stop(frame, error.message); }</code> |

## src/agent/loop/tools/toolExecution.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 44 then | logLoopCatch("agent-loop:tool-execution-rejected", err, rejectionLogLevel(input), { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId, }) | rejectionLogLevel(input) | sessionId, turnId, runId | <code>{ logLoopCatch("agent-loop:tool-execution-rejected", err, rejectionLogLevel(input), { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId, }); error = err; }</code> |
| 76 catch | logLoopCatch("agent-loop:tool-execution", failure, "warn", { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId }) | "warn" | sessionId, turnId, runId | <code>{ logLoopCatch("agent-loop:tool-execution", failure, "warn", { sessionId: input.sessionId, turnId: input.turnId, runId: input.runId }); if (isAgentLoopResultUnknownError(failure)) throw failure; RuntimeObservation.current()?.record("diagnostic", "tool.result-observer.failed", { error: failure instanceof Error ? failure.message : String(failure), }); }</code> |
| 111 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ // Diagnostic selection must not change the execution result. return "warn"; }</code> |

## src/agent/modules/capability/hostToolPort.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 201 catch | logLoopCatch("host-tool:batch-transport", error, transportCatchLogLevel(error, execution.abortSignal), execution) | transportCatchLogLevel(error, execution.abortSignal) | sessionId, turnId, runId, operationId? | <code>{ logLoopCatch("host-tool:batch-transport", error, transportCatchLogLevel(error, execution.abortSignal), execution); if (isUnknownCapabilityError(error)) throw unknownCapabilityError(error); if (moduleCallWasAborted(error) &#124;&#124; execution.abortSignal?.aborted) { options.onAbort?.("tool_cancelled"); throw new Error("Tool execution cancelled."); } return calls.map((call) =&gt; transportFailureResult(call, error)); }</code> |
| 256 catch | logLoopCatch("host-tool:transport", error, transportCatchLogLevel(error, execution.abortSignal), execution) | transportCatchLogLevel(error, execution.abortSignal) | sessionId, turnId, runId, operationId? | <code>{ logLoopCatch("host-tool:transport", error, transportCatchLogLevel(error, execution.abortSignal), execution); if (isUnknownCapabilityError(error)) throw unknownCapabilityError(error); if (moduleCallWasAborted(error) &#124;&#124; execution.abortSignal?.aborted) { options.onAbort?.("tool_cancelled"); throw new Error("Tool execution cancelled."); } return transportFailureResult(call, error); }</code> |
| 424 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ // Diagnostic classification must not interrupt the original error handling. return "warn"; }</code> |

## src/agent/modules/events/hostAgentEventBridge.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 37 catch | logLoopCatch("host-agent-event:delivery", error, "warn", binding) | "warn" | runId, operationId | <code>{ logLoopCatch("host-agent-event:delivery", error, "warn", binding); }</code> |

## src/agent/modules/interaction/durableElicitationChannel.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 51 catch | logLoopCatch("elicitation:ask-user", error, "warn", { sessionId, turnId, operationId }) | "warn" | sessionId, turnId, operationId | <code>{ logLoopCatch("elicitation:ask-user", error, "warn", { sessionId, turnId, operationId }); await Promise.resolve(recorder.recordQuestionFailed(sessionId, turnId, { operationId, error: error instanceof Error ? error.message : String(error), })).catch((receiptError) =&gt; { logLoopCatch("elicitation:failure-receipt", receiptError, "warn", { sessionId, turnId, operationId }); }); throw error; }</code> |
| 53 catch | logLoopCatch("elicitation:failure-receipt", receiptError, "warn", { sessionId, turnId, operationId }) | "warn" | sessionId, turnId, operationId | <code>{ logLoopCatch("elicitation:failure-receipt", receiptError, "warn", { sessionId, turnId, operationId }); }</code> |

## src/agent/modules/steer/HostSteerCommit.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 30 catch | logLoopCatch("host-steer:commit", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("host-steer:commit", error, "warn"); if (error instanceof CommitResultUnknownError) this.unknown.add(itemId); throw error; }</code> |

## src/agent/runtime/context/ContextStore.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 138 catch | logLoopCatch("context-store:apply", error, "warn", { operationId: attribution.operationId }) | "warn" | operationId | <code>{ logLoopCatch("context-store:apply", error, "warn", { operationId: attribution.operationId }); this.observation?.record("diagnostic", "operation.rejected", { attribution, expectedRevision, error: error instanceof Error ? error.message : String(error) }); throw error; }</code> |

## src/agent/runtime/context/loopContext.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 80 catch | logLoopCatch("loop-context:append", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("loop-context:append", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }); if (receipt &amp;&amp; store) failedProjections.set(input, { receipt, operation: { type: "append", messages: pending?.messages ?? structuredClone(messages), commitReceiptId: receipt.receiptId }, actor, revision: store.snapshot().revision }); if (receipt) RuntimeObservation.current()?.record("diagnostic", "committed_projection_failed", { receipt, targetRevision: store ? store.snapshot().revision + 1 : undefined, operation: { type: "append", messages } }); throw error; }</code> |
| 141 catch | logLoopCatch("loop-context:steer", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("loop-context:steer", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId }); rememberUnknownError(input, error); release?.(); throw error; }</code> |
| 168 catch | logLoopCatch("loop-context:compact", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId }) | "warn" | sessionId, turnId, operationId | <code>{ logLoopCatch("loop-context:compact", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId }); rememberUnknownError(input, error); if (receipt &amp;&amp; receipt.confirmation !== "unknown") failedProjections.set(input, { receipt, operation: { ...operation, commitReceiptId: receipt.receiptId }, actor, revision: revision! }); if (receipt &amp;&amp; receipt.confirmation !== "unknown") RuntimeObservation.current()?.record("diagnostic", "committed_projection_failed", { receipt, targetRevision: revision! + 1, operation }); throw error; }</code> |
| 199 catch | logLoopCatch("loop-context:persist-message", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId }) | "warn" | sessionId, turnId, operationId | <code>{ logLoopCatch("loop-context:persist-message", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId }); rememberUnknownError(input, error); release?.(); throw error; }</code> |
| 230 catch | logLoopCatch("loop-context:project-message", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId }) | "warn" | sessionId, turnId, operationId | <code>{ logLoopCatch("loop-context:project-message", error, "warn", { sessionId: input.turn.sessionId, turnId: input.turn.turnId, operationId }); rememberUnknownError(input, error); if (receipt &amp;&amp; receipt.confirmation !== "unknown") failedProjections.set(input, { receipt, operation: { ...operation, commitReceiptId: receipt.receiptId }, actor, revision: revision! }); if (receipt &amp;&amp; receipt.confirmation !== "unknown") RuntimeObservation.current()?.record("diagnostic", "committed_projection_failed", { receipt, operation, targetRevision: revision! + 1 }); throw error; }</code> |

## src/agent/runtime/modelContextWindow.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 26 catch | logLoopCatch("agent-model:context-window-probe", error, "debug") | "debug" | none retained | <code>{ logLoopCatch("agent-model:context-window-probe", error, "debug"); return undefined; }</code> |

## src/agent/runtime/observation/EntityTracking.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 65 catch | reportEntitySinkFailure("emit", error) | warn | none retained | <code>{ this.reasons.add("downstream_failed"); reportEntitySinkFailure("emit", error); }</code> |
| 74 catch | reportEntitySinkFailure("flush", error) | warn | none retained | <code>{ this.reasons.add("downstream_failed"); reportEntitySinkFailure("flush", error); }</code> |
| 104 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ /* stderr is unavailable; do not recurse. */ }</code> |

## src/agent/runtime/observation/RuntimeObservation.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 113 catch | reportObservationFailure("record", error) | warn | none retained | <code>{ this.producer.lostRecords++; reportObservationFailure("record", error); }</code> |
| 133 catch | reportObservationFailure("accept", error) | warn | none retained | <code>{ this.producer.lostRecords++; reportObservationFailure("accept", error); }</code> |
| 170 catch | reportObservationFailure("flush", error) | warn | none retained | <code>{ this.producer.lostRecords++; reportObservationFailure("flush", error); }</code> |
| 185 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ /* stderr is unavailable; never recurse through the logger. */ }</code> |

## src/agent/scope/AgentFactoryProvider.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 59 catch | logLoopCatch("agent-factory:create", error, "error", { agentId }) | "error" | none retained | <code>{ logLoopCatch("agent-factory:create", error, "error", { agentId }); return rollbackHandle(handle, error, &#96;create agent ${agentId}&#96;); }</code> |
| 82 then | logLoopCatch("agent-factory:previous-dispose", error, "warn", { agentId }) | "warn" | none retained | <code>{ logLoopCatch("agent-factory:previous-dispose", error, "warn", { agentId }); this.ownedHandles.delete(previous); }</code> |
| 91 catch | logLoopCatch("agent-factory:replace", error, "error", { agentId }) | "error" | none retained | <code>{ logLoopCatch("agent-factory:replace", error, "error", { agentId }); return rollbackHandle(handle, error, &#96;replace agent ${agentId}&#96;); }</code> |
| 121 then | logLoopCatch("agent-factory:transaction", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("agent-factory:transaction", error, "warn"); return this.transactions.delete(transaction); }</code> |
| 172 catch | logLoopCatch("agent-factory:rollback", rollbackError, "warn", { action }) | "warn" | none retained | <code>{ logLoopCatch("agent-factory:rollback", rollbackError, "warn", { action }); throw new AggregateError( [cause, rollbackError], &#96;Failed to roll back unpublished resources while attempting to ${action}.&#96;, ); }</code> |

## src/agent/scope/AgentRuntimeScope.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 195 catch | logLoopCatch("agent-runtime-scope:create-child", error, "error", { scope: options.name }) | "error" | none retained | <code>{ logLoopCatch("agent-runtime-scope:create-child", error, "error", { scope: options.name }); for (const lease of leases.reverse()) lease.release(); void child.dispose().catch((cleanupError) =&gt; { logLoopCatch("agent-runtime-scope:child-dispose", cleanupError, "warn", { scope: options.name }); }); throw error; }</code> |
| 198 catch | logLoopCatch("agent-runtime-scope:child-dispose", cleanupError, "warn", { scope: options.name }) | "warn" | none retained | <code>{ logLoopCatch("agent-runtime-scope:child-dispose", cleanupError, "warn", { scope: options.name }); }</code> |
| 226 catch | logLoopCatch("agent-runtime-scope:live-events-dispose", error, "warn") | "warn" | none retained | <code>{ errors.push(error); logLoopCatch("agent-runtime-scope:live-events-dispose", error, "warn"); }</code> |
| 242 catch | logLoopCatch("agent-runtime-scope:registry-dispose", error, "warn") | "warn" | none retained | <code>{ errors.push(error); logLoopCatch("agent-runtime-scope:registry-dispose", error, "warn"); }</code> |

## src/agent/scope/AgentScopeLiveEventBus.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 106 catch | group.owner.reportSubscriberError(error, event) | warn | none retained | <code>{ group.owner.reportSubscriberError(error, event); }</code> |
| 109 catch | group.owner.reportSubscriberError(error, event) | warn | none retained | <code>{ group.owner.reportSubscriberError(error, event); }</code> |
| 174 catch | logLoopCatch("agent-live-events:error-callback", failure, "warn") | "warn" | none retained | <code>{ logLoopCatch("agent-live-events:error-callback", failure, "warn"); // Observability must not turn a failed subscriber into a failed event bus. }</code> |

## src/agent/session/SteerMailbox.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 187 then | logCaughtError("agent.session.steer_mailbox.mutation_tail", error, { turnId: this.turnId }, { expected: false }) | warn | turnId | <code>{ logCaughtError("agent.session.steer_mailbox.mutation_tail", error, { turnId: this.turnId }, { expected: false }); return undefined; }</code> |

## src/agent/status/agentLoopStatus.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 447 catch | logLoopCatch("agent-status:abort-reason-stringify", error, "debug") | "debug" | none retained | <code>{ logLoopCatch("agent-status:abort-reason-stringify", error, "debug"); return String(reason); }</code> |

## src/agent/stream/eventPump.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 20 then | logLoopCatch("agent-event-pump:compaction", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("agent-event-pump:compaction", error, "warn"); return { ok: false as const, error }; }</code> |

## src/agent/sub/OneShotSubagentPort.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 252 catch | logLoopCatch("one-shot-subagent:run", error, "error", { sessionId: options.sessionId, turnId: options.turnId, subagentId, }) | "error" | sessionId, turnId | <code>{ logLoopCatch("one-shot-subagent:run", error, "error", { sessionId: options.sessionId, turnId: options.turnId, subagentId, }); const timedOut = abort.timedOut(); const aborted = Boolean(abortSignal?.aborted &amp;&amp; !timedOut); let failure: unknown = timedOut ? new Error(&#96;Subagent timed out after ${effectiveTimeoutMs}ms.&#96;) : error; try { await disposeSidechain(); } catch (disposeError) { logLoopCatch("one-shot-subagent:sidechain-dispose", disposeError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }); failure = new AggregateError( [failure, disposeError], "Subagent failed and its sidechain storage could not be disposed.", ); } // Storage or parent-start failures have no durable started fact, so // they must not leave behind an unmatched terminal record. if (startedRecorded &amp;&amp; !completionAttempted) { completionAttempted = true; try { await transcript?.recordSubagentCompleted?.({ sessionId: options.sessionId, turnId: options.turnId, subagentId, subagentType: definition.id, summary: failure instanceof Error ? failure.message : String(failure), turns: 0, durationMs: 0, errored: true, }); } catch (completionError) { logLoopCatch("one-shot-subagent:completion-record", completionError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }); failure = new AggregateError( [failure, completionError], "Subagent failed and its parent completion could not be recorded.", ); } } if (lifecycleStarted &amp;&amp; !lifecycleStopped) { try { await dispatchSubagentLifecycle(options, abortSignal, "SubagentStop", { subagentId, subagentType: definition.id, success: false, }); lifecycleStopped = true; } catch (lifecycleError) { logLoopCatch("one-shot-subagent:stop-lifecycle", lifecycleError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }); failure = new AggregateError( [failure, lifecycleError], "Subagent failed and its stop lifecycle hook could not be dispatched.", ); } } if (startedEventEmitted &amp;&amp; !completedEventEmitted) { try { options.dependencies.eventEmitter?.({ type: "subagent_completed", sessionId: options.sessionId, turnId: options.turnId, subagentId, subagentType: definition.id, success: false, aborted, durationMs: 0, }); completedEventEmitted = true; } catch (eventError) { logLoopCatch("one-shot-subagent:completion-event", eventError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }); failure = new AggregateError( [failure, eventError], "Subagent failed and its completion event could not be emitted.", ); } } if (observerDefinition) { try { await launchObserverSubagent({ options, api, definitions, observedDefinition: definition, observerDefinition, observedSubagentId: subagentId, activity: observerActivity, directive, observerMessage: definition.observerMessage, timeoutMs, outcome: { success: false, error: failure instanceof Error ? failure.message : String(failure), }, }); } catch (observerError) { logLoopCatch("one-shot-subagent:observer", observerError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }); failure = new AggregateError( [failure, observerError], "Subagent failed and its observer could not be launched.", ); } } throw failure; }</code> |
| 265 catch | logLoopCatch("one-shot-subagent:sidechain-dispose", disposeError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("one-shot-subagent:sidechain-dispose", disposeError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }); failure = new AggregateError( [failure, disposeError], "Subagent failed and its sidechain storage could not be disposed.", ); }</code> |
| 287 catch | logLoopCatch("one-shot-subagent:completion-record", completionError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("one-shot-subagent:completion-record", completionError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }); failure = new AggregateError( [failure, completionError], "Subagent failed and its parent completion could not be recorded.", ); }</code> |
| 303 catch | logLoopCatch("one-shot-subagent:stop-lifecycle", lifecycleError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("one-shot-subagent:stop-lifecycle", lifecycleError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }); failure = new AggregateError( [failure, lifecycleError], "Subagent failed and its stop lifecycle hook could not be dispatched.", ); }</code> |
| 324 catch | logLoopCatch("one-shot-subagent:completion-event", eventError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("one-shot-subagent:completion-event", eventError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }); failure = new AggregateError( [failure, eventError], "Subagent failed and its completion event could not be emitted.", ); }</code> |
| 350 catch | logLoopCatch("one-shot-subagent:observer", observerError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("one-shot-subagent:observer", observerError, "warn", { sessionId: options.sessionId, turnId: options.turnId, subagentId }); failure = new AggregateError( [failure, observerError], "Subagent failed and its observer could not be launched.", ); }</code> |
| 437 catch | logLoopCatch("one-shot-subagent:observer-run", error, "warn", { sessionId: input.options.sessionId, turnId: input.options.turnId, subagentId: observerSubagentId, }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("one-shot-subagent:observer-run", error, "warn", { sessionId: input.options.sessionId, turnId: input.options.turnId, subagentId: observerSubagentId, }); input.options.dependencies.eventEmitter?.({ type: "observer_report", sessionId: input.options.sessionId, turnId: input.options.turnId, observedSubagentId: input.observedSubagentId, observedSubagentType: input.observedDefinition.id, observerSubagentId, observerSubagentType: observerDefinition.id, success: false, error: error instanceof Error ? error.message : String(error), durationMs: (input.options.dependencies.now?.() ?? new Date()).getTime() - startedAt, }); throw error; }</code> |

## src/agent/sub/SubagentContinuationManager.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 268 catch | logLoopCatch("continuable-subagent:admission", error, "warn", { sessionId: request.parent.sessionId }) | "warn" | sessionId | <code>{ logLoopCatch("continuable-subagent:admission", error, "warn", { sessionId: request.parent.sessionId }); if (handle) { const activation = this.activations.get(childSessionId); if (activation?.handle === handle) { await this.rollbackActivation(activation, error); } else { await rollbackHandle(handle, error); } } throw error; }</code> |
| 391 catch | logLoopCatch("continuable-subagent:dispose", error, "warn", { sessionId: activation.childSessionId }) | "warn" | sessionId | <code>{ logLoopCatch("continuable-subagent:dispose", error, "warn", { sessionId: activation.childSessionId }); disposalError = error; errors.push(error); terminal = terminalFor(activation.handle, disposalError); }</code> |
| 488 catch | logLoopCatch("continuable-subagent:settled-dispose", error, "warn", { sessionId: activation.parent.sessionId, childSessionId: activation.childSessionId, }) | "warn" | sessionId | <code>{ logLoopCatch("continuable-subagent:settled-dispose", error, "warn", { sessionId: activation.parent.sessionId, childSessionId: activation.childSessionId, }); return undefined; }</code> |
| 509 catch | logLoopCatch("continuable-subagent:activation-rollback", rollbackError, "warn", { sessionId: activation.childSessionId }) | "warn" | sessionId | <code>{ logLoopCatch("continuable-subagent:activation-rollback", rollbackError, "warn", { sessionId: activation.childSessionId }); throw new AggregateError( [cause, rollbackError], "Failed to roll back a continuable subagent before admission.", ); }</code> |
| 534 catch | logLoopCatch("continuable-subagent:settlement-followup", error, "warn", { sessionId: parent.sessionId, childSessionId: activation.childSessionId, }) | "warn" | sessionId | <code>{ logLoopCatch("continuable-subagent:settlement-followup", error, "warn", { sessionId: parent.sessionId, childSessionId: activation.childSessionId, }); return undefined; }</code> |
| 554 catch | logLoopCatch("continuable-subagent:inspect", error, "warn", { sessionId: childSessionId }) | "warn" | sessionId | <code>{ logLoopCatch("continuable-subagent:inspect", error, "warn", { sessionId: childSessionId }); throwIfAborted(request.abortSignal, "continuable subagent cold resume"); throw new Error(&#96;Continuable subagent is not resumable: ${childSessionId}&#96;, { cause: error }); }</code> |
| 570 catch | logLoopCatch("continuable-subagent:descriptor", error, "warn", { sessionId: childSessionId }) | "warn" | sessionId | <code>{ logLoopCatch("continuable-subagent:descriptor", error, "warn", { sessionId: childSessionId }); throw new Error(&#96;Continuable subagent has invalid durable state: ${childSessionId}&#96;, { cause: error }); }</code> |
| 611 catch | logLoopCatch("continuable-subagent:resume", error, "warn", { sessionId: childSessionId }) | "warn" | sessionId | <code>{ logLoopCatch("continuable-subagent:resume", error, "warn", { sessionId: childSessionId }); if (handle) { const activation = this.activations.get(childSessionId); if (activation?.handle === handle) { await this.rollbackActivation(activation, error); } else { await rollbackHandle(handle, error); } } throw error; }</code> |
| 690 then | logLoopCatch("continuable-subagent:transaction", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("continuable-subagent:transaction", error, "warn"); return this.transactions.delete(transaction); }</code> |
| 716 then | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>operation</code> |
| 717 then | logLoopCatch("continuable-subagent:operation-tail", error, "warn", { sessionId: childSessionId }) | "warn" | sessionId | <code>{ logLoopCatch("continuable-subagent:operation-tail", error, "warn", { sessionId: childSessionId }); return undefined; }</code> |
| 732 catch | logLoopCatch("continuable-subagent:rollback", rollbackError, "warn", { childSessionId: handle.sessionId }) | "warn" | none retained | <code>{ logLoopCatch("continuable-subagent:rollback", rollbackError, "warn", { childSessionId: handle.sessionId }); throw new AggregateError( [cause, rollbackError], "Failed to roll back a continuable subagent before admission.", ); }</code> |
| 785 catch | logLoopCatch("continuable-subagent:render-error", failure, "debug") | "debug" | none retained | <code>{ logLoopCatch("continuable-subagent:render-error", failure, "debug"); return "unrenderable disposal error"; }</code> |

## src/agent/sub/SubagentProviderRegistry.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 218 catch | logLoopCatch("subagent-provider:run", error, "error", { provider: name }) | "error" | none retained | <code>{ logLoopCatch("subagent-provider:run", error, "error", { provider: name }); release(); throw error; }</code> |
| 296 catch | logLoopCatch("subagent-provider:lifecycle-observer", error, "warn", { provider: event.name, generation: event.generation, }) | "warn" | none retained | <code>{ // Lifecycle observers cannot change provider ownership or teardown. logLoopCatch("subagent-provider:lifecycle-observer", error, "warn", { provider: event.name, generation: event.generation, }); }</code> |

## src/agent/sub/SubagentSessionHost.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 227 catch | logLoopCatch("subagent-session-host:configured-dispose", error, "warn", { sessionId: input.childSessionId }) | "warn" | sessionId | <code>{ errors.push(error); logLoopCatch("subagent-session-host:configured-dispose", error, "warn", { sessionId: input.childSessionId }); }</code> |
| 233 catch | logLoopCatch("subagent-session-host:composition-dispose", error, "warn", { sessionId: input.childSessionId }) | "warn" | sessionId | <code>{ errors.push(error); logLoopCatch("subagent-session-host:composition-dispose", error, "warn", { sessionId: input.childSessionId }); }</code> |
| 246 catch | logLoopCatch("subagent-session-host:create", error, "warn", { sessionId: input.childSessionId }) | "warn" | sessionId | <code>{ logLoopCatch("subagent-session-host:create", error, "warn", { sessionId: input.childSessionId }); if (handle) { await handle.dispose("continuable_subagent_host_rollback").catch((cleanupError) =&gt; { logLoopCatch("subagent-session-host:handle-rollback", cleanupError, "warn", { sessionId: input.childSessionId }); this.options.onCleanupError?.(cleanupError); }); } try { await composition.dispose(); } catch (cleanupError) { logLoopCatch("subagent-session-host:composition-rollback", cleanupError, "warn", { sessionId: input.childSessionId }); this.options.onCleanupError?.(cleanupError); } try { await storage.dispose(); } catch (cleanupError) { logLoopCatch("subagent-session-host:storage-rollback", cleanupError, "warn", { sessionId: input.childSessionId }); this.options.onCleanupError?.(cleanupError); } throw error; }</code> |
| 249 catch | logLoopCatch("subagent-session-host:handle-rollback", cleanupError, "warn", { sessionId: input.childSessionId }) | "warn" | sessionId | <code>{ logLoopCatch("subagent-session-host:handle-rollback", cleanupError, "warn", { sessionId: input.childSessionId }); this.options.onCleanupError?.(cleanupError); }</code> |
| 256 catch | logLoopCatch("subagent-session-host:composition-rollback", cleanupError, "warn", { sessionId: input.childSessionId }) | "warn" | sessionId | <code>{ logLoopCatch("subagent-session-host:composition-rollback", cleanupError, "warn", { sessionId: input.childSessionId }); this.options.onCleanupError?.(cleanupError); }</code> |
| 262 catch | logLoopCatch("subagent-session-host:storage-rollback", cleanupError, "warn", { sessionId: input.childSessionId }) | "warn" | sessionId | <code>{ logLoopCatch("subagent-session-host:storage-rollback", cleanupError, "warn", { sessionId: input.childSessionId }); this.options.onCleanupError?.(cleanupError); }</code> |

## src/agent/turn/HostTurnUnitRuntime.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 71 catch | logLoopCatch("host-turn:unit", error, "warn", invocation) | "warn" | sessionId, turnId, runId, unitId, stage, invocationId | <code>{ logLoopCatch("host-turn:unit", error, "warn", invocation); this.events.emit({ ...invocation, type: "failed", durationMs: performance.now() - startedAt, error: error instanceof Error ? error.message : String(error) }); try { if (!unit.onFailure) throw error; unit.onFailure(error); } catch (unhandled) { logLoopCatch("host-turn:unit-failure-handler", unhandled, "warn", invocation); for (const remaining of units.slice(index + 1)) { this.events.emit({ ...invocation, unitId: remaining.descriptor.id, invocationId: randomUUID(), type: "skipped", durationMs: 0, reason: "failed" }); } throw unhandled; } }</code> |
| 78 catch | logLoopCatch("host-turn:unit-failure-handler", unhandled, "warn", invocation) | "warn" | sessionId, turnId, runId, unitId, stage, invocationId | <code>{ logLoopCatch("host-turn:unit-failure-handler", unhandled, "warn", invocation); for (const remaining of units.slice(index + 1)) { this.events.emit({ ...invocation, unitId: remaining.descriptor.id, invocationId: randomUUID(), type: "skipped", durationMs: 0, reason: "failed" }); } throw unhandled; }</code> |

## src/agent/turn/TurnSteerDelivery.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 48 catch | logLoopCatch("turn-steer:commit", error, "warn", { sessionId, turnId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("turn-steer:commit", error, "warn", { sessionId, turnId }); if (error instanceof CommitResultUnknownError) this.unknown.set(itemId, error); throw error; }</code> |
| 93 catch | logLoopCatch("turn-steer:close", error, "warn", { sessionId: this.sessionId, turnId: this.turnId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("turn-steer:close", error, "warn", { sessionId: this.sessionId, turnId: this.turnId }); this.closure = undefined; throw error; }</code> |

## src/context/DefaultContextRuntime.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 383 catch | logCaughtError("context.instruction_discovery", error, { sessionId: input.sessionId, turnId: input.turnId }, { expected: false }) | warn | sessionId, turnId | <code>{ logCaughtError("context.instruction_discovery", error, { sessionId: input.sessionId, turnId: input.turnId }, { expected: false }); diagnostics.push({ code: "instruction_discovery_failed", severity: "warning", message: "Failed to discover PILOTDECK.md instruction files.", }); }</code> |
| 455 catch | logCaughtError("context.tool_result_budget", error, { sessionId: input.sessionId, turnId: input.turnId }, { expected: false }) | warn | sessionId, turnId | <code>{ logCaughtError("context.tool_result_budget", error, { sessionId: input.sessionId, turnId: input.turnId }, { expected: false }); diagnostics.push({ code: "tool_result_persistence_failed", severity: "error", message: &#96;Failed to persist large tool result: ${error instanceof Error ? error.message : String(error)}&#96;, }); }</code> |
| 496 catch | logCaughtError("context.memory_capture", error, { sessionId: input.sessionId, turnId: input.turnId }, { expected: false }) | warn | sessionId, turnId | <code>{ // Memory capture must never break the agent turn — provider already // swallows in EdgeClawMemoryProvider, this catch is belt-and-suspenders. logCaughtError("context.memory_capture", error, { sessionId: input.sessionId, turnId: input.turnId }, { expected: false }); }</code> |
| 687 catch | logCaughtError("context.auto_compact.log", error, { stage }, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.auto_compact.log", error, { stage }, { expected: true }); }</code> |

## src/context/attachments/AttachmentResolver.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 134 catch | logCaughtError("context.attachment.file_stat", error, { path: absolute }, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.attachment.file_stat", error, { path: absolute }, { expected: true }); return { blocks: [], diagnostics: [ { code: "attachment_missing", severity: "warning", message: &#96;Attachment not found: ${absolute} (${error instanceof Error ? error.message : String(error)}).&#96;, }, ], }; }</code> |
| 192 catch | logCaughtError("context.attachment.image_stat", error, { path: absolute }, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.attachment.image_stat", error, { path: absolute }, { expected: true }); return { blocks: [], diagnostics: [ { code: "attachment_missing", severity: "warning", message: &#96;Image attachment not found: ${absolute} (${error instanceof Error ? error.message : String(error)}).&#96;, }, ], }; }</code> |
| 295 catch | logCaughtError("context.attachment.pdf_stat", error, { path: absolute }, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.attachment.pdf_stat", error, { path: absolute }, { expected: true }); return { blocks: [], diagnostics: [ { code: "attachment_missing", severity: "warning", message: &#96;PDF attachment not found: ${absolute} (${error instanceof Error ? error.message : String(error)}).&#96;, }, ], }; }</code> |
| 358 catch | logCaughtError("context.attachment.image_validate", error, {}, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.attachment.image_validate", error, {}, { expected: true }); try { const sharpModule = await import("sharp"); const sharp = sharpModule.default; const repaired = await sharp(buffer).rotate().jpeg({ quality: 90 }).toBuffer(); return { ok: true, buffer: repaired, mimeType: "image/jpeg" }; } catch (repairError) { logCaughtError("context.attachment.image_repair", repairError, {}, { expected: false }); return { ok: false, error: formatImageError(repairError &#124;&#124; error) }; } }</code> |
| 365 catch | logCaughtError("context.attachment.image_repair", repairError, {}, { expected: false }) | warn | none retained | <code>{ logCaughtError("context.attachment.image_repair", repairError, {}, { expected: false }); return { ok: false, error: formatImageError(repairError &#124;&#124; error) }; }</code> |

## src/context/budget/TokenAccountingRuntime.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 93 catch | logCaughtError("context.token_accounting.provider_count", error, {}, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.token_accounting.provider_count", error, {}, { expected: true }); estimatorError = error instanceof Error ? error.message : String(error); }</code> |
| 423 catch | logCaughtError("context.token_accounting.provider_origin", error, {}, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.token_accounting.provider_origin", error, {}, { expected: true }); return raw; }</code> |
| 486 catch | logCaughtError("context.token_accounting.stringify", error, {}, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.token_accounting.stringify", error, {}, { expected: true }); return ""; }</code> |

## src/context/budget/TokenBudgetManager.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 266 catch | logCaughtError("context.token_budget.stringify", error, {}, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.token_budget.stringify", error, {}, { expected: true }); return ""; }</code> |

## src/context/budget/ToolResultBudget.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 288 catch | logCaughtError("context.tool_result.alias_copy", error, { sourcePath, destinationPath: aliasPath }, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.tool_result.alias_copy", error, { sourcePath, destinationPath: aliasPath }, { expected: true }); if (isFileExistsError(error)) { continue; } throw error; }</code> |

## src/context/budget/ToolResultSpillPort.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 20 catch | logCaughtError("context.tool_result.write_if_absent", error, { path }, { expected: isFileExistsError(error) }) | expected expression: debug / otherwise warn | none retained | <code>{ logCaughtError("context.tool_result.write_if_absent", error, { path }, { expected: isFileExistsError(error) }); if (isFileExistsError(error)) return { created: false }; throw error; }</code> |
| 31 catch | logCaughtError("context.tool_result.copy_if_absent", error, { sourcePath, destinationPath }, { expected: isFileExistsError(error) }) | expected expression: debug / otherwise warn | none retained | <code>{ logCaughtError("context.tool_result.copy_if_absent", error, { sourcePath, destinationPath }, { expected: isFileExistsError(error) }); if (isFileExistsError(error)) return { created: false }; throw error; }</code> |

## src/context/compaction/CompactionEngine.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 209 catch | logCaughtError("context.compaction.pre_observation", error, {}, { expected: true }) | debug | none retained | <code>{ // Test observation must not alter compaction. logCaughtError("context.compaction.pre_observation", error, {}, { expected: true }); }</code> |
| 301 catch | logCaughtError("context.compaction.summary", error, {}, { expected: false }) | warn | none retained | <code>{ logCaughtError("context.compaction.summary", error, {}, { expected: false }); summaryError = error instanceof Error ? error.message : String(error); this.summaryFailureCooldownUntil = Date.now() + COMPACT_SUMMARY_FAILURE_COOLDOWN_MS; this.summaryFailureError = summaryError; }</code> |
| 1350 catch | logCaughtError("context.compaction.anchor_stringify", error, {}, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.compaction.anchor_stringify", error, {}, { expected: true }); return truncateForAnchor(String(value), maxChars); }</code> |

## src/context/compaction/CompactionOrchestrator.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 143 catch | logCaughtError("context.compaction.automatic_trigger_observation", error, { sessionId, turnId }, { expected: true }) | debug | sessionId, turnId | <code>{ // Observation must not influence Context compaction. logCaughtError("context.compaction.automatic_trigger_observation", error, { sessionId, turnId }, { expected: true }); }</code> |

## src/context/instructions/InstructionDiscovery.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 113 catch | logCaughtError("context.instructions.read", error, { path: resolved }, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.instructions.read", error, { path: resolved }, { expected: true }); // ENOENT / EISDIR / EACCES — all expected when files don't exist }</code> |
| 134 catch | logCaughtError("context.instructions.rules_directory", error, { path: dirPath }, { expected: true }) | debug | none retained | <code>{ logCaughtError("context.instructions.rules_directory", error, { path: dirPath }, { expected: true }); // Directory doesn't exist — normal }</code> |

## src/context/memory/EdgeClawMemoryProvider.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 158 catch | logCaughtError("context.memory.retrieve", error, { sessionId: input.sessionId }, { expected: input.signal?.aborted === true }) | expected expression: debug / otherwise warn | sessionId | <code>{ logCaughtError("context.memory.retrieve", error, { sessionId: input.sessionId }, { expected: input.signal?.aborted === true }); this.options.telemetry?.trackError(error, { module: "memory", ownerModule: "memory", executionKind: "memory", phase: "retrieve", loopStage: "loop_end", errorCategory: "loop_error", sessionId: input.sessionId, }); if (input.modelCall) throw error; return { diagnostics: [ { code: "memory_provider_error", severity: "error", message: error instanceof Error ? error.message : String(error), }, ], }; }</code> |
| 210 catch | logCaughtError("context.memory.capture", error, { sessionId: input.sessionId }, { expected: false }) | warn | sessionId | <code>{ logCaughtError("context.memory.capture", error, { sessionId: input.sessionId }, { expected: false }); this.options.telemetry?.trackFeatureLoopStage({ module: "memory", ownerModule: "memory", executionKind: "memory", phase: "capture", loopStage: "loop_end", outcome: "failed", errorCategory: "loop_error", sessionId: input.sessionId, }); // Memory capture should not break the agent turn. }</code> |
| 251 catch | logCaughtError("context.memory.trace_persistence", error, { sessionId: input.sessionId }, { expected: false }) | warn | sessionId | <code>{ // Trace persistence is observational and must not break memory capture. logCaughtError("context.memory.trace_persistence", error, { sessionId: input.sessionId }, { expected: false }); }</code> |

## src/context/memory/MemoryAttachmentBuilder.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 78 catch | logCaughtError("context.memory_attachment.retrieve", error, { sessionId: input.sessionId }, { expected: input.signal?.aborted === true }) | expected expression: debug / otherwise warn | sessionId | <code>{ logCaughtError("context.memory_attachment.retrieve", error, { sessionId: input.sessionId }, { expected: input.signal?.aborted === true }); if (nativeRetrieval) throw error; if (controller.signal.aborted) { if (input.signal?.aborted) { return { attachments: [], diagnostics: [] }; } return { attachments: [], diagnostics: [{ code: "memory_provider_error", severity: "warning", message: timeoutMs &amp;&amp; timeoutMs &gt; 0 ? &#96;MemoryResolver.retrieve timed out after ${timeoutMs}ms.&#96; : "MemoryResolver.retrieve was aborted.", }], }; } return { attachments: [], diagnostics: [ { code: "memory_provider_error", severity: "warning", message: &#96;MemoryResolver.retrieve failed: ${error instanceof Error ? error.message : String(error)}&#96;, }, ], }; }</code> |

## src/context/memory/edgeclaw-memory-core/src/core/file-memory.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 153 catch | logMemoryCatch("file-memory-json", error) | warn | none retained | <code>{ logMemoryCatch("file-memory-json", error); // Fall through. }</code> |

## src/context/memory/edgeclaw-memory-core/src/core/pipeline/heartbeat.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 967 catch | logMemoryCatch("heartbeat-session", error) | warn | none retained | <code>{ logMemoryCatch("heartbeat-session", error); if (scope !== undefined) throw error; stats.failedSessions += 1; sessionHadError = true; createStep( trace, "index_finished", "Index Error", "error", session.l0IndexId, error instanceof Error ? error.message : String(error), { titleI18n: traceI18n("trace.text.index_error.title", "Index Error"), details: [noteDetail( &#96;index-error-${session.l0IndexId}&#96;, "Index Error", error instanceof Error ? error.message : String(error), traceI18n("trace.detail.index_error", "Index Error"), )], }, ); }</code> |

## src/context/memory/edgeclaw-memory-core/src/core/review/dream-review.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 843 catch | logMemoryCatch("dream-project-merge", error) | warn | none retained | <code>{ logMemoryCatch("dream-project-merge", error); if (scope !== undefined) throw error; result.planSummary = &#96;Dream skipped General project merge planning because the model request failed: ${error instanceof Error ? error.message : String(error)}&#96;; result.droppedWarnings.push(result.planSummary); }</code> |
| 1351 catch | logMemoryCatch("dream-user-profile", error) | warn | none retained | <code>{ logMemoryCatch("dream-user-profile", error); if (scope !== undefined) throw error; userRewriteFailureMessage = &#96;Dream skipped user profile rewrite because the rewrite request failed: ${error instanceof Error ? error.message : String(error)}&#96;; }</code> |

## src/context/memory/edgeclaw-memory-core/src/core/skills/llm-extraction.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 67 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ rawName = undefined; }</code> |
| 68 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ rawCode = undefined; }</code> |
| 80 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ try { process.stderr.write("edgeclaw-memory logging failed\n"); } catch { /* Diagnostics must not replace the extractor outcome. */ } }</code> |
| 82 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ /* Diagnostics must not replace the extractor outcome. */ }</code> |
| 2466 catch | logMemoryError(this.logger, "warn", &#96;${input.requestLabel.toLowerCase()} request failed&#96;, error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", &#96;${input.requestLabel.toLowerCase()} request failed&#96;, error); if (timeoutMs !== null &amp;&amp; error instanceof Error &amp;&amp; error.name === "AbortError") { throw new Error(&#96;${input.requestLabel} request timed out after ${timeoutMs}ms&#96;); } throw error; }</code> |
| 2493 catch | logMemoryError(this.logger, "warn", &#96;${input.requestLabel.toLowerCase()} retry failed&#96;, error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", &#96;${input.requestLabel.toLowerCase()} retry failed&#96;, error); lastError = error; if (!isTransientRequestError(error) &#124;&#124; attempt &gt;= DEFAULT_REQUEST_MAX_ATTEMPTS - 1) { throw error; } }</code> |
| 2508 catch | logMemoryError(this.logger, "warn", &#96;${input.requestLabel.toLowerCase()} structured request failed&#96;, error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", &#96;${input.requestLabel.toLowerCase()} structured request failed&#96;, error); if (!("response_format" in body)) { telemetry?.trackError?.(error, { module: "memory", ownerModule: "memory", executionKind: "memory", phase: memoryPhaseFromLabel(input.requestLabel), loopStage: "model_request", errorCategory: "model_request_error", metadata: { provider: selection.provider, model: selection.model, providerBaseUrl: selection.baseUrl, }, }); throw error; } const fallbackBody = { ...body }; delete fallbackBody.response_format; try { response = await executeWithRetry(fallbackBody); } catch (fallbackError) { logMemoryError(this.logger, "warn", &#96;${input.requestLabel.toLowerCase()} fallback request failed&#96;, fallbackError); telemetry?.trackError?.(fallbackError, { module: "memory", ownerModule: "memory", executionKind: "memory", phase: memoryPhaseFromLabel(input.requestLabel), loopStage: "model_request", errorCategory: "model_request_error", metadata: { provider: selection.provider, model: selection.model, providerBaseUrl: selection.baseUrl, }, }); throw fallbackError; } }</code> |
| 2530 catch | logMemoryError(this.logger, "warn", &#96;${input.requestLabel.toLowerCase()} fallback request failed&#96;, fallbackError) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", &#96;${input.requestLabel.toLowerCase()} fallback request failed&#96;, fallbackError); telemetry?.trackError?.(fallbackError, { module: "memory", ownerModule: "memory", executionKind: "memory", phase: memoryPhaseFromLabel(input.requestLabel), loopStage: "model_request", errorCategory: "model_request_error", metadata: { provider: selection.provider, model: selection.model, providerBaseUrl: selection.baseUrl, }, }); throw fallbackError; }</code> |
| 2595 catch | logMemoryError(this.logger, "warn", &#96;${input.requestLabel.toLowerCase()} debug/parse failed&#96;, error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", &#96;${input.requestLabel.toLowerCase()} debug/parse failed&#96;, error); input.debugTrace?.({ requestLabel: input.requestLabel, systemPrompt: input.systemPrompt, userPrompt: input.userPrompt, rawResponse, errored: true, timedOut: isTimeoutError(error) &#124;&#124; (error instanceof Error &amp;&amp; /timed out/i.test(error.message)), errorMessage: error instanceof Error ? error.message : String(error), }); throw error; }</code> |
| 2637 catch | logMemoryError(this.logger, "warn", "user profile rewrite failed", error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", "user profile rewrite failed", error); if (input.scope !== undefined) throw error; }</code> |
| 2674 catch | logMemoryError(this.logger, "warn", "memory turn classification fallback", error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", "memory turn classification fallback", error); if (input.scope !== undefined) throw error; return { shouldStore: false, labels: [] }; }</code> |
| 2732 catch | logMemoryError(this.logger, "debug", &#96;${requestLabel.toLowerCase()} strict JSON parse failed&#96;, error) | "debug" | none retained | <code>{ logMemoryError(this.logger, "debug", &#96;${requestLabel.toLowerCase()} strict JSON parse failed&#96;, error); strictParseError = "strict JSON parse failed"; const fallback = tryParseLooseMemoryCreatePayload(rawResponse); if (!fallback) throw error; parsed = fallback; parseMode = "fallback"; }</code> |
| 2760 catch | logMemoryError(this.logger, "warn", &#96;${requestLabel.toLowerCase()} fallback&#96;, error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", &#96;${requestLabel.toLowerCase()} fallback&#96;, error); input.debugTrace?.({ requestLabel, systemPrompt, userPrompt, rawResponse, errored: true, timedOut: isTimeoutError(error) &#124;&#124; (error instanceof Error &amp;&amp; /timed out/i.test(error.message)), errorMessage: error instanceof Error ? error.message : String(error), }); if (input.scope !== undefined) throw error; return null; }</code> |
| 3061 catch | logMemoryError(this.logger, "warn", "file memory gate fallback", error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", "file memory gate fallback", error); if (input.modelCall &#124;&#124; input.scope !== undefined) throw error; return "none"; }</code> |
| 3163 catch | logMemoryError(this.logger, "warn", "file memory project selection fallback", error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", "file memory project selection fallback", error); if (input.modelCall &#124;&#124; input.scope !== undefined) throw error; if (allowEmpty) { return { reason: "Project selection failed; no existing project was forced.", }; } return { projectId: fallbackProject.projectId, reason: &#96;Fallback selected ${fallbackProject.projectName}; project selection failed.&#96;, }; }</code> |
| 3279 catch | logMemoryError(this.logger, "warn", "file memory project assignment fallback", error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", "file memory project assignment fallback", error); if (input.scope !== undefined) throw error; return { decision: "create_new", reason: "Project assignment failed; creating a new General project is safer than forcing an existing project.", }; }</code> |
| 3345 catch | logMemoryError(this.logger, "warn", "file memory selection fallback", error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", "file memory selection fallback", error); if (input.modelCall &#124;&#124; input.scope !== undefined) throw error; return []; }</code> |
| 3776 catch | logMemoryError(this.logger, "warn", "file memory extraction fallback", error) | "warn" | none retained | <code>{ logMemoryError(this.logger, "warn", "file memory extraction fallback", error); if (input.scope !== undefined) throw error; input.decisionTrace?.({ parsedItems: [], normalizedCandidates: [], discarded: [{ reason: "extract_error", summary: error instanceof Error ? error.message : String(error), }], finalCandidates: [], }); return []; }</code> |

## src/context/memory/edgeclaw-memory-core/src/core/storage/sqlite.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 137 catch | logMemoryCatch("sqlite-json", error) | warn | none retained | <code>{ logMemoryCatch("sqlite-json", error); return fallback; }</code> |
| 439 catch | logMemoryCatch("sqlite-rename-copy-fallback", error); logMemoryCatch("sqlite-rename", error) | warn; warn | none retained; none retained | <code>{ const code = (error as NodeJS.ErrnoException).code; if (code === "EPERM" &#124;&#124; code === "EACCES") { logMemoryCatch("sqlite-rename-copy-fallback", error); cpSync(src, dst, { recursive: true }); rmSync(src, { recursive: true, force: true }); } else { logMemoryCatch("sqlite-rename", error); throw error; } }</code> |
| 633 catch | logMemoryCatch("sqlite-close", error) | warn | none retained | <code>{ logMemoryCatch("sqlite-close", error); return null; }</code> |
| 1282 catch | logMemoryCatch("sqlite-directory-swap", error) | warn | none retained | <code>{ logMemoryCatch("sqlite-directory-swap", error); if (existsSync(stagedRoot)) { rmSync(stagedRoot, { recursive: true, force: true }); } if (movedLiveRoot &amp;&amp; !existsSync(liveRoot) &amp;&amp; existsSync(backupRoot)) { robustRenameSync(backupRoot, liveRoot); } throw error; }</code> |
| 1295 catch | logMemoryCatch("sqlite-backup-cleanup", error) | warn | none retained | <code>{ logMemoryCatch("sqlite-backup-cleanup", error); // Best-effort cleanup; the live directory has already been swapped in. }</code> |
| 1315 catch | logMemoryCatch("sqlite-snapshot-stage", error) | warn | none retained | <code>{ logMemoryCatch("sqlite-snapshot-stage", error); rmSync(stagedSnapshotRoot, { recursive: true, force: true }); throw error; }</code> |
| 1394 catch | logMemoryCatch("sqlite-stage-close", error) | warn | none retained | <code>{ logMemoryCatch("sqlite-stage-close", error); // ignore close failures during temp-stage cleanup }</code> |
| 1403 catch | logMemoryCatch("sqlite-stage-create", error) | warn | none retained | <code>{ logMemoryCatch("sqlite-stage-create", error); try { stageRepository?.close(); } catch (error) { logMemoryCatch("sqlite-stage-close-after-failure", error); // ignore close failures during temp-stage cleanup } rmSync(stagedWorkspaceRoot, { recursive: true, force: true }); rmSync(stagedGlobalRoot, { recursive: true, force: true }); rmSync(stagedDbPath, { recursive: true, force: true }); throw error; }</code> |
| 1407 catch | logMemoryCatch("sqlite-stage-close-after-failure", error) | warn | none retained | <code>{ logMemoryCatch("sqlite-stage-close-after-failure", error); // ignore close failures during temp-stage cleanup }</code> |
| 1424 catch | logMemoryCatch("sqlite-live-root-swap", error) | warn | none retained | <code>{ logMemoryCatch("sqlite-live-root-swap", error); if (workspaceSwapped) { const restoreStage = this.createStagedRepositoryFromSnapshot(fallbackSnapshot, "restore"); try { restoreStage.repository.close(); this.replaceDirectoryWithStaged(this.workspaceMemory.getRootDir(), restoreStage.stagedWorkspaceRoot); } finally { restoreStage.dispose(); } } throw error; }</code> |
| 1585 catch | logMemoryCatch("sqlite-import-stage", error) | warn | none retained | <code>{ logMemoryCatch("sqlite-import-stage", error); rmSync(stagedWorkspaceRoot, { recursive: true, force: true }); rmSync(stagedGlobalRoot, { recursive: true, force: true }); throw error; }</code> |

## src/context/memory/edgeclaw-memory-core/src/core/utils/text.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 81 catch | logMemoryCatch("json-parse", error, "debug") | "debug" | none retained | <code>{ logMemoryCatch("json-parse", error, "debug"); return fallback; }</code> |
| 96 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ /* stderr is unavailable; never recurse through diagnostics. */ }</code> |
| 105 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ rawName = undefined; }</code> |
| 106 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ rawCode = undefined; }</code> |

## src/context/memory/edgeclaw-memory-core/src/message-utils.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 298 catch | logMemoryCatch("message-metadata", error) | warn | none retained | <code>{ logMemoryCatch("message-metadata", error); // Ignore malformed metadata blocks. }</code> |

## src/context/memory/edgeclaw-memory-core/src/service.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 259 catch | logMemoryCatch("openclaw-config", error) | warn | none retained | <code>{ logMemoryCatch("openclaw-config", error); cachedOpenClawModelConfig = null; }</code> |
| 823 catch | logMemoryCatch("dream-stage-run", error) | warn | none retained | <code>{ logMemoryCatch("dream-stage-run", error); stage.dispose(); throw error; }</code> |

## src/context/memory/edgeclaw-memory-core/ui-source/app.js

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 719 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ rawName = undefined; }</code> |
| 720 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ rawCode = undefined; }</code> |
| 725 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ try { console.warn("edgeclaw-memory-ui logging failed"); } catch { /* Diagnostic failure must not interfere with the UI fallback. */ } }</code> |
| 727 catch | 见人工例外表 | 底层保护/业务 continuation | 见人工例外表 | <code>{ /* Diagnostic failure must not interfere with the UI fallback. */ }</code> |
| 740 catch | logUiCatch("settings-unit-read", error) | warn | none retained | <code>{ logUiCatch("settings-unit-read", error); return normalizeSettingsUnit(config.defaultUnit &#124;&#124; "hours"); }</code> |
| 751 catch | logUiCatch("settings-unit-write", error) | warn | none retained | <code>{ logUiCatch("settings-unit-write", error); // Best effort only; the UI still works without persisted unit preferences. }</code> |
| 941 catch | logUiCatch("json-parse", error) | warn | none retained | <code>{ logUiCatch("json-parse", error); return null; }</code> |
| 1665 catch | logUiCatch("recall-detail", err) | warn | none retained | <code>{ logUiCatch("recall-detail", err); setStatus(err instanceof Error ? err.message : String(err), "error"); }</code> |
| 1709 catch | logUiCatch("index-detail", err) | warn | none retained | <code>{ logUiCatch("index-detail", err); setStatus(err instanceof Error ? err.message : String(err), "error"); }</code> |
| 1723 catch | logUiCatch("dream-detail", err) | warn | none retained | <code>{ logUiCatch("dream-detail", err); setStatus(err instanceof Error ? err.message : String(err), "error"); }</code> |
| 1779 catch | logUiCatch("dashboard-load", err) | warn | none retained | <code>{ logUiCatch("dashboard-load", err); setStatus(err instanceof Error ? err.message : String(err), "error"); }</code> |
| 1796 catch | logUiCatch("action", err) | warn | none retained | <code>{ logUiCatch("action", err); setStatus(err instanceof Error ? err.message : String(err), "error"); throw err; }</code> |
| 1838 catch | logUiCatch("bundle-export-candidate", error) | warn | none retained | <code>{ logUiCatch("bundle-export-candidate", error); lastError = error; if (index === candidates.length - 1 &#124;&#124; !isRecoverableLegacyRouteError(error)) { throw error; } }</code> |
| 1857 catch | logUiCatch("bundle-export", err) | warn | none retained | <code>{ logUiCatch("bundle-export", err); setStatus(err instanceof Error ? err.message : String(err), "error"); }</code> |
| 1875 catch | logUiCatch("bundle-import-candidate", error) | warn | none retained | <code>{ logUiCatch("bundle-import-candidate", error); lastError = error; if (index === candidates.length - 1 &#124;&#124; !isRecoverableLegacyRouteError(error)) { throw error; } }</code> |
| 1888 catch | logUiCatch("bundle-import", err) | warn | none retained | <code>{ logUiCatch("bundle-import", err); setStatus(err instanceof Error ? err.message : String(err), "error"); }</code> |
| 1931 catch | logUiCatch("rollback-last-dream", error) | warn | none retained | <code>{ logUiCatch("rollback-last-dream", error); // runAction already surfaced the error }</code> |
| 1973 catch | logUiCatch("project-meta-save", err) | warn | none retained | <code>{ logUiCatch("project-meta-save", err); showEditorError(err instanceof Error ? err.message : String(err)); }</code> |
| 2005 catch | logUiCatch("memory-entry-save", err) | warn | none retained | <code>{ logUiCatch("memory-entry-save", err); showEditorError(err instanceof Error ? err.message : String(err)); }</code> |
| 2036 catch | logUiCatch("settings-save", err) | warn | none retained | <code>{ logUiCatch("settings-save", err); setStatus(err instanceof Error ? err.message : String(err), "error"); }</code> |

## src/pilot/config/PilotConfigStore.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 66 catch | logLoopCatch("pilot-config:reload", error, "warn", { reason }) | "warn" | none retained | <code>{ logLoopCatch("pilot-config:reload", error, "warn", { reason }); if (error instanceof PilotConfigError) { this.lastReloadDiagnostics = error.diagnostics; } throw error; }</code> |
| 119 catch | logLoopCatch("pilot-config:watch-reload", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("pilot-config:watch-reload", error, "warn"); // Reload diagnostics are retained on the store; watchers must not crash the runtime. }</code> |
| 130 catch | logLoopCatch("pilot-config:watch", error, "debug", { path: watchedPath }) | "debug" | path | <code>{ logLoopCatch("pilot-config:watch", error, "debug", { path: watchedPath }); // Watcher support is best effort. Manual reload remains available. }</code> |
| 150 catch | logLoopCatch("pilot-config:subscriber", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("pilot-config:subscriber", error, "warn"); // Subscribers cannot block or break snapshot publication. }</code> |

## src/pilot/config/loadPilotConfig.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 233 catch | logLoopCatch("pilot-config:read-yaml", error, "warn", { path, kind }) | "warn" | path | <code>{ logLoopCatch("pilot-config:read-yaml", error, "warn", { path, kind }); diagnostics.push({ code: "CONFIG_READ_FAILED", severity: "fatal", message: &#96;Failed to read ${kind} config.&#96;, path, source: { kind, path }, hint: error instanceof Error ? error.message : undefined, recoverable: false, }); return undefined; }</code> |
| 286 catch | logLoopCatch("pilot-config:parse-yaml", error, "warn", { path, kind }) | "warn" | path | <code>{ logLoopCatch("pilot-config:parse-yaml", error, "warn", { path, kind }); diagnostics.push({ code: "CONFIG_YAML_INVALID", severity: "fatal", message: &#96;Failed to parse ${kind} config YAML.&#96;, path, source: { kind, path }, hint: error instanceof Error ? error.message : undefined, recoverable: false, }); return undefined; }</code> |
| 718 catch | logLoopCatch("pilot-config:load", error, "error") | "error" | none retained | <code>{ logLoopCatch("pilot-config:load", error, "error"); if (error instanceof ModelConfigError) { diagnostics.push({ code: &#96;MODEL_${error.code.toUpperCase()}&#96;, severity: "fatal", message: error.message, path: "model", hint: stringifyDetails(error.details), recoverable: false, }); throwConfigErrorIfFatal(diagnostics); } throw error; }</code> |

## src/pilot/config/parseModulesConfig.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 298 catch | logLoopCatch("pilot-modules:credential-probe", error, "debug") | "debug" | none retained | <code>{ logLoopCatch("pilot-modules:credential-probe", error, "debug"); /* The standard missing-credential diagnostic below contains no secret. */ }</code> |
| 482 catch | logLoopCatch("pilot-modules:path-validation", error, "debug") | "debug" | none retained | <code>{ logLoopCatch("pilot-modules:path-validation", error, "debug"); return false; }</code> |

## src/pilot/config/parseToolsConfig.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 153 catch | logLoopCatch("pilot-tools:web-search-endpoint", error, "debug") | "debug" | none retained | <code>{ logLoopCatch("pilot-tools:web-search-endpoint", error, "debug"); diagnostics.push({ code: "TOOLS_WEB_SEARCH_ENDPOINT_INVALID", severity: "fatal", message: "tools.webSearch.endpoint must be an HTTP(S) URL.", path: "tools.webSearch.endpoint", recoverable: false, }); }</code> |

## src/pilot/config/sdkSessionSettings.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 166 catch | logLoopCatch("pilot-sdk-settings:read", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("pilot-sdk-settings:read", error, "warn"); throw new PilotSdkSessionSettingsError( "SDK_SETTING_SOURCE_READ_FAILED", &#96;Unable to read ${source} settings source: ${error instanceof Error ? error.message : String(error)}&#96;, ); }</code> |

## src/pilot/config/updateLocalSettings.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 70 catch | logLoopCatch("pilot-settings:read", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("pilot-settings:read", error, "warn"); const message = error instanceof Error ? error.message : String(error); throw new PilotLocalSettingsError("LOCAL_SETTINGS_READ_FAILED", &#96;Unable to read local settings: ${message}&#96;); }</code> |
| 311 catch | logLoopCatch("pilot-settings:validate", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("pilot-settings:validate", error, "warn"); if (error instanceof PilotLocalSettingsError) throw error; const message = error instanceof Error ? error.message : String(error); throw new PilotLocalSettingsError("LOCAL_SETTINGS_INVALID", &#96;localSettings failed PilotDeck validation: ${message}&#96;); }</code> |
| 326 catch | logLoopCatch("pilot-settings:stat", error, "debug") | "debug" | none retained | <code>{ logLoopCatch("pilot-settings:stat", error, "debug"); // readFile above already gave the caller the useful error; retain the // platform default only if the file vanished between read and write. }</code> |
| 334 catch | logLoopCatch("pilot-settings:atomic-write", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("pilot-settings:atomic-write", error, "warn"); await rm(temporaryPath, { force: true }).catch((cleanupError) =&gt; { logLoopCatch("pilot-settings:temporary-cleanup", cleanupError, "warn"); }); const message = error instanceof Error ? error.message : String(error); throw new PilotLocalSettingsError("LOCAL_SETTINGS_WRITE_FAILED", &#96;Unable to write local settings: ${message}&#96;); }</code> |
| 336 catch | logLoopCatch("pilot-settings:temporary-cleanup", cleanupError, "warn") | "warn" | none retained | <code>{ logLoopCatch("pilot-settings:temporary-cleanup", cleanupError, "warn"); }</code> |

## src/pilot/paths.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 134 catch | logLoopCatch("pilot:project-marker-read", error, "debug") | "debug" | none retained | <code>{ logLoopCatch("pilot:project-marker-read", error, "debug"); continue; }</code> |
| 145 catch | logLoopCatch("pilot:project-marker-stat", error, "debug") | "debug" | none retained | <code>{ logLoopCatch("pilot:project-marker-stat", error, "debug"); continue; }</code> |
| 150 catch | logLoopCatch("pilot:project-storage-scan", error, "debug") | "debug" | none retained | <code>{ logLoopCatch("pilot:project-storage-scan", error, "debug"); return null; }</code> |

## src/pilot/writablePaths.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 26 catch | logLoopCatch("pilot:writable-directory", error, "warn"); logLoopCatch("pilot:writable-directory-fallback", error, "debug", { purpose: input.purpose }) | "warn"; "debug" | none retained; none retained | <code>{ if (!isFallbackDirectoryError(error)) { logLoopCatch("pilot:writable-directory", error, "warn"); throw error; } logLoopCatch("pilot:writable-directory-fallback", error, "debug", { purpose: input.purpose }); }</code> |

## src/sop/staffdeck/SopAgentLoop.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 530 catch | logLoopCatch("sop-agent:model-selection", error, "warn", { sessionId: input.sessionId, turnId: input.turnId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("sop-agent:model-selection", error, "warn", { sessionId: input.sessionId, turnId: input.turnId }); const code = (error as { code?: string }).code ?? "SOP_NODE_MODEL_UNAVAILABLE"; throw new StaffDeckSopClientError(code, &#96;${code}: SOP node '${prepared.step.nodeId}' model '${nodeModelOverride.provider}/${nodeModelOverride.model}': ${error instanceof Error ? error.message : String(error)}&#96;); }</code> |
| 548 catch | logLoopCatch("sop-agent:authority-resolution", error, "warn", { sessionId: input.sessionId, turnId: input.turnId }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("sop-agent:authority-resolution", error, "warn", { sessionId: input.sessionId, turnId: input.turnId }); if (input.abortSignal?.aborted &#124;&#124; (error as { code?: string }).code === "SOP_REVISION_CONFLICT") throw error; prepared = { ...prepared, step: { ...prepared.step, optionalKnowledgeUnavailable: (error as { code?: string }).code ?? "SOP_AUTHORITY_UNAVAILABLE" } }; }</code> |
| 753 catch | logLoopCatch("sop-agent:authority-tool", error, "warn", { sessionId: execution.sessionId, turnId: execution.turnId, toolName: call.name }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("sop-agent:authority-tool", error, "warn", { sessionId: execution.sessionId, turnId: execution.turnId, toolName: call.name }); const code = (error as { code?: string }).code ?? "SOP_AUTHORITY_UNAVAILABLE"; ordinaryResults.push({ ...controlError(call, code), toolName: call.name }); }</code> |
| 907 catch | logLoopCatch("sop-agent:control", error, "warn", { sessionId: execution.sessionId, turnId: execution.turnId, toolName: call.name }) | "warn" | sessionId, turnId | <code>{ logLoopCatch("sop-agent:control", error, "warn", { sessionId: execution.sessionId, turnId: execution.turnId, toolName: call.name }); const sopError = describeSopError(error); return controlError(call, &#96;[${sopError.code}] ${sopError.message}&#96;, sopError.toolCode, sopError.details); }</code> |

## src/sop/staffdeck/SopNodeSessions.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 76 catch | logLoopCatch("sop-node-session:create", error, "error", { sessionId }) | "error" | sessionId | <code>{ logLoopCatch("sop-node-session:create", error, "error", { sessionId }); await storage.dispose().catch((cleanupError) =&gt; { logLoopCatch("sop-node-session:storage-dispose", cleanupError, "warn", { sessionId }); }); throw error; }</code> |
| 78 catch | logLoopCatch("sop-node-session:storage-dispose", cleanupError, "warn", { sessionId }) | "warn" | sessionId | <code>{ logLoopCatch("sop-node-session:storage-dispose", cleanupError, "warn", { sessionId }); }</code> |

## src/sop/staffdeck/SopStateStore.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 323 catch | logLoopCatch("sop-state:lock-previous", error, "debug", { sessionId }) | "debug" | sessionId | <code>{ logLoopCatch("sop-state:lock-previous", error, "debug", { sessionId }); return undefined; }</code> |
| 328 catch | logLoopCatch("sop-state:lock-wait", error, "debug", { sessionId }) | "debug" | sessionId | <code>{ logLoopCatch("sop-state:lock-wait", error, "debug", { sessionId }); return undefined; }</code> |
| 345 catch | logLoopCatch("sop-state:read-missing", error, "debug", { sessionId }); logLoopCatch("sop-state:read", error, "warn", { sessionId }) | "debug"; "warn" | sessionId; sessionId | <code>{ if (isErrno(error, "ENOENT")) { logLoopCatch("sop-state:read-missing", error, "debug", { sessionId }); return undefined; } logLoopCatch("sop-state:read", error, "warn", { sessionId }); throw new Error(&#96;Failed to read StaffDeck SOP state for '${sessionId}': ${messageOf(error)}&#96;); }</code> |
| 356 catch | logLoopCatch("sop-state:parse", error, "warn", { sessionId }) | "warn" | sessionId | <code>{ logLoopCatch("sop-state:parse", error, "warn", { sessionId }); throw new Error(&#96;StaffDeck SOP state for '${sessionId}' is invalid JSON: ${messageOf(error)}&#96;); }</code> |
| 374 catch | logLoopCatch("sop-state:write", error, "error", { sessionId: value.sessionId }) | "error" | sessionId | <code>{ logLoopCatch("sop-state:write", error, "error", { sessionId: value.sessionId }); throw new Error(&#96;Failed to persist StaffDeck SOP state for '${value.sessionId}': ${messageOf(error)}&#96;); }</code> |
| 446 catch | logLoopCatch("sop-state:approval-status", error, "debug", { sessionId: value.sessionId }) | "debug" | sessionId | <code>{ logLoopCatch("sop-state:approval-status", error, "debug", { sessionId: value.sessionId }); const failure = error as Error &amp; { code: string }; projection = { approvalError: { code: failure.code, message: failure.message } }; }</code> |
| 467 catch | logLoopCatch("sop-state:approval-projection", error, "debug", { sessionId: value.sessionId }) | "debug" | sessionId | <code>{ logLoopCatch("sop-state:approval-projection", error, "debug", { sessionId: value.sessionId }); /* status exposes the validation error */ }</code> |

## src/sop/staffdeck/StaffDeckSopClient.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 112 catch | logLoopCatch("staffdeck-sop:manifest", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("staffdeck-sop:manifest", error, "warn"); this.manifestPromise = undefined; throw error; }</code> |
| 154 catch | logLoopCatch("staffdeck-sop:request", error, "warn") | "warn" | none retained | <code>{ logLoopCatch("staffdeck-sop:request", error, "warn"); const reason = error instanceof Error ? error.message : String(error); if (signal?.aborted &amp;&amp; !timeoutController?.signal.aborted) { throw new StaffDeckSopClientError("SOP_RUNTIME_CANCELLED", &#96;StaffDeck SOP runtime request was cancelled: ${reason}&#96;, undefined, "unsafe"); } throw new StaffDeckSopClientError("SOP_RUNTIME_UNAVAILABLE", &#96;StaffDeck SOP runtime request failed: ${reason}&#96;, undefined, "safe"); }</code> |
| 315 catch | logLoopCatch("staffdeck-sop:client-response-json", error, "debug") | "debug" | none retained | <code>{ logLoopCatch("staffdeck-sop:client-response-json", error, "debug"); return undefined; }</code> |

## src/sop/staffdeck/StaffDeckSopDefinitions.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 16 catch | logLoopCatch("staffdeck-sop:definitions-read", error, "warn", { path }) | "warn" | path | <code>{ logLoopCatch("staffdeck-sop:definitions-read", error, "warn", { path }); throw new Error(&#96;Failed to read StaffDeck SOP definitions at ${path}: ${messageOf(error)}&#96;); }</code> |

## src/sop/staffdeck/StaffDeckSopDiscoveryClient.ts

| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |
|---|---|---|---|---|
| 79 catch | logLoopCatch("staffdeck-sop:route", error, "warn", { sessionId: input.sessionId }) | "warn" | sessionId | <code>{ logLoopCatch("staffdeck-sop:route", error, "warn", { sessionId: input.sessionId }); if (error instanceof StaffDeckSopDiscoveryClientError) throw error; const reason = error instanceof Error ? error.message : String(error); throw new StaffDeckSopDiscoveryClientError("SOP_DISCOVERY_UNAVAILABLE", &#96;StaffDeck SOP discovery request failed: ${reason}&#96;); }</code> |
| 91 catch | logLoopCatch("staffdeck-sop:response-json", error, "debug") | "debug" | none retained | <code>{ logLoopCatch("staffdeck-sop:response-json", error, "debug"); return undefined; }</code> |

## Explicit B Drain Sites

独立于 catch/rejection handler 计数；纯排空语义与无本层日志限制见人工主文。

| 文件 | 行 | 种类 | 源码 | 分类 |
|---|---|---|---|---|
| src/tool/scheduler/ConcurrentToolScheduler.ts | 54 | allSettled | <code>Promise.allSettled(promises)</code> | finally drain of the same Promise.all tasks; no recovery or error conversion |

## File Manifest

所有枚举文件，包括零 handler 和其他 owner。A/E/C 排除依据见主文；tool/scheduler/ConcurrentToolScheduler.ts 为五根外明确B整文件例外，其余D根不在本B枚举范围。

| 文件 | owner | handler 数 |
|---|---|---|
| src/agent/index.ts | A | 0 |
| src/agent/lifecycle/lifecycleUnits.ts | B | 2 |
| src/agent/lifecycle/ordering.ts | B | 0 |
| src/agent/loop/AgentLoop.ts | B | 3 |
| src/agent/loop/AgentLoopInput.ts | E | 0 |
| src/agent/loop/AgentTurnCapabilities.ts | E | 0 |
| src/agent/loop/CommitLedger.ts | B | 2 |
| src/agent/loop/LoopCommitUnitRuntime.ts | B | 2 |
| src/agent/loop/RequestPolicyPort.ts | B | 0 |
| src/agent/loop/RunContext.ts | B | 0 |
| src/agent/loop/RunFinalization.ts | B | 0 |
| src/agent/loop/ToolContextPort.ts | B | 0 |
| src/agent/loop/TurnFinalizer.ts | B | 1 |
| src/agent/loop/TurnStopOutcome.ts | B | 0 |
| src/agent/loop/catchLogging.ts | B | 5 |
| src/agent/loop/compaction/compactionSupport.ts | B | 1 |
| src/agent/loop/compaction/stopAfterCompactionOverflow.ts | B | 0 |
| src/agent/loop/completeAbortedResponse.ts | B | 0 |
| src/agent/loop/lifecycleDispatch.ts | B | 0 |
| src/agent/loop/model/AgentLoopModelState.ts | B | 0 |
| src/agent/loop/model/AgentLoopRequestBuilder.ts | B | 0 |
| src/agent/loop/model/AgentLoopRequestPreparation.ts | B | 0 |
| src/agent/loop/model/mergeUsage.ts | B | 0 |
| src/agent/loop/model/modelRequestAssembly.ts | B | 0 |
| src/agent/loop/model/streamModelResponse.ts | B | 1 |
| src/agent/loop/plugins/LoopPluginRuntime.ts | B | 13 |
| src/agent/loop/plugins/assembly.ts | B | 0 |
| src/agent/loop/plugins/builtin/compactionPolicy.ts | B | 2 |
| src/agent/loop/plugins/builtin/hostAdapters.ts | B | 0 |
| src/agent/loop/plugins/builtin/hostLifecycleBinding.ts | B | 0 |
| src/agent/loop/plugins/builtin/modelCalibrationPolicy.ts | B | 0 |
| src/agent/loop/plugins/builtin/policyPlugin.ts | B | 0 |
| src/agent/loop/plugins/builtin/recoveryPolicies.ts | B | 0 |
| src/agent/loop/plugins/builtin/structuredOutputPolicy.ts | B | 0 |
| src/agent/loop/plugins/config.ts | B | 0 |
| src/agent/loop/plugins/createLoopComposition.ts | B | 0 |
| src/agent/loop/plugins/index.ts | B | 0 |
| src/agent/loop/plugins/internal.ts | B | 0 |
| src/agent/loop/plugins/lifecycleUnits.ts | B | 0 |
| src/agent/loop/plugins/loader.ts | B | 1 |
| src/agent/loop/plugins/ordering.ts | B | 0 |
| src/agent/loop/plugins/protocol.ts | E | 0 |
| src/agent/loop/plugins/services.ts | B | 0 |
| src/agent/loop/recovery/LargeFileRepair.ts | B | 0 |
| src/agent/loop/recovery/ModelRecoveryContext.ts | B | 1 |
| src/agent/loop/recovery/ModelRecoveryState.ts | B | 0 |
| src/agent/loop/recovery/modelErrorRecovery.ts | B | 1 |
| src/agent/loop/recovery/modelRecoveryMessages.ts | B | 0 |
| src/agent/loop/recovery/outputBeforeCommit.ts | B | 0 |
| src/agent/loop/recovery/outputBeforeStop.ts | B | 0 |
| src/agent/loop/recovery/outputTokenRetry.ts | B | 0 |
| src/agent/loop/recovery/responseIntegrity.ts | B | 0 |
| src/agent/loop/recovery/toolFailureRecovery.ts | B | 0 |
| src/agent/loop/recovery/types.ts | B | 0 |
| src/agent/loop/tools/applyToolResultMessages.ts | B | 1 |
| src/agent/loop/tools/collectToolCalls.ts | B | 0 |
| src/agent/loop/tools/ensureToolResultPairing.ts | B | 0 |
| src/agent/loop/tools/projectToolResults.ts | B | 0 |
| src/agent/loop/tools/toolBatchStages.ts | B | 2 |
| src/agent/loop/tools/toolExecution.ts | B | 3 |
| src/agent/modules/adapters.ts | B | 0 |
| src/agent/modules/budget/hostModelBudgetPort.ts | C | 0 |
| src/agent/modules/budget/index.ts | B | 0 |
| src/agent/modules/capability/durableToolPort.ts | B | 0 |
| src/agent/modules/capability/executionDeadline.ts | B | 0 |
| src/agent/modules/capability/hostPlanTodoModuleHandler.ts | B | 0 |
| src/agent/modules/capability/hostPlanTodoPort.ts | B | 0 |
| src/agent/modules/capability/hostToolPort.ts | B | 3 |
| src/agent/modules/capability/index.ts | B | 0 |
| src/agent/modules/capability/toolSchedulerAdapter.ts | B | 0 |
| src/agent/modules/checkpoint/ToolCheckpointState.ts | B | 0 |
| src/agent/modules/checkpoint/hostToolCheckpoint.ts | B | 0 |
| src/agent/modules/checkpoint/index.ts | B | 0 |
| src/agent/modules/checkpoint/seedStateProjection.ts | B | 0 |
| src/agent/modules/context/durableContextRuntime.ts | A | 1 |
| src/agent/modules/context/hostContextRuntime.ts | B | 0 |
| src/agent/modules/context/index.ts | B | 0 |
| src/agent/modules/events/hostAgentEventBridge.ts | B | 1 |
| src/agent/modules/events/index.ts | B | 0 |
| src/agent/modules/index.ts | B | 0 |
| src/agent/modules/interaction/deterministicElicitationAnswerer.ts | B | 0 |
| src/agent/modules/interaction/durableElicitationChannel.ts | B | 2 |
| src/agent/modules/interaction/index.ts | B | 0 |
| src/agent/modules/lifecycle/hostLifecycleRuntime.ts | E | 0 |
| src/agent/modules/lifecycle/index.ts | B | 0 |
| src/agent/modules/llm/accountingModelInvokerPort.ts | C | 5 |
| src/agent/modules/llm/auxiliaryInvocationAccounting.ts | C | 1 |
| src/agent/modules/llm/compactionModelInvokerAdapter.ts | C | 4 |
| src/agent/modules/llm/durableModelInvokerPort.ts | A | 0 |
| src/agent/modules/llm/hostModelInvokerPort.ts | E | 2 |
| src/agent/modules/llm/hostModelModule.ts | E | 0 |
| src/agent/modules/llm/hostModelServices.ts | C | 4 |
| src/agent/modules/llm/index.ts | C | 0 |
| src/agent/modules/llm/modelExecutionDeadline.ts | C | 0 |
| src/agent/modules/llm/modelInvocationStream.ts | C | 3 |
| src/agent/modules/llm/publicModelInvokerAdapter.ts | C | 3 |
| src/agent/modules/llm/routerModelInvokerAdapter.ts | C | 2 |
| src/agent/modules/permission/durablePermissionAudit.ts | B | 0 |
| src/agent/modules/permission/hostPermissionDecisionPort.ts | B | 0 |
| src/agent/modules/permission/hostPermissionModeState.ts | B | 0 |
| src/agent/modules/permission/index.ts | B | 0 |
| src/agent/modules/protocol.ts | E | 0 |
| src/agent/modules/sidecar.ts | B | 0 |
| src/agent/modules/steer/HostSteerCommit.ts | B | 1 |
| src/agent/modules/steer/SteerLifecycle.ts | B | 0 |
| src/agent/modules/steer/applySteerMessages.ts | B | 0 |
| src/agent/modules/transport/AgentLoopDeploymentProfile.ts | E | 0 |
| src/agent/modules/transport/agentLoopExtensions.ts | E | 4 |
| src/agent/modules/transport/agentLoopModelStateProjection.ts | E | 0 |
| src/agent/modules/transport/agentLoopSidecarClient.ts | E | 10 |
| src/agent/modules/transport/agentLoopSidecarServer.ts | E | 9 |
| src/agent/modules/transport/index.ts | E | 0 |
| src/agent/modules/transport/moduleRuntime.ts | E | 3 |
| src/agent/modules/transport/operationLedger.ts | E | 0 |
| src/agent/modules/transport/sessionOperationLedger.ts | A | 1 |
| src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts | E | 7 |
| src/agent/modules/transport/sidecarHostModulePorts.ts | E | 0 |
| src/agent/modules/transport/sidecarPorts.ts | E | 0 |
| src/agent/modules/transport/sidecarToolContext.ts | E | 0 |
| src/agent/modules/transport/sidecarTransportObserver.ts | E | 0 |
| src/agent/modules/transport/sidecarTurnComposition.ts | E | 0 |
| src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts | E | 4 |
| src/agent/modules/transport/streamReplayStore.ts | E | 0 |
| src/agent/modules/transport/tcpAgentLoopSidecarConnection.ts | E | 5 |
| src/agent/modules/transport/tcpAgentLoopSidecarServer.ts | E | 2 |
| src/agent/modules/turn/hostTurnCallbacks.ts | B | 0 |
| src/agent/modules/turn/index.ts | B | 0 |
| src/agent/policy/FailureGuard.ts | B | 0 |
| src/agent/policy/classify.ts | B | 0 |
| src/agent/protocol/errors.ts | B | 0 |
| src/agent/protocol/events.ts | B | 0 |
| src/agent/protocol/input.ts | B | 0 |
| src/agent/protocol/result.ts | B | 0 |
| src/agent/protocol/state.ts | B | 0 |
| src/agent/protocol/steer.ts | B | 0 |
| src/agent/request/DefaultRequestPolicy.ts | B | 0 |
| src/agent/runtime/AgentLoopRuntimeFactory.ts | B | 0 |
| src/agent/runtime/AgentRuntimeConfig.ts | B | 0 |
| src/agent/runtime/AgentRuntimeDependencies.ts | A | 0 |
| src/agent/runtime/PlanTodoState.ts | B | 0 |
| src/agent/runtime/context/CommitReceipt.ts | A | 5 |
| src/agent/runtime/context/ContextStore.ts | B | 1 |
| src/agent/runtime/context/loopContext.ts | B | 5 |
| src/agent/runtime/createSidecarAgentTurnCapabilities.ts | B | 0 |
| src/agent/runtime/modelContextWindow.ts | B | 1 |
| src/agent/runtime/observation/EntityTracking.ts | B | 3 |
| src/agent/runtime/observation/ObservationBuffer.ts | B | 0 |
| src/agent/runtime/observation/RuntimeObservation.ts | B | 4 |
| src/agent/runtime/observation/TraceStore.ts | E | 9 |
| src/agent/scope/AgentFactoryProvider.ts | B | 5 |
| src/agent/scope/AgentHandle.ts | A | 10 |
| src/agent/scope/AgentRegistry.ts | B | 0 |
| src/agent/scope/AgentRuntimeScope.ts | B | 4 |
| src/agent/scope/AgentScopeLiveEventBus.ts | B | 3 |
| src/agent/scope/ScopedServiceRegistry.ts | B | 0 |
| src/agent/scope/index.ts | B | 0 |
| src/agent/session/AgentSession.ts | A | 0 |
| src/agent/session/AgentSessionEventRecorder.ts | A | 0 |
| src/agent/session/AgentSessionRuntimeBundle.ts | A | 6 |
| src/agent/session/AgentSessionScopeBundle.ts | A | 0 |
| src/agent/session/AgentSessionState.ts | A | 0 |
| src/agent/session/AgentTurnInbox.ts | A | 1 |
| src/agent/session/ColdSteerRecovery.ts | A | 0 |
| src/agent/session/IndependentMemoryOperation.ts | A | 9 |
| src/agent/session/ManualCompactionController.ts | A | 5 |
| src/agent/session/PublicModelOperation.ts | A | 12 |
| src/agent/session/SessionAuxiliaryModelOwner.ts | A | 0 |
| src/agent/session/SessionCompactionModelBinding.ts | A | 0 |
| src/agent/session/SessionJudgeAccountingBinding.ts | A | 0 |
| src/agent/session/SessionMemoryModelBinding.ts | A | 3 |
| src/agent/session/SteerMailbox.ts | B | 1 |
| src/agent/session/createAgentSession.ts | A | 8 |
| src/agent/status/agentLoopStatus.ts | B | 1 |
| src/agent/stream/TurnTimeline.ts | B | 0 |
| src/agent/stream/eventPump.ts | B | 1 |
| src/agent/stream/subagentStatus.ts | B | 0 |
| src/agent/stream/withTurnTimeline.ts | B | 0 |
| src/agent/sub/BackgroundSubagentRuntime.ts | E | 1 |
| src/agent/sub/OneShotSubagentPort.ts | B | 7 |
| src/agent/sub/SubAgentSession.ts | A | 6 |
| src/agent/sub/SubagentContinuationManager.ts | B | 13 |
| src/agent/sub/SubagentContinuationPort.ts | B | 0 |
| src/agent/sub/SubagentDescriptor.ts | B | 0 |
| src/agent/sub/SubagentDescriptorPersistence.ts | B | 0 |
| src/agent/sub/SubagentProvider.ts | B | 0 |
| src/agent/sub/SubagentProviderRegistry.ts | B | 2 |
| src/agent/sub/SubagentRuntimeComposition.ts | A | 5 |
| src/agent/sub/SubagentSessionHost.ts | B | 6 |
| src/agent/sub/buildForkedMessages.ts | B | 0 |
| src/agent/sub/builtinSubagentTypes.ts | B | 0 |
| src/agent/sub/contextInheritance.ts | B | 0 |
| src/agent/sub/filterIncompleteToolCalls.ts | B | 0 |
| src/agent/sub/index.ts | B | 0 |
| src/agent/sub/types.ts | B | 0 |
| src/agent/tools/ToolContextBuilder.ts | B | 0 |
| src/agent/turn/HostTurnUnitRuntime.ts | B | 2 |
| src/agent/turn/InputAdmission.ts | A | 0 |
| src/agent/turn/TurnEnvironment.ts | A | 0 |
| src/agent/turn/TurnInputProcessor.ts | A | 0 |
| src/agent/turn/TurnRunner.ts | A | 21 |
| src/agent/turn/TurnSteerDelivery.ts | B | 2 |
| src/agent/turn/permissionOverrides.ts | B | 0 |
| src/context/ContextRuntime.ts | B | 0 |
| src/context/DefaultContextRuntime.ts | B | 4 |
| src/context/NullContextRuntime.ts | B | 0 |
| src/context/RuntimeContextSurface.ts | B | 0 |
| src/context/attachments/AttachmentPort.ts | B | 0 |
| src/context/attachments/AttachmentResolver.ts | B | 5 |
| src/context/budget/TokenAccountingRuntime.ts | B | 3 |
| src/context/budget/TokenBudgetManager.ts | B | 1 |
| src/context/budget/ToolResultBudget.ts | B | 1 |
| src/context/budget/ToolResultSpillPort.ts | B | 2 |
| src/context/budget/effectiveContext.ts | B | 0 |
| src/context/budget/tokenizer.ts | B | 0 |
| src/context/cache/CachePlan.ts | B | 0 |
| src/context/cache/PromptCacheCoordinator.ts | B | 0 |
| src/context/cache/PromptCacheCoordinatorPort.ts | B | 0 |
| src/context/compaction/AutoCompactionPolicy.ts | B | 0 |
| src/context/compaction/CompactionEngine.ts | B | 3 |
| src/context/compaction/CompactionOrchestrator.ts | B | 1 |
| src/context/compaction/CompactionPort.ts | E | 0 |
| src/context/compaction/MicroCompactionEngine.ts | B | 0 |
| src/context/compaction/NativeCompactionPort.ts | B | 0 |
| src/context/compaction/SnipEngine.ts | B | 0 |
| src/context/compaction/protectedContext.ts | B | 0 |
| src/context/compaction/stripMultimedia.ts | B | 0 |
| src/context/compaction/toolPairIntegrity.ts | B | 0 |
| src/context/extension/ExtensionResolver.ts | B | 0 |
| src/context/extension/PluginRuntimeExtensionResolver.ts | B | 0 |
| src/context/index.ts | B | 0 |
| src/context/input/InputProcessor.ts | B | 0 |
| src/context/instructions/InstructionDiscovery.ts | B | 2 |
| src/context/instructions/InstructionStoragePort.ts | B | 0 |
| src/context/memory/EdgeClawMemoryProvider.ts | B | 3 |
| src/context/memory/MemoryAttachmentBuilder.ts | B | 1 |
| src/context/memory/MemoryResolver.ts | B | 0 |
| src/context/memory/createEdgeClawMemoryProviderFromConfig.ts | B | 0 |
| src/context/memory/edgeclaw-memory-core/src/core/file-memory.ts | B | 1 |
| src/context/memory/edgeclaw-memory-core/src/core/general-projects.ts | B | 0 |
| src/context/memory/edgeclaw-memory-core/src/core/index.ts | B | 0 |
| src/context/memory/edgeclaw-memory-core/src/core/pipeline/heartbeat.ts | B | 1 |
| src/context/memory/edgeclaw-memory-core/src/core/retrieval/reasoning-loop.ts | B | 0 |
| src/context/memory/edgeclaw-memory-core/src/core/review/dream-review.ts | B | 2 |
| src/context/memory/edgeclaw-memory-core/src/core/skills/llm-extraction.ts | B | 18 |
| src/context/memory/edgeclaw-memory-core/src/core/storage/sqlite.ts | B | 11 |
| src/context/memory/edgeclaw-memory-core/src/core/trace-i18n.ts | B | 0 |
| src/context/memory/edgeclaw-memory-core/src/core/types.ts | B | 0 |
| src/context/memory/edgeclaw-memory-core/src/core/utils/id.ts | B | 0 |
| src/context/memory/edgeclaw-memory-core/src/core/utils/text.ts | B | 4 |
| src/context/memory/edgeclaw-memory-core/src/index.ts | B | 0 |
| src/context/memory/edgeclaw-memory-core/src/message-utils.ts | B | 1 |
| src/context/memory/edgeclaw-memory-core/src/service.ts | B | 2 |
| src/context/memory/edgeclaw-memory-core/ui-source/app.js | B | 20 |
| src/context/memory/edgeclaw-memory-core/ui-source/index.html | B | 0 |
| src/context/memory/edgeclaw-memory-core/ui-source/trace-i18n.js | B | 0 |
| src/context/projection/MessageProjector.ts | B | 0 |
| src/context/prompt/PromptAssembler.ts | B | 0 |
| src/context/prompt/PromptContributionRegistry.ts | B | 0 |
| src/context/prompt/registerExtensionPromptContributions.ts | B | 0 |
| src/context/protocol/types.ts | B | 0 |
| src/context/recovery/ContextOverflowRecovery.ts | B | 0 |
| src/pilot/config/PilotConfigStore.ts | B | 4 |
| src/pilot/config/classifyChanges.ts | B | 0 |
| src/pilot/config/hash.ts | B | 0 |
| src/pilot/config/index.ts | B | 0 |
| src/pilot/config/loadPilotConfig.ts | B | 3 |
| src/pilot/config/merge.ts | B | 0 |
| src/pilot/config/optionalFeature.ts | B | 0 |
| src/pilot/config/parseGatewayConfig.ts | B | 0 |
| src/pilot/config/parseMemoryConfig.ts | B | 0 |
| src/pilot/config/parseModulesConfig.ts | B | 2 |
| src/pilot/config/parseRunPolicyConfig.ts | B | 0 |
| src/pilot/config/parseToolsConfig.ts | B | 1 |
| src/pilot/config/redact.ts | B | 0 |
| src/pilot/config/sdkSessionSettings.ts | B | 1 |
| src/pilot/config/types.ts | B | 0 |
| src/pilot/config/updateLocalSettings.ts | B | 5 |
| src/pilot/config/webSearchProviders.ts | B | 0 |
| src/pilot/index.ts | B | 0 |
| src/pilot/paths.ts | B | 3 |
| src/pilot/writablePaths.ts | B | 1 |
| src/sop/staffdeck/SopAgentLoop.ts | B | 4 |
| src/sop/staffdeck/SopNodeSessions.ts | B | 2 |
| src/sop/staffdeck/SopStateStore.ts | B | 7 |
| src/sop/staffdeck/StaffDeckSopClient.ts | B | 3 |
| src/sop/staffdeck/StaffDeckSopControlPlane.ts | B | 0 |
| src/sop/staffdeck/StaffDeckSopDefinitions.ts | B | 1 |
| src/sop/staffdeck/StaffDeckSopDiscoveryClient.ts | B | 2 |
| src/sop/staffdeck/index.ts | B | 0 |
| src/sop/staffdeck/types.ts | B | 0 |
| src/status/agentStatus.ts | B | 0 |
| src/tool/scheduler/ConcurrentToolScheduler.ts | B | 0 |
