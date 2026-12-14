# Agent execution

Runs model/tool turns, continuation and recovery. It publishes execution events; transport-specific rendering belongs to adapters.

Entry points: [index.ts](index.ts), [AgentLoop.ts](loop/AgentLoop.ts).

`AgentLoop` owns turn sequencing, routing, recovery and event delivery. [prepareModelRequest.ts](loop/prepareModelRequest.ts) assembles each request through narrow context, tool-list and capability dependencies. It takes a fresh tool projection, applies ask/plan and interaction constraints, preserves message/tool pairing, passes Python runtime awareness into context preparation, and materializes media before adding the current plan reminder. Cache plans fingerprint the final effective system prompt and messages sent to the model. Budget previews use the same preparation path without instruction lifecycle events.

Within one loop iteration, runtimes supporting staged preparation resolve each history candidate once for budgeting and dispatch. Compaction candidates and later iterations get fresh inputs. Route projections reuse those inputs while updating model identity and cache policy; changed routes are budgeted even when their context limits match. Legacy context runtimes and subclasses overriding `prepareForModel` retain their existing preparation calls. Cancellation propagates through preparation and routing before model dispatch.

Todo guidance is captured once per request attempt and appended as synthetic `todo_reminder` context after media preparation and before the plan-mode reminder. Its text and trigger policy are unchanged; changing Todo progress does not rewrite system instructions or persisted history. Stable application prompt addenda retain their system-prompt behavior.

A failed model response has one retry budget shared with the router and streaming transport. The default is five retries after the initial attempt, overridden by the selected provider's `retry.streamMaxRetries`. Recoverable disconnects, unknown finish reasons, empty responses and malformed tool calls consume this budget. Partial tool batches are discarded together. Corrective prompts can request smaller file edits and preserve earlier completed work. A new tool step starts a fresh budget. Ordinary output-length continuations that produce visible text retain their separate continuation limit.

Tool execution events are drained before results or failures leave the loop. Cancelling during a tool batch persists the actual outcomes of completed tools and pairs calls cancelled before dispatch with an abort result. The turn ends after these results are recorded. Rejections retain their original reason, including falsy values, so every requested tool call receives a paired result during recovery.

The optional `refreshToolCatalog` dependency updates the owning registry before request preparation. Subagents pass their own registry and tool allowlist; refresh cannot expand their permission surface or mutate a parent's active tool batch. A failed refresh retains the previous complete contracts, and cancellation prevents model dispatch.

Use structured todo updates for multi-step work and verify outcomes before reporting completion; todo tool ownership stays in the tool module.

Tests: [tests/agent](../../tests/agent). See the [test guide](../../docs/testing.md) for runner selection.

Focused boundary coverage: [request preparation](../../tests/agent/loop/request-preparation.spec.ts), [tool failure propagation](../../tests/agent/loop/tool-failure-propagation.spec.ts), [model overrides](../../tests/agent/loop/model-override-defaults.spec.ts), and [Python awareness](../../tests/context/python-awareness.spec.ts).
