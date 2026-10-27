import assert from 'node:assert/strict';
import { readFileSync, statfsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const path = 'docs/plan/nonfrontend-conformance/W5/remediation/defects.jsonl';
const read = readFileSync(path, 'utf8'); let patch = '*** Begin Patch\n';
for (const before of read.trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['W5-CR-17', 'W5-CR-18'].includes(row.id)) continue;
  assert.equal(row.status, 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW'); assert.equal(row.repair_authorized, true); assert.equal(row.production_repair, false);
  row.production_repair = true;
  patch += '*** Update File: ' + path + '\n@@\n-' + before + '\n+' + JSON.stringify(row) + '\n';
}
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log('CR17/18 production_repair metadata corrected;no behavior/status/count change.');
