#!/usr/bin/env node
// Some node-pty macOS prebuilds ship spawn-helper without execute bits.
// See https://github.com/microsoft/node-pty/issues/850.
import { chmodSync, statSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

if (process.platform === 'darwin') {
  // Both workspace postinstalls use this script. Resolve from the invoking
  // package so separate installs work as well as a shared hoisted dependency.
  const require = createRequire(path.join(process.cwd(), 'package.json'));
  const root = path.dirname(require.resolve('node-pty/package.json'));
  for (const arch of ['darwin-arm64', 'darwin-x64']) {
    const helper = path.join(root, 'prebuilds', arch, 'spawn-helper');
    const stat = statSync(helper, { throwIfNoEntry: false });
    if (!stat || (stat.mode & 0o111) === 0o111) continue;
    chmodSync(helper, 0o755);
    console.log(`[postinstall] Fixed permissions for ${helper}`);
  }
}
