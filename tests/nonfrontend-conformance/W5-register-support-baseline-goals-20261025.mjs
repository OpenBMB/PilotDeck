import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const product = 'products/pilotdeck-staffdeck-sop/';
const baseline = product + 'BASELINE_AUDIT.md', original = product + 'AI_GOAL_PROMPT.md', focused = product + 'AI_GOAL_PROMPT_FOCUSED.md';
const lifecycle = product + 'conformance/run_staffdeck_knowledge_owner_lifecycle_differential.py';
const architecture = 'tests/composition/architecture-boundary.spec.ts';
const read = file => readFileSync(join(workspace, file), 'utf8');
const anchor = (file, needle) => { const lines = read(file).split('\n'), index = lines.findIndex(line => line.includes(needle));
  assert.ok(index >= 0, file + ':' + needle); return { file, line: index + 1, text: lines[index].trim() }; };
const mappings = [
  { claim: 'Baseline audit is historical with fixed B0/N0/C identities',
    anchors: [anchor(baseline, '状态：历史基线记录'), anchor(baseline, '| PilotDeck |'), anchor(baseline, '| StaffDeck |'),
      anchor(baseline, 'Its passing'), anchor(baseline, '当前 G0-G5')],
    assessment: 'All123 lines read. Fixed B0 and independently named frozen N0 are distinct from the dated C plus uncommitted changes. Earlier failing N0 probes and later frozen repair records coexist as dated history;they do not establish today\'s checkout parity. Current acceptance authority is explicitly delegated to ACCEPTANCE_REQUIREMENTS.md. No cited checkout,private baseline or historical receipt was executed or modified.' },
  { claim: 'Architecture2/2 establishes a limited dependency boundary',
    anchors: [anchor(baseline, '结果：`2/2 PASS`'), anchor(architecture, 'const forbidden ='),
      anchor(architecture, 'if (forbidden.test(source))'), anchor(architecture, 'assert.match(sessionBundle, /createRuntimeModulePorts/u)'),
      anchor(architecture, 'assert.doesNotMatch(runtimePorts, /SopAgentLoop|StaffDeckSop/u)')],
    assessment: 'Current test source contains two tests. First recursively reads selected core TS files and matches forbidden text across entire source,including comments/literals;it is not a parser-resolved import graph. Second asserts presence/absence of textual identifiers in three selected files. Neither executes native owner algorithms or proves B0/N0/C behavior. No recursive scan or test suite was run in this review;only the named test file was read.' },
  { claim: 'Knowledge owner lifecycle10/10 historical row versus current11-case driver',
    anchors: [anchor(baseline, '| B0-C-KNOWLEDGE-OWNER-LIFECYCLE-DIFF |'), anchor(baseline, '| `knowledge` |'),
      anchor(lifecycle, '"compared": 11'), anchor(lifecycle, '"base-document-bucket-job-discovery-public-owner-surface"'),
      anchor(lifecycle, 'if results["baseline"] != results["candidate"]'), anchor(lifecycle, 'results["candidate"]["surface"]["bucket"]["summary"]')],
    assessment: 'Historical10/10 row and later11/11 matrix/frozen row reflect different descriptions. Current AST contains11 declared case labels and compared11. Current explicit surface mismatch changes bucket summary,while the built-in separate altered-resume sensitivity changes citation evidence content. Do not infer which historical source/command produced old counts or promote old10/10 to current11/11 execution. Current original comparison raises on full results inequality.' },
  { claim: 'Knowledge lifecycle uses isolated workers and durable database reopening',
    anchors: [anchor(lifecycle, 'initial = _run_worker'), anchor(lifecycle, 'resumed = _run_worker'),
      anchor(lifecycle, 'command = [str(executable)'), anchor(lifecycle, '"PYTHONPATH": os.pathsep.join'),
      anchor(lifecycle, 'if completed.returncode != 0:')],
    assessment: 'Each baseline/candidate root receives distinct temporary database;seven worker phases per root use subprocess calls,including resume after initial. Nonzero worker exit raises before comparison. This is source design,not present availability of either environment or independent proof worker effects succeeded. StaffDeck imports,DB jobs,threaded race and subprocesses were not executed.' },
  { claim: 'Historical deployment/model/HTTP counts remain frozen scope',
    anchors: [anchor(baseline, '| RPC-01-HTTP-TIMEOUT-CANCEL-DISCONNECT |'), anchor(baseline, '| C-REAL-STAFFDECK-SEVEN-SLOT |'),
      anchor(baseline, '| G5-REAL-MODEL-SMOKE |'), anchor(baseline, '| DEP-01-FINAL-SEVEN-BUILD |'),
      anchor(baseline, '结论：本文的 M0 owner')],
    assessment: 'All execution rows and final four remaining-item paragraphs read. Initial app.main startup BLOCKED and later Knowledge-only success are separately scoped;successful isolated facade tests cannot fill startup proof. Exported seven-service startup/restart still names a pre-existing image and excludes complete real-model/DEP/REC matrices. HTTP18/18,owner/E2E/replay/model histories are quoted author records. They are not fresh current execution or authorization to run UI/build/containers/providers;prior W5 full remaining-plan review owns detailed replay-source discrepancies.' },
  { claim: 'Original goal prompt is a dormant implementation template',
    anchors: [anchor(original, '本文件的编写不启动 goal'), anchor(original, '不是只写方案的顾问'),
      anchor(original, '常用 PilotDeck 原生模块可使用内置 Port'), anchor(original, '原模块 parity 与第三方 conformance 分开'),
      anchor(original, '只有 G0–G5 全部门槛 PASS')],
    assessment: 'Entire80-line template read. It specifies seven slots with Compaction inside Context,fixed B0 identities,scope preservation,baseline/unknown-owner distinction,and separate deterministic/real-model gates. Its implementation/build/external model/other-checkout directions are quoted future-task content,not active W5 authority. No goal creation/update,credentials,other checkout or production repair follows from reading it.' },
  { claim: 'Focused revision changes execution organization without shrinking gates',
    anchors: [anchor(focused, '写入本文件不代表已修改正在运行的目标'), anchor(focused, '上下文压缩、轮次续跑'),
      anchor(focused, 'fail-closed 只证明'), anchor(focused, '不穷举没有要求的模块/故障笛卡尔积'),
      anchor(focused, '所有可执行独立工作完成后'), anchor(focused, '不得用推进了其他小项替代当前工作项收口')],
    assessment: 'Entire91-line revision read. It preserves fixed baselines/mandatory matrices,adds A-D dependency ordering,requires actual recovery results beyond fail-closed,and reuses unchanged evidence. Its named defect hypotheses are tasks to verify,not current confirmed defects. Current W5 persistence/receipt/retention/owner policies remain open despite these static-document supplements;this review is not local exhaustion or a replacement objective.' },
];
const syntax = [];
const fences = [...read(baseline).matchAll(/^```text\n([\s\S]*?)^```/gm)];
assert.equal(fences.length, 1);
for (const match of fences) {
  const result = spawnSync('bash', ['-n'], { input: match[1], encoding: 'utf8' }); assert.equal(result.status, 0, result.stderr);
  syntax.push({ file: baseline, check: 'bash -n stdin', commands_executed: false, exit_code: result.status });
}
const astCheck = spawnSync('python3', ['-c',
  'import ast,json,sys; t=ast.parse(sys.stdin.read()); rows=[n for n in ast.walk(t) if isinstance(n,ast.Dict) and any(isinstance(k,ast.Constant) and k.value=="cases" for k in n.keys)]; assert len(rows)==1; d=rows[0]; labels=next(v for k,v in zip(d.keys,d.values) if isinstance(k,ast.Constant) and k.value=="cases"); compared=next(v for k,v in zip(d.keys,d.values) if isinstance(k,ast.Constant) and k.value=="compared"); print(json.dumps({"cases":ast.literal_eval(labels),"compared":ast.literal_eval(compared)}))'],
  { input: read(lifecycle), encoding: 'utf8' });
assert.equal(astCheck.status, 0, astCheck.stderr);
const parsed = JSON.parse(astCheck.stdout); assert.equal(parsed.cases.length, 11); assert.equal(parsed.compared, 11);
syntax.push({ file: lifecycle, check: 'Python ast.parse stdin and declared-case extraction', exit_code: astCheck.status, runner_executed: false, imports_loaded: false, ...parsed });
for (const file of [original, focused]) {
  const fences = [...read(file).matchAll(/^```text\n([\s\S]*?)^```/gm)]; assert.equal(fences.length, 1);
  syntax.push({ file, language: 'text', executable_language: false, commands_executed: false });
}
const files = [baseline, original, focused, lifecycle, architecture];
const inputs = files.map(file => { const stat = statSync(join(workspace, file)); return { file, lines: read(file).trimEnd().split('\n').length, size: stat.size, mtime_ms: stat.mtimeMs }; });
const report = 'reviews/support-baseline-goals-applicability-20261025.md';
const evidence = { status: 'FULL_BASELINE_AND_DORMANT_GOAL_SOURCE_APPLICABILITY', documents: [baseline, original, focused], mappings, syntax, inputs,
  behavior_runs_added: 0, production_edits: [], cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0,
  local_exhaustion_proven: false, goal_status: 'active', windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(readFileSync(file, 'utf8').includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entry) => { const file = join(base, name), last = readFileSync(file, 'utf8').trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(entry)); };
assert.equal(readFileSync(join(base, 'runs.jsonl'), 'utf8').trimEnd().split('\n').length, 1108);
assert.equal(readFileSync(join(base, 'coordination-requests.jsonl'), 'utf8').trimEnd().split('\n').length, 549);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Baseline Audit And Dormant Goal Applicability\n\n' + mappings.map(row => row.claim + '\n\n' + row.assessment).join('\n\n')
  + '\n\nBaseline shell fence passes bash -n only;Python driver parses without imports/worker execution and declares11 cases. Two goal fences are plain-language templates. No historical behavior run,baseline/other-checkout access,credential read,provider,build/UI/deployment or production edit.\n\n1108 runs/550 coordination/73 raw defects/531 subrequirements;zero new behavior credit;goal ACTIVE;whole_clause_pass=false;parent acceptance0.\n');
append('coordination-requests.jsonl', { request_id: 'W5-SUPPORT-BASELINE-GOALS-APPLICABILITY-20261025', report, status: evidence.status, behavior_runs_added: 0, whole_clause_pass: false, cross_chat_message_sent: false });
append('changes.jsonl', { id: 'W5-SUPPORT-BASELINE-GOALS-APPLICABILITY-20261025', report, production: [], behavior_runs_added: 0, runs: 1108, coordination: 550, whole_clause_pass: false });
let linked = 0;
for (const before of readFileSync(join(base, 'clauses.jsonl'), 'utf8').trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.clause_id !== 'support-product/CODE') continue;
  row.support_baseline_goals_applicability_20261025 = { report, behavior_runs_added: 0, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = readFileSync(file, 'utf8').split('\n')[0];
  replace(file, first, '2026-10-25 Full baseline audit and two dormant goal templates read:historical10/current11 Knowledge labels,architecture text-scan limit and template authority explicit;bash/Python syntax-only.1108 runs/550 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1108, coordination: 550, linked, mappings: mappings.length, cases: parsed.cases.length }));
