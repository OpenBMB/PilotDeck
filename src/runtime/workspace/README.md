# Workspace execution locations

The Gateway binds a project's workspace tools to its registered location once per session. Local projects retain the existing filesystem, process and PTY implementations. SSH projects use [SshWorkspace](SshWorkspace.ts) and the [Linux Worker](../../../packages/remote-worker/README.md); losing a connection never enables a local fallback.

- [registry.ts](registry.ts) stores SSH profiles and remote project identities under `PILOT_HOME/remote`. A remote project's local directory contains transcripts, checkpoints and caches, not a mirrored working tree.
- [SshWorkspace.ts](SshWorkspace.ts) verifies and installs the pinned executable through system OpenSSH, separates bulk file RPCs from process control and reconciles Worker generations. Selecting a registered SSH project can begin the initial handshake in the background. The first operation joins that handshake. Reconnection stays in the foreground so the caller sees Worker epoch changes.
- [PortForwards.ts](PortForwards.ts) manages explicit loopback-only SSH port forwards and reconnects them without changing their local ports.
- [remoteTools.ts](remoteTools.ts) retains tool schemas and central permission checks while binding file, search, command, task and terminal operations to the server. Unsupported workspace tools are unavailable explicitly.
- [RemoteInstructionDiscovery.ts](RemoteInstructionDiscovery.ts) checks the session’s cached project instructions with one bounded Worker request and preserves desktop guidance and SSH location on failure. Installed integrations, hooks and skills remain desktop-managed.
- [remoteGit.ts](remoteGit.ts) supplies Git execution and review fingerprints. Checkpoint and user-edit entry points remain in [session/checkpoints](../../session/README.md).
- The Web server's `remoteWorkspaces`, `remoteProjectFiles`, `remoteGitRoutes` and `remoteShell` adapters use this same provider. UI file writes still go through Gateway checkpoint coordination.

Execution location and lifetime are independent: a remote file read finishes immediately, a finite job owns a mutation lease through exit, and an interactive terminal retains a PTY until closed or expired. Project task summaries expose retained background job status without granting control to another conversation. The Worker buffers output while the model is idle; polling observes existing processes and never recreates them. Remote terminals decode each pipe across byte pages. Their resume cursors count bytes through the last displayed character, so reconnecting can recover an unfinished UTF-8 character. A cancelled terminal observation closes its process and leaves the last delivered cursor available to read retained output.

See [the remote workspace reference](../../../docs/remote-workspaces.md) for deployment, limits and validation. Tests use isolated metadata roots and synthetic projects. Network tests require an explicit SSH host.
