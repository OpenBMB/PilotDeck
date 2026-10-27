import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const file = 'tests/web/replace-last-turn-storage-provider.spec.ts';
const source = readFileSync(file, 'utf8')
  .replaceAll('join(tmpdir(), ', 'join(process.env.W6_ARTIFACT_ROOT, ')
  .replace(/from "(\.\.[^"]+)\.js"/g, (_match, target) => `from "${pathToFileURL(resolve(file, '..', target + '.ts')).href}"`);
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
