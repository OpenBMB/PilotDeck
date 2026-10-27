import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const repo = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const art = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const out = `${art}/W5/remediation/k-external-r70-reconciliation-20261026`;
assert.equal(fs.existsSync(out), false);
const k = '08befb2ef825ffb82890b74d021a611d829c2ef9';
const read = file => JSON.parse(fs.readFileSync(file));
const git = args => {
  const result = spawnSync('git', args, { cwd: repo, maxBuffer: 16 * 1024 ** 2 });
  assert.equal(result.status, 0, result.stderr.toString()); return result.stdout;
};
const root = `${art}/W6/remediation/final-integration-successor-k-20261026`;
const local = read(`${root}/verification-reviewed-integration/receipt.json`);
const linux = read(`${root}/external-integration/linux-receipt.json`);
assert.equal(local.candidateCommit, k);
function summarize(jobs, expectedJobs, expectedPass) {
  assert.equal(jobs.length, expectedJobs);
  assert.equal(jobs.reduce((sum, row) => sum + row.pass, 0), expectedPass);
  for (const row of jobs) {
    assert.equal(row.candidateCommit, k); assert.equal(row.exit, 0);
    assert.ok(row.ok && !row.signal && !row.error && !row.fail);
  }
  return { jobs: jobs.length, pass: expectedPass, fail: 0, allNatural: true };
}
const localCounts = summarize(local.results, 28, 92), linuxCounts = summarize(linux.jobs, 15, 41);
assert.deepEqual(linux.before, { files: 1702, drift: [] });
assert.deepEqual(linux.after, { files: 1702, drift: [] });
const provider = read(`${root}/external-integration/provider/result.json`);
assert.equal(provider.candidateCommit, k); assert.equal(provider.exit, 0);
const fixturePath = `${root}/external-integration/supplement-inputs/tests/nonfrontend-conformance/W6-remediation-provider-public-smoke.ts`;
const fixture = fs.readFileSync(fixturePath);
assert.ok(fixture.equals(git(['show', `${provider.supplementCommit}:tests/nonfrontend-conformance/W6-remediation-provider-public-smoke.ts`])));
assert.ok(fixture.toString().includes('__testModelFactory: () => createModelRuntime'));
const stdout = fs.readFileSync(`${root}/external-integration/provider/stdout.log`, 'utf8');
const observed = JSON.parse(stdout.trim().split('\n').find(line => line.includes('"status":"EVIDENCE_READY"')));
assert.deepEqual([observed.sends, observed.settlements, observed.attempts, observed.retries], [1, 1, 1, 0]);
const stderr = fs.readFileSync(`${root}/external-integration/provider/stderr.log`, 'utf8');
const sqliteLines = stderr.split('\n').filter(line => line.includes('ERR_SQLITE_ERROR'));
assert.equal(sqliteLines.length, 1); assert.ok(sqliteLines[0].includes('approval.installationOwner.read'));
const mappings = read(`${art}/W5/migration-20261026/candidate-mapping.json`);
const files = ['src/extension/plugins/runtime/PluginRuntime.ts', 'src/extension/plugins/runtime/PluginRegistry.ts',
  'src/extension/plugins/protocol/plugin.ts', 'src/extension/index.ts'];
const deliveries = [];
for (const suffix of ['r70-successor-frozen-20261025-1715-c/candidate', 'r70-resource-repair-frozen-20261025-2300-b/candidate',
  'plugin-cleanup-successor-c-20261026/candidate', 'runtime-authority-fixed-d-20261026/candidate']) {
  const mapping = mappings.find(row => row.original_path.endsWith(suffix)); assert.ok(mapping);
  const archives = mapping.archives.map(row => read(`${store}/candidates/${row.id}.json`));
  for (const archive of archives) assert.equal(git(['rev-parse', archive.ref]).toString().trim(), archive.commit);
  deliveries.push({ source: mapping.original_path, archives: mapping.archives, restore: mapping.combined_restore_command,
    dependencies: mapping.dependencies, files: files.map(file => {
      const archive = archives.find(row => row.entries.some(entry => entry.path === file)); assert.ok(archive, file);
      const entry = archive.entries.find(row => row.path === file);
      const bytes = git(['cat-file', 'blob', entry.blob]);
      return { file, archive: archive.id, commit: archive.commit,
        kEqual: bytes.equals(git(['show', `${k}:${file}`])), currentEqual: bytes.equals(fs.readFileSync(`${repo}/${file}`)) };
    }) });
}
const receiptPaths = {
  originalRed: `${art}/W4/remediation/R72-r70-resource-b-2330-b/original-R70/receipt.json`,
  resourceRed: `${art}/W4/remediation/R72-r70-resource-b-2330-b/original-resource-red/receipt.json`,
  r71: `${art}/W4/remediation/R71-r70-frozen-successor-2300-c/receipt.json`,
  r72: `${art}/W4/remediation/R72-r70-resource-b-2330-b/receipt.json`,
  r75: `${art}/W4/remediation/R75-cleanup-process-0131/receipt.json`,
  r76: `${art}/W4/remediation/R76-c4-final-d-cron-history-0216/receipt.json`,
};
const receipts = Object.fromEntries(Object.entries(receiptPaths).map(([name, file]) => [name, read(file)]));
assert.equal(receipts.originalRed.counts.fail, 4); assert.equal(receipts.resourceRed.counts.fail, 1);
assert.equal(receipts.r71.counts.pass, 8); assert.equal(receipts.r71.exit_code, 0);
assert.deepEqual(receipts.r72.runs.map(row => [row.counts.pass, row.counts.fail, row.exit_code]), [[8, 0, 0], [0, 1, 1], [0, 1, 1]]);
for (const key of ['r71', 'r72']) {
  assert.deepEqual(receipts[key].source_drift, []); assert.deepEqual(receipts[key].preservation_drift, []);
}
for (const key of ['r75', 'r76']) for (const run of receipts[key].runs) {
  assert.deepEqual(run.source_drift, []); assert.deepEqual(run.preservation_drift, []);
}
const cleanup = receipts.r75.runs.filter(row => row.scope.startsWith('cleanup'));
assert.deepEqual(cleanup.map(row => row.counts.pass), [1, 12]);
const c4 = receipts.r76.runs.find(row => row.scope === 'C4-final-d'); assert.equal(c4.counts.pass, 7);
const admission = git(['show', `${k}:src/cli/ProjectRuntimeResourcesBundle.ts`]).toString();
assert.ok(admission.includes('input.runtime !== pluginRuntime') && admission.includes('authority.assertRuntimeAdmission')
  && admission.includes('contributionOwner,'));
fs.mkdirSync(out);
fs.writeFileSync(`${out}/receipt.json`, JSON.stringify({ k, local: localCounts, linux: linuxCounts,
  provider: { result: provider, observed, fixtureCommit: provider.supplementCommit, fixtureBytesEqual: true,
    injectedRealModelRuntime: true, completeDefaultProductionEntryProven: false, sqliteLines,
    approvalStorageHealth: 'UNRESOLVED_NOT_PROVEN', newProviderCalls: 0 },
  receiptPaths, r70Original: receipts.originalRed.counts, resourceOriginal: receipts.resourceRed.counts,
  independent: { r71: receipts.r71.counts, r72: receipts.r72.runs.map(row => ({ name: row.name, counts: row.counts, exit: row.exit_code })),
    cleanup: cleanup.map(row => ({ scope: row.scope, counts: row.counts })), c4: c4.counts }, deliveries,
  frozenKProductionAdapterPresentSourceOnly: true, r70WaitingForW5Delivery: false, newBehaviorRuns: 0,
  reconciliationPreparation: 'First parser invocation expected R75/R76 drift arrays at top level; actual raw receipts store them per run. Corrected parser follows that schema; no behavior/provider execution occurred.',
  newTypeRuns: 0, productionEdits: false, fullGraphAccepted: false, parentAcceptance: 0, wholeClausePass: false,
  counts: '67/1096 unchanged', windows: 'USER_EXCLUDED_NOT_TESTED', goalMutated: false, crossChatMessages: 0 }, null, 2));
console.log(JSON.stringify({ k, local: localCounts, linux: linuxCounts, r70Delivery: 'INDEPENDENT_BOUNDED_DELIVERED',
  sqliteWarnings: sqliteLines.length, newBehaviorRuns: 0, receipt: `${out}/receipt.json` }));
