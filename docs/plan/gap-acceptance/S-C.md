# C 组缺口修补

2026-10-21。依据 README 最后“用户启动R0缺口修补”生效节及 remediation-plan S2/S4。真实 get_goal=null 后创建本轮无预算有界 goal；不是重开旧 R0。范围：C 的 source 两 caller 日志动态空格、S4 显式 live 来源/额度合同与 provider 同链断言；真实 SDK driver 仍由 E 唯一写。

## Writer 与基线

唯一新增：本文件、`tests/gap-acceptance/C-provider-contract.ts`、`C-provider-contract.spec.ts`、`C-source-logging.spec.ts`。原 C 生产只在具体反例时修复。当前 HEAD `2412469877d8862fc5ae963590dc50cdb81ba257`，原 pnpm-lock dirty、原安装和 shared dist 保留。S1 由 E 提供；本组不把原安装运行计为冻结基线通过。

## 已实现入口

- `C-source-logging.spec.ts`：从原 createModelStatsEntitySource 调用 read/parse catch，分别捕获 warn/debug、operation、Error name/code；原 caller 无可信 per-row/run 字段，不伪造关联。核 read unavailable、parse incomplete/invalid_row、records 空；stderr 两次均抛时原结果不变，写入仅原日志加一次 fallback，无递归。
- `C-provider-contract.ts`：`requireLiveAuthorization()` 默认 fixture、无 live 准入。显式 live 必须给 serviceIdentity/version、provider/model、quotaEvidence/observation、remainingRequests、batch maxRequests/input/outputTokens、per-request output 上限且 retry=0；缺失或不一致拒绝。它是 driver 准入证据检查，不是生产预算器，也不能认证用户填写值真实或额度仍有效。E 必须在实际 transport 对发送数和可保证的输出 cap 执行限制，输入/总费用无法硬限时明确停止条件，不声称树费用硬限。
- `assertProviderChain(evidence, expected)`：接收同次 sends、trace、stats、durable、sdk 五个原边界提取的事实，精确 invocation/attempt 集合、无重复/缺失/外来项，provider/model/project/session/status/usage/source 一致，cold/SDK 同账。cancel 必须 responseComplete=false；unknown 不补零、provider_reported 需原 nativeCost，估价不能冒实付。此归一断言不捕获网络，不允许从 stats 复制制造 trace/durable/SDK 证据。
- `C-provider-contract.spec.ts`：验证 fixture 默认、live 缺额度/越额/retry/无时间等拒绝；partial cancel 正例及重复、缺 trace、串身份、cold usage 篡改、假 completed、估费冒 provider cost 等反例。这些仅测断言自身，不证明真实 SDK 链通过。
- 同 spec 追加原 TokenStatsCollector 集成：同次 completed known-zero provider cost 与 cancelled partial token/unknown cost 写原 journal，关闭后新 collector 冷读和原 entity source 查询同账；重复 query 不增发送/账条。该投影保留 `model_stats_trace_mapping_unavailable`，不伪称它是原 trace 或 SDK 实际网络输出。

原来源：P0-16/17/18/19、X05，C coverage L28/L90/L129/L156；日志 source 两 caller 来自 `phase-4/C-catch-delta.json` 的 ModelStatsEntitySource read/parse。原本地已绿不重跑全套。

## 验证与剩余条件

已接 E 的 [S1-baseline.md](S1-baseline.md)：独立根 `/tmp/pilotdeck-gap-acceptance-20261021-E/source`，源码 `241246987` archive、Node22.23.3/pnpm10.32.1 frozen 安装。C 精确 overlay 仅 `tests/gap-acceptance/C-provider-contract.ts`、`C-provider-contract.spec.ts`、`C-source-logging.spec.ts`；未同步生产、manifest、lock、node_modules、dist/lib。C 新 spec 只依赖本组共享合同及原 source/logger/collector 类型闭包，不依赖 A/B/E 同步中的修改。

cwd 为该独立 source，公共前缀 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`。实际命令与退出：

| 检查 | 精确入口 | 结果 / 原工件 |
| --- | --- | --- |
| 两个新 spec | `node --import tsx --test --test-timeout=60000 tests/gap-acceptance/C-provider-contract.spec.ts tests/gap-acceptance/C-source-logging.spec.ts` | **5/5 PASS、0 fail/cancel/skip/todo，exit0**；`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/C-new-specs.log`；269.401458ms，工具 `3bab16` 已收退出 |
| 同入口 strict | `node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/gap-acceptance/C-provider-contract.spec.ts tests/gap-acceptance/C-source-logging.spec.ts` | **exit0**，`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/C-new-strict.log` 无诊断；session59960 / `30f757` 已收退出 |
| 追加原 collector 集成后的 provider spec | 同动态命令仅 `tests/gap-acceptance/C-provider-contract.spec.ts` | **4/4 PASS，exit0**（`684214`）；`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/C-accounting-spec.log`；236.236875ms。含三个原断言回归及一个新增集成，不与上一批相加；初始空目录 rebuild ENOENT debug 为原正常可见诊断 |
| provider spec 最终 strict | 同 strict 命令仅 `tests/gap-acceptance/C-provider-contract.spec.ts` | **exit0**，`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/C-accounting-strict.log` 无诊断；session84186 / `43d487` 已收退出 |

这是 `241246987 + C 三文件 overlay` 的新动态结果，不称原 commit 零修改。日志 read/parse caller 的两个已明确空格已关闭：准确字段/level、原 gap 不变、stderr 双失败有界均实测；无具体生产反例、生产改动0。合同三项仅验证准入/断言本身，不证明真实 SDK 链。E-owned SDK driver 将消费本合同或给准确适配接缝，不另建 direct helper 替代链；待该交接核对后本轮合并交付。

provider 当前额度/服务身份版本和本批发送/token 上限未知，零 live 请求；不探测余额/count/账单、不沿用旧耗尽授权。官方 count/账单、Google wire/真实 SDK 释放和多官方 provider 仍外部缺证。F1 树预算不实施，不把此测试合同冒生产硬预算。最终 goal、命令、exit 和工件后续在此归并。

## 本轮合并交接

| 原行 / 包 | 当前状态 | 本组实际交付与剩余 |
| --- | --- | --- |
| S2/G7 C source read/parse 日志空格 | 通过（限定两 caller） | 捕获实际 stderr 的 level/operation/error，原 gap 不变、sink 双失败有界；精确 spec 和冻结基线动态如上。无生产反例，不改生产；不推广全部历史 catch |
| S4 来源/额度准入合同 | 通过（driver 合同及拒绝断言） | 默认 fixture，不从用户默认路由自动 live；显式授权缺失/不一致即拒绝。并不证明当前额度、实际 transport 硬限或费用硬限 |
| S4 provider accounting 断言，P0-16/17、C129/X05 | 通过（本地原 collector 范围） | known-zero/partial cancel/unknown、live/cold/entity source、重复查询不重账；同链断言正反例已交 E。既有投影 trace gap 保留 |
| S4 SDK -> 自然工具 -> 模型 -> trace -> usage/durable -> SDK | E 依赖在途 | SDK driver E 唯一 writer；C 已直接交付共享接口、说明每层须原边界提取并请求最终工件复核。当前无 E 新全链结果可签，不能将本地 collector 或 synthetic evidence 冒该链通过 |
| G3/C28/C90/C156、B218 官方真实服务 | 外部缺证 | 当前 service/version/quota 和本批授权未知，零 live；count/账单及 Google wire 分列，不以拒绝通过代实现 |
| F1 树预算 | 未实现，非本轮授权 | 无代码建设，不用本测试准入冒生产账/预算 owner |

新增写集精确为以上三份 C 测试/合同及本 S-C.md；C 生产修改0，原 pnpm-lock 仍419/415独立 dirty，其他组写集未回退。三个新源码与本文件 scoped no-index whitespace 检查均无诊断（exit1 只表示新增 diff）。未运行旧全套、模型服务、安装、提交推送部署。无 C 测试/编译子进程遗留。

本组可独立执行项已实际完成并直接交 E/协调，后续只按 E 的准确 SDK 工件做所需原组复核；不为等外部额度探针、重复 green 或扩功能。

E 最终直接确认已读且 C 合同可用：E 正在 S3 真实 CLI/官方 ClientApp 互通，S4 SDK 接线尚待编写/运行；会复用真实 boundary，不把 stats 复制为 SDK。故本组依赖在途登记准确，不签 SDK 层；E 明确 C 可按已交范围正常收口，不需空等。

真实 `update_goal(status=complete)` 返回 **complete**，thread `01a1450c-8473-7373-816d-060e675ec0f8`，createdAt `1792559994`、updatedAt `1792560301`，tokensUsed `49344`、timeUsedSeconds `307`（5分7秒），无预算。该完成只指上述 C 可交付范围，不表示 S4/G3/M1 总体通过。

## E 后续 S4 工件的 C 限定复核

2026-10-21 接 E 后续交接后，仅只读核新 driver/spec、现存原日志和三份 JSON，不重跑、不改 E 文件、不重开已完成目标。此前“S4 尚待编写”保留为当时状态，由本节更新当前已实现范围。

入口为 `tests/gap-acceptance/E-sdk-provider-driver.ts`、`E-sdk-provider.spec.ts`，原工件 `/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/E-sdk-provider-{text,tool,cancel}.json` 均存在且解析。路径为实际 SDK WS -> createModelRuntime 的 OpenAI adapter -> 自然 read_file -> native settlement/trace/stats/cold；响应仍为受控 fetch fixture，零 live。发送身份由 AsyncLocalStorage 中原 audit stage 绑定，usage 来自原 onTransportAccounting，不从 stats 反填发送事实。

| 原工件 | C 复读实际值 | 限定结论 |
| --- | --- | --- |
| text | send1、completed/responseComplete true、provider usage7/2/9、nativeCost .001；stats1/durable1、settlement1、trace身份一致 | host 层同次事实可定位；不认证官方服务 |
| tool | send2、两个 completed/complete true、每次 provider usage7/2/9、nativeCost .001；原 read1、stats2/durable2、settlement2、trace身份一致 | 实际自然 read_file 与两模型发送，不是“三场景=三请求” |
| cancel | send1、cancelled/responseComplete false、usage={} / source unknown；stats1/durable1、settlement1、result aborted | 没收到最终 usage 就保持 unknown，不填零或伪 complete；不证明远端停止 |

各案 cold 与 stats 原 JSON 相等，SDK 可见 entity attempt ID 与 sends 一致，但 SDK `data.accounting` 缺失：原 undefined 在保存数组中序列化为 null。`packages/sdk/src/entities.ts` 的 PilotDeckEntityRecord 只声明 correlation/entityChange；实际 SDK 响应也未带 accounting。因此完整 `assertProviderChain` 的 SDK 逐字段用量对账**仍未证**，不能将 stats 复制成 sdk rows 或据身份一致判用量一致；是否扩公开 DTO 属原 E 协议/API owner 裁决，不由 C 为凑验收跨写。

C 当前实读 `/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/E-sdk-provider-attempt3.log` 为 **1 pass / 2 fail**，不是3/3：text/tool 失败是内存 usage 带 cacheReadTokens/cacheWriteTokens=undefined，而 JSON journal 省略该可选字段；数值字段未变化。此具体序列化断言反例已直接交 E，只能沿原边界规范可选字段语义，不改 provider 数值来源或补造 SDK 数据。该日志不单凭末尾推断实际 exit；最终命令、退出、strict 和准确 overlay 待 E 原 writer 交付，本组不代签或覆盖失败历史。

live 准入已调用 C 合同，并另要求 exact-body input upper-bound callback、实际 fetch 前 request cap、输出保留上限；这属于 driver 准备，不能证明 callback 的上界正确、剩余额度真实有效或通用费用硬限。当前无 live 运行，不认证官方 count/实际账单/多 provider/Google wire。C 工件复读只读命令使用 Node22 且清除 NODE_OPTIONS；首次遗漏清除时被旧 proxy-preload 路径阻断，已以正确前缀完成 JSON 复读，未触发模型请求。

### 最终分批结果与 SDK 合同纠正

E 后续交付：`E-sdk-provider-text-tool-final.log` **text/tool 2/2、exit0**（E 会话28684已收0）；C 实读该日志2 pass/0 fail、5333.124083ms。cancel 复用 attempt3 的1/1已过分支；attempt3 整批1pass/2fail历史不改写，不称一次3/3。`E-strict-attempt2.log` 无诊断，**exit0**由E会话46085已收0记录证明。最终 usage 比较按原 JSON 序列化语义省略 optional undefined，原 provider token/cost 数值来源不变。S4 稳定 overlay 为 E driver/spec、C 合同及 A Factory 原已登记 overlay，依赖 S1 commit；ACP adapter 窄修与 S4 无依赖，完整生产 overlay 路径以 E/A 原交付为准，C不称原commit零修改。

**纠正前述“SDK accounting缺失”的判定用途**：[module-entity-contract.zh.md:217](../../architecture/module-entity-contract.zh.md) 明确“兼容输出可以裁剪字段，但必须保留 completeness、reasons 和 result_unknown 语义”。公开 SDK entities.ts 只声明 data.entityChange，C 的 `assertProviderChain` 要求五层完整 RouterStatsRecord 同构是超出当前接口的候选强化断言，不能作为既有 SDK 必需门禁。未返回 accounting 只是该强化断言不可执行，**不是现公开 API 缺陷，也不单独阻断当前限定 fixture 签证**；不为验收扩 API、不伪造 sdk rows。C 共享合同的完整模式仅适用于未来确实承诺暴露完整记录的边界，当前 E driver 按各自接口比较。

C 再次只读三 JSON：SDK sourceId 均为 model.attempt，sources 包含原 host producer 与该 source，durability=durable，completeness=incomplete，reasons 保留 model_stats_not_invocation_history / model_stats_operation_mapping_unavailable / model_stats_trace_mapping_unavailable；SDK attempt entity IDs 与原发送一致。entityChange confirmed 仅指 stats.recorded 投影已确认，不等于 cancelled 的模型成功。cancel 原 run=aborted、attempt cancelled、usage unknown/responseComplete=false 仍明确。

因此 C **限定复签通过**：受控 fixture 下，真实 SDK WS/原 OpenAI adapter、自然 tool、host 原 attempt/usage/native/trace/cold 对账及公开 SDK 已声明身份/完整性边界。未执行 live，官方服务/version/quota/count/账单/Google wire 仍按原外部缺证。E 表示将补 source/completeness 显式断言；当前仅有原 JSON 复读证据，未把尚未执行的新断言冒动态通过，最终新增断言的命令/exit 由 E 记录。不重跑既绿、不重开 C 旧 goal。

最终断言交付已到：C 实读 E spec 中 sourceId=model.attempt、durability=durable、completeness=incomplete、not_invocation_history/trace_mapping_unavailable reasons、owner=router.stats、脱敏 session 和 attempt IDs 的准确断言。`/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/E-sdk-provider-final.log` **3/3 PASS、0fail/cancel/skip/todo，5592.358833ms**；实际 **exit0** 据 E session30816 已收0记录。`E-strict-final.log` 无诊断，实际 **exit0** 据 E session86839 已收0记录。此最终批次覆盖新增 source/completeness 门，更新前述“待执行”状态；历史分批/失败保留，不累加 distinct 数。C 按现有合同限定复签完成；不称 SDK 完整 accounting、不认证官方 live，不扩大公开 API，也未重复运行 E 测试。

### 隔离修复后的最终签证边界

后续 E 自查发现早期 driver 未把进程默认 PILOT_HOME 限定到临时根：原共享 `/Users/a1/.pilotdeck/router/stats.jsonl` 实际追加19条（attempt1/2/3各4，text-tool-final3，provider-final4）。[S-E.md](S-E.md) 与 `E-early-shared-stats-audit.json` 保存精确 projectPath/turnId/attempt 身份审计；原记录未删、未重写。**前述功能通过不代表早期隔离通过**，也不能用共享总行数声称未污染。

修复限 E driver：withPilotHome 包裹整次运行、finally 恢复原环境（原无值则delete），driverTail 串行化，spec 同进程关闭并发；成功和原异常抛出两路径核环境恢复。C 实读新源码和 `/tmp/pilotdeck-gap-acceptance-20261021-E/evidence/E-sdk-provider-isolation-verified.log`，**4/4 PASS、0fail/cancel/skip/todo，5839.690917ms，exit0据E最终交付**（环境恢复1项＋三场景）；`E-sdk-isolation-verified-strict.log` 无诊断、exit0据E交付。

最新三 JSON 均保存唯一 root/isolation：临时 cold 原路径为各自 root/home/router/stats.jsonl，cold条数text1/tool2/cancel1，stats/cold同值，共享账不含本案唯一root；不是总行数比较。C 只读复核，不再执行或清理共享账。最终限定通过绑定这一隔离修复版本；仍只证明 fixture 的现合同 host/SDK身份完整性边界，零官方live、不称SDK完整accounting。E全组真实goal已complete，本C旧complete不重开。
