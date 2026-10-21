# 合并后 SOP / KM 协议复核

审查基线7246f44ea。结论：主要owner/装配边界符合当前设计，但发现两项协议缺口，不能判全面合规。本轮只审查，不修改生产代码。原pnpm-lock dirty保持。

## P1 SOP v4取消提前发布终态且丢弃后续效果确认

依据module-entity-contract.zh.md生命周期211、跨模块300–302、等待取消467：取消请求不等于实际停止，须排空在途，无法确认的副作用保持unknown。

execution_v4.py:475–491在没有worker确认的情况下把run、running call/execution全部写cancelled并归档attempt。SopExecutionHost.ts:49–53仅在10秒heartbeat失败后abort executor；不能在runtime立即终态时证明执行停止。稍后真实结果submit被leased的running校验拒绝，Host第68行对SOP_LEASE_STALE直接return。故存在已向SDK发布cancelled后工具仍执行且真实完成结果不入账的窗口。

已用原ExecutionService+临时SQLite最小复现：claim得到running；未给worker任何确认调用cancel立即返回cancelled；随后submit真实结果报Call lease is no longer valid，持久call仍cancelled。未调用模型，未改仓库测试或业务数据。

建议沿原run/call owner区分取消请求、停止接纳与排空结果；已leased操作等待原worker停止/效果确认，无法确认保result_unknown，保可归属late receipt；不要建立第二取消账本。

## P2 KM浏览器代理丢失写后unknown语义

依据module-entity-contract.zh.md:217、300、308：兼容出口须保留unknown，不得把未知写效果当作普通不可用。

src/composition/domainPorts.ts:159–172已将实际dispatch/body读取失败映射MODULE_*与outcome=result_unknown。相同Knowledge Core经ui/server/routes/knowledge-core.js:34–59时，fetch或response.arrayBuffer失败统一返回503/detail=Knowledge service unavailable，没有outcome/operation归属。请求已被KM写入但连接中断时，浏览器无法区分未发送与已提交未知；不能宣称两公开路径错误语义一致。本项为实际调用链静态确认，未重跑浏览器断连故障注入。

建议在现有代理区分前置拒绝与发送后未知，保留统一错误字段，不自动重试；补真实写成功后断连的浏览器代理单案，断言单次写与unknown。

## 本次核对为符合的边界与限制

- SOP v3 Runtime为图状态/revision owner，Host SopStateStore保存恢复intent与投影；请求ID/session/revision校验沿原入口，不新增第二业务store。
- SOP v4 Runtime ExecutionService/SQLite持run/call/lease，Host执行原AgentHandle。结果收据按原mutate requestId去重，不因有多进程直接认定第二实现。
- KM共享knowledgeCoreOperations映射，原独立KernelRuntime/SQLite为知识数据owner；host Port/代理不另建知识store。binding限制身份、space、readOnly及方法。
- 父子持久化隔离、Factory原runner+structured-output插件等有此前合并受影响证据，不能替代上面取消/断连反例。

范围是上述新接入调用链与协议语义，不是全仓无bug认证、全部AGENTS风格认证或全平台验收。之前正常产品/安装验收有效，但不能据此认定这两项异常协议已通过。
