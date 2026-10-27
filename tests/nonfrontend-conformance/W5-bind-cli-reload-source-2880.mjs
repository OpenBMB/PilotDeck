import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), read = file => readFileSync(file, 'utf8');
const file = 'src/cli/pilotdeck.ts', source = read(join(cwd, file)), lines = source.split('\n');
const patterns = ['let reloadChain = Promise.resolve();', 'if (reloadsClosed) return;', 'reloadsClosed = true;',
  'reloadDrain = withMainCleanup(() => unsubscribeReload(), () => reloadChain);', 'const status = await automation.reload({',
  'await withMainCleanup(() => stopReloads(), () => shutdown.stop());', 'async function withMainCleanup<T>'];
const anchors = patterns.map(text => { const index = lines.findIndex(line => line.includes(text)); assert.ok(index >= 0, text); return { file, line: index + 1, text }; });
const entry = { id: 'W5-2880-CLI-AUTOMATION-RELOAD-SOURCE', status: 'SOURCE_REVIEW_BOUNDED', report: 'reviews/cli-automation-reload-source-2880.md', source: [file], anchors,
  clauses: ['cron/CODE/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'always-on/CODE/BEHAVIOR', 'always-on/LIFE/BEHAVIOR'],
  covered: 'Original CLI composition shares RuntimeEntityStore with automation/Gateway/server and forwards explicit session catalog/transcript reader. Config subscriber seals at reloadsClosed, serializes admitted proxy/adapter/automation work in reloadChain, and stopReloads caches unsubscribe+chain drain. Actual normal shutdownAndExit awaits stopReloads before shutdown.stop; bootstrap automation cleanup also drains reloads first. withMainCleanup awaits cleanup in finally, so unsubscribe failure still joins the chain. This caller sequence prevents direct bundle stop/start overlap in the inspected normal CLI shutdown path.',
  finding_boundary: 'W5-2830 remains an original public ProjectAutomationBundle direct-call lifecycle counterexample. Current normal CLI shutdown has an outer reload drain, so2830 does not by itself demonstrate late publication in that CLI path. No whole application shutdown/signal or arbitrary integration acceptance.',
  remaining: 'Source review only, no CLI process, live watcher, signal or actual channel/provider execution. Shared sink forwarding does not establish durable complete observations, wire serialization, all producers or cold history replay.',
  whole_clause_pass: false, independent_acceptance: false, behavioral_tests_added: 0, selected_w5_green_names: 314, bounded_w6_groups: 52 };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.ok(!existsSync(path)); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, row) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + JSON.stringify(row)); }
add(join(base, 'reviews/cli-automation-source-2880.txt'), source);
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 CLI Automation Reload Source 2880\n\nSOURCE_REVIEW_BOUNDED, no behavioral rerun or count change.\n\n' + entry.covered + '\n\n' + entry.finding_boundary + '\n\n' + entry.remaining + '\n\n' + anchors.map(row => row.file + ':' + row.line + ' ' + row.text).join('\n') + '\n\nOriginal source byte-copy retained, source owner untouched.314 selected W5/52 W6 groups/historical41 reds31 findings unchanged.\n');
let count = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.cli_automation_source_2880); row.cli_automation_source_2880 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauses, before, JSON.stringify(row)); count++;
}
assert.equal(count, 4);
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.status, responds_to: 'W5-2830-AUTOMATION-STOP-RELOAD-OVERLAP',
  report: entry.report, boundary: entry.finding_boundary, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, behavioral_tests_added: 0, selected_w5_green_names: 314, bounded_w6_groups: 52, whole_clause_pass: false });
const update = 'Checkpoint2880: source-only CLI boundary review confirms reloadsClosed+cached reloadChain drain before normal shutdown.stop and bootstrap cleanup.2830 remains direct public bundle overlap OPEN, not normal CLI shutdown reproduction. Original pilotdeck.ts byte-copy/seven line anchors/four targeted clause attachments, no behavioral rerun/recount.314 W5/52 W6 groups/historical41 reds31 findings retained;goal active.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), heading = read(path).split('\n')[0]; replace(path, heading, heading + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
assert.ok(readFileSync(join(base, 'reviews/cli-automation-source-2880.txt')).equals(readFileSync(join(cwd, file))));
console.log(JSON.stringify({ source_anchors: anchors.length, attachments: count, new_behavioral_tests: 0, direct_bundle_finding: 'OPEN_CONFIRMED' }));
