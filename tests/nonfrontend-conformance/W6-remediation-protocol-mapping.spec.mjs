import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

assert.ok(process.env.W6_ARTIFACT_ROOT, 'W6 snapshot runner required');
const mappings = [
  ['dist/src', 'dist/src'],
  ['src/extension/plugins/builtin', 'dist/src/extension/plugins/builtin'],
  ['ui/server', 'dist/ui/server'],
  ['skills', 'dist/skills'],
  ['packages/sdk/dist', 'node_modules/@pilotdeck/sdk/dist'],
  ['src/context/memory/edgeclaw-memory-core/lib', 'node_modules/edgeclaw-memory-core/lib'],
];
const rootMetadata = { version: '2.3.4', engines: { node: '>=22.13.0 <23' }, dependencies: {
  yaml: '^2.0.0', '@pilotdeck/sdk': 'workspace:*', 'edgeclaw-memory-core': 'workspace:*',
} };
const sdkMetadata = { name: '@pilotdeck/sdk', version: '5.6.7', type: 'module', exports: { '.': './dist/index.js' } };
const memoryMetadata = { name: 'edgeclaw-memory-core', version: '8.9.0', main: 'lib/index.js' };
async function fixture(t) {
  const temporary = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'protocol-mapping-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const source = join(temporary, 'built source');
  const output = join(temporary, 'new package');
  const put = async (file, value) => {
    const full = join(source, file);
    await mkdir(join(full, '..'), { recursive: true });
    await writeFile(full, value);
  };
  await put('package.json', JSON.stringify(rootMetadata));
  await put('packages/sdk/package.json', JSON.stringify(sdkMetadata));
  await put('src/context/memory/edgeclaw-memory-core/package.json', JSON.stringify(memoryMetadata));
  await put('packages/protocols/README.md', 'protocol readme marker\n');
  for (const [index, [from]] of mappings.entries()) {
    await put(`${from}/nested/marker-${index}.js`, `export const marker = ${index};\n`);
  }
  await put('dist/src/cli/pilotdeck-acp.js', 'acp entry marker\n');
  await put('dist/src/cli/pilotdeck-a2a.js', 'a2a entry marker\n');
  const run = (...args) => spawnSync(process.execPath, ['scripts/prepare-protocol-package.mjs', ...args], {
    cwd: process.cwd(), encoding: 'utf8', timeout: 10000, maxBuffer: 1024 * 1024,
  });
  return { source, output, run, put };
}

test('protocol preparation preserves each original source mapping and package metadata', async t => {
  const { source, output, run } = await fixture(t);
  const result = run(source, output);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.signal, null);
  for (const [index, [from, to]] of mappings.entries()) {
    assert.deepEqual(await readFile(join(output, to, 'nested', `marker-${index}.js`)),
      await readFile(join(source, from, 'nested', `marker-${index}.js`)));
  }
  const metadata = JSON.parse(await readFile(join(output, 'package.json'), 'utf8'));
  assert.equal(metadata.name, '@pilotdeck/protocols');
  assert.equal(metadata.version, rootMetadata.version);
  assert.equal(metadata.type, 'module');
  assert.deepEqual(metadata.engines, rootMetadata.engines);
  assert.deepEqual(metadata.dependencies, { yaml: '^2.0.0', '@pilotdeck/sdk': sdkMetadata.version,
    'edgeclaw-memory-core': memoryMetadata.version });
  assert.deepEqual(metadata.bundledDependencies, ['@pilotdeck/sdk', 'edgeclaw-memory-core']);
  assert.deepEqual(metadata.files, ['dist', 'README.md']);
  assert.deepEqual(metadata.bin, { 'pilotdeck-acp': 'dist/src/cli/pilotdeck-acp.js',
    'pilotdeck-a2a': 'dist/src/cli/pilotdeck-a2a.js' });
  for (const file of Object.values(metadata.bin)) {
    assert.deepEqual(await readFile(join(output, file)), await readFile(join(source, file)));
  }
  assert.deepEqual(JSON.parse(await readFile(join(output, 'node_modules/@pilotdeck/sdk/package.json'), 'utf8')), sdkMetadata);
  assert.deepEqual(JSON.parse(await readFile(join(output, 'node_modules/edgeclaw-memory-core/package.json'), 'utf8')), memoryMetadata);
  assert.deepEqual(await readFile(join(output, 'README.md')), await readFile(join(source, 'packages/protocols/README.md')));
  assert.deepEqual(JSON.parse(result.stdout), { output, bundled: metadata.bundledDependencies,
    commands: ['pilotdeck-acp', 'pilotdeck-a2a'] });
});

test('protocol preparation refuses an existing output before replacing its files', async t => {
  const { source, output, run } = await fixture(t);
  await mkdir(output);
  await writeFile(join(output, 'owned.txt'), 'retain original\n');
  const result = run(source, output);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /EEXIST/);
  assert.deepEqual(await readdir(output), ['owned.txt']);
  assert.equal(await readFile(join(output, 'owned.txt'), 'utf8'), 'retain original\n');
});

test('protocol preparation rejects missing arguments and malformed metadata without success output', async t => {
  const { source, output, run, put } = await fixture(t);
  const missing = run();
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /Usage:/);
  assert.equal(missing.stdout, '');
  await put('package.json', '{broken');
  const malformed = run(source, output);
  assert.notEqual(malformed.status, 0);
  assert.equal(malformed.stdout, '');
  assert.deepEqual(await readdir(output), [], 'original script creates output before parsing metadata');
});
