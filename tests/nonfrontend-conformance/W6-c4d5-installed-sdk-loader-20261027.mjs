import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const source = path.join(process.env.W6_CANDIDATE_ROOT, 'packages/sdk/src') + '/';
const installed = path.dirname(process.env.W6_INSTALLED_ENTRY);
const redirects = [];
registerHooks({ resolve(specifier, context, next) {
  const result = next(specifier, context);
  if (!result.url.startsWith('file:')) return result;
  const file = fileURLToPath(result.url);
  if (!file.startsWith(source)) return result;
  const target = path.join(installed, file.slice(source.length).replace(/\.ts$/, '.js'));
  assert(fs.existsSync(target));
  redirects.push({ source: file, installed: target });
  return { url: pathToFileURL(target).href, shortCircuit: true };
} });
process.on('exit', () => {
  fs.writeFileSync(path.join(process.env.W6_ARTIFACT_ROOT, 'installed-imports.json'), JSON.stringify({ redirects, sdkSourceExecuted: false }, null, 2) + '\n');
});
