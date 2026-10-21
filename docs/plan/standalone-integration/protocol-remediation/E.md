# E 协议修复

状态：complete。E 实施与独立产品验收完成，生产停写，C 已正式完成最终有限复签、无待修 E 具体项，协调会话确认可完成本组 goal；整体12项由协调会话收口。get_goal 实查 null 后创建本轮有界无预算 goal。基线 7246f44ea；保原 dirty lock、共享输出和其他组写集，不 commit/push/provider。

## 精确写集与方案

- E-P1-01：恢复合并前真实 legacy UI owner adapter，不另造知识存储。恢复 `ui/src/composition/modules/staffdeck-knowledge.tsx` 和 `staffdeck/vendor/{KnowledgePage.tsx,KnowledgePageHost.tsx,knowledge-host-adapter.tsx,FormalKnowledgeGraphModel.ts,FormalKnowledgeGraphVisualization.tsx,KnowledgeGraphCanvas.tsx,KnowledgeGraphCanvas.css}`；`scripts/generate-frontend-modules.mjs`、`ui/src/composition/assemble.ts` 选择真正 legacy frontend。`ui/src/composition/modules/knowledge-core.tsx` 保兼容承诺并按实际 binding 委托原 legacy 页面，补 iframe 项目 header。
- E-P1-02/D-P2-01：`ui/server/routes/knowledge-core.js`、`ui/server/routes/modules.js`，新增内部 `ui/server/knowledge-request-outcome.js`，两 core 出口一次 signal 覆盖 discovery、dispatch、body；仅 mutation dispatch 后断连保 result_unknown、操作身份/查询线索，前置拒绝不伪 unknown，不重放。原 legacy 权限/身份验证保留。
- E-P1-03：实际只改 `packages/sdk/src/transport.ts`。原 Gateway 结构化 code/details 可透传，无需改 Gateway/client/types；B 独占 `src/sop/execution/SopExecutionClient.ts` 并提供 unknown 接缝，E 不写。
- E 报告为本文件。聚焦反例、构建、包外安装和浏览器工件写 `/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/E`；新仓库测试由 C 登记/唯一新增，E 不抢写。

## 实现与判据

E-P1-01：恢复父提交 `7246f44ea^1` 的真实 legacy 页面及 adapter，入口仅补 named exports。generator/assemble 根据原合同默认选 `staffdeck.knowledge`，显式 `knowledge-core` 保兼容并按运行时 binding 委托 legacy。运行时装配首次尚未就绪时读取原 capabilities 后再渲染，失败接入已有 UI 日志；`/knowledge/new` 委托原新增页。core iframe 请求补原项目 header。未另造知识后端/store。

E-P1-02/D-P2-01：两 Web 出口一次创建原 deadline signal，并贯穿 discovery、dispatch、body。序列化、身份/readOnly/能力拒绝与 pre-abort 保普通错误；mutation 即将 dispatch 后发生异常，返回503 + RESULT_UNKNOWN/outcome/result_unknown，retryable=false，并提供原方法、已有资源标识与查询原 owner 指引。correlationId 只供本次出口关联，未伪称外部 owner 操作收据或幂等键。未自动重放，无新增 owner 查询 API。两错误出口复用现有日志 helper。

E-P1-03：B Client 的 RESULT_UNKNOWN 经过原 Gateway 透传，SDK 映射 public requestId。WS mutation send 成功后的断连或响应超时保持 unknown；未发送失败和纯查询保持原 transport/timeout 错误。原 requestId/runId/recovery 保留且不建议 retry。未改 SOP owner、幂等 ledger、取消排空责任。

## 最终候选与安装

工件根 `/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/E`，下文工件路径均相对此根。最终候选 `candidate-final`，`candidate-final-snapshot.json` 记录基线和 dirty，`candidate-final-updates.json` 记录最后两个现有日志接入增量；`final-evidence.json` 实读核对 A/B/D 与 E 19个关键生产文件和候选内容相同。原生产文件停写后才接收候选；首次 candidate-01 不当最终证据。

- B 最终 wheel：`/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/B/wheels/staffdeck_sop_runtime-0.1.0-py3-none-any.whl`。
- D 最终 wheel：`/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/D/wheels/knowledge_core-0.1.0-py3-none-any.whl`。
- `uv venv` 后分别 `uv pip install --python E/{sop-venv,km-venv}/bin/python <wheel>`，actual0。`installed-imports.json` 确认 PYTHONPATH 空时分别从 E 独立 site-packages 导入，无源码覆盖。SOP Python3.11，KM Python3.14。
- 仅候选内生成 dist/UI、SDK tgz 与外部 consumer 安装；共享 node_modules 仅读，候选 sqlite 指向前轮已独立编译的 Node22 addon。原 dirty lock、共享 dist/安装不改。Node22 PATH 显式传入各子进程。

## 实际验证

| 判据 | 本次结果与证据 |
| --- | --- |
| 生产构建/包外安装 | `build-final.mjs`：final-memory-build、final-core-build、final-sdk-build、final-sdk-pack、final-sdk-install、final-ui-types 均actual0；每步有同名log/exit.json。SDK tgz装入 E/consumer；core按production-only tsconfig.integration构建 |
| E原故障 | `final-faults.log` actual0，原router→B Client→真实WS Gateway→public SDK；两个SOP mutation写后断连保原requestId/operation/scope/recovery且禁retry，owner查询仍可用。owner为HTTP故障fixture，不当真实engine持久性证明 |
| 两Web出口 | `final-web-02.log` actual0，`final-web-results.json`：发送前零写普通503，发送后/半body每调用恰好一写且unknown；readOnly/错身份403无写；discovery160ms+query160ms在同一250ms预算约254ms返回普通503，不误报unknown |
| SDK传输边界 | `final-ws.log` actual0：WS已发SOP mutation后断连unknown/原requestId/no retry；纯查询普通transport_error；未连接send失败不标unknown |
| legacy adapter回归 | `final-legacy-adapter.log` actual0，原frame/clients + 父提交adapter定向27/27；父提交测试仅放候选，不抢写C测试 |
| 默认legacy browser | `legacy-browser-final/report.json` passed：实际generator+Vite构建完整应用、原modules router、desktop1440/mobile390和/new上传入口；目录文档/module-http-v2调用200、错用户403，浏览器全部module请求200，无core请求/iframe/pageerror |
| 显式兼容browser | `legacy-browser-alias-final/report.json` passed，同样实际应用显式frontendModule=knowledge-core+旧合同，仍走原legacy页面且无core501；两套browser均为协议owner fixture，未验真实StaffDeck后端，fixture不供shellWS所以顶部连接重试不能算Gateway缺陷 |
| 新KM wheel真实产品 | `km-product-final-02.log` actual0、`km-product-final/report.json` passed。原Web supervisor管理新安装KM：创建space/base、上传、job succeeded、use_model:false词法检索；desktop/mobile可见真实文档且无pageerror；停止宿主KM停止、supervisor重启SQLite同document，再CLI启动同库读取同document并排空退出 |
| 新SOP wheel+包外SDK | `installed-sop-v4-final.log` actual0、1/1零skip。候选原v4 Gateway/Host/Client+新wheel+consumer安装SDK：12附件batch、每节点隔离输入、总额78、events/result/wait完成。模型为确定性provider注入，无真实provider；只选择非real测试，未把real skip算通过。测试副本只移除PYTHONPATH并切包外SDK，放候选E-installed-v4.spec.ts |
| 新SOP wheel管理browser | `sop-product-final/report.json` passed、log actual0：原Web supervisor+Gateway、新wheel v3 API、实际frontend profile构建；JSON导入、发布、reload持久化、版本查看，desktop/mobile无pageerror，15条相关management/capabilities请求均200 |
| 最终日志增量 | `final-ui-types-02.log` actual0、`final-web-02.log` actual0，后者实际输出knowledge.request日志并保持上述unknown/预算行为。最后UI build由sop-product-final实际执行，均使用最终生产候选 |

全部产品脚本的 finally 关闭浏览器/子进程并收回exit。已实际查看两套legacy、KM、SOP桌面/手机PNG；真实KM/SOP页面可见，未以进程启动代验收。

## 首失败与边界

`ui-typecheck-01.log` 首次默认配置遇共享 React18/19 types 冲突及新page props类型错误；props已改page contribution闭包，React18 paths只在候选integration配置固定，UI类型最终0。未宣称原共享依赖默认全仓tsc通过。原full modules router plain-node探针首次因源码 .js→.ts解析失败，改原tsx loader后通过，不算生产缺陷。`km-product-final.log`/exit.json保留首次工件脚本无法解析yaml的actual1；脚本改为经候选createRequire解析依赖，`km-product-final-02.log`才是真实通过。初版legacy fixture漏model_catalog port操作导致501已保留旧report，最终两browser修fixture并强制所有module响应200。旧结果不覆盖首失败。

无真实provider、真实StaffDeck远端、生产部署、Windows/Linux/nsjail或真实crash故障验收。本轮未补全全领域manifest/实体观测证据，仍沿原owner/store，不能凭本轮产品绿声明完整模块化或总体12项通过。C独立专项由C执行并在C.md复签，E不冒称重复运行。两个历史catch helper路径的用户批准保持有效，现有helper已在桌面checkout；本轮没有把全量日志历史任务扩入协议修复写集。

## 复现

在E工件根，所有Node命令使用 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`：

```sh
node build-final.mjs
node run.mjs final-web-02 candidate-final --import tsx ../final-web-regression.mjs
node run.mjs final-faults candidate-final --import tsx ../final-faults.ts
node run.mjs final-ws candidate-final --import tsx ../final-ws-disconnect.ts
E_CANDIDATE=candidate-final E_LEGACY_OUTPUT=<new-dir> node run.mjs <new-log> candidate-final --import tsx ../legacy-browser.mjs
E_CANDIDATE=candidate-final E_LEGACY_ALIAS=1 E_LEGACY_OUTPUT=<new-dir> node run.mjs <new-log> candidate-final --import tsx ../legacy-browser.mjs
E_BUILD_KM_PROFILE=1 PYTHONPATH= KM_LOCAL_PYTHON=<E/km-venv/bin/python> KM_LOCAL_EVIDENCE=<new-dir> node run.mjs <new-log> candidate-final ../product-km.mjs
PYTHONPATH= SOP_RUNTIME_PYTHON=<E/sop-venv/bin/python> E_SOP_EVIDENCE=<new-dir> node run.mjs <new-log> candidate-final ../product-sop.mjs
SOP_RUNTIME_PYTHON=<E/sop-venv/bin/python> node run.mjs <new-log> candidate-final --import tsx --test --test-name-pattern='v4 Gateway' tests/sop/E-installed-v4.spec.ts
```

产品profile顺序执行，各自重建candidate UI，避免互相覆盖。构建及安装的已存命令详见每个exit.json；不在原工作树执行构建。
