import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation'), p = 'products/pilotdeck-staffdeck-sop/';
const read = file => readFileSync(join(root, file), 'utf8');
const rows = name => read('docs/plan/nonfrontend-conformance/W5/remediation/' + name).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1036); assert.equal(rows('coordination-requests.jsonl').length, 500);
const anchor = (file, needle) => { const lines = read(file).split('\n'), index = lines.findIndex(line => line.includes(needle));
  assert.ok(index >= 0, file + ':' + needle); return { file, line: index + 1, text: lines[index].trim() }; };
const documents = [
  { file: p + 'ACCEPTANCE-1014.zh-CN.md', status: 'HISTORICAL_DUAL_HOST_AND_PUBLIC_APPROVAL_SCOPE_SEPARATED',
    anchors: [anchor(p + 'ACCEPTANCE-1014.zh-CN.md', '此文件保留此前双宿主验收记录'),
      anchor(p + 'ACCEPTANCE-1014.zh-CN.md', '这不等于公共 bearer 浏览器审批通过'),
      anchor(p + 'scripts/run-public-approval-v3.mjs', "await start('sd'"),
      anchor(p + 'scripts/run-public-approval-v3.mjs', "await json(`${webOrigin}/api/auth/register`"),
      anchor(p + 'scripts/run-public-approval-v3.mjs', "assert.deepEqual(after, before")],
    supported: 'Document explicitly supersedes dual-host completion with native-three-service report and distinguishes host-control approval,public reviewer and Feishu paths. Named public approval runner creates isolated auth/Gateway/Runtime/StaffDeck/browser processes,registers owner,publishes definition,uses actual remote turn facade and compares original status across Gateway/StaffDeck restart. Source supports intended runner actions only.',
    issues: [],
    remaining: 'Private136/8/1/12 test counts,actual model/reviewer/channel message IDs,remote replies,restarts,desktop/mobile screenshots and cc-connect restoration remain dated historical claims. Runner sources alone neither validate those claims nor authorize replay. StaffDeck paired checkout and original evidence were not opened.' },
  { file: p + 'ACCEPTANCE-EIGHT-1015.zh-CN.md', status: 'CURRENT_BACKEND_MECHANISMS_AND_RUNNER_ASSERTION_LIMITS_RECORDED',
    anchors: [anchor('src/tool/builtin/readSkill.ts', 'if (content)'),
      anchor('src/tool/builtin/readSkill.ts', 'No skills are currently loaded'),
      anchor('tests/tool/builtin/readSkill.spec.ts', 'preserves legacy content-only'),
      anchor('src/sop/staffdeck/SopAgentLoop.ts', 'code === "HANDOFF_REQUIRED"'),
      anchor('src/sop/staffdeck/SopAgentLoop.ts', 'if (runtimeOwned)'),
      anchor('tests/sop/staffdeck-sop-agent-loop.spec.ts', 'rejected submission followed by prose'),
      anchor(p + 'scripts/browser-native-eight.mjs', "if(caps.models.length<2)"),
      anchor(p + 'scripts/browser-native-eight.mjs', "if(!output.includes('SKILL_RECIPE_EXECUTED_1015')"),
      anchor(p + 'scripts/browser-native-eight.mjs', 'Shared output_path changed after child'),
      anchor(p + 'scripts/verify-native-eight-rejections.mjs', "['wrong-turn'"),
      anchor(p + 'scripts/verify-native-eight-rejections.mjs', "results.push({name:'cas-and-submit-replay'")],
    supported: 'read_skill missing content throws tool_execution_failed;truthy content with no metadata retains content-only result. SOP loop special-cases HANDOFF_REQUIRED for bounded correction;existing named test body checks3 model calls/2 submits/handoff,not rerun. Runtime-owned node model selection uses prepared node fields. Eight runner uses native owner auth,high/low branches,original wait-state comparison after launchctl restart,duplicate resume revision and pinned parent/child/output-path assertions. Negative runner checks6 named rejection codes with unchanged state plus duplicate submit/stale revision.',
    issues: ['Runner checks configured models.length>=2 and selects two model IDs;it does not itself assert actual provider response identities or three successful node receipts. Those stronger document statements require the separate historical final-audit/model traces.',
      'Output-file guard checks recipe marker,ticket and SOP_NATIVE_1014 evidence text;it does not assert risk in output despite document description. Five historical completed sessions and1.0.2 acceptance are not established by the current default3-scene setup publishing1.0.0/1.0.1;document lists explicit reuse controls for prepared1.0.2.',
      'EIGHT_NO_RESTART suppresses restart on any nonempty value,including0;documented1 works. Rejection runner reads prepared services/token and writes to existing evidence directory;it is not a standalone zero-setup test.'],
    remaining: 'No browser/LaunchAgent/account/model/provider/negative HTTP execution. Historical88/8/9/4 counts and exact revisions/output/model identities need original receipts. Backend source correspondence does not accept frontend behavior or all capability/receipt cases.' },
  { file: p + 'ACCEPTANCE-FEATURES-1014.zh-CN.md', status: 'FEATURE_FORWARDING_SOURCE_AND_EXTERNAL_RUNTIME_AUTHORITY_SEPARATED',
    anchors: [anchor(p + 'ACCEPTANCE-FEATURES-1014.zh-CN.md', '真实知识查询按本轮要求'),
      anchor(p + 'scripts/independent-services.mjs', 'SOP_KNOWLEDGE_ENABLED: String'),
      anchor(p + 'scripts/independent-services.mjs', 'SOP_VERSION_MANAGEMENT_ENABLED: String'),
      anchor('ui/server/routes/native-sop.mjs', "const features = await service.call('features')"),
      anchor('ui/server/routes/native-sop.mjs', "features.knowledge !== false || binding.kind !== 'knowledge'"),
      anchor('ui/server/native-sop-service.mjs', '/v1/management/call')],
    supported: 'Managed v3 exporter forwards knowledge/version booleans with defaulttrue to independent Runtime environment. Read-only backend route inspection confirms capabilities and generation fetch Runtime features and filter knowledge bindings;management delegates to Runtime. Document explicitly excludes real Knowledge query and calls outbound evidence application requests rather than packet capture.',
    issues: ['Current PD forwarding does not independently prove external Python Runtime publication/prepare/submit/resume/history refusal,immutable snapshot allocation or reenable-history semantics. Those are independent Runtime authority plus historical execution claims,not local route validation.'],
    remaining: 'Four feature combinations,private13-session preservation,real two-size model/restart/approval and40/95/15/4 counts remain historical. No external Python package,private configuration,UI source/execution or deployment inspected.' },
  { file: p + 'ACCEPTANCE-NATIVE-1014.zh-CN.md', status: 'NATIVE_AUTHORITY_AND_CONTINUATION_SOURCE_SCOPE_BOUNDED',
    anchors: [anchor(p + 'ACCEPTANCE-NATIVE-1014.zh-CN.md', '测试替身通过'),
      anchor(p + 'ACCEPTANCE-NATIVE-1014.zh-CN.md', '未受理'),
      anchor('ui/server/routes/native-sop.mjs', 'Current installation owner required'),
      anchor('ui/server/routes/native-sop.mjs', 'Authenticate session access before persisting'),
      anchor('ui/server/routes/native-sop.mjs', 'Only the queue calls resume'),
      anchor('ui/server/sop-continuations.mjs', "status: 'resuming'"),
      anchor('ui/server/sop-continuations.mjs', 'if (await accepted(current))'),
      anchor('ui/server/sop-continuations.mjs', 'Acceptance ends outbox delivery'),
      anchor('ui/server/sop-interaction-binding.mjs', 'gateway.reconnectInteraction')],
    supported: 'Read-only backend sources authenticate installation owner and session before persisting resume intent,retain exact command and generated runId,query Gateway runGet before redispatch and mark accepted at original admission. Binding source remembers/reconnects original generation. This corresponds to intended continuation mechanism only;source does not independently prove historical crash/restart/one-effect outcomes. Native report explicitly separates mocked Tool/Skill/Knowledge from real read_file and excludes Knowledge/production/Feishu scope.',
    issues: [],
    remaining: 'Private three-service process identities,installed dependency independence,32/95/73/10 counts,model sessions,JWT rejection matrix and physical restart/outbox replay require original captures. No ui/apps code executed or edited. Full Runtime transaction/remote acceptance,unknown handling and current production parity remain unaccepted.' },
];
const syntax = ['scripts/browser-native-eight.mjs', 'scripts/verify-native-eight-rejections.mjs', 'scripts/run-public-approval-v3.mjs'].map(suffix => {
  const file = p + suffix, result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); return { file, command: [process.execPath, '--check', file], exit_code: result.status, execution: false };
});
for (const item of documents) {
  item.inputs = [...new Set([item.file, ...item.anchors.map(a => a.file)])].map(file => {
    const value = statSync(join(root, file)); return { file, size: value.size, mtime_ms: value.mtimeMs };
  });
  item.whole_clause_pass = false;
}
const report = 'reviews/support-four-historical-acceptance-20261025.md';
const result = { status: 'FOUR_HISTORICAL_DOCUMENT_BACKEND_SOURCE_AND_RUNNER_SEMANTICS_REVIEWED', documents, syntax,
  behavior_runs_added: 0, ledger: { runs: 1036, coordination: 501, defects: 73, subrequirements: 531 },
  limits: 'Only four named existing support whitelist documents;no E04/E05 recount,private evidence/credentials,frontend source review,UI execution,install/build/deploy,account/model/channel effects or production/document repair. Read-only backend wrapper inspection only. Other historical documents and embedded semantics remain local work;no full document,parent or local exhaustion acceptance.',
  whole_clause_pass: false, local_exhaustion_proven: false, goal_status: 'active', windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(readFileSync(file, 'utf8').includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Four Historical Acceptance Documents\n\nFour named1014/1015 support reports received backend claim/source and embedded-runner review,adding0 behavior runs. Dual-host/native scope and private historical counts remain explicit. Current read_skill refusal/content-only behavior and bounded HANDOFF_REQUIRED correction match source;existing named test bodies inspected,not rerun.\n\nEight runner proves intended branch/pin/output-path/replay checks only. Its output guard does not assert risk;configured model count/IDs do not establish actual response identities or three successful receipts. Those stronger claims require separate original final-audit/provider evidence. Current default setup/scenes do not replay all five historical1.0.2 sessions. Negative runner has six explicit code/state-preservation branches plus duplicate/stale case;source-only.\n\nFeature defaults/forwarding and native capabilities/generation filters correspond to PD backend. External Runtime owns actual feature rejection/snapshot/history semantics. Native owner/session authorization,resume intent,Gateway acceptance and binding reconnect correspond to intended continuation flow;source is not historical crash/one-effect proof.\n\nThree named scripts pass node --check without execution. No private evidence/credentials,ui/apps execution,build/install/deploy/account/model/channel effect,production/document repair or E04/E05 recount.1036 runs/501 coordination/73 raw defects/531 subrequirements;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n');
const queue = join(base, 'coordination-requests.jsonl'), last = readFileSync(queue, 'utf8').trimEnd().split('\n').at(-1);
replace(queue, last, last + '\n' + JSON.stringify({ request_id: 'W5-SUPPORT-FOUR-HISTORY-20261025', report,
  status: result.status, owner_disposition: 'HISTORICAL_PRIVATE_RECEIPTS_AND_RUNNER_ASSERTION_LIMITS_RETAINED', independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }));
let linked = 0;
for (const before of readFileSync(join(base, 'clauses.jsonl'), 'utf8').trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.clause_id !== 'support-product/CODE') continue;
  row.support_four_history_20261025 = { report, behavior_runs_added: 0, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = readFileSync(file, 'utf8').split('\n')[0];
  replace(file, first, '2026-10-25 Support four historical1014/1015 documents source-reviewed;read_skill/correction/backend continuation correspond,feature Runtime authority and eight-runner risk/model/receipt assertion limits explicit;three scripts syntax-only.1036 runs/501 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1036, coordination: 501, documents: documents.length, syntax: syntax.length, linked }));
