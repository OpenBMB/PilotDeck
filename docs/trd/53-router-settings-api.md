# Router settings API

Routing settings use authenticated GET/PUT `/api/config` and POST `/api/config/validate`. Shared snapshot, masking, revision, persistence and error rules are defined by the [configuration API](../model-pool-settings-api.md#configuration-reads-and-writes). A validation request has no write/reload effects; PUT has no dedicated idempotency key.

## Fields

[parseRouterConfig](../../src/router/config/parseRouterConfig.ts) and its [schema](../../src/router/config/schema.ts) define defaults and diagnostics.

| Path | Contract |
| --- | --- |
| router.enabled | Boolean, default true; false bypasses inactive router subconfiguration validation |
| router.mode | `savings` (default) or `edgeCloud`, selected on Auto turns |
| router.edgeCloud.local | Trusted provider/model for full context, coordination, disclosure review and local workers |
| router.edgeCloud.cloud | Provider/model for delegated cloud workers |
| router.scenarios.default | Configured provider/model reference |
| router.tokenSaver.judge | Configured judge model |
| router.tokenSaver.enabled | Boolean, default true; disabled settings are retained |
| router.tokenSaver.defaultTier | Name present in the nonempty tiers map |
| router.tokenSaver.tiers.<name>.model | Configured model reference; each tier is an object |
| router.tokenSaver.tiers.<name>.description | String; built-in description when omitted |
| router.tokenSaver.subagent.policy | skip or judge |
| router.tokenSaver.judgeTimeoutMs | Positive integer milliseconds |
| router.tokenSaver.cacheAwareSwitching.minSavingsRatio | Minimum fractional input savings required to switch an eligible prior model; defaults to 0 |
| router.stats.enabled | Boolean, default true |
| router.stats.modelPricing.<provider/model>.input | Finite nonnegative input price |
| router.stats.modelPricing.<provider/model>.output | Finite nonnegative output price |
| router.stats.modelPricing.<provider/model>.cacheRead | Finite nonnegative cache-read price |
| router.stats.modelPricing.<provider/model>.unit | Optional currency: USD or CNY per million tokens; no currency conversion |
| router.stats.baselineModel | Configured {provider, model} reference; supported legacy provider/model strings are normalized |

The existing wire values for unit are `$/\u767e\u4e07 Token` and `\u00a5/\u767e\u4e07 Token` (JSON escapes shown). Omission means USD for display without rewriting YAML. Do not translate these protocol literals or infer a cacheWrite backend field. Pricing keys must reference configured models. Prices retain their configured currency, and Auto compares input costs only within one currency.

The baseline model takes precedence over scenarios.default for unrouted cost comparison. agent.subagents.default belongs to agent configuration: inherit or omission uses agent.model; an unresolvable explicit value produces a warning and inherits rather than becoming fatal. judge policy sends subagents through Token Saver; skip bypasses that decision.

## Edge–cloud delegation

Both roles must be selected before an Auto turn can run in this mode. The local role is a trust designation. Choosing a network provider for it sends the complete conversation and locally inspected material to that provider. Manual model selections follow the ordinary single-model path.

The coordinator inspects workspace files, chooses workers, supplies a task and names its deliverables. A separate inference on the trusted endpoint reviews the exact outgoing assignment, material contents and filenames. Invalid or negative decisions withhold dispatch. Requests for further material repeat this check. While user guidance is pending, cloud workers wait before the next provider call. Once an adjustment is applied, the next call requires fresh local approval of the existing assignment and its released materials. The cloud worker starts with a fresh message history. Uploaded attachments, workspace paths, parent instruction files, environment variables, credentials, MCP tools and other workers' histories are excluded from that history. An endpoint selected for either role stays fixed throughout its calls.

A local worker can inspect other project files through scoped project read tools, subject to the current project permission rules. A cloud worker sees only its reviewed assignment and released inputs. The coordinator can send a reviewed update to the same worker during execution or revision. Worker guidance is checkpointed and acknowledged after it enters the worker transcript. A withheld release can be revised and reviewed again without discarding staged work.

Workers stage UTF-8 outputs under `.pilotdeck/sandboxes/<task-id>/workspace` within the current project. Material preparation supports UTF-8 text and excerpts, metadata-stripped PNG/JPEG images and locally extracted PDF text. Workspace commands use a temporary copy with operating-system-enforced isolation. macOS uses sandbox-exec and Linux requires bubblewrap; platforms without a supported runner offer scoped file tools. A task may declare specific files or grant new project-relative output directories. The worker chooses the layout inside those directories, and the coordinator can name required files within the same grant. Existing files require an individually declared and reviewed original. Staging is bounded to 128 files and 8 MiB per task. The coordinator can inspect the actual staged file list before acceptance. Isolated commands that take more than five seconds return control to the worker. It can collect or cancel the command, or receive a reviewed adjustment while waiting. Each command has a five-minute wall-clock limit. Verification commands use a disposable snapshot. The coordinator can require a passing check on the current snapshot. Acceptance checks project write permissions and each destination's original hash, and records edits in file history.

The chat displays a collaboration card for turns explicitly marked by this mode. It shows the coordinator and each worker, approved sandbox files, successful worker file reads included in a cloud request that received a response, update receipts and staged or published outputs. A completed worker proposal awaits local acceptance. The card opens the same execution detail as other subagents. History uses persisted turn events independently of the current router setting; earlier unmarked turns retain their original presentation.

The Gateway keeps the parent turn open during worker execution. A worker result, material request or user adjustment wakes the coordinator. The coordinator can list and inspect attachments supplied with an adjustment as well as initial uploads. Independent tasks may overlap in time, dependent tasks start after acceptance, and cancellation revokes an outstanding proposal. The chat links each worker to its own execution transcript. Workers can report progress and questions. Waiting for materials frees an execution slot; answering reacquires one before continuing. A restarted Web Gateway automatically continues an interrupted Auto delegation if the trusted endpoints still match and no pending user input takes precedence. Recovery uses the same task ID, the assignment, update receipts, approved input snapshots and verified staged files. An interrupted model call or command starts from that checkpoint. An explicit stop ends the task. Other hosts can use recover_task in the original Auto conversation. Completed and partially published proposals are checked against current project files before acceptance.

## Candidate order and failover

Auto uses the same candidate order when the preferred model cannot handle the request and when an eligible failure occurs before output. It starts with the judged tier, followed by each higher configured tier in Simple, Medium, Complex, and Reasoning order. Custom tier names follow the standard tiers in declaration order. If the route has no judged tier, its preferred model comes first, followed by all configured tiers. Each provider/model pair appears once.

The model pool follows the configured tiers. Models assigned exclusively to lower tiers are excluded from pool recovery for that request. Auto checks streaming, system prompt, tool and media compatibility before dispatch. Within each currency, pool models with complete configured input and output prices are ranked by the sum of those unit prices, representing equal quantities of input and output tokens. The currency positions follow the stable provider/model ordering, and models without complete prices come last.

For pre-output failover, a confirmed endpoint or shared credential failure excludes the affected provider for the rest of the turn. Model-specific errors exclude the failed model. When healthy candidates cannot carry the request's media, Auto can probe one compatible candidate with an open circuit before considering text placeholders. It can also probe one remaining candidate if all circuits are open. A target stays preferred on subsequent calls in the same AgentLoop run while it meets the request requirements, including continuations after an output limit.

Across user turns, Auto compares the input cost of the judged tier's preferred model against the last call that completed with an answer or tool call. Output truncated by the model's length limit does not replace this observation. Both models must meet the request requirements, the previous model must be assigned to the judged tier or a higher tier, and their input prices must be comparable. Auto uses a price configured for the exact provider and model ID or a matching built-in price. Without two comparable input prices it follows the judged tier. It estimates the previous model's input cost using the observed cache hit ratio. A zero or unreported cache read is estimated at full input price. Auxiliary calls have their own session observations. Manual selections and disabled routing use a single target.

The Router checks oversized inline images against the target model's byte and format limits after attempting compression. Candidate selection, cost comparison and dispatch share this rule. If the image count still exceeds the target's limit, recent messages take priority over older images. The outgoing request retains message order and the transcript retains the original media.

Configuration saves preserve the legacy `router.fallback` and `router.tokenSaver.cacheAwareSwitching.enabled` fields. Auto ignores these fields silently. Model reference changes leave the retired list untouched.

## Consistency and errors

- Raw YAML must parse to an object and preserves complete configuration sections. Structured config restores masked secrets and validates references before writing/reload.
- withPilotDeckConfigWrite serializes changes. A stale baseRevision returns 409 CONFIG_CONFLICT/currentRevision. Do not invent a fixed HTTP/reload timeout; the reloader and Gateway own that policy.
- A provider/model rename atomically updates scenarios, judge, tiers, pricing keys and baselineModel along with other consumers. Display-only renames do not rewrite references. Preserve prices; reject referenced deletions with 409 MODEL_IN_USE.
- Syntax/type/reference/mask failures return 400; write/reload exceptions return 500. Parser diagnostics include ROUTER_ENABLED_INVALID, ROUTER_REF_FORMAT, ROUTER_REF_PROVIDER_NOT_FOUND, ROUTER_REF_MODEL_NOT_FOUND, ROUTER_TOKEN_SAVER_DEFAULT_TIER_UNKNOWN and ROUTER_TOKEN_SAVER_SUBAGENT_POLICY_INVALID.
- A successful save returns the reread disk snapshot and broadcasts pilotdeck:config-broadcast. Never fabricate a success snapshot after failure.

Implementation: [RouterRuntime](../../src/router/RouterRuntime.ts), [configuration service](../../ui/server/services/pilotdeckConfig.js), [settings hook](../../ui/src/hooks/usePilotDeckConfig.ts), [pricing](../../src/router/utils/modelPricing.ts). Validate through [router tests](../../tests/router) and [configuration route tests](../../ui/server/routes/config.test.js), including disabled routing, invalid tiers, rename/reference synchronization, price units and revision conflicts.
