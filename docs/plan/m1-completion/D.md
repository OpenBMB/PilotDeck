# M1-D：必需环境范围与最小资源交接

> 最新用户授权 Linux 续测结果见文末：jinan40 delegated 单项已实际 PASS，临时资源已清理；准确规范原件已从 Git 历史找回。Windows 用户暂缓，未验收。下文早期“未执行/缺原件/待授权”保留为历史，不作最新状态。

2026-10-21。按[本轮范围](README.md)完成 D 有界交付；不是 M1/G5 通过。基线修补提交 `a6f2fbcd8`，原 `pnpm-lock.yaml` dirty 保留。本轮仅新增本文，没有生产、测试、依赖或系统资源变更，没有 provider/live/count 调用，没有提交、推送或部署。以下资源命令是给具权限 owner 的具体准备方案，本轮未执行。

## 原来源与准确剩余

以[P0-29 原 60 来源](../phase-2/P0-29-evidence.md)及其阶段1–2前置为边界，不扩阶段3/4/F。重复引用只保留一份实际缺口：

| 原行/权威入口 | 真正必需的 D 子义 | 已有证据与本轮结论 |
| --- | --- | --- |
| D coverage L71 / SEP-07；B L111、217；C L159 | 本地与真实 Linux/nsjail 的适用同契约行为，资源限制及实际隔离；不能由 native world、Darwin 或工具存在代签 | [S-D](../gap-acceptance/S-D.md) 的 Linux 拒绝/import/fork/process 四个 distinct 已绿；delegated enforcement/kill/release 仍缺证。历史完整 run 的 FAIL 保留，不称已完成完整同契约验收。 |
| D coverage L159；P0-13 / SEP-08 | 原 provider 创建失败清理、stop/drain、session generation 隔离和资源释放；已知合同无需等待缺失规范才可修复 | S-D 已关闭无 cgroup 的明确子义；cgroup 子组 rollback/kill/release 仍须合法 root。[D 阶段2结果](../phase-2/D.md)已交 R1 1/1、R2 2/2 及各 strict0，限定确定性 adapter/原方法合同；本轮直接复用，不另造全组合或扩为实际 OS 认证。 |
| P0-28 前置 / [依赖表](../phase-0-scope-and-dependencies.md):108 | sandbox 规范原件、适用版本及权威来源；阻断 29 隔离认证和 10/13 中尚未明确部分 | 续核找到历史指定路径 `docs/architecture/session-sandbox-development.zh.md`，当前不存在，原件版本未记录；不能将现行实现反推为规范。准确引用链见下方续核。已知 SEP owner、stop/drain 与实际资源行为仍按现有合同判。 |
| [SEP-07/08 与 owner](../../architecture/module-entity-contract.zh.md)；原 X15 | SEP-07 明文要求本地及真实 Linux/nsjail；[X15 正文](../../architecture/agent-runtime-migration.zh.md)要求 generator、交付、Registry 屏障与旧 run 隔离 | 这些正文没有一项“所有 Windows 产品功能必须通过”的独立普遍要求。原 P0 表 X15 的 Windows 缺证仍保留，不能据此自行 N/A；须由支持窗口/profile 确定适用 Windows 的准确入口及版本，之后补相应动态证据。 |
| [阶段1 catch 收口](../phase-1/closeout.md):48、54 | Windows nativeFolderPicker/processJob（含 C#）和安装异常路径的动态范围 | 原 owner 是 C/E，现只有源码/结构证据；不是 D/Linux cgroup 前置，也不能由 D 扩成整个 Windows 安装验收。若支持 profile 适用，交对应 owner 动态验证。 |

本轮复核 `git diff 2412469877d8862fc5ae963590dc50cdb81ba257 a6f2fbcd8 -- src/sandbox src/tool/execution-world scripts/session-sandbox-delegated.mjs` 为空；`git diff a6f2fbcd8 --` 同路径及两根 D-platform 测试也为空。S-D 的独立源码/依赖/产物和四项已绿结论按其限定直接复用，首轮 fork timeout 与定向通过均保留；没有重跑。未发现当前权限内另一个确实缺证且可独立运行的 D 项，不为增加 PASS 数补造用例。

## cgroup 最小输入

直接依据 [NsjailCgroupLease](../../../src/sandbox/nsjail/NsjailCgroupLease.ts)、[NsjailProvider](../../../src/sandbox/nsjail/NsjailProvider.ts)和[现有 helper](../../../scripts/session-sandbox-delegated.mjs)：

- Linux cgroup v2，专用于本包、uid `52005` 可使用的 delegated service/root。明确主机 `jinan40`、unit 名、运行时间窗口、执行授权及父层清理 owner；不接受其他任务的 root 或 `/sys/fs/cgroup` 系统根。
- 该 root 具备 `memory`、`pids` controllers；可遍历、创建/删除 session 子组、启用下层 `cgroup.subtree_control`、写 `memory.max`/`pids.max`/`cgroup.procs`/`cgroup.kill`、读取 `memory.events` 及递归 `cgroup.procs`。父层须真正委托控制器和 nsjail 子进程迁移权限，单个文件可写不算可用。
- helper 将自身移入 `supervisor` 子组，空出 service root 的直属进程后写 `+memory +pids`；随后启动的 runner 留在 supervisor，原 provider 在 service root 下拥有 `session-<storage identity>-<key>-<generation>`。不能省略此步骤直接对含进程的 domain root 启 controller。
- `maxCpuSeconds` 走 nsjail `--rlimit_cpu`；原实现不要求 cpu controller，本请求也不增加该要求。当前 kernel `5.15.0-60-generic` 与工具/rootfs 的观察来自 [R0-D](../gap-acceptance/R0-D.md)，本轮未重复探测或据其推断 delegation 已修好。
- 原件需提供可读的权威文档/版本/适用 profile/维护 owner，并指出相对于已知合同的额外隔离与回收要求；未提供前，其未定义子义保持不可判，不发明资源上限或回收 SLA。

当前已知 SSH scope 不可写、旧 service 不存在、app.slice 单文件可写不足；旧 nsjail Permission denied 不因此关闭。若用户 manager 没有取得父层 delegation，下面命令也不能替代 Infra 的授权和父层准备。D 不提供或执行任意 `sudo/chown/chmod` 系统树修改作为兜底。

## 给资源 owner 的准备及单项执行命令

前提：owner 已批准创建下面专用 user service，用户 manager 已得到 memory/pids 委托，且不存在同名活动 unit。沿用 S-D 的独立目录；`source` 为原归档加最终两个 D 测试 overlay，`built` 为其已成功 strict 产物。上述差异为空支持本 D 范围复用；本命令不代表其他组完整当前提交 build。

命令由 `uid52005` 的授权会话执行。systemd 创建并清理父 service，helper 仅在该 service 内准备 supervisor/controller；原 provider 仅负责自己创建的 session 子组。systemd 在正常/异常退出后清理 unit 剩余进程，不能用这种父层清理代替测试内原 provider 的 PID/group 退出断言。

```sh
systemd-run --user --wait --pipe --collect \
  --unit=pilotdeck-d-m1-20261021 \
  --property=Delegate=yes --property=Type=exec \
  --working-directory=/tmp/pilotdeck-gap-acceptance-20261021-D-linux/source \
  /usr/bin/env -u NODE_OPTIONS -u PILOTDECK_D_S5_MODE -u PILOTDECK_NSJAIL_CGROUP_ROOT \
  PATH=/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin:/usr/bin:/bin \
  LD_LIBRARY_PATH=/home/liyishan/.local/lib \
  PILOTDECK_NSJAIL_BIN=/home/liyishan/.local/bin/nsjail \
  PILOTDECK_NSJAIL_ROOTFS=/tmp/pilotdeck-rootfs-acceptance-20261007-v3 \
  PILOTDECK_D_LINUX_ARTIFACT_DIR=/tmp/pilotdeck-gap-acceptance-20261021-D-linux/evidence/M1-delegated \
  /home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node \
  scripts/session-sandbox-delegated.mjs \
  /home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node \
  --experimental-default-type=module --test --test-timeout=120000 \
  --test-name-pattern='^S5 delegated limits creation rollback and actual process tree release$' \
  /tmp/pilotdeck-gap-acceptance-20261021-D-linux/built/tests/gap-acceptance/D-platform.spec.js \
  > /tmp/pilotdeck-gap-acceptance-20261021-D-linux/evidence/D-M1-delegated.tap 2>&1
```

这是一条真实 delegated 分支的最小补证命令，选择一个原测试，避免复跑四项已绿。helper 自动从当前 `.service` 的 `/proc/self/cgroup` 取得绝对 root 并传入 `PILOTDECK_NSJAIL_CGROUP_ROOT`；无需猜测或借用 app.slice 路径。若由 Infra 直接交付专用 root 而不用 helper，必须提供准确绝对路径、上述权限与相同进程布局，先由 owner 确认真实可用，再替换入口；不得将未执行的权限检查标 PASS。

验收只按真实 TAP/原 `limits.json`：必须 Linux、目标测试实际执行（非 skip）、exit0，`cgroupConfigured=true`，96MiB `memory.max`/6 `pids.max` 与 OOM/fork限制真实触发、CPU 非外层 timeout 结束、实际 host PID 在 stop 后不存在、原 session group 在 dispose 后删除、创建失败 group 清理且 sibling B 仍可写。保留完整失败日志及实际 group 路径，service journal/退出状态用于核环境，不单独证明 enforcement。无有效 `limits.json` 或写权限失败仍缺证，不因 unit 启动成功关闭门禁。

## Windows 与规范的精确交接

仓库已经公开提供 Windows PowerShell 安装及 Windows 桌面 x64/arm64 的构建/发布路径，不能以缺 M1 profile 为由称 Windows 没有产品承诺或直接 N/A。协调/E 仍需冻结 M1 桌面/Gateway/CLI/SDK 各版本和 stdio/进程方式；`v2026.10.20` 只是候选，不是已授权兼容窗口。实际承诺与 runner 的准确映射见下方续核。

若 Windows 属于适用范围，提供已授权 runner 的连接/执行方式、Windows 版本/架构、Node22/pnpm10.32.1、该 profile 的 shell（cmd/Git Bash/PowerShell）及进程树清理方式、独立源码/构建/工件目录与资源清理 owner。之后沿原 X15/SDK/CLI 动态缺口补证；原 win32 参数 fixture 不认证 Windows 进程退出。现有 `tests/tool/command-shell.spec.ts` 的 `cmd shell executes` 是单个真实 cmd 引号路径入口，`tests/tool/subprocess-port.spec.ts` 的 direct program 是 argv 入口，两者不是完整 X15/stdio/tree-cleanup 证明。nativeFolderPicker/processJob/C# 与安装异常仍交 C/E。

因此本轮交接需要三类精确输入：① Infra 的专用 delegated service/root 执行授权及 owner；② sandbox 规范权威原件和适用版本；③ 协调/E 的支持 profile，若含 Windows 再给对应 runner。C provider 预算与真实服务由 C 独立管理，本 D 最小命令零模型请求，不等待预算即可在 delegation 就绪后执行；完整 provider/world 联验仍不得由此代签。

## 本轮验证与 goal

本轮最终文档检查 `8bf124` 实际 exit0：12 个本地链接目标存在、1 段 shell 经 `bash -n` 通过、fence 配对和 whitespace 通过。未创建 service、写 cgroup、运行平台测试或探测 Windows。D 可执行交付范围已收口，外部缺证精确保留。

实际 `update_goal(status=complete)` 成功返回同一 objective，status=complete、tokensUsed=296708、timeUsedSeconds=432、createdAt=1792564127、updatedAt=1792564560，无 token 预算；本轮约7分12秒。此 complete 仅表示上述 D 有界交付完成，不代表整体 M1 已通过；所有本轮命令已退出。

## L/N/W 精确续核（2026-10-21）

此次仍只读原 D 所需引用及本地文档映射，没有远端 probe、绿测、workflow dispatch、模型调用或系统资源修改。当前 HEAD 为 `a6f2fbcd8f807c6678b41c55d7ba8c45e1298db9`，保留原 lock dirty；续核不是新的隔离认证。

### N：原件身份与版本

准确链路为 [A coverage:393](../../architecture/runtime-review-20261016/A/coverage.md) 明确指定 `docs/architecture/session-sandbox-development.zh.md` → [E coverage:40、481](../../architecture/runtime-review-20261016/E/coverage.md) 的 C-SANDBOX/missing 登记 → [P0 原来源:2252](../phase-0-work-items.md) → [阶段0依赖:108](../phase-0-scope-and-dependencies.md) 与 [M1环境表](../milestone-1-reliable-and-traceable.md)。本轮 `test ! -e` exit0，`git ls-files --` 该准确路径无结果；说明当前工作树/索引无此文件，不代表所有历史提交或外部系统都不存在。

上述记录没有指定原件 revision、发布日期或规范版本。当前 [模块契约](../../architecture/module-entity-contract.zh.md) 的 Session Execution Provider `contractVersion 1`、[SessionExecutionModule](../../../src/sandbox/SessionExecutionModule.ts) 的 `version: 1` 是 provider 接口版本，不能冒充缺失专项规范的版本。当前权威主题索引也没有可用的该原件链接。精确待交输入是：规范 owner 提供该路径原件及 revision/适用范围，或由权威维护者正式确认替代入口与对应条款；D 对 world/权限/cgroup、E 对 lease 装配重新映射。此前“准确名称未知”的表述现收紧为“历史指定路径已知，原件及版本仍缺”。没有自行豁免。

### W：确有产品承诺，已有 CI runner 声明，未取得本包运行证据

| 可核来源 | 准确承诺/runner | 仍缺什么 |
| --- | --- | --- |
| [README:295、327–335](../../../README.md) | 提供普通用户 Windows PowerShell 安装、Windows 原生用户路径及 `pilotdeck.cmd` launcher，Node22.13+ | 这是已存在的安装使用承诺，不是本包 Windows CLI/stdio/tree cleanup 的动态结果。 |
| [desktop-windows.yml](../../../.github/workflows/desktop-windows.yml):28–36、53–83 | x64=`windows-latest`；arm64=`windows-11-arm`；Node22.23.1、pnpm10.32.1；native host 验证；process identity/scope、tray、NSIS 安装升级卸载等明确步骤 | runner 标签不是精确 OS image/revision，也不证明本提交 job 已执行或获授权访问；工作流内没有 D delegated/Linux 认证，也不能替代 M1 X15/SDK/CLI 的同链证据。 |
| [desktop-smoke.yml](../../../.github/workflows/desktop-smoke.yml)；[release.yml](../../../.github/workflows/release.yml):84–97 | PR/手动桌面流程调用同一个 Windows workflow；正式 release job 依赖 Linux/macOS/Windows 都成功 | 有仓库 CI/发布入口可复用，不再写成“完全无 Windows runner 声明”。本轮没有运行 workflow 或查询 run；需要对应 commit 的 job/run URL、实际 runner image、完整原日志和原工件，缺失覆盖才由 C/E 冻结最小 Windows 验收 job。 |
| [E本轮发行资料](E.md):23 | `v2026.10.20` 桌面 Windows 实物存在的已登记元数据 | 沿 E 已核资料复用，不下载/重查 release；正式 M1 新旧 SDK/Module peer 窗口和方向仍未冻结，桌面包不能代替 SDK/peer。 |

因此 W 的具体下一动作是协调/E 与仓库 CI owner 对齐：选定本 M1 commit/受支持桌面与 CLI profile，取得已有 Windows x64/arm64 job 的原证据及本包执行权限；原 X15/进程退出缺口按实际覆盖另补。CI workflow 的存在不赋予 D 触发外部运行的权限。Windows 是否适用于产品已有明确正面证据，尚待冻结的是 M1 具体版本/组合与同链证据，不能整项推回一个“是否支持”的问句。

### L：最小授权动作及恢复清理

资源主机是已有授权 SSH 的 `jinan40`，执行账号 `liyishan` / uid52005（沿 R0/S-D 资料，本轮未重探）；专用 unit 固定 `pilotdeck-d-m1-20261021.service`，仅用上方 helper 命令与独立 source/built/evidence 根。执行者是该账号，授权/父层配置责任为该主机 Infra/cgroup 管理 owner；仓库记录未给具体人名，不编造负责人。

1. 若用户 manager 已具备 `memory`/`pids` delegation，最小授权只是允许 uid52005 为本 D 验收创建上述临时专用 service，并在其内移动 helper/runner 到 supervisor、管理原 provider 的 session 子组；不需要永久更改父层配置。授权要覆盖测试窗口和 nsjail 的真实子进程迁移、kill/release。
2. 若用户 manager 缺父层 delegation，由 Infra owner 为 `user@52005.service` 的专用下层 service 提供所需 memory/pids 及 cgroup v2 写入/迁移权限。具体父层配置必须由该主机 manager 实态决定，当前资料不能推定已有 Delegate 或可安全改写哪个系统 drop-in；D 不运行通用 sudo/chown/chmod，也不借 app.slice/其他任务 root。owner 交付上方 service 可运行的授权边界及实际 root 即可，不要求移交整个用户树控制权。
3. 正常运行由原 provider 完成 session group kill/release 并生成 `limits.json`；systemd 随 unit 退出收尾 supervisor/残余进程并回收临时 cgroup，`--collect` 回收 transient unit 元数据。provider 的退出断言必须先完成，系统最终兜底不记成 provider PASS。TAP 和 JSON 位于独立 evidence，保留成功/失败日志，未授权删除源码/依赖/工件。
4. 需要中止或超时后恢复时，仅由同一 uid/owner 对本案 unit 执行 `systemctl --user stop pilotdeck-d-m1-20261021.service`；确认该 unit 已停止并收集日志后交由 manager 回收本案 cgroup。不得对用户 slice 或其他 unit 发 stop/kill，不手工递归删除系统 cgroup 树。不为重试覆盖同名仍活动 unit。
5. 若 Infra 实际修改了持久父层配置，先记录其原值/既有消费者；验收结束由同一 Infra owner 按记录恢复或正式保留。D 无权猜测恢复值或直接清掉别人已有的 Delegate/drop-in。父层恢复只影响这次新增配置，不能停止 `user@52005.service` 或迁移其他任务进程来清理。

本次仅补齐以上确定的本地映射；没有新的当前权限内可独立执行 D 动态项。已绿无 cgroup 四项和阶段2 R1/R2 直接复用。L 仍缺上述授权和真实 enforcement，N 仍缺准确路径原件/版本，W 已落实仓库承诺/runner 入口但缺本包同链运行证据及版本组合。三者都没有改为 PASS。

续核验证 `8b29f3` exit0：24 个本地链接、shell 语法、fence/whitespace 全通过；平台测试0、远端 probe0。本次新 goal 实际 complete，tokensUsed=31561、timeUsedSeconds=185（约3分5秒）、createdAt=1792567441、updatedAt=1792567627，无预算；只完成此续核交付，未宣称 M1 通过。

## 用户授权后的 Linux 实测与规范回溯

2026-10-21，用户明确“windows先不验收，linux连接jinan40去测”，并授权 `liyishan` 在本包临时专用 `pilotdeck-d-m1-20261021.service` 下创建/测试/清理 session 子组。本次实际连接 jinan40，`id` 为 uid52005(liyishan)/gid52001(yyk)，旧 unit `not-found/inactive`。沿上方已冻结 source/built/evidence 和原 helper 执行单个 delegated 测试，没有重跑已绿四项、重建共享 dist、安装依赖或调用模型，也没有 sudo/父层持久配置变更。两根 D 测试、D 生产/helper 相对 `a6f2fbcd8` diff 仍为空。

### L 实际结果

`systemd-run --user --wait --pipe --collect --unit=pilotdeck-d-m1-20261021 --property=Delegate=yes --property=Type=exec` 运行原 helper 成功；实际证据输出名使用 `D-M1-delegated-attempt1.tap`，其余参数与上方命令一致。`a26259` 返回 exit0：目标测试 **1pass/0fail/0cancel/0skip**，case 2931.619185ms，总3037.409284ms，service runtime3.131s，主进程 status0。该事实覆盖此前历史 scope 不可写，不再把 L 留为当前“未授权/无法 delegation”。没有修改共享父层来获得成功。

| 原断言 | 实际 `limits.json` 与退出观察 |
| --- | --- |
| Linux/真实 delegated root | Node22.13.0、platform=linux、cgroupConfigured=true、mode=delegated；root 为 `/sys/fs/cgroup/user.slice/user-52005.slice/user@52005.service/app.slice/pilotdeck-d-m1-20261021.service` |
| 内存限额 | session `memory.max=100663296`（96MiB），256MiB 分配 exit137、timedOut=false；`memory.events` 的 oom=1、oom_kill=1 |
| 进程限额 | `pids.max=6`；fork 压力输出 `PIDS_LIMIT`，exit0、timedOut=false |
| CPU 秒限制 | 1秒 policy 的循环 exit137、timedOut=false；按当前 acceptance/实现使用 rlimit，并非宣称 cpu controller 通过 |
| 实际进程树 stop/release | session 子组观测 host PID2179508/2179562；原测试 stop/exit 后断言两PID均 ENOENT，dispose 后原 session group ENOENT |
| 创建失败与隔离 owner | creationFailureGroupReleased=true；siblingUnaffected=true，B 实际写入 `B_ALIVE` 的原断言通过 |
| 后置清理复读 | `791c57` exit0：两 `/proc/<pid>`、实际 session group、父 service group 均不存在；`remainingLimitRoots=[]`；unit `LoadState=not-found/ActiveState=inactive`（`21d035`） |

远端原件：`/tmp/pilotdeck-gap-acceptance-20261021-D-linux/evidence/D-M1-delegated-attempt1.tap` 与 `M1-delegated/limits.json`；已复制本地 [TAP](/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/D-linux/D-M1-delegated-attempt1.tap)、[limits.json](/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/D-linux/M1-delegated/limits.json)，另留[后置检查记录](/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/D-linux/M1-delegated/post-run.json)。TAP内正常路径 ENOENT/debug 与创建失败 provider_unavailable 是原测试预期路径，最终未发生测试失败。本次没有残留需手动 stop/删除的本包资源；旧失败日志、独立源码/构建/依赖与证据全部保留。

这个单项只关闭所缺 memory/pids enforcement、CPU rlimit、PID kill/group release、创建失败回收与 B 隔离子义；联合既有四项是分批共5个 distinct 通过，不冒一次全套 green，不冒全部 68 项 sandbox、UNI-08 或完整 M1 通过。原完整run FAIL及其模型/生命周期/性能历史仍分别保留。

### N 找回的实际原件与版本

对准确路径执行 `git log --all -- docs/architecture/session-sandbox-development.zh.md` 找到删除提交 `cba137a075bc79e870545443bc56b0ccd4cdea5c`（2026-10-16 21:24:17 +0800，message=contract）。该提交同时新增 module-entity-contract、删除330行开发文档；这只能证明删除事实，不能自行解释为专项隔离要求被全部豁免。

已读取并用 `git archive` 原样保存以下版本，无文件完整性计算、无恢复写入当前权威目录：

- [开发原件，删除前最后版本](/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/D-linux/M1-N-originals/development-1c7d6b972/docs/architecture/session-sandbox-development.zh.md)：commit `1c7d6b972a0cca4576f1ab13dafcb972894e3656`，2026-10-16 21:20:33 +0800；正文日期2026-10-07，无独立语义版本。该次仅将“说明/验收”链接误改为文档自身，故不能把自链当缺配套验收的证明。
- 对该链接变更回溯至 `33de6e66d9cc23ab16804cf5275ab251a0fd374e`，原配套入口明确为 `docs/testing/session-sandbox-acceptance.zh.md`，已读并保存[该版验收原件](/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/D-linux/M1-N-originals/acceptance-33de6e66d/docs/testing/session-sandbox-acceptance.zh.md)。
- 验收文档在 `e81f4901af59a1ddea32e0eb46dff630af7f3c71` 被删除；已保存[删除前验收原件](/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/D-linux/M1-N-originals/acceptance-e81f4901a-parent/docs/testing/session-sandbox-acceptance.zh.md)，commit `462cc315b04e50b2cbb65192fd50812744822d83`。相对33de版本只多 standalone 合并验证历史：merge39整体FAIL、固定性能门槛失败，不能借更早full37 PASS替代。该历史保留。

原件与 tar 均位于 `/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/D-linux/M1-N-originals/`。N 不再是“原件找不到/版本不可定位”的外部输入；文档版本用以上 commit+正文日期准确标识。它们是原审核所指历史规范原件，当前权威主题仍按 module-entity 的唯一入口索引；若与现行合同有实际冲突，须逐条走原裁决流程，不能因找回旧稿就覆盖当前合同。

| 找回原条款 | 对此次 D 结论的准确影响 |
| --- | --- |
| 开发§1、3、4、7：trusted binding、宿主owner、未来lease替换、stop/drain与generation | 与现行 SEP owner边界一致；沿既有R1/R2/S-D限定证据，不发明另一套registry/lifecycle。 |
| 开发§5.2“cgroup管理CPU/内存/进程”与验收§0 | 验收§0明确 memory/pids用delegated cgroup、CPU用进程CPU rlimit，磁盘quota不支持须拒绝；故本次CPU结果不需要伪装成cpu controller，亦不能宣称磁盘quota通过。 |
| 验收§1、4–6：FAIL/BLOCKED/NOT_RUN不算通过；可选能力N/A须证明确实禁用 | 本次只补原资源/释放子义，不把其余未跑矩阵静默改PASS/N/A；Windows仅用户暂缓，不是N/A。 |
| 验收§0、3、8–9与开发§9–11：真实build、单Gateway多session、完整开放能力、固定性能及模型smoke、最终summary | 本次是明确的单项补证，不能称已执行这一完整验收；已找回原标准不等于当前完整run已通过，也不将开发稿内M1–M4标签混同当前P0-29里程碑。具体还缺哪一原来源子义，由原60矩阵按已有证据逐项汇总，不能整套重跑已绿来代替映射。 |

### 当前交付边界

L 原资源门的具体 Linux 单项已实测关闭；N 原件/版本查找缺口关闭并提供可读原件及条款映射；W 按用户明确暂缓，未验收，不阻断本次 Linux 执行，也不称全平台通过。本次没有新暴露的 D 生产反例，无需改生产或新增测试。只更新本 D 文档和独立 evidence，原 lock dirty/同机其他任务保留，无提交/推送/部署。

最终验证 `a23b48` exit0：30链接目标、shell语法/whitespace、复制TAP1pass/0fail/0skip、delegated JSON、后置清理记录和3份历史原件均核。所有本次exec/scp已退出，无待观察service/runner。新无预算 goal 实际 complete，tokensUsed=45960、timeUsedSeconds=255（约4分15秒）、createdAt=1792569116、updatedAt=1792569372；只完成本次Linux/原件交付，不冒M1全通过。

## 给 E 的 matrix L/N 逐行替换映射

本次只消费 matrix 当前直接或间接引用 L/N 的19行，不改变来源身份，不运行远端/模型/平台测试。下面“关闭”只指原行 D/Linux 子义；P/K 等仍交原 owner，不据本表直接将整个 mixed 行改 PASS。

### 性能与 smoke 的适用性

**性能不另设当前 M1 门。** 找回验收文档的 standalone-merge39 性能 FAIL 是2026-10-07旧合并版的固定 cold/hot p95 门槛；[D原 E9 记录](../../architecture/runtime-review-20261016/D/evidence.md)的2026-10-18 `44440c9` 完整run已记 performance PASS。原60来源正文和现行 SEP-07/ME conformance 没有另引固定1.25/0.8/1.1性能数值为本次P0-29退出条件。因此不把旧性能FAIL作为本轮未修复产品失败，不新增性能重测；旧报告保留为该历史发布/部署验收结果。开发稿§9的 M1–M4 是2026-10-07沙箱开发里程碑，尤其M4“目标并发/性能后正式发布”不等于当前P0-29首里程碑，也不等于现行路线图阶段4；完整68/正式发布不自动纳入本次范围。

**smoke 不能笼统记 FAIL 或从范围中整体删除。** D旧完整run的MODEL-A/B/RESUME是NOT_RUN，不是三个FAIL；[E evidence:1340–1360](../../architecture/runtime-review-20261016/E/evidence.md)另一个r3在同旧`44440c9`+vLLM qwen3.6-35b-a3b+真实nsjail/rootfs中三项PASS，但没有delegated root。当前S-D及本次limits覆盖当前D代码/真实jail与资源；[E本轮live](E.md)覆盖当前完整SDK/Gateway/stdio/真实Qwen route，但[原driver:191–200](../../../tests/gap-acceptance/E-sdk-provider-driver.ts)实际创建`E-provider-node`/Node world。这两类材料不能拼成当前真实模型在jail中执行的同一次证据。

原60来源 **B111/B217** 明确要求“当前源码cgroup/rootfs/model证据”，**A34** 限定“同版Linux隔离与provider组合”，**C159** 限定“相应环境真实运行”，**D71 SEP-07** 限定“本地和真实Linux/nsjail同契约验证”。这些已有命题保留一个共享的**当前真实模型→生产Gateway/stdio→Nsjail world→实际文件/附件效果及关闭退出**组合缺证，不拆成全68/全官方provider/全部MODEL-A/B/RESUME再运行。最小补证可沿E现有live同链的工具输入接入原Nsjail provider，在授权jinan40专用service/独立源码产物下核实际工具文件或导出bytes、binding/generation及handle/provider释放；取消竞争/恢复原已绿则引用原LIFE/S-D，不重跑。该条的具体输入与发送owner归E/C沿现有provider累计授权，D不额外发模型，也不把原hardcoded `acceptance-local`、maxOutput4096的旧smoke原样当适合本次256输出预算的入口。

原规范完整§8模型并发编程项目/交付/恢复属于其完整sandbox smoke套件；其所有步骤没有逐一出现在本60来源冻结动作中，不能仅因找回文档再增加一套。要关闭的是上述原行真实模型与jail的具体组合，不能用当前Node world模型通过代替，也不能用历史r3 PASS冒当前源码。性能无需新测，这一共同环境链有具体缺证，但需E装配/模型owner交接，故此次不启动D-only远端测试。

### 逐行关闭与剩余

证据缩写：`资源新证`=本次delegated limits 1/1及post-run PID/group均不存在；`S-D`=当前冻结源码无cgroup四项分批通过；`R1/R2`=阶段2原跨代1/1、部分复制/cleanup失败2/2；`LIFE`=阶段1原Linux/stdio一个case对应两个ID修后PASS；`联合缺证`=上一节唯一当前model+jailed world组合，不是新标签输入或权限阻塞。

| matrix行 | 可关闭的L/N子义与证据 | 应替换的唯一剩余及owner |
| --- | --- | --- |
| 01 A34 | N原件定位；Linux import/导出及旧引用围栏由S-D；资源新证闭L | 原行不判断授权/OS本体；同版provider/jail/附件组合共用联合缺证，A输入/E装配/D world。P不在此重列全部官方profile。 |
| 05 A审33 | execution replacement/drain由R1/R2、S-D、O1；资源新证闭L，N无未定义新规则 | 真实model/jail组合若消费本行则只引用19/33；远端provider断链P仍C/E。不是另一个replacement全集。 |
| 08 A审48 | N查找、L资源与本地有限动作关闭 | 共用19/33联合缺证及原P/K，协调/A；无独立性能/smoke/full68任务。 |
| 09 A审60（间接同08） | 同08，原effects/unknown/receipt不因N再重开 | 同08共享，不新增D运行。 |
| 12 B111 | 当前D源码/独立built、rootfs、资源enforcement/清理均已有S-D+资源新证；L/N输入闭 | 原文model/取消消费对应联合缺证；E/C执行、D提供jail，B核原取消/结果消费。不能只将本行写成闭合且漏掉原model字样。 |
| 14 B122 | L/N输入及D四场景有限动作关闭 | 引用19/33联合缺证及原P/K；B/E汇总，不增全实现笛卡尔积。 |
| 18 B204 | 同14，原Linux资源不再缺权限 | 联合缺证归19/33，其他P/K原owner；ACP/A2A不新增M1门。 |
| 19 B217 | 当前D/source/built/nsjail/rootfs、资源新证、规范原件均明确 | 原model/current-source组合仍联合缺证，E/C/D；W用户暂缓，从本行当前阻断移出，不称Windows已验。 |
| 30 C159 | Linux/rootfs/cgroup所需资源与隔离限定证据由S-D+资源新证，N定位闭 | 原“相应环境真实运行”与model/world组合共用19/33；C仅签模型侧，D仅签world，E同链装配。无额外性能条款。 |
| 31 D49 | 原一次permission决定/效果及SDK2/3/4+8本地接线、R1/R2不重开；L资源闭 | 原支持provider组合共用19/33联合缺证；其他官方profile归20/29，不能在此加全部官方provider×OS全集。 |
| 33 D71 | SEP-07中的旧LIFE两个失败由LIFE修后关闭；import/fork/process由S-D，限额/kill/release由资源新证；原件已定位 | SEP-07最终代码适用同契约证据仍有当前model/jail联合缺证，与19同一项；不以旧overall FAIL或旧性能 FAIL当新失败。 |
| 37 D94 | 原受影响条款的R1/R2/O1/LIFE/S-D与资源新证已交，L/N本体不剩 | 只作为汇总引用33的准确联合缺证；无第二套43方法OS测试、无全68/全SDK重跑。 |
| 41 D159 | 原当前剩余“group创建rollback/kill/release”全部由资源新证；N开发§7与现行SEP-08一致，R1/R2+S-D已核创建失败/fork/关闭有限合同 | **本行当前冻结D剩余可闭合**；不再写“N未定义部分”。原可选delete已有明确拒绝/retention证据，不因N另增最新dirty全集；model组合归19/33，不重复挂此资源行。 |
| 42 D160（当前已闭） | native scheduler/43方法与R1已闭；OS资源引用由资源新证补齐 | 保闭合，删除泛“OS原明细归L”的待输入口吻；不增加model或性能门。 |
| 44 E22 | UNI本地owner/双sink原签，L/N已非外部输入 | 只转引用19/33联合缺证及原P/K；E不新造56套。 |
| 46 E37 | 本地七模块有限生命周期与资源新证、N映射闭 | 真实执行组合仅共用19/33，其他P/K沿原明细；隐藏资源仍归创建方。 |
| 51 E142（当前已闭） | SDK十场景本地固定输入分批齐，L资源输入也闭 | 保本地命题闭合；适用model/jail认证只转19/33，P/K原明细，不重开十场景。 |
| 57 E238 | M17本地unknown/replay/retention/drain已验；L资源输入闭 | K/P保原义，Linux适用联合只指19/33；不能把M17整个目录重挂L。 |
| 59 E257 | 本地returned/registered rollback与title已验；D实际host PID kill、group release由资源新证 | **D/Linux可拥有的进程资源子义已闭**；仍P原真实非合作远端资源退出归C/E，cgroup不证明服务端计算停，也不继续索L/N。 |

E可据此删除所有L/N“需要Infra再授权/root/原件”的机械输入。保留19/33的具体环境联合缺证并由12/01/30及汇总引用即可；41可闭、42/51继续闭、59去L保P。其他P/K不由D代签，W用户暂缓。历史完整run状态和所有失败日志保持原样，逐条补证不重算旧run总数。

映射检查 `020f9a` exit0：19行/唯一19、34本地链接目标、whitespace均通过；远端测试0/live0。本次无预算goal实际complete，tokensUsed=393343、timeUsedSeconds=244（工具计时约4分4秒），只表示本次映射交接完成。

## E Linux live 失败包的 D 限定复签

本节覆盖上方19/33“当前model/jail联合缺证”的历史状态。只读本地 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-linux-live-claude-1/` 的原 failure/native-history/post-run/service-post 与日志，未远端探测、发模型或重跑测试，不新建goal。

`c1af16` 结构化断言 exit0：原 execution.providerId=nsjail，单个trusted binding generation1，reads=1。第一attempt实际HTTP200、responseComplete=true、stop_reason=tool_use；模型发起 `read_file(input.txt)`。原 jailed 工具成功结果为 `1|fixed natural tool input\n2|`，native中恰一份tool_result_message及runtimeCommit receipt；相同toolCallId和结果bytes进入第二次实际request的tool_result。第二attempt实际HTTP429，原native唯一turn_result为error/model_error，SDK/run未completed；execution.log记录exit1/service26.258s。该失败事实与原断言全部保留，不修改期望或称全包PASS。

post-run.json独立记录实际input bytes核对、reads1、actualSends2、session group ENOENT及两runtime配置删除；service-post.json记录原进程exit后unit not-found/inactive、父service cgroup不存在、私密配置删除、只读检查exit0。failure artifact的stop/handleDispose/providerDispose counter0是在finally前截取，不能改成1，也不能凭后置组不存在补造精确dispose次数。本次短命读取不提供活动host PID树采样，既有D独立资源用例才负责该断言。

**19/33当前D限定联合子义可关闭**：真实模型→生产SDK/WS/Gateway/default stdio→Nsjail实际读取→同身份原结果持久化及送入下一实际请求→原run失败后资源退出，已在同一次E Linux运行中获得证据。这里不另设“第二模型必须生成最终文本completed”才能证明执行world接线/实际效果/退出的门槛；原D有限交接没有该要求。原SDK正常成功语义沿既有正常场景判断，不能从本次429外推所有SDK正常流已验；原完整sandbox MODEL-A/B/RESUME成功套件、全官方provider及全68也不由本案代签。

因此matrix19/33及其共享引用可消除本次具体model/jail组合缺证，注明“工具同案/退出子义已验，整run429失败、最终文本成功未获本案证据”。这不是豁免原标准，而是将D限定证明命题与E原driver更强的整run成功断言分别记录。D不要求为该已覆盖子义重发；P/K等其他原条款仍由原owner判断，M1总体不由本节代签。
