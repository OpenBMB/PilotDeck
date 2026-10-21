# D 独立协议审查

## 基线、范围与结论

- checkout：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。
- 实际 HEAD：`7246f44eaadc539621889ef84ba3d648cf22dfa2`。
- 范围：KM 原 store、tenant/space/principal、权限、取消与资源释放、内部 Port 到 ToolRuntime 的错误映射。
- 本轮仅新增本报告；生产代码、旧测试、依赖和共享 dist/node_modules 均只读，未修复、stage、commit、push、部署或调用真实 provider。原有 `pnpm-lock.yaml` 改动保留，其他组并行报告未修改。
- 实际 goal 从空值创建为本轮有界审查目标。前轮集成记录 `D.md` 保持原样，其正常路径结果不继承为本轮协议审查通过。
- 结论：**不符合**。D 独立确认 1 项 P1、2 项 P2；另交叉确认 E-P1-02 的 Web unknown 丢失，不重复计数。没有发现所检查路径新增第二份 KM 领域 store，但这不能抵消错误投影和取消/排空差距。

## 判定依据

- `docs/architecture/module-entity-contract.zh.md:180-193`：adapter 仅做序列化、传输和错误映射；command 取消保留未知语义，默认失败传播且不可自动重试。
- 同文 `:205-217`：必需能力断连应保留 failed/result_unknown；先停止接单、排空再释放；兼容输出必须保留 result_unknown 语义。
- 同文 `:293-302`：领域 owner 唯一；提供方确认实际停止、在途排空和资源释放；取消/超时不等于撤销，deadline 不在 adapter 重新起算。
- 同文 `:307-316`：result_unknown 先查询原操作；方法执行、持久提交、资源排空的收据不能互相替代。
- `docs/architecture/agent-runtime-contract.zh.md:179-201` 与 `docs/pilotdeck-module-communication-sop.zh.md:11`：取消请求不等于排空，未知不能映射为确定终态或盲目重试。

以上为符合性要求，不据此要求领域 REST 改成 Module Protocol v2 wire，也不把目标设计当作当前已实现能力。

## 不符合项

### D-P1-01：KM adapter 保留的写后未知结果在实际 ToolRuntime 丢失

代码链：

- `src/cli/ProjectSessionRuntimeBundle.ts:326-331` 将实际 KM 工具注册到 session registry。
- `src/composition/knowledgeAgentTools.ts:54-70` 通过 `port.call` 发送原输入与 abortSignal。
- `src/composition/domainPorts.ts:151-172` 对能力发现和业务请求共用一个 timeout；业务 fetch/响应体读取异常抛出 `MODULE_*` 和 `outcome: 'result_unknown'`，单次发送且无重试。
- `src/tool/protocol/errors.ts:47-57` 的 `normalizeToolError` 把上述普通 Error 改成 `tool_execution_failed`，仅暂存 cause，未保留原 code/outcome/details。
- `src/tool/execution/ToolRuntime.ts:432-446` 仅将 normalized code/message/details 传入结果；`:635-664` 生成模型可见错误。原 cause 不再进入该投影。

最小反例使用原 `createKnowledgeAgentTools`、`ToolRegistry`、`PermissionRuntime`、`ToolRuntime` 和真实 localhost HTTP socket。上游 fixture 返回能力表，完整接收一次 import 请求后销毁 socket。探针只旁观并重新抛出原异常，没有替换错误：

```text
writes = 1
原 tool 抛出：MODULE_TRANSPORT_UNAVAILABLE / outcome=result_unknown
ToolRuntime 返回：type=error / code=tool_execution_failed / message=fetch failed
整个最终结果不含 result_unknown
recovery.nextActions 含：then retry only with corrected inputs
```

影响：调用方无法区分普通工具失败和可能已生效的 KM 写入；恢复建议未要求先查询原 owner，反而仍提供重试方向。`hostToolPort.ts:318-334` 即使能识别 unknown，也无法恢复此前已经丢失的语义。反例未证明真实 KM 重复写入，未观察到自动重放；这里只确认原内部调用链的错误投影失真。

证据：外部 `D/protocol-audit/counterexample.ts`、`counterexample.log`，实际 exit 0。修复方向是让规范化、canonical tool result 和 recovery 共同保留 unknown 分类及原操作恢复线索；只在 adapter 抛出 outcome 不足以完成端到端支持。本轮不实施修复。

### D-P2-01：Web KM adapter 在能力发现后重新起算业务 timeout

位置：`ui/server/routes/knowledge-core.js:21,34-38`。同一次用户调用先为 capability discovery 建立 timeout，再为业务 fetch 新建同样时长的 timeout。`ui/server/module-request-abort.js:15-18` 每次调用均创建新的 `AbortSignal.timeout`。`ui/server/routes/modules.js:32,37-40` 的 core 兼容分支有同样静态模式，本轮未独立运行该分支。

原 core router 的最小反例设置 `timeoutMs=250`，注入遵守各自 signal 的 fetch：能力发现等待 160ms，业务查询等待 160ms。实际结果为两次不同 signal，约 `333.96ms` 后仍返回 `200 {chunks:[]}`，超过同一次调用的 250ms 预算。

该探针为原 Express router 加可控 fetch，未调用 live provider；时间测量与新建两个 timeout 的源码互相印证，不用于归因真实网络性能。违反统一合同 `module-entity-contract.zh.md:300` 的 adapter deadline 不重算要求。修复方向是每个入站调用创建一次 deadline/signal，能力发现、业务派发和 body 读取共享剩余预算。

证据：同一 `counterexample.ts`、`counterexample.log`，实际 exit 0。对照 `domainPorts.ts:151-168` 的 Agent adapter 已共用一个 requestSignal，不能把 Web 缺陷泛化为所有 KM 入口。

### D-P2-02：外部 installed KM 的 cancelled/finished_at 早于 worker 实际排空

这是当前产品采用的**外部 KM wheel 集成差距**，不是 PilotDeck 仓库新增实现。实际导入位置：

`/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/E/km-venv/lib/python3.14/site-packages/knowledge_core`

代码链（以下均相对此 installed package）：

- `kernel/use_cases.py:176-181 Tasks.cancel` 将 queued/running job 直接写为 cancelled，设置 finished_at；未中止或等待 parser/worker。
- `kernel/api.py:215-220` 调用 cancel 后立即返回 job_view。其前置 `get_job :198-203` 仍做授权与 scope 检查。
- `kernel/use_cases.py:195-210 Tasks.run` 在 parser 内继续执行，随后进入 Content.write。
- `kernel/use_cases.py:114-122 Content.write` 在事务内检查取消并抛出 Cancelled，防止该探针的知识写入提交。
- `kernel/runtime.py:82-86 close` 正常关闭会等待 executor，再关闭 plugins、engine 和 lock；这是全局正常排空路径，不能等同单个 cancel 已停止。

最小反例直接使用实际 installed Runtime/Tasks/SQLite，以及只在本地 Event 上等待的 parser，无真实服务或模型：

```text
cancel 返回约 0.80ms 时：status=cancelled，finished_at 已存在
同一时刻：parser_still_active=true
随后放行 parser：parser_returned_after_cancel=true
runtime.close 排空后：documents_after_drain=[]
```

影响：领域取消状态可以确认后续提交被阻止，但当前响应没有另外确认 worker 已停止/资源排空，调用方不能将 cancelled 或 finished_at 当作停止收据。按统一合同，应区分取消已接受与实际排空，或提供可查询的停止确认。此反例**没有**证明取消后知识仍被提交，也没有否认正常 close 会等待 executor；parser 被放行后事务取消保护实际有效。

证据：外部 `D/protocol-audit/km-cancel.py`、`km-cancel.log`，实际 exit 0。初次探针误用 schema 模块导致的导入/属性错误保留为 `km-cancel-probe-import-failure.log`，未计成功；改正外部探针 import 后得到上述结果，未修改外部模块或生产代码。

### 交叉确认 E-P1-02：Web 写后断连丢失 unknown

此项由 E 独立拥有，详见 `protocol-audit-E.md`，D 不另分配计数。D 已只读核验 E 的 `faults.ts` 与 `faults-verified.log`：原 core router 经真实本地 HTTP 连接，fixture 在写入 owner 事实后断连，或返回部分响应体后断连，Web 均映射为 `503 {detail: 'Knowledge service unavailable'}`；能力发现阶段尚未 mutation 也返回同样结果。

源码 `knowledge-core.js:34-59` 与该证据一致。fixture 落盘是故障注入 owner 事实，不是真实 KM engine 收据。D 未重复执行；Agent Port 局部保留 unknown 不足以使 Web 或 ToolRuntime 获得端到端符合结论。

## 符合性与缺证矩阵

| 检查面 | 判定 | 实际证据与边界 |
| --- | --- | --- |
| KM store owner | 局部符合 | 已读外部 KernelRuntime 的唯一 engine、Content/Tasks/Evidence/Search 与模块插件；PD `domainPorts`/共享 operation mapper 只转发，不新建 KM 领域 store。`localKnowledgeRuntime.mjs:35-127` 只拥有子进程、日志、lock。未据此签收全部历史出口。 |
| 绑定身份不可由模型覆盖 | 局部符合，源码证据 | `parseModulesConfig.ts:173-224` 验证 Core 配置，禁止旧 tenant/actor/agent 字段；`knowledgeCoreOperations.mjs:72-91` 检查 methods/readOnly、身份覆盖、空间白名单及 revision；Web core `:15-27` 检查 host user 与冲突空间。 |
| principal 与能力回调 | 局部符合，源码证据 | `knowledge-capabilities.js:14-35` 校验内部凭据、host user 和空间，principal 从 binding 构建；`publicHostHttpTransport.ts:32-44` 校验并显式投影 principal、拒绝输入身份覆盖。服务授权仍由外部 KM owner 决定。 |
| 外部 tenant/space 授权 | 局部符合，源码证据 | 已读 installed `identity.py`、`kernel/api.py:49-75`、`kernel/runtime.py:51-64`、`modules/spaces.py:37-71`：principal 推导 tenant，拒绝输入身份，检查权限/空间及 tenant 行范围。本轮未执行认证多租户负向全链路，不能宣称该验收通过。 |
| Agent 工具写权限 | 局部符合，源码证据 | `knowledgeAgentTools.ts:35-53` 默认 query、agentMethods 显式集合、readOnly 过滤写工具并标记写语义；`ToolRuntime.ts:269-365` 仍经过现有权限路径。此次 bypassPermissions 探针用于错误映射，不是权限验收。 |
| Agent Port 单次调用/unknown | Port 局部符合，端到端不符合 | `domainPorts.ts:144-172` 前置拒绝不误标 unknown；dispatch/body-read 异常保留 unknown，无 adapter 重试。后续 ToolRuntime 丢失，见 D-P1-01。 |
| Web unknown 与截止时间 | 不符合 | E-P1-02 与 D-P2-01，分别覆盖写后断连映射和预算重算。 |
| 请求断开与监听释放 | 局部符合，源码证据 | `staffdeck-request-context.js:4-21` 将浏览器断连变为 signal；`module-request-abort.js:3-12` 在 finish/close 清理监听。transport abort 不能证明外部任务已停。 |
| 子进程正常 stop | 局部符合 | `localKnowledgeRuntime.mjs:60-76,94-125` 的 stop 幂等、TERM/必要 KILL 后等 close、关闭日志及清 lock；CLI/Web 启动失败与 shutdown 调用该 owner。正常产品记录见下；强杀期间领域副作用结算仍缺证。 |
| 单 job 取消与排空 | 不符合 | D-P2-02 的实际 installed Runtime 反例；事务写保护通过，但停止确认缺失。 |
| 旧 module-http-v2 操作身份 | C 组拥有 | `domainPorts.ts:119-124` 的固定 runId/operationId 由 C 独立形成结论；D 不重复计数，也不推断真实 backend 已发生去重丢写。 |
| 完整故障/替换矩阵 | 缺证 | 本轮未覆盖初始化部分失败逐资源回滚、并发重复 dispose、强杀/断电、旧 generation 迟到响应、所有插件 close 失败及真实 provider 的取消。不能由普通 stop 或静态 finally 推定通过。 |

## 与前轮产品证据的关系

前轮 `D.md` 已记载对 E 真实产品记录、安装包 import、实际 SQLite 和 shutdown 日志的有限复签：supervisor 与 CLI 同库读取同一文档，重复 managed owner 被拒绝，正常退出后 KM health 不响应且 lock 清理。该记录支持原 store、正常 stop 和重启持久恢复，不能覆盖本轮 post-dispatch unknown、单 job 排空或 deadline 反例。

本轮没有重跑正常产品、浏览器或真实 provider，也不以旧测试绿色代替本轮独立符合性判定。外部 wheel 的本轮取消探针使用该产品安装环境，但独立临时 SQLite，无生产库写入。

## 可复查工件与命令

D 外部目录：`/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/D/protocol-audit`。

- `counterexample.ts` / `counterexample.log`：原 ToolRuntime 写后断连、原 Web router timeout 重算，实际一次成功运行 exit 0；server 在 finally 关闭。
- `km-cancel.py` / `km-cancel.log`：实际 installed KM 的取消/排空与事务保护，实际修正后的运行 exit 0；临时目录、parser gate、executor 均由探针 finally 清理。
- `km-cancel-probe-import-failure.log`：探针中间失败，不计成功证据。
- E 交叉证据：`/Users/a1/.codex/artifacts/pilotdeck-protocol-audit-20261021/E/faults.ts`、`faults-verified.log`；由 E 执行，D 只读核验。
- C 已只读核对 `counterexample.ts/log` 与原 ToolRuntime、domainPorts、core router、moduleUpstreamSignal，有限复签 D-P1-01 和 D-P2-01；未重跑，未代签外部 KM 取消项。

本轮已成功执行的探针命令：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx /Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/D/protocol-audit/counterexample.ts
/Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/E/km-venv/bin/python -B /Users/a1/.codex/artifacts/pilotdeck-standalone-integration-20261021/D/protocol-audit/km-cancel.py
```

Node 命令在上述 checkout 执行，使用 Node 22 并清除继承的 NODE_OPTIONS；未构建共享输出、重装依赖或改旧测试。报告为符合性审查交付，不表示修复、部署或完整协议验收完成。
