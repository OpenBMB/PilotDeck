# 八项 Missing Expected Rejection 证据对照

基线 HEAD `44440c9fd23eacc73d0826e662f746bd28da5aa1`，当前含既有脏改动的审核工作树，Node `v22.23.3`。八项仍为失败；不修改原测试、断言或生产协议，不以本页关闭 X12-D。

本次入口 `probes/original-eight-observer.mjs` 保留原 `assert.rejects(..., {code: "AGENT_LOOP_RESULT_UNKNOWN"})` 和后续断言。它只将测试注册改为逐项回调收集、委托原 ledger 方法记录参数/返回/异常，并在 submit 前保存观测引用。每项原回调执行后，在观察器层保留失败并保存 events/transcript；没有将预期失败改成测试通过。`fixture.ts` 是执行前原文，`observed-fixture.ts` 是用于解释插桩的完整内存适配文本；原测试文件原文在执行后和独立查询中均保持相同。

八项均在 `assert.rejects` 处以 `Missing expected rejection.` 失败，因此其后的“不产生 turn_completed、不保存 turn_result、execute 次数”原断言没有执行到。观察器额外核对了这些实际值：每案一个 error turn_completed、一个内存 turn_result(error)，code 均为 agent_invalid_state；前三案execute0，其余execute1。这不是只更换错误码就可成立的拒绝契约。

| 原始模式 | 本次原 fixture 的实际边界 | 更强的既有直接证据 | 尚未证明或仍失败 |
|---|---|---|---|
| recovered incomplete | recover返回incomplete，execute0；普通安全重执行拒绝被Host记录为error | `direct-crash-operation-retry/fresh-process-query.json`：真实post-write Host崩溃ledger、独立生产TCP握手、新attempt binding仍incomplete，公开runner普通Error，execute0，原23字节效果不变 | 阻止重执行有证据，但不是typed unknown或完整Session旧turn协调；原历史同turn admission另有约束 |
| recovered unknown | recover返回unknown，execute0；无配置resolution，普通拒绝后Host error | `direct-builtin-unknown-default/`及`direct-builtin-unknown-ledger-query/fresh-process-query.json`：真实builtin/sidecar重启history，默认及委托生产ledger的回调均未恢复terminal；成功工具receipt可查，原ledger仍unknown，execute0 | 工具receipt不是loop terminal；默认业务协调及异常传播未通过，不能注入completed算成功 |
| recovery unavailable | 原recover抛ledger unavailable，execute0；Host error，原异常未作为caller rejection逃出 | 本次`recovery-unavailable.json`保留原stub注入异常/方法参数、原失败断言和完整内存transcript | 尚无真实存储不可用故障补证；注入异常不等同OS/disk/服务故障。无需伪造真实事故 |
| execute send failed | start后send(execute)抛send acknowledgement lost；无accept、无streamId；Host error | `preaccept-effect-boundary/fresh-process-query.json`：独立生产TCP子进程before-send效果0，实际发送后丢完成确认效果1；两者均incomplete/Host error | 原stub只证明send抛错，不能判断远端是否有作用；真实补证用audit factory文件效果，非产品ToolRuntime/provider验收 |
| acceptance lost | execute调用1但无accepted；连接结束、Host error；无accept | 同一preaccept artifact的accepted-hidden：真实server执行并写文件1，但Host无accepted/terminal、ledger incomplete；新binding仍incomplete | 未见accepted不代表未执行；缺少早期不确定性协调，不能安全推断业务终态或泛化最多一次 |
| reconciliation failed | accept后resultUnknown/reconcile；reconcile抛status unavailable，Host保留原EOF错误并保存error turn | `unknown-jsonl-observation/{summary.json,fresh-process-restore.json}`：生产JSONL/ledger的注入reconcile失败保留unknown与Host error；无注入失败的accepted EOF/TCP EOF也呈unknown+Host error，显式unknown-event控制会抛typed unknown且无Host turn | client内层catch吞掉协调产生的typed unknown，重新抛原transport error；本次stub失败与真实ledger/TCP证据分别保留 |
| unknown write failed | accept后resultUnknown抛错两次；Host error；stub无持久状态 | 同JSONL artifact：在目标append之前注入拒绝两次，重开ledger为incomplete、无operation terminal，Host error receipt存在 | 证明的是pre-append故障，未证明OS磁盘故障或append成功但完成确认丢失；不能以Host receipt代替unknown持久化 |
| terminal write failed | 显式unknown有注入completed resolution，但terminal抛错；stub重入resultUnknown/reconcile/terminal两轮，Host error | 同JSONL artifact：生产ledger保留unknown；known terminal append拒绝后，第二次不同unknown被immutable guard拒绝，未再次reconcile/terminal | 原stub重复调用不等同生产ledger覆盖或重复效果；已注入resolution不是生产业务协调器；终态durability/typed unknown未通过 |

表中路径均相对 `artifacts/`。本次观察器的每模式原始记录、完整fixture/适配文本、result.json及独立查询在 `artifacts/original-eight-observed-assertions/`。这些是原stub/内存transcript观测，不能替代表内JSONL、真实TCP、独立进程和实际文件效果证据；同样不能把表内受控故障宣传为真实生产故障。

当前源码解释：`agentLoopSidecarClient.ts:612-651`区分恢复拒绝与execute发送；executeStarted只在send返回后设置，accepted streamId另在acceptResponse设置。`:703-742`外层识别typed unknown，但accepted中断协调的内层bare catch再次捕获该异常并保留原始transport error。`:1025-1055`先记录unknown，再求resolution；没有resolution才抛typed unknown。`src/agent/turn/TurnRunner.ts:584-607`只对unknown execution result重抛，普通错误成为Host error终态。阶段区别解释了异常类别，却不能把accepted unknown持久化与Host error并存解释为契约通过。

本页给出八项逐一解释及缺证边界，不规定新的公共错误码语义、不弱化原测试，不声称所有普通拒绝必须改报同一种错误。最终owner仍须明确并修复/验证各阶段的业务不确定性、完整历史协调、Host结果以及durable/model共同链路；SDK、SEP-08、Linux/model和X06/X07/X12全部原状态保留。
