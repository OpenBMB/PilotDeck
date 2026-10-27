import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const group = process.argv[2] ?? 'signal'; assert.ok(['signal', 'cron-recovery', 'task-native', 'task-descendant'].includes(group));
const suffix = process.argv[3] ?? 'a'; assert.match(suffix, /^[a-z0-9-]+$/);
const providerSnapshot = process.argv[4]; assert.ok(providerSnapshot === undefined || (group === 'task-descendant' && ['66', '67'].includes(providerSnapshot)));
const runId = group === 'signal' ? 'W5-2450-native-linux-a' : group === 'task-descendant' ? 'W5-2650-linux-task-descendant-' + suffix : group === 'task-native' ? 'W5-2620-linux-native-task-' + suffix : 'W5-2480-linux-cron-recovery-a';
const directory = group === 'signal' ? 'r2450-native-linux-a' : group === 'task-descendant' ? 'r2650-linux-task-descendant-' + suffix : group === 'task-native' ? 'r2620-linux-native-task-' + suffix : 'r2480-linux-cron-recovery-a';
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/' + directory;
const remote = '/data2/liyishan/pilotdeck-nonfrontend-20261022/W5/' + directory;
const node = '/data2/liyishan/pilotdeck-linux-debug-1015/node-v22.23.1-linux-x64/bin/node';
const dependencies = '/data2/liyishan/PilotDeck-OpenBMB/node_modules';
assert.ok(!existsSync(root)); mkdirSync(root);
const files = new Set(), test = group === 'signal' ? 'tests/nonfrontend-conformance/W5-linux-signal-2450.spec.ts'
  : group === 'task-descendant' ? 'tests/nonfrontend-conformance/W5-linux-task-descendant-2650.spec.ts'
  : group === 'task-native' ? 'tests/nonfrontend-conformance/W5-linux-native-task-2620.spec.ts'
  : 'tests/nonfrontend-conformance/W5-cron-terminal-recovery-2220.spec.ts';
function visit(file) {
  if (files.has(file)) return; files.add(file);
  for (const entry of ts.preProcessFile(readFileSync(join(cwd, file), 'utf8'), true, true).importedFiles) {
    if (!entry.fileName.startsWith('.')) continue;
    const requested = resolve(dirname(join(cwd, file)), entry.fileName);
    const selected = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested]
      .find(path => existsSync(path) && statSync(path).isFile());
    if (selected?.startsWith(cwd + '/')) visit(selected.slice(cwd.length + 1));
  }
}
visit(test);
const tests = providerSnapshot ? [test, 'tests/nonfrontend-conformance/W5-linux-native-task-2620.spec.ts', 'tests/nonfrontend-conformance/W5-task-group-consumer-2710.spec.ts'] : [test];
tests.forEach(visit);
const providerRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W3/remediation/owned-group-linux-' + providerSnapshot + '/candidate';
const providerFiles = providerSnapshot ? ['src/tool/execution-world/DetachedShellPort.ts', 'src/tool/execution-world/ExecutionWorldBundle.ts'] : [];
for (const file of files) { mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(providerFiles.includes(file) ? providerRoot : cwd, file), join(root, file)); }
writeFileSync(join(root, 'package.json'), JSON.stringify({ private: true, type: 'module' }) + '\n');
const candidate = { source: cwd, files: [...files], tests, remote, node, dependencies, providerRoot: providerSnapshot ? providerRoot : undefined, providerFiles,
  profile: 'Frozen W5 source, Linux jinan40 isolated task directory, read-only existing Node/dependencies; no credentials sent.' };
writeFileSync(join(root, 'candidate.json'), JSON.stringify(candidate, null, 2) + '\n');
function command(executable, args, options = {}) {
  const result = spawnSync(executable, args, { encoding: 'utf8', timeout: 60000, ...options });
  assert.equal(result.status, 0, executable + ': ' + (result.stderr ?? '')); return result;
}
const started_at = new Date().toISOString();
command('tar', ['-czf', join(root, 'candidate.tgz'), '-C', root, 'src', 'tests', 'package.json', 'candidate.json']);
command('ssh', ['-o', 'BatchMode=yes', 'jinan40', 'test ! -e ' + remote + ' && mkdir -p ' + remote]);
command('scp', ['-q', join(root, 'candidate.tgz'), 'jinan40:' + remote + '/candidate.tgz']);
command('ssh', ['-o', 'BatchMode=yes', 'jinan40', 'tar -xzf ' + remote + '/candidate.tgz -C ' + remote
  + ' && ln -s ' + dependencies + ' ' + remote + '/node_modules && mkdir ' + remote + '/tmp ' + remote + '/home ' + remote + '/out']);
const remoteCommand = 'cd ' + remote + ' && W5_ARTIFACT_ROOT=' + remote + ' TMPDIR=' + remote + '/tmp PILOT_HOME=' + remote
  + '/home PILOT_OUTPUT_DIR=' + remote + '/out PILOTDECK_TELEMETRY_ENABLED=0 ' + node
  + ' --import tsx --test --test-concurrency=1 --test-timeout=15000 ' + tests.join(' ');
const result = spawnSync('ssh', ['-o', 'BatchMode=yes', 'jinan40', remoteCommand], { encoding: 'utf8', timeout: 60000 });
writeFileSync(join(root, 'test.log'), (result.stdout ?? '') + (result.stderr ?? ''));
const remoteComparison = `const fs=require('node:fs');const c=JSON.parse(fs.readFileSync('candidate.json','utf8'));const cp=require('node:child_process');for(const f of c.files)cp.execFileSync('cmp',['-s',f,process.argv[1]+'/'+f]);console.log(JSON.stringify({platform:process.platform,node:process.version,arch:process.arch,kernel:require('node:os').release(),dependencyVersions:{tsx:require('tsx/package.json').version,typescript:require('typescript/package.json').version},files:c.files.length}));`;
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
command('ssh', ['-o', 'BatchMode=yes', 'jinan40', 'mkdir ' + remote + '/verification && tar -xzf ' + remote + '/candidate.tgz -C ' + remote + '/verification']);
const verification = command('ssh', ['-o', 'BatchMode=yes', 'jinan40', 'cd ' + remote + ' && ' + node + ' -e ' + quote(remoteComparison) + ' ' + remote + '/verification']);
const profile = JSON.parse(verification.stdout.trim());
const drift = [...files].filter(file => !readFileSync(join(providerFiles.includes(file) ? providerRoot : cwd, file)).equals(readFileSync(join(root, file))));
const lines = (result.stdout ?? '').split('\n');
const receipt = { run_id: runId, author: 'W5', started_at, finished_at: new Date().toISOString(),
  cwd: remote, command: ['ssh', 'jinan40', remoteCommand], exit_code: result.status, signal: result.signal,
  artifact: join(root, 'test.log'), candidate: join(root, 'candidate.json'), profile, drift,
  passing: lines.filter(line => /^ok /.test(line)), failing: lines.filter(line => /^not ok /.test(line)),
  summary: lines.filter(line => /^# (tests|pass|fail|cancelled|skipped) /.test(line)),
  remote_frozen_files_byte_equal: true, windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
const ledger = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl');
const rows = readFileSync(ledger, 'utf8').trimEnd().split('\n').map(JSON.parse); assert.ok(!rows.some(row => row.run_id === receipt.run_id));
const last = JSON.stringify(rows.at(-1));
const patch = '*** Begin Patch\n*** Update File: ' + ledger + '\n@@\n-' + last + '\n+' + last + '\n+' + JSON.stringify(receipt) + '\n*** End Patch\n';
command('apply_patch', [], { input: patch }); console.log(JSON.stringify(receipt));
