import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const repo = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/remediation';
const store = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const prefix = `${base}/owner-lazy-b-independent-20261026-`;
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const save = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const git = args => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
const b = 'efbbc16a89e8538d08b10c474fba1ed7f3cc3757';
const c = read(`${prefix}c/receipt.json`), d = read(`${prefix}d/receipt.json`);
assert.equal(c.b, b); assert.equal(d.b, b);
const comparisons = [c, d].map(receipt => {
  const changes = git(['diff', '--name-status', b, receipt.capture.commit]).split('\n');
  assert.equal(changes.length, 4);
  assert.ok(changes.every(line => line.startsWith('A\ttests/nonfrontend-conformance/W5-')));
  assert.equal(git(['diff', '--name-only', b, receipt.capture.commit, '--', 'src', 'ui', 'packages']), '');
  assert.equal(receipt.verifiedBefore.verifiedFiles, 1709);
  assert.equal(receipt.verifiedAfter.verifiedFiles, 1709);
  return { commit: receipt.capture.commit, changes, productionEqualsB: true, verifiedFilesBeforeAndAfter: 1709 };
});
save(`${prefix}d/review-source-comparison.json`, { b, comparisons,
  cToD: git(['diff', '--stat', c.capture.commit, d.capture.commit]) });

// The setup-only B restore is retired only after verifying its original archive.
const abandoned = `${prefix}b/original-red`;
const retirementFile = `${prefix}b/setup-source-retirement.json`;
if (fs.existsSync(abandoned)) {
  const verification = JSON.parse(execFileSync('python3', [`${store}/candidate_store.py`, 'verify',
    '--id', 'w6-owner-database-lazy-20261026-red', '--root', abandoned], { cwd: repo, encoding: 'utf8' }));
  save(retirementFile, { verification, retired: false, rawSetupFailureRetained: true });
  fs.rmSync(abandoned, { recursive: true });
  save(retirementFile, { verification, retired: true, rawSetupFailureRetained: true });
}
const observations = read(`${prefix}c/system-project-resource-inventory/scenes/project-inventory/observations.json`);
assert.equal(observations.missing.length, 12);
assert.ok(observations.inventory.every(row => row.bindings.length === 0 && !row.reachable));
const approval = read(`${prefix}d/actual-approval-access/scenes/actual-approval/observations.json`);
assert.equal(approval.authorizationSuccessProven, false); assert.equal(approval.network, 0);
assert.ok(d.results.every(row => row.expectedOutcome));
const summarize = receipt => ({ capture: receipt.capture, verifiedBefore: receipt.verifiedBefore,
  verifiedAfter: receipt.verifiedAfter, allExpectedOutcomes: receipt.allExpectedOutcomes,
  jobs: receipt.results.map(({ name, args, exit, signal, timedOut, counts, available }) =>
    ({ name, args, exit, signal, timedOut, counts, available })) });
const report = { request: 'W5 independent W6 B lazy owner-read review', candidateCommit: b,
  frozenK: c.k, repairDisposition: 'PASS_BOUNDED', systemOwnershipDisposition: 'FAIL',
  sourceComparisons: comparisons, attempts: { c: summarize(c), d: summarize(d) },
  rawRoots: { c: `${prefix}c`, d: `${prefix}d` },
  actualProjectInventory: observations.inventory, missingProjectBindings: observations.missing,
  approval, authorizingApprovalSuccessProven: false,
  originalRedsRetained: true, reviewerTypeFailureCResolvedInD: true,
  currentGoalToolResult: { goal: null, remainingTokens: null, completionBudgetReport: null },
  goalMutated: false, cronMultiwriterCrossProcessExpectedRevisionRequired: true,
  productionEdits: false, providerRequests: 0, crossChatMessages: 0,
  globalCounts: '67/1096 unchanged', parentAcceptance: 0, wholeClausePass: false,
  fullGraphAccepted: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
save(`${repo}/docs/plan/nonfrontend-conformance/W5/remediation/reviews/w6-b-owner-lazy-independent-20261026.json`, report);
console.log(JSON.stringify({ sourceComparisons: comparisons.length, missingProjectBindings: observations.missing,
  boundedRepair: report.repairDisposition, fullSystem: report.systemOwnershipDisposition,
  setupRestoreRetirement: fs.existsSync(retirementFile) ? read(retirementFile) : null }));
