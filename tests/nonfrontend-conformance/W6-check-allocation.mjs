import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => JSON.parse(readFileSync(`docs/plan/nonfrontend-conformance/${name}`, 'utf8'));
const allocation = read('review-allocation.json');
const scope = read('W6/scope.json');
const w7 = read('W7/scope.json');
const checkpoint = read('W6/checkpoint.json');
const coverage = readFileSync('docs/plan/nonfrontend-conformance/W6/coverage.jsonl', 'utf8')
  .trim().split('\n').map(JSON.parse);
const transferred = new Set(w7.files.map(file => file.path));
const assigned = new Map(allocation.files.map(file => [file.path, file.review_wave]));
assert.equal(allocation.version, 2);
assert.equal(scope.files.length, 1191);
assert.equal(transferred.size, 335);
assert.equal(checkpoint.effective_files, 856);
assert.equal(checkpoint.transferred_files, 335);
for (const file of coverage) {
  assert.equal(file.effective_review_wave, assigned.get(file.path));
  assert.equal(file.review_status === 'TRANSFERRED_TO_W7', transferred.has(file.path));
}
assert.equal(Object.values(checkpoint.effective_coverage).reduce((a, b) => a + b, 0), 856);
assert.equal(checkpoint.effective_coverage.TRANSFERRED_TO_W7, undefined);
console.log(JSON.stringify({ original: 1191, effective: 856, transferred: 335,
  result: 'ALLOCATION_VALID_NOT_ACCEPTANCE' }, null, 2));
