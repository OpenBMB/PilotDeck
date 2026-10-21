# standalone_alpha1 真实集成

用户授权离线自主决策、必要本地提交/merge及验收；不push/发布/部署。当前checkpoint 8c3798390，真实merge源ce150d95a481f67f38d952d9a5182f45a3dd043d，merge已启动尚未提交。原pnpm-lock无关dirty已专用stash并备份 /Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/original-dirty-pnpm-lock.yaml 与original-lock.patch；协调独占恢复，不得pop/修改。

## 唯一writer与执行

各组先实际get_goal，complete/null才新建本集成无预算有界goal；不得假complete。各自A–E.md登记精确文件、冲突决策、原条款/场景/证据。本轮允许直接解决本人冲突文件并git add本人明确路径，禁止git add -A、commit/merge/checkout整边、改他组文件。协调独占git merge/commit及共享lock。冲突必须同时保当前协议与源SOP/KM能力，不整边覆盖。先解决跨组编译冲突再执行独立构建/定向验收；组间直接交接。

- A：ProjectSessionFactory.ts、TranscriptEntry.ts及原session/fork/storage/Handle；核SOP节点与父持久隔离、冷恢复、operation/receipt不回退。
- B：AgentLoop.ts、SessionAgentConfigBundle.ts、SopAgentLoop.ts、SopStateStore.ts、tests/agent/loop/agent-status-projection.spec.ts；src/sop与packages/sop-runtime原运行链、ProjectSessionRuntimeBundle技能；SOP控制/等待/取消/恢复/持久owner。
- C：tools/agent-loop-parity/run.py与trace.py冲突；独立协议/实体/无第二实现核对及测试，文档矩阵；不写A/B/D/E生产。
- D：src/composition/domainPorts.ts、publicHostHttpTransport.ts冲突；KM后端/权限/作用域/原store与资源释放审查和具体修复，原sandbox/permission owner。
- E：packages/sdk/src/client.ts、ProjectRuntimeRegistry.ts、createLocalGateway.ts、ui/server/routes/modules.js、ui/src/composition/runtime.ts及三个vendor modify/delete冲突；其余SDK/Gateway/UI/KM前端/安装产品装配。源删除旧KM实现须追实际新入口，避免并留第二实现；保持当前协议。

各组只新增/更新自己的A–E.md；协调矩阵与最终报告。需要新增跨owner文件直接交接，不争抢。先最小可运行SOP/KM数据面及启动入口，零live；E统一必要浏览器/安装入口验证，现有provider上限100元累计15POST不变。保原node_modules/shared dist，独立稳定工件目录，不计算校验值、不重跑无影响green、不全仓搜bug。F1不做，Windows/旧sidecar暂缓，不新增UI/模型remote Provider功能；源现有SOP/KM产品入口属于本次集成。全部可执行集成验收完成后协调真实merge commit/总报告并删心跳。
