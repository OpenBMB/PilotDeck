import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
const [mode, raw] = process.argv.slice(2), input = JSON.parse(raw);
registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'edgeclaw-memory-core') return { url: pathToFileURL(resolve('src/context/memory/edgeclaw-memory-core/lib/index.js')).href, shortCircuit: true };
  return next(specifier, context);
} });
if (mode === 'memory') {
  const { ProjectMemoryBundle } = await import('../../src/cli/ProjectMemoryBundle.ts');
  const bundle = new ProjectMemoryBundle({ projectRoot: input.root, config: { enabled: true, provider: 'edgeclaw', rootDir: join(input.root, 'store') } });
  const resources = bundle.stage();
  const rows = resources.memory.options.service.repository.listRecentL0(100);
  await bundle.dispose();
  console.log('W6_FOUR:' + JSON.stringify({ pid: process.pid, rows }));
} else {
  const { createLocalGateway } = await import('../../src/cli/createLocalGateway.ts');
  const local = createLocalGateway({ projectRoot: input.project ?? input.root, fallbackProjectRoot: input.project ?? input.root, pilotHome: input.root,
    env: { PILOT_HOME: input.root, DATABASE_PATH: join(input.root, 'auth.db'), PILOTDECK_STORAGE_ROOT: join(input.root, 'trace'), PILOTDECK_TELEMETRY_DISABLED: '1' } });
  try {
    await local.ready;
    if (mode === 'approval') {
      const snapshot = await local.gateway.sopStatus(input.command);
      console.log('W6_FOUR:' + JSON.stringify({ pid: process.pid, snapshot }));
    } else {
      const query = { projectId: input.root, sessionId: 'original' };
      const listing = await local.gateway.entitiesQuery(query), inventory = {};
      for (const sourceId of listing.sources) {
        const page = await local.gateway.entitiesQuery({ ...query, sourceId });
        inventory[sourceId] = { durability: page.durability, completeness: page.completeness, reasons: page.reasons, count: page.records.length };
      }
      console.log('W6_FOUR:' + JSON.stringify({ pid: process.pid, inventory }));
    }
  } finally { await local.dispose(); }
}
