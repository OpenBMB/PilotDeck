# Tools

Registers and schedules built-in and contributed tools, applying permission decisions and audit boundaries.

Entry points: [index.ts](index.ts), [todoWrite.ts](builtin/todoWrite.ts), [bash.ts](builtin/bash.ts).

Todo updates use stable IDs and explicit merge/cancellation semantics. Shell and file operations must retain their path and ownership checks.

Foreground and background `bash` commands decode stdout and stderr independently. Windows also detects legacy GB18030 output. Malformed or incomplete characters in the selected encoding appear as `�` in streamed progress and in the command result. Cancellation before dispatch skips the command. Cancellation during execution returns `tool_aborted` with collected output. Windows drains active output after shell exit and detaches inherited pipes once idle.

Windows encoding detection buffers non-ASCII output until a line break, 4096 bytes, process completion, or invalid UTF-8 selects GB18030. This reduces chunk-dependent guesses; encodings with identical valid byte prefixes remain inherently ambiguous. Background task output pages retain incomplete UTF-8 tails and resume from the last delivered byte; a page too small for one character can return no content and the same offset.

`terminal` keeps an interactive PTY across calls and turns, independently of each observation deadline. Hosts supply and dispose a session-owned runtime; ordinary `bash` calls still start fresh shells. See the [persistent terminal contract](../runtime/terminal/README.md) for input, output cursors, permissions and checkpoint lifetimes.

`read_file` validates image files and returns image content within the tool's byte budget. The agent can store large results as media references. Routing uses the actual target's capabilities to decide what image content to send.

Large text results expose workspace-relative aliases with forward slashes on every platform. The `grep` and `read_file` examples also escape paths from older Windows sessions. For local writes through dangling symlinks, permission checks and file creation use the host's rules for resolving `..` in the link target.

`tools.writeSnapshotPolicy` in `pilotdeck.yaml` controls existing-file read/freshness enforcement for `write_file`, `edit_file` and `edit_notebook`, locally and over SSH. It defaults to `off`: no prior read is required and shell changes do not block subsequent file tools. `warn` proceeds using current content and returns a warning for missing/stale snapshots; `strict` requires a current `read_file` snapshot. Snapshots continue to be recorded in every mode. Full-file writes can overwrite changes in `off`/`warn`; targeted edits still require matching content. Permissions, mutation leases and checkpoint history remain independent. Remote writes always retain the version check between the operation's read and publication. Policy changes apply when the session runtime is refreshed.

ToolRuntime validates mode restrictions, input schema and prompt capability after hooks and again before dispatch. Permission-rewritten inputs also pass the tool's semantic validator and todo gate. Cancellation after permission handling prevents a new tool body from starting; every early rejection retains its structured result and audit record.

`edit_file` matches LF and CRLF line endings equivalently, including uniqueness checks and `replace_all`. Replacement text uses the first line ending in each matched region, falling back to the file's first line ending or LF. Unchanged regions retain their original bytes.

The concurrent scheduler overlaps consecutive calls declared safe for their input, with a default limit of four active runtime calls per batch. The optional `{ maxConcurrency }` constructor argument accepts a positive safe integer; `1` serializes execution. Exclusive and unknown calls are barriers, and results keep submitted order. Unexpected failures stop dispatch and drain started work. Queued cancelled calls use ToolRuntime's audited abort path. This limit does not apply globally across sessions or nested tool calls.

A hook that changes a parallel-dispatched call into exclusive work receives an error before its body starts; retry that call alone. Running bodies must still cooperate with cancellation. Tool names and aliases share one namespace; registration and replacement validate the entire alias set before mutating it, so a failed reload preserves the previous definition.

`ToolRegistry.replaceGroup` validates a complete owned group against the remaining tools before publishing any removals or additions. Catalog bindings must retain ownership of those definitions and refresh only between model/tool batches.

Validate these boundaries with `tests/tool/execution-contracts.spec.ts` and `tests/tool/scheduler-ordering.spec.ts`.

Video tools use [durable jobs](builtin/videos/VideoJobManager.ts) and [session attachments](builtin/videos/VideoStore.ts). See [video generation](../../docs/video-generation.md) for opt-in, recovery and export boundaries.

Tests: [tests/tool](../../tests/tool). See the [test guide](../../docs/testing.md) for runner selection.
