# A remediation

Baseline: c2ce6d275164bc1224d0b53df6acb64ddaf0f1c3. Historical audit A.md and original probes remain unchanged. Preserve pnpm-lock.yaml and other owners' changes. No commit/provider/install/shared build.

## Registered Write Set

- A-INT-RECOVERY-01: src/session/resume/resumeAgentSession.ts, src/cli/ProjectSessionFactory.ts (persistence admission only).
- A-MPA-HANDLE-01: src/agent/scope/AgentHandle.ts; authorized expectation update in tests/agent/scope/D-handle-disposal.spec.ts.
- A-MPA-FILE-01/02/03: src/session/filesystem/{FileHistoryStore,types,createBackup,restoreBackup}.ts, src/session/transcript/TranscriptEntry.ts, src/session/projection/SessionProjectionCheckpointCodec.ts (actual codec path verified before edit).
- Shared MANIFEST/ENTITY A producer: src/agent/session/AgentSessionRuntimeBundle.ts, src/session/events/SessionEntitySource.ts, original A-owned session/metadata/file/fork observation wiring if needed. Public RuntimeObservation/EntityTracking/composition/root stay E-owned.
- New focused A tests under tests/session/ and tests/agent/session/; this report and remediation artifacts only.

## Acceptance

Default resume and factory replacement reject unresolved original execution before runnable publication; settled/empty history remains usable. Failed Handle cleanup rejects with failed terminal state/entity, successful cleanup remains disposed. Snapshot persistence failure cannot yield a later successful dedup acknowledgement or overwrite uncertain backup; state queries cannot mutate owner. Oversize/non-file backups survive transcript roundtrip as unavailable and never unlink targets; genuinely absent originals retain delete semantics.

Actual A public module records use existing validator and truthful capabilities. Original session persistence projects typed A entities through existing authorized query; lifecycle observation uses original shared sink. Old history gaps and live-only retention remain explicit. Preserve original counterexamples and add fixed assertions/minimal related regression, then C independent review and E consumer/type acceptance.

## Status

Implementation and focused checks complete; C bounded final independent signoff received. E candidate production, SDK consumer, corrected UI strict/build and frontend browser lifecycle checks passed within their recorded boundaries. RuntimeObservation.hasDeliveryConsumer already exists in current candidate; A consumes it without editing E's file, per user's scope decision. D owns interaction request identity changes; A checks compatibility only.

Additional precise A producer/assembly writes: src/agent/session/{AgentSessionScopeBundle,createAgentSession}.ts (pass existing shared observation to D-owned ToolRuntime/adapters); src/session/storage/{SessionModuleAssembly,ProjectSessionDataPlane,ProjectSessionStorage}.ts and src/cli/SessionFileHistoryBundle.ts (original A factories, actual structural port validation, original lifecycle producers). No public E-owned file changes.

First focused run: 16/16 passed (new five-defect assertions plus existing Handle/source/restart tests). Includes native persistence reopen and ack-loss fence; no provider execution.

Second focused run retained first failure: 19/20; old factory cursor fixture consisted only of `{sequence:2}` and now fails genuine history admission. Updated that fixture to two valid original metadata entries (same cursor 2), preserving its original extension/cursor assertions. Registered tests/cli/project-session-factory.spec.ts fixture edit; no admission weakening.

Entity test first run retained: 14/15; new native fork fixture attempted complete before target publication, correctly rejected by the original owner. Added actual native fork publication before completion. A-phase1-compaction-binding.spec.ts two assert.rejects callbacks now accept the existing void-or-Promise signature; runtime expectations unchanged.

Subsequent entity fixture failures retained in tool outputs: question_started lacked original turn_started; fixed fixture to use active parent. Expected public unavailable rather than live store direct process_local when unsupported source types were not yet published by E; now assertions distinguish original durable source unavailable and shared live store process_local. Final related aggregate: 42/42 passed; Factory/provider/new entity aggregate: 24/24 passed. Existing A-phase1-lifecycle failure-state assertion updated from disposed to dispose_failed to match corrected contract.

## Current Closure Matrix

| Issue | Implemented behavior | Current evidence / limit |
| --- | --- | --- |
| A-INT-RECOVERY-01 | Both default resume and factory recreation call the original recovery classifier before dependency extension/Loop construction; original unknown stays unresolved. | New native cold-resume and recreation rejection assertions, Factory lifecycle regression. Settled legacy metadata Gateway resume passed. |
| A-MPA-HANDLE-01 | Admission stops at draining; successful release confirms disposed; any cleanup rejection ends dispose_failed/failed with owned_cleanup_failed reason and cached rejection. | Original real Session/TurnRunner counterexample rewritten as fixed assertion; actual resource-success and failed Loop disposal regressions. |
| A-MPA-FILE-01 | Snapshot append failure fences all subsequent mutations and state reads as file_history_persistence_unresolved. No second backup/effect or successful dedup; a new owner reconstructs only original durable facts. | Both precommit rejection and committed-before-ack-loss injected cases; cold committed backup restores original bytes. This fence intentionally requires session/history reload rather than guessing whether the append committed. |
| A-MPA-FILE-02 | Deep copies of snapshots, nested backups/expected states, Dates and tracked Set; pending mutations do not expose unconfirmed state. | Nested public mutation assertions preserve owner and successful rewind. |
| A-MPA-FILE-03 | oversize and not_file retain unavailableReason through original transcript/checkpoint/replay; restore reports missing, never unlink. ENOENT retains original absent/delete semantics. | Native persisted roundtrip plus real directory and absent target assertions. Old unmarked null records remain ambiguous; no invented migration facts. |
| E-MPA-MANIFEST-01 A subitem | Existing validator verifies A host structural contracts and actual selected methods/capabilities. Records cover M04/M18, Handle, file history, persistence/checkpoint/runtime dependency, original data-plane ports, scope tool-registry/runtime dependency. | Version 1 is the explicitly local host structural Port contract, not backend/wire/file version. Arbitrary injected implementation internals and real resource semantics are not certified by structural validation. No canonical46 claim. |
| E-MPA-ENTITY-01 A subitem | Original SessionEntitySource exposes typed metadata/fork/plugin/file/commit/question/permission facts with original sequence/operation and stable generic alias. Original Handle/file/storage/cache/writer/format/fork/replacement operations emit to the same host observation sink. | Native cold fact query, authorized foreign-scope rejection, fork pagination, question parent/call linkage, no history mutation; live replacement ack failure remains unknown with exactly one effect. Cold commit pages explicitly incomplete because entry attribution cannot prove a whole batch. |

RuntimeObservation.ts was not edited. Existing hasDeliveryConsumer and its no-probe/delivery-scope tests were consumed per user's owner decision. D exclusively owns request/adapter identity; A only passes the existing shared observation. B's two observation lines in ProjectSessionRuntimeBundle are preserved.

Additional D adjacent producer/consumer check: tests/tool/D-module-protocol-remediation.spec.ts **9/9 pass, exit0**, stable D-adjacent.log. Covers actual tool-call/parent-turn identities and public shared query for interaction/permission, plus D's independently owned network/MCP/LSP fixes. MCP uses SDK InMemoryTransport, not TCP; the network body regression uses local TCP. This is adjacent compatibility evidence, not a second A claim of ownership.

Native ownership/recovery adjacent check: tests/session/A-phase1-native-recovery.spec.ts **8/8 pass, exit0**, native-ownership.log. Actual local subprocess exclusive writer, close/reacquire and killed-process residual lock behavior remain intact; this does not certify remote backends or deployment.

B handed back agent-loop-factory.spec.ts empty checkpoint fixture failure: this fixture never called storage.restore(), so initialized was false and original dispose intentionally skipped checkpoint flush. Registered one fixture await storage.restore() before session publication; retains subscription release and asOfSequence=-1 assertions without changing production cutoff.

Factory adjacent verification: tests/agent/session/agent-loop-factory.spec.ts **8/8 pass, exit0**, factory-adjacent.log.

D's reconnect boundary handoff: AgentSessionScopeBundle selects an injected dependency, native fallback only when creating its own scope, and the published runtime gives an existing scope service precedence. The same effective provider now has a local host structural record validating all eight original reconnect methods and documenting existing disposal ownership. Native pending/binding state is process-local; no new authoritative state or fabricated runtime entity producer. Missing reconnect in an injected scope with no dependency remains absent. Policy/deadline/permission/question remain D-owned.

Reconnect/lifecycle/factory adjacent tests **20/20 pass, exit0**, reconnect-adjacent.log. Initial closure types found a new test's incomplete scope-services fixture; corrected it to borrow actual composed services (reconnect-types.log retained); final strict closure **exit0**, reconnect-types-final.log. Final two A producer/fix suites plus lifecycle **16/16 pass, exit0**, producer-final.log. No production contract weakened.

B handed back SOP model retry's historical assertion that all session_metadata entries total one. A independently reproduced the failure (sop-retry-initial.log), then captured actual facts (sop-retry-facts.log): one sop-node-created parent link plus one original plugin-state snapshot persisting model retry token caps. An initial inference that the second metadata was the submit parent link was incorrect and is superseded by these recorded facts. Registered tests/sop/staffdeck-sop-agent-loop.spec.ts single assertion block: exactly one creation, original replay parent link, and plugin state presence, preserving model calls=2 and durable turn_started=1. Temporary diagnostic output removed; no production changes for this fixture.

SOP retry final focused case **1/1 pass, exit0**, sop-retry-final.log. Counts above overlap prior runs and are not additive.

## C Review Follow-Up

C independently identified two declaration gaps. Native ToolRuntime's original registry consumer uses list/get/isHidden/getUnavailable/listUnavailableEntries, so both the selected registry contract and runtime dependency now require all five. Earlier catalogue-only fixture compatibility was insufficient evidence and is superseded. The original native runtime remains selected; no narrowed substitute contract or fallback registry was introduced. A lifecycle test now proves catalogue-only injection is rejected before publication. Registered fixture-only updates to agent session agent-loop-factory, A-phase1-judge-accounting, A-phase1-auxiliary-owner, A-phase2-model-project-root, manual-compaction-controller, session A-phase3-plugin-state-history and SOP staffdeck-sop-agent-loop: actual ToolRegistry with unchanged list data, instead of cast-only list objects. No production changes outside A scope.

Typed plugin/fork pages now explicitly return incomplete with persisted_fact_only_business_recovery_not_verified. Their confirmed phase denotes only the original persisted fact; this source does not certify business anchor/fold or recoverability. The native fork query test asserts that reason. Generic session-entry behavior is unchanged.

Current follow-up evidence: **71/71 pass, exit0** across nine directly affected A/Factory/plugin/auxiliary/compaction suites (registry-contract-final.log); SOP retry **1/1 pass, exit0** (sop-retry-registry-final.log); strict three-A-entry import closure **exit0** (registry-contract-types.log). These supersede prior green claims for the modified declarations; counts are not additive.

B adjacent Always-On catalogue fixture used persistence.entries.push, but the original InMemorySessionPersistence getter returns a clone (already in HEAD, not modified in this remediation). Registered one-line tests/always-on/session-catalog-consumers.spec.ts fix to await persistence.append with the same payload, preserving the selected provider-backed history route. Suite **3/3 pass, exit0**, always-on-catalog-adjacent.log. No storage contract change or strict-read bypass.

Final recheck of the earlier 19-file aggregate after C corrections: **76 pass / 1 fail, exit1** (77 total after added lifecycle case), focused-review-final.log. Sole failure is Gateway setup in file-history-durable-event.spec.ts: Duplicate module instance: browser-use@builtin before agent publication. E notified as original composition/skill owner; no A file-history effect executed in that failure. Earlier focused-final.log76/76 is historical and must not be used as final current-candidate aggregate acceptance.

C final bounded read-only resig received: independently read current A production/report/logs, accepted full native registry dependency and typed fact-only completeness corrections, and found no new A production finding. The evidence is bounded to local code/log review; no real-provider, cross-process business recovery, whole-repository type or deployment acceptance is implied.

E resolved duplicate browser-use@builtin in the original PluginRuntime staging, merging same-source standalone skill contribution into the actual builtin plugin while retaining real duplicate-plugin rejection. E reported original file-history plus plugin lifecycle **17/17 pass, exit0** in E/plugin-history-final.*. E candidate production build, SDK build/pack and unpacked public-export/entity-wire consumer exit0. The initial owner report also claimed UI strict0, corrected by A's artifact read below. This is owner-reported evidence, separate from A-local tests.

A independently re-ran the previously failing original file-history Gateway suite after E's fix: **3/3 pass, exit0**, gateway-history-review-final.log. Thus the sole aggregate failure is covered by a passing affected-suite recheck, without rerunning unrelated tests. A read E/plugin-history-final-exit.json, candidate-build-final-exit.json, package-consumer-exit.json and browser-02-exit.json: actual0. Browser report passes 1440x1000 and 390x844 original frontend lifecycle harness with no errors, explicitly no backend/provider. E's prior UI strict all0 handoff is superseded: candidate-ui-types-final-exit.json actually code2 at A read, E notified for final correction. Do not infer UI strict green from the earlier owner report.

E final correction independently verified by A: candidate-ui-types-02-exit.json **code0**, candidate-ui-build-exit.json **code0**, browser-02-exit.json **code0**, and browser/report.json both desktop/mobile lifecycle cases passed with no errors. E reports the initial UI type failure was the ES2020 library lacking AggregateError/cause; the corrected check follows the actual library update. The first candidate-ui-types-final-exit.json code2 remains preserved and is not the final passing artifact. Browser evidence remains the original frontend lifecycle acceptance harness, without backend/provider or deployment acceptance.

## Reproducible Verification

Runtime: Node22 with NODE_OPTIONS cleared; no install/build/shared dist. Stable current log: `/Users/a1/.codex/artifacts/pilotdeck-module-protocol-remediation-20261022/A/focused-final.log`, **76/76 pass, exit0**, 19 directly affected test files. Includes both new A-module-protocol suites, original data-plane/fork/format/checkpoint/plugin/Handle/source/restart, Factory/provider, file-history Gateway replay, file Bundle, session lifecycle/compaction, D durable elicitation and existing delivery capability. Tests overlap earlier aggregates; counts must not be added.

Original audit counterexamples and logs remain `/Users/a1/.codex/artifacts/pilotdeck-module-protocol-audit-20261022/A/`. First intermediate failures were fixture contract violations (documented above), not waived production failures.

Full repository `tsc --noEmit` actual exit2: existing GatewayTurnOutcome findLast under ES2022 and other owners' in-progress production/historical test type errors. A's newly edited production/new tests had no diagnostics in that run; B/E received precise errors. Bounded import-closure check first missed dom.iterable and reported Headers iterator library errors (focused-types.log); corrected `--lib es2023,dom,dom.iterable` check **exit0**, focused-types-final.log. No whole-product acceptance inferred.

## Remaining Acceptance

C bounded independent review received as recorded above. E public root passes data-plane observation/project and Factory storage observation into the original shared sink. E owns final current-candidate browser/protocol combinations. Old histories cannot reconstruct live-only rewind/replacement/lock/cache lifecycle; source completeness remains explicit. Replacement startup recovery exposes aggregate counts only and is diagnostic/incomplete rather than fabricated transaction entities. Native local tests do not certify external providers, deployment, Windows, old sidecar or Linux/nsjail. F1 tree budget remains excluded.
