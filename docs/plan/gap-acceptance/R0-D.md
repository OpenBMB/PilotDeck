# R0-D：G5环境与原证据盘点

日期：2026-10-21。范围仅R0；本文件为D唯一写入。已读[验收计划](../gap-acceptance-plan.md)与[R0授权](README.md)。结论：**R0准备盘点完成，G5执行仍为外部缺证**；现有Linux工具/rootfs部分条件具备，尚未取得可用专用delegated cgroup、适用sandbox规范原件、当前基线独立产物和Windows runner。没有运行测试、编译、模型请求、安装或资源变更，未进入R1/R2或功能建设。

## 基线与当前只读结果

工作树 `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，实际HEAD `241246987`；原分支 `standalone_alpha1_clean_1009`。`git status --short -- pnpm-lock.yaml`仍为` M pnpm-lock.yaml`，diff stat为419行增加/415行删除，原dirty未纳入或回退。定向差异可见React类型override移除、React类型版本及supports-color peer解析变化；不能因此认定D闭包完全不受影响或当前依赖可复现该提交。完整lock/源码/构建一致性归E/G0，本文件不代签。

| 条件 | 2026-10-21实际只读结果 | 能证明什么/不能证明什么 |
| --- | --- | --- |
| 本机 | Darwin 24.3.0 arm64；显式`/opt/homebrew/opt/node@22/bin/node --version`为v22.23.3；已安装TypeScript5.9.3、tsx4.22.3、MCP SDK1.29.0 | 可读源码/工件；不能执行真实Linux隔离认证 |
| pnpm | package.json要求`pnpm@10.32.1`、Node`>=22.13.0 <23`；PATH的pnpm是corepack shim | 未调用shim以避免意外获取运行时，当前实际pnpm版本未核；不把声明当已安装版本 |
| 已授权Linux | `ssh -o BatchMode=yes -o ConnectTimeout=10 jinan40`实际可读，Linux5.15.0-60-generic x86_64，uid52005；显式Node`/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node`为v22.13.0 | SSH/Node本轮可达；不是provider服务、模型额度或隔离测试通过 |
| nsjail | `/home/liyishan/.local/bin/nsjail`可执行文件存在；`LD_LIBRARY_PATH=/home/liyishan/.local/lib ldd ...`所列依赖均解析，实际protobuf为libprotobuf.so.23 | 未启动nsjail/沙箱；工具存在和动态库可解析不等于当前profile可运行 |
| rootfs | `/tmp/pilotdeck-rootfs-acceptance-20261007-v3/pilotdeck-rootfs.json`可读；image=`wildclawbench-ubuntu:v1.3-tavily-pipfix-browser`，createdAt=`2026-10-07T07:59:51.560Z`，base=`/tmp/pilotdeck-rootfs-tools`；rootfs的`usr/local/bin/node`及`bin/bash`存在 | manifest/文件仍在；未验证guest启动、挂载/namespace或全部运行库。`usr/bin/node`不存在不是缺Node，不能误判 |
| 当前SSH cgroup | `/user.slice/user-52005.slice/session-248703.scope`；controllers=`memory pids`，subtree_control空；本scope的cgroup.procs及subtree_control均不可写 | 该scope不可直接作D限制验收的delegated root；未尝试写控制器、创建子cgroup或kill |
| 历史service/替代路径 | `pilotdeck-sandbox-delegated.service`与`pilotdeck-d-current-20261018.service`均LoadState=not-found/ActiveState=inactive/Delegate=no；user@52005.service/app.slice/cgroup.procs可写 | 不能复用已结束service；app.slice单文件可写不证明临时子cgroup权限、memory/pids delegation或nsjail写入成功。旧Permission denied不因此关闭 |
| Linux依赖 | `/data2/liyishan/PilotDeck-OpenBMB/node_modules`下TypeScript5.9.3、@types/node25.9.1、ws8.21.0仍可读 | 仅这些元数据已核；不等于241246987依赖闭包与lock一致 |
| 历史独立目录 | `/tmp/pilotdeck-D-life-drain-20261020-Lbc7a8`与`/tmp/pd-D-import-drain-20261020-C14Ghd`各source/built/artifacts仍在 | 保留历史复核来源；不复用旧built冒当前基线产物 |
| Windows | 当前执行面为Darwin及已授权Linux；两处`command -v`未发现pwsh/powershell/wine，本机亦无dotnet/csc/nsjail命令 | 未取得有身份/版本的Windows实机或runner；不是证明其他机器不存在。不能用Darwin的win32参数fixture认证Windows进程/CLI |
| 规范原件 | [原依赖表](../phase-0-scope-and-dependencies.md):108及E原证据仍记指定sandbox原件missing；未收到原件、版本或准确权威文件标识 | ME可作为已知SEP/owner要求来源，但不补造缺失专项规则。本轮猜测路径`docs/architecture/sandbox-spec.zh.md`不存在仅是路径检查，不把猜测文件名当指定原件 |

本轮主要只读出口：HEAD/status 754704/e8531e；Linux与cgroup57c7c6 exit0；rootfs/历史目录c76aef exit0；ldd/guest路径7a9b1a（子命令ls报告usr/bin/node缺失，最终shell exit0不能冒全子命令通过）；远端依赖8c866a；历史完整归档存在性4eea07 exit0。无凭据读取或输出。

## 准确来源与去重剩余行

| 原条款/原来源 | 已有关闭或有限证据 | 唯一剩余缺口及owner | 当前准备状态 |
| --- | --- | --- | --- |
| [P0-28](../phase-0-work-items.md#p0-28):273–279；ME conformance；[D coverage71](../phase-0-work-items.md#src-d-coverage-71)/SEP-07；[B217](../phase-0-work-items.md#src-b-coverage-217) | 历史Linux/nsjail/rootfs及后述LIFE/import/fork原始工件；SEP-07文字在`module-entity-contract.zh.md:92` | D/Infra提供合法专用delegated root和规范原件；D按当前源码/依赖闭包独立built，仅对受影响原行验限制、kill/release及适用组合。旧完整run不改写 | 外部缺证；当前scope不满足执行条件 |
| [P0-13](../phase-0-work-items.md#p0-13)/SEP-08；[D159](../phase-0-work-items.md#src-d-coverage-159)；B111、C159、A34隔离相关子义 | 本地43方法准入/35异步drain、真实child、Linux晚到导入、新代及原fork证据分别保留；phase2 R1/R2也已有 | 与上一行**共享同一个G5真实环境补证包**：资源enforcement/回收及适用失败rollback/借用/替换的同基线真实组合。不能把各引用行再拆成重复全集；B/E负责原消费/装配边 | 外部缺证；已有绿不重测 |
| 原LIFE-GATEWAY-CANCEL、LIFE-UNKNOWN-EFFECT；P0-07/13工具效果与取消 | 10-20后续原入口一个TAP case对应两个ID，build/run0、1pass，真实Linux/nsjail/stdio，CancellationModel夹具；不再把这两个旧失败当未修复产品缺陷 | 现有结果不含cgroup/真实provider；仅后续基线或依赖影响时定向复验。真实provider/额度由C/G3，不由D R0调用 | 历史限定通过，非当前全环境认证 |
| E coverage40 / C-SANDBOX；依赖表108 | 原件缺失已准确登记；已知stop/drain修复与验证不等待未知规范 | 协调/原规范owner提供原件及适用版本，D核world/权限/cgroup，E核lease装配；只阻断P0-29隔离及10/13尚不明确部分 | 外部缺证，不扩为全P0-13/14阻塞 |
| G5适用Windows；阶段1closeout:48/54 | Windows nativeFolderPicker/processJob及内嵌C#/安装动态原仅静态审阅；现有command-shell有win32 fixture及一个真实Windows条件例 | 提供现有合法Windows runner及精确profile，D仅命令/路径/进程清理，C/E保原脚本/desktop writer；不能声称支持Linux专有能力 | 外部缺证；未固定runner故不可执行 |

以上为一个G5环境补证包及其前置，不把Linux/nsjail已通过slice重新报失败，也不把历史完整62PASS/2FAIL/3NOT_RUN/1N/A重算成新总数。UNI-08/B204的全部环境联合结论仍由对应包结果合并，不凭D局部认证关闭。

## 原工件可定位性

以下路径均相对`docs/architecture/runtime-review-20261016/D/artifacts/`。本轮实际读取目录/JSON，不重建旧日志；空build.log不能单独作exit0，退出值来自原result.json。

| 证据 | 实际仍存在的原件 | 强度与边界 |
| --- | --- | --- |
| 10-20 LIFE修后 | `phase1-linux-life-drain-20261020/manifest.json`；`artifacts/{result.json,environment.json,original-life.tap,gateway-cancellation.json,native-summary.json}`；native-transcript六时点chat/snapshot目录 | 原result buildExit0/runExit0；原TAP20441字节、六时点原字节副本存在。1 case/2 ID，cgroupConfigured=false、reusedBuild=false；不是服务当前可用性或真实模型 |
| 10-20原provider导入/关闭 | `phase1-linux-import-drain-20261020/manifest.json`与`artifacts/{result.json,test.tap,import-drain.json,cleanup.json,build.log}` | 原result build/run0；TAP6854字节，1case。原门在write prepare前，不证明任意worker写入中取消；cgroup=false |
| 10-20原Host/provider fork最终轮 | `phase1-execution-fork-hook-20261020/validation.json`、`linux/final/{manifest.json,files.txt,inputs/}`及`artifacts/{result.json,test.tap,execution-fork.json,cleanup.json,build.log}` | build/run0、1pass、约32.199秒，原TAP73027字节；独立763文件闭包，commit/rollback/关闭late target源不变。cgroup=false；初轮不覆盖最终轮，均保原件 |
| phase2 R1/R2 | `phase2-R1-R2-20261020/{validation.json,R1-test-attempt1.log,R2-test-attempt1.log,R1.json,R2-copy-failure.json,R2-cleanup-failure.json}`及两个strict日志 | R1 1pass/R2 2pass，原strict0；实际Host/Lease/world受控方法与原Nsjail算法/真实文件adapter，不是真实Linux worker中途copy失败，不能关闭cgroup |
| 更早完整run | `jinan40:/tmp/pilotdeck-d-current-20261018-full-artifacts/{summary.json,environment.json}`本轮可读，分别25402/16111字节；原D evidence:2475后为解释索引 | 原文件仍在，非仅摘要；旧44440c9来源、专用service已结束、overall FAIL与各失败保留。后续LIFE修后定向证据独立覆盖两个ID，不改该run |
| 独立真实模型历史 | `jinan40:/tmp/pilotdeck-e-real-model-20261018-r3/model-smoke.json`本轮存在且可解析，492894字节 | 原E历史r3结果仍在；不发模型请求，不把文件存在或旧PASS当当前provider/额度可用。仅其原版本/profile有效，C负责当前G3 |

本轮初查猜测的根目录`result.json/test.tap`未找到，随后准确定位到`artifacts/`；LIFE原日志名为`original-life.tap`。因此**上述列出的关键原件未丢失，不降成仅摘要，也不虚构缺失的别名文件**。仅组表/chunk型记录若未列独立raw，仍只作原摘要（例如本轮只引用43方法矩阵的原validation摘要，不称有新TAP）。

## 后续候选命令与原断言（本轮全部未执行）

须用户启动后续相应批次、解决合法delegated root与依赖/源码一致性后才能运行。以下模板在新独立source目录操作，`D_G5_RUN_ROOT`/`D_G5_CGROUP_ROOT`由实际已授权目录替换；不可指向旧built或shared dist。R0没有创建这些目录、上传源码或构建。

```sh
# 后续Linux候选：已冻结source与依赖位于新独立目录
cd "$D_G5_RUN_ROOT/source"
env -u NODE_OPTIONS PATH=/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin:/usr/bin:/bin \
  node node_modules/typescript/bin/tsc --outDir ../built --rootDir . \
  --target ES2022 --module NodeNext --moduleResolution NodeNext \
  --esModuleInterop --skipLibCheck --strict --noEmitOnError tests/tool/nsjail-isolation.spec.ts
cd "$D_G5_RUN_ROOT/built"
env -u NODE_OPTIONS LD_LIBRARY_PATH=/home/liyishan/.local/lib \
  PILOTDECK_NSJAIL_ROOTFS=/tmp/pilotdeck-rootfs-acceptance-20261007-v3 \
  PILOTDECK_NSJAIL_BIN=/home/liyishan/.local/bin/nsjail \
  PILOTDECK_NSJAIL_CGROUP_ROOT="$D_G5_CGROUP_ROOT" \
  PILOTDECK_ACCEPTANCE_ARTIFACT_DIR="$D_G5_RUN_ROOT/artifacts" \
  /home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node \
  --experimental-default-type=module --test \
  --test-name-pattern='delegated cgroup v2 enforces' tests/tool/nsjail-isolation.spec.js
```

该准确入口`tests/tool/nsjail-isolation.spec.ts:375–417`的原断言：A 96MiB限制下申请256MiB失败且memory.events有oom_kill；maxPids6产生PIDS_LIMIT；CPU循环非零退出且不是外层timeout；B仍B_ALIVE；provider.dispose后本案两个session cgroup不残留。CPU秒数是原policy/运行限制，不凭controllers列表发明cpu controller硬要求。**现有用例未独立观测所有后代PID退出、任意非合作资源和全部失败rollback/替换组合**，故即使该例通过亦只关闭准确LIMIT行；其余G5断言仍需对原矩阵适用行逐项映射，不能用这条命令包办。

| 条件满足后的原入口 | 候选命令/构建要点 | 预期原断言及限制 |
| --- | --- | --- |
| 无cgroup已接纳进程/旧代fence | 独立编译`tests/tool/D-phase1-linux-nsjail.spec.ts`后，`node --experimental-default-type=module --test --test-timeout=40000 tests/tool/D-phase1-linux-nsjail.spec.js`，同原rootfs/bin，`PILOTDECK_D_LINUX_ARTIFACT_DIR`独立 | stop等待已接纳进程、旧引用拒绝、B仍活跃；该测试明确without cgroup，不拿来补enforcement；仅依赖变化受影响时复验 |
| 原LIFE两ID | 原result.json的三根strict（cancellation测试、sidecar CLI、default-factory）→新built；`node --experimental-default-type=module --test --test-timeout=100000 tests/cli/session-sandbox-cancellation.spec.js` | counter只1，取消后旧结果入原历史，RECOVERED_ONCE/B_UNAFFECTED，单case对应两ID。原helper留六时点；CancellationModel非provider；不无故重跑 |
| 原import/fork | 各自单根独立strict，分别原result的`--test-timeout=40000`/`45000`及对应`.js`；原env指向独立artifact dir | import等待/旧引用拒写/真实generation2；fork源bytes、commit/rollback、late target drain。两测试构造未传cgroup且证据硬写false，**不能只加环境变量便宣称其使用cgroup** |
| Windows已有最小真实入口 | 有Windows runner后：`node --import tsx --test --test-name-pattern='cmd shell executes' tests/tool/command-shell.spec.ts` | 精确Windows真实cmd引号路径例（当前非Windows会skip）；direct subprocess候选`--test-name-pattern='native subprocess provider executes a direct program' tests/tool/subprocess-port.spec.ts`仅证明argv不经shell。原win32参数fixture不证明真实进程树清理 |

Windows真实进程树退出、stdio/CLI断连及desktop C#/安装异常的完整命令尚未冻结：缺runner/profile及原适用规范，状态**待准备/外部缺证**，不把候选两个小例叫完整G5可执行包。保原writer，不在R0新增脚本或测试。规范原件补齐后核其是否要求额外时间/资源界限；不临时发明回收SLA。

## Goal与最终交接

本轮实际get_goal返回goal=null；随后create_goal成功，status=active，createdAt/updatedAt=1792554268，无token预算。准确objective：

> 完成D组R0只读准备与原证据映射：在指定standalone-alpha1-claen-1009 worktree读取gap-acceptance计划及README，核对D准确条款、唯一剩余缺口、可用条件、候选命令与断言、原工件或摘要证据，仅交付docs/plan/gap-acceptance/R0-D.md并一次合并回交。基线241246987，保留pnpm-lock独立dirty；禁止模型请求、运行测试、安装、生产改动、提交推送部署，不进入R1或功能建设，不设token预算。

R0交付条件已满足：准确来源/共享缺口、当前只读条件、现存原件、候选命令与断言及不可执行前置均列明。外部delegation/规范/Windows输入只限制G5后续执行，不虚构为本次R0未完成事项；未给M1、阶段3或阶段4总体通过结论。

实际update_goal(status=complete)成功返回同一objective，status=complete、tokensUsed=88102、timeUsedSeconds=375、createdAt=1792554268、updatedAt=1792554643，无token预算；未复活旧目标。仅文档检查：f2dd35 exit0，8个本地文档链接目标存在；9f978d no-index空白检查无诊断，exit1仅新增文件差异。eb25b7确认本轮新文档与原pnpm-lock独立dirty；没有运行测试/编译/模型或变更远端资源。只向协调一次回交本R0结论，R1/R2及F均待后续启动。
