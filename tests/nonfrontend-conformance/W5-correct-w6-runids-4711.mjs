import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const p = 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl';
const rows = readFileSync(p, 'utf8').trimEnd().split('\n').map(JSON.parse);
for (const row of rows) if (row.run_id?.startsWith('W5-W5-W6-')) row.run_id = row.run_id.replace('W5-W5-W6-', 'W6-');
assert.equal(rows.filter(row => row.run_id?.startsWith('W6-') && row.review_report?.startsWith('reviews/w6-')).length, 3);
writeFileSync(p, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
console.log(JSON.stringify({ corrected: 3 }));
