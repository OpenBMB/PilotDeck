# 固定候选全协议验收：有限范围收口

2026-10-22。最终候选：full-protocol-20261022-E-candidate-09。

原A–E完成本轮授权内、声明支持范围的具名可执行验收和确证缺陷修复；C独立复核原反例、方法映射及跨边。最后B五项本地缺证已闭合，包括真实SOP HTTP方法、Host启动排空、installed Cron控制、工作区部分准备失败和AlwaysOn真实Gateway/Linux资源取消。生产与安装产物对应已核。

结论是上述有限支持范围收口，不是“46模块全部认证”、全平台或无bug保证。17外部渠道、本轮真实provider、cgroup真实限额仍缺证；Windows/旧sidecar暂缓、F1排除。完整汇总见 [matrix.md](matrix.md)，原方法和证据见 [A.md](A.md)、[B.md](B.md)、[C.md](C.md)、[D.md](D.md)、[E.md](E.md)。历史首红、纠正及逐版本证据均保留，不把不同运行计数相加为全套。

未commit/push/deploy，原dirty lock及未提交改动保留。仅外部条件及已披露能力边界剩余，本轮半小时心跳停止，不无限轮询，不归档会话。各组goal只能按其实际有界目标完成；协调无goal，也不替子会话伪造goal状态。

## 2026-10-22 后续补验收口（取代上文剩余项状态）

用户将17外部渠道改为暂缓，不计PASS。provider和cgroup两项已完成有限补验并获C独立签收，原先“缺证”状态仅保留为历史。

- Provider：consumer09原native Anthropic→LLMCenter `/v1/messages`，配置备选 `claude-sonnet-5` 实际单POST得到有效文本、stop和responseComplete，原attempt completed及持久settlement/query一致、重复查询零写、foreign unknown、owner关闭/reader释放。默认CLAUDE_5boy00返回模型不存在的失败保留，默认配置未修改。不扩大到Google/OpenAI/Responses或新一轮SDK/Gateway全链。累计18POST=17generation+1count；成功请求usage21/13/34，0.000258 USD仅built_in_estimate，累计费用仍unknown；已停止发送。原证据位于 `/Users/a1/.codex/artifacts/pilotdeck-provider-recheck-20261022/E/diagnostic-02/`，C.md续包独签。
- Cgroup：jinan40临时用户delegated unit，原candidate09 provider真实memory96MiB分配256MiB触OOM137/oom_kill增加；实际nsjail子组pids.max6/current6/events.max1与fork errno11；CPU验证仅RLIMIT(1,1)，不是cgroup CPU bandwidth。provider stop实际populated/current降0并dispose去组，原lease sleep经SIGKILL退出、同releasePromise、父叶组删除。最终systemd实际0，cleanupErrors为空，六轮专用路径最终无残留；前五轮失败保留。独立B为前后存活探针，不宣称持续pending。C完整只读复核原脚本/JSON/journal和工具退出并签收（见C.md cgroup最终段、D最终报告）。无sudo或共享父层改权，无生产改动。

本轮两个指定缺口已闭合，可按选定支持范围验收收口。Windows/旧sidecar仍暂缓，F1排除；其他未声明能力边界沿各组账本，不声称46模块全部认证、全平台或无缺陷。无需因历史unknown费用继续请求或恢复轮询。无commit/push/deploy，原dirty保留。
