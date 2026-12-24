# Model providers

Owns the provider catalog, canonical model protocol, provider adapters, streaming and retry/error handling.

Entry points: [ModelRuntime.ts](ModelRuntime.ts), [canonical.ts](protocol/canonical.ts), [streamModel.ts](streaming/streamModel.ts).

Keep provider wire formats separate from transcript metadata and never log credentials or raw private prompts.

[Provider headers](../network/httpHeaders.ts) set a standard User-Agent and preserve explicit provider headers. Do not attach installation, user, device, project, session, or turn identifiers for attribution. Internal routing and usage metadata stays local. Explicit provider body overrides still apply. [Transport tests](../../tests/network/provider-headers.spec.ts) inspect requests to loopback endpoints for all four protocols.

[OpenCode Go](https://opencode.ai/docs/console/go/#where-can-i-use-it) requires an `x-opencode-session` header for conversation routing. Chat requests to `https://opencode.ai/inference/go` and its subpaths reuse an opaque token for the same conversation while this process runs. Requests without a session and connection probes get a fresh token per call, shared by retries. Explicit headers take precedence. These requests reject redirects to keep the token on the Go endpoint.

Media-reference preparation bounds filesystem reads to four at a time by default, reads duplicate paths once per preparation, and preserves message/block order. Abort stops queued work and propagates cancellation; missing files retain their text preview. Request attempts reuse materialized media across route projections without caching it across turns.

[User request classification](protocol/userRequest.ts) distinguishes task-bearing input from injected context and tool results for routing and compaction. Provider wire validation still operates on the complete request, including synthetic context.

Transient transport failures share the [agent recovery budget](../agent/README.md) across stream setup, reads and text continuation. Retry progress reports the consumed retry count and the configured limit. Incomplete event frames and unfinished structured arguments at EOF use the same recovery path. Endpoint and parameter discovery consume a positive retry budget. Setting retries to zero still permits required endpoint and parameter negotiation for compatible gateways.

The stream idle timeout covers the wait for response headers and each subsequent read. Active streams can run beyond one idle interval. SSE streams finish at the provider’s terminal frame, even when the connection stays open. Chat Completions can report trailing token usage before `[DONE]`. Failed HTTP responses keep a bounded diagnostic read, and caller cancellation applies until body consumption finishes.

Google prompt blocks end the response with a content-filter status. A provider-reported malformed or unexpected function call invalidates the entire batch and enters tool-argument recovery. Closing the consumer or ending an attempt releases the Google SDK iterator and cancels its request.

Interrupted text continuations rebuild explicit cache indices from the new message sequence while preserving system/tool cache policy. Requests without cache opt-in remain unmarked; repeated continuations replace their partial-text suffix without changing the original request.

Tests: [tests/model](../../tests/model). See the [test guide](../../docs/testing.md) for runner selection.

Reference: [reasoning settings](../../docs/reasoning-settings.md).
