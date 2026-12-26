# Persistent terminals

[PersistentTerminalRuntime.ts](PersistentTerminalRuntime.ts) owns native PTY processes and bounded output buffers. [The terminal tool](../../tool/builtin/terminal.ts) exposes them to agents; [Gateway composition](../../cli/createLocalGateway.ts) owns one runtime per session generation. This uses the same process/observation separation as [OpenHands terminals](https://github.com/OpenHands/software-agent-sdk/tree/main/openhands-tools/openhands/tools/terminal), using the existing `node-pty` dependency rather than requiring tmux.

| Tool call | Behavior |
| --- | --- |
| `{command: "ssh user@example.com"}` | Starts a foreground program in a PTY and returns `terminal_id`. |
| `{terminal_id, is_input: true, command: "pwd\n"}` | Sends input to that program; newline presses Enter (normalized to CR for Windows ConPTY). |
| `{terminal_id, command: "", wait_ms: 1000}` | Reads new output, waiting at most the observation deadline. |
| `{terminal_id, command: "", close: true}` | Terminates the owned terminal. |

The launcher is noninteractive and exits with its foreground program. SSH disconnect cannot fall through into a local shell prompt. For local directory/environment persistence, explicitly start an interactive shell and send subsequent commands as input. A new terminal never inherits another terminal's shell state.

`status` and `exitCode` describe the entire program, not an individual command typed inside SSH, a shell or a REPL. This runtime does not inject prompt markers or guess command completion from silence. Request an explicit status marker from the interactive program when success matters. An observation returns on new output, process exit or its deadline (default 1 second, maximum 30 seconds); reaching that deadline never kills the process. Cancellation of an active terminal call terminates its terminal.

The PTY reader remains registered between calls and turns. Output is held in memory without a model call, persistent transcript write or automatic agent wakeup. Progress sinks are attached only during a call. PTY stdout/stderr are combined; returned text strips VT escape sequences but is not a full-screen terminal emulator.

Reads use an implicit per-terminal cursor; pass `offset` to replay retained output. VT control sequences are removed incrementally before buffering, so chunk boundaries and eviction cannot expose partial escape sequences. Cursor values count UTF-16 code units in that text stream; reuse `nextOffset` rather than calculating them from displayed text. Defaults retain 256,000 characters and return 32,000 per call. `truncated` reports eviction of requested output and `hasMore` reports unread retained output. Buffers, active terminals (eight) and retained exit records are bounded. Concurrent calls to one terminal are rejected.

Every operation checks the agent session ID. Subagents cannot access parent terminals; their terminals share the owning session runtime's resource cap and disposal. A terminal closes after 30 minutes without tool use, session eviction/recreation or Gateway shutdown. It survives ordinary model turns, but not server restart. Reload leaves the current owner alive until session recreation. Dead/expired IDs fail explicitly and never reconnect or retry input. Active terminals contribute to Gateway active-work counts.

Start, input and close are side-effecting permission-checked operations even when input resembles a read-only shell command. Ask/plan modes can only read existing output. Terminal launch prefix grants never authorize later keystrokes. A deliberate tool-wide permission grant can cover both. Terminal input is arbitrary program input; shell classification is not a sandbox. Tool arguments and returned output follow normal audit/transcript handling.

`lifecycle: "service"` (default) suits SSH and interactive shells: like background services, it holds no workspace mutation lease and does not attribute later local writes to the starting turn. Avoid overlapping local terminal writes and workspace edits/restores. `lifecycle: "finite"` acquires a background checkpoint lease until process exit, including cancellation and failed startup. Use `bash` for short independent commands and `task_create`/`task_wait` for noninteractive jobs.

Standalone hosts opt in through `createBuiltinRegistry({terminal: {runtime}})` and must call `runtime.dispose()` when the owner closes. Node 22 and a matching `node-pty` native binary are required. On macOS, both workspace installs and the standalone desktop runtime restore execute permissions for the spawn helper.

On Windows, closing a live terminal takes a snapshot of its attached console processes before releasing ConPTY. If shutdown races startup, the runtime repeats an incomplete query. Git Bash can start its foreground program after the inner shell has attached, so it allows up to four retries within the same two-second budget. Only the latest verified console snapshot is used. The compatibility code uses the console helper and per-instance query hook in `node-pty` 1.1. When upgrading that dependency, verify immediate close, foreground process exit and working-directory release under both the Windows shell and Git Bash. Processes that detach from the console are outside this check.

Validate with `node --import tsx --test tests/runtime/persistent-terminal.spec.ts tests/tool/builtin/terminal.spec.ts tests/gateway/persistent-terminal.spec.ts`. The native tests start real local PTYs with synthetic programs. Opt-in SSH validation is documented in [the test guide](../../../docs/testing.md); no network host is contacted by default.
