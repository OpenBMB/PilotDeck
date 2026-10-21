# B组 F2–F4任务

负责F2恢复后新运行/等待/取消/终态消费，F4 server与流式的原运行owner、背压/取消/单终态、等待followup/断线unknown和关闭屏障。原Loop/OneShot/Provider/finite归属不变，直接交A/E准确调用合同并实现必要改动。不能第二scheduler/retry/ledger，不实现F1。验证正常、取消、权限等待继续、流断开及dispose持在途屏障；不要停在只读复签。

## 开工需填写

精确文件writer、标准版本/接口、依赖交接、分步实现与最小验证、实际工件/退出及剩余。原失败保留；以实际实现和最终门禁完成本组目标。

## 2026-10-21 实施登记

实际HEAD e109f3657；get_goal=null后已创建本组无预算active目标。原dirty lock及其他组改动保留。应用execution-discipline；未使用memory事实。

| 唯一B写集 | 接口与最小断言 |
| --- | --- |
| 新`src/agent/runtime/GatewayTurnExecution.ts` | 导出`createGatewayTurnExecution({gateway,input,onEvent})`，返回`finished/cancel/dispose`。沿原Gateway.submitTurn/abortTurnWithConfirmation的单run执行包装；要求调用方提供准确sessionKey/runId，不分配task/context、不存history。await onEvent背压；唯一终态在原EOF/清理后交付；cancel exact run且dispose等实际执行结束；缺终态/错run/重复终态/迭代或消费者错误为unknown，零重发。 |
| 新`tests/agent/runtime/B-feature-gateway-turn-execution.spec.ts` | 多chunk背压、权限等待继续、取消/关闭持cleanup gate、无终态/错run/重复终态/消费者失败及断线摘除后原业务继续。正常/取消完成后同session新run不复活旧Promise。 |
| 新`tests/agent/runtime/B-feature-loaded-run.spec.ts` | A required-existing恢复入口接原Handle；关闭存储重开后只执行新input，取消持原清理gate，未决历史拒绝且loop零执行。 |
| 本`B.md` | 接口、原失败、实际命令/工件与退出登记；A/E直接交接。 |

E保留adapter/server/transport/Registry/SDK写权及活跃subscriber投递；断线摘除订阅不取消业务，query/re-subscribe沿A原native事实，不能以onEvent网络失败盲重发。B onEvent是必须完成的业务事实消费，SSE已摘除时E应完成该callback而不是留下永久网络等待。A负责required-existing load及历史/可执行状态，D负责权限/MCP；B不从历史观察恢复旧发送资格。按ACP stable v1与A2A冻结合同消费原Gateway事件，不在本helper编码第二协议mapper。

## 首批实现与定向出口

运行helper已实际实现，E已直接接受接口并可导入。`finished`仅返回`terminal`或`unknown`，unknown保原cause及已观察terminal（不向sink发布未确认终态）；cancel缓存同Promise且核session/run/cleanup，dispose不closeSession、不影响其他task，只等自身cancel和原执行。pre-start dispose零提交；执行中cancel先通知原Gateway，消费者gate及原iterator清理未结束时仍pending。四处catch复用原`logLoopCatch`安全记录可信session/run，不输出正文或原message。网络subscriber由E摘除，原事实sink继续完成，业务send计数1；permission_request原样进入sink并可继续当前run，不新建等待账。

实际命令均Node22、清NODE_OPTIONS、此worktree执行：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test --test-timeout=20000 tests/agent/runtime/B-feature-gateway-turn-execution.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test --test-timeout=20000 --test-name-pattern='cancellation mismatch|iteration cleanup' tests/agent/runtime/B-feature-gateway-turn-execution.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test --test-timeout=20000 tests/agent/runtime/B-feature-loaded-run.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test --test-timeout=20000 --test-name-pattern='unresolved load' tests/agent/runtime/B-feature-loaded-run.spec.ts
```

helper首8/8 exit0（e9e4d8），补取消错身份/iterator cleanup原错2/2 exit0（63e28d）；按分批10个distinct断言，不称最终全10重跑。首strict两处literal/fixture union推断错误由D同步指出，修精确返回类型后该测试递归strict最终exit0（5226c9）；增加原safe catch不改状态流程。loaded-run使用A新requireExisting、真实native restore/Handle/TurnRunner及test-only loop runner，不是官方CLI或模型provider认证：首轮错误使用扁平AgentLoopInput导致1fail/2cancel；修为turn/execution/host并先dispose再删临时目录后正常/取消2过，未决fixture仍漏turn_started而未拒绝；补原事实后仅该项1/1 exit0（966cda）。loaded-run递归strict exit0（446aa7）。旧accepted_input不重放、旧新各单terminal、取消清理未放行时Handle.dispose pending，未决拒绝前loop0且原entries不变。

检查入口为两个新测试各自`node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node <test>`。未运行旧green、全build、live或安装；未改shared dist/lib/lock。A/E完整CLI/server/参考SDK/pack互通仍由原writer执行，B继续等待准确集成入口作有限复核，当前不宣称F2–F4整体或本组联合门禁完成。

### 原Gateway组合及server精确交接

新增同一B helper测试的真实`InProcessGateway`+`SessionRouter`+`AgentHandle`组合，实际Gateway pump/fence与sink/原session finally双gate：sink未放行时仍能exact abort，两个gate均释放后单aborted terminal、send1/abort1，未形成cancel confirmation互等。初轮业务断言已通过但after误调用不存在router.dispose导致hookFailed/strict诊断；改沿gateway.closeSession释放原session，定向1/1 exit0（4f676e）、strict0（935b50）。未重跑前10例，生产helper无该轮增量。

A随后补legacy accepted_input无started/terminal也保守未决，前文fixture失败为当时状态，不代表当前许可；B真实turn_started反例继续覆盖运行路径。A原server新增result_unknown事实与view.execution，E已收到。B已直接给E新server四个具体缺口：bridge失败不得跳过exact abort/run drain/session close；停止服务须解除SSE背压再等run释放；unknown需实际结束subscriber连接且不伪terminal；error/result_unknown或terminal.errors不能被成功映射冲销。另followup需新runId，不得复用task origin run进入旧ledger；permission decide后不得竞态terminal再写WORKING。由E原整文件修，不跨写。B拟新增`tests/adapters/a2a/B-feature-server-runtime.spec.ts`只测这三个未被E覆盖的运行反例（bridge失败释放、unknown结束SSE、followup新run），沿A原native facts，不新增业务存储。

### server实际有限反例闭环与本组完成

上述B server专项已落盘，直接调用E原`startA2AServer`，真实本地HTTP/SSE与A原native task事实，Gateway模型/权限端为最小确定性fixture。首轮3失败：unknown/followup两项B fixture误用`/tmp`而scope为canonical `/private/tmp`，改用scope.projectRoot；bridge失败停服实际已经abort/drain，但原session被run-release/server-dispose并发关闭两次，交E修成同任务close Promise。原失败不抹去、不宽松计数。

修fixture后unknown+followup定向2/2 exit0（809a64）；unknown补显式客户端deadline未触发断言后只复验1/1 exit0（509745），确认SSE约33ms由server结束而非5s客户端超时，原native execution=result_unknown、status仍WORKING且无COMPLETED事实。followup从已保存INPUT_REQUIRED事实继续，新runId不同origin，task binding不改。E修同任务close后停服原bridge failure定向1/1 exit0（4ef9ff）：在途run cleanup gate未放行时仍等待，最终abort1/close1、原generator完成且dispose抛AggregateError保桥失败。此测试递归strict最终exit0（fb4f12）。未将分批结果冒一次全3重跑。

本组生产只有新`GatewayTurnExecution.ts`；Provider/OneShot/Loop既有有限消费已足够，不为本次创建另一个scheduler/ledger/history。新增测试共三个B文件：helper11个distinct（8+2+真实Gateway1分批）、loaded-run3个distinct（2+1分批）、server3个distinct（2+1分批且unknown收紧后重验1）。这些数量只描述不重叠断言，不作为整体F2–F4完成率。四个新代码文件与本文no-index --check均exit1无诊断，仅表示新增diff，无whitespace错误。所有B测试/strict进程均已退出；没有live、安装、共享构建、提交/推送/部署。

**B组已完成其被分配实现与最小门禁**：F2恢复后原Handle继续/取消/未知拒绝，F4原Gateway运行背压/权限等待继续/单终态/断线不重发/实际关闭屏障，以及E server上述新增受影响接缝均有准确出口。已直接交A/E/协调供联合验收，E原官方SDK/CLI/pack及完整协议方法/内容验收独立，不能用本B门禁替代；Windows/旧sidecar/F1不在本组执行范围。本组goal最终状态另由工具确认，不以外部整包未完成伪报整体完成。
