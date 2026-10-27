import assert from 'node:assert/strict';
import { execFileSync, spawn } from './W5-archive-child-process-20261026.mjs';
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readlinkSync, realpathSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';

const workspace = process.cwd();
const prior = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-successor-frozen-20261025-1715-c';
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/plugin-participant-alignment-20261025';
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/w6-participant-alignment-independent-20261025';
const candidate = join(out, 'candidate');
const mode = process.argv[2];
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const tests = ['W6-plugin-native-coverage.spec.mjs', 'W6-plugin-contribution-authority.spec.mjs',
  'W6-plugin-deletion-assembly.spec.mjs', 'W6-plugin-deletion-barrier.spec.mjs'].map(name => 'tests/nonfrontend-conformance/' + name);
function addJson(path, value) {
  assert.ok(!existsSync(path), path);
  const patch = '*** Begin Patch\n*** Add File: ' + path + '\n' + JSON.stringify(value, null, 2).split('\n').map(line => '+' + line).join('\n') + '\n*** End Patch\n';
  execFileSync('apply_patch', [], { input: patch });
}
if (mode === 'freeze') {
  assert.ok(!existsSync(out)); mkdirSync(out);
  execFileSync('cp', ['-cR', join(prior, 'candidate'), candidate]);
  const tar = join(author, 'selected-inputs.tar');
  const selected = execFileSync('tar', ['-tf', tar], { encoding: 'utf8' }).trim().split('\n');
  for (const file of selected) assert.ok(!file.startsWith('/') && !file.split('/').includes('..'), file);
  const extracted = join(out, 'selected-original'); mkdirSync(extracted);
  execFileSync('tar', ['-xf', tar, '-C', extracted]);
  execFileSync('tar', ['-xf', tar, '-C', candidate]);
  const inherited = json(join(prior, 'candidate.json'));
  const files = new Set([...inherited.sources.map(row => row.file), ...selected]);
  const inputs = [...files].map(file => {
    const source = join(selected.includes(file) ? extracted : inherited.candidate, file), copy = join(candidate, file);
    assert.ok(readFileSync(source).equals(readFileSync(copy)), file);
    return { file, source, copy, bytes: statSync(copy).size, source_mtime_ms: statSync(source).mtimeMs,
      copy_mtime_ms: statSync(copy).mtimeMs, origin: selected.includes(file) ? 'EXACT_W6_ALIGNMENT_TAR' : 'PRIVATE_1715_C_TRANSITIVE_CAPTURE' };
  });
  const dependencies = json(join(prior, 'dependency-inputs.json')).map(row => {
    const file = relative(inherited.candidate, row.path), copy = join(candidate, file);
    assert.equal(lstatSync(copy).size, row.bytes, file);
    if (row.kind === 'symlink') {
      assert.equal(readlinkSync(copy), row.target, file);
      assert.ok(resolve(dirname(copy), row.target).startsWith(candidate + '/'), file);
      if (existsSync(copy)) assert.ok(realpathSync(copy).startsWith(candidate + '/'), file);
      else assert.equal(existsSync(row.path), false, file);
    } else assert.ok(readFileSync(row.path).equals(readFileSync(copy)), file);
    return { file, copy, predecessor: row.path, kind: row.kind, bytes: row.bytes,
      ...(row.kind === 'symlink' ? { target: row.target, dangling: !existsSync(copy) } : {}) };
  });
  addJson(join(out, 'candidate.json'), { candidate, captured_at: new Date().toISOString(), tar, selected, inputs,
    dependencies, tests, predecessor: join(prior, 'candidate.json'), whole_clause_pass: false, parent_acceptance: 0 });
  console.log(JSON.stringify({ candidate, selected: selected.length, sources: inputs.length, dependencies: dependencies.length }));
} else if (mode === 'test') {
  const manifest = json(join(out, 'candidate.json'));
  for (const directory of ['home', 'tmp', 'output']) mkdirSync(join(out, directory));
  const before = manifest.inputs.map(row => ({ ...row, content: readFileSync(row.copy), mtime: statSync(row.copy).mtimeMs }));
  const command = [process.execPath, '--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', ...tests];
  const env = { ...process.env, HOME: join(out, 'home'), PILOT_HOME: join(out, 'home'), TMPDIR: join(out, 'tmp'),
    W5_ARTIFACT_ROOT: join(out, 'output'), TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', NO_COLOR: '1' };
  delete env.NODE_OPTIONS;
  const logPath = join(out, 'test.log'), fd = openSync(logPath, 'wx'), started_at = new Date().toISOString();
  const child = spawn(command[0], command.slice(1), { cwd: candidate, env, stdio: ['ignore', fd, fd], detached: true });
  let timeout = false;
  const timer = setTimeout(() => { timeout = true; process.kill(-child.pid, 'SIGTERM'); }, 45000);
  const result = await new Promise((done, reject) => { child.once('error', reject); child.once('close', (exit_code, signal) => done({ exit_code, signal })); });
  clearTimeout(timer); closeSync(fd);
  const log = readFileSync(logPath, 'utf8');
  const receipt = { run_id: 'W5-W6-PARTICIPANT-ALIGNMENT-INDEPENDENT-20261025', command, cwd: candidate,
    started_at, finished_at: new Date().toISOString(), ...result, timeout, force_exit: false, natural_exit: !timeout && result.signal === null,
    counts: Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped'].map(name => [name, Number(log.match(new RegExp('^# ' + name + ' (\\d+)$', 'm'))?.[1] ?? 0)])),
    drift: before.filter(row => !row.content.equals(readFileSync(row.copy)) || row.mtime !== statSync(row.copy).mtimeMs).map(row => row.file),
    passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), failing: log.split('\n').filter(line => /^not ok \d+ - /.test(line)),
    artifact: logPath, candidate: join(out, 'candidate.json'), receipt: join(out, 'receipt.json'), whole_clause_pass: false, parent_acceptance: 0 };
  addJson(join(out, 'receipt.json'), receipt); console.log(JSON.stringify(receipt, null, 2)); process.exitCode = result.exit_code ?? 1;
} else if (mode === 'types') {
  const ts = createRequire(join(candidate, 'package.json'))('typescript');
  const roots = json(join(author, 'types-verified.log')).roots;
  const config = ts.readConfigFile(join(candidate, 'tsconfig.json'), ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, candidate);
  const started_at = new Date().toISOString();
  const program = ts.createProgram(roots.map(file => join(candidate, file)), { ...parsed.options, noEmit: true, incremental: false, declaration: false });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  const selected = diagnostics.filter(item => !item.file || roots.some(file => item.file.fileName.endsWith('/' + file)));
  const raw = ts.formatDiagnostics(diagnostics, { getCanonicalFileName: path => path, getCurrentDirectory: () => candidate, getNewLine: () => '\n' });
  const receipt = { command: [process.execPath, 'tests/nonfrontend-conformance/W5-review-w6-participant-alignment-20261025.mjs', 'types'],
    cwd: workspace, candidate, roots, started_at, finished_at: new Date().toISOString(), sources: program.getSourceFiles().length,
    selectedDiagnostics: selected.length, otherDependencyDiagnostics: diagnostics.length - selected.length, exit_code: diagnostics.length ? 2 : 0,
    diagnostics: diagnostics.map(item => ({ file: item.file?.fileName, code: item.code, message: ts.flattenDiagnosticMessageText(item.messageText, '\n') })) };
  const text = raw + JSON.stringify(receipt, null, 2) + '\n';
  execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Add File: ' + join(out, 'types-raw.log') + '\n' + text.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n*** End Patch\n' });
  addJson(join(out, 'types-receipt.json'), receipt); console.log(text); process.exitCode = receipt.exit_code;
} else throw new Error('Expected freeze, test or types.');
