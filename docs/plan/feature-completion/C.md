# C组 F2–F4任务

牵头核冻结ACP/A2A标准与实际参考SDK能力，给F4完整标准Part（text/data/file inline/reference）、status.message/artifact、history/stream append/replace/final规则及usage来源合同，明确方法和版本。E mapper仍E writer，C可写独立C命名验证/fixture与合同文档，直接交E具体断言。对F2/F3/F4最终实际内容与协议结果有限复核，不用旧text+URL子集冒更多内容完成；不新增媒体生成/下载解码。不另发模型。

## 写集与接口

- C 唯一 writer：本表、`C-protocol-contract.md`；新增 `tests/adapters/a2a/C-F4-fixtures.ts`、`C-F4-content.spec.ts`、`C-F4-reference.spec.ts`。后续 server/公开 SDK 验证另登记 C 命名文件。生产 mapper/adapter/server/SDK 由 E 写；不增加业务 store/registry/history。
- 追加 C 写集：`tests/adapters/a2a/C-F4-sdk.spec.ts`，直接导入 E 公开 SDK 对真实参考 HTTP server 测 send/get/history/stream/subscribe/cancel/followup；坏 stream 最小 peer 仅注入协议负例，不承担业务存储。
- 追加 C 写集：`tests/adapters/a2a/C-F4-durable-content.spec.ts`，通过 A 原 commit/storage/reader 验完整 Part 的持久冷热一致、history 条数与 artifact append/replace，不写另一个折叠器。
- 追加 C 写集：`tests/adapters/a2a/C-F4-server.spec.ts`，真实 E HTTP server + 原 A durable facts + 确定性 Gateway port，官方参考 client 与公开 SDK 交叉验证；不冒完整 CLI/Gateway/provider 验收。
- 追加 C 写集：`tests/adapters/a2a/C-F4-host-content.spec.ts`，实际原Host adapter prepare/admission/send/query与原durable facts检查四类Part及historyLength，明确区别于公开SDK入口。
- 临时包外 C 写集：`/tmp/pilotdeck-F234-e109-E/consumer/C-F3-types.mts`，只导入已安装`@pilotdeck/sdk/a2a`并用公开方法/类型做noEmit检查；不改安装或E driver。
- ACP SDK `2.0.0` stable 协议 `1`；A2A SDK `1.3.0` 协议 `1.0` JSONRPC，非 compat/v0_3。实查参考安装 `/tmp/pilotdeck-gap-acceptance-20261021-E/tools/node_modules`，方法和完整 Part 从该包 declarations + codec + handler 冻结。
- E 直接交接：完整 text/url/raw/data、status.message/history/artifact 来源与 append/replace/lastChunk；`SendMessage/GetTask/CancelTask/SendStreamingMessage/SubscribeToTask`。A 接原持久事实及冷读；B 接断线 unknown、单终态与取消。C 零 provider POST。

## 步骤与最小断言

1. 核参考 codec/handler，给精确 wire 与 fixtures。A2A 1.0 statusUpdate **没有 final 字段**；任务终态由 state，lastChunk 只结束一个 artifact。
2. 对实际 mapper 验四类内容、JSON 标量/null、顺序、元数据、坏输入拒绝、snapshot/status.message/history、delta 标志和 usage unavailable；先保留旧子集的失败作为实现前证据。
3. 用固定参考 SDK 测 codec 与真实 handler/history/stream，独立验证 append/replace、historyLength absent/0/N、订阅不重发。
4. 待 E 实现 public server/SDK 与 F2/F3 pack，复核实际边界并运行受影响的 C 最小断言，不以合同文档代替实现通过。

## 当前证据

- 代码基线 `e109f3657`；原 dirty lock 与其他组修改保留。参考包路径已实查，不沿旧构建目录冒本次基线。
- 开工时 mapper 仅接受 text/url；本轮 E 已实现 data/raw 与 task status.message/history 并经过下述 C 断言。尚未声称 F2/F3/F4 全部完成。
- 首次 C 运行 20 项：19 过、1 失败；mapper 新实现已同步可见，18 项全过。失败是 C 对参考 handler 负 historyLength 的拒绝假设，实际参考按零处理，已保留并修正参考断言；不是生产通过证据。
- 参考断言修正后 `C-F4-reference.spec.ts` 2/2 过；`C-F4-content/reference` 定向 strict tsc 退出0。使用 Node22、外部 tsx loader，未写原安装/shared dist。
- `C-F4-sdk.spec.ts` 首轮 7 项 4过3失败：真实 SDK→冻结参考 server 的 send/get/history/stream/followup 过，lastChunk/EOF unknown、historyLength坏值不发HTTP过；status首事件、Task后Message、subscribe错task三项实际被接受。已直接交 E 修复，原失败保留，待受影响复验。
- E 修复 stream pattern/requested task 后，仅重跑上述3个失败case，3/3通过(exit0)；SDK专项定向 strict tsc退出0。随后补新增plain-object/cycle校验断言，避免以旧绿覆盖新改。
- 新增 SDK JSON 反例 1/1 过；实际 SDK→参考 server 场景补 subscribe/cancel/send响应丢失后显式query，1/1过，执行计数证无重发。数据包含JSON与raw二进制，未调用provider。
- `C-F4-durable-content.spec.ts` 1/1过，原storage/commit/reader完整Part(含null)、append/replace/兄弟artifact、status.message/history身份去重、0/1/absent和坏limit、错project/重复terminal/terminal后拒绝、dispose后新storage冷热一致及只读bytes不变。该文件定向 strict tsc退出0。
- 进一步实读同冻结spec原文，stream guidance允许可选末Task快照及interrupted close；C合同已记录与3.1.2/参考bus差异。新增三状态末Task正例首轮0/3，被SDK过严pattern拒绝；已直接交E修。未将之前局部绿当完整stream门禁通过。
- E修后仅末Task三状态正例与Task后Message反例，4/4过(exit0)。已提醒E末快照不能扩大成任意中途重复Task；后续以实际入口最终门禁收束。
- `C-F4-server.spec.ts` 1/1过(exit0)：真实E HTTP server+A原commit/storage/facts+确定性Gateway port，official reference client send完整Part/stream、public SDK null/限history、同context多task隔离、错project/未鉴权拒，停止server与storage后重启冷query同warm且不submit。这里Gateway是确定性port，不冒完整CLI/真实provider。server专项定向strict退出0。
- ProtoJSON官方bytes mapping要求接受standard/URL-safe及可省padding；当前mapper/SDK canonical-only正例首轮0/2，已交E校正并保留失败。没有把严格regex当完整标准支持。
- E修raw后只跑两新增正例+3坏raw反例，5/5过(exit0)；mapper/SDK C文件定向strict0。末Task同state after terminal/interrupted status新增覆盖三状态3/3过。
- 原Host adapter四类Part/commit admission/historyLength专项1/1过，strict0；与public SDK入口分开。测试peer按query1返回1条，未声称Host会裁剪违规peer回复。Host流式仍未支持，完整stream由本轮public SDK/server提供。
- E调整server deferred-start/等待/释放后，C仅重跑受影响的真实HTTP server互通，1/1过(exit0)。未重复其他旧绿。最终pack预计目录`/tmp/pilotdeck-F234-e109-E`，尚未把目录创建当已安装通过。
- 已实查E两tarballs和consumer/.bin符号链接，读installed driver；首轮安装工件`evidence/E-F234-installed-first-failure.json`记录ACP exit0但stdout空、无requests/protocols，不能算正常退出通过。E修正symlink主入口后重建重装中。C已交installed完整Part/包外types与deny状态区分建议。
- 第二installed工件init协议已通且loadSession true，但session/new被PROJECT_NOT_FOUND拒、exit1、requests/protocols空；已直接交E核原项目注册入口/fixture，不把init通过冒冷load与prompt通过。
- 已读安装成功工件`/tmp/pilotdeck-F234-e109-E/evidence/E-F234-installed.json`与driver：4个真实bin子进程均exit0，两ACP stdout为纯JSONRPC；官方ACP2 client完成new→prompt→退出→新进程load(零model调用)→继续且含旧/新输入→missing拒→cancel→EOF。installed public SDK→installed A2A server含text/data:null/raw URL-safe无padding/url、流3事件、重启冷history同warm且无新model请求。9个HTTP全localhost确定性，不记真实provider新增。仍待安装后官方A2A全方法/ACP deny与独立consumer types。
- C独立包外consumer types实跑exit0：consumer/C-F3-types.mts直接import installed `@pilotdeck/sdk/a2a`，覆盖完整Part及send/get/cancel/followup/stream/subscribe/error类型；Node22+外部tsc `--noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck C-F3-types.mts`。未通过workspace路径绕公开exports。
- E扩installed ACP deny/official A2A全方法时又捕获subscribe/cancel-WORKING/权限followup早返回反例，失败分别保`E-F234-installed-subscribe-failure.json`、`E-F234-installed-cancel-working-failure.json`，原综合成功不覆盖新增失败；E正修原等待/取消边界并重包，C等待最终工件。
- E增RPC data.execution=result_unknown后C最小新增`explicit unresolved cancellation`1/1过，strict0；SDK保unknown/attempted/rpcCode/rpcData且1次发送。取消未确认不能以WORKING冒完成。包外types旧接口向后兼容可复用，最终包待E重建。
- v5最终installed工件已有限复核：root `hhJKGM`，4bin均exit0，20行ACP stdout均JSONRPC；ACP new/跨进程load零model/continue含旧新输入/deny无file/cancel/EOF通过。installed SDK四Part+流+冷query，官方A2A五方法、同context不同task、provider hold barrier后cancel与subscribe末取消、permission followup completed、scope/unauth拒均有driver断言与工件。21个model HTTP全部localhost，真实provider累计仍原15POST，不记为新增live。
- v5重装后C独立consumer types再次noEmit exit0（最终包小增量所需）；C自有unknown新增1/1及strict0，未重跑旧完整组。所需有限内容/协议复核完成，E最后取消unknown原事实回归与矩阵归并由E负责。

## 命令与未完成门禁

cwd固定本worktree；执行前缀 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`。测试用外部loader `node --import /tmp/pilotdeck-M1-a6f2fbcd8/source/node_modules/tsx/dist/loader.mjs --test <C文件>`，仅借依赖不借旧源；参考测试加 `E_OFFICIAL_TOOLS_ROOT=/tmp/pilotdeck-gap-acceptance-20261021-E/tools`。strict用该外部typescript/bin/tsc，`--noEmit --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck --types node <C文件>`。未改shared dist/node_modules/lock。

本组交付：冻结合同、独立完整Part/metadata/usage与history/stream/server/Host测试、失败反例和与原writer修复交接、v5真实安装工件有限复核及包外consumer types均已完成。C不代替协调签整体P0-31，也不冒真实provider/部署验证。原Host已扩Part/history，流式由public SDK/server提供；协议扩展/媒体生成解码不在能力声明。E最后回归/acceptance归并与整体联合结论由相应owner完成。
