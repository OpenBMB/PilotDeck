# C 组 M1 推进

2026-10-21。本轮依据 README 的 M1 授权，真实get_goal=null后创建无预算有界goal。HEAD `a6f2fbcd8f807c6678b41c55d7ba8c45e1298db9`，原 pnpm-lock dirty 保留。仅新增本文和 `tests/gap-acceptance/C-M1-batch-admission{,.spec}.ts`、`C-M1-live-runner{,.spec}.ts`；既有 E SDK driver 仍 E 唯一 writer。额度答复前零 live、零余额/count/账单/服务探测，不重复旧 green。

## 实际准备工作

原 M1 门禁 P0-16/17/18/19、C coverage L28/L90/L129/L156、A96/190、B218 的本地限定子义复用 S-C/S-E，官方服务子义不以 fixture 关闭。公开 SDK 按原合同允许裁剪 accounting，只需原 source/identity/completeness/reasons/unknown，不复活五层完整record同构门禁。

发现准确 driver 接缝并直接交 E：

1. 当前 ProviderSource 没 protocol，内部固定 openai；历史候选 provider2/claude-sonnet-5 是 anthropic wire profile，不能直接套该 driver 认证。E 原 writer 负责显式 protocol/fixture 验证，不据模型名字改走路由。
2. 原 driver 每次 run 重置 send/input/output admission。三场景如复用同一次授权，必须共享批次 cap，不能各拿4次。C 新增 `createM1BatchAdmission` 只作测试 driver 的一包准入，不是生产账本或F1树预算；text1/tool2/cancel1、最多4，total input上界/输出预留跨run累计，未知效果不退款，stop后不自动重启。E需在原fetch前接同一对象，不能为每场重建。单测只验证此合同，不代表live。
3. live provider应固定45s/request、request/stream/router零retry、title禁用。旧driver未指定provider timeout，已交E补入，不称当前入口已可直接live。

## 精确最小包建议与所缺输入

建议一次授权仅明确选定一个 provider/model/profile：短文本1 send，read_file自然流程最多2 send，收到内容后的取消1 send；共**最多4 send**，各45s，retry0。建议每send输出256、全包输出预留1024；正常文本可收紧128。工具不成功也算实际发送，不为凑结果重试。任何失败/unknown即停止后续场景，保留已可能收费发送。

输入上限须由用户批准实际总额，并由服务认可/可证明的 exact encoded body conservative bound 在fetch前累计；不把字符数/UTF8 bytes随意冒token上界，不自动调用官方count。当前没有经认证的该服务 tokenizer/bound callback，不能声称硬input cap可执行。若服务只提供费用余额，须明确与本批token/请求上限如何约束；max_tokens不是总费用硬限。

用户额度答复需要确定：选定service身份/version或deployment、provider/model/profile；当前可用请求/token或费用额度及观察时间/来源；本包最多4实际发送、总输入上限、总输出预留1024、每send256、零retry、45s；允许的非收费输入计数口径。额度回复正在协调等待，不重复向用户索取已有key，不打印endpoint/key。配置存在不是可用或余额证明。

官方count成功/失败/取消、actual bill和多官方provider/Google wire是额外原行，不含4 send；没有能力/授权仍外部缺证。三场景单route通过也不自动关闭所有官方服务要求。

## 可核用量来源

现有历史真实候选为provider2/claude-sonnet-5，Anthropic profile（仅历史，不保证当前可用/官方服务身份）。阶段1原JSON正常input20/output2/total22，取消前input29/output1/total30；nativeCost均缺失，built_in_estimate分别0.00009/0.000102 USD，不能冒实际账单。现有解析/记账入口保留provider usage、cache来源、partial/unknown；下一次真实同链沿原onTransportAccounting、audit、native settlement、trace、独立stats/cold及SDK公开DTO逐层取证，不另建账。

当前只读配置复核：provider2 protocol=anthropic，claude-sonnet-5模型配置存在，endpoint/key仅输出存在布尔值true；quota/credit/balance/remaining/allowance字段为空。使用yaml解析只读文件，未发请求，也未显示任何配置值。

代码可核来源：`src/model/response/normalizeUsage.ts` 的 normalizeAnthropicUsage 读取 input_tokens/output_tokens/cache_read_input_tokens/cache_creation_input_tokens，total为已知字段之和，不产生nativeCost。故该profile即使正常返回usage也不能默认认证服务费用。`src/router/usage/cost.ts` 仅在原usage.nativeCost有限且非负时标provider_reported，否则由原pricing来源标估价；actual bill不在此链。对OpenAI兼容profile，raw estimated_cost也进入nativeCost，后续不能把“provider_reported”名称升级为账单实付认证。此为源码界限，不新增调用或改原政策。

## 新基线最小动态验证

E交付新冻结根 `/tmp/pilotdeck-M1-a6f2fbcd8/source`（git archive a6f2fbcd8、Node22/pnpm10.32.1 frozen install exit0）；证据根同级evidence。C只同步上述四个C-M1新文件；原C-provider-contract为commit已有，E driver M1接缝由E同步并维护。没有复制manifest/lock/node_modules/dist/lib，没有C生产改动。运行版本为a6f2fbcd8加列明新overlay，不称commit零修改。

命令公共前缀 `env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`，cwd新冻结source：

| 检查 | 命令后半 | 实际结果/工件 |
| --- | --- | --- |
| 批次合同 | `node --import tsx --test --test-timeout=60000 tests/gap-acceptance/C-M1-batch-admission.spec.ts` | 3/3 PASS，exit0 `e365c9`；`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/C-M1-batch.log`，672.780583ms |
| 合同strict | `node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node tests/gap-acceptance/C-M1-batch-admission.spec.ts` | exit0；C-M1-batch-strict.log无诊断，session52594/024765已收退出 |
| 显式runner装配 | 同动态命令仅 `tests/gap-acceptance/C-M1-live-runner.spec.ts` | 3/3 PASS，exit0 `b723a2`；C-M1-runner.log，288.570375ms |
| runner strict | 同strict命令仅 `tests/gap-acceptance/C-M1-live-runner.spec.ts` | exit0；C-M1-runner-strict.log无诊断，session84405/f72b36已收退出 |

`C-M1-live-runner.ts` export runAuthorizedM1(source)，无顶层发送、不读默认配置/环境、不自动运行。先核显式授权、provider/model/protocol、body bound，再装载原E driver；顺序text1/tool2/cancel1共享唯一batch、45s；任何异常原对象传播并stop。runner单测注入替身driver，只核装配、跨run共享、不足授权零driver调用、unknown停止及保留预留；没有服务发送，也不冒Anthropic全链验证。正式live仍须C用获批准的source参数显式调用该函数，当前没有填入真实source或生成可发请求命令。

E已接收共享合同并在原driver接显式protocol（live必需）、timeout及原fetch前batch admit/失败stop，准备新Anthropic fixture验证；准确新增工件交付后再作窄复签，不重跑旧三绿。

### E 新接缝限定复签

E已直接交付并由C实读：`E-M1-provider-protocol.spec.ts` 的新Anthropic synthetic authorization包 **2/2、exit0**（E原writer交付），原日志 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-anthropic-1.log` 2pass/0fail，5373.282542ms；`E-M1-protocol-strict-1.log` 无诊断、exit0据E交付。此测试 mode=live 只为经过准入分支，fetch仍内存Response，**零网络/零真实服务**。new fixture只验原缺失的Anthropic wire/全包cap与缺授权拒绝，不重跑旧OpenAI三绿。

最新三JSON在M1独立evidence根而非旧S4目录：text1/tool2/cancel1，均protocol=anthropic，stats/cold同值且共享账不含本root。共享batch累计requests依次1/3/4、输出预留256/768/1024；第5send在fetch前拒绝，extraFetches=0且batch stopped。取消是预期已知abort时不自动停止；异常/unknown由原driver/runner stop，不退款。本次输入计数14743/44631/59379只是该synthetic fixture的JSON.length回调值，**不是实际token数或真实服务认可上界**，不得拿这些数认证live token预算。

E另补selected key/url工件字符串脱敏、临时配置0600及finally删除；`E-M1-redact.log`实读1/1通过，1177.092166ms，实际exit0由E session39173已收取。E最终两入口 strict `E-M1-final-strict.log` 无诊断、exit0（session45295已收）。协议2/2实际exit0由E session73456已收取。精确E依赖overlay仅 `tests/gap-acceptance/E-sdk-provider-driver.ts` 与 `E-M1-provider-protocol.spec.ts`，已同步新a6f根；C四文件overlay如前。C未处理真实key，没有创建任何可发送真实配置。该项不扩大生产要求，只沿本轮原先不得输出凭据的约束完成live准备。

## 当前关闭与真正剩余

| 门禁 | 当前结论 | 真正剩余 |
| --- | --- | --- |
| driver三场景总cap不重置、失败不退款/停止 | 新合同/显式runner及E原fetch新接线验证通过 | 真实调用需已批准source与当前额度，不扩大生产账本 |
| 现候选Anthropic profile准备 | 显式protocol、timeout、共享准入及Anthropic fixture通过 | 服务identity/version/当前额度待用户，不猜可用；synthetic input bound不当真实token证明 |
| M1 usage/trace/native/stats/cold/SDK现合同本地边界 | 复用S-C/S-E隔离最终通过，不重跑 | 固定真实同链包尚未发送，仍外部缺证 |
| 官方count/实际费用/多官方provider与真实SDK释放 | 不以本轮driver合同关闭 | 原C28/C90/C156、B218对应服务/能力/额度；Anthropic parser无nativeCost，账单须独立来源 |
| 当前实际阻断 | 零live | 一次明确输入：选定route/service版本＋可见剩余额度及观察证据＋最多4send/输入总上限/输出1024每send256/45s/retry0批准＋服务认可的exact-body输入上界口径。已交协调等待，不另问key/不收费探测 |

本组可执行准备与原writer交接已完成，不因额度未知保active空等；收到明确授权才另执行固定真实包。当前不称M1通过、不扩F/阶段3–5、不提交推送部署。所有本组测试/strict实际进程已退出，新文件scoped whitespace检查无诊断（no-index exit1仅为新增diff），原dirty lock保留，C生产修改0。最终工具goal结果在交付时追加。

真实 `update_goal(status=complete)` 返回 complete：thread `01a1450c-8473-7373-816d-060e675ec0f8`，createdAt `1792564139`、updatedAt `1792564618`，tokensUsed `47563`、timeUsedSeconds `479`（7分59秒），无预算。本次完成仅指可执行准备闭环，外部live原门禁保持缺证；后续收到明确输入再沿同一driver执行，不复活旧目标或自动调用。

## 100元授权后的真实来源与费用准入

本节覆盖此前“额度/路径未知”的当前阻断措辞，保留其历史。用户已明确100元人民币累计上限、账户足够，并确认.env在桌面。真实get_goal=null后创建本次无预算有界goal：C只负责source/成本准入和结果审核，E唯一生成请求owner。**当前余额已解阻，不查询余额，不再要求用户token公式。**

### 唯一来源已确定

指定worktree和主checkout根.env实际均不存在；限定同repo查找后，主checkout `docs/validation/lantay-sdk-real-model-20261007/README.md:9-10,56-60` 明确桌面.env及PILOTDECK_MODEL_API_KEY、LLMCenter/qwen3.6-flash-distill OpenAI用途。`/Users/a1/Desktop/.env`存在，用户又直接确认“桌面”。仅以Node util.parseEnv只读提取选定变量；三个模型key变量相等，选用PILOTDECK_MODEL_API_KEY。与当前provider1的key和文档endpoint一致只作布尔核，不把旧YAML当替代账户，不用provider2。未复制.env、凭据或完整配置到源码/工件。

同一账户的只读 `/v1/models` 元数据HTTP200，分页2唯一匹配modelName=qwen3.6-flash-distill、id=QWEN_oouf9s、START、OPENAI_HTTP。没有价格字段；START只说明目录状态，不证明请求成功/价格/工具质量。脱敏快照保留于 `tests/gap-acceptance/C-M1-service-metadata.json`，是本次工具读取结果的人工结构化摘录，不冒服务原始账单。

### 唯一费用阻断与计算口径

本地选定provider/model没有pricing配置。公开前端暴露pricing字段和读接口，但 `/llm/api/pricing/model/QWEN_oouf9s` 未登录与同一API-key读取均HTTP401/code401/data=null，model detail也401。公共model/list曾返回业务500；未用它认证服务不可用。未绕管理登录、未换账户、未读余额/账单、未调用count或生成。协调已一次询问该route单价/倍率、价格表引用或免费确认；C停止价格探针。

现源码built-in qwen估价为input $0.50/M、output $1.50/M，仅本地 fallback估价，不是LLMCenter价格，不当发前可证上限。即使取总输入工程预留1000000、总输出1024，此价为USD0.501536，按人为压力换算10 CNY/USD为CNY5.01536；**两者均非服务/汇率承诺，不能据此证明100元以内**。未知倍率/固定费/隐藏推理收费没有上界，不能把价格缺失写0或拿别平台Qwen价替代。

唯一可核准入公式（报价直接用CNY，避免冒实时汇率）：

`reservationCNY = totalInputUpper * inputCnyPerMillionUpper / 1e6 + 1024 * outputCnyPerMillionUpper / 1e6 + 4 * fixedCnyPerRequestUpper <= 100`。

输入upper需覆盖实际编码内容、roles/tools/schema模板、服务额外/隐藏/计费token。UTF-8字节数可作byte-level BPE可见内容的工程保守参照，但本服务未声明额外模板和隐藏计费口径；JSON字节或字符数单独不能证明token/费用上界。不再要求用户技术公式，当前只缺该route费率/倍率或免费依据，再由C/E自主落计算/体量方案。

### 已实现而未触发的显式factory

新增 `tests/gap-acceptance/C-M1-desktop-source.ts`：createDesktopM1Source(ServicePriceEvidence) 固定只读桌面.env选定变量，固定已确认LLMCenter/qwen3.6-flash-distill/openai文档路由，无默认账户fallback、无顶层请求。先验证服务费率依据、CNY上界/输入upper回调和整包<=100，再读key并返回原runner source。remainingRequests=4明确是用户批准的包发送cap，不冒查询到的余额。当前未填入假价格/免费确认，未生成可实际运行source命令。

新增 `C-M1-desktop-source.spec.ts` 只测缺报价、错误币种/时间、NaN、输入0、超100和无bound在读取桌面凭据前拒绝；没有正例读取真实.env或模型发送。同步新a6冻结root仅这两个新C文件（原本轮四C文件保留），旧manifest/lock/安装/shared dist未动。命令仍Node22清除NODE_OPTIONS，cwd `/tmp/pilotdeck-M1-a6f2fbcd8/source`：

- `node --import tsx --test --test-timeout=60000 tests/gap-acceptance/C-M1-desktop-source.spec.ts` **1/1 PASS、exit0**（ffd6f0），原log `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/C-M1-desktop-source.log`。
- 同前strict后半仅该spec，**exit0**，C-M1-desktop-source-strict.log无诊断，session76389退出已收。

C已将准确source factory/API、唯一费率阻断交E/协调；E正在补原driver失败artifact保留已发生send/attempt/terminal/admission、原异常不覆盖，避免失败漏账，仍E唯一writer。**本次真实生成0次、实际账单unknown**，不是费用0。官方count/账单、多provider和平台仍各归原门禁，不由本包声明M1通过。当前可执行准备已尽，待route报价/免费确认后续再沿E唯一owner固定最多4send/256/45s/retry0，不再保持active研究或重复green。

E最终直接确认已只读核factory的唯一来源/no fallback/费用公式，不调用、不读key、不发送；原driver失败工件新反例1/1及strict均exit0、scoped diff0由E交付，准确原件见E.md。本C不重跑或代签其余SDK/兼容包。真实update_goal complete返回thread `01a1450c-8473-7373-816d-060e675ec0f8`、createdAt `1792565296`、updatedAt `1792565886`、tokensUsed `271646`、timeUsedSeconds `589`（9分49秒），无预算。此为本次可交付准备完成，不表示live/G3/M1通过；新源码/JSON/本文scoped whitespace无诊断，原dirty保留，无C子进程遗留。

## 用户接受未知费率后执行

最新README裁决与用户原话“你就用吧，大大方方的用”覆盖前述缺报价禁止发送的当前门禁，不改写历史。实查get_goal=null，新建无预算有界goal；C不生成，E唯一发送。原100元作为预算意图，服务费率未知是用户明确接受的不确定性，不能证明实际费用必在上限内，不把unknown写0。

原 `C-M1-desktop-source.ts` 增加显式 AcceptedUnknownFee 分支；可信报价分支保持原验证和计算。准确调用：

```ts
const source = createDesktopM1Source({
  mode: "user-accepted-unknown-fee",
  userDecision: "你就用吧，大大方方的用",
  budgetIntentCny: 100,
});
await runAuthorizedM1(source);
```

仍只读桌面唯一key、固定LLMCenter/Qwen OpenAI route，无fallback。新模式实际encoded body最多65536 UTF8 bytes/次、全包262144 bytes，沿现admission数值字段复用工程量，**不是服务认可token upper或费用hard cap**。shared发送4、输出预留1024/每send256、45s、retry0、失败stop不变。只累计服务明确标CNY/RMB的报告费，达到100停止；无币种nativeCost不得猜USD/CNY或冒实付。已将此准入与精确调用直接交E，不再索价/余额或加生成探针。

新增 `C-M1-risk-admission.spec.ts` 只验证显式裁决、100意图、UTF8工程cap和超长拒绝，不读取key/发送。新a6冻结root同步该spec与修改source（另有E原driver精确overlay）；`node --import tsx --test --test-timeout=60000 tests/gap-acceptance/C-M1-risk-admission.spec.ts` 实际1/1、exit0（d2302c），`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/C-M1-risk-admission.log`；同前strict参数仅该入口，exit0（session43092/445ea9），C-M1-risk-strict.log无诊断。旧green未重跑，C生产0改动。

### 唯一真实包与C只读审核

E唯一实际执行已退出，session12045的exit0由E原执行owner交付；C没有启动或重启生成。原三工件与修正后summary位于 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-live-cYSYrV/`，原执行日志为同级 `E-M1-live-execution.log`。执行区间2026-10-21 07:14:44.168Z至07:14:52.260Z，共8.092秒。实际LLMCenter/qwen3.6-flash-distill/openai固定包4send已用满，无重试、无第五次补取消。

| 场景/attempt | 实际结果 | provider报告input/output/total |
| --- | --- | --- |
| text / `208b82db-9e10-4850-9934-425f412ca7e6` | run completed，1send | 3926 / 27 / 3953 |
| tool首发 / `883c227d-b137-4308-a05a-fcb74cfd037c` | 自然read_file，整场景2send、reads=1、tool.completed=1 | 3933 / 49 / 3982 |
| tool回传 / `9e873270-39f1-4324-ac65-fd4e4abd7d4f` | run completed | 4005 / 65 / 4070 |
| cancel / `a5ab19d3-8875-4d3c-b23a-c3fcb8ddf7a5` | SDK run aborted；provider attempt completed、responseComplete=true | 3928 / 36 / 3964 |

C对三原JSON作一次只读结构化assert，实际exit0（00af54）：4个attempt均在rawSends/terminal/原onTransportAccounting事实/trace providerLogs与records/native settlement/stats/durable/SDK entity ID中对应；invocation ID、provider usage一致，stats与冷读durable逐条深等。每次原body输出配置256，shared准入累计requests为1/3/4、工程UTF8 bytes为14943/45254/60202、输出预留256/768/1024。实际provider用量合计input15792/output177/total15969；工程bytes不能改称服务token计费上界。三个隔离root的两份临时配置均已删除，共享stats未含本root。

取消边界必须保留：SDK abort赢得run终态，但本次provider已自然完整结束并报告完整usage，**未证明in-flight provider流中断或资源取消释放**。4send cap已耗尽，不再发送补证。原rawSends是发送前快照，不能用其responseComplete=false冒取消成功；终态terminal与transport事实均为完整返回。

原host trace均为incomplete，text/tool各24条原因、cancel23条，包含snapshot/mapping缺失；同ID可追踪不等于完整重建认证。SDK查询为durable、sourceId=model.attempt，返回既有entityChange/脱敏correlation、owner=router.stats；completeness=incomplete，保留model_stats_not_invocation_history、model_stats_operation_mapping_unavailable、model_stats_trace_mapping_unavailable三原因。SDK accounting数组为null（原undefined经JSON序列化），不声称SDK提供完整账本或与host同构。

四attempt均usageSource=provider、无nativeCost。stats/native仅built_in_estimate，合计USD0.0081615，是原内置估价，**不是服务报价或实际扣费**。summary已由E窄修：reportedNativeCost.amount=null、reportedAttempts=0、currency=unknown、actualBillVerified=false；初始0只代表累加器未获报告，原execution.log保留而不当零账单。用户100元预算意图与未知费率风险接受保持，不能认证实际费用上限。

本次关闭C的显式准入、唯一发送交接与真实原事实审核。真实文本/自然工具链及上述用量持久链获得证据；真实provider中途取消、官方count/账单、多官方provider及其余平台门禁仍未关闭，不声明整体M1通过。未重跑旧green，未提交、推送或部署，原dirty保留。

C结果已直接交E与协调组；scoped文档whitespace检查无诊断（no-index exit1为新增diff）。真实update_goal返回complete：thread `01a1450c-8473-7373-816d-060e675ec0f8`，createdAt `1792566759`、updatedAt `1792567124`，tokensUsed `282481`、timeUsedSeconds `364`（6分04秒），无预算。此完成状态仅指本组本次有界交付。

## 继续推进：原P子义与账户能力纠偏

最新README“用户要求继续”覆盖前文“4send耗尽不再补证”的当前措辞：4send只是首包限制，用户原100元累计预算及未知费率接受仍有效。get_goal实查null后创建本次有界无预算目标。E继续唯一live owner，新增取消最多2send；C不另发生成/count，不重跑green。继续使用execution-discipline的限定检查规则。

### 按原标准关闭准确子义

| 原来源 / matrix行 | 本次准确处置 | 余项和归属 |
| --- | --- | --- |
| A96 / 02、A审190 / 11、C129 / X05；P0-17 | 已选真实route逐attempt provider usage→native settlement→run聚合→stats/cold一致，关闭该真实来源链。text聚合3926/27/3953，tool聚合7938/114/8052，首包cancel聚合3928/36/3964，各等本场景attempt之和。原五fixture known0/.25/.5 nativeCost投影及fallback/unknown继续复用，不重复跑 | 多官方provider泛化不由单route关闭；中途取消的partial/unknown由E定向包补，首包只关闭abort后已知完整usage不丢失 |
| P0-17 / A审190 费用来源 | 逐attempt provider/estimated/unknown来源、未发不造消耗、一次结算及冷热一致是原完成条件（phase-0:168–176）；四真实attempt无nativeCost而明确built_in_estimate，来源分离已满足 | **没有在该原条款找到独立“必须取得实际扣费账单”条件**。actual bill仍unknown是结论边界，不再另造本轮M1外部输入；不将估价升级为实付或100元保证 |
| C28 / 22 | 原文确有“官方count成功/失败/取消补证”，不能消掉；baseline绑定actual attempt及estimated/provider区分已由阶段1限定修复关闭 | 真实count能力分支见下节。首包usage不是发前官方count，不能替此子义 |
| C90 / 28 | 原文是“count缺失来源明确、缺必需预算能力拒绝、失败清理”；原本地拒绝/rollback和来源处理已交，关闭这些子义 | 剩余只挂确实支持远端count的profile能力认证，不把所有OpenAI兼容Chat都标缺count实现 |
| C60 / 25 | 该原行为验收证据范围汇总；本次真实文本/工具、usage及资源清理已按准确profile登记；部署属P0-31，不加本轮新门 | 适用官方profile及真实流取消/释放仍沿C156/B218/P0-16明细，不重造全集 |
| B218 / 20、C156 / 29 | 原文明确官方OpenAI/Anthropic/Google服务与真实Google SDK关闭；同账户代理真实行为可补协议证据 | **官方服务要求确实存在，不能因代理目录有同名模型自行豁免**。缺官方identity/version及相应授权环境，不伪装直连、不换账户；C不以新增兼容请求保证关闭该官方子义 |

本次额外只读原JSON提取result.usage与native settlement（0208b6，exit0），证明上述聚合数字；不是再次模型运行。原SDK entityChange/accounting裁剪合同不变，trace incomplete/reasons保留，不重新引入完整SDK账本同构门禁。

### 同一账户现有能力和执行入口

C仅GET同桌面key的 `/v1/models` 四页，均HTTP200，100/100/100/29条、329唯一ID（a9f191，exit0）。目录协议成员数Chat271、Anthropic122、Gemini40、Responses122，成员数重叠；Qwen仍仅OPENAI_HTTP。人工脱敏摘录 `tests/gap-acceptance/C-M1-capability-audit.json` 保存准确候选。START和目录可见不等请求成功、账户授权到每模型、工具/usage/关闭能力或官方身份。

生产 `TokenAccountingRuntime.countWithProvider`（:209–229）只有Anthropic与严格官方OpenAI Responses远端count分支：Anthropic沿原request builder调用 `v1/messages/count_tokens`（:230–247）；Responses须protocol=openai-responses且origin规范值为api.openai.com（:411–417），才调用 `v1/responses/input_tokens`。**已选LLMCenter OpenAI Chat不调用远端count**，默认local或匹配usage calibration、exact=false（:76–121）。Google在此runtime没有远端count分支。前一交接曾口误Google支持count，已直接向E更正。既有 `tests/context/token-accounting-runtime.spec.ts` 明确Chat不走Responses、兼容route校准与失败fallback；仅阅读，不复跑。

同账户现有可执行候选（由E按已授权范围选定，不自动fallback）：

- Anthropic：目录 `CLAUDE_5x3ex6` / claude-sonnet-5，ANTHROPIC `/v1/messages`。原 `runProviderDriver` 显式protocol=anthropic及原adapter已具备；count可沿原 `TokenAccountingRuntime({modelConfig, fetch, cacheSize:0}).countRequestInput(request,{signal})`，同账户base为LLMCenter origin、同桌面key、选定原model，不造fake官方origin。服务是否实现count仍unknown，C没有POST探针；如执行需保留实际成功/失败/abort及fallback来源，count调用另记累计而非混为generation零成本。
- Gemini：目录 `GEMINI_g5uc5u` / gemini-2.5-flash-lite，GEMINI native `/v1beta/models/{model}:generateContent`。原 `createGoogleClient` / `resolveGoogleEndpoint` 接真实 `@google/genai`（:19–60），同账户base/v1beta可形成原Google wire；当前E driver仅openai/anthropic准入，不能只改标签声称已可跑Google。若补此格须E/C按原writer先扩准确driver接线，不能假fetch探针替真实SDK生命周期。
- Responses：目录 `GPT_igb8wv` / gpt-4o-mini，`/v1/responses`可用作同账户协议候选；原openai-responses adapter存在，但不能绕过count的official-origin guard。目录不足以证明服务count可用。

目录没有count/tokenizer/price/billing能力字段。公共 `/openapi.json` 返回HTML，不能当OpenAPI；当前前端build b20261020090450的已读model API chunk只有目录/详情/协议/定价管理路径，无count声明。**不能据“目录没列”判服务不支持count**；应准确记“生产已选profile无该能力，其他候选服务支持未知”。现key只证明推理/目录访问，既有管理pricing401不再重复调用或绕登录；不为无原必需账单门槛索管理权限。所有C网络均只读metadata/公共静态资源，生成0、count0。

### 新增一次真实取消已闭本route传输释放

E沿原driver先补首内容触发abort与原iterator finally return的零网络fixture，再实际新增1send（第2次未使用）；session4652实际exit0由E交付。新独立目录 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-live-cancel-mxQMHt/` 保存原cancel JSON及summary。C仅一次有限只读结构化核对，实际exit0（ffd5f4）；未生成、重启或重跑E测试。

原attempt `77e84a40-b605-440f-a2a8-4cd2abbc559e`：首内容true→原signal aborted=true，原Response reader cancel调用1/settled1/release1，真实undici socket observed=true/closed=true；SDK run aborted，attempt cancelled，terminal outcome=aborted、responseComplete=false。usage={}且usageSource=unknown，costSource=unknown；原native结算unknownUsageCount=1/unknownCostCount=1，knownCostUsd=0仅已知费用小计，**不是本请求费用0**。原attempt ID在发送/terminal/trace providerLogs与records/native settlement/stats/cold/SDK entity中对应，stats与冷读深等；两临时配置已删、共享stats无本root。trace仍incomplete/reasons23，SDK仍durable/incomplete/三原因与accounting=null。

本次关闭已选真实route的in-flight客户端传输取消、reader实际释放、可见socket退出及取消unknown事实持久保留。首包“模型已自然结束”的取消缺证由本新工件补齐；**服务端计算停止仍不可观测，不当已验，也不额外创造无限追证任务**。累计实际发送5（首4+新1），已知报告仍15792/177/15969加1个unknown attempt，不能把未知用量加0。累计工程输入75150 bytes、输出预留1280，仅为两包工程配额，不是计费量；实际账单unknown。原100元累计预算意图不变，不自动第6send。

已直接交E矩阵准确差分：02/A96与11/A审190关闭本route逐attempt/聚合/冷热与原费用来源子义；28/C90关闭原缺失来源/拒绝/rollback，官方count只归22/C28；20/B218与29/C156仅保真实官方多profile身份/版本/Google SDK适用外部认证，不重复挂已闭Qwen传输释放。各汇总行仅删除已经覆盖的本route P子义，其他L/N/K或原明确各provider子义保留，最终状态由E原矩阵writer据原来源合并。

真正剩余分为两类：**可在同账户继续执行**的是选定Anthropic候选后沿原count runtime做首1次短输入count，实际不支持/权限失败即保存fallback来源停止，不盲试；成功才定向规划失败/取消，C不另发且不将它塞入E本次最多2取消包。**确切外部**是C156/B218原文要求的官方服务身份/版本及真实Google SDK服务环境：当前只有LLMCenter代理，目录不构成官方认证。actual bill不再列独立M1门；count服务是否支持目前unknown，不能提前说“需用户”或“不支持”。同账户Anthropic/Google/Responses候选及准确原入口已交E/协调，无新账户、价格证明或重复审批要求。

### 同账户count已实际执行并停止

上述可执行count项已由E沿原runtime完成，不再挂“待执行”：session37081实际exit0、strict0据E原owner交付，工件 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-live-count-6BVGnj/count.json`，执行日志同级 `E-M1-count-execution.log`。北京时间2026-10-21 15:32:40，418ms；只1次POST `/v1/messages/count_tokens`，同桌面key/同LLMCenter origin、Anthropic model=claude-sonnet-5、cache0/45s/retry0/原signal。服务实际HTTP404，响应内部路径 `/llm/v1/messages/count_tokens`；原runtime结果tokens=9/source=local/exact=false，estimatorError明确HTTP404。C一次有限只读assert实际exit0（02339e），没有POST或模型请求。

精确身份限制：catalogRecord=CLAUDE_5x3ex6是目录候选引用，实际wire只发送modelName=claude-sonnet-5，**没有传该record ID锁定上游channel**。因此本结果只证明该账户该origin该modelName的原count路径当次404，不推广为六个同名目录channel或服务全部协议均不支持，也不冒官方Anthropic端点认证。没有换路径、模型、账户、追加取消或第2count探测。

当前累计5次generation实际发送+1次count POST；count本地估算9不是provider count，不加作生成usage。首4已知provider用量15792/177/15969，加1个unknown取消attempt及该count未知计费，实际账单仍unknown，不当0。先前“服务支持未知”由本次404缩窄为“已执行原路径返回Not Found、fallback正确保留”；若未来服务维护者提供同账户正式count能力入口，再沿原接口补成功/失败/取消，不以盲试其他路由补齐原官方标准。

E原writer已合并matrix：02/A96、04/A121、11/A审190、28/C90闭合；22/C28列真实count404/fallback并只保官方count成功/失败/取消；20/B218、25/C60及29/C156保其他官方profile/真实Google SDK环境，不重复挂本route取消或实账门。C只读核该差分，无跨写矩阵；汇总行的其余L/N/K与明确provider适用子义仍按原表。scope内独立可执行C准备/审核已闭环，官方身份/版本与相应服务能力是确切余项，不能由更多代理调用替代。

续包已直接交E与协调。新增JSON解析exit0（f14757），两C新工件scoped whitespace无诊断（no-index exit1仅新增diff）；无C生成/count子进程。真实update_goal返回complete：createdAt `1792567431`、updatedAt `1792568080`，tokensUsed `107140`、timeUsedSeconds `648`（10分48秒），无预算。本状态仅指本组本次续包交付，不替全M1判定。

## 最新裁决：LLMCenter Claude与Google原协议测通

用户明确LLMCenter可用google api和claude api、测通即可，README最新节已覆盖前述官方直连身份及官方count成功/取消的本轮阻断口径。仍准确称LLMCenter代理协议，不能冒厂商直连；保留count404历史，不再探count。get_goal实查null后新建本次有界无预算goal。E唯一实际发送owner，每协议先1短文本/256输出/45s/retry0；同桌面账户，不遍历模型、不重跑Qwen，原5generation+1count及未知费率/100元累计预算意图继续计入。

原C-owned `C-M1-desktop-source.ts`最小新增 `desktopProtocolPlan`纯计划与 `createDesktopProtocolM1Source(protocol, decision, fetchImpl?)` 显式装配API：

```ts
const source = createDesktopProtocolM1Source("anthropic", {
  mode: "user-accepted-unknown-fee",
  userDecision: "你就用吧，大大方方的用",
  budgetIntentCny: 100,
});
// Google uses the same explicit decision with protocol "google".
```

Claude固定model=claude-sonnet-5、protocol=anthropic、同LLMCenter origin，原adapter `/v1/messages`。Google固定model=gemini-2.5-flash-lite、protocol=google、同origin/v1beta；原 `resolveGoogleEndpoint`→baseUrl origin/、apiVersion=v1beta，再经真实 `@google/genai` models.generateContentStream→`/v1beta/models/{model}:streamGenerateContent`，不转Chat协议。目录CLAUDE_5x3ex6/GEMINI_g5uc5u只是候选引用，wire modelName不锁定上游channel。各source授权准确同步model，maxRequests/remainingRequests1、maxInput65536工程UTF8 bytes、maxOutput256；累计两协议的账由E按原事实保留，不声称两个新batch使既有费用重置。

factory复用原桌面唯一key读取及显式risk decision，import/纯plan不读key、不发请求，无fallback，原报价与Qwen分支保持。纯plan动态assert实际exit0（9884e5，未调用source factory/未联网），source strict实际exit0（session50136/8c607e），scoped whitespace无诊断。没有新复制生产实现或重跑旧green。

已直接交E精确入口与最低断言：原stage/实际协议send/terminal、非空文本与completed、provider usage或unknown原来源、native/stats/cold/SDK ID及清理。Google原SDK不走native fetch注入，须经真实createGoogleClient wrapper调用点计send/admit、观测原iterator return/drain，不能rawSends0冒零调用。原Google stream移除SDK timeout改用idle watchdog，45s整调用须沿原signal/deadline明确执行。C不改E driver、不另发请求，待真实工件有限审核。

### 两原生协议首请求失败与实际原因

E两协议各首1实际执行均exit1并停止，无自动重发。Claude原目录 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-anthropic-live-uqpKJY/`，Google原目录 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-google-live-65yM9E/`，各含text-failure JSON和summary；同级各execution.log保留。C一次有限结构化assert exit0（e86dbf）：各rawSends1、原terminal与attempt ID一致、usageSource=unknown、batch stopped、各root两份临时配置删除。两次失败均计实际发送，不能当成功或费用0。

Claude attempt `c599aa26-c649-40f9-a057-49ab49ef489d` 原terminal HTTP429、outcome=provider_error、complete=false，原SSE rate_limit_error明确“当前项目全部项目 Key 合计每分钟请求数已达上限，请稍后再试”；模型claude-sonnet-5、max_tokens256。Google attempt `d6167fe4-5b52-4144-ab2d-428d867a095f` 原terminal incomplete/complete=false、rawBody空，SDK run result_unknown；C继续只读该root原cold transcript（d811ae，exit0），model_stream_event.event.error为status429/RESULT_UNKNOWN、原ApiError正文RESOURCE_EXHAUSTED且同一项目所有Key分钟上限。summary中completed断言失败是后续验收失败，不是服务根因。两者均为真实项目级限流证据，不认adapter配置坏或Google空响应成功。

Google由E原writer沿真实 `@google/genai` + 只监控global fetch做原wire准入/计send，零网络fixture1/1及global恢复通过据E交付；C已读实际接线，未改SDK为假client。既有失败artifact只保raw/terminal/facts/admission，尚无完整native/stats/cold成功工件，不拿失败摘要代完整成功签证。当前累计7generation+1count POST；原4个known usage保留，原Qwen取消及本两失败为unknown，用量/费用未知不能加0。

### 用户允许选择模型后的定向安排

最新用户“可以选模型试试”允许同账户目录原生协议各1个备选，覆盖此前固定model限制，不换账号、不遍历。C只读GET既有目录page2/3/4（20412f，exit0）确认claude-sonnet-4-5-20250929（CLAUDE_ruivhq）START/ANTHROPIC，gemini-2.5-flash（GEMINI_l1t24s）START/GEMINI；record引用仍不锁上游channel。首次pageSize1000未返回预期目录结构，未据此认服务故障，改服务既有100分页定向读取，无模型/count POST。

原C source显式plan/factory新增 `candidate: "primary" | "alternative"`，默认primary不变；factory第3参数仍fetch、第4才candidate。准确Claude备选装配 `createDesktopProtocolM1Source("anthropic", decision, fetch, "alternative")`，Google同API protocol="google"。模型和授权同步更新，原1send/256/45s/retry0不变；没有失败后自动fallback分支。纯plan新动态assert exit0（daa99f，零网络），最终source strict session64797/6d5b30实际exit0，只核本次新选择，不重跑Qwen。

E已确认尚未原Claude重发，合并冷却与备选避免重复消耗。按协调最新共享429策略：距最近实际请求跨60s后先Claude备选1作为项目限流探针；若同项目429复现，Google备选也不发，停止该类盲试。若Claude实际测通，再沿明确各协议首1上限执行Google备选。C只选型/复核，E唯一实际owner，所有失败/后续请求累计原100元预算意图与未知费率接受，不重探count或索官方身份/价格。

### 备选实际结果与当前结论

E实际先发冷却Claude备选1，返回非429的渠道错误，随后依用户各协议1备选授权发Google备选1；前段“Claude测通再Google”是C较窄的安排描述，实际执行条件为“Claude若同项目429则不再Google”，并非将渠道错误冒项目限流解除。没有原Claude重复发送、模型遍历或更换账户。

C对两个备选原failure JSON/summary及Google原native-error-extract作一次有限只读assert，实际exit0（7e6cbd）：各rawSends1、正确model/protocol、batch requests1/stopped=true、failed/usageSource=unknown，各root两份临时配置删除。

| 原独立目录（均在 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/`） | 原attempt / 实际结果 | 当前判定 |
| --- | --- | --- |
| `E-M1-anthropic-live-b1ATKz` | `04fd59ed-c79a-4125-a183-9f8c56f7cb6d`，claude-sonnet-4-5-20250929；HTTP200但原SSE api_error“渠道未启用”，terminal incomplete/complete=false，run result_unknown | **未测通**；HTTP200不能代协议成功，非429也不证明项目限流解除 |
| `E-M1-google-live-xF71I2` | `d08169e3-4656-4a19-a27e-78e1b9f2a9ef`，gemini-2.5-flash；原cold error status429/RESOURCE_EXHAUSTED、同项目所有Key分钟上限；terminal incomplete/complete=false，run result_unknown | **未测通**；同类项目错误复现，停止盲试，不再Google模型遍历 |

Google `native-error-extract.json`注明从原持久model_stream_event提取，无新请求；原第一模型的提取文件也由E保存。失败summary仅completed断言的二次错误，不能覆盖上述原服务错误。四个Claude/Google请求均usage unknown，未取得这些profile的成功文本/完整usage/成功冷热链认证；配置删除与失败事实保留已经核验，不当完整成功签证。

累计实际9generation+1count POST=10次POST：首4provider已知usage15792/177/15969保持，之后1个Qwen取消和4个双协议失败usage未知；实际总量/费用不能按已知值或0补齐。100元累计预算意图与用户接受未知费率保持，没有服务明确CNY费用报告证明触线，亦不声称预算上界已认证。

最新裁决下本轮P剩余准确为：LLMCenter Claude渠道可用、项目分钟额度允许Google/Claude原API成功完成后的原链测通；**不再要求官方直连identity/version、官方count成功/取消或实扣账单作为本轮门禁**。现有失败不构成代码接线缺陷证据，不能盲改adapter或换账户；需要同账户服务渠道启用/项目限流实际解除后再定向续对应原入口。本次可独立执行source装配、有限实际尝试交接与审核已完成，E继续旧SDK分支兼容，Linux同案provider组合依协调另包；C不提前代签这些项目，不为Linux盲探Qwen。

E最终直接交付实际退出：Claude备选session43380已收exit1，Google备选session83524已收exit1，无活模型handle；C已完成上述一次有限核，不再次运行。结果已直接交E/协调。scoped whitespace无诊断（新增文件no-index exit1为diff），原dirty保留，未提交推送部署。真实update_goal返回complete：createdAt `1792569359`、updatedAt `1792570939`，tokensUsed `75794`、timeUsedSeconds `789`（13分09秒），无预算。工具时间与created/updated时戳区间口径不一致，照原字段记录，不另推实际墙钟。仅完成本组有界准备/审核，双API测通与整体M1仍未通过。

## 指定替代key与Linux真实组合续包

用户“测吧，或者用桌面.env_deepseek那个key”允许指定替代来源，覆盖此前不换账户限定。get_goal实查null后新建本次有界无预算goal；C不live，E唯一POST。安全读取 `/Users/a1/Desktop/.env_deepseek` 只确认PILOTDECK/STAFFDECK/OPENAI三模型key同值、与旧.env不同；没有endpoint/model/protocol或注释路由，现配置不匹配。最初未凭文件名外发凭据；协调仅询非secret目的地后用户明确“还是llmcenter”，目的地由此确认，不再要求用户model/价格。

新key只读同LLMCenter `/v1/models` 三页HTTP200、100/100/87条、total287（b44d89/9d06af）；目录仍列claude-sonnet-5/ANTHROPIC、gemini-2.5-flash-lite/GEMINI及deepseek-chat/Chat或Anthropic候选。目录不同于旧key先前329，是本账户本次可见结果，不推服务掉模或购买额度；不因文件名强选DeepSeek，不把START冒实测成功。

原C source新增显式 `AuthorizedDesktopRoute`、纯 `desktopLinuxRoutePlan(route,decision)` 与 `createDesktopAlternateLinuxM1Source(route,decision,fetch?)`：provider/model/protocol/url/sourceEvidence全部显式验证后才读指定文件唯一PILOTDECK_MODEL_API_KEY，不读E2B或其他账户fallback。输出沿ProviderSource，2send/256每次/512输出总预留/45s/retry0，输入131072工程bytes且body65536；纯plan/缺证拒绝动态993f97 exit0、strict session47645/a918f6实际exit0，无C生成或count。

用户确认服务后交E的精确备选route为provider=LLMCenter、protocol=anthropic、model=claude-sonnet-5、url为已证LLMCenter origin，sourceEvidence记录用户确认及同账户原生协议目录。远端仅序列化必要ProviderSource字段（去fetch/bound/batch/world函数），Node spawn ssh stdin传本包随机0600临时JSON，不复制.env、不落本地证据或共享环境；远端读取验证2send/256/45000后立即删，外finally再删。E原Linux runner重新装配batch与工程body bound；C只读核入口，不创建第二live driver。

### 原账户Claude已测通，Google复测仍限流

E本次冷却后原Claude primary单次已成功（E实际exit0交付），原件 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-anthropic-live-05rxRq/`。C有限只读assert58df1a exit0：attempt `ed2a0adb-e870-4f4e-8bed-03fedfde4577` completed/responseComplete=true、非空文本，provider input2/output20/cacheRead0/cacheWrite6184/total6206；原run聚合/native settlement/trace/stats/cold/SDK ID对应、stats=cold，两临时配置删/shared无本root。估价built_in_estimate不当实账；trace/SDK仍incomplete保原边界。**LLMCenter Claude原API本轮测通**，不再维持“Claude未通”旧结论。

Google primary本次单次复测失败，目录 `E-M1-google-live-oX6yiF`，attempt `dd5e0ea0-3cda-41a2-93a3-785538d71167` failed/responseComplete=false/usage unknown、batch stopped，deadline45000但expired=false/signalAborted=false。C有限核db141c exit0及原native-error-extract实读：2026-10-21 08:54:41Z原持久event status429/RESOURCE_EXHAUSTED，仍项目全部Key分钟上限，**不是45s超时，也未测通**。配置删除已核，不再旧key探同协议。

两次加到原9generation+1count后为11generation+1count（Linux在途尚未纳入最终计数）；已知provider报告增加上述cache usage，不能漏算6184 cacheWrite，也不能将其计为无缓存普通input2。实际费用仍unknown，原100元预算意图与风险接受保持。

鉴于原Claude已通，E优先复用原已通route直接Linux真实Nsjail工具包最多2send，不等新key、不新增可用性probe，避免重复消耗。C已明确可沿原protocol factory的同route授权窄调为2send/input131072/output512，整体signal45s不变；Google先结束后串行Linux，原key临时0600配置已按E交付传远端专用root。DeepSeek/new-key成功若发生也不代Google/Claude或旧sidecar plugin2；C待原Linux结果核对，不为Linux盲探Qwen。

### Linux两send真实组合：provider有限签证

E唯一远端原source/Nsjail live包session85541已收exit1，没有换新key续发；本地同步原件 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-linux-live-claude-1/` 包含failure JSON、native-history-post.json、post-run.json、execution.log/post-run.log。C对原failure仅一次有限assert a8521e exit0，确认2send、reads1、原Nsjail provider/binding、batch2/stopped=true、输出预留512/工程输入14586bytes、deadline45000未expired且signal未abort：

| 原attempt | 原provider终态与来源 |
| --- | --- |
| `fe913705-163a-4a12-b375-da654dd14ce9` | success/completed/responseComplete=true；provider input410/output14/cacheRead3350/cacheWrite742/total4516；产生原read_file调用 |
| `40416d17-d312-41ac-b16a-cefa63f06d4d` | provider_error/failed/complete=false；原HTTP429/SSE rate_limit_error明确同项目所有Key每分钟上限；usage unknown，不补0 |

该案真实模型→当前SDK/Gateway/stdio→Nsjail read_file发生1次，但第二请求限流，**整run failed，不能冒完整工具轮成功**。E独立post进程session60051 exit0（原owner交付）收取原input bytes/read1/2sends、session cgroup ENOENT与配置删除；post-run.json明确groupReleased/configsDeleted/fileBytesVerified=true。原SSH另核service inactive/not-found、父group不存在exit0。failure在finally前落盘，stop/dispose计数0不能证明未清理，也不能冒最终计数认证。C只签provider2send/已知与unknown来源/第二RPM及原native settlement，19/33工具效果和退出适用性交D原owner，不跨签。

本轮累计13generation+1count POST=14实际POST，无额外可用性probe。provider已知usage为首4加本次Claude文本6206和Linux首attempt4516，仍另有7个unknown generation attempt；不能用已知合计代总消耗，count本地9亦不当生成usage。新指定key只读目录成功、替代source已准备，但本次真实Linux未用该key，不声称它已生成测通。费用unknown、原100元意图/风险接受保持，不重探count、不因新key再重复Linux已发生的工具效果。

E进一步明确post原断言：session generation group stat ENOENT；binding workspace/input.txt精确内容；两runtime配置及远端私密JSON各stat ENOENT；service-post原SSH退出0记录not-found/inactive/父group ENOENT。native-history-post为原readAgentProjectSessionPersistence entries，tool_result success seq23及tool_result_message seq25带原runtimeCommit，最终failed保留。**本失败run未走到最终SDK查询，未补完整冷collector投影断言**；复制原stats journal仅可逐ID读事实，不冒完整冷读实例或SDK查询认证。

本次已直接交E/协调。source与本文scoped whitespace无诊断（新增文件no-index exit1为diff），无C生成子进程。真实update_goal返回complete：createdAt `1792572793`、updatedAt `1792573704`，tokensUsed `86189`、timeUsedSeconds `501`（8分21秒），无预算；照工具字段记录，不由时戳区间另推耗时。仅本组准备/审核完成，Google与Linux整run仍未成功，不宣布整体M1通过。

## 备用key Google正式验收成功

协调明确授权指定备用key的Google正式单次验收；get_goal实查null后新建本次有界无预算目标。C只核装配/原结果，零POST。E复用 `createDesktopAlternateLinuxM1Source` 显式同LLMCenter/google/gemini-2.5-flash-lite/origin-v1beta，读取指定.env_deepseek唯一key；随后准确覆盖authorization remainingRequests/maxRequests1、maxInput65536工程bytes、maxOutput256，mode live/maxRequests1，metadata改本次Google单包；整体signal45000/retry0不变。未重跑Linux/Claude、不再count，不因factory名字Linux而换协议或新建driver。

E正式唯一请求session54987已收exit0，原件 `/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-google-live-kPyYlq/{E-sdk-provider-text.json,summary.json}`。C一次有限只读assert实际exit0（880c97）：

- 原Google SDK实际协议attempt `9c7186bd-ca10-44ad-b3ae-6755079a9738` completed/responseComplete=true，run completed且非空文本；provider input3923/output12/total3935，run聚合一致。
- raw/terminal/trace providerLogs/native settlement/stats/cold/SDK entity ID对应，stats与durable逐值相等，原global fetch恢复true；两个临时配置已删，共享stats无本root。
- 本包requests1、工程input14936 bytes、输出预留256；整体deadline45000未expired/signal未abort。stats仅built_in_estimate（USD0.0003971），不是服务实扣账单；无nativeCost不得补0。
- trace仍incomplete；SDK durable/incomplete，保原三原因与accounting=null，不冒完整重建或SDK同构账本。

**LLMCenter Google原API按最新用户“测通即可”口径通过**，覆盖前文Google仍429的当前阻断，原全部失败历史保留。此前原key Claude文本成功、原Qwen链及D已签Linux19/33真实工具效果/退出各沿对应工件；本Google成功不抹Linux整run第二请求429失败，不代旧sidecar兼容结论。至此C provider范围的双原API测通均有实际成功证据，不再列Google渠道/RPM为当前本轮缺口。

累计14generation+1count POST=15实际POST，7个known与7个unknown generation。已知provider total为首4的15969+Claude文本6206+Linux首4516+Google3935=30626；另7个unknown保留，不能称实际总消耗仅30626或费用0。原100元累计预算意图与未知费率接受保持，实际账单unknown。无后续模型请求，结果交E与协调，整体M1仍由原其他门禁独立判定。

本文scoped whitespace无诊断（新增文件no-index exit1为diff），无C活模型或验证子进程。真实update_goal返回complete：createdAt `1792573803`、updatedAt `1792573960`，tokensUsed `7774`、timeUsedSeconds `157`（2分37秒），无预算；仅本次装配审核交付完成，未提交推送部署。
