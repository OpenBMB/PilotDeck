# C 组 R0 基线与证据盘点

日期：2026-10-21。范围依据：[R0 授权](README.md)、[缺口验收计划](../gap-acceptance-plan.md)。本次仅新增本文件；生产、测试、配置、lock、其他组文档写集为空。未运行测试、编译、模型或服务请求，未安装、新建环境、提交、推送或部署；不进入 R1、R3 或 F 功能建设。

## 1. 结论与准备状态

**C 的 R0 盘点通过；G3 状态为外部缺证，当前不可执行。** 已有配置和历史正常/取消原证据，但当前服务版本、可用性、剩余额度及本批请求/token 授权尚未确定；现有入口也没有可直接启用的真实 provider + 自然工具 + 原 trace + usage + durable query + SDK 同次全链开关。配置存在不能证明上述条件。

G3 的去重剩余项是同一份受限真实运行证据包，不为每个汇总行重跑全套。本地已绿的信号传递、adapter 生命周期、统计 producer、同 sink、SDK 固定输入查询和冷热聚合不重开。官方 count、实际账单、Google wire/真实 SDK 释放仍按原来源分别保留，不能由一次兼容路由成功概括关闭。

需要后续输入：明确授权的服务身份/版本和 provider/model；可见剩余额度、请求与 token 上限；E/B/A 对真实 SDK 执行、工具、trace、持久入口的准确装配及原 owner 交接。只有用户启动 R1 后才可实现或执行补证入口。R0 不新增任何模型发送额度，历史两次真实调用额度已耗尽。

## 2. 实际基线、工具与独立 dirty

| 项 | 当前只读结果 | 对准备状态的影响 |
| --- | --- | --- |
| worktree | `/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck` | 未在主 checkout 写文件 |
| HEAD / branch | `2412469877d8862fc5ae963590dc50cdb81ba257` / `standalone_alpha1_clean_1009` | 与 R0 基线一致 |
| 初始工作树 | ` M pnpm-lock.yaml`；`?? docs/plan/gap-acceptance-plan.md`；`?? docs/plan/gap-acceptance/` | 原共享 dirty 保留，不纳入或回退 |
| 平台 | Darwin arm64 | 不代替 Linux、Windows 或服务端环境 |
| Node | 默认及 `/opt/homebrew/opt/node@22/bin/node` 均为 `v22.23.3` | 满足 package engines `>=22.13.0 <23` |
| pnpm | `COREPACK_ENABLE_NETWORK=0` 的 `corepack pnpm --version` 返回 `10.32.1`，exit 0 | 与 packageManager `pnpm@10.32.1` 一致；版本读取未安装依赖 |
| 已安装元数据 | TypeScript `5.9.3`；tsx `4.22.3`；yaml `2.9.0`；`@google/genai` `2.10.0`；MCP SDK `1.29.0`；`@types/react` `19.3.0` | 只读包元数据，不等于从 HEAD 重建或编译通过 |
| 原生 HTTP 路径 | root node_modules 无 `openai` / `@anthropic-ai/sdk` 链接 | 现有路径使用原生 HTTP，不能据此判 provider 不支持 |

独立 lock dirty 为 419 additions / 415 deletions，双方 lockfileVersion 均为 9.0。结构化比较 root importer：Google SDK 仍为 2.10.0、MCP SDK 仍为 1.29.0，工作副本增加 supports-color peer 上下文；Lark SDK 1.65.0 同有该类 peer 变化。`@types/react` 从基线 spec/version `18.3.29` 变为工作副本 spec `^19.2.14`、resolved `19.3.0`，ink 7.0.4 / ink-text-input 6.0.0 / ink-testing-library 4.0.0 的类型 peer 上下文随之改变。

C 入口可能受 Google SDK peer 图和递归 SDK 类型依赖影响，不能把当前 node_modules 称为该提交的可复现安装。完整 lock/构建基线归 E/G0；本组未修改 lock、重装、重建或复用 shared dist 认证新结果。

## 3. 现有配置与可见额度

只读解析 `/Users/a1/.pilotdeck/pilotdeck.yaml`，仅提取 ID、protocol、model 和配置存在布尔值；未输出 key、endpoint、完整配置或原始请求。下表 protocol 是本地 wire profile，不证明连接官方服务，也不由模型名称推定服务商身份。

| 配置 ID | protocol | 已配置 model | endpoint/key 存在 |
| --- | --- | --- | --- |
| moonshot | openai | kimi-k3 | 均为 true |
| provider1 | openai | qwen3.6-flash-distill、deepseek-v4-flash-0731、claude-sonnet-5 | 均为 true |
| provider2 | anthropic | claude-sonnet-5、CLAUDE_5boy00 | 均为 true |
| provider3 | openai | ep-glm52、ep-hackthondsv4vision、ep-hackthonglm53、ep-hackthonhy3、ep-hackthondsv4flash、ep-hackthonm3 | 均为 true |
| TestProvider | openai | model | 均为 true |

默认仍为 `provider2/CLAUDE_5boy00`。该模型有历史失败记录；本次没有请求，不能断言目前仍失败，也不能静默改默认。历史可工作的候选是 `provider2/claude-sonnet-5` Anthropic 路由，不等于当前可调用或官方 Anthropic 认证。

provider 对象中未见 quota/credit/balance/remaining/allowance 字段。当前服务可用性、服务版本、剩余额度、官方 count 权限、实际账单读取条件均未知；未调用模型、count、鉴权、账单或健康接口。无 Google protocol 配置。**未知额度是 G3 启动阻断，不能估算或沿用历史授权。**

## 4. 原条款与准确剩余项

原条款来自 [阶段0任务](../phase-0-work-items.md) 及 [P0-29 最终证据矩阵](../phase-2/P0-29-evidence.md)。使用矩阵后续最终记录覆盖早期“在途”，保留历史失败，不把测试数量相加。

| 原条款 / 来源 | 已有证据与边界 | 唯一剩余项 / 去向 |
| --- | --- | --- |
| P0-15，X04，阶段0:148-155；C coverage L29 | prepared 旧代与 signal/deadline 本地修复已交；发送前准备快照不等于 send，取消不新增实际发送 | 无新本地动作；真实取消只在 G3 原运行中核原 signal、attempt 与终态，不能认证远端释放 |
| P0-16，X05/X12，阶段0:158-165 | 每实际发送独立 attempt、单终态、drain/cold unknown 本地已交；历史真实正常/取消各一 send | G3 同次实际发送、trace、结算及 SDK 的身份贯通；不因缺外部证据判现有代码失败 |
| P0-17，X05，阶段0:168-175；A coverage L96 / conformance L190 | 五次受控 native usage/冷聚合原证据已由 A/C 复签；历史真实 direct 路径已保存 provider usage 和 estimate | 官方服务限定版本下的真实 usage/费用来源；实际账单另需授权来源，估费不可冒实付 |
| P0-18，UNI-01/04/05，阶段0:178-184；A conformance L45 | 辅助/public model 原统一记账入口及本地 SDK 固定输入链已有；真实 direct public operation 正常/取消已有 | 同次真实公开 SDK/HTTP root 与原持久/trace/query 链；不把不同历史案例拼为同一运行 |
| C coverage L129，X05；阶段0附录:1762-1765；P0-04/16/17 | 原 C M12/M13、B Loop、A summary、E stats-query 逐层账由后续 native usage、SDK 和冷聚合证据限定承接 | 复用 A96/190 本地闭合；真实 provider 同次全链共用 G3，不另生一套账测试；原迁移缺原件仍只保摘要 |
| P0-19，阶段0:187-194 | HTTP 实际 body 与 audit 同源；provider/media transform 保存输入输出并明确 mapping unavailable；Google 是 SDK 参数快照 | 不可见 wire、逐块来源映射继续 incomplete；Google SDK 内部转换/发送不可由参数 JSON 推断 |
| C coverage L28 / L90；阶段0 对应原来源；矩阵 C28/C90 | 本地 count baseline、预算拒绝/rollback 已交 | 官方 count 成功/失败/取消与校准；官方费用/账单能力。需单列服务和额度，不隐含在三场景请求内 |
| C coverage L60 | adapter 正常/取消/释放、原 HTTP/Google 取消两案已有 | 官方服务/部署版本与实际退出边界；不重复本地旧两案 |
| C coverage L74 / L86；D coverage L126；UNI-08 | C/D 同 sink 正常/throwing/释放 2/2、A119、factory 11/reload 3 及后续 O1 已交 | 无新本地 sink/reload 重跑；真实旧 peer 归 E/G6，不沿早期 O1 在途重开 |
| C coverage L51 | 当前目录、未知方法/扩展负例及后续有限 SDK 映射已有 | 冻结旧 peer/type 兼容归 E/G6；当前 lock 差异由 E/G0 登记 |
| C coverage L156；B coverage L218 | 本地 HTTP/Google fixture 和历史兼容服务真实调用分列 | 官方 OpenAI/Anthropic/Google 的服务版本、额度、wire 与真实 SDK 资源退出；单路由成功不推广全部 |
| C coverage L159 | 本地隔离证据不代替真实 Linux | D/G5 的合法 Linux/rootfs/delegated cgroup；C 不新增执行世界验收 |
| P0-28，阶段0:273-279 | 本文件列环境、原件可定位性和依赖差异 | 缺失原件仍为摘要；无源码-built/官方服务新认证 |
| P0-29，阶段0:282-289 | 按原 M1 前置、60 原来源、UNI/X、四场景及十个 SDK 场景复核 | 由协调/G8 合并；G3 外部缺证保留，不能凭本文件宣布 M1 总体通过 |

原来源的定位名称为阶段0附录 `C/coverage.md:L28/L29/L51/L60/L74/L86/L90/L129/L156/L159`，不是本文件行号。矩阵最终“剩余处置”表中 C28/29/51/60/74/86/90/156/159 和 A96/190、B218 是本轮去重入口；其后有限动作及各 owner 最终记录用于覆盖早期状态。

F1 累计树 tokens/cost 预算尚未实现，独立于上述 G3 补证；不能靠父子账汇总测试关闭，也不能加作全部 M1 的新门槛。F4 更丰富 A2A 内容不在本轮。G7 仅保留原 delta 的具体来源/sink 动态空格，见第 7 节。

## 5. 已有证据与原始工件存续

以下均为 R0 文件读取/存在性核对，未重跑。历史 exit 来自原 owner 的工具结果记录；日志末尾 PASS 不单独推断进程 exit。已存在临时工件仍为临时路径，不承诺永久保留。

### 5.1 历史真实 provider

| 证据 | R0 工件核对 | 能证明 / 不能证明 |
| --- | --- | --- |
| `phase-1/C-real-provider-20261020.json` | 文件存在并解析 | Router 的 CLAUDE_5boy00 历史失败：HTTP200 但 attempt failed、raw incomplete，文本涉及模型不存在。不是当前探测结果 |
| `phase-1/C-real-provider-sonnet-20261020.json` | 文件存在并解析 | Router 正常 success/completed 与 cancel aborted/cancelled；不是 SDK/HTTP root 或工具全链 |
| `phase-1/C-public-real-provider-sonnet-20261020.json` | 文件存在并解析；原临时根目录、两案 audit/stats/transcript 仍存在并解析 | 原 native Registry/generation -> direct adapter/helper -> A PublicModelOperation -> 原 storage/settlement/query -> 严格本地 consumer；不是公开 SDK captured root，也无自然 tool workflow |

第三份原记录见 [阶段1 C 的真实 public operation 表](../phase-1/C.md)，原 strict `bd029d`、脚本执行 `5de11f`、二次只读核验 `6805d0`。实际两 send、retry 0、45s/request，无第三次。每案 record1/query3/consumer1/storageClosed1、registry disposed；新 storage cold settled 与原 delivered 对账。R0 复读 audit/stats 的 logicalCallId/requestId/attempt 与保存身份相符，每案 audit1/stats1/settlement1。

| 分支 | invocation / attempt | 实际 usage / 终态 | 费用边界 |
| --- | --- | --- | --- |
| complete | `3e82b77d-cd1f-4682-889b-73dbfcfcd685` / `4684e83e-63cf-4687-b9d8-314feb50d62d` | input20/output2/cache0/total22；HTTP200；audit success、complete true；attempt completed | nativeCost 缺失；built_in_estimate `0.00009 USD` |
| cancel | `e4879704-d77e-4972-adbc-28a8f5e932f3` / `8e7d8970-8a42-4a94-b274-aeb37ef53326` | 已收到 input29/output1/cache0/total30；HTTP200；audit aborted、complete false；attempt cancelled，原取消 Error 对象 | nativeCost 缺失；built_in_estimate `0.000102 USD`；无最终远端 usage/停止证明 |

原根目录：`/var/folders/xd/mml9c6fj2g95x40hgf_n6lrr0000gn/T/C-public-real-lrJuTg`。各相对工件如下，可供 A/E 原路径复核，不需要新服务请求：

```text
complete/router/stats.jsonl
complete/audit/workspaces/C-public-real/sessions/c2708422-e204-4dec-8267-d582bc4fda24/llm/invocations.jsonl
complete/projects/var-folders-xd-mml9c6fj2g95x40hgf_n6lrr0000gn-T-C-public-real-lrJuTg-complete/chats/c2708422-e204-4dec-8267-d582bc4fda24.jsonl
cancel/router/stats.jsonl
cancel/audit/workspaces/C-public-real/sessions/5ebfbc32-3e42-4bee-ba62-cf9a780e8cad/llm/invocations.jsonl
cancel/projects/var-folders-xd-mml9c6fj2g95x40hgf_n6lrr0000gn-T-C-public-real-lrJuTg-cancel/chats/5ebfbc32-3e42-4bee-ba62-cf9a780e8cad.jsonl
```

不在报告复制原 audit body。原“完整字段有来源”不等于最终账单完整；取消前收到 token 不等于远端最终费用。

### 5.2 本地工具、trace、SDK 与父子链

| 原入口 / 结果 | 仍可定位的原工件 | 证据强度和剩余边界 |
| --- | --- | --- |
| `tests/composition/E-phase2-tool-provider-trace.spec.ts`；normal + sink failure 2/2，原 strict 0 | `/tmp/pilotdeck-phase2-E-tool-provider-second-20261020.log`；临时根 `E-tool-provider-trace-23qh5X/acceptance.json`、`E-tool-provider-trace-UWPXvp/acceptance.json` 均在上述系统 T 目录，存在并解析 | 默认 stdio AgentLoop 自然 read_file、两次 localhost HTTP、audit/native settlement/原 trace 同 turn。固定响应；C raw Buffer 为当时运行断言，保存 JSON 是字符串，不能后验称保留 raw Buffer |
| `tests/sdk/E-phase2-tool-query-chain.spec.ts`；read-only/write-allow/write-deny 最终 3/3 | `/tmp/pilotdeck-phase2-C-sdk-final-gates-20261020.log` 与同名目录中 `read-only.json`、`write-allow.json`、`write-deny.json` 全存在；已解析 read-only | 原执行 exit0 记录 `59441d`，结构复读 `d85225`，B 类型交付后联合 strict0 `c43e1b`。日志尾 3 pass/0 fail，5650.439167ms。每案 model3（title+两 loop），journal/live/durable 身份3且唯一；读1/写1/拒写0。注入本地 model fixture，无 live 开关；unknown usage 不能冒零费用 |
| `tests/router/C-phase3-parent-child-usage.spec.ts`；原 1/1、strict0 | `/tmp/pilotdeck-phase3-C-parent-child-usage-20261021.log`、`/tmp/pilotdeck-phase3-C-parent-child-strict-20261021.log`；系统 T 下 `C-parent-child-usage-gLHiaq/acceptance.json`，本次核存在 | 原阶段3 C 表记录固定 fetch3/stats3/attempt3，parent 20/6 cost .375、child11/3 cost .5、合计 .875 无 report 重计。本次不冒新动态，也不证明树预算或远端收费 |
| `tests/cli/E-phase1-native-usage-projection.spec.ts`；A/C 对 A96/190 只读复签 | 原 A/E 阶段1记录及阶段2 C 最终复签仍在 | 五个受控发送、每 invocation 单 attempt、provider nativeCost .25/.5/known0、fallback/unknown、冷账投影。该行不新增本地缺口，不推广所有 retry/provider |

SDK 十场景是各自固定输入、分批原证据，不合并成同一次真实 provider 运行。provider transform 与统计 producer 的最终交付见 [阶段2 C](../phase-2/C.md) 开头至最终交付段；文末较早“尚无 producer”不能覆盖后续已交结果。HTTP 同 body 不能补造逐块 Context 来源；Google SDK 参数不等于 wire。

### 5.3 明确仅摘要的原件

阶段0开头已注明 C M13 迁移实验原临时产物删除：正常 `7088` 与重叠 `7076` 被 `seed8` 覆盖不可混同。这里保留原工具摘要/断言级证据，**没有恢复旧 stdout/原 JSON**，不能补造或标为原工件仍在。该历史缺原件不是本次发现的新代码缺陷；如原条款确需补证，按 A/G4/G6 与 P0-28 的准确入口另处理。

## 6. 后续候选入口、请求上限与预期断言

以下只供协调准备 R1/R3，均未执行；不是新增授权，也不把 G3 改为“可执行”。

### 6.1 已有脚本为何不能直接作为 G3 命令

`tests/model/providers/C-phase1-real-provider.ts` 消费默认或 `C_REAL_MODEL`，仅允许 provider2 的两个历史 model，硬编码旧输出路径，重跑会覆盖历史 JSON。`tests/model/providers/C-phase1-public-real-provider.ts` 固定 sonnet 路由、两 send，已有输出即拒绝；不含公开 SDK/HTTP captured root 或工具流程。其历史命令仅作出处：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec tsx tests/model/providers/C-phase1-public-real-provider.ts
```

**不得原样重跑，也不能删除历史输出绕过 guard。**

E 原 SDK 工具入口仅支持注入 fixture，目前不存在一个通过环境变量即可切换真实 provider 的命令。候选实现应由 E 沿原 SDK/HTTP principal/root lease、session/run、trace store、native storage 与 tool owner 接原 Registry 批准 route；C 只沿原 adapter/accounting，不建第二账或重试 owner。拟议新入口如 `tests/model/providers/C-gap-g3-real-provider.ts` 当前不存在，R0 未创建、未授权实现；准确命令和输出参数需 owner 定稿后才能标可执行。

### 6.2 受限请求包候选

| 场景 | 候选最大实际发送 | 预期断言 |
| --- | --- | --- |
| 正常短文本 | 1 | 真实请求/attempt、trace、usage、durable 与 SDK 身份一致；单结算、终态；provider usage 与本地/cold 一致 |
| 一次自然工具流程 | 2 | 模型先选工具、原权限及工具执行、模型再收工具结果；两次独立 attempt，tool 来源与同 run/query 对齐；无隐式 title/aux 第三 send |
| 显式取消 | 1 | 收到可定位数据后取消；原 Error/signal、实际 iterator drain、单终态，保留 partial usage/incomplete；本地 abort 不冒远端停止 |

上述候选合计 **最多 4 send，所有 retries=0，45s/request**，不是“三场景=三请求”。输出上限候选正常128、工具每 send256、取消256；固定小输入与工具 schema 的输入 token 上限、全批 token 上限必须由服务口径/可用计数及 owner 明确后写死，现阶段未确定，因此不能执行。任何隐藏 title/aux 需禁用或纳入同一硬发送 cap，不能超包。前置失败即停，不为凑场景追加请求；未知收费/效果不得自动重试。

官方 count 成功/失败/取消、其他 wire profile、实际账单查询都是另外的原行及调用预算，不包含在上述 4 send 内。若路由不支持工具或无法在上限内完成，记录该 profile 的失败/不支持/缺证，不擅自扩大。Google 无配置且 wire 不可见，不能以本地 SDK fixture 认证官方服务。

候选一次输出包必须使用新且独立的目录和 stats 路径，保存批准版本/profile/cap、实际 send 计数、退出、脱敏请求分层快照、attempt/trace/query 身份表、live/cold usage、SDK 输出和取消 drain。C 提供模型事实，B/E 提供执行/SDK/trace，A 提供 durable 复读；同一运行跨层核对，不拼接历史多案。provider 报告费用、built-in estimate、实际账单独立三列，无账单即 actual billed unknown。

### 6.3 已有本地命令的适用边界

仅未来某依赖发生具体变化而需要最小回归时，原 owner 可按后续授权选择以下准确已有入口；R0 不运行、未因本次盘点产生重跑理由：

```sh
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test tests/composition/E-phase2-tool-provider-trace.spec.ts
env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH corepack pnpm exec node --import tsx --test tests/sdk/E-phase2-tool-query-chain.spec.ts
```

第二入口支持 `PILOTDECK_E_SDK_CHAIN_ARTIFACT_DIR` 指定独立输出目录。两者仍是本地 fixture，只核自身原断言；不会关闭 G3 外部真实服务或额度缺口。

## 7. G7 与范围停止点

`docs/plan/phase-4/C-catch-delta.json` 仍为原有限 delta：阶段2五个变动生产路径，source2 catches、其余三个已知零 handler delta；streamModel 新增 catch 为0，但修改既有 handler 数量为 null（原记录未枚举，不能推定为0）；阶段3/4 C 无生产新增。本次不改该文件。

R3 只为已登记的来源/sink 失败边界补 caller 具体日志字段/level 动态捕获，核原 operation/可用关联字段、原异常/unknown 不变、logger/sink 失败不替换业务错误及不递归。纯静态 catch 登记、helper 隔离和同 sink 2/2 不等于每个 caller 的动态日志证据。准确测试入口/注入点尚需按该 delta 由原 writer 定稿，当前为待准备；没有具体违反合同反例不修生产。不重开已关闭的 Gateway 两等级、Trace fanout、Task.artifacts P2 或原 memory close。

## 8. Goal 与一次归并交接

本轮开始真实 `get_goal` 为 null，随后创建无预算 R0 goal；恢复时真实 `get_goal` 返回 active，thread `01a1450c-8473-7373-816d-060e675ec0f8`，createdAt `1792554277`。恢复读取时 tokensUsed `50096`、timeUsedSeconds `126`，这是当时工具快照，不是最终值。未恢复或重开旧 complete goal。

本 goal 的交付范围是完成只读盘点及本文件，不是执行 G3。原 objective：

> 完成 C 组 R0 只读基线与证据盘点：在基线241246987的指定worktree核对 G3 现有provider/model及可见额度条件、request/trace/usage/持久/SDK原证据及工件可定位性，区分已关闭项、唯一剩余缺口和外部条件，给候选命令与断言，并仅写 docs/plan/gap-acceptance/R0-C.md 一次归并交接。保留pnpm-lock独立dirty和外部缺证，不发模型或服务请求、不运行测试、不安装或新建环境、不改生产、不提交推送部署，不进入R1或功能建设，不重做已绿或搜新bug。

交接协调：C R0 已准备完毕；G3 外部缺证保留，R3 日志项待准备，F1 未实现独立登记。复用本地已交证据；不因 idle、配置存在或 goal active 扩任务、探测服务或重复 green。

最终真实 `update_goal(status=complete)` 返回 **complete**，updatedAt `1792554843`，tokensUsed `335062`、timeUsedSeconds `565`（9分25秒）；无 tokenBudget。此为工具报告值，不由本文件估算。完成的是 R0 文档盘点，不表示 G3 通过或自动启动下一批。

文档检查：`git diff --no-index --check /dev/null docs/plan/gap-acceptance/R0-C.md` 无诊断，exit1 仅表示新增文件有 diff，不是测试失败。此检查不是测试运行。最终写集仅本文件，原 lock 与共享计划/其他组 dirty 保留。
