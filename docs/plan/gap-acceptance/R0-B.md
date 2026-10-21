# R0-B：父子、等待、finite 与原 M1 证据映射

日期：2026-10-21。本报告仅完成 R0，只读原源码、合同、组表与现存工件；唯一新增写集为本文。没有运行测试、模型、互通、安装、构建、提交、推送或部署，没有进入 R1/R2/R3/F。下列历史测试数与 exit 来自原记录，不是本轮执行。

## 1. 基线、环境及实际 goal

- 工作目录：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`，没有使用 Desktop checkout 执行本包。
- 分支：`standalone_alpha1_clean_1009`；HEAD：`2412469877d8862fc5ae963590dc50cdb81ba257`，与指定 `241246987` 一致；提交主题为 `feat(runtime): deliver phases 2-4 with ACP and A2A host integration`。
- 原 `pnpm-lock.yaml` 独立 dirty 保留，numstat 为 419 added / 415 deleted。计划及其他组 R0 文档也是现存未跟踪文档，不纳入 B 写集。
- Darwin arm64；Node `v22.23.3`，实际 executable `/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node`；`pnpm --version` 为 `10.32.1`、exit 0。符合 package 要求 Node `>=22.13.0 <23`、pnpm `10.32.1`。
- 已安装 tsx `4.22.3`、TypeScript `5.9.3`、MCP SDK `1.29.0`；MCP 当前解析含 supports-color `7.2.0`、zod `4.4.3`。仅说明当前本地依赖，不证明服务或额度可用。
- lock 差异包含移除根 React types overrides、根 `@types/react` 从基线 `18.3.29` 到 `19.3.0`、supports-color peer 注记及 semver `7.8.1` 到 `7.8.5` 等。运行时解析及递归 strict 的类型图可能受影响；完整冻结/源码构建与依赖差异由 E 归并，B 没有安装、回退 lock 或复用旧 shared dist 冒充当前产物。
- 本轮实际 `get_goal` 起始为 `null`，随后创建无预算 R0 有界 goal，createdAt=`1792554281`。objective 为“完成R0-B只读基线与证据映射：在241246987基线及保留独立pnpm-lock dirty的指定worktree，核父子/等待/finite和M1前置原证据、descriptor旧reader条件及日志动态空格；仅写docs/plan/gap-acceptance/R0-B.md，列准确条款、真正剩余缺口、现存工件强度、候选命令/断言与准备条件，不运行模型/测试/安装或进入R1/F，交一次最终合并结果。”旧阶段 goal 的 blocked/complete 仅属历史，不当成本轮状态。

适用授权见 [R0 README](README.md)；原[缺口计划](../gap-acceptance-plan.md)的“未启动”已被明确 R0 授权覆盖，其他批次仍未授权。状态词沿原计划；“通过”只指表内限定历史断言，“待准备/外部缺证”不等于生产代码已发现缺陷。

## 2. 原 M1 的十条 B 来源及当前出口

原始行保留于 [P0-29 矩阵](../phase-2/P0-29-evidence.md)第 39–48 行及后续汇总，来源跳转到 [phase-0](../phase-0-work-items.md)。旧矩阵的“缺证/在途”必须结合阶段 2–4 最终出口解释，不能将原措辞直接复制成新缺陷。

| B 原来源 / phase-0 行 | 原要求及已闭合部分 | 真正剩余项、owner / R0 状态 |
| --- | --- | --- |
| coverage L111 / 1159 | execution-world replacement 安全隔离；B 不创建 world，取消消费沿 D Port。已有局部 Linux slice，不能冒当前完整验收 | G5 当前源码/rootfs/合法 delegated cgroup/实际清理；D；外部缺证 |
| L115 / 1179 | schema/handler/TS/SDK 一致。现有 current-method-map 与 B single 5/5、K1/K2 局部出口已交 | G6 支持窗口内冻结旧 peer/SDK；E，B 接 descriptor。不是给每个方法补新 payload 测试；外部缺证 |
| L122 / 1199 | applicable implementation/四场景 conformance。summary S0、D R1/R2、E O1 的限定出口复用 | 只保对应 Linux/provider/标准互通 profile 的未证条件，不能派泛化全矩阵；E/C/D；外部缺证 |
| L126 / 1204 | W4 observation 身份、producer barrier、gap；真实 SIGKILL 1/1 strict 0，缺 end 保 incomplete，重复查询不改字节 | 任意来源/业务进程重启不能由 producer kill 推导；G4 A、来源 C/E；待准备 |
| L197 / 1419 | UNI-01 owner/Port/factory/写点及 42 检查点机制归属；原机制表与后续实现保留，无第二 store/registry/retry/history | 该 B 归属断言通过；不重跑旧 inventory，不代签其他 owner |
| L198 / 1424 | UNI-02 共享 producer、E loss，E O1 正常/sink-fail reload 2/2 后续已交 | 任意来源、自然 crash、旧版本不由该局部结果认证；A/C/E 对应包；外部缺证 |
| L204 / 1454 | UNI-08 统一行为认证；summary S0 的 finite 动作及本地适用场景已交 | 当前 Linux/provider/标准 remote 适用格仍外部缺证；不把未选远端形态都列 M1 新门 |
| L217 / 1479 | 当前 nsjail/rootfs 执行 world；旧归档与 dirty Linux slice 均保原范围 | G5 当前产物、合法 cgroup、规范原件及资源事实；D；外部缺证 |
| L218 / 1484 | 官方多 provider/SDK 实际 wire；旧真实 Qwen 兼容服务只证明该服务/编码 | G3 当前官方实现/版本/获授权额度及来源链；C；外部缺证，不从配置存在推可调用 |
| L220 / 1494 | 当前方法、枚举、行为及版本一致；current-method-map、single、K1/K2 的当前限定证据已交 | G6 冻结旧 SDK/peer 与承诺方向；E；外部缺证，不以 clean tsc 代替兼容 |

`current-method-map.md` 已列 104 Gateway / 96 SDK / 64 capabilities / 29 host 映射；这是当前映射事实，不是所有历史版本证明。60 原来源的分类计数不是完成计数。完整 M1 还须由 E/协调按原 P0-29、阶段 1–2 前置、UNI-01–08、X01–X15、四场景及十 SDK 场景归并，B 不能凭自己的十行判 M1 通过。

### M1 前置中应复用的 B 出口

原记录：[阶段1 B](../phase-1/B.md)、[阶段1收口](../phase-1/closeout.md)、[阶段2 B](../phase-2/B.md)、[阶段2收口](../phase-2/closeout.md)。

| 原事实 | 最终限定出口 | 不得外推 |
| --- | --- | --- |
| cancel 后显式恢复 | fixed-facts：本地 TCP/default factory/native JSONL；effect 2、model 3，原工具没有重执行；原失败事实仍保留 | 非官方多 provider、非任意执行世界恢复 |
| steer / compaction / memory | seeded steer gate 5/5、manual compaction 4/4、natural hook 2/2 等按原表分批；memory stage close 原问题已修 | 不重开旧 memory close 错误；历史临时编译包不当当前基线 |
| request provenance | 4/4、strict 0；不可见 input/output mapping 仍 unavailable | 本地 fixture 不是实际官方 wire |
| observation / lifecycle | observation 最终 scope patch 后 10/10 strict 0；lifecycleEntity 3/3 strict 0 | 旧 22/22 不是最终 scope patch 的全跑；sink 失败不能消灭原事件 |
| single / effects | single 5/5 strict 0；effects 4/4、9 variants，原顺序/计数/生命周期约束 | 不认证所有 SDK/隔离实现；不累加受影响复跑 |
| producer SIGKILL | 1/1 strict 0，原日志仍有缺 end，查询 incomplete、不重建 | 不是业务效果 crash、不是 remote crash、不是完整 G4 |

阶段 2 的 O1/K1/K2/P1/P2 已有最终出口，旧“未开始”表述已被覆盖；D R1/R2 是确定性 adapter 证据。原收口仍是部分验收、M1 未通过，不能借阶段 4 结果升级。

## 3. 父子、等待、finite 的准确原条款与已交范围

| 原条款 | 已交闭合证据 | 剩余边界 |
| --- | --- | --- |
| ME `454–473` 等待/答复/恢复；phase-0 `226–233` P0-23 | owner identity/scope/generation、重复同答/冲突、receipt 冷确认及 ack 丢失边界见阶段3收口；B steer ack 2/2 strict 0 | B 用 `confirmation-only`、`entries:[]` fixture，只证进程内消费；业务 consumed、跨进程旧 Promise 不由它认证 |
| ME `479–494` 组合；phase-0 `2500–2518` S-STATE/S-CANCEL/S-CAP、`681–687` A 原组合行 | exact parent + scoped requestId 的原 Promise/输入副本复用；冲突拒绝；无键独立；最后 admitted child turn 的唯一有效 terminal 引用；B 20/20 `d432d3`、strict `3ef61b`，default-options 受影响 1/1 `54ed4a`/strict `643d93` | scoped start 记录是 Manager 进程内生命周期；不认证跨重启同 admission、remote/workflow 等价 |
| ME 同上：子结果归宿主、父只存引用 | A native child JSONL→真实 Host.inspect→parent Inbox/Recorder，1/1 strict 0；冷新 reader+Inbox 重读 metadata，不增原字节 | parent/model 为 fixture；这是受控 warm + native cold 的分开证据，不是一次 native warm 完整 E2E；G4 另做两进程 |
| ME 同上：借用资源不释放、并发取消排空 | D owner-drain 原工具/调度/OneShot/子写文件：fast 成功、slow 错误，dispose gate 阻塞 batch；provider/world 最终各一次；原失败 fixture 修正保留 | 受控 provider；不认证真实模型、父子 permission 等待路由、Linux/remote；不得把 signal 送达等价退出 |
| ME `490` 预算边界；phase-0 P0-24 | 每 run maxTurns 5/5 `4db116` + 影响 1/1 `da71ae`；旧 cold 5/5 `c24a7c`；请求显式 output 新10+旧3共13/13 `19a6b6`、非法1/1 `1e945b`；strict `9f46ae` | 累计树 tokens/cost 的预留/分配/退款未实现，见 F1；上述是不同边界，不能互代 |
| P0-24 absolute deadline、取消/drain | B deadline 13/13 `6e4b4d`；受影响 OneShot 3/3 `6c135d`、capability 1/1 `462679`、相邻6/6 `e58c49`；strict `815399` | 原 unref/abort-reason 失败保留；不承诺无限不合作 callback 有限排空；两个 caller 日志专项仍缺 |
| phase-0 `216–224` P0-22；extension-session `60–78` STATE01–05、`80–96` SESSION01–05 | B plugin state17/17 `3074df`，fixture 类型修后受影响4/4 `04e47e`、最终 strict `2ee5b3`；A/E 历史锚点/显式迁移另按收口 | 冻结旧发行与任意历史执行世界未认证；B 测试不是持久提交 receipt |
| ME `414–450` ACP/A2A；ACP合同 `26–28/40–41/108–117/123–140`；phase-0 E L50–54 `2256–2277` | host-only Registry→Factory→handle.a2a/native/finite 受限链；source/ref、remote 确认、持久确认、本地 release、usage 分列，等待/unknown 不投影普通成功 | 官方互通 G1/G2 外部缺证；没有模型 remote Provider、公开 UI/SDK/bin、server、流式/历史等完整产品入口 |
| A2A T2/T3/T4 finite/content | B finite 首9/9 `f7ca37` + 六字段 guard 影响1/1 `4e22e2`，strict `a533b2`；日志2/2 `9c0408`/strict `223796`；内容4/4 `b6c588` + fixture影响1/1 `41ecfb`，最终strict `19c3e7` | 单终态消费与 saved content view 是不同事实；同进程 cold open 不等于真正进程重启；没有最终全15重跑 |

出处：[ME合同](../../architecture/module-entity-contract.zh.md)、[扩展/session合同](../../architecture/extension-session-contract.zh.md)、[阶段3 B](../phase-3/B.md)、[阶段3收口](../phase-3/closeout.md)、[阶段4 B](../phase-4/B.md)、[阶段4收口](../phase-4/closeout.md)。ME 的历史“当前基线待实现”描述须与后续有限交付并读，但不能删除其尚未完成的语义。

T3 A7/E3/B4 是不同 writer 的 distinct 分批证据，最终 strict 分别 `e6a059/f3c1a3/19c3e7`；C 已实际关闭具体 Task.artifacts P2，不重新列缺陷。同 context 双 task 的宿主/native/localhost 1/1 `67d289`、Gateway 两日志等级 3/3 `28de56`、联合 strict `9b5bc6` 及 Trace fanout 2/2 `a7fd81`/strict `fac036` 已关闭各自断言，不能重派成 G7 新缺口。

## 4. 现存工件与证据强度

以下是本轮文件存在/只读内容核查，不是重新执行，也不为未检查的历史 temp 路径补造结论。

| 工件 | 本轮可确认内容与强度 |
| --- | --- |
| `docs/plan/phase-1/B-artifacts/cancel-recovery-fixed-facts/facts.json` | 存在，125930 bytes；另旧 `cancel-recovery-facts/facts.json` 43875 bytes 及 `manual-unknown-before-fix/diagnostic.spec.ts.txt` 3612 bytes 仍在。成功/失败事实均保留；本轮只核存在，执行结论沿原 B 表 |
| `/tmp/pilotdeck-B-phase2-sigkill-1792504978366/acceptance.json` | 存在，2147 bytes，已读 JSON：pid60888、signal SIGKILL/code null；producer.started/worker.checkpoint 两序列；reconstructable=false，producer_end_missing/canonical_snapshot_missing/provider_log_reference_missing |
| 同目录 `workspaces/workspace/sessions/session/runtime/turn.jsonl` | 原始 JSONL 仍在并已只读核内容，只有上述两条记录，无 producer end；producer kill 的原始事实可复核，仍不是业务重启 |
| `docs/architecture/runtime-review-20261016/A/artifacts/phase3-continuation-reference-20261021/validation.json` | 存在，2933 bytes，已读：专项1/1 exit0/strict0、真实 child JSONL/parent Inbox 与冷读断言。该 JSON 是 validation 摘要；未在其中定位独立保留的原始 parent/child 数据目录，不冒原始数据集仍完整 |
| `docs/architecture/runtime-review-20261016/D/artifacts/phase3-agent-resource-owner-20261021/{validation.json,owner-drain.json}` | 已读：动态1/1 exit0、strict0及 test-attempt2.log/strict-attempt2.log 引用，首 fixture 失败保留；owner-drain 有身份、fast/slow 结果、cleanupGateBlockedBatch=true、各 dispose 次数。实际临时 childWrites 当前存在性未核，不能冒仍在 |
| `/tmp/pilotdeck-phase2-E-reload-final-20261020.log`、`...-optional-final-20261020.log`、`...-controls-final-20261020.log` | 本轮核存在，分别26020/1073/3308 bytes；不从文件存在或空日志推 exit0，退出沿 E 原执行记录 |
| `/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/E-package-exports-MuM97k/acceptance.json` | 存在，1869 bytes，已读：根/embedded exports、public8/request0，原依赖 symlink+当时源码临时编译；JSON 自身未含 exitCode，exit0 来源 E 原表；不是冻结旧 SDK/已安装发行物 |
| `/tmp/pilotdeck-b-memory-stage-package.KWRbPJ/package.json`、`/tmp/pilotdeck-b-memory-package.7kEtgc/package.json` | 各574 bytes，存在；仅历史临时编译快照，不当本轮 HEAD 构建 |
| 阶段2/3/4 B 组表及上述 chunk/session 出口 | 组表文本仍在，保红/绿及定向 strict；大部分 B 输出仅有执行摘要/chunk，不等于有可独立打开的全量 raw log。测试源码仍在也不等于历史 raw 工件 |

原文档中的其他 D continuation-start/deadline/fork validation 引用按原 owner 表复用；本报告不声称逐一核完所有原始数据。G0 总表应保留“原始文件/validation 摘要/组表执行回交”三级区别。

## 5. 真正剩余包、前置及候选入口

| 包 / 原条款 | 本轮状态 | 唯一剩余验证及准备条件 |
| --- | --- | --- |
| G4 / ME454–473、479–494，P0-22/23/24、W4 L126 | 待准备 | A 固定真实两个进程的 native 持久 harness、独立数据目录、退出点和重新打开命令；B 接 child terminal/ref、等待、finite 消费。完整commit、效果后ack丢失、写中退出、等待中退出、消费后重开、同context多task分别保原身份/unknown/不重发/不双消费。现有 A continuation 专项可复用断言，但没有由 B 锁定的准确两进程业务 crash 命令，不伪造“可执行” |
| G6 / 新descriptor旧reader、L115/L220、P0-22/25 | 外部缺证 | E/A 给受支持旧发行版本/窗口、原 reader 或 SDK 产物路径、兼容承诺方向及只读 adapter；新旧隔离。B 未定位到冻结旧 reader，不能用当前源码改版本号模拟 |
| G7 / B phase4表1031–1039、原有限日志合同 | 待准备 | terminal-inspect/deadline-dispose 两准确 operation 缺独立等级/身份/sink失败动态断言；现有功能 green 不能代填，后续需授权创建最小 caller 用例 |
| G1/G2 / ACP十一类、A2A T1–T5 | 外部缺证 | E 锁官方 client/独立 peer、发行/标准版本、真实能力与双端消息入口；B 接 finite/等待/取消消费，不自行安装或编造可运行 peer |
| G3 / L218、UNI02/06/08实际来源链 | 外部缺证 | C 核当前服务、版本、获授权请求/token上限及剩余额度；已装依赖或旧调用成功不能替代 |
| G5 / L111/L217、UNI08资源事实 | 外部缺证 | D 核当前合法 Linux/rootfs/delegated cgroup/规范及适用 Windows；Darwin fixture不能替代 |
| F1 / ME490 累计树 tokens/cost | 未实现 | 原预算/结算 owner B/C，A持久；先定义根/子额度、单位、预留、并发分配、失败退款、unknown占额、重启恢复。旧 maxBudgetUsd/taskBudget 等输入显式拒绝仅证明拒绝正确，不能验出不存在的累计能力；不作为新增 M1 门 |

### G6：descriptor 精确风险与最小矩阵

入口：`src/agent/sub/SubagentDescriptor.ts:81` 的 `parseSubagentDescriptor`；`foldSubagentDescriptor` 取首条权威 descriptor。one-shot v1 仅 version/mode/provider/definitionId；continuable v2 再有 parentSessionId/label/agentProvider/agentModel、可选 `definitionMaxTurns`/`operationDeadline`。同版本未知 key 明确抛错，未知版本返回 undefined，mode 必须匹配。deadline 为含时区有效绝对 ISO；过期历史可读不代表允许执行。

`definitionMaxTurns:null` 是已确认不设定义上限，undefined 是旧未知授予；Manager `:687` 在 cold resume、host.resume 前拒绝未知授予。当前 `tests/agent/sub/SubagentDescriptor.spec.ts` 与 B composition 的 cold test 只使用当前 reader。潜在的旧严格 v2 reader 可能不认识新增可选字段，这是待冻结 reader 验证的兼容风险，尚非已证实受支持旧版失败。

准备后矩阵：v1原样；v2无新字段；limit4/null/undefined；单独/同时附 deadline；未来version；未知key；非法limit/deadline；首条权威不被后条覆盖。分别核旧读新、新读旧的声明方向、成功字段完整/明确拒绝/记录降级、只读不改字节、失败保原值；“字段可读”与“允许恢复完整执行世界”分列。没有旧产物和 adapter 前不提供冒充准确的 old-reader 命令。

### G7：两个 caller 的最小动态断言

| caller 原点 | 现有功能证据 | 待补的准确断言 |
| --- | --- | --- |
| `SubagentContinuationManager.ts:646–648`，`continuable-subagent:terminal-inspect` | composition 的 `settlement references only the latest admitted child turn after drain` 含 io mode，读取错误保 unknown/无引用 | 实际 Manager 的原 inspect Error 经 warn、准确 child sessionId；不伪造不可用 run/turn；无 terminal ref/无新执行；logger抛错仍 unknown；stderr再抛不递归、不写stdout |
| 同文件 `:797–799`，`continuable-subagent:deadline-dispose` | deadline 用例覆盖原 dispose gate、排空和期限收窄，但没有该 operation 的 sink 断言 | 定时触发原 memoized dispose 并观察原拒绝；gate未结束不能提前release；warn及准确 child sessionId；不重试dispose、不以日志错误替代原拒绝/聚合；logger/stderr失败仍保持原生命周期 |

helper 是既有 `src/agent/loop/catchLogging.ts`：bounded name/code/thrownType 与 allowlist 关联字段，保护 getter；logger→固定stderr，末级失败停止；不输出异常 message/stack。helper 或 phase4 finite 两测试通过不能认证这两个 caller。当前未发现已证实生产违反，R0 不据缺证授权生产修补。

拟新增入口为 `tests/agent/sub/B-gap-g7-continuation-logging.spec.ts`，**尚不存在、未编写、未运行**；复用原 Manager/功能夹具，后续授权后再固定最终文件名。候选命令如下，当前不是“可执行”状态：

```sh
# cwd: /Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test --test-timeout=20000 tests/agent/sub/B-gap-g7-continuation-logging.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node node_modules/typescript/bin/tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --skipLibCheck --strict tests/agent/sub/B-gap-g7-continuation-logging.spec.ts
```

以下已有入口仅作定位/依赖变更后的受影响候选，**本轮不执行，不重跑原 green 来关闭 G4/G6/G7**：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test --test-timeout=20000 --test-name-pattern='cold continuation consumes only durable turn limits' tests/agent/sub/B-phase3-subagent-composition.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH node --import tsx --test --test-timeout=20000 --test-name-pattern='task content view|finite catch' tests/agent/sub/B-phase4-a2a-finite-outcome.spec.ts
```

前者预期 4/null 沿原授予、undefined在resume前拒绝，只认证当前 reader；后者核 saved content/source、等待/unknown、finite原错误及sink隔离，只认证原本地受限路径。运行前仍须 E 解释本轮 lock/依赖差异、固定输入/输出工件目录，并取得对应后续批次授权；外部服务命令由 C/D/E 原 owner 给，不在 B 表虚构。

## 6. 三份结论及 R0 退出

1. **M1：仍未通过。** B本地原前置已有上述有限出口，保留P0-29适用外部/兼容缺证，联合结论由E/协调回填60原来源。树累计预算不加为阶段1–2的新门槛。
2. **阶段3：部分验收。** 本地恢复、等待及组合的已交边界复用；G4实际两进程、G6冻结旧reader、G7两个caller专项仍待补；F1累计树预算未实现。跨重启旧Promise不可用，不能靠测试补成支持。
3. **阶段4：受限profile、部分验收。** host-only可信装配及finite/native/content已有分批证据，具体T3 P2与Gateway/Trace日志缺陷已关；官方互通、真实provider和完整产品形态没有因此通过。

本包没有可直接升级为“可执行”的新动态包：G4/G7需先固定或补写授权入口，G6缺冻结旧产物；其他外部条件沿原owner汇总。没有已证实的新生产缺陷，不扩搜、不新建第二事实owner，不进入R1或F。

文档检查与本轮实际 goal 最终工具结果将在交付前补记于下方。
