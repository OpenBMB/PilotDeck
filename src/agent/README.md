# Agent execution

Runs model/tool turns, continuation and recovery. It publishes execution events; transport-specific rendering belongs to adapters.

Entry points: [index.ts](index.ts), [AgentLoop.ts](loop/AgentLoop.ts).

`AgentLoop` owns turn sequencing, routing, recovery and event delivery. [prepareModelRequest.ts](loop/prepareModelRequest.ts) assembles each request through narrow context, tool-list and capability dependencies. It takes a fresh tool projection, applies ask/plan and interaction constraints, preserves message/tool pairing, passes Python runtime awareness into context preparation, and materializes media before adding the current plan reminder. Cache plans fingerprint the final effective system prompt and messages sent to the model. Budget previews use the same preparation path without instruction lifecycle events.

Within one loop iteration, runtimes supporting staged preparation resolve each history candidate once for budgeting and dispatch. Compaction candidates and later iterations get fresh inputs. Route projections reuse those inputs while updating model identity and cache policy; changed routes are budgeted even when their context limits match. Legacy context runtimes and subclasses overriding `prepareForModel` retain their existing preparation calls. Cancellation propagates through preparation and routing before model dispatch.

Todo guidance is captured once per request attempt and appended as synthetic `todo_reminder` context after media preparation and before the plan-mode reminder. Its text and trigger policy are unchanged; changing Todo progress does not rewrite system instructions or persisted history. Stable application prompt addenda retain their system-prompt behavior.

Tool execution events are drained before results or failures leave the loop. Rejections retain their original reason, including falsy values, so every requested tool call receives a paired result during recovery.

The optional `refreshToolCatalog` dependency updates the owning registry before request preparation. Subagents pass their own registry and tool allowlist; refresh cannot expand their permission surface or mutate a parent's active tool batch. A failed refresh retains the previous complete contracts, and cancellation prevents model dispatch.

Use structured todo updates for multi-step work and verify outcomes before reporting completion; todo tool ownership stays in the tool module.

In edge–cloud Auto, [CollaborationRun](collaboration/CollaborationRun.ts) runs a trusted dispatcher. It delegates a prompt to a local or cloud worker and collects their reports. The dispatcher explicitly requests preparation, cloud execution and any local writeback. Workers exchange status and summaries, and cloud commands stay inside a scoped workspace. The [routing contract](../../docs/trd/53-router-settings-api.md#edgecloud-delegation) describes execution, permissions and recovery.

Tests: [tests/agent](../../tests/agent). See the [test guide](../../docs/testing.md) for runner selection.

Focused boundary coverage: [request preparation](../../tests/agent/loop/request-preparation.spec.ts), [tool failure propagation](../../tests/agent/loop/tool-failure-propagation.spec.ts), [model overrides](../../tests/agent/loop/model-override-defaults.spec.ts), and [Python awareness](../../tests/context/python-awareness.spec.ts).
