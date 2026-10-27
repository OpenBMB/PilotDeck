import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// Keep original assertions and selected storage; move only owned temporary roots.
for (const file of ['tests/web/subagent-history-state.spec.ts', 'tests/web/subagent-history-storage-provider.spec.ts', 'tests/web/read-session-status-i18n.spec.ts', 'tests/cli/session-subagent-transcript-bundle.spec.ts']) {
  const source = readFileSync(file, 'utf8')
    .replaceAll('join(tmpdir(), ', 'join(process.env.W6_ARTIFACT_ROOT, ')
    .replace(/from "(\.\.[^"]+)\.js"/g, (_match, target) => `from "${pathToFileURL(resolve(file, '..', target + '.ts')).href}"`);
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
}
