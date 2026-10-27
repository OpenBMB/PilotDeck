import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
for (const [name, attempts] of [['g', ['initial', 'remaining', 'owner-independent', 'entries']], ['i', ['initial', 'integration']]]) {
  const root = `${base}/final-integration-successor-${name}-20261026`;
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
  const receipts = attempts.map(attempt => ({ attempt, ...JSON.parse(fs.readFileSync(path.join(root, `verification-${attempt}/results.json`))) }));
  const jobs = receipts.flatMap(receipt => receipt.results.map(result => ({ attempt: receipt.attempt, ...result })));
  assert.equal(new Set(jobs.map(job => job.id)).size, jobs.length);
  const inputDrift = manifest.inputs.filter(input => !fs.readFileSync(input.copy).equals(fs.readFileSync(input.original))).map(input => input.file);
  const result = { candidate: manifest.candidate, regularInputs: manifest.inputs.length,
    attempts, jobs, inputDrift, historicalInputDrift: receipts.map(receipt => ({ attempt: receipt.attempt, drift: receipt.inputDrift })),
    passedJobs: jobs.filter(job => job.ok).length, failedJobs: jobs.filter(job => !job.ok).length,
    unexecutedJobs: manifest.jobs.filter(job => !jobs.some(result => result.id === job.id)).map(job => job.id),
    overriddenW4Dependencies: manifest.overriddenW4Dependencies,
    frozenDeliveries: manifest.frozenDeliveries,
    fullIntegrationPass: jobs.length === manifest.jobs.length && jobs.every(job => job.ok) && !inputDrift.length,
    goalMutated: false, globalCountsMutated: false, parentAcceptance: 0, wholeClausePass: false,
    limitation: 'Original AO direct runtime read-side producer reception remains failed on G;not rerun or accepted on I. Separate candidates are never summed as acceptance.' };
  const target = path.join(root, 'integration-receipt.json');
  assert.ok(!fs.existsSync(target));
  fs.writeFileSync(target, JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ name, passedJobs: result.passedJobs, failedJobs: result.failedJobs,
    unexecutedJobs: result.unexecutedJobs, inputDrift, fullIntegrationPass: result.fullIntegrationPass }));
}
