# D 协议修复登记

状态：修复与 D 定向验收完成，源码冻结交 E 产品候选；C 已独立复签工具与 legacy 身份，外部 KM 独立复签待回执。实际 get_goal=null 后创建本轮有界无预算 goal；主工作树基线 `7246f44eaadc539621889ef84ba3d648cf22dfa2`，原 dirty `pnpm-lock.yaml` 保留。

## 唯一写集

PilotDeck root：`/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck`。

- `src/tool/protocol/errors.ts`：规范化保留 unknown 语义、来源码与恢复细节。
- `src/tool/execution/ToolRuntime.ts`：canonical error 投影保留 unknown。
- `src/tool/execution/errorRecovery.ts`：unknown 专用恢复建议，先查询原 owner，禁止盲重放。
- `src/composition/domainPorts.ts`：仅 legacy KM 每次逻辑调用生成跨实例唯一 operationId，保关联校验/权限/authority；不改 skills。
- `tests/tool/D-protocol-remediation.spec.ts`：新增真实 socket→KM 工具→ToolRuntime unknown、前置拒绝与恢复建议回归。
- 本文件。

外部 KM 原源码：`/Users/a1/.codex/worktrees/standalone-alpha1-20261013/StaffDeck/knowledge_core`；Git root 为其父 `StaffDeck`，实际 HEAD `1b64862fd04fa072ebdccde8568fc7fdb5c46d35`，修复前 `git status --short` 空。已读该 root 的 AGENTS.md。

- `src/knowledge_core/kernel/use_cases.py`：queued 原子 claim；在途取消只记 cancel_requested；处理链结束后才确认 cancelled；保事务内取消写 guard。
- `src/knowledge_core/kernel/runtime.py`：close 先停止任务接纳再 drain 原 executor，不新增领域 store 或调度器。
- `tests/test_modular_kernel.py`：更新两个既存取消场景为 request→drain 语义并保正常导入/重启检查。
- `tests/test_protocol_cancel_drain.py`：新增取消期间状态/finished_at、queued 不启动、取消竞争与 close 后拒绝接纳的定向回归。

构建与安装仅在稳定外部工件 `/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/D` 内进行。禁止修改共享安装、dist/node_modules、lock，不 commit/push/provider。

## 协议方案与交接

- D-P1-01：`result_unknown` 是明确工具错误分类，规范化不把它变普通失败。保 outcome、来源 code/details 与原工具调用身份；恢复只允许先查询 owner，不能因输入修正盲重放。
- C-P2-03：legacy Port 每次 call 是新的逻辑操作，随机唯一 operationId，与 transport requestId 分开；Port 自身无自动重发。C 独占新增 `tests/protocol-remediation/legacy-km-identity.spec.ts`，独立验证不同 import/跨实例身份及原响应关联；不引入调用方身份覆写 API。
- D-P2-02：queued→running 用原 jobs 表 CAS；queued 取消后不能开始 parser，在途状态为 cancel_requested 且无 finished_at，parser/处理链实际退出才 cancelled。不可中断的同步 parser 诚实保持 pending；不伪造停止，仍阻止后续内容事务提交。关闭先停接纳，再等待原 executor。
- D-P2-01 Web deadline 归 E 唯一 writer，本组不改 Web 文件。
- C 独立复核；修复后交稳定探针、精确 diff 与隔离 wheel。原失败日志保留，不用旧正常路径代本轮验收。

## 实际实现与验证

稳定工件根：`/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/D`。

| 原项 | 最终行为与实际结果 |
| --- | --- |
| D-P1-01 | `normalizeToolError` 将带 outcome/details outcome 或明确 unknown code 的异常投影为 `result_unknown`，保来源码/owner details；canonical error 保 outcome，ToolRuntime 补 toolCallId/sessionId/turnId。恢复 class 为 result_unknown，先查 original owner、Do not replay。原 socket 反例扩展为 disconnect/body-read/timeout/abort 四种派发后故障，各实际 mutation=1，无重放；invalid input/pre-abort 零 mutation 且原分类不变。新六案与原 error-recovery 八案合计 14/14、exit 0，`tool-first.log`。C 独立运行六案 exit 0，有限复签见其 `C/D-independent.log`。 |
| C-P2-03 | legacy KM 每次 call 用 randomUUID 生成 operationId，保原 requestId 与 HttpModuleClient 关联验证。C 独立真实 HTTP 专项从 operationId 唯一数 1≠3 的红到绿；本组运行 knowledge-core、knowledge-agent 与 C 新专项合计 13/13、exit 0，`km-port-regression.log`。跨实例 requestId 可在各自 transport scope 重复，不新增全局唯一承诺。 |
| D-P2-02 | 原 jobs 表 queued CAS claim；queued 取消后 worker 不启动 parser；running 只写 cancel_requested，finished_at 保空、payload 保留至 worker 退出；parser 返回/抛错后才 cancelled并清payload；原 Content.write 事务取消 guard 原样保留，并在处理前增加检查。close 先 stop_accepting 再 shutdown(wait=True)。源定向 15/15、exit 0，`km-source-tests-pinned.log`；最终隔离 installed wheel 定向 16/16、exit 0，`km-wheel-tests.log`，包括正常 minimal 导入/查询路径与十种 composition 取消/重启回归。 |

工具定向 strict/noEmit（四生产入口及新回归，NodeNext/ES2022/strict）实际 exit 0，`focused-strict-first.log`。Node 实查 `v22.23.3`。两仓精确 tracked 写集 whitespace check 无诊断；原其他组改动和 dirty lock 保留。没有共享构建输出。

### 隔离构建与安装

外部源码仅复制构建所需 `src/`、`pyproject.toml`、`setup.py` 到 `D/km-build-source`，在其中 build --wheel --no-isolation，输出 `D/wheels/knowledge_core-0.1.0-py3-none-any.whl`。日志 `km-wheel-build-final.log` 实际 exit 0；通过 uv 在 D 新 venv 安装，`km-wheel-install.log` 实际 exit 0。

- 最终 wheel：`/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/D/wheels/knowledge_core-0.1.0-py3-none-any.whl`。
- Python：`/Users/a1/.codex/artifacts/pilotdeck-protocol-remediation-20261022/D/km-venv/bin/python`。
- `env -u PYTHONPATH .../python -B -c 'import knowledge_core; print(knowledge_core.__file__)'` 在工件目录执行；`km-wheel-import.log` 实际指向 D 新 venv `lib/python3.14/site-packages/knowledge_core/__init__.py`，不是源码。
- 安装版命令：`env -u PYTHONPATH <上述Python> -B -m pytest -q -p no:cacheprovider <外部root>/tests/test_protocol_cancel_drain.py <外部root>/tests/test_modular_kernel.py -k 'cancel or concurrency or minimal_has_no_optional_storage'`，cwd=D 工件根。16 passed / 19 deselected；一个既有 Starlette/httpx 弃用提示。
- 生产精确 diff：`pilotdeck-source.diff`、`km-source.diff`；新增测试在各自已登记源文件，未计入 tracked diff。

### 保留的首失败与中间失败

原审查反例日志仍在 `pilotdeck-standalone-integration-20261021/D/protocol-audit`，不覆盖为 green。C 的 legacy red 见其稳定 `legacy-km-before-fix.log`。

- `km-source-first.log`：旧产品 venv 没有 pytest，exit 1，未修改该环境。
- `km-env-install.log`：最初未固定版本的依赖安装在下载 SQLAlchemy 时持续等待，主动结束，exit 143；改用旧产品已安装版本清单 `km-dependencies.txt` 在 D 新 venv 安装，`km-env-install-pinned.log` exit 0。
- `km-source-tests.log`：新 venv 安装尚未结束就启动 pytest，仍缺 pytest，exit 1；修正依赖后执行 `km-source-tests-pinned.log` 成功。不把环境失败当产品失败或成功。
- `km-wheel-build.log`：完整源码复制尚未结束即启动 build，src 尚不存在，exit 1。改为同步复制精确构建输入后独立构建成功；未改原 checkout 的 build/dist。中间完整副本 `km-source` 不用于最终 wheel。

## 交付与限制

四个 PilotDeck 生产文件与两个外部 KM 生产文件已冻结并直接交 E。E 使用上述最终 wheel 在其独立 venv 安装并做统一产品/浏览器/重启验收，旧正常产品 green 不替代该候选结果。C 独立复签不由本组自称全协议 PASS。

同步 parser 无通用强制中止 API；它若不返回，诚实停留在 cancel_requested，finished_at 不伪造，close 继续等待其排空。本轮验证本地门控 parser、原 Runtime/SQLite、真实本地 socket 和隔离 wheel；没有真实模型/provider、强杀断电、完整多租户权限矩阵或全资源异常验收。未放松原权限/身份/response关联，未增加 store/ledger。D-P2-01 Web timeout 由 E 修复，本组不重复计数。

E 已独立将最终 wheel 安装到其新 venv，import 确认来自其 site-packages，并将四生产文件纳入 candidate-final；统一产品结果由 E 另报。C 的外部 KM 复签已交付全部输入，回执仍待，不把待回执写成通过。

本组无 commit/push/deploy/provider 调用；共享安装与 lock 未改。D 实现、原反例定向复验、安装版验证与交接已实质完成，goal 更新 complete；外部 C 独立回执及 E 统一产品作为协调后续关账条件，不能将本组 complete 等同12项总体验收 PASS。
