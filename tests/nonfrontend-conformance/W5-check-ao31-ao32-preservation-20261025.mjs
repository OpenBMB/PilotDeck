import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const workspace = process.cwd(), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const root = join(artifacts, 'authorized-ao31-ao32-20261025');
for (const file of ['src/always-on/runtime/DiscoveryScheduler.ts','src/always-on/storage/DiscoveryStateStore.ts']) {
  assert.ok(readFileSync(join(workspace,file)).equals(readFileSync(join(root,'fixed',file))));
  for(const red of ['r3300-ao-scheduler-service-overlap-20261025-b','r3300-ao-scheduler-stale-gate-20261025-a'])
    assert.ok(readFileSync(join(root,'red',file)).equals(readFileSync(join(artifacts,red,file))));
}
for(const [red,test] of [
 ['r3300-ao-scheduler-service-overlap-20261025-b','W5-ao-scheduler-service-overlap-20261025.spec.ts'],
 ['r3300-ao-scheduler-stale-gate-20261025-a','W5-ao-scheduler-stale-gate-20261025.spec.ts']])
  assert.ok(readFileSync(join(workspace,'tests/nonfrontend-conformance',test)).equals(readFileSync(join(artifacts,red,'tests/nonfrontend-conformance',test))));
console.log('Current two production files equal fixed;pre-edit files equal both original red candidates;original red test fixtures unchanged.');

