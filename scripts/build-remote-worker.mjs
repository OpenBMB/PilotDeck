#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(process.env.PILOTDECK_WORKER_DIR || join(root, 'resources/remote-worker'));
const args = process.argv.slice(2);
const arch = args.find(arg => ['x64', 'arm64'].includes(arg)) || process.arch;
mkdirSync(output, { recursive: true });
const manifestFile = join(output, 'manifest.json');
const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {};
function validate(binary, arch) {
  if (binary.toString('hex', 0, 6) !== '7f454c460201' || binary.readUInt16LE(18) !== (arch === 'x64' ? 62 : 183)) throw new Error(`Expected a Linux ${arch} ELF binary.`);
  const start = Number(binary.readBigUInt64LE(32)), size = binary.readUInt16LE(54), count = binary.readUInt16LE(56);
  for (let i = 0; i < count; i++) if (binary.readUInt32LE(start + i * size) === 3) throw new Error('Worker must be static; a dynamic loader was found.');
  if (binary.length > 25 * 1024 * 1024 || gzipSync(binary).length > 10 * 1024 * 1024) throw new Error('Worker exceeds the binary/download size budget.');
}
if (args.includes('--verify')) {
  for (const target of ['x64', 'arm64']) {
    const entry = manifest[`linux-${target}`];
    if (!entry || !/^[\w.-]+$/.test(entry.file)) throw new Error(`Missing Linux ${target} worker. Build both architectures before packaging.`);
    const binary = readFileSync(join(output, entry.file)); validate(binary, target);
    if (createHash('sha256').update(binary).digest('hex') !== entry.sha256) throw new Error(`Worker checksum mismatch: ${target}`);
  }
  if (!existsSync(join(output, 'RUST-LIBRARY-COPYRIGHT.html'))) throw new Error('Rust standard library notices are missing.');
  if (!existsSync(join(output, 'THIRD-PARTY-NOTICES.txt'))) throw new Error('Worker dependency notices are missing.');
} else {
  if (!['x64', 'arm64'].includes(arch)) throw new Error('Supported worker targets: x64, arm64');
  const source = join(root, 'packages/remote-worker');
  let binaryFile;
  if (args.includes('--import')) {
    binaryFile = resolve(args[args.indexOf('--import') + 1]);
  } else {
    const cache = join(root, 'artifacts/remote-worker-cargo'); mkdirSync(cache, { recursive: true });
    const platform = arch === 'x64' ? 'amd64' : 'arm64';
    const result = spawnSync('docker', ['run', '--rm', '--platform', `linux/${platform}`, '-v', `${source}:/work`, '-v', `${cache}:/cargo`, '-e', 'CARGO_HOME=/cargo', '-w', '/work', 'rust:1.100.1-alpine', 'sh', '-ec', 'apk add --no-cache musl-dev; cargo build --release --locked; cargo tree --locked --prefix none --format \'{p}\' > target/dependencies.txt; cp /usr/local/rustup/toolchains/*/share/doc/rust/COPYRIGHT-library.html target/RUST-LIBRARY-COPYRIGHT.html; cp -R /usr/local/rustup/toolchains/*/share/doc/rust/licenses target/rust-licenses'], { stdio: 'inherit' });
    if (result.error || result.status !== 0) throw result.error || new Error('Worker build failed. Docker is required; cross-architecture builds also require binfmt/QEMU.');
    binaryFile = join(source, 'target/release/pilotdeck-worker');
    copyFileSync(join(source, 'target/RUST-LIBRARY-COPYRIGHT.html'), join(output, 'RUST-LIBRARY-COPYRIGHT.html'));
    cpSync(join(source, 'target/rust-licenses'), join(output, 'rust-licenses'), { recursive: true });
    const registry = join(cache, 'registry/src');
    const sources = readdirSync(registry).map(name => join(registry, name));
    const dependencies = new Set(readFileSync(join(source, 'target/dependencies.txt'), 'utf8').split('\n').map(line => /^([\w-]+) v([^ ]+)/.exec(line)).filter(Boolean).map(match => `${match[1]}-${match[2]}`));
    const notices = [readFileSync(join(root, 'LICENSE'), 'utf8')];
    for (const dependency of dependencies) {
      if (dependency.startsWith('pilotdeck-worker-')) continue;
      const directory = sources.map(dir => join(dir, dependency)).find(existsSync);
      if (!directory) throw new Error(`Missing source license for ${dependency}.`);
      notices.push(`\n--- ${dependency} ---\n`);
      const files = readdirSync(directory).filter(name => /^(LICENSE|LICENCE|COPYING|COPYRIGHT|NOTICE)/i.test(name));
      if (!files.length) throw new Error(`Review missing license text for ${dependency}.`);
      for (const name of files) { try { notices.push(readFileSync(join(directory, name), 'utf8')); } catch (error) { if (error.code !== 'EISDIR') throw error; } }
    }
    writeFileSync(join(output, 'THIRD-PARTY-NOTICES.txt'), notices.join('\n'));
  }
  const binary = readFileSync(binaryFile); validate(binary, arch);
  const file = `pilotdeck-worker-linux-${arch}`;
  copyFileSync(binaryFile, join(output, file));
  manifest[`linux-${arch}`] = { file, sha256: createHash('sha256').update(binary).digest('hex'), bytes: binary.length, gzipBytes: gzipSync(binary).length };
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify(manifest[`linux-${arch}`]));
}
