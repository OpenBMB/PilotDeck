# S-D：S5平台driver与最小验证

2026-10-21。按README“用户启动R0缺口修补”执行，非R0重盘点。当前D写集仅本文与`tests/gap-acceptance/D-platform.spec.ts`、`D-platform-refusal.spec.ts`；无生产改动，原pnpm-lock独立dirty/安装/shared dist保留。真实goal先get返回null，create新有界目标成功，status=active，createdAt=1792559991，无预算；准确目标为完成本轮D S5可执行driver、最小验证与交接，保外部缺证，不擅改系统delegation、不发额度未知live模型请求、不搜新bug/F/阶段5。最终状态在实际完成后记录。

## 实际推进及版本

E已交[S1-baseline.md](S1-baseline.md)：`2412469877d8862fc5ae963590dc50cdb81ba257`归档源码，macOS Node22.23.3/pnpm10.32.1 frozen安装0。D只将上述两个D专项复制到`/tmp/pilotdeck-gap-acceptance-20261021-E/source/tests/gap-acceptance/`；未复制manifest/lock/生产文件或其他组文件。macOS只做strict与非Linux拒绝，不称Linux实跑。

E直接确认S1合同同样适用于已授权jinan40新目录；本轮创建`/tmp/pilotdeck-gap-acceptance-20261021-D-linux/{source,evidence,tools}`，从同提交git archive解包到source，保原HEAD manifest/lock。Node22.13.0与已存在pnpm10.32.1（`/home/liyishan/.cache/node/corepack/v1/pnpm/10.32.1/bin/pnpm.cjs`）执行独立`install --frozen-lockfile`，实际exit0（941180，`evidence/D-S1-install.log`）。未复用mac架构安装或远端旧node_modules。新built仅symlink本新source/node_modules，不指旧安装。

Linux独立构建源码为241246987加两个D专项overlay，生产无overlay；Node入口`/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node`。rootfs仍`/tmp/pilotdeck-rootfs-acceptance-20261007-v3`，nsjail仍`/home/liyishan/.local/bin/nsjail`，LD_LIBRARY_PATH=`/home/liyishan/.local/lib`。独立outDir=`../built`，没有覆盖E .acceptance或旧built。D代码不依赖其他组后续overlay；mac共享source可能有其各自overlay，本组仅对自身两根及递归依赖出结果，Linux源独立不含其他组改动。

## Driver覆盖与真实边界

| 分支 | 实际实现/断言 | 当前动态范围 |
| --- | --- | --- |
| 平台/限额拒绝 | unsupported platform或Linux无delegation却要求maxMemoryBytes时，原provider_unavailable、工作目录无新增效果、无native fallback；原provider和原storage，无mock world | mac及Linux分别执行原拒绝分支；不是隔离认证 |
| import/替换 | 实际FS/nsjail；write prepare原门内dispose保持pending，同key新代冲突，释放后旧写未启动，generation2导入/导出真实bytes，旧attachment/fs/history引用拒写 | 显式传`cgroupV2Root`；无cgroup时必须设置`PILOTDECK_D_S5_MODE=without-cgroup`，证据明确false |
| fork | 实际Host/Nsjail/FS commit/rollback、目标generation2重开、源不变、late copy prepare门关闭等待/迟到目标删除 | 同上；不替换provider world或FS算法。首轮超时保留，未称通过 |
| 创建失败/deadline/cancel | network allow无allowlist导致真实create失败，下一generation可创建；300ms原deadline返回timedOut；READY后取实际host `/proc/<pid>/task/<pid>/children`整树，stop与exit后核观测PID不存在，旧引用拒绝、B真实写仍可用 | 无cgroup也有独立可执行范围；PID采样是本案有限树，不保证任意不合作外部资源 |
| delegated限制与回收 | provider显式获root；读实际session memory.max/pids.max，96MiB下256MiB分配oom_kill、pids6 fork受限、CPU循环非外层timeout结束；采session cgroup递归实际host PID，stop后PID退出及group删除；创建失败group清理、B不受影响 | 当前无合法delegation，跳过，不为填green借用app.slice；没有执行enforcement或系统权限修改 |

模式互斥：delegated root与without-cgroup不可同时指定；未给两者之一时Linux平台用例skip。delegated运行先只检查root可写/可遍历及memory/pids controllers，绝不自动创建systemd服务、启用父controller、移动用户进程或写系统root。测试仅在操作者明确指定的专用root下通过原provider拥有session子组，cleanup归原provider；失败保unknown/原错误，不兜底借用其他root。

## 给资源owner的精确准备请求

本轮不申请用户重复批准已有本地事项；系统资源输入由协调归并给具权限者。需要一条**已授权、专用于本包**的cgroup v2目录绝对路径，注明owner uid52005/测试时间窗口/父层清理owner，能供nsjail将其真实子进程放入session子组；memory/pids在下层可用，能创建/遍历/删除session目录、设置memory.max/pids.max与下层subtree_control、写cgroup.procs/cgroup.kill并读取events/procs。父组及现有服务不由D修改；D仅删除本轮原provider创建的子组。CPU秒限制沿原maxCpuSeconds/测试，不凭空要求cpu controller或回收SLA。

当前已知SSH scope不可写，两个旧service不存在；app.slice单文件可写与旧Permission denied不能满足该请求。不运行写入试探，不取其他任务root。另需适用sandbox规范原件/版本（只限制其尚不明确条款）和Windows runner/profile（原Windows stdio/CLI/路径/进程清理范围）；Windows不阻断Linux无cgroup用例，缺原件不抹已知stop/drain。

## 实际命令与结果

所有输出保存在对应独立根的evidence。命令清NODE_OPTIONS并显式Node22 PATH。初次mac `install -D`复制命令因BSD install参数不同exit64，未复制/未改环境；改mkdir/cp精确overlay成功。远端查日志时rg不在默认PATH，该只读命令失败保留，随后用Node读原TAP，不把shell最终0当rg成功。

| 操作 | 实际结果/工件 |
| --- | --- |
| mac平台专项初版strict | df6558 exit0，`D-platform-strict.log` |
| mac拒绝专项 | f2383a exit0，1pass/0fail/0skip，总484.75475ms，`D-refusal-test.log`；strict7775ec exit0，`D-refusal-strict.log` |
| mac追加process后两根联合strict | 03a82f exit0，`D-platform-strict-final.log`；不称动态平台认证 |
| Linux frozen install | 941180 exit0，`D-S1-install.log`；旧安装不复用 |
| Linux初次/追加process后独立strict built | b625e5/c8497b均exit0，`D-build.log`及`D-build-final.log`，不是重复动态计数 |
| Linux首次动态 | 87e448实际TEST_EXIT=1，`D-platform-test-attempt1.tap`。拒绝1、import1、deadline/cancel1通过；delegated1跳过。fork90秒超时，整文件100秒超时，TAP为pass3/cancelled2/skip1（外层文件timeout另1，非新增业务场景）；不可报全批通过 |

首轮fork超时后只增加其阶段留证及有界150秒测试上限，未改生产或断言、未称已知资源SLA。独立重建后只跑`--test-name-pattern="S5 real fork"`，文件上限180秒，`D-fork-build-attempt2.log`/`D-fork-test-attempt2.tap`；未重跑import/拒绝/process已绿。实际7496a8返回FORK_EXIT=0，原TAP1pass/0fail/cancel/skip、33173.327244ms，六阶段prepared/committed/reopen/rollback/late gate/host drain均到达。不能据此抹首轮90秒超时或归因成已确认产品缺陷/机器负载；这是精确相同业务断言、仅留证/测试时限变化后的定向通过，不是最终全套重跑。

实际Linux构建：

```sh
cd /tmp/pilotdeck-gap-acceptance-20261021-D-linux/source
env -u NODE_OPTIONS PATH=/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin:/usr/bin:/bin \
  node node_modules/typescript/bin/tsc --outDir ../built --rootDir . \
  --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop \
  --skipLibCheck --strict --noEmitOnError \
  tests/gap-acceptance/D-platform.spec.ts tests/gap-acceptance/D-platform-refusal.spec.ts
```

实际动态同`built`目录，env加rootfs/bin/LD_LIBRARY_PATH、`PILOTDECK_D_S5_MODE=without-cgroup`及`PILOTDECK_D_LINUX_ARTIFACT_DIR=../evidence`绝对路径，明确unset`PILOTDECK_NSJAIL_CGROUP_ROOT`；`node --experimental-default-type=module --test --test-timeout=100000`两根`.js`。未来有合法delegation时移除without-cgroup、给准确root再执行相应未验分支；不复跑无变化green、不用skip关闭enforcement。

## 原条款与待交接

P0-28/SEP-07、D71/B217与P0-13/SEP-08/D159的准确来源沿[R0-D](R0-D.md)及原P0矩阵。新S5证据只覆盖本表真实运行范围，不重算历史完整run或升级UNI-08/全M1。没有足够反例证明需改生产；fork首轮timeout保留，定向后通过不升级为一般性能保证。Windows、规范、delegation缺证分别保留，原provider模型额度未知不发live调用。

## 最终可交付范围

本轮5个distinct：Linux拒绝/import/process各首次通过，fork定向修订测试时限/留证后通过，delegated未执行；mac同一拒绝仅补非Linux分支不另加distinct。Linuxprocess实际记录deadline exit143/timedOut=true、870ms，host PID848234/848236/848250均在stop/exit后不存在，创建失败后generation2成功、B真实文件B_ALIVE。import/fork/process三份原JSON均明确cgroupConfigured=false、groupsReleased=false（不适用时不伪造true）；没有enforcement PASS。

原工件保留远端`/tmp/pilotdeck-gap-acceptance-20261021-D-linux/evidence`，已scp复制到本地`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/D-linux/`（3461d5 exit0）；含安装/构建日志、首轮失败TAP、定向TAP及import/fork/process JSON。mac日志在E evidence的D前缀。026609实际进程检查未见本案nsjail/runner；首轮timeout的临时session根`/tmp/pd-s5-fork-aaliJ1`仍在，先归档到`D-first-timeout-session.tgz`再仅清理该本轮根，绝不泛删其他任务。新验收source/built/依赖和所有失败日志保留，安装目录不清理。

代码空白检查f0268d/0c8276、最终文档dd9dd9均无诊断（no-index exit1表示新增差异）。本轮原pnpm-lock仍独立dirty（a5d28e），无生产改动或新增生产catch。D已完成授权条件内driver与最小平台验证，可交协调合并；delegated memory/pids/kill/release实际分支、规范原件和Windows仍外部缺证，不无限探针、不创建系统资源或进入F/阶段5。

最终本案根清理b884ae exit0，REMAINING_S5_ROOTS=[]；归档复制be680f exit0，原超时目录内容未丢失。实际update_goal(status=complete)成功返回同一objective，status=complete、tokensUsed=80455、timeUsedSeconds=706、createdAt=1792559991、updatedAt=1792560697，无token预算。此goal仅完成授权可交付S5子范围，不代表G5/阶段4/M1全通过；未复活旧goal。两项新driver及本文为本轮最终写集，所有本轮exec已退出。
