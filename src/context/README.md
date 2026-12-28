# Model context

Assembles prompts, resolves attachments and memory, accounts for tokens and compacts history.

Entry points: [index.ts](index.ts), [DefaultContextRuntime.ts](DefaultContextRuntime.ts), [PromptAssembler.ts](prompt/PromptAssembler.ts).

Anthropic input counting uses the provider's Messages endpoint with `/count_tokens` appended to the path, preserving query parameters. After HTTP 404 or 405, the runtime uses calibrated or local estimates for that provider, endpoint and model for five minutes. Other failures fall back for the current request only.

Automatic compaction starts at the configured warning threshold (75% by default) and targets 60% of the effective input window. If the assembled request still uses at least 90%, emergency compaction budgets 5% of the live history for the recent tail, subject to complete groups and required anchors. After a successful summary, last-resort pruning removes old groups by estimated token cost and checks the assembled request again. Failed summaries preserve the original history.

The standalone `/compact` command stays in the session queue and cannot be steered into a running turn. It may retry during automatic cooldown. It adds neither a user prompt nor a continuation instruction. Success is reported only after a smaller, sendable checkpoint has been saved. Successful `write_file` calls keep their path and a content placeholder in subsequent model requests. Failed or pending writes, original transcript entries and review data remain intact.

Five consecutive failed summary passes in one turn stop automatic compaction and end the turn with an explicit recovery error, without replacing history. Cooldown skips and cancellations do not count; internal provider retries count as one pass. A successful summary or a new turn resets the count. Manual `/compact` bypasses the retry limit and cooldown.

Context summaries expose category estimates without full prompt payloads. Full diagnostic snapshots require an explicit authenticated request.

Live summary requests preserve the original system prompt, tools, reasoning settings, cache markers and message prefix, then append summary instructions. Forced tool choices are disabled; automatic tool choice remains unchanged, and tool-call responses are rejected rather than executed. Tool payload projection is used only when the complete summary request exceeds its input budget. Fragmented requests clear stale cache markers.

The summary input and its output share the total context window. The chat output reservation applies only to the chat request. Tail planning and generation use the same initial summary allowance, capped at one quarter of the window. Summary requests use the configured model output capability for ordinary compaction, capped at 32,768 tokens, and 4,096 for emergency compaction. If no model capability is available, ordinary compaction falls back to 8,192 tokens. Only standalone summaries request reasoning off where supported or use the lowest supported configured effort on always-thinking models; live summaries inherit conversation settings. Conversation settings stay unchanged. A length stop discards the incomplete text and allows one budget increase per pass, up to twice the initial allowance within model, engine and window limits. The engine rechecks the input fit before retrying and preserves completed fragments. Cancellation skips the failure cooldown.

Python capabilities come from the Gateway's verified runtime snapshot, which also supplies the turn's shell, background-task and MCP environment. The typed `pythonRuntime` field flows through `AgentRuntimeConfig`, `ContextPrepareInput` and `PromptAssembler`; its always-present user-context section survives custom system prompts and context compaction. Only public interpreter/package metadata is included, never the host environment map. During background verification the prompt reports `initializing` without advertising packages. Local command launches and subagents share the original turn's verification even across preference changes.

Prompt assembly reads one fresh extension metadata snapshot, orders commands/skills deterministically, and describes only tools available in that request. Custom prompts skip the extension sections they replace. Retrieved memory is synthetic reference context after conversation history; changing retrieval results does not rewrite the system prefix or persisted history. Memory retrieval uses the latest real user request, excluding compaction notices and prior memory attachments. Retrieval has a 3,000 ms default deadline, configurable with `memory.retrievalTimeoutMs`. Expiry cancels the recall request and its retries. The current request continues without memory and later requests can retry. Cache plans identify the final context before assigning a session generation; previews do not commit generations or consume resets. Provider-reported usage, not local fingerprints, measures actual cache reuse.

`prepareForModelAttempt` is an optional staged interface: resolve external inputs, project a provider/model without new I/O, then commit the dispatched projection's date and final cache plan once. Discarded candidates do not mutate session state. Direct `prepareForModel` calls remain supported. Artifact and instruction preparation honor cancellation; legacy asynchronous callbacks may finish in the background but their results cannot start later preparation stages.

Anthropic cache plans keep up to three recent message breakpoints and reserve a cacheable history anchor before trailing request-only memory, artifact, Todo and plan reminders. Durable synthetic context such as date notices remains part of that history. Providers without explicit cache plans retain their existing automatic-cache behavior.

The context popover requests `includeModelContext=summary` on authenticated message history and receives `contextBreakdown` and the latest completed turn's numeric `lastTurnUsage`. `includeModelContext=true` explicitly requests the full diagnostic snapshot. Normal history reads omit snapshot I/O. Local system/tool/message estimates describe the latest assembled request and can differ from the reported token budget. Cache hit percentages use provider-reported reads divided by uncached input plus cache reads and writes, excluding output. Missing cache statistics remain unavailable rather than becoming zero.

Previous-turn usage also exposes the saved model-loop iteration count as `calls`, excluding transport retries. The popover presents this separately from cumulative cache-read/input totals; both restored history and completion events use the existing turn result without changing transcript storage.

Snapshots atomically replace a private `<transcript>.context.json` sidecar. Readers validate transcript ownership and reject snapshots from an older accepted turn. Session deletion removes the sidecar. Forked sessions without a fresh snapshot show unavailable estimates until their next model request.

Memory capture excludes synthetic runtime references, including task instructions and recalled memory, before selecting the latest user turn. Real task replies and mid-turn guidance remain eligible for the normal indexing pipeline.

Tests: [tests/context](../../tests/context). See the [test guide](../../docs/testing.md) for runner selection.
