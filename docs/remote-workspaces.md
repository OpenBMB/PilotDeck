# Remote Linux workspaces

Create Project uses one source-location menu for **This computer**, saved SSH hosts and **Add remote host**. Desktop uses the system folder dialog for local projects, onboarding, Git clone destinations and the default workspace directory. The current path is the starting location when supported by the OS. Cancel preserves the draft. If the native picker is unavailable or fails to open, the in-app browser handles that same local directory.

Web clients browse directories on the PilotDeck server. SSH projects always use the in-app browser for the selected connection, including immediately after connecting a new host. An SSH project binds a connection profile to one canonical Linux directory. The shared folder picker provides column navigation, breadcrumbs, search, hidden entries, refresh and folder creation. Remote directory identities are normalized absolute paths (the filesystem root is `/`); links to an already displayed directory collapse the column chain to that directory. Remote entries include files; selecting a file shows a read-only text or raster-image preview, while confirmation always chooses a directory. Failed navigation retains the last valid path/listing together and disables confirmation until navigation succeeds. Recent folders and favorites are scoped to the user and remote connection. Existing local projects and transcripts retain their identities; local display names are stored in project metadata without renaming directories.

In directory selection mode, entering a new folder name previews the child path. **Use this folder** or Enter creates the directory and returns its canonical path to the calling form. Escape or the inline cancel button discards the draft. A conflict or creation failure keeps the draft open. The SSH picker requests exclusive creation through `fs.mkdir` so a concurrent creation cannot silently select an existing directory.

Folder-picker previews never execute HTML or SVG. Text is limited to 128 KiB and supported raster images to 2 MiB; files larger than 10 MiB and unsupported binary files show metadata only. The picker works before project registration through the authenticated connection's filesystem RPC.

## Requirements and deployment

Remote targets: Linux x64 or ARM64 with SSH access, a writable home directory, `/bin/sh` and standard utilities (`uname`, `cat`, `mkdir`, `chmod`, `mv`, `sha256sum`, `cut`). Git and application-specific tools must already be available when used. The Worker itself needs neither Node.js, Python, tmux nor a package manager on the server.

Authentication uses system OpenSSH, including configured aliases, identities, agents, ports and jump hosts. This version uses batch authentication: establish first-use host trust and unlock encrypted keys through the user's existing SSH/agent workflow before connecting. PilotDeck does not disable host-key verification or store passwords/private-key contents. The optional identity field accepts absolute paths on the executing desktop platform, including Windows paths. Desktop's dedicated native private-key picker starts in `.ssh`, permits extensionless files and returns only a path; it never creates an upload or reads key contents. Browser clients can enter a path on the host running PilotDeck.

Windows Desktop puts the installed Windows OpenSSH client ahead of bundled Git's SSH on its runtime PATH, so SSH profiles and the Windows `ssh-agent` service use the same client implementation. Install the Windows OpenSSH Client optional feature when using that service. The bundled Git/Git Bash commands remain available.

Saved hosts expose Edit and Delete in the location menu. Projects reference immutable connection IDs. Renaming a host updates the independent `project @ host` label without changing project names, paths, transcripts or transports; local projects identify the executing computer by its hostname. Transport edits are for repairing access to the same server, not moving a project to a different server/account. The edit endpoint verifies the candidate SSH connection and all registered project directories before replacing the profile. An explicit SSH-account change with referenced projects is rejected. Current owners retain their connection; the Gateway refreshes affected sessions on a subsequent turn after current turns and finite background writers finish. Obsolete transports are retired when their last owner and pending RPC release them; display-name changes reuse the current transport. SSH failures never select local execution.

Deleting a connection with registered projects returns `409 CONNECTION_IN_USE` and the project names/paths. Removing a project releases its local remote registration; deleting an unreferenced connection removes only the profile, never remote files. Connection edits, deletion and project registration serialize per connection in the Web service. There is no tombstone, automatic project migration or reassignment.

Desktop releases include verified static binaries for both Linux architectures. `SshConnection` verifies the local manifest and the uploaded checksum before atomically installing the Worker under `~/.pilotdeck-server`. Installation, runtime state and logs have distinct directories:

```text
~/.pilotdeck-server/
  bin/<sha256>/pilotdeck-worker
  run/<first-20-hash-characters>/worker.sock
  run/<first-20-hash-characters>/worker.lock
  logs/<first-20-hash-characters>/worker.log
```

Short runtime directory names keep Unix socket paths within platform limits. Runtime directories are private to the SSH user and logs are created with mode `0600`. The internal launcher accepts `pilotdeck-worker connect|serve <absolute-server-directory> <sha256>`; it does not search or migrate older layouts. Each binary generation has its own runtime directory. No system service or privileged installation is required. Local configuration, connection profiles and transcripts remain under the desktop's `PILOT_HOME`; they are separate from the remote server installation.

The release builder enforces a 25 MiB executable and 10 MiB gzip size ceiling. Run these commands before a manual desktop build:

```sh
pnpm build:remote-worker x64
pnpm build:remote-worker arm64
node scripts/build-remote-worker.mjs --verify
```

Both builds use Docker; use native hosts or configure cross-architecture container execution. `PILOTDECK_WORKER_DIR` overrides the asset directory for development. CI's reusable `remote-worker.yml` builds both targets and supplies them to desktop packaging. Generated binaries/manifests remain build artifacts; Cargo source, lockfile and dependency license assembly are maintained in the repository.

## Boundaries and protocol

```mermaid
flowchart LR
    UI[Desktop UI and local Gateway] --> Control[OpenSSH control stream]
    UI --> Data[OpenSSH file stream]
    Control --> Proxy[Worker connect proxies]
    Data --> Proxy
    Proxy --> Socket[Private Unix socket]
    Socket --> Worker[Linux Worker]
    Worker --> Files[Remote files and Git]
    Worker --> PTY[Persistent PTYs and processes]
```

The local Gateway owns model calls, permission decisions, plugin configuration, transcript/history storage and checkpoint backup objects. File tools, shell/task/terminal tools, Git, file browsing/editing/uploads and the desktop terminal panel execute against the remote provider. Office previews explicitly download a bounded file into a temporary local preview cache; they do not interpret a server path as a local file. Chat attachments are uploaded into the remote project's `.tmp/chat-attachments` directory.

Built-in tools declare an execution location (`workspace`, `local`, `service`). Binding a remote project replaces supported workspace implementations. Unsupported filesystem/shell tools and `execute_code` are unavailable. Installed MCP services, browser/computer tools, skills and hooks remain on the desktop or their configured service. Command hooks receive the local metadata directory as cwd; remote project hooks/plugins are not auto-installed. Remote `PILOTDECK.md`, `.pilotdeck/PILOTDECK.md`, `.pilotdeck/rules/*.md` and `PILOTDECK.local.md` supply project instructions.

Each context preparation makes one conditional `fs.instructions` request on the control stream. The Worker checks the fixed paths and up to 100 sorted Markdown rules without scanning the project tree. It fingerprints paths and file metadata. If the session already has that version, including an empty result, the Worker returns only the version. Changed snapshots include up to 128,000 UTF-16 code units of text. The check runs again after reconnects and external edits.

A two-second deadline bounds the remote check. On failure the model keeps desktop instructions and the remote location, receives a warning and gets no unverified cached rules. The next preparation retries. User cancellation still stops preparation. Gateway dispatch timing includes `instructionMs`.

The first connection handles commands, process control and watch requests. File reads, uploads, directory listings, searches and checkpoint snapshots share a second OpenSSH stream. On project selection or session start the Gateway begins opening this stream in the background once the control handshake succeeds. Commands can run immediately. File operations join any pending handshake and check that both streams use the same Worker epoch before dispatch. If preconnection has failed, the first file operation opens a fresh stream. Connection probes and watches alone leave the file stream unopened. Worker sessions disable implicit SSH forwards. Explicit loopback forwards use their own transport. A request deadline retires the stalled stream and the next caller reconnects. A watch timeout during another operation drops only the watch request so the operation can finish. A failed control stream also retires its file stream. The client never automatically resubmits a command, keystroke or edit.

Protocol 1 uses newline-delimited JSON. `hello` returns an epoch, platform and capabilities. Subsequent requests carry an ID and epoch. The server rejects obsolete generations. Mutation IDs are deduplicated; the most recent 4,096 results are retained and up to 262,144 identity hashes prevent replay after result eviction. `operation.status` queries a retained result. Unknown/expired results require reconciliation, never blind command/input replay. Reaching the identity limit fails closed until a new idle generation starts.

If a command loses its start acknowledgement, the Gateway keeps its writer lease and sends `process.reconcileSpawn` with the original operation ID and owner. The Worker serializes this lookup with process starts. The lookup returns the existing process ID or prevents a late start from using the missing ID. A failed lookup leaves the lease pending. An incomplete post-command observation invalidates restore continuity.

Stop interrupts the current turn's wait for a shared handshake, remote reads, checkpoint recovery and command startup. For a missing start receipt, the Gateway sends `process.reconcileSpawn` with `stop: true`. The Worker stops the matching owner and operation in the same request, even when replies are delayed. A failed close is retried after reconnection. The conversation can end before the Worker confirms exit. The writer lease stays in place until reconciliation succeeds. Stopping a wait for an existing background task leaves that task running.

File edits and attachment transfers check cancellation before dispatching each mutation. An already dispatched write may still complete. The Gateway waits for its outcome and the chat shows a pending stop while the turn drains.

File writes require the version returned by the operation's read, or `null` for create-only publication. `tools.writeSnapshotPolicy` defaults to `off`; `warn` reports missing/stale session read snapshots without blocking, while `strict` additionally requires a current `read_file` snapshot, including paged reads. Every mode retains the complete remote file's version check between the operation's read and publication. Reads/scans use directory capabilities; symlink escapes fail. Reads reuse the local text/document renderer through a temporary cache that is removed after each call. Large text and UTF-16 character pages retain remote continuation paths. Explicitly registered local transcript/recovery files and the current session's local tool results remain readable/searchable; this never enables general local filesystem fallback or local writes. Symbolic-link writes are rejected. This protects against cooperating concurrent operations; it is not a filesystem transaction against arbitrary external programs racing an overwrite. Git mutations currently require opening the repository root as the project. Git status fingerprints stream file hashes on the Worker without the preview size limit, hash symlink targets without following them, and identify submodules by HEAD and dirty status.

The remote folder picker reads up to 500 directory entries per page. **Load more entries** extends the listing. Filtering applies to the loaded pages. Refresh after external changes to restart pagination. Use the address bar to enter a known path directly. A saved remote location opens without first listing the home directory. Recursive project indexing, searches and archive downloads keep their own limits.

## Lifetimes and limits

The project header waits for a Worker response before showing **Connected**. A reply more than three seconds past the requested watch interval shows **Slow response**. If monitoring exceeds its budget or is unavailable, the server checks the project root with `fs.stat`. A successful check shows **Connected** with **Auto-refresh paused**. While paused, the server checks the root every 15 seconds without starting another scan. Reopen the project to retry monitoring. A new Worker generation also retries. Connection failures and unavailable roots trigger reconnection with bounded backoff. The indicator does not measure server CPU load or the health of a separate Gateway process. The desktop terminal retries interrupted observations with bounded backoff, keeping its process ID and output cursors. Terminal input is never queued or replayed after an ambiguous failure. A missing process or restarted Worker ends that terminal explicitly; the user can open a new one.

Processes belong to a project/session owner. A terminal ID identifies the same process across calls, turns and SSH reconnections. The shell's cwd, environment and subprocesses live on the server. A model observation deadline does not terminate the process. stdout/stderr readers keep buffering without invoking the model; the desktop terminal uses bounded long polling for output and RPCs for input/resize.

Desktop disconnection detaches. Attached sessions renew process leases, including when a restored conversation resumes a running task with `task_output` or `task_wait`. Detached processes expire after 30 minutes without a client lease. A Worker with no live processes shuts down after ten minutes without requests. Server reboot or Worker restart invalidates old IDs and never replays prior commands. Each command owns an OS session. Cancellation, deadlines and terminal close kill its session members and observed descendants, including separate groups created by foreground jobs or GNU `timeout`, before reaping the launcher and draining its output. Other sessions remain running. Session resource disposal stops finite writers and retains their checkpoint leases until termination is confirmed. Interactive shells and services detach, including on session deletion; use terminal close/task stop for immediate termination.

For a long-running job, use `task_create` and keep the returned ID. Use the owning conversation to inspect progress with `task_output`, wait with `task_wait` or stop the task with `task_stop`. The Worker retains task records in memory. Jobs detached into external tools such as screen are outside this lifecycle. An idle shell alone cannot establish that a download succeeded.

Finite jobs keep local checkpoint coordination through completion, even if a tool call has already returned. A successful owner-scoped process listing reconciles disappeared IDs and releases their writer leases; a transport error never counts as proof of termination. Services do not attribute later writes to their launching turn. Checkpoints store backups locally and restore remote files using expected versions. Avoid simultaneous writers from separate PilotDeck installations when using whole-command history: coordination is local to a Gateway, while individual file version checks are remote.

Foreground command checkpoint leases follow the remote process ID through transport failures and release only after confirmed exit or authoritative disappearance. `task_wait` observes through intermediate output until completion, cancellation of the wait, or its requested deadline (default/maximum ten minutes); a wait deadline does not stop the task. Waiting does not consume output. `task_output` and `task_wait` read a replayable combined stdout/stderr stream in Worker arrival order, starting at the requested byte offset (default zero). `nextOffset` advances only through returned bytes; compare it with `totalBytes` to request another page. `truncated` reports eviction from the retained buffer, not a page-size limit. Both task tools include these cursors in model-visible text. Notebook mutations share cell semantics with local tools, including execution-result invalidation.

### Remote command observations

Literal diagnostics such as `pwd`, `screen -ls` and `ls -la` avoid the command checkpoint. Compound commands, redirects and substitutions still use the mutation path. Permission checks run independently. For tracked commands, one `fs.checkpoint` request per boundary replaces per-file network requests. The Worker returns metadata stamps and bounded previews, sending file bytes only for hashes the Gateway does not already hold. Preview selection follows path order, with up to 1,024 files, 500,000 bytes per file and 1 MiB total per snapshot. Larger files and files beyond the budget remain visible as metadata-only observations. They cannot authorize an automatic restore. Explicit file-tool preimages and version checks retain the 10 MiB limit. Remote observations skip the same common cache and build directories as local checkpoints.

If a scan hits its entry, depth, time or response-size limit, the Worker reports an incomplete observation. Commands retain their writer lease through exit. The Gateway warns in the tool result, skips repeat scans for that turn and invalidates automatic restore across the gap. Missing entries from a partial scan never count as deletions. The next turn can retry. Explicit file edits keep their individual backups. Remote restore and undo validate and back up only the selected files.

Limits: 10 MiB per file read/write; 100,000 scanned entries, depth 64 and ten seconds per scan; 5,000 search matches; eight live processes per owner, 32 globally and 256 retained process records. Each output stream retains 256 KiB and returns up to 32 KiB per observation, with byte cursors and explicit truncation. Non-PTY processes retain an additional 256 KiB combined stream for task pagination; PTYs reuse their merged output. Task tools assemble pages up to 200,000 bytes across RPC observations. Input has a bounded queue. RPC accepts at most 16 connections and 64 concurrent requests. Git rejects truncated output rather than interpreting incomplete status/diff data. Project ZIP downloads allow 1,000 files / 64 MiB.

## Ports, file changes and navigation

The SSH status button opens the connection menu with the server name. **Refresh connection status** checks the registered root with a single `fs.stat` and reports elapsed time. **Reconnect** verifies a new SSH stream and the project root before switching future operations to it. Existing operations keep their stream while active. The Gateway picks up the new session revision between turns when writers have finished. Port forwarding is independent of this switch.

The connection menu's **Port forwarding** panel adds and stops explicit TCP forwards, shows each forward's state/error, and opens HTTP services in the local browser. Each forward uses system OpenSSH and binds only `127.0.0.1`, targeting `127.0.0.1` on the SSH server. An empty local port selects an available port. SSH confirms forwarding setup before the UI offers the browser link; a bind failure is reported rather than silently changing an explicitly selected port. Interrupted forwards reconnect with bounded backoff and keep their local port. Transport profile edits restart the affected forwards, host deletion closes them, and quitting the local service closes all forwards. There are at most 16 forwards per local profile; forwarding rules are session-scoped, and listening ports are not discovered automatically. For a browser connected to a separately hosted Gateway, the local end is on the Gateway computer.

The Worker registers native notifications per directory (`notify`, inotify on Linux) and uses an `fs.watch` revision cursor. It registers new subtrees on creation or rename. Watches and command observations skip the same cache, dependency and build directories, including `.cache`, `.venv`, `node_modules`, `dist` and `build`. Selecting one of those directories as the project root still monitors its contents. Symbolic links are not followed. Initial registration is bounded to 100,000 entries, depth 64 and five seconds; at most 16 roots are watched, with idle watches reaped after a minute. Events are coalesced, and notification overflow causes invalidation rather than losing a file change silently. The Web service shares a watch per observed project and streams invalidations/status through authenticated SSE. Reconnection or a new watch generation refreshes the view. File trees refresh automatically after external create/rename/delete operations. Clean editor buffers refresh after external writes; dirty buffers and edits made during an in-flight refresh are preserved, with normal expected-version save conflict handling. Native network-mounted filesystem notification limitations still apply; manual refresh remains available.

Remote project/session context menus offer **Browse remote files**, selecting that project and opening the existing Files panel without creating a conversation. Only local projects use the OS file manager. Remote file failures remain visible with a retry action and never open local metadata directories.

This implementation supplies the project/file/process foundation, not a VS Code extension host. Password dialogs and remote plugin installation are not included. Static HTML previews work through project file URLs. Remote glob and grep filename filters support wildcards, recursive `**`, braces and character classes such as `[a-z]` and `[!a]`, with Linux path semantics on every desktop OS. Remote grep supports line-oriented Rust regexes and basic glob/type filters; unsupported multiline/context options return an explicit error. Channel attachment delivery is unavailable for remote files; users can open/download them from Files.

## Validation

```sh
cargo build --release --locked --manifest-path packages/remote-worker/Cargo.toml
pnpm test:remote-worker
pnpm test:remote
pnpm --dir ui exec vitest run server/services/remoteProjectFiles.test.js server/routes/remoteWorkspaces.test.js src/components/onboarding/view/subcomponents/CreateWorkspaceModal.test.tsx src/components/project-creation-wizard/components/FolderBrowserModal.test.tsx
PILOTDECK_TEST_SSH_HOST=your-test-alias node --import tsx --test tests/runtime/remote-workspace-ssh.spec.ts
```

Run `PILOTDECK_TEST_URL=http://127.0.0.1:5187 node ui/e2e/remote-workspace.smoke.mjs` against Vite for synthetic full-app navigation, file invalidations, port controls and connection status in English/light and Chinese/dark.

PR CI runs `test:remote` on Windows, macOS and Linux. The Worker packaging workflow runs `test:remote-worker` against the actual static Linux x64 and ARM64 artifacts, including Gateway file/checkpoint integration. PRs that change relevant Gateway tools, permissions, checkpoints or remote workspace logic run this validation even when installers are skipped. Both architectures report independently. The dedicated command fails if the binary is unavailable. Set `PILOTDECK_TEST_WORKER_BINARY` to select a different native build.

The native tests verify path escape rejection, stale writes, duplicate operations, process output draining, PTY reconnect/ownership, Gateway-backed edits, checkpoint restoration and Git staging. The explicit SSH test installs a Worker, creates an isolated temporary server project, replaces the local SSH connection and verifies the same shell PID/cwd/environment. It also checks bounded observations over sparse shards, task status across reconnect, cancellation during a stalled bulk response, external file notifications, loopback HTTP forwarding and recovery on the same local port, plus prompt cancellation and deadlines for nested process groups without stopping another session. It stops its own test processes and removes its temporary project. Never point opt-in tests at production workspaces.

Client OS and remote architecture are separate validation axes: run the opt-in SSH suite from each desktop OS against both Linux x64 and ARM64 targets. Run Windows checks as the signed-in desktop user, not SYSTEM, to exercise the correct SSH profile and agent. Use dedicated test identities and restore agent/service settings afterward. Native desktop acceptance additionally covers the real key-file dialog, project/folder selection, file refresh/save conflicts, and port controls with isolated profiles; mocked browser coverage alone does not validate those OS integrations.
