# D组 F2–F4任务

负责F2 load权限重新建立/MCP原绑定与失败清理，F4 server认证/project/skill scope、原执行资源释放。沿原权限/MCP/执行world文件唯一writer，与E明确可信配置和拒绝入口（不从Card授予权限）。验证错scope/project/凭据拒绝、allow/deny和load后权限、server断连/取消/关闭资源；已有Linux资源green复用，Windows暂缓。不为配置探查输出密钥；不改共享系统权限。

## Writer 与接缝

基线 e109f3657；本组有界 goal 已创建，不设预算。沿 execution-discipline 实施，不修改 shared dist、node_modules、dirty lock，不发 live provider 请求。

| 文件 | 归属与动作 |
| --- | --- |
| `src/permission/A2AServerScope.ts`（新增） | D：可信 server token/project/skill scope helper，E server 直接注入 |
| `src/permission/A2AServerPermissionBridge.ts`（新增） | D：scope + 原 Gateway 互动 binding/live permission，无第二 pending store |
| `tests/permission/D-feature-server-permission.spec.ts`（新增） | D：可信请求 allow/deny、错 scope/过期 request/关闭 deny |
| `src/gateway/permission/GatewaySessionPermissionRuleSetRegistry.ts` | D：load 当前配置与旧会话记忆授权隔离 |
| `src/mcp/runtime/SessionMcpRuntimeRegistry.ts` | D：原 MCP 生命周期/失败清理，按反例必要修改 |
| `src/sandbox/SessionExecutionLease.ts` | D：原执行资源释放，按反例必要修改 |
| `tests/permission/D-feature-server-scope.spec.ts`（新增） | D：凭据、project、skill 与配置拒绝 |
| `tests/gateway/D-feature-load-permission.spec.ts`（新增） | D：load 新权限、旧 grants 隔离与当前 deny/ask |
| `tests/gateway/gateway-session-permission-rule-set-registry.spec.ts` | D：原断言改为配置快照语义，保留 generation 隔离检查 |
| `tests/mcp/D-feature-recovery-lifecycle.spec.ts`（新增） | D：重建/失败/关闭只释放对应 runtime，含并发释放 |
| `tests/fixtures/D-feature-mcp-server.ts`（新增） | D：真实官方 MCP stdio 子进程，验证恢复换代后原进程退出与新绑定可用 |
| `tests/cli/D-feature-acp-load-resources.spec.ts`（新增） | D：真实 LocalGateway load 重建权限/MCP、旧 stop 等待和失败回滚 |
| `tests/adapters/a2a/D-feature-server-resources.spec.ts`（新增） | D：真实 HTTP server + LocalGateway 原权限 bus/执行world/scope 与关闭资源断言 |
| `tests/tool/session-execution-entities.spec.ts`（只运行已有定向用例） | 原测试已覆盖创建中关闭与释放幂等，本轮无新反例前不重复新增 |

E 唯一写 Registry/createLocalGateway/ACP adapter/Bundle/server。A 唯一写原 Factory/Transcript/ContextStore/Observation；D 不新增恢复 store 或替代 runtime registry。

F2：A 先验证原 session/cwd/project/native 兼容；E load 经原 `prepareAcpSession` 重新获得当前权限/MCP。旧 permission pending/remember grants 与旧 runtime 不从历史恢复。若同进程重载，必须先原 `closeSession` 完成释放再 prepare；失败由原 close/资源 bundle 清理。D 向 A/E 直接交接。

F4：`createA2AServerScope({token, projectRoot, skills})` 创建可信配置快照；`authorize({authorization?, projectRoot?, skillIds?})` 校验 Bearer、project 真实路径精确匹配、skill 子集；不从 Card 授权。E 在各方法及 stream 入口调用；未提供的 project/skills 采用固定配置。ACP SDK 2.0.0 / A2A reference SDK 1.3.0 沿 C/E 合同，不当作协议版本。

`createA2AServerPermissionBridge({scope,gateway,sessionKey,authorization,skillIds?})` 使用原 `reconnectInteraction`，返回 `binding` 供 submitTurn 的 canPrompt/interactionBinding。`list(request)` 和 `decide(request,{requestId,decision})` 每次校 scope，再读原 live permission 并送原 `permissionDecide`，始终 remember:false，禁止普通文本或 metadata 任意 grant。公开 profile 为 INPUT_REQUIRED + 显式 metadata permissionDecision；task→session 归属必须先由 A/E 原事实确定。`close()` 等待在途决定、deny 剩余原 pending、disconnect，失败继续报错；E 随后仍须走原 exact run abort/close 释放执行资源。SSE 断开不等同 task 取消，保等待由 followup 回答。

## 最小门禁

1. Scope：错/缺 token、错 project、symlink 到外部、错 skill 拒绝；合法配置通过；错误不含凭据；配置变化不扩大已创建 scope。
2. Load：同 key 关闭再 acquire 不继承旧 remember grants，当前 allow/deny/ask 生效；旧 lease 释放不删除新 generation。
3. MCP：替换 runtime 与旧 runtime 各自释放；并发关闭等待同一 stop 完成；启动失败且 cleanup 成功才资源清零；stop 失败保留 tracking/失败，不冒充释放完成。
4. Execution：创建过程中 release 等待原 handle.dispose；关闭后不再 acquire；重复 release 复用完成边界；stop/release 的失败可见。
5. E 集成：错 token/project/skill、load 重确认与失败清理、server disconnect/cancel/stop 由真实入口验证。复用已有 Linux 委托资源 green，Windows 暂缓。

## 当前状态

已读 A/E 组表并直接交接，无同文件冲突。已实现 scope、权限 bridge、规则配置快照、MCP stop 完成与失败 tracking。实际 LocalGateway load、真实 HTTP server 资源、最终原入口 skill 执行范围及 cleanup failure 反例均通过。D 范围完成，F2–F4 整体包外/官方客户端/协议全能力仍由各原 owner 联合签收，不扩张本组通过范围。

工件均在 `/tmp/pilotdeck-D-feature-20261021/`：focused strict 配置/输出与 `focused-types.log`；原 second-server 启动/发现失败定向复验 `E-mcp-prepare.log` 2/2；`mcp-lifecycle.log` 7/7 含真实官方 SDK stdio 子进程换代/退出；`execution-release.log` 原创建中关闭定向 1/1。Scope 2/2、bridge 2/2、permission reload 3/3 已过。原全 tsc 独立 outDir 失败保留为并行开发态，E/B 新项与旧 typed fixture 漂移交原 owner，本组 focused strict 已退出0（后续改动再增量核）。未写 shared dist/安装。

实际 load 新反例 `D-feature-acp-load-resources.spec.ts` 发现并驱动 E 修复两层 new-only durable 验证误用于 load、cwd realpath 输入与原 scope 不一致、旧 ACP 配置残留三类接线问题。`D-acp-load-resources-final.log` 1/1：阻塞 old stop 期间不构建 replacement；当前 MCP 重绑、旧 mode/grants 不继承；发现失败释放 runtime/project lease 并可再次 load。旧失败日志另保 `D-acp-load-resources.log` 与 `D-acp-load-resources-canonical.log`，不放宽 scope 合同。

`D-server-resources-final.log` 1/1，真实 HTTP + LocalGateway 原权限 bus 与原 Node execution world，确定性 loop 不接远端模型：错 token/project/skill 在 acquire 前拒绝；Get/Cancel/Subscribe 均 auth/skill 校验；blocking send 在 INPUT_REQUIRED 返回；followup allow/deny 走原 live pending，replay 拒绝；CancelTask 原 exact fence 返回 CANCELED 且回收；SSE detach 后原任务等待仍可 followup，只执行一次；completed 与 waiting 停服的全部 world/project lease 归零。测试 title provider 已禁用，无 live provider 请求。

`D-server-skill-scope.log` 1/1：prepare callback 已改用与 CLI 相同的 `root.prepareA2AServerSession({sessionKey,projectKey,workspaceCwd,skills})`；原 project 同时安装 inspect/hidden，Card 只有 inspect，实际每次执行的原 read_skill 可读 inspect 内容，hidden 返回不存在，不泄漏内容。该次复验包含前述 permission/cancel/SSE/stop 分支，全过。

`D-server-unknown-commit.log` 1/1：沿 A 原 storage/admit/append/read，missing terminal 产生 unknown；注入 unknown fact commit 失败后仍关闭原 session，server.dispose 保留 AggregateError。E 原文件已修成 finally/allSettled，failed release 保留在原释放集合，不吞失败。最新全部 D 新增测试及其依赖 focused strict `tsc -p /tmp/pilotdeck-D-feature-20261021/tsconfig.focused.json` 退出0，`focused-types.log` 空；D diff whitespace 检查通过。

最终写入：D 新增两个 permission helper、原 permission registry 与原 MCP registry；新增 7 个专项/fixture 文件并调整原 rule-set 一条身份断言。SessionExecutionLease 无生产修改，原资源 owner 已满足用例。无提交/推送/部署/发布；未改 dirty lock/原安装/shared dist，无新增 live 请求，累计 15 POST 未知费用口径不变。临时测试根均由 finally 回收；最初失败中止根已单独确认路径后回收，证据目录保留。
