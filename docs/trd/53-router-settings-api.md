# Router settings API

Routing settings use authenticated GET/PUT `/api/config` and POST `/api/config/validate`. Shared snapshot, masking, revision, persistence and error rules are defined by the [configuration API](../model-pool-settings-api.md#configuration-reads-and-writes). A validation request has no write/reload effects; PUT has no dedicated idempotency key.

## Fields

[parseRouterConfig](../../src/router/config/parseRouterConfig.ts) and its [schema](../../src/router/config/schema.ts) define defaults and diagnostics.

| Path | Contract |
| --- | --- |
| router.enabled | Boolean, default true; false bypasses inactive router subconfiguration validation |
| router.mode | `savings` (default) or `edgeCloud`, selected on Auto turns |
| router.edgeCloud.coordinator | Trusted coordinator for the full conversation and worker dispatch. Defaults to router.edgeCloud.local when omitted |
| router.edgeCloud.local | Trusted worker for project work, disclosure review and delivery verification |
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

Configure both worker endpoints before running an Auto turn in this mode. The optional coordinator selection applies only to edge–cloud Auto turns and is independent of `agent.model`. Both the coordinator and the local worker are trusted roles. The coordinator receives the conversation and worker reports, and local workers may inspect private project materials. Choose endpoints trusted for those inputs. Manual model selections follow the ordinary single-model path.

The trusted coordinator dispatches each assignment with `agent({subagent_type, prompt?, sandbox?, delivery?})`. Direct local workers operate in the real project under user permissions. Independent workers can run in parallel, with up to four running workers. The coordinator can suspend inference with `wait_tasks`. Each newly completed, failed or blocked worker returns its own status and summary; a material question wakes the coordinator while unrelated work continues. Routine progress stays in the worker transcript.

A local assignment with `sandbox: "new"` prepares a private workspace. The worker inspects sources, writes selected safe originals or redacted derivatives with `write_material`, and approves the exact outgoing instruction with `finish_preparation` or withholds it. Only an explicit cloud assignment referencing that worker's ID releases its approved prompt and workspace to the chosen endpoint. A standalone public prompt defaults to a report; specify `delivery: "files"` to build in an empty workspace. Standalone or changed outgoing instructions receive a trusted disclosure review. Cloud workers never inherit the private chat.

Cloud files live in a project-local `.pilotdeck/sandboxes/<id>/` workspace. The worker can create, modify, rename or delete working files and verify a disposable copy. Gateway runs a short isolated Node command before offering command tools. macOS uses Seatbelt with `/bin/sh`, Linux uses bubblewrap with private namespaces and `/bin/sh`, and Windows uses a packaged native LPAC broker with `cmd.exe` and a per-command Job Object. All three provide `node` and a disposable copy of the authorized workspace. Missing or blocked isolation leaves file tools available. Linux packages depend on bubblewrap. Standalone Gateways on Ubuntu with restricted user namespaces may require the distribution’s restricted bubblewrap AppArmor profile. Windows source builds can compile the broker with `node resources/command-sandbox/build.mjs` using CMake and Visual Studio C++ tools. The installed desktop ships the matching x64 or ARM64 broker. Use Node scripts for UTF-8 files. On Windows, pass inherited standard streams when a Node script starts another command. Some hosts restrict opening new process I/O handles under LPAC. A report-only authorization disables sandbox edits. The coordinator can pass the returned text and its destination to a direct local worker if the user wants a project file. Additional materials require a coordinator decision: reply with reviewed text using `answer_worker`, cancel, or delegate local preparation referencing the waiting worker and explicitly send the resulting supplement. The waiting worker resumes in the same workspace.

For project delivery the coordinator delegates a local worker referencing the completed cloud worker. It can inspect and verify, report a problem, or copy selected sandbox files to explicit project-relative destinations with `copy_to_project`. Gateway validates paths, permissions and original digests and records actual writes. Completing cloud work alone never changes project files. A subsequent cloud assignment can use a completed workspace for corrections.

Chat cards track dispatch relationships, worker summaries, sandbox files and actual project writes. The Files view reads an individual material or sandbox output through `read_worker_file`. Gateway looks up the path in the worker's journal record and verifies the content digest. Approved inputs and completed cloud outputs share content-addressed storage. For older records the reader can use a matching sandbox copy. Project destinations open in the project editor. Older interrupted tasks retain their original protocol. Endpoint and snapshot checks still apply on recovery.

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
