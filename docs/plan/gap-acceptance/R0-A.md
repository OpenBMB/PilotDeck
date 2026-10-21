# R0 A: 恢复、持久与格式证据准备

日期：2026-10-21。本轮只完成 [R0分工](README.md) 中 A 的只读准备，唯一写入本文件；没有运行测试、模型、互通、安装、构建、生产修改、提交、推送或部署。R0 准备完成不代表 G4/G6 通过，不进入 R1/R2/F。

## 1. 实际基线与环境

- 工作目录：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。
- 实际 HEAD：`2412469877d8862fc5ae963590dc50cdb81ba257`；实际分支：`standalone_alpha1_clean_1009`。
- 既有 `pnpm-lock.yaml` 独立 dirty：419 行增加、415 行删除，保留未改。准备文档 `gap-acceptance-plan.md`、`gap-acceptance/` 为未跟踪；其他组/协调文档不归 A 写。
- 本轮指定并实际执行只读解析的 Node：`/opt/homebrew/opt/node@22/bin/node`，v22.23.3，Darwin arm64。源码测试候选不依赖 shared dist。
- `package.json` 要求 `pnpm@10.32.1`，现有 `node_modules/.modules.yaml` 却记录 `pnpm@11.25.0`、isolated、`.pnpm`。PATH 可定位 pnpm 为 `/Users/a1/.nvm/versions/node/v22.23.1/bin/pnpm`、corepack 为 `/opt/homebrew/bin/corepack`；未执行它们，也未认证当前命令所用 pnpm 版本或触发下载。
- 已安装 tsx 4.22.3、TypeScript 5.9.3、yaml 2.9.0，真实路径均在本 worktree 的 `node_modules/.pnpm/`。用 YAML parser 比较 HEAD/dirty lock 的根 importer，这三项 specifier/resolution 相同；`@types/react` 从精确 18.3.29 改为 `^19.2.14` / 19.3.0，原 React/ReactDOM 类型 overrides 被移除。不能据三项相同推导递归依赖或完整类型检查不受影响。
- 已具备本机 Node/native 文件入口及现成进程夹具源码；这只是准备条件。未认证依赖环境可由基线重现，未检测服务/额度，配置和版本存在不等于可调用。

## 2. 原条款及承接范围

下表的原来源锚点均在 [阶段0原来源](../phase-0-work-items.md)，后续证据只覆盖对应子义，不把原历史问题重报为现存缺陷。

| 包/子义 | 原条款 | 既有承接与准确剩余范围 |
| --- | --- | --- |
| G4 事实、身份、部分提交 | [P0-02](../phase-0-work-items.md#p0-02)、[P0-03](../phase-0-work-items.md#p0-03)、[A L21](../phase-0-work-items.md#src-a-conformance-review-21) | native 完整/部分收据、identity/cursor、坏日志拒绝已有本地证据；新矩阵重点补实际进程边界，不能仅换 writer 对象 |
| G4 unknown/确认丢失 | [P0-08](../phase-0-work-items.md#p0-08)、[A coverage L121](../phase-0-work-items.md#src-a-coverage-121) | 原 TCP 保存成功却 model_error 已有后续修复证据；自然 provider 断连和进程被终止不是同一条件，不据本地确认丢失推导远端效果 |
| G4 只读查询/损坏恢复 | [A L31](../phase-0-work-items.md#src-a-conformance-review-31)、[A L35](../phase-0-work-items.md#src-a-conformance-review-35) | query 不修事实、投影不反写、tail repair 与 migration 分开；坏中段/缺 end 在新进程仍须明确 gap/拒绝，不能发布假可运行实例 |
| G4 等待/答复 | [P0-23](../phase-0-work-items.md#p0-23)、[A L41](../phase-0-work-items.md#src-a-conformance-review-41) | 原 owner/request/generation/scope、accepted/delivered/consumed/ack 各有含义；已有 receipt 冷确认不等于重启旧 Promise，业务 consumed 和窗口外保证按原支持范围保留 |
| G4 分层恢复 | [P0-22](../phase-0-work-items.md#p0-22)、[A L106](../phase-0-work-items.md#src-a-conformance-review-106)、[L109](../phase-0-work-items.md#src-a-conformance-review-109)、[L110](../phase-0-work-items.md#src-a-conformance-review-110)、[L111](../phase-0-work-items.md#src-a-conformance-review-111) | 准确 cut 的 history/plugins 与 files/world 分列；成功保存后失败不改旧成功，部分 fork/delete 查原 operation。旧执行世界/lease 不能由字段可读证明 |
| G6 Transcript | [A L34](../phase-0-work-items.md#src-a-conformance-review-34)、[P0-22](../phase-0-work-items.md#p0-22) | 格式版本、相邻迁移、只读内存转换、独占显式升级、失败保原件、未来拒绝；当前 legacy fixture 不是冻结真实旧发行 |
| M1 边界 | [P0-29](../phase-0-work-items.md#p0-29)、[原证据矩阵](../phase-2/P0-29-evidence.md) | 本表交 E/协调回填准确原行，不用 ACP/A2A 或阶段3新增能力替代原 M1 证据 |

权威解释另见 [持久权威](../../architecture/module-entity-contract.zh.md#authority-persistence) 与 [STATE/SESSION/输入合同](../../architecture/extension-session-contract.zh.md)：恢复是显式 command，历史 anchor 不前移，新身份不克隆 lease/iterator，历史/插件/文件/world 独立报告；不新增 fsync、断电或 OS 重启保证。

## 3. 已有证据与工件强度

本轮只读取源码、原登记和现存工件。下列历史 exit 来自原记录或原日志，不是本轮执行；不同批次不相加。

| 证据入口 | 已证子范围、历史结果 | 工件可定位性及限制 |
| --- | --- | --- |
| `tests/session/A-phase1-native-recovery.spec.ts`；`tests/session/fixtures/A-phase1-lock-worker.ts` | 真正独立子进程排他竞争/正常关闭继任写入；SIGKILL 后残锁保留、竞争者拒绝。另有同进程 native ack-loss/query/cold suffix、identity、坏日志/journal。原 A 阶段1登记 7/7；native/ledger/checkpoint 后续16/16是三文件批次 | 源码存在，[阶段1 A](../phase-1/A.md) 保留历史结果；未定位到该专项独立保留 raw 日志，按登记摘要。kill 点是 metadata 已保存且锁仍持有，不是半行写入中。残锁测试显式删除自己临时锁后在协调进程 restore，不能称自动接管 |
| `tests/cli/E-phase1-gateway-process-recovery.spec.ts`；`tests/cli/fixtures/E-phase1-gateway-recovery-worker.ts` | 真实 native Gateway，prepared/accepted ×正常 close/SIGKILL，共4/4、exit0；每项原 owner、live observer、successor 三个独立 Node 进程。live observer skip 且 bytes/目录不变，继任 rollback/commit 后只运行 next 一次 | [阶段1 E](../phase-1/E.md) 有准确命令及结果，源码存在；原登记未给独立 raw 文件，按摘要。SIGKILL 只在原 writer 锁已释放的就绪点，不认证活跃写入崩溃接管 |
| `tests/agent/runtime/A-phase3-dialog-recovery-receipt.spec.ts` | 原 native JSONL 前缀/完整答复保存后确认丢失；同 receipt、纯 confirm 不写、显式 owner 只补 suffix、同答不 append、异答 unknown、legacy 无完整证明。3/3、strict exit0 | 源码和[阶段3 A](../phase-3/A.md) 存在；原登记未命名永久 raw，按摘要。close/新 storage 是同一测试进程，临时 root 在 after 删除 |
| `tests/session/A-phase3-transcript-format.spec.ts` | 6项覆盖 legacy undefined/0/current1 同逻辑且 bytes 不改，future/非法整体拒绝，显式备份升级，rename 失败保源/备份无 tmp，锁/writeTail 顺序、业务 schemaVersion 不混用、非法迁移不发布。最终受影响6/6、strict0；此前联合12/12不当最终全跑 | 源码与阶段3 A 存在；无命名保留 raw，按摘要。fixture 手工构造 session_metadata/raw 版本，不是真实旧安装包；失败 reopen 也是同进程新对象 |
| `tests/session/A-phase3-plugin-state-history.spec.ts`、E 原 recovery 联合案 | 准确中段 cut 匹配旧 state，排除 later snapshot；真实 Loop snapshot throw 经 server/client/TurnRunner 后旧 turn_result 保留、state append0。A 6身份分批及失败保留，不称最终联合6/6；E 两 spec 8/8 | `/tmp/pilotdeck-phase3-E-recovery-final-20261020.log` 本轮仍存在（8892 bytes），读到 TAP footer tests8/pass8/fail0/cancel0/skip0；日志本身不保存 shell exit，exit0 来自原 E/A 登记。临时业务文件已清理；不是跨进程历史 world 恢复 |
| E 原 dialog 联合案 | 原 Registry/Gateway/正式工具答复、ack/abort/close；最初联合12/12，后续 wait/scope 增量见原 owner 最终登记 | `/tmp/E-phase3-dialog-final.log` 仍存在（53753 bytes），TAP footer tests12/pass12/fail0/cancel0/skip0；exit0 来自原登记。这份旧12项日志不认证后来新增 scope/wait 全部断言，不自动替代当前测试源全集 |
| `tests/session/A-phase4-a2a-terminal-consumption.spec.ts`、`A-phase4-a2a-task-content.spec.ts` | 原 refs/consumer/task，query 改 refs 后内容保留；消费仅一次、ack-loss unknown 后核原事实。各7身份，原失败和受影响分批见[阶段4 A](../phase-4/A.md)，不合算一次全14绿 | 源码存在；原表以 exec session/chunk 为主，未定位保留的独立 raw。所谓 cold 是同进程换 writer；临时文件删除，不满足 G4 新进程消费矩阵 |
| `tests/cli/E-phase4-a2a-task-content.spec.ts` 的 same-context two tasks 案 | 真实 Registry→Factory→Handle.a2a/native/localhost，同 context 两 task 交错、准确新旧 refs、各一次终态、dispose/reopen 只有 card GET、业务HTTP0。E §32.2 首1/1和补断言同案1/1，各exit0，最终联合strict0 | 源码与[阶段4 E §32.2](../phase-4/E.md) 存在，无新增 raw 文件引用；按摘要。当前文件4身份，不称最终全4重跑；reopen 在同协调进程、peer 为受控 fixture |
| `tests/agent/sub/A-phase3-continuation-reference.spec.ts` | 真 Manager/Host/stdio 子进程及 native parent 引用；两 child calls/terminal，父 notice admission1，fresh reader/Inbox 两轮只读保持原 bytes/refs。动态1/1 exit0、strict0 | [validation.json](../../architecture/runtime-review-20261016/A/artifacts/phase3-continuation-reference-20261021/validation.json) 仍存在（2933 bytes），含实际 processId33583、duration及失败历史。它是结构化摘要，不是完整原 stdout/JSONL；父冷读仍在同测试进程，不消费恢复父 turn |

`file-history-restart.spec.ts` 名称虽含 restart，源码是同进程新 FileHistoryStore/replay，不是实际两进程；不据文件名升级证据。其他历史产物没有为本轮重建。原始 stdout/业务快照未保留时只能复用摘要，未来执行应保留自己的新工件。

## 4. 唯一剩余缺口与准备状态

| 行 | 原证据可复用部分 | 唯一剩余缺口/待执行断言 | owner/条件 | 状态 |
| --- | --- | --- | --- | --- |
| G4-A1 | A 独占与残锁拒绝、E replacement 真三进程恢复 | 实际两个业务进程贯穿完整 commit 与业务效果后确认丢失；继任准确原 scope/receipt/entries，查询 bytes 不变、无模型/工具重放。外部 provider 自然断连单独归G3 | A事实，B/E消费；需专用进程 driver 和明确 effect gate | 待准备 |
| G4-A2 | 坏行/领域缺口拒绝；SIGKILL 残锁已明确拒绝 | 活跃 append 中断后下一独立 reader/writer 的原件保留、partial/missing-end/unknown 与准入结果；按已批准残锁策略拒绝，不删除锁冒自动恢复 | A；需可观察写入 gate 与仅自有 child 终止。不得任意 sleep 猜窗口 | 待准备 |
| G4-A3 | 同进程答复 receipt 冷确认和有限窗口确认 | 等待期间进程退出后，第二业务进程核原 wait/request/generation/scope；不可恢复应明确 unavailable/拒绝，冷答复不证明旧 Promise 复活或 business consumed | E/B 原等待 owner，A receipt；需沿原 journal/confirmation 能力定义 driver | 待准备 |
| G4-A4 | A2A 同进程冷 refs/单消费；E 同 context 双task | 第二独立业务进程按原 refs 乱序冷读两task，终态消费不增加、内容不串、业务HTTP0、不 mint live followup/cancel/send 资格 | A事实、E宿主；需专用进程 driver/持久原 refs | 待准备 |
| G6-A1 | 当前 source legacy/current/future 及升级失败6项 | 冻结真实受支持旧发行物生成的 Transcript 原件、其版本/支持窗口及新旧独立输出；据原件验证只读/备份显式升级/失败 reopen | E牵头冻结发行与支持窗口，A格式；本轮已查条款/当前 fixture，未获得有明确来源的旧发行路径，不能断言整机不存在旧包 | 外部缺证 |
| G6-A2 | 新格式整份拒绝/原 bytes 保留 | 旧发行 reader/peer 对新格式的承诺方向；先确认合同窗口，再按真实旧发行断言拒绝或兼容，不能改当前源码版本号模拟 | E旧SDK/peer，B descriptor，A仅Transcript | 外部缺证 |

G4 包目前不能整体标可执行：已有真实进程夹具可复用，但未有覆盖 A1–A4 的确定 driver、写入 gate 及保留工件入口。本轮不创建它们。G6 缺冻结发行与支持窗口，版本配置存在不能补齐。历史 files/world/lease 恢复及旧 Promise 不因本表测试设计变成已实现。

## 5. 后续候选命令与断言（本轮均未执行）

工作目录固定为本表第1节目录。以下已有入口用于必要时的受影响回归，不为补日志重跑旧 green。使用 Node 源码入口规避 shared dist；本轮版本读取成功不认证测试运行或完整依赖可复现。

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH /opt/homebrew/opt/node@22/bin/node --import tsx --test --test-reporter=spec tests/cli/E-phase1-gateway-process-recovery.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH /opt/homebrew/opt/node@22/bin/node --import tsx --test --test-reporter=spec tests/session/A-phase1-native-recovery.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH /opt/homebrew/opt/node@22/bin/node --import tsx --test --test-reporter=spec tests/agent/runtime/A-phase3-dialog-recovery-receipt.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH /opt/homebrew/opt/node@22/bin/node --import tsx --test --test-reporter=spec tests/session/A-phase3-transcript-format.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH /opt/homebrew/opt/node@22/bin/node --import tsx --test --test-reporter=spec --test-name-pattern='same-context two tasks' tests/cli/E-phase4-a2a-task-content.spec.ts
```

依次只覆盖旧 E 4项、A native 7项、A dialog 3项、format 6项、E 双task 1项的既有断言，不关闭本表新增跨进程缺口。需要类型检查时候选沿已有 `node node_modules/typescript/bin/tsc --noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck --esModuleInterop <受影响现有测试入口>`；入口必须先具体化，不默认全仓通过。

G4 新 driver 的候选入口为 `tests/session/A-gap-G4-process-restart.spec.ts`，**当前未创建，以下命令不可直接执行**，待后续阶段授权写测试且原 owner 锁定 gate 后才能固定：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH /opt/homebrew/opt/node@22/bin/node --import tsx --test --test-reporter=spec tests/session/A-gap-G4-process-restart.spec.ts
```

该 driver 应复用现有 fork/IPC 同步方式，在创建 child 后立即监听 exit/error；记录实际第一/第二 PID、阶段消息、原 operation/scope/receipt/refs、真实退出码/信号。只 kill 自己的测试 child，等待退出回收；独立临时数据，不触用户服务。每个 A1–A4 保留对应原件和 stdout/stderr 于候选 `/tmp/pilotdeck-gap-acceptance/G4-A-<run>/`（本轮未建目录），把纯 query 与显式恢复 command 分开计数；不得把自删残锁作为自动接管证据。

G6 真旧发行命令现在不能诚实固定：缺旧包路径、启动方式、支持窗口及样本来源。取得后先记录版本与旧 writer 生成步骤，再给新 reader 只读前后 bytes 对比、独占升级备份原 bytes、注入 publication failure 后第二进程 reopen、未来格式整体拒绝的具体入口。现有 format 命令仅为 source fixture 回归，不替代该命令。无需模型、真实远端副作用或 OS 重启。

## 6. 交接与边界

- G7 A 已知动态空格沿 [A catch delta](../phase-4/A-catch-delta.json)：JsonlSessionPersistence upgrade publication/cleanup/tail 三站、LoopPluginStateHistory read-validation、TurnRunner plugin-state-save。已有 rollback/order 或真实 snapshot-source throw 不等于逐 caller 日志字段及 sink failure 动态断言；本轮仅定位，不测试或修改 manifest。
- 用户关于 `RuntimeObservation.ts` 的裁决保持“交该文件 owner 补接口”，A 不跨写。阶段3 A 已登记 B owner 的既有 `hasDeliveryConsumer()` 及阶段1 B 定向1/1/strict0；此为原登记复用，A 本轮未重测。该查询只表示 deliver 函数存在，不证明投递成功或持久收据；R0 不重新启动功能开发。
- 交协调与 E：保留阶段1真实进程证据，勿将 G4 写成“从未进程重启”；A1–A4 新矩阵仍待准备，G6-A1/A2 外部缺证。pnpm 安装元数据与声明版本不符须在 G0 归并，不回退或重装 lock。

## 7. Goal 实际状态

R0 开始实际 `get_goal` 返回 null 后创建本轮无预算有界 goal；恢复核查为 active（createdAt 1792554278，已用12696 tokens/37秒），不是旧 blocked goal。文档完成且29处本地引用/锚点与空白检查通过后，实际 `update_goal({status:"complete"})` 返回 **complete**，updatedAt 1792554701，tokensUsed **330326**，timeUsedSeconds **422**（7分2秒），无 tokenBudget。用量为工具实际返回值，不按上下文自行重算。此为 R0 准备完成，不是 G4/G6 验收通过；随后将本文件与该真实状态一次合并交协调。
