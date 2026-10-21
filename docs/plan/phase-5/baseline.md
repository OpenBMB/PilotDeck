# 阶段5基线与验证范围

2026-10-21。工作树standalone-alpha1-claen-1009/PilotDeck，分支standalone_alpha1_clean_1009，已提交并推送codearts的基线cb71a0b68。本轮修复与组表未提交，原pnpm-lock.yaml改动独立保留。

最终隔离根：/tmp/pilotdeck-phase5-E-raCurj。source由基线archive加snapshot.json所列9文件（8生产TS与protocols README）组成。source-package-correspondence.json的mismatched/packageMismatched均为空，协调已实读；详E.md准确文件表和构建命令。D Scope/Bridge只补注释，行为修复在其Tracking。

两包为protocols-complete/pilotdeck-protocols-0.1.0.tgz、pilotdeck-sdk-0.1.0-alpha.0.tgz；consumer真实离线安装。installed-complete.log为1/1、0fail/cancel/skip；对应JSON四CLI退出0，21次localhost确定性请求。原SDK/memory/四CLI入口strict和包外types exit0由E执行并交证。不声称全仓build或全suite。

首包漏动态入口导致MODULE_NOT_FOUND失败保留在installed-missing-sidecar日志/JSON；补既有入口编译后才通过。依赖环迁移漏exact、SDK坏shape、权限事实顺序及cold准入的原失败均沿各组表保留。没有新增外部模型调用，原15POST及费用unknown保持。

工件在临时目录，未发布/部署；路径存在和本轮实读不保证永久保存。A–E均报告实际goal complete，协调无goal。
