import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = process.env.W6_ARTIFACT_ROOT;
const snapshot = process.cwd();
const consumer = join(root, 'current-consumer');
const installed = join(consumer, 'node_modules/@pilotdeck/protocols');
const rows = [];
async function compare(from, to, family) {
  for (const item of await readdir(from, { withFileTypes: true })) {
    const a = join(from, item.name), b = join(to, item.name);
    if (item.isDirectory()) await compare(a, b, family);
    else if (item.isFile()) {
      let equal = false, error;
      try { equal = (await readFile(a)).equals(await readFile(b)); }
      catch (cause) { error = cause.code; }
      rows.push({ family, source: relative(snapshot, a), installed: b, equal, error });
    }
  }
}
await compare(join(snapshot, 'dist/src'), join(installed, 'dist/src'), 'current-emitted-source');
await compare(join(snapshot, 'ui/server'), join(installed, 'dist/ui/server'), 'current-web-assets');
await compare(join(snapshot, 'skills'), join(installed, 'dist/skills'), 'current-skills');
await compare(join(snapshot, 'packages/sdk/dist'), join(consumer, 'node_modules/@pilotdeck/sdk/dist'), 'current-sdk');
await compare(join(snapshot, 'src/context/memory/edgeclaw-memory-core/lib'), join(installed, 'node_modules/edgeclaw-memory-core/lib'), 'memory-prebuilt-input');
const report = { comparison: 'Direct bytes only; no digest. Packaging correspondence is not semantic review or compiler success.',
  limitation: 'Memory lib is an existing prebuilt input; source-to-lib regeneration not proved. External npm dependency closure is not certified by copied bytes.',
  files: rows.length, differentOrMissing: rows.filter(row => !row.equal), rows };
await writeFile(join(root, 'current-installed-correspondence.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ files: rows.length, differentOrMissing: report.differentOrMissing.length, limitation: report.limitation }));
assert.equal(report.differentOrMissing.length, 0);
