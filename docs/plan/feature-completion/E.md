# E组 F2–F4任务

负责F2 ACP session/load adapter/transport和真实CLI冷恢复，F3a可安装ACP bin+包外运行，F3b公开A2A SDK，F4完整client/server/history/stream/更多内容接线与真实参考SDK互通。原adapter/mapper/projector/transport/CLI/Registry/Bundle/SDK/manifest唯一writer；不跨写A Factory或B运行。先读取A/B/C/D接缝并直接交接，不逐小批等批准。公开server必须真实可启动、Card/鉴权与所有选定方法，SDK真实pack独立安装验证，不用测试私拼冒入口。维护acceptance.md逐方法/内容/场景状态，不把完整实现缩成设计或子集。可拆内部步骤持续执行目标。

## 唯一Writer与接口

E现有写集：`src/adapters/acp/{AcpGatewayAdapter,AcpStdioTransport,GatewayAcpContentProjector}.ts`、`src/adapters/a2a/{A2AClientAdapter,A2AContentMapper}.ts`、`src/cli/{pilotdeck-acp,createLocalGateway,ProjectRuntimeRegistry,SessionA2AOperation}.ts`、必要原E Bundle、root/package SDK manifests与SDK公开入口。新增E写集：`src/adapters/a2a/A2AServer.ts`、`src/cli/pilotdeck-a2a.ts`、`packages/sdk/src/a2a.ts`、本目录`acceptance.md`及E-F系列命名测试。没有新增同责store/registry/retry/history；server task事实必须由A原持久事实接口提供，运行由B原Gateway提供。

冻结ACP SDK2.0.0 stable protocol1、A2A参考SDK1.3.0对应现有ProtoJSON1.0；C核标准Part与流式合同，E写mapper。F2 adapter拟新增`loadSession({sessionId,cwd,mcpServers})`→原root恢复校验/prepare→原Gateway历史投影，不从通知副本恢复执行资格。A交恢复合法性与历史事实入口；D交重新绑定权限/MCP与可信server scope。F4 server沿Gateway submit/abort与A任务持久事实，不用进程内task Map代存储。

最小断言：ACP真实官方client/CLI跨进程load后继续且旧效果不重放；pack安装直接bin/纯协议stdout；A2A Part全部四类校验/原来源保留，历史条数冷热一致，真实参考client/server send/get/cancel/stream/subscribe与断线unknown，公开SDK真实tarball包外types/runtime。先完成adapter/打包，再server/SDK与原owner接缝合并，不重跑旧green。

goal实查仍为旧blocked，无resume工具；本次不创建冲突goal、不假complete，按新授权持续实施。原dirty lock保留，独立输出构建，累计live仍15POST，未新增请求。

## 最终交付与验收

完整方法/内容/失败边界以[acceptance.md](acceptance.md)为准。F2 load adapter/transport/root/Registry，F3 SDK与可安装bin，F4完整四Part、history、stream/subscribe与server已落。原A storage/facts、B GatewayTurnExecution、D scope/permission bridge仍各唯一owner；无第二业务store。新增E取消回归`tests/adapters/a2a/E-F4-cancel-unknown.spec.ts`。

独立目录`/tmp/pilotdeck-F234-e109-E/source`以Node22编译SDK、memory、两CLI及sidecar传递依赖均exit0；包外最终tarball在`protocols-final/`，真实安装`consumer/`。24个本轮生产TS文件与构建副本逐字一致。原shared dist/node_modules/dirty lock保持。CLI symlink main检测已修为realpath；包内builtin plugins/UI原运行assets/skills与本地SDK/memory依赖全部带入。README明确原项目catalog注册和配置前提。

最终真实installed driver：`tests/gap-acceptance/E-F234-installed.spec.ts`，官方ACP2.0.0与官方A2A1.3.0、installed public SDK连接真实安装bin，所有model为localhost fixture。ACP new→prompt→EOF退出→新进程load零model→历史通知→继续含旧新prompt；缺会话拒绝、deny无file、cancel/EOF。A2A send/get/cancel/stream/subscribe五方法、四Part含null/URLsafe无padding raw、同context不同task、permission followup/错scope、重启冷query无新model。4bin均exit0。工件`evidence/E-F234-installed.json`、最终log；C已有限复核v5 hhJKGM成功及最新包外公开types noEmit0。

新增两个真实反例已修：取消未确认不能回WORKING，现等待released持久unknown后输出error.data={taskId,execution:result_unknown}，SDK result unknown并保rpcData；permission followup重置旧interrupted Promise，blocking send等待后续终态/新权限等待。B确认取消边界；正常cancel等原provider hold已收到；E原生unknown回归1/1、C SDK unknown1/1+strict0，B/D相关5/5。首次E回归fixture漏permissionDecide导致timeout已保留事实，补齐后1/1，不弱化生产。初次安装/扩展失败JSON均保存，详见矩阵。

本组F2–F4选定profile完成，整体P0-31由协调归并。旧blocked goal无resume能力，未伪改complete。累计外部POST仍15，本轮0；未commit/push/部署/发布，Windows/旧sidecar暂缓，UI/模型remote Provider/F1不做。
