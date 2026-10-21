# B 协议缺口修复

基线7246f44ea；2026-10-22实际get_goal=null后创建本轮无预算有界修复目标。按README唯一writer执行，不commit/push/provider，不动原dirty lock/shared dist/node_modules。

精确生产写集：`packages/sop-runtime/src/staffdeck_sop_runtime/execution_v4.py`、`packages/sop-runtime/src/staffdeck_sop_runtime/api.py`、`src/sop/execution/SopExecutionHost.ts`、`src/sop/execution/createSopNodeExecutor.ts`、`src/sop/execution/SopExecutionClient.ts`、`src/sop/staffdeck/SopAgentLoop.ts`。必要回归写集：`packages/sop-runtime/tests/test_execution_v4.py`、`tests/sop/sop-v4-host.spec.ts`及新增`tests/sop/protocol-remediation-B.spec.ts`、`packages/sop-runtime/tests/test_protocol_remediation_b.py`。本组报告仅本文件。SopNodeSessions归A，Gateway/SDK/Web归E，C独立专项先登记不抢写。

方案：B-P1-01在原Runtime run保取消请求标记，停止新claim/wait resume；已leased call保原token直到排空回执，心跳通知原Host abort；无回执到lease expiry保持unknown且禁retry，原token迟到收据核对原call/attempt，不静默丢弃。保确认已完成子结果、不新建账本。B-P1-02按真实host result.type判断，aborted/未知或缺失终态保unknown，error不承认结构候选成功；不凭缺结构断言无副作用。B-P2-03重放原持久response payload时仅映射本次requestId，不放松client严格绑定。A交接外层dispose改为幂等排空所有owner并聚合失败。E unknown接缝在原SopExecutionClient区分发送前失败、发送后写结果未知，携带原operation/request/scope身份与unsafe重试语义，交E映射。

证据目录：`/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/B`。保原审查失败日志，新增最小回归记录失败→修复→通过；只用本地Runtime/HTTP/Handle fixtures与原TurnRunner，无provider。完成前交C独立复签并交E最新Python包/客户端接口做受影响产品验收。

## 最终实现

- B-P1-01：取消只停止新调度并持久`cancelRequested`；原running lease不伪造停止。heartbeat通知原Host abort，已领/在途claim均排空提交；有原worker未结算时run保持running，无回执到期则unknown禁retry。原token可迟到核对原attempt，错token仍拒，已确认结果保留，cancel后不生成foreach子执行、不推进下个节点。相同cancel请求重放原收据，最新状态由status查询。
- B-P1-02：executor仅从真实host success采纳结构业务结果；error、aborted、缺终态/结构结果都保unknown。Host收到Runtime结构拒绝时也保unknown，避免效果发生后降为failed开放业务重试。原host结果细节仍在error中；明确业务failed仍走原失败/重试路径。
- B-P2-03：v3只在返回幂等response时映射当前requestId，持久原收据不改。Portable client严格ID/session/revision检查保留；冲突payload仍拒绝且不重复转换。
- A交接：SopAgentLoop.dispose缓存同一个Promise，完整尝试node及runner两个owner，再聚合错误。节点内部清理由A实现。
- E交接：SopExecutionClient的已dispatch写调用若fetch/响应解析失败，保`RESULT_UNKNOWN/result_unknown`、原requestId/operationId/runId/scope/recovery，`retryability=unsafe,retryable=false`。本地URL/序列化/pre-aborted和query/preflight故障保原错误；确定HTTP领域拒绝保原code/details。无自动业务重放。

## 实际验证

稳定目录均为`/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/`，下表相对该目录；源码使用指定工作树当前候选，没有生成shared dist或改shared安装。

| 验证 | 实际结果 | 证据 |
| --- | --- | --- |
| B新专项9 + 原Host5 + C原TurnRunner3 | 17/17，零skip，实际exit0 | `B/focused-ts-final.log` |
| Python execution/API/新取消与v3 replay | unittest 13/13，实际exit0 | `B/focused-python-final.log` |
| Python嵌套图转换 | pytest 1/1，实际exit0 | `B/nesting-final.log` |
| 新专项及原Host strict依赖闭包 | 实际exit0 | `B/strict-final.log` |
| v4 Gateway→execute_code→隔离Host→SDK、portable recovery | 14pass+2skip，实际exit0；v4本地12文件/78总额、正常批处理/foreach/失败叶retry通过 | `B/affected-gateway-first.log` |
| v3原HTTP Runtime→原AgentLoop权威恢复、收据、wait消费 | 补设SOP_RUNTIME_SOURCE后1/1、零skip、实际exit0；上行跳过的本地v3案已补验 | `B/portable-runtime-final.log` |
| A本轮原stdio/TCP×awaiting_user/handoff重启恢复 | A执行4/4实际exit0，B已实读 | `A/node-cold-sidecar.log` |
| 外层dispose独立复核 | A与C各自1/1实际exit0；B未冒称自己执行 | `A/outer-dispose.log`、`C/B-outer-dispose-independent.log` |
| 最终runtime wheel | 停写源码隔离复制后uv build实际exit0，无shared安装修改 | `B/wheel-build.log`、`B/wheels/staffdeck_sop_runtime-0.1.0-py3-none-any.whl` |

TS命令：Node22 PATH前置，`node --import tsx --test --test-timeout=30000 tests/sop/sop-v4-host.spec.ts tests/sop/protocol-remediation-B.spec.ts tests/protocol-remediation/sop-node-authority.spec.ts`。实际HTTP用`SOP_RUNTIME_PYTHON=/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/B/sop-venv/bin/python`，不是20261022新目录。Python unittest用既有`/Users/a1/Desktop/claw/openbmb/StaffDeck-final-accepted/backend/.venv/bin/python`与当前sop-runtime/core PYTHONPATH，默认app DB显式置/tmp，未触碰业务库。

首失败保留：`B/focused-ts-first.log`15pass1fail，HTTP断言从status.calls读取完整result但原status本来只投影字段；修为原公开sop_result实际核output={committed:true}，未删除结果断言。`B/focused-python-first.log`为旧隔离venv缺httpx2导致TestClient import错误，换既有可用环境后13/13。`B/strict-first.log`为新增测试Object.assign私有field交叉类型错误，修测试注入cast后strict0。原缺陷审查脚本与日志完整复制到`B/baseline/`，其exit0表示缺陷行为复现，不能记业务通过。C新专项首跑在修复后，不能声称baseline红。

当前C独立末验：首回报9/9已撤回，实读`C/B-independent-final.log`为7pass2fail/exit1，两个HTTP因误指20261022不存在python产生ENOENT。C保首失败，改用已确认具uvicorn的既有StaffDeck-final-accepted/backend/.venv/bin/python和当前源码后，`C/B-independent-corrected.log`实际9/9、零skip、exit0，B已实读。覆盖真实HTTP Runtime+Host、严格v3 client、未知fallback及外层清理，C已给B三项和外层本地合同有限复签。C此前原Service四案和原TurnRunner三案绿由C负责记录，B不冒称执行。

状态：B实现、原反例修复后复验、受影响最小回归和C独立有限复签完成；生产候选已停写并交E冻结安装候选（最终产品验收由E报告）。无commit/push/deploy/provider调用。真实provider用例保原skip；Windows、Linux/nsjail、完整RuntimeEntityStore/observability/跨进程deadline仍非本轮B验证结论。
