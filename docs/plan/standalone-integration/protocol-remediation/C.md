# C 独立专项与修复复签

日期：2026-10-22。工作树：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，起始 HEAD `7246f44eaadc539621889ef84ba3d648cf22dfa2`。本轮 get_goal=null 后创建新的无预算有界目标，当前 active。

## 精确写集与方案

- `docs/plan/standalone-integration/protocol-remediation/C.md`：本组登记、真实首失败/复验、12项独立复签及缺证。
- `tests/protocol-remediation/sop-node-authority.spec.ts`：将 C 原 executor/原 TurnRunner SessionEnd 反例转为正向合同断言；宿主 error 不能被 completed 候选覆盖，aborted 不得成为可重试 failed。正常 success 为同文件最小对照，资源在 finally 排空。
- `tests/protocol-remediation/legacy-km-identity.spec.ts`：原 Port + localhost HTTP，独立 import 的逻辑 operation 身份唯一；跨 Port 实例不碰撞；保持响应关联和方法前置拒绝。
- `tests/protocol-remediation/sop_cancel_contract_test.py`：原 ExecutionService + 临时 SQLite，cancel 不提前宣告运行已停止，原 lease 的结果可核对，unknown 不自动 replay。仅使用 stdlib unittest，不写 pycache/共享数据库。

稳定输出目录：`/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/C`。仅存脚本输出及跨组交付索引，不改系统或共享安装。禁止改他组生产文件/旧测试/lock/shared dist/node_modules；外部 KM 源由 D 唯一 writer。新增专项无真实 provider。

执行顺序：先以当前代码保留反例首失败；与 B/D 直接对齐既有协议字段，避免测试私造新 schema；等待各 writer 交付后实际运行独立专项并只读核生产 diff，12项按原 owner/问题 ID 逐项登记。A/D/E 各自故障复现与产品验证作为原交付证据，C 分清自己运行与只读复签；未跑/未闭环不 PASS。不要求用本次修复顺便完成所有 manifest/实体观测目标，但检查其是否受变更影响。

## 当前状态

初次专项运行时 B 生产 patch 已落，不能伪称其为未修基线：原 TurnRunner success/error/aborted 3/3、Service 取消 2/2 已通过当时断言；B 随后收紧 SessionEnd error 为 unknown（已执行效果不能只因宿主错误就允许 retry），C 已相应要求 unknown，待重验。取消专项已补原 heartbeat 通知、expiry unknown、错 token 拒绝、原 token 迟到收据核对，实际 2/2。

KM 首次 fixture 漏必须 query，被原前置校验拒绝；`initial-node.log` 保留且不计缺陷红。修正 fixture 后 `legacy-km-before-fix.log` actual1，独立三个写入仅一个 operationId，构成 C-P2-03 真实首红。`initial-cancel.log`、`cancel-contract-expanded.log` 保留实际运行；未声称旧代码通过。

独立专项当前结果：Node 4/4 actual0（`node-contract-recheck.log`）；原 Service 4/4 actual0（`cancel-contract-four.log`），包括 expiry sweep 前/后迟到回执、错 token 拒绝、双 worker 全排空、unknown 禁 retry。扩展时误把旧 case 尾部断言留在新 parallel case，造成 `cancel-contract-final.log` fixture 失败，已移回所属 case，不作为生产缺陷。聚焦 strict 首次因测试 binding.enabled 扩成 boolean 而 actual2（`strict.log`），补 `true as const` 后 `strict-corrected.log` actual0。这些中间失败均保留。

A 停写后 C 独立实际运行 `tests/composition/A-sop-node-recovery.spec.ts`，10/10 actual0（`A-independent.log`）；只读核共享恢复分类提取、unknown 原错误传播、legacy settled、创建/释放竞争和资源树聚合。D 工具候选 C 独立实际运行 `tests/tool/D-protocol-remediation.spec.ts`，6/6 actual0（`D-independent.log`）；四类派发后 unknown 保留至 canonical/recovery，前置拒绝保持原语义。C-P2-03 已读 D 的 randomUUID 生产 diff，原 response 关联不变。

## 12项复签进度

| 问题 ID | C 当前结论 | 证据/待办 |
| --- | --- | --- |
| A-INT-RECOVERY-01 | 本地候选通过 | C 独立10案含原storage冷未决零执行、原历史不改写、父TurnRunner保unknown；非真实crash/provider验收 |
| A-INT-DISPOSE-01 | 本地合同通过 | C独立node资源树10案及B外层单案1/1，B最终9案也含外层samePromise/aggregate；A已交正常stdio/TCP4案 |
| B-P1-01 | 本地合同通过 | C独立Service4案及B最终原HTTP Runtime+Host9案，取消pending→心跳abort→原completed结果保存，错token拒绝、unknown禁重放 |
| B-P1-02 | 本地合同通过 | C原TurnRunner3案及B原Host/Runtime；error/aborted、缺确认结果和Runtime拒收候选均unknown，禁retry；正常success保原事实 |
| B-P2-03 | 本地合同通过 | C独立B最终专案含原严格client/server新request幂等，revision0；只映射重放requestId、不放松身份校验 |
| C-P2-03 | 本地独立专项通过 | 原Port跨实例operation唯一、方法前置拒绝、响应错配拒绝/无重放 |
| D-P1-01 | 本地独立专项通过 | 原工具到canonical的6案，C实际执行；权限全矩阵非本项验收 |
| D-P2-01 | 最终候选通过（限定） | C已只读核 E `final-web-02`：两 Web 入口共享同一 250ms budget，约254ms返回普通503，不误报 unknown；真实远端服务与部署仍未验收 |
| D-P2-02 | 隔离 wheel 通过 | C 独立运行 D wheel 的 `test_protocol_cancel_drain.py` 4/4 actual0；D source 15/15、wheel安装版16/16，site-packages import已核。无生产库/provider |
| E-P1-01 | 产品候选通过 | C只读legacy-browser-final与alias-final：默认旧选择及显式 knowledge-core兼容均走legacy页面，模块请求200、无core501；owner为协议fixture，非真实StaffDeck服务 |
| E-P1-02 | 产品候选通过（限定） | C只读E最终web结果：发送前普通503，dispatch后/半body均result_unknown、retryable=false、单次写，readOnly/身份拒绝不写；同预算约254ms。fixture非真实KM engine |
| E-P1-03 | 产品候选通过（限定） | C只读final-faults/ws-disconnect与SOP product：SDK/WS发送后unknown保requestId/operation/recovery，查询普通transport，发送前拒绝不误unknown；新wheel v3管理浏览器 passed，确定性model/fixture，非真实provider |

12项的本地修复和受影响隔离产品证据已基本收齐；真实 StaffDeck/KM 远端、真实 provider、生产部署与完整实体观测/manifest 仍缺证，故 C 不把全局协议标 PASS。完整 manifest/领域 entity→共享 sink→统一查询仍是原缺证：本次沿原状态 owner/投影/通用记录链修改，不新建领域历史或第二查询库，也不扩大本轮范围。

## 追加独立证据

C 独立运行 B 最终专案：`env -u NODE_OPTIONS SOP_RUNTIME_PYTHON=/Users/a1/Desktop/claw/openbmb/StaffDeck-final-accepted/backend/.venv/bin/python /opt/homebrew/opt/node@22/bin/node --import tsx --test tests/sop/protocol-remediation-B.spec.ts`，**9/9 actual0，零skip**，`B-independent-corrected.log`。子进程 PYTHONPATH 指向当前工作树 packages/sop-runtime/src，使用临时库，运行环境未修改。B 交付的17/17、Python13/13、strict0为B执行，C已读日志，不冒重复执行。

首次使用交接中错误的20261022/B/sop-venv路径造成ENOENT，`B-independent-final.log` 为7pass/2fail actual1。C在收回实际exit前误发9/9消息，已直接向B撤回，保真实失败后检查既有环境并重跑。B后确认原HTTP环境实际在20261021/B；C成功重跑使用另一已存在且B也使用的上述backend环境，不混写首失败。

原C审查三个 `/tmp` probe 已原样复制到本组稳定artifact，保旧缺陷断言作为历史反例，不改成虚假green。本轮新增专项断言修复后的合同。A正常stdio/TCP×awaiting_user/handoff冷恢复4/4由A执行，C已读 `A/node-cold-sidecar.log`，不重复跑，也不外推真实provider/crash。

## 可重复命令

cwd 为指定 PilotDeck 工作树；均不生成 shared dist，不调用真实 provider：

```sh
env -u NODE_OPTIONS /opt/homebrew/opt/node@22/bin/node --import tsx --test tests/protocol-remediation/sop-node-authority.spec.ts tests/protocol-remediation/legacy-km-identity.spec.ts
env PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=packages/sop-runtime/src python3 -B tests/protocol-remediation/sop_cancel_contract_test.py
env -u NODE_OPTIONS /opt/homebrew/opt/node@22/bin/node --import tsx --test tests/composition/A-sop-node-recovery.spec.ts
env -u NODE_OPTIONS /opt/homebrew/opt/node@22/bin/node --import tsx --test tests/tool/D-protocol-remediation.spec.ts
env -u NODE_OPTIONS SOP_RUNTIME_PYTHON=/Users/a1/Desktop/claw/openbmb/StaffDeck-final-accepted/backend/.venv/bin/python /opt/homebrew/opt/node@22/bin/node --import tsx --test tests/sop/protocol-remediation-B.spec.ts
env -u NODE_OPTIONS /opt/homebrew/opt/node@22/bin/node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --esModuleInterop --target ES2022 --module NodeNext --moduleResolution NodeNext --jsx react-jsx tests/protocol-remediation/sop-node-authority.spec.ts tests/protocol-remediation/legacy-km-identity.spec.ts
```
