import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/final-integration-successor-b-20261026';
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
const profiles = ['canonical-profile', 'canonical-profile-2', 'canonical-profile-3', 'canonical-profile-4'];
const selected = new Map(), failures = [], power = [];
for (const profile of profiles) {
  const result = JSON.parse(fs.readFileSync(path.join(root, profile, 'results.json')));
  assert.deepEqual(result.inputDrift, []);
  for (const job of result.results) {
    const receipt = path.join(root, profile, 'runs', job.id, 'result.json');
    if (job.ok) { assert.equal(selected.has(job.id), false, 'No duplicate green credit'); selected.set(job.id, { ...job, receipt }); }
    else failures.push({ id: job.id, receipt, exit: job.exit, pass: job.pass, fail: job.fail });
  }
  const window = JSON.parse(fs.readFileSync(path.join(root, profile, 'power-window.json')));
  assert.equal(window.exit, 0);
  const sleepWake = window.lines.filter(line => /Entering Sleep|Wake from|DarkWake from/.test(line));
  assert.deepEqual(sleepWake, []);
  power.push({ profile, first: window.first, last: window.last, sleepWake,
    maximumWallMonotonicDifferenceMs: Math.max(...result.results.map(job => Math.abs(job.wallMs - job.monotonicMs))),
    before: path.join(root, profile, 'power-before.json'), after: path.join(root, profile, 'power-after.json'),
    monotonic: path.join(root, profile, 'monotonic.jsonl'), window: path.join(root, profile, 'power-window.json') });
}
const expected = manifest.jobs.flatMap(job => job.id === 'c4-boundaries' ? ['c4-boundaries', 'c4-failure-supplement'] : [job.id]);
assert.deepEqual([...selected.keys()].sort(), expected.sort());
const inputDrift = manifest.inputs.filter(row => !fs.readFileSync(row.original).equals(fs.readFileSync(row.copy))).map(row => row.file);
assert.deepEqual(inputDrift, []);
const typeLog = fs.readFileSync(path.join(root, 'canonical-profile-4/runs/focused-types/stdout.log'), 'utf8');
const types = JSON.parse(typeLog.trim().split('\n').at(-1));
assert.equal(types.selectedDiagnostics, 0); assert.equal(types.otherDependencyDiagnostics, 0);
const processRun = spawnSync('/bin/ps', ['-axo', 'pid,ppid,command'], { encoding: 'utf8' });
const taskProcesses = processRun.stdout.split('\n').filter(line => /node|caffeinate|esbuild/.test(line)
  && /final-integration-successor-[ab]-20261026|pd-fib|pd-fia[34]/.test(line)
  && !line.includes('W6-final-integration-receipt-20261026.mjs'));
assert.deepEqual(taskProcesses, []);
const receipt = { candidate: manifest.candidate, inputManifest: path.join(root, 'inputs.json'), inputCount: manifest.inputs.length,
  selectedProfile: manifest.profile, productionDeltaFromA: manifest.overlays, externalMutableDependencies: manifest.dependencies,
  selectedJobs: [...selected.values()], preservedBFailures: failures, power, types, inputDrift, taskProcesses,
  allPlannedSelectedJobsHavePassingReceiptOnSameCandidate: true,
  execution: 'Four sequential command-scoped caffeinate invocations, one runner at a time, same immutable candidate; prior green jobs not replayed on resume.',
  originalWebSceneTimeoutMs: 60000, parentTimeoutMs: 140000,
  historicalFailuresRelabeled: false, wholeFacetPass: false, globalPass: false, parentAcceptance: 0,
  goalMutated: false, globalCountsMutated: false, independentIntegratedReview: 'required',
  limitations: ['Battery power: -s system-sleep assertion effectiveness not presumed; actual windows have no recorded sleep/wake.',
    'Controlled local model/MCP Ports and AST desktop functions; no installed Electron or remote business acceptance.',
    'Short canonical scene paths only; ENAMETOOLONG original setup failure retained, arbitrary long paths unverified.',
    'Failure scenes retain durable fence and semantic cleanup refusal despite natural OS exit0.',
    'No whole-facet or system acceptance by adding counts from jobs or separate reviewed domain candidates.'] };
assert.equal(fs.existsSync(path.join(root, 'integration-receipt.json')), false);
fs.writeFileSync(path.join(root, 'integration-receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ candidate: receipt.candidate, selectedJobs: selected.size, types: [types.selectedDiagnostics, types.otherDependencyDiagnostics], inputDrift, taskProcesses }));
