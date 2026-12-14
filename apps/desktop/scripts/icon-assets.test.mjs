import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import sharp from 'sharp';

const icons = new URL('../resources/icons/', import.meta.url);
const web = new URL('../../../ui/public/', import.meta.url);

async function filledCanvas(input) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, info.height);
  const mid = Math.floor(info.width / 2);
  for (const [x, y] of [[0, mid], [info.width - 1, mid], [mid, 0], [mid, info.height - 1]]) {
    const offset = (y * info.width + x) * 4;
    assert.ok(data[offset + 3] > 240, 'artwork must reach every side of its canvas');
    const [r, g, b] = data.subarray(offset, offset + 3);
    assert.ok(r > 130 && g >= r && b >= g && b > 235, 'edges must retain the light sky and clouds');
  }
  const top = mid * 4;
  assert.ok(data[top + 2] - data[top] > 65, 'the top edge must be blue, not a white plate');
  const middle = (mid * info.width + mid) * 4;
  assert.ok(data[middle] > 225 && data[middle + 1] > 204, 'Pico must have a cream face');
  let scarf = false;
  for (let i = 4 * info.width * Math.floor(info.height * .68); i < data.length; i += 4) {
    if (data[i] > 190 && data[i + 1] < 165 && data[i + 2] < 140) scarf = true;
  }
  assert.ok(scarf, 'the red scarf must survive downscaling');
}
test('the shared high-resolution PNG retains the full canvas', async () => {
  const png = fs.readFileSync(new URL('icon.png', icons));
  assert.equal((await sharp(png).metadata()).width, 1024);
  await filledCanvas(png);
});

function checkMacTile(png, size) {
  const inset = new Map([[16, 1], [32, 3], [64, 6], [128, 13], [256, 25], [512, 50], [1024, 100]]).get(size);
  return checkInsetTile(png, size, inset, 42);
}

async function checkInsetTile(png, size, inset, maxShadowAlpha = 0) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [size, size]);
  assert.ok(inset);
  const alpha = (x, y) => data[(y * size + x) * 4 + 3];
  for (let i = 0; i < size; i++) {
    const inside = i >= inset && i < size - inset;
    for (const opacity of [alpha(i, size / 2), alpha(size / 2, i)]) {
      assert.ok(inside ? opacity >= 250 : opacity <= maxShadowAlpha, `misaligned ${size}px tile at ${i}`);
    }
  }
  assert.equal(alpha(0, 0), 0);
  assert.equal(alpha(size - 1, size - 1), 0);
  const width = size - 2 * inset;
  await filledCanvas(await sharp(png).extract({ left: inset, top: inset, width, height: width }).png().toBuffer());
}

test('macOS Dock, helper and packaged ICNS tiles share centered optical bounds', async () => {
  const dock = fs.readFileSync(new URL('icon-mac.png', icons));
  await checkMacTile(dock, 1024);
  await checkMacTile(fs.readFileSync(new URL('../../../scripts/computer-use/icon.png', import.meta.url)), 1024);
  const icns = fs.readFileSync(new URL('icon.icns', icons));
  assert.equal(icns.toString('ascii', 0, 4), 'icns');
  assert.equal(icns.readUInt32BE(4), icns.length);
  const remaining = new Map(Object.entries({
    ic04: 16, ic05: 32, ic07: 128, ic08: 256, ic09: 512, ic10: 1024,
    ic11: 32, ic12: 64, ic13: 256, ic14: 512,
  }));
  for (let offset = 8; offset < icns.length;) {
    const type = icns.toString('ascii', offset, offset + 4);
    const length = icns.readUInt32BE(offset + 4);
    assert.ok(remaining.has(type) && length > 8 && offset + length <= icns.length);
    const payload = icns.subarray(offset + 8, offset + length);
    if (type === 'ic04' || type === 'ic05') {
      assert.equal(payload.toString('ascii', 0, 4), 'ARGB');
    } else {
      await checkMacTile(payload, remaining.get(type));
    }
    if (type === 'ic10') assert.ok(dock.equals(payload), 'the development Dock and packaged 1024px icon must match');
    remaining.delete(type);
    offset += length;
  }
  assert.equal(remaining.size, 0);
});

test('macOS decodes all standard and Retina icons with Pico intact', { skip: process.platform !== 'darwin' }, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pilotdeck-icns-'));
  try {
    const output = path.join(root, 'PilotDeck.iconset');
    execFileSync('/usr/bin/iconutil', ['-c', 'iconset', '-o', output, fileURLToPath(new URL('icon.icns', icons))]);
    for (const points of [16, 32, 128, 256, 512]) {
      for (const scale of [1, 2]) {
        const file = `icon_${points}x${points}${scale === 2 ? '@2x' : ''}.png`;
        await checkMacTile(fs.readFileSync(path.join(output, file)), points * scale);
      }
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

for (const [filename, expected] of [
  ['icon.ico', [256, 128, 96, 64, 48, 40, 32, 24, 20, 16]],
  ['installer-icon.ico', [48, 32, 16]],
]) test(`Windows ${filename} contains Pico in all expected BMP sizes`, async () => {
  const ico = fs.readFileSync(new URL(filename, icons));
  const sizes = [];
  for (let i = 0; i < ico.readUInt16LE(4); i++) {
    const entry = 6 + i * 16, size = ico[entry] || 256, offset = ico.readUInt32LE(entry + 12);
    assert.equal(ico.readUInt32LE(offset), 40, 'NSIS requires bitmap icon entries');
    const rgba = Buffer.alloc(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const source = offset + 40 + ((size - y - 1) * size + x) * 4, target = (y * size + x) * 4;
      rgba[target] = ico[source + 2]; rgba[target + 1] = ico[source + 1]; rgba[target + 2] = ico[source]; rgba[target + 3] = ico[source + 3];
    }
    await filledCanvas(await sharp(rgba, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer());
    sizes.push(size);
  }
  assert.deepEqual(sizes, expected);
});
test('Windows ships an explicit Start/Search tile with a matching background and full-size artwork', () => {
  const manifest = fs.readFileSync(new URL('../resources/PilotDeck.VisualElementsManifest.xml', import.meta.url), 'utf8');
  assert.match(manifest, /BackgroundColor="#CDE8FF"/);
  for (const name of ['Square150x150Logo', 'Square70x70Logo']) assert.ok(manifest.includes(`${name}="resources\\icons\\icon.png"`));
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
  assert.ok(pkg.build.win.extraFiles.some(file => file.to === 'PilotDeck.VisualElementsManifest.xml'));
});

test('Linux packaging preserves centered transparent margins at every launcher size', async () => {
  const require = createRequire(import.meta.url);
  const builderRequire = createRequire(require.resolve('electron-builder/package.json'));
  const { convertIcon } = builderRequire('app-builder-lib/out/util/iconConverter.js');
  const desktop = fileURLToPath(new URL('../', import.meta.url));
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'pilotdeck-linux-icons-'));
  try {
    const { icons: resolved } = await convertIcon({ sources: [pkg.build.linux.icon], fallbackSources: [],
      roots: [desktop], format: 'set', outDir: output });
    const insets = new Map([[16, 1], [32, 1], [48, 2], [64, 3], [128, 5], [256, 11], [512, 21]]);
    assert.deepEqual(resolved.map(icon => icon.size), [...insets.keys()]);
    for (const { file, size } of resolved) {
      await checkInsetTile(file, size, insets.get(size));
    }
  } finally {
    assert.ok(path.resolve(output).startsWith(path.resolve(os.tmpdir()) + path.sep));
    fs.rmSync(output, { recursive: true, force: true });
  }
});

test('Web manifest entries load at their advertised sizes and OS masks have opaque edges', async () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', web)));
  for (const purpose of ['any', 'maskable']) {
    for (const size of [192, 512]) {
      assert.ok(manifest.icons.some(icon => icon.purpose === purpose && icon.sizes === `${size}x${size}`));
    }
  }
  for (const { src, sizes, purpose } of manifest.icons) {
    const file = fs.readFileSync(new URL('.' + src, web));
    const { width, height, format } = await sharp(file).metadata();
    assert.equal(format, 'png');
    assert.equal(`${width}x${height}`, sizes);
    await filledCanvas(file);
    if (purpose === 'maskable') assert.equal((await sharp(file).stats()).isOpaque, true);
  }
  for (const size of [152, 180]) {
    const file = fs.readFileSync(new URL(`icons/icon-${size}x${size}.png`, web));
    assert.equal((await sharp(file).metadata()).width, size);
    assert.equal((await sharp(file).stats()).isOpaque, true);
  }
});

test('Linux tray uses compact color artwork and monochrome templates preserve transparency', async () => {
  for (const [name, size] of [['tray-linux.png', 24], ['tray-linux-badge-base.png', 32]]) {
    const linux = fs.readFileSync(new URL(name, icons));
    assert.equal((await sharp(linux).metadata()).width, size);
    await filledCanvas(linux);
  }
  for (const [url, size] of [
    [new URL('trayTemplate.png', icons), 18],
    [new URL('trayTemplate@2x.png', icons), 36],
    [new URL('icons/badge.png', web), 96],
  ]) {
    const { data, info } = await sharp(fs.readFileSync(url)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, size);
    assert.equal(info.height, size);
    let opaque = 0;
    for (let i = 0; i < data.length; i += 4) {
      assert.equal(data[i] + data[i + 1] + data[i + 2], 0);
      if (data[i + 3] >= 128) opaque++;
    }
    assert.ok(opaque > size * size * 0.2 && opaque < size * size * 0.8, 'template must be a visible silhouette');
  }
});
