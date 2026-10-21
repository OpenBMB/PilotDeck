# B组 R0缺口修补

2026-10-21。本轮按 README 最新用户启动节执行 S2 两个 Manager caller 日志、等待/finite 领域交接及 S6 descriptor 旧reader准备；不实施 F1–F4、不发 live 请求、不改原 lock/安装/shared dist、不提交推送部署。

## 写集、基线与 goal

- 唯一新增写集：本文与 `tests/gap-acceptance/B-continuation-logging.spec.ts`。暂未发现需修生产的具体反例，原生产文件不改。
- 当前 worktree：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`；代码基线 `2412469877d8862fc5ae963590dc50cdb81ba257`；原 `pnpm-lock.yaml` dirty 保留。
- 实际 `get_goal` 返回 null 后创建本轮无预算 goal，createdAt `1792560002`；范围为两caller专项、S1冻结环境最小验证、A领域交接及S6准确阻断，不复活旧目标。
- 动态/strict 已绑定 E 的 [S1冻结安装](S1-baseline.md)：`/tmp/pilotdeck-gap-acceptance-20261021-E/source`，Node `22.23.3`、pnpm `10.32.1`。原commit加本轮测试overlay运行，不是原commit零修改。
- 精确B overlay仅 `tests/gap-acceptance/B-continuation-logging.spec.ts`，同相对路径复制；没有生产overlay、manifest/lock/node_modules/dist/lib同步。Manager、SubagentDeadline、catchLogging与原checkout逐文件cmp均exit0；本轮该三路径无git修改。其他组overlay由各自原writer负责，B不签其运行结果。

## S2 两个准确 caller

原来源：ME `454–473` 等待/unknown，`479–494` 父子/借用/drain；阶段4 B 表 `1031–1039` 已明确缺证；G7/S2 只补该缺口。driver通过真实 Manager 公开 start/disposeChild/drainDescendants 进入原caller，Host/provider为受控夹具，不声称模型、native持久或官方remote互通。

| operation | 新断言与边界 | 当前状态 |
| --- | --- | --- |
| `continuable-subagent:terminal-inspect` | 原inspect TypeError/code、warn、准确child session；unknown且无result reference，无新执行/重复notice；logger失败及stderr再失败均不改变unknown、不递归/不写业务stdout | 通过，3种sink模式 |
| `continuable-subagent:deadline-dispose` | 实际deadline触发原memoized dispose；gate未释放前Manager仍持有child、无inspect/notice；原dispose Error在两层AggregateError中保同一对象；drain不提前结束、不重试；warn及准确child session、logger/stderr失败隔离 | 通过，3种sink模式 |

每个caller三种sink模式，共6个不同测试，不累加复跑。日志只允许原safe name/code/thrownType与可信session字段，原Error message不泄露；不由日志推业务成功。stdout mock透传Node test runner二进制报告，仅记录业务string写入；原helper使用string写入，断言该路径零stdout。不由此推广任意二进制业务输出。

## 等待/finite 给 A 的接缝

已直接交A：accepted/consumed分离；旧 `confirmation-only`、`entries:[]` B夹具不能证明native恢复。finite沿原 `OneShotSubagentPort.consumeA2AObservation` 与 A `loadA2AObservationFacts` 的真实source/refs及原终态消费位置；remote、localRelease、observationPersistence、usage四类事实不互代。等待/unknown不得进普通成功report，同context多task按完整binding/task/refs冷读，不能按内容相同去重。A唯一写跨进程恢复driver，B不另造替代恢复链。

## S6 descriptor 准备与阻断

冻结旧发行/支持窗口/兼容方向由 E/A 提供，本轮未取得实物时保持外部缺证。现有reader `src/agent/sub/SubagentDescriptor.ts` 严格拒未知key、未知version返回undefined；v1 one-shot，v2 continuable的新可选 `definitionMaxTurns`/`operationDeadline` 可能触及旧严格v2 reader，这是待实物验证风险，未宣布已证实兼容失败。

准备矩阵：v1原样；v2无新字段；limit4/null/undefined；单独/同时deadline；未来version/未知key/非法limit与deadline；首条descriptor权威。旧读新/新读旧只测承诺方向；精确字段可读与完整执行世界恢复分开，只读不升级、失败保原数据。不用当前源码改version或legacy fixture补造旧发行，不重复当前reader原green认证旧兼容。

E后续直接交接的发行实查：GitHub `v2026.10.20/17/16` 是真实桌面发行；public npm `@pilotdeck/sdk` 查询E404；本地 `v2026.10.17` commit `52660d51` 无 `packages/sdk/package.json`。这些事实来自E原核查回交，B没有另发网络查询或安装旧版；接到交接时最终 `S-E.md` 尚未落盘，最终证据索引沿E交付。桌面发行存在不等于已取得受支持SDK/peer/descriptor reader实物，支持窗口与兼容方向仍未明确，S6维持外部缺证。

## 执行记录

cwd均为 `/tmp/pilotdeck-gap-acceptance-20261021-E/source`，命令前缀 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`；`set -o pipefail`经tee保留raw日志与命令真实退出。证据根 `/tmp/pilotdeck-gap-acceptance-20261021-E/evidence`。

```sh
node --import tsx --test --test-timeout=60000 tests/gap-acceptance/B-continuation-logging.spec.ts
node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/gap-acceptance/B-continuation-logging.spec.ts
```

| 轮次 | 实际结果 / 原始工件 | 解释 |
| --- | --- | --- |
| 首动态 | exit1，chunk `fd6ed3`；`B-continuation-logging-attempt1.log` | stdout mock截获Node test runner二进制报告并触发断言污染；不是生产反例，不从受污染报告推业务pass计数 |
| 首strict | exit2，chunk `13ab80`；`B-continuation-logging-strict-attempt1.log` | TS18048：`f.disposeGate`可能undefined；夹具局部绑定修正 |
| 修后动态 | **6/6、fail/cancel/skip=0、exit0**，chunk `660a57`；`B-continuation-logging-attempt2.log` | 仅修fixture：stdout二进制报告透传，gate局部const；六项均受stdout夹具影响，故精确新文件重跑；不累计12项 |
| 最终strict | **exit0**，chunk `2da28f`；`B-continuation-logging-strict-attempt2.log` | 新专项递归依赖闭包；空日志不推exit0，退出来自实际exec结果 |

没有生产修补，也没有旧green全套复跑。原lock numstat仍419/415。已向A直接交两个caller结果和等待/finite接口边界，向E交精确overlay与出口。

## 有界结论

S2 B两个明确日志动态空格已关闭，原unknown/错误身份/drain边界保持。A四类两进程恢复由其driver实际判定，本报告不代签。S6因未取得真实受支持旧发行/reader及方向保持外部缺证；已完成可交付条件与矩阵准备，不伪造旧包。F1累计树预算仍未实现且本轮未开发。局部日志补证通过不意味着M1、阶段3、阶段4整体通过。

本轮最终goal与文档检查结果见交付工具记录。
