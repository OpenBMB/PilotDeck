#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
function logScriptCatch(operation, error, level = 'warn') {
  try {
    let name; let code;
    try { name = error && typeof error === 'object' ? error.name : undefined; } catch { name = undefined; }
    try { code = error && typeof error === 'object' ? error.code : undefined; } catch { code = undefined; }
    const safeName = typeof name === 'string' && /^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/.test(name) ? name : typeof error;
    const safeCode = typeof code === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(code) ? code : undefined;
    process.stderr.write(`[pilotdeck-script:${level}] ${operation} ${JSON.stringify({ error: { name: safeName, ...(safeCode ? { code: safeCode } : {}) } })}\n`);
  } catch { try { process.stderr.write('[pilotdeck-script] catch diagnostic unavailable\n'); } catch { /* Preserve metadata semantics. */ } }
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(process.argv[2] || path.join(root, 'dist'));
let metadata = { sourceSha: null, tagName: null, clean: false, buildTime: new Date().toISOString() };
try {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const sourceSha = git('rev-parse', 'HEAD');
  const clean = git('status', '--porcelain', '--untracked-files=all') === '';
  const tagName = git('tag', '--points-at', 'HEAD', '--sort=-version:refname').split('\n')
    .find((tag) => /^v\d{4}\.\d{2}\.\d{2}(?:-r\d+)?$/.test(tag)) || null;
  metadata = { ...metadata, sourceSha, tagName, clean };
} catch (error) {
  logScriptCatch('web-build-metadata.git', error, 'debug');
  // Archives and Docker builds remain buildable, with self-update disabled.
}
mkdirSync(output, { recursive: true });
writeFileSync(path.join(output, 'web-build.json'), `${JSON.stringify(metadata, null, 2)}\n`);
