import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation'), p = 'products/pilotdeck-staffdeck-sop/';
const read = file => readFileSync(join(root, file), 'utf8');
const anchor = (file, needle) => { const lines = read(file).split('\n'), i = lines.findIndex(line => line.includes(needle)); assert.ok(i >= 0, file + ':' + needle); return { file, line: i + 1, text: lines[i].trim() }; };
const parser = 'src/pilot/config/parseModulesConfig.ts';
const documents = [
  { file: p + 'REMAINING_TEST_PLAN.md', scope: 'Selected release-status and configuration assertions only;not full546-line semantic review',
    anchors: [anchor(p + 'REMAINING_TEST_PLAN.md', 'Status: READY for the requested seven-slot composition'),
      anchor(p + 'REMAINING_TEST_PLAN.md', 'None for the declared seven-slot acceptance scope'),
      anchor(p + 'REMAINING_TEST_PLAN.md', 'Current configuration accepts only PilotDeck for the three core modules'),
      anchor(p + 'REMAINING_TEST_PLAN.md', 'for the covered SOP matrix; the seven-slot semantic gate remains PARTIAL'),
      anchor(p + 'REMAINING_TEST_PLAN.md', 'SOP profiles; the final seven-slot export remains NOT RUN'),
      anchor(p + 'REMAINING_TEST_PLAN.md', 'SOP profile; the seven-slot real-model workflow remains NOT RUN'),
      anchor(parser, 'return parseExternalModule(name, value, diagnostics)'), anchor(parser, 'return parseExternalAgentLoop(')],
    supported: 'Document declares September20 frozen scope and subordinate G0-G5 authority,retains original case/baseline/artifact references and instructs affected-gate reruns after scoped change.',
    issues: ['Top READY/no-missing-behavior conflicts with lower current-labelled PARTIAL/NOT RUN semantic/export/deployment/selection/real-model statements;later Current Seven-Slot Delta does not explicitly retire each older current status.',
      'Current three-core-PilotDeck-only assertion is stale against native/protocol alternative parser branches,including external AgentLoop. This does not itself prove all unknown implementation runtime behavior.'],
    remaining: 'Original frozen G0-G5 evidence must be scoped to original candidate and actual receipts;no current whole-release acceptance. Remaining test-plan sections and external historical baseline/deployment claims not independently reexecuted.' },
  { file: p + 'ROADMAP.md', scope: 'Full71-line source applicability and embedded illustrative YAML',
    anchors: [anchor(p + 'ROADMAP.md', '总体仍为 `NOT READY`'), anchor(p + 'ROADMAP.md', '该片段仍是组合目标示意'),
      anchor(p + 'ROADMAP.md', 'provider: staffdeck'), anchor(p + 'ROADMAP.md', '不用旧 READY 覆盖'),
      anchor(p + 'ACCEPTANCE_REQUIREMENTS.md', '状态：READY'), anchor(parser, 'provider must be pilotdeck or use a protocol binding')],
    supported: 'Roadmap retains frozen-owner B0/N0/C,per-slot owner/protocol/composition evidence and forbids turning missing mandatory behavior into N/A. It explicitly labels YAML as illustrative and requires contract/address/dependency completion;therefore provider:staffdeck fragment is not a complete accepted current configuration.',
    issues: ['Overall NOT READY and multiple incomplete-stage statements conflict with linked authority READY. No explicit historical-snapshot heading reconciles the two statuses.',
      'Illustrative knowledge provider:staffdeck would fail current core parser without full protocol fields. Reader must use actual completed profiles rather than executing this sketch as valid config.'],
    remaining: 'No baseline parity,external implementation,export/build/deployment or business effect execution. Roadmap intentions and frozen old status cannot certify current candidate.' },
  { file: p + 'DEVELOPMENT_SOP.md', scope: 'Full124-line development-process applicability;historical commits are quoted claims only',
    anchors: [anchor(p + 'DEVELOPMENT_SOP.md', '状态：实施中，尚未通过 G0-G5'),
      anchor(p + 'DEVELOPMENT_SOP.md', '文档和历史 PASS 不代替最终候选的验收证据'),
      anchor(p + 'DEVELOPMENT_SOP.md', 'N0 的 oracle 不能证明 B0 等价'),
      anchor(p + 'DEVELOPMENT_SOP.md', '知识发现生成的建议也不能自动安装成 PilotDeck Skill'),
      anchor(p + 'DEVELOPMENT_SOP.md', '不得复用旧固定组合的 READY'),
      anchor(p + 'ACCEPTANCE_REQUIREMENTS.md', '状态：READY')],
    supported: 'Process text explicitly requires original owner authority,B0/N0/C separation,independent oracles,unknown implementations on frozen host,semantic normalization bounds and distinct packaging/handshake/business acceptance. It states current code/history alone is insufficient. Historical main/working refs are dated observations,not fresh remote-state claims.',
    issues: ['Header says G0-G5 not passed while linked authority says all PASS. Process guidance remains applicable,but release status requires an explicit dated scope/successor rather than choosing whichever header is convenient.'],
    remaining: 'No remote ref refresh,private StaffDeck checkout,original behavior replay or whole-style/whole-program audit. Requirements are source process statements;source review adds no behavior acceptance.' },
];
for (const document of documents) {
  document.inputs = [...new Set([document.file, ...document.anchors.map(a => a.file)])].map(file => { const s = statSync(join(root, file)); return { file, size: s.size, mtime_ms: s.mtimeMs }; });
  document.whole_clause_pass = false;
}
const report = 'reviews/support-release-status-20261025.md';
const evidence = { status: 'THREE_SUPPORT_RELEASE_STATUS_APPLICABILITY_REVIEWS', documents, behavior_runs_added: 0,
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(readFileSync(file, 'utf8').includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entry) => { const file = join(base, name), last = readFileSync(file, 'utf8').trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(entry)); };
assert.equal(readFileSync(join(base, 'runs.jsonl'), 'utf8').trimEnd().split('\n').length, 1091);
assert.equal(readFileSync(join(base, 'coordination-requests.jsonl'), 'utf8').trimEnd().split('\n').length, 532);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Support Release Status Applicability\n\n' + documents.map(d => d.file + ': ' + d.scope + '\n\n' + d.supported + '\n\n' + d.issues.join(' ') + '\n\n' + d.remaining).join('\n\n') + '\n\nSource review only,zero behavior runs and no production/document edits. Concrete status conflicts recorded without new canonical defect or current release promotion. No deployment/build/install/provider/private evidence access,E04/E05 recount or broad suite.1091 runs/533 queue/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;parent acceptance0;local exhaustion not proven.\n');
append('coordination-requests.jsonl', { request_id: 'W5-SUPPORT-RELEASE-STATUS-20261025', status: evidence.status, report,
  owner_disposition: 'EXPLICIT_HISTORICAL_STATUS_AND_CURRENT_AUTHORITY_RECONCILIATION_PENDING', whole_clause_pass: false, cross_chat_message_sent: false });
append('changes.jsonl', { id: 'W5-SUPPORT-RELEASE-STATUS-20261025', report, production: [], behavior_runs_added: 0, runs: 1091, coordination: 533, whole_clause_pass: false });
let linked = 0;
for (const before of readFileSync(join(base, 'clauses.jsonl'), 'utf8').trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.clause_id !== 'support-product/CODE') continue;
  row.support_release_status_20261025 = { report, behavior_runs_added: 0, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = readFileSync(file, 'utf8').split('\n')[0];
  replace(file, first, '2026-10-25 Three support release-status reviews:READY/PARTIAL/NOT RUN conflicts and stale core-provider prose recorded;no release promotion or behavior rerun.1091 runs/533 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ documents: documents.length, linked, runs: 1091, coordination: 533 }));
