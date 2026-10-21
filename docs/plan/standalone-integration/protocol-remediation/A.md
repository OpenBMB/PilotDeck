# A 协议修复

2026-10-22，基线 `7246f44eaadc539621889ef84ba3d648cf22dfa2`。实查旧 goal=null 后已创建本轮有界无预算 goal，状态 active。按 README 授权修复，原只读审查报告保留。

## 精确写集

- `src/sop/staffdeck/SopNodeSessions.ts`：冷加载在创建 Session/发布缓存前消费原恢复检查；旧 settled 节点保留兼容。dispose 继续尝试所有 session/storage，聚合错误并复用同一释放 Promise。
- `src/session/storage/ProjectSessionStorage.ts`：从原 validateAgentProjectSessionLoadResult 提取可复用只读恢复判定；保留现有 requireExisting 的 scope/存在性校验，不添加新 store/ledger/恢复状态机。
- `tests/composition/A-sop-node-recovery.spec.ts`：新增本组定向回归，未决 turn/operation/legacy 输入零执行且原历史不改写，正常 settled 节点冷恢复及释放故障/幂等。
- 本文件。

`src/sop/staffdeck/SopAgentLoop.ts` 整文件由 B 独占；外层即使 nodeSessions.dispose 拒绝仍尝试 runner.dispose 的修复交 B，A 不编辑。C 独立复核上述测试与原反例。稳定证据目录：`/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/A/`。

方案沿原 Transcript/domain validation/operation ledger 分类未决历史，冷未决准确拒绝并保留原身份，不自动修复/重放；节点历史不强制补造旧 sessionScope。普通等待/已结算历史仍可恢复。验证先保首失败，再修复并跑最小受影响回归；无 provider、commit/push、shared dist/node_modules/dirty lock 改动。

## 进度

已实现并停写生产/测试，C 独立复核通过；B 外层清理已落且定向通过，正常父子节点四案通过。两项在下述本地合同范围修复并验收。实际 `update_goal(complete)` 成功回执：status=complete，耗时636秒；无预算上限。独立产品验收、真实 crash/外部副作用重复不以本组本地计数测试代替。

### A-INT-RECOVERY-01

`ProjectSessionStorage.ts:351-383` 的 `validateAgentProjectSessionRecovery()` 从原显式 load 判定提取，继续调用原 history/domain/operation-ledger 校验，只读分类未结束 turn、queued 输入、legacy accepted input 和 incomplete/result_unknown operation。原 `validateAgentProjectSessionLoadResult()` 继续强制存在性和 scope。没有新增持久 store 或恢复状态机。

`SopNodeSessions.ts:64-76` 在创建 Session、注册 model/tool recorder 和缓存前调用该判定。未决抛原 `AgentLoopResultUnknownError` 并附 sessionId/unresolved，父 TurnRunner 不写普通 error 终态。节点仍通过原 sidechain identity/parent metadata 校验；已结算旧节点不强制补造 sessionScope。恢复拒绝后释放存储，不改写原日志。

### A-INT-DISPOSE-01

`SopNodeSessions.ts:112-131` 缓存同一 dispose Promise，逐项尝试每个 session/storage，保序聚合失败。`:45-55/76/119` 合流在途创建、停止新 get、等待创建回滚后再释放资源树，不允许迟到发布节点。creating Map 仅保存本地在途资源 Promise，不是业务账本。

B 唯一 writer 已修复 `SopAgentLoop.ts:255-263` 外层 nodeSessions/runner 清理，逐个尝试、聚合并缓存同一释放 Promise；A 实读源码及其原定向测试，并独立运行该单案通过。A 没有编辑 B 文件。

## 本轮证据

全部命令使用 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`，workdir 为本 worktree。稳定目录前述 A artifact 目录。

- `before.log`：修生产前新增7案 actual exit1；五类冷未决案均 Missing expected rejection，dispose 案未聚合失败。settled 正例另因测试 t.after 先删 root 而报 cleanup ENOENT，已纠正该 fixture 清理顺序；不将其归生产缺陷。
- `affected.log`：初始候选7新案+7原load案，14/14，actual exit0。早期消息误报15已向C更正。
- `affected-final.log`：最终10新案+7原load案，**17/17，actual exit0**。命令：`node --import tsx --test tests/composition/A-sop-node-recovery.spec.ts tests/session/A-feature-load.spec.ts`。覆盖五类未决拒绝/重复读取/原日志不变/租约已释放，settled legacy冷恢复继续与子writer隔离，真实父TurnRunner未知传播零确定终态，parent mismatch不改写，创建/释放交错与整资源树多故障/重复dispose同Promise。
- `strict-final.log`：末次新增父事件断言触发本组 events 隐式 any，actual exit2，保留。补 `AgentEvent[]` 后 `strict-final-corrected.log` **actual exit0**。命令：`node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/composition/A-sop-node-recovery.spec.ts`。
- scoped `git diff --check` actual exit0；HEAD未改变。

旧审查探针保持原内容，并已复制到稳定 `A/original-audit-probe.mts`；新正式测试针对修复后的行为，不把旧探针的缺陷断言改成虚假 green。无真实provider调用、无shared输出构建、无commit/push，原dirty lock未触碰。当前其他组并行 dirty 只读保留。

### 独立复核与跨 owner 复验

- C 实读候选 diff，独立实际运行最终 `A-sop-node-recovery.spec.ts` **10/10 actual exit0**，稳定 `C/A-independent.log`，A 已实读。C 复签未决拒绝/原 unknown 保留、legacy settled 不补 scope、父未知不保存确定终态、身份不改写、创建/释放交错和整资源树聚合/同 Promise。该复核不外推真实 provider/crash。
- `A/node-cold-sidecar.log`：A 按 B 交接独占运行原 `tests/composition/sop-node-session-e2e.spec.ts` 的 `Gateway restores real` 四案，**4/4 actual exit0**，exec session48970已实际退出。正式 Gateway 与真实 stdio/TCP sidecar × awaiting_user/handoff + restart，模型为本地确定性 HTTP fixture；保父子独立 writer、node model pin、旧节点历史不增和单最终结果，不冒外部 provider。
- `A/outer-dispose.log`：命令 `node --import tsx --test --test-name-pattern='B disposal attempts both original owners' tests/sop/protocol-remediation-B.spec.ts`，**1/1 actual exit0**。生产 `SopAgentLoop.dispose()` 两端故障 injection 均尝试，按 nodes/runner 保两错误且重复调用同 Promise。B 混合首轮另项失败与本单案分开，A不据单案替B整组验收。
- C 另独立实际运行同一外层 disposal 单案，`C/B-outer-dispose-independent.log` **1/1 actual exit0**，A 已实读；C 对 A-INT-DISPOSE-01 的 node 内外两 owner 边均实际复签，不据此宣称 B HTTP 全批通过。

结论：`A-INT-RECOVERY-01` 与 `A-INT-DISPOSE-01` 已在本地确定性合同与受影响 sidecar 回归范围修复；C 独立签 node 内，B 外层由原 writer 实施且 A 定向验证。原审查的 manifest/领域实体完整历史、真实 crash/OS 资源故障/外部副作用重复等未证范围仍保留，不宣称12项全闭环或产品部署通过。A精确写集保持本文件及前述两生产一测试四路径，后续协调负责总验收。
