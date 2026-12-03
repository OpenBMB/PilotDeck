# Session execution with OpenShell

The local Gateway accepts a trusted `sessionExecution` composition option.
Each session has an isolated OpenShell sandbox, private workspace/home/tmp,
explicit environment dictionary, filesystem grants and tool allow/deny policy.
Configuration is resolved by the application, not accepted from model input.

## Composition

```typescript
const storageRoot = "/var/lib/pilotdeck/private";
const provider = new OpenShellSessionExecutionProvider({
  client, gateway: "pilotdeck", workspace: "default",
  image: "pilotdeck-runtime:latest", executionStorageRoot: storageRoot,
  provisionStorage,
});
const local = createLocalGateway({
  pilotHome, projectRoot,
  sessionExecution: {
    provider, storageRoot,
    async resolveConfiguration({ sessionKey }) {
      const policy = await lookupTrustedPolicy(sessionKey);
      return {
        revision: policy.revision,
        isolation: { network: "deny" },
        filesystem: { readOnly: policy.readOnly, readWrite: policy.readWrite },
        tools: { allow: policy.allowedTools, deny: policy.deniedTools },
        env: policy.env,
      };
    },
  },
});
local.dispose();
await local.disposeExecution();
```

The application supplies the SDK client and `provisionStorage`, which creates
private mount sources on the Docker execution host. Both storage roots must
match. Shared mounts must exist at the same source paths visible to OpenShell.
The guest image needs Node, Python 3, ripgrep and configured service executables.
The host needs the OpenShell CLI and SSH configured for the same gateway/workspace.
The adapter uses a structural SDK interface; opt-in tests use SDK 0.1.10.

Only network denial is implemented. Unsupported resource limits or network
allowance reject startup. Explicit env overrides command/provider values; keep
HOME and TMPDIR consistent with private mounts. Tool denial takes precedence,
including aliases. Allow lists narrow the available project/session tools.
`hostTools` explicitly permits additional host tools and does not sandbox them.
Configuration, project instruction discovery, hooks, models and transcripts
remain on the host.

## Independent subagents

Omitting `sessionExecution.subagents` preserves parent execution inheritance.
Configure its trusted resolver to give each child its own sandbox, private
workspace/home/tmp, environment and tool policy:

```typescript
sessionExecution: {
  provider, storageRoot, resolveConfiguration: resolveParentPolicy,
  subagents: {
    async resolveConfiguration({ parentSessionKey, subagentType, sessionKey }) {
      return {
        revision: "child-v1",
        isolation: { network: "deny" },
        filesystem: { readOnly: ["/shared/source"], readWrite: [] },
        env: { ROLE: subagentType },
        tools: { allow: ["read_file", "glob", "grep"] },
        permissions: {
          mode: "default",
          rules: { allow: [], deny: [], ask: [] },
        },
      };
    },
  },
}
```

The resolver also receives `projectRoot` and `subagentId`. It runs once per
child acquisition; values come from host composition, not the `agent` tool's
arguments. Main's tool policy must permit `agent` to launch a child. A child's
tool policy may differ from the parent's, but built-in subagent presets still
restrict its available tools and read-only behavior. Child permission rules
default to a fresh noninteractive `default` context; they do not inherit parent
allow-session grants or bypass mode. Organization isolation ceilings still apply.

Each child starts its own stdio MCP/LSP services and releases them and its sandbox
on success, cancellation or failure. Checkpoints cover its own workspace and are
recorded under the child session ID. Parent file caches and filesystem attachments
are not inherited into this separate workspace. Files are not copied from the
parent; use explicit shared directory grants when both need the same source.
Private child storage and identity records follow the same retention policy as
other sessions.

## MCP and language servers

Project and plugin stdio MCP servers run separately in each session sandbox.
Guest commands must be installed in the image or accessible through granted
paths. MCP cwd defaults to the private workspace. Environment values pass through
the execution provider and session env overrides. No host execution fallback is
used. HTTP MCP is unavailable under this adapter's network policy.

MCP catalog refresh uses main's contract binding and reapplies session policy and
session exclusions. Stopping a session closes its transports before deleting the
sandbox. Reconnect prepares a fresh guest command.

Plugin `lspServers` entries accept `command`, `args`, `env`,
`extensionToLanguage`, optional `initializationOptions`, `configuration`, and
request/shutdown deadlines. The `lsp` tool exposes definition, references,
implementation and hover with one-based UTF-16 coordinates. Each query owns a
short-lived stdio language-server process. Source paths and returned file URIs
are mapped between the logical workspace and `/workspace`; locations outside
the private workspace are rejected. Language processes use remote filesystem
ports and end when the owning session closes.

## Checkpoints

Private workspace file checkpoints use main's ownership journals, conflict
preview, revalidation, restore/undo and interrupted-operation recovery.
Workspace reads and writes execute remotely; immutable content and operation
records remain under host `pilotHome/checkpoints`. Shared granted directories
are deliberately excluded. Existing size/exclusion rules apply; symlinks and
non-regular files are not automatically restored.

Gateway checkpoint management resolves the session identity, not the host
project directory. Normal list/diff reads saved records without creating a
sandbox; operations needing current files acquire a temporary execution lease
if no Agent session is active. Restore closes the Agent session, rebuilds the
sandbox on demand and releases its temporary lease afterward. Git and generic
filesystem management actions are unsupported for sandbox sessions.

Artifact collection, background tasks and other host-only tools are not
implicitly enabled by remote checkpoints.

## Restart and ownership

The default identity store is `pilotHome/execution-sessions`. Applications can
inject `SessionExecutionOptions.identityStore`. Records include session/project,
provider, storage root, sandboxKey, generation, policy revision and instance
name. Environment dictionaries are not persisted there.

The manager records an instance name before remote creation. A later Gateway
confirms deletion of that instance, increments generation, and reuses private
workspace/home/tmp. Processes and live execution state are not restored.
Changing a policy revision requires `replacesRevision` matching the old revision.
Changing provider, project or storage root is rejected.

A local PID lease prevents two live Gateways sharing one identity store from
owning the same session. Crashed local owners can be reclaimed; malformed leases
and failed remote deletion reject acquisition. This is single-host coordination,
not distributed locking. A crash while reclaiming a lease can leave a
`recovering` directory; acquisition then fails closed and requires operator
inspection before removing that marker. Private storage is retained after disposal; retention
and deletion remain application responsibilities.

## Validation

Run TypeScript checking and focused session, MCP and checkpoint regressions.
`tests/tool/openshell-live.spec.ts` is opt-in through
`PILOTDECK_OPENSHELL_FIXTURE=/absolute/path/fixture.mjs`. Its fixture contract
requires disposable scopes and cleanup. It covers remote tools, directory/env
isolation, stdio MCP/LSP, checkpoint restore/undo, and fresh manager/Gateway
instances reading persisted identities and files. Recovery tests additionally
exercise identity leases, revision admission, and independent-process crashes
during creation and active execution with synthetic providers. The live tests
do not kill and restart an independent Gateway OS process.
