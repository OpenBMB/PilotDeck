# F2–F4验收矩阵

2026-10-21，E唯一writer。基线e109f3657加本轮A–E scoped实现。协议依据[C合同](C-protocol-contract.md)。以下按实际入口与原工件持续更新，不以某组complete代整体完成。零外部provider新增请求，原累计15POST保持；Windows/旧sidecar暂缓，F1/UI/模型remote Provider不做。

| 交付 | 实际入口/方法与内容 | 已过最小断言/原工件 | 剩余与状态 |
| --- | --- | --- | --- |
| F2恢复 | AcpGatewayAdapter.loadSession→root/Registry→A原validateAgentProjectSessionLoad/Factory requireExisting，纯原history后重建权限/MCP | E-F2-load2/2；A跨进程native scope/损坏/未决拒绝及Factory drain；D真实LocalGateway MCP旧stop等待、新绑定、权限清空、失败rollback；最终官方ACP client→安装bin创建/退出/新进程load零model调用/继续含旧新prompt | 本轮profile通过；旧无scope会话明确不可load |
| F3a命令 | root pilotdeck-acp/pilotdeck-a2a bins；prepare-protocol-package生成独立@pilotdeck/protocols | Node22独立SDK/memory/CLI依赖闭包编译exit0；真实pack/install后直接bin无源码loader；4进程exit0；ACP stdout纯JSONRPC，正常/deny无文件/cancel/EOF/cold load均过 | 本轮profile通过；项目须先在原catalog注册，命令不代注册；未发布 |
| F3b公开SDK | @pilotdeck/sdk/a2a及root exports createA2AClient、公开typed Send/Get/Cancel/Stream/Subscribe；followup用SendMessage(taskId) | C冻结参考server全方法/drop→unknown→query无重发；真实SDK tarball独立consumer公开类型noEmit exit0和运行exit0；installed SDK→installed server四Part/stream/history/cold query/permission followup/scope拒；RPC unknown保rpcData小测试1/1+strict0 | 本轮profile通过；无原usage不造数，未知不盲重发 |
| F4内容 | mapper与公开SDK支持text/data(anyJSON含null)/raw标准及URLsafe可无padding/url，原payload及index/name/media/metadata保留，不fetch URI | C mapper18断言/合法raw与坏raw；C原Host prepare→admission→完整Part execute/query；A原receipt冷热内容4/4；installed SDK单Message真实四Part含null和URLsafe无padding raw | 本轮profile通过；不含媒体解码，参考SDK会丢data:null限制见C合同 |
| F4历史 | Task status.message/history/artifacts分别映射；historyLength省略/0/N；A原commit事实冷热query | C原durable append/替换/重复事实与HTTP参考两端；A scope/坏log/冲突拒；installed服务重启GetTask(1)与warm严格相等且零新model请求 | 本轮profile通过；原事实权威，不另建业务history |
| F4流式 | SendStreamingMessage/SubscribeToTask SSE，Task→status/artifact→terminal/interrupted/可选末Task；lastChunk仅artifact | C参考两端与SDK流互通；B helper11及server3反例；D detach一次effect；installed官方stream/subscribe→真实provider hold barrier→CancelTask→末取消，installed SDK流3事件；unknown取消原生提交及RPC结构回归1/1 | 本轮profile通过；Host有限消费port仍非流式，订阅当前及未来、不冒任意历史重放 |
| F4 server | startA2AServer及真实pilotdeck-a2a；原Gateway运行/B helper+A native facts，D scope/permission bridge | D原read_skill allowlist/权限allow、deny、stop、unknown commit失败清理；installed官方send/get/cancel/stream/subscribe全方法，同context多task隔离；permission followup完成、错scope/无token拒、服务重启冷query | 本轮profile通过；无配置不启动；即时取消未确认保持unknown，不造CANCELED |

最终工件根：`/tmp/pilotdeck-F234-e109-E`；源码隔离副本`source`、真实安装`consumer`、最终tarball `protocols-final/pilotdeck-protocols-0.1.0.tgz`及`protocols-final/pilotdeck-sdk-0.1.0-alpha.0.tgz`。安装综合driver为`tests/gap-acceptance/E-F234-installed.spec.ts`，工件`evidence/E-F234-installed.json`及`E-F234-installed-final.log`，先前v5成功保`E-F234-installed-v5-success.json`（C有限复核），最终仅README随包同步，生产代码未变。C包外类型`consumer/C-F3-types.mts`，命令及边界见C.md。24个本轮生产TS文件逐字比较与构建副本一致，未写shared dist/node_modules。

失败过程保留：首次rsync父目录缺失exit12；bin symlink入口未执行、fixture漏原catalog注册、打包漏skills、官方StreamResponse fixture未转ProtoJSON、取消未确认误返WORKING、permission followup旧interrupted Promise误返WORKING。对应`evidence/E-F234-installed-*-failure.json`保留。生产修复为CLI入口realpath、带skills运行资源、取消先提交原unknown并输出RPC data、SDK保unknown/rpcData、followup重建等待。取消正常路径明确等待真实localhost provider已收到，不将原unknown反例冒取消成功。E-F4-cancel-unknown原生事实回归1/1；B/D受影响server用例5/5（同轮新E fixture漏permissionDecide导致timeout，补齐后单独1/1），最后严格编译exit0。

F2–F4以上选定profile已完成实现和本地确定性验收；P0-31全局归并由协调结论负责，本表不自动宣称项目整体迁移通过。外部provider新增0，历史15POST/费用未知保持，未新增live取消验收。Windows/旧sidecar暂缓，未commit/push/部署/发布。
