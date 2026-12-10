// Compile the native broker at build time. The installed Gateway never invokes a compiler.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = dirname(fileURLToPath(import.meta.url));
const [output = source, arch = process.arch] = process.argv.slice(2);
const target = { x64: 'x64', arm64: 'ARM64' }[arch];
if (process.platform !== 'win32' || !target) throw new Error('Expected a Windows x64 or ARM64 build host and target.');
const build = mkdtempSync(join(tmpdir(), 'pilotdeck-native-build-'));
try {
  execFileSync('cmake', ['-S', source, '-B', build, '-A', target], { stdio: 'inherit' });
  execFileSync('cmake', ['--build', build, '--config', 'Release'], { stdio: 'inherit' });
  mkdirSync(output, { recursive: true });
  const name = 'pilotdeck-command-sandbox.exe';
  copyFileSync(join(build, 'Release', name), join(output, name));
} finally {
  rmSync(build, { recursive: true, force: true });
}
