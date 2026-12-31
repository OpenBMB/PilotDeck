# Model providers

Owns the provider catalog, canonical model protocol, provider adapters, streaming and retry/error handling.

Entry points: [ModelRuntime.ts](ModelRuntime.ts), [canonical.ts](protocol/canonical.ts), [streamModel.ts](streaming/streamModel.ts).

Keep provider wire formats separate from transcript metadata and never log credentials or raw private prompts.

[Prompt cache affinity](../../docs/model-pool-settings-api.md#prompt-cache-affinity) defaults to `prompt_cache_key` on Chat Completions and Responses when a provider omits `cacheAffinity`. Explicit policies, including header routes and opt-outs, take precedence. Anthropic Messages requires opt-in. Only an explicit call scope can request an opaque route. The transport applies it after route selection and body overrides. Keep it out of history, request fingerprints and model metadata. Usage normalization prefers standard cache details and also accepts `prompt_cache_hit_tokens` and `prompt_cache_miss_tokens`.

[Provider headers](../network/httpHeaders.ts) set a standard User-Agent and preserve explicit provider headers. Do not attach installation, user, device, project, session, or turn identifiers for attribution. Internal routing and usage metadata stays local. Explicit provider body overrides still apply. [Transport tests](../../tests/network/provider-headers.spec.ts) inspect requests to loopback endpoints for all four protocols.

[OpenCode Go](https://opencode.ai/docs/console/go/#where-can-i-use-it) requires an `x-opencode-session` header for conversation routing. Chat requests to `https://opencode.ai/inference/go` and its subpaths reuse an opaque token for the same conversation while this process runs. Requests without a session and connection probes get a fresh token per call, shared by retries. A configured header or an explicit cache affinity route using this header takes precedence. These requests reject redirects to keep the token on the Go endpoint.

Media-reference preparation bounds filesystem reads to four at a time by default, reads duplicate paths once per preparation, and preserves message/block order. Abort stops queued work and propagates cancellation; missing files retain their text preview. Request attempts reuse materialized media across route projections without caching it across turns.

[User request classification](protocol/userRequest.ts) distinguishes task-bearing input from injected context and tool results for routing and compaction. Provider wire validation still operates on the complete request, including synthetic context.

Transient transport failures share the [agent recovery budget](../agent/README.md) across stream setup, reads and text continuation. Retry progress reports the consumed retry count and the configured limit. Incomplete event frames and unfinished structured arguments at EOF use the same recovery path. Endpoint and parameter discovery consume a positive retry budget. Setting retries to zero still permits required endpoint and parameter negotiation for compatible gateways.

[Computer Use](../mcp/README.md) adds only selected actions to each request. Chat Completions, Google and unrecognized compatible endpoints append selected schemas to the stable base tool list. This can reduce prefix cache reuse when the selection grows. Supported official OpenAI Responses models use `additional_tools`, DeepSeek Flash uses client `tool_search` on Responses or `tool_addition` on Messages, and supported Claude models use `tool_reference` in directory results.

Set `model.providers.<provider>.models.<model>.capabilities.toolLoading` to `incremental` to force the portable behavior. Compatible services can opt in to `additional_tools` or `tool_search` on `openai-responses`, or `tool_addition` or `tool_reference` on `anthropic`. An explicit unsupported-format HTTP 400 or 422 triggers a retry with incremental loading at the same endpoint before URL discovery continues. The model keeps this setting until configuration reload. Services that silently ignore extensions require explicit configuration. Check provider-reported cache reads to verify actual reuse.

The stream idle timeout covers the wait for response headers and each subsequent read. Active streams can run beyond one idle interval. SSE streams finish at the provider’s terminal frame, even when the connection stays open. Chat Completions can report trailing token usage before `[DONE]`. Failed HTTP responses keep a bounded diagnostic read, and caller cancellation applies until body consumption finishes.

Google prompt blocks end the response with a content-filter status. A provider-reported malformed or unexpected function call invalidates the entire batch and enters tool-argument recovery. Closing the consumer or ending an attempt releases the Google SDK iterator and cancels its request.

Interrupted text continuations rebuild explicit cache indices from the new message sequence while preserving system/tool cache policy. Requests without cache opt-in remain unmarked; repeated continuations replace their partial-text suffix without changing the original request.

Tests: [tests/model](../../tests/model). See the [test guide](../../docs/testing.md) for runner selection.

Reference: [reasoning settings](../../docs/reasoning-settings.md).
