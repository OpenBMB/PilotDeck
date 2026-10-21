# F2-F4 frozen protocol contract

## Version and evidence

ACP package `@agentclientprotocol/sdk@2.0.0`, stable protocol `1`; experimental/v2 is outside this profile. A2A package `@a2a-js/sdk@1.3.0`, native protocol `1.0`, JSONRPC. Do not use `compat/v0_3` wire names or discriminators. Reference installation: `/tmp/pilotdeck-gap-acceptance-20261021-E/tools/node_modules`. References below are relative to its `@a2a-js/sdk/dist/`.

- `a2a-CJdXl9vi.d.ts`: Part, Message, TaskStatusUpdateEvent, TaskArtifactUpdateEvent, historyLength on SendMessageConfiguration/GetTaskRequest (locate named symbols rather than relying on packaging offsets).
- `index.js`: native Part/Message/StreamResponse codecs; `server/index.js`: JsonRpcTransportHandler, ResultManager and DefaultRequestHandler. Installed declarations, codecs and actual reference behavior are evidence; a package version is not a protocol version.
- Same frozen spec commit `173695755607e884aa9acf8ce4feed90e32727a1` was retrieved directly: `specification/a2a.proto` (Part 224, status/artifact 296/308), `docs/specification.md` sections 3.1.2, 3.1.6, 3.2.4 and line 2949. Local read-only copies `/tmp/C-F4-a2a.proto`, `/tmp/C-F4-a2a-spec.md`.
- ACP load: `session/load({sessionId,cwd,mcpServers})`, same session identity; initialize advertises `agentCapabilities.loadSession: true` only when wired. Load emits saved conversation via session/update before the response. Restoration is conversation plus fresh execution bindings, not resuming old promises or replaying tools. Use current project permission/MCP checks; corrupt, incompatible or wrong-project state must fail before a new prompt.

## Complete native Part wire

Exactly one content key per Part. Optional common fields are `filename`, `mediaType`, JSON-object `metadata`. Message and Artifact additionally support `extensions`; Part has no standard extensions field. Existing tolerated extra fields are not new advertised protocol extensions.

```json
[
  {"text":"hello","mediaType":"text/plain"},
  {"data":{"answer":42,"items":[true,null]},"mediaType":"application/json"},
  {"raw":"AAEC/w==","filename":"bytes.bin","mediaType":"application/octet-stream"},
  {"url":"https://reference.invalid/file.pdf","filename":"file.pdf","mediaType":"application/pdf"}
]
```

`data` is any JSON value, including arrays, scalars and null. Reject undefined, nonfinite numbers, cycles and non-JSON objects at the runtime boundary. `raw` is base64 bytes on the wire, never Buffer JSON or SDK `$case` objects. Reject invalid base64 rather than accepting Node's permissive partial decode. URL content stays a reference; no URI fetch, media decode or inferred generation capability. Preserve every original payload, part index, filename/mediaType/metadata, message/artifact identities and ordering alongside any explicit model-facing text projection. A placeholder alone is insufficient content preservation.

ProtoJSON bytes parsers accept standard **or URL-safe** base64, **with or without padding** ([ProtoJSON format](https://protobuf.dev/programming-guides/json/), bytes mapping). Thus `AAEC/w==`, `AAEC_w==`, `AAEC/w`, `AAEC_w` are all valid input; preserve the original wire value alongside any model projection. Encoder output may use standard padded base64. Canonical-only parser regex would incorrectly narrow the standard. Still reject invalid alphabet, padding and impossible length.

Known reference codec limitation: `Part.fromJSON({data:null})` drops content because its `isSet` rejects null. The declaration explicitly allows null. PilotDeck must preserve null; the independent test records the frozen codec limitation and does not redefine the standard around it. The codec also coerces some malformed values and picks a oneof by priority, so it is not a runtime validator.

Known reference history limitation: DefaultRequestHandler treats negative historyLength as zero (`<= 0`) rather than rejecting it. The initial C reference test expected rejection and failed once; corrected reference observation retains this behavior explicitly. This does not relax PilotDeck's public runtime validation.

## Messages, status, artifacts and history

Native roles are `ROLE_USER` and `ROLE_AGENT`. Server Message requires its real contextId; taskId only when associated with a task. A direct Message remains a message. Task status.message, history messages and artifacts are separate sources, even if their text is identical. Preserve original identities/positions; do not flatten/deduplicate by text or count status.message twice as a new output artifact.

Task artifacts are current snapshots, keyed by artifactId within taskId. Status.message is the current status-associated message. History is an ordered list of task interactions, not arbitrary events, all context messages or only artifacts. A persisted status.message can also appear once in history by messageId, as the reference ResultManager does. Missing old fields must remain explicitly unavailable/omitted; never invent history from current artifacts.

`historyLength` applies to both SendMessage.configuration and GetTask: absent means no client-imposed limit (server may return fewer); zero returns no messages; positive integer N returns at most the most recent N, retaining chronological order. A negative, fractional, nonfinite or nonnumeric value must reject. Limits do not trim authoritative storage. Cold queries use A's original durable facts and must match the warm view. A query supplies no new execution permission.

There is no standard authoritative token/cost usage field in these core payloads. Metadata called tokens/cost/usage is opaque remote metadata, not local/provider accounting. Keep usage unavailable unless a separately documented authoritative source actually exists; missing usage is not zero.

## Methods and reference transport API

| JSONRPC method | Params | Result |
| --- | --- | --- |
| SendMessage | `{message,configuration?,metadata?}` | `{task:Task}` or `{message:Message}` |
| GetTask | `{id,historyLength?}` | Task directly |
| CancelTask | `{id,metadata?}` | Task directly |
| SendStreamingMessage | same as SendMessage | SSE JSONRPC results containing exactly one of task/message/statusUpdate/artifactUpdate |
| SubscribeToTask | `{id}` | same SSE event wrapper; no new business send |

Followup is SendMessage with taskId (and consistent contextId) on a new user message. No invented Followup RPC. Agent Card discovery is GET `/.well-known/agent-card.json`, supportedInterfaces include `{url,protocolBinding:"JSONRPC",protocolVersion:"1.0"}`. `capabilities.streaming` gates streaming/subscribe. Unimplemented push notification/ListTasks/extended-card methods must not be advertised as implemented; explicit unsupported responses are separate from chosen F2-F4 methods.

Reference imports: root codecs `Part/Message/Task/StreamResponse/SendMessageRequest` have `.fromJSON(wire)` and `.toJSON(native)`; native oneof is `{content:{$case:"raw",value:Buffer}}` or `{payload:{$case:"task",value:Task}}`. These internal shapes do not go on the wire. Client import `@a2a-js/sdk/client`: `new ClientFactory().createFromAgentCard(nativeCard)` or `.createFromUrl(baseUrl)`, then `.sendMessage(nativeRequest)`, `.getTask(nativeGetRequest)`, `.cancelTask(nativeCancelRequest)`, `.sendMessageStream(nativeRequest)`, `.resubscribeTask(nativeSubscribeRequest)`. Streaming methods return AsyncGenerator of native StreamResponse. Use codec constructors to populate native defaults. Factory transport override uses `JsonRpcTransportFactory({fetchImpl})`. RequestOptions carries signal/headers as declared by the installed client types.

Reference server import: `new DefaultRequestHandler(card,taskStore,executor)`, `new JsonRpcTransportHandler(handler)`, `new ServerCallContext({requestedVersion:"1.0"})`. `.handle(rpcBody,context)` returns a JSONRPC response or AsyncGenerator of JSONRPC responses. HTTP host serializes each generator item as `data: <JSON>\n\n` with `text/event-stream`; unary response is JSON. Executor publishes `AgentEvent.task/message/statusUpdate/artifactUpdate` with native codec objects. Reference InMemoryTaskStore is for test peer only, never a replacement for PilotDeck durable ownership.

## Stream and completion rules

- Native A2A 1.0 TaskStatusUpdateEvent has **no `final` field**. That field belongs to v0.3. Task terminal states: COMPLETED, FAILED, CANCELED, REJECTED. INPUT_REQUIRED/AUTH_REQUIRED are interrupted and allow followup; WORKING/SUBMITTED are nonterminal. A clean EOF alone cannot certify completion.
- Artifact update is `{taskId,contextId,artifact,append?,lastChunk?,metadata?}`. Same artifactId + append true appends parts in event order; append false/absent replaces that artifact's content. New artifactId creates another artifact without replacing siblings. lastChunk true finishes only that artifact, not the task. Test replace, append, replace again, append lastChunk and terminal status independently.
- Reference ResultManager appends whole parts; it does not concatenate arbitrary data values or decode media. Source/event flags survive any accumulated snapshot. Duplicate terminal delivery must not cause duplicate finite consumption.
- Stream pattern is a standalone Message or a task lifecycle with Task before its deltas; preserve task/context identities. Different tasks sharing context remain isolated. Malformed/mismatched events fail explicitly. Spec section 3.1.2 states Task then status/artifact deltas; its streaming guidance also permits an optional final Task snapshot before close (line 2949). Accept a same-identity final Task snapshot only at the end, not arbitrary repeated Tasks. That guidance describes streams closing on terminal or interrupted states; clean INPUT_REQUIRED/AUTH_REQUIRED close is a known waiting outcome, not business completion or unknown. The core subscribe section requires terminal close and permits nonterminal subscription; keeping interrupted subscriptions open remains valid. Reference SDK currently keeps some interrupted buses alive. Record these textual/reference differences without inventing a `final` field.
- SubscribeToTask first yields the current Task and future updates if available. The reference rejects terminal-task resubscribe. It provides neither arbitrary event replay nor a cursor contract. Post-restart read is GetTask/history; do not manufacture a stream replay from history.
- Disconnect, abort, deadline and malformed/incomplete stream retain unknown remote outcome unless a valid terminal was observed. Do not automatically SendMessage again. Local unsubscribe/dispose is not remote CancelTask; explicit cancel uses the existing cancellation owner. Await writes/backpressure; stop resources on EOF, cancel and dispose.

## Independent verification

`tests/adapters/a2a/C-F4-fixtures.ts` contains literal native-wire fixtures, including null, binary bytes, references and malformed counterexamples. `C-F4-reference.spec.ts` checks the frozen codecs/real reference handler independently; `C-F4-content.spec.ts` checks the actual E mapper. Server/SDK tests will be registered when their real public interfaces land. No live provider request is needed for these checks. Contract and fixture completion alone do not establish F2-F4 delivery.
