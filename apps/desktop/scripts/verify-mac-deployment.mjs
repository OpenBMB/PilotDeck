import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Inspect the arm64 slices in the packaged app. Target flags alone cannot
// lower a prebuilt wheel, runtime, driver, framework or native addon.
export function minimumVersion(loadCommands) {
  // LLVM prints the SDK before minos. Apple otool-classic prints it after.
  const match = loadCommands.match(/\bcmd\s+LC_BUILD_VERSION\s+cmdsize\s+\d+\s+platform\s+(?:macos|1)\s+(?:sdk\s+\S+\s+)?minos\s+(\d+(?:\.\d+){0,2})\b/i)
    ?? loadCommands.match(/\bcmd\s+LC_VERSION_MIN_MACOSX\s+cmdsize\s+\d+\s+version\s+(\d+(?:\.\d+){0,2})\b/);
  if (!match) throw new Error('No minimum macOS version in load commands');
  return match[1];
}

export function auditDeployment(versions) {
  const beyondVentura = [], beyondSonoma = [];
  for (const [path, version] of versions) {
    const [major, minor = 0, patch = 0] = version.split('.').map(Number);
    const exceeds = floor => major > floor || (major === floor && (minor > 0 || patch > 0));
    if (exceeds(14)) beyondSonoma.push(path + ': ' + version);
    else if (exceeds(13)) beyondVentura.push(path + ': ' + version);
  }
  if (beyondSonoma.length) throw new Error('Binaries require newer than macOS 14.0:\n' + beyondSonoma.join('\n'));
  return beyondVentura;
}

function runTool(tool, args) {
  return execFileSync(tool, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

function nativeCandidates(root) {
  const paths = [];
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    if (/\.(?:node|so|dylib)$/.test(path) || (statSync(path).mode & 0o111)) paths.push(path);
  }
  return paths;
}

export function inspectApp(root, paths = nativeCandidates(root), run = runTool) {
  const versions = new Map();
  // Skip scripts and packages' unused prebuilds for other platforms.
  for (let index = 0; index < paths.length; index += 64) {
    const batch = paths.slice(index, index + 64);
    const types = run('/usr/bin/file', batch).split('\n');
    for (const path of batch) {
      // Some versions of file print one line per slice of a universal binary.
      const arm64 = types.some(line => line.startsWith(path)
        && /^\s*(?::.*Mach-O.*\barm64\b|\(for architecture arm64\):.*Mach-O)/.test(line.slice(path.length)));
      if (!arm64) continue;
      // Without -m, otool reads Helper (GPU) as an archive and member name.
      const commands = run('/usr/bin/otool', ['-arch', 'arm64', '-m', '-l', path]);
      try { versions.set(relative(root, path), minimumVersion(commands)); }
      catch (error) { throw new Error(path + ': ' + error.message); }
    }
  }
  for (const required of [join('Contents', 'MacOS', 'PilotDeck'), join('Contents', 'Resources', 'node', 'bin', 'node')]) {
    if (!versions.has(required)) throw new Error('Missing arm64 deployment metadata: ' + required);
  }
  return versions;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const versions = inspectApp(resolve(process.argv[2]));
  const newer = auditDeployment(versions);
  console.log('Inspected ' + versions.size + ' arm64 Mach-O binaries.');
  if (newer.length) {
    console.warn('::warning::' + newer.length + ' binaries need newer than the experimental macOS 13.0 target.');
    console.log(newer.join('\n'));
  }
}
