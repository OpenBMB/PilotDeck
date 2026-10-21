# PilotDeck Protocol Commands

Requires Node >=22.13.0 <23. Install the generated `@pilotdeck/protocols` tarball with your package manager. The package contains compiled runtime code and its local SDK/memory dependencies; no repository checkout or TypeScript loader is required.

Select a project already registered in PilotDeck and configure its model in `PILOT_HOME/pilotdeck.yaml`. These commands use the existing project catalog; an unknown project is rejected. `--project-root` selects the registered project and does not register it.

```sh
pilotdeck-acp --project-root /absolute/project
PILOTDECK_A2A_TOKEN=your-token pilotdeck-a2a --project-root /absolute/project --port 3001 --skills allowed-skill
```

ACP uses newline JSON-RPC on stdout and diagnostics on stderr. Stable protocol 1 supports initialize, session/new, session/load, session/prompt and session/cancel. Load emits saved conversation before returning, checks the original project/workspace and rejects corrupt, incompatible or unresolved history. Permissions and MCP connections are created for the new connection; old tool effects and old promises are not replayed. Older sessions without recorded scope cannot be loaded by this profile.

A2A requires an explicit bearer token and `--skills` allowlist (an empty value allows no skills). It binds the selected project's current permissions and skills. Discovery is `/.well-known/agent-card.json`; JSON-RPC is `/rpc`. Supported native protocol 1.0 methods are SendMessage, GetTask, CancelTask, SendStreamingMessage and SubscribeToTask. Followup is SendMessage with the existing taskId/contextId. Each task uses its own original PilotDeck session; task history and state are read from native committed facts after restart.

Text, JSON data (including null), inline base64 bytes and URI references are preserved. Resources are not fetched or decoded automatically. `historyLength` omitted returns available history, zero omits it, and N returns the latest N messages in original order. SSE unsubscribe does not cancel business execution. Query after disconnect; do not automatically resend. Subscribe returns the current task and future events, without arbitrary replay. Interrupted tasks end the stream and accept a followup.

Tool approval uses the explicit PilotDeck profile: INPUT_REQUIRED status.message contains a data Part with type `pilotdeck.permission`, requestId and allow/deny choices. Send a new user Message to the same task with request metadata `permissionDecision: {requestId, decision: "allow" | "deny"}`. Decisions are single use and are never remembered. Request metadata may include projectRoot/skillIds to narrow the configured scope. The Agent Card grants no permissions.

An unresolved native execution retains its last-known state with Task metadata `pilotdeck: {execution: "result_unknown", reason}`. It does not authorize continuation. Missing provider usage remains unavailable. Push notification administration, ListTasks and extended cards are not advertised. Windows and older sidecar compatibility are deferred.

Build in an isolated checkout, then run `node scripts/prepare-protocol-package.mjs /absolute/built-source /absolute/new-package-directory` and `npm pack` in the generated directory. This creates a local installable artifact; publishing is a separate action.
