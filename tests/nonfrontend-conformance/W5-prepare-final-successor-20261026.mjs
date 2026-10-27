import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const repo = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const art = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const out = `${art}/W5/remediation/final-successor-readonly-preparation-20261026-c`;
const g = 'f1c95e734e41156817eebbe619aea77fde6d3d67';
const b = 'efbbc16a89e8538d08b10c474fba1ed7f3cc3757';
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const git = args => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 8 * 1024 ** 2 }).trim();
assert.equal(fs.existsSync(out), false); fs.mkdirSync(out);
const root = `${art}/W6/remediation/w6-unified-session-producers-20261026-g`;
const inputs = read(`${root}/inputs.json`), author = read(`${root}/receipt.json`);
assert.equal(git(['rev-parse', 'refs/candidate-archive/w6-unified-session-producers-20261026-g']), g);
assert.equal(author.candidate.commit, g); assert.equal(author.results.length, 15);
const correspondence = inputs.exactDeliveries.flatMap(([id, commit, paths]) => paths.map(path => {
  const equal = git(['rev-parse', `${g}:${path}`]) === git(['rev-parse', `${commit}:${path}`]); assert.ok(equal);
  return { id, commit, path, exactBlobEqual: equal };
}));
function tap(file, expected) {
  const text = fs.readFileSync(file, 'utf8');
  const counts = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped'].map(key => [key, Number(text.match(new RegExp(`^# ${key} (\\d+)$`, 'm'))?.[1] ?? 0)]));
  for (const [key, value] of Object.entries(expected)) assert.equal(counts[key], value, file);
  return { file, counts };
}
const authorJobs = author.results.map(job => {
  assert.equal(job.exit, 0);
  const file = `${root}/${job.id}/stdout.log`;
  if (job.id === 'types') {
    const line = fs.readFileSync(file, 'utf8').split('\n').find(line => line.includes('"diagnostics"'));
    const types = JSON.parse(line); assert.equal(types.diagnostics, 0); return { id: job.id, exit: 0, types, file };
  }
  return { id: job.id, exit: 0, ...tap(file, { fail: 0, cancelled: 0, skipped: 0 }) };
});
assert.equal(authorJobs.reduce((sum, row) => sum + (row.counts?.pass ?? 0), 0), 19);
const w1Root = `${art}/W8/remediation/review-W1-storage-selected-objects-20261026`;
const w1 = read(`${w1Root}/receipt.json`);
assert.equal(w1.sourceCommit, inputs.exactDeliveries[0][1]);
const w1Logs = w1.results.map(job => ({ exit: job.exit, ...tap(`${w1Root}/${job.job}/stdout.log`, { pass: job.pass, fail: job.fail, cancelled: 0, skipped: 0 }) }));
const w3Root = `${art}/W2/remediation/review-w3-mcp-associations-rq50-20261026`;
const w3 = read(`${w3Root}/receipt.json`); assert.equal(w3.authorCommit, inputs.exactDeliveries[1][1]);
const w3Logs = w3.runs.map(job => { assert.equal(job.exit, 0); return { exit: job.exit, ...tap(`${w3Root}/${job.name}/test.log`, job.counts) }; });
const w4Root = `${art}/W3/remediation/review-W4-handle-session-r88-20261026`;
const w4 = read(`${w4Root}/receipt.json`); assert.equal(w4.authorCommit, inputs.exactDeliveries[2][1]); assert.equal(w4.status, 'REQUEST_CHANGES');
const w4Logs = w4.runs.map(job => ({ exit: job.exit, ...tap(`${w4Root}/${job.name}/test.log`, Object.fromEntries(Object.entries(job.counts).filter(([key]) => key !== 'tests'))) }));
const allocation = read(`${repo}/docs/plan/nonfrontend-conformance/review-allocation.json`).files;
const matrix = read(`${art}/W6/remediation/b-coverage-matrix-20261026-r2/matrix.json`);
const rows = matrix.rows.map(row => {
  const owner = allocation.find(item => item.path === row.path) ?? (row.path === 'src/cli/NativePluginDeletionCoverage.ts'
    ? { review_wave: 'W6', primary_owner: 'W6 cli-host new repair path; exact J/B cross-owner request and delivery, not an original allocation row' } : undefined);
  assert.ok(owner, `Missing original allocation: ${row.path}`);
  const source = git(['show', `${g}:${row.path}`]);
  return { id: row.id, path: row.path, reviewOwner: owner.review_wave, originalPrimaryOwner: owner.primary_owner,
    authorityOwner: row.owner, originalEvidenceDisposition: row.disposition, originalReceipt: row.receipt,
    componentSourceEqualB: git(['rev-parse', `${g}:${row.path}`]) === git(['rev-parse', `${b}:${row.path}`]),
    originalAnchorStillPresent: source.includes(row.symbol), remaining: row.remaining,
    finalSuccessorStatus: 'NOT_ACCEPTED_NEEDS_EXACT_SCOPE_DISPOSITION',
    requestedNext: 'Original source owner binds exact retained authority/Port/commit/receipt and named remaining assertion; W6 composes final candidate, W5 reviews bounded integration. No repeated unchanged historical green or blanket full-domain claim.' };
});
const report = { currentCandidate: g, currentStatus: 'DO_NOT_ACCEPT_REQUEST_CHANGES',
  currentCandidateProductRunsByW5: 0, readonlyReceiptAudit: true,
  authorEvidenceOnly: { jobs: authorJobs, behaviorPass: 19, types: 0, verified: author.verified },
  exactProducerCorrespondence: correspondence,
  independentOwnerReceipts: { W1: { commit: w1.sourceCommit, status: 'PASS_BOUNDED', logs: w1Logs }, W3: { commit: w3.authorCommit, status: w3.status, logs: w3Logs },
    W4: { commit: w4.authorCommit, status: w4.status, finding: 'W3-REV-W4-R88-01 P2 mutable final producer records; exact same two blobs are in G', logs: w4Logs } },
  entityRows: rows, originalEntityRows: rows.length, originalAssemblyGates: matrix.gates,
  fullGraphAccepted: false, parentAcceptance: 0, wholeClausePass: false,
  originalRedsRetained: true, globalCounts: '67/1096 unchanged', cronMultiwriterCrossProcessExpectedRevisionRequired: true,
  windows: 'USER_EXCLUDED_NOT_TESTED', productionEdits: false, providerRequests: 0, goalMutated: false, crossChatMessages: 0 };
fs.writeFileSync(`${out}/receipt.json`, JSON.stringify(report, null, 2) + '\n');
fs.writeFileSync(`${repo}/docs/plan/nonfrontend-conformance/W5/remediation/reviews/final-successor-entity-owner-checklist-20261026.json`, JSON.stringify(rows, null, 2) + '\n');
console.log(JSON.stringify({ status: report.currentStatus, authorJobsCrosschecked: authorJobs.length, authorBehavior: 19,
  exactProducerBlobs: correspondence.length, W1: 'PASS_BOUNDED', W3: w3.status, W4: w4.status,
  entityRowsMappedToOriginalOwner: rows.length, missingAnchors: rows.filter(row => !row.originalAnchorStillPresent).map(row => row.id),
  changedEntitySourceAnchors: rows.filter(row => !row.componentSourceEqualB).map(row => row.id), newProductRuns: 0 }));
