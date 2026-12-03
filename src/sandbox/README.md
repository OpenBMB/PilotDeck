# Session execution

Trusted Gateway composition resolves per-session filesystem, environment and
tool grants, then binds tools and services to an isolated execution provider.

- [Manager](SessionExecutionManager.ts) owns leases and generations.
- [Identity store](SessionExecutionIdentityStore.ts) persists restart bindings.
- [Services](SessionExecutionServices.ts) bind stdio MCP and LSP to the guest.
- [OpenShell provider](openshell/OpenShellProvider.ts) owns sandboxes and SSH.
- [Checkpoint adapter](openshell/RemoteCheckpointWorkspace.ts) operates on the
  private guest workspace while retaining host-owned checkpoint records.

No model or Gateway wire payload selects a provider or supplies trusted policy.
Native sessions keep their existing behavior when execution is unconfigured.
Storage reuse restores files, not running processes. Identity ownership assumes
a single host and local PID namespace.

Read [the canonical reference](../../docs/architecture/session-openshell.md).
Validate with the session-execution/provider tests and opt-in OpenShell live tests.
