import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { parse } from 'yaml';
import { parseModulesConfig } from '../../src/pilot/config/parseModulesConfig.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';
import { loadStaffDeckSopDefinitions } from '../../src/sop/staffdeck/StaffDeckSopDefinitions.js';

test('W5 3800 original portable SOP profile resolves relative definitions from pilotHome while explicit bundle remains read only', async t => {
  const profile = resolve('products/pilotdeck-staffdeck-sop/profiles/portable-sop-v3.yaml');
  const fixture = resolve('products/pilotdeck-staffdeck-sop/conformance/fixture.yaml');
  const files = [profile, fixture];
  const snapshot = async () => Promise.all(files.map(async file => ({ bytes: await readFile(file), mtime: (await stat(file)).mtimeMs })));
  const before = await snapshot(), raw = parse(before[0]!.bytes.toString());
  const pilotHome = resolve(process.env.W5_ARTIFACT_ROOT!, 'uncreated-home');
  const diagnostics: PilotConfigDiagnostic[] = [];
  const modules = parseModulesConfig(raw.modules, pilotHome, diagnostics, {});
  assert.ok(modules?.sop); assert.equal(diagnostics.some(d => d.severity === 'fatal'), false);
  const nativePath = resolve(pilotHome, raw.modules.sop.definitionsPath);
  assert.equal(modules.sop.definitionsPath, nativePath);
  assert.notEqual(nativePath, fixture);
  assert.throws(() => loadStaffDeckSopDefinitions(nativePath), /does not exist/);
  const bundle = loadStaffDeckSopDefinitions(fixture);
  assert.equal(bundle.sops.length, 1); assert.equal(bundle.sops[0]!.id, 'approval');
  assert.deepEqual(await snapshot(), before);
  t.diagnostic(JSON.stringify({ nativeBase: 'pilotHome', exportBase: 'profile directory per export-composition source',
    selectedNativePathExists: false, explicitFixtureReadable: true, definitionCount: 1, effects: 0 }));
});
