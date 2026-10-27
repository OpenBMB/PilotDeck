import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const repair = process.argv.includes('--repair'), suffix = process.argv.includes('--successor-b') ? 'b' : 'a';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const basePath = `${artifacts}/W6/remediation/final-integration-successor-i-20261026/inputs.json`;
const base = JSON.parse(fs.readFileSync(basePath));
const root = `${artifacts}/W5/${repair ? 'ao-read-side-receiver-1447' : 'i-root-owner-independent-1447'}-20261026-${suffix}`;
const candidate = path.join(root, 'PilotDeck'), prefix = 'tests/nonfrontend-conformance/';
const production = ['src/always-on/runtime/NativeAutomationStorageAssembly.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/createApplyHandler.ts'];
const fixture = prefix + (repair ? 'W5-ao-selected-read-side-1447-20261026.spec.ts' : 'W5-i-root-owner-independent-1447-20261026.spec.ts');
const node = '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node';
const versionStore = '/Users/a1/.codex/artifacts/pilotdeck-version-store-20261026';
const archiveId = `w5-${repair ? 'ao-read-side-receiver' : 'i-root-owner-review'}-resume-20261026-${suffix}`;
const gate = () => { const disk = fs.statfsSync(path.dirname(root), { bigint: true }); const free = disk.bavail * disk.bsize;
  assert.ok(free >= 10n * 1024n ** 3n, `10GiB gate ${free}`); return String(free); };
if (!process.argv.includes('--run')) {
  const available = gate(); assert.equal(fs.existsSync(root), false); const inputs = new Map();
  function copy(file, original, owner) {
    const target = path.join(candidate, file), stat = fs.statSync(original, { bigint: true }); fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(original, target, fs.constants.COPYFILE_FICLONE); assert.ok(fs.readFileSync(original).equals(fs.readFileSync(target)));
    inputs.set(file, { file, original, copy: target, owner, bytes: Number(stat.size), source_mtime_ns: String(stat.mtimeNs), copy_mtime_ns: String(fs.statSync(target, { bigint: true }).mtimeNs) });
  }
  const required = file => !file.startsWith('docs/') && !file.includes('/node_modules/')
    && !file.startsWith('tests/nonfrontend-conformance/W5-register-')
    && !file.startsWith('tests/nonfrontend-conformance/W5-run-')
    && !file.startsWith('tests/nonfrontend-conformance/W6-final-integration-');
  for (const entry of base.inputs.filter(entry => required(entry.file))) copy(entry.file, entry.copy, 'exact-frozen-W6-I');
  if (repair) for (const file of production) copy(file, path.join(workspace, file), 'W5-1447-owned-receiver-repair');
  copy(fixture, path.join(workspace, fixture), 'W5-1447-focused-test');
  for (const [file, target] of Object.entries(base.dependencies)) { fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true }); fs.symlinkSync(target, path.join(candidate, file)); }
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ candidate, basePath, dependencies: base.dependencies, inputs: [...inputs.values()], available,
    production_delta_from_I: repair ? production : [], independent_W6_review: !repair, full_G: false }, null, 2));
  const captured = JSON.parse(execFileSync('python3', [path.join(versionStore, 'candidate_store.py'), 'capture', '--id', archiveId, '--root', candidate], { encoding: 'utf8' }));
  fs.writeFileSync(path.join(root, 'capture.json'), JSON.stringify({ ...captured, dependencies: base.dependencies, excluded: 'Historical docs/ledgers, unused registration/runners, dependency installations' }, null, 2));
  console.log(JSON.stringify({ candidate, inputs: inputs.size, available }));
} else {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
  const captured = JSON.parse(fs.readFileSync(path.join(root, 'capture.json')));
  execFileSync('python3', [path.join(versionStore, 'candidate_store.py'), 'verify', '--id', archiveId, '--root', candidate]);
  const drift = () => manifest.inputs.filter(entry => !fs.readFileSync(entry.original).equals(fs.readFileSync(entry.copy)) || String(fs.statSync(entry.original, { bigint: true }).mtimeNs) !== entry.source_mtime_ns || String(fs.statSync(entry.copy, { bigint: true }).mtimeNs) !== entry.copy_mtime_ns).map(entry => entry.file);
  assert.deepEqual(drift(), []);
  const processes = execFileSync('/bin/ps', ['-axo', 'pid,ppid,command'], { encoding: 'utf8' }).split('\n').filter(line => /(?:--test|createProgram|W[1-8]-run|W[1-8]-review|W6-final-integration)/.test(line) && !line.includes('W5-run-ao-read-side-i-review-1447-20261026.mjs'));
  fs.writeFileSync(path.join(root, 'runner-gate.json'), JSON.stringify({ processes, time: Date.now() }, null, 2)); assert.deepEqual(processes, []);
  const data = `/private/tmp/pd-w5-${repair ? 'ao-r' : 'i-r'}-1447-${suffix}`; assert.equal(fs.existsSync(data), false); fs.mkdirSync(data);
  const env = { PATH: `${path.dirname(node)}:/usr/bin:/bin:/usr/sbin:/sbin`, TZ: 'UTC', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_DISABLED: '1',
    HOME: path.join(data, 'home'), PILOT_HOME: path.join(data, 'pilot-home'), TMPDIR: path.join(data, 'tmp'), W5_ARTIFACT_ROOT: path.join(data, 'native'), W6_ARTIFACT_ROOT: path.join(data, 'root') };
  for (const key of ['HOME', 'PILOT_HOME', 'TMPDIR', 'W5_ARTIFACT_ROOT', 'W6_ARTIFACT_ROOT']) fs.mkdirSync(env[key]);
  const roots = repair ? [...production, fixture] : ['src/cli/ProjectAutomationBundle.ts', 'src/cli/createLocalGateway.ts', fixture];
  const types = `import ts from 'typescript';const c=ts.readConfigFile('tsconfig.json',ts.sys.readFile);const o=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const p=ts.createProgram(${JSON.stringify(roots)},{...o.options,noEmit:true,incremental:false});const d=ts.getPreEmitDiagnostics(p);console.log(ts.formatDiagnosticsWithColorAndContext(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sourceFiles:p.getSourceFiles().length}));process.exitCode=d.length?1:0;`;
  const jobs = repair ? [
    { id: 'unchanged-original-three-producers', files: [prefix + 'W5-native-producer-gaps-20261026.spec.ts'], expected: 3 },
    { id: 'selected-read-side', files: [fixture], expected: 3, inner: 30000, parent: 45000 },
    { id: 'original-preacquisition-refusal', files: [prefix + 'W5-producer-preacquisition-refusal-20261026.spec.ts'], expected: 1, inner: 30000, parent: 45000 },
    { id: 'types', types: true, parent: 45000 },
  ] : [
    { id: 'original-I-root', files: [prefix + 'W6-root-ownership-successor-20261026.spec.ts'], expected: 2 },
    { id: 'original-I-lazy', files: [prefix + 'W6-producer-owner-generation-20261026.spec.ts'], expected: 1 },
    { id: 'original-I-native-drain', files: [prefix + 'W6-native-owner-drain-gates-20261026.spec.ts'], expected: 2 },
    { id: 'independent-actual-inventory', files: [fixture], expected: 1, inner: 30000, parent: 45000 },
    { id: 'types', types: true, parent: 45000 },
  ];
  const capture = () => ({ time: Date.now(), battery: execFileSync('/usr/bin/pmset', ['-g', 'batt'], { encoding: 'utf8' }), assertions: execFileSync('/usr/bin/pmset', ['-g', 'assertions'], { encoding: 'utf8' }) });
  fs.writeFileSync(path.join(root, 'power-before.json'), JSON.stringify(capture(), null, 2)); const results = [];
  for (const job of jobs) {
    const available = gate(), started = Date.now(), monotonic = performance.now();
    const argv = job.types ? ['--input-type=module', '-e', types] : ['--import', 'tsx', '--test', '--test-concurrency=1', `--test-timeout=${job.inner ?? 60000}`, ...job.files];
    const child = spawnSync('/usr/bin/caffeinate', ['-i', '-s', node, ...argv], { cwd: candidate, env, timeout: job.parent ?? 140000, encoding: 'utf8', maxBuffer: 8 * 1024 ** 2 });
    fs.writeFileSync(path.join(root, job.id + '.log'), (child.stdout ?? '') + (child.stderr ?? ''));
    const pass = Number(child.stdout?.match(/^# pass (\d+)$/m)?.[1] ?? 0), fail = Number(child.stdout?.match(/^# fail (\d+)$/m)?.[1] ?? 0);
    const result = { id: job.id, argv, started, finished: Date.now(), monotonic_ms: performance.now() - monotonic, available, exit: child.status, signal: child.signal, error: child.error?.message ?? null, pass, fail, expected: job.expected,
      ok: child.status === 0 && !child.signal && !child.error && !fail && (job.types || pass === job.expected) }; results.push(result); console.log(JSON.stringify(result));
  }
  fs.writeFileSync(path.join(root, 'power-after.json'), JSON.stringify(capture(), null, 2));
  const receipt = { candidate, candidate_commit: captured.commit, candidate_archive_id: captured.id, dependencies: manifest.dependencies,
    results, drift: drift(), independent_W6_review: !repair, independent_W5_domain_acceptance: false, original_red_preserved: true,
    full_G: false, full_graph_accepted: false, goal_tool_status: 'blocked;tool cannot resume active;human1447 explicitly authorized work', parent_acceptance: 0, whole_clause_pass: false };
  fs.writeFileSync(path.join(root, 'receipt.json'), JSON.stringify(receipt, null, 2)); process.exitCode = results.every(result => result.ok) && !receipt.drift.length ? 0 : 1;
}
