import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { validateReleaseManifest } from '../../../ui/server/services/releaseService.js';
import { verifyReleaseAssets } from './verify-release-assets.mjs';
const { parseUpdateInfo } = createRequire(import.meta.url)('electron-updater/out/providers/Provider');

const scriptsRoot = dirname(fileURLToPath(import.meta.url));

test("unified release manifest links the source tag and checksummed installers", () => {
  const assetsDir = mkdtempSync(join(tmpdir(), "pilotdeck-release-assets-"));
  try {
    for (const name of [
      "PilotDeck-2026.903.0-mac-arm64.dmg",
      "PilotDeck-2026.903.0-mac-arm64.zip",
      "latest-arm64-mac.yml",
      "latest-x64.yml",
      "latest-linux.yml",
      "latest-linux-arm64.yml",
      "PilotDeck-2026.903.0-win-x64-setup.exe",
      "PilotDeck-2026.903.0-linux-x64.deb",
      "PilotDeck-2026.903.0-linux-arm64.deb",
    ]) {
      writeFileSync(resolve(assetsDir, name), name);
      if (/\.(exe|zip)$/.test(name)) writeFileSync(resolve(assetsDir, `${name}.blockmap`), gzipSync(JSON.stringify({
        version: '2', files: [{ name: 'file', offset: 0, sizes: [Buffer.byteLength(name)], checksums: ['synthetic-block'] }],
      })));
    }

    const generate = (differentialUpdates = '') => spawnSync(
      process.execPath,
      [resolve(scriptsRoot, "create-release-manifest.mjs"), assetsDir],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          PILOTDECK_DIFFERENTIAL_UPDATES: differentialUpdates,
          PILOTDECK_RELEASE_VERSION: "2026.903.0",
          PILOTDECK_RELEASE_TAG: "v2026.09.03",
          PILOTDECK_RELEASE_DATE: "2026-09-03",
          PILOTDECK_RELEASE_BUILD_TIME: "2026-09-03T02:00:00+08:00",
          PILOTDECK_COMMIT_SHA: "0123456789abcdef0123456789abcdef01234567",
          PILOTDECK_UPDATE_REPOSITORY: "OpenBMB/PilotDeck",
        },
      },
    );
    const result = generate();
    assert.equal(result.status, 0, result.stderr || result.stdout);

    const manifest = JSON.parse(readFileSync(resolve(assetsDir, "release.json"), "utf8"));
    assert.equal(manifest.tag, "v2026.09.03");
    assert.equal(manifest.version, "2026.903.0");
    assert.equal(manifest.sourceSha, "0123456789abcdef0123456789abcdef01234567");
    assert.equal(manifest.repository, "OpenBMB/PilotDeck");
    assert.equal(manifest.date, "2026-09-03");
    assert.equal(manifest.schemaVersion, 1);
    assert.equal(manifest.artifactSchemaVersion, 1);
    assert.equal(manifest.differentialUpdates, true);
    assert.deepEqual(manifest.assets.filter(a => a.format === 'blockmap').map(a => a.name).sort(),
      manifest.assets.filter(a => /\.(exe|zip)$/.test(a.name)).map(a => `${a.name}.blockmap`).sort());
    assert.deepEqual(verifyReleaseAssets(assetsDir), { installers: 5, feeds: 4 });
    assert.deepEqual(verifyReleaseAssets(assetsDir, { allowLegacy: true }), { installers: 5, feeds: 4 });
    const release = validateReleaseManifest(manifest);
    assert.equal(release.assets.length, 11);
    assert.deepEqual(release.downloads.map(a => [a.platform, a.arch, a.format].join('/')).sort(),
      ['darwin/arm64/dmg', 'linux/arm64/deb', 'linux/x64/deb', 'win32/x64/exe']);
    for (const feed of manifest.assets.filter(a => a.format === 'yml')) {
      const parsed = parseUpdateInfo(readFileSync(join(assetsDir, feed.name), 'utf8'), feed.name, new URL('https://example.invalid/'));
      assert.equal(parsed.version, manifest.version);
      assert.equal(parsed.files.length, 1);
      const payload = manifest.assets.find(a => a.name === parsed.files[0].url);
      assert.ok(payload.roles.includes('update'));
      assert.equal(payload.sha512, parsed.files[0].sha512);
      assert.equal(payload.size, parsed.files[0].size);
      assert.equal(payload.arch, feed.arch);
      assert.equal(payload.platform, feed.platform);
    }
    const notes = spawnSync(process.execPath, [join(scriptsRoot, 'create-release-notes.mjs'), assetsDir], { encoding: 'utf8' });
    assert.equal(notes.status, 0, notes.stderr);
    assert.equal((notes.stdout.match(/\[DMG\]/g) || []).length, 1);
    assert.ok(!notes.stdout.includes('.zip'));
    const checksums = readFileSync(resolve(assetsDir, "SHA256SUMS.txt"), "utf8");
    for (const asset of manifest.assets) {
      const contents = readFileSync(resolve(assetsDir, asset.name));
      const hash = createHash("sha256").update(contents).digest("hex");
      assert.equal(asset.sha256, hash);
      assert.equal(asset.sha512, createHash("sha512").update(contents).digest("base64"));
      assert.equal(asset.size, contents.length);
      assert.ok(checksums.includes(`${hash}  ${asset.name}\n`));
    }
    assert.deepEqual(
      manifest.assets
        .filter(a => a.format !== 'blockmap')
        .map(({ name, platform, arch }) => ({ name, platform, arch }))
        .sort((left, right) => left.name.localeCompare(right.name)),
      [
        { name: "latest-arm64-mac.yml", platform: "darwin", arch: "arm64" },
        { name: "latest-x64.yml", platform: "win32", arch: "x64" },
        { name: "latest-linux.yml", platform: "linux", arch: "x64" },
        { name: "latest-linux-arm64.yml", platform: "linux", arch: "arm64" },
        { name: "PilotDeck-2026.903.0-mac-arm64.zip", platform: "darwin", arch: "arm64" },
        { name: "PilotDeck-2026.903.0-mac-arm64.dmg", platform: "darwin", arch: "arm64" },
        { name: "PilotDeck-2026.903.0-win-x64-setup.exe", platform: "win32", arch: "x64" },
        { name: "PilotDeck-2026.903.0-linux-x64.deb", platform: "linux", arch: "x64" },
        { name: "PilotDeck-2026.903.0-linux-arm64.deb", platform: "linux", arch: "arm64" },
      ].sort((left, right) => left.name.localeCompare(right.name)),
    );
    const disabled = generate('0');
    assert.equal(disabled.status, 0, disabled.stderr || disabled.stdout);
    assert.equal(JSON.parse(readFileSync(resolve(assetsDir, 'release.json'), 'utf8')).differentialUpdates, false);
    assert.deepEqual(verifyReleaseAssets(assetsDir), { installers: 5, feeds: 4 });
    for (const asset of manifest.assets) {
      const file = join(assetsDir, asset.name);
      const bytes = readFileSync(file);
      rmSync(file);
      assert.throws(() => verifyReleaseAssets(assetsDir), /ENOENT|Unexpected release files/);
      writeFileSync(file, bytes);
    }
    writeFileSync(join(assetsDir, 'PilotDeck-2026.903.0-linux-x64.rpm'), 'stale');
    const mixed = generate();
    assert.equal(mixed.status, 0, mixed.stderr);
    for (const allowLegacy of [false, true]) assert.throws(() => verifyReleaseAssets(assetsDir, { allowLegacy }));
  } finally {
    rmSync(assetsDir, { recursive: true, force: true });
  }
});
