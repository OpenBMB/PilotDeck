import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { parse } from 'yaml';
import { parseModulesConfig } from '../../src/pilot/config/parseModulesConfig.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';

const names = ['example-knowledge-external', 'example-seven-build', 'example-seven-external', 'example-seven-managed',
  'example-sop-external', 'formal-host', 'formal-minimal', 'formal-native', 'independent-v4-external', 'independent-v4-local',
  'native-five-independent', 'native-five-staffdeck', 'native', 'pilotdeck-only', 'portable-sop-v3', 'replacement-knowledge', 'staffdeck-sop'];

test('W5 3840 original support profiles retain declared owner transport and path semantics through native parse without activation', async t => {
  const files = names.map(name => 'products/pilotdeck-staffdeck-sop/profiles/' + name + '.yaml');
  files.push('products/pilotdeck-staffdeck-sop/fixtures/replacement-skills-v1/profile.yaml');
  const pilotHome = resolve(process.env.W5_ARTIFACT_ROOT!, 'uncreated-profile-home');
  for (const file of files) {
    const before = await readFile(file), mtime = (await stat(file)).mtimeMs, raw = parse(before.toString());
    const diagnostics: PilotConfigDiagnostic[] = [];
    const parsed = parseModulesConfig(raw.modules, pilotHome, diagnostics, {});
    assert.ok(parsed);
    for (const [slot, binding] of Object.entries(raw.modules) as Array<[string, Record<string, unknown>]>) {
      if (binding.enabled === false) continue;
      const selected = parsed[slot as keyof typeof parsed] as unknown as Record<string, unknown> | undefined;
      if (diagnostics.some(d => d.severity === 'fatal' && d.path?.startsWith('modules.' + slot))) continue;
      assert.ok(selected, file + ':' + slot);
      if (binding.provider === 'pilotdeck') assert.equal(selected.provider, 'pilotdeck');
      if (binding.implementationId) assert.equal(selected.implementationId, binding.implementationId);
      if (binding.transport) assert.equal(selected.transport, binding.transport);
      if (binding.contract) assert.equal(selected.contract, binding.contract);
      if (typeof binding.definitionsPath === 'string') assert.equal(selected.definitionsPath, resolve(pilotHome, binding.definitionsPath));
    }
    assert.ok((await readFile(file)).equals(before)); assert.equal((await stat(file)).mtimeMs, mtime);
    t.diagnostic(JSON.stringify({ file, diagnostics, parsed }));
  }
});
