# Permissions

Evaluates allow/ask/deny rules and persists the shared permission preference.

Entry points: [index.ts](index.ts), [settings.ts](settings.ts), [PermissionRuntime.ts](decision/PermissionRuntime.ts).

The composer selects the global access mode in `permissions.json`. Security & Privacy lets users configure rules and the review model independently of that mode. Version 2 persists `mode`. Legacy `skipPermissions` selects Full Access when true and normal confirmation otherwise. A rule-only update leaves the mode intact. Plan mode is a per-turn override. Accepted and queued requests retain their captured mode.

- `default` resolves hard restrictions, personal deny, explicit confirmation and allow rules before falling back to the tool and mode defaults.
- `autoReview` has the same precedence. On interactive local Web and Desktop agent turns, the [review policy](review/ApprovalPolicy.ts) selects a subset of ordinary prompts. Explicit confirmations always go to the user. Persistent terminals, arbitrary commands, unknown tools, external writes and potentially sensitive operations require manual confirmation when prompted.
- `bypassPermissions` suspends personal and session rules for interactive chat. Tool safety denials, project and policy restrictions, plan constraints and input validation remain active. Stored rules resume when the user switches back.

The rule picker’s default option removes the selected override. Global rules and `projectRules[projectKey]` use the same deny, ask, allow precedence across both scopes. Both live in the user's `permissions.json`. Never import personal grants from a project checkout. A project rule cannot relax a global ask or denial.

For literal shell chains, separate grants can cover distinct segments. Every segment must be covered or independently read-only for Bash. A command prefix must end on an argument boundary. The combined path excludes redirections, expansions, malformed input and terminal keystrokes. Web fetch rules support `web_fetch:domain:example.org` for an exact host, agent rules support `agent:type:explore`, and MCP tools use their qualified names.

File rules match the resolved absolute path. Notebook edits use `notebook_path` and generated image and video saves use `output_path`. The save rules do not authorize generation. The editor can suggest tools, paths, commands and domains, but only explicit saves change permissions. Destructive MCP calls are ineligible for a persistent grant from the approval prompt.

For eligible local prompts the Gateway proposes rules for the current project. On persistent approval it rechecks the pending input against the latest settings before saving. Simple arguments can produce several exact command rules. Inline programs and complex arguments use one SHA-256 fingerprint of the full command so script bodies and URL queries stay out of the rules file. Review escalations for risk, scope or manual confirmation have no persistent action.

[ApprovalReviewer](review/ApprovalReviewer.ts) uses the actual parent conversation provider and model unless `approval.model` in `pilotdeck.yaml` is a fixed `provider/model` reference. Omit the section or set the value to `inherit` to follow the conversation. A fixed reviewer may receive the current user text and an action summary at another provider. The request excludes prior messages, attachment data, file bodies and executable tools. Pattern checks reduce exposure but cannot identify every secret in free text.

Each approval covers one call and its reviewed arguments. The reviewer requests a short structured decision with thinking and request retries disabled. Three concurrent reviews per session and a three-second deadline bound the wait. Missing models, errors, unrecognized replies and capacity limits return control to the permission prompt. Cancellation stops execution. An approval never creates a grant. The model does not inspect project scripts or dependency contents and cannot guarantee that a build or install is safe. Use explicit confirmation rules for operations requiring human judgment.

Persistent `terminal` starts and input are side-effecting, regardless of their text. Ask/plan modes only read existing output. Patterned allow rules match launch commands using Bash's compound-command checks and never grant input to an existing terminal; explicit tool-wide grants still apply. See the [terminal contract](../runtime/terminal/README.md).

Tests: [tests/permission](../../tests/permission). See the [test guide](../../docs/testing.md) for runner selection.
