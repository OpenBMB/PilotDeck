import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.env.W6_QUALITY_ROOT || process.cwd();
const qualityPath = path.join(root, 'docs/plan/nonfrontend-conformance/W9/remediation/cycle-02-evidence-quality-audit-20261028.jsonl');
const rows = fs.readFileSync(qualityPath, 'utf8').trim().split('\n').map(JSON.parse)
  .filter(row => row.owner === 'W6');
assert.equal(rows.length, 359);
const reports = new Map();
for (const file of fs.readdirSync(path.join(root, 'docs/plan/nonfrontend-conformance/W6/remediation/evidence-remediation-20261028'))
  .filter(file => /^W9-ER-W6-\d+\.json$/.test(file))) {
  const reportPath = path.join(root, 'docs/plan/nonfrontend-conformance/W6/remediation/evidence-remediation-20261028', file);
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  for (const [index, row] of report.rows.entries()) reports.set(row.originalId, {report, index});
}
const requiredChain = ['assertion', 'inputSnapshot', 'exitCode', 'receipt', 'candidate', 'qualifiedNonauthorReview'];

for (const row of rows) {
  test(`W6 quality audit ${row.originalId}`, () => {
    assert.equal(row.disposition, 'NOT_PASS_EVIDENCE_INSUFFICIENT');
    assert.equal(row.consumedIsPass, false);
    assert.deepEqual(row.missingChainComponents, requiredChain);
    assert.ok(row.nextEvidenceAction?.originalMissingFact, 'exact missing fact is required');
    assert.ok(row.nextEvidenceAction?.action?.includes('verifiable assertion'), 'minimum action is required');
    const bound = reports.get(row.originalId);
    assert.ok(bound, `W6 batch report missing for ${row.originalId}`);
    const reportRow = bound.report.rows[bound.index];
    assert.equal(reportRow.originalId, row.originalId);
    assert.equal(row.reportPointer, `/rows/${bound.index}`);

    const locators = row.historicalEvidenceRetained?.currentSourceLocators || [];
    if (locators.length > 0) {
      for (const locator of locators) {
        const sourcePath = path.join(root, locator.file);
        const lines = fs.readFileSync(sourcePath, 'utf8').split('\n');
        for (const anchor of locator.anchors || []) {
          assert.equal(lines[anchor.line - 1], anchor.text, `${row.originalId}: ${locator.file}:${anchor.line}`);
        }
      }
      assert.ok(locators.some(locator => locator.anchors?.length), 'static source assertion must have an anchor');
    } else {
      const missing = row.missingObligationEvidence || [];
      assert.ok(missing.length > 0, `${row.originalId}: missing obligation must be explicit`);
      assert.ok(row.blocker?.includes('no complete new assertion'), `${row.originalId}: blocker must remain explicit`);
      assert.ok((row.historicalEvidenceRetained?.originalProcessBindings || []).every(binding =>
        binding.receipt?.role?.includes('NOT_NEW_EXECUTION') || binding.receipt?.role?.includes('AUTHOR')),
      `${row.originalId}: historical receipt must remain non-new evidence`);
    }
  });
}
