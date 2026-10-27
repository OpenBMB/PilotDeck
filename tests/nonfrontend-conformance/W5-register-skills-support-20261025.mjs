import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 957); assert.equal(rows('coordination-requests.jsonl').length, 445);
const groups = [
  { name: 'skills-partial-publication-20261025', count: 3,
    covered: 'Actual forced public import removes original target before controlled copy failure. Pre-copy refusal leaves absent skill;native mkdir+copyFile of SKILL.md then same EIO leaves list/read-visible partial bundle without payload. Exact original Error survives,source bytes/mtimes unchanged,no automatic retry. Explicit force import recovers full bundle. Separate existing-body native prefix write then EIO replaces old content with incomplete text;fresh manager read/list sees prefix,validation detects frontmatter_missing,queries preserve bytes/mtime,create conflicts,explicit write recovers.3/3 strict0/251.',
    remaining: 'Fault wrapper performs real native prefix/copy effects then rejects;not original fs.cp internal syscall failure,disk-full,OS crash or fsync test. Failure reports original error,not success. No transaction/rollback requirement invented,remote Gateway projection or helper execution. Files remain authority;read/list visibility is not bundle completeness. No canonical defect/repair assigned.' },
  { name: 'skills-import-source-window-20261025', count: 1,
    covered: 'Actual public import first validates native source successfully;held before original fs.cp. Source body/payload changed while held. Native cp copies later invalid-frontmatter body and payload;public import succeeds with earlier validation.ok=true. Cold read reproduces copied later bytes,cold validate returns frontmatter_missing. Later source recovery does not alter detached copy.1/1 strict0/251.',
    remaining: 'One local source mutation at controlled pre-copy boundary,not remote user/wire mutation,kernel race or crash. Returned validation describes pre-copy source;whether success must guarantee copied-bundle validation needs domain contract decision. No new security policy,canonical defect,production repair or remote/helper execution.' },
].map(group => {
  const folder = join(artifacts, 'r3300-' + group.name + '-a'), receipt = join(folder, 'receipt.json');
  const run = json(receipt), types = json(join(folder, 'focused-types-3810.json'));
  assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: group.count, pass: group.count, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
  return { ...group, receipt, run, types, report: 'reviews/' + group.name + '.md', whole_clause_pass: false };
});
const anchor = (file, needle) => { const lines = read(join(root, file)).split('\n'), index = lines.findIndex(line => line.includes(needle));
  assert.ok(index >= 0, file + ':' + needle); return { file, line: index + 1, text: lines[index].trim() }; };
const p = 'products/pilotdeck-staffdeck-sop/', source = 'scripts/sop-v4-source.mjs';
const support = [
  { file: p + 'NODE_SESSION_ACCEPTANCE.md', status: 'HISTORICAL_PROFILE_AND_CURRENT_TRANSPORT_DRIFT_EXPLICIT',
    anchors: [anchor(p + 'NODE_SESSION_ACCEPTANCE.md', 'Real node Gateway sessions, native and TCP sidecar'),
      anchor(p + 'NODE_SESSION_ACCEPTANCE.md', 'On 2026-10-07'),
      anchor('tests/composition/sop-node-session-e2e.spec.ts', 'default stdio'),
      anchor('src/sop/staffdeck/SopNodeSessions.ts', 'return `${parentSessionId}:sop-node:'),
      anchor('src/sop/staffdeck/SopAgentLoop.ts', 'if (runtimeOwned) {'),
      anchor('src/sop/staffdeck/SopAgentLoop.ts', 'const mode = step.node.contextMode;'),
      anchor('src/pilot/config/parseModulesConfig.ts', 'return parseSopV4(value, pilotHome, diagnostics);')],
    supported: 'Document dates its83/24/4/4/11/3 counts as2026-10-07 and declares StaffDeck/Harness dependencies. Script names in displayed commands still map to package scripts/current test paths. Source node identity excludes turnId and encodes parent/skill/node. Same-node reuse map and restored parent metadata remain explicit.',
    issues: ['Current named node Gateway test uses default stdio and TCP sidecar modes,not native and TCP. Historical2026-10-07 native count cannot be reused as current-native evidence without old capture/profile.',
      'Contract priority paragraph lacks runtime-owned/legacy applicability qualifier,as4460 found for usage document. Runtime-owned node.contextMode leads;legacy step.contextMode then local definition then profile/default. SOP v4 follows separate parser/host path.'],
    remaining: 'No historic build/log reproduction or complete node/session/model-budget correctness acceptance. No external StaffDeck/Harness/process tests executed. Current source mismatch does not establish historical dated result false.' },
  { file: p + 'DEPLOYMENT.zh-CN.md', status: 'CURRENT_COMMAND_AND_EMBEDDED_SCRIPT_CLAIMS_SCOPED',
    anchors: [anchor(p + 'DEPLOYMENT.zh-CN.md', '正常 `start` 不安装、不构建、不下载'),
      anchor(p + 'DEPLOYMENT.zh-CN.md', '必须移除 `localRuntime`'),
      anchor(source, "if (flags.includes('--build'))"), anchor(source, 'const managed = { sop: template'),
      anchor(source, "if (flags.includes('--services-only'))"), anchor(source, 'catch (error) { await stopNames(started.reverse()); throw error; }'),
      anchor('scripts/sop-v4-source-knowledge.mjs', "const existing = await response.json();"),
      anchor('scripts/sop-v4-source-knowledge.mjs', "method: 'POST'"),
      anchor('scripts/benchmark-sop-v4-startup.mjs', 'round <= 10'),
      anchor('scripts/benchmark-sop-v4-startup.mjs', 'values.every(value => value <= report.limitMs)'),
      anchor('scripts/accept-sop-v4-approval.mjs', "sopApprovalAuthority: { async authenticate"),
      anchor('scripts/accept-sop-v4-approval.mjs', "await assert.rejects(access(join(root, 'auth.db')))")],
    supported: 'Prepare is the install/build path;main start path has no pip/pnpm action. Managed source selection derives localRuntime,not deployment.mode. Both managed services are awaited via allSettled before Gateway;services-only exits before Gateway. Benchmark performs10 start/stop rounds and checks maximum10s on command elapsed,not OS-cold startup. Custom approval script creates isolated Runtime/host and injects authority without Web/auth.db.',
    issues: ['Ordinary managed KM start includes authenticated space initialization and may POST missing configured spaces before ready marker. Deployment describes protocol/database readiness but omits this data initialization effect;start is not observationally read-only. This is an omitted operational detail,not unauthorized external effect in this review.',
      'Source services-only readiness is healthz/api config plus managed KM initialization;do not infer identical Gateway-binding/database validation from that early return. stopNames uses stored-PID command checks and signals;source correspondence alone is not independent physical process-release proof.'],
    remaining: 'No prepare/start/stop/build/export/Compose/model/login/approval executed. External KM package/profile/service availability and historical/current deployment outcomes remain unverified. Product workflow/source scope only;no ui/apps execution or edit.' },
  { file: p + 'SOP_V4_SOURCE_ACCEPTANCE.zh-CN.md', status: 'DATED_SOURCE_RESULT_AND_CURRENT_SUCCESSOR_SCOPE_RETAINED',
    anchors: [anchor(p + 'SOP_V4_SOURCE_ACCEPTANCE.zh-CN.md', '不等同于仅部署远端基线'),
      anchor(p + 'SOP_V4_SOURCE_ACCEPTANCE.zh-CN.md', '后续 v4 不再依赖下文最初的环境变量启用方式'),
      anchor(p + 'SOP_V4_SOURCE_ACCEPTANCE.zh-CN.md', '最终矩阵 33/33'),
      anchor(p + 'SOP_V4_SOURCE_ACCEPTANCE.zh-CN.md', '不把配置重启视为运行中热插拔'),
      anchor(p + 'SOP_V4_SOURCE_ACCEPTANCE.zh-CN.md', '比较当前 native 与当前 stdio sidecar'),
      anchor(p + 'SOP_V4_SOURCE_ACCEPTANCE.zh-CN.md', '文件是 UTF-8 文本发票夹具，不涵盖 PDF/OCR')],
    supported: 'Explicit2026-10-19 source revision plus uncommitted fixes,borrowed dependencies,33 deterministic protocol fixture schedules,real-model business and parity scopes are separated. Successor paragraph supersedes original environment-variable activation. Text invoice and checked=true local business limits are explicit. Configuration restarts are not advertised as live hot-plug.',
    issues: [], remaining: 'External temporary33/33 report,private acceptance files and separate parity summaries are not adopted as independent W5 receipts. Dated services-still-running statement is historical,not current liveness. No historic parity/build/deploy/model rerun or count recomputation.' },
];
for (const item of support) {
  item.local_links = [...read(join(root, item.file)).matchAll(/\]\(([^)]+)\)/g)].map(m => m[1])
    .filter(link => !link.includes('://') && !link.startsWith('#')).map(link => {
      const path = resolve(root, dirname(item.file), link.split('#')[0]); assert.ok(existsSync(path), path); return { link, path };
    });
  item.inputs = [...new Set([item.file, ...item.anchors.map(a => a.file)])].map(file => {
    const stat = statSync(join(root, file)); return { file, size: stat.size, mtime_ms: stat.mtimeMs };
  });
  item.whole_clause_pass = false;
}
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
for (const group of groups) {
  add(join(base, group.report.replace('.md', '.json')), JSON.stringify(group, null, 2));
  add(join(base, group.report), `# W5 ${group.name}\n\n${group.covered}\n\n${group.remaining}\n\nReceipt:${group.receipt}.\n\n959 runs/448 coordination/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.\n`);
}
const supportReport = 'reviews/support-deployment-node-semantics-20261025.md';
add(join(base, supportReport.replace('.md', '.jsonl')), support.map(item => JSON.stringify(item)).join('\n'));
add(join(base, supportReport), '# W5 Support Deployment And Node Semantics\n\nThree exact documents reviewed against current named implementation/test bodies without execution. NODE_SESSION_ACCEPTANCE dated native/TCP counts cannot supply current-native proof:current named test selects default stdio/TCP. Its unqualified contextMode priority has same runtime-owned versus legacy scope gap as4460. Node identity/reuse source remains parent/skill/node without turnId. Historical dated execution is not declared false.\n\nDeployment prepare/build and managed/external/services-only selection match inspected source. Managed KM startup can create missing configured spaces before ready marker,an operational data-initialization detail omitted from the readiness description. Source stop signals and PID checks alone do not independently prove physical cleanup. Ten-round benchmark checks command elapsed with10s target,not cold-cache performance. Custom approval uses isolated host/runtime and injected authority without Web/auth.db. No deployment command executed.\n\nSOP_V4_SOURCE_ACCEPTANCE scopes2026-10-19 source/uncommitted fixes,protocol fixtures,real-model scenarios and parity separately;successor explicitly supersedes initial env activation. External/private raw reports not adopted or rerun. Local Markdown target files exist,not anchor/content/target-environment acceptance. No production/document repair,ui/apps action,external service,build/install,account/model effect,E04/E05 accounting or suite rerun. Further unreviewed support files/embedded semantics remain local work;goal ACTIVE,whole_clause_pass=false.\n');
append('runs.jsonl', groups.map(group => ({ ...group.run, receipt: group.receipt, focused_types: group.types, review_report: group.report })));
append('coordination-requests.jsonl', [...groups.map(group => ({ request_id: group.run.run_id, report: group.report, receipt: group.receipt,
  status: 'AUTHOR_NATIVE_SKILL_PUBLICATION_CHARACTERIZATION_OWNER_POLICY_PENDING', whole_clause_pass: false, cross_chat_message_sent: false })),
  { request_id: 'W5-SUPPORT-DEPLOYMENT-NODE-SEMANTICS-20261025', report: supportReport,
    status: 'SOURCE_ISSUES_AND_BOUNDED_HISTORICAL_SCOPE_RETAINED', whole_clause_pass: false, cross_chat_message_sent: false }]);
let skillsLinks = 0, supportLinks = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (['skills/CALL/BOUNDARY', 'skills/LIFE/BOUNDARY', 'skills/PERSIST/BOUNDARY', 'skills/UNI-03/BOUNDARY', 'skills/UNI-06/BOUNDARY'].includes(row.subrequirement_id)) {
    assert.equal(row.skills_partial_publication_20261025, undefined); skillsLinks++;
    row.skills_partial_publication_20261025 = { reports: groups.map(g => g.report), receipts: groups.map(g => g.receipt),
      original_remaining_preserved: row.remaining, whole_clause_pass: false };
  } else if (row.clause_id === 'support-product/CODE') {
    assert.equal(row.support_deployment_node_20261025, undefined); supportLinks++;
    row.support_deployment_node_20261025 = { report: supportReport, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  } else continue;
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(skillsLinks, 5); assert.equal(supportLinks, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Skills native forced-copy/body partial failures3/3 and changed-source validation/copy window1/1,each strict0/251;explicit recovery,owner policy pending.Support three concrete deployment/node docs reviewed,current stdio/TCP versus dated native claim and KM startup space-init detail recorded.959 runs/448 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
