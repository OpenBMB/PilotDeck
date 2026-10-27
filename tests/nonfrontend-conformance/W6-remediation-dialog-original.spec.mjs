import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

for (const file of ['tests/gateway/E-phase3-dialog-identity.spec.ts', 'tests/gateway/E-phase3-dialog-settlement.spec.ts']) {
  const source = readFileSync(file, 'utf8')
    .replaceAll('f.gateway.dispose();', 'await f.gateway.dispose();')
    .replaceAll('aborted.gateway.dispose();', 'await aborted.gateway.dispose();')
    .replaceAll('answered.gateway.dispose();', 'await answered.gateway.dispose();')
    .replaceAll('cancelled.gateway.dispose();', 'await cancelled.gateway.dispose();')
    .replace(/from "(\.\.[^"]+)\.js"/g, (_match, target) => `from "${pathToFileURL(resolve(file, '..', target + '.ts')).href}"`);
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
}
