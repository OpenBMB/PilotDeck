import assert from 'node:assert/strict';
import { readFileSync, statSync, existsSync } from './W5-archive-inputs-20261026.mjs';
import { execFileSync, spawnSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const test = 'tests/nonfrontend-conformance/W5-dialog-cancel-emitter-drain-2530.spec.mjs';
const before = readFileSync(test), mtime = statSync(test).mtime.toISOString();
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1710-frozen626-a';
const artifact = root + '/original-w5-2600.log'; assert.ok(!existsSync(artifact));
const args = ['--import', 'tsx', '--import', './tests/nonfrontend-conformance/W5-dialog-repair-loader-2600.mjs',
  '--test', '--test-concurrency=1', '--test-timeout=10000', test];
const started_at = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout: 15000 });
assert.ok(readFileSync(test).equals(before)); assert.equal(statSync(test).mtime.toISOString(), mtime);
const log = (result.stdout ?? '') + (result.stderr ?? '');
const receipt = { run_id: 'W5-2600-original-dialog-repair', command: [process.execPath, ...args], cwd, started_at,
  finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal, artifact,
  original_test: test, original_test_bytes_mtime_preserved: true, resolver: 'Only original frozen617 dialog module URLs redirected to W5 frozen626 copy',
  passing: log.split('\n').filter(line => /^ok /.test(line)), whole_clause_pass: false };
let patch = '*** Begin Patch\n';
for (const [file, content] of [[artifact, log], [root + '/original-w5-2600.json', JSON.stringify(receipt, null, 2)]]) {
  patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' }));
console.log(JSON.stringify(receipt)); process.exitCode = result.status ?? 1;
