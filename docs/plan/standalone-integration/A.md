# A group standalone integration

Scope: checkpoint `8c3798390` plus the in-progress merge of `ce150d95a481f67f38d952d9a5182f45a3dd043d`. No commit, merge, push, shared lock change, shared build output, or live provider calls by A.

## Exact write set

- `src/cli/ProjectSessionFactory.ts`: resolve both conflicts, retain Handle observation/server fact registration/cold load scope and A2A publication/disposal, accept both original host admission types, adapt source SOP-v4 node configuration to the current formal runner factory in create and recreate.
- `src/session/transcript/TranscriptEntry.ts`: retain current fork operation, session scope, plugin snapshot and public model admission facts; add source PilotDeck admission beside StaffDeck admission.
- `tests/session/A-standalone-integration.spec.ts`: real native storage through Factory, fresh PilotDeck/StaffDeck admission routing, ordinary/explicit cold resume preserving bytes and missing explicit load without scope/admission creation. The fixture stops at dependency assembly after real restore/validation; it does not claim a model/SOP turn ran.
- This `A.md`.

## Decisions and verification

The existing `initializeAgentProjectSessionScope` remains the sole fresh-session check; original host admission is written only if it initialized a fresh original scope and no explicit cold load is required. PilotDeck admission is routed to `pilotDeckAdmission`, StaffDeck admission to `staffDeckAdmission`. Existing histories are never backfilled. Source `sop-v4` nodes keep `staffDeckSop` removed, structured-output stop enabled and the model pin. Their source constructor used an obsolete native Loop API; `sessionLoopFactory` now selects the explicit/dependency factory or the existing formal stdio/TCP deployment factory. It forwards storage, module composition, historical plugin state, seed and transport context without synthesizing capabilities or a native fallback. Current owned storage/resource cleanup remains intact.

Validation in progress. Other owners' production conflicts must resolve before joint compile/product acceptance. No claim of global integration completion.

- Both A production conflicts are resolved and explicitly staged. Three A source/test files parsed with zero diagnostics; scoped staged whitespace check exited 0.
- `fork-owner.log`: actual exit 0, 3/3 (two checkpoint identities and original fork operation lost-ack/cold query). This is a post-merge owner regression, not the installed public SDK case.
- `fork-owner-strict.log`: actual exit 2 with only three TS1185 conflict-marker diagnostics in B-owned `AgentLoop.ts`. No semantic-check result can be inferred before that conflict is resolved; this is a dependency block, not an A production failure.

Stable evidence root: `/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/A`.

Cross-owner handoffs: E confirmed Registry admission union and fresh A2A server-fact routing by `hostAdapter`; E will validate its original Registry path. A identified that source SOP node runner spreads `parent.host` and can inherit parent `commitMessage`; B must retain the existing owner-isolation repair while merging the source control/recovery additions. No B file edited by A.

## Final affected results

- `factory-load.log`: initial actual exit 1, 20/22. Original Factory rollback/load tests and fresh admission cases passed; two new cold fixtures reused disposed storage and failed. Fixed only the fixture by opening a fresh native storage instance. `factory-cold-affected.log` actual exit 0, 2/2.
- `owner-strict.log`: actual exit 2 exposed the source's obsolete SOP-v4 `new AgentLoop(input.capabilities, seed)` call and B's legacy field destructuring type. A replaced the old constructor with the current factory adapter; B retained runtime legacy-field stripping through a narrow optional type. No protocol weakening.
- `factory-v4-adapter.log`: actual exit 0, 2/2 for explicit/dependency runner selection and complete input identity forwarding.
- `owner-strict-final.log`: actual exit 0 for the new integration cases and existing Factory/load/fork dependency closure. Empty log is supported by the collected process exit, not inferred success.
- `final-affected.log`: actual exit 0, 8/8, seven new integration identities plus the original real child notification / independent worker exit / cold parent Inbox consumption once / second cold restore empty. Local fixture models only; no provider sends. Earlier overlapping results are not added to this batch count.
- E `registry-admission.log` actual 2/2 (E collected exit 0): A read its test and log. Original Registry server-fact writer opens fresh native storage, routes both admission types correctly, and repeated cold opens retain one original admission/event with unchanged bytes and one admission read.

B's independent `/tmp/B-standalone-integration-node-cold.log` was read by A: 4/4, 0 failures/skips; B explicitly collected actual exit 0. The selected stdio/TCP x awaiting-user/handoff cases assert original node storage identity, no node tool-call/result messages in parent persistence, cold wait/revision and pinned model, unchanged previous node entries, and one final parent reply. B's earlier mixed runtime command had these four tests pass but exit 1 due to an unrelated v4 fixture case; it is not represented as the independent green command. The runtime legacy `parent.host.commitMessage` is stripped before node persistence is installed. A did not rerun B's cases.

C read and signed the current Factory input preservation, metadata union and A 8/8 evidence. A's integration implementation and selected persistence edges are complete; four explicit A paths are staged and all A exec sessions exited. No shared lock/build output or provider calls were used. Final product build/browser/installed snapshot belongs to E and must include the current Factory adapter plus remaining B/D fixes; this owner closeout does not claim that product acceptance or the final merge commit.

## SOP-v4 plugin follow-up

B's deterministic v4 integration exposed that `stopOnStructuredOutput` alone does not install its policy under the current minimal plugin preset. A reopens only Factory, its integration test and this record: the SOP-v4 config now explicitly calls the original `withLoopPlugin` for `pilotdeck.structured-output`. The same adapter serves create/recreate and retains all other plugins/options, avoids a duplicate with explicit/legacy configuration and leaves the caller's config untouched. `factory-structured-plugin.log` actual exit 0, 2/2; `factory-structured-plugin-strict.log` actual exit 0. These are configuration/runner-input checks; the earlier 8/8 adapter checks did not prove a real v4 node completed.

A read B's final `/tmp/B-standalone-integration-v4-execution-final.log` and the corresponding `tests/sop/sop-v4-execution.spec.ts`. B collected actual exit 0, 1/1 with no skips. The actual local Python Runtime, Gateway, execute_code batch, isolated node model invocations and public SDK wait/result/events completed 12 invoice items with sum 78; each selected node sees only its invoice. Models are deterministic (`real:false`, 15 model requests), not external provider acceptance. This closes the observed node-loop defect in the source integration profile. E must sync this exact Factory revision into its final installed product candidate; that installed result is a separate boundary. A's three follow-up paths are explicitly staged and scoped whitespace check passed; no new live/shared output/lock/commit operations.
