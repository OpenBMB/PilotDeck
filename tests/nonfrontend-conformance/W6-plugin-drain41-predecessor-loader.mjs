import { readFile } from 'node:fs/promises';
import ts from 'typescript';

export async function load(url, context, nextLoad) {
  if (new URL(url).pathname.endsWith('/src/cli/GatewayRuntimeRefreshBundle.ts')) {
    const source = await readFile(process.env.W6_DRAIN41_PREDECESSOR, 'utf8');
    return { format: 'module', shortCircuit: true,
      source: ts.transpileModule(source, { compilerOptions: {
        module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022,
      } }).outputText };
  }
  return nextLoad(url, context, nextLoad);
}
