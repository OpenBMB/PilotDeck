# F2–F4选定范围联合收口

2026-10-21。基线e109f3657加本轮未提交改动。按用户选定范围，F2 ACP恢复、F3可安装命令+A2A公开SDK、F4内容/历史/流式/server实现与本地确定性联合验收通过。逐方法入口、原件、原失败及限制见acceptance.md和A–E组表。

## 交付

- F2：原持久事实与scope校验；跨进程session/load不发模型、继续prompt包含历史；权限/MCP重建、缺失/损坏/未决事实拒绝及原资源清理。
- F3：真实protocols/SDK tarball独立安装，安装后bin脱离源码loader可运行，公开SDK包外types与runtime通过。项目需先在原catalog注册；命令不代注册。
- F4：标准四类Part保真、history及冷query；原生stream/subscribe及unknown/取消语义；真实server鉴权/skill执行约束/权限followup/同context多task隔离。沿原native事实和owner，无第二业务store。

A恢复/持久/Factory、B原运行屏障、C独立协议/内容、D权限/MCP/真实资源门禁与E实际装配分别交付。E旧goal工具blocked且无resume，不伪造complete；以实际代码和工件判断本次交付。

## 最终包与验证

包目录 `/tmp/pilotdeck-F234-e109-E/protocols-final/`：pilotdeck-protocols-0.1.0.tgz、pilotdeck-sdk-0.1.0-alpha.0.tgz。真实安装consumer与隔离构建source同根，原shared dist/node_modules/dirty lock未写。

协调只读核最终E-F234-installed-final.log：安装综合1pass/0fail/0cancel/0skip，约9.97秒；E-F234-installed.json四个安装bin退出0。官方ACP客户端跨进程load/continue/deny/cancel/EOF与官方A2A client、installed SDK的send/get/cancel/stream/subscribe/内容/history/冷query在该包验证。C已独立核前一生产相同版本及包外类型、SDK unknown；最终包差异仅README注册前提，E报告24个生产TS与构建副本一致。定向strict与最后unknown原事实回归、B/D受影响回归均过，不声称全仓测试重跑。

## 保留边界

本轮模型为localhost确定性fixture，新增外部provider请求0；此前M1真实provider结果仅沿其原范围复用，累计外部15POST及unknown费用不变。本轮不证明外部真实provider跑完所有新功能。旧无scope会话不可load；订阅当前/未来事件不承诺任意历史重放；不包含媒体解码；参考SDK丢data:null的限制已明确。原取消unknown/失败日志保留，不能将无确认取消伪装CANCELED。

Windows、旧sidecar兼容暂缓。F1树预算、UI、模型remote Provider不做。没有提交、推送、发布或部署；tarball现位于临时目录，交接/持久保存仍需安排。

## P0-31归并边界

本次通过的是已明确F2–F4支持范围及其受影响联合门禁，不等价P0-31原全项目/全迁移/发布验收通过。原P0-31还包含浏览器、StaffDeck/SOP、外部示例、发布/应用维护及阶段3其他原来源；这些不能由当前协议包覆盖。后续完整最终验收应逐条复用M1/F2–F4证据，列这些原来源的已有证据/适用性/真实缺项；不将其未经核定地全部宣称未实现或全部通过，不无理由重跑已绿。

本轮已授权实现和选定范围验收收口，停止f2-f4心跳。后续提交/发布、原全项目P0-31额外执行不自动启动。
