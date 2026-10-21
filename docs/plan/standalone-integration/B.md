# standalone_alpha1 集成 B组

基线checkpoint `8c3798390`，源`ce150d95a481f67f38d952d9a5182f45a3dd043d`，真实merge进行中。get_goal=null后已建本轮无预算集成目标。按execution-discipline及集成README执行，只暂存本人明确路径，不提交/推送/部署，不动协调独占stash/lock及shared输出。

精确冲突写集：`src/agent/loop/AgentLoop.ts`、`src/cli/SessionAgentConfigBundle.ts`、`src/sop/staffdeck/SopAgentLoop.ts`、`src/sop/staffdeck/SopStateStore.ts`、`tests/agent/loop/agent-status-projection.spec.ts`。源可见状态字段迁入原`src/agent/loop/TurnFinalizer.ts`，该原B投影owner为必要追加写集。原`ProjectSessionRuntimeBundle.ts`自动合并只读核技能修复与KM工具装配，`src/sop`/`packages/sop-runtime`沿源真实链检查，具体新缺陷先登记再改。

取舍：保当前grouped input、单ContextStore/commit及fresh plugin candidate，不恢复旧平面Loop主体；源kind/text状态投影在现有Finalizer实现。SOP保持node整persistence owner、messages/entries/savedSteer同源及续接mapping；接源PortableSopRuntimeClient/HostClient与v3 runtime state owner、v4 execution host，旧v2单独兼容，不能保整边丢新能力。Session配置同时保structured-output插件与v4不进入旧decorator。StateStore保catch诊断并接源runtime owner，不新建第二业务store。

计划最小验收：先本组无冲突/语法及Python runtime定向；全生产冲突解除后Node22显式PATH/清NODE_OPTIONS定向strict与status、portable runtime/恢复、v4 host/config/确定性execution、受本次改动影响的SOP node父子冷恢复。只用本地模型，E统一browser/安装/live。

## 实际集成与反例

五个冲突已逐段解决并精确stage，全局unmerged为空。AgentLoop保当前实现，新增可见状态字段仅改原Finalizer。SessionAgentConfigBundle保SDK structured插件并排除v4旧decorator；SopStateStore同时保catch诊断与Portable runtime owner。SopAgentLoop新catalog代码迁grouped turn，工具列表取原modules.capability.execution。按A复核，node runner解构去除父host历史commitMessage字段（窄内部结构投影，不新增公共protocol字段），再拼node persistence；messages/entries/savedSteer与续接mapping仍同源。

C发现Portable v3生命周期响应未绑定原requestId，已在原client统一先校验success/error等值；POST返回state与请求session绑定，GET同样绑定session，revision要求safe nonnegative integer且不小于expectedRevision。错响应使用SOP_RUNTIME_PROTOCOL，不当作确定4xx拒绝清intent。新增success/error错ID、错session、非法/倒退revision五个持久intent+冷重建原payload重放反例，另GET scope/revision三例。未另建业务store。

源portable新测试三处旧input.capabilities已适配当前sidecarModules及原storage/context/internal ports。v4确定性模型fixture按无tools分流标题辅助请求，不消耗root业务步。实际v4节点仍循环，定位Factory sop-v4仅stopOnStructuredOutput未装minimal下对应plugin，已交A原writer最小修复，B不跨写Factory。

## 已收证据

- Node22显式PATH、env -u NODE_OPTIONS；八个受影响测试文件strict import闭包：actual exit 0，`/tmp/B-standalone-integration-strict.log`。
- status投影、plugin skill、Portable GET3+resume10、独立HTTP Runtime真实Loop/权威状态恢复、v4 host5：21/21 actual exit 0，`/tmp/B-standalone-integration-core.log`。
- stdio/TCP × awaiting_user/handoff冷恢复四案：4/4 actual exit 0，`/tmp/B-standalone-integration-node-cold.log`；父transcript无node calls/results、node entries不重复、模型pin、wait/revision与final唯一，A/C有限复签。
- Python runtime execution/API/nesting：12/12 actual exit 0，命令`PYTHONPATH=packages/sop-runtime/src /Users/a1/Desktop/claw/openbmb/StaffDeck-final-accepted/backend/.venv/bin/python -m pytest -q packages/sop-runtime/tests/test_execution_v4.py packages/sop-runtime/tests/test_execution_api_v4.py packages/sop-runtime/tests/test_nesting.py`。
- managed v4起初因未安装包启动失败；B独立`/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/B/sop-venv`安装源runtime包及fastapi/uvicorn后，config与managed两案通过。完整v4执行命令仍待Factory修复后单案重验，不将前述green视为v4执行完成。

## 最终验收

A原writer已在Factory sop-v4共用分支显式`withLoopPlugin(base.agentLoop, "pilotdeck.structured-output")`，保minimal及已配置插件。旧未终止循环的混合command明确actual exit 1，已结束；下列当前源码独立复验替代其v4失败，未重跑无影响green：

- `SOP_RUNTIME_PYTHON=/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/B/sop-venv/bin/python node --import tsx --test --test-name-pattern='v4 Gateway' tests/sop/sop-v4-execution.spec.ts`：1/1 actual exit 0，`/tmp/B-standalone-integration-v4-execution-final.log`。真实本地Python Runtime + Gateway + execute_code批量12文件并发3 + 原Host Handle节点执行 + SDK wait/result/events；每node只见自己的invoice、12个结果、sum78均严格断言通过。未启用SOP_V4_REAL，无外部provider发送。
- 同环境`node --import tsx --test --test-name-pattern='managed v4' tests/sop/sop-v4-config.spec.ts`：1/1 actual exit 0，`/tmp/B-standalone-integration-v4-managed-final.log`。启动预备runtime、storage readiness、占用端口不接管、仅停自己child通过；初始环境缺包已由独立venv安装源包解决，无shared Python改动。

已交E当前Factory/测试修复及独立Python路径，用于其installed SDK消费者验证；源码入口通过不等于安装/browser验收。A已实际只读复签四node冷恢复，C已实际只读复签operation-bound/scope/revision/intent重放及node唯一持久writer边界。

尚未运行真实provider，安装/browser归E；不提交、不推送、不部署、不动shared dist/node_modules及协调stash/lock。B生产/测试停写，本组真实接入与定向验收完成；merge commit、安装/browser最终状态及总报告归协调/E，不能据本组结果宣称整个产品集成已完成。
