# D 组实际集成

基线为协调 checkpoint `8c3798390`，merge source `ce150d95a481f67f38d952d9a5182f45a3dd043d`。实际 get_goal 返回 null 后创建本次有界无预算集成目标。仅解决本人冲突，不操作原 lock stash/备份，不提交、merge、push 或部署，不调用 live provider，不写共享 dist/node_modules。

## 精确写集与冲突取舍

- `src/composition/domainPorts.ts`：保留当前 assertBinding/validateExternalContract 和原 module-http-v2/authority/result_unknown；同时接源 knowledge-core/v1 REST adapter、共享能力协商/操作映射、调用取消信号。校验先于 adapter 分支，不通过整边覆盖绕开当前合同。
- `src/composition/publicHostHttpTransport.ts`：保留当前 JSON parse 日志、principal 必需字段校验和显式字段投影；接源无 StaffDeck employee 的 PD principal，保留原 stream abort/drain/finally 清理。principal 只投影 pilotDeckUserId/tenantId/actorUserId/可选 agentId。
- `tests/composition/knowledge-core.spec.ts`：补源取消测试 fixture 的 implementationId/transport；新增声明拒绝、缺凭据/SD authority 拒绝及实际写请求断连一次、不重试/result_unknown 测试。
- `tests/composition/knowledge-agent.spec.ts`：管理用例 fixture 补 implementationId/transport，适配保留的声明校验。
- `tests/composition/public-host-km-principal.spec.ts`：实际 HTTP 验证原 principal 投影剔除附加字段且保 agentId。
- `tests/composition/http-module-runtime.spec.ts`：既有 import-disconnect fixture 与 manifest 补合同必需 query；不弱化生产校验。
- 本文档。仅这些精确路径由 D stage。

新 REST adapter 发送后若 fetch/响应 body 读取失败，源代码原来只抛普通异常，丢失当前 unknown 合同。D 在本人 adapter 的实际 dispatch/read 边界补 MODULE_ABORTED/MODULE_TIMEOUT/MODULE_TRANSPORT_UNAVAILABLE 与 outcome=result_unknown，保留 AbortError/TimeoutError 名称及 cause；不修改 DOMException 只读 code、不重试、不把前置声明/凭据/作用域拒绝标 unknown。HTTP 明确失败仍带实际 status。

## KM 唯一 Owner 与作用域

runtime 入口为 createKnowledgeModulePort → createIndependentKnowledgePort → knowledgeCoreCapabilities/knowledgeCoreRequest；与浏览器代理共用 `knowledgeCoreOperations.mjs`，不新增 store/registry。原 binding.methods、readOnly、spaces 白名单、能力开关、身份参数拒绝、编辑 revision 及 SD authority 不可移交规则保留。旧 staffdeck.knowledge/v1 保留原 module-http-v2 owner。

`localKnowledgeRuntime.mjs` 只拥有自身 spawn 的 knowledge_core.cli 子进程、日志和 .runtime-lock；数据库参数为 dataDirectory/knowledge.sqlite。已读其占用端口拒绝、启动失败/取消 stop、SIGTERM/必要 SIGKILL 等待、日志和 lock 释放；不接管既存外部服务。

E 给出的实际 backend 为 `/Users/a1/.codex/worktrees/standalone-alpha1-20261013/StaffDeck/knowledge_core`。D 只读 `src/knowledge_core/cli.py`、`runtime.py`、`kernel/runtime.py`、`kernel/api.py`：CLI→Runtime factory→KernelRuntime，唯一 engine/Content/Tasks/Evidence/Search/module plugins，initialize 持 DatabaseLock/recover tasks；API 从 identity principal 推导 tenant，拒绝调用方身份，Kernel authorize 检查 permissions 及 space/catalog/version；lifespan finally 调 close，等待 executor、逆序 plugins close、engine.dispose 和 lock.close。PD 不复制此存储。export 的 `products/pilotdeck-staffdeck-sop/scripts/independent-services.mjs` 由显式 knowledgeRoot 复制外部原源码，不在 PD 并留第二 KM backend。实际安装 venv/import/SQLite/重启和浏览器证据由 E 统一交付；本组 HTTP fixture 不代替真实 backend 存储验收。

## 实际验证

稳定工件根：`/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/D/`。所有 Node 命令均清 NODE_OPTIONS 并使用 Node22，未构建 shared dist。

- `km-transport.log`：实际 exit0，79/79、0fail/0skip。范围为 knowledge-core、knowledge-core-operations、knowledge-modular、knowledge-public-read、public-host-km-principal、E-phase1-public-host-lifecycle、local-knowledge-runtime。覆盖独立 scope/disabled capability/readOnly、超时/取消、原公开账户读链、HTTP 断连/无效响应/流清理、本地 KM 端口/启动失败/取消/子进程环境和 lock 释放。
- 随后 adapter unknown 和新增断言变更后 `km-integration-final.log`：实际 exit0，13/13、0fail/0skip，knowledge-core/knowledge-agent/public-host-km-principal。包含真实 socket 写请求已接收后断连，writes=1、result_unknown；编辑 revision/space/管理权限与 principal 投影通过。未为新增变更重跑无关已绿用例。
- `domain-regression.log`：精确选五个旧 domain 场景，4pass/1fail；失败是旧 import fixture 缺必需 query，实际发送前被正确拒绝。补 fixture+manifest 后仅单跑该失败例，`domain-disconnect-final.log` 实际 exit0、1/1；其余四例不重复运行。不能将初轮记为5/5。
- 本人精确路径 `git diff --check` 实际 exit0。两个生产冲突已按精确路径 git add 标记解决。

初轮检查时 B 的生产冲突未清空，因此未提前联合编译；随后实际 git 未合并路径清零才执行本组 focused strict。首轮 exit2 仅测试 fixture 缺 ExternalModuleBinding 必需 enabled/manifestPath/callPath，原失败保留 `focused-strict-fixture-metadata.log`；补实际契约字段后 `focused-strict.log` exit0（noEmit/strict/NodeNext/ES2022，仅两生产文件和四测试入口）。最后 fixture 字段变更的三个受影响场景单跑 `km-fixture-metadata-final.log` exit0、3/3，不重复无关 green。未写共享构建输出。

C 已实际只读 domainPorts 与新增 socket 测试，有限签认前置 guard、单次 fetch、dispatch/body-read unknown 和无重放，未重复本组测试或冒真实 KM store。最终本人7个精确路径已stage、scoped whitespace exit0，D 本组冲突接入及最小验收完成；已把最终 domainPorts unknown 修复交 E 纳入产品 snapshot。整体构建、安装、真实 KM SQLite 重启持久化和浏览器验收由 E/协调统一交付，不能由本组通过推定。

## E 最终 KM 产品只读有限复签

E 交付后，D 实际只读稳定 `E/km-product-complete/report.json`（status=passed）、`E/product-km.mjs` 断言、`E/km-product-complete/instance-AIwgKb/pd.log` 和 `data/service.log`，未重跑产品。注意 pd.log 在 instance 子目录，不在 report 同级。

安装的 `E/km-venv/lib/python3.14/site-packages/knowledge_core-0.1.0.dist-info/direct_url.json` 指向外部原 dist/knowledge_core-0.1.0-py3-none-any.whl，为 archive 安装、无 editable 标志；D 用该 `E/km-venv/bin/python -B` 实际只读 import，确认 `knowledge_core.__file__` 位于该 venv 的 site-packages。已读安装包 kernel/runtime.py/API lifespan，原 engine/Tasks/Content 与 close owner 保持。

该次实例实际数据库为 `/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/E/km-product-complete/instance-AIwgKb/data/knowledge.sqlite`。脚本实际断言第二 startLocalKnowledgeRuntime 拒绝 already managed；由原 supervisor start-built 启动，经 PD proxy 建库/导入，任务 succeeded 后 query(use_model:false)有 chunks，正常退出后 KM health 不响应；同 supervisor 重启读同 documentId，再由 PD CLI server 启动同库读同 documentId，三次正常退出均检查 KM 不响应。report 三段结果均为 `kdoc_fad4df8060cd4808804bb52e3539be85`；service.log 对应三个 server PID 的 Application shutdown complete/Finished server process，不只依赖报告标签。

D 另用 sqlite3 mode=ro 实际读取现存库：上述文档 status=ready，导入任务 `kjob_ab7b42d559294b8ca51c4d6fc2313be6` status=succeeded 且 document_id 匹配；数据库仍存在（208896 bytes），managed .runtime-lock 已不存在。只读检查不启服务、不改库、不发送 provider。浏览器 desktop/mobile 及 pageErrors=[] 已见报告/脚本，D 不重复其视觉验收。

在原 KM store/runtime、重复 managed owner 拒绝、正常退出清理、supervisor 重启及 CLI 同库持久恢复范围，D 未发现阻止签收的问题，可作为 E 真实产品联合证据。有限复签不覆盖强杀/断电/任意并发故障、正式部署或完整浏览器视觉验收；不把此前 HTTP fixture 代替本次真实 SQLite 证据。
