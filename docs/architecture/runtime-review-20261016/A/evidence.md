# A 组证据与限制

## 当前符合性证据处置（2026-10-19）

当前结论见[正文审查](conformance-review.md)和[四态矩阵](coverage.md)。下列历史运行不重跑、不删改、不合并为当前PASS；原26/17/9保持。最新文档工作仅补条款、接线与范围，不修产品、不构建、不安装、不写共享dist/lockfile。

本次收口核对使用只读`node -e`读取Markdown及`git diff --numstat`/`git status --short`：A30检查点身份无重复，13满足/17不满足；M01–21共63单元/126检查点、X15、UNI8、四场景4；原问题26行=17 open+9 conditional，条款关联26行无遗漏；原符号文件86/节点2507核对一致。六份本次文档73个相对文件/目录链接均存在，11个fragment按标题/显式anchor核对无缺失，六文件无行尾空白。首次fragment检查器错误双转义Unicode类别而误报，修正检查器后11项通过；未因检查器误报修改原链接。A目录外unstaged diff仍仅既有pnpm-lock.yaml 419增/415删，staged源码/tests/公共文档状态保留。本轮没有运行测试或业务探针；这些文档检查不构成实现通过证据。末次get_goal仍返回旧objective/paused，未改工具状态。

| 证据层级 | 已有代表与可证明范围 | 不能推出的结论/最终处置 |
| --- | --- | --- |
| 源码阅读/AST | 86文件/2507节点及后补application/continuation/观测表 | 证明读取/责任，不证明2507断言或全行为通过；条款已逐项处置 |
| deterministic/source controls | host/input/commit/projection/metadata等既有测试，命令和分案见原章节 | fixture正常/注入失败，各保留边界；不替代真实provider/生产装配 |
| 正式factory/application + source sidecar/SDK | run-JEaTbp、hh1XMk、dUqnGU、9TCqEN；真实native/WS/stdio | 有完整应用证据不等于真实模型/隔离/线上；确认反例判不满足，正常控制不抵消 |
| 实际本机effect/transport | run-sZF72G/FqlxBA/x7W57l真实Bash；run-wmeNXV实际TCP响应丢失/socket close | 实际文件/套接字不等于远端provider；注入持久故障与真实effect各自标注 |
| 真进程退出/冷恢复 | run-HPQTMs、KWeBLb、CfNnUD、bwnONm及receiver重启 | SIGKILL/独立cold有实证；post-write gate不称syscall故障，partial字节注入不称自然短写/断电 |
| source与built | 早期source worker入口失败、built3/3，随后原source worker显式loader8案 | 两类证据分别保留；显式source worker通过不改写原spec失败，也不继承built当前源码通过 |
| Linux/nsjail/provider档案 | D exact-HEAD 62PASS/2FAIL/3NOT_RUN/1N/A总体FAIL；E r3真实vLLM/nsjail3PASS | 旧基线/不同profile非当前dirty源码；nsjail在非默认PATH，不能称不存在。A同版隔离/真实取消证据不足 |
| StaffDeck/SOP/浏览器/部署 | 原SOP4失败及fixture原因；real-deployment缺websockets/staffdeck_harness；本轮无浏览器验收 | 保留尝试与限制，完整跨应用/部署证据不足，不继续无限修环境或探针 |
| 双实体统一sink/目标能力 | 已读A producer/TraceStore/accept/buffer/Gateway entityStore接线 | A host/commit trace未自动进入entityChange查询；现有fixture双实体不证明两A生产实体联合。证据不足属于接线/行为缺口，不伪称代码不可读 |

### 停止的subagent admission-race探针

保留[subagent-admission-race.mjs](subagent-admission-race.mjs)及三个run。它在真实`SubagentSessionHost.create`构造子Handle后、返回manager前加gate；不是替换子实现。新审查标准下停止继续扩展或为变绿而改断言/重跑。

- [run-c5FEwm](artifacts/subagent-admission-race/run-c5FEwm/) close/shutdown业务两案均完成，失败为探针错误假设“全程仅一个provider”；关闭/维护可能创建下一generation，不是同generation重复dispose。
- [run-eBs3pQ](artifacts/subagent-admission-race/run-eBs3pQ/) 两案及当时verifier通过，verification.json记2 cases/2 cold restores/26-17-9/sourceTests unchanged；按generation计数无重复释放。held期间关闭未完成，release后子rollback、child model0/无child native，root aborted、Handle/scope disposed。
- [run-DToKmX](artifacts/subagent-admission-race/run-DToKmX/) close report已保存，随后错误断言要求第二provider栈含`createPersistentSessionStorage`而exit1；shutdown案没有执行。failure/report实际栈为`ProjectRuntimeRegistry.resolve → ProjectMemoryMaintenanceController.schedule:51 → GatewayRuntimeRefreshBundle.afterTurnCompleted:131 → createLocalGateway:1483 → InProcessGateway:1788`。因此status-writer起因假设未确认，已观测起因是after-turn memory maintenance。finally cleanup.json保留。

当前脚本仍含该过窄断言，不是可宣布全通过的最终验收器；现有raw JSON各按生成时版本解释。这里只确认受控构造窗口rollback/排空局部证据，父子所有故障、真实资源占用/provider、watcher/实际syscall交错仍不足。脚本/断言失败不新增产品问题，不改变A conditional或E confirmed。无本轮新业务进程启动。

## 2026-10-19 Nested Continuable Parent Close And Application Shutdown

A-only [subagent-parent-disposal.mjs](subagent-parent-disposal.mjs), final `artifacts/subagent-parent-disposal/run-hh1XMk/`, uses complete createLocalGateway, authenticated SDK WebSocket, production factory/native storage/default source stdio AgentLoop. A deterministic model invokes the real `subagent` tool twice (maxDepth2); the child finishes successfully and remains resident while its grandchild blocks in model streaming. The probe waits for grandchild model entry and child Handle.whenIdle before formal extension reload retires the project runtime. Cases then call SDK parent close or complete application.dispose. No loop double, fake abort result, persistence rejection or disposer replacement is used. A temporary prototype wrapper observes normal parent bindings and delegates every Handle.dispose to the captured original implementation; it records first disposal separately from repeated cached calls. It is restored in finally.

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/A/subagent-parent-disposal.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/subagent-parent-disposal.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/subagent-parent-disposal.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/subagent-parent-disposal/run-hh1XMk
```

Both cases and standalone verifier exit0. Native storage is captured through a transparent native-layout adapter; its wrapper only signals completion of root title recording. Root title provider is deliberately held through teardown and ignores cancellation. Children do not receive this provider, and createAgentSession168 disables automatic title on isSubagent sessions. Thus exactly one title generation is expected, not three. The synthetic title disposer records project generation/state but does not emulate a real network provider's cancellation behavior.

| Observation | SDK close | Complete shutdown |
| --- | --- | --- |
| Project runtime with all three Handles | active / sessionLeases1 | same |
| After extension invalidation | retired / sessionLeases1 | same |
| First disposal completion order | grandchild, child, root | same |
| Grandchild model / native result | signal aborted / aborted | same |
| Child native result | success | success |
| Provider dispose | once, root draining / both descendants disposed | same |
| Final old runtime | disposed / leases0 | same |
| Root model calls | 2, original two-round tool turn | 3, extra settlement followup |
| Root native / after late title memory | 33 / 34 entries | 51 / 52 entries |
| Child / grandchild native | 35 / 17 entries | same |
| Root title after closure | un-aborted, memory-only | same |
| Observed source sidecars | 30820/30847/30860 | 30876/30900/30917/30930 |
| Fresh native restore / original SDK replay | all three valid / exact | all three valid / exact |

The normal tree result verifies inherited project-resource lifetime: only root ProjectSessionRuntimeBundle acquires a project session lease; child compositions inherit scope/router/model/services and manager owns their Handles/storage. Parent close starts with root draining, then root's dispose-start listener drains exact descendants before root resources release. Manager recursively waits for grandchild, then child. Provider observes descendant handles disposed before final root lease releases, with no lease underflow or repeated project provider cleanup. Parent dispose is called twice by close (session_closed and agent_removed); shutdown calls it three times (session_shutdown, agent_removed, factory disposed), but AgentHandle caches its disposal. These call counts do not indicate repeated resource release.

Application shutdown differs at admission. LocalGatewayLifecycleBundle44-66 first stops external Gateway admission, drains manager, then shuts down router. Manager.notifySettlement511-524 tests exact active parent, not manager draining state; root is still active while manager removes child. Its settlement notice calls root.followup, starts the ordinary queued pump/default source sidecar and writes another successful native root turn before router drains. It is an internal Handle turn with no additional Gateway registry run. Original SDK completed run/events/replay remain unchanged; no extra client submission was issued. This was observed in both run-zDnUVF and run-hh1XMk, but exact extra-work completion depends on scheduling and the fast deterministic model. Verifier bounds possible observed sidecars3-4 instead of promising every shutdown must start/finish one extra model turn. This is a shutdown/admission ownership boundary pending owner agreement, not a newly classified issue or proof of external work after Gateway acceptance.

Child physical location follows direct parent IDs: child is `chats/<root>/subagents/<child>.jsonl`; grandchild is `chats/<child>/subagents/<grandchild>.jsonl`, not recursively within root's child directory. Independent verifier constructs formal storage with each direct-parent binding and restores six logs; all entries match captured physical JSONL, diagnostics[]. This proves these exact native restore paths only, not recursive fork/delete/catalog discovery correctness. Original SDK replay is exact without extra model dispatch. Seven final observed source sidecars are independently absent, all Handles disposed, one project provider disposal, source/tests git status matches provenance. Status comparison is not a byte-level source comparison. Ledger remains26 rows/17 reproduced-open/9 conditional-contract-gap.

Retained failed runs: run-MVKGBH first asserted disposal call completion list2/1/0 without distinguishing duplicate root callers; it also routed one post-tool child request as root because the last user message was tool_result. run-bZQXcN corrected these but selected the first native storage instance (empty preflight storage), so its old-memory title assertion failed. run-zDnUVF corrected live storage selection and ran both cases; its assertion fixed sidecar count at3, failing shutdown's observed extra settlement turn. The current independent verifier passes run-zDnUVF's saved reports, but its original failure.json remains. Final run-hh1XMk was freshly executed and completed both cases plus verifier. All earlier reports/failures remain retained; none is claimed as the original successful final command.

Only A files/artifacts written. Normal tree close/shutdown, not child-cleanup rejection, creation/disposal race, replacement while nested work is admitted, real provider cancellation, independent host restart, Linux/nsjail, browser or deployment acceptance. A-DISPOSE-001 remains P2 conditional, E-11 stays read-only confirmed;26/17/9 unchanged and overall goal active.

## 基线和变动

指定 worktree `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`；启动 branch `standalone_alpha1_clean_1009`；HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`。启动时约 79 项既有修改，覆盖 architecture docs、Loop/Context/TurnRunner/transport/gateway/sandbox/session/tool 与相关测试，还有各组审核文件。原命令记录保留在本 chat；未将其他人的 staged/unstaged 改动撤回。本轮后段可见既有文件改为 staged，pnpm-lock.yaml 还有 unstaged 修改，来源非本组。

本组手工写入仅本目录：README、coverage、issues、evidence、behavior-review、reproduce.mjs、symbol-inventory.mjs、symbol-coverage-ledger.mjs、symbol-coverage-ledger.md、symbols.md。无生产代码/测试编辑，无 reset/clean、commit/push、部署或共享 dist 写入。复现使用内存数据；条件性 operation 恢复使用两个 writer 共享同一个内存 SessionRuntime，不是进程崩溃/磁盘重启证据。

## 112 项聚焦测试

命令（在上述 worktree 执行）：

```sh
env -u NODE_OPTIONS node --import /Users/a1/Desktop/claw/openbmb/PilotDeck/node_modules/tsx/dist/loader.mjs \
  --test --test-force-exit --test-timeout 120000 \
  tests/agent/runtime/A-commit-owner.spec.ts \
  tests/agent/runtime/commit-candidate-isolation.spec.ts \
  tests/session/A-persistence-contract.spec.ts \
  tests/agent/session/host-turn-finalization.spec.ts \
  tests/agent/session/host-turn-units.spec.ts \
  tests/agent/session/agent-turn-inbox.spec.ts \
  tests/agent/session/steer-mailbox.spec.ts \
  tests/agent/session/turn-steer-delivery.spec.ts \
  tests/session/turn-metadata-tail.spec.ts \
  tests/agent/loop/loop-commit-units.spec.ts
```

session 46666，exit 0：**112 pass、0 fail、0 cancelled、0 skipped，3257.96 ms**。确定性/进程内测试，其中 persistence 用例包含本机文件操作；不是本轮真实 provider、真实 sidecar 子进程或 nsjail 验收。没有修改测试、放宽断言或继承历史结果。初次本地 `node --import tsx` 缺包、`npx tsc` 命中占位实现；后来用已存在的主 checkout 工具绝对路径克服该限制，不再报告“未运行测试”。

## 聚焦类型检查

```sh
env -u NODE_OPTIONS node /Users/a1/Desktop/claw/openbmb/PilotDeck/node_modules/typescript/bin/tsc \
  --noEmit --strict --skipLibCheck --module NodeNext --moduleResolution NodeNext \
  --target ES2022 --types node \
  src/agent/runtime/context/CommitReceipt.ts \
  src/agent/session/AgentTurnInbox.ts src/agent/turn/TurnRunner.ts \
  src/session/metadata/SessionMetadataStore.ts \
  src/session/persistence/InMemorySessionPersistence.ts \
  src/session/persistence/JsonlSessionPersistence.ts
```

session 19035，**exit 0，无诊断**。只验证该入口的类型依赖图，不等于全仓 typecheck/build；没有输出 dist。

## 当前反例

```sh
env -u NODE_OPTIONS node --import /Users/a1/Desktop/claw/openbmb/PilotDeck/node_modules/tsx/dist/loader.mjs \
  docs/architecture/runtime-review-20261016/A/reproduce.mjs
```

最终执行 exit 0，脚本断言的是当前缺陷可重现，不是修复通过：

```text
A-INPUT-001 {"saved":"changed","receiptInput":"original"}
A-INPUT-001 synthetic {"saved":"synthetic-changed","receiptInput":"synthetic-original"}
A-INPUT-001 native-jsonl {"live":{"saved":"native-changed","receiptInput":"native-original"},"reopened":{"acceptedInput":"native-changed","receiptInput":"native-original","entryTypes":["turn_started","accepted_input","turn_result"],"diagnostics":[]}}
A-INPUT-001 factory-handle-native {"events":["session_started","setup_completed","turn_started","input_accepted","user_prompt_submitted","turn_completed","session_ended"],"acceptedInput":"handle-native-changed","receiptInput":"handle-native-changed","entryTypes":["turn_started","accepted_input","session_metadata","turn_result","session_metadata"],"diagnostics":[],"timeline":[{"stage":"caller-mutate-before","text":"handle-native-original"},{"stage":"caller-mutate-after","text":"handle-native-changed"},{"stage":"query-enter","text":"handle-native-changed"},{"stage":"query-release","text":"handle-native-changed"}]}
A-INPUT-001 factory-followup-native {"acceptedInput":"followup-original","receiptInput":"followup-original","entryTypes":["agent_turn_enqueued","turn_started","accepted_input","session_metadata","turn_result","session_metadata"],"diagnostics":[],"timeline":[{"stage":"admission-resolved","text":"followup-original","itemId":"item-input-followup-native"},{"stage":"caller-mutate-after-admission","text":"followup-changed"},{"stage":"query-enter","text":"followup-changed"},{"stage":"query-release","text":"followup-changed"}]}
A-INPUT-001 factory-handle-synthetic {"events":["session_started","setup_completed","turn_started","input_accepted","user_prompt_submitted","turn_completed","session_ended"],"saved":"synthetic-handle-changed","receiptInput":"synthetic-handle-original","entryTypes":["turn_started","accepted_input","session_metadata","turn_result","session_metadata"],"diagnostics":[],"timeline":[{"stage":"caller-mutate-before","text":"synthetic-handle-original"},{"stage":"query-enter","operationId":"turn-input-synthetic-handle:accepted-input","text":"synthetic-handle-original"},{"stage":"query-mutate","operationId":"turn-input-synthetic-handle:accepted-input","text":"synthetic-handle-changed"},{"stage":"query-release","operationId":"turn-input-synthetic-handle:accepted-input","text":"synthetic-handle-changed"},{"stage":"query-enter","operationId":"turn-input-synthetic-handle:result","text":"synthetic-handle-changed"}]}
A-RECORDKIND-001 factory-handle-native {"events":["session_started","setup_completed","turn_started","input_accepted","user_prompt_submitted","assistant_message","tool_result","file_artifacts","turn_completed","session_ended"],"recordKinds":["assistant_message","tool_result_message"],"assistantMatches":[{"role":"assistant","text":"assistant-public-record-kind"}],"toolMatches":[],"diagnostics":[]}
A-ARTIFACT-001 sampling-race {"hashCalls":2,"artifactSize":10,"artifactSha256":"358c9a49df91d453d59589a0a222c38edbde16485744fa4d2299792085e74b6d","sampledSize":10,"sampledSha256":"358c9a49df91d453d59589a0a222c38edbde16485744fa4d2299792085e74b6d","actualSize":17,"actualSha256":"72fb0f9ba06752f72bf24d82a58fdd2a3a6a23eecb85a7c6a754b91c0227aff6"}
A-ARTIFACT-001 persistence-failure {"eventTypes":["turn_started","input_accepted","user_prompt_submitted","tool_result","file_artifacts","turn_completed"],"durableEntryTypes":["turn_started","accepted_input","turn_result"],"durableArtifactCount":0,"completed":true,"liveArtifact":true}
A-ARTIFACT-001 live-history-split {"liveTypes":["file_artifacts"],"liveArtifactCount":1,"historyArtifactCount":0,"historyMessageKinds":["text","tool_result"]}
A-GATEWAY-001 registry-append-failure-reattach {"executions":1,"firstTypes":["error"],"firstUnknowns":1,"secondTypes":[],"secondLength":0,"liveGetState":"accepted","liveGetLastSeq":0,"liveEventsLength":0,"persistedState":"accepted","persistedLastSeq":0,"restartedState":"interrupted","restartedLastSeq":0,"restartedEventsLength":0,"restartedRetryLength":0,"executionsAfterRestartRetry":1}
A-GATEWAY-001 ws-read-restart {"firstState":"accepted","firstLastSeq":0,"firstEvents":0,"firstReattachState":"accepted","restartedState":"interrupted","restartedLastSeq":0,"restartedEvents":0,"restartedReattachState":"interrupted"}
A-META-001 {"liveTitle":"new","replayTitle":"old"}
A-META-002 {"savedTitle":"original","liveTitle":"changed","savedModel":"original","liveModel":"changed"}
A-COMMIT-001 conditional {"recoveredConfirmation":"entries","recoveredEntries":1,"saveCalled":0}
A-USAGE-001 {"savedCost":0.5} projectedCost=undefined
A-COMPACT-001 injected-unknown {"result":"failed","events":["turn_started","compaction_started","control_boundary","compaction_failed","turn_result"],"terminal":"error"}
A-COMPACT-001 gateway-terminal-projection {"eventTypes":["agent_status","assistant_text_delta","turn_completed"],"completionReason":"model_error","registryState":"completed","registryResultReason":"model_error","replayTypes":["agent_status","assistant_text_delta","turn_completed"]}
A-PERSIST-001 injected-ack-loss {"runtimeSequence":1,"durableSequences":[1,1],"restoreError":"sequence_not_increasing"}
A-PERSIST-001 jsonl-ack-loss {"durableSequences":[1,1],"restoreError":"sequence_not_increasing"}
A-SUBSCRIBER-001 reentrant-read {"outcome":"timeout","callbackStarted":true,"state":{"sequence":0,"lastEntryId":null}}
A-CHAIN-001 cycle-overflow {"restoreAccepted":true,"chainError":"RangeError"}
A-RESTORE-003 restore-state-mismatch {"firstSequence":1,"secondSequence":1,"secondParent":null,"readSequences":[1,1]}
A-COMMIT-002 cross-session-operation-reuse {"saves":1,"sameReceipt":true,"sessions":["session-one"]}

The synthetic-message line uses the same accepted-input commit gate as the blocks probe. Mutating the nested synthetic content while `queryCommitEntries()` is waiting changes the durable entry without changing the frozen `runtimeCommit.input`; this extends A-INPUT-001 to the host-injected candidate path and does not claim Gateway validation or model behavior.

2026-10-18 A-INPUT-001 native JSONL/reopen probe: a formal `createAgentProjectSessionStorage` and real `TurnRunner` used a gated `queryCommitEntries()` while the caller mutated the nested blocks candidate. The durable accepted-input payload captured `native-changed`, while the same entry's attributed `runtimeCommit.input` remained `native-original`. After disposal and a fresh storage restore, both values were still present with `turn_started → accepted_input → turn_result` and no diagnostics:

```text
A-INPUT-001 native-jsonl {"live":{"saved":"native-changed","receiptInput":"native-original"},"reopened":{"acceptedInput":"native-changed","receiptInput":"native-original","entryTypes":["turn_started","accepted_input","turn_result"],"diagnostics":[]}}
```

This extends the existing in-memory blocks/synthetic evidence to the selected native JSONL composition and reopen path. It remains a submission-side aliasing issue: no Gateway validation, real provider, sidecar, or production deployment behavior was inferred, and A-INPUT-001 remains reproduced-open.

2026-10-18 A-INPUT-001 public factory/handle follow-up: the same mutation was driven through `createAgentSessionWithStorage()` and `AgentHandle.submit()` with the native JSONL transcript. The public chain emitted `session_started`, `setup_completed`, `turn_started`, `input_accepted`, `user_prompt_submitted`, `turn_completed`, and `session_ended`. The caller mutation happened before `queryCommitEntries()` entered, so both the durable accepted input and `runtimeCommit.input` were `handle-native-changed`; after reopen the transcript contained the expected lifecycle metadata and no diagnostics. This is positive evidence that the public handle boundary stabilizes the blocks candidate before the commit owner runs. It does not erase the direct `TurnRunner` aliasing finding, and it does not cover queued/admission copies, synthetic messages, or non-native providers; A-INPUT-001 remains reproduced-open for the broader submission contract.

2026-10-18 A-INPUT-001 queued follow-up/native JSONL follow-up: `AgentHandle.followup()` admitted a blocks input, then the caller mutated its original object after admission. The durable queue entry was `followup-original`; the query gate later observed the caller's `followup-changed`, while both reopened accepted input and `runtimeCommit.input` remained `followup-original`. The transcript contained `agent_turn_enqueued → turn_started → accepted_input → session_metadata → turn_result → session_metadata` with no diagnostics. This is positive evidence that `AgentTurnInbox.snapshotQueuedTurn()` isolates the queued admission candidate. It does not prove direct `TurnRunner` callers or synthetic messages share the same copy boundary, so A-INPUT-001 remains open.

2026-10-18 A-INPUT-001 queued synthetic follow-up/native JSONL probe: `AgentHandle.followup()` admitted ordinary text plus `syntheticMessages`, then the caller mutated the original synthetic message after admission. The query gate observed `followup-synthetic-changed`, but the reopened accepted input and its `runtimeCommit.input` both remained `followup-synthetic-original`; lifecycle entries were `agent_turn_enqueued → turn_started → accepted_input → session_metadata → turn_result → session_metadata`, with no diagnostics. This extends the positive `AgentTurnInbox.snapshotQueuedTurn()` copy boundary to nested synthetic messages. It does not repair the direct `AgentHandle.submit()` synthetic aliasing path, so A-INPUT-001 remains reproduced-open.

2026-10-18 A-INPUT-001 public synthetic/native JSONL probe: `AgentHandle.submit()` received ordinary text plus `syntheticMessages`. A mutation performed inside the accepted-input `queryCommitEntries()` gate changed the caller-owned synthetic message before the save closure ran. The public lifecycle completed normally; after reopen, `accepted_input` contained `synthetic-handle-changed` while the same entry's `runtimeCommit.input` retained `synthetic-handle-original`, with no diagnostics. This confirms that the public handle/factory path stabilizes ordinary blocks and queued follow-up inputs but does not stabilize the separately exposed `syntheticMessages` candidate before the accepted-input commit. A-INPUT-001 therefore remains reproduced-open at the M02/M04/X01 boundary.

2026-10-18 A-RECORDKIND-001 public factory/native JSONL probe: `AgentHandle.submit()` drove a synthetic loop whose host persistence committed one assistant message and one tool-result message. After native reopen, the durable message entries were `assistant_message` and `tool_result_message`; `searchNodeSessionHistory()` returned the assistant text but no match for the tool-result text, with no diagnostics. The public lifecycle included `assistant_message`, `tool_result`, `turn_completed`, and session events. This extends the existing writer-port difference to the formal factory/handle path and confirms the native read-side search omission is reachable without directly constructing a writer; A-RECORDKIND-001 remains reproduced-open.
2026-10-18 A-RESTORE-003 native composition probe: formal `createAgentProjectSessionStorage` restored one `turn_started`, then an injected `{sequence:0,lastEntryId:null}` seed allowed a second `turn_started` to persist. Native raw read returned `[[1,"turn-1",null],[1,"turn-2",null]]` with no diagnostics. This confirms the mismatch is reachable through selected native storage after an incorrect reload seed; normal factory reload supplies a matching snapshot and remains unclaimed as a default failure.

2026-10-18 A-RESTORE-003 native reload-seed matrix: three independent formal native storage cases restored one durable `turn_started`, applied an incorrect writer state, appended a second event, and reopened the raw transcript. The results were:

```text
A-RESTORE-003 native-seed-matrix [{"name":"behind","seed":{"sequence":0,"lastEntryId":null},"rawSequences":[1,1],"rawParents":[null,null],"diagnostics":[],"freshRestoreError":"Session event sequence must increase strictly: received 1 after 1."},{"name":"ahead","seed":{"sequence":2,"lastEntryId":"native-seed-1"},"rawSequences":[1,3],"rawParents":[null,"native-seed-1"],"diagnostics":[]},{"name":"foreign-parent","seed":{"sequence":1,"lastEntryId":"foreign-parent"},"rawSequences":[1,2],"rawParents":[null,"foreign-parent"],"diagnostics":[]}]
```

The native writer and raw reader report no diagnostics for the ahead or foreign-parent cases, even though the resulting log has a sequence gap or a parent identity absent from the log. This extends A-RESTORE-003 from a direct runtime mismatch to the selected native storage composition. It still does not claim that the normal `ProjectSessionFactory.recreateSession()` path supplies an incorrect snapshot; the issue remains conditional on stale, ahead, or otherwise unverified reload state.

The same native composition also demonstrates a domain-bracket bypass. A valid `turn_started → compaction_started` prefix was restored, then a stale `{sequence:0,lastEntryId:null}` seed reset the runtime domain state before a `turn_result` append. The physical file retained append order and no reader diagnostics, while the sorted reader exposed duplicate sequence 1 and reordered the result before the pending compaction:

```text
A-RESTORE-003 native-domain-bypass {"fileTypes":["turn_started","compaction_started","turn_result"],"fileSequences":[1,2,1],"readTypes":["turn_started","turn_result","compaction_started"],"readSequences":[1,1,2],"diagnostics":[],"freshRestoreError":"Session event sequence must increase strictly: received 1 after 1."}
```

This confirms that an unverified reload seed can bypass the domain's pending-compaction closure check at append time, while a fresh runtime later rejects the same persisted log. It remains conditional on stale or malformed reload state; normal factory recreation with a matching snapshot is still not claimed to fail.

2026-10-18 A-SESSIONPATH-001 native session-path collision probe: two formal native storages were created for logical session IDs `channel/a` and `channel-a`. `sanitizeSessionIdForPath()` selected the same JSONL path. After the first session wrote one accepted-input event, the second session restored that foreign event, appended its own event as sequence 2 with the first event as `parentEntryId`, and the persistence reader returned both session IDs with no diagnostics:

```text
{"samePath":true,"restoredSessionIds":["channel/a"],"nextSequence":2,"rereadSessionIds":["channel/a","channel-a"],"diagnostics":[]}
```

This is a native path/identity composition finding, not evidence against selected non-native providers or arbitrary Gateway session-key generation. It remains conditional until collision handling, requested-session filtering, and provider-specific path contracts are jointly verified.

The destructive side is also affected. With the same shared native path populated by `channel/a`, `createLocalGateway({ projectRoot, pilotHome })` accepted `deleteSession({ sessionKey: "channel-a" })` and removed the file. Both the `channel/a` and `channel-a` storage views then reported the transcript absent:

```text
{"samePath":true,"before":true,"deleteOutcome":"resolved","afterSlash":false,"afterDash":false}
```

This confirms a native delete-by-sanitized-path side effect; it does not establish behavior for provider-backed storage or collision-free session IDs.

The compatibility recorded-entry path has the same identity boundary. A native writer for `session-a` accepted a `recordEntry()` envelope carrying `session-b`; the raw persistence reader and a fresh restore both returned the two logical session IDs without diagnostics:

```text
{"loaded":[{"sessionId":"session-a","turnId":"turn-a","sequence":1},{"sessionId":"session-b","turnId":"turn-b","sequence":2}],"restored":[{"sessionId":"session-a","turnId":"turn-a","sequence":1},{"sessionId":"session-b","turnId":"turn-b","sequence":2}],"diagnostics":[]}
```

No production caller of `recordEntry`/`appendRecorded` was found in the current source scan, so this is compatibility-port evidence within A-SESSIONPATH-001 rather than a default Gateway claim.

2026-10-18 A-SESSIONPATH-001 native subagent-path collision probe：sidechain storage 复用 `sanitizeSessionIdForPath()`。独立 child IDs `child/a` 与 `child-a` 生成相同的 sidechain JSONL；第二 child restore 得到第一 child 的 sessionId，随后追加 sequence 2 并以第一条 entry 为 parent，reader 无 diagnostics：

```text
A-SESSIONPATH-001 native-subagent-path-collision {"samePath":true,"restoredSessionIds":["/var/folders/...::sub::child/a"],"nextSequence":2,"rereadSessionIds":["/var/folders/...::sub::child/a","/var/folders/...::sub::child-a"],"diagnostics":[]}
```

该结果把 primary path collision 扩展到 M01/X01 child sidechain ownership；仍归入 A-SESSIONPATH-001，不新增 issue。它是 native filesystem composition 证据，不覆盖 external provider、跨进程 fencing 或真实 subagent process crash。

2026-10-18 A-DISPOSE-001 deterministic teardown probe:

```text
A-DISPOSE-001 transcript-close-skips-loop-dispose {"closeCalls":1,"loopDisposeCalls":0,"error":{"message":"transcript close failed"}}
```

The writer close failure was injected at the `AgentTranscriptWriter.close` boundary. It proves the current `TurnRunner.dispose()` ordering skips loop disposal after a close rejection; it does not prove a real filesystem/provider close failure or a production sidecar leak.

The same failure was then observed through the actual session factory. `AgentHandle.dispose()` ran the configured disposer and the bundle-owned storage disposer, but did not invoke the session/turn teardown; a direct `AgentSession.dispose()` invoked the failing transcript close and again skipped loop disposal:

```text
A-DISPOSE-001 factory-composition {"afterHandle":{"handleState":"disposed","configuredDisposerCalls":1,"storageDisposeCalls":1,"transcriptCloseCalls":0,"loopDisposeCalls":0},"afterSession":{"transcriptCloseCalls":1,"loopDisposeCalls":0,"error":{"message":"transcript close failed"}}}
```

This separates the factory's handle/resource ownership boundary from the `TurnRunner` close ordering. It does not establish that production callers expect `handle.dispose()` to close the session transcript, nor does it provide real provider/filesystem, sidecar process, or crash recovery evidence.

2026-10-18 A-DISPOSE-001 active public handle/native JSONL probe: `AgentHandle.submit()` entered a gated synthetic loop, then the probe called the public `handle.dispose("audit-active-dispose")`. The handle changed from `active` to `disposed`, the session abort signal reached the loop, and the submit stream completed with a durable `turn_result` of `aborted/aborted_streaming`; native entries were `turn_started → accepted_input → session_metadata → turn_result → session_metadata`, with no diagnostics. The handle disposal did not invoke the injected loop disposer (`loopDisposed=0`), matching the existing factory ownership boundary: handle disposal drains/aborts the active turn and runs its configured resource disposer, while `AgentSession.dispose()` owns `TurnRunner.dispose()`/loop cleanup. This is deterministic native JSONL evidence for M01/M03/M04 teardown ordering; it does not establish sidecar/process-kill or real provider cleanup behavior, and A-DISPOSE-001 remains conditional.

The same collision was then read through a real `createLocalGateway` with the native provider. Requesting `readSessionMessages({sessionKey: "channel-a"})` after only `channel/a` had written returned the foreign prompt as a `channel-a` history message, with no diagnostic:

```text
{"messages":[{"sessionKey":"channel-a","text":"foreign prompt","turnId":"turn-a","sequence":1}],"total":1}
```

This confirms the collision reaches the Gateway read-side projection; it still does not establish the behavior for a selected non-native provider.

Native catalog/search show the same identity split. `listProjectSessions()` labels the shared file as `channel-a`, while `searchNodeSessionHistory({sessionId: "channel-a", query: "from-slash"})` returns a match whose durable entry identity is still `channel/a`:

```text
{"listed":[{"sessionId":"channel-a","firstPrompt":"from-slash"}],"searched":[{"sessionId":"channel/a","text":"from-slash"}]}
```

The reproducer now asserts the storage, Gateway read, catalog, and search observations together.
A-PROJ-001 injected-diagnostic-failure {"committed":1,"snapshot":{"asOfSequence":1,"values":{"bad":0,"good":0}}}
A-REGISTRY-001 injected-listener-failure {"error":"listener boom","definitions":[{"name":"throwing-register","version":1}],"listenerActive":true}
A-HYDRATE-001 injected-partial-hydrate {"error":"hydrate boom","snapshot":{"asOfSequence":1,"values":{"good":{"count":1}}}}
A-RESTORE-001 {"afterRestore":{"sequence":1,"readEntries":0},"afterAppendSequences":[2]}
A-STEER-001 injected-projection-failure-after-ack {"records":["insert:item-1","claim:item-1"],"remaining":[]}
A-HOST-001 enabled-precondition-throw {"error":"precondition failed","eventTypes":[],"unitIds":[]}
```

2026-10-18 A-HOST-001 formal-path scope check: the public `createAgentSessionWithStorage` composition was traced through `createAgentSession.ts:83-215`, `AgentSession.ts:192-240`, and `TurnRunner.ts:187-301`. The factory exposes loop/runtime dependency seams and `AgentSession` supplies the fixed `hostLifecycle` callbacks, but `TurnRunner` constructs its `HostTurnUnit` definitions internally; no supported option injects a host unit or its `enabled()` callback. Therefore no native JSONL selector is claimed for this defect. The direct `HostTurnUnitRuntime.dispatch()` probe remains the authoritative bounded reproduction, and the issue stays open pending a production composition path or an explicit host-unit injection contract.

The added A-SUBSCRIBER-001 probe uses the public async subscriber type and calls `runtime.read()` from inside the callback. The callback starts, then waits on `flush()`/`commitTail` while the append waits on the callback; the 500ms bounded probe times out without sequence advancement. Built-in persistence, projection, checkpoint, and transcript subscribers were traced and do not call back into `read()` or `flush()` from their callback, so this remains a conditional extension/custom-adapter contract gap rather than a default-path production finding.

2026-10-18 A-COMPACT receiver-side probe: feeding `GatewayManualCompactionCoordinator` a returned `failed` result emitted `agent_status(outcome=failed)`, `assistant_text_delta("Compaction failed: unknown replacement")`, and `turn_completed(finishReason=model_error)`. Feeding the same coordinator a thrown `Error` with `code=AGENT_LOOP_RESULT_UNKNOWN` emitted only a recoverable `error(code=manual_compaction_failed)`. The returned-failed path was then appended to a `FileRunRegistry`; its record became terminal `completed` with `result.finishReason=model_error`. Thus the controller's current unknown-to-failed conversion is not merely a local result-label mismatch: the default Gateway/registry path records a terminal model error and permits the caller to treat an uncertain replacement as completed. No production code was changed; this remains A-COMPACT-001 evidence.

2026-10-18 pure manual-compaction/Gateway command rerun: `manual-compaction-controller.spec.ts`, `gateway-manual-compaction-coordinator.spec.ts`, and `manual-compaction-command.spec.ts` passed **17/17**. This covers normal replacement, missing-summary, abort-before/after-write, restart replay, command validation, deadline abort, busy mapping, and injected coordinator projection. The combined run also included `run-registry.spec.ts`; its three source-run worker failures were the known unbuilt-worker marker timeouts, so they are not counted as manual-compaction failures. Built-worker registry evidence remains separate.

有 Node SQLite ExperimentalWarning，无执行失败。第一次脚本引用错了 SessionRuntime 路径，修正为 `src/session/events/SessionRuntime.ts` 后以上完整脚本通过；错误运行不计为有效复现。A-INPUT 使用公开合法 blocks union，并以 query gate 固定交错时序；metadata 两条使用实际 InMemoryTranscriptWriter 和实际 replay projection；A-COMMIT 仅端口多条回调条件成立，尚未发现生产触发点；A-USAGE 是实际 summary 投影。A-COMPACT 使用实际 controller/recorder 和有效 summary 候选，内存 writer 在真实 append 后注入 unknown；这是 unknown 传播行为反例，不是磁盘或进程故障现场。

同一次脚本执行还包含 A-PERSIST-001 的真实 JSONL 文件 append-after-ack-loss、A-REGISTRY-001 的 listener 失败残留注册、A-HYDRATE-001 的部分切换和 A-STEER-001 的 ack 后 projection 失败；这些均为当前工作树行为，仍不是进程崩溃或真实磁盘断电现场。A-PERSIST-001 在内存 persistence 及真实 JSONL 两条路径均得到重复 sequence，证明运行态继续接收新 append 会重用 sequence。A-PROJ-001 是自定义 projection `onError` 再抛错的注入，证明同一 watermark 下可留下未更新 cell；默认生产装配未传该诊断回调，适用性仍需装配复验。A-RESTORE-001 针对公开 `InMemorySessionEventStore` 兼容实现，证明 restore 更新 runtime 后 `read()` 仍查独立 persistence；A-STEER-001 则证明 steer projection 抛错后既没有 applied event 也没有 close-time unapplied event。

2026-10-18 A-RESTORE-001 comparative probe：对同一条 sequence=1 entry 分别执行 base `SessionRuntime`、`InMemorySessionEventStore`、`JsonlSessionEventStore` 与 native `createAgentProjectSessionStorage` 的 `restore/read/append/read`。输出为 `base: afterRestore=[1], next=2, afterAppend=[1,2]`；`memory: afterRestore=[], next=2, afterAppend=[2]`；`jsonl: afterRestore=[], next=2, afterAppend=[2]`；`native: restoreEntries=[1], eventRead=[1], persistence=[1], next=2, after=[1,2]`。这证明问题存在于两个 legacy facade 的独立 provider read，不存在于 native ProjectSessionStorage 的 load-then-runtime.restore 装配；A-RESTORE-001 仍 open，范围已收窄为兼容实现合同。

2026-10-18 A-USAGE-001 cumulative projection/checkpoint probe：构造两个合法 `turn_result`，usage 分别为 `{inputTokens:3,outputTokens:2,totalTokens:5,nativeCost:0.5}` 与 `{inputTokens:7,outputTokens:4,totalTokens:11,nativeCost:0.25}`。直接 `projectAgentTranscriptEntries`、live `SessionProjectionDriver`、checkpoint encode 及 cold hydrate 均得到 token 累计 `{inputTokens:10,outputTokens:6,totalTokens:16}`，但四个 projection/checkpoint 结果均没有 `nativeCost`；原始 entries 仍各自保留该字段。该结果把问题限定为 turn-summary projection/checkpoint 的字段丢失，不是累计 token 的算术错误，也不是单轮偶发现象。

2026-10-18 focused regression rerun：`tests/agent/session/agent-loop-factory.spec.ts`、`tests/agent/runtime/commit-receipt.spec.ts`、`tests/session/session-projection-registry.spec.ts` 共 **22 pass、0 fail、0 cancelled、0 skipped**。这组补充证明 AgentSession 的两 turn token 累计、projection live snapshot、receipt reopen/recovery、registry/replay 基线仍通过；它没有关闭 `nativeCost` 投影字段缺失或任意多条 save callback 的恢复合同。

2026-10-18 A-RECORDER-001 partial tool-result probe：在 `AgentSessionEventRecorder.recordToolResults()` 的两条 batch 中注入第二条持久失败。第一次调用结果为 `second tool_result persistence failed`；durable entries 为 `turn_started, step_started, model_request, tool_call(call-1), tool_call(call-2), tool_result(call-1)`，`validateSessionDomainLog` 接受该 open-call crash tail。随后重试原 batch，第一条已被消费，立即得到 `tool_result_without_call`，没有提交第二条结果。该结果证明日志可重放，但当前 recorder 没有按 `toolCallId` 查询未确认 suffix 或从恢复日志重建 open-tool 状态的合同；没有证据表明生产会自动重试，故 A-RECORDER-001 保持 conditional。

同一 probe 已纳入 `reproduce.mjs` 的执行入口，精确输出为：

```text
A-RECORDER-001 partial-tool-batch {"entries":["turn_started","step_started","model_request","tool_call","tool_call","tool_result:call-1"],"toolResultWrites":3,"retryError":{"code":"tool_result_without_call","message":"Tool result call-1 has no open call in step 1."}}
```

2026-10-18 M18 artifact canonical-path probe：从同一物理目录的真实路径和 symlink alias 同时启动两个 `FileArtifactCollector`，创建文件并让两个 collector 都观察到 mutating tool。两者均得到空 artifact 列表；`start()` 的 `realpath` workspace key 将 alias 识别为同一并发 workspace，关闭 whole-workspace diff，避免把未报告文件归给任一 turn。该进程内证据支持同 workspace overlap 的归因保护；跨进程 collector、真实外部工具副作用和 TOCTOU 仍 pending。

2026-10-18 M04 provider/read-side baseline rerun：`project-session-write-coordinator.spec.ts`、data-plane/read-side/search/provider、replacement writer/failure 和 `session-operation-ledger.spec.ts` 共 **23 pass、0 fail、0 cancelled、0 skipped**。这些用例确认 provider 选择、非原生 read-side fail-closed、同进程 transient writer 串行、replacement 正常/失败路径和 JSONL operation-ledger terminal recovery；不证明跨进程 writer fencing 或 filesystem crash recovery。

2026-10-18 A-PERSIST-001 cross-process race probe：启动两个独立 Node 进程，各自创建独立 `SessionRuntime` 与 `JsonlSessionPersistence`，并发 append 同一 JSONL。两个子进程均正常退出，文件实际包含两条 `turn_started`，均为 `sequence=1`、各自 `parentEntryId=null`；`readTranscript()` 返回两条 entry 且无 diagnostics，新的 `SessionRuntime.restore()` 才抛出 `sequence_not_increasing`。输出为 `children=[fulfilled,fulfilled]`, `parsedTypes=[[child-a,1],[child-b,1]]`, `restoreError=Session event sequence must increase strictly: received 1 after 1.`。该结果是当前真实跨进程竞争证据，说明 `ProjectSessionWriteCoordinator` 的进程内 key 不能替代跨进程锁或 durable fencing；A-PERSIST-001 保持 reproduced-open，未修改生产代码。

The same race was then run through the formal native `createAgentProjectSessionStorage` composition in two independent Node processes. Both children exited with code 0; the native raw reader returned no diagnostics but two entries with `sequence=[1,1]` and titles `child-a/child-b` (physical append order varied), while a parent native `ProjectSessionStorage.restore()` rejected `sequence_not_increasing`.

```text
A-PERSIST-001-native-storage-cross-process {"childCodes":[0,0],"rawDiagnostics":[],"rawSequences":[1,1],"rawTitles":["child-b","child-a"],"restoreError":"sequence_not_increasing"}
```

This confirms the missing fencing at the selected native storage composition, rather than only at a directly constructed persistence adapter.

2026-10-18 A-REPLACE-001 malformed-journal probe：通过实际 `replaceLastWebSessionTurn` 准备 `turn-2`，在替换尚未接受时追加无关的 `turn-3`，再把最新 `.replace.json` 截断为 `{malformed` 并运行 `recoverPendingLastTurnReplacements`。恢复结果为 `committed=1, failures=[]`，backup/journal 被清理，transcript 保留 `turn-3`；`turn-2` 从未出现。原因是 `readReplacementJournalSync()` 对解析失败返回 `undefined`，恢复流程把“存在但损坏的 journal”当成无 journal，并用 accepted-turn 差集推断 commit。该反例已加入 `reproduce.mjs`，A-REPLACE-001 保持 reproduced-open；未修改生产代码或测试。

2026-10-18 A-OPLEDGER-001 conflicting-unknown replay probe：同一 operation 先由 live `resultUnknown(code=FIRST)` 写入，再尝试 `resultUnknown(code=SECOND)`；live ledger 正确拒绝第二条。随后构造包含两条 durable `result_unknown` 的恢复输入，`SessionAgentLoopOperationLedger.restore()` 未报冲突，`recover()` 返回最后一条 `code=SECOND`。该差异来自 restore 只比较两个 known terminal，未调用 `sameUnknownTerminal`；反例已加入 `reproduce.mjs`，A-OPLEDGER-001 保持 reproduced-open，未修改生产代码或测试。

2026-10-18 A-OPLEDGER-001 native JSONL/reopen matrix：通过正式 `createAgentProjectSessionStorage` 写入并关闭四组 ledger，再从新的 storage/ledger 实例恢复。相同 unknown 重放保持 `code=FIRST`，不同 unknown 在重开后仍可被追加并以最后状态覆盖；unknown→known 及 known→unknown 的追加都让 `recover()` 返回 known `completed`，后者没有保留 late unknown；错误 `streamId` 在写入时被拒绝，而重启后的 attempt identity 仍按 durable stream 返回原 unknown。输出如下：

```text
A-OPLEDGER-001 native-jsonl-recovery-matrix {"duplicate":{"recovery":{"state":"result_unknown","code":"FIRST"},"conflict":true},"unknownToKnown":{"state":"terminal","outcome":"completed"},"knownToUnknown":{"state":"terminal","outcome":"completed"},"streamMismatch":{"recoveredWrongStream":{"state":"result_unknown","code":"FIRST"},"error":"AgentLoop operation ledger-jsonl-operation stream does not match its durable binding."}}
```

该结果把冲突不对称从内存 replay 探针扩展到 native JSONL 关闭/重开边界；它仍是本机文件 provider 证据，不等同真实 sidecar crash、跨进程 late result 或 provider failure，A-OPLEDGER-001 保持 reproduced-open。

2026-10-18 A-RECORDER-001 native JSONL partial-batch probe：正式 native writer 在第二个 `tool_result` 写入前注入失败，关闭/重开后保留 `call-1` 的 durable 前缀，而 `call-2` 未写入。新建 recorder 只接收 `restoredEntries` 用于 instruction state，不恢复原 turn/open-step/tool-call state；直接重试 suffix 返回 `Durable turn ... has not started.`，原 batch 不能从重开实例继续提交：

```text
A-RECORDER-001 native-jsonl-partial-tool-batch {"writes":2,"firstError":"second native tool_result persistence failed","restoredTypes":["turn_started","step_started","model_request","tool_call","tool_call","tool_result"],"restoredToolResults":["call-1"],"retryError":{"message":"Durable turn turn-recorder-jsonl has not started."}}
```

该结果把部分 batch 与恢复 recorder 的边界扩展到 native JSONL；它不等同真实工具副作用、进程崩溃或 provider failure，A-RECORDER-001 继续保持 conditional。

同日补充 live suffix 与 close 交错探针，输出为：

```text
A-RECORDER-001 suffix-close-interleave {"suffixEntries":["turn_started","step_started","model_request","tool_call","tool_call","tool_result:call-1","tool_result:call-2","step_completed"],"toolResultWrites":3,"duplicateError":{"message":"Durable turn turn-recorder-suffix has no open step."},"close":{"closeWrites":2,"closeError":"close persistence failed","canCloseAfterFailure":false}}
```

这表明同一 live recorder 可以只提交未确认 suffix，但完成 step 后原 batch 不可再次提交；`CommitLedger.close()` 的补偿写入失败会抑制后续补偿。该探针仍是 deterministic failure injection，不覆盖真实工具副作用、进程崩溃或生产自动重试。

2026-10-18 A-META-001 native JSONL tail race：正式 `createAgentProjectSessionStorage` 上先写 `old`，再并发 `saveTitle(new)` 与 `reappendTail()`，关闭并重开 storage 后仍得到 `old,new,old(snapshot)`，恢复 projection 的 title 为 `old`，且没有 diagnostics：

```text
A-META-001 native-jsonl-tail-race {"metadataEntries":[{"turnId":"metadata-old","title":"old"},{"turnId":"metadata-new","title":"new"},{"turnId":"metadata-tail","title":"old","isSnapshot":true}],"replayTitle":"old","diagnostics":[]}
```

该结果把 metadata 并发尾部回退从内存 writer 扩展到 selected native JSONL/reopen 链路；真实 provider、并发多进程和错误诊断可见性仍未验收，A-META-001 保持 reproduced-open。

2026-10-18 A-ARTIFACT-001 native persistence-failure probe：使用正式 native JSONL storage 与真实 `TurnRunner`，仅让 `recordFileArtifacts()` 抛错。运行事件仍包含 `file_artifacts` 和 `turn_completed`；关闭/重开后 durable entries 只有 `turn_started`、`accepted_input`、`turn_result`，artifact count 为 0，且 restore diagnostics 为空：

```text
A-ARTIFACT-001 native-persistence-failure {"eventTypes":["turn_started","input_accepted","user_prompt_submitted","tool_result","file_artifacts","turn_completed"],"liveArtifact":true,"durableTypes":["turn_started","accepted_input","turn_result"],"durableArtifactCount":0,"completed":true,"diagnostics":[]}
```

该结果把 live/history artifact 分叉从 InMemory writer 扩展到 selected native storage；仍不等同真实文件系统/provider 错误或外部工具副作用，A-ARTIFACT-001 保持 conditional。

2026-10-18 A-USAGE-001 native JSONL/reopen probe：正式 native storage 写入 `turn_result.usage.nativeCost=0.5` 后关闭/重开。原始 entry 与 `web-history.token-usage.latestTurnUsage` 保留该字段，但 `projectAgentTranscriptEntries().usage` 和 `agent-transcript.turn-summary.usage` 均无 `nativeCost`，restore diagnostics 为空：

```text
A-USAGE-001 native-jsonl-reopen {"savedCost":0.5,"replayCost":null,"projectionValues":{"agent-transcript.turn-summary":{"usage":{"inputTokens":3,"outputTokens":2,"totalTokens":5}},"web-history.token-usage":{"latestTurnUsage":{"inputTokens":3,"outputTokens":2,"totalTokens":5,"nativeCost":0.5}},"diagnostics":[]}
```

`null` 表示 JSON 输出中的 `undefined`，不是持久化的零值。该结果把字段差异扩展到 selected native restore，并将适用范围限定为 AgentSession/turn-summary projection 与 web-history projection 之间的语义不一致；A-USAGE-001 仍保持 reproduced-open。

2026-10-18 A-STEER-001 native projection-after-ack probe：正式 native JSONL 先写 `turn_started`，再通过 `SteerMailbox` 的真实 `inbox_mutation` 持久化 insert/claim，并以 `commitTranscript` 写入 durable steer message。随后 `onSteerApplied()` 的宿主 projection 抛错；mailbox 已 ack，`close()` 没有 `steer_unapplied`，关闭/重开 transcript 只含 insert/claim/message，没有 applied 事实且 diagnostics 为空：

```text
A-STEER-001 native-projection-failure-after-ack {"projectionError":"native steer projection failed","closeEvents":[],"closeItems":[],"durableTypes":["turn_started","inbox_mutation","inbox_mutation","durable_message"],"mutations":["insert","claim"],"durableMessageCount":1,"diagnostics":[]}
```

该结果把 ack 后 projection 丢失从内存 mailbox 扩展到 selected native transcript/reopen；真实 sidecar late result、跨进程重开和补偿事件合同仍未验收，A-STEER-001 保持 reproduced-open。

2026-10-18 A-COMPACT-001 native unknown-after-replacement probe：正式 native JSONL 的 `recordCompactionReplacement()` 先成功写入 compact boundary/snapshot，再注入 `CommitResultUnknownError`。Controller 返回 `failed`，但关闭/重开后 replacement snapshot 已存在，同时追加 `compaction_failed` 与 error `turn_result`，无 restore diagnostics：

```text
A-COMPACT-001 native-unknown-after-replacement {"result":"failed","resultError":"Commit native-replacement is unknown or unconfirmed","entryTypes":["turn_started","compaction_started","control_boundary","compaction_failed","turn_result"],"boundarySnapshots":["native summary"],"terminal":"error","diagnostics":[]}
```

该结果把 unknown replacement 的实际 native durable side effect 扩展到 selected JSONL/reopen；真实磁盘失联、crash-point 和 Gateway/production recovery 仍未验收，A-COMPACT-001 保持 reproduced-open。
同一反例随后通过原生 `createAgentProjectSessionStorage` JSONL：先写入 `FIRST`，以 `recordEntry()` 追加第二条相同 operation 的 `result_unknown(SECOND)`，关闭后重新 `restore()`，再构造 `SessionAgentLoopOperationLedger` 未报冲突。故该差异不只存在于内存数组注入；仍未声称真实 sidecar/provider 崩溃链已验收。

2026-10-18 M04 replacement/ledger focused rerun：`session-operation-ledger.spec.ts`、`replace-last-turn.spec.ts`、`gateway-turn-replacement-coordinator.spec.ts` 与 `replace-last-turn-storage-provider.spec.ts` 共 **25 pass、1 fail、0 cancelled、0 skipped**。唯一失败仍是 provider fixture line 62 对首个 session turn 的调用数组断言；实际数组包含第二 turn 的 `prepare/finalize/recover` 三次调用（`turn-1` x3、`turn-2` x3），与此前记录一致。该 fixture/assertion drift 不改变 A-REPLACE-001 或 A-OPLEDGER-001 的 reproducer 结果，也不作为新的产品 issue。
2026-10-18 CommitReceipt/operation-ledger focused rerun：`commit-receipt.spec.ts` 8/8 通过；`agent-publication-rollback.spec.ts` 13/15 通过，两个 settled/`result_unknown` resume 用例仍在 ledger recovery 前因旧 handshake fixture 缺少 `agentLoopPlugins: 2` 失败，两个 unresolved/incomplete fail-closed 用例通过。该失败与既有 fixture-drift 记录一致；补齐 capability 的等价只读复验仍得到 settled success、unknown reconciliation=1、executeCalls=0，不新增 A issue。新增跨 session operationId probe 得到 `saves=1,sameReceipt=true,sessions=[session-one]`，登记 A-COMMIT-002；生产 callers 的 turn/UUID operationId 生成路径尚未证明会触发该复用。

## M04 recordKind / writer 对照

只读命令使用当前 worktree 的 `tsx` loader，构造 assistant 文本消息、tool-result 消息和同一 `turn_result`，分别交给 `InMemoryTranscriptWriter` 与 `JsonlTranscriptWriter`，再读取 receipt 和投影：

```text
memory: receipts=[ ["durable_message"], ["durable_message"] ]
        types=["durable_message","durable_message","turn_result"]
        Agent messages=[assistant, user(tool_result)], events=[assistant_message, tool_results_projected, turn_completed]
        Web latestTurnUsage={inputTokens:1,outputTokens:2,totalTokens:3}
jsonl:  receipts=[ ["assistant_message"], ["tool_result_message"] ]
        types=["assistant_message","tool_result_message","turn_result"]
        Agent messages=[assistant, user(tool_result)], events=[assistant_message, tool_results_projected, turn_completed]
        Web latestTurnUsage={inputTokens:1,outputTokens:2,totalTokens:3}
```

同一次只读对照随后将 JSONL `assistant_message` 与 `tool_result_message` 写入临时 session 文件并调用 `searchNodeSessionHistory`：assistant 文本返回 1 条，tool-result 文本返回 0 条。静态位置为 `NodeSessionSearchPort.ts:228-231`，该函数只接受 `assistant_message` 或 `durable_message`。因此 Agent/Web 正常 projection 的消息结果相同，不代表 receipt `recordKind` 和搜索可见性等提交侧语义相同；默认 `AgentSessionRuntimeBundle.ts:123-134` 还会在无注入 writer 时选用 InMemory writer。问题登记为 A-RECORDKIND-001，需跨 writer/receipt/search/X07 共同复验，未修改生产代码或测试。

The same distinction was rerun through formal native storage and `commitTranscript` in `reproduce.mjs`. InMemory receipts returned `durable_message` for both assistant and tool-result canonical messages. Native JSONL receipts returned `assistant_message` and `tool_result_message`; reopening the file preserved those entry types. Native search found one `assistant visible` match and zero `tool secret` matches. Output:

```text
A-RECORDKIND-001-receipt-search-split {"memoryReceiptKinds":[["durable_message"],["durable_message"]],"jsonReceiptKinds":[["assistant_message"],["tool_result_message"]],"jsonTypes":["assistant_message","tool_result_message"],"assistantMatches":1,"toolMatches":0}
```

This confirms A-RECORDKIND-001 at the selected native storage/read-side composition; normal Agent/Web projection equivalence does not close receipt or search semantics.

2026-10-18 M04/X11 Gateway registry handoff follow-up：筛选执行 `tests/gateway/run-registry.spec.ts` 的 trailing delivery、durable registry failure 和 acceptance persistence cases，**3 pass、0 fail、0 cancelled、0 skipped**。已提交的 host `turn_completed` 后发生 trailing delivery exception 时，Gateway 保留 terminal completed registry state，并发出 `gateway_delivery_failed` status；registry append/accept 持久化失败则分别以 `result_unknown` fail-closed，且 acceptance failure 不执行 host turn。该结果确认 Gateway 的 committed-host delivery 与 durable-registry uncertainty 是两条不同边界；不会关闭 A-COMPACT-001、A-PERSIST-001 或 A-RESTORE-002，也不替代真实 provider、进程崩溃或部署验收。运行中出现的 fixture status-message/type warning 未改变三项断言结果。

2026-10-18 M04 read-side/provider/fork/replacement follow-up：selected-provider 组合聚焦集 `project-session-read-side-bundle.spec.ts`、`project-session-storage-provider.spec.ts`、`project-session-transcript-reader.spec.ts`、`project-session-search-port.spec.ts` 为 **12 pass、0 fail、0 cancelled、0 skipped**。证据覆盖 catalog/transcript/search/persistence/checkpoint/status-write 的同一 provider 选择，非原生 provider 缺少 catalog/search/fork/replacement 时 fail-closed，且不回退扫描 native JSONL。fork 聚焦集 `fork-session-storage-provider.spec.ts`、`fork-session-projection.spec.ts`、`fork-compact-snapshot.spec.ts` 为 **6 pass**，覆盖 sidecar/artifact retarget、projection rebuild、selected provider fork 和缺 fork port 的拒绝。

同轮 replacement provider 聚焦集为 **2 pass、1 fail**：provider-owned prepare/rollback/recovery 与缺 replacement port 的 fail-closed、Gateway startup recovery 均通过；唯一失败仍是 `tests/web/replace-last-turn-storage-provider.spec.ts:62` 的 fixture 断言只期待首个 turn，实际 selected provider 在第二个 turn 也保留了三条 `turn-2` entry。该失败是既有测试/assertion drift，不是新的产品反例；此前 `A-REPLACE-001` 的 malformed-journal ambiguity 仍由独立 reproducer 保持 open。

真实边界门禁复跑：`node --test dist/tests/agent/session/native-compaction-process-recovery.spec.js` **1 pass**，`node --test dist/tests/agent/runtime/runtime-subprocess.spec.js` **2 pass**，补足 built child-process compaction recovery、stdio/tcp provider-attempt/receipt/Context/trace 链路。源码 `tsx` compaction worker 入口仍因 worker `.js` 构建路径未生成而超时，故 built 结果是有效的 subprocess 证据，source timeout 不计为产品失败。Darwin 运行 `nsjail-isolation.spec.ts`、Gateway nsjail/cancellation/crash/model-smoke 测试均按声明 skip：当前没有 Linux、`nsjail`、`PILOTDECK_NSJAIL_ROOTFS` 或 `PILOTDECK_ACCEPTANCE_MODEL_URL`；没有宣称真实 provider、Linux/nsjail 或外部工具副作用通过。`session-execution-entities.spec.ts` 的 source 入口因测试导入 `packages/sdk/src/entities.js` 而源码包仅有 `.ts` 失败，属于 SDK build/fixture 装配缺口；`session-execution-provider.spec.ts` 的 workspace read 断言把 async `readFile` 当同步 `assert.throws`，与实现返回 Promise 的形态不符，均不新增 A issue。

## 手动压缩追加聚焦检查

```sh
env -u NODE_OPTIONS node --import /Users/a1/Desktop/claw/openbmb/PilotDeck/node_modules/tsx/dist/loader.mjs \
  --test --test-force-exit --test-timeout 120000 \
  --test-name-pattern '^manual compaction (writes|records failure)' \
  tests/agent/session/manual-compaction-controller.spec.ts
```

session 86839，exit 0，**2 pass、0 fail、0 cancelled、0 skipped，1221.02 ms**。只运行正常替换与确定性写入失败两条，证明已有用例不覆盖 unknown 反例；没有运行该文件其余涉及 sidecar/恢复的测试，不将它们计入112或这2项。

## X09 steer projection 追加检查

```sh
env -u NODE_OPTIONS node --import /Users/a1/Desktop/claw/openbmb/PilotDeck/node_modules/tsx/dist/loader.mjs \
  --test --test-force-exit --test-timeout 120000 \
  tests/agent/session/turn-steer-delivery.spec.ts \
  tests/agent/session/steer-terminal.spec.ts
```

结果：**6 pass、0 fail、0 cancelled、0 skipped**。既有测试覆盖 claim-before-save、部分批次、close/discard 和重复确认；新增只读 reproducer 额外注入 projection 抛错，证明 `ack` 已移除 mailbox 项后没有 `steer_applied` 或 `steer_unapplied`，登记为 A-STEER-001。该检查不计入原 112 项集合。

2026-10-18 X09 sidecar/transport follow-up：筛选执行 `sidecar-client.spec.ts` 与 `tcp-sidecar-transport.spec.ts` 的 live-steer、receipt-ordering 和 reconnect 用例，**8 pass、0 fail、0 cancelled、0 skipped**。覆盖 production sidecar 的单/部分 steer durable commit、stdio/tcp 在 receipt 后才继续、显式 stream reconnect 以及 TCP live-stream/interaction reconnect。该证据证明 transport replay 会保留未确认的 module-stream event；它不能恢复 host 在 `TurnSteerDelivery.onSteerApplied()` 中已 ack、随后本地 projection 抛错的 mailbox 状态，故 A-STEER-001 仍为 reproduced-open，待补偿事件或 ack-after-projection 合同的共同验收。

2026-10-18 M04 fork boundary probe (`node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs`):

```text
A-M04-fork-boundaries {"concurrentStates":["EEXIST","fulfilled"],"malformedDiagnostics":["transcript_line_invalid"],"copyFailure":"ENOTDIR","partialTargetRemoved":true}
```

The concurrent same-target case published exactly once and rejected the loser at target-directory creation. The malformed sidechain was copied byte-for-byte and remained diagnosable on read. A malformed auxiliary directory shape failed before transcript publication and the partial target directory was removed. This deterministic probe does not cover an OS/process crash between `cp` and final `rename`, source transcript mutation while the caller is reading it, or a second process racing after the initial existence check; those remain evidence gaps rather than new A issues.

2026-10-18 M04/X11 Gateway and provider-boundary follow-up:

```text
nativeSessionStorage SDK lifecycle: 1 pass, 0 fail
async host-owned resume/projection + recursive fork artifacts: 2 pass, 0 fail
native replacement startup recovery: 2 pass, 0 fail
```

The first case exercises SDK create/run/list/messages/fork/export/restore/delete through a host-owned native storage resolver and confirms the default project chat directory is not used. The async cases exercise resume/projection plus recursive sidechain, file-history, and tool-result artifact copying through a host-owned adapter. The replacement cases exercise native startup recovery for a prepared transaction and a newly activated project. These are deterministic local adapter/Gateway paths; the stores are test adapters, so this does not establish a real external provider, crash-point durability, cross-process fencing, or production migration.

2026-10-18 native Gateway restart/resume follow-up:

```text
tests/sdk/session-transcript-restore-e2e.spec.ts: 1 pass, 0 fail, 0 cancelled, 0 skipped
```

The test exported a completed native transcript, restored it into a fresh durable session, disposed the first Gateway, started a new Gateway, submitted a follow-up turn, and verified that the fresh model request and session read contained the original user/assistant history plus the new prompt. The fixture's title provider returned non-JSON model text and logged the existing `session-title` invalid-json skip; title generation was not part of the assertion. This is concrete local JSONL Gateway restart/resume evidence for M04/X11, but it does not cover a killed process during append, provider/network failure, real model behavior, or cross-process write fencing.

2026-10-18 M04 crash-tail/reopen follow-up:

```text
compact-snapshot-crash.spec.ts + session-persistence.spec.ts + transcript-replay-compaction.spec.ts: 15 pass, 0 fail, 0 cancelled, 0 skipped
```

The focused set exercises every byte-prefix truncation of a compact snapshot (including UTF-8 cuts and a cut before the newline), reopens a new `JsonlTranscriptWriter`, restores the last readable entry, and appends subsequent inputs without changing the recovered context. It also covers compact-record flush-before-resolve, JSONL reload after a new persistence instance, sequence preservation after a write failure, and replay behavior for incomplete crash-tail turns. This is stronger native JSONL tail/reopen evidence than a normal restore test, but it remains deterministic filesystem testing: no OS process kill between individual syscalls, power-loss simulation, cross-process writer fencing, or real provider failure is established.

2026-10-18 M18/X09 steer-close/title cleanup probe (also in `reproduce.mjs`): injected a successful `TurnRunner` execution with a rejecting steer mailbox close and an in-flight title provider. The inner error path converted the close failure into a failed turn, and outer cleanup still ran; aborting the caller signal after the run did not reach the title provider (`titleSignalAborted=false`). Reproducer output was `hasTurnFailed=true`, `titleSignalAborted=false`, with durable entries `turn_started`, `accepted_input`, `session_metadata`, `agent_status_message`, `turn_result`, `session_metadata`. This disproves the broad static concern that any ordinary `closeSteer` rejection skips title cleanup. It does not cover unknown-result propagation, generator shutdown before the inner catch, or a real provider ignoring cancellation; those remain pending.

2026-10-18 A-RESTORE-002 native Gateway probe (also in `reproduce.mjs`): inserted `{corrupt-middle` between two valid JSONL entries, then restored the session through `ProjectSessionStorage` and submitted a new Gateway turn. Restore returned `transcript_line_invalid` at line 2 with severity `error` and valid sequences `[1,2]`; the Gateway nevertheless accepted the new turn and emitted `turn_completed`. Output: `A-RESTORE-002-malformed-middle-still-runs {"diagnostics":[{"code":"transcript_line_invalid","line":2,"severity":"error"}],"restoredSequences":[1,2],"completed":true,"error":undefined}`. This is an interior malformed-history case, distinct from the narrowly tolerated trailing compact crash-tail; it remains reproduced-open.
The same reproducer added an invalid-shape `{}` line: `readSessionMessages` returned one valid message, while `exportSessionTranscript`, `nativeArchiveManifest`, and `nativeArchiveEntries` rejected with `SESSION_TRANSCRIPT_INVALID` (the native archive paths use the message `Cannot read a native archive with invalid entries.`). This confirms the issue is an inconsistent native read/resume versus export/archive boundary, not only a JSON parser detail.

The same reproducer then compared transcript invariants across the native read-side and runtime restore paths. Duplicate `sequence` and duplicate `entryId` entries remained readable and exportable (`readMessages=2`, no export error), while a fresh `SessionRuntime.restore()` rejected them as `sequence_not_increasing` and `duplicate_entry_id`. A sequence gap remained accepted by both paths. Output:

```text
A-RESTORE-002-validation-read-side-split [{"name":"duplicate-sequence","readMessages":2,"restoreError":"sequence_not_increasing"},{"name":"duplicate-entry-id","readMessages":2,"restoreError":"duplicate_entry_id"},{"name":"sequence-gap","readMessages":2}]
```

This narrows the inconsistency beyond malformed JSON: the Gateway read/export contract validates only entry shape, while native restore applies sequence and identity invariants. The gap is intentionally not classified as a defect because both paths accept it and existing runtime tests define gaps as valid restored history.

The checkpoint branch was then exercised with a valid native projection checkpoint at sequence 2. After inserting `{corrupt-before-anchor` between the sequence-1 and sequence-2 JSONL entries, restore returned the line-2 error diagnostic, but `checkpointMatchesLog()` still matched the sequence-2 anchor. Projection hydrate retained the cached metadata title `second`, and a new metadata append advanced the runtime to sequence 3. Output:

```text
A-RESTORE-002-malformed-middle-checkpoint-still-matches {"diagnostics":[{"code":"transcript_line_invalid","line":2,"severity":"error"}],"checkpointAsOf":2,"restoredSequences":[1,2],"projectedTitle":"second","nextSequence":3}
```

The anchor check compares the selected valid entry, not the complete transcript diagnostics or physical log continuity, so a cache can remain trusted-looking while the loaded log is known to contain an interior error.

Trailing malformed JSON was then compared separately: appending `{corrupt-trailing` after valid sequences `[1,2]` returned `transcript_line_invalid` at line 3 while native restore still returned the valid prefix. Output:

```text
A-RESTORE-002-malformed-trailing-still-restores {"diagnostics":[{"code":"transcript_line_invalid","line":3,"severity":"error"}],"restoredSequences":[1,2]}
```

This is not equivalent to the existing compact crash-tail evidence, which exercises recognizable truncated snapshot/replay states. Arbitrary invalid JSON remains an error diagnostic even when it is physically last.

## 追加逐模块聚焦检查

以下命令均在同一 worktree 使用已有绝对 `tsx` loader 执行：

```text
session-domain-validation.spec.ts + permission-lifecycle.spec.ts + compaction-lifecycle.spec.ts: 19 pass, 0 fail
transcript-replay-compaction.spec.ts + project-session-transcript-reader.spec.ts + session-persistence.spec.ts + project-session-storage-provider.spec.ts: 14 pass, 0 fail
file-artifact-collector.spec.ts + turn-file-artifacts.spec.ts + turn-metadata-tail.spec.ts + title-generator.spec.ts: 39 pass, 0 fail
D-event-coordinator.spec.ts + gateway-turn-completion-fence.spec.ts + gateway-manual-compaction-coordinator.spec.ts + manual-compaction-command.spec.ts: 13 pass, 0 fail
D-handle-disposal.spec.ts + D-consumer-close-drain.spec.ts + D-host-unknown-admission.spec.ts + host-turn-finalization.spec.ts: 20 pass, 0 fail
```

这些结果分别覆盖 M04 domain bracket/recovery、storage provider/reload、M18 artifact/title/metadata、X11 Gateway completion/maintenance 与 Handle drain/unknown。它们是确定性进程内证据；没有关闭 alias、ack-loss、projection stale 或 memory restore/read 分歧。真实工具副作用、sidecar/stdio/TCP 断连和跨进程重开则由本节后面的追加命令覆盖了部分场景，完整共同验收仍 pending。

## 新增路径与跨组聚焦检查

2026-10-17 在当前 worktree 追加执行以下三组，只读验证新增索引路径及其实际装配边界：

```text
agent/protocol/input.spec.ts + agent-session-runtime-bundle.spec.ts + compaction-lifecycle.spec.ts: 14 pass, 0 fail
gateway-turn-event-coordinator.spec.ts + D-event-coordinator.spec.ts + gateway-manual-compaction-coordinator.spec.ts + manual-compaction-controller.spec.ts: 15 pass, 0 fail
file-artifact-collector.spec.ts + turn-file-artifacts.spec.ts + host-turn-units.spec.ts: 35 pass, 0 fail
```

第一组证明 `parseAgentRunMode` 的 literal 校验、runtime bundle 对注入/自有 provider 的释放边界、durable context 的 recorder 重绑定及 compaction bracket 的正常/替换失败/恢复路径；第二组证明 Gateway live/replay coordinator 不拥有 durable admission、manual-compaction coordinator 只负责 deadline/projection，以及 Handle maintenance 的基本串行约束；第三组证明 artifact type/storage 的实际 owner 在 collector/TurnRunner，mutating/read-only/failed tool 与并发 workspace 收集在当前确定性 host 环境下的行为。三组都是进程内测试，不能关闭 A-INPUT-001、A-COMPACT-001、A-META-001/002、A-USAGE-001、A-PERSIST-001、A-PROJ-001、A-RESTORE-001、A-COMMIT-001 或 A-RECORDKIND-001，也没有补齐真实 provider、外部工具副作用、nsjail、生产部署或完整跨进程交错证据。

M18 ownership read-through: `ProjectRuntimeResourcesBundle.disposeResources():408-425` calls the project-scoped `SessionTitlePort.dispose`; `AgentSession.dispose():289-292` reaches `TurnRunner.dispose():713-721`, which aborts and invalidates pending title work before closing the transcript and loop. The 39-test M18 run passed, and no separate provider-disposal defect was reproduced. This confirms the owner boundary only; direct injected providers and replacement-generation behavior remain caller/runtime-scope concerns.

源码路径直接执行 `run-registry.spec.ts` 时得到 13 pass、3 fail；失败均来自尚未生成 worker 的多进程场景，因此该首次结果不作为产品失败。随后用已生成的 `dist` worker 重新执行 `dist/tests/gateway/run-registry.spec.js`，得到 **12 pass、0 fail**。这次 built run 验证了 child-process concurrent mutation、restart interruption、handoff ownership、late-terminal fencing、replay without duplicate execution 和 durable registry-failure mapping；它覆盖 Gateway registry 的多进程边界，不等于真实 provider 或全链 AgentSession 跨进程恢复已通过。

## M04 writer/domain 与真实边界门禁

2026-10-18 A-COMMIT-001 caller reconciliation: source tracing found the current production `commitTranscript` owners and their save closures are one-event operations: accepted input (`TurnRunner.ts:213-215`), steer message (`TurnRunner.ts:386-387`), durable model/tool message (`TurnRunner.ts:483-484`), compaction replacement boundary (`TurnRunner.ts:487-489`), and turn result (`AgentSessionEventRecorder.ts:487-489`). Sidecar/host callback adapters forward those same single-operation ports; no current production caller passes a callback that intentionally appends multiple durable entries under one operation id. The partial multi-entry recovery reproducer therefore remains a conditional Port contract gap, not a currently located production trigger. It still requires an explicit single-entry contract or complete-operation confirmation before closure.

2026-10-17 追加 M04 writer、领域校验器和跨组门禁：

```text
session-event-store.spec.ts + session-domain-validation.spec.ts + session-projection-driver.spec.ts + session-projection-registry.spec.ts: 29 pass, 0 fail
commit-receipt.spec.ts + A-commit-owner.spec.ts + commit-candidate-isolation.spec.ts + compaction-replacement-writer.spec.ts + project-session-search-port.spec.ts: 19 pass, 0 fail
local-gateway-agent-loop-deployment.spec.ts + session-tool-composition-bundle.spec.ts: 9 pass, 0 fail
dist/tests/gateway/run-registry.spec.js: 12 pass, 0 fail (built worker processes)
```

The 29 assertions cover ordered event materialization, transactional domain restore, crash-tail rules, incremental tool pairing, projection cell recovery, late registration, checkpoint replay, and registry lifecycle. The 19 writer/receipt assertions cover operation ownership, candidate isolation, unknown confirmation, compaction replacement, reopen recovery, projection-failure non-retry, provider-owned search, and the explicit non-native search fail-closed boundary. The local Gateway set covers TCP/stdio sidecar delegation, cancellation, replay fencing, execution-world injection, transient tool registry disposal, and host-side tool composition.

The real model smoke test was executed and skipped: this host is Darwin and has neither `PILOTDECK_NSJAIL_ROOTFS` nor `PILOTDECK_ACCEPTANCE_MODEL_URL`. The real nsjail isolation/egress tests were executed; Darwin skipped the Linux/nsjail cases, while two pure egress/capability checks passed. No real provider or external tool side-effect acceptance is claimed. These results add bounded evidence only and do not close the twenty-five reproduced open/conditional cases or the remaining provider, nsjail, deployment, and full four-scenario gates.

## Previously unrepresented indexed owners

2026-10-18 fork/replacement/data-plane rerun:

```text
project-session-storage-provider.spec.ts + project-session-write-coordinator.spec.ts: 8 pass, 0 fail
fork-session-storage-provider.spec.ts: 2 pass, 0 fail
replace-last-turn.spec.ts: 16 pass, 0 fail
combined rerun (including fork snapshot/provider cases): **30 pass, 0 fail, 0 cancelled, 0 skipped**
```

The 30 passing tests cover provider-owned fork selection and fail-closed fallback, native fork transcript/auxiliary handling, projection retargeting, process-local write serialization, replacement commit/rollback, startup recovery, stale-target rejection, ownership timeout rollback, and Gateway ordering. They do not establish cross-process locking, crash-point atomicity, or production backend behavior. The separate provider fixture failure at `tests/web/replace-last-turn-storage-provider.spec.ts:62` remains documented above and is not included in this passing count.

2026-10-18 provider fixture recheck：直接执行 `tests/web/replace-last-turn-storage-provider.spec.ts` 得到 **2 pass, 1 fail**。失败稳定位于 line 62：自定义 provider 的 `prepare`/`finalize`/`recover` 调用记录在第二个 session turn 后继续累积，实际 `['turn-1','turn-1','turn-1','turn-2','turn-2','turn-2']`，断言只期待首轮三次。其余两个测试通过；这是测试 fixture/assertion 与当前 provider 生命周期计数的契约漂移证据，不据此新增 A issue，也不把 replacement acceptance 判为全通过。

2026-10-18 consolidated deterministic A-group rerun:

```text
admission/host/finalization + commit ownership/receipt + persistence/domain/projection/checkpoint
metadata + read-side/data-plane + fork/replacement: 192 pass, 0 fail, 0 cancelled, 0 skipped
```

This is a source-worktree deterministic result only. It strengthens the reviewed call paths and does not close the twenty-five reproduced/conditional issue cases, real-provider or external-tool behavior, Linux/nsjail isolation, cross-process late-result/ack-loss behavior, browser acceptance, or deployment gates.

2026-10-17 追加执行了索引中此前没有独立行为登记的 owners：

```text
turn-environment.spec.ts + permission-overrides.spec.ts + execution-events.spec.ts + tool-batch-stages.spec.ts: 19 pass, 0 fail
project-session-storage-provider.spec.ts + project-session-data-plane.spec.ts + project-session-read-side-bundle.spec.ts + project-session-search-port.spec.ts: 15 pass, 0 fail
commit-candidate-isolation.spec.ts + commit-receipt.spec.ts + SubagentSessionHost.spec.ts: 16 pass, 0 fail
```

These checks provide bounded evidence for scope/provider ownership, per-turn environment construction, user-only permission-rule replacement, tool execution drain/error precedence, storage-provider read-side fail-closed selection, exact receipt/context projection, and sidecar continuation cold-resume. They do not prove directory creation or sandbox isolation, real external-tool effects, provider crash durability, or cross-process late-result handling. The twenty-five reproduced/conditional A issues remain open.

X07/X08/X09 的源码与测试逐符号判断见 [behavior-review.md](behavior-review.md)：工具执行 finally 等待已启动执行，CommitLedger 在持久失败后抑制补偿，SteerDelivery 先 claim 后持久化、unknown 不 ack。真实工具副作用、未覆盖的断连交错、生产部署和完整跨组共同验收仍 pending。

## Latest bounded recheck

2026-10-17 final scoped rerun:

```text
session-projection-checkpoint/driver/registry/event-store/domain-validation: 36 pass, 0 fail
host-turn-finalization/host-turn-units/loop-commit-units/phase-boundaries/execution-events: 87 pass, 0 fail
project-session-storage/data-plane/read-side/persistence: 16 pass, 0 fail
turn-steer-delivery/steer-terminal: 6 pass, 0 fail
```

The read-only reproducer then exited 0 with the documented open/conditional cases, including A-STEER-001 and A-HOST-001; A-RECORDER-001 remains a separately recorded conditional batch-recovery case. These suites strengthen bounded deterministic evidence only; they do not close the reproduced failures or the remaining real-provider, Linux/nsjail, external-tool, cross-process, or deployment gates.

## 符号定位与证据边界

`node docs/architecture/runtime-review-20261016/A/symbol-inventory.mjs` 读取当前 TS AST，共 86 文件/2507 节点；[symbols.md](symbols.md) 保留当前精确行范围。脚本不写源码，不批量标 PASS。人工阅读与尚未审核完成的范围详见 [coverage.md](coverage.md)。

2026-10-17/18 symbol-level reconciliation: [symbol-coverage-ledger.md](symbol-coverage-ledger.md) regenerated from the same inventory and classified all 2,507 nodes: `explicit-symbol-range=251`, `grouped-range=671`, and `parent-covered-detail=1,585`. The new indexed file is `src/gateway/storage/AsyncTranscriptStorageAdapter.ts`, whose host-owned async transcript/sidechain/artifact/list/delete boundaries are recorded in behavior-review.md. No indexed node remains unclassified; the ledger is a completeness check, not acceptance evidence.

2026-10-17 read-side/data-plane focused run: 36 tests executed, 35 passed and 1 failed. The failure is `tests/web/replace-last-turn-storage-provider.spec.ts:62`, where the fixture mutates `InMemorySessionPersistence.entries`; that getter returns a structured clone, so the mutation does not alter the backing store and the assertion observes both `turn-1` and `turn-2`. The two other tests in that file pass, and the isolated failure reproduces the same fixture behavior. This is recorded as fixture evidence pending an explicit contract decision; it is not counted as a production replacement defect or as a fully passing suite.

2026-10-17 latest scoped deterministic rerun: host/finalization/unit/steer suites passed **44**, event/runtime/projection/registry/checkpoint suites passed **27**, and storage/data-plane/metadata suites passed **34** (`105 pass, 0 fail, 0 cancelled, 0 skipped`). These results strengthen the documented ranges only; they do not close the 15 reproduced/conditional cases or the remaining real-provider, Linux/nsjail, external-tool, cross-process, and deployment gates.

2026-10-17 ownership-boundary rerun: `D-handle-disposal.spec.ts`, `agent-runtime-scope.spec.ts`, `agent-session-runtime-bundle.spec.ts`, `manual-compaction-controller.spec.ts`, `gateway-manual-compaction-coordinator.spec.ts`, and `title-generator.spec.ts` passed **43**, with 0 failures/cancellations/skips. This covers Handle admission/disposal/maintenance, scope inheritance and ownership, runtime-bundle provider release, manual-compaction restart paths, Gateway deadline projection, and title-provider request shaping. It does not turn the reproduced unknown/alias/persistence/projection issues into passes or provide real provider/nsjail/deployment evidence.

2026-10-17 completion audit (superseded AST snapshot): every named scope item (`M01-M04`, `M18`, `X01`, `X07`, `X08`, `X09`, `X11`, `X14`) appears in the coverage/behavior ledgers; all twenty-five issue IDs appear in `issues.md`, and the reproducible subset appears in `reproduce.mjs`; the then-current regenerated AST ledger classified 2,401 nodes with no unclassified remainder. The current ledger is 86 files / 2,507 nodes; the Darwin host still has no `nsjail`, `PILOTDECK_NSJAIL_ROOTFS`, or `PILOTDECK_ACCEPTANCE_MODEL_URL`, so those external acceptance gates remain unverified by current evidence.

The generated ledger also contains a node-level grouped table and executable-symbol matrix: all **546** class/function/method/accessor/constructor nodes are classified as **195 explicit** or **351 grouped**; no executable node is left unclassified. The grouped classification means the function lies inside a source range explicitly read and behavior-reviewed in the module ledger, while implementation fields/locals/closures/catches are separately counted as parent-covered detail.

2026-10-17 inventory reconciliation (superseded snapshot): the earlier check covered a smaller source set and AST count. The current regenerated output covers 86 source paths and 2,507 nodes; the coverage source references resolve to the current indexed files. The read-only reproducer still exited 0 while asserting the fourteen cases present at that snapshot; the later A-RECORDER-001 case is recorded separately below. This is failure evidence, not an acceptance result.

The same reproducer extension adds two M04 projection probes and two cross-edge probes: `A-REGISTRY-001 injected-listener-failure` leaves `throwing-register` installed after `register()` throws, `A-HYDRATE-001 injected-partial-hydrate` leaves `asOfSequence=1` with only the earlier `good` cell after the later `bad` reducer throws, `A-STEER-001` loses visible/unapplied state after ack-time projection failure, and `A-HOST-001` bypasses lifecycle diagnostics when enabled precondition evaluation throws. All are current-worktree behavior, not production fixes or test doubles; they remain open pending transactional registration/hydration, steer acknowledgement, and host invocation semantics.

`git diff HEAD --check` 早期 exit 0；末段核查见下方。当前 HEAD 只是 commit 基线，测试/反例针对包含既有未提交改动的工作树。

## 末段工作树核查

2026-10-17 02:57（Asia/Shanghai）：HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，branch 仍为 `standalone_alpha1_clean_1009`。`git diff HEAD --check` exit 0；`git diff --name-only` 无输出，当前生产/测试既有差异均在 index，本组目录仍 untracked。前段记录过的 pnpm-lock.yaml unstaged 差异当前已不显示；本组未操作该文件。

本次扩展后重新生成 AST 索引为 86 文件/2,507 节点；这只证明当前符号定位结果，不证明函数体内容或行为完成。新增 `agent/protocol/input.ts`、gateway/event/compaction、handle、durable-context、artifact helper 以及 read-side/data-plane 路径已与覆盖表逐项对照；其余来源路径未发现缺少索引的显式条目。没有完整源文本快照，不能排除共享 worktree 中保持相同行范围的并发改动；后续协调验收仍须对最终源文本重读，不把 HEAD 相同或 AST 位置一致当内容等价证明。

目录内 Markdown 相对文件链接检查：12 个、broken=[]、exit 0。新增 behavior-review.md 不在 git tracked diff 中，已实际读取并核对引用位置；最初链接检查命令有括号语法错误，修正后的命令才计为有效检查。追加只读 GatewayManualCompactionCoordinator:1-84 和 TurnRunner:1-961，后者逐符号判断已登记，未由静态阅读冒充 Gateway/真实 transport 验收。所有命令 session 均已退出，无后台验证进程。

当时未执行的真实模型/provider、stdio/TCP 子进程、nsjail、进程重启与持久历史完整性、浏览器、部署/生产迁移，现已由本节后面的追加命令补上当前构建下的 stdio/TCP、sidecar reconnect/restart 和 child-process compaction recovery；仍未获得真实 provider、nsjail、浏览器、部署/生产迁移证据。没有这些证据的 M/X/UNI/四场景保持 pending。历史 `artifacts/agent-runtime-review-20261016/` 中 baseline manifest 的 HEAD 不同；历史 728、TAP、CLI 与 provider 结果均不继承。旧 AR 原始审核记录不可定位；不伪造恢复，也不自动关闭全局 MC/TRACK/SEP/CG/CONTRACT。

## M01 Sidecar 恢复追加证据

原命令（仅筛选两个恢复测试）为：

```sh
node --test --test-name-pattern='resume restores a settled sidecar operation|resume reconciles a result_unknown sidecar operation' --import tsx tests/session/agent-publication-rollback.spec.ts
```

结果：2 fail。两项都在 sidecar `hello/capabilities` 后、ledger `recover` 前失败，错误为 `Sidecar does not support AgentLoop plugins v1/minimal defaults; upgrade the sidecar.`；settled 项实际 terminal 为 `error`，unknown 项 `reconciliations` 为 `0`。失败来源是测试内 `recoveryHandshakeConnection` 只返回 execute method，且未返回 `agentLoopPlugins: 2`，不是恢复状态断言。

只读等价 fixture 复验补齐 `runtimeObservation:1`、`runtimeCommitReceipts:1`、`agentLoopPlugins:2` 及合法 method 列表后：

```text
settled: terminal=success, executeCalls=0
result_unknown: reconciliation=1, terminal=success, executeCalls=0
```

该复验证明 `resumeAgentSession` 的 restored entries 装配、durable identity 匹配、known terminal short-circuit 和 unknown reconciler 路径；未修改测试或生产代码，也不替代真实 sidecar 子进程、stdio/TCP、进程重启证据。issues 台账不新增 A 项；测试 fixture 契约漂移作为 evidence/coverage 记录。

## 2026-10-17 transport / cross-process 追加证据

以下命令在当前 worktree 执行。源码级 `tsx` 命令验证控制协议和状态机；需要编译产物的命令使用当前 `dist`。先运行 `npm run build` 时，编译器报告既有跨组测试类型错误（`D-sidecar-unknown-failures.spec.ts`、`E-observation-review.spec.ts`、`session-execution-entities.spec.ts`），因此 build 命令整体 exit 非零；TypeScript 仍生成了用于本轮 subprocess 检查的 `dist` 文件。该环境限制不归因于 A 组文档或生产源码。

```text
node --test --import tsx tests/agent/modules/tcp-sidecar-transport.spec.ts
  13 pass, 0 fail
  覆盖 TCP live-stream reconnect、TCP sidecar process restart、permission/question/plan interaction reconnect、active deadline result_unknown、late host result fencing、built local TCP CLI、stdio/tcp steer receipt。

node --test --import tsx tests/agent/modules/loop-plugin-transport.spec.ts
  4 pass, 0 fail
  覆盖 stdio/tcp × minimal/legacy plugin state across two executions。

node --test dist/tests/agent/session/native-compaction-process-recovery.spec.js
  1 pass, 0 fail
  覆盖 child-process kill before/after replacement commit、summary failure/cancel，以及新进程恢复原始或已提交 compact boundary。

node --test dist/tests/agent/runtime/runtime-subprocess.spec.js
  2 pass, 0 fail
  覆盖 built stdio/tcp sidecar、provider retry attempts、owner receipts、Context、Runtime trace 和 trace CLI query。

node --test dist/tests/agent/modules/tcp-sidecar-transport.spec.js dist/tests/agent/modules/loop-plugin-transport.spec.js
  17 pass, 0 fail
  为编译产物再次验证上述 TCP/stdio transport、重连、重启、unknown 和 steer 场景。
```

同一轮的提交/宿主/交接聚焦集合：

```text
agent-turn-inbox + host-turn-finalization + host-turn-units: 47 pass, 0 fail
loop-commit-units + steer-commit + turn-steer-delivery + steer-mailbox: 37 pass, 0 fail
turn-metadata-tail + file-artifact-collector + turn-file-artifacts + manual-compaction-controller: 44 pass, 0 fail
session-domain-validation + compaction-lifecycle + permission-lifecycle + event-store + projection-driver + projection-checkpoint: 40 pass, 0 fail
```

这些结果把 X01/X07/X08/X09/X11/X14 的本机确定性、stdio/TCP 和跨进程分支补成可复核证据，但不关闭已复现问题，也不替代真实 provider、真实外部工具副作用、nsjail、部署或完整四场景验收。源码运行的 `native-compaction-process-recovery.spec.ts` 曾因 worker 只在 `dist` 中生成而超时；用对应编译产物命令后通过，故该首次失败归为路径/构建边界，不计为生产故障。

## 2026-10-17 AgentLoop parity gate

Applied the `pilotdeck-agent-loop-parity` procedure with the current PilotDeck worktree and the configured StaffDeck checkout. Exact output paths:

```text
StaffDeck pair:
  output: /tmp/pilotdeck-a-parity.1LuO1c
  10 scenarios BLOCKED; 0 semantic PASS/FAIL comparisons
  cause: StaffDeck venv does not provide staffdeck_harness

PilotDeck native/sidecar pair:
  output: /tmp/pilotdeck-a-native-parity.rk0S4L
  10 scenarios; blocked=0, failed=0, oracleFailures=0
  declared semantic difference: deadline trace[1].outcome and trace[1].stopReason
```

The deadline report is `/tmp/pilotdeck-a-native-parity.rk0S4L/deadline-pilotdeck.md`. Native emits `failed / aborted_streaming`; sidecar emits `result_unknown / null`, both with `DEADLINE_EXCEEDED` and empty output. This is an accepted declared adapter/transport distinction, not an unconditional parity pass: `tools/agent-loop-parity/scenarios.json` explicitly declares `terminal.outcome` and `terminal.stopReason` for the `deadline` scenario. The distinction matches the runtime boundary: native owns the active model stream and can confirm its abort, while a sidecar deadline may expire before remote execute acceptance or final delivery, so the host must retain `result_unknown` until reconciliation. The corresponding `deadline_during_tool` contract is likewise declared in the parity scenario set. No new A issue is opened.

The three `multiple_tool`, `tool_error`, and `permission_denial` reports contain format warnings only; semantic projection produced no failure. These parity results add deterministic adapter evidence for X01/X07/X08/X09/X11/X14. They do not provide StaffDeck semantic comparison, real-provider behavior, Linux/nsjail isolation, external-tool side effects, browser/deployment acceptance, or closure of the twenty-five A issue cases.

## 2026-10-18 final A reproducer and consistency check

The consolidated read-only reproducer was rerun from the named worktree after the latest probe cleanup:

```text
env -u NODE_OPTIONS node --import ./node_modules/tsx/dist/loader.mjs \
  docs/architecture/runtime-review-20261016/A/reproduce.mjs
  exit 0
```

It exercised all 26 current issue IDs, including the M04 fork boundary, native cross-process persistence race, M18 artifact fingerprint sampling window, X09 steer-close/title cleanup, the M04/X11 malformed-read/checkpoint cases, and the newly added Gateway registry reattach case. The script assertions passed; its output remains evidence of the documented open/conditional behavior, not a fix acceptance. `git diff --check` is clean, the current issues table contains 26 rows, every issue ID has a reproducer reference, and no stale `24`-issue total remains. Earlier 25-row statements in this file are historical snapshots from before `A-GATEWAY-001`; they are not current counts. No additional distinct current-worktree defect was reproduced in the remaining M01/M04/M18/X08/X14 inspection; real provider, Linux/nsjail, external-tool, browser, deployment, and full crash/power-loss gates remain unverified.

The same reproducer now includes a host-owned async transcript adapter probe:

```text
A-M04-X11-X14-async-adapter {"external":true,"mainEntries":["accepted_input","assistant_message"],"mainReadEntries":["accepted_input","assistant_message"],"sidechainEntries":["accepted_input"],"artifact":"artifact-body","listed":["web:async-main"],"has":true}
```

The probe uses `createGatewayAsyncTranscriptStorageAdapter` with an in-memory host store and verifies the selected adapter's append/read/restore path, independent sidechain key, host-owned tool-result artifact bytes, primary-session listing, and session deletion. The store's project index intentionally excludes sidechain keys. This is adapter composition evidence only: the store is not a database or remote provider, and the probe does not establish atomicity across processes, crash recovery, lease/owner fencing, or production Gateway delivery.

The adapter was also added to the A symbol inventory and regenerated ledger. The current index is 86 files / 2,507 AST nodes (`explicit-symbol-range=251`, `grouped-range=671`, `parent-covered-detail=1,585`); the new adapter nodes are classified under the explicit review range and remain bounded by the provider-level limitations above.

## 2026-10-18 local Gateway deployment composition

The current worktree ran the focused production-composition suite:

```text
env -u NODE_OPTIONS node --test --import tsx \
  tests/cli/local-gateway-agent-loop-deployment.spec.ts
  5 pass, 0 fail, 0 cancelled, 0 skipped
```

The five cases enter through `createLocalGateway` and cover TCP sidecar model/tool execution with host-owned capability calls, TCP sidecar delegation through the host one-shot subagent port, TCP and stdio child abort, and a forced TCP stream drop followed by resume. The assertions observed one host tool execution, one completed or cancelled operation terminal as appropriate, no duplicate capability call after replay, and one durable `agent_loop_operation_terminal` for the session. The TCP cases use the test's `AgentLoopSidecarTcpServer` fixture in the same process; the stdio abort case crosses the built sidecar child-process boundary. This is selected local Gateway/sidecar composition evidence for M01-M04 and X01/X07/X08/X09/X11/X14, stronger than an isolated transport unit test.

The suite uses deterministic in-process model and tool fixtures, even though the Gateway and sidecar wiring is the current production composition. It does not establish real-provider behavior, real external-tool side effects, Linux/nsjail isolation, browser/deployment acceptance, process-kill durability, or cross-process fencing; all twenty-five existing open/conditional issue states therefore remain unchanged.

2026-10-18 A-REPLACE-001 cross-process recovery race:

```text
A-REPLACE-001 cross-process-recovery-race {"childCodes":[0,0],"recoveries":[{"committed":0,"rolledBack":1,"cleaned":1,"skipped":0,"failures":[]},{"committed":0,"rolledBack":1,"cleaned":1,"skipped":0,"failures":[]}],"acceptedTurnIds":["turn-1"],"diagnostics":[]}
```

The probe prepared one native JSONL replacement without accepting its replacement turn, then invoked `recoverPendingLastTurnReplacements` in two independent Node processes at the same time. Depending on scheduling, both processes report rollback/cleanup, or one reports rollback/cleanup while the other observes the already-processed artifacts and returns a no-op (`rolledBack=0, cleaned=0`, with either no failure or an `ENOENT` failure). The resulting transcript remains the original `turn-1`, but no process wins an exclusive recovery claim and the loser has no explicit already-claimed state. This is additional M04/X11 evidence for the existing A-REPLACE-001 open case; it does not add a new issue or establish concurrent commit behavior, crash-point atomicity, or production backend fencing.

## 2026-10-18 real-link and cross-group follow-up

The current worktree ran the external module composition suite through `createLocalGateway`:

```text
env -u NODE_OPTIONS node --test --import tsx tests/composition/external-session-e2e.spec.ts
3 pass, 0 fail, 0 cancelled, 0 skipped
```

The test uses a real localhost HTTP server for Model, Tool, Context, Skill, and Knowledge module protocols. It exercised manifest discovery, request/response transport, model tool-call continuation, host tool execution, context preparation, skill list/read, and knowledge query in one Gateway turn. The module server and model/tool behavior are deterministic fixtures, so this is real transport/composition evidence rather than real external provider or production backend acceptance. Title-provider retries and fallback in the run remain outside the accepted module result.

The selected local teardown and receiver-side boundary checks also passed:

```text
env -u NODE_OPTIONS node --test --import tsx \
  tests/cli/local-gateway-tool-result-artifact-provider.spec.ts \
  tests/cli/local-gateway-lifecycle-bundle.spec.ts \
  tests/gateway/gateway-turn-completion-fence.spec.ts
8 pass, 0 fail, 0 cancelled, 0 skipped
```

These cases confirm application-selected tool-result artifact persistence, idempotent Gateway lifecycle disposal, continuation of all teardown steps after failures, exact-run completion fencing, stale-run abort suppression, and delivery-drained/producer-ended ordering. They do not cover real provider cancellation, process-kill recovery, or cross-process late results; A-DISPOSE-001 and the remaining X08/X09 limits stay open.

The formal StaffDeck/SOP node-session restart gate was rerun through both default stdio and TCP sidecar paths:

```text
env -u NODE_OPTIONS node --test --import tsx tests/composition/sop-node-session-e2e.spec.ts
4 fail, 0 pass, 0 cancelled, 0 skipped
```

All four cases reached the node persistence/restart assertions, including sidecar handshakes and model requests, but failed at `tests/composition/sop-node-session-e2e.spec.ts:168` because `replayTranscriptEntries()` for node B contained no `assistant` message. `SopNodeSessions.get()` records durable model/tool/control entries, while `SopAgentLoop.ts:359-377` emits the user-facing `assistant_message` on the parent session after the node result; the node `new_session` transcript can therefore contain no assistant entry when this fixture ends on `submit_step_result`. This is a cross-group contract/fixture failure, not evidence to close or add an A issue. The gate remains unaccepted pending StaffDeck/SOP owner agreement on node replay semantics.

## 2026-10-18 goal/tool and deployment-profile handoff

2026-10-18 external AgentLoop conformance follow-up:

```text
env -u NODE_OPTIONS node --test --import tsx tests/composition/unknown-agent-loop-conformance.spec.ts
4 pass, 0 fail, 0 cancelled, 0 skipped
```

The TCP module fixture covered an unknown implementation that executes through the YAML binding, identity mismatch rejected before execute, missing streaming execute capability rejected before execute, and structured execution failure preserved as an error. This adds X01/X08/X11 receiver-side admission and failure classification evidence. It uses a deterministic local sidecar fixture and does not establish real provider, external tool, crash recovery, or deployment behavior; no A issue status changes.

2026-10-18 M01/M04 manual compaction and replacement interleavings:

```text
env -u NODE_OPTIONS node --test --import tsx tests/agent/session/manual-compaction-controller.spec.ts
10 pass, 0 fail, 0 cancelled, 0 skipped
```

The focused cases cover manual compaction from failed/aborted session states, FIFO maintenance admission, cancellation before replacement commit, missing/non-durable summary, cancellation during an uncommitted replacement write, cancellation after an atomic replacement write, and restart replay of both original and committed replacement history. The assertions confirm that pre-commit cancellation leaves no `control_boundary` and the next model request sees the original messages, while post-atomic cancellation leaves exactly one committed boundary and restart sees the summary. This is native deterministic JSONL/Gateway composition evidence for M01/M04/X11; it does not cover process kill between individual syscalls, cross-process replacement fencing, real provider cancellation, or deployment behavior.

The adjacent `D-sidecar-unknown-failures.spec.ts` selection was also inspected after its 8 failures. Its fixture expects every recovery/transport failure to reject with `AGENT_LOOP_RESULT_UNKNOWN`, but the current client can enter `reconcileTransportInterruption()` and return a canonical terminal when a stream identity exists. The failures are therefore a cross-group test/contract drift signal, not an A-group production finding; no A issue was added or closed.

The adjacent host-composition checks were also run from the current worktree:

```text
env -u NODE_OPTIONS node --test --import tsx \
  tests/cli/project-goal-composition.spec.ts \
  tests/cli/agent-loop-deployment-profile.spec.ts
  10 pass, 0 fail, 0 cancelled, 0 skipped
```

The deployment-profile cases verify automatic stdio selection, rejection of removed native execution, bounded TCP configuration, removal of TCP listener state from stdio, observer forwarding, invalid/unknown configuration rejection, and missing/source sidecar entry behavior. The Gateway goal cases verify that the host exposes the durable `create_goal` capability to the model and that both direct and stdio-sidecar turns persist exactly one host-owned `goal_changed` entry with the expected objective. This supplies concrete M01/M04 and X01/X07/X11 composition evidence at the host session boundary.

The model is still a deterministic fixture and the goal provider is an adjacent module owner. These checks do not establish real-provider behavior, external tool side effects, Linux/nsjail isolation, production deployment, or the broader goal projection contract; no A issue is closed or changed.

## 2026-10-18 M04 read-side port completion

The previously unrepresented catalog/search/reader owners were re-read and exercised with the focused set:

```text
env -u NODE_OPTIONS node --test --import tsx \
  tests/session/project-session-search-port.spec.ts \
  tests/session/project-session-transcript-reader.spec.ts \
  tests/session/project-session-read-side-bundle.spec.ts \
  tests/session/session-list-large-input.spec.ts \
  tests/gateway/session-catalog-port.spec.ts \
  tests/cli/chat-search-port.spec.ts \
  tests/adapters/channel-command-registry.spec.ts
  22 pass, 0 fail, 0 cancelled, 0 skipped
```

The run covers provider-owned catalog/search selection, explicit non-native capability absence failing closed, Gateway and channel pagination/argument forwarding, full transcript reads, bounded/deduplicated user-prompt digests, large-input metadata recovery, legacy search-facade equivalence, and presentation/provider separation. It adds function-level M04 read-side evidence for `SessionCatalogPort`, `ProjectSessionCatalog`, `ProjectSessionSearchPort`, `ChatSearchArgs`, `searchChatHistory`, `formatChatHistorySearch`, and `SessionTranscriptReaderPort`/`ProjectSessionTranscriptReader`.

These are deterministic local/native or injected-provider checks. They do not establish external backend freshness, malformed-history repair, path collision isolation, concurrent append visibility, real provider behavior, browser output, or deployment acceptance; A-RESTORE-002 and A-SESSIONPATH-001 remain open and no issue status changes.

## 2026-10-18 external StaffDeck/SOP composition gate

The cross-group external composition suite was attempted twice:

```text
env -u NODE_OPTIONS node --test --import tsx \
  tests/composition/external-sidecar-sop-session-e2e.spec.ts
  1 pass, 3 fail
```

Without an environment override, the three formal approval/handoff cases stop during fixture setup with `Formal approval runner requires STAFFDECK_SOP_ROOT (locked StaffDeck checkout)`; only the SOP-required-tool rejection case reaches its assertion and passes. With the clean candidate checkout `/Users/a1/.codex/worktrees/standalone-alpha1-20261013/StaffDeck` and its `backend/.venv/bin/python` supplied explicitly, the same three cases start the formal bootstrap but fail before business assertions because `better-sqlite3` was built for Node `NODE_MODULE_VERSION 141` while the current Node `v22.23.3` requires `127` (`ERR_DLOPEN_FAILED`). The fourth rejection case passes again.

This is a concrete external StaffDeck/SOP/Gateway environment gate, not an A production defect: no approval, handoff, or external module semantic result is claimed. The test's local HTTP module/SOP servers and TCP sidecar therefore remain unaccepted for the formal cross-group scenarios; real provider, approval backend, browser, deployment, and full cross-group delivery evidence stay pending. No issue status changes.

## 2026-10-18 submission-side narrow regression set

The remaining A-group submission-side selections were run from the named worktree with the current source:

```text
node --import tsx --test --test-force-exit --test-timeout 120000 \
  tests/agent/modules/steer-commit.spec.ts \
  tests/agent/loop/tool-batch-stages.spec.ts \
  tests/agent/loop/execution-events.spec.ts \
  tests/agent/session/D-consumer-close-drain.spec.ts \
  tests/gateway/steer-turn.spec.ts
  22 pass, 0 fail, 0 cancelled, 0 skipped
```

`steer-commit.spec.ts` (4/4) confirms persistence-gated steer projection, idempotent same-payload commit, conflicting-payload rejection, no mutation on missing/failed persistence, and malformed receipt rejection. `tool-batch-stages.spec.ts` (9/9) confirms conversion of non-terminal failures into paired error results, propagation of terminal failures, consumer-close propagation, observer isolation, readonly observation, and drain-before-close for tool and compaction progress. `execution-events.spec.ts` (7/7) confirms final event draining before observers, failure-after-tail ordering, model iterator closure, and no observer call after consumer return. `D-consumer-close-drain.spec.ts` (1/1) confirms the session Handle remains in flight until Loop cleanup finishes. `steer-turn.spec.ts` (1/1) confirms Gateway attachment composition, canonical user-message metadata, stale-run rejection, and cancel turn identity checks.

The source review ties these results to `HostSteerCommit.persist/confirm` (`src/agent/modules/steer/HostSteerCommit.ts:20-56`), `SteerMailbox.enqueue/claim/ack/close` (`src/agent/session/SteerMailbox.ts:34-145`), `executeToolBatch` (`src/agent/loop/tools/toolBatchStages.ts:31-64`), `ToolExecution.executeToolsWithEventPump` (`src/agent/loop/tools/toolExecution.ts:20-83`), `AgentEventPump` drain/close behavior, `TurnRunner.dispose` (`src/agent/turn/TurnRunner.ts:713-721`), and Gateway `steerTurn` composition. The normal-path evidence does not close A-STEER-001, A-RECORDER-001, A-DISPOSE-001, or any real-provider, external-tool, process-kill, Linux/nsjail, browser, or deployment gate.

## 2026-10-18 M04 provider, SDK, and module-transport follow-up

The selected M04 provider/read-side and Gateway replacement handoff cases were rerun:

```text
project-session-runtime-bundle.spec.ts
session-agent-config-bundle.spec.ts
project-session-data-plane.spec.ts
project-session-write-coordinator.spec.ts
gateway-turn-replacement-coordinator.spec.ts
session-transcript-restore-e2e.spec.ts
14 pass, 0 fail, 0 cancelled, 0 skipped
```

This confirms exact lease release on failed runtime composition, frozen session configuration, explicit data-plane capability precedence and fail-closed absence, per-session write serialization/release after failure, Gateway replacement reservation/finalizer delegation, and portable transcript restore into a fresh durable Gateway session. The result is deterministic local/native or injected-provider evidence; it does not cover crash-point replacement, cross-process fencing, or a production backend.

The SDK-owned checkpoint and async transcript storage paths also passed:

```text
--test-name-pattern='persistSession=false|restores file checkpoints|async transcript storage restores' \\
  tests/sdk/agents-e2e.spec.ts
3 pass, 0 fail, 0 cancelled, 0 skipped
```

These cases confirm that `persistSession=false` stays outside project transcript storage, file checkpoints reload after Gateway restart without a new turn, and host-owned async transcript storage restores its checkpoint state. They do not change A-RESTORE-002 or A-PERSIST-001, whose malformed-history and cross-process fencing reproducers remain active.

The complete HTTP module runtime file was run as a separate transport check:

```text
tests/composition/http-module-runtime.spec.ts
16 pass, 3 fail, 0 cancelled, 0 skipped
```

The 16 passing cases cover manifest identity retry, structured HTTP failures, model timeout/disconnect/stream unknown outcomes, model/context cancellation and disconnect, protocol contradiction rejection, and Skill/Knowledge transport/domain operations. The three failures are all in the external Tool section: timeout and post-dispatch disconnect are raised by `createHostCapabilityToolPort` as `RESULT_UNKNOWN` (`src/agent/modules/capability/hostToolPort.ts:235-260`), while the cancellation case receives `Module request was cancelled.` from `HttpModuleClient` (`src/composition/HttpModuleClient.ts:122-130`) and the test still expects the older `Tool execution cancelled.` text. The same file's Model/Context cases already assert the structured `MODULE_TIMEOUT`/`MODULE_ABORTED` unknown contract. This is recorded as cross-group test/contract drift, not a new A issue; no production or test file was changed.

The matching normal/unknown module subset was rerun with the three Tool cases excluded by name:

```text
14 pass, 0 fail, 0 cancelled, 0 skipped
```

The external Gateway composition suite remained green at **3/3** through localhost HTTP Model, Tool, Context, Skill, and Knowledge fixtures. The sandbox Gateway and real-model smoke gates both skipped on this Darwin host: one requires Linux nsjail and the other requires Linux rootfs plus `PILOTDECK_ACCEPTANCE_MODEL_URL`. These environment-limited results leave real provider, Linux/nsjail, external side-effect, browser, and deployment evidence pending.

## 2026-10-18 StaffDeck/SOP authority and loop follow-up

The selected authority/bridge composition set was run from the built output after the repository build reached its existing unrelated type errors:

```text
node --test --test-force-exit \
  dist/tests/sop/staffdeck-approval-authority.spec.js \
  dist/tests/composition/sop-capability-authority.spec.js \
  dist/tests/composition/native-approval-session-resolver.spec.js \
  dist/tests/composition/public-approval-bridge.spec.js \
  dist/tests/composition/public-host-sop-model-provider.spec.js
18 pass, 0 fail, 0 cancelled, 0 skipped
```

The 18 cases cover persisted native-owner admission, actor/credential/scope checks, approval receipt reuse, stale/foreign/ambiguous session refusal, owner attestation, public bridge replay, provider/model selection, and post-reload handoff state. This is deterministic built composition evidence only; it does not establish an external StaffDeck service, real provider, browser, deployment, or cross-process approval acceptance.

The broader SOP loop file was also run:

```text
node --test --test-force-exit \
  dist/tests/sop/staffdeck-sop-agent-loop.spec.js \
  dist/tests/sop/staffdeck-sop-gateway-http-e2e.spec.js
73 pass, 10 fail, 0 cancelled, 7 skipped
```

The ten failures are concentrated in existing SOP node-context and delivery-contract assertions: fresh/inherited node message counts, caller-model restoration after a configured node, compacted-context handoff, one-turn multi-node continuation, text-only/final-node correction counts, and the crash-window visible assistant reply. They are cross-group StaffDeck/SOP contract or fixture drift, not a new independent M01-M04/M18 production defect; no A issue was added or closed. The seven skips are environment/configuration gated. In particular, the real StaffDeck restart/HTTP cases require `STAFFDECK_SOP_E2E_ENDPOINT`; no endpoint was configured, so no external HTTP or restart result is claimed. The five other skipped cases are optional gateway fixture paths that stop before their assertions under the same test profile.

The preceding build command completed runtime checks and SDK/memory builds but exited at the root TypeScript phase because of pre-existing D/E test and SDK entity import diagnostics (`D-sidecar-unknown-failures.spec.ts`, `E-observation-review.spec.ts`, `session-execution-entities.spec.ts`). The tests above used the already generated `dist` artifacts; this does not upgrade the build to a clean full-repository typecheck.

## 2026-10-18 additional submission-side regressions

The following source tests were run directly with the repository's existing `tsx` loader:

```text
tests/agent/runtime/commit-receipt.spec.ts                         8 pass
tests/agent/modules/session-operation-ledger.spec.ts               4 pass
tests/agent/loop/timeline-persistence.spec.ts                      9 pass
tests/agent/loop/user-steer.spec.ts                                3 pass
tests/agent/loop/before-request-preparation.spec.ts                16 pass
                                                                        40 pass, 0 fail, 0 cancelled, 0 skipped
```

The receipt cases cover concurrent owner deduplication, failed-save retention, deep immutability, durable reopen, cancellation after reservation, projection-failure receipt retention, and compaction recovery without a second replacement write. The operation-ledger cases cover durable replay, unresolved fail-closed recovery, JSONL restore, and transport-attempt identity changes. Timeline/steer cases cover annotation ordering, asynchronous persistence, terminal steer continuation, budget/cancellation boundaries, and failed steer persistence. Before-request cases cover lifecycle hook ordering, context isolation, blocking, cancellation, repeat after tool/retry, plugin failure, and terminal steer consumption. These are deterministic source-level checks; they strengthen normal and bounded failure paths but do not close the existing A issue reproductions or establish real provider, process-kill, external-tool, Linux/nsjail, or deployment behavior.

## 2026-10-18 sidecar submission-boundary follow-up

An 8-case selection from `tests/agent/modules/sidecar-client.spec.ts` passed **8/8**:

```text
production status persistence failure does not acknowledge     pass
unknown execution does not publish a definite terminal        pass
result_unknown delegates to the host operation owner          pass
restored result_unknown reconciles from the durable ledger     pass
accepted stream resumes on reconnectable transport             pass
process-restarted stream reconciles without replaying execute  pass
durable steer precedes host-tool attachment                    pass
tool-result durability failure keeps host file checkpoint      pass
```

This is deterministic sidecar/host composition evidence for X07/X08/X09/X11. It confirms the expected fail-closed and no-duplicate-execute paths under the test transport. It does not disprove the injected host projection-after-ack loss (A-STEER-001), partial recorder batch replay gap (A-RECORDER-001), or provide real provider, external tool, process-kill, cross-process, Linux/nsjail, or deployment acceptance.

## 2026-10-18 built multi-process and restart gates

The source versions of the worker-backed tests cannot resolve their sibling `.js` workers before a build. The same tests were therefore rerun from the generated `dist` tree, where the worker artifacts are present:

```text
dist/tests/gateway/run-registry.spec.js                         6 pass
dist/tests/agent/session/native-compaction-process-recovery.spec.js 1 pass
dist/tests/agent/runtime/runtime-subprocess.spec.js              2 pass
dist/tests/agent/modules/tcp-sidecar-transport.spec.js            9 pass
```

The built Gateway registry run exercised two independent processes mutating one registry, dead-owner restart interruption, live-owner handoff behavior, accepted-run replay without duplicate execution, durable registry failure, and acceptance persistence failure. The native compaction worker crossed a real child-process `SIGKILL` boundary before and after replacement commit, then recovered the durable request/boundary state. The runtime subprocess cases linked built stdio/TCP subprocesses to provider attempts, owner receipts, Context, and CLI queries. The TCP set covered live reconnect, process restart reconciliation, interaction replay, active deadline `result_unknown`, late host-tool suppression, built TCP serving, and before/after-effect restarts.

These built subprocess results strengthen M04/X07/X08/X09/X11 evidence. They do not prove Linux/nsjail isolation, real external model/tool side effects, power-loss atomicity, cross-process session JSONL fencing, or production deployment. The registry's live-owner case intentionally confirms that a second process does not fence a still-live owner; that remains a documented handoff contract boundary rather than a pass for exactly-once ownership.

The built sandbox/environment gate was also invoked:

```text
dist/tests/cli/session-sandbox-cancellation.spec.js
dist/tests/cli/session-sandbox-crash.spec.js
dist/tests/cli/session-sandbox-gateway-e2e.spec.js
dist/tests/cli/session-sandbox-model-smoke.spec.js
0 pass, 0 fail, 0 cancelled, 4 skipped
```

The current host is Darwin, with no `nsjail`, no `PILOTDECK_NSJAIL_ROOTFS`, and no `PILOTDECK_ACCEPTANCE_MODEL_URL`. The skips are therefore environment gates, not sandbox or real-model acceptance. The output does not close any A issue or establish Linux isolation, real provider behavior, external side effects, or deployment readiness.

## 2026-10-18 remaining replacement and resource narrow set

The remaining built narrow tests were run with `node --test --test-force-exit --test-timeout 120000`:

```text
dist/tests/tool/session-worker-crash.spec.js                         0 pass, 0 fail, 1 skipped
dist/tests/web/replace-last-turn.spec.js                            16 pass, 0 fail
dist/tests/web/replace-last-turn-storage-provider.spec.js             2 pass, 1 fail
dist/tests/cli/session-interaction-bundle.spec.js                     5 pass, 0 fail
dist/tests/cli/gateway-session-resource-lease-bundle.spec.js          2 pass, 0 fail
```

The worker crash case skipped its nsjail supervisor gate on Darwin. The standard replacement suite passed abort/close ordering, stale-target rejection, commit-before-`input_accepted`, asynchronous refresh claiming, timeout rollback, metadata lock ordering, startup recovery, live-owner skip, legacy journal recovery, and stale-target preservation. The selected-provider suite passed its unsupported-provider fail-closed case and Gateway startup recovery case. Its first case failed only at the fixture assertion: the selected provider recorded the expected three `turn-1` entries and then three `turn-2` entries during rollback, while the test expects only the first three. This remains provider-lifecycle assertion drift, not a new production defect.

The interaction composition and resource lease bundles passed 5/5 and 2/2. They cover Gateway/provider wiring, disabled and headless fail-closed profiles, scope rollback/disposal, reverse-order resource release, and cleanup continuation after a provider failure. These deterministic results strengthen M04/X11 evidence but do not close A-REPLACE-001, A-PERSIST-001, or cross-process fencing, crash-point, real-provider, external-tool, Linux/nsjail, browser, or deployment gates.

## 2026-10-18 M01/M04/M18 submission and recovery follow-up

The additional built narrow tests were run with `node --test --test-force-exit --test-timeout 120000`:

```text
dist/tests/session/agent-publication-rollback.spec.js                  5 pass, 2 fail
dist/tests/session/compaction-replacement-failure.spec.js              1 pass
dist/tests/session/compaction-replacement-writer.spec.js               1 pass
dist/tests/gateway/gateway-turn-completion-fence.spec.js               5 pass
dist/tests/gateway/gateway-session-live-projection-bundle.spec.js       4 pass
dist/tests/session/file-history-restart.spec.js                         3 pass
dist/tests/session/turn-metadata-tail.spec.js                          21 pass
dist/tests/agent/modules/sidecar-client.spec.js (4 selected cases)      4 pass
```

The two publication failures are the existing handshake fixture drift: the test connection does not advertise the current required `agentLoopPlugins: 2` capability, so the sidecar rejects the connection before durable ledger recovery. The unresolved and incomplete operation cases fail closed as expected. A read-only equivalent fixture with the required capability already established settled recovery and `result_unknown` reconciliation with `executeCalls=0`; no new production failure is inferred.

The passing replacement writer case confirms compaction boundary and replacement surface are committed as one event; replacement persistence failure aborts before the next dispatch. The Gateway nine-case set confirms exact-run completion fencing, stale-run abort suppression, late-terminal isolation, live projection subscription rollback, and scope-owned event delivery. The file-history and metadata set confirms checkpoint restart/rejection of external edits, missing-backup fail-closed behavior, metadata persistence/error handling, title/provider guards, close/reopen drain, and late-title suppression after close or replacement. The selected sidecar cases confirm restored `result_unknown` reconciliation, accepted-stream reconnect, process-restart reconciliation without replayed execute, and steer attachment only after durable persistence.

These are deterministic built/source-local results. They strengthen M01-M04/M18 and X07/X08/X09/X11 evidence but do not close A-INPUT-001, A-COMPACT-001, A-PERSIST-001, A-OPLEDGER-001, A-STEER-001, A-RECORDER-001, or any real-provider, cross-process late-result, power-loss, Linux/nsjail, external-tool, browser, or deployment gate.

## 2026-10-18 complete sidecar-client rerun

The complete built sidecar-client suite produced **56 pass, 1 fail, 0 cancelled, 0 skipped**. The single failure was the child/host visible-timeline projection case; it failed during fixture import because the generated tree lacks `dist/ui/server/routes/messages.js`. Re-running that one test from source with `--import tsx` fails at the same absolute `dist` import. The source module `ui/server/routes/messages.js` exists, but this audit did not rebuild or modify shared `dist`.

The 56 passing cases cover sidecar extension lifecycle, host model/tool/event ordering, persistence-gated status and steer, compaction-before-request, capability and identity admission, unknown/result_unknown handling, durable ledger recovery, accepted-stream reconnect, process-restart reconciliation without execute replay, stdio child execution, malformed transport diagnostics, host plan/todo/context composition, routing and output caps, progress delivery, and checkpoint retention after tool-result durability failure. The missing built route is recorded as build/fixture drift rather than a production sidecar failure; no A issue status changes.

## 2026-10-18 formal StaffDeck and adjacent unknown-failure follow-up

The built real StaffDeck seven-slot suite produced **0 pass, 2 fail**:

```text
dist/tests/composition/real-staffdeck-seven-slot-e2e.spec.js
  seven-slot YAML composition uses real StaffDeck Knowledge and SOP processes       failed
  native PilotDeck owners compose real StaffDeck Knowledge and SOP through Gateway failed
```

Both cases stopped in the Formal approval bootstrap before business assertions. `better-sqlite3` was compiled with `NODE_MODULE_VERSION 141`, while the current Node `v22.23.3` requires `127` (`ERR_DLOPEN_FAILED`). No real StaffDeck Knowledge, SOP, approval, or provider result is claimed; this repeats the external runtime ABI gate and leaves formal cross-group acceptance pending.

The adjacent built `D-sidecar-unknown-failures.spec.js` produced **0 pass, 8 fail**. Every failure was `Missing expected rejection` for `AGENT_LOOP_RESULT_UNKNOWN`. The fixture expects recovered incomplete/unknown, send/acceptance loss, reconciliation failure, and ledger-write failures to all reject as unknown; current client behavior can reconcile or publish a canonical terminal when a stream identity exists. This is D-group test/contract drift already outside A ownership, not a new A production issue. It does not weaken A's reproduced host post-ack, partial-batch, conflicting-unknown, or cross-process cases.

## 2026-10-18 remaining A narrow suites

The remaining built narrow suites passed deterministically:

```text
dist/tests/agent/modules/sidecar.spec.js
dist/tests/agent/modules/sidecar-turn-composition.spec.js                 24 pass, 0 fail
dist/tests/agent/loop/loop-commit-units.spec.js
dist/tests/agent/loop/phase-boundaries.spec.js
dist/tests/agent/loop/recovery-contract.spec.js                            78 pass, 0 fail
dist/tests/session/compaction-lifecycle.spec.js
dist/tests/gateway/gateway-manual-compaction-coordinator.spec.js             7 pass, 0 fail
```

The sidecar set covers module-port composition, capability admission, stream resume/rebind, pending-call replay and stale-response fencing, retry identity, terminal and `result_unknown` preservation, abort/deadline handling, and duplicate execute/cancel fencing. The loop set covers durable assistant/tool/compaction commits, pairing and cancellation, persistence failure, partial text and tool-result recovery, bounded repair, failure ordering, and finalization. The compaction/Gateway set covers durable compaction brackets, replacement commit/failure, crash-tail validation, manual compaction deadline/busy mapping, and exact terminal ownership.

These are deterministic built-fixture results. They strengthen M01-M04/M18 and X01/X07/X08/X09/X11/X14 local ownership evidence without changing any issue state. They do not establish real provider or external-tool effects, process-kill/power-loss atomicity, cross-process fencing, Linux/nsjail isolation, browser behavior, or deployment acceptance.

## 2026-10-18 Gateway/commit boundary follow-up

Additional built narrow suites produced:

```text
dist/tests/gateway/operation-deadline.spec.js                         6 pass, 0 fail
dist/tests/gateway/steer-turn.spec.js                                  1 pass, 0 fail
dist/tests/gateway/gateway-ws-client-disconnect.spec.js                1 pass, 0 fail
dist/tests/agent/session/steer-terminal.spec.js
dist/tests/agent/session/turn-steer-delivery.spec.js                   6 pass, 0 fail
dist/tests/session/A-persistence-contract.spec.js
dist/tests/gateway/gateway-turn-replacement-coordinator.spec.js        6 pass, 0 fail
dist/tests/cli/project-session-factory.spec.js
dist/tests/cli/project-session-runtime-bundle.spec.js
dist/tests/cli/local-gateway-boot-resources.spec.js
dist/tests/cli/local-gateway-bootstrap-bundle.spec.js                  7 pass, 0 fail
```

The Gateway deadline set confirms valid timeout derivation, admission fencing after timeout, durable timeout status ordering, abort without waiting for status persistence, and fail-closed timeout persistence failure. The Gateway/host steer sets confirm canonical guidance attachment, stale-run identity checks, claim-before-save, partial-batch remainder handling, terminal-turn drain, and close cleanup. The WebSocket case confirms existing and late disconnect observers receive the same terminal error. Persistence and replacement cases confirm cloned append/load isolation, concurrent in-process ordering, circular-value rejection, live-versus-durable replacement ownership, and injected Gateway resource rollback/lease release.

The two bridge interaction reconnect cases did not reach assertions because both built and source invocations import the absent `ui/server/pilotdeck-bridge.js` / `dist/ui/server/pilotdeck-bridge.js`. This is build/fixture drift. The HTTP module runtime rerun remained **17 pass, 3 fail**; the three failures are the already recorded Tool contract drift (`RESULT_UNKNOWN` and `Module request was cancelled.` versus legacy Tool assertions), not new A defects. These results do not close A-STEER-001, A-RECORDER-001, A-PERSIST-001, A-REPLACE-001, or any real-provider, cross-process, Linux/nsjail, browser, or deployment gate.

## 2026-10-18 Gateway receiver and restore follow-up

Further built receiver-side suites passed:

```text
dist/tests/gateway/gateway-agent-event-projector.spec.js
dist/tests/gateway/gateway-agent-event-telemetry-observer.spec.js
dist/tests/gateway/gateway-turn-event-coordinator.spec.js
dist/tests/gateway/gateway-interaction-coordinator.spec.js           8 pass, 0 fail
dist/tests/gateway/gateway-server-binding.spec.js
dist/tests/gateway/gateway-turn-telemetry-context-resolver.spec.js
dist/tests/gateway/map-agent-event-runid.spec.js                     11 pass, 0 fail
dist/tests/sdk/session-transcript-restore-e2e.spec.js                  1 pass, 0 fail
```

The first group confirms injected live event projection, durable assistant text projection, advisory telemetry mapping, reconnectable interaction/session-grant ownership, and bounded run-scoped terminal replay. The second confirms non-loopback binding remains opt-in, remote binding requires an explicit token, health does not expose the local token endpoint, authenticated SDK WebSocket access works while an incorrect token is rejected, telemetry attribution is preserved, run IDs reach stream lifecycle events, and subagent/context-budget/tool-progress mappings retain their boundaries. Portable SDK restore then rebuilt a fresh durable Gateway session from exported history.

These are local deterministic or loopback socket results. They strengthen X11/M04 receiver and restore evidence but do not establish production network exposure, external provider behavior, browser acceptance, cross-process fencing, Linux/nsjail isolation, or deployment readiness.

## 2026-10-18 submission and Gateway lifecycle follow-up

Three further built groups passed:

```text
dist/tests/agent/session/durable-session-events.spec.js
dist/tests/agent/modules/host-lifecycle-runtime.spec.js
dist/tests/agent/loop/post-model-invocation.spec.js                 22 pass, 0 fail
dist/tests/agent/modules/stream-replay-store.spec.js
dist/tests/agent/loop/recovery-state.spec.js
dist/tests/agent/loop/timeline-persistence.spec.js                  17 pass, 0 fail
dist/tests/gateway/active-turn-snapshot.spec.js
dist/tests/gateway/send-after-tools.spec.js
dist/tests/gateway/session-router-lifecycle.spec.js                 24 pass, 0 fail
```

The submission group confirms caller-policy blocking before tools/recovery, cancellation precedence, host lifecycle payload validation, durable model/tool/context facts before dispatch, persistence-failure side-effect fencing, admission-step identity, and restored instruction-state de-duplication. The replay group confirms run-local recovery guards, non-durable transient prompts, callback ordering, steer timeline annotation, ordered replay binding, wrong-binding/cursor/expiry rejection, and active-stream retention through a quiet interval. The Gateway group confirms status-only snapshots, bounded replay replacement, interaction binding across reconnect, pending-question preservation with stale-reply rejection, permission control from a separate connection, exact run IDs, history epoch reread, status writer selection, router shutdown/drain, maintenance reservation, and dirty-session recreation/disposal.

These are deterministic built-fixture and local WebSocket results. They strengthen M01-M04/X07/X08/X09/X11 submission and receiver ownership evidence without closing A-INPUT-001, A-STEER-001, A-RECORDER-001, A-PERSIST-001, A-REPLACE-001, or any real-provider, external-tool, cross-process, Linux/nsjail, browser, and deployment gate.

## 2026-10-18 M18/X14 and admission-state follow-up

Additional built suites passed:

```text
dist/tests/session/file-artifact-collector.spec.js
dist/tests/session/turn-file-artifacts.spec.js
dist/tests/session/title-generator.spec.js
dist/tests/session/permission-lifecycle.spec.js                 23 pass, 0 fail
dist/tests/agent/loop/before-request-preparation.spec.js
dist/tests/agent/loop/seed-read-state.spec.js
dist/tests/agent/modules/checkpoint-seed-state-projection.spec.js
dist/tests/agent/modules/context-host-runtime.spec.js            30 pass, 0 fail
dist/tests/agent/session/agent-turn-inbox.spec.js
dist/tests/agent/loop/agent-status-projection.spec.js
dist/tests/session/file-history-durable-event.spec.js             13 pass, 0 fail
```

The M18/X14 group confirms extension-agnostic workspace artifacts, no-artifact gates for read-only/unexecuted tools, failed-mutating-tool collection, fingerprint reuse, same/separate-workspace collector isolation, unfinished-collector disposal, permission audit completion/failure persistence, title input/model/language shaping, artifact persistence before turn completion, and early-stream collector cleanup. The input/context group confirms hook dispatch and repeat ordering, steer-before-hook, block/cancel terminal precedence, checkpoint clone and validation, seed mtime/workspace guards, advertised context operations, and module failure-code preservation. The admission/history group confirms durable enqueue before in-memory mutation, restore of pending-only work, authority/cancellation rechecks, FIFO followups and disposal drain, status event shape, durable file-history replay, and local Gateway restore from legacy-compatible transcript events.

These are deterministic built-fixture results. They do not close A-ARTIFACT-001's fingerprint sampling race, A-INPUT-001's mutable candidate divergence, A-STEER-001, A-RECORDER-001, A-PERSIST-001, A-RESTORE-002, or any real-tool/provider, cross-process, Linux/nsjail, browser, or deployment boundary.

## 2026-10-18 module-port and plugin-contract follow-up

Three additional built contract groups passed:

```text
dist/tests/agent/modules/host-model-module.spec.js
dist/tests/agent/modules/capability-tool-port.spec.js
dist/tests/agent/modules/llm-model-port.spec.js                 34 pass, 0 fail
dist/tests/agent/modules/module-protocol.spec.js
dist/tests/agent/modules/invocation-accounting.spec.js
dist/tests/agent/runtime/context-owner-boundary.spec.js           18 pass, 0 fail
dist/tests/agent/modules/loop-plugin-transport.spec.js
dist/tests/agent/modules/host-agent-event-bridge.spec.js
dist/tests/agent/loop/loop-plugins.spec.js                       45 pass, 0 fail
```

The model/tool port group confirms operation-deadline budgeting, ordered parallel capability results, output truncation, unknown side-effect fail-closed behavior, permission gating, sidecar binding identity, reordered-batch rejection, canonical model preparation snapshots, retry identity, stream prefix/error preservation, early iterator closure, and canonical provider-error restoration. The protocol/accounting group confirms module-v2 profile validation, one-outcome and stream-gap rules, `result_unknown` reconciliation, deadline-before-dispatch, immutable completion, provenance-preserving accounting, and ContextStore authority behind declared adapters. The plugin group confirms explicit stage ordering, isolated/versioned state, retry and tool-pairing boundaries, persistence-before-publication, cancellation/disposal, bounded teardown, external compression commit ordering, unique invocation IDs, steer receipt projection, host event ordering, and installed plugin state across built stdio/TCP sidecars.

These are deterministic built and child-sidecar fixtures. They strengthen X01/X07/X08/X09/X11 and M01-M04 ownership evidence without closing A-INPUT-001, A-STEER-001, A-RECORDER-001, A-PERSIST-001, A-OPLEDGER-001, A-DISPOSE-001, or any real provider, external-tool, cross-process, Linux/nsjail, browser, and deployment gate.

## 2026-10-18 execution-world and real-link follow-up

The built execution-world/tool boundary run produced the following classification:

```text
dist/tests/cli/project-execution-world-bundle.spec.js                 3 pass, 0 fail
dist/tests/tool/session-execution-entities.spec.js                    build/fixture import failure
dist/tests/tool/session-execution-provider.spec.js                    1 assertion failure
dist/tests/tool/session-module-boundary.spec.js                       build/fixture file failure + 1 pass
dist/tests/tool/session-boundary-matrix.spec.js                       1 skip
dist/tests/tool/session-egress.spec.js                                2 pass
dist/tests/tool/session-generation.spec.js                             2 pass
dist/tests/tool/session-provider-hot-update.spec.js                    1 skip
dist/tests/tool/session-startup-validation.spec.js                    1 skip
```

The execution-world bundle confirms one selected sandbox/base registry, duplicate-stage rejection, and durable background-task recovery. The execution-provider failure is the known fixture mismatch where the test uses synchronous `assert.throws` around an async workspace read; the implementation returns a Promise. The entities and module-boundary failures stop at absent generated `dist/packages/sdk` files (`entities.js` / `types.ts`), so they are SDK build/fixture drift. The remaining tool cases provide local egress, generation-fencing, provider lifecycle, and startup boundary evidence; nsjail/capacity/profile cases are explicit environment skips, not isolation acceptance.

The built localhost link run passed **10/10**:

```text
dist/tests/composition/external-session-e2e.spec.js                   3 pass
dist/tests/composition/runtime-ports.spec.js                          3 pass
dist/tests/composition/unknown-agent-loop-conformance.spec.js         4 pass
```

It exercised the current Gateway through localhost Model/Tool/Context/Skill/Knowledge modules, disabled and Knowledge-only profiles, per-owner ToolPort concurrency/order, YAML TCP AgentLoop identity/capability admission, and structured failure mapping. The deterministic module server was reachable; model completion emitted retry/fetch-failure logs and title fallback, so this remains selected local HTTP/TCP composition evidence, not real provider, external side-effect, crash, Linux/nsjail, browser, or deployment acceptance.

## 2026-10-18 Gateway control-plane and SOP client follow-up

The built Gateway control-plane and permission groups passed:

```text
dist/tests/gateway/sdk-controls.spec.js
dist/tests/gateway/capabilities.spec.js
dist/tests/gateway/protocol-version-sync.spec.js
dist/tests/gateway/interaction-contract.spec.js                  55 pass, 0 fail
dist/tests/gateway/permission-roundtrip.spec.js
dist/tests/gateway/permission-hook-lifecycle.spec.js
dist/tests/gateway/gateway-session-permission-mode-registry.spec.js
dist/tests/gateway/gateway-session-permission-rule-set-registry.spec.js 20 pass, 0 fail
```

The first group covers FailureGuard/post-agent snapshot ordering, caller run-id/context metadata, provider/archive delegation and authorization, active-turn admission, interaction deadline/policy, protocol version, SDK thinking/rewind/output/settings/MCP/background controls, session-config admission and cancellation, status/history ownership, and RemoteGateway wire forwarding. The second covers permission rule-set pin/release across dirty recreation, exact request handles and duplicate rejection, timeout/abort/teardown fail-closed behavior, late-answer rejection, local Gateway allow/timeout round trips, pre-session grants, and live permission-mode preservation.

The SOP client plus external-sidecar run produced **16 pass, 3 environment-blocked formal cases**: manifest/envelope validation, identity and capability rejection, semantic error/retry mapping, malformed payload rejection, optional-field handling, timeout/cancellation classification, and one required-tool rejection passed. The three real approval/handoff scenarios stopped before business assertions because `STAFFDECK_SOP_ROOT` was unset. This repeats the formal cross-group environment gate; it is not an A production failure and does not establish StaffDeck, real provider, approval backend, browser, or deployment acceptance.

These results strengthen X09/X11 control-plane and permission handoff evidence but do not close A-STEER-001, A-INPUT-001, A-RESTORE-002, A-PERSIST-001, or any real-provider, external-tool, cross-process, Linux/nsjail, browser, and deployment boundary.

## 2026-10-18 projection, artifact, and observation follow-up

Further built suites passed:

```text
dist/tests/gateway/gateway-tool-result-artifact-store.spec.js
dist/tests/cli/session-file-history-bundle.spec.js                 4 pass, 0 fail
dist/tests/agent/runtime/trace-store.spec.js
dist/tests/agent/runtime/runtime-observation.spec.js
dist/tests/agent/runtime/observation-transport.spec.js             12 pass, 0 fail
dist/tests/session/session-projection-checkpoint.spec.js
dist/tests/session/session-projection-driver.spec.js
dist/tests/session/session-projection-registry.spec.js              18 pass, 0 fail
```

The artifact/history set confirms selected-root tool-result storage, Gateway delegation to the configured artifact store, streamed `toolResultsDir` handling, and file-history hydrate/record from durable projection. The observation/trace set confirms optional negotiation, stream records before business completion, observational flush not blocking Loop completion, correlation identity, sink-failure isolation, cancellation cleanup, bounded replay overflow, completion-boundary release, Context/provider trace joins, unavailable targets, malformed snapshot incompleteness, and replay/reordering deduplication with explicit loss. The projection set confirms atomic checkpoint replacement, corrupt/version/session cache misses, anchor validation, descriptor versions, tail replay fallback, fail-soft cache errors, live/cold equality, late registration, broken-cell removal, registry disposal, subagent correlation, artifact/status/error/usage replay, and required-projection failure.

These are deterministic built-fixture results. They strengthen M04/M18/X11 projection and artifact ownership evidence but do not close A-PROJ-001, A-HYDRATE-001, A-RESTORE-002, A-ARTIFACT-001, A-USAGE-001, A-PERSIST-001, or any real-provider, external-tool, cross-process, Linux/nsjail, browser, and deployment boundary.

The remaining subagent and attachment/history built runs produced these classifications:

```text
dist/tests/agent/sub/SubAgentSession.spec.js + subagent support suites   63 pass, 4 fail, 0 skip
dist/tests/gateway/subagent-continuation.spec.js + cli transcript bundle 5 pass, 0 fail
dist/tests/gateway/gateway-attachment-turn-composer.spec.js + cli attachment/history bundles 5 pass, 0 fail
```

The four subagent failures all stopped in `SubAgentSession.runSidecar` with `model_error: Model response is incomplete` before their business assertions; surrounding descriptor, continuation, lifecycle, abort/timeout, and tool-safety cases passed. This is built fixture/model-runtime drift, not a new independent A production defect. The passing continuation cases cover detached-provider materialization, parent replacement fencing, serialized live/cold followups, rollback, and drain. The attachment/history cases cover session data-plane ownership, upload lease rollback, registered-path authorization, audio composition, and Gateway history mapping. All 25 open/conditional issues and external acceptance boundaries remain unchanged.

The next built narrow groups passed **89/89**:

```text
host/transport:  dist/tests/agent/modules/tcp-sidecar-transport.spec.js
                dist/tests/agent/session/host-turn-units.spec.js                 35 pass, 0 fail
factory/Gateway: dist/tests/agent/session/agent-loop-factory.spec.js
                 dist/tests/cli/gateway-subagent-runtime-bundle.spec.js
                 dist/tests/cli/local-gateway-bootstrap-bundle.spec.js
                 dist/tests/cli/local-gateway-lifecycle-bundle.spec.js
                 dist/tests/cli/project-session-runtime-bundle.spec.js
                 dist/tests/gateway/active-turn-snapshot.spec.js
                 dist/tests/gateway/background-channel-start.spec.js
                 dist/tests/gateway/background-task-completion-projection.spec.js 30 pass, 0 fail
subagent/storage: dist/tests/tool/builtin/agent-subagent-type.spec.js
                  dist/tests/tool/builtin/subagent-continuation.spec.js
                  dist/tests/session/project-session-storage-provider.spec.js
                  dist/tests/session/project-session-transcript-reader.spec.js
                  dist/tests/web/subagent-history-state.spec.js
                  dist/tests/web/subagent-history-storage-provider.spec.js
                  dist/tests/web/fork-session-projection.spec.js
                  dist/tests/web/fork-session-storage-provider.spec.js             24 pass, 0 fail
```

The host/transport group confirms reconnect and process-restart reconciliation without duplicate execute, replay of pending permission/capability/plan calls, deadline `result_unknown` fail-closed behavior, late host-result suppression, durable steer receipt ordering, host inventory/observer sequencing, result-write and input-hook failure fencing, and cleanup after SessionEnd failures. The factory/Gateway group confirms injected loop transport, projection/persistence rollback, scope-owned subagent disposal, bootstrap/lifecycle reverse teardown, active-turn replay/status/history ownership, interaction binding, and session-filtered background completion. The subagent/storage group confirms provider-owned catalog/persistence/checkpoint/history selection, fork projection and auxiliary retargeting, fail-closed missing fork/catalog capabilities, continuation admission identity, sibling history preservation, and selected-provider Gateway history reads. These are deterministic built/child-sidecar results; they strengthen M01-M04/M18/X01/X07/X08/X09/X11/X14 evidence without changing issue states or external acceptance gates.

The loop/context/event follow-up passed **62/62**: caps/context/extensions **28/28**, steer/durable **13/13**, and event/domain/search **21/21**. The caps/context/extension cases cover model route/lifetime caps, sidecar snapshot boundaries, pre/post-route compaction, context/tool service rebinding, extension registration/order/reverse cleanup and cancellation, and agent-status event shape. The steer/durable cases cover terminal steer budget and persistence, save-before-dispatch model/tool/context facts, side-effect fencing on persistence failure, admission-step identity, and late-result cancellation. The event/domain/search cases cover serialized event ownership, immutable snapshots, replay equivalence, transactional invalid restore, crash-tail acceptance, FIFO queued admission, selected search/history provider delegation, and fail-closed capability absence. These deterministic results supplement the existing evidence only; the 25 open/conditional issues and real-provider, external-tool, cross-process, Linux/nsjail, browser, and deployment gates remain unchanged.

The recovery/runtime/Gateway follow-up passed **68/68**:

```text
loop/recovery:    post-model-invocation, recovery-state, timeline-persistence,
                  seed-read-state, stream-replay-store                  29 pass
runtime/history:  agent-session-runtime-bundle, project/session file-history 16 pass
Gateway lifecycle: live projection, event coordinator, telemetry/run-id,
                   send-after-tools, session-router lifecycle            23 pass
```

These cases confirm post-model policy/cancellation precedence, per-run recovery guards and transient prompt expiry, seed mtime/workspace checks, timeline and steer persistence ordering, replay binding/eviction/expiry, scope/provider ownership and disposal, durable file-history replay/restart/external-edit guards, live projection rollback, run-scoped event mapping, and router shutdown/drain/maintenance/recreation behavior. The evidence is deterministic built/local; it does not convert normal replay or restart behavior into proof against the existing malformed-history, mutable-input, post-ack projection, cross-process, crash-point, or real-provider/tool boundaries.

The context/provider composition follow-up produced:

```text
admission/compaction: 19 pass, 0 fail
composition/providers: 25 pass, 1 fail
gateway/model:       25 pass, 0 fail
```

The sole failure was `local gateway carries selected compaction provider into a real session turn`. Source inspection confirms `ProjectRuntimeResourcesBundle` creates the selected provider and `ProjectSessionRuntimeBundle` passes it into `SessionContextRuntimeBundle`; `DefaultContextRuntime` invokes `autoCompact` only when the budget/overflow policy triggers. The fixture's short ordinary turn never triggers compaction but asserts that the provider was called, so this is test contract/trigger drift rather than an independently reproduced production ownership failure. Passing cases cover durable FIFO admission and disposal, manual compaction replacement and restart semantics, frozen session config, context/MCP/tool composition and rollback, selected data-plane/provider serialization, Gateway model preference/reload, and advisory artifact ownership. No issue status changes.

The M18/X14 artifact/metadata/history follow-up produced:

```text
artifact/metadata/permission/title/persistence: 47 pass, 0 fail
web history/status:                         10 pass, 0 fail
SDK/tool artifact subset:                    7 pass, 1 fail
```

The sole SDK/tool failure was `SDK PostModelInvocation receives accounting and stops before a tool side effect`: expected `agent_unsupported_feature`, observed `agent_model_error`. Source inspection and the built `hostAdapters` both map the lifecycle block to `agent_unsupported_feature`, but this E2E fixture entered the model-error path first. Classify it as build-fixture or adjacent hook-contract drift, not a new A production issue. Passing cases add deterministic built evidence for artifact, metadata, permission, title, persistence, web history/status, and accounting boundaries; no issue status changes.

## 2026-10-18 official Gateway parity and real-deployment boundary

The official PilotDeck Gateway parity runner was executed from the current audit worktree at commit `44440c9fd23eacc73d0826e662f746bd28da5aa1`:

```text
python3 tools/agent-loop-parity/run.py \
  --pilotdeck-root /Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck \
  --comparison same-version --surface gateway --scenario all \
  --output /tmp/pilotdeck-a-gateway.0AQDNY
```

The runner completed 53 scenarios with **0 runner-level failed**, **2 BLOCKED**, and **7 oracle divergences**. It emitted handshake/stream/model/terminal traces for the sidecar scenarios under `/tmp/pilotdeck-a-gateway.0AQDNY`; the two blocked cases (`sidecar_full_request_compaction_budget` and `sidecar_projected_request_compaction_budget`) lacked the required production `budget` and `context:try_auto_compact` proof. The oracle divergences were: `auto_compact` completed instead of the fixture's `prompt_too_long` failure; `sidecar_durable_compaction` emitted no compaction boundary/completion/persisted-before-model evidence; and `sidecar_invocation_hook` returned `agent_model_error` instead of `agent_unsupported_feature`. The first two are compaction-trigger/fixture or contract evidence aligned with A-COMPACT-001 and the existing composition drift; the hook result is the already classified adjacent lifecycle/fixture drift. These results do not close or add an issue, and they do not upgrade deterministic mock-provider traces to real-provider or external-tool acceptance.

The official real-deployment runner was then executed with the same PilotDeck worktree and the StaffDeck checkout:

```text
python3 tools/real-deployment-e2e.py \
  --staffdeck-root /Users/a1/Desktop/claw/openbmb/StaffDeck-pilotdeck-agent-loop \
  --pilotdeck-root /Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck
```

It returned **BLOCKED**, report `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/staffdeck-e2e-cv58oens/REAL_DEPLOYMENT_E2E.zh.md`. The PilotDeck Gateway itself started and logged HTTP/WS listeners, and the mock provider health probe returned 200, but the WS probe could not run because the StaffDeck venv lacks Python `websockets`; the StaffDeck HTTP app then failed before `/api/health` with `ModuleNotFoundError: No module named 'staffdeck_harness'`. The associated logs are `pilotdeck.log`, `staffdeck.log`, and `mock.jsonl` in that artifact directory. No StaffDeck HTTP business, browser, handoff, scheduled, team, concurrent-session, or production persistence result is claimed. This is a cross-group environment block, not a new A production issue; M04 real deployment acceptance remains pending.

The deployment runner was rechecked with the StaffDeck venv, absolute `PYTHONPATH=.../backend:.../backend/src`, and a temporary `/tmp` copy whose probe hello was aligned from the stale `1.1` fixture to the current Gateway `1.2`. Source ownership is explicit: `PILOTDECK_GATEWAY_PROTOCOL_VERSION` is `1.2`, and `GatewayWsConnection` closes a mismatched hello with `4001 protocol_mismatch`; the original runner hard-coded `1.1`. With the temporary probe, the real Gateway handshake passed (`hello_ok`, protocol `1.2`) and the mock provider started, but StaffDeck startup then failed at Harness v3 assembly with `EngineUnavailable: Harness v3 engine not built: .../apps/cli/lib/bin.js missing`. `HarnessV3WorkerConfig.validate()` requires that file and the vendored `fetch-and-build.sh` documents the external clone/install/build prerequisite. The corrected report is `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/staffdeck-e2e-twhifdjc/REAL_DEPLOYMENT_E2E.zh.md`; its `pilotdeck.log` confirms Gateway startup and `staffdeck.log` contains the engine error. This separates the stale runner protocol mismatch from the remaining external Harness build gate; no StaffDeck HTTP business, real provider, browser, handoff, scheduled, team, concurrent-session, or production persistence acceptance is claimed.

## 2026-10-18 A-REPLACE-001 scheduling-sensitive rerun

The A reproducer was run twice consecutively with `node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs`; both runs exited 0 and passed the recovery assertions. The concurrent `recoveries` arrays varied only in ownership timing: each run had one worker with `rolledBack=1, cleaned=1` and one no-op worker with `rolledBack=0, cleaned=0` plus an `ENOENT` backup-cleanup failure, with worker order reversed between runs. Both runs reported `childCodes=[0,0]`, `acceptedTurnIds=["turn-1"]`, and `diagnostics=[]`. A previous successful run also observed both workers reporting rollback/cleanup. This is scheduling-sensitive duplicate-claim/cleanup evidence, not an exactly-once recovery contract; no production or test files were changed.

## 2026-10-18 A-PROJ-001 checkpoint stale-cell watermark

The read-only reproducer injected a projection reducer failure and an `onError` callback that throws, then committed a `turn_started` and `turn_result` through the actual `SessionRuntime`, `SessionProjectionDriver`, and `SessionProjectionCheckpointBinding`. The result was:

```text
A-PROJ-001 checkpoint-stale-cell-watermark {"errors":["bad:bad reduce","bad:bad reduce"],"snapshot":{"asOfSequence":2,"values":{"bad":0,"good":0}},"checkpoint":{"asOfSequence":2,"cellWatermarks":{"bad":-1,"good":-1}}}
```

`captureAndSave()` compared only the driver snapshot's global `asOfSequence` with the event log tail. It saved an envelope at sequence 2 even though both checkpoint rows were still at sequence `-1` after the diagnostic callback interrupted cell processing. This is an extension of A-PROJ-001's stale-cell/watermark inconsistency; it does not add an issue or claim default production behavior, because the probe supplies the throwing diagnostic sink.

The same A reproducer now also runs two independent Node processes against one `JsonFileSessionProjectionCheckpointStore` path. The newer sequence-2 write is started first, while the older sequence-1 writer starts later and completes after it. Both children exit successfully, but the final cache loads as sequence 1 with title `sequence-1`:

```text
A-PROJ-001 checkpoint-cross-process-watermark-regression {"childCodes":[0,0],"finalAsOfSequence":1,"finalTitle":{"title":"sequence-1"}}
```

The store's `writeTail` is instance-local, so atomic rename does not prevent an independent process from overwriting a newer checkpoint with an older one. This is cache freshness/fencing evidence under M04; it does not claim that the transcript writer's authoritative event log was rolled back and does not add a separate issue.

The reproducer also exercises the public cold replay Port with a custom mutable definition:

```text
A-PROJ-001 registry-cold-replay-mutable-context {"callerEntryAfter":"mutated-by-reducer","first":{"seen":["caller-mutated-result"]},"second":{"seen":["mutated-by-reducer"]}}
```

The reducer changed the caller-owned transcript entry in place, and the next replay observed the changed text. The first returned state was also mutable by its caller. This is conditional registry/read-side evidence and remains within A-PROJ-001; it is not evidence that the built-in projections mutate production transcript entries.

## 2026-10-18 A-PROJ-001 checkpoint save-failure retention

The A reproducer first saved a valid native JSON projection checkpoint at sequence 2 through the real `SessionProjectionCheckpointBinding` and `JsonFileSessionProjectionCheckpointStore`. It then renamed that file aside and replaced the target path with a directory before appending a second turn. The binding retried the failed save three times; each `rename()` failed with `EISDIR`, and the binding callback recorded two failure notifications while `flush()` still resolved after the queued attempts. The original checkpoint was restored and loaded after the failure:

```text
A-PROJ-001 checkpoint-save-failure-retains-old {"firstAsOfSequence":2,"afterFailureProjectionSequence":4,"errors":[{"source":"binding","name":"Error","code":"EISDIR"},{"source":"binding","name":"Error","code":"EISDIR"}],"retainedAsOfSequence":2,"retainedCounter":{"value":2},"files":["session.projections.json"]}
```

The authoritative event/projection runtime reached sequence 4, while the durable cache remained the last successful sequence-2 snapshot and no temporary file remained. This confirms the cache's fail-soft/old-value retention boundary and the binding's retry/diagnostic behavior; it does not prove recovery from a real disk-full, power-loss, permission, or cross-process filesystem failure. The result remains A-PROJ-001 evidence and does not add or close an issue.

## 2026-10-18 selected-provider Gateway/read-side and binding follow-up

The current worktree rerun of the selected-provider and Gateway boundary set passed **25/25**:

```text
gateway-server-binding.spec.ts                         5 pass
session-catalog-port.spec.ts                           5 pass
file-history-durable-event.spec.ts                     3 pass
project-session-read-side-bundle.spec.ts               3 pass
project-session-search-port.spec.ts                    2 pass
project-session-storage-provider.spec.ts               6 pass
project-session-transcript-reader.spec.ts              1 pass
```

The provider cases use formal `createAgentProjectSessionStorage` and `createLocalGateway` composition with an in-memory selected provider. They confirm that persistence, projection checkpoints, catalog, transcript reads, search, one-shot status writes, and Gateway history reads all stay on the selected provider; when a non-native provider omits catalog/search capability, the read side fails closed instead of scanning native JSONL. The file-history case also writes a durable snapshot and restores it through the local Gateway path.

The binding cases use loopback HTTP/WebSocket transport and confirm remote binding remains opt-in, requires an explicit token, serves health without exposing the local token endpoint, accepts the correct SDK token, and rejects an incorrect token. This is stronger local/loopback M04/X11 composition evidence, but it does not establish production network exposure, cross-process crash recovery, real provider or external-tool effects, browser behavior, or deployment acceptance; all existing open/conditional issues remain unchanged.

The A-SUBSCRIBER-001 contract matrix additionally exercised the public `SessionRuntime` subscriber Port. A callback calling `flush()` from inside its own append timed out with sequence `0`, matching the existing `read()` re-entry deadlock. With `failureMode: "isolate"`, a throwing subscriber was reported through `onSubscriberError` and the next async subscriber still received sequence 1; with `failureMode: "propagate"`, append rejected before the later subscriber and runtime sequence remained 0. Disposing a subscription before append produced no callback while the append committed sequence 1. This broadens the conditional extension/custom-adapter contract evidence; it does not claim the built-in production subscriber path re-enters or that any issue is closed.

## 2026-10-18 A-SCOPE-001 scope ownership and child transcript boundary

The public `AgentSessionRuntimeBundle` composition probe used an injected parent `AgentRuntimeScope`, inherited durable context/audit wrappers, and explicit model/tool ports. The child bundle left the injected parent scope `active` before and after child disposal. A separately composed reconnect provider marked as explicitly owned was disposed once even when its bundle was disposed repeatedly. The observed output was:

```text
A-SCOPE-001 ownership-child-transcript-boundary {"injectedScopeStateBeforeDispose":"active","injectedScopeStateAfterDispose":"active","ownedReconnectDisposals":1,"parentTranscriptTypes":["turn_started"],"childTranscriptTypes":["turn_started","step_started","context_snapshot","model_request","model_stream_event","permission_started","permission_completed","tool_call","tool_result","step_completed"],"childSessionIds":["child-scope","child-scope","child-scope","child-scope","child-scope","child-scope","child-scope","child-scope","child-scope","child-scope"]}
```

The probe confirms that inherited context/audit wrappers are rebound to the child recorder: context, model, permission, and tool facts remain child-owned while the parent transcript retains only the parent turn start. This is deterministic factory composition evidence; it does not establish real provider or external-tool behavior, cross-process late-result fencing, Linux/nsjail isolation, browser behavior, or production deployment, and it adds no issue.

## 2026-10-18 A-GATEWAY-001 live-owner cross-process late terminal

The reproducer launched the owner as an independent Node child process. It accepted the run and appended `input_accepted`, then waited while the parent's independent `FileRunRegistry` instance appended the successful terminal. The parent verified that the recorded PID belonged to the live child before writing; this is not a new Gateway owner or an ownership transfer. After the child was released, its late terminal append was rejected by the registry's terminal guard. The strengthened probe output was:

```text
A-GATEWAY-001 live-owner-cross-process-late-terminal {"childCode":0,"observerWasOwner":false,"ownerPidMatchesChild":true,"ownerPid":37476,"state":"completed","lastSeq":2,"eventTypes":["input_accepted","turn_completed"],"lateError":{"code":"terminal","message":"Run gateway-live-owner-run is already terminal (completed)."}}
```

The PID is run-specific and only identifies the child owner used by the probe. This is real child-process/file-lock evidence that a late terminal cannot append after a different writer has already terminalized the record. The non-owner write itself succeeds while `ownerPid` remains the child's PID: the append Port has no owner/generation check. Production reachability of such a writer, full Gateway stream delivery, and exactly-once handoff remain unverified; A-GATEWAY-001 remains open.

## 2026-10-18 A-GATEWAY-001 SIGKILL Recovery Matrix

`gatewayRegistrySigkillRecoveryMatrix()` launches separate source-based Node owners for the acknowledged `accepted` and `running` points. Each child writes its readiness marker only after `accept()` and, for the running case, the `input_accepted` append resolve. The parent verifies the persisted PID and live state, sends `SIGKILL`, and awaits child close with `{code:null,signal:"SIGKILL"}` before checking recovery. Exit/error listeners are attached immediately after spawn; a watchdog bounds the child lifetime and cleanup awaits termination.

```text
A-GATEWAY-001 sigkill-recovery-matrix [{"phase":"accepted","exit":{"code":null,"signal":"SIGKILL"},"afterKillBeforeRecovery":"accepted","recoveredState":"interrupted","revisionDelta":1,"duplicate":true,"duplicateState":"interrupted","hasResult":false,"eventTypes":[],"lateCode":"terminal"},{"phase":"running","exit":{"code":null,"signal":"SIGKILL"},"afterKillBeforeRecovery":"running","recoveredState":"interrupted","revisionDelta":1,"duplicate":true,"duplicateState":"interrupted","hasResult":false,"eventTypes":["input_accepted"],"lateCode":"terminal"}]
```

An already initialized observer's `get()` does not classify newly dead owners; fresh registry readiness changes the state to interrupted with one revision increment. Repeated explicit orphan recovery leaves that revision unchanged. Duplicate `accept()` returns the interrupted record, and a late terminal append fails with `terminal`. No terminal result is synthesized: the event prefix stays empty or contains only the original accepted event. This adds actual process-kill evidence to the previous simulated-owner restart probe, specifically after acknowledged persistence. It does not cover killing a filesystem syscall or a full Gateway/model/tool process during business execution.

Validation on the current source:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs
node --test --test-force-exit --import tsx tests/gateway/run-registry.spec.ts tests/gateway/gateway-turn-completion-fence.spec.ts tests/agent/session/durable-session-events.spec.ts
```

The reproducer exited 0. The focused source suite produced **24 pass, 3 fail, 0 cancelled, 0 skipped**. All three failures are worker-entry limitations: the source tests spawn sibling `.js` workers which are absent from `tests/gateway`, causing one explicit `MODULE_NOT_FOUND` and two readiness timeouts. No source test was changed. The three corresponding cases were separately run against existing `dist` artifacts:

```sh
node --test --test-force-exit --test-timeout 30000 --test-name-pattern='FileRunRegistry preserves mutations from concurrent Gateway processes|FileRunRegistry marks non-terminal runs interrupted after Gateway restart|FileRunRegistry does not fence a live owner process during a handoff' dist/tests/gateway/run-registry.spec.js
```

Those existing built cases passed **3/3**. Their result is retained as built-fixture evidence, not combined into a current-source 27/27 claim. The new source-based child probes do not depend on those missing sibling worker files. All 26 issue rows retain their open/conditional status; real-provider/tool, syscall crash-point, Linux/nsjail, browser, StaffDeck/SOP, and production deployment acceptance remain pending.

2026-10-18 A-COMMIT-001 recovery matrix: `partialOperationRecovery()` used real `commitTranscript`, `SessionRuntime`, and transcript writers to cover five recovery boundaries: empty history invokes save once and returns one receipt entry; a one-entry partial write recovers the existing entry without calling retry save; two durable entries under one operation are both returned without a second save; conflicting recovered input is rejected before save; and a failed operation's second call reuses the rejected promise, with save still called once. The output was:

```text
A-COMMIT-001 recovery-matrix conditional {"empty":{"confirmation":"entries","entries":1,"saveCalled":1},"partial":{"recoveredConfirmation":"entries","recoveredEntries":1,"saveCalled":0},"multiple":{"confirmation":"entries","entries":2,"saveCalled":0},"conflictingInput":{"saveCalled":0},"failedRetry":{"saveCalled":1}}
```

Focused commit tests passed **16/16** (`commit-receipt.spec.ts`, `A-commit-owner.spec.ts`, `commit-candidate-isolation.spec.ts`). This confirms the current deterministic owner/replay contract, but the public callback still permits multiple durable entries while recovery treats any matching entry set as complete; no production multi-entry caller was found. A-COMMIT-001 therefore remains `conditional`, and this evidence does not establish crash-point, cross-process fencing, real-provider, or deployment acceptance.

2026-10-18 A-COMMIT-002 native cross-session/reopen probe: a formal `createAgentProjectSessionStorage` used the same native transcript writer for `session-one` and `session-two` with the same operation ID and payload. The second live call reused the first receipt (`saveCalled=1`) and produced no second-session entry. After close/reopen, `queryCommitEntries()` again returned the first session's receipt without invoking the second-session save; a different payload was rejected before save. Output:

```text
A-COMMIT-002 native-cross-session-reuse {"live":{"saves":1,"sameReceipt":true,"sessions":["session-one"]},"reopened":{"recoveredEntries":1,"recoveredSaves":0,"conflictSaves":0,"sessions":["session-one"]}}
```

This extends the writer-scoped operationId collision from InMemory to the selected native JSONL/reopen composition. Current production operation IDs are generally turn/UUID-prefixed, so A-COMMIT-002 remains a conditional public-Port contract gap rather than a claimed default caller failure.

2026-10-18 A-DISPOSE-001 native close boundary: a formal native JSONL writer persisted one metadata entry, then `TurnRunner.dispose()` awaited the real writer close and proceeded to the loop disposer. The normal path produced:

```text
A-DISPOSE-001 native-close-success {"loopDisposeCalls":1,"persistedTypes":["session_metadata"],"diagnostics":[]}
```

This confirms the normal native close path drains and releases the loop. The existing failure probe still replaces `close()` with a rejecting writer and observes `loopDisposeCalls=0`; current `JsonlTranscriptWriter.close()` swallows queued persistence rejection and therefore does not reproduce that failure through the public native close implementation. A-DISPOSE-001 remains conditional on a provider/filesystem close rejection and aggregate teardown contract.

2026-10-18 A-DISPOSE-001 native writer append-failure/close probe：`JsonlTranscriptWriter` 使用正式 `appendEntry` sink，在第一条 entry 已物理写入后返回错误；第二条写入继续使用 stale in-memory sequence，形成物理 `[1,1]`。writer `close()` 仍返回成功，关闭后的第三次 append 在无 `commitTranscript` scope 时静默跳过。输出为：

```text
A-DISPOSE-001 jsonl-append-failure-close-boundary {"appendCalls":2,"physicalTypes":["session_metadata","session_metadata"],"physicalSequences":[1,1],"physicalParents":[null,null],"diagnostics":[],"postCloseResolved":true,"restoreError":"Session event sequence must increase strictly: received 1 after 1."}
```

该结果把 A-DISPOSE-001 从抽象 close rejection 扩展到正式 writer 的 queue/close 可见性边界；它仍是注入 sink，不等同真实 filesystem write-after-ack 或进程崩溃。

## 2026-10-18 A-GATEWAY-001 Actual Gateway/WebSocket SIGKILL Recovery

`gatewayWsSigkillRecoveryMatrix()` launches two current-source child Gateways with the production `SessionRouter`, `InProcessGateway`, `FileRunRegistry`, and `GatewayServer`. The parent connects through `GatewayWsClient`/`RemoteGateway` and submits the original request through the real WebSocket dispatcher, so request material comes from Gateway's private serializer. The session itself is a deterministic fixture: it waits before any event in the accepted case, or emits `input_accepted` and then waits in the running case. SDK queries establish the persisted state before `SIGKILL`; the running case also waits for SDK delivery of the event. Immediate child exit/error listeners, a watchdog and awaited termination bound cleanup.

```text
A-GATEWAY-001 ws-sigkill-recovery-matrix [{"phase":"accepted","exit":{"code":null,"signal":"SIGKILL"},"liveTypes":[],"streamRejectedOnDisconnect":true,"observerStateBeforeRecovery":"accepted","recoveredState":"interrupted","lastSeq":0,"hasResult":false,"sequencedEvents":[],"duplicateTypes":[],"conflictCode":"conflict","restartExecutions":0},{"phase":"running","exit":{"code":null,"signal":"SIGKILL"},"liveTypes":["input_accepted"],"streamRejectedOnDisconnect":true,"observerStateBeforeRecovery":"running","recoveredState":"interrupted","lastSeq":1,"hasResult":false,"sequencedEvents":[{"seq":1,"type":"input_accepted"}],"duplicateTypes":["input_accepted"],"conflictCode":"conflict","restartExecutions":0}]
```

The killed Gateway's open SDK stream rejects on disconnect without receiving a synthesized terminal. An independent, already initialized observer Gateway continues to report accepted/running until a fresh registry/Gateway receiver initializes recovery; thereafter both receivers report interrupted. The fresh receiver runs in the parent process and serves a new loopback WebSocket endpoint, rather than claiming a full deployed process restart. `runGet` omits `ownerPid`/`requestMaterial`; `runReattach` returns the same interrupted record. `runEvents` returns the production `{seq,event}` envelopes, an empty page at the tail, and `{events:[],nextSeq:lastSeq,gap:true}` ahead of the tail. Exact duplicate submit replays only the empty/accepted prefix; changed request material returns conflict. Neither retry invokes the recovery session, and the interrupted record remains unchanged with no result.

The complete current-source reproducer exited 0 with this matrix included; output is retained at `/tmp/pilotdeck-a-ws-sigkill.log`. This strengthens the earlier handcrafted Gateway read projection with actual receiver, dispatcher, SDK stream and source child-process behavior. It does not cover real provider/tool effects, syscall-midwrite or power-loss recovery, owner-generation fencing, Linux/nsjail, browser, StaffDeck/SOP, or production deployment. All 26 issue rows remain open/conditional; A-GATEWAY-001 is not closed.

The exact main receipt suite was also run directly with `node --test --test-force-exit --import tsx tests/agent/runtime/commit-receipt.spec.ts`: **8 pass, 0 fail, 0 cancelled, 0 skipped**. This independently confirms the source receipt suite, without treating the previously selected `tests/agent/loop/commit-receipt.spec.ts` path as equivalent coverage. Syntax and whitespace checks passed for the A artifacts.

## 2026-10-18 A-GATEWAY-001 Native Host / Terminal Registry Acknowledgement Matrix

`gatewayTerminalRegistryAcknowledgementMatrix()` composes the production session factory, `AgentHandle`, `TurnRunner`, native project session storage, `SessionRouter`, `InProcessGateway`, WebSocket server and SDK receiver. A deterministic loop commits one assistant message through the host persistence Port and returns success. Only registry `turn_completed` append is faulted: `before-write` rejects before invoking native registry append; `after-write` awaits native registry append and then rejects, simulating lost acknowledgement. These are explicit adapter faults, not actual filesystem failures.

```text
A-GATEWAY-001 terminal-registry-acknowledgement-matrix [{"failure":"before-write","executions":1,"terminalAttempts":1,"liveTypes":["turn_started","error","input_accepted","assistant_text_delta"],"liveUnknownCount":1,"registryState":"running","hasRegistryResult":false,"durableTypes":["turn_started","input_accepted","assistant_text_delta"],"duplicateTypes":["turn_started","input_accepted","assistant_text_delta"],"nativeHostResult":"success","nativeHostResultCount":1,"freshRegistryState":"running","faultDisabledBeforeRetry":true},{"failure":"after-write","executions":1,"terminalAttempts":1,"liveTypes":["turn_started","input_accepted","assistant_text_delta","error"],"liveUnknownCount":1,"registryState":"completed","hasRegistryResult":true,"durableTypes":["turn_started","input_accepted","assistant_text_delta","turn_completed"],"duplicateTypes":["turn_started","input_accepted","assistant_text_delta","turn_completed"],"nativeHostResult":"success","nativeHostResultCount":1,"freshRegistryState":"completed","faultDisabledBeforeRetry":true}]
```

Both cases produce exactly one successful native `turn_result`, verified through a fresh storage restore with no diagnostics. Both live SDK streams contain exactly one `result_unknown` and no `turn_completed`. The before-write case leaves registry running without result, while the after-write case leaves completed with the successful terminal. SDK `runGet` and `runReattach` agree; `runEvents` and exact duplicate submit return the same stored events. The fault is disabled before retry, but neither host execution nor terminal append is retried: both counters remain one. This shows a missing terminal is not repaired from the successful native host transcript by duplicate submission. Conversely, the persisted terminal remains recoverable after acknowledgement loss. A fresh registry instance preserves each state while the process owner is still alive; this does not claim dead-owner recovery.

The before-write output also observed unknown arriving ahead of pending accepted/text frames. `enqueueGatewayEvent` starts registry appends asynchronously, and its catch publishes unknown immediately while earlier writes can still be pending. The final queue still drains them, and live ordinary frames exactly match the stored nonterminal prefix. The precise unknown position is scheduling-dependent and is not asserted as a fixed sequence. An unknown frame alone is therefore not proof that compatible event delivery has drained.

Validation:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs
node --test --test-force-exit --import tsx --test-name-pattern='Gateway keeps the committed host result when trailing delivery throws|Gateway exposes a durable registry failure as result_unknown|Gateway records a terminal registry event when admission rejects an accepted run' tests/gateway/run-registry.spec.ts
```

The complete source reproducer exited 0, with output at `/tmp/pilotdeck-a-terminal-ack.log`; the existing source Gateway subset passed **3/3**, with no cancelled/skipped cases. The trailing-delivery test uses a session fixture without `recordAgentStatusMessage`, so its expected successful assertions coexist with a logged status-method warning; this is distinct from the new probe's real session composition. Syntax/whitespace checks and the 26-row open/conditional issue validator passed. This evidence supplements A-GATEWAY-001 without closing it or adding an issue. Real disk failure, real provider/tool effects, owner-generation fencing, syscall crash windows, complete deployed restart, Linux/nsjail, browser and StaffDeck/SOP remain outside this matrix.

## 2026-10-18 A-RECORDER-001 Native Shell Side Effects / Result Recovery

`recorderNativeShellSideEffectMatrix()` composes the production Bash tool with its default shell provider, `ToolRegistry`, `PermissionRuntime`, `ToolRuntime`, `ConcurrentToolScheduler`, `createDurableToolPort`, `AgentSessionEventRecorder`, native project storage and `ToolExecution`. Two non-read-only Bash calls run sequentially, each appending its call ID to a temporary `effects.log`. No command runner is replaced. Immediately before delegate execution, the probe reads the native transcript and confirms both tool-call facts are already durable. The permission context explicitly uses bypass mode within the temporary workspace; this is not permission-prompt or sandbox acceptance.

The transcript adapter faults only the second `tool_result`: before-write rejects without appending, while after-write awaits the native append and then throws `CommitResultUnknownError`. The latter preserves `AGENT_LOOP_RESULT_UNKNOWN` through the event pump. This simulates acknowledgement loss at the recorder Port, not a syscall failure or stale writer sequence.

```text
A-RECORDER-001 native-shell-side-effect-matrix [{"failure":"before-write","delegateExecutions":1,"completedCallbacks":0,"durableCallsBeforeExecution":["shell-call-1","shell-call-2"],"firstErrorCode":null,"actualResultTypes":["success","success"],"effects":["shell-call-1","shell-call-2"],"savedResultsBeforeRecovery":["shell-call-1"],"reopenedSuffixError":"Durable turn shell-turn has not started.","liveSuffixErrorCode":null,"liveSuffixError":null,"finalStepCompleted":1,"finalResultCount":2,"diagnostics":[]},{"failure":"after-write","delegateExecutions":1,"completedCallbacks":0,"durableCallsBeforeExecution":["shell-call-1","shell-call-2"],"firstErrorCode":"AGENT_LOOP_RESULT_UNKNOWN","actualResultTypes":["success","success"],"effects":["shell-call-1","shell-call-2"],"savedResultsBeforeRecovery":["shell-call-1","shell-call-2"],"reopenedSuffixError":"Durable turn shell-turn has not started.","liveSuffixErrorCode":"tool_result_without_call","liveSuffixError":"Tool result shell-call-2 has no open call in step 1.","finalStepCompleted":0,"finalResultCount":2,"diagnostics":[]}]
```

Both shell commands actually succeed, and the file contains each call ID exactly once. Before-write failure leaves only the first result durable. With the fault disabled, the original live recorder can persist the second result from its retained actual outcome and complete the step without executing either command again. After-write acknowledgement loss leaves both results durable; trying that same suffix rejects `tool_result_without_call`, and no `step_completed` was appended. In both cases, a fresh storage restore returns no diagnostics, but a new recorder constructed with those restored entries rejects the suffix because its turn has not started. Recovery operations never call the scheduler, and the side-effect file is unchanged. This does not assert that whole-batch execution retry is safe or that production automatically retries it.

`createDurableToolPort:14-21` does not return delegate results until recorder persistence completes. If result persistence rejects, `ToolExecution:43-52` receives a rejected promise rather than the known actual results; its `onCompleted` callback count stays zero even though the delegate has captured two successes. `AgentLoop:393-396` connects that callback to `CommitLedger.recordResults`, making this a relevant X07/X08 joint acceptance edge. The probe does not run the entire AgentLoop or claim its final model-visible messages/compensation outcome. Terminal unknown propagation is exercised directly; generic-error conversion and the full compensation race still need end-to-end evidence.

Validation:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs
node --test --test-force-exit --import tsx tests/agent/session/durable-session-events.spec.ts tests/agent/loop/tool-batch-stages.spec.ts
```

The source reproducer exited 0 with log `/tmp/pilotdeck-a-shell-results.log`. The focused source suites passed **19/19**, with no failures, cancellations or skips. This adds actual local shell-process/file-effect evidence to A-RECORDER-001 while retaining injected persistence faults and explicit recovery calls. It does not establish real model-provider behavior, a remote tool backend, full Gateway/model-visible pairing, process-kill recovery, Linux/nsjail isolation or production deployment. All 26 issue rows remain open/conditional.

## 2026-10-18 A-RECORDER-001 Full AgentLoop / Shell Result Failure Matrix

`recorderFullLoopShellFailureMatrix()` extends the preceding Port-level probe through production `AgentLoop`, `createSidecarAgentTurnCapabilities`, durable model/tool decorators, `ToolExecution`, `TurnRunner`, the shared session recorder and native JSONL. The model Port is a deterministic two-response fixture: first it requests two Bash calls, then it returns text and stop. Bash uses the production default shell/ToolRuntime/scheduler and appends two distinct markers to a temporary file. A transcript-method adapter injects failure on the second internal `tool_result`, before native save or after native save has returned. The after-save variants differ only in the thrown error contract: `CommitResultUnknownError` (`AGENT_LOOP_RESULT_UNKNOWN`) versus `RESULT_UNKNOWN`.

All four cases execute the tool batch once, and both markers occur exactly once. Native storage restore has no diagnostics in every case. The following assertions summarize output label `A-RECORDER-001 full-loop-shell-failure-matrix`:

| Injected Case | Internal Durable Execution Results | Durable Model-Visible Results | Model Dispatches | Host Durable Result | Close-Pairs Unit |
| --- | --- | --- | --- | --- | --- |
| none | two successes | two successes | 2 | success/completed | skipped |
| before second result write, ordinary Error | first success only | two fabricated error results | 1 | error/model_error | skipped |
| after second result write, AGENT_LOOP_RESULT_UNKNOWN | two successes | two fabricated error results | 2 | success/completed | skipped |
| after second result write, RESULT_UNKNOWN | two successes | none | 1 | none; submit rejects RESULT_UNKNOWN | skipped |

The full current-source output is retained at `/tmp/pilotdeck-a-full-loop-shell.log`. In the `AGENT_LOOP_RESULT_UNKNOWN` case, both fabricated `isError:true` tool blocks contain the injected unknown diagnostic, are saved as model-visible tool-result messages, and appear in the second provider request captured by the fixture. The same transcript retains the two successful internal execution results. The next model response completes and the host saves success; no unknown escapes the submission. The `RESULT_UNKNOWN` control instead rejects and emits no host terminal or model-visible tool-result messages. The no-fault control delivers the actual successful blocks to the second request.

In the before-write case, `executeToolBatch` similarly fabricates error results for both successful shell effects and persists those model-visible messages. The second model admission begins but the durable model decorator cannot close the first step with its unresolved second call, so the fixture is dispatched only once. The host finally saves error/model_error and a failed step. This is distinct from retrying the tool; the actual side effects remain single executions in every case.

The source chain explains the mismatch. `createDurableToolPort:14-21` executes first and awaits recorder result persistence before returning results. That rejection reaches `ToolExecution`, where known actual outcomes have not been assigned. `executeToolBatch:53-62` propagates only `isTerminalToolError`; `agentLoopStatus:423-432` recognizes `RESULT_UNKNOWN` or `terminal=true`, not `AGENT_LOOP_RESULT_UNKNOWN`. It therefore converts the recorder unknown to `createMissingToolResult` for every call. `commitToolBatch:105-110` then emits/persists those errors through the ordinary pairing path. The outer AgentLoop/TurnRunner unknown guards cannot preserve an error already consumed by the tool-stage catch. Close-pairs lifecycle observations are asserted as `["skipped"]`, with no compensating result writes beyond the two attempted internal saves.

Validation:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs
node --test --test-force-exit --import tsx tests/agent/loop/tool-batch-stages.spec.ts tests/agent/loop/recovery-contract.spec.ts
```

The complete reproducer exited 0 with all four cases asserted. The focused source suites passed **45/45**, with no failures, cancellations or skips. `tool-batch-stages.spec.ts` checks terminal `RESULT_UNKNOWN`; the existing recovery case at `recovery-contract.spec.ts:263-271` fails the later model-visible `onDurableMessage` callback. Neither covers the earlier recorder-internal `AGENT_LOOP_RESULT_UNKNOWN` path. Their passes do not contradict or close this finding.

This strengthens the existing A-RECORDER-001 X07/X08 evidence without adding an issue or changing its conditional status. The demonstrated condition is a result-save failure injected at the recorder method after an actual local shell effect; it does not claim an observed physical disk failure. This turn covers full-loop model-visible pairing and host finalization for this composition; production factory/sidecar/Gateway transport, real model provider, remote tool backend, crash recovery, Linux/nsjail and deployment remain separate gates. No automatic duplicate tool execution was observed. Required joint re-verification includes preserving both unknown codes before fabrication, preserving actual executed outcomes across result-save errors, suffix/step recovery, and confirming that uncertain save cannot be replaced by fabricated execution failure plus a success terminal.

## 2026-10-18 A-RECORDER-001 Formal Factory / Source Stdio / SDK Gateway Matrix

`recorderFactoryStdioGatewayMatrix()` (`reproduce.mjs:1723`) extends the preceding hand-assembled loop through `createAgentSessionWithStorage`, production ToolRegistry/Bash, native project storage, `SessionRouter`, `InProcessGateway`, `FileRunRegistry`, `GatewayServer`, and `RemoteGateway` over a real loopback WebSocket. The normal/no-fault, before-write, and after-write cases omit `agentLoopFactory`, using the formal default source stdio child. The observed after-write case explicitly selects the same stdio profile and adds a transparent connection wrapper that captures outgoing failed ModuleResponses without changing their content. There is no `__agentLoopFactory` bypass. The model Port remains a deterministic two-response fixture; only Bash uses the actual default shell and file effects.

The transcript adapter faults the second internal `tool_result`: ordinary Error before native save, or `CommitResultUnknownError` after native save resolves. Each case attempts two result writes, and each of the two marker-appending Bash commands runs exactly once. Fresh native restore returns no diagnostics. The complete source output is retained at `/tmp/pilotdeck-a-factory-stdio.log`, label `A-RECORDER-001 factory-stdio-gateway-matrix`:

| Case | Internal Durable Results | Model-Visible Results | Model Calls | Native Host / Operation Terminal | SDK Terminal / Registry |
| --- | --- | --- | --- | --- | --- |
| none | two successes | two successes | 2 | success / completed | completed / completed |
| before-write Error | first success | two errors | 1 | error / failed | model_error / completed |
| after-write AGENT_LOOP_RESULT_UNKNOWN | two successes | two errors | 2 | success / completed | completed / completed |
| after-write with transparent stdio observation | two successes | two errors | 2 | success / completed | completed / completed |

No case emits SDK `result_unknown`; `registryResultCode` is null in all four. In the after-write cases the second model request contains both projected tool-result blocks, whose persisted form has `isError:true`, while the internal execution facts remain success. Exact duplicate SDK submission equals the persisted `runEvents` replay and adds no marker or result write. The before-write case cannot make a second model dispatch because its unresolved tool call prevents the next durable model admission. Its SDK finishReason=model_error coexists with registry state=completed; that registry classification must not be interpreted as a successful native host result.

The observed failed host response is:

```json
{"code":"AGENT_LOOP_RESULT_UNKNOWN","outcome":null,"final":null,"error":"Commit factory-result-2 is unknown or unconfirmed"}
```

Here null denotes an absent wire field, as normalized by the probe. Source ownership and consumption explain the loss:

1. `AgentSessionRuntimeBundle.ts:182-247` selects the tool Port, wraps it in `createDurableToolPort`, and exposes that durable Port to sidecar modules. The native result-save uncertainty originates on the host after both shell effects.
2. `agentLoopSidecarClient.ts:1101-1113` catches the host module handler rejection. `moduleResponse:1247-1277` preserves the error code/message in `ok:false`, but emits neither unknown outcome nor final status.
3. `agentLoopSidecarServer.ts:494-524` receives the response. `isExplicitResultUnknownResponse:785-789` requires both outcome=result_unknown and code=RESULT_UNKNOWN; `isExplicitTerminalFailureResponse:791-792` requires final=true and outcome=failed. Neither matches this response.
4. `hostToolPort.ts:184-226` receives an ordinary failed batch response. `isResultUnknownCapabilityResponse:313-315` only checks outcome=result_unknown; absent that, it returns `moduleFailureResult` for each call. The thrown-error normalizer at `317-325` recognizes both unknown codes, but this failed-response path never reaches it.

This is a distinct consumption point from the direct-loop `isTerminalToolError` omission documented above. Fixing only that loop classifier would not recover unknown semantics already converted into results by the formal transport/consumer. Joint X07/X08/X11 verification must preserve uncertainty across the host response, child module dispatcher, capability consumer, operation ledger and SDK terminal, while retaining actual executed outcomes and allowing suffix/step recovery without repeated effects.

Validation:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs
node --test --test-force-exit --import tsx --test-name-pattern='host capability consumer fails closed when a side effect result is unknown|host capability consumer delegates an advertised batch to the host once|host capability consumer rejects reordered batch results|production sidecar keeps the host file checkpoint when tool-result durability fails|sidecar factory preserves unknown without publishing a definite terminal' tests/agent/modules/capability-tool-port.spec.ts tests/agent/modules/sidecar-client.spec.ts
```

The complete source reproducer exited 0; the focused existing source subset passed **5/5**, with no failures, cancellations or skips. The capability unknown fixture explicitly supplies final/outcome/code, the sidecar unknown fixture supplies an explicit terminal envelope, and the checkpoint test fails the later `recordDurableMessage` projection. They do not cover a host recorder rejection serialized by `moduleResponse`, so their passes do not contradict this finding. Earlier guessed `host-capability-tool-port.spec.ts` / `host-tool-port.spec.ts` paths did not exist and provided no coverage; the command above uses the actual capability suite.

This follow-up resolves the earlier local factory/stdio/Gateway composition gap for this injected recorder condition. It establishes current-source child-process, actual shell/file and loopback SDK behavior with a deterministic model; it does not establish a real provider, remote backend, physical disk failure, kill during append, Linux/nsjail, browser, StaffDeck/SOP or production deployment. All 26 issues remain open/conditional, A-RECORDER-001 retains its conditional status, and the overall goal remains active.

## 2026-10-18 A-RECORDER-001 Response Envelope Causal Controls / Native Ledger Recovery

The same `recorderFactoryStdioGatewayMatrix()` now has seven cases. The original four remain unchanged in purpose; three new after-write controls distinguish error-code normalization from response-outcome preservation. The code-only case throws an Error with `code=RESULT_UNKNOWN` at the same second-result save boundary. The outcome-only and canonical cases still throw the original `CommitResultUnknownError`, then explicitly modify only the probe's outgoing failed stdio response. Original and forwarded fields are captured separately. These two modified envelopes are causal controls, not current production behavior or an implemented fix.

| New Case | Original Host Response | Probe-Forwarded Response | Model Calls / Visible Results | Native Host / Operation / Fresh Ledger | SDK / Registry |
| --- | --- | --- | --- | --- | --- |
| after-write-result-code | RESULT_UNKNOWN; outcome/final absent | unchanged | 2 / two errors | success / completed / terminal | completed / completed |
| after-write-outcome | AGENT_LOOP_RESULT_UNKNOWN; outcome/final absent | same code; outcome=result_unknown; final absent | 1 / none | no host result / result_unknown / result_unknown | result_unknown / interrupted |
| after-write-canonical | AGENT_LOOP_RESULT_UNKNOWN; outcome/final absent | RESULT_UNKNOWN; outcome=result_unknown; final=true | 1 / none | no host result / result_unknown / result_unknown | result_unknown / interrupted |

Each case still produces exactly two actual Bash markers, two attempted result saves and two successful internal durable execution results, with no fresh-restore diagnostics. Both fail-closed controls save an operation terminal with code=RESULT_UNKNOWN. They emit no SDK `turn_completed`, make no second model dispatch, and persist no model-visible tool-result messages. The ordinary code-only case retains the earlier divergence and restores a known terminal, demonstrating that changing only the serialized error code does not repair the formal response path.

Every case additionally checks `RemoteGateway.runReattach()` equals `runGet()`. Exact duplicate SDK submit equals stored `runEvents`; counters and marker contents remain unchanged after replay. A new `SessionAgentLoopOperationLedger` is constructed from fresh native restored entries and queried using the persisted operation-start identity. It recovers unknown in the two response controls and a known terminal in the other five. This is native reload/ledger reconstruction without re-executing the sidecar, not a claim of crash recovery or automatic safe execution retry.

The two controls exercise different source guards. In outcome-only, server `isExplicitResultUnknownResponse:785-789` does not match the retained AGENT_LOOP_RESULT_UNKNOWN code, but the capability consumer `isResultUnknownCapabilityResponse:313-315` does match outcome; `resultUnknownCapabilityError` normalizes to RESULT_UNKNOWN and the tool stage propagates it. In canonical, the server guard itself throws before returning the failed response. Server `execute:397-400` sends an unknown final for that error; client `reconcileResultUnknown:1002-1013` and `reconcileUnknownTerminal:1038-1054` persist it and reject absent a known resolution. `SessionAgentLoopOperationLedger.resultUnknown:132-157` stores uncertainty, while `recover:41-49` reconstructs it from the native log. Gateway `InProcessGateway:1666-1696` projects the escaping host unknown to SDK `result_unknown`, and `RunRegistry:253-258` classifies that error as interrupted. Successful tool facts alone do not authorize a known operation or turn terminal.

Validation: the complete current-source `reproduce.mjs` exited **0** with all seven cases and fresh ledger/reattach assertions. Existing source ledger cases were selected with:

```sh
node --test --test-force-exit --import tsx --test-name-pattern='session operation ledger fails closed until a resolving sidecar attempt has a durable terminal|session operation ledger restores from the session JSONL backend' tests/agent/modules/session-operation-ledger.spec.ts
```

Result: **2 pass, 0 fail, 0 cancelled, 0 skipped**. They confirm the ledger's unknown/resolution and native backend behavior; the new formal response controls supply the cross-layer evidence absent from those isolated tests. No production or test source was edited. This is current-source child/shell/socket behavior with deterministic model responses and injected recorder/envelope conditions. Real provider/backend, physical disk failure, append-time kill, Linux/nsjail, browser, SOP and deployment remain unverified. A-RECORDER-001 and all 26 issue statuses remain open/conditional; the goal stays active.

## 2026-10-18 Source Stdio Child SIGKILL After Durable Tool Results

`recorderFactoryStdioGatewayMatrix()` adds `child-kill-after-results` as its eighth case. It uses the formal current-source stdio factory and the same production Bash/native storage/Gateway/SDK composition. Unlike the recorder fault cases, all transcript methods complete normally. The audit wrapper observes the successful host batch ModuleResponse containing two successful tool results, then sends a real SIGKILL to the child before forwarding that response. It accesses the production connection's runtime `child` property only from A's JavaScript probe, attaches exit/error listeners before execution and awaits observed exit with a five-second bound. No production/test source or exit diagnostic is replaced.

Observed and now asserted output:

```json
{"failure":"child-kill-after-results","childExit":{"code":null,"signal":"SIGKILL"},"modelAttempts":1,"resultWrites":2,"effects":["factory-call-1","factory-call-2"],"executionResults":[{"id":"factory-call-1","type":"success"},{"id":"factory-call-2","type":"success"}],"completedSteps":1,"visibleResults":[],"hostResults":["error"],"operationTerminals":[{"outcome":"result_unknown","code":"TRANSPORT_INTERRUPTED"}],"restoredOperationState":"result_unknown","live":[{"type":"error","code":"agent_invalid_state"},{"type":"turn_completed","finishReason":"model_error"}],"registryState":"completed","registryResultCode":null}
```

The successful response is captured as two success results; no failed ModuleResponse is generated. The native unknown diagnostic contains `Sidecar exited from signal SIGKILL before execute reached a terminal event`. A fresh native restore has no diagnostics and a new operation ledger recovers unknown. SDK reattach equals query; exact duplicate submission equals runEvents replay and neither runs Bash nor writes another result. The host error terminal and registry completed classification therefore coexist with a durable unresolved operation. This is a definite host error/completion, not a claimed host success. A known child exit does not itself prove a known whole-operation outcome after actual external effects.

The source chain differs from both the recorder classifier and response-envelope losses:

1. `stdioAgentLoopSidecarConnection.ts:99-119` exhausts stdout and awaits the observed exit, then throws an ordinary Error containing the SIGKILL diagnostic.
2. `agentLoopSidecarClient.ts:713-718` calls `reconcileTransportInterruption`, which records TRANSPORT_INTERRUPTED through `reconcileUnknownTerminal:1038-1046`. The native ledger has no known resolution, so reconciliation throws `AgentLoopResultUnknownError`.
3. The nested `catch` at `727-734` swallows that error and only emits an observation. Line 736 rethrows the original ordinary transport Error. The earlier unknown guard at `706-711` cannot see the unknown created inside this later catch.
4. `TurnRunner.ts:584-607` sees the ordinary Error, whose lack of an unknown code fails `isUnknownExecutionResult:924-926`. `normalizeAgentError` maps it to agent_invalid_state (`agent/protocol/errors.ts:43-52`); the host produces an error result and completes normal finalization. SDK projection emits model_error and FileRunRegistry stores the completed terminal.

Initial expectation was SDK interrupted/unknown, and the first two new runs failed at the explicit registry assertion (`actual=completed`, `expected=interrupted`). The second run captured the full divergent state above. After inspecting this source path, assertions were changed to preserve and reproduce the observed defect, including unknown operation versus host error and SDK model_error; this is an audit reproducer, not a relaxed production acceptance test. The subsequent complete source reproducer exited **0** with all eight cases. No new issue row or status upgrade is inferred; this is separately identified M01/M04/X07/X08/X11 evidence attached to the existing submission-side case.

Existing source controls were run with:

```sh
node --test --test-force-exit --import tsx --test-name-pattern='sidecar factory preserves unknown without publishing a definite terminal|stdio sidecar connection reports malformed stdout and exit diagnostics' tests/agent/modules/sidecar-client.spec.ts
```

Both passed (**2/2**, zero fail/cancel/skip). The first supplies an explicit unknown final; the second checks raw malformed-output and exit-code diagnostics without an accepted session/tool/Gateway chain. Neither verifies that a real accepted-stream interruption preserves the unknown raised during reconciliation. Joint acceptance must retain original exit diagnostics while propagating authoritative uncertainty to TurnRunner and SDK, and must reconcile host/operation/registry facts without repeating actual effects. This covers a controlled child kill after confirmed native saves, not kill during append, physical disk failure, power loss, host/Gateway kill, real provider/backend, Linux/nsjail, browser, SOP or deployment. All 26 issue statuses remain open/conditional and the goal remains active.

## 2026-10-18 Native Resume After Source Child Kill / New SDK Run

The eighth matrix case now closes the original SDK client/server, Gateway/router and native storage, then creates a fresh native storage instance and new loopback Gateway endpoint backed by the same FileRunRegistry file. Its session factory calls the production `resumeAgentSession` and default source stdio deployment, without the prior kill wrapper. The model is still deterministic; its stream would request the same Bash commands under fresh call IDs if reached. No stored entry is modified or repaired by the probe.

First, exact duplicate submission of the original run through the new SDK endpoint equals runEvents replay and does not invoke the new session factory. Then the same message under a new runId enters formal native resume/admission. Captured state is asserted as:

```json
{"resumedPrepares":1,"resumedModels":0,"diagnostics":[],"restoredToolBlocks":[{"type":"tool_call","id":"factory-call-1"},{"type":"tool_call","id":"factory-call-2"}],"preparedToolBlocks":[{"type":"tool_call","id":"factory-call-1"},{"type":"tool_call","id":"factory-call-2"}],"newRunState":"completed","oldRunState":"completed","effects":["factory-call-1","factory-call-2"],"results":["error","error"],"operations":[{"outcome":"result_unknown","code":"TRANSPORT_INTERRUPTED"},{"outcome":"failed"}]}
```

The new SDK run emits agent_model_error with `AgentLoop plugin pilotdeck.auto-compact failed at requestRouted: Context contains unpaired tool calls`, followed by turn_completed/model_error. The exact same diagnostic is persisted in the second host error result. Both successful original internal tool results remain in the native log, but no model-visible result was committed before the child kill. Restored session snapshot and the captured prepared request therefore contain the two original calls without results. The new model's prepare executes once; its stream never executes, and the actual effects file remains exactly the original two markers. Subsequent native restore also has no diagnostics.

Function ownership: `resumeAgentSession.ts:67-105` restores storage, replays entries and constructs the session with restoredEntries, initialState and replay events. `AgentSessionRuntimeBundle.ts:137-148` reconstructs recorder and operation ledger. Conversation projection `AgentTranscriptProjections.ts:88-102` consumes model-visible message entries and context snapshots; internal execution result facts are not automatically converted to conversation result messages by this switch. A new operation identity does not recover the old operation through client `agentLoopSidecarClient.ts:610-629`; the same-ID unknown guard is not a session-wide admission fence. The new request is accepted and prepared, then plugin message validation via `LoopPluginRuntime.assertPaired:374-376` invokes `ContextStore.validateCompletedToolProjection:177-184`, which rejects the pending old calls. This blocks continuation before model streaming, rather than proving that uncertain side effects have been reconciled.

Validation: complete source reproducer exited **0** with native resume, prepared-history, old-run replay and no-extra-effects assertions. Existing source controls:

```sh
node --test --test-force-exit --import tsx --test-name-pattern='resume fails closed for an unresolved sidecar operation without re-executing it|resume fails closed for an incomplete sidecar operation without re-executing it' tests/session/agent-publication-rollback.spec.ts
```

Both passed (**2/2**, zero fail/cancel/skip). These fixtures explicitly reuse the old operation identity and expect a host error terminal with zero execute calls; they do not cover new-run continuation after actual tool results and a child kill. The new probe neither observes duplicate Bash execution nor establishes that new-run retry is safe: it demonstrates a history-pairing recovery blocker while old unknown and known host/registry facts remain divergent. Joint X07/X08/X11 acceptance must reconcile actual internal outcomes into complete model-visible history and maintain uncertainty until an authoritative operation resolution exists. All 26 issues remain open/conditional; physical storage crash windows, real provider/backend, Linux/nsjail, browser, SOP and deployment remain unverified.

## 2026-10-18 M18/X14 Formal Factory / Actual Bash / Artifact SDK History

`artifactFactoryShellGatewayMatrix()` composes production `createAgentSessionWithStorage`, default current-source stdio child, Bash/default shell/ToolRuntime, host FileArtifactCollector, native project session storage, FileRunRegistry, GatewayServer and RemoteGateway over loopback WebSocket. A deterministic model requests one Bash append to report.txt, then stops on its second response. The actual report contains exactly `actual artifact report\n` after first submission and duplicate replay. Artifacts are collected from workspace diff; there is no synthetic tool-result or manually mapped event.

Three cases wrap only `recordFileArtifacts`: no failure, ordinary Error before invoking native save, and CommitResultUnknownError after native save resolves. Other native writes, host execution and network delivery remain production implementations. SDK `readSessionMessages` dispatches to the native `readWebSessionMessages` with the selected project/catalog, exercising the actual receiver/read-side path.

| Case | Artifact Save Attempts | SDK Live / Registry Replay | Fresh Native / SDK History | Host / SDK / Registry | Unknown Diagnostic |
| --- | --- | --- | --- | --- | --- |
| none | 1 | 1 / 1 | 1 / 1 | success / completed / completed | none |
| before-write | 1 | 1 / 1 | 0 / 0 | success / completed / completed | none |
| after-write unknown | 1 | 1 / 1 | 1 / 1 | success / completed / completed | none |

All live artifacts have `{path:"report.txt",source:"workspace_diff",status:"complete",size:23}`. The same metadata is asserted in native SDK history whenever the artifact was saved. Live and replay artifact events precede turn_completed; in the two saved cases native file_artifacts precedes turn_result. Fresh native restore returns no diagnostics in every case. SDK reattach equals runGet; duplicate submit equals persisted runEvents and adds neither a model call, save attempt nor another file line. The two model dispatches and single artifact save are asserted after replay.

The before-write case proves two durable stores can disagree: the Gateway run event log contains a replayable artifact even though the native session transcript never saved it. Therefore successful registry replay is not confirmation of session artifact durability. In the after-write case a saved artifact is recoverable, but its unknown confirmation is swallowed and produces the same visible success as the other cases. The probe does not claim a physical disk fault or repeatable filesystem acknowledgement loss.

Source ownership: `FileArtifactCollector.observeToolResult:164-175` marks Bash as a possible mutation; `finish:177-228` scans/materializes the workspace diff. `TurnRunner.finishArtifacts:361-378` catches both collection and `recordFileArtifacts` rejection and returns artifacts regardless. `runExecution:572-575` emits the returned artifacts before host finalization. Native `JsonlTranscriptWriter.recordFileArtifacts:138-144` appends the durable artifact event only when invoked successfully. Gateway `GatewayAgentEventProjector:211-212` forwards the live event without confirming a transcript receipt; its run registry can consequently retain that event independently. Native history `readSessionMessages:130,1107-1135` injects only projected saved artifact entries. This extends A-ARTIFACT-001 through M18→M04/X14→Gateway X11 with real local tool and SDK boundaries while keeping fault injection explicit.

Validation: the complete current-source reproducer exited **0** with the three-case matrix, ordering, SDK read/history, reattach and duplicate assertions. Existing focused source command:

```sh
node --test --test-force-exit --import tsx --test-name-pattern='TurnRunner emits and persists file artifacts before completing the turn|history replay restores structured agent file artifacts' tests/session/turn-file-artifacts.spec.ts tests/web/file-artifact-history.spec.ts
```

Result **2/2**, zero fail/cancel/skip. The TurnRunner case uses a synthetic loop and successful InMemory writer, while the history case starts from saved structured artifact entries. They support normal ordering/projection but do not cover a real Bash/default stdio session with artifact save failure. The new matrix supplies that missing local composition evidence. No production/tests were edited; A-ARTIFACT-001 remains conditional and all 26 issue statuses are unchanged. Real provider/backend, disk/syscall/power-loss failure, Linux/nsjail, browser, SOP and deployment acceptance remain pending.

## 2026-10-18 X09 Formal Factory / Source Stdio / SDK Steer Matrix

`steerFactoryStdioGatewayMatrix()` uses production session factory, source stdio connection/child, native JSONL, FileRunRegistry and GatewayServer/RemoteGateway sockets. Its transparent connection wrapper observes failed host ModuleResponses without modifying them. During the first deterministic model stream, the SDK submits steer-1 and steer-2 through `steerTurn`; both return accepted=true. Only the second `recordDurableMessage` is faulted: none, ordinary Error before native save, or CommitResultUnknownError after native save resolves. No production/tests are edited. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`.

| Case | Model Streams | Applied / Unapplied IDs | Durable / SDK History IDs | Live Snapshot / Conversation Replay IDs | Host Result / Operation / Registry |
| --- | --- | --- | --- | --- | --- |
| none | 2 | 1,2 / none | 1,2 / 1,2 | 1,2 / 1,2 | success / completed / completed |
| second save before-write | 1 | 1 / 2 | 1 / 1 | 1 / 1 | error / unknown TRANSPORT_INTERRUPTED / completed |
| second save after-write unknown | 1 | 1 / none | 1,2 / 1,2 | none / none | no turn_result / unknown AGENT_LOOP_RESULT_UNKNOWN / interrupted |

IDs in the table abbreviate steer-1/steer-2. Every delivered applied message is compared with its already persisted commit entry, including timeline metadata. The normal second model request contains both steers; neither failure dispatches a second model stream. All cases attempt exactly two steer saves. Duplicate submit equals runEvents, preserves applied/unapplied event lists, and adds neither model streams nor save attempts; reattach equals runGet. A fresh native reader reconstructs the operation ledger and confirms terminal versus unknown state/code. Storage restore diagnostics are empty in all three cases; this is distinct from conversation projection diagnostics below.

Normal source ownership: `InProcessGateway.steerTurn:1800-1824` checks the active run and constructs canonical user guidance with queueItemId; `AgentSession.steer:299-312` enqueues through the native mutation recorder. `SteerMailbox:35-71,107-125` saves insert/claim and owns pending/claimed state. `TurnRunner:384-388` binds commitTranscript to native message save and memory append. `SteerLifecycle:14-27` persists before producing committedSteer. Host `sidecarDefaultModuleDispatcher:309-315` delegates to `HostSteerCommit.persist:20-43`; `agentLoopSidecarClient:401-412` calls confirm before forwarding applied. `HostSteerCommit.confirm:48-57` authorizes, invokes delivery's ack/project callback, then marks applied. The prior injected projection-after-ack reproduction remains separate: this new matrix does not make the default messages.push callback throw.

Before-write failure: failed ModuleResponse is `{code:"HOST_MODULE_FAILED",outcome:null,final:null}`. `hostTurnCallbacks:31-47` throws its code/message; `SteerLifecycle` propagates the rejection. The source server publishes failed final with only payload.error (`agentLoopSidecarServer:402-419`), while client `readFinalTerminal/readTerminal:1347-1380` expects result and messages, throwing `Sidecar terminal payload does not contain an AgentLoop result. steer factory second save before-write`. Client `681-687` has not yet marked that final observed. Its `713-736` transport-reconciliation catch records TRANSPORT_INTERRUPTED/unknown and then rethrows the original malformed-terminal Error. TurnRunner `584-607` saves an ordinary host error; SDK emits agent_invalid_state and turn_completed/model_error, registry completed, but fresh native operation recovery is unknown. Mailbox close successfully saves discard:steer-2 and emits unapplied before host completion. This extends the already recorded transport reconciliation conflict to a valid failed module final without killing a process; it is not evidence of an actual socket disconnect.

After-write uncertainty follows a different path. The failed ModuleResponse still lacks outcome/final, but `hostTurnCallbacks:41-46` preserves AGENT_LOOP_RESULT_UNKNOWN on the thrown error. Server `isResultUnknownExecutionError:763-765` recognizes it and `397-400,462-483` emits unknown final; client preserves that explicit unknown and SDK/registry become unknown/interrupted. Unlike the tool-capability path, this turn callback consumes the code directly. It would be incorrect to infer that every code-only module response is consumed as an ordinary tool failure.

However, native `SessionDomainValidation:98-110` already deletes a claimed inbox item when its durable message is saved. The injected post-save rejection leaves steer-2 claimed in the live mailbox, so `SteerMailbox.close:128-147` tries discard for an item the domain state has removed. Validation `493-495` rejects it as invalid_inbox_mutation. Both cleanup attempts warn `[host-turn:steer-close]`; no discard or unapplied fact is persisted or delivered. This differs from ack-before-projection loss: steer-2 is never acknowledged by delivery, and its native save succeeded before uncertainty. The snapshot and cold conversation replay omit both steer messages because `AgentTranscriptProjections:168-178` skips durable messages for a turn without turn_result; the cold projection returns three incomplete-turn warnings (assistant plus two steers). SDK readSessionMessages still shows both saved steers. Native storage accepting the log with diagnostics=[] therefore does not attest that model continuation can see the same history or that delivery was confirmed.

The initial full run failed before model dispatch because the new probe omitted the permissionContext required by this composition (acknowledgements=[]). After supplying the established fixture configuration, the focused matrix completed, then exact outcome/ledger/projection assertions were added and the focused rerun exited **0**. This setup failure is not an A finding. Reproduce only this matrix with:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --steer-factory-only
```

Existing source controls:

```sh
node --test --test-force-exit --import tsx --test-name-pattern='production sidecar commits live steer before acknowledgement' tests/agent/modules/sidecar-client.spec.ts
```

Both passed (**2/2**, zero fail/cancel/skip). They use loopback transport and an InMemory writer, asserting normal/partial applied ordering and ordinary host failure; they do not exercise the source child failed-final payload, native domain deletion after a confirmed save, SDK history divergence or fresh operation ledger. The complete current-source reproducer subsequently exited **0** with the new matrix and existing assertions. Joint X09/M04/X11 acceptance must reconcile mailbox claim/ack/discard with the native durable fact, preserve authoritative unknown through failed-final handling, and distinguish saved history from confirmed application and resumable conversation. This supplements existing A-STEER-001 and transport/recovery evidence without adding/closing issue rows; all 26 remain open/conditional. Model/provider is deterministic and persistence faults are injected; physical disk failure, real provider/backend, Linux/nsjail, browser, StaffDeck/SOP and deployment remain unverified.

## 2026-10-18 X09 Native Resume / Actual Bash / Duplicate SDK Runs

The three-case steer matrix now closes the original client/server, Gateway/router, reader and storage, then constructs a new native storage and Gateway SDK endpoint using the same registry file. The new session factory calls production `resumeAgentSession`; it uses default source stdio without the original response observer or faulted writer. No transcript entry is repaired or rewritten. Old-run duplicate submission is asserted equal to runEvents and must not construct a resumed session. A new runId then requests actual production Bash/default shell to append `continued after steer\n` to resume-effects.txt; its second deterministic model response stops. Duplicate submission of this new run equals runEvents, reattach equals runGet, model streams remain exactly two, and the file contains exactly one line.

| Original Case | Initial / First New Model Request / Final Steer IDs | Resume Diagnostics | Old Operation After New Success | Old / New Registry | Actual New Bash Effects |
| --- | --- | --- | --- | --- | --- |
| none | 1,2 / 1,2 / 1,2 | none | terminal completed | completed / completed | one |
| before-write | 1 / 1 / 1 | none | unknown TRANSPORT_INTERRUPTED | completed / completed | one |
| after-write unknown | none / none / none | three incomplete-turn warnings | unknown AGENT_LOOP_RESULT_UNKNOWN | interrupted / completed | one |

All fresh storage restores report diagnostics=[]; resume diagnostics include conversation warnings and are recorded separately. In the after-write case, the first new model request's text is exactly `["draft","continue after steer"]`. Both originally saved guidance messages remain in native JSONL and SDK history but neither reaches the actual continuation. The new success does not create a missing old turn_result or resolve the old operation; fresh operation-ledger reconstruction still recovers the original unknown code. No new inbox mutation is saved, original steer save attempts stay two, and no duplicate guidance is generated. Internal native tool_result for resumed-steer-bash is success. Normal and before-write controls retain the expected completed-turn guidance in model history.

Source ownership: `resumeAgentSession:67-105` loads storage, replays history and supplies initialState/restoredEntries to factory; `116-122` returns replay diagnostics without rejecting warnings. `TranscriptReplay:12-13` delegates to conversation projection. `AgentTranscriptProjections:168-178` skips durable messages from the old incomplete turn. `AgentSession.snapshotFromProjection:363-391` uses that same conversation result for resumed context. `AgentSessionRuntimeBundle:137-148` creates recorder/ledger from restored entries, but client `agentLoopSidecarClient:610-629` only checks recovery of its current operation identity. A new operation therefore proceeds while an old unknown remains. This is not the previous child-kill recovery block: that history contained dangling visible tool calls, whereas this history passes pair validation and executes a real new side effect while omitting saved guidance. A successful new turn is not authoritative reconciliation of the old unknown.

The first exploratory resume used a single text response and established the omitted model context. It was then extended with real Bash and exact outcome assertions. Focused matrix passed before the alias extension. Existing source controls:

```sh
node --test --test-force-exit --import tsx --test-name-pattern='resume fails closed for an unresolved sidecar operation without re-executing it|resume fails closed for an incomplete sidecar operation without re-executing it' tests/session/agent-publication-rollback.spec.ts
```

Result **2/2**, zero fail/cancel/skip. Those tests reuse the unresolved operation identity and assert no execute; this new run uses a new identity and demonstrates actual continuation. Joint X09/M01/M04/X11 acceptance must explicitly define continuation admission while old guidance or operations are unresolved, recover confirmed applied guidance, and preserve uncertainty rather than infer resolution from a later successful run. Existing issues remain open/conditional.

## 2026-10-18 Native Scope Collision / SDK Admission / Foreign History And Bash

After closing the after-write resumed resources, the probe opens `web:steer/factory-after-write` instead of `web:steer-factory-after-write` against the same native project. It asserts identical transcriptPath. This is a fresh Gateway/SDK endpoint and formal resume, using an ordinary native writer and source stdio. Only the requested alias and run IDs change; no provider fixture or file is edited to manufacture foreign history.

First the alias submits runId=steer-resumed-run, already completed under the original logical session. RunRegistry has a separate logical key and accepts it, but native domain rejects `Turn steer-resumed-run has already started.` SDK returns gateway_submit_failed and alias registry state=failed; modelStreams=0. Exact duplicate of this failed alias run only replays. Next a fresh alias runId=steer-alias-fresh succeeds, makes two model streams and executes actual Bash once, appending `alias continuation\n` to alias-effects.txt. Duplicate fresh alias submit equals runEvents and does not repeat the effect. The original resume-effects.txt also remains a single line.

Asserted alias state:

```json
{"samePath":true,"aliasModels":2,"sameRunState":"failed","freshRunState":"completed","originalOldRunState":"interrupted","originalResumeState":"completed","requestText":["draft","continue after steer","continued after steer","alias fresh run"],"requestSteers":[],"historySteers":["steer-1","steer-2"],"durableSessionIds":["web:steer-factory-after-write","web:steer/factory-after-write"],"foreignOperationRecovery":null,"foreignParentLinked":true,"effects":"alias continuation\n","diagnostics":[]}
```

The alias model receives the original session's accepted inputs and completed continuation assistant output. Its request still excludes the two saved unknown-turn steers, while alias SDK history exposes them. The first alias native entry links to the last original-session entry as parent. A single native transcript now contains both logical sessionIds, the original unknown terminal, original continuation completed terminal, and alias completed terminal; storage accepts replay without diagnostics. Fresh alias ledger recovery under the alias identity returns no record for the original operation, consistent with its session filter. This is a scope mismatch between native file, domain state, conversation and operation state; no cross-project behavior is inferred from this same-project alias probe.

Source chain: `sanitizeSessionIdForPath:239-245` maps slash to dash, and `agentSessionStoragePaths:404-416` derives one transcript path from that non-injective mapping. `SessionDomainValidation:115-118` checks prior turns by turnId and rejects reuse across the mixed file. `RunRegistry.key:69-70` uses projectKey/sessionKey/runId and keeps the two logical run records distinct. `SessionAgentLoopOperationLedger.restore:193-195` filters by sessionId, while conversation projection `89-105,147-178` does not validate the requested session identity. Formal resume `createAgentSessionStateFromReplay:402-411` labels replay messages with the requested session state without a foreign-entry gate. These individually different scopes explain same-run rejection, fresh-run foreign context and actual execution. The old unknown remains stored, not resolved or erased by alias success.

Existing source controls:

```sh
node --test --test-force-exit --import tsx --test-name-pattern='FileRunRegistry persists accepted runs, ordered events, and conflicts|Gateway replays an accepted run without executing it twice' tests/gateway/run-registry.spec.ts
```

Result **2/2**, zero fail/cancel/skip. They validate normal durable registry/conflict/replay behavior; they do not cover two session keys sharing one native transcript. Full current-source reproducer with the final Bash/resume/alias assertions exited **0**. The focused `--steer-factory-only` command also includes these additions. This extends A-SESSIONPATH-001 and X09 recovery evidence without adding rows, fixing production, closing issues or proving provider/disk/deployment acceptance. All 26 issue rows remain open/conditional. Real models/backends, physical crash or storage failure, other providers, Windows/Linux/nsjail, browser, SOP and deployment remain unverified; path identity, ownership checks, turn/operation scopes and guidance recovery still require joint acceptance.

## 2026-10-18 X09/X11 Project Scope / Cached Factory / Actual Bash

`gatewayProjectScopeFactoryMatrix()` creates two separate temporary project roots with ordinary native storage and one SessionRouter. The factory chooses storage/cwd from its received context.projectKey and uses production createAgentSessionWithStorage, default source stdio, actual Bash/default shell, GatewayServer/RemoteGateway and FileRunRegistry. The model is deterministic. There is no persistence rejection, filename aliasing, envelope modification or transport interruption.

First, project A submits sessionKey=web:shared-project-session/runId=project-a-run. During its first model stream, the SDK submits guidance with the same session/run but projectKey=B. That call returns accepted=true, guidance is durable/applied in A, and the normal second model stream contains it. Then project B submits the same sessionKey with a new runId=project-b-run. The factory has only been invoked once, for A. B's model input includes A prompt, B-labelled guidance, A response and B prompt. Bash commands requested by both runs append project-call-1 and project-call-3 to project A's project-effects.txt. Project B has no effects file or transcript.

| Observation | Warm Router Result | Cold B Control |
| --- | --- | --- |
| Factory project | A only | B |
| Model streams | four across two runs | two for fresh B run |
| Actual Bash file | A has two lines, B absent | B has one cold-project-b line |
| Native turn_started | A contains A and B runIds; B empty | B contains only cold-project-b-run |
| Registry | A completed and B completed under distinct project keys | prior B record still completed; fresh B completed |
| SDK B history before cold run | zero messages | not reconstructed from old registry replay |

Duplicate SDK submissions of both warm runs equal their scoped runEvents, with no added factory/model/Bash activity; reattach equals runGet. Cross-project lookups for A run under B and B run under A return no record. This confirms registry lookup isolation while its B record still describes work done by the A session. Fresh A storage restore diagnostics=[]; fresh B restore returns transcript_missing warning and zero entries. The initial assertion incorrectly expected B diagnostics=[] and failed; it was corrected to assert the missing transcript warning, preserving the observed ownership divergence.

The cold control closes all warm resources and recreates the router/Gateway endpoint with the same registry. Duplicate old B submission only replays and must not invoke the new session factory. A fresh B run invokes formal resumeAgentSession against B storage; its first model request contains only cold B prompt. Actual Bash writes once in B, duplicate equals runEvents, and A's two effects remain unchanged. Native B history contains no project-b-run from the warm session: durable run replay does not migrate the original A transcript into B.

Source ownership: `SessionRouter.getOrCreateActive:130-170` caches by sessionKey, and `mergeSessionContext:548-558` retains the first nonempty projectKey. A changed projectKey alone does not trigger recreation. `InProcessGateway.submitTurn:1288-1294` supplies the requested context but receives the cached handle. `steerTurn:1800-1824` checks sessionKey/active runId and uses projectKey for attachment preparation, then routes guidance by sessionKey; this text-only probe does not test attachment access. `FileRunRegistry.key:69-70` includes projectKey/sessionKey/runId, and `InProcessGateway.runGet/runEvents:2468-2496` retain that full scope. The mismatch is before registry persistence, not the previously reported SDK dropped-project read issue or registry append failure.

## 2026-10-18 Application ProjectSessionFactory / Registered Projects Control

The same function independently builds production createLocalGateway with two registered temporary projects, source stdio and the existing test ModelRuntime hook. Native project directories and .cwd registration markers are created only within the temporary pilotHome. The config path is explicit and selects the same deterministic test provider. This second composition does not inject a session factory or router. Its original cached control requested text only; the subsequent dirty recreation added actual Bash, and the latest attachment extension below also adds native text-file preparation through this application composition.

The initial text-only version sent A then B under the same sessionKey and injected B-labelled text guidance during A. That historical checkpoint captured the following; the current function additionally includes the real attachment controls recorded below:

```json
{"modelCalls":3,"steerAcks":[{"accepted":true}],"finalRequestText":["local A prompt","local response 1","local B guidance","local response 2","local B prompt"],"aTurns":["local-a-run","local-b-run"],"bEntryCount":0,"aSteers":["local-b-steer"],"bHistoryCount":0,"registryB":"completed"}
```

Both runs emit only completed terminals; duplicate B equals runEvents and model calls remain three at this checkpoint. The complete title fixture returns JSON containing a deterministic title separately from these streams. Application source chain `createLocalGateway:820-827` constructs the production router using registry create/recreate callbacks. `ProjectSessionFactory.prepare:218-222` selects runtime by context.projectKey when invoked; `createSession:125-159` selects its native storage and calls resumeAgentSession. On B's cached lookup, this preparation is never reached, explaining why application wiring does not correct the warm router ownership.

Fixture preparation failures were retained in the investigation: the first local setup omitted the required default config under the independent pilotHome, producing CONFIG_AGENT_MISSING before any session; after explicit config selection, unregistered projectKey requests were rejected with gateway_dialog_recovery_cleanup_failed/PROJECT_NOT_FOUND and modelCalls=0. Registering both temporary projects fixed the setup without bypassing the application resolver. A subsequently missing model.complete method produced optional title warnings; the fixture now provides complete. None of those preparation failures is classified as an A production finding.

Focused command:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --project-scope-only
```

The application/factory/cold-control focused run passed before the final fixture and replay assertions. The complete current-source reproducer subsequently exited **0** with all final assertions, deterministic title completion, cold replay equality and both application completed terminals. Existing source controls:

```sh
node --test --test-force-exit --import tsx --test-name-pattern='gateway turns guidance into a canonical user message for the active run|session router publishes into the injected exact-agent directory|FileRunRegistry persists accepted runs, ordered events, and conflicts' tests/gateway/steer-turn.spec.ts tests/gateway/session-router-lifecycle.spec.ts tests/gateway/run-registry.spec.ts
```

Result **3/3**, zero fail/cancel/skip. They verify canonical active-run steer, exact-agent publication and ordinary scoped registry persistence, but do not change projectKey for an existing session. Joint X09/X11/M01/M04 acceptance must decide whether sessionKey is globally owned by its first project or scoped by project. For global identity, conflicting requested project must be rejected or canonicalized consistently before input/steer/registry/history; for project-scoped identity, cache/admission/steer/operation/history must all use that same scope. Cold creation, warm lookup, dirty recreation, attachment preparation and actual execution cwd need shared evidence. This is an independent conditional scope handoff observation, not an injected A-GATEWAY-001 append failure or A-SESSIONPATH-001 filename collision; it is retained in the existing submission-side coverage/gates without adding or closing the 26 indexed issue rows. Real providers, other backends, process/distributed ownership, Linux/nsjail, browser, StaffDeck/SOP and deployment remain unverified.

## 2026-10-18 Application Dirty Recreation / Actual Bash / Project Close

The application control then submits local-b-dirty-run under B with the same explicit sessionKey and allowedTools=[bash]. This changes the filter from the cached unfiltered context and exercises the production router replacement path. The deterministic model offers exactly bash on stream four, requests `pwd > dirty-cwd.txt; printf '%s\n' 'dirty B request' >> dirty-effects.txt`, and completes on stream five. The shell/default source stdio child, SDK socket, application factory and native JSONL are real local components; the model is injected and permissionMode is bypassPermissions. No save failure or transport-envelope change is injected.

| Observation | Dirty Application Result |
| --- | --- |
| Model streams | five total; dirty request retains A prompt/history and B dirty prompt |
| Offered tools | exactly bash |
| Actual cwd/effect | A; dirty-effects.txt contains exactly one dirty B request line |
| B effect/native/history | absent file, zero entries, zero history messages |
| Native A turns | local-a-run, local-b-run, local-b-dirty-run |
| Native dirty tool result | dirty-project-b-bash, success |
| B registry/live terminal | completed / turn_completed(completed) only |
| Fresh storage diagnostics | A=[], B=[transcript_missing] |
| SDK closeProjectSessions | B returns []; A returns [web:local-shared-scope] |

Dirty duplicate equals scoped runEvents and reattach equals runGet; model calls stay five. The actual effect remains one line after replay and both project-close calls. This verifies replacement's resulting execution/storage/teardown ownership through application observations; the probe does not expose router internals to count handle generations.

Source ownership: `SessionRouter.getOrCreateActive:140-167` marks tool_filter_changed, merges context before recreation, passes that merged context to recreateSession and publishes the replacement before awaiting disposal of the previous handle. `mergeSessionContext:548-558` retains current.projectKey while replacing explicit allowedTools. `ProjectSessionFactory.recreateSession:166-201` prepares runtime from that retained project, opens selected storage, restores writer state and carries previous state/fileState/metadata plus restoredEntries. `prepare:218-222` resolves runtime by the merged projectKey. `SessionRouter.closeProject:203-213` filters cached records by that same retained project; SDK `InProcessGateway.closeProjectSessions:1977` delegates to it. Thus recreation refreshes the tool registry but does not change the project owner, and project close agrees with native execution rather than B's requested registry scope.

`InProcessGateway.newSession:1970-1974` generates a default key containing project identity. This probe explicitly reuses a caller-supplied SDK sessionKey across A/B; it does not demonstrate a collision in default key generation or establish a project-isolation promise. The global-session versus project-scoped identity decision remains the joint gate described above. Attachment preparation under changed project, other backends and distributed ownership remain pending.

The first dirty probe failed only because macOS pwd returned /private/var while the temporary path used /var. The assertion now compares realpath values; the next focused run exited **0**, including close B/A assertions. An optional title warning also showed the fixture's plain title text was not JSON; only this A fixture was corrected to return a title object. These are probe setup corrections, not product findings.

Existing source controls run separately:

```sh
node --test --test-force-exit --import tsx --test-name-pattern='tool filters persist across unfiltered turns and recreate only for explicit changes|dirty session recreation publishes the replacement and disposes the previous handle' tests/gateway/sdk-controls.spec.ts tests/gateway/session-router-lifecycle.spec.ts
```

Result **2/2**, zero fail/cancel/skip. Both use fake sessions and cover filter persistence/replacement publication/disposal, without project changes or application Bash. They supplement the actual application observations and do not close any of the 26 open/conditional rows. Real provider, physical storage failures, Linux/nsjail, browser/SOP and deployment remain unverified.

Final verification: `node --check` passed and the final `--project-scope-only` run exited **0** (`/tmp/pilotdeck-a-project-dirty-final.log`). The first complete current-source run (`/tmp/pilotdeck-a-project-dirty-full.log`) exited **1** at the existing replacementRecoveryCrossProcessRace per-worker outcome assertion, before reaching the project-scope matrix. Its earlier child-code/original-turn/diagnostic/at-least-one-clean-rollback assertions had passed; per-worker output was after the failing assertion, so that run does not identify the unexpected loser outcome. The probe now emits its collected result before assertions, with all assertions retained. The diagnostic complete rerun (`/tmp/pilotdeck-a-project-dirty-full-diagnostic.log`) exited **0**: one recovery rolled back/cleaned, the other returned ENOENT for the consumed backup, native history stayed turn-1 with no diagnostics, and the dirty application matrix also passed. The failed attempt remains evidence of scheduling-sensitive recovery outcomes; the passing rerun does not resolve A-REPLACE-001 or establish exclusive recovery ownership. No production or test file was changed. Seven touched A files have no trailing whitespace/conflict markers; all 26 unique indexed rows remain 17 reproduced-open and 9 conditional-contract-gap.

## 2026-10-18 Application Attachment Scope / Durable Snapshot / Duplicate

The current gatewayProjectScopeFactoryMatrix extends its registered-project application branch with real steer-notes.txt and submit-notes.txt files under both A and B. A contains distinct A decoy bodies; B contains B source steer attachment and B source submit attachment. The SDK explicitly attaches B's absolute file paths with type=file, text/plain and channelKey=web. The first B file accompanies mid-turn steer during A; the second accompanies B's later submit under the same caller-supplied sessionKey. This is the default native attachment provider, production application factory/source stdio/SDK socket/native JSONL and injected deterministic model. The fixture bypasses tool permission prompts; it does not inject attachment storage/composer/router behavior.

| Boundary | Asserted Current Result |
| --- | --- |
| Next request after B steer | B steer body and B registered path; no A decoy |
| Next request after B submit | Both B bodies, B paths and prior A history; no A decoy |
| Native A steer | durable_message contains B steer body/path; inbox insert has B original and realpath allowedReadFiles |
| Native A submit | accepted_input for local-b-run contains B submit body/path |
| SDK history | A contains both B bodies; B has zero messages |
| Source-file deletion then duplicate B submit | Exactly original replay; modelCalls stays three |
| Subsequent dirty recreation, without new attachments | Both previously committed B bodies remain in request; actual Bash still runs once in A |
| Teardown and B persistence | close B=[], close A=[shared key]; B still transcript_missing/empty |

Deletion occurs only after native/history assertions and successful initial replay. The later dirty input explicitly sets attachments=[]; it cannot reread the removed files as new turn input. The retained text therefore comes from the prior committed conversation/snapshot, while duplicate returns the stored registry events before attachment preparation. This is evidence of captured attachment contents and replay ownership, without proving tool read authorization or file-reference validity after deletion.

Source chain and ownership: `InProcessGateway.submit:1415-1427` composes using requested projectKey and `:1480-1501` passes blocks/allowedReadFiles to the selected cached session; `steerTurn:1800-1824` checks the active run by sessionKey, composes with requested projectKey, then routes by sessionKey. `prepareAttachmentTurn:2406-2420` selects the native/default or session-world composer and forwards projectRoot. `GatewayDialogBundle:73-78` creates the native resolver/composer; `createLocalGateway:1017-1027` uses it unless a SessionExecutionProvider supplies per-session world ports. That alternate branch is read but not exercised here.

`GatewayAttachmentTurnComposer.prepare:56-85` collects registered paths and content before building blocks; `collectRegisteredAttachmentReadFiles:173-193` stats files and adds original/realpath for channel-labelled attachments; `attachmentsToContentBlocks:247-258` resolves the declared file path. `AttachmentResolver.resolveFile:128-183` stats and reads native text into an attachment block through `AttachmentPort.createNodeAttachmentPort:21-38`; projectRoot is not passed to that resolver. In this composer projectRoot is used for audio guidance, not for selecting the file read target. `AgentSession:92-93` binds the mailbox recorder to A's sessionId; `SteerMailbox:35-62` saves the prepared message and copied allowedReadFiles before admitting it. This locates the scope split between request-based attachment preparation and cached-session delivery; it does not establish that supplied paths should be restricted to a particular project.

Commands and results:

```sh
node --check docs/architecture/runtime-review-20261016/A/reproduce.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --project-scope-only
node --test --test-force-exit --import tsx --test-name-pattern='attachment turn composer preserves registered-path authorization and composed model input|gateway uses its composed AttachmentResolver for model-visible attachment content|gateway submit consumes the composed attachment turn input|gateway turns guidance into a canonical user message for the active run' tests/gateway/gateway-attachment-turn-composer.spec.ts tests/gateway/attachment-guidance.spec.ts tests/gateway/steer-turn.spec.ts
```

Syntax check passed; focused matrix exited **0** with the final inbox-path and registered-note assertions (`/tmp/pilotdeck-a-project-attachments-final.log`). Existing source controls passed **4/4**, zero fail/cancel/skip; they use composed/fake model/session/storage ports and do not test project changes. The preceding full-run result predates this extension; this turn runs the changed function's complete warm/cold/application/dirty/close matrix and does not claim a new full-script run. Default newSession key generation still embeds project, so the explicit SDK key-reuse qualification remains. At this checkpoint uploaded-attachment validation/leases were unverified; the following extension adds bounded native evidence. Actual read_file authorization, custom storage, isolated execution worlds, audio/image/PDF, real provider and deployment remain unverified. No issue row was added or closed; the 26 rows remain 17 reproduced-open and 9 conditional-contract-gap.

## 2026-10-18 Native Upload / Project Validation / Active Lease / Replay

The registered-project application branch now creates an upload for B through RemoteGateway.uploadCreate, sends the actual UTF-8 bytes through uploadPart and completes it through uploadComplete. The manifest supplies name/relativePath/declared byte size/MIME only; the probe does not calculate or request an integrity digest. Native UploadStore is unmodified. The upload record's canonical project is asserted equal to realpath(B).

The SDK first references this B upload from requested project A, under the existing shared sessionKey but a fresh runId. It receives gateway_submit_failed with Upload belongs to another project; modelCalls remains five and registry is failed. This positive rejection control distinguishes upload-provider project validation from the cached-session scope decision.

The same upload referenced by requested project B with a new runId is accepted. On deterministic model stream six, exactly one native lease directory exists under B/.tmp/chat-upload-leases/uploadId. The probe reads its actual text, deletes B/.tmp/chat-uploads/uploadId (original metadata/files), asserts the original metadata is absent, and reads the lease text again. It remains B uploaded scope content. The model finishes normally; by the time submitTurn is drained, the lease directory is empty and reading the recorded canonical lease path returns ENOENT.

| Observation | Native Application Result |
| --- | --- |
| B upload referenced by A request | Rejected before model; registry failed; no native turn |
| B upload referenced by B request using cached A session | One additional model stream; completed |
| During model, after original upload deletion | Lease remains readable with original content |
| After settlement | Lease file absent and upload's lease parent has no entries |
| Native A | Fourth turn local-b-upload-run; accepted_input includes B body and canonical lease path |
| Native B / SDK B history | Zero entries / zero messages |
| SDK A history | Contains inline B upload content after source and lease deletion |
| Original run duplicate / reattach | Exact registry replay / equals runGet; no additional model stream or lease remains |
| Fresh run referencing deleted upload | Unknown uploadId error before model; registry failed; no native turn |

The request/native attachment block contains the leased path, whose last component is the opaque client file ID; original filename mapping allows AttachmentResolver to read it as text. The bundle metadata does not include channelKey, so this path is not a registered-channel read-file allowlist proof. Inline text durability is confirmed; later path reuse after lease release is not. The actual Bash effect from the preceding dirty run stays exactly one line after all upload controls and project closes.

Source ownership: GatewayDialogBundle:62-72 composes registered project resolution, native UploadStore and GatewayUploadedAttachmentBundle. UploadStore.create:61-65 selects canonical project; writePart:124-187/complete:189-203 persist uploaded files/state. getVerifiedAttachments:295-315 compares requested project with the record and checks completed state and selected artifacts. acquireAttachmentLease:255-293 makes independent hard links and returns an idempotent directory-removal release. GatewayUploadedAttachmentBundle.resolve:28-69 acquires each provider lease, maps original name/MIME and leased path into ChannelAttachment, and memoizes reverse-order release via releaseLeases:72-83. InProcessGateway:1418-1427 resolves uploads and composes attachments after choosing the session; :1704-1710 releases in finally before deferred terminal delivery. createLocalGateway.resolveUploadedAttachments:1445-1463 returns the native lease directly without SessionExecutionProvider; its alternate world importBytes branch is read but not exercised. Upload RPC handlers from InProcessGateway:2426 forward create/part/complete through the real WebSocket endpoint.

```sh
node --check docs/architecture/runtime-review-20261016/A/reproduce.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --project-scope-only
node --test --test-force-exit --import tsx tests/cli/gateway-uploaded-attachment-bundle.spec.ts tests/gateway/uploaded-attachment-lease-lifecycle.spec.ts
```

Final scope matrix exited **0** (`/tmp/pilotdeck-a-project-upload-final.log`); syntax check passed. Source controls passed **3/3**, zero fail/cancel/skip, using fake lease providers/session and real temporary text for the Gateway timing control. No new full-script run is claimed for this extension. Duplicate observations prove no extra model/tool effect and no residual lease, not an instrumented acquire-call count. Original deletion is a probe-triggered local cleanup during model entry, not public upload cancellation or a process crash. The validation-to-link race, concurrent cleanup/acquire, expiry/restart/orphan cleanup, isolated world import, actual read_file permission enforcement, real provider and deployment remain pending. Scope identity remains conditional under explicit SDK sessionKey reuse; all 26 indexed rows retain their states.

## 2026-10-18 Session World Upload / Imported Paths / Partial Import Failure

`gatewaySessionWorldUploadScope()` adds an independent application control, selected by `--world-upload-only`. It uses production createLocalGateway, registered A/B projects, native UploadStore, source stdio, SDK WebSocket and native session storage. The injected provider id is deliberately `audit-node-world-no-isolation`: it creates real Node execution-world ports and files under the host-allocated session workspace, observes fs.readFile/importBytes and owns once-only handle/world disposal. It is not a sandbox and makes no network or OS-isolation claim. Its importBytes is an audit implementation, not the production nsjail import provider. The model is deterministic and requests no tool calls.

A first text turn creates one provider handle under the trusted sessionKey/sandboxKey binding, generation 1. B then creates a real text upload and submits it using that same explicit sessionKey. Production application wiring validates B ownership, reads host-leased bytes and calls the cached handle's importBytes once. The resulting file has the exact expected B text. The session-world composer reads this imported path through handle.world.fs; the second model request and A native accepted_input contain both the imported path and body. A SDK history contains the body, while B native/history are empty and B registry is completed.

After the successful turn, host upload lease directories are empty. The probe deletes the original upload directory, then resubmits the same run: events equal scoped runEvents and reattach equals runGet; import count and model count do not change. This control directly counts world imports, unlike the preceding native-only probe's residual-file observation.

For the rejection control, one B upload contains partial.txt and reject.txt. The audit provider writes partial.txt into a real session file, then throws `audit world import refused` on reject.txt before writing that file. Gateway emits gateway_submit_failed and registry failed. Host lease directories are empty, modelCalls stays two and native A turn_started remains exactly [world-a-run, world-b-upload-run]. No native entry contains the partial body, but partial-notes.txt retains it, including after project close. This is an injected failure with a real first-file effect. It proves the application catch releases host leases without rolling back earlier world imports; whether those imports require rollback, quarantine or provider retention remains a conditional contract decision, not an asserted nsjail bug.

| Observation | Result |
| --- | --- |
| Provider create | one handle, generation 1 |
| Successful import | one notes.txt import, real file and world fs read |
| Duplicate successful run | no new import/model; exact replay |
| Rejected two-file input | partial.txt imported, reject.txt throws; three total import invocations |
| Failed input durability | registry failed; no new native turn or partial body |
| Failed input resources | host upload leases empty; prior imported file remains |
| Project close B | closes no session and disposes no handle |
| Project close A | closes shared session and disposes handle exactly once |
| Gateway shutdown | provider dispose exactly once |

Source ownership: createLocalGateway:725-729 stores execution handles by sessionKey with generation-safe unregister; :1018-1027 binds attachment composer fs/path ports from that handle. :1445-1463 acquires the request-project host lease, looks up the world only by sessionKey, imports each file sequentially and returns host release; catch releases that lease but has no imported-file rollback. ProjectRuntimeResourcesBundle:282-332 allocates binding storage/generation and SessionExecutionLease; ProjectSessionRuntimeBundle:215-228 owns release and selects handle.world, while :402-406 supplies the host workspace to agent config. SessionExecutionLease:21-64 coalesces acquisition and once-only release; SessionExecutionTracking.wrap:56-79 adds observation and disposal coalescing, not storage authority. The binding itself has sessionKey/sandboxKey/generation but no projectKey; this audit identifies A ownership through first creation, native history and project-close behavior rather than inventing a project field.

AttachmentDeliveryPort.importBytes returns only path/size, with no rollback/release receipt. Read-through of NsjailAttachmentDeliveryPort:13-22 shows per-import UUID root and filesystem writes, also without an import transaction/cleanup handle. That production provider was not executed here; the Node audit provider's choice to retain imported files after close is explicitly its own policy. No read_file tool, isolated process, Linux kernel boundary or real model was tested.

```sh
node --check docs/architecture/runtime-review-20261016/A/reproduce.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --world-upload-only
node --test --test-force-exit --import tsx --test-name-pattern='session lease coalesces concurrent acquire and releases one handle|gateway uploaded attachment bundle releases already acquired leases when a later upload fails|Gateway releases an uploaded artifact lease only after its agent turn settles' tests/tool/session-execution-provider.spec.ts tests/cli/gateway-uploaded-attachment-bundle.spec.ts tests/gateway/uploaded-attachment-lease-lifecycle.spec.ts
```

The final world probe exited **0** (`/tmp/pilotdeck-a-world-upload-final.log`), including partial-import and once-disposal assertions. Syntax check passed. Source controls passed **3/3**, zero fail/cancel/skip; those controls use fake providers/sessions and cover acquisition/release ordering rather than the application scope change. No new full-script or Linux/nsjail pass is claimed. Explicit key-reuse, real-provider/deployment, actual read_file permission, production import cleanup/retention, multi-file rollback and concurrent lifecycle acceptance remain open. All 26 indexed issue rows retain their states; production and test sources are unchanged.

## 2026-10-18 Dirty Recreation / Production Execution Host / Same-Key Exclusion

`gatewaySessionWorldUploadScope(true)`, selected by `--world-recreate-only`, repeats the preceding real-file/application/upload controls with production SessionExecutionProviderHost wrapping the non-isolating Node audit provider. Host applies network=deny as binding data; this audit provider does not enforce OS/network isolation. Initial A creation and B upload reuse one handle, generation 1. The two-file import rejection still clears host leases and leaves the first audit-provider file without an accepted native turn.

The new trigger is explicitly project A, the original owner: a fresh run changes allowedTools to [bash]. It references no upload. Thus its failure does not require a conflicting requested project or missing upload. SDK receives gateway_submit_failed/Session already active; registry failed. A duplicate equals runEvents without another attempt. A fresh A run without explicit filters also receives the same error. After both failures, underlying provider creates=1, handle disposals=0, models=2, native turns remain [world-a-run, world-b-upload-run], and the on-disk generation marker is still 1.

Then closeProject(B) returns [] and does not dispose the active handle; closeProject(A) returns the shared key and disposes it once. The probe resumes A admission and submits a fresh A run with allowedTools=[bash]. It completes with exactly one new model request, the tool list exactly [bash] and previously committed B upload text still present. A native gains only world-a-after-close. The second successful provider binding is generation 4: the failed preparations allocated generations 2 and 3 in memory but did not write them to disk. No monotonicity defect is asserted from this gap. Prior failed-run replay remains unchanged after recovery; no import is repeated. Closing A again disposes the second handle, and Gateway disposes the underlying provider once.

| Boundary | Result |
| --- | --- |
| Same-project explicit filter change | Host active-key rejection before underlying provider create |
| Fresh unfiltered run after failure | Same rejection; cached dirty state retries recreation |
| Native/model facts during both failures | No new turn or model call; original history preserved |
| Failed-run registry | failed; duplicate only replay |
| Persisted generation before close | 1 |
| Explicit close/resume then fresh run | completed, tools=[bash], original history retained |
| Successful binding generations | [1,4] |
| Cleanup | two handles disposed once each, provider once |

Source chain: SessionRouter.getOrCreateActive:140-167 marks tool_filter_changed, merges the context, invokes replacement and clears dirtyReason only after success. AgentFactoryProvider.replace:64-88 awaits the replacement factory/setup before registry.replace can begin previous-handle disposal. ProjectSessionFactory.recreateSession:166-201 calls prepare before capturing/restoring prior session state; ProjectSessionRuntimeBundle:222-225 acquires a new session execution lease. ProjectRuntimeResourcesBundle:286-331 allocates the next in-memory generation before lease.acquire and writes its durable marker only after acquire succeeds. SessionExecutionProviderHost.createSession:34-48 rejects if the same sandboxKey is in active; that key is removed only by the existing wrapped handle.dispose. Therefore this factory cannot construct the replacement until the existing handle is disposed, while the agent publication sequence waits for construction before disposing it. The failed factory has no candidate handle for AgentFactory rollback to dispose; original publication stays available but dirty on subsequent router lookup.

Read-through of NsjailProvider.createSessionHandle:138-157 shows the same active sandboxKey rejection before setup, but its preceding Linux/platform check means this macOS probe does not execute that provider. This result is confirmed for production Host/application coordination with the injected Node provider, not an observed nsjail or deployment failure. It is independent of SessionExecutionProviderHost's previously documented shutdown-drain gap. The fix ownership requires joint M01/application/D review: decide reuse/transfer of the execution lease, or quiesce/dispose-and-recreate with explicit rollback semantics, while keeping one live published agent and generation-safe callbacks. No production change is made here.

```sh
node --check docs/architecture/runtime-review-20261016/A/reproduce.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --world-recreate-only
node --test --test-force-exit --import tsx --test-name-pattern='dirty session recreation publishes the replacement and disposes the previous handle|failed dirty recreation keeps the previous published handle|agent factory rolls back setup and publish failures without replacing a live agent|host releases a synchronous startup failure and snapshots the binding' tests/gateway/session-router-lifecycle.spec.ts tests/agent/scope/agent-factory-provider.spec.ts tests/tool/session-provider-hot-update.spec.ts
```

Final same-project probe exited **0** (`/tmp/pilotdeck-a-world-recreate-final.log`) with all observed-failure, explicit-recovery, generation, tools/history and duplicate assertions. Syntax check passed. Source controls passed **4/4**, zero fail/cancel/skip. Their candidate handles/provider failures are independent fixtures; they do not combine production factory recreation with an exclusive execution Host. The original world-upload mode was also rerun because both modes share the function and exited **0** (`/tmp/pilotdeck-a-world-upload-regression.log`). Full-script, real-provider, Linux/nsjail, physical storage failure and deployment acceptance are not claimed. All 26 indexed issue rows retain open/conditional status; this adds an explicit cross-group lifecycle gate without a new row.

## 2026-10-18 Import Cancellation / Production Admission / SDK Abort

HEAD rechecked as `44440c9fd23eacc73d0826e662f746bd28da5aa1`; source citations below refer to the current dirty worktree, whose existing production/test edits remain read-only. `gatewaySessionWorldUploadScope(false, true)` adds `--world-cancel-only`; `(false, true, true)` adds `--world-cancel-rpc-only`. Both use the preceding formal createLocalGateway, native UploadStore, source stdio, native JSONL and SDK submit/query socket, with deterministic model and explicitly non-isolating Node audit provider. Cancellation in the first mode calls local production Gateway directly; the second calls RemoteGateway.abortTurn through the same SDK WebSocket. No production cancellation implementation is replaced.

After the initial A turn, B-upload turn and two-file partial/rejection control, B uploads cancel-first.txt and cancel-second.txt. The audit provider signals entry into the first import and blocks before writing. The probe verifies one active host lease, invokes abort, and observes entry into the original production abort method through a forwarding wrapper. That method synchronously sets the completion fence before its first await. Only then is the probe's cancel marker set. While import remains gated, the abort promise has not returned and the first file is absent. Releasing the gate writes both files; the first import started before cancellation, whereas the second begins afterward. The forwarding wrapper only observes entry and returns the original promise; it does not inject cancellation semantics or release the import.

| Observation | Direct-local abort | SDK WebSocket abort |
| --- | --- | --- |
| First import started after cancellation | false | false |
| Second import started after cancellation | true | true |
| Actual writes after cancellation | 2 | 2 |
| File bodies | cancel first bytes / cancel second bytes | same |
| Abort before import release | still pending | still pending |
| Model calls | unchanged at 2 | unchanged at 2 |
| Native turn_started | world-a-run, world-b-upload-run only | same |
| Terminal | turn_completed / aborted_streaming only | same |
| Scoped registry state | aborted | aborted |
| Host upload lease directory | empty | empty |
| Duplicate | equals scoped runEvents, no import | same |
| Final disposal | one handle and one provider | same |

The metric is deliberately `fileWritesAfterCancel=2` and `importCallsStartedAfterCancel=1`; an earlier unfinalized output called the former importCallsAfterCancel, incorrectly conflating an in-progress call with a newly invoked call. Current assertions check both startedAfterCancel flags, both writtenAfterCancel flags, exact native turns, terminal, registry state, lease release, replay and once-disposal. The earlier direct run `/tmp/pilotdeck-a-world-cancel.log` passed but its old metric name must not be used as evidence of two post-cancel invocations.

| Source / lines | Owner and actual cancellation behavior |
| --- | --- |
| RemoteGateway.abortTurn:182-184; GatewayWsConnection:280-281 | Client sends abort_turn; server awaits production Gateway abort before replying ok. |
| InProcessGateway.abortTurn:1941-1960 | Marks exact-run reason, cancels fence, awaits router abort and fence completion. |
| GatewayTurnCompletionFence:15-45 | Session/run handle owns AbortController and drain promise; cancel aborts its signal synchronously, complete resolves waiters. |
| InProcessGateway:1186-1190,1416-1427 | Checks cancellation after the complete upload resolver returns and again after attachment composition; emits aborted_streaming before model/session.submit. |
| createLocalGateway:1445-1463 | Acquires host lease and sequentially stats/reads/imports all files; no cancellation signal or per-file fence check. Catch releases host lease for failures, not already imported files. |
| UploadedAttachmentResolverPort:10-15; AttachmentDeliveryPort:17-23 | Neither resolve nor importBytes accepts a signal. Import returns path/size, with no rollback or cleanup receipt. |
| InProcessGateway:1704-1710,1750-1794 | Releases resolved host lease, ends Router turn, waits pump and resolves completion fence during outer cleanup. This drain is distinct from reversing provider imports. |
| NsjailAttachmentDeliveryPort:13-20 | Source uses a per-import UUID directory and file write without a cancel parameter. Read-only evidence only; provider not run here. |
| tests/gateway/sdk-controls.spec.ts:844-918 | Three fake-stage controls gate creation/composition/model-selection and verify no session.submit; they do not execute an upload provider or inspect imported files. |

```sh
node --check docs/architecture/runtime-review-20261016/A/reproduce.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --world-cancel-only
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --world-cancel-rpc-only
node --test --test-force-exit --import tsx --test-name-pattern='abort_turn prevents submit while .* is pending' tests/gateway/sdk-controls.spec.ts
```

Direct-local run exited **0** (`/tmp/pilotdeck-a-world-cancel-final.log`); SDK WebSocket run exited **0** (`/tmp/pilotdeck-a-world-cancel-rpc-final.log`). The three source controls passed **3/3**, zero fail/cancel/skip. Admission cancellation is observed, but import effect cancellation is absent in this composition: an aborted run and no native accepted-input do not imply no file effects. An unresponsive import's indefinite drain is suggested by the await chain but was not tested with an indefinitely blocked process; no bounded-latency claim is made. Joint M01/Gateway/D-provider/M04 acceptance must define signal propagation, stopping subsequent imports, in-flight drain, rollback/quarantine/retention and restart ownership. This is actual local filesystem/socket evidence with injected provider scheduling and model, not physical disk failure, OS/network isolation, Linux/nsjail, real-provider, browser/SOP or deployment acceptance. All 26 indexed rows remain 17 reproduced-open and 9 conditional-contract-gap.

After the SDK forwarding observer was added, direct-local mode was rerun to terminal exit **0** using the final script. The shared-function original `--world-upload-only` regression also exited **0** (`/tmp/pilotdeck-a-world-upload-cancel-regression.log`). Final syntax and seven-file whitespace/conflict checks passed; the issue index has 26 unique rows, 17 reproduced-open and 9 conditional-contract-gap. A bounded process check after settlement found no reproducer/source-sidecar process beyond the verification commands themselves. No full-script or recreation-mode rerun is claimed for this cancellation change; the earlier recreation result remains separately recorded above.

## 2026-10-18 Import Timeout / Detached Pump / Disposed Handle / Empty SDK Stream

HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`; the current dirty production/test sources are read-only. `gatewaySessionWorldUploadScope(false, false, false, true)` / `--world-timeout-only` uses production SessionExecutionProviderHost around the same non-isolating Node audit provider, formal createLocalGateway/default source stdio/native UploadStore/JSONL/RunRegistry and SDK WebSocket. The model remains deterministic. Host policy network=deny is binding data; no OS/network isolation is implemented by this audit provider.

Following the initial success/scope/partial-import controls, a B upload contains timeout-first.txt and timeout-second.txt. A fresh run sets timeoutMs=500. The provider blocks the first import before writing, with one host upload lease confirmed. The probe waits for the SDK stream to finish and the underlying handle's world.dispose to resolve, without releasing the import gate. Query then confirms registry failed/result.code=turn_timeout, total imports=4 (three prior controls plus the in-progress first timeout import), disposals=1, lease count=1 and no first file. Thus disposal completion and stream completion do not imply admission-pump quiescence.

Releasing the gate writes timeout-first.txt, then calls and writes timeout-second.txt using the old captured delivery closure. Both files contain the exact uploaded bodies after timeout and disposal; startedAfterDispose is [false,true], writtenAfterDispose is [true,true]. The old resolver eventually finishes and the host lease directory becomes empty. No model call is added (total remains 2), native turn_started remains [world-a-run,world-b-upload-run], and there is no accepted_input for the timed-out run. The audit provider permits real Node writes after its world.dispose; this establishes missing application drain/closure fencing in the tested composition, not a claim that nsjail or every provider permits the same write.

The unexpected delivery result is independently observed: original SDK events=[], while a forwarding observer on the actual client receive path captures exactly one WS frame, seq=0/final=true/event.error.code=result_unknown, with message Gateway stream ended without a terminal result. It then invokes the original receive method unchanged. Registry query has lastSeq=2/revision=3 and failed/turn_timeout; duplicate equals stored runEvents and reattach equals runGet, without creating another handle or importing again. There is no injected registry delay/write failure in this mode.

| Boundary | Observed result |
| --- | --- |
| SDK original stream before import release | finishes with zero events |
| Actual socket terminal frame | final=true, fallback result_unknown |
| Registry before import release | failed, turn_timeout, lastSeq=2 |
| Execution handle before import release | dispose completed once |
| Host lease before import release | one active lease |
| First import before release | invoked, no file yet |
| Writes after release | two actual files, both after handle disposal |
| Import calls started after dispose | one, the second file |
| Host lease after old pump settles | empty |
| Native/model admission | no new turn or model call |
| Duplicate / reattach | registry replay/query, no import |
| Project close after timeout | A and B both return no cached session; no second dispose |
| Gateway disposal | provider exactly once |

| Source / lines | Submission and cleanup ownership |
| --- | --- |
| InProcessGateway:1155-1182 | enqueueGatewayEvent starts asynchronous registry append and only enqueues after successful persistence. |
| InProcessGateway:1324-1380 | Timeout aborts the current session and persists timeout status, then schedules status/error registry writes and closes queue immediately, without waiting for those writes. |
| AsyncQueue:17-31 | Enqueue after close is ignored. Awaiting registry writes later cannot reopen the iterator. |
| GatewayWsConnection:137-178; GatewayWsClient:220-231 | Server sees no yielded terminal and sends fallback unknown in the final frame; SDK drops final payload and closes its queue. |
| InProcessGateway:1475-1479 | timedOut guard prevents later session.submit, but occurs after resolver/composer work. |
| InProcessGateway:1700-1730,1763-1778 | Pump finally owns host lease release; outer timeout cleanup detaches pump and asynchronously closes the session. |
| SessionRouter.close:327-339; beginEviction:486-503 | Removes cached session, drains/removes its AgentHandle and clears in-flight admission. The Gateway pre-submit import is outside AgentHandle.submit tracking. |
| ProjectSessionRuntimeBundle:216-228; SessionExecutionLease.release:43-59 | Session resource bundle owns execution lease; release awaits handle.dispose/acquire, not attachment imports. |
| SessionExecutionProviderHost:34-48; SessionExecutionTracking:56-79 | Host/observation wrappers coalesce disposal and release active key; neither wraps attachmentDelivery calls in an operation drain. |
| createLocalGateway:725-729,1018-1027,1445-1463 | Unregister removes current handle, later composer lookup can reject, but an already captured delivery closure continues its sequential import loop. |

The first run `/tmp/pilotdeck-a-world-timeout-first.log` exited **1** because the probe expected a live turn_timeout event. It had already confirmed one disposed handle, a blocked import, one remaining lease and failed registry. A diagnostic rerun `/tmp/pilotdeck-a-world-timeout-diagnostic.log` also exited **1** and logged events=[] plus the persisted turn_timeout result; neither failure is erased or counted as a pass. The next run `/tmp/pilotdeck-a-world-timeout-second.log` exited **0** after distinguishing registry timeout from live delivery. Adding exact WS frames and separate invocation/write metrics yielded final `/tmp/pilotdeck-a-world-timeout-final.log`, exit **0**, with all assertions. The old temporary name lateImportCalls is not used: current metrics are fileWritesAfterDispose=2 and importCallsStartedAfterDispose=1.

```sh
node --check docs/architecture/runtime-review-20261016/A/reproduce.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --world-timeout-only
node --test --test-force-exit --import tsx tests/gateway/operation-deadline.spec.ts
node --test --test-force-exit --import tsx --test-name-pattern='session router close aborts and waits for the active agent handle|Gateway releases an uploaded artifact lease only after its agent turn settles' tests/gateway/session-router-lifecycle.spec.ts tests/gateway/uploaded-attachment-lease-lifecycle.spec.ts
```

Deadline source tests pass **6/6**, zero fail/cancel/skip, and the selected close/lease controls pass **2/2**. These use fake sessions and no native RunRegistry plus gated session-world import combination; their passes cannot contradict or close this observed boundary. Empty live timeout delivery supplements A-GATEWAY-001, while detached import drain/retention remains the existing conditional joint-owner gate. All 26 indexed rows remain 17 reproduced-open/9 conditional-contract-gap. Joint acceptance must cover durable-before-queue-close, SDK fallback terminal visibility, timeout before native admission, provider import drain/revocation and host lease ownership through late completion. Explicit project-close-during-import, new-generation overlap, Linux/nsjail, real provider, physical storage failures, browser/SOP and deployment remain unverified. Only A artifacts are edited; no production fix is made.

Final native-registry assertions additionally inspect the two event bodies (agent_status/turn_timeout, error/turn_timeout) and verify that the entire registry record is unchanged after the old pump settles and duplicate replay completes. That final run exited **0** (`/tmp/pilotdeck-a-world-timeout-ledger-final.log`). Shared-function SDK cancellation regression also exited **0** (`/tmp/pilotdeck-a-world-cancel-timeout-regression.log`). Syntax and seven-file whitespace/conflict checks passed, with 26 unique rows / 17 open / 9 conditional; no full-script or Linux/provider pass is claimed. Bounded process inspection found no remaining reproducer/source-sidecar beyond the check command itself.

## 2026-10-18 Generation 1/2 Overlap / Shared Workspace / Snapshot Divergence

The final overlap run uses `--world-overlap-only`, which combines the formal timeout import gate with a production `SessionExecutionProviderHost` and the deterministic, explicitly non-isolating Node provider. This is an audit reproduction only; the production source and tests remain unchanged. A prior run had an exploratory temporary assertion containing an unused value; it was removed before the final syntax check and no undefined variable remains.

After generation 1's timeout is persisted and its handle disposed, the old first import remains blocked with one host upload lease. The probe calls `closeProjectSessions(A, resume=true)`, then submits generation 2 using the same explicit sessionKey. `ProjectRuntimeResourcesBundle` allocates generation 2 and writes the marker; Host permits the new handle only because generation 1 has released its active key. Both bindings point at the same workspace root in this composition. Generation 2 uploads `timeout-first.txt` with `generation two bytes\n`, completes `world-a-new-generation`, and its native accepted_input contains that new body. Before the old gate is released, generation 2's file contains the new body and its registry is completed; the old timeout registry remains failed/turn_timeout.

The old gate is then released. Generation 1 writes `timeout-first.txt` with `timeout first bytes\n` and invokes/writes `timeout-second.txt`; both effects are marked after generation 1 disposal, and the old host lease finally clears. Generation 2's durable accepted_input remains unchanged, but a subsequent generation-2 attachment read sees the old body now present in the shared workspace and completes `world-a-read-after-late-import`. The final native turn list is `[world-a-run, world-b-upload-run, world-a-new-generation, world-a-read-after-late-import]`; model calls are four; generation marker is `2`; old/new registry records are separately stable; no duplicate imports occur; each of the two handles disposes exactly once and provider disposes once.

| Boundary | Observed result |
| --- | --- |
| Old import at generation 1 timeout | blocked before first write |
| Generation 1 state before release | registry failed/turn_timeout, handle disposed, one lease |
| New generation | generation 2, same workspace, completes before old release |
| New accepted-input body | `generation two bytes` |
| File before old release | `generation two bytes` |
| Old late write | overwrites same path with `timeout first bytes` |
| New accepted-input after overwrite | still `generation two bytes` |
| New execution-world read after overwrite | reads `timeout first bytes` |
| Native turns | four, no timeout accepted_input |
| Registry/duplicate | old failed and new/verify completed; duplicate replay only |
| Cleanup | old/new handles once each; provider once; lease empty |

| Source / lines | Ownership evidence |
| --- | --- |
| ProjectRuntimeResourcesBundle:286-331 | Allocates generation before lease acquisition; same sessionKey maps to one sandbox workspace root. |
| SessionRouter:140-167; ProjectSessionFactory:297-301 | Replacement/close publication and generation execution registration are separate from an already captured attachment resolver. |
| SessionExecutionProviderHost:34-48 | Same sandboxKey is exclusive only while its prior wrapped handle remains active; after dispose a new generation can start. |
| InProcessGateway:1416-1427,1704-1710,1763-1778 | Resolver/import work is before model admission; timeout detaches/close path does not wait for that work before allowing a new session. |
| SessionExecutionLease:21-64 | Release owns provider handle disposal but has no attachment-operation counter. |
| createLocalGateway:725-729,1018-1027,1445-1463 | Registry unregister is handle-identity guarded; resolver captures the delivery closure and sequentially imports without generation check. |
| NsjailProvider:190-248,265-305; NsjailAttachmentDeliveryPort:13-20; NsjailFsPort:29-35 | Static design passes an execution AbortSignal, active fence and stale generation check, and uses UUID import roots under generation storage; this unexecuted path does not confirm end-to-end behavior. |

The overlap probe exited **0** (`/tmp/pilotdeck-a-world-overlap-final.log`) after the temporary assertion cleanup. Existing Gateway completion-fence controls passed **3/3**. The selected Host controls reported **1 pass / 1 Linux-only skip**; the skip is environmental and no nsjail pass is claimed. The result is a real local filesystem/stdio/socket/native JSONL composition with deterministic model and injected provider scheduling. It demonstrates the tested shared-workspace generation race and durable-input/current-file divergence; it does not establish that nsjail, a real provider, a physical disk, or a deployed process has this behavior. All 26 issue rows remain 17 reproduced-open and 9 conditional-contract-gap; only A artifacts were edited.

## 2026-10-18 Project Close During Attachment Import

The independent `--world-close-import-only` selector keeps a production `closeProjectSessions(A)` call concurrent with an attachment `importBytes` gate. It uses the same production `createLocalGateway`, native UploadStore/RunRegistry/JSONL storage, loopback WebSocket, deterministic model, and explicitly non-isolating Node audit provider as the preceding world probes. The provider is an audit scheduler and does not establish nsjail or external-provider behavior.

The first session turn completes and owns generation 1. A second request from project B reuses the same explicit session key and enters `close-first.txt` import before its first write. The probe then calls `gateway.closeProjectSessions({ projectKey: A })` directly. Close waits for the old AgentHandle and execution lease disposal and returns `[web:world-shared]`; at that point the upload lease still contains one file, the import gate is still blocked, and the old run registry is `accepted`. No `close-first.txt` exists yet. This shows the close barrier covers the session handle but not an already detached attachment import operation.

After `resume=true`, the gate is released. The old resolver writes `close-first.txt` after close, then the old request fails with `gateway_submit_failed` and records no accepted native turn. A new generation 2 request with a fresh upload is admitted and completes. Generation 1 and generation 2 each dispose once; the final native turns are `[world-a-run, world-a-after-close-import]`, and the closed request is not replayed as a turn.

| Checkpoint | Observed result |
| --- | --- |
| `closeProjectSessions(A)` return | `[web:world-shared]` after one handle/lease disposal |
| State at close return | upload lease has 1 file; import gate pending; old registry `accepted` |
| Gate release | old import writes after close; lease becomes empty |
| Closed request | registry `failed`; `gateway_submit_failed`; no native accepted turn |
| Resume | generation 2 completes after `resume=true`; two handles disposed exactly once |

The selector exited **0** (`/tmp/pilotdeck-a-world-close-import-final.log`). This is deterministic local filesystem/stdio/socket/native JSONL evidence for X11 close/import ordering and M04 execution-world lifecycle. It does not establish real-provider, Linux/nsjail, cross-process, physical-storage, browser, or deployment acceptance. All 26 issue rows remain 17 reproduced-open and 9 conditional-contract-gap.

## 2026-10-18 Resumed Source/Built/Platform Boundary Checks

The continuation after the previous cyber-security policy `systemError` is recorded as an audit execution interruption, not as a product result. No production source, test source or protocol file was changed to bypass that interruption; the work resumed with the existing dirty worktree and HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`.

Platform gate: running `node --test --test-force-exit --import tsx --test-timeout 120000 tests/tool/nsjail-isolation.spec.ts` on Darwin produced **0 pass / 2 skipped**, both with `real nsjail integration requires Linux`. This is an environment boundary, not nsjail behavior evidence. Static source review remains: `NsjailProvider:190-248,265-305` creates an execution AbortSignal, active port fence, per-generation background-task root and dispose/stop path; `NsjailAttachmentDeliveryPort:13-20` uses a UUID import directory; `NsjailFsPort:29-35` combines execution signal with per-call signals. None was executed in Linux/nsjail here.

Source multi-process gate: selected current-source run-registry cases produced **0 pass / 3 fail**. The concurrent and live-owner cases timed out waiting for child ready markers; restart case failed because `tests/gateway/run-registry-restart-worker.js` is absent. These failures are preserved as source worker/build-entry limitations, not silently counted as product failures or passes. Existing built artifact command against `dist/tests/gateway/run-registry.spec.js` ran the same three cases and passed **3/3**: concurrent Gateway mutations, restart interruption marking, and absence of live-owner fencing during handoff. That built result is actual child-process/file-lock evidence for the existing artifact, but does not establish current source worker parity, owner/generation fencing, real Gateway deployment or Linux/nsjail acceptance.

The source and built layers therefore remain separate in this audit: source worker evidence is incomplete, built RunRegistry evidence is positive but bounded, and platform nsjail evidence is skipped. Existing sidechain collision/fork evidence remains unchanged: concurrent fork gives `[EEXIST, fulfilled]`, malformed copied child transcript reports `transcript_line_invalid`, and an `ENOTDIR` source auxiliary layout removes the partial target; these are deterministic local filesystem cases, not cross-process crash-point proof. All 26 rows remain **17 reproduced-open / 9 conditional-contract-gap**.

## 2026-10-18 Independent Path / Sidechain Replay

The A reproducer now has a read-only selector `--path-sidechain-only` that invokes the existing native path and fork probes without rerunning the full matrix. Final output (`/tmp/pilotdeck-a-path-sidechain-final.log`) exited **0**:

```text
A-SESSIONPATH-001 native-session-path-collision {samePath:true, restoredSessionIds:[channel/a], nextSequence:2, rereadSessionIds:[channel/a,channel-a], listed:[channel-a/from-slash], searched:[channel/a/from-slash], diagnostics:[]}
A-SESSIONPATH-001 native-subagent-path-collision {samePath:true, restored first child/a, reread child/a + child-a, diagnostics:[]}
A-SESSIONPATH-001 native-session-path-delete-collision {samePath:true, before:true, deleteOutcome:resolved, afterSlash:false, afterDash:false}
A-SESSIONPATH-001 native-recorded-foreign-identity {loaded session-a/session-b, restored session-a/session-b, diagnostics:[]}
A-M04-fork-boundaries {concurrentStates:[EEXIST,fulfilled], malformedDiagnostics:[transcript_line_invalid], copyFailure:ENOTDIR, partialTargetRemoved:true}
```

The selector confirms that path sanitization is non-injective for both top-level and sidechain storage; deletion removes both logical views, and the compatibility writer accepts foreign session identity without diagnostics. Fork publication is exclusive and copy failures clean the partial target, but malformed copied auxiliary content remains diagnostically invalid. These results are deterministic native filesystem evidence; they do not prove provider-backed storage, process-crash atomicity, cross-process lock behavior, or production sidechain callers. A follow-up command selecting `fork|sidechain|path` in two session test files returned **0 tests** because those files contain no matching test names; this is recorded as no additional test evidence, not a pass. All 26 rows remain 17 reproduced-open and 9 conditional-contract-gap.

## 2026-10-18 Cross-Process Boundary Selector

The focused `--cross-process-boundary-only` selector exited **0** and reran two current-source process-boundary probes:

```text
A-PERSIST-001-native-storage-cross-process {"childCodes":[0,0],"rawDiagnostics":[],"rawSequences":[1,1],"rawTitles":["child-a","child-b"],"restoreError":"sequence_not_increasing"}
A-GATEWAY-001 live-owner-cross-process-late-terminal {"childCode":0,"observerWasOwner":false,"ownerPidMatchesChild":true,"ownerPid":43358,"state":"completed","lastSeq":2,"eventTypes":["input_accepted","turn_completed"],"lateError":{"code":"terminal","message":"Run gateway-live-owner-run is already terminal (completed)."}}
```

The first case uses two independent `createAgentProjectSessionStorage` children writing one native JSONL file. Both writes succeed and the raw reader reports no diagnostics, while a fresh `SessionRuntime.restore()` rejects the duplicate sequence. The second case keeps the original owner child alive, verifies its PID, then lets an independent registry append the terminal event; the owner PID remains attached to the run and its later terminal append is rejected only because the run is already terminal. This is real local child-process evidence for missing cross-process JSONL fencing and missing owner/generation admission at the registry append boundary. It does not prove production reachability, safe ownership transfer, real provider/tool effects, crash-point atomicity, Linux/nsjail or deployment behavior. A-PERSIST-001 and A-GATEWAY-001 remain open.

## 2026-10-18 Execution-World / External Tool Boundary Rerun

The focused source rerun covered execution-world selection, provider lifecycle, tool composition, MCP, LSP, command hooks, egress, module boundaries, and generation fencing. Results were:

```text
execution-world/tool composition: 22 pass, 2 skip
MCP/LSP/extension + boundary/generation: 16 pass, 2 skip
```

The two execution-world skips are the Linux-only nsjail capacity/process-isolation cases; the boundary skips are Linux-only real nsjail Unix-proxy cases. Darwin has no `nsjail` binary or Linux rootfs, so these remain environment gates. The execution-provider suite also reported one test failure at its synchronous `assert.throws()` call for an asynchronous filesystem `readFile()`. A direct awaited probe observed `PilotDeckToolRuntimeError` for both outside read and write, while an inside-workspace write/read returned `ok`; this is a test-harness contract mismatch, not a passing nsjail or filesystem-isolation claim. MCP SSE handshake/discovery, bounded streamable-HTTP timeout, LSP stdio initialization/timeout, command-hook blocking/timeout, egress rejection, execution-world generation fencing, and selected tool-composition cases passed. No A issue row was added or closed; real nsjail, Linux rootfs, external provider/tool effects, browser, and deployment acceptance remain unverified.

## 2026-10-18 Oversized Transcript Read / Resume Split

The new read-side selector `--restore-too-large-only` creates a native JSONL transcript whose single line is 52,428,840 bytes, then exercises production `ProjectSessionStorage.restore()` and `createLocalGateway()` paths. The source reproducer exited **0** with:

```text
A-RESTORE-002-too-large-read-resume-split {"fileBytes":52428840,"restore":{"entries":0,"diagnostics":[{"code":"transcript_too_large","severity":"error"}]},"readMessages":0,"readError":null,"exportError":{"code":"SESSION_TRANSCRIPT_INVALID","message":"Cannot export a transcript with invalid entries."},"nativeManifestError":{"code":"SESSION_TRANSCRIPT_INVALID","message":"Cannot read a native archive with invalid entries."},"nativeEntriesError":{"code":"SESSION_TRANSCRIPT_INVALID","message":"Cannot read a native archive with invalid entries."},"submit":{"completed":true,"eventTypes":["turn_started","input_accepted","model_request_started","model_selection_changed","assistant_text_delta","assistant_block","turn_completed"]}}
```

This is a read-side split at the selected native/Gateway boundary: restore is diagnostically invalid and returns no entries; Web history silently exposes zero messages; export and both native archive reads fail closed; a subsequent Gateway turn still reaches `turn_completed` from the empty restored state. The result extends A-RESTORE-002 and M04 read/submit evidence without adding or closing a row. The oversized file, provider model, and session world are deterministic local fixtures; this does not establish behavior for real providers, remote persistence, process crash, Linux/nsjail, browser, or deployment paths.

## 2026-10-18 Restore-State Seed Selector

The focused `--restore-state-seed-only` selector exited **0** after running the in-memory mismatch, native seed matrix, and native domain-bypass probes:

```text
A-RESTORE-003 restore-state-mismatch {"firstSequence":1,"secondSequence":1,"secondParent":null,"readSequences":[1,1]}
A-RESTORE-003 native-seed-matrix [{"name":"behind","seed":{"sequence":0,"lastEntryId":null},"rawSequences":[1,1],"rawParents":[null,null],"diagnostics":[],"freshRestoreError":"Session event sequence must increase strictly: received 1 after 1."},{"name":"ahead","seed":{"sequence":2,"lastEntryId":"native-seed-1"},"rawSequences":[1,3],"rawParents":[null,"native-seed-1"],"diagnostics":[]},{"name":"foreign-parent","seed":{"sequence":1,"lastEntryId":"foreign-parent"},"rawSequences":[1,2],"rawParents":[null,"foreign-parent"],"diagnostics":[]}]
A-RESTORE-003 native-domain-bypass {"fileTypes":["turn_started","compaction_started","turn_result"],"fileSequences":[1,2,1],"readTypes":["turn_started","turn_result","compaction_started"],"readSequences":[1,1,2],"diagnostics":[],"freshRestoreError":"Session event sequence must increase strictly: received 1 after 1."}
```

The selector confirms the current contract at three layers. `SessionRuntime.restoreState()` changes sequence, parent and domain state without validating the loaded history; the native writer then persists duplicate sequence, sequence-gap, and foreign-parent records without read diagnostics; and resetting domain state allows a `turn_result` to bypass an open compaction bracket. A fresh runtime later rejects the duplicate log, but the selected raw read path can expose reordered entries and no diagnostic. This strengthens A-RESTORE-003 and M04 reload-seed evidence while remaining conditional on stale or unverified reload state; normal matching `ProjectSessionFactory.recreateSession()` behavior is still not claimed to fail. No issue row changes.

## 2026-10-18 Operation Ledger Recovery Matrix

The focused `--operation-ledger-only` selector exited **0** and the native operation-ledger suite passed **4/4**. Live writes reject a second unresolved terminal for the same operation, but two durable unresolved terminals replayed from JSONL still allow the later `SECOND` code to replace `FIRST`. The native reopen matrix records four boundaries: identical unknown replay preserves `FIRST`; unknown-to-known recovery returns the known completed terminal; known-to-unknown recovery keeps the known completed terminal; and a wrong stream append is rejected while the original durable stream remains recoverable. This is deterministic live/native JSONL evidence for A-OPLEDGER-001. It does not cover a real sidecar crash, cross-process late result, provider failure, or deployment path; the issue remains reproduced-open.

## 2026-10-18 M04 Commit / Restore Boundary Selector

The focused `--m04-commit-boundary-only` selector exited **0** and ran five existing source probes across the M04 submission path:

```text
A-RESTORE-001 {"afterRestore":{"sequence":1,"readEntries":0},"afterAppendSequences":[2]}
A-COMMIT-001 recovery-matrix conditional {"empty":{"confirmation":"entries","entries":1,"saveCalled":1},"partial":{"recoveredConfirmation":"entries","recoveredEntries":1,"saveCalled":0},"multiple":{"confirmation":"entries","entries":2,"saveCalled":0},"conflictingInput":{"saveCalled":0},"failedRetry":{"saveCalled":1}}
A-CHAIN-001 cycle-overflow {"restoreAccepted":true,"chainError":"RangeError"}
A-COMMIT-002 cross-session-operation-reuse {"saves":1,"sameReceipt":true,"sessions":["session-one"]}
A-COMMIT-002 native-cross-session-reuse {"live":{"saves":1,"sameReceipt":true,"sessions":["session-one"]},"reopened":{"recoveredEntries":1,"recoveredSaves":0,"conflictSaves":0,"sessions":["session-one"]}}
```

The selected evidence keeps the existing distinctions: legacy `InMemorySessionEventStore` restore updates runtime state but its read facade still sees zero entries; a partial or multi-entry callback is treated as recovered by any matching entry; a restored two-node parent cycle is accepted and overflows the chain builder; and writer-scoped operation IDs reuse the first session receipt both live and after native reopen. These are deterministic/local M04 contract probes. They do not establish a default native `ProjectSessionStorage` restore/read failure, a production multi-entry caller, crash-point atomicity, or provider/deployment behavior; A-RESTORE-001, A-COMMIT-001/002, and A-CHAIN-001 remain open/conditional.

## 2026-10-18 A-HOST-001 Direct Runtime Rerun

The focused `--host-precondition-only` selector still exits **0** with the bounded direct runtime reproduction:

```text
A-HOST-001 enabled-precondition-throw {"error":"precondition failed","eventTypes":[],"unitIds":[]}
```

The related host lifecycle/finalization focused tests pass **40/40**, covering normal paired invocation, session/setup/end settlement, unknown results, cancellation, cleanup, and unhandled execute failures. Those positives do not change the direct defect: `HostTurnUnitRuntime.dispatch()` evaluates `unit.enabled()` outside the invocation `try`, so a throwing precondition produces no `started`, `failed`, `skipped`, or `onFailure` record. The formal `createAgentSessionWithStorage` path still exposes no supported host-unit or `enabled()` injection seam; no native/Gateway reproduction is claimed. A-HOST-001 remains reproduced-open.

## 2026-10-18 M18/X14 Artifact / RecordKind Formal Selector

The focused `--m18-artifact-recordkind-only` selector exited **0** across four source probes:

```text
A-ARTIFACT-001 sampling-race {"hashCalls":2,"artifactSize":10,"actualSize":17}
A-RECORDKIND-001 factory-handle-native {"recordKinds":["assistant_message","tool_result_message"],"assistantMatches":[{"role":"assistant","text":"assistant-public-record-kind"}],"toolMatches":[],"diagnostics":[]}
A-ARTIFACT-001 native-persistence-failure {"liveArtifact":true,"durableTypes":["turn_started","accepted_input","turn_result"],"durableArtifactCount":0,"completed":true,"diagnostics":[]}
A-ARTIFACT-001 factory-shell-gateway-matrix [{"failure":"none","durableArtifactCount":1,"historyArtifacts":1,"registryState":"completed"},{"failure":"before-write","durableArtifactCount":0,"historyArtifacts":0,"registryState":"completed"},{"failure":"after-write","durableArtifactCount":1,"historyArtifacts":1,"registryState":"completed"}]
```

The formal factory/source/Gateway matrix uses actual Bash and native reopen. A pre-materialization file mutation leaves the artifact's sampled size/hash describing an older file; native JSONL search preserves assistant messages but omits tool-result matches; an artifact append failure leaves a live artifact and completed turn while the durable transcript has no artifact; and a post-write unknown is exposed as the same completed registry/history result as the control. These are deterministic local M18/X14/M04 boundaries and injected persistence cases. They do not establish physical filesystem acknowledgement, real provider/tool behavior, Linux/nsjail, browser, or deployment acceptance; A-ARTIFACT-001 and A-RECORDKIND-001 remain open/conditional.

## 2026-10-18 X09/M04/X11 Formal Steer Factory Rerun

The current `--steer-factory-only` selector exited **0** using production session factory, source stdio child, native JSONL, FileRunRegistry, GatewayServer, RemoteGateway, deterministic model output, and actual Bash during resumed runs. The three cases remain materially different:

```text
none: modelCalls=2, applied=[steer-1,steer-2], saved=[steer-1,steer-2], registry=completed, restoredOperation=terminal
before-write: modelCalls=1, applied=[steer-1], unapplied=[steer-2], operation=TRANSPORT_INTERRUPTED/result_unknown, registry=completed
after-write: modelCalls=1, applied=[steer-1], saved=[steer-1,steer-2], operation=AGENT_LOOP_RESULT_UNKNOWN, registry=interrupted
```

The resumed new run executes one Bash effect in each case. In the after-write case, the saved steer messages remain visible to SDK history but are excluded from resumed conversation input, which reports three incomplete-turn diagnostics; the old unknown operation remains unresolved. The same selector also reopens a slash/dash alias against the same native path: the alias fresh run executes Bash once, links a foreign parent, and mixes both logical session IDs without storage diagnostics. This is current local child-process/socket/native evidence for X09/M04/X11 ownership and recovery boundaries. It does not establish physical disk failure, real model/provider behavior, Linux/nsjail, or deployment acceptance; existing issue states remain unchanged.
## 2026-10-18 M01/M03/M04 Lifecycle Selector

The focused `--m01-m04-lifecycle-only` selector exited **0** across seven existing source probes:

```text
A-DISPOSE-001 transcript-close-skips-loop-dispose {"closeCalls":1,"loopDisposeCalls":0,"error":{"message":"transcript close failed"}}
A-DISPOSE-001 native-close-success {"loopDisposeCalls":1,"persistedTypes":["session_metadata"],"diagnostics":[]}
A-DISPOSE-001 jsonl-append-failure-close-boundary {"appendCalls":2,"physicalTypes":["session_metadata","session_metadata"],"physicalSequences":[1,1],"postCloseResolved":true,"restoreError":"Session event sequence must increase strictly: received 1 after 1."}
A-DISPOSE-001 factory-composition {"afterHandle":{"handleState":"disposed","storageDisposeCalls":1,"loopDisposeCalls":0},"afterSession":{"transcriptCloseCalls":1,"loopDisposeCalls":0,"error":{"message":"transcript close failed"}}}
A-DISPOSE-001 active-handle-native {"before":{"handleState":"active","abortObserved":false,"loopDisposed":0},"after":{"handleState":"disposed","abortObserved":true,"loopDisposed":0},"persistedTurnResults":[{"resultType":"aborted","stopReason":"aborted_streaming"}]}
A-STEER-001 injected-projection-failure-after-ack {"records":["insert:item-1","claim:item-1"],"remaining":[]}
A-STEER-001 native-projection-failure-after-ack {"closeEvents":[],"durableTypes":["turn_started","inbox_mutation","inbox_mutation","durable_message"],"mutations":["insert","claim"],"durableMessageCount":1}
```

The close failure path rejects before `TurnRunner` reaches the loop disposer, while the normal native JSONL path drains and disposes it. An injected append sink that writes before returning an error leaves the writer's in-memory cursor stale, so the next physical entry repeats sequence 1 and fresh restore rejects it; `close()` still resolves and a post-close append is silently resolved outside a commit scope. `AgentHandle.dispose()` aborts an active native turn and waits for the durable `aborted_streaming` result, but the injected loop disposer remains session-owned. For steer, the item is inserted, claimed, and its durable message is saved before projection throws; close emits no compensating applied/unapplied event, in both memory and native JSONL.

The related focused suites passed **17/17**, **23/23**, and **25/25**. These are deterministic/local ownership and ordering probes. They preserve A-DISPOSE-001 as conditional and A-STEER-001 as reproduced-open; they do not establish physical filesystem acknowledgement, process-kill cleanup, real provider/tool behavior, cross-process fencing, Linux/nsjail, browser, or deployment acceptance.

## 2026-10-18 M18/M04 Read / Metadata Selector

The focused `--m18-m04-read-metadata-only` selector exited **0** across ten existing source probes:

```text
A-META-001 {"liveTitle":"new","replayTitle":"old"}
A-META-001 native-jsonl-tail-race {"metadataEntries":[{"turnId":"metadata-old","title":"old"},{"turnId":"metadata-new","title":"new"},{"turnId":"metadata-tail","title":"old","isSnapshot":true}],"replayTitle":"old","diagnostics":[]}
A-META-002 {"savedTitle":"original","liveTitle":"changed","savedModel":"original","liveModel":"changed"}
A-USAGE-001 {"savedCost":0.5} projectedCost=undefined
A-USAGE-001 native-jsonl-reopen {"savedCost":0.5,"replayCost":undefined,"diagnostics":[]}
A-RESTORE-002-malformed-middle-still-runs {"diagnostics":[{"code":"transcript_line_invalid","line":2,"severity":"error"}],"restoredSequences":[1,2],"completed":true}
A-RESTORE-002-invalid-shape-read-export-split {"readMessages":1,"exportError":{"code":"SESSION_TRANSCRIPT_INVALID"},"nativeManifestError":{"code":"SESSION_TRANSCRIPT_INVALID"},"nativeEntriesError":{"code":"SESSION_TRANSCRIPT_INVALID"}}
A-RESTORE-002-validation-read-side-split [{"name":"duplicate-sequence","readMessages":2,"restoreError":"sequence_not_increasing"},{"name":"duplicate-entry-id","readMessages":2,"restoreError":"duplicate_entry_id"},{"name":"sequence-gap","readMessages":2}]
A-RESTORE-002-malformed-middle-checkpoint-still-matches {"diagnostics":[{"code":"transcript_line_invalid","line":2,"severity":"error"}],"checkpointAsOf":2,"restoredSequences":[1,2],"projectedTitle":"second","nextSequence":3}
A-RESTORE-002-malformed-trailing-still-restores {"diagnostics":[{"code":"transcript_line_invalid","line":3,"severity":"error"}],"restoredSequences":[1,2]}
```

The metadata probes show that a concurrent tail can append an old snapshot after a newer title, so live state is `new` while replay is `old`. `record()` clones the saved candidate but merges the caller-mutated candidate into live state, including nested `titleModel`. Raw `turn_result.usage.nativeCost` survives native JSONL and the web-history projection but is absent from the ordinary transcript summary projection. The restore probes show a stronger read/submit split: malformed or invalid-shape lines return valid partial history, duplicate sequence/entry-id logs are readable before `SessionRuntime.restore()` rejects them, and a malformed middle line does not prevent Gateway submission. Export and native archive fail closed, but an interior error still leaves a matching checkpoint and allows the next sequence append.

Formal focused tests passed **37/37**: metadata **21/21**, transcript/read-side **4/4**, checkpoint and restore **8/8**, and usage **4/4**. The selector also emitted an optional title-generation `provider_error` from the deterministic fixture because its model runtime lacks `complete`; the assertion path still completed and this log is kept separate from the A findings. These results remain deterministic/local evidence and do not establish physical storage, crash recovery, real provider/tool, cross-process, Linux/nsjail, browser, or deployment behavior. A-META-001/002, A-USAGE-001, and A-RESTORE-002 remain open/reproduced-open.

## 2026-10-18 M01-M04 Recorder / Compaction Selector

The focused `--m01-m04-recorder-compaction-only` selector exited **0** across nine existing source probes:

```text
A-RECORDER-001 partial-tool-batch {"entries":["turn_started","step_started","model_request","tool_call","tool_call","tool_result:call-1"],"toolResultWrites":3,"retryError":{"code":"tool_result_without_call"}}
A-RECORDER-001 native-jsonl-partial-tool-batch {"writes":2,"restoredToolResults":["call-1"],"retryError":{"message":"Durable turn turn-recorder-jsonl has not started."}}
A-RECORDER-001 native-shell-side-effect-matrix before/after-write effects=["shell-call-1","shell-call-2"]
A-RECORDER-001 full-loop-shell-failure-matrix before/after-write/after-write-tool-unknown
A-RECORDER-001 factory-stdio-gateway-matrix missing-outcome=>completed, explicit outcome=>result_unknown
A-RECORDER-001 suffix-close-interleave {"toolResultWrites":3,"closeError":"close persistence failed","canCloseAfterFailure":false}
A-COMPACT-001 injected-unknown {"result":"failed","terminal":"error"}
A-COMPACT-001 native-unknown-after-replacement {"result":"failed","terminal":"error","diagnostics":[]}
A-COMPACT-001 gateway-terminal-projection {"completionReason":"model_error","registryState":"completed"}
```

The recorder probes separate execution effects from durable result certainty. Both Bash commands execute once and both tool results may be physically present, but a before-write failure leaves only the first durable result and an after-write unknown leaves an open/failed step or fabricated model-visible errors. A fresh recorder cannot reconstruct the original open turn from the partial native log; retrying the whole batch is rejected as `tool_result_without_call`, while retrying only a suffix can still fail because the new recorder has no durable turn/open-step state. In the full loop, a `CommitResultUnknownError` is consumed by the tool stage and converted to ordinary error blocks; the loop then completes. A response carrying only `AGENT_LOOP_RESULT_UNKNOWN` without `outcome` is likewise converted by the source stdio/Gateway path. Adding `outcome=result_unknown` or the canonical final envelope stops the next model call and preserves an interrupted/result_unknown operation.

Manual compaction shows the same boundary: an after-append `CommitResultUnknownError` records `compaction_failed` and an error turn result, and the Gateway projects the returned failure as `turn_completed` with `model_error` and registry `completed`. This does not prove a safe replacement commit or a known failure. The related focused tests passed **16/16** for compaction/lifecycle and **54/54** for tool-batch/domain recovery. The sidecar unknown/recovery combination passed **5/15**; eight direct unknown cases and two resume cases failed their expected rejection/success assertions in the current worktree. Those failures are retained as cross-group fixture/contract drift and are not silently counted as A passes. All results are deterministic/local or injected persistence evidence; physical storage, real provider/tool, crash-point, cross-process, Linux/nsjail, browser, and deployment behavior remain unverified. A-RECORDER-001 and A-COMPACT-001 remain open/conditional.
## 2026-10-18 M04 Projection / Recovery Selector

The focused `--m04-projection-recovery-only` selector exited **0** across nine existing source probes:

```text
A-PROJ-001 injected-diagnostic-failure {"committed":1,"snapshot":{"asOfSequence":1,"values":{"bad":0,"good":0}}}
A-PROJ-001 checkpoint-stale-cell-watermark {"errors":["bad:bad reduce","bad:bad reduce"],"snapshot":{"asOfSequence":2,"values":{"bad":0,"good":0}},"checkpoint":{"asOfSequence":2,"cellWatermarks":{"bad":-1,"good":-1}}}
A-PROJ-001 checkpoint-cross-process-watermark-regression {"childCodes":[0,0],"finalAsOfSequence":1,"finalTitle":{"title":"sequence-1"}}
A-PROJ-001 checkpoint-save-failure-retains-old {"firstAsOfSequence":2,"afterFailureProjectionSequence":4,"retainedAsOfSequence":2,"retainedCounter":{"value":2}}
A-PROJ-001 registry-cold-replay-mutable-context {"callerEntryAfter":"mutated-by-reducer","first":{"seen":["caller-mutated-result"]},"second":{"seen":["mutated-by-reducer"]}}
A-REGISTRY-001 injected-listener-failure {"error":"listener boom","definitions":[{"name":"throwing-register","version":1}],"listenerActive":true}
A-HYDRATE-001 injected-partial-hydrate {"error":"hydrate boom","snapshot":{"asOfSequence":1,"values":{"good":{"count":1}}}}
A-REPLACE-001 malformed-journal-ambiguity {"committed":1,"failures":[],"acceptedTurnIds":["turn-3"]}
A-REPLACE-001 cross-process-recovery-race {"childCodes":[0,0],"recoveries":[{"rolledBack":1,"cleaned":1},{"rolledBack":1,"cleaned":1}],"acceptedTurnIds":["turn-1"],"diagnostics":[]}
```

The projection probes show that an isolated cell error can leave the global `asOfSequence` ahead of every cell watermark, and that a checkpoint binding can persist stale cell state under the newer global watermark. Two independent checkpoint writers can finish cleanly while an older sequence wins on disk. A save failure retains the old checkpoint while live projection advances. Cold replay passes caller-owned entry/state references to a custom reducer, a listener failure leaves the new definition registered and active, and hydrate failure leaves the earlier rebuilt cells and new watermark in place. Replacement recovery is more severe: a present but malformed journal is treated as absent, so the legacy fallback commits from unrelated `turn-3`; concurrent workers have no durable exactly-once fence and remain scheduler-sensitive even when this run rolled both back.

Formal projection/registry/checkpoint tests passed **18/18** and domain/write-coordinator tests passed **11/11**. The publication/recovery suite passed **20/22**; the two failures are the same settled/unknown sidecar resume drift recorded in the recorder selector. These are deterministic/local or injected persistence probes and do not establish production cache repair, physical disk recovery, provider behavior, process-crash atomicity, cross-process fencing, Linux/nsjail, browser, or deployment acceptance. A-PROJ-001, A-REGISTRY-001, A-HYDRATE-001, and A-REPLACE-001 remain open/conditional.

## 2026-10-18 M04 Storage / Scope / Fork Selector

The focused `--m04-storage-scope-fork-only` selector exited **0** across eight existing source probes:

```text
A-M04-X11-X14-async-adapter {"external":true,"mainEntries":["accepted_input","assistant_message"],"sidechainEntries":["accepted_input"],"artifact":"artifact-body","listed":["web:async-main"],"has":true}
A-SCOPE-001 ownership-child-transcript-boundary {"injectedScopeStateBeforeDispose":"active","injectedScopeStateAfterDispose":"active","ownedReconnectDisposals":1,"parentTranscriptTypes":["turn_started"],"childSessionIds":["child-scope"]}
A-PERSIST-001 jsonl-ack-loss {"durableSequences":[1,1],"restoreError":"sequence_not_increasing"}
A-SESSIONPATH-001 native-session-path-collision {"samePath":true,"rereadSessionIds":["channel/a","channel-a"],"diagnostics":[]}
A-SESSIONPATH-001 native-subagent-path-collision {"samePath":true,"rereadSessionIds":["child/a","child-a"],"diagnostics":[]}
A-SESSIONPATH-001 native-session-path-delete-collision {"samePath":true,"deleteOutcome":"resolved","afterSlash":false,"afterDash":false}
A-SESSIONPATH-001 native-recorded-foreign-identity {"loaded":["session-a","session-b"],"restored":["session-a","session-b"],"diagnostics":[]}
A-M04-fork-boundaries {"concurrentStates":["EEXIST","fulfilled"],"malformedDiagnostics":["transcript_line_invalid"],"copyFailure":"ENOTDIR","partialTargetRemoved":true}
```

The async adapter uses the selected external store for primary, sidechain, artifact, list, and delete operations; its child writer records only the child session's events. An injected parent `AgentRuntimeScope` remains active after child bundle disposal, while an explicitly owned reconnect provider is disposed once. The native JSONL acknowledgement-loss control still produces two durable sequence-1 entries and fresh restore rejects them. Native path sanitization remains non-injective for primary and subagent IDs; delete removes both logical views, and the compatibility recorded-entry path accepts a foreign session envelope without diagnostics. Fork publication is exclusive, malformed copied sidechains remain diagnostically invalid, and an `ENOTDIR` auxiliary copy failure removes the partial target.

## 2026-10-18 Async Transcript Adapter Read/Fork Fault Selector

The existing `--m04-storage-scope-fork-only` selector was extended with one host-store read/fork fault probe and exited **0**. Its output was:

```text
A-M04-X11-X14-async-adapter-read-faults {"listed":["web:valid"],"copyError":"Cannot copy fork sidechain transcript .../web:source/subagents/child-broken.jsonl: broken sidechain payload","targetSidechainIds":[],"targetPrimaryEntries":0}
```

The adapter's `listSessions` path filtered the empty and error-diagnostic index records, while recursive sidechain copy rejected an error-diagnostic source before writing a target payload. This is deterministic in-memory host-store evidence only; it does not establish real index/provider semantics, cross-process atomicity, concurrent fork fencing, physical storage behavior, or deployment acceptance. No issue row was added or closed; the 26-row ledger remains 17 reproduced-open and 9 conditional-contract-gap.

## 2026-10-18 M04/X11 Gateway Event Sink / Replay Interleave Selector

The focused `--gateway-event-sink-replay-only` selector exited **0** against the production `GatewayTurnEventCoordinator` and `GatewayTurnReplayStore`. Its output was:

```text
A-M04-X11-gateway-event-sink-replay-interleave {"emitError":{"message":"live sink unavailable"},"afterSinkFailure":{"active":true,"sessionKey":"web:event-interleave","runId":"run-old","events":[{"type":"assistant_text_delta","text":"old-live","runId":"run-old"}]},"oldTaggedLate":true,"newUntagged":true,"newEvents":[{"type":"assistant_text_delta","text":"old-tagged-late","runId":"run-old"},{"type":"assistant_text_delta","text":"new-untagged","runId":"run-new"}],"afterNewRun":{"active":true,"sessionKey":"web:event-interleave","runId":"run-new","events":[{"type":"assistant_text_delta","text":"old-tagged-late","runId":"run-old"},{"type":"assistant_text_delta","text":"new-untagged","runId":"run-new"}]},"lateAfterTerminal":false,"terminalSnapshot":{"active":false,"sessionKey":"web:event-interleave","runId":"run-new","events":[{"type":"assistant_text_delta","text":"old-tagged-late","runId":"run-old"},{"type":"assistant_text_delta","text":"new-untagged","runId":"run-new"}],"terminal":true}}
```

The first `emit()` writes the replay buffer before invoking the live sink; a sink exception reaches the caller while the event remains in the active replay snapshot. After a new run starts for the same session key, an explicitly old-tagged late event is accepted by the new sink and stored in the new replay, while an untagged event receives the new run id. Terminal retention then rejects later events. This is process-local live/replay evidence for M04/X11 event ownership and run fencing; it does not establish durable transcript or registry facts, WebSocket reconnect behavior under this exact sink fault, cross-process fencing, real provider/tool, Linux/nsjail, browser, or deployment acceptance. No issue row was added or closed; the ledger remains 26 rows, 17 reproduced-open and 9 conditional-contract-gap.

## 2026-10-18 M04/X01/X07/X08/X11 Cross-Process Operation Ledger Selector

The focused `--operation-ledger-cross-process-only` selector seeded one native `agent_loop_operation_started` and `agent_loop_operation_accepted`, then launched two independent Node children. Both children restored the same operation and concurrently wrote different `result_unknown` terminals. The selector exited **0** with:

```text
A-M04-X01-X07-X08-X11-operation-ledger-cross-process {"exits":[{"code":0,"signal":null},{"code":0,"signal":null}],"childResults":[{"ok":true},{"ok":true}],"rawSequences":[1,2,3,3],"rawOperationCodes":["CHILD_A","CHILD_B"],"rawDiagnostics":[],"restoreError":{"code":"sequence_not_increasing","message":"Session event sequence must increase strictly: received 3 after 3."},"restoredEntries":4}
```

Both independent writers accepted their own unresolved terminal because `SessionAgentLoopOperationLedger` fencing is instance-local and native JSONL append sequencing is not cross-process serialized. The raw reader reports no diagnostics even though the terminal entries share sequence 3; a fresh native restore rejects the transcript before a durable ledger can choose a winner. This extends A-OPLEDGER-001 from replay conflict semantics to real local multi-process write fencing. It does not establish a process crash during append, physical disk failure, provider/backend behavior, Linux/nsjail, browser, or deployment acceptance. No issue row was added or closed.

Focused controls: `session-operation-ledger.spec.ts` **4/4** and TCP sidecar transport **13/13** passed. `sidecar-client.spec.ts` was **60/61**; the single failure was an environment/build artifact import for missing `dist/ui/server/routes/messages.js`, retained separately and not counted as an A pass.

## 2026-10-18 M18/X14 Cross-Process Artifact Collector Selector

The focused `--m18-artifact-recordkind-only` selector was extended with two independent Node child processes sharing one workspace. Both children started `FileArtifactCollector` before either mutation, synchronized their writes and `finish()` calls, and exited **0**. The new output was:

```text
A-M18-X14-artifact-cross-process-collector {"exits":[{"code":0,"signal":null},{"code":0,"signal":null}],"results":[{"paths":["child-a.txt","child-b.txt"],"sources":["workspace_diff","workspace_diff"]},{"paths":["child-a.txt","child-b.txt"],"sources":["workspace_diff","workspace_diff"]}]}
```

The in-process collector map cannot coordinate across process boundaries: each collector's workspace diff includes both child files, even though each process performed only its own write. This contrasts with the same-workspace in-process control, where explicit tool-reported paths remain isolated. The result is real local multi-process filesystem evidence for M18 artifact attribution; it does not establish transcript append, Gateway delivery, physical crash, real provider/tool, Linux/nsjail, browser, or deployment semantics. A-ARTIFACT-001 remains conditional and no issue row was added or closed.

## 2026-10-18 M01-M04 AgentHandle Queue / Maintenance Lifecycle Selector

The focused `--agent-handle-queue-maintenance-only` selector exited **0** with a minimal `AgentHandle` session double. Its output was:

```text
A-M01-M04-agent-handle-queue-maintenance {"afterFailure":{"first":{"itemId":"item-first","turnId":"turn-first"},"errors":[{"message":"queued stream unavailable","itemId":"item-first"}],"pending":["item-first"],"idle":"active"},"afterWake":{"pending":[],"submits":["submit:item-first","submit:item-first","submit:item-second"]},"afterDispose":{"state":"disposed","pending":[],"calls":["enqueue:item-first","submit:item-first","enqueue:item-second","submit:item-first","submit:item-second","enqueue:item-blocked","discard:agent_disposed"]}}
```

The first queued stream failure leaves the accepted item pending and blocks the pump; a later follow-up clears the block and retries the original item before the later item. A follow-up already admitted into the `admissionTail` can pass its active check and finish enqueue after disposal has crossed the handle cutoff; disposal then discards the pending item. Maintenance reserved behind that admission is cancelled and never runs, and the handle converges to `disposed` with an empty queue. This is a deterministic lifecycle/ordering probe of `AgentHandle` only; it does not establish durable discard atomicity, process-kill cleanup, physical storage, real provider/tool, cross-process, Linux/nsjail, browser, or deployment behavior. No issue row was added or closed; the ledger remains 26 rows, 17 reproduced-open and 9 conditional-contract-gap.

2026-10-18 M18/X14 Gateway tool-result artifact path selector：`--m18-gateway-artifact-path-collision-only` 让两个不同逻辑标识（`session/a`/`session-a`、`turn:a`/`turn-a`、`tool:a`/`tool-a`）经过 `GatewayToolResultArtifactStore.safePathPart()`。两次 `persist()` 返回完全相同的 advisory path，第二次异步写入最终覆盖第一次内容：`samePath=true`、`finalContent="second-result"`、`writeCount=2`。这是本机真实文件写入与生产 store 实现的路径碰撞证据，补强 A-ARTIFACT-001 的 M18→X14 归因边界；它不证明 canonical transcript 丢失、Gateway registry failure、crash recovery、real provider/tool、Linux/nsjail、browser 或 deployment，问题保持 conditional。

2026-10-18 M04/X11 user-dialog journal cross-process selector：`--m04-user-dialog-journal-cross-process-only` 启动 12 个独立 Node child，同时调用正式 `GatewayUserDialogJournal.record()` 写入同一 `session.jsonl.dialogs.json`。12 个 child 均 exit 0；不同调度下 fresh recovery 只保留 2–3/12 个 request（本次输出为 `retainedCount=3`、`lostRequestIds=9`）。该 fallback journal 的同步 read-modify-write 没有跨进程锁；它与带 per-session lock 的 opt-in `FileGatewayUserDialogStore` 是不同 owner/path。证据说明 M04 Gateway restart/recovery dialog journal 在多进程并发 request 下会丢 durable pending dialogs，补强现有 Gateway/X11 conditional boundary；不覆盖 host store path、真实进程崩溃、物理磁盘、provider、Linux/nsjail、浏览器或 deployment，未新增 issue。

2026-10-18 M04/X11 completion-fence/interaction/replay focused rerun：命令同时运行 `gateway-turn-completion-fence.spec.ts`、`active-turn-snapshot.spec.ts`、`gateway-turn-event-coordinator.spec.ts`、`gateway-interaction-coordinator.spec.ts` 与 `interaction-reconnect.spec.ts`，结果 **28 pass、0 fail、0 cancelled、0 skipped**。`GatewayTurnCompletionFence` 的 exact-handle wait/cancel/complete、new-run replacement、stale abort 和 late terminal suppression 均有断言；replay store 的 bounded frames/bytes、status-only clone omission、terminal retention/expiry 与 new-run reset 均有断言；interaction coordinator/bus/reconnect 的 stale binding、pending replay、lease/permission/elicitation disposal 均有断言。该组合仍是 deterministic local/loopback evidence，不覆盖 provider crash、跨进程 late result、physical disk、Linux/nsjail、browser 或 deployment。

2026-10-18 M04/X11 Gateway replay record-after-terminal selector：`--m04-gateway-replay-record-after-terminal-only` 先 retain terminal，再调用公开 coordinator `emit()` 与内部 `record()`。`emitAccepted=false` 且 live sink 无事件，但 terminal snapshot 仍包含 `before` 与迟到的 `late-record`。原因是 `GatewayTurnEventCoordinator.record()`/`GatewayTurnReplayStore.record()` 没有 active/terminal guard，而 `emit()` 单独检查 sink。该结果固定 process-local replay mutation 边界；它不证明当前生产 caller 会在 terminal 后走 `record()`，也不覆盖 durable registry/transcript、crash、跨进程、real provider、Linux/nsjail、browser 或 deployment，未新增 issue。

Formal storage/read/provider tests passed **12/12**, scope/runtime-bundle tests **26/26**, and event/persistence/fork tests **16/16**. These controls establish normal provider ownership and selected cleanup ordering only; they do not establish native crash-point atomicity, physical storage semantics, production sidechain callers, cross-process locking, real provider/tool, Linux/nsjail, browser, or deployment acceptance. A-PERSIST-001 and A-SESSIONPATH-001 remain open/conditional.
## 2026-10-18 M18 prompt-suggestion terminal ordering selector

The focused `--m18-prompt-suggestion-terminal-only` selector exited **0** against the production `TurnRunner` with an `InMemoryTranscriptWriter`. The prompt-suggestion generator was held after the model loop had yielded its successful `turn_completed` result:

```text
A-M18-prompt-suggestion-blocks-terminal {"beforeRelease":{"eventTypes":["turn_started","input_accepted","user_prompt_submitted"],"durableTypes":["turn_started","accepted_input"],"hasTurnResult":false,"hasTurnCompletedEvent":false},"afterRelease":{"eventTypes":["turn_started","input_accepted","user_prompt_submitted","prompt_suggestion","turn_completed"],"durableTypes":["turn_started","accepted_input","turn_result"],"suggestion":"Continue by checking the completed change","turnResult":"success"}}
```

`runExecution()` awaits `generatePromptSuggestion()` before returning the result to host finalization, so a slow or never-settling post-turn provider delays durable `turn_result` and the terminal event even after the model execution has completed. This is distinct from the existing rejection control, where a failed suggestion is swallowed and the completed turn proceeds; it is deterministic process-local evidence of an M18-to-M03/M04 ordering contract. No issue row was added, and real provider, crash, cross-process, Linux/nsjail, browser, and deployment behavior remain unverified.

## 2026-10-18 M18 prompt-suggestion dispose interleave selector

The focused `--m18-prompt-suggestion-dispose-only` selector exited **0** using the formal `AgentSession` wrapper, `TurnRunner`, and native `JsonlTranscriptWriter`:

```text
A-M18-prompt-suggestion-late-after-dispose {"eventTypes":["session_started","setup_completed","turn_started","input_accepted","user_prompt_submitted","prompt_suggestion"],"providerAbortedOnEntry":false,"suggestionCount":1,"turnCompletedCount":0,"durableTypes":["turn_started","accepted_input"],"diagnostics":[],"sessionStatus":"aborted","drainError":"Durable turn turn-prompt-suggestion-dispose has not started."}
```

`AgentSession.dispose()` aborts the turn and `TurnRunner.dispose()` closes the writer, but the suggestion provider is not retained as cancellable runner state. A provider that ignores the signal can therefore return after disposal and publish a stale suggestion before terminal finalization attempts a closed writer. The old run has no durable terminal result, while the session reports `aborted`; this is a teardown/order boundary extending A-DISPOSE-001. It is local deterministic evidence only and does not establish real provider cancellation, process-kill, cross-process, Linux/nsjail, browser, or deployment semantics.

## 2026-10-18 M18 title provider synchronous-throw selector

The focused `--m18-title-provider-sync-throw-only` selector exited **0**:

```text
A-M18-title-provider-sync-throw {"modelCalls":0,"eventTypes":["turn_started","input_accepted","user_prompt_submitted","agent_status","turn_failed","turn_completed"],"durableTypes":["turn_started","accepted_input","session_metadata","agent_status_message","turn_result","session_metadata"],"result":"error","resultStopReason":"model_error","diagnostics":[]}
```

The injected `SessionTitlePort.generate()` throws synchronously before the model is called. `TurnRunner` sends that exception through the main error-finalization path: `turn_failed` is followed by `turn_completed`, the durable result is `error/model_error`, and metadata/status tails remain present without diagnostics. This differs from the native title adapter's async catch-to-`null` fallback and strengthens the M18 provider-contract to M03 error-finalization boundary. The result is deterministic/local evidence only and adds no issue row.

## 2026-10-18 M04 native JSONL child-kill/reopen selector

The focused `--m04-native-jsonl-child-kill-only` selector exited **0** against the production `JsonlSessionPersistence` and `SessionRuntime` in two independent child processes:

```text
A-PERSIST-001/A-RESTORE-002 native-jsonl-child-kill-recovery {"beforeChild":{"phase":"before-append","exit":{"code":null,"signal":"SIGKILL"}},"beforeRecovery":{"rawSequences":[1],"rawDiagnostics":[],"recoveredSequence":2,"finalSequences":[1,2],"finalTitles":["first","recovered"]},"afterChild":{"phase":"after-physical","exit":{"code":null,"signal":"SIGKILL"}},"afterRecovery":{"rawSequences":[1,2],"rawDiagnostics":[],"recoveredSequence":3,"finalSequences":[1,2,3],"finalTitles":["first","second","recovered"]}}
```

The first child is killed while paused before its next append, so reopen sees only the seed entry and the next runtime continues at sequence 2. The second child restores the seed, writes the complete second JSONL line, then pauses before the persistence wrapper returns; after `SIGKILL`, reopen retains both lines and continues at sequence 3. Both raw reads report no diagnostics. This is actual local child-process termination at two known JSONL boundaries. It does not cover a partial line, fsync/power-loss or physical-storage corruption, host crash, real provider/tool behavior, Linux/nsjail, browser, or deployment acceptance; it supplements A-PERSIST-001/A-RESTORE-002 without adding an issue.

## 2026-10-18 M04/X11 storage-provider and generation controls

The source-focused ownership subset passed **12/13** tests under Node 22.23.3: project storage-provider/catalog/Gateway routing and fail-closed catalog behavior, execution-world composition, and stale-generation response fencing all passed; one provider hot-update test was skipped because it is Linux-only. The checkout reported pnpm 11.25.0 while the repository documents pnpm 10.32.1, so this is source-test evidence under the available Node runtime, not a clean toolchain acceptance. These controls confirm selected provider ownership and local generation fencing only; they do not cover native crash-point atomicity, cross-process locking, real provider/tool behavior, Linux/nsjail, browser, or deployment acceptance. Existing issue states remain unchanged.

## 2026-10-18 external module and StaffDeck/SOP composition rerun

The current-source external composition subset was rerun with `pnpm exec tsx --test`:

```text
tests/composition/external-session-e2e.spec.ts                         3 pass
tests/composition/external-sidecar-sop-session-e2e.spec.ts             1 pass, 3 environment-blocked failures
total                                                                  4 pass, 3 fail
```

The three external Model/Tool/Context/Skill/Knowledge Gateway cases completed. The SOP/sidecar file's required-tool rejection also completed. The three formal approval/handoff scenarios stopped in `createFormalApprovalFixture()` before starting the business path because `STAFFDECK_SOP_ROOT` was unset; the failure was `Formal approval runner requires STAFFDECK_SOP_ROOT (locked StaffDeck checkout)`. No StaffDeck approval, handoff, real provider, browser, or deployment result is claimed. This refreshes the existing cross-group environment gate and leaves all 26 issue statuses unchanged.

The same SOP/sidecar file was rerun with the available clean checkout explicitly supplied as `STAFFDECK_SOP_ROOT=/Users/a1/.codex/worktrees/standalone-alpha1-20261013/StaffDeck`. The required-tool rejection passed, but all three formal approval/handoff cases reached bootstrap and then stopped at `better-sqlite3`: the native module was compiled for `NODE_MODULE_VERSION 141`, while Node `v22.23.3` requires `127` (`ERR_DLOPEN_FAILED`). No approval, handoff, StaffDeck business, real provider, browser, or deployment result is claimed. This separates the missing-variable gate from the external checkout's native ABI gate; the cross-group acceptance remains pending.

## 2026-10-18 Gateway deployment/lifecycle and authenticated receiver rerun

The current source subset passed **20/20** with no skips or failures:

```text
local-gateway-agent-loop-deployment.spec.ts  5/5
local-gateway-lifecycle-bundle.spec.ts       2/2
project-session-runtime-bundle.spec.ts       1/1
pilotdeck-server-bootstrap-bundle.spec.ts    4/4
pilotdeck-server-shutdown-bundle.spec.ts     2/2
gateway-server-binding.spec.ts                5/5
gateway-ws-client-disconnect.spec.ts          1/1
```

The cases exercised TCP and stdio sidecar host/tool delegation, child abort and stream replay without duplicate host effects, lifecycle drain and provider disposal, bootstrap rollback/commit, shutdown ordering and aggregate cleanup, non-loopback/token admission, authenticated SDK WebSocket access, wrong-token rejection, and existing/late disconnect observers. These are current local source and loopback composition facts; sidecar servers and model/tool implementations are deterministic fixtures. They do not establish production deployment, real provider or external-tool effects, Linux/nsjail isolation, power-loss durability, or cross-process session ownership. No issue status changed.

## 2026-10-18 HTTP module runtime contract rerun

The current source run of `http-module-runtime.spec.ts` plus `runtime-ports.spec.ts` produced **19 pass, 3 fail, 0 skip** for the HTTP module file and **3/3 pass** for composed ToolPorts. The three failures are current Tool timeout and post-dispatch disconnect cases raising `RESULT_UNKNOWN` from `hostToolPort.ts:324` while the tests expect projected error results, plus Tool cancellation raising `Module request was cancelled.` while the test expects `Tool execution cancelled`. Model timeout/disconnect/stream cancellation, Context cancellation/disconnect, protocol envelope rejection, Skill/Knowledge disconnect, and domain operations passed. This is adjacent Tool test/contract drift around structured unknown and cancellation semantics, not a new A production issue; no issue status changed.

## 2026-10-18 real model/nsjail and legal-data E2E gates

The focused `session-sandbox-model-smoke.spec.ts` selector was **1 skip** on Darwin because the test requires a Linux rootfs/nsjail environment and `PILOTDECK_ACCEPTANCE_MODEL_URL`. The focused `legal-data-loop-real.spec.ts` selector was also **1 skip** because it requires `PILOTDECK_RUN_REAL_LEGAL_E2E=1` and `PILOTDECK_E2E_API_KEY`. Neither selector reached a model call, legal-data upload, agent turn, or subagent turn. These are explicit environment gates, not passes or failures; real model, Linux/nsjail, legal-data, browser, and deployment acceptance remain unverified and all issue states remain unchanged.

## 2026-10-18 M04 compaction and registry source-vs-built process gate

The current-source rerun of `tests/session/compact-snapshot-crash.spec.ts` plus `tests/agent/session/native-compaction-process-recovery.spec.ts` produced **8 pass, 1 fail**: all eight compact snapshot cases passed, while the native child-process recovery case timed out before the source worker created `before.before-commit.ready.json`. The source result therefore does not establish child-kill compaction recovery. The same built worker-backed case, run from `dist/tests/agent/session/native-compaction-process-recovery.spec.js`, passed **1/1**, covering before/after commit termination, summary failure/cancellation, reopen, and continuation recovery. This is built-artifact evidence only; source worker parity remains unresolved and no production code or test was changed.

The current-source `tests/gateway/run-registry.spec.ts` rerun produced **9 pass, 3 fail**. The ordinary persistence, duplicate replay, terminal fencing, injected registry-failure, and observer cases passed. The three process cases were source-entry limitations: concurrent-process and live-owner cases timed out waiting for ready markers, while restart failed because `tests/gateway/run-registry-restart-worker.js` is absent. The corresponding built `dist/tests/gateway/run-registry.spec.js` process subset passed **3/3** (concurrent mutation, restart interruption, and live-owner handoff). Built and source results are kept separate; neither establishes current-source worker parity, real provider/tool, Linux/nsjail, browser, or deployment acceptance.

The source `native-approval-session-resolver.spec.ts` and `session-transcript-restore-e2e.spec.ts` composition checks passed **4/4** together: native approval owner admission/actor and credential checks, and portable transcript restore into a fresh durable session. They are deterministic local/native composition evidence and do not establish StaffDeck business approval, real provider, crash-point, Linux/nsjail, browser, or deployment behavior. All 26 issue states remain unchanged.

## 2026-10-18 current-source M04 data-plane and X08 replacement rerun

The focused current-source rerun passed **17/17**: `project-session-data-plane.spec.ts` (4/4), `project-session-write-coordinator.spec.ts` (2/2), `session-list-large-input.spec.ts` (7/7), `gateway-turn-replacement-coordinator.spec.ts` (3/3), and `send-after-tools.spec.ts` (1/1). The cases confirm explicit data-plane precedence and fail-closed capability absence, same-session writer serialization with release after failure, large inline metadata/title recovery and search parity, Gateway replacement reservation/delegation, and one accepted tool-followed-by-model/Auto sequence with session release. This is current source deterministic evidence only; it does not cover cross-process writer fencing, crash-point atomicity, real provider/tool effects, Linux/nsjail, browser, StaffDeck/SOP, or deployment acceptance. No issue was added, closed, or downgraded.

## 2026-10-18 current-source X11/X14 receiver and interaction rerun

The focused current-source receiver set passed **26/26**: user-dialog file store/journal **5/5**, Gateway tool-result artifact store and preview **6/6**, elicitation audit, hook projection, interaction contract/profile **13/13**, and bridge WebSocket interaction reconnect **2/2**. The file store cases cover locked persistence, answer handoff, lease expiry, and pending journal recovery; they are separate from the fallback `GatewayUserDialogJournal` multi-process loss probe already recorded above. Artifact cases cover bounded live previews and configured filesystem delegation. Elicitation/hook/profile cases cover payload redaction, unfinished-audit rejection, session filtering, fail-closed profiles, generation overrides, and capability-scoped external loop identity. The bridge cases exercise terminal question/permission replay through an actual loopback WebSocket reconnect. Several profile/hook cases log title-provider `fetch failed` retries and `provider_error` title fallback while still satisfying their deterministic assertions; this is failure-path evidence, not real-provider success. The set remains local/source/loopback evidence and does not establish physical durability, cross-process journal repair, real external provider/tool behavior, Linux/nsjail, browser, StaffDeck/SOP, or deployment acceptance. No issue state changed.

## 2026-10-18 M04/X14 host-owned async SDK storage composition rerun

The focused `tests/sdk/agents-e2e.spec.ts` async-store composition passed **3/3** in current source and again **3/3** from the built artifact for host-owned file-history checkpoint backup restore, primary transcript resume/projection with replacement recovery and delete/restore, and recursive sidechain/file-history/tool-result fork copying. These are stronger Gateway/SDK compositions than the in-memory adapter probe, but the stores remain deterministic test adapters and do not establish remote-provider atomicity, crash recovery, or cross-process fencing.

The companion external tool-result payload test failed in both current source and built artifact at the same assertion: the restored tool read produced an empty preview instead of matching `restart tool-result marker`. The test did not reach its later missing-payload/delete assertions. Because the failure reproduces across source and built layers, it is recorded as an unresolved adapter/fixture composition boundary, not silently treated as either a product defect or a pass; no new issue row is added. Real external tool effects, physical storage, Linux/nsjail, browser, StaffDeck/SOP, and deployment acceptance remain unverified.

2026-10-18 M01/M04 uncovered-owner focused verification: current-source lifecycle/compaction suites passed **17/17** (AgentHandle/registry 4/4, Gateway manual-compaction coordinator 2/2, `/compact` command 5/5, operation-deadline 6/6); selected session-catalog/provider routing passed **5/5**. These checks cover admission-tail and queued-pump retry/blocking, maintenance cancellation and disposal aggregation, Gateway busy/deadline/invalid-command projection, timeout status persistence, and host-owned catalog delegation with limit/offset routing. A broader SDK name-filtered run reached the host-owned checkpoint restore case, then hit the existing context-usage assertion; that failure is retained as adjacent test/contract drift and is not counted as async-adapter evidence. No issue status changed. Real provider, cross-process, crash-point, Linux/nsjail, browser, StaffDeck/SOP, and deployment gates remain pending.

2026-10-18 M04/X11 non-cooperative compaction timeout selector：`--m04-compaction-noncooperative-timeout-only` exit **0**。Router 在 `timeoutMs=5` 后仍等待外部 gate；coordinator 的 abort signal 已为 `true`，释放 gate 后仍发出 `agent_status`、`assistant_text_delta` 与 `turn_completed`，最终 `finishReason=completed`。该结果说明 coordinator 的 timeout 只发出取消请求，不自行丢弃 late success；Router/turn completion fence 必须共同定义 deadline 后返回的权威性。它补强 A-COMPACT-001 的 timeout/unknown 投影边界，不代表真实 provider、crash 或部署行为。

2026-10-18 M04/X11/X14 async adapter optional-capabilities selector：`--m04-async-adapter-optional-capabilities-only` exit **0**。host store 仅实现 `append/read` 时，adapter 仍为 `externalTranscriptStore=true`，host store 中可恢复 `accepted_input`，本地 `transcriptPath` 不存在，`has/delete/deleteSession/replace/prepareReplacement/list` 均保持 absent；没有偷偷回退到 JSONL 或伪造 catalog。该结果是 fail-closed capability composition evidence，host store atomicity、crash recovery、跨进程 fencing、真实 provider 与 deployment 仍 pending。

2026-10-18 M01/X01 AgentHandle admission/disposer selector：`--m01-agent-handle-admission-guards-only` exit **0**。pre-abort follow-up 没有调用 `enqueueTurn`；已进入 `admissionTail` 的 follow-up 在第二次 abort/authority 检查拒绝；正常 authority 先后调用两次并成功入队。`asAgentHandle` 交错中，裸 session 的 `dispose()` 与 owner disposer 都被调用，但 owner 同步抛错时最终外层 AggregateError 只保留 owner error，先创建的 session rejection 进入 `unhandledRejection`（`session dispose failed`）。该结果扩展 A-DISPOSE-001 的 teardown/ownership 边界，不新增 issue；真实 provider、进程崩溃、跨进程、Linux/nsjail、browser、StaffDeck/SOP 与 deployment 仍未验收。

2026-10-18 M18 current-source focused rerun：`file-artifact-collector.spec.ts`、`turn-file-artifacts.spec.ts`、`turn-metadata-tail.spec.ts` 与 `title-generator.spec.ts` 合计 **39/39**；Gateway tool-result artifact store/provider **4/4**。覆盖 mutating/read-only/error tool artifact admission、fingerprint cache and disposal, artifact-before-terminal ordering, title language/model selection and normalization, provider-error fallback, metadata persistence failure/defensive snapshots, late title suppression after close/replacement, prompt-suggestion failure after a completed turn, and project close/reopen writer drains. This is current-source deterministic evidence; it does not disprove A-META-001/002 or A-ARTIFACT-001, and does not establish cross-process collector ownership, physical storage, real provider/tool, Linux/nsjail, browser, StaffDeck/SOP, or deployment acceptance.

2026-10-18 M04 storage/read/provider/fork current-source rerun：selected source suites **45/45**. 覆盖 explicit data-plane precedence/fail-closed、selected persistence/checkpoint/catalog/read provider、full-history/digest reader、same-session writer serialization and release after failure、domain transactional/crash-tail validation、FIFO identity、generation-closure late-response fence、Gateway replacement delegation、catalog routing，以及 native/web fork projection/auxiliary retargeting and missing fork-port fail-closed。结果只证明 deterministic source/local controls；A-PERSIST-001、A-SESSIONPATH-001、A-REPLACE-001、A-RESTORE-002/003 及跨进程、crash-point、real provider/tool、Linux/nsjail、browser、StaffDeck/SOP 和 deployment acceptance 保持未关闭。

2026-10-18 M04 projection/checkpoint/registry current-source rerun：combined focused set **41 pass, 3 fail, 0 skip**. SessionRuntime/event-store **9/9**, projection checkpoint **7/7**, projection driver **5/5**, projection registry **6/6**, compaction replacement **2/2**, AgentHandle registry **3/3**, and non-process RunRegistry/Gateway cases passed. The three failures are unchanged source worker-entry limitations: concurrent-process and live-owner handoff wait for ready markers, while restart invokes missing `tests/gateway/run-registry-restart-worker.js`. This preserves source-vs-built process evidence as separate; it does not establish cross-process fencing, crash-point recovery, real provider/tool, Linux/nsjail, browser, StaffDeck/SOP, or deployment acceptance.

2026-10-18 M04 source worker-entry rerun：the direct current-source command `pnpm exec tsx --test tests/gateway/run-registry.spec.ts tests/agent/session/native-compaction-process-recovery.spec.ts` reproduced the same boundary. The native compaction process case timed out before `before.before-commit.ready.json`, and the RunRegistry file produced **9 pass, 3 fail**. The three registry failures were the concurrent-process and live-owner ready-marker timeouts plus the restart case's missing `tests/gateway/run-registry-restart-worker.js` JavaScript entry. The nine ordinary persistence, duplicate replay, terminal fencing, injected registry-failure, observer, and local Gateway cases passed. This is current-source evidence only; it does not establish cross-process fencing or compaction recovery, and the built-artifact process result remains separate from source acceptance. No issue status changed.

2026-10-18 M04/X11 parity and adapter follow-up：按 runbook 使用指定 dirty PilotDeck checkout `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck` 与 StaffDeck checkout `/Users/a1/Desktop/claw/openbmb/StaffDeck-pilotdeck-agent-loop`，运行 `env -u NODE_OPTIONS python3 tools/agent-loop-parity/run.py --pair pilotdeck --suite core-regression --comparison same-version --pilotdeck-surface gateway --allow-blocked --output /tmp/pilotdeck-a-parity-20261018`。未清除 preload 时 Node 版本探针先因缺失 `/Users/a1/.openclaw/proxy-preload.mjs` 失败；清除后 harness 启动。10 个 PilotDeck native 场景全部 **BLOCKED**，因为 adapter 传入已移除的 `PILOTDECK_AGENT_LOOP_TRANSPORT=native`，`resolveAgentLoopDeploymentProfile()` 在 Gateway 创建前拒绝；没有 native turn、真实 provider 或 Gateway 语义可判定。Sidecar 生成 10 个 JSONL/proof 文件，`failed=[]`，但 `deadline/pilotdeck-sidecar` 有 oracle divergence：期望 `result_unknown/DEADLINE_EXCEEDED`，实际 `failed/unknown`；登记为 sidecar parity/oracle 差异，不归因 native，也不提升为真实 provider 证据。命令未运行 build，未修改共享 `dist` 或其它目录。

同日当前 source 聚焦命令 `env -u NODE_OPTIONS pnpm exec tsx --test tests/gateway/gateway-manual-compaction-coordinator.spec.ts tests/sdk/agents-e2e.spec.ts --test-name-pattern='manual compaction coordinator|Gateway async transcript storage resumes|Gateway async transcript storage copies referenced sidechain payloads|Gateway restores external tool-result payloads'` 实际执行 81 个 cases：**78 pass、3 fail**。manual-compaction coordinator 两项通过；host-owned async transcript resume 与 recursive sidechain fork 通过；external tool-result payload restore 仍在 `restart tool-result marker` preview 断言失败，恢复 preview 为空。另两项失败为邻接 context-usage 与 auto-compaction fixture/assertion drift，不计入 adapter payload 结论。该运行使用 deterministic local fixtures，未证明 remote provider、physical storage、cross-process atomicity、Linux/nsjail、browser 或 deployment acceptance；问题状态保持 26/17/9。

同日 `env -u NODE_OPTIONS pnpm exec tsx --test tests/agent/session/agent-session-runtime-bundle.spec.ts tests/agent/session/agent-loop-factory.spec.ts tests/session/agent-publication-rollback.spec.ts tests/session/session-event-store.spec.ts tests/session/session-projection-checkpoint.spec.ts tests/session/project-session-storage-provider.spec.ts` 产生 **43 pass、2 fail**。runtime bundle ownership、factory rollback、storage-provider selection、event-store restore validation、checkpoint persistence 与 ordinary sidecar operation fail-closed cases 均通过；两个失败是 `agent-publication-rollback.spec.ts` 的 settled/result_unknown sidecar recovery assertions。当前 test helper `recoveryHandshakeConnection()` 的 capabilities response 缺少现行协议要求的 `agentLoopPlugins: 2`，而同仓库 D-sidecar fixtures已声明该字段；因此这两项是 stale handshake fixture/协议漂移，不能作为 A 恢复回归或通过证据。A 既有等价 capability fixture 的 settled recovery success、unknown reconciliation=1、executeCalls=0 证据仍有效；问题状态不变。
2026-10-18 M04 async transcript/checkpoint focused rerun：当前 source 工作树执行

```sh
env -u NODE_OPTIONS pnpm exec tsx --test \
  tests/sdk/agents-e2e.spec.ts \
  tests/session/session-projection-checkpoint.spec.ts \
  --test-name-pattern='Gateway restores external tool-result payloads|Gateway async transcript storage resumes|Gateway async transcript storage copies referenced sidechain payloads|checkpoint|hydrate|cache failures|atomic'
```

总计 **83 pass / 3 fail / 0 cancelled / 0 skipped**；三个失败中两个是同一批 `agents-e2e.spec.ts` 的已知 context-usage/auto-compaction 触发条件漂移，另一个是 external tool-result restore：`Gateway restores external tool-result payloads and retains missing references without fabricating a body` 在 `agents-e2e.spec.ts:6809` 断言恢复后的 `tool_call_finished.resultPreview` 应包含 `restart tool-result marker`，实际为空。该失败与 `AsyncTranscriptStorageAdapter` 的 `toolResultArtifactStorage.read`/`copyToolResultArtifacts` 端口（`src/gateway/storage/AsyncTranscriptStorageAdapter.ts:316-381`）直接相关；同批 async transcript resume、递归 sidechain fork 通过，不能把 sidechain/transcript 主记录通过推广为 artifact payload 恢复通过。七项 `session-projection-checkpoint.spec.ts` 全部通过，包含 JSON 原子替换、损坏/版本/会话不匹配 cache miss、anchor 校验、checkpoint+tail、损坏 cache fail-soft、turn-end/dispose 保存。该结果只补强 M04 async/checkpoint source evidence；不关闭现有 open/conditional case，也不替代真实 host store、跨进程、crash-point、真实 provider 或部署验收。

2026-10-18 M04 selector rerun（async capability / replay / checkpoint / restore）：

```text
A-M04-X11-X14-async-adapter-optional-capabilities {"external":true,"transcriptPathExists":false,"has":"undefined","delete":"undefined","deleteSession":"undefined","replace":"undefined","replacementPrepare":"undefined","list":"undefined","entries":["accepted_input"]}
A-M04-X11-gateway-replay-record-after-terminal {"emitAccepted":false,"liveEvents":[],"terminal":true,"replayTexts":["before","late-record"]}
A-OPLEDGER-001 conflicting-unknown-replay {"liveConflict":true,"recoveredCode":"SECOND"}
A-OPLEDGER-001 native-jsonl-recovery-matrix {"duplicate":{"recovery":{"state":"result_unknown","code":"FIRST"},"conflict":true},"unknownToKnown":{"state":"terminal","outcome":"completed"},"knownToUnknown":{"state":"terminal","outcome":"completed"},"streamMismatch":{"recoveredWrongStream":{"state":"result_unknown","code":"FIRST"},"error":"AgentLoop operation ledger-jsonl-operation stream does not match its durable binding."}}
A-PROJ-001 checkpoint-save-failure-retains-old {"firstAsOfSequence":2,"afterFailureProjectionSequence":4,"errors":[{"source":"binding","name":"Error","code":"EISDIR"},{"source":"binding","name":"Error","code":"EISDIR"}],"retainedAsOfSequence":2,"retainedCounter":{"value":2},"files":["session.projections.json"]}
A-RESTORE-003 restore-state-mismatch {"firstSequence":1,"secondSequence":1,"secondParent":null,"readSequences":[1,1]}
A-RESTORE-003 native-seed-matrix [{"name":"behind","seed":{"sequence":0,"lastEntryId":null},"rawSequences":[1,1],"rawParents":[null,null],"diagnostics":[],"freshRestoreError":"Session event sequence must increase strictly: received 1 after 1."},{"name":"ahead","seed":{"sequence":2,"lastEntryId":"native-seed-1"},"rawSequences":[1,3],"rawParents":[null,"native-seed-1"],"diagnostics":[]},{"name":"foreign-parent","seed":{"sequence":1,"lastEntryId":"foreign-parent"},"rawSequences":[1,2],"rawParents":[null,"foreign-parent"],"diagnostics":[]}]
A-RESTORE-003 native-domain-bypass {"fileTypes":["turn_started","compaction_started","turn_result"],"fileSequences":[1,2,1],"readTypes":["turn_started","turn_result","compaction_started"],"readSequences":[1,1,2],"diagnostics":[],"freshRestoreError":"Session event sequence must increase strictly: received 1 after 1."}
```

These are deterministic local/native observations. The optional-capability result confirms that absent host-store methods remain absent while transcript append works; it is not an async-store completeness claim. The replay result shows `emit()` rejects after terminal retention while the separate `record()` path still appends `late-record` to a retained terminal snapshot; this supplements the existing Gateway replay boundary without creating a new issue. The ledger, checkpoint-save, and restore-state outputs reconfirm A-OPLEDGER-001, A-PROJ-001, and A-RESTORE-003 respectively; no production code was changed and all 26 issue rows retain their prior status.

2026-10-18 M04/M01 selector follow-up：当前 source `reproduce.mjs` 三个窄 selector 均 exit 0，原始输出如下：

```text
A-PROJ-001 injected-diagnostic-failure {"committed":1,"snapshot":{"asOfSequence":1,"values":{"bad":0,"good":0}}}
A-PROJ-001 checkpoint-stale-cell-watermark {"errors":["bad:bad reduce","bad:bad reduce"],"snapshot":{"asOfSequence":2,"values":{"bad":0,"good":0}},"checkpoint":{"asOfSequence":2,"cellWatermarks":{"bad":-1,"good":-1}}}
A-PROJ-001 checkpoint-cross-process-watermark-regression {"childCodes":[0,0],"finalAsOfSequence":1,"finalTitle":{"title":"sequence-1"}}
A-PROJ-001 checkpoint-save-failure-retains-old {"firstAsOfSequence":2,"afterFailureProjectionSequence":4,"errors":[{"source":"binding","name":"Error","code":"EISDIR"},{"source":"binding","name":"Error","code":"EISDIR"}],"retainedAsOfSequence":2,"retainedCounter":{"value":2},"files":["session.projections.json"]}
A-PROJ-001 registry-cold-replay-mutable-context {"callerEntryAfter":"mutated-by-reducer","first":{"seen":["caller-mutated-result"]},"second":{"seen":["mutated-by-reducer"]}}
A-REGISTRY-001 injected-listener-failure {"error":"listener boom","definitions":[{"name":"throwing-register","version":1}],"listenerActive":true}
A-HYDRATE-001 injected-partial-hydrate {"error":"hydrate boom","snapshot":{"asOfSequence":1,"values":{"good":{"count":1}}}
A-REPLACE-001 malformed-journal-ambiguity {"committed":1,"failures":[],"acceptedTurnIds":["turn-3"]}
A-REPLACE-001 cross-process-recovery-race {"childCodes":[0,0],"recoveries":[{"committed":0,"rolledBack":1,"cleaned":1,"skipped":0,"failures":[]},{"committed":0,"rolledBack":1,"cleaned":1,"skipped":0,"failures":[]}],"acceptedTurnIds":["turn-1"],"diagnostics":[]}
A-M04-X11-X14-async-adapter {"external":true,"mainEntries":["accepted_input","assistant_message"],"mainReadEntries":["accepted_input","assistant_message"],"sidechainEntries":["accepted_input"],"artifact":"artifact-body","listed":["web:async-main"],"has":true}
A-M04-X11-X14-async-adapter-read-faults {"listed":["web:valid"],"copyError":"Cannot copy fork sidechain transcript ...: broken sidechain payload","targetSidechainIds":[],"targetPrimaryEntries":0}
A-SCOPE-001 ownership-child-transcript-boundary {"injectedScopeStateBeforeDispose":"active","injectedScopeStateAfterDispose":"active","ownedReconnectDisposals":1,"parentTranscriptTypes":["turn_started"],"childTranscriptTypes":["turn_started","step_started","context_snapshot","model_request","model_stream_event","permission_started","permission_completed","tool_call","tool_result","step_completed"]}
A-PERSIST-001 jsonl-ack-loss {"durableSequences":[1,1],"restoreError":"sequence_not_increasing"}
A-SESSIONPATH-001 native-session-path-collision {"samePath":true,"restoredSessionIds":["channel/a"],"nextSequence":2,"rereadSessionIds":["channel/a","channel-a"],"diagnostics":[]}
A-SESSIONPATH-001 native-subagent-path-collision {"samePath":true,"nextSequence":2,"diagnostics":[]}
A-SESSIONPATH-001 native-session-path-delete-collision {"samePath":true,"deleteOutcome":"resolved","afterSlash":false,"afterDash":false}
A-SESSIONPATH-001 native-recorded-foreign-identity {"loaded":[{"sessionId":"session-a","sequence":1},{"sessionId":"session-b","sequence":2}],"diagnostics":[]}
A-M04-fork-boundaries {"concurrentStates":["EEXIST","fulfilled"],"malformedDiagnostics":["transcript_line_invalid"],"copyFailure":"ENOTDIR","partialTargetRemoved":true}
A-DISPOSE-001 transcript-close-skips-loop-dispose {"closeCalls":1,"loopDisposeCalls":0}
A-DISPOSE-001 native-close-success {"loopDisposeCalls":1,"diagnostics":[]}
A-DISPOSE-001 jsonl-append-failure-close-boundary {"appendCalls":2,"physicalSequences":[1,1],"postCloseResolved":true,"restoreError":"sequence_not_increasing"}
A-DISPOSE-001 active-handle-native {"after":{"handleState":"disposed","abortObserved":true,"loopDisposed":0},"persistedTurnResults":[{"resultType":"aborted","stopReason":"aborted_streaming"}],"diagnostics":[]}
A-STEER-001 injected-projection-failure-after-ack {"records":["insert:item-1","claim:item-1"],"remaining":[]}
A-STEER-001 native-projection-failure-after-ack {"projectionError":"native steer projection failed","closeEvents":[],"closeItems":[],"durableTypes":["turn_started","inbox_mutation","inbox_mutation","durable_message"],"diagnostics":[]}
```

The projection selector shows global projection/checkpoint watermarks can advance while failing cells remain at `-1`, cross-process checkpoint writers can regress a newer title to sequence 1, and a reducer can mutate the caller-owned entry object during cold replay. Replacement recovery still treats a malformed journal as committed from an unrelated accepted turn and allows two independent workers to claim the same rollback. Async host-store primary/sidechain/artifact round-trip succeeds, while a broken sidechain read aborts fork before writing target primary/sidechain entries. The lifecycle selector confirms normal native close disposes the loop, but transcript close rejection skips loop disposal; an append acknowledgement loss creates duplicate sequence 1 and post-close append resolves silently. Native steer projection failure after durable ack leaves only insert/claim plus durable message, with no applied/unapplied close event. These are deterministic local/native boundaries attached to existing issues; no production code or tests were changed and no issue row was added or closed.

2026-10-18 A-PERSIST-001/A-RESTORE-002 native child-kill selector：`--m04-native-jsonl-child-kill-only` exit 0。child 在 append 前被 `SIGKILL` 时 raw file 只有 sequence `[1]`，恢复后 next sequence 为 2，最终 `[1,2]`；child 在物理 append 完成后被 `SIGKILL` 时 raw file 为 `[1,2]`，恢复后 next sequence 为 3，最终 `[1,2,3]`。两个 raw reader 均无 diagnostics，恢复没有重复已有条目。该结果覆盖 native JSONL 进程中断前/后的 selected recovery boundary；不等同 write/rename syscall 断电、跨进程 fencing、真实 provider 或部署崩溃恢复，A-PERSIST-001/A-RESTORE-002 继续保持原状态。

2026-10-18 A-ARTIFACT-001 async nested-sidechain fork selector：`--m04-storage-scope-fork-only` 新增 child artifact/file-history 分支。`createGatewayAsyncTranscriptStorageAdapter.createStorage()` 只在 primary `base` storage 上装配 host-owned artifact/backup ports，其继承的 `createSidechainStorage()` 返回 child 时 `childArtifactStorageExposed=false`、`childFileHistoryStorageExposed=false`。即使测试 host store 预置了 child transcript 引用的 payload，`copyToolResultArtifacts()` 递归读取 child transcript 后仍以 parent `toolResultsDir` 为路径根，fork target 没有复制该 child payload；`copyFileHistoryBackups()` 只扫描 primary entries，因此 child backup 也未复制。原始输出：

```text
A-ARTIFACT-001 async-nested-sidechain-fork {"sourceArtifactPath":".../.pilotdeck/tool-results/web:nested-source/subagents/child-agent/child-result.txt","parentToolResultsDir":".../.pilotdeck/tool-results/web:nested-source","childToolResultsDir":".../.pilotdeck/tool-results/web:nested-source/subagents/child-agent","childArtifactStorageExposed":false,"childFileHistoryStorageExposed":false,"targetArtifactCopied":false,"targetArtifactCount":0,"targetBackupCopied":false}
```

这是当前 adapter/sidechain composition 的提交侧证据，说明主 transcript/主 artifact round-trip 通过不能推广到嵌套 child auxiliary fork。它依赖 host store 预置 child payload，因为现行 child storage 没有 artifact/backup capability；不覆盖真实远端 backend、并发 fork、crash-point、真实工具/provider、Linux/nsjail、浏览器或部署。问题归入既有 A-ARTIFACT-001，台账不新增、不关闭。

2026-10-18 A-RESTORE-003 restore/append interleave selector：`--m04-restore-append-interleave-only` 让正式 `createAgentProjectSessionStorage` 使用延迟 `persistence.load()` 的 provider；`restore()` 读取旧空快照并等待时，同一 live `SessionRuntime` 先成功 append 一个 metadata entry。恢复随后用旧快照覆盖 runtime，丢弃该 live entry；恢复后的下一次 append 又从 sequence 1 开始。输出为：

```text
A-RESTORE-003 restore-append-interleave {"persistenceSequences":[1,1],"runtimeAfterRestoreSequences":[],"runtimeAfterAppendSequences":[1],"restoreDiagnostics":[]}
```

该结果补足 `ProjectSessionStorage.restore:337-347` 与 `SessionRuntime.restore:106-115` 的同进程交错边界：restore 没有与 live append 共用 admission/fence，也没有校验 load 快照仍是当前 runtime/persistence 尾部。它是 deterministic provider 注入，不等同跨进程 writer race、真实 backend 或 crash-point；A-RESTORE-003 保持 conditional，台账不新增或关闭。

## 2026-10-18 M04/X11/X14 Async Fork Failure And Process Exit

Both current-source selectors exited **0**, Node 22.23.3 / Darwin / available pnpm 11.25.0 (repository expects pnpm 10.32.1):

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --m04-async-fork-cleanup-only
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --m04-async-fork-child-kill-only
```

The formal local Gateway/default history bundle/real WebSocket/RemoteGateway path uses a completed parent turn, child/grandchild transcripts, primary file-history backup and artifact. The host fixture supplies working delete/deleteSession/blob delete/deleteAll operations. All source transcript records remain unchanged; disposal also makes no deletion call.

| Failure | RPC returns session | Target primary | Sidechains | Backups | Artifacts | Cleanup calls |
| --- | --- | --- | --- | --- | --- | --- |
| none | yes | yes | 2 | 1 | 1 | [] |
| nested-read | no | no | 1 | 0 | 0 | [] |
| artifact-after-write | no | no | 2 | 1 | 1 | [] |
| primary-before-write | no | no | 2 | 1 | 1 | [] |
| primary-after-write | no | yes | 2 | 1 | 1 | [] |

Normal write order is `sidechain,sidechain,backup,artifact,primary`. Nested-read returns `Cannot copy fork sidechain transcript ...: audit nested source read failed`; artifact-after-write reports `audit artifact write acknowledgement failed`; primary cases report `audit primary publish failed` and `audit primary publish acknowledgement failed`. The final rerun reproduced all five states. These exceptions are injected host-store boundaries, not observed production storage faults.

Source ownership: `forkWebSession` acquires execution storage at `forkSession.ts:420`, delegates transcript fork and execution commit at 421-430, but its catch at 431-433 rolls back only execution storage. `createLegacyStorageForkPort:445-472` sequentially copies sidechains (452), backups (460), artifacts (461), then publishes primary (462-464), without transcript compensation. Adapter recursive copy writes each child at `AsyncTranscriptStorageAdapter.ts:249` before descending at 253; a deeper read error therefore preserves earlier writes. Backup/artifact copying is at 287-313/342-381. `GatewaySessionHistoryBundle:150-166` selects this legacy storage path for the injected nativeSessionStorage adapter; `InProcessGateway:2829-2835` delegates directly. Native filesystem fork has separate directory/tmp cleanup and is not generalized from this result. The provider owns publication/cleanup semantics under ProjectSessionForkPort.

The child-kill selector extends the same fixture with JSON snapshots completed after each write. Each worker pauses after writing a ready marker, before returning the selected store acknowledgement. Parent attaches exit/error listeners immediately, waits with a bound, sends SIGKILL and reaps it. A separate Node reader reloads the snapshot and calls the production async adapter/selected transcript reader; it also reads the backup/artifact via production storage ports. Reader watchdogs bound failure cleanup. Final retained output:

```json
[
  {"phase":"sidechain-after-write","exit":{"code":null,"signal":"SIGKILL"},"readerExit":{"code":0,"signal":null},"primaryPresent":false,"primaryEntries":0,"sidechains":1,"diagnostics":[],"cleanupCalls":[]},
  {"phase":"primary-after-write","exit":{"code":null,"signal":"SIGKILL"},"readerExit":{"code":0,"signal":null},"primaryPresent":true,"primaryEntries":7,"sidechains":2,"artifact":"original artifact","backup":"original backup","diagnostics":[],"cleanupCalls":[]}
]
```

Retained artifacts: `A/artifacts/async-fork-child-kill/run-EmmFe5/result.json` and each phase's `store.json`, `ready.json`, fixture configuration. The initial successful kill run used temporary snapshots; the retained rerun adds durable audit artifacts without changing product behavior. This proves actual process termination and independent file-fixture reopen at two complete-write boundaries. It does not prove fsync/power-loss, remote backend atomicity, catalog discovery, concurrent recovery, or native cleanup. Existing A-ARTIFACT-001 stays conditional and all **26 rows / 17 reproduced-open / 9 conditional-contract-gap** remain unchanged.

Focused normal fork controls pass **6/6** (zero fail/skip/cancel):

```sh
env -u NODE_OPTIONS pnpm exec tsx --test tests/web/fork-session-projection.spec.ts tests/web/fork-session-storage-provider.spec.ts tests/web/fork-compact-snapshot.spec.ts
```

They cover normal retarget/carryover/provider fail-closed rather than the partial-write cleanup chain. No production/test changes were made.

## 2026-10-18 M04/X11/X14 Fork Residue Discovery And Public Delete

Current-source selector exited **0**, with five observed-behavior cases:

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --m04-async-fork-residue-gateway-only
```

Input is the unchanged retained `async-fork-child-kill/run-EmmFe5` store/ready snapshots. Each case loads independent in-memory copies, supplies a host index containing both source and target (including the orphan target), and creates a fresh production `createLocalGateway`/real loopback WebSocket/RemoteGateway. No model or new fork is executed. This isolates catalog/history/delete consumer behavior from host index omission. Primary transcript existence is the fixture store's actual map membership. Source transcript records are asserted unchanged; original killed-store files are never rewritten.

| Mode | Listed / parent prompt in history | First delete | Cleanup calls | Retained target after operation/retry |
| --- | --- | --- | --- | --- |
| sidechain-only | false / false | SESSION_NOT_FOUND | [] | one sidechain; no primary/blobs |
| published-primary | true / true | success | deleteSession, backup.deleteAll, artifact.deleteAll | empty |
| transcript-delete-ack-loss | true / true | gateway_request_failed: audit transcript delete acknowledgement failed | deleteSession | backup=1, artifact=1; no primary/sidechains |
| backup-delete-failure | true / true | gateway_request_failed: audit backup delete failed | deleteSession, backup.deleteAll | backup=1, artifact=1; no primary/sidechains |
| artifact-delete-failure | true / true | gateway_request_failed: audit artifact delete failed | deleteSession, backup.deleteAll, artifact.deleteAll | artifact=1; no primary/sidechains/backup |

For each of the last three cases, the first Gateway/client/server are closed, a new Gateway and WebSocket connection use the same remaining host state, and a second explicit delete returns SESSION_NOT_FOUND. No further cleanup call occurs. All targets are absent from catalog after deletion/failure. Reconstructing Gateway here is in-process and controlled; it does not add a new kill/remote persistence claim. Faults remain configured, but retry stops before reaching any faulty cleanup method, so the primary guard, not a repeated backend error, determines the second result.

Source review: `createLocalGateway.ts:1128-1146` validates project/session, closes the router and resolves selected storage, then checks `transcriptExists` at 1133-1136. Execution storage deletion follows at 1137, transcripts at 1138-1140, backup at 1141-1142, artifact at 1143-1144, local subagents at 1145 and SDK state clearing at 1146. These are sequential awaits without catch/finally continuation or an auxiliary-only retry admission. `AsyncTranscriptStorageAdapter.ts:172-179` exposes has/delete/deleteSession only when supplied; backup/artifact cleanup delegates at 284-286 and 338-340. Catalog's direct primary read at 394-410 and empty/error/no-summary filter at 447-478 omit primary-less orphan, even though host index contains it. `GatewaySessionHistoryBundle:122-134` and `readSessionMessages:70-100` read the selected primary; post-primary snapshot exposes the inherited parent prompt while sidechain-only has no parent history. `InProcessGateway:2172-2181` delegates deletion and clears its project-key map only on success.

Retained results and final record/blob maps: `A/artifacts/async-fork-residue-gateway/run-NXKhtN/{result,sidechain-only,published-primary,transcript-delete-ack-loss,backup-delete-failure,artifact-delete-failure}.json`. The initial three-case result remains at `async-fork-residue-gateway/result.json`; the intermediate five-case result without reconstruction remains in `run-RJBNC0`. They are preliminary successful probes, not product failures; the final run adds new-Gateway retry evidence and preserves previous output.

Focused source controls exited 0, **2 pass / 0 fail / 0 skip/cancel**:

```sh
env -u NODE_OPTIONS pnpm exec tsx --test --test-name-pattern='Gateway async transcript storage resumes and projects SDK sessions through a host-owned store|Gateway async transcript storage restores file checkpoints from a host-owned backup store' tests/sdk/agents-e2e.spec.ts
```

The checkpoint case asserts normal host backup deletion and the lifecycle case exercises normal transcript resume/list/replace/delete/restore. They do not inject multi-resource deletion failure or primary-less orphan. The checkpoint model's non-JSON title response logs expected title-generation fallback; both tests pass. Environment remains Darwin Node 22.23.3, pnpm 11.25.0 rather than expected 10.32.1. No production/tests were edited, no remote mutation occurred. This is a further conditional cleanup/publication handoff under existing A-ARTIFACT-001, **26 rows / 17 reproduced-open / 9 conditional-contract-gap** unchanged. Transactional host backend, actual provider deletion errors, concurrent delete/fork, full cross-group scope, Linux/nsjail enforcement, browser and deployment remain unverified.

## 2026-10-18 M04/X14 Async Payload Restore Diagnosis And Cache Authority

The former external-payload empty-preview result now has a current-source explanation. Original test is unchanged and still fails **0 pass / 1 fail** at agents-e2e.spec.ts:6809:

```sh
env -u NODE_OPTIONS pnpm exec tsx --test --test-name-pattern='Gateway restores external tool-result payloads and retains missing references without fabricating a body' tests/sdk/agents-e2e.spec.ts
```

The new A-only selector supplies four controlled histories through the production async adapter, ToolResultBudget, formal local Gateway/default source sidecar and actual read_file:

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --m04-async-payload-restore-only
```

Final **4/4** observed-behavior assertions pass, exit 0. Input is a real host-owned payload produced by ToolResultBudget spilling, durable accepted input/result/terminal and compact replacement. Before resume both local canonical cache and alias are removed; paired cases add the matching assistant tool_call to durable history and compact snapshot. Missing case clears host bytes; stale-alias case deliberately writes `stale local alias bytes` at the durable readFilePath before resume. This is controlled stale-cache setup, not naturally observed corruption.

| Case | Host read / model streams | Alias / read_file result | Terminal |
| --- | --- | --- | --- |
| orphan-reference (original fixture structure) | 1 / 0 | correct payload materialized; no read tool event | agent_invalid_state, Unpaired tool result: seed-host-tool-result; model_error |
| paired-reference | 1 / 2 | correct payload; successful preview contains restart tool-result marker | completed |
| paired-missing-payload | 1 / 2 | alias absent; read_file tool_execution_failed/ENOENT | completed |
| paired-stale-alias | 1 / 2 | alias retains stale bytes; successful preview returns stale local alias bytes; canonical cache contains correct host payload | completed |

Each case asserts one original durable reference unchanged after JSON serialization and one compact boundary. Duplicate submit performs no additional model stream or host payload read. Explicit normal deletion calls transcript.delete then payload.deleteAll, clearing host transcript and payload. The tool error in missing case is retained as a tool failure while the deterministic model continues to a completed turn; no fabricated successful content is introduced. Final diagnosis/events/before-delete entries/post-delete maps remain at `A/artifacts/async-payload-restore/run-Nfo7gY/{result.json,<case>/diagnosis.json}`. Actual local cache files are retained where present; original transcript/payload before deletion are represented in diagnosis and the initial unasserted round.

Source order: `resumeAgentSession:70-76` restores storage and replay then calls extendDependencies; `ProjectSessionRuntimeBundle:652-666` hydrates replay messages before returning the context extension. `SessionContextRuntimeBundle:85-90,190` constructs ToolResultBudget using selected artifact/spill storage. `ToolResultBudget.hydrateReferences:110-130` reads host basename payload and materializes canonical path and managed alias. Only subsequently resumed session context is built; `ContextStore:54-58` clones messages and invokes `validateToolProjection:162-174`, which rejects tool_result_reference without prior matching tool_call. Thus the original seed's orphan compact snapshot blocks model dispatch after successful hydration. The earlier source/built failures remain historical facts; this follow-up corrects the current-source causal attribution, not the unmodified test outcome, and does not assert that built worker was separately traced.

Cache boundary: `ToolResultBudget.materializeArtifact:317-319` awaits writeTextIfAbsent but ignores created=false. `ToolResultSpillPort:18-29` uses wx and maps EEXIST to created=false. Existing stale alias therefore survives even when canonical cache is freshly hydrated. New alias allocation at `ToolResultBudget:275-293` advances its index on collision, but hydration uses the existing reference path and cannot silently retarget it. The probe does not establish spontaneous corruption, concurrent cache edits, remote backend contents or immutable-file enforcement; cache validation/refresh/diagnostic ownership is retained under existing conditional A-ARTIFACT-001.

Attempts retained: initial three-case diagnostic `run-erDv6r` exited 0 and revealed pairing/cache behavior. The next stricter round `run-9IhJ5n` stopped at a deep-equality assertion because persisted serialization omits optional isError:undefined; files remain. It is a probe representation mismatch, not a product defect. Applying the original test's JSON-normalized comparison and adding stale-alias control yields final run-Nfo7gY. No original test or production source was edited.

Focused source controls pass **11/11**, zero fail/skip/cancel:

```sh
env -u NODE_OPTIONS pnpm exec tsx --test tests/context/tool-result-spill-port.spec.ts tests/context/tool-result-reference-error.spec.ts tests/cli/session-context-runtime-bundle.spec.ts
```

They cover spill/provider failures, fresh alias collision advance, reference error semantics and context extension/compaction composition, not stale-alias hydration. Node 22.23.3/Darwin/pnpm 11.25.0 remain bounded toolchain evidence (expected pnpm 10.32.1). All **26 rows / 17 reproduced-open / 9 conditional-contract-gap** unchanged; real provider/backend, full module/cross-group acceptance, concurrent restore/cache mutation, crash-point, Linux/nsjail enforcement, browser and deployment remain incomplete.

## 2026-10-18 M04/X14/X11 Shared Alias Reallocation And Durable Result

Following the preloaded stale-alias fixture, a two-session production allocator control removes the need to write arbitrary wrong alias bytes. Current-source selector exits **0**, **2/2** observed-behavior cases:

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --m04-async-payload-alias-scope-only
```

Both cases use the same project with different collision-free session IDs `sdk:a-payload-restore` and `sdk:b-payload-restore`. A spills a paired tool result with payload `restart tool-result marker` through production ToolResultBudget/async artifact store/native Node spill, and saves its reference in history and a paired compact snapshot. B's own ToolResultBudget spills `peer session B payload` and saves its accepted input, assistant tool_call, durable reference and completed result. Canonical payload/transcript host keys remain session-distinct. No model is used to generate seed payloads; the read_file tool is invoked by a deterministic model after formal Gateway resume.

| Controlled premise | B allocator output | A restored read_file | B marker in A next request / new durable entries / Gateway history |
| --- | --- | --- | --- |
| Keep A alias, remove only A session canonical cache | refs/result-0002.txt | correct A marker | false / false / false |
| Remove A alias and canonical cache before B allocates | refs/result-0001.txt (same as durable A alias) | peer session B payload | true / true / true |

The second case explicitly models shared cache cleanup before another session spills. The alias replacement is created by production copyFileIfAbsent/new-index allocation, not direct writing of wrong bytes. Both Gateways start after A/B seeding; real loopback GatewayServer/GatewayWsClient/RemoteGateway plus default source sidecar perform A submit, duplicate replay, history query and delete. Each case has modelCalls=2, one host payload.read during resume, errors=[], finishReason=completed, exactly one original A reference and one compact boundary. A canonical cache equals its host payload in both cases. In the reuse case read_file returns B bytes successfully; the following actual model request and A's new durable result contain B bytes. This is a mapping/data-correctness counterexample within one project, not evidence of access across project or isolated provider boundaries.

B transcript is compared in full against its pre-resume snapshot and remains unchanged. A duplicate does not increase model calls or payload reads. A deletion invokes only A transcript.delete/payload.deleteAll; B's four durable entries, host payload and alias remain present and unchanged. These assertions separate alias-content substitution from accidental overwriting/deleting B's canonical storage. The remaining B fixtures and A's pre-delete history/requests/events are retained.

Source ownership: `agentSessionStoragePaths` at `ProjectSessionStorage.ts:404-415` includes safe session ID in canonical toolResultsDir. `ToolResultBudget.resolveReadFileAliasLocation:296-307` instead uses the project-shared refs directory. `createToolResultBudgetState:72` starts each new allocator at 1; `createReadFileAlias:275-293` advances while exclusive-copy sees a present file. Once cache cleanup removes that file, the allocator has no durable reservation for A's old alias. `hydrateReferences:110-130` restores A canonical cache and then its original readFilePath; `materializeArtifact:317-319` ignores created=false on B alias, as native `ToolResultSpillPort:18-29` treats EEXIST as a non-error. Hydration does not reconcile durable owner/reference content with the existing alias.

Final artifacts: `A/artifacts/async-payload-restore/run-x6TrgB/result.json`, each case's diagnosis.json containing actual/modelRequests/events/A before-delete entries/B preexisting entries/post-delete records/payload bytes, plus local cache/config files. Initial successful two-case `run-vHdSCn` retains the allocator/read result; final run adds B durable transcript, model request/current-turn persistence/history propagation and source-preservation assertions. No failed run in this two-case extension.

The exact existing fresh-allocation collision control passes **1/1**, no fail/skip/cancel:

```sh
env -u NODE_OPTIONS pnpm exec tsx --test --test-name-pattern='ToolResultBudget advances the read_file alias after a spill-provider collision' tests/context/tool-result-spill-port.spec.ts
```

It proves skip-existing allocation, not recovery of an alias after its previous cache occupancy has been removed. The new cases supply that missing selected boundary. This extends conditional A-ARTIFACT-001 with actual local files/tool/source subprocess/socket and a fixture async store/deterministic model. It does not prove spontaneous cache cleanup, production cache policy, remote backend/native JSONL, process death, concurrency, real model, cross-project authorization, nsjail/cgroup enforcement or deployment. No production or original tests were edited. **26 rows / 17 reproduced-open / 9 conditional-contract-gap** remain unchanged and the full objective is incomplete.

## 2026-10-18 M01/M04/X11 Current-Source Process Recovery Workers

Earlier source suites stopped before useful child evidence because their harness selected sibling `.js` workers. `native-compaction-process-recovery.spec.ts:14` selects the .js URL and `runAndKill/recover/runSidecarFailure:94-163` spawn bare Node without the parent's tsx loader. Registry specs similarly select .js URLs at 14-16 and spawn them at 55-59/99/118-128. The source checkout contains the corresponding .ts worker files. Historical source failures and built passes remain unchanged. This follow-up writes only a new A-local driver and artifacts, invoking the **unmodified original source worker bodies** with an explicit loader:

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/source-process-recovery.mjs
```

Final result **PASS / 8 cases**, Darwin Node 22.23.3 / available pnpm 11.25.0 (expected 10.32.1), 14 original-test worker processes terminal. The child argv is `process.execPath --import tsx <absolute .ts worker> ...`; source import resolution targets current working-tree production code. No build, dist worker, production source edit or original test edit is performed. `provenance.json` records repo HEAD and current src/tests status, so dirty-source evidence is distinct from archived HEAD and built artifacts.

| Case | Selected boundary / observed result | Independent recovery assertion |
| --- | --- | --- |
| compaction-before | summary-completed emitter marker before replacement, actual SIGKILL; zero compact boundary, one compaction_started | fresh worker request equals all 16 seed messages plus continuation; diagnostics [] |
| compaction-failure | deterministic summary provider emits error; failed, one compaction_failed, zero boundary | same exact 17-message request; diagnostics [] |
| compaction-cancel | summary stream aborts; aborted, one compaction_failed, zero boundary | same exact 17-message request; diagnostics [] |
| compaction-after | session.compact resolves compacted, raw file has one boundary; actual SIGKILL | fresh request equals saved compact snapshot plus continuation (5 messages); diagnostics [] |
| registry-concurrent | two independent source workers accept/append different runs on shared snapshot | both completed with sequences [1,2] and exact stdout run IDs |
| registry-dead-owner | source worker accepts/appends then exits normally | parent readiness classifies interrupted, retains sequence [1] |
| registry-live-owner-handoff | live owner waits on release; separate source observer reads it | observer running; after release/reap new registry interrupted |
| registry-owner-sigkill | owner holds running after persisted input_accepted; actual SIGKILL/reap | existing get running, explicit recovery interrupted, fresh reader interrupted; seq1 only, no terminal result; duplicate true, late completed rejected |

Compaction source ownership: original worker `native-compaction-process-recovery-worker.ts:81-86` pauses synchronously at summary-completed, so the first kill is before native replacement publication, not within filesystem write. After path at 111-131 pauses after session.compact resolves and after readTranscript confirms boundary count. Recovery at 145-169 calls formal resumeAgentSession, drains a new ordinary session turn and records actual model request messages. A driver compares the complete request, including role/content/order, against original seed or readCompactSnapshot, not a count-only check. `ManualCompactionController:100-155` persists replacement, commits deferred lifecycle and completes the maintenance turn; `JsonlTranscriptWriter:184-198` appends a single boundary containing cloned snapshot messages. The selected before/after kill points show completed native publication boundaries, not partial-line/temporary-file/fsync atomicity. Summary model and ordinary response are deterministic fixture ports, not a network model.

Registry source ownership: `FileRunRegistry:64-82` readiness and owner PID checks, 109-156 file lock, 158-180 startup classification, 184-214 snapshot temp/rename plus lock/reload mutation, 236-268 terminal append guard, 270-283 get/events refresh, 285-306 explicit orphan recovery. Fresh current-source registry workers verify real local filesystem locking/mutation across processes. Existing reader does not poll PID during get; after SIGKILL explicit markOrphansInterrupted is required. Production createLocalGateway calls recovery at startup (`createLocalGateway:982`), not a periodic recovery loop established here. Interrupted owner classification preserves events rather than creating a business result. SIGKILL/duplicate/late-terminal is a retained control consistent with A's earlier registry matrix, not a new finding.

Artifacts `A/artifacts/source-process-recovery/run-bwnONm/` retain result.json, workers.json (14 labels/PIDs/argv/stdout/stderr/exit), provenance.json, native JSONL and projection cache files, phase ready/report files, full recovery requests and registry snapshots. Three workers have SIGKILL exit (compact-before/after and registry owner); eleven exit 0; no watchdog fired. Driver attaches error/close listeners immediately after spawn, bounds marker wait and each worker lifetime, kills/reaps outstanding children in finally and writes failure diagnostics on error. Initial seven-case run-vHkY7h is retained separately; final run adds same-driver SIGKILL owner control. Neither round failed.

This supplies missing **current-source worker** evidence for previously built-only selected cases. Original test harnesses still need .ts-aware entry to pass in source mode; no original test suite pass is claimed. No issue row added/closed/downgraded: **26 rows / 17 reproduced-open / 9 conditional-contract-gap**. A-COMPACT-001 injected unknown classification, cross-process native append fencing and A-GATEWAY-001 business-result loss remain; selected positive recovery does not refute them. Syscall/partial-write/power-loss, real provider/tools, Linux/nsjail/cgroup, browser, deployment and complete cross-group acceptance remain incomplete.

## 2026-10-18 Cross-Group Linux/Nsjail Evidence Refresh

Initial SSH discovery found Linux, Docker 29.3.0 and cgroup2fs, but neither node nor nsjail on the default PATH; standard `/usr/bin`, `/usr/local/bin` and guessed project/opt rootfs paths were absent. The desktop Linux debug acceptance is a different branch/product-packaging run and cannot supply runtime isolation acceptance. These limited searches do not establish host-wide absence. D/evidence.md:2413 onward then points to the actual runtime artifacts and paths; read-only SSH confirms `/home/liyishan/.local/bin/nsjail`, `/tmp/pilotdeck-rootfs-acceptance-20261007-v3`, and `/tmp/pilotdeck-d-current-20261018` exist.

Structured reread of `/tmp/pilotdeck-e-real-model-20261018-r3/model-smoke.json` returns status PASS, model `qwen3.6-35b-a3b`, vLLM endpoint `http://127.0.0.1:52009/v1`, and three PASS cases: model-A generation 1, model-B generation 1, model-A generation 2. D/E attribute this separate run to baseline `44440c9fd23eacc73d0826e662f746bd28da5aa1`; it includes real A/B model/tool execution, resume and attachment delivery. It omits delegated cgroup, so does not prove memory/pids/CPU enforcement. This is existing-run artifact verification, not a newly executed A model run or proof that the endpoint remains live.

Separately, `/tmp/pilotdeck-d-current-20261018-full-artifacts/environment.json` directly records commit `44440c9fd23eacc73d0826e662f746bd28da5aa1` (same local HEAD), Linux x64, Node v22.13.0, that rootfs and delegated service root. Its summary is still runId `2026-10-17T16-17-37-389Z`, overall FAIL, mandatory68: **62 PASS / 2 FAIL / 3 NOT_RUN / 1 N/A**. LIFE-GATEWAY-CANCEL and LIFE-UNKNOWN-EFFECT fail; MODEL-A/B/RESUME are NOT_RUN in this distinct full run. E's later cgroup slice reports cgroup.procs Permission denied, which is a further separate limit. Neither the three real-model passes nor full-run partial passes close A's receipt/side-effect/cancellation/recovery gates. The remote main checkout is another HEAD (`75e71b1...`), and the current audit worktree contains uncommitted production changes: exact-HEAD archive evidence is not exact dirty-source acceptance. No remote files/configuration/services were changed this turn.

## 2026-10-18 M04 Storage Disposal And Read Recovery Controls

Two focused source selectors exited **0** under Node 22.23.3. Commands from the audit worktree:

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --m04-storage-flush-dispose-only
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --m04-read-recovery-only
```

```text
A-DISPOSE-001 storage-flush-failure-cleans-up {"disposeError":"persistence flush failed","secondDisposeError":"persistence flush failed","checkpointActive":false,"persistenceSubscriptionActive":false,"projectionsDisposed":true}
A-M04-X11-X14-async-read-recovery-ordering {"beforeRelease":[{"type":"recover-start"}],"afterRecovery":[{"type":"recover-start"},{"type":"recover-end"},{"type":"read","maxBytes":512}],"recoveryFailure":[{"type":"recover-start"}],"readFailure":["recover-start","recover-end","read"],"listFailure":[{"type":"list"}],"listReadFailure":["list","read"],"originalErrorsPreserved":true}
```

The disposal probe injects only `persistence.flush()` rejection into formal `createAgentProjectSessionStorage`. `dispose()` rejects with that error, but its finally block still deactivates the checkpoint binding, disposes the projection driver, and detaches the persistence subscription. Repeated disposal returns the retained rejection. Checkpoint save errors are already caught by `SessionProjectionCheckpointBinding.schedule()`; source inspection did not identify a built-in checkpoint save failure that rejects its disposer. This is positive cleanup evidence under A-DISPOSE-001, not a new defect or issue closure. The first lifecycle run stopped because the probe expected the wrong projection-disposed error text; after correcting that assertion, the focused selector and the expanded eight-case `--m01-m04-lifecycle-only` selector both exited 0. JavaScript syntax and scoped whitespace checks passed.

The async adapter probe gates the host's `recoverReplacements()` and verifies no transcript read begins before recovery completes. `readAgentProjectSessionTranscript()` forwards read options, rejects the exact recovery error without reading, and propagates the exact read error after recovery. `listSessions()` propagates the exact index/read error; its observed per-record path is `list -> read`, without replacement recovery. This establishes call ordering and error propagation only: it does not demonstrate stale catalog contents, transactional recovery, nested-fork cleanup, or provider availability. All 26 issue rows retain 17 reproduced-open/9 conditional-contract-gap; real provider/backend, cross-process fencing, crash-point, Linux/nsjail, browser, StaffDeck/SOP and deployment acceptance remain pending.

## 2026-10-18 M01/M04 runtime reload and ownership follow-up

源码逐函数核对 `resumeAgentSession`、`ProjectSessionFactory.recreateSession`、`AgentSession.snapshotForRuntimeReload`/`seedReadState`、`AgentSessionRuntimeBundle.compose/dispose`、`AgentSessionScopeBundle` 和 `asAgentHandle`：resume 先执行 selected storage restore/replay，再组合 extension dependencies，失败时 dispose 已创建 handle 或 storage；recreate 先读取旧 runtime snapshot，再 restore 新 storage、恢复 writer sequence、传入旧 state/file seed/metadata，最后把 prepared resource release 与新 storage dispose 都纳入 rollback。`AgentSession.snapshotForRuntimeReload` 只导出 runtime context、writer cursor、file seed、projection-backed state/metadata；`seedReadState` 在 active turn 时拒绝，正常 factory recreate 通过 `seedState` 传回 loop。bundle dispose 对 storage、owned scope、owned projections 使用 `Promise.allSettled`，以单一 `AggregateError` 汇总拒绝；injected scope/reconnect 的 ownership flags 保持由调用方决定。该静态边界没有产生新的可达反例，原有 partial-review 标记保持，不将“读过”升级为全符号验收。

当前 source 窄集 `project-session-factory.spec.ts`、`turn-metadata-tail.spec.ts`、`seed-read-state-e2e.spec.ts`、`agent-session-runtime-bundle.spec.ts` 为 **33/33 pass**。其中覆盖 snapshot failure rollback、metadata runtime-reload snapshot、fresh/reloaded `seed_read_state` freshness、fallback/injected scope/reconnect/provider disposal。该结果只证明 deterministic/local composition；不覆盖真实 provider、跨进程 resource fencing、crash-point、Linux/nsjail、浏览器、StaffDeck/SOP 或 deployment。

`AgentHandle` 既有窄 selector 仍复现 `asAgentHandle` 的 disposer 交错：session dispose rejection 与 owner disposer rejection 都被 `Promise.allSettled` 收集，但同步 owner rejection 场景的 unhandled rejection 观测及外层 AggregateError 仍属于既有 A-DISPOSE-001 ownership boundary；本轮未新增 issue，也未以 33/33 正向测试关闭它。

## 2026-10-18 M04/X11/X14 Async Replacement Catalog Recovery

The new source selector exited **0**:

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/reproduce.mjs --m04-replacement-catalog-recovery-only
```

```text
A-M04-X11-X14-async-replacement-catalog-recovery {"before":["web:async-replacement-catalog"],"afterRestart":[],"startupCalls":[],"catalogCalls":["list","read"],"pendingBeforeRead":1,"historyHasOriginal":true,"historyCalls":["recover","recover","read","list","read"],"pendingAfterRead":0,"afterRead":["web:async-replacement-catalog"],"nativeControl":{"liveOwnerAfterRestart":[],"liveOwnerHistoryHasOriginal":false,"injectedDeadOwnerRolledBack":1,"afterRecovery":["web:async-replacement-catalog"]}}
```

The fixture seeds one **completed** turn through the formal writer/runtime, then prepares replacement through `RemoteGateway.replaceLastTurn`, a real WebSocket server, the default `GatewayTurnReplacementCoordinator`, `GatewaySessionHistoryBundle`, and `replaceLastWebSessionTurn`. The host store retains the original backup while the prepared primary has no accepted prompt. After same-process Gateway disposal/reconstruction, recovery is enabled to emulate an abandoned transaction. Startup makes no host recovery call. List returns no session despite the index and backup remaining. Exact-session history invokes recovery twice (bundle preflight and selected-reader helper), restores the original prompt and clears the backup; the next list includes the session.

Source ownership: `createLocalGateway.ts:648-658` startup recovery follows the selected data-plane replacement port, native in this legacy `nativeSessionStorage` composition. `ProjectRuntimeRegistry.recoverNativeSessionStorage:1343-1357` scans native journal files, not the async host store. `AsyncTranscriptStorageAdapter.listSessions:394-409` reads indexed primaries directly, and `projectSessionInfo:444-478` filters empty/no-summary history. `GatewaySessionHistoryBundle.readSessionMessages:122-134` and `readAgentProjectSessionTranscript:248-254` instead invoke host recovery. Catalog discovery does not share exact-history recovery admission in this composition. No read/append exception or model call is injected; replacement/recovery storage is an in-memory fixture modeled on the existing SDK async-store test, not a remote backend.

Native control preserves owner semantics. The same completed history is prepared through native Gateway/WebSocket. Same-process reconstruction leaves the journal PID alive, so native recovery skips it and list/history remain empty. Explicit `recoverPendingLastTurnReplacements(..., {isProcessAlive: () => false})` then rolls back one transaction and restores listing. This is an **injected dead-owner control**, not actual process termination or a broken owner-live guard; the async and native paths are not equivalent dead-owner restarts.

Attempts retained: the first async attempt stopped at `CONFIG_AGENT_MISSING` because its separate pilotHome lacked configuration; using the configured project as pilotHome allowed the WebSocket path to execute. The first native control incorrectly expected same-PID reconstruction to recover; its failed assertion returned `[]`, leading to inspection of the live-owner skip and corrected split above. Neither attempt counts as a product semantic failure. The final selector asserts both catalog omission and owner-live behavior.

Neighboring source controls passed **9/9**, zero fail/skip/cancel:

```sh
env -u NODE_OPTIONS pnpm exec tsx --test tests/cli/gateway-session-history-bundle.spec.ts tests/gateway/gateway-turn-replacement-coordinator.spec.ts tests/gateway/session-catalog-port.spec.ts
```

These cover provider mapping, replacement reservation/finalization and catalog selection, not pending host replacement discovery. The result supplements the existing M04/X11/X14 conditional replacement handoff gate beside A-REPLACE-001; it is distinct from that row's malformed-native-journal commit defect. Joint acceptance must decide recovery before catalog filtering, pending-transaction index visibility and live-owner-safe/idempotent recovery. No production/test edits or issue changes: **26 rows / 17 reproduced-open / 9 conditional-contract-gap**. Actual process-death recovery, remote persistence, concurrent recovery/fork, crash-point, real provider/tool, Linux/nsjail, browser, StaffDeck/SOP and deployment acceptance remain unverified.

## 2026-10-18 M04/X11/X14 Replacement With Actual Owner Death

The previous section is retained as same-process/injected-eligibility evidence. New A-only `replacement-process-recovery.mjs` adds actual owner death and independent Gateway startup without changing production or tests:

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/replacement-process-recovery.mjs
```

Result: **PASS, four observed-behavior cases, six worker processes terminal**. Final artifacts: `artifacts/replacement-process-recovery/run-CfNnUD/`. Node 22.23.3/Darwin, pnpm 11.25.0 (repository expects 10.32.1), source imports through explicit `--import tsx`; no build/install/shared dist writes. Provenance records current HEAD and dirty src/tests, not a claim of clean-HEAD equivalence.

Each owner seeds a completed original turn through production session storage/writer, starts formal local Gateway/server/SDK WebSocket, and obtains an acknowledged `RemoteGateway.replaceLastTurn` response. A ready marker saves that response and the complete prepared state, then the process remains alive. An independent Gateway observer lists/reads/lists before owner termination. The parent then sends SIGKILL, waits for close/reap, verifies kill(pid,0) reports dead, and starts another independent Gateway. Each observer records before-startup, after-startup, before-history and after-history snapshots.

| Selected storage / owner | First catalog | Original history | Pending after startup / history | Final catalog |
| --- | --- | --- | --- | --- |
| async / live | [] | absent | 1 / 1 | [] |
| async / SIGKILL + reap | [] | restored by exact read | 1 / 0 | original session |
| native / live | [] | absent | 1 / 1 | [] |
| native / SIGKILL + reap | original session | restored before first list | 0 / 0 | original session |

The async fixture is file-backed: each completed mutation writes a full JSON snapshot using temporary file + rename. Its prepare persists the actual `owner` forwarded by production `AsyncTranscriptStorageAdapter:186-200` and asserts PID equals the preparing child; recovery probes that PID with kill(pid,0), skips live owners, and restores the backup only when the replacement accepted_input is absent. There is no `recoveryEnabled` flag or injected owner-dead result. The exported host prepare type at 64-69 does not declare owner although runtime forwards it; this audit JavaScript fixture observes the field, without proving an exported typed/multi-host lease contract. No concurrent writers or recoverers run.

For both async observers, startup host calls are `[]`, first catalog calls `list,read`, and exact history calls `recover,recover,read,list,read` (bundle preflight plus selected reader). Live-owner read preserves the complete host snapshot. After dead-owner exact read, records deep-equal the original seed, backup is removed and catalog returns `web:replacement-process-recovery`. Thus a real preparing-process death does not itself repair async catalog discovery in this legacy nativeSessionStorage composition. Source explanation remains startup data-plane/native recovery at createLocalGateway:648-658, direct async index/primary reads at AsyncTranscriptStorageAdapter:394-409, history recovery at GatewaySessionHistoryBundle:122-134 and ProjectSessionStorage:249-255.

Native uses production JSONL/replacement journals and default process liveness throughout, with no fixture recovery port. Live observer preserves exact prepared files. Dead observer stdout records `Recovered last-turn replacements: committed=0 rolledBack=1`; after startup all replacement journal/backup files are gone and original JSONL deep-equals seed before any history request. `NodeProjectSessionReplacementPort:184-195,245-303` skips a live owner and restores the dead owner's valid unaccepted transaction. This supplies the previously missing equivalent native dead-owner startup control, without changing A-REPLACE-001 malformed-journal behavior.

Worker exits recorded in `workers.json`: async owner **98026 SIGKILL**, live observer **98033 exit0**, dead observer **98041 exit0**; native owner **98049 SIGKILL**, live observer **98056 exit0**, dead observer **98063 exit0**. All six are reaped/dead; watchdog never fired. Owner ready markers include acknowledged transaction IDs, owner instance/PID and prepared backup/journal. Seed/report snapshots, raw native file bodies, host store, full argv/stdout/stderr/exit, result and provenance are retained. JavaScript syntax, artifact consistency and scoped whitespace/ledger checks pass. Neighboring nine source controls recorded above were not repeated because production/tests are unchanged and the new four-case harness directly covers the new boundary.

This adds actual local process termination after acknowledged prepare, not a kill during write/syscall, torn JSONL/journal, fsync/power-loss, simultaneous recovery claim, remote backend, multi-host owner identity, real model/tool, Linux/nsjail/cgroup, browser or deployment acceptance. No issue added/closed/downgraded: **26 rows / 17 reproduced-open / 9 conditional-contract-gap**. The broader A audit and cross-group acceptance remain incomplete.

## 2026-10-18 M04/X11 Accepted Replacement Before Finalize

The same A-only driver now accepts `--accepted-only`, adding four live/dead async/native controls at the later durable-input boundary:

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/replacement-process-recovery.mjs --accepted-only
```

Final enhanced run **PASS 4/4, six terminal workers**, artifacts `artifacts/replacement-process-recovery/run-SJUABv/`. Initial passing `run-1MLnPo/` is retained; the enhanced run adds explicit registry event/result assertions and owner/live/dead registry snapshots. Node 22.23.3/Darwin and pnpm 11.25.0 remain the source environment. No production/tests changes or build/install.

After acknowledged formal RemoteGateway/WebSocket prepare, owner submits the matching runId with `replacement input durable before finalize acknowledgement`. Production local session factory, TurnRunner hostInput, writer/runtime, Gateway reservation/claim and registry run normally. The audit gate is at async host finalize or a wrapper of the native selected replacement port's finalize, before its delegate, only for the owner and only commit. It asserts one matching accepted_input, no matching turn_result and zero loop executions, saves marker/registry/complete primary+backup state, then waits indefinitely for parent SIGKILL. A loop double throws if called; it never runs. Thus this is source host input/replacement/Gateway evidence, not source sidecar/model/tool execution. Native prepare/recover delegate to the production node port unchanged; only finalize entry is gated.

| Storage / owner | Catalog and history | Pending after startup / exact history | Registry / duplicate |
| --- | --- | --- | --- |
| async / live | new prompt present, old absent | 1 / 1 | running, no result |
| async / SIGKILL | new prompt present, old absent | 1 / 0 | interrupted, one turn_started replay |
| native / live | new prompt present, old absent | 1 / 1 | running, no result |
| native / SIGKILL | new prompt present, old absent | 0 / 0 | interrupted, one turn_started replay |

Both actual owner PIDs are alive during independent live-observer read/list; neither backend recovers or clears that transaction. After parent SIGKILL and close/reap, independent dead-observer Gateway uses actual PID liveness. Native stdout records `Recovered last-turn replacements: committed=1 rolledBack=0`; it removes native journal/backup during startup and retains every primary entry. Async startup still makes no host recovery call; catalog can now discover the accepted replacement primary, and exact-history calls recover twice, removes the backup and preserves records exactly. Both histories contain the replacement user message only, never the original removed prompt; no terminal result is fabricated.

At the finalize gate, owner registry snapshot is running/revision2/lastSeq1 with exactly **turn_started**, no input_accepted/result. The new Gateway's startup recovery changes it to interrupted/revision3/lastSeq1. Duplicate submit with identical material returns exactly the persisted one-event replay, adds no transcript entry, makes zero loop calls and leaves reattach interrupted. Owner-ready, live-report and dead-report retain registry snapshots as well as primary/backup states. This is a concrete storage-acceptance/delivery split before execution; interrupted classification/replay does not claim the business request completed or automatically resumed.

Source chain reviewed:

- `TurnRunner.ts:380-400`: hostInput commits before input_accepted yield, and artifact scan/hooks/loop follow it.
- `InProcessGateway.ts:1547-1549,1604-1630`: input_accepted first awaits replacement commit cleanup; only afterward projects and enqueues the Gateway event.
- `GatewayTurnReplacementCoordinator.ts:129-140,150-176`: matching prepared run claims submitting, clears timeout, transitions finalizing and invokes commit; cleanup rejection is warned and pending is cleared. This run blocks before cleanup resolution, so does not test that rejection branch.
- `NodeProjectSessionReplacementPort.ts:254-277`: valid journal with its exact replacementTurnId durably accepted cleans as committed; absence rolls back, as separately proven in the prepared matrix. This does not cover malformed journal's unrelated-turn inference.
- `RunRegistry.ts:285-306` and local Gateway startup at 981-982: dead owner is interrupted, without inventing a result/event. Duplicate returns the existing identity rather than dispatching a new run.

Final workers: async owner **1677 SIGKILL**, live observer **1847 exit0**, dead observer **1870 exit0**; native owner **1917 SIGKILL**, live observer **1925 exit0**, dead observer **1937 exit0**. All six reaped/dead, watchdog never fired. The original prepared/no-accepted matrix was rerun after the harness extension, **4/4 PASS**, six terminal workers at `run-1nKFw3/`; it still restores seed/rolls back only after real owner death. Syntax, scoped whitespace, artifact consistency and **26 rows / 17 reproduced-open / 9 conditional-contract-gap** checks pass. Unchanged production unit suites were not repeated.

This extends M04/X11/X14 positive valid-input/process/replay evidence beside A-REPLACE-001 and A-GATEWAY-001, without changing statuses or issue count. Finalize gate is injected; actual PID death is real and after durable input. Finalize acknowledgement loss, syscall/torn-write/power-loss, concurrent recovery fencing, multi-host leases, real sidecar/model/tool, remote backend, nsjail/cgroup, browser/StaffDeck/SOP and deployment acceptance remain incomplete. Overall A audit remains active.

## 2026-10-18 M18/X14 Cross-Process Artifact Attribution Through Gateway

Earlier `artifactCrossProcessCollectorRace()` established direct collector ambiguity, but did not exercise transcript/Gateway propagation. New A-only `artifact-process-gateway.mjs` connects that premise to production source session factory, external stdio AgentLoop, Bash, native transcript, formal Gateway/server/SDK WebSocket, history, FileRunRegistry and duplicate replay:

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/artifact-process-gateway.mjs
```

Final enhanced run `artifacts/artifact-process-gateway/run-sZF72G/`: **PASS, both Gateway workers exit0**, no watchdog/error. Initial successful `run-w77CSR/` retained; enhanced run adds exact own-tool-call assertions and actual process-tree/group-exit evidence. Node22.23.3/Darwin, pnpm11.25.0; no production/test changes/build/install. `provenance.json` records dirty-source status and HEAD. Model ports are deterministic fixtures, not real provider calls.

Each independent host worker creates a production `createAgentSessionWithStorage` with native storage, real Bash registry and default source stdio AgentLoop factory, then `SessionRouter -> InProcessGateway -> GatewayServer -> RemoteGateway.submitTurn`. The two workers have distinct logical session/run IDs, native pilotHomes and registry files, but exactly the same physical workspace. At each first model request, collector baseline has already completed; each worker writes an external control marker and awaits parent release. Only after both markers exist does the parent release Bash writes. Each actual Bash command appends one line to its own file, and only that file. At each second model request, own file content is asserted and another barrier holds completion until both writes have occurred. The parent captures actual process tree at that barrier, then allows both loops to finish. No hash/fingerprint, collector, transcript, tool execution or persistence failure is injected.

| Session | Own successful Bash write | Live artifact paths | Native / history / replay paths | Result |
| --- | --- | --- | --- | --- |
| web:artifact-process-child-a | child-a.txt only | child-a.txt, child-b.txt | same two paths | host success, registry completed |
| web:artifact-process-child-b | child-b.txt only | child-a.txt, child-b.txt | same two paths | host success, registry completed |

Both artifacts in each session are `workspace_diff` / `complete`. Exact artifact objects deep-equal across live, native entries, history and duplicate registry replay. Native diagnostics are empty, each host result is success; no Gateway error. Artifact precedes turn_completed in live and turn_result in native JSONL. Each session has exactly one successful tool_call_finished for its own Bash call, exitCode0, a command that contains only its own output filename, and exactly two model requests. Duplicate submission returns exact saved runEvents and reattach equals runGet; both files still contain one own report line after all duplicate/replay activity. Durable artifacts agreeing with replay/history therefore does not establish correct per-turn file attribution.

`processes-at-finish-barrier.json` directly observes host **4962** with child **4964**, and host **4963** with child **4965**. Both children run `src/cli/pilotdeck-agent-loop-sidecar.ts` using Node22/tsx, in separate host process groups. These are observed runtime commands, not inferred from default configuration. Both hosts exit0, both groups subsequently return ESRCH; no running sidecar is left. Native JSONL/projections, registry snapshots, live/replay/history/result payloads, actual workspace files, barrier markers, argv/stdout/stderr/exit and provenance remain under the run directory.

Source functions/ranges re-read:

- `FileArtifactCollector.start:146-157`: initial scan/capture and registration finish before returning.
- `observeToolResult:160-175`, `canToolMutateWorkspace:411-413`, mutation result policy415-437: successful Bash enables workspace diff, with no explicit per-file candidate in this result.
- `finish:177-228`, `register:246-264`, process-global activeWorkspaceCollectors354: hadConcurrentOverlap only sees collectors in the same process; each separate host sees itself alone and includes every changed eligible file relative to its own baseline.
- `TurnRunner:392-400,541-542,361-378,572-575`: baseline after durable input/before loop, own result observed, collector finish saved to transcript then yielded before host terminal.
- Native recordFileArtifacts, Gateway projector and read-side are the previously reviewed M04/X14 delegates; this run directly asserts their retained objects rather than treating isolated unit passes as end-to-end attribution proof.

This strengthens existing A-ARTIFACT-001 conditional multi-process attribution evidence. It does not add a new issue or imply that sharing a workspace is itself invalid: applicability requires overlapping turns in distinct host processes on the same physical workspace. Independent session/pilotHome isolation excludes filename/transcript identity collisions from this probe. Separate isolated execution worlds/nsjail, cross-project access authorization, real model/remote tool, physical persistence failure, process crash, browser/StaffDeck/SOP and deployment are unverified here. A joint contract must decide shared-workspace support and either interprocess attribution/exclusion or explicit attribution semantics. **26 rows / 17 reproduced-open / 9 conditional-contract-gap**, overall audit remains active. Syntax, scoped whitespace, artifact/process consistency and source/test-status checks pass; unchanged unit suites were not rerun.

## 2026-10-18 M04/X11 Partial JSON And Missing Newline With Actual SIGKILL

A-only `jsonl-tail-process-gateway.mjs` adds a two-case current-source process/Gateway matrix:

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/jsonl-tail-process-gateway.mjs
```

Final `artifacts/jsonl-tail-process-gateway/run-4LDoTp/`: **PASS two cases, four workers terminal, no watchdog**. Node22.23.3/Darwin/pnpm11.25.0, explicit source tsx import, no production/tests edits/build/install. Runtime source status/HEAD is saved. Both owner processes seed completed native history and a distinct peer session in the same project; each owner's new native storage restores the original history, then an audit wrapper replaces only the target `persistence.append` operation. It serializes the production runtime-generated session_metadata entry and writes either half the JSON or the complete JSON without newline, saves ready marker with exact bytes/entry/path, then holds a keep-alive gate. Parent sends real SIGKILL, waits close/reap, then launches an independent recovery process that checks owner ESRCH before constructing new Gateway/server/SDK WebSocket.

This is deliberately **controlled partial/full-no-newline persistence bytes followed by actual process death**. The wrapper bypasses production appendFile for the interrupted entry, so it is not evidence of a natural disk short write, interrupted appendFile syscall, fsync durability or power loss. Subsequent reads, restore, tail delimiter insertion and Gateway submit/export/replay use production code unchanged. The recovery model is deterministic; no real model/tool or nsjail acceptance is inferred.

| Injected tail before SIGKILL | Recovered sequence prefix | Diagnostic before / after new turn | First continued sequence | SDK submit/registry | Export before / after |
| --- | --- | --- | --- | --- | --- |
| Half metadata JSON, no newline | 1,2,3,4 | transcript_line_invalid / same | 5 | completed / completed | SESSION_TRANSCRIPT_INVALID / same |
| Complete metadata JSON, no newline | 1,2,3,4,5 | none / none | 6 | completed / completed | exported / exported |

Both new model requests retain the original seed prompt and the continuation completes with one model stream. In the partial case, child metadata entry is not recovered; the valid no-newline control recovers exactly that entryId. Both final native files start with the **entire original pre-recovery bytes plus a newline**, so debris is preserved and separated; they end in newline after production appends. Partial diagnostic remains at the same line, and final fresh native restore matches raw entries/diagnostics. Each new run has exactly one durable result. Duplicate SDK submit equals persisted runEvents, requests stay one, registry remains completed, and Gateway history includes the new assistant reply.

Scope control: independent peer session uses a separate native path in the same project. Its Gateway history contains `independent peer prompt remains isolated` but not the target seed; history message objects and raw JSONL bytes are identical before/after target recovery/submit, native diagnostics remain empty, and peer transcript export succeeds both times. Peer prompt is absent from the target model request. This verifies the selected distinct native-session path control, not cross-project authorization, path sanitization collisions (separately open), provider isolation or nsjail.

Source chain re-read: `JsonlSessionPersistence.ts:20-39,52-68` serializes writes, prepares tail once and appends a newline to any non-newline final byte without truncating debris; `TranscriptReader.ts:50-84` splits/diagnoses individual lines and returns valid entries, including a valid EOF line without newline; `ProjectSessionStorage.ts:337-348` restores returned entries and hydrates projections, without rejecting error diagnostics; `resumeAgentSession.ts:70-105,116-122` composes resumed session from that subset and returns diagnostics separately. The existing Gateway export validation rejects error diagnostics, unlike successful new submission. This extends A-RESTORE-002's policy divergence and A-PERSIST-001's bounded process recovery evidence, without resolving either.

Final worker exits: partial owner **8492 SIGKILL**, recovery **8493 exit0**; no-newline owner **8549 SIGKILL**, recovery **8550 exit0**. All process groups are gone. Raw native files, seed/peer snapshots, interrupted entries/exact prefixes, before/after body/read/restore, SDK events/replay/history, registry record, model requests, argv/stdout/stderr/exit and provenance are retained under A. Initial `run-AxXiLT` failed before kill because audit recordSessionMetadata missed required turnId; fixed call. `run-maNroE` passed partial but complete-no-newline owner exited13 due unsettled top-level await with no active event handle; audit gate now keeps timer alive until SIGKILL, eliminating that race. It is not attributed to production persistence. Two-case `run-35K8Wr` then passed; final `run-4LDoTp` additionally verifies peer isolation. All attempts retained.

Syntax, artifact consistency, source/tests status, process-group exit, scoped whitespace and ledger checks pass. No unit suites were repeated for unchanged production. **26 rows / 17 reproduced-open / 9 conditional-contract-gap** remain, broader review and cross-group acceptance active. Natural disk/backend failure, torn write under real syscall, owner-generation fencing, concurrent append repair, real provider/tools, physical power-loss, Linux/nsjail/cgroup, browser/StaffDeck/SOP and deployment remain unverified by this matrix.

## 2026-10-18 M04 Native Projection Version And Registration Lifecycle

Artifact consistency follow-up: run-8eRWkc passed behavioral assertions, but its result retained a mutable reopen counter object; disposal performed another encode after per-case reopen.json was written, so aggregate encodes differed by one. Counters are now cloned at report capture. Final run-jqHDrB passes all six cases and cross-artifact consistency; run-8eRWkc remains retained, not overwritten. A failed locale-dependent bulk reference update changed no files; final documentation references were updated with apply_patch.

New A-only `projection-native-lifecycle.mjs` supplies native log/checkpoint composition evidence beside existing in-memory driver tests:

```sh
env -u NODE_OPTIONS pnpm exec tsx docs/architecture/runtime-review-20261016/A/projection-native-lifecycle.mjs
```

Final artifacts `artifacts/projection-native-lifecycle/run-jqHDrB/`, **PASS six cases**. Node22.23.3/Darwin/pnpm11.25.0; current source imports, no production/tests changes/build/install. Each case uses a fresh native project/storage, registers an audit metadata-count projection with instrumented create/reduce/encode/decode, writes entries1-2 and retains its real JSON checkpoint. A separate storage appends entry3; probe restores the older checkpoint cut2 (intentional valid cache suffix) before target restore. No production definition or builtin codec is patched.

| Case | Decode on restore | Reduced sequences | Result |
| --- | ---: | --- | --- |
| matching-suffix | 1 | 3 | total3 / first,second,third |
| version-upgrade to v2 | 0 | 1,2,3 | total30 with new weight10 |
| checkpoint decoder rejects | 1 | 1,2,3 | total3 from log |
| checkpoint envelope anchor mismatch | 0 | 1,2,3 | total3 from log |
| definition registered after restore | 0 | 1,2,3 | unavailable before registration, total3 afterward |
| unload/reinstall | 1 initially | 3 initially, then1-4 for v2 | total40 including while-unloaded |

For late registration, state is absent and requireSessionProjectionValue throws until registry registration. For unload/reinstall, registration dispose removes registry definition/cell, stateOf returns undefined and required snapshot value throws. Entry4 is then durably written while that definition is absent; flush writes a checkpoint with no custom row. Registering v2 folds all four native entries, including while-unloaded, with no old cache decode. Calling old registration.dispose again leaves new registration active/version2. New checkpoint has v2/asOf4/total40. These are successful registration replacement paths, not listener-failure atomicity.

After target storage disposal, a fresh native storage with the current projection version reopens each persisted checkpoint: **one decode, no reduce calls**, exact custom state and sequence preserved. Other builtin snapshot fields also match after accounting for one explicitly retained JSON-shape difference: `agent-transcript.metadata.linkedPullRequest` is an own undefined property in replay state and omitted after checkpoint JSON roundtrip. No broad normalization is applied; probe removes only undefined metadata properties before whole-snapshot comparison and records their names. This is not a newly asserted product defect or acceptance of arbitrary schema drift. Consumer mutations of stateOf output and checkpoint row state leave driver snapshot unchanged. A separate session in the same project has zero-count/empty titles/no decoded custom cache and cannot change target state.

Restore-only target paths do not change transcript bytes. Per-case reports retain native entries, input checkpoint, target snapshot/counters, before/after bodies and reopen report; native JSONL/checkpoint files and peer storage remain under A. Scope is custom audit definition through native production cache/storage, not Gateway/SDK, actual model/tool, process death, remote persistence or multi-process checkpoint writer arbitration.

Functions reviewed: SessionProjectionDriver constructor registry listener48-67/hydrate70-81 builds registered cells; checkpoint99-112 encodes detached per-cell state; buildCell186-217 matches version/watermark, decodes and folds suffix or falls back to full replay; viewCell220-222 clones output. Registry16-44 enforces unique names, removes only identical installed definition and makes disposer idempotent. ProjectSessionStorage337-348 restores native entries and checks outer anchor before hydrate; checkpointMatchesLog110-127 matches anchor descriptor. CheckpointBinding45-74 schedules cache capture/save and compares projection/log watermarks. None of these positive controls overrides existing onError/listener/partial-hydrate or stale-writer failures.

Attempts retained: run-BmuYvW passes initial six-case restore/lifecycle matrix without reopen. Enhanced run-s3YGcH stops at strict whole-snapshot comparison on the optional undefined metadata field described above; custom state already matches, no production change made. Final run-jqHDrB records that difference explicitly and passes six reopen controls. Syntax/scoped whitespace/artifact consistency and source/test-status checks pass; unchanged unit suites were not rerun. **26 rows / 17 reproduced-open / 9 conditional-contract-gap** unchanged. A-PROJ-001/A-REGISTRY-001/A-HYDRATE-001 remain, future builtin schema migration and real provider/crash/concurrency/isolation/deployment acceptance remain incomplete; overall audit active.

## 2026-10-18 M01/X01/M04 Durable Queue Process Recovery

New A-only `queue-process-recovery.mjs`:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/queue-process-recovery.mjs
```

Final `artifacts/queue-process-recovery/run-KWeBLb/`: **PASS four cases/eight terminal workers, no watchdog**. Node22.23.3/Darwin; existing pnpm11.25.0 differs from repo pnpm10.32.1 requirement, but this command invokes Node/tsx directly without package-manager build/install. Source/tests unchanged, provenance records HEAD/dirty scope. Each owner uses production native storage and session factory, with an audit wrapper around transcript.recordSessionEvent: enqueue/start/discard-after-write gates first await the real writer, then retain a live timer/never-resolving promise; acknowledged-enqueue control holds before delegate for turn_started. Parent reads complete ready marker, sends SIGKILL, awaits close/reap, and starts independent recovery process. Recovery checks owner ESRCH before opening native storage. No byte serialization or event replay implementation is replaced.

| SIGKILL gate | Owner admission returned | Durable prefix | Fresh pending / idle | New followup execution and results |
| --- | --- | --- | --- | --- |
| Enqueue persisted, enqueue acknowledgement held | no | enqueued | original / whenIdle pending | original, wake |
| Enqueue acknowledged, turn_started delegate held | yes | enqueued | original / whenIdle pending | original, wake |
| turn_started persisted, acknowledgement held | yes | enqueued,started | empty / whenIdle resolves | wake only; original has no accepted_input/result |
| discard persisted, acknowledgement held | enqueue via session API, discard not returned | enqueued,discarded | empty / whenIdle resolves | wake only; original stays discarded |

All owners have zero loop executions. For first two recovery cases, three setImmediate sentinels show zero executions, inFlight0 and unchanged native bytes; pending exact input/options survive. Direct handle submit rejects busy. This observed bounded dormancy is explained by source trigger ownership: handle constructor56-59 is empty, resume70-105 only builds it, followup122 starts the private pump, and pump-finally308 only restarts an already-running pump. whenIdle219-226/384-388 requires queue empty, so restored pending has no implicit work trigger. New followup awakens it and drains original then wake; each loop sees its expected user input, each turn has exactly one start/accepted input/result. This is evidence for those code paths, not a wall-clock claim based only on a sleep.

The started case is a separate incomplete-claim boundary. AgentSession167-177 awaits recorder.startTurn with inboxItemId before live markStarted and before submitInternal input admission; restore AgentTurnInbox117-120 applies that durable claim. The killed process has not run the loop, accepted input is absent, pending is empty after restart, and successful later wake leaves original result absent. The probe does not label that original successful/failed/interrupted automatically and does not assert exactly-once completion. Startup wake, incomplete-claim discovery/status and authorized retry responsibility remain M01/X01/M04 joint contract gates. Discard is seeded via formal session.enqueueTurn to avoid pumping, then formal handle.discardQueuedTurn delegates the real discarded event; fresh restore honors it even though live splice/ack never happened. This is full-event discard survival, not arbitrary partial-write atomicity.

Re-enqueueing original item is rejected as already used in all four, including claimed/discarded cases. After wake drain, each handle/session is explicitly disposed and a second native resume has no pending/no execution, resolves whenIdle and preserves transcript bytes. Same-project peer has distinct native path and exact original one-entry bytes/no diagnostics. Reports retain original owner pending/live snapshots, exact durable prefix, before/after native entries, expected loop inputs, idle observations and peers. Process exits: owner14473/recovery14492, owner14513/recovery14514, owner14541/recovery14553, owner14554/recovery14555; owners SIGKILL, recoveries exit0, all groups gone.

Attempts retained: run-Efgo3c passes both enqueue cases but third audit owner exits before its background start gate because followup admission returns before pump claim completes; fixed by waiting indefinitely with active timer in that branch. This is a probe lifecycle bug, not a production failure. run-4dT7q8 then passes four cases. Final run-KWeBLb adds explicit owner ESRCH, exact durable prefixes, zero owner execution and user input assertions and passes all four. Source/consistency/process/whitespace/ledger checks are recorded with this run; no unchanged production unit suite repeated.

This matrix uses the supported internal audit loop double, no actual model request, sidecar, tools, Gateway/SDK or registry. Writes fully complete before SIGKILL, with no fsync/power-loss or interrupted filesystem syscall claim. It also does not test concurrent queue owners, discardAll mid-list, remote persistence or provider/deployment acceptance. No new ledger row/status: **26 rows / 17 reproduced-open / 9 conditional-contract-gap** retained; overall A audit remains active.

## 2026-10-18 M01/X01/M04/X07/X08/X11 Queue Process Gateway And Real Bash

New A-only `queue-process-gateway.mjs` reuses the prior owner worker entrypoint, then uses a separate production resumeAgentSession/SessionRouter/InProcessGateway/FileRunRegistry/SDK WebSocket recovery process, with **no __agentLoopFactory double in recovery**. Default source stdio deployment executes actual AgentLoop/host model/tool modules; only model port responses are deterministic. Bash appends the fixed turn ID to its own file, once per executed turn. A third independent worker constructs a fresh Gateway/registry solely to query/replay saved runs, and throws if duplicate replay tries to create any session.

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/queue-process-gateway.mjs
```

Final `artifacts/queue-process-gateway/run-x7W57l/`: **PASS two cases, six terminal host workers**, no watchdog/spawn error; four actual source sidecar PIDs observed through ps at first model call and all worker groups gone after disposal. Node22.23.3/Darwin, direct source tsx execution, no build/install/production/tests edits. Source dirty status and HEAD retained as provenance. Owner uses existing audit event-write gate and loop double which must not execute, actual SIGKILL/reap precedes recovery and owner ESRCH is asserted. Gates follow complete production native writes, not interrupted syscalls/fsync/power loss.

| Owner gate | First SDK submission after recovery | Explicit owner followup | Later fresh SDK run | Old original |
| --- | --- | --- | --- | --- |
| enqueue persisted, acknowledgement held | gateway_submit_failed / registry failed, no native turn_started/model | original then wake, each two model streams and one actual Bash | completed, one actual Bash | completed only after owner wake; no Gateway registry record |
| turn_started persisted, acknowledgement held | fresh SDK run succeeds directly | none | completed, one actual Bash | no accepted_input/result/file, no Gateway registry record |

Pending case source cause: SessionRouter.beginTurn217-224 checks only inFlightTurns/inFlightMaintenance; getOrCreate110-195 publishes the restored handle without awakening its pending queue. InProcessGateway1478-1530 calls Handle.submit, whose pending guard rejects with plain Error before yielding any Agent event. Gateway1638-1697 classifies it as gateway_submit_failed, records error status and registry failed. This first rejection may write session metadata/status, so only absence of that run's native turn_started/accepted_input/result and model calls is claimed, not unchanged entire native bytes. Original remains pending. Duplicate of failed run replays saved registry events with no new native write/model execution. This failed Gateway request is a separate input from the queued original; it is not an enqueue retry by item ID.

Explicit owner handle.followup admits wake and starts pump: original-turn then wake-turn each runs source stdio/Bash once, files contain one exact line, native turn_result is success and tool_result exists once per turn, SDK session history includes each assistant reply. Neither direct queued turn has a registry record; these calls never enter Gateway submit/accept. Later gateway-fresh runs through SDK with one tool_call_finished(ok=true,exitCode0) and registry completed. The relationship is native session execution versus registered Gateway run, not an assertion that all queued work must be externally registered. This supplies a concrete receiver query limitation for startup/recovery consumers.

Started case: recovery has no pending original, so fresh Gateway submission executes normally with two model streams/one Bash. Original queued prompt is absent from all model requests and original file does not exist; native retains its prior turn_started but no accepted_input/result. Original run_get is absent. Successful fresh work does not classify or complete the old claim. InProcessGateway2468-2496 reads only runRegistry; FileRunRegistry266-306 returns known records and classifies accepted/running dead-owner records, with no native-claim discovery. These facts retain the M01/X01/M04/X11 incomplete-claim/startup/query gates rather than closing them via later positive execution.

For every executed turn, native accepted_input.messages exactly equals runtimeCommit.input; each text block is present in that turn's first recorded model request. Separate default source sidecars observed: pending original **19540**, wake **19549**, SDK fresh **19563**; started-case SDK fresh **19580**. Per-turn input/requests, native raw event objects, tool results, history, SDK events, registry and process rows are retained. Same-project separate peer bytes remain exact. This is selected same-candidate X01 evidence through real process transport and local tool, not arbitrary blocks/synthetic mutation coverage or real provider acceptance.

After recovery worker fully exits, independent replay workers **19576/19613** open the same registry. Pending-case gateway-blocked remains failed, gateway-fresh remains completed; started-case gateway-fresh remains completed. All records equal prior SDK query exactly, duplicate equals saved runEvents, reattach equals record. Session factory call count stays zero; native JSONL body stays exact, original/wake run_get remain absent, no model/tool executes. Recovery PIDs **19529/19579**, owner PIDs **19526/19578** (SIGKILL); four other workers exit0 and all groups disappear. These are process-level receiver restarts, not full createLocalGateway application/service deployment restarts.

Attempts: run-6ulFOZ reaches first-case real effects/Gateway completion then audit assertion mistakenly checks nonexistent native type tool_execution_result; native contract defines tool_result (TranscriptEntry224). Corrected audit assertion only. run-vSD4bX passes the two-case chain without independent replay/receipt-input controls. Final run-x7W57l adds those controls and passes. All attempts/raw files retained. First post-run consistency command also used Gateway result.ok on native tool_result; inspecting retained results confirmed native result.type=success/exitCode0 and the corrected verification passed without changing artifacts or rerunning production. Syntax, cross-artifact consistency, no remaining worker groups, source/tests status equality, scoped whitespace and **26/17/9** ledger checks pass; verification.json records the correction. No unchanged unit suite repeated. Existing open/conditional cases stay open; provider/model network, nsjail/Linux/cgroup, concurrent queue owners, physical storage loss, StaffDeck/SOP/browser and deployment acceptance remain incomplete; overall audit active.

## 2026-10-18 M01/X01/M04/X07/X08 Concurrent Native Queue Owners

New A-only `queue-concurrent-owners.mjs` and replayable `queue-concurrent-owners-verify.mjs` extend A-PERSIST-001 beyond metadata append contention to actual duplicate tool execution:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/queue-concurrent-owners.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/queue-concurrent-owners-verify.mjs docs/architecture/runtime-review-20261016/A/artifacts/queue-concurrent-owners/run-FqlxBA
```

`artifacts/queue-concurrent-owners/run-FqlxBA/`: **PASS observed-defect assertions**, not product acceptance. Three host workers: original admission owner21686 SIGKILL/reaped, independent native recovery owners21687/21688 exit0. Each uses resumeAgentSession/formal native storage/default source stdio/actual Bash; deterministic model port is the only execution double in recovery. Source sidecars21690/21691 were observed alive at first original model stream; all host process groups and observed process PIDs are gone after disposal. Source/tests unchanged, no build/install, Node22.23.3/Darwin; exact dirty scope/HEAD retained. Original admission gate uses prior A probe and never executes its loop double.

Premise is explicit: both recovery processes are deliberately given **the same project, pilotHome, sessionId and native JSONL**. This does not establish that full createLocalGateway/service deployment can publish two owners, nor bypass any application singleton, generation lease, external coordinator or nsjail. It tests whether native resume/FIFO/receipts/persistence themselves fence that condition. No production writer or persistence failure is injected in recovery.

Barriers enforce causality: both storages finish restore and expose the exact one-entry enqueue bytes/sequence1 before either is allowed to write; then each independently calls handle.followup with its own wake item. Each claims original-item/original-turn and reaches its first model stream before parent permits either tool call. Both process-local logs now already contain their accepted input. Parent verifies actual sidecars and no effect file, then releases execution. Both model ports emit the **same toolCallId original-shared-call** with a Bash append to shared-original-effect.txt; commands differ only in child-a/child-b payload, to attribute the two actual effects. Each sidecar returns success, each pump continues to a local successful result then executes its distinct wake turn.

| Surface | Observed result |
| --- | --- |
| Initial native queue | exactly one agent_turn_enqueued original-item/original-turn |
| Each live owner | one original start, accepted input, successful Bash tool_result, successful turn_result; queue drains |
| Actual effect file | exactly two lines, child-a and child-b |
| Logical accepted operation | same original-turn:accepted-input, transcript owner, identical original queued input |
| Physical accepted identities | distinct receiptId and entryId for each owner |
| Raw merged native reader | diagnostics=[], two entries at every sequence2-42, two original starts/claims and successful tool results |
| Fresh production native restore | sequence_not_increasing, received2 after2 |
| Each local domain validation | passes |
| Standalone merged domain validation | duplicate_turn_start for original-turn |
| Separate peer | original native bytes unchanged |

Accepted entries3c431c92-5f86-4cfe-bd6c-949bb9558caa and6f33a67f-5877-4935-821e-f893792acdb3 use receipts c4c9b8f6-a140-4598-b57a-72e8b6141e00 and99639c71-bd05-4b8c-84ab-3cb9b986fcd4. Each accepted_input.messages equals that entry's runtimeCommit.input, and original text is present in the first corresponding model request. Thus no candidate mismatch is needed for this duplicate effect; logical operation identity is insufficient when each owner queries a separate runtime history. Both live results are success, not unknown, while a fresh reader cannot restore the combined transcript. No log repair/resequencing or effect retry is attempted.

Source chain: AgentTurnInbox43-63 validates/copies then pushes after recorder, markStarted shifts local head; restore94-121 builds per-instance pending/known sets. AgentSession167-177 commits start with inboxItemId then shifts; SessionDomainValidation88-95/115-156/577-609 checks FIFO and known IDs on cloned local state. CommitReceipt54-93 ledger is writer-local and queryCommitEntries uses JsonlTranscriptWriter89-96/eventStore.read, whose native event runtime reads its own committed entries (SessionRuntime138-141), not newly appended foreign bytes. JsonlSessionPersistence14-40 holds only per-instance writeTail and appends complete JSONL lines. ProjectSessionStorage337-348 loads combined bytes, SessionRuntime106-109 performs envelope then domain validation; SessionEventLogValidation26-55 rejects repeated sequence before domain validation can reject the duplicate turn. TranscriptReader50-84 validates basic shapes/parses/sorts, so complete competing entries themselves produce no raw diagnostic.

First ad hoc post-run identity check compared entire runtimeCommit receipts and failed on distinct random receiptId; this is expected, not a product failure. Corrected verifier compares operationId/owner/input and separately requires different receipt/entry IDs. Verifier now also confirms each local domain log valid, merged domain rejection, successful native tool results/actual file bytes, worker terminal/group absence, source/tests provenance equality, scoped whitespace and ledger **26/17/9**. It writes verification.json under this run; retained logs/native/checkpoint/requests/barriers/peer snapshots are not overwritten. No unchanged unit suites repeated.

This evidence strengthens existing A-PERSIST-001 cross-process ownership/fencing and M01/X01/X07/X08 joint gates. Before changing status, acceptance needs authoritative ownership before claim/model/tool, a losing owner rejection without side effects, and explicit classification/recovery for already duplicated effects and invalid native logs. It does not prove natural storage failure, remote backend, application-level multi-process admission, real provider/model network, isolation/nsjail/cgroup, browser/StaffDeck/SOP or deployment acceptance. **26 rows / 17 reproduced-open / 9 conditional-contract-gap** remain, overall A audit active.

## 2026-10-18 Complete Application Concurrent Session Owners And Restart

New A-only `application-concurrent-owners.mjs` and `application-concurrent-owners-verify.mjs` test the application boundary left open by the preceding direct resume probe:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/application-concurrent-owners.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/application-concurrent-owners-verify.mjs docs/architecture/runtime-review-20261016/A/artifacts/application-concurrent-owners/run-9TCqEN
```

Final **run-9TCqEN passes observed-defect assertions**, not product acceptance. Two independent createLocalGateway processes25243/25244 use the same projectRoot/pilotHome/sessionKey web:application-concurrent-owner, the default shared runs/registry.json, actual authenticated SDK WebSockets, production ProjectRuntimeRegistry/ProjectSessionFactory/resumeAgentSession and default source stdio AgentLoop. Different run IDs run-child-a/run-child-b each request one real Bash append to application-shared-effects.txt. Model responses are deterministic via __testModelFactory; no loop double or session factory replacement is used. No sessionExecutionProvider is supplied, so this is default native execution composition, not isolated-provider/nsjail evidence.

The nativeSessionStorage layout adapter returns the unmodified createAgentProjectSessionStorage for the same historical paths, delegating persistence/checkpoint/writer/restore. Its only wrapper awaits the complete real restore, saves result, then waits on an audit release file. ProjectSessionFactory125-163 first restores for session admission and then calls resumeAgentSession, which restores again. Both workers pass both post-restore barriers with exactly the original four seed entries/sequence4; no write is injected or event rewritten. First model-stream barrier confirms both admitted their own run before either tool executes. Parent observes two actual .ts source sidecars, confirms effect file absent, then releases normal model tool responses.

Each application performs two model streams, one successful Bash/exitCode0 and one successful host turn_result; live SDK has turn_completed/completed and shared FileRunRegistry has both distinct records completed. Per-process live native history contains only seed plus its own run and passes domain validation. Every accepted_input.messages equals runtimeCommit.input, and the initial model request includes both seed and the new request. The actual file contains exactly child-a and child-b, one line per distinct requested run. These are two distinct valid operations, **not a same-run duplicate effect claim**. The native shared file nevertheless contains two entries at each sequence5-33, raw reader diagnostics=[], and fresh production ProjectSessionStorage.restore rejects sequence_not_increasing received5 after5. Thus complete application assembly does not supply a cross-process native-session owner in this tested configuration.

Source ownership: createLocalGateway818-823 allocates one SessionRouter per instance, whose beginTurn217-224 checks its own maps; ProjectRuntimeRegistry276-317 delegates each creation to its factory/native storage; ProjectSessionFactory125-163 independently restores/constructs handles. createLocalGateway874 creates a ProjectSessionWriteCoordinator whose class1-34 explicitly serializes transient writers inside one process, not long-lived native runtime ownership across processes. FileRunRegistry198-234 refreshes and file-locks its own mutation; key69-71 includes project/session/run, so both different runs are accepted. Registry lock correctness does not imply session-level exclusive admission. Native JsonlSessionPersistence retains only per-instance writeTail. No physical write failure or event corruption injection is needed.

After both application processes finish and dispose, third independent complete createLocalGateway worker25273 starts with ordinary default native storage (no adapter/gates). It submits both previous identities through SDK: records exactly match prior completed records, replay exactly equals saved runEvents. Native bytes and effects remain unchanged. New restart-new-run then fails gateway_submit_failed with the sequence restore error, registry failed, modelCalls0; native transcript and effect file still unchanged. This distinguishes intact run replay from failed native continuation after application restart. No repair, resequencing, retry of side effects, or fabricated interrupted classification is performed.

Reports retain both restore snapshots, first model barriers, SDK live/replay/records, each local runtime log/requests, merged raw JSONL, shared registry records, source process rows, actual effect file, third Gateway restart queries/new failure, stdout/stderr/argv/exits and provenance. Three host workers exit0 with no watchdog/spawn error; two source sidecars were observed then all recorded process groups/PIDs are absent. Initial run-Uo8l4z passes the two-application competition before restart verification; it is retained. Final run-9TCqEN adds independent application restart and corrects report label to actual live result.type=success. Verifier parses physical JSONL independently and compares entry objects by entryId because raw reader sorts sequence/time; it does not mistake reader order for physical byte order. Source/tests dirty status equals provenance, syntax/scoped whitespace/26-row ledger verification passes; no build/install or unchanged unit rerun.

This closes the selected low-level-to-application evidence gap only for two explicitly launched default native Gateway instances sharing storage and distinct run IDs. It does not prove external server launch policy, same-run duplicates, same-process admission failure, real model/network/provider, isolated SessionExecutionProvider, Linux/nsjail/cgroup, remote persistence, physical crash/power loss, browser/StaffDeck/SOP or production deployment acceptance. A-PERSIST-001 retains its existing cross-process fencing status; joint acceptance must reject a losing session owner before native/model/tool side effects and define registry/native divergence recovery. **26 rows / 17 reproduced-open / 9 conditional-contract-gap** remain; overall A audit active.

## 2026-10-18 Nested Auxiliary Fork Production Generation And Cold Consumption

A-only `nested-auxiliary-fork.mjs` closes a bounded evidence gap in the earlier helper-level nested-sidechain selector. It uses production payload generators, the formal web fork function and three sequential independent source processes, rather than manually inserting child host payloads:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/nested-auxiliary-fork.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/nested-auxiliary-fork.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/nested-auxiliary-fork/run-KLtAFJ
```

Final **run-KLtAFJ passes observed-defect assertions**, not product acceptance. Seed worker31438, fork worker31442 and reopen worker31443 each exit0 without watchdog. An A-local file-backed audit host store delegates real AsyncTranscriptStorageAdapter append/read/replace/artifact/backup calls and retains snapshots after each phase plus call traces. The store is sequential and is not claimed to implement concurrent production locking/atomicity. No model, loop, session factory or transport double is involved because those layers are not invoked.

Seed uses the production adapter primary storage and its inherited createSidechainStorage. It records parent/child accepted inputs, assistant tool calls and matched tool-result references, file snapshots and assistant text via real writers. ToolResultBudget.applyToMessage spills the same-sized primary/child text through actual filesystem APIs. FileHistoryStore.trackEdit creates actual backups of primary.txt/child.txt and records snapshots via the writer. Primary storage exposes both host ports, child exposes neither. Seed verifies exact generated artifact and backup bytes before continuing; there is no host-store preseed or injected storage failure.

Formal forkWebSession restores source, selects the final parent assistant entry, invokes the adapter's recursive transcript copy plus auxiliary helpers, and publishes a new primary transcript through replace. readSubagentWebMessages returns child answer. Fork process checks source local primary/child artifact files still exist and original child backup remains local; primary backup is host-owned. This avoids mistaking an already-missing source payload for failed copying.

The third process creates a fresh adapter, removes only the project's .pilotdeck workspace cache, and preserves the original source child backup under pilotHome. It restores the target primary log, reads the target child transcript through its retargeted subagent_started reference, creates the formal target child storage, then calls production ToolResultBudget.hydrateReferences and restoreBackup. Target child transcript location matches createSidechainStorage's layout. It writes rewind results to separate audit files, leaving source tracked files and backup unchanged.

| Surface | Primary | Child |
| --- | --- | --- |
| Production generated artifact and backup | exact expected bytes | exact expected bytes |
| Exposed host auxiliary ports | artifact + backup | neither |
| Durable transcript and successful fork | present | sidechain copied; answer readable |
| Target reference | retargeted to new session | retargeted to new child directory |
| Host blob copy | one artifact + one backup | zero artifact/backup |
| Fresh process after cache removal | payload materialized; rewind restored | payload not materialized; rewind missing |
| Separate rewind file after attempt | primary before edit | after edit remains |

Source mapping: AsyncTranscriptStorageAdapter123-174 builds the base storage/provider and augments only the returned primary object; ProjectSessionStorage387-393's inherited child factory preserves transcript storageProvider but does not gain artifact/backup ports. ToolResultBudget110-130 returns early from hydrate without artifactStorage;311-314 writes host payload only when that port exists. FileHistoryStore129-164 passes the optional backup port to production backup creation. forkSession449-466 copies sidechains, then backups/artifacts, then publishes primary. Adapter287-313 scans only primary file snapshots. Adapter342-381 recursively reads sidechain entries but uses source primary toolResultsDir/artifact storage; collector424-447 excludes nested child paths. Child references are retargeted by forkSession280-327 while auxiliary bytes are absent. restoreBackup47-58 reports missing without changing the rewind target.

Verification compares every source transcript/artifact/backup record with the post-seed snapshot, all host store state with the post-fork snapshot, primary and child output bytes, empty target child blobs, read diagnostics=[], expected port exposure, original source child backup and actual worker exits/PID absence. Store traces show no child auxiliary host call at any phase. Source/tests dirty state matches provenance, scoped whitespace and ledger26/17/9 pass. Initial run-JynmDN retains the basic three-worker result. Intermediate run-RwdO0f adds store snapshots/traces; both earlier rounds removed original source backup directories after successful generation/fork. Final run-KLtAFJ narrows cache removal to .pilotdeck and preserves source child backup, confirming missing target rewind independently of source-backup deletion. No build/install/stage/commit or original source/test edits.

This establishes conditional auxiliary ownership/publication loss for the current async adapter's inherited child layout through formal fork and fresh process consumers. It does not establish actual subagent execution, SDK/WebSocket/full createLocalGateway integration, model/tool side effects, remote backend recovery, concurrent writers, process kill, nsjail/isolation, browser/StaffDeck/SOP or production deployment acceptance. Existing **A-ARTIFACT-001 conditional-contract-gap** remains; joint acceptance needs capability propagation or explicit local-child copy policy and diagnostics when published references cannot be independently consumed. **26 rows / 17 reproduced-open / 9 conditional-contract-gap**, overall audit active.

## 2026-10-18 Independent Production TCP Sidecar Steer Commit And Response Loss

A-only `steer-tcp-process.mjs` adds actual independent TCP sidecar processes to the earlier formal stdio steer matrix and a distinct successful-save/response-loss interleave:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/steer-tcp-process.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/steer-tcp-process.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/steer-tcp-process/run-wmeNXV
node --import tsx --test tests/agent/modules/steer-commit.spec.ts tests/agent/session/turn-steer-delivery.spec.ts
```

Final **run-wmeNXV passes four observed-behavior cases**. Sidecar processes36914/36925/36927/36934 use production AgentLoopSidecarServer, AgentLoopSidecarTcpServer and the default createSidecarExecution/real AgentLoop. The A wrapper only binds port0, writes readiness and gracefully closes on SIGTERM. Host uses createAgentSessionWithStorage, native storage/recorder, ordinary TCP connection provider, explicit SessionRouter/InProcessGateway, FileRunRegistry, GatewayServer/GatewayWsClient/RemoteGateway and authenticated loopback SDK. Model prepare/stream responses are deterministic host ports; no real model/provider call or tool execution is claimed. No loop/session factory double is used. Bidirectional frames are copied into reports without editing payloads except deliberately withholding the one selected response in the fourth case.

The host first model stream enqueues two steer items through SDK steerTurn. Normal proves each steer has exactly one native receipt entry identical to the applied event before SDK receives it; both messages reach the second model request. Before-write/after-write deliberately fault only the second recordDurableMessage. The fourth case does not fault storage: it delegates the normal save, captures the successful entries receipt, suppresses that response and closes the actual TCP connection before its send. Response correlation is on response.inReplyTo = request.messageId, with request.kind=request/method=module_call. Receipt entryId is independently matched to the second durable steer. No claim of natural network failure, disk failure or sidecar process death.

| Case | Durable Steers | Applied / Unapplied | Host Result / Registry | Fresh Operation | Cold Conversation Steers |
| --- | --- | --- | --- | --- | --- |
| normal | 1,2 | 1,2 / none | success / completed | terminal | 1,2 |
| second save before-write rejection | 1 | 1 / 2 | error(model_error) / completed | unknown(TRANSPORT_INTERRUPTED) | 1 |
| second save after-write explicit unknown | 1,2 | 1 / none | absent / interrupted | unknown(AGENT_LOOP_RESULT_UNKNOWN) | none |
| second successful save, response dropped/socket closed | 1,2 | 1 / none | error(model_error) / completed | unknown(TRANSPORT_INTERRUPTED) | 1,2 |

All SDK histories retain all actually saved steer messages. All fresh native restores have diagnostics=[]. Normal has two model streams; each failure has one, so no subsequent model consumes the second guidance in a failure case. Only before-write has discard:steer-2 and steer_unapplied; both persisted-second cases hit native domain rejection when close tries to discard an already-consumed durable item. After-write and dropped-response have the same insert/claim-only mutation sequence, but their host/registry/conversation representations differ. Applied receipt observations are retained and matched to fresh native entries, not inferred from event ordering alone.

Protocol/source chain: TurnSteerDelivery35-48 claims before persist and treats unknown receipt as an exception;57-59 acks then projects on applied. HostSteerCommit20-43 freezes durable receipts/messages,48-57 confirms before applied forwarding. agentLoopSidecarClient401-412 confirms incoming steer_applied before yielding it. Before-write produces HOST_MODULE_FAILED response with no outcome/final, then production server402-419 publishes failed final containing only payload.error. Client1347-1380 rejects that payload for missing result/messages and713-736 records unknown but preserves the original malformed-terminal Error. After-write carries AGENT_LOOP_RESULT_UNKNOWN through server unknown final and host preserves unknown. For actual socket close, client713-736 reconciliation likewise records TRANSPORT_INTERRUPTED then its nested catch swallows the unresolved reconciliation exception and rethrows the original transport Error. TurnRunner584-607 does not recognize that ordinary Error as unknown, adds close's invalid_inbox_mutation diagnostic, and finalizes an error/model_error host result. Therefore registry completed is completion of a host error result, not execution success or resolved operation. The retained second successful receipt and missing applied/unapplied remain distinct facts.

After each initial host endpoint and sidecar are disposed, a new independent Gateway receiver process36924/36926/36933/37004 opens the same registry/native storage with a session factory that throws if invoked. Duplicate submit exactly equals original persisted runEvents, runGet/runReattach exactly match original records, creation count0 and native bytes unchanged. Stable durable history messages/metadata/total match. New receiver stream overlay is empty, whereas the original endpoint retains volatile terminal events. For incomplete after-write history, only the read-generated incomplete-turn status createdAt is excluded from stable-message comparison; its full remaining content and every real durable message timestamp remain compared. This is an intentional persistence-vs-volatile boundary.

All four TCP sidecar process groups and four receiver PIDs are absent, each child exit0, no watchdog. Sidecar readiness/address/argv/exits, stdout/stderr, native JSONL/checkpoints, registry, full live/replay/history/projection/ledger facts and protocol frames remain under the final run. Same-endpoint duplicates assert unchanged modelCalls/steerWrites/native bytes/protocol frame count. Independent verifier rechecks exits, native entry objects, receipt identities, final protocol shapes, failed response codes, second model inputs, mutation sequence, receiver replay/history and source/tests provenance. Syntax and scoped whitespace pass, ledger remains26/17/9. Adjacent source HostSteerCommit/TurnSteerDelivery controls are **7 pass,0 fail,0 skip**, confirming ordinary gating/replay/enrichment behavior without covering this transport interleave.

Retained iterations: run-9xi9zS completes the original three TCP cases. run-8FPCm0 fails the new drop assertion because its request-kind selector did not match; run-rZpayf fixes kind but incorrectly correlates inReplyTo with requestId, so no response is dropped there either. run-IqRpYK drops exactly one successful response and captures the fourth behavior, then fails an overstrong expectation that all unknown cases omit host terminal/conversation. run-FWLJLu fails receiver whole-history comparison on expected volatile stream overlay; run-GarrKs narrows to history but fails on the generated incomplete-status read time. Final run-wmeNXV distinguishes these fields explicitly and passes all four cases/receivers. No prior run is deleted, rewritten or called a product pass.

This strengthens existing A-STEER-001 and M03/X08/X09/M04/X11 unknown/reconciliation gates. Joint acceptance must preserve authoritative uncertainty across original transport error handling, reconcile successfully saved but unconfirmed guidance, and define host result/registry/history/conversation consistency without automatic replay of external effects. No production source/tests changes, shared build, dependency install, stage or commit. No full createLocalGateway application bootstrap, natural network outage, remote backend, real model/provider/tool, process kill, Linux/nsjail/isolation, browser/StaffDeck/SOP or deployment acceptance. **26 rows / 17 reproduced-open / 9 conditional-contract-gap** remain; overall A goal active.

## 2026-10-18 Host Finalize After Known Operation Success And Owner SIGKILL

New A-only `host-finalize-process.mjs` probes the M03/M04/X08/X11 boundary between a completed AgentLoop operation and host lifecycle/result completion:

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/host-finalize-process.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/host-finalize-process.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/host-finalize-process/run-HPQTMs
node --import tsx --test tests/agent/session/host-turn-finalization.spec.ts
```

Final **run-HPQTMs passes both observed-behavior cases**, using four independent host processes and four observed production source stdio sidecars. The formal createAgentSessionWithStorage/default source AgentLoop executes actual Bash to append original to original-effects.txt, then the deterministic host model returns original final answer. Production LifecycleRuntime/HookRuntime/callback executor runs SessionEnd. The registered audit callback records exact native/registry/live/process snapshots and waits for a release file. Only that callback wait is controlled; no native append failure, domain event rewrite, loop double or session factory double is used. There is no real model/provider network call.

At both callback gates, native has one successful Bash tool_result, complete paired assistant/tool durable messages and agent_loop_operation_terminal(outcome=completed, result=success). There is no host turn_result, SDK turn_completed or registry terminal; registry is running, session snapshot running. Two model streams completed. The original source stdio sidecar was observed during the first model stream and is already absent from the owner's direct children at the gate; after the run all recorded sidecar PIDs are absent. Hook execution events contain SessionEnd started. Thus killing the host here does not kill an active loop or make its result unknown: it interrupts host finalization after known operation success.

Release case owner41988 receives the audit release file, the callback returns normally, and production host commits one successful turn_result, settles and emits completion. Owner exits0. Independent restart42010 replays the completed old run without constructing a session or changing native bytes, then new continued-run formally resumes the session, includes original paired tool history/answer in its first model request, executes one Bash append continued to continued-effects.txt and completes. Final cold native restore contains original-run/success and continued-run/success, with no diagnostics.

Kill case owner42020 is SIGKILLed and reaped while the callback waits. No release file is written. Independent restart42050 opens ordinary FileRunRegistry/native storage and SDK endpoint. The registry marks original-run interrupted; exact duplicate submit replays the original10-event persisted prefix, with no public terminal. runGet/runReattach agree. Duplicate creates no session, makes no model call, leaves native unchanged and does not rerun the SessionEnd callback. The known native operation ledger nevertheless recovers terminal/success. This is distinct from operation result_unknown and from an injected registry append failure.

| Surface At Restart | Released Control | Killed In SessionEnd |
| --- | --- | --- |
| Old registry | completed | interrupted |
| Old duplicate replay | 11 events including completion | 10-event prefix, no terminal |
| Fresh operation ledger | terminal/success | terminal/success |
| Native original host turn_result | one success | absent |
| Cold original conversation | accepted input + assistant/tool/result/answer | accepted input only |
| SDK original answer history | visible | visible |
| New model request | includes old tool history/answer | old input retained, old tool history/answer absent |
| New actual Bash / host result | one effect / success | one effect / success |
| Final cold projection | full old and new conversation | old messages still omitted, new answer present |

The killed case's formal resume diagnostics are exactly the three incomplete-turn warnings for assistant tool_call, tool_result and final assistant messages. Fresh native envelope/domain restore diagnostics are empty; no malformed/duplicate sequence premise is involved. New continued-run succeeds with two model streams, one successful real Bash tool result, one successful host result and no SDK error. Old registry/replay remains identical after that success. Each actual effect file has exactly one line, including after duplicate new-run submission. This does not claim the new turn repeats the original action or that omitted context is already reconciled.

Source chain: AgentSession235-250 dispatches SessionEnd from hostLifecycle.end. TurnRunner243-273 runs host.turn.end-hooks before host.turn.commit-result;275-290 dispatches metadata and settle in finalization's finally, then330-336 publishes completion. LifecycleRuntime40-58 builds production hook input and delegates HookRuntime.run, whose callback executor awaits the registered handler. Source sidecar protocol already committed its operation result before host end. AgentTranscriptProjections164-177 retains accepted input but skips durable assistant/tool messages until completedTurnIds contains the turn via host turn_result. resumeAgentSession70-105 restores/replays those projections and publishes the new handle; neither a different new run nor Gateway duplicate queries the successful old operation to finish old host lifecycle. Registry owner-dead classification and retained replay do not reconstruct host result from native operation success.

Retained final artifacts include exact gate native/registry/events/hook/process snapshots, owner/restart PID/exit/argv logs, native JSONL/checkpoints/registry, SDK old/new live/replay/history, model requests, cold projections and recovered operation result, plus actual Bash files. Owner/restart exits are0/0 in release and SIGKILL/0 in kill, no watchdog. Observed sidecars41996/42012/42023/42061 all gone; all four host process groups absent. The verifier compares physical JSONL objects to final cold restore, prefix immutability to gate entries, accepted messages to receipt input, paired tool successes/host results, exact old/new replay, context visibility, outputs and source/tests provenance. Scoped whitespace/syntax and ledger26/17/9 pass.

Initial run-97qq3V retains both basic cases, but the gate's registry snapshot accidentally serialized unawaited Promises as empty objects; its gate native/effects and later registry results remain evidence, not authoritative gate registry fields. Intermediate run-lsHcSf awaits and asserts gate registry/events, adds mutation/receipt/tool checks. Final run-HPQTMs additionally uses a genuinely fresh final storage restore and verifies old replay/record and omitted messages remain unchanged after new success. Earlier runs retained, not substituted for final evidence. Adjacent source host-turn-finalization suite is **16 pass,0 fail,0 skip**, covering ordinary hook/error/unknown/consumer-close/result-write behavior with its documented loop fixture.

This adds a real host-process death and actual tool effect to the existing host-finalization/recovery boundary; no issue row is added or closed, and A-HOST-001 enabled() exception remains an independent direct-runtime case. Joint M03/M04/X08/X11 acceptance still needs an explicit policy for known successful operation plus unfinished host hooks/result, whether/when new run admission should reconcile that state, and consistent history/conversation/registry views. No full createLocalGateway bootstrap, real provider/model, remote backend, natural disk/power failure, Linux/nsjail/isolation, browser/StaffDeck/SOP or production deployment claim. **26 rows / 17 reproduced-open / 9 conditional-contract-gap**, overall A audit active.

## 2026-10-18 Original Checkpoint Reconciliation And Title Controls

`checkpoint-acceptance.md` maps all **30** original M01–M04/M18 internal checkpoints and **6** original X identities to existing symbols, discriminating evidence and remaining gates. The table distinguishes actual local Bash/process/application evidence from real provider/Linux/nsjail/deployment acceptance and preserves every open/conditional case. It corrects stale aggregate coverage descriptions without promoting AST classification to behavioral acceptance.

From the authoritative worktree, Node22.23.3:

```sh
node --import tsx --test tests/session/turn-metadata-tail.spec.ts
```

Result: **21 pass,0 fail,0 cancelled,0 skip**, exit0, TAP duration958.822666ms. The observed-output summary is retained in `artifacts/checkpoint-reconciliation-20261018.json`; it is explicitly not a raw TAP archive. Coverage includes title provenance/model selection, background reuse across two turns, manual pin, metadata reload, rejection handling, and selected native transcript/router closure. Tests483-521 use an InMemory writer and loop fixture;583-625 use a native writer but directly construct the session/runner, bypassing formal factory Handle disposal. They do not establish save-in-flight or factory teardown; the following probe addresses those specific paths. Metadata/disposal counterexamples remain open/conditional.

## 2026-10-19 Formal Factory Title Disposal And In-Flight Save

A-only `title-factory-disposal.mjs` uses production `createAgentSessionWithStorage`, default source stdio sidecar/AgentLoop, native storage or an explicitly injected production JsonlTranscriptWriter, and a deterministic host model port. Each case completes one successful turn/one model stream, observes one actual source sidecar PID, then holds the title provider. No test-only loop bypass is used. The provider intentionally ignores abort so the production guards can be compared.

```sh
node --import tsx docs/architecture/runtime-review-20261016/A/title-factory-disposal.mjs
node --import tsx docs/architecture/runtime-review-20261016/A/title-factory-disposal.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/title-factory-disposal/run-VoXcGj
```

Final run-VoXcGj and independent verifier exit0, **4/4 observed-behavior assertions**:

| Close path / selected writer | Title signal after close | Late metadata in event history | File after explicit unlink + title release |
| --- | --- | --- | --- |
| `created.session.dispose()` / native storage | aborted | none | absent |
| `created.handle.dispose()` / native storage | not aborted | one new aiTitle, next sequence/parent retained | absent |
| `created.handle.dispose()` / injected JsonlTranscriptWriter, no storage | not aborted | one new aiTitle, next sequence/parent retained | recreated with that one metadata entry |
| title save entered, then `created.handle.dispose()` / native storage | not aborted | one new aiTitle after releasing save gate | absent |

The fourth case gates `recordSessionMetadata` after the title callback has passed its disposed/abort guards but before invoking the original production save method; it is a controlled save-entry interleave, not an in-flight filesystem syscall. The other cases hold only the provider promise. Explicit unlink simulates the caller's post-close transcript deletion, not a full Gateway delete transaction. No faults are injected into the writer/persistence; no replacement writer or competing process is opened.

Source chain: createAgentSession137-170 creates metadata owner/TurnRunner;197-205 supplies Handle onDispose→disposeAgentSessionLifecycle→runtimeResources.dispose, without session.dispose. AgentHandle244-296 drains active work and invokes that configured disposer. Bundle316-334 disposes storage/owned scope/projections but not runner. ProjectSessionStorage353-363 flushes, then detaches persistence/projections without closing transcript or preventing future event append. Therefore native Handle closure leaves the title task alive and its successful later append becomes memory-only. The explicitly injected transcript has no storage disposer and remains physically writable, so it recreates the deleted path. Direct session disposal reaches TurnRunner712-721, marks disposed/aborts title/closes writer and suppresses that provider result. This extends existing **A-DISPOSE-001 conditional** ownership/release evidence; no issue row or severity changes.

Artifacts retain before native entries, late in-memory history, physical after-release bytes/absence, successful host result, model/title counts, signal and Handle state, observed source-sidecar PID/argv, provenance and verification. All four observed sidecars were already gone at report time; model count remains1 with no late model execution. `--verify` independently checks saved files, late sequence/parent, original success/no early aiTitle, source/tests status unchanged and ledger26/17/9. Initial run-RbCJE6 is retained: missing probe permissionContext caused agent_invalid_state before any model/sidecar; it is not used as the final runtime result. No real provider/network timeout, actual tool, independent host-process crash, Linux/nsjail, full createLocalGateway/delete, StaffDeck/browser or deployment claim. Whole audit remains active.

## 2026-10-19 A-DISPOSE-001 / E-11 Ownership Cross-Reference And Remaining Gates

Read-only comparison with `E/issues.md:113-123` and `E/evidence.md:440-490`: E-11 is **P2 confirmed**, with default createGateway/SessionRouter/closeSession and injected loop/title/InMemory writer plus factory rollback evidence. A-DISPOSE-001 remains **P2 conditional-contract-gap**. They share createAgentSession196-204,227-245→AgentHandle244-297→RuntimeBundle316-336, bypassing AgentSession289-292→TurnRunner713-721. The A addition is actual default source stdio/AgentLoop with deterministic host model, native JSONL and explicit transcript after-close deletion, plus controlled save-entry gate; E's fixture evidence is not relabeled as source-sidecar or disk evidence. E directory was not modified, statuses/severity were not transferred and no issue ID was added.

Function/line supplemental review is recorded in behavior-review.md, including default Gateway72-85, Router144-195/327-338/421-454/487-515, AgentFactoryProvider43-170, AgentRegistry46-107, InProcessGateway1977-2007, ProjectSessionFactory166-214/306-330, title helper and native provider48-200. These upstream owners repeatedly dispose the exact existing Handle; asAgentHandle428 preserves it rather than installing the bare-session disposer. `rg -n 'flushReadySessionTitle|finalizeSessionMetadata|sessionTitle' src/agent/turn/TurnRunner.ts` found flushReadySessionTitle only at its definition796; it cannot establish a live flush barrier. RunExecution612-627 calls title cleanup (unlink), not abort/await; native provider69-92 passes combined timeout/caller signals to complete without an independent Promise race. These are static facts, not a new provider hang reproduction.

Joint acceptance remains open across four scenarios: missing optional provider skips without inventing an owner; real disconnect/timeout must preserve main result and expose task ownership; unload must invalidate pending title and stop/drain metadata before persistence detach; replacement must prevent old-generation writes to new/deleted storage and preserve borrowed-resource ownership. Required cases include Gateway close/delete/shutdown/recreate, parent/child scope, repeated disposal, synchronous and asynchronous multiple cleanup failures, already-started durable save, and an ignoring-abort provider. Existing controls and run-VoXcGj cover only their explicit subsets. UNI-01/03/04/06/07/08 and X14→M04, X11→M21 with E-X15 are mapped in coverage.md; shared-sink/two-entity UNI-08, real provider/backend, actual filesystem syscall failure, Linux/nsjail, StaffDeck/browser and deployment remain incomplete. No repeated tests in this documentation/line-review step; actual goal inspected active, not complete/blocked.

Documentation verification checked scoped whitespace,34 local file link targets (file existence only),30 original checkpoint rows,6 original X rows,26/17/9 issue classification, source/tests git status against run-VoXcGj provenance, and absence of all four recorded sidecar PIDs. All pass after launching the checker with `env -u NODE_OPTIONS node --input-type=module`. Initial plain Node check exited1 before running any checks because NODE_OPTIONS imported missing `/Users/a1/.openclaw/proxy-preload.mjs`; no source, dependency or environment configuration file was changed. Both outcomes are retained in `artifacts/ownership-cross-reference-20261019.json`. This documentation check is not another runtime/test pass or full source-content equivalence proof.

## 2026-10-19 Complete Native Application SDK Delete And Late Title

A-only `title-application-delete.mjs` supplements the prior explicit unlink probe with **complete createLocalGateway/ProjectSessionFactory/default source stdio/AgentLoop**, authenticated Gateway SDK WebSocket `deleteSession`, native disk storage and subsequent application disposal/recreation. A transparent native storage adapter captures existing event history and wraps only the title metadata entry point; production writer, persistence and deletion are unchanged. Host model is deterministic; the project-generation title provider is intentionally held and ignores abort.

```sh
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-application-delete.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-application-delete.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/title-application-delete/run-vozsng
```

Final **run-vozsng,2/2 observed assertions**, independent verifier exit0. Each case has one completed original run/one model stream, then SDK delete while (1) title provider is pending, or (2) title result has passed runner guards and reached the wrapped metadata method before invoking the original save. That second gate is a save-entry interleave, not an in-flight filesystem syscall. SDK delete returns normally in both. No explicit unlink or manual close is substituted for the public operation.

| Observation | provider-pending | save-entry |
| --- | --- | --- |
| Original durable host result / entries | success /16 | success /16 |
| Old title signal after SDK delete | not aborted | not aborted |
| Disk after delete and after old title release | absent /absent | absent /absent |
| Old native event history after release | aiTitle at sequence17 | aiTitle at sequence17 |
| SDK list/history after delete and after release | empty /empty | empty /empty |
| Old registry/replay after delete, app recreation and new run | completed /unchanged | completed /unchanged |
| New same-session run | completed, one model stream | completed, one model stream |
| New native file / fresh restore | starts1,16 entries,diagnostics[] | starts1,16 entries,diagnostics[] |
| Old input/title in new request/native | absent | absent |

Source: createLocalGateway1128-1147 resolves project/key, awaits Router.close, creates deletion storage, verifies primary existence, deletes transcript/backups/artifacts/subagents and clears SDK config. InProcessGateway2172-2182 delegates normal deletion after its ephemeral check. The actual factory Handle releases original native persistence subscription without runner title cancellation. Its late append consequently enters the old runtime memory only; the fresh deletion storage does not make that old writer durable again. SessionList22-49 enumerates native `.jsonl` files and readWebSessionMessages69-99 reads durable entries, so neither observes the memory-only title. New same-session app factory restores a new native stream rather than the old disposed event object. Registry retains old completed-run facts independently of deleting the session transcript; this probe does not define whether deletion should erase run registry history.

Old sidecars14685/14704 and new sidecars14693/14717 were observed as actual `.ts` default source processes, all gone by reports and independently rechecked by verifier. Reports retain SDK list/history/registry/replay before/after, exact old native and late-memory entries, requests/new events/native file, provenance and process argv. Verifier additionally opens a fresh production storage, checks domain/envelope restore against final JSONL, old replay unchanged after new success, exact late sequence and ledger26/17/9; source/tests git status matches provenance. Both application instances per case are created sequentially **in the same host process**. The separately invoked verifier provides cold storage evidence, not independent OS-host Gateway restart or crash recovery.

Initial run-H0IiM0 passed the basic two cases and is retained. Enhanced run-vozsng adds old registry/replay checks after new success and fresh native restore/process-absence verification. Syntax check passes. One read-only result-summary command initially used a mistyped nonexistent workdir and did not start; rerun in the authoritative worktree returned the values above, with no runtime rerun caused by that typo.

This narrows A-DISPOSE-001 applicability: the earlier explicitly injected transcript/no-storage case can recreate a deleted physical file, while **default native complete application deletion did not reproduce resurrection** in either controlled window. The ownership gap remains observable as uncancelled title plus accepted memory-only metadata after confirmed deletion. A remains conditional, E-11 remains confirmed, no severity/row changes. At this checkpoint live dirty replacement was still pending; the following evidence supplies session-instance replacement within one project runtime. Project-generation reload, parent/child shutdown, already-started durable append, multiple disposer failures, non-native/remote storage and real title provider cancellation/drain remain unaccepted. No actual tool, real model/provider, network failure, Linux/nsjail, StaffDeck/browser, production deployment or full overall acceptance claim. Goal remains active.

## 2026-10-19 Complete Native Application Dirty Recreation With Pending Title

A-only `title-application-recreate.mjs` uses a single complete `createLocalGateway` per case, authenticated SDK WebSocket, production `SessionRouter`/`ProjectSessionFactory`, default source stdio/AgentLoop and native storage. It changes the explicit SDK filter from absent to `allowedTools=["bash"]` for the same project/session; the second captured model request has exactly the bash tool. There is no project scope change or injected execution provider. The deterministic model returns text only; no actual Bash invocation is claimed. The transparent native storage adapter delegates persistence unchanged and only captures storage instances plus gates the metadata record entry.

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/A/title-application-recreate.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-application-recreate.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-application-recreate.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/title-application-recreate/run-I5sOGA
```

Final artifacts: `artifacts/title-application-recreate/run-I5sOGA/`, both cases pass, runtime and standalone verifier exit0. The second model stream is held after formal replacement and `previousDisposed` completion, allowing release of the old title while the new runtime is active.

| Observation | provider-pending | save-entry |
| --- | --- | --- |
| Old title held before replacement | provider unresolved | guard passed, wrapped record entry held |
| Old native prefix / old run | 16 entries / completed | 16 entries / completed |
| Old title signal at new model gate | not aborted | not aborted |
| Old title after release | old memory metadata sequence17 | old memory metadata sequence17 |
| New memory / physical bytes across old release | unchanged | unchanged |
| New native sequence17 | new-run turn_started, different entryId | new-run turn_started, different entryId |
| Old late17/new durable17 parent | same last old entryId | same last old entryId |
| Final native | 32 entries / 2 success / diagnostics[] | 32 entries / 2 success / diagnostics[] |
| Current title | sequence32, new-run, input sequence18 | sequence32, new-run, input sequence18 |
| Project title provider factory / generate calls | 1 / 2 | 1 / 2 |
| Old/new duplicate | exact registry events, no extra model | exact registry events, no extra model |

Source read: `SessionRouter144-167` marks `tool_filter_changed`, calls factory replacement and awaits the old disposal. `AgentSession326-334` snapshots runtime state/file seed/metadata/writer cursor. `ProjectSessionFactory166-201` prepares, snapshots, creates/restores storage, restores previous cursor and constructs the new factory Handle. `AgentFactoryProvider65-87`/`AgentRegistry69-87` publish the replacement and delegate old Handle disposal. `ProjectSessionStorage349-364` flushes and detaches old persistence/projections; it does not close the old transcript/event runtime. Factory Handle still does not call session/runner dispose, so the old title controller remains active. The accepted old-memory metadata and new durable turn start are separate entries with the same sequence and parent, **not duplicated physical sequences**. The durable new stream has no obsolete title and restores cleanly. `SessionMetadataStore96-101` updates its old local snapshot after the accepted memory append; this does not mutate the new metadata store.

Reports retain exact before/final native entries, old late memory, new memory and physical bytes on both sides of release, per-turn title inputs/provenance, model requests/tool names, SDK history/list, registry records/events/replay and observed sidecar argv/PIDs. Old input remains in the new model/history as intended for continuation; obsolete title does not appear. SDK list displays only `current replacement title`. Sidecars26896/26909/26919/26938 were actual source `.ts` children, all gone and independently rechecked. The standalone verifier opens fresh production storage and compares domain/envelope restore with final JSONL, validates prefix preservation, old late/new durable parent and identity, title provenance, exact registry replay, no extra model, unchanged source/tests git status and ledger26/17/9. Status equality is provenance, not whole-source byte comparison.

This resolves the missing **same-application session-instance dirty recreation evidence**, not every generation gate: the project title provider factory runs only once, so this run does not exercise project-runtime generation reload. The following run separately covers explicit extension generation replacement. The save-entry gate precedes the original metadata record call, not an in-flight filesystem syscall. No parent/child tree, real provider cancellation/drain, natural network/storage failure, independent host restart, Linux/nsjail, StaffDeck/browser or deployment acceptance is inferred. A-DISPOSE-001 remains P2 conditional; E-11 is read-only P2 confirmed; no issue/severity/26/17/9 change. Two initial multi-file documentation patches failed context validation and were atomic/no-write; corrected exact-context patches applied without rerunning runtime evidence. Goal remains active.

## 2026-10-19 Explicit Extension Project Generation Replacement With Pending Title

The same A-only probe now has `--project-reload`. Final `artifacts/title-project-reload/run-nLCbPm/` retains two cases. Each uses one complete createLocalGateway, formal authenticated SDK `reloadExtensions({projectKey, changedPaths:["audit-explicit-reload"]})`, default source stdio/AgentLoop and native storage. No tool-filter/config/file-content change is made: the captured old/new model tool lists match exactly. This isolates the production explicit extension invalidation/dirty recreation path. Deterministic model/provider gates and transparent storage adapter remain explicit premises.

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/A/title-application-recreate.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-application-recreate.mjs --project-reload
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-application-recreate.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/title-project-reload/run-nLCbPm
```

Both runtime and separately invoked artifact verifier exit0. Reports capture actual public registry runtime references/state and per-provider instance ordinals, not an inferred generation from model count.

| Observation | provider-pending | save-entry |
| --- | --- | --- |
| After SDK reload returns, old runtime | retired, sessionLeases1 | retired, sessionLeases1 |
| Old provider dispose at that point | none | none |
| At replacement model gate, old runtime | disposed, sessionLeases0 | disposed, sessionLeases0 |
| Current runtime | different object, active, sessionLeases1 | different object, active, sessionLeases1 |
| Provider factories / title generate instance | 2 / old1,new2 | 2 / old1,new2 |
| Old provider dispose before release | returned once, ordinal1 | returned once, ordinal1 |
| Old title signal after old runtime dispose | not aborted | not aborted |
| Old late entry | memory sequence17 only | memory sequence17 only |
| New memory/physical bytes across old release | unchanged | unchanged |
| Final native / title | 32 entries,2 success,current at32 | 32 entries,2 success,current at32 |
| Fresh native restore / old+new replay | consistent / exact | consistent / exact |

Function/line ownership read: GatewayRuntimeRefreshBundle84-107 calls registry.invalidate(project) and Router.markProjectDirty, with synchronous invalidation before the successful SDK reply. It does **not** exercise Registry.performReload's build/stage/publish loop461-499. Registry390-399 removes the current runtime from lookup and retires it;419-428 keeps the old runtime resources alive while its session lease is1. The next formal factory prepare resolves/builds a new runtime/provider. ProjectSessionRuntimeBundle217 adds the project lease first; GatewaySessionResourceLeaseBundle25-43 releases its resource list in reverse order with per-lease catch/aggregate. Factory306-330 invokes that aggregate when the old Handle is replaced. Registry402-415 decrements the exact runtime lease to0 and awaits its retirement disposal;439-450 shuts down background subagents, awaits resource bundle and marks runtime disposed in finally. ProjectRuntimeResourcesBundle408-437 invokes optional title-provider cleanup with other resources. At the new model gate, all observed old-runtime disposal facts are terminal, but the host runner has still not aborted its title controller.

SessionTitlePort defines optional generation-level cleanup, while its comments retain metadata/durable ownership with host Session/Turn. The audit provider records its dispose invocation/return and deliberately leaves pending generate promises unresolved; it has no independent drain implementation. This demonstrates that the host's old task remains callable after generation release under that explicit provider contract. It does not prove that a real provider with its own cancellation/drain necessarily behaves the same. Native title provider has no dispose implementation and passes caller+timeout signal to modelRuntime.complete, but no real model timeout or native modelRuntime disposal is exercised by this injected provider.

As in session-only replacement, old late17 and new durable turn_started17 have different entryIds and the same old last-entry parent. No duplicate physical sequence or obsolete title is present in final native. New title provenance is new-run/titleMessageSequences[18]; original16 entries are unchanged, SDK history retains both inputs, list displays current title, both run records remain completed and duplicate submits exactly replay without additional model calls. Four observed source sidecars32926/32934/32954/32967 are absent after completion and independently rechecked. Standalone cold storage restore/domain validation matches final JSONL with diagnostics[], source/tests git status matches provenance, ledger stays26/17/9. The prior run-I5sOGA artifacts remain verifiable with the extended script.

Initial run-XMMpSi also passed the basic generation observations, but changed allowedTools at the same time. It remains retained as a mixed-trigger run; final run-nLCbPm removes that extra trigger and asserts identical old/new tool lists. The strengthened current verifier targets the final isolated-trigger run; the earlier mixed run is not claimed to satisfy its identical-tools assertion. No source/tests/build/install/shared dist/lockfile modifications or E writes were made. Remaining gates include config watcher/staged reload failure and rollback, multiple session leases, parent/child trees, actual durable append in flight, disposer multi-failure and real provider cancellation/drain. A-DISPOSE-001 remains conditional, E-11 remains read-only confirmed; overall goal active.

## 2026-10-19 Title Persistence Acknowledgement During Generation Replacement

A-only `title-persistence-reload.mjs`, final `artifacts/title-persistence-reload/run-JEaTbp/`, adds the previously missing started-save window. It wraps production `storage.persistence.append`: first awaits the original native JSONL append, then holds its return only for the old title. The original writer/runtime/persistence/restore/factory remain active. This is an explicit audit delay after a completed filesystem append, before persistence subscriber acknowledgement; **not an interrupted filesystem syscall**, natural disk fault, thrown unknown or competing host.

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/A/title-persistence-reload.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-persistence-reload.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-persistence-reload.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/title-persistence-reload/run-JEaTbp
```

Both cases start with the same successful old turn/16 native entries and hold a title whose physical sequence17 has already been independently read. At that point old runtime cursor is still16. The control releases acknowledgement and lets the metadata save finish before formal SDK extension reload. The interleaving keeps the acknowledgement held, requests the same formal SDK reload and starts a new run. A transparent observer around new storage.events.restoreState records its actual before/supplied/after values and releases the old acknowledgement only after observing the override. It does not change that call's argument or behavior. Old storage disposal flush is allowed to finish normally after release; neither old nor new append throws.

| Observation | ack-before-reload | ack-during-reload |
| --- | --- | --- |
| Physical title written / old cursor at gate | 17 / 16 | 17 / 16 |
| New restored cursor before override | 17 | 17 |
| Supplied old snapshot / cursor after override | 17 / 17 | 16 / 16 |
| Old final memory entries | 17 | 17 |
| New native turn_started | 18 | 17, duplicates physical title17 |
| Final native / last sequence | 32 entries / 32 | 32 entries / 31 |
| Old/new host success / registry | both success/completed | both success/completed |
| Raw reader diagnostics | [] | [] |
| Independent cold restore | matches final entries | sequence_not_increasing |
| New title generation call | none, old title inherited | generation2 called, returns null |
| Final metadata tail aiTitle | persisted old title | absent |

The initial16 prefix and original physical title17 remain unchanged. In the delayed case, the two physical17 entries have different entryIds and the same old last-entry parent; one is old-run session_metadata, the other new-run turn_started. New event memory also contains both entries and returns diagnostics[], so this is **physical/logical corruption**, distinct from prior old-memory-only17. Both model requests/host results succeed, and the second request retains old input. Title signal remains un-aborted; project provider factories run twice, old provider dispose returns once.

Source: TurnRunner639-643/JsonlTranscriptWriter89-90 snapshot the eventStore cursor without awaiting pending save. SessionRuntime143-152 validates/publishes and only then advances sequence/history; SessionPersistenceBinding7-18 propagates persistence completion. ProjectSessionFactory171-180 snapshots before creating/restoring new storage, then unconditionally overrides its restored event cursor from the earlier snapshot. ProjectSessionStorage337-346 had already restored/validated the physical title17. SessionRuntime124-129 validates scalar shape only, lowers sequence/lastEntryId and resets domainState while retaining restored committedEntries/entryIds. After old append eventually returns, there is no mechanism to revise the copied replacement cursor. New append validation compares17 against lowered16, accepting duplicate physical sequence. A control with fully settled title has no regression. This supplies a single-application, successful-save route to existing **A-PERSIST-001**, without ack-loss rejection or dual host admission.

For delayed case only, the probe closes/disposes the complete app and creates a new complete createLocalGateway in the **same OS host process** with production default native storage. Both old/new completed records and exact duplicate replay survive. A distinct continued-run fails before any model call with SDK error `gateway_submit_failed`, message `Session event sequence must increase strictly: received 17 after 17.` The registry records that continuation as failed; native remains exactly unchanged. Attempted durable Gateway status also logs the same native restore validation failure. This warning is expected observed behavior, not probe environment failure. Registry replay availability is separate from session continuation viability.

Observed actual source sidecars39189/39197/39207/39232 all exit and are independently absent. Standalone verifier compares physical entries/new memory, immutable original prefix, handoff values, both duplicate identities/parents, host success/registry replay, unchanged native after failed app continuation, cold control/counterexample, source/tests git status and ledger26/17/9. No broad suite/build/install was run; syntax/scoped documentation checks supplement the focused real socket/process/native probe.

Initial run-5MfuVM passes the basic two-case cursor/cold matrix and is retained without app-restart fields. Enhanced run-OBcYVB retains full app recreation reports but exits1 because an assertion wrongly expected internal `sequence_not_increasing` code in public SDK events; actual public mapping is gateway_submit_failed plus the original validation message. Correcting only that assertion makes its saved artifacts independently verify. Final run-JEaTbp reruns the enhanced matrix and exits0, with the expected status-write warning above. Earlier runs are preserved; no production patch, issue closure, severity transfer or E edit. A-PERSIST-001 stays P1 reproduced-open, A-DISPOSE-001 P2 conditional, E-11 read-only confirmed;26/17/9. Staged rollback is supplemented below; watcher-specific behavior, multiple leases/parent-child, in-syscall interruption and real-provider shutdown remain unaccepted; goal active.

## 2026-10-19 Two-Project Staged Config Reload Rollback And Retained Title

A-only `title-staged-rollback.mjs`, final `artifacts/title-staged-rollback/run-NBGOxw/`, uses two `.cwd`-registered projects, distinct session keys, one complete createLocalGateway/SDK WebSocket and production default source sidecars/native storage. Project configuration is selected explicitly with PILOTDECK_CONFIG_PATH pointing inside A artifacts; maxOutputTokens is changed1024→1025→1026. The project memory factory returns no provider normally and intentionally throws only for B while failure is enabled. Its stage occurs after that project's title provider has been created, so rollback must dispose both the completed A candidate and partial B candidate. This is an injected composition failure, not provider network/disk failure.

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/A/title-staged-rollback.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-staged-rollback.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-staged-rollback.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/title-staged-rollback/run-NBGOxw
```

Run and standalone verifier exit0. Six actual turn/model/sidecar executions all complete: original A/B, continuation A/B after rejected refresh, continuation A/B after successful refresh. Old title providers are held across the failed refresh and released before the successful refresh. A transparent wrapper around registry.reload delegates its original Promise and records the actual completion/rejection, allowing the audit to distinguish SDK config-load reply from runtime acceptance. It does not change reload order or result.

| Observation | Result |
| --- | --- |
| SDK reloadConfig after changing1025 | reloaded=true, changedPaths agent.maxOutputTokens |
| Actual staged runtime refresh | rejected: audit memory stage failure |
| Candidate title cleanup before failure observed | B2 once, A2 once |
| Old A/B runtime after rejection | same object, active, lease1, token limit1024 |
| ConfigStore after rejection | token limit1025 |
| Same config reload again | reloaded=true, changedPaths[], no second runtime reload |
| Original/after-failure model token limits | 1024,1024,1024,1024 |
| Old title controllers / title save | not aborted / retained title durable in each project |
| Change1026 with failure disabled | actual staged reload succeeds |
| After success, before turn replacement | new A/B active lease0/token1026, old retired lease1 |
| After A/B subsequent turn | new active lease1, old disposed lease0, old title dispose once |
| New model token limits | 1026,1026 |
| Final native / fresh restore | each47 entries, sequences1–47,3 successes, diagnostics[] |
| Original run duplicate | exact saved registry replay, no extra model |

Function review: PilotConfigStore60-97 loads/diffs, updates currentSnapshot and publishes before the asynchronous runtime acceptance. RefreshBundle134-163 starts registry.reload via void Promise; it marks Router dirty only after success and warns on rejection. SDK reloadConfig71-81 awaits configStore.reload and returns its changedPaths, not the runtime refresh Promise. Registry461-499 queues staged reloads, builds all current projects before publication, catches failure, awaits both partial-build disposal and already-staged runtime disposal, then rethrows. Existing runtimes are neither replaced nor retired on that failure. BuildRuntime1456-1482 supplies the partial bundle cleanup callback. ProjectRuntimeResourcesBundle346-355 retains title provider before ProjectMemoryBundle.stage397, ensuring this injection exercises real cleanup of both candidate types. Old generation leases retain both pending title tasks and sessions; metadata persistence remains attached. A successful later refresh retires old runtimes; formal session replacement releases their exact leases/providers as previously reviewed.

Because ConfigStore already holds1025, repeating reload with identical content yields changedPaths/classes empty; RefreshBundle136 returns without retry. The probe verifies subsequent actual model requests remain1024 until a distinct config change1026 triggers a new refresh. This is a concrete config-snapshot/runtime-generation acceptance distinction and retry contract gate. It is not declared a new issue without a joint owner decision about SDK reload semantics, and successful cleanup is not whole configuration consistency acceptance. Config watcher remains enabled and may observe the same file; explicit SDK reload is used for captured replies, no independent watcher timing/order acceptance is claimed. No real title model, tool invocation, remote provider, Linux/nsjail, StaffDeck/browser or deployment proof.

Reports retain SDK replies/refresh outcomes, runtime identities/states/leases/config limits, provider generation calls/disposals/signals, six model requests/turn records/events, per-project final native and exact replay. Sidecars14190/14222/14245/14256/14304/14369 were observed as source `.ts` children and all are absent. Standalone verifier fresh storage restore equals each saved final reader result and physical JSONL, checks actual model token limits, cleanup ordinals, no duplicate execution, source/tests git status and ledger26/17/9. Syntax and A-local whitespace/link/checkpoint checks supplement this probe.

Initial run-a7tSft is retained: missing project `.cwd` registrations caused all attempted submits to fail before model with gateway_dialog_recovery_cleanup_failed/Unknown projectKey; the later title poll therefore failed. An initial commentary incorrectly suspected gate ordering; reading raw registry corrected that diagnosis. One intervening apply_patch was a no-op, not a waiting-order fix. Final probe registers both projects and asserts completed immediately after each submit. The failed run is not counted as session/title runtime evidence. No production/test/build/install/E changes. A-RESTORE-003's stale claim that mismatched formal recreate had not reproduced was also reconciled to preceding run-JEaTbp, with its conditional status preserved. Existing26/17/9 unchanged; cleanup throwing is supplemented below, while multi-session leases/parent-child, watcher-specific firing and real-provider cancellation/drain remain pending. Goal active.

## 2026-10-19 Staged Candidate Title Cleanup Async Rejection Versus Sync Throw

The same A-only `title-staged-rollback.mjs` adds `--cleanup-mode async|sync`. Final async `artifacts/title-staged-cleanup-async/run-j7TjTn/` and sync `artifacts/title-staged-cleanup-sync/run-1eln0L/` each run the complete two-project/six-turn native SDK matrix. Both retain the original B memory-stage exception and make both generation2 candidate title disposers fail. Only the failure form differs: return Promise.reject versus synchronous throw. An application-selected LSP factory creates the real `LspService`, wrapping only its dispose invocation with a counter and delegating to the original method. No LSP server/workspace action is deliberately started.

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/A/title-staged-rollback.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-staged-rollback.mjs --cleanup-mode async
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-staged-rollback.mjs --cleanup-mode sync
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-staged-rollback.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/title-staged-cleanup-async/run-j7TjTn
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-staged-rollback.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/title-staged-cleanup-sync/run-1eln0L
```

Both final runtime executions and standalone verifiers exit0. The expected refresh warning is an AggregateError with exactly three children: original stage failure, B title cleanup failure, A title cleanup failure. Outer Registry.performReload482-494 therefore preserves both cleanup errors in either mode. SDK still reports config load reloaded=true; old runtimes/sessions remain active, pending old titles save to disk, identical-config reload does not retry, and a distinct1026 config later refreshes successfully. Each mode has six completed runs/requests with token limits[1024,1024,1024,1024,1026,1026], two native47-entry logs/three successes each, correct cold restore and exact original registry replay.

| Cleanup observation | async rejection | synchronous throw |
| --- | --- | --- |
| Candidate title cleanup invoked | B2,A2 once | B2,A2 once |
| Outer reload errors | stage+B title+A title | stage+B title+A title |
| Candidate LSP dispose before refresh rejection | B2,A2 once | neither invoked |
| Candidate LSP dispose after complete app.dispose | still once each | still absent |
| Audit final fallback | original LSP disposers called after recording application cleanup | original LSP disposers called after recording application cleanup |

Source line review confirms the mechanism: ProjectRuntimeResourcesBundle416-425 constructs an array of immediate disposer calls for Promise.allSettled. A returned rejected Promise permits evaluating all remaining expressions; a synchronous title dispose throw at420 aborts array construction before LSP421, execution422, router423 and model424 calls and before memory428-434 cleanup. Those later owner calls are statically skipped; this probe directly measures LSP only, not all later resources. The outer registry still sees each async disposeResources rejection and aggregates both candidates. Bundle402-405 caches its rejected dispose Promise, and failed staged candidates are not present in published runtimes, so later normal application shutdown does not call candidate LSP cleanup. No retry or resource leakage repair is implemented in this audit.

`cleanup.json` is saved after full app.dispose, before direct manual fallback: sync contains only A1/B1/A3/B3 LSP disposals, async also includes B2/A2. Fallback then invokes captured original LSP dispose for all six instances (idempotent for already disposed ones); this prevents the audit from leaving its own resource instances unhandled. Verifier separately checks the pre-fallback record and six manual fallback targets, so fallback is not counted as application success. Since no LSP server is intentionally running, the result proves skipped lifecycle calls, **not actual LSP child-process leakage**. General resources with live external occupancy and real provider cleanup remain unverified.

Final sync sidecars17860/17871/17879/17889/17931/17944 and async18054/18065/18078/18085/18093/18106 are observed source `.ts` processes and all independently absent. Source/tests git status equals provenance,26/17/9 unchanged; standalone verifiers freshly restore both logs. Original normal rollback run-NBGOxw remains independently verifiable. Initial async run-41f7NK and sync run-bZ7kzO retained basic six-turn/cleanup-call evidence, but do not have the later `cleanup.json` application-dispose/fallback observations; only final runs are claimed against the strengthened verifier. One functions.exec attempt had JavaScript syntax error and executed no patch/command; corrected call applied the instrumentation. No production/test/E writes or issue status changes. Evidence extends A-DISPOSE-001 conditional cleanup/aggregation boundary, E-11 stays read-only confirmed; overall goal active.

## 2026-10-19 Shared Project Generation With Two Session Leases

A-only `title-generation-leases.mjs`, final `artifacts/title-generation-leases/run-4GgeeF/`, executes two complete native application cases. Each creates A/B sessions in one project/runtime, holds both old title proposals, invokes formal SDK extension reload, replaces only A through a new submitted turn, then formally closes B. Default source stdio/AgentLoop and production native storage are used. The deterministic model returns text only, so no actual tool or real provider network is claimed. The transparent storage adapter only observes title record completion and captures native runtime instances; no persistence failure or cursor override is injected.

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/A/title-generation-leases.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-generation-leases.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-generation-leases.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/title-generation-leases/run-4GgeeF
```

Runtime and independently invoked artifact verifier exit0. Cases differ only in whether B's old title is resolved before or after the last old session lease is released by SDK closeSession. A's old title is always resolved after its replacement while the old provider remains alive for B.

| Observation | before-last-close | after-last-close |
| --- | --- | --- |
| Original runtime / two session leases | active / 2 | active / 2 |
| After SDK reload | retired / 2 | retired / 2 |
| After A replacement | old retired1, new active1 | old retired1, new active1 |
| Old provider dispose at partial replacement | not called | not called |
| Old A title while B retains provider | memory17 only | memory17 only |
| After B SDK close | old disposed0, new active1, old provider disposed once | same |
| Old B title resolution relative to close | before | after |
| B title result | durable17 and memory17 | memory17 only, disk stays16 |
| All title signals | not aborted | not aborted |
| Final A native | 31 entries, two host successes | same |
| Final B native | 17 entries, one host success | 16 entries, one host success |
| Fresh restore / original+new registry replay | valid / exact | valid / exact |

Source ownership: Registry402-415 acquires/releases one lease on the exact prepared project runtime, idempotently per release closure; retire419-428 defers disposal until retired and leases0. A replacement releases only A's old lease. Old A ProjectSessionStorage persistence is already detached, even though the shared title provider's project lifetime continues through B. Old A late17 therefore exists only in that event memory; new A durable17 is new turn_started with different entryId. Gateway closeSession awaits Router close; B's release takes the old runtime to0 and awaits provider cleanup. B's old persistence remains attached until its own closure, explaining the durable-before-close versus memory-only-after-close control. Shared provider liveness is not a durable-subscription lease for a closed session. No premature provider release, lease underflow or duplicate physical sequence was reproduced in these sequential transitions.

Reports retain actual old/new runtime identities, states/lease counts and disposer count, per-turn provider generation/title inputs, physical logs, old late memory, A bytes before/after release, all three run records/events/replay and model requests. Original16 entry prefixes agree between old memory and each physical log; after-close B's old memory17 is absent from native16. A model continuation retains its accepted old history; no duplicate submission executes another model. Four cold restores independently match both A/B native files in both cases with diagnostics[]. Six observed source sidecars19698/19732/19741/19751/19759/19775 are absent. Source/tests git status matches provenance and26/17/9 stays unchanged.

This supplies the previously pending **sequential multiple-session lease retirement** and last-close title windows. Concurrent release and async last-disposer rejection are supplemented below; parent/child resources, real provider cancellation/drain, active tool work and deployment remain unaccepted. A-DISPOSE-001 remains conditional because host title tasks outlive individual session closure despite correct project reference counting; E-11 remains read-only confirmed. No source/tests/E/build/install/shared output edits. Goal active.

## 2026-10-19 Concurrent Session Close And Last Provider Rejection

Extended A-only `title-generation-leases.mjs --concurrent`, final `artifacts/title-generation-concurrent/run-dUqnGU/`, uses two old sessions in one complete native application, formal extension invalidation and concurrent SDK close requests A/B/A (duplicate A). A generation1 title-provider dispose gate pauses the final old lease's release. Cases return normally or throw an injected async rejection after gate release. Provider generation2 returns no title and supports a distinct continuation on the same A session key after old closure. Production Router/Handle/factory/native/default source sidecars remain unchanged.

```sh
env -u NODE_OPTIONS node --check docs/architecture/runtime-review-20261016/A/title-generation-leases.mjs
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-generation-leases.mjs --concurrent
env -u NODE_OPTIONS node --import tsx docs/architecture/runtime-review-20261016/A/title-generation-leases.mjs --verify docs/architecture/runtime-review-20261016/A/artifacts/title-generation-concurrent/run-dUqnGU
```

Both runtime cases and standalone verifier exit0. At provider gate old runtime is retired/sessionLeases0, dispose calls[1]. All three client replies were still pending in both observed cases. Final normal replies are fulfilled/fulfilled/fulfilled; rejection replies are rejected/fulfilled/rejected, where original A and duplicate A both report `gateway_request_failed`, `Failed to dispose agent handle.` This is the observed request schedule, not a promise that A is always the final releaser. Repeated B close after eviction completes succeeds; neither normal nor rejection case reruns old provider cleanup. Old runtime state is disposed/leases0 even on failure because of its finally clause.

After closure both old title gates resolve. All title signals remain un-aborted, old event memories each accept title17, and neither physical native file receives those titles. A distinct new run creates generation2/session A, completes, preserves original history and appends valid native to31 entries/two host successes; B remains16 entries/one success. Both old and new completed registry records replay exactly, no duplicate model calls. Four independent cold restores validate physical logs with diagnostics[]. Source sidecars24757/24785/24810 and24833/24881/24889 are observed and absent; six successful turn/model executions total. No tool invocation or real provider/network is included.

Source review: Router327-338 removes cached session and shares closingSessions promise with duplicate close;487-515 tracks and clears eviction on either result. Registry402-415 releases exact runtime lease idempotently, waits for retired0 disposal. Handle244-297 caches disposal Promise and sets handle state disposed in finally. FactoryProvider92-103 removes publication before awaiting Registry.remove; a rejection skips ownedHandles.delete. At whole application shutdown, disposeOwnedAgents116-145 iterates the retained failed Handle, receives its cached rejection and aggregates it. SessionRouter shutdown reports this to LocalGatewayLifecycleBundle57-86, whose disposeStep logs and continues. `cleanup.json` captures that warning in rejection case only. Final provider call counts are[1,2] in both cases, proving **error re-observation rather than repeated provider cleanup**. No automatic repair or resource retry is inferred from repeat-close success.

Final report/cleanup retain SDK results, gate state and reply-settled flags, all native/memory/title/model/registry snapshots, post-app warning and final disposer ordinals. Verifier independently checks cleanup counts/warnings, physical/cold entries, exact replay, status provenance and26/17/9. Original sequential run-4GgeeF still independently verifies. Initial run-ObR4lT retained the same two basic cases, but lacked later cleanup.json; final run-dUqnGU adds whole-application shutdown warning/call-count evidence. The expected router shutdown warning is part of injected cleanup-failure behavior, not environment failure.

This supplies concurrent multiple-session close/duplicate close and async final provider rejection evidence. It does not establish synchronous final-provider throw behavior, actual resource occupancy cleanup, child-first resource trees, real provider cancellation/drain, independent host restart, Linux/nsjail or deployment. A-DISPOSE-001 stays conditional; E-11 stays read-only confirmed, ledger26/17/9 unchanged. Only A files/artifacts written; goal active.

