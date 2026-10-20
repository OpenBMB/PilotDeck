const fs = require("node:fs");
const path = require("node:path");
const ts = require(path.join(process.cwd(), "node_modules/typescript"));
const dir = path.join(__dirname, "artifacts/D-catch-final-20261020");
const inventory = JSON.parse(fs.readFileSync(path.join(dir, "inventory.json"), "utf8"));
const aggregate = {
  "src/tool/builtin/grep.ts:390": ["warn tool.grep.sortFilesByModifiedTime.stat", "每个stat拒绝记日志；保留mtime默认0和排序。"],
  "src/tool/elicitation/PilotDeckElicitationChannel.ts:98": ["warn tool.elicitation.settleAnswer（原then拒绝分支）", "pending已逐个记录拒绝；dispose只排空，不制造新的结果。"],
  "src/tool/execution-world/ExecutionWorldBundle.ts:189": ["warn tool.executionWorld.dispose", "provider拒绝后记录并抛原reason；在途操作由track记录。"],
  "src/tool/execution-world/ExecutionWorldBundle.ts:190": ["warn tool.executionWorld.settle（track）", "active每个拒绝在原track记录；内层allSettled只排空。"],
  "src/tool/execution-world/ExecutionWorldBundle.ts:335": ["warn tool.nativeExecutionWorld.settle（track）", "activeCalls已逐个then拒绝记录；finally等原调用结束。"],
  "src/tool/execution-world/ExecutionWorldBundle.ts:336": ["原detached child error事件warn；exit约定resolve", "内建DetachedShellPort.exit仅resolve；该处等退出，无新增拒绝处理。自定义port拒绝不在本轮动态覆盖内。"],
  "src/tool/execution-world/ExecutionWorldBundle.ts:346": ["warn tool.execution-world.ExecutionWorldBundle.dispose", "逐个provider拒绝记录；单错抛原reason，多错保留AggregateError。"],
  "src/tool/execution-world/NodeExecutionWorkspacePort.ts:21": ["warn tool.workspace.drainWrite", "逐个在途write拒绝记录，仍执行rm；rm拒绝由cleanup分支恢复active并原错重抛。"],
  "src/tool/scheduler/ConcurrentToolScheduler.ts:54": ["B writer；原Promise.all失败向上传播", "D仅盘点：finally等待原promises；不改B错误所有权，不认证该文件全日志完成。"],
  "src/sandbox/SessionExecutionProvider.ts:132": ["warn sandbox.providerRegistry.dispose", "逐个拒绝记日志；clear及单错/多错抛出原语义保留。"],
  "src/sandbox/SessionExecutionProviderHost.ts:92": ["warn sandbox.providerHost.createSession + debug settlePending", "pending创建的原拒绝已记录；这里只排空。"],
  "src/sandbox/SessionExecutionProviderHost.ts:93": ["warn sandbox.providerHost.dispose", "handle/provider两组拒绝合并逐个记录，保留AggregateError和状态。"],
  "src/sandbox/SessionExecutionProviderHost.ts:94": ["warn sandbox.providerHost.dispose", "同dispose原聚合消费；不增加第二次handle处理。"],
  "src/sandbox/nsjail/NsjailProvider.ts:412": ["warn sandbox.nsjail.settleCreate", "pendingCreates的then拒绝已记录原binding；这里只排空。"],
  "src/sandbox/nsjail/NsjailProvider.ts:413": ["warn sandbox.nsjail.disposeSessions（providerId）", "逐个handle拒绝记日志并保留AggregateError，不声明cgroup已执行。"],
  "src/mcp/runtime/ProjectMcpRuntimeProvider.ts:170": ["warn mcp.runtime.ProjectMcpRuntimeProvider.dispose", "逐个stopEntry拒绝日志；保留清理及单错/聚合。"],
  "src/mcp/runtime/SessionMcpRuntimeRegistry.ts:71": ["warn mcp.runtime.SessionMcpRuntimeRegistry.dispose", "逐个release拒绝日志；finally状态及原单错/聚合不改。"],
  "src/lsp/provider/NodeStdioLspProvider.ts:95": ["warn lsp.nodeProvider.dispose", "逐个process拒绝日志；原单错/聚合不改。"],
  "src/lsp/runtime/LspService.ts:62": ["warn lsp.service.dispose", "逐个provider拒绝日志；原clear、disposed和单错/聚合不改。"],
};
const manual = [];
function add(file, line, fn, diagnostic, behavior, category = "原有输出复核") {
  manual.push({ id: `${file}:${line}:manual`, file, line, kind: "manual", ownerFunction: fn,
    diagnostic, behavior, category, correlation: "无原session/run/operation参数；不新造ID", validation: "静态人工分支复核；未执行安装/部署/Windows入口" });
}
const cs = "apps/desktop/resources/installer/InstallPayload.cs";
add(cs, 33, "LogCatch", "Console.Error不可用的terminal guard", "不递归，不替换原结果。", "防递归例外");
add(cs, 151, "RetryFileOperation", "重试中原Console.WriteLine status；耗尽warn installer.retryFileOperation.exhausted", "原retry条件、delay与throw保留；status含原message。非stdio协议。 ");
add(cs, 201, "Commit", "stderr warn installer.commit", "原rollback及原failure重抛保留。");
add(cs, 212, "Commit rollback", "stderr error installer.rollback", "原IOException含AggregateException保持。");
add(cs, 307, "Main cancellation", "stderr debug installer.cancel", "原Status和return1223保持。");
add(cs, 313, "Main failure", "原Console.Error.WriteLine(error.ToString())", "原用户安装diagnostic、error文件、Status和return1保持；此原输出含完整错误，不能外推为安全helper输出。");
add(cs, 321, "Main writeErrorFile", "stderr warn installer.writeErrorFile", "原写文件失败不覆盖安装错误。");
add(cs, 339, "Main finally cleanup", "原Console.WriteLine Temporary files retained", "保留stage/message与清理降级；原安装用户status，不是新增协议日志。");
add("apps/desktop/resources/rpm-after-remove.sh", 17, "AppArmor removal", "stderr warn desktop.rpm.removeAppArmor", "原parser失败仍返回成功；没有执行卸载。");
add("apps/desktop/resources/installer-payload.nsh", 73, "PilotDeckCheckUninstall", "DetailPrint warn desktop.installer.uninstallPrevious", "原Errors/非零判断、discard、MessageBox及exit2保持。");
add("apps/desktop/resources/installer-payload.nsh", 100, "extractUsing7za cancellation", "原nsExec::ExecToLog与安装器debug取消输出", "原1223/取消文件分支保留；用户取消并非异常重试。");
add("apps/desktop/resources/installer-payload.nsh", 109, "extractUsing7za extraction failure", "原nsExec::ExecToLog + SetDetailsView + MessageBox", "原retry标签/退出码保持；复用子进程错误输出。");
add("apps/desktop/resources/installer-payload.nsh", 135, "extractUsing7za commit failure", "原nsExec::ExecToLog + MessageBox", "非零commit仍退出1；不假设生成exe已经验证。");
add("apps/desktop/src/main.ts", 472, "RuntimeManager.setGatewayState send callback", "原this.log文件通道 Failed to publish Gateway state", "保留原error.message和send回调；这是已有纯错误诊断，非catch语法，不将其作为新增safe helper证据。");
add("src/lsp/provider/NodeStdioLspProvider.ts", 297, "LspProcess.handleMessage response error", "RuntimeObservation/fd2 warn lsp.nodeProvider.responseError；requestId=message.id", "删除pending后构造原LspError一次，日志后reject同一对象；不输出响应业务文本。", "人工分支核对");
manual.at(-1).correlation = "原RuntimeObservation operation scope；requestId使用原message.id";
manual.at(-1).validation = "新增LSP response定向VM用例通过；非真实外部LSP服务";
add("src/lsp/provider/NodeStdioLspProvider.ts", 259, "LspProcess.request pending.reject", "转交handleMessage/child.error/timeout/query原owner，非吞错", "clearTimeout后reject同一对象；不改request/取消/超时政策。", "传播分支");
add("apps/desktop/src/updateDownload.ts", 21, "DownloadGate._destroy", "原response.error已日志；原updates.failure接取消/失败", "pending callback与destroy callback原error传递；finally abort排空不增加新失败状态。", "传播分支");
add("src/tool/builtin/filesystem/syntaxDiagnostics.ts", 226, "collectYamlDiagnostics document.errors", "正常parser返回语法诊断，不是异常吞错", "原diagnostic行列/message数组保持；本次不新增功能或重复错误报告。", "正常业务诊断排除");
add("src/tool/builtin/filesystem/syntaxDiagnostics.ts", 243, "collectHtmlDiagnostics onParseError", "正常parser回调收集语法诊断，不是异常吞错", "原errors.push及行列映射保持；不以业务diagnostic宣称catch已经记log。", "正常业务诊断排除");
for (const [file, rows] of Object.entries({
  "skills/docx/scripts/docx.sh": [[69,"check soffice","debug docx.check.soffice"],[115,"help python","debug docx.help.python"],[126,"command python","debug docx.command.python"],[135,"command soffice","debug docx.command.soffice"]],
  "skills/pdf/scripts/pdf.sh": [[86,"uname probe","debug skills.pdf.scripts.pdf.sh.fallback86"],[168,"pdfinfo probe","debug skills.pdf.scripts.pdf.sh.fallback168"],[169,"pdftoppm probe","debug skills.pdf.scripts.pdf.sh.fallback169"]],
  "skills/pptx/scripts/pptx.sh": [[110,"soffice probe","debug skills.pptx.scripts.pptx.sh.fallback110"],[111,"renderer probe","debug skills.pptx.scripts.pptx.sh.fallback111"]],
  "skills/spreadsheets/scripts/spreadsheet.sh": [[83,"npm probe","debug skills.spreadsheets.scripts.spreadsheet.sh.fallback83"],[87,"soffice check","debug skills.spreadsheets.scripts.spreadsheet.sh.fallback87"],[88,"renderer check","debug skills.spreadsheets.scripts.spreadsheet.sh.fallback88"],[144,"soffice command","debug skills.spreadsheets.scripts.spreadsheet.sh.fallback144"],[145,"renderer command","debug skills.spreadsheets.scripts.spreadsheet.sh.fallback145"]],
  "skills/tmux/scripts/wait-for-text.sh": [[68,"capture pane","debug skills.tmux.scripts.wait-for-text.sh.fallback68"]],
  "skills/tmux/scripts/find-sessions.sh": [[55,"list_sessions","原stderr No tmux server found"],[61,"query filtering","debug skills.tmux.scripts.find-sessions.sh.fallback61"]],
  "skills/frontend-slides/scripts/deploy.sh": [[71,"copy assets","warn skills.frontend-slides.scripts.deploy.sh.fallback71"],[147,"login","原err stderr Login failed"],[156,"whoami","warn slides.deploy.whoami"],[191,"deploy","原err stderr + captured deployment output"]],
  "skills/frontend-slides/scripts/export-pdf.sh": [[365,"npm install","原err stderr Failed to install Playwright"],[373,"browser install","原err stderr Failed to install Chromium"],[394,"export subprocess","原err stderr PDF export failed"]],
})) for (const [line, fn, diagnostic] of rows) add(file, line, fn, diagnostic, "原fallback值/return/exit及stdout保留；日志写失败的 || : 为terminal guard，不递归。未运行技能或安装/部署。");

function statements(h) {
  if (h.kind === "except") return h.body.split("\n").filter(l => !/_log_catch|logging.unavailable|No reliable/.test(l)).map(l => l.trim()).filter(Boolean).join(" ");
  const source = ts.createSourceFile("body.ts", `const handler = ${/^(?:\{|except)/.test(h.body.trim()) ? "() => " : ""}${h.body}`, ts.ScriptTarget.Latest, true);
  const flow = [];
  function visit(n) {
    if (ts.isCatchClause(n)) return;
    if (ts.isReturnStatement(n) || ts.isThrowStatement(n) || ts.isIfStatement(n) || ts.isExpressionStatement(n)) {
      if (!/^(?:logCatch|logDesktopCatch|console\.(?:warn|error)|writeSync)/.test(n.getText(source))) flow.push(n.getText(source));
      return;
    }
    ts.forEachChild(n, visit);
  }
  visit(source);
  return flow.join(" ") || h.body;
}
function review(h) {
  const key = `${h.file}:${h.line}`;
  const a = aggregate[key];
  if (h.kind === "allSettled" && !a) throw new Error(`Unreviewed aggregate ${key}`);
  const guard = (/^(?:logCatch|logDesktopCatch|_log_catch|log)$/.test(h.ownerFunction) && !h.logs?.some(l => /^logCatch\(/.test(l)))
    || h.file === "apps/desktop/scripts/catch-logging.cjs"
    || (h.file.endsWith("export-pdf.sh") && h.line === 181);
  const protocol = /(?:docx_cli\.py|pptx_cli\.mjs|spreadsheet_cli\.mjs)$/.test(h.file) && !/logCatch\(|_log_catch\(/.test(h.body) && !guard;
  let diagnostic = a?.[0] || (h.logs?.join("; ") || h.body.match(/_log_catch\([^\n]+/g)?.join("; "));
  if (guard) diagnostic = "日志设施自身失败：固定stderr/console替代输出，或明确不可递归terminal guard；见原体";
  if (protocol) diagnostic = "复用原stderr结构化CLI错误报告（error/status/code），不是新增helper诊断";
  if (h.file.endsWith("desktopTray.ts") && h.callback === "options.reportError") diagnostic = '委托main.ts reportError → logDesktopCatch("error", "desktop.tray", error)';
  if (h.kind === "except" && !diagnostic) diagnostic = h.body.includes("file=sys.stderr") ? "复用原stderr print诊断（保留文本/原异常）" : undefined;
  if (!diagnostic) throw new Error(`Missing manual diagnostic decision ${h.id}`);
  const source = h.file.startsWith("src/");
  return { ...h, diagnostic, behavior: a?.[1] || statements(h),
    category: h.file.includes("ConcurrentToolScheduler") ? "B writer例外" : guard ? "防递归例外" : protocol ? "原CLI协议复用" : "人工分支核对",
    correlation: source && !h.embedded ? "原RuntimeObservation async scope关联；仅helper白名单内原可用字段（见调用）；无scope则fd2，不补ID" : "当前入口无原session/run/operation参数；不新造ID",
    validation: "静态人工核对；动态限制见文首及D.md，不代表该handler已被故障注入" };
}
const reviewed = inventory.handlers.map(review).concat(manual);
const escape = value => String(value).replace(/\|/g, "&#124;").replace(/\r?\n/g, "<br>").replace(/`/g, "&#96;");
const text = [
  "# D-owned Catch Handler Final Review (2026-10-20)",
  "",
  "范围：指定worktree的D生产目录、interaction、rootfs和随包skills维护源码。逐个阅读handler本体及相关caller/聚合消费后做分支判读；AST只枚举位置和摘录，脚本不根据日志关键字设置PASS。表中的原控制语句为复核依据，完整本体保存在handlers.txt/inventory.json。",
  "",
  `静态枚举${inventory.files.length}个JS/TS/HTML/Python文件（含21个Python），${inventory.handlers.length}个条目；另${inventory.nonJs.length}个shell/PowerShell/C#/NSIS文件人工复核，新增${manual.length}个非JS及等价error/传播/正常业务排除条目，总${reviewed.length}行。allSettled计19行（含B scheduler1行）；嵌套catch各计一行，不将条目数说成独立功能数。`,
  "",
  "src/runtime明确E-owned，仅登记例外不扫描；ConcurrentToolScheduler整文件B writer，只有finally排空的inventory行。apps/desktop/runtime只有package.json/pnpm-lock.yaml；生成.runtime、dist、依赖/vendor、测试/fixture/verify、自测故障注入和starter示例排除，详见inventory.json exclusions。没有为补表执行安装、部署、技能任务或修改其他writer。",
  "",
  "输出约定：src的logCatch走原RuntimeObservation.logger；data={level,fields}，scope correlation保持原operation，显式toolCallId不能冒充operationId；无scope固定fd2。warn遇到helper已列取消码/预期errno降debug；每行调用保留实际级别表达式。桌面logDesktopCatch无Node依赖，main三处旧文件日志用原this.log sink，其他console渠道（debug逻辑级别使用console.warn载体，避免stdout）；scripts helper同样console.warn载体。Python/PPTX/rootfs及worker日志走stderr；HTML viewer走console。原CLI JSON error、安装status及meeting打印单独保留，不把它们等同新增安全helper，也不删业务detail。",
  "",
  "防递归：日志函数自身失败只能尝试固定替代输出；最后stderr/console失败不再调用日志。guest/fs worker及slides内嵌console guard同样保留，不能为追求零空catch造成递归。helper仅记录name/code及允许原字段；原错误对象仍供原reject/throw/status/业务协议使用。",
  "",
  "动态验证：本批9个新增用例分别执行通过（未整套复跑）：启动listen拒绝/成功移除listener、Windows taskkill回调fallback、superseded早返、开发更新探测、cgroup catch-body的ENOENT/EACCES、桌面文件sink失败隔离、首选端口fallback、ToolRuntime四处原operation关联、LSP response原requestId及原reject对象。VM/模块mock不是实际Windows/cgroup/Electron/LSP运行。desktop tsconfig noEmit与本批src/test入口strict noEmit均通过。旧green未重跑。首轮5项中的loader依赖失败、后批关联断言读取data层级失败、首轮strict测试this类型错误均保留在D.md结果记录。",
  "",
  "这些结果仅支持本轮新增分支，不是408条动态全覆盖。Windows安装器/NSIS、Linux RPM、真实cgroup、浏览器技能、外部MCP/LSP/网络故障没有本轮动态验收；原Linux LIFE两FAIL继续保留，待E实际修复交接后再运行原入口。D组与阶段1goal保持active。",
  "",
  "| 文件:行 / handler | 日志目标、级别、操作及原字段 | 原分支/保留行为（源码摘录） | 关联 / 判读 / 验证限制 |",
  "|---|---|---|---|",
  ...reviewed.map(h => `| ${escape(`${h.file}:${h.line} ${h.kind} [${h.ownerFunction}]`)} | ${escape(h.diagnostic)} | ${escape(h.behavior)} | ${escape(`${h.correlation}; ${h.category}; ${h.validation}`)} |`),
  "", "## No-handler Files", "",
  "仅说明没有本清单所列异常处理语法，错误可向caller传播；不据此宣称该文件功能或日志动态验收通过。",
  ...inventory.files.filter(f => !reviewed.some(h => h.file === f.file)).map(f => `- ${f.file}`),
  "", "## Non-JS Files Without Additional Catch Branches", "",
  "install-rpm-build-deps.sh为set-e直接失败；rebuild-icon.ps1无catch/trap或SilentlyContinue；rpm-posttrans.sh为能力选择后直接命令；installer.nsh/start-app.nsh无新异常吞错。skills wrapper的command-v/exists/runtime-ready为能力探测，失败沿原report/return或上列显式fallback，不把每个条件判断误作catch。未运行这些入口。",
  "", "## Exclusions", "",
  ...inventory.exclusions.map(e => `- ${e.path}${e.line ? `:${e.line}` : ""}: ${e.reason}`), "",
].join("\n");
fs.writeFileSync(path.join(dir, "review.json"), JSON.stringify({ reviewedAt: new Date().toISOString(), rows: reviewed }, null, 2));
fs.writeFileSync(path.join(dir, "coverage.md"), text);
console.log(JSON.stringify({ inventory: inventory.handlers.length, manual: manual.length, reviewed: reviewed.length }));
