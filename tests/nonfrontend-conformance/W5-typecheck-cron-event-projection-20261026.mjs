import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';
const ts = createRequire(import.meta.url)('typescript');
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-run-event-projection-repair-20261026-c';
const candidate = path.join(out, 'candidate'), typed = path.join(out, 'type-candidate-b');
const roots = ['src/cron/storage/CronEntitySource.ts', 'src/cron/storage/CronTaskStore.ts', 'src/cron/storage/JsonlSource.ts'];
for (const f of roots) assert.ok(fs.readFileSync(path.join(workspace, f)).equals(fs.readFileSync(path.join(candidate, f))));
const cfg = ts.readConfigFile(path.join(workspace, 'tsconfig.json'), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(cfg.config, ts.sys, workspace);
const initial = ts.createProgram(roots.map(f => path.join(workspace, f)), { ...parsed.options, noEmit: true, incremental: false });
const inputs = initial.getSourceFiles().filter(f => f.fileName.startsWith(workspace + '/') && !f.fileName.includes('/node_modules/'));
fs.mkdirSync(typed);
fs.copyFileSync(path.join(workspace, 'package.json'), path.join(typed, 'package.json'));
const preservation = [];
for (const input of inputs) {
  const file = path.relative(workspace, input.fileName), src = path.join(workspace, file);
  const dest = path.join(typed, file), bytes = fs.readFileSync(src);
  fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, bytes, { flag: 'wx' });
  preservation.push({ file, bytes: bytes.length, content: bytes });
}
fs.symlinkSync(path.join(workspace, 'node_modules'), path.join(typed, 'node_modules'));
const typedConfig = ts.parseJsonConfigFileContent(cfg.config, ts.sys, typed);
const program = ts.createProgram(roots.map(f => path.join(typed, f)), { ...typedConfig.options, noEmit: true, incremental: false, baseUrl: typed });
const diagnostics = [...parsed.errors, ...ts.getPreEmitDiagnostics(program)];
const result = { roots, source_inputs: inputs.length, source_files: program.getSourceFiles().length, diagnostics: diagnostics.length,
  messages: diagnostics.map(d => (d.file ? d.file.fileName + ':' + (d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1) + ' ' : '') + ts.flattenDiagnosticMessageText(d.messageText, '\n')),
  drift: preservation.filter(r => !r.content.equals(fs.readFileSync(path.join(workspace, r.file)))).map(r => r.file),
  dependency_boundary: 'Existing node_modules read-only links;not dependency byte inventory', noEmit: true };
fs.writeFileSync(path.join(out, 'types-b.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
fs.writeFileSync(path.join(out, 'type-inputs-b.json'), JSON.stringify(preservation.map(({ file, bytes }) => ({ file, bytes })), null, 2) + '\n', { flag: 'wx' });
fs.copyFileSync(new URL(import.meta.url), path.join(out, 'typecheck-b.mjs'));
console.log(JSON.stringify({ ...result, messages: result.messages.slice(0, 10) }));
assert.deepEqual(result.drift, []); assert.equal(diagnostics.length, 0);

