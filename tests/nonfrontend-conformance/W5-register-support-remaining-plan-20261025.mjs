import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const product = 'products/pilotdeck-staffdeck-sop/';
const document = product + 'REMAINING_TEST_PLAN.md';
const runner = product + 'conformance/run-e2e01-native-pilotdeck-b0-gateway-session-replay.mjs';
const read = file => readFileSync(join(workspace, file), 'utf8');
const anchor = (file, needle) => { const lines = read(file).split('\n'), i = lines.findIndex(line => line.includes(needle));
  assert.ok(i >= 0, file + ':' + needle); return { file, line: i + 1, text: lines[i].trim() }; };
const sections = [
  { heading: '## v3 Candidate Update', scope: 'Dated final sign-off and existing evidence', disposition: 'Historical claim;source text does not execute G0-G5 or bind today\'s dependencies. Prior release-status review retains conflicting current-labelled fixed-profile statuses.' },
  { heading: '## P0: Semantic Preservation', scope: 'SEM-01 original oracle,slot/transition/wait/tool-evidence matrix', disposition: 'Original owner versus glue and declared normalization remain applicable methods. 21/28/49/16 counts and private owner paths are dated provenance,not new local independent results. Former no-subflow statement is explicitly fixed-profile history;later declared nesting matrix differs in scope.' },
  { heading: '## P0: Export and Clean Deployment', scope: 'PKG-01/DEP-01 export,enabled/disabled,restart,outage,missing tools', disposition: 'Exporter parse,build/boot,browser workflow and business recovery are distinct gates. Existing source tests name disabled composition,unbound lookup_account and enabled-disabled-enabled wait restoration,but real endpoint cases are gated. No export/build/container/UI/provider execution or credential access added.' },
  { heading: '## P0: YAML Composition and Native Behavior', scope: 'CFG-01 config-before-work,explicit disable and persisted restore', disposition: 'Requirements remain concrete. Earlier core-PilotDeck-only prose is stale as already recorded;protocol alternatives do not imply all external implementations pass. Historical6/6 and9/9 are not current execution authority.' },
  { heading: '## P0: Complete Real-Model Workflow', scope: 'LIVE-01 actual tool/state and generic operator profile distinction', disposition: 'Document separates local business read_file evidence from default generic exported operator_approval. Real-provider candidate IDs/private endpoints are historical quoted configuration,not authorized execution targets. Generated wording is not the oracle;actual result/state is.' },
  { heading: '## P1: Recovery and UI Completion', scope: 'REC-01 process-kill/migration and UI-01 interruption', disposition: 'Current SOP source contains actual child SIGKILL after markReplyDurable,one terminal event/modelCalls0/one visible reply and journal removal assertions. v1/v2 test checks wait/revision/slots/pending reply and schema3 replacement;invalid JSON test preserves bytes. No new execution. UI instructions remain outside W5 execution scope;source named tests do not substantiate deployed screenshots or all UI assertions.' },
  { heading: '## Execution Order and Sign-Off', scope: 'Evidence binding,failures,gate categories and no module-core authorization', disposition: 'Applicable process guidance;missing/skipped evidence cannot pass. This document does not authorize production repairs,external baseline runs or new deployment.' },
  { heading: '## Current Seven-Slot Delta', scope: 'Twelve named table rows including G0/Tool/Context/Model/SOP/KB/PLUG/G3/G4/G5', disposition: 'All12 rows read. Native-five,declared unknown-module and frozen artifact boundaries are explicit and must survive reuse. Per-row PASS does not certify current source or arbitrary combinations;G4/G5 artifact/real peer facts need exact original receipts,not file names or implementation presence.' },
  { heading: '### Strict B0 Compaction Decision', scope: 'Current config defaults and embedded strict replay commands', disposition: 'Current constants/config parser use system_prompt with explicit user_message support. Runner post-compaction replay is opt-in and compares full canonical normalized JSON;source increment helper now asserts full request equality. Document exactly-one boundary and fixed28-message description is narrower than current >0/dynamic-count source. Current replay writes restoredEntries directly;claimed legacy durable-message projection cannot be assumed from this named function.' },
  { heading: '## Historical Fixed-SOP Release-Blocking Delta', scope: 'Four fixed-profile PASS rows and retired runner probe', disposition: 'Historical scope labelled. Legacy TurnPlanner/HARNESS_V2_RETIRED probe and exit2 remain historical external-owner claims. Source-only review neither recreates baseline nor revives retired paths;requires explicit baseline/version mapping before execution.' },
];
for (const section of sections) section.anchor = anchor(document, section.heading);
const anchors = [
  anchor(document, 'runner validates exactly one automatic replacement boundary'),
  anchor(document, 'compares the next B0 Gateway request against all 28'),
  anchor(runner, 'assert.ok(autoReplacementBoundaryCount > 0'),
  anchor(runner, 'modelRequestMessageCount: actualRequest.messages.length'),
  anchor(runner, 'const restoredEntries = replaceWorkspaceMarker(restart.transcriptEntries, projectRoot)'),
  anchor(runner, 'await writeFile(storage.transcriptPath, `${restoredEntries.map'),
  anchor(runner, 'Full post-compaction canonical request parity'),
  anchor(runner, 'const postCompactionGateway = process.env.PILOTDECK_E2E_POST_COMPACTION_REPLAY'),
  anchor(runner, 'PILOTDECK_E2E_POST_COMPACTION_REQUEST_INJECT_MISMATCH'),
  anchor(runner, 'normalizedActual,'),
  anchor(product + 'conformance/authorized-source-increment.mjs', "assert.deepEqual(candidate, baseline, 'complete canonical request differs')"),
  anchor('src/context/RuntimeContextSurface.ts', 'DEFAULT_RUNTIME_CONTEXT_SURFACE: RuntimeContextSurface = "system_prompt"'),
  anchor('src/pilot/config/loadPilotConfig.ts', 'return DEFAULT_RUNTIME_CONTEXT_SURFACE;'),
  anchor('tests/sop/staffdeck-sop-agent-loop.spec.ts', 'SIGKILL after durable SOP reply persistence replays one visible reply'),
  anchor('tests/sop/staffdeck-sop-agent-loop.spec.ts', 'const stateStoreUrl = pathToFileURL(join(process.cwd(), "dist/src/sop/staffdeck/SopStateStore.js"))'),
  anchor('tests/sop/staffdeck-sop-agent-loop.spec.ts', 'SOP state store migrates v1 and v2 waits and pending replies'),
  anchor('tests/sop/staffdeck-sop-agent-loop.spec.ts', 'SOP state store rejects unreadable state without silently replacing it'),
  anchor('tests/sop/staffdeck-sop-gateway-http-e2e.spec.ts', 'Gateway preserves an existing SOP wait across enabled-disabled-enabled'),
  anchor('tests/agent/session/native-compaction-process-recovery.spec.ts', 'native summary failure, cancellation, and child-process termination recover'),
];
const fences = [...read(document).matchAll(/^```sh\n([\s\S]*?)^```/gm)];
assert.equal(fences.length, 2);
const syntax = fences.map(([_, source], index) => {
  const result = spawnSync('bash', ['-n'], { input: source, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return { index: index + 1, language: 'sh', check: 'bash -n stdin', exit_code: result.status, executed: false,
    limitations: 'Hardcoded nvm/PATH,temp trace and dist baseline paths are unverified historical prerequisites;syntax pass does not locate or execute them.' };
});
for (const file of [runner, product + 'conformance/authorized-source-increment.mjs']) {
  const result = spawnSync(process.execPath, ['--check', join(workspace, file)], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  syntax.push({ file, check: 'node --check', exit_code: result.status, executed: false });
}
const files = [...new Set([document, ...anchors.map(item => item.file)])];
const inputs = files.map(file => { const stat = statSync(join(workspace, file)); return { file, size: stat.size, mtime_ms: stat.mtimeMs }; });
const report = 'reviews/support-remaining-plan-full-applicability-20261025.md';
const evidence = { status: 'FULL_REMAINING_TEST_PLAN_SOURCE_APPLICABILITY_REVIEW_NO_EXECUTION', document,
  lines: read(document).trimEnd().split('\n').length, sections, anchors, syntax, inputs,
  findings: [
    'Document strict runner exactly-one automatic replacement boundary versus current assert count>0;recorded28 messages is trace-specific,not a current fixed assertion.',
    'Named current post-compaction replay writes original restored entries directly and compares full request;report notCovered still says full canonical request parity and legacy projection untested. These are mixed-version description/source facts,not proof old run failed.',
    'Document REC-01 says fresh process restores;current test self-kills writer child then performs recovery in test parent. It crosses OS process lifetimes but does not spawn a third fresh recovery child. Child helper imports dist explicitly;current TS source alone cannot certify those built bytes.',
  ],
  remaining: 'Prior selected review is now supplemented by full546-line reading,not whole support whitelist completion. Original release receipts,external StaffDeck/B0 state,build/export/runtime/browser/provider facts and current full semantic parity remain owner/environment work. No historical suite rerun,new behavior credit,production/document mutation or current release acceptance.',
  behavior_runs_added: 0, production_edits: [], cross_chat_message_sent: false, whole_clause_pass: false,
  parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(readFileSync(file, 'utf8').includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = readFileSync(file, 'utf8').trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
assert.equal(readFileSync(join(base, 'runs.jsonl'), 'utf8').trimEnd().split('\n').length, 1106);
assert.equal(readFileSync(join(base, 'coordination-requests.jsonl'), 'utf8').trimEnd().split('\n').length, 546);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Full Remaining Test Plan Applicability\n\n' + sections.map(section => section.scope + ': ' + section.disposition).join('\n\n')
  + '\n\n' + evidence.findings.join('\n\n') + '\n\nTwo sh fences syntax-only pass;two named JS runners syntax-only pass. No embedded command,baseline,build,provider,UI or deployment executed.\n\n'
  + evidence.remaining + '\n\n1106 runs/547 coordination/73 raw defects/531 subrequirements;zero new execution;goal ACTIVE;whole_clause_pass=false.\n');
append('coordination-requests.jsonl', { request_id: 'W5-SUPPORT-REMAINING-PLAN-FULL-20261025', report, status: evidence.status,
  owner_disposition: 'HISTORICAL_RUNNER_SOURCE_LINEAGE_AND_RELEASE_RECEIPT_AUTHORITY_PENDING', behavior_runs_added: 0,
  whole_clause_pass: false, cross_chat_message_sent: false });
append('changes.jsonl', { id: 'W5-SUPPORT-REMAINING-PLAN-FULL-20261025', report, production: [], behavior_runs_added: 0,
  runs: 1106, coordination: 547, whole_clause_pass: false });
let linked = 0;
for (const before of readFileSync(join(base, 'clauses.jsonl'), 'utf8').trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.clause_id !== 'support-product/CODE') continue;
  row.support_remaining_plan_full_20261025 = { report, behavior_runs_added: 0, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = readFileSync(file, 'utf8').split('\n')[0];
  replace(file, first, '2026-10-25 Full remaining-test-plan applicability:10 sections read,strict runner >0 versus exactly1/messages28 and recovery-process lineage differences explicit;2 sh/2 JS syntax-only,no behavior execution.1106 runs/547 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1106, coordination: 547, linked, sections: sections.length, lines: evidence.lines, syntax: syntax.length }));
