# E 组静态覆盖与验收缺口

## 10-19 当前符合性判定入口

本节按用户批准的新完成标准登记；下方原始覆盖、失败、partial/pending和待验日志全部保留。四态针对表内明确限定的命题：**满足**表示该命题有直接静态/行为依据；**不满足**表示已有确定反例或明确未实现的目标能力；**证据不足**表示尚不能判定，不是通过；**不适用**必须给出范围或能力理由。一个反例足以否定通用要求，局部成功不能覆盖反例。条款审查可结束于不满足/证据不足，实施修复和复验另行授权。本基线E组审查处置已完成；实现不符合与证据不足、26项open及原始失败不变，工具实际paused见README。

### 权威入口与适用性

缩写只用于引用，不创建新规范。RC=`agent-runtime-contract.zh.md`；ME=`module-entity-contract.zh.md`；LU=`lifecycle-units.zh.md`；MP=`../pilotdeck-module-communication-sop.zh.md`；MI=`agent-runtime-internals.zh.md`；MG=`agent-runtime-migration.zh.md`；MR=`module-responsibilities-review.zh.md`；EX=`extension-session-contract.zh.md`；LP=`agent-loop-plugins.zh.md`；ACP=`acp-integration-contract.zh.md`；SDK=`../sdk/pilotdeck-sdk-development-sop.zh.md`。路径均相对`docs/architecture/`。ME:8–35指定唯一权威；MI的单元和检查点用于定位，不替代这些规则。目标manifest、通用查询和A2A能力不当作现行v2 wire承诺。

| 条款主题/本地引用ID | 唯一来源 | E适用范围与结论 | 证据/差距、责任与复验 |
| --- | --- | --- | --- |
| C-OWNER 状态、Context/Transcript/Request | RC:19–39,168–184 | 不满足：M17未知转确定终态；M21兼容终态覆盖 | E-01/E-12；M03/A保留终态，M17/E传未知，M21/E保留结果；复验原operation与各投影一致 |
| C-IDENT 身份及观测因果 | RC:107–157 | 不满足：scope混合、producer提前ended | E-19/E-20/E-25；M19/E隔离scope/共享owner水位，领域身份由原owner提供 |
| C-FAIL 观测失败与业务隔离 | RC:158–166 | 不满足：共享bus截断、loss丢失、尾部错误覆盖已知结果 | E-08/E-10/E-12；分别复验active投影、flush交错、已知终态后失败 |
| C-COMPLETE 提交、结算、交付屏障 | RC:168–184；LU:13–66 | 不满足：释放遗漏、交付尾部泄漏及provider lease停机死锁 | E-04/E-11/E-16/E-24；A/M03与E/M21分别确认保存和资源排空 |
| C-UNIT unit阶段/effects/排序 | LU:77–198 | 不满足：M09 serial取消后仍接纳；其余effects交owner局部满足见M09.b.2 | E-09/E-22；M02/M03(A)、M07(B)拥有触发，E执行并排空；不用Loop插件行为代替host unit |
| C-LOOP Loop插件API/默认策略 | LP:9–110 | 不适用：M07内部归B；E仅审X10调用/sidecar装配 | [B范围](../B/README.md)；M09.a/b和X10保留E端，不宣称B实现通过 |
| C-MANIFEST 模块身份、scope、能力、依赖、owner及生命周期声明 | ME:157–175 | 不满足：已核对的sidecar manifest、CoreModuleBinding和E工厂不构成覆盖每个可替换模块的完整等价记录，缺失必需字段及创建前联合校验 | 见本文件“协调复核：目标与运行行为分开”逐模块记录和MF-01–11；已有HTTP契约/方法门禁保留，不以未联合认证降为证据不足。E装配与各领域owner补齐记录并修后验证 |
| C-METHOD 主语义、输入候选、顺序、异常、取消、重试/收据 | ME:180–193 | 不满足：command重复、serial取消、parallel释放与错误处理反例 | E-03/E-09/E-14；方法/两端范围见下方卡和MP表；各owner负责幂等/确认，adapter不自设重试 |
| C-LIFE 缺失/断连/卸载/替换 | ME:199–211 | 不满足：四场景多项反例 | 下方28格；E-02/E-04/E-07/E-11/E-14–E-18/E-22–E-26；各声明scope分别复验 |
| C-UNI 公共机制复用 | ME:126–141 | 不满足，另有证据不足 | 下方56格逐项；不能由文件同名或局部scope测试推定统一接线 |
| C-QUERY 实体授权、durability、completeness、cursor及兼容 | ME:262–273 | 不满足：项目/会话隔离与完整性污染；SDK通用查询/持久分页目标未实现 | E-19–E-21；SDK entities collection失败为产品surface缺失，非环境skip；E/M19/M20/M21、D/execution projection联合修后复验 |
| C-PERSIST 持久事件迁移/重放 | ME:326–333 | 不满足：重复operation重执行、durable缺序仍completed | E-03/E-06；M04/A确认事实，M17/E只重放投递，M21/E读原记录；迁移兼容的全版本证据不足，不宣称已有 |
| C-REBUILD 精确请求来源与重建 | ME:335–339 | 不满足：跨workspace合并或提前ended仍可重建 | E-19/E-25；M11/B、M12/C供快照/请求正文，E只读关联；普通correlation不能证明精确请求 |
| C-HISTORY 实体历史/因果 | ME:341–347 | 不满足：无project身份、跨session完整性污染 | E-20/E-21；RuntimeEntityStore:1–100，TraceStore:98–257；持久通用历史另为未实现目标 |
| C-TYPES 类型来源/显式映射/能力与错误闭环 | ME:622–630 | 不满足：SDK丢scope/gap/unknown，entities导出缺失；自动一致性闭环未实现 | E-01/E-05/E-06/E-12及EV-ENV；v2 protocol、Gateway types和SDK DTO各有来源，不能混称单一wire；复验schema/validator/handler/SDK语义 |
| C-A2A 卡片/远端task映射及取消 | ME:433–451 | 不满足：目标要求的A2A adapter/AgentCard及身份映射等能力未实现；仅当前未启用接口的在途运行行为不适用 | 目标差距GAP-E-A2A保留在issues；ME基线、SubagentProvider/现有composition与SDK/Gateway能力面静态核对，不拿sidecar/MCP替代A2A；详见下方A2A-T/A2A-R分表 |
| C-WAIT 挂起、答复、消费及恢复 | ME:454–473 | 不满足：已消费答复ack失败使原Promise悬空 | E-13四dialog kind及实际工具；Gateway/E保留消费和确认，permission/D保持授权；统一持久等待未实现，不从session resume推导 |
| C-SUB Agent组合/父子身份、借用资源、取消和lease | ME:475–496 | 不满足：continuable释放遗漏、停机lease顺序 | E-11/E-16；OneShot三个finally对照只满足已开始路径；A/session与E/handle/provider装配负责两端，M12/C管模型lease内部 |
| C-PROJECT 消息/事件投影、快照边界、最终一致性 | ME:498–516 | 不满足：live/durable/SDK不一致、缺页伪完整 | E-05/E-06/E-12；projector:1–652、ActiveTimeline:1–38、SDK client全文已读；媒体全部协议/快照加增量仍证据不足 |
| C-MEM Memory生命周期 | ME:519–542 | 不满足：E装配同步清理抛错可跳过memory disposer；provider内部不适用E | E-14；ProjectMemoryBundle:1–87已读；实际memory provider维护者负责后端，E负责stop/drain调用，不把void capture当持久收据 |
| C-ACT 安装/启用/生效、旧scope绑定与兼容迁移 | ME:634–650 | 证据不足：局部plugin/MCP generation证明不覆盖目标生效回执及冻结旧插件/旧状态全窗口 | PluginRegistry/Runtime/ReloadPolicy、ProjectRuntimeRegistry全文已读；B插件实现与E装配分别补版本/迁移/贡献生效范围，现有配置结果不自动升级为CommitReceipt |
| C-CHANNEL 渠道注册/投递 | ME:653–690中渠道规则 | 不适用：E不拥有Feishu等渠道注册；Gateway结果/投影边适用C-PROJECT | 不因Gateway可返回结果就宣称渠道四场景通过；渠道owner另行审查 |
| C-EXT 扩展贡献/输入/状态/会话/展示/资源发现 | EX:24–135 | 证据不足：E已读plugin/session/SDK装配，但非专项所有入口全行为认证 | EXT/RESOURCE的装配归E与B；IN/STATE/SESSION事实归A、Context归B；UI渲染专项不适用E，SDK结果适用C-PROJECT；冻结插件、分支/恢复版本及资源发现尚缺联合证据 |
| C-ACP 外部ACP映射 | ACP:5–129 | 不满足：目标adapter/stdio入口未实现；不适用现行v2 wire互通声明 | C主责模型/外部协议，E提供Gateway端；没有标准ACP client证据，不以普通Gateway WS通过代替 |
| C-CONFORM 一致性验收/共同场景 | ME:545–568；RC:203–220 | 不满足：实现存在26项反例；审查记录可完整登记而不等整改 | 本节30检查点/UNI/四场景/X、issues关联表、证据强度表；未具备所有Port实现共同认证，不能声明迁移通过 |
| C-CARDS 模块卡/交互卡/问题状态 | MR:160–241,288–313 | 证据不足：E卡与26项本地证据可复核，旧AR/coverage/PARALLEL原台账缺失 | DOC-03保留；当前A/B/C/D职责已从各README核对，只对齐责任，不冒充联合签认/历史去重；补原台账后沿原ID归并 |
| C-SDK 生命周期、close/abort/result与hosted servers | SDK:516–551,591–608,717–724 | 不满足：初始化停止后迟到listener/submit，已知结果被尾错覆盖 | E-26/E-12；client:968–2025、transport:1–348、hook-server:1–403、mcp-server:1–259；默认/strict、超时/abort/close分别复验 |
| C-SANDBOX 指定sandbox专项规范 | 索引指定但文件missing | 证据不足：不能以推测规范替代；E只负责lease装配，隔离实现归D | EV-ENV记录实际nsjail PASS/cgroup FAIL与缺文件；取得指定规范后核对E lease边，D负责world/权限/cgroup |

### 63单元/126检查点的责任守恒

### 协调复核：目标与运行行为分开

本轮仅复核A2A目标适用性和ME:157–175 manifest/等价装配记录，不新增行为探针。上一版C-A2A“不适用”、C-MANIFEST及MF-01/02/03/05/06/07“证据不足”在这里明确纠正，原文理由不能作为目标免验依据。目标尚未发布不免除目标符合性判断；只有没有启用实例的具体在途行为可不适用。其他不适用均有原分工交接（如B的Loop内部、渠道provider内部）或无长期资源（M20一次CLI卸载）的理由，不能解释为目标差距已消失。

| A2A独立命题（ME:433–451） | 代码范围/现状证据 | 判定、责任与复验 |
| --- | --- | --- |
| A2A-T1 卡片发现、端点/协议/scope绑定，缺能力拒绝 | ME:435明确未定位实现；composition/types.ts:1–92、contracts.ts:1–9、registry.ts:1–65没有A2A slot；既有SubagentProvider:1–152只表达内部provider | 不满足：没有目标adapter/AgentCard能力和绑定确认；由协调者指定A2A领域实现owner，E负责装配/能力边，不擅自扩大C模型职责；实现后验证发现/版本/缺能力拒绝 |
| A2A-T2 本地operation↔远端context/task多对多身份、状态与最近确认 | 同上及Gateway/SDK类型/导出既有全文覆盖；本轮所列范围A2A/AgentCard搜索无结果只作定位旁证 | 不满足：没有该映射实体/状态查询契约；任务owner保留远端事实，E adapter保留关联，复验同context多task/多本地调用 |
| A2A-T3 不改CanonicalMessage、内容/产物来源与增量转换、不支持明确失败 | 现有sidecar/MCP实现不承担A2A内容转换 | 不满足：目标转换器未实现；不把MCP发现或普通Gateway mapper当A2A支持；实现后核对不可变输入/不支持媒体/增量 |
| A2A-T4 单一重试owner、原task查询、取消远端确认及等待状态 | 现有operation ledger/subagent取消不是A2A task协议 | 不满足：目标发送/查询/取消/INPUT_REQUIRED/AUTH_REQUIRED映射未实现；领域owner确认远端状态，E不能把断连/流结束投影成功；实现后故障/重复/等待矩阵复验 |
| A2A-T5 启动/断连/卸载/替换目标处理与两端完成证据 | 无A2A适配器/激活记录或两端资源owner | 不满足：目标生命周期能力未实现，仍在GAP-E-A2A差距中；实现后stop/drain、本地释放及远端终态分别证明 |
| A2A-R 当前未启用A2A接口的运行中断连/取消/卸载/替换结果 | 当前未绑定A2A端点，无活跃A2A task或adapter资源实例可审 | 不适用：仅此运行实例命题；不声称未实现能力已有拒绝响应/无重复副作用等行为保证，不抵消T1–T5不满足 |

ME:159允许“等价装配记录”，不要求同名JSON或所有现有协议增加未发布字段；因此复核既有类型、slot契约、HTTP manifest、factory输入/构造顺序和原维护卡的实际内容，而非仅搜索字段。现有HTTP实现确有`implementationId/contract/methods`检查：`HttpModuleClient.ts:71–95`在第一次call前拉取并比对，`composition/registry.ts:32–64`验证slot契约/transport/必需method；这些限定子命题静态满足。它们没有声明全部ME字段，也不是所有E模块实例创建之前的依赖/重复owner校验。下表每行至少有一个明确缺项，故整体不满足，不以“尚无联合认证”代替可完成的静态判断。

| E替换/装配边界 | 已核对的实际记录、创建/校验范围 | ME:157–175实质结论 |
| --- | --- | --- |
| M09 lifecycle provider/executors | AgentSessionRuntimeBundle:154–185选择scope/dependency lifecycle；SessionInteractionBundle:145–191创建三runtime；hostLifecycleRuntime:1–88映射；dispatcher:29–34,234–241记录 | 不满足：装配选择与host方法存在，但缺该选中模块contract/implementation/scope策略、requires/能力类别的完整等价记录及创建前校验；已有维护卡描述owner不能补造缺失校验 |
| M17 transport/dispatcher | DeploymentProfile:14–25,44–133记录连接选项和外部binding implementationId；dispatcher:29–34,234–241,437–482记录tools/permissionContext/hostModules/interaction；composition/types:20–79 | 不满足：局部身份/方法门禁存在；默认profile无完整领域记录，所有入口未覆盖requires图、owner冲突、生命周期/观测能力声明和创建前验证。不要把wire v2/moduleId握手当全部manifest |
| M19 observation/sink/store | TraceStore:85–96直接选择Jsonl sink或undefined并new RuntimeObservation；createLocalGateway:591 new RuntimeEntityStore；RuntimeObservation:67–173；EntityTracking:1–100 | 不满足：scope/producer与类参数并不声明选中sink/store的contract/implementation、依赖版本/生命周期能力；无完整等价记录及相应校验。E-20/E-25另证实际scope/owner差距 |
| M20 query source/CLI | traceCli:1–25读取config后query；TraceStore:98–305选择trace/invocation来源 | 不满足：一次查询可无长期dispose，但所选可替换数据源的契约/实现/查询能力、版本和scope约束记录未齐；“一次命令”只使长期service卸载不适用，不免除数据源装配声明 |
| M21.a session/Handle | createAgentSession:26–66,113–245接受factory/依赖并compose/new；AgentSessionRuntimeBundle:54–107,154–185登记owned flags和Port选择 | 不满足：参数/owned flags确有等价信息，但不能表达每实现完整contract、requires/能力类别与创建前重复owner/环校验；E-11另证实际回滚/释放不满足 |
| M21.b Gateway/project资源及安全provider边 | ProjectRuntimeResourcesBundle:1–440、ProjectExecutionWorldBundle:1–134；SessionExecutionProvider:39–86有providerId/contractVersion/readiness；ProjectRuntimeRegistry全文 | 不满足：保留已有provider契约/probe事实，E装配记录仍无完整safetyCapabilities/alternatives、依赖图/owner状态等声明与校验；D负责隔离实现行为，不能用D环境缺证降级E声明缺失 |
| M21.c Registry/SDK | RunRegistry:1–310、SDK client:1–4019/transport:1–348及types/index全文；Gateway factory装配已读 | 不满足：run schema/SDK wire和外部projection卡存在，未形成该替换边完整领域/实现/能力/依赖/生命周期/观测装配记录及创建前校验；已有E-05/06/12/26反例另保留 |

MF-01–11保持字段级判定；C-MANIFEST整体不满足的依据是上表可定位的记录/校验缺项，不是要求所有代码必须使用统一manifest类。复验由E装配与各实际owner提供可审阅等价记录、逐字段覆盖和校验调用顺序；任一缺项仍不满足。记录齐备后但行为环境尚不可得的校验执行证明，才可按具体命题和原因另判证据不足。此复核没有给现行wire新增字段、修代码或扩张26个行为finding。

### 细分条款补表

以下将容易被主题总判掩盖的独立要求拆开。来源及实现路径沿用前述缩写和后方全文覆盖表；每行均为明确判定，不把未实现的目标写成当前wire承诺。证据不足不要求继续无边界探针，其缺失证据与负责方在该行登记。

| 条款/精确来源 | 实现、已读范围与证据 | 四态及差距/责任/复验 |
| --- | --- | --- |
| MF-01 moduleId（ME:163） | dispatcher:29–34,234–241；composition/types.ts:20–79；TraceStore:85–96 | 不满足：sidecar清单/NativeModuleBinding及M19/M20选中记录没有各模块稳定领域moduleId，外部slot和expectedModuleId不能补齐全部E模块；E与各owner补实际记录 |
| MF-02 contract/version（ME:164） | composition/contracts.ts:1–9、registry.ts:32–64、types.ts:20–79；dispatcher:29–34 | 不满足：外部slot确有带/v1领域contract、D执行provider也有contractVersion；但M09/M19/M20/M21替换边无对应完整领域契约记录，wire v2不能填补。E按模块记录版本并校验，不能称所有契约版本都不存在 |
| MF-03 implementationId（ME:165） | composition/types.ts:39–77；DeploymentProfile:104–133；TraceStore:85–96；createAgentSession:113–125 | 不满足：外部binding已声明implementationId，但默认profile/注入lifecycle、sink/query和Handle工厂没有等价选中实现记录；存在部分实现ID不满足每模块要求。E补选中记录，领域owner核对只用于装配/观测 |
| MF-04 scope/instancePolicy（ME:166） | AgentRuntimeScope:1–357、ProjectSessionRuntimeBundle:1–891、EntityTracking:1–100 | 不满足：E-20项目实体共享store不保留scope；E需统一scope与查询路由，修后双项目同session验证 |
| MF-05 provides/requires无环（ME:167） | dispatcher:29–34,437–482；composition/registry.ts:32–64、runtimePorts.ts:81–121；createAgentSession:113–125 | 不满足：现有method清单/requiredMethods没有模块依赖边/能力版本/环/重复owner的完整记录；选中工厂直接compose，缺ME要求的创建前依赖图校验。E/B/C/D补领域声明，E装配器校验并回滚 |
| MF-06 required/optional（ME:168） | registry.ts:47–64；HttpModuleClient.ts:71–95；dispatcher:437–482；AgentSessionRuntimeBundle:154–185 | 不满足：必需method核对确实存在，但未声明每E模块required/optional能力类别及缺失默认；可选lifecycle/context直接选择不能替代声明。E补分类/缺失处理并创建前校验，保留原方法门禁 |
| MF-07 safety/alternatives（ME:169） | SessionExecutionProvider.ts:39–86；ProjectExecutionWorldBundle:1–134；composition/types.ts:20–79/registry.ts:32–64 | 不满足：provider readiness有capabilities，但E装配记录未表达safetyCapabilities/alternatives及其创建前核对；不能用“未见native fallback”认证声明要求。D隔离运行安全仍按原专项结论，E/D补声明并验证拒绝/替代边界 |
| MF-08 owner/state（ME:170） | TraceStore:1–305、EntityTracking:1–100、RunRegistry:1–310 | 不满足：E-19/E-20/E-21的scope/完整性来源不一致；E原owner/副本/投影分别登记并复验 |
| MF-09 lifecycle（ME:171） | createAgentSession:1–245、资源包/SDK全文 | 不满足：E-11/E-14–E-18/E-22–E-26；显式stop/drain/rollback后再报disposed，原责任/复验见issues |
| MF-10 observation（ME:172） | RuntimeObservation:1–173、TraceStore:1–305、EntityTracking:1–100 | 不满足：E-10/E-20/E-25；补producer/scope/gap可查询范围，不能以“使用同类sink”代完整接入 |
| MF-11 创建前校验/回滚/host绑定不可覆盖（ME:174） | hostLifecycleRuntime:64–80、dispatcher:437–648、factory/resources全文 | 不满足：host身份映射局部满足，但E-11/E-15/E-17回滚反例；E装配/A storage/D execution边共同验证无半成品 |
| CM-01 command（ME:184） | server:210–448/moduleRuntime:22–118 | 不满足：E-03同operation重执行；幂等/收据由原owner，E不得另重试 |
| CM-02 query（ME:185） | TraceStore:98–305、traceCli:1–25 | 满足：所读查询只读，不补写；不保证scope/完整性正确，分别E-19/E-21不满足 |
| CM-03 observation（ME:186） | RuntimeObservation/Buffer、TraceStore全文 | 不满足：E-10新增loss记录丢失/E-25结束水位；普通sink异常隔离局部满足不能覆盖 |
| CM-04 event持久/volatile区分（ME:187） | hostAgentEventBridge:1–61、SessionOperationLedger:1–389、RunRegistry:1–310 | 不满足：E-12兼容事件覆盖业务终态；E需保留事件来源/确认范围，A业务事实不由volatile事件替代 |
| CM-05 waterfall（ME:188） | Loop插件效果链归B；E host lifecycle adapter没有next型扩展点 | 不适用E独立实现；B验证下游最多一次；若新增E waterfall须单独接入，不能按serial默认认证 |
| CM-06 serial（ME:189） | HookRuntime:130–227 | 不满足：E-09/E-22；E等待已启动项并停止后续接纳 |
| CM-07 parallel（ME:190） | ProjectRuntimeResourcesBundle:1–440 dispose | 不满足：E-14求值sync throw使后续释放未启动；E须收集同步/异步失败并等待启动项 |
| CM-08 bail（ME:191） | HookRuntime:130–209,283–335 matcher/outcome；lifecycleDispatch:1–69 | 证据不足：block映射已读，不等所有决定性结果后的短路/取消组合有证明；E与A/B调用方补决定结果/后续次数对照 |
| CM-09 方法声明与默认（ME:193） | protocol、host ports、dispatcher全文，方法表ME:239–260 | 证据不足：参数/返回/门禁有实现，所有方法主语义/写权限/重试/收据声明未完整逐方法认证；E与各Port owner补目录，不隐式假定可重试 |
| LU-01 身份/清单唯一（LU:77–101） | lifecycleUnits:1–56、HostTurnUnitRuntime:1–86、ordering:1–22 | 满足：限定host unit描述/调用identity，清单不是执行证明；Loop展开与实例状态归B，M09全scope一次另证据不足 |
| LU-02 同阶段排序/发布/查询（LU:102–129） | HostTurnUnitRuntime:1–86、ordering:1–22及host-turn-units定向批次 | 满足：限定host顺序、同清单查询和失败继续结算；Loop拓扑/stop/retry规则不适用E，B保留责任 |
| LU-03 只读输入/effects/控制决定（LU:130–153） | hostAdapters:1–76、lifecycleDispatch:1–69、LifecycleRuntime:1–89 | 满足：所读E映射只交候选和signal；Loop阶段effects解释/DeepReadonly冻结归B，持久提交归A |
| LU-04 awaited取消/提交/宿主结算（LU:154–170） | TurnRunner:1–961、HostTurnUnitRuntime:1–86、AgentHandle:1–446 | 不满足：E-01/E-11；typed unknown分支局部正确不足覆盖普通error/factory释放；A/E共同复验 |
| LU-05 observation/时钟/配对/查询边界（LU:171–198） | RuntimeObservation:1–173、HookExecutionEventBus:1–99、sidecar observer:1–37 | 不满足：E-08/E-25诊断/结束不完整；不要求崩溃/主动退订后保证全配对；unit事件不当持久事实 |
| RC-RECEIPT 明确entry而非snapshot/void（RC:178–184） | dispatcher:292–419、hostTurnCallbacks:1–130、HostSteerCommit:1–58；93项局部批次 | 证据不足：所审新端收据验证/legacy确认分支有证据，所有旧端/全部owner同写未联合认证；A持久owner提供，E序列化保留，不造entryId |
| Q-AUTH host project/session授权（ME:267–268） | EntityTracking:1–100、Gateway query/SDK映射全文 | 不满足：E-19/E-20/E-05；E缺scope时不得混合，显式host授权才跨域 |
| Q-DUR durability/重启能力（ME:268–272） | EntityTracking query，ME明确process_local；SDK entities文件缺失 | 不满足：通用持久查询目标未实现；当前memory不得声称重启恢复，E实现后与D源验证 |
| Q-PAGE cursor/limit/重读去重（ME:269–270） | EntityTracking:1–100，无generic cursor；SDK durable reader:794–817 | 不满足：通用目标未实现且E-06重复/缺页；E统一能力声明与消费端，不将run seq分页冒充generic cursor |
| Q-REDACT 默认脱敏（ME:270–271） | query与Gateway/SDK类型/mapper全文读取记录 | 证据不足：没有通用SDK实体surface及全字段脱敏结果矩阵；E需对宿主路径/token/错误字段逐项认证，不能用“无业务写入”推脱敏通过 |
| Q-COMPAT compatibility reasons/不改owner（ME:271–273） | execution tracking:1–108、Gateway execution_entities与EntityTracking全文 | 不满足：E-21 reasons跨session污染；D兼容源和E查询端共同核对缺口，不一律truncated |
| P-VERSION 迁移链/原历史/未来格式（ME:328） | M04 writer归A；E读取RunRegistry:1–310、SDK session-store:1–602 | 证据不足：全相邻版本/失败重开未获认证；A持久事实与E投影版本分别供冻结样例，query不得自动修写 |
| P-PROJECTION 定义/来源/水位/缓存失效（ME:329） | TraceStore/RunRegistry/projector:1–652；E-06/E-12 | 不满足：已有reader缺序/最终投影不一致；E持久投影修后按同源重建，不能反写Transcript |
| P-FORK 导出边界/新身份/不复制lease（ME:330–331） | SDK fork/restore、InProcessGateway/CreateLocalGateway全文；A/M04源、B/Context | 证据不足：列出已有fork不等所有历史/插件/checkpoint组合恢复；A固定原历史，E报告恢复程度，外部效果不重放 |
| R-CONTENT 快照/变更/实际请求与敏感信息（ME:335–339） | TraceStore:98–257、invocation读取；B/M11/C/M12提供请求来源 | 不满足：E-19/E-25假完整；另全provider正文精确复现/权限脱敏证据不足，由B/C来源与E查询共同补证 |
| H-ENTITY 事件/实体双身份与因果查询（ME:341–347） | EntityTracking:1–100，RuntimeObservation:1–173 | 不满足：E-20/E-21；通用durable/cursor目标缺失，不能拿execution特例冒充全实体历史 |
| W-IDENT wait身份/类型/代次/确认等级（ME:458） | GatewayUserDialogChannel:1–264、Store:1–92、Journal:1–131 | 证据不足：现有dialog四kind/lease不等统一可序列化等待；E对parent/operation/恢复能力字段分别认证，permission owner归D |
| W-ONCE 接受/消费/取消唯一裁决（ME:460） | dialog bus:1–252及正式工具E-13 | 不满足：消费后ack失败悬空，重复答复无法交付；E保持已确认事实并完成原owner结算 |
| W-RESTORE 重启声明/不复活Promise（ME:462–473） | File/HTTP dialog store:1–494/575；SDK恢复边界 | 证据不足：durable记录不是active turn恢复；不支持时须明确范围，E与A/D补重启能力/不可恢复响应；不把unknown变成再次用户执行 |
| S-STATE 子owner/借用与副本（ME:479–481） | SubagentContinuationManager:1–762、SubagentSessionHost:1–289、SubAgentSession:1–457 | 不满足：E-11资源借用/释放树遗漏；one-shot已开始三态局部满足；A Session与E装配分别复验，模型wire不含callback/signal |
| S-CANCEL 并发子项排空/lease（ME:483–494） | OneShotSubagentPort:1–545、ProviderRegistry:1–473、BackgroundRuntime:1–122 | 不满足：E-16先等provider再取消child；结果和usage不重复的全组合另由C/A与E补证 |
| S-CAP 能力与最小合同（ME:481,496） | SubagentProvider:1–152/descriptor/composition全文 | 证据不足：本地/sidecar/远程/workflow全部实现不共享同一已认证集合；E按capabilities明确不支持，远程组合不冒充现有能力 |
| V-ROLE assembler/projector/session projection（ME:502） | GatewayAgentEventProjector:1–652、SDK session-store:1–602 | 满足：限定已读mapper不接管Transcript写入，SDK mirror来源是Gateway；完整最终一致性另不满足 |
| V-ORDER stream/block身份及缺口（ME:504） | ActiveTimeline:1–38、Gateway replay:1–136、SDK client/transport全文 | 不满足：E-06缺序/重叠静默消费；全部block结束后增量组合另证据不足；E按身份报告冲突而非文本拼接 |
| V-SNAPSHOT 快照边界/重连/终态/媒体（ME:506–516） | InProcessGateway/SDK/projector全文；真实WS/FileRegistry反例 | 不满足：E-05/E-06/E-12；快照+增量和媒体不可访问全矩阵证据不足，E供公开协议边界、A供原消息 |
| MEM-CANDIDATE 候选/来源/迟到/不改Request（ME:523–525） | ProjectMemoryBundle:1–87、context storage bundle:1–38、post-turn adapter | 不适用E provider内部；B/Context/C相关provider按实际owner审；E只认候选与close调用，不把文本来源不足隐藏为稳定ID |
| MEM-CONFIRM capture建议性/关闭（ME:527–542） | GatewayRuntimeRefreshBundle:1–160、ProjectRuntimeResourcesBundle:1–440 | 不满足：E-04尾错/E-14跳过释放；void capture不证明持久化，E需独立报告已提交结果与建议性任务失败 |
| ACT-VERSION 可选/废弃窗口/冻结旧插件（ME:636–638） | 插件registry/runtime/reload、SDK compat:1–24已读 | 证据不足：没有两minor窗口/每进程一次告警/冻结版本恢复联合证据；B插件与E发现/装配端补版本样例；不追认历史v1→v2兼容 |
| ACT-RECEIPT 五阶段与生效范围（ME:647–650） | ProjectRuntimeRegistry/CreateLocalGateway/SessionMcpRuntimeBundle全文 | 证据不足：现有reload结果不证明全部generation/延期贡献/restartRequired/仍绑定scope回执；E补实际绑定查询，B/C/D声明更新边界 |
| EXT-01–05（EX:24–38） | PluginRegistry/runtime、SessionInteractionBundle、default factory全文 | 不满足：EXT-03/05的E回滚/排空E-08/E-11/E-14；EXT-01/02/04全部外部发现/重名/远端缺能力组合证据不足，E/B共同补冻结样例 |
| IN-01–06（EX:40–58） | SteerMailbox:1–200、HostSteerCommit:1–58、SDK/Session/TurnRunner全文 | 证据不足：E端MP-6有限满足，不认证follow-up/重连查询/全取消恢复；A/M01/M02与B/M10负责队列/应用，E只路由且不把ACK当应用 |
| STATE-01–05（EX:60–78） | default factory/seed-state projection/SDK恢复全文 | 证据不足：可序列化快照类型不是版本迁移/历史fork匹配证明；B插件状态/A writer与E装配补旧scope late写隔离/失败不发布恢复成功 |
| SESSION-01–05（EX:80–96） | SDK fork/restore、Gateway、ProjectSessionFactory全文 | 证据不足：源历史/checkpoint/插件组合恢复缺联合证据；E返回独立恢复范围，A源事实/B Context/D文件世界负责对应状态 |
| UI-01–05（EX:98–114） | SDK四renderer全文已读、dialog/Gateway投影 | 不满足：E-12 UI/SDK结果尾错及E-13等待确认；UI-01/02/03/04各模式降级/未知renderer/重连全行为证据不足；通用renderer注册未实现，不由E虚报 |
| RESOURCE-01–05（EX:116–135） | loader贡献由B、E default factory/DeploymentProfile/PluginReloadPolicy全文 | 证据不足：项目覆盖/空过滤/相对路径/远端版本/全旧run引用释放无统一矩阵；E/B按有效清单及source版本补证，不发送源码补远端安装 |

| SDK独立条款 | 实现/覆盖与既有证据 | 四态、责任及补证/复验 |
| --- | --- | --- |
| SDK职责/冻结ownership（SDK:38–61,340–373） | client:1–4019、session-store:1–602、transport:1–348 | 不满足：E-12/E-06客户端投影可覆盖结果/伪完整；E只保留服务端权威，不在SDK推断原操作终态 |
| SDK结果/错误/恢复hint（SDK:454–479） | client normalizers:130–719、Query:968–2025 | 不满足：E-01/E-12及尾错丢unknown recovery；E按原code/cause/identity保留分类，原事实owner核对状态 |
| SDK分层/非法身份/seq/未知event（SDK:481–513） | transport/client/gateway-protocol/types全文；transport121/121原批次 | 不满足：E-06 reader忽略gap/seq；未知可选事件兼容局部通过不覆盖未知终态，全部扩展字段透传矩阵证据不足；E维护显式映射 |
| SDK连接/幂等close/握手/并发（SDK:517–551） | transport:1–348、client初始化/Query:968–2025，EV-E26 | 不满足：timeout/close后迟到listener/submit；E待await后重新核对事务状态，取消不等服务端已停止 |
| SDK权限/elicitation（SDK:554–578） | canUseTool/permission控制及SDK renderer、Gateway bus/channel全文；35/35等局部批次 | 证据不足：局部fail-closed/decision绑定有证据，所有headless/mode/ask/timeout组合未联合认证；E转发、D/M15裁决policy。E-13等待消费反例另不满足，不能由renderer成功覆盖 |
| SDK tool/MCP行为API及endpoint（SDK:580–617） | mcp-server:1–259、embedded:1–604、client自定义tool/MCP facade全文；32/32与12/12原批次 | 不满足：E-26 non-strict close晚MCP endpoint可调用；正常真实localhost MCP可达局部满足；E管理endpoint，D/M14/M15保留执行/权限，不序列化function |
| SDK类型/export与fake transport（SDK:620–644） | sdk types:1–1697、index:1–48；源码测试原记录 | 不满足：entities source/export缺失、E-06/E-26反例；完整自动typecheck/source-built一致性仍证据不足；E提供公开包验证，不修改原断言 |
| SDK真实Gateway10场景（SDK:645–660） | 已有packed/local Gateway正常文本、embedded/MCP/hook；WS/stdio/FileRegistry负例 | 不满足：E-05/E-06/E-12/E-26；真实Gateway不等真实provider，缺全十场景共同输入工件；E与A/B/C/D对应owner共同复验 |
| SDK新旧版本矩阵（SDK:662–670） | compat:1–24、protocol/transport全文 | 证据不足：当前版本局部不能认证上一受支持SDK/Gateway双向组合；E冻结旧包/peer并保留协商拒绝证据 |
| SDK PR边界/parity（SDK:672–708） | 本次只写E四文档；没有SDK实现改动 | 不适用本次文档审查的变更前后parity/受限适配注入审批；实现整体parity证据不足，历史套件不替代未来修复的同输入比较 |
| SDK query/Options/动态控制（SDK:715–718） | client:968–2025,2731–3888、types全文；control42项原批次 | 不满足：E-26初始化停止后继续；不支持字段/各控制所有capability组合另证据不足，E不能静默接受目标能力 |
| SDK tool()/MCP/hook验收（SDK:719–722） | mcp-server/hook-server全文及SessionInteractionBundle/projection | 不满足：E-08/E-26；schema/发现/调用正常局部不证明close/取消/旧scope释放；E/B/D按注册/解释/执行各负责 |
| SDK session helpers（SDK:721,公开矩阵session helpers行） | client session facade:2731–3220及Gateway/Router全文 | 证据不足：list/fork/resume路径存在，恢复范围/全状态/文件世界独立程度未联合证明；A事实/B Context/D checkpoint/E DTO分别报告，close不得当delete |
| SDK permissions（SDK:723） | canUseTool/Gateway permission/channel/renderer全文及既有局部批次 | 证据不足：SDK:554–578行的局部fail-closed证据不覆盖所有allow/deny/ask、取消/超时/重复回调；E维护回调与原request关联，D保留最终policy |
| SDK result/usage/errors与新增扩展（SDK:724–725） | client resource/result/types全文；EV-E05/E06/E12/E26 | 不满足：现有终态/gap反例；usage费用归C，不以SDK空统计推无消费；新增entities目标未实现 |
| SDK打包黑盒/完成门槛（SDK:737–793,936–947） | packed SDK已有局部黑盒，当前完整pack/typecheck/全部场景未重跑；未构建dist | 不满足：实现已存在明确失败；完整包外fixture/parity/版本组合证据不足；这些是产品交付门槛，不是要求本组为文档更改重建共享产物 |
| SDK文档/示例/版本/发布（SDK:794–929） | index/compat/types/client公共入口全文，现有文档原阅读记录 | 证据不足：未审核每份外部示例/冻结版本/实际consumer发布工件；发布操作不适用本次只读审查。E提供公开映射，发布维护者另行验证包/文档一致，不将代码存在等同稳定发布 |

上述范围与不适用由当前各组原分工决定；Memory和渠道的产品领域内部超出A–E核心单元时交其实际provider/channel维护者，**没有把C组模型职责扩充成所有Memory后端职责**。E仍对自身composition调用、资源释放和外部投影负责。

EX编号逐项处置索引（位置、两端与补证条件沿用上表对应专项行）：EXT-01证据不足、EXT-02证据不足、EXT-03不满足(E-11/E-14)、EXT-04证据不足、EXT-05不满足(E-08/E-11)；IN-01证据不足、IN-02证据不足、IN-03证据不足、IN-04证据不足、IN-05证据不足、IN-06证据不足；STATE-01证据不足、STATE-02证据不足、STATE-03证据不足、STATE-04证据不足、STATE-05证据不足；SESSION-01证据不足、SESSION-02证据不足、SESSION-03证据不足、SESSION-04证据不足、SESSION-05证据不足；UI-01证据不足、UI-02证据不足、UI-03证据不足、UI-04证据不足、UI-05不满足(E-12)；RESOURCE-01证据不足、RESOURCE-02证据不足、RESOURCE-03证据不足、RESOURCE-04证据不足、RESOURCE-05不满足(E-11/E-14)。这些是E端及其接口结论，A/B/D内部未签认部分仍明确证据不足，不推导对应整项产品能力失败。

### 单元计数与检查点明细

MI保留M01–M21各a/b/c，共63单元、每单元2检查点共126。E负责M09/M17/M19/M20共12单元加M21.a/b/c共3单元，即**15单元/30检查点**。其余**48单元/96检查点**为范围交接，不计入E已审覆盖：A=M01–M04/M18（15/30）；B=M05–M08/M10–M11/M16（21/42）；C=M12–M13（6/12）；D=M14–M15（6/12）。来源为各组README的明确分工，不代表接收其全部通过结论。M17的模型交付边由C共同审，工具/隔离边由D共同审，不重复计算单元。

下表“位置”在本文件后方逐文件/函数/EOF表已有全文覆盖记录；为每检查点给出最相关符号和已读行。`src/agent/`下短路径按该前缀解析；其余写明仓库路径。EV链接指向[evidence当前目录](evidence.md#evidence-register)，保留原脚本和原始失败。

| 检查点（MI来源行） | 实际类/函数与已读行 | 四态结论及依据 | 差距/责任/复验 |
| --- | --- | --- | --- |
| M09.a.1（194）host/Loop阶段 | modules/lifecycle/hostLifecycleRuntime.ts:1–88 dispatch；loop/plugins/builtin/hostAdapters.ts:1–76；loop/lifecycleDispatch.ts:1–69 | 满足：已读映射将host与Loop阶段分开，X10单次组合身份来自host | 仅判阶段选择；触发所有入口的恰一次见下一行，不外推所有插件 |
| M09.a.2（194）invocation身份/一次 | 同上；src/extension/hooks/execution/HookRuntime.ts:116–209 | 证据不足：组合dispatch=1，不足证明全scope/真实丢回复不双触发 | A/M02/M03、B/M07触发，E/M09执行；补全触发入口/同名不同scope及丢回复次数 |
| M09.b.1（195）block/throw/取消 | HookRuntime.ts:130–227,250–274；src/lifecycle/runtime/LifecycleRuntime.ts:1–89 | 不满足：[EV-E09/E22](evidence.md#ev-e09)取消后仍启动后续项/在途async注册遇disposed | E修serial admission/drain；调用方保持原错误优先级后联合复验 |
| M09.b.2（195）候选交owner | LifecycleRuntime.ts:1–89；hostAdapters.ts:10–27；HookRuntime.ts:283–335 | 满足：这些映射返回effects/messages，不在此提交Context/Transcript | A/B接收候选；满足限E映射体，不认证下游所有提交分支 |
| M09.c.1（196）原outcome | src/extension/hooks/events/HookExecutionEventBus.ts:1–99；HookRuntime.ts:116–335 | 满足：subscriber异常隔离，E-08 active投影丢失时主业务仍返回原outcome | 只判observer不覆盖业务；取消执行语义不满足见b.1 |
| M09.c.2（196）诊断接M19 | 同bus；src/cli/SessionInteractionBundle.ts:145–191,286–315 | 不满足：[EV-E08](evidence.md#ev-e08)共享bus被子runtime关闭；全统一追踪另证据不足 | E composition拥有共享bus；子effect卸载及主hook尾部复验 |
| M17.a.1（346）版本/能力 | modules/protocol.ts:1–532；transport/agentLoopSidecarClient.ts:474–736；server.ts:107–208（全名见后表） | 满足：v2 hello/capability和未公布方法拒绝有静态及协议测试依据 | 不含目标manifest；旧端收据兼容单列MP-5，不宣称新wire |
| M17.a.2（346）generation/身份 | agentLoopSidecarClient.ts:474–1497；protocol.ts:287–455 | 满足：binding/request/operation分开，重连旧binding拒绝有定向证据 | 仅映射/fencing；operation重执行另判b.2，不以requestId作业务幂等 |
| M17.b.1（347）bounded replay/ack | transport/streamReplayStore.ts:1–212；agentLoopSidecarServer.ts:571–665 | 满足：stream有event/byte/TTL上限，ack仅投递游标 | 不含server其他maps；其无界retention另判C-LIFE/UNI-07/E-23 |
| M17.b.2（347）重连投递去重 | agentLoopSidecarServer.ts:210–448；transport/moduleRuntime.ts:22–118,140–399 | 不满足：[EV-E03](evidence.md#ev-e03)实际TCP相同operation可执行两次 | E admission依据旧状态重放/拒绝；C/D业务owner核对副作用；覆盖terminal/unknown/过期 |
| M17.c.1（348）向原owner核对 | agentLoopSidecarClient.ts:610–736；transport/sessionOperationLedger.ts:1–389 | 证据不足：status/ledger/reconcile入口存在，但无通用业务事实协调成功证明 | E保留原operation，A/B/C/D按事实owner查询；不自动重execute；已知普通错误分类见c.2 |
| M17.c.2（348）失败/unknown传递 | agentLoopSidecarClient.ts:610–736；turn/TurnRunner.ts:320–341,584–607 | 不满足：[EV-E01](evidence.md#ev-e01)8/8原断言失败，unknown转确定error | E传typed unknown、A/M03不造终态；真实transport部分成功/恢复后共同复验 |
| M19.a.1（384）correlation | runtime/observation/RuntimeObservation.ts:1–173；src/sandbox/SessionExecutionTracking.ts:1–108 | 不满足：[EV-E20](evidence.md#ev-e20)generic实体丢project/workspace；局部显式correlation通过不能覆盖 | E定义/传递scope，D execution源提供真实身份；跨project同session查询复验 |
| M19.a.2（384）producer/span | RuntimeObservation.ts:67–173 retain/release/child/remote | 不满足：[EV-E25](evidence.md#ev-e25)共享producer序号但owner计数分裂、提前ended | E共享owner屏障；复验child/remote与同对象control、delivery尾部 |
| M19.b.1（385）bounded/转发 | ObservationBuffer.ts:1–38；transport/sidecarTransportObserver.ts:1–37；server observation:604–608 | 满足：显式有界队列和身份保留的定向测试 | 限所列传输；端到端所有producer完整性另判c，不把此项当持久成功 |
| M19.b.2（385）落盘/gap | runtime/observation/TraceStore.ts:23–59 flush | 不满足：[EV-E10](evidence.md#ev-e10)await期间新增loss被clear | E sink分离本批/新批loss；真实文件交错、末尾水位、故障后重查 |
| M19.c.1（386）去重/seq/end | TraceStore.ts:98–257；EntityTracking.ts:1–100 | 不满足：[EV-E25/E21](evidence.md#ev-e25)提前end与非scope完整性依据 | E统一scope水位；重复/乱序/多owner及独立session对照 |
| M19.c.2（386）完整性依据 | TraceStore.ts:98–257；EntityTracking.ts query | 不满足：[EV-E19–E21](evidence.md#ev-e19)混scope且错误complete/污染incomplete | E返回真实scope reasons，M20/SDK不重算成完整 |
| M20.a.1（403）范围/能力/权限 | src/cli/traceCli.ts:1–25；TraceStore.ts:98–257 | 不满足：[EV-E19](evidence.md#ev-e19)省略workspace仍聚合完整记录 | E在入口/查询明确唯一scope；非法参数负例只证明解析，不证明隔离 |
| M20.a.2（403）只读来源 | traceCli.ts:1–25；TraceStore.ts:98–305 | 满足：query/格式化只读trace/invocation，不调用业务提交/provider | 限M20已读入口；文件损坏只返回reason，不补写事实 |
| M20.b.1（404）身份关联 | TraceStore.ts:98–257 selection/join | 不满足：[EV-E19](evidence.md#ev-e19)跨workspace相同ID合并 | E索引包含scope，B/C提供原Context/request引用；同ID双workspace复验 |
| M20.b.2（404）missing/gap | TraceStore.ts:98–257 reasons | 不满足：[EV-E10/E21](evidence.md#ev-e10)新增loss遗漏/无关store故障污染；多个文件读错负例仍保留 | E保证收集与消费scope一致；不能只凭若干fail-closed测试通过 |
| M20.c.1（405）可重建 | TraceStore.ts:98–257 reconstructable | 不满足：[EV-E19/E25](evidence.md#ev-e25)混scope/提前ended仍true | E与B/M11、C/M12核对精确内容/来源；fixture provider日志不等真实provider全路径 |
| M20.c.2（405）格式/兼容输出 | src/cli/traceCli.ts:1–25；TraceStore.ts:259–305 | 满足：CLI text/json透出query结果，不在格式层推造另一完整性 | 限当前trace CLI；generic SDK查询缺失另见C-QUERY，不推导SDK通过 |
| M21.a.1（422）实际generator退出 | scope/AgentHandle.ts:244–372；src/agent/session/createAgentSession.ts:192–245 | 不满足：[EV-E11](evidence.md#ev-e11)handle释放未接Session/Loop/title owner | E handle装配、A Session/TurnRunner共同闭合；真实factory关闭/rollback/替换复验 |
| M21.a.2（422）release/idle | AgentHandle.ts:300–372；src/gateway/SessionRouter.ts:327–369,421–452 | 不满足：[EV-E11](evidence.md#ev-e11)scope disposed不证明后台任务/Loop/writer已释放 | 区分activeRuns清空与资源树排空；父子continuable及one-shot分别复验 |
| M21.b.1（423）host final/queue | src/gateway/client/InProcessGateway.ts:1785–1796；GatewayTurnCompletionFence.ts:1–47 | 不满足：[EV-E04/E12](evidence.md#ev-e04)post-turn throw跳过释放/已知final被尾错覆盖 | E队列/SDK保留业务终态，A确认原提交；callback sync/async分别复验 |
| M21.b.2（423）drained/detached | InProcessGateway.ts:1–3601 finally；AgentHandle.ts:244–372 | 不满足：[EV-E04/E25](evidence.md#ev-e25)释放未达/producer先于外层delivery结束 | E分别确认pump/producer/lease，不以terminal帧代drained；真实非合作取消证据不足保留 |
| M21.c.1（424）events/lease | src/gateway/run/RunRegistry.ts:110–310；InProcessGateway.ts:2475–2495 | 不满足：[EV-E06/E12](evidence.md#ev-e06)durable缺序/投影终态错误；worker12/12只认证列出局部 | E负责Registry mutation和Gateway投影；原文件读/第二实例/迟到event共同复验 |
| M21.c.2（424）外部/恢复 | packages/sdk/src/client.ts:794–817,968–2025,3450–3470；RunRegistry.ts:1–310 | 不满足：[EV-E05/E06/E12/E26](evidence.md#ev-e26)scope/gap/终态/初始化停止缺口 | E SDK与Gateway两端；默认/显式project、分页、重连、close/abort/restart逐项复验 |

### MP现行七条通信语义

| 条款 | 实现/覆盖 | 四态判定与限制、双方复验 |
| --- | --- | --- |
| MP-1 hello/capabilities、逻辑/请求身份 | protocol:1–532；client:474–1497；server:107–448 | 满足：握手/字段角色已有协议测试；不覆盖C-MANIFEST目标 |
| MP-2 stream去重/resume/ack | replay:1–212；client:474–1497；server:571–665 | 满足：所审流游标/ack局部合同；不把ack当保存。业务operation重执行为MP-7反例，不能混同两种去重 |
| MP-3 host方法广告/禁止未公布调用 | dispatcher:72–219,437–482；host ports各全文见后表 | 满足：方法门禁/无能力拒绝定向证据；C/D领域执行规则由各自owner负责 |
| MP-4 observation协商/保身份/限额/gap/旧端 | protocol:1–532；observer:1–37；RuntimeObservation:1–173；TraceStore:23–59 | 不满足：协商与有界转发局部通过，但E-10/E-25使gap/end不可靠；E修后与C/D源共同复验 |
| MP-5 收据能力与旧端保存兼容 | client:1–1812；dispatcher:1–648；TurnRunner:1–961 | 证据不足：新收据/legacy分支已读且93项局部覆盖，冻结旧端真实两种协商装配共同证据不足；A保留业务entry+receipt同写，E不能只见host端口就跳过旧事件保存 |
| MP-6 canonical steer与applied分离 | modules/steer/HostSteerCommit.ts:1–58；SteerLifecycle.ts:1–32；turn/TurnSteerDelivery.ts:1–77 | 满足：限所审host保存/应用/确认路径，定向重复确认和receipt测试；B/M10、A/M04仍拥有持久/Context两端，不认证所有崩溃恢复 |
| MP-7 原owner核对/unknown/禁止重做 | client:610–736；server:210–448；TurnRunner:320–341,584–607 | 不满足：E-01/E-03；E传输与A/B/C/D原owner共同复验，observer completed不得裁决业务 |
| MP-尾段 观测不进业务write chain/缺尾降级 | RuntimeObservation:1–173；TraceStore:1–305 | 不满足：普通失败隔离有局部对照，E-25提前ended仍错误完整；E-10新增loss丢失不被该对照覆盖 |

### X01–X15范围与双方责任

来源MG:137–152,162–176。非E主责的边是**不适用E独立审结**，交接双方保留，不表示规则本身不适用。当前README核对仅证明职责匹配；未把任何他组局部PASS当联合签认。

| 边 | E四态/责任 | 两端/确认、重试与复验条件 |
| --- | --- | --- |
| X01 | 不适用；A主责，B/M05接收 | M01→M02→M04→M05；A确认保存，B应用；E不重接纳输入 |
| X02 | 不适用；B主责 | M07→M05/M06；effects由B解释，不由E代裁控制 |
| X03 | 不适用；B与A/M04 | 压缩预留/保存/应用，E仅M17序列化边；不能声称压缩迁移通过 |
| X04 | 不适用E独立审结；B/M11与C/M12 | E提供M17绑定与M19/M20来源查询，准确请求由B/C确认；C-REBUILD保留E缺口 |
| X05 | 不适用；C主责M12/M13 | E只投影usage，不另结算；不采用SDK结果作为账务确认 |
| X06 | 不适用；D主责M15/M14与B/M16 | E传权限/工具调用及signal，D确认授权/执行排空；E-01涉及终态共同复验 |
| X07 | 不适用E独立审结；D/B事实→A/M04 | execution fact与model message两种记录分别确认；E传receipt不重存 |
| X08 | 不适用；B/M16与A/M04 | pending/结果仲裁由B，A保存；E不从observer推断补偿 |
| X09 | 不适用E独立审结；B/M10与A/M04/M05 | E所审host port满足MP-6局部，跨重启由A/B核对；不代签 |
| X10 | 不满足；E/M09 ↔ A/M02/M03、B/M07 | hostLifecycleRuntime:39–53→dispatcher:421–435→LifecycleRuntime:1–89/HookRuntime:116–335；调用方触发/接收block/throw，E执行，不自动retry；E-02/E-08/E-09/E-22；补全scope invocation/取消/旧代及诊断源 |
| X11 | 不满足；B/M06→A/M03/M04→E/M21 | client:610–736→TurnRunner:320–341,584–607→Handle:244–372；A保存一次，E等实际退出；E-01/E-11，unknown不得finalize，清理不覆盖主结果；两端复验保存次数/占用时序 |
| X12 | 不满足；E/M17 ↔ A/B/C/D业务owner | client:1–1812/server:1–830/dispatcher:1–648/ledger:1–389；binding/request只管传输，事实由原owner核对；E-01/E-03/E-07/E-18/E-23；禁止unknown自动execute；真实TCP重复/EOF、status/replay、owner副作用各自确认 |
| X13 | 不满足；各owner→E/M19→E/M20 | RuntimeObservation:1–173→TraceStore:1–305/EntityTracking:1–100→traceCli:1–25；原owner建事实、E保ID/副本/reasons，query不修事实；E-10/E-19–E-21/E-25；补scope、gap、水位及精确内容联合复验 |
| X14 | 不适用E独立审结；A/M18↔M03 | E提供Handle/storage/SDK投影边；E-11迟到title与A共同责任，原产物/metadata提交由A确认；不因本地证据代审全部M18 |
| X15 | 不满足；E/M21.a→M21.b/c，A/Session提供generator | Handle:244–372→fence:1–47/InProcessGateway:1–3601→Registry:1–310/SDK:1–4019；generator、delivery、Registry各自确认；E-04–E-06/E-11–E-14/E-26，禁止尾部重写已知终态；drained/detached、旧run、新generation和初始化停止分别复验 |

### UNI-01–08当前四态（56格）

来源ME:126–141；具体owner、状态/写入、装配、查询、buffer及释放位置沿用后方“模块内部维护卡”和逐文件表。本表替代历史partial/FAIL/pending的当前判定，不删除旧表。`证据不足`包括所列范围外联合证明尚缺，不意味着代码未读；不以已确认反例以外的推测新增finding。

| 模块 | UNI-01 | UNI-02 | UNI-03 | UNI-04 | UNI-05 | UNI-06 | UNI-07 | UNI-08 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M09 | 满足：触发/执行/提交owner分开 | 不满足：E-08诊断截断 | 满足：所读effects只交owner | 不满足：E-08共享bus拥有权 | 不满足：E-02旧句柄删新代 | 证据不足：统一实体诊断查询 | 不满足：E-02/E-22注册/drain | 不满足：active投影/取消反例 |
| M17 | 满足：传输/原业务owner分开 | 证据不足：全owner同sink联合 | 不满足：E-01/E-03 | 不满足：目标manifest/等价记录与必需校验缺失，MF-01–11 | 不满足：E-03同operation重做 | 不满足：E-01状态映射 | 不满足：E-07/E-18/E-23 retention/drain | 不满足：TCP重复/EOF反例 |
| M19 | 满足：观测不拥有业务提交 | 不满足：E-10/E-25 loss/end | 满足：所读sink只存副本 | 不满足：E-20进程store丢scope | 不满足：E-20/E-25身份/owner | 不满足：E-19/E-21 | 不满足：E-10/E-21完整性状态 | 不满足：跨scope/水位反例 |
| M20 | 满足：一次只读关联 | 满足：所读入口消费M19，不另emit | 满足：无补写/调用provider | 证据不足：全部持久source版本 | 不满足：E-19跨workspace | 不满足：E-19/E-25伪完整 | 满足：per-query索引无历史权威 | 不满足：省略scope反例 |
| M21.a | 满足：Handle运行占用与提交分开 | 不满足：E-25 child/remote尾水位 | 满足：所读Handle不另存turn_result | 不满足：E-11 factory遗漏owner | 证据不足：全父子恢复代次 | 证据不足：通用Handle历史未接入 | 不满足：E-11 Loop/writer/title | 不满足：生产factory释放反例 |
| M21.b | 满足：交付fence与业务结果分开 | 不满足：E-04跳过尾部释放 | 不满足：E-12结果投影改分类 | 不满足：E-14/E-15资源装配 | 证据不足：所有late run/代次窗口 | 不满足：E-12 live/durable | 不满足：E-04/E-13/E-16/E-24 | 不满足：真实WS/释放链反例 |
| M21.c | 满足：Registry只拥有外部run投影 | 不满足：E-20/E-21 entity scope | 不满足：E-12兼容终态覆盖 | 不满足：E-20共享store无scope | 不满足：E-05/E-06 | 不满足：E-05/E-06/E-12 | 不满足：E-26迟到listener | 不满足：SDK+Gateway/文件反例 |

满足项均仅认证所列E端代码责任；不把这些格合成模块PASS。证据不足的补证责任：UNI-02/08由各事实owner与E注入同sink并查两个来源；UNI-04由E装配与B/C/D提供能力/生命周期声明；UNI-05/06由A持久事实及E投影联合验证恢复/隔离；UNI-07按各模块本地状态的scope/retention/drain复验，不能用目录清单代替。

### 四生命周期场景当前四态（28格）

来源ME:199–211。已知反例直接不满足；仅没有长期service的CLI卸载可判不适用。每个证据不足格的具体缺证与条件见EV-ENV和紧随其后的限制表，不能因无环境降为不适用。

| 模块 | 初始化缺失/失败 | 运行断连/取消/能力失败 | 主动卸载 | 替换 |
| --- | --- | --- | --- | --- |
| M09 | 证据不足：全部激活失败回滚的运行证据；required/optional声明缺失另已判不满足(MF-06) | 不满足：E-09 serial后续接纳 | 不满足：E-08/E-22共享bus/async drain | 不满足：E-02旧代registration |
| M17 | 证据不足：完整deployment构造失败回滚；握手拒绝已证 | 不满足：E-01/E-03/E-07 | 不满足：E-18 EOF/在途未收口 | 不满足：E-03旧operation、E-23终态retention |
| M19 | 证据不足：所有源实际装配的缺sink标记 | 不满足：E-10 loss记录 | 不满足：E-25提前ended/E-10 flush | 不满足：E-25 child/remote owner分裂；默认Gateway同对象未证触发 |
| M20 | 满足：禁用/缺config明确unavailable，非法selector拒绝 | 不满足：E-19省略workspace聚合；其他读错负例保留 | 不适用：一次只读命令无长期owner/dispose，不要求虚构service | 证据不足：持久source版本/旧兼容切换 |
| M21.a | 不满足：E-11未发布Handle/Loop回滚 | 证据不足：真实非合作资源实际退出；局部consumer close已证 | 不满足：E-11正式factory和父子释放 | 不满足：E-11 Router两代Loop/writer遗漏 |
| M21.b | 不满足：E-15/E-17 lease/storage回滚 | 不满足：E-13等待消费/ack；E-24 stream未消费lease | 不满足：E-04/E-14/E-16 | 不满足：E-14旧generation标disposed仍可接单 |
| M21.c | 不满足：E-26停止初始化后迟到服务/submit | 不满足：E-06/E-12 gap/终态 | 不满足：E-26 non-strict close迟到MCP | 不满足：E-05/E-06/E-12重读/恢复投影；完整服务handoff证据不足 |

### 静态漏读与外部缺证的处置

后方“partial/未审”“下一步实际缺口”是分批历史，不再直接当当前未读清单。已补齐client:1–4019、hook-server:1–403、mcp-server:1–259、runtime envelope:1–126/domain validators:1–694、formal fixture:1–287/public-host adapters和model registry的记录均保留；后续小节已逐函数/行覆盖其遗漏。E-25已经处置producer水位原pending，E-26已经处置SDK初始化await窗口。当前未声明逐行读完所有外部provider实现：M12由C、M14/M15/execution world由D、M04持久内部由A、M05/Loop插件内部由B负责；E已读装配、调用/释放及错误映射，两端共同确认缺失明确保留。不能把这些delegate全文随入口自动计入E。

| 仍缺证的具体范围 | 已有尝试/限制及影响 | 责任与重验条件 |
| --- | --- | --- |
| manifest完整字段/必需校验；M09全scope一次、M17各stage失败回滚 | 前者已静态确认不满足，见MF-01–11；后两者缺全触发/故障窗口动态证据 | E装配与各owner补记录及验证；M09.a.2和生命周期运行缺证仍为证据不足，不能用它们稀释已确认的manifest差距 |
| 两源同sink、全部projection/media快照+增量、旧插件/持久版本迁移 | 已读源/mapper且有多批正常/负例；并未覆盖全部实现/冻结版本组合 | 各owner供冻结样例、版本和输入边界，E核对scope/ID/reasons和结果；当前C-ACT/C-EXT与指定UNI格证据不足 |
| 正式Gateway delete磁盘副作用路径/真实非合作provider全树停机 | createLocalGateway:1128–1146等代码已读；只准写四文档，未执行真实目录删除；memory callback不是正式文件删除 | E与A/M03/C/M12/D provider在另行允许的隔离工件中验实际资源/进程退出；此处是动态缺证，不是代码漏读或产品通过 |
| dirty源码与built全传递依赖一致 | built子进程2/2及8个内存转译比对仅局部；本组未构建共享dist | 有权构建方提供完整一致产物后复验；源码和built结论分开 |
| SDK entities source/export和通用durable cursor | 源码/dist缺失，collection退出1，ME明确现状；不能归因loader环境 | E SDK与D execution实体兼容端实现目标后复验capability/export/query/reasons；当前不满足目标 |
| Linux/provider/cgroup/部署/缺sandbox规范/旧AR | 原始尝试见EV-ENV；有真实provider/nsjail局部PASS，LIFE/cgroup FAIL，部署未执行；指定规范/旧原台账missing | D隔离/C模型/E装配分别负责；取得规范、授权环境和旧台账再补证，不等待修复才完成条款审查 |


10-18 M21.b/c Gateway dialog, attachment, permission and elicitation coverage：生产文件按实际 EOF 全文覆盖：`GatewayAttachmentTurnComposer.ts:1–295`、`UploadStore.ts:1–466`、`projectFiles.ts:1–180`、`GatewayPermissionBus.ts:1–179`、`GatewayElicitationChannel.ts:1–221`、`AsyncTranscriptStorageAdapter.ts:1–478`、`AsyncQueue.ts:1–59`，以及相邻 ports、registries、stores、commands、model catalog、project registry、hook projection、permission/elicitation channel/bus 文件。源码定向批次为 `55 tests / 55 pass / 0 fail / 0 skipped`，覆盖 attachment/upload/project/model/permission/elicitation/durable dialog/lease ownership。该批只提供 deterministic/local evidence，不关闭 E-04/E-13/E-16、SDK entity 缺失或 X10/X11/X12/X13/X15 整体门禁。未修改生产代码、测试、依赖或产物。
10-18 M21.a/X11 session and turn ownership coverage：生产文件按实际 EOF 全文覆盖：`src/agent/session/AgentSessionEventRecorder.ts:1–602`、`AgentSessionState.ts:1–57`、`AgentTurnInbox.ts:1–164`、`ManualCompactionController.ts:1–268`、`SteerMailbox.ts:1–200`；`src/agent/turn/HostTurnUnitRuntime.ts:1–86`、`InputAdmission.ts:1–16`、`TurnEnvironment.ts:1–27`、`TurnInputProcessor.ts:1–39`、`TurnSteerDelivery.ts:1–77`、`permissionOverrides.ts:1–32`。Source-mode batch `78 tests / 78 pass / 0 fail / 0 skipped` covers durable FIFO admission/restore/discard, host unit ordering and failure continuation, manual compaction standalone/replacement/abort/restart, steer claim/ack/failure, isolated turn environment, permission overrides, model session state, and metadata/title persistence and reopen. This closes only local deterministic contracts; production Session/TurnRunner/Loop disposer ownership (E-11), live/durable terminal consistency (E-12), Gateway ack failure (E-13), and X11/X15 end-to-end acceptance remain open. No production/test/dependency/dist/deployment files were modified.

历史覆盖状态（以下保留原分批表述，当前审查处置见前部矩阵）：行号对应 dirty 工作树读取时版本。`已读` 表示函数/闭包/finally 已检查，不代表行为验收 PASS。大型合并输出曾截断的区间当时列partial，后续实际补读区间另记，不能用文件清单补齐。

## 已读核心范围

以下路径以仓库根为基准。

| 模块 / 文件 | 已读范围及符号 | 静态判断 / 行为边界 |
| --- | --- | --- |
| M19 runtime/observation/RuntimeObservation.ts | 1–173；types/validator、class 67–154 全部方法、observeGenerator 157–173，含 generator finally drain | producer sequence/loss 共享；child retain 的 owner 计数仍需实际调用方证明 |
| M19 runtime/observation/ObservationBuffer.ts | 1–38；构造、emit、snapshot | 有界记录/gaps/historyLost；不是业务 owner |
| M19 runtime/observation/EntityTracking.ts | 1–100；validator、store ctor/emit/flush/query | 内存实体试点；只接纳 entityChange；E-20：query 只按 sessionId，记录不保留 project/workspace scope；E-21：query 在 session 过滤前共享全 store 的 conflict/overflow/sequence reasons，污染无关 session 的 completeness；TRACK-01/02 不关闭 |
| M19/M20 runtime/observation/TraceStore.ts | 1–305；scope、sink 23–59、project 61–83、factory 85–96、query 98–257、helpers 259–305 | E-10：flush 等待 integrity 写入时新增 overflow 范围被 clear；capacity=1 还可丢失 producer.ended watermark，query 保守返回 incomplete/producer_end_missing；E-19：省略 workspaceId 会跨 workspace 合并同 session/turn，且可错误返回 complete/reconstructable；未证明虚假可重建以外的业务数据损坏 |
| M20 cli/traceCli.ts | 1–25 全部 | 只读 query；源码 CLI 实进程已执行，built 未验 |
| M09 agent/modules/lifecycle/hostLifecycleRuntime.ts | 1–88 全部；dispatch 39–53，validate 64–80 | 逐项顺序调度；payload 顶层验证；hook 闭环未全验 |
| M09 agent/loop/plugins/builtin/hostAdapters.ts | 1–76 全部；生命周期闭包 10–27、StopFailure、tool-results | 输入克隆与 signal 映射；不据此证明所有 scope 精确一次 |
| M09 agent/lifecycle/lifecycleUnits.ts、ordering.ts | 1–56、1–22 全部 | 单元定义/顺序；调度调用方另审 |
| M09 lifecycle/runtime/LifecycleRuntime.ts | 1–89 全部 | HookRuntime wrapper 与 effects 转消息 |
| M09 extension/hooks/execution/HookRuntime.ts | 1–339 全部；dispose 94–114、run 116–128、active 130–209、async 211–227、match 229–248、execute 250–274、effects 283–335 | executors/AsyncHookRegistry 已读；E-02 replacement 失败；E-09 取消后仍执行后续 callback；E-22 dispose 先释放 async registry 导致在途 async declaration 注册抛错，不能完成 unload/replacement/取消认证 |
| M09 src/extension/hooks/events/HookExecutionEventBus.ts | 1–99 全部；subscribe、emit、dispose 与 subscription getter/handle/dispose | 精确句柄释放；同步 subscriber 和错误观察器异常分别隔离；不是持久事实或共享追踪替代 |
| M09 agent/loop/lifecycleDispatch.ts | 1–69 全部 | scope/stage 输入映射 |
| M21.a agent/scope/AgentHandle.ts | 1–446 全部；submit 73–93、followup 99–125、maintenance 137–164、compact 167–175、dispose 244–298、pump 300–362、release 364–372、helpers 374–446 | generator finally 排空/释放；dispose mock 通过，四场景不齐 |
| M21.a agent/scope/AgentRuntimeScope.ts | 1–357 全部；root/child service registration 93–224、dispose 226–292、owned effect 294–327、service ownership 329–357 | child inherits leases; owned lifecycle/tool/context/prompt/provider disposal; child-first scope teardown. agent-runtime-scope17/17 pass; production resource tree and replacement remain pending |
| M21.a agent/scope/ScopedServiceRegistry.ts | 1–338 全部；token/register/replace/acquire/run/dispose 1–214、registration lifecycle 216–338 | generation and lease counters, stop/drain/dispose, replacement previousDisposed; no hidden second owner shown in read |
| M21.a agent/scope/AgentScopeLiveEventBus.ts | 1–194 全部（10-19 按 EOF 校正旧 177）；subscribe/publish/dispose/drain and ancestor propagation | volatile ancestor delivery, subscriber error isolation, in-flight drain; no replay/persistence by design; tests cover 17 scope cases |
| M21.a src/agent/scope/AgentFactoryProvider.ts、src/agent/scope/AgentRegistry.ts | 1–170、1–108 全部；publication transaction、setup/replace/remove、rollback、provider drain/dispose | publication remains unpublished until setup/commit; replacement keeps exact handle identity and waits previous disposal; focused factory/registry cases pass, but this does not prove the production Gateway resource tree is wired to every handle owner |
| M21.a src/agent/sub/SubagentContinuationManager.ts、src/agent/sub/SubagentContinuationPort.ts | 1–762、1–48 全部；start/followup/cold resume、parent authorization、child-first drain、settlement、rollback | manager owns continuable child handles and provider preparation is detached; 24 focused continuation cases pass, while real provider and full project shutdown/replacement remain unverified |
| M21.a src/agent/sub/SubagentDescriptor.ts、src/agent/sub/SubagentDescriptorPersistence.ts、src/agent/sub/SubagentProvider.ts、src/agent/sub/SubagentRuntimeComposition.ts | 1–137、1–37、1–152、1–227 全部；descriptor validation/persistence、provider capability boundary、child scope/tool/prompt composition | descriptor version and parent identity are validated; child scope owns its registry/context as configured; static ownership is clear, but no real provider or full parent resource-tree acceptance follows |
| M21.b gateway/client/GatewayTurnEventCoordinator.ts | 1–60 全部，旧 run sink 清理 guard 47–49 | 单项注入测试通过 |
| M21.b gateway/client/GatewayTurnCompletionFence.ts | 1–47 全部 | 结果确认和 pump drain 分离；5 项测试通过，测试体1–157已补齐；fixture不证明真实provider |
| M21.c gateway/run/RunRegistry.ts | 1–310 全部；key/liveness、锁 110–156、init 158–182、persist 184–194、mutate 196–209、accept 211–234、append 236–264、get/events 266–283、orphan 285–310 | 既有 loader 重跑的 12 项含真实 worker 并发、owner 退出/活跃交接通过；本轮直接重跑为 14/17（3 项因 worker 仅有 `.ts` 而非测试 spawn 的 `.js` 受环境/构建前置阻断）；不是整台 Gateway 崩溃恢复验收 |
| M17 agent/modules/transport/operationLedger.ts | 1–89 全部 | interface，不等于持久实现验收 |
| M17 agent/modules/transport/streamReplayStore.ts | 1–212 全部 | event 上限、终态 TTL；可控时钟 probe 在 TTL 后返回 `CURSOR_EXPIRED` 并删除 replay stream，但 server 的 operation/request/delivery maps 不联动清理，E-23 仍 open |
| M17 agent/modules/transport/sidecarTransportObserver.ts | 1–37 全部 | observer 非业务事实 |
| M17 src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts | 1–237 全部 | source-level 子进程清理路径；源码 child 正常链路已验 |
| M17 src/agent/modules/transport/tcpAgentLoopSidecarConnection.ts | 1–204 全部 | socket close 与 operation drain 不混淆 |
| M17 src/agent/modules/transport/tcpAgentLoopSidecarServer.ts | 1–81 全部 | 实际 TCP gate 探针：close 返回时在途 Loop 未 abort/未结束，放行后继续结束；该类只拥有 socket，完整 operation 卸载仍 pending |
| M17 agent/modules/transport/agentLoopSidecarServer.ts | 1–830 全部；serve 107–208、execute 210–448、host call 486–535、resume 571–602、observation 604–608、ack 610–627、delivery 629–665、close 667–671、helpers 673–830 | capabilities/resume/status/abort/terminal selected cases 5/5；终态分类 focused suite 20/20（failed/cancelled/result_unknown/deadline/replay/pending call）；EOF 后 active execution 不被 abort，serve 250ms 仍 pending（E-18）；E-07 accepted/terminal delivery failure leaves running or retained request/delivery state and can surface unhandled rejection；E-23 生产20项 completed retention，另有 failed/cancelled/result_unknown 矩阵均保留 request/delivery/replay state；delivery failure 后后续 operation 可运行但 request/delivery/replay retention 不清理；server dispose/active drain 不齐；未判通过 |
| M17 src/agent/modules/capability/{adapters.ts,durableToolPort.ts,executionDeadline.ts,hostPlanTodoModuleHandler.ts,hostPlanTodoPort.ts,hostToolPort.ts,toolSchedulerAdapter.ts} | 1–3、1–24、1–34、1–95、1–161、1–469、1–23 全部；permission-aware batching、host capability execute/list/refresh、plan/todo validation、deadline budget、durable tool recording | capability/plan-todo/adapter 窄套件覆盖并行/顺序、batch identity、result_unknown、permission gate、deadline 与 snapshot validation；局部 62/62；仍不替代 E-01/E-03/E-07 的真实 owner/transport 验收 |
| M17 src/agent/modules/context/{durableContextRuntime.ts,hostContextRuntime.ts}、events/hostAgentEventBridge.ts | 1–125、1–110、1–61 全部；durable wrapper/unwrap、compaction recording、advertised host operations、ordered volatile event bridge | 62/62 窄套件覆盖 required/optional context methods、serialization、compaction projection、ordered non-terminal event delivery；event bridge failure is swallowed by design，未证明跨进程 durable event acceptance |
| M17 src/agent/modules/llm/{accountingModelInvokerPort.ts,durableModelInvokerPort.ts,hostModelInvokerPort.ts,hostModelModule.ts,hostModelServices.ts,routerModelInvokerAdapter.ts} | 1–83、1–23、1–328、1–79、1–56、1–94 全部；prepare/materialize/stream/close/settle、accounting、router decision/attempts、host metadata/routing/auxiliary composition | model-port/adapter/default-factory 局部 73/73；prepared request identity、canonical response validation、pulled stream close、repeated settlement 与 provider accounting 有证；materialize_prepared_request/settle_invocation 不携带 AbortSignal，属于提交后/重物化取消语义未闭合边界，不据此新增 E finding |
| M17 src/agent/modules/permission/{durablePermissionAudit.ts,hostPermissionDecisionPort.ts,hostPermissionModeState.ts}、steer/{HostSteerCommit.ts,SteerLifecycle.ts,applySteerMessages.ts}、turn/hostTurnCallbacks.ts | 1–102、1–95、1–77、1–58、1–32、1–20、1–130 全部；session-scoped audit/permission response validation/plan mode state/steer commit receipts/turn callback validation | 62/62 局部套件覆盖 malformed response、receipt identity、unknown commit、duplicate confirm、permission mode transitions、steer durable-before-apply 与 turn method gating；生产取消/断连/跨进程恢复仍由 E-01/E-18/X12/X15 门禁约束 |
| M17 agent/modules/protocol.ts | 1–532 全部；method readers、wire types、validator 287–404、helpers 406–455、ports 458–532 | observation schema 与 execute/control 分离；CONTRACT-01 不关闭 |
| M17 src/agent/modules/transport/AgentLoopDeploymentProfile.ts、src/agent/modules/transport/agentLoopExtensions.ts、src/agent/modules/transport/agentLoopModelStateProjection.ts、src/agent/modules/transport/sidecarHostModulePorts.ts、src/agent/modules/transport/sidecarToolContext.ts、src/agent/modules/transport/sidecarTurnComposition.ts | 1–162、1–94、1–74、1–231、1–200、1–98 全部；profile selection、extension parse/bind/dispose、model-state projection、turn identity/context and handler composition | source boundary keeps host-owned capabilities outside the transport; 10-18 focused profile/extension cases pass, but sidecar lifecycle failures and real-provider acceptance remain unchanged |
| M17 src/agent/modules/transport/index.ts、src/cli/AgentLoopDeploymentProfile.ts、src/cli/pilotdeck-agent-loop-sidecar.ts | 1–122、1、1–46 全部；公开 transport exports、CLI factory/profile re-export、factory-path loading、stdio/TCP selection、port validation与server启动 | export surface 与 CLI wiring 保持 sidecar/client/server/ledger 的模块边界；CLI 仅启动 transport owner，不拥有业务终态；部署/child exit/EOF drain 仍受 E-01/E-07/E-18 约束 |
| M17 src/cli/pilotdeck-agent-loop-default-factory.ts | 1–898 全部；createSidecarExecution、host module capability composition、metadata/seed/plugin loading、canonical message/media/tool normalization、permission/context/lifecycle/event/turn ports、helpers/validators | sidecar factory 对 malformed host metadata/tool catalog/seed 输入 fail-closed，并把模型、工具、生命周期与事件交回 host ports；本批 stdio/TCP plugin/deployment 22/22 通过，真实 provider 与 active operation drain 未验收 |
| M09 src/extension/hooks/config/matchHook.ts、src/extension/hooks/config/matchHookCondition.ts、src/extension/hooks/config/parseHooksConfig.ts、src/extension/hooks/protocol/events.ts、src/extension/hooks/protocol/input.ts、src/extension/hooks/protocol/output.ts、src/extension/hooks/protocol/settings.ts | 1–23、1–32、1–158、1–58、1–64、1–48、1–58 全部；matcher/condition parsing, persistent hook schema, legacy input projection and output union | invalid persistent callback hooks are rejected and event/type boundaries are explicit; parser coverage is local and does not close E-02/E-08/E-09 or prove every configured scope invokes exactly once |
| M21.b src/gateway/user-dialog/FileGatewayUserDialogStore.ts、src/gateway/user-dialog/HttpGatewayUserDialogStore.ts、src/gateway/protocol/reloadConfigResult.ts | 1–494、1–575、1–35 全部；file/HTTP durable dialog store, leases/claim/settle/recovery, reload response validation | file and HTTP store focused tests pass; these store contracts do not close the production Gateway consume/ack failure in E-13 |
| M21.b src/cli/ProjectAutomationBundle.ts、src/cli/ProjectMemoryMaintenanceController.ts、src/cli/ProjectRouterEventBusProvider.ts、src/cli/ProjectRouterRuntimeBundle.ts、src/cli/ProjectContextStorageBundle.ts、src/cli/ProjectExecutionWorldBundle.ts、src/cli/ProjectMemoryBundle.ts | 1–417、1–109、1–56、1–91、1–38、1–134、1–87 全部；generation start/reload/stop, maintenance scheduling, router/context/execution/memory staging and disposal | automation and router bundle focused cases pass; these provider-selection and local bundle contracts do not prove complete production generation rollback or E-14 owner closure |
| M21.b src/cli/LocalGatewayLifecycleBundle.ts、src/cli/GatewayRuntimeRefreshBundle.ts、src/cli/ProjectRouterRuntimeBundle.ts、src/cli/ProjectSessionRuntimeBundle.ts | 全部实际 EOF；Gateway watcher/config subscription stop, ordered provider teardown, Router shutdown ownership, session lease rollback | lifecycle/refresh/router/session-bundle focused batch 6/6 pass; teardown warnings continue after earlier failures and disposal is idempotent, but production generation/resource-tree failures remain E-14/E-16/E-11 |
| M09 src/extension/plugins/runtime/PluginRegistry.ts、PluginRuntime.ts、PluginReloadPolicy.ts | 全部实际 EOF；generation publication, same-name replacement, contribution leases, staged refresh failure, disposal and late replacement rejection | plugin lifecycle batch 13/13 pass; retired instances wait for leases and failed staging keeps active generation, but this does not close HookRuntime E-02/E-08/E-09/E-22 or prove every configured lifecycle scope |
| M09/M21.b src/cli/SessionInteractionBundle.ts、src/agent/modules/interaction/{durableElicitationChannel,deterministicElicitationAnswerer}.ts、src/interaction/*、Gateway elicitation/permission channels | Session composition and interaction provider paths read through actual EOF; deterministic/Gateway/disabled profiles, scope attach rollback, pending rejection, deadline/abort, reconnect and permission teardown | interaction/lifecycle focused batch 35/35 pass; pending state is locally fail-closed and handles are exact, but shared-bus teardown, Gateway durable ack and cross-process cancellation remain E-08/E-09/E-13/X10/X11 gates |
| M17 src/agent/modules/checkpoint/{hostToolCheckpoint,seedStateProjection}.ts、src/agent/modules/budget/hostModelBudgetPort.ts | 全部实际 EOF；seed/read/write state projection, clone/isolation, allowed-read grants, budget method gating/serialization/response validation | checkpoint/seed/budget focused evidence passes; budget options strip AbortSignal at module boundary, so post-stream cancellation semantics remain X12/X15 open; no independent E finding |
| M21.b/c packages/sdk/src/{embedded,session-store,hook-server,mcp-server}.ts、src/agent/modules/checkpoint/*、session/projection/checkpoint/* | 全部实际 EOF；embedded endpoint sequencing/close, append-only SDK mirror, hosted hook/MCP server lifecycle, checkpoint persistence/fallback | SDK/package/seed/checkpoint batch 32/32 pass; packed SDK real LocalGateway, embedded, MCP and callback-hook paths pass locally, but Gateway remains authoritative and durable gap/scope/live-result issues E-05/E-06/E-12 remain |
| M21.b/c src/cli/SessionMcpRuntimeBundle.ts、src/mcp/* runtime ports/registries、gateway hook projection | 全部实际 EOF；shared/per-session MCP leases, generation replacement, unavailable fallback, global drain, session-filtered hook projection | MCP/hook focused batch 12/12 pass; exact lease/replacement and cleanup contracts are local evidence, not proof of complete production provider drain or X15 durable projection |
| M17 src/agent/modules/transport/{moduleRuntime,streamReplayStore,sessionOperationLedger}.ts、agent/modules/protocol.ts | 全部实际 EOF；operation snapshot/final outcome, sequence/gap handling, stream replay binding/ack/TTL, durable ledger start/accept/terminal/reconcile/recover | protocol/operation/ledger/replay/observation batch 27/27 pass; operation host does not suppress duplicate handler execution (E-03) and terminal maps/replay retention remain E-23/EOF gates |
| M19/M20 tests/agent/runtime/{E-observation-review,trace-store,runtime-subprocess}.spec.ts、src/cli/traceCli.ts | 测试体与 CLI 入口实际执行；producer end/loss, Context/provider join, selectors, correlation/snapshot/disabled, replay/order, built stdio/TCP subprocess | trace/CLI/subprocess batch 21/21 pass; normal and fail-closed query paths covered, while E-10 flush interleaving, E-19 omitted workspace scope, source/built parity and real provider/deployment remain open |

上述路径中 `runtime/` 前缀实际为 `src/agent/runtime/`，其余均以 `src/` 开始；最终维护卡需使用完整路径。

## partial / 未审范围（禁止算满覆盖）

| 文件 | 已读 | 待读 / 待复核 |
| --- | --- | --- |
| src/agent/modules/transport/agentLoopSidecarClient.ts | 1–1812 已补齐 clean 阅读；factory 232–252、runner 254–441、protocol class 474 起、timeline/helpers 1498–1812 | E-01；全行为认证仍失败 |
| src/agent/modules/transport/sessionOperationLedger.ts | 1–389 全部；recover/start/accept/terminal/unknown/reconcile/enqueue/restore/validators/clones | 普通 sessionEvent ledger；不是 host turn_result；E-01 错误传播交界 |
| src/agent/modules/transport/moduleRuntime.ts | 1–403 全部；OperationHost 22–118、Adapter 140–399、snapshot helper 401–403 | accept 并不阻止重执行，E-03；adapter 完整性不由12项协议测试证明 |
| M17 src/agent/modules/events/hostAgentEventBridge.ts、src/agent/modules/steer/{HostSteerCommit,SteerLifecycle,applySteerMessages}.ts、src/agent/modules/turn/hostTurnCallbacks.ts | 1–61、1–58、1–32、1–20、1–130 全部；event bridge serializes volatile host events and swallows delivery failures without changing terminal state; HostSteerCommit deduplicates in-flight/persisted items, freezes receipts/messages, rejects unknown confirmation; SteerLifecycle consumes before-request/before-complete boundaries; turn callbacks validate canonical messages, receipts, steer arrays and advertised methods | `host-agent-event-bridge`, `steer-commit`, `D-dispatcher-drain`, `C-review-boundaries`, `sidecar-turn-composition`, `loop-plugins`, `turn-steer-delivery`, `steer-terminal`, `user-steer` narrow batch `69/69` pass. This is local bridge/commit evidence; cross-process cancellation, EOF drain and durable owner acceptance remain E-01/E-03/E-18/X12/X15 gates |
| src/agent/modules/transport/sidecarPorts.ts、sidecarTurnComposition.ts、sidecarHostModulePorts.ts、sidecarToolContext.ts、AgentLoopDeploymentProfile.ts | 1–91、1–98、1–231、1–200、1–162 全部 | 注入/构造闭包、host policy/state、default/source deployment 已读 |
| src/gateway/client/InProcessGateway.ts | 1–3601全文；本批补1–212、2011–2467、2497–2751、2766–2982、3095–3450；其余既有覆盖，含submit/finally、query/control、capability及SDK validators | E-04/E-12/E-13；respondUserDialog消费后ack失败丢失等待项；控制面的原生业务owner仍在委托端，方法体读完不证明相应业务和完整生产装配验收 |
| src/agent/session/AgentSession.ts | 1–412 全部；constructor/recorder/inbox、submit/compact/queue、lifecycle closure/settlement、dispose/abort/steer/reload/snapshot helpers | dispose委托TurnRunner；工厂handle未调用，E-11；全文件静态覆盖不等于所有分支通过 |
| src/agent/turn/TurnRunner.ts | 1–961 全部；types/constructor、run/runExecution/catch、artifacts finally、状态/标题/建议/metadata、dispose、signal/error helpers | E-01 inner catch 584–607；E-11工厂未调用dispose，迟到标题仍写；direct close失败跳过loop.dispose，释放链未通过 |
| src/agent/session/createAgentSession.ts | 1–245 当前全文重读；sync/async factory、build、rollback、配置资源与 runtimeResources dispose 聚合（旧台账1–248，现按实际EOF更正） | async storage/projection rollback、resume failure 和 elicitation ownership 三项局部通过；E-11 factory onDispose遗漏session/TurnRunner，不能证明全部资源释放 |
| src/gateway/Gateway.ts、src/session/metadata/SessionMetadataStore.ts | 1–102、1–121全部；default factory、Router/Gateway接线；metadata save/restore/reappend/record/merge/clone | 实际createGateway→closeSession复现E-11，关闭后迟到标题新增metadata；loop/title为fixture，writer为生产内存实现 |
| src/cli/ProjectSessionFactory.ts、src/agent/sub/SubagentSessionHost.ts | 1–361、1–289全文；父factory prepare/create/recreate/composeDisposer/dependency merge；子bind/create/inspect/resume/createChild/seed验证/abort helpers | 父工厂将prepared资源释放转交Handle；子manager持有handle，host按父handle身份guard并聚合配置释放；两者未额外装配Session disposer，catch清理诊断不等于成功。E-11及父/子全资源树端到端仍pending |
| src/agent/session/AgentSessionRuntimeBundle.ts | 1–334 全部补读；compose 内 storage/projection/scope/ports/ledger 接线及 catch/dispose | 只释放 owned scope/projection 和 session storage；disposal 用 allSettled 并发，完整生产父子依赖排空仍待证 |
| src/agent/session/AgentSessionScopeBundle.ts | 1–134 全部；compose、createsScope/owned flags、默认 reconnect/subagent registry、ToolRuntime/scheduler 装配 | 注入 provider 默认借用，创建的 registry 拥有 provider disposal；scope 与存储 owner 分开；构造中途失败资源撤销仍待逐分支证明 |
| src/agent/modules/transport/sidecarDefaultModuleDispatcher.ts | 1–648 全部；handlers 72–219、dispose 227–233、turn 292–337、context 350–419、lifecycle 421–435、manifest 437–482、helpers 485–648 | 返回 owner 结果，model iterator return/finally drain 可见；其他组端口行为不据本组通过 |
| src/cli/createLocalGateway.ts | 1–2014全文；本批补1–574、621–669、861–964、1016–1384、1439–1459、1561–2014；复核其余原覆盖区间 | imports/options/policy、boot/register、Gateway各query/control委托、恢复/归档、skills/browser/policy helpers及catch/commit已读；E-04/E-13/E-14；委托端不随此自动算全审，工厂抛错不等回滚完成 |
| src/cli/LocalGatewayBootstrapBundle.ts、LocalGatewayBootResources.ts、LocalGatewayLifecycleBundle.ts | 1–72、1–177、1–89 全部；注册/完整清单校验、commit/rollback、dispose/各步骤错误处理 | rollback 逆序并聚合错误；steady shutdown 先停接单再 drain，单步失败 warn 后继续；7/7 fixture 测试通过，不能证明所有真实资源释放 |
| src/cli/GatewaySubagentRuntimeBundle.ts、GatewaySessionResourceLeaseBundle.ts | 1–100、1–45 全部；构造、disposeResources、add/release/releaseAll | boot 子 agent 依次 manager/providers/agents，lease 逆序且聚合错误；稳态 agents 交 SessionRouter，生产全树仍待验 |
| src/cli/ProjectSessionRuntimeBundle.ts | 1–891全文；补imports 1–99、838–891 user-dialog store/owner helpers，复核638–652生产channel装配 | project/permission/execution/plugin/MCP lease、lifecycle owned=true、attach 与 catch release、filter/deferred/blocked selectors及dialog store/owner可选协议已读；E-13真实默认装配复现；plugin refresh释放lease测试通过；catch 吞清理异常，不能据此宣称资源释放成功 |
| src/cli/ProjectRuntimeRegistry.ts | 1–1980全文；本批补1–349、456–489、751–1349、1388–1980，复核其余区间；含constructor/factory、disposal/generation/reload、dialog、SDK state/settings/MCP/usage、resolve/build、policy/recovery/subagent helpers | E-13 ack失败传播至已消费live答复；E-14包内未释放却finally标disposed；factory/generation和两类状态owner已登记，全部动态分支及完整stop/drain仍未验收 |
| src/cli/ProjectRuntimeResourcesBundle.ts | 1–440全文；options/partial resources、stage各provider、session execution generation、memory、dispose/cache/聚合 | E-14同步disposer throw在allSettled数组求值时短路，后项world/model/memory未调用；async reject对照继续释放。E-15 marker写失败后未release执行lease，同session恢复文件后仍conflict；各stage回滚与并发初始化仍待验，不据全文阅读关闭 |
| src/cli/ProjectModelRuntimeBundle.ts、ProjectExecutionWorldBundle.ts、ProjectRouterRuntimeBundle.ts、ProjectMemoryBundle.ts、ProjectContextStorageBundle.ts | 1–71、1–134、1–91、1–87、1–38全文；各stage/dispose及provider选取、tool binding、router health/state、memory lifecycle | ModelRuntime兼容注入生命周期由caller保留，provider registry由bundle拥有；execution world借tool closure、Router仅own shutdown、memory精确disposer、Context bundle只选provider。E-14上层可跳过这些owner；不能宣称各provider完整实现均审完 |
| src/router/session/RouterSessionCustomRouterPort.ts、src/model/providers/ModelInvocationProviderRegistry.ts | 1–91、1–316全文（按实际EOF校准）；custom router registration/release/lookup/clear/dispose，model registry register/replace/unregister/acquire/stream/complete/getters/dispose/retire/drain/native facade | custom-router公开同步dispose，旧registration identity guard；model registry停止新调用与stream lease独立。本批E-14保留registry在外层disposed后仍可stream；传递provider本体未真实网络验收 |
| src/agent/sub/BackgroundSubagentRuntime.ts | 1–122全文；start/get/list/stop/stopAndWait/shutdown及done catch/finally | E-16：外层先等subagent provider drain，后续Registry.shutdown的abort不可达；公开stop-task实际解除停机。shutdown只abort不await done，项目直接卸载/替换的完整尾部仍待验 |
| src/agent/sub/OneShotSubagentPort.ts、SubAgentSession.ts、SubagentProviderRegistry.ts | 1–545、1–457、1–473全文；fork/background/observer/lifecycle/sidechain/timeout；provider选择、sidecar运行与finally资源树；named register/replace/start/prepare/dispose、lease及JSON校验 | E-16后台child持有run lease，外层drain不主动abort；子run正常finally确实dispose loop/runtime/MCP/scopedRuntime，不能直接套用父Session E-11。真实provider/observer停机/项目替换等行为仍pending |
| src/gateway/user-dialog/GatewayUserDialogChannel.ts、GatewayUserDialogJournal.ts、GatewayUserDialogStore.ts | 1–264、1–131、1–92全文；四种request、persist/settle/cancel/poll/owner lease；journal record/remove/recover/clear/read/write及store公开协议 | E-13：onSettled先删journal/store，ack失败后未resolve，abort找不到bus entry；recovery-only store为明确支持的公开配置。四类直接生产 channel probe 均复现答复失败后 native Promise pending 且 bus entry 已消费；owner claim 失败则 Promise 明确 reject、bus 不注册但 journal 保留，作为 recovery/lease 关闭条件，不新增 finding |
| src/tool/builtin/requestUserInput.ts | 1–101全文；schema/opt-in、execute await channel、signal传递、cancel与空值错误、tool result | E-13真实工具等待未结束；此处仅验证input，select/confirm/form未逐个故障复验 |
| src/gateway/SessionRouter.ts | 1–582 全部；getOrCreate/replace、project pause/close、turn/maintenance admission、steer/abort/close、查询、shutdown、sweep/eviction与helpers | stop-new、等 pending creations、evictions/factory、agents.dispose 分别排空；六个close/shutdown/replacement测试通过局部，session/child是fixture；生产 publication probe 显示同一 sessionKey 跨不同 projectKey 复用同一 handle 且保留首次 context，project scope 仍依赖上层 sessionKey 唯一性；完整生产session/router旧scope替换未证 |
| src/cli/GatewayRuntimeRefreshBundle.ts | 1–160 全部 | attach/dispose/reload 与 afterTurnCompleted async 默认实现；同步 E-04 探针不冒充默认实现失败 |
| src/cli/SessionInteractionBundle.ts | 1–358 全部 | HookRuntime/共享 event bus 装配、attach/rollback、SDK hook helpers；共享 bus 多 runtime dispose 交错已有 E-08 反例，完整 teardown 待证 |
| src/sandbox/SessionExecutionTracking.ts | 1–108 全部 | 既有 TRACK-03/04 接线证据；本轮不改变原问题状态 |
| src/sandbox/SessionExecutionProvider.ts、SessionExecutionLease.ts、SessionExecutionModule.ts、SessionExecutionProviderHost.ts | 1–141、1–62、1–24、1–83全文，按当前EOF校准；Port/registry、acquire/release/stop、模块校验与Host binding/replace/fork/delete/dispose | E-15生产Host保留未释放句柄的active key；provider fixture返回真实Node world但非真实nsjail。Host全局排空仍引用D/SEP-08，不以此全文阅读关闭D门禁 |
| src/gateway/server/GatewayWsConnection.ts、src/gateway/protocol/frames.ts | 1–647、1–166全文；本批补dispatch171–647及frames151–166，既有前段与本批衔接 | 最后error优先于turn_completed；abort_turn RPC等待Gateway unwind；控制连接与run连接分别处理permission binding；socket close不等同业务abort/drain，完整传输验收未通过 |
| src/gateway/client/GatewayWsClient.ts、src/gateway/client/RemoteGateway.ts | 1–305、1–522全文；WebSocket hello/request/stream/notification/close、pending与stream队列、RemoteGateway全方法转发及structured error | disconnect 会拒绝 pending request/stream 并通知 late observers；RemoteGateway 只转发 Gateway 方法，不拥有运行终态；局部 WS/认证批次通过，重连后的业务 operation 与 durable projection 仍由 E-07/E-12/X12/X15 约束 |
| src/gateway/server/GatewayServer.ts、src/gateway/server/EmbeddedGatewayEndpoint.ts | 1–196、1–89全文；HTTP/upgrade/auth/health/static/public routes、loopback token、embedded in-memory text endpoint 与 close | remote bind 需要显式 opt-in/token，embedded close 清理连接回调；服务器/endpoint close 不自动证明 Gateway turn、sidecar operation 或 provider lease 已排空 |
| M21.b/c src/gateway/storage/NativeSessionStorageAdapter.ts、src/gateway/user-dialog/GatewayUserDialogBus.ts、src/gateway/permission/GatewaySessionPermissionModeRegistry.ts、GatewaySessionPermissionRuleSetRegistry.ts、createGatewayPermissionHook.ts、src/gateway/hooks/GatewayHookExecutionProjection.ts | 1–145、1–252、1–55、1–135、1–229、1–76 全部；native provider path validation/transcript surface; per-session dialog pending/lease/consume/reject; volatile permission mode and exact retained rule sets; permission callback timeout/abort/remember; session-filtered native/SDK hook projection | deterministic storage/permission/dialog/hook batch `26/26` pass. Native storage remains Gateway-owned and fails closed for incomplete provider contracts; rule-set retains/pins are local lifecycle evidence; permission and dialog paths deny/settle on timeout, abort, missing sink or teardown. E-13 consume-after-ack failure is directly reproduced for all four native dialog kinds; production durable/live ownership remains open |
| M21.b/X12 src/gateway/server/authToken.ts、websocket.ts、staticAssets.ts、protocol/version.ts | 1–40、1–148、1–28、1 全部；token path/read/create with 0700/0600 file modes, masked client-frame decoding and server text/ping/close frames, normalized static-root traversal guard/fallback, protocol version constant | helpers are transport/auth boundaries only; WebSocket frame close/error invokes connection close handlers once, while server/embedded close does not own or prove active Gateway operation drain. Existing server-binding/WS-disconnect/version checks are local protocol evidence, not X12/X15 acceptance |
| src/gateway/stream/ActiveTimeline.ts、src/gateway/tasks/GatewayBackgroundTaskCompletionProjection.ts | 1–38、1–36全文；timeline block 合并/stream boundary 关闭、session-filtered background completion projection | volatile active projection 按 session/subagent 过滤并合并 delta；不持有 durable result 或 run owner，不能关闭 E-12/E-16/X15 |
| src/gateway/GatewaySessionCatalog.ts、src/gateway/GatewaySessionLiveProjectionBundle.ts | 1–38、1–175全文；catalog cursor/offset adapter、hook/task subscriptions、scope-owned projection attach/rollback/dispose | catalog 只适配 provider cursor；live projection 严格按 sessionKey 并将订阅归属 exact scope；31 项 active snapshot/live projection/catalog/timeline 测试通过，不等于 durable session/run acceptance |
| packages/sdk/src/client.ts | 1–4019 全部按实际 EOF 分段读取；入口校验/normalizers 130–719、QueryImpl 968–2025、public query/session facade 2731–3000、replacement/client factory 3001–3220、resource/control facade 3221–3888、tool/MCP/delete/subagent helpers 3890–4019 | 静态逐行覆盖已完成；42 项 control/deadline/reconnect/session bundle 通过补足局部行为证据。E-05/E-06/E-12 仍 FAIL；`runs.abort` 的 public type、SDK wire 与 Gateway abortTurn 均未携带 projectKey，项目 scope 闭环仍未证明。生产 InProcessGateway probe 确认额外 projectKey 不进入 abort owner 选择；不新增 E finding。 |
| packages/sdk/src/index.ts、compat.ts、gateway-protocol.ts | 1–48、1–24、1 | public exports、query/startup facade、hook event tuple、protocol version and pure settings clone | source-level export and compatibility boundary now read; no independent wire/provider acceptance, and exported facade behavior remains dependent on the partial client/transport evidence |
| packages/sdk/src/embedded.ts | 1–604 全部 | embedded host/endpoint ownership, hello/request/stream sequencing, endpoint close and local tool registry | embedded transport has local sequence validation and close cleanup; this is an in-process adapter, not cross-process durable/run acceptance; E-05/E-06/E-12 remain open |
| packages/sdk/src/session-store.ts | 1–602 全部 | session-store adapter, snapshot/list/get/append/update and persistence error mapping | adapter preserves host ownership and maps failures; no evidence that it repairs Registry/SDK durable gap semantics in E-05/E-06 |
| packages/sdk/src/hook-server.ts、mcp-server.ts | 1–403、1–259 全部 | hosted HTTP hook server, callback timeout/abort, Streamable HTTP MCP lifecycle, active call shutdown | local server lifecycle and request validation read; external hook/provider and Gateway teardown acceptance remain unverified |
| packages/sdk/src/browser-dialog.ts、browser-dom-dialog.ts、manual-dialog-renderer.ts、terminal-dialog.ts | 1–262、1–1026、1–193、1–579 全部 | browser/DOM/manual/terminal dialog rendering, cancellation and form validation | renderer contracts are client-side only; E-13 Gateway consume/ack and native Promise ownership remain open |
| src/extension/hooks/execution 下 AsyncHookRegistry、Callback/Command/Agent/Http/PromptHookExecutor、parseHookOutput | 1–170、1–157、1–68、1–53、1–60、1–53、1–113 全部 | E-02；HTTP/Agent/Prompt runners 是外部能力，未真实 provider 验收 |
| src/gateway/client/GatewayTurnReplayStore.ts、GatewayTurnReplayStorePort.ts、GatewayTurnEventCoordinatorPort.ts、GatewayAgentEventProjectorPort.ts | 1–136、1–22、1–15、1–20 全部 | replay为易失投影，默认500event/256KiB、终态30s；21 focused cases通过；无跨进程完整历史保证 |
| src/gateway/client/GatewayAgentEventProjector.ts | 1–652 全部；project/mapAgentEvent/projectAgentEventForTurn、preview/sanitize/model/subagent/terminal/error/mime/runId helpers | 纯帧映射加advisory artifact调用；不提交Transcript；focused projector cases通过；未知event默认忽略的兼容门禁待验 |
| src/gateway/client/GatewayToolResultArtifactStore.ts | 1–64 全部 | >4096byte异步预览write，失败吞掉；focused artifact cases通过；不是durable completion，注入同步throw边界待验 |
| src/gateway/client/GatewayAgentEventTelemetryObserver.ts、GatewayAgentEventTelemetryObserverPort.ts | 1–215、1–18 全部；model/tool/permission/turn/subagent event mapping、error-category inference、immutable context port | 只派生 telemetry，不拥有 AgentLoop/Gateway admission、terminal result 或 collector lifetime；19/19 telemetry/projector batch 通过，不能关闭 E-12 live/durable agreement 或 X12/X15 |
| src/gateway/client/GatewayTurnTelemetryContextResolver.ts、GatewayTurnTelemetryContextResolverPort.ts | 1–35、1–23 全部；explicit attribution、always-on channel fallback、session default | 只解析 ownerModule/executionKind/phase；always-on phase 从 channelKey 派生；不改变业务状态或生命周期 |
| src/gateway/client/GatewayTurnReplayStorePort.ts、GatewayToolResultArtifactStorePort.ts | 1–22、1–16 全部；volatile replay and advisory large-result artifact contracts | replay 只保留进程内 active/terminal projection，artifact path 不代表持久化成功；不等同 durable transcript/result owner |
| src/gateway/client/probeServer.ts | 1–52 全部；health probe、token lookup、HTTP→WS conversion、best-effort RemoteGateway connect | probe 失败/缺 token/连接失败均返回 undefined 或 ok=false；只提供连接发现，不证明 Gateway operation、reconnect 或 provider drain |
| src/gateway/memoryDiagnostics.ts | 1–130 全部；diagnostics flag、canonical message/block byte/media/reference summary、memory log payload | 诊断日志仅在上游启用后使用；summary 不拥有 session/result，`[pilotdeck:memory]` 仅供采集器解析；不作为 E-19/E-20 scope 或 durable completeness 证据 |
| packages/sdk/src/transport.ts | 1–348 全部 | public connect/open/retry/request/stream/sequence validation/close/error mapping；focused live sequence-gap cases通过；durable result gap 见E-06 |
| packages/sdk/src/entities.ts、execution-entities.ts | 当前源码与 `packages/sdk/dist` 均缺失；`tests/tool/session-execution-entities.spec.ts:14–15` 仍 import 两者，源码模式收集阶段 `ERR_MODULE_NOT_FOUND`、0 tests | Gateway frame/capability 与 `RuntimeEntityStore`/`SessionExecutionTracking` 已接线，但 SDK public facade 尚不可运行；规范明确 SDK 目标未实现，不能以测试正文或未执行的 import 声明 SDK/X13 已验收 |

### 10-18 M21.c/X15 protocol and SDK public surface

`src/gateway/protocol/types.ts:1–1656` 与 `packages/sdk/src/types.ts:1–1697` 已按实际 EOF 分段读取。Gateway 类型面覆盖 submit/run/event/interaction/dialog/permission/MCP/settings/model/archive/upload/cron/resource contracts、server capabilities 与 `Gateway` interface；SDK 类型面覆盖 options/session/query/result/run/resource facades、hook/MCP/dialog/permission contracts、portable session/archive、cron and Claude compatibility aliases。`GatewayRunRefInput` 与 SDK `runs.get/observe/result/reattach` 带 `projectKey`；但 `Gateway.abortTurn`（types.ts:1462）、SDK `runs.abort`（types.ts:1545）及 `PilotDeckRunHandle.abort`（types.ts:1396）均未携带该字段。该范围补齐后，仍只登记为 X15 project-scope closure gap；未复现同一 session/run 在多项目间误取消，不新增 E finding。

## 跨模块卡（未验收）

中断恢复补证：E-15确认M21.b创建失败回滚未覆盖已acquire但未交付的执行lease；属于四场景中的初始化失败FAIL，不冒充X10/X11/X12/X13 wire验收。X15资源终结关联也未关闭，E-11/E-06及所有既有反例保持原状态。systemError/403本身无测试结论；本批已恢复可执行审计。

E-16补证M21.b卸载场景FAIL：生产后台child等待取消，LocalGateway provider drain挡住后续项目abort；公开stop-task后排空，模型fixture。X11实际子run取消/尾部可经手动stop完成，但自动停机顺序失败，X12并未因此取得真实transport/provider验收；X10/X13/X15及其余四场景缺口保留。

E-11/E-06增量：ProjectSessionFactory310–329与createAgentSession192–245重读，实际项目handle卸载/LocalGateway停机仍未调用Loop disposer，另行Session.dispose才调用；未执行turn，内部Loop fixture。RunRegistry92–102/274–281和Gateway2475–2495重读，临时文件删事件的实际reader链静默输出tail/空completed，沿用E-06，不称正常写入会制造缺口。初始化E-11/E-15、卸载E-11/E-14/E-16明确FAIL；取消/替换其余已列partial与pending不提升通过。

| 边 | 当前两端与输入/输出 | 确认、取消/重试、版本及缺口 |
| --- | --- | --- |
| X10 | hostLifecycleRuntime.dispatch / hostAdapters → default dispatcher → LifecycleRuntime / HookRuntime；scope/stage/input/effects | 组合探针每次 dispatch=1，宿主身份覆盖 sidecar 身份；block effect/throw 被映射，abort 仍执行第二 callback，扩展 E-09；E-08 共享 bus 失败；真实 RPC 丢回复及全 scope 精确一次未证 |
| X11 | client module final → TurnRunner finalize → Transcript → AgentHandle / Gateway | host finalization16 + yielding consumer close1 + dispatcher drain2=19/19 局部；typed unknown不保存、result save一次、SessionEnd错误优先级及generator排空有证；真实provider source-stdio探针只得到HTTP200/incomplete，保存一次error结果；成功链与真实不合作进程仍未证，E-01仍失败 |
| X12 | client ProtocolSession ↔ sidecar serve/execute ↔ owner dispatcher/operation ledger | E-03 status-aware deadline 失败终态仍再执行；E-07 accepted failure；E-18 EOF 后 active Loop/pending-call 未收口；ledger/TCP/observation19/19、实际 LocalGateway 装配5/5 含 stdio 子进程/父子取消/TCP replay，但产物/源码一致性未验；TCP close 不 abort/drain 的 gate 反例明确 socket owner 边界；整体未通过 |
| X13 | RuntimeObservation / sidecar observation → bounded sink → queryRuntimeTrace / traceCli | observation四文件26/26局部；既有built runtime-subprocess2/2补证真实进程/JSONL/CLI重建，provider fetch仍fixture；真实provider Handle探针记录2个producer/2个ended/1个attempt，但HTTP200/incomplete且内存sink，不是持久成功重建。E-10与TRACK-01/02仍open，完整flush排空未通过 |
| X15 | AgentHandle generator exit → completion fence/coordinator → RunRegistry append → SDK | handle/scope26/26、Gateway/Registry19/22（3缺worker）局部；E-12真实WS同run实时failed/持久completed，文件重读仍completed，已证生产序列且无需竞态；E-04 release、E-05 scope、E-06 gap及E-11关闭后迟到metadata仍失败；整体未验收 |

## 模块内部维护卡

执行模板：module-responsibilities-review.zh.md:160–186。以下是本轮证据卡，不替代原问题状态；contractVersion 未在公开 Port 声明的，不擅自写成已支持统一插件生命周期。

| 模块 / 入口与组件 | 当前实现：状态、并发、资源、写入与恢复 | 规范要求 | 实现缺口 / 验收证据 |
| --- | --- | --- | --- |
| M09 / LifecycleRuntime.dispatch；HostLifecycleRuntime.dispatch；HookRuntime、各 executor、AsyncHookRegistry、HookExecutionEventBus；SessionInteractionBundle:145–191 装配 | SessionInteractionBundle 每 session 建主 runtime，ConfigChange/FileChanged 单独 runtime，共用 event bus；HookRuntime 管 active/draining/disposed、inFlight 和 drainPromise；AsyncHookRegistry 管 hooks/generation/completion/delivery；Callback executor 管注册/执行；命令/HTTP runner 借用 ShellPort/fetch。dispatch 串行 matcher，effects/messages 交调用方应用，不写 Context/Transcript。dispose 停接单、清 pending、等执行；总线为易失事件。Host adapter 每次新 requestId，原 run/operation 绑定保留 | 触发权归 M02/M03/M07；scope/stage invocation 精确一次；block/throw/abort 与原错误优先级；observer 隔离；旧 registration 不删新代；子 runtime 释放互不误伤 | E-02 replacement FAIL；E-08 子 runtime dispose 关闭共享 event bus，主 runtime 尾部 observer 事件丢失；E-09 取消后后续 callback 仍执行；host lifecycle2、callback7、command2、finalization16、hook projection2、permission lifecycle7 局部通过。native command与localhost HTTP取消已有局部实证，真实模型/全部派生进程、shared bus全生命周期及production各scope精确一次未齐；不宣称完整通过 |
| M17 / sidecar client ProtocolSession、server、operation ledger/host、replay、stdio/TCP、dispatcher/composition | profile factory 选择部署；client 管 pending/request/binding/stream cursor、host call 映射及 module ledger；server 管 operations、requestOperations、activeExecutions/controllers、pendingCalls、stream delivery/replays；传输资源由 connection/socket/process owner 释放。SessionOperationLedger 以 Transcript sessionEvent 保存操作记录，不是 turn_result owner。replay 每 stream 1024 event/1MiB，终态30s滑动 TTL，active不按TTL淘汰；observation replay最多64。status/resume/ack 不执行原业务提交 | v2能力协商；generation fencing；重放消息不重跑副作用；unknown 交原 owner 核对；只绑定新 scope；停止接单、drain、释放、retention 全部可证明 | E-01/E-03/E-07/E-18/E-23 FAIL；module protocol12、replay4、TCP13、源码 subprocess2 局部通过；实际 TCP 重复 execute 两次；accepted delivery failure leaves running admission；EOF/finally 后 active execution 仍可让 serve pending，abort controller 与 pendingCalls 未统一收口；E-23 生产20个终态后 operations/requestOperations/streamDeliveryChains/replay仍各保留20项；完整主动卸载与终态 retention 仍未验收 |
| M19 / RuntimeObservation、ObservationBuffer、RuntimeEntityStore、JsonlRuntimeTraceSink、sidecar publisher | observation 根产生 producer/sequence，child/remote 共享 producer，accept 转发原记录；unit spans/seen events 和 producerOwners 为 scope 临时状态。Buffer 容量裁剪并报 gap/historyLost；EntityStore 默认1024，去重/冲突、query复制，JSONL downstream可选。TraceSink 每 turn scope 写同一 RuntimeRecord，队列默认512，dropped/failed产生 integrity；不写业务事实。Gateway/Handle retain/release 后结束 producer | owner 事实副本；转发身份不变；sink/flush失败隔离；有界队列及缺口可见；通用实体未接入标 incomplete；一个 scope 的 shared sink 不被私建事实系统替代 | TraceStore 5/5 focused pass；源码 stdio/TCP 跨进程保存/查询通过。E-10 FAIL：flush 等待写入时新增 gap 4 被 clear，文件只留 gap 2；并发 flush 可重复写入同一 gap，完全溢出的 producer 不单独产生 `producer_end_missing`；query 仍 incomplete/reconstructable=false。TRACK-01/02 仍在；重复 integrity 行本身不另立问题；EntityStore 与 trace sink 是不同查询面；E-15 execution_entities仅process_local，marker失败只见create confirmed无dispose，不能证明资源释放；ended水位/producer释放异常仍 pending，E-04影响尾部观察 |
| M20 / runTraceCli、queryRuntimeTrace、只读 invocation join | CLI 参数 Map；query 每次建 records/unique/sequences/reasons/snapshots 等本地索引，只读 runtime JSONL 与 invocationLogPath。完整性归 M19规则，M20另算 reconstructable；correlation 模式删正文，snapshot/invocation 缺失不猜测。无运行占用或可变业务 owner | CLI/SDK/兼容读取同源，缺口/reasons沿用；查询不得修复历史、启动provider或伪造可重建；无源返回unavailable；省略 workspace 时也不得跨隔离边界拼接 | trace-store5、E-observation14及三个源码CLI query局部通过；本批11组临时文件故障、5组Context链/来源故障均拒绝重建；E-19 两 workspace 同 ID 探针中显式 scope 各自 complete，省略 scope 错误合并且仍 complete；CLI九项非法参数均在读取storage前拒绝。通用实体同源、producer ended水位及其他目标过滤/失败分支仍未齐 |
| M21.a / AgentHandle.submit/followup/runMaintenance/dispose/runQueuedPump | createAgentSession:196建Handle并注入resource disposer；activeRuns、maintenanceReserved/controller、admissionTail、queuedPumpPromise/blocked、idle waiters 是实际占用。submit finally 在session generator退出后release并turn.settled；followup持久入队后泵消费；dispose先停接单、通知子owner、abort、等admission/active/queue再调用onDispose，聚合错误。工厂onDispose未接Session/TurnRunner，后台标题仍可写入；无第二次turn_result写入 | 实际generator退出后释放；关闭return须排空finally；旧run清理不影响新run；排空失败不伪造业务结果；替换只作用新scope | E-11 FAIL：实际Gateway close后handle/scope disposed但Loop/writer未释放，迟到metadata仍写。D-disposal1、finalization16与scope17局部通过，scope测试体1–496已读；production替换/完整资源树仍未齐 |
| M21.b / Gateway.submitTurn、respondUserDialog、completion fence、event coordinator、workspace admission、queue/pump | 每session fence handle、run sink；workspaceAdmissions以workspace→turn key身份guard；pending registry writes与deferred terminal在pump finally排空再close queue；外层finally等pump或超时detach，再清理router/claim/fence，记录delivery状态、释放producer。完成事件/Handle退出/交付排空是独立屏障，不重写Transcript；dialog bus消费后等待recovered ack再resolve。ProjectRuntimeResourcesBundle 在 session execution lease acquire 后才写 generation marker，后台 child 通过 provider lease 参与项目停机 | 已保存结果不被投递故障覆盖；迟到终态不进入新run；超时pump未退出只能detached；任何post-turn异常不跳过必需释放；答复与取消到达原等待owner；创建窗口失败须回滚已 acquire 的句柄，停机须先取消后台 child 再等待 provider drain | E-04同步throw泄漏workspace/async reject未捕获；E-13公开store读故障使原生dialog Promise悬空，重试无法交付；E-15 marker写失败未release execution lease，E-16 provider drain先于child abort导致项目停机阻塞。fence/coordinator与正常dialog测试局部通过，不认证完整Gateway |
| M21.c / FileRunRegistry.accept/append/get/events、Gateway run API、SDK runs API | createLocalGateway:981每pilotHome注入一个Registry；key=(project,session,run)。内存maps为disk snapshot缓存；mutationChain+文件锁串行、mutation前重读、临时文件rename发布；revision/lastSeq由Registry持有。accepted/running死owner恢复interrupted，不恢复业务执行；Gateway只映射；SDK从durable events提取输出 | 原事件持久后发布投影；重复run按requestMaterial核对；迟到事件不覆盖；get/events同scope同源；失败、unknown与缺口不当completed输出；SDK读取 gap 必须 fail-closed | Registry12含真实worker通过；E-05 scope、E-06 gap FAIL；E-12真实Gateway失败error后兼容completion覆盖为completed，SDK与live矛盾FAIL。snapshot非fsync证明；读写并发、Gateway整进程崩溃/SDK网络重连仍pending |

## UNI-01–08 逐模块证据

判定：`partial`=已有明确代码/局部行为证据但未满足全部门禁，`FAIL`=本轮反例，`pending`=缺少必要行为证明。未给任何模块整体 PASS；N/A 不用于掩盖未接入追踪。

| 模块 | UNI-01 归属 | UNI-02 追踪 | UNI-03 写入/提交 | UNI-04 装配 | UNI-05 身份因果 | UNI-06 查询兼容 | UNI-07 本地状态 | UNI-08 行为 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M09 | partial：hook执行与触发拆分，卡/X10 | FAIL：E-08 子 runtime dispose 关闭共享 bus，主 runtime 观察尾部丢失；E-09 取消后后续 callback 仍执行；全域事实接入仍未证明 | partial：effects交owner；无提交权 | FAIL：SessionInteractionBundle 三个 runtime 共用 bus，但子 runtime teardown 可关闭共享 bus | FAIL：E-02旧代删除新注册；E-09 取消边界未停止后续 hook；hook调用次数待齐 | pending：诊断投影与共享实体源未全验 | FAIL：E-08 共享 bus 生命周期；E-09 取消时序；另有 E-02 注册释放问题 | FAIL：E-08 生产 composition 复现 observer 截断；E-09 生产 callback 复现取消后继续执行；其他 projection 场景未齐 |
| M17 | partial：传输/业务owner分离 | partial：observer/accept保留RuntimeRecord；缺口分开 | FAIL：E-01确定结算、E-03重执行 | partial：profile/composition已读，wire lifecycle仍CONTRACT-01 | FAIL：同operation可重执行E-03；generation局部通过 | partial：status/ledger/resume不等于业务历史 | partial：replay限额明确，其他map retention待验 | FAIL：真实TCP重复请求；其余owner接线pending |
| M19 | partial：仅观察/完整性 | FAIL：E-10 新增 overflow 范围被 flush clear，丢失证据不完整；E-19 query 无 workspace scope 时跨 workspace 合并；E-20 generic entity query 无 project scope；E-21 全 store conflict/overflow/sequence reasons 污染无关 session；TRACK-01/02 | partial：未见观察写业务，需各caller全审 | FAIL：Gateway entityStore 为进程级共享且实体记录无 project/workspace 身份；turn trace scope 与实体 query scope 不一致 | partial：转发原ID、sequence冲突局部证明 | FAIL：E-19 同 session/turn 在不同 workspace 的记录与 provider log 被同一 query 混合；E-20 同 session key 的 entity history 被不同 project 合并；E-21 session B 的 store fault 使 session A 返回 incomplete；通用历史欠缺 | FAIL：E-10 loss map 与 await 交错；E-20 project/session 授权无法在 query 中核对；E-21 query completeness 未按 session scope 隔离；其他释放待证 | FAIL：受控真实文件 flush 丢失 gap 4；跨 workspace query 可错误报告 complete；生产双项目 entity query 合并；独立 session 也继承全局 entity fault |
| M20 | partial：只读索引/重建 | partial：消费M19，不生成记录 | partial：已读query/CLI无业务写入 | partial：存储config/CLI接线真实子进程已验 | FAIL：E-19 省略 workspaceId 时按目录扫描并按 session/turn/selector 汇聚，越过 workspace 隔离 | partial：reasons/reconstructable分离；E-19 合并完整记录仍可返回 reconstructable=true；通用实体未迁移 | partial：一次query临时maps，不持有跨query权威 | FAIL：E-19 scope 省略反例；全失败分支与实体同源欠缺 |
| M21.a | partial：Handle占用独立 | partial：createTurnObservation+retain/release；scope live events易失 | partial：提交仍M03/M04，Handle只释放 | partial：createAgentSession + AgentRuntimeScope/ScopedServiceRegistry已读 | FAIL：E-11项目session替换后旧/新handle均disposed，但两代Loop disposer仍0，手动Session.dispose才分别1；真实旧scope资源替换待验 | partial：execution_entities只覆盖session execution且process_local；Handle/Loop权威状态未纳入 | FAIL：E-11旧handle关闭与项目停机均未释放Loop/writer，迟到metadata边界沿用 | partial：agent-runtime-scope17证明父子/释放隔离；真实双实体sink/资源树未齐 |
| M21.b | partial：Gateway交付独立 | FAIL：E-04跳过delivery/producer尾部释放 | partial：registry投影独立，hostConfirmed失败不改结果 | partial：Gateway注入fence/registry；工厂余部待审 | partial：stale fence/coordinator局部通过 | partial：run API读取Registry，SDK见E-05 | FAIL：E-04 workspace admission泄漏 | FAIL：post-turn同步异常实际Gateway反例 |
| M21.c | partial：外部run投影 | FAIL：E-20 generic entity history 只按 sessionKey，未保留 project scope；E-21 entity query completeness 继承其他 session 的全局 fault；通用实体 SDK surface 仍未实现 | partial：唯一Registry mutation，跨进程局部通过 | FAIL：E-20 createLocalGateway 进程级 entityStore 可汇聚多个 project；E-21 同一 store 的 session-local query 无独立 integrity scope；完整多实例路由待验 | FAIL：SDK E-05丢project scope，E-06忽略历史 gap；E-20 entity query 无 project/session authorization；E-21 conflict/overflow reasons 跨 session 污染；真实WebSocket重连后删seq仍completed | FAIL：E-05读到无项目同名run输出；E-06部分历史/真实文件reader缺序仍宣称completed；E-20 两项目同 sessionKey 返回合并 history；E-21 无关 session 被错误标 incomplete | partial：disk缓存/锁/事件保留；实体 store 仅 memory；无retention声明 | FAIL：生产SDK+Gateway+FileRegistry+实际WebSocket；E-20 project scope 反例；E-21 session completeness 污染；缺序/重连组合仍未有fail-closed |

本批UNI补充：M21.a的UNI-04/07/08不得按局部scope测试升级。E-11表明真实默认Gateway装配遗漏Session/TurnRunner owner，handle的disposed标记不足以证明其后台任务和writer/loop已释放。M21.c的UNI-05/06继续FAIL：E-06六项分页异常包含重复输出与未达到lastSeq仍completed。

E-12追加：M21.b/c的UNI-03/05/06/08存在同一生产失败结果的投影不一致；真实Session工厂→Gateway→FileRunRegistry→WS→SDK的live=failed、durable=completed，第二Registry实例重读仍completed。不是注入分页响应或仅调用append API的枚举观察。

E-12取消追加：真实source-stdio AgentLoop与model Port fixture收到外部SDK控制连接abort，Transcript/Registry/durable=aborted，live却completed/aborted_streaming。确认X12取消传播到model且保存正确结果，不能据此把X12全场景升级PASS；X15结果一致性仍FAIL，取消变体不增加finding编号。

E-13/E-14追加：M21.b的UNI-07/08为FAIL：对话等待已消费后ack失败，实际input工具悬空；项目generation同步清理失败又跳过后续owner并标disposed。E-14动态证明旧model registry仍可admit stream，不能把外层warn/正常返回当全部资源已释放；不把此资源包反例冒充M17 wire失败。

E-15/E-16追加：M21.b的UNI-04/07/08为FAIL，已取得句柄未交付release的创建窗口缺回滚；后台run provider lease又阻挡后面的project abort。M21.a UNI-07/08沿用E-11项目工厂实证FAIL；M21.c UNI-05/06沿用E-06真实文件reader缺序实证FAIL。上表早期partial描述只记录当时局部证据，不覆盖这些新增反例。

## 四种生命周期场景

列中先写当前实现/证据，再写未满足条件；默认规则来源 module-entity-contract.zh.md:197–213。`pending` 是尚不能验收，不表示已发生故障。

| 模块 | 启动缺失/失败 | 运行断连/能力失败 | 主动卸载 | 替换 |
| --- | --- | --- | --- | --- |
| M09 | 可选lifecycle为undefined/Null runtime；SessionStart/Setup失败结算各一次测试通过；配置必需性/激活回滚pending | E-09 FAIL：取消后后续callback仍执行；native command约103ms返回cancelled；真实localhost HTTP请求abort后response关闭，返回non_blocking_error；agent/prompt注入runner收到signal但abort后成功返回仍记success。真实模型/跨进程丢回复待验 | E-08 FAIL：ConfigChange/FileChanged 子 runtime dispose 会关闭共享 bus，主 runtime 在途 observer 事件丢失；完整 shared bus drain pending | E-02 FAIL旧句柄删除新注册；E-08 FAIL共享 bus teardown；E-09 取消边界；生产新session绑定和旧scope保持pending |
| M17 | v2/能力协商拒绝路径已读，protocol12/source hello通过；部署激活rollback pending | TCP reconnect/restart局部通过；E-01 FAIL未知分类；E-03 failed status 后仍重执行FAIL | 实际TCP close返回时Loop未abort/未结束，gate释放后才结束；它只拥有socket，完整owner stop/drain/dispose仍pending | ledger/TCP/observation19/19 含既有built child restart；源码一致性/所有pending calls/retention仍pending |
| M19 | sink缺失不阻止业务，测试通过；完整性实际装配标记pending | emit/flush失败隔离与旧端/overflow局部通过；E-10 FAIL：flush等待期间新增loss被删除 | retain/release/挂起flush局部通过；E-04跳过释放FAIL，E-10 loss排空FAIL；全部sink drain pending | child共producer，remote保留关联；新scope sink替换隔离未有生产反例/正例，pending |
| M20 | config缺失返回unavailable；E-observation CLI非法/重复/多selector及禁用存储负例通过局部 | 读错/无效JSON等reasons可见；E-10查询仍incomplete/reconstructable=false，完整失败组合pending | 一次命令无长存service；读取未取消/被卸载存储的行为pending，不能称统一dispose通过 | 每次query从config读取；数据源版本/旧兼容切换pending |
| M21.a | E-11 FAIL：Loop创建后__configure抛错，async factory等到scope disposed仍未调用Loop/writer disposer；既有rollback/restore/elicitation3/3只证明storage/projection等局部撤销；外部执行世界rollback pending | typed unknown/执行抛错/consumer close yielding cleanup局部通过；真实不合作资源pending | E-11 FAIL：真实默认Gateway closeSession后Loop/writer disposer未调用，迟到标题仍写；Handle/Scope/Registry26/26与consumer-close1仅局部；完整资源树未通过 | registry generation/leased operation/replacement局部通过；生产Router旧scope完整替换仍pending，须联合复验E-11 |
| M21.b | E-15 FAIL：generation marker写失败后执行handle未release，文件故障解除仍session_conflict；缺runRegistry拒绝query；watcher后构造失败provider清理局部通过，catch异步rollback不提供完整屏障，其余故障点pending | 持久投影失败/timeout局部测试；E-13 dialog ack故障后原生Promise悬空、retry无效；LocalGateway TCP replay局部通过，真实provider断线与detached尾部pending | E-04/E-13/E-14原反例保留；E-16 FAIL：先等后台child provider lease，后续project abort不可达，公开stop-task后dispose才完成。LocalGateway7/7只证明局部顺序/幂等 | fence/late terminal局部；真实工厂旧generation等session+stream lease后销毁通过；E-14失败旧代释放不能由disposed证明，完整生产router替换pending |
| M21.c | initialize readiness/缺快照创建已测；坏schema/锁失败上层传播pending | E-12确定执行错误在持久投影变completed FAIL；当前checkout三项worker测试缺`.js`无法复跑；部分写失败与系统崩溃pending | Registry无公开dispose；需Gateway停止新append并等mutation，而非仅对象销毁，pending | 同disk第二实例/活owner不误fence通过；E-05 SDK scope、E-06 gap FAIL；E-12第二Registry实例重读仍completed；部署handoff全链pending |

## 文档阅读缺口

### 10-18 当前源码模式定向批次

在当前 dirty checkout 使用 `pnpm exec node --import tsx --test --test-force-exit --test-concurrency 4 --test-timeout 120000` 定向执行 13 个测试文件，得到 `124 tests / 120 pass / 4 fail / 0 skip`，exit 1。通过项覆盖 host lifecycle dispatch、sidecar client/server、TCP reconnect/restart、RuntimeObservation/TraceStore/observation transport、hook executor/registry、Gateway completion fence、LocalGateway lifecycle、ProjectSessionFactory、SessionRouter 与 FileRunRegistry 的本地合同；它们是当前源码模式证据，不是整组验收。

四项失败均保留为环境/构建前置边界：`sidecar-client.spec.ts` 的一个用例因缺少 `dist/ui/server/routes/messages.js` 在动态导入阶段失败；`run-registry.spec.ts` 的三个跨进程用例分别因 worker `.js` 不存在或 ready marker 超时失败。其余 RunRegistry 本地并发、accepted replay、delivery/durable failure、paging 与 Gateway 投影用例通过。该批没有构建、安装或修改生产/测试文件，也不能关闭 E-01/E-03/E-07/E-18、E-06/E-11/E-12 或 X10–X15 的整体门禁。

本批新增的逐文件行为覆盖记录如下：`tests/agent/modules/host-lifecycle-runtime.spec.ts` 2 项；`tests/agent/modules/sidecar-client.spec.ts` 57 项中 1 项因缺 dist 前置失败、其余通过；`tests/agent/modules/tcp-sidecar-transport.spec.ts` 13 项；`tests/agent/runtime/runtime-observation.spec.ts` 5 项；`tests/agent/runtime/trace-store.spec.ts` 5 项；`tests/agent/runtime/observation-transport.spec.ts` 2 项；`tests/extension/callback-hook-executor.spec.ts` 7 项、`command-hook-executor.spec.ts` 2 项；`tests/gateway/gateway-turn-completion-fence.spec.ts` 5 项；`tests/gateway/session-router-lifecycle.spec.ts` 10 项；`tests/cli/project-session-factory.spec.ts` 2 项；`tests/cli/local-gateway-lifecycle-bundle.spec.ts` 2 项；`tests/gateway/run-registry.spec.ts` 12 项中 3 项跨进程前置失败。测试计数只归属于本批，不与历史 137 case 去重合并。

同一源码模式下另行执行 Gateway 远端/嵌入边界批次，包含 `gateway-ws-client-disconnect.spec.ts`、`gateway-server-binding.spec.ts`、`embedded-gateway-endpoint.spec.ts` 与 `capabilities.spec.ts`，结果 `28 tests / 28 pass / 0 fail / 0 skip`。该批覆盖 GatewayWsClient pending request/stream disconnect、GatewayServer 非 loopback 显式授权与 token、RemoteGateway WebSocket 认证、EmbeddedGatewayEndpoint close、Gateway capability gating 和 delegation。它只证明连接/协议边界局部合同，不关闭 E-07/E-18 的 operation drain、E-12 的 live/durable 投影一致性或 X12/X15 整体验收。

已读 authority index、runtime contract1–234全部、extension session contract、plugins、module communication SOP/schema 的相关正文。module-entity 与 SDK SOP 的早期分段输出曾截断，但后续分段 clean 阅读已补齐 `module-entity-contract.zh.md:1–690` 与 `docs/sdk/pilotdeck-sdk-development-sop.zh.md:1–953`；因此不再把这两份规范列为未完整。`module-responsibilities-review.zh.md:1–313`、`agent-runtime-internals.zh.md:1–424` 也已登记全文。指定 session-sandbox-development 文档未在 docs 文件路径搜索定位，仍保留 missing，不能虚构对应验收。

10-17 追加 clean 阅读 module-entity:180–340，补齐 serial 取消、四场景、owner/幂等/版本、生命周期与持久/重建目标；development SOP:170–270；runtime contract:190–215。后续分段已补齐这些规范的其余区间。运行环境已出现既有 node_modules/dist，不能继续把早期缺依赖/缺built结论当当前事实；其版本来源和当前源码一致性仍 pending。

续补clean阅读：agent-runtime-migration:1–261全部；lifecycle-units:1–236全部；acp-integration-contract:1–142全部（首批合并输出截断后分1–65/66–142重读）；agent-loop-development-sop:1–580全部。上述规范覆盖已完成；它们仍只定义验收要求，不能把历史验证继承为当前 PASS。lifecycle明确进程内unit与跨进程持久追踪分开；ACP明确目标未实现、未验收。未因文档列出build步骤而运行共享构建，本组只读/不构建约束继续有效。

本批responsibilities:1–149、150–210、211–313 clean输出已读，合计全文1–313；其四场景、内部/交互卡、重复页去重和原台账不可继承规则纳入E-06/E-11判定。此前“responsibilities其余区间未读”至此更正；规范正文覆盖现已完成，生产代码、传递依赖和行为验收仍分别记录。

### 10-18 最后定向复跑与外部门禁

恢复后的定向命令结果为 SessionRouter 2/2、ProjectSessionFactory 2/2、SessionExecution registry/lease 2/2、RuntimeObservation 14/14、SDK stream-gap/durable 2/2、Project runtime lifecycle 3/3，均 exit 0。它们分别覆盖局部 replacement、准备资源回滚、显式 lease、观测查询、正常分页和资源生命周期合同；均不覆盖 E-11/E-15/E-06/E-14 已复现窗口，也不关闭四场景或 X10–X15。

built runtime-subprocess 的既有 dist fixture 检查为 2/2；本组没有构建或写入 dist，provider 是 503→SSE fixture，故只证明该既有产物能运行，不证明它与 dirty source、传递依赖或发布包一致。nsjail 检查为 0 pass、0 fail、2 skip，当前环境为 Darwin arm64，`PILOTDECK_NSJAIL_ROOTFS` 未设置；Linux kernel/process isolation 仍无证据。真实 provider、生产部署和历史 AR 统一去重仍是外部门禁。

远端补充边界：`jinan40:/tmp/pilotdeck-d-current-20261018-full-artifacts` 的 `environment.json` 记录 Linux x86_64、Node `v22.13.0`、同一 HEAD `44440c9...` 与 delegated cgroup；`nsjail-isolation.json` 的隔离/网关相关 cases 为 PASS。可是同一归档 `summary.json` 总体为 FAIL，focused 为 FAIL（`LIFE-GATEWAY-CANCEL`、`LIFE-UNKNOWN-EFFECT`），real-model smoke 为 1 skip（缺少 `PILOTDECK_ACCEPTANCE_MODEL_URL`）。该结果可作为当前基线的远端环境证据，不能提升 E 的四场景或 X10–X15 状态。

部署门禁：本机 `appctl auth status` 为 `logged_in=false`、凭据已过期；没有执行 Infra 申请/审批/构建/发布。真实 provider 环境变量 `PILOTDECK_REAL_MODEL_*` 与 `PILOTDECK_LLM_CENTER_*` 均 absent，未产生真实 provider coverage。历史 AR/parallel 原始台账仍缺失，A/B/C/D 文档和远端 D 归档只作为边界参考，不做 E 的去重依据。

远端当前 checkout 定向复跑：77 tests，75 pass、0 fail、2 skip、exit 0。通过项覆盖 session operation ledger、TCP sidecar reconnect/restart、RuntimeObservation/TraceStore、project runtime lifecycle、ProjectSessionFactory、Gateway completion fence/event coordinator、SessionRouter replacement、provider lease，以及 nsjail provider 的命令/路径/容量合同；它们仍是局部合同，不覆盖 E-06/E-11/E-14/E-15/E-16 反例。

远端 `PILOTDECK_NSJAIL_ROOTFS=/tmp/pilotdeck-rootfs-acceptance-20261007-v3` 重跑 `tests/tool/nsjail-isolation.spec.ts` 仍为 0 pass、0 fail、2 skip，明确原因是 `nsjail executable is unavailable: nsjail`。因此已有 rootfs 目录不能替代 nsjail executable；Linux isolation/cgroup 仍 blocked。远端总体归档另有 `LIFE-GATEWAY-CANCEL`、`LIFE-UNKNOWN-EFFECT` FAIL，real-model smoke 仍 skip。

真实 provider/rootfs smoke 后续补证：同一远端 checkout 设置 `PILOTDECK_NSJAIL_BIN=/home/liyishan/.local/bin/nsjail`、`LD_LIBRARY_PATH=/home/liyishan/.local/lib`、rootfs 和本地 vLLM URL，运行 `tests/cli/session-sandbox-model-smoke.spec.ts`，结果 1/1 pass、0 skip、exit 0；归档记录 `MODEL-A`、`MODEL-B`、`MODEL-RESUME` 三项 PASS，generation 从 1 到 2，artifact marker 保持正确。该运行省略已结束的 delegated cgroup root，不能覆盖 cgroup 限额；也不覆盖远端归档中的 cancellation/unknown-effect FAIL、E finding 反例或部署。

nsjail/cgroup 续证：在 `jinan40` 设置 `PATH=/home/liyishan/.local/bin`、`LD_LIBRARY_PATH=/home/liyishan/.local/lib`、真实 rootfs，并将 `PILOTDECK_NSJAIL_CGROUP_ROOT` 指向当前用户可写的 `app.slice`，`tests/tool/nsjail-isolation.spec.ts` 得到 1 pass、1 fail、exit 1。真实隔离/持久状态项 PASS；cgroup memory/pids/CPU 项在写临时子 cgroup 的 `cgroup.procs` 时被内核返回 `Permission denied`。这不是 skip，也不是产品逻辑 PASS；完整 cgroup acceptance 仍 blocked。

追加生命周期边界复跑：同一远端 checkout 以显式 Node 22、真实 nsjail/rootfs 环境运行 `tests/cli/session-sandbox-cancellation.spec.ts`，结果 1 fail、0 pass、0 skip。`LIFE-GATEWAY-CANCEL` 与 `LIFE-UNKNOWN-EFFECT` 仍在恢复 turn 失败，错误为 `agent_invalid_state` / `Unpaired tool result: command`，且 `counter=1`。测试使用 `CancellationModel` fixture 和失效 `test` URL，不构成真实 provider 覆盖；仅加强 Linux/nsjail 边界下的既有失败复现，不能关闭任何 LIFE/X gate。

静态归因覆盖：已核对 AgentLoop 工具调用持久化、TurnFinalizer 缺失结果补偿、ContextStore 配对校验、sidecar client 终态解析、resumeAgentSession transcript replay 及 AgentTranscriptProjections 的 completed-turn 过滤。上述覆盖确认了取消后恢复的配对/终态边界，但不等于获得远端原始 transcript 或完成唯一根因归因；保留远端失败、CancellationModel fixture 限制及所有外部门禁。

再补module-entity:1–117、157–179、335–400、621–690；与此前118–156及180–340合并，当时确认1–400与621–690已读，401–620随后在下一批补齐。SDK SOP未读范围当时仍保留。读取了real-compaction入口1–205、seven-slot入口1–155、nsjail-isolation1–210、session-sandbox-gateway1–155以确定前置与副作用，仅登记这些范围，不认定这些E2E测试体全文覆盖。

本批规范补齐：module-entity 401–510、511–565、566–620 clean阅读，并复核401–475/476–550/551–620，合计1–690全文已读。SDK SOP追加1–140、141–270、271–410、411–514、554–617（前批读取），本批673–765、766–860、861–953 clean阅读，与既有515–553及618–672合并为1–953全文。后续一次全文件nl输出截断，不作为额外覆盖证据。规范覆盖完成不代表生产代码逐行审核或任一模块验收完成；指定sandbox文档missing不因此消除。

## 本轮测试体补读

host-turn-finalization1–212、hook-execution-projection1–172、permission-hook-lifecycle1–164、callback-hook-executor补齐至275、agent-runtime-scope1–496全部已读。新增42项全部通过（25+17），总唯一case137：129 pass、8 fail；见evidence.md。TCP测试体只明确1–195及前次记录的散读，不能从13项执行通过推成1282行全读。

10-17 追加：local-gateway-lifecycle/bootstrap/boot-resources、project-session-runtime-bundle 四份测试体全部已读，7/7；model-provider-runtime-lifecycle 1–123、780–985 已读，筛选三项3/3，未执行/覆盖全文件。local-gateway-agent-loop-deployment 五项5/5执行通过，正文前次只读关键段，不认定全文件逐行覆盖。这些是批次局部计数，不累计到137。

再次补读model-provider-runtime-lifecycle:439–561，另筛选3/3验证dispose等待project cleanup/admitted reload/invalidated generation；session-router-lifecycle:1–145、225–380，筛选六项6/6；gateway-session-resource-lease-bundle与gateway-subagent-runtime-bundle全部，2+1项通过。后两者与router组合批次9/9，未将未选router测试或全model lifecycle文件计为通过。

10-18 完整复跑 `tests/cli/model-provider-runtime-lifecycle.spec.ts`：测试体 `1–965` 全部实际读取；20/20 pass、0 fail、0 skip，exit 0。覆盖 provider generation lease drain、plugin/per-session MCP replacement、staged reload rollback、execution-world cleanup、Gateway dispose 等正常与注入失败合同；测试内的 cleanup warning 来自故意注入的 disposer failure，仍不替代生产资源树、真实 provider 或 Linux/nsjail 验收。

10-18 M21.a scope/provider/replacement 批次：`tests/agent/scope/agent-runtime-scope.spec.ts:1–496`、`agent-factory-provider.spec.ts`、`agent-registry.spec.ts`、`scoped-service-registry.spec.ts`、`D-handle-disposal.spec.ts`、`tests/tool/session-provider-hot-update.spec.ts`、`session-worker-crash.spec.ts` 实际执行；34 targets 中 32 pass、0 fail、2 skip。通过项覆盖 child-first scope disposal、exact lease/replacement、factory rollback、handle drain、provider unload；2 skip 为 Darwin/nsjail 环境项，未计入通过，也不能关闭 E-11/E-16 或完整生产 shutdown/replacement 门禁。

10-18 SessionRouter/resource lease recheck：`tests/gateway/session-router-lifecycle.spec.ts` 全部 10 项执行并通过；`tests/cli/gateway-session-resource-lease-bundle.spec.ts` 2/2 通过，合计 12/12。覆盖 close/shutdown 等待 active handle、shutdown admission fence、exact-agent publication、status writer、idle-only compaction、dirty recreation/replacement、continuable-child drain 及 Gateway session resource reverse-order/idempotent release with failure continuation。不存在的候选路径未计入结果。该局部合同不覆盖生产 createAgentSession 的 Session/Loop disposer 遗漏、项目全资源树或真实 provider shutdown。

10-18 X11/X12/X15 restart/shutdown batch：`tests/cli/pilotdeck-server-shutdown-bundle.spec.ts` 2/2、`tests/session/file-history-restart.spec.ts` 3/3、`tests/session/agent-publication-rollback.spec.ts` 4/6、`tests/cli/session-sandbox-crash.spec.ts` 0/1 skip、`tests/tool/session-worker-crash.spec.ts` 0/1 skip。合并为 14 targets：10 pass、2 fail、2 skip。通过项覆盖 server stop 的依赖顺序/幂等/错误聚合、file checkpoint transcript replay restart、external edit conflict、missing backup fail-closed、agent storage/projection rollback、elicitation ownership、unresolved/incomplete sidecar recovery fail-closed。两个 recovery failure 在 handshake capability gate 前置失败，未进入 ledger/reconciler；两个 crash 用例需 Linux nsjail/cgroup，当前 Darwin skip。不能据此关闭 E-06/E-11/E-16/E-18 或 X11/X12/X15 整体门禁。

10-18 M21.b/c durable persistence/projection batch：9 个 session persistence/event/projection/checkpoint/storage-provider/write-coordinator 文件合计 41/41 pass、0 fail、0 skip。覆盖 memory/JSONL append-load-flush/restart、ordered event materialization、required persistence failure 后 sequence 不前进并可重试、provider-owned catalog/storage selection、session writer concurrency、checkpoint atomic replacement/corrupt-cache fallback、live/cold projection equivalence、projection registration/disposal 与 typed transcript replay。该批验证 durable substrate 局部合同，不覆盖 Gateway RunRegistry 的 project scope、durable gap/live-result projection（E-05/E-06/E-12）或跨进程 crash/network recovery。

10-18 M21.b dialog/attachment/model-selection lifecycle batch：8 个 Gateway/CLI dialog、store、journal、lease、attachment 与 project/model registry 文件合计 36/36 pass、0 fail、0 skip。覆盖 file/HTTP 多主机 durable dialog handoff、过期 lease reclaim/owner heartbeat、journal recovery/settlement、artifact lease 在 turn settle 后释放、dialog project boundary、attachment provider ownership、model choice persistence/restart/validation。正常 consume/ack 与 lease 合同通过，但 E-13 的恢复确认失败后 native Promise 悬空反例仍未关闭。

10-18 M09 hook/lifecycle composition batch：8 个 host lifecycle、hook executor/registry、plugin registry、hook projection、permission lifecycle 与 FileChanged 文件合计 54/54 pass、0 fail、0 skip。覆盖 SessionStart/End/failure/unknown/cancelled finalization、callback/command registration and drain、async request completion/cancel、plugin generation replacement/lease retirement/refresh rollback、session-filtered Gateway hook projection、permission timeout/abort/teardown、FileChanged notifier and committed-tool isolation。该批没有覆盖 E-08 shared event bus teardown、E-09 cancellation 后未开始 callback admission 或 E-22 late async declaration race。

10-18 M17 sidecar source/transport recheck：`sidecar-client.spec.ts`、`tcp-sidecar-transport.spec.ts`、`sidecar-turn-composition.spec.ts`、`sidecar.spec.ts` 合计 94 targets：93 pass、1 fail、0 skip。通过项覆盖 sidecar extension lease、host-owned model/tool/lifecycle/permission/compaction/steer composition、result_unknown/terminal fencing、pending module-call abort/replay、stream reconnect/process restart、deadline、TCP interaction reconnect，以及既有 built stdio/TCP subprocess；唯一失败为 sidecar client 动态导入缺少 `dist/ui/server/routes/messages.js`。该 build/loader 前置失败不计为产品失败，也不能关闭 E-01/E-03/E-07/E-18/E-23。

10-18 Gateway projection/binding/embedded batch：`gateway-session-live-projection-bundle.spec.ts`、`gateway-ws-client-disconnect.spec.ts`、`gateway-server-binding.spec.ts`、`embedded-gateway-endpoint.spec.ts`、`capabilities.spec.ts`、`gateway-turn-completion-fence.spec.ts`、`gateway-agent-event-projector.spec.ts` 合计 40/40 pass、0 fail、0 skip。覆盖 project-scoped archive/snapshot and active-turn admission、remote binding/token/health/WS auth、live projection scope attach/rollback/dispose、completion fence exact-run/stale abort/late terminal、agent event projection and advisory artifact boundary。该批只证明 volatile/connection contracts，不覆盖 durable run projection、provider restart recovery、E-12 live/durable inconsistency 或 X11/X15 整体验收。

10-18 M19/M20/X13 observation, boundary and artifact batch：`E-observation-review`、`trace-store`、`observation-transport`、session boundary/egress/module-boundary、file artifact、turn artifact 与 Gateway artifact projector 合计 43 targets。并发度 2 的首次执行为 40 pass、1 fail、2 skip；唯一失败是 streamed tool-result artifact 读到空文件。将 `gateway-tool-result-artifact-store.spec.ts` 隔离为 concurrency=1 重跑后 3/3 pass，未复现空文件；因此该失败记为并发/fixture-sensitive recheck，未新增 E finding。2 skip 为 Linux nsjail boundary tests。通过项覆盖 generator/producer loss and fail-closed trace queries、workspace boundary、artifact collector ownership、tool-result preview persistence、session egress validation、core import boundary；E-10/E-19/E-20/E-21 与 SDK entity 缺失仍未关闭。

10-18 M21.a/b subagent/background shutdown batch：`gateway-subagent-runtime-bundle.spec.ts`、`session-subagent-transcript-bundle.spec.ts`、`gateway/subagent-continuation.spec.ts`、`tool/builtin/subagent-continuation.spec.ts`、`task/background-task-runtime.spec.ts`、`tool/detached-shell-port.spec.ts` 实际执行；34/34 pass、0 fail、0 skip。覆盖 parent close 的 running child drain、live/cold continuation、sidecar child provider family、session transcript sidechain ownership、background provider-owned termination、abort/kill-all、durable restore/unknown recovery、output spill flush 和 sandboxed detached shell。测试中部分 Gateway continuation 使用本地失效 provider URL 并记录 retry/skip title 诊断，但断言仍通过；这不构成真实 provider 或生产部署证据，也不能关闭 E-11/E-16 的自动停机反例。

本批gateway-turn-completion-fence:1–157全文补读，五项分别核对exact turn、新handle保留、stale abort、注入fence drain和late terminal隔离；本批未重跑，不增加case数。agent-session-runtime-bundle:1–235、D-handle-disposal:1–24补读/复核，仅按实际范围登记，不推成runtime-bundle全文覆盖。E-06六变体及E-11工厂/Gateway/直接dispose均为临时stdin探针，不进入137历史去重计数。

随后runtime-bundle补读236–313，现1–313全文已读；与completion-fence共同实际重跑13/13（8+5），exit0，覆盖本批前述“未重跑”的时间点。runtime-subprocess1–117全文补读并直接运行既有built测试2/2；nsjail两文件运行结果0 pass/3 skip。均为批次结果，不增加历史137去重数。

E-12补读/复核：GatewayAgentEventProjector215–225/530–580、GatewayWsConnection110–174、InProcessGateway1140–1194/1600–1642/1700–1744/2468–2502、RunRegistry1–112/210–310、SDK client1150–1265及packages/sdk/test/transport.test.ts3690–3755。SDK durable测试体只按该范围登记；未运行全SDK测试。真实WS探针exit0，未增加137历史case统计。

本批Gateway配套源码全文：GatewayInteractionCoordinator1–145、GatewayManualCompactionCoordinator1–84、GatewayTurnReplacementCoordinator1–294、GatewayAgentEventTelemetryObserver1–215、GatewayTurnTelemetryContextResolver1–35及各同名Port全文（依次37/16/21/18/23行）。前者只结算易失交互和grant，replacement只持有reservation/phase/timer并委托持久owner，manual compaction只投影Router结果；telemetry仅派生记录，不拥有业务结果。它们未证明所有释放错误隔离或替换竞态通过。补读GatewayUserDialogBus1–252全文（读取请求至292，实际EOF252）、ProjectRuntimeRegistry520–562及SDK client1000–1029/1320–1350/3130–3178；bus consume先onSettled再移除，`respondUserDialog()` 在consume后await恢复ack再resolve的失败边界随后由四类生产 channel probe 确认并纳入E-13，正常 store/lease合同仍与故障路径分开。

五份测试体全文已读并原样执行：gateway-turn-replacement-coordinator1–139、gateway-manual-compaction-coordinator1–61、gateway-interaction-coordinator1–180、gateway-ws-client-disconnect1–53、user-dialog-lease1–118。组合10/10通过，fixture owner与真实localhost WS断连分别标注；未覆盖外部取消live状态、durable失败覆盖、replacement全竞态或完整生产资源树。SDK测试1974–2002、3895–3926补读表明既有abort断言依赖自身run.abort的本地状态，没有验证控制连接取消后的原live result。计数不累加137。

10-18 Gateway UserDialog/RunRegistry 窄批：25 项中 22 通过、3 项失败。File/HTTP dialog store、journal/lease、completion fence、late-terminal fence、durable registry ordering/replay/failure/paging 的局部合同通过；RunRegistry 的 3 个跨进程 worker 用例在源码运行下因 `.js` worker 缺失或 ready-marker timeout 失败，未计为通过。该批只补 M09/M21.b/c 的 deterministic/source evidence，不关闭 E-05/E-06/E-12/E-13/E-23 或 X10/X11/X12/X13/X15，整体仍 `active / partial / 未验收`。

10-18 control/deadline/reconnect/session bundle 窄批：42 项全部通过。真实 WebSocket interaction reconnect、Gateway timeout/admission、SDK control validation/abort fencing、session history/model ownership 和 tool-turn release 的局部合同通过；这些结果不覆盖 durable scope/gap/live-result、EOF drain、dialog ack、sidecar retention 或真实 provider，因此不改变 X10/X11/X12/X15 的整体未验收状态。

10-18 observation/trace/entity SDK recheck：29 个目标中 28 通过、1 个收集失败。RuntimeObservation、observation transport、TraceStore、E-observation-review 和 built runtime subprocess 的局部合同通过；`session-execution-entities.spec.ts` 因缺失 `packages/sdk/src/entities.js` 在收集阶段失败，0 个实体断言执行。该批补强 M19/M20 的 deterministic/source evidence，但 M21.c/X13 SDK entity surface、E-10/E-19/E-20/E-21/E-23 和 X13 整体仍未验收。

10-18 SDK run-control scope wire probe：`runs.get/observe/result/reattach` 带 `projectKey`，`runs.abort`、`sessions.resume`、`sessions.close` 不带；Gateway 对应协议/实现同样未接收 scope。该结果只登记为 X15 scope 未闭合边界，不新增 E finding，也不证明跨项目误操作；需要真实多 project Gateway/SDK 对照关闭。

## 外部与Built门禁检查点（仍未验收）

当前darwin/arm64、Node22.23.3，PILOTDECK_NSJAIL_ROOTFS未设置；既有built nsjail两文件3项全部skip/Linux required。未转到其他checkout/主机执行，真实Linux隔离和跨owner排空门禁仍缺。

八个关键文件（createAgentSession、AgentSession、TurnRunner、sidecar client/server、TraceStore、Gateway、runtime-subprocess测试）的当前TS用本地TypeScript按ES2022/ESNext只在内存transpile，除sourceMappingURL外与既有JS文本一致。首次NodeNext孤立transpile被按CommonJS输出，比较不匹配不作为产物漂移证据；改为ESNext后8/8相同。该检查不写dist、不使用摘要；不证明其他传递依赖/声明/整包一致性。既有built stdio/TCP runtime-subprocess2/2通过，provider为503→SSE fixture，不能认证真实provider或部署。

本地配置含provider/endpoint/credential（只输出存在布尔值，不显示凭据）。实际source-stdio与built-stdio Gateway探针均失败：transport_error/incomplete；改用正式Handle.submit注入observation后，两producer、两ended、一次provider attempt可见，但HTTP200/incomplete/responseComplete=false，宿主仅一次error turn_result。真实provider成功、取消/断连核对、持久重建、Linux/nsjail及生产部署继续未验收；未因发现配置可用而重复启动大型compaction/seven-slot套件。package.json的real lifecycle入口源码和built文件均缺失，仅登记入口缺口，不自建替代“通过”。

10-18 定向组合复跑补充：SessionInteractionBundle、Hook executor、FileChanged、LocalGatewayLifecycleBundle、GatewaySubagentRuntimeBundle 与 BackgroundTaskRuntime 共30项通过，覆盖正常装配和局部释放顺序；E-08共享bus截断、E-09取消后继续callback的故障窗口仍由生产探针保留。资源/执行提供方批次的一个失败是测试体对异步 `readFile` 使用同步 `assert.throws`，不是生产越界行为；修正为 await 后越界读写拒绝、工作区读写通过。nsjail两项仍因本机 Darwin 前置缺失而 skip，不能填补 M21.b 的真实 sandbox/停机覆盖。

最新窄复跑补充：E-01 的 `D-sidecar-unknown-failures` 八项全部失败，确认普通 sidecar/ledger Error 仍进入 `TurnRunner` 的确定性错误结果路径；TCP reconnect/restart、consumer close drain、host finalization、SessionRouter 局部合同通过。RunRegistry 全文件批次的三个跨进程用例因测试 spawn 的 `.js` worker 不存在或 ready marker 超时而失败，属于构建/loader 前置，不能填充 M21.c 的跨进程证据。

M21.c RunRegistry worker 前置已用子进程继承内存 ESM resolver/tsx loader 修正后复跑：12/12通过，覆盖真实源码 worker 的跨进程并发 mutation、restart interrupted、live-owner handoff、late abort fencing、accepted replay、delivery/durable failure 与 paging。覆盖仍限于 FileRunRegistry/Gateway 局部合同；Gateway 整进程崩溃、SDK 网络重连、真实 provider 和 E-05/E-06/E-12 投影缺口保持未验收。

X13/M19–M20 最新窄套件：TraceStore、RuntimeObservation、observation-transport 与 E-observation-review 合计26项通过；同批 `session-execution-entities.spec.ts` 收集失败（缺失 `packages/sdk/src/entities.js`）。通过项只覆盖内存/JSONL观察、bounded loss、producer end、Context/identity 查询和 CLI selector，不能替代跨进程 SDK entity 实现、真实 producer 持久化或 E-10 flush 交错。

10-18 复核 M21.c/X15：SDK durable-result/Gateway facade 三个既有用例 `3/3` 通过；该批只覆盖正常分页、正常 run facade 与无终态 live stream，不能覆盖 E-06 的 gap/缺序反例。实体测试仍在收集阶段因缺少 `packages/sdk/src/entities.js` 退出（`0 tests`），因此 SDK entity public surface 仍为未验收。源码模式 RunRegistry 复跑中本地/网关用例 `5` 项通过，三个跨进程用例仍是 `.js` worker/ready-marker 前置失败；继承 loader 的 `12/12` 结果保留为局部 FileRunRegistry/Gateway 证据。该补充不关闭 E-05/E-06/E-12，也不把 X15 标为通过。

封板状态补充：上述历史段落中的 E-01–E-16 仅描述当时批次；当前问题台账已扩展为连续 E-01–E-23，新增 E-17 为 createSession admission storage rollback 缺口，新增 E-18 为 transport EOF 到 operation owner 的 drain 缺口，新增 E-19 为省略 workspace scope 的跨 workspace trace aggregation，新增 E-20 为 generic entity project scope 缺口，新增 E-21 为 generic entity query 的跨 session completeness 污染，新增 E-22 为 HookRuntime dispose 与 late async declaration 的并发竞态，新增 E-23 为 sidecar 终态 operation/request/replay retention 无界增长。

10-18 M21.b createSession admission 回滚复核：四个定向文件共12/12通过；它们覆盖 prepared resource rollback、runtime bundle ownership 和 handle disposer aggregation，但没有覆盖已创建 storage 在 admission 前置读取/metadata 写入失败时的释放。生产 `ProjectSessionFactory` 最小探针的两条分支均输出 `storageDispose=0, preparedRelease=1`；普通 `resumeAgentSession()` restore 失败对照输出 `storageDispose=1`，loop construction 失败对照也进入其内部 storage rollback。因而新增 E-17，不关闭 E-11/E-15。

10-18 M17/X12 transport EOF 续证：生产 `AgentLoopSidecarServer` + `PassThrough` 发送 accepted execute 后关闭输入，factory 返回只等待 `abortSignal` 的 Loop；250ms 内 `serve()` 未结束，`aborted=false`，输出只有 hello/capabilities/accepted，无 terminal。该窗口 accepted response 已成功发送，故独立于 E-07 accepted-send failure；E-18 登记为 transport EOF 未传播到 operation/pending-call owner。

10-18 session publication/recovery batch：`30 tests / 27 pass / 2 fail / 1 skip`。两项 recovery failure 均在 fixture handshake 阶段被 `agentLoopPlugins: 2` capability gate 拒绝，未进入 durable ledger recovery/reconciliation；因此不新增 finding，也不把 recovery assertions 计为产品行为证据。其余 protocol/ledger/replay/rollback/egress 局部覆盖已登记于 evidence.md。

补充 probe：只在内存 handshake 中加入缺失的 `agentLoopPlugins: 2` 后，settled terminal 恢复为 `success` 且 `executeCalls=0`；result_unknown 恢复调用 reconciler 一次、恢复为 `success` 且 `executeCalls=0`。因此 recovery implementation 的两条合同已取得 source probe 证据，checked-in failures 仍是 fixture blocker。另以相同 AbortSignal 运行四类 M09 executor：command 返回 `cancelled`，HTTP/agent/prompt 的 abort rejection 返回 `non_blocking_error`；该差异属于已启动副作用的 executor policy，E-09 的未开始 serial admission 与统一调用方语义仍未验收。

M09 新增 E-22 probe：一个已开始的 callback hook 在 `HookRuntime.dispose()` 同时执行期间才返回 async declaration。dispose fulfilled 并将 runtime/registry 置为 disposed，但 in-flight `run()` 在 `AsyncHookRegistry.register()` 抛出 `Cannot register an async hook; registry is disposed.`；这不是 E-09 的后续 admission，而是 disposal 先释放 async registry 导致在途 run 无法排空。E-22 现已列入问题台账，关闭需覆盖 late declaration、completion/cancel 与重复 dispose。

10-18 M21.b/c durable session restore, replay and fork batch：源码模式执行 `tests/sdk/session-transcript-restore-e2e.spec.ts`、`tests/session/project-session-transcript-reader.spec.ts`、`tests/session/project-session-read-side-bundle.spec.ts`、`tests/session/transcript-replay-compaction.spec.ts`、`tests/session/compact-snapshot-crash.spec.ts`、`tests/web/fork-session-projection.spec.ts`、`tests/web/fork-session-storage-provider.spec.ts`，结果 `21 tests / 21 pass / 0 fail / 0 skipped`、exit 0。覆盖 portable history restore、compact snapshot replay/crash tail、provider-backed read-side bundle、transcript replay、native/web fork 与 artifact retargeting。该批是 M21.b/c 的 durable session/fork 局部证据，不能关闭 E-05 project scope、E-06 durable gap/缺序、E-12 live/durable terminal consistency 或缺失的 SDK entity public surface；session-title `invalid_json` 仅为 fixture model response 诊断，未改变通过计数。

10-18 最终环境/SDK entity 门禁复核：当前 checkout 为 Darwin arm64、Node `v22.23.3`，`PILOTDECK_REAL_MODEL_URL` 与 `PILOTDECK_LLM_CENTER_URL` 均 absent，`nsjail` 不在 PATH，`appctl` 在当前环境不可用。单独执行 `tests/tool/session-execution-entities.spec.ts` 在收集阶段因缺失 `packages/sdk/src/entities.js` 退出（0 tests）。这些是既有真实 provider、Linux/nsjail、部署和 SDK entity 前置阻塞的再次确认，不新增 finding，也不改变 E-01–E-23 与 X10/X11/X12/X13/X15 的未验收状态。

10-18 M17/E-01 and Gateway projection narrow rerun：`tests/agent/modules/D-sidecar-unknown-failures.spec.ts` 8 项全部失败（`Missing expected rejection`）；`tests/agent/modules/tcp-sidecar-transport.spec.ts` 13 项全部通过；`tests/gateway/gateway-agent-event-projector.spec.ts` 3 项、`tests/gateway/gateway-tool-result-artifact-store.spec.ts` 3 项全部通过。该批再次确认普通 sidecar/ledger Error 在 `TurnRunner` 中被确定性结算为 error turn result，而不是保留 `AGENT_LOOP_RESULT_UNKNOWN`；TCP reconnect/restart、pending host-call replay、deadline unknown、late result fencing、Gateway live event projection 和 advisory artifact delegation 的局部合同通过。D-sidecar 8 项失败均已进入业务断言且非 loader/worker 前置，不新增 E 编号；本批不关闭 E-01，也不覆盖 E-03 duplicate execute、E-07 accepted-send cleanup、E-18 EOF drain、E-23 terminal retention 或真实 provider/deployment 门禁。

10-18 M09/M21.a/M19/M20 lifecycle and observation focused recheck：`tests/extension/callback-hook-executor.spec.ts`、`tests/extension/command-hook-executor.spec.ts`、`tests/gateway/permission-hook-lifecycle.spec.ts`、`tests/agent/scope/D-handle-disposal.spec.ts`、`tests/agent/session/agent-session-runtime-bundle.spec.ts`、`tests/agent/runtime/E-observation-review.spec.ts`、`tests/agent/runtime/trace-store.spec.ts` 合计 `44 tests / 44 pass / 0 fail / 0 skipped`、exit 0。覆盖 callback replacement/dispose/in-flight drain、HookRuntime draining、AsyncHookRegistry completion/cancel、permission timeout/abort/session teardown、synchronous disposer failure continuation、session runtime fallback/injected provider ownership、producer-end/loss、malformed Context/provider joins、identity conflict、disabled storage 和 reconstruction fail-closed。该批是 deterministic/local ownership evidence；不关闭 E-08 shared bus teardown、E-09 cancellation admission、E-11 production Session/TurnRunner/Loop disposer、E-13 dialog ack、E-14 resource-tree short-circuit 或 E-10/E-19/E-20/E-21 scope/integrity 反例，也不改变 X10/X11/X12/X13/X15 整体状态。

10-18 M21.c/E-11 recovery and metadata/registry recheck：`tests/session/turn-metadata-tail.spec.ts`、`tests/cli/project-session-factory.spec.ts`、`tests/session/agent-publication-rollback.spec.ts`、`tests/gateway/run-registry.spec.ts` 合计 `42 tests / 37 pass / 5 fail / 0 skipped`、exit 1。Turn metadata/late-title、ProjectSessionFactory prepared-resource rollback、local Gateway/FileRunRegistry ordering/replay/failure/paging 通过；3 个 RunRegistry 跨进程 worker 用例仍被 `.js` worker/ready-marker 前置阻断。两个 sidecar recovery 用例当前不是“无断言到达”：缺失 `agentLoopPlugins: 2` 仍在 client handshake capability gate 被拒绝，并被 session submit 投影为普通 `error`（settled recovery 预期 `success`，unknown reconciliation 次数为 0）；因此 `SessionAgentLoopOperationLedger.recover()`/`reconcileResultUnknown()` 仍未被测试到，属于 fixture/handshake 前置，不新增 finding。

10-18 M21.b/M21.a background and dialog lifecycle focused recheck：`tests/gateway/durable-elicitation-audit.spec.ts`、`tests/cli/project-router-runtime-bundle.spec.ts`、`tests/cli/gateway-session-resource-lease-bundle.spec.ts`、`tests/cli/gateway-subagent-runtime-bundle.spec.ts`、`tests/task/background-task-runtime.spec.ts`、`tests/tool/detached-shell-port.spec.ts` 合计 `32 tests / 32 pass / 0 fail / 0 skipped`、exit 0。覆盖 durable elicitation lifecycle/cancel/crash-tail validation、Router/session resource reverse-order and cleanup-failure continuation、subagent provider family drain、background task completion/abort/kill-all/slot reuse/durable restore/unknown recovery/output spill、detached shell ownership and workspace policy。该批是 local/deterministic ownership evidence；不关闭 E-13 consume-after-ack failure、E-16 LocalGateway child provider lease shutdown ordering、E-11 production Session/TurnRunner/Loop disposer 或真实 provider/Linux/nsjail/deployment 门禁。

10-18 M21.b/X10/X11/X15 session runtime, elicitation and SDK control recheck：`tests/cli/project-session-runtime-bundle.spec.ts`、`tests/cli/local-gateway-lifecycle-bundle.spec.ts`、`tests/gateway/elicitation-channel-lifecycle.spec.ts`、`tests/gateway/sdk-controls.spec.ts` 合计 `42 tests / 42 pass / 0 fail / 0 skipped`、exit 0。覆盖 plugin-refresh admission rollback、LocalGateway watcher/provider teardown continuation、headless/Gateway elicitation duplicate/deadline/abort/delivery/reconnect/ownership、SDK thinking/rewind/output-style/settings/model/MCP/background controls、submit admission reservation、abort 等待配置/创建/附件/模型阶段并阻止新 submit。该批是局部控制面和资源 ownership 证据；不关闭 E-04 post-turn workspace leak、E-13 durable dialog ack 悬空、E-16 后台 provider lease 停机顺序、E-05/E-06/E-12 durable scope/gap/live-result 反例，也不改变 X10/X11/X15 整体未验收状态。

10-18 M17 operation/protocol/replay/observation contract recheck：`tests/agent/modules/module-protocol.spec.ts`、`tests/agent/modules/session-operation-ledger.spec.ts`、`tests/agent/modules/stream-replay-store.spec.ts`、`tests/agent/runtime/observation-transport.spec.ts`、`tests/agent/runtime/runtime-observation.spec.ts` 合计 `27 tests / 27 pass / 0 fail / 0 skipped`、exit 0。覆盖 protocol v2 method/handshake/response/error validation、ModuleOperationHost single outcome/stream gap/result_unknown reconciliation、InProcessModuleAdapter deadline/status/resume/ack、durable session ledger restore/recovery across transport bindings、replay binding/cursor/ack/bounded trim/terminal TTL、optional observation negotiation、producer retain/release 与 pending flush non-blocking。该批证明局部协议合同，不关闭 E-03 duplicate handler execution、E-07 accepted-send cleanup、E-18 EOF active owner/pending-call drain、E-23 server-side terminal map retention，也不改变 X12/X13 整体验收状态。

10-18 X11/M21.b/c finalization, coordination and data-plane recheck：`tests/agent/session/host-turn-finalization.spec.ts`、`tests/agent/session/D-consumer-close-drain.spec.ts`、`tests/gateway/gateway-turn-completion-fence.spec.ts`、`tests/gateway/gateway-turn-replacement-coordinator.spec.ts`、`tests/gateway/gateway-interaction-coordinator.spec.ts`、`tests/session/compaction-lifecycle.spec.ts`、`tests/session/permission-lifecycle.spec.ts`、`tests/session/project-session-data-plane.spec.ts`、`tests/session/project-session-search-port.spec.ts`、`tests/cli/gateway-session-history-bundle.spec.ts` 合计 `44 tests / 44 pass / 0 fail / 0 skipped`、exit 0。覆盖 consumer-close generator drain、SessionStart/Setup/End failure precedence、unknown/cancelled single commit、completion fence exact-run/stale abort/late terminal、replacement/interaction ownership、durable compaction and permission crash tails、session data-plane/search provider ownership、Gateway history mapping。该批补强正常 X11/M21.b/c 合同，不关闭 E-01 unknown normalization、E-04 post-turn cleanup、E-11 production Session/TurnRunner/Loop disposer、E-12 live/durable mismatch、E-13 dialog ack 或 X11/X12/X15 整体验收。

10-18 M21.b/c SDK, storage, projection and session-store broad recheck：SDK `packages/sdk/test/transport.test.ts`、`packages/sdk/test/session-store.test.ts` 与 session persistence/event/projection/storage-provider/write-coordinator 文件合计 `169 tests / 169 pass / 0 fail / 0 skipped`、exit 0。覆盖 SDK transport hello/auth/retry/out-of-order/sequence-gap/duplicate-final/close fencing、embedded endpoint ownership、Gateway-authoritative run/result/session/resource facades、dialog/hook/MCP/background controls、portable archive/fork and renderer paths、memory/JSONL persistence restart/retry、provider-owned catalog/data-plane/search、write serialization、projection live/cold equivalence、checkpoint atomic replacement/corrupt-cache fallback、typed transcript replay and disposable registry. 该批是 deterministic/public-surface 与 durable substrate 证据，不实现或验证缺失的 SDK entity source；也不关闭 E-05 project scope、E-06 durable gap/缺序、E-12 live/durable terminal consistency、E-13 recovery ack 或 X15 整体验收。
10-18 M21.c/X15 FileRunRegistry ownership recheck：`createLocalGateway.ts:981–1011,1489–1497`、`LocalGatewayBootResources.ts:1–155`、`LocalGatewayLifecycleBundle.ts:1–105`、`RunRegistry.ts:54–310` 与 `InProcessGateway.ts:2002–2008` 已按实际 EOF 定向阅读。源码显示 `FileRunRegistry` 由工厂创建并注入 Gateway，但没有进入 boot/lifecycle owned inventory，且没有 `dispose()` 或 shutdown mutation fence；生产 probe 在 `local.dispose()` 后仍可 `append()` 并将 accepted record 推进为 completed。该行为作为 M21.c/X15 lifecycle-owner closure gap 登记，不新增 E 编号；需明确 Gateway/process/external owner，并验证停止接纳、在途 mutation drain、跨进程 handoff 与 restart recovery。该边界不关闭 E-06/E-12 或 X15 整体验收。

10-18 四生命周期 focused rerun：`session-sandbox-cancellation.spec.ts`、`model-provider-runtime-lifecycle.spec.ts`、`gateway-runtime-refresh-bundle.spec.ts`、`local-gateway-lifecycle-bundle.spec.ts`、`session-router-lifecycle.spec.ts`、`project-session-runtime-bundle.spec.ts` 合计 `36 tests / 35 pass / 0 fail / 1 skipped`、exit 0。通过项提供启动失败回滚、正常 teardown、session close/drain、runtime/provider generation replacement、reload failure preservation 和 cleanup-failure continuation 的局部证据；唯一 skip 是 Darwin 上 Linux/nsjail cancellation 场景。真实 provider active disconnect/capability failure、跨进程生命周期、完整四场景联合验收仍缺失，不改变 X10/X11/X12/X15 状态。

10-18 运行断连/能力失败 focused rerun：`llm-model-port.spec.ts`、`gateway-ws-client-disconnect.spec.ts`、`operation-deadline.spec.ts`、`gateway-turn-completion-fence.spec.ts`、`recovery-contract.spec.ts` 合计 `62 tests / 62 pass / 0 fail / 0 skipped`、exit 0。覆盖 provider stream prefix 后失败、canonical error、unfinished stream close、Gateway deadline/timeout persistence failure、WebSocket existing/late observers、exact/stale abort fencing、late terminal isolation 和 AgentLoop model-error/cancel finalization。它们是 deterministic module/session/transport evidence，不是跨进程真实 provider disconnect；Linux/nsjail cancellation 仍 skip，不能将 runtime disconnect/capability lifecycle 场景标为通过。

10-18 M21.c/X13 SDK entity surface collection recheck：`tests/tool/session-execution-entities.spec.ts` 收集阶段失败，`0 assertions`；Node 报 `ERR_MODULE_NOT_FOUND`，缺失 `packages/sdk/src/entities.js`。源码中的 `entities.ts`、`execution-entities.ts`、对应 dist 文件和 index export 均缺失，因此实体查询、execution history、capability negotiation、WebSocket 和 SDK scope 断言均未执行。该结果确认 public-surface blocker，不能把 RuntimeEntityStore/SessionExecutionTracking 的内部局部证据提升为 M21.c/X13 acceptance。

10-18 M19/M20 producer terminal-overflow probe：使用 `RuntimeObservation`、capacity=1 的 `JsonlRuntimeTraceSink` 与 `queryRuntimeTrace()`，producer.started 保留而 diagnostic/producer.ended 溢出；查询返回 `incomplete`、`reconstructable=false`、`collector_loss` 与 `producer_end_missing:<producerId>`，原始文件只含 started 与 integrity gap 2–3。该证据补强 E-10 的 producer watermark/loss 记账边界，证明查询 fail-closed；不把 producer-end 丢失误报为完整性通过，也不新增 E 编号。

10-18 M19/M20 observation + M21.a session ownership rerun：`trace-store.spec.ts`、`E-observation-review.spec.ts`、`runtime-observation.spec.ts`、`observation-transport.spec.ts`、`agent-loop-factory.spec.ts`、`agent-session-runtime-bundle.spec.ts`、`host-turn-finalization.spec.ts`、`project-session-factory.spec.ts` 合计 `60 tests / 60 pass / 0 fail / 0 skipped`。覆盖 observation producer/generator/overflow/reconstruction and identity contracts、injected Loop/session runtime ownership、unknown/cancelled finalization、cleanup continuation 与 prepared-resource rollback。局部通过不改变 E-10/E-11/E-19–E-21 反例，也不证明默认 Gateway factory 的完整 Session/TurnRunner/Loop disposer 或 X10/X11/X13/X15 整体验收。

10-18 M09/M17 HookRuntime 与 sidecar narrow rerun：`callback-hook-executor.spec.ts`、`sidecar.spec.ts`、`stream-replay-store.spec.ts` 合计 `31 tests / 31 pass / 0 fail / 0 skipped`。覆盖 callback/async registry replacement、drain、completion/cancel、session-aware event isolation、sidecar module-call/abort/deadline/result_unknown/duplicate fencing、stream resume/replay binding、cursor/expiry 与终态 retention 的局部合同。该批不覆盖生产共享 `HookExecutionEventBus` teardown（E-08）、取消后的后续 callback admission（E-09）、async declaration/dispose race（E-22）或 sidecar terminal owner-map cleanup（E-23），也不改变 X10/X12 整体未验收状态。

10-18 M17 operation/dispatcher/ledger composition rerun：`module-protocol.spec.ts`、`D-dispatcher-drain.spec.ts`、`invocation-accounting.spec.ts`、`session-operation-ledger.spec.ts`、`sidecar-turn-composition.spec.ts`、`ports-adapter.spec.ts` 合计 `41 tests / 41 pass / 0 fail / 0 skipped`。覆盖 protocol/operation host、dispatcher cleanup、accounting settlement、durable session ledger recovery、sidecar composition 与 capability/port adapter 局部合同；不覆盖 E-03 duplicate admission、E-07 accepted-send cleanup、E-18 EOF owner drain、E-23 terminal map retention 或 X12 整体验收。同批 `session-execution-entities.spec.ts` 收集阶段 `ERR_MODULE_NOT_FOUND`（`packages/sdk/src/entities.js`），`1 test / 0 pass / 1 fail / 0 skipped`、0 assertions；`entities.ts`/`execution-entities.ts`、dist 与 index exports 仍缺失，M21.c/X13 public-surface blocker 保持。

10-18 M09 executor cancellation policy recheck：`callback-hook-executor.spec.ts`、`command-hook-executor.spec.ts`、`permission-hook-lifecycle.spec.ts`、`hook-execution-projection.spec.ts` 合计 `16 tests / 16 pass / 0 fail / 0 skipped`。同一已 abort signal 的生产 executor 对照为 `command=cancelled`、`http=non_blocking_error`、`agent=success`、`prompt=success`；该结果只补充 E-09 已启动副作用的 policy 差异，未新增 finding，也不关闭取消后未开始 callback admission、E-08/E-22 或 X10 的完整验收。

10-18 M19/M20 observation and trace source rerun：`runtime-observation.spec.ts`、`trace-store.spec.ts`、`E-observation-review.spec.ts`、`observation-transport.spec.ts`、`runtime-subprocess.spec.ts` 合计 `28 tests / 28 pass / 0 fail / 0 skipped`。覆盖 producer end/loss、generator cleanup、bounded sink、flush non-blocking、Context/provider-log join、workspace selector、CLI fail-closed 以及 built stdio/TCP subprocess 关联；不覆盖 E-10 flush interleaving/watermark 反例、E-19 omitted-workspace aggregation、E-20/E-21 entity scope/completeness 或 SDK entity public surface。独立 `session-execution-entities.spec.ts` 仍收集失败（`ERR_MODULE_NOT_FOUND: packages/sdk/src/entities.js`，0 assertions），M21.c/X13 blocker 保持。

10-18 M21.c/X15 RunRegistry and SDK transport current rerun：`run-registry.spec.ts` 为 `12 tests / 9 pass / 3 fail / 0 skipped`；通过项覆盖 FileRunRegistry 持久化/幂等/终态 fence、Gateway replay、delivery/durable failure 和 paging，3 个跨进程项因 worker `.js` 缺失或 ready-marker timeout 阻塞，未计入 acceptance。`packages/sdk/test/transport.test.ts` 为 `121/121` 通过，覆盖正常 SDK transport/facade/control contracts；不覆盖 E-05/E-06/E-12 反例、缺失 entity SDK 或 X15 多 project scope，因此 X15/M21.c 仍未验收。

## 10-18 目标入口补读与定向组合复跑

以下范围为本轮按实际文件 EOF 核对的遗漏入口；函数名和行号来自当前 authoritative dirty checkout，不把测试通过误写成跨进程或生产验收：

| 模块 / 文件 | 实际覆盖 | 静态判断与行为边界 |
| --- | --- | --- |
| M09 `src/extension/hooks/execution/AgentHookExecutor.ts`、`CallbackHookExecutor.ts`、`CommandHookExecutor.ts`、`HttpHookExecutor.ts`、`PromptHookExecutor.ts` | 53、157、68、60、53 行；`AgentHookExecutor.execute` 16–51、`CallbackHookExecutor.register/unregister/dispose/execute` 38–134、`CommandHookExecutor.execute` 30–66、`HttpHookExecutor.execute` 11–44、`PromptHookExecutor.execute` 16–49 | executor provider、输入/输出映射、阻塞/超时/取消局部合同；同一已 abort signal 的 policy 差异仍归 E-09 关闭条件，不证明真实 provider 或未开始 callback admission |
| M09 `src/extension/hooks/execution/AsyncHookRegistry.ts`、`parseHookOutput.ts` | 170、113 行；`register/list/describe/complete/cancel/collectResponses/removeDelivered/clear/dispose` 66–166；`parseHookOutput` 3–34 及 JSON/decision helpers 37–112 | async registration generation、completion/cancel、输出解析和 dispose 局部合同；同 ID 旧句柄删除新代、dispose 与 late declaration 仍分别由 E-02/E-22 覆盖 |
| M21.b `src/gateway/client/GatewayInteractionCoordinator.ts`、`GatewayManualCompactionCoordinator.ts`、`GatewayTurnReplacementCoordinator.ts`、`src/gateway/elicitation/GatewayElicitationBus.ts` | 145、84、294、172 行；interaction reconnect/disconnect/respond/decide/grant/dispose 52–143；manual compaction `execute` 26–69；replacement reservation/claim/commit/finalize/dispose 46–224；elicitation register/consume/reject/reconnect/disconnect/dispose 47–171 | `24 tests / 24 pass / 0 fail / 0 skipped`；证明局部 owner、精确 registration、重连和 replacement 协调；不关闭 E-13 consume/ack 悬空、E-04 post-turn release 或跨进程 X11/X15 |
| M17/M21.a `src/agent/runtime/AgentLoopRuntimeFactory.ts`、`AgentRuntimeConfig.ts`、`AgentRuntimeDependencies.ts`、`createSidecarAgentTurnCapabilities.ts` | 30、94、258、243 行；factory/config/dependency type boundary 全文；`createSidecarAgentTurnCapabilities` 93–243、`createAgentTurnContextPort` 204–226、`createLifecycleDispatchPort` 240–243 | 端口组合、依赖注入与 sidecar capability construction 已核对；这类类型/组合边界不证明默认 Gateway factory 的完整 disposer ownership（E-11）或 transport EOF drain（E-18） |
| M19/M20 `src/agent/runtime/context/CommitReceipt.ts`、`ContextStore.ts`、`loopContext.ts`、`src/agent/modules/checkpoint/{ToolCheckpointState,hostToolCheckpoint,seedStateProjection}.ts` | 95、185、187、8、73、116 行；commit receipt 38–95、ContextStore 39–185、loop context 13–187；checkpoint state 全文、`HostToolCheckpoint` 19–73、seed parse/serialize 10–115 | commit unknown/fail-closed、Context projection validation、seed/read/write projection 全文核对；局部 checkpoint/observation 证据不关闭 E-10/E-19–E-21 或 X13 generic entity surface |
| M09/M21.b `src/agent/modules/interaction/{deterministicElicitationAnswerer,durableElicitationChannel}.ts` | 23、68 行；deterministic answerer 7–12、durable channel factory/ask/dispose 22–65 | headless/durable interaction adapter 局部通过；仍不替代 Gateway durable dialog ack 失败（E-13）或真实断连/部署证据 |

## 10-18 M17/X11 commit、Context 与终态合同补读

| 模块 / 文件 | 实际覆盖 | 静态判断与行为边界 |
| --- | --- | --- |
| M19/M20 `src/agent/runtime/context/CommitReceipt.ts`、`ContextStore.ts`、`loopContext.ts` | 95、185、187 行；`commitTranscript/rejectSkippedCommit/attributeCommitDraft/acknowledgeCommitEntry` 38–95；`ContextStore` 构造、snapshot/messages/receipts/reserve/validate/apply 48–157；loop context bind/read/append/remember/recover/steer/compaction/replace 13–187 | owner receipt、未知提交 fail-closed、候选隔离、Context revision/reservation、tool-call/result 配对与替换/压缩 projection 全文核对；只证明提交与 projection 局部合同，不替代 Gateway/RunRegistry durable 投影 |
| M17 `src/agent/modules/protocol.ts`、`src/agent/modules/llm/hostModelInvokerPort.ts`、`accountingModelInvokerPort.ts` | 532、328、83 行；协议类型/validator 1–532；host model prepare/materialize/settle/stream/close 66–235；accounting wrapper 9–82 | module outcome、model response identity、重复 settlement 和 stream cleanup 已读；端口层不证明 sidecar 普通错误的 unknown 传播（E-01）或真实 provider disconnect |
| X11 `src/agent/turn/TurnRunner.ts` 与 `AgentSession` finalization tests | TurnRunner 1–961；SessionEnd/state settlement、cancel/unknown/close/persistence failure 分支由 `host-turn-finalization.spec.ts` 118–213 及 `D-host-unknown-admission.spec.ts` 覆盖 | 终态优先级、unknown 不提交确定结果、取消/关闭只提交一次、已知结果在 consumer close 时收尾均有 deterministic 证据；生产 Gateway/sidecar durable projection 仍由 E-01/E-12 约束 |

## 10-19 storage 释放链补读与剩余门禁

| 文件 / 已读行 | 函数与责任 | 当前边界 |
| --- | --- | --- |
| `src/session/storage/ProjectSessionStorage.ts:1–465` | public storage/sidechain types 35–222；sanitize 239–245；transcript read 248–254；primary/child create/read 256–299；compose 309–399；restore 337–348、flush 349–352、dispose 353–364；primary/child paths 401–440；backend selection 442–465 | 全文补读；dispose 只 flush/detach，不关闭 writer/runtime。E 内存探针得到 durable=1/runtime=2，补充 E-11；父子 storage 需 caller 单独释放，不能从 parent.dispose 推断 child 已排空 |
| `src/session/storage/ProjectSessionStorageProvider.ts:1–89`、`src/session/persistence/SessionPersistence.ts:1–18`、`SessionPersistenceBinding.ts:1–18` | provider/backend ownership、native backend construction；append/load/flush contract；attach 7–18 使用 propagate subscriber 和 backend flush | provider 不拥有第二 Session；flush 是 earlier writes 屏障，没有 cancellation/close contract；订阅 detach 不销毁持有的 backend 或 writer |
| `src/session/events/SessionEventStore.ts:1–61`、`SessionRuntime.ts:1–203` | runtime append 46–84、subscribe/dispose 86–104、restore/state 106–129、flush/read 131–141、commit/publish/enqueue 143–179、JSON freeze 185–203 | 全文补读；先 publish 再推进内存 sequence；取消订阅后仍可 commit。无 runtime-wide close/fence，不能将 persistenceBinding inactive 解释为停止 append；validator 传递依赖未由此算作已读 |
| `src/session/projection/SessionProjectionDriver.ts:1–242` | construct 44–68、hydrate/query/checkpoint 70–113、subscribe/dispose 115–139、drive 141–184、build/view 186–223、guards/clones 225–242 | 全文补读；dispose 拆订阅/清理缓存且后续 snapshot 拒绝，不拥有 transcript/title；memory-only runtime 追加不等于 projection 仍可用 |
| `src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts:1–79`、`SessionProjectionCheckpointStore.ts:1–178` | schedule/capture/writeTail 45–74、flush/dispose 32–43；envelope parse/anchor/matches/helper 全文 | cache save 错误由 writeTail catch/onError 隔离，dispose 等已排队 cache save；consistent checkpoint 尝试最多 3 次。完成 dispose 不证明持久化 cache 成功，也不关闭业务 writer |
| `src/session/persistence/JsonlSessionPersistence.ts:1–69`、`src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts:1–73` | JSONL append/load/flush/prepareTail；checkpoint load/save/report/ENOENT | 全文补读；单 append 返回错误而 tail 恢复为可继续 drain；cache 临时文件 rename 失败会清理并拒绝，load 错误回退 undefined。未据静态路径宣称真实 IO 故障、崩溃或多进程一致性通过 |
| `src/session/transcript/JsonlTranscriptWriter.ts:1–330` | constructor/backend 59–77；restore/state/query 85–97；各 record 99–209；close 212–216；sidechain 223–301；append/enqueue 304–322；path helper 325–330 | 全文重读；writer close 才设置 closed，storage dispose 不调用它；关闭后无 commit scope 的 metadata append 可静默无新记录，不能把 Promise resolve 当持久保存成功。E 探针没有 commit scope，不改变 receipt 合同 |
| `tests/cli/model-provider-runtime-lifecycle.spec.ts:1–965` | 全部 20 个 test 与 fixture/provider/MCP/world/waitFor helpers；本次补齐旧表未明确覆盖的 124–779，并按当前 EOF 校准 | 静态测试体全文已读，本次未执行。断言覆盖 provider/MCP lease、staging rollback/reload 顺序、Router provider ownership；大量无 turn 执行或使用 fake provider，不断言 Session/TurnRunner/Loop/title disposer，不能关闭 E-11/E-14/E-16 |
| `src/session/events/SessionEventLogValidation.ts:1–126` | error/types 4–24、validate log 26–56、append 58–76、restore state 78–91、envelope 93–122、string helper 124–126 | 全文补读；要求 sequence 严格递增、ID 不重复、parent 不能 self-reference；此 validator 不要求 seq 连续或 parent 等于上一条，不把本轮 metadata parent 连续的 probe 解释为 validator 保证 |
| `src/session/events/SessionDomainValidation.ts:1–694` | state/errors 3–82；dispatch/queued claim/turn/step/tool/result brackets 84–356；compaction/question/permission 358–452；durable inbox/mutations 454–499；plan/todo/goal 501–575；queue 577–621；step/clone/domain entry/error helpers 623–694 | 全文补读；closed turn 拒绝后续 domain event，但 session_metadata 不在 isDomainEntry 662–686 中，不受 turn.closed 拦截；metadata 可在关闭后的 runtime 追加与上述 probe 一致。严格 domain validation 不提供 Session/runtime disposal fencing，不新增 finding或继承 A 的 queue/recovery 验收 |
| `tests/cli/local-gateway-agent-loop-deployment.spec.ts:1–777` | TCP host model/tool 30–108；one-shot delegation 110–161；TCP child abort 163–240、stdio child abort 242–299；replay/decorated reconnect 301–512；三种 model fixtures 514–682；capabilities 与 helpers 684–777 | 已按 1–200/201–400/401–600/601–777 无截断补读，本轮未运行。前四案生产 loop/default factory配合 deterministic model，第五案替换 sidecar loop 并控制 resume gate；断言 host call 一次、child signal 一次、single operation terminal，不检查完整 disposer、title、EOF pending-call 或 maps retention，不关闭 E-11/E-18/E-23 |
| `tests/agent/e2e/run-real-compaction.ts:1–472` | real-provider opt-in/config 46–81、compaction/router/context composition 82–135；native storage/seed/factory 136–208；two submits/assertions 210–304；report 306–336；repository history 338–419、budget/text/summary helpers 421–472 | 已按 1–160/161–315/316–472 全文补读，本次不执行。会读取 checkout 源码、发送真实 provider 请求、写临时 native transcript/report；仅 router.shutdown 241，没有 Handle/session/storage dispose 或 Gateway 路径，压缩 assertions 不证明 E-11 完整资源释放、X11/X15 终态与投影一致 |
| `tests/composition/real-staffdeck-seven-slot-e2e.spec.ts:1–476` | port 配置/账本 61–100；七槽 fixture 107–271；SOP handoff/权限/Knowledge outage、restart/resume/duplicate 272–391；manual compact/丢响应导入/文档生命周期/cleanup 392–476 | 第一 test 逐行补齐；Knowledge/SOP 为 StaffDeck 进程，skills/tools/context 默认 HTTP fixture，model 为可选真实或 deterministic。副作用导入丢响应被 proxy 转为 503 再查 job，并非 sidecar operation unknown 或 EOF；不能关闭 E-01/E-03/E-18 |
| 同文件 `478–1368` | native owner setup 478–619；可选真实模型分支 620–697；deterministic owner 699–799；wrong-agent/no-hit/outage/stale resume 800–935；文档/导入恢复/SOP完成 936–1029；自动压缩/因果与持久 boundary 1030–1146；同进程 Gateway 重建 1147–1184；manual/disabled profiles 1185–1273；artifact/revocation/finally 1274–1368 | 第二 test 逐行补齐。真实模型分支在 696 return，只做两次 Knowledge/tool/citation 查询，不覆盖后续 deterministic 的 SOP、compaction/restart 或 disabled profiles；LocalGateway 重建不是 host process crash。清理只 await local.dispose，不断言 title/writer/Loop/retention；A/E release 反例保持 |
| 同文件 `1370–2011` | service/proxy types；Python spawn/restart/stop/health 1385–1453；sidecar 1455–1468；proxy 1470–1514；HTTP slot fixture 1516–1594；model fixture/real config 1596–1687；YAML 1689–1825；artifact/SOP/compaction/citation/job/HTTP/port helpers 1827–2011 | helpers 全文补齐；slot fixture compaction 返回合成 summary，需与 native owner 分支区分。port-cleanup 由 active set 构造，socket/process helper 返回不证明业务 owner/pending call drain；spawn/health 失败清理与完整进程终态另需证据。本批不运行 StaffDeck、模型或外部 E2E，不继承历史通过数 |

A 对照仅为 shared-boundary reference：`A/title-factory-disposal.mjs:1–151`、A evidence 的 10-19 四案及 `run-VoXcGj` reports 已读。独立 E probe 只验证 storage detach/local writer，不继承 A 的运行通过数，E-11 与 A-DISPOSE-001 分别保持自身状态。

### 下一步实际缺口（不重复已有窄套件）

| 待补项 | 已有与缺失证据 | 下一步门槛 |
| --- | --- | --- |
| 未完整静态范围 | validation 126/694 行、deployment 777 行、real-compaction 472 行及 seven-slot 2011 行已补齐，见上表；10-19 后续补齐 formal-approval 287 行、citation 17 行及 public-host transport/adapters/admission，详见下表。传递 provider/delegate 不自动获得 E 全文覆盖，指定 sandbox 规范仍 missing | 继续按实际调用边定位选中 Port 的 generation/lease/stream drain；已读入口不需无理由重读或重复套件，不因测试绿色算满覆盖，不自动运行具外部副作用的 E2E |
| 四场景 | 启动：M09 激活回滚、M17 deployment rollback、storage 构造/restore 中途失败；断连：普通 Error unknown、真实 provider 非合作取消、dialog ack；卸载：E-11/E-14/E-16/E-18/E-22/E-23；替换：旧/新 generation、父子 storage 与 sink 的完整隔离均未闭合 | E-01–E-23 既有反例继续 FAIL/open；只对具体未覆盖窗口补证。Gateway delete `createLocalGateway:1128–1146`、Router recreate `SessionRouter:130–168`、child factory `SubagentSessionHost:199–242` 虽已读，真实完整三链动态证据仍缺 |
| UNI-01–08 | 已有模块表仍 partial/FAIL/pending；storage 的业务 runtime、投影缓存与 disposer 分离得到补证，但不证明所有 caller 的 ownership、correlation、同源查询或释放完成 | 逐项将实际 owner、写入、查询、替换与 drain 证据对应到既有表；不得从一个 scope/unit PASS 推导 UNI 全部通过 |
| X10/X11/X12 | hook 全 scope 精确一次与丢回复；host unknown/终态、title/save drain；sidecar EOF/pending-call/retention/reconnect 全链仍缺 | 保留 README 八项 unknown 的业务断言失败；worker `.js`/marker 为单独构建前置。93/93 仅 local commit/Context/finalization，不改变二者 |
| X13/X15 | E-10/E-19–E-21 scope/integrity、缺 SDK entity source；E-05/E-06/E-12 durable projection、abort project scope、多进程停止 mutation/交接仍未闭合 | 内部记录不替代缺失 SDK surface；A title 工件不替代真实 Gateway 删除/替换。真实 provider 仅既有 Linux smoke 局部 PASS，LIFE/cgroup 失败、完整 built parity、部署与历史 AR 去重继续 open |

以上是可执行的剩余工作，不是完成声明；当前 goal 为 active / 未验收。

## 10-19 Formal Fixture、Public Host 与 Router Owner 续审

| 文件 / 实际已读行 | 函数与分支 | 证据与剩余边界 |
| --- | --- | --- |
| `tests/composition/formal-approval-fixture.ts:1–287` | module readFileSync patch/profile map 21–35；listen 37–51、stop 53–59、close 61–64、ready 66–77；create/cleanup 79–107；spawn/auth/services/identities 108–197；attach/restart/discovery/publish 198–221；routingModel 223–249；subject/revocation assertions 250–281；close/rollback/type 282–287 | 全文静态读取，未 import/执行。patch 在模块加载时更换全局 readFileSync；cleanup 删除 profile key、反序 stop children、关闭 sockets，不恢复原函数，也不调用所 attach Gateway 的 dispose，Gateway 由 caller 负责。服务健康/进程退出不证明 Session/Loop/title 或业务 owner drain。默认仅 planner deterministic，其余请求必须 delegate；realRouting 要求 delegate。鉴权/撤销断言只说明测试体的预期，未继承历史 PASS |
| `tests/composition/citation-lifecycle-observation.ts:1–17` | observePreviousCitation 的 owner response 校验、structuredClone、精确 code/message 404 catch | 全文；仅 `STAFFDECK_HTTP_404` + `Knowledge citation not found` 为预期 rejection，其他异常继续抛。未运行真实 citation lookup，不把不可达/任意 404 当 stale-owner evidence |
| `src/composition/publicHostHttpTransport.ts:1–72` | route/auth/method 10–15；abort listener 16–19；body/principal/operations/input 20–41；provider call/response/stream 42–64；error/finally 65–72 | 全文；req.aborted/res.close 向 provider signal 传播，pipeline 等流传输，finally 拆 listener；函数本身不拥有 session/Port generation lease 或 provider disposer。静态 propagation 不是实际模型取消/EOF drain |
| `src/composition/publicHostWire.ts:1–35` | invalid、isHostCapabilityStreamBody、encodeHostCapabilityStream、operation/header whitelist | 全文；NDJSON object 序列化一次，bytes/string 原样转发，其他 chunk 拒绝。未从 wire framing 推断 operation 精确一次或 durable receipt |
| `src/composition/nativeApprovalSessionResolver.ts:1–115` | admission scan 6–21；read-only SQLite owner 24–34；resolver 39–63；formal admission authentication 68–115 | 全文；metadata 必须 host-admission/snapshot 且身份一致，唯一项目匹配才返回；SQLite finally close；三个 HTTP read 共用 abort/5s timeout，鉴权错误返回 undefined。无实际数据库/StaffDeck请求执行，不提升 approval 或 X15 验收 |
| `src/composition/nativeHostCapabilityProvider.ts:1–280` | types/supported/gaps 22–80；response/record/string/model/budget/descriptor/skill helpers 82–163；call dispatch 166–266；error mapping 267–280 | 全文，但不是此 checkout `createLocalGateway.getPublicHostCapabilities` 选中实现。只归入可达性区分；它的 tool/skill/model stream 责任不能替代正式 runtime adapter 或各 delegate owner 的证据 |
| `src/composition/publicHostRuntimeAdapter.ts:1–191` | selection types/method table 13–62；unavailable/invalid/record/string/method 64–89；provider 94–167；callback transport 170–172；domain host client 179–191 | 全文；operations 由已绑定 method 决定，调用前检查 abort、向多数 Port 传递 signal，返回 stream body 不等消费完成。read_sop_authority 分支不传 signal；未据此新增 lifecycle finding。adapter 无 lease/dispose，选中 Port 的 owner/drain 须单独核对 |
| `src/cli/createLocalGateway.ts:1504–1534` | getPublicHostCapabilities 解析当前 runtime、active model/text parser、skills/authority selection | 定向实际装配已读；使用 `createRuntimeHostCapabilityProvider`，tools/task methods 未挂载，不可拿 native provider 的 supported list 代替正式公开能力。active model Port 的 generation/lease 传递依赖仍需单独逐行覆盖 |
| `src/gateway/SessionRouter.ts:130–208,327–369,421–452,487–520`、`InProcessGateway.ts:1989–1996` | replacement/previousDisposed、close/project close/dirty、shutdown/factory drain、eviction 和 Gateway close | 关键 owner 路径定向重读，并新增 E 独立三路径 + Session 对照内存 probe：旧 handle/scope disposed 不等于 title/Loop/writer 释放；replacement 新 runtime=0 说明本案迟到写只在旧 runtime。其余 Router 已有静态覆盖不据此重复累计 |

E-11 本次动态证据对应 M21.a/b UNI-04/07/08 和卸载/替换场景：三条路径 storageDispose=1、writer.close/loop.dispose=0、title 未 abort、late old metadata=1、durable late=0。直接 Session 对照能 fence title，却不 dispose handle/scope/storage，证明需要装配 owner 共同完成两侧责任。本批不关闭 finding、不算完整四场景/X15，不覆盖正式 Gateway delete、同一持久存储旧/新 writer 并发或父子 continuable/one-shot；下一步仍须针对这些实际窗口及选中 Port generation 取证。

### 选中 Port 传递所有权与 E-24

| 文件 / 实际已读行 | 函数/owner | 判定 |
| --- | --- | --- |
| `src/composition/activeRuntimeModelPorts.ts:1–161` | input/object/positive 8–29；canonical types/public messages 31–81；prepare selection/catalog/budget/validate 84–140；public prepare/stream 141–161 | 全文；捕获所选 model runtime，catalog 为 callback；stream 在 response 创建时调用 runtime.model.stream，AbortSignal/timeout 传给 model。没有自己创建第二 model owner，也没有独立 lease release；未启动 stream 的关闭窗口新增 E-24 |
| `src/composition/activeRuntimeTextParsing.ts:1–66` | types/error 4–14；extension/media/limit/abort 16–33；PDF nested finally 35–54；UTF-8/end abort/result 55–66 | 全文；stateless，不持有 project generation。PDF document/page/structured text 有逐层 destroy，当前仅静态证据；本轮未导入 mupdf/执行 PDF 或把它算 sandbox/资源联合通过 |
| `src/composition/nativeSopAuthority.ts:1–34`、`createLocalGateway.ts:932–977` | reader input/owner/catalog/admission/revision；factory sessionAdmission load/auth/finally storage.dispose 与 authority/approval 装配 | 全文/定向范围已读；authority read 无 signal 参数，sessionAdmission 的 formal auth 用自身 timeout。该分支生命周期仍局部，不据此新立取消 finding，未执行数据库/StaffDeck |
| `src/model/providers/ModelInvocationProviderRegistry.ts:1–316` | register/replace/unregister 80–114；acquire/release 115–137；stream/complete 139–157；query 159–182；dispose/current/entry/registration/retire/drain/guards 184–268；native adapter/facade/missing 271–316 | 本轮 1–265 与 260–EOF clean 补读，实际函数责任已核对。E-24 仅跨边 ownership：未启动 stream 先 acquire、return 不进 finally；不将 M12 全模块划入 E 或宣称 B acceptance |
| `src/cli/ProjectModelRuntimeBundle.ts:1–71`、`ProjectRuntimeRegistry.ts:390–452,1330–1381` | bundle stage/native/provider/borrowed modelFactory/dispose；project lease/retire；resolve/cache；published generation drain | bundle 全文，Registry 仅列出的定向 owner 范围。modelFactory 保留调用方 lifecycle，native/registered provider 由 registry own；project session lease 与 provider invocation lease 分开，不能用 sessionLeases=0 推断 provider drain。正式 public-host resolve 不直接 acquire session lease，但已开始 model stream 有 provider lease，不把 absence 写成必然提前 dispose |
| `tests/model/providers/model-invocation-provider-registry.spec.ts:1–160`、`tests/composition/public-host-sop-model-provider.spec.ts:1–35`、`tests/composition/active-runtime-text-parsing.spec.ts:1–16` | provider replacement 已开始 stream、completion unregister、失败隔离；native provider model/catalog；PDF/UTF8/limits/pre-abort | 测试体全文已读，本轮未执行。现有 registry 测试在消费 stream 后才 retire，未覆盖 return-before-next；native provider 案不是正式 runtime adapter；text parse 不能补 model lease。没有累计历史 PASS |

新增 E-24 将 M21.b UNI-04/07/08 和运行断连/主动卸载的 public-host 未启动流窗口记为 FAIL/open；M12 联合责任单独标明，X10/X11/X12/X13/X15 整体不变。两个独立 probe（内存 iterator/合成 response 与真实 localhost HTTP close）均 exit 0，均非测试 PASS，无外部 provider/文件写入。下一步正式 LocalGateway generation reload/shutdown、同一持久路径 delete/replacement、父子 owner 和既有 UNI/X 门禁仍缺。

## 10-19 父子 Continuable 与 One-Shot Owner 组合

上一轮为 progress：E-24 反例、脚本、函数覆盖已进入四文档。本轮 HEAD 实查仍 `44440c9fd23eacc73d0826e662f746bd28da5aa1`，goal active；未复跑既有绿色套件。

| 文件 / 本轮实际重读 | 函数与责任 | 新的行为边界 |
| --- | --- | --- |
| `SubagentSessionHost.ts:1–289` | bind/unbind exact parent 74–82；setChildConfigurator 84–86；create/inspect/resume 88–145；createChild 147–261；requireBinding/seed/abort 263–289 | 全文；manager owns child handle，host 用父 binding 和 storage 构造，rollback 按 handle/composition/storage 清理；factory 成功 handle 仍没有 Session disposer。新内存组合补 E-11，不以 host.catch 证明所有 Loop 已释放 |
| `SubagentContinuationManager.ts:1–762` | request/activation types/constructor/getters 1–171；start 173–279；followup/disposeChild/drainDescendants 281–335；dispose/finish/child-first disposal 337–409；ownership/wake/state/watch 411–495；rollback/notify/cold resume/admit/authorization 497–665；transaction/lock/rollback/terminal helpers 667–762 | 按 1–240/235–460/460–715/715–EOF 重读，无截断。parent dispose-start 调用 drainDescendants，child handle abort/drain 后 manager 才移除 activation；snapshot terminal 先于 projection teardown。新实证 child signal abort、manager size0，不等于 child Loop/writer disposer已调用 |
| `SubagentRuntimeComposition.ts:1–227`、`SessionSubagentContinuationBundle.ts:1–83`、`GatewaySubagentRuntimeBundle.ts:1–100` | child scope/tools/permissions/config；attach parent/descendant drain/tool registrations；manager/providers/agents boot disposal | 全文重读。新 probe 使用生产 attach，仅 childConfigurator 加计数并委托同一 attach；父子两个 scope/storage 各释放但 writer/Loop 各0。全局 provider family 关闭不是 child Session destructor 的替代 |
| `SubAgentSession.ts:1–457`、`SubagentProvider.ts:1–152` | one-shot named/fallback provider/run handle；runSidecar resource finally；sidechain borrowed writer；provider prepare detached spec、start 动态导入 | 前者本轮完整单文件输出，后者初次合并输出截断后以45–152重读，旧全文覆盖保留。one-shot runSidecar 直接 finally dispose Loop/runtime/MCP/scope，区别于 continuable handle。三态生产 Port probe 验证 loop dispose 不被 run throw/abort 跳过，不是实际 sidecar/provider 结果 |
| `OneShotSubagentPort.ts:1–95`、`SubagentProviderRegistry.ts:224–253`、`AgentRegistry.ts:1–115` | Port options/fork API开头；continuable prepare lease finally；register/replace/remove/dispose exact handle | 本轮定向重读，OneShot remainder 不新增全文件覆盖（先前已读1–545；本轮合并cat被总输出截断，不计新全文）。动态 probe 实际穿过完整 fork/catch/finally，但不把执行范围当逐行阅读。AgentRegistry 在父 dispose-start 期间保留 exact handle，用于 child drain |

独立 probes：continuable 父关闭使在跑 child abort，父子 storageDispose=1、persistence inactive、scope/handle disposed，但 writer.close=0、loop.dispose=0；one-shot success/throw/abort 各 loop.dispose=1→sidechain.dispose=1→parent completion，success/abort 保存 child result，throw 无 child result。前者为 E-11 共同释放反例，后者为已开始 one-shot 正常/失败/取消 finally 的局部对照，不合并成全树 PASS；未覆盖嵌套孙代、settlement notice 失败/持久恢复、真实外部 provider、正式 Gateway delete/reload、背景 observer 停机或非合作取消。

正式 Gateway delete 仍缺动态证据：`createLocalGateway.ts:1128–1146` 会执行磁盘删除，包括 subagentsDir；当前仅允许四文档写入，故本轮没有用真实目录/文件写删来构造删除结果，也未以自定义内存 delete callback 冒充该正式路径。下一步可继续只读取其选中 native adapter/data-plane 的删除/释放责任及已有工件，外部实测需遵守原写入边界；不据此标 blocked，仍有 UNI/X 未读依赖和有意义的内存反例可推进。

删除路径传递静态核对：`NativeSessionStorageAdapter.ts:1–145` 全文重读（create 58–69、path 72–84、catalog 87–107、validation 109–145）；`ProjectSessionDataPlane.ts:1–122` 全文读到 EOF（types/errors 18–62、selection 65–92、unavailable ports 94–122）。data-plane 没有 delete Port，native adapter 是 layout/native writer contract；不能从自定义 persistence 支持 catalog/fork/replacement 推断支持 delete。`ProjectRuntimeRegistry.ts:507–519` 每次 createPersistentSessionStorage 都创建新的 storage；`:840–882` ephemeral delete 先 storage.dispose 再 rm，和 `createLocalGateway.ts:1128–1146` persistent delete 没有 finally storage.dispose 的路径不同。后者新增 cold storage 的订阅/flush 责任列为 E-11 caller-side 待证线索，不因静态 absence 就新增泄漏 finding；删除失败、中途 teardown 和迟到 writer 仍需实际 owner 计数。未据本轮静态读取继承先前26/26或169/169为删除合同通过。

## 10-19 M09/X10 Active Projection 与 Attach 回滚

前批父子/one-shot 和本批 active hook observer probes 都取得新行为证据，判 progress；没有以重述门禁替代推进。HEAD 仍 44440c9fd23eacc73d0826e662f746bd28da5aa1。

| 本批实际读行 | 函数与责任 | 证据与范围 |
| --- | --- | --- |
| `SessionInteractionBundle.ts:1–358` | constructor 115–265、attach 272–321、SDK settings/merge/URL 324–358 | 全文重读；SDK ConfigChange/FileChanged 独立 HookRuntime 共享 bus；own 注册与 reverse rollback 两路径均会触达子 dispose。普通 command config 不等于 SDK config hook |
| `GatewaySessionLiveProjectionBundle.ts:1–175` | attach 71–122、publish 124–142、disposeSubscriptions 145–165、guards 167–175 | 全文重读；实际选中于 ProjectSessionRuntimeBundle 669–679；每个 probe scope 只安装一种格式。没有继承历史31项测试为本批执行结果 |
| `LifecycleRuntime.ts:1–89`、`HookExecutionEventBus.ts:1–99` | lifecycle delegate/dispatch/effects；bus subscribe/emit/dispose/exact subscription | 全文重读并实查 EOF；dispose 静默停 observer，局部 run result 独立保留。没有持久事实提交或 gap 记录 |
| `GatewayHookExecutionProjection.ts:1–76`、`HttpHookExecutor.ts:1–60`、`CommandHookExecutor.ts:1–68` | native/SDK mapper；fetch outcome/header；shell/abort/output | 全文重读且 wc 核对 EOF。受控执行口只表示生产 executor/composition 组合，不是 HTTP/进程/provider 真实副作用 |
| `AgentScopeLiveEventBus.ts:1–194`、`AgentRuntimeScope.ts:1–310` | bus publish/admission/drain/ancestor/error/exact subscriber；scope own/create child/dispose 与 registerServices 前段 | bus 全文重读并校正旧177行；scope本批仅1–310，不新增全文件覆盖。201–209 teardown 先停 live admission，225–239 再拆 effects；scope.state 在进行中仍 active 不能代替 liveBus.state |

八场景生产组件 probe 与独立 attach failure probe 均 exit 0、不计测试通过数。config-first/file-first 只释放 exact owned effect，active scope/liveBus 下两个主 dispatch 均完整业务返回，observer inactive、投影只首次 started；control 完整。整体 scope-dispose 则 liveBus 已 disposed，只作主动停接单对照。第二 own 抛错为显式 fault injection，不能推断正常 active scope 自动失败或正式 factory 继续复用。沿用 E-08，限定 active consumer 窗口；无外部模型/HTTP/WebSocket/SDK Query、真实主机独立卸载命令或文件写入。E-09/E-22、四场景与 UNI01–08/X10/X11/X12/X13/X15 仍未验收。

正式 factory 反向对照追加：`createAgentSession.ts:1–245` 本批全文重读、`AgentSessionRuntimeBundle.ts:265–334` 和 `ProjectSessionRuntimeBundle.ts:458–463,669–679` 定向重读、`AgentSessionScopeBundle.ts:1–134` 全文重读（wc 核对 EOF）、`GatewayBackgroundTaskCompletionProjection.ts:1–37` 全文重读并校正旧36行；前者 catch rollback 会释放 owned scope/storage，Project composition 传 ownedLifecycle=true，scope bundle:88–123 将生命周期纳入真实 owner。正式 createAgentSessionWithStorageAsync fault injection 证实 await rejection 后 scope/liveBus disposed、storage inactive、late dispatch 拒绝；但 loop/writer=0、未发布 handle active，沿用 E-11。synthetic Loop 未 run，memory backend 无磁盘，投影无真实交付。既有 interaction 测试132–180本批仅静态重读，未冒充本批执行或全场景覆盖。

## 10-19 M19/M20 Producer Owner 水位续审

前一 goal turn 已修改四文档并补 active projection/factory 对照，为 progress。本批 HEAD 与 dirty status 路径/状态仍与前批一致。没有复跑既有绿色套件；新增 E-25，将原 producer ended/owner pending 细化为共享身份却独立 owner 计数的具体 FAIL，不把整体 M19/M20/UNI/X 标通过。

| 实际读取范围 | 函数/责任 | 覆盖与缺口 |
| --- | --- | --- |
| `RuntimeObservation.ts:1–173` | isRuntimeRecord 37–47、retainProducer 73–84、construct/current/drop/run/child/remote 86–103、record/accept/logger 105–121、span/lifecycle/flush 123–153、observeGenerator 157–173 | 本批全文；共享 producer 对象不包含 owner 计数，child/remote 对象有独立 producerOwners。release 幂等只约束单个闭包，不防共享 producer 提前 ended，E-25 |
| `TraceStore.ts:1–305` | sink 23–59、project 61–82、factory 84–96；query 98–257：读取/去重/序号/结束水位/选择/Context/provider join；validation/helpers 259–305 | 分段完整重读至 EOF；owner 不在 trace 中，query 按最新 sequence ended 判完整；同一有效 source 窗口从 complete→incomplete→complete，E-25。batch.ended OR 分支仍待合法 wire 尾部反例，不与 owner 反例混计 |
| `ObservationBuffer.ts:1–38`、`EntityTracking.ts:1–100` | buffer emit/merge gap/cap history/snapshot；entity validate/emit/flush/query | 全文重读、wc实查。前者 bounded replay 不拥有 producer owner；后者就是 RuntimeEntityStore 所在文件。初读猜错 RuntimeEntityStore.ts 路径失败不计阅读，也不把 entity 与 TraceStore query 混作同一历史 |
| `agentLoopSidecarServer.ts:1–454,570–612,673–702` | serve/handshake negotiation/active execute；publisher 272–310、flush/final/cleanup 337–449；resume/replay；connection/send | 本批定向阅读，非 server 全文件新增覆盖。publisher 手动 producer.started/ended，client:578–585 接收并记录 batch.producers；这不是 child retain 反例的自动生产触发证明 |
| `agentLoopSidecarClient.ts:557–596,1165–1208`、`protocol.ts:287–308` | receive observation 验证/accept/batch；dispatchModule remote correlation；observation schema shape/gap bounds | 定向阅读；wire ended 无显式 producer terminal sequence，仍待合法生产反例。dispatchModule remote 只建立相关 span，本批未见它 retain producer |
| `AgentHandle.ts:60–122`、`TurnRunner.ts:160–216`、`InProcessGateway.ts:1143–1160,1484–1490` | Handle retain/settled/release；Runner retain/finally；Gateway own并传原对象 | 公共 observation 注入 child/remote 可复现 E-25；默认 Gateway 同对象链是相反边界，不能宣称默认 Gateway 提前结束 |
| `runtime-observation.spec.ts:1–80`、`trace-store.spec.ts:1–132`、`observation-transport.spec.ts:1–62`、`E-observation-review.spec.ts:1–123` | same-object multi-owner；Context/provider join；replay/gap/terminal；streaming observation/pending flush；child/remote loss | 前三份全文静态重读、EOF实查；第四仅所列行，不新增全文件覆盖。本批均未运行。现有 parent/child loss 案只证明 lostRecords共享，没有 retain 子对象；streaming negotiation 案不证明 owner共享 |

行为证据：三条独立内存 probe exit0（初步 query/完整 Context-provider fixture query/生产 Handle注入），完整 query 与 Handle 脚本/输出见 evidence.md。本批无文件写入；query 仅在进程内替换 builtin readFile并恢复，固定 trace/log 内容不是实际磁盘 JSONL。Handle Session为synthetic generator，ContextStore/Observation/Handle/query为生产对象；provider log为fixture，无模型请求。E-25 对应 M19/M20 与 M21.a 的 UNI-02/04/05/07/08、X13 当前 FAIL；sink drain、默认 Gateway/实际 sidecar/真实持久重读、batch-ended水位和其他四场景仍 partial/pending。E-01–E-25 当前 confirmed/open，历史 E-24 及更早段落保持原批次含义，旧AR去重仍缺。

既有表更新解释：M19 内部卡中“ended水位/producer释放异常仍 pending”、M20 的“producer ended水位未齐”现由 E-25 的明确 child/remote owner 反例替代该局部 pending；整体查询/释放仍不完整。四场景表 M19 主动卸载列增加 E-25 shared-producer owner FAIL，替换 sink/新 generation 仍 pending。UNI-02/05/07/08 对 M19 和 M20 增加提前 ended/false complete FAIL，UNI-04 对共享 producer owner 装配增加 FAIL；M21.a 只登记公开 observation 注入责任，默认同对象路径不加此失败。X13增加该 owner→query 具体反例，不改变 X10/X11/X12/X15 的既有失败。没有任何模块因此取得整体 PASS。

## 10-19 M21.c/X15 已知结果与交付尾部

上轮E-25新增行为和四文档落盘为progress，当前HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，dirty路径/状态不变。起初沿摘要称client未读，实际本文件107行已完成1–4019全文；本批据当前记录纠正方向，只补有依据的定向阅读与行为证据，不重复算全文覆盖。

| 本批实际重读 | 函数/责任与判定 |
| --- | --- |
| `packages/sdk/src/client.ts:720–820,997–1256,1320–1351,1725–1775,1990–2025,2668–2689,2731–2757,3012–3150,3221–3266` | mapper/Query initialization、stream.next/result/return/abort/close/hosted-hook/ephemeral删除/mirror/timeout，replacement phase与resource run observer关闭。首个业务终态不使stream停止；后续catch重新写finalResult。保留SessionEnd可达性是明确意图，不能提前断流作为修复。E-12补证，close/timeout中初始化仍异步推进为后续待证线索，不凭静态absence新增finding |
| `packages/sdk/src/transport.ts:1–115,245–348` | contract/connect/retry、response-to-stream failure、sequence/final/notification/failPending/mapError/AsyncEventQueue；wc核对EOF348 |
| `src/gateway/server/GatewayWsConnection.ts:1–90,95–265` | hello/auth、submit streaming到final、tail exception response、close触发interaction/abort；正式尾部throw有明确wire路径 |
| `InProcessGateway.ts:459–466,1785–1796`、`module-entity-contract.zh.md:513,562,615–617`、`SDK SOP:246,367,694,724,905–909` | non-blocking维护公开Port、release顺序与业务/交付边界；只引用当前已读规范要求，未改规范 |
| `packages/sdk/test/transport.test.ts:1160–1204,3420–3552,4650–4688` | embedded close、正常query/result、notification、控制接口、loadTimeout；本批静态片段重读，未重跑121/121。正常terminal/final测试不覆盖first result后tail throw |

行为：公开SDK3终态×3尾部fixture九场景，以及独立production Session/TurnRunner/Router/InProcessGateway/GatewayWsConnection/SDK真实localhost WS正常与post-turn throw两案，均exit0、不计测试PASS。网络案Loop是synthetic success、Transcript为生产内存writer，无文件/Registry/真实provider。保存一次success且wire已发completion之后，SDK最终failed；控制completed。E-04释放异常与E-12结果覆盖沿原ID登记，当前25项不变。M21.b/c UNI-03/06/08与X15增加该明确FAIL，持久/重连/真实provider/全部cleanup窗口仍partial/pending；X10/X11/X12/X13不自动继承。本批未运行建置、依赖安装、源码改动或外部部署。

## 10-19 M21.c/X15 SDK 初始化超时与迟到 Hook Listener

上一轮真实WS尾部异常补证为progress；本批HEAD仍44440c9fd23eacc73d0826e662f746bd28da5aa1，dirty路径/状态与前批一致。只沿已登记init-close线索定向阅读和取证；新增E-26，不重复运行绿色套件、不改变源码或测试。

| 本批实际读取/重读 | 函数与结论 |
| --- | --- |
| `packages/sdk/src/client.ts:980–1250,1725–1765,2675–2760` | constructor/abort listener、initialize/timeout/collectPrompt/start hooks/submit、next/result、close/closeHostedHooks、withTimeout和公开factory；初始化续体不复核停止状态，timeout后已done Query无法靠next/result清理迟到listener，E-26 |
| `packages/sdk/src/transport.ts:1–295` | connect/open/retry/hello、request/stream/send/close、response/final/sequence；stream在closed后调用但send失败，wire没有submit_turn。后续296–348本批未新增阅读，前批全文覆盖不受影响 |
| `packages/sdk/src/hook-server.ts:1–403` | constructor/events/validation 1–68；start/close/startInternal 70–128；handleRequest/runMatcher 130–212；input/deferred/native mapping与merge/validators 214–292；invokeCallback 294–336；body/path/publicURL/host/clone/listen/close/isLoopback 338–403 |
| `packages/sdk/test/transport.test.ts:4655–4690`、`types.ts:300–317` | timeout测试卡hello且随后close，缺少晚prompt/listener断言；types明确暴露loadTimeoutMs。仅此范围阅读计覆盖，意外完整nl输出被截断不计types全文阅读 |
| `module-entity-contract.zh.md:505–519`、`docs/sdk/pilotdeck-sdk-development-sop.zh.md` 定向词检索 | 复核投影交付与owner边界；SOP仅定位既有已读规范，不新增全文覆盖。首次不存在通配路径的搜索失败不计阅读 |

hook-server本批1–403分段全文读至实查EOF，包含callback/body/listen/close辅助函数。真实localhost WS/HTTP与独立server起停交错两条最终probe均exit0、不计测试PASS。前者是公开createQuery+默认transport+生产hook server，但WS peer为最小协议fixture；timeout后真实POST两次200，Query.close后关闭；explicit-close迟到start由仍在途的next catch清理。后者三次start/close均在close返回后真实POST200，第二次close后关闭。无磁盘、真实provider或生产Gateway/Registry。

首轮network fixture错误向submit_turn发送成功response，生产transport按协议关闭stream，control HTTP已关闭导致断言失败exit1；第二次诊断相同。修正为只发seq0非final事件后最终脚本通过，随后增加独立Query.close检查并再次执行，完整失败差异/最终脚本输出保存在evidence。没有把失败样本隐藏或算产品失败。E-26将M21.c UNI-04/07/08与X15初始化超时/主动关闭局部窗口登记FAIL；不是四场景/UNI/X全部完成，MCP late-start、caller abort、生产Gateway SessionEnd仍pending。当前E-01–E-26均confirmed/open；E-01八项业务FAIL、worker构建前置、SDK entity缺失、Linux LIFE/cgroup与历史去重/部署边界继续保留。

## 10-19 E-26 Caller Abort 与 MCP 初始化交错续审

上一goal turn新增E-26且完成四文档/可复核证据，为progress。本批再次核对HEAD44440c9fd23eacc73d0826e662f746bd28da5aa1和dirty路径/状态，未变。只读目标SDK与已有正式Gateway探针接线，未重跑绿色套件。E-26补强，不新增编号，当前26项confirmed/open。

| 实际阅读/重读 | 函数、边界与结果 |
| --- | --- |
| `packages/sdk/src/client.ts:1315–1360,1620–1715,2500–2565,2590–2638,3950–3985` | abort/interrupt先await initialize；MCP动态控制、prepareGatewayMcpServers、hosted判定/公开factory/loopback；timeout有专用检查/rollback，non-strict close没有同样补偿 |
| `packages/sdk/src/mcp-server.ts:1–259` | constructor/tool metadata/validation 22–63；config/start/close/startInternal65–133；createProtocol/tools/list/call135–184；schema186–196、result198–203、error205–207、timeout209–217、path219–223、publicURL225–233、host235–237、listen239–247、close249–259；分两段全文至EOF259，关键69–133带行号复核。MCP Client/StreamableHTTP使用库实现 |
| `packages/sdk/src/types.ts:905–950,1040–1090,1220–1260` | server start/close endpoint合同、MCP session配置类型、Query abort/close等公开控制；仅本批所列范围，不重记全文 |
| `packages/sdk/test/transport.test.ts:1–25,2350–2420,4055–4110` | 标准MCP Client/server正常工具与timeout测试、pre-aborted对照；只读未运行。已有pre-aborted测试不涵盖初始化中caller取消 |
| `docs/sdk/pilotdeck-sdk-development-sop.zh.md:516–534`、既有evidence正式WS脚本3235–3305 | 连接close/handshake合同；生产Session/Router/Gateway/WS接线复用。SOP MCP等其他行仅词检索，不新增正文覆盖；原实现静态全文覆盖沿前批，不因脚本导入虚增本批阅读 |

SDK/default transport + 真实WS probe：pre-aborted无wire/hook；prompt等待中signal与abort方法两案在放行后submit_turn→abort_turn，最终aborted；signal案迟到hook starts时signal已取消。正式Gateway/Session/TurnRunner/WS probe反向限定：同序列确实可达，但Loop0、无saved result；正常对照Loop1/success/completed。原fixture额外同时run.next/result的第一版最终failed，exit1；最终脚本消除并发消费，只支持初始化停止后提交证据，不把首版失败隐藏或外推精确根因。

MCP四场景：直接start/close后实际标准MCP call成功，第二close后关闭；Query.start入口显式gate下，timeout/strict-close两案迟到server被补偿关闭、无call；non-strict close留server.config/可call，重复Query.close仍可连接，显式server.close才关闭。真实MCP handler仅内存计数，WS为最小peer，没有生产注册工具；正式Gateway取消案不使用MCP/hook，无真实provider。三条命令均exit0、不计suite PASS，所有server/socket/Session owner在finally清理，无文件写入。

E-26向M21.c UNI-04/07/08与X15增加caller取消/MCP晚发布FAIL证据，保留timeout/strict补偿和Gateway未启动Loop的通过边界，不关闭四场景整体。真实Gateway SessionEnd/hook+MCP组合、多start并发、model/connect/session各await点、历史去重和其他外部门禁仍未完成；E-01八项业务FAIL、worker构建前置、entity surface缺失、Linux LIFE/cgroup与部署边界不变。


