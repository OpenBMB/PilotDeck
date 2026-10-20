# D 组证据

## 当前证据分层与审查边界（2026-10-19）

10-19定向复核仅重读SDK目标/manifest权威条款、既有矩阵，以及Module validator、Host constructor/replace、Gateway wrap和project provider装配片段；复用E4已确认源码/导出缺失证据。更正的是符合性判定：目标缺失不能仅因未发布降为证据不足，完整声明/创建前校验缺失不能以局部validator抵消；无新行为证据、无实现测试或probe重跑。各历史原始结果保留。

定向文档检查exit0/errors=[]：核SEP-05/06、ME:157–174、issues同步判定及移交/N/A用语，新增表格列数一致；只读复核SDK两实体源码仍不存在，package exports仍仅`.`与`./embedded`。仅改coverage/issues/README/evidence四份D文档，未改实现或原始证据。

本轮只补充协议/代码阅读与D文档映射，没有新运行测试、构建、probe或SSH验收。所有下述运行结果均来自保留证据；其运行时间/源码归属/注入条件继续按历史记录解释。`coverage.md` 的E1–E10是索引，不能因为重新引用就变成“本轮重新验证”。HEAD当前复读为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，branch为 `standalone_alpha1_clean_1009`；既有dirty source保留。源码阅读针对当前工作树，远端归档及归档源码本地复现分别标记。

| 证据类别 | 直接证据 / 对应coverage索引 | 结论边界 |
|---|---|---|
| stub/确定性模型/故障注入 | 原八项fixture及原断言观察E5；provider无全局cleanup的E2；同步throw故障；E1确定性model；写前/写后接口拒绝对照 | 能定位分支、调用计数及真实下游效果；不能冒充真实provider、磁盘物理故障、生产模型或nsjail泄漏。八项后续断言未执行须保留 |
| 实际产品工具/native world/provider装配 | E1产品write_file实际native fs，正式lease/审计session provider；E3实际native world；E10真实session目录写入 | 工具和FS真实，provider是审计实现。区别“实际provider注入”与“生产nsjail provider”，错误receipt不能证明零文件效果 |
| 真实生产provider/模型 | E9 Linux nsjail/rootfs slice；E后续r3 qwen模型三案 | 真实provider/model局部成立；与完整68案不是同一次运行，r3没有delegated cgroup，不回填原MODEL NOT_RUN |
| 实际传输/Gateway/持久文件 | E1生产stdio/default factory；E5实际TCP/JSONL/ledger；E6 Gateway/Host writer/两个receipt | stream ACK、method响应、observation和business commit区分；同一收据可查不代表Context已应用或结果事实一致 |
| 隔离/资源限制 | E9原Linux/rootfs/nsjail/delegated service与boundary/browser/cleanup产物；后续独立隔离续证 | 原完整summary FAIL；namespace/FS局部正例不证明全部cgroup enforcement，后续cgroup.procs Permission denied仍失败；macOS Seatbelt不是Linux kernel验收 |
| 真进程崩溃/重启 | E7真实SIGKILL、旧进程退出、新PID/新TCP或stdio、生产ledger；E8新Gateway同目录新turn | 某案效果最多一次是局部事实；新turn成功或拒绝重执行不等于原operation已协调、typed unknown已传播或一般恢复通过 |
| 跨进程只读复核 | 各fresh-process-query/stack-receipt-query/fresh-process-detail；E4 Node22独立outDir clean tsc/import | 查询与原文件/receipt核对有独立reader；不是重跑业务、不是完整SDK实体API，也不证明断电耐久性 |

### 环境与失败尝试的处置

| 已有尝试/限制 | 对判定的影响 | owner补证条件 |
|---|---|---|
| Darwin本机provider/world初始48 tests：41 pass/2 fail/5 skip；后续25 tests：22 pass/1 fail/2 skip；具体命令与日志见历史节 | Linux专属case跳过不可判满足；BASE-02同步assert.throws对异步拒绝是测试缺陷，不自动判FS隔离失败；保留所有首轮错误 | test/FS owner修正相关断言后聚焦复验；真实Linux跳过项单独运行，不把环境不足当代码未读 |
| 原远端完整run `/tmp/pilotdeck-d-current-20261018-full-artifacts/summary.json`：68 mandatory，62 PASS/2 FAIL/3 NOT_RUN/1 N/A；专用delegated service已结束 | LIFE-GATEWAY-CANCEL、LIFE-UNKNOWN-EFFECT反例保留；该run三个MODEL均NOT_RUN，不是目前live service；D内E9保留归档可复查 | 相同明确源码归属下完成适用LIFE/execution-world/资源清理；完整run和局部run分别记录 |
| 后续 `/tmp/pilotdeck-e-real-model-20261018-r3/model-smoke.json` 三MODEL PASS；另一次cgroup enforcement写cgroup.procs Permission denied | 真实模型不足已取得局部增量，但不能合并成同一完整PASS；限额 enforcement仍缺通过证据 | provider/环境owner提供可写delegation及实际限额行为；真实模型/隔离/生命周期按各run关联 |
| SDK早期Node24/build wrapper限制；后续E4 Node22 D-only clean tsc/import已成功，entities源码/导出仍无 | 环境限制已被局部消除，剩余是目标实现缺失，不能再以环境解释；通用query=function不补足实体query | SDK owner交付源/导出后按声明Node范围clean build、entities查询与完整SDK turn |
| completion-gate-audit首轮远端node command not found；修正只拉cat在本地解析，原八项随后仍0/8 | 首轮失败保留，不当infra故障；修正脚本exit0只说明成功记录失败结果，不是产品通过 | 不需重复探针；修后按original-eight-matrix逐模式核原断言、真实ledger/传输/效果 |
| 远端旧临时history已删除、归档与当前dirty source有差异；归档源码已在D内本地复现 | E6能定位本地/归档机制，不能确认原远端LIFE两失败同根因；缺文件不伪造历史 | 代码/验收owner修后保留canonical history、operation/receipt/效果和环境；单独远端重跑才能升级归因 |

所有可在本组完成的相关代码缺口已补充到coverage逐符号表；独立业务模块、M04/M05/M16/M17等内部实现明确交原负责组，不称作环境不可得。MC-05全consumer写点/失效等尚无owner闭环证据以“证据不足”登记，未凭搜索不存在判通过。跨组条款对齐来自已保存的两端源码/文档和E01/E-04原问题，不代表其他组已确认修复。本轮没有向其他聊天发送消息。

本次文档验收只检查D内新增矩阵的编号、相对文件链接/证据路径、代码路径及行上限；不重跑实现测试，也不更改旧raw artifacts。检查结果另见本文末尾。历史“不能完成/等待修复”的语句仅对应旧实现验收目标；当前review是否完成由README及coverage的适用条款处置决定。

### 本轮文档专项校验结果

在指定worktree运行只读内联Node校验（仅用fs读取/解析D新增章节和所引文件，不写脚本/结果文件、不调用产品逻辑）：5份文档；12个M14/M15检查点、10个SEP、8个UNI、15个X编号齐全；11处相对文件链接和11处显式artifacts路径存在；15个完整源码路径存在，15个抽查文件行号不越界；14张新增表格列数一致。最终exit0，errors=[]。该结果只覆盖所列文档结构/路径/行上限，不证明每个行为满足或所有历史链接有效。

首轮行上限校验exit1，指出Module引用26大于实际24、Tracking引用109大于实际108；读取`nl -ba`后将本轮权威矩阵对应引用校正为24/108，并细化Tracking函数范围，再运行同一类检查exit0。原因是前序记录把末尾空行算入有效源码行；属于文档引用问题，不改代码或行为结论。历史记录原样保留，本轮更正表优先。

未运行生产/测试/build/SSH/新probe，也未等待后台任务。只改README、coverage、issues、evidence、completion-gates五份D内Markdown；无raw artifacts更改、无共享dist更改。审查交付完成，实现不满足及证据不足项保留，旧goal仍blocked且未虚假complete。

## 历史运行证据（保留）

最新 observation 增量：显式 trace sink 装配后，四个 Gateway/TCP 场景已有 M16 mutation -> commitReceiptId -> M04 tool-result-message receipt 的直接关联，新进程查询可复查；不能再把 observation/message receipt 关联整体称为缺失。Raw execution fact 仍无 runtimeCommit，完整 trace 因无真实 provider attempt/log 为 incomplete。取消场景的最终 JSONL 含同 toolCallId 两条不同 synthetic result message，replay 后 `validateToolProjection` 报 Unpaired tool result；早期快照中的“无结果消息”仅限捕获时点，不是最终存储结论。

最新 X06/X07 增量：文末真实 Gateway/TCP 默认工厂五场景已得到同一调用的 decision/Gateway/capability/工具计数；每场景一个 PermissionRuntime decision，deny/timeout/abort 零工具执行。四个非 abort 场景的 M16 tool-result message 有可复查的 M04 receipt，并先于下一 model request；原始 tool_call/tool_result fact 仍无 runtimeCommit。历史“没有共同 turn 证据”及“工具结果无收据”的笼统表述须按此证据收窄；X06 partial/open、X07 pending 均保留。

最新恢复边界：文末完整 `resumeAgentSession` 九场景观测已区分 ledger-only seed 与完整 turn 历史。合规握手下 ledger-only settled/可解析 unknown 恢复成功且无 execute；完整 EOF 或显式 unknown 历史的同 turn submit 被 `duplicate_turn_start` 拒绝，新 turn 携旧 operation 则被 identity conflict 拒绝。旧 publication fixture 的两个失败含缺失 plugin capability 的握手限制，不能单独定性为生产 recovery 分支失效；原失败记录保留。

最新 X12 增量：文末 JSONL/TCP 对照已使用实际 ledger/writer，确认 accepted EOF 即使没有 ledger 故障，也会同时保留 operation `result_unknown` 与 Host error receipt；显式 unknown event 则抛 typed unknown、不写 turn receipt。新 Node 进程复读文件复现此状态。这补充下方八模式 stub 观测，不替代真实 sidecar/外部副作用验收。

2026-10-18 解释修订：历史段落中将八项 unknown 失败仅归因于 fixture 合同错配的表述，以文末八模式 Host 观测为准：所有模式均产生普通 Host error terminal，三种已 accepted 故障亦如此。取消 artifact 的 `Unpaired tool result` 指向 orphan/duplicate result 校验，不能由缺失 Gateway 事件推定 durable result 缺失或认定 pending-call 根因。辅助 artifact 的目录名/时间不单独证明精确基线/run 归属。原始测试结果及 open/pending/confirmed 状态均保留。

## 基线

读取命令：

```text
pwd
git rev-parse HEAD
git status --short
git status --branch --short
```

结果：worktree 为 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，HEAD 为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，分支为 `standalone_alpha1_clean_1009`。读取时已有大量 staged/unstaged 变更；未做 reset/clean/commit/deploy。

## 最小相关验证（初始本机/Darwin复核）

以下最小验证记录的是早期本机复核；其中的 macOS 跳过、无 Linux/nsjail 运行条件和“无真实 nsjail 证据”结论，已由文末 2026-10-18 当前基线 delegated Linux artifact 补充并按完整 acceptance `FAIL` 重新解释。历史结果保留用于说明本地覆盖边界，不代表当前基线没有 Linux 证据。

命令：

```text
pnpm exec tsx --test \
  tests/tool/session-execution-provider.spec.ts \
  tests/tool/session-execution-entities.spec.ts \
  tests/tool/session-module-boundary.spec.ts \
  tests/tool/session-boundary-matrix.spec.ts \
  tests/tool/session-provider-hot-update.spec.ts \
  tests/tool/session-startup-validation.spec.ts \
  tests/tool/execution-world-bundle.spec.ts \
  tests/tool/sandbox-port.spec.ts \
  tests/tool/detached-shell-port.spec.ts
```

实际结果：48 tests，41 pass、2 fail、5 skip、0 cancelled。

- PASS 路径包括 execution-world dispose/drain、Node Seatbelt policy、sandboxed shell/subprocess/code runtime、provider registry、lease concurrent acquire/release、路径校验和大部分 module boundary。
- FAIL 1：`tests/tool/session-execution-entities.spec.ts` 在源码模式加载 `packages/sdk/src/entities.js` 时 `ERR_MODULE_NOT_FOUND`，测试未执行。
- FAIL 2：`tests/tool/session-execution-provider.spec.ts` 的 `session filesystem provider rejects reads and writes outside the bound workspace` 在约第 289 行因同步 `assert.throws` 未捕获异步拒绝失败；测试结束后又报告由异步 writeText 产生的 unhandled rejection。
- SKIP 5：Linux/nsjail/cgroup 相关场景在 macOS 环境跳过；这不是安全通过。

补充命令与结果：

```text
pnpm --dir packages/sdk exec tsc -p tsconfig.json --noEmit
```

结果：通过，伴随项目 Node engine warning；该命令不证明不存在的 entities adapter 已实现。

```text
pnpm exec tsx --test \
  tests/permission/sdk-adapter-modes.spec.ts \
  tests/interaction/interaction-reconnect.spec.ts \
  tests/interaction/interaction-profile.spec.ts \
  tests/interaction/interaction-deadline-policy.spec.ts \
  tests/agent/modules/capability-tool-port.spec.ts \
  tests/gateway/permission-hook-lifecycle.spec.ts \
  tests/cli/session-interaction-bundle.spec.ts
```

结果：24 tests，24 pass、0 fail、0 skip。覆盖 M15 mode/rule/ask、headless/disabled fail-closed、Gateway permission pending/timeout/abort/reconnect/dispose，以及 sidecar capability permission adapter 的 batch/unknown 行为。

```text
pnpm exec tsx --test \
  tests/cli/local-gateway-lifecycle-bundle.spec.ts \
  tests/cli/local-gateway-boot-resources.spec.ts
```

结果：4 tests，4 pass、0 fail、0 skip。证明 provider 被 boot inventory 接管，shutdown 在 project/session runtime 排空后调用 provider dispose，并对 teardown failure 继续后续步骤。

SEP-08 只读行为探针：

```text
pnpm exec tsx -e '... new SessionExecutionProviderHost(...); await host.createSession(binding); await host.dispose(); ...'
```

结果：`{"handleDisposed":0,"providerDisposed":1}`。该探针没有修改源码或工作区文件，证明通用 Host `dispose()` 不会逐一 dispose active handles；它只等待 pending create 并调用 provider.dispose。nsjail provider 的私有 `dispose()` 仍会遍历自身 handles，但这不能关闭 Host Port 的通用生命周期合同。

源码核对：`packages/sdk/src/entities.ts` 与 `packages/sdk/src/execution-entities.ts` 不存在；`packages/sdk/src/index.ts` 没有对应 export；`packages/sdk/package.json` 只 export `.` 与 `./embedded`。因此 D-ENT-LOAD/SEP-05/06 是 confirmed gap，不是单纯源码测试命令缺少 build。

命令期间 pnpm 根据工作区安装了缺失依赖，未运行 build、未写共享 `dist`。Node 执行环境同时出现 engine warning（当前 Node `v24.19.0`，项目要求 `>=22.13.0 <23`；测试子进程显示 `v22.23.3`），因此结果按环境受限本地证据记录。

## 代码证据摘要

- `SessionExecutionLease.release` 对 pending create 等待并共享 release Promise；这是 SEP-11 已修复路径的静态和测试证据。
- `SessionExecutionTracking.observe` 为 create/stop/dispose 建立独立 operationId，started/confirmed/result_unknown 共用该 operationId，并通过 RuntimeObservation 写入共享 RuntimeEntityStore；它不证明 durable receipt 或业务提交。
- `createNodeExecutionWorldBundle` 将 foreground subprocess、detached shell、code runtime、background task 纳入 execution signal/dispose；`disposeOwnedProviders` 对 owned providers 做 settled drain；它不证明 provider 外部资源已持久释放。
- `ToolRuntime.execute` 在执行前完成 input/hook/permission gate，拒绝/取消不执行 tool；执行后生成结果并调用 audit。audit/observer 不等于 M04 commit receipt。
- `ConcurrentToolScheduler.executeAll` 对并发安全调用使用 Promise.all 并在 finally 中 Promise.allSettled，再运行顺序调用；结果按原 call index 返回。
- `NsjailSessionExecutionProvider` 明确要求 Linux/nsjail/rootfs；buildCommand 固定 guest env/mount/网络条件，provider dispose 会等待 pending create 并 dispose handles。该初始本机复核环境没有真实 nsjail 证据；文末另有 2026-10-18 当前基线 delegated Linux 证据。
- 通用 `SessionExecutionProviderHost.dispose()` 的 active-handle drain 已由只读探针复现为缺失（handle dispose 计数 0、provider dispose 计数 1）；不能用 nsjail provider 私有实现替代 Host 合同证据。
- M15 native composition 为 `SessionInteractionBundle` 创建一个 `PermissionRuntime` 并包一层 profile admission；Gateway callback 在 hook 阶段消费 ask。sidecar 是另一个 raw-capability composition path，由 `createPermissionAwareToolPort` 做授权包装，不能与 native path 合并作为一条已验收链。

## 验收限制（初始本机/Darwin复核）

在该初始本机复核时，没有真实模型调用、真实 Linux/nsjail/cgroup、跨进程持久实体历史、跨重启恢复、生产部署、SDK entities public export 与 M04/M16 共同提交证据。因此当时只给出“代码已读 + 部分本地路径验证”，不宣称 M14/M15、sandbox、execution world 或 X06/X07/X12 完成迁移。后文 2026-10-18 当前基线 artifact 补充了 delegated Linux/nsjail 运行证据，但完整 acceptance 仍为 `FAIL`，其余缺口仍适用。

## 环境复核与共同边证据（初始本机/Darwin及早期无远端可用阶段）

本节记录的是后续当前基线归档前的本机和远端可用性复核；它不能覆盖文末 2026-10-18 的精确基线 delegated run，后者以 `environment.json`、`summary.json`、`case-results.jsonl` 和 cleanup artifact 为准。

Docker daemon 可以访问，但它不能替代本组要求的 Linux/nsjail 验收环境：

```text
docker info --format 'Server={{.ServerVersion}} OS={{.OSType}} Arch={{.Architecture}} Rootless={{.SecurityOptions}}'
=> Server=29.4.3 OS=linux Arch=aarch64 Rootless=[name=seccomp,profile=builtin name=cgroupns]

docker run --rm --entrypoint sh pilotdeck:latest -lc 'command -v nsjail; find / -type f -name nsjail ...; find / -name pilotdeck-rootfs.json ...'
=> no nsjail executable and no pilotdeck-rootfs.json

docker run --rm --privileged --entrypoint sh node:22-slim -lc 'cat /proc/self/cgroup; cat /sys/fs/cgroup/cgroup.controllers'
=> 0::/ ; cpuset cpu io memory hugetlb pids rdma
```

仓库的 `scripts/session-sandbox-delegated.mjs` 要求专用 systemd user service、`Delegate=yes`、可写 delegated cgroup v2 root；`scripts/session-sandbox-acceptance.mjs` 还要求 `PILOTDECK_NSJAIL_ROOTFS`、nsjail binary 和 rootfs manifest。当前 Docker 容器只有普通 container cgroup namespace，现有镜像也没有 nsjail/rootfs，故 `ENV-01/SEP-07` 仍为 P0 阻塞。没有用 Docker 普通容器、macOS Seatbelt、Node sandbox 或 skip 代替真实 kernel/namespace 证据。

为补看 X06/X07/X12 的共同边，执行了两组 source-mode focused tests：

```text
pnpm exec tsx --test \
  tests/cli/session-interaction-bundle.spec.ts \
  tests/agent/modules/capability-tool-port.spec.ts \
  tests/agent/modules/sidecar-turn-composition.spec.ts \
  tests/agent/modules/D-sidecar-unknown-failures.spec.ts
=> 29 tests: 21 pass, 8 fail, 0 skip

pnpm exec tsx --test \
  tests/agent/loop/execution-events.spec.ts \
  tests/gateway/gateway-agent-event-projector.spec.ts \
  tests/session/A-persistence-contract.spec.ts \
  tests/agent/modules/tcp-sidecar-transport.spec.ts \
  tests/agent/modules/sidecar-client.spec.ts
=> 83 tests: 82 pass, 1 fail, 0 skip
```

第一组的 8 个 `D-sidecar-unknown-failures.spec.ts` 场景均报告 `Missing expected rejection`，即测试预期 `AGENT_LOOP_RESULT_UNKNOWN` 但当前路径没有抛出该拒绝；这不是 X12 通过证据，X12-D 保持 pending。第二组唯一失败是 `sidecar runner reprojects child and host events onto one visible timeline`，运行时缺少 `dist/ui/server/routes/messages.js`；该构建产物缺失不能被计为消息/持久提交通过。其余 82 个通过项仍只证明 source-mode deterministic/本地 socket 路径，不能替代真实 provider、跨重启崩溃后的 durable 查询或 M04/M16 共同提交。

上述命令没有修改生产代码、测试或公共协议；只产生了测试运行时的临时输出。SDK 复核仍为：`packages/sdk/src/entities.ts` 和 `execution-entities.ts` 不存在，`src/index.ts` 无对应 export，package exports 只有 `.` 与 `./embedded`，因此 `D-ENT-LOAD`、`SEP-05/06` 继续保持 confirmed gap。

## 本轮继续核对

SDK clean build/query 探针：

```text
pnpm --dir packages/sdk run build
=> tsc -p tsconfig.json 通过（Node 24.19.0 对项目 Node >=22.13.0 <23 产生 engine warning）

import("./packages/sdk/dist/index.js")
=> query: function; entity-related exports: []
=> packages/sdk/dist/entities.js: absent
=> packages/sdk/dist/execution-entities.js: absent
```

这证明缺口不是源码模式解析或未执行 build 导致；clean SDK build 的主入口仍没有 entities query/export。没有修改 SDK 源码、package exports 或测试来修复它。

对 `tests/agent/modules/D-sidecar-unknown-failures.spec.ts` 的源码逐模式核对结果如下。该 fixture 将所有模式统一用 `assert.rejects(..., { code: "AGENT_LOOP_RESULT_UNKNOWN" })` 断言，但协议实现只在“已 accepted、已有 stream、result_unknown 无 durable resolution”这一条件下抛专用 `AgentLoopResultUnknownError`：

| 模式 | fixture 触发点 | 当前协议预期的错误边 |
|---|---|---|
| `recovered incomplete` | ledger 在 handshake 后返回 incomplete | 直接拒绝重新执行的普通恢复错误 |
| `recovered unknown` | ledger 返回 unknown 且没有 reconciler | 普通“不能安全重执行”错误 |
| `recovery unavailable` | `recover()` 自身抛错 | 原始 ledger 错误 |
| `execute send failed` | accepted response 尚未建立，`send()` 抛错 | 原始发送错误 |
| `acceptance lost` | execute 没有 accepted response，连接结束 | 无 accepted stream 的传输错误 |
| `reconciliation failed` | accepted stream EOF 后 `reconcile()` 抛 `status unavailable` | 外层 catch 保留原始 EOF 错误；不会到达无 resolution 的专用 unknown 分支 |
| `unknown write failed` | `resultUnknown()` 持久写入抛错 | 原始 durable-write 错误，不应伪造未知业务终态错误 |
| `terminal write failed` | reconciler 返回 completed 后 `terminal()` 抛错 | 原始 terminal-write 错误；fixture 自身提供了 resolution |

因此本轮重跑的 8 个 `Missing expected rejection` 不是 X12 通过证据，也不是可以在本组修改测试来消除的失败。不同 failure boundary 的区分只解释专用错误构造条件，不能单独解释 session 为何完全未 reject；下文八模式内存观测确认普通异常被 Host 转成 error terminal。X12-D 仍要求 M17/owner 在真实 stdio/TCP disconnect、restart、replay、late result 场景中确认 operation ledger 与 durable receipt 行为。

SEP-08 继续只读探针（未修改 Host/provider）：

```text
active handle + provider replacement:
{"events":["old:create","old:provider-dispose","new:provider-dispose"],
 "oldDisposed":0,"newDisposed":0,"providerDisposed":2,"activeHandleDisposed":0}

pending create + host.dispose:
{"before":{"created":true,"providerDisposed":0},
 "after":{"created":true,"providerDisposed":1}}
```

结果说明：Host 会等待 pending `createSession` 并调用所有已登记 provider 的 `dispose()`；它仍不会对已创建 active handle 调用 `stop()`/`dispose()`，包括 replacement 前由旧 provider 所有的 handle。该结果与此前 `handleDisposed=0` 探针一致，SEP-08 仍是 confirmed defect。

X12 窄跑：

```text
pnpm exec tsx --test --test-name-pattern \
  'TCP sidecar process restart reconciles|active deadline records result_unknown|built TCP sidecar restart' \
  tests/agent/modules/tcp-sidecar-transport.spec.ts tests/agent/modules/sidecar-client.spec.ts
=> 5 tests, 5 pass
```

这 5 项覆盖本地 TCP/built sidecar 的 restart、active deadline 和 before/after-effect operation evidence；没有真实外部 provider、真实网络断连、跨主机恢复或业务副作用服务，因此只能作为 deterministic transport evidence，不能关闭 X12-D。

远程 Linux 环境探针：

```text
SSH TCP/22 probes (2s timeout):
11.11.26.1 closed TimeoutError
11.11.25.2 closed TimeoutError
11.11.19.3 closed TimeoutError
172.22.180.231 closed TimeoutError
172.22.180.232 closed TimeoutError
172.22.180.233 closed TimeoutError
```

因此当前 turn 没有可执行的远程 Linux host；没有伪造 `nsjail --version`、rootfs manifest、delegated cgroup 或 acceptance artifact。

尝试用 Docker 拉取一个干净 Linux/Node 基础镜像也未能改变环境：

```text
docker run --rm --platform linux/amd64 node:22-bookworm-slim ...
=> failed to resolve reference ... registry-1.docker.io ... context deadline exceeded
```

现有本地镜像探针和 registry 超时共同说明，本轮没有可复现的 nsjail binary/rootfs 获取路径；不把普通 Docker container 或网络超时后的空环境当作 sandbox 验收。

对两个现有运行中的 Debian 12 PilotDeck 容器做了只读探针：

```text
uname: Linux ... 6.12.76-linuxkit ... x86_64
/usr/bin/apt-get: present, but /var/lib/apt/lists is empty and apt-cache has no nsjail result
/proc/self/cgroup: 0::/
/sys/fs/cgroup/cgroup.controllers: cpuset cpu io memory hugetlb pids rdma
/sys/fs/cgroup: read-only
container: privileged=false, CapAdd=null, no nsjail, no pilotdeck-rootfs.json
```

这确认“容器内是 Linux”仍不足以满足脚本要求的专用 delegated cgroup v2 service、可执行 nsjail 和 rootfs；没有安装包、改变容器权限或把现有运行容器当作真实 sandbox 验收环境。

X06/X07 追加 focused tests：

```text
pnpm exec tsx --test --test-name-pattern \
  'permission|permission.*once|side effect|deny|batch|authorization' \
  tests/cli/session-interaction-bundle.spec.ts tests/agent/modules/capability-tool-port.spec.ts
=> 8 tests, 8 pass

pnpm exec tsx --test --test-name-pattern \
  'durable|tool execution drains final events|projection|receipt|model and tool' \
  tests/agent/loop/execution-events.spec.ts \
  tests/agent/session/durable-session-events.spec.ts \
  tests/gateway/gateway-agent-event-projector.spec.ts \
  tests/agent/session/host-turn-finalization.spec.ts
=> 11 tests, 11 pass
```

X06 的可核对事实：native host permission deny 记录 1 次 permission decision 且 capability call 数为 0；raw sidecar capability 外包 authorization deny 同样保持 capability call 数为 0；混合并发路径验证 permission 与 capability 顺序，batch 路径验证一次 advertised batch。当前没有一条同时穿过真实 native ToolRuntime、sidecar transport、Gateway ask/timeout 和真实副作用 provider 的共同 one-call 证据，因此 X06-D 仍 partial/open。

X07 的可核对事实：durable model/tool decorators 在返回 AgentLoop 前写入 model request、stream/tool call、tool result；持久化失败时 provider/tool side effect 不启动；event projector 和 host finalization focused cases 通过。它们分别是 host-local receipt/projection 证据，尚未用同一真实 operationId/toolCallId 贯穿 M14 execution fact、RuntimeObservation、M16 model-visible result 和 M04 durable receipt 的共同链路，X07-D 仍 pending。

X07 代码边核对（当前源码）：`AgentLoop.run` 将 `input.execution.identity.operationId` 传给 `RuntimeObservation`；`createDurableToolPort`/`AgentSessionEventRecorder.recordToolCalls`/`recordToolResults` 记录 step、toolCallId 和原始 execution fact，但没有 CommitReceipt。`applyToolResultMessages` 随后调用 `persistLoopMessage` 或 `persistProjectedLoopMessage`，两者各自 `randomUUID()` 生成新的 commit operationId，再由 TurnRunner 的 `commitTranscript` 写入 M04 transcript。由此当前源码只能证明“先记录 execution fact，再投影并持久化结果”的局部顺序，不能证明 M14 execution fact、observation、M16 model-visible result 和 M04 receipt 共用同一 operationId；同一 toolCallId 也没有作为 receipt 查询键。该缺口保持 X07-D pending。

Runtime receipt/observation 子进程窄跑：

```text
pnpm exec tsx --test \
  tests/agent/runtime/runtime-subprocess.spec.ts \
  tests/agent/runtime/commit-receipt.spec.ts \
  tests/agent/runtime/observation-transport.spec.ts
=> 12 tests, 12 pass
```

其中 `runtime-subprocess.spec.ts` 的 stdio/TCP fixture sidecar 都验证了 provider attempts、owner receipts、Context、trace completeness/reconstructable 和三类 CLI query；`commit-receipt.spec.ts` 验证并发 owner commit、replay、reopen receipt、projection failure 不重复保存；observation transport 验证记录流先于业务完成。该 fixture model 只返回文本，没有执行 `tool_call`，因此这组通过不能补足 X07 要求的 M14 tool execution fact、同一 toolCallId 的 M16 tool-result 与 M04 receipt 共同链路。实体测试另行重跑仍以 `packages/sdk/src/entities.js` 的 `ERR_MODULE_NOT_FOUND` 失败。

X07 进一步的源码边界（clean source-mode 审计）：

- `src/agent/modules/capability/durableToolPort.ts:12-20` 在 delegate 执行前调用 `recordToolCalls`，成功返回后调用 `recordToolResults`；这些 recorder 事件只带 step、call/result（其中 result 带 `toolCallId`），没有 `CommitReceipt` 或 commit `operationId`。
- `src/agent/session/AgentSessionEventRecorder.ts:276-305` 将 tool call/result 写入 session event transcript，并在结果后完成 step；这条 durable event stream 不是 M04 `commitTranscript` receipt。
- `src/tool/execution/ToolRuntime.ts:385-442,472-490` 生成结果并写 audit；audit payload 只有 session/turn/toolCall/name/status/timestamps，`operationId` 不在该记录中，且 audit failure 被降为诊断。
- `src/agent/loop/tools/applyToolResultMessages.ts:46-54` 把 M16 model-visible tool result 分支到 `persistProjectedLoopMessage` 或 `persistLoopMessage`。`src/agent/runtime/context/loopContext.ts:123-177` 这两个函数分别用新的 `randomUUID()` 作为 commit operationId；没有接收/传播 toolCallId 作为 receipt 查询键。
- `src/agent/loop/AgentLoop.ts:104-110` 只把 turn execution identity 的 operationId 放入 RuntimeObservation scope。该 scope correlation 不会自动回写到 recorder event 或后续随机 commit receipt。

因此，当前代码可支持“execution fact 先于模型可见 tool result”的局部顺序，但没有证据证明同一 operation/toolCall correlation 同时绑定 M14 execution fact、RuntimeObservation、M16 projection 和 M04 receipt；不能把 11/11 focused projection 通过升级为 X07-D 关闭条件。

X06 native/sidecar 装配边（本轮只读核对）：

- `src/agent/session/AgentSessionRuntimeBundle.ts:242-249` 的 native session composition 将同一个 `sessionScope.permission` 暴露给 `createSidecarModuleComposition`，同时将已经包装好的 `durableToolPort` 作为 `capability.execution`；这是两个独立 module view，不是一个已证明的共享授权事务。
- `src/agent/modules/transport/sidecarHostModulePorts.ts:203-215` 只把 `ports.permission` 暴露为 sidecar permission module；`src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts:181-205` 的 capability `execute`/`execute_batch` 分支直接调用 `modules.capability.execution.executeAll`，permission handler 则是另一个独立分支。源码没有显示 dispatcher 在 capability 分支先调用 permission handler，也没有显示 capability 分支消费 permission module 的 decision。
- `src/cli/pilotdeck-agent-loop-default-factory.ts:163-191` 会创建 sidecar `permissionPort` 并作为 AgentLoop 的 `dependencies.permission` 暴露，但 `createSidecarCapabilityComposition` 调用（173-181）没有传 `permission` 或 `authorization`；因此不能把 `permissionPort` 的存在当作 capability execution 已经使用它的证据。
- `src/agent/modules/transport/sidecarPorts.ts:67-85` 只有在调用方显式传入 `permission`/`authorization` 时才会对 raw capability 加 `createPermissionAwareToolPort`；`src/agent/runtime/createSidecarAgentTurnCapabilities.ts:159-172` 只把 `toolAuthorization` 作为 capability 描述暴露，`AgentLoop` 当前执行路径直接消费 `toolExecution`，没有源码调用 `toolAuthorization.authorize`。

这组证据不能证明生产路径一定发生双授权，也不能证明 sidecar capability 一定缺授权；它证明的是 native ToolRuntime、sidecar raw capability、permission module 和可选 authorization wrapper 的责任边未形成一条可追踪的共同 one-call 链。X06-D 继续保持 partial/open，关闭仍需同一真实 turn 的 decision 次数、capability side-effect 次数、Gateway ask/timeout/abort 和 sidecar transport 记录。

X06 permission callback focused rerun：

```text
pnpm exec tsx --test --test-name-pattern \
  'permission callback|permission.*canonical|permission.*sidecar|advertised host permission|permission.*den|authorization' \
  tests/agent/modules/sidecar-client.spec.ts \
  tests/agent/modules/default-factory.spec.ts \
  tests/agent/modules/sidecar-turn-composition.spec.ts \
  tests/cli/session-interaction-bundle.spec.ts \
  tests/agent/modules/capability-tool-port.spec.ts
=> 7 tests, 7 pass, 0 fail, 0 skip
```

通过项覆盖 raw capability authorization、一次 advertised batch、host permission module advertisement、sidecar callback 的 canonical cwd，以及 scope attachment rollback。它们仍分别验证 permission callback 或 authorization wrapper；没有证明同一真实 capability execute request 同时经过 permission module、sidecar transport、Gateway ask/timeout 和 native ToolRuntime，因此只增加 X06-D 的局部证据，不改变 partial/open 状态。

X12 failure-boundary 重跑与源码核对：

```text
pnpm exec tsx --test tests/agent/modules/D-sidecar-unknown-failures.spec.ts
=> 8 tests, 0 pass, 8 fail；全部为 `Missing expected rejection`
```

`src/agent/modules/transport/agentLoopSidecarClient.ts:1002-1055` 显示专用 `AGENT_LOOP_RESULT_UNKNOWN` 只在 accepted stream 已建立、`resultUnknown()` 已记录、`reconcile()`/fallback 没有 resolution 时由 `reconcileUnknownTerminal` 抛出；若 reconciliation 返回 resolution，随后走 known-terminal；若 send/acceptance 尚未成立、ledger recovery 抛错、`resultUnknown()` 持久写入抛错或 known-terminal 写入抛错，则应保留各自原始错误边界。`operationLedger.ts:48-75` 也把 `incomplete`、`result_unknown` 和 resolved terminal 建模为不同状态。

该 fixture 在 `tests/agent/modules/D-sidecar-unknown-failures.spec.ts:104-106` 对八种不同阶段统一断言同一专用错误码；但当前 8 个失败还涉及 Host 将普通异常转成 error terminal，不能仅以错误码合同错配解释。它们不是真实 disconnect/restart/replay 通过证据，也不允许关闭 X12-D。真实验收仍需 accepted stream 断连、sidecar restart、replay/late result、外部副作用与 durable ledger 查询的同一 operation 证据。

八个 mode 的实际分支对照（由 fixture 注入点和 `agentLoopSidecarClient.ts` 分支共同核对）：

| mode | fixture 注入 | 实际 sidecar 分支 | 合同上应期待 |
|---|---|---|---|
| `recovered incomplete` | `recover()` 返回 `{state:"incomplete"}` | handshake 完成后在 `612-648` 直接拒绝，尚未发送 execute | 普通 recovery refusal；`executeCalls=0` |
| `recovered unknown` | `recover()` 返回 `result_unknown`，无 reconciler resolution | `624-628` 拒绝安全重执行，尚未发送 execute | 普通 recovery refusal；`executeCalls=0` |
| `recovery unavailable` | `recover()` 抛 `ledger unavailable` | recovery 阶段异常向外传播，尚未发送 execute | 原始 ledger error；`executeCalls=0` |
| `execute send failed` | execute `send()` 抛 `send acknowledgement lost` | `649-651` 后发送失败；未得到 accepted `streamId` | 原始 send/transport error；不是 accepted unknown |
| `acceptance lost` | execute 不返回 accepted response | 无 accepted stream，连接结束后不能进入 accepted unknown reconciliation | acceptance/connection error；不是 accepted unknown |
| `reconciliation failed` | accepted stream 后 `reconcile()` 抛 `status unavailable` | `703-742` 外层 catch 保留原始 EOF error | sidecar 抛 EOF，Host 转 error terminal；不是专用 unknown |
| `unknown write failed` | `operationLedger.resultUnknown()` 抛错 | accepted unknown 尚未可靠落盘，`1042` 直接失败 | 原始 durable-write error；不能声称已记录 `result_unknown` |
| `terminal write failed` | unknown 后 reconciler 给 resolution，但 `terminal()` 抛错 | known terminal 投影写入失败，外层保留 terminal-write error | 原始 terminal durability error；不能改报专用 unknown |

fixture 对全部八个 mode 都使用 `assert.rejects(..., {code:"AGENT_LOOP_RESULT_UNKNOWN"})`，而源码只在 `resultUnknown()` 成功、ledger/reconciler 都没有 resolution 的 accepted-stream 分支（`1038-1047`）构造该错误。这区分了 sidecar 的错误边；后续八模式观测进一步确认 `TurnRunner` 将普通错误转成 host error terminal，故不能仅以统一错误码预期解释 `Missing expected rejection`。它仍不能替代真实断连、重启、重放和外部副作用验证。

Sandbox/SDK 门禁复核（2026-10-17 初始本机/Darwin复核）：

- `scripts/session-sandbox-acceptance.mjs` 在启动阶段要求 `PILOTDECK_NSJAIL_BIN`/`nsjail --version`、`PILOTDECK_NSJAIL_ROOTFS/pilotdeck-rootfs.json`、Linux platform，并在 required cases 中要求 `PILOTDECK_NSJAIL_CGROUP_ROOT` 的 delegated cgroup cleanup；`scripts/session-sandbox-delegated.mjs` 还明确拒绝不属于专用 `.service` 的 cgroup。当前主机为 Darwin/macOS，仓库只有 rootfs 生成脚本，没有 rootfs manifest artifact；Docker daemon 虽可用，现有镜像没有 nsjail/rootfs，故没有运行 acceptance 或把 skip 当作通过。
- SDK clean query 再跑：`pnpm --dir packages/sdk run build` 的 `tsc -p tsconfig.json` 通过（Node `v24.19.0` 仍有项目要求 `<23` 的 engine warning）；`dist/index.js` 的 `query` 为 function，entity-related exports 为空，`dist/entities.js` 与 `dist/execution-entities.js` 均不存在。该结果再次确认 D-ENT-LOAD/SEP-05/06 是公共 source/export gap，不是未 build 或 query 命令错误。

SEP-08 生命周期合同再核对：

- `src/sandbox/SessionExecutionProviderHost.ts:34-48` 将 active key 记录在 Host，并把释放 active key 的逻辑包在返回 handle 的 `dispose()` 中；`src/sandbox/SessionExecutionProviderHost.ts:68-77` 的 Host `dispose()` 只等待 `pending`、调用所有已登记 provider 的 `dispose()`，随后直接 `active.clear()`，没有遍历包装后的 active handles，也没有调用其 `stop()`/`dispose()`。
- `tests/tool/session-provider-hot-update.spec.ts:49-63` 的 replacement 场景在 Host dispose 前显式调用 `a.dispose()`、`b.dispose()`；`tests/tool/session-execution-provider.spec.ts:23-33` 的同步失败/重试场景也显式调用 `handle.dispose()` 后才调用 Host dispose。它们没有覆盖 active handle 尚未主动释放时 Host 直接 shutdown 的合同。

这与本轮 active-handle/replacement/pending 探针的 `handleDisposed=0`、`activeHandleDisposed=0` 输出一致；SEP-08 仍为 confirmed defect，不能用 provider 私有 dispose 实现替代通用 Host drain 证据。

X07 transcript schema/query 边界（本轮只读核对）：

- `src/session/transcript/TranscriptEntry.ts:62-70,217-227` 的 `AgentTranscriptEntryBase.runtimeCommit` 是可选字段；`tool_call`/`tool_result` entry 只有 `step` 与嵌套 `call`/`result`，没有顶层 `operationId`。
- `src/agent/runtime/context/CommitReceipt.ts:42-50` 只有在 `commitTranscript` 的 AsyncLocalStorage scope 中，writer append 才会把 `runtimeCommit` 附加到同一次业务 event；`AgentSessionEventRecorder.recordToolCalls/recordToolResults` 本身没有建立该 commit scope。
- `src/session/transcript/InMemoryTranscriptWriter.ts:221-223` 与 JSONL writer 的对应实现只按 `entry.runtimeCommit?.operationId` 实现 `queryCommitEntries()`。因此没有 runtimeCommit 的 tool fact 不能通过现有 receipt query 以 toolCallId 或 operationId 反查。
- 同一 transcript schema 对 permission/question 生命周期在 `SessionDomainValidation.ts:386-435` 强制要求 `operationId + toolCallId`，这反而显示工具 execution fact 与交互生命周期使用了不同 correlation 合同。

该 schema 证据进一步支持 X07-D pending：即使 tool call/result event 已成功落盘，也不能据此证明它们与 M16 model-visible message 和 M04 commit receipt 共享可查询的 operation correlation。

Full-loop tool-call focused rerun：

```text
pnpm exec tsx --test --test-name-pattern \
  'capability-only sidecar factory completes a durable host tool turn|stdio sidecar connection runs the built binary and keeps model and tool execution in the host|production sidecar keeps the host file checkpoint when tool-result durability fails' \
  tests/agent/modules/sidecar-client.spec.ts
=> 3 tests, 3 pass, 0 fail, 0 skip
```

这三项分别证明 loopback sidecar tool call 能完成、stdio built sidecar 能把模型和工具执行留在 host，以及 tool-result durability failure 不丢 host checkpoint。断言读取的是 sidecar events、tool execution count、loop snapshot/checkpoint 或 failure 行为；没有对同一执行读取 transcript `runtimeCommit`、`queryCommitEntries()` 或 M04 receipt，也没有把 tool event 的 `toolCallId` 与 commit operationId 关联。因此它们增强局部 execution/projection 顺序证据，但 X07-D 仍 pending。

X12 精确 transport/restart 窄跑：

```text
pnpm exec tsx --test --test-name-pattern \
  'TCP sidecar process restart reconciles through the host without replaying execute|TCP sidecar ignores a late host tool success after an active deadline|sidecar factory reconciles a process-restarted stream without replaying execute|stdio sidecar retains unknown without a definite terminal after a late host tool|built TCP sidecar restart' \
  tests/agent/modules/tcp-sidecar-transport.spec.ts \
  tests/agent/modules/sidecar-client.spec.ts
=> 6 tests, 6 pass, 0 fail, 0 skip
```

这些 deterministic/built sidecar fixtures验证了：process restart 后 execute 只发送一次并经 host reconciliation；TCP/stdio late host result 不重新进入已关闭 turn；active deadline 写入 `result_unknown`；built sidecar 的 before/after-effect restart 都保留 host/operation evidence 且不 replay。它们没有真实外部副作用服务、跨主机恢复或生产 stdio/TCP 部署，因此只增强 X12-D 的 transport evidence，不能关闭 X12-D。

X07/X12 fixture persistence boundary：`sidecar-client.spec.ts:172-206` 的完整 tool-call loop 没有传入 transcript writer，断言集中在 events、snapshot 和 checkpoint；built TCP restart fixture 虽使用 `JsonlTranscriptWriter`（`tcp-sidecar-transport.spec.ts:951-980`），但其断言查询的是 operation lifecycle JSONL（`1002-1020`），没有 `queryCommitEntries()` 或 tool event `runtimeCommit`。因此这些测试不能证明工具结果已落入 M04 receipt，也不能证明 late/restart 的业务副作用与 tool result receipt 共享同一 correlation。

本轮 SDK / sandbox artifact recheck（2026-10-17）：

```text
pnpm --dir packages/sdk run build
=> tsc -p tsconfig.json PASS
=> Node v24.19.0 engine warning (package requires >=22.13.0 <23)

node --input-type=module -e 'import fs from "node:fs"; import * as sdk from "./packages/sdk/dist/index.js"; ...'
=> {"query":"function","entityExports":[],"entities":false,"executionEntities":false}
```

Clean build 之后 `packages/sdk/dist/index.js` 仍只提供 `query` 等现有 client/query API；`packages/sdk/dist/entities.js` 与 `packages/sdk/dist/execution-entities.js` 均不存在，entity-related exports 为空。当前源码行号为 `packages/sdk/src/index.ts:1-30,32-48`，只导出 types/transport/session/client 等 API；`packages/sdk/package.json:12-20` 的 package exports 仍只有 `.` 与 `./embedded`。因此 D-ENT-LOAD、SEP-05/06 是已由 clean build 复核的公共 source/export gap，不是 build 忘跑或 source-mode 假失败。

Sandbox artifact recheck：

```text
uname -a
=> Darwin ... arm64
node -p 'process.platform'
=> darwin
command -v nsjail
=> no result
find ... -name pilotdeck-rootfs.json -o -name nsjail
=> no executable nsjail or pilotdeck-rootfs.json artifact
```

`scripts/session-sandbox-acceptance.mjs:13-21,37-42` 要求 Linux、`nsjail --version`、`PILOTDECK_NSJAIL_ROOTFS/pilotdeck-rootfs.json` 和 cgroup evidence；`scripts/session-sandbox-delegated.mjs:5-18` 要求专用 `.service` delegated cgroup 并写入 cgroup v2 controls。当前本机没有 Linux/nsjail/rootfs/delegated-cgroup artifact；远端历史 artifact 另行记录且不匹配本组基线，继续保持 ENV-01/SEP-07 P0 blocking；macOS Seatbelt、普通 Docker、skip 或源码中的 nsjail 目录都不计为真实 acceptance。

SEP-08 行号复核：`src/sandbox/SessionExecutionProviderHost.ts:34-48` 仅在返回 handle 的 `dispose()` 中删除 active key；`:68-77` 的 Host `dispose()` 等待 pending、调用 provider dispose 后直接 `active.clear()`，没有遍历 active handles。`tests/tool/session-provider-hot-update.spec.ts:49-63` 和 `tests/tool/session-execution-provider.spec.ts:23-33` 的已有路径在 Host dispose 前主动释放 handle，不能覆盖直接 Host shutdown。此前只读探针的 `handleDisposed=0`、`activeHandleDisposed=0` 仍与源码一致，SEP-08 保持 confirmed defect。

X07 correlation 行号复核：`src/session/transcript/TranscriptEntry.ts:62-70,217-227` 使 `runtimeCommit` 可选且 tool call/result 没有顶层 operationId；`src/agent/runtime/context/CommitReceipt.ts:42-50` 仅在 commit scope 中注入 runtimeCommit；`src/session/transcript/InMemoryTranscriptWriter.ts:221-223` 与 JSONL writer 只按 `runtimeCommit.operationId` 查询。`src/agent/modules/capability/durableToolPort.ts:12-21`、`src/agent/session/AgentSessionEventRecorder.ts:276-305` 只写 tool call/result events，`src/tool/execution/ToolRuntime.ts:472-490` 的 audit 也不含 operationId；`src/agent/loop/tools/applyToolResultMessages.ts:46-54` 进入 loop context 后由 `persistLoopMessage`/`persistProjectedLoopMessage` 生成 commit。故本轮没有新的同一 toolCallId/operationId 跨 M14 execution fact、RuntimeObservation、M16 projection、M04 receipt 查询证据，X07-D 继续 pending。

远端 Linux/nsjail 复核（2026-10-17）：

```text
ssh jinan40 'uname -a; ...'
=> Linux node29 5.15.0-60-generic x86_64
=> /home/liyishan/.local/bin/nsjail exists; rootfs manifests exist under
   /tmp/pilotdeck-rootfs-acceptance-20261007[-v2|-v3]
=> current cgroup: 0::/user.slice/user-52005.slice/session-219750.scope
=> cgroup.procs/cgroup.subtree_control not writable

LD_LIBRARY_PATH=/home/liyishan/.local/lib /home/liyishan/.local/bin/nsjail --version
=> exit 1: unrecognized option '--version'

LD_LIBRARY_PATH=/home/liyishan/.local/lib /home/liyishan/.local/bin/nsjail \
  -Mo --chroot /tmp/pilotdeck-rootfs-tools -- /bin/true
=> exit 0 (binary/rootfs smoke only)
```

该远端二进制缺省还找不到 `libprotobuf.so.23`，补充 `LD_LIBRARY_PATH` 后可执行，但它是旧版 CLI，不接受 `--version`；项目 acceptance 在 `scripts/session-sandbox-acceptance.mjs:13-21` 明确调用该探针。`systemctl --user` 显示既有 `pilotdeck-nsjail-acceptance-*.service` 为 failed，示例 `browser17` 的 `ExecMainStatus=1`；其 transient unit 虽声明 `Delegate=yes`，当前 SSH 会话实际仍落在不可写的 session scope。远端没有发现 HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1` 的 checkout，候选目录也未能提供可归属本组的基线源码。故这些结果只能证明“存在部分 Linux artifacts + 可运行 nsjail smoke”，不能关闭 ENV-01/SEP-07 或替代本组 acceptance artifact；不启动服务、不安装库、不创建远端 checkout。

SEP-08 / SDK 本轮重跑：

```text
pnpm exec tsx -e '<direct SessionExecutionProviderHost probe>'
=> {"handleDisposed":0,"providerDisposed":1}

pnpm --dir packages/sdk run build
=> tsc -p tsconfig.json PASS; Node v24.19.0 engine warning
=> {"query":"function","entityExports":[],"entities":false,"executionEntities":false}
```

Host active handle drain 仍未发生；SDK entities source/export 与 built artifacts 仍缺失。`D-ENT-LOAD`、`SEP-05/06`、`SEP-08` 维持原状态。

SDK entities test direct rerun：

```text
pnpm exec tsx --test tests/tool/session-execution-entities.spec.ts
=> 1 test file failure during module load
=> ERR_MODULE_NOT_FOUND: packages/sdk/src/entities.js
```

该失败与 clean build 后 `dist/entities.js`/`dist/execution-entities.js` 缺失及 `src/index.ts` 无 entities export 相互印证；不是实体 query 断言失败，也不是仅因未先 build。

X07 tool-fact receipt query probe（复用 durable recorder API，未改源码/测试）：

```text
recordModelRequest -> recordToolCalls(call-1) -> recordToolResults(call-1)
=> tool_call:  toolCallId=call-1, runtimeCommit=undefined, operationId=undefined
=> tool_result: toolCallId=call-1, runtimeCommit=undefined, operationId=undefined
=> queryCommitEntries("call-1") = []
=> queryCommitEntries("t:result") = []
```

该 probe 与 `tests/agent/session/durable-session-events.spec.ts:39-119` 的断言边界一致：测试验证事件顺序和 raw 字段剥离，但没有 receipt/query assertion。它直接证明 tool facts 可落盘不等于 M04 receipt；当前同一 toolCallId 不能通过 writer receipt query 反查，X07-D 继续 pending。

X07 同一 turn 完成后的 receipt 对照（同一只读 probe）：

```text
tool_call(call-1): runtimeCommit=undefined
tool_result(call-1): runtimeCommit=undefined
turn_result(t): runtimeCommit.operationId="t:result", receiptId=<generated>
queryCommitEntries("call-1") => []
queryCommitEntries("t:result") => [turn_result]
```

这说明当前 recorder/commit scope 只把 M04 receipt 绑定到 `turn_result`，没有把同一 turn 的 M14 execution fact 或 M16 tool-result entry 纳入可查询 receipt。它强化 X07-D 的共同链路缺口，不改变任何 open/pending 状态。

X06 composition boundary rerun：

```text
pnpm exec tsx --test --test-name-pattern \
  'sidecar permission callback uses the canonical host tool cwd|permission|authorization' \
  tests/agent/modules/sidecar-client.spec.ts \
  tests/agent/modules/capability-tool-port.spec.ts \
  tests/agent/modules/default-factory.spec.ts
=> 7 tests, 7 pass, 0 fail, 0 skip
```

通过项包含 native host permission gating、raw capability authorization、batch 顺序、default factory 的 host permission module advertisement，以及 sidecar canonical cwd。源码/fixture 边界仍是：`src/cli/pilotdeck-agent-loop-default-factory.ts:163-181` 创建 `permissionPort`，但 `createSidecarCapabilityComposition` 调用未传入该 port；`src/agent/modules/transport/sidecarPorts.ts:67-85` 只有显式传入 permission/authorization 才包装 raw capability；`tests/agent/modules/sidecar-client.spec.ts:1164-1279` 的 canonical-cwd 场景则在 test-local `ToolPort.executeAll` 内直接调用 `permission.decide`。因此这些 7/7 通过不能证明生产 default factory 的同一 capability execute 同时经过 permission decision、sidecar transport 和真实副作用 provider；X06-D 继续 partial/open。

本轮 X06/X07/X12 focused rerun（仅 source-mode/local deterministic）：

```text
X06 permission/authorization patterns
=> 8 tests, 8 pass, 0 fail, 0 skip

X07 durable execution/projection patterns
=> 11 tests, 11 pass, 0 fail, 0 skip

X12 TCP/stdio/built restart/deadline patterns
=> 5 tests, 5 pass, 0 fail, 0 skip

tests/agent/modules/D-sidecar-unknown-failures.spec.ts
=> 8 tests, 0 pass, 8 fail; all `Missing expected rejection`
```

X06 通过项只覆盖 native/sidecar permission wrapper、deny/batch 顺序和局部 side-effect gating；没有同一真实 turn 穿过 Gateway ask/timeout/abort、sidecar transport、native ToolRuntime 与真实 provider 的一次最终 decision 证据。X07 通过项仍没有查询同一 toolCallId/operationId 的 execution event、RuntimeObservation、M16 projection 和 M04 receipt。X12 通过项仍是本地 TCP/stdio/built sidecar，不含真实外部副作用服务、跨主机恢复或部署。

八项 failure fixture 的当前实现解释保持不变：`agentLoopSidecarClient.ts:1038-1055` 仅在 accepted stream 已写入 `resultUnknown` 且 ledger/reconciler 没有 resolution 时抛 `AGENT_LOOP_RESULT_UNKNOWN`；`operationLedger.ts:48-75` 区分 `incomplete`、`result_unknown` 和 resolved terminal。fixture `D-sidecar-unknown-failures.spec.ts:104-106` 却对 recovered incomplete/unknown、recovery unavailable、send/acceptance failure、reconciliation failure、unknown-write failure、terminal-write failure 统一断言该专用错误码。故 `0/8` 是测试合同与实现 failure boundary 不匹配的证据，不是 fail-closed 或真实 restart/replay acceptance；X12-D 继续 pending。

远端历史 acceptance artifact 归属核验：

```text
/tmp/pilotdeck-session-recovery-20261006/artifacts/session-sandbox/2026-10-07-full37
environment: commit=16b9e7bc271ad49663bf7c28227d3bea3be57bde
             platform=linux, rootfs=/tmp/pilotdeck-rootfs-acceptance-20261007-v3
             delegatedRoot=.../pilotdeck-nsjail-full37.service
             sourceSnapshot=source-snapshot.tgz
summary: overall=PASS, mandatoryCaseCount=68
         build/focused/performance/model/cleanup/linux/evidence/source=PASS

2026-10-07-full32: overall=FAIL, model=FAIL
2026-10-07-full34: overall=BLOCKED (restricted preview)
2026-10-07-standalone-merge38: overall=FAIL, build=FAIL, performance=FAIL, commit=babfe8313
```

`full37` 是可验证的历史 Linux/nsjail/delegated-cgroup 全门禁结果，但其 commit 不是本组基线 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，且 artifact 位于另一 checkout `/tmp/pilotdeck-session-recovery-20261006`；不能把它归属到当前 D 审核或关闭 ENV-01/SEP-07。后续同一远端目录的 merge/full runs 也没有提供本组基线的全通过证据。该历史结果仅作为“环境曾经具备可验收形态”的参考，当前结论仍按基线归属和 fresh acceptance 判定。

X12 restart/crash artifact boundary（2026-10-17）：

- 当前源码/本地 fixture 的断言边界是局部 transport 与 operation evidence。`tests/agent/modules/sidecar-client.spec.ts:2161-2224` 的 process-restart 场景断言一次 `execute`、一次 reconciliation、terminal/observation 事件，但没有 transcript `queryCommitEntries()`、receipt correlation 或外部副作用计数；`tests/agent/modules/tcp-sidecar-transport.spec.ts:924-1021` 的 built TCP fixture 使用 `JsonlTranscriptWriter` 并记录 `effectsPath`，断言 execute 不重放及 before/after-effect marker 计数，但查询的仍是 operation lifecycle JSONL，不是 M04 receipt/tool-event `runtimeCommit`。
- 远端历史 `2026-10-07-full37` 的 `gateway-crash.json` 记录了 `LIFE-GATEWAY-CRASH PASS`、SIGKILL Gateway、resume original storage、generation 2、remaining cgroups empty；日志还显示工具先写 `BEFORE_CRASH`，恢复进程读取 marker 后返回 `RECOVERED`。该 artifact 的 commit 是 `16b9e7bc271ad49663bf7c28227d3bea3be57bde`，不是当前基线；日志是 gateway/model/tool event 证据，没有 M04 `queryCommitEntries()` 结果或同一 toolCallId/operationId 的 receipt 关联。
- 因此本地 restart/effect fixture 只能增强 deterministic transport evidence，历史 gateway crash 只能证明另一提交曾有恢复案例；两者都不能证明当前基线的真实外部服务、跨主机恢复、最多一次业务副作用或 M04 receipt/query correlation。`X12-D` 继续 pending。

本轮现场复核（2026-10-17）：

- `jinan40` 上 `/home/liyishan/.local/bin/nsjail --version` 仍因旧版 CLI 不识别 `--version` 退出（`version_exit=255`）；同一 binary 在 `LD_LIBRARY_PATH=/home/liyishan/.local/lib` 下执行 `-Mo --chroot /tmp/pilotdeck-rootfs-tools -- /bin/true` 返回 `smoke_exit=0`。这只证明 rootfs/nsjail smoke 可运行，不能满足项目 acceptance script 的版本探针合同。
- 当前 SSH 进程位于 `/user.slice/user-52005.slice/session-219863.scope`；该 scope 的 `cgroup.procs` 与 `cgroup.subtree_control` 均不可写。`pilotdeck-nsjail-acceptance-browser17.service` 仍为 `failed`，`Result=exit-code`、`ExecMainStatus=1`，所以没有新的 delegated service acceptance。
- 历史 `full37/gateway-crash.json` 的结构化字段为 `status=PASS`、`LIFE-GATEWAY-CRASH=PASS`、`generation=2`、`remainingCgroups=[]`，但文件只含 `status/cases/logs`，其 `cases[0]` 归属于旧提交 `16b9e7bc271ad49663bf7c28227d3bea3be57bde`；没有当前基线源码归属，也没有 M04 receipt/query 字段。
- 当前基线只读复核仍输出 `{"handleDisposed":0,"providerDisposed":1}`；SDK clean build 返回 `build_rc=0`，built probe 为 `{"query":"function","entityExports":[],"entities":false,"executionEntities":false}`；`D-sidecar-unknown-failures.spec.ts` 仍为 `0/8`，八项均 `Missing expected rejection`。
- 重新运行 X12 精确 TCP/stdio/built restart/deadline pattern 为 `6/6 pass`、`0 fail`、`0 skip`。通过项仍只断言本地 sidecar execute 不重放、reconciliation、late-result 隔离与 effect marker；没有真实外部副作用、跨主机恢复或 M04 receipt correlation，因此 `X12-D` 不变。

当前基线 worktree 的分层 focused 复核（2026-10-17）：

- X06 permission/authorization/default-factory pattern 共 `30/30 pass`，覆盖 host permission module advertisement、native/sidecar permission callback、canonical cwd、raw authorization 与默认工厂映射。该结果仍不改变 composition boundary：`pilotdeck-agent-loop-default-factory.ts:163-181` 创建的 `permissionPort` 没有传入 `createSidecarCapabilityComposition`，而 canonical-cwd 场景的 `ToolPort.executeAll` 在 test-local port 内直接调用 `permission.decide`；没有同一生产 capability execute 穿过 permission decision、sidecar dispatch、Gateway interaction 与真实 provider 的共同一次调用证据。X06-D 继续 partial/open。
- X07 durable/projection pattern 共 `10/10 pass`，覆盖 durable model/tool decorator、持久化前置失败阻止 side effect、late cancellation、context admission 与 sidecar durable turn。`durableToolPort.ts:12-21` 仍在 recorder scope 外写 `tool_call`/`tool_result`，`CommitReceipt.ts:42-50` 只由 commit scope 注入 `runtimeCommit`；本轮没有新增同一 `toolCallId`/`operationId` 对 execution fact、RuntimeObservation、M16 model-visible result 和 M04 `queryCommitEntries()` 的共同查询证据。X07-D 继续 pending。

远端当前 checkout 归属扫描（2026-10-17）：

- `jinan40` 上可见的候选 checkout `/data2/liyishan/PilotDeck-OpenBMB`、`/tmp/pilotdeck-e2e-project` 和 `/tmp/pilotdeck-oneclick-linux-direct-20260708-203620-66505/app` 均不包含目标基线 commit `44440c9fd23eacc73d0826e662f746bd28da5aa1`；候选 HEAD 分别为 `75e71b1d...`、`a77577da...`、`803a6d06...`，其中 OpenBMB checkout 还有大量未提交变更。不能把这些 checkout 的 sandbox 或 acceptance 结果归属于本组基线。
- `pilotdeck-nsjail-acceptance-browser17.service` 的当前 unit metadata 仍显示 `Delegate=yes`，但 `Result=exit-code`、`ExecMainStatus=1`；没有发现可归属当前基线的 `full37` service。因而远端仍只有历史 artifact/旧 checkout 与失败 transient unit，没有 fresh current-baseline delegated acceptance。

历史 `full37` receipt/correlation 字段扫描（2026-10-17）：

- `case-results.jsonl` 有 68 条 case；`gateway-cancellation.json`、`gateway-crash.json`、`gateway-events.json` 和 `model-smoke.json` 能读到 `caseId`、`status`、`generation`、工具事件 `toolCallId` 以及 project/turn event，但未发现 `operationId`、`receiptId`、`runtimeCommit` 或 `queryCommitEntries` 字段。
- 这说明历史 artifact 能证明另一提交曾记录工具调用、恢复 generation 和模型/项目事件，却不能证明 M04 receipt、M16 model-visible result 与 M14 execution fact 共享可查询 operation correlation；该证据仍受旧 commit 归属限制，不能关闭 X07-D/X12-D。
- 同一批 artifact 中出现的 `operation` 值是测试描述文本（例如 `SIGKILL Gateway; resume original storage`、`abort after observed write; close; resume without replay`），不是 `operationId`/receipt key；`toolCallId` 仅出现在事件载荷。故这些历史记录能证明测试意图和事件存在，不能证明 replay 后按同一 durable operation 查询并抑制副作用。

当前基线 X06/SEP-08 增量复核（2026-10-17）：

- `default-factory.spec.ts`、`capability-tool-port.spec.ts`、`sidecar-client.spec.ts` 的 permission/authorization/capability/default-factory pattern 本轮 `42/42 pass`，包含 submit ask mode 在 capability execution 前生效、host permission module advertisement、canonical cwd、raw authorization 与 sidecar dispatcher capability calls。它们仍使用 local model/tool ports、loopback/stdio fixtures 或显式测试 doubles；没有同一真实 provider side effect count、Gateway ask/timeout/abort、sidecar request/response 与 native ToolRuntime 的共同 operation 记录。源码边界也未变：default factory 创建 `permissionPort`，但未把它传入 `createSidecarCapabilityComposition`。因此 X06-D 继续 `P1 partial/open`。
- 直接 Host shutdown probe 仍输出 `{"handleDisposed":0,"providerDisposed":1}`：Host 调用了 provider dispose，却未排空已创建 active handle。该结果与 `SessionExecutionProviderHost.ts:68-77` 的 `active.clear()` 路径一致，SEP-08 继续 `P1 confirmed defect`。

远端 `browser17` 局部 artifact 与整体 service 边界（2026-10-17）：

- `/tmp/pilotdeck-session-recovery-20261006/artifacts/session-sandbox/2026-10-07-browser17` 只留下三个局部结果文件：`nsjail-isolation.json` 为 `status=PASS`、21 个 case 中 20 个 `PASS` 和 1 个 `N/A`；`browser.json` 为 3/3 `PASS`；`resource-limits.json` 为 1/1 `PASS`。
- 同一次 systemd unit `pilotdeck-nsjail-acceptance-browser17.service` 仍为 `Result=exit-code`、`ExecMainStatus=1`，且该 run 目录没有 `environment.json`、`summary.json`、完整 `case-results.jsonl` 或 cgroup cleanup artifact。故这些文件只能证明局部 sandbox/browser/resource probes 通过，不能证明 delegated wrapper、完整 acceptance summary、source attribution 或 cleanup 门禁通过；旧 checkout/旧 commit 归属限制仍然存在。

X06 ask-mode 生产边界核对：`tests/agent/modules/sidecar-client.spec.ts:1472-1554` 的 ask-mode 场景由测试直接构造 `ToolRegistry`、`ToolRuntime`、`PermissionRuntime`、local `ToolPort` 和 `loopbackConnection()`；它验证 `runMode=ask` 下 `writeExecutions=0` 与 `ask_mode_violation`，但不是 default-factory 的真实 sidecar module call、Gateway interaction 或外部 provider。`tests/agent/modules/capability-tool-port.spec.ts:226-260` 的 deny/authorization 也使用 test-local raw capability/authorization ports。结合 default factory `pilotdeck-agent-loop-default-factory.ts:163-181` 未把 `permissionPort` 传入 capability composition，X06-D 仍只能保持 partial/open。

X12 八项 `Missing expected rejection` 的逐模式状态矩阵（2026-10-17）：

| fixture mode | 当前实现到达的阶段 | 为什么不应统一期待 `AGENT_LOOP_RESULT_UNKNOWN` |
|---|---|---|
| `recovered incomplete` | handshake 后 `operationLedger.recover()` 返回 `incomplete` | 尚未发送 execute、没有 accepted stream；实现直接抛“不能安全重执行”的普通错误 |
| `recovered unknown` | recovery 返回既有 `result_unknown`，但 fixture 未提供 reconciler | 尚未发送新的 execute；实现抛“无法安全重执行”的普通错误 |
| `recovery unavailable` | `recover()` 自身抛错 | pre-execute recovery 错误，没有 accepted stream 或 unknown terminal |
| `execute send failed` | `start()` 后发送 execute 时抛错 | execute 尚未被 accepted，`streamId` 不存在；catch 保留原始 send 错误 |
| `acceptance lost` | execute 发送后没有 accepted response | accepted-stream 前失败；不能走 accepted unknown 的专用错误分支 |
| `reconciliation failed` | accepted stream 已存在，`resultUnknown()` 后 `reconcile()` 抛错 | 外层 catch 保留最初 EOF，而非 status query error；Host 随后转成普通 error terminal |
| `unknown write failed` | sidecar unknown event 到达，但 `ledger.resultUnknown()` 抛错 | unknown 尚未可靠落盘，必须保留 write error，不能声称已记录 `result_unknown` |
| `terminal write failed` | unknown event 有 resolution，但已知 terminal 的 ledger write 抛错 | 这是 terminal durability failure；不能把已解析 terminal 的写入错误改报成专用 unknown |

对应源码为 `agentLoopSidecarClient.ts:604-650,703-742,1038-1055`：只有 accepted stream 的 unknown 已成功写入、ledger/reconciler 均没有 resolution 时，`reconcileUnknownTerminal()` 才构造 `AgentLoopResultUnknownError`。外层 catch 在重试 reconciliation 失败后保留进入 catch 的原始错误，可能再次调用 unknown/terminal ledger 方法。`TurnRunner.ts:584-607` 对普通错误写入 error terminal；所以 `0/8 Missing expected rejection` 同时涉及阶段合同与 Host 错误归一，不能仅归为 fixture 错配。X12-D 继续 pending，真实 replay acceptance 仍缺失。

X12 operation ledger 与 M04 receipt query 对照（2026-10-17）：

```text
SessionAgentLoopOperationLedger.start/accept/resultUnknown(operationId="op")
=> transcript: agent_loop_operation_started, agent_loop_operation_accepted,
   agent_loop_operation_terminal(outcome=result_unknown)
=> each entry.operationId = "op", runtimeCommit = undefined
=> ledger.recover(identity) = { state: "result_unknown", unknown: ... }
=> transcript.queryCommitEntries("op") = []
```

`tests/agent/modules/session-operation-ledger.spec.ts` 的 `4/4 pass` 证明 operation lifecycle 可从 InMemory/JSONL transcript 恢复、按 durable identity 重连并在 known terminal 后 resolution；它没有 receipt query 断言。上述只读 probe 进一步证明：operation ledger 的 `operationId` 字段足以驱动恢复状态，却不自动成为 M04 `runtimeCommit` receipt；同一 operation 的 lifecycle 通过 `queryCommitEntries()` 仍不可查询。因此 X12 的 local restart/replay lifecycle evidence 不能替代 X07 要求的 execution fact/observation/model-visible result/M04 receipt 共同 correlation，X07-D/X12-D 均保持原状态。

Runtime receipt/observation/subprocess verification (2026-10-17):

```text
pnpm exec tsx --test \
  tests/agent/runtime/runtime-subprocess.spec.ts \
  tests/agent/runtime/commit-receipt.spec.ts \
  tests/agent/runtime/observation-transport.spec.ts
=> 12 tests, 12 pass, 0 fail, 0 skip
```

The passing cases cover commit-receipt replay/reopen, persistence and projection failure handling, observation negotiation/flush, and built stdio/TCP subprocess trace queries. The subprocess model emits text only and its `tools.executeAll` port is empty, so no `tool_call` is executed. This strengthens M04 receipt, RuntimeObservation, and built transport evidence, but it does not establish the required M14 execution fact -> RuntimeObservation -> M16 model-visible tool result -> M04 receipt correlation; X07-D remains pending.

Current-baseline gate recheck (2026-10-18):

```text
remote jinan40:
  candidates: /data2/liyishan/PilotDeck-OpenBMB, /tmp/pilotdeck-e2e-project,
              /tmp/pilotdeck-oneclick-linux-direct-20260708-203620-66505/app
  baseline 44440c9fd23eacc73d0826e662f746bd28da5aa1: absent from all candidates
  nsjail --version: exit 255, unrecognized option '--version'
  nsjail -Mo --chroot /tmp/pilotdeck-rootfs-tools -- /bin/true: exit 0
  current cgroup: /user.slice/user-52005.slice/session-219947.scope
  acceptance service: Delegate=yes, Result=exit-code, ExecMainStatus=1

local SDK:
  pnpm --dir packages/sdk run build: PASS (Node 24 engine warning)
  built query: function; entity-related exports: []; entities.js: absent;
  execution-entities.js: absent

local runtime suites:
  runtime-subprocess + commit-receipt + observation-transport: 12/12 pass

local X12 fixture:
  D-sidecar-unknown-failures.spec.ts: 0/8 pass; all 8 report
  "Missing expected rejection" for AGENT_LOOP_RESULT_UNKNOWN
```

The remote smoke only proves that the available old nsjail binary can launch `/bin/true` with the existing rootfs. It does not satisfy the acceptance script's version probe, current-baseline source attribution, or dedicated delegated-service requirement. The SDK build and runtime suite results remain partial evidence; the runtime fixture has no tool call, and the X12 fixture still applies one error expectation across distinct failure boundaries. ENV-01/SEP-07, D-ENT-LOAD/SEP-05/06, X07-D, and X12-D therefore retain their existing states.

Additional local boundary rerun (2026-10-18):

```text
pnpm exec tsx --test tests/cli/local-gateway-agent-loop-deployment.spec.ts
=> 5 tests, 5 pass, 0 fail, 0 skip

pnpm exec tsx --test tests/session/agent-publication-rollback.spec.ts
=> 7 tests, 5 pass, 2 fail
   - settled sidecar resume expected success, observed result type "error"
   - result_unknown resume expected one reconciliation, observed 0

pnpm exec tsx -e '<direct SessionExecutionProviderHost probe>'
=> {"handleDisposed":0,"handleStopped":0,"providerDisposed":1}
```

The Gateway deployment pass exercises default-factory TCP sidecar dispatch and one host-owned tool side effect under `bypassPermissions`; it does not exercise a permission decision or a durable tool-fact/M04 receipt query. The two publication-rollback failures remain recorded, but their helper omits the required plugin capability and cannot isolate production recovery behavior. The later compliant-handshake resume probe reaches those branches. The Host probe independently reproduces the active-handle drain defect: `dispose()` calls the provider but neither `stop()` nor handle `dispose()`.

Focused composition rerun (2026-10-18):

```text
pnpm exec tsx --test tests/cli/agent-loop-deployment-profile.spec.ts
=> 8 tests, 8 pass, 0 fail, 0 skip

pnpm exec tsx --test --test-name-pattern 'permission|authorization|ask|deny' \
  tests/agent/modules/sidecar-client.spec.ts \
  tests/agent/modules/capability-tool-port.spec.ts \
  tests/cli/session-interaction-bundle.spec.ts
=> 8 tests, 8 pass, 0 fail, 0 skip

pnpm exec tsx --test --test-name-pattern 'tool result|tool-result|durable|projection|receipt' \
  tests/agent/runtime/runtime-subprocess.spec.ts \
  tests/agent/loop/phase-boundaries.spec.ts \
  tests/agent/runtime/commit-receipt.spec.ts
=> 12 tests, 12 pass, 0 fail, 0 skip
```

The deployment profile cases verify stdio/TCP selection, bounded configuration, startup failure without native fallback, and passive observation. The permission cases verify local host permission gating, raw capability authorization, ask-mode admission, batch ordering, and zero denied-tool side effects. The receipt/projection cases verify save-before-next-request and built stdio/TCP owner receipt queries. These are layered deterministic contracts: the deployment/permission cases do not run one real default-factory capability request through Gateway ask/timeout/abort and an external provider, while the receipt/runtime fixture has no `tool_call` in its subprocess model. X06-D remains partial/open and X07-D remains pending.

Fresh focused composition rerun (2026-10-18 continuation):

```text
pnpm exec tsx --test tests/cli/agent-loop-deployment-profile.spec.ts
=> 8 tests, 8 pass, 0 fail, 0 skip

pnpm exec tsx --test --test-name-pattern 'permission|authorization|ask|deny' \
  tests/agent/modules/sidecar-client.spec.ts \
  tests/agent/modules/capability-tool-port.spec.ts \
  tests/cli/session-interaction-bundle.spec.ts
=> 8 tests, 8 pass, 0 fail, 0 skip

pnpm exec tsx --test --test-name-pattern 'tool result|tool-result|durable|projection|receipt' \
  tests/agent/runtime/runtime-subprocess.spec.ts \
  tests/agent/loop/phase-boundaries.spec.ts \
  tests/agent/runtime/commit-receipt.spec.ts
=> 12 tests, 12 pass, 0 fail, 0 skip
```

The rerun confirms the existing local composition evidence and does not add the missing shared production turn: the permission set still uses local/test composition, while the receipt set still lacks a real `tool_call` whose execution fact, RuntimeObservation, M16 model-visible result, and M04 receipt can be queried together. X06-D therefore remains partial/open and X07-D remains pending.

Fresh X12 transport/ledger rerun (2026-10-18 continuation):

```text
pnpm exec tsx --test --test-name-pattern \
  'TCP sidecar process restart reconciles|TCP sidecar ignores a late host tool success|sidecar factory reconciles a process-restarted stream|stdio sidecar retains unknown|built TCP sidecar restart' \
  tests/agent/modules/tcp-sidecar-transport.spec.ts \
  tests/agent/modules/sidecar-client.spec.ts
=> 6 tests, 6 pass, 0 fail, 0 skip

pnpm exec tsx --test tests/agent/modules/session-operation-ledger.spec.ts
=> 4 tests, 4 pass, 0 fail, 0 skip
```

The six transport cases cover process restart reconciliation without replaying `execute`, late-result isolation after an active deadline, and built TCP before/after-effect markers. The four ledger cases cover durable terminal replay, fail-closed unresolved state, JSONL restoration, and recovery across transport attempt identities. These remain local deterministic/built-sidecar fixtures: they do not query an M04 `runtimeCommit` receipt for the tool event, exercise a deployed external side-effect service, or prove cross-host recovery. X12-D therefore remains pending.

Fresh X07 receipt/observation/session-event rerun (2026-10-18 continuation):

```text
pnpm exec tsx --test \
  tests/agent/runtime/observation-transport.spec.ts \
  tests/agent/runtime/commit-receipt.spec.ts
=> 10 tests, 10 pass, 0 fail, 0 skip

pnpm exec tsx --test tests/agent/session/durable-session-events.spec.ts
=> 10 tests, 10 pass, 0 fail, 0 skip
```

The receipt/observation set verifies owner receipt replay/reopen, persistence and projection failure handling, and observation ordering. The durable-session set verifies `tool_call`/`tool_result` event ordering and persistence-before-side-effect gates. The tests still do not query a `runtimeCommit` attached to those tool entries or prove one shared operation across M14 execution fact, RuntimeObservation, M16 model-visible result, and M04 receipt; X07-D remains pending.

Current-baseline delegated Linux acceptance slices (2026-10-18):

The exact baseline archive `44440c9fd23eacc73d0826e662f746bd28da5aa1` was extracted to a temporary remote checkout on `jinan40`. After an offline workspace install from the existing pnpm store, the SDK clean build succeeded under Node `v22.13.0`:

```text
pnpm --dir packages/sdk run build => exit 0
built query: function
entity-related exports: []
packages/sdk/dist/entities.js: absent
packages/sdk/dist/execution-entities.js: absent
```

The following commands were run from that archive inside a successful `systemd-run --user --property=Delegate=yes` service, with the project nsjail binary and rootfs manifest:

```text
tests/tool/nsjail-isolation.spec.ts
tests/tool/session-execution-provider.spec.ts
=> 12 tests, 12 pass, 0 fail, 0 skip

artifact nsjail-isolation.json: 25 cases, 24 PASS, 1 N/A, status PASS
artifact resource-limits.json: 1 case, 1 PASS, status PASS

tests/tool/subprocess-port.spec.ts
tests/tool/session-browser.spec.ts
tests/tool/execution-world-bundle.spec.ts
tests/tool/session-boundary-matrix.spec.ts
=> 14 tests, 12 pass, 0 fail, 2 skip

artifact boundary-matrix.json: 6 cases, 6 PASS, status PASS
artifact browser.json: 5 cases, 5 PASS, status PASS
```

The passing cases provide fresh current-baseline evidence for Linux/nsjail isolation, concurrent session state, delegated memory/pids/CPU enforcement, capacity release, filesystem path boundaries, execution-world disposal, direct subprocess behavior, browser profile isolation, and storage/boundary races. The focused log names the two Linux execution-world skips as `node execution-world bundle confines foreground shell in read-only mode` and `node execution-world bundle confines detached background tasks in read-only mode`; the macOS Seatbelt case is also skipped because this run is Linux. These skips mean the slice is not a complete execution-world acceptance. A subsequent complete acceptance run is recorded below; its overall result is still FAIL because of Gateway cancellation/unknown-effect failures and unconfigured model cases.

Complete current-baseline acceptance run (2026-10-18):

The acceptance script was then run from the same archive with Node `v22.13.0`, the offline-installed workspace dependencies, `/home/liyishan/.local/bin/nsjail`, rootfs `/tmp/pilotdeck-rootfs-acceptance-20261007-v3`, and a successful delegated service. `environment.json` records commit `44440c9fd23eacc73d0826e662f746bd28da5aa1`, Linux x86_64, the rootfs manifest, the delegated service cgroup, and `source-snapshot.tgz`; cleanup was `PASS`.

```text
summary.overall: FAIL
checks: build PASS, focused FAIL, performance PASS, model PASS,
        cleanup PASS, linux PASS, evidence PASS, source PASS
mandatory cases: 68
case counts: 62 PASS, 2 FAIL, 3 NOT_RUN, 1 N/A
focused-tests: 88 pass, 1 fail, 3 skip, 0 cancelled
```

The two failed mandatory cases are `LIFE-GATEWAY-CANCEL` and `LIFE-UNKNOWN-EFFECT`; both report `agent_invalid_state` with `Sidecar terminal payload does not contain an AgentLoop result. Unpaired tool result: command`. The focused failure is the same Gateway cancellation scenario at `tests/cli/session-sandbox-cancellation.spec.ts:80`. The three `MODEL-A/B/RESUME` cases are `NOT_RUN` because `PILOTDECK_ACCEPTANCE_MODEL_URL` was not configured; the summary's `model=PASS` is the model-smoke command's process/check status, not a claim that those three mandatory model cases ran. Thus the current baseline now has real delegated Linux/nsjail and full build/performance/cleanup evidence, but the overall acceptance is still FAIL and ENV-01/SEP-07 cannot close. The Gateway cancellation failure is also a new X12/lifecycle boundary result; it does not repair or reinterpret the existing eight `Missing expected rejection` fixture failures.

The same `case-results.jsonl` also records `LIFE-GATEWAY-CRASH` as `PASS`: after Gateway SIGKILL, the resumed generation is `2`, `remainingCgroups=[]`, and the recovered tool result is paired and completed. This is a narrower crash/restart path than the failed cancellation/unknown-effect path. The current evidence therefore separates a passing Gateway crash recovery from the unresolved cancellation terminal-pairing defect; one cannot be substituted for the other or used to close X12-D.

Artifact-only recheck of the retained current-baseline run (2026-10-18 continuation):

```text
/tmp/pilotdeck-d-current-20261018-full-artifacts/environment.json
  runId=2026-10-17T16-17-37-389Z
  commit=44440c9fd23eacc73d0826e662f746bd28da5aa1
  node=v22.13.0, platform=linux, arch=x64
  nsjail=/home/liyishan/.local/bin/nsjail
  rootfs=/tmp/pilotdeck-rootfs-acceptance-20261007-v3
  cgroup=.../user@52005.service/app.slice/pilotdeck-d-current-full-20261018d.service/supervisor

/tmp/pilotdeck-d-current-20261018-full-artifacts/summary.json
  overall=FAIL, mandatoryCaseCount=68
  counts=62 PASS, 2 FAIL, 3 NOT_RUN, 1 N/A
  checks=build PASS, focused FAIL, performance PASS, model PASS,
         cleanup PASS, buildOverride PASS, linux PASS, evidence PASS, source PASS
```

The retained `case-results.jsonl` records both failing cases with the same concrete sequence: the original `a-LONG` turn emits `tool_call_started` for `toolCallId=command` and ends with `finishReason=aborted_streaming`; the sibling `b-SHORT` turn in the same case completes its `command` tool result, while the resumed `a-RECOVER` turn emits `turn_started` and `input_accepted`, then only `agent_invalid_state`/`error` and `turn_completed(model_error)`, with no new paired tool-result event. The error names the outstanding `command` result: `Sidecar terminal payload does not contain an AgentLoop result. Unpaired tool result: command`. Its `hostObservation.counter` is `1`. The three model cases are explicitly `NOT_RUN` with `failureReason` values `Missing mandatory case MODEL-A`, `MODEL-B`, and `MODEL-RESUME`. This strengthens the failure attribution to the current Gateway cancellation/recovery terminal pairing boundary, while still leaving the separate eight-case X12 fixture contract unresolved; it does not close ENV-01/SEP-07, X07-D, X12-D, or SEP-08.

The delegated service is no longer live when rechecked: `systemctl --user show pilotdeck-d-current-full-20261018d.service` returns `LoadState=not-found`, `ActiveState=inactive`, `SubState=dead`, and `ExecMainStatus=0`. The artifact remains attributable because its `environment.json` records the exact baseline commit, rootfs, nsjail path, and delegated service cgroup; this is completed-run evidence, not a claim about a currently running service. The separate `/tmp/pilotdeck-acceptance-final` artifact has `overall=PASS` but belongs to the 2026-10-06 run and a different environment/commit context, so it is not used to upgrade the current baseline.

Current source-boundary recheck (continuation):

- `src/sandbox/SessionExecutionProviderHost.ts:34-48` wraps each returned handle and removes its key only when that handle's `dispose()` runs; `:68-77` waits for pending creates, calls each registered provider's `dispose()`, and then clears `active` without invoking the wrapped active handles. This is the current source basis for the existing SEP-08 confirmed defect; no Host drain fix is present in this checkout.
- `src/cli/pilotdeck-agent-loop-default-factory.ts:159-181` constructs `permissionPort` at `:163`, but the `createSidecarCapabilityComposition` call at `:173-181` does not pass it. `src/agent/modules/transport/sidecarPorts.ts:45-85` only builds the authorization wrapper when its `permission` option is explicitly supplied. The source therefore still lacks a proof that the default-factory sidecar capability turn shares the native permission decision path; X06-D remains partial/open.
- `src/agent/modules/capability/durableToolPort.ts:12-21` records `tool_call` and `tool_result` through `AgentSessionEventRecorder`; `src/agent/session/AgentSessionEventRecorder.ts:276-305` writes those entries without a `runtimeCommit`. `src/session/transcript/TranscriptEntry.ts:62-70` makes `runtimeCommit` optional, and `src/session/transcript/InMemoryTranscriptWriter.ts:221-223` queries only `runtimeCommit.operationId`. The current source still does not establish a queryable M14 execution-fact -> RuntimeObservation -> M16 model-visible result -> M04 receipt correlation; X07-D remains pending.
- `tests/agent/modules/D-sidecar-unknown-failures.spec.ts:10-14,104-110` still applies the single `AGENT_LOOP_RESULT_UNKNOWN` expectation to all eight modes. The implementation's current branches at `src/agent/modules/transport/agentLoopSidecarClient.ts:612-650,1025-1055` distinguish pre-execute recovery refusal, pre-acceptance interruption, durable unknown recording, reconciliation, and terminal projection. This supports the existing explanation of the eight `Missing expected rejection` results; it is not a real disconnect/restart/replay acceptance result.
- `packages/sdk/src/index.ts:1-48` still exports client/query APIs without entities modules, and `packages/sdk/package.json:12-20` still exposes only `.` and `./embedded`. The current source remains consistent with the clean-build probe showing no entity-related exports or entity dist files; D-ENT-LOAD and SEP-05/06 remain confirmed.

Fresh current-checkout X12 fixture rerun (2026-10-18 continuation):

```text
HEAD=44440c9fd23eacc73d0826e662f746bd28da5aa1
pnpm exec tsx --test tests/agent/modules/D-sidecar-unknown-failures.spec.ts
=> 8 tests, 0 pass, 8 fail, 0 skipped, 0 cancelled
=> all eight failures: `Missing expected rejection` for code `AGENT_LOOP_RESULT_UNKNOWN`
=> test locations: `tests/agent/modules/D-sidecar-unknown-failures.spec.ts:104:5`
```

The command emitted only the existing pnpm configuration warning and Node SQLite experimental warning before the eight assertion failures; no source, test, or public protocol file was changed by this rerun. This fresh result confirms the earlier failure-mode matrix is still current: the fixture's uniform rejection contract remains misaligned with the implementation's distinct recovery, acceptance, reconciliation, and durability branches. It adds current deterministic evidence but does not establish real disconnect/restart/replay, external side-effect, or receipt correlation, so X12-D remains pending.

Fresh current-checkout SEP-08/SDK/remote artifact recheck (2026-10-18 continuation):

```text
Host probe (async IIFE; the initial top-level-await tsx invocation did not execute):
=> {"handleDisposed":0,"handleStopped":0,"providerDisposed":1}

SDK source/export probe:
=> packages/sdk/src/entities.ts: absent
=> packages/sdk/src/entities.js: absent
=> packages/sdk/src/execution-entities.ts: absent
=> packages/sdk/src/execution-entities.js: absent
=> packages/sdk/src/index.ts: no entities export
=> packages/sdk/package.json exports: only `.` and `./embedded`

Retained remote artifact recheck:
=> commit=44440c9fd23eacc73d0826e662f746bd28da5aa1
=> node=v22.13.0, platform=linux, arch=x64
=> rootfs=/tmp/pilotdeck-rootfs-acceptance-20261007-v3
=> nsjail=/home/liyishan/.local/bin/nsjail
=> summary=FAIL; counts=62 PASS, 2 FAIL, 3 NOT_RUN, 1 N/A
```

The corrected Host probe directly reproduces the previous active-handle result, while the SDK and remote artifact checks show no source/export or newer acceptance change. This continuation strengthens SEP-08 and SDK gap evidence but does not close any gate or change the existing issue statuses.

Fresh SDK entity and resume-recovery rerun (2026-10-18 continuation):

```text
pnpm exec tsx --test tests/tool/session-execution-entities.spec.ts
=> module-load failure: `ERR_MODULE_NOT_FOUND`
=> missing `/packages/sdk/src/entities.js`
=> 1 test file, 0 executed, 1 failed

pnpm exec tsx --test tests/session/agent-publication-rollback.spec.ts
=> 7 tests, 5 pass, 2 fail, 0 skipped
=> FAIL: settled sidecar resume expected `success`, observed `error`
=> FAIL: result_unknown resume expected one reconciliation, observed `0`
=> PASS: unresolved and incomplete sidecar operations fail closed without re-execution
```

These current-checkout results directly reproduce the SDK public-source gap and retain two failing recovery tests. The helper's missing plugin capability limits attribution: later compliant-handshake ledger-only resume succeeds for settled and resolvable unknown, while full turn-history resume encounters a separate admission boundary. These original failures do not independently prove the production recovery branches fail, and provide no external side-effect or receipt correlation acceptance.

Retained current-baseline artifact schema scan (2026-10-18 continuation):

```text
artifact files scanned: 21 JSON/JSONL files under
/tmp/pilotdeck-d-current-20261018-full-artifacts
operationId: 0
runtimeCommit: 0
receiptId: 0
queryCommitEntries: 0
toolCallId: 235
tool_call: 153
tool_result: 73
side_effect: 0
```

The retained artifacts preserve tool events and `toolCallId` values, but no `operationId`, `runtimeCommit`, `receiptId`, `queryCommitEntries`, or side-effect records. Current source tests contain operation IDs in transport request fixtures and `effectsPath` markers, but those are not artifact-level M04 receipt correlation. Therefore this scan cannot prove a shared M14 execution fact -> RuntimeObservation -> M16 model-visible result -> M04 receipt/query chain or an external side effect across restart; X07-D and X12-D remain pending.

Fresh current-checkout execution-world/provider rerun (2026-10-18 continuation):

```text
pnpm exec tsx --test \
  tests/tool/session-execution-provider.spec.ts \
  tests/tool/execution-world-bundle.spec.ts \
  tests/tool/sandbox-port.spec.ts
=> 25 tests, 22 pass, 1 fail, 2 skipped
=> failed: `session filesystem provider rejects reads and writes outside the bound workspace`
   at tests/tool/session-execution-provider.spec.ts:289:12
=> failure: `Missing expected exception.`
=> post-test asynchronous activity emitted the expected denied-write error as an
   unhandled rejection after the test ended
=> skipped on macOS: nsjail active-session capacity and danger-full-access isolation
```

The execution-world bundle, sandbox adapter, path-policy, and non-Linux provider cases passed in this run, but the asynchronous `writeText` contract failure remains. This fresh result reaffirms BASE-02 and does not upgrade the skipped Linux/nsjail cases to ENV-01/SEP-07 acceptance; no X06/X07/X12 status changes follow.

Fresh current-checkout permission/receipt/recovery rerun (2026-10-18 continuation):

```text
pnpm exec tsx --test tests/session/permission-lifecycle.spec.ts
=> 5 tests, 5 pass, 0 fail, 0 skipped

pnpm exec tsx --test \
  tests/agent/runtime/commit-receipt.spec.ts \
  tests/agent/runtime/observation-transport.spec.ts
=> 10 tests, 10 pass, 0 fail, 0 skipped

pnpm exec tsx --test tests/session/agent-publication-rollback.spec.ts
=> 7 tests, 5 pass, 2 fail, 0 skipped
=> settled sidecar resume expected `success`, observed `error`
=> result_unknown resume expected one reconciliation, observed `0`
=> unresolved and incomplete operations still fail closed without re-execution
```

The passing permission, receipt, and observation tests establish local audit/persistence ordering and that an observational flush does not hold business completion. The two recovery test failures remain, with the helper capability limitation explained by the later full Session resume observation. These fixtures do not include a real default-factory native/sidecar one-call permission chain, a tool execution fact queryable with the M04 receipt, or an external side-effect service across disconnect/restart; X06-D, X07-D, and X12-D remain at their existing statuses.

Fresh current-checkout X06 composition/factory rerun (2026-10-18 continuation):

```text
pnpm exec tsx --test \
  tests/agent/modules/capability-tool-port.spec.ts \
  tests/agent/modules/permission-decision-port.spec.ts \
  tests/agent/modules/sidecar-turn-composition.spec.ts \
  tests/agent/session/agent-loop-factory.spec.ts
=> 28 tests, 28 pass, 0 fail, 0 skipped
```

The run covers native capability permission gating, raw capability authorization, batch ordering, sidecar turn composition, and session-factory permission injection. The cases use separate local doubles and do not execute one real default-factory capability side effect while recording the shared permission decision, Gateway ask/timeout/abort, sidecar request/response, and provider side-effect count. It strengthens local X06 evidence without closing X06-D.

Fresh current-checkout Gateway/M15 interaction rerun (2026-10-18 continuation):

```text
pnpm exec tsx --test \
  tests/gateway/permission-roundtrip.spec.ts \
  tests/gateway/permission-hook-lifecycle.spec.ts \
  tests/cli/session-interaction-bundle.spec.ts \
  tests/agent/modules/sidecar-turn-composition.spec.ts
=> 20 tests, 20 pass, 0 fail, 0 skipped
=> covers allow round-trip, timeout, abort, late-answer rejection, no-sink deny,
   scope rollback/disposal, interactive/headless/disabled profiles, and sidecar
   turn composition
```

The run provides fresh M15/Gateway lifecycle evidence, including timeout and cancellation cleanup. The command also emitted session-title provider fetch retries, but those did not fail the tests. These cases still stop at permission/Gateway contracts and separate local composition; they do not record a single default-factory capability side effect with shared decision, Gateway, sidecar, and provider counts, so X06-D remains partial/open.

Fresh current-checkout X12 ledger/transport rerun (2026-10-18 continuation):

```text
pnpm exec tsx --test \
  tests/agent/modules/session-operation-ledger.spec.ts \
  tests/agent/modules/tcp-sidecar-transport.spec.ts \
  tests/tool/execution-transport-port.spec.ts
=> 18 tests, 18 pass, 0 fail, 0 skipped
=> covers durable ledger replay/JSONL restore, TCP reconnect and process restart,
   before/after-effect restart, result_unknown deadline, late-result isolation,
   built-sidecar TCP, steer durability, and UDS cleanup
```

These current deterministic/built-sidecar cases show terminal replay and transport paths avoid replaying `execute` in their fixtures. They do not run a deployed external side-effect service, query M04 `queryCommitEntries()` for the tool fact, or prove cross-host recovery. The result strengthens local X12 evidence while X12-D remains pending.

Fresh current-checkout SDK/artifact availability recheck (continuation):

```text
SDK source paths:
  packages/sdk/src/entities.ts: absent
  packages/sdk/src/entities.js: absent
  packages/sdk/src/execution-entities.ts: absent
  packages/sdk/src/execution-entities.js: absent

pnpm --dir packages/sdk run build
=> exit 0 (`tsc -p tsconfig.json`)
=> current Node: v24.19.0; package engine requires >=22.13.0 <23

generated entity files:
  packages/sdk/dist/entities.js: absent
  packages/sdk/dist/entities.d.ts: absent
  packages/sdk/dist/execution-entities.js: absent
  packages/sdk/dist/execution-entities.d.ts: absent

node package import:
  {"query":"function","entities":false,"executionEntities":false}

/tmp/pilotdeck-d-current-20261018-full-artifacts: absent
```

The clean build remains green because the missing entity modules are outside the SDK compilation graph; package import confirms only the existing query façade is exported. The Node engine mismatch limits this run as SDK acceptance evidence, but it does not weaken the direct source/module/export absence. The previously retained delegated artifact directory is no longer available for fresh inspection, so its recorded Linux acceptance remains historical completed-run evidence rather than a current artifact query.

Fresh remote current-baseline artifact recheck on `jinan40` (continuation):

```text
/tmp/pilotdeck-d-current-20261018-full-artifacts
  commit=44440c9fd23eacc73d0826e662f746bd28da5aa1
  node=v22.13.0, platform=linux, arch=x64
  summary overall=FAIL, mandatory=68
  counts=62 PASS, 2 FAIL, 3 NOT_RUN, 1 N/A
  JSON/JSONL files=21

field-key scan:
  operationId=0, runtimeCommit=0, receiptId=0,
  queryCommitEntries=0, toolCallId=223, side_effect=0

failed mandatory cases:
  2 cases with `agent_invalid_state` and
  `Sidecar terminal payload does not contain an AgentLoop result. Unpaired tool result: command`

not-run mandatory cases:
  MODEL-A, MODEL-B, MODEL-RESUME

pilotdeck-d-current-full-20261018d.service:
  LoadState=not-found, ActiveState=inactive, SubState=dead, ExecMainStatus=0
```

This is a current remote re-read of the exact baseline artifact, so it preserves Linux/nsjail/delegated-run attribution, but it remains a completed run rather than a live service. The zero receipt/correlation/side-effect fields continue to block X07-D/X12-D, and the two terminal-pairing failures plus three missing model cases keep ENV-01/SEP-07 open.

Remote artifact event-value scan (same current-baseline run):

```text
files scanned: case-results.jsonl, gateway-events.json,
  gateway-cancellation.json, gateway-crash.json, host-observations.jsonl
tool_call_started: 61
tool_call_finished: 56
tool_result_detail_available: 56
tool_result event type: 0
agent_invalid_state code: present in a-RECOVER failure responses
turn_failed events: 5
a-LONG finishReason: aborted_streaming
a-RECOVER finishReason: model_error
```

The retained event values show that the failed recovery path has a started tool call but no corresponding `tool_result` event type; the available result-detail events are attached to the sibling short turn. This is stronger terminal-pairing evidence for the Gateway cancellation/unknown-effect failures, while still not proving an M04 receipt, shared operation correlation, or external side-effect outcome.

Current-baseline cancellation event attribution and source-boundary recheck (continuation):

```text
remote gateway-cancellation.json, grouped by session key:
  a-LONG:    turn_started, input_accepted, model_request_started,
             tool_call_started(toolCallId=command),
             turn_completed(finishReason=aborted_streaming)
  b-SHORT:   tool_call_started(command), tool_call_finished(command),
             tool_result_detail_available(command), turn_completed(completed)
  a-RECOVER: turn_started, input_accepted, agent_status, error(code=agent_invalid_state),
             turn_completed(finishReason=model_error); no tool event
```

The completed `command` event belongs to sibling session `b-SHORT`; it cannot establish a result for `a-LONG`. The retained Gateway events contain no completion or explicit unknown result for `a-LONG`, but absence from this event stream does not establish absence from durable storage. `ContextStore.ts:160-183` distinguishes two checks: `validateToolProjection` throws `Unpaired tool result` for an orphan or duplicate result, while `validateCompletedToolProjection` separately rejects pending calls with `Context contains unpaired tool calls`. The observed error therefore does not prove that a pending call caused the failure. The exact orphan/duplicate mechanism requires the failing canonical projection and persistence/ledger records. ENV-01/SEP-07 stays open and X12-D stays pending; these events do not establish a fix or X07 receipt/side-effect correlation.

Auxiliary artifact inspection (2026-10-18; exact baseline/run attribution unverified):

```text
/tmp/pilotdeck-d-current-20261018-artifacts/nsjail-isolation.json
  status fields: PASS (25 isolation/resource cases observed)
/tmp/pilotdeck-d-current-20261018-artifacts/resource-limits.json
  LIMIT-MEMORY-PIDS-CPU: PASS
/tmp/pilotdeck-d-current-20261018-artifacts-extended/browser.json
  browser and egress cases: PASS
/tmp/pilotdeck-d-current-20261018-artifacts-extended/boundary-matrix.json
  ISO-MATRIX/RACE/OS-NET cases: PASS
/tmp/pilotdeck-d-current-20261018-full-artifacts/model-smoke.stdout.log
  real model case: SKIP (PILOTDECK_ACCEPTANCE_MODEL_URL required)
```

The auxiliary files report local sandbox, resource, browser, egress, and boundary-matrix outcomes. Their timestamps and directory names do not independently establish exact commit or full-run attribution; the complete `/tmp/pilotdeck-d-current-20261018-full-artifacts` environment/summary remains the attributed acceptance evidence. A field scan finds no `operationId`, `runtimeCommit`, `receiptId`, `queryCommitEntries`, or external side-effect field in the auxiliary JSON. The full artifact's model-smoke explicitly skips its sole real-model case, so command-level `model=PASS` cannot serve as mandatory `MODEL-A/B/RESUME` evidence. No gate closes from this inspection.

Fresh SEP-08 lifecycle focused rerun and post-dispose probe (continuation):

```text
pnpm exec tsx --test \
  tests/tool/session-provider-hot-update.spec.ts \
  tests/cli/local-gateway-lifecycle-bundle.spec.ts
=> 4 tests: 3 pass, 0 fail, 1 skip
=> skipped: Linux/rootfs-gated provider/profile update

active handle probe:
  create one handle; await host.dispose(); invoke the retained handle.stop("late")
  events=[provider-dispose, stop(late)]
  callAfterDispose=callable
```

The focused tests still dispose active handles explicitly before host disposal, so their passing lifecycle assertions do not cover Host-owned active-handle drain. The direct probe shows provider disposal happens first, but the retained handle remains callable after `host.dispose()` and its `stop()` callback still runs; no Host-driven `stop()` or `dispose()` occurred. This is a fresh behavioral reproduction of SEP-08, not a provider implementation claim, and keeps SEP-08 confirmed.

Remote artifact freshness check (continuation): within the inspected D artifact paths, the only attributed current-baseline `environment.json`/`summary.json`/`case-results.jsonl` set remains `/tmp/pilotdeck-d-current-20261018-full-artifacts` (commit `44440c9...`, completed 2026-10-18). Auxiliary directory names/timestamps do not prove a later run or the same run. No later attributed acceptance set or live delegated service was found in that inspection; no newer Linux/model/replay evidence was used.

Fresh X07 durable-event/receipt/observation focused rerun (continuation):

```text
pnpm exec tsx --test \
  tests/agent/session/durable-session-events.spec.ts \
  tests/agent/runtime/commit-receipt.spec.ts \
  tests/agent/runtime/observation-transport.spec.ts
=> 20 tests: 20 pass, 0 fail, 0 skipped, 0 cancelled
```

The passing cases cover durable model/tool event ordering, persistence-before-side-effect, cancellation of late tool results, receipt replay/reopen, projection failure handling, operation idempotency, observation ordering, and non-blocking observational flush. They do not add a `tool_call`/`tool_result` `runtimeCommit` or a `queryCommitEntries()` lookup by `toolCallId`; the current recorder still writes those tool facts outside the `commitTranscript` AsyncLocalStorage scope. This fresh local result therefore strengthens the separate receipt and observation contracts but leaves the M14 execution fact -> RuntimeObservation -> M16 model-visible result -> M04 receipt chain unproven; X07-D remains pending.

Fresh X12 ledger and restart/deadline transport rerun (continuation):

```text
pnpm exec tsx --test tests/agent/modules/session-operation-ledger.spec.ts
=> 4 tests: 4 pass, 0 fail, 0 skipped

pnpm exec tsx --test --test-name-pattern \
  'TCP sidecar process restart reconciles|TCP sidecar active deadline records|TCP sidecar ignores a late host tool success|built TCP sidecar restart' \
  tests/agent/modules/tcp-sidecar-transport.spec.ts
=> 5 tests: 5 pass, 0 fail, 0 skipped
```

The ledger run covers durable terminal replay, fail-closed unknown state until a resolving terminal, JSONL restoration, and recovery across changed transport attempt identities. The transport run covers process restart without replaying execute, active deadline persistence as `result_unknown`, late host-result isolation, and built sidecar restart before/after the host effect marker. These are fresh deterministic/local or built-sidecar results: they do not include a deployed external side-effect service, cross-host recovery, or `queryCommitEntries()` for the same tool fact. They strengthen X12 transport/ledger evidence while leaving X12-D pending.

Fresh current-checkout SEP-08 Host shutdown probe (continuation):

```text
probe: one active handle, provider replacement, one pending create,
       then host.dispose()
result:
  {"handleDisposed":0,"handleStopped":0,"providerDisposed":2,
   "created":2,"pendingResolved":true,"activeStillCallable":true}
```

The corrected async-IIFE probe confirms that Host disposal waits for both creates and disposes both registered providers, but does not call either active handle's `stop()` or `dispose()` before clearing its active set. The active wrapper remains callable after host disposal, so provider-level disposal cannot be treated as proof of Host-owned handle drain; SEP-08 remains a confirmed defect.

Fresh current-checkout X12 unknown-failure fixture rerun (continuation):

```text
pnpm exec tsx --test tests/agent/modules/D-sidecar-unknown-failures.spec.ts
=> 8 tests, 0 pass, 8 fail, 0 skipped, 0 cancelled
=> all eight failures: `Missing expected rejection`
=> assertion location: `tests/agent/modules/D-sidecar-unknown-failures.spec.ts:104:5`
```

Failure-boundary correspondence from the fixture and current implementation:

| Fixture mode | Injected boundary | Current implementation outcome |
|---|---|---|
| `recovered incomplete` | ledger recovery returns `incomplete` | refuses safe re-execution with recovery error |
| `recovered unknown` | ledger recovery returns `result_unknown` | requires reconciliation callback; absent callback refuses recovery |
| `recovery unavailable` | ledger `recover()` throws | propagates ledger recovery failure |
| `execute send failed` | Host connection `send(execute)` throws | transport/send failure before Host can confirm execute send/acceptance; the original stub does not establish whether a remote effect happened |
| `acceptance lost` | no accepted response | connection/acceptance failure before a proven terminal |
| `reconciliation failed` | ledger reconcile throws | original EOF preserved after failed reconciliation, then Host error terminal |
| `unknown write failed` | ledger `resultUnknown()` throws | durable unknown-write failure |
| `terminal write failed` | terminal persistence throws after a resolvable unknown | terminal durability failure |

The implementation constructs `AGENT_LOOP_RESULT_UNKNOWN` only after an accepted stream has produced an uncertain terminal, `resultUnknown()` has succeeded, ledger reconciliation has no resolution, and no host reconciliation callback resolves it. The uniform error expectation does not cover these different stages, but this alone does not explain the absence of rejection: the following observation records the Host error terminals actually produced. The original `0/8` failures remain; no real disconnect/restart/replay or external side-effect acceptance is established.

Fresh current-checkout X07 tool-fact receipt query probe (continuation):

```text
probe: AgentSessionEventRecorder writes one `tool_call` and one `tool_result`
       for toolCallId=`call-1`, then InMemoryTranscriptWriter queries commits
result:
  entries: tool_call.runtimeCommit=null, tool_result.runtimeCommit=null
  queryCommitEntries("call-1"): 0
  queryCommitEntries("fixed"): 0
```

The current recorder preserves both tool facts and their shared `toolCallId`, but neither entry is attached to a runtime commit and neither is discoverable through the M04 query index. This directly reproduces the X07 correlation gap: tool execution fact, observation, model-visible result, and receipt cannot currently be claimed as one queryable chain.

Fresh current-checkout X07 same-turn receipt contrast (continuation):

```text
same recorder turn writes tool_call, tool_result, then completeTurn(success)
entries:
  tool_call.runtimeCommit: null
  tool_result.runtimeCommit: null
  turn_result.runtimeCommit.operationId: "t:result"
queries:
  queryCommitEntries("t:result"): ["turn_result"]
  queryCommitEntries("call-1"): []
```

The turn-level M04 receipt is present and queryable, while the tool execution facts in the same turn remain outside that receipt index. A successful turn receipt therefore cannot be used as evidence that M14 execution fact, RuntimeObservation, M16 model-visible result, and M04 receipt share one operation correlation; X07-D remains pending.

X06 source-boundary and focused rerun (2026-10-18 continuation):

```text
source scan:
  pilotdeck-agent-loop-default-factory.ts creates permissionPort and exposes it
  as AgentLoop dependencies.permission, but its createSidecarCapabilityComposition
  call does not pass permission or authorization
  sidecarPorts.ts wraps raw capability only when options.permission is supplied

pnpm exec tsx --test \
  tests/agent/modules/default-factory.spec.ts \
  tests/agent/modules/capability-tool-port.spec.ts \
  tests/agent/modules/sidecar-client.spec.ts
=> 93 tests: 92 pass, 1 fail, 0 cancelled, 0 skipped
=> failure: sidecar-client test 49, missing dist/ui/server/routes/messages.js
```

The passing cases cover host permission advertisement, raw capability authorization, batch behavior, default-factory wiring, canonical cwd, sidecar dispatch, lifecycle, and fail-closed transport paths. The one failure is a missing build artifact, not evidence of an authorization decision or side-effect failure. The source scan still shows that the default factory's permission port is not passed into sidecar capability composition; the test suite therefore remains local/deterministic evidence and does not establish one production capability call crossing permission decision, Gateway interaction, sidecar transport, and a real provider. X06-D remains partial/open.

X12 eight-mode Host outcome observation (2026-10-18 continuation):

This observation used the current dirty review checkout at HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`. It read `tests/agent/modules/D-sidecar-unknown-failures.spec.ts` into memory, replaced `node:test` registration with task collection, resolved relative imports to absolute file URLs, transpiled with TypeScript `transpileModule`, and imported the result as a `data:` module. It wrapped the six ledger methods to record calls and replaced the final rejection/terminal assertions with event, error, and transcript logging. The handshake, synthetic connection, injected failures, session dependencies, and eight mode definitions were retained. No source or test file was edited; this is an observation of changed in-memory assertions, not eight passing tests. The original fixture result remains `0 pass/8 fail`.

Every mode returned without a caller exception (`callerThrows=null`) and produced exactly one `turn_completed(result.type=error)` plus one in-memory `turn_result(error)`, with error code `agent_invalid_state`:

| Mode | executeCalls | Ledger method order | Host error message |
|---|---:|---|---|
| `recovered incomplete` | 0 | `recover` | A recovered sidecar operation is incomplete and cannot be safely re-executed. |
| `recovered unknown` | 0 | `recover` | A recovered sidecar operation has an unknown terminal and cannot be safely re-executed. |
| `recovery unavailable` | 0 | `recover` | ledger unavailable |
| `execute send failed` | 1 | `recover,start` | send acknowledgement lost |
| `acceptance lost` | 1 | `recover,start` | Sidecar connection closed before execute reached a terminal event. |
| `reconciliation failed` | 1 | `recover,start,accept,resultUnknown,reconcile` | Sidecar connection closed before execute reached a terminal event. |
| `unknown write failed` | 1 | `recover,start,accept,resultUnknown,resultUnknown` | unknown write failed |
| `terminal write failed` | 1 | `recover,start,accept,resultUnknown,reconcile,terminal,resultUnknown,reconcile,terminal` | terminal write failed |

The first three modes refuse execution; send/acceptance modes have no proven acceptance. The last three have an accepted stream but still produce ordinary Host error terminals. `agentLoopSidecarClient.ts:703-742` preserves typed unknown, attempts reconciliation for an accepted interrupted stream, and preserves the original error if that attempt fails. Thus `reconciliation failed` retains EOF rather than `status unavailable`. A failure while handling the explicit unknown event can re-enter this catch, explaining the repeated unknown/terminal calls. `TurnRunner.ts:584-607` rethrows only typed unknown; ordinary errors are normalized and recorded as error terminals.

This corrects the earlier explanation that a mixed-boundary fixture expectation fully accounts for `Missing expected rejection`: stage distinctions remain valid, but accepted unknown/persistence failures also cross into an ordinary Host error terminal. The ledger here is a stub with no durable state, and the transcript is in memory; repeated ledger calls do not prove a durable unknown was overwritten, a business terminal was committed, or an external effect was repeated. X12-D remains pending. Owner verification must preserve each original failure, distinguish typed unknown from ordinary errors, inspect actual ledger state and Host receipt/projection, and establish the same operation's side-effect count across real disconnect/restart/replay.

SDK build/query and X06 focused follow-up (2026-10-18 continuation):

```text
pnpm --dir packages/sdk run build
=> exit 0; build reports Node v24.19.0 with engine warning (<23 required)
outer node --version: v22.23.3
direct built-module query under Node v22.23.3:
  {"node":"v22.23.3","query":"function","entityExports":[],
   "entities":"ERR_MODULE_NOT_FOUND","executionEntities":"ERR_MODULE_NOT_FOUND"}

pnpm exec tsx --test \
  --test-name-pattern 'permission|authorization|ask|deny|batch|canonical|sidecar' \
  tests/agent/modules/default-factory.spec.ts \
  tests/agent/modules/capability-tool-port.spec.ts \
  tests/agent/modules/sidecar-turn-composition.spec.ts
=> 33 tests, 33 pass, 0 fail, 0 skip
```

The outer Node version does not establish the build process version: the pnpm fallback wrapper reported `v24.19.0`, so this is not an engine-valid build acceptance. The direct Node 22 import confirms the missing built entity entry points. The build's prebuild deletes/recreates `packages/sdk/dist`, which exceeded the D-document-only write scope; it was not repeated or reverted, and no SDK source/export/test fix was made. D-ENT-LOAD and SEP-05/06 stay confirmed. The X06 run supports local permission/authorization/composition behavior only, leaving X06-D partial/open. A narrower run reported six TAP passes, but one was a file-level `1..0` placeholder for `default-factory.spec.ts` with no matching case; only five behavioral cases ran, so it is not six authorization cases or a new acceptance gate.

X12 actual JSONL ledger, Host receipt, and TCP disconnect contrast (2026-10-18):

Previous goal turn classification: progress. It added the eight-mode Host outcome evidence and corrected unsupported causal claims. This continuation advances from stub method calls to actual operation persistence and receipt queries; the reviewed checkout still has HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1` with preexisting staged/unstaged changes. These local probes observe the dirty checkout, not a pristine archive of HEAD.

Reproducible commands, both completed with exit `0` under direct Node `v22.23.3`:

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/unknown-jsonl-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/restore-unknown-jsonl.mjs
```

Retained evidence is under `D/artifacts/unknown-jsonl-observation/`: `summary.json`, seven per-mode JSONL files, and `fresh-process-restore.json`. The first probe adapts the original eight-mode fixture in memory, replaces its stub ledger with `SessionAgentLoopOperationLedger` and its writer with `JsonlTranscriptWriter`, observes rather than changes production contracts, and records six fault/EOF outcomes plus a typed-unknown control. Unknown/terminal write faults are injected before the targeted `recordSessionEvent` append; they are not OS disk failures or post-append acknowledgement-loss simulations. Reconciliation failure is injected at the ledger method. The first five modes retain the fixture's synthetic connection; the last two use the production TCP client against a small NDJSON peer on `127.0.0.1` which sends accepted then closes its socket/listener. The reconnect case advertises execute streaming resume plus resume/ack; the EOF-only case omits ack and therefore does not negotiate resume. No production/test/protocol file is changed, and all generated files are within D.

| Mode | Caller / Host terminal | Durable operation after separate-process restore | `D-turn:result` receipt after separate-process query |
|---|---|---|---|
| `reconciliation failed` | no throw; error with original EOF message | `result_unknown` (`TRANSPORT_INTERRUPTED`) | one `turn_result(error)` |
| `unknown write failed` | no throw; error `unknown write failed` | `incomplete`; no operation terminal append | one `turn_result(error)` |
| `terminal write failed` | no throw; error `terminal write failed` | `result_unknown`; known terminal append rejected | one `turn_result(error)` |
| `accepted unresolved EOF` | no throw; error with original EOF message; no injected ledger failure | `result_unknown` (`TRANSPORT_INTERRUPTED`) | one `turn_result(error)` |
| `accepted unresolved event` | throws `AGENT_LOOP_RESULT_UNKNOWN`; no Host terminal | `result_unknown` | none |
| `accepted TCP EOF` | no throw; error `Sidecar TCP socket closed before execute reached a terminal event.` | `result_unknown` (`TRANSPORT_INTERRUPTED`) | one `turn_result(error)` |
| `accepted TCP reconnect unavailable` | no throw; error `Failed to connect to sidecar TCP server.` | `result_unknown` (`TRANSPORT_INTERRUPTED`) | one `turn_result(error)` |

Each mode receives exactly one execute; the TCP peer wire records hello/capabilities/execute and no repeated execute. In all modes `queryCommitEntries(operationId)` is empty: ledger events have top-level operation identity but no `runtimeCommit`, whereas the six ordinary Host error results carry a distinct `runtimeCommit.operationId="D-turn:result"`. The second command is a new Node process which parses the persisted JSONL, reconstructs the production ledger, and queries the production writer. All seven restored states/receipt lists match the first process. This is actual file persistence and fresh-process ledger reconstruction; it is not a full restored Session submit, real sidecar process restart, crash-consistency/power-loss test, M16 tool projection, or external side-effect replay.

Source explanation and correction of the earlier fixture-only account:

- `agentLoopSidecarClient.ts:703-742` checks typed unknown only when first entering the outer catch. In that catch, an accepted transport interruption invokes `reconcileTransportInterruption`; if it throws typed unknown because resolution is absent, the inner bare catch also catches that typed error and then rethrows the original transport error. Thus accepted EOF can lose typed-unknown propagation even with successful unknown persistence and an ordinary unresolved status query. By contrast, an explicit unknown event throws inside the main try and is recognized by the outer typed-unknown check, matching the control result.
- `TurnRunner.ts:584-607` converts the ordinary transport error into an error terminal; `AgentSessionEventRecorder.ts:479-492` commits it as the Host turn result. Actual operation unknown/incomplete state therefore coexists with a queryable Host error receipt; this probe does not show the operation unknown being overwritten by a known terminal.
- Actual ledger guards change the stub call sequence. For `terminal write failed`, calls are `recover,start,accept,resultUnknown,reconcile,terminal,resultUnknown`: the second unknown attempt is rejected with `AgentLoop operation D-turn already has a different unresolved terminal.` The explicit unknown event and catch-generated unknown differ in code/error fields (`sessionOperationLedger.ts:335-340`), so the real ledger rejects that replacement before another reconcile/terminal. The earlier stub's second reconcile/terminal is not evidence those writes occur with the production ledger. `unknown write failed` makes two rejected pre-append writes and remains incomplete.

X12-D remains pending and X07-D remains pending. This is a concrete unknown-propagation/Host receipt boundary counterexample, not merely a request to weaken the original eight assertions. The original fixture remains `0 pass/8 fail`; its recovery/pre-acceptance cases still require distinct contracts. Next owner evidence must cover the transport-catch typed-unknown path and failure diagnostics while retaining real operation ledger state, then prove actual sidecar restart/replay and external side-effect counts with M04/M16 correlation. Linux/nsjail/model, SDK entities, SEP-08, and X06 gates are not changed by this local result.

X12 full Session resume admission versus ledger-only recovery (2026-10-18):

Previous goal turn was progress: it established the actual JSONL/TCP unknown/error-receipt contrast. This continuation invokes the production `resumeAgentSession` and then `session.submit` in separate Node child processes, with native project-session JSONL storage/projections, instead of only reconstructing a ledger. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`; the local dirty checkout is the source under observation. All probe/storage/result writes are under D. No production/test/protocol edits or builds were performed.

Commands completed with exit `0` under Node `v22.23.3`:

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/session-resume-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/session-resume-observation.mjs \
  --seed 'event unknown same turn' 'EOF new turn resolved' 'EOF new turn unresolved'
```

The first invocation seeded six initial cases; the second added three discriminating controls. Retained `D/artifacts/session-resume-observation/{summary,additional-summary}.json` and each case's `result.json` include child PIDs, wire methods, ledger calls, reconciler arguments, before/after turn results, final operation state, receipt queries, and native JSONL paths. The first four cases deliberately seed operation ledger entries only, without `turn_started`/accepted input/Host result. The remaining five import complete prior EOF or explicit-unknown histories from the previous D probe into fresh native storage. They preserve each entry's identity/receipt; no history is removed to force admission. Each case resumes in its own child process with compliant synthetic hello/capabilities responses including `agentLoopPlugins:2`. Resolved cases use a deterministic callback returning success, not an external status service.

| Seed and submission | Emitted result / caller error | Ledger calls / reconciler count | Persisted operation and receipts after resume |
|---|---|---|---|
| ledger-only settled, same turn/operation | success / no throw | `recover` / 0 | original completed operation; new success turn receipt |
| ledger-only unknown, callback resolves, same turn/operation | success / no throw | `recover,terminal` / 1 | unknown then completed operation; success turn receipt |
| ledger-only unknown, no callback, same turn/operation | error / no throw | `recover` / 0 | unknown remains; error turn receipt |
| ledger-only incomplete, same turn/operation | error / no throw | `recover` / 0 | incomplete remains; error turn receipt |
| full EOF history + error receipt, resolving callback, same turn/operation | no terminal / `duplicate_turn_start` | none / 0 | unknown and original error receipt unchanged |
| full EOF history + error receipt, no callback, same turn/operation | no terminal / `duplicate_turn_start` | none / 0 | unknown and original error receipt unchanged |
| full explicit-unknown history, no turn receipt, same turn/operation | no terminal / `duplicate_turn_start` | none / 0 | unknown remains; no turn receipt |
| full EOF history, resolving callback, new turn + original operation/run | error identity conflict / no throw | `recover,start` / 0 | old unknown/error receipt retained; new turn error receipt |
| full EOF history, no callback, new turn + original operation/run | error identity conflict / no throw | `recover,start` / 0 | old unknown/error receipt retained; new turn error receipt |

All nine cases sent zero execute requests. Ledger-only cases and new-turn cases sent hello/capabilities only; all three same-turn/full-history cases sent no wire requests at all. Replay diagnostics were empty in all cases. The resolving ledger-only callback receives the old durable request/binding (`request-before-restart`, `old-instance`/`old-generation`), while `recover` was called with a new transport request ID. This directly supports durable-operation recovery across transport attempts for that seed.

The full-history admission boundary is independent of the Host error receipt: `AgentSessionEventRecorder.startTurn` (`139-146`) always records `turn_started`; `SessionDomainValidation.ts:115-118` rejects it if that turn ID is already in restored domain state. The explicit-unknown control has no error receipt but is rejected identically. A new turn gets through that check, yet `sameDurableOperation` (`sessionOperationLedger.ts:308-314`) includes turnId and therefore does not recover the old operation. Subsequent `start()` (`51-61`) finds that operationId already bound to the old identity and rejects it before execute. This is fail-closed for re-execution in these probes, but neither attempted submission reaches the supplied reconciler for the existing full-history operation. It does not prove no separate supported reconciliation API exists; owner must identify and verify the intended route before calling full Session replay/recovery accepted.

The old `agent-publication-rollback.spec.ts` failures remain `5 pass/2 fail` as recorded; no test was edited or weakened. Its `recoveryHandshakeConnection` capabilities omit `agentLoopPlugins:2`, required by `agentLoopSidecarClient.ts:853-857` before `recover()`. Consequently those failures cannot alone establish the recovery branches are broken. The compliant ledger-only controls above reach recovery successfully, while actual full-history submission exposes a different admission/identity boundary. Preserve both evidence sets with that distinction; do not translate either into broad PASS or broad production failure.

X12-D remains pending, and all other D statuses are unchanged. This is a real process boundary for host Session restoration with controlled protocol/status peers, not a production sidecar process restart, nsjail run, live model, external side-effect service, or M14/M16/M04 shared tool receipt acceptance. The next decisive recovery check must use the owner-specified operation reconciliation entry point with a complete real history, retaining the same operation identity and observing at-most-once external effects; repeating ledger-only seeds cannot close that gate.

X06 real Gateway/TCP default-factory permission chain and X07 message receipt (2026-10-18):

Previous goal turn was progress: full Session resume distinguished ledger-only recovery from complete-history admission. This continuation advances the actual X06 composition boundary and obtains positive M16/M04 message receipt evidence from the same calls. Review HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1` with existing dirty sources; this is local current-checkout evidence, not the remote pristine baseline archive. All new scripts, YAML fixtures, native session storage/checkpoints and JSON results are within D; no production/test/protocol changes or build occurred.

Commands completed with exit `0` under Node `v22.23.3`:

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-gateway-permission-evidence.mjs
```

Retained `D/artifacts/gateway-permission-observation/summary.json`, `receipt-query.json`, five per-case `result.json` files and native JSONL contain the evidence. The first probe adapts the first case of `tests/cli/local-gateway-agent-loop-deployment.spec.ts` in memory. It runs the real `createLocalGateway`, TCP server/client, `AgentLoopSidecarServer`, `createSidecarExecution` default factory and host tool scheduler/runtime. The deterministic model emits one `host_probe` call and then a final response. Explicit CLI allow/deny/ask rules replace bypassPermissions; the ask request goes through the real Gateway permission bus/hook. A process-local wrapper calls the original `PermissionRuntime.prototype.decide` and records its returned policy decision without modifying it; one durable `permission_completed` independently records the final decision, including ask resolution. The custom tool's execute callback increments an in-memory counter. This is a host tool effect count, not an external provider effect or real model run. The sidecar runs over actual TCP in the same process, not as an independent OS process.

| Mode | PermissionRuntime calls / returned decision | Gateway requests | Durable final decision | Host tool executions | Model requests | Host terminals / sidecar operation outcome |
|---|---|---:|---|---:|---:|---|
| allow | 1 / allow | 0 | allow | 1 | 2 | 1 / completed |
| deny | 1 / deny | 0 | deny | 0 | 2 | 1 / completed |
| ask allow | 1 / ask | 1 | allow | 1 | 2 | 1 / completed |
| ask timeout | 1 / ask | 1 | deny | 0 | 2 | 1 / completed |
| ask abort | 1 / ask | 1 | deny | 0 | 1 | 1 / cancelled |

The timeout is 100 ms; after timeout and abort, `gateway.permissionDecide(...allow)` returns `{delivered:false}`. The four non-abort paths return one completed capability execute_batch; abort has no completed capability response and no tool-result fact/message. That absence is not proof no request was sent: this fixture records module calls after their responses. All cases have exactly one durable permission_started/completed pair for `toolCallId=host-probe-call`, and all five Host turn receipts are queryable.

This provides the previously missing same-turn composition evidence for these five supported TCP cases. The sidecar default factory does not pass its permission port to its capability wrapper (`pilotdeck-agent-loop-default-factory.ts:163-191`), but the host capability port reaches `AgentSessionScopeBundle`'s scheduler/`ToolRuntime` (`80-87`), which consumes the host permission instance. The observation confirms one decision and the expected allow/deny/ask effects in that actual composed path; lack of a sidecar wrapper alone is not proof of missing permission enforcement. It does not prove every tool/provider composition avoids duplicate decisions. The deployment resolver (`AgentLoopDeploymentProfile.ts:133-135`) explicitly rejects native and supports stdio/tcp, so this is not native-path acceptance. X06-D remains partial/open; native ToolRuntime evidence, stdio, provider/world effects, and broader abort/timeout concurrency still need their own boundary evidence.

The second command ran in a fresh Node process, restored each native storage and called the production `queryCommitEntries()`. It matched the M04 receipt entry IDs returned on the actual `persist_message` response to the stored tool-result-message entries:

| Mode | Raw execution fact sequences | M16 message receipt query | Next model request | Direct `queryCommitEntries("host-probe-call")` |
|---|---|---|---|---|
| allow | tool_call 16, tool_result 19; no runtimeCommit | tool_result_message sequence 21; receipt entry ID matches | sequence 24; request includes same tool result | empty |
| deny | tool_call 16, tool_result 19; no runtimeCommit | tool_result_message sequence 21; receipt entry ID matches | sequence 24; request includes same tool result | empty |
| ask allow | tool_call 16, tool_result 19; no runtimeCommit | tool_result_message sequence 21; receipt entry ID matches | sequence 24; request includes same tool result | empty |
| ask timeout | tool_call 16, tool_result 19; no runtimeCommit | tool_result_message sequence 21; receipt entry ID matches | sequence 24; request includes same tool result | empty |
| ask abort | tool_call 16 only; no runtimeCommit | no tool-result-message receipt | no next model request | empty |

The message receipt uses its generated `commitOperationId`, retained in the module payload/response, rather than the raw toolCallId. The same `host-probe-call` is visible in capability response results, raw tool facts, M16 apply_tool_results/persist_message content, and the next model prepare input. This is positive evidence of a queryable model-visible tool-result receipt and save-before-next-request in these runs. It corrects any interpretation that no tool-result message receipt exists at all. The remaining X07 gap is narrower: raw execution fact and permission/audit entries are not included in that receipt index, and no shared RuntimeObservation/operation receipt relation was captured. A missing query by toolCallId does not negate a successful query by the message's generated commit ID. X07-D stays pending until the execution fact, observation and M16/M04 receipts have the required shared queryable correlation and restart evidence; these runs do not close external-side-effect, replay or Linux/provider gates.

X07 actual RuntimeObservation/M16/M04 links and post-disposal cancellation history (2026-10-18):

Previous goal turn was progress: it established same-turn Gateway permission and message receipt evidence. This continuation connects actual trace records to those message receipts and checks final stored cancellation history. Source remains the dirty review checkout at HEAD `44440c9...`. Scripts/results/storage remain under D; no production/test/protocol files or build output changed.

```sh
env -u NODE_OPTIONS D_PERMISSION_RUN=gateway-permission-trace-observation \
  D_PERMISSION_TRACE=1 node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-permission-trace-links.mjs
```

Both commands exited `0` under Node `v22.23.3`. Retained artifacts are in `D/artifacts/gateway-permission-trace-observation/`, including `summary.json`, per-mode `trace-query.json`, native JSONL, snapshot trace JSONL, and fresh-process `trace-receipt-links.json`. The query script asserts actual message receipt/entry ID matches and M16 mutation links for all four non-abort cases, and separately records the projection validator's actual outcome.

Observability prerequisite: the prior fixture had no configured RuntimeObservation sink. The opt-in D probe wraps `RuntimeObservation.record` and, only for the named fixture session and observations without a sink, attaches the production `JsonlRuntimeTraceSink` in snapshot mode with capacity 4096. It calls the original record method without adding events/correlation fields and restores the prototype afterwards. This changes observation composition for this audit run; it is not proof the default Gateway configuration retains these traces. Actual host records and sidecar observation batches are persisted, all retained sinks are flushed after local/sidecar disposal, and a fresh process uses production `queryRuntimeTrace`, transcript restore and `queryCommitEntries` to join IDs. No transcript receipt is inferred from a trace event alone.

| Mode | Trace records | Model-visible result receipts in final JSONL | Direct M16 mutation + context.commit-linked joins | Replay projection validator |
|---|---:|---:|---:|---|
| allow | 108 | 1 | 1 | no error |
| deny | 108 | 1 | 1 | no error |
| ask allow | 108 | 1 | 1 | no error |
| ask timeout | 108 | 1 | 1 | no error |
| ask abort | 68 | 2 | 0 | `Unpaired tool result: host-probe-call` |

For each non-abort case, the message's actual runtimeCommit receiptId matches one observed `operation.committed`, one `context.commit-linked`, and one `operation.applied` whose attribution actor is `M16.tool-projection` and mutation receipt has the same commitReceiptId. Generated message commitOperationId queries return the matching message entry. Trace correlation retains the run/session/turn identity; no record has toolCallId as its correlation.operationId/logicalCallId. Raw execution facts retain call/result IDs but no runtimeCommit, and direct commit query by `host-probe-call` remains empty. Thus observation -> M16 -> M04 message receipt is positively demonstrated in this configured run; raw execution fact authority/shared receipt correlation remains a separate unresolved boundary.

All five production trace queries return `completeness=incomplete`, `reconstructable=false`, reasons exactly `provider_attempt_missing` and `provider_log_reference_missing`. The deterministic model does not create actual provider attempts/logs. These reasons are not a receipt mismatch and no additional collector gap/end/conflict reason was returned. A scan of observed receipt entry references against each final transcript found no missing entry IDs. This does not upgrade the controlled fixture into real-provider acceptance.

The abort case exposes a distinct final persistence issue. At the earlier per-turn capture, it recorded no returned persist_message tool-result call and only a raw tool_call fact. After disposal completes, actual JSONL contains two `tool_result_message` entries for the same `host-probe-call`, both with real, separately queryable M04 receipts:

- Sequence 19: synthetic error `tool_execution_failed`, message `Tool execution cancelled.`
- Sequence 20: synthetic error `tool_execution_failed`, message `Model error interrupted tool execution.`

Each has an observed operation.committed receipt; neither has an M16 operation.applied/context.commit-linked record. The production replay projection followed by `ContextStore.validateToolProjection` throws the duplicate/orphan-result error above. The four non-abort histories pass this check. The retained earlier no-trace `gateway-permission-observation/ask-abort` final JSONL also has the two same-tool result messages at 19/20, despite its earlier result.json reporting no returned message call. Therefore this duplicate persistence is present in both retained runs, not only the newly attached trace run. Neither final history has a raw tool_result fact; Host result is aborted and tool execute count is zero. Counted execute effects and model-visible synthetic results remain different facts.

Relevant source boundaries are hostToolPort cancellation errors, M16 applyToolResultMessages persistence before context application, commitInterruptedToolResults (`toolBatchStages.ts:119-127`) persisting another synthetic result before append, and ContextStore's orphan/duplicate check. The exact dynamic caller path producing both writes was not stack-instrumented; message text/source matches and receipts do not alone prove the entire call sequence. This is a local controlled same-tool duplicate-result reproduction. It is not proof that the remote Gateway cancellation case has identical cause, but it supplies the missing concrete history needed to test that hypothesis. X07-D/X12-D remain pending, X06-D partial/open, and no Linux/model/provider/SDK/SEP gate closes.

X07/X12 cancellation writer stacks and confirmation ordering (2026-10-18):

This continuation resolves the immediately preceding caller-path uncertainty for the local controlled Gateway/TCP ask-abort case. It reuses that fixture with only ask-abort selected; no production/test/protocol edits or builds. Audit wrappers call original ContextStore validate/apply/reserve, CommitLedger wrap/close/suppressCompensation, JsonlTranscriptWriter.recordDurableMessage and RuntimeObservation.record, and observe the fixture's original sidecar module callback before/after calls. They retain stacks, arguments and monotonic observation indices under D and restore prototypes after disposal. No trace sink is attached for this run. These wrappers add timing overhead, so exact indices/order describe this run; two earlier trace/no-trace histories independently retain the same duplicate messages.

```sh
env -u NODE_OPTIONS D_PERMISSION_RUN=gateway-permission-abort-stacks \
  D_PERMISSION_CASE='ask abort' D_PERMISSION_STACKS=1 node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-permission-abort-stacks.mjs
```

Both exited 0 under Node v22.23.3. Retained `D/artifacts/gateway-permission-abort-stacks/` contains native JSONL, summary, 90 `stack-observations.json` records and fresh-process `stack-receipt-query.json`. Query assertions join each sidecar commitOperationId to the actual persisted entry, queryCommitEntries result and Host operation.committed receipt, then replay through the production projection validator.

| Result / source | Context prevalidation | Sidecar persist request / rejection | Host writer / confirmed receipt | Final JSONL |
|---|---|---|---|---|
| Tool execution cancelled.; applyToolResultMessages -> persistLoopMessage | 64/65, same context revision 1, no prior result | 68/69, SidecarAbortError | 76/77, operation.committed 78 | sequence 19, separately queryable receipt |
| Model error interrupted tool execution.; TurnFinalizer.complete -> commitInterruptedToolResults -> persistLoopMessage | 70/71, same context revision 1, no prior result | 74/75, SidecarAbortError | 79/80, operation.committed 81 | sequence 20, separately queryable receipt |

The actual chain is:

1. Gateway permission_request is observed at 60; the probe calls abortTurn. The active capability execute_batch rejects at 61 with SidecarAbortError. hostToolPort maps cancellation to `Tool execution cancelled.` (`hostToolPort.ts:201-204`); executeToolBatch converts the ordinary error to a synthetic result (`toolBatchStages.ts:52-62`). Tool execution count remains zero.
2. apply_tool_results also rejects on cancellation (62/63). applyToolResultMessages catches this and falls back to its local projection (`27-44`). Context validation of that first result succeeds (64/65), then persistLoopMessage issues persist_message. The sidecar callback rejects (69) before the Host actually writes it (76).
3. The persistence rejection prevents rememberContextCommit and appendLoopContext. No result ContextStore.apply occurs, revision stays 1 and there is no in-run validation failure. AgentLoop's abort catch enters completeAborted (`AgentLoop.ts:154-171`); TurnFinalizer.complete finds the still-pending call in context (`TurnFinalizer.ts:66-75`) and calls commitInterruptedToolResults. This is the dynamic second caller, not the assembled-model-error branch of AgentLoop or CommitLedger.close. There is one model request; the error text does not establish a second model failure.
4. The second result prevalidates against the same still-pending context (70/71), uses a new generated commitOperationId, and its sidecar wait rejects too (75). Both waits have rejected before either Host writer call. Host dispatch subsequently persists both distinct message operations and confirms their real receipts (78/81). CommitLedger.close is never entered in this observed run; its persistenceFailed guard does not gate TurnFinalizer's separate pending-context compensation path.
5. Gateway turn_completed occurs at 85; the first dispose callback begins at 86. Therefore both durable results precede Gateway completion and disposal in this run. Earlier “after disposal” wording describes when final storage was inspected, not a proven dispose-triggered write. Fresh-process production replay validation throws `Unpaired tool result: host-probe-call`; raw tool_result fact count is zero, effects zero, Host terminal aborted.

The source-level transport mechanism explains the observed rejection/write split: `agentLoopSidecarServer.ts:312-316` supplies the stream controller signal to every module call. `callModule` (`486-516`) rejects/deletes its pending response when that signal is already aborted, but still executes `sendForStream` before awaiting the rejected promise. Thus a locally rejected persist_message wait is not evidence that the Host declined the write. Host `dispatchTurn` (`sidecarDefaultModuleDispatcher.ts:304-307`) calls its persistence port for that message; TurnRunner's actual writer stack (`TurnRunner.ts:484`) and receipt IDs establish that it did so here. Rejection prevents local context projection, while finalizer compensation emits another operation rather than reconciling the unconfirmed first save. Context prevalidation itself is not bypassed: both candidates are individually valid against the same unchanged local context, and only their combined durable history is invalid.

This establishes the local cancellation confirmation/compensation mechanism with actual caller stacks and durable receipts. It narrows the repair boundary to M17 cancellation/send/commit confirmation plus M16 finalizer pending-result reconciliation and M04 durable history. It does not prove the remote command cancellation has identical canonical history/root cause; remote matching stacks/history, real restart/replay and external effects remain unverified. X07-D/X12-D remain pending, X06-D partial/open, all other issue statuses preserved; goal remains active.

X12 actual Gateway close/reopen and fresh-process admission after duplicate save (2026-10-18):

Previous continuation made progress by attributing the two local saves to actual callers and observing rejection/write order. This continuation tests the downstream recovery consequence through the production Gateway rather than inferring it from validateToolProjection alone. It also reads the attributed remote archive and its failure artifact to constrain comparison. All new files/writes are under D; no production/test/protocol changes, build, history repair or remote rerun.

```sh
env -u NODE_OPTIONS D_PERMISSION_RUN=gateway-permission-abort-recovery \
  D_PERMISSION_CASE='ask abort' D_PERMISSION_RECOVERY=1 node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/restart-permission-abort-gateway.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-abort-recovery-history.mjs
env -u NODE_OPTIONS node \
  docs/architecture/runtime-review-20261016/D/probes/compare-cancellation-archive.mjs
```

All four final commands exited 0 under Node v22.23.3. These exits mean the audit observed and retained expected failure evidence, not that recovery passed. Artifacts are `D/artifacts/gateway-permission-abort-recovery/`: summary.json; ask-abort/before-close.entries.json and after-close-recovery.entries.json; fresh-process.entries.json; fresh-process-recovery.json; recovery-history-query.json; remote-archive-source-comparison.json. The native project/session JSONL is retained beneath ask-abort.

| Attempt | Actual action | Model stream/tool execute delta | Actual Gateway result | Persisted history |
|---|---|---|---|---|
| Original cancellation | Permission ask -> abortTurn, same actual Gateway/TCP fixture | 1/0 | one aborted_streaming terminal | two same-call results at 19/20, original aborted turn |
| Same-process recovery | closeSession, then submitTurn with new runId tcp-recovery-run | 0/0 | callerError null; error agent_invalid_state; Unpaired tool result: host-probe-call; one model_error terminal | original duplicate IDs unchanged; new error turn receipt |
| Fresh-process recovery | New Node process, new Gateway and new TCP server/default factory; same native project/session storage, new runId tcp-fresh-process-run | 0/0 | same error and one model_error terminal; callerError null | both original receipt queries still match entries; another error turn receipt |

Fresh process PID 79501 enters the actual sidecar factory once. Only plan_todo and get_metadata module calls occur before failure; no AgentLoop model stream or tool execute occurs. This is a real process restart/new TCP connection and full stored-history load, with deterministic model/tool fixtures. The sidecar server is in the new Gateway probe process, not a separately killed/restarted sidecar OS process; it is not independent sidecar crash/replay or external-effect acceptance. Background title generation emits a non-business invalid_json warning; the recorded modelRequests counter measures model stream calls, not title complete calls.

The query runs production replay and both validateToolProjection and new ContextStore(messages) against three preserved snapshots. Every full snapshot rejects with Unpaired tool result; the two original result entry IDs, sequences and commit operation IDs are identical across snapshots, so the recovery turns did not produce the duplicate. Additional in-memory diagnostic candidates omit either sequence 19 or sequence 20 individually; both validator and constructor then accept in all three snapshots. No stored entry is removed and no candidate is fed to Gateway. This isolates the duplicate pair as the local context-construction failure condition, not evidence of repaired/recoverable history. `AgentLoop.createRunContext` constructs ContextStore before its inner runObserved try block (`AgentLoop.ts:136,139,439-442`); the constructor validates initial projection. This matches the zero model stream and terminal-wrapping error on both actual recovery attempts. Queryable M04 receipts establish that both writes are durable; they do not make that history valid or close X07/X12.

Remote comparison boundary: read-only SSH confirms the original `/tmp/pilotdeck-d-current-20261018-full-artifacts` still retains the failed gateway-cancellation.json and source-snapshot.tgz. The original test's finally block deletes its temporary pd-cancel root after writing event/counter artifacts (`tests/cli/session-sandbox-cancellation.spec.ts:86-99`), so the retained artifact does not contain the native failing canonical history needed for direct root-cause attribution. Both mandatory failure records have counter=1 and the same Unpaired tool result: command error, but this alone cannot identify which result(s) were orphaned/duplicated. No new remote run or live-service evidence was created.

Exact text comparisons, without checksums, show all five inspected archived files equal local git HEAD. The remote cancellation test also equals the current dirty checkout. Four current production files differ from that archive/HEAD: agentLoopSidecarServer.ts (first difference line 10, result-unknown handling import), TurnFinalizer.ts (line 69, now also handles tool_result_reference), loopContext.ts (line 6 onward, commit-unknown guards), applyToolResultMessages.ts (line 54, projected-event message selection). Hence a matching HEAD label does not establish that local observations ran the remote's exact source. The archive nevertheless contains the relevant potential mechanism: callModule rejects an already-aborted response wait at archived lines 497-499 but sends at 507 before awaiting at 513; TurnFinalizer pending-context scan and interrupted-result compensation are at archived 66-73. This is source-level consistency with the local mechanism, not proof that those paths generated the remote command history.

Two initial remote inspection commands failed because the nonlogin SSH PATH had no node/rg and the tar uses ./ prefixes. Read-only Python/tarfile commands then obtained the relevant records; a local ad hoc snapshot print used the wrong parent directory and returned ENOENT before the dedicated query verified the correct ask-abort paths. None of those inspection failures is a runtime recovery outcome. Existing remote failures and all local histories remain preserved.

X12-D remains pending with a stronger local full-history recovery counterexample; X07-D remains pending despite successful receipt queries, X06-D remains partial/open, and no Linux/provider/SDK/SEP gate closes. To establish the remote root cause, retain its actual failing canonical projection/native transcript and caller/commit ordering in a scoped diagnostic rerun against its own archived source and delegated environment; event-shape matching and source similarity are insufficient.

X12 remote archived source reproduced locally, without dirty-source mixing (2026-10-18):

The preceding turn was progress: it demonstrated actual Gateway full-history recovery failures and established that the remote archive and current dirty production source differ. This turn removes that source-difference uncertainty for the controlled TCP ask-abort reproduction by running the original remote archive under D. It does not recreate the remote Linux/nsjail command case.

`prepare-cancellation-archive.mjs` fetched `/tmp/pilotdeck-d-current-20261018-full-artifacts/source-snapshot.tgz` through read-only SSH and extracted its 3847 original archive entries to `D/artifacts/remote-cancellation-source/source/`. Archive listing had no links, absolute paths, parent traversals or .git entries; it had no node_modules. The probe links existing local node_modules for dependency resolution, with no install scripts, builds or source modifications. Original archive and provenance.json remain alongside the extraction. Earlier exact text comparison already showed the five inspected relevant archived files equal local HEAD; this run imports the archive rather than applying selected HEAD files to dirty source. All new writes remain under D; the actual production checkout/test/protocol files retain their preexisting changes.

```sh
env -u NODE_OPTIONS node docs/architecture/runtime-review-20261016/D/probes/prepare-cancellation-archive.mjs
```

For the four following commands, set `D_PERMISSION_SOURCE_ROOT` to the absolute extracted source directory above and `D_PERMISSION_RUN=archive-permission-abort-recovery`:

```sh
env -u NODE_OPTIONS D_PERMISSION_CASE='ask abort' D_PERMISSION_STACKS=1 \
  D_PERMISSION_RECOVERY=1 node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/restart-permission-abort-gateway.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-permission-abort-stacks.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-abort-recovery-history.mjs
```

Preparation and all four commands exited 0 under local Darwin Node v22.23.3; the audit queries assert retained business failures, not recovery success. `D/artifacts/archive-permission-abort-recovery/` retains original JSONL, 98 stack observations, stack-receipt-query.json, three history snapshots, same-process recovery observations, fresh-process-recovery.json and recovery-history-query.json. Stack query now asserts every captured production /src/ frame belongs to the selected source root: all 511 production frames point under the D archive, with zero current-checkout frames. Fixture transformation and observer wrappers remain D code; the archived fixture is adapted only in memory as in prior runs.

| Boundary | Archived-source observed result |
|---|---|
| Original ask-abort | one PermissionRuntime decision, one Gateway prompt, one model stream, zero tool effects, one aborted Host terminal |
| First synthetic save | applyToolResultMessages:50 -> archived persistLoopMessage:107/111; validation 64/65, request/rejection 68/69, Host write/receipt 76/78; JSONL sequence 19 |
| Second synthetic save | archived TurnFinalizer.complete:72 -> commitInterruptedToolResults:121 -> persistLoopMessage; validation 70/71, request/rejection 74/75, Host write/receipt 79/81; JSONL sequence 20 |
| Context/confirmation | same context revision 1 for both valid candidates; zero result apply, zero in-run validate rejection, zero CommitLedger.close entry; both SidecarAbortError waits reject before either Host write |
| Completion | both separately queried real receipts precede original Gateway completion 85; first dispose begins 94 after recovery attempt |
| Same-process close/reopen | new run tcp-recovery-run returns agent_invalid_state/Unpaired tool result: host-probe-call and one model_error terminal; no new model stream/tool effect |
| Fresh Node Gateway/new TCP server | PID 82660, sidecar factory called once; only plan_todo/get_metadata before same error; zero model stream/tool effect, no caller throw |
| Stored history | same two original result entry IDs/commit IDs in all three snapshots; full replay and ContextStore construction reject; either one-result omission in memory passes validation/construction |

The two result texts remain Tool execution cancelled. and Model error interrupted tool execution. The fresh-process queries retain both actual receipt matches; that is durability evidence for invalid history. No persisted entries are removed and no altered history is submitted. The archived source exhibits the same cancellation-send/confirmation and finalizer compensation mechanism as the dirty checkout in this controlled scenario. Thus current dirty changes are not necessary for this specific reproduction.

The remaining attribution boundary is explicit: original remote mandatory cases used Linux Node v22.13.0, nsjail/rootfs/delegated cgroup, a bash command with observed counter=1, concurrent sibling B, and their own cancellation/recovery timing. This local archived-source run uses Darwin Node v22.23.3, existing local dependencies, permission-prompt abort and a zero-effect custom counter tool; the TCP sidecar is in-process. It neither recovers the deleted remote native transcript nor demonstrates its exact failing projection, kernel/provider execution, independent sidecar process crash/restart/replay or external-effect outcome. Source-consistent reproduction strengthens the hypothesis but does not prove original remote same root cause. X07-D/X12-D remain pending, X06-D partial/open, all existing confirmed issues retained; goal stays active.

X12 archived-source cancellation after an observed filesystem effect (2026-10-18):

Previous continuation was progress: it reproduced the same mechanism using original remote archived source and excluded dirty-source mixing. This run moves cancellation past an actual local file effect. The D fixture gains opt-in mode `effect abort`: explicit allow rule, custom tool marked non-read-only, one execution increments `effect-counter.txt` beneath that run's D project root, awaits the write, reads it back as 1, and only then calls production Gateway.abortTurn. The tool then waits for its supplied abort signal and throws. This is a new side-effect/timing boundary, not another prompt-abort rerun; archived production source remains unchanged. The custom tool itself initiates abort, unlike the remote bash fixture's external counter poll; no claim of identical scheduling or nsjail provider execution.

Use the same extracted `D_PERMISSION_SOURCE_ROOT` as the preceding section and `D_PERMISSION_RUN=archive-effect-abort-recovery` for all four commands:

```sh
env -u NODE_OPTIONS D_PERMISSION_CASE='effect abort' D_PERMISSION_STACKS=1 \
  D_PERMISSION_RECOVERY=1 node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/restart-permission-abort-gateway.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-permission-abort-stacks.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-abort-recovery-history.mjs
```

All exited 0 on Darwin Node v22.23.3 because the audit retained/asserted the failed recovery. `D/artifacts/archive-effect-abort-recovery/` contains native JSONL, effect-abort/effect-counter.txt, before-close/after-close/fresh-process history snapshots, summary, 95 stack records and both query artifacts. The 515 observed production frames all point under the D archived source. Existing evidence artifacts are preserved.

| Fact | Actual observation |
|---|---|
| Permission/execution | one PermissionRuntime allow decision, zero prompts, one tool execute, one model stream |
| Filesystem effect | actual awaited write/readback value 1 at observation59; stack includes archived ToolRuntime.execute:383, ConcurrentToolScheduler:27, durableToolPort:15 and host capability dispatcher:184 |
| First save | Tool execution cancelled.; validation63, request67/rejection68, Host write75/receipt77; real JSONL19 |
| Compensation save | finalizer -> interrupted-pairs; validation69, request73/rejection74, Host write78/receipt80; real JSONL20 |
| Context/result history | both candidates validate against revision1; zero result apply; raw tool_call16 has no runtimeCommit, raw tool_result absent; duplicate result message receipts both query successfully |
| Original terminal | operation terminal21 outcome cancelled; Host turn aborted; Gateway completion82 after both saves |
| Same-process recovery | new operation terminal30 result_unknown, Host error turn; no new model stream/tool execute; counter still1 |
| Fresh-process recovery | new Node PID84219, factory1, model stream0, tool execute0; operation terminal39 result_unknown, Host error turn; counter still1 |

The query assertions read the actual retained effect file and confirm effect observation precedes first cancelled save. All three full snapshots retain identical duplicate result IDs/commit IDs, reject production replay validation and ContextStore construction with Unpaired tool result: host-probe-call, while either single-result omission in memory permits validation. Stored history is unchanged; no candidate is fed back to Gateway. Same/fresh-process Gateway submissions emit agent_invalid_state and one model_error terminal each, no caller throw. Their operation ledger result_unknown entries coexist with ordinary Host error receipts, reinforcing the previously observed X12 unknown-projection boundary. Neither ledger lifecycle entries nor raw tool facts have runtimeCommit.

Counter1 before cancellation and after both attempts establishes no repeated effect in these observed attempts. It does not establish successful recovery, reconciliation of the original write, or a general at-most-once guarantee: both retries fail before tools/model stream, and the file is a fixture effect without a shared authoritative commit receipt. Real message receipts confirm two durable synthetic results for that call, not a valid execution fact/observation/result contract. This separates actual side-effect count1 from two synthetic model-visible failures and missing raw result fact.

This broadens the local source-consistent counterexample from zero-effect prompt cancellation to cancellation after a real file write. Original remote Linux/nsjail bash command/concurrent B, delegated kernel cleanup, independent sidecar restart/replay and original canonical projection remain unverified; remote same root cause still cannot be asserted. X06-D remains partial/open, X07-D/X12-D pending, existing SDK/SEP/Linux/model gates unchanged. Only D probes/artifacts/docs were written, no production/test/protocol repair or deployment.

X12 independent sidecar OS-process restart at Host commit/response boundary (2026-10-18):

Previous turn made progress by preserving a real file effect across cancellation and failed full-history retries. This continuation exercises a different boundary: separate source-mode Node sidecar process killed after actual Host tool-result-message commit but before its response is delivered. Source is the current dirty review checkout at HEAD44440c9, not the isolated remote archive. All probe/artifact writes remain in D, no build or production/test/protocol modification. Initial guessed source/test paths were absent; the relevant existing tests are tcp-sidecar-transport.spec.ts and runtime/runtime-subprocess.spec.ts, and TCP server is tcpAgentLoopSidecarServer.ts.

Source review found that the named TCP process-restart test (`tcp-sidecar-transport.spec.ts:138-266`) replaces two server objects in one process, with an InMemoryTranscriptWriter and injected successful reconciler. That is useful protocol evidence, but does not alone demonstrate OS process death or disk persistence. New `sidecar-process-restart.mjs` launches two distinct child Node processes per case, attaches exit listeners immediately on spawn, records IPC readiness/execute and actual exit signal/code, and uses production TCP transport/server/default factory, actual Session/JsonlTranscriptWriter/SessionAgentLoopOperationLedger. Deterministic ModelInvokerPort and host ToolPort write one file under D; this is not PermissionRuntime/Gateway/ToolRuntime/native-provider acceptance.

The host TCP wrapper observes the original turn persist_message request and intercepts only its Host response after dispatch has returned the real commit receipt. It retains that response, SIGKILLs sidecar A, waits for exit, starts B on the same TCP port with a different moduleInstanceId, then loses the response and enters production reconnect. Both servers explicitly advertise supported streaming resume/ack/status for this experiment. No second execute is injected. Modes are unresolved (reconciler records/query evidence and returns undefined) and receipt-reconciled (injected deterministic reconciler checks the stored result receipt, validates replay messages and returns a constructed completed resolution). The latter is a supported reconciliation-port exercise, not proof a default business reconciler exists or knows the interrupted loop's intended final answer.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/sidecar-process-restart.mjs
env -u NODE_OPTIONS D_PROCESS_RESTART_RUN=sidecar-process-restart-receipts \
  D_PROCESS_COMMIT_RECEIPTS=1 node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/sidecar-process-restart.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-sidecar-process-restart.mjs
```

All exited0 on Darwin Node v22.23.3. The first run is retained under sidecar-process-restart: the probe's custom capabilities initially omitted runtimeCommitReceipts:1, so compatibility event persistence also saved the assistant tool call with module metadata (sequence11 receipted,12 unreceipted) before result16. Final replay then rejected Duplicate tool call: restart-tool-call in both branches. This is a probe capability omission, not evidence of canonical modern receipt-mode restart failure; original outputs/history remain preserved as legacy-capability observations. Source `agentLoopSidecarClient.ts:413-415,847` confirms the negotiated receipt flag controls that fallback. The corrected run uses a fresh directory, explicitly includes runtimeCommitReceipts:1 and retains a single assistant call/result. No first-run artifact or production source was repaired.

Authoritative corrected evidence is `D/artifacts/sidecar-process-restart-receipts/`: each case result.json, wire/lifecycle/actual commit response, native session.jsonl, effect-counter.txt, child stderr, summary.json and fresh-process-query.json. The third command reopens JSONL in another Node process, reconstructs production ledger, validates replay and queries message/turn commit entry IDs.

| Boundary | unresolved | receipt-reconciled |
|---|---|---|
| Separate child PIDs | A86763 -> SIGKILL; B86766 -> exit0 | A86768 -> SIGKILL; B86774 -> exit0 |
| TCP restart | same port57824, new instance binding | same port57829, new instance binding |
| Host execute wire requests / child factory executions | 1 / A1,B0 | 1 / A1,B0 |
| Model streams / Host ToolPort calls / effect file | 1 / 1 / value1 | 1 / 1 / value1 |
| Reconnect/reconciler calls | 1/1, SIDECAR_INSTANCE_RESTARTED | 1/1, SIDECAR_INSTANCE_RESTARTED |
| Operation durable terminals | result_unknown | result_unknown -> completed |
| Host turn receipt / caller throw | error / none | success / none |
| Fresh-process recovered ledger state | result_unknown | terminal |
| Final raw call/result facts | one each; no runtimeCommit | one each; no runtimeCommit |
| Model-visible result messages / receipt query | one; exact original receipt/entry match | one; exact original receipt/entry match |
| Production replay validation | no error | no error |

This is direct evidence of actual sidecar process death/replacement and receipt-preserving result handling without execute replay in these two attempts. It distinguishes a same-process reconnect from a new process instance and narrows the prior independent-sidecar-process evidence gap. The unresolved branch also strengthens the X12 failure observation: ordinary Host error receipt accompanies durable unknown, although the result message/file are already saved and valid. The reconciled branch establishes the injected host resolution path can finish without re-executing a tool; the complete result was supplied by audit code, not inferred as authoritative from a tool receipt alone.

No shared authoritative runtimeCommit exists for the raw execution facts, no real provider attempt/log trace is queried, permission is bypassed/test-port based, and no Linux/nsjail/delegated cgroup is exercised. The host process stays alive during sidecar death; later query is a fresh read process, not a full Host/Gateway restart/recovery attempt. This is process restart plus no-execute-replay evidence, not stream continuation on a replacement sidecar, general exactly-once semantics, production deployment acceptance or proof of the earlier remote cancellation root cause. X07-D/X12-D remain pending; all other gate statuses unchanged and goal stays active.

SDK engine-valid isolated build and durable reconciliation authority (2026-10-18 continuation):

The preceding handoff only completed syntax/document checks; this continuation adds new execution evidence. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`, branch `standalone_alpha1_clean_1009`. Only D probes/artifacts/docs were written. No production, tests, package exports, shared dist, remote service or protocol was changed.

```sh
env -u NODE_OPTIONS node \
  docs/architecture/runtime-review-20261016/D/probes/sdk-isolated-node22.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-reconciliation-authority.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/host-drain-process.mjs
```

All three exited0 on Darwin Node v22.23.3. Each probe rejects an existing output directory to preserve prior evidence.

SDK evidence (`artifacts/sdk-isolated-node22/result.json`, compiler stdout/stderr and dist): parent PID89090 spawned compiler PID89120 using the same `/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node` executable directly, not the pnpm fallback wrapper. It ran the production SDK tsconfig with only `--outDir D/artifacts/sdk-isolated-node22/dist --listEmittedFiles`. That fresh directory did not exist beforehand; emitted-file paths are asserted to remain beneath it. No prebuild lifecycle ran, so neither shared SDK dist nor root dist was deleted or recreated. Compiler exit0, built main import succeeds, `query` is a function, entity-related exports are empty. `entities.ts` and `execution-entities.ts` source modules are absent; isolated JS outputs are absent and direct imports each produce ERR_MODULE_NOT_FOUND. Package exports still expose only `.` and `./embedded`. This removes the Node24/shared-output limitation from this local compilation evidence while preserving D-ENT-LOAD/SEP-05/06 as confirmed missing APIs. No entity-query behavior can execute through the missing SDK APIs; main query availability is not entity acceptance.

Reconciliation evidence (`artifacts/reconciliation-authority/result.json`): fresh PID89091 reopened the original corrected OS-crash JSONLs and called the real SessionAgentLoopOperationLedger.recover/reconcile plus actual writer.queryCommitEntries. The probe compares original JSONL text before/after query; both histories are unchanged.

| Original history | Tool message receipt query | Turn receipt query | ledger.recover | ledger.reconcile(original unknown) | Actual file |
|---|---|---|---|---|---|
| unresolved | exact stored result entry/receipt found | error | result_unknown | undefined | 1 |
| receipt-reconciled | exact stored result entry/receipt found | success | terminal | completed, same as stored recovery resolution | 1 |

AgentLoop operationId (`process-restart-operation`) differs from each generated tool-message commit operationId. The latter identifies M04's message save; it does not certify completion of all subsequent model/loop work. Source confirms Session runtime creates only the ledger in its transport context (`AgentSessionRuntimeBundle.ts:141-148`); factory passes the optional externally supplied callback (`agentLoopSidecarClient.ts:232-242`). The ledger reconcile method requires the same identity/stream and an already known terminal (`sessionOperationLedger.ts:159-164`), and does not inspect tool receipts or Host turn receipts. Client reconciliation first records unknown, asks ledger, then the injected callback, and persists its complete resolution (`agentLoopSidecarClient.ts:1038-1054`). Resolved-terminal checks validate messages array, session/turn and outcome/result classification (`:1421-1455`); this is a trust boundary for the supplied business resolution, not independent reconstruction of the interrupted answer. The earlier audit callback built the success result itself. Thus the unresolved history's queryable result and error receipt cannot be relabeled completed; the control proves durable reuse of an injected terminal, not a production default reconciler.

SEP-08 independent process close order (`artifacts/host-drain-process/result.json`): actual SessionExecutionProviderHost and SessionExecutionTracking wrap an audit provider whose handle owns a separate Node child, PID89351, with exit listener attached immediately. Provider.dispose intentionally only records its invocation, while handle.stop/dispose terminate and await the owned process. This isolates the generic Host drain obligation; it is not the production nsjail provider implementation.

Observed order: child ready -> provider-dispose -> Host dispose returned -> child writes/reads-back file `effect-after-host-dispose.txt=1` -> explicit handle.dispose -> child exit SIGTERM. At Host return, providerDisposals=1, handleStops=0, handleDisposals=0; Host rejects new create calls, but the existing process remains active and responds to the audit IPC request. Tracking at that boundary contains only create:started/create:confirmed, with no stop/dispose observation. After explicit handle disposal, counts are provider1/stop0/handleDispose1 and tracking gains dispose:started/dispose:confirmed. Child exit is awaited and watchdog cleared; no process is intentionally left running. This supplies a concrete post-shutdown process/file-effect consequence beyond the earlier counter-only probe. It does not assert production nsjail leakage, generic provider misbehavior, Linux kernel cleanup failure or an M04 durable receipt for Tracking's process-local observation.

README gate tables now reflect the existing independent sidecar death/receipt/ledger evidence and the new engine-valid SDK build, instead of retaining stale blanket absence wording. All original failures and open/pending/confirmed issues remain. SEP-08, D-ENT-LOAD/SEP-05/06, X07-D and X12-D do not close; Linux/model/permission/provider acceptance is unchanged and the goal remains active.

X06 independent stdio CLI five-mode permission chain and X07/X12 cancellation history (2026-10-18 continuation):

Previous turn added executable SDK/ledger/Host-process evidence and counts as progress. Current HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`, with preexisting dirty production/tests preserved. The existing D permission probe now has opt-in D_PERMISSION_TRANSPORT=stdio; default remains TCP. Stdio mode uses the production deployment resolver and connection, with D-only TypeScript bootstrap and factory wrapper. The bootstrap allows the normal source-mode tsx loader, selects the wrapper using the supported factory env, then imports the actual sidecar CLI. The wrapper records PID/PPID/Node, execute request and original callModule request/response/rejection without changing returned values, then delegates to production createSidecarExecution. No production/test/protocol modification, build or dependency install occurred.

```sh
env -u NODE_OPTIONS D_PERMISSION_TRANSPORT=stdio \
  D_PERMISSION_RUN=stdio-permission-first D_PERMISSION_CASE=allow \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS D_PERMISSION_TRANSPORT=stdio \
  D_PERMISSION_RUN=stdio-permission-five-modes \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-stdio-permission.mjs
```

All exited0 on Darwin Node v22.23.3. The single allow run is retained as bootstrap validation; the subsequent five-mode run is the authoritative matrix. Each has its own fresh D output, never overwrites an earlier run. Model is deterministic; Host ToolRuntime executes a non-read-only custom tool which writes an actual D file only when authorized. The fixture retains `tcp-deployment-session/run` identity labels, but profile.transport is stdio, and module execution logs originate from a distinct OS PID. No TCP sidecar object/listener is created in this mode.

| Mode | Child PID (Host91288) | execute / execute_batch / decide / final permission count | Final permission | Prompt count | Actual file / tool count | Host turn / operation |
|---|---|---|---|---|---|---|
| allow | 91309 | 1/1/1/1 | allow | 0 | 1/1 | success / completed |
| deny | 91313 | 1/1/1/1 | deny | 0 | 0/0 | success / completed |
| ask allow | 91318 | 1/1/1/1 | allow | 1 | 1/1 | success / completed |
| ask timeout | 91325 | 1/1/1/1 | deny, prompt timed out | 1 | 0/0 | success / completed |
| ask abort | 91388 | 1/1/1/1 | deny, prompt cancelled | 1 | 0/0 | aborted / cancelled |

All children recorded Node22, parent PID91288 and exitCode0. After Gateway cleanup, the parent additionally checked each PID was absent (ESRCH). The production stdio connection owns and awaits child shutdown. For timeout/abort, subsequent Gateway permissionDecide(allow) reports delivered=false. Deny/timeout success is the loop's final answer after observing denied tool result, not execution permission or tool success. The model makes two requests in non-abort cases and one in abort.

Artifacts `D/artifacts/stdio-permission-five-modes/` contain summary, per-mode actual project/session JSONL, result, child lifecycle and module-call JSONL, allowed-case effect files, and fresh-process-query.json. Query PID91946 independently reads actual final histories; it asserts one permission_started/completed each, expected final decision/effect count, one execute/capability batch, child identity/exit, actual receipt matches, ledger state and replay. It compares each original JSONL text before/after queries to confirm no stored-history change.

For four non-abort cases, one tool_result_message exists at sequence21. The original Host response receipt recorded by the sidecar wrapper has the same receiptId as the stored message; queryCommitEntries(generated message commit operationId) returns that exact entry. Replay validation succeeds. Raw call/result facts have null runtimeCommit, and queryCommitEntries(host-probe-call) remains empty. No trace sink was added in this stdio run, so it does not add observation/M16/M04 trace joins or provider attempt/log completeness.

Ask-abort again produces two separately receipted tool_result_message entries at sequence19/20: cancellation result then model-interruption compensation. The child logs the two original persist_message requests, but no receipt response for either save; both durable message receipt queries succeed in the new process. Production replay validation throws `Unpaired tool result: host-probe-call`. Only the raw call fact exists. Actual ledger restores terminal outcome cancelled and Host turn receipt is aborted; those known classifications do not certify canonical history validity. This independently reproduces the stored duplicate-result failure on the production stdio CLI process. This probe records request/response boundaries, not child ContextStore/finalizer stacks, so full dynamic caller attribution remains the earlier TCP evidence and is not newly asserted for stdio or original remote Linux.

The supported stdio composition's one-permission/final-decision and allow/deny/timeout/abort effects now have direct same-turn evidence. X06-D remains partial/open because the actual tool is a local custom file fixture, native deployment is removed rather than validated, and real provider/world/concurrency acceptance remains incomplete. X07-D/X12-D remain pending due duplicate cancellation history, raw fact receipt gap, absent provider trace and full recovery requirements. All prior failures and issue statuses remain; goal active, no production repair or deployment.

X12 independent Gateway/stdio full-history recovery with healthy control (2026-10-18 continuation):

Previous turn's stdio execution/permission/replay evidence counts as progress. This continuation tests actual new-turn submission after independent Gateway startup, using the original stdio histories with a healthy control. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`. Only D was written; no production, tests, protocols, original transcript repair or deployment.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/recover-stdio-history.mjs
# First attempt: exit1 before Gateway recovery, fixture config missing.
env -u NODE_OPTIONS D_STDIO_RECOVERY_RUN=stdio-history-recovery-configured \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/recover-stdio-history.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-stdio-recovery.mjs
```

First attempt is retained in `artifacts/stdio-history-recovery/allow/` with original seeded entries and gateway stderr/stdout. Gateway process94098 exited before sidecar startup because the fresh storage directory had no pilotdeck.yaml: CONFIG_AGENT_MISSING/CONFIG_MODEL_MISSING. It is a probe setup omission, not evidence of a failed production recovery mechanism. Corrected probe copies the original fixture pilotdeck.yaml into a fresh output directory and never overwrites the first attempt. The corrected run and separate query both exited0 on Darwin Node v22.23.3.

`recover-stdio-history.mjs` parent94228 launches a separate Gateway process per case, with immediate exit listener and retained stdout/stderr. Each process uses original source JSONL from `stdio-permission-five-modes` and writes its exact text into newly resolved production project/session storage beneath D, then disposes the seed storage before Gateway starts. No entries are removed, filtered, renamed or rewritten; original canonical session/turn IDs remain. Only filesystem project/pilotHome roots are relocated. Each case uses production createLocalGateway, actual stdio deployment profile/connection/CLI/default factory, D module-call wrapper and deterministic text-only host model. New turn ID is stdio-history-recovery-turn. This is restore from an unmodified copy, not a forced OS Gateway crash or live reconnection.

| Case | New Gateway / new stdio PID | execute / model / tools | New Host result | New operation | Canonical validation |
|---|---|---|---|---|---|
| original allow control | 94240 / 94247 | 1 / 1 / 0 | success | terminal completed | replay + ContextStore constructor pass |
| original ask-abort | 94256 / 94273 | 1 / 0 / 0 | error/model_error, agent_invalid_state | result_unknown, TRANSPORT_INTERRUPTED | replay + constructor reject Unpaired tool result: host-probe-call |

Both stdio children recorded correct parent PID and exitCode0; PID absence was checked after production Gateway disposal. Both Gateway processes exited0 after recording and asserting their expected observations. A probe exit0 means the observation assertions hold, not that the abort recovery succeeded. Normal control proves the relocated native storage/config/new Gateway/stdio route can recover a valid history and execute a model request. Abort failure happens before model/tool execution, and is not explained by the first attempt's missing config or a universally broken restore fixture. Gateway callerError is null in both cases because the failed case emits an error/turn_completed sequence rather than rejecting submit iteration.

Fresh query process94685 (`artifacts/stdio-history-recovery-configured/fresh-process-query.json`) reopens the actual resulting JSONLs, compares source entries and final prefix, reconstructs production ledger, queries exact original tool-message commit IDs plus new turn result receipt, and constructs ContextStore from the full replay projection. Source JSONLs and recovery copies are compared as text before/after querying and remain unchanged. Original allow result entry5039aee0... remains once; original abort entries2a14faf9... andb3d2d0a9... remain at19/20 with their exact receipt/commit IDs, with no additional tool-result messages. The recovery copy appends new-turn facts but its entire original entry prefix is equal to the source. Original file effect counters remain1(control) and0(abort); recovery tools never execute. No general at-most-once claim follows from zero tool execution before startup failure.

The abort history still restores its original operation as cancelled, while the new failed recovery operation is result_unknown with no ledger reconciliation result. Its Host error turn nevertheless has real queryable receipt9b0c9daa...; the control success turn has receipt2ec8c23d.... These are new receipt identities, not repairs or replacements for the original duplicate results. Successful receipt queries establish durable saves, not canonical validity or full recovery. The new process comparison adds actual stdio Gateway recovery consequence and a healthy control; it does not establish child cancellation caller stacks, original remote Linux/nsjail same root cause, real provider/world acceptance, successful unknown recovery or general exactly-once execution. X07-D/X12-D remain pending; all other issues unchanged, goal active.

X12 pre-acceptance effect ambiguity and eight-failure boundary reconciliation (2026-10-18 continuation):

Previous goal turn added a healthy full-history recovery control and an independent stdio failure, so it counts as progress. Current HEAD is still `44440c9fd23eacc73d0826e662f746bd28da5aa1`. New probes write only D. No original tests/assertions, production source, protocol, remote environment or previous histories were modified.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/preaccept-effect-boundary.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-preaccept-effect.mjs
```

Both exited0 on Darwin Node v22.23.3. The first parent PID95797 starts three distinct source-mode child Node processes with production AgentLoopSidecarServer/TcpServer. Its injected execution factory writes an actual D file and reports the effect through IPC, then deliberately throws without constructing an AgentLoop. This is a concrete remote process effect at the factory boundary, not a model/tool/provider-world execution or default-factory acceptance. Production server sends accepted before invoking factory (`agentLoopSidecarServer.ts:261-269,312-317`). The Host uses production TCP connection/client, actual Session, JsonlTranscriptWriter and SessionAgentLoopOperationLedger. A D connection wrapper controls fault timing and never retries execute.

| Mode | Child PID | Actual execute sent | Factory file effect | Host accepted entries | Host operation state/terminals | Caller / Host turn |
|---|---|---|---|---|---|---|
| before-send | 95883 | 0; wrapper throws before underlying send | 0 | 0 | incomplete / none | no throw / error receipt |
| after-send-ack-lost | 95900 | 1; actual TCP send resolves, wrapper waits for child effect then closes/throws | 1 | 0 | incomplete / none | no throw / error receipt |
| accepted-hidden | 95908 | 1; wrapper consumes and suppresses accepted, waits for effect then closes | 1 | 0 | incomplete / none | no throw / error receipt |

The second mode simulates loss of send completion at the AgentLoop connection interface after the real underlying TCP send and effect have occurred. It is not a TCP packet ACK-loss or kernel-network fault experiment; the production TCP send itself resolved. Third mode has a real server-produced accepted response that is intentionally not yielded to the Host client. Each wrapper sees one execute send attempt. All child exits are awaited and exit0 is recorded after explicit SIGTERM handler closes the server; no child is intentionally retained. Artifacts include wire summaries, child lifecycle, original JSONLs, actual effect files, stderr and summary under `artifacts/preaccept-effect-boundary/`.

Fresh read process (`query-preaccept-effect.mjs`, fresh-process-query.json) reopens each original JSONL, checks effect/lifecycle/wire counts and actual turn receipt, reconstructs production ledger and compares original text before/after. All remain incomplete, including recover with changed requestId/moduleInstanceId/connectionGeneration and the same durable operation. This is a read-only recover lookup, not a submitted retry or proof of complete Session restore. queryCommitEntries(operationId) is empty for ledger events, while the distinct `preaccept-turn:result` query returns exactly the error turn entry. All histories remain unchanged. Before-send error is `D execute not sent`, after-send error is the injected completion-loss diagnostic, and accepted-hidden error is `Sidecar connection closed before execute reached a terminal event.` These diagnostics reflect the Host observation boundary; only the child file/lifecycle evidence distinguishes 0 from 1 effect.

Source explains why all three reach ordinary Host error despite different actual effects. Client starts ledger before send, but sets executeStarted only after send returns (`agentLoopSidecarClient.ts:649-651`). It saves streamId and accepted ledger only after receiving accepted (`:797-811`). Outer catch reconciliation requires executeStarted and streamId (`:713`), so both after-send-completion-loss and accepted-hidden skip it. Recovery incomplete/unknown errors also originate before execute at `:612-647`. TurnRunner only rethrows the typed unknown class, and turns ordinary errors into error results (`TurnRunner.ts:584-607`). None of these observations prove the business operation failed without an effect, and no recovery/execute replay was performed by these probes.

The original eight fixture failures must therefore be read separately. Their retained result remains 0 pass/8 Missing expected rejection; this continuation does not rerun or alter those assertions. In the original fixture, `execute send failed` throws while handling Host send(execute), not while sending accepted. That earlier table wording is corrected above. Original synthetic send and acceptance-lost cases contain no real sidecar execution, so they cannot determine remote effects by themselves.

| Original mode | Why typed rejection is absent in the current implementation | Durable/runtime evidence and remaining limit |
|---|---|---|
| recovered incomplete | Client throws ordinary recovery error before execute; TurnRunner projects Host error | Actual ledger-only Session-resume incomplete case already retained with execute0; full-history admission is a separate gate. New preaccept histories prove incomplete can include actual remote effect |
| recovered unknown | Client requires external reconciler; absent resolution throws ordinary recovery error before execute | Actual ledger-only unknown unresolved and resolved controls retained; full-history same-turn/new-turn admission still not successful recovery evidence |
| recovery unavailable | Injected recover throws ordinary error; no execute, so no accepted-stream reconciliation | Original observation proves injected recover failure reaches Host error. Availability failure is an injected boundary, not an actual production storage outage |
| execute send failed | Ordinary send error occurs before executeStarted is set | New before-send vs after-send-completion-loss production TCP/JSONL cases have same incomplete/error classification but actual effects0 vs1. Original stub does not choose between them |
| acceptance lost | No Host streamId, so catch skips accepted-stream reconciliation | New production server/child writes file1 while accepted is hidden; incomplete/error is durable. No assumption that unseen acceptance means no execution |
| reconciliation failed | Accepted-stream inner catch preserves original ordinary transport error, swallowing query failure as outward diagnostic | Existing actual JSONL ledger + injected reconcile failure remains unknown with Host error receipt. Actual reconciliation outage not simulated by OS failure |
| unknown write failed | Persistence error occurs before typed unknown constructor; catch retry also fails, ordinary error projects Host result | Actual JSONL pre-append injected unknown writes rejected twice; operation incomplete, Host error receipt. No disk/power-loss durability claim |
| terminal write failed | Reconciler supplies complete resolution, known terminal append fails before completion publication; ordinary error propagated after failed catch reconciliation | Actual JSONL keeps unknown; differing retry unknown rejected by real ledger. Stub's repeated calls are not proof of durable overwrite; Host error receipt remains |

An explicit accepted unknown-event control still produces AGENT_LOOP_RESULT_UNKNOWN with no Host turn receipt in the retained actual JSONL probe; accepted EOF, restart and preaccept faults do not all follow that route. The uniform original rejection expectation is not a substitute for defined stage-specific uncertainty semantics, and the newly measured effect1 cases prevent interpreting ordinary error as zero business effect. Owner must define preaccept identity/status recovery, preserve unknown/incomplete and original diagnostics, and demonstrate no unsafe replay. X12-D remains pending, X07-D pending; no real provider/world/Linux/model/SDK/SEP gate changes or production repairs, goal active.

D-WORLD-01 native execution-world drain versus admission (2026-10-18 continuation):

Previous turn added a real preaccept process-effect contrast and eight-mode explanation, so it counts as progress. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`. Only D probes/artifacts/docs written. Focused `git diff HEAD --` for ExecutionWorldBundle.ts, SubprocessPort.ts, NsjailProvider.ts and NsjailSessionPorts.ts returned no difference; this new counterexample uses source equal to HEAD in those files, independent of other preexisting dirty source/tests.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/world-close-admission.mjs
# First attempt exit1 before worker readiness: audit directory assertion rejected output root.
env -u NODE_OPTIONS D_WORLD_CLOSE_RUN=world-close-admission-corrected \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/world-close-admission.mjs
env -u NODE_OPTIONS node \
  docs/architecture/runtime-review-20261016/D/probes/query-world-close.mjs
```

The first attempt's output directory `artifacts/world-close-admission/` is retained; it contains cleanup release marker but no successful evidence result. The worker's audit path check erroneously required a child of the output root even though the request passed that root. Parent reported Foreground ended before ready and stopped before close/admission assertions. Corrected check requires the exact D output root, and the corrected run uses a fresh directory, preserving the first failure. No production fix or test change was made. Corrected probe and separate query exited0 on Darwin Node v22.23.3.

Production contract is explicit: ExecutionWorldBundle.dispose promises "Stop new execution work and drain every project-owned provider" (`ExecutionWorldBundle.ts:72-73`). Global entity/lifecycle contract requires stop_accepting -> draining -> disposed and rejecting new commands during draining (`module-entity-contract.zh.md:211,299-302`). Native factory track118-132 records active calls but has no closing state; dispose225-237 terminates detached handles, disposes owned providers and waits snapshots of active/exit promises. Generic factory100-109 coalesces owned-provider disposal but spreads original Port methods. Existing execution-world bundle tests cover owned-provider disposal/coalescing/failure and sandbox profiles, not retained subprocess/fs access during or after disposal.

Corrected probe PID98284 creates the unmodified production native Node world with sandboxMode=danger-full-access and task state only in D. It injects no subprocess/fs/provider implementation and no executionSignal. A real direct-executable child PID98294 writes its PID, watches a D release file and prints READY. Parent starts world.dispose and confirms the promise is still pending, then submits another real child PID98295 through the same world; that child writes file1 and exits0 while the original foreground is still waiting. Parent then releases the first child, awaits its exit and world.dispose, and submits PID98296 through the retained world. It also writes file1/exits0. Finally the retained world.fs.writeText creates another D file1 after dispose returned. No external output root is used by these commands.

| Observed order | Actual result |
|---|---|
| foreground ready -> dispose called | foreground alive behind file barrier; disposal pending |
| submit new command during drain | new process exits0, during-drain.effect.txt=1; disposal still pending |
| release/await foreground -> await disposal | foreground effect1/exit0; dispose returns after old work completes |
| submit new command after disposal | after-dispose.effect.txt=1, exit0 |
| direct fs write after disposal | after-dispose-fs.txt=1, created result |

All three subprocess results have timedOut=false, no nonzero exit and no exit signal. Each real PID was confirmed absent (ESRCH) after awaiting its production result. Cleanup releases the barrier even on failure and awaits foreground/dispose; no active child remains. Separate query PID98655 reads result/file/PID evidence, verifies recorded call/await order and process absence, and preserves the original result text. The order is probe control-flow evidence, not a production trace/receipt. Artifacts are in `D/artifacts/world-close-admission-corrected/{result.json,fresh-process-query.json,...effect/PID files}`.

This is a confirmed native-world lifecycle admission defect D-WORLD-01: waiting for old work succeeds in this case, while stop-accepting during draining and after disposal fails for the measured subprocess/fs ports. It does not establish behavior of every world port, a particular Gateway dispatch after shutdown, cancellation of foreground work, or a real nsjail/resource leak. It is independent of SEP-08: the actual Node world factory itself is under test, not the earlier audit provider whose provider.dispose did no cleanup.

Nsjail source has a distinct owner path: assertActive rejects when stopped or provider disposed (200-203), stop sets stopped/aborts controller, kills cgroup and disposes world/egress (267-276), pending creation after provider disposal closes world before rejecting (259-263), provider.dispose waits pending then handle.dispose (404-414). Default native-world fields exposed through session ports are additionally fenced (`NsjailSessionPorts.ts:13-27`, provider227-258). That source explains why the native result cannot be generalized to nsjail. It is not new live Linux evidence and does not close ENV-01/SEP-07 or SEP-08. Owners must demonstrate actual draining admission/late-create/provider cleanup in applicable compositions; existing Linux failures/model gaps, SDK entities gap, X06 partial and X07/X12 pending remain. Goal active.

X06/X07 product builtin write_file through independent stdio (2026-10-18 continuation):

The preceding checkpoint-only turn was no progress. This continuation adds actual product builtin/world filesystem evidence rather than repeating the custom counter-tool run. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`, branch `standalone_alpha1_clean_1009`. All edits and new runtime artifacts are within D; no production/test/protocol change, shared build, remote write, commit or subagent.

`gateway-permission-observation.mjs` now has opt-in `D_PERMISSION_BUILTIN_WRITE=1` for stdio. The fixture is adapted in memory: its extra custom tool is removed, and the deterministic model calls the existing builtin `write_file` with a fresh relative `builtin-effect.txt` and content `D builtin write effect\n`. A D-only ToolRegistry.register observer wraps the actual tool's execute and delegates its original implementation. It records registration stacks, input/result, Host PID and call identity; it does not supply an alternate write implementation. The path assertion requires the exact case directory under D. A WeakSet avoids wrapping the same tool again when copied into session registries. Captured model requests are the actual CanonicalModelRequests entering the Host model stream.

Observed registration stacks identify `createBuiltinRegistry:146 -> ProjectExecutionWorldBundle.createTools:76 -> stage:67 -> ProjectRuntimeResourcesBundle.stage:273`. Source passes `executionWorld.fs` at ProjectExecutionWorldBundle:77, and the production builtin calls that fs.writeText at writeFile:170 with resolved workspaceRoot. No execution-world factory, filesystem port or session provider is injected. The fixture config supplies no sandbox override, so production resolves default danger-full-access; this is the actual native Node project world, not nsjail or a kernel-isolation acceptance case. The sidecar still runs the production stdio CLI/default factory in a distinct OS process via the existing D bootstrap/log wrapper. The model remains deterministic.

```sh
env -u NODE_OPTIONS D_PERMISSION_TRANSPORT=stdio D_PERMISSION_BUILTIN_WRITE=1 \
  D_PERMISSION_CASE=allow D_PERMISSION_RUN=stdio-builtin-write-first \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS D_PERMISSION_TRANSPORT=stdio D_PERMISSION_BUILTIN_WRITE=1 \
  D_PERMISSION_TRACE=1 D_PERMISSION_RUN=stdio-builtin-write-five-modes \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS D_STDIO_QUERY_RUN=stdio-builtin-write-five-modes \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/query-stdio-permission.mjs
env -u NODE_OPTIONS D_STDIO_QUERY_RUN=stdio-builtin-write-five-modes \
  D_STDIO_QUERY_NAME=fact-model-join-query \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/query-stdio-permission.mjs
```

All exited0 on Darwin Node v22.23.3. Initial allow-only smoke PID1199 is retained separately under `artifacts/stdio-builtin-write-first/`. The five-case Host PID1462 owns sidecar children1480/1515/1526/1542/1546; all record exit0 and ESRCH after disposal. Fresh readers PID1820 and2472 query the five-case artifacts; the latter adds exact raw-fact/model-result equality and ordering assertions, rechecks child absence and writes a separate artifact without replacing the first query. Original JSONL text remains unchanged by both reads.

| Mode | decide / final permission | execute / execute_batch requests | Actual builtin execute / file effect | Model requests | Stored result sequences / next model |
|---|---|---|---|---|---|
| allow | 1 / allow | 1 / 1 | 1 / exact 23-byte file | 2 | raw fact21, message23, next request26 |
| deny | 1 / deny | 1 / 1 | 0 / absent | 2 | raw fact19, message21, next request24 |
| ask allow | 1 / allow | 1 / 1 | 1 / exact 23-byte file | 2 | raw fact21, message23, next request26 |
| ask timeout | 1 / deny | 1 / 1 | 0 / absent | 2 | raw fact19, message21, next request24 |
| ask abort | 1 / deny | 1 / 1 | 0 / absent | 1 | no raw result; synthetic messages19/20; no next request |

Each case records exactly one permission_started and one permission_completed. Ask cases have one real Gateway prompt; timeout and abort late allow replies have delivered=false. The observe-only original execute wrapper runs only for allow/ask-allow and returns builtin data.type=create, resolved filePath, originalFile=null and metadata.bytesWritten=23. Deny/timeout loop turns finish success after receiving an error tool result; this is not tool execution success. Ask-abort turn is aborted with cancelled operation.

For four non-abort cases, the new independent query asserts the raw `tool_result.result` equals the saved message's tool_result.raw, which equals the actual second model request's matching tool_result.raw. Ordering is raw fact < result message < next model_request. Each saved message has one exact sidecar-received receipt, one context.commit-linked trace record and one operation.applied record with actor M16.tool-projection; the receipt's entryId is returned by the actual writer query. Replay validation passes. This closes the prior *custom-tool-only* evidence limitation for this measured stdio/native-fs path; it does not close X07's shared authoritative execution-fact identity requirement.

Raw call/result facts still lack runtimeCommit, queryCommitEntries(host-probe-call) remains empty, and explicit trace operationId/logicalCallId correlations for host-probe-call remain0. Non-abort traces have108 records each; abort68. All remain incomplete with provider_attempt_missing and provider_log_reference_missing. The observer's in-memory toolCallId and value equality are diagnostic joins, not a new durable operation receipt or an authoritative common execution record.

Ask-abort again has two distinct committed synthetic result entries19/20 and separate operation/receipt IDs, neither receipt observed as received by the child; both have zero context commit links/M16 applies. Production replay validator reports `Unpaired tool result: host-probe-call`. No builtin execute or file write occurs in this prompt-abort case. This independently demonstrates that the invalid-history counterexample also affects a product builtin, without proving child caller stacks or remote Linux same-root-cause attribution. Receipt success cannot close it.

Artifacts: `artifacts/stdio-builtin-write-five-modes/{summary.json,fresh-process-query.json,fact-model-join-query.json,traces/,...case directories}`. X06 remains partial/open for other applicable native/provider/session-world/concurrency boundaries and the unsupported native deployment distinction. X07/X12 remain pending for shared fact identity, valid cancellation history and complete recovery/provider evidence. Linux acceptance, SDK gaps, SEP-08, D-WORLD-01 and original eight failures are unchanged. Goal active.

X12 product builtin/world effect across actual sidecar process death (2026-10-18 continuation):

The preceding turn added builtin/stdIO fact-message-model joins and counts as progress. This continuation extends the actual Gateway builtin path to an OS-killed TCP sidecar, replacing the custom tool-port limitation of the earlier process-restart probe. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`. Writes remain D-only; production/test/protocol and unrelated dirty files are untouched. No remote write, shared build, subagent, commit or deployment.

New D helper `builtin-restart-transport.mjs` reuses `sidecar-process-restart.mjs --child` solely to start independent production TCP server/default-factory processes with runtimeCommitReceipts=1. `gateway-permission-observation.mjs` opt-in builtin restart mode removes the fixture's in-process server and supplies the supported agentLoopFactory option. Full production Gateway/session/PermissionRuntime/ToolRuntime/registry/builtin/native project-world fs still execute the tool. The model remains deterministic and uses the same fresh D target/content. This is a real Node filesystem effect, not a mocked tool result, nsjail or real-provider acceptance.

Fault injection intercepts Host send of the actual tool-result persist_message response only after a real receipt is present. It captures but never sends that response, SIGKILLs A, awaits exit, launches B at the same TCP port, closes the original connection and throws. Reconnect delegates the production TCP connection. Reconciliation hook only records its actual unknown input and returns undefined; it supplies no completed terminal or success inference. Child exit listeners are registered immediately on spawn; a bounded watchdog and finally cleanup cover all children. The parent writes lifecycle/wire evidence after cleanup, and a separate query checks both PIDs absent.

```sh
env -u NODE_OPTIONS D_PERMISSION_TRANSPORT=tcp D_PERMISSION_BUILTIN_WRITE=1 \
  D_PERMISSION_BUILTIN_RESTART=1 D_PERMISSION_CASE=allow D_PERMISSION_TRACE=1 \
  D_PERMISSION_RUN=builtin-write-process-restart \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-builtin-restart.mjs
```

Both exited0 on Darwin Node v22.23.3. Host3968, actual A3980 SIGKILL, B3984 exit0 at original port60446. Independent query4551 opens original history, actual production writer/ledger/replay/trace APIs and compares original JSONL text after queries. It confirms:

| Boundary | Direct observation |
|---|---|
| dispatch and permission | Host execute sends1, A execute1, B execute0, capability execute_batch1, decide1, final permission1 |
| actual builtin execution | original product write_file execute1, bytesWritten23, exact D file content `D builtin write effect\n`, recorded product registry/world assembly stack |
| fault and recovery | one actual SIGKILL, one same-port replacement, reconnect1, unknown callback1 with SIDECAR_INSTANCE_RESTARTED; callback returns undefined |
| persisted tool result | one raw success fact and one result message with equal raw payload; one assistant tool call; original receiptId and entryId query match |
| context confirmation | Host operation.committed for receipt1; context.commit-linked0; M16 operation.applied0; only initial model request1 |
| final classification | original ledger recover=result_unknown; actual ledger.reconcile=undefined; Host turn result=error with its own queryable receipt |
| history and cleanup | production replay validation succeeds; all children ESRCH; original JSONL unchanged by fresh query |

This is a concrete contrast with prompt-abort's duplicate-result invalid history: here save succeeded once and durable replay is valid, while the sidecar dies before receiving the result receipt and therefore provides no live Context application confirmation. No next model step occurs. A queryable tool receipt and valid replay still do not establish whole-turn completion, business reconciliation or successful recovery. One builtin call/file result and no B execute prove no duplicate tool execution in this measured attempt, not a general at-most-once guarantee under Host restart or another retry.

Raw tool facts still have runtimeCommit=null and direct toolCallId receipt query is empty. Host-only configured trace has29 records and reports incomplete: unsupported_producer, canonical_snapshot_missing, provider_log_reference_missing. This injected external factory was not given an end-to-end trace producer/sink; the trace's Host commit observation is useful local evidence, not complete sidecar/provider trace acceptance. No trace reason is silently upgraded. The initial summary's generic builtin method string still says stdio because it predated the restart-specific label; authoritative row.transport=tcp plus lifecycle/wire/helper evidence establish the actual transport. Source now labels future restart summaries explicitly; the retained summary was not overwritten.

Artifacts `artifacts/builtin-write-process-restart/{summary.json,fresh-process-query.json,allow/{result.json,process-restart.json,...}}`. This removes the custom-tool/world-effect limitation for this local TCP restart case. No successful full-history resubmission/Host restart, real model, Linux/nsjail, shared raw-fact receipt or default business reconciliation has been shown. X06 partial/open, X07/X12 pending; Linux/SDK/SEP-08/D-WORLD-01 and original eight failures retain their statuses. Goal active.

X12 new-turn admission from valid unknown builtin history (2026-10-18 continuation):

Previous turn produced actual builtin/world sidecar-kill evidence and counts as progress. This continuation tests a distinct remaining boundary: independent Gateway startup with the complete valid history whose old operation is result_unknown. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`. Only D written; no production/test/protocol/remote changes, deployment, commit or subagent. No existing artifact was overwritten.

`recover-stdio-history.mjs` adds opt-in source-run/case/builtin switches. It copies the exact original `builtin-write-process-restart/allow` JSONL and fixture config into a fresh D project storage, preserving all events/receipts/old unknown/error records. The new Gateway runs in a different OS process with a new production stdio CLI child/default factory. It uses product builtin tools without extra custom tools. A D ToolRuntime.execute observer delegates the original method and records every tool call. The deterministic model captures its actual request then responds with plain text; it does not request a tool. The new turn uses its own run/operation ID. This is full-history restore from a relocated copy, not forced Gateway death, same-directory process crash or retry of the original operation. The actual file is intentionally not copied; its stored original absolute path and original content remain available under D.

```sh
env -u NODE_OPTIONS D_STDIO_RECOVERY_SOURCE=builtin-write-process-restart \
  D_STDIO_RECOVERY_BUILTIN=1 D_STDIO_RECOVERY_CASE=allow \
  D_STDIO_RECOVERY_RUN=builtin-unknown-history-new-turn \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/recover-stdio-history.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-builtin-unknown-recovery.mjs
```

Both exit0 on Darwin Node v22.23.3. Parent5152 starts Gateway5167; its independent stdio child5171 exits0 and both are ESRCH at fresh-reader5513 verification. Each spawn registers exit/error listeners immediately. Original history text is unchanged; copied original entry prefix and original result entry/receipt are exact. Fresh query uses production storage.restore, writer.queryCommitEntries, SessionAgentLoopOperationLedger and ContextStore, then confirms source/copy JSONL text unchanged by reads.

| Boundary | Observed result |
|---|---|
| old operation tcp-deployment-run | remains result_unknown / SIDECAR_INSTANCE_RESTARTED; actual ledger.reconcile returns undefined |
| new operation stdio-history-recovery-turn | one execute to fresh stdio child; ledger terminal/completed, Host success with new queryable turn receipt |
| restored model input | model stream1; exactly one old write_file result; its raw content exactly equals the original durable result message |
| tool execution | ToolRuntime calls0, capability execute_batch requests0, no new tool_result_message; original result ID/receipt preserved |
| filesystem | original absolute target still exact23-byte content; new project has no builtin-effect.txt |
| history | production ContextStore construction/replay valid; original events retained unchanged |

Production source explains the operation distinction: ledger.recover looks up the submitted operationId and checks sameDurableOperation (`sessionOperationLedger.ts:41-49,308-314`); sidecar client reconciles only that recovered current operation before execute (`agentLoopSidecarClient.ts:612-650`). A newly identified turn has no recovered record and proceeds to start/execute. No production rule requiring a global session-wide unknown-operation fence was established here, so this is recorded as a measured admission/reconciliation boundary under existing X12-D, not a new defect inferred solely from the existence of an old unknown.

This adds successful independent Gateway/full-history *new-turn* continuation evidence, in contrast with duplicate-result histories that fail ContextStore before model. It also confirms the old committed tool result can become visible after a later restore despite zero sidecar result applications before the original crash. It does not complete or reconcile the old operation, establish same-operation retry safety, promise arbitrary-model no-repeat behavior or prove durable Context application before the original receipt response was lost. The new deterministic model deliberately asks for no tools, so zero new effects is scoped to this attempt. Relocated cwd means this is not a workspace recovery acceptance test; original result absolute paths are retained rather than rewritten.

Artifacts `artifacts/builtin-unknown-history-new-turn/{summary.json,fresh-process-query.json,allow/{before.entries.json,after.entries.json,result.json,stdio-*}}`. Prior statements of no successful full-history continuation are now narrowed: this valid unknown-history/new-turn path succeeds; original unknown-operation reconciliation and prompt-abort invalid-history paths remain unresolved/failing. X06 partial/open, X07/X12 pending; Linux acceptance, SDK gaps, SEP-08/D-WORLD-01, real model/provider and original eight failures unchanged. Goal active.

Session-bound native world / permission versus filesystem policy (2026-10-18 continuation):

Previous turn added independent Gateway admission from valid unknown builtin history and counts as progress. This continuation covers the session-provider composition branch, not another project-world-only repeat. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`. Only D probes/docs/artifacts written; no production/test/protocol edits, shared build, remote writes, commit, deployment or subagent.

Source branch is explicit: ProjectSessionRuntimeBundle.compose acquires session execution lease and selects handle.world at225-226, creates session-owned builtin tools at243-245, and supplies handle.hostWorkspaceRoot to SessionAgentConfigBundle at404-406. ProjectExecutionWorldBundle.createTools passes that world's fs to createBuiltinRegistry. The production repository has an nsjail SessionExecutionProvider implementation, not a NodeSessionExecutionProvider. The D helper `session-world-provider.mjs` therefore supplies an explicitly named audit provider through the supported sessionExecutionProvider option, using the actual production createNodeExecutionWorldBundle with workspaceRoot bound to trusted binding.storage.workspace and either workspace-write or read-only. No native filesystem implementation is replaced: a D fs.writeText observer delegates the original world method and records actual success/error.

Audit provider creates all requested D-only storage roots, returns hostWorkspaceRoot/guestCwd/world and idempotent handle disposal, and drains its handles on provider.dispose. Its readiness response is an audit response, not a kernel/provider readiness test. Its network policy is recorded from binding but is not tested/enforced as a kernel network isolation claim here. No prepareSubprocess is supplied, and no subprocess/MCP/LSP operation is exercised. Deterministic model calls product write_file through independent production stdio CLI/default factory; Gateway, provider Host/tracking, SessionExecutionLease, session tool composition, ToolRuntime, PermissionRuntime and fs policy are production implementations.

```sh
env -u NODE_OPTIONS D_PERMISSION_TRANSPORT=stdio D_PERMISSION_BUILTIN_WRITE=1 \
  D_PERMISSION_SESSION_WORLD_MODE=workspace-write D_PERMISSION_CASE=allow \
  D_PERMISSION_TRACE=1 D_PERMISSION_RUN=session-world-write-allow \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS D_PERMISSION_TRANSPORT=stdio D_PERMISSION_BUILTIN_WRITE=1 \
  D_PERMISSION_SESSION_WORLD_MODE=read-only D_PERMISSION_CASE=allow \
  D_PERMISSION_TRACE=1 D_PERMISSION_RUN=session-world-readonly-allow \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-session-world.mjs
```

All exit0 on Darwin Node v22.23.3. Workspace-write Host6681/stdio6707; read-only Host6924/stdio6986. Fresh reader7274 queries original JSONLs/receipts/trace and actual effect paths, reconstructs ledger/ContextStore and confirms original history text unchanged by reads. Both stdio children record exit0 and ESRCH after Gateway disposal.

| Boundary | workspace-write | read-only |
|---|---|---|
| permission decision / final outcome | decide1 / allow1 | decide1 / allow1 |
| product builtin execute entries | 1 | 1; original execute throws fs policy error |
| actual session fs.writeText attempt | 1, action created | 1, rejected permission_denied / read-only sandbox policy |
| file effect | exact23-byte file in trusted session workspace | target absent |
| project-root target | absent | absent |
| raw fact / saved result / actual next-model raw | same success result with session absolute path | same permission_denied error result with policy diagnostic |
| M04 result message / sidecar receipt / M16 apply | one / exact receipt received / one | one / exact receipt received / one |
| model requests / loop outcome / replay | 2 / completed-success / valid | 2 / completed-success / valid |
| Gateway teardown | handle dispose1 before provider dispose1 | handle dispose1 before provider dispose1 |

The readonly case deliberately distinguishes permission allow, entering builtin execute, attempted fs write, actual mutation and overall loop completion. Allow does not bypass the selected world's readonly mutation policy. Successful loop completion follows model consumption of an error result, not a successful write. The observe-only builtin execute count is an entry count, so it is1 even though the filesystem effect is0. The session fs write path/options.workspaceRoot both equal the trusted binding workspace; the project-world target remains absent. This is direct composition evidence beyond separately testing a fake tool or fs policy.

Live Gateway executionEntitiesQuery was called before local.dispose: both cases expose exactly create started/confirmed for matching session/generation1/providerId and one lifecycle operationId, with durability=memory and completeness=process_local. Those captured records do not include disposal, since disposal occurs later. They are not tool execution facts or durable receipts; their operationId differs from the tool-result commit operation. D provider lifecycle logs after cleanup separately confirm one handle dispose before one provider dispose. That normal SessionExecutionLease release succeeds; it does not disprove SEP-08's direct Host disposal of active handles, where no lease release was invoked. Audit provider global cleanup is explicitly implemented, so it must not be used as evidence that generic Host itself drains active handles.

Each result receipt has one context.commit-linked and one M16.tool-projection operation.applied record. Raw result facts remain runtimeCommit=null and queryCommitEntries(host-probe-call) empty. Full traces remain incomplete for provider_attempt_missing/provider_log_reference_missing; entity lifecycle visibility does not close that gap. This is not live Linux/nsjail, kernel containment, network-isolation, model-provider or SDK entities acceptance. No after-dispose port access is tested, so D-WORLD-01 is unchanged.

Artifacts `artifacts/session-world-write-allow/` and `artifacts/session-world-readonly-allow/`, each with summary, case result, real session workspace and fresh-process-query.json. X06 has additional one-decision/session-bound-fs evidence for this audit composition; remaining applicable provider, concurrency and native deployment contract differences stay partial/open. X07/X12 remain pending; existing Linux/SDK/SEP-08/D-WORLD-01/original-eight statuses preserved. Goal active.

SEP-08 pending create / direct Host close versus Lease release (2026-10-18 continuation):

Previous turn added actual session-world fs composition evidence and counts as progress. This continuation adds the distinct late-create/closing boundary with an actual process and explicit Lease control. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`; only D probes/docs/artifacts written. No production/test/protocol edit, remote write, shared build, deployment, commit or subagent.

Source: Host.createSession asserts active only on entry; after provider promise resolves it registers the owner and returns a wrapped handle without rechecking disposed (`SessionExecutionProviderHost.ts:34-48`). Host.dispose sets disposed, waits its pending-create snapshot and invokes provider.dispose, but does not await an external SessionExecutionLease release or iterate active handles (`:68-77`). Lease.acquire instead checks released after create resolves and awaits handle disposal before rejecting session_closed (`SessionExecutionLease.ts:24-29`); Lease.release awaits pending and closingDisposal (`:41-56`). These are separate completion barriers.

New `host-pending-process.mjs` uses production Host/Tracking/Lease and a D audit provider. Its createSession starts an independent Node IPC worker, waits READY then blocks behind an explicit parent-controlled promise before returning the handle. Worker only writes the D effect file on an explicit IPC message. Handle.dispose sends SIGTERM and awaits actual exit. Provider.dispose deliberately only records invocation, isolating generic Host obligations rather than simulating nsjail's own global cleanup. No execution-world or ToolRuntime behavior is inferred from this audit provider's empty world field.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/host-pending-process.mjs
env -u NODE_OPTIONS D_HOST_PENDING_RUN=host-pending-process-return-snapshot \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/host-pending-process.mjs
node docs/architecture/runtime-review-20261016/D/probes/query-host-pending.mjs
```

All exit0 on Darwin Node v22.23.3. First run Host8715/direct8725/lease8726 retained in `artifacts/host-pending-process/`. Its atHostClose field was sampled after both Host disposal and optional Lease release, so that field alone is not evidence of Host-return cleanup completion. Actual first-run event order exposed this distinction; source was extended to capture atHostReturn inside the Host promise continuation. Corrected run uses fresh `artifacts/host-pending-process-return-snapshot/`, Host8969/direct8979/lease8980. First run/result not overwritten. Independent reader verifies the corrected event order, tracking phases, actual effect and final PID absence; summary text unchanged by the read.

Both cases wait provider-create-blocked before calling Host.dispose. A setImmediate checkpoint confirms Host.dispose is pending and provider.dispose has not run, and new Host creates are already rejected. The gate is then released. Exit/error listeners are attached immediately at spawn and finally releases the gate, terminates/awaits workers and disposes the raw handle; both workers finally exit SIGTERM and are ESRCH.

| Boundary | direct Host | Lease.release before Host.dispose |
|---|---|---|
| pending create admission after closing begins | caller gets resolved handle before Host returns | Lease ultimately rejects acquire with session_closed |
| Host return counts | provider.dispose1; handle.dispose0/stop0 | provider.dispose1; handle.dispose started1/stop0 |
| tracking at actual Host return | create started/confirmed only | create started/confirmed + dispose started; no dispose confirmed yet |
| worker exit at Host return | not observed; later explicit IPC effect succeeds | not observed; SIGTERM cleanup is in progress |
| actual post-close effect | file1 written after Host returned, before explicit handle cleanup | no effect requested/file absent |
| completion owner | explicit returned handle.dispose finally terminates worker | awaited Lease.release/acquire cleanup observes exit, dispose confirmed, session_closed |

The lease control is not proof that Host disposal itself waits process exit: corrected event order is handle-dispose -> Host-dispose-returned -> worker exit -> caller acquire rejection. The recorded child exitCode/signalCode at Host return are null; that only means exit has not been observed, not that a SIGTERM-targeted process remains capable of useful execution. The first fresh query used a childAlive label for this observation; source now calls it childExitNotObserved, retaining the original query artifact. Direct-case file1 is the stronger actual execution evidence. No timing-based alive claim is needed for the control.

Direct late handle delivery and post-close effect extend existing SEP-08; no duplicate issue ID is opened. Host waits pending creation, but that wait is not an active-handle cleanup barrier. Lease's late-result rejection/cleanup succeeds when awaited, consistent with prior normal Gateway release evidence. The normal Gateway may order its lease cleanup before provider shutdown; this probe does not demonstrate a full Gateway late-create leak or a production nsjail leak. Nsjail has its own provider disposed/assertActive/late-create cleanup path and remains a separate Linux gate. Tracking remains memory/process_local, not a durable receipt. Explicit manual cleanup adds dispose started/confirmed in both final histories.

Artifacts include per-case result/event/tracking snapshots, effect file (direct only), stderr and summary, plus `host-pending-process-return-snapshot/fresh-process-query.json`. SEP-08 stays confirmed with pending/late-create and barrier evidence; no production fix or gate closure. Linux/SDK/X06/X07/X12/D-WORLD-01/original-eight statuses unchanged. Goal active.

Full Gateway shutdown while session provider create is pending (2026-10-18 continuation):

Previous turn added direct Host/Lease pending-create process evidence and counts as progress. This continuation measures full application shutdown composition. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`; all new files/edits remain within D. No production/test/protocol edits, shared build, remote writes, commit, deployment or subagent. Selected `GatewayRuntimeRefreshBundle.ts`, `ProjectMemoryMaintenanceController.ts`, `LocalGatewayLifecycleBundle.ts`, `ProjectRuntimeRegistry.ts` have no diff versus HEAD; InProcessGateway/createLocalGateway retain preexisting dirty changes.

`gateway-pending-provider-close.mjs` copies the existing fixture config into fresh D storage and constructs production createLocalGateway with supported audit SessionExecutionProvider from the previous turn. The provider creates an actual native workspace-write world and handle, then holds its createSession return behind an explicit promise barrier. submitTurn is already in progress when local.dispose is called. A setImmediate checkpoint verifies dispose and submit are pending, modelRequests0. After releasing the barrier, the probe awaits submit and local.dispose and reads the original project-session transcript. No tool or child process is supplied by this audit provider.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/gateway-pending-provider-close.mjs
# exit1: default Node unhandled rejection, Project runtime registry is disposed.
env -u NODE_OPTIONS D_GATEWAY_PENDING_RUN=gateway-pending-provider-close-observed \
  D_OBSERVE_REJECTIONS=1 node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/gateway-pending-provider-close.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-gateway-pending-close.mjs
```

First process10397 exited1 before writing final result.json. Its original `artifacts/gateway-pending-provider-close/` retains config/run registry/native status history; no sidecar lifecycle exists. Terminal tool output records actual stack, not a reconstructed stderr file. No matching process or sidecar remained in the subsequent ps check. Second run10566 uses a fresh directory and a D-only unhandledRejection observer: it records the actual error/stack and prevents Node's default process termination so cleanup ordering can be inspected. That observed run's exit0 is not evidence of failure-free production shutdown. Independent query11413 verifies both original histories and corrected result without mutation, checks10566 ESRCH and confirms no sidecar launch.

| Boundary | Actual observation |
|---|---|
| pending checkpoint | local.dispose not complete; submit not complete; provider create has actual handle/world held before return; model0 |
| session resource closure | after barrier release, handle-dispose1 before provider-dispose1; fs writes0 |
| application disposal | local.dispose returns with no direct rejection, while submit still pending |
| submitted turn | later emits agent_status/error gateway_submit_failed, message Session router shut down during session creation; no caller throw |
| model/loop/sidecar | model0; no sidecar lifecycle/log; no agent_loop_operation_started/turn_result/tool result |
| native transcript | exactly one agent_status_message/gateway_submit_failed; no runtimeCommit; result receipt query empty |
| after-turn callback | one unhandled rejection Project runtime registry is disposed; actual stack traverses registry.assertActive -> memoryMaintenance.schedule -> runtimeRefresh.afterTurnCompleted -> createLocalGateway callback -> InProcessGateway.submitTurn |

Production SessionRouter tracks pending publication and drains it at shutdown (`SessionRouter.ts:90,120-126,421-445`); after a late creation it checks isShutdown, disposes the handle and rejects publication (`:180-184`). LocalGatewayLifecycleBundle drains router/session/project before execution provider (`:43-75`), and SessionExecutionLease release supplies handle cleanup. This measured application path successfully contains the late session handle, unlike the direct Host-only case with no lease release. Audit provider also implements global cleanup; no production nsjail process-leak or general Gateway cleanup guarantee is inferred. No sidecar/process workload was started here.

The asynchronous failure is an existing cross-group E-04 boundary, not a newly assigned D defect: E/issues.md E-04 already documents unhandled rejected async afterTurnCompleted callbacks. This run adds a real default callback trigger during shutdown, without injecting a failing maintenance callback. InProcessGateway invokes afterTurnCompleted without awaiting/catching at1788; default callback calls async GatewayRuntimeRefreshBundle.afterTurnCompleted, which unconditionally schedules memory maintenance at131; schedule resolves the now-disposed registry at ProjectMemoryMaintenanceController:51. Actual error occurs even though no model ran. Local.dispose returning before submit finalization allows this callback to execute after registry shutdown. The observed async rejection does not by itself prove workspace admission leaked; the synchronous E-04 variant has that separate consequence.

Artifacts `artifacts/gateway-pending-provider-close-observed/{result.json,fresh-process-query.json,...native storage}`. Full application pending handle cleanup has local positive evidence, while failure-free close is contradicted by the retained exit1 and observed unhandled rejection. Reference E-04 for joint lifecycle/final-callback verification; only D documents changed. SEP-08 direct Host/pending counterexamples, D-WORLD-01, Linux/SDK/X06/X07/X12/original-eight statuses remain. Goal active.

X07 actual native file effect versus failed filesystem completion (2026-10-18 continuation):

Previous turn added full Gateway pending-provider shutdown and default callback failure evidence and counts as progress. This continuation adds a distinct tool/provider outcome boundary. HEAD remains `44440c9fd23eacc73d0826e662f746bd28da5aa1`. All new probes/docs/artifacts within D; no production/test/protocol edits, shared build, remote write, deployment, commit or subagent.

The existing audit session provider now has an optional writeFault switch. Before-write throws a fixed Error before calling the original world.fs.writeText. After-write delegates the real native workspace-write fs first, records its created result, reads the actual file back, then throws the same Error instead of delivering the completion value to product write_file. No fabricated successful tool output is returned. Both use supported SessionExecutionProvider injection, actual native Node world, production Gateway/session tools/ToolRuntime/PermissionRuntime and independent production stdio CLI/default factory. This is injected interface completion failure, not a real disk, power-loss, nsjail or filesystem outage experiment. The deterministic model consumes the error then stops without retry.

```sh
env -u NODE_OPTIONS D_PERMISSION_TRANSPORT=stdio D_PERMISSION_BUILTIN_WRITE=1 \
  D_PERMISSION_SESSION_WORLD_MODE=workspace-write D_PERMISSION_SESSION_WRITE_FAULT=before-write \
  D_PERMISSION_CASE=allow D_PERMISSION_TRACE=1 D_PERMISSION_RUN=session-write-failure-before \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS D_PERMISSION_TRANSPORT=stdio D_PERMISSION_BUILTIN_WRITE=1 \
  D_PERMISSION_SESSION_WORLD_MODE=workspace-write D_PERMISSION_SESSION_WRITE_FAULT=after-write \
  D_PERMISSION_CASE=allow D_PERMISSION_TRACE=1 D_PERMISSION_RUN=session-write-failure-after \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-write-failure-effects.mjs
```

All exit0 on Darwin Node v22.23.3. Before Host12085/stdio12107; after Host12138/stdio12177. Fresh reader12693 uses original JSONLs, production writer/ledger/ContextStore/trace and actual effect paths; it compares raw result, saved message and next actual model request, checks exact receipt and M16 actor, and verifies JSONL text unchanged by reads. Both sidecar children record exit0/ESRCH, and both audit handles/providers dispose once.

| Boundary | before-write failure | after-write completion failure |
|---|---|---|
| permission / builtin entry / fs attempt | allow1 / 1 / 1 | allow1 / 1 / 1 |
| native fs invoked | no | yes, original method returns action=created |
| actual file | absent | exact23-byte content, read back before injected rejection |
| normalized tool result | error/tool_execution_failed | error/tool_execution_failed |
| error message/content/recovery metadata | fixed injected diagnostic | exactly equal to before-write case |
| raw result / message / model | equal; model requests2 | equal; model requests2 |
| message receipt / M16 apply / replay | one exact received/queryable receipt / 1 / valid | one exact received/queryable receipt / 1 / valid |
| loop ledger / Host turn | completed / success | completed / success |

Production ToolRuntime retains executedResult only after awaiting tool.execute (`ToolRuntime.ts:385-394`). Errors during later post-execution lifecycle/audit can return that known success with a diagnostic (`:431-435`), but these two faults happen before tool.execute resolves, so normal catch uses normalizeToolError and builds an ordinary error result (`:437-447`). Product write_file awaits fs.writeText before markEditCommitted/write snapshot/notifier completion (`writeFile.ts:170-180`); therefore the after-write injection leaves a real file but no successfully returned builtin output. This is distinct from post-return diagnostic preservation and from sidecar result-receipt response loss.

Neither measured tool result contains successful file data or an authoritative executionOutcome marker; their error/content/recovery metadata are exactly equal while actual effects differ. Raw tool facts still have runtimeCommit=null and direct toolCallId receipt query is empty. The result message's valid receipt proves storage of the reported error, not absence of file mutation. Full traces remain incomplete for provider_attempt_missing/provider_log_reference_missing. A completed loop means the model handled the tool error and stopped; it is not itself a statement that the write had no effect, so no separate incorrect-terminal defect is inferred solely from completed/success.

This extends existing X07-D's execution-fact/shared-receipt evidence gap with a concrete real-effect contrast at the fs provider boundary. M14/provider/M16 owners need to define and verify how potentially applied mutations and their operation identity are represented/reconciled after completion failure. A generic tool_execution_failed must not be used as proof of zero effect. No automatic retry, duplicate write, downstream destructive outcome, original-operation recovery, actual Linux/nsjail/storage outage or real-model behavior is demonstrated. Keep those claims separate and do not silently change shared protocol from this read-only audit.

Artifacts `artifacts/session-write-failure-before/` and `artifacts/session-write-failure-after/`, each with original session storage, provider write attempt/result/readback, model requests, child module log and fresh-process-query.json. Existing X07-D stays pending; X06 partial/open, X12 pending, Linux/SDK/SEP-08/D-WORLD-01/original-eight and cross-group E-04 statuses preserved. Goal active.

X07/X12 actual Host SIGKILL after native write/readback, before tool completion (2026-10-18 continuation):

Previous checkpoint turn only restated state and counts as no progress. Current branch/HEAD revalidated as standalone_alpha1_clean_1009 / 44440c9fd23eacc73d0826e662f746bd28da5aa1; preexisting dirty files preserved. This turn adds concrete process-crash evidence. Latest user scope is D-only audit IPC barrier and real post-write Host kill result; no production/test/public protocol changes, remote writes, subagents, deployment or commit. No same-root Gateway recovery was started this turn.

The existing D audit SessionExecutionProvider now accepts an optional afterWrite callback. It delegates actual native world.fs.writeText, records the created result and reads back the exact file before calling the callback. The opt-in D_PERMISSION_HOST_CRASH_BARRIER requires workspace-write/no writeFault and an actual IPC channel. The callback sends the write/provider/permission/builtin/model snapshot to its supervisor and waits forever, preventing builtin completion. Existing normal/before-write/after-write modes remain available without the callback. The supervisor uses the existing full Gateway/product builtin/independent production stdio fixture, receives the post-write signal, independently reads the file, records the live Host and child, and SIGKILLs the Host. It awaits its actual child exit and polls the orphan sidecar PID with bounded cleanup fallback. No successful tool result or reconciliation is injected.

```sh
node --check docs/architecture/runtime-review-20261016/D/probes/host-crash-after-write.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/host-crash-after-write.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-host-crash.mjs
```

Darwin Node v22.23.3. Supervisor14964 / Gateway Host14977 / stdio14984. Host exit is actual code=null, signal=SIGKILL; kill-to-exit observations are 19:36:27.871Z to19:36:27.883Z on2026-10-17 UTC. Sidecar was alive before Host kill and absent by19:36:32.467Z; its own lifecycle records exitCode0. No cleanup signal was needed. Module log shows cancellation at the existing turn deadline around19:36:32.017Z; do not claim immediate pipe-EOF drain or attribute exit solely to EOF. Host and child both ESRCH in independent reader15867. Normal provider/handle disposal does not run before SIGKILL; that is forced-process death, not an additional graceful SEP-08 defect.

| Boundary | Observed original state after Host crash |
|---|---|
| actual product path | Gateway/session lease/actual builtin write_file/native Node fs; deterministic model, independent production stdio CLI/default factory |
| permission/builtin/native write | allow1 / entry1 / original native write1, action=created, exact23-byte readback |
| external file after crash | D builtin write effect plus newline, independently read back unchanged |
| model requests before crash | 1; no tool completion returned to builtin |
| original JSONL | 19 entries; started1/accepted1/assistant_message1/tool_call1/permission pair1/file_snapshot_recorded1 |
| execution result/visible result/terminal | raw tool_result0; tool_result_message0; agent_loop_operation_terminal0; turn_result0 |
| durable assistant receipt | c0967539-0059-43ee-a45a-c3b7489b5aa5, entry4d7a1ada-5e1a-4528-8a50-19c49f634af0 sequence15; received by child and queryable |
| result/turn receipt queries | direct toolCallId and turnId:result queries empty; no result entries exist |
| operation ledger | tcp-deployment-run remains incomplete; not a recorded result_unknown or completed terminal |
| production replay | warning Skipping durable message for incomplete turn tcp-deployment-run.; no projected tool call; ContextStore and completed projection validation pass |
| raw assistant-only validation | completed projection rejects Context contains unpaired tool calls, proving the persisted call exists but differs from replay output |
| sidecar after Host death | execute_batch request1, no response; two synthetic result persist attempts, both rejected SidecarAbortError, neither stored |

The two attempted synthetic diagnostics are Tool execution cancelled and Model error interrupted tool execution. This differs from the earlier live-Host cancellation duplicate-result case: here the Host is dead, both attempted saves are rejected and original JSONL has zero results. It does not close that earlier failure. The observer's captured actual model request count is1; no later model received successful file data or error completion before Host death.

Fresh query first process15642 exited1 because the probe expected replay to expose the pending call and completed validation to reject. Production AgentTranscriptProjections.ts:161-179 explicitly skips durable messages without completedTurnIds, so that expectation was wrong. The failure is retained as query-first-failure.json; no fabricated stderr log. Corrected reader15867 checks the raw persisted call separately from production replay, original transcript text unchanged, ledger/receipts and PIDs, then writes fresh-process-query.json and exact before-recovery snapshots. The actual crash was not rerun or overwritten. Receipt presence for the assistant call does not force replay inclusion and does not establish result or effect reconciliation.

Trace has41 records and remains incomplete: both producer_end records missing plus provider_attempt_missing/provider_log_reference_missing. The killed producer cannot flush a normal end; neither a trace sink nor a successful Context constructor proves complete business history. Actual write/readback plus SIGKILL is process-crash evidence, not fsync, power-loss, disk durability, production nsjail, real-model, same-operation retry or general at-most-once acceptance.

Artifacts: `artifacts/host-crash-after-native-write/{supervisor.json,barrier.json,host.stdout.log,host.stderr.log,query-first-failure.json,fresh-process-query.json,before-recovery.entries.json,before-recovery.transcript.jsonl}`; original Host storage/module log/lifecycle/file/traces retained under `artifacts/host-crash-after-native-write-host/`. Existing X07-D/X12-D stay pending. Real Linux acceptance FAIL (62 PASS/2 FAIL/3 NOT_RUN/1 N/A), SDK missing entities source/export, SEP-08/D-WORLD-01, all eight Missing expected rejection cases and other open/pending/confirmed findings remain unchanged. Goal active.

Final focused verification: node --check passed for supervisor, query, session provider and adapted Gateway probe. Whitespace scan of those four probes plus four D documents found no trailing whitespace. Final ps query found no supervisor/Host/sidecar/reader PIDs14964/14977/14984/15642/15867. Git status outside the untracked audit tree matches the initial preexisting dirty-file inventory. Both exec sessions completed; no live probe left running. The full D objective remains unachieved and active.

X12 same-root Gateway new turn after actual post-write Host SIGKILL (2026-10-18 continuation):

Previous turn produced actual Host kill/history evidence and counts as progress. Current HEAD revalidated 44440c9fd23eacc73d0826e662f746bd28da5aa1. This continuation measures the previously untested same-root application recovery entrypoint. Writes stay within D; no production/test/protocol edit, remote write, deployment, commit or subagent. Preexisting dirty inventory retained.

New `probes/recover-host-crash.mjs` first requires that the actual original transcript still exactly equals the retained before-recovery snapshot and that the actual effect file contains23 bytes. It then creates production createLocalGateway in a fresh Node process using the original projectRoot/pilotHome/sessionId, original native storage and original sessionExecutionStorageRoot. The D audit SessionExecutionProvider creates an actual native world for the same workspace without fault/barrier. Production stdio CLI/default factory runs in a new child; only its audit module/lifecycle logs use the new output directory, preserving the killed sidecar logs. Delegating ToolRuntime/PermissionRuntime observers record any calls, and the deterministic model captures the real CanonicalModelRequest then emits plain text with no tool calls. The submitted runId is a distinct new turn, not the crashed operation.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/recover-host-crash.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/recover-host-crash.mjs --query
```

Gateway18018 / stdio18033 / independent reader18278 on Darwin Node v22.23.3; both commands exit0. Reader reopens actual original storage/ledger, verifies prefix and final entries, exact receipts/effect/model history, and asserts all old/new Gateway/sidecar PIDs absent. Original live JSONL is now append-only extended by the new turn; the pre-crash nineteen-entry prefix and separate snapshots remain unchanged. Do not rerun the old pre-recovery query against this appended history expecting zero turns globally.

| Boundary | Actual same-root observation |
|---|---|
| project/session/world | original projectRoot, pilotHome, sessionId and exact original workspace path |
| old transcript prefix | all19 original entries and receipt IDs unchanged, no filtering/repair |
| old operation tcp-deployment-run | remains incomplete; no old turn_result or result receipt created |
| old assistant receipt | still queryable despite omission from conversation projection |
| model's actual request | one stream request, includes old user input Use the host probe and new request; no old tool_call or tool_result |
| new operation host-crash-same-root-new-turn | terminal/completed; Host turn success and exact turn receipt queryable |
| new permission / ToolRuntime / execute_batch | 0 / 0 / 0 |
| audit provider filesystem writes | 0; actual file remains exact original23 bytes |
| all tool result facts/messages | 0 before and after new turn |
| final replay | ContextStore constructs, retains warning Skipping durable message for incomplete turn tcp-deployment-run |
| shutdown | new child exit0/ESRCH, normal handle/provider disposal; no live process remains |

Source agrees with measured behavior: conversationProjection adds completedTurnIds only for turn_result at AgentTranscriptProjections.ts:100-105, and omits durable assistant/result messages from incomplete turns at161-179. ProjectSessionFactory.ts:141 calls resumeAgentSession; resume reads/replays storage at70-72, initializes Session from projected state/events and supplies original restoredEntries at98-101. Thus a persisted assistant receipt can remain queryable while its call is absent from the actual next model request. Ledger reconstructs the old incomplete operation independently; successful new turn does not settle it. This is stronger evidence than a ContextStore-only query, while preserving the difference between projection validity and old execution reconciliation.

No automatic duplicate effect occurred in this no-tool-model run. That is not general at-most-once evidence: the model was explicitly deterministic and emitted no tools, no old-operation retry was submitted, and no business reconciler inferred native effect from the retained file/snapshot. Old effect without model-visible call/result is an existing X07/X12 reconciliation gap, not an independently asserted global-session-fence defect. Same-operation recovery, real model, Linux/nsjail crash recovery and typed unknown propagation remain unverified or contradicted by existing cases. No new production contract or automatic repair is introduced.

Artifacts `artifacts/host-crash-same-root-recovery/{before.transcript.jsonl,after.entries.json,result.json,stdio-module-calls.jsonl,stdio-lifecycle.json,fresh-process-query.json}` plus appended original session storage. Earlier crash supervisor/barrier/failed query and exact before-recovery snapshots remain. Two irrelevant source lookup attempts encountered absent guessed paths before locating src/session/resume/resumeAgentSession.ts with rg --files; these did not execute probes or alter evidence. Existing Linux FAIL, SDK source/export gap, SEP-08/D-WORLD-01, X06 partial/open, X07-D/X12-D pending, original eight Missing expected rejection and all other findings remain. Goal active.

Final focused checks: recover-host-crash.mjs syntax passes; new probe and four D documents have no trailing whitespace. ps found no18018/18033/18278. Result provider lifecycle records generation2 on the original workspace, handle-dispose before provider-dispose and writes empty. Exec session35897 is terminal exit0, and independent query also exit0. No process or pending tool session remains from this turn. Completion audit still fails the unchanged SDK/SEP/Linux/X gates; no complete/blocked transition is warranted.

X12 actual original Gateway runId retry after Host crash (2026-10-18 continuation):

Previous same-root new-turn evidence counts as progress. HEAD remains44440c9fd23eacc73d0826e662f746bd28da5aa1. This continuation measures the original Gateway request identity, not another new-turn restore. All edits/artifacts stay within D; no production/test/protocol edit, shared build, remote write, commit, deployment or subagent. Selected RunRegistry.ts, AgentTranscriptProjections.ts and ProjectModelRuntimeBundle.ts have no diff versus HEAD; InProcessGateway/createLocalGateway retain preexisting changes.

Current native run registry already records the dead Host14977's run tcp-deployment-run as interrupted, revision7/lastSeq5, no result. Startup recovery from the preceding Gateway run fenced the orphan; session ledger independently remains incomplete. New D probe `retry-host-crash-run.mjs` saves exact current transcript/registry before constructing a new Gateway with same projectRoot/pilotHome/session world root. It parses the original requestMaterial from the actual registry and adds original runId, then uses production runGet/runEvents/runReattach, submits the exact request, submits one controlled changed-message conflict, and disposes. Delegating permission/tool observers and separate factory/request counters detect new execution. New child logs would be written only within its fresh D directory if started.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/retry-host-crash-run.mjs
# first attempt exits1 before submit; retained separately
env -u NODE_OPTIONS D_HOST_RETRY_RUN=host-crash-original-run-retry-observed \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/retry-host-crash-run.mjs
env -u NODE_OPTIONS D_HOST_RETRY_RUN=host-crash-original-run-retry-observed \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/retry-host-crash-run.mjs --query
```

First process20251 exited1 because the audit model factory threw during createLocalGateway's eager project staging: ProjectModelRuntimeBundle.stage:55 -> ProjectRuntimeResourcesBundle.stage:215 -> ProjectRuntimeRegistry.resolve -> createLocalGateway:791. Model construction is not a stream/complete request. No submit began; before snapshots and first-failure.json retained under host-crash-original-run-retry. Corrected probe uses fresh host-crash-original-run-retry-observed directory and records factory1 separately from actual requests0. No fake model response or reconciliation is injected; unexpected stream/complete calls would throw after incrementing their own counters.

Corrected Gateway20293 exit0; fresh reader20350 exit0 on Darwin Node v22.23.3. Reader uses production FileRunRegistry and SessionAgentLoopOperationLedger against originals, exact snapshots and original assistant receipt; no modification or repair. The failed/observed runs are distinct artifacts, not overwritten.

| Boundary | Actual observation |
|---|---|
| runGet / runReattach before and after | equal interrupted record, lastSeq5, no result |
| exact original request | iterator returns5 exact stored events: turn_started, input_accepted, model_request_started, model_selection_changed, tool_call_started |
| exact retry terminal/error | 0; normal iterator end, no caller throw |
| changed request, same runId | one error/conflict, recoverable=true, no caller throw |
| model construction vs invocation | factory1; stream/complete0 |
| session provider | probe/provider-dispose only; bindings0/writes0 |
| permission / ToolRuntime / sidecar | 0 / 0 / never started, no lifecycle file |
| native registry and transcript | byte-for-byte unchanged versus before snapshots |
| session ledger and original turn | incomplete; no original turn_result; tool_result/tool_result_message remain0 |
| old assistant receipt/effect | exact receipt remains queryable; original23-byte file unchanged |

Production FileRunRegistry initializes accepted/running records whose owner PID is absent as interrupted (RunRegistry.ts:159-181). accept compares canonical requestMaterial and returns duplicate for any existing same request at211-219; changed request throws conflict. InProcessGateway:891-903 then replays registry events and returns immediately, before Session creation or sidecar execution. runGet/runReattach expose registry state separately at2468-2497. Thus exact runId retry here does not reach SessionDomainValidation duplicate_turn_start or M17 operation ledger/reconciliation. Earlier direct Session same-turn rejection evidence remains a different entrypoint. This also explains why events replay can end at tool_call_started while runGet says interrupted: startup changes record state, not event history or session ledger. Do not mistake that partial event replay for completed tool execution or a business terminal. No new public-protocol requirement is invented from the missing stream terminal alone.

The current native Gateway identity fence prevents reexecution for this exact request. It does not settle the original applied file mutation, create a result receipt, establish direct M17 same-operation recovery, or generalize to changed runId/other transports/providers. Preserve X07-D/X12-D pending, original eight Missing expected rejection, cancellation failures and all Linux FAIL/SDK/SEP findings. Existing goal remains active.

Artifacts `artifacts/host-crash-original-run-retry/{before.transcript.jsonl,before.registry.json,first-failure.json}` and `artifacts/host-crash-original-run-retry-observed/{before.transcript.jsonl,before.registry.json,result.json,fresh-process-query.json}`. Actual crashed Host storage and earlier recovery artifacts retained. Initial guessed FileRunRegistry location was absent; rg --files located src/gateway/run/RunRegistry.ts before inspection. No remote probe or other execution was launched.

Final focused verification: retry probe node --check passed, whitespace scan of probe/four D documents found no trailing whitespace, ps found no20251/20293/20350. All commands are terminal and no sidecar was started by the retry. Git status retains the same preexisting dirty production/test inventory. Full completion remains contradicted by existing gates, so goal stays active; this turn is progress from new original-request replay evidence.

X12 direct M17 incomplete-operation recovery from actual Host-crash ledger (2026-10-18 continuation):

Previous original Gateway runId retry counts as progress. This continuation separates M17 from Gateway registry and Session turn admission: the prior Gateway retry returns before either layer, so it cannot establish direct operation behavior. HEAD remains44440c9fd23eacc73d0826e662f746bd28da5aa1. Only D probes/artifacts/docs changed; no production/test/public protocol changes, remote writes, build, commit, deployment or subagents.

New `direct-crash-operation-retry.mjs` opens the actual original native transcript containing the post-write SIGKILL history and subsequent new turn, constructs the production SessionAgentLoopOperationLedger from those entries and uses a delegating observer for its methods. It creates the public createAgentLoopSidecarRuntimeFactory/runner directly with the original runId/operationId/sessionId/turnId and empty current messages, excluding Gateway/Session wrappers. It spawns a fresh production TCP AgentLoopSidecarServer in an independent Node child using the retained default-factory helper with agentLoopPlugins2/runtimeCommitReceipts1; any execute reaching that factory would emit an IPC execute record. Model/tools are audit counting ports because no execute should be sent, not an actual builtin/tool-retry experiment. The original file is independently read; no new execution result or reconciliation is supplied.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/direct-crash-operation-retry.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-direct-crash-retry.mjs
```

Runner21873, TCP sidecar21883, reader22148; both commands exit0 on Darwin Node v22.23.3. Sidecar is gracefully SIGTERM-requested after runner refusal, records actual code0 and ESRCH; Host and child exited before reader verification. Watchdog fallback was not used.

| Boundary | Actual observation |
|---|---|
| wire | hello/capabilities requests only; both real server handshake responses delivered |
| ledger | one recover invocation; no start/accept/terminal/resultUnknown/reconcile writes |
| durable identity | original run/operation/session/turn IDs, new requestId and actual fresh module binding |
| actual recover | incomplete despite changed request/binding, matching sameDurableOperation semantics |
| direct runner outcome | throws Error, code=null, message A recovered sidecar operation is incomplete and cannot be safely re-executed. |
| execute/model/tools | 0 / 0 / 0; child factory never invoked |
| original transcript | exact unchanged text, independently equal to previous retry's before snapshot |
| old external file | exact23 bytes unchanged; original assistant receipt query succeeds, no tool result or original turn result |

Production agentLoopSidecarClient.ts:612 queries recover after capability handshake. At646-648 an incomplete recovery throws ordinary Error before start/execute at649-651; catch at703-742 does not upgrade it to typed unknown because executeStarted=false/no streamId. Direct runner therefore exposes that ordinary error. sameDurableOperation in sessionOperationLedger.ts:308-314 intentionally ignores request/binding while matching business operation fields; real reader verifies the fresh attempt resolves to original incomplete state. No execute is resent.

This directly corroborates original D-sidecar-unknown-failures.spec.ts recovered incomplete mode with actual durable crash entries and independent server, replacing neither its original fixture nor its failed assertion. Original test expects AGENT_LOOP_RESULT_UNKNOWN to escape full Session submission; earlier evidence shows TurnRunner turns ordinary errors into error turn receipts. This run stops at public runner to distinguish those layers: it proves refusal before execute and actual untyped exception, not a full Session same-turn retry, Host terminal receipt or old effect reconciliation. All eight Missing expected rejection outcomes remain0/8; other seven explanations/failure artifacts retained. No production code or assertion changed.

Artifacts `artifacts/direct-crash-operation-retry/{result.json,child.stdout.log,child.stderr.log,fresh-process-query.json}`. Wire contains actual handshake facts and delegating ledger call identity/result. Original actual Host crash/recovery/retry evidence retained. Initial probe-file searches included absent guessed paths; those read failures were followed by rg --files, with no probe execution or source edits until actual APIs were inspected. X07-D/X12-D pending, X06 partial/open, Linux FAIL/SDK/SEP/D-WORLD-01 and all other findings remain. Goal active.

Final focused checks: both new probe files pass node --check; whitespace scan of both probes/four D documents is empty; ps finds no21873/21883/22148. Exec session32027 completed exit0 and independent reader is terminal exit0. No ongoing process or tool session remains. This turn adds real direct-operation evidence and counts as progress; full completion remains unproven, with confirmed counterexamples and pending gates preserved.

X12 direct recovered-unknown operation: default versus production-ledger query (2026-10-18 continuation):

Previous actual incomplete runner evidence counts as progress. HEAD remains44440c9fd23eacc73d0826e662f746bd28da5aa1. This turn uses the distinct actual builtin/sidecar SIGKILL history with a persisted successful tool result but unknown full-loop outcome. No production/test/public protocol changes, remote writes, shared build, deployment, commit or subagents; only D updated.

Extended existing direct-crash-operation-retry.mjs with D_DIRECT_RECOVERY_CASE (default incomplete preserved). unknown-default and unknown-ledger-query read original builtin-write-process-restart/allow/result.json and actual native JSONL, reconstruct production SessionAgentLoopOperationLedger, and start separate production TCP server/default-factory children with valid plugin/receipt capabilities. Original run/operation/session/turn IDs are reused with new request/binding; current runner messages are empty and no Gateway/Session wrapper is involved. Query variant's explicit reconcileResultUnknown only delegates ledger.reconcile and records its actual result; no terminal or success is supplied. Delegating observers retain ledger calls and actual wire. Both save original text snapshots and independent original effect readback.

```sh
env -u NODE_OPTIONS D_DIRECT_RECOVERY_CASE=unknown-default node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/direct-crash-operation-retry.mjs
env -u NODE_OPTIONS D_DIRECT_RECOVERY_CASE=unknown-ledger-query node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/direct-crash-operation-retry.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-direct-unknown-retry.mjs
```

Darwin Node v22.23.3; default runner22890/child22909; query runner22939/child22960; independent reader23121. All commands exit0, actual runner refusal is captured rather than escaping probe. Both child exits code0 after explicit SIGTERM teardown, ESRCH confirmed. No execute IPC record, model/tool invocation or yielded AgentEvent in either case.

| Boundary | unknown-default | unknown-ledger-query |
|---|---|---|
| ledger calls from runner path | recover | recover, reconcile |
| actual restored state | result_unknown, SIDECAR_INSTANCE_RESTARTED | identical original unknown |
| recovery query | no callback configured | actual production ledger.reconcile returns undefined |
| sent methods | hello, capabilities | hello, capabilities |
| direct thrown error | Error/code=null, A recovered sidecar operation has an unknown terminal and cannot be safely re-executed. | identical |
| execute/model/tool/events | 0/0/0/0 | 0/0/0/0 |
| original history/file | unchanged, exact23 bytes | unchanged, exact23 bytes |

Independent reader reopens original JSONL with actual writer/ledger, checks new request/binding recover still finds original unknown, exact old unknown input is passed to query, and confirms sole operation terminal remains result_unknown. Original raw successful result/message remains one, exact receipt6a8e5b4b-c783-4305-9eb0-f43dd92c6c44 still queryable, old Host turn remains error. Neither tool receipt nor Host error turn resolves full-loop unknown. This strengthens prior standalone ledger query by observing the actual public runner callback branch after independent real TCP handshake.

Production client625-632 asks only configured reconcileResultUnknown for a recovered unknown; absence/undefined resolution throws ordinary Error before execute, and catch does not synthesize typed unknown because executeStarted=false/no current stream. Querying production ledger155-161 cannot derive a known loop terminal from a tool-result receipt: it returns stored known resolution only. In this history original identities match the supplied recovered unknown; undefined is due to the terminal still being unknown, not simply the new connection binding. No completed outcome was injected and no ledger writes occurred.

This corroborates original recovered unknown failure mode with actual persisted builtin effect/restart history. It demonstrates no automatic execute retry but leaves typed AGENT_LOOP_RESULT_UNKNOWN propagation and business reconciliation unmet. Direct runner is not a complete Session same-turn retry or new Host terminal test; original eight Missing expected rejection stay0/8, previous propagation/reconciliation-write failures retained. Other X07-D/X12-D, X06, Linux FAIL, SDK/SEP/D-WORLD-01 statuses unchanged. Goal active.

Artifacts `artifacts/direct-builtin-unknown-default/` and `artifacts/direct-builtin-unknown-ledger-query/`, each result/wire/ledger/lifecycle, before.transcript.jsonl, child stdout/stderr and fresh-process-query.json. Prior incomplete mode artifacts remain unchanged; it was not rerun. Original crash histories/files unchanged. All three commands terminal, no active exec session required.

Final focused checks: both edited/new probes pass node --check; trailing-whitespace scan of probes and four D documents empty; ps finds no22890/22909/22939/22960/23121. Exec sessions15962/9468 completed exit0, independent reader terminal exit0. Full completion audit remains unproven across preserved Linux/SDK/SEP/X gates; no complete/blocked transition. This turn is progress from actual recovered-unknown default/query branch evidence.

X06 session-bound execution world five-mode permission composition (2026-10-18 continuation):

Previous direct unknown recovery evidence counts as progress. HEAD revalidated44440c9fd23eacc73d0826e662f746bd28da5aa1. This turn closes a distinct local coverage gap: prior five-mode actual builtin evidence used project world, while audit SessionExecutionProvider/native session world had allow-only writable/read-only evidence. Current production resolver only supports stdio/tcp and explicitly rejects native AgentLoop transport; the native execution-world fs is a different concept. Existing native-loop unsupported finding is retained, not claimed as a new discovery or silently bypassed using a custom factory. No production/test/public protocol edits, remote writes, commits, builds, deployments or subagents. D-only writes.

The D Gateway probe's sessionWorldMode guard no longer restricts all cases to allow. Existing fault/crash guards remain; no production behavior changes. Five default cases now use existing audit provider supplying createNodeExecutionWorldBundle(workspace-write), formal session lease/tools composition, product write_file, production PermissionRuntime/Gateway interaction, independent production stdio CLI/default factory and deterministic captured-request model. Fresh D case roots prevent prior effects from leaking between modes. Query-stdio-permission.mjs now resolves the actual provider binding workspace when present, checks real fs attempts/results, project target absence and handle-before-provider disposal; its project-world/default modes remain supported and original artifacts unchanged.

```sh
env -u NODE_OPTIONS D_PERMISSION_TRANSPORT=stdio D_PERMISSION_BUILTIN_WRITE=1 \
  D_PERMISSION_SESSION_WORLD_MODE=workspace-write D_PERMISSION_TRACE=1 \
  D_PERMISSION_RUN=session-world-permission-five-modes node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/gateway-permission-observation.mjs
env -u NODE_OPTIONS D_STDIO_QUERY_RUN=session-world-permission-five-modes \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/query-stdio-permission.mjs
```

Host24090; allow child24103, deny24171, ask-allow24178, timeout24191, abort24227; reader24649, Darwin Node v22.23.3. Commands exit0; independent reader verifies child exit0/ESRCH, actual original JSONLs unchanged, exact receipts and captured model content. Provider remains an explicit D audit implementation around actual native fs, not production nsjail or network isolation.

| Mode | decide/final permission | builtin/fs writes | model requests | stored result messages | receipt/M16/replay |
|---|---|---|---|---|---|
| allow | 1/allow | 1/1 | 2 | 1 | received1/applied1/valid |
| deny | 1/deny | 0/0 | 2 | 1 | received1/applied1/valid |
| ask allow | 1/allow | 1/1 | 2 | 1 | received1/applied1/valid |
| ask timeout | 1/deny | 0/0 | 2 | 1 | received1/applied1/valid |
| ask abort | 1/deny | 0/0 | 1 | 2, sequences19/20 | neither received/applied0/Unpaired tool result |

Every case has one sidecar execute, one execute_batch, one permission_started/completed pair and at most one Gateway ask; timeout/abort late allow delivered=false. File exists only in the two allowed session workspaces with exact23-byte content; projectRoot target absent in all five. Audit fs methods are not invoked for deny/timeout/abort. Each binding creates once, normal teardown disposes handle once before provider once; no direct Host drain inference from correct Gateway/lease order.

Four non-abort raw result facts exactly match saved tool-result message raw and actual next model raw, with fact before result message before next model request. Exact message receipt queried and received by child, Context link/M16 tool-projection apply each1; traces108 each. Abort two separately receipted messages remain queryable but neither response reached child, Context link/apply0, traces68, cancelled ledger/aborted Host and invalid replay. Raw facts still have runtimeCommit=null/direct toolCallId receipt query empty; trace explicit tool correlation0 and incomplete for provider_attempt_missing/provider_log_reference_missing. These failures are retained, not treated as successful permission acceptance merely because process exit0 or cleanup completed.

The actual session/world provider composition now has local one-final-decision and denied-zero-effect evidence for all five modes, beyond the earlier project-world matrix. This is not real nsjail/Linux/model/concurrency acceptance or generic Host active-handle drain; X06 remains partial/open, X07/X12 pending, original eight0/8 and Linux FAIL/SDK/SEP-08/D-WORLD-01/cross-group findings unchanged. Artifacts `artifacts/session-world-permission-five-modes/` contain each original native history, provider state, model requests, child logs and independent fresh-process-query.json. Goal active.

Focused verification: both edited probes pass node --check; trailing-whitespace scan is empty. All children were ESRCH-checked by reader24649; follow-up ps confirms no Host/reader/recorded child PID remains, including ask-allow24178. Exec session35670 and independent query both terminal exit0. Native deployment source inspection is read-only; no unsupported native-loop acceptance fabricated. This turn is progress from session-provider permission composition evidence; full gate audit remains incomplete.

X06 concurrent read-only builtin permission isolation (2026-10-18 continuation):

Authoritative branch remains standalone_alpha1_clean_1009, HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1. The carried-over exec session7130 is now confirmed terminal exit0: Host26134, independent stdio child26162 exit0. Only D audit files/artifacts changed; no production/test/public protocol edits, commit, deployment, remote writes or subagents. Existing dirty work preserved.

New D probe concurrent-session-permission.mjs uses product glob with its actual readOnly/concurrencySafe declarations (glob.ts:91-92), production Gateway permission interaction, PermissionRuntime, scheduler, independent stdio CLI/default factory and existing audit SessionExecutionProvider returning actual native workspace-write world. Two fixture files are seeded directly before handle publication; these setup writes are not runtime-tool writes. Product write_file declares concurrencySafe=false (writeFile.ts:112); this probe does not modify flags or claim parallel mutations. Deterministic model requests both globs in one batch, then receives their actual results.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/concurrent-session-permission.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/concurrent-session-permission.mjs --query
```

Both Gateway permission_request events arrive before any answer. The probe answers in reverse arrival order: deny-*.txt denied first, allow-*.txt allowed second, with distinct requestIds. Query asserts reverse order against observed requestIds/patterns rather than assuming arrival order. Each original permission decision is ask1 and each persisted final permission is exactly one allow/deny as intended. Only D-glob-allow enters real builtin execute and returns allow-marker.txt; denied call never enters builtin. Late allow attempts on both requestIds return delivered=false. Sidecar execute1 and execute_batch1, no caller error, Host turn success.

Initial reader27075 exited1 because probe expected denied prompt error code permission_denied. Actual next-model raw and stored fact show permission_required with message Permission prompt denied. ToolRuntime.ts:333-343 explicitly selects permission_required for runtime prompt denial, so this was an audit expectation error. The failure is retained as artifacts/concurrent-session-permission/query-first-failure.json; original result/history were not regenerated. One read used a guessed ToolRuntime/ToolScheduler path and failed; actual ToolRuntime was located under src/tool/execution. Two documentation patches also failed context matching without applying changes; exact lines were then read before successful patches. No failed probe or finding was discarded.

Corrected independent reader27260 exits0 under Darwin Node v22.23.3. It reopens actual JSONL, confirms two raw tool_result facts, one saved tool_result_message containing both results and two actual next-model results; raw objects match per toolCallId. Original receipt c1ffc5b2-1527-464f-ad4c-6ab81bccc1bc is queryable and appears in a received child response. Full replay passes ContextStore validation; original transcript text is unchanged after reader disposal. Both fixture contents remain exact, observed runtime world writes0. Session provider lifecycle is probe/create/handle-dispose/provider-dispose once each in order. Host/child are ESRCH-checked by reader.

Artifacts: artifacts/concurrent-session-permission/{result.json,fresh-process-query.json,query-first-failure.json,stdio-lifecycle.json,stdio-module-calls.jsonl}, original project histories/world files and child logs. This is local product read-only concurrency and request/decision/result isolation, not concurrent mutating-tool effects or generic shutdown drain acceptance. No trace sink was enabled: matching fact/message/model raw and received/queryable message receipt do not prove RuntimeObservation/M16 apply joins or close X07. Real model/nsjail/Linux/native-loop contract differences, X06 partial/open, X07/X12 pending, original eight0/8, SDK/SEP-08/D-WORLD-01 and existing Linux failures remain. Goal active.

Final focused checks: new probe passes node --check; trailing-whitespace scan of probe/four D documents returns no matches. ps confirms no26134/26162/27075/27260 remains. Original exec7130 and both reader invocations are terminal; no live tool session remains for this probe. Checkpoint handoff stops new exploration here, with full goal active/incomplete and existing gates preserved.

X06 cross-session permission routing and actual builtin effects (2026-10-18 continuation):

Previous goal turn is progress: concurrent read-only builtin probe plus independent query changed authoritative D evidence. HEAD revalidated44440c9fd23eacc73d0826e662f746bd28da5aa1. This turn targets separate-session request/effect isolation not covered by that same-batch glob case. Only D changes, preserving existing production/tests/lockfile work; no remote writes, commit, deployment, public protocol edits or subagents.

Source InProcessGateway.ts:2719-2734 delegates permissionDecide to GatewayInteractionCoordinator and lists per-session pending snapshots. GatewayInteractionCoordinator.ts:116-125 calls GatewayPermissionBus.consume with sessionKey/requestId/optional binding; GatewayPermissionBus.ts:98-112 looks up only the selected session bucket before resolving/removing the request. Initial guessed src/gateway/InProcessGateway.ts and src/gateway/interaction paths did not exist; rg --files located actual client/permission paths, followed by focused reads. These read failures changed no files or runtime state.

New probes/cross-session-permission.mjs uses one complete production Gateway with two parallel submitTurn streams for D-cross-permission-A/B, formal session overrides and existing audit SessionExecutionProvider/native workspace-write worlds. Each session has one product write_file call using the same D-shared-write-call ID and cross-session-effect.txt relative path; content differs A/B. No product scheduling flags changed. This is concurrent separate sessions, each with one mutating call; write_file remains nonconcurrency-safe within its scheduler. The deterministic model is shared but identifies session input by explicit distinct user text and captures every actual request.

Each session gets a separate production stdio CLI/default-factory child. Existing D permission-stdio-sidecar.mjs wrapper now optionally suffixes audit lifecycle/module logs with PID when D_STDIO_PID_LOGS=1; absent that option, original filenames/behavior remain unchanged. This avoids concurrent audit logs overwriting lifecycle evidence. It delegates every real module call without overriding outcomes. Fresh project/history/world roots are under D artifacts.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/cross-session-permission.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/cross-session-permission.mjs --query
```

Host29327, A child29344/B child29345, reader29405; Darwin Node v22.23.3. Probe exec36926 observed terminal exit0 and both children recorded exit0. The two permission_request events arrive before answers. A requestId answered with B sessionKey and B requestId with A sessionKey both delivered=false; listPermissions still contains the original single request/toolCallId in each session, exact before/after snapshots equal. Correct answers in reverse arrival order deliver B deny then A allow. Each session's PermissionRuntime.decide returns ask exactly once, permission_started/completed exactly once; late allow on both settled requests delivered=false.

Actual product builtin execute count A1/B0; actual native fs write count1, under A binding workspace only. Independent file readback is exact D session A effect newline. B binding workspace and projectRoot contain no target; distinct workspace paths verified. Both next-model requests contain only their respective raw tool result, A success/B error permission_required. Each raw tool_result fact equals saved tool_result_message raw and actual next-model raw. Each has one saved result message, one received receipt in its own child log, valid ContextStore replay and Host turn_result success. Each child execute1/execute_batch1. Reader verifies original transcript text is unchanged after restore/query/dispose, both processes and Host ESRCH, create2/handle-dispose2/provider-dispose1 with both handles before provider.

Original receipts: A2a446062-52af-4bfe-bc07-41bef1c0f1d0; Ba4f53a8b-a6db-4127-b8e5-054e3d2db7b2. They are each queried in their actual session history and observed as received responses in the mapped child, rather than treating a query alone as proof of tool execution/model visibility. Artifacts under artifacts/cross-session-permission include result.json, fresh-process-query.json, per-PID lifecycle/module logs, source project histories/session worlds and child logs.

This strengthens X06 local multi-session permission and actual-effect isolation beyond same-batch read-only concurrency and earlier single-session matrices. It is an audit provider around real native fs, not production nsjail/network isolation or real-model validation; no trace sink/M16 observation/apply joins were collected. Normal two-handle lease teardown does not close direct Host SEP-08, and successful error handling in B does not repair cancelled duplicate history. Linux failures/model NOT_RUN, missing SDK entities, native-loop contract difference, original eight0/8, D-WORLD-01, X07/X12 and all prior findings remain. Goal active/incomplete.

Final focused checks: new probe and edited D stdio wrapper pass node --check; probe/wrapper/four D document whitespace scan has no matches. ps finds no29327/29344/29345/29405; exec36926 and independent reader are terminal exit0. Branch rechecked standalone_alpha1_clean_1009. No live tool session remains for this case; no broad suite/shared build was run. Full goal remains active because the preserved completion gates are unmet.

X06/X07/X12 real sidecar death while Host permission remains pending (2026-10-18 continuation):

Previous turn is progress: cross-session real builtin effects and independent history query added authoritative isolation evidence. HEAD rechecked44440c9fd23eacc73d0826e662f746bd28da5aa1. This turn introduces actual process death before approval/effect, distinct from prior post-effect crash. Only D files/artifacts changed; no production/test/protocol edits, remote writes, commit/deployment or subagents.

Existing cross-session-permission.mjs adds optional D_CROSS_SESSION_CRASH=1, with fresh crash output; original mode/output/query unchanged. Once both sessions have pending asks, read actual per-PID execute logs to identify A child, send SIGKILL, poll that exact PID until ESRCH (bounded2s), then snapshot both Gateway pending lists before answering. Observe actual provider writes before answer. Submit explicit late allow to A and allow B; no retry, fabricated terminal, filtering or repair. A second mode waits250ms after observed ESRCH before snapshot/answer to distinguish a one-tick cleanup race. Runtime permission timeout remains10s, turn20s. New independent query-cross-session-crash.mjs reopens native JSONLs and production operation ledgers without mutating histories.

```sh
env -u NODE_OPTIONS D_CROSS_SESSION_CRASH=1 node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/cross-session-permission.mjs
env -u NODE_OPTIONS D_CROSS_SESSION_CRASH=1 D_CROSS_SESSION_CRASH_DELAY_MS=250 \
  node --import tsx docs/architecture/runtime-review-20261016/D/probes/cross-session-permission.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/query-cross-session-crash.mjs \
  cross-session-permission-crash cross-session-permission-crash-delayed
```

Darwin Node v22.23.3. Immediate Host30389/A30406/B30405; delayed Host31021/A31044/B31045; reader31078. Exec45750/70357 terminal exit0. Killed A lifecycle file has no exitCode because SIGKILL bypasses JS exit listener; do not call it clean exit0. SIGKILL was issued successfully and ESRCH observed before snapshot/answer; independent reader later rechecks Host and both children ESRCH. Healthy B lifecycle records exit0.

| Evidence | Immediate | Delayed |
|---|---|---|
| A confirmed absent | 20:06:01.755Z | 20:07:28.707Z |
| before-answer snapshot | immediately after ESRCH | 20:07:28.959Z,252ms later |
| pending asks/writes before answer | A1/B1, writes0 | A1/B1, writes0; no turn terminal/error observed |
| explicit A late allow | delivered=true | delivered=true at20:07:28.960Z |
| actual A tool/fs effect | 1/1,19-byte file | 1/1,19-byte file |
| A raw successful fact saved | 20:06:01.761Z | 20:07:28.971Z |
| A stored result message/next model | 0/0 | 0/0 |
| A ledger/Host turn | result_unknown/error | result_unknown/error |
| B tool/fs/model/ledger | 1/1/2/completed | 1/1/2/completed |

Each session has one decide ask and one final permission allow, actual builtin entry once and one raw success fact. Both exact files exist only in respective session workspaces, contents D session A/B effect newline, project target absent. Effects begin only after explicit late approval; this is not unauthorized execution. A child has one execute/execute_batch request but no batch response received, actual model requests1, no tool_result_message or its receipt. Raw fact lacks runtimeCommit; query by D-shared-write-call returns empty. A Host error turn receipt is queryable (immediate97da332a-000a-4f4a-8a15-96101d57d557, delayedb62dbea3-3ccf-41c2-8765-1c7795982f58), yet production ledger reconstructs result_unknown/TRANSPORT_INTERRUPTED. Ordinary error text is Sidecar stdin is not writable. This adds real pending-permission process evidence to original-eight propagation analysis, not a passing typed-unknown contract.

A ContextStore constructor permits pending calls, but validateCompletedToolProjection reports Context contains unpaired tool calls in both cases. Unlike prior incomplete Host-crash projection omission, these have an error turn_result and projection diagnostics empty; raw successful result facts alone do not supply model messages. No full Session resume was attempted in these runs, so completed-validator failure is not reported as a tested startup failure. B has one saved tool_result_message, raw fact==message==actual next model, received/queryable original message receipt, valid constructor/completed projection, Host success and ledger terminal. Reader verifies each original transcript text unchanged after restore/query/dispose.

Source agentLoopSidecarClient.ts:588-597 awaits sendModuleResponse in the receive loop. sendModuleResponse1122-1136 awaits moduleResponseFor, which dispatches the Host module at1150 before caching and response send; pending permission therefore prevents this loop reaching response failure/reconnect. ToolRuntime.ts:271-302 awaits permission hook before execution; after explicit allow, no observed connection-death fence prevents actual builtin execution. Failed send then reaches transport reconciliation703-742; existing inner catch preserves original error instead of typed unknown, matching retained ledger/Host divergence. This explains observations without claiming child-death cleanup never occurs or inventing an unauthorized effect.

Artifacts artifacts/cross-session-permission-crash/ and artifacts/cross-session-permission-crash-delayed/ retain result.json, fresh-process-query.json, per-PID lifecycle/module logs, original project histories/world files and child logs. Delayed result retains eventsBeforeLateAnswer and exact snapshots; initial result was not rewritten to add later fields. No trace sink/M16 observation joins, production nsjail/real model/network isolation/general at-most-once or business recovery proof. Existing Linux FAIL/model NOT_RUN, missing SDK entities, SEP-08, D-WORLD-01, X06 partial/open, X07/X12 pending, original eight0/8 and all prior findings remain. Goal active/incomplete.

Final focused checks: both edited/new probes pass node --check; whitespace scan across these probes/four D documents is empty. ps confirms no30389/30405/30406/31021/31044/31045/31078 remains. Both real crash runs and fresh reader are terminal; no live exec session remains. This turn provides new real disconnect-before-effect evidence and an independently verified delayed boundary, so it is progress; completion gates remain unmet and goal stays active.

X07/X12 original-root pending-crash history recovery and result divergence (2026-10-18 continuation):

Previous goal turn is progress from actual pre-effect sidecar death/late permission and independent delayed query. HEAD remains44440c9fd23eacc73d0826e662f746bd28da5aa1. This turn tests the full new-turn restoration entrypoint rather than inferring startup rejection from completed projection validator. Only D updates; original source/tests/public protocol and dirty work preserved, no remote writes, commits, deployment or subagents. Execution-discipline used for scoped reads/checks. Guessed src/session paths were absent; relevant existing D recovery probes then provided actual imports. No failed runtime attempt or original artifact was replaced.

New probes/recover-pending-crash.mjs starts separate Gateway processes A/B using actual delayed-crash original projectRoot/pilotHome/sessionId and session-world storage root, production stdio CLI/default factory, existing audit native SessionExecutionProvider and deterministic text-only model. Before each run it records exact before.transcript.jsonl in fresh D output. It does not copy, filter, repair, relocate or clear history; production appends to the original canonical history. Session/world files remain in original workspace; model produces no tool calls. Delegating ToolRuntime/PermissionRuntime observers record any actual execution/decision. Child exit listeners are attached immediately after spawn; supervisor retains stdout/stderr and terminal status.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/recover-pending-crash.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/recover-pending-crash.mjs --query
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/recover-pending-crash.mjs --query-detail
```

Darwin Node v22.23.3; supervisor31923, A Gateway31933/stdio31937, B Gateway31959/stdio31969; initial reader32059 and detailed reader32396. All commands exit0, supervisor exec63730 terminal exit0, children exit0 and reader verifies ESRCH. Detailed query adds assertions to the observed three representations without rerunning recovery or overwriting first fresh-process-query.json. Both new Host turns success with one actual model request each, no caller/event error, ToolRuntime0/PermissionRuntime0/execute_batch0/new provider writes0. Both original19-byte file contents unchanged, session workspace matches old binding, original history exact prefix remains. Source delayed-crash canonical histories now append recovery entries; earlier query's whole-history count expectations cannot simply be rerun as if recovery never happened. Recovery before snapshots and previous query artifacts retain the original state.

| Boundary | Crashed session A | Healthy session B |
|---|---|---|
| old ledger after recovery | result_unknown | terminal/completed |
| original raw fact | success, file created | success, file created |
| actual new model old result | placeholder [result truncated], raw absent | original success raw |
| new tool execution/fact/fs writes | 0/0/0 | 0/0/0 |
| new saved result message | synthetic error for old toolCallId | 0 |
| completed projection after new turn | valid | valid |
| new Host turn | success | success |

A's model receives one old tool_call and one placeholder result, not the original raw successful fact and not the later synthetic error. After model reply, production finalizer persists one tool_result_message under D-pending-crash-recovery-A, referencing old D-shared-write-call, raw error tool_execution_failed/Model error interrupted tool execution. Old raw success fact remains unchanged and there is no new tool_result fact. Synthetic receipt813d0524-c7f5-479d-8a08-53fe4ea6d347 is queried from actual storage and observed in received sidecar response. Detailed reader verifies synthetic save occurs after new model_request, raw differs from original successful fact, original/new Host turn receipts remain queryable and old ledger stays unknown. New A turn receiptbcec9045-63dd-4a50-a80b-a0cd80c558f9, B362d8c91-66dd-4892-a8d7-7388fc75ecc2. B actual model result raw equals its original success fact and no synthetic is appended.

Source MessageProjector.ts:180-203 injects a raw-less placeholder for unmatched tool calls in projected model messages. This makes model payload structurally paired without supplying authoritative result. TurnFinalizer.ts:65-75 scans canonical messages at completion; remaining pending old call enters commitInterruptedToolResults (toolBatchStages.ts:119-126), which always constructs missing/error results with the model-interrupted text and persists/appends them. Thus model placeholder and durable synthetic compensation come from distinct stages; neither queries the existing raw tool_result fact to restore actual success in this observation. Correct pairing after compensation is not evidence of fact/model agreement or old-loop business reconciliation.

Artifacts artifacts/pending-crash-same-root-recovery/{summary.json,fresh-process-query.json,fresh-process-detail.json,A/,B/}, each case before.transcript.jsonl, after.entries.json, result.json, gateway stdout/stderr and child lifecycle/module logs. First two reader outputs used terse limitation text no repair, meaning no manual audit repair; production synthetic compensation is explicitly observed and documented here, and future probe reports clarify that wording. No production repair was implemented. This run proves original-root new-turn admission and identifies lost fact/model agreement after real disconnect. It does not establish same-operation retry, result_unknown resolution, real model/Linux/nsjail/M16 observation joins or general at-most-once. Existing SDK/SEP-08/D-WORLD-01/Linux failures, original eight0/8, X06 partial/open and X07/X12 pending remain; full goal active/incomplete.

Final focused checks: new probe passes node --check, probe/four-document whitespace scan has no matches. ps confirms no31923/31933/31937/31959/31969/32059/32396 remains; exec63730 and both independent readers terminal exit0. Branch remains standalone_alpha1_clean_1009. No live tool session remains. This is progress from actual original-root recovery and independently verified result divergence, not closure of the full goal.

Full completion gate audit (2026-10-18 continuation):

Prior turn is progress from actual same-root recovery/result divergence. This turn re-derives all seven explicit goal gates instead of adding another similar success probe. New completion-gates.md names direct evidence, scope and actual closure dependencies. Current branch/HEAD revalidated as standalone_alpha1_clean_1009/44440c9fd23eacc73d0826e662f746bd28da5aa1. Only D writes; production/tests/protocol unchanged, no commit/deployment/subagents/remote writes.

New probes/completion-gate-audit.mjs records branch/head, reads current SDK source/package exports/Host.dispose/native deployment resolver, checks retained actual process/trace/recovery artifacts, fetches remote summary/environment using read-only SSH and reruns original tests/agent/modules/D-sidecar-unknown-failures.spec.ts with Node v22.23.3. First attempt failed before tests because remote noninteractive shell lacks node; original output in artifacts/completion-gate-audit/ retains remote stderr and head/branch logs. Corrected version uses remote cat and local structured JSON parsing, no remote PATH mutation or runtime execution. Output artifacts/completion-gate-audit-corrected/ is separate and preserves full original remote summary/environment, original-eight TAP/stdout/stderr and result.json. Documentation context-mismatch patches failed before mutation and were reapplied with exact lines; no partial source edit or lost artifact.

```sh
env -u NODE_OPTIONS node docs/architecture/runtime-review-20261016/D/probes/completion-gate-audit.mjs
```

Corrected runner34176/exec64558 exits0. Original-eight TAP is8 tests/0 pass/8 fail/0 cancelled/0 skipped, exactly eight Missing expected rejection assertions; original file/assertions unchanged. This is a fresh failure rerun, not a reclassification or new acceptance. Remote attributed summary remainsFAIL/68 cases/62 PASS/2 FAIL/3 NOT_RUN/1 N/A; full case failures retained in stdout. environment records same exact commit, Linux, rootfs and delegatedRoot. No new Linux acceptance or currently live service inferred. Existing SDK clean build evidence remains historical Node22 tsc exit0/query=function/entities absent, not rebuilt this turn. Host current dispose retains provider-only cleanup and saved process counterexample. Native AgentLoop remains explicitly rejected; no fabricated native acceptance.

All seven gates are not complete: Linux actual failures/missing model cases; missing SDK entities implementation; direct Host drain counterexample; X06 partial with cancellation/lifecycle/provider/native differences; X07 missing raw-fact receipt/correlation and actual divergent recovered result; X12 unresolved old operation and ordinary errors/unknown; original eight still0/8. Local ordinary/new-turn success, received message receipts and validated pairing do not establish these requirements. The current D-only scope supports evidence/diagnosis but cannot implement missing SDK/Host/transport/result ownership or write a new remote Linux/model run. No scope expansion was assumed; goal active/incomplete, all findings preserved. This is the first explicit current completion-dependency audit, not three repeated impasse turns; no blocked transition.

Final focused checks: probe syntax passes; probe/completion-gates/four-document whitespace scan empty. Separate local reader verifies remote environment commit/platform/rootfs/delegatedRoot against recorded HEAD and confirms audit runner34176 plus all recorded children34186/34187/34192/34251/34252 ESRCH. Added source assertions for attribution/native rejection were checked against these retained fetched/source values without repeating the original-eight test or remote run. All tool sessions terminal; no active process remains for this audit.

Original eight failures with original assertions preserved (2026-10-18 continuation):

Previous turn is progress: full completion audit refreshed original failing tests/remote artifacts and linked all goal dependencies. This turn makes the original-eight explanation reproducible with preserved assertions, instead of relying on earlier observation that replaced assertions in memory. HEAD rechecked44440c9fd23eacc73d0826e662f746bd28da5aa1. Current dirty review checkout remains authoritative; only D writes, no production/test/protocol edits, build, remote writes, deployment, commit or subagents.

New probes/original-eight-observer.mjs reads the original test, stores exact fixture.ts, adapts only node:test registration to collected callbacks, adds a delegating Proxy for original stub ledger methods and saves references before original assert.rejects. It retains original rejection/terminal/count assertions, handshake, synthetic connection, injected failures and Session dependencies. observed-fixture.ts retains full adapted text; TypeScript transpileModule supplies a data-module import with actual source imports. Each original callback is invoked sequentially, its actual AssertionError captured outside the callback, and original events/in-memory transcript/ledger args/returns/errors saved. Session.dispose is awaited after capture; original test text equality checked afterward. This is an observation command retaining eight failed assertions, not an eight-pass substitute suite.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/original-eight-observer.mjs
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/original-eight-observer.mjs --query
```

Observer36200/exec90598 and independent reader36284 both terminal exit0 under Node v22.23.3. Every actual original callback fails Missing expected rejection with expected AGENT_LOOP_RESULT_UNKNOWN; each has one observed error turn_completed and one in-memory error turn_result, code agent_invalid_state. This also shows a control-flow coverage limit of the original failed tests: the later no-terminal/no-turn-result/execute assertions do not run because assert.rejects already failed. Reader independently checks fixture text against unchanged source, eight original assertions/Host errors, execute0 for three recovery cases and1 for remaining five, accept calls only in last three, original recover unavailable error, reconciliation error versus preserved EOF, two unknown writes and two terminal calls in stub mode. CleanupError null for all, observer ESRCH.

New original-eight-matrix.md maps each original mode to current source stage and existing stronger evidence, with remaining gaps named individually. Real incomplete/unknown retry uses original crash ledger and independent production TCP child, but direct runner omits full Session wrapper. Preaccept before/after-send/hidden-accepted distinguishes actual effects0/1/1 under audit factory, not product provider acceptance. Production JSONL ledger keeps unknown or incomplete despite ordinary Host error receipts; immutable guard stops stub terminal-write repetition from proving durable overwrite. Explicit unknown-event typed control remains distinct from accepted EOF. Recovery unavailable remains only injected original stub failure; no real storage outage is fabricated or inferred.

Current source reads corroborate stage boundaries: client612-651 recovery refusals/start/send,703-742 typed-error handling and inner catch preserving original transport error,1025-1055 unknown recording/reconcile/known-terminal persistence. Actual TurnRunner path is src/agent/turn/TurnRunner.ts:584-607; guessed session paths were absent and located with rg --files before reading. One guessed observe-unknown-jsonl probe path was absent; actual unknown-jsonl-observation.mjs was then read. These were read failures only. No original test assertion, expected code or production behavior changed.

Artifacts artifacts/original-eight-observed-assertions/{fixture.ts,observed-fixture.ts,result.json,fresh-process-query.json,<mode>.json}. Per-mode files preserve actual failure, events, entries and calls. New matrix plus four D docs link these to retained real process/JSONL evidence without merging their assurance levels. Original eight0/8, X12 pending, X07 shared fact/observation/model/receipt gap, X06 partial, SDK/SEP-08/D-WORLD-01/Linux failures all remain. Reproducibility and failure-assertion coverage are improved; no closure or complete/blocked transition. Goal active/incomplete.

Final focused checks: observer syntax passes, observer/matrix/four-document whitespace scan empty; every referenced JSON evidence file exists and parses. ps confirms no36200/36284 remains; exec90598 and independent query terminal. No running process/tool session remains for this observation. Original fixture assertions and source remain unchanged as verified by independent reader.

SEP-08 replacement provider dispose failure isolation with actual worker (2026-10-18 continuation):

Previous turn is progress from reproducible original-eight assertion observation and per-mode evidence mapping. HEAD revalidated44440c9fd23eacc73d0826e662f746bd28da5aa1. This turn extends SEP-08 from prior active/pending/replacement counters to a specific exception boundary with an actual independently owned process. Only D writes; no production/test/public protocol edits, remote writes, builds, deployment, commit or subagents.

New probes/host-replacement-dispose-failure.mjs uses actual SessionExecutionProviderHost with audit providers A/B. A receives a simple active handle; after host.replace, B receives another active handle and starts an independent Node worker, with ready/exit/error listeners attached at spawn. B provider.dispose actually awaits its handle disposal/SIGTERM worker exit; it is not a no-cleanup provider. A's dispose is fault-injected in two modes: returning Promise.reject, or throwing synchronously before returning. Old A handle itself has no OS resource; its disposal count remains0, preserving separate Host-active-handle issue. Effect worker only accepts an explicit audit IPC command and writes under D; no external service/nsjail is used.

```sh
env -u NODE_OPTIONS node --import tsx \
  docs/architecture/runtime-review-20261016/D/probes/host-replacement-dispose-failure.mjs
env -u NODE_OPTIONS node \
  docs/architecture/runtime-review-20261016/D/probes/host-replacement-dispose-failure.mjs --query
```

Host37068, async B worker37078, sync B worker37079, reader37118; Darwin Node v22.23.3, both commands terminal exit0. In async-reject case, events show A-provider-dispose, B-provider-dispose, B-handle-dispose, B worker exit SIGTERM, then Host rejection AggregateError with original A failure. No effect file. This positively verifies failed Promise settlement does not prevent B cleanup.

In sync-throw case, Host rejection is the original ordinary Error; B-provider-dispose0/B-handle-dispose0 at rejection and worker remains live. Repeated host.dispose returns the exact same failed Promise, does not call either provider again, and still leaves B live. New create/replace calls reject provider_unavailable because Host already marked disposed. Audit then commands actual B effect; worker writes exact B effect after failed Host dispose newline. Only subsequent explicit bHandle.dispose causes worker SIGTERM exit. Finally cleanup/watchdog prevents orphan processes; independent reader verifies event/file/count/error/Promise-identity assertions and Host/worker ESRCH.

Source Host68-77 uses Promise.allSettled([...providers].map(provider => provider.dispose())). A synchronous invocation error escapes map before it produces the full input list, so later provider B is never invoked. Promise.allSettled handles rejected Promise values only after successful invocation/list construction. disposePromise stores that rejected async wrapper, explaining no retry. This does not alter original SEP-08 active-handle counterexample: Host still does not iterate handles, and even async-positive case A.handle.dispose stays0.

Contract qualification: SessionExecutionProvider.ts:85 requires dispose(): Promise<void>; the sync-throw mode deliberately injects a boundary failure rather than a conforming async rejection. Runtime validation SessionExecutionModule.ts:17-26 checks callable presence, not rejection shape; Tracking.wrap:61 directly delegates provider.dispose, so it does not normalize sync exceptions. These sources show generic runtime reachability, not that production nsjail ever synchronously throws. Existing session-provider-hot-update test51-63 proactively disposes a/b before Host shutdown and cannot cover this boundary. No new duplicate D issue ID; append under SEP-08 exception isolation/ownership follow-up, with async positive control and all limits retained.

Artifacts artifacts/host-replacement-dispose-failure/{result.json,fresh-process-query.json,sync-throw/effect.txt}, async empty effect directory. Full ordered events/counts/errors and exact worker exits retained. No RuntimeObservation/M04 receipt/kernel isolation/actual provider failure claim; provider error is explicitly injected. SDK/Linux/model/X06/X07/X12/original-eight and D-WORLD-01 statuses unchanged. Goal active/incomplete.

Final focused checks: new probe passes node --check; probe/four-document whitespace scan empty. ps confirms no37068/37078/37079/37118 remains; both probe/query terminal exit0 with no live tool session. This turn adds a new replacement exception boundary and real-worker positive/negative control, not a rerun of identical active-handle counters. Completion remains unproven across all preserved gates.

## E 组后续真实 model/nsjail 证据与 D 门禁映射（2026-10-18）

本轮只读检查 E 组后续记录及远端原始产物，确认一项真实局部通过，同时确认它不能替代完整 D 门禁。

### r3 真实 vLLM model smoke

原始文件：`jinan40:/tmp/pilotdeck-e-real-model-20261018-r3/model-smoke.json`。本地结构化读取得到：

```text
status: PASS
model: qwen3.6-35b-a3b
modelUrl: http://127.0.0.1:52009/v1
MODEL-A: PASS, sessionKey=model-A, generation=1
MODEL-B: PASS, sessionKey=model-B, generation=1
MODEL-RESUME: PASS, sessionKey=model-A, generation=2
```

E 记录将该运行归属于 checkout `/tmp/pilotdeck-d-current-20261018`、commit `44440c9fd23eacc73d0826e662f746bd28da5aa1`、rootfs `/tmp/pilotdeck-rootfs-acceptance-20261007-v3`、真实 nsjail `/home/liyishan/.local/bin/nsjail`、`LD_LIBRARY_PATH=/home/liyishan/.local/lib`。原始 r1/r2 文件保留为 delegated service 已结束时的 `ENOENT` 失败；r3 是后续独立运行，不能把三份结果合成一个 run。

该结果直接补足真实 provider、rootfs、nsjail 和 model/resume 的局部证据，包括 A/B 并发项目与 A generation 2 resume。运行省略 delegated cgroup root，因此不证明 cgroup enforcement；也不覆盖完整 D summary 的取消/unknown-effect failures、X06/X07/X12、Host drain 或 SDK entities。

### 完整归档与 cgroup/LIFE 边界

原完整归档仍为 `jinan40:/tmp/pilotdeck-d-current-20261018-full-artifacts/summary.json`，environment 记录同 HEAD、Linux x64、Node v22.13.0、rootfs `/tmp/pilotdeck-rootfs-acceptance-20261007-v3` 和 delegatedRoot。其整体仍 `FAIL`，68 mandatory 为 `62 PASS / 2 FAIL / 3 NOT_RUN / 1 N/A`，两个失败为 `LIFE-GATEWAY-CANCEL`、`LIFE-UNKNOWN-EFFECT`，三个 mandatory MODEL case 在该 run 中仍 `NOT_RUN`。这与 r3 smoke 的三案 PASS 是不同 evidence scope。

E 后续 nsjail/cgroup 记录（README:112-114、coverage:206、evidence:1275-1293）使用真实 nsjail/rootfs 和当前用户可写 `app.slice` 作为父层：真实隔离/持久状态局部 PASS，但 nsjail 向临时子 cgroup 的 `cgroup.procs` 写入返回 `Permission denied`，memory/pids/CPU enforcement 未通过。该 cgroup 失败和完整归档中的 LIFE 失败均保留，不能由 r3 model PASS 覆盖；反向也不能把完整归档的 MODEL NOT_RUN 误写成“没有任何真实 model 证据”。

### D 门禁结论

本次是 D 的实质证据映射进展：Linux/model 门禁应记录为“真实 vLLM/rootfs/nsjail 三案局部 PASS；完整 acceptance 仍 FAIL，cgroup enforcement 与 LIFE 两项未通过”。SDK entities source/export、SEP-08 Host active-handle drain、X06 单次授权完整契约、X07 fact/observation/model/M04/M16 共同链路、X12 disconnect/restart/replay 和原八项失败均未改变。没有生产或测试修改、没有远端写入；所有 artifacts、open/pending/confirmed findings 保留，D 仍 blocked/未完成。
