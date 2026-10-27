import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

for (const file of ['tests/gateway/session-router-lifecycle.spec.ts', 'tests/sdk/E-phase2-tool-query-chain.spec.ts']) {
  let source = readFileSync(file, 'utf8');
  const directory = resolve(file, '..');
  if (process.env.W6_SDK_INSTALLED && file.includes('/sdk/')) {
    source = source.replaceAll('../../packages/sdk/src/', process.env.W6_ARTIFACT_ROOT + '/current-consumer/node_modules/@pilotdeck/sdk/dist/');
    source = source.replace(/from "(\/[^\"]+)"/g, (_match, path) => `from "${pathToFileURL(path).href}"`);
  }
  source = source.replace(/from "(\.\.[^"]+)\.js"/g, (_match, path) => `from "${pathToFileURL(resolve(directory, path + '.ts')).href}"`);
  source = source.replace('from "ws"', `from "${import.meta.resolve('ws')}"`);
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
}
