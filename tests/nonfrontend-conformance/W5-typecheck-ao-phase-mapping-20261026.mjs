import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const ts = createRequire(import.meta.url)('typescript');
const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-durable-phase-session-repair-20261026-c';
const candidate = join(out, 'candidate');
const roots = ['src/always-on/storage/AlwaysOnEntitySource.ts', 'src/always-on/protocol/phaseSessionKey.ts'];
const config = ts.readConfigFile(join(workspace, 'tsconfig.json'), ts.sys.readFile);
assert.equal(config.error, undefined);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, candidate);
const program = ts.createProgram(roots.map(file => join(candidate, file)), {
  ...parsed.options, noEmit: true, incremental: false, baseUrl: candidate,
});
const diagnostics = [...parsed.errors, ...ts.getPreEmitDiagnostics(program)];
const result = { roots, cwd: candidate, noEmit: true, sources: program.getSourceFiles().length,
  diagnostics: diagnostics.length, scope: 'Frozen production adapter/helper closure only; DiscoveryFire integration verified by unchanged producer chain, not full workspace typecheck',
  messages: diagnostics.map(d => (d.file ? d.file.fileName + ':' + (d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1) + ' ' : '')
    + ts.flattenDiagnosticMessageText(d.messageText, '\n')) };
writeFileSync(join(out, 'types.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
writeFileSync(join(out, 'typecheck.mjs'), readFileSync(new URL(import.meta.url)), { flag: 'wx' });
console.log(JSON.stringify(result));
process.exitCode = diagnostics.length ? 1 : 0;
