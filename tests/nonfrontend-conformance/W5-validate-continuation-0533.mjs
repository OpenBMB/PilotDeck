import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
const startedAt = new Date().toISOString();
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-validation-' + (process.argv[2] ?? 'a');
assert.ok(!existsSync(root)); mkdirSync(root);
const read = path => readFileSync(path, 'utf8'); const json = path => JSON.parse(read(path));
const jsonl = path => read(path).trim().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl'));
const capturedCandidateDrift = [];
function matchesCaptured(file, capturedPath) {
  if (readFileSync(join(cwd, file)).equals(readFileSync(capturedPath))) return true;
  const repairRuns = {
    'src/cron/runtime/CronRuntime.ts': 'W5-0503-cron-stop-failure-d',
    'src/always-on/runtime/AlwaysOnRuntime.ts': 'W5-0503-ao-abort-drain-b',
    'src/always-on/runtime/DiscoveryFire.ts': 'W5-0503-ao-apply-claim-c',
  };
  const repair = runs.find(row => row.run_id === repairRuns[file]);
  assert.ok(repair, file); assert.equal(repair.exit_code, 0); assert.deepEqual(repair.drift, []);
  assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(repair.cwd, file))), file);
  capturedCandidateDrift.push({ file, capturedPath, repair_run: repair.run_id,
    disposition: 'HISTORICAL_CAPTURE_BEFORE_AUTHORIZED_REPAIR_CURRENT_WHOLE_CLOSURE_NOT_ACCEPTED' });
  return true;
}
const clauses = jsonl(join(base, 'clauses.jsonl'));
const entries = jsonl(join(base, 'reviews/local-obligations-0503.jsonl'));
const names = [...read(join(cwd, 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts')).matchAll(/^test\('([^']+)'/gm)].map(match => match[1]);
assert.equal(entries.length, 104); assert.equal(names.length, 104); assert.equal(new Set(entries.map(row => row.id)).size, 104);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531);
assert.equal(new Set(runs.map(row => row.run_id)).size, runs.length);
const reused = clauses.filter(row => row.reuse_0533);
const inventories = clauses.filter(row => row.inventory_boundary_0646);
assert.equal(inventories.length, 76);
for (const row of inventories) {
  const item = row.inventory_boundary_0646;
  assert.equal(item.original_remaining_preserved, row.remaining); assert.equal(item.whole_clause_pass, false);
  assert.equal(item.historical_classification_preserved, row.classification);
  assert.ok(clauses.some(value => value.subrequirement_id === item.behavior_row));
  assert.ok(existsSync(join(base, item.report))); assert.ok(item.source_anchors.length && item.remaining);
  for (const selected of item.selected_evidence) {
    assert.ok(entries.some(value => value.id === selected.id));
    const run = runs.find(value => value.run_id === selected.run_id); assert.ok(run);
    for (const name of selected.assertions) assert.ok(run.passing.some(value => value.endsWith(name)));
  }
}
assert.equal(reused.length, 20);
for (const row of reused) {
  const mapping = row.reuse_0533;
  assert.equal(mapping.subrequirement_id, row.subrequirement_id);
  assert.equal(mapping.whole_clause_pass, false);
  assert.equal(mapping.original_remaining_preserved, row.remaining);
  assert.ok(existsSync(join(base, mapping.report)));
  assert.ok(mapping.remaining && mapping.anchors.length);
  for (const selected of mapping.evidence) {
    const entry = entries.find(value => value.id === selected.entry_id); assert.ok(entry);
    const run = runs.find(value => value.run_id === selected.run_id); assert.ok(run);
    assert.equal(selected.artifact, run.artifact); assert.equal(selected.candidate, run.candidate);
    for (const name of selected.assertions) {
      assert.ok(entry.assertions.includes(name)); assert.ok(run.passing.some(line => line.endsWith(name)));
    }
    for (const comparison of selected.comparisons) {
      if (!readFileSync(join(cwd, comparison.file)).equals(readFileSync(comparison.copy))) {
        assert.ok(['src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/DiscoveryScheduler.ts', 'src/cron/storage/CronTaskStore.ts', 'src/always-on/storage/AlwaysOnEventStore.ts', 'src/always-on/storage/DiscoveryPlanStore.ts', 'src/always-on/storage/WorkCycleStore.ts', 'src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronScheduler.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cli/createLocalGateway.ts'].includes(comparison.file), comparison.file);
        capturedCandidateDrift.push({ run_id: selected.run_id, file: comparison.file, disposition: comparison.file === 'src/cli/createLocalGateway.ts' ? 'LATER_SHARED_SOURCE_DRIFT_CURRENT_CLOSURE_NOT_ACCEPTED' : comparison.file === 'src/cron/runtime/CronRuntime.ts' ? 'HISTORICAL_REUSE_AFTER_AUTHORIZED_REPAIR_CURRENT_EVIDENCE_RUNTIME_START_D' : comparison.file === 'src/cron/runtime/CronManager.ts' ? 'HISTORICAL_REUSE_AFTER_AUTHORIZED_REPAIR_CURRENT_EVIDENCE_MANAGER_STOP_E' : 'HISTORICAL_REUSE_AFTER_AUTHORIZED_REPAIR_CURRENT_EVIDENCE_CA_CD_CE' });
      }
    }
    assert.ok(selected.claim_limit); assert.equal(selected.whole_clause_pass, false);
  }
}
for (const file of ['changes.jsonl', 'defects.jsonl', 'coordination-requests.jsonl']) jsonl(join(base, file));
for (const entry of entries) {
  assert.equal(entry.whole_clause_pass, false);
  for (const name of entry.assertions) {
    assert.ok(names.includes(name));
    const original = runs.find(row => row.run_id === entry.run_id); assert.ok(original);
    assert.ok(read(original.artifact).includes(name));
    const green = entry.repair_evidence ? runs.find(row => row.run_id === entry.repair_evidence.run_id) : original;
    assert.ok(green.passing.some(line => line.endsWith(name)), entry.id);
    assert.ok(existsSync(green.candidate));
  }
  for (const id of entry.clauses) {
    const clause = clauses.find(row => row.subrequirement_id === id); assert.ok(clause, id);
    assert.ok(clause.continuation_0503.evidence.some(value => value.id === entry.id), entry.id);
  }
  if (entry.current_evidence_0533) {
    const selected = entry.current_evidence_0533;
    const run = runs.find(value => value.run_id === selected.run_id); assert.equal(run.exit_code, 0);
    for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
    for (const file of json(run.candidate).files) {
      if (file === entry.test) {
        const cases = path => ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements
          .filter(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression))
          .map(node => [node.expression.arguments[0]?.text, node.getText()]);
        const current = new Map(cases(join(cwd, file))); const captured = new Map(cases(join(run.cwd, file)));
        for (const name of entry.assertions) assert.equal(current.get(name), captured.get(name));
      } else if (!readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file)))) {
        capturedCandidateDrift.push({ run_id: run.run_id, file, disposition: 'CAPTURED_CANDIDATE_ONLY_CURRENT_CLOSURE_NOT_ACCEPTED' });
      }
    }
  }
}
const repairedIds = ['W5-CR-02', 'W5-CR-03', 'W5-AO-02', 'W5-AO-03', 'W5-AO-04', 'W5-AO-05'];
const defects = jsonl(join(base, 'defects.jsonl'));
const queryCounterexamples = jsonl(join(base, 'reviews/query-counterexamples-0725.jsonl'));
assert.equal(queryCounterexamples.length, 9);
const acquisition = jsonl(join(base, 'reviews/cron-acquisition-0830.jsonl')); assert.equal(acquisition.length, 1);
const acquisitionEntry = acquisition[0]; assert.equal(acquisitionEntry.status, 'FIXED_PENDING_REVIEW');
const c32 = json(join(cwd, acquisitionEntry.independent_review_received_0840.report));
assert.equal(c32.disposition.status, 'INDEPENDENTLY_VERIFIED_BOUNDED'); assert.equal(c32.disposition.valid_new_first_red_count, 1);
assert.equal(c32.independent.exit_code, 0); assert.equal(c32.independent.counts.pass, 4); assert.deepEqual(c32.independent.captured_drift, []);
for (const anchor of c32.independent.anchors) assert.equal(read(anchor.log).split('\n')[anchor.line - 1], anchor.text);
assert.equal(c32.independent_whole_clause_acceptance, false); assert.equal(c32.current_whole_dependency_closure_accepted, false);
assert.deepEqual(defects.find(row => row.id === acquisitionEntry.defect_id).independent_review_received_0840, acquisitionEntry.independent_review_received_0840);
assert.equal(acquisitionEntry.assertions.length, 4); assert.equal(acquisitionEntry.first_red_assertions.length, 1);
const acquisitionFirst = runs.find(row => row.run_id === acquisitionEntry.first_red); assert.equal(acquisitionFirst.exit_code, 1);
for (const name of acquisitionEntry.first_red_assertions) assert.ok(acquisitionFirst.failing.some(line => line.endsWith(name)));
const acquisitionFinal = runs.find(row => row.run_id === acquisitionEntry.run_id); assert.equal(acquisitionFinal.exit_code, 0); assert.deepEqual(acquisitionFinal.drift, []);
for (const name of acquisitionEntry.assertions) assert.ok(acquisitionFinal.passing.some(line => line.endsWith(name)));
assert.equal(defects.find(row => row.id === acquisitionEntry.defect_id).status, 'FIXED_PENDING_REVIEW');
for (const id of acquisitionEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id); assert.equal(row.cron_acquisition_0830.original_remaining_preserved, row.remaining);
  assert.deepEqual(row.cron_acquisition_0830.evidence, acquisitionEntry); assert.equal(row.cron_acquisition_0830.whole_clause_pass, false);
}
const managerStopEntries = jsonl(join(base, 'reviews/cron-manager-stop-0845.jsonl')); assert.equal(managerStopEntries.length, 1);
const managerStopEntry = managerStopEntries[0]; assert.equal(managerStopEntry.status, 'FIXED_PENDING_REVIEW'); assert.equal(managerStopEntry.assertions.length, 3);
const c34 = json(join(cwd, managerStopEntry.independent_review_received_0900.report));
assert.equal(c34.disposition.status, 'INDEPENDENTLY_VERIFIED_BOUNDED'); assert.equal(c34.disposition.valid_new_first_red_count, 1);
assert.equal(c34.independent.exit_code, 0); assert.equal(c34.independent.counts.pass, 3); assert.deepEqual(c34.independent.captured_drift, []);
for (const anchor of c34.independent.anchors) assert.equal(read(anchor.log).split('\n')[anchor.line - 1], anchor.text);
assert.equal(c34.independent_whole_clause_acceptance, false); assert.equal(c34.current_whole_dependency_closure_accepted, false);
assert.deepEqual(defects.find(row => row.id === managerStopEntry.defect_id).independent_review_received_0900, managerStopEntry.independent_review_received_0900);
assert.equal(managerStopEntry.first_red_assertions.length, 1);
const managerStopFirst = runs.find(row => row.run_id === managerStopEntry.first_red); assert.equal(managerStopFirst.exit_code, 1);
for (const name of managerStopEntry.first_red_assertions) assert.ok(managerStopFirst.failing.some(line => line.endsWith(name)));
const managerStopFinal = runs.find(row => row.run_id === managerStopEntry.run_id); assert.equal(managerStopFinal.exit_code, 0); assert.deepEqual(managerStopFinal.drift, []);
for (const name of managerStopEntry.assertions) assert.ok(managerStopFinal.passing.some(line => line.endsWith(name)));
for (const file of managerStopEntry.source) assert.ok(matchesCaptured(file, join(managerStopFinal.cwd, file)), file);
for (const id of managerStopEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id); assert.equal(row.cron_manager_stop_0845.original_remaining_preserved, row.remaining);
  assert.deepEqual(row.cron_manager_stop_0845.evidence, managerStopEntry); assert.equal(row.cron_manager_stop_0845.whole_clause_pass, false);
}
assert.equal(defects.find(row => row.id === managerStopEntry.defect_id).status, 'FIXED_PENDING_REVIEW');
const cronStartEntries = jsonl(join(base, 'reviews/cron-scheduler-start-0920.jsonl')); assert.equal(cronStartEntries.length, 1);
const cronStartEntry = cronStartEntries[0]; assert.equal(cronStartEntry.status, 'FIXED_PENDING_REVIEW'); assert.equal(cronStartEntry.assertions.length, 3);
const c35 = json(join(cwd, cronStartEntry.independent_review_received_0935.report));
assert.equal(c35.disposition.status, 'INDEPENDENTLY_VERIFIED_BOUNDED'); assert.equal(c35.disposition.valid_new_first_red_count, 2);
assert.equal(c35.independent.exit_code, 0); assert.equal(c35.independent.counts.pass, 3); assert.deepEqual(c35.independent.captured_drift, []);
for (const anchor of c35.independent.anchors) assert.equal(read(anchor.log).split('\n')[anchor.line - 1], anchor.text);
assert.equal(c35.independent_whole_clause_acceptance, false); assert.equal(c35.current_whole_dependency_closure_accepted, false);
assert.deepEqual(defects.find(row => row.id === cronStartEntry.defect_id).independent_review_received_0935, cronStartEntry.independent_review_received_0935);
assert.equal(cronStartEntry.first_red_assertions.length, 2);
const cronStartFirst = runs.find(row => row.run_id === cronStartEntry.first_red); assert.equal(cronStartFirst.exit_code, 1);
for (const name of cronStartEntry.first_red_assertions) assert.ok(cronStartFirst.failing.some(line => line.endsWith(name)));
const cronStartFinal = runs.find(row => row.run_id === cronStartEntry.run_id); assert.equal(cronStartFinal.exit_code, 0); assert.deepEqual(cronStartFinal.drift, []);
for (const name of cronStartEntry.assertions) assert.ok(cronStartFinal.passing.some(line => line.endsWith(name)));
for (const file of cronStartEntry.source) assert.ok(matchesCaptured(file, join(runs.find(row => row.run_id === 'W5-0503-cron-recalculation-c').cwd, file)), file);
for (const id of cronStartEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id); assert.equal(row.cron_scheduler_start_0920.original_remaining_preserved, row.remaining);
  assert.deepEqual(row.cron_scheduler_start_0920.evidence, cronStartEntry); assert.equal(row.cron_scheduler_start_0920.whole_clause_pass, false);
}
assert.equal(defects.find(row => row.id === cronStartEntry.defect_id).status, 'FIXED_PENDING_REVIEW');
const runtimeStartEntries = jsonl(join(base, 'reviews/cron-runtime-start-0940.jsonl')); assert.equal(runtimeStartEntries.length, 1);
const runtimeStartEntry = runtimeStartEntries[0]; assert.equal(runtimeStartEntry.status, 'FIXED_PENDING_REVIEW'); assert.equal(runtimeStartEntry.assertions.length, 4);
assert.equal(runtimeStartEntry.first_red_assertions.length, 1);
const runtimeStartFirst = runs.find(row => row.run_id === runtimeStartEntry.first_red); assert.equal(runtimeStartFirst.exit_code, 1);
for (const name of runtimeStartEntry.first_red_assertions) assert.ok(runtimeStartFirst.failing.some(line => line.endsWith(name)));
const runtimeStartFinal = runs.find(row => row.run_id === runtimeStartEntry.run_id); assert.equal(runtimeStartFinal.exit_code, 0); assert.deepEqual(runtimeStartFinal.drift, []);
for (const name of runtimeStartEntry.assertions) assert.ok(runtimeStartFinal.passing.some(line => line.endsWith(name)));
for (const file of runtimeStartEntry.source) assert.ok(matchesCaptured(file, join(runs.find(row => row.run_id === 'W5-0503-cron-mutation-drain-d').cwd, file)), file);
for (const id of runtimeStartEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id); assert.equal(row.cron_runtime_start_0940.original_remaining_preserved, row.remaining);
  assert.deepEqual(row.cron_runtime_start_0940.evidence, runtimeStartEntry); assert.equal(row.cron_runtime_start_0940.whole_clause_pass, false);
}
assert.equal(defects.find(row => row.id === runtimeStartEntry.defect_id).status, 'FIXED_PENDING_REVIEW');
const cronTickEntries = jsonl(join(base, 'reviews/cron-scheduler-tick-0955.jsonl')); assert.equal(cronTickEntries.length, 1);
const cronTickEntry = cronTickEntries[0]; assert.equal(cronTickEntry.status, 'FIXED_PENDING_REVIEW'); assert.equal(cronTickEntry.assertions.length, 4);
assert.equal(cronTickEntry.first_red_assertions.length, 1);
const cronTickFirst = runs.find(row => row.run_id === cronTickEntry.first_red); assert.equal(cronTickFirst.exit_code, 1);
for (const name of cronTickEntry.first_red_assertions) assert.ok(cronTickFirst.failing.some(line => line.endsWith(name)));
const cronTickFinal = runs.find(row => row.run_id === cronTickEntry.run_id); assert.equal(cronTickFinal.exit_code, 0); assert.deepEqual(cronTickFinal.drift, []);
for (const name of cronTickEntry.assertions) assert.ok(cronTickFinal.passing.some(line => line.endsWith(name)));
for (const file of cronTickEntry.source) assert.ok(matchesCaptured(file, join(runs.find(row => row.run_id === 'W5-0503-cron-recalculation-c').cwd, file)), file);
for (const id of cronTickEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id); assert.equal(row.cron_scheduler_tick_0955.original_remaining_preserved, row.remaining);
  assert.deepEqual(row.cron_scheduler_tick_0955.evidence, cronTickEntry); assert.equal(row.cron_scheduler_tick_0955.whole_clause_pass, false);
}
assert.equal(defects.find(row => row.id === cronTickEntry.defect_id).status, 'FIXED_PENDING_REVIEW');
const directEntries = jsonl(join(base, 'reviews/cron-runtime-admission-1010.jsonl')); assert.equal(directEntries.length, 1);
const directEntry = directEntries[0]; assert.equal(directEntry.status, 'FIXED_PENDING_REVIEW'); assert.equal(directEntry.assertions.length, 2);
assert.equal(directEntry.first_red_assertions.length, 2);
const directFirst = runs.find(row => row.run_id === directEntry.first_red); assert.equal(directFirst.exit_code, 1);
for (const name of directEntry.first_red_assertions) assert.ok(directFirst.failing.some(line => line.endsWith(name)));
const directFinal = runs.find(row => row.run_id === directEntry.run_id); assert.equal(directFinal.exit_code, 0); assert.deepEqual(directFinal.drift, []);
for (const name of directEntry.assertions) assert.ok(directFinal.passing.some(line => line.endsWith(name)));
for (const file of directEntry.source) assert.ok(matchesCaptured(file, join(runs.find(row => row.run_id === 'W5-0503-cron-mutation-drain-d').cwd, file)), file);
for (const id of directEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id); assert.equal(row.cron_runtime_admission_1010.original_remaining_preserved, row.remaining);
  assert.deepEqual(row.cron_runtime_admission_1010.evidence, directEntry); assert.equal(row.cron_runtime_admission_1010.whole_clause_pass, false);
}
assert.equal(defects.find(row => row.id === directEntry.defect_id).status, 'FIXED_PENDING_REVIEW');
const recalcEntries = jsonl(join(base, 'reviews/cron-recalculation-1040.jsonl')); assert.equal(recalcEntries.length, 1);
const recalcEntry = recalcEntries[0]; assert.equal(recalcEntry.status, 'FIXED_PENDING_REVIEW'); assert.equal(recalcEntry.assertions.length, 2);
assert.equal(recalcEntry.first_red_assertions.length, 1);
const recalcFirst = runs.find(row => row.run_id === recalcEntry.first_red); assert.equal(recalcFirst.exit_code, 1);
for (const name of recalcEntry.first_red_assertions) assert.ok(recalcFirst.failing.some(line => line.endsWith(name)));
const recalcFinal = runs.find(row => row.run_id === recalcEntry.run_id); assert.equal(recalcFinal.exit_code, 0); assert.deepEqual(recalcFinal.drift, []);
for (const name of recalcEntry.assertions) assert.ok(recalcFinal.passing.some(line => line.endsWith(name)));
for (const file of recalcEntry.source) assert.ok(matchesCaptured(file, join(recalcFinal.cwd, file)), file);
for (const id of recalcEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id); assert.equal(row.cron_recalculation_1040.original_remaining_preserved, row.remaining);
  assert.deepEqual(row.cron_recalculation_1040.evidence, recalcEntry); assert.equal(row.cron_recalculation_1040.whole_clause_pass, false);
}
assert.equal(defects.find(row => row.id === recalcEntry.defect_id).status, 'FIXED_PENDING_REVIEW');
const mutationEntries = jsonl(join(base, 'reviews/cron-mutation-drain-1100.jsonl')); assert.equal(mutationEntries.length, 1);
const mutationEntry = mutationEntries[0]; assert.equal(mutationEntry.status, 'FIXED_PENDING_REVIEW'); assert.equal(mutationEntry.assertions.length, 4);
assert.equal(mutationEntry.first_red_assertions.length, 1);
const mutationFirst = runs.find(row => row.run_id === mutationEntry.first_red); assert.equal(mutationFirst.exit_code, 1);
for (const name of mutationEntry.first_red_assertions) assert.ok(mutationFirst.failing.some(line => line.endsWith(name)));
const mutationFinal = runs.find(row => row.run_id === mutationEntry.run_id); assert.equal(mutationFinal.exit_code, 0); assert.deepEqual(mutationFinal.drift, []);
for (const name of mutationEntry.assertions) assert.ok(mutationFinal.passing.some(line => line.endsWith(name)));
for (const file of mutationEntry.source) assert.ok(matchesCaptured(file, join(mutationFinal.cwd, file)), file);
for (const id of mutationEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id); assert.equal(row.cron_mutation_drain_1100.original_remaining_preserved, row.remaining);
  assert.deepEqual(row.cron_mutation_drain_1100.evidence, mutationEntry); assert.equal(row.cron_mutation_drain_1100.whole_clause_pass, false);
}
assert.equal(defects.find(row => row.id === mutationEntry.defect_id).status, 'FIXED_PENDING_REVIEW');
for (const [entry, id, count, reds] of [[runtimeStartEntry, 'R25-cron-runtime-start-d-independent', 4, 1], [cronTickEntry, 'R26-cron-scheduler-tick-d-independent', 4, 1], [directEntry, 'R27-cron-runtime-admission-b-independent', 2, 2], [recalcEntry, 'R28-cron-recalculation-c-independent', 2, 1], [mutationEntry, 'R29-cron-mutation-drain-d-independent', 4, 1]]) {
  const received = entry.independent_review_received_1020; assert.equal(received.independent_id, id);
  const review = json(received.report); assert.equal(review.defect, entry.defect_id); assert.deepEqual(review.blocking_findings, []);
  assert.equal(review.independent.exit_code, 0); assert.equal(review.independent.counts.pass, count); assert.equal(review.valid_first_red_count, reds);
  assert.deepEqual(review.independent.captured_drift, []); assert.equal(review.whole_clause_acceptance, false); assert.equal(review.current_whole_dependency_closure_accepted, false);
  assert.equal(received.no_synthetic_W4_coordination_id, true);
  for (const anchor of review.independent.anchors) assert.equal(read(anchor.log).split('\n')[anchor.line - 1], anchor.text);
  assert.deepEqual(defects.find(row => row.id === entry.defect_id).independent_review_received_1020, received);
}
const tickEntries = jsonl(join(base, 'reviews/scheduler-tick-0835.jsonl')); assert.equal(tickEntries.length, 1);
const tickEntry = tickEntries[0]; assert.equal(tickEntry.status, 'FIXED_PENDING_REVIEW'); assert.equal(tickEntry.assertions.length, 4);
const c33 = json(join(cwd, tickEntry.independent_review_received_0850.report));
assert.equal(c33.disposition.status, 'INDEPENDENTLY_VERIFIED_BOUNDED'); assert.equal(c33.disposition.valid_new_first_red_count, 2);
assert.equal(c33.independent.exit_code, 0); assert.equal(c33.independent.counts.pass, 4); assert.deepEqual(c33.independent.captured_drift, []);
for (const anchor of c33.independent.anchors) assert.equal(read(anchor.log).split('\n')[anchor.line - 1], anchor.text);
assert.equal(c33.independent_whole_clause_acceptance, false); assert.equal(c33.current_whole_dependency_closure_accepted, false);
assert.deepEqual(defects.find(row => row.id === tickEntry.defect_id).independent_review_received_0850, tickEntry.independent_review_received_0850);
assert.equal(tickEntry.first_red_assertions.length, 2);
const tickFirst = runs.find(row => row.run_id === tickEntry.first_red); assert.equal(tickFirst.exit_code, 1);
for (const name of tickEntry.first_red_assertions) assert.ok(tickFirst.failing.some(line => line.endsWith(name)));
const tickFinal = runs.find(row => row.run_id === tickEntry.run_id); assert.equal(tickFinal.exit_code, 0); assert.deepEqual(tickFinal.drift, []);
for (const name of tickEntry.assertions) assert.ok(tickFinal.passing.some(line => line.endsWith(name)));
for (const id of tickEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id); assert.equal(row.scheduler_tick_0835.original_remaining_preserved, row.remaining);
  assert.deepEqual(row.scheduler_tick_0835.evidence, tickEntry); assert.equal(row.scheduler_tick_0835.whole_clause_pass, false);
}
assert.equal(defects.find(row => row.id === tickEntry.defect_id).status, 'FIXED_PENDING_REVIEW');
const independentQueryReviews = new Map();
for (const [coordination, name, count] of [['W4-C28', 'lifecycle-review-0755', 4], ['W4-C29', 'query-review-0800', 8], ['W4-C30', 'admission-drain-review-0805', 6], ['W4-C31', 'supplement-review-0810', 2]]) {
  const report = json(join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/' + name + '.json'));
  assert.equal(report.independent.exit_code, 0); assert.equal(report.independent.counts.pass, count);
  assert.deepEqual(report.independent.captured_drift, []);
  assert.equal(report.whole_clause_acceptance, false); assert.equal(report.current_whole_dependency_closure_accepted, false);
  for (const anchor of report.independent.anchors) assert.equal(read(anchor.log).split('\n')[anchor.line - 1], anchor.text);
  if (coordination === 'W4-C31') { assert.equal(report.independent.named_assertions.length, 1); assert.equal(report.independent.file_container_count, 1); }
  for (const disposition of report.dispositions ?? []) {
    assert.equal(disposition.status, 'INDEPENDENTLY_VERIFIED_BOUNDED');
    independentQueryReviews.set(disposition.id, coordination);
  }
}
assert.equal(independentQueryReviews.size, 8);
for (const entry of queryCounterexamples) {
  assert.equal(entry.status, entry.repair_evidence ? 'AUTHOR_COUNTEREXAMPLE_REPAIRED_PENDING_REVIEW' : 'AUTHOR_COUNTEREXAMPLE_UNREPAIRED'); assert.equal(entry.whole_clause_pass, false);
  const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 1);
  for (const name of entry.assertions) assert.ok(run.failing.some(line => line.endsWith(name)));
  assert.equal(defects.find(row => row.id === entry.defect_id).status, entry.repair_evidence ? 'FIXED_PENDING_REVIEW' : 'OPEN_AUTHOR_COUNTEREXAMPLE');
  assert.equal(entry.independent_review_received_0825.coordination_id, independentQueryReviews.get(entry.defect_id));
  assert.equal(entry.independent_review_received_0825.disposition, 'INDEPENDENTLY_VERIFIED_BOUNDED');
  assert.deepEqual(entry.independent_review_received_0825, defects.find(row => row.id === entry.defect_id).independent_review_received_0825);
  if (entry.repair_evidence) {
    const repair = runs.find(row => row.run_id === entry.repair_evidence.run_id); assert.equal(repair.exit_code, 0);
    for (const name of entry.assertions) assert.ok(repair.passing.some(line => line.endsWith(name)));
  }
  for (const id of entry.clauses) {
    const row = clauses.find(value => value.subrequirement_id === id);
    assert.equal(row.query_counterexamples_0725.original_remaining_preserved, row.remaining);
    assert.ok(row.query_counterexamples_0725.evidence.some(value => value.id === entry.id));
    assert.deepEqual(row.query_counterexamples_0725.evidence.find(value => value.id === entry.id).independent_review_received_0825, entry.independent_review_received_0825);
  }
}
for (const id of repairedIds) {
  const defect = defects.find(row => row.id === id); assert.equal(defect.status, 'FIXED_PENDING_REVIEW');
  assert.ok(runs.find(row => row.run_id === defect.first_red)); assert.ok(existsSync(defect.artifact));
  assert.equal(defect.independent_review_received_0633.disposition, 'INDEPENDENTLY_VERIFIED_BOUNDED');
  assert.equal(defect.independent_review_received_0633.synthetic_final_9_of_9, false);
}
const production = ['src/cron/storage/CronStoreMigration.ts', 'src/cron/storage/CronTaskStore.ts',
  'src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/storage/WorkCycleStore.ts'];
const lifecycleProduction = ['src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/DiscoveryScheduler.ts'];
const lifecycleRun = runs.find(row => row.run_id === 'W5-0503-local-ca'); assert.equal(lifecycleRun.exit_code, 0);
for (const file of lifecycleProduction) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(file === 'src/always-on/runtime/DiscoveryScheduler.ts' ? tickFinal.cwd : lifecycleRun.cwd, file))), file);
const latest = runs.find(row => row.run_id === 'W5-0503-local-x'); assert.equal(latest.exit_code, 0);
for (const file of production) {
  const candidate = file === 'src/always-on/runtime/DiscoveryFire.ts' ? runs.find(row => row.run_id === 'W5-0503-local-ce')
    : ['src/cron/storage/CronTaskStore.ts', 'src/always-on/storage/WorkCycleStore.ts'].includes(file) ? runs.find(row => row.run_id === 'W5-0503-local-cd') : latest;
  assert.ok(matchesCaptured(file, join(candidate.cwd, file)), file);
}
const queryProduction = ['src/always-on/storage/AlwaysOnEventStore.ts', 'src/always-on/storage/DiscoveryPlanStore.ts'];
const admissionProduction = ['src/always-on/runtime/AlwaysOnRuntime.ts'];
for (const file of admissionProduction) assert.ok(matchesCaptured(file, join(runs.find(row => row.run_id === 'W5-0503-local-ce').cwd, file)), file);
for (const file of queryProduction) assert.ok(matchesCaptured(file, join(runs.find(row => row.run_id === 'W5-0503-local-cd').cwd, file)), file);
const reuse = runs.find(row => row.run_id === 'W5-0533-host-exact-reuse-and-installed-source');
assert.equal(reuse.exit_code, 0);
for (const comparison of reuse.comparisons) assert.ok(readFileSync(join(cwd, comparison.file)).equals(readFileSync(comparison.copy)));
for (const comparison of reuse.pythonComparisons) {
  const current = readFileSync(join(cwd, comparison.file));
  for (const path of [comparison.copy, comparison.installed, comparison.prepared]) assert.ok(current.equals(readFileSync(path)), path);
}
assert.ok(readFileSync(reuse.original).equals(readFileSync(reuse.copy)));
assert.equal(statSync(reuse.original).mtime.toISOString(), reuse.original_mtime);
for (const anchor of reuse.anchors) assert.equal(read(reuse.original).split('\n')[anchor.line - 1], anchor.text);
const reviewed = new Set();
for (const run of runs.filter(row => row.run_id.startsWith('W5-0633-tool-artifact-'))) {
  assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 20); assert.deepEqual(run.drift, []);
  assert.equal(run.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
  assert.ok(existsSync(join(base, run.review_report)));
  const candidate = json(run.candidate);
  for (const file of candidate.files) if (!readFileSync(join(candidate.source, file)).equals(readFileSync(join(run.cwd, file)))) {
    assert.equal(candidate.source, cwd, 'Immutable author snapshot must remain unchanged');
    capturedCandidateDrift.push({ run_id: run.run_id, file, disposition: 'CAPTURED_CANDIDATE_ONLY_CURRENT_CLOSURE_NOT_ACCEPTED' });
  }
  for (const item of run.preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
  }
  reviewed.add(run.review_report);
}
for (const run of runs.filter(row => row.run_id.startsWith('W5-0503-w6-') && row.independent_disposition)) {
  if (run.accepted_assertions) {
    for (const name of run.accepted_assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
    assert.equal(run.aggregate_acceptance, false);
  } else assert.equal(run.exit_code, 0);
  assert.deepEqual(run.drift, []); assert.ok(existsSync(join(base, run.review_report)));
  for (const comparison of json(run.candidate).comparisons) {
    assert.ok(readFileSync(comparison.original).equals(readFileSync(comparison.copy)));
    assert.equal(statSync(comparison.original).mtime.toISOString(), comparison.originalMtime);
    assert.ok(readFileSync(join(run.cwd, comparison.path)).equals(readFileSync(comparison.authorPath)));
  }
  reviewed.add(run.review_report);
}
for (const run of runs.filter(row => row.run_id.startsWith('W5-0855-native-async-'))) {
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(run.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
  assert.equal(run.old_sync_acceptance, false); assert.equal(run.current_whole_dependency_closure_accepted, false);
  assert.equal(run.passing.length, run.run_id.endsWith('-a') ? 36 : 10); assert.ok(existsSync(join(base, run.review_report)));
  const candidate = json(run.candidate);
  for (const file of candidate.files) {
    const original = join(file === 'tests/nonfrontend-conformance/W5-native-async-hosts-0905.spec.ts' ? cwd : candidate.source, file);
    assert.ok(readFileSync(original).equals(readFileSync(join(run.cwd, file))), file);
  }
  for (const item of run.preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy))); assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
  }
  reviewed.add(run.review_report);
}
for (const run of runs.filter(row => row.run_id.startsWith('W5-1120-'))) {
  assert.ok(existsSync(join(base, run.review_report)));
  assert.equal(run.whole_clause_pass, false); assert.equal(run.current_whole_dependency_closure_accepted, false);
  const candidate = json(run.candidate);
  for (const file of candidate.files) assert.ok(readFileSync(join(candidate.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const item of run.preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
  }
  if (run.exit_code !== 0) {
    assert.equal(run.independent_disposition, 'EXCLUDED_HARNESS_FAILURE'); continue;
  }
  assert.equal(run.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE'); assert.deepEqual(run.drift, []);
  if (run.run_id === 'W5-1120-original-b') assert.ok(run.summary.some(line => /Tests\s+15 passed \(15\)/.test(line)));
  else assert.equal(run.passing.length, run.run_id.includes('-controls-') ? 42 : 10);
  for (const anchor of run.review_anchors) assert.equal(read(run.artifact).split('\n')[anchor.line - 1], anchor.text);
  if (!run.run_id.includes('-entrypoint-')) for (const comparison of run.comparisons) assert.equal(comparison.author398_equal, true);
  reviewed.add(run.review_report);
}
const stopFailureEntry = jsonl(join(base, 'reviews/cron-stop-failure-1140.jsonl'))[0];
for (const run of runs.filter(row => row.run_id.startsWith('W5-1210-entrypoint407-'))) {
  assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 13); assert.deepEqual(run.drift, []);
  assert.equal(run.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
  assert.equal(run.whole_clause_pass, false); assert.equal(run.current_whole_dependency_closure_accepted, false);
  assert.ok(existsSync(join(base, run.review_report)));
  const candidate = json(run.candidate);
  for (const file of candidate.files) assert.ok(readFileSync(join(candidate.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const item of run.preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
  }
  for (const anchor of run.review_anchors) assert.equal(read(run.artifact).split('\n')[anchor.line - 1], anchor.text);
  reviewed.add(run.review_report);
}
assert.equal(stopFailureEntry.status, 'FIXED_PENDING_REVIEW'); assert.equal(stopFailureEntry.first_red_assertions.length, 2);
const stopFailureRun = runs.find(row => row.run_id === stopFailureEntry.first_red);
assert.equal(stopFailureRun.exit_code, 1); assert.deepEqual(stopFailureRun.drift, []); assert.equal(stopFailureRun.passing.length, 0);
for (const name of stopFailureEntry.first_red_assertions) assert.ok(stopFailureRun.failing.some(line => line.endsWith(name)));
for (const file of stopFailureEntry.source) assert.ok(matchesCaptured(file, join(stopFailureRun.cwd, file)), file);
assert.equal(defects.find(row => row.id === stopFailureEntry.defect_id).status, 'FIXED_PENDING_REVIEW');
const stopFailureGreen = runs.find(row => row.run_id === stopFailureEntry.run_id);
assert.equal(stopFailureGreen.exit_code, 0); assert.deepEqual(stopFailureGreen.drift, []);
for (const name of stopFailureEntry.assertions) assert.ok(stopFailureGreen.passing.some(line => line.endsWith(name)));
for (const id of stopFailureEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.cron_stop_failure_1140.evidence, stopFailureEntry);
  assert.equal(row.cron_stop_failure_1140.original_remaining_preserved, row.remaining);
  assert.equal(row.cron_stop_failure_1140.whole_clause_pass, false);
}
const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile);
const abortDrainEntry = jsonl(join(base, 'reviews/ao-abort-drain-1150.jsonl'))[0];
assert.equal(abortDrainEntry.status, 'FIXED_PENDING_REVIEW'); assert.equal(abortDrainEntry.first_red_assertions.length, 1);
const abortDrainRun = runs.find(row => row.run_id === abortDrainEntry.first_red);
assert.equal(abortDrainRun.exit_code, 1); assert.deepEqual(abortDrainRun.drift, []); assert.equal(abortDrainRun.passing.length, 0);
for (const name of abortDrainEntry.first_red_assertions) assert.ok(abortDrainRun.failing.some(line => line.endsWith(name)));
for (const file of abortDrainEntry.source) assert.ok(matchesCaptured(file, join(abortDrainRun.cwd, file)), file);
assert.equal(defects.find(row => row.id === abortDrainEntry.defect_id).status, 'FIXED_PENDING_REVIEW');
const abortDrainGreen = runs.find(row => row.run_id === abortDrainEntry.run_id);
assert.equal(abortDrainGreen.exit_code, 0); assert.deepEqual(abortDrainGreen.drift, []);
for (const name of abortDrainEntry.assertions) assert.ok(abortDrainGreen.passing.some(line => line.endsWith(name)));
for (const id of abortDrainEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_abort_drain_1150.evidence, abortDrainEntry);
  assert.equal(row.ao_abort_drain_1150.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_abort_drain_1150.whole_clause_pass, false);
}
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd).options;
const activeControlEntry = jsonl(join(base, 'reviews/cron-active-control-1200.jsonl'))[0];
assert.equal(activeControlEntry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(activeControlEntry.assertions.length, 2);
const activeControlRun = runs.find(row => row.run_id === activeControlEntry.run_id);
assert.equal(activeControlRun.exit_code, 0); assert.deepEqual(activeControlRun.drift, []);
for (const name of activeControlEntry.assertions) assert.ok(activeControlRun.passing.some(line => line.endsWith(name)));
for (const file of activeControlEntry.source) assert.ok(matchesCaptured(file, join(activeControlRun.cwd, file)), file);
for (const id of activeControlEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.cron_active_control_1200.evidence, activeControlEntry);
  assert.equal(row.cron_active_control_1200.original_remaining_preserved, row.remaining);
  assert.equal(row.cron_active_control_1200.whole_clause_pass, false);
}
const diagnosticRoots = [...production, ...lifecycleProduction, ...queryProduction, ...admissionProduction, ...acquisitionEntry.source, ...cronStartEntry.source, ...runtimeStartEntry.source];
const timeoutEntry = jsonl(join(base, 'reviews/cron-timeout-consumer-1200.jsonl'))[0];
assert.equal(timeoutEntry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(timeoutEntry.assertions.length, 1);
const timeoutRun = runs.find(row => row.run_id === timeoutEntry.run_id);
assert.equal(timeoutRun.exit_code, 0); assert.deepEqual(timeoutRun.drift, []);
for (const name of timeoutEntry.assertions) assert.ok(timeoutRun.passing.some(line => line.endsWith(name)));
for (const file of timeoutEntry.source) assert.ok(matchesCaptured(file, join(timeoutRun.cwd, file)), file);
for (const id of timeoutEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.cron_timeout_consumer_1200.evidence, timeoutEntry);
  assert.equal(row.cron_timeout_consumer_1200.original_remaining_preserved, row.remaining);
  assert.equal(row.cron_timeout_consumer_1200.whole_clause_pass, false);
}
const program = ts.createProgram(diagnosticRoots.map(file => join(cwd, file)), { ...options, noEmit: true, skipLibCheck: true });
const mutationObservationEntries = jsonl(join(base, 'reviews/cron-mutation-observation-1220.jsonl'));
assert.equal(mutationObservationEntries.length, 2);
for (const entry of mutationObservationEntries) {
  assert.equal(entry.status, 'AUTHOR_EXECUTED_BOUNDED');
  const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
  for (const file of entry.source) assert.ok(matchesCaptured(file, join(run.cwd, file)), file);
  assert.ok(readFileSync(join(cwd, entry.test)).equals(readFileSync(join(run.cwd, entry.test))));
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.cron_mutation_observation_1220.evidence, mutationObservationEntries);
    assert.equal(row.cron_mutation_observation_1220.original_remaining_preserved, row.remaining);
    assert.equal(row.cron_mutation_observation_1220.whole_clause_pass, false);
  }
}
const allDiagnostics = ts.getPreEmitDiagnostics(program);
const applyPreludeEntry = jsonl(join(base, 'reviews/ao-apply-prelude-1230.jsonl'))[0];
assert.equal(applyPreludeEntry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(applyPreludeEntry.assertions.length, 2);
const applyPreludeRun = runs.find(row => row.run_id === applyPreludeEntry.run_id);
assert.equal(applyPreludeRun.exit_code, 0); assert.deepEqual(applyPreludeRun.drift, []);
for (const name of applyPreludeEntry.assertions) assert.ok(applyPreludeRun.passing.some(line => line.endsWith(name)));
for (const file of applyPreludeEntry.source) assert.ok(matchesCaptured(file, join(applyPreludeRun.cwd, file)), file);
for (const id of applyPreludeEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_apply_prelude_1230.evidence, applyPreludeEntry);
  assert.equal(row.ao_apply_prelude_1230.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_apply_prelude_1230.whole_clause_pass, false);
}
const diagnostics = allDiagnostics.filter(item => item.file && diagnosticRoots.some(file => item.file.fileName === join(cwd, file)));
const lockedReadEntry = jsonl(join(base, 'reviews/ao-apply-locked-read-1230.jsonl'))[0];
const claimEntries = jsonl(join(base, 'reviews/ao-apply-claim-1240.jsonl'));
const settlementEntries = jsonl(join(base, 'reviews/ao-apply-settlement-1320.jsonl'));
const terminalPublicEntry = jsonl(join(base, 'reviews/ao-terminal-drain-1420.jsonl'))[0];
const closePublicEntry = jsonl(join(base, 'reviews/ao-close-drain-1430.jsonl'))[0];
const managerHistoryEntry = jsonl(join(base, 'reviews/cron-manager-history-1470.jsonl'))[0];
const nativeSignalEntries = jsonl(join(base, 'reviews/ao-native-signal-1480.jsonl'));
const signalRefusalEntries = jsonl(join(base, 'reviews/ao-signal-refusal-1490.jsonl'));
const workspacePersistenceEntries = jsonl(join(base, 'reviews/ao-workspace-persistence-1500.jsonl'));
const sharedSinkEntry = jsonl(join(base, 'reviews/automation-shared-sink-1510.jsonl'))[0];
const discoveryWorkspaceEntries = jsonl(join(base, 'reviews/ao-discovery-workspace-1520.jsonl'));
const skillMigrationEntries = jsonl(join(base, 'reviews/skills-migration-modes-1530.jsonl'));
const taskSnapshotEntries = jsonl(join(base, 'reviews/task-snapshot-boundaries-1540.jsonl'));
const planTodoReceiptEntry = jsonl(join(base, 'reviews/plan-todo-host-receipt-1550.jsonl'))[0];
const planTodoOrderEntries = jsonl(join(base, 'reviews/plan-todo-refresh-order-1560.jsonl'));
const workflowDisposeEntry = jsonl(join(base, 'reviews/workflow-dispose-refusal-1570.jsonl'))[0];
const pluginStyleEntries = jsonl(join(base, 'reviews/plugin-style-lifecycle-1590.jsonl'));
assert.equal(pluginStyleEntries.length, 2);
for (const entry of pluginStyleEntries) {
  const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.equal(entry.status, 'FIXED_PENDING_REVIEW');
  const red = runs.find(row => row.run_id === entry.first_red); assert.equal(red.exit_code, 1);
  for (const name of entry.first_red_assertions) assert.ok(red.failing.some(line => line.endsWith(name)));
  for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
  for (const file of entry.source) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  const selectedCases = path => new Map(ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements
    .filter(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression))
    .map(node => [node.expression.arguments[0]?.text, node.getText()]));
  const currentCases = selectedCases(join(cwd, entry.test)), capturedCases = selectedCases(join(run.cwd, entry.test));
  for (const name of entry.assertions) assert.equal(currentCases.get(name), capturedCases.get(name));
  assert.deepEqual(defects.find(row => row.id === entry.defect_id).evidence, entry);
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.plugin_style_lifecycle_1590.evidence, pluginStyleEntries.filter(value => value.clauses.includes(id)));
    assert.equal(row.plugin_style_lifecycle_1590.original_remaining_preserved, row.remaining);
    assert.equal(row.plugin_style_lifecycle_1590.whole_clause_pass, false);
  }
}
const workflowDisposeRun = runs.find(row => row.run_id === workflowDisposeEntry.run_id);
assert.equal(workflowDisposeRun.exit_code, 1); assert.deepEqual(workflowDisposeRun.drift, []);
assert.equal(workflowDisposeEntry.status, 'OPEN_CONFIRMED'); assert.equal(workflowDisposeEntry.first_red_assertions.length, 2);
for (const name of workflowDisposeEntry.assertions) assert.ok(workflowDisposeRun.failing.some(line => line.endsWith(name)));
for (const file of [...workflowDisposeEntry.source, workflowDisposeEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(workflowDisposeRun.cwd, file))), file);
assert.deepEqual(defects.find(row => row.id === workflowDisposeEntry.defect_id).evidence, workflowDisposeEntry);
for (const id of workflowDisposeEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.workflow_dispose_refusal_1570.evidence, workflowDisposeEntry);
  assert.equal(row.workflow_dispose_refusal_1570.original_remaining_preserved, row.remaining);
  assert.equal(row.workflow_dispose_refusal_1570.whole_clause_pass, false);
}
const planTodoOrderGreen = planTodoOrderEntries.find(entry => !entry.defect_id);
const planTodoOrderRed = planTodoOrderEntries.find(entry => entry.defect_id);
assert.equal(planTodoOrderEntries.length, 2);
for (const entry of planTodoOrderEntries) {
  const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 1); assert.deepEqual(run.drift, []);
  assert.equal(entry.status, entry.defect_id ? 'OPEN_CONFIRMED' : 'AUTHOR_EXECUTED_BOUNDED');
  for (const name of entry.assertions) assert.ok((entry.defect_id ? run.failing : run.passing).some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  if (entry.defect_id) assert.deepEqual(defects.find(row => row.id === entry.defect_id).evidence, entry);
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.plan_todo_refresh_order_1560.evidence, planTodoOrderEntries);
    assert.equal(row.plan_todo_refresh_order_1560.original_remaining_preserved, row.remaining);
    assert.equal(row.plan_todo_refresh_order_1560.whole_clause_pass, false);
  }
}
const planTodoReceiptRun = runs.find(row => row.run_id === planTodoReceiptEntry.run_id);
assert.equal(planTodoReceiptRun.exit_code, 0); assert.deepEqual(planTodoReceiptRun.drift, []);
assert.equal(planTodoReceiptEntry.whole_clause_pass, false);
for (const name of planTodoReceiptEntry.assertions) assert.ok(planTodoReceiptRun.passing.some(line => line.endsWith(name)));
for (const file of [...planTodoReceiptEntry.source, planTodoReceiptEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(planTodoReceiptRun.cwd, file))), file);
for (const id of planTodoReceiptEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.plan_todo_host_receipt_1550.evidence, planTodoReceiptEntry);
  assert.equal(row.plan_todo_host_receipt_1550.original_remaining_preserved, row.remaining);
  assert.equal(row.plan_todo_host_receipt_1550.whole_clause_pass, false);
}
assert.equal(taskSnapshotEntries.length, 2);
for (const entry of taskSnapshotEntries) {
  const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.equal(entry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(entry.whole_clause_pass, false);
  for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.task_snapshot_boundaries_1540.evidence, taskSnapshotEntries);
    assert.equal(row.task_snapshot_boundaries_1540.original_remaining_preserved, row.remaining);
    assert.equal(row.task_snapshot_boundaries_1540.whole_clause_pass, false);
  }
}
assert.equal(skillMigrationEntries.length, 3);
for (const entry of skillMigrationEntries) {
  const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.equal(entry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(entry.whole_clause_pass, false);
  for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.skills_migration_modes_1530.evidence, skillMigrationEntries);
    assert.equal(row.skills_migration_modes_1530.original_remaining_preserved, row.remaining);
    assert.equal(row.skills_migration_modes_1530.whole_clause_pass, false);
  }
}
const discoveryWorkspaceGreen = discoveryWorkspaceEntries.find(row => !row.defect_id);
const discoveryWorkspaceRed = discoveryWorkspaceEntries.find(row => row.defect_id);
assert.equal(discoveryWorkspaceEntries.length, 2);
for (const entry of discoveryWorkspaceEntries) {
  const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 1); assert.deepEqual(run.drift, []);
  assert.equal(entry.status, entry.defect_id ? 'OPEN_CONFIRMED' : 'AUTHOR_EXECUTED_BOUNDED');
  for (const name of entry.assertions) assert.ok((entry.defect_id ? run.failing : run.passing).some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  if (entry.defect_id) assert.deepEqual(defects.find(row => row.id === entry.defect_id).full_discovery_evidence_1520, entry);
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.ao_discovery_workspace_1520.evidence, discoveryWorkspaceEntries);
    assert.equal(row.ao_discovery_workspace_1520.original_remaining_preserved, row.remaining);
    assert.equal(row.ao_discovery_workspace_1520.whole_clause_pass, false);
  }
}
const sharedSinkRun = runs.find(row => row.run_id === sharedSinkEntry.run_id);
assert.equal(sharedSinkEntry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(sharedSinkRun.exit_code, 0); assert.deepEqual(sharedSinkRun.drift, []);
for (const name of sharedSinkEntry.assertions) assert.ok(sharedSinkRun.passing.some(line => line.endsWith(name)));
for (const file of [...sharedSinkEntry.source, sharedSinkEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(sharedSinkRun.cwd, file))), file);
for (const id of sharedSinkEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.automation_shared_sink_1510.evidence, sharedSinkEntry);
  assert.equal(row.automation_shared_sink_1510.original_remaining_preserved, row.remaining);
  assert.equal(row.automation_shared_sink_1510.whole_clause_pass, false);
}
const workspacePersistenceGreen = workspacePersistenceEntries.find(row => !row.defect_id);
const workspacePersistenceRed = workspacePersistenceEntries.find(row => row.defect_id);
assert.equal(workspacePersistenceEntries.length, 2);
for (const entry of workspacePersistenceEntries) {
  const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 1); assert.deepEqual(run.drift, []);
  assert.equal(entry.status, entry.defect_id ? 'OPEN_CONFIRMED' : 'AUTHOR_EXECUTED_BOUNDED');
  for (const name of entry.assertions) assert.ok((entry.defect_id ? run.failing : run.passing).some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  if (entry.defect_id) {
    assert.equal(defects.find(row => row.id === entry.defect_id).status, 'OPEN_CONFIRMED');
    const first = runs.find(row => row.run_id === entry.first_red); assert.equal(first.exit_code, 1);
    for (const name of entry.first_red_assertions) assert.ok(first.failing.some(line => line.endsWith(name)));
  }
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.ao_workspace_persistence_1500.evidence, workspacePersistenceEntries);
    assert.equal(row.ao_workspace_persistence_1500.original_remaining_preserved, row.remaining);
    assert.equal(row.ao_workspace_persistence_1500.whole_clause_pass, false);
  }
}
const signalRefusalGreen = signalRefusalEntries.find(row => !row.defect_id);
const signalRefusalRed = signalRefusalEntries.find(row => row.defect_id);
assert.equal(signalRefusalEntries.length, 2); assert.equal(signalRefusalGreen.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(signalRefusalRed.status, 'OPEN_CONFIRMED');
for (const entry of signalRefusalEntries) {
  const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 1); assert.deepEqual(run.drift, []);
  for (const name of entry.assertions) assert.ok((entry.defect_id ? run.failing : run.passing).some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  if (entry.defect_id) assert.equal(defects.find(row => row.id === entry.defect_id).status, 'OPEN_CONFIRMED');
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.ao_signal_refusal_1490.evidence, signalRefusalEntries);
    assert.equal(row.ao_signal_refusal_1490.original_remaining_preserved, row.remaining);
    assert.equal(row.ao_signal_refusal_1490.whole_clause_pass, false);
  }
}
const nativeSignalGreen = nativeSignalEntries.find(row => !row.defect_id);
const nativeSignalRed = nativeSignalEntries.find(row => row.defect_id);
assert.equal(nativeSignalEntries.length, 2); assert.equal(nativeSignalGreen.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(nativeSignalRed.status, 'OPEN_CONFIRMED');
assert.equal(nativeSignalRed.first_red_assertions.length, 1);
for (const entry of nativeSignalEntries) {
  const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 1); assert.deepEqual(run.drift, []);
  for (const name of entry.assertions) assert.ok((entry.defect_id ? run.failing : run.passing).some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  if (entry.defect_id) assert.equal(defects.find(row => row.id === entry.defect_id).status, 'OPEN_CONFIRMED');
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.ao_native_signal_1480.evidence, nativeSignalEntries);
    assert.equal(row.ao_native_signal_1480.original_remaining_preserved, row.remaining);
    assert.equal(row.ao_native_signal_1480.whole_clause_pass, false);
  }
}
const managerHistoryRun = runs.find(row => row.run_id === managerHistoryEntry.run_id);
assert.equal(managerHistoryEntry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(managerHistoryRun.exit_code, 0); assert.deepEqual(managerHistoryRun.drift, []);
for (const name of managerHistoryEntry.assertions) assert.ok(managerHistoryRun.passing.some(line => line.endsWith(name)));
for (const file of [...managerHistoryEntry.source, managerHistoryEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(managerHistoryRun.cwd, file))), file);
for (const id of managerHistoryEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.cron_manager_history_1470.evidence, managerHistoryEntry);
  assert.equal(row.cron_manager_history_1470.original_remaining_preserved, row.remaining);
  assert.equal(row.cron_manager_history_1470.whole_clause_pass, false);
}
const discoveryMissingEntry = jsonl(join(base, 'reviews/ao-discovery-missing-claim-1450.jsonl'))[0];
const discoveryTerminalEntries = jsonl(join(base, 'reviews/ao-discovery-terminal-1460.jsonl'));
assert.equal(discoveryTerminalEntries.length, 2);
for (const entry of discoveryTerminalEntries) {
  const run = runs.find(row => row.run_id === entry.run_id);
  assert.equal(entry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.ao_discovery_terminal_1460.evidence, discoveryTerminalEntries);
    assert.equal(row.ao_discovery_terminal_1460.original_remaining_preserved, row.remaining);
    assert.equal(row.ao_discovery_terminal_1460.whole_clause_pass, false);
  }
}
assert.equal(discoveryMissingEntry.status, 'OPEN_CONFIRMED'); assert.equal(discoveryMissingEntry.first_red_assertions.length, 2);
const discoveryMissingRun = runs.find(row => row.run_id === discoveryMissingEntry.first_red);
assert.equal(discoveryMissingRun.exit_code, 1); assert.deepEqual(discoveryMissingRun.drift, []);
for (const name of discoveryMissingEntry.first_red_assertions) assert.ok(discoveryMissingRun.failing.some(line => line.endsWith(name)));
for (const file of [...discoveryMissingEntry.source, discoveryMissingEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(discoveryMissingRun.cwd, file))), file);
assert.equal(defects.find(row => row.id === discoveryMissingEntry.defect_id).status, 'OPEN_CONFIRMED');
for (const id of discoveryMissingEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_discovery_missing_claim_1450.evidence, discoveryMissingEntry);
  assert.equal(row.ao_discovery_missing_claim_1450.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_discovery_missing_claim_1450.whole_clause_pass, false);
}
const obligationAudit = jsonl(join(base, 'reviews/remaining-obligations-1440.jsonl'));
const workflowObserver1940 = jsonl(join(base, 'reviews/workflow-observer-1940.jsonl'))[0];
const workflowObserverRun1940 = runs.find(row => row.run_id === workflowObserver1940.run_id);
assert.equal(workflowObserverRun1940.exit_code, 0); assert.deepEqual(workflowObserverRun1940.drift, []);
assert.equal(workflowObserver1940.assertions.length, 2); assert.equal(read(workflowObserver1940.type_diagnostics), '');
for (const name of workflowObserver1940.assertions) assert.ok(workflowObserverRun1940.passing.some(line => line.endsWith(name)));
for (const file of [...workflowObserver1940.source, workflowObserver1940.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(workflowObserverRun1940.cwd, file))), file);
for (const id of workflowObserver1940.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.workflow_observer_1940.evidence, workflowObserver1940);
  assert.equal(row.workflow_observer_1940.original_remaining_preserved, row.remaining);
  assert.equal(row.workflow_observer_1940.whole_clause_pass, false);
}
const planWorkflowSource1950 = jsonl(join(base, 'reviews/plan-workflow-source-1950.jsonl'));
assert.equal(planWorkflowSource1950.length, 4);
for (const entry of planWorkflowSource1950) {
  assert.equal(entry.behavioral_tests_rerun, false); assert.equal(entry.whole_clause_pass, false);
  for (const anchor of entry.source_anchors) assert.equal(read(join(cwd, anchor.file)).split('\n')[anchor.line - 1], anchor.text);
  const row = clauses.find(row => row.subrequirement_id === entry.subrequirement_id);
  assert.deepEqual(row.plan_workflow_source_1950.evidence, entry);
  assert.equal(row.plan_workflow_source_1950.original_remaining_preserved, row.remaining);
  assert.equal(row.plan_workflow_source_1950.whole_clause_pass, false);
}
const sessionConsumer1960 = jsonl(join(base, 'reviews/session-consumer-reuse-1960.jsonl'));
assert.equal(sessionConsumer1960.length, 9);
assert.equal(sessionConsumer1960.reduce((sum, entry) => sum + entry.selected_evidence.length, 0), 17);
for (const entry of sessionConsumer1960) {
  assert.equal(entry.behavioral_tests_rerun, false);
  const row = clauses.find(row => row.subrequirement_id === entry.subrequirement_id);
  assert.deepEqual(row.session_consumer_reuse_1960, entry); assert.equal(entry.original_remaining_preserved, row.remaining);
  for (const selected of entry.selected_evidence) {
    const original = entries.find(row => row.id === selected.entry_id), run = runs.find(row => row.run_id === selected.run_id);
    assert.equal(original.run_id, run.run_id); assert.equal(run.exit_code, selected.run_exit_code); assert.deepEqual(run.drift, []);
    const cases = path => new Map(ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements
      .filter(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression))
      .map(node => [node.expression.arguments[0]?.text, node.getText()]));
    const current = cases(join(cwd, selected.test)), captured = cases(join(run.cwd, selected.test));
    for (const name of selected.assertions) {
      assert.ok(original.assertions.includes(name)); assert.ok(run.passing.some(line => line.endsWith(name)));
      assert.equal(current.get(name), captured.get(name));
    }
    for (const item of selected.source_comparisons) assert.ok(readFileSync(join(cwd, item.file)).equals(readFileSync(item.captured)), item.file);
  }
}
const domainSink1970 = jsonl(join(base, 'reviews/domain-shared-sink-1970.jsonl'))[0];
const domainSinkRun1970 = runs.find(row => row.run_id === domainSink1970.run_id);
assert.equal(domainSinkRun1970.exit_code, 0); assert.deepEqual(domainSinkRun1970.drift, []);
assert.equal(domainSink1970.assertions.length, 1); assert.equal(read(domainSink1970.type_diagnostics), '');
for (const name of domainSink1970.assertions) assert.ok(domainSinkRun1970.passing.some(line => line.endsWith(name)));
for (const file of [...domainSink1970.source, domainSink1970.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(domainSinkRun1970.cwd, file))), file);
for (const id of domainSink1970.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.domain_shared_sink_1970.evidence, domainSink1970);
  assert.equal(row.domain_shared_sink_1970.original_remaining_preserved, row.remaining);
  assert.equal(row.domain_shared_sink_1970.whole_clause_pass, false);
}
const pluginSkill1980 = jsonl(join(base, 'reviews/plugin-skill-session-1980.jsonl'))[0];
const pluginSkillRun1980 = runs.find(row => row.run_id === pluginSkill1980.run_id);
assert.equal(pluginSkillRun1980.exit_code, 0); assert.deepEqual(pluginSkillRun1980.drift, []);
assert.equal(pluginSkill1980.assertions.length, 1); assert.equal(read(pluginSkill1980.type_diagnostics), '');
for (const name of pluginSkill1980.assertions) assert.ok(pluginSkillRun1980.passing.some(line => line.endsWith(name)));
for (const file of [...pluginSkill1980.source, pluginSkill1980.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(pluginSkillRun1980.cwd, file))), file);
for (const id of pluginSkill1980.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.plugin_skill_session_1980.evidence, pluginSkill1980);
  assert.equal(row.plugin_skill_session_1980.original_remaining_preserved, row.remaining);
  assert.equal(row.plugin_skill_session_1980.whole_clause_pass, false);
}
const skillFilter1990 = jsonl(join(base, 'reviews/skill-session-filter-1990.jsonl'))[0];
const skillFilterRun1990 = runs.find(row => row.run_id === skillFilter1990.run_id);
assert.equal(skillFilterRun1990.exit_code, 0); assert.deepEqual(skillFilterRun1990.drift, []);
assert.equal(skillFilter1990.assertions.length, 1); assert.equal(read(skillFilter1990.type_diagnostics), '');
for (const name of skillFilter1990.assertions) assert.ok(skillFilterRun1990.passing.some(line => line.endsWith(name)));
for (const file of [...skillFilter1990.source, skillFilter1990.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(skillFilterRun1990.cwd, file))), file);
for (const id of skillFilter1990.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.skill_session_filter_1990.evidence, skillFilter1990);
  assert.equal(row.skill_session_filter_1990.original_remaining_preserved, row.remaining);
  assert.equal(row.skill_session_filter_1990.whole_clause_pass, false);
}
const skillsSopSource2000 = jsonl(join(base, 'reviews/skills-sop-source-2000.jsonl'));
assert.equal(skillsSopSource2000.length, 4);
for (const entry of skillsSopSource2000) {
  assert.equal(entry.behavioral_tests_rerun, false); assert.equal(entry.whole_clause_pass, false);
  for (const anchor of entry.source_anchors) assert.equal(read(join(cwd, anchor.file)).split('\n')[anchor.line - 1], anchor.text);
  const row = clauses.find(row => row.subrequirement_id === entry.subrequirement_id);
  assert.deepEqual(row.skills_sop_source_2000.evidence, entry);
  assert.equal(row.skills_sop_source_2000.original_remaining_preserved, row.remaining);
  assert.equal(row.skills_sop_source_2000.whole_clause_pass, false);
}
const taskPublic2010 = jsonl(join(base, 'reviews/task-public-reuse-2010.jsonl'))[0];
assert.equal(taskPublic2010.assertions.length, 8); assert.equal(taskPublic2010.behavioral_tests_rerun, false);
assert.equal(taskPublic2010.original_run_exit_code, 1); assert.ok(readFileSync(taskPublic2010.original).equals(readFileSync(taskPublic2010.copy)));
assert.equal(statSync(taskPublic2010.original).mtimeMs, taskPublic2010.original_mtime);
for (const anchor of taskPublic2010.anchors) assert.equal(read(taskPublic2010.copy).split('\n')[anchor.line - 1], anchor.text);
for (const comparison of taskPublic2010.comparisons) assert.ok(readFileSync(join(cwd, comparison.file)).equals(readFileSync(comparison.copy)), comparison.file);
for (const id of taskPublic2010.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.task_public_reuse_2010.evidence, taskPublic2010);
  assert.equal(row.task_public_reuse_2010.original_remaining_preserved, row.remaining);
  assert.equal(row.task_public_reuse_2010.whole_clause_pass, false);
}
const skillSelection2020 = jsonl(join(base, 'reviews/skill-session-selection-2020.jsonl'))[0];
const skillSelectionRun2020 = runs.find(row => row.run_id === skillSelection2020.run_id);
assert.equal(skillSelectionRun2020.exit_code, 0); assert.deepEqual(skillSelectionRun2020.drift, []);
assert.equal(skillSelection2020.assertions.length, 1); assert.equal(read(skillSelection2020.type_diagnostics), '');
for (const name of skillSelection2020.assertions) assert.ok(skillSelectionRun2020.passing.some(line => line.endsWith(name)));
for (const file of [...skillSelection2020.source, skillSelection2020.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(skillSelectionRun2020.cwd, file))), file);
for (const id of skillSelection2020.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.skill_session_selection_2020.evidence, skillSelection2020);
  assert.equal(row.skill_session_selection_2020.original_remaining_preserved, row.remaining);
  assert.equal(row.skill_session_selection_2020.whole_clause_pass, false);
}
const cronRefusal2230 = jsonl(join(base, 'reviews/cron-recovery-refusal-2230.jsonl'))[0];
const cronRefusalRun2230 = runs.find(row => row.run_id === cronRefusal2230.run_id);
assert.equal(cronRefusalRun2230.exit_code, 0); assert.deepEqual(cronRefusalRun2230.drift, []);
assert.equal(cronRefusal2230.assertions.length, 1); assert.equal(read(cronRefusal2230.type_diagnostics), '');
for (const name of cronRefusal2230.assertions) assert.ok(cronRefusalRun2230.passing.some(line => line.endsWith(name)));
for (const file of [...cronRefusal2230.source, cronRefusal2230.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(cronRefusalRun2230.cwd, file))), file);
for (const id of cronRefusal2230.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.cron_recovery_refusal_2230.evidence, cronRefusal2230);
  assert.equal(row.cron_recovery_refusal_2230.original_remaining_preserved, row.remaining);
  assert.equal(row.cron_recovery_refusal_2230.whole_clause_pass, false);
}
const cronRecovery2220 = jsonl(join(base, 'reviews/cron-terminal-recovery-2220.jsonl'))[0];
const cronRecoveryRun2220 = runs.find(row => row.run_id === cronRecovery2220.run_id);
assert.equal(cronRecoveryRun2220.exit_code, 0); assert.deepEqual(cronRecoveryRun2220.drift, []);
assert.equal(cronRecovery2220.assertions.length, 1); assert.equal(read(cronRecovery2220.type_diagnostics), '');
for (const name of cronRecovery2220.assertions) assert.ok(cronRecoveryRun2220.passing.some(line => line.endsWith(name)));
for (const file of [...cronRecovery2220.source, cronRecovery2220.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(cronRecoveryRun2220.cwd, file))), file);
for (const id of cronRecovery2220.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.cron_terminal_recovery_2220.evidence, cronRecovery2220);
  assert.equal(row.cron_terminal_recovery_2220.original_remaining_preserved, row.remaining);
  assert.equal(row.cron_terminal_recovery_2220.whole_clause_pass, false);
}
const sopHttp2210 = jsonl(join(base, 'reviews/sop-client-http-2210.jsonl'))[0];
const sopHttpRun2210 = runs.find(row => row.run_id === sopHttp2210.run_id);
assert.equal(sopHttpRun2210.exit_code, 0); assert.deepEqual(sopHttpRun2210.drift, []);
assert.equal(sopHttp2210.assertions.length, 2); assert.equal(read(sopHttp2210.type_diagnostics), '');
for (const name of sopHttp2210.assertions) assert.ok(sopHttpRun2210.passing.some(line => line.endsWith(name)));
for (const file of [...sopHttp2210.source, sopHttp2210.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(sopHttpRun2210.cwd, file))), file);
for (const id of sopHttp2210.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.sop_client_http_2210.evidence, sopHttp2210);
  assert.equal(row.sop_client_http_2210.original_remaining_preserved, row.remaining);
  assert.equal(row.sop_client_http_2210.whole_clause_pass, false);
}
const sopDispatch2200 = jsonl(join(base, 'reviews/sop-dispatch-reuse-2200.jsonl'))[0];
assert.equal(sopDispatch2200.behavioral_tests_rerun, false); assert.equal(sopDispatch2200.new_selected_green_names, 0);
assert.ok(readFileSync(join(cwd, sopDispatch2200.source)).equals(readFileSync(sopDispatch2200.source_copy)));
assert.ok(readFileSync(join(cwd, sopDispatch2200.test)).equals(readFileSync(sopDispatch2200.test_copy)));
assert.ok(readFileSync(sopDispatch2200.original).equals(readFileSync(sopDispatch2200.copy)));
assert.equal(statSync(sopDispatch2200.original).mtime.toISOString(), sopDispatch2200.original_mtime);
assert.equal(read(sopDispatch2200.copy).split('\n')[sopDispatch2200.anchor.line - 1], sopDispatch2200.anchor.text);
for (const id of sopDispatch2200.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.sop_dispatch_reuse_2200.evidence, sopDispatch2200);
  assert.equal(row.sop_dispatch_reuse_2200.original_remaining_preserved, row.remaining);
  assert.equal(row.sop_dispatch_reuse_2200.whole_clause_pass, false);
}
const sopClient2190 = jsonl(join(base, 'reviews/sop-client-boundaries-2190.jsonl'))[0];
const sopClientRun2190 = runs.find(row => row.run_id === sopClient2190.run_id);
assert.equal(sopClientRun2190.exit_code, 0); assert.deepEqual(sopClientRun2190.drift, []);
assert.equal(sopClient2190.assertions.length, 3); assert.equal(read(sopClient2190.type_diagnostics), '');
for (const name of sopClient2190.assertions) assert.ok(sopClientRun2190.passing.some(line => line.endsWith(name)));
for (const file of [...sopClient2190.source, sopClient2190.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(sopClientRun2190.cwd, file))), file);
for (const id of sopClient2190.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.sop_client_boundaries_2190.evidence, sopClient2190);
  assert.equal(row.sop_client_boundaries_2190.original_remaining_preserved, row.remaining);
  assert.equal(row.sop_client_boundaries_2190.whole_clause_pass, false);
}
const sopHost2180 = jsonl(join(base, 'reviews/sop-host-settlement-2180.jsonl'))[0];
const sopHostRun2180 = runs.find(row => row.run_id === sopHost2180.run_id);
assert.equal(sopHostRun2180.exit_code, 0); assert.deepEqual(sopHostRun2180.drift, []);
assert.equal(sopHost2180.assertions.length, 2); assert.equal(read(sopHost2180.type_diagnostics), '');
for (const name of sopHost2180.assertions) assert.ok(sopHostRun2180.passing.some(line => line.endsWith(name)));
for (const file of [...sopHost2180.source, sopHost2180.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(sopHostRun2180.cwd, file))), file);
for (const id of sopHost2180.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.sop_host_settlement_2180.evidence, sopHost2180);
  assert.equal(row.sop_host_settlement_2180.original_remaining_preserved, row.remaining);
  assert.equal(row.sop_host_settlement_2180.whole_clause_pass, false);
}
const sopInline2170 = jsonl(join(base, 'reviews/sop-inline-input-2170.jsonl'))[0];
const sopInlineRun2170 = runs.find(row => row.run_id === sopInline2170.run_id);
assert.equal(sopInlineRun2170.exit_code, 0); assert.deepEqual(sopInlineRun2170.drift, []);
assert.equal(sopInline2170.assertions.length, 1); assert.equal(read(sopInline2170.type_diagnostics), '');
for (const name of sopInline2170.assertions) assert.ok(sopInlineRun2170.passing.some(line => line.endsWith(name)));
for (const file of [...sopInline2170.source, sopInline2170.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(sopInlineRun2170.cwd, file))), file);
for (const id of sopInline2170.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.sop_inline_input_2170.evidence, sopInline2170);
  assert.equal(row.sop_inline_input_2170.original_remaining_preserved, row.remaining);
  assert.equal(row.sop_inline_input_2170.whole_clause_pass, false);
}
const sopNode2160 = jsonl(join(base, 'reviews/sop-node-boundaries-2160.jsonl'))[0];
const sopNodeRun2160 = runs.find(row => row.run_id === sopNode2160.run_id);
assert.equal(sopNodeRun2160.exit_code, 0); assert.deepEqual(sopNodeRun2160.drift, []);
assert.equal(sopNode2160.assertions.length, 3); assert.equal(read(sopNode2160.type_diagnostics), '');
for (const name of sopNode2160.assertions) assert.ok(sopNodeRun2160.passing.some(line => line.endsWith(name)));
for (const file of [...sopNode2160.source, sopNode2160.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(sopNodeRun2160.cwd, file))), file);
for (const id of sopNode2160.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.sop_node_boundaries_2160.evidence, sopNode2160);
  assert.equal(row.sop_node_boundaries_2160.original_remaining_preserved, row.remaining);
  assert.equal(row.sop_node_boundaries_2160.whole_clause_pass, false);
}
const sopExtension2150 = jsonl(join(base, 'reviews/sop-extension-reuse-2150.jsonl'))[0];
assert.equal(sopExtension2150.behavioral_tests_rerun, false); assert.equal(sopExtension2150.selected_evidence.length, 4);
for (const selected of sopExtension2150.selected_evidence) {
  const run = runs.find(row => row.run_id === selected.run_id); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  for (const name of selected.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
  for (const comparison of selected.source_comparisons) assert.ok(readFileSync(join(cwd, comparison.file)).equals(readFileSync(comparison.captured)), comparison.file);
}
for (const anchor of sopExtension2150.source_anchors) assert.equal(read(join(cwd, anchor.file)).split('\n')[anchor.line - 1], anchor.text);
const sopExtensionClause2150 = clauses.find(row => row.subrequirement_id === sopExtension2150.subrequirement_id);
assert.deepEqual(sopExtensionClause2150.sop_extension_reuse_2150, sopExtension2150);
assert.equal(sopExtension2150.original_remaining_preserved, sopExtensionClause2150.remaining);
assert.equal(sopExtension2150.whole_clause_pass, false);
const aoDefault2140 = jsonl(join(base, 'reviews/ao-default-workspace-2140.jsonl'))[0];
const aoDefaultRun2140 = runs.find(row => row.run_id === aoDefault2140.run_id);
assert.equal(aoDefaultRun2140.exit_code, 0); assert.deepEqual(aoDefaultRun2140.drift, []);
assert.equal(aoDefault2140.assertions.length, 1); assert.equal(read(aoDefault2140.type_diagnostics), '');
for (const name of aoDefault2140.assertions) assert.ok(aoDefaultRun2140.passing.some(line => line.endsWith(name)));
for (const file of [...aoDefault2140.source, aoDefault2140.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(aoDefaultRun2140.cwd, file))), file);
for (const id of aoDefault2140.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_default_workspace_2140.evidence, aoDefault2140);
  assert.equal(row.ao_default_workspace_2140.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_default_workspace_2140.whole_clause_pass, false);
}
const aoMigration2120 = jsonl(join(base, 'reviews/ao-migration-owner-2120.jsonl'))[0];
const aoMigrationRun2120 = runs.find(row => row.run_id === aoMigration2120.run_id);
assert.equal(aoMigrationRun2120.exit_code, 0); assert.deepEqual(aoMigrationRun2120.drift, []);
assert.equal(aoMigration2120.assertions.length, 1); assert.equal(read(aoMigration2120.type_diagnostics), '');
for (const name of aoMigration2120.assertions) assert.ok(aoMigrationRun2120.passing.some(line => line.endsWith(name)));
for (const file of [...aoMigration2120.source, aoMigration2120.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(aoMigrationRun2120.cwd, file))), file);
for (const id of aoMigration2120.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_migration_owner_2120.evidence, aoMigration2120);
  assert.equal(row.ao_migration_owner_2120.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_migration_owner_2120.whole_clause_pass, false);
}
const aoSnapshot2110 = jsonl(join(base, 'reviews/ao-snapshot-controls-2110.jsonl'))[0];
const aoSnapshotRun2110 = runs.find(row => row.run_id === aoSnapshot2110.run_id);
assert.equal(aoSnapshotRun2110.exit_code, 0); assert.deepEqual(aoSnapshotRun2110.drift, []);
assert.equal(aoSnapshot2110.assertions.length, 2); assert.equal(read(aoSnapshot2110.type_diagnostics), '');
for (const name of aoSnapshot2110.assertions) assert.ok(aoSnapshotRun2110.passing.some(line => line.endsWith(name)));
for (const file of [...aoSnapshot2110.source, aoSnapshot2110.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(aoSnapshotRun2110.cwd, file))), file);
for (const id of aoSnapshot2110.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_snapshot_controls_2110.evidence, aoSnapshot2110);
  assert.equal(row.ao_snapshot_controls_2110.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_snapshot_controls_2110.whole_clause_pass, false);
}
const cronSchedule2100 = jsonl(join(base, 'reviews/cron-schedule-migration-2100.jsonl'))[0];
const cronScheduleRun2100 = runs.find(row => row.run_id === cronSchedule2100.run_id);
assert.equal(cronScheduleRun2100.exit_code, 0); assert.deepEqual(cronScheduleRun2100.drift, []);
assert.equal(cronSchedule2100.assertions.length, 4); assert.equal(read(cronSchedule2100.type_diagnostics), '');
for (const name of cronSchedule2100.assertions) assert.ok(cronScheduleRun2100.passing.some(line => line.endsWith(name)));
for (const file of [...cronSchedule2100.source, cronSchedule2100.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(cronScheduleRun2100.cwd, file))), file);
for (const id of cronSchedule2100.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.cron_schedule_migration_2100.evidence, cronSchedule2100);
  assert.equal(row.cron_schedule_migration_2100.original_remaining_preserved, row.remaining);
  assert.equal(row.cron_schedule_migration_2100.whole_clause_pass, false);
}
const automationSource2090 = jsonl(join(base, 'reviews/automation-source-2090.jsonl'));
assert.equal(automationSource2090.length, 4);
for (const entry of automationSource2090) {
  assert.equal(entry.behavioral_tests_rerun, false); assert.equal(entry.whole_clause_pass, false);
  for (const anchor of entry.source_anchors) assert.equal(read(join(cwd, anchor.file)).split('\n')[anchor.line - 1], anchor.text);
  const row = clauses.find(row => row.subrequirement_id === entry.subrequirement_id);
  assert.deepEqual(row.automation_source_2090.evidence, entry);
  assert.equal(row.automation_source_2090.original_remaining_preserved, row.remaining);
  assert.equal(row.automation_source_2090.whole_clause_pass, false);
}
const aoFallback2080 = jsonl(join(base, 'reviews/ao-workspace-fallback-2080.jsonl'))[0];
const aoFallbackRun2080 = runs.find(row => row.run_id === aoFallback2080.run_id);
assert.equal(aoFallbackRun2080.exit_code, 0); assert.deepEqual(aoFallbackRun2080.drift, []);
assert.equal(aoFallback2080.assertions.length, 1); assert.equal(read(aoFallback2080.type_diagnostics), '');
for (const name of aoFallback2080.assertions) assert.ok(aoFallbackRun2080.passing.some(line => line.endsWith(name)));
for (const file of [...aoFallback2080.source, aoFallback2080.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(aoFallbackRun2080.cwd, file))), file);
for (const id of aoFallback2080.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_workspace_fallback_2080.evidence, aoFallback2080);
  assert.equal(row.ao_workspace_fallback_2080.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_workspace_fallback_2080.whole_clause_pass, false);
}
const aoBudget2070 = jsonl(join(base, 'reviews/ao-workspace-budget-2070.jsonl'))[0];
const aoBudgetRun2070 = runs.find(row => row.run_id === aoBudget2070.run_id);
assert.equal(aoBudgetRun2070.exit_code, 0); assert.deepEqual(aoBudgetRun2070.drift, []);
assert.equal(aoBudget2070.assertions.length, 1); assert.equal(read(aoBudget2070.type_diagnostics), '');
for (const name of aoBudget2070.assertions) assert.ok(aoBudgetRun2070.passing.some(line => line.endsWith(name)));
for (const file of [...aoBudget2070.source, aoBudget2070.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(aoBudgetRun2070.cwd, file))), file);
for (const id of aoBudget2070.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_workspace_budget_2070.evidence, aoBudget2070);
  assert.equal(row.ao_workspace_budget_2070.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_workspace_budget_2070.whole_clause_pass, false);
}
const aoLegacy2060 = jsonl(join(base, 'reviews/ao-legacy-workspace-2060.jsonl'))[0];
const aoLegacyRun2060 = runs.find(row => row.run_id === aoLegacy2060.run_id);
assert.equal(aoLegacyRun2060.exit_code, 0); assert.deepEqual(aoLegacyRun2060.drift, []);
assert.equal(aoLegacy2060.assertions.length, 1); assert.equal(read(aoLegacy2060.type_diagnostics), '');
for (const name of aoLegacy2060.assertions) assert.ok(aoLegacyRun2060.passing.some(line => line.endsWith(name)));
for (const file of [...aoLegacy2060.source, aoLegacy2060.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(aoLegacyRun2060.cwd, file))), file);
for (const id of aoLegacy2060.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_legacy_workspace_2060.evidence, aoLegacy2060);
  assert.equal(row.ao_legacy_workspace_2060.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_legacy_workspace_2060.whole_clause_pass, false);
}
const cronMigration2050 = jsonl(join(base, 'reviews/cron-session-migration-2050.jsonl'))[0];
const cronMigrationRun2050 = runs.find(row => row.run_id === cronMigration2050.run_id);
assert.equal(cronMigrationRun2050.exit_code, 0); assert.deepEqual(cronMigrationRun2050.drift, []);
assert.equal(cronMigration2050.assertions.length, 2); assert.equal(read(cronMigration2050.type_diagnostics), '');
for (const name of cronMigration2050.assertions) assert.ok(cronMigrationRun2050.passing.some(line => line.endsWith(name)));
for (const file of [...cronMigration2050.source, cronMigration2050.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(cronMigrationRun2050.cwd, file))), file);
for (const id of cronMigration2050.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.cron_session_migration_2050.evidence, cronMigration2050);
  assert.equal(row.cron_session_migration_2050.original_remaining_preserved, row.remaining);
  assert.equal(row.cron_session_migration_2050.whole_clause_pass, false);
}
const skillsImport2030 = jsonl(join(base, 'reviews/skills-import-boundaries-2030.jsonl'))[0];
const skillsImportRun2030 = runs.find(row => row.run_id === skillsImport2030.run_id);
assert.equal(skillsImportRun2030.exit_code, 0); assert.deepEqual(skillsImportRun2030.drift, []);
assert.equal(skillsImport2030.assertions.length, 2); assert.equal(read(skillsImport2030.type_diagnostics), '');
for (const name of skillsImport2030.assertions) assert.ok(skillsImportRun2030.passing.some(line => line.endsWith(name)));
for (const file of [...skillsImport2030.source, skillsImport2030.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(skillsImportRun2030.cwd, file))), file);
for (const id of skillsImport2030.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.skills_import_boundaries_2030.evidence, skillsImport2030);
  assert.equal(row.skills_import_boundaries_2030.original_remaining_preserved, row.remaining);
  assert.equal(row.skills_import_boundaries_2030.whole_clause_pass, false);
}
const planWorkflow1930 = jsonl(join(base, 'reviews/plan-workflow-manifest-1930.jsonl'))[0];
const planWorkflowRun1930 = runs.find(row => row.run_id === planWorkflow1930.run_id);
assert.equal(planWorkflowRun1930.exit_code, 0); assert.deepEqual(planWorkflowRun1930.drift, []);
assert.equal(planWorkflow1930.assertions.length, 2); assert.equal(read(planWorkflow1930.type_diagnostics), '');
for (const name of planWorkflow1930.assertions) assert.ok(planWorkflowRun1930.passing.some(line => line.endsWith(name)));
for (const file of [...planWorkflow1930.source, planWorkflow1930.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(planWorkflowRun1930.cwd, file))), file);
for (const id of planWorkflow1930.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.plan_workflow_manifest_1930.evidence, planWorkflow1930);
  assert.equal(row.plan_workflow_manifest_1930.original_remaining_preserved, row.remaining);
  assert.equal(row.plan_workflow_manifest_1930.whole_clause_pass, false);
}
const planTodo1920 = jsonl(join(base, 'reviews/plan-todo-checkpoint-1920.jsonl'))[0];
const planTodoRun1920 = runs.find(row => row.run_id === planTodo1920.run_id);
assert.equal(planTodoRun1920.exit_code, 0); assert.deepEqual(planTodoRun1920.drift, []);
assert.equal(planTodo1920.assertions.length, 2); assert.equal(read(planTodo1920.type_diagnostics), '');
for (const name of planTodo1920.assertions) assert.ok(planTodoRun1920.passing.some(line => line.endsWith(name)));
for (const file of [...planTodo1920.source, planTodo1920.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(planTodoRun1920.cwd, file))), file);
for (const id of planTodo1920.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.plan_todo_checkpoint_1920.evidence, planTodo1920);
  assert.equal(row.plan_todo_checkpoint_1920.original_remaining_preserved, row.remaining);
  assert.equal(row.plan_todo_checkpoint_1920.whole_clause_pass, false);
}
const taskOutput1900 = jsonl(join(base, 'reviews/task-output-refusal-1900.jsonl'))[0];
const taskOutputRun1900 = runs.find(row => row.run_id === taskOutput1900.run_id);
assert.equal(taskOutputRun1900.exit_code, 0); assert.deepEqual(taskOutputRun1900.drift, []);
assert.equal(taskOutput1900.assertions.length, 1); assert.equal(read(taskOutput1900.type_diagnostics), '');
for (const name of taskOutput1900.assertions) assert.ok(taskOutputRun1900.passing.some(line => line.endsWith(name)));
for (const file of [...taskOutput1900.source, taskOutput1900.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(taskOutputRun1900.cwd, file))), file);
for (const id of taskOutput1900.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.task_output_refusal_1900.evidence, taskOutput1900);
  assert.equal(row.task_output_refusal_1900.original_remaining_preserved, row.remaining);
  assert.equal(row.task_output_refusal_1900.whole_clause_pass, false);
}
const taskPersistence1880 = jsonl(join(base, 'reviews/task-persistence-boundaries-1880.jsonl'))[0];
const taskPersistenceRun1880 = runs.find(row => row.run_id === taskPersistence1880.run_id);
assert.equal(taskPersistenceRun1880.exit_code, 0); assert.deepEqual(taskPersistenceRun1880.drift, []);
assert.equal(taskPersistence1880.assertions.length, 2); assert.equal(read(taskPersistence1880.type_diagnostics), '');
for (const name of taskPersistence1880.assertions) assert.ok(taskPersistenceRun1880.passing.some(line => line.endsWith(name)));
for (const file of [...taskPersistence1880.source, taskPersistence1880.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(taskPersistenceRun1880.cwd, file))), file);
for (const id of taskPersistence1880.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.task_persistence_boundaries_1880.evidence, taskPersistence1880);
  assert.equal(row.task_persistence_boundaries_1880.original_remaining_preserved, row.remaining);
  assert.equal(row.task_persistence_boundaries_1880.whole_clause_pass, false);
}
const taskAdmission1870 = jsonl(join(base, 'reviews/task-admission-refusal-1870.jsonl'))[0];
const taskAdmissionRun1870 = runs.find(row => row.run_id === taskAdmission1870.run_id);
assert.equal(taskAdmissionRun1870.exit_code, 0); assert.deepEqual(taskAdmissionRun1870.drift, []);
assert.equal(taskAdmission1870.assertions.length, 2); assert.equal(read(taskAdmission1870.type_diagnostics), '');
for (const name of taskAdmission1870.assertions) assert.ok(taskAdmissionRun1870.passing.some(line => line.endsWith(name)));
for (const file of [...taskAdmission1870.source, taskAdmission1870.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(taskAdmissionRun1870.cwd, file))), file);
for (const id of taskAdmission1870.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.task_admission_refusal_1870.evidence, taskAdmission1870);
  assert.equal(row.task_admission_refusal_1870.original_remaining_preserved, row.remaining);
  assert.equal(row.task_admission_refusal_1870.whole_clause_pass, false);
}
const taskDispose1860 = jsonl(join(base, 'reviews/task-dispose-flush-1860.jsonl'))[0];
const taskDisposeRun1860 = runs.find(row => row.run_id === taskDispose1860.run_id);
assert.equal(taskDisposeRun1860.exit_code, 0); assert.deepEqual(taskDisposeRun1860.drift, []);
assert.equal(taskDispose1860.assertions.length, 1); assert.equal(read(taskDispose1860.type_diagnostics), '');
for (const name of taskDispose1860.assertions) assert.ok(taskDisposeRun1860.passing.some(line => line.endsWith(name)));
for (const file of [...taskDispose1860.source, taskDispose1860.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(taskDisposeRun1860.cwd, file))), file);
for (const id of taskDispose1860.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.task_dispose_flush_1860.evidence, taskDispose1860);
  assert.equal(row.task_dispose_flush_1860.original_remaining_preserved, row.remaining);
  assert.equal(row.task_dispose_flush_1860.whole_clause_pass, false);
}
const sourceReview1850 = jsonl(join(base, 'reviews/task-goal-plugin-source-1850.jsonl'));
assert.equal(sourceReview1850.length, 5);
for (const entry of sourceReview1850) {
  const row = clauses.find(row => row.subrequirement_id === entry.subrequirement_id);
  assert.deepEqual(row.selected_source_review_1850.evidence, entry);
  assert.equal(row.selected_source_review_1850.original_remaining_preserved, row.remaining);
  assert.equal(entry.behavioral_tests_rerun, false);
  for (const anchor of entry.source_anchors) assert.equal(read(join(cwd, anchor.file)).split('\n')[anchor.line - 1], anchor.text);
}
const pluginAssembly1840 = jsonl(join(base, 'reviews/plugin-assembly-admission-1840.jsonl'))[0];
const pluginAssemblyRun1840 = runs.find(row => row.run_id === pluginAssembly1840.run_id);
assert.equal(pluginAssemblyRun1840.exit_code, 0); assert.deepEqual(pluginAssemblyRun1840.drift, []);
assert.equal(pluginAssembly1840.assertions.length, 2);
assert.equal(read(pluginAssembly1840.type_diagnostics), '');
for (const name of pluginAssembly1840.assertions) assert.ok(pluginAssemblyRun1840.passing.some(line => line.endsWith(name)));
for (const file of [...pluginAssembly1840.source, pluginAssembly1840.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(pluginAssemblyRun1840.cwd, file))), file);
for (const id of pluginAssembly1840.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.plugin_assembly_admission_1840.evidence, pluginAssembly1840);
  assert.equal(row.plugin_assembly_admission_1840.original_remaining_preserved, row.remaining);
}
const taskGoalManifest1830 = jsonl(join(base, 'reviews/task-goal-manifest-1830.jsonl'))[0];
const taskGoalManifestRun1830 = runs.find(row => row.run_id === taskGoalManifest1830.run_id);
assert.equal(taskGoalManifestRun1830.exit_code, 0); assert.deepEqual(taskGoalManifestRun1830.drift, []);
assert.equal(taskGoalManifest1830.assertions.length, 2);
assert.equal(read(taskGoalManifest1830.type_diagnostics), '');
for (const name of taskGoalManifest1830.assertions) assert.ok(taskGoalManifestRun1830.passing.some(line => line.endsWith(name)));
for (const file of [...taskGoalManifest1830.source, taskGoalManifest1830.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(taskGoalManifestRun1830.cwd, file))), file);
for (const id of taskGoalManifest1830.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.task_goal_manifest_1830.evidence, taskGoalManifest1830);
  assert.equal(row.task_goal_manifest_1830.original_remaining_preserved, row.remaining);
}
const consumerReuse1820 = jsonl(join(base, 'reviews/consumer-exact-reuse-1820.jsonl'));
assert.equal(consumerReuse1820.length, 5);
assert.equal(consumerReuse1820.reduce((sum, entry) => sum + entry.selected_evidence.length, 0), 7);
for (const entry of consumerReuse1820) {
  const row = clauses.find(row => row.subrequirement_id === entry.subrequirement_id);
  assert.deepEqual(row.consumer_exact_reuse_1820, entry);
  assert.equal(entry.original_remaining_preserved, row.remaining); assert.equal(entry.behavioral_tests_rerun, false);
  for (const selected of entry.selected_evidence) {
    const local = entries.find(row => row.id === selected.entry_id), run = runs.find(row => row.run_id === selected.run_id);
    assert.equal(run.exit_code, selected.run_exit_code); assert.deepEqual(run.drift, []);
    const cases = path => new Map(ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements
      .filter(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression))
      .map(node => [node.expression.arguments[0]?.text, node.getText()]));
    const current = cases(join(cwd, selected.test)), captured = cases(join(run.cwd, selected.test));
    for (const name of selected.assertions) {
      assert.ok(local.assertions.includes(name)); assert.ok(run.passing.some(line => line.endsWith(name)));
      assert.equal(current.get(name), captured.get(name));
    }
    for (const item of selected.source_comparisons) assert.ok(readFileSync(join(cwd, item.file)).equals(readFileSync(item.captured)), item.file);
  }
}
const taskUnknown1810 = jsonl(join(base, 'reviews/task-unknown-consumer-1810.jsonl'))[0];
const taskUnknownRun1810 = runs.find(row => row.run_id === taskUnknown1810.run_id);
assert.equal(taskUnknownRun1810.exit_code, 0); assert.deepEqual(taskUnknownRun1810.drift, []);
assert.equal(taskUnknown1810.assertions.length, 1);
assert.equal(read(taskUnknown1810.type_diagnostics), '');
for (const name of taskUnknown1810.assertions) assert.ok(taskUnknownRun1810.passing.some(line => line.endsWith(name)));
for (const file of [...taskUnknown1810.source, taskUnknown1810.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(taskUnknownRun1810.cwd, file))), file);
for (const id of taskUnknown1810.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.task_unknown_consumer_1810.evidence, taskUnknown1810);
  assert.equal(row.task_unknown_consumer_1810.original_remaining_preserved, row.remaining);
}
const taskGateway1800 = jsonl(join(base, 'reviews/task-gateway-consumer-1800.jsonl'))[0];
const taskGatewayRun1800 = runs.find(row => row.run_id === taskGateway1800.run_id);
assert.equal(taskGatewayRun1800.exit_code, 0); assert.deepEqual(taskGatewayRun1800.drift, []);
assert.equal(taskGateway1800.assertions.length, 1);
assert.equal(read(taskGateway1800.type_diagnostics), '');
for (const name of taskGateway1800.assertions) assert.ok(taskGatewayRun1800.passing.some(line => line.endsWith(name)));
for (const file of [...taskGateway1800.source, taskGateway1800.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(taskGatewayRun1800.cwd, file))), file);
for (const id of taskGateway1800.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.task_gateway_consumer_1800.evidence, taskGateway1800);
  assert.equal(row.task_gateway_consumer_1800.original_remaining_preserved, row.remaining);
}
const pluginRollback1790 = jsonl(join(base, 'reviews/plugin-composition-rollback-1790.jsonl'))[0];
const pluginRollbackRun1790 = runs.find(row => row.run_id === pluginRollback1790.run_id);
assert.equal(pluginRollbackRun1790.exit_code, 0); assert.deepEqual(pluginRollbackRun1790.drift, []);
assert.equal(pluginRollback1790.assertions.length, 2);
assert.equal(read(pluginRollback1790.type_diagnostics), '');
for (const name of pluginRollback1790.assertions) assert.ok(pluginRollbackRun1790.passing.some(line => line.endsWith(name)));
for (const file of [...pluginRollback1790.source, pluginRollback1790.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(pluginRollbackRun1790.cwd, file))), file);
for (const id of pluginRollback1790.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.plugin_composition_rollback_1790.evidence, pluginRollback1790);
  assert.equal(row.plugin_composition_rollback_1790.original_remaining_preserved, row.remaining);
}
const goalCheckpoint1780 = jsonl(join(base, 'reviews/goal-checkpoint-boundary-1780.jsonl'))[0];
const goalCheckpointRun1780 = runs.find(row => row.run_id === goalCheckpoint1780.run_id);
assert.equal(goalCheckpointRun1780.exit_code, 0); assert.deepEqual(goalCheckpointRun1780.drift, []);
assert.equal(goalCheckpoint1780.assertions.length, 2);
assert.equal(read(goalCheckpoint1780.type_diagnostics), '');
for (const name of goalCheckpoint1780.assertions) assert.ok(goalCheckpointRun1780.passing.some(line => line.endsWith(name)));
for (const file of [...goalCheckpoint1780.source, goalCheckpoint1780.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(goalCheckpointRun1780.cwd, file))), file);
for (const id of goalCheckpoint1780.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.goal_checkpoint_boundary_1780.evidence, goalCheckpoint1780);
  assert.equal(row.goal_checkpoint_boundary_1780.original_remaining_preserved, row.remaining);
}
const discoveryLink1760 = jsonl(join(base, 'reviews/ao-discovery-link-1760.jsonl'));
assert.equal(discoveryLink1760.length, 2);
for (const entry of discoveryLink1760) {
  const run = runs.find(item => item.run_id === entry.run_id);
  assert.equal(run.exit_code, 1); assert.deepEqual(run.drift, []);
  for (const name of entry.assertions) assert.ok((entry.defect_id ? run.failing : run.passing).some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.ao_discovery_link_1760.evidence, discoveryLink1760);
    assert.equal(row.ao_discovery_link_1760.original_remaining_preserved, row.remaining);
  }
}
assert.deepEqual(defects.find(row => row.id === 'W5-AO-21').supplement_1760, discoveryLink1760[1]);
const sopNative1740 = jsonl(join(base, 'reviews/sop-native-resume-1740.jsonl'))[0];
const sopNativeRun1740 = runs.find(item => item.run_id === sopNative1740.run_id);
assert.equal(sopNativeRun1740.exit_code, 0); assert.deepEqual(sopNativeRun1740.drift, []);
for (const name of sopNative1740.assertions) assert.ok(sopNativeRun1740.passing.some(line => line.endsWith(name)));
for (const file of [...sopNative1740.source, sopNative1740.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(sopNativeRun1740.cwd, file))), file);
for (const id of sopNative1740.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.sop_native_resume_1740.evidence, sopNative1740);
  assert.equal(row.sop_native_resume_1740.original_remaining_preserved, row.remaining);
}
const pluginConsumer1730 = jsonl(join(base, 'reviews/plugin-consumer-lease-1730.jsonl'))[0];
const pluginConsumerRun1730 = runs.find(item => item.run_id === pluginConsumer1730.run_id);
assert.equal(pluginConsumerRun1730.exit_code, 0); assert.deepEqual(pluginConsumerRun1730.drift, []);
for (const name of pluginConsumer1730.assertions) assert.ok(pluginConsumerRun1730.passing.some(line => line.endsWith(name)));
for (const file of [...pluginConsumer1730.source, pluginConsumer1730.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(pluginConsumerRun1730.cwd, file))), file);
for (const id of pluginConsumer1730.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.plugin_consumer_lease_1730.evidence, pluginConsumer1730);
  assert.equal(row.plugin_consumer_lease_1730.original_remaining_preserved, row.remaining);
}
const skillsQuery1720 = jsonl(join(base, 'reviews/skills-query-validation-1720.jsonl'));
assert.equal(skillsQuery1720.length, 2);
for (const entry of skillsQuery1720) {
  const run = runs.find(item => item.run_id === entry.run_id);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.ok(row.skills_query_validation_1720.evidence.some(item => item.id === entry.id));
    assert.equal(row.skills_query_validation_1720.original_remaining_preserved, row.remaining);
  }
}
const otherObligationAudit = jsonl(join(base, 'reviews/other-obligations-1580.jsonl'));
const sopReuse1690 = jsonl(join(base, 'reviews/sop-exact-reuse-1690.jsonl'));
assert.equal(sopReuse1690.length, 3);
for (const entry of sopReuse1690) {
  assert.equal(entry.behavioral_tests_rerun, false); assert.equal(entry.whole_clause_pass, false);
  assert.ok(readFileSync(entry.original).equals(readFileSync(entry.copy)));
  assert.equal(statSync(entry.original).mtime.toISOString(), entry.original_mtime);
  const lines = read(entry.copy).split('\n');
  for (const anchor of entry.anchors) assert.equal(lines[anchor.line - 1], anchor.text);
  for (const comparison of entry.comparisons) assert.ok(readFileSync(join(cwd, comparison.file)).equals(readFileSync(comparison.copy)), comparison.file);
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.ok(row.sop_exact_reuse_1690.evidence.some(item => item.id === entry.id));
    assert.equal(row.sop_exact_reuse_1690.original_remaining_preserved, row.remaining);
  }
}
const ownerReuse1700 = jsonl(join(base, 'reviews/owner-exact-reuse-1700.jsonl'));
assert.equal(ownerReuse1700.length, 25);
function selectedTest(path, name) {
  const node = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements.find(node =>
    ts.isExpressionStatement(node) && ts.isCallExpression(node.expression) && node.expression.arguments[0]?.text === name);
  assert.ok(node, name); return node.getText();
}
for (const entry of ownerReuse1700) {
  const row = clauses.find(row => row.subrequirement_id === entry.subrequirement_id);
  assert.deepEqual(row.owner_exact_reuse_1700, entry); assert.equal(entry.original_remaining_preserved, row.remaining);
  assert.equal(entry.whole_clause_pass, false); assert.equal(entry.behavioral_tests_rerun, false);
  for (const selected of entry.selected_evidence) {
    const run = runs.find(item => item.run_id === selected.run_id); assert.ok([0, 1].includes(run.exit_code));
    for (const name of selected.assertions) {
      assert.ok(run.passing.some(line => line.endsWith(name)));
      assert.equal(selectedTest(join(cwd, selected.test), name), selectedTest(join(run.cwd, selected.test), name));
    }
    for (const comparison of selected.source_comparisons) {
      assert.ok(readFileSync(join(cwd, comparison.file)).equals(readFileSync(comparison.captured)), comparison.file);
      if (comparison.installed) assert.ok(readFileSync(comparison.installed).equals(readFileSync(comparison.captured)));
    }
  }
}
const multipleStyleEntry = jsonl(join(base, 'reviews/plugin-multiple-style-drain-1680.jsonl'))[0];
const multipleStyleRun = runs.find(row => row.run_id === multipleStyleEntry.run_id);
assert.equal(multipleStyleEntry.assertions.length, 1); assert.equal(multipleStyleRun.exit_code, 0); assert.deepEqual(multipleStyleRun.drift, []);
for (const name of multipleStyleEntry.assertions) assert.ok(multipleStyleRun.passing.some(line => line.endsWith(name)));
for (const file of [...multipleStyleEntry.source, multipleStyleEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(multipleStyleRun.cwd, file))), file);
for (const id of multipleStyleEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.plugin_multiple_style_drain_1680.evidence, multipleStyleEntry);
  assert.equal(row.plugin_multiple_style_drain_1680.original_remaining_preserved, row.remaining);
}
const skillGatewayEntry = jsonl(join(base, 'reviews/skill-gateway-observation-1670.jsonl'))[0];
const skillGatewayRun = runs.find(row => row.run_id === skillGatewayEntry.run_id);
assert.equal(skillGatewayEntry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(skillGatewayRun.exit_code, 0);
assert.deepEqual(skillGatewayRun.drift, []); assert.equal(skillGatewayEntry.assertions.length, 1);
for (const name of skillGatewayEntry.assertions) assert.ok(skillGatewayRun.passing.some(line => line.endsWith(name)));
for (const file of [...skillGatewayEntry.source, skillGatewayEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(skillGatewayRun.cwd, file))), file);
for (const id of skillGatewayEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.skill_gateway_observation_1670.evidence, skillGatewayEntry);
  assert.equal(row.skill_gateway_observation_1670.original_remaining_preserved, row.remaining);
  assert.equal(row.skill_gateway_observation_1670.whole_clause_pass, false);
}
const coldProcessEntry = jsonl(join(base, 'reviews/session-domain-cold-process-1610.jsonl'))[0];
assert.equal(coldProcessEntry.status, 'AUTHOR_EXECUTED_BOUNDED');
assert.equal(coldProcessEntry.assertions.length, 1);
const coldProcessRun = runs.find(row => row.run_id === coldProcessEntry.run_id);
assert.equal(coldProcessRun.exit_code, 0); assert.deepEqual(coldProcessRun.drift, []);
for (const name of coldProcessEntry.assertions) assert.ok(coldProcessRun.passing.some(line => line.endsWith(name)));
for (const file of [...coldProcessEntry.source, coldProcessEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(coldProcessRun.cwd, file))), file);
for (const id of coldProcessEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.session_domain_cold_process_1610.evidence, coldProcessEntry);
  assert.equal(row.session_domain_cold_process_1610.original_remaining_preserved, row.remaining);
  assert.equal(row.session_domain_cold_process_1610.whole_clause_pass, false);
}
const pluginSkillReuse = jsonl(join(base, 'reviews/plugin-skill-exact-reuse-1600.jsonl'))[0];
assert.equal(pluginSkillReuse.behavioral_tests_rerun, false); assert.equal(pluginSkillReuse.comparisons.length, 9);
assert.equal(pluginSkillReuse.current_whole_dependency_closure_accepted, false);
assert.ok(readFileSync(pluginSkillReuse.original).equals(readFileSync(pluginSkillReuse.copy)));
for (const selected of pluginSkillReuse.comparisons) {
  if (selected.file === 'src/extension/plugins/runtime/PluginRuntime.ts') {
    assert.ok(readFileSync(selected.copy).equals(readFileSync(join(runs.find(row => row.run_id === 'W5-0503-plugin-style-lifecycle-b').cwd, selected.file))));
    assert.ok(readFileSync(join(cwd, selected.file)).equals(readFileSync(join(runs.find(row => row.run_id === 'W5-0503-plugin-style-lifecycle-c').cwd, selected.file))));
    capturedCandidateDrift.push({file: selected.file, disposition: 'HISTORICAL_1600_REUSE_BEFORE_AUTHORIZED_PL02_PL03_REPAIR', repair_run: 'W5-0503-plugin-style-lifecycle-c'});
  } else assert.ok(readFileSync(join(cwd, selected.file)).equals(readFileSync(selected.copy)), selected.file);
}
for (const anchor of pluginSkillReuse.anchors) assert.equal(read(pluginSkillReuse.copy).split('\n')[anchor.line - 1], anchor.text);
assert.equal(otherObligationAudit.length, 138);
assert.equal(new Set(otherObligationAudit.map(row => row.subrequirement_id)).size, 138);
assert.equal(otherObligationAudit.reduce((sum, row) => sum + row.selected_evidence.length, 0), 124);
for (const item of otherObligationAudit) {
  const row = clauses.find(value => value.subrequirement_id === item.subrequirement_id); assert.ok(row);
  assert.equal(item.requirement, row.requirement); assert.equal(item.original_remaining_preserved, row.remaining);
  assert.equal(item.classification_preserved, row.classification); assert.equal(item.whole_clause_pass, false);
  for (const selected of [...item.selected_evidence, ...item.open_counterexamples]) {
    const run = runs.find(value => value.run_id === selected.run_id); assert.ok(run);
    assert.equal(selected.artifact, run.artifact);
    const ledger = jsonl(join(base, selected.ledger)); assert.ok(ledger.some(value => value.id === selected.entry_id));
    if (selected.candidate) assert.equal(selected.candidate, run.candidate);
    for (const name of selected.assertions) assert.ok((selected.defect_id ? run.failing : run.passing).some(line => line.endsWith(name)));
  }
}
assert.equal(obligationAudit.length, 38); assert.equal(new Set(obligationAudit.map(row => row.subrequirement_id)).size, 38);
for (const item of obligationAudit) {
  const row = clauses.find(row => row.subrequirement_id === item.subrequirement_id); assert.ok(row);
  assert.equal(item.requirement, row.requirement); assert.equal(item.original_remaining_preserved, row.remaining);
  assert.equal(item.classification_preserved, row.classification); assert.equal(item.whole_clause_pass, false);
  for (const selected of item.selected_evidence) {
    const run = runs.find(row => row.run_id === selected.run_id); assert.ok(run);
    assert.equal(selected.artifact, run.artifact); assert.equal(selected.candidate, run.candidate);
    for (const name of selected.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
  }
}
assert.equal(closePublicEntry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(closePublicEntry.assertions.length, 2);
const closePublicRun = runs.find(row => row.run_id === closePublicEntry.run_id);
assert.equal(closePublicRun.exit_code, 0); assert.deepEqual(closePublicRun.drift, []);
for (const name of closePublicEntry.assertions) assert.ok(closePublicRun.passing.some(line => line.endsWith(name)));
for (const file of [...closePublicEntry.source, closePublicEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(closePublicRun.cwd, file))), file);
for (const id of closePublicEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_close_public_drain_1430.evidence, closePublicEntry);
  assert.equal(row.ao_close_public_drain_1430.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_close_public_drain_1430.whole_clause_pass, false);
}
assert.equal(terminalPublicEntry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(terminalPublicEntry.assertions.length, 1);
const terminalPublicRun = runs.find(row => row.run_id === terminalPublicEntry.run_id);
assert.equal(terminalPublicRun.exit_code, 0); assert.deepEqual(terminalPublicRun.drift, []);
for (const name of terminalPublicEntry.assertions) assert.ok(terminalPublicRun.passing.some(line => line.endsWith(name)));
for (const file of [...terminalPublicEntry.source, terminalPublicEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(terminalPublicRun.cwd, file))), file);
for (const id of terminalPublicEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_terminal_public_drain_1420.evidence, terminalPublicEntry);
  assert.equal(row.ao_terminal_public_drain_1420.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_terminal_public_drain_1420.whole_clause_pass, false);
}
const rerunPreludeEntries = jsonl(join(base, 'reviews/ao-rerun-prelude-1410.jsonl'));
assert.equal(rerunPreludeEntries.length, 3);
const rerunPreludeGreens = rerunPreludeEntries.filter(entry => !entry.defect_id);
const rerunMissingClaim = rerunPreludeEntries.find(entry => entry.defect_id);
for (const entry of rerunPreludeEntries) {
  const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 1); assert.deepEqual(run.drift, []);
  assert.equal(entry.status, entry.defect_id ? 'OPEN_CONFIRMED' : 'AUTHOR_EXECUTED_BOUNDED');
  for (const name of entry.assertions) assert.ok((entry.defect_id ? run.failing : run.passing).some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  if (entry.defect_id) assert.equal(defects.find(row => row.id === entry.defect_id).status, 'OPEN_CONFIRMED');
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.ao_rerun_prelude_1410.evidence, rerunPreludeEntries);
    assert.equal(row.ao_rerun_prelude_1410.original_remaining_preserved, row.remaining);
    assert.equal(row.ao_rerun_prelude_1410.whole_clause_pass, false);
  }
}
const disabledTickEntry = jsonl(join(base, 'reviews/cron-disabled-tick-1400.jsonl'))[0];
assert.equal(disabledTickEntry.status, 'OPEN_CONFIRMED'); assert.equal(disabledTickEntry.first_red_assertions.length, 1);
const disabledTickRun = runs.find(row => row.run_id === disabledTickEntry.first_red);
assert.equal(disabledTickRun.exit_code, 1); assert.deepEqual(disabledTickRun.drift, []);
for (const name of disabledTickEntry.first_red_assertions) assert.ok(disabledTickRun.failing.some(line => line.endsWith(name)));
for (const file of [...disabledTickEntry.source, disabledTickEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(disabledTickRun.cwd, file))), file);
assert.equal(defects.find(row => row.id === disabledTickEntry.defect_id).status, 'OPEN_CONFIRMED');
for (const id of disabledTickEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.cron_disabled_tick_1400.evidence, disabledTickEntry);
  assert.equal(row.cron_disabled_tick_1400.original_remaining_preserved, row.remaining);
  assert.equal(row.cron_disabled_tick_1400.whole_clause_pass, false);
}
const cronWriteEntries = jsonl(join(base, 'reviews/cron-write-queue-1350.jsonl'));
assert.equal(cronWriteEntries.length, 4);
for (const entry of cronWriteEntries) {
  assert.equal(entry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(entry.assertions.length, 1);
  const run = runs.find(row => row.run_id === entry.run_id);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
  for (const file of entry.source) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  const cases = path => ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements
    .filter(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression))
    .map(node => [node.expression.arguments[0]?.text, node.getText()]);
  const current = new Map(cases(join(cwd, entry.test))), captured = new Map(cases(join(run.cwd, entry.test)));
  for (const name of entry.assertions) assert.equal(current.get(name), captured.get(name));
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.cron_write_queue_1350.evidence, cronWriteEntries);
    assert.equal(row.cron_write_queue_1350.original_remaining_preserved, row.remaining);
    assert.equal(row.cron_write_queue_1350.whole_clause_pass, false);
  }
}
const missingSettlementEntry = jsonl(join(base, 'reviews/ao-apply-missing-settlement-1340.jsonl'))[0];
assert.equal(missingSettlementEntry.status, 'OPEN_CONFIRMED'); assert.equal(missingSettlementEntry.first_red_assertions.length, 1);
const missingSettlementRun = runs.find(row => row.run_id === missingSettlementEntry.first_red);
assert.equal(missingSettlementRun.exit_code, 1); assert.deepEqual(missingSettlementRun.drift, []);
for (const name of missingSettlementEntry.first_red_assertions) assert.ok(missingSettlementRun.failing.some(line => line.endsWith(name)));
for (const file of [...missingSettlementEntry.source, missingSettlementEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(missingSettlementRun.cwd, file))), file);
assert.equal(defects.find(row => row.id === missingSettlementEntry.defect_id).status, 'OPEN_CONFIRMED');
for (const id of missingSettlementEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_apply_missing_settlement_1340.evidence, missingSettlementEntry);
  assert.equal(row.ao_apply_missing_settlement_1340.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_apply_missing_settlement_1340.whole_clause_pass, false);
}
const multipleAbortEntry = jsonl(join(base, 'reviews/ao-multiple-abort-1330.jsonl'))[0];
assert.equal(multipleAbortEntry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(multipleAbortEntry.assertions.length, 1);
const multipleAbortRun = runs.find(row => row.run_id === multipleAbortEntry.run_id);
assert.equal(multipleAbortRun.exit_code, 0); assert.deepEqual(multipleAbortRun.drift, []);
for (const name of multipleAbortEntry.assertions) assert.ok(multipleAbortRun.passing.some(line => line.endsWith(name)));
for (const file of [...multipleAbortEntry.source, multipleAbortEntry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(multipleAbortRun.cwd, file))), file);
for (const id of multipleAbortEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_multiple_abort_1330.evidence, multipleAbortEntry);
  assert.equal(row.ao_multiple_abort_1330.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_multiple_abort_1330.whole_clause_pass, false);
}
assert.equal(settlementEntries.length, 3);
for (const entry of settlementEntries) {
  assert.equal(entry.status, 'AUTHOR_EXECUTED_BOUNDED'); assert.equal(entry.assertions.length, 1);
  const run = runs.find(row => row.run_id === entry.run_id);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
  for (const file of entry.source) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  const cases = path => ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements
    .filter(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression))
    .map(node => [node.expression.arguments[0]?.text, node.getText()]);
  const current = new Map(cases(join(cwd, entry.test))), captured = new Map(cases(join(run.cwd, entry.test)));
  for (const name of entry.assertions) assert.equal(current.get(name), captured.get(name));
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.ao_apply_settlement_1320.evidence, settlementEntries);
    assert.equal(row.ao_apply_settlement_1320.original_remaining_preserved, row.remaining);
    assert.equal(row.ao_apply_settlement_1320.whole_clause_pass, false);
  }
}
assert.equal(claimEntries.length, 2);
for (const entry of claimEntries) {
  const run = runs.find(row => row.run_id === entry.run_id);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
  for (const file of [...entry.source, entry.test]) assert.ok(matchesCaptured(file, join(run.cwd, file)), file);
  if (entry.defect_id) {
    assert.equal(entry.status, 'FIXED_PENDING_REVIEW');
    assert.equal(defects.find(row => row.id === entry.defect_id).status, entry.status);
    const red = runs.find(row => row.run_id === entry.first_red); assert.equal(red.exit_code, 1);
    for (const name of entry.first_red_assertions) assert.ok(red.failing.some(line => line.endsWith(name)));
  }
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.ao_apply_claim_1240.evidence, claimEntries);
    assert.equal(row.ao_apply_claim_1240.original_remaining_preserved, row.remaining);
    assert.equal(row.ao_apply_claim_1240.whole_clause_pass, false);
  }
}
for (const [reviewId, expectedCount] of [['W5-1250-replacement422-a', 10], ['W5-1310-history435-a', 32]]) {
const replacement = runs.find(row => row.run_id === reviewId);
assert.equal(replacement.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
assert.equal(replacement.exit_code, 0); assert.equal(replacement.passing.length, expectedCount); assert.deepEqual(replacement.drift, []);
assert.equal(replacement.whole_clause_pass, false); assert.equal(replacement.current_whole_dependency_closure_accepted, false);
for (const item of replacement.preserved) {
  assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
  assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
}
const replacementCandidate = json(replacement.candidate);
for (const file of replacementCandidate.files) assert.ok(readFileSync(join(replacementCandidate.source, file)).equals(readFileSync(join(replacement.cwd, file))), file);
for (const anchor of replacement.review_anchors) assert.equal(read(replacement.artifact).split('\n')[anchor.line - 1], anchor.text);
reviewed.add(replacement.review_report);
}
assert.equal(lockedReadEntry.assertions.length, 1); assert.equal(lockedReadEntry.status, 'AUTHOR_EXECUTED_BOUNDED');
const lockedReadRun = runs.find(row => row.run_id === lockedReadEntry.run_id);
assert.equal(lockedReadRun.exit_code, 0); assert.deepEqual(lockedReadRun.drift, []);
for (const name of lockedReadEntry.assertions) assert.ok(lockedReadRun.passing.some(line => line.endsWith(name)));
for (const file of [...lockedReadEntry.source, lockedReadEntry.test]) assert.ok(matchesCaptured(file, join(lockedReadRun.cwd, file)), file);
for (const id of lockedReadEntry.clauses) {
  const row = clauses.find(row => row.subrequirement_id === id);
  assert.deepEqual(row.ao_apply_locked_read_1230.evidence, lockedReadEntry);
  assert.equal(row.ao_apply_locked_read_1230.original_remaining_preserved, row.remaining);
  assert.equal(row.ao_apply_locked_read_1230.whole_clause_pass, false);
}
for (const [entry, id, count] of [[stopFailureEntry, 'R30-cron-stop-failure-d-independent', 3], [abortDrainEntry, 'R31-ao-abort-drain-b-independent', 1]]) {
  const received = entry.independent_review_received_1640;
  assert.equal(received.independent_id, id); assert.equal(received.disposition, 'INDEPENDENTLY_VERIFIED_BOUNDED');
  const report = json(join(cwd, received.report)), review = report.independent_run;
  assert.equal(report.blocking_findings.length, 0); assert.equal(review.id, id);
  assert.equal(review.exit_code, 0); assert.equal(review.counts.pass, count); assert.deepEqual(review.captured_drift, []);
  for (const file of review.candidate_files) assert.ok(readFileSync(join(review.source_candidate, file)).equals(readFileSync(join(review.cwd, file))), file);
  assert.deepEqual(defects.find(row => row.id === entry.defect_id).independent_review_received_1640, received);
}
const historicalCases = jsonl(join(base, 'reviews/historical-cases-1660.jsonl'));
const pluginReview1750 = pluginStyleEntries[0].independent_review_received_1750;
assert.equal(pluginReview1750.disposition, 'INDEPENDENTLY_VERIFIED_BOUNDED');
const pluginReviewReport1750 = json(join(cwd, pluginReview1750.report));
assert.deepEqual(pluginReviewReport1750.blocking_findings, []);
assert.deepEqual(pluginReviewReport1750.independent_runs.map(run => run.id), pluginReview1750.independent_ids);
for (const [index, run] of pluginReviewReport1750.independent_runs.entries()) {
  assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, index ? 1 : 3); assert.deepEqual(run.captured_drift, []);
  for (const file of run.candidate_files) assert.ok(readFileSync(join(run.source_candidate, file)).equals(readFileSync(join(run.cwd, file))), file);
}
for (const entry of [...pluginStyleEntries, multipleStyleEntry]) assert.deepEqual(entry.independent_review_received_1750, pluginReview1750);
for (const id of ['W5-PL-02', 'W5-PL-03']) assert.deepEqual(defects.find(row => row.id === id).independent_review_received_1750, pluginReview1750);
assert.equal(historicalCases.length, 3);
assert.equal(historicalCases.reduce((sum, entry) => sum + entry.assertions.length, 0), 9);
for (const entry of historicalCases) {
  assert.equal(entry.behavioral_tests_rerun, false); assert.equal(entry.original_run_exit_code, 1);
  assert.ok(readFileSync(entry.original).equals(readFileSync(entry.copy)));
  for (const anchor of entry.anchors) assert.equal(read(entry.copy).split('\n')[anchor.line - 1], anchor.text);
  for (const item of entry.comparisons) assert.ok(readFileSync(join(cwd, item.file)).equals(readFileSync(item.copy)), item.file);
  if (entry.selected_methods) {
    const item = entry.selected_methods;
    const methods = path => {
      const owner = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements
        .find(node => ts.isClassDeclaration(node) && node.name?.text === 'WorkflowRun');
      return item.names.map(name => ({ name, text: owner.members.find(node => node.name?.getText() === name).getText() }));
    };
    assert.deepEqual(methods(join(cwd, item.file)), item.methods); assert.deepEqual(methods(item.captured), item.methods);
  }
  for (const id of entry.clauses) {
    const row = clauses.find(row => row.subrequirement_id === id);
    assert.deepEqual(row.historical_cases_1660.evidence, historicalCases.filter(item => item.clauses.includes(id)));
    assert.equal(row.historical_cases_1660.original_remaining_preserved, row.remaining);
  }
}
const domainReuse = jsonl(join(base, 'reviews/domain-exact-reuse-1650.jsonl'));
assert.equal(domainReuse.length, 24);
assert.equal(domainReuse.reduce((sum, entry) => sum + entry.selected_evidence.length, 0), 50);
for (const entry of domainReuse) {
  const row = clauses.find(row => row.subrequirement_id === entry.subrequirement_id);
  assert.deepEqual(row.domain_exact_reuse_1650, entry);
  assert.equal(entry.original_remaining_preserved, row.remaining); assert.equal(entry.whole_clause_pass, false);
  for (const anchor of entry.source_anchors) assert.equal(read(join(cwd, anchor.file)).split('\n')[anchor.line - 1], anchor.text);
  for (const selected of entry.selected_evidence) {
    const local = entries.find(row => row.id === selected.entry_id), run = runs.find(row => row.run_id === selected.run_id);
    assert.equal(run.exit_code, selected.run_exit_code); assert.deepEqual(run.drift, []);
    assert.equal(local.run_id, run.run_id);
    const cases = path => new Map(ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements
      .filter(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression))
      .map(node => [node.expression.arguments[0]?.text, node.getText()]));
    const current = cases(join(cwd, local.test)), captured = cases(join(run.cwd, local.test));
    for (const name of selected.assertions) {
      assert.ok(local.assertions.includes(name)); assert.ok(run.passing.some(line => line.endsWith(name)));
      assert.equal(current.get(name), captured.get(name));
    }
    for (const item of selected.source_comparisons) assert.ok(readFileSync(join(cwd, item.file)).equals(readFileSync(item.captured)), item.file);
  }
}
const boundaryReviews = jsonl(join(base, 'reviews/w6-boundaries-1620.jsonl'));
assert.equal(boundaryReviews.length, 2);
for (const entry of boundaryReviews) {
  const run = runs.find(row => row.run_id === entry.run_id);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.equal(run.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
  assert.deepEqual(run.comparisons.filter(item => !item.current_equal).map(item => item.file), entry.current_drift);
  assert.ok(existsSync(join(base, entry.report)));
  const candidate = json(run.candidate);
  for (const file of candidate.files) assert.ok(readFileSync(join(candidate.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const execution of run.executions) { assert.equal(execution.exit_code, 0); assert.ok(existsSync(execution.artifact)); }
  assert.equal(run.executions[0].passing.length, entry.request.endsWith('469') ? 15 : 17);
  for (const item of run.preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
  }
  reviewed.add(entry.report);
}
const frozenReviews1710 = jsonl(join(base, 'reviews/w6-frozen-1710.jsonl'));
assert.equal(frozenReviews1710.length, 2);
for (const entry of frozenReviews1710) {
  const run = runs.find(row => row.run_id === entry.run_id), candidate = json(run.candidate);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.equal(run.independent_disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
  assert.deepEqual(run.executions.map(item => item.passing.length), entry.counts);
  assert.deepEqual(run.comparisons.filter(item => !item.current_equal).map(item => item.file), entry.current_drift);
  for (const file of candidate.files) assert.ok(readFileSync(join(candidate.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const execution of run.executions) assert.equal(execution.exit_code, 0);
  for (const preserved of run.preserved) {
    assert.ok(readFileSync(preserved.original).equals(readFileSync(preserved.copy)));
    assert.equal(statSync(preserved.original).mtime.toISOString(), preserved.original_mtime);
  }
  assert.ok(existsSync(join(base, entry.report))); reviewed.add(entry.report);
}
for (const group of ['528', '537', '541', '538']) {
  const entry = jsonl(join(base, 'reviews/w6-frozen-' + group + '-2130.jsonl'))[0];
  const run = runs.find(row => row.run_id === entry.run_id), candidate = json(run.candidate);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.equal(run.independent_disposition, entry.disposition);
  assert.equal(run.comparisons.length, entry.captured_current_equal_files);
  assert.deepEqual(run.comparisons.filter(item => !item.current_equal).map(item => item.file), entry.current_drift);
  const counts = run.executions.map(execution => {
    assert.equal(execution.exit_code, 0);
    if (execution.passing.length) return execution.passing.length;
    const match = read(execution.artifact).match(/Tests\s+(\d+) passed \((\d+)\)/);
    assert.ok(match); assert.equal(match[1], match[2]); return Number(match[1]);
  });
  assert.deepEqual(counts, entry.counts);
  for (const relation of entry.source_relations) assert.ok(readFileSync(join(run.source, relation.file)).equals(readFileSync(relation.original_candidate)), relation.file);
  for (const file of candidate.files) assert.ok(readFileSync(join(candidate.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const preserved of run.preserved) {
    assert.ok(readFileSync(preserved.original).equals(readFileSync(preserved.copy)));
    assert.equal(statSync(preserved.original).mtime.toISOString(), preserved.original_mtime);
  }
  assert.ok(existsSync(join(base, entry.report))); reviewed.add(entry.report);
}
for (const [group, count, assertionCount] of [['513', 6, 16], ['514', 7, 24], ['515', 4, undefined]]) {
  const entry = jsonl(join(base, 'reviews/w6-frozen-' + group + '-2040.jsonl'))[0];
  const run = runs.find(row => row.run_id === entry.run_id), candidate = json(run.candidate);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.equal(run.independent_disposition, entry.disposition);
  assert.deepEqual(run.executions.map(item => item.passing.length), [count]);
  assert.equal(run.comparisons.length, entry.captured_current_equal_files);
  assert.deepEqual(run.comparisons.filter(item => !item.current_equal).map(item => item.file), entry.current_drift);
  for (const file of candidate.files) assert.ok(readFileSync(join(candidate.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const execution of run.executions) assert.equal(execution.exit_code, 0);
  for (const preserved of run.preserved) {
    assert.ok(readFileSync(preserved.original).equals(readFileSync(preserved.copy)));
    assert.equal(statSync(preserved.original).mtime.toISOString(), preserved.original_mtime);
  }
  if (assertionCount) assert.ok(read(run.executions[0].artifact).includes('"preservedAssertionExpressions":' + assertionCount));
  assert.ok(existsSync(join(base, entry.report))); reviewed.add(entry.report);
}
const frozen511 = jsonl(join(base, 'reviews/w6-frozen-511-1910.jsonl'))[0];
const frozen511Run = runs.find(row => row.run_id === frozen511.run_id), frozen511Candidate = json(frozen511Run.candidate);
assert.equal(frozen511Run.exit_code, 0); assert.deepEqual(frozen511Run.drift, []);
assert.equal(frozen511Run.independent_disposition, frozen511.disposition);
assert.deepEqual(frozen511Run.executions.map(item => item.passing.length), frozen511.counts);
assert.equal(frozen511Run.comparisons.length, frozen511.captured_current_equal_files);
assert.deepEqual(frozen511Run.comparisons.filter(item => !item.current_equal).map(item => item.file), frozen511.current_drift);
for (const file of frozen511Candidate.files) assert.ok(readFileSync(join(frozen511Candidate.source, file)).equals(readFileSync(join(frozen511Run.cwd, file))), file);
for (const execution of frozen511Run.executions) assert.equal(execution.exit_code, 0);
for (const preserved of frozen511Run.preserved) {
  assert.ok(readFileSync(preserved.original).equals(readFileSync(preserved.copy)));
  assert.equal(statSync(preserved.original).mtime.toISOString(), preserved.original_mtime);
}
assert.match(read(frozen511Run.executions[1].artifact), /"preservedAssertionExpressions":7/);
assert.ok(existsSync(join(base, frozen511.report))); reviewed.add(frozen511.report);
const frozen504 = jsonl(join(base, 'reviews/w6-frozen-504-1890.jsonl'))[0];
const frozen504Run = runs.find(row => row.run_id === frozen504.run_id), frozen504Candidate = json(frozen504Run.candidate);
assert.equal(frozen504Run.exit_code, 0); assert.deepEqual(frozen504Run.drift, []);
assert.equal(frozen504Run.independent_disposition, frozen504.disposition);
assert.deepEqual(frozen504Run.executions.map(item => item.passing.length), frozen504.counts);
assert.equal(frozen504Run.comparisons.length, frozen504.captured_current_equal_files);
assert.deepEqual(frozen504Run.comparisons.filter(item => !item.current_equal).map(item => item.file), frozen504.current_drift);
assert.ok(readFileSync(frozen504.w4_resume.delivered).equals(readFileSync(frozen504.w4_resume.frozen)));
for (const file of frozen504Candidate.files) assert.ok(readFileSync(join(frozen504Candidate.source, file)).equals(readFileSync(join(frozen504Run.cwd, file))), file);
for (const execution of frozen504Run.executions) assert.equal(execution.exit_code, 0);
for (const preserved of frozen504Run.preserved) {
  assert.ok(readFileSync(preserved.original).equals(readFileSync(preserved.copy)));
  assert.equal(statSync(preserved.original).mtime.toISOString(), preserved.original_mtime);
}
assert.ok(existsSync(join(base, frozen504.report))); reviewed.add(frozen504.report);
const frozen494 = jsonl(join(base, 'reviews/w6-frozen-494-1770.jsonl'));
assert.equal(frozen494.length, 1);
for (const entry of frozen494) {
  const run = runs.find(row => row.run_id === entry.run_id), candidate = json(run.candidate);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.equal(run.independent_disposition, entry.disposition);
  assert.deepEqual(run.executions.map(item => item.passing.length), entry.tap_counts);
  assert.deepEqual(entry.counts, [3, 2, 8, 5, 11]);
  const vitest = read(run.executions[entry.vitest_execution_index].artifact);
  assert.match(vitest, /Test Files\s+1 passed \(1\)/);
  assert.match(vitest, /Tests\s+5 passed \(5\)/);
  assert.equal(run.comparisons.length, entry.captured_current_equal_files);
  assert.deepEqual(run.comparisons.filter(item => !item.current_equal).map(item => item.file), entry.current_drift);
  for (const file of candidate.files) assert.ok(readFileSync(join(candidate.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const execution of run.executions) assert.equal(execution.exit_code, 0);
  for (const preserved of run.preserved) {
    assert.ok(readFileSync(preserved.original).equals(readFileSync(preserved.copy)));
    assert.equal(statSync(preserved.original).mtime.toISOString(), preserved.original_mtime);
  }
  assert.ok(existsSync(join(base, entry.report))); reviewed.add(entry.report);
}
writeFileSync(join(root, 'changed-file-diagnostics.log'), ts.formatDiagnosticsWithColorAndContext(diagnostics,
  { getCurrentDirectory: () => cwd, getCanonicalFileName: file => file, getNewLine: () => '\n' }));
const receipt = { run_id: 'W5-0533-continuation-validation-' + (process.argv[2] ?? 'a'), author: 'W5',
  started_at: startedAt, finished_at: new Date().toISOString(), cwd, command: [process.execPath, ...process.argv.slice(1)],
  exit_code: diagnostics.length ? 1 : 0, artifact: join(root, 'receipt.json'), classification: 'SCOPED_EVIDENCE_AND_CHANGED_FILE_TYPE_VALIDATION',
  result: { named_assertions: entries.length, query_counterexamples: queryCounterexamples.length,
    open_query_defects: [...new Set(queryCounterexamples.filter(entry => !entry.repair_evidence).map(entry => entry.defect_id))], repaired_query_defects: [...new Set(queryCounterexamples.filter(entry => entry.repair_evidence).map(entry => entry.defect_id))], repaired_defects: repairedIds, source_candidate: latest.candidate,
    clause_rows: clauses.length, reused_clause_rows: reused.length, inventory_boundary_rows: inventories.length,
    independent_w6_groups: reviewed.size, original_reds_preserved: true,
    independent_query_findings_received: independentQueryReviews.size, independent_receipts_received: ['W4-C28', 'W4-C29', 'W4-C30', 'W4-C31'],
    cron_acquisition_assertions: acquisitionEntry.assertions.length, scheduler_tick_assertions: tickEntry.assertions.length,
    cron_manager_stop_assertions: managerStopEntry.assertions.length,
    cron_scheduler_start_assertions: cronStartEntry.assertions.length,
    cron_runtime_start_assertions: runtimeStartEntry.assertions.length,
    cron_scheduler_tick_assertions: cronTickEntry.assertions.length,
    cron_runtime_admission_assertions: directEntry.assertions.length,
    cron_recalculation_assertions: recalcEntry.assertions.length,
    cron_mutation_drain_assertions: mutationEntry.assertions.length,
    total_selected_green_names: entries.length + acquisitionEntry.assertions.length + tickEntry.assertions.length + managerStopEntry.assertions.length + cronStartEntry.assertions.length + runtimeStartEntry.assertions.length + cronTickEntry.assertions.length + directEntry.assertions.length + recalcEntry.assertions.length + mutationEntry.assertions.length + activeControlEntry.assertions.length + timeoutEntry.assertions.length + mutationObservationEntries.reduce((sum, entry) => sum + entry.assertions.length, 0) + applyPreludeEntry.assertions.length + lockedReadEntry.assertions.length + stopFailureEntry.assertions.length + abortDrainEntry.assertions.length + claimEntries.reduce((sum, entry) => sum + entry.assertions.length, 0) + settlementEntries.length + multipleAbortEntry.assertions.length + cronWriteEntries.length + rerunPreludeGreens.length + terminalPublicEntry.assertions.length + closePublicEntry.assertions.length + discoveryTerminalEntries.length + managerHistoryEntry.assertions.length + nativeSignalGreen.assertions.length + signalRefusalGreen.assertions.length + workspacePersistenceGreen.assertions.length + sharedSinkEntry.assertions.length + discoveryWorkspaceGreen.assertions.length + skillMigrationEntries.length + taskSnapshotEntries.length + planTodoReceiptEntry.assertions.length + planTodoOrderGreen.assertions.length + coldProcessEntry.assertions.length + pluginStyleEntries.length + skillGatewayEntry.assertions.length + multipleStyleEntry.assertions.length + skillsQuery1720.length + pluginConsumer1730.assertions.length + sopNative1740.assertions.length + 1 + goalCheckpoint1780.assertions.length + pluginRollback1790.assertions.length + taskGateway1800.assertions.length + taskUnknown1810.assertions.length + taskGoalManifest1830.assertions.length + pluginAssembly1840.assertions.length + taskDispose1860.assertions.length + taskAdmission1870.assertions.length + taskPersistence1880.assertions.length + taskOutput1900.assertions.length + planTodo1920.assertions.length + planWorkflow1930.assertions.length + workflowObserver1940.assertions.length + domainSink1970.assertions.length + pluginSkill1980.assertions.length + skillFilter1990.assertions.length + skillSelection2020.assertions.length + skillsImport2030.assertions.length + cronMigration2050.assertions.length + aoLegacy2060.assertions.length + aoBudget2070.assertions.length + aoFallback2080.assertions.length + cronSchedule2100.assertions.length + aoSnapshot2110.assertions.length + aoMigration2120.assertions.length + aoDefault2140.assertions.length + sopNode2160.assertions.length + sopInline2170.assertions.length + sopHost2180.assertions.length + sopClient2190.assertions.length + sopHttp2210.assertions.length + cronRecovery2220.assertions.length + cronRefusal2230.assertions.length,
    ao_apply_locked_read_assertions: lockedReadEntry.assertions.length,
    ao_apply_prelude_assertions: applyPreludeEntry.assertions.length,
    cron_mutation_observation_assertions: mutationObservationEntries.length,
    cron_timeout_consumer_assertions: timeoutEntry.assertions.length,
    cron_active_control_assertions: activeControlEntry.assertions.length,
    valid_new_batch_first_red_assertions: queryCounterexamples.length + acquisitionEntry.first_red_assertions.length + tickEntry.first_red_assertions.length + managerStopEntry.first_red_assertions.length + cronStartEntry.first_red_assertions.length + runtimeStartEntry.first_red_assertions.length + cronTickEntry.first_red_assertions.length + directEntry.first_red_assertions.length + recalcEntry.first_red_assertions.length + mutationEntry.first_red_assertions.length + stopFailureEntry.first_red_assertions.length + abortDrainEntry.first_red_assertions.length + 1 + missingSettlementEntry.first_red_assertions.length + disabledTickEntry.first_red_assertions.length + rerunMissingClaim.first_red_assertions.length + discoveryMissingEntry.first_red_assertions.length + nativeSignalRed.first_red_assertions.length + signalRefusalRed.first_red_assertions.length + workspacePersistenceRed.first_red_assertions.length + discoveryWorkspaceRed.first_red_assertions.length + planTodoOrderRed.first_red_assertions.length + workflowDisposeEntry.first_red_assertions.length + pluginStyleEntries.length + 1,
    open_local_findings: [missingSettlementEntry.defect_id, disabledTickEntry.defect_id, rerunMissingClaim.defect_id, discoveryMissingEntry.defect_id, nativeSignalRed.defect_id, signalRefusalRed.defect_id, workspacePersistenceRed.defect_id, planTodoOrderRed.defect_id, workflowDisposeEntry.defect_id], repaired_local_findings_pending_review: [stopFailureEntry.defect_id, abortDrainEntry.defect_id, 'W5-AO-15', ...pluginStyleEntries.map(entry => entry.defect_id)], cron_stop_failure_counterexamples: stopFailureEntry.first_red_assertions.length,
    new_repair_selected_green_names: stopFailureEntry.assertions.length + abortDrainEntry.assertions.length + claimEntries.reduce((sum, entry) => sum + entry.assertions.length, 0),
    ao_missing_claim_first_red_assertions: 1,
    ao_abort_drain_counterexamples: abortDrainEntry.first_red_assertions.length,
    acquisition_defect: acquisitionEntry.defect_id, scheduler_tick_defect: tickEntry.defect_id,
    acquisition_independent_review_received: 'W4-C32',
    manager_stop_defect: managerStopEntry.defect_id,
    scheduler_tick_independent_review_received: 'W4-C33',
    manager_stop_independent_review_received: 'W4-C34',
    cron_scheduler_start_defect: cronStartEntry.defect_id,
    cron_scheduler_start_independent_review_received: 'W4-C35',
    cron_runtime_start_defect: runtimeStartEntry.defect_id,
    cron_scheduler_tick_defect: cronTickEntry.defect_id,
    cron_runtime_admission_defect: directEntry.defect_id,
    cron_recalculation_defect: recalcEntry.defect_id,
    cron_mutation_drain_defect: mutationEntry.defect_id,
    artifact_independent_reviews_received: ['R25-cron-runtime-start-d-independent', 'R26-cron-scheduler-tick-d-independent', 'R27-cron-runtime-admission-b-independent', 'R28-cron-recalculation-c-independent', 'R29-cron-mutation-drain-d-independent'],
    changed_file_diagnostics: diagnostics.length, dependency_diagnostic_count: allDiagnostics.length - diagnostics.length,
    captured_candidate_drift: [...new Map(capturedCandidateDrift.map(item => [item.run_id + ':' + item.file, item])).values()],
    current_whole_dependency_closure_accepted: false,
    repository_typecheck_pass: false, whole_clause_acceptance: false, goal_complete: false } };
writeFileSync(receipt.artifact, JSON.stringify(receipt, null, 2) + '\n');
runs.push(receipt); writeFileSync(join(base, 'runs.jsonl'), runs.map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt)); process.exitCode = receipt.exit_code;
