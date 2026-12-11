# Permissions

Evaluates allow/ask/deny rules and persists the shared permission preference.

Entry points: [index.ts](index.ts), [settings.ts](settings.ts), [PermissionRuntime.ts](decision/PermissionRuntime.ts).

The composer global preference maps skipPermissions to Full Access. Plan mode remains a per-turn override; accepted and queued requests retain their captured mode.

Persistent `terminal` starts and input are side-effecting, regardless of their text. Ask/plan modes only read existing output. Patterned allow rules match launch commands using Bash's compound-command checks and never grant input to an existing terminal; explicit tool-wide grants still apply. See the [terminal contract](../runtime/terminal/README.md).

Tests: [tests/permission](../../tests/permission). See the [test guide](../../docs/testing.md) for runner selection.
