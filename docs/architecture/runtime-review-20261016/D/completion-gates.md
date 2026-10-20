# D 组完整门禁复核

> 2026-10-19范围更正：本页保留的是**旧目标下的实现验收/修复关闭条件与历史goal记录**，不再作为“条款审查完成必须先等实现全通过”的要求。当前review目标与实际工具状态见 [README.md](README.md)，逐条四态判定见 [coverage.md](coverage.md)。全部失败和open/pending/confirmed问题继续有效；审查完成不关闭本页任何实现门禁。

2026-10-18，branch `standalone_alpha1_clean_1009`，HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`。整体未完成，goal 保持 active。本页是关闭条件及证据索引，不覆盖既有 open/pending/confirmed 问题。

审计入口：`probes/completion-gate-audit.mjs`。本次原始结果与日志保存在 `artifacts/completion-gate-audit-corrected/`；脚本拒绝覆盖已有输出，复跑须使用新 D 输出目录。它读取当前源码、只读拉取远端归档，重新运行原始八项测试，并检查已有实际进程证据；不启动新 Linux 验收、不重新构建 SDK、不把历史结果声明为本次运行。

| 门禁 | 当前直接证据与判断 | 关闭所需工作 |
|---|---|---|
| Linux/nsjail/rootfs/delegated cgroup | 远端原始 environment/summary 已重新读取，归属同 HEAD/Linux/rootfs/delegated root；68 项为62 PASS/2 FAIL/3 NOT_RUN/1 N/A，整体 FAIL。MODEL 命令 PASS 不等同三个模型 case 已运行 | 修复 LIFE-GATEWAY-CANCEL/LIFE-UNKNOWN-EFFECT；配置模型并运行 MODEL-A/B/RESUME；完整适用验收及清理均通过。当前没有执行新远端 run |
| SDK entities source/export/build/query | 当前 entities/execution-entities source、index export 缺失；package 只有主入口和 embedded。已有 Node22 D-only clean tsc 通过但 entity exports 空、实体入口导入失败 | 实现公共实体入口和导出，随后 engine-valid clean build、真实实体查询。泛用 query=function 不能替代实体 API |
| SEP-08 Host active handle drain | 当前 Host.dispose 只等待 pending/create 和 provider.dispose，未调用 active handle.dispose；已有独立子进程在 Host 返回后写文件 | 明确 Host/provider drain 责任并实现；验证 shutdown/replacement/pending/late-result，真实 provider 清理。审计 provider 故意不全局清理，不据此声称生产 nsjail 泄漏 |
| X06 单次授权 | 真实 stdio/TCP、产品 builtin/native world 五模式及并发/session 隔离有局部证据；实际 sidecar 死亡250ms后仍可显式授权触发写入；native loop 部署明确拒绝 | 明确并验证连接死亡、取消、provider/world 和 native 目标适用契约；保留每调用一次最终决定和实际效果计数。显式迟到授权不是越权写入 |
| X07 共同链路 | 四案 fact/message/model raw 一致且 message receipt/M16 join 有效；raw facts 无 runtimeCommit、trace incomplete。真实崩溃恢复出现原fact成功、模型占位、持久synthetic error三种表达 | 生产权威 fact/observation/M16/model/M04 在同一身份下可查询且一致，取消与重启后有效；不能由 receipt 查询或配对有效替代结果事实一致 |
| X12 disconnect/restart/replay | 真实 sidecar/Host SIGKILL、不同进程替换、原地新turn、默认/ledger reconcile/refuse 已验证；旧操作仍unknown/incomplete，普通Host error与unknown并存，取消历史有恢复失败 | typed unknown 传播、完整历史旧操作协调、late result/真实效果及适用 Linux/model 共同验收；新turn成功不是旧操作恢复 |
| 八项 Missing expected rejection | 本次使用原始文件和断言，Node22新进程运行结果8 tests/0 pass/8 fail，八项均Missing expected rejection；日志完整保留 | 分别修复或证明 recovery/send/acceptance/reconcile/persistence契约；不得通过弱化断言、注入completed或单独收据查询关闭 |

当前 D-only 授权可以继续诊断和保存证据，但不能实现缺失的 SDK API、修复 Host/transport/result ownership，也不能在仅允许 D 写入的范围内启动会写远端状态的 Linux/model run。这些是实现或验收依赖，不是新增权限/安全要求。保留原目标，不将“完成更多本机探针”定义为全组成功。

本轮为实质进展：重新运行原八项失败，拉取并本地保留远端完整原始归档摘要和环境，逐门禁关联当前源码/实际进程证据及关闭依赖。没有据此标记 complete 或 blocked；后续若同一实现/外部依赖持续导致无法取得新的有效证据，应按既定 blocked 阈值处理，不能反复补同类通过探针充当进展。

首轮 `artifacts/completion-gate-audit/` 保留远端非交互 shell `node: command not found` 的stderr和已完成 branch/head输出；尚未运行原八项即退出1。修正仅改为远端cat、在本地解析JSON，新输出独立保存；不修改远端PATH、安装依赖或覆盖失败。修正审计命令exit0表示成功记录“未完成”证据，不表示产品验收通过。

## 当前阻碍复核（2026-10-18，交接后续轮）

上一交接轮仅检查并复述现状，计为无进展。本轮再次核对同一实现及外部验收依赖，没有取得改变后续动作的新证据，亦计为无进展；本段记录不计作实质进展。这是最近一次 SEP-08 replacement 异常边界实质进展之后，连续第二个无进展 goal turn，尚未满足连续三轮的 blocked 阈值。

- 当前 branch/HEAD 仍为 `standalone_alpha1_clean_1009` / `44440c9fd23eacc73d0826e662f746bd28da5aa1`；既有 staged/unstaged 工作保留。
- 当前 `SessionExecutionProviderHost.ts:68-77` 仍只等待 pending/provider.dispose，没有 active handle.dispose；同步调用 provider.dispose 的 map 边界也未改变。既有进程反例仍保留，未重跑同类探针。
- 当前 `agentLoopSidecarClient.ts:703-742` 的内部 bare catch 仍在协调失败后抛回原始 transport error；现有八项原断言失败的解释和逐项证据见 `original-eight-matrix.md`。本轮没有重跑测试，不将旧结果称为新结果。
- 当前 SDK index 未导出 entities，package exports 仍只有主入口和 embedded，相关 entities source 文件仍缺失。已有 D-only clean build/query 的历史边界不变，本轮没有重建。
- 只读 SSH 再次读取 `jinan40:/tmp/pilotdeck-d-current-20261018-full-artifacts/summary.json`：原 runId `2026-10-17T16-17-37-389Z`，overall FAIL，mandatory68，62 PASS/2 FAIL/3 NOT_RUN/1 N/A。原失败 LIFE-GATEWAY-CANCEL/LIFE-UNKNOWN-EFFECT、MODEL-A/B/RESUME 未运行的状态不变；这是归档重读，不是新远端验收或当前 live service 证明。SSH session91438 已 terminal exit0。

阻碍仍是同一条件：关闭门禁需要 D 目录以外的 SDK/Host/transport/result ownership 生产修正，以及会写远端状态的新 Linux/model 验收。现有授权只能更新 D，不能完成这些动作；未发现尚未执行且能改变关闭判断的范围内诊断。没有通过新增同类探针、重复查询收据或弱化断言替代这些依赖。全目标未完成，所有 open/pending/confirmed 问题及失败 artifacts 保留，goal 本轮保持 active。下一轮需先复核是否有外部修正或授权变化；若同一阻碍连续第三轮成立且仍无可推进动作，应按 blocked audit 规则转换状态，不再循环复述。

## Blocked audit（2026-10-18，连续第三轮）

上一轮为无进展：只复核既有源码/远端归档并记录同一阻碍。本轮重读当前 Host.dispose、sidecar transport catch、SDK index/package exports 和本页门禁记录；HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`。Host 仍仅调用 provider.dispose，transport 协调失败后仍抛原始错误，SDK index/package 仍无 entities 导出。未收到扩大 D-only 写入范围的授权，亦没有外部修正或可供验证的新验收结果。

同一阻碍连续三轮成立：最近实质进展为 SEP-08 replacement 异常边界，之后依次为交接轮、阻碍复核轮、本轮。三轮均无改变下一步动作的新证据，本记录也不计作进展；没有 live process/job 可等待，不能归类为 verified wait。原七项门禁全部保留未完成状态，既有失败结果没有被重新命名为成功。本轮没有重复运行测试、build、远端验收或同类探针。

当前无法在仅写 D 的约束内实现缺失公共 API、修改 Host/transport/result ownership 或执行会产生远端写入的新 Linux/model 验收；也未发现能改变此判断的剩余范围内诊断。按连续三轮 blocked audit 规则，将 goal 从 active 转为 blocked，完整目标不缩减，非 complete、非主动 pause。恢复条件是取得相关生产修正及验收执行授权，或收到可审查的外部修正/新验收证据后继续原门禁。全部 open/pending/confirmed 问题、原断言及失败 artifacts 原样保留，仅追加本页。

## 后续记录约束（2026-10-18）

收到后续指示：保持 D blocked/未完成，继续只读记录，等待生产修正或新远端验收；仅允许写 D。本轮读取本页及 goal 状态，确认 goal 仍为 blocked，HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`。本轮未收到新修正或验收材料，没有重新运行生产、测试、build、远端验收，也未重新验证既有运行结果。

保留完整 completion-gates、SDK entities、Host cleanup、transport 异常及所有其他 open/pending/confirmed 项。等待是外部依赖状态，不是已确认 live job 的 verified wait；本轮不创建后台监控，不宣称通过、不关闭任何门禁。后续收到具体修正或新验收材料时，只读核对其源码归属、实际运行范围和原七项门禁覆盖，再将结论记录于 D；单独收据查询、普通新 turn 成功或历史归档重读仍不足以证明通过。

## 再次只读复核（2026-10-18）

按后续指示再次读取 completion-gates 和当前源码，HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`。SDK `src/entities.ts` / `src/execution-entities.ts` 的 existsSync 均为 false，index 无 entities 导出、package exports 仍只有主入口和 embedded；Host.dispose 仍只等待 pending/provider.dispose；transport 内部 catch 仍保留并抛回原始错误。未发现这些阻碍已修正的证据。

只读 SSH 获取同一远端 summary，并在本地用 JSON.parse 提取：runId `2026-10-17T16-17-37-389Z`，overall FAIL，mandatory68，62 PASS/2 FAIL/3 NOT_RUN/1 N/A；失败仍为 LIFE-GATEWAY-CANCEL、LIFE-UNKNOWN-EFFECT，未运行仍为 MODEL-A、MODEL-B、MODEL-RESUME。读取 session31450 terminal exit0；这是归档重读，不是新远端验收或 live job 证明。本轮没有执行 build、测试或远端写入，仅追加本页。

结论仍为 blocked/未通过，原七项门禁及全部 open/pending/confirmed 问题保留。当前复核没有提供关闭门禁的新证据，也不计作实质进展；等待生产修正或新的实际验收材料，不提前 complete。

## blocked 状态只读复核（2026-10-18）

按后续指示再次核对当前状态：goal 仍为 `blocked`，HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`。`packages/sdk/src/entities.ts` 和 `packages/sdk/src/execution-entities.ts` 仍不存在，SDK index/package exports 仍无 entities 公共导出；`SessionExecutionProviderHost.dispose()` 仍只等待 pending/provider disposal，sidecar transport 协调失败后仍抛回原始错误。未发现生产修正、外部补丁或新的可审查验收材料。

只读重读远端归档仍得到 runId `2026-10-17T16-17-37-389Z`、overall `FAIL`、mandatory 68、`62 PASS / 2 FAIL / 3 NOT_RUN / 1 N/A`；失败为 `LIFE-GATEWAY-CANCEL`、`LIFE-UNKNOWN-EFFECT`，未运行为 `MODEL-A`、`MODEL-B`、`MODEL-RESUME`。该读取不是新远端运行或 live service 证明。本轮未运行测试、build、生产代码或远端写入，仅追加 D 文档；不关闭门禁、不宣称通过，保留全部 open/pending/confirmed 问题。

## blocked 状态最小复核（2026-10-18）

本轮按指示只读核对：goal 状态仍为 `blocked`，HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`；`packages/sdk/src/entities.ts` 和 `packages/sdk/src/execution-entities.ts` 仍不存在，SDK 仍未公开 entities；Host disposal 仍只调用 provider disposal，transport 协调失败路径仍抛原始错误。

远端 summary 只读解析仍为 runId `2026-10-17T16-17-37-389Z`、overall `FAIL`、mandatory68、`62 PASS / 2 FAIL / 3 NOT_RUN / 1 N/A`。本轮没有重跑测试、build、生产或无条件远端验收，没有远端写入，也没有关闭任何门禁；完整 open/pending/confirmed 状态与失败 artifacts 保留。

## blocked 维护记录（2026-10-18）

按后续指示仅维护本页。当前 goal 仍为 `blocked`，HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`；SDK entities、Host cleanup、transport 异常和远端 `62/2/3/1` 证据均未改变。没有生产修正或新验收材料可供审查，本轮不运行无条件验收、不关闭门禁、不宣称通过；全部 open/pending/confirmed 项及失败 artifacts 继续保留。

## blocked 维护记录（续，2026-10-18）

当前 goal 仍为 `blocked`，HEAD 和既有门禁结论未变。SDK entities source/export 仍缺失，Host active-handle cleanup 仍未实现，transport 异常路径仍保留原始错误；远端归档仍为 `62 PASS / 2 FAIL / 3 NOT_RUN / 1 N/A`。本轮仅核对并维护本页，没有新的生产修正或可审查验收证据；不运行无条件验收、不关闭门禁、不宣称通过，继续保留所有 open/pending/confirmed 问题和失败 artifacts。

## 外部修正与新证据复核（2026-10-18）

本轮按原审核目标逐条检查是否出现可改变结论的生产修正或远端材料，结果均为未发现：

- **SDK entities source/export**：`packages/sdk/src/entities.ts` 与 `packages/sdk/src/execution-entities.ts` 仍不存在；`packages/sdk/src/index.ts` 和 `packages/sdk/package.json` 仍没有 entities 公共导出。可复验条件是这些源文件、index 导出和 package export map 均出现实际变更，并通过 clean build 与实体查询；本轮无此证据。
- **SEP-08 Host cleanup**：`src/sandbox/SessionExecutionProviderHost.ts:68-77` 仍只等待 pending 和 `provider.dispose()`，没有 active handle drain。可复验条件是生产 Host/provider 责任边界变更后，在 shutdown、replacement、pending、late-result 场景由实际 provider 证明 handle 排空；本轮未出现修正或新运行结果。
- **Transport / X07 / X12**：`src/agent/modules/transport/agentLoopSidecarClient.ts:703-742` 仍在协调失败后抛回原始 transport error，既有 unknown/fact/observation/model-visible result 分歧和旧操作 replay 缺口仍适用。可复验条件是 typed unknown、权威 fact/observation/M04/M16 链路及 disconnect/restart/replay 的实际结果共同可查询且一致；本轮没有新证据。
- **Linux/nsjail/rootfs/delegated cgroup**：只读获取的既有归档 `/tmp/pilotdeck-d-current-20261018-full-artifacts/summary.json` 仍为 runId `2026-10-17T16-17-37-389Z`、overall `FAIL`、mandatory68、`62 PASS / 2 FAIL / 3 NOT_RUN / 1 N/A`，失败 `LIFE-GATEWAY-CANCEL`、`LIFE-UNKNOWN-EFFECT`，未运行 `MODEL-A/B/RESUME`。该路径是历史归档，不是新 Linux 服务或新验收；可复验条件是同归属 HEAD 的完整适用 run 修复失败并运行全部模型案例、清理通过，本轮未满足。
- **X06 与原八项**：既有单次授权边界、取消/迟到授权证据和八项 `Missing expected rejection` 结果没有新修正支持。可复验条件是原始断言保持不变且逐案通过，同时保留实际 effect/decision 计数；本轮没有重跑或改写断言。

当前仍为 `blocked`／未通过。上述路径、条款和复验条件仅用于后续审查，不能把文档维护或历史归档重读当作验收；本轮未运行测试、build、生产修改或远端写入，所有 open/pending/confirmed 问题及失败 artifacts 保留。

## blocked 增量复核（2026-10-18）

本轮按原审核 goal 只读核对当前状态。goal 仍为 `blocked`，branch/HEAD 仍为 `standalone_alpha1_clean_1009` / `44440c9fd23eacc73d0826e662f746bd28da5aa1`；工作树中已有用户变更保留。未发现新的生产修正、外部补丁或可审查的验收结果。

- **SDK entities**：两个 entities source 仍不存在，index/package export map 仍未提供公共 entities；clean build/query 关闭条件仍未满足。
- **SEP-08 / Host**：`SessionExecutionProviderHost.dispose()` 仍等待 pending 与 provider disposal，未建立 active-handle drain 的生产责任和实际 provider 验证。
- **Transport、X07、X12**：协调失败仍保留原始 transport error；typed unknown、权威 fact/observation/M04/M16 一致性以及 disconnect/restart/replay 的旧操作闭环仍未有新证据。
- **Linux/nsjail/rootfs/delegated cgroup**：只读历史归档仍为 runId `2026-10-17T16-17-37-389Z`、overall `FAIL`、mandatory68、`62 PASS / 2 FAIL / 3 NOT_RUN / 1 N/A`；两个 lifecycle case 失败，三个 model case 未运行。它不是新 run 或 live service 证明。
- **X06 与原八项**：既有单次授权/取消边界和八项 `Missing expected rejection` 缺口没有新的修正或通过证据；原断言与失败 artifacts 继续保留。

本轮只读检查后结论仍为 `blocked`／未通过；没有运行测试、build、远端验收或写入，也没有关闭任何门禁。后续只有实际生产修正或满足适用范围的可复验远端结果，才能重新审查这些条款。

维护复核（2026-10-18）：再次读取当前 SDK 文件/exports、Host.dispose、transport 协调异常路径及远端原 summary，未发现上述阻碍变化。SDK 两个 entities source 仍缺失且 exports 仅为主入口/embedded；Host 仍仅等待 pending/provider.dispose，transport 仍抛回原始错误；归档 runId 仍为 `2026-10-17T16-17-37-389Z`，overall FAIL，`62 PASS / 2 FAIL / 3 NOT_RUN / 1 N/A`。X06/X07/X12 与 Linux/nsjail/rootfs/cgroup 的既有缺口继续保留，本轮未重跑这些场景，也未收到新的验收材料。仅追加本页，结论仍 blocked／未通过，不关闭门禁。

## 恢复后阻碍复核第 1 轮（2026-10-18）

本轮收到 goal continuation，工具返回 goal 已为 `active`，因此此前 blocked 记录作为历史保留，连续阻碍计数重新开始；不能沿用此前三轮计数立即再次标记 blocked。上一轮仅维护未变化状态，属于无进展。本轮亦未取得改变后续动作的新证据，文档追加不计作实质进展，不属于 verified wait。

当前 HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`。只读核对确认 SDK 两个 entities source 仍缺失、index 无 entities、package exports 仅主入口和 embedded；Host.dispose 仍仅等待 pending/provider.dispose；transport 内部 catch 仍在协调失败后抛回原始错误。现有 X06/X07/X12、八项原始失败及 active-handle drain 反例全部保留，本轮没有通过重复场景运行来替代生产修正。

远端只读获取 `/tmp/pilotdeck-d-current-20261018-full-artifacts/{summary,environment}.json`，仍是同 HEAD 的 Linux 历史 run `2026-10-17T16-17-37-389Z`，rootfs 为 `/tmp/pilotdeck-rootfs-acceptance-20261007-v3`，delegatedRoot 记录为 `.../app.slice/pilotdeck-d-current-full-20261018d.service`。摘要仍为 FAIL／62 PASS／2 FAIL／3 NOT_RUN／1 N/A；失败 LIFE-GATEWAY-CANCEL、LIFE-UNKNOWN-EFFECT，未运行 MODEL-A/B/RESUME。记录 cgroup 路径不证明该服务当前 live；读取 session68712 terminal exit0，没有 live job 可等待。本轮无新的 Linux/model run。

同一实际阻碍仍为生产修正与新远端验收超出 D-only 写入范围，未发现能改变门禁判断的剩余范围内诊断。本轮保持 goal active／验收未通过，全部 open/pending/confirmed 项及失败 artifacts 保留；若后续同一阻碍连续三轮仍成立且无可推进动作，再按新的 blocked audit 计数处理。未改生产、测试、协议或远端状态。

## 恢复后阻碍复核第 2 轮（2026-10-18）

上一轮为无进展，本轮再次只读检查后亦无改变下一步动作的新证据；累计恢复后连续两轮无进展，尚未达到新的三轮 blocked 阈值。goal 工具状态仍为 active。当前 HEAD 仍为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，SDK 两个 entities source 缺失、index/export map 无 entities；Host.dispose 和 transport 内部 catch 的相关实现未变，既有 active-handle drain、typed unknown、X06/X07/X12、原八项缺口继续保留。

只读 SSH 获取同一路径 summary，本地结构化解析确认仍是原 runId `2026-10-17T16-17-37-389Z`，overall FAIL，62 PASS／2 FAIL／3 NOT_RUN／1 N/A。读取命令 terminal exit0，未执行新的 Linux/nsjail/model 验收；既有 rootfs/cgroup 归档不提供当前 live job 证明，因此本轮不是 verified wait。

同一阻碍未解除：关闭门禁所需的生产修改和新远端验收超出仅写 D 的授权，未收到新修正或验收材料，未发现能改变关闭判断的剩余范围内动作。仅追加本页不计作实质进展；本轮保持 active／未通过，所有 open/pending/confirmed 项、原断言及失败 artifacts 保留。未运行测试/build、修改生产/协议或写入远端。若下一轮同一阻碍仍成立且无可推进动作，应按恢复后的第三轮规则标记 blocked。

## 恢复后阻碍复核第 3 轮（2026-10-18）

上一轮为无进展。本轮再次只读核对当前源码与远端摘要，仍无改变后续动作的新证据：HEAD 为 `44440c9fd23eacc73d0826e662f746bd28da5aa1`；两个 SDK entities source 缺失、index 无 entities 导出、package exports 仅主入口/embedded；Host.dispose 仍只等待 pending/provider.dispose；transport 协调失败后仍抛回原始错误。SDK、SEP-08、X06/X07/X12、八项原始失败及 Linux/nsjail/rootfs/cgroup 适用验收缺口继续保留，未取得关闭任何门禁的证据。

远端原 summary 结构化重读仍为 runId `2026-10-17T16-17-37-389Z`、overall FAIL、62 PASS／2 FAIL／3 NOT_RUN／1 N/A；读取命令 terminal exit0，没有新 run 或已确认 live job。本轮未运行测试/build、同类探针或新远端验收，没有生产/测试/协议修改或远端写入。

恢复后连续三轮均因同一条件无进展：完整关闭依赖 D 目录外生产修正与新远端验收，现有仅写 D 授权不能执行；没有新授权、外部修正或可审查验收材料，也未发现剩余能改变判断的范围内动作。本页追加不计作进展。按新的连续三轮 blocked audit，将 goal 标记为 blocked／未完成，完整目标不缩减，不宣称通过；所有 open/pending/confirmed 项、原断言及失败 artifacts 保留。收到相关授权或实际外部修正/新验收证据后，继续逐条审核原七项门禁。

blocked 后维护复核（2026-10-18）：goal 工具状态仍为 blocked，HEAD 未变；SDK entities source/export 仍缺失，Host.dispose 仍仅等待 pending/provider.dispose，transport 原始错误保留路径未见相关新修正。只读重读同一远端 summary 仍为原 runId `2026-10-17T16-17-37-389Z`、FAIL、62 PASS／2 FAIL／3 NOT_RUN／1 N/A，两个生命周期失败与三个模型未运行项未变；读取 session71959 terminal exit0。未收到新的生产修正或验收材料，Linux/nsjail/rootfs/cgroup、X06/X07/X12 及原八项的既有缺口全部保留。本轮仅追加本页，不重跑测试/build/验收、不写远端，不把归档重读或文档维护计作验收进展；维持 blocked／未完成，不宣称通过。

后续只读维护（2026-10-18，session9219 terminal exit0）：当前 goal 仍 blocked，HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`；再次核对 SDK entities source/export、Host.dispose 和 transport catch，相关缺口未变化。同一远端原 runId 的 summary 仍 FAIL／62 PASS／2 FAIL／3 NOT_RUN／1 N/A，无新验收证据；未重跑测试/build/验收或写入远端。仅记录阻塞，保留完整目标和全部未关闭项，不宣称通过。

只读维护续记（2026-10-18）：goal 仍为 blocked；本轮直接读取 SDK source/export、Host.dispose 和 transport catch，相关缺口未变化。远端 62 PASS／2 FAIL／3 NOT_RUN／1 N/A 沿用上述历史证据，本轮未重新读取远端或运行新验收，未收到新的修正或验收材料。仅追加本页，完整目标、全部缺口和失败 artifacts 保留，维持 blocked／未完成，不宣称通过。

## E 组后续证据映射（2026-10-18）

本轮定向核对 E/README.md:104-118、E/coverage.md:204-210、E/evidence.md:1254-1300 及远端原始产物，发现一项实质增量并保留其边界：

- `/tmp/pilotdeck-e-real-model-20261018-r3/model-smoke.json` 是独立真实 provider smoke，`status=PASS`，模型为 `qwen3.6-35b-a3b`、URL `http://127.0.0.1:52009/v1`；`MODEL-A`、`MODEL-B` PASS（generation 1），`MODEL-RESUME` PASS（model-A generation 2）。E 记录的 checkout/HEAD 为 `44440c9...`，rootfs 为 `/tmp/pilotdeck-rootfs-acceptance-20261007-v3`，nsjail 为 `/home/liyishan/.local/bin/nsjail`，因此该局部结果可归属当前 HEAD 的真实 vLLM/rootfs/nsjail/model/resume 运行。r1/r2 的同目录 `ENOENT` 是已结束 delegated service 的失败工件，不与 r3 合并。
- 完整 D 归档 `/tmp/pilotdeck-d-current-20261018-full-artifacts/summary.json` 仍是另一 run，`overall=FAIL`、68 mandatory、`62 PASS/2 FAIL/3 NOT_RUN/1 N/A`；LIFE-GATEWAY-CANCEL 与 LIFE-UNKNOWN-EFFECT 仍失败，完整归档中的 MODEL-A/B/RESUME 仍 NOT_RUN。r3 局部 PASS 不改变这个完整 summary，也不构成当前 live service。
- E 的 nsjail/rootfs 续证表明真实隔离/持久状态局部 PASS；delegated cgroup v2 限额在写临时 `cgroup.procs` 时返回 `Permission denied`，所以 cgroup enforcement 仍失败。该失败与完整 summary 的 LIFE 失败是不同场景，不能互相覆盖或合并为通过。

这项增量只将 D 的 Linux/model 证据从“完整归档 MODEL 未运行”细化为“独立后续 smoke 的三案已通过、完整门禁仍未通过”。SDK entities source/export、Host active-handle cleanup、transport/X07/X12、X06、原八项和完整 Linux/cgroup/LIFE 关闭条件均未满足；本轮没有生产修改、测试修改或远端写入，D 继续 blocked/未完成。
