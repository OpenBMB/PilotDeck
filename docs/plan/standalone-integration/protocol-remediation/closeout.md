# SOP/KM 协议12项修复收口

2026-10-22，基线7246f44ea之后的未提交修复。原A–E实现、原反例复验及C独立复签已齐，12项在各自声明的本地合同和受影响产品范围内关闭。不是全平台或全部统一协议认证。没有commit/push/deploy/provider调用，原dirty lock保留。

| 原问题ID | 修复/关闭依据 |
|---|---|
| A-INT-RECOVERY-01 | 原冷未决分类准入，拒绝unknown/incomplete/legacy/queue新执行；A17/17及C独立10/10 |
| A-INT-DISPOSE-01 | 节点与外层逐owner尝试释放、缓存dispose Promise并聚合错误；外层独立1/1，正常sidecar冷恢复4/4 |
| B-P1-01 | 原Runtime停止接纳、取消请求与drain分离，heartbeat通知、lease/迟到收据核对，未知禁retry；C独立取消4案及B独立9案 |
| B-P1-02 | 以host终态判定，不将error结构候选当成功或将aborted/invalid未知当可重试失败；C原TurnRunner三案及B最终专项 |
| B-P2-03 | 幂等重放保原payload与转换，响应绑定本次requestId；不放松客户端校验；原HTTP/v3独立验证 |
| C-P2-03 | legacy每次逻辑call独立operationId，原响应校验/无重放保留；C原红转绿 |
| D-P1-01 | 工具层保unknown及原调用身份，恢复指向查询而非盲重试；D14/14/strict0，C独立6/6 |
| D-P2-01 | Web discovery/dispatch/body共享预算；原250ms反例收敛为超时拒绝 |
| D-P2-02 | 外部KM原jobs CAS，running取消保持cancel_requested至退出，保写guard/停接纳/drain；source15/15、wheel16/16、C独立4/4 |
| E-P1-01 | 恢复真实legacy原页面/adapter，默认与显式core兼容别名均走可用入口；真实构建浏览器passed，后端为协议fixture |
| E-P1-02 | 两Web出口区分发送前拒绝与发送后unknown，保身份/查询线索，单次发送；原socket断连专项及C只读签 |
| E-P1-03 | 原SOP Client→Gateway→SDK及WS断连保mutation unknown，query保普通transport；保request身份与unsafe重试语义；原WS/包外consumer验收 |

## 最终产品和证据

A/B/D生产停写后E冻结candidate-final，19关键文件一致，C只读核对。memory/core/SDK构建、打包/包外安装、UI types均实际0；legacy adapter回归27/27。B最终TS17/17、Python13+1及strict0；C正确环境独立B9/9零skip。原错误路径ENOENT首红与提前误报撤回记录均保留，不冒首轮全绿。真实provider skip未计通过。

E独立安装B最终SOP wheel及D最终KM wheel，import来自site-packages无PYTHONPATH覆写。新KM原wheel导入/查询、SQLite重启/CLI、桌面移动页面通过；SOP新wheel→Gateway→安装SDK十二文件确定性1/1、v3管理页面导入/发布/重载/版本通过。legacy默认/别名真实构建浏览器通过，但StaffDeck owner为本地协议fixture。C最终报告已独立有限复签；详情见A–E.md，工件根/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022。

## 交付位置与保留边界

PilotDeck修复仍在当前工作树，未提交。外部KM修复位于/Users/a1/.codex/worktrees/standalone-alpha1-20261013/StaffDeck/knowledge_core（原HEAD1b64862fd04fa072ebdccde8568fc7fdb5c46d35），也未提交；最终wheel在D/wheels/knowledge_core-0.1.0-py3-none-any.whl。不能仅提交PilotDeck就宣称外部KM源码已交付到同一仓库。

不可强断parser保持cancel_requested/finished_at空并等待真实退出，不承诺强杀或断电恢复。未验证真实provider/真实远端StaffDeck、新Linux/nsjail/Windows或部署。完整manifest、领域entity→共享sink→统一查询仍缺证，不纳本轮12项闭合计数，不记全局PASS。原第二store禁令保持，未新增领域权威store。历史catch helper/judge接口任务不混入本轮。

修复心跳在本报告交付后关闭；后续提交、推送或扩大验收需另行指令。

## 用户授权提交

2026-10-22用户明确要求commit。外部KM已本地提交34ab3e0df；PilotDeck修复与本报告随本次本地提交保存。前述“未提交”为验收交付时状态，现由本节更新。未push或部署，原无关pnpm-lock改动不入提交。
