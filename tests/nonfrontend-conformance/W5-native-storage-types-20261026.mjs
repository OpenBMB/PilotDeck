import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/native-storage-producer-repair-20261026' + (process.argv.includes('--successor-c') ? '-c' : '');
const candidate = path.join(artifact, 'PilotDeck');
const label = process.argv.includes('--syntax-fixed') ? 'types-syntax-fixed' : 'types';
const manifest = JSON.parse(fs.readFileSync(path.join(artifact, 'inputs.json')));
const roots = ['src/always-on/runtime/NativeAutomationStorageAssembly.ts', 'src/always-on/runtime/AlwaysOnProjectStorageProvider.ts',
  'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/cron/runtime/CronProjectStorageProvider.ts', 'src/cron/runtime/CronRuntime.ts',
  'src/cron/runtime/CronManager.ts', 'tests/nonfrontend-conformance/W5-native-producer-gaps-20261026.spec.ts'];
const program = `import ts from 'typescript';const c=ts.readConfigFile('tsconfig.json',ts.sys.readFile);if(c.error)throw c.error;const o=ts.parseJsonConfigFileContent(c.config,ts.sys,process.cwd());const p=ts.createProgram(${JSON.stringify(roots)},{...o.options,noEmit:true,incremental:false});const d=ts.getPreEmitDiagnostics(p);console.log(ts.formatDiagnosticsWithColorAndContext(d,{getCanonicalFileName:x=>x,getCurrentDirectory:()=>process.cwd(),getNewLine:()=> String.fromCharCode(10)}));console.log(JSON.stringify({diagnostics:d.length,sourceFiles:p.getSourceFiles().length}));process.exitCode=d.length?1:0;`;
const result = spawnSync('/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node', ['--input-type=module', '-e', program], {
  cwd: candidate, env: { PATH: '/opt/homebrew/Cellar/node@22/22.23.3_3/bin:/usr/bin:/bin', HOME: '/private/tmp/pd-w5-storage-repair-20261026/home' }, encoding: 'utf8', timeout: 45000,
});
fs.writeFileSync(path.join(artifact, label + '.log'), result.stdout + result.stderr);
const drift = manifest.inputs.filter(entry => !fs.readFileSync(entry.copy).equals(fs.readFileSync(entry.original))
  || String(fs.statSync(entry.copy, { bigint: true }).mtimeNs) !== entry.before.mtimeNs
  || String(fs.statSync(entry.original, { bigint: true }).mtimeNs) !== entry.originalBefore.mtimeNs).map(entry => entry.file);
const receipt = { candidate, roots, exit: result.status, signal: result.signal, error: result.error?.message ?? null,
  drift, stdout: result.stdout, ok: result.status === 0 && !result.signal && !result.error && drift.length === 0 };
fs.writeFileSync(path.join(artifact, label + '-receipt.json'), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify(receipt));
process.exitCode = receipt.ok ? 0 : 1;
