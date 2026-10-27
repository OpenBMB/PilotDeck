import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const report = join(source, 'docs/plan/nonfrontend-conformance/W6/remediation');
mkdirSync(artifacts, { recursive: true });
const [mode, id, ...command] = process.argv.slice(2);
if (!/^[A-Za-z0-9_-]+$/.test(id ?? '')) throw new Error('Unique snapshot/run id required');
const git = (...args) => spawnSync('git', args, { cwd: source, encoding: 'utf8' });
if (mode === 'snapshot') {
  const snapshot = join(artifacts, id);
  if (existsSync(snapshot)) throw new Error('Snapshot already exists');
  mkdirSync(snapshot);
  const files = [...new Set([...git('ls-files', '-z').stdout.split('\0').filter(Boolean),
    // W3's coordinated producer repair imports this new original helper.
    ...['src/lsp/runtime/lspObservation.ts', 'src/tool/protocol/resultFields.ts', 'src/tool/protocol/projectedResult.ts',
      'packages/sdk/.gitignore', 'packages/sdk/scripts/generate-tool-protocol.mjs'].filter(path => existsSync(join(source, path))),
    ...readdirSync(join(source, 'tests/nonfrontend-conformance')).filter(p => p.startsWith('W6-')).map(p => 'tests/nonfrontend-conformance/' + p)])];
  for (const path of files) {
    if (!existsSync(join(source, path))) continue;
    mkdirSync(dirname(join(snapshot, path)), { recursive: true });
    cpSync(join(source, path), join(snapshot, path));
    if (!readFileSync(join(source, path)).equals(readFileSync(join(snapshot, path)))) throw new Error('Snapshot differs: ' + path);
  }
  mkdirSync(join(snapshot, 'node_modules'));
  for (const dep of readdirSync(join(source, 'node_modules'))) {
    if (dep !== '@pilotdeck') symlinkSync(join(source, 'node_modules', dep), join(snapshot, 'node_modules', dep));
  }
  mkdirSync(join(snapshot, 'node_modules/@pilotdeck'));
  symlinkSync(join(snapshot, 'packages/sdk'), join(snapshot, 'node_modules/@pilotdeck/sdk'));
  for (const path of ['ui/node_modules', 'apps/desktop/node_modules', 'src/context/memory/edgeclaw-memory-core/node_modules']) {
    if (existsSync(join(source, path))) symlinkSync(join(source, path), join(snapshot, path));
  }
  writeFileSync(join(artifacts, id + '-diff.patch'), git('diff', '--binary').stdout);
  writeFileSync(join(artifacts, id + '-status.txt'), git('status', '--short').stdout);
  writeFileSync(join(artifacts, id + '-sources.json'), JSON.stringify({ source, snapshot, head: git('rev-parse', 'HEAD').stdout.trim(), files, createdAt: new Date().toISOString(), dependencies: 'Borrowed read-only workspace dependencies', testProvenance: 'Existing W6 counterexamples copied without modifying original receipts' }, null, 2));
  console.log(snapshot);
} else if (mode === 'build') {
  const cwd = join(artifacts, id);
  const generated = spawnSync(process.execPath, ['packages/sdk/scripts/generate-tool-protocol.mjs'], { cwd, encoding: 'utf8' });
  if (generated.status !== 0) throw new Error(generated.stdout + generated.stderr);
  const ts = (await import(join(source, 'node_modules/typescript/lib/typescript.js'))).default;
  const config = ts.readConfigFile(join(cwd, 'tsconfig.json'), ts.sys.readFile);
  config.config.include = ['src/**/*.ts', 'src/**/*.tsx'];
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, cwd);
  const sdkConfig = ts.readConfigFile(join(cwd, 'packages/sdk/tsconfig.json'), ts.sys.readFile);
  const sdk = ts.parseJsonConfigFileContent(sdkConfig.config, ts.sys, join(cwd, 'packages/sdk'));
  const sdkProgram = ts.createProgram(sdk.fileNames, sdk.options);
  const sdkEmit = sdkProgram.emit();
  const sdkDiagnostics = [...ts.getPreEmitDiagnostics(sdkProgram), ...sdkEmit.diagnostics];
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const emit = program.emit();
  const diagnostics = [...ts.getPreEmitDiagnostics(program), ...emit.diagnostics];
  for (const d of diagnostics) console.log((d.file ? d.file.fileName + ':' + d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + ' ' : '') + ts.flattenDiagnosticMessageText(d.messageText, '\n'));
  for (const name of readdirSync(join(cwd, 'tests/nonfrontend-conformance')).filter(p => p.startsWith('W6-') && p.endsWith('.ts'))) {
    const file = join(cwd, 'tests/nonfrontend-conformance', name);
    const out = join(cwd, 'dist/tests/nonfrontend-conformance', name.replace(/\.ts$/, '.js'));
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { ...parsed.options, module: ts.ModuleKind.ESNext }, fileName: file }).outputText);
  }
  for (const path of ['src/extension/plugins/builtin', 'ui/server']) cpSync(join(cwd, path), join(cwd, 'dist', path), { recursive: true });
  for (const name of ['knowledgeCoreOperations', 'localKnowledgeRuntime']) cpSync(join(cwd, 'src/composition', name + '.mjs'), join(cwd, 'dist/src/composition', name + '.mjs'));
  for (const d of sdkDiagnostics) console.log(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
  console.log(JSON.stringify({ sourceDiagnostics: diagnostics.length, sdkDiagnostics: sdkDiagnostics.length }));
  process.exitCode = diagnostics.length + sdkDiagnostics.length ? 1 : 0;
} else if (mode === 'run') {
  const snapshotId = command.shift();
  const cwd = join(artifacts, snapshotId);
  const receipt = join(artifacts, id + '.json');
  if (existsSync(receipt)) throw new Error('Run receipt already exists');
  if (!existsSync(join(artifacts, snapshotId + '-sources.json'))) throw new Error('Missing snapshot manifest');
  const startedAt = new Date().toISOString();
  const result = spawnSync(command[0], command.slice(1), { cwd, encoding: 'utf8', timeout: 240000, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, W6_ARTIFACT_ROOT: artifacts, W6_REMEDIATION_SNAPSHOT: cwd, PILOTDECK_TELEMETRY_ENABLED: '0' } });
  const data = { id, snapshotId, candidateFiles: join(artifacts, snapshotId + '-sources.json'), command, cwd, startedAt, finishedAt: new Date().toISOString(), exit: result.status, signal: result.signal, error: result.error?.message, profile: `${process.platform}/${process.arch} ${process.version}`, log: join(artifacts, id + '.log') };
  writeFileSync(data.log, result.stdout + result.stderr);
  writeFileSync(receipt, JSON.stringify(data, null, 2));
  appendFileSync(join(report, 'runs.jsonl'), JSON.stringify(data) + '\n');
  console.log(JSON.stringify(data));
  console.log((result.stdout + result.stderr).slice(-12000));
  process.exitCode = result.status ?? 1;
} else throw new Error('Expected snapshot or run');
