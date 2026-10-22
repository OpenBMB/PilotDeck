# 最终协调矩阵

2026-10-22，最终候选 full-protocol-20261022-E-candidate-09。此表归并原 A–E 报告，不替代其中方法、断言、版本依赖及失败记录。主题格不是原子条款分母，不计算综合通过率，不声称46模块认证。

| 责任域 | 本轮有限支持范围结论 | 原证据账本 |
| --- | --- | --- |
| A | 会话/持久化/恢复/Handle/fork/文件历史/当前sidecar写回与实体查询具名项完成，C独签；08证据按09仅Host/AlwaysOn变化的依赖边界复用 | A.md |
| B | 运行/调度/SOP有限方法完成；最后五项本地缺证均补齐。09 Host重复启动排空与AlwaysOn phase取消修复获C独验 | B.md |
| C | 模型本地真实HTTP/native adapter、结算与冷查询，以及各组方法适用性独立复核完成；真实远端provider本轮缺证 | C.md |
| D | 工具/权限/MCP/LSP/KM及Linux真实资源链具名项完成。09 AlwaysOn→Gateway→stdio→nsjail退出原进程身份，C复核原日志而非独立远端重跑 | D.md |
| E | 安装包/SDK/CLI/官方协议SDK/Web真实后端/桌面移动端/重启及最终对应完成；外部平台发送缺证 | E.md |

## 最终对应与受影响复验

E/final09-parity-complete.json 于2026-10-22T04:26:03.980Z记录 source2891/root4/build3301/SDK57三项对应/prepared3629/registered tests70 全 differences=[]；09 build/prepare/pack/offline install实际0。SDK源未变，明确复用08，不假称09重新构建SDK。

08→09仅SopExecutionHost.ts与AlwaysOnRuntime.ts生产变化。Host/SOP新方法4/4、受影响Host3/3、phase映射1/1、真实installed AlwaysOn1/1和定向strict0；每项独立记录，不合计成一个全套。08两项生产首红保留。

D/always-on-resources09-result.json于2026-10-22T04:31:49.125Z实际0、1/1、0skip。补同源mjs资产前import失败另留。实际plan/state/history为failed，非unknown；原receipt确认Transcript保存，不确认shell效果原子提交；三个原host PID+starttime均退出，独立另一运行未被误取消。cgroupConfigured:false，可选browser MCP缺依赖仍未验。

## 不可计通过的剩余

| 项目 | 状态/启动条件 |
| --- | --- |
| 17外部渠道 | 缺真实平台账号与明确发送授权；本地ApiServer/Webhook不替外部平台 |
| 真实provider本轮live | 既有100元授权与15POST记录保留，费用unknown不当0；需能保障累计预算的实际信息后由E唯一发送 |
| Linux实际cgroup quota | 当前闭包无delegated root配置；需可用隔离资源条件，不擅改系统权限；拒绝未配置不替真实限额验证 |
| Windows/旧sidecar | 用户暂缓 |
| F1累计树预算 | 用户排除 |

能力边界：不可重建来源如实返回原因；live-only实体冷历史不完整；本地read不承诺物理强取消；没有不存在的entities/stats/usage CLI；未配置prompt/agent Hook evaluator不认证；残锁无自动清理、未决恢复拒绝；diskfull未注入；Linux可选browser MCP失败不由本次取消链覆盖。详见各组账本，非新增义务或隐式PASS。

## 2026-10-22 后续补验收口（取代上文剩余项状态）

用户将17外部渠道改为暂缓，不计PASS。provider和cgroup两项已完成有限补验并获C独立签收，原先“缺证”状态仅保留为历史。

- Provider：consumer09原native Anthropic→LLMCenter `/v1/messages`，配置备选 `claude-sonnet-5` 实际单POST得到有效文本、stop和responseComplete，原attempt completed及持久settlement/query一致、重复查询零写、foreign unknown、owner关闭/reader释放。默认CLAUDE_5boy00返回模型不存在的失败保留，默认配置未修改。不扩大到Google/OpenAI/Responses或新一轮SDK/Gateway全链。累计18POST=17generation+1count；成功请求usage21/13/34，0.000258 USD仅built_in_estimate，累计费用仍unknown；已停止发送。原证据位于 `/Users/a1/.codex/artifacts/pilotdeck-provider-recheck-20261022/E/diagnostic-02/`，C.md续包独签。
- Cgroup：jinan40临时用户delegated unit，原candidate09 provider真实memory96MiB分配256MiB触OOM137/oom_kill增加；实际nsjail子组pids.max6/current6/events.max1与fork errno11；CPU验证仅RLIMIT(1,1)，不是cgroup CPU bandwidth。provider stop实际populated/current降0并dispose去组，原lease sleep经SIGKILL退出、同releasePromise、父叶组删除。最终systemd实际0，cleanupErrors为空，六轮专用路径最终无残留；前五轮失败保留。独立B为前后存活探针，不宣称持续pending。C完整只读复核原脚本/JSON/journal和工具退出并签收（见C.md cgroup最终段、D最终报告）。无sudo或共享父层改权，无生产改动。

本轮两个指定缺口已闭合，可按选定支持范围验收收口。Windows/旧sidecar仍暂缓，F1排除；其他未声明能力边界沿各组账本，不声称46模块全部认证、全平台或无缺陷。无需因历史unknown费用继续请求或恢复轮询。无commit/push/deploy，原dirty保留。
