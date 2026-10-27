import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8');
const mapping = {
  'always-on/MAN/BEHAVIOR': ['ao-manager-native-chat-projects-20261025', 'ao-manager-native-chat-20261025'],
  'always-on/ENTITY/BEHAVIOR': ['ao-manager-native-chat-projects-20261025'],
  'always-on/UNI-04/BEHAVIOR': ['ao-manager-native-chat-projects-20261025', 'ao-manager-native-history-stop-20261025'],
  'always-on/UNI-05/BEHAVIOR': ['ao-manager-native-chat-projects-20261025', 'ao-manager-native-history-refusal-20261025'],
  'cron/MAN/BEHAVIOR': ['cron-manager-tool-projects-20261025'],
  'cron/UNI-04/BEHAVIOR': ['cron-manager-tool-projects-20261025'],
  'cron/UNI-05/BEHAVIOR': ['cron-manager-tool-projects-20261025'],
};
let patch = '*** Begin Patch\n', linked = 0;
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before), names = mapping[row.subrequirement_id]; if (!names) continue;
  const reports = names.map(name => 'reviews/' + name + '.md'); for (const report of reports) assert.ok(existsSync(join(base, report)));
  row.native_consumer_successors_20261025 = { reports, evidence_role: 'Exact previously executed native project/alias/tool routing and stop ownership scope only;zero new execution credit.',
    whole_clause_pass: false, current_complete_assembly_accepted: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 7);
const change = join(base, 'changes.jsonl'), last = read(change).trimEnd().split('\n').at(-1);
replace(change, last, last + '\n' + JSON.stringify({ id: 'W5-NATIVE-CONSUMER-SUCCESSOR-LINKS-20261025', linked, behavior_runs_added: 0,
  production: [], whole_clause_pass: false, runs: 1084, coordination: 527 }));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ linked, behavior_runs_added: 0 }));
