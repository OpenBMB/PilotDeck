import { execFileSync } from 'node:child_process';
import { closeSync, openSync, readdirSync, readSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const machines = new Map([['x64', 62], ['arm64', 183]]);
const baseline = [2, 31];

function supportedVersion(tag) {
  // Non-numeric requirements such as GLIBC_ABI_DT_RELR also need newer loaders.
  if (!/^GLIBC_\d+(?:\.\d+)*$/.test(tag)) return false;
  const parts = tag.slice('GLIBC_'.length).split('.').map(Number);
  for (let i = 0; i < Math.max(parts.length, baseline.length); i++) {
    const diff = (parts[i] ?? 0) - (baseline[i] ?? 0);
    if (diff !== 0) return diff < 0;
  }
  return true;
}

export function incompatibleGlibcVersions(output) {
  // Definitions describe what a library provides, not what a consumer needs.
  const unsupported = new Set();
  let needs = false;
  for (const line of output.split('\n')) {
    if (line.startsWith('Version ')) needs = line.startsWith('Version needs section ');
    if (!needs) continue;
    const tag = /\bName:\s+(GLIBC_\S+)/.exec(line)?.[1];
    if (tag && !supportedVersion(tag)) unsupported.add(tag);
  }
  return [...unsupported];
}

function readVersions(file) {
  return execFileSync('readelf', ['--wide', '--version-info', file], {
    encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' }, maxBuffer: 16 * 1024 * 1024,
  });
}

// Native addons may lack execute bits, and helpers need not have an extension.
// Check ELF magic and e_machine rather than relying on names or following links.
function matchesTarget(file, machine) {
  const fd = openSync(file, 'r');
  try {
    const header = Buffer.alloc(20);
    const count = readSync(fd, header);
    if (count < 4 || header.readUInt32BE(0) !== 0x7f454c46) return false;
    if (count < header.length) throw new Error(`Truncated ELF header: ${file}`);
    // Optional dependencies can ship prebuilds for several architectures.
    return header[4] === 2 && header[5] === 1 && header.readUInt16LE(18) === machine;
  } finally {
    closeSync(fd);
  }
}

export function verifyLinuxAbi(root, arch, inspect = readVersions) {
  const machine = machines.get(arch);
  if (!machine) throw new Error(`Unsupported Linux architecture: ${arch}`);
  let checked = 0;
  const failures = [];
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      if (!entry.isFile() || !matchesTarget(file, machine)) continue;
      const incompatible = incompatibleGlibcVersions(inspect(file));
      if (incompatible.length) failures.push(`${relative(root, file)}: ${incompatible.join(', ')}`);
      checked++;
    }
  }
  walk(resolve(root));
  if (!checked) throw new Error(`No ${arch} ELF binaries found in ${root}`);
  if (failures.length) {
    throw new Error(`Incompatible with glibc ${baseline.join('.')} on ${arch}:\n${failures.join('\n')}`);
  }
  return checked;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , root, arch] = process.argv;
  if (!root || !arch) throw new Error('Usage: verify-linux-abi.mjs <installed-app-dir> <x64|arm64>');
  const count = verifyLinuxAbi(root, arch);
  console.log(`Checked glibc ${baseline.join('.')} requirements of ${count} ${arch} ELF binaries in ${root}`);
}
